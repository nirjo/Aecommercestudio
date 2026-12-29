'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  IndianRupee,
  TrendingUp,
  ShoppingBag,
  Clock,
  Hammer,
  CheckCircle2,
  AlertTriangle,
  Users,
  XCircle,
  Target,
  Calendar,
} from 'lucide-react';

interface OverviewResponse {
  kpis: {
    todaysRevenue: number;
    todaysNetProfit: number;
    monthlyRevenue: number;
    monthlyExpenses: number;
    totalOrders: number;
    newOrders: number;
    pendingOrders: number;
    ordersInProduction: number;
    completedOrders: number;
    pendingPayments: number;
    totalCustomers: number;
    lowStockProducts: number;
    cancelledOrders: number;
    averageOrderValue: number;
  };
  dailyProfitTarget: number;
  charts: {
    revenueProfitSeries: { date: string; revenue: number; profit: number }[];
    monthlySales: { month: string; sales: number; orders: number }[];
    orderStatusDistribution: { name: string; value: number }[];
  };
  bestSellers: {
    products: { name: string; qty: number; revenue: number }[];
    colors: { name: string; count: number }[];
    sizes: { name: string; count: number }[];
    packages: { name: string; count: number }[];
  };
  recentOrders: { id: string; order_number: string; customer_name: string; total_amount: number; production_stage: string; created_at: string }[];
  recentCustomers: { id: string; full_name: string; email: string; created_at: string }[];
  inventoryAlerts: { id: string; sku: string; color: string; size: string; available_stock: number; low_stock_threshold: number }[];
}

const DOUGHNUT_COLORS = ['#101127', '#D6FF3C', '#D9CDFC', '#6445a6', '#22c55e', '#f59e0b', '#ef4444'];
const inr = (n: number) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });

export default function AdminDashboardPage() {
  const [range, setRange] = useState('30d');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ range });
      if (range === 'custom' && customFrom && customTo) {
        qs.set('from', customFrom);
        qs.set('to', customTo);
      }
      const res = await fetch(`/api/admin/overview?${qs.toString()}`);
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, [range, customFrom, customTo]);

  useEffect(() => {
    if (range !== 'custom' || (customFrom && customTo)) {
      loadData();
    }
  }, [range, customFrom, customTo, loadData]);

  const k = data?.kpis;
  const target = data?.dailyProfitTarget || 4000;
  const pct = k ? Math.min(100, Math.max(0, Math.round((k.todaysNetProfit / target) * 100))) : 0;

  const kpiCards = k
    ? [
        { label: "Today's Revenue", value: inr(k.todaysRevenue), icon: IndianRupee, accent: 'bg-[#D6FF3C] text-[#101127]' },
        { label: "Today's Net Profit", value: inr(k.todaysNetProfit), icon: TrendingUp, accent: 'bg-[#101127] text-[#D6FF3C]' },
        { label: 'Monthly Revenue', value: inr(k.monthlyRevenue), icon: IndianRupee, accent: 'bg-[#D9CDFC] text-[#101127]' },
        { label: 'Monthly Expenses', value: inr(k.monthlyExpenses), icon: IndianRupee, accent: 'bg-slate-100 text-[#101127]' },
        { label: 'Total Orders', value: k.totalOrders, icon: ShoppingBag, accent: 'bg-slate-100 text-[#101127]' },
        { label: 'New Orders', value: k.newOrders, icon: ShoppingBag, accent: 'bg-[#D6FF3C] text-[#101127]' },
        { label: 'Pending Orders', value: k.pendingOrders, icon: Clock, accent: 'bg-amber-100 text-amber-900' },
        { label: 'In Production', value: k.ordersInProduction, icon: Hammer, accent: 'bg-[#D9CDFC] text-[#101127]' },
        { label: 'Completed Orders', value: k.completedOrders, icon: CheckCircle2, accent: 'bg-emerald-100 text-emerald-900' },
        { label: 'Pending Payments', value: k.pendingPayments, icon: Clock, accent: 'bg-amber-100 text-amber-900' },
        { label: 'Total Customers', value: k.totalCustomers, icon: Users, accent: 'bg-slate-100 text-[#101127]' },
        { label: 'Low-Stock SKUs', value: k.lowStockProducts, icon: AlertTriangle, accent: k.lowStockProducts > 0 ? 'bg-red-100 text-red-900' : 'bg-slate-100 text-[#101127]' },
        { label: 'Cancelled Orders', value: k.cancelledOrders, icon: XCircle, accent: 'bg-slate-100 text-slate-700' },
        { label: 'Avg Order Value', value: inr(k.averageOrderValue), icon: TrendingUp, accent: 'bg-slate-100 text-[#101127]' },
      ]
    : [];

  return (
    <div className="space-y-6">
      {/* Top Title + Date Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Studio Overview</h1>
          <p className="text-sm text-slate-500">Live production, revenue, inventory, and profitability metrics from Supabase.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Calendar className="w-4 h-4 text-slate-400" />
          {[
            ['today', 'Today'],
            ['yesterday', 'Yesterday'],
            ['7d', 'Last 7 Days'],
            ['30d', 'Last 30 Days'],
            ['month', 'This Month'],
            ['year', 'This Year'],
            ['custom', 'Custom'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setRange(key)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
                range === key
                  ? 'bg-[#101127] text-white border-[#101127]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {label}
            </button>
          ))}
          {range === 'custom' && (
            <div className="flex items-center gap-1.5">
              <input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} className="px-2 py-1 rounded-lg border text-xs bg-white" />
              <span className="text-xs text-slate-400">to</span>
              <input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} className="px-2 py-1 rounded-lg border text-xs bg-white" />
            </div>
          )}
        </div>
      </div>

      {/* Daily Net Profit Target Card */}
      <div className="rounded-2xl bg-[#101127] text-white p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#D6FF3C] text-[#101127] flex items-center justify-center shrink-0">
            <Target className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs uppercase tracking-wider text-[#D9CDFC] font-semibold">Daily Net Profit Target</div>
            <div className="text-xl font-bold mt-0.5">
              {k ? inr(k.todaysNetProfit) : '₹0'} <span className="text-sm font-normal text-slate-300">/ {inr(target)} ({pct}%)</span>
            </div>
          </div>
        </div>
        <div className="flex-1 max-w-md w-full">
          <div className="h-3 rounded-full bg-white/15 overflow-hidden">
            <div className="h-full bg-[#D6FF3C] rounded-full transition-all duration-500" style={{ width: `${pct}%` }} />
          </div>
          <div className="flex justify-between text-[11px] text-slate-300 mt-1.5">
            <span>Net Profit = Ex-GST Revenue − COGS − Expenses</span>
            <Link href="/admin/finance" className="text-[#D6FF3C] underline">Edit target</Link>
          </div>
        </div>
      </div>

      {/* KPI Grid */}
      {loading && !data ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
          {Array.from({ length: 14 }).map((_, i) => (
            <div key={i} className="h-24 rounded-2xl bg-white border border-slate-200 animate-pulse p-4" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-7 gap-3">
          {kpiCards.map((c) => {
            const Icon = c.icon;
            return (
              <div key={c.label} className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-[11px] font-semibold text-slate-500 leading-tight">{c.label}</span>
                  <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${c.accent}`}>
                    <Icon className="w-3.5 h-3.5" />
                  </span>
                </div>
                <div className="text-lg font-bold text-[#101127]">{c.value}</div>
              </div>
            );
          })}
        </div>
      )}

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 rounded-2xl bg-white border border-slate-200 p-5 shadow-xs">
          <h2 className="text-sm font-bold text-[#101127] mb-4">Revenue &amp; Net Profit Trend</h2>
          {data?.charts.revenueProfitSeries.length ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.charts.revenueProfitSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eee" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="revenue" stroke="#101127" strokeWidth={2.5} name="Revenue (₹)" />
                  <Line type="monotone" dataKey="profit" stroke="#6445a6" strokeWidth={2.5} name="Profit (₹)" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-64 flex items-center justify-center text-sm text-slate-400">
              No recorded orders in this date range yet.
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs">
          <h2 className="text-sm font-bold text-[#101127] mb-4">Order Status Breakdown</h2>
          {data?.charts.orderStatusDistribution.length ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={data.charts.orderStatusDistribution} dataKey="value" nameKey="name" innerRadius={52} outerRadius={84} paddingAngle={3}>
                    {data.charts.orderStatusDistribution.map((_, idx) => (
                      <Cell key={idx} fill={DOUGHNUT_COLORS[idx % DOUGHNUT_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-64 flex items-center justify-center text-sm text-slate-400">No orders to chart yet.</div>
          )}
        </div>
      </div>

      {/* Monthly Sales + Best Sellers */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs">
          <h2 className="text-sm font-bold text-[#101127] mb-4">Monthly Sales</h2>
          {data?.charts.monthlySales.length ? (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.charts.monthlySales}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eee" />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="sales" fill="#101127" radius={[6, 6, 0, 0]} name="Sales (₹)" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-56 flex items-center justify-center text-sm text-slate-400">No monthly sales recorded yet.</div>
          )}
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
          <h2 className="text-sm font-bold text-[#101127]">Best-Selling Products &amp; Packages</h2>
          <div className="space-y-2 text-sm">
            {data?.bestSellers.products.length ? (
              data.bestSellers.products.map((p) => (
                <div key={p.name} className="flex justify-between items-center py-1.5 border-b border-slate-100 last:border-0">
                  <span className="font-medium">{p.name}</span>
                  <span className="text-xs text-slate-600">{p.qty} pcs · <strong>{inr(p.revenue)}</strong></span>
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-400">No product sales recorded yet.</p>
            )}
          </div>
          <div className="pt-2 border-t border-slate-100">
            <div className="text-xs font-semibold text-slate-500 mb-1.5">Popular Print Sizes</div>
            <div className="flex flex-wrap gap-1.5">
              {data?.bestSellers.packages.length ? (
                data.bestSellers.packages.map((pk) => (
                  <span key={pk.name} className="px-2.5 py-1 rounded-full bg-[#F2EFFF] text-[#101127] text-xs font-semibold">
                    {pk.name}: {pk.count}
                  </span>
                ))
              ) : (
                <span className="text-xs text-slate-400">—</span>
              )}
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
          <h2 className="text-sm font-bold text-[#101127]">Top Colours &amp; Sizes</h2>
          <div>
            <div className="text-xs font-semibold text-slate-500 mb-1.5">Colours</div>
            <div className="flex flex-wrap gap-1.5">
              {data?.bestSellers.colors.length ? (
                data.bestSellers.colors.map((c) => (
                  <span key={c.name} className="px-2.5 py-1 rounded-full bg-slate-100 text-xs font-medium">{c.name} ({c.count})</span>
                ))
              ) : (
                <span className="text-xs text-slate-400">No data yet</span>
              )}
            </div>
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-500 mb-1.5">Sizes</div>
            <div className="flex flex-wrap gap-1.5">
              {data?.bestSellers.sizes.length ? (
                data.bestSellers.sizes.map((s) => (
                  <span key={s.name} className="px-2.5 py-1 rounded-full bg-[#D6FF3C] text-[#101127] text-xs font-bold">{s.name}: {s.count}</span>
                ))
              ) : (
                <span className="text-xs text-slate-400">No data yet</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Recent Orders, Recent Customer Activity, Inventory Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs">
          <div className="flex justify-between items-center mb-3">
            <h2 className="text-sm font-bold">Recent Orders</h2>
            <Link href="/admin/orders" className="text-xs font-semibold text-[#6445a6] underline">Manage all</Link>
          </div>
          <div className="space-y-2.5 text-sm">
            {data?.recentOrders.length ? (
              data.recentOrders.map((o) => (
                <div key={o.id} className="flex justify-between items-center py-1.5 border-b border-slate-100 last:border-0">
                  <div>
                    <div className="font-semibold text-xs">{o.order_number}</div>
                    <div className="text-[11px] text-slate-500">{o.customer_name || 'Customer'}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-xs">{inr(o.total_amount)}</div>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#F2EFFF] text-[#101127]">{o.production_stage.replace(/_/g, ' ')}</span>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-400 py-4">No orders placed yet.</p>
            )}
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs">
          <div className="flex justify-between items-center mb-3">
            <h2 className="text-sm font-bold">Recent Customer Activity</h2>
            <Link href="/admin/customers" className="text-xs font-semibold text-[#6445a6] underline">View CRM</Link>
          </div>
          <div className="space-y-2.5 text-sm">
            {data?.recentCustomers.length ? (
              data.recentCustomers.map((c) => (
                <div key={c.id} className="flex justify-between items-center py-1.5 border-b border-slate-100 last:border-0">
                  <div>
                    <div className="font-semibold text-xs">{c.full_name || 'Customer'}</div>
                    <div className="text-[11px] text-slate-500">{c.email}</div>
                  </div>
                  <span className="text-[11px] text-slate-400">{new Date(c.created_at).toLocaleDateString('en-IN')}</span>
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-400 py-4">No registered customers yet.</p>
            )}
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs">
          <div className="flex justify-between items-center mb-3">
            <h2 className="text-sm font-bold">Inventory Alerts</h2>
            <Link href="/admin/inventory" className="text-xs font-semibold text-[#6445a6] underline">Open stock</Link>
          </div>
          <div className="space-y-2.5 text-sm">
            {data?.inventoryAlerts.length ? (
              data.inventoryAlerts.map((v) => (
                <div key={v.id} className="flex justify-between items-center py-1.5 border-b border-slate-100 last:border-0">
                  <div>
                    <div className="font-mono text-xs font-semibold">{v.sku}</div>
                    <div className="text-[11px] text-slate-500">{v.color} · {v.size}</div>
                  </div>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-800">{v.available_stock} left</span>
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-400 py-4">No low-stock alerts.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
