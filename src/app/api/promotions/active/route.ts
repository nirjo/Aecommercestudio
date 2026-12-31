import { NextResponse } from 'next/server';
import { createAdminServiceClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  const db = createAdminServiceClient();
  const serverNow = new Date().toISOString();
  const nowMs = Date.now();

  if (!db) {
    return NextResponse.json(
      { active: false, phase: 'disabled', serverNow, campaign: null, coupons: [], banners: [], notifications: [] },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    // Only return campaigns that the owner explicitly enabled
    const { data: campaigns } = await db
      .from('promotional_campaigns')
      .select('*')
      .eq('enabled', true)
      .order('starts_at', { ascending: true });

    const activeCampaign = (campaigns || []).find((c) => {
      const endMs = new Date(c.ends_at).getTime();
      return endMs >= nowMs;
    });

    if (!activeCampaign) {
      return NextResponse.json(
        { active: false, phase: 'disabled', serverNow, campaign: null, coupons: [], banners: [], notifications: [] },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const startMs = new Date(activeCampaign.starts_at).getTime();
    const endMs = new Date(activeCampaign.ends_at).getTime();
    const phase = nowMs < startMs ? 'before' : nowMs <= endMs ? 'live' : 'ended';

    if (phase === 'ended') {
      return NextResponse.json(
        { active: false, phase: 'ended', serverNow, campaign: null, coupons: [], banners: [], notifications: [] },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const [couponsRes, bannersRes, notifsRes] = await Promise.all([
      db
        .from('coupons')
        .select(
          'id, code, title, description, terms, offer_category, type, value, min_order_value, max_discount, starts_at, expires_at, usage_limit, usage_count, per_user_limit, first_order_only, eligible_categories, eligible_pincodes, exclude_wholesale, is_mega_offer, scratch_to_reveal'
        )
        .eq('active', true)
        .eq('campaign_id', activeCampaign.id)
        .order('min_order_value', { ascending: true }),
      db
        .from('promotional_banners')
        .select('id, placement, message, cta_text, cta_href, image_url, bg_style, sort_order')
        .eq('campaign_id', activeCampaign.id)
        .eq('enabled', true)
        .order('sort_order', { ascending: true }),
      db
        .from('promotional_notifications')
        .select('id, notification_key, icon, title, body, cta_href, sort_order')
        .eq('campaign_id', activeCampaign.id)
        .eq('enabled', true)
        .order('sort_order', { ascending: true }),
    ]);

    const visibleCoupons = (couponsRes.data || []).filter((c) => {
      if (c.expires_at && new Date(c.expires_at).getTime() < nowMs) return false;
      if (c.usage_limit != null && Number(c.usage_count || 0) >= Number(c.usage_limit)) return false;
      return true;
    });

    return NextResponse.json(
      {
        active: true,
        phase,
        serverNow,
        campaign: {
          id: activeCampaign.id,
          slug: activeCampaign.slug,
          name: activeCampaign.name,
          festival_type: activeCampaign.festival_type,
          headline: activeCampaign.headline,
          subheadline: activeCampaign.subheadline,
          tagline: activeCampaign.tagline,
          brand_line: activeCampaign.brand_line,
          badge_text: activeCampaign.badge_text,
          theme_config: activeCampaign.theme_config,
          popup_config: activeCampaign.popup_config,
          starts_at: activeCampaign.starts_at,
          ends_at: activeCampaign.ends_at,
          eligible_categories: activeCampaign.eligible_categories,
          exclude_wholesale: activeCampaign.exclude_wholesale,
        },
        coupons: visibleCoupons,
        banners: bannersRes.data || [],
        notifications: notifsRes.data || [],
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json(
      { active: false, phase: 'disabled', serverNow, campaign: null, coupons: [], banners: [], notifications: [] },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
