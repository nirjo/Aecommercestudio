(function (global) {
  'use strict';

  const Store = global.AIELStore;

  function computeTaxSplit(params) {
    const items = params.items || [];
    const totalDiscount = Store.round2(Number(params.discountAmount || 0));
    const shippingAmount = Store.round2(Number(params.shippingAmount || 0));
    const sellerStateCode = String(params.sellerStateCode || '34').padStart(2, '0');
    const buyerStateCode = String(params.buyerStateCode || sellerStateCode).padStart(2, '0');
    const intraState = sellerStateCode === buyerStateCode;

    const grossSubtotal = items.reduce(function (s, i) { return s + Number(i.unitPrice) * Number(i.qty); }, 0);
    let remainingDiscount = totalDiscount;

    let taxableTotal = 0;
    let cgstTotal = 0;
    let sgstTotal = 0;
    let igstTotal = 0;

    const computedItems = items.map(function (item, idx) {
      const lineGross = Store.round2(Number(item.unitPrice) * Number(item.qty));
      let lineDiscount = 0;
      if (grossSubtotal > 0 && totalDiscount > 0) {
        if (idx === items.length - 1) {
          lineDiscount = Store.round2(remainingDiscount);
        } else {
          lineDiscount = Store.round2((lineGross / grossSubtotal) * totalDiscount);
          remainingDiscount = Store.round2(remainingDiscount - lineDiscount);
        }
      }
      const taxableValue = Math.max(0, Store.round2(lineGross - lineDiscount));
      const gstRate = Number(item.gstRate != null ? item.gstRate : 5);
      let cgst = 0;
      let sgst = 0;
      let igst = 0;

      if (intraState) {
        cgst = Store.round2(taxableValue * (gstRate / 200));
        sgst = Store.round2(taxableValue * (gstRate / 200));
      } else {
        igst = Store.round2(taxableValue * (gstRate / 100));
      }

      const lineTotal = Store.round2(taxableValue + cgst + sgst + igst);
      taxableTotal = Store.round2(taxableTotal + taxableValue);
      cgstTotal = Store.round2(cgstTotal + cgst);
      sgstTotal = Store.round2(sgstTotal + sgst);
      igstTotal = Store.round2(igstTotal + igst);

      return Object.assign({}, item, {
        lineDiscount: lineDiscount,
        taxableValue: taxableValue,
        gstRate: gstRate,
        cgstAmount: cgst,
        sgstAmount: sgst,
        igstAmount: igst,
        lineTotal: lineTotal
      });
    });

    const grandTotal = Store.round2(taxableTotal + cgstTotal + sgstTotal + igstTotal + shippingAmount);

    return {
      intraState: intraState,
      sellerStateCode: sellerStateCode,
      buyerStateCode: buyerStateCode,
      grossSubtotal: Store.round2(grossSubtotal),
      discountAmount: totalDiscount,
      shippingAmount: shippingAmount,
      taxableTotal: taxableTotal,
      cgstTotal: cgstTotal,
      sgstTotal: sgstTotal,
      igstTotal: igstTotal,
      totalTax: Store.round2(cgstTotal + sgstTotal + igstTotal),
      grandTotal: grandTotal,
      items: computedItems
    };
  }

  function createTaxInvoiceInTx(db, order) {
    const now = order.createdAt || new Date().toISOString();
    const seq = Store.nextInvoiceNumber(db, 'tax_invoice', now);
    const s = db.settings;
    const addr = order.shippingAddress || {};
    const buyerAddress = [addr.line1, addr.line2, addr.city, addr.state, addr.pincode].filter(Boolean).join(', ');

    const invoice = {
      id: Store.uid('inv'),
      orderId: order.id,
      invoiceNumber: seq.number,
      financialYear: seq.financialYear,
      docType: 'tax_invoice',
      parentInvoiceId: null,
      sellerSnapshot: {
        name: s.sellerName,
        gstin: s.sellerGstin,
        address: s.sellerAddress,
        state: s.sellerState,
        stateCode: s.sellerStateCode
      },
      buyerSnapshot: {
        name: addr.recipientName || 'Customer',
        phone: addr.phone || '',
        address: buyerAddress || 'Pickup in Puducherry',
        state: addr.state || s.sellerState,
        stateCode: addr.stateCode || s.sellerStateCode,
        gstin: order.buyerGstin || ''
      },
      itemsSnapshot: order.items.map(function (i) {
        return {
          description: `${i.productName} (${i.fit} · ${i.color} · Size ${i.size} · ${i.position})`,
          hsnCode: i.hsnCode,
          qty: i.qty,
          unitPrice: i.unitPrice,
          discount: i.lineDiscount || 0,
          taxableValue: i.taxableValue,
          gstRate: i.gstRate,
          cgst: i.cgstAmount,
          sgst: i.sgstAmount,
          igst: i.igstAmount,
          total: i.lineTotal
        };
      }),
      shippingCharge: order.shippingAmount,
      taxableTotal: order.taxableAmount,
      cgstTotal: order.cgstAmount,
      sgstTotal: order.sgstAmount,
      igstTotal: order.igstAmount,
      grandTotal: order.totalAmount,
      issuedAt: now
    };

    db.invoices.push(invoice);
    return invoice;
  }

  function createCreditNoteInTx(db, order, refund) {
    const parent = db.invoices.find(function (inv) {
      return inv.orderId === order.id && inv.docType === 'tax_invoice';
    });
    const now = new Date().toISOString();
    const seq = Store.nextInvoiceNumber(db, 'credit_note', now);

    const ratio = order.totalAmount > 0 ? Math.min(1, Number(refund.amount) / Number(order.totalAmount)) : 1;
    const taxableTotal = Store.round2(order.taxableAmount * ratio);
    const cgstTotal = Store.round2(order.cgstAmount * ratio);
    const sgstTotal = Store.round2(order.sgstAmount * ratio);
    const igstTotal = Store.round2(order.igstAmount * ratio);

    const note = {
      id: Store.uid('cn'),
      orderId: order.id,
      invoiceNumber: seq.number,
      financialYear: seq.financialYear,
      docType: 'credit_note',
      parentInvoiceId: parent ? parent.id : null,
      parentInvoiceNumber: parent ? parent.invoiceNumber : '',
      sellerSnapshot: parent ? parent.sellerSnapshot : {
        name: db.settings.sellerName,
        gstin: db.settings.sellerGstin,
        address: db.settings.sellerAddress,
        state: db.settings.sellerState,
        stateCode: db.settings.sellerStateCode
      },
      buyerSnapshot: parent ? parent.buyerSnapshot : {
        name: (order.shippingAddress && order.shippingAddress.recipientName) || 'Customer',
        phone: (order.shippingAddress && order.shippingAddress.phone) || '',
        address: '',
        state: (order.shippingAddress && order.shippingAddress.state) || db.settings.sellerState,
        stateCode: (order.shippingAddress && order.shippingAddress.stateCode) || db.settings.sellerStateCode,
        gstin: order.buyerGstin || ''
      },
      itemsSnapshot: [
        {
          description: `Refund (${refund.type}) against ${parent ? parent.invoiceNumber : order.orderNumber} — ${refund.reason}`,
          hsnCode: '6109',
          qty: 1,
          unitPrice: taxableTotal,
          discount: 0,
          taxableValue: taxableTotal,
          gstRate: order.items[0] ? order.items[0].gstRate : 5,
          cgst: cgstTotal,
          sgst: sgstTotal,
          igst: igstTotal,
          total: Store.round2(Number(refund.amount))
        }
      ],
      shippingCharge: 0,
      taxableTotal: taxableTotal,
      cgstTotal: cgstTotal,
      sgstTotal: sgstTotal,
      igstTotal: igstTotal,
      grandTotal: Store.round2(Number(refund.amount)),
      issuedAt: now
    };

    db.invoices.push(note);
    return note;
  }

  global.AIELGst = {
    computeTaxSplit,
    createTaxInvoiceInTx,
    createCreditNoteInTx
  };
})(window);
