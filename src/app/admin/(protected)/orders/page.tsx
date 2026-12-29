'use client';

import React, { useEffect, useState } from 'react';
import { LayoutGrid, List, Plus, Printer } from 'lucide-react';

const STAGES = [
  ['new_order', '01. New Order'],
  ['artwork_received', '02. Artwork Received'],
  ['designing', '03. Designing'],
  ['mockup_sent', '04. Mockup Sent'],
  ['customer_approval_pending', '05. Customer Approval Pending'],
  ['design_approved', '06. Design Approved'],
  ['payment_confirmed', '07. Payment Confirmed'],
  ['dtf_printing', '08. DTF Printing'],
  ['heat_press', '09. Heat Press'],
  ['quality_inspection', '10. Quality Inspection'],
  ['packaging', '11. Packaging'],
  ['ready_for_pickup', '12. Ready for Pickup'],
  ['shipped', '13. Shipped'],
  ['delivered', '14. Delivered'],
  ['completed', '15. Completed'],
  ['cancelled', 'Cancelled'],
  ['returned', 'Returned'],
  ['refunded', 'Refunded'],
];

interface OrderRow {
  id: string;
  order_number: string;
  source: string;
  customer_name: string;
  customer_phone: string;
  production_stage: string;
  payment_status: string;
  payment_method: string;
  fulfillment_mode: string;
  tracking_number: string;
  awb_number: string;
  total_amount: number;
  internal_notes: string;
  created_at: string;
  order_items?: { product_name: string; fit: string; color: string; size: string; qty: number; print_size: string; placement: string; custom_text: string }[];
}

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [view, setView] = useState<'table' | 'kanban'>('table');
  const [stageFilter, setStageFilter] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [msg, setMsg] = useState('');
  const [manual, setManual] = useState({
    source: 'walk_in',
    customer_name: '',
    customer_phone: '',
    product_name: 'Signature',
    color: 'Black',
    size: 'M',
    qty: 1,
    unit_price: 699,
    print_size: 'A4',
    placement: 'Centre front',
    custom_text: '',
    payment_method: 'upi',
    payment_status: 'paid',
  });

  async function load() {
    const qs = new URLSearchParams();
    if (stageFilter) qs.set('stage', stageFilter);
    const res = await fetch(`/api/admin/orders?${qs.toString()}`);
    if (res.ok) {
      const d = await res.json();
      setOrders(d.orders || []);
    }
  }

  useEffect(() => { load(); }, [stageFilter]);

  async function updateStage(id: string, production_stage: string) {
    const res = await fetch('/api/admin/orders', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, production_stage }),
    });
    const d = await res.json();
    if (!res.ok) {
      setMsg(d.error || 'Could not update stage');
      return;
    }
    setMsg(`Updated order to ${production_stage.replace(/_/g, ' ')}.`);
    load();
  }

  async function createManualOrder(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/admin/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source: manual.source,
        customer_name: manual.customer_name,
        customer_phone: manual.customer_phone,
        payment_method: manual.payment_method,
        payment_status: manual.payment_status,
        items: [
          {
            product_name: manual.product_name,
            color: manual.color,
            size: manual.size,
            qty: manual.qty,
            unit_price: manual.unit_price,
            print_size: manual.print_size,
            placement: manual.placement,
            custom_text: manual.custom_text,
          },
        ],
      }),
    });
    if (res.ok) {
      setShowCreate(false);
      setMsg('Manual order created.');
      load();
    }
  }

  function printJobSheet(o: OrderRow) {
    const w = window.open('', '_blank', 'width=720,height=900');
    if (!w) return;
    const itemsHtml = (o.order_items || [])
      .map(
        (i) =>
          `<tr><td>${i.product_name}</td><td>${i.fit} / ${i.color} / ${i.size}</td><td>${i.print_size} · ${i.placement}</td><td>${i.qty}</td><td>${i.custom_text || '-'}</td></tr>`
      )
      .join('');
    w.document.write(`<!doctype html><html><head><title>Job Sheet ${o.order_number}</title><style>body{font-family:Arial,sans-serif;padding:24px}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{border:1px solid #ccc;padding:8px;text-align:left}</style></head><body><h2>AIEL Production Job Sheet — ${o.order_number}</h2><p><strong>Customer:</strong> ${o.customer_name} (${o.customer_phone}) · <strong>Source:</strong> ${o.source}</p><p><strong>Stage:</strong> ${o.production_stage} · <strong>Payment:</strong> ${o.payment_status} (${o.payment_method})</p><table><thead><tr><th>Package/Product</th><th>Variant</th><th>Print Spec</th><th>Qty</th><th>Text</th></tr></thead><tbody>${itemsHtml}</tbody></table><p style="margin-top:20px"><strong>Notes:</strong> ${o.internal_notes || 'None'}</p><script>window.print()</script></body></html>`);
    w.document.close();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Orders &amp; 15-Stage Production</h1>
          <p className="text-sm text-slate-500">Manage web, walk-in, Instagram, and WhatsApp orders from intake to completion.</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setView('table')} className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1 cursor-pointer ${view === 'table' ? 'bg-[#101127] text-white' : 'bg-white'}`}>
            <List className="w-3.5 h-3.5" /> Table
          </button>
          <button type="button" onClick={() => setView('kanban')} className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1 cursor-pointer ${view === 'kanban' ? 'bg-[#101127] text-white' : 'bg-white'}`}>
            <LayoutGrid className="w-3.5 h-3.5" /> Kanban
          </button>
          <button type="button" onClick={() => setShowCreate(!showCreate)} className="px-4 py-2 rounded-xl bg-[#D6FF3C] text-[#101127] text-xs font-bold flex items-center gap-1 cursor-pointer">
            <Plus className="w-4 h-4" /> Manual Order
          </button>
        </div>
      </div>

      {msg && <div className="p-3 rounded-xl bg-[#F2EFFF] text-[#101127] text-sm font-medium">{msg}</div>}

      {showCreate && (
        <form onSubmit={createManualOrder} className="rounded-2xl bg-white border border-slate-200 p-5 grid grid-cols-1 md:grid-cols-4 gap-3 text-sm">
          <div><label className="block text-xs font-semibold mb-1">Channel</label><select value={manual.source} onChange={(e) => setManual({ ...manual, source: e.target.value })} className="w-full px-3 py-2 rounded-xl border"><option value="walk_in">Walk-in</option><option value="whatsapp">WhatsApp</option><option value="instagram">Instagram</option></select></div>
          <div><label className="block text-xs font-semibold mb-1">Customer Name</label><input required value={manual.customer_name} onChange={(e) => setManual({ ...manual, customer_name: e.target.value })} className="w-full px-3 py-2 rounded-xl border" /></div>
          <div><label className="block text-xs font-semibold mb-1">Phone</label><input required value={manual.customer_phone} onChange={(e) => setManual({ ...manual, customer_phone: e.target.value })} className="w-full px-3 py-2 rounded-xl border" /></div>
          <div><label className="block text-xs font-semibold mb-1">Product / Package</label><input value={manual.product_name} onChange={(e) => setManual({ ...manual, product_name: e.target.value })} className="w-full px-3 py-2 rounded-xl border" /></div>
          <div><label className="block text-xs font-semibold mb-1">Color &amp; Size</label><div className="flex gap-1"><input value={manual.color} onChange={(e) => setManual({ ...manual, color: e.target.value })} className="w-1/2 px-2 py-2 rounded-xl border" /><input value={manual.size} onChange={(e) => setManual({ ...manual, size: e.target.value })} className="w-1/2 px-2 py-2 rounded-xl border" /></div></div>
          <div><label className="block text-xs font-semibold mb-1">Qty &amp; Unit Price (₹)</label><div className="flex gap-1"><input type="number" min={1} value={manual.qty} onChange={(e) => setManual({ ...manual, qty: Number(e.target.value) })} className="w-1/2 px-2 py-2 rounded-xl border" /><input type="number" value={manual.unit_price} onChange={(e) => setManual({ ...manual, unit_price: Number(e.target.value) })} className="w-1/2 px-2 py-2 rounded-xl border" /></div></div>
          <div><label className="block text-xs font-semibold mb-1">Print Size &amp; Placement</label><input value={`${manual.print_size} · ${manual.placement}`} onChange={(e) => setManual({ ...manual, placement: e.target.value })} className="w-full px-3 py-2 rounded-xl border" /></div>
          <div className="flex items-end"><button type="submit" className="w-full py-2 rounded-xl bg-[#101127] text-white text-xs font-bold cursor-pointer">Create Order</button></div>
        </form>
      )}

      {view === 'table' ? (
        <div className="space-y-3">
          <select value={stageFilter} onChange={(e) => setStageFilter(e.target.value)} className="px-3.5 py-2 rounded-xl border bg-white text-sm">
            <option value="">All Production Stages</option>
            {STAGES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <div className="rounded-2xl bg-white border border-slate-200 overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F2EFFF] text-xs uppercase">
                <tr>
                  <th className="p-3.5">Order</th>
                  <th className="p-3.5">Customer &amp; Source</th>
                  <th className="p-3.5">Items</th>
                  <th className="p-3.5">Total &amp; Payment</th>
                  <th className="p-3.5">Production Stage</th>
                  <th className="p-3.5">Job Sheet</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td className="p-3.5"><div className="font-bold">{o.order_number}</div><div className="text-xs text-slate-500">{new Date(o.created_at).toLocaleDateString('en-IN')}</div></td>
                    <td className="p-3.5 text-xs"><strong>{o.customer_name}</strong><br />{o.customer_phone} · {o.source}</td>
                    <td className="p-3.5 text-xs">{(o.order_items || []).map((i, idx) => <div key={idx}>{i.qty}× {i.product_name} ({i.color}/{i.size})</div>)}</td>
                    <td className="p-3.5 text-xs"><strong>₹{o.total_amount}</strong><br />{o.payment_status} ({o.payment_method})</td>
                    <td className="p-3.5">
                      <select value={o.production_stage} onChange={(e) => updateStage(o.id, e.target.value)} className="px-2.5 py-1.5 rounded-lg border text-xs bg-white">
                        {STAGES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                      </select>
                    </td>
                    <td className="p-3.5">
                      <button type="button" onClick={() => printJobSheet(o)} className="px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 cursor-pointer">
                        <Printer className="w-3.5 h-3.5" /> Job Sheet
                      </button>
                    </td>
                  </tr>
                ))}
                {orders.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-slate-400">No orders found.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="flex gap-3 overflow-x-auto pb-4">
          {STAGES.slice(0, 15).map(([stageKey, stageLabel]) => {
            const colOrders = orders.filter((o) => o.production_stage === stageKey);
            return (
              <div key={stageKey} className="w-64 shrink-0 rounded-2xl bg-white border border-slate-200 p-3 space-y-2.5">
                <div className="flex justify-between items-center text-xs font-bold border-b pb-2">
                  <span>{stageLabel}</span>
                  <span className="px-2 py-0.5 rounded-full bg-[#F2EFFF]">{colOrders.length}</span>
                </div>
                {colOrders.map((o) => (
                  <div key={o.id} className="p-2.5 rounded-xl bg-[#F6F6F9] border border-slate-200 space-y-1.5 text-xs">
                    <div className="font-bold">{o.order_number}</div>
                    <div className="text-slate-600">{o.customer_name} · ₹{o.total_amount}</div>
                    <select value={o.production_stage} onChange={(e) => updateStage(o.id, e.target.value)} className="w-full px-2 py-1 rounded border bg-white text-[11px]">
                      {STAGES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                    </select>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
