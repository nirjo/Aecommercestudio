import { NextRequest, NextResponse } from 'next/server';
import { requireOwnerApi } from '@/lib/auth/owner';
import { createClient } from '@/lib/supabase/server';

export async function GET() {
  const auth = await requireOwnerApi();
  if ('error' in auth) return auth.error;
  const supabase = await createClient();

  const [logsRes, auditRes, settingsRes, pincodesRes, paymentsRes] = await Promise.all([
    supabase.from('admin_login_logs').select('*').order('created_at', { ascending: false }).limit(50),
    supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(50),
    supabase.from('store_settings').select('*').eq('id', 1).single(),
    supabase.from('pincodes').select('*').order('pincode'),
    supabase.from('payments').select('*, orders(order_number, customer_name)').order('paid_at', { ascending: false }).limit(50),
  ]);

  return NextResponse.json({
    loginLogs: logsRes.data || [],
    auditLogs: auditRes.data || [],
    settings: settingsRes.data || null,
    pincodes: pincodesRes.data || [],
    payments: paymentsRes.data || [],
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireOwnerApi();
  if ('error' in auth) return auth.error;
  const supabase = await createClient();
  const body = await req.json();

  if (body.action === 'save_config') {
    const { payment_methods_config, integrations_config, courier_provider, free_shipping_threshold } = body;
    const { data, error } = await supabase
      .from('store_settings')
      .update({
        ...(payment_methods_config ? { payment_methods_config } : {}),
        ...(integrations_config ? { integrations_config } : {}),
        ...(courier_provider ? { courier_provider } : {}),
        ...(free_shipping_threshold != null ? { free_shipping_threshold: Number(free_shipping_threshold) } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq('id', 1)
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ settings: data });
  }

  if (body.action === 'save_pincode') {
    const p = body.pincode;
    const { data, error } = await supabase.from('pincodes').upsert(p, { onConflict: 'pincode' }).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ pincode: data });
  }

  if (body.action === 'record_payment') {
    const p = body.payment;
    const { data, error } = await supabase
      .from('payments')
      .insert({
        order_id: p.order_id,
        method: p.method,
        amount: Number(p.amount),
        status: p.status || 'captured',
        gateway_payment_id: String(p.gateway_payment_id || ''),
        verified_on_server: true,
        notes: String(p.notes || ''),
      })
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    const { data: ord } = await supabase.from('orders').select('paid_amount, total_amount').eq('id', p.order_id).single();
    if (ord) {
      const nextPaid = Number(ord.paid_amount || 0) + Number(p.amount || 0);
      await supabase
        .from('orders')
        .update({
          paid_amount: nextPaid,
          payment_status: nextPaid >= Number(ord.total_amount || 0) ? 'paid' : 'partial',
        })
        .eq('id', p.order_id);
    }
    return NextResponse.json({ payment: data });
  }

  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}
