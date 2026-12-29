import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const email = String(body.email || user?.email || '').trim().toLowerCase();
    const status = String(body.status || 'failed');
    const mfaVerified = Boolean(body.mfaVerified);
    const ip = req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip') || '';
    const ua = req.headers.get('user-agent') || '';

    if (user) {
      await supabase.from('admin_login_logs').insert({
        user_id: user.id,
        email,
        status,
        mfa_verified: mfaVerified,
        ip_address: ip.slice(0, 120),
        user_agent: ua.slice(0, 250),
      });
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
