import { NextRequest, NextResponse } from 'next/server';
import { requireOwnerApi } from '@/lib/auth/owner';
import { createClient } from '@/lib/supabase/server';

export async function GET() {
  const auth = await requireOwnerApi();
  if ('error' in auth) return auth.error;
  const supabase = await createClient();

  const [ordersRes, expensesRes, settingsRes] = await Promise.all([
    supabase.from('orders').select('*').order('created_at', { ascending: false }),
    supabase.from('expenses').select('*').order('expense_date', { ascending: false }),
    supabase.from('store_settings').select('daily_profit_target').eq('id', 1).single(),
  ]);

  const orders = (ordersRes.data || []).filter((o) => !['cancelled', 'returned', 'refunded'].includes(o.production_stage));
  const expenses = expensesRes.data || [];

  const revenueExGst = orders.reduce((s, o) => s + Number(o.taxable_amount || 0), 0);
  const grossSalesInclGst = orders.reduce((s, o) => s + Number(o.total_amount || 0), 0);
  const totalCogs = orders.reduce((s, o) => s + Number(o.cogs_amount || 0) + Number(o.printing_cost_amount || 0), 0);
  // Exclude 'purchase' expenses linked to COGS when computing operating expenses to avoid double counting
  const operatingExpenses = expenses
    .filter((e) => e.category !== 'purchase')
    .reduce((s, e) => s + Number(e.amount || 0), 0);

  const grossProfit = revenueExGst - totalCogs;
  const netProfit = grossProfit - operatingExpenses;
  const outstandingPayments = orders.reduce((s, o) => s + Math.max(0, Number(o.total_amount || 0) - Number(o.paid_amount || 0)), 0);

  return NextResponse.json({
    summary: {
      grossSalesInclGst,
      revenueExGst,
      totalCogs,
      operatingExpenses,
      grossProfit,
      netProfit,
      outstandingPayments,
      dailyProfitTarget: Number(settingsRes.data?.daily_profit_target || 4000),
    },
    expenses,
    orders,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireOwnerApi();
  if ('error' in auth) return auth.error;
  const supabase = await createClient();
  const body = await req.json();

  if (body.action === 'update_target') {
    const target = Math.max(0, Number(body.daily_profit_target || 4000));
    await supabase.from('store_settings').update({ daily_profit_target: target, updated_at: new Date().toISOString() }).eq('id', 1);
    return NextResponse.json({ ok: true });
  }

  const { data, error } = await supabase
    .from('expenses')
    .insert({
      category: body.category,
      title: String(body.title || 'Studio Expense'),
      amount: Math.max(0, Number(body.amount || 0)),
      expense_date: body.expense_date || new Date().toISOString().slice(0, 10),
      vendor_name: String(body.vendor_name || ''),
      notes: String(body.notes || ''),
      order_id: body.order_id || null,
    })
    .select()
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ expense: data });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireOwnerApi();
  if ('error' in auth) return auth.error;
  const supabase = await createClient();
  const id = req.nextUrl.searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });
  await supabase.from('expenses').delete().eq('id', id);
  return NextResponse.json({ deleted: true });
}
