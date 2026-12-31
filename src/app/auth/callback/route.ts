import { NextRequest, NextResponse } from 'next/server';
import { createClient, createAdminServiceClient } from '@/lib/supabase/server';
import { getSafeRedirectPath } from '@/lib/auth/safe-redirect';

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const oauthError = searchParams.get('error');
  const oauthErrorDesc = searchParams.get('error_description');
  const nextPath = getSafeRedirectPath(searchParams.get('next'), '/');

  if (oauthError) {
    let message = 'Could not sign in with Google. Please try again.';
    if (oauthError === 'access_denied') {
      message = 'Google sign-in was cancelled. You can try again anytime.';
    } else if (oauthErrorDesc && /unable to exchange external code/i.test(oauthErrorDesc)) {
      message =
        'Google sign-in could not verify the authorization code with Supabase. Please try again (if this persists, verify the Google Client Secret in Supabase Auth Providers).';
    } else if (oauthErrorDesc) {
      message = oauthErrorDesc;
    }
    const loginUrl = new URL('/login', origin);
    loginUrl.searchParams.set('error', message);
    if (nextPath !== '/') loginUrl.searchParams.set('next', nextPath);
    return NextResponse.redirect(loginUrl);
  }

  if (!code) {
    const loginUrl = new URL('/login', origin);
    loginUrl.searchParams.set('error', 'Missing authorization code from Google sign-in.');
    if (nextPath !== '/') loginUrl.searchParams.set('next', nextPath);
    return NextResponse.redirect(loginUrl);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data.user) {
    const loginUrl = new URL('/login', origin);
    loginUrl.searchParams.set('error', error?.message || 'Google sign-in session could not be created.');
    if (nextPath !== '/') loginUrl.searchParams.set('next', nextPath);
    return NextResponse.redirect(loginUrl);
  }

  const user = data.user;
  const email = (user.email || '').trim().toLowerCase();
  const fullName =
    String(user.user_metadata?.full_name || user.user_metadata?.name || '').trim() ||
    email.split('@')[0] ||
    'Customer';
  const avatarUrl = String(user.user_metadata?.avatar_url || user.user_metadata?.picture || '').trim();
  const provider = String(user.app_metadata?.provider || 'google');

  // Use service client when available to avoid RLS friction during first-time profile sync.
  // CRITICAL: Never grant or elevate role to 'owner' / 'admin' via Google OAuth.
  const db = createAdminServiceClient() || supabase;
  if (email) {
    const { data: existingProfile } = await db
      .from('profiles')
      .select('id, full_name, role, preferences')
      .eq('id', user.id)
      .maybeSingle();

    const currentPrefs =
      existingProfile && existingProfile.preferences && typeof existingProfile.preferences === 'object'
        ? (existingProfile.preferences as Record<string, unknown>)
        : {};

    const nextPrefs = {
      ...currentPrefs,
      ...(avatarUrl ? { avatar_url: avatarUrl } : {}),
      auth_provider: provider,
    };

    if (!existingProfile) {
      await db.from('profiles').upsert(
        {
          id: user.id,
          email,
          full_name: fullName,
          role: 'customer',
          preferences: nextPrefs,
        },
        { onConflict: 'id' }
      );
    } else {
      await db
        .from('profiles')
        .update({
          email,
          full_name: existingProfile.full_name || fullName,
          preferences: nextPrefs,
          updated_at: new Date().toISOString(),
        })
        .eq('id', user.id);
    }
  }

  const targetUrl = new URL(nextPath, origin);
  return NextResponse.redirect(targetUrl);
}
