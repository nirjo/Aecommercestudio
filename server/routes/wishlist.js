'use strict';
const db = require('../db');
const { parseJsonBody, sendJson, sendError } = require('../http-utils');
const { requireAuth } = require('../auth');

function registerWishlistRoutes(router) {
  router.get('/api/wishlist', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const rows = await db.query(
      `SELECT w.id AS wishlist_id, w.product_id, w.variant_id, w.created_at,
              p.tier_index, p.slug, p.name, p.category, p.description, p.print_label, p.fabric_weight,
              p.base_price_inr, p.image_url
       FROM wishlists w
       JOIN products p ON p.id = w.product_id
       WHERE w.user_id = $1 AND p.is_active = TRUE
       ORDER BY w.created_at DESC`,
      [user.id]
    );
    sendJson(res, 200, {
      items: rows.rows.map(r => ({ ...r, base_price_inr: Number(r.base_price_inr) }))
    });
  });

  router.post('/api/wishlist', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const body = await parseJsonBody(req);
    const productId = Number(body.productId);
    const variantId = body.variantId ? Number(body.variantId) : null;

    if (!Number.isInteger(productId) || productId <= 0) {
      return sendError(res, 400, 'Invalid productId.', 'INVALID_PRODUCT');
    }
    const exists = await db.query(`SELECT id FROM products WHERE id = $1 AND is_active = TRUE`, [productId]);
    if (!exists.rows.length) {
      return sendError(res, 404, 'Product not found.', 'NOT_FOUND');
    }
    await db.query(
      `INSERT INTO wishlists (user_id, product_id, variant_id)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id, product_id) DO UPDATE SET variant_id = COALESCE(EXCLUDED.variant_id, wishlists.variant_id)`,
      [user.id, productId, variantId]
    );
    sendJson(res, 201, { ok: true, productId });
  });

  router.post('/api/wishlist/merge', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const body = await parseJsonBody(req);
    const productIds = Array.isArray(body.productIds) ? body.productIds : [];
    for (const rawId of productIds) {
      const pid = Number(rawId);
      if (!Number.isInteger(pid) || pid <= 0) continue;
      await db.query(
        `INSERT INTO wishlists (user_id, product_id)
         SELECT $1, id FROM products WHERE id = $2 AND is_active = TRUE
         ON CONFLICT (user_id, product_id) DO NOTHING`,
        [user.id, pid]
      );
    }
    const rows = await db.query(`SELECT product_id FROM wishlists WHERE user_id = $1`, [user.id]);
    sendJson(res, 200, { productIds: rows.rows.map(r => r.product_id) });
  });

  router.delete('/api/wishlist/:productId', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const productId = Number(req.params.productId);
    await db.query(`DELETE FROM wishlists WHERE user_id = $1 AND product_id = $2`, [user.id, productId]);
    sendJson(res, 200, { ok: true, productId });
  });
}

module.exports = { registerWishlistRoutes };
