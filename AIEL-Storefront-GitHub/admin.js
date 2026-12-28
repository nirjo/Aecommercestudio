'use strict';
document.addEventListener('DOMContentLoaded', async () => {
  const { api, esc, inr, getMe } = window.AIEL;
  const root = document.getElementById('adminApp');
  let activeTab = 'orders';

  async function render() {
    const user = await getMe();
    if (!user || user.role !== 'admin') {
      root.innerHTML = `
        <div class="addon-card" style="max-width:480px;margin:auto">
          <h2>Admin Sign In</h2>
          <p class="addon-muted" style="margin-bottom:14px">${user ? `Signed in as ${esc(user.email)} (customer). Sign in with an admin account.` : 'Protected admin portal.'}</p>
          <form id="adminLogin" class="addon-stack">
            <label class="field">Admin email<input type="email" name="email" required></label>
            <label class="field">Password<input type="password" name="password" required></label>
            <div id="adminLoginMsg"></div>
            <button class="btn dark" type="submit">Sign in to Admin</button>
          </form>
        </div>`;
      document.getElementById('adminLogin').onsubmit = async e => {
        e.preventDefault();
        const fd = new FormData(e.target);
        try {
          await api('/api/auth/login', { method: 'POST', body: { email: fd.get('email'), password: fd.get('password') } });
          render();
        } catch (err) {
          document.getElementById('adminLoginMsg').innerHTML = `<div class="addon-alert error">${esc(err.message)}</div>`;
        }
      };
      return;
    }

    root.innerHTML = `
      <div class="addon-row-between" style="margin-bottom:16px">
        <h2>AIEL Back Office</h2>
        <div class="addon-row">
          <a class="btn outline addon-btn-sm" href="/api/admin/export/orders.csv" download>Orders CSV</a>
          <a class="btn outline addon-btn-sm" href="/api/admin/export/customers.csv" download>Customers CSV</a>
          <a class="btn outline addon-btn-sm" href="/api/admin/export/reports.csv" download>Reports CSV</a>
          <button id="adminLogout" class="btn dark addon-btn-sm">Sign out</button>
        </div>
      </div>
      <div class="addon-tabs" role="tablist">
        ${[
          ['orders', 'Orders'],
          ['inventory', 'Inventory'],
          ['refunds', 'Refunds'],
          ['reports', 'Reports'],
          ['products', 'Products'],
          ['coupons', 'Coupons'],
          ['reviews', 'Reviews'],
          ['shipping', 'Shipping & GST']
        ].map(([k, lbl]) => `<button data-tab="${k}" aria-selected="${activeTab === k}">${lbl}</button>`).join('')}
      </div>
      <div id="tabBody"><p class="addon-muted">Loading…</p></div>`;

    document.getElementById('adminLogout').onclick = async () => {
      await api('/api/auth/logout', { method: 'POST' });
      render();
    };
    root.querySelectorAll('[data-tab]').forEach(b => {
      b.onclick = () => { activeTab = b.dataset.tab; render(); };
    });

    await loadTab(activeTab);
  }

  async function loadTab(tab) {
    const body = document.getElementById('tabBody');
    if (tab === 'orders') {
      const { orders } = await api('/api/admin/orders');
      body.innerHTML = `
        <div class="addon-table-wrap"><table class="addon-table">
          <thead><tr><th>Order / Invoice</th><th>Customer</th><th>Total</th><th>Status</th><th>Shipment</th><th>Actions</th></tr></thead>
          <tbody>
            ${orders.map(o => `
              <tr>
                <td><strong>${esc(o.order_number)}</strong><br><small class="addon-muted">${esc(o.invoice_number || '')}</small></td>
                <td>${esc(o.customer_name)}<br><small class="addon-muted">${esc(o.customer_phone)}</small></td>
                <td>${inr(o.total_inr)}<br><small class="addon-muted">GST ${inr(o.total_gst_inr)}</small></td>
                <td>
                  <select data-ord-status="${o.id}">
                    ${['placed', 'packed', 'shipped', 'delivered', 'cancelled'].map(s => `<option ${o.status === s ? 'selected' : ''}>${s}</option>`).join('')}
                  </select>
                </td>
                <td>${o.awb_number ? `${esc(o.courier_provider)}: <strong>${esc(o.awb_number)}</strong> (${esc(o.shipment_status)})` : `<button class="btn lime addon-btn-sm" data-ship="${o.id}">Create Shipment</button>`}</td>
                <td><a class="textbtn" href="/api/orders/${o.id}/invoice.pdf" target="_blank">Invoice PDF</a></td>
              </tr>`).join('')}
          </tbody>
        </table></div>`;
      body.querySelectorAll('[data-ord-status]').forEach(sel => {
        sel.onchange = async () => {
          await api(`/api/admin/orders/${sel.dataset.ordStatus}/status`, { method: 'PATCH', body: { status: sel.value } });
          loadTab('orders');
        };
      });
      body.querySelectorAll('[data-ship]').forEach(btn => {
        btn.onclick = async () => {
          await api(`/api/admin/orders/${btn.dataset.ship}/shipment`, { method: 'POST', body: {} });
          loadTab('orders');
        };
      });
    } else if (tab === 'inventory') {
      const { variants, lowStockCount } = await api('/api/admin/inventory');
      body.innerHTML = `
        <p class="addon-muted" style="margin-bottom:12px">Low-stock alerts: <span class="addon-pill ${lowStockCount ? 'warn' : 'ok'}">${lowStockCount} variants at/below threshold</span></p>
        <div class="addon-table-wrap"><table class="addon-table">
          <thead><tr><th>SKU</th><th>Product</th><th>Variant</th><th>Price</th><th>Stock</th><th>Alert Threshold</th><th>Save</th></tr></thead>
          <tbody>
            ${variants.map(v => `
              <tr>
                <td><strong>${esc(v.sku)}</strong></td>
                <td>${esc(v.product_name)}</td>
                <td>${esc(v.color)} · ${esc(v.size)} · ${esc(v.fit)}</td>
                <td>${inr(v.price_inr)}</td>
                <td><input type="number" min="0" value="${v.stock}" data-stock="${v.id}" style="width:90px"> ${v.isLowStock ? '<span class="addon-pill warn">Low</span>' : ''}</td>
                <td><input type="number" min="0" value="${v.low_stock_threshold}" data-thresh="${v.id}" style="width:80px"></td>
                <td><button class="btn dark addon-btn-sm" data-save-var="${v.id}">Save</button></td>
              </tr>`).join('')}
          </tbody>
        </table></div>`;
      body.querySelectorAll('[data-save-var]').forEach(btn => {
        btn.onclick = async () => {
          const id = btn.dataset.saveVar;
          const stock = Number(body.querySelector(`[data-stock="${id}"]`).value);
          const low_stock_threshold = Number(body.querySelector(`[data-thresh="${id}"]`).value);
          await api(`/api/admin/variants/${id}/stock`, { method: 'PATCH', body: { stock, low_stock_threshold } });
          loadTab('inventory');
        };
      });
    } else if (tab === 'refunds') {
      const { refunds } = await api('/api/admin/refunds');
      body.innerHTML = `
        <div class="addon-table-wrap"><table class="addon-table">
          <thead><tr><th>Order</th><th>Customer</th><th>Type / Amount</th><th>Reason</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${refunds.length ? refunds.map(r => `
              <tr>
                <td>${esc(r.order_number)}</td>
                <td>${esc(r.customer_name)}</td>
                <td>${esc(r.refund_type)} · ${inr(r.amount_inr)}</td>
                <td>${esc(r.reason)}</td>
                <td>${esc(r.status)}${r.credit_note_number ? `<br><a class="inline" href="/api/refunds/${r.id}/credit-note.pdf" target="_blank">${esc(r.credit_note_number)}</a>` : ''}</td>
                <td>${r.status === 'requested' ? `
                  <div class="addon-row">
                    <button class="btn lime addon-btn-sm" data-ref-ok="${r.id}">Approve &amp; Restock</button>
                    <button class="btn outline addon-btn-sm" data-ref-no="${r.id}">Reject</button>
                  </div>` : '-'}</td>
              </tr>`).join('') : '<tr><td colspan="6" class="addon-muted">No refund requests.</td></tr>'}
          </tbody>
        </table></div>`;
      body.querySelectorAll('[data-ref-ok]').forEach(b => {
        b.onclick = async () => {
          await api(`/api/admin/refunds/${b.dataset.refOk}/decision`, { method: 'POST', body: { action: 'approve', restockItems: true } });
          loadTab('refunds');
        };
      });
      body.querySelectorAll('[data-ref-no]').forEach(b => {
        b.onclick = async () => {
          await api(`/api/admin/refunds/${b.dataset.refNo}/decision`, { method: 'POST', body: { action: 'reject' } });
          loadTab('refunds');
        };
      });
    } else if (tab === 'reports') {
      const r = await api('/api/admin/reports');
      body.innerHTML = `
        <div class="addon-grid">
          <div class="addon-card"><h3>GST Tax Summary</h3>
            <p>Orders: <strong>${r.taxSummary.total_orders}</strong></p>
            <p>Taxable: <strong>${inr(r.taxSummary.taxable_value_inr)}</strong></p>
            <p>CGST: ${inr(r.taxSummary.cgst_inr)} · SGST: ${inr(r.taxSummary.sgst_inr)} · IGST: ${inr(r.taxSummary.igst_inr)}</p>
            <p>Grand Total: <strong>${inr(r.taxSummary.grand_total_inr)}</strong></p>
          </div>
          <div class="addon-card"><h3>Top Products</h3>
            ${r.topProducts.length ? r.topProducts.map(p => `<p>${esc(p.product_name)}: <strong>${p.units_sold}</strong> units (${inr(p.revenue_inr)})</p>`).join('') : '<p class="addon-muted">No sales yet.</p>'}
          </div>
          <div class="addon-card"><h3>Coupon Usage</h3>
            ${r.couponUsage.map(c => `<p><strong>${esc(c.code)}</strong> (${esc(c.type)}): ${c.used_count} uses · Discount ${inr(c.total_discount_inr)}</p>`).join('')}
          </div>
        </div>
        <div class="addon-grid" style="margin-top:20px">
          <div class="addon-card"><h3>Sales by Day</h3>${r.salesByDay.map(d => `<p>${esc(d.day)}: ${d.orders} orders · ${inr(d.revenue_inr)}</p>`).join('') || '<p class="addon-muted">No data.</p>'}</div>
          <div class="addon-card"><h3>Sales by Month</h3>${r.salesByMonth.map(m => `<p>${esc(m.month)}: ${m.orders} orders · ${inr(m.revenue_inr)}</p>`).join('') || '<p class="addon-muted">No data.</p>'}</div>
        </div>`;
    } else if (tab === 'products') {
      const { products } = await api('/api/admin/products');
      body.innerHTML = `
        <div class="addon-card" style="margin-bottom:20px">
          <h3>Create Product</h3>
          <form id="prodForm" class="addon-row">
            <input name="name" placeholder="Name" required style="flex:1">
            <input name="category" placeholder="Category" value="Custom Tees" style="width:130px">
            <input name="image_url" placeholder="Image URL" value="assets/collection.webp" style="width:160px">
            <input name="base_price_inr" type="number" placeholder="Price" value="799" style="width:90px">
            <input name="hsn_code" placeholder="HSN" value="6109" style="width:80px">
            <input name="gst_rate" type="number" placeholder="GST%" value="5" style="width:75px">
            <button class="btn lime addon-btn-sm" type="submit">Add Product</button>
          </form>
        </div>
        <div class="addon-card" style="margin-bottom:20px">
          <h3>Add Variant to Product</h3>
          <form id="varForm" class="addon-row">
            <select name="productId" style="width:150px">${products.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select>
            <input name="sku" placeholder="SKU" required style="width:130px">
            <input name="color" placeholder="Color" value="Black" required style="width:100px">
            <input name="size" placeholder="Size" value="M" required style="width:70px">
            <input name="fit" placeholder="Fit" value="Regular" required style="width:100px">
            <input name="stock" type="number" placeholder="Stock" value="15" required style="width:80px">
            <button class="btn dark addon-btn-sm" type="submit">Add Variant</button>
          </form>
        </div>
        <div class="addon-table-wrap"><table class="addon-table">
          <thead><tr><th>ID</th><th>Name</th><th>Category</th><th>Image</th><th>Price</th><th>HSN</th><th>GST %</th><th>Active</th><th>Actions</th></tr></thead>
          <tbody>
            ${products.map(p => `
              <tr>
                <td>${p.id}</td>
                <td><input value="${esc(p.name)}" data-pname="${p.id}"></td>
                <td><input value="${esc(p.category)}" data-pcat="${p.id}" style="width:120px"></td>
                <td><input value="${esc(p.image_url)}" data-pimg="${p.id}" style="width:140px"></td>
                <td><input type="number" value="${Number(p.base_price_inr)}" data-pprice="${p.id}" style="width:80px"></td>
                <td><input value="${esc(p.hsn_code)}" data-phsn="${p.id}" style="width:70px"></td>
                <td><input type="number" value="${Number(p.gst_rate)}" data-pgst="${p.id}" style="width:65px"></td>
                <td><input type="checkbox" ${p.is_active ? 'checked' : ''} data-pactive="${p.id}" style="width:auto"></td>
                <td class="addon-row"><button class="btn dark addon-btn-sm" data-psave="${p.id}">Save</button><button class="btn outline addon-btn-sm" data-pdel="${p.id}">Deactivate</button></td>
              </tr>`).join('')}
          </tbody>
        </table></div>`;
      document.getElementById('prodForm').onsubmit = async e => {
        e.preventDefault();
        const fd = new FormData(e.target);
        await api('/api/admin/products', {
          method: 'POST',
          body: {
            name: fd.get('name'), category: fd.get('category'), image_url: fd.get('image_url'),
            base_price_inr: Number(fd.get('base_price_inr')),
            hsn_code: fd.get('hsn_code'), gst_rate: Number(fd.get('gst_rate')),
            variants: [{ color: 'Black', size: 'M', fit: 'Regular', stock: 20 }]
          }
        });
        loadTab('products');
      };
      document.getElementById('varForm').onsubmit = async e => {
        e.preventDefault();
        const fd = new FormData(e.target);
        await api(`/api/admin/products/${fd.get('productId')}/variants`, {
          method: 'POST',
          body: { sku: fd.get('sku'), color: fd.get('color'), size: fd.get('size'), fit: fd.get('fit'), stock: Number(fd.get('stock')) }
        });
        loadTab('products');
      };
      body.querySelectorAll('[data-psave]').forEach(btn => {
        btn.onclick = async () => {
          const id = btn.dataset.psave;
          await api(`/api/admin/products/${id}`, {
            method: 'PUT',
            body: {
              name: body.querySelector(`[data-pname="${id}"]`).value,
              category: body.querySelector(`[data-pcat="${id}"]`).value,
              image_url: body.querySelector(`[data-pimg="${id}"]`).value,
              base_price_inr: Number(body.querySelector(`[data-pprice="${id}"]`).value),
              hsn_code: body.querySelector(`[data-phsn="${id}"]`).value,
              gst_rate: Number(body.querySelector(`[data-pgst="${id}"]`).value),
              is_active: body.querySelector(`[data-pactive="${id}"]`).checked
            }
          });
          loadTab('products');
        };
      });
      body.querySelectorAll('[data-pdel]').forEach(btn => {
        btn.onclick = async () => {
          await api(`/api/admin/products/${btn.dataset.pdel}`, { method: 'DELETE' });
          loadTab('products');
        };
      });
    } else if (tab === 'coupons') {
      const { coupons } = await api('/api/admin/coupons');
      body.innerHTML = `
        <div class="addon-card" style="margin-bottom:20px">
          <h3>Create Coupon</h3>
          <form id="couponForm" class="addon-row">
            <input name="code" placeholder="CODE" required style="width:130px">
            <select name="type" style="width:150px"><option value="percentage">percentage</option><option value="flat">flat</option><option value="free_shipping">free_shipping</option></select>
            <input name="value" type="number" placeholder="Value" value="10" style="width:90px">
            <input name="min_order_value" type="number" placeholder="Min order" value="499" style="width:100px">
            <input name="usage_limit" type="number" placeholder="Limit" value="100" style="width:90px">
            <button class="btn lime addon-btn-sm" type="submit">Create</button>
          </form>
        </div>
        <div class="addon-table-wrap"><table class="addon-table">
          <thead><tr><th>Code</th><th>Type</th><th>Value</th><th>Min Order</th><th>Used / Limit</th><th>Active</th><th>Actions</th></tr></thead>
          <tbody>
            ${coupons.map(c => `
              <tr>
                <td><strong>${esc(c.code)}</strong></td>
                <td>${esc(c.type)}</td>
                <td>${c.value}</td>
                <td>${inr(c.min_order_value)}</td>
                <td>${c.used_count} / ${c.usage_limit ?? '∞'}</td>
                <td>${c.is_active ? 'Yes' : 'No'}</td>
                <td>
                  <button class="btn outline addon-btn-sm" data-ctoggle="${c.id}" data-active="${c.is_active}">${c.is_active ? 'Disable' : 'Enable'}</button>
                  <button class="btn outline addon-btn-sm" data-cdel="${c.id}">Delete</button>
                </td>
              </tr>`).join('')}
          </tbody>
        </table></div>`;
      document.getElementById('couponForm').onsubmit = async e => {
        e.preventDefault();
        const fd = new FormData(e.target);
        await api('/api/admin/coupons', {
          method: 'POST',
          body: { code: fd.get('code'), type: fd.get('type'), value: Number(fd.get('value')), min_order_value: Number(fd.get('min_order_value')), usage_limit: Number(fd.get('usage_limit')) }
        });
        loadTab('coupons');
      };
      body.querySelectorAll('[data-ctoggle]').forEach(b => {
        b.onclick = async () => {
          await api(`/api/admin/coupons/${b.dataset.ctoggle}`, { method: 'PUT', body: { is_active: b.dataset.active !== 'true' } });
          loadTab('coupons');
        };
      });
      body.querySelectorAll('[data-cdel]').forEach(b => {
        b.onclick = async () => {
          await api(`/api/admin/coupons/${b.dataset.cdel}`, { method: 'DELETE' });
          loadTab('coupons');
        };
      });
    } else if (tab === 'reviews') {
      const { reviews } = await api('/api/admin/reviews');
      body.innerHTML = `
        <div class="addon-table-wrap"><table class="addon-table">
          <thead><tr><th>Product</th><th>Author</th><th>Rating</th><th>Comment</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            ${reviews.length ? reviews.map(r => `
              <tr>
                <td>${esc(r.product_name)}</td>
                <td>${esc(r.author_name)}</td>
                <td>${r.rating} ★</td>
                <td><strong>${esc(r.title)}</strong><br>${esc(r.comment)}</td>
                <td>${esc(r.status)}</td>
                <td>
                  <button class="btn lime addon-btn-sm" data-rev="${r.id}" data-st="approved">Approve</button>
                  <button class="btn outline addon-btn-sm" data-rev="${r.id}" data-st="hidden">Hide</button>
                  <button class="btn outline addon-btn-sm" data-revdel="${r.id}">Delete</button>
                </td>
              </tr>`).join('') : '<tr><td colspan="6" class="addon-muted">No reviews submitted yet.</td></tr>'}
          </tbody>
        </table></div>`;
      body.querySelectorAll('[data-rev]').forEach(b => {
        b.onclick = async () => {
          await api(`/api/admin/reviews/${b.dataset.rev}`, { method: 'PATCH', body: { status: b.dataset.st } });
          loadTab('reviews');
        };
      });
      body.querySelectorAll('[data-revdel]').forEach(b => {
        b.onclick = async () => {
          await api(`/api/admin/reviews/${b.dataset.revdel}`, { method: 'DELETE' });
          loadTab('reviews');
        };
      });
    } else if (tab === 'shipping') {
      const [{ rules, pincodes }, { settings }] = await Promise.all([
        api('/api/admin/shipping-config'),
        api('/api/admin/settings')
      ]);
      const seller = settings.seller || {};
      body.innerHTML = `
        <div class="addon-grid">
          <form id="sellerForm" class="addon-card addon-stack">
            <h3>Seller GSTIN &amp; State</h3>
            <label class="field">Seller name<input name="name" value="${esc(seller.name || '')}"></label>
            <label class="field">GSTIN<input name="gstin" value="${esc(seller.gstin || '')}"></label>
            <label class="field">State (for CGST+SGST vs IGST)<input name="state" value="${esc(seller.state || '')}"></label>
            <label class="field">Address<input name="address" value="${esc(seller.address || '')}"></label>
            <button class="btn dark addon-btn-sm" type="submit">Save seller settings</button>
          </form>
          <form id="pinAddForm" class="addon-card addon-stack">
            <h3>Add / Update Pincode</h3>
            <div class="addon-row">
              <input name="pincode" placeholder="605005" maxlength="6" required style="width:120px">
              <input name="city" placeholder="City" required style="flex:1">
              <input name="state" placeholder="State" required style="flex:1">
            </div>
            <div class="addon-row">
              <select name="zone" style="flex:1"><option value="local">local</option><option value="south">south</option><option value="metro">metro</option><option value="rest_of_india">rest_of_india</option></select>
              <label><input type="checkbox" name="serviceable" checked style="width:auto"> Serviceable</label>
              <label><input type="checkbox" name="cod_available" checked style="width:auto"> COD</label>
            </div>
            <button class="btn lime addon-btn-sm" type="submit">Save Pincode</button>
          </form>
        </div>
        <div class="addon-table-wrap" style="margin-top:20px"><table class="addon-table">
          <thead><tr><th>Rule</th><th>Zone</th><th>Base Rate</th><th>Per 500g</th><th>Free Threshold</th><th>Save</th></tr></thead>
          <tbody>
            ${rules.map(r => `
              <tr>
                <td>${esc(r.label)} (${esc(r.method)})</td>
                <td>${esc(r.zone)}</td>
                <td><input type="number" value="${r.base_rate_inr}" data-rbase="${r.id}" style="width:90px"></td>
                <td><input type="number" value="${r.per_500g_inr}" data-rper="${r.id}" style="width:90px"></td>
                <td><input type="number" value="${r.free_threshold_inr ?? ''}" data-rfree="${r.id}" style="width:100px"></td>
                <td><button class="btn dark addon-btn-sm" data-rsave="${r.id}">Save</button></td>
              </tr>`).join('')}
          </tbody>
        </table></div>
        <p class="addon-muted" style="margin-top:12px">Configured pincodes: ${pincodes.map(p => `${p.pincode} (${p.city}, COD:${p.cod_available ? 'Y' : 'N'})`).join(' · ')}</p>`;

      document.getElementById('sellerForm').onsubmit = async e => {
        e.preventDefault();
        const fd = new FormData(e.target);
        await api('/api/admin/settings', {
          method: 'PUT',
          body: { seller: { name: fd.get('name'), gstin: fd.get('gstin'), state: fd.get('state'), address: fd.get('address') } }
        });
        loadTab('shipping');
      };
      document.getElementById('pinAddForm').onsubmit = async e => {
        e.preventDefault();
        const fd = new FormData(e.target);
        await api('/api/admin/pincodes', {
          method: 'POST',
          body: {
            pincode: fd.get('pincode'), city: fd.get('city'), state: fd.get('state'),
            zone: fd.get('zone'), serviceable: fd.get('serviceable') === 'on', cod_available: fd.get('cod_available') === 'on'
          }
        });
        loadTab('shipping');
      };
      body.querySelectorAll('[data-rsave]').forEach(btn => {
        btn.onclick = async () => {
          const id = btn.dataset.rsave;
          await api(`/api/admin/shipping-rules/${id}`, {
            method: 'PUT',
            body: {
              base_rate_inr: Number(body.querySelector(`[data-rbase="${id}"]`).value),
              per_500g_inr: Number(body.querySelector(`[data-rper="${id}"]`).value),
              free_threshold_inr: body.querySelector(`[data-rfree="${id}"]`).value
            }
          });
          loadTab('shipping');
        };
      });
    }
  }

  render();
});
