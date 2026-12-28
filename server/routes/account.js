'use strict';
const db = require('../db');
const { parseJsonBody, sendJson, sendError } = require('../http-utils');
const { requireAuth } = require('../auth');
const { publicUser } = require('./auth');

function registerAccountRoutes(router) {
  router.put('/api/account/profile', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const body = await parseJsonBody(req);
    const name = body.name !== undefined ? String(body.name).trim() : user.name;
    const phone = body.phone !== undefined ? String(body.phone).trim() : user.phone;
    const prefs = body.preferences && typeof body.preferences === 'object'
      ? { ...(user.preferences_json || {}), ...body.preferences }
      : (user.preferences_json || {});

    if (!name) return sendError(res, 400, 'Name cannot be empty.', 'INVALID_NAME');

    const updated = await db.query(
      `UPDATE users SET name = $1, phone = $2, preferences_json = $3::jsonb
       WHERE id = $4
       RETURNING id, email, name, phone, role, preferences_json, created_at`,
      [name, phone, JSON.stringify(prefs), user.id]
    );
    sendJson(res, 200, { user: publicUser(updated.rows[0]) });
  });

  router.get('/api/account/addresses', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const rows = await db.query(
      `SELECT * FROM addresses WHERE user_id = $1 ORDER BY is_default DESC, id DESC`,
      [user.id]
    );
    sendJson(res, 200, { addresses: rows.rows });
  });

  router.post('/api/account/addresses', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const b = await parseJsonBody(req);
    const label = String(b.label || 'Home').trim();
    const recipientName = String(b.recipient_name || b.recipientName || user.name).trim();
    const phone = String(b.phone || user.phone || '').trim();
    const line1 = String(b.line1 || '').trim();
    const line2 = String(b.line2 || '').trim();
    const city = String(b.city || '').trim();
    const state = String(b.state || '').trim();
    const pincode = String(b.pincode || '').trim();
    const isDefault = Boolean(b.is_default ?? b.isDefault);

    if (!recipientName || !phone || !line1 || !city || !state || !/^[1-9]\d{5}$/.test(pincode)) {
      return sendError(res, 400, 'Please fill recipient, phone, street, city, state, and a valid 6-digit PIN code.', 'INVALID_ADDRESS');
    }

    const address = await db.transaction(async tx => {
      if (isDefault) {
        await tx.query(`UPDATE addresses SET is_default = FALSE WHERE user_id = $1`, [user.id]);
      }
      const resIns = await tx.query(
        `INSERT INTO addresses (user_id, label, recipient_name, phone, line1, line2, city, state, pincode, is_default)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
        [user.id, label, recipientName, phone, line1, line2, city, state, pincode, isDefault]
      );
      return resIns.rows[0];
    });
    sendJson(res, 201, { address });
  });

  router.put('/api/account/addresses/:id', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const addrId = Number(req.params.id);
    const existing = await db.query(`SELECT * FROM addresses WHERE id = $1 AND user_id = $2`, [addrId, user.id]);
    if (!existing.rows.length) return sendError(res, 404, 'Address not found.', 'NOT_FOUND');

    const cur = existing.rows[0];
    const b = await parseJsonBody(req);
    const label = b.label !== undefined ? String(b.label).trim() : cur.label;
    const recipientName = (b.recipient_name ?? b.recipientName) !== undefined ? String(b.recipient_name ?? b.recipientName).trim() : cur.recipient_name;
    const phone = b.phone !== undefined ? String(b.phone).trim() : cur.phone;
    const line1 = b.line1 !== undefined ? String(b.line1).trim() : cur.line1;
    const line2 = b.line2 !== undefined ? String(b.line2).trim() : cur.line2;
    const city = b.city !== undefined ? String(b.city).trim() : cur.city;
    const state = b.state !== undefined ? String(b.state).trim() : cur.state;
    const pincode = b.pincode !== undefined ? String(b.pincode).trim() : cur.pincode;
    const isDefault = (b.is_default ?? b.isDefault) !== undefined ? Boolean(b.is_default ?? b.isDefault) : cur.is_default;

    if (!/^[1-9]\d{5}$/.test(pincode)) {
      return sendError(res, 400, 'Please enter a valid 6-digit PIN code.', 'INVALID_PINCODE');
    }

    const address = await db.transaction(async tx => {
      if (isDefault) {
        await tx.query(`UPDATE addresses SET is_default = FALSE WHERE user_id = $1`, [user.id]);
      }
      const upd = await tx.query(
        `UPDATE addresses SET label=$1, recipient_name=$2, phone=$3, line1=$4, line2=$5, city=$6, state=$7, pincode=$8, is_default=$9
         WHERE id=$10 AND user_id=$11 RETURNING *`,
        [label, recipientName, phone, line1, line2, city, state, pincode, isDefault, addrId, user.id]
      );
      return upd.rows[0];
    });
    sendJson(res, 200, { address });
  });

  router.delete('/api/account/addresses/:id', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const addrId = Number(req.params.id);
    const del = await db.query(`DELETE FROM addresses WHERE id = $1 AND user_id = $2 RETURNING id`, [addrId, user.id]);
    if (!del.rows.length) return sendError(res, 404, 'Address not found.', 'NOT_FOUND');
    sendJson(res, 200, { ok: true });
  });
}

module.exports = { registerAccountRoutes };
