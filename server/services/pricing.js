'use strict';

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

async function validateCoupon(executor, rawCode, subtotalInr, userId = null) {
  const code = String(rawCode || '').trim().toUpperCase();
  if (!code) {
    return { valid: false, error: 'Please enter a coupon code.' };
  }

  const res = await executor.query(`SELECT * FROM coupons WHERE UPPER(code) = $1`, [code]);
  const coupon = res.rows[0];
  if (!coupon || !coupon.is_active) {
    return { valid: false, error: `Coupon "${code}" is invalid or inactive.` };
  }
  if (coupon.expires_at && new Date(coupon.expires_at).getTime() <= Date.now()) {
    return { valid: false, error: `Coupon "${code}" has expired.` };
  }
  const minVal = Number(coupon.min_order_value || 0);
  if (Number(subtotalInr) < minVal) {
    return { valid: false, error: `Minimum order value of ₹${minVal} required for "${code}".` };
  }
  if (coupon.usage_limit !== null && coupon.usage_limit !== undefined && Number(coupon.used_count) >= Number(coupon.usage_limit)) {
    return { valid: false, error: `Coupon "${code}" has reached its total usage limit.` };
  }
  if (userId && coupon.per_user_limit !== null && coupon.per_user_limit !== undefined) {
    const usedRes = await executor.query(
      `SELECT COUNT(*)::int AS c FROM coupon_usages WHERE coupon_id = $1 AND user_id = $2`,
      [coupon.id, userId]
    );
    if (usedRes.rows[0].c >= Number(coupon.per_user_limit)) {
      return { valid: false, error: `You have already used coupon "${code}" the maximum allowed times.` };
    }
  }

  let discountInr = 0;
  let freeShipping = false;
  if (coupon.type === 'percentage') {
    discountInr = round2((Number(subtotalInr) * Number(coupon.value)) / 100);
    if (coupon.max_discount !== null && coupon.max_discount !== undefined) {
      discountInr = Math.min(discountInr, Number(coupon.max_discount));
    }
    discountInr = Math.min(discountInr, Number(subtotalInr));
  } else if (coupon.type === 'flat') {
    discountInr = Math.min(round2(coupon.value), Number(subtotalInr));
  } else if (coupon.type === 'free_shipping') {
    freeShipping = true;
    discountInr = 0;
  }

  return {
    valid: true,
    coupon: {
      id: coupon.id,
      code: coupon.code,
      type: coupon.type,
      value: Number(coupon.value),
      minOrderValue: minVal,
      maxDiscount: coupon.max_discount !== null ? Number(coupon.max_discount) : null
    },
    discountInr: round2(discountInr),
    freeShipping
  };
}

module.exports = { round2, validateCoupon };
