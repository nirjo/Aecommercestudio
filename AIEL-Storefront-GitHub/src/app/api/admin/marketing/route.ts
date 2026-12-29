import { NextRequest, NextResponse } from 'next/server';
import { requireOwnerApi } from '@/lib/auth/owner';
import { createClient } from '@/lib/supabase/server';

export async function GET() {
  const auth = await requireOwnerApi();
  if ('error' in auth) return auth.error;
  const supabase = await createClient();

  const [couponsRes, reviewsRes, templatesRes] = await Promise.all([
    supabase.from('coupons').select('*').order('created_at', { ascending: false }),
    supabase.from('reviews').select('*, products(name)').order('created_at', { ascending: false }),
    supabase.from('notification_templates').select('*').order('channel'),
  ]);

  return NextResponse.json({
    coupons: couponsRes.data || [],
    reviews: reviewsRes.data || [],
    templates: templatesRes.data || [],
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireOwnerApi();
  if ('error' in auth) return auth.error;
  const supabase = await createClient();
  const body = await req.json();

  if (body.action === 'save_coupon') {
    const c = body.coupon;
    const { data, error } = await supabase
      .from('coupons')
      .upsert({
        ...(c.id ? { id: c.id } : {}),
        code: String(c.code || '').toUpperCase().trim(),
        offer_category: c.offer_category || 'coupon',
        type: c.type || 'percentage',
        value: Number(c.value || 0),
        min_order_value: Number(c.min_order_value || 0),
        max_discount: c.max_discount ? Number(c.max_discount) : null,
        expires_at: c.expires_at || null,
        usage_limit: c.usage_limit ? Number(c.usage_limit) : null,
        per_user_limit: Number(c.per_user_limit || 1),
        active: c.active !== false,
      })
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ coupon: data });
  }

  if (body.action === 'moderate_review') {
    const { id, status } = body;
    if (status === 'delete') {
      await supabase.from('reviews').delete().eq('id', id);
      return NextResponse.json({ deleted: true });
    }
    const { data, error } = await supabase.from('reviews').update({ status }).eq('id', id).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ review: data });
  }

  if (body.action === 'save_template') {
    const t = body.template;
    const { data, error } = await supabase
      .from('notification_templates')
      .upsert({
        ...(t.id ? { id: t.id } : {}),
        channel: t.channel,
        event_key: t.event_key,
        name: t.name,
        body_template: t.body_template,
        enabled: Boolean(t.enabled),
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ template: data });
  }

  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireOwnerApi();
  if ('error' in auth) return auth.error;
  const supabase = await createClient();
  const id = req.nextUrl.searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });
  await supabase.from('coupons').delete().eq('id', id);
  return NextResponse.json({ deleted: true });
}
