import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  const supabase = await createClient();
  const nowIso = new Date().toISOString();

  const [slidesRes, cmsRes, pkgsRes, prodsRes, settingsRes] = await Promise.all([
    supabase
      .from('carousel_slides')
      .select('*')
      .eq('is_published', true)
      .eq('enabled', true)
      .order('sort_order', { ascending: true }),
    supabase.from('cms_sections').select('key, published_data'),
    supabase.from('customization_packages').select('*').eq('active', true).order('sort_order', { ascending: true }),
    supabase.from('products').select('*').eq('status', 'published').order('tier_index', { ascending: true }),
    supabase.from('store_settings').select('business_name, whatsapp_number, instagram_handle, carousel_autoplay_ms, free_shipping_threshold').eq('id', 1).single(),
  ]);

  const activeSlides = (slidesRes.data || []).filter((s) => {
    if (s.starts_at && s.starts_at > nowIso) return false;
    if (s.ends_at && s.ends_at < nowIso) return false;
    return true;
  });

  const sectionsMap: Record<string, unknown> = {};
  (cmsRes.data || []).forEach((sec) => {
    sectionsMap[sec.key] = sec.published_data;
  });

  return NextResponse.json({
    slides: activeSlides,
    sections: sectionsMap,
    packages: pkgsRes.data || [],
    products: prodsRes.data || [],
    settings: settingsRes.data || null,
  });
}
