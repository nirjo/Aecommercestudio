'use client';

import React, { useEffect, useState } from 'react';
import { Trash2, Plus } from 'lucide-react';

const EXPENSE_CATS = [
  'purchase', 'printing', 'labour', 'design', 'packaging', 'delivery',
  'electricity', 'shop_rent', 'staff_salaries', 'marketing', 'machine_maintenance', 'other',
];

interface ExpenseRow {
  id: string;
  category: string;
  title: string;
  amount: number;
  expense_date: string;
  vendor_name: string;
}

export default function AdminFinancePage() {
  const [summary, setSummary] = useState({
    grossSalesInclGst: 0, revenueExGst: 0, totalCogs: 0, operatingExpenses: 0,
    grossProfit: 0, netProfit: 0, outstandingPayments: 0, dailyProfitTarget: 4000,
  });
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [targetEdit, setTargetEdit] = useState(4000);
  const [form, setForm] = useState({ category: 'printing', title: '', amount: 0, expense_date: new Date().toISOString().slice(0, 10), vendor_name: '' });
  const [msg, setMsg] = useState('');

  async function load() {
    const res = await fetch('/api/admin/finance');
    if (res.ok) {
      const d = await res.json();
      if (d.summary) {
        setSummary(d.summary);
        setTargetEdit(d.summary.dailyProfitTarget);
      }
      setExpenses(d.expenses || []);
    }
  }

  useEffect(() => { load(); }, []);

  async function addExpense(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/admin/finance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    if (res.ok) {
      setForm({ category: 'printing', title: '', amount: 0, expense_date: new Date().toISOString().slice(0, 10), vendor_name: '' });
      setMsg('Expense recorded.');
      load();
    }
  }

  const inr = (n: number) => '₹' + Math.round(Number(n || 0)).toLocaleString('en-IN');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Finance &amp; Profit &amp; Loss</h1>
          <p className="text-sm text-slate-500">Net Profit = Ex-GST Revenue − COGS − Operating Expenses (no double-counting).</p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <label className="font-semibold">Daily Target (₹):</label>
          <input type="number" value={targetEdit} onChange={(e) => setTargetEdit(Number(e.target.value))} className="w-24 px-2.5 py-1.5 rounded-lg border bg-white" />
          <button
            type="button"
            onClick={async () => {
              await fetch('/api/admin/finance', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'update_target', daily_profit_target: targetEdit }) });
              setMsg('Daily net profit target updated.');
              load();
            }}
            className="px-3 py-1.5 rounded-lg bg-[#101127] text-white font-semibold cursor-pointer"
          >
            Update
          </button>
        </div>
      </div>

      {msg && <div className="p-3 rounded-xl bg-[#F2EFFF] text-sm font-medium">{msg}</div>}

      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
        {[
          ['Gross Sales (incl. GST)', summary.grossSalesInclGst],
          ['Revenue (ex-GST)', summary.revenueExGst],
          ['COGS + Printing', summary.totalCogs],
          ['Operating Expenses', summary.operatingExpenses],
          ['Gross Profit', summary.grossProfit],
          ['Net Profit', summary.netProfit],
          ['Outstanding', summary.outstandingPayments],
        ].map(([lbl, val]) => (
          <div key={String(lbl)} className="rounded-2xl bg-white border border-slate-200 p-4">
            <div className="text-[11px] font-semibold text-slate-500">{lbl}</div>
            <div className="text-lg font-bold mt-1">{inr(Number(val))}</div>
          </div>
        ))}
      </div>

      <form onSubmit={addExpense} className="rounded-2xl bg-white border border-slate-200 p-4 grid grid-cols-1 md:grid-cols-6 gap-2.5 text-xs items-end">
        <div>
          <label className="block font-semibold mb-1">Category</label>
          <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full px-2.5 py-2 rounded-lg border">
            {EXPENSE_CATS.map((c) => <option key={c} value={c}>{c.replace(/_/g, ' ')}</option>)}
          </select>
        </div>
        <div className="md:col-span-2"><label className="block font-semibold mb-1">Description</label><input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Electricity bill, courier, ink..." className="w-full px-2.5 py-2 rounded-lg border" /></div>
        <div><label className="block font-semibold mb-1">Amount (₹)</label><input type="number" min={1} required value={form.amount || ''} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} className="w-full px-2.5 py-2 rounded-lg border" /></div>
        <div><label className="block font-semibold mb-1">Date</label><input type="date" value={form.expense_date} onChange={(e) => setForm({ ...form, expense_date: e.target.value })} className="w-full px-2.5 py-2 rounded-lg border" /></div>
        <button type="submit" className="py-2 rounded-lg bg-[#D6FF3C] text-[#101127] font-bold flex items-center justify-center gap-1 cursor-pointer"><Plus className="w-3.5 h-3.5" /> Add Expense</button>
      </form>

      <div className="rounded-2xl bg-white border border-slate-200 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-[#F2EFFF] text-xs uppercase"><tr><th className="p-3">Date</th><th className="p-3">Category</th><th className="p-3">Title</th><th className="p-3">Amount</th><th className="p-3"></th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {expenses.map((ex) => (
              <tr key={ex.id}>
                <td className="p-3 text-xs">{ex.expense_date}</td>
                <td className="p-3 text-xs capitalize">{ex.category.replace(/_/g, ' ')}</td>
                <td className="p-3 text-xs font-semibold">{ex.title}</td>
                <td className="p-3 text-xs font-bold">{inr(ex.amount)}</td>
                <td className="p-3"><button type="button" onClick={async () => { await fetch(`/api/admin/finance?id=${ex.id}`, { method: 'DELETE' }); load(); }} className="p-1 text-red-600 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button></td>
              </tr>
            ))}
            {expenses.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-slate-400">No expenses logged yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
