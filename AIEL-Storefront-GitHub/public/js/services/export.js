(function (global) {
  'use strict';

  const Store = global.AIELStore;
  const Auth = global.AIELAuth;

  function csvCell(val) {
    const str = String(val == null ? '' : val);
    if (/[",\n\r]/.test(str)) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  function toCSV(headers, rows) {
    const head = headers.map(csvCell).join(',');
    const body = rows.map(function (r) {
      return r.map(csvCell).join(',');
    }).join('\n');
    return head + (body ? '\n' + body : '');
  }

  function triggerDownload(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  function buildCustomerDataBundle() {
    const session = Auth.getSession();
    if (!session) throw new Error('Please sign in to export your data.');
    const db = Store.load();
    const addresses = db.addresses.filter(function (a) { return a.userId === session.id; });
    const orders = db.orders.filter(function (o) { return o.userId === session.id || o.guestEmail === session.email; });
    const wishlist = db.wishlists.filter(function (w) { return w.userId === session.id; });
    const reviews = db.reviews.filter(function (r) { return r.userId === session.id; });
    return {
      exportedAt: new Date().toISOString(),
      profile: session,
      addresses: addresses,
      orders: orders,
      wishlist: wishlist,
      reviews: reviews
    };
  }

  function downloadCustomerJSON() {
    const bundle = buildCustomerDataBundle();
    triggerDownload(
      `aiel-my-data-${bundle.profile.id}.json`,
      JSON.stringify(bundle, null, 2),
      'application/json'
    );
  }

  function downloadCustomerCSV() {
    const b = buildCustomerDataBundle();
    const rows = [];
    rows.push(['profile', b.profile.id, b.profile.name, b.profile.email, b.profile.phone, b.profile.gstin || '', JSON.stringify(b.profile.preferences)]);
    b.addresses.forEach(function (a) {
      rows.push(['address', a.id, a.label, a.recipientName, `${a.line1} ${a.city} ${a.state} ${a.pincode}`, a.phone, a.isDefault ? 'default' : '']);
    });
    b.orders.forEach(function (o) {
      rows.push(['order', o.orderNumber, o.status, o.createdAt, `Total ${o.totalAmount}`, o.couponCode || '', `${o.items.length} item(s)`]);
    });
    b.wishlist.forEach(function (w) {
      rows.push(['wishlist', w.id, w.productId, w.variantFit || '', w.variantColor || '', w.variantSize || '', w.createdAt]);
    });
    b.reviews.forEach(function (r) {
      rows.push(['review', r.id, r.productId, `${r.rating}/5`, r.title, r.body, r.status]);
    });
    const csv = toCSV(['Section', 'ID / Ref', 'Col A', 'Col B', 'Col C', 'Col D', 'Col E'], rows);
    triggerDownload(`aiel-my-data-${b.profile.id}.csv`, csv, 'text/csv;charset=utf-8');
  }

  function exportAdminOrdersCSV() {
    const db = Store.load();
    const headers = [
      'Order Number', 'Date', 'Status', 'Payment', 'Fulfillment', 'Shipping Method',
      'Customer', 'Email', 'State Code', 'PIN', 'Coupon', 'Subtotal', 'Discount',
      'Taxable', 'CGST', 'SGST', 'IGST', 'Shipping', 'Grand Total', 'Invoice No'
    ];
    const rows = db.orders.map(function (o) {
      const inv = db.invoices.find(function (i) { return i.orderId === o.id && i.docType === 'tax_invoice'; });
      return [
        o.orderNumber,
        o.createdAt,
        o.status,
        o.paymentMethod,
        o.fulfillmentMode,
        o.shippingMethod,
        (o.shippingAddress && o.shippingAddress.recipientName) || '',
        o.guestEmail || '',
        (o.shippingAddress && o.shippingAddress.stateCode) || '',
        (o.shippingAddress && o.shippingAddress.pincode) || '',
        o.couponCode || '',
        o.subtotal,
        o.discountAmount,
        o.taxableAmount,
        o.cgstAmount,
        o.sgstAmount,
        o.igstAmount,
        o.shippingAmount,
        o.totalAmount,
        inv ? inv.invoiceNumber : ''
      ];
    });
    triggerDownload('aiel-orders-export.csv', toCSV(headers, rows), 'text/csv;charset=utf-8');
  }

  function exportAdminCustomersCSV() {
    const db = Store.load();
    const headers = ['User ID', 'Name', 'Email', 'Phone', 'Role', 'GSTIN', 'Saved Addresses', 'Total Orders', 'Lifetime Spend (INR)', 'Joined At'];
    const rows = db.users.map(function (u) {
      const addrCount = db.addresses.filter(function (a) { return a.userId === u.id; }).length;
      const orders = db.orders.filter(function (o) { return o.userId === u.id && o.status !== 'cancelled'; });
      const spend = orders.reduce(function (s, o) { return s + Number(o.totalAmount || 0); }, 0);
      return [u.id, u.name, u.email, u.phone || '', u.role, u.gstin || '', addrCount, orders.length, Store.round2(spend), u.createdAt];
    });
    triggerDownload('aiel-customers-export.csv', toCSV(headers, rows), 'text/csv;charset=utf-8');
  }

  function exportAdminReportCSV(reportData) {
    const headers = ['Section', 'Metric / Label', 'Count / Qty', 'Taxable / Subtotal (INR)', 'Tax / Discount (INR)', 'Total (INR)'];
    const rows = [];
    reportData.dailySales.forEach(function (d) {
      rows.push(['Daily Sales', d.key, d.orders, d.taxable, d.tax, d.revenue]);
    });
    reportData.monthlySales.forEach(function (m) {
      rows.push(['Monthly Sales', m.key, m.orders, m.taxable, m.tax, m.revenue]);
    });
    reportData.topProducts.forEach(function (p) {
      rows.push(['Top Product', p.name, p.units, '', '', p.revenue]);
    });
    reportData.couponStats.forEach(function (c) {
      rows.push(['Coupon Usage', c.code, c.uses, '', c.discountTotal, '']);
    });
    rows.push(['Tax Summary', 'CGST Total', '', '', reportData.taxSummary.cgst, '']);
    rows.push(['Tax Summary', 'SGST Total', '', '', reportData.taxSummary.sgst, '']);
    rows.push(['Tax Summary', 'IGST Total', '', '', reportData.taxSummary.igst, '']);
    triggerDownload('aiel-studio-report.csv', toCSV(headers, rows), 'text/csv;charset=utf-8');
  }

  global.AIELExport = {
    toCSV,
    triggerDownload,
    buildCustomerDataBundle,
    downloadCustomerJSON,
    downloadCustomerCSV,
    exportAdminOrdersCSV,
    exportAdminCustomersCSV,
    exportAdminReportCSV
  };
})(window);
