"use client";

/**
 * The studio's side menu: one list used by the desktop sidebar, the phone menu panel,
 * the phone bottom bar and Settings → Menu.
 *
 * StuPanel's order is below. A studio owner can hide items, change the order inside a group,
 * change the order of the groups and pick the 3 middle phone buttons (Settings → Menu).
 * That choice is saved in the studio settings (`menu`) and is the same for everyone in the studio.
 */
import { useEffect, useState } from "react";
import {
  LayoutDashboard, CalendarDays, Users, Camera, CreditCard, Package, ImageIcon, BarChart3,
  MessageCircle, FileText, Wrench, Wallet, Landmark, Handshake, Receipt, Target, Music2, Images,
  ScanFace, FileSignature, UserCog, Globe, BookOpen, ListMusic, ClipboardList, Aperture,
} from "lucide-react";
import type { TileColor } from "@/components/ui/apple";
import { API_URL as API, apiFetch } from "@/lib/api";

export type MenuItem = { id: string; name: string; href: string; icon: React.ElementType; color: TileColor; phoneName?: string };
export type MenuGroup = { id: string; title: string; items: MenuItem[] };

const I = (id: string, name: string, href: string, icon: React.ElementType, color: TileColor, phoneName?: string): MenuItem =>
  ({ id, name, href, icon, color, phoneName });

/** StuPanel's order. The first group has no title. */
export const DEFAULT_MENU: MenuGroup[] = [
  { id: "top", title: "", items: [
    I("dashboard", "Dashboard", "/dashboard", LayoutDashboard, "violet", "Home"),
    I("programs", "Programs", "/programs", Camera, "deep"),
    I("calendar", "Calendar", "/calendar", CalendarDays, "red"),
    I("clients", "Clients", "/clients", Users, "blue"),
    I("chat", "Chat", "/chat", MessageCircle, "green"),
  ] },
  { id: "bookings", title: "Bookings", items: [
    I("leads", "Leads", "/leads", Target, "violet"),
    I("quotes", "Quotes", "/quotes", FileText, "deep"),
    I("contracts", "Contracts", "/contracts", FileSignature, "ink"),
    I("packages", "Packages", "/packages", Package, "violet"),
    I("referrals", "Referrals", "/referrals", Handshake, "teal"),
    I("website", "Website", "/website", Globe, "violet"),
  ] },
  { id: "delivery", title: "Delivery & gallery", items: [
    I("delivery", "Delivery", "/delivery", ImageIcon, "teal"),
    I("photo-selection", "Photo Selection", "/photo-selection", Images, "red", "Selection"),
    I("album-studio", "Album Studio", "/album-studio", BookOpen, "red", "Albums"),
    I("face-search", "AI Face Search", "/face-search", ScanFace, "violet", "Face Search"),
    I("music-selection", "Music Selection", "/music-selection", ListMusic, "orchid", "Songs"),
    I("music", "Music Library", "/music", Music2, "orchid", "Music"),
  ] },
  { id: "money", title: "Money", items: [
    I("invoices", "Invoices", "/invoices", Receipt, "orchid"),
    I("payments", "Payments", "/payments", CreditCard, "green", "Money"),
    I("accounts", "Accounts", "/accounts", Landmark, "blue"),
    I("reports", "Reports", "/reports", BarChart3, "blue"),
  ] },
  { id: "team", title: "Team & gear", items: [
    I("team", "Team", "/team", UserCog, "blue"),
    I("team-pay", "Team pay", "/team-pay", Wallet, "green"),
    I("equipment", "Equipment", "/equipment", Wrench, "ink"),
    I("activity", "Activity log", "/activity", ClipboardList, "ink", "Activity"),
  ] },
];

/** The owner's own shoots, editing and pay: under Chat, only while the owner is on the team (lib/my-work.ts). */
export const MY_WORK = I("my-work", "My work", "/my-work", Aperture, "ink");
export const ALL_ITEMS = DEFAULT_MENU.flatMap(g => g.items);
/** Always in the menu (Settings sits at the bottom of the sidebar and is never hidden). */
export const ALWAYS = ["dashboard"];
export const DEFAULT_PHONE = ["programs", "calendar", "payments"];

export type MenuChoice = { groups: { id: string; items: string[] }[]; hidden: string[]; phone: string[] };
export type Features = { photoSelection?: boolean; musicSelection?: boolean; /** Plan switches the studio's plan leaves out */ planOff?: string[] };
/** Menu pages and the plan switch each needs (Super Admin → Plans → What's included). */
export const PLAN_KEY: Record<string, string[]> = { "/photo-selection": ["photo_selection"], "/album-studio": ["photo_selection", "album_studio"], "/face-search": ["face_search"], "/music": ["music_library"], "/music-selection": ["music_library"], "/website": ["website"] };
export const EMPTY_CHOICE: MenuChoice = { groups: [], hidden: [], phone: [] };

/**
 * StuPanel's menu with the studio's choice put on top. Items StuPanel adds later appear in their usual group;
 * unknown ids are skipped. Hidden items are kept here with `hidden: true` (Settings → Menu shows them).
 */
export type ArrangedItem = MenuItem & { hidden: boolean };
export type ArrangedGroup = Omit<MenuGroup, "items"> & { items: ArrangedItem[] };
export function arrange(choice: MenuChoice | null | undefined): ArrangedGroup[] {
  return arrangeMenu(DEFAULT_MENU, ALWAYS, choice);
}
/** The same for any menu (Super Admin's too: lib/admin-menu.ts). */
export function arrangeMenu<I extends { id: string }, G extends { id: string }>(menu: (G & { items: I[] })[], always: string[], choice: MenuChoice | null | undefined): (Omit<G, "items"> & { items: (I & { hidden: boolean })[] })[] {
  const c = choice ?? EMPTY_CHOICE;
  const hidden = new Set((c.hidden ?? []).filter(id => !always.includes(id)));
  const groupOrder = [...(c.groups ?? []).map(g => g.id).filter(id => menu.some(d => d.id === id)), ...menu.map(d => d.id)]
    .filter((id, i, a) => a.indexOf(id) === i);
  return groupOrder.map(gid => {
    const def = menu.find(d => d.id === gid)!;
    const saved = (c.groups ?? []).find(g => g.id === gid)?.items ?? [];
    const ids = [...saved.filter(id => def.items.some(i => i.id === id)), ...def.items.map(i => i.id)].filter((id, i, a) => a.indexOf(id) === i);
    return { ...def, items: ids.map(id => ({ ...def.items.find(i => i.id === id)!, hidden: hidden.has(id) })) };
  });
}

/** The 3 middle phone buttons (Home and More are always there). */
export function phoneItems(choice: MenuChoice | null | undefined): MenuItem[] {
  const ids = (choice?.phone?.length === 3 ? choice.phone : DEFAULT_PHONE);
  return ids.map(id => ALL_ITEMS.find(i => i.id === id)).filter((x): x is MenuItem => !!x && x.id !== "dashboard");
}

/** Pages a studio switched off in their own settings leave the menu by themselves. */
export function ownOff(href: string, f: Features | null | undefined) {
  return ((href === "/photo-selection" || href === "/album-studio") && f?.photoSelection === false) || ((href === "/music" || href === "/music-selection") && f?.musicSelection === false);
}
/** Pages the studio's plan leaves out. The side menu keeps them, with a lock that leads to the plans. */
export function planLocked(href: string, f: Features | null | undefined) {
  return (PLAN_KEY[href] ?? []).some((k) => !!f?.planOff?.includes(k));
}
/** The plan-locked menu page this address belongs to ("/album-studio/new" → "/album-studio"), or null. */
export function planLockedPage(pathname: string, f: Features | null | undefined): string | null {
  const href = Object.keys(PLAN_KEY).find((h) => pathname === h || pathname.startsWith(h + "/"));
  return href && planLocked(href, f) ? href : null;
}
/** Off for either reason (the phone bar and Settings → Menu leave these out). */
export function switchedOff(href: string, f: Features | null | undefined) {
  return ownOff(href, f) || planLocked(href, f);
}

// ── Loaded once per session, updated at once when Settings saves ──────────────
type Loaded = { features: Features | null; menu: MenuChoice | null };
let cache: Loaded | null = null;
let loading: Promise<void> | null = null;
export const MENU_EVENT = "sp:menu";

/** Settings calls this after saving features or the menu, so the sidebar and phone bar change at once. */
export function announceMenu(next: Partial<Loaded>) {
  const keep = cache?.features?.planOff;
  cache = { features: cache?.features ?? null, menu: cache?.menu ?? null, ...next };
  if (next.features && !next.features.planOff && keep) cache.features = { ...next.features, planOff: keep };
  window.dispatchEvent(new CustomEvent(MENU_EVENT));
}

export function useStudioMenu(): Loaded {
  const [state, setState] = useState<Loaded>(cache ?? { features: null, menu: null });
  useEffect(() => {
    let alive = true;
    const sync = () => { if (alive && cache) setState(cache); };
    if (!cache && !loading && typeof window !== "undefined" && localStorage.getItem("access_token")) {
      loading = apiFetch(`${API}/companies/settings`).then(r => (r.ok ? r.json() : null))
        .then(d => { if (d) cache = { features: { ...(d.features ?? {}), planOff: Array.isArray(d.planOff) ? d.planOff : [] }, menu: d.menu ?? null }; })
        .catch(() => {}).finally(() => { loading = null; window.dispatchEvent(new CustomEvent(MENU_EVENT)); });
    }
    window.addEventListener(MENU_EVENT, sync);
    sync();
    return () => { alive = false; window.removeEventListener(MENU_EVENT, sync); };
  }, []);
  return state;
}

/** Forget the loaded menu (another studio was opened). */
export function resetStudioMenu() { cache = null; }
