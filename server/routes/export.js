'use strict';
const db = require('../db');
const { sendJson, sendText, toCsv } = require('../http-utils');
const { requireAuth } = require('../auth');

function registerExportRoutes(router) {
  router.get('/api/account/export', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const format = (req.query.format || 'json').toLowerCase();

    const [addrRes, ordRes, itemRes, wishRes, revRes] = await Promise.all([
      db.query(`SELECT id, label, recipient_name, phone, line1, line2, city, state, pincode, is_default, created_at FROM addresses WHERE user_id = $1 ORDER BY id`, [user.id]),
      db.query(`SELECT id, order_number, delivery_mode, shipping_method, payment_method, status, coupon_code, subtotal_inr, discount_inr, shipping_inr, taxable_value_inr, cgst_inr, sgst_inr, igst_inr, total_gst_inr, total_inr, created_at FROM orders WHERE user_id = $1 ORDER BY id`, [user.id]),
      db.query(`SELECT oi.* FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE o.user_id = $1 ORDER BY oi.id`, [user.id]),
      db.query(`SELECT w.id, p.name AS product_name, p.slug, w.created_at FROM wishlists w JOIN products p ON p.id = w.product_id WHERE w.user_id = $1 ORDER BY w.id`, [user.id]),
      db.query(`SELECT r.id, p.name AS product_name, r.rating, r.title, r.comment, r.status, r.created_at FROM reviews r JOIN products p ON p.id = r.product_id WHERE r.user_id = $1 ORDER BY r.id`, [user.id])
    ]);

    const payload = {
      exportedAt: new Date().toISOString(),
      profile: {
        id: user.id,
        email: user.email,
        name: user.name,
        phone: user.phone,
        preferences: user.preferences_json || {},
        createdAt: user.created_at
      },
      addresses: addrRes.rows,
      orders: ordRes.rows,
      orderItems: itemRes.rows,
      wishlist: wishRes.rows,
      reviews: revRes.rows
    };

    if (format === 'csv') {
      const flatRows = [];
      flatRows.push({ record_type: 'profile', id: user.id, summary: `${user.name} <${user.email}>`, details: JSON.stringify(user.preferences_json || {}), date: user.created_at });
      for (const a of addrRes.rows) {
        flatRows.push({ record_type: 'address', id: a.id, summary: `${a.label}: ${a.recipient_name}`, details: `${a.line1}, ${a.city}, ${a.state} - ${a.pincode}`, date: a.created_at });
      }
      for (const o of ordRes.rows) {
        flatRows.push({ record_type: 'order', id: o.id, summary: `${o.order_number} (${o.status})`, details: `Total INR ${o.total_inr} | GST ${o.total_gst_inr}`, date: o.created_at });
      }
      for (const w of wishRes.rows) {
        flatRows.push({ record_type: 'wishlist', id: w.id, summary: w.product_name, details: w.slug, date: w.created_at });
      }
      for (const r of revRes.rows) {
        flatRows.push({ record_type: 'review', id: r.id, summary: `${r.product_name} (${r.rating}★)`, details: `${r.title}: ${r.comment}`, date: r.created_at });
      }
      const csv = toCsv(['record_type', 'id', 'summary', 'details', 'date'], flatRows);
      return sendText(res, 200, csv, 'text/csv; charset=utf-8', {
        'Content-Disposition': `attachment; filename="aiel-account-data-${user.id}.csv"`
      });
    }

    sendJson(res, 200, payload, {
      'Content-Disposition': `attachment; filename="aiel-account-data-${user.id}.json"`
    });
  });
}

module.exports = { registerExportRoutes };
