"use client";

/**
 * Admin Settings. Rules for this folder:
 *  - Every setting lives here and only here, on its own page inside this frame. A line in the list never leaves Settings.
 *  - Lists people work with every day (plans, coupons, packs, music tags, text templates) are not settings: they stay on their pages.
 *  - A new setting gets a line in PARTS and its own folder; if only some roles may open it, also a line in SETTINGS_PERM (lib/admin-menu.ts).
 * On a computer the list stays in its place while the page scrolls. On a phone the list is the first screen.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronLeft, ChevronRight, ClipboardList, CreditCard, Globe, Hourglass, ListOrdered, MessageCircle, Music2, Receipt, ScanFace, ShieldCheck, UsersRound } from "lucide-react";
import { cn } from "@/lib/utils";
import { mayOpen } from "@/lib/admin-menu";
import { getPlatformUser } from "@/lib/platform-api";

type Part = { label: string; sub: string; href: string; icon: React.ElementType };
const PARTS: { group: string; items: Part[] }[] = [
  { group: "Yours", items: [
    { label: "Menu", sub: "Order, hidden pages, phone buttons", href: "/admin/settings/menu", icon: ListOrdered },
    { label: "Sign-in & security", sub: "Stay signed in, app code, password, devices", href: "/admin/settings/security", icon: ShieldCheck },
  ] },
  { group: "Team", items: [
    { label: "Team & roles", sub: "Who can sign in here and what they can do", href: "/admin/settings/team", icon: UsersRound },
    { label: "Support desk", sub: "Who gets tickets, answer times", href: "/admin/settings/support", icon: MessageCircle },
  ] },
  { group: "Money", items: [
    { label: "Payment numbers", sub: "Where studios send money", href: "/admin/settings/payments", icon: CreditCard },
    { label: "Free trial", sub: "Days, limits, launch day", href: "/admin/settings/trials", icon: Hourglass },
    { label: "Cost categories", sub: "Groups for StuPanel's own costs", href: "/admin/settings/cost-categories", icon: Receipt },
  ] },
  { group: "Products", items: [
    { label: "Studio websites", sub: "How long addresses are held", href: "/admin/settings/websites", icon: Globe },
    { label: "AI Face Search", sub: "On or off, welcome credits, monthly limit", href: "/admin/settings/face-search", icon: ScanFace },
    { label: "Music", sub: "Song order, instrumental, AI keys", href: "/admin/settings/music", icon: Music2 },
  ] },
  { group: "System", items: [
    { label: "Logs", sub: "How long each log is kept", href: "/admin/settings/logs", icon: ClipboardList },
  ] },
];

export default function AdminSettingsLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const me = getPlatformUser();
  const parts = PARTS.map(g => ({ ...g, items: g.items.filter(i => !me || mayOpen(me, i.href)) })).filter(g => g.items.length);
  const home = pathname === "/admin/settings";
  return (
    <div className="lg:flex lg:items-start">
      <nav aria-label="Settings" className={cn("lg:block lg:sticky lg:top-0 lg:h-dvh lg:w-60 lg:flex-shrink-0 lg:overflow-y-auto lg:border-r lg:border-slate-800 p-6 lg:px-3 lg:py-8", !home && "hidden")}>
        <p className="text-2xl font-bold text-white mb-5 lg:px-3">Settings</p>
        <div className="space-y-5 lg:space-y-4">
          {parts.map(g => (
            <div key={g.group}>
              <p className="text-xs font-semibold text-slate-500 px-1 lg:px-3 mb-1.5 lg:mb-1">{g.group}</p>
              <div className="rounded-xl border border-slate-700 bg-slate-800 divide-y divide-slate-700/60 overflow-hidden lg:rounded-none lg:border-0 lg:bg-transparent lg:divide-y-0 lg:space-y-0.5 lg:overflow-visible">
                {g.items.map(i => {
                  const on = pathname === i.href || pathname.startsWith(i.href + "/");
                  return (
                    <Link key={i.href} href={i.href} aria-current={on ? "page" : undefined}
                      className={cn("flex items-center gap-3 px-4 py-3 text-sm transition-colors lg:px-3 lg:py-2 lg:rounded-lg lg:border",
                        on ? "text-indigo-300 lg:bg-indigo-600/20 lg:border-indigo-600/30" : "text-slate-200 lg:text-slate-300 hover:bg-slate-700/50 lg:hover:bg-slate-800 hover:text-white lg:border-transparent")}>
                      <i.icon className={cn("w-4 h-4 flex-shrink-0", on ? "text-indigo-400" : "text-slate-400")} />
                      <span className="flex-1 min-w-0"><span className="block font-medium">{i.label}</span><span className="lg:hidden block text-xs text-slate-400 mt-0.5">{i.sub}</span></span>
                      <ChevronRight className="lg:hidden w-4 h-4 text-slate-500" />
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </nav>
      <div className={cn("flex-1 min-w-0", home && "hidden lg:block")}>
        <Link href="/admin/settings" className="lg:hidden inline-flex items-center gap-1 h-10 px-5 pt-4 text-sm font-semibold text-indigo-300"><ChevronLeft className="w-4 h-4" />Settings</Link>
        {children}
      </div>
    </div>
  );
}
