'use strict';
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { createLocalServer } = require('../server/local');
const db = require('../server/db');

async function run() {
  process.env.PGLITE_DATA_DIR = ':memory:';
  const testAdminPass = crypto.randomBytes(12).toString('hex');
  process.env.ADMIN_PASSWORD = testAdminPass;
  const server = createLocalServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;

  try {
    // 1. Storefront & new routes serve cleanly
    const homeRes = await fetch(`${base}/`);
    assert.equal(homeRes.status, 200);
    const homeHtml = await homeRes.text();
    assert.ok(homeHtml.includes('AIEL Design &amp; Printing Studio'));
    for (const route of ['/wishlist', '/account', '/orders', '/product?id=1', '/admin']) {
      const r = await fetch(`${base}${route}`);
      assert.equal(r.status, 200, `${route} should return 200`);
    }

    // 2. Auth signup + guest wishlist merge + profile & addresses
    const signupRes = await fetch(`${base}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Ananya', email: 'ananya@example.com', phone: '9876543210',
        password: 'password123', guestWishlist: [1, 2]
      })
    });
    assert.equal(signupRes.status, 201);
    const custCookie = signupRes.headers.get('set-cookie').split(';')[0];

    const wlRes = await (await fetch(`${base}/api/wishlist`, { headers: { Cookie: custCookie } })).json();
    assert.equal(wlRes.items.length, 2);

    const addrRes = await fetch(`${base}/api/account/addresses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: custCookie },
      body: JSON.stringify({
        label: 'Home', recipient_name: 'Ananya', phone: '9876543210',
        line1: '24 Rue Romain Rolland', city: 'Puducherry', state: 'Puducherry', pincode: '605001', is_default: true
      })
    });
    assert.equal(addrRes.status, 201);
    const { address } = await addrRes.json();

    // 3. Product upsells + Pincode & shipping check
    const prodDetail = await (await fetch(`${base}/api/products/1`)).json();
    assert.ok(prodDetail.related.length >= 1);
    assert.ok(prodDetail.frequentlyBought.length >= 1);

    const pinLocal = await (await fetch(`${base}/api/shipping/pincode?pincode=605001`)).json();
    assert.equal(pinLocal.serviceable, true);
    assert.equal(pinLocal.codAvailable, true);
    const pinNoCod = await (await fetch(`${base}/api/shipping/pincode?pincode=700001`)).json();
    assert.equal(pinNoCod.codAvailable, false);
    const pinBlocked = await (await fetch(`${base}/api/shipping/pincode?pincode=799999`)).json();
    assert.equal(pinBlocked.serviceable, false);

    // 4. Coupons validation
    const badCoupon = await fetch(`${base}/api/coupons/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: custCookie },
      body: JSON.stringify({ code: 'FLAT100', subtotal: 499 })
    });
    assert.equal(badCoupon.status, 400);
    const goodCoupon = await (await fetch(`${base}/api/coupons/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: custCookie },
      body: JSON.stringify({ code: 'PONDY10', subtotal: 1000 })
    })).json();
    assert.equal(goodCoupon.discountInr, 100);

    // 5. Intra-state order (CGST+SGST) + Inter-state order (IGST) + Sequential FY invoices + Oversell guard
    const orderIntra = await (await fetch(`${base}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: custCookie },
      body: JSON.stringify({
        deliveryMode: 'Delivery', shippingMethod: 'standard', paymentMethod: 'cod',
        addressId: address.id, couponCode: 'PONDY10',
        items: [{ tier: 1, color: 'Ivory', size: 'M', fit: 'Regular', qty: 2, text: 'PONDY' }]
      })
    })).json();
    assert.match(orderIntra.invoice.invoice_number, /^INV\/\d{4}-\d{2}\/000001$/);
    assert.ok(Number(orderIntra.order.cgst_inr) > 0 && Number(orderIntra.order.sgst_inr) > 0);
    assert.equal(Number(orderIntra.order.igst_inr), 0);

    const orderInter = await (await fetch(`${base}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: custCookie },
      body: JSON.stringify({
        deliveryMode: 'Delivery', shippingMethod: 'standard', paymentMethod: 'cod',
        address: { line1: '5 MG Road', city: 'Chennai', state: 'Tamil Nadu', pincode: '600001' },
        items: [{ tier: 0, color: 'Royal blue', size: 'L', fit: 'Regular', qty: 1 }]
      })
    })).json();
    assert.match(orderInter.invoice.invoice_number, /^INV\/\d{4}-\d{2}\/000002$/);
    assert.equal(Number(orderInter.order.cgst_inr), 0);
    assert.ok(Number(orderInter.order.igst_inr) > 0);

    // Oversell blocked
    const oversell = await fetch(`${base}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: custCookie },
      body: JSON.stringify({
        deliveryMode: 'Pickup in Puducherry',
        items: [{ tier: 0, color: 'Royal blue', size: 'L', fit: 'Regular', qty: 99 }]
      })
    });
    assert.equal(oversell.status, 409);

    // Invoice PDF
    const invPdf = await fetch(`${base}/api/orders/${orderIntra.order.id}/invoice.pdf`, { headers: { Cookie: custCookie } });
    assert.equal(invPdf.status, 200);
    assert.equal(Buffer.from(await invPdf.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');

    // 6. Admin auth guard, shipment creation, courier webhook, review delivery gate, refund + credit note, reports & exports
    assert.equal((await fetch(`${base}/api/admin/orders`, { headers: { Cookie: custCookie } })).status, 403);
    const adminLogin = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@aielstudio.in', password: testAdminPass })
    });
    assert.equal(adminLogin.status, 200);
    const adminCookie = adminLogin.headers.get('set-cookie').split(';')[0];

    const shipRes = await (await fetch(`${base}/api/admin/orders/${orderIntra.order.id}/shipment`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: adminCookie }, body: '{}'
    })).json();
    assert.ok(shipRes.shipment.awb_number);

    // Review blocked before delivery
    const revBefore = await fetch(`${base}/api/reviews`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: custCookie },
      body: JSON.stringify({ productId: 2, rating: 5, title: 'Awesome', comment: 'Love it' })
    });
    assert.equal(revBefore.status, 403);

    // Webhook marks delivered -> review allowed
    const wh = await fetch(`${base}/api/webhooks/courier`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ awbNumber: shipRes.shipment.awb_number, status: 'delivered', location: 'Puducherry', message: 'Delivered' })
    });
    assert.equal(wh.status, 200);

    const revAfter = await fetch(`${base}/api/reviews`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: custCookie },
      body: JSON.stringify({ productId: 2, rating: 5, title: 'Awesome', comment: 'Great print!' })
    });
    assert.equal(revAfter.status, 201);

    // Refund + restock + Credit Note PDF
    const refReq = await (await fetch(`${base}/api/refunds`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: custCookie },
      body: JSON.stringify({ orderId: orderIntra.order.id, refundType: 'full', reason: 'Wrong size ordered' })
    })).json();
    const refDec = await (await fetch(`${base}/api/admin/refunds/${refReq.refund.id}/decision`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ action: 'approve', restockItems: true })
    })).json();
    assert.match(refDec.creditNote.invoice_number, /^CN\/\d{4}-\d{2}\/000001$/);
    assert.equal(refDec.refund.restocked, true);

    const cnPdf = await fetch(`${base}/api/refunds/${refReq.refund.id}/credit-note.pdf`, { headers: { Cookie: custCookie } });
    assert.equal(cnPdf.status, 200);
    assert.equal(Buffer.from(await cnPdf.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');

    // Customer data export & Admin reports/CSV exports
    const custExport = await (await fetch(`${base}/api/account/export?format=json`, { headers: { Cookie: custCookie } })).json();
    assert.equal(custExport.orders.length, 2);
    assert.equal(custExport.reviews.length, 1);
    assert.equal((await fetch(`${base}/api/account/export?format=csv`, { headers: { Cookie: custCookie } })).status, 200);
    assert.equal((await fetch(`${base}/api/admin/export/orders.csv`, { headers: { Cookie: adminCookie } })).status, 200);
    assert.equal((await fetch(`${base}/api/admin/export/customers.csv`, { headers: { Cookie: adminCookie } })).status, 200);
    const reports = await (await fetch(`${base}/api/admin/reports`, { headers: { Cookie: adminCookie } })).json();
    assert.equal(reports.taxSummary.total_orders, 2);

    console.log('ALL E2E CHECKS PASSED!');
  } finally {
    server.close();
    await db.closeDb();
  }
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
