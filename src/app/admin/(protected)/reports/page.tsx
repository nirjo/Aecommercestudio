'use client';

import React from 'react';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import { FileSpreadsheet, FileText, Download } from 'lucide-react';

const REPORT_TYPES = [
  ['daily_sales', 'Daily Sales Report'],
  ['monthly_sales', 'Monthly Sales Report'],
  ['annual_revenue', 'Annual Revenue Report'],
  ['product_performance', 'Product Performance Report'],
  ['customer_purchases', 'Customer Purchases Report'],
  ['inventory', 'Inventory Valuation & Stock Report'],
  ['gst_summary', 'GST Tax Summary (CGST/SGST/IGST)'],
  ['outstanding_payments', 'Outstanding Payments Report'],
  ['expenses', 'Operating Expenses Report'],
  ['profit_loss', 'Profit & Loss Statement'],
  ['material_consumption', 'Printing Material Consumption Report'],
];

export default function AdminReportsPage() {
  async function fetchRows(key: string) {
    const [ovRes, finRes, invRes, custRes] = await Promise.all([
      fetch('/api/admin/overview?range=year'),
      fetch('/api/admin/finance'),
      fetch('/api/admin/inventory'),
      fetch('/api/admin/customers'),
    ]);
    const ov = ovRes.ok ? await ovRes.json() : {};
    const fin = finRes.ok ? await finRes.json() : {};
    const inv = invRes.ok ? await invRes.json() : {};
    const cust = custRes.ok ? await custRes.json() : {};

    if (key === 'daily_sales') return ov.charts?.revenueProfitSeries || [];
    if (key === 'monthly_sales' || key === 'annual_revenue') return ov.charts?.monthlySales || [];
    if (key === 'product_performance') return ov.bestSellers?.products || [];
    if (key === 'customer_purchases') return (cust.customers || []).map((c: Record<string, unknown>) => ({ name: c.full_name, email: c.email, orders: c.orderCount, spent: c.totalSpent, outstanding: c.outstanding }));
    if (key === 'inventory') return (inv.variants || []).map((v: Record<string, unknown>) => ({ sku: v.sku, color: v.color, size: v.size, available: v.available_stock, consumed: v.stock_consumed, damaged: v.damaged_stock }));
    if (key === 'expenses') return fin.expenses || [];
    if (key === 'profit_loss') return [fin.summary || {}];
    if (key === 'material_consumption') return inv.consumables || [];
    return (fin.orders || []).map((o: Record<string, unknown>) => ({ order: o.order_number, taxable: o.taxable_amount, cgst: o.cgst_amount, sgst: o.sgst_amount, igst: o.igst_amount, total: o.total_amount, paid: o.paid_amount }));
  }

  async function exportReport(key: string, label: string, format: 'csv' | 'xlsx' | 'pdf') {
    const rows = await fetchRows(key);
    if (format === 'pdf') {
      const pdf = new jsPDF();
      pdf.setFontSize(14);
      pdf.text(`AIEL Studio — ${label}`, 14, 20);
      pdf.setFontSize(9);
      let y = 32;
      (rows.length ? rows : [{ message: 'No records available yet.' }]).slice(0, 35).forEach((r: Record<string, unknown>) => {
        pdf.text(JSON.stringify(r).slice(0, 105), 14, y);
        y += 7;
      });
      pdf.save(`aiel-${key}.pdf`);
      return;
    }
    const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{ status: 'No records yet' }]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Report');
    XLSX.writeFile(wb, `aiel-${key}.${format}`, { bookType: format === 'csv' ? 'csv' : 'xlsx' });
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Reports &amp; Exports</h1>
        <p className="text-sm text-slate-500">Export real production, GST, P&amp;L, inventory, and customer reports in PDF, Excel (.xlsx), or CSV.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {REPORT_TYPES.map(([key, label]) => (
          <div key={key} className="rounded-2xl bg-white border border-slate-200 p-5 flex flex-col justify-between gap-4 shadow-xs">
            <div className="font-bold text-sm text-[#101127]">{label}</div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => exportReport(key, label, 'pdf')} className="px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 cursor-pointer"><FileText className="w-3.5 h-3.5" /> PDF</button>
              <button type="button" onClick={() => exportReport(key, label, 'xlsx')} className="px-3 py-1.5 rounded-lg bg-[#D6FF3C] text-[#101127] text-xs font-bold flex items-center gap-1 cursor-pointer"><FileSpreadsheet className="w-3.5 h-3.5" /> Excel</button>
              <button type="button" onClick={() => exportReport(key, label, 'csv')} className="px-3 py-1.5 rounded-lg bg-[#101127] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"><Download className="w-3.5 h-3.5" /> CSV</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
