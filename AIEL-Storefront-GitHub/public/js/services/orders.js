(function (global) {
  'use strict';

  const Store = global.AIELStore;
  const Auth = global.AIELAuth;
  const Catalog = global.AIELCatalog;
  const Coupons = global.AIELCoupons;
  const Shipping = global.AIELShipping;
  const Gst = global.AIELGst;

  function resolveBuyerAddress(db, session, payload) {
    if (payload.fulfillmentMode === 'pickup') {
      return {
        recipientName: String(payload.recipientName || (session && session.name) || 'Walk-in Pickup Customer').trim(),
        phone: String(payload.phone || (session && session.phone) || '').trim(),
        line1: 'Studio Pickup — Heritage Town',
        line2: '',
        city: 'Puducherry',
        state: db.settings.sellerState,
        stateCode: db.settings.sellerStateCode,
        pincode: '605001'
      };
    }

    if (payload.addressId && session) {
      const saved = db.addresses.find(function (a) { return a.id === payload.addressId && a.userId === session.id; });
      if (saved) return Object.assign({}, saved);
    }

    const pin = String(payload.pincode || '').trim();
    if (!/^[1-9]\d{5}$/.test(pin)) {
      throw new Error('Enter a valid 6-digit delivery PIN code.');
    }
    const pinInfo = Shipping.checkPincode(pin, 250);
    if (!pinInfo.serviceable) {
      throw new Error(`Sorry, delivery is currently unavailable for PIN ${pin}.`);
    }
    const stateCode = String(payload.stateCode || pinInfo.stateCode || '34').padStart(2, '0');
    const stateRow = Store.INDIAN_STATES.find(function (s) { return s[0] === stateCode; });
    return {
      recipientName: String(payload.recipientName || (session && session.name) || 'Customer').trim(),
      phone: String(payload.phone || (session && session.phone) || '').trim(),
      line1: String(payload.line1 || `Delivery PIN ${pin}`).trim(),
      line2: String(payload.line2 || '').trim(),
      city: String(payload.city || pinInfo.city || '').trim(),
      state: stateRow ? stateRow[1] : pinInfo.state,
      stateCode: stateCode,
      pincode: pin
    };
  }

  function placeOrder(payload) {
    const rawItems = payload.items || [];
    if (!rawItems.length) throw new Error('Your bag is empty.');
    const session = Auth.getSession();

    return Store.transact(function (db) {
      // 1. Resolve products, variants, prices & weights
      let totalWeightGrams = 0;
      const lineSpecs = rawItems.map(function (item) {
        const product = db.products.find(function (p) {
          return p.id === item.productId || p.tierIndex === item.tier;
        });
        if (!product || product.active === false) {
          throw new Error('One of the selected packages is no longer available.');
        }
        const variant = db.variants.find(function (v) {
          return v.productId === product.id && v.fit === item.fit && v.color === item.color && v.size === item.size;
        });
        if (!variant) {
          throw new Error(`Variant not found: ${product.name} · ${item.fit} · ${item.color} · ${item.size}.`);
        }
        const qty = Number(item.qty || 1);
        totalWeightGrams += Number(product.weightGrams || 220) * qty;
        return {
          id: Store.uid('oi'),
          productId: product.id,
          variantId: variant.id,
          productName: product.name,
          fit: item.fit,
          color: item.color,
          size: item.size,
          position: item.position || product.pos[0],
          text: String(item.text || ''),
          artName: (item.art && item.art.name) || item.artName || '',
          logoName: (item.logo && item.logo.name) || item.logoName || '',
          hsnCode: product.hsnCode || '6109',
          gstRate: Number(product.gstRate != null ? product.gstRate : 5),
          qty: qty,
          unitPrice: Catalog.getEffectivePrice(product, variant)
        };
      });

      // 2. Atomic stock validation & deduction (throws and rolls back transaction on oversell)
      Catalog.deductStockInTx(db, lineSpecs);

      // 3. Resolve buyer address & shipping option
      const fulfillmentMode = payload.fulfillmentMode === 'pickup' ? 'pickup' : 'delivery';
      const shippingAddress = resolveBuyerAddress(db, session, payload);
      const grossSubtotal = lineSpecs.reduce(function (s, x) { return s + x.unitPrice * x.qty; }, 0);

      // 4. Validate coupon inside transaction
      let discountAmount = 0;
      let freeShippingCoupon = false;
      let couponRecord = null;
      let couponUserIdentifier = '';
      if (payload.couponCode) {
        const check = Coupons.validateCoupon(payload.couponCode, grossSubtotal, 0, payload.guestEmail);
        if (!check.valid) throw new Error(check.error);
        couponRecord = db.coupons.find(function (c) { return c.id === check.coupon.id; });
        discountAmount = check.discountAmount;
        freeShippingCoupon = check.freeShipping;
        couponUserIdentifier = check.userIdentifier;
      }

      // 5. Shipping calculation & COD validation
      const shipQuote = Shipping.calculateShippingOptions({
        subtotal: grossSubtotal,
        weightGrams: totalWeightGrams,
        fulfillmentMode: fulfillmentMode,
        pincode: shippingAddress.pincode,
        freeShippingCoupon: freeShippingCoupon
      });
      if (!shipQuote.serviceable) {
        throw new Error(`PIN ${shippingAddress.pincode} is not serviceable.`);
      }
      const chosenMethod = payload.shippingMethod || (shipQuote.options[0] && shipQuote.options[0].method) || 'standard';
      const chosenOpt = shipQuote.options.find(function (o) { return o.method === chosenMethod; }) || shipQuote.options[0];
      const paymentMethod = payload.paymentMethod || 'cod';
      if (fulfillmentMode === 'delivery' && paymentMethod === 'cod' && !shipQuote.codAvailable) {
        throw new Error(`Cash on Delivery is unavailable for PIN ${shippingAddress.pincode}. Choose studio confirmation / prepaid.`);
      }

      // 6. Compute GST split (CGST+SGST vs IGST)
      const tax = Gst.computeTaxSplit({
        items: lineSpecs,
        discountAmount: discountAmount,
        shippingAmount: chosenOpt ? chosenOpt.rate : 0,
        sellerStateCode: db.settings.sellerStateCode,
        buyerStateCode: shippingAddress.stateCode
      });

      const now = new Date().toISOString();
      const orderNum = 'AIEL-' + new Date().getFullYear() + '-' + String(1001 + db.orders.length);
      const order = {
        id: Store.uid('ord'),
        orderNumber: orderNum,
        userId: session ? session.id : null,
        guestEmail: String(payload.guestEmail || (session && session.email) || '').trim().toLowerCase(),
        status: 'placed',
        paymentMethod: paymentMethod,
        fulfillmentMode: fulfillmentMode,
        shippingMethod: chosenOpt ? chosenOpt.method : 'standard',
        shippingAddress: shippingAddress,
        buyerGstin: String(payload.buyerGstin || (session && session.gstin) || '').trim().toUpperCase(),
        requestedDate: String(payload.requestedDate || ''),
        couponCode: couponRecord ? couponRecord.code : '',
        items: tax.items,
        subtotal: tax.grossSubtotal,
        discountAmount: tax.discountAmount,
        shippingAmount: tax.shippingAmount,
        taxableAmount: tax.taxableTotal,
        cgstAmount: tax.cgstTotal,
        sgstAmount: tax.sgstTotal,
        igstAmount: tax.igstTotal,
        totalAmount: tax.grandTotal,
        stockDeducted: true,
        deliveredAt: null,
        createdAt: now,
        updatedAt: now
      };

      db.orders.unshift(order);

      // 7. Record coupon usage atomically
      if (couponRecord) {
        couponRecord.usageCount = Number(couponRecord.usageCount || 0) + 1;
        db.couponUsages.push({
          id: Store.uid('cu'),
          couponId: couponRecord.id,
          userId: session ? session.id : null,
          userIdentifier: couponUserIdentifier,
          orderId: order.id,
          discountAmount: tax.discountAmount,
          usedAt: now
        });
      }

      // 8. Generate sequential gap-free GST invoice transactionally
      const invoice = Gst.createTaxInvoiceInTx(db, order);
      return { order: order, invoice: invoice };
    });
  }

  function listMyOrders() {
    const session = Auth.getSession();
    const db = Store.load();
    if (!session) return [];
    return db.orders.filter(function (o) {
      return o.userId === session.id || o.guestEmail === session.email;
    });
  }

  function getOrderDetails(orderId) {
    const db = Store.load();
    const order = db.orders.find(function (o) { return o.id === orderId; });
    if (!order) return null;
    const shipment = db.shipments.find(function (s) { return s.orderId === order.id; }) || null;
    const invoices = db.invoices.filter(function (inv) { return inv.orderId === order.id; });
    const refunds = db.refunds.filter(function (r) { return r.orderId === order.id; });
    return { order: order, shipment: shipment, invoices: invoices, refunds: refunds };
  }

  function updateOrderStatus(orderId, nextStatus) {
    const valid = ['placed', 'packed', 'shipped', 'delivered', 'cancelled'];
    if (!valid.includes(nextStatus)) throw new Error('Invalid order status.');
    return Store.transact(function (db) {
      const order = db.orders.find(function (o) { return o.id === orderId; });
      if (!order) throw new Error('Order not found.');
      const now = new Date().toISOString();

      if (nextStatus === 'cancelled' && order.status === 'delivered') {
        throw new Error('Delivered orders must use the Refund / Return workflow.');
      }
      if (nextStatus === 'cancelled' && order.stockDeducted) {
        Catalog.restoreStockInTx(db, order.items);
        order.stockDeducted = false;
      }
      if (nextStatus === 'delivered' && !order.deliveredAt) {
        order.deliveredAt = now;
      }
      order.status = nextStatus;
      order.updatedAt = now;
      return order;
    });
  }

  function requestRefund(orderId, payload) {
    const session = Auth.getSession();
    return Store.transact(function (db) {
      const order = db.orders.find(function (o) { return o.id === orderId; });
      if (!order) throw new Error('Order not found.');
      if (session && session.role !== 'admin' && order.userId !== session.id) {
        throw new Error('You do not have permission for this order.');
      }
      if (order.status !== 'delivered' && (!session || session.role !== 'admin')) {
        throw new Error('Returns can be requested after delivery.');
      }
      const type = payload.type === 'partial' ? 'partial' : 'full';
      const maxRefundable = Number(order.totalAmount);
      const alreadyRefunded = db.refunds
        .filter(function (r) { return r.orderId === order.id && (r.status === 'approved' || r.status === 'processed'); })
        .reduce(function (s, r) { return s + Number(r.amount); }, 0);
      const amount = type === 'full' ? Store.round2(maxRefundable - alreadyRefunded) : Store.round2(Number(payload.amount || 0));
      if (amount <= 0 || amount > Store.round2(maxRefundable - alreadyRefunded)) {
        throw new Error('Refund amount exceeds remaining refundable order total.');
      }
      const reason = String(payload.reason || '').trim();
      if (!reason) throw new Error('Enter a reason for the refund/return.');

      const refund = {
        id: Store.uid('ref'),
        orderId: order.id,
        orderNumber: order.orderNumber,
        userId: order.userId,
        type: type,
        amount: amount,
        reason: reason,
        status: 'requested',
        restockItems: Boolean(payload.restockItems),
        restockedDone: false,
        creditNoteId: null,
        createdAt: new Date().toISOString(),
        resolvedAt: null
      };
      db.refunds.unshift(refund);
      return refund;
    });
  }

  function resolveRefund(refundId, decision, restockItems) {
    if (!['approved', 'rejected'].includes(decision)) throw new Error('Invalid refund decision.');
    return Store.transact(function (db) {
      const refund = db.refunds.find(function (r) { return r.id === refundId; });
      if (!refund) throw new Error('Refund request not found.');
      if (refund.status !== 'requested') throw new Error('Refund has already been resolved.');
      const order = db.orders.find(function (o) { return o.id === refund.orderId; });
      if (!order) throw new Error('Parent order not found.');

      const now = new Date().toISOString();
      refund.resolvedAt = now;
      if (decision === 'rejected') {
        refund.status = 'rejected';
        return { refund: refund, creditNote: null };
      }

      refund.status = 'processed';
      refund.restockItems = Boolean(restockItems);
      if (refund.restockItems && !refund.restockedDone && order.stockDeducted) {
        Catalog.restoreStockInTx(db, order.items);
        refund.restockedDone = true;
        if (refund.type === 'full') order.stockDeducted = false;
      }

      const creditNote = Gst.createCreditNoteInTx(db, order, refund);
      refund.creditNoteId = creditNote.id;
      return { refund: refund, creditNote: creditNote };
    });
  }

  global.AIELOrders = {
    placeOrder,
    listMyOrders,
    getOrderDetails,
    updateOrderStatus,
    requestRefund,
    resolveRefund
  };
})(window);
