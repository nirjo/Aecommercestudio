'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck, Lock, Mail, KeyRound, AlertCircle, CheckCircle2, ArrowLeft } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

export default function AdminLoginPage() {
  const router = useRouter();
  const supabase = createClient();

  const [mode, setMode] = useState<'login' | 'forgot' | 'mfa_verify' | 'mfa_enroll'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [factorId, setFactorId] = useState('');
  const [qrSvg, setQrSvg] = useState('');
  const [totpSecret, setTotpSecret] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('expired') === '1') {
      setInfo('Your admin session expired due to inactivity. Please sign in again.');
    }
  }, []);

  async function logAttempt(status: string, mfaVerified = false) {
    try {
      await fetch('/api/admin/auth/log', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, status, mfaVerified }),
      });
    } catch {
      // non-blocking
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const { data, error: signErr } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (signErr || !data.user) {
        setError(signErr?.message || 'Invalid credentials.');
        setLoading(false);
        return;
      }

      // Verify owner role in profiles
      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', data.user.id)
        .single();

      if (!profile || profile.role !== 'owner') {
        await logAttempt('blocked_non_owner', false);
        await supabase.auth.signOut();
        setError('Access denied. This portal is restricted to the authorized studio owner only.');
        setLoading(false);
        return;
      }

      // Check TOTP 2FA factors
      const { data: factors } = await supabase.auth.mfa.listFactors();
      const verifiedTotp = (factors?.totp || []).filter((f) => f.status === 'verified');
      if (verifiedTotp.length > 0) {
        setFactorId(verifiedTotp[0].id);
        await logAttempt('mfa_pending', false);
        setMode('mfa_verify');
        setLoading(false);
        return;
      }

      // First-time owner login: prompt optional/recommended 2FA enrollment or proceed
      const { data: enrollData, error: enrollErr } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'AIEL Owner Authenticator',
      });
      if (!enrollErr && enrollData) {
        setFactorId(enrollData.id);
        setQrSvg(enrollData.totp.qr_code);
        setTotpSecret(enrollData.totp.secret);
        setMode('mfa_enroll');
        setLoading(false);
        return;
      }

      await logAttempt('success', false);
      router.replace('/admin');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyTotp(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { data: challenge, error: chErr } = await supabase.auth.mfa.challenge({ factorId });
      if (chErr || !challenge) throw chErr || new Error('Could not start 2FA challenge');

      const { error: verErr } = await supabase.auth.mfa.verify({
        factorId,
        challengeId: challenge.id,
        code: totpCode.trim(),
      });
      if (verErr) throw verErr;

      await logAttempt('success', true);
      router.replace('/admin');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid 6-digit authenticator code.');
    } finally {
      setLoading(false);
    }
  }

  async function handleForgot(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const redirectTo = `${window.location.origin}/admin/reset-password`;
      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
        redirectTo,
      });
      if (resetErr) throw resetErr;
      setInfo('If this email matches the authorized owner account, a password reset link has been sent.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send reset email.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#101127] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="bg-[#101127] px-6 py-5 border-b border-white/10 flex items-center justify-between">
          <div>
            <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#D6FF3C] text-[#101127] mb-1.5">
              OWNER PORTAL
            </span>
            <h1 className="text-white text-lg font-bold tracking-tight">AIEL Design &amp; Printing Studio</h1>
            <p className="text-xs text-[#D9CDFC]">Puducherry · Protected Studio Back Office</p>
          </div>
          <ShieldCheck className="w-8 h-8 text-[#D6FF3C]" />
        </div>

        <div className="p-6 space-y-5">
          {error && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {info && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{info}</span>
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-[#101127] mb-1.5">Owner Email</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="owner@aielstudio.in"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#101127]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-semibold text-[#101127] mb-1.5">Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter owner password"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#101127]"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-xl bg-[#101127] text-white font-semibold text-sm hover:bg-[#1e2046] transition disabled:opacity-50 cursor-pointer"
              >
                {loading ? 'Verifying...' : 'Sign in to Owner Dashboard'}
              </button>
              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={() => { setMode('forgot'); setError(''); setInfo(''); }}
                  className="text-slate-600 hover:text-[#101127] underline font-medium cursor-pointer"
                >
                  Forgot password?
                </button>
                <a href="/" className="text-slate-500 hover:text-[#101127] flex items-center gap-1">
                  <ArrowLeft className="w-3.5 h-3.5" /> Storefront
                </a>
              </div>
            </form>
          )}

          {mode === 'forgot' && (
            <form onSubmit={handleForgot} className="space-y-4">
              <p className="text-sm text-slate-600">
                Enter your authorized owner email to receive a password reset link.
              </p>
              <div>
                <label className="block text-sm font-semibold text-[#101127] mb-1.5">Owner Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-xl bg-[#101127] text-white font-semibold text-sm hover:bg-[#1e2046] transition cursor-pointer"
              >
                {loading ? 'Sending...' : 'Send Reset Link'}
              </button>
              <button
                type="button"
                onClick={() => setMode('login')}
                className="w-full text-xs text-slate-600 hover:text-[#101127] underline cursor-pointer"
              >
                Back to sign in
              </button>
            </form>
          )}

          {(mode === 'mfa_verify' || mode === 'mfa_enroll') && (
            <form onSubmit={handleVerifyTotp} className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#101127]">
                <KeyRound className="w-4 h-4" />
                <span>{mode === 'mfa_enroll' ? 'Enable Two-Factor Authentication (TOTP)' : 'Two-Factor Verification'}</span>
              </div>
              {mode === 'mfa_enroll' && qrSvg && (
                <div className="p-3 rounded-xl bg-[#F6F6F9] border border-slate-200 text-center space-y-2">
                  <p className="text-xs text-slate-600">Scan with Google Authenticator / Authy, then enter the 6-digit code:</p>
                  <img src={qrSvg} alt="TOTP QR Code" className="w-40 h-40 mx-auto rounded-lg bg-white p-1" />
                  <p className="text-[11px] font-mono text-slate-500 break-all">Secret: {totpSecret}</p>
                </div>
              )}
              <div>
                <label className="block text-sm font-semibold text-[#101127] mb-1.5">6-digit Authenticator Code</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="000000"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-center text-lg tracking-widest font-mono"
                />
              </div>
              <button
                type="submit"
                disabled={loading || totpCode.length !== 6}
                className="w-full py-2.5 px-4 rounded-xl bg-[#D6FF3C] text-[#101127] font-bold text-sm hover:brightness-95 transition disabled:opacity-50 cursor-pointer"
              >
                {loading ? 'Verifying 2FA...' : 'Verify & Enter Dashboard'}
              </button>
              {mode === 'mfa_enroll' && (
                <button
                  type="button"
                  onClick={async () => {
                    await logAttempt('success', false);
                    router.replace('/admin');
                    router.refresh();
                  }}
                  className="w-full text-xs text-slate-500 hover:text-[#101127] underline cursor-pointer"
                >
                  Skip 2FA setup for now (can enable later in Security)
                </button>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
