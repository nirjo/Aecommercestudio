import { NextRequest, NextResponse } from 'next/server';
import { requireOwnerApi } from '@/lib/auth/owner';
import { createClient } from '@/lib/supabase/server';

export async function GET() {
  const auth = await requireOwnerApi();
  if ('error' in auth) return auth.error;
  const supabase = await createClient();

  const [couponsRes, reviewsRes, templatesRes, campaignsRes, bannersRes, notifsRes, redemptionsRes, analyticsRes] =
    await Promise.all([
      supabase.from('coupons').select('*').order('min_order_value', { ascending: true }),
      supabase.from('reviews').select('*, products(name)').order('created_at', { ascending: false }),
      supabase.from('notification_templates').select('*').order('channel'),
      supabase.from('promotional_campaigns').select('*').order('created_at', { ascending: false }),
      supabase.from('promotional_banners').select('*').order('sort_order', { ascending: true }),
      supabase.from('promotional_notifications').select('*').order('sort_order', { ascending: true }),
      supabase.from('coupon_redemptions').select('*, coupons(code)').order('redeemed_at', { ascending: false }).limit(200),
      supabase.from('campaign_analytics').select('event_type, coupon_code, created_at').order('created_at', { ascending: false }).limit(500),
    ]);

  const redemptions = redemptionsRes.data || [];
  const analytics = analyticsRes.data || [];
  const totalRedemptions = redemptions.length;
  const totalRevenue = redemptions.reduce((s, r) => s + Number(r.order_subtotal || 0), 0);
  const totalDiscount = redemptions.reduce((s, r) => s + Number(r.discount_amount || 0), 0);
  const aov = totalRedemptions > 0 ? Math.round(totalRevenue / totalRedemptions) : 0;

  const couponCounts: Record<string, number> = {};
  for (const r of redemptions) {
    const code = (r.coupons as { code?: string } | null)?.code || 'UNKNOWN';
    couponCounts[code] = (couponCounts[code] || 0) + 1;
  }
  const topCoupon = Object.entries(couponCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  const bannerClicks = (bannersRes.data || []).reduce((s, b) => s + Number(b.click_count || 0), 0);
  const couponCopies = analytics.filter((a) => a.event_type === 'coupon_copy').length;
  const popupViews = analytics.filter((a) => a.event_type === 'popup_view').length;
  const popupClaims = analytics.filter((a) => a.event_type === 'popup_claim').length;

  return NextResponse.json({
    coupons: couponsRes.data || [],
    reviews: reviewsRes.data || [],
    templates: templatesRes.data || [],
    campaigns: campaignsRes.data || [],
    banners: bannersRes.data || [],
    notifications: notifsRes.data || [],
    analytics: {
      totalRedemptions,
      totalRevenue: Math.round(totalRevenue * 100) / 100,
      totalDiscount: Math.round(totalDiscount * 100) / 100,
      aov,
      topCoupon,
      bannerClicks,
      couponCopies,
      popupViews,
      popupClaims,
      conversionRate: couponCopies > 0 ? Math.round((totalRedemptions / couponCopies) * 1000) / 10 : 0,
      redemptions: redemptions.slice(0, 25),
    },
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireOwnerApi();
  if ('error' in auth) return auth.error;
  const supabase = await createClient();
  const body = await req.json();

  if (body.action === 'toggle_campaign') {
    const { id, enabled } = body;
    const { data, error } = await supabase
      .from('promotional_campaigns')
      .update({ enabled: Boolean(enabled), updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ campaign: data });
  }

  if (body.action === 'save_campaign') {
    const c = body.campaign;
    const { data, error } = await supabase
      .from('promotional_campaigns')
      .upsert({
        ...(c.id ? { id: c.id } : {}),
        slug: String(c.slug || `campaign-${Date.now()}`).toLowerCase().replace(/[^a-z0-9-]/g, '-'),
        name: String(c.name || 'Festival Campaign'),
        festival_type: c.festival_type || 'custom',
        enabled: Boolean(c.enabled),
        headline: c.headline || 'SPECIAL OFFER',
        subheadline: c.subheadline || '',
        tagline: c.tagline || '',
        brand_line: c.brand_line || 'Your Ideas. Your Style. Your AIEL.',
        badge_text: c.badge_text || 'FESTIVE DEAL',
        starts_at: c.starts_at,
        ends_at: c.ends_at,
        theme_config: c.theme_config || undefined,
        popup_config: c.popup_config || undefined,
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ campaign: data });
  }

  if (body.action === 'duplicate_campaign') {
    const { id, newName, festivalType, startsAt, endsAt } = body;
    const { data: src } = await supabase.from('promotional_campaigns').select('*').eq('id', id).single();
    if (!src) return NextResponse.json({ error: 'Source campaign not found' }, { status: 404 });
    const slug = `${String(festivalType || 'festival').toLowerCase().replace(/[^a-z0-9-]/g, '-')}-${Date.now().toString().slice(-4)}`;
    const { data: dup, error } = await supabase
      .from('promotional_campaigns')
      .insert({
        slug,
        name: newName || `${src.name} (Copy)`,
        festival_type: festivalType || src.festival_type,
        enabled: false,
        headline: src.headline,
        subheadline: src.subheadline,
        tagline: src.tagline,
        brand_line: src.brand_line,
        badge_text: src.badge_text,
        theme_config: src.theme_config,
        popup_config: src.popup_config,
        eligible_categories: src.eligible_categories,
        exclude_wholesale: src.exclude_wholesale,
        starts_at: startsAt || src.starts_at,
        ends_at: endsAt || src.ends_at,
      })
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ campaign: dup });
  }

  if (body.action === 'save_coupon') {
    const c = body.coupon;
    const { data, error } = await supabase
      .from('coupons')
      .upsert({
        ...(c.id ? { id: c.id } : {}),
        code: String(c.code || '').toUpperCase().trim(),
        title: c.title || null,
        description: c.description || null,
        terms: c.terms || null,
        offer_category: c.offer_category || 'festival',
        type: c.type || 'percentage',
        value: Number(c.value || 0),
        min_order_value: Number(c.min_order_value || 0),
        max_discount: c.max_discount ? Number(c.max_discount) : null,
        starts_at: c.starts_at || null,
        expires_at: c.expires_at || null,
        usage_limit: c.usage_limit ? Number(c.usage_limit) : null,
        per_user_limit: Number(c.per_user_limit || 1),
        first_order_only: Boolean(c.first_order_only),
        is_mega_offer: Boolean(c.is_mega_offer),
        scratch_to_reveal: Boolean(c.scratch_to_reveal),
        campaign_id: c.campaign_id || null,
        active: Boolean(c.active),
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ coupon: data });
  }

  if (body.action === 'toggle_coupon') {
    const { data, error } = await supabase
      .from('coupons')
      .update({ active: Boolean(body.active), updated_at: new Date().toISOString() })
      .eq('id', body.id)
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ coupon: data });
  }

  if (body.action === 'save_banner') {
    const b = body.banner;
    const { data, error } = await supabase
      .from('promotional_banners')
      .upsert({
        ...(b.id ? { id: b.id } : {}),
        campaign_id: b.campaign_id || null,
        placement: b.placement || 'announcement_bar',
        message: b.message,
        cta_text: b.cta_text || 'Shop Now',
        cta_href: b.cta_href || '#shop',
        sort_order: Number(b.sort_order || 0),
        enabled: b.enabled !== false,
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ banner: data });
  }

  if (body.action === 'save_promo_notification') {
    const n = body.notification;
    const { data, error } = await supabase
      .from('promotional_notifications')
      .upsert({
        ...(n.id ? { id: n.id } : {}),
        campaign_id: n.campaign_id || null,
        notification_key: n.notification_key || `notif_${Date.now()}`,
        icon: n.icon || 'sparkles',
        title: n.title,
        body: n.body,
        cta_href: n.cta_href || '#shop',
        sort_order: Number(n.sort_order || 0),
        enabled: n.enabled !== false,
      })
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ notification: data });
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
  const kind = req.nextUrl.searchParams.get('kind') || 'coupon';
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });
  if (kind === 'banner') {
    await supabase.from('promotional_banners').delete().eq('id', id);
  } else if (kind === 'notification') {
    await supabase.from('promotional_notifications').delete().eq('id', id);
  } else {
    await supabase.from('coupons').delete().eq('id', id);
  }
  return NextResponse.json({ deleted: true });
}
