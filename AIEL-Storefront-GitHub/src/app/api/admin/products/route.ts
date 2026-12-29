import { NextRequest, NextResponse } from 'next/server';
import { requireOwnerApi } from '@/lib/auth/owner';
import { createClient } from '@/lib/supabase/server';

export async function GET(req: NextRequest) {
  const auth = await requireOwnerApi();
  if ('error' in auth) return auth.error;

  const supabase = await createClient();
  const q = (req.nextUrl.searchParams.get('q') || '').trim().toLowerCase();
  const cat = req.nextUrl.searchParams.get('category') || '';

  let query = supabase.from('products').select('*, product_variants(*)').order('created_at', { ascending: false });
  if (cat) query = query.eq('category', cat);
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const filtered = q
    ? (data || []).filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
      )
    : data || [];

  return NextResponse.json({ products: filtered });
}

export async function POST(req: NextRequest) {
  const auth = await requireOwnerApi();
  if ('error' in auth) return auth.error;

  const supabase = await createClient();
  const body = await req.json();

  if (body.action === 'bulk_import' && Array.isArray(body.rows)) {
    const inserted = [];
    for (const row of body.rows) {
      const id = String(row.id || row.sku || `prod_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`)
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/g, '-');
      const payload = {
        id,
        slug: String(row.slug || id).toLowerCase(),
        sku: String(row.sku || id.toUpperCase()),
        name: String(row.name || 'Untitled Product'),
        category: String(row.category || 'Regular round-neck T-shirts'),
        description: String(row.description || ''),
        fabric_type: String(row.fabric_type || '100% Combed Cotton'),
        gsm: Number(row.gsm || 180),
        fit: String(row.fit || 'Regular'),
        fits: String(row.fits || row.fit || 'Regular').split('|').map((s: string) => s.trim()).filter(Boolean),
        colors: String(row.colors || 'Black|White').split('|').map((s: string) => s.trim()).filter(Boolean),
        sizes: String(row.sizes || 'S|M|L|XL|XXL').split('|').map((s: string) => s.trim()).filter(Boolean),
        purchase_cost: Number(row.purchase_cost || 0),
        selling_price: Number(row.selling_price || 499),
        discount_price: row.discount_price ? Number(row.discount_price) : null,
        hsn_code: String(row.hsn_code || '6109'),
        gst_rate: Number(row.gst_rate ?? 5),
        status: ['draft', 'published', 'unpublished', 'archived'].includes(row.status) ? row.status : 'published',
      };
      const { data: upserted } = await supabase.from('products').upsert(payload, { onConflict: 'id' }).select().single();
      if (upserted) inserted.push(upserted);
    }
    await supabase.from('audit_logs').insert({
      actor_id: auth.owner.userId,
      action: 'bulk_import_products',
      entity_type: 'products',
      details: { count: inserted.length },
    });
    return NextResponse.json({ imported: inserted.length });
  }

  if (body.action === 'duplicate' && body.id) {
    const { data: orig } = await supabase.from('products').select('*').eq('id', body.id).single();
    if (!orig) return NextResponse.json({ error: 'Product not found' }, { status: 404 });
    const suffix = Date.now().toString(36).slice(-4);
    const copy = {
      ...orig,
      id: `${orig.id}-copy-${suffix}`,
      slug: `${orig.slug}-copy-${suffix}`,
      sku: `${orig.sku}-COPY-${suffix.toUpperCase()}`,
      name: `${orig.name} (Copy)`,
      status: 'draft',
      tier_index: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    const { data: created, error } = await supabase.from('products').insert(copy).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ product: created });
  }

  const id = String(body.id || body.slug || body.name || `prod-${Date.now()}`)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-');

  const fits: string[] = Array.isArray(body.fits) && body.fits.length ? body.fits : [body.fit || 'Regular'];
  const colors: string[] = Array.isArray(body.colors) && body.colors.length ? body.colors : ['Black', 'White'];
  const sizes: string[] = Array.isArray(body.sizes) && body.sizes.length ? body.sizes : ['S', 'M', 'L', 'XL', 'XXL'];

  const record = {
    id,
    slug: String(body.slug || id).trim().toLowerCase(),
    sku: String(body.sku || id.toUpperCase()).trim(),
    name: String(body.name || '').trim(),
    category: body.category,
    description: String(body.description || ''),
    print_label: String(body.print_label || 'A4 print'),
    format: String(body.format || 'A4'),
    dimensions_cm: String(body.dimensions_cm || '21 × 29.7 cm'),
    fabric_type: String(body.fabric_type || '100% Combed Cotton'),
    gsm: Number(body.gsm || 180),
    fit: String(body.fit || fits[0] || 'Regular'),
    fits,
    colors,
    sizes,
    positions: Array.isArray(body.positions) && body.positions.length ? body.positions : ['Centre front', 'Back', 'Left chest'],
    purchase_cost: Math.max(0, Number(body.purchase_cost || 0)),
    selling_price: Math.max(0, Number(body.selling_price || 0)),
    discount_price: body.discount_price !== '' && body.discount_price != null ? Math.max(0, Number(body.discount_price)) : null,
    hsn_code: String(body.hsn_code || '6109'),
    gst_rate: Math.max(0, Number(body.gst_rate ?? 5)),
    weight_grams: Math.max(50, Number(body.weight_grams || 220)),
    images: Array.isArray(body.images) ? body.images : [],
    front_mockup_url: String(body.front_mockup_url || ''),
    back_mockup_url: String(body.back_mockup_url || ''),
    seo_title: String(body.seo_title || ''),
    seo_description: String(body.seo_description || ''),
    status: body.status || 'published',
    updated_at: new Date().toISOString(),
  };

  const { data: saved, error } = await supabase.from('products').upsert(record, { onConflict: 'id' }).select().single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  // Sync product_variants for stock tracking
  const stockQty = Math.max(0, Number(body.stock_quantity ?? 10));
  const lowThresh = Math.max(0, Number(body.low_stock_threshold ?? 5));
  const variantRows = [];
  for (const f of fits) {
    for (const c of colors) {
      for (const s of sizes) {
        const vSku = `${record.sku}-${f.slice(0, 3)}-${c.replace(/\s+/g, '')}-${s}`.toUpperCase();
        variantRows.push({
          id: vSku,
          product_id: saved.id,
          sku: vSku,
          fit: f,
          color: c,
          size: s,
          gsm: record.gsm,
          fabric_type: record.fabric_type,
          opening_stock: stockQty,
          available_stock: stockQty,
          low_stock_threshold: lowThresh,
          unit_cost: record.purchase_cost,
        });
      }
    }
  }
  if (variantRows.length) {
    await supabase.from('product_variants').upsert(variantRows, { onConflict: 'id', ignoreDuplicates: true });
  }

  await supabase.from('audit_logs').insert({
    actor_id: auth.owner.userId,
    action: 'upsert_product',
    entity_type: 'products',
    entity_id: saved.id,
  });

  return NextResponse.json({ product: saved });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireOwnerApi();
  if ('error' in auth) return auth.error;

  const supabase = await createClient();
  const body = await req.json();
  if (!body.id) return NextResponse.json({ error: 'Product id required' }, { status: 400 });

  const { data, error } = await supabase
    .from('products')
    .update({ status: body.status, updated_at: new Date().toISOString() })
    .eq('id', body.id)
    .select()
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ product: data });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireOwnerApi();
  if ('error' in auth) return auth.error;

  const supabase = await createClient();
  const id = req.nextUrl.searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });

  const { error } = await supabase.from('products').delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ deleted: true });
}
