import Razorpay from 'razorpay';
import crypto from 'crypto';

let cachedInstance: Razorpay | null = null;

export function getRazorpayPublicConfig() {
  const keyId = process.env.RAZORPAY_KEY_ID || '';
  const mode = process.env.RAZORPAY_MODE === 'live' || keyId.startsWith('rzp_live_') ? 'live' : 'test';
  return {
    configured: Boolean(keyId && process.env.RAZORPAY_KEY_SECRET),
    keyId,
    mode,
  };
}

export function getRazorpayClient(): Razorpay {
  const keyId = process.env.RAZORPAY_KEY_ID || '';
  const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
  if (!keyId || !keySecret) {
    throw new Error('Razorpay credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured on the server.');
  }
  if (!cachedInstance) {
    cachedInstance = new Razorpay({
      key_id: keyId,
      key_secret: keySecret,
    });
  }
  return cachedInstance;
}

export function verifyCheckoutSignature(
  razorpayOrderId: string,
  razorpayPaymentId: string,
  razorpaySignature: string
): boolean {
  const secret = process.env.RAZORPAY_KEY_SECRET || '';
  if (!secret || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) return false;
  const payload = `${razorpayOrderId}|${razorpayPaymentId}`;
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(razorpaySignature, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function verifyWebhookSignature(rawBody: string, signature: string): boolean {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET || '';
  if (!secret || !rawBody || !signature) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signature, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
