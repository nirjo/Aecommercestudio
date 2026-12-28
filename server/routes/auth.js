'use strict';
const db = require('../db');
const { parseJsonBody, sendJson, sendError } = require('../http-utils');
const {
  hashPassword,
  verifyPassword,
  createSession,
  deleteSession,
  getSessionUser,
  setSessionCookie,
  clearSessionCookie
} = require('../auth');

function publicUser(u) {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    phone: u.phone || '',
    role: u.role,
    preferences: u.preferences_json || {},
    createdAt: u.created_at
  };
}

async function mergeGuestWishlist(userId, guestProductIds) {
  if (!Array.isArray(guestProductIds) || !guestProductIds.length) return;
  for (const rawId of guestProductIds) {
    const pid = Number(rawId);
    if (!Number.isInteger(pid) || pid <= 0) continue;
    await db.query(
      `INSERT INTO wishlists (user_id, product_id)
       SELECT $1, id FROM products WHERE id = $2 AND is_active = TRUE
       ON CONFLICT (user_id, product_id) DO NOTHING`,
      [userId, pid]
    );
  }
}

function registerAuthRoutes(router) {
  router.post('/api/auth/signup', async (req, res) => {
    const body = await parseJsonBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const name = String(body.name || '').trim();
    const phone = String(body.phone || '').trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return sendError(res, 400, 'Please enter a valid email address.', 'INVALID_EMAIL');
    }
    if (password.length < 6) {
      return sendError(res, 400, 'Password must be at least 6 characters.', 'WEAK_PASSWORD');
    }
    if (!name) {
      return sendError(res, 400, 'Please enter your name.', 'MISSING_NAME');
    }

    const existing = await db.query(`SELECT id FROM users WHERE email = $1`, [email]);
    if (existing.rows.length > 0) {
      return sendError(res, 409, 'An account with this email already exists.', 'EMAIL_EXISTS');
    }

    const inserted = await db.query(
      `INSERT INTO users (email, password_hash, name, phone, role, preferences_json)
       VALUES ($1, $2, $3, $4, 'customer', '{}'::jsonb)
       RETURNING id, email, name, phone, role, preferences_json, created_at`,
      [email, hashPassword(password), name, phone]
    );
    const user = inserted.rows[0];
    await mergeGuestWishlist(user.id, body.guestWishlist);
    const session = await createSession(user.id);
    setSessionCookie(res, session.token, req);
    sendJson(res, 201, { user: publicUser(user) });
  });

  router.post('/api/auth/login', async (req, res) => {
    const body = await parseJsonBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');

    const userRes = await db.query(
      `SELECT id, email, password_hash, name, phone, role, preferences_json, created_at
       FROM users WHERE email = $1`,
      [email]
    );
    const user = userRes.rows[0];
    if (!user || !verifyPassword(password, user.password_hash)) {
      return sendError(res, 401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
    }

    await mergeGuestWishlist(user.id, body.guestWishlist);
    const session = await createSession(user.id);
    setSessionCookie(res, session.token, req);
    sendJson(res, 200, { user: publicUser(user) });
  });

  router.post('/api/auth/logout', async (req, res) => {
    const user = await getSessionUser(req);
    if (user?.token) await deleteSession(user.token);
    clearSessionCookie(res, req);
    sendJson(res, 200, { ok: true });
  });

  router.get('/api/auth/me', async (req, res) => {
    const user = await getSessionUser(req);
    sendJson(res, 200, { user: user ? publicUser(user) : null });
  });
}

module.exports = { registerAuthRoutes, publicUser };
