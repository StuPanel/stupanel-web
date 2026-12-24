"use client";

import { PanelSwitch } from "@/components/layout/panel-switch";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useState, useEffect } from "react";
import { ChevronsLeft, ChevronsRight, X, Settings, LifeBuoy, Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import { CHAT_READ_EVENT, loadChatUnread } from "@/lib/chat-unread";
import { LEADS_SEEN_EVENT, loadLeadUnseen } from "@/lib/lead-unseen";
import { loadSupportUnread, SUPPORT_READ_EVENT } from "@/lib/support";
import { canOpen, homeFor } from "@/lib/access";
import { useAuth } from "@/context/auth-context";
import { StudioSwitcher } from "@/components/layout/studio-switcher";
import { Tile, type TileColor } from "@/components/ui/apple";
import { AccountMenu } from "@/components/layout/account-menu";
import { arrange, MY_WORK, ownOff, planLocked, useStudioMenu, type MenuItem } from "@/lib/studio-menu";
import { useMyWork } from "@/lib/my-work";
import { askConfirm, notify } from "@/components/feedback";

/** Below the groups, the same for every studio: Settings and Support. WhatsApp templates live in Settings → Messages, for managers too. */
const BOTTOM = [
  { id: "settings", name: "Settings", href: "/settings", icon: Settings, color: "ink" as TileColor },
  { id: "support", name: "Support", href: "/support", icon: LifeBuoy, color: "teal" as TileColor },
];

interface AppSidebarProps {
  onClose?: () => void;
  isMobile?: boolean;
  collapsed?: boolean;
  onToggle?: () => void;
  /** Beside the Website editor: against the edge and quiet, so the editor's own menu leads. */
  rail?: boolean;
}

export function BrandMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <Image
      src="/brand/stupanel-icon-128.png"
      alt="StuPanel"
      width={size}
      height={size}
      className={cn("object-contain flex-shrink-0", className)}
      priority
    />
  );
}

export function AppSidebar({ onClose, isMobile, collapsed, onToggle, rail }: AppSidebarProps) {
  const pathname = usePathname();
  const { companyLogo, companyName, user } = useAuth();
  // The studio's own menu (Settings → Menu); managers only see the parts the owner gave them;
  // features switched off in Settings are not in the menu; ones the plan leaves out stay, with a lock.
  const { features, menu } = useStudioMenu();
  const working = !!useMyWork()?.on;
  const groups = arrange(menu)
    .map(g => ({ ...g, items: g.items.filter(i => !i.hidden && canOpen(user, i.href) && !ownOff(i.href, features)) }))
    .map(g => (working && g.id === "top" ? { ...g, items: [...g.items, { ...MY_WORK, hidden: false }] } : g))
    .filter(g => g.items.length > 0);
  const bottom = BOTTOM.filter(i => canOpen(user, i.href));
  const [chatUnread, setChatUnread] = useState(0);
  /** New leads nobody has opened the Leads page for yet (website bookings…). */
  const [leadsNew, setLeadsNew] = useState(0);
  const leadsAllowed = canOpen(user, "/leads");

  // Chat unread — poll only when tab is visible, and right after something is read
  useEffect(() => {
    if (!localStorage.getItem("access_token")) return;
    const load = () => {
      if (document.visibilityState !== "visible") return;
      loadChatUnread().then(d => { if (d) setChatUnread(d.total); });
    };
    load();
    document.addEventListener("visibilitychange", load);
    window.addEventListener(CHAT_READ_EVENT, load);
    const interval = setInterval(load, 60000);
    return () => {
      document.removeEventListener("visibilitychange", load);
      window.removeEventListener(CHAT_READ_EVENT, load);
      clearInterval(interval);
    };
  }, []);

  // New leads — the same rhythm: when the tab is visible, every minute, and right after the Leads page opened.
  useEffect(() => {
    if (!leadsAllowed || !localStorage.getItem("access_token")) return;
    const load = () => {
      if (document.visibilityState !== "visible") return;
      loadLeadUnseen().then(n => { if (n !== null) setLeadsNew(n); });
    };
    load();
    document.addEventListener("visibilitychange", load);
    window.addEventListener(LEADS_SEEN_EVENT, load);
    const interval = setInterval(load, 60000);
    return () => {
      document.removeEventListener("visibilitychange", load);
      window.removeEventListener(LEADS_SEEN_EVENT, load);
      clearInterval(interval);
    };
  }, [leadsAllowed]);

  // Answers from StuPanel nobody here has read yet: every 3 minutes, and right after one was read.
  const [supportNew, setSupportNew] = useState(0);
  useEffect(() => {
    if (!localStorage.getItem("access_token")) return;
    const load = () => {
      if (document.visibilityState !== "visible") return;
      loadSupportUnread().then(n => { if (n !== null) setSupportNew(n); });
    };
    load();
    document.addEventListener("visibilitychange", load);
    window.addEventListener(SUPPORT_READ_EVENT, load);
    const interval = setInterval(load, 180000);
    return () => {
      document.removeEventListener("visibilitychange", load);
      window.removeEventListener(SUPPORT_READ_EVENT, load);
      clearInterval(interval);
    };
  }, []);

  const wide = !collapsed;

  const router = useRouter();
  /** A page the plan leaves out: say so, and offer the plans (owners and managers who can open Plan & billing). */
  async function askUpgrade(name: string) {
    if (isMobile) onClose?.();
    if (!canOpen(user, "/billing")) return notify(`${name} is not part of the studio's plan. Ask the studio owner to change the plan.`);
    const go = await askConfirm({
      title: `${name} is not in your plan`,
      message: `Your plan does not include ${name}. Move to a plan that has it and it opens at once. Nothing you have made is lost.`,
      confirmLabel: "See plans", cancelLabel: "Not now",
    });
    if (go) router.push("/billing");
  }

  const navLink = (item: Pick<MenuItem, "id" | "name" | "href" | "icon" | "color">) => {
    const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
    if (planLocked(item.href, features)) {
      return (
        <li key={item.id}>
          <button
            type="button"
            title={collapsed ? `${item.name} (not in your plan)` : undefined}
            aria-label={`${item.name}, not in your plan`}
            onClick={() => askUpgrade(item.name)}
            className={cn(
              "group relative w-full flex items-center rounded-[12px] text-sm text-left transition-colors text-[#6B6680] font-medium hover:bg-[#F5F3FA]",
              wide ? "gap-3 px-2 h-10" : "justify-center p-1.5",
            )}
          >
            <Tile icon={item.icon} color={item.color} size={wide ? 26 : 30} className="opacity-60" />
            {wide && <span className="flex-1 truncate">{item.name}</span>}
            {wide
              ? <Lock className="w-3.5 h-3.5 text-[#8A8599] flex-shrink-0" aria-hidden="true" />
              : <span className="absolute top-1 right-1 w-3.5 h-3.5 rounded-full bg-white flex items-center justify-center"><Lock className="w-2.5 h-2.5 text-[#6B6680]" aria-hidden="true" /></span>}
          </button>
        </li>
      );
    }
    return (
      <li key={item.id}>
        <Link
          href={item.href}
          title={collapsed ? item.name : undefined}
          onClick={isMobile ? onClose : undefined}
          className={cn(
            "group relative flex items-center rounded-[12px] text-sm transition-colors",
            wide ? "gap-3 px-2 h-10" : "justify-center p-1.5",
            isActive ? "bg-[#EEE8FD] text-[#5B3FD0] font-bold" : "text-[#17151F] font-medium hover:bg-[#F5F3FA]"
          )}
        >
          <Tile icon={item.icon} color={item.color} size={wide ? 26 : 30}
            className={cn("transition-transform", !isActive && "group-hover:scale-105")} />
          {wide && <span className="flex-1 truncate">{item.name}</span>}
          {item.href === "/leads" && leadsNew > 0 && !isActive && (
            wide
              ? <span className="h-5 min-w-5 px-1.5 rounded-full bg-[#E5484D] text-white text-xs font-bold flex items-center justify-center" aria-label={`${leadsNew} new lead${leadsNew > 1 ? "s" : ""}`}>
                  {leadsNew > 9 ? "9+" : leadsNew}
                </span>
              : <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#E5484D] ring-2 ring-white" aria-label={`${leadsNew} new leads`} />
          )}
          {item.href === "/support" && supportNew > 0 && !isActive && (
            wide
              ? <span className="h-5 min-w-5 px-1.5 rounded-full bg-[#7D5CEF] text-white text-xs font-bold flex items-center justify-center" aria-label={`${supportNew} new answer${supportNew > 1 ? "s" : ""}`}>
                  {supportNew > 9 ? "9+" : supportNew}
                </span>
              : <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#7D5CEF] ring-2 ring-white" aria-label={`${supportNew} new answers`} />
          )}
          {item.href === "/chat" && chatUnread > 0 && !isActive && (
            wide
              ? <span className="h-5 min-w-5 px-1.5 rounded-full bg-[#7D5CEF] text-white text-xs font-bold flex items-center justify-center">
                  {chatUnread > 9 ? "9+" : chatUnread}
                </span>
              : <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#7D5CEF] ring-2 ring-white" />
          )}
        </Link>
      </li>
    );
  };

  return (
    <aside className={cn(
      "flex flex-col w-full h-full bg-white overflow-hidden",
      isMobile ? "" : rail ? cn("border-r border-[#E4E0EC]", collapsed ? "[&_nav]:[scrollbar-width:none] [&_nav]:grayscale-[.75] [&_nav]:opacity-80 [&_nav]:transition [&_nav]:hover:grayscale-0 [&_nav]:hover:opacity-100" : "shadow-2xl") : "sp-glass rounded-2xl border border-[#E4E0EC]/80 shadow-[0_8px_30px_-12px_rgba(91,63,208,0.18)]"
    )}>
      {/* Brand */}
      <div className={cn("flex items-center flex-shrink-0 pt-4 pb-3", wide ? "px-4 justify-between" : "flex-col gap-2 px-2")}>
        <Link href="/dashboard" onClick={isMobile ? onClose : undefined} className="flex items-center gap-2.5 min-w-0">
          <BrandMark size={34} />
          {wide && <span className="font-extrabold text-[17px] tracking-tight text-[#17151F]">StuPanel</span>}
        </Link>
        {!isMobile && (
          <button
            onClick={onToggle}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="p-1.5 rounded-lg text-[#8A8599] hover:text-[#5B3FD0] hover:bg-[#F7F4FE] transition-colors"
          >
            {collapsed ? <ChevronsRight className="w-4 h-4" /> : <ChevronsLeft className="w-4 h-4" />}
          </button>
        )}
        {isMobile && (
          <button onClick={onClose} className="p-2 -mr-1 rounded-lg hover:bg-[#F1EFF6]" aria-label="Close menu">
            <X className="w-5 h-5 text-[#6B6680]" />
          </button>
        )}
      </div>

      {/* Studio identity */}
      <div className={cn("flex-shrink-0", wide ? "px-3 pb-3" : "px-2 pb-3 flex justify-center")}>
        <StudioSwitcher name={companyName} logo={companyLogo} sub="Studio workspace" compact={!wide} />
      </div>
      {user?.role === "manager" && (
        <div className={cn("flex-shrink-0", wide ? "px-3 pb-3" : "px-2 pb-3 flex justify-center")}>
          <PanelSwitch current="studio" studioHref={homeFor(user)} compact={!wide} onNavigate={isMobile ? onClose : undefined} />
        </div>
      )}

      {/* Navigation: the studio's groups, then Settings and Support */}
      <nav className={cn("flex-1 overflow-y-auto pb-3 space-y-3.5", wide ? "px-2.5" : "px-2")}>
        {groups.map((group, gi) => (
          <div key={group.id}>
            {group.title && wide && <p className="text-xs font-bold text-[#6B6680] px-2.5 mb-1">{group.title}</p>}
            {!wide && gi > 0 && <div className="h-px bg-[#F1EFF6] mx-2 mb-2" />}
            <ul className="space-y-px">
              {group.items.map(navLink)}
            </ul>
          </div>
        ))}
        {bottom.length > 0 && (
          <div className="pt-2.5 border-t border-[#F1EFF6]">
            <ul className="space-y-px">
              {bottom.map(navLink)}
            </ul>
          </div>
        )}
      </nav>

      {/* You: profile, plan, settings, log out */}
      <div className={cn("flex-shrink-0 border-t border-[#F1EFF6]", wide ? "p-2" : "p-2 flex justify-center")}>
        <AccountMenu variant={wide ? "sidebar" : "collapsed"} side={isMobile ? "top" : "right"} onNavigate={isMobile ? onClose : undefined} />
      </div>
    </aside>
  );
}
