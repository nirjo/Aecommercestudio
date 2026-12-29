import { NextRequest, NextResponse } from 'next/server';
import { createAdminServiceClient } from '@/lib/supabase/server';
import { getRazorpayClient, verifyCheckoutSignature } from '@/lib/razorpay/client';
import { recordVerifiedCaptureAndFulfill } from '@/lib/razorpay/fulfillment';
import { checkRateLimit } from '@/lib/razorpay/rate-limit';

export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip') || 'local';
  if (!checkRateLimit(`verify_payment:${ip}`, 30, 60_000)) {
    return NextResponse.json({ error: 'Too many verification attempts.' }, { status: 429 });
  }

  const adminDb = createAdminServiceClient();
  if (!adminDb) {
    return NextResponse.json({ error: 'Database service credentials missing.' }, { status: 503 });
  }

  try {
    const body = await req.json();
    const internalOrderId = String(body.orderId || '');
    const rzpPaymentId = String(body.razorpay_payment_id || '');
    const rzpSignature = String(body.razorpay_signature || '');
    const clientRzpOrderId = String(body.razorpay_order_id || '');

    if (!internalOrderId || !rzpPaymentId || !rzpSignature) {
      return NextResponse.json({ error: 'Missing required payment verification fields.' }, { status: 400 });
    }

    // Retrieve server-stored Razorpay order ID from payment_attempts (never trust client order_id alone)
    const { data: attempt } = await adminDb
      .from('payment_attempts')
      .select('*')
      .eq('order_id', internalOrderId)
      .eq('razorpay_order_id', clientRzpOrderId)
      .maybeSingle();

    if (!attempt) {
      await adminDb.from('payment_audit_logs').insert({
        order_id: internalOrderId || null,
        event: 'verify_failed_missing_attempt',
        details: { clientRzpOrderId, rzpPaymentId },
        ip_address: ip,
      });
      return NextResponse.json({ error: 'Invalid or unknown payment attempt.' }, { status: 400 });
    }

    const serverRzpOrderId = attempt.razorpay_order_id;
    const isSigValid = verifyCheckoutSignature(serverRzpOrderId, rzpPaymentId, rzpSignature);

    if (!isSigValid) {
      await adminDb.from('payment_attempts').update({ status: 'failed', error_code: 'SIGNATURE_MISMATCH' }).eq('id', attempt.id);
      await adminDb.from('payment_audit_logs').insert({
        order_id: internalOrderId,
        event: 'verify_failed_bad_signature',
        details: { serverRzpOrderId, rzpPaymentId },
        ip_address: ip,
      });
      return NextResponse.json({ error: 'Payment signature verification failed.' }, { status: 400 });
    }

    // Verify captured status, amount, currency & order mapping directly with Razorpay API
    const rzp = getRazorpayClient();
    const fetchedPayment = await rzp.payments.fetch(rzpPaymentId);

    if (fetchedPayment.order_id !== serverRzpOrderId) {
      return NextResponse.json({ error: 'Payment order mapping mismatch.' }, { status: 400 });
    }
    if (fetchedPayment.currency !== 'INR') {
      return NextResponse.json({ error: 'Unsupported payment currency.' }, { status: 400 });
    }
    if (Number(fetchedPayment.amount) !== Number(attempt.amount_paise)) {
      return NextResponse.json({ error: 'Payment amount mismatch detected.' }, { status: 400 });
    }

    let finalStatus = fetchedPayment.status;
    if (finalStatus === 'authorized') {
      const captured = await rzp.payments.capture(rzpPaymentId, attempt.amount_paise, 'INR');
      finalStatus = captured.status;
    }

    if (finalStatus !== 'captured') {
      return NextResponse.json(
        { status: 'pending', message: `Payment is currently ${finalStatus}. Confirmation will complete automatically.` },
        { status: 202 }
      );
    }

    const amountInr = Number(fetchedPayment.amount) / 100;
    const feeInr = Number(fetchedPayment.fee || 0) / 100;
    const taxInr = Number(fetchedPayment.tax || 0) / 100;

    const result = await recordVerifiedCaptureAndFulfill({
      adminDb,
      orderId: internalOrderId,
      razorpayOrderId: serverRzpOrderId,
      razorpayPaymentId: rzpPaymentId,
      razorpaySignature: rzpSignature,
      amountInr,
      method: String(fetchedPayment.method || 'razorpay'),
      paymentType: (attempt.payment_type as 'full' | 'advance' | 'balance') || 'full',
      gatewayFeeInr: feeInr,
      gatewayTaxInr: taxInr,
      ipAddress: ip,
    });

    return NextResponse.json({
      verified: true,
      duplicate: result.duplicate,
      orderId: result.order.id,
      orderNumber: result.order.order_number,
      amountPaid: amountInr,
      totalPaid: Number(result.order.paid_amount),
      remainingBalance: Number(result.order.remaining_balance),
      receiptNumber: result.receiptNumber,
      invoiceNumber: result.invoiceNumber,
      transactionRef: rzpPaymentId,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Payment verification failed.' },
      { status: 500 }
    );
  }
}
