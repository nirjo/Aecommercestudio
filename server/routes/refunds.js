'use strict';
const db = require('../db');
const { parseJsonBody, sendJson, sendError } = require('../http-utils');
const { requireAuth, getSessionUser } = require('../auth');
const { renderInvoicePdfBuffer } = require('../services/invoice');

function registerRefundRoutes(router) {
  router.post('/api/refunds', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const b = await parseJsonBody(req);
    const orderId = Number(b.orderId);
    const refundType = b.refundType === 'partial' ? 'partial' : 'full';
    const reason = String(b.reason || '').trim();

    const oRes = await db.query(`SELECT * FROM orders WHERE id = $1 AND user_id = $2`, [orderId, user.id]);
    if (!oRes.rows.length) return sendError(res, 404, 'Order not found.', 'NOT_FOUND');
    const order = oRes.rows[0];
    if (order.status === 'cancelled') {
      return sendError(res, 400, 'Cancelled orders cannot be refunded via return request.', 'INVALID_STATUS');
    }

    const maxAmount = Number(order.total_inr);
    const amount = refundType === 'full' ? maxAmount : Number(b.amountInr || 0);
    if (!Number.isFinite(amount) || amount <= 0 || amount > maxAmount) {
      return sendError(res, 400, `Refund amount must be between ₹1 and ₹${maxAmount}.`, 'INVALID_AMOUNT');
    }

    const ins = await db.query(
      `INSERT INTO refunds (order_id, user_id, refund_type, amount_inr, reason, status, restock_items)
       VALUES ($1,$2,$3,$4,$5,'requested',$6) RETURNING *`,
      [order.id, user.id, refundType, amount, reason, b.restockItems !== false]
    );
    sendJson(res, 201, { refund: ins.rows[0] });
  });

  router.get('/api/refunds/:id/credit-note.pdf', async (req, res) => {
    const user = await getSessionUser(req);
    if (!user) return sendError(res, 401, 'Authentication required.', 'UNAUTHORIZED');

    const refRes = await db.query(
      `SELECT r.*, o.user_id AS order_user_id, o.order_number
       FROM refunds r JOIN orders o ON o.id = r.order_id
       WHERE r.id = $1`,
      [Number(req.params.id)]
    );
    if (!refRes.rows.length) return sendError(res, 404, 'Refund not found.', 'NOT_FOUND');
    const refund = refRes.rows[0];
    if (user.role !== 'admin' && refund.order_user_id !== user.id) {
      return sendError(res, 403, 'Access denied.', 'FORBIDDEN');
    }
    if (!refund.credit_note_id) {
      return sendError(res, 404, 'Credit note has not been issued for this refund yet.', 'NOT_FOUND');
    }
    const cnRes = await db.query(`SELECT * FROM invoices WHERE id = $1`, [refund.credit_note_id]);
    if (!cnRes.rows.length) return sendError(res, 404, 'Credit note not found.', 'NOT_FOUND');

    const pdfBuf = await renderInvoicePdfBuffer(cnRes.rows[0], refund.order_number);
    const safeName = cnRes.rows[0].invoice_number.replace(/[^A-Za-z0-9_-]/g, '-');
    res.writeHead(200, {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${safeName}.pdf"`,
      'Content-Length': pdfBuf.length
    });
    res.end(pdfBuf);
  });
}

module.exports = { registerRefundRoutes };
