'use strict';
const db = require('../db');
const { parseJsonBody, sendJson, sendError } = require('../http-utils');
const { getSessionUser, requireAuth } = require('../auth');
const { round2, validateCoupon } = require('../services/pricing');
const { calculateShippingOptions } = require('./shipping');
const { getSellerConfig, computeGstSplit, createInvoiceInTx, renderInvoicePdfBuffer } = require('../services/invoice');

async function resolveOrderLineProduct(tx, rawItem) {
  let prodRes;
  if (rawItem.productId) {
    prodRes = await tx.query(`SELECT * FROM products WHERE id = $1 AND is_active = TRUE`, [Number(rawItem.productId)]);
  } else if (rawItem.tier !== undefined && rawItem.tier !== null) {
    prodRes = await tx.query(`SELECT * FROM products WHERE tier_index = $1 AND is_active = TRUE`, [Number(rawItem.tier)]);
  } else {
    throw Object.assign(new Error('Each item must specify productId or tier.'), { status: 400 });
  }
  const product = prodRes.rows[0];
  if (!product) throw Object.assign(new Error('Product not found or inactive.'), { status: 404 });

  let variantRes;
  if (rawItem.variantId) {
    variantRes = await tx.query(`SELECT * FROM product_variants WHERE id = $1 AND product_id = $2`, [Number(rawItem.variantId), product.id]);
  } else {
    variantRes = await tx.query(
      `SELECT * FROM product_variants WHERE product_id = $1 AND color = $2 AND size = $3 AND fit = $4`,
      [product.id, String(rawItem.color || ''), String(rawItem.size || 'M'), String(rawItem.fit || (product.fits_json?.[0] || 'Regular'))]
    );
  }
  const variant = variantRes.rows[0];
  if (!variant) {
    throw Object.assign(new Error(`Selected variant unavailable for ${product.name} (${rawItem.color || ''}/${rawItem.size || ''}/${rawItem.fit || ''}).`), { status: 400 });
  }
  return { product, variant };
}

async function canAccessOrder(req, order) {
  const user = await getSessionUser(req);
  if (user && (user.role === 'admin' || order.user_id === user.id)) return { allowed: true, user };
  if (req.query.orderNumber && req.query.phone &&
      req.query.orderNumber === order.order_number &&
      req.query.phone.replace(/\D/g, '').slice(-10) === String(order.customer_phone || '').replace(/\D/g, '').slice(-10)) {
    return { allowed: true, user: null };
  }
  return { allowed: false, user };
}

function registerOrderRoutes(router) {
  router.post('/api/orders', async (req, res) => {
    const user = await getSessionUser(req);
    const b = await parseJsonBody(req);
    const itemsInput = Array.isArray(b.items) ? b.items : [];
    if (!itemsInput.length) {
      return sendError(res, 400, 'Your bag is empty.', 'EMPTY_BAG');
    }

    const customerName = String(b.customerName || user?.name || '').trim();
    const customerEmail = String(b.customerEmail || user?.email || '').trim();
    const customerPhone = String(b.customerPhone || user?.phone || '').trim();
    const deliveryMode = b.deliveryMode === 'Pickup in Puducherry' ? 'Pickup in Puducherry' : 'Delivery';
    const paymentMethod = ['cod', 'whatsapp_confirm', 'online_mock'].includes(b.paymentMethod) ? b.paymentMethod : 'cod';
    const requestedMethod = String(b.shippingMethod || 'standard').toLowerCase();

    if (!customerName || !customerPhone) {
      return sendError(res, 400, 'Customer name and phone are required.', 'MISSING_CONTACT');
    }

    let addr = b.address && typeof b.address === 'object' ? b.address : {};
    if (deliveryMode === 'Delivery') {
      if (b.addressId && user) {
        const addrRes = await db.query(`SELECT * FROM addresses WHERE id = $1 AND user_id = $2`, [Number(b.addressId), user.id]);
        if (!addrRes.rows.length) return sendError(res, 404, 'Selected address not found.', 'ADDRESS_NOT_FOUND');
        addr = addrRes.rows[0];
      }
      if (!addr.line1 || !addr.city || !addr.state || !/^[1-9]\d{5}$/.test(String(addr.pincode || ''))) {
        return sendError(res, 400, 'Complete delivery address with a valid 6-digit PIN code is required.', 'INVALID_ADDRESS');
      }
    }

    const created = await db.transaction(async tx => {
      const seller = await getSellerConfig(tx);
      const buyerState = deliveryMode === 'Pickup in Puducherry' ? seller.state : addr.state;
      const resolvedLines = [];
      let subtotal = 0;
      let totalWeightGrams = 0;

      for (const rawItem of itemsInput) {
        const qty = Number(rawItem.qty || 1);
        if (!Number.isInteger(qty) || qty < 1 || qty > 999) {
          throw Object.assign(new Error('Invalid item quantity.'), { status: 400 });
        }
        const { product, variant } = await resolveOrderLineProduct(tx, rawItem);

        // Atomic stock decrement preventing overselling
        const decRes = await tx.query(
          `UPDATE product_variants
           SET stock = stock - $1, updated_at = NOW()
           WHERE id = $2 AND stock >= $1 AND is_active = TRUE
           RETURNING *`,
          [qty, variant.id]
        );
        if (!decRes.rows.length) {
          throw Object.assign(
            new Error(`Insufficient stock for ${product.name} (${variant.color}, ${variant.size}, ${variant.fit}).`),
            { status: 409, code: 'OUT_OF_STOCK' }
          );
        }

        const unitPrice = Number(variant.price_inr ?? product.base_price_inr);
        const lineSub = round2(unitPrice * qty);
        subtotal = round2(subtotal + lineSub);
        totalWeightGrams += Number(product.weight_grams || 220) * qty;
        resolvedLines.push({
          product,
          variant,
          qty,
          unitPrice,
          lineSub,
          printPosition: String(rawItem.position || (product.positions_json?.[0] || '')),
          customText: String(rawItem.text || '').trim()
        });
      }

      let couponResult = null;
      let discountInr = 0;
      let freeShippingCoupon = false;
      if (b.couponCode && String(b.couponCode).trim()) {
        couponResult = await validateCoupon(tx, b.couponCode, subtotal, user?.id || null);
        if (!couponResult.valid) {
          throw Object.assign(new Error(couponResult.error), { status: 400, code: 'INVALID_COUPON' });
        }
        const incCoupon = await tx.query(
          `UPDATE coupons SET used_count = used_count + 1
           WHERE id = $1 AND (usage_limit IS NULL OR used_count < usage_limit)
           RETURNING id`,
          [couponResult.coupon.id]
        );
        if (!incCoupon.rows.length) {
          throw Object.assign(new Error('Coupon usage limit reached.'), { status: 400, code: 'COUPON_EXHAUSTED' });
        }
        discountInr = couponResult.discountInr;
        freeShippingCoupon = couponResult.freeShipping;
      }

      const subtotalAfterDiscount = round2(Math.max(0, subtotal - discountInr));
      let shippingInr = 0;
      let shippingMethod = 'pickup';

      if (deliveryMode === 'Delivery') {
        const shipQuote = await calculateShippingOptions(tx, {
          pincode: addr.pincode,
          subtotalAfterDiscount,
          totalWeightGrams,
          freeShippingCoupon
        });
        if (!shipQuote.serviceable) {
          throw Object.assign(new Error(`Delivery is unavailable for PIN ${addr.pincode}.`), { status: 400, code: 'PIN_UNSERVICEABLE' });
        }
        if (paymentMethod === 'cod' && shipQuote.pinInfo && !shipQuote.pinInfo.cod_available) {
          throw Object.assign(new Error(`Cash on Delivery is unavailable for PIN ${addr.pincode}. Please choose another payment method.`), { status: 400, code: 'COD_UNAVAILABLE' });
        }
        const chosen = shipQuote.methods.find(m => m.method === requestedMethod) || shipQuote.methods[0];
        if (!chosen) {
          throw Object.assign(new Error('No shipping method available for this order.'), { status: 400 });
        }
        shippingMethod = chosen.method;
        shippingInr = chosen.rateInr;
      }

      // Allocate discount proportionally and compute per-item GST split
      let discountRemaining = discountInr;
      let totalTaxable = 0;
      let totalCgst = 0;
      let totalSgst = 0;
      let totalIgst = 0;

      const computedItems = resolvedLines.map((line, idx) => {
        const itemDiscount = idx === resolvedLines.length - 1
          ? round2(discountRemaining)
          : round2(subtotal > 0 ? (discountInr * line.lineSub) / subtotal : 0);
        discountRemaining = round2(discountRemaining - itemDiscount);
        const taxableValue = round2(Math.max(0, line.lineSub - itemDiscount));
        const split = computeGstSplit({
          taxableValue,
          gstRate: line.product.gst_rate,
          sellerState: seller.state,
          buyerState
        });
        const lineTotal = round2(taxableValue + split.totalGstInr);

        totalTaxable = round2(totalTaxable + taxableValue);
        totalCgst = round2(totalCgst + split.cgstInr);
        totalSgst = round2(totalSgst + split.sgstInr);
        totalIgst = round2(totalIgst + split.igstInr);

        return {
          ...line,
          itemDiscount,
          taxableValue,
          cgstInr: split.cgstInr,
          sgstInr: split.sgstInr,
          igstInr: split.igstInr,
          lineTotal
        };
      });

      const totalGst = round2(totalCgst + totalSgst + totalIgst);
      const grandTotal = round2(totalTaxable + totalGst + shippingInr);
      const orderNumber = `AIEL-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;

      const orderRes = await tx.query(
        `INSERT INTO orders
         (order_number, user_id, customer_name, customer_email, customer_phone, shipping_address_json, delivery_mode, shipping_method, payment_method, payment_status, status, coupon_code, subtotal_inr, discount_inr, shipping_inr, taxable_value_inr, cgst_inr, sgst_inr, igst_inr, total_gst_inr, total_inr, needed_by, notes)
         VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10,'placed',$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)
         RETURNING *`,
        [
          orderNumber, user?.id || null, customerName, customerEmail, customerPhone,
          JSON.stringify(deliveryMode === 'Delivery' ? addr : { city: 'Puducherry', state: seller.state, line1: 'Store Pickup' }),
          deliveryMode, shippingMethod, paymentMethod,
          paymentMethod === 'online_mock' ? 'paid' : 'pending',
          couponResult ? couponResult.coupon.code : null,
          subtotal, discountInr, shippingInr, totalTaxable, totalCgst, totalSgst, totalIgst, totalGst, grandTotal,
          String(b.neededBy || ''), String(b.notes || '')
        ]
      );
      const order = orderRes.rows[0];

      const insertedItems = [];
      for (const ci of computedItems) {
        const itRes = await tx.query(
          `INSERT INTO order_items
           (order_id, product_id, variant_id, product_name, hsn_code, gst_rate, color, size, fit, print_position, custom_text, qty, unit_price_inr, discount_inr, taxable_value_inr, cgst_inr, sgst_inr, igst_inr, line_total_inr)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
           RETURNING *`,
          [
            order.id, ci.product.id, ci.variant.id, ci.product.name, ci.product.hsn_code, ci.product.gst_rate,
            ci.variant.color, ci.variant.size, ci.variant.fit, ci.printPosition, ci.customText,
            ci.qty, ci.unitPrice, ci.itemDiscount, ci.taxableValue, ci.cgstInr, ci.sgstInr, ci.igstInr, ci.lineTotal
          ]
        );
        insertedItems.push(itRes.rows[0]);
      }

      if (couponResult) {
        await tx.query(
          `INSERT INTO coupon_usages (coupon_id, user_id, order_id, discount_amount) VALUES ($1,$2,$3,$4)`,
          [couponResult.coupon.id, user?.id || null, order.id, discountInr]
        );
      }

      const invoice = await createInvoiceInTx(tx, {
        order,
        items: insertedItems,
        docType: 'INV',
        sellerConfig: seller
      });

      return { order, items: insertedItems, invoice };
    });

    sendJson(res, 201, created);
  });

  router.get('/api/orders', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const ordersRes = await db.query(
      `SELECT o.*, s.awb_number, s.courier_provider, s.status AS shipment_status, s.events_json AS tracking_events,
              inv.invoice_number
       FROM orders o
       LEFT JOIN shipments s ON s.order_id = o.id
       LEFT JOIN invoices inv ON inv.order_id = o.id AND inv.doc_type = 'INV'
       WHERE o.user_id = $1
       ORDER BY o.created_at DESC`,
      [user.id]
    );
    const out = [];
    for (const o of ordersRes.rows) {
      const itemsRes = await db.query(`SELECT * FROM order_items WHERE order_id = $1 ORDER BY id ASC`, [o.id]);
      const refundsRes = await db.query(
        `SELECT r.*, cn.invoice_number AS credit_note_number
         FROM refunds r LEFT JOIN invoices cn ON cn.id = r.credit_note_id
         WHERE r.order_id = $1 ORDER BY r.created_at DESC`,
        [o.id]
      );
      out.push({ ...o, items: itemsRes.rows, refunds: refundsRes.rows });
    }
    sendJson(res, 200, { orders: out });
  });

  router.get('/api/orders/track', async (req, res) => {
    const awb = String(req.query.awb || '').trim();
    const orderNumber = String(req.query.orderNumber || '').trim();
    let orderRes;
    if (awb) {
      orderRes = await db.query(
        `SELECT o.id, o.order_number, o.status, o.delivery_mode, o.shipping_method, o.created_at,
                s.courier_provider, s.awb_number, s.status AS shipment_status, s.tracking_url, s.events_json
         FROM shipments s JOIN orders o ON o.id = s.order_id WHERE s.awb_number = $1`,
        [awb]
      );
    } else if (orderNumber) {
      orderRes = await db.query(
        `SELECT o.id, o.order_number, o.status, o.delivery_mode, o.shipping_method, o.created_at,
                s.courier_provider, s.awb_number, s.status AS shipment_status, s.tracking_url, s.events_json
         FROM orders o LEFT JOIN shipments s ON s.order_id = o.id WHERE o.order_number = $1`,
        [orderNumber]
      );
    } else {
      return sendError(res, 400, 'Provide awb or orderNumber.', 'MISSING_QUERY');
    }
    if (!orderRes.rows.length) return sendError(res, 404, 'Tracking record not found.', 'NOT_FOUND');
    sendJson(res, 200, { tracking: orderRes.rows[0] });
  });

  router.get('/api/orders/:id', async (req, res) => {
    const orderRes = await db.query(`SELECT * FROM orders WHERE id = $1`, [Number(req.params.id)]);
    if (!orderRes.rows.length) return sendError(res, 404, 'Order not found.', 'NOT_FOUND');
    const order = orderRes.rows[0];
    const access = await canAccessOrder(req, order);
    if (!access.allowed) return sendError(res, 403, 'Access denied.', 'FORBIDDEN');

    const [itemsRes, shipRes, invRes, refRes] = await Promise.all([
      db.query(`SELECT * FROM order_items WHERE order_id = $1 ORDER BY id ASC`, [order.id]),
      db.query(`SELECT * FROM shipments WHERE order_id = $1`, [order.id]),
      db.query(`SELECT * FROM invoices WHERE order_id = $1 ORDER BY id ASC`, [order.id]),
      db.query(`SELECT * FROM refunds WHERE order_id = $1 ORDER BY id DESC`, [order.id])
    ]);
    sendJson(res, 200, {
      order,
      items: itemsRes.rows,
      shipment: shipRes.rows[0] || null,
      invoices: invRes.rows,
      refunds: refRes.rows
    });
  });

  router.post('/api/orders/:id/cancel', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const orderId = Number(req.params.id);

    const updated = await db.transaction(async tx => {
      const oRes = await tx.query(`SELECT * FROM orders WHERE id = $1 FOR UPDATE`, [orderId]);
      const order = oRes.rows[0];
      if (!order) throw Object.assign(new Error('Order not found.'), { status: 404 });
      if (order.user_id !== user.id && user.role !== 'admin') throw Object.assign(new Error('Access denied.'), { status: 403 });
      if (order.status !== 'placed') throw Object.assign(new Error(`Cannot cancel order in status "${order.status}".`), { status: 400 });

      const itemsRes = await tx.query(`SELECT * FROM order_items WHERE order_id = $1`, [order.id]);
      for (const it of itemsRes.rows) {
        if (it.variant_id) {
          await tx.query(`UPDATE product_variants SET stock = stock + $1, updated_at = NOW() WHERE id = $2`, [it.qty, it.variant_id]);
        }
      }
      const upd = await tx.query(`UPDATE orders SET status = 'cancelled', updated_at = NOW() WHERE id = $1 RETURNING *`, [order.id]);
      return upd.rows[0];
    });
    sendJson(res, 200, { order: updated });
  });

  router.post('/api/orders/:id/reorder', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const oRes = await db.query(`SELECT * FROM orders WHERE id = $1 AND user_id = $2`, [Number(req.params.id), user.id]);
    if (!oRes.rows.length) return sendError(res, 404, 'Order not found.', 'NOT_FOUND');

    const itemsRes = await db.query(
      `SELECT oi.*, p.tier_index FROM order_items oi LEFT JOIN products p ON p.id = oi.product_id WHERE oi.order_id = $1`,
      [oRes.rows[0].id]
    );
    const bagItems = itemsRes.rows.map(it => ({
      tier: it.tier_index ?? 0,
      productId: it.product_id,
      variantId: it.variant_id,
      qty: it.qty,
      size: it.size,
      color: it.color,
      fit: it.fit,
      position: it.print_position || 'Centre front',
      text: it.custom_text || '',
      art: null,
      logo: null
    }));
    sendJson(res, 200, { bagItems });
  });

  router.get('/api/orders/:id/invoice.pdf', async (req, res) => {
    const orderRes = await db.query(`SELECT * FROM orders WHERE id = $1`, [Number(req.params.id)]);
    if (!orderRes.rows.length) return sendError(res, 404, 'Order not found.', 'NOT_FOUND');
    const order = orderRes.rows[0];
    const access = await canAccessOrder(req, order);
    if (!access.allowed) return sendError(res, 403, 'Access denied.', 'FORBIDDEN');

    const invRes = await db.query(
      `SELECT * FROM invoices WHERE order_id = $1 AND doc_type = 'INV' ORDER BY id DESC LIMIT 1`,
      [order.id]
    );
    if (!invRes.rows.length) return sendError(res, 404, 'Invoice not found.', 'NOT_FOUND');
    const invoice = invRes.rows[0];
    const pdfBuf = await renderInvoicePdfBuffer(invoice, order.order_number);
    const safeName = invoice.invoice_number.replace(/[^A-Za-z0-9_-]/g, '-');
    res.writeHead(200, {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${safeName}.pdf"`,
      'Content-Length': pdfBuf.length
    });
    res.end(pdfBuf);
  });
}

module.exports = { registerOrderRoutes };
