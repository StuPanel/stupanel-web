"use client";

import { AdminBackLayers } from "./_components/back-layers";
import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { ChevronRight, Loader2, Lock, LogOut, Menu, Settings, UserCog, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { API_URL } from "@/lib/api";
import { BrandMark } from "@/components/layout/app-sidebar";
import {
  can, getPlatformUser, installAdminFetchShim, isPlatformMode, loginPath, platformLogout, refreshPlatform,
  DENIED_EVENT, USER_EVENT, type PlatformUser,
} from "@/lib/platform-api";
import { adminMenu, adminPhone, isOn, mayOpen, type Waiting } from "@/lib/admin-menu";

function getAdminToken() {
  return typeof window !== "undefined" ? sessionStorage.getItem("admin_token") ?? "" : "";
}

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
  /** The address the API refused for this role */
  const [denied, setDenied] = useState("");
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

  useEffect(() => {
    const no = () => setDenied(window.location.pathname);
    const me = () => setStaff(getPlatformUser());
    window.addEventListener(DENIED_EVENT, no); window.addEventListener(USER_EVENT, me);
    return () => { window.removeEventListener(DENIED_EVENT, no); window.removeEventListener(USER_EVENT, me); };
  }, []);

  // Signing in opens the Dashboard; a role without it starts on its own first page.
  useEffect(() => {
    if (!ready || !staff || pathname !== "/admin/dashboard" || can(staff, "dashboard.view")) return;
    const first = adminMenu(staff).flatMap(g => g.items)[0];
    router.replace(first?.href ?? "/admin/settings");
  }, [ready, staff, pathname, router]);

  // Keep the 15-minute token fresh while the panel is open
  useEffect(() => {
    if (!staff) return;
    const t = setInterval(() => { refreshPlatform().then(ok => { if (ok) setStaff(getPlatformUser()); }); }, 12 * 60 * 1000);
    return () => clearInterval(t);
  }, [staff]);

  if (!ready || isLogin) {
    return <div className="h-screen bg-slate-900 flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-slate-500" /></div>;
  }

  const mine = adminMenu(staff);
  const visibleGroups = mine.map(g => ({ ...g, items: g.items.filter(i => !i.hidden) })).filter(g => g.items.length);
  // A page the role may not open says so, instead of loading errors or the sign-in page.
  const blocked = !mayOpen(staff, pathname) || denied === pathname;
  const phone = adminPhone(staff);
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
          <button className="lg:hidden p-1 rounded-lg hover:bg-slate-800" onClick={() => setSidebarOpen(false)} aria-label="Close the menu">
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
            <div key={group.id}>
              {group.label && <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider px-3 mb-1">{group.label}</p>}
              <div className="space-y-0.5">
                {group.items.map(item => {
                  const active = isOn(pathname, item);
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
          <button onClick={() => setSidebarOpen(true)} aria-label="Open the menu" className="p-2 rounded-lg hover:bg-slate-800">
            <Menu className="w-5 h-5 text-slate-400" />
          </button>
          <span className="font-bold text-white text-sm">Admin Panel</span>
          <div className="w-8 h-8 rounded-lg bg-indigo-700 flex items-center justify-center font-bold text-xs text-white">
            {adminName?.[0]?.toUpperCase() ?? "A"}
          </div>
        </div>

        <main className="flex-1 min-w-0 overflow-y-auto pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0">
          {blocked ? <NoAccess /> : children}
        </main>

        {/* Phones: the main places at the thumb, like an app (Faisal 4-DEC-2026). */}
        <nav aria-label="Main" className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-slate-950/95 backdrop-blur border-t border-slate-800 pb-[env(safe-area-inset-bottom)]">
          <div className="grid h-16" style={{ gridTemplateColumns: `repeat(${phone.length + 1}, minmax(0, 1fr))` }}>
            {phone.map(t => {
              const on = isOn(pathname, t);
              const n = t.wait ? waiting?.[t.wait] ?? 0 : 0;
              return (
                <Link key={t.href} href={t.href} aria-current={on ? "page" : undefined}
                  className={cn("relative flex flex-col items-center justify-center gap-1 text-[11px] font-medium", on ? "text-white" : "text-slate-400")}>
                  <t.icon className={cn("w-5 h-5", on && "text-emerald-400")} />{t.phoneName ?? t.label}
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

function NoAccess() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6">
      <div className="max-w-sm text-center">
        <span className="mx-auto w-12 h-12 rounded-2xl bg-slate-800 border border-slate-700 flex items-center justify-center"><Lock className="w-5 h-5 text-slate-400" /></span>
        <h1 className="mt-4 text-lg font-bold text-white">Your role cannot open this page</h1>
        <p className="mt-1 text-sm text-slate-400">Ask an Owner of the StuPanel team to give your role this page in Settings, Team &amp; roles.</p>
      </div>
    </div>
  );
}
