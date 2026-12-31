'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Loader2,
  LogOut,
  MapPin,
  Package,
  Heart,
  ShoppingBag,
  Trash2,
} from 'lucide-react';

interface ProfileData {
  id: string;
  email: string;
  full_name: string;
  phone: string;
  role: string;
  gstin: string;
  avatar_url: string;
}

interface AddressData {
  id: string;
  label: string;
  recipient_name: string;
  phone: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  pincode: string;
  is_default: boolean;
}

const INDIAN_STATES = [
  'Puducherry',
  'Tamil Nadu',
  'Karnataka',
  'Kerala',
  'Telangana',
  'Andhra Pradesh',
  'Maharashtra',
  'Delhi',
  'West Bengal',
  'Gujarat',
  'Rajasthan',
  'Uttar Pradesh',
  'Goa',
];

export default function AccountPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [provider, setProvider] = useState('email');
  const [addresses, setAddresses] = useState<AddressData[]>([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    full_name: '',
    phone: '',
    gstin: '',
    address_id: '',
    label: 'Home',
    line1: '',
    line2: '',
    city: 'Puducherry',
    state: 'Puducherry',
    pincode: '605001',
  });

  async function loadSession() {
    setLoading(true);
    try {
      const res = await fetch('/api/auth/session', { cache: 'no-store' });
      const data = await res.json();
      if (!data.authenticated || !data.profile) {
        router.replace('/login?next=/account');
        return;
      }
      setProfile(data.profile);
      setProvider(data.user?.provider || 'email');
      const addrList: AddressData[] = data.addresses || [];
      setAddresses(addrList);
      const def = addrList.find((a) => a.is_default) || addrList[0];
      setForm({
        full_name: data.profile.full_name || '',
        phone: data.profile.phone || '',
        gstin: data.profile.gstin || '',
        address_id: def?.id || '',
        label: def?.label || 'Home',
        line1: def?.line1 || '',
        line2: def?.line2 || '',
        city: def?.city || 'Puducherry',
        state: def?.state || 'Puducherry',
        pincode: def?.pincode || '605001',
      });
    } catch {
      setError('Could not load your account right now.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSession();
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setMessage('');
    setError('');
    setSaving(true);
    try {
      const res = await fetch('/api/auth/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not save changes.');
        return;
      }
      setMessage('Profile and delivery details saved.');
      await loadSession();
    } catch {
      setError('Network error while saving your profile.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteAddress(id: string) {
    setError('');
    try {
      const res = await fetch(`/api/auth/profile?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (res.ok) {
        await loadSession();
      } else {
        setError('Could not delete address.');
      }
    } catch {
      setError('Network error while deleting address.');
    }
  }

  async function handleLogout() {
    setLoggingOut(true);
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.href = '/';
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F6F9] flex items-center justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-[#101127]" />
      </div>
    );
  }

  if (!profile) return null;

  const initials = (profile.full_name || profile.email || 'A')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-screen bg-[#F6F6F9] text-[#101127]">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
          <a href="/" className="inline-flex items-center gap-2 text-sm font-semibold hover:opacity-75">
            <ArrowLeft className="w-4 h-4" />
            AIEL Store
          </a>
          <div className="flex items-center gap-3">
            <a href="/orders" className="text-xs sm:text-sm font-semibold text-slate-600 hover:text-[#101127]">
              Orders
            </a>
            <a href="/wishlist" className="text-xs sm:text-sm font-semibold text-slate-600 hover:text-[#101127]">
              Wishlist
            </a>
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-slate-300 text-xs font-bold hover:bg-[#101127] hover:text-white transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              {loggingOut ? 'Signing out…' : 'Logout'}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-8 space-y-6">
        <section className="bg-white rounded-3xl border border-slate-200 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5 shadow-sm">
          <div className="flex items-center gap-4">
            {profile.avatar_url ? (
              <img
                src={profile.avatar_url}
                alt={profile.full_name}
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-full object-cover border-2 border-[#D9CDFC]"
              />
            ) : (
              <div className="w-16 h-16 rounded-full bg-[#101127] text-[#D6FF3C] flex items-center justify-center font-bold text-xl">
                {initials}
              </div>
            )}
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-bold">{profile.full_name}</h1>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase bg-[#F2EFFF] text-[#101127]">
                  {provider === 'google' ? 'Google Account' : 'Email Account'}
                </span>
              </div>
              <p className="text-sm text-slate-600">{profile.email}</p>
              <p className="text-[11px] text-slate-400 font-mono mt-1">User ID: {profile.id}</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <a
              href="/orders"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F6F6F9] hover:bg-[#D9CDFC]/40 text-xs font-bold"
            >
              <Package className="w-3.5 h-3.5" /> My Orders
            </a>
            <a
              href="/wishlist"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F6F6F9] hover:bg-[#D9CDFC]/40 text-xs font-bold"
            >
              <Heart className="w-3.5 h-3.5" /> Wishlist
            </a>
            <a
              href="/checkout"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#D6FF3C] text-[#101127] text-xs font-bold"
            >
              <ShoppingBag className="w-3.5 h-3.5" /> Checkout
            </a>
          </div>
        </section>

        {message && (
          <div className="flex items-center gap-2 rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{message}</span>
          </div>
        )}
        {error && (
          <div className="flex items-center gap-2 rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-800">
            <AlertCircle className="w-4 h-4 text-red-600" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSave} className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-6">
          <div>
            <h2 className="text-lg font-bold">Profile Details</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Complete your contact and delivery information for faster checkout and GST invoicing.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">Full Name</label>
              <input
                type="text"
                required
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#D9CDFC]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">Mobile Number</label>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="e.g. 9876543210"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#D9CDFC]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">Email Address</label>
              <input
                type="email"
                value={profile.email}
                disabled
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">
                GSTIN <span className="font-normal text-slate-400">(Optional)</span>
              </label>
              <input
                type="text"
                value={form.gstin}
                onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
                placeholder="34AABCA0000A1Z5"
                maxLength={15}
                className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#D9CDFC]"
              />
            </div>
          </div>

          <div id="addresses" className="pt-4 border-t border-slate-100 space-y-4">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#101127]" />
              <h2 className="text-lg font-bold">Default Delivery Address</h2>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">Address Line 1</label>
                <input
                  type="text"
                  value={form.line1}
                  onChange={(e) => setForm({ ...form, line1: e.target.value })}
                  placeholder="House / Street / Building"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#D9CDFC]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">
                  Address Line 2 <span className="font-normal text-slate-400">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={form.line2}
                  onChange={(e) => setForm({ ...form, line2: e.target.value })}
                  placeholder="Area / Landmark"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#D9CDFC]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">City</label>
                <input
                  type="text"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#D9CDFC]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">State</label>
                <select
                  value={form.state}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#D9CDFC]"
                >
                  {INDIAN_STATES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">PIN Code</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={form.pincode}
                  onChange={(e) => setForm({ ...form, pincode: e.target.value.replace(/\D/g, '') })}
                  placeholder="605001"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#D9CDFC]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">Address Label</label>
                <input
                  type="text"
                  value={form.label}
                  onChange={(e) => setForm({ ...form, label: e.target.value })}
                  placeholder="Home / Studio / Office"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#D9CDFC]"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 px-6 h-12 rounded-full bg-[#101127] hover:bg-[#1e2042] text-white font-bold text-sm cursor-pointer disabled:opacity-60"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            {saving ? 'Saving…' : 'Save Profile & Address'}
          </button>
        </form>

        {addresses.length > 0 && (
          <section className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
            <h2 className="text-lg font-bold">Saved Addresses ({addresses.length})</h2>
            <div className="grid sm:grid-cols-2 gap-4">
              {addresses.map((a) => (
                <div key={a.id} className="rounded-2xl border border-slate-200 p-4 flex justify-between gap-3">
                  <div className="text-sm">
                    <div className="flex items-center gap-2 font-bold">
                      <span>{a.label}</span>
                      {a.is_default && (
                        <span className="text-[10px] uppercase px-2 py-0.5 rounded-full bg-[#D6FF3C] text-[#101127]">
                          Default
                        </span>
                      )}
                    </div>
                    <p className="text-slate-600 mt-1">
                      {a.line1}
                      {a.line2 ? `, ${a.line2}` : ''}
                    </p>
                    <p className="text-slate-600">
                      {a.city}, {a.state} — {a.pincode}
                    </p>
                    {a.phone && <p className="text-xs text-slate-400 mt-1">Phone: {a.phone}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteAddress(a.id)}
                    aria-label="Delete address"
                    className="text-slate-400 hover:text-red-600 p-1 self-start cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
