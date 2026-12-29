(function () {
  'use strict';

  const Store = window.AIELStore;
  const Auth = window.AIELAuth;
  const Catalog = window.AIELCatalog;
  const Orders = window.AIELOrders;
  const Pdf = window.AIELPdf;

  let statusNote = { text: '', kind: '' };
  let openRefundOrderId = null;

  function statusBadgeClass(status) {
    if (status === 'delivered') return 'ok';
    if (status === 'cancelled') return 'danger';
    if (status === 'shipped' || status === 'packed') return 'warn';
    return 'lime';
  }

  function reorderItems(order) {
    let bag = [];
    try {
      const parsed = JSON.parse(localStorage.getItem('aiel-bag-v1') || '[]');
      if (Array.isArray(parsed)) bag = parsed;
    } catch (_) {}
    let added = 0;
    order.items.forEach(function (it) {
      const prod = Catalog.getProduct(it.productId);
      if (!prod) return;
      const stock = Catalog.getStockForSelection(prod.id, it.fit, it.color, it.size);
      if (stock <= 0) return;
      bag.push({
        tier: Number.isInteger(prod.tierIndex) ? prod.tierIndex : 0,
        productId: prod.id,
        qty: Math.min(it.qty, stock),
        size: it.size,
        color: it.color,
        fit: it.fit,
        position: it.position,
        text: String(it.text || ''),
        art: null,
        logo: null
      });
      added++;
    });
    if (!added) throw new Error('Items from this order are currently out of stock.');
    localStorage.setItem('aiel-bag-v1', JSON.stringify(bag));
  }

  function render() {
    window.AIELShell.renderSubpageChrome('orders');
    const main = document.getElementById('ordersMain');
    const session = Auth.getSession();

    if (!session) {
      main.innerHTML = `
        <div class="aiel-page-head">
          <div><h2>Order History</h2><p>Sign in to view your placed orders, live tracking timelines, GST invoices, and returns.</p></div>
          <a class="btn lime" href="../account/">Sign in</a>
        </div>
        <div class="aiel-card"><p>Already have an account? <a href="../account/" style="text-decoration:underline;font-weight:700">Sign in at /account</a> (demo: <code>customer@aielstudio.in</code> / <code>Pondy@2026</code>).</p></div>`;
      return;
    }

    const orders = Orders.listMyOrders();
    const listHtml = !orders.length
      ? `<div class="aiel-card" style="text-align:center;padding:42px 20px"><h3>No orders yet</h3><p style="color:var(--grey);margin:10px 0 20px">Place an order from your shopping bag to track shipments and download GST invoices.</p><a class="btn lime" href="../index.html#shop">Start customizing</a></div>`
      : orders.map(function (order) {
          const details = Orders.getOrderDetails(order.id);
          const taxInv = details.invoices.find(function (i) { return i.docType === 'tax_invoice'; });
          const creditNotes = details.invoices.filter(function (i) { return i.docType === 'credit_note'; });
          const shipment = details.shipment;

          const itemRows = order.items.map(function (it) {
            return `<li style="display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid var(--line)">
              <div>
                <strong>${it.qty} × ${Store.escapeHTML(it.productName)}</strong>
                <div style="font-size:.88rem;color:var(--grey)">${Store.escapeHTML(it.fit)} · ${Store.escapeHTML(it.color)} · Size ${Store.escapeHTML(it.size)} · ${Store.escapeHTML(it.position)}${it.text ? ` · “${Store.escapeHTML(it.text)}”` : ''}</div>
              </div>
              <div style="text-align:right">
                <strong>${Store.formatINR(it.lineTotal)}</strong>
                <div style="font-size:.82rem;color:var(--grey)">HSN ${Store.escapeHTML(it.hsnCode)} · GST ${it.gstRate}%</div>
              </div>
            </li>`;
          }).join('');

          const trackingHtml = shipment
            ? `<div class="aiel-card soft" style="margin-top:14px">
                <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px">
                  <strong>Shipment (${Store.escapeHTML(shipment.courierProvider.toUpperCase())}) · AWB: <code>${Store.escapeHTML(shipment.awbNumber)}</code></strong>
                  <span class="aiel-badge">${Store.escapeHTML(shipment.status.replace(/_/g, ' '))}</span>
                </div>
                <ul class="aiel-timeline">${(shipment.events || []).map(function (ev) {
                  return `<li><strong>${Store.escapeHTML(ev.label)}</strong><small>${Store.escapeHTML(ev.location)} · ${new Date(ev.at).toLocaleString('en-IN')}</small></li>`;
                }).join('')}</ul>
              </div>`
            : `<p class="hint" style="margin-top:10px">Shipment AWB will appear once the studio dispatches your order.</p>`;

          const refundList = details.refunds.length
            ? `<div style="margin-top:10px">${details.refunds.map(function (r) {
                return `<span class="aiel-badge ${r.status === 'processed' ? 'ok' : r.status === 'rejected' ? 'danger' : 'warn'}">Refund ${Store.escapeHTML(r.type)} (${Store.formatINR(r.amount)}): ${Store.escapeHTML(r.status)}</span>`;
              }).join(' ')}</div>`
            : '';

          const refundForm = openRefundOrderId === order.id
            ? `<form class="aiel-card soft aiel-stack" data-refund-form="${order.id}" style="margin-top:14px">
                <h4>Request Return / Refund</h4>
                <div class="aiel-grid-2">
                  <div class="aiel-field-group"><label>Type</label><select name="type"><option value="full">Full (${Store.formatINR(order.totalAmount)})</option><option value="partial">Partial</option></select></div>
                  <div class="aiel-field-group"><label>Amount (INR, for partial)</label><input name="amount" type="number" min="1" max="${order.totalAmount}" step="1" value="${order.totalAmount}"></div>
                </div>
                <div class="aiel-field-group"><label>Reason</label><input name="reason" required placeholder="Size issue, print defect, etc."></div>
                <div style="display:flex;gap:8px"><button class="btn dark" type="submit">Submit request</button><button class="btn outline" type="button" data-close-refund>Cancel</button></div>
              </form>`
            : '';

          const gstLine = order.igstAmount > 0
            ? `IGST: ${Store.formatINR(order.igstAmount)}`
            : `CGST: ${Store.formatINR(order.cgstAmount)} + SGST: ${Store.formatINR(order.sgstAmount)}`;

          return `<article class="aiel-card">
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;border-bottom:1px solid var(--line);padding-bottom:12px">
              <div>
                <h3 style="display:inline">${Store.escapeHTML(order.orderNumber)}</h3>
                <span class="aiel-badge ${statusBadgeClass(order.status)}" style="margin-left:8px">${Store.escapeHTML(order.status.toUpperCase())}</span>
                <div style="font-size:.88rem;color:var(--grey);margin-top:4px">Placed ${new Date(order.createdAt).toLocaleString('en-IN')} · ${Store.escapeHTML(order.shippingMethod.toUpperCase())} · ${Store.escapeHTML(order.paymentMethod.toUpperCase())}</div>
              </div>
              <div style="text-align:right">
                <strong style="font-size:1.25rem">${Store.formatINR(order.totalAmount)}</strong>
                <div style="font-size:.82rem;color:var(--grey)">Taxable ${Store.formatINR(order.taxableAmount)} · ${gstLine}${order.shippingAmount ? ` · Ship ${Store.formatINR(order.shippingAmount)}` : ''}</div>
              </div>
            </div>

            <ul style="list-style:none;padding:0;margin:8px 0">${itemRows}</ul>
            ${trackingHtml}
            ${refundList}
            ${refundForm}

            <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:16px">
              ${taxInv ? `<button type="button" class="btn dark" style="min-height:42px;padding:8px 16px" data-dl-inv="${Store.escapeHTML(taxInv.id)}">Download GST Invoice (${Store.escapeHTML(taxInv.invoiceNumber)})</button>` : ''}
              ${creditNotes.map(function (cn) {
                return `<button type="button" class="btn outline" style="min-height:42px;padding:8px 16px" data-dl-inv="${Store.escapeHTML(cn.id)}">Credit Note (${Store.escapeHTML(cn.invoiceNumber)})</button>`;
              }).join('')}
              <button type="button" class="btn lime" style="min-height:42px;padding:8px 16px" data-reorder="${Store.escapeHTML(order.id)}">Reorder</button>
              ${order.status === 'placed' || order.status === 'packed' ? `<button type="button" class="btn outline" style="min-height:42px;padding:8px 16px" data-cancel-order="${Store.escapeHTML(order.id)}">Cancel order</button>` : ''}
              ${order.status === 'delivered' ? `<button type="button" class="btn outline" style="min-height:42px;padding:8px 16px" data-open-refund="${Store.escapeHTML(order.id)}">Request return/refund</button>` : ''}
              ${order.status === 'delivered' && order.items[0] ? `<a class="btn outline" style="min-height:42px;padding:8px 16px" href="../product/?id=${encodeURIComponent(order.items[0].productId)}#reviews">Write review</a>` : ''}
            </div>
          </article>`;
        }).join('');

    main.innerHTML = `
      <div class="aiel-page-head">
        <div><h2>Order History (${orders.length})</h2><p>Track shipments, download sequential GST tax invoices &amp; credit notes, or reorder in one click.</p></div>
        <a class="btn outline" href="../account/">Account &amp; Addresses</a>
      </div>
      ${statusNote.text ? `<div class="aiel-inline-msg ${statusNote.kind}" style="margin-bottom:16px">${Store.escapeHTML(statusNote.text)}</div>` : ''}
      <div class="aiel-stack">${listHtml}</div>`;
  }

  document.addEventListener('click', function (e) {
    const db = Store.load();
    const invBtn = e.target.closest('[data-dl-inv]');
    if (invBtn) {
      const inv = db.invoices.find(function (i) { return i.id === invBtn.dataset.dlInv; });
      if (inv) {
        const ord = db.orders.find(function (o) { return o.id === inv.orderId; });
        Pdf.downloadInvoicePdf(inv, ord);
      }
      return;
    }
    const reBtn = e.target.closest('[data-reorder]');
    if (reBtn) {
      const ord = db.orders.find(function (o) { return o.id === reBtn.dataset.reorder; });
      try {
        reorderItems(ord);
        statusNote = { text: `Items from ${ord.orderNumber} added to your shopping bag. Visit the storefront bag to review.`, kind: 'ok' };
      } catch (err) {
        statusNote = { text: err.message, kind: 'err' };
      }
      render();
      return;
    }
    const cancelBtn = e.target.closest('[data-cancel-order]');
    if (cancelBtn) {
      try {
        Orders.updateOrderStatus(cancelBtn.dataset.cancelOrder, 'cancelled');
        statusNote = { text: 'Order cancelled and variant inventory restored atomically.', kind: 'ok' };
      } catch (err) {
        statusNote = { text: err.message, kind: 'err' };
      }
      render();
      return;
    }
    const openRef = e.target.closest('[data-open-refund]');
    if (openRef) { openRefundOrderId = openRef.dataset.openRefund; render(); return; }
    if (e.target.closest('[data-close-refund]')) { openRefundOrderId = null; render(); }
  });

  document.addEventListener('submit', function (e) {
    const form = e.target.closest('[data-refund-form]');
    if (!form) return;
    e.preventDefault();
    const fd = new FormData(form);
    try {
      Orders.requestRefund(form.dataset.refundForm, {
        type: fd.get('type'),
        amount: fd.get('amount'),
        reason: fd.get('reason')
      });
      openRefundOrderId = null;
      statusNote = { text: 'Return/refund request submitted for studio review.', kind: 'ok' };
    } catch (err) {
      statusNote = { text: err.message, kind: 'err' };
    }
    render();
  });

  document.addEventListener('DOMContentLoaded', render);
})();
