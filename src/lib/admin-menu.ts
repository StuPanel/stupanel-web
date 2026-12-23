/**
 * Super Admin's menu: the one list the side menu, the phone bar, Settings → Menu and the "may this person open this
 * page?" check all read. Pages that belong together share one item and switch with tabs (admin/_components/admin-tabs.tsx).
 * Every setting has a line in Settings (admin/settings/layout.tsx), not in the menu.
 * A new page: add it here with a new id; it then also shows for people who changed their own menu.
 */
import {
  Building2, ClipboardList, CreditCard, Globe, HardDrive, Hourglass, LayoutDashboard, LifeBuoy, MailCheck, Megaphone, MessageCircle,
  Music2, PackagePlus, Receipt, ScanFace, Server, ShieldAlert, TrendingUp, Users, Wallet, Wand2,
} from "lucide-react";
import { arrangeMenu, type MenuChoice } from "@/lib/studio-menu";
import { can, type PlatformUser } from "@/lib/platform-api";

export type Waiting = { payments: number; creditOrders: number; recovery: number; support: number };
export type AdminItem = {
  id: string; label: string; href: string; icon: React.ComponentType<{ className?: string }>; perm: string;
  /** Other pages of the same item (its tabs, old addresses) */ also?: string[];
  /** Which "waiting" count shows next to it */ wait?: keyof Waiting;
  /** Shorter name for the phone bar */ phoneName?: string;
};
export type AdminGroup = { id: string; label: string; items: AdminItem[] };

export const ADMIN_MENU: AdminGroup[] = [
  { id: "top", label: "", items: [
    { id: "dashboard", label: "Dashboard", href: "/admin/dashboard", icon: LayoutDashboard, perm: "dashboard.view", phoneName: "Home" },
    { id: "support", label: "Support", href: "/admin/support", icon: MessageCircle, perm: "support.view", wait: "support" },
  ] },
  { id: "studios", label: "Studios", items: [
    { id: "studios", label: "Studios", href: "/admin/studios", icon: Building2, perm: "studios.view" },
    { id: "users", label: "Users", href: "/admin/users", icon: Users, perm: "users.view" },
    { id: "trials", label: "Trials", href: "/admin/trials", icon: Hourglass, perm: "studios.view" },
    { id: "recovery", label: "Account recovery", href: "/admin/recovery", icon: LifeBuoy, perm: "studios.view", wait: "recovery", phoneName: "Recovery" },
    { id: "notices", label: "Notices", href: "/admin/notices", icon: Megaphone, perm: "content.manage", also: ["/admin/broadcast"] },
  ] },
  { id: "money", label: "Money", items: [
    { id: "payments", label: "Payments", href: "/admin/billing", icon: Wallet, perm: "billing.view", also: ["/admin/revenue"], wait: "payments" },
    { id: "plans", label: "Plans & coupons", href: "/admin/plans", icon: CreditCard, perm: "billing.view", also: ["/admin/coupons"], phoneName: "Plans" },
    { id: "costs", label: "StuPanel costs", href: "/admin/costs", icon: Receipt, perm: "billing.view", phoneName: "Costs" },
    { id: "growth", label: "Growth", href: "/admin/growth", icon: TrendingUp, perm: "reports.view" },
  ] },
  // Studios' own websites. StuPanel's marketing site (stupanel.com) gets its own "StuPanel.com" group, never mixed with this one.
  { id: "sites", label: "Studio sites", items: [
    { id: "websites", label: "All studio sites", href: "/admin/websites", icon: Globe, perm: "studios.view", phoneName: "Sites" },
    { id: "site-texts", label: "Text templates", href: "/admin/site-texts", icon: Wand2, perm: "content.manage", phoneName: "Texts" },
    { id: "ready-packages", label: "Ready-made packages", href: "/admin/ready-packages", icon: PackagePlus, perm: "content.manage", phoneName: "Packages" },
  ] },
  { id: "products", label: "Products", items: [
    { id: "face-search", label: "AI Face Search", href: "/admin/face-search", icon: ScanFace, perm: "settings.manage", wait: "creditOrders", phoneName: "Face AI" },
    { id: "music", label: "Music", href: "/admin/music", icon: Music2, perm: "content.manage" },
  ] },
  { id: "system", label: "System", items: [
    { id: "health", label: "Health", href: "/admin/system", icon: Server, perm: "settings.manage" },
    { id: "storage", label: "Storage", href: "/admin/storage", icon: HardDrive, perm: "reports.view" },
    { id: "emails", label: "Emails", href: "/admin/emails", icon: MailCheck, perm: "reports.view", also: ["/admin/email-logs", "/admin/email-failures"] },
  ] },
  { id: "security", label: "Security", items: [
    { id: "sign-ins", label: "Studio sign-ins", href: "/admin/security", icon: ShieldAlert, perm: "security.manage", phoneName: "Sign-ins" },
    { id: "logs", label: "Logs", href: "/admin/activity", icon: ClipboardList, perm: "audit.view", also: ["/admin/audit-logs"] },
  ] },
];

export const ADMIN_ITEMS = ADMIN_MENU.flatMap(g => g.items);
/** Never hidden (Settings, My account and Log out sit under the menu and are always there). */
export const ADMIN_ALWAYS = ["dashboard"];
/** The phone bar's buttons, in order; the first four the person may open are shown, then More. */
const PHONE_ORDER = ["dashboard", "support", "payments", "costs", "studios", "users", "trials", "websites", "music", "emails", "logs"];

const inside = (pathname: string, href: string) => pathname === href || pathname.startsWith(href + "/");
export const isOn = (pathname: string, i: AdminItem) => [i.href, ...(i.also ?? [])].some(h => inside(pathname, h));
/** The menu page an address belongs to, or null (Settings, My account). */
export const itemFor = (pathname: string) => ADMIN_ITEMS.find(i => isOn(pathname, i)) ?? null;

/** Pages of Settings only some roles may open (the rest of Settings is for everyone on the team). */
const SETTINGS_PERM: Record<string, string> = {
  "/admin/settings/team": "team.manage", "/admin/settings/support": "support.manage", "/admin/settings/payments": "settings.manage",
  /* either one opens it; the page shows the parts each may change */ "/admin/settings/trials": "settings.manage,plans.manage",
  "/admin/settings/cost-categories": "billing.approve", "/admin/settings/websites": "settings.manage",
  "/admin/settings/face-search": "settings.manage", "/admin/settings/music": "content.manage", "/admin/settings/logs": "settings.manage",
};
/** May this person open this address? Pages not listed are for everyone on the team. */
export function mayOpen(user: PlatformUser | null, pathname: string) {
  const perm = itemFor(pathname)?.perm ?? SETTINGS_PERM[pathname];
  return !perm || perm.split(",").some(p => can(user, p));
}

/** The person's menu: their order, only pages their role opens. Hidden ones are kept with `hidden: true`. */
export function adminMenu(user: PlatformUser | null) {
  return arrangeMenu(ADMIN_MENU, ADMIN_ALWAYS, user?.menu).map(g => ({ ...g, items: g.items.filter(i => can(user, i.perm)) })).filter(g => g.items.length);
}
export type ShownGroup = ReturnType<typeof adminMenu>[number];

/** The four phone buttons. A saved one the role no longer opens is filled from the usual order. */
export function adminPhone(user: PlatformUser | null): AdminItem[] {
  return [...(user?.menu?.phone ?? []), ...PHONE_ORDER].filter((id, i, a) => a.indexOf(id) === i)
    .map(id => ADMIN_ITEMS.find(i => i.id === id)).filter((i): i is AdminItem => !!i && can(user, i.perm)).slice(0, 4);
}

/**
 * What to save. Items this person's role can't open are not on their screen; they keep the place they had, so nothing
 * is lost if their role changes later.
 */
export function toChoice(groups: ShownGroup[], phone: string[], before: MenuChoice | null | undefined): MenuChoice {
  const shown = new Set(groups.flatMap(g => g.items.map(i => i.id)));
  const rest = (before?.hidden ?? []).filter(id => !shown.has(id));
  return {
    groups: groups.map(g => ({ id: g.id, items: g.items.map(i => i.id) })),
    hidden: [...groups.flatMap(g => g.items.filter(i => i.hidden).map(i => i.id)), ...rest],
    phone,
  };
}
