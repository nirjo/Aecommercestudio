'use strict';
document.addEventListener('DOMContentLoaded', async () => {
  const { api, esc, inr, setBag, getMe } = window.AIEL;
  const root = document.getElementById('ordersApp');
  const params = new URLSearchParams(location.search);

  async function render() {
    const awbQuery = params.get('awb');
    const user = await getMe();

    if (!user) {
      let trackHtml = '';
      if (awbQuery) {
        try {
          const { tracking } = await api(`/api/orders/track?awb=${encodeURIComponent(awbQuery)}`);
          const evs = Array.isArray(tracking.events_json) ? tracking.events_json : [];
          trackHtml = `<div class="addon-card" style="margin-bottom:20px"><h3>Tracking AWB ${esc(tracking.awb_number)} (${esc(tracking.order_number)})</h3>
            <p class="addon-muted">Status: <strong>${esc(tracking.shipment_status || tracking.status)}</strong></p>
            <ul class="addon-timeline">${evs.map(e => `<li><strong>${esc(e.status)}</strong> · ${esc(e.location || '')}<br><span class="addon-muted">${esc(e.message)} (${esc(String(e.timestamp).slice(0, 16))})</span></li>`).join('')}</ul></div>`;
        } catch {}
      }
      root.innerHTML = `${trackHtml}<div class="addon-card"><h2>Order History</h2><p class="addon-muted" style="margin:12px 0 18px">Sign in to view your orders, download GST invoices, track shipments, and reorder.</p><a class="btn lime" href="/account">Sign in or create account</a></div>`;
      return;
    }

    const { orders } = await api('/api/orders');
    root.innerHTML = `
      <div class="addon-subnav">
        <a href="/account">Profile &amp; Addresses</a>
        <a href="/orders" aria-current="page">Order History</a>
        <a href="/wishlist">Wishlist</a>
      </div>
      <div class="sectionhead"><h2>Your Orders</h2><a class="textbtn" href="/#shop">Place another order</a></div>
      <div class="addon-stack" id="ordersList">
        ${orders.length ? orders.map(o => {
          const events = Array.isArray(o.tracking_events) ? o.tracking_events : [];
          return `
            <article class="addon-card addon-stack">
              <div class="addon-row-between">
                <div>
                  <h3>${esc(o.order_number)}</h3>
                  <p class="addon-muted">Placed ${new Date(o.created_at).toLocaleDateString('en-IN')} · ${esc(o.delivery_mode)} (${esc(o.shipping_method)})</p>
                </div>
                <div class="addon-row">
                  <span class="addon-pill ${o.status === 'delivered' ? 'ok' : o.status === 'cancelled' ? 'warn' : 'lime'}">${esc(o.status.toUpperCase())}</span>
                  <strong>${inr(o.total_inr)}</strong>
                </div>
              </div>
              <div class="addon-table-wrap">
                <table class="addon-table">
                  <thead><tr><th>Item</th><th>Variant</th><th>Qty</th><th>Taxable</th><th>GST</th><th>Total</th></tr></thead>
                  <tbody>
                    ${(o.items || []).map(it => `
                      <tr>
                        <td>${esc(it.product_name)}${it.custom_text ? `<br><small class="addon-muted">“${esc(it.custom_text)}”</small>` : ''}</td>
                        <td>${esc(it.color)} · ${esc(it.size)} · ${esc(it.fit)}</td>
                        <td>${it.qty}</td>
                        <td>${inr(it.taxable_value_inr)}</td>
                        <td>${Number(it.igst_inr) > 0 ? `IGST ${inr(it.igst_inr)}` : `CGST ${inr(it.cgst_inr)} + SGST ${inr(it.sgst_inr)}`}</td>
                        <td>${inr(it.line_total_inr)}</td>
                      </tr>`).join('')}
                  </tbody>
                </table>
              </div>
              <div class="addon-row-between">
                <span class="addon-muted">Invoice: <strong>${esc(o.invoice_number || '-')}</strong> · Shipping: ${inr(o.shipping_inr)}${o.coupon_code ? ` · Coupon: ${esc(o.coupon_code)} (-${inr(o.discount_inr)})` : ''}</span>
                <div class="addon-row">
                  ${o.invoice_number ? `<a class="btn outline addon-btn-sm" href="/api/orders/${o.id}/invoice.pdf" target="_blank">GST Invoice PDF</a>` : ''}
                  <button class="btn lime addon-btn-sm" data-reorder="${o.id}">Reorder</button>
                  ${o.status === 'placed' ? `<button class="btn outline addon-btn-sm" data-cancel="${o.id}">Cancel</button>` : ''}
                </div>
              </div>
              ${o.awb_number ? `
                <div class="addon-box">
                  <h4>Shipment Tracking · ${esc(o.courier_provider)} AWB ${esc(o.awb_number)} (${esc(o.shipment_status)})</h4>
                  <ul class="addon-timeline">
                    ${events.map(ev => `<li><strong>${esc(ev.status)}</strong> ${ev.location ? '· ' + esc(ev.location) : ''} — <span class="addon-muted">${esc(ev.message)} (${esc(String(ev.timestamp).slice(0, 16))})</span></li>`).join('')}
                  </ul>
                </div>` : ''}
              ${o.status === 'delivered' ? `
                <div class="addon-box">
                  <details>
                    <summary style="padding:4px 0;font-size:.95rem">Request Return / Refund or Review</summary>
                    <form class="addon-stack" data-refund-form="${o.id}" style="margin-top:10px">
                      <div class="addon-row">
                        <select name="refundType" style="width:150px"><option value="full">Full refund</option><option value="partial">Partial refund</option></select>
                        <input name="amountInr" type="number" step="0.01" max="${Number(o.total_inr)}" value="${Number(o.total_inr)}" style="width:150px">
                        <input name="reason" placeholder="Reason for return/refund" style="flex:1" required>
                        <button class="btn dark addon-btn-sm" type="submit">Request refund</button>
                      </div>
                      <div class="refund-msg"></div>
                    </form>
                    <div class="addon-row" style="margin-top:10px">
                      ${(o.items || []).filter(i => i.product_id).map(i => `<a class="textbtn" href="/product?id=${i.product_id}#reviewForm">Write review for ${esc(i.product_name)}</a>`).join(' · ')}
                    </div>
                  </details>
                </div>` : ''}
              ${(o.refunds || []).length ? `<div class="addon-box"><h4>Refunds &amp; Credit Notes</h4>${o.refunds.map(r => `<p class="addon-muted">${esc(r.refund_type.toUpperCase())} ${inr(r.amount_inr)} — <strong>${esc(r.status)}</strong> (${esc(r.reason)})${r.credit_note_number ? ` · <a class="inline" href="/api/refunds/${r.id}/credit-note.pdf" target="_blank">Credit Note ${esc(r.credit_note_number)} PDF</a>` : ''}</p>`).join('')}</div>` : ''}
            </article>`;
        }).join('') : `<div class="addon-card"><p>You haven’t placed any orders yet.</p><a class="btn lime" style="margin-top:14px" href="/#shop">Start customizing</a></div>`}
      </div>`;

    root.querySelectorAll('[data-reorder]').forEach(btn => {
      btn.onclick = async () => {
        const { bagItems } = await api(`/api/orders/${btn.dataset.reorder}/reorder`, { method: 'POST' });
        setBag(bagItems);
        location.href = '/';
      };
    });

    root.querySelectorAll('[data-cancel]').forEach(btn => {
      btn.onclick = async () => {
        await api(`/api/orders/${btn.dataset.cancel}/cancel`, { method: 'POST' });
        render();
      };
    });

    root.querySelectorAll('[data-refund-form]').forEach(form => {
      form.onsubmit = async e => {
        e.preventDefault();
        const fd = new FormData(form);
        try {
          await api('/api/refunds', {
            method: 'POST',
            body: {
              orderId: Number(form.dataset.refundForm),
              refundType: fd.get('refundType'),
              amountInr: Number(fd.get('amountInr')),
              reason: fd.get('reason')
            }
          });
          render();
        } catch (err) {
          form.querySelector('.refund-msg').innerHTML = `<div class="addon-alert error">${esc(err.message)}</div>`;
        }
      };
    });
  }

  render();
});
