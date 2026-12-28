'use strict';
const db = require('../db');
const { parseJsonBody, sendJson, sendError } = require('../http-utils');
const { getSessionUser } = require('../auth');
const { validateCoupon } = require('../services/pricing');

function registerCouponRoutes(router) {
  router.post('/api/coupons/validate', async (req, res) => {
    const user = await getSessionUser(req);
    const body = await parseJsonBody(req);
    const subtotal = Number(body.subtotal || 0);
    if (!Number.isFinite(subtotal) || subtotal < 0) {
      return sendError(res, 400, 'Invalid subtotal amount.', 'INVALID_SUBTOTAL');
    }
    const result = await validateCoupon(db, body.code, subtotal, user?.id || null);
    if (!result.valid) {
      return sendError(res, 400, result.error, 'INVALID_COUPON');
    }
    sendJson(res, 200, result);
  });
}

module.exports = { registerCouponRoutes };
