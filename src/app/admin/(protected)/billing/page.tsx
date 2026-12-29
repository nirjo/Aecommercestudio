'use client';

import React, { useEffect, useState } from 'react';
import { jsPDF } from 'jspdf';
import { Download, MessageCircle, Plus } from 'lucide-react';

interface BillingDoc {
  id: string;
  doc_type: string;
  doc_number: string;
  financial_year: string;
  seller_snapshot: { name: string; gstin: string; address: string; state: string; state_code: string };
  buyer_snapshot: { name: string; phone: string; address: string; state: string; state_code: string; gstin: string };
  items_snapshot: { description: string; hsn_code: string; qty: number; unit_price: number; taxable_value: number; gst_rate: number; cgst: number; sgst: number; igst: number; total: number }[];
  taxable_total: number;
  cgst_total: number;
  sgst_total: number;
  igst_total: number;
  grand_total: number;
  issued_at: string;
}

export default function AdminBillingPage() {
  const [docs, setDocs] = useState<BillingDoc[]>([]);
  const [settings, setSettings] = useState<Record<string, unknown> | null>(null);
  const [form, setForm] = useState({
    doc_type: 'tax_invoice',
    buyer_name: '',
    buyer_phone: '',
    buyer_address: 'Puducherry',
    buyer_state: 'Puducherry',
    buyer_state_code: '34',
    buyer_gstin: '',
    description: 'Signature Custom Tee (A4 Print)',
    hsn_code: '6109',
    qty: 1,
    unit_price: 699,
    gst_rate: 5,
  });
  const [msg, setMsg] = useState('');

  async function load() {
    const res = await fetch('/api/admin/billing');
    if (res.ok) {
      const d = await res.json();
      setDocs(d.documents || []);
      setSettings(d.settings || null);
    }
  }

  useEffect(() => { load(); }, []);

  async function issueDocument(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/admin/billing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        doc_type: form.doc_type,
        buyer_name: form.buyer_name,
        buyer_phone: form.buyer_phone,
        buyer_address: form.buyer_address,
        buyer_state: form.buyer_state,
        buyer_state_code: form.buyer_state_code,
        buyer_gstin: form.buyer_gstin,
        items: [{ description: form.description, hsn_code: form.hsn_code, qty: form.qty, unit_price: form.unit_price, gst_rate: form.gst_rate }],
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setMsg(d.error || 'Error issuing document');
      return;
    }
    setMsg(`Issued ${d.document.doc_number}`);
    load();
  }

  function downloadPdf(doc: BillingDoc) {
    const pdf = new jsPDF();
    pdf.setFillColor(16, 17, 39);
    pdf.rect(14, 14, 182, 22, 'F');
    pdf.setTextColor(214, 255, 60);
    pdf.setFontSize(14);
    pdf.text(doc.doc_type.replace(/_/g, ' ').toUpperCase(), 20, 26);
    pdf.setTextColor(255, 255, 255);
    pdf.setFontSize(10);
    pdf.text(`${doc.doc_number} | FY ${doc.financial_year}`, 130, 26);

    pdf.setTextColor(16, 17, 39);
    pdf.setFontSize(10);
    pdf.text(`Seller: ${doc.seller_snapshot.name} (GSTIN: ${doc.seller_snapshot.gstin || 'Unregistered'})`, 14, 46);
    pdf.text(`State: ${doc.seller_snapshot.state} (${doc.seller_snapshot.state_code})`, 14, 52);
    pdf.text(`Buyer: ${doc.buyer_snapshot.name} (${doc.buyer_snapshot.phone})`, 14, 62);
    pdf.text(`Place of Supply: ${doc.buyer_snapshot.state} (${doc.buyer_snapshot.state_code})`, 14, 68);

    let y = 84;
    pdf.setFontSize(9);
    doc.items_snapshot.forEach((it) => {
      pdf.text(`${it.description} | HSN ${it.hsn_code} | Qty ${it.qty} | Taxable Rs.${it.taxable_value} | GST ${it.gst_rate}% | Total Rs.${it.total}`, 14, y);
      y += 8;
    });
    y += 8;
    pdf.setFontSize(11);
    pdf.text(`Taxable: Rs.${doc.taxable_total} | CGST: Rs.${doc.cgst_total} | SGST: Rs.${doc.sgst_total} | IGST: Rs.${doc.igst_total}`, 14, y);
    pdf.text(`Grand Total: Rs.${doc.grand_total}`, 14, y + 8);
    pdf.save(`${doc.doc_number.replace(/\//g, '-')}.pdf`);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Indian Billing &amp; GST Management</h1>
        <p className="text-sm text-slate-500">Sequential FY numbering for Tax Invoices, Quotations, Proforma, Purchase Bills, Credit Notes &amp; Receipts.</p>
      </div>

      {msg && <div className="p-3 rounded-xl bg-[#F2EFFF] text-sm font-medium">{msg}</div>}

      {settings && (
        <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
          <h2 className="font-bold text-sm">Seller GST &amp; Business Verification</h2>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
            <input value={String(settings.business_name || '')} onChange={(e) => setSettings({ ...settings, business_name: e.target.value })} placeholder="Business Name" className="px-3 py-2 rounded-lg border" />
            <input value={String(settings.seller_gstin || '')} onChange={(e) => setSettings({ ...settings, seller_gstin: e.target.value.toUpperCase() })} placeholder="15-char GSTIN" maxLength={15} className="px-3 py-2 rounded-lg border" />
            <input value={String(settings.seller_address || '')} onChange={(e) => setSettings({ ...settings, seller_address: e.target.value })} placeholder="Address" className="px-3 py-2 rounded-lg border" />
            <div className="flex gap-2">
              <input value={String(settings.seller_state_code || '34')} onChange={(e) => setSettings({ ...settings, seller_state_code: e.target.value })} placeholder="State Code (34)" className="w-20 px-2 py-2 rounded-lg border" />
              <button
                type="button"
                onClick={async () => {
                  await fetch('/api/admin/billing', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'save_gst_settings', settings }) });
                  setMsg('Seller GST details saved & verified.');
                }}
                className="flex-1 px-3 py-2 rounded-lg bg-[#101127] text-white font-semibold cursor-pointer"
              >
                Save &amp; Verify
              </button>
            </div>
          </div>
        </div>
      )}

      <form onSubmit={issueDocument} className="rounded-2xl bg-white border border-slate-200 p-5 grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
        <div>
          <label className="block font-semibold mb-1">Document Type</label>
          <select value={form.doc_type} onChange={(e) => setForm({ ...form, doc_type: e.target.value })} className="w-full px-3 py-2 rounded-xl border">
            <option value="tax_invoice">GST Tax Invoice</option>
            <option value="quotation">Non-tax Quotation</option>
            <option value="proforma">Proforma Invoice</option>
            <option value="purchase_bill">Purchase Bill</option>
            <option value="credit_note">Credit Note</option>
            <option value="payment_receipt">Payment Receipt</option>
          </select>
        </div>
        <div><label className="block font-semibold mb-1">Buyer Name</label><input required value={form.buyer_name} onChange={(e) => setForm({ ...form, buyer_name: e.target.value })} className="w-full px-3 py-2 rounded-xl border" /></div>
        <div><label className="block font-semibold mb-1">Buyer Phone</label><input value={form.buyer_phone} onChange={(e) => setForm({ ...form, buyer_phone: e.target.value })} className="w-full px-3 py-2 rounded-xl border" /></div>
        <div><label className="block font-semibold mb-1">Place of Supply State Code</label><input value={form.buyer_state_code} onChange={(e) => setForm({ ...form, buyer_state_code: e.target.value })} placeholder="34 = Puducherry, 33 = TN" className="w-full px-3 py-2 rounded-xl border" /></div>
        <div className="md:col-span-2"><label className="block font-semibold mb-1">Line Item Description</label><input required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-3 py-2 rounded-xl border" /></div>
        <div><label className="block font-semibold mb-1">Qty &amp; Unit Price (₹)</label><div className="flex gap-1"><input type="number" min={1} value={form.qty} onChange={(e) => setForm({ ...form, qty: Number(e.target.value) })} className="w-1/2 px-2 py-2 rounded-xl border" /><input type="number" value={form.unit_price} onChange={(e) => setForm({ ...form, unit_price: Number(e.target.value) })} className="w-1/2 px-2 py-2 rounded-xl border" /></div></div>
        <div className="flex items-end"><button type="submit" className="w-full py-2.5 rounded-xl bg-[#D6FF3C] text-[#101127] font-bold flex items-center justify-center gap-1 cursor-pointer"><Plus className="w-4 h-4" /> Issue Document</button></div>
      </form>

      <div className="rounded-2xl bg-white border border-slate-200 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-[#F2EFFF] text-xs uppercase"><tr><th className="p-3">Doc No</th><th className="p-3">Type</th><th className="p-3">Buyer</th><th className="p-3">Tax Split</th><th className="p-3">Total</th><th className="p-3">Actions</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {docs.map((d) => (
              <tr key={d.id}>
                <td className="p-3 font-bold text-xs">{d.doc_number}</td>
                <td className="p-3 text-xs capitalize">{d.doc_type.replace(/_/g, ' ')}</td>
                <td className="p-3 text-xs">{d.buyer_snapshot.name}</td>
                <td className="p-3 text-xs">{d.igst_total > 0 ? `IGST ₹${d.igst_total}` : `CGST ₹${d.cgst_total} + SGST ₹${d.sgst_total}`}</td>
                <td className="p-3 font-bold text-xs">₹{d.grand_total}</td>
                <td className="p-3 flex gap-1.5">
                  <button type="button" onClick={() => downloadPdf(d)} className="px-2.5 py-1 rounded-lg border text-xs font-semibold flex items-center gap-1 cursor-pointer"><Download className="w-3.5 h-3.5" /> PDF</button>
                  <a href={`https://wa.me/${(d.buyer_snapshot.phone || '919150234277').replace(/\D/g, '')}?text=${encodeURIComponent(`Hello ${d.buyer_snapshot.name}, your ${d.doc_type.replace(/_/g, ' ')} ${d.doc_number} for ₹${d.grand_total} from AIEL Design & Printing Studio is ready.`)}`} target="_blank" rel="noopener noreferrer" className="px-2.5 py-1 rounded-lg border text-xs font-semibold flex items-center gap-1"><MessageCircle className="w-3.5 h-3.5" /> Share</a>
                </td>
              </tr>
            ))}
            {docs.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-slate-400">No billing documents issued yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
