'use strict';
const db = require('../db');
const { parseJsonBody, readRawBody, sendJson, sendError } = require('../http-utils');
const { getCourierAdapter, verifyWebhookSecret } = require('../services/courier');
const { round2 } = require('../services/pricing');

function inferFallbackPincode(pincode) {
  const prefix3 = pincode.slice(0, 3);
  const first = pincode[0];
  if (prefix3 === '605') {
    return { pincode, city: 'Puducherry', state: 'Puducherry', zone: 'local', serviceable: true, cod_available: true, estimated_days_standard: 2, estimated_days_express: 1, surcharge_inr: 0 };
  }
  const stateMap = { '1': 'Delhi NCR', '2': 'Uttar Pradesh', '3': 'Gujarat', '4': 'Maharashtra', '5': 'Karnataka', '6': 'Tamil Nadu', '7': 'West Bengal', '8': 'Bihar', '9': 'Army Post' };
  const zone = ['5', '6'].includes(first) ? 'south' : 'rest_of_india';
  return {
    pincode,
    city: stateMap[first] || 'India',
    state: stateMap[first] || 'India',
    zone,
    serviceable: true,
    cod_available: true,
    estimated_days_standard: zone === 'south' ? 4 : 6,
    estimated_days_express: 2,
    surcharge_inr: 0
  };
}

async function resolvePincode(executor, rawPin) {
  const pincode = String(rawPin || '').trim();
  if (!/^[1-9]\d{5}$/.test(pincode)) {
    throw Object.assign(new Error('Please enter a valid 6-digit PIN code.'), { status: 400, code: 'INVALID_PINCODE' });
  }
  const res = await executor.query(`SELECT * FROM pincodes WHERE pincode = $1`, [pincode]);
  if (res.rows.length) {
    return { ...res.rows[0], surcharge_inr: Number(res.rows[0].surcharge_inr || 0), source: 'table' };
  }
  const adapter = getCourierAdapter();
  const remote = await adapter.checkPincodeRemote(pincode);
  const fallback = inferFallbackPincode(pincode);
  if (remote) {
    return {
      ...fallback,
      serviceable: remote.serviceable ?? fallback.serviceable,
      cod_available: remote.codAvailable ?? fallback.cod_available,
      estimated_days_standard: remote.estimatedDaysStandard ?? fallback.estimated_days_standard,
      estimated_days_express: remote.estimatedDaysExpress ?? fallback.estimated_days_express,
      city: remote.city || fallback.city,
      state: remote.state || fallback.state,
      source: adapter.name
    };
  }
  return { ...fallback, source: 'fallback' };
}

async function calculateShippingOptions(executor, { pincode, subtotalAfterDiscount, totalWeightGrams, freeShippingCoupon }) {
  const pinInfo = pincode ? await resolvePincode(executor, pincode) : null;
  if (pinInfo && !pinInfo.serviceable) {
    return { serviceable: false, pinInfo, methods: [] };
  }
  const zone = pinInfo?.zone || '*';
  const rulesRes = await executor.query(
    `SELECT * FROM shipping_rules WHERE is_active = TRUE AND (zone = $1 OR zone = '*')
     ORDER BY CASE WHEN zone = $1 THEN 0 ELSE 1 END, id ASC`,
    [zone]
  );

  const units500g = Math.max(1, Math.ceil(Math.max(1, Number(totalWeightGrams || 220)) / 500));
  const surcharge = Number(pinInfo?.surcharge_inr || 0);
  const pickedByMethod = new Map();

  for (const r of rulesRes.rows) {
    if (!pickedByMethod.has(r.method)) {
      pickedByMethod.set(r.method, r);
    }
  }

  const methods = [];
  for (const methodName of ['standard', 'express', 'free']) {
    const r = pickedByMethod.get(methodName);
    if (!r) continue;
    const threshold = r.free_threshold_inr !== null ? Number(r.free_threshold_inr) : null;
    if (methodName === 'free') {
      if (freeShippingCoupon || (threshold !== null && subtotalAfterDiscount >= threshold)) {
        methods.push({
          method: 'free',
          label: r.label,
          rateInr: 0,
          etaDaysMin: pinInfo ? pinInfo.estimated_days_standard : r.eta_days_min,
          etaDaysMax: pinInfo ? pinInfo.estimated_days_standard + 1 : r.eta_days_max,
          freeThresholdInr: threshold
        });
      }
      continue;
    }

    let rate = round2(Number(r.base_rate_inr) + (units500g - 1) * Number(r.per_500g_inr) + surcharge);
    if (methodName === 'standard' && (freeShippingCoupon || (threshold !== null && subtotalAfterDiscount >= threshold))) {
      rate = 0;
    }
    methods.push({
      method: methodName,
      label: r.label,
      rateInr: rate,
      etaDaysMin: methodName === 'express' && pinInfo ? pinInfo.estimated_days_express : (pinInfo ? pinInfo.estimated_days_standard : r.eta_days_min),
      etaDaysMax: methodName === 'express' && pinInfo ? pinInfo.estimated_days_express + 1 : (pinInfo ? pinInfo.estimated_days_standard + 1 : r.eta_days_max),
      freeThresholdInr: threshold
    });
  }

  return { serviceable: true, pinInfo, methods };
}

function registerShippingRoutes(router) {
  router.get('/api/shipping/pincode', async (req, res) => {
    const info = await resolvePincode(db, req.query.pincode);
    sendJson(res, 200, {
      pincode: info.pincode,
      city: info.city,
      state: info.state,
      zone: info.zone,
      serviceable: Boolean(info.serviceable),
      codAvailable: Boolean(info.cod_available),
      estimatedDaysStandard: Number(info.estimated_days_standard),
      estimatedDaysExpress: Number(info.estimated_days_express),
      surchargeInr: Number(info.surcharge_inr || 0),
      source: info.source
    });
  });

  router.post('/api/shipping/quote', async (req, res) => {
    const b = await parseJsonBody(req);
    const quote = await calculateShippingOptions(db, {
      pincode: b.pincode || null,
      subtotalAfterDiscount: Number(b.subtotalAfterDiscount ?? b.subtotal ?? 0),
      totalWeightGrams: Number(b.totalWeightGrams || 220),
      freeShippingCoupon: Boolean(b.freeShippingCoupon)
    });
    sendJson(res, 200, quote);
  });

  router.post('/api/webhooks/courier', async (req, res) => {
    const raw = await readRawBody(req);
    if (!verifyWebhookSecret(req, raw)) {
      return sendError(res, 401, 'Invalid webhook signature.', 'INVALID_SIGNATURE');
    }
    let body = {};
    try { body = raw ? JSON.parse(raw) : {}; } catch {
      return sendError(res, 400, 'Invalid JSON payload.', 'INVALID_JSON');
    }

    const awb = String(body.awbNumber || body.awb || '').trim();
    const status = String(body.status || '').trim().toLowerCase();
    if (!awb || !status) {
      return sendError(res, 400, 'awbNumber and status are required.', 'MISSING_FIELDS');
    }

    const result = await db.transaction(async tx => {
      const shipRes = await tx.query(`SELECT * FROM shipments WHERE awb_number = $1 FOR UPDATE`, [awb]);
      if (!shipRes.rows.length) return null;
      const s = shipRes.rows[0];
      const events = Array.isArray(s.events_json) ? [...s.events_json] : [];
      events.push({
        status,
        location: body.location || '',
        message: body.message || `Status updated to ${status}`,
        timestamp: body.timestamp || new Date().toISOString()
      });
      const updShip = await tx.query(
        `UPDATE shipments SET status = $1, events_json = $2::jsonb, updated_at = NOW() WHERE id = $3 RETURNING *`,
        [status, JSON.stringify(events), s.id]
      );
      if (['picked_up', 'in_transit', 'out_for_delivery', 'shipped'].includes(status)) {
        await tx.query(`UPDATE orders SET status = 'shipped', updated_at = NOW() WHERE id = $1 AND status IN ('placed','packed')`, [s.order_id]);
      } else if (status === 'delivered') {
        await tx.query(`UPDATE orders SET status = 'delivered', updated_at = NOW() WHERE id = $1 AND status != 'cancelled'`, [s.order_id]);
      }
      return updShip.rows[0];
    });

    if (!result) return sendError(res, 404, `Shipment not found for AWB ${awb}`, 'NOT_FOUND');
    sendJson(res, 200, { shipment: result });
  });
}

module.exports = { registerShippingRoutes, resolvePincode, calculateShippingOptions };
