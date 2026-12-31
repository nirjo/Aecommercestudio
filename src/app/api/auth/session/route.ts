import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      return NextResponse.json(
        { authenticated: false, user: null, profile: null, addresses: [] },
        { status: 200, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const [{ data: profile }, { data: addresses }] = await Promise.all([
      supabase
        .from('profiles')
        .select('id, email, full_name, phone, role, gstin, preferences, created_at, updated_at')
        .eq('id', user.id)
        .maybeSingle(),
      supabase
        .from('addresses')
        .select('id, label, recipient_name, phone, line1, line2, city, state, state_code, pincode, is_default, created_at')
        .eq('user_id', user.id)
        .order('is_default', { ascending: false })
        .order('created_at', { ascending: false }),
    ]);

    const prefs =
      profile?.preferences && typeof profile.preferences === 'object'
        ? (profile.preferences as Record<string, unknown>)
        : {};

    const fullName =
      profile?.full_name ||
      String(user.user_metadata?.full_name || user.user_metadata?.name || '').trim() ||
      (user.email || '').split('@')[0] ||
      'Customer';
    const avatarUrl =
      String(user.user_metadata?.avatar_url || user.user_metadata?.picture || prefs.avatar_url || '').trim();

    return NextResponse.json(
      {
        authenticated: true,
        user: {
          id: user.id,
          email: user.email || '',
          fullName,
          firstName: fullName.split(/\s+/)[0] || 'Account',
          avatarUrl,
          provider: String(user.app_metadata?.provider || prefs.auth_provider || 'email'),
        },
        profile: {
          id: user.id,
          email: profile?.email || user.email || '',
          full_name: fullName,
          phone: profile?.phone || '',
          role: profile?.role === 'owner' ? 'owner' : 'customer',
          gstin: profile?.gstin || '',
          avatar_url: avatarUrl,
          created_at: profile?.created_at || user.created_at,
        },
        addresses: addresses || [],
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json(
      { authenticated: false, user: null, profile: null, addresses: [] },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
