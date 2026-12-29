import { NextRequest, NextResponse } from 'next/server';
import { createAdminServiceClient } from '@/lib/supabase/server';
import { verifyWebhookSignature } from '@/lib/razorpay/client';
import { recordVerifiedCaptureAndFulfill } from '@/lib/razorpay/fulfillment';

export async function POST(req: NextRequest) {
  const adminDb = createAdminServiceClient();
  if (!adminDb) {
    return NextResponse.json({ error: 'Database service unavailable' }, { status: 503 });
  }

  // Raw body is strictly required for HMAC SHA-256 webhook verification
  const rawBody = await req.text();
  const signature = req.headers.get('x-razorpay-signature') || '';
  const eventId = req.headers.get('x-razorpay-event-id') || '';

  if (!verifyWebhookSignature(rawBody, signature)) {
    return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 401 });
  }

  let event: Record<string, unknown>;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Malformed JSON' }, { status: 400 });
  }

  const eventType = String(event.event || '');
  const dedupKey = eventId || `${eventType}:${Date.now()}`;

  // Idempotent insert into webhook_events
  const { error: dedupErr } = await adminDb.from('webhook_events').insert({
    provider: 'razorpay',
    event_id: dedupKey,
    event_type: eventType,
    signature_valid: true,
    payload: event,
    status: 'processed',
  });

  if (dedupErr && dedupErr.code === '23505') {
    return NextResponse.json({ ok: true, duplicate: true });
  }

  try {
    const payload = (event.payload || {}) as Record<string, { entity?: Record<string, unknown> }>;

    if (eventType === 'payment.captured' || eventType === 'order.paid' || eventType === 'payment.authorized') {
      const paymentEntity = payload.payment?.entity;
      if (paymentEntity) {
        const rzpOrderId = String(paymentEntity.order_id || '');
        const rzpPaymentId = String(paymentEntity.id || '');
        const notes = (paymentEntity.notes || {}) as Record<string, string>;

        let orderId = notes.aiel_order_id || '';
        let paymentType: 'full' | 'advance' | 'balance' | 'payment_link' = 'full';

        if (!orderId && rzpOrderId) {
          const { data: attempt } = await adminDb
            .from('payment_attempts')
            .select('order_id, payment_type')
            .eq('razorpay_order_id', rzpOrderId)
            .maybeSingle();
          if (attempt) {
            orderId = attempt.order_id;
            paymentType = (attempt.payment_type as typeof paymentType) || 'full';
          }
        }

        if (orderId && paymentEntity.status === 'captured') {
          await recordVerifiedCaptureAndFulfill({
            adminDb,
            orderId,
            razorpayOrderId: rzpOrderId,
            razorpayPaymentId: rzpPaymentId,
            amountInr: Number(paymentEntity.amount || 0) / 100,
            method: String(paymentEntity.method || 'razorpay'),
            paymentType,
            gatewayFeeInr: Number(paymentEntity.fee || 0) / 100,
            gatewayTaxInr: Number(paymentEntity.tax || 0) / 100,
            webhookEventId: dedupKey,
          });
        }
      }
    } else if (eventType === 'payment.failed') {
      const paymentEntity = payload.payment?.entity;
      if (paymentEntity) {
        const rzpOrderId = String(paymentEntity.order_id || '');
        await adminDb
          .from('payment_attempts')
          .update({
            status: 'failed',
            error_code: String(paymentEntity.error_code || 'PAYMENT_FAILED'),
            error_description: String(paymentEntity.error_description || ''),
            updated_at: new Date().toISOString(),
          })
          .eq('razorpay_order_id', rzpOrderId);
      }
    } else if (eventType === 'payment_link.paid') {
      const linkEntity = payload.payment_link?.entity;
      const paymentEntity = payload.payment?.entity;
      if (linkEntity) {
        const { data: linkRow } = await adminDb
          .from('payment_links')
          .update({ status: 'paid', paid_at: new Date().toISOString() })
          .eq('razorpay_link_id', String(linkEntity.id))
          .select()
          .maybeSingle();

        if (linkRow?.order_id && paymentEntity) {
          await recordVerifiedCaptureAndFulfill({
            adminDb,
            orderId: linkRow.order_id,
            razorpayOrderId: String(paymentEntity.order_id || ''),
            razorpayPaymentId: String(paymentEntity.id || ''),
            amountInr: Number(paymentEntity.amount || 0) / 100,
            method: String(paymentEntity.method || 'razorpay'),
            paymentType: 'payment_link',
            webhookEventId: dedupKey,
          });
        }
      }
    } else if (eventType === 'refund.created' || eventType === 'refund.processed' || eventType === 'refund.failed') {
      const refundEntity = payload.refund?.entity;
      if (refundEntity) {
        const status = eventType === 'refund.processed' ? 'processed' : eventType === 'refund.failed' ? 'failed' : 'initiated';
        await adminDb
          .from('refunds')
          .update({
            status,
            ...(status === 'processed' ? { processed_at: new Date().toISOString() } : {}),
          })
          .eq('razorpay_refund_id', String(refundEntity.id));
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    await adminDb
      .from('webhook_events')
      .update({ status: 'failed', error_message: err instanceof Error ? err.message : 'Processing error' })
      .eq('event_id', dedupKey);
    return NextResponse.json({ error: 'Webhook processing error' }, { status: 500 });
  }
}
