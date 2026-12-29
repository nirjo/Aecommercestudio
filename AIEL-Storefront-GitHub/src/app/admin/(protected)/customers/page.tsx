'use client';

import React, { useEffect, useState } from 'react';
import { MessageCircle } from 'lucide-react';

interface CustomerRow {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  gstin: string;
  is_corporate: boolean;
  notes: string;
  orderCount: number;
  totalSpent: number;
  outstanding: number;
  isRepeat: boolean;
}

export default function AdminCustomersPage() {
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'all' | 'repeat' | 'corporate' | 'outstanding'>('all');

  async function load() {
    const res = await fetch('/api/admin/customers');
    if (res.ok) {
      const d = await res.json();
      setCustomers(d.customers || []);
    }
  }

  useEffect(() => { load(); }, []);

  async function saveCustomer(c: CustomerRow) {
    await fetch('/api/admin/customers', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: c.id, is_corporate: c.is_corporate, notes: c.notes }),
    });
    load();
  }

  const filtered = customers.filter((c) => {
    if (filter === 'repeat' && !c.isRepeat) return false;
    if (filter === 'corporate' && !c.is_corporate) return false;
    if (filter === 'outstanding' && c.outstanding <= 0) return false;
    if (q) {
      const s = q.toLowerCase();
      return (c.full_name || '').toLowerCase().includes(s) || c.email.toLowerCase().includes(s) || (c.phone || '').includes(s);
    }
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Customer Relationship Management</h1>
          <p className="text-sm text-slate-500">Customer profiles, spend, outstanding balances, corporate tags, and WhatsApp follow-ups.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email, phone..." className="px-3 py-2 rounded-xl border bg-white text-sm" />
          <select value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} className="px-3 py-2 rounded-xl border bg-white text-sm">
            <option value="all">All Customers</option>
            <option value="repeat">Repeat Customers</option>
            <option value="corporate">Corporate</option>
            <option value="outstanding">Outstanding Payment</option>
          </select>
        </div>
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-[#F2EFFF] text-xs uppercase">
            <tr><th className="p-3.5">Customer</th><th className="p-3.5">Orders &amp; Spend</th><th className="p-3.5">Outstanding</th><th className="p-3.5">Corporate</th><th className="p-3.5">Notes</th><th className="p-3.5">Actions</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((c, idx) => (
              <tr key={c.id}>
                <td className="p-3.5">
                  <div className="font-bold">{c.full_name || 'Customer'} {c.isRepeat && <span className="ml-1 px-2 py-0.5 rounded-full bg-[#D6FF3C] text-[10px]">Repeat</span>}</div>
                  <div className="text-xs text-slate-500">{c.email} · {c.phone || 'No phone'}</div>
                </td>
                <td className="p-3.5 text-xs">{c.orderCount} order(s) · <strong>₹{c.totalSpent.toLocaleString('en-IN')}</strong></td>
                <td className="p-3.5 text-xs font-bold text-amber-700">{c.outstanding > 0 ? `₹${c.outstanding.toLocaleString('en-IN')}` : '₹0'}</td>
                <td className="p-3.5"><input type="checkbox" checked={c.is_corporate} onChange={(e) => { const next = [...customers]; next[idx] = { ...c, is_corporate: e.target.checked }; setCustomers(next); saveCustomer(next[idx]); }} /></td>
                <td className="p-3.5"><input value={c.notes || ''} onChange={(e) => { const next = [...customers]; next[idx] = { ...c, notes: e.target.value }; setCustomers(next); }} onBlur={() => saveCustomer(customers[idx])} placeholder="Add studio note..." className="px-2.5 py-1 rounded-lg border text-xs w-44" /></td>
                <td className="p-3.5">
                  {c.phone && (
                    <a href={`https://wa.me/${c.phone.replace(/\D/g, '')}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-semibold hover:bg-[#F2EFFF]">
                      <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                    </a>
                  )}
                </td>
              </tr>
            ))}
            {filtered.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-slate-400">No customers match this filter.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
