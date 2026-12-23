"use client";

/**
 * Studio notifications (GET /dashboard/notifications) — shared by the bell panel and the Notifications page.
 * Read / dismissed are saved on the server for this user, so every device shows the same (22-Dec);
 * this device keeps a copy (localStorage) so the bell updates at once.
 */
import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle, Bell, CalendarDays, FileSignature, MailX, FileText, Clock, DollarSign, Film, Images, Music2, PhoneCall, Plus, ShieldAlert, Users,
} from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import type { TileColor } from "@/components/ui/apple";

export interface Notif {
  /** Where a problem is put right */ path?: string;
  id: string; type: string; priority: "high" | "medium" | "low";
  title: string; body: string; bookingId?: string; bookingNumber?: string; leadId?: string; galleryId?: string; contractId?: string; quoteId?: string; /** a team member (rate change asked) */ memberId?: string; createdAt: string;
  client?: { firstName: string; lastName?: string | null; phone?: string | null };
}

export const TYPE_META: Record<string, { icon: typeof Bell; color: TileColor; label: string }> = {
  upcoming: { icon: CalendarDays, color: "blue", label: "Upcoming" },
  overdue: { icon: AlertTriangle, color: "red", label: "Overdue" },
  stuck: { icon: Clock, color: "ink", label: "Stuck" },
  payment: { icon: DollarSign, color: "orchid", label: "Payment due" },
  new: { icon: Plus, color: "green", label: "New program" },
  review: { icon: Film, color: "violet", label: "To review" },
  music: { icon: Music2, color: "orchid", label: "Music" },
  photos: { icon: Images, color: "red", label: "Photos" },
  contract: { icon: FileSignature, color: "green", label: "Contract" },
  quote: { icon: FileText, color: "deep", label: "Quote" },
  lead: { icon: PhoneCall, color: "deep", label: "Lead" },
  backup: { icon: ShieldAlert, color: "red", label: "Backup" },
  team: { icon: Users, color: "blue", label: "Team" },
  rates: { icon: DollarSign, color: "green", label: "Rate change" },
  mail: { icon: MailX, color: "red", label: "Email not delivered" },
  problem: { icon: AlertTriangle, color: "red", label: "Did not go through" },
  pay_claim: { icon: DollarSign, color: "green", label: "Payment to check" },
};
export const metaOf = (type: string) => TYPE_META[type] ?? { icon: Bell, color: "violet" as TileColor, label: "Notice" };

/** The part of a program a notice is about (review → Editing, money → Money…). */
const PROGRAM_TAB: Record<string, string> = {
  review: "editing", music: "editing", payment: "money", overdue: "money", backup: "raw",
};

/** Where a notification opens — straight to the thing it is about. */
export function notifHref(n: Notif) {
  if (n.type === "pay_claim") return `/payments?claim=${n.id.replace(/^pay_claim-/, "")}`;
  if (n.type === "mail") return `/email-problems?open=${n.id.replace(/^mail-/, "")}`;
  if (n.type === "problem") return n.path && /^\/[a-z]/.test(n.path) ? n.path : "/email-problems";
  if (n.memberId) return `/team/${n.memberId}?tab=prices`;
  if (n.type === "team") return "/team";
  if (n.contractId) return `/contracts/${n.contractId}`;
  if (n.quoteId) return `/quotes?view=${n.quoteId}`;
  if (n.galleryId) return `/photo-selection/${n.galleryId}`;
  if (n.leadId) return `/leads?open=${n.leadId}`;
  if (n.bookingId) return `/programs/${n.bookingId}${PROGRAM_TAB[n.type] ? `?tab=${PROGRAM_TAB[n.type]}` : ""}`;
  return "/notifications";
}

/**
 * Open a notice's page. When it is the page already open, load it again so the latest shows
 * (a client sent / changed something since it was opened).
 */
export function goToNotif(n: Notif, push: (href: string) => void) {
  const href = notifHref(n);
  if (typeof window !== "undefined" && href.split("?")[0] === window.location.pathname) { window.location.assign(href); return; }
  push(href);
}

/** Unread first, then important first, then newest. */
export function notifOrder(isRead: (id: string) => boolean) {
  const pri = { high: 0, medium: 1, low: 2 } as const;
  return (a: Notif, b: Notif) =>
    Number(isRead(a.id)) - Number(isRead(b.id)) || pri[a.priority] - pri[b.priority] || +new Date(b.createdAt) - +new Date(a.createdAt);
}

/** "Now", "5m", "3h", "2d", "11 Nov". */
export function timeAgo(iso: string, now = Date.now()) {
  const t = new Date(iso).getTime();
  if (isNaN(t)) return "";
  const s = Math.round((now - t) / 1000);
  if (s < 0) {
    // follow-ups and events set in the future
    const d = Math.ceil(-s / 86400);
    return d <= 1 ? "Today" : `In ${d}d`;
  }
  if (s < 60) return "Now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d`;
  return new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/** Today / Yesterday / Earlier (by the device's day). */
export function dayGroup(iso: string, now = new Date()) {
  const d = new Date(iso);
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (d.getTime() >= start) return "Today";
  if (d.getTime() >= start - 86400000) return "Yesterday";
  return "Earlier";
}

const READ_KEY = "notif_seen";
const DISMISSED_KEY = "notif_dismissed";
const EVENT = "notif-seen-updated";
const load = (k: string) => { try { return new Set<string>(JSON.parse(localStorage.getItem(k) ?? "[]")); } catch { return new Set<string>(); } };
const save = (k: string, s: Set<string>) => { try { localStorage.setItem(k, JSON.stringify([...s].slice(-300))); } catch { /* private mode */ } };
const addTo = (k: string, ids: string[]) => { const s = load(k); ids.forEach(id => s.add(id)); save(k, s); };
/** Tell the server (same marks on every device). Failing is fine: this device still has its copy. */
const sendState = (ids: string[], action: "read" | "dismiss") => {
  if (!ids.length) return;
  apiFetch(`${API}/dashboard/notifications/state`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids, action }) }).catch(() => {});
};

/**
 * Live list with read / dismissed state. Polls every 2 minutes while the tab is visible,
 * and every copy (bell, page) stays in step through a window event.
 */
export function useNotifications() {
  const [items, setItems] = useState<Notif[]>([]);
  const [loading, setLoading] = useState(true);
  const [read, setRead] = useState<Set<string>>(new Set());
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());

  const sync = useCallback(() => { setRead(load(READ_KEY)); setDismissed(load(DISMISSED_KEY)); }, []);
  const refresh = useCallback(async () => {
    try {
      const r = await apiFetch(`${API}/dashboard/notifications`);
      if (r.ok) {
        const d = await r.json();
        const list: Notif[] = Array.isArray(d?.items) ? d.items : [];
        setItems(list);
        // Marks from other devices come in; marks made here before the server kept them go up once.
        if (Array.isArray(d?.read) && Array.isArray(d?.dismissed)) {
          const sRead = new Set<string>(d.read), sDis = new Set<string>(d.dismissed);
          const lRead = load(READ_KEY), lDis = load(DISMISSED_KEY);
          const ids = list.map(n => n.id);
          sendState(ids.filter(id => lDis.has(id) && !sDis.has(id)), "dismiss");
          sendState(ids.filter(id => lRead.has(id) && !lDis.has(id) && !sRead.has(id)), "read");
          addTo(READ_KEY, [...sRead]); addTo(DISMISSED_KEY, [...sDis]);
          setRead(load(READ_KEY)); setDismissed(load(DISMISSED_KEY));
        }
      }
    } catch { /* keep the last list */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    if (!localStorage.getItem("access_token")) { setLoading(false); return; }
    sync(); refresh();
    const onVis = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener(EVENT, sync);
    const t = setInterval(() => { if (document.visibilityState === "visible") refresh(); }, 120000);
    return () => { document.removeEventListener("visibilitychange", onVis); window.removeEventListener(EVENT, sync); clearInterval(t); };
  }, [refresh, sync]);

  const markRead = useCallback((ids: string[]) => {
    const fresh = ids.filter(id => !load(READ_KEY).has(id));
    addTo(READ_KEY, ids); window.dispatchEvent(new Event(EVENT));
    sendState(fresh, "read");
  }, []);
  const dismiss = useCallback((ids: string[]) => {
    addTo(DISMISSED_KEY, ids); addTo(READ_KEY, ids); window.dispatchEvent(new Event(EVENT));
    sendState(ids, "dismiss");
  }, []);

  const active = items.filter(n => !dismissed.has(n.id));
  const unread = active.filter(n => !read.has(n.id));
  return { items: active, unread, isRead: (id: string) => read.has(id), loading, refresh, markRead, dismiss, dismissedCount: items.length - active.length };
}
