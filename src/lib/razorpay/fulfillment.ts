import { SupabaseClient } from '@supabase/supabase-js';

function getCurrentFy(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const start = m >= 4 ? y : y - 1;
  return `${start}-${String(start + 1).slice(-2)}`;
}

export interface CaptureFulfillmentInput {
  adminDb: SupabaseClient;
  orderId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature?: string;
  amountInr: number;
  method: string;
  paymentType: 'full' | 'advance' | 'balance' | 'payment_link';
  gatewayFeeInr?: number;
  gatewayTaxInr?: number;
  webhookEventId?: string;
  ipAddress?: string;
}

export async function recordVerifiedCaptureAndFulfill(input: CaptureFulfillmentInput) {
  const {
    adminDb,
    orderId,
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature = '',
    amountInr,
    method,
    paymentType,
    gatewayFeeInr = 0,
    gatewayTaxInr = 0,
    webhookEventId,
    ipAddress = '',
  } = input;

  // 1. Idempotency check by razorpay_payment_id
  const { data: existingPay } = await adminDb
    .from('payments')
    .select('id, order_id, amount')
    .eq('razorpay_payment_id', razorpayPaymentId)
    .maybeSingle();

  const { data: order, error: ordErr } = await adminDb
    .from('orders')
    .select('*, order_items(*)')
    .eq('id', orderId)
    .single();

  if (ordErr || !order) {
    throw new Error('Order not found for payment fulfillment.');
  }

  if (existingPay) {
    return {
      duplicate: true,
      order,
      paymentId: existingPay.id,
    };
  }

  const totalAmount = Number(order.total_amount || 0);
  const currentPaid = Number(order.paid_amount || 0);
  const nextPaid = Math.round((currentPaid + amountInr) * 100) / 100;

  if (nextPaid > totalAmount + 1) {
    throw new Error(`Overpayment prevented: order total is ₹${totalAmount}, already paid ₹${currentPaid}.`);
  }

  const remainingBalance = Math.max(0, Math.round((totalAmount - nextPaid) * 100) / 100);
  const nextPaymentStatus = remainingBalance <= 0.01 ? 'paid' : 'partial';

  // 2. Insert verified payment record
  const allowedMethods = ['upi', 'cash', 'bank_transfer', 'razorpay', 'advance', 'partial', 'remaining', 'cod'];
  const normalizedMethod = allowedMethods.includes(method) ? method : 'razorpay';

  const { data: paymentRow, error: payErr } = await adminDb
    .from('payments')
    .insert({
      order_id: order.id,
      customer_id: order.customer_id || null,
      method: normalizedMethod,
      amount: amountInr,
      status: 'captured',
      gateway_payment_id: razorpayPaymentId,
      razorpay_order_id: razorpayOrderId,
      razorpay_payment_id: razorpayPaymentId,
      razorpay_signature: razorpaySignature,
      transaction_ref: razorpayPaymentId,
      currency: 'INR',
      order_amount: totalAmount,
      remaining_balance: remainingBalance,
      payment_type: paymentType,
      gateway_fee: gatewayFeeInr,
      gateway_tax: gatewayTaxInr,
      webhook_event_id: webhookEventId || null,
      verified_on_server: true,
      notes: `Razorpay ${method || 'checkout'} (${paymentType})`,
    })
    .select()
    .single();

  if (payErr) {
    if (payErr.code === '23505') {
      return { duplicate: true, order, paymentId: '' };
    }
    throw new Error(payErr.message);
  }

  // 3. Update payment_attempts status
  if (razorpayOrderId) {
    await adminDb
      .from('payment_attempts')
      .update({ status: 'captured', updated_at: new Date().toISOString() })
      .eq('razorpay_order_id', razorpayOrderId);
  }

  // 4. Update order financials & move to payment_confirmed if still in early stages
  const earlyStages = ['new_order', 'artwork_received', 'designing', 'mockup_sent', 'customer_approval_pending', 'design_approved'];
  const nextStage = earlyStages.includes(order.production_stage) ? 'payment_confirmed' : order.production_stage;
  const history = Array.isArray(order.status_history) ? [...order.status_history] : [];
  if (nextStage !== order.production_stage) {
    history.push({ stage: nextStage, at: new Date().toISOString(), by: 'razorpay_verified' });
  }

  const { data: updatedOrder } = await adminDb
    .from('orders')
    .update({
      paid_amount: nextPaid,
      remaining_balance: remainingBalance,
      payment_status: nextPaymentStatus,
      payment_method: normalizedMethod,
      production_stage: nextStage,
      status_history: history,
      updated_at: new Date().toISOString(),
    })
    .eq('id', order.id)
    .select()
    .single();

  // 5. Atomic stock deduction (executes once per order)
  await adminDb.rpc('deduct_order_stock', { p_order_id: order.id });

  // 6. Generate Payment Receipt & GST Tax Invoice if not already issued
  const fy = getCurrentFy();
  const { data: settings } = await adminDb.from('store_settings').select('*').eq('id', 1).single();
  const sellerSnap = {
    name: settings?.business_name || 'AIEL Design & Printing Studio',
    gstin: settings?.seller_gstin || '',
    address: settings?.seller_address || 'Puducherry, India',
    state: settings?.seller_state || 'Puducherry',
    state_code: settings?.seller_state_code || '34',
  };
  const addr = (order.shipping_address || {}) as Record<string, string>;
  const buyerSnap = {
    name: order.customer_name || addr.recipientName || 'Customer',
    phone: order.customer_phone || addr.phone || '',
    address: [addr.line1, addr.line2, addr.city, addr.state, addr.pincode].filter(Boolean).join(', '),
    state: addr.state || sellerSnap.state,
    state_code: addr.stateCode || sellerSnap.state_code,
    gstin: order.buyer_gstin || '',
  };

  // Payment Receipt
  const { data: rcpNo } = await adminDb.rpc('next_gst_document_number', { p_fy: fy, p_doc_type: 'payment_receipt' });
  if (rcpNo) {
    await adminDb.from('billing_documents').insert({
      order_id: order.id,
      doc_type: 'payment_receipt',
      doc_number: rcpNo,
      financial_year: fy,
      seller_snapshot: sellerSnap,
      buyer_snapshot: buyerSnap,
      items_snapshot: [
        {
          description: `Razorpay Payment (${razorpayPaymentId}) for ${order.order_number} [${paymentType}]`,
          hsn_code: '6109',
          qty: 1,
          unit_price: amountInr,
          taxable_value: amountInr,
          gst_rate: 0,
          cgst: 0,
          sgst: 0,
          igst: 0,
          total: amountInr,
        },
      ],
      taxable_total: amountInr,
      grand_total: amountInr,
    });
  }

  // Tax Invoice (only once per order)
  const { data: existingInv } = await adminDb
    .from('billing_documents')
    .select('id, doc_number')
    .eq('order_id', order.id)
    .eq('doc_type', 'tax_invoice')
    .maybeSingle();

  let invoiceNumber = existingInv?.doc_number || '';
  if (!existingInv) {
    const { data: invNo } = await adminDb.rpc('next_gst_document_number', { p_fy: fy, p_doc_type: 'tax_invoice' });
    if (invNo) {
      invoiceNumber = invNo;
      await adminDb.from('billing_documents').insert({
        order_id: order.id,
        doc_type: 'tax_invoice',
        doc_number: invNo,
        financial_year: fy,
        seller_snapshot: sellerSnap,
        buyer_snapshot: buyerSnap,
        items_snapshot: (order.order_items || []).map((i: Record<string, unknown>) => ({
          description: `${i.product_name} (${i.fit} · ${i.color} · ${i.size})`,
          hsn_code: i.hsn_code || '6109',
          qty: i.qty,
          unit_price: i.unit_price,
          taxable_value: i.taxable_value,
          gst_rate: i.gst_rate,
          cgst: i.cgst_amount,
          sgst: i.sgst_amount,
          igst: i.igst_amount,
          total: i.line_total,
        })),
        taxable_total: order.taxable_amount,
        cgst_total: order.cgst_amount,
        sgst_total: order.sgst_amount,
        igst_total: order.igst_amount,
        grand_total: order.total_amount,
      });
    }
  }

  // 7. Payment audit log
  await adminDb.from('payment_audit_logs').insert({
    order_id: order.id,
    actor_id: order.customer_id || null,
    event: 'payment_captured_verified',
    details: {
      razorpay_order_id: razorpayOrderId,
      razorpay_payment_id: razorpayPaymentId,
      amount_inr: amountInr,
      payment_type: paymentType,
      receipt_no: rcpNo || '',
      invoice_no: invoiceNumber,
    },
    ip_address: ipAddress,
  });

  // 8. Optional external notifications (strictly gated on configured env + studio toggle)
  const integrations = (settings?.integrations_config || {}) as Record<string, boolean>;
  if (integrations.whatsapp_api && process.env.WHATSAPP_API_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID && buyerSnap.phone) {
    const phoneDigits = buyerSnap.phone.replace(/\D/g, '');
    const toNumber = phoneDigits.length === 10 ? `91${phoneDigits}` : phoneDigits;
    await fetch(`https://graph.facebook.com/v20.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.WHATSAPP_API_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: toNumber,
        type: 'text',
        text: {
          body: `Thank you for choosing AIEL Design & Printing Studio. Your payment of ₹${amountInr} for order ${order.order_number} has been received successfully. Remaining balance: ₹${remainingBalance}.`,
        },
      }),
    }).catch(() => {});
  }

  return {
    duplicate: false,
    order: updatedOrder || order,
    payment: paymentRow,
    receiptNumber: rcpNo || '',
    invoiceNumber,
  };
}
