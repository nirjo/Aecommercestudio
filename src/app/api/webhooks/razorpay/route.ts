import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { createAdminServiceClient } from '@/lib/supabase/server';

export async function POST(req: NextRequest) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET || '';
  if (!secret) {
    return NextResponse.json({ error: 'Razorpay webhook secret not configured.' }, { status: 503 });
  }

  const rawBody = await req.text();
  const signature = req.headers.get('x-razorpay-signature') || '';
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');

  if (!signature || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
    return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 401 });
  }

  const payload = JSON.parse(rawBody);
  const eventId = req.headers.get('x-razorpay-event-id') || payload?.payload?.payment?.entity?.id || '';
  const paymentEntity = payload?.payload?.payment?.entity;
  const orderId = paymentEntity?.notes?.aiel_order_id;

  const adminDb = createAdminServiceClient();
  if (!adminDb || !orderId || !paymentEntity) {
    return NextResponse.json({ ok: true, ignored: true });
  }

  // Idempotent insert via unique webhook_event_id
  const { error } = await adminDb.from('payments').insert({
    order_id: orderId,
    method: 'razorpay',
    amount: Number(paymentEntity.amount || 0) / 100,
    status: paymentEntity.status === 'captured' ? 'captured' : 'pending',
    gateway_payment_id: paymentEntity.id,
    webhook_event_id: eventId,
    verified_on_server: true,
    notes: `Razorpay event ${payload.event}`,
  });

  if (error && error.code === '23505') {
    return NextResponse.json({ ok: true, duplicate: true });
  }

  if (!error && paymentEntity.status === 'captured') {
    const amountInr = Number(paymentEntity.amount || 0) / 100;
    const { data: ord } = await adminDb.from('orders').select('paid_amount, total_amount').eq('id', orderId).single();
    if (ord) {
      const nextPaid = Number(ord.paid_amount || 0) + amountInr;
      await adminDb
        .from('orders')
        .update({
          paid_amount: nextPaid,
          payment_status: nextPaid >= Number(ord.total_amount || 0) ? 'paid' : 'partial',
        })
        .eq('id', orderId);
    }
  }

  return NextResponse.json({ ok: true });
}
