'use client';

import React, { useEffect, useState } from 'react';
import {
  Tag,
  Zap,
  Megaphone,
  Bell,
  CalendarClock,
  BarChart3,
  Power,
  Copy,
  Trash2,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';

type TabKey = 'coupons' | 'flash' | 'banners' | 'notifications' | 'scheduler' | 'analytics';

interface Campaign {
  id: string;
  slug: string;
  name: string;
  festival_type: string;
  enabled: boolean;
  headline: string;
  subheadline: string;
  tagline: string;
  brand_line: string;
  badge_text: string;
  starts_at: string;
  ends_at: string;
  theme_config?: Record<string, unknown>;
}

interface Coupon {
  id: string;
  code: string;
  title?: string;
  description?: string;
  terms?: string;
  offer_category: string;
  type: string;
  value: number;
  min_order_value: number;
  max_discount?: number | null;
  usage_limit?: number | null;
  usage_count?: number;
  per_user_limit?: number;
  first_order_only?: boolean;
  is_mega_offer?: boolean;
  scratch_to_reveal?: boolean;
  campaign_id?: string | null;
  active: boolean;
}

interface Banner {
  id: string;
  campaign_id?: string | null;
  placement: string;
  message: string;
  cta_text?: string;
  cta_href?: string;
  sort_order: number;
  enabled: boolean;
  click_count: number;
}

interface PromoNotif {
  id: string;
  campaign_id?: string | null;
  notification_key: string;
  title: string;
  body: string;
  cta_href?: string;
  sort_order: number;
  enabled: boolean;
}

interface AnalyticsData {
  totalRedemptions: number;
  totalRevenue: number;
  totalDiscount: number;
  aov: number;
  topCoupon: string | null;
  bannerClicks: number;
  couponCopies: number;
  popupViews: number;
  popupClaims: number;
  conversionRate: number;
  redemptions: Array<{
    id: string;
    discount_amount: number;
    order_subtotal: number;
    redeemed_at: string;
    customer_email?: string;
    coupons?: { code?: string };
  }>;
}

const FESTIVALS = [
  ['new_year', 'New Year'],
  ['pongal', 'Pongal'],
  ['valentines_day', "Valentine's Day"],
  ['tamil_new_year', 'Tamil New Year'],
  ['independence_day', 'Independence Day'],
  ['diwali', 'Diwali'],
  ['christmas', 'Christmas'],
  ['black_friday', 'Black Friday'],
  ['custom', 'Custom Campaign'],
];

export default function AdminMarketingPage() {
  const [tab, setTab] = useState<TabKey>('coupons');
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [notifications, setNotifications] = useState<PromoNotif[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [reviews, setReviews] = useState<Array<{ id: string; rating: number; title: string; body: string; status: string; products?: { name: string } }>>([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const [newCoupon, setNewCoupon] = useState({
    code: '',
    title: '',
    description: '',
    offer_category: 'festival',
    type: 'percentage',
    value: 10,
    min_order_value: 699,
    max_discount: 100,
    usage_limit: 500,
    per_user_limit: 1,
    first_order_only: false,
    is_mega_offer: false,
    scratch_to_reveal: false,
    active: false,
  });
  const [newBanner, setNewBanner] = useState({ message: '', cta_text: 'Shop Now', cta_href: '#shop', sort_order: 10 });
  const [newNotif, setNewNotif] = useState({ title: '', body: '', cta_href: '#shop', sort_order: 10 });
  const [dupFestival, setDupFestival] = useState('pongal');

  const nyCampaign = campaigns.find((c) => c.slug === 'new-year-2027') || campaigns[0] || null;

  async function load() {
    const res = await fetch('/api/admin/marketing', { cache: 'no-store' });
    if (res.ok) {
      const d = await res.json();
      setCampaigns(d.campaigns || []);
      setCoupons(d.coupons || []);
      setBanners(d.banners || []);
      setNotifications(d.notifications || []);
      setAnalytics(d.analytics || null);
      setReviews(d.reviews || []);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function apiPost(payload: Record<string, unknown>, successText: string) {
    setBusy(true);
    setMsg('');
    try {
      const res = await fetch('/api/admin/marketing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const d = await res.json();
      if (!res.ok) {
        setMsg(`Error: ${d.error || 'Action failed'}`);
        return;
      }
      setMsg(successText);
      await load();
    } finally {
      setBusy(false);
    }
  }

  const tabs: Array<{ key: TabKey; label: string; icon: React.ReactNode }> = [
    { key: 'coupons', label: 'Coupon Management', icon: <Tag className="w-4 h-4" /> },
    { key: 'flash', label: 'Flash Sales', icon: <Zap className="w-4 h-4" /> },
    { key: 'banners', label: 'Promotional Banners', icon: <Megaphone className="w-4 h-4" /> },
    { key: 'notifications', label: 'Notifications', icon: <Bell className="w-4 h-4" /> },
    { key: 'scheduler', label: 'Campaign Scheduler', icon: <CalendarClock className="w-4 h-4" /> },
    { key: 'analytics', label: 'Discount Analytics', icon: <BarChart3 className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-amber-500" />
            Marketing &amp; Promotions
          </h1>
          <p className="text-sm text-slate-500">
            Manage New Year 2027 &amp; reusable festival campaigns, draft coupons, banners, toasts, and real redemption analytics.
          </p>
        </div>

        {nyCampaign && (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              apiPost(
                { action: 'toggle_campaign', id: nyCampaign.id, enabled: !nyCampaign.enabled },
                nyCampaign.enabled
                  ? 'New Year 2027 Campaign paused on storefront.'
                  : 'New Year 2027 Campaign enabled! Remember to activate individual coupons when ready.'
              )
            }
            className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-bold transition-colors cursor-pointer ${
              nyCampaign.enabled
                ? 'bg-[#D6FF3C] text-[#101127] hover:bg-[#c8f32e]'
                : 'bg-[#101127] text-white hover:bg-[#1e2042]'
            }`}
          >
            <Power className="w-4 h-4" />
            {nyCampaign.enabled ? 'New Year 2027 Campaign: ON' : 'Enable New Year 2027 Campaign'}
          </button>
        )}
      </div>

      {msg && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-[#F2EFFF] border border-[#D9CDFC] text-sm font-medium text-[#101127]">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>{msg}</span>
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-b pb-3">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              tab === t.key ? 'bg-[#101127] text-[#D6FF3C]' : 'bg-white border text-slate-600 hover:bg-slate-50'
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'coupons' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="rounded-2xl bg-white border p-5 space-y-3">
            <h2 className="font-bold text-sm">Create / Edit Coupon</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                apiPost(
                  {
                    action: 'save_coupon',
                    coupon: { ...newCoupon, campaign_id: nyCampaign?.id || null },
                  },
                  `Coupon ${newCoupon.code.toUpperCase()} saved.`
                );
                setNewCoupon({
                  ...newCoupon,
                  code: '',
                  title: '',
                  description: '',
                  active: false,
                });
              }}
              className="space-y-2.5 text-xs"
            >
              <input
                required
                placeholder="Code (e.g. PONGAL15)"
                value={newCoupon.code}
                onChange={(e) => setNewCoupon({ ...newCoupon, code: e.target.value.toUpperCase() })}
                className="w-full px-3 py-2 rounded-lg border"
              />
              <input
                placeholder="Title (e.g. Pongal 15% OFF)"
                value={newCoupon.title}
                onChange={(e) => setNewCoupon({ ...newCoupon, title: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={newCoupon.type}
                  onChange={(e) => setNewCoupon({ ...newCoupon, type: e.target.value })}
                  className="px-3 py-2 rounded-lg border"
                >
                  <option value="percentage">Percentage %</option>
                  <option value="flat">Flat ₹</option>
                  <option value="free_shipping">Free Shipping</option>
                </select>
                <input
                  type="number"
                  placeholder="Value"
                  value={newCoupon.value}
                  onChange={(e) => setNewCoupon({ ...newCoupon, value: Number(e.target.value) })}
                  className="px-3 py-2 rounded-lg border"
                />
                <input
                  type="number"
                  placeholder="Min Order ₹"
                  value={newCoupon.min_order_value}
                  onChange={(e) => setNewCoupon({ ...newCoupon, min_order_value: Number(e.target.value) })}
                  className="px-3 py-2 rounded-lg border"
                />
                <input
                  type="number"
                  placeholder="Max Discount ₹"
                  value={newCoupon.max_discount}
                  onChange={(e) => setNewCoupon({ ...newCoupon, max_discount: Number(e.target.value) })}
                  className="px-3 py-2 rounded-lg border"
                />
              </div>
              <label className="flex items-center gap-2"><input type="checkbox" checked={newCoupon.first_order_only} onChange={(e) => setNewCoupon({ ...newCoupon, first_order_only: e.target.checked })} /> First-time customers only</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={newCoupon.is_mega_offer} onChange={(e) => setNewCoupon({ ...newCoupon, is_mega_offer: e.target.checked })} /> Highlight as Mega Offer</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={newCoupon.scratch_to_reveal} onChange={(e) => setNewCoupon({ ...newCoupon, scratch_to_reveal: e.target.checked })} /> Scratch-to-reveal code</label>
              <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={newCoupon.active} onChange={(e) => setNewCoupon({ ...newCoupon, active: e.target.checked })} /> Activate immediately</label>
              <button type="submit" disabled={busy} className="w-full py-2.5 rounded-xl bg-[#D6FF3C] text-[#101127] font-bold cursor-pointer">
                Save Coupon
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 rounded-2xl bg-white border p-5 space-y-3">
            <h2 className="font-bold text-sm">All Coupons ({coupons.length}) — Drafts stay OFF until enabled</h2>
            <div className="space-y-2.5 text-xs">
              {coupons.map((c) => (
                <div key={c.id} className="flex flex-wrap justify-between items-center gap-3 p-3.5 rounded-xl border">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <strong className="font-mono text-sm">{c.code}</strong>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${c.active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
                        {c.active ? 'ACTIVE' : 'DRAFT / OFF'}
                      </span>
                      {c.is_mega_offer && <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">MEGA</span>}
                      {c.first_order_only && <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800">FIRST ORDER</span>}
                    </div>
                    <div className="text-slate-600 mt-1">
                      {c.type === 'free_shipping' ? 'Free standard shipping' : `${c.value}${c.type === 'percentage' ? '%' : '₹'} off`} · Min ₹{c.min_order_value}
                      {c.max_discount ? ` · Max ₹${c.max_discount}` : ''} · Used {c.usage_count || 0}/{c.usage_limit || '∞'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => apiPost({ action: 'toggle_coupon', id: c.id, active: !c.active }, `${c.code} ${c.active ? 'disabled' : 'activated'}.`)}
                      className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${c.active ? 'border text-slate-700' : 'bg-[#101127] text-white'}`}
                    >
                      {c.active ? 'Disable' : 'Activate'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch(`/api/admin/marketing?id=${c.id}&kind=coupon`, { method: 'DELETE' });
                        load();
                      }}
                      className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                      aria-label="Delete coupon"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'flash' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {campaigns.map((c) => (
            <div key={c.id} className="rounded-2xl bg-white border p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-base">{c.name}</h3>
                  <p className="text-xs text-slate-500 font-mono">{c.slug} · {c.festival_type}</p>
                </div>
                <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${c.enabled ? 'bg-[#D6FF3C] text-[#101127]' : 'bg-slate-100 text-slate-600'}`}>
                  {c.enabled ? 'LIVE' : 'DISABLED'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#0B0C1A] text-white text-xs space-y-1">
                <div className="text-amber-300 font-bold text-base">{c.headline}</div>
                <div className="text-[#D6FF3C] font-semibold">{c.subheadline}</div>
                <div className="text-slate-300">{c.tagline}</div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => apiPost({ action: 'toggle_campaign', id: c.id, enabled: !c.enabled }, `${c.name} updated.`)}
                  className="px-3.5 py-2 rounded-xl bg-[#101127] text-white text-xs font-bold cursor-pointer"
                >
                  {c.enabled ? 'Pause Campaign' : 'Activate Campaign'}
                </button>
                <select
                  value={dupFestival}
                  onChange={(e) => setDupFestival(e.target.value)}
                  className="px-2 py-2 rounded-xl border text-xs"
                >
                  {FESTIVALS.map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() =>
                    apiPost(
                      {
                        action: 'duplicate_campaign',
                        id: c.id,
                        festivalType: dupFestival,
                        newName: `${FESTIVALS.find((f) => f[0] === dupFestival)?.[1] || 'Festival'} Campaign`,
                      },
                      'Campaign duplicated as disabled draft!'
                    )
                  }
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" /> Duplicate
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'banners' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="rounded-2xl bg-white border p-5 space-y-3">
            <h2 className="font-bold text-sm">Add Rotating Announcement Message</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                apiPost(
                  { action: 'save_banner', banner: { ...newBanner, campaign_id: nyCampaign?.id || null, placement: 'announcement_bar' } },
                  'Announcement message added.'
                );
                setNewBanner({ message: '', cta_text: 'Shop Now', cta_href: '#shop', sort_order: 10 });
              }}
              className="space-y-2.5 text-xs"
            >
              <input required placeholder="e.g. 🎉 PONGAL SALE IS LIVE!" value={newBanner.message} onChange={(e) => setNewBanner({ ...newBanner, message: e.target.value })} className="w-full px-3 py-2 rounded-lg border" />
              <div className="grid grid-cols-2 gap-2">
                <input placeholder="CTA Text" value={newBanner.cta_text} onChange={(e) => setNewBanner({ ...newBanner, cta_text: e.target.value })} className="px-3 py-2 rounded-lg border" />
                <input placeholder="Link (#shop)" value={newBanner.cta_href} onChange={(e) => setNewBanner({ ...newBanner, cta_href: e.target.value })} className="px-3 py-2 rounded-lg border" />
              </div>
              <button type="submit" className="w-full py-2 rounded-lg bg-[#D6FF3C] text-[#101127] font-bold cursor-pointer">Save Banner</button>
            </form>
          </div>
          <div className="rounded-2xl bg-white border p-5 space-y-2.5 text-xs">
            <h2 className="font-bold text-sm">Active Rotating Messages ({banners.length})</h2>
            {banners.map((b) => (
              <div key={b.id} className="flex justify-between items-center p-3 rounded-xl border">
                <div>
                  <div className="font-semibold">{b.message}</div>
                  <div className="text-slate-400">Clicks: {b.click_count || 0} · Link: {b.cta_href}</div>
                </div>
                <button type="button" onClick={async () => { await fetch(`/api/admin/marketing?id=${b.id}&kind=banner`, { method: 'DELETE' }); load(); }} className="text-red-600 cursor-pointer">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'notifications' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-2xl bg-white border p-5 space-y-3">
              <h2 className="font-bold text-sm">Add Toast Notification</h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  apiPost({ action: 'save_promo_notification', notification: { ...newNotif, campaign_id: nyCampaign?.id || null } }, 'Notification saved.');
                  setNewNotif({ title: '', body: '', cta_href: '#shop', sort_order: 10 });
                }}
                className="space-y-2.5 text-xs"
              >
                <input required placeholder="Title" value={newNotif.title} onChange={(e) => setNewNotif({ ...newNotif, title: e.target.value })} className="w-full px-3 py-2 rounded-lg border" />
                <input required placeholder="Body message" value={newNotif.body} onChange={(e) => setNewNotif({ ...newNotif, body: e.target.value })} className="w-full px-3 py-2 rounded-lg border" />
                <button type="submit" className="w-full py-2 rounded-lg bg-[#101127] text-white font-bold cursor-pointer">Save Notification</button>
              </form>
            </div>
            <div className="rounded-2xl bg-white border p-5 space-y-2.5 text-xs">
              <h2 className="font-bold text-sm">Configured Toasts ({notifications.length})</h2>
              {notifications.map((n) => (
                <div key={n.id} className="flex justify-between items-center p-3 rounded-xl border">
                  <div><strong>{n.title}</strong><div className="text-slate-500">{n.body}</div></div>
                  <button type="button" onClick={async () => { await fetch(`/api/admin/marketing?id=${n.id}&kind=notification`, { method: 'DELETE' }); load(); }} className="text-red-600 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-white border p-5 space-y-3">
            <h2 className="font-bold text-sm">Customer Reviews Moderation</h2>
            <div className="space-y-2 text-xs">
              {reviews.map((r) => (
                <div key={r.id} className="flex flex-wrap justify-between items-center gap-2 p-3 rounded-xl border">
                  <div><strong>{r.products?.name} · {'★'.repeat(r.rating)}</strong> — {r.title} ({r.status})<div className="text-slate-500">{r.body}</div></div>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => apiPost({ action: 'moderate_review', id: r.id, status: 'approved' }, 'Review approved.')} className="px-2.5 py-1 rounded bg-[#D6FF3C] font-bold cursor-pointer">Approve</button>
                    <button type="button" onClick={() => apiPost({ action: 'moderate_review', id: r.id, status: 'hidden' }, 'Review hidden.')} className="px-2.5 py-1 rounded border cursor-pointer">Hide</button>
                    <button type="button" onClick={() => apiPost({ action: 'moderate_review', id: r.id, status: 'delete' }, 'Review deleted.')} className="px-2.5 py-1 rounded border text-red-600 cursor-pointer">Delete</button>
                  </div>
                </div>
              ))}
              {reviews.length === 0 && <p className="text-slate-400">No customer reviews submitted yet.</p>}
            </div>
          </div>
        </div>
      )}

      {tab === 'scheduler' && nyCampaign && (
        <div className="rounded-2xl bg-white border p-6 max-w-2xl space-y-4">
          <h2 className="font-bold text-base">Campaign Scheduler — {nyCampaign.name} (IST)</h2>
          <p className="text-xs text-slate-500">
            Default New Year 2027 window: <strong>1 Jan 2027 12:00 AM IST</strong> to <strong>7 Jan 2027 11:59 PM IST</strong>. Server automatically hides expired banners and coupons.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="font-bold block mb-1">Start Time (ISO / IST)</label>
              <input
                type="text"
                defaultValue={nyCampaign.starts_at}
                onBlur={(e) => apiPost({ action: 'save_campaign', campaign: { ...nyCampaign, starts_at: e.target.value } }, 'Start date updated.')}
                className="w-full px-3 py-2 rounded-lg border font-mono"
              />
            </div>
            <div>
              <label className="font-bold block mb-1">End Time (ISO / IST)</label>
              <input
                type="text"
                defaultValue={nyCampaign.ends_at}
                onBlur={(e) => apiPost({ action: 'save_campaign', campaign: { ...nyCampaign, ends_at: e.target.value } }, 'End date updated.')}
                className="w-full px-3 py-2 rounded-lg border font-mono"
              />
            </div>
          </div>
        </div>
      )}

      {tab === 'analytics' && analytics && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-white border p-4"><div className="text-xs text-slate-500">Total Redemptions</div><div className="text-2xl font-bold mt-1">{analytics.totalRedemptions}</div></div>
            <div className="rounded-2xl bg-white border p-4"><div className="text-xs text-slate-500">Coupon Revenue</div><div className="text-2xl font-bold mt-1">₹{analytics.totalRevenue.toLocaleString('en-IN')}</div></div>
            <div className="rounded-2xl bg-white border p-4"><div className="text-xs text-slate-500">Total Discount Given</div><div className="text-2xl font-bold mt-1">₹{analytics.totalDiscount.toLocaleString('en-IN')}</div></div>
            <div className="rounded-2xl bg-white border p-4"><div className="text-xs text-slate-500">Top Coupon</div><div className="text-2xl font-bold mt-1 font-mono">{analytics.topCoupon || '—'}</div></div>
            <div className="rounded-2xl bg-white border p-4"><div className="text-xs text-slate-500">Banner Clicks</div><div className="text-2xl font-bold mt-1">{analytics.bannerClicks}</div></div>
            <div className="rounded-2xl bg-white border p-4"><div className="text-xs text-slate-500">Coupon Copies</div><div className="text-2xl font-bold mt-1">{analytics.couponCopies}</div></div>
            <div className="rounded-2xl bg-white border p-4"><div className="text-xs text-slate-500">Popup Views / Claims</div><div className="text-2xl font-bold mt-1">{analytics.popupViews} / {analytics.popupClaims}</div></div>
            <div className="rounded-2xl bg-white border p-4"><div className="text-xs text-slate-500">Conversion Rate</div><div className="text-2xl font-bold mt-1">{analytics.conversionRate}%</div></div>
          </div>

          <div className="rounded-2xl bg-white border p-5">
            <h2 className="font-bold text-sm mb-3">Recent Coupon Redemptions</h2>
            {analytics.redemptions.length === 0 ? (
              <p className="text-xs text-slate-400">No coupon redemptions recorded yet. Data populates live from real orders.</p>
            ) : (
              <div className="overflow-x-auto text-xs">
                <table className="w-full text-left">
                  <thead className="text-slate-400 border-b">
                    <tr><th className="py-2">Coupon</th><th>Email</th><th>Subtotal</th><th>Discount</th><th>Date</th></tr>
                  </thead>
                  <tbody>
                    {analytics.redemptions.map((r) => (
                      <tr key={r.id} className="border-b last:border-0">
                        <td className="py-2 font-mono font-bold">{r.coupons?.code || '—'}</td>
                        <td>{r.customer_email || '—'}</td>
                        <td>₹{Number(r.order_subtotal).toLocaleString('en-IN')}</td>
                        <td className="text-emerald-700 font-semibold">−₹{Number(r.discount_amount).toLocaleString('en-IN')}</td>
                        <td>{new Date(r.redeemed_at).toLocaleDateString('en-IN')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
