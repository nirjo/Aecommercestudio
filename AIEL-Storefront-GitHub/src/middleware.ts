import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

const ADMIN_SESSION_TIMEOUT_MS = 1000 * 60 * 60 * 8; // 8-hour inactivity/session expiry

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });
  const pathname = request.nextUrl.pathname;

  if (!pathname.startsWith('/admin') && !pathname.startsWith('/api/admin')) {
    return response;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
  if (!url || !key) {
    return response;
  }

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options?: Record<string, unknown> }[]) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const isPublicAdminRoute =
    pathname === '/admin/login' ||
    pathname === '/admin/reset-password' ||
    pathname === '/api/admin/auth/log';

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && !isPublicAdminRoute) {
    if (pathname.startsWith('/api/admin')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const loginUrl = new URL('/admin/login', request.url);
    return NextResponse.redirect(loginUrl);
  }

  // Enforce automatic session expiry via activity timestamp cookie
  const lastActive = Number(request.cookies.get('aiel_admin_last_active')?.value || 0);
  if (user && lastActive && Date.now() - lastActive > ADMIN_SESSION_TIMEOUT_MS && !isPublicAdminRoute) {
    await supabase.auth.signOut();
    if (pathname.startsWith('/api/admin')) {
      return NextResponse.json({ error: 'Session expired' }, { status: 401 });
    }
    const expiredUrl = new URL('/admin/login?expired=1', request.url);
    return NextResponse.redirect(expiredUrl);
  }

  if (user && !isPublicAdminRoute) {
    response.cookies.set('aiel_admin_last_active', String(Date.now()), {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 8,
    });
  }

  return response;
}

export const config = {
  matcher: ['/admin/:path*', '/api/admin/:path*'],
};
