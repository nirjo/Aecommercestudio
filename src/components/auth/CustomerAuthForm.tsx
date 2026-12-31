'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { Loader2, AlertCircle, CheckCircle2, ArrowLeft, ShieldCheck } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { getSafeRedirectPath } from '@/lib/auth/safe-redirect';

interface CustomerAuthFormProps {
  mode: 'login' | 'register';
}

function GoogleLogo() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export default function CustomerAuthForm({ mode }: CustomerAuthFormProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const safeNext = getSafeRedirectPath(searchParams.get('next'), '/');
  const urlError = searchParams.get('error') || '';

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loadingGoogle, setLoadingGoogle] = useState(false);
  const [loadingEmail, setLoadingEmail] = useState(false);
  const [error, setError] = useState(urlError);
  const [success, setSuccess] = useState('');

  const isLogin = mode === 'login';
  const busy = loadingGoogle || loadingEmail;

  async function handleGoogleAuth() {
    if (busy) return;
    setError('');
    setSuccess('');
    setLoadingGoogle(true);
    try {
      const callbackUrl = `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext)}`;
      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: callbackUrl,
          queryParams: {
            prompt: 'select_account',
          },
        },
      });
      if (oauthErr) {
        setError(oauthErr.message || 'Unable to start Google Sign-In. Please try again.');
        setLoadingGoogle(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed. Please try again.');
      setLoadingGoogle(false);
    }
  }

  async function handleEmailSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError('');
    setSuccess('');

    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (!isLogin && !fullName.trim()) {
      setError('Please enter your full name.');
      return;
    }

    setLoadingEmail(true);
    try {
      if (isLogin) {
        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (signInErr) {
          setError(signInErr.message || 'Invalid email or password.');
          return;
        }
        setSuccess('Welcome back! Redirecting…');
        router.push(safeNext);
        router.refresh();
      } else {
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: {
              full_name: fullName.trim(),
            },
            emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext)}`,
          },
        });
        if (signUpErr) {
          setError(signUpErr.message || 'Could not create your account.');
          return;
        }
        if (data.session) {
          setSuccess('Account created! Redirecting…');
          router.push(safeNext);
          router.refresh();
        } else {
          setSuccess('Check your email to confirm your account, then sign in.');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setLoadingEmail(false);
    }
  }

  const switchHref = `${isLogin ? '/register' : '/login'}${safeNext !== '/' ? `?next=${encodeURIComponent(safeNext)}` : ''}`;

  return (
    <div className="min-h-screen bg-[#F6F6F9] flex flex-col justify-between p-4 sm:p-6">
      <div className="max-w-md w-full mx-auto pt-4">
        <a
          href="/"
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#101127] hover:opacity-75 transition-opacity"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to AIEL Store
        </a>
      </div>

      <main className="max-w-md w-full mx-auto my-8 bg-white rounded-3xl border border-slate-200/80 shadow-xl shadow-[#101127]/5 p-6 sm:p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-xl bg-[#101127] text-[#D6FF3C] flex items-center justify-center font-bold text-sm tracking-tight">
            AIEL
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Design &amp; Printing Studio
            </p>
            <h1 className="text-xl font-bold text-[#101127] tracking-tight">
              {isLogin ? 'Sign in to your account' : 'Create your account'}
            </h1>
          </div>
        </div>

        <p className="text-sm text-slate-600 mb-6">
          {isLogin
            ? 'Access your saved designs, delivery addresses, wishlist, and custom tee orders.'
            : 'Join AIEL Studio to track custom prints, save delivery addresses, and check out faster.'}
        </p>

        {error && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2.5 rounded-2xl bg-red-50 border border-red-200 p-3.5 text-sm text-red-800"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div
            role="status"
            className="mb-4 flex items-start gap-2.5 rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5 text-sm text-emerald-800"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
            <span>{success}</span>
          </div>
        )}

        <button
          type="button"
          onClick={handleGoogleAuth}
          disabled={busy}
          className="w-full h-12 px-4 rounded-full bg-white border border-slate-300 hover:border-slate-400 hover:bg-slate-50 text-[#1F1F1F] font-semibold text-sm flex items-center justify-center gap-3 transition-all shadow-sm disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
        >
          {loadingGoogle ? <Loader2 className="w-5 h-5 animate-spin text-slate-600" /> : <GoogleLogo />}
          <span>{loadingGoogle ? 'Connecting to Google…' : 'Continue with Google'}</span>
        </button>

        <div className="my-6 flex items-center gap-3" aria-hidden="true">
          <div className="h-px flex-1 bg-slate-200" />
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">OR</span>
          <div className="h-px flex-1 bg-slate-200" />
        </div>

        <form onSubmit={handleEmailSubmit} className="space-y-4" noValidate>
          {!isLogin && (
            <div>
              <label htmlFor="auth-name" className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5">
                Full Name
              </label>
              <input
                id="auth-name"
                type="text"
                autoComplete="name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Aarav Nair"
                disabled={busy}
                className="w-full h-11 px-4 rounded-xl border border-slate-300 bg-white text-sm text-[#101127] focus:outline-none focus:ring-2 focus:ring-[#D9CDFC] focus:border-[#101127] disabled:opacity-60"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5">
              Email Address
            </label>
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              disabled={busy}
              className="w-full h-11 px-4 rounded-xl border border-slate-300 bg-white text-sm text-[#101127] focus:outline-none focus:ring-2 focus:ring-[#D9CDFC] focus:border-[#101127] disabled:opacity-60"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              autoComplete={isLogin ? 'current-password' : 'new-password'}
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={isLogin ? 'Enter your password' : 'At least 6 characters'}
              disabled={busy}
              className="w-full h-11 px-4 rounded-xl border border-slate-300 bg-white text-sm text-[#101127] focus:outline-none focus:ring-2 focus:ring-[#D9CDFC] focus:border-[#101127] disabled:opacity-60"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full h-12 rounded-full bg-[#101127] hover:bg-[#1e2042] text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
          >
            {loadingEmail && <Loader2 className="w-4 h-4 animate-spin" />}
            {isLogin ? 'Sign In with Email' : 'Create Account'}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-slate-100 text-center text-sm text-slate-600">
          {isLogin ? (
            <>
              New to AIEL Studio?{' '}
              <Link href={switchHref} className="font-bold text-[#101127] underline underline-offset-4 hover:opacity-75">
                Create an account
              </Link>
            </>
          ) : (
            <>
              Already have an account?{' '}
              <Link href={switchHref} className="font-bold text-[#101127] underline underline-offset-4 hover:opacity-75">
                Sign in
              </Link>
            </>
          )}
        </div>

        <div className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Secured by Supabase Authentication · Your bag stays saved</span>
        </div>
      </main>

      <footer className="text-center text-xs text-slate-400 pb-4">
        © 2026 AIEL Design &amp; Printing Studio · Puducherry
      </footer>
    </div>
  );
}
