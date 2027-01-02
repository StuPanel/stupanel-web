"use client";

/**
 * Studio notifications (GET /dashboard/notifications) — shared by the bell panel and the Notifications page.
 * Read / dismissed are saved on the server for this user, so every device shows the same (22-Dec).
 */
import { useEffect, useSyncExternalStore } from "react";
import {
  AlertTriangle, Bell, CalendarDays, Clapperboard, FileSignature, MailX, FileText, Clock, DollarSign, Film, Images, Music2, PhoneCall, Plus, ShieldAlert, Users,
} from "lucide-react";
import { API_URL as API } from "@/lib/api";
import { sendJson, whose } from "@/lib/saver";
import { askFor, isRec, type Read } from "@/lib/use-section";
import { notify } from "@/components/feedback";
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
  mywork: { icon: Clapperboard, color: "violet", label: "Your own work" },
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
  if (n.type === "mywork") return n.path && /^\/[a-z]/.test(n.path) ? n.path : "/my-work";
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

// ─── One shared list ─────────────────────────────────────────────────────────
/**
 * The bell and the page show the same list and the same marks. What the server said (`got`) and what was marked here
 * but is not written down yet (`waits`, also kept on this device) are apart: a mark shows at once, is sent until the
 * server has it, and until then the screen says it is not saved.
 */
type Action = "read" | "dismiss";
type Got = { items: Notif[]; read: Set<string>; dismissed: Set<string>; /** The marks came too. */ marks: boolean; /** Parts that could not be read. */ missing: string[]; /** There are more than these (the bell). */ more: boolean; full: boolean };
type State = { got: Got | null; failed: boolean; busy: boolean; waits: Map<string, Action>; /** The last try to save did not go through. */ stuck: boolean };
const NONE: State = { got: null, failed: false, busy: false, waits: new Map(), stuck: false };
let now: State = NONE, owner = "", turn = 0, /** The sending that goes on now; 0 = none. */ sending = 0, sends = 0, again: ReturnType<typeof setTimeout> | undefined, pages = 0;
/** Written down by the server since this page was opened: an answer asked before that must not bring them back. */
let sure = new Map<string, Action>();
let asking: { full: boolean; done: Promise<void> } | null = null;
const heard = new Set<() => void>();
const tell = (s: Partial<State>) => { now = { ...now, ...s }; heard.forEach(f => f()); };
const CHANGED = "sp_notif_changed", waitsKey = () => `sp_notif_waits:${owner}`, BATCH = 200;

const readWaits = (): Map<string, Action> => {
  try { const v: unknown = JSON.parse(localStorage.getItem(waitsKey()) ?? "[]"); return new Map(Array.isArray(v) ? v.filter((x): x is [string, Action] => Array.isArray(x) && typeof x[0] === "string" && (x[1] === "read" || x[1] === "dismiss")) : []); } catch { return now.waits; }
};
/** Another tab may have marks waiting too: read, changed and written in one go. */
function changeWaits(change: (m: Map<string, Action>) => void) {
  const m = new Map(readWaits());
  change(m);
  try { if (m.size) localStorage.setItem(waitsKey(), JSON.stringify([...m].slice(-2000))); else localStorage.removeItem(waitsKey()); } catch { /* private mode: kept on this page */ }
  tell({ waits: m });
}
/** Somebody else is signed in on this tab now. */
function mine() {
  const me = whose();
  if (me === owner) return;
  owner = me; turn++; asking = null; sending = 0; sure = new Map(); clearTimeout(again); again = undefined;
  // Marks of everybody who used this device were kept together here before; the server has them per person now.
  try { localStorage.removeItem("notif_seen"); localStorage.removeItem("notif_dismissed"); } catch { /* private mode */ }
  tell({ ...NONE, waits: new Map() }); tell({ waits: readWaits() });
}

const isNotif = (x: unknown): x is Notif => isRec(x) && typeof x.id === "string" && typeof x.type === "string" && typeof x.title === "string" && typeof x.createdAt === "string";
const words = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const readList: Read<Got> = (v, q) => (isRec(v) && Array.isArray(v.items) && v.items.every(isNotif)
  ? { items: v.items, read: new Set(words(v.read)), dismissed: new Set(words(v.dismissed)), marks: v.marks !== false && Array.isArray(v.read) && Array.isArray(v.dismissed), missing: words(v.missing), more: v.more === true, full: q.get("all") === "1" } : null);

/** Asks now: everything while the Notifications page is open, else the newest of each kind for the bell. */
function refresh(): Promise<void> {
  mine();
  const full = pages > 0;
  if (asking && asking.full === full) return asking.done;
  const me = ++turn;
  tell({ busy: true });
  const done = askFor(`${API}/dashboard/notifications${full ? "?all=1" : ""}`, readList, new AbortController()).then(({ data }) => {
    if (me !== turn) return;
    asking = null;
    if (!data) { tell({ busy: false, failed: true }); return; }
    // The marks did not come: those known from before still count for the lines they were about.
    const had = now.got;
    if (!data.marks && had) { data.read = new Set(had.read); data.dismissed = new Set(had.dismissed); }
    tell({ got: data, busy: false, failed: false });
    void send();
  });
  asking = { full, done };
  return done;
}

async function send() {
  if (sending || !now.waits.size) return;
  const run = sending = ++sends; clearTimeout(again); again = undefined;
  let bad = false;
  try {
    while (now.waits.size && !bad) {
      const action: Action = [...now.waits.values()].includes("dismiss") ? "dismiss" : "read";
      const ids = [...now.waits].filter(([, a]) => a === action).slice(0, BATCH).map(([id]) => id);
      const r = await sendJson("POST", "/dashboard/notifications/state", { ids, action });
      if (run !== sending) return;
      const ok = r.status >= 200 && r.status < 300, kept = ok ? new Set(Array.isArray(r.data?.ids) ? words(r.data.ids) : ids) : null;
      if (kept && ids.some(id => kept.has(id))) {
        // Only what the server wrote down is saved.
        ids.forEach(id => { if (kept.has(id)) sure.set(id, action); });
        changeWaits(m => ids.forEach(id => { if (kept.has(id) && m.get(id) === action) m.delete(id); }));
        try { localStorage.setItem(CHANGED, String(Date.now())); } catch { /* private mode */ }
      } else if (r.status >= 400 && r.status < 500 && ![401, 408, 429].includes(r.status)) {
        // Not allowed (any more): back to what the server has.
        changeWaits(m => ids.forEach(id => m.delete(id)));
        notify(r.message || "That could not be saved.", { error: true });
      } else bad = true;
    }
  } finally {
    if (run === sending) { sending = 0; tell({ stuck: bad }); if (bad) again = setTimeout(() => void send(), 30_000); }
  }
}
function put(ids: string[], action: Action) {
  const fresh = ids.filter(id => { const a = stateOf(now, id); return action === "dismiss" ? a !== "dismiss" : !a; });
  if (!fresh.length) return;
  changeWaits(m => fresh.forEach(id => m.set(id, action)));
  void send();
}
/** How a line stands on the screen: marked here, written down since, or as the server said. */
function stateOf(s: State, id: string): Action | null {
  const all = [s.waits.get(id), sure.get(id), s.got?.dismissed.has(id) ? "dismiss" : s.got?.read.has(id) ? "read" : undefined];
  return all.includes("dismiss") ? "dismiss" : all.includes("read") ? "read" : null;
}

let stop: (() => void) | undefined;
function listen(f: () => void) {
  heard.add(f);
  if (heard.size === 1) {
    mine();
    if (localStorage.getItem("access_token")) void refresh();
    const look = () => { if (document.visibilityState === "visible") void refresh(); };
    const other = (e: StorageEvent) => { if (e.key === CHANGED) void refresh(); if (e.key === waitsKey()) tell({ waits: readWaits() }); };
    const online = () => { void refresh(); void send(); };
    const t = setInterval(look, 120_000);
    document.addEventListener("visibilitychange", look); window.addEventListener("storage", other); window.addEventListener("online", online);
    stop = () => { clearInterval(t); document.removeEventListener("visibilitychange", look); window.removeEventListener("storage", other); window.removeEventListener("online", online); };
  }
  return () => { heard.delete(f); if (!heard.size) { stop?.(); stop = undefined; } };
}

const PART_NAME: Record<string, string> = { mail: "emails that did not arrive", problems: "things that did not go through", review: "work to review", raw: "backups", music: "music", contracts: "contracts", "contracts-signed": "signed contracts", claims: "payments to check", photos: "photo selections", rates: "rate changes", team: "team", programs: "programs", overdue: "passed dates", stuck: "stuck programs", payments: "payments due", mywork: "your own work", quotes: "quotes", leads: "leads" };

/** `page`: the Notifications page is open, so everything is asked for, not only the newest of each kind. */
export function useNotifications(page = false) {
  const s = useSyncExternalStore(listen, () => now, () => NONE);
  useEffect(() => {
    if (!page) return;
    pages++; void refresh();
    return () => { pages--; };
  }, [page]);
  const all = s.got?.items ?? [], known = !!s.got && (s.got.marks || s.got.read.size + s.got.dismissed.size > 0);
  const items = all.filter(n => stateOf(s, n.id) !== "dismiss");
  const unread = items.filter(n => !stateOf(s, n.id));
  return {
    items, unread, isRead: (id: string) => !!stateOf(s, id), dismissedCount: all.length - items.length,
    /** Nothing came yet. */ loading: !s.got && !s.failed, /** The last read did not come: nothing is here, or what is here is from before. */ failed: s.failed, here: !!s.got, busy: s.busy,
    /** Which ones were read is known. */ known, marksFailed: !!s.got && !s.got.marks,
    /** What could not be read, in words. */ missing: (s.got?.missing ?? []).map(m => PART_NAME[m] ?? m),
    /** Everything is here, not only the newest. */ whole: !!s.got?.full || (!!s.got && !s.got.more), full: !!s.got?.full,
    /** Marks that are not saved yet because saving did not go through. */ unsaved: s.stuck ? s.waits.size : 0,
    refresh, saveAgain: () => void send(), markRead: (ids: string[]) => put(ids, "read"), dismiss: (ids: string[]) => put(ids, "dismiss"),
  };
}
