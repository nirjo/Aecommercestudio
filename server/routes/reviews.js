'use strict';
const db = require('../db');
const { parseJsonBody, sendJson, sendError } = require('../http-utils');
const { requireAuth } = require('../auth');

function registerReviewRoutes(router) {
  router.get('/api/reviews', async (req, res) => {
    const productId = Number(req.query.productId);
    if (!productId) return sendError(res, 400, 'productId is required.', 'MISSING_PRODUCT_ID');
    const rows = await db.query(
      `SELECT r.id, r.rating, r.title, r.comment, r.created_at, u.name AS author_name
       FROM reviews r JOIN users u ON u.id = r.user_id
       WHERE r.product_id = $1 AND r.status = 'approved'
       ORDER BY r.created_at DESC`,
      [productId]
    );
    sendJson(res, 200, { reviews: rows.rows });
  });

  router.post('/api/reviews', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const b = await parseJsonBody(req);
    const productId = Number(b.productId);
    const rating = Number(b.rating);
    const title = String(b.title || '').trim();
    const comment = String(b.comment || '').trim();

    if (!Number.isInteger(productId) || !Number.isInteger(rating) || rating < 1 || rating > 5) {
      return sendError(res, 400, 'Valid productId and rating (1-5) are required.', 'INVALID_REVIEW');
    }
    if (!comment) {
      return sendError(res, 400, 'Review comment is required.', 'MISSING_COMMENT');
    }

    const delivRes = await db.query(
      `SELECT o.id AS order_id
       FROM orders o
       JOIN order_items oi ON oi.order_id = o.id
       WHERE o.user_id = $1 AND o.status = 'delivered' AND oi.product_id = $2
       ORDER BY o.created_at DESC LIMIT 1`,
      [user.id, productId]
    );
    if (!delivRes.rows.length) {
      return sendError(res, 403, 'You can only review products after delivery.', 'DELIVERY_REQUIRED');
    }

    const orderId = delivRes.rows[0].order_id;
    const ins = await db.query(
      `INSERT INTO reviews (product_id, user_id, order_id, rating, title, comment, status)
       VALUES ($1,$2,$3,$4,$5,$6,'approved')
       ON CONFLICT (user_id, product_id, order_id)
       DO UPDATE SET rating = EXCLUDED.rating, title = EXCLUDED.title, comment = EXCLUDED.comment, updated_at = NOW()
       RETURNING *`,
      [productId, user.id, orderId, rating, title, comment]
    );
    sendJson(res, 201, { review: ins.rows[0] });
  });
}

module.exports = { registerReviewRoutes };
