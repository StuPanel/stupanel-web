"use client";
import { PushBoot } from "@/components/push-boot";
import { addressOpen } from "@/lib/first-steps";
import { SetupNudge } from "@/components/setup-nudge";

import { rememberPanel } from "@/components/layout/panel-switch";
import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { LayoutDashboard, LayoutGrid, MailWarning, X } from "lucide-react";
import { phoneItems, planLockedPage, switchedOff, useStudioMenu } from "@/lib/studio-menu";
import { NotInPlan, PlanLimitPrompt } from "@/components/billing/not-in-plan";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { AppHeader } from "@/components/layout/app-header";
import { ErrorBoundary } from "@/components/error-boundary";
import { FloatingUploadPanel } from "@/components/floating-upload-panel";
import { TellGuests } from "@/components/face/tell-guests";
import { LiveGoOn } from "@/components/face/live-go-on";
import { BillingBanner } from "@/components/billing/billing-banner";
import { refreshBilling, useStudioLock } from "@/lib/billing-status";
import { NotLoaded, Waiting } from "@/components/ui/section-state";
import { LockedForTeam, LockedStudio } from "@/components/billing/locked-studio";
import { AnnouncementBanner } from "@/components/announcements/announcement-banner";
import { cn } from "@/lib/utils";
import { AuthProvider, useAuth } from "@/context/auth-context";
import { IdleSignOut } from "@/components/idle-sign-out";
import { StudioBackdrop } from "@/components/studio-backdrop";
import { canOpen, homeFor } from "@/lib/access";
import { useBackClose } from "@/lib/back-stack";
import { useIsWholeWindow } from "@/lib/whole-window";

// Mobile bottom tab bar — labels always visible; "More" opens the full menu.

// Desktop sidebar geometry (floating card with a 12px gap from the screen edge)
const SIDEBAR_W = "lg:w-[248px]";
const SIDEBAR_W_COLLAPSED = "lg:w-[76px]";
const CONTENT_ML = "lg:ml-[272px]";
const CONTENT_ML_COLLAPSED = "lg:ml-[100px]";

function VerificationBanner({ email }: { email: string }) {
  const [dismissed, setDismissed] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  if (dismissed) return null;

  async function resend() {
    setSending(true);
    try {
      const { apiFetch, API_URL } = await import("@/lib/api");
      await apiFetch(`${API_URL}/auth/resend-verification`, { method: "POST" });
      setSent(true);
    } catch { /* silent */ }
    setSending(false);
  }

  return (
    <div className="mx-3 sm:mx-4 lg:mx-0 mb-3 rounded-xl bg-[#F7F4FE] border border-[#E4DCFB] px-4 py-2.5 flex items-center gap-3 flex-wrap">
      <MailWarning className="w-4 h-4 text-[#5B3FD0] flex-shrink-0" />
      <p className="text-sm text-[#3F2A99] flex-1">
        Please verify your email <span className="font-semibold">{email}</span> to unlock all features.
      </p>
      {sent ? (
        <span className="text-sm text-[#1F8A5B] font-medium">Email sent! Check your inbox.</span>
      ) : (
        <button onClick={resend} disabled={sending}
          className="text-sm font-semibold text-[#5B3FD0] hover:text-[#3F2A99] underline underline-offset-2 flex items-center gap-1 disabled:opacity-60">
          {sending && <span className="w-3 h-3 border-2 border-[#7D5CEF] border-t-transparent rounded-full animate-spin inline-block" />}
          Resend email
        </button>
      )}
      <button onClick={() => setDismissed(true)} className="text-[#A28BF5] hover:text-[#5B3FD0] flex-shrink-0" aria-label="Dismiss">
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

// Layout skeleton shown while auth loads
function AppLayoutSkeleton({ collapsed }: { collapsed: boolean }) {
  return (
    <div className="min-h-full sp-shell">
      <div className={cn("hidden lg:block fixed top-3 bottom-3 left-3 z-30", collapsed ? SIDEBAR_W_COLLAPSED : SIDEBAR_W)}>
        <div className="h-full rounded-2xl bg-white border border-[#E4E0EC]/80 p-3 space-y-2">
          <div className="h-9 rounded-xl bg-[#F1EFF6] animate-pulse mb-4" />
          {Array.from({ length: 9 }).map((_, i) => <div key={i} className="h-9 rounded-xl bg-[#F7F5FB] animate-pulse" />)}
        </div>
      </div>
      <div className={cn(collapsed ? CONTENT_ML_COLLAPSED : CONTENT_ML, "lg:mr-3")}>
        <div className="h-16 flex items-center px-4 lg:px-0 gap-3">
          <div className="h-10 w-72 bg-white rounded-xl border border-[#E4E0EC] animate-pulse" />
        </div>
        <main className="px-3 sm:px-4 lg:px-0 space-y-4">
          <div className="h-8 w-48 bg-[#E4E0EC]/70 rounded-lg animate-pulse" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-28 bg-white rounded-2xl border border-[#F1EFF6] animate-pulse" />)}
          </div>
          <div className="h-64 bg-white rounded-2xl border border-[#F1EFF6] animate-pulse" />
        </main>
      </div>
    </div>
  );
}

function AppLayoutInner({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { user, ready, emailVerified } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  // Plan or trial ended and not renewed: every page but Plan & billing and Support shows the locked page.
  const lock = useStudioLock(user?.role === "owner");
  const { features, menu } = useStudioMenu();
  // Phone Back closes the menu
  useBackClose(menuOpen, () => setMenuOpen(false));
  const [collapsed, setCollapsed] = useState(false);
  /** The StuPanel menu opened over the Website editor. */
  const [rail, setRail] = useState(false);
  const pathname = usePathname();
  const whole = useIsWholeWindow();

  useEffect(() => {
    try { setCollapsed(localStorage.getItem("sidebar_collapsed") === "true"); } catch { /* ignore */ }
  }, []);

  // Close the mobile menu whenever the route changes
  useEffect(() => { setMenuOpen(false); setRail(false); }, [pathname]);

  // Lock page scroll while the mobile menu is open
  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [menuOpen]);

  function toggleCollapsed() {
    setCollapsed(prev => {
      try { localStorage.setItem("sidebar_collapsed", String(!prev)); } catch { /* ignore */ }
      return !prev;
    });
  }

  // Auth guard — runs after AuthProvider has resolved
  useEffect(() => {
    if (!ready) return;
    const token = localStorage.getItem("access_token");
    const role = localStorage.getItem("user_role");
    if (!token) { router.replace(`/login?from=${encodeURIComponent(window.location.pathname + window.location.search)}`); return; }
    // The studio changed this person's role since they signed in (e.g. no longer a manager):
    // go by what the server says now, not what this browser remembers.
    if (user?.role && user.role !== role) {
      localStorage.setItem("user_role", user.role);
      if (user.role === "staff") { rememberPanel("member"); router.replace("/member/dashboard"); return; }
    }
    if (role === "staff") { router.replace("/member/dashboard"); return; }
    // Left before the first steps were finished: back to them (country, money and ready-made packages come from there).
    if (user?.role === "owner" && !user.impersonatedBy && user.company?.onboardingCompleted === false) { router.replace("/onboarding"); return; }
    // The studio is ready, but the page was closed before its web address was settled: once more, to say how it is.
    if (user?.role === "owner" && !user.impersonatedBy && pathname === "/dashboard" && addressOpen()) { router.replace("/onboarding"); return; }
    if (user?.role === "manager" && !canOpen(user, pathname)) { router.replace(homeFor(user)); return; }
    if (user?.role === "manager") rememberPanel("studio");
    if (!user) {
      // auth/me failed (bad token)
      localStorage.removeItem("access_token");
      localStorage.removeItem("user_role");
      router.replace("/login");
    }
  }, [ready, user, router, pathname]);

  if (!ready || (user?.role === "owner" && !user.impersonatedBy && user.company?.onboardingCompleted === false)) return <AppLayoutSkeleton collapsed={collapsed} />;

  // The Website editor (and a page that asks for it, like the Face Search settings) has its own menu and bar: on a computer it takes the whole window beside a narrow StuPanel menu.
  const editor = (pathname === "/website" || whole) && !lock.locked && canOpen(user, pathname) && !planLockedPage(pathname, features);

  // Phone bar: Home, the studio's 3 buttons (Settings → Menu), More.
  const mobileTabs = [
    { name: "Home", href: "/dashboard", icon: LayoutDashboard },
    ...phoneItems(menu).filter(i => !switchedOff(i.href, features)).map(i => ({ name: i.phoneName ?? i.name, href: i.href, icon: i.icon })),
  ];
  const moreActive = !mobileTabs.some(t => pathname === t.href || pathname.startsWith(t.href + "/"));

  return (
    <div className="min-h-full sp-shell">
      <div className="sp-scene" aria-hidden="true" />
      <PushBoot />
      <SetupNudge locked={lock.locked} />
      <PlanLimitPrompt canPay={canOpen(user, "/billing")} />
      <StudioBackdrop adopt={user?.role === "owner"} />
      {/* Desktop floating sidebar */}
      <div className={cn(
        "sp-vt-still hidden lg:block fixed z-30 transition-[width] duration-300",
        editor ? cn("top-0 bottom-0 left-0", rail ? "lg:w-[248px]" : "lg:w-[64px]") : cn("top-3 bottom-3 left-3", collapsed ? SIDEBAR_W_COLLAPSED : SIDEBAR_W)
      )}>
        <AppSidebar rail={editor} collapsed={editor ? !rail : collapsed} onToggle={editor ? () => setRail(v => !v) : toggleCollapsed} />
      </div>
      {editor && rail && <div className="hidden lg:block fixed inset-0 z-[29]" onClick={() => setRail(false)} aria-hidden="true" />}

      {/* Mobile menu drawer */}
      <div className={cn("lg:hidden fixed inset-0 z-50", menuOpen ? "pointer-events-auto" : "pointer-events-none")} aria-hidden={!menuOpen}>
        <div
          className={cn("absolute inset-0 bg-[#16141D]/45 backdrop-blur-[2px] transition-opacity duration-300", menuOpen ? "opacity-100" : "opacity-0")}
          onClick={() => setMenuOpen(false)}
        />
        <div className={cn(
          "absolute top-0 bottom-0 left-0 w-[86%] max-w-[320px] bg-white shadow-2xl rounded-r-2xl transition-transform duration-300",
          menuOpen ? "translate-x-0" : "-translate-x-full"
        )}>
          <AppSidebar isMobile onClose={() => setMenuOpen(false)} />
        </div>
      </div>

      {/* Main */}
      <div className={cn(
        "sp-vt-still flex flex-col min-h-full transition-[margin] duration-300",
        editor ? "lg:ml-[64px] lg:h-dvh lg:min-h-0 lg:overflow-hidden" : cn("lg:mr-3", collapsed ? CONTENT_ML_COLLAPSED : CONTENT_ML)
      )}>
        <div className={editor ? "contents lg:hidden" : "contents"}><AppHeader onMenuClick={() => setMenuOpen(true)} /></div>

        {!emailVerified && <VerificationBanner email={user?.email ?? ""} />}

        {/* Trial / plan ending / view-only banner */}
        <div className={cn("lg:overflow-hidden empty:hidden", !editor && "lg:rounded-xl lg:mb-3")}>
          <BillingBanner />
        </div>
        {/* The Website editor needs the height: there the notice waits in the bell and on every other page. */}
        <div className={cn("empty:hidden", editor ? "lg:hidden" : "lg:mb-3")}>
          <AnnouncementBanner />
        </div>

        <main className={cn("flex-1 min-w-0 overflow-x-clip px-3 sm:px-4 lg:px-0 pt-1 pb-28", editor ? "lg:pt-0 lg:pb-0 lg:min-h-0" : "lg:pb-8")}>
          <div key={pathname} className={cn("animate-in fade-in duration-300", editor ? "lg:h-full" : "slide-in-from-bottom-1")}>
            <ErrorBoundary>{lock.locked && !pathname.startsWith("/billing") && !pathname.startsWith("/support")
              ? (user?.role !== "owner" ? <LockedForTeam /> : lock.status?.access.mode === "read_only" ? <LockedStudio status={lock.status} />
                // Locked, and the plan itself is not known yet: never an empty page.
                : lock.failed ? <NotLoaded what="Your plan could not be read, so this page stays closed for now." onRetry={() => void refreshBilling()} className="py-24" /> : <Waiting s={{ state: "loading", retry: () => {} }} tall />)
              : !canOpen(user, pathname) ? null
              // A page the plan leaves out, opened by its address or an old link: say so and offer the plans.
              : planLockedPage(pathname, features) ? <NotInPlan href={planLockedPage(pathname, features)!} canPay={canOpen(user, "/billing")} />
              : children}</ErrorBoundary>
          </div>
        </main>

        <FloatingUploadPanel />
        <TellGuests />
        <LiveGoOn />

        {/* Mobile bottom tab bar */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 px-3 pb-[max(env(safe-area-inset-bottom),10px)] pt-2 pointer-events-none">
          <div className="sp-glass sp-tabbar pointer-events-auto mx-auto max-w-md flex items-stretch justify-around rounded-2xl bg-white/95 backdrop-blur border border-[#E4E0EC] shadow-[0_10px_30px_-10px_rgba(22,20,29,0.25)] px-1.5 py-1.5">
            {mobileTabs.filter(t => canOpen(user, t.href)).map((item) => {
              const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
              return (
                <Link key={item.name} href={item.href}
                  className={cn("flex-1 flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl transition-colors",
                    isActive ? "bg-[#F7F4FE] text-[#5B3FD0]" : "text-[#6B6680] active:bg-[#F7F5FB]")}>
                  <item.icon className="w-5 h-5" strokeWidth={isActive ? 2.4 : 2} />
                  <span className={cn("text-xs leading-none", isActive ? "font-semibold" : "font-medium")}>{item.name}</span>
                </Link>
              );
            })}
            <button onClick={() => setMenuOpen(true)}
              className={cn("flex-1 flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl transition-colors",
                moreActive ? "bg-[#F7F4FE] text-[#5B3FD0]" : "text-[#6B6680] active:bg-[#F7F5FB]")}>
              <LayoutGrid className="w-5 h-5" strokeWidth={moreActive ? 2.4 : 2} />
              <span className={cn("text-xs leading-none", moreActive ? "font-semibold" : "font-medium")}>More</span>
            </button>
          </div>
        </nav>
      </div>
    </div>
  );
}

/** Signs out after the studio's idle time (Settings → Security); nothing when it is "Never". */
function IdleGuard() {
  const { user, ready } = useAuth();
  return <IdleSignOut minutes={ready && user ? Number(user.company?.sessionTimeoutMinutes) || 0 : null} />;
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <IdleGuard />
      <AppLayoutInner>{children}</AppLayoutInner>
    </AuthProvider>
  );
}
