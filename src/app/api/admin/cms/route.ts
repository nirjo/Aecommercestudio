import { NextRequest, NextResponse } from 'next/server';
import { requireOwnerApi } from '@/lib/auth/owner';
import { createClient } from '@/lib/supabase/server';

export async function GET() {
  const auth = await requireOwnerApi();
  if ('error' in auth) return auth.error;

  const supabase = await createClient();
  const [slidesRes, cmsRes, settingsRes] = await Promise.all([
    supabase.from('carousel_slides').select('*').order('sort_order', { ascending: true }),
    supabase.from('cms_sections').select('*').order('key'),
    supabase.from('store_settings').select('carousel_autoplay_ms').eq('id', 1).single(),
  ]);

  return NextResponse.json({
    slides: slidesRes.data || [],
    sections: cmsRes.data || [],
    autoplayMs: settingsRes.data?.carousel_autoplay_ms || 5000,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireOwnerApi();
  if ('error' in auth) return auth.error;

  const supabase = await createClient();
  const body = await req.json();

  if (body.action === 'reorder_slides' && Array.isArray(body.orderedIds)) {
    for (let i = 0; i < body.orderedIds.length; i++) {
      await supabase.from('carousel_slides').update({ sort_order: i + 1 }).eq('id', body.orderedIds[i]);
    }
    return NextResponse.json({ ok: true });
  }

  if (body.action === 'update_autoplay') {
    const ms = Math.max(1500, Number(body.autoplayMs || 5000));
    await supabase.from('store_settings').update({ carousel_autoplay_ms: ms, updated_at: new Date().toISOString() }).eq('id', 1);
    return NextResponse.json({ ok: true });
  }

  if (body.action === 'publish_all') {
    const { data: slides } = await supabase.from('carousel_slides').select('id');
    if (slides?.length) {
      await supabase.from('carousel_slides').update({ is_published: true, updated_at: new Date().toISOString() }).in('id', slides.map((s) => s.id));
    }
    const { data: sections } = await supabase.from('cms_sections').select('*');
    for (const sec of sections || []) {
      await supabase
        .from('cms_sections')
        .update({ published_data: sec.draft_data, published_at: new Date().toISOString(), updated_at: new Date().toISOString() })
        .eq('key', sec.key);
    }
    await supabase.from('audit_logs').insert({
      actor_id: auth.owner.userId,
      action: 'publish_website_cms',
      entity_type: 'cms',
    });
    return NextResponse.json({ published: true });
  }

  if (body.action === 'save_section') {
    const { key, title, draft_data, publish } = body;
    const payload: Record<string, unknown> = {
      key,
      title: title || key,
      draft_data,
      updated_at: new Date().toISOString(),
    };
    if (publish) {
      payload.published_data = draft_data;
      payload.published_at = new Date().toISOString();
    }
    const { data, error } = await supabase.from('cms_sections').upsert(payload, { onConflict: 'key' }).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ section: data });
  }

  // Upsert carousel slide
  const slug = String(body.slug || body.heading || `slide-${Date.now()}`)
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .slice(0, 60);

  const slidePayload = {
    ...(body.id ? { id: body.id } : {}),
    slug,
    eyebrow: String(body.eyebrow || ''),
    heading: String(body.heading || 'New Banner'),
    description: String(body.description || ''),
    bg_color: String(body.bg_color || '#D9CDFC'),
    button_text: String(body.button_text || 'Start customizing'),
    button_href: String(body.button_href || '#shop'),
    promo_price: String(body.promo_price || ''),
    desktop_image_url: String(body.desktop_image_url || '/assets/studio.webp'),
    mobile_image_url: String(body.mobile_image_url || body.desktop_image_url || '/assets/studio.webp'),
    sort_order: Number(body.sort_order || 99),
    enabled: body.enabled !== false,
    starts_at: body.starts_at || null,
    ends_at: body.ends_at || null,
    is_published: body.publish !== false,
    updated_at: new Date().toISOString(),
  };

  const { data: slide, error } = await supabase
    .from('carousel_slides')
    .upsert(slidePayload, { onConflict: body.id ? 'id' : 'slug' })
    .select()
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ slide });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireOwnerApi();
  if ('error' in auth) return auth.error;
  const supabase = await createClient();
  const id = req.nextUrl.searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });
  const { error } = await supabase.from('carousel_slides').delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ deleted: true });
}
