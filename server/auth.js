'use strict';
const crypto = require('crypto');
const db = require('./db');
const { parseCookies, buildCookie, sendError } = require('./http-utils');

const SESSION_COOKIE = 'aiel_session';
const SESSION_TTL_DAYS = 14;

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  const actual = crypto.scryptSync(String(password), salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

async function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 86400 * 1000);
  await db.query(
    `INSERT INTO sessions (token, user_id, expires_at) VALUES ($1, $2, $3)`,
    [token, userId, expiresAt.toISOString()]
  );
  return { token, expiresAt };
}

async function deleteSession(token) {
  if (!token) return;
  await db.query(`DELETE FROM sessions WHERE token = $1`, [token]);
}

function extractToken(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) return authHeader.slice(7).trim();
  const cookies = parseCookies(req);
  return cookies[SESSION_COOKIE] || null;
}

async function getSessionUser(req) {
  if (req._sessionUserLoaded) return req._sessionUser;
  req._sessionUserLoaded = true;
  const token = extractToken(req);
  if (!token) {
    req._sessionUser = null;
    return null;
  }
  const res = await db.query(
    `SELECT u.id, u.email, u.name, u.phone, u.role, u.preferences_json, u.created_at, s.token
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token = $1 AND s.expires_at > NOW()`,
    [token]
  );
  req._sessionUser = res.rows[0] || null;
  return req._sessionUser;
}

async function requireAuth(req, res) {
  const user = await getSessionUser(req);
  if (!user) {
    sendError(res, 401, 'Authentication required', 'UNAUTHORIZED');
    return null;
  }
  return user;
}

async function requireAdmin(req, res) {
  const user = await requireAuth(req, res);
  if (!user) return null;
  if (user.role !== 'admin') {
    sendError(res, 403, 'Admin access required', 'FORBIDDEN');
    return null;
  }
  return user;
}

function setSessionCookie(res, token, req) {
  const isHttps = req.headers['x-forwarded-proto'] === 'https' || Boolean(req.socket?.encrypted);
  res.setHeader('Set-Cookie', buildCookie(SESSION_COOKIE, token, {
    maxAge: SESSION_TTL_DAYS * 86400,
    secure: isHttps,
    httpOnly: true,
    sameSite: 'Lax'
  }));
}

function clearSessionCookie(res, req) {
  const isHttps = req.headers['x-forwarded-proto'] === 'https' || Boolean(req.socket?.encrypted);
  res.setHeader('Set-Cookie', buildCookie(SESSION_COOKIE, '', {
    maxAge: 0,
    secure: isHttps,
    httpOnly: true,
    sameSite: 'Lax'
  }));
}

module.exports = {
  SESSION_COOKIE,
  hashPassword,
  verifyPassword,
  createSession,
  deleteSession,
  getSessionUser,
  requireAuth,
  requireAdmin,
  setSessionCookie,
  clearSessionCookie
};
