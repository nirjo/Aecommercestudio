'use strict';
const PDFDocument = require('pdfkit');
const { round2 } = require('./pricing');

function normalizeState(s) {
  return String(s || '').trim().toLowerCase().replace(/[^a-z]/g, '');
}

function getFinancialYear(date = new Date()) {
  const d = new Date(date);
  const year = d.getFullYear();
  const month = d.getMonth(); // 0=Jan, 3=Apr
  const startYear = month >= 3 ? year : year - 1;
  const endShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endShort}`;
}

async function getSellerConfig(executor) {
  const res = await executor.query(`SELECT value_json FROM app_settings WHERE key = 'seller'`);
  const s = res.rows[0]?.value_json || {};
  return {
    name: s.name || process.env.SELLER_NAME || 'AIEL Design & Printing Studio',
    gstin: s.gstin || process.env.SELLER_GSTIN || '34AABCA1234D1Z5',
    state: s.state || process.env.SELLER_STATE || 'Puducherry',
    address: s.address || process.env.SELLER_ADDRESS || 'Mission Street, White Town, Puducherry 605001, India'
  };
}

function computeGstSplit({ taxableValue, gstRate, sellerState, buyerState }) {
  const taxable = round2(taxableValue);
  const rate = Number(gstRate || 0);
  const totalTax = round2((taxable * rate) / 100);
  const sameState = normalizeState(sellerState) === normalizeState(buyerState);
  if (sameState) {
    const cgst = round2(totalTax / 2);
    const sgst = round2(totalTax - cgst);
    return { cgstInr: cgst, sgstInr: sgst, igstInr: 0, totalGstInr: round2(cgst + sgst), sameState: true };
  }
  return { cgstInr: 0, sgstInr: 0, igstInr: totalTax, totalGstInr: totalTax, sameState: false };
}

async function nextInvoiceNumber(tx, docType, date = new Date()) {
  const fy = getFinancialYear(date);
  const id = `${docType}:${fy}`;
  const res = await tx.query(
    `INSERT INTO invoice_counters (id, doc_type, financial_year, last_seq)
     VALUES ($1, $2, $3, 1)
     ON CONFLICT (doc_type, financial_year)
     DO UPDATE SET last_seq = invoice_counters.last_seq + 1
     RETURNING last_seq`,
    [id, docType, fy]
  );
  const seq = Number(res.rows[0].last_seq);
  return {
    financialYear: fy,
    seq,
    invoiceNumber: `${docType}/${fy}/${String(seq).padStart(6, '0')}`
  };
}

async function createInvoiceInTx(tx, { order, items, docType = 'INV', refund = null, sellerConfig = null }) {
  const seller = sellerConfig || await getSellerConfig(tx);
  const addr = order.shipping_address_json || {};
  const buyerState = order.delivery_mode === 'Pickup in Puducherry'
    ? seller.state
    : (addr.state || seller.state);
  const buyerAddress = order.delivery_mode === 'Pickup in Puducherry'
    ? 'Store Pickup — Puducherry'
    : [addr.line1, addr.line2, addr.city, addr.state, addr.pincode].filter(Boolean).join(', ');

  const { financialYear, invoiceNumber } = await nextInvoiceNumber(tx, docType, new Date());

  let taxableValue = Number(order.taxable_value_inr);
  let cgst = Number(order.cgst_inr);
  let sgst = Number(order.sgst_inr);
  let igst = Number(order.igst_inr);
  let totalGst = Number(order.total_gst_inr);
  let shipping = Number(order.shipping_inr);
  let total = Number(order.total_inr);
  let lineItems = items.map(it => ({
    name: `${it.product_name} (${it.size} · ${it.color} · ${it.fit})`,
    hsn_code: it.hsn_code,
    gst_rate: Number(it.gst_rate),
    qty: Number(it.qty),
    unit_price_inr: Number(it.unit_price_inr),
    discount_inr: Number(it.discount_inr || 0),
    taxable_value_inr: Number(it.taxable_value_inr),
    cgst_inr: Number(it.cgst_inr),
    sgst_inr: Number(it.sgst_inr),
    igst_inr: Number(it.igst_inr),
    line_total_inr: Number(it.line_total_inr)
  }));

  if (docType === 'CN' && refund) {
    const ratio = Number(order.total_inr) > 0 ? Math.min(1, Number(refund.amount_inr) / Number(order.total_inr)) : 1;
    taxableValue = round2(taxableValue * ratio);
    cgst = round2(cgst * ratio);
    sgst = round2(sgst * ratio);
    igst = round2(igst * ratio);
    totalGst = round2(cgst + sgst + igst);
    shipping = round2(shipping * ratio);
    total = round2(refund.amount_inr);
    lineItems = [{
      name: `Refund (${refund.refund_type}) for Order ${order.order_number}: ${refund.reason || 'Customer refund'}`,
      hsn_code: items[0]?.hsn_code || '6109',
      gst_rate: Number(items[0]?.gst_rate || 5),
      qty: 1,
      unit_price_inr: taxableValue,
      discount_inr: 0,
      taxable_value_inr: taxableValue,
      cgst_inr: cgst,
      sgst_inr: sgst,
      igst_inr: igst,
      line_total_inr: total
    }];
  }

  const ins = await tx.query(
    `INSERT INTO invoices
     (invoice_number, doc_type, financial_year, order_id, refund_id, seller_name, seller_gstin, seller_state, seller_address, buyer_name, buyer_state, buyer_address, taxable_value_inr, cgst_inr, sgst_inr, igst_inr, total_gst_inr, shipping_inr, total_inr, line_items_json)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20::jsonb)
     RETURNING *`,
    [
      invoiceNumber, docType, financialYear, order.id, refund ? refund.id : null,
      seller.name, seller.gstin, seller.state, seller.address,
      order.customer_name, buyerState, buyerAddress,
      taxableValue, cgst, sgst, igst, totalGst, shipping, total,
      JSON.stringify(lineItems)
    ]
  );
  return ins.rows[0];
}

function renderInvoicePdfBuffer(invoice, orderNumber = '') {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks = [];
    doc.on('data', c => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const isCn = invoice.doc_type === 'CN';
    doc.fontSize(18).font('Helvetica-Bold').text(isCn ? 'GST CREDIT NOTE' : 'TAX INVOICE', { align: 'left' });
    doc.fontSize(10).font('Helvetica').fillColor('#444')
      .text(`${isCn ? 'Credit Note No' : 'Invoice No'}: ${invoice.invoice_number}`)
      .text(`Financial Year: ${invoice.financial_year}`)
      .text(`Date: ${new Date(invoice.issued_at).toISOString().slice(0, 10)}`)
      .text(`Order Ref: ${orderNumber || invoice.order_id}`);
    doc.moveDown(0.8);

    const topY = doc.y;
    doc.fillColor('#000').font('Helvetica-Bold').fontSize(10).text('Seller Details', 40, topY);
    doc.font('Helvetica').fontSize(9)
      .text(invoice.seller_name, 40, topY + 14, { width: 240 })
      .text(`GSTIN: ${invoice.seller_gstin}`, { width: 240 })
      .text(`State: ${invoice.seller_state}`, { width: 240 })
      .text(invoice.seller_address, { width: 240 });

    doc.font('Helvetica-Bold').fontSize(10).text('Buyer / Place of Supply', 310, topY);
    doc.font('Helvetica').fontSize(9)
      .text(invoice.buyer_name, 310, topY + 14, { width: 245 })
      .text(`State: ${invoice.buyer_state}`, { width: 245 })
      .text(invoice.buyer_address || '-', { width: 245 });

    doc.y = Math.max(doc.y, topY + 75) + 12;
    doc.moveTo(40, doc.y).lineTo(555, doc.y).stroke();
    doc.moveDown(0.5);

    const cols = [40, 215, 260, 290, 345, 395, 445, 495];
    const headerY = doc.y;
    doc.font('Helvetica-Bold').fontSize(8.5);
    ['Item', 'HSN', 'Qty', 'Taxable', 'CGST', 'SGST', 'IGST', 'Total'].forEach((h, i) => {
      doc.text(h, cols[i], headerY, { width: i === 0 ? 170 : 50 });
    });
    doc.y = headerY + 14;
    doc.moveTo(40, doc.y).lineTo(555, doc.y).stroke();

    doc.font('Helvetica').fontSize(8.5);
    const lines = Array.isArray(invoice.line_items_json) ? invoice.line_items_json : [];
    for (const item of lines) {
      const y = doc.y + 5;
      doc.text(item.name, cols[0], y, { width: 170 });
      const nextY = doc.y;
      doc.text(String(item.hsn_code || '6109'), cols[1], y, { width: 42 });
      doc.text(String(item.qty), cols[2], y, { width: 28 });
      doc.text(Number(item.taxable_value_inr).toFixed(2), cols[3], y, { width: 48 });
      doc.text(Number(item.cgst_inr || 0).toFixed(2), cols[4], y, { width: 48 });
      doc.text(Number(item.sgst_inr || 0).toFixed(2), cols[5], y, { width: 48 });
      doc.text(Number(item.igst_inr || 0).toFixed(2), cols[6], y, { width: 48 });
      doc.text(Number(item.line_total_inr).toFixed(2), cols[7], y, { width: 60 });
      doc.y = Math.max(nextY, y + 14);
    }

    doc.moveDown(0.8);
    doc.moveTo(40, doc.y).lineTo(555, doc.y).stroke();
    doc.moveDown(0.6);

    doc.font('Helvetica').fontSize(9.5);
    const sumX = 350;
    doc.text(`Taxable Value: INR ${Number(invoice.taxable_value_inr).toFixed(2)}`, sumX);
    doc.text(`CGST: INR ${Number(invoice.cgst_inr).toFixed(2)}`, sumX);
    doc.text(`SGST: INR ${Number(invoice.sgst_inr).toFixed(2)}`, sumX);
    doc.text(`IGST: INR ${Number(invoice.igst_inr).toFixed(2)}`, sumX);
    doc.text(`Total GST: INR ${Number(invoice.total_gst_inr).toFixed(2)}`, sumX);
    doc.text(`Shipping: INR ${Number(invoice.shipping_inr || 0).toFixed(2)}`, sumX);
    doc.font('Helvetica-Bold').fontSize(11).text(`Grand Total: INR ${Number(invoice.total_inr).toFixed(2)}`, sumX);

    doc.moveDown(1.5);
    doc.font('Helvetica').fontSize(8.5).fillColor('#555')
      .text(`Supply Type: ${Number(invoice.igst_inr) > 0 ? 'Inter-State (IGST)' : 'Intra-State (CGST + SGST)'}`, 40)
      .text('This is a computer-generated GST document. No physical signature required.', 40);
    doc.end();
  });
}

module.exports = {
  normalizeState,
  getFinancialYear,
  getSellerConfig,
  computeGstSplit,
  nextInvoiceNumber,
  createInvoiceInTx,
  renderInvoicePdfBuffer
};
