'use client';

import React, { useEffect, useState } from 'react';
import { Boxes, Plus } from 'lucide-react';

interface VariantRow {
  id: string;
  sku: string;
  fit: string;
  color: string;
  size: string;
  gsm: number;
  opening_stock: number;
  available_stock: number;
  reserved_stock: number;
  stock_received: number;
  stock_consumed: number;
  damaged_stock: number;
  low_stock_threshold: number;
  unit_cost: number;
  products?: { name: string };
}

interface ConsumableRow {
  id: string;
  name: string;
  category: string;
  unit: string;
  stock_qty: number;
  reorder_level: number;
  unit_cost: number;
  supplier_name: string;
}

export default function AdminInventoryPage() {
  const [variants, setVariants] = useState<VariantRow[]>([]);
  const [consumables, setConsumables] = useState<ConsumableRow[]>([]);
  const [tab, setTab] = useState<'garments' | 'consumables' | 'movements'>('garments');
  const [movements, setMovements] = useState<{ id: string; variant_id: string; movement_type: string; delta: number; reason: string; created_at: string }[]>([]);
  const [newCons, setNewCons] = useState({ name: '', category: 'dtf_film', unit: 'roll', stock_qty: 10, reorder_level: 3, unit_cost: 2200, supplier_name: '' });
  const [msg, setMsg] = useState('');

  async function load() {
    const res = await fetch('/api/admin/inventory');
    if (res.ok) {
      const d = await res.json();
      setVariants(d.variants || []);
      setConsumables(d.consumables || []);
      setMovements(d.movements || []);
    }
  }

  useEffect(() => { load(); }, []);

  async function adjustVariant(variant_id: string, movement_type: string, delta: number) {
    await fetch('/api/admin/inventory', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'adjust_variant', variant_id, movement_type, delta, reason: `Manual ${movement_type}` }),
    });
    setMsg(`Adjusted ${variant_id} (${delta > 0 ? '+' : ''}${delta}).`);
    load();
  }

  async function saveConsumable(e: React.FormEvent) {
    e.preventDefault();
    await fetch('/api/admin/inventory', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'save_consumable', consumable: newCons }),
    });
    setNewCons({ name: '', category: 'dtf_film', unit: 'roll', stock_qty: 10, reorder_level: 3, unit_cost: 2200, supplier_name: '' });
    setMsg('Printing consumable saved.');
    load();
  }

  const totalValuation = variants.reduce((s, v) => s + Number(v.available_stock) * Number(v.unit_cost || 0), 0) +
    consumables.reduce((s, c) => s + Number(c.stock_qty) * Number(c.unit_cost || 0), 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Inventory &amp; Printing Consumables</h1>
          <p className="text-sm text-slate-500">Track garment SKUs, DTF film/inks/powder, suppliers, damage, and total valuation: <strong>₹{Math.round(totalValuation).toLocaleString('en-IN')}</strong></p>
        </div>
        <div className="flex gap-2">
          {(['garments', 'consumables', 'movements'] as const).map((t) => (
            <button key={t} type="button" onClick={() => setTab(t)} className={`px-3.5 py-2 rounded-xl border text-xs font-semibold capitalize cursor-pointer ${tab === t ? 'bg-[#101127] text-white' : 'bg-white'}`}>
              {t}
            </button>
          ))}
        </div>
      </div>

      {msg && <div className="p-3 rounded-xl bg-[#F2EFFF] text-sm font-medium">{msg}</div>}

      {tab === 'garments' && (
        <div className="rounded-2xl bg-white border border-slate-200 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F2EFFF] text-xs uppercase">
              <tr><th className="p-3">SKU</th><th className="p-3">Product / Variant</th><th className="p-3">Avail</th><th className="p-3">Rec / Cons / Dmg</th><th className="p-3">Value</th><th className="p-3">Quick Adjust</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {variants.map((v) => (
                <tr key={v.id}>
                  <td className="p-3 font-mono text-xs">{v.sku}</td>
                  <td className="p-3 text-xs"><strong>{v.products?.name}</strong> · {v.fit} · {v.color} · {v.size} ({v.gsm} GSM)</td>
                  <td className="p-3 font-bold"><span className={`px-2 py-0.5 rounded-full text-xs ${v.available_stock <= 0 ? 'bg-red-100 text-red-800' : v.available_stock <= v.low_stock_threshold ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>{v.available_stock}</span></td>
                  <td className="p-3 text-xs text-slate-500">{v.stock_received} / {v.stock_consumed} / {v.damaged_stock}</td>
                  <td className="p-3 text-xs">₹{(v.available_stock * v.unit_cost).toLocaleString('en-IN')}</td>
                  <td className="p-3 flex gap-1.5">
                    <button type="button" onClick={() => adjustVariant(v.id, 'purchase', 5)} className="px-2 py-1 rounded border text-xs cursor-pointer">+5 Rec</button>
                    <button type="button" onClick={() => adjustVariant(v.id, 'damage', -1)} className="px-2 py-1 rounded border text-xs text-red-700 cursor-pointer">-1 Dmg</button>
                  </td>
                </tr>
              ))}
              {variants.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-slate-400">Create or save products to generate SKU variants.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'consumables' && (
        <div className="space-y-4">
          <form onSubmit={saveConsumable} className="rounded-2xl bg-white border p-4 grid grid-cols-2 md:grid-cols-6 gap-2.5 text-xs items-end">
            <div><label className="block font-semibold mb-1">Material Name</label><input required value={newCons.name} onChange={(e) => setNewCons({ ...newCons, name: e.target.value })} placeholder="DTF 60cm Film Roll" className="w-full px-2.5 py-2 rounded-lg border" /></div>
            <div><label className="block font-semibold mb-1">Category</label><select value={newCons.category} onChange={(e) => setNewCons({ ...newCons, category: e.target.value })} className="w-full px-2.5 py-2 rounded-lg border"><option value="dtf_film">DTF Film</option><option value="dtf_ink">DTF Ink</option><option value="white_ink">White Ink</option><option value="adhesive_powder">Adhesive Powder</option><option value="sublimation_paper">Sublimation Paper</option><option value="vinyl_roll">Vinyl Roll</option><option value="packaging">Packaging</option></select></div>
            <div><label className="block font-semibold mb-1">Qty &amp; Unit</label><div className="flex gap-1"><input type="number" value={newCons.stock_qty} onChange={(e) => setNewCons({ ...newCons, stock_qty: Number(e.target.value) })} className="w-1/2 px-2 py-2 rounded-lg border" /><input value={newCons.unit} onChange={(e) => setNewCons({ ...newCons, unit: e.target.value })} className="w-1/2 px-2 py-2 rounded-lg border" /></div></div>
            <div><label className="block font-semibold mb-1">Unit Cost (₹)</label><input type="number" value={newCons.unit_cost} onChange={(e) => setNewCons({ ...newCons, unit_cost: Number(e.target.value) })} className="w-full px-2.5 py-2 rounded-lg border" /></div>
            <div><label className="block font-semibold mb-1">Supplier</label><input value={newCons.supplier_name} onChange={(e) => setNewCons({ ...newCons, supplier_name: e.target.value })} className="w-full px-2.5 py-2 rounded-lg border" /></div>
            <button type="submit" className="py-2 rounded-lg bg-[#D6FF3C] text-[#101127] font-bold flex items-center justify-center gap-1 cursor-pointer"><Plus className="w-3.5 h-3.5" /> Add</button>
          </form>
          <div className="rounded-2xl bg-white border overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F2EFFF] text-xs uppercase"><tr><th className="p-3">Material</th><th className="p-3">Category</th><th className="p-3">Stock</th><th className="p-3">Unit Cost</th><th className="p-3">Supplier</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {consumables.map((c) => (
                  <tr key={c.id}><td className="p-3 font-semibold">{c.name}</td><td className="p-3 text-xs">{c.category}</td><td className="p-3 text-xs font-bold">{c.stock_qty} {c.unit}</td><td className="p-3 text-xs">₹{c.unit_cost}</td><td className="p-3 text-xs">{c.supplier_name || '-'}</td></tr>
                ))}
                {consumables.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-slate-400">No printing consumables added yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'movements' && (
        <div className="rounded-2xl bg-white border overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F2EFFF] text-xs uppercase"><tr><th className="p-3">Date</th><th className="p-3">SKU</th><th className="p-3">Type</th><th className="p-3">Delta</th><th className="p-3">Reason</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {movements.map((m) => (
                <tr key={m.id}><td className="p-3 text-xs">{new Date(m.created_at).toLocaleString('en-IN')}</td><td className="p-3 font-mono text-xs">{m.variant_id}</td><td className="p-3 text-xs">{m.movement_type}</td><td className="p-3 font-bold text-xs">{m.delta > 0 ? `+${m.delta}` : m.delta}</td><td className="p-3 text-xs">{m.reason}</td></tr>
              ))}
              {movements.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-slate-400">No stock adjustments recorded yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
