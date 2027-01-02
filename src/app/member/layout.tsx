"use client";
import { everyVisible } from "@/lib/every-visible";
import { CHAT_READ_EVENT } from "@/lib/chat-unread";
import { isSupportTab, leaveSupportTab } from "@/lib/support-tab";
import { pushForget } from "@/lib/push";
import { PushBoot } from "@/components/push-boot";

import { PanelSwitch, rememberPanel } from "@/components/layout/panel-switch";
import { IdleSignOut } from "@/components/idle-sign-out";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FloatingUploadPanel } from "@/components/floating-upload-panel";
import { StudioBackdrop } from "@/components/studio-backdrop";
import { StudioSwitcher } from "@/components/layout/studio-switcher";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import {
  LayoutDashboard, Camera, LogOut, X, UserCircle,
  Wallet, CalendarDays, MessageCircle, LayoutGrid, BadgeDollarSign, Music2, Wand2, ChevronsUpDown, ChevronsLeft, ChevronsRight,
} from "lucide-react";
import { MemberPhoto, PROFILE_EVENT } from "./_components/kit";
import { MemberBell, MemberSearch } from "./_components/member-topbar";
import { cn } from "@/lib/utils";
import { getStudioCurrency, setStudioCurrency } from "@/lib/format";
import { apiFetch, API_URL as API, OPEN_EVENT } from "@/lib/api";
import { useTeamLock } from "@/lib/billing-status";
import { LockedForTeam } from "@/components/billing/locked-studio";
import { BrandMark } from "@/components/layout/app-sidebar";
import { Tile, type TileColor } from "@/components/ui/apple";
import { useBackClose } from "@/lib/back-stack";
import { ErrorBoundary } from "@/components/error-boundary";

// Same look as the studio app sidebar: each page has its own coloured tile.
// Short list, so no group names (Faisal): everyday work, then editing (editors only), then money, with a little space between. Profile and log out sit in the account button at the bottom.
const navGroups: { id: string; title: string; items: { label: string; href: string; icon: React.ElementType; color: TileColor }[] }[] = [
  { id: "top", title: "", items: [
    { label: "Dashboard",   href: "/member/dashboard", icon: LayoutDashboard, color: "violet" },
    { label: "My Programs", href: "/member/programs",  icon: Camera,          color: "deep" },
    { label: "Schedule",    href: "/member/schedule",  icon: CalendarDays,    color: "red" },
    { label: "Chat",        href: "/member/chat",      icon: MessageCircle,   color: "teal" },
  ] },
  { id: "editing", title: "", items: [
    { label: "Editing",     href: "/member/editing",   icon: Wand2,           color: "blue" },
    { label: "Music",       href: "/member/music",     icon: Music2,          color: "orchid" },
  ] },
  { id: "money", title: "", items: [
    { label: "Earnings",    href: "/member/earnings",  icon: Wallet,          color: "green" },
    { label: "Rates & gear", href: "/member/rates",    icon: BadgeDollarSign, color: "ink" },
  ] },
];

/** Phone bar: Home, Programs, Schedule, then Editing for editors or Earnings for everyone else, and More. */
function phoneTabs(profile: Profile | null) {
  const editor = !hiddenPages(profile).has("/member/editing");
  return [
    { label: "Home",     href: "/member/dashboard", icon: LayoutDashboard },
    { label: "Programs", href: "/member/programs",  icon: Camera },
    { label: "Schedule", href: "/member/schedule",  icon: CalendarDays },
    editor ? { label: "Editing", href: "/member/editing", icon: Wand2 } : { label: "Earnings", href: "/member/earnings", icon: Wallet },
  ];
}

type Profile = { firstName?: string; lastName?: string; memberRoles?: string[]; avatarUrl?: string | null; editingCount?: number };

/**
 * Which pages this person gets. Editing: tagged Photo / Video editor in Team, or given editing or album work.
 * Music: tagged Video editor. While the profile loads, both stay hidden (no flash of a page they can't use).
 */
function hiddenPages(profile: Profile | null) {
  const roles = profile?.memberRoles ?? [];
  const editing = roles.includes("photo_editor") || roles.includes("video_editor") || (profile?.editingCount ?? 0) > 0;
  const music = roles.includes("video_editor");
  return new Set([...(editing ? [] : ["/member/editing"]), ...(music ? [] : ["/member/music"])]);
}

/** Bottom-left: who you are; opens My profile and Log out (same place as the studio's account menu). */
function MemberAccount({ profile, onClose, onLogout, compact }: { profile: Profile | null; onClose?: () => void; onLogout: () => void; /** Narrow sidebar: only the photo; the menu opens beside it */ compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  // Narrow sidebar: the menu is drawn on the page itself, beside the sidebar (the sidebar's glass would cut it off).
  const wrap = (menu: React.ReactNode) => (compact ? createPortal(menu, document.body) : menu);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { const t = e.target as Node; if (box.current && !box.current.contains(t) && !pop.current?.contains(t)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", off);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", off); document.removeEventListener("keydown", esc); };
  }, [open]);
  const roles = (profile?.memberRoles ?? []).map(r => r.replace(/_/g, " ")).join(" · ");
  return (
    <div ref={box} className="relative">
      {open && wrap(
        <div ref={pop} role="menu" aria-label="Account" className={cn("bg-white rounded-[18px] p-1.5 shadow-[0_18px_40px_-14px_rgba(22,18,40,.35),0_0_0_1px_rgba(22,18,40,.05)]", compact ? "fixed left-[96px] bottom-5 w-[200px] z-50" : "absolute bottom-full left-0 right-0 mb-2 z-10")}>
          <Link href="/member/profile" role="menuitem" onClick={() => { setOpen(false); onClose?.(); }}
            className="flex items-center gap-3 px-2 h-10 rounded-[12px] text-sm font-medium text-[#17151F] hover:bg-[#F5F3FA]">
            <Tile icon={UserCircle} color="orchid" size={26} />My profile
          </Link>
          <button type="button" role="menuitem" onClick={onLogout}
            className="w-full flex items-center gap-3 px-2 h-10 rounded-[12px] text-sm font-medium text-[#C2304F] hover:bg-[#FDECEF]">
            <span className="w-[26px] h-[26px] rounded-[8px] bg-[#FDECEF] flex items-center justify-center"><LogOut className="w-[15px] h-[15px]" /></span>
            Log out
          </button>
        </div>,
      )}
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-haspopup="menu" aria-label="Account menu" title={compact ? "Account" : undefined}
        className={cn("flex items-center gap-2.5 rounded-xl text-left hover:bg-[#F5F3FA] transition-colors", compact ? "p-1" : "w-full p-2")}>
        <MemberPhoto url={profile?.avatarUrl} name={profile?.firstName} size={34} round />
        {!compact && <><span className="flex-1 min-w-0">
          <span className="block text-[13px] font-semibold text-[#17151F] truncate leading-tight">{profile ? `${profile.firstName ?? ""} ${profile.lastName ?? ""}`.trim() : " "}</span>
          <span className="block text-xs text-[#6B6680] capitalize truncate leading-tight mt-0.5">{roles || "Team member"}</span>
        </span>
        <ChevronsUpDown className="w-4 h-4 text-[#8A8599] flex-shrink-0" /></>}
      </button>
    </div>
  );
}

function MemberSidebar({ profile, chatUnread, pathname, isMobile, onClose, onLogout, collapsed, onToggle }: {
  profile: Profile | null; chatUnread: number; pathname: string; isMobile?: boolean; onClose?: () => void; onLogout: () => void;
  /** Computer only: the narrow form shows the icons without their names (same as the studio's sidebar). */
  collapsed?: boolean; onToggle?: () => void;
}) {
  const wide = !collapsed;
  const [isManager, setIsManager] = useState(false);
  useEffect(() => { try { setIsManager(localStorage.getItem("user_role") === "manager"); } catch { /* ignore */ } }, []);
  return (
    <aside className={cn("flex flex-col w-full h-full bg-white overflow-hidden",
      !isMobile && "sp-glass rounded-2xl border border-[#E4E0EC]/80 shadow-[0_8px_30px_-12px_rgba(91,63,208,0.18)]")}>
      <div className={cn("flex items-center pt-4 pb-3", wide ? "justify-between px-4" : "flex-col gap-2 px-2")}>
        <Link href="/member/dashboard" onClick={onClose} className="flex items-center gap-2.5 min-w-0" title={wide ? undefined : "StuPanel"}>
          <BrandMark size={34} />
          {wide && <div>
            <p className="font-extrabold text-[17px] tracking-tight text-[#17151F] leading-none">StuPanel</p>
            <p className="text-xs text-[#6B6680] mt-1 leading-none">Team member</p>
          </div>}
        </Link>
        {!isMobile && onToggle && (
          <button type="button" onClick={onToggle} title={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={wide}
            className="p-1.5 rounded-lg text-[#8A8599] hover:text-[#5B3FD0] hover:bg-[#F7F4FE] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3FD0]/50">
            {collapsed ? <ChevronsRight className="w-4 h-4" /> : <ChevronsLeft className="w-4 h-4" />}
          </button>
        )}
        {isMobile && (
          <button className="p-2 -mr-1 rounded-lg hover:bg-[#F1EFF6]" onClick={onClose} aria-label="Close menu">
            <X className="w-5 h-5 text-[#6B6680]" />
          </button>
        )}
      </div>

      <div className={cn(wide ? "px-3 pb-2" : "px-2 pb-3 flex justify-center")}>
        <StudioSwitcher name="" sub="Your studio" compact={!wide} />
      </div>
      {isManager && (
        <div className={cn(wide ? "px-3 pb-3" : "px-2 pb-3 flex justify-center")}><PanelSwitch current="member" compact={!wide} onNavigate={onClose} /></div>
      )}

      <nav className={cn("flex-1 overflow-y-auto pb-3 space-y-3.5", wide ? "px-2.5" : "px-2")}>
        {navGroups.map(g => ({ ...g, items: g.items.filter(i => !hiddenPages(profile).has(i.href)) })).filter(g => g.items.length > 0).map((group, gi) => (
          <div key={group.id}>
            {!wide && gi > 0 && <div className="h-px bg-[#F1EFF6] mx-2 mb-2" />}
            {group.title && wide && <p className="text-xs font-bold text-[#6B6680] px-2.5 mb-1">{group.title}</p>}
            <ul className="space-y-px">
              {group.items.map(item => {
                const active = pathname === item.href || pathname.startsWith(item.href + "/");
                return (
                  <li key={item.href}>
                    <Link href={item.href} onClick={onClose} title={wide ? undefined : item.label} aria-label={wide ? undefined : item.label} aria-current={active ? "page" : undefined}
                      className={cn("group relative flex items-center rounded-[12px] text-sm transition-colors", wide ? "gap-3 px-2 h-10" : "justify-center p-1.5",
                        active ? "bg-[#EEE8FD] text-[#5B3FD0] font-bold" : "text-[#17151F] font-medium hover:bg-[#F5F3FA]")}>
                      <Tile icon={item.icon} color={item.color} size={wide ? 26 : 30} className={cn("transition-transform", !active && "group-hover:scale-105")} />
                      {wide && <span className="flex-1 truncate">{item.label}</span>}
                      {item.href === "/member/chat" && chatUnread > 0 && !active && (
                        wide
                          ? <span className="h-5 min-w-5 px-1.5 rounded-full bg-[#7D5CEF] text-white text-xs font-bold flex items-center justify-center">
                              {chatUnread > 9 ? "9+" : chatUnread}
                            </span>
                          : <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#7D5CEF] ring-2 ring-white" aria-label={`${chatUnread} unread`} />
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className={cn("p-2 border-t border-[#F1EFF6]", !wide && "flex justify-center")}>
        <MemberAccount profile={profile} onClose={onClose} onLogout={onLogout} compact={!wide} />
      </div>
    </aside>
  );
}

/** Where a team member's link opens for the studio owner. */
function ownerPath(p: string) {
  const [, area, id] = /^\/member\/([a-z-]+)(?:\/([A-Za-z0-9-]+))?/.exec(p) ?? [];
  if (area === "programs" && id) return `/programs/${id}`;
  if (area === "editing") return id ? `/my-work/editing/${id}` : "/my-work?tab=editing";
  if (area === "earnings") return "/my-work?tab=money";
  if (area === "rates") return "/my-work?tab=setup";
  return "/my-work";
}

export default function MemberLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [profile, setProfile] = useState<Profile | null>(null);
  // The studio's own currency: the member panel showed ৳ in every studio (audit 24-DEC-2026).
  const [currency, setCurrency] = useState(getStudioCurrency());
  const [menuOpen, setMenuOpen] = useState(false);
  // Phone Back closes the menu
  useBackClose(menuOpen, () => setMenuOpen(false));
  const [chatUnread, setChatUnread] = useState(0);
  // Computer: the sidebar can be made narrow (icons only). Remembered on this device, shared with the studio's sidebar.
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => { const t = setTimeout(() => { try { setCollapsed(localStorage.getItem("sidebar_collapsed") === "true"); } catch { /* ignore */ } }, 0); return () => clearTimeout(t); }, []);
  const toggleCollapsed = () => setCollapsed(prev => { try { localStorage.setItem("sidebar_collapsed", String(!prev)); } catch { /* ignore */ } return !prev; });
  // The studio's plan ended and was not renewed: the member area is locked too.
  const locked = useTeamLock();
  // Renewed: everything here was refused while it was locked, so it starts again.
  useEffect(() => { const on = () => window.location.reload(); window.addEventListener(OPEN_EVENT, on); return () => window.removeEventListener(OPEN_EVENT, on); }, []);
  // Phone top bar: clear at rest, soft glass once the page scrolls under it (same as the studio).
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 4);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  useEffect(() => {
    const load = () => apiFetch(`${API}/member/admin-chat/unread`)
      .then(r => (r.ok ? r.json() : null))
      // A count that did not come is not "nothing unread": the last one stays.
      .then(n => { if (typeof n === "number") setChatUnread(n); })
      .catch(() => {});
    load();
    const stop = everyVisible(load, 30_000);
    window.addEventListener(CHAT_READ_EVENT, load);
    return () => { stop(); window.removeEventListener(CHAT_READ_EVENT, load); };
  }, []);

  useEffect(() => {
    const token = localStorage.getItem("access_token");
    if (!token) { router.replace(`/login?from=${encodeURIComponent(window.location.pathname + window.location.search)}`); return; }
    const role = localStorage.getItem("user_role");
    // The owner has the same work inside the studio: a member link (from an old notice or email) opens there.
    if (role === "owner") { router.replace(ownerPath(window.location.pathname)); return; }
    if (role !== "staff" && role !== "manager") { router.replace("/dashboard"); return; }
    if (role === "manager") rememberPanel("member");
    // Made a manager (or no longer one) since signing in → show the right menu.
    apiFetch(`${API}/auth/me`).then(r => (r.ok ? r.json() : null)).then(me => {
      const now = me?.role ?? me?.user?.role;
      if ((now === "staff" || now === "manager") && now !== role) { localStorage.setItem("user_role", now); window.location.reload(); }
      if (me?.company?.currency) { setStudioCurrency(me.company.currency); setCurrency(me.company.currency); }
      // The name, even when the studio is locked and the member's own profile cannot be read.
      const u = me?.user ?? me;
      if (u?.firstName) setProfile(p => p ?? { firstName: u.firstName, lastName: u.lastName ?? "", avatarUrl: u.avatarUrl ?? null });
    }).catch(() => {});

    const load = () => apiFetch(`${API}/member/profile`)
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (d) setProfile(d); })
      .catch(() => {});
    load();
    window.addEventListener(PROFILE_EVENT, load);
    return () => window.removeEventListener(PROFILE_EVENT, load);
  }, [router]);

  useEffect(() => { setMenuOpen(false); }, [pathname]);
  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [menuOpen]);

  async function logout() {
    // A support visit: only this tab closes. The person's own studio sign-in and this device's notifications stay.
    if (isSupportTab()) { leaveSupportTab(); return; }
    // End the session on the server too: otherwise the sign-in cookie that stays could
    // quietly sign this person back in (a request still running, another tab).
    // This device stops getting this person's notifications.
    await Promise.race([pushForget(), new Promise(r => setTimeout(r, 2500))]);
    try { await fetch(`${API}/auth/logout`, { method: "POST", credentials: "include" }); } catch { /* still sign out here */ }
    localStorage.removeItem("access_token");
    localStorage.removeItem("user_role");
    document.cookie = "access_token=; path=/; max-age=0; SameSite=Lax";
    // A full page load, so nothing of this session keeps running.
    window.location.href = "/login";
  }

  const mobileTabs = phoneTabs(profile);
  const moreActive = !mobileTabs.some(t => pathname === t.href || pathname.startsWith(t.href + "/"));

  return (
    <div className="min-h-full sp-shell">
      <IdleSignOut />
      <div className="sp-scene" aria-hidden="true" />
      <PushBoot />
      <StudioBackdrop />
      {/* Desktop floating sidebar */}
      <div className={cn("hidden lg:block fixed top-3 bottom-3 left-3 z-30 transition-[width] duration-300 ease-in-out", collapsed ? "w-[76px]" : "w-[248px]")}>
        <MemberSidebar profile={profile} chatUnread={chatUnread} pathname={pathname} onLogout={logout} collapsed={collapsed} onToggle={toggleCollapsed} />
      </div>

      {/* Mobile drawer */}
      <div className={cn("lg:hidden fixed inset-0 z-50", menuOpen ? "pointer-events-auto" : "pointer-events-none")} aria-hidden={!menuOpen}>
        <div className={cn("absolute inset-0 bg-[#16141D]/45 backdrop-blur-[2px] transition-opacity duration-300", menuOpen ? "opacity-100" : "opacity-0")}
          onClick={() => setMenuOpen(false)} />
        <div className={cn("absolute top-0 bottom-0 left-0 w-[86%] max-w-[320px] bg-white shadow-2xl rounded-r-2xl transition-transform duration-300",
          menuOpen ? "translate-x-0" : "-translate-x-full")}>
          <MemberSidebar profile={profile} chatUnread={chatUnread} pathname={pathname} isMobile onClose={() => setMenuOpen(false)} onLogout={logout} />
        </div>
      </div>

      <div className={cn("lg:mr-3 min-h-full flex flex-col transition-[margin] duration-300 ease-in-out", collapsed ? "lg:ml-[100px]" : "lg:ml-[272px]")}>
        {/* Mobile top bar */}
        <div className="lg:hidden sticky top-0 z-20 sp-appbar flex items-center justify-between gap-2 px-4 h-16" data-scrolled={scrolled ? "" : undefined}>
          <Link href="/member/dashboard" className="flex items-center gap-2 min-w-0">
            <BrandMark size={30} />
            <span className="font-extrabold text-[16px] tracking-tight text-[#17151F]">StuPanel</span>
          </Link>
          <div className="flex items-center gap-2 flex-shrink-0">
            {!locked && <><MemberSearch variant="icon" /><MemberBell /></>}
            <Link href="/member/profile" aria-label="My profile" className="rounded-full">
              <MemberPhoto url={profile?.avatarUrl} name={profile?.firstName} size={40} round />
            </Link>
          </div>
        </div>
        {/* Computer top bar: search your programs, and the bell (same places as the studio's) */}
        {!locked && (
          <div className="hidden lg:flex relative z-20 h-16 items-center justify-between gap-4">
            <MemberSearch variant="bar" />
            <MemberBell />
          </div>
        )}

        <main className="flex-1 min-w-0 px-3 sm:px-4 lg:px-0 pt-1 lg:pt-2 pb-28 lg:pb-8">
          <div key={`${pathname}|${currency}`} className="animate-in fade-in slide-in-from-bottom-1 duration-300"><ErrorBoundary>{locked ? <LockedForTeam /> : children}</ErrorBoundary></div>
          <FloatingUploadPanel />
        </main>

        {/* Mobile bottom tab bar */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 px-3 pb-[max(env(safe-area-inset-bottom),10px)] pt-2 pointer-events-none">
          <div className="sp-glass sp-tabbar pointer-events-auto mx-auto max-w-md flex items-stretch justify-around rounded-2xl bg-white/95 backdrop-blur border border-[#E4E0EC] shadow-[0_10px_30px_-10px_rgba(22,20,29,0.25)] px-1.5 py-1.5">
            {mobileTabs.map(item => {
              const active = pathname === item.href || pathname.startsWith(item.href + "/");
              return (
                <Link key={item.href} href={item.href}
                  className={cn("flex-1 flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl transition-colors",
                    active ? "bg-[#F7F4FE] text-[#5B3FD0]" : "text-[#6B6680]")}>
                  <item.icon className="w-5 h-5" strokeWidth={active ? 2.4 : 2} />
                  <span className={cn("text-xs leading-none", active ? "font-semibold" : "font-medium")}>{item.label}</span>
                </Link>
              );
            })}
            <button onClick={() => setMenuOpen(true)}
              className={cn("relative flex-1 flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl transition-colors",
                moreActive ? "bg-[#F7F4FE] text-[#5B3FD0]" : "text-[#6B6680]")}>
              <LayoutGrid className="w-5 h-5" strokeWidth={moreActive ? 2.4 : 2} />
              <span className={cn("text-xs leading-none", moreActive ? "font-semibold" : "font-medium")}>More</span>
              {chatUnread > 0 && <span className="absolute top-1 right-[30%] w-2 h-2 rounded-full bg-[#7D5CEF] ring-2 ring-white" />}
            </button>
          </div>
        </nav>
      </div>
    </div>
  );
}
