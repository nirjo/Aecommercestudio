'use client';

import React, { useEffect, useState } from 'react';
import { Calculator } from 'lucide-react';

interface Pkg {
  id: string;
  name: string;
  starting_price: number;
  print_size: string;
  dimensions_cm: string;
  description: string;
  includes_chest_logo: boolean;
  sort_order: number;
  active: boolean;
}

const DTF_PRESETS: Record<string, { w: number; h: number }> = {
  A1: { w: 23.4, h: 33.1 },
  A2: { w: 16.5, h: 23.4 },
  A3: { w: 11.7, h: 16.5 },
  A4: { w: 8.3, h: 11.7 },
  A5: { w: 5.8, h: 8.3 },
  A6: { w: 4.1, h: 5.8 },
};

export default function AdminPricingPage() {
  const [packages, setPackages] = useState<Pkg[]>([]);
  const [pricing, setPricing] = useState<Record<string, unknown> | null>(null);
  const [dtfSize, setDtfSize] = useState('A4');
  const [customW, setCustomW] = useState(10);
  const [customH, setCustomH] = useState(12);
  const [qty, setQty] = useState(1);
  const [msg, setMsg] = useState('');

  async function load() {
    const res = await fetch('/api/admin/pricing');
    if (res.ok) {
      const d = await res.json();
      setPackages(d.packages || []);
      setPricing(d.pricing || null);
    }
  }

  useEffect(() => { load(); }, []);

  async function savePackage(pkg: Pkg) {
    const res = await fetch('/api/admin/pricing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'save_package', package: pkg }),
    });
    if (res.ok) {
      setMsg(`Saved ${pkg.name} package.`);
      load();
    }
  }

  async function savePricingConfig() {
    if (!pricing) return;
    const res = await fetch('/api/admin/pricing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'save_pricing', pricing }),
    });
    if (res.ok) setMsg('Saved global pricing & DTF cost parameters.');
  }

  const dtfParams = (pricing?.dtf_cost_params || {
    filmPerSqFt: 22,
    cmykInkPerSqFt: 18,
    whiteInkPerSqFt: 24,
    powderPerSqFt: 10,
    labourPerPrint: 25,
    wastagePercent: 10,
  }) as Record<string, number>;

  const dims = dtfSize === 'custom' ? { w: customW, h: customH } : DTF_PRESETS[dtfSize];
  const sqFt = (dims.w * dims.h) / 144;
  const materialCost = sqFt * (dtfParams.filmPerSqFt + dtfParams.cmykInkPerSqFt + dtfParams.whiteInkPerSqFt + dtfParams.powderPerSqFt);
  const unitCostBeforeWaste = materialCost + dtfParams.labourPerPrint;
  const unitCostTotal = unitCostBeforeWaste * (1 + (dtfParams.wastagePercent || 0) / 100);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Customization Packages &amp; DTF Cost Calculator</h1>
        <p className="text-sm text-slate-500">Edit Essential, Signature, and Elite starting prices, print/fabric charges, and calculate DTF print costs.</p>
      </div>

      {msg && <div className="p-3 rounded-xl bg-[#F2EFFF] text-[#101127] text-sm font-medium">{msg}</div>}

      {/* Editable Packages */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {packages.map((pkg, idx) => (
          <div key={pkg.id} className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 shadow-xs">
            <div className="flex justify-between items-center">
              <span className="px-2.5 py-0.5 rounded-full bg-[#D6FF3C] text-[#101127] text-xs font-bold">{pkg.name}</span>
              <span className="text-xs text-slate-500">{pkg.print_size}</span>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Starting Price (₹)</label>
              <input
                type="number"
                value={pkg.starting_price}
                onChange={(e) => {
                  const next = [...packages];
                  next[idx] = { ...pkg, starting_price: Number(e.target.value) };
                  setPackages(next);
                }}
                className="w-full px-3 py-2 rounded-xl border text-sm font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Description</label>
              <input
                value={pkg.description}
                onChange={(e) => {
                  const next = [...packages];
                  next[idx] = { ...pkg, description: e.target.value };
                  setPackages(next);
                }}
                className="w-full px-3 py-2 rounded-xl border text-sm"
              />
            </div>
            <button type="button" onClick={() => savePackage(pkg)} className="w-full py-2 rounded-xl bg-[#101127] text-white text-xs font-semibold cursor-pointer">
              Save {pkg.name}
            </button>
          </div>
        ))}
      </div>

      {/* DTF Printing Cost Calculator */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Calculator className="w-5 h-5 text-[#101127]" />
          <h2 className="font-bold text-base">DTF Printing Cost Calculator (A1–A6 &amp; Custom)</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-sm">
          <div>
            <label className="block text-xs font-semibold mb-1">Print Format</label>
            <select value={dtfSize} onChange={(e) => setDtfSize(e.target.value)} className="w-full px-3 py-2 rounded-xl border">
              {Object.keys(DTF_PRESETS).map((k) => <option key={k} value={k}>{k} ({DTF_PRESETS[k].w}″ × {DTF_PRESETS[k].h}″)</option>)}
              <option value="custom">Custom Dimensions (inches)</option>
            </select>
          </div>
          {dtfSize === 'custom' && (
            <>
              <div><label className="block text-xs font-semibold mb-1">Width (in)</label><input type="number" step="0.5" value={customW} onChange={(e) => setCustomW(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl border" /></div>
              <div><label className="block text-xs font-semibold mb-1">Height (in)</label><input type="number" step="0.5" value={customH} onChange={(e) => setCustomH(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl border" /></div>
            </>
          )}
          <div><label className="block text-xs font-semibold mb-1">Quantity</label><input type="number" min={1} value={qty} onChange={(e) => setQty(Math.max(1, Number(e.target.value)))} className="w-full px-3 py-2 rounded-xl border" /></div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-6 gap-2 text-xs">
          {Object.entries(dtfParams).map(([k, v]) => (
            <div key={k}>
              <label className="block font-semibold text-slate-500 mb-1">{k}</label>
              <input
                type="number"
                value={v}
                onChange={(e) =>
                  setPricing((prev) =>
                    prev ? { ...prev, dtf_cost_params: { ...dtfParams, [k]: Number(e.target.value) } } : prev
                  )
                }
                className="w-full px-2.5 py-1.5 rounded-lg border"
              />
            </div>
          ))}
        </div>

        <div className="rounded-xl bg-[#101127] text-white p-4 flex flex-wrap justify-between items-center gap-4">
          <div>
            <div className="text-xs text-[#D9CDFC]">Area: {sqFt.toFixed(2)} sq.ft · Material ₹{materialCost.toFixed(2)} + Labour ₹{dtfParams.labourPerPrint} + {dtfParams.wastagePercent}% wastage</div>
            <div className="text-lg font-bold mt-0.5">Estimated Cost: ₹{unitCostTotal.toFixed(2)} / print · Total ({qty} pcs): <span className="text-[#D6FF3C]">₹{(unitCostTotal * qty).toFixed(2)}</span></div>
          </div>
          <button type="button" onClick={savePricingConfig} className="px-4 py-2 rounded-xl bg-[#D6FF3C] text-[#101127] text-xs font-bold cursor-pointer">
            Save Cost &amp; Pricing Rules
          </button>
        </div>
      </div>
    </div>
  );
}
