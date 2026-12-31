import { NextRequest, NextResponse } from 'next/server';
import { createAdminServiceClient, createClient } from '@/lib/supabase/server';

const ALLOWED_EVENTS = new Set([
  'banner_click',
  'coupon_copy',
  'coupon_apply',
  'popup_view',
  'popup_claim',
  'offer_drawer_open',
]);

export async function POST(req: NextRequest) {
  const db = createAdminServiceClient();
  if (!db) return NextResponse.json({ ok: false }, { status: 200 });

  try {
    const body = await req.json();
    const eventType = String(body.event_type || '').trim();
    if (!ALLOWED_EVENTS.has(eventType)) {
      return NextResponse.json({ error: 'Invalid event type.' }, { status: 400 });
    }

    const userClient = await createClient();
    const {
      data: { user },
    } = await userClient.auth.getUser();

    await db.from('campaign_analytics').insert({
      campaign_id: body.campaign_id || null,
      event_type: eventType,
      coupon_code: body.coupon_code ? String(body.coupon_code).toUpperCase().slice(0, 40) : null,
      banner_id: body.banner_id || null,
      user_id: user?.id || null,
      session_id: body.session_id ? String(body.session_id).slice(0, 80) : null,
      metadata: body.metadata && typeof body.metadata === 'object' ? body.metadata : {},
    });

    if (eventType === 'banner_click' && body.banner_id) {
      const { data: b } = await db
        .from('promotional_banners')
        .select('click_count')
        .eq('id', body.banner_id)
        .maybeSingle();
      if (b) {
        await db
          .from('promotional_banners')
          .update({ click_count: Number(b.click_count || 0) + 1 })
          .eq('id', body.banner_id);
      }
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 200 });
  }
}
