import { NextRequest, NextResponse } from 'next/server';
import { requireOwnerApi } from '@/lib/auth/owner';
import { createAdminServiceClient } from '@/lib/supabase/server';
import { getRazorpayClient } from '@/lib/razorpay/client';

export async function POST(req: NextRequest) {
  const auth = await requireOwnerApi();
  if ('error' in auth) return auth.error;

  const adminDb = createAdminServiceClient();
  if (!adminDb) {
    return NextResponse.json({ error: 'Database service unavailable' }, { status: 503 });
  }

  try {
    const body = await req.json();
    if (!body.confirmed) {
      return NextResponse.json({ error: 'Explicit owner confirmation is required before initiating a refund.' }, { status: 400 });
    }

    const paymentId = String(body.paymentId || '');
    const amountInr = Number(body.amount || 0);
    const reason = String(body.reason || 'Owner-initiated refund');

    const { data: payment, error: pErr } = await adminDb
      .from('payments')
      .select('*')
      .eq('id', paymentId)
      .single();

    if (pErr || !payment) {
      return NextResponse.json({ error: 'Payment record not found.' }, { status: 404 });
    }
    if (!payment.razorpay_payment_id) {
      return NextResponse.json({ error: 'Only Razorpay online payments can be refunded via Razorpay API.' }, { status: 400 });
    }
    if (amountInr <= 0 || amountInr > Number(payment.amount)) {
      return NextResponse.json({ error: 'Refund amount exceeds captured payment amount.' }, { status: 400 });
    }

    const rzp = getRazorpayClient();
    const refundType = amountInr >= Number(payment.amount) ? 'full' : 'partial';
    const rzpRefund = await rzp.payments.refund(payment.razorpay_payment_id, {
      amount: Math.round(amountInr * 100),
      notes: { reason, order_id: payment.order_id },
    });

    const { data: refundRow } = await adminDb
      .from('refunds')
      .insert({
        order_id: payment.order_id,
        payment_id: payment.id,
        razorpay_payment_id: payment.razorpay_payment_id,
        razorpay_refund_id: rzpRefund.id,
        amount: amountInr,
        refund_type: refundType,
        reason,
        status: rzpRefund.status === 'processed' ? 'processed' : 'initiated',
        initiated_by: auth.owner.userId,
      })
      .select()
      .single();

    await adminDb
      .from('orders')
      .update({
        refund_status: refundType,
        ...(refundType === 'full' ? { payment_status: 'refunded' } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq('id', payment.order_id);

    await adminDb.from('payment_audit_logs').insert({
      order_id: payment.order_id,
      actor_id: auth.owner.userId,
      event: 'razorpay_refund_initiated',
      details: { razorpay_refund_id: rzpRefund.id, amount_inr: amountInr, refund_type: refundType, reason },
    });

    return NextResponse.json({ refund: refundRow, razorpayRefundId: rzpRefund.id });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Refund failed.' },
      { status: 500 }
    );
  }
}
