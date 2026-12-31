import { NextRequest, NextResponse } from 'next/server';
import { createAdminServiceClient, createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

function computeDiscount(coupon: Record<string, unknown>, subtotal: number): { discount: number; freeShipping: boolean } {
  const type = String(coupon.type || 'percentage');
  const val = Number(coupon.value || 0);
  if (type === 'free_shipping') {
    return { discount: 0, freeShipping: true };
  }
  if (type === 'flat') {
    return { discount: Math.min(val, subtotal), freeShipping: false };
  }
  let disc = Math.round(((subtotal * val) / 100) * 100) / 100;
  if (coupon.max_discount != null) {
    disc = Math.min(disc, Number(coupon.max_discount));
  }
  return { discount: Math.min(disc, subtotal), freeShipping: false };
}

export async function POST(req: NextRequest) {
  const db = createAdminServiceClient();
  if (!db) {
    return NextResponse.json({ valid: false, error: 'Database not configured.' }, { status: 503 });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ valid: false, error: 'Invalid JSON body.' }, { status: 400 });
  }

  const subtotal = Math.max(0, Number(body.subtotal || 0));
  const requestedCode = String(body.code || '').trim().toUpperCase();
  const pincode = String(body.pincode || '').trim();
  const customerEmail = String(body.email || '').trim().toLowerCase();

  const userClient = await createClient();
  const {
    data: { user },
  } = await userClient.auth.getUser();

  const nowMs = Date.now();
  const { data: activeCoupons } = await db
    .from('coupons')
    .select('*')
    .eq('active', true)
    .order('min_order_value', { ascending: true });

  // Evaluate eligibility for recommendation + progress bar
  const eligibleCandidates: Array<{ code: string; discount: number; freeShipping: boolean; title: string }> = [];
  let nextUnlock: { code: string; amountNeeded: number; label: string } | null = null;

  for (const c of activeCoupons || []) {
    if (c.starts_at && new Date(c.starts_at).getTime() > nowMs) continue;
    if (c.expires_at && new Date(c.expires_at).getTime() < nowMs) continue;
    if (c.usage_limit != null && Number(c.usage_count || 0) >= Number(c.usage_limit)) continue;

    const minOrder = Number(c.min_order_value || 0);
    if (subtotal < minOrder) {
      if (!nextUnlock) {
        nextUnlock = {
          code: c.code,
          amountNeeded: Math.round((minOrder - subtotal) * 100) / 100,
          label: c.type === 'free_shipping' ? 'Free Shipping' : `${c.value}% OFF`,
        };
      }
      continue;
    }

    const { discount, freeShipping } = computeDiscount(c, subtotal);
    eligibleCandidates.push({
      code: c.code,
      discount,
      freeShipping,
      title: c.title || c.code,
    });
  }

  eligibleCandidates.sort((a, b) => b.discount - a.discount);
  const bestCoupon = eligibleCandidates[0] || null;

  if (!requestedCode) {
    return NextResponse.json({
      valid: false,
      bestCoupon,
      nextUnlock,
      eligibleCount: eligibleCandidates.length,
    });
  }

  const cpn = (activeCoupons || []).find((c) => String(c.code).toUpperCase() === requestedCode);
  if (!cpn) {
    return NextResponse.json(
      { valid: false, error: `Coupon "${requestedCode}" is invalid or currently inactive.`, bestCoupon, nextUnlock },
      { status: 400 }
    );
  }
  if (cpn.starts_at && new Date(cpn.starts_at).getTime() > nowMs) {
    return NextResponse.json(
      { valid: false, error: `Coupon "${requestedCode}" is not active yet.`, bestCoupon, nextUnlock },
      { status: 400 }
    );
  }
  if (cpn.expires_at && new Date(cpn.expires_at).getTime() < nowMs) {
    return NextResponse.json(
      { valid: false, error: `Coupon "${requestedCode}" has expired.`, bestCoupon, nextUnlock },
      { status: 400 }
    );
  }
  if (cpn.usage_limit != null && Number(cpn.usage_count || 0) >= Number(cpn.usage_limit)) {
    return NextResponse.json(
      { valid: false, error: `Coupon "${requestedCode}" has reached its redemption limit.`, bestCoupon, nextUnlock },
      { status: 400 }
    );
  }
  if (subtotal < Number(cpn.min_order_value || 0)) {
    const need = Math.round((Number(cpn.min_order_value) - subtotal) * 100) / 100;
    return NextResponse.json(
      {
        valid: false,
        error: `Add ₹${need} more to unlock ${requestedCode} (minimum order ₹${cpn.min_order_value}).`,
        bestCoupon,
        nextUnlock,
      },
      { status: 400 }
    );
  }
  if (Array.isArray(cpn.eligible_pincodes) && cpn.eligible_pincodes.length > 0 && pincode) {
    if (!cpn.eligible_pincodes.includes(pincode)) {
      return NextResponse.json(
        { valid: false, error: `Coupon "${requestedCode}" is not valid for PIN ${pincode}.`, bestCoupon, nextUnlock },
        { status: 400 }
      );
    }
  }

  // Per-user & first-order enforcement
  const identifierEmail = user?.email?.toLowerCase() || customerEmail;
  if (cpn.first_order_only && (user?.id || identifierEmail)) {
    const ordQuery = db.from('orders').select('id', { count: 'exact', head: true }).neq('payment_status', 'cancelled');
    const { count } = user?.id
      ? await ordQuery.eq('customer_id', user.id)
      : await ordQuery.eq('customer_email', identifierEmail);
    if ((count || 0) > 0) {
      return NextResponse.json(
        { valid: false, error: `Coupon "${requestedCode}" is for first-time customers only.`, bestCoupon, nextUnlock },
        { status: 400 }
      );
    }
  }

  if (cpn.per_user_limit && (user?.id || identifierEmail)) {
    const redQuery = db.from('coupon_redemptions').select('id', { count: 'exact', head: true }).eq('coupon_id', cpn.id);
    const { count } = user?.id
      ? await redQuery.eq('user_id', user.id)
      : await redQuery.eq('customer_email', identifierEmail);
    if ((count || 0) >= Number(cpn.per_user_limit)) {
      return NextResponse.json(
        { valid: false, error: `You have already reached the usage limit for "${requestedCode}".`, bestCoupon, nextUnlock },
        { status: 400 }
      );
    }
  }

  const { discount, freeShipping } = computeDiscount(cpn, subtotal);
  return NextResponse.json({
    valid: true,
    code: cpn.code,
    title: cpn.title || cpn.code,
    type: cpn.type,
    value: Number(cpn.value),
    discountAmount: discount,
    freeShipping,
    terms: cpn.terms || '',
    bestCoupon,
    nextUnlock,
  });
}
