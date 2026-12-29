import { NextRequest, NextResponse } from 'next/server';
import { createAdminServiceClient } from '@/lib/supabase/server';
import { getRazorpayClient, getRazorpayPublicConfig } from '@/lib/razorpay/client';
import { recordVerifiedCaptureAndFulfill } from '@/lib/razorpay/fulfillment';

export async function GET(req: NextRequest) {
  const adminDb = createAdminServiceClient();
  if (!adminDb) {
    return NextResponse.json({ error: 'Database service unavailable' }, { status: 503 });
  }

  const sp = req.nextUrl.searchParams;
  const orderId = sp.get('orderId') || '';
  const orderNumber = sp.get('orderNumber') || '';

  if (!orderId && !orderNumber) {
    return NextResponse.json({ error: 'orderId or orderNumber is required.' }, { status: 400 });
  }

  let query = adminDb.from('orders').select('*, order_items(*)');
  query = orderId ? query.eq('id', orderId) : query.eq('order_number', orderNumber);
  const { data: order, error } = await query.single();

  if (error || !order) {
    return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
  }

  // Reconcile pending Razorpay attempts directly from Razorpay API if needed
  const { data: attempts } = await adminDb
    .from('payment_attempts')
    .select('*')
    .eq('order_id', order.id)
    .order('created_at', { ascending: false });

  const latestAttempt = attempts?.[0];
  const cfg = getRazorpayPublicConfig();

  if (latestAttempt && ['created', 'attempted'].includes(latestAttempt.status) && cfg.configured) {
    try {
      const rzp = getRazorpayClient();
      const rzpPayments = await rzp.orders.fetchPayments(latestAttempt.razorpay_order_id);
      const captured = (rzpPayments.items || []).find((p) => p.status === 'captured');
      if (captured) {
        await recordVerifiedCaptureAndFulfill({
          adminDb,
          orderId: order.id,
          razorpayOrderId: latestAttempt.razorpay_order_id,
          razorpayPaymentId: captured.id,
          amountInr: Number(captured.amount) / 100,
          method: String(captured.method || 'razorpay'),
          paymentType: (latestAttempt.payment_type as 'full' | 'advance' | 'balance') || 'full',
          gatewayFeeInr: Number(captured.fee || 0) / 100,
          gatewayTaxInr: Number(captured.tax || 0) / 100,
        });
      }
    } catch {
      // ignore transient network check errors
    }
  }

  const [{ data: refreshedOrder }, { data: payments }, { data: docs }] = await Promise.all([
    adminDb.from('orders').select('*, order_items(*)').eq('id', order.id).single(),
    adminDb.from('payments').select('*').eq('order_id', order.id).order('paid_at', { ascending: false }),
    adminDb.from('billing_documents').select('id, doc_type, doc_number, grand_total, issued_at').eq('order_id', order.id),
  ]);

  return NextResponse.json({
    order: refreshedOrder || order,
    payments: payments || [],
    documents: docs || [],
    latestAttempt: latestAttempt || null,
  });
}
