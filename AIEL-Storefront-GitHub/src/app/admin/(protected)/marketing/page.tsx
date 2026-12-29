'use client';

import React, { useEffect, useState } from 'react';

export default function AdminMarketingPage() {
  const [coupons, setCoupons] = useState<{ id: string; code: string; offer_category: string; type: string; value: number; min_order_value: number; active: boolean }[]>([]);
  const [reviews, setReviews] = useState<{ id: string; rating: number; title: string; body: string; status: string; products?: { name: string } }[]>([]);
  const [templates, setTemplates] = useState<{ id: string; channel: string; event_key: string; name: string; body_template: string; enabled: boolean }[]>([]);
  const [newCoupon, setNewCoupon] = useState({ code: '', offer_category: 'coupon', type: 'percentage', value: 10, min_order_value: 499, active: true });
  const [newTpl, setNewTpl] = useState({ channel: 'whatsapp', event_key: 'order_confirmed', name: 'Order Confirmation', body_template: 'Hi {{name}}, your AIEL order {{order_number}} is confirmed!', enabled: false });
  const [msg, setMsg] = useState('');

  async function load() {
    const res = await fetch('/api/admin/marketing');
    if (res.ok) {
      const d = await res.json();
      setCoupons(d.coupons || []);
      setReviews(d.reviews || []);
      setTemplates(d.templates || []);
    }
  }

  useEffect(() => { load(); }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Marketing, Reviews &amp; Automation</h1>
        <p className="text-sm text-slate-500">Coupons, festival/bulk/referral offers, review moderation, and WhatsApp/Instagram/Make.com templates.</p>
      </div>

      {msg && <div className="p-3 rounded-xl bg-[#F2EFFF] text-sm font-medium">{msg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl bg-white border p-5 space-y-4">
          <h2 className="font-bold text-sm">Coupons &amp; Offers</h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await fetch('/api/admin/marketing', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'save_coupon', coupon: newCoupon }) });
              setNewCoupon({ code: '', offer_category: 'coupon', type: 'percentage', value: 10, min_order_value: 499, active: true });
              setMsg('Offer saved.');
              load();
            }}
            className="grid grid-cols-2 gap-2 text-xs"
          >
            <input required placeholder="Code (e.g. PONGAL15)" value={newCoupon.code} onChange={(e) => setNewCoupon({ ...newCoupon, code: e.target.value })} className="px-3 py-2 rounded-lg border" />
            <select value={newCoupon.offer_category} onChange={(e) => setNewCoupon({ ...newCoupon, offer_category: e.target.value })} className="px-3 py-2 rounded-lg border"><option value="coupon">Coupon</option><option value="festival">Festival Offer</option><option value="bulk">Bulk Order Offer</option><option value="referral">Referral Discount</option></select>
            <select value={newCoupon.type} onChange={(e) => setNewCoupon({ ...newCoupon, type: e.target.value })} className="px-3 py-2 rounded-lg border"><option value="percentage">Percentage</option><option value="flat">Flat ₹</option><option value="free_shipping">Free Shipping</option></select>
            <input type="number" value={newCoupon.value} onChange={(e) => setNewCoupon({ ...newCoupon, value: Number(e.target.value) })} className="px-3 py-2 rounded-lg border" />
            <button type="submit" className="col-span-2 py-2 rounded-lg bg-[#D6FF3C] text-[#101127] font-bold cursor-pointer">Save Offer</button>
          </form>
          <div className="space-y-2 text-xs">
            {coupons.map((c) => (
              <div key={c.id} className="flex justify-between items-center p-2.5 rounded-xl border">
                <div><strong>{c.code}</strong> · {c.offer_category} · {c.type} ({c.value})</div>
                <button type="button" onClick={async () => { await fetch(`/api/admin/marketing?id=${c.id}`, { method: 'DELETE' }); load(); }} className="text-red-600 underline cursor-pointer">Delete</button>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl bg-white border p-5 space-y-4">
          <h2 className="font-bold text-sm">Notification Templates (WhatsApp / Email / Make.com / IG / FB)</h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await fetch('/api/admin/marketing', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'save_template', template: newTpl }) });
              setMsg('Notification template saved.');
              load();
            }}
            className="space-y-2 text-xs"
          >
            <div className="grid grid-cols-2 gap-2">
              <select value={newTpl.channel} onChange={(e) => setNewTpl({ ...newTpl, channel: e.target.value })} className="px-3 py-2 rounded-lg border"><option value="whatsapp">WhatsApp Business API</option><option value="email">Email</option><option value="make_webhook">Make.com Webhook</option><option value="instagram">Instagram</option><option value="facebook">Facebook</option></select>
              <input value={newTpl.name} onChange={(e) => setNewTpl({ ...newTpl, name: e.target.value })} placeholder="Template Name" className="px-3 py-2 rounded-lg border" />
            </div>
            <textarea rows={2} value={newTpl.body_template} onChange={(e) => setNewTpl({ ...newTpl, body_template: e.target.value })} className="w-full px-3 py-2 rounded-lg border" />
            <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={newTpl.enabled} onChange={(e) => setNewTpl({ ...newTpl, enabled: e.target.checked })} /> Enable (only after API credentials are configured)</label>
            <button type="submit" className="w-full py-2 rounded-lg bg-[#101127] text-white font-bold cursor-pointer">Save Template</button>
          </form>
          <div className="space-y-2 text-xs">
            {templates.map((t) => <div key={t.id} className="p-2.5 rounded-xl border"><strong>[{t.channel}] {t.name}</strong><div className="text-slate-500 mt-0.5">{t.body_template}</div></div>)}
          </div>
        </div>
      </div>

      <div className="rounded-2xl bg-white border p-5 space-y-3">
        <h2 className="font-bold text-sm">Customer Reviews Moderation</h2>
        <div className="space-y-2 text-xs">
          {reviews.map((r) => (
            <div key={r.id} className="flex flex-wrap justify-between items-center gap-2 p-3 rounded-xl border">
              <div><strong>{r.products?.name} · {'★'.repeat(r.rating)}</strong> — {r.title} ({r.status})<div className="text-slate-500">{r.body}</div></div>
              <div className="flex gap-1.5">
                <button type="button" onClick={async () => { await fetch('/api/admin/marketing', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'moderate_review', id: r.id, status: 'approved' }) }); load(); }} className="px-2.5 py-1 rounded bg-[#D6FF3C] font-bold cursor-pointer">Approve</button>
                <button type="button" onClick={async () => { await fetch('/api/admin/marketing', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'moderate_review', id: r.id, status: 'hidden' }) }); load(); }} className="px-2.5 py-1 rounded border cursor-pointer">Hide</button>
                <button type="button" onClick={async () => { await fetch('/api/admin/marketing', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'moderate_review', id: r.id, status: 'delete' }) }); load(); }} className="px-2.5 py-1 rounded border text-red-600 cursor-pointer">Delete</button>
              </div>
            </div>
          ))}
          {reviews.length === 0 && <p className="text-slate-400">No customer reviews submitted yet.</p>}
        </div>
      </div>
    </div>
  );
}
