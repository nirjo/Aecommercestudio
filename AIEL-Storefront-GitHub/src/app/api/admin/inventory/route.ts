import { NextRequest, NextResponse } from 'next/server';
import { requireOwnerApi } from '@/lib/auth/owner';
import { createClient } from '@/lib/supabase/server';

export async function GET() {
  const auth = await requireOwnerApi();
  if ('error' in auth) return auth.error;
  const supabase = await createClient();

  const [variantsRes, consumablesRes, suppliersRes, movementsRes] = await Promise.all([
    supabase.from('product_variants').select('*, products(name, category)').order('sku'),
    supabase.from('consumables').select('*').order('name'),
    supabase.from('suppliers').select('*').order('name'),
    supabase.from('stock_movements').select('*').order('created_at', { ascending: false }).limit(50),
  ]);

  return NextResponse.json({
    variants: variantsRes.data || [],
    consumables: consumablesRes.data || [],
    suppliers: suppliersRes.data || [],
    movements: movementsRes.data || [],
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireOwnerApi();
  if ('error' in auth) return auth.error;
  const supabase = await createClient();
  const body = await req.json();

  if (body.action === 'adjust_variant') {
    const { variant_id, movement_type, delta, reason, supplier_name, unit_cost } = body;
    const { data: v } = await supabase.from('product_variants').select('*').eq('id', variant_id).single();
    if (!v) return NextResponse.json({ error: 'Variant not found' }, { status: 404 });

    const d = Number(delta || 0);
    const nextAvail = Math.max(0, Number(v.available_stock) + d);
    const updates: Record<string, unknown> = {
      available_stock: nextAvail,
      updated_at: new Date().toISOString(),
    };
    if (movement_type === 'purchase' && d > 0) updates.stock_received = Number(v.stock_received) + d;
    if (movement_type === 'damage' && d < 0) updates.damaged_stock = Number(v.damaged_stock) + Math.abs(d);

    await supabase.from('product_variants').update(updates).eq('id', variant_id);
    await supabase.from('stock_movements').insert({
      variant_id,
      movement_type,
      delta: d,
      reason: String(reason || ''),
      supplier_name: String(supplier_name || ''),
      unit_cost: Number(unit_cost || v.unit_cost || 0),
      created_by: auth.owner.userId,
    });
    return NextResponse.json({ ok: true });
  }

  if (body.action === 'save_consumable') {
    const c = body.consumable;
    const { data, error } = await supabase
      .from('consumables')
      .upsert({
        ...(c.id ? { id: c.id } : {}),
        name: c.name,
        category: c.category,
        unit: c.unit || 'roll',
        stock_qty: Math.max(0, Number(c.stock_qty || 0)),
        reorder_level: Math.max(0, Number(c.reorder_level || 5)),
        unit_cost: Math.max(0, Number(c.unit_cost || 0)),
        supplier_name: String(c.supplier_name || ''),
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ consumable: data });
  }

  if (body.action === 'save_supplier') {
    const s = body.supplier;
    const { data, error } = await supabase
      .from('suppliers')
      .upsert({
        ...(s.id ? { id: s.id } : {}),
        name: s.name,
        gstin: String(s.gstin || '').toUpperCase(),
        phone: String(s.phone || ''),
        email: String(s.email || ''),
        address: String(s.address || ''),
        notes: String(s.notes || ''),
      })
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ supplier: data });
  }

  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}
