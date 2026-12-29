import { NextRequest, NextResponse } from 'next/server';
import { requireOwnerApi } from '@/lib/auth/owner';
import { createClient } from '@/lib/supabase/server';

function getDateBounds(range: string, fromParam?: string | null, toParam?: string | null) {
  const now = new Date();
  // Use Asia/Kolkata offset (+05:30)
  const istNow = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  const start = new Date(istNow);
  const end = new Date(istNow);
  end.setHours(23, 59, 59, 999);

  if (range === 'today') {
    start.setHours(0, 0, 0, 0);
  } else if (range === 'yesterday') {
    start.setDate(start.getDate() - 1);
    start.setHours(0, 0, 0, 0);
    end.setDate(end.getDate() - 1);
    end.setHours(23, 59, 59, 999);
  } else if (range === '7d') {
    start.setDate(start.getDate() - 6);
    start.setHours(0, 0, 0, 0);
  } else if (range === '30d') {
    start.setDate(start.getDate() - 29);
    start.setHours(0, 0, 0, 0);
  } else if (range === 'month') {
    start.setDate(1);
    start.setHours(0, 0, 0, 0);
  } else if (range === 'year') {
    start.setMonth(0, 1);
    start.setHours(0, 0, 0, 0);
  } else if (range === 'custom' && fromParam && toParam) {
    return { from: new Date(fromParam + 'T00:00:00+05:30'), to: new Date(toParam + 'T23:59:59+05:30') };
  } else {
    start.setDate(start.getDate() - 29);
    start.setHours(0, 0, 0, 0);
  }
  return { from: start, to: end };
}

export async function GET(req: NextRequest) {
  const auth = await requireOwnerApi();
  if ('error' in auth) return auth.error;

  const supabase = await createClient();
  const sp = req.nextUrl.searchParams;
  const range = sp.get('range') || '30d';
  const { from, to } = getDateBounds(range, sp.get('from'), sp.get('to'));

  const [ordersRes, itemsRes, expensesRes, variantsRes, customersRes, settingsRes] = await Promise.all([
    supabase.from('orders').select('*').order('created_at', { ascending: false }),
    supabase.from('order_items').select('*'),
    supabase.from('expenses').select('*').order('expense_date', { ascending: false }),
    supabase.from('product_variants').select('id, product_id, sku, color, size, available_stock, low_stock_threshold'),
    supabase.from('profiles').select('id, full_name, email, created_at').eq('role', 'customer').order('created_at', { ascending: false }),
    supabase.from('store_settings').select('daily_profit_target').eq('id', 1).single(),
  ]);

  const allOrders = ordersRes.data || [];
  const allItems = itemsRes.data || [];
  const allExpenses = expensesRes.data || [];
  const variants = variantsRes.data || [];
  const customers = customersRes.data || [];
  const dailyTarget = Number(settingsRes.data?.daily_profit_target ?? 4000);

  const todayKey = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const monthKey = todayKey.slice(0, 7);

  const activeOrders = allOrders.filter((o) => !['cancelled', 'returned', 'refunded'].includes(o.production_stage));
  const rangeOrders = allOrders.filter((o) => {
    const d = new Date(o.created_at);
    return d >= from && d <= to;
  });

  const todayOrders = activeOrders.filter((o) =>
    new Date(o.created_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) === todayKey
  );
  const monthOrders = activeOrders.filter((o) =>
    new Date(o.created_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).startsWith(monthKey)
  );

  const todayExpenses = allExpenses
    .filter((e) => String(e.expense_date) === todayKey)
    .reduce((s, e) => s + Number(e.amount || 0), 0);
  const monthExpenses = allExpenses
    .filter((e) => String(e.expense_date).startsWith(monthKey))
    .reduce((s, e) => s + Number(e.amount || 0), 0);

  const todaysRevenue = todayOrders.reduce((s, o) => s + Number(o.total_amount || 0), 0);
  const todaysExGst = todayOrders.reduce((s, o) => s + Number(o.taxable_amount || 0), 0);
  const todaysCogs = todayOrders.reduce((s, o) => s + Number(o.cogs_amount || 0) + Number(o.printing_cost_amount || 0), 0);
  const todaysNetProfit = todaysExGst - todaysCogs - todayExpenses;

  const monthlyRevenue = monthOrders.reduce((s, o) => s + Number(o.total_amount || 0), 0);
  const totalRevenueRange = rangeOrders
    .filter((o) => !['cancelled', 'returned', 'refunded'].includes(o.production_stage))
    .reduce((s, o) => s + Number(o.total_amount || 0), 0);
  const activeRangeCount = rangeOrders.filter((o) => !['cancelled', 'returned', 'refunded'].includes(o.production_stage)).length;

  const productionStages = ['artwork_received', 'designing', 'mockup_sent', 'customer_approval_pending', 'design_approved', 'dtf_printing', 'heat_press', 'quality_inspection', 'packaging'];
  const completedStages = ['delivered', 'completed'];

  const lowStockAlerts = variants.filter((v) => Number(v.available_stock) <= Number(v.low_stock_threshold));

  // Charts: daily revenue/profit series
  const dailySeriesMap = new Map<string, { date: string; revenue: number; profit: number }>();
  activeOrders.forEach((o) => {
    const d = new Date(o.created_at);
    if (d < from || d > to) return;
    const key = d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const prev = dailySeriesMap.get(key) || { date: key, revenue: 0, profit: 0 };
    const orderProfit = Number(o.taxable_amount || 0) - Number(o.cogs_amount || 0) - Number(o.printing_cost_amount || 0);
    prev.revenue = Math.round((prev.revenue + Number(o.total_amount || 0)) * 100) / 100;
    prev.profit = Math.round((prev.profit + orderProfit) * 100) / 100;
    dailySeriesMap.set(key, prev);
  });

  // Monthly bar series
  const monthlyMap = new Map<string, { month: string; sales: number; orders: number }>();
  activeOrders.forEach((o) => {
    const mKey = new Date(o.created_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).slice(0, 7);
    const prev = monthlyMap.get(mKey) || { month: mKey, sales: 0, orders: 0 };
    prev.sales += Number(o.total_amount || 0);
    prev.orders += 1;
    monthlyMap.set(mKey, prev);
  });

  // Status doughnut
  const stageCounts = new Map<string, number>();
  rangeOrders.forEach((o) => {
    stageCounts.set(o.production_stage, (stageCounts.get(o.production_stage) || 0) + 1);
  });

  // Best sellers (products, colors, sizes, packages)
  const prodStats = new Map<string, { name: string; qty: number; revenue: number }>();
  const colorStats = new Map<string, number>();
  const sizeStats = new Map<string, number>();
  const pkgStats = new Map<string, number>();
  const validOrderIds = new Set(activeOrders.map((o) => o.id));
  allItems.forEach((it) => {
    if (!validOrderIds.has(it.order_id)) return;
    const p = prodStats.get(it.product_name) || { name: it.product_name, qty: 0, revenue: 0 };
    p.qty += Number(it.qty || 0);
    p.revenue += Number(it.line_total || 0);
    prodStats.set(it.product_name, p);
    if (it.color) colorStats.set(it.color, (colorStats.get(it.color) || 0) + Number(it.qty || 0));
    if (it.size) sizeStats.set(it.size, (sizeStats.get(it.size) || 0) + Number(it.qty || 0));
    if (it.print_size) pkgStats.set(it.print_size, (pkgStats.get(it.print_size) || 0) + Number(it.qty || 0));
  });

  return NextResponse.json({
    kpis: {
      todaysRevenue,
      todaysNetProfit,
      monthlyRevenue,
      monthlyExpenses: monthExpenses,
      totalOrders: rangeOrders.length,
      newOrders: allOrders.filter((o) => o.production_stage === 'new_order').length,
      pendingOrders: allOrders.filter((o) => !completedStages.includes(o.production_stage) && !['cancelled', 'returned', 'refunded'].includes(o.production_stage)).length,
      ordersInProduction: allOrders.filter((o) => productionStages.includes(o.production_stage)).length,
      completedOrders: allOrders.filter((o) => completedStages.includes(o.production_stage)).length,
      pendingPayments: allOrders.filter((o) => ['pending', 'partial', 'cod'].includes(o.payment_status) && o.production_stage !== 'cancelled').length,
      totalCustomers: customers.length,
      lowStockProducts: lowStockAlerts.length,
      cancelledOrders: allOrders.filter((o) => o.production_stage === 'cancelled').length,
      averageOrderValue: activeRangeCount > 0 ? totalRevenueRange / activeRangeCount : 0,
    },
    dailyProfitTarget: dailyTarget,
    charts: {
      revenueProfitSeries: Array.from(dailySeriesMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
      monthlySales: Array.from(monthlyMap.values()).sort((a, b) => a.month.localeCompare(b.month)).slice(-12),
      orderStatusDistribution: Array.from(stageCounts.entries()).map(([name, value]) => ({ name, value })),
    },
    bestSellers: {
      products: Array.from(prodStats.values()).sort((a, b) => b.revenue - a.revenue).slice(0, 5),
      colors: Array.from(colorStats.entries()).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 5),
      sizes: Array.from(sizeStats.entries()).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 6),
      packages: Array.from(pkgStats.entries()).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    },
    recentOrders: allOrders.slice(0, 6),
    recentCustomers: customers.slice(0, 6),
    inventoryAlerts: lowStockAlerts.slice(0, 8),
  });
}
