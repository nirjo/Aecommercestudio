import { NextRequest, NextResponse } from 'next/server';
import { requireOwnerApi } from '@/lib/auth/owner';
import { createAdminServiceClient } from '@/lib/supabase/server';

export async function GET(req: NextRequest) {
  const auth = await requireOwnerApi();
  if ('error' in auth) return auth.error;

  const adminDb = createAdminServiceClient();
  if (!adminDb) {
    return NextResponse.json({ error: 'Database service unavailable' }, { status: 503 });
  }

  const sp = req.nextUrl.searchParams;
  const q = (sp.get('q') || '').trim().toLowerCase();
  const methodFilter = sp.get('method') || '';
  const statusFilter = sp.get('status') || '';
  const fromDate = sp.get('from') || '';
  const toDate = sp.get('to') || '';

  const [paymentsRes, attemptsRes, ordersRes, refundsRes, linksRes, quotationsRes, settingsRes] = await Promise.all([
    adminDb.from('payments').select('*, orders(order_number, customer_name, customer_phone, total_amount, paid_amount, remaining_balance)').order('paid_at', { ascending: false }),
    adminDb.from('payment_attempts').select('*, orders(order_number, customer_name)').order('created_at', { ascending: false }).limit(100),
    adminDb.from('orders').select('id, order_number, customer_name, customer_phone, customer_email, total_amount, paid_amount, remaining_balance, payment_status').order('created_at', { ascending: false }),
    adminDb.from('refunds').select('*, orders(order_number, customer_name)').order('created_at', { ascending: false }),
    adminDb.from('payment_links').select('*').order('created_at', { ascending: false }),
    adminDb.from('quotations').select('*').order('created_at', { ascending: false }),
    adminDb.from('store_settings').select('advance_payment_mode, advance_custom_percent, advance_fixed_amount, cod_enabled, cash_pickup_enabled, razorpay_mode').eq('id', 1).single(),
  ]);

  const payments = paymentsRes.data || [];
  const attempts = attemptsRes.data || [];
  const orders = ordersRes.data || [];
  const refunds = refundsRes.data || [];

  const todayKey = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const monthKey = todayKey.slice(0, 7);

  const captured = payments.filter((p) => p.status === 'captured');
  const todaysPayments = captured
    .filter((p) => new Date(p.paid_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) === todayKey)
    .reduce((s, p) => s + Number(p.amount || 0), 0);
  const monthlyCollections = captured
    .filter((p) => new Date(p.paid_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).startsWith(monthKey))
    .reduce((s, p) => s + Number(p.amount || 0), 0);
  const totalOnline = captured
    .filter((p) => p.method !== 'cash' && p.method !== 'cod')
    .reduce((s, p) => s + Number(p.amount || 0), 0);
  const cashPayments = captured
    .filter((p) => p.method === 'cash' || p.method === 'cod')
    .reduce((s, p) => s + Number(p.amount || 0), 0);
  const advancePayments = captured
    .filter((p) => p.payment_type === 'advance')
    .reduce((s, p) => s + Number(p.amount || 0), 0);
  const outstandingBalances = orders.reduce((s, o) => s + Math.max(0, Number(o.remaining_balance || 0)), 0);
  const failedTransactions = attempts.filter((a) => a.status === 'failed').length;
  const pendingPayments = orders.filter((o) => ['pending', 'partial', 'cod'].includes(o.payment_status)).length;
  const totalRefunds = refunds.filter((r) => r.status !== 'failed').reduce((s, r) => s + Number(r.amount || 0), 0);
  const razorpaySettlements = captured
    .filter((p) => p.settlement_status === 'settled')
    .reduce((s, p) => s + Number(p.amount || 0), 0);
  const gatewayCharges = captured.reduce((s, p) => s + Number(p.gateway_fee || 0) + Number(p.gateway_tax || 0), 0);
  const netCollections = Math.max(0, totalOnline + cashPayments - totalRefunds - gatewayCharges);

  const filteredPayments = payments.filter((p) => {
    if (methodFilter && p.method !== methodFilter) return false;
    if (statusFilter && p.status !== statusFilter) return false;
    if (fromDate && String(p.paid_at).slice(0, 10) < fromDate) return false;
    if (toDate && String(p.paid_at).slice(0, 10) > toDate) return false;
    if (q) {
      const ordNum = (p.orders?.order_number || '').toLowerCase();
      const custName = (p.orders?.customer_name || '').toLowerCase();
      const txId = (p.razorpay_payment_id || p.transaction_ref || '').toLowerCase();
      if (!ordNum.includes(q) && !custName.includes(q) && !txId.includes(q)) return false;
    }
    return true;
  });

  return NextResponse.json({
    kpis: {
      todaysPayments,
      monthlyCollections,
      totalOnline,
      cashPayments,
      advancePayments,
      outstandingBalances,
      failedTransactions,
      pendingPayments,
      totalRefunds,
      razorpaySettlements,
      gatewayCharges,
      netCollections,
    },
    payments: filteredPayments,
    refunds,
    paymentLinks: linksRes.data || [],
    quotations: quotationsRes.data || [],
    ordersWithBalance: orders.filter((o) => Number(o.remaining_balance || 0) > 0),
    settings: settingsRes.data || null,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireOwnerApi();
  if ('error' in auth) return auth.error;

  const adminDb = createAdminServiceClient();
  if (!adminDb) {
    return NextResponse.json({ error: 'Database service unavailable' }, { status: 503 });
  }

  const body = await req.json();

  if (body.action === 'save_payment_settings') {
    const s = body.settings || {};
    const { data, error } = await adminDb
      .from('store_settings')
      .update({
        advance_payment_mode: s.advance_payment_mode,
        advance_custom_percent: Number(s.advance_custom_percent ?? 50),
        advance_fixed_amount: Number(s.advance_fixed_amount ?? 500),
        cod_enabled: Boolean(s.cod_enabled),
        cash_pickup_enabled: Boolean(s.cash_pickup_enabled),
        updated_at: new Date().toISOString(),
      })
      .eq('id', 1)
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ settings: data });
  }

  if (body.action === 'approve_quotation') {
    const { id, quoted_price, delivery_charge, gst_amount, mockup_url } = body;
    const qp = Number(quoted_price || 0);
    const del = Number(delivery_charge || 0);
    const gst = Number(gst_amount || 0);
    const finalTotal = Math.round((qp + del + gst) * 100) / 100;

    const { data: q, error } = await adminDb
      .from('quotations')
      .update({
        quoted_price: qp,
        delivery_charge: del,
        gst_amount: gst,
        final_total: finalTotal,
        mockup_url: String(mockup_url || ''),
        status: 'approved',
        approved_by_owner_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();
    if (error || !q) return NextResponse.json({ error: error?.message || 'Quotation not found' }, { status: 400 });

    if (q.order_id) {
      await adminDb
        .from('orders')
        .update({
          quotation_status: 'approved',
          production_stage: 'design_approved',
          total_amount: finalTotal,
          remaining_balance: finalTotal,
          updated_at: new Date().toISOString(),
        })
        .eq('id', q.order_id);
    }
    return NextResponse.json({ quotation: q });
  }

  if (body.action === 'reconcile_settlement') {
    const { paymentId, settlementId } = body;
    await adminDb
      .from('payments')
      .update({ settlement_id: String(settlementId || ''), settlement_status: 'settled' })
      .eq('id', paymentId);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}
