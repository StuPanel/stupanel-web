"use client";

import { AdminBackLayers } from "./_components/back-layers";
import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import {
  LayoutDashboard, Building2, Users, CreditCard, Settings, LogOut, Menu, X, ChevronRight,   ClipboardList, MessageCircle, Megaphone,
  HardDrive, MailCheck, ShieldAlert, Wallet, UserCog, Loader2, TrendingUp, Server, Music2, ScanFace, Globe, Hourglass, LifeBuoy, PackagePlus, Wand2, Receipt } from "lucide-react";
import { cn } from "@/lib/utils";
import { API_URL } from "@/lib/api";
import { BrandMark } from "@/components/layout/app-sidebar";
import {
  can, getPlatformUser, installAdminFetchShim, isPlatformMode, loginPath, platformLogout, refreshPlatform,
  type PlatformUser,
} from "@/lib/platform-api";

function getAdminToken() {
  return typeof window !== "undefined" ? sessionStorage.getItem("admin_token") ?? "" : "";
}

interface NavItem { label: string; href: string; icon: React.ComponentType<{ className?: string }>; perm?: string; also?: string[]; /** Which "waiting" count shows next to it */ wait?: "payments" | "creditOrders" | "recovery" | "support" }
type Waiting = { payments: number; creditOrders: number; recovery: number; support: number };

/**
 * The admin menu. Pages that belong together share one item and switch with tabs on the page
 * (see _components/admin-tabs.tsx). Every setting lives in Settings (bottom), not in the menu.
 * A new product gets one item under Products; a new setting gets a part in Settings.
 */
const navGroups: { label: string; items: NavItem[] }[] = [
  { label: "", items: [
    { label: "Dashboard", href: "/admin/dashboard", icon: LayoutDashboard, perm: "dashboard.view" },
    { label: "Support",   href: "/admin/support",   icon: MessageCircle,   perm: "support.view", wait: "support" },
  ] },
  { label: "Studios", items: [
    { label: "Studios",   href: "/admin/studios",   icon: Building2, perm: "studios.view" },
    { label: "Users",     href: "/admin/users",     icon: Users,     perm: "users.view" },
    { label: "Account recovery", href: "/admin/recovery", icon: LifeBuoy, perm: "studios.view", wait: "recovery" },
    { label: "Notices",   href: "/admin/notices",   icon: Megaphone, perm: "content.manage", also: ["/admin/broadcast"] },
  ] },
  { label: "Money", items: [
    { label: "Payments",        href: "/admin/billing", icon: Wallet,     perm: "billing.view", also: ["/admin/revenue"], wait: "payments" },
    { label: "Plans & coupons", href: "/admin/plans",   icon: CreditCard, perm: "billing.view", also: ["/admin/coupons"] },
    { label: "Trials",          href: "/admin/trials",  icon: Hourglass,  perm: "studios.view" },
    { label: "StuPanel costs",  href: "/admin/costs",   icon: Receipt,    perm: "billing.view" },
    { label: "Growth",          href: "/admin/growth",  icon: TrendingUp, perm: "reports.view" },
  ] },
  // Studios' own websites. StuPanel's marketing site (stupanel.com) gets its own "StuPanel.com" group, never mixed with this one.
  { label: "Studio sites", items: [
    { label: "All studio sites",    href: "/admin/websites",       icon: Globe,       perm: "studios.view" },
    { label: "Text templates",      href: "/admin/site-texts",     icon: Wand2,       perm: "content.manage" },
    { label: "Ready-made packages", href: "/admin/ready-packages", icon: PackagePlus, perm: "content.manage" },
  ]},
  { label: "Products", items: [
    { label: "AI Face Search", href: "/admin/face-search", icon: ScanFace, perm: "settings.manage", wait: "creditOrders" },
    { label: "Music",          href: "/admin/music",       icon: Music2,   perm: "content.manage" },
  ] },
  { label: "System", items: [
    { label: "Health",  href: "/admin/system",  icon: Server,    perm: "settings.manage" },
    { label: "Storage", href: "/admin/storage", icon: HardDrive, perm: "reports.view" },
    { label: "Emails",  href: "/admin/emails",  icon: MailCheck, perm: "reports.view", also: ["/admin/email-logs"] },
  ] },
  { label: "Security", items: [
    { label: "Studio sign-ins", href: "/admin/security",   icon: ShieldAlert,   perm: "security.manage" },
    { label: "Logs",                href: "/admin/audit-logs", icon: ClipboardList, perm: "audit.view", also: ["/admin/activity"] },
  ] },
];

/** The phone's bottom bar: the first four the person may open, then More (the full menu). */
const PHONE_TABS: NavItem[] = [
  { label: "Home", href: "/admin/dashboard", icon: LayoutDashboard, perm: "dashboard.view" },
  { label: "Support", href: "/admin/support", icon: MessageCircle, perm: "support.view", wait: "support" },
  { label: "Payments", href: "/admin/billing", icon: Wallet, perm: "billing.view", also: ["/admin/revenue"], wait: "payments" },
  { label: "Costs", href: "/admin/costs", icon: Receipt, perm: "billing.view" },
  { label: "Studios", href: "/admin/studios", icon: Building2, perm: "studios.view" },
];

/** Below the groups: Settings for whoever can change any part of it, and your own account. */

export default function AdminShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [adminName, setAdminName] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [staff, setStaff] = useState<PlatformUser | null>(null);
  /** What waits for the team: counts next to the menu items, checked every minute and on each page change. */
  const [waiting, setWaiting] = useState<Waiting | null>(null);
  const isLogin = pathname === "/admin/login";

  useEffect(() => {
    let alive = true;
    installAdminFetchShim();
    (async () => {
      if (isLogin) { router.replace(loginPath()); return; }
      const ok = (isPlatformMode() && getAdminToken()) ? true : await refreshPlatform();
      if (!alive) return;
      if (!ok) { router.replace(loginPath()); return; }
      const u = getPlatformUser();
      setStaff(u);
      setAdminName(u?.name ?? localStorage.getItem("admin_name") ?? "Admin");
      setReady(true);
    })();
    return () => { alive = false; };
  }, [router, pathname, isLogin]);

  useEffect(() => {
    if (!staff || !can(staff, "dashboard.view")) return;
    let alive = true;
    const get = () => fetch(`${API_URL}/admin/waiting`, { headers: { Authorization: `Bearer ${getAdminToken()}` } })
      .then(r => (r.ok ? r.json() : null)).then(d => { if (alive && d) setWaiting(d); }).catch(() => {});
    void get();
    const t = setInterval(get, 60_000);
    return () => { alive = false; clearInterval(t); };
  }, [staff, pathname]);

  // Keep the 15-minute token fresh while the panel is open
  useEffect(() => {
    if (!staff) return;
    const t = setInterval(() => { refreshPlatform().then(ok => { if (ok) setStaff(getPlatformUser()); }); }, 12 * 60 * 1000);
    return () => clearInterval(t);
  }, [staff]);

  if (!ready || isLogin) {
    return <div className="h-screen bg-slate-900 flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-slate-500" /></div>;
  }

  const visibleGroups = navGroups
    .map(g => ({ ...g, items: g.items.filter(i => !i.perm || can(staff, i.perm)) }))
    .filter(g => g.items.length);
  const roleLabel = staff?.isOwner ? "Owner" : staff?.role?.name ?? "Staff";

  function logout() { platformLogout(); }

  // A plain element, not a component made inside this one: a component defined here is new on every
  // render, so React rebuilt the whole menu after each click and its scroll jumped (Faisal 2-DEC-2026).
  const sidebar = (
      <aside className="flex flex-col w-60 h-full bg-slate-950 border-r border-slate-800">
        {/* Logo */}
        <div className="flex items-center justify-between px-5 py-5 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <BrandMark size={34} />
            <div>
              <p className="font-bold text-white text-sm leading-none">StuPanel</p>
              <p className="text-xs text-slate-500 mt-0.5">Admin Panel</p>
            </div>
          </div>
          <button className="lg:hidden p-1 rounded-lg hover:bg-slate-800" onClick={() => setSidebarOpen(false)}>
            <X className="w-4 h-4 text-slate-400" />
          </button>
        </div>

        {/* Admin badge */}
        <div className="px-4 py-3 border-b border-slate-800/50">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-indigo-700 flex items-center justify-center font-bold text-xs text-white">
              {adminName?.[0]?.toUpperCase() ?? "A"}
            </div>
            <div>
              <p className="text-sm font-semibold text-white leading-none">{adminName}</p>
              <span className="text-xs text-indigo-400 font-medium">{roleLabel}</span>
            </div>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-3 py-3 space-y-4 overflow-y-auto">
          {visibleGroups.map(group => (
            <div key={group.label || "top"}>
              {group.label && <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider px-3 mb-1">{group.label}</p>}
              <div className="space-y-0.5">
                {group.items.map(item => {
                  const active = [item.href, ...(item.also ?? [])].some(h => pathname === h || pathname.startsWith(h + "/"));
                  return (
                    <Link key={item.href} href={item.href}
                      onClick={() => setSidebarOpen(false)}
                      className={cn(
                        "flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-all",
                        active
                          ? "bg-indigo-600/20 text-indigo-400 border border-indigo-600/30"
                          : "text-slate-400 hover:bg-slate-800 hover:text-white"
                      )}>
                      <item.icon className={cn("w-4 h-4 flex-shrink-0", active ? "text-indigo-400" : "text-slate-500")} />
                      <span className="flex-1">{item.label}</span>
                      {item.wait && (waiting?.[item.wait] ?? 0) > 0 && (
                        <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-amber-500 text-slate-950 text-[11px] font-bold inline-flex items-center justify-center tabular-nums" title="Waiting for you">{waiting![item.wait]}</span>
                      )}
                      {active && <ChevronRight className="w-3 h-3 text-indigo-500" />}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Settings, my account, log out */}
        <div className="p-3 border-t border-slate-800 space-y-0.5">
          {[
            // Everyone has Settings → Sign-in & security; the other parts follow the person's permissions.
            { label: "Settings", href: "/admin/settings", icon: Settings },
            { label: "My account", href: "/admin/account", icon: UserCog },
          ].map(item => {
            const active = pathname === item.href || pathname.startsWith(item.href + "/");
            return (
              <Link key={item.href} href={item.href} onClick={() => setSidebarOpen(false)}
                className={cn("flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-all",
                  active ? "bg-indigo-600/20 text-indigo-400 border border-indigo-600/30" : "text-slate-400 hover:bg-slate-800 hover:text-white")}>
                <item.icon className={cn("w-4 h-4 flex-shrink-0", active ? "text-indigo-400" : "text-slate-500")} />
                <span className="flex-1">{item.label}</span>
              </Link>
            );
          })}
          <button onClick={logout}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-red-500 hover:bg-red-950/30 transition-colors">
            <LogOut className="w-4 h-4" />Log out
          </button>
        </div>
      </aside>
  );

  return (
    <div className="flex h-screen bg-slate-900 overflow-hidden">
      <AdminBackLayers />
      {/* Desktop sidebar */}
      <div className="hidden lg:flex flex-shrink-0">
        {sidebar}
      </div>

      {/* Mobile overlay */}
      {sidebarOpen && (
        <>
          <div className="fixed inset-0 bg-black/60 z-40 lg:hidden" onClick={() => setSidebarOpen(false)} />
          <div className="fixed inset-y-0 left-0 z-50 lg:hidden">
            {sidebar}
          </div>
        </>
      )}

      {/* Main */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Mobile topbar */}
        <div className="lg:hidden flex items-center justify-between px-4 py-3 bg-slate-950 border-b border-slate-800">
          <button onClick={() => setSidebarOpen(true)} className="p-2 rounded-lg hover:bg-slate-800">
            <Menu className="w-5 h-5 text-slate-400" />
          </button>
          <span className="font-bold text-white text-sm">Admin Panel</span>
          <div className="w-8 h-8 rounded-lg bg-indigo-700 flex items-center justify-center font-bold text-xs text-white">
            {adminName?.[0]?.toUpperCase() ?? "A"}
          </div>
        </div>

        <main className="flex-1 min-w-0 overflow-y-auto pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0">
          {children}
        </main>

        {/* Phones: the main places at the thumb, like an app (Faisal 4-DEC-2026). */}
        <nav aria-label="Main" className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-slate-950/95 backdrop-blur border-t border-slate-800 pb-[env(safe-area-inset-bottom)]">
          <div className="grid grid-cols-5 h-16">
            {PHONE_TABS.filter(t => !t.perm || can(staff, t.perm)).slice(0, 4).map(t => {
              const on = pathname === t.href || pathname.startsWith(t.href + "/") || (t.also ?? []).some(a => pathname.startsWith(a));
              const n = t.wait ? waiting?.[t.wait] ?? 0 : 0;
              return (
                <Link key={t.href} href={t.href} aria-current={on ? "page" : undefined}
                  className={cn("relative flex flex-col items-center justify-center gap-1 text-[11px] font-medium", on ? "text-white" : "text-slate-400")}>
                  <t.icon className={cn("w-5 h-5", on && "text-emerald-400")} />{t.label}
                  {n > 0 && <span className="absolute top-2 left-1/2 ml-2 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold flex items-center justify-center tabular-nums">{n}</span>}
                </Link>
              );
            })}
            <button type="button" onClick={() => setSidebarOpen(true)} className="flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-slate-400">
              <Menu className="w-5 h-5" />More
            </button>
          </div>
        </nav>
      </div>
    </div>
  );
}

