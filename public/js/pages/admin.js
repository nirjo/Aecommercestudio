(function () {
  'use strict';

  const Store = window.AIELStore;
  const Auth = window.AIELAuth;
  const Catalog = window.AIELCatalog;
  const Coupons = window.AIELCoupons;
  const Courier = window.AIELCourier;
  const Shipping = window.AIELShipping;
  const Orders = window.AIELOrders;
  const Reviews = window.AIELReviews;
  const Pdf = window.AIELPdf;
  const Export = window.AIELExport;
  const Reports = window.AIELReports;

  let activeTab = 'orders';
  let orderStatusFilter = 'all';
  let stockFilter = 'all';
  let reviewFilter = 'all';
  let editingProductId = null;
  let editingCouponId = null;
  let flash = { text: '', kind: '' };

  function setFlash(text, kind) {
    flash = { text: text, kind: kind || 'ok' };
  }

  function renderAuthGate(session) {
    const app = document.getElementById('adminApp');
    app.innerHTML = `
      <div class="adm-topbar">
        <div class="wrap">
          <div class="adm-brand"><span>AIEL Design &amp; Printing Studio</span><span class="aiel-badge">Admin Portal</span></div>
          <a class="btn outline" style="color:#fff;border-color:#fff;min-height:40px;padding:8px 16px" href="../index.html">Back to storefront</a>
        </div>
      </div>
      <main class="wrap" style="padding-block:48px;max-width:520px">
        <div class="aiel-card aiel-stack">
          <h2>Studio Admin Sign In</h2>
          ${session ? `<div class="aiel-inline-msg err">Signed in as <strong>${Store.escapeHTML(session.email)}</strong> (${Store.escapeHTML(session.role)}). Admin role required for /admin.</div>` : '<p style="color:var(--grey)">Protected back-office route. Sign in with an administrator account.</p>'}
          <form id="adminLoginForm" class="aiel-stack">
            <div class="aiel-field-group"><label for="admEmail">Admin Email</label><input id="admEmail" type="email" required value="admin@aielstudio.in"></div>
            <div class="aiel-field-group"><label for="admPass">Password</label><input id="admPass" type="password" required value="Admin@2026"></div>
            <button class="btn lime" type="submit">Sign in to Admin</button>
          </form>
          ${flash.text ? `<div class="aiel-inline-msg ${flash.kind}">${Store.escapeHTML(flash.text)}</div>` : ''}
          <p class="hint">Demo admin credentials: <code>admin@aielstudio.in</code> / <code>Admin@2026</code></p>
          ${session ? '<button type="button" class="btn outline" id="admLogoutBtn">Sign out current account</button>' : ''}
        </div>
      </main>`;
  }

  function renderOrdersTab(db) {
    const orders = db.orders.filter(function (o) {
      return orderStatusFilter === 'all' || o.status === orderStatusFilter;
    });

    const rows = orders.map(function (o) {
      const shp = db.shipments.find(function (s) { return s.orderId === o.id; });
      const inv = db.invoices.find(function (i) { return i.orderId === o.id && i.docType === 'tax_invoice'; });
      return `<tr>
        <td><strong>${Store.escapeHTML(o.orderNumber)}</strong><br><small style="color:var(--grey)">${new Date(o.createdAt).toLocaleDateString('en-IN')}</small></td>
        <td>${Store.escapeHTML((o.shippingAddress && o.shippingAddress.recipientName) || 'Customer')}<br><small style="color:var(--grey)">PIN ${Store.escapeHTML((o.shippingAddress && o.shippingAddress.pincode) || '-')}</small></td>
        <td>${o.items.map(function (i) { return `${i.qty}× ${Store.escapeHTML(i.productName)} (${Store.escapeHTML(i.color)}/${Store.escapeHTML(i.size)})`; }).join('<br>')}</td>
        <td><strong>${Store.formatINR(o.totalAmount)}</strong><br><small style="color:var(--grey)">${o.igstAmount > 0 ? 'IGST ' + Store.formatINR(o.igstAmount) : 'CGST+SGST ' + Store.formatINR(o.cgstAmount + o.sgstAmount)}</small></td>
        <td>
          <select class="adm-status-sel" data-order-status="${Store.escapeHTML(o.id)}" style="width:130px;padding:6px 10px;font-size:.86rem">
            ${['placed', 'packed', 'shipped', 'delivered', 'cancelled'].map(function (st) {
              return `<option value="${st}" ${o.status === st ? 'selected' : ''}>${st}</option>`;
            }).join('')}
          </select>
        </td>
        <td>
          ${shp
            ? `<code>${Store.escapeHTML(shp.awbNumber)}</code><br><small>${Store.escapeHTML(shp.courierProvider)} · ${Store.escapeHTML(shp.status)}</small>`
            : (o.status !== 'cancelled'
                ? `<button type="button" class="btn dark adm-btn-sm" data-create-shp="${Store.escapeHTML(o.id)}">Create Shipment</button>`
                : '<small style="color:var(--grey)">Cancelled</small>')}
        </td>
        <td>
          ${inv ? `<button type="button" class="btn outline adm-btn-sm" data-adm-inv="${Store.escapeHTML(inv.id)}">${Store.escapeHTML(inv.invoiceNumber)}</button>` : '-'}
        </td>
      </tr>`;
    }).join('');

    const shipmentsOpts = db.shipments.map(function (s) {
      return `<option value="${Store.escapeHTML(s.awbNumber)}">${Store.escapeHTML(s.awbNumber)} (${Store.escapeHTML(s.status)})</option>`;
    }).join('');

    return `
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:16px">
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <label for="ordFilter" style="font-weight:700">Filter:</label>
          <select id="ordFilter" style="width:auto;padding:8px 34px 8px 12px">
            ${['all', 'placed', 'packed', 'shipped', 'delivered', 'cancelled'].map(function (st) {
              return `<option value="${st}" ${orderStatusFilter === st ? 'selected' : ''}>${st.toUpperCase()}</option>`;
            }).join('')}
          </select>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn outline adm-btn-sm" id="admExportOrdersBtn">Export Orders CSV</button>
          <button type="button" class="btn outline adm-btn-sm" id="admExportCustomersBtn">Export Customers CSV</button>
        </div>
      </div>

      <div class="adm-table-wrap">
        <table class="adm-table">
          <thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Total &amp; GST</th><th>Status</th><th>Shipment / AWB</th><th>GST Invoice</th></tr></thead>
          <tbody>${rows || '<tr><td colspan="7">No orders match this filter.</td></tr>'}</tbody>
        </table>
      </div>

      <div class="aiel-card soft" style="margin-top:20px">
        <h4 style="margin-bottom:10px">Courier Tracking Webhook Simulator</h4>
        <form id="webhookSimForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;align-items:end">
          <div class="aiel-field-group"><label for="whAwb">AWB Number</label><select id="whAwb">${shipmentsOpts || '<option value="">No active shipments</option>'}</select></div>
          <div class="aiel-field-group"><label for="whStatus">Event Status</label><select id="whStatus"><option value="picked_up">picked_up</option><option value="in_transit">in_transit</option><option value="out_for_delivery">out_for_delivery</option><option value="delivered">delivered</option><option value="rto">rto</option></select></div>
          <div class="aiel-field-group"><label for="whLocation">Location</label><input id="whLocation" value="Chennai Sorting Hub"></div>
          <button type="submit" class="btn dark" ${!db.shipments.length ? 'disabled' : ''}>Dispatch Tracking Event</button>
        </form>
      </div>`;
  }

  function renderInventoryTab(db) {
    const lowAlerts = Catalog.getLowStockAlerts();
    const list = db.variants.filter(function (v) {
      if (stockFilter === 'low') return Number(v.stockQty) <= Number(v.lowStockThreshold || db.settings.defaultLowStockThreshold);
      if (stockFilter === 'out') return Number(v.stockQty) <= 0;
      if (stockFilter !== 'all') return v.productId === stockFilter;
      return true;
    });

    const rows = list.map(function (v) {
      const thresh = Number(v.lowStockThreshold != null ? v.lowStockThreshold : db.settings.defaultLowStockThreshold);
      const isLow = v.stockQty <= thresh;
      return `<tr>
        <td><code>${Store.escapeHTML(v.sku)}</code></td>
        <td>${Store.escapeHTML(v.productId)} · ${Store.escapeHTML(v.fit)} · ${Store.escapeHTML(v.color)} · <strong>${Store.escapeHTML(v.size)}</strong></td>
        <td><input class="adm-inline-input" type="number" min="0" value="${v.stockQty}" data-var-stock="${Store.escapeHTML(v.id)}"></td>
        <td><input class="adm-inline-input" type="number" min="0" value="${thresh}" data-var-thresh="${Store.escapeHTML(v.id)}"></td>
        <td>${v.stockQty <= 0 ? '<span class="aiel-badge danger">Out</span>' : isLow ? '<span class="aiel-badge warn">Low</span>' : '<span class="aiel-badge ok">OK</span>'}</td>
        <td><button type="button" class="btn dark adm-btn-sm" data-save-var="${Store.escapeHTML(v.id)}">Update</button></td>
      </tr>`;
    }).join('');

    return `
      ${lowAlerts.length ? `<div class="adm-alert-banner"><strong>Low-stock alert: ${lowAlerts.length} variant(s) at or below reorder threshold.</strong><button type="button" class="btn dark adm-btn-sm" data-stock-filter="low">Show low stock</button></div>` : ''}
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">
        <button type="button" class="btn ${stockFilter === 'all' ? 'dark' : 'outline'} adm-btn-sm" data-stock-filter="all">All (${db.variants.length})</button>
        <button type="button" class="btn ${stockFilter === 'low' ? 'dark' : 'outline'} adm-btn-sm" data-stock-filter="low">Low stock (${lowAlerts.length})</button>
        <button type="button" class="btn ${stockFilter === 'out' ? 'dark' : 'outline'} adm-btn-sm" data-stock-filter="out">Out of stock</button>
        ${db.products.map(function (p) {
          return `<button type="button" class="btn ${stockFilter === p.id ? 'dark' : 'outline'} adm-btn-sm" data-stock-filter="${Store.escapeHTML(p.id)}">${Store.escapeHTML(p.name)}</button>`;
        }).join('')}
      </div>
      <div class="adm-table-wrap">
        <table class="adm-table">
          <thead><tr><th>SKU</th><th>Variant</th><th>Stock Qty</th><th>Low Threshold</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>`;
  }

  function renderProductsTab(db) {
    const editing = editingProductId ? db.products.find(function (p) { return p.id === editingProductId; }) : null;
    const rows = db.products.map(function (p) {
      return `<tr>
        <td><strong>${Store.escapeHTML(p.name)}</strong><br><small style="color:var(--grey)">${Store.escapeHTML(p.id)} · ${Store.escapeHTML(p.category)}</small></td>
        <td>${Store.escapeHTML(p.print)} (${Store.escapeHTML(p.cm)})</td>
        <td>${Store.formatINR(p.cost)}</td>
        <td>HSN ${Store.escapeHTML(p.hsnCode)} · ${p.gstRate}%</td>
        <td>${p.weightGrams}g</td>
        <td>${p.active !== false ? '<span class="aiel-badge ok">Active</span>' : '<span class="aiel-badge danger">Archived</span>'}</td>
        <td style="white-space:nowrap">
          <button type="button" class="btn outline adm-btn-sm" data-edit-prod="${Store.escapeHTML(p.id)}">Edit</button>
          <button type="button" class="btn outline adm-btn-sm" data-del-prod="${Store.escapeHTML(p.id)}">Delete</button>
        </td>
      </tr>`;
    }).join('');

    return `
      <div class="aiel-grid-2" style="align-items:start">
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>Product</th><th>Print</th><th>Price</th><th>HSN / GST</th><th>Weight</th><th>State</th><th>Actions</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
        <form id="productCrudForm" class="aiel-card aiel-stack">
          <h3>${editing ? 'Edit Product: ' + Store.escapeHTML(editing.name) : 'Add New Product'}</h3>
          <input type="hidden" id="prodId" value="${editing ? Store.escapeHTML(editing.id) : ''}">
          <div class="aiel-grid-2">
            <div class="aiel-field-group"><label for="pName">Name</label><input id="pName" required value="${editing ? Store.escapeHTML(editing.name) : ''}"></div>
            <div class="aiel-field-group"><label for="pPrice">Base Price (INR)</label><input id="pPrice" type="number" required min="1" value="${editing ? editing.cost : 799}"></div>
          </div>
          <div class="aiel-grid-2">
            <div class="aiel-field-group"><label for="pPrint">Print Label</label><input id="pPrint" required value="${editing ? Store.escapeHTML(editing.print) : 'A4 print'}"></div>
            <div class="aiel-field-group"><label for="pCm">Print Dimensions</label><input id="pCm" required value="${editing ? Store.escapeHTML(editing.cm) : '21 × 29.7 cm'}"></div>
          </div>
          <div class="aiel-grid-2">
            <div class="aiel-field-group"><label for="pHsn">HSN Code</label><input id="pHsn" required value="${editing ? Store.escapeHTML(editing.hsnCode) : '6109'}"></div>
            <div class="aiel-field-group"><label for="pGst">GST Rate (%)</label><input id="pGst" type="number" step="0.5" min="0" required value="${editing ? editing.gstRate : 5}"></div>
          </div>
          <div class="aiel-grid-2">
            <div class="aiel-field-group"><label for="pCat">Category</label><input id="pCat" value="${editing ? Store.escapeHTML(editing.category) : 'Custom Tees'}"></div>
            <div class="aiel-field-group"><label for="pWeightG">Weight (grams)</label><input id="pWeightG" type="number" min="50" value="${editing ? editing.weightGrams : 240}"></div>
          </div>
          <div class="aiel-field-group"><label for="pDesc">Description</label><input id="pDesc" required value="${editing ? Store.escapeHTML(editing.description) : ''}"></div>
          <div class="aiel-grid-2">
            <div class="aiel-field-group"><label for="pFits">Fits (comma-separated)</label><input id="pFits" value="${editing ? Store.escapeHTML(editing.fits.join(', ')) : 'Regular, Oversized'}"></div>
            <div class="aiel-field-group"><label for="pColors">Colors (comma-separated)</label><input id="pColors" value="${editing ? Store.escapeHTML(editing.palette.join(', ')) : 'Black, White, Ivory'}"></div>
          </div>
          <div class="aiel-grid-2">
            <div class="aiel-field-group"><label for="pRelated">Related IDs (comma-sep)</label><input id="pRelated" value="${editing ? Store.escapeHTML((editing.relatedIds || []).join(', ')) : 'signature, elite'}"></div>
            <div class="aiel-field-group"><label for="pFbt">FBT IDs (comma-sep)</label><input id="pFbt" value="${editing ? Store.escapeHTML((editing.fbtIds || []).join(', ')) : 'signature'}"></div>
          </div>
          <div class="aiel-field-group"><label for="pImg">Image URL</label><input id="pImg" value="${editing ? Store.escapeHTML(editing.imageUrl || 'assets/collection.webp') : 'assets/collection.webp'}"></div>
          <label style="display:flex;align-items:center;gap:8px;font-weight:700"><input id="pActive" type="checkbox" style="width:auto" ${!editing || editing.active !== false ? 'checked' : ''}> Active on storefront</label>
          <div style="display:flex;gap:8px">
            <button class="btn lime" type="submit">${editing ? 'Save product' : 'Create product'}</button>
            ${editing ? '<button class="btn outline" type="button" id="cancelProdEdit">Cancel</button>' : ''}
          </div>
        </form>
      </div>`;
  }

  function renderCouponsTab(db) {
    const editing = editingCouponId ? db.coupons.find(function (c) { return c.id === editingCouponId; }) : null;
    const rows = db.coupons.map(function (c) {
      return `<tr>
        <td><code>${Store.escapeHTML(c.code)}</code></td>
        <td>${Store.escapeHTML(c.type)} (${c.type === 'percentage' ? c.value + '%' : c.type === 'flat' ? Store.formatINR(c.value) : 'Free ship'})</td>
        <td>Min ${Store.formatINR(c.minOrderValue)}</td>
        <td>${c.usageCount || 0} / ${c.usageLimit || '∞'} (per user: ${c.perUserLimit})</td>
        <td>${c.expiresAt ? new Date(c.expiresAt).toLocaleDateString('en-IN') : 'None'}</td>
        <td>${c.active ? '<span class="aiel-badge ok">Active</span>' : '<span class="aiel-badge danger">Off</span>'}</td>
        <td style="white-space:nowrap">
          <button type="button" class="btn outline adm-btn-sm" data-edit-cpn="${Store.escapeHTML(c.id)}">Edit</button>
          <button type="button" class="btn outline adm-btn-sm" data-del-cpn="${Store.escapeHTML(c.id)}">Delete</button>
        </td>
      </tr>`;
    }).join('');

    const usageRows = db.couponUsages.slice(0, 20).map(function (u) {
      const c = db.coupons.find(function (x) { return x.id === u.couponId; });
      return `<tr><td><code>${Store.escapeHTML(c ? c.code : u.couponId)}</code></td><td>${Store.escapeHTML(u.userIdentifier)}</td><td>${Store.escapeHTML(u.orderId)}</td><td>${Store.formatINR(u.discountAmount)}</td><td>${new Date(u.usedAt).toLocaleString('en-IN')}</td></tr>`;
    }).join('');

    return `
      <div class="aiel-grid-2" style="align-items:start">
        <div class="aiel-stack">
          <div class="adm-table-wrap">
            <table class="adm-table">
              <thead><tr><th>Code</th><th>Offer</th><th>Min Order</th><th>Usage</th><th>Expires</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
          <div class="adm-table-wrap">
            <table class="adm-table">
              <thead><tr><th>Coupon</th><th>Customer / Guest</th><th>Order</th><th>Saved</th><th>Date</th></tr></thead>
              <tbody>${usageRows || '<tr><td colspan="5">No coupon redemptions yet.</td></tr>'}</tbody>
            </table>
          </div>
        </div>
        <form id="couponCrudForm" class="aiel-card aiel-stack">
          <h3>${editing ? 'Edit Coupon' : 'Create Coupon'}</h3>
          <input type="hidden" id="cpnId" value="${editing ? Store.escapeHTML(editing.id) : ''}">
          <div class="aiel-grid-2">
            <div class="aiel-field-group"><label for="cpnCode">Code</label><input id="cpnCode" required value="${editing ? Store.escapeHTML(editing.code) : ''}" placeholder="SUMMER15"></div>
            <div class="aiel-field-group"><label for="cpnType">Type</label><select id="cpnType"><option value="percentage" ${editing && editing.type === 'percentage' ? 'selected' : ''}>Percentage</option><option value="flat" ${editing && editing.type === 'flat' ? 'selected' : ''}>Flat INR</option><option value="free_shipping" ${editing && editing.type === 'free_shipping' ? 'selected' : ''}>Free Shipping</option></select></div>
          </div>
          <div class="aiel-grid-2">
            <div class="aiel-field-group"><label for="cpnVal">Value (% or INR)</label><input id="cpnVal" type="number" min="0" value="${editing ? editing.value : 10}"></div>
            <div class="aiel-field-group"><label for="cpnMin">Min Order (INR)</label><input id="cpnMin" type="number" min="0" value="${editing ? editing.minOrderValue : 499}"></div>
          </div>
          <div class="aiel-grid-2">
            <div class="aiel-field-group"><label for="cpnMaxDisc">Max Discount (optional)</label><input id="cpnMaxDisc" type="number" min="0" value="${editing && editing.maxDiscount != null ? editing.maxDiscount : ''}"></div>
            <div class="aiel-field-group"><label for="cpnExp">Expiry Date</label><input id="cpnExp" type="date" value="${editing && editing.expiresAt ? editing.expiresAt.slice(0, 10) : '2027-12-31'}"></div>
          </div>
          <div class="aiel-grid-2">
            <div class="aiel-field-group"><label for="cpnLimit">Total Usage Limit</label><input id="cpnLimit" type="number" min="1" value="${editing && editing.usageLimit != null ? editing.usageLimit : 100}"></div>
            <div class="aiel-field-group"><label for="cpnPerUser">Per-User Limit</label><input id="cpnPerUser" type="number" min="1" value="${editing ? editing.perUserLimit : 1}"></div>
          </div>
          <label style="display:flex;align-items:center;gap:8px;font-weight:700"><input id="cpnActive" type="checkbox" style="width:auto" ${!editing || editing.active ? 'checked' : ''}> Active</label>
          <div style="display:flex;gap:8px">
            <button class="btn lime" type="submit">${editing ? 'Save coupon' : 'Create coupon'}</button>
            ${editing ? '<button class="btn outline" type="button" id="cancelCpnEdit">Cancel</button>' : ''}
          </div>
        </form>
      </div>`;
  }

  function renderRefundsTab(db) {
    const rows = db.refunds.map(function (r) {
      const cn = r.creditNoteId ? db.invoices.find(function (i) { return i.id === r.creditNoteId; }) : null;
      return `<tr>
        <td><strong>${Store.escapeHTML(r.orderNumber || r.orderId)}</strong><br><small style="color:var(--grey)">${new Date(r.createdAt).toLocaleString('en-IN')}</small></td>
        <td>${Store.escapeHTML(r.type)} · <strong>${Store.formatINR(r.amount)}</strong></td>
        <td>${Store.escapeHTML(r.reason)}</td>
        <td><span class="aiel-badge ${r.status === 'processed' ? 'ok' : r.status === 'rejected' ? 'danger' : 'warn'}">${Store.escapeHTML(r.status)}</span>${r.restockedDone ? '<br><small>Stock restored</small>' : ''}</td>
        <td>
          ${r.status === 'requested'
            ? `<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
                <label style="font-size:.82rem"><input type="checkbox" checked id="restock_${Store.escapeHTML(r.id)}" style="width:auto"> Restock</label>
                <button type="button" class="btn lime adm-btn-sm" data-approve-ref="${Store.escapeHTML(r.id)}">Approve &amp; Credit Note</button>
                <button type="button" class="btn outline adm-btn-sm" data-reject-ref="${Store.escapeHTML(r.id)}">Reject</button>
               </div>`
            : (cn ? `<button type="button" class="btn outline adm-btn-sm" data-adm-inv="${Store.escapeHTML(cn.id)}">Credit Note (${Store.escapeHTML(cn.invoiceNumber)})</button>` : '-')}
        </td>
      </tr>`;
    }).join('');

    const eligibleOrders = db.orders.filter(function (o) { return o.status !== 'cancelled'; });
    return `
      <div class="aiel-stack">
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>Order</th><th>Type &amp; Amount</th><th>Reason</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>${rows || '<tr><td colspan="5">No return or refund requests yet.</td></tr>'}</tbody>
          </table>
        </div>
        <form id="adminRefundForm" class="aiel-card soft">
          <h4 style="margin-bottom:10px">Initiate Direct Refund / Return</h4>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;align-items:end">
            <div class="aiel-field-group"><label for="admRefOrder">Order</label><select id="admRefOrder">${eligibleOrders.map(function (o) { return `<option value="${Store.escapeHTML(o.id)}">${Store.escapeHTML(o.orderNumber)} (${Store.formatINR(o.totalAmount)})</option>`; }).join('')}</select></div>
            <div class="aiel-field-group"><label for="admRefType">Type</label><select id="admRefType"><option value="partial">Partial</option><option value="full">Full</option></select></div>
            <div class="aiel-field-group"><label for="admRefAmt">Amount (INR)</label><input id="admRefAmt" type="number" min="1" value="200"></div>
            <div class="aiel-field-group"><label for="admRefReason">Reason</label><input id="admRefReason" required placeholder="Studio adjustment / return"></div>
            <label style="display:flex;align-items:center;gap:6px;font-weight:700"><input id="admRefRestock" type="checkbox" style="width:auto"> Restock items</label>
            <button type="submit" class="btn dark" ${!eligibleOrders.length ? 'disabled' : ''}>Issue Refund &amp; Credit Note</button>
          </div>
        </form>
      </div>`;
  }

  function renderReviewsTab(db) {
    const list = db.reviews.filter(function (r) { return reviewFilter === 'all' || r.status === reviewFilter; });
    const rows = list.map(function (r) {
      return `<tr>
        <td><strong>${Store.escapeHTML(r.productId)}</strong><br><small>${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</small></td>
        <td><strong>${Store.escapeHTML(r.title || 'Review')}</strong><p style="margin-top:4px">${Store.escapeHTML(r.body)}</p><small style="color:var(--grey)">By ${Store.escapeHTML(r.userName)} · Order ${Store.escapeHTML(r.orderId)}</small></td>
        <td><span class="aiel-badge ${r.status === 'approved' ? 'ok' : r.status === 'hidden' ? 'danger' : 'warn'}">${Store.escapeHTML(r.status)}</span></td>
        <td style="white-space:nowrap">
          <button type="button" class="btn lime adm-btn-sm" data-mod-rev="${Store.escapeHTML(r.id)}" data-act="approved">Approve</button>
          <button type="button" class="btn outline adm-btn-sm" data-mod-rev="${Store.escapeHTML(r.id)}" data-act="hidden">Hide</button>
          <button type="button" class="btn outline adm-btn-sm" data-mod-rev="${Store.escapeHTML(r.id)}" data-act="delete">Delete</button>
        </td>
      </tr>`;
    }).join('');

    return `
      <div style="display:flex;gap:8px;margin-bottom:14px">
        ${['all', 'pending', 'approved', 'hidden'].map(function (f) {
          return `<button type="button" class="btn ${reviewFilter === f ? 'dark' : 'outline'} adm-btn-sm" data-rev-filter="${f}">${f.toUpperCase()}</button>`;
        }).join('')}
      </div>
      <div class="adm-table-wrap">
        <table class="adm-table">
          <thead><tr><th>Product &amp; Rating</th><th>Review Content</th><th>Status</th><th>Moderation</th></tr></thead>
          <tbody>${rows || '<tr><td colspan="4">No reviews found.</td></tr>'}</tbody>
        </table>
      </div>`;
  }

  function renderShippingSettingsTab(db) {
    const s = db.settings;
    const stateOpts = Store.INDIAN_STATES.map(function (st) {
      return `<option value="${st[0]}" ${s.sellerStateCode === st[0] ? 'selected' : ''}>${st[1]} (${st[0]})</option>`;
    }).join('');

    return `
      <div class="aiel-stack">
        <form id="sellerSettingsForm" class="aiel-card aiel-stack">
          <h3>Seller GST, Free Shipping Threshold &amp; Courier Config</h3>
          <div class="aiel-grid-2">
            <div class="aiel-field-group"><label for="setSellerName">Seller Legal Name</label><input id="setSellerName" required value="${Store.escapeHTML(s.sellerName)}"></div>
            <div class="aiel-field-group"><label for="setSellerGstin">Seller GSTIN</label><input id="setSellerGstin" required maxlength="15" value="${Store.escapeHTML(s.sellerGstin)}"></div>
          </div>
          <div class="aiel-grid-2">
            <div class="aiel-field-group"><label for="setSellerAddr">Seller Registered Address</label><input id="setSellerAddr" required value="${Store.escapeHTML(s.sellerAddress)}"></div>
            <div class="aiel-field-group"><label for="setSellerState">Seller State (GST Origin)</label><select id="setSellerState">${stateOpts}</select></div>
          </div>
          <div class="aiel-grid-2">
            <div class="aiel-field-group"><label for="setFreeThresh">Free Shipping Cart Threshold (INR)</label><input id="setFreeThresh" type="number" min="0" value="${s.freeShippingThreshold}"></div>
            <div class="aiel-field-group"><label for="setCourier">Active Courier Adapter</label><select id="setCourier"><option value="shiprocket" ${s.courierProvider === 'shiprocket' ? 'selected' : ''}>Shiprocket Adapter</option><option value="delhivery" ${s.courierProvider === 'delhivery' ? 'selected' : ''}>Delhivery Adapter</option></select></div>
          </div>
          <button class="btn lime" type="submit" style="align-self:flex-start">Save Studio &amp; GST Settings</button>
        </form>

        <div class="aiel-grid-2" style="align-items:start">
          <div class="aiel-card aiel-stack">
            <h4>Pincode Serviceability &amp; COD</h4>
            <div class="adm-table-wrap">
              <table class="adm-table">
                <thead><tr><th>PIN</th><th>City / State</th><th>Zone</th><th>COD</th><th>Std/Exp</th><th></th></tr></thead>
                <tbody>${db.pincodes.map(function (p) {
                  return `<tr><td><code>${p.pincode}</code>${p.serviceable ? '' : ' <span class="aiel-badge danger">Off</span>'}</td><td>${Store.escapeHTML(p.city)}, ${Store.escapeHTML(p.stateCode)}</td><td>${Store.escapeHTML(p.zone)}</td><td>${p.codAvailable ? 'Yes' : 'No'}</td><td>${p.standardDays}d / ${p.expressDays}d</td><td><button type="button" class="btn outline adm-btn-sm" data-del-pin="${p.pincode}">×</button></td></tr>`;
                }).join('')}</tbody>
              </table>
            </div>
            <form id="pincodeForm" class="aiel-stack" style="border-top:1px solid var(--line);padding-top:12px">
              <div class="aiel-grid-2">
                <input id="pinCodeVal" maxlength="6" placeholder="PIN (e.g. 605005)" required>
                <input id="pinCity" placeholder="City" required>
              </div>
              <div class="aiel-grid-2">
                <select id="pinStateCode">${Store.INDIAN_STATES.map(function (st) { return `<option value="${st[0]}">${st[1]} (${st[0]})</option>`; }).join('')}</select>
                <select id="pinZone"><option value="local">local</option><option value="regional">regional</option><option value="metro">metro</option><option value="national">national</option><option value="remote">remote</option></select>
              </div>
              <div class="aiel-grid-2">
                <input id="pinStdDays" type="number" min="1" value="3" placeholder="Std days">
                <input id="pinExpDays" type="number" min="1" value="1" placeholder="Exp days">
              </div>
              <div style="display:flex;gap:14px">
                <label><input id="pinServ" type="checkbox" checked style="width:auto"> Serviceable</label>
                <label><input id="pinCod" type="checkbox" checked style="width:auto"> COD available</label>
              </div>
              <button class="btn dark adm-btn-sm" type="submit">Add / Update Pincode</button>
            </form>
          </div>

          <div class="aiel-card aiel-stack">
            <h4>Shipping Rate Rules (by Method, Zone &amp; Weight)</h4>
            <div class="adm-table-wrap">
              <table class="adm-table">
                <thead><tr><th>Method</th><th>Zone</th><th>Base + /500g</th><th>ETA</th><th></th></tr></thead>
                <tbody>${db.shippingRules.map(function (r) {
                  return `<tr><td><strong>${Store.escapeHTML(r.method)}</strong><br><small>${Store.escapeHTML(r.name)}</small></td><td>${Store.escapeHTML(r.zone)}</td><td>${Store.formatINR(r.baseRate)} + ${Store.formatINR(r.per500gRate)}</td><td>${r.etaMinDays}-${r.etaMaxDays}d</td><td><button type="button" class="btn outline adm-btn-sm" data-del-rule="${Store.escapeHTML(r.id)}">×</button></td></tr>`;
                }).join('')}</tbody>
              </table>
            </div>
            <form id="shipRuleForm" class="aiel-stack" style="border-top:1px solid var(--line);padding-top:12px">
              <div class="aiel-grid-2">
                <select id="ruleMethod"><option value="standard">standard</option><option value="express">express</option></select>
                <input id="ruleZone" value="all" placeholder="Zone (local/regional/metro/all)">
              </div>
              <div class="aiel-grid-2">
                <input id="ruleBase" type="number" min="0" value="69" placeholder="Base rate (INR)">
                <input id="rulePer500" type="number" min="0" value="15" placeholder="Per extra 500g">
              </div>
              <button class="btn dark adm-btn-sm" type="submit">Add Shipping Rule</button>
            </form>
          </div>
        </div>
      </div>`;
  }

  function renderReportsTab() {
    const rep = Reports.buildReports();
    return `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:16px">
        <h3>Analytics, GST Summary &amp; CSV Exports</h3>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn lime adm-btn-sm" id="admExportReportBtn">Export Report CSV</button>
          <button type="button" class="btn outline adm-btn-sm" id="admExportOrdersBtn">Export Orders CSV</button>
          <button type="button" class="btn outline adm-btn-sm" id="admExportCustomersBtn">Export Customers CSV</button>
        </div>
      </div>

      <div class="adm-kpis">
        <div class="adm-kpi"><small>Gross Revenue</small><strong>${Store.formatINR(rep.taxSummary.revenue)}</strong></div>
        <div class="adm-kpi"><small>Taxable Value</small><strong>${Store.formatINR(rep.taxSummary.taxable)}</strong></div>
        <div class="adm-kpi"><small>CGST + SGST</small><strong>${Store.formatINR(rep.taxSummary.cgst + rep.taxSummary.sgst)}</strong></div>
        <div class="adm-kpi"><small>IGST</small><strong>${Store.formatINR(rep.taxSummary.igst)}</strong></div>
        <div class="adm-kpi"><small>Total Stock Units</small><strong>${rep.stockSummary.totalUnits}</strong></div>
      </div>

      <div class="aiel-grid-2">
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>Day</th><th>Orders</th><th>Taxable</th><th>GST</th><th>Total</th></tr></thead>
            <tbody>${rep.dailySales.map(function (d) {
              return `<tr><td>${d.key}</td><td>${d.orders}</td><td>${Store.formatINR(d.taxable)}</td><td>${Store.formatINR(d.tax)}</td><td><strong>${Store.formatINR(d.revenue)}</strong></td></tr>`;
            }).join('') || '<tr><td colspan="5">No sales yet.</td></tr>'}</tbody>
          </table>
        </div>
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>Month</th><th>Orders</th><th>Taxable</th><th>GST</th><th>Total</th></tr></thead>
            <tbody>${rep.monthlySales.map(function (m) {
              return `<tr><td>${m.key}</td><td>${m.orders}</td><td>${Store.formatINR(m.taxable)}</td><td>${Store.formatINR(m.tax)}</td><td><strong>${Store.formatINR(m.revenue)}</strong></td></tr>`;
            }).join('') || '<tr><td colspan="5">No sales yet.</td></tr>'}</tbody>
          </table>
        </div>
      </div>

      <div class="aiel-grid-2" style="margin-top:20px">
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>Top Product</th><th>Units Sold</th><th>Revenue</th></tr></thead>
            <tbody>${rep.topProducts.map(function (p) {
              return `<tr><td><strong>${Store.escapeHTML(p.name)}</strong></td><td>${p.units}</td><td>${Store.formatINR(p.revenue)}</td></tr>`;
            }).join('') || '<tr><td colspan="3">No product sales yet.</td></tr>'}</tbody>
          </table>
        </div>
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>Coupon</th><th>Type</th><th>Uses</th><th>Total Discount</th></tr></thead>
            <tbody>${rep.couponStats.map(function (c) {
              return `<tr><td><code>${Store.escapeHTML(c.code)}</code></td><td>${Store.escapeHTML(c.type)}</td><td>${c.uses}</td><td>${Store.formatINR(c.discountTotal)}</td></tr>`;
            }).join('')}</tbody>
          </table>
        </div>
      </div>`;
  }

  function render() {
    const session = Auth.getSession();
    if (!session || session.role !== 'admin') {
      renderAuthGate(session);
      return;
    }

    const db = Store.load();
    const rep = Reports.buildReports();
    const lowCount = Catalog.getLowStockAlerts().length;
    const pendingReviews = db.reviews.filter(function (r) { return r.status === 'pending'; }).length;
    const pendingRefunds = db.refunds.filter(function (r) { return r.status === 'requested'; }).length;

    const tabs = [
      ['orders', `Orders (${db.orders.length})`],
      ['inventory', `Inventory (${lowCount} low)`],
      ['products', `Products (${db.products.length})`],
      ['coupons', `Coupons (${db.coupons.length})`],
      ['refunds', `Refunds (${pendingRefunds} pending)`],
      ['reviews', `Reviews (${pendingReviews} pending)`],
      ['shipping', 'Shipping & GST'],
      ['reports', 'Reports & CSV']
    ];

    let bodyHtml = '';
    if (activeTab === 'orders') bodyHtml = renderOrdersTab(db);
    else if (activeTab === 'inventory') bodyHtml = renderInventoryTab(db);
    else if (activeTab === 'products') bodyHtml = renderProductsTab(db);
    else if (activeTab === 'coupons') bodyHtml = renderCouponsTab(db);
    else if (activeTab === 'refunds') bodyHtml = renderRefundsTab(db);
    else if (activeTab === 'reviews') bodyHtml = renderReviewsTab(db);
    else if (activeTab === 'shipping') bodyHtml = renderShippingSettingsTab(db);
    else if (activeTab === 'reports') bodyHtml = renderReportsTab();

    document.getElementById('adminApp').innerHTML = `
      <div class="adm-topbar">
        <div class="wrap">
          <div class="adm-brand"><span>AIEL Design &amp; Printing Studio</span><span class="aiel-badge">Admin / Back Office</span></div>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <span style="font-size:.88rem;color:var(--purple)">${Store.escapeHTML(session.email)}</span>
            <a class="btn outline" style="color:#fff;border-color:#fff;min-height:38px;padding:6px 14px;font-size:.86rem" href="../index.html">Storefront</a>
            <button type="button" class="btn lime" style="min-height:38px;padding:6px 14px;font-size:.86rem" id="admLogoutBtn">Sign out</button>
          </div>
        </div>
      </div>
      <div class="adm-nav">
        <div class="wrap">
          <div class="aiel-tabs">${tabs.map(function (t) {
            return `<button type="button" data-adm-tab="${t[0]}" aria-selected="${activeTab === t[0]}">${t[1]}</button>`;
          }).join('')}</div>
        </div>
      </div>
      <main class="wrap adm-main">
        <div class="adm-kpis">
          <div class="adm-kpi"><small>Active Orders</small><strong>${rep.totalOrders}</strong></div>
          <div class="adm-kpi"><small>Revenue (incl. GST)</small><strong>${Store.formatINR(rep.taxSummary.revenue)}</strong></div>
          <div class="adm-kpi"><small>Low Stock Alerts</small><strong>${lowCount}</strong></div>
          <div class="adm-kpi"><small>Next GST Invoice Seq</small><strong>${Store.currentFY()} #${Number(db.invoiceCounters[Store.currentFY() + ':tax_invoice'] || 0) + 1}</strong></div>
        </div>
        ${flash.text ? `<div class="aiel-inline-msg ${flash.kind}" style="margin-bottom:16px">${Store.escapeHTML(flash.text)}</div>` : ''}
        ${bodyHtml}
      </main>`;
  }

  document.addEventListener('click', function (e) {
    const db = Store.load();
    if (e.target.id === 'admLogoutBtn') { Auth.logout(); setFlash('Signed out.'); render(); return; }
    const tabBtn = e.target.closest('[data-adm-tab]');
    if (tabBtn) { activeTab = tabBtn.dataset.admTab; flash = { text: '', kind: '' }; render(); return; }
    const stockBtn = e.target.closest('[data-stock-filter]');
    if (stockBtn) { stockFilter = stockBtn.dataset.stockFilter; render(); return; }
    const revBtn = e.target.closest('[data-rev-filter]');
    if (revBtn) { reviewFilter = revBtn.dataset.revFilter; render(); return; }

    if (e.target.id === 'admExportOrdersBtn') { Export.exportAdminOrdersCSV(); return; }
    if (e.target.id === 'admExportCustomersBtn') { Export.exportAdminCustomersCSV(); return; }
    if (e.target.id === 'admExportReportBtn') { Export.exportAdminReportCSV(Reports.buildReports()); return; }

    const shpBtn = e.target.closest('[data-create-shp]');
    if (shpBtn) {
      try {
        const shp = Courier.createShipment(shpBtn.dataset.createShp);
        setFlash(`Shipment created via ${shp.courierProvider}. AWB: ${shp.awbNumber}`);
      } catch (err) {
        setFlash(err.message, 'err');
      }
      render();
      return;
    }

    const invBtn = e.target.closest('[data-adm-inv]');
    if (invBtn) {
      const inv = db.invoices.find(function (i) { return i.id === invBtn.dataset.admInv; });
      if (inv) {
        const ord = db.orders.find(function (o) { return o.id === inv.orderId; });
        Pdf.downloadInvoicePdf(inv, ord);
      }
      return;
    }

    const saveVarBtn = e.target.closest('[data-save-var]');
    if (saveVarBtn) {
      const id = saveVarBtn.dataset.saveVar;
      const qtyEl = document.querySelector(`[data-var-stock="${CSS.escape(id)}"]`);
      const thEl = document.querySelector(`[data-var-thresh="${CSS.escape(id)}"]`);
      try {
        Catalog.updateVariantStock(id, qtyEl.value, thEl.value);
        setFlash(`Updated stock for ${id}.`);
      } catch (err) {
        setFlash(err.message, 'err');
      }
      render();
      return;
    }

    const editProd = e.target.closest('[data-edit-prod]');
    if (editProd) { editingProductId = editProd.dataset.editProd; render(); return; }
    if (e.target.id === 'cancelProdEdit') { editingProductId = null; render(); return; }
    const delProd = e.target.closest('[data-del-prod]');
    if (delProd) {
      const res = Catalog.deleteProduct(delProd.dataset.delProd);
      setFlash(res.archived ? 'Product has existing orders and was archived.' : 'Product deleted.');
      render();
      return;
    }

    const editCpn = e.target.closest('[data-edit-cpn]');
    if (editCpn) { editingCouponId = editCpn.dataset.editCpn; render(); return; }
    if (e.target.id === 'cancelCpnEdit') { editingCouponId = null; render(); return; }
    const delCpn = e.target.closest('[data-del-cpn]');
    if (delCpn) { Coupons.deleteCoupon(delCpn.dataset.delCpn); setFlash('Coupon deleted.'); render(); return; }

    const appRef = e.target.closest('[data-approve-ref]');
    if (appRef) {
      const rid = appRef.dataset.approveRef;
      const restockChk = document.getElementById('restock_' + rid);
      try {
        const out = Orders.resolveRefund(rid, 'approved', restockChk && restockChk.checked);
        setFlash(`Refund approved. Credit Note ${out.creditNote.invoiceNumber} generated.`);
      } catch (err) {
        setFlash(err.message, 'err');
      }
      render();
      return;
    }
    const rejRef = e.target.closest('[data-reject-ref]');
    if (rejRef) {
      try {
        Orders.resolveRefund(rejRef.dataset.rejectRef, 'rejected', false);
        setFlash('Refund request rejected.');
      } catch (err) {
        setFlash(err.message, 'err');
      }
      render();
      return;
    }

    const modRev = e.target.closest('[data-mod-rev]');
    if (modRev) {
      Reviews.moderateReview(modRev.dataset.modRev, modRev.dataset.act);
      setFlash(`Review action (${modRev.dataset.act}) applied.`);
      render();
      return;
    }

    const delPin = e.target.closest('[data-del-pin]');
    if (delPin) { Shipping.deletePincode(delPin.dataset.delPin); setFlash('Pincode removed.'); render(); return; }
    const delRule = e.target.closest('[data-del-rule]');
    if (delRule) { Shipping.deleteShippingRule(delRule.dataset.delRule); setFlash('Shipping rule deleted.'); render(); }
  });

  document.addEventListener('change', function (e) {
    if (e.target.id === 'ordFilter') { orderStatusFilter = e.target.value; render(); return; }
    if (e.target.matches('[data-order-status]')) {
      try {
        Orders.updateOrderStatus(e.target.dataset.orderStatus, e.target.value);
        setFlash(`Order updated to ${e.target.value}.`);
      } catch (err) {
        setFlash(err.message, 'err');
      }
      render();
    }
  });

  document.addEventListener('submit', async function (e) {
    e.preventDefault();
    try {
      if (e.target.id === 'adminLoginForm') {
        const user = await Auth.login(document.getElementById('admEmail').value, document.getElementById('admPass').value);
        if (user.role !== 'admin') throw new Error('This account does not have admin privileges.');
        setFlash('Signed in to studio admin.');
        render();
      } else if (e.target.id === 'webhookSimForm') {
        const shp = Courier.handleTrackingWebhook({
          awbNumber: document.getElementById('whAwb').value,
          status: document.getElementById('whStatus').value,
          location: document.getElementById('whLocation').value
        });
        setFlash(`Webhook processed: ${shp.awbNumber} → ${shp.status}`);
        render();
      } else if (e.target.id === 'productCrudForm') {
        Catalog.saveProduct({
          id: document.getElementById('prodId').value || undefined,
          name: document.getElementById('pName').value,
          cost: document.getElementById('pPrice').value,
          print: document.getElementById('pPrint').value,
          cm: document.getElementById('pCm').value,
          hsnCode: document.getElementById('pHsn').value,
          gstRate: document.getElementById('pGst').value,
          category: document.getElementById('pCat').value,
          weightGrams: document.getElementById('pWeightG').value,
          description: document.getElementById('pDesc').value,
          fits: document.getElementById('pFits').value.split(',').map(function (s) { return s.trim(); }).filter(Boolean),
          palette: document.getElementById('pColors').value.split(',').map(function (s) { return s.trim(); }).filter(Boolean),
          relatedIds: document.getElementById('pRelated').value.split(',').map(function (s) { return s.trim(); }).filter(Boolean),
          fbtIds: document.getElementById('pFbt').value.split(',').map(function (s) { return s.trim(); }).filter(Boolean),
          imageUrl: document.getElementById('pImg').value,
          active: document.getElementById('pActive').checked
        });
        editingProductId = null;
        setFlash('Product saved and variant SKUs synchronized.');
        render();
      } else if (e.target.id === 'couponCrudForm') {
        Coupons.saveCoupon({
          id: document.getElementById('cpnId').value || undefined,
          code: document.getElementById('cpnCode').value,
          type: document.getElementById('cpnType').value,
          value: document.getElementById('cpnVal').value,
          minOrderValue: document.getElementById('cpnMin').value,
          maxDiscount: document.getElementById('cpnMaxDisc').value,
          expiresAt: document.getElementById('cpnExp').value,
          usageLimit: document.getElementById('cpnLimit').value,
          perUserLimit: document.getElementById('cpnPerUser').value,
          active: document.getElementById('cpnActive').checked
        });
        editingCouponId = null;
        setFlash('Coupon saved.');
        render();
      } else if (e.target.id === 'adminRefundForm') {
        const ordId = document.getElementById('admRefOrder').value;
        const req = Orders.requestRefund(ordId, {
          type: document.getElementById('admRefType').value,
          amount: document.getElementById('admRefAmt').value,
          reason: document.getElementById('admRefReason').value
        });
        const out = Orders.resolveRefund(req.id, 'approved', document.getElementById('admRefRestock').checked);
        setFlash(`Refund processed. Credit Note ${out.creditNote.invoiceNumber} issued.`);
        render();
      } else if (e.target.id === 'sellerSettingsForm') {
        const stCode = document.getElementById('setSellerState').value;
        const stPair = Store.INDIAN_STATES.find(function (x) { return x[0] === stCode; });
        Store.transact(function (db) {
          db.settings.sellerName = document.getElementById('setSellerName').value.trim();
          db.settings.sellerGstin = document.getElementById('setSellerGstin').value.trim().toUpperCase();
          db.settings.sellerAddress = document.getElementById('setSellerAddr').value.trim();
          db.settings.sellerStateCode = stCode;
          db.settings.sellerState = stPair ? stPair[1] : db.settings.sellerState;
          db.settings.freeShippingThreshold = Math.max(0, Number(document.getElementById('setFreeThresh').value || 0));
          db.settings.courierProvider = document.getElementById('setCourier').value;
        });
        setFlash('Studio GST & shipping settings updated.');
        render();
      } else if (e.target.id === 'pincodeForm') {
        Shipping.savePincode({
          pincode: document.getElementById('pinCodeVal').value,
          city: document.getElementById('pinCity').value,
          stateCode: document.getElementById('pinStateCode').value,
          zone: document.getElementById('pinZone').value,
          standardDays: document.getElementById('pinStdDays').value,
          expressDays: document.getElementById('pinExpDays').value,
          serviceable: document.getElementById('pinServ').checked,
          codAvailable: document.getElementById('pinCod').checked
        });
        setFlash('Pincode rule saved.');
        render();
      } else if (e.target.id === 'shipRuleForm') {
        Shipping.saveShippingRule({
          method: document.getElementById('ruleMethod').value,
          name: document.getElementById('ruleMethod').value === 'express' ? 'Express Delivery' : 'Standard Delivery',
          zone: document.getElementById('ruleZone').value,
          baseRate: document.getElementById('ruleBase').value,
          per500gRate: document.getElementById('rulePer500').value
        });
        setFlash('Shipping rate rule added.');
        render();
      }
    } catch (err) {
      setFlash(err.message, 'err');
      render();
    }
  });

  document.addEventListener('DOMContentLoaded', render);
})();
