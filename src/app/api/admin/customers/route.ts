import { NextRequest, NextResponse } from 'next/server';
import { requireOwnerApi } from '@/lib/auth/owner';
import { createClient } from '@/lib/supabase/server';

export async function GET() {
  const auth = await requireOwnerApi();
  if ('error' in auth) return auth.error;
  const supabase = await createClient();

  const [profilesRes, ordersRes, addressesRes] = await Promise.all([
    supabase.from('profiles').select('*').eq('role', 'customer').order('created_at', { ascending: false }),
    supabase.from('orders').select('id, customer_id, customer_email, total_amount, paid_amount, production_stage, created_at'),
    supabase.from('addresses').select('*'),
  ]);

  const orders = ordersRes.data || [];
  const addresses = addressesRes.data || [];
  const customers = (profilesRes.data || []).map((c) => {
    const custOrders = orders.filter((o) => o.customer_id === c.id || (o.customer_email && o.customer_email === c.email));
    const totalSpent = custOrders
      .filter((o) => o.production_stage !== 'cancelled')
      .reduce((s, o) => s + Number(o.total_amount || 0), 0);
    const outstanding = custOrders
      .filter((o) => o.production_stage !== 'cancelled')
      .reduce((s, o) => s + Math.max(0, Number(o.total_amount || 0) - Number(o.paid_amount || 0)), 0);
    return {
      ...c,
      orderCount: custOrders.length,
      totalSpent,
      outstanding,
      isRepeat: custOrders.length > 1,
      addresses: addresses.filter((a) => a.user_id === c.id),
    };
  });

  return NextResponse.json({ customers });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireOwnerApi();
  if ('error' in auth) return auth.error;
  const supabase = await createClient();
  const body = await req.json();
  if (!body.id) return NextResponse.json({ error: 'Customer id required' }, { status: 400 });

  const { data, error } = await supabase
    .from('profiles')
    .update({
      is_corporate: Boolean(body.is_corporate),
      notes: String(body.notes || ''),
      updated_at: new Date().toISOString(),
    })
    .eq('id', body.id)
    .select()
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ customer: data });
}
