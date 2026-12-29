'use client';

import React, { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';

export default function AdminSecurityPage() {
  const [loginLogs, setLoginLogs] = useState<{ id: string; email: string; status: string; mfa_verified: boolean; ip_address: string; created_at: string }[]>([]);
  const [auditLogs, setAuditLogs] = useState<{ id: string; action: string; entity_type: string; entity_id: string; created_at: string }[]>([]);
  const [integrations, setIntegrations] = useState<Record<string, boolean>>({});
  const [msg, setMsg] = useState('');

  async function load() {
    const res = await fetch('/api/admin/security');
    if (res.ok) {
      const d = await res.json();
      setLoginLogs(d.loginLogs || []);
      setAuditLogs(d.auditLogs || []);
      setIntegrations(d.settings?.integrations_config || {});
    }
  }

  useEffect(() => { load(); }, []);

  async function toggleIntegration(key: string, val: boolean) {
    const next = { ...integrations, [key]: val };
    setIntegrations(next);
    await fetch('/api/admin/security', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'save_config', integrations_config: next }),
    });
    setMsg(`Updated ${key} integration flag.`);
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2.5">
        <ShieldCheck className="w-6 h-6 text-[#101127]" />
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Security, Integrations &amp; Activity Logs</h1>
          <p className="text-sm text-slate-500">Single-owner lock, TOTP 2FA, login activity history, audit trail, and external integration toggles.</p>
        </div>
      </div>

      {msg && <div className="p-3 rounded-xl bg-[#F2EFFF] text-sm font-medium">{msg}</div>}

      <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
        <h2 className="font-bold text-sm">External Integration Readiness (Requires Server Env Credentials)</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          {['razorpay', 'shiprocket', 'whatsapp_api', 'instagram', 'facebook', 'email', 'make_webhook'].map((k) => (
            <label key={k} className="flex items-center gap-2 p-2.5 rounded-xl border bg-[#F6F6F9] font-semibold uppercase">
              <input type="checkbox" checked={Boolean(integrations[k])} onChange={(e) => toggleIntegration(k, e.target.checked)} />
              <span>{k.replace(/_/g, ' ')}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
          <h2 className="font-bold text-sm">Owner Login Activity History</h2>
          <div className="max-h-80 overflow-y-auto border rounded-xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#F2EFFF]"><tr><th className="p-2">Time</th><th className="p-2">Email</th><th className="p-2">Status</th><th className="p-2">2FA</th></tr></thead>
              <tbody className="divide-y">
                {loginLogs.map((l) => (
                  <tr key={l.id}><td className="p-2">{new Date(l.created_at).toLocaleString('en-IN')}</td><td className="p-2">{l.email}</td><td className="p-2 font-semibold">{l.status}</td><td className="p-2">{l.mfa_verified ? 'Yes' : 'No'}</td></tr>
                ))}
                {loginLogs.length === 0 && <tr><td colSpan={4} className="p-4 text-center text-slate-400">No login events logged yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
          <h2 className="font-bold text-sm">Database Audit Trail</h2>
          <div className="max-h-80 overflow-y-auto border rounded-xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#F2EFFF]"><tr><th className="p-2">Time</th><th className="p-2">Action</th><th className="p-2">Entity</th></tr></thead>
              <tbody className="divide-y">
                {auditLogs.map((a) => (
                  <tr key={a.id}><td className="p-2">{new Date(a.created_at).toLocaleString('en-IN')}</td><td className="p-2 font-semibold">{a.action}</td><td className="p-2">{a.entity_type} {a.entity_id}</td></tr>
                ))}
                {auditLogs.length === 0 && <tr><td colSpan={3} className="p-4 text-center text-slate-400">No audit events recorded yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
