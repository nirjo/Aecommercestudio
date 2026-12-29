import { NextRequest, NextResponse } from 'next/server';
import { requireOwnerApi } from '@/lib/auth/owner';
import { createClient } from '@/lib/supabase/server';

export async function GET() {
  const auth = await requireOwnerApi();
  if ('error' in auth) return auth.error;
  const supabase = await createClient();

  const [pkgRes, cfgRes] = await Promise.all([
    supabase.from('customization_packages').select('*').order('sort_order'),
    supabase.from('pricing_config').select('*').eq('id', 1).single(),
  ]);
  return NextResponse.json({
    packages: pkgRes.data || [],
    pricing: cfgRes.data || null,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireOwnerApi();
  if ('error' in auth) return auth.error;
  const supabase = await createClient();
  const body = await req.json();

  if (body.action === 'save_package') {
    const pkg = body.package;
    const { data, error } = await supabase
      .from('customization_packages')
      .upsert({
        id: pkg.id,
        name: pkg.name,
        starting_price: Number(pkg.starting_price),
        print_size: pkg.print_size,
        dimensions_cm: pkg.dimensions_cm,
        description: pkg.description,
        includes_chest_logo: Boolean(pkg.includes_chest_logo),
        sort_order: Number(pkg.sort_order || 1),
        active: pkg.active !== false,
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ package: data });
  }

  if (body.action === 'save_pricing') {
    const p = body.pricing;
    const { data, error } = await supabase
      .from('pricing_config')
      .upsert({
        id: 1,
        printing_charges: p.printing_charges,
        design_charges: p.design_charges,
        addon_charges: p.addon_charges,
        bulk_discounts: p.bulk_discounts,
        dtf_cost_params: p.dtf_cost_params,
        min_order_qty: Number(p.min_order_qty || 1),
        gst_rate_default: Number(p.gst_rate_default ?? 5),
        delivery_base_charge: Number(p.delivery_base_charge ?? 49),
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ pricing: data });
  }

  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}
