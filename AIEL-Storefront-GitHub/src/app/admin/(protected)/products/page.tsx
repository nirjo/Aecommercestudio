'use client';

import React, { useEffect, useState } from 'react';
import { Plus, Copy, Download, Upload, Archive, CheckCircle2, EyeOff } from 'lucide-react';
import * as XLSX from 'xlsx';

const CATEGORIES = [
  'Regular round-neck T-shirts',
  'Oversized T-shirts',
  'Acid-wash T-shirts',
  'Polo T-shirts',
  'Sports jerseys',
  'Corporate uniforms',
  "Kids' T-shirts",
  'DTF heat transfers',
  'Custom mugs',
  'Tote bags',
  'Personalized gifts',
];

interface ProductRow {
  id: string;
  sku: string;
  name: string;
  category: string;
  description: string;
  fabric_type: string;
  gsm: number;
  fit: string;
  fits: string[];
  colors: string[];
  sizes: string[];
  purchase_cost: number;
  selling_price: number;
  discount_price: number | null;
  gst_rate: number;
  hsn_code: string;
  seo_title: string;
  seo_description: string;
  status: string;
  product_variants?: { available_stock: number }[];
}

export default function AdminProductsPage() {
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [catFilter, setCatFilter] = useState('');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Partial<ProductRow> | null>(null);
  const [msg, setMsg] = useState('');

  async function load() {
    const qs = new URLSearchParams();
    if (catFilter) qs.set('category', catFilter);
    if (search) qs.set('q', search);
    const res = await fetch(`/api/admin/products?${qs.toString()}`);
    if (res.ok) {
      const d = await res.json();
      setProducts(d.products || []);
    }
  }

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('q');
    if (q) setSearch(q);
    load();
  }, [catFilter]);

  async function saveProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const res = await fetch('/api/admin/products', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(editing),
    });
    const d = await res.json();
    if (!res.ok) {
      setMsg(d.error || 'Failed to save product');
      return;
    }
    setMsg(`Saved ${d.product.name}`);
    setEditing(null);
    load();
  }

  async function setStatus(id: string, status: string) {
    await fetch('/api/admin/products', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    });
    load();
  }

  async function duplicate(id: string) {
    await fetch('/api/admin/products', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'duplicate', id }),
    });
    setMsg('Product duplicated as draft.');
    load();
  }

  function exportCsv() {
    const rows = products.map((p) => ({
      id: p.id,
      sku: p.sku,
      name: p.name,
      category: p.category,
      fabric_type: p.fabric_type,
      gsm: p.gsm,
      fit: p.fit,
      colors: (p.colors || []).join('|'),
      sizes: (p.sizes || []).join('|'),
      purchase_cost: p.purchase_cost,
      selling_price: p.selling_price,
      discount_price: p.discount_price ?? '',
      hsn_code: p.hsn_code,
      gst_rate: p.gst_rate,
      status: p.status,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Products');
    XLSX.writeFile(wb, 'aiel-products-export.csv', { bookType: 'csv' });
  }

  async function handleCsvImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf);
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
    const res = await fetch('/api/admin/products', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'bulk_import', rows }),
    });
    const d = await res.json();
    setMsg(`Imported ${d.imported || 0} products from CSV.`);
    load();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Product Management</h1>
          <p className="text-sm text-slate-500">11 garment &amp; print categories, variations, pricing, GST/HSN, SEO, and bulk CSV.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={exportCsv} className="px-3.5 py-2 rounded-xl border bg-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <label className="px-3.5 py-2 rounded-xl border bg-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> Import CSV
            <input type="file" accept=".csv,.xlsx" onChange={handleCsvImport} className="hidden" />
          </label>
          <button
            type="button"
            onClick={() =>
              setEditing({
                name: '',
                sku: `AIEL-${Date.now().toString().slice(-4)}`,
                category: CATEGORIES[0],
                description: '',
                fabric_type: '100% Combed Cotton',
                gsm: 180,
                fit: 'Regular',
                fits: ['Regular'],
                colors: ['Black', 'White', 'Ivory'],
                sizes: ['S', 'M', 'L', 'XL', 'XXL'],
                purchase_cost: 200,
                selling_price: 599,
                hsn_code: '6109',
                gst_rate: 5,
                status: 'published',
              })
            }
            className="px-4 py-2 rounded-xl bg-[#D6FF3C] text-[#101127] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add Product
          </button>
        </div>
      </div>

      {msg && <div className="p-3 rounded-xl bg-[#F2EFFF] text-[#101127] text-sm font-medium">{msg}</div>}

      <div className="flex flex-wrap gap-2">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && load()}
          placeholder="Search name or SKU..."
          className="px-3.5 py-2 rounded-xl border bg-white text-sm w-64"
        />
        <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="px-3.5 py-2 rounded-xl border bg-white text-sm">
          <option value="">All 11 Categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <button type="button" onClick={load} className="px-4 py-2 rounded-xl bg-[#101127] text-white text-xs font-semibold cursor-pointer">
          Filter
        </button>
      </div>

      {editing && (
        <form onSubmit={saveProduct} className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4 shadow-sm">
          <div className="flex justify-between items-center">
            <h2 className="font-bold text-base">{editing.id ? `Edit ${editing.name}` : 'Create Product'}</h2>
            <button type="button" onClick={() => setEditing(null)} className="text-xs underline text-slate-500">Cancel</button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
            <div><label className="block text-xs font-semibold mb-1">Product Name</label><input required value={editing.name || ''} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="w-full px-3 py-2 rounded-xl border" /></div>
            <div><label className="block text-xs font-semibold mb-1">SKU</label><input required value={editing.sku || ''} onChange={(e) => setEditing({ ...editing, sku: e.target.value })} className="w-full px-3 py-2 rounded-xl border" /></div>
            <div>
              <label className="block text-xs font-semibold mb-1">Category</label>
              <select value={editing.category || CATEGORIES[0]} onChange={(e) => setEditing({ ...editing, category: e.target.value })} className="w-full px-3 py-2 rounded-xl border">
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div><label className="block text-xs font-semibold mb-1">Fabric Type</label><input value={editing.fabric_type || ''} onChange={(e) => setEditing({ ...editing, fabric_type: e.target.value })} className="w-full px-3 py-2 rounded-xl border" /></div>
            <div><label className="block text-xs font-semibold mb-1">GSM</label><input type="number" value={editing.gsm ?? 180} onChange={(e) => setEditing({ ...editing, gsm: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border" /></div>
            <div><label className="block text-xs font-semibold mb-1">Fit</label><input value={editing.fit || ''} onChange={(e) => setEditing({ ...editing, fit: e.target.value, fits: [e.target.value] })} className="w-full px-3 py-2 rounded-xl border" /></div>
            <div><label className="block text-xs font-semibold mb-1">Purchase Cost (₹)</label><input type="number" value={editing.purchase_cost ?? 0} onChange={(e) => setEditing({ ...editing, purchase_cost: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border" /></div>
            <div><label className="block text-xs font-semibold mb-1">Selling Price (₹)</label><input type="number" required value={editing.selling_price ?? 0} onChange={(e) => setEditing({ ...editing, selling_price: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border" /></div>
            <div><label className="block text-xs font-semibold mb-1">Discount Price (₹)</label><input type="number" value={editing.discount_price ?? ''} onChange={(e) => setEditing({ ...editing, discount_price: e.target.value ? Number(e.target.value) : null })} className="w-full px-3 py-2 rounded-xl border" /></div>
            <div><label className="block text-xs font-semibold mb-1">HSN Code</label><input value={editing.hsn_code || '6109'} onChange={(e) => setEditing({ ...editing, hsn_code: e.target.value })} className="w-full px-3 py-2 rounded-xl border" /></div>
            <div><label className="block text-xs font-semibold mb-1">GST Rate (%)</label><input type="number" step="0.5" value={editing.gst_rate ?? 5} onChange={(e) => setEditing({ ...editing, gst_rate: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border" /></div>
            <div>
              <label className="block text-xs font-semibold mb-1">Status</label>
              <select value={editing.status || 'published'} onChange={(e) => setEditing({ ...editing, status: e.target.value })} className="w-full px-3 py-2 rounded-xl border">
                <option value="published">Published</option>
                <option value="unpublished">Unpublished</option>
                <option value="draft">Draft</option>
                <option value="archived">Archived</option>
              </select>
            </div>
            <div className="md:col-span-3"><label className="block text-xs font-semibold mb-1">Description</label><textarea rows={2} value={editing.description || ''} onChange={(e) => setEditing({ ...editing, description: e.target.value })} className="w-full px-3 py-2 rounded-xl border" /></div>
            <div><label className="block text-xs font-semibold mb-1">Colors (comma-sep)</label><input value={(editing.colors || []).join(', ')} onChange={(e) => setEditing({ ...editing, colors: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })} className="w-full px-3 py-2 rounded-xl border" /></div>
            <div><label className="block text-xs font-semibold mb-1">Sizes (comma-sep)</label><input value={(editing.sizes || []).join(', ')} onChange={(e) => setEditing({ ...editing, sizes: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })} className="w-full px-3 py-2 rounded-xl border" /></div>
            <div><label className="block text-xs font-semibold mb-1">SEO Title</label><input value={editing.seo_title || ''} onChange={(e) => setEditing({ ...editing, seo_title: e.target.value })} className="w-full px-3 py-2 rounded-xl border" /></div>
          </div>
          <button type="submit" className="px-5 py-2.5 rounded-xl bg-[#101127] text-white text-sm font-bold cursor-pointer">
            Save Product &amp; Sync Variants
          </button>
        </form>
      )}

      <div className="rounded-2xl bg-white border border-slate-200 overflow-x-auto shadow-xs">
        <table className="w-full text-sm text-left">
          <thead className="bg-[#F2EFFF] text-[#101127] text-xs uppercase">
            <tr>
              <th className="p-3.5">Product &amp; SKU</th>
              <th className="p-3.5">Category</th>
              <th className="p-3.5">Fabric / GSM</th>
              <th className="p-3.5">Cost / Price</th>
              <th className="p-3.5">GST / HSN</th>
              <th className="p-3.5">Stock</th>
              <th className="p-3.5">Status</th>
              <th className="p-3.5">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {products.map((p) => {
              const stockSum = (p.product_variants || []).reduce((s, v) => s + Number(v.available_stock || 0), 0);
              return (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="p-3.5"><div className="font-bold">{p.name}</div><div className="text-xs font-mono text-slate-500">{p.sku}</div></td>
                  <td className="p-3.5 text-xs">{p.category}</td>
                  <td className="p-3.5 text-xs">{p.fabric_type} · {p.gsm} GSM</td>
                  <td className="p-3.5 text-xs">Cost ₹{p.purchase_cost} → <strong>₹{p.selling_price}</strong></td>
                  <td className="p-3.5 text-xs">{p.gst_rate}% · {p.hsn_code}</td>
                  <td className="p-3.5 text-xs font-semibold">{stockSum} pcs</td>
                  <td className="p-3.5"><span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${p.status === 'published' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'}`}>{p.status}</span></td>
                  <td className="p-3.5">
                    <div className="flex items-center gap-1.5">
                      <button type="button" onClick={() => setEditing(p)} className="px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer">Edit</button>
                      <button type="button" onClick={() => duplicate(p.id)} title="Duplicate" className="p-1.5 rounded-lg border cursor-pointer"><Copy className="w-3.5 h-3.5" /></button>
                      {p.status === 'published' ? (
                        <button type="button" onClick={() => setStatus(p.id, 'unpublished')} title="Unpublish" className="p-1.5 rounded-lg border cursor-pointer"><EyeOff className="w-3.5 h-3.5" /></button>
                      ) : (
                        <button type="button" onClick={() => setStatus(p.id, 'published')} title="Publish" className="p-1.5 rounded-lg border text-emerald-700 cursor-pointer"><CheckCircle2 className="w-3.5 h-3.5" /></button>
                      )}
                      <button type="button" onClick={() => setStatus(p.id, 'archived')} title="Archive" className="p-1.5 rounded-lg border text-slate-500 cursor-pointer"><Archive className="w-3.5 h-3.5" /></button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
