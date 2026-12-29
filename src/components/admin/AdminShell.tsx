'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  ShoppingBag,
  Shirt,
  MonitorPlay,
  SlidersHorizontal,
  Image as ImageIcon,
  Boxes,
  Users,
  IndianRupee,
  ReceiptIndianRupee,
  Truck,
  Megaphone,
  FileBarChart2,
  ShieldCheck,
  Search,
  Bell,
  Sun,
  Moon,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  ExternalLink,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { href: '/admin', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/admin/orders', label: 'Orders & Production', icon: ShoppingBag },
  { href: '/admin/products', label: 'Products', icon: Shirt },
  { href: '/admin/website', label: 'Website & Carousel', icon: MonitorPlay },
  { href: '/admin/pricing', label: 'Customization & DTF', icon: SlidersHorizontal },
  { href: '/admin/designs', label: 'Design Library', icon: ImageIcon },
  { href: '/admin/inventory', label: 'Inventory & Stock', icon: Boxes },
  { href: '/admin/customers', label: 'Customers (CRM)', icon: Users },
  { href: '/admin/finance', label: 'Finance & P&L', icon: IndianRupee },
  { href: '/admin/billing', label: 'Billing & GST', icon: ReceiptIndianRupee },
  { href: '/admin/payments', label: 'Razorpay Payments', icon: IndianRupee },
  { href: '/admin/payments-shipping', label: 'Methods & Shipping', icon: Truck },
  { href: '/admin/marketing', label: 'Marketing & Automation', icon: Megaphone },
  { href: '/admin/reports', label: 'Reports & Exports', icon: FileBarChart2 },
  { href: '/admin/security', label: 'Security & Settings', icon: ShieldCheck },
];

export default function AdminShell({
  ownerEmail,
  ownerName,
  children,
}: {
  ownerEmail: string;
  ownerName: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = createClient();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dark, setDark] = useState(false);
  const [search, setSearch] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [alerts, setAlerts] = useState<{ label: string; href: string }[]>([]);

  useEffect(() => {
    const saved = localStorage.getItem('aiel_admin_theme');
    if (saved === 'dark') setDark(true);
  }, []);

  useEffect(() => {
    async function loadAlerts() {
      try {
        const res = await fetch('/api/admin/overview?range=today');
        if (!res.ok) return;
        const data = await res.json();
        const items: { label: string; href: string }[] = [];
        if (data.kpis?.newOrders > 0) {
          items.push({ label: `${data.kpis.newOrders} new order(s) awaiting review`, href: '/admin/orders' });
        }
        if (data.kpis?.lowStockProducts > 0) {
          items.push({ label: `${data.kpis.lowStockProducts} low-stock SKU alert(s)`, href: '/admin/inventory' });
        }
        if (data.kpis?.pendingPayments > 0) {
          items.push({ label: `${data.kpis.pendingPayments} order(s) with pending payment`, href: '/admin/finance' });
        }
        setAlerts(items);
      } catch {
        // ignore
      }
    }
    loadAlerts();
  }, [pathname]);

  function toggleTheme() {
    const next = !dark;
    setDark(next);
    localStorage.setItem('aiel_admin_theme', next ? 'dark' : 'light');
  }

  async function handleSignOut() {
    await fetch('/api/admin/auth/log', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: ownerEmail, status: 'logout', mfaVerified: true }),
    }).catch(() => {});
    await supabase.auth.signOut();
    router.replace('/admin/login');
    router.refresh();
  }

  function handleGlobalSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = search.trim();
    if (!q) return;
    if (q.toLowerCase().startsWith('aiel-')) {
      router.push(`/admin/orders?q=${encodeURIComponent(q)}`);
    } else {
      router.push(`/admin/products?q=${encodeURIComponent(q)}`);
    }
  }

  const sidebarClasses = `${
    dark ? 'bg-[#0b0c1d] border-white/10 text-slate-200' : 'bg-[#101127] border-[#1e2046] text-white'
  } flex flex-col shrink-0 transition-all duration-200 ${collapsed ? 'w-[74px]' : 'w-64'}`;

  return (
    <div className={`min-h-screen flex ${dark ? 'bg-[#070814] text-slate-100' : 'bg-[#F6F6F9] text-[#101127]'}`}>
      {/* Desktop Sidebar */}
      <aside className={`hidden lg:flex ${sidebarClasses} sticky top-0 h-screen`}>
        <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
          {!collapsed && (
            <Link href="/admin" className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-[#D6FF3C] text-[#101127] font-black flex items-center justify-center text-sm">
                A
              </span>
              <div className="leading-tight">
                <div className="font-bold text-sm tracking-tight text-white">AIEL STUDIO</div>
                <div className="text-[10px] text-[#D9CDFC] uppercase tracking-wider">Owner Admin</div>
              </div>
            </Link>
          )}
          <button
            type="button"
            onClick={() => setCollapsed(!collapsed)}
            className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10 cursor-pointer"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = item.href === '/admin' ? pathname === '/admin' : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={collapsed ? item.label : undefined}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                  active
                    ? 'bg-[#D6FF3C] text-[#101127] font-bold shadow-sm'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10">
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[#D9CDFC] hover:bg-white/10"
          >
            <ExternalLink className="w-4 h-4 shrink-0" />
            {!collapsed && <span>View Live Storefront</span>}
          </a>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] bg-[#101127] text-white flex flex-col h-full z-10">
            <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
              <span className="font-bold text-sm">AIEL STUDIO ADMIN</span>
              <button type="button" onClick={() => setMobileOpen(false)} className="p-1.5 rounded-lg hover:bg-white/10">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = item.href === '/admin' ? pathname === '/admin' : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium ${
                      active ? 'bg-[#D6FF3C] text-[#101127] font-bold' : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header
          className={`sticky top-0 z-30 h-16 px-4 lg:px-6 flex items-center justify-between gap-4 border-b ${
            dark ? 'bg-[#0f1126] border-white/10' : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-slate-200 dark:border-white/10"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <form onSubmit={handleGlobalSearch} className="relative max-w-md w-full hidden sm:block">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search orders (AIEL-...), products, SKUs..."
                className={`w-full pl-10 pr-4 py-2 rounded-xl text-sm border focus:outline-none focus:ring-2 focus:ring-[#D9CDFC] ${
                  dark
                    ? 'bg-white/5 border-white/10 text-white placeholder:text-slate-400'
                    : 'bg-[#F6F6F9] border-slate-200 text-[#101127]'
                }`}
              />
            </form>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen(!notifOpen)}
                className={`relative p-2 rounded-xl border cursor-pointer ${
                  dark ? 'border-white/10 hover:bg-white/10' : 'border-slate-200 hover:bg-[#F6F6F9]'
                }`}
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {alerts.length > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#D6FF3C] text-[#101127] text-[10px] font-bold flex items-center justify-center">
                    {alerts.length}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div
                  className={`absolute right-0 mt-2 w-72 rounded-2xl shadow-xl border p-3 z-50 ${
                    dark ? 'bg-[#101127] border-white/15' : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                    Studio Alerts
                  </div>
                  {alerts.length === 0 ? (
                    <p className="text-xs text-slate-500 py-2">All caught up — no pending alerts.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {alerts.map((a, idx) => (
                        <Link
                          key={idx}
                          href={a.href}
                          onClick={() => setNotifOpen(false)}
                          className={`block p-2 rounded-lg text-xs font-medium ${
                            dark ? 'hover:bg-white/10' : 'hover:bg-[#F2EFFF]'
                          }`}
                        >
                          {a.label}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              className={`p-2 rounded-xl border cursor-pointer ${
                dark ? 'border-white/10 hover:bg-white/10' : 'border-slate-200 hover:bg-[#F6F6F9]'
              }`}
              aria-label="Toggle light/dark mode"
            >
              {dark ? <Sun className="w-4 h-4 text-[#D6FF3C]" /> : <Moon className="w-4 h-4" />}
            </button>

            <div className="hidden md:flex items-center gap-2 pl-2 border-l border-slate-200 dark:border-white/10">
              <div className="w-8 h-8 rounded-full bg-[#D9CDFC] text-[#101127] font-bold text-xs flex items-center justify-center">
                {ownerName.slice(0, 2).toUpperCase()}
              </div>
              <div className="leading-tight">
                <div className="text-xs font-bold">{ownerName}</div>
                <div className="text-[11px] text-slate-500 truncate max-w-[140px]">{ownerEmail}</div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleSignOut}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#101127] text-white hover:bg-[#23254f] cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
