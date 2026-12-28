'use strict';
const db = require('../db');
const { parseJsonBody, sendJson, sendText, sendError, toCsv } = require('../http-utils');
const { requireAdmin } = require('../auth');
const { getCourierAdapter } = require('../services/courier');
const { createInvoiceInTx } = require('../services/invoice');

function registerAdminRoutes(router) {
  // Orders
  router.get('/api/admin/orders', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const { status, q } = req.query;
    const clauses = [];
    const params = [];
    if (status) {
      params.push(status);
      clauses.push(`o.status = $${params.length}`);
    }
    if (q) {
      params.push(`%${q}%`);
      clauses.push(`(o.order_number ILIKE $${params.length} OR o.customer_name ILIKE $${params.length} OR o.customer_phone ILIKE $${params.length})`);
    }
    const where = clauses.length ? 'WHERE ' + clauses.join(' AND ') : '';
    const rows = await db.query(
      `SELECT o.*, s.awb_number, s.courier_provider, s.status AS shipment_status, inv.invoice_number
       FROM orders o
       LEFT JOIN shipments s ON s.order_id = o.id
       LEFT JOIN invoices inv ON inv.order_id = o.id AND inv.doc_type = 'INV'
       ${where}
       ORDER BY o.created_at DESC`,
      params
    );
    sendJson(res, 200, { orders: rows.rows });
  });

  router.patch('/api/admin/orders/:id/status', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const b = await parseJsonBody(req);
    const nextStatus = String(b.status || '').trim();
    if (!['placed', 'packed', 'shipped', 'delivered', 'cancelled'].includes(nextStatus)) {
      return sendError(res, 400, 'Invalid order status.', 'INVALID_STATUS');
    }

    const updated = await db.transaction(async tx => {
      const oRes = await tx.query(`SELECT * FROM orders WHERE id = $1 FOR UPDATE`, [Number(req.params.id)]);
      const order = oRes.rows[0];
      if (!order) throw Object.assign(new Error('Order not found.'), { status: 404 });

      if (nextStatus === 'cancelled' && order.status !== 'cancelled') {
        const itemsRes = await tx.query(`SELECT * FROM order_items WHERE order_id = $1`, [order.id]);
        for (const it of itemsRes.rows) {
          if (it.variant_id) {
            await tx.query(`UPDATE product_variants SET stock = stock + $1, updated_at = NOW() WHERE id = $2`, [it.qty, it.variant_id]);
          }
        }
      }
      const upd = await tx.query(`UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *`, [nextStatus, order.id]);
      return upd.rows[0];
    });
    sendJson(res, 200, { order: updated });
  });

  router.post('/api/admin/orders/:id/shipment', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const b = await parseJsonBody(req);
    const orderId = Number(req.params.id);

    const oRes = await db.query(`SELECT * FROM orders WHERE id = $1`, [orderId]);
    if (!oRes.rows.length) return sendError(res, 404, 'Order not found.', 'NOT_FOUND');
    const order = oRes.rows[0];
    const itemsRes = await db.query(`SELECT * FROM order_items WHERE order_id = $1`, [order.id]);

    const adapter = getCourierAdapter(b.provider || null);
    const created = await adapter.createShipment({
      order,
      items: itemsRes.rows,
      address: order.shipping_address_json || {}
    });

    const shipment = await db.transaction(async tx => {
      const ins = await tx.query(
        `INSERT INTO shipments (order_id, courier_provider, awb_number, status, tracking_url, events_json)
         VALUES ($1,$2,$3,$4,$5,$6::jsonb)
         ON CONFLICT (order_id) DO UPDATE SET
           courier_provider = EXCLUDED.courier_provider,
           awb_number = EXCLUDED.awb_number,
           status = EXCLUDED.status,
           tracking_url = EXCLUDED.tracking_url,
           events_json = shipments.events_json || EXCLUDED.events_json,
           updated_at = NOW()
         RETURNING *`,
        [order.id, created.provider, created.awbNumber, created.status, created.trackingUrl, JSON.stringify([created.event])]
      );
      await tx.query(`UPDATE orders SET status = 'shipped', updated_at = NOW() WHERE id = $1 AND status IN ('placed','packed')`, [order.id]);
      return ins.rows[0];
    });
    sendJson(res, 201, { shipment });
  });

  // Inventory
  router.get('/api/admin/inventory', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const rows = await db.query(
      `SELECT pv.*, p.name AS product_name, p.slug, p.base_price_inr
       FROM product_variants pv
       JOIN products p ON p.id = pv.product_id
       ORDER BY (pv.stock <= pv.low_stock_threshold) DESC, p.id ASC, pv.id ASC`
    );
    const variants = rows.rows.map(v => ({
      ...v,
      price_inr: Number(v.price_inr ?? v.base_price_inr),
      isLowStock: Number(v.stock) <= Number(v.low_stock_threshold)
    }));
    sendJson(res, 200, {
      variants,
      lowStockCount: variants.filter(v => v.isLowStock).length
    });
  });

  router.patch('/api/admin/variants/:id/stock', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const b = await parseJsonBody(req);
    const stock = b.stock !== undefined ? Number(b.stock) : undefined;
    const lowThresh = b.low_stock_threshold !== undefined ? Number(b.low_stock_threshold) : undefined;
    const priceInr = b.price_inr !== undefined ? Number(b.price_inr) : undefined;

    if (stock !== undefined && (!Number.isInteger(stock) || stock < 0)) {
      return sendError(res, 400, 'Stock must be a non-negative integer.', 'INVALID_STOCK');
    }
    const upd = await db.query(
      `UPDATE product_variants
       SET stock = COALESCE($1, stock),
           low_stock_threshold = COALESCE($2, low_stock_threshold),
           price_inr = COALESCE($3, price_inr),
           updated_at = NOW()
       WHERE id = $4 RETURNING *`,
      [stock ?? null, lowThresh ?? null, priceInr ?? null, Number(req.params.id)]
    );
    if (!upd.rows.length) return sendError(res, 404, 'Variant not found.', 'NOT_FOUND');
    sendJson(res, 200, { variant: upd.rows[0] });
  });

  // Refunds
  router.get('/api/admin/refunds', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const rows = await db.query(
      `SELECT r.*, o.order_number, o.customer_name, o.total_inr AS order_total_inr, cn.invoice_number AS credit_note_number
       FROM refunds r
       JOIN orders o ON o.id = r.order_id
       LEFT JOIN invoices cn ON cn.id = r.credit_note_id
       ORDER BY r.created_at DESC`
    );
    sendJson(res, 200, { refunds: rows.rows });
  });

  router.post('/api/admin/refunds/:id/decision', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const b = await parseJsonBody(req);
    const action = b.action === 'reject' ? 'reject' : 'approve';
    const restock = b.restockItems !== undefined ? Boolean(b.restockItems) : null;
    const adminNote = String(b.adminNote || '').trim();

    const result = await db.transaction(async tx => {
      const rRes = await tx.query(`SELECT * FROM refunds WHERE id = $1 FOR UPDATE`, [Number(req.params.id)]);
      const refund = rRes.rows[0];
      if (!refund) throw Object.assign(new Error('Refund not found.'), { status: 404 });
      if (refund.status !== 'requested') {
        throw Object.assign(new Error(`Refund already ${refund.status}.`), { status: 400 });
      }

      if (action === 'reject') {
        const upd = await tx.query(
          `UPDATE refunds SET status = 'rejected', admin_note = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
          [adminNote, refund.id]
        );
        return { refund: upd.rows[0], creditNote: null };
      }

      const shouldRestock = restock !== null ? restock : refund.restock_items;
      const oRes = await tx.query(`SELECT * FROM orders WHERE id = $1 FOR UPDATE`, [refund.order_id]);
      const order = oRes.rows[0];
      const itemsRes = await tx.query(`SELECT * FROM order_items WHERE order_id = $1`, [order.id]);

      if (shouldRestock && !refund.restocked) {
        for (const it of itemsRes.rows) {
          if (it.variant_id) {
            await tx.query(`UPDATE product_variants SET stock = stock + $1, updated_at = NOW() WHERE id = $2`, [it.qty, it.variant_id]);
          }
        }
      }

      const creditNote = await createInvoiceInTx(tx, {
        order,
        items: itemsRes.rows,
        docType: 'CN',
        refund
      });

      const updRef = await tx.query(
        `UPDATE refunds
         SET status = 'processed', restock_items = $1, restocked = $2, credit_note_id = $3, admin_note = $4, updated_at = NOW()
         WHERE id = $5 RETURNING *`,
        [shouldRestock, shouldRestock, creditNote.id, adminNote, refund.id]
      );
      await tx.query(
        `UPDATE orders SET payment_status = $1, updated_at = NOW() WHERE id = $2`,
        [refund.refund_type === 'full' ? 'refunded' : 'partially_refunded', order.id]
      );
      return { refund: updRef.rows[0], creditNote };
    });

    sendJson(res, 200, result);
  });

  // Products CRUD
  router.get('/api/admin/products', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const prods = await db.query(`SELECT * FROM products ORDER BY id ASC`);
    const vars = await db.query(`SELECT * FROM product_variants ORDER BY product_id ASC, id ASC`);
    const rels = await db.query(`SELECT * FROM product_relations ORDER BY product_id ASC, sort_order ASC`);
    sendJson(res, 200, { products: prods.rows, variants: vars.rows, relations: rels.rows });
  });

  router.post('/api/admin/products', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const b = await parseJsonBody(req);
    const name = String(b.name || '').trim();
    const slug = String(b.slug || name.toLowerCase().replace(/[^a-z0-9]+/g, '-')).replace(/(^-|-$)/g, '');
    if (!name || !slug) return sendError(res, 400, 'Product name and slug are required.', 'INVALID_PRODUCT');

    const created = await db.transaction(async tx => {
      const resProd = await tx.query(
        `INSERT INTO products (slug, name, category, description, print_label, print_format, print_dimensions_cm, fabric_weight, fits_json, positions_json, base_price_inr, hsn_code, gst_rate, weight_grams, image_url, is_active)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,$11,$12,$13,$14,$15,$16)
         RETURNING *`,
        [
          slug, name, String(b.category || 'Custom Tees'), String(b.description || ''),
          String(b.print_label || 'Custom Print'), String(b.print_format || 'A4'),
          String(b.print_dimensions_cm || '21 × 29.7 cm'), String(b.fabric_weight || '180–200 GSM'),
          JSON.stringify(b.fits || ['Regular']), JSON.stringify(b.positions || ['Centre front', 'Back']),
          Number(b.base_price_inr || 599), String(b.hsn_code || '6109'), Number(b.gst_rate ?? 5),
          Number(b.weight_grams || 220), String(b.image_url || 'assets/collection.webp'),
          b.is_active !== false
        ]
      );
      const prod = resProd.rows[0];
      if (Array.isArray(b.variants)) {
        for (const v of b.variants) {
          await tx.query(
            `INSERT INTO product_variants (product_id, sku, color, color_hex, size, fit, price_inr, stock, low_stock_threshold)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
            [prod.id, v.sku || `${slug.toUpperCase()}-${v.color}-${v.size}`, v.color || 'Black', v.color_hex || '#28282f', v.size || 'M', v.fit || 'Regular', v.price_inr ?? prod.base_price_inr, Number(v.stock ?? 10), Number(v.low_stock_threshold ?? 5)]
          );
        }
      }
      return prod;
    });
    sendJson(res, 201, { product: created });
  });

  router.put('/api/admin/products/:id', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const b = await parseJsonBody(req);
    const id = Number(req.params.id);
    const curRes = await db.query(`SELECT * FROM products WHERE id = $1`, [id]);
    if (!curRes.rows.length) return sendError(res, 404, 'Product not found.', 'NOT_FOUND');
    const c = curRes.rows[0];

    const upd = await db.query(
      `UPDATE products SET
        name=$1, category=$2, description=$3, print_label=$4, base_price_inr=$5,
        hsn_code=$6, gst_rate=$7, weight_grams=$8, image_url=$9, is_active=$10, updated_at=NOW()
       WHERE id=$11 RETURNING *`,
      [
        b.name ?? c.name, b.category ?? c.category, b.description ?? c.description,
        b.print_label ?? c.print_label, b.base_price_inr ?? c.base_price_inr,
        b.hsn_code ?? c.hsn_code, b.gst_rate ?? c.gst_rate, b.weight_grams ?? c.weight_grams,
        b.image_url ?? c.image_url, b.is_active ?? c.is_active, id
      ]
    );

    if (Array.isArray(b.relatedIds)) {
      await db.query(`DELETE FROM product_relations WHERE product_id = $1 AND relation_type = 'related'`, [id]);
      for (let i = 0; i < b.relatedIds.length; i++) {
        await db.query(
          `INSERT INTO product_relations (product_id, related_product_id, relation_type, sort_order) VALUES ($1,$2,'related',$3) ON CONFLICT DO NOTHING`,
          [id, Number(b.relatedIds[i]), i + 1]
        );
      }
    }
    sendJson(res, 200, { product: upd.rows[0] });
  });

  router.post('/api/admin/products/:id/variants', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const b = await parseJsonBody(req);
    const productId = Number(req.params.id);
    const ins = await db.query(
      `INSERT INTO product_variants (product_id, sku, color, color_hex, size, fit, price_inr, stock, low_stock_threshold)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [productId, b.sku, b.color, b.color_hex || '#28282f', b.size, b.fit || 'Regular', b.price_inr ?? null, Number(b.stock || 0), Number(b.low_stock_threshold || 5)]
    );
    sendJson(res, 201, { variant: ins.rows[0] });
  });

  router.delete('/api/admin/products/:id', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const upd = await db.query(`UPDATE products SET is_active = FALSE, updated_at = NOW() WHERE id = $1 RETURNING id`, [Number(req.params.id)]);
    if (!upd.rows.length) return sendError(res, 404, 'Product not found.', 'NOT_FOUND');
    sendJson(res, 200, { ok: true });
  });

  // Coupons CRUD
  router.get('/api/admin/coupons', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const coupons = await db.query(`SELECT * FROM coupons ORDER BY id DESC`);
    const usages = await db.query(
      `SELECT cu.*, c.code, o.order_number, u.email
       FROM coupon_usages cu
       JOIN coupons c ON c.id = cu.coupon_id
       JOIN orders o ON o.id = cu.order_id
       LEFT JOIN users u ON u.id = cu.user_id
       ORDER BY cu.used_at DESC LIMIT 50`
    );
    sendJson(res, 200, { coupons: coupons.rows, usages: usages.rows });
  });

  router.post('/api/admin/coupons', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const b = await parseJsonBody(req);
    const code = String(b.code || '').trim().toUpperCase();
    if (!code || !['percentage', 'flat', 'free_shipping'].includes(b.type)) {
      return sendError(res, 400, 'Valid coupon code and type are required.', 'INVALID_COUPON');
    }
    const ins = await db.query(
      `INSERT INTO coupons (code, type, value, min_order_value, max_discount, expires_at, usage_limit, per_user_limit, is_active)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [
        code, b.type, Number(b.value || 0), Number(b.min_order_value || 0),
        b.max_discount !== undefined && b.max_discount !== '' && b.max_discount !== null ? Number(b.max_discount) : null,
        b.expires_at || null,
        b.usage_limit !== undefined && b.usage_limit !== '' && b.usage_limit !== null ? Number(b.usage_limit) : null,
        Number(b.per_user_limit ?? 1),
        b.is_active !== false
      ]
    );
    sendJson(res, 201, { coupon: ins.rows[0] });
  });

  router.put('/api/admin/coupons/:id', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const b = await parseJsonBody(req);
    const cur = await db.query(`SELECT * FROM coupons WHERE id = $1`, [Number(req.params.id)]);
    if (!cur.rows.length) return sendError(res, 404, 'Coupon not found.', 'NOT_FOUND');
    const c = cur.rows[0];
    const upd = await db.query(
      `UPDATE coupons SET is_active=$1, value=$2, min_order_value=$3, usage_limit=$4, per_user_limit=$5 WHERE id=$6 RETURNING *`,
      [b.is_active ?? c.is_active, b.value ?? c.value, b.min_order_value ?? c.min_order_value, b.usage_limit ?? c.usage_limit, b.per_user_limit ?? c.per_user_limit, c.id]
    );
    sendJson(res, 200, { coupon: upd.rows[0] });
  });

  router.delete('/api/admin/coupons/:id', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    await db.query(`DELETE FROM coupons WHERE id = $1`, [Number(req.params.id)]);
    sendJson(res, 200, { ok: true });
  });

  // Reviews moderation
  router.get('/api/admin/reviews', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const rows = await db.query(
      `SELECT r.*, p.name AS product_name, u.name AS author_name, u.email AS author_email
       FROM reviews r
       JOIN products p ON p.id = r.product_id
       JOIN users u ON u.id = r.user_id
       ORDER BY r.created_at DESC`
    );
    sendJson(res, 200, { reviews: rows.rows });
  });

  router.patch('/api/admin/reviews/:id', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const b = await parseJsonBody(req);
    if (!['approved', 'pending', 'hidden'].includes(b.status)) {
      return sendError(res, 400, 'Invalid review status.', 'INVALID_STATUS');
    }
    const upd = await db.query(`UPDATE reviews SET status=$1, updated_at=NOW() WHERE id=$2 RETURNING *`, [b.status, Number(req.params.id)]);
    if (!upd.rows.length) return sendError(res, 404, 'Review not found.', 'NOT_FOUND');
    sendJson(res, 200, { review: upd.rows[0] });
  });

  router.delete('/api/admin/reviews/:id', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    await db.query(`DELETE FROM reviews WHERE id = $1`, [Number(req.params.id)]);
    sendJson(res, 200, { ok: true });
  });

  // Shipping & Settings
  router.get('/api/admin/shipping-config', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const [rules, pincodes] = await Promise.all([
      db.query(`SELECT * FROM shipping_rules ORDER BY id ASC`),
      db.query(`SELECT * FROM pincodes ORDER BY pincode ASC`)
    ]);
    sendJson(res, 200, { rules: rules.rows, pincodes: pincodes.rows });
  });

  router.post('/api/admin/pincodes', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const b = await parseJsonBody(req);
    if (!/^[1-9]\d{5}$/.test(String(b.pincode || ''))) {
      return sendError(res, 400, 'Valid 6-digit pincode is required.', 'INVALID_PINCODE');
    }
    const resPin = await db.query(
      `INSERT INTO pincodes (pincode, city, state, zone, serviceable, cod_available, estimated_days_standard, estimated_days_express, surcharge_inr)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (pincode) DO UPDATE SET
         city=EXCLUDED.city, state=EXCLUDED.state, zone=EXCLUDED.zone, serviceable=EXCLUDED.serviceable,
         cod_available=EXCLUDED.cod_available, estimated_days_standard=EXCLUDED.estimated_days_standard,
         estimated_days_express=EXCLUDED.estimated_days_express, surcharge_inr=EXCLUDED.surcharge_inr
       RETURNING *`,
      [b.pincode, b.city || '', b.state || '', b.zone || 'rest_of_india', b.serviceable !== false, b.cod_available !== false, Number(b.estimated_days_standard || 5), Number(b.estimated_days_express || 2), Number(b.surcharge_inr || 0)]
    );
    sendJson(res, 201, { pincode: resPin.rows[0] });
  });

  router.put('/api/admin/shipping-rules/:id', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const b = await parseJsonBody(req);
    const upd = await db.query(
      `UPDATE shipping_rules SET base_rate_inr=$1, per_500g_inr=$2, free_threshold_inr=$3, is_active=$4 WHERE id=$5 RETURNING *`,
      [Number(b.base_rate_inr || 0), Number(b.per_500g_inr || 0), b.free_threshold_inr === null || b.free_threshold_inr === '' ? null : Number(b.free_threshold_inr), b.is_active !== false, Number(req.params.id)]
    );
    if (!upd.rows.length) return sendError(res, 404, 'Shipping rule not found.', 'NOT_FOUND');
    sendJson(res, 200, { rule: upd.rows[0] });
  });

  router.get('/api/admin/settings', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const rows = await db.query(`SELECT key, value_json FROM app_settings`);
    sendJson(res, 200, { settings: Object.fromEntries(rows.rows.map(r => [r.key, r.value_json])) });
  });

  router.put('/api/admin/settings', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const b = await parseJsonBody(req);
    for (const key of ['seller', 'feature_flags']) {
      if (b[key] && typeof b[key] === 'object') {
        await db.query(
          `INSERT INTO app_settings (key, value_json, updated_at) VALUES ($1, $2::jsonb, NOW())
           ON CONFLICT (key) DO UPDATE SET value_json = EXCLUDED.value_json, updated_at = NOW()`,
          [key, JSON.stringify(b[key])]
        );
      }
    }
    const rows = await db.query(`SELECT key, value_json FROM app_settings`);
    sendJson(res, 200, { settings: Object.fromEntries(rows.rows.map(r => [r.key, r.value_json])) });
  });

  // Reports & Admin CSV Exports
  router.get('/api/admin/reports', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const [byDay, byMonth, topProducts, couponUsage, stockLevels, taxSummary] = await Promise.all([
      db.query(
        `SELECT TO_CHAR(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
                COUNT(*)::int AS orders,
                COALESCE(SUM(total_inr), 0)::float AS revenue_inr,
                COALESCE(SUM(total_gst_inr), 0)::float AS gst_inr
         FROM orders WHERE status != 'cancelled'
         GROUP BY 1 ORDER BY 1 DESC LIMIT 30`
      ),
      db.query(
        `SELECT TO_CHAR(created_at AT TIME ZONE 'UTC', 'YYYY-MM') AS month,
                COUNT(*)::int AS orders,
                COALESCE(SUM(total_inr), 0)::float AS revenue_inr,
                COALESCE(SUM(total_gst_inr), 0)::float AS gst_inr
         FROM orders WHERE status != 'cancelled'
         GROUP BY 1 ORDER BY 1 DESC LIMIT 12`
      ),
      db.query(
        `SELECT oi.product_name, SUM(oi.qty)::int AS units_sold, COALESCE(SUM(oi.line_total_inr), 0)::float AS revenue_inr
         FROM order_items oi JOIN orders o ON o.id = oi.order_id
         WHERE o.status != 'cancelled'
         GROUP BY oi.product_name ORDER BY units_sold DESC`
      ),
      db.query(
        `SELECT c.code, c.type, c.used_count, COALESCE(SUM(cu.discount_amount), 0)::float AS total_discount_inr
         FROM coupons c LEFT JOIN coupon_usages cu ON cu.coupon_id = c.id
         GROUP BY c.id ORDER BY c.used_count DESC`
      ),
      db.query(
        `SELECT pv.sku, p.name AS product_name, pv.color, pv.size, pv.fit, pv.stock, pv.low_stock_threshold
         FROM product_variants pv JOIN products p ON p.id = pv.product_id
         ORDER BY pv.stock ASC LIMIT 50`
      ),
      db.query(
        `SELECT COUNT(*)::int AS total_orders,
                COALESCE(SUM(taxable_value_inr), 0)::float AS taxable_value_inr,
                COALESCE(SUM(cgst_inr), 0)::float AS cgst_inr,
                COALESCE(SUM(sgst_inr), 0)::float AS sgst_inr,
                COALESCE(SUM(igst_inr), 0)::float AS igst_inr,
                COALESCE(SUM(total_gst_inr), 0)::float AS total_gst_inr,
                COALESCE(SUM(total_inr), 0)::float AS grand_total_inr
         FROM orders WHERE status != 'cancelled'`
      )
    ]);

    sendJson(res, 200, {
      salesByDay: byDay.rows,
      salesByMonth: byMonth.rows,
      topProducts: topProducts.rows,
      couponUsage: couponUsage.rows,
      stockLevels: stockLevels.rows,
      taxSummary: taxSummary.rows[0]
    });
  });

  router.get('/api/admin/export/orders.csv', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const rows = await db.query(
      `SELECT o.order_number, o.created_at, o.customer_name, o.customer_email, o.customer_phone,
              o.delivery_mode, o.shipping_method, o.payment_method, o.payment_status, o.status,
              o.coupon_code, o.subtotal_inr, o.discount_inr, o.shipping_inr, o.taxable_value_inr,
              o.cgst_inr, o.sgst_inr, o.igst_inr, o.total_gst_inr, o.total_inr, inv.invoice_number
       FROM orders o LEFT JOIN invoices inv ON inv.order_id = o.id AND inv.doc_type = 'INV'
       ORDER BY o.created_at DESC`
    );
    const cols = ['order_number', 'invoice_number', 'created_at', 'customer_name', 'customer_email', 'customer_phone', 'delivery_mode', 'shipping_method', 'payment_method', 'payment_status', 'status', 'coupon_code', 'subtotal_inr', 'discount_inr', 'shipping_inr', 'taxable_value_inr', 'cgst_inr', 'sgst_inr', 'igst_inr', 'total_gst_inr', 'total_inr'];
    return sendText(res, 200, toCsv(cols, rows.rows), 'text/csv; charset=utf-8', {
      'Content-Disposition': 'attachment; filename="aiel-orders.csv"'
    });
  });

  router.get('/api/admin/export/customers.csv', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const rows = await db.query(
      `SELECT u.id, u.email, u.name, u.phone, u.role, u.created_at,
              COUNT(o.id)::int AS order_count, COALESCE(SUM(o.total_inr), 0)::float AS total_spent_inr
       FROM users u LEFT JOIN orders o ON o.user_id = u.id AND o.status != 'cancelled'
       GROUP BY u.id ORDER BY u.created_at DESC`
    );
    const cols = ['id', 'email', 'name', 'phone', 'role', 'order_count', 'total_spent_inr', 'created_at'];
    return sendText(res, 200, toCsv(cols, rows.rows), 'text/csv; charset=utf-8', {
      'Content-Disposition': 'attachment; filename="aiel-customers.csv"'
    });
  });

  router.get('/api/admin/export/reports.csv', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const rows = await db.query(
      `SELECT TO_CHAR(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
              COUNT(*)::int AS orders,
              COALESCE(SUM(taxable_value_inr), 0)::float AS taxable_value_inr,
              COALESCE(SUM(cgst_inr), 0)::float AS cgst_inr,
              COALESCE(SUM(sgst_inr), 0)::float AS sgst_inr,
              COALESCE(SUM(igst_inr), 0)::float AS igst_inr,
              COALESCE(SUM(total_gst_inr), 0)::float AS total_gst_inr,
              COALESCE(SUM(total_inr), 0)::float AS revenue_inr
       FROM orders WHERE status != 'cancelled'
       GROUP BY 1 ORDER BY 1 DESC`
    );
    const cols = ['day', 'orders', 'taxable_value_inr', 'cgst_inr', 'sgst_inr', 'igst_inr', 'total_gst_inr', 'revenue_inr'];
    return sendText(res, 200, toCsv(cols, rows.rows), 'text/csv; charset=utf-8', {
      'Content-Disposition': 'attachment; filename="aiel-sales-tax-report.csv"'
    });
  });
}

module.exports = { registerAdminRoutes };
