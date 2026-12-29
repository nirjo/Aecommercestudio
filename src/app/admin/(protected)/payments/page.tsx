'use client';

import React, { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  IndianRupee,
  Link2,
  RotateCcw,
  Download,
  CheckCircle2,
  AlertCircle,
  Search,
  Copy,
} from 'lucide-react';

interface PaymentRow {
  id: string;
  order_id: string;
  method: string;
  amount: number;
  status: string;
  payment_type: string;
  razorpay_payment_id: string;
  razorpay_order_id: string;
  transaction_ref: string;
  gateway_fee: number;
  gateway_tax: number;
  settlement_id: string;
  settlement_status: string;
  paid_at: string;
  orders?: {
    order_number: string;
    customer_name: string;
    customer_phone: string;
    total_amount: number;
    paid_amount: number;
    remaining_balance: number;
  };
}

export default function AdminPaymentsPage() {
  const [kpis, setKpis] = useState<Record<string, number>>({});
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [refunds, setRefunds] = useState<{ id: string; razorpay_refund_id: string; amount: number; refund_type: string; reason: string; status: string; created_at: string; orders?: { order_number: string } }[]>([]);
  const [links, setLinks] = useState<{ id: string; short_url: string; amount: number; channel: string; customer_name: string; status: string }[]>([]);
  const [quotations, setQuotations] = useState<{ id: string; quotation_number: string; customer_name: string; package_name: string; estimated_price: number; quoted_price: number; status: string }[]>([]);
  const [ordersWithBal, setOrdersWithBal] = useState<{ id: string; order_number: string; customer_name: string; customer_phone: string; customer_email: string; remaining_balance: number }[]>([]);
  const [advSettings, setAdvSettings] = useState({
    advance_payment_mode: 'full',
    advance_custom_percent: 50,
    advance_fixed_amount: 500,
    cod_enabled: true,
    cash_pickup_enabled: true,
  });

  const [q, setQ] = useState('');
  const [methodFilter, setMethodFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const [linkForm, setLinkForm] = useState({ orderId: '', amount: 499, channel: 'whatsapp', customerName: '', customerPhone: '', customerEmail: '', description: 'AIEL Custom T-Shirt Order' });
  const [refundModal, setRefundModal] = useState<{ payment: PaymentRow; amount: number; reason: string; confirmed: boolean } | null>(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  async function load() {
    const qs = new URLSearchParams();
    if (q) qs.set('q', q);
    if (methodFilter) qs.set('method', methodFilter);
    if (statusFilter) qs.set('status', statusFilter);
    if (fromDate) qs.set('from', fromDate);
    if (toDate) qs.set('to', toDate);

    const res = await fetch(`/api/admin/payments?${qs.toString()}`);
    if (res.ok) {
      const d = await res.json();
      setKpis(d.kpis || {});
      setPayments(d.payments || []);
      setRefunds(d.refunds || []);
      setLinks(d.paymentLinks || []);
      setQuotations(d.quotations || []);
      setOrdersWithBal(d.ordersWithBalance || []);
      if (d.settings) setAdvSettings(d.settings);
    }
  }

  useEffect(() => { load(); }, [methodFilter, statusFilter]);

  async function createPaymentLink(e: React.FormEvent) {
    e.preventDefault();
    setMsg('');
    setErr('');
    const res = await fetch('/api/razorpay/create-payment-link', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(linkForm),
    });
    const d = await res.json();
    if (!res.ok) {
      setErr(d.error || 'Could not create payment link.');
      return;
    }
    setMsg(`Payment link created: ${d.shortUrl}`);
    load();
  }

  async function submitRefund(e: React.FormEvent) {
    e.preventDefault();
    if (!refundModal || !refundModal.confirmed) return;
    setErr('');
    const res = await fetch('/api/razorpay/refund', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        paymentId: refundModal.payment.id,
        amount: refundModal.amount,
        reason: refundModal.reason,
        confirmed: refundModal.confirmed,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setErr(d.error || 'Refund failed.');
      return;
    }
    setMsg(`Refund initiated (${d.razorpayRefundId}).`);
    setRefundModal(null);
    load();
  }

  function exportPaymentsCsv() {
    const rows = payments.map((p) => ({
      Order: p.orders?.order_number || '-',
      Customer: p.orders?.customer_name || '-',
      Method: p.method,
      Type: p.payment_type,
      Amount: p.amount,
      GatewayFee: p.gateway_fee,
      GatewayTax: p.gateway_tax,
      Status: p.status,
      RazorpayPaymentID: p.razorpay_payment_id || p.transaction_ref,
      Settlement: p.settlement_status,
      PaidAt: p.paid_at,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Payments');
    XLSX.writeFile(wb, 'aiel-razorpay-payments.csv', { bookType: 'csv' });
  }

  const inr = (n: number) => '₹' + Math.round(Number(n || 0)).toLocaleString('en-IN');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Razorpay Payments, Advances &amp; Settlements</h1>
          <p className="text-sm text-slate-500">Live transaction ledger, advance rules, payment links, quotation approvals, and refunds.</p>
        </div>
        <button type="button" onClick={exportPaymentsCsv} className="px-4 py-2 rounded-xl bg-[#101127] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
          <Download className="w-4 h-4" /> Export Payment Report (CSV)
        </button>
      </div>

      {msg && <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm flex items-center gap-2"><CheckCircle2 className="w-4 h-4 shrink-0" /><span>{msg}</span></div>}
      {err && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-900 text-sm flex items-center gap-2"><AlertCircle className="w-4 h-4 shrink-0" /><span>{err}</span></div>}

      {/* 12 KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          ["Today's Payments", kpis.todaysPayments],
          ['Monthly Collections', kpis.monthlyCollections],
          ['Total Online', kpis.totalOnline],
          ['Cash / COD', kpis.cashPayments],
          ['Advance Payments', kpis.advancePayments],
          ['Outstanding Balances', kpis.outstandingBalances],
          ['Failed Attempts', kpis.failedTransactions, true],
          ['Pending Orders', kpis.pendingPayments, true],
          ['Total Refunds', kpis.totalRefunds],
          ['Razorpay Settled', kpis.razorpaySettlements],
          ['Gateway Charges', kpis.gatewayCharges],
          ['Net Collections', kpis.netCollections],
        ].map(([label, val, isCount]) => (
          <div key={String(label)} className="rounded-2xl bg-white border border-slate-200 p-3.5">
            <div className="text-[11px] font-semibold text-slate-500 flex items-center justify-between">
              <span>{label}</span>
              <IndianRupee className="w-3.5 h-3.5 text-slate-400" />
            </div>
            <div className="text-lg font-bold mt-1">{isCount ? Number(val || 0) : inr(Number(val || 0))}</div>
          </div>
        ))}
      </div>

      {/* Advance & Payment Rules + Payment Link Generator */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 text-xs">
          <h2 className="font-bold text-sm">Advance &amp; Offline Payment Configuration</h2>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block font-semibold mb-1">Advance Mode</label>
              <select value={advSettings.advance_payment_mode} onChange={(e) => setAdvSettings({ ...advSettings, advance_payment_mode: e.target.value })} className="w-full px-3 py-2 rounded-xl border">
                <option value="full">100% Full Payment</option>
                <option value="50_percent">50% Advance Payment</option>
                <option value="custom_percent">Custom Advance %</option>
                <option value="fixed_amount">Fixed Advance Amount (₹)</option>
              </select>
            </div>
            {advSettings.advance_payment_mode === 'custom_percent' && (
              <div><label className="block font-semibold mb-1">Custom %</label><input type="number" min={1} max={99} value={advSettings.advance_custom_percent} onChange={(e) => setAdvSettings({ ...advSettings, advance_custom_percent: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border" /></div>
            )}
            {advSettings.advance_payment_mode === 'fixed_amount' && (
              <div><label className="block font-semibold mb-1">Fixed Advance (₹)</label><input type="number" min={1} value={advSettings.advance_fixed_amount} onChange={(e) => setAdvSettings({ ...advSettings, advance_fixed_amount: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border" /></div>
            )}
          </div>
          <div className="flex gap-4 pt-1">
            <label className="flex items-center gap-1.5 font-semibold"><input type="checkbox" checked={advSettings.cod_enabled} onChange={(e) => setAdvSettings({ ...advSettings, cod_enabled: e.target.checked })} /> Enable COD</label>
            <label className="flex items-center gap-1.5 font-semibold"><input type="checkbox" checked={advSettings.cash_pickup_enabled} onChange={(e) => setAdvSettings({ ...advSettings, cash_pickup_enabled: e.target.checked })} /> Enable Cash on Store Pickup</label>
          </div>
          <button
            type="button"
            onClick={async () => {
              await fetch('/api/admin/payments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'save_payment_settings', settings: advSettings }) });
              setMsg('Advance & payment rules saved.');
            }}
            className="px-4 py-2 rounded-xl bg-[#101127] text-white font-bold cursor-pointer"
          >
            Save Rules
          </button>
        </div>

        <form onSubmit={createPaymentLink} className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 text-xs">
          <div className="flex items-center gap-2">
            <Link2 className="w-4 h-4" />
            <h2 className="font-bold text-sm">Generate Razorpay Payment Link (WhatsApp / IG / Balance)</h2>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-[#F2EFFF] border border-[#D9CDFC]">
            <span className="font-semibold text-[#101127]">Direct Razorpay.me: <a href="https://razorpay.me/@aielenterprises" target="_blank" rel="noopener noreferrer" className="underline">https://razorpay.me/@aielenterprises</a></span>
            <button type="button" onClick={() => navigator.clipboard.writeText('https://razorpay.me/@aielenterprises')} className="flex items-center gap-1 underline font-bold cursor-pointer"><Copy className="w-3 h-3" /> Copy</button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={linkForm.orderId}
              onChange={(e) => {
                const o = ordersWithBal.find((x) => x.id === e.target.value);
                setLinkForm({
                  ...linkForm,
                  orderId: e.target.value,
                  ...(o ? { amount: o.remaining_balance, customerName: o.customer_name, customerPhone: o.customer_phone, customerEmail: o.customer_email, channel: 'balance' } : {}),
                });
              }}
              className="px-3 py-2 rounded-xl border"
            >
              <option value="">Standalone / Walk-in / IG</option>
              {ordersWithBal.map((o) => (
                <option key={o.id} value={o.id}>{o.order_number} (Bal: ₹{o.remaining_balance})</option>
              ))}
            </select>
            <select value={linkForm.channel} onChange={(e) => setLinkForm({ ...linkForm, channel: e.target.value })} className="px-3 py-2 rounded-xl border">
              <option value="whatsapp">WhatsApp</option>
              <option value="instagram">Instagram</option>
              <option value="walk_in">Walk-in</option>
              <option value="balance">Remaining Balance</option>
            </select>
            <input required type="number" min={1} value={linkForm.amount} onChange={(e) => setLinkForm({ ...linkForm, amount: Number(e.target.value) })} placeholder="Amount (₹)" className="px-3 py-2 rounded-xl border" />
            <input required value={linkForm.customerName} onChange={(e) => setLinkForm({ ...linkForm, customerName: e.target.value })} placeholder="Customer Name" className="px-3 py-2 rounded-xl border" />
            <input value={linkForm.customerPhone} onChange={(e) => setLinkForm({ ...linkForm, customerPhone: e.target.value })} placeholder="Phone (10 digits)" className="px-3 py-2 rounded-xl border" />
            <input value={linkForm.description} onChange={(e) => setLinkForm({ ...linkForm, description: e.target.value })} placeholder="Description" className="px-3 py-2 rounded-xl border" />
          </div>
          <button type="submit" className="px-4 py-2 rounded-xl bg-[#D6FF3C] text-[#101127] font-bold cursor-pointer">
            Create Razorpay Payment Link
          </button>
          {links.slice(0, 3).map((l) => (
            <div key={l.id} className="flex justify-between items-center p-2 rounded-lg bg-[#F6F6F9] border">
              <span><strong>₹{l.amount}</strong> ({l.channel}) · {l.status}</span>
              <button type="button" onClick={() => navigator.clipboard.writeText(l.short_url)} className="flex items-center gap-1 underline cursor-pointer"><Copy className="w-3 h-3" /> Copy URL</button>
            </div>
          ))}
        </form>
      </div>

      {/* Quotations Pending Owner Approval */}
      {quotations.length > 0 && (
        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
          <h2 className="font-bold text-sm">Customized Order Quotations (Approval Workflow)</h2>
          <div className="space-y-2 text-xs">
            {quotations.map((qt) => (
              <div key={qt.id} className="flex flex-wrap justify-between items-center gap-2 p-3 rounded-xl border">
                <div><strong>{qt.quotation_number}</strong> · {qt.customer_name} ({qt.package_name}) · Est. ₹{qt.estimated_price} · <strong>{qt.status}</strong></div>
                {qt.status !== 'approved' && (
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch('/api/admin/payments', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ action: 'approve_quotation', id: qt.id, quoted_price: qt.estimated_price, gst_amount: Math.round(qt.estimated_price * 0.05), delivery_charge: 0 }),
                      });
                      setMsg(`Quotation ${qt.quotation_number} approved for Razorpay checkout.`);
                      load();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#D6FF3C] text-[#101127] font-bold cursor-pointer"
                  >
                    Approve &amp; Unlock Payment
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Searchable Transaction Table */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap gap-2 items-center justify-between">
          <h2 className="font-bold text-sm">Transaction Ledger</h2>
          <div className="flex flex-wrap gap-2 text-xs">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && load()} placeholder="Order #, customer, txn ID..." className="pl-8 pr-3 py-1.5 rounded-lg border" />
            </div>
            <select value={methodFilter} onChange={(e) => setMethodFilter(e.target.value)} className="px-2.5 py-1.5 rounded-lg border">
              <option value="">All Methods</option>
              <option value="upi">UPI</option>
              <option value="razorpay">Razorpay</option>
              <option value="cash">Cash</option>
              <option value="cod">COD</option>
            </select>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-2.5 py-1.5 rounded-lg border">
              <option value="">All Statuses</option>
              <option value="captured">Captured</option>
              <option value="pending">Pending</option>
              <option value="failed">Failed</option>
              <option value="refunded">Refunded</option>
            </select>
            <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="px-2 py-1.5 rounded-lg border" />
            <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="px-2 py-1.5 rounded-lg border" />
            <button type="button" onClick={load} className="px-3 py-1.5 rounded-lg bg-[#101127] text-white font-semibold cursor-pointer">Apply</button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#F2EFFF] uppercase">
              <tr><th className="p-3">Order &amp; Customer</th><th className="p-3">Txn ID</th><th className="p-3">Method / Type</th><th className="p-3">Amount</th><th className="p-3">Settlement</th><th className="p-3">Actions</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className="p-3"><strong>{p.orders?.order_number || '-'}</strong><br /><span className="text-slate-500">{p.orders?.customer_name || '-'}</span></td>
                  <td className="p-3 font-mono">{p.razorpay_payment_id || p.transaction_ref || '-'}</td>
                  <td className="p-3 uppercase">{p.method} · {p.payment_type}</td>
                  <td className="p-3 font-bold">{inr(p.amount)}</td>
                  <td className="p-3">{p.settlement_status}</td>
                  <td className="p-3 flex gap-1.5">
                    {p.razorpay_payment_id && (
                      <button
                        type="button"
                        onClick={() => setRefundModal({ payment: p, amount: p.amount, reason: 'Owner initiated refund', confirmed: false })}
                        className="px-2.5 py-1 rounded-lg border text-red-700 font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" /> Refund
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {payments.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-slate-400">No transactions recorded yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {/* Explicit Confirmation Refund Modal */}
      {refundModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={submitRefund} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-bold text-base">Confirm Razorpay Refund</h3>
            <p className="text-xs text-slate-600">Payment ID: <code>{refundModal.payment.razorpay_payment_id}</code> (Max: ₹{refundModal.payment.amount})</p>
            <div>
              <label className="block text-xs font-semibold mb-1">Refund Amount (INR)</label>
              <input type="number" min={1} max={refundModal.payment.amount} required value={refundModal.amount} onChange={(e) => setRefundModal({ ...refundModal, amount: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Reason</label>
              <input required value={refundModal.reason} onChange={(e) => setRefundModal({ ...refundModal, reason: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
            </div>
            <label className="flex items-start gap-2 text-xs font-semibold text-red-700">
              <input type="checkbox" checked={refundModal.confirmed} onChange={(e) => setRefundModal({ ...refundModal, confirmed: e.target.checked })} />
              <span>I confirm initiating this Razorpay refund (irreversible).</span>
            </label>
            <div className="flex gap-2 justify-end">
              <button type="button" onClick={() => setRefundModal(null)} className="px-4 py-2 rounded-xl border text-xs font-semibold">Cancel</button>
              <button type="submit" disabled={!refundModal.confirmed} className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold disabled:opacity-50 cursor-pointer">Process Refund</button>
            </div>
          </form>
        </div>
      )}

      {refunds.length > 0 && (
        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-2">
          <h2 className="font-bold text-sm">Refund History</h2>
          <div className="space-y-1.5 text-xs">
            {refunds.map((r) => (
              <div key={r.id} className="flex justify-between p-2.5 rounded-xl border">
                <span><strong>{r.orders?.order_number}</strong> · {r.razorpay_refund_id} · {r.refund_type} · {r.reason}</span>
                <span><strong>₹{r.amount}</strong> ({r.status})</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
