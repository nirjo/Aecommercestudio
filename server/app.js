'use strict';
const { URL } = require('url');
const db = require('./db');
const { seedDatabase } = require('./seed');
const { Router } = require('./router');
const { sendJson, sendError } = require('./http-utils');
const { registerAuthRoutes } = require('./routes/auth');
const { registerAccountRoutes } = require('./routes/account');
const { registerCatalogRoutes } = require('./routes/catalog');
const { registerWishlistRoutes } = require('./routes/wishlist');
const { registerCouponRoutes } = require('./routes/coupons');
const { registerShippingRoutes } = require('./routes/shipping');
const { registerOrderRoutes } = require('./routes/orders');
const { registerReviewRoutes } = require('./routes/reviews');
const { registerRefundRoutes } = require('./routes/refunds');
const { registerExportRoutes } = require('./routes/export');
const { registerAdminRoutes } = require('./routes/admin');

let bootstrapPromise = null;
async function ensureBootstrapped() {
  if (!bootstrapPromise) {
    bootstrapPromise = (async () => {
      try {
        const res = await db.query(`SELECT to_regclass('public.products') AS t`);
        if (!res.rows[0]?.t) {
          await seedDatabase();
        }
      } catch (err) {
        await seedDatabase();
      }
    })().catch(err => {
      bootstrapPromise = null;
      throw err;
    });
  }
  return bootstrapPromise;
}

function buildRouter() {
  const router = new Router();

  router.get('/api/health', async (req, res) => {
    const settingsRes = await db.query(`SELECT key, value_json FROM app_settings`);
    const settings = Object.fromEntries(settingsRes.rows.map(r => [r.key, r.value_json]));
    sendJson(res, 200, {
      ok: true,
      dbMode: db.getMode(),
      featureFlags: settings.feature_flags || {}
    });
  });

  router.get('/api/config', async (req, res) => {
    const settingsRes = await db.query(`SELECT key, value_json FROM app_settings`);
    const settings = Object.fromEntries(settingsRes.rows.map(r => [r.key, r.value_json]));
    sendJson(res, 200, {
      featureFlags: settings.feature_flags || {},
      seller: {
        name: settings.seller?.name,
        state: settings.seller?.state,
        gstin: settings.seller?.gstin
      }
    });
  });

  registerAuthRoutes(router);
  registerAccountRoutes(router);
  registerCatalogRoutes(router);
  registerWishlistRoutes(router);
  registerCouponRoutes(router);
  registerShippingRoutes(router);
  registerOrderRoutes(router);
  registerReviewRoutes(router);
  registerRefundRoutes(router);
  registerExportRoutes(router);
  registerAdminRoutes(router);

  return router;
}

let cachedRouter = null;

async function handleApiRequest(req, res) {
  try {
    await ensureBootstrapped();
    if (!cachedRouter) cachedRouter = buildRouter();
    const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const match = cachedRouter.match(req.method, urlObj.pathname);
    if (!match) {
      return sendError(res, 404, `Route not found: ${req.method} ${urlObj.pathname}`, 'NOT_FOUND');
    }
    req.params = match.params;
    req.query = Object.fromEntries(urlObj.searchParams.entries());
    await match.handler(req, res);
  } catch (err) {
    const status = err.status || 500;
    if (status >= 500) console.error('[API Error]', err);
    sendError(res, status, err.message || 'Internal Server Error', err.code || 'INTERNAL_ERROR');
  }
}

function resetRouterCache() {
  cachedRouter = null;
  bootstrapPromise = null;
}

module.exports = { handleApiRequest, ensureBootstrapped, resetRouterCache };
