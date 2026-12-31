import { NextRequest, NextResponse } from 'next/server';
import { createAdminServiceClient, createClient } from '@/lib/supabase/server';
import { getRazorpayClient, getRazorpayPublicConfig } from '@/lib/razorpay/client';
import { checkRateLimit } from '@/lib/razorpay/rate-limit';

export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip') || 'local';
  if (!checkRateLimit(`create_order:${ip}`, 25, 60_000)) {
    return NextResponse.json({ error: 'Too many requests. Please wait a moment and try again.' }, { status: 429 });
  }

  const adminDb = createAdminServiceClient();
  if (!adminDb) {
    return NextResponse.json(
      { error: 'Server database credentials (SUPABASE_SERVICE_ROLE_KEY) are not configured.' },
      { status: 503 }
    );
  }

  try {
    const body = await req.json();
    const userClient = await createClient();
    const {
      data: { user },
    } = await userClient.auth.getUser();

    // 1. Remaining balance payment for an existing order
    if (body.existingOrderId) {
      const { data: existingOrder, error: ordErr } = await adminDb
        .from('orders')
        .select('*')
        .eq('id', body.existingOrderId)
        .single();
      if (ordErr || !existingOrder) {
        return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
      }
      const remaining = Math.max(0, Math.round((Number(existingOrder.total_amount) - Number(existingOrder.paid_amount)) * 100) / 100);
      if (remaining <= 0) {
        return NextResponse.json({ error: 'This order is already fully paid.' }, { status: 400 });
      }
      if (existingOrder.is_customized && existingOrder.quotation_status !== 'approved' && existingOrder.quotation_status !== 'not_required') {
        return NextResponse.json({ error: 'Quotation approval is required before collecting payment.' }, { status: 400 });
      }

      const pubCfg = getRazorpayPublicConfig();
      if (!pubCfg.configured) {
        return NextResponse.json({ error: 'Razorpay test/live keys are not configured on the server.' }, { status: 503 });
      }

      const amountPaise = Math.round(remaining * 100);
      const rzp = getRazorpayClient();
      const receipt = `${existingOrder.order_number}-BAL-${Date.now().toString().slice(-4)}`;
      const rzpOrder = await rzp.orders.create({
        amount: amountPaise,
        currency: 'INR',
        receipt,
        notes: {
          aiel_order_id: existingOrder.id,
          order_number: existingOrder.order_number,
          payment_type: 'balance',
        },
      });

      await adminDb.from('payment_attempts').insert({
        order_id: existingOrder.id,
        customer_id: user?.id || existingOrder.customer_id || null,
        razorpay_order_id: rzpOrder.id,
        amount_paise: amountPaise,
        currency: 'INR',
        payment_type: 'balance',
        status: 'created',
        receipt,
      });

      return NextResponse.json({
        keyId: pubCfg.keyId,
        mode: pubCfg.mode,
        orderId: existingOrder.id,
        orderNumber: existingOrder.order_number,
        razorpayOrderId: rzpOrder.id,
        amountPaise,
        amountInr: remaining,
        totalAmount: Number(existingOrder.total_amount),
        remainingBalance: remaining,
        paymentType: 'balance',
      });
    }

    // 2. Validate customer info & cart items
    const customer = body.customer || {};
    const fullName = String(customer.name || '').trim();
    const phone = String(customer.phone || '').replace(/\D/g, '');
    const email = String(customer.email || user?.email || '').trim().toLowerCase();
    const fulfillmentMode = body.fulfillmentMode === 'pickup' ? 'pickup' : body.fulfillmentMode === 'local_delivery' ? 'local_delivery' : 'courier';

    if (!fullName || phone.length < 10) {
      return NextResponse.json({ error: 'Valid customer name and 10-digit mobile number are required.' }, { status: 400 });
    }
    if (fulfillmentMode !== 'pickup') {
      const pin = String(customer.pincode || '').trim();
      if (!/^[1-9]\d{5}$/.test(pin) || !String(customer.address || '').trim() || !String(customer.city || '').trim()) {
        return NextResponse.json({ error: 'Complete delivery address, city, and 6-digit PIN code are required.' }, { status: 400 });
      }
    }

    const rawItems = Array.isArray(body.items) ? body.items : [];
    if (!rawItems.length) {
      return NextResponse.json({ error: 'Your bag is empty.' }, { status: 400 });
    }

    // Fetch store settings & pricing rules from DB
    const [{ data: settings }, { data: pricingCfg }, { data: dbProducts }] = await Promise.all([
      adminDb.from('store_settings').select('*').eq('id', 1).single(),
      adminDb.from('pricing_config').select('*').eq('id', 1).single(),
      adminDb.from('products').select('*, product_variants(*)').eq('status', 'published'),
    ]);

    const sellerStateCode = String(settings?.seller_state_code || '34').padStart(2, '0');
    const buyerStateCode = fulfillmentMode === 'pickup' ? sellerStateCode : String(customer.stateCode || '34').padStart(2, '0');
    const intraState = sellerStateCode === buyerStateCode;

    // If customized order requires quotation first (no approved quotationId supplied)
    const isCustomized = Boolean(body.isCustomized) || rawItems.some((it: Record<string, unknown>) => Boolean(it.customText || it.artworkPath));
    let approvedQuotation: Record<string, unknown> | null = null;
    if (body.quotationId) {
      const { data: q } = await adminDb.from('quotations').select('*').eq('id', body.quotationId).single();
      if (!q || q.status !== 'approved') {
        return NextResponse.json({ error: 'Quotation must be approved by the studio and customer before payment.' }, { status: 400 });
      }
      approvedQuotation = q;
    }

    // Server-side price, stock & tax computation
    let subtotal = 0;
    let cogsTotal = 0;
    let totalWeightG = 0;
    const preparedItems: Record<string, unknown>[] = [];

    for (const item of rawItems) {
      const qty = Number(item.qty || 0);
      if (!Number.isInteger(qty) || qty <= 0 || qty > 500) {
        return NextResponse.json({ error: 'Invalid item quantity.' }, { status: 400 });
      }
      const prod = (dbProducts || []).find(
        (p) => p.id === item.productId || p.slug === item.productId || p.tier_index === item.tier
      );
      if (!prod) {
        return NextResponse.json({ error: `Product not found: ${item.productId || item.tier}` }, { status: 400 });
      }

      const fit = String(item.fit || prod.fit || 'Regular');
      const color = String(item.color || prod.colors?.[0] || 'Black');
      const size = String(item.size || 'M');
      const variant = (prod.product_variants || []).find(
        (v: Record<string, unknown>) => v.fit === fit && v.color === color && v.size === size
      );

      if (variant && Number(variant.available_stock) < qty) {
        return NextResponse.json(
          { error: `Insufficient stock for ${prod.name} (${color} · ${size}). Available: ${variant.available_stock}.` },
          { status: 409 }
        );
      }

      const basePrice = Number(prod.discount_price ?? prod.selling_price ?? 499);
      const customFee = Number(item.customizationCharge || 0);
      const unitPrice = approvedQuotation
        ? Number(approvedQuotation.quoted_price || basePrice) / Math.max(1, qty)
        : basePrice + customFee;

      const lineGross = Math.round(unitPrice * qty * 100) / 100;
      subtotal += lineGross;
      cogsTotal += Number(prod.purchase_cost || 190) * qty;
      totalWeightG += Number(prod.weight_grams || 220) * qty;

      preparedItems.push({
        product_id: prod.id,
        variant_id: variant?.id || null,
        product_name: prod.name,
        fit,
        color,
        size,
        print_size: String(item.printSize || prod.format || 'A4'),
        placement: String(item.position || 'Centre front'),
        custom_text: String(item.text || ''),
        hsn_code: prod.hsn_code || '6109',
        gst_rate: Number(prod.gst_rate ?? 5),
        qty,
        unit_price: unitPrice,
        unit_cost: Number(prod.purchase_cost || 190),
        line_gross: lineGross,
      });
    }

    // Server-side coupon validation (strictly enforced before Razorpay order creation)
    let discountAmount = 0;
    let freeShipCoupon = false;
    let appliedCouponRecord: Record<string, unknown> | null = null;
    const couponCode = String(body.couponCode || '').trim().toUpperCase();
    if (couponCode) {
      const { data: cpn } = await adminDb.from('coupons').select('*').eq('code', couponCode).eq('active', true).maybeSingle();
      if (!cpn) {
        return NextResponse.json({ error: `Coupon "${couponCode}" is invalid or inactive.` }, { status: 400 });
      }
      if (cpn.starts_at && new Date(cpn.starts_at).getTime() > Date.now()) {
        return NextResponse.json({ error: `Coupon "${couponCode}" is not active yet.` }, { status: 400 });
      }
      if (cpn.expires_at && new Date(cpn.expires_at).getTime() < Date.now()) {
        return NextResponse.json({ error: `Coupon "${couponCode}" has expired.` }, { status: 400 });
      }
      if (cpn.usage_limit != null && Number(cpn.usage_count || 0) >= Number(cpn.usage_limit)) {
        return NextResponse.json({ error: `Coupon "${couponCode}" has reached its redemption limit.` }, { status: 400 });
      }
      if (subtotal < Number(cpn.min_order_value || 0)) {
        return NextResponse.json({ error: `Minimum order of ₹${cpn.min_order_value} required for ${couponCode}.` }, { status: 400 });
      }
      if (cpn.first_order_only && (user?.id || email)) {
        const ordQuery = adminDb.from('orders').select('id', { count: 'exact', head: true }).neq('payment_status', 'cancelled');
        const { count } = user?.id
          ? await ordQuery.eq('customer_id', user.id)
          : await ordQuery.eq('customer_email', email);
        if ((count || 0) > 0) {
          return NextResponse.json({ error: `Coupon "${couponCode}" is valid for first-time customers only.` }, { status: 400 });
        }
      }
      if (cpn.per_user_limit && (user?.id || email)) {
        const redQuery = adminDb.from('coupon_redemptions').select('id', { count: 'exact', head: true }).eq('coupon_id', cpn.id);
        const { count } = user?.id
          ? await redQuery.eq('user_id', user.id)
          : await redQuery.eq('customer_email', email);
        if ((count || 0) >= Number(cpn.per_user_limit)) {
          return NextResponse.json({ error: `You have already reached the usage limit for "${couponCode}".` }, { status: 400 });
        }
      }
      if (cpn.type === 'percentage') {
        discountAmount = Math.round((subtotal * Number(cpn.value)) / 100 * 100) / 100;
        if (cpn.max_discount != null) discountAmount = Math.min(discountAmount, Number(cpn.max_discount));
      } else if (cpn.type === 'flat') {
        discountAmount = Math.min(Number(cpn.value), subtotal);
      } else if (cpn.type === 'free_shipping') {
        freeShipCoupon = true;
      }
      appliedCouponRecord = cpn;
    }

    // Server-side shipping calculation
    const freeThreshold = Number(settings?.free_shipping_threshold ?? 1499);
    const shippingMethod = String(body.shippingMethod || 'standard');
    let shippingAmount = 0;
    if (fulfillmentMode !== 'pickup') {
      const baseShip = Number(pricingCfg?.delivery_base_charge ?? 49);
      const weightUnits = Math.max(0, Math.ceil((totalWeightG - 500) / 500));
      if (shippingMethod === 'express') {
        shippingAmount = baseShip * 2 + weightUnits * 25;
      } else if (subtotal >= freeThreshold || freeShipCoupon) {
        shippingAmount = 0;
      } else {
        shippingAmount = baseShip + weightUnits * 15;
      }
    }

    // Apply discount proportionally & compute GST
    let taxableTotal = 0;
    let cgstTotal = 0;
    let sgstTotal = 0;
    let igstTotal = 0;
    let remainingDisc = discountAmount;

    const finalOrderItems = preparedItems.map((it, idx) => {
      const gross = Number(it.line_gross);
      const lineDisc =
        subtotal > 0 && discountAmount > 0
          ? idx === preparedItems.length - 1
            ? remainingDisc
            : Math.round((gross / subtotal) * discountAmount * 100) / 100
          : 0;
      remainingDisc = Math.round((remainingDisc - lineDisc) * 100) / 100;
      const taxable = Math.max(0, Math.round((gross - lineDisc) * 100) / 100);
      const rate = Number(it.gst_rate);
      const cgst = intraState ? Math.round(taxable * (rate / 200) * 100) / 100 : 0;
      const sgst = intraState ? Math.round(taxable * (rate / 200) * 100) / 100 : 0;
      const igst = !intraState ? Math.round(taxable * (rate / 100) * 100) / 100 : 0;
      const lineTotal = Math.round((taxable + cgst + sgst + igst) * 100) / 100;

      taxableTotal = Math.round((taxableTotal + taxable) * 100) / 100;
      cgstTotal = Math.round((cgstTotal + cgst) * 100) / 100;
      sgstTotal = Math.round((sgstTotal + sgst) * 100) / 100;
      igstTotal = Math.round((igstTotal + igst) * 100) / 100;

      return {
        product_id: it.product_id,
        variant_id: it.variant_id,
        product_name: it.product_name,
        fit: it.fit,
        color: it.color,
        size: it.size,
        print_size: it.print_size,
        placement: it.placement,
        custom_text: it.custom_text,
        hsn_code: it.hsn_code,
        gst_rate: rate,
        qty: it.qty,
        unit_price: it.unit_price,
        unit_cost: it.unit_cost,
        taxable_value: taxable,
        cgst_amount: cgst,
        sgst_amount: sgst,
        igst_amount: igst,
        line_total: lineTotal,
      };
    });

    const grandTotal = Math.round((taxableTotal + cgstTotal + sgstTotal + igstTotal + shippingAmount) * 100) / 100;
    const orderNumber = `AIEL-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;

    // 3. Handle Quotation Submission for customized orders when owner approval is requested first
    if (body.submitForQuotation && isCustomized && !approvedQuotation) {
      const qNumber = `QTN-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`;
      const { data: order } = await adminDb
        .from('orders')
        .insert({
          order_number: orderNumber,
          source: 'web',
          customer_id: user?.id || null,
          customer_name: fullName,
          customer_phone: phone,
          customer_email: email,
          is_customized: true,
          quotation_status: 'pending_review',
          production_stage: 'artwork_received',
          payment_status: 'pending',
          payment_method: 'razorpay',
          fulfillment_mode: fulfillmentMode,
          shipping_address: customer,
          coupon_code: couponCode,
          subtotal,
          discount_amount: discountAmount,
          shipping_amount: shippingAmount,
          taxable_amount: taxableTotal,
          cgst_amount: cgstTotal,
          sgst_amount: sgstTotal,
          igst_amount: igstTotal,
          total_amount: grandTotal,
          remaining_balance: grandTotal,
          cogs_amount: cogsTotal,
        })
        .select()
        .single();

      if (order) {
        await adminDb.from('order_items').insert(finalOrderItems.map((fi) => ({ ...fi, order_id: order.id })));

    if (appliedCouponRecord) {
      await adminDb.from('coupon_redemptions').insert({
        coupon_id: appliedCouponRecord.id,
        campaign_id: appliedCouponRecord.campaign_id || null,
        order_id: order.id,
        user_id: user?.id || null,
        customer_email: email || null,
        discount_amount: discountAmount,
        order_subtotal: subtotal,
      });
      await adminDb
        .from('coupons')
        .update({ usage_count: Number(appliedCouponRecord.usage_count || 0) + 1 })
        .eq('id', appliedCouponRecord.id);
    }
        await adminDb.from('quotations').insert({
          quotation_number: qNumber,
          order_id: order.id,
          customer_id: user?.id || null,
          customer_name: fullName,
          customer_email: email,
          customer_phone: phone,
          package_name: String(finalOrderItems[0]?.product_name || 'Custom Tee'),
          customization_notes: String(body.customizationNotes || ''),
          estimated_price: subtotal,
          quoted_price: subtotal,
          gst_amount: cgstTotal + sgstTotal + igstTotal,
          delivery_charge: shippingAmount,
          final_total: grandTotal,
          status: 'submitted',
        });
      }

      return NextResponse.json({
        quotationSubmitted: true,
        quotationNumber: qNumber,
        orderId: order?.id,
        orderNumber,
        estimatedTotal: grandTotal,
      });
    }

    // 4. Determine payment amount (Full, Advance, COD, or Cash on Pickup)
    const paymentChoice = String(body.paymentChoice || 'razorpay_full');
    if (paymentChoice === 'cod' && !settings?.cod_enabled) {
      return NextResponse.json({ error: 'Cash on Delivery is currently disabled.' }, { status: 400 });
    }
    if (paymentChoice === 'cash_pickup' && !settings?.cash_pickup_enabled) {
      return NextResponse.json({ error: 'Cash on Store Pickup is currently disabled.' }, { status: 400 });
    }

    let payableNow = grandTotal;
    let paymentType: 'full' | 'advance' | 'cod' | 'cash_pickup' = 'full';

    if (paymentChoice === 'razorpay_advance') {
      paymentType = 'advance';
      const advMode = settings?.advance_payment_mode || '50_percent';
      if (advMode === '50_percent') {
        payableNow = Math.round(grandTotal * 0.5 * 100) / 100;
      } else if (advMode === 'custom_percent') {
        const pct = Number(settings?.advance_custom_percent ?? 50);
        payableNow = Math.round(((grandTotal * pct) / 100) * 100) / 100;
      } else if (advMode === 'fixed_amount') {
        payableNow = Math.min(grandTotal, Number(settings?.advance_fixed_amount ?? 500));
      }
      payableNow = Math.max(1, payableNow);
    } else if (paymentChoice === 'cod') {
      paymentType = 'cod';
      payableNow = 0;
    } else if (paymentChoice === 'cash_pickup') {
      paymentType = 'cash_pickup';
      payableNow = 0;
    } else if (paymentChoice === 'razorpay_me') {
      paymentType = 'full';
      payableNow = grandTotal;
    }

    // Create internal order first
    const { data: order, error: ordErr } = await adminDb
      .from('orders')
      .insert({
        order_number: orderNumber,
        source: 'web',
        customer_id: user?.id || null,
        customer_name: fullName,
        customer_phone: phone,
        customer_email: email,
        buyer_gstin: String(customer.gstin || '').toUpperCase(),
        is_customized: isCustomized,
        quotation_status: approvedQuotation ? 'approved' : 'not_required',
        production_stage: 'new_order',
        payment_status: paymentChoice === 'cod' || paymentChoice === 'cash_pickup' ? 'cod' : 'pending',
        payment_method: paymentChoice === 'cod' ? 'cod' : paymentChoice === 'cash_pickup' ? 'cash' : 'razorpay',
        fulfillment_mode: fulfillmentMode,
        shipping_address: customer,
        coupon_code: couponCode,
        subtotal,
        discount_amount: discountAmount,
        shipping_amount: shippingAmount,
        taxable_amount: taxableTotal,
        cgst_amount: cgstTotal,
        sgst_amount: sgstTotal,
        igst_amount: igstTotal,
        total_amount: grandTotal,
        paid_amount: 0,
        remaining_balance: grandTotal,
        cogs_amount: cogsTotal,
        status_history: [{ stage: 'new_order', at: new Date().toISOString(), by: 'checkout' }],
      })
      .select()
      .single();

    if (ordErr || !order) {
      return NextResponse.json({ error: ordErr?.message || 'Failed to create order.' }, { status: 400 });
    }

    await adminDb.from('order_items').insert(finalOrderItems.map((fi) => ({ ...fi, order_id: order.id })));

    if (appliedCouponRecord) {
      await adminDb.from('coupon_redemptions').insert({
        coupon_id: appliedCouponRecord.id,
        campaign_id: appliedCouponRecord.campaign_id || null,
        order_id: order.id,
        user_id: user?.id || null,
        customer_email: email || null,
        discount_amount: discountAmount,
        order_subtotal: subtotal,
      });
      await adminDb
        .from('coupons')
        .update({ usage_count: Number(appliedCouponRecord.usage_count || 0) + 1 })
        .eq('id', appliedCouponRecord.id);
    }

    // Razorpay.me (@aielenterprises) — keep payment_status pending until verified by owner
    if (paymentChoice === 'razorpay_me') {
      return NextResponse.json({
        razorpayMeUrl: 'https://razorpay.me/@aielenterprises',
        orderId: order.id,
        orderNumber: order.order_number,
        totalAmount: grandTotal,
        remainingBalance: grandTotal,
        paymentMethod: 'razorpay_me',
      });
    }

    // COD / Cash on Pickup skips Razorpay checkout
    if (paymentChoice === 'cod' || paymentChoice === 'cash_pickup') {
      await adminDb.rpc('deduct_order_stock', { p_order_id: order.id });
      return NextResponse.json({
        offlineConfirmed: true,
        orderId: order.id,
        orderNumber: order.order_number,
        totalAmount: grandTotal,
        remainingBalance: grandTotal,
        paymentMethod: paymentChoice,
      });
    }

    // Create official Razorpay Order in integer paise
    const pubCfg = getRazorpayPublicConfig();
    if (!pubCfg.configured) {
      return NextResponse.json(
        { error: 'Razorpay is not configured on the server yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Vercel.' },
        { status: 503 }
      );
    }

    const amountPaise = Math.round(payableNow * 100);
    const rzp = getRazorpayClient();
    const receipt = `${order.order_number}`;
    const rzpOrder = await rzp.orders.create({
      amount: amountPaise,
      currency: 'INR',
      receipt,
      notes: {
        aiel_order_id: order.id,
        order_number: order.order_number,
        payment_type: paymentType,
      },
    });

    await adminDb.from('orders').update({ razorpay_order_id: rzpOrder.id }).eq('id', order.id);

    await adminDb.from('payment_attempts').insert({
      order_id: order.id,
      customer_id: user?.id || null,
      razorpay_order_id: rzpOrder.id,
      amount_paise: amountPaise,
      currency: 'INR',
      payment_type: paymentType,
      status: 'created',
      receipt,
    });

    await adminDb.from('payment_audit_logs').insert({
      order_id: order.id,
      actor_id: user?.id || null,
      event: 'razorpay_order_created',
      details: { razorpay_order_id: rzpOrder.id, amount_paise: amountPaise, payment_type: paymentType },
      ip_address: ip,
    });

    return NextResponse.json({
      keyId: pubCfg.keyId,
      mode: pubCfg.mode,
      orderId: order.id,
      orderNumber: order.order_number,
      razorpayOrderId: rzpOrder.id,
      amountPaise,
      amountInr: payableNow,
      totalAmount: grandTotal,
      remainingBalance: Math.max(0, Math.round((grandTotal - payableNow) * 100) / 100),
      paymentType,
      breakdown: {
        subtotal,
        discountAmount,
        taxableTotal,
        cgstTotal,
        sgstTotal,
        igstTotal,
        shippingAmount,
        grandTotal,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to initiate payment.' },
      { status: 500 }
    );
  }
}
