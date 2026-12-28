(function (global) {
  'use strict';

  function asciiClean(str) {
    return String(str == null ? '' : str)
      .replace(/₹/g, 'Rs. ')
      .replace(/[–—]/g, '-')
      .replace(/·/g, '|')
      .replace(/×/g, 'x')
      .replace(/[“”]/g, '"')
      .replace(/[‘’]/g, "'")
      .replace(/[^\x20-\x7E]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function pdfEscape(str) {
    return asciiClean(str)
      .replace(/\\/g, '\\\\')
      .replace(/\(/g, '\\(')
      .replace(/\)/g, '\\)');
  }

  function fmtNum(n) {
    return Number(n || 0).toFixed(2);
  }

  function amountToWords(num) {
    const n = Math.round(Number(num || 0));
    if (n === 0) return 'Zero Rupees Only';
    const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
      'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    function twoDigits(v) {
      if (v < 20) return ones[v];
      return tens[Math.floor(v / 10)] + (v % 10 ? ' ' + ones[v % 10] : '');
    }
    function threeDigits(v) {
      const h = Math.floor(v / 100);
      const r = v % 100;
      return (h ? ones[h] + ' Hundred' + (r ? ' ' : '') : '') + (r ? twoDigits(r) : '');
    }
    let rem = n;
    const crore = Math.floor(rem / 10000000); rem %= 10000000;
    const lakh = Math.floor(rem / 100000); rem %= 100000;
    const thousand = Math.floor(rem / 1000); rem %= 1000;
    const parts = [];
    if (crore) parts.push(threeDigits(crore) + ' Crore');
    if (lakh) parts.push(twoDigits(lakh) + ' Lakh');
    if (thousand) parts.push(twoDigits(thousand) + ' Thousand');
    if (rem) parts.push(threeDigits(rem));
    return 'Rupees ' + parts.join(' ') + ' Only';
  }

  function wrapLine(text, maxChars) {
    const words = asciiClean(text).split(' ');
    const lines = [];
    let current = '';
    for (const w of words) {
      if (!current) {
        current = w;
      } else if ((current + ' ' + w).length <= maxChars) {
        current += ' ' + w;
      } else {
        lines.push(current);
        current = w;
      }
    }
    if (current) lines.push(current);
    return lines.length ? lines : [''];
  }

  function buildPdfBytes(invoice, order) {
    const cmds = [];
    const pageW = 595;
    const margin = 38;
    let y = 805;

    function rect(x, ry, w, h, rgbFill) {
      cmds.push(`q ${rgbFill} rg ${x} ${ry} ${w} ${h} re f Q`);
    }
    function strokeLine(x1, y1, x2, y2) {
      cmds.push(`q 0.82 0.82 0.87 RG 0.7 w ${x1} ${y1} m ${x2} ${y2} l S Q`);
    }
    function text(x, ty, str, size, bold, rgb) {
      const font = bold ? 'F2' : 'F1';
      const color = rgb || '0.06 0.07 0.15';
      cmds.push(`BT /${font} ${size} Tf ${color} rg 1 0 0 1 ${x} ${ty} Tm (${pdfEscape(str)}) Tj ET`);
    }

    const isCredit = invoice.docType === 'credit_note';
    const docHeading = isCredit ? 'GST CREDIT NOTE' : 'TAX INVOICE';

    // Top dark header band matching AIEL ink
    rect(margin, y - 52, pageW - margin * 2, 56, '0.063 0.067 0.153');
    text(margin + 14, y - 22, docHeading, 16, true, '0.839 1 0.235');
    text(margin + 14, y - 40, invoice.sellerSnapshot.name, 10, true, '1 1 1');
    text(pageW - margin - 195, y - 22, 'No: ' + invoice.invoiceNumber, 10.5, true, '1 1 1');
    text(pageW - margin - 195, y - 38, 'Date: ' + new Date(invoice.issuedAt).toLocaleDateString('en-IN') + ' | FY ' + invoice.financialYear, 8.5, false, '0.85 0.80 0.99');
    y -= 74;

    // Seller & Buyer columns
    text(margin, y, 'SELLER DETAILS', 8.5, true, '0.33 0.33 0.41');
    text(305, y, 'BUYER / PLACE OF SUPPLY', 8.5, true, '0.33 0.33 0.41');
    y -= 14;

    const sellerLines = [
      invoice.sellerSnapshot.name,
      'GSTIN: ' + invoice.sellerSnapshot.gstin,
      ...wrapLine(invoice.sellerSnapshot.address, 42),
      'State: ' + invoice.sellerSnapshot.state + ' (Code: ' + invoice.sellerSnapshot.stateCode + ')'
    ];
    const buyerLines = [
      invoice.buyerSnapshot.name + (invoice.buyerSnapshot.phone ? ' (' + invoice.buyerSnapshot.phone + ')' : ''),
      ...wrapLine(invoice.buyerSnapshot.address || 'Pickup in Puducherry', 42),
      'Place of Supply: ' + invoice.buyerSnapshot.state + ' (Code: ' + invoice.buyerSnapshot.stateCode + ')',
      invoice.buyerSnapshot.gstin ? 'Buyer GSTIN: ' + invoice.buyerSnapshot.gstin : 'Unregistered / B2C Supply'
    ];
    if (order) {
      buyerLines.push('Order Ref: ' + order.orderNumber + (invoice.parentInvoiceNumber ? ' | Orig Inv: ' + invoice.parentInvoiceNumber : ''));
    }

    const blockRows = Math.max(sellerLines.length, buyerLines.length);
    for (let i = 0; i < blockRows; i++) {
      if (sellerLines[i]) text(margin, y, sellerLines[i], 9, i === 0, null);
      if (buyerLines[i]) text(305, y, buyerLines[i], 9, i === 0, null);
      y -= 13;
    }

    y -= 8;
    strokeLine(margin, y, pageW - margin, y);
    y -= 18;

    const intraState = String(invoice.sellerSnapshot.stateCode) === String(invoice.buyerSnapshot.stateCode);

    // Table header
    rect(margin, y - 6, pageW - margin * 2, 20, '0.949 0.937 1');
    text(margin + 6, y, 'Item & Variant', 8, true);
    text(226, y, 'HSN', 8, true);
    text(262, y, 'Qty', 8, true);
    text(290, y, 'Taxable', 8, true);
    text(345, y, 'GST%', 8, true);
    text(382, y, intraState ? 'CGST+SGST' : 'IGST', 8, true);
    text(496, y, 'Total (Rs.)', 8, true);
    y -= 20;

    (invoice.itemsSnapshot || []).forEach(function (it) {
      const descLines = wrapLine(it.description, 35);
      const taxCol = intraState
        ? `${fmtNum(it.cgst)} + ${fmtNum(it.sgst)}`
        : fmtNum(it.igst);

      text(margin + 6, y, descLines[0], 8.5, true);
      text(226, y, it.hsnCode || '6109', 8.5, false);
      text(264, y, String(it.qty), 8.5, false);
      text(290, y, fmtNum(it.taxableValue), 8.5, false);
      text(345, y, fmtNum(it.gstRate) + '%', 8.5, false);
      text(382, y, taxCol, 8.5, false);
      text(496, y, fmtNum(it.total), 8.5, true);
      y -= 12;

      for (let d = 1; d < descLines.length; d++) {
        text(margin + 6, y, descLines[d], 8.2, false, '0.33 0.33 0.41');
        y -= 11;
      }
      strokeLine(margin, y + 3, pageW - margin, y + 3);
      y -= 10;
    });

    y -= 8;
    const sumX = 330;
    const valX = 485;
    function sumRow(label, value, bold) {
      text(sumX, y, label, 9.2, bold);
      text(valX, y, 'Rs. ' + fmtNum(value), 9.2, bold);
      y -= 14;
    }

    sumRow('Total Taxable Value:', invoice.taxableTotal, false);
    if (intraState) {
      sumRow('CGST:', invoice.cgstTotal, false);
      sumRow('SGST:', invoice.sgstTotal, false);
    } else {
      sumRow('IGST:', invoice.igstTotal, false);
    }
    if (Number(invoice.shippingCharge || 0) > 0) {
      sumRow('Shipping Charges:', invoice.shippingCharge, false);
    }
    rect(sumX - 6, y - 5, pageW - margin - sumX + 6, 20, '0.839 1 0.235');
    text(sumX, y, isCredit ? 'Credit Note Total:' : 'Grand Total:', 10, true);
    text(valX, y, 'Rs. ' + fmtNum(invoice.grandTotal), 10, true);
    y -= 28;

    text(margin, y, 'Amount in words: ' + amountToWords(invoice.grandTotal), 9, true);
    y -= 16;
    text(margin, y, 'Tax Basis: ' + (intraState ? 'Intra-State Supply (CGST + SGST)' : 'Inter-State Supply (IGST)'), 8.5, false, '0.33 0.33 0.41');
    y -= 26;
    text(margin, y, 'Computer-generated GST document. Subject to Puducherry jurisdiction.', 8, false, '0.33 0.33 0.41');

    const streamContent = cmds.join('\n');
    const objects = [
      '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
      '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
      '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n',
      '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
      '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
      `6 0 obj\n<< /Length ${streamContent.length} >>\nstream\n${streamContent}\nendstream\nendobj\n`
    ];

    let pdf = '%PDF-1.4\n';
    const offsets = [0];
    for (const obj of objects) {
      offsets.push(pdf.length);
      pdf += obj;
    }
    const xrefPos = pdf.length;
    pdf += `xref\n0 ${objects.length + 1}\n`;
    pdf += '0000000000 65535 f \n';
    for (let i = 1; i < offsets.length; i++) {
      pdf += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
    }
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;

    const bytes = new Uint8Array(pdf.length);
    for (let i = 0; i < pdf.length; i++) {
      bytes[i] = pdf.charCodeAt(i) & 0xff;
    }
    return bytes;
  }

  function downloadInvoicePdf(invoice, order) {
    const bytes = buildPdfBytes(invoice, order);
    const blob = new Blob([bytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = invoice.invoiceNumber.replace(/\//g, '-') + '.pdf';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  global.AIELPdf = {
    buildPdfBytes,
    downloadInvoicePdf,
    amountToWords
  };
})(window);
