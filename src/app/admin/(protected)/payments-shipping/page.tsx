'use client';

import React, { useEffect, useState } from 'react';

export default function AdminPaymentsShippingPage() {
  const [settings, setSettings] = useState<Record<string, unknown> | null>(null);
  const [pincodes, setPincodes] = useState<{ pincode: string; city: string; state: string; state_code: string; zone: string; serviceable: boolean; cod_available: boolean; standard_days: number }[]>([]);
  const [payments, setPayments] = useState<{ id: string; method: string; amount: number; status: string; verified_on_server: boolean; paid_at: string; orders?: { order_number: string } }[]>([]);
  const [newPin, setNewPin] = useState({ pincode: '', city: '', state: 'Puducherry', state_code: '34', zone: 'local', serviceable: true, cod_available: true, standard_days: 2 });
  const [msg, setMsg] = useState('');

  async function load() {
    const res = await fetch('/api/admin/security');
    if (res.ok) {
      const d = await res.json();
      setSettings(d.settings || null);
      setPincodes(d.pincodes || []);
      setPayments(d.payments || []);
    }
  }

  useEffect(() => { load(); }, []);

  const payCfg = (settings?.payment_methods_config || {}) as Record<string, boolean>;

  async function savePayMethods(nextCfg: Record<string, boolean>) {
    await fetch('/api/admin/security', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'save_config', payment_methods_config: nextCfg }),
    });
    setMsg('Payment methods updated.');
    load();
  }

  async function savePin(e: React.FormEvent) {
    e.preventDefault();
    await fetch('/api/admin/security', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'save_pincode', pincode: newPin }),
    });
    setNewPin({ pincode: '', city: '', state: 'Puducherry', state_code: '34', zone: 'local', serviceable: true, cod_available: true, standard_days: 2 });
    setMsg('PIN code saved.');
    load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Payments &amp; Shipping</h1>
        <p className="text-sm text-slate-500">Configure UPI, Cash, Bank Transfer, Razorpay (signed webhooks), COD, Shiprocket, and PIN serviceability.</p>
      </div>

      {msg && <div className="p-3 rounded-xl bg-[#F2EFFF] text-sm font-medium">{msg}</div>}

      <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
        <h2 className="font-bold text-sm">Enabled Payment Methods</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          {['upi', 'cash', 'bank_transfer', 'razorpay', 'advance', 'partial', 'cod'].map((m) => (
            <label key={m} className="flex items-center gap-2 p-2.5 rounded-xl border bg-[#F6F6F9] font-semibold uppercase">
              <input type="checkbox" checked={Boolean(payCfg[m])} onChange={(e) => savePayMethods({ ...payCfg, [m]: e.target.checked })} />
              <span>{m.replace(/_/g, ' ')}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
          <h2 className="font-bold text-sm">PIN Code Serviceability &amp; COD</h2>
          <form onSubmit={savePin} className="grid grid-cols-2 gap-2 text-xs">
            <input required maxLength={6} placeholder="PIN (e.g. 605001)" value={newPin.pincode} onChange={(e) => setNewPin({ ...newPin, pincode: e.target.value })} className="px-3 py-2 rounded-lg border" />
            <input required placeholder="City" value={newPin.city} onChange={(e) => setNewPin({ ...newPin, city: e.target.value })} className="px-3 py-2 rounded-lg border" />
            <input placeholder="State Code (34)" value={newPin.state_code} onChange={(e) => setNewPin({ ...newPin, state_code: e.target.value })} className="px-3 py-2 rounded-lg border" />
            <select value={newPin.zone} onChange={(e) => setNewPin({ ...newPin, zone: e.target.value })} className="px-3 py-2 rounded-lg border"><option value="local">local</option><option value="regional">regional</option><option value="metro">metro</option><option value="national">national</option></select>
            <label className="flex items-center gap-2"><input type="checkbox" checked={newPin.serviceable} onChange={(e) => setNewPin({ ...newPin, serviceable: e.target.checked })} /> Serviceable</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={newPin.cod_available} onChange={(e) => setNewPin({ ...newPin, cod_available: e.target.checked })} /> COD Available</label>
            <button type="submit" className="col-span-2 py-2 rounded-lg bg-[#101127] text-white font-bold cursor-pointer">Save PIN Code</button>
          </form>
          <div className="max-h-56 overflow-y-auto border rounded-xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#F2EFFF]"><tr><th className="p-2">PIN</th><th className="p-2">City</th><th className="p-2">Zone</th><th className="p-2">COD</th></tr></thead>
              <tbody className="divide-y">{pincodes.map((p) => <tr key={p.pincode}><td className="p-2 font-mono">{p.pincode}</td><td className="p-2">{p.city}</td><td className="p-2">{p.zone}</td><td className="p-2">{p.cod_available ? 'Yes' : 'No'}</td></tr>)}</tbody>
            </table>
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
          <h2 className="font-bold text-sm">Verified Payment Ledger</h2>
          <div className="max-h-72 overflow-y-auto border rounded-xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#F2EFFF]"><tr><th className="p-2">Order</th><th className="p-2">Method</th><th className="p-2">Amount</th><th className="p-2">Verified</th></tr></thead>
              <tbody className="divide-y">
                {payments.map((pm) => <tr key={pm.id}><td className="p-2">{pm.orders?.order_number || '-'}</td><td className="p-2 uppercase">{pm.method}</td><td className="p-2 font-bold">₹{pm.amount}</td><td className="p-2">{pm.verified_on_server ? 'Yes' : 'Pending'}</td></tr>)}
                {payments.length === 0 && <tr><td colSpan={4} className="p-4 text-center text-slate-400">No payments recorded yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
