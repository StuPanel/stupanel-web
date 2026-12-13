"use client";

/**
 * Notices from StuPanel (12-DEC-2026): the banner after login, the bell's Notices tab and the
 * Notices tab on the Notifications page all read one shared list, so closing or opening a
 * notice in one place updates the others. Seen / opened / closed is kept on the server, so a
 * notice closed on the phone stays closed on the computer.
 */
import { useEffect, useSyncExternalStore } from "react";
import { BadgeCheck, Gift, Info, Megaphone, Sparkles, type LucideIcon } from "lucide-react";
import { apiFetch, API_URL } from "@/lib/api";

export type NoticeKind = "update" | "offer" | "feature" | "info" | "important";

export interface Notice {
  id: string;
  title: string;
  content: string;
  kind: NoticeKind;
  imageUrl: string | null;
  buttonLabel: string | null;
  buttonPath: string | null;
  showBanner: boolean;
  startsAt: string;
  expiresAt: string | null;
  live: boolean;
  seen: boolean;
  opened: boolean;
  closed: boolean;
  /** Asks the studio to do something (13-DEC-2026). */
  isTask: boolean;
  /** Comes back each time the app is opened; X hides it only for this visit. */
  everyVisit: boolean;
  /** Task done for the whole studio: by whom and when. */
  done: { byName: string; at: string } | null;
}

export const KIND: Record<NoticeKind, { label: string; chip: string; text: string; art: string; icon: LucideIcon }> = {
  offer: { label: "Offer", chip: "#EFEBFD", text: "#5B3FD0", art: "linear-gradient(135deg,#4A2FC0 0%,#7D5CEF 60%,#B9A6F7 100%)", icon: Gift },
  feature: { label: "New feature", chip: "#E3F4EE", text: "#0A7259", art: "linear-gradient(135deg,#0B7F60 0%,#1FAE7E 60%,#7DCEBD 100%)", icon: Sparkles },
  update: { label: "Update", chip: "#FFF3E0", text: "#9A5B00", art: "linear-gradient(135deg,#B86A00 0%,#E59A2F 60%,#F6CF8F 100%)", icon: BadgeCheck },
  info: { label: "Info", chip: "#E6F0FB", text: "#1F5C99", art: "linear-gradient(135deg,#1F5C99 0%,#3C86D1 60%,#9CC6EE 100%)", icon: Info },
  important: { label: "Important", chip: "#FDECEF", text: "#B42335", art: "linear-gradient(135deg,#9E1C2E 0%,#D0384F 60%,#F0A2AE 100%)", icon: Megaphone },
};
export const kindOf = (k: string | null | undefined) => KIND[(k as NoticeKind)] ?? KIND.info;

export function noticeDate(iso: string) {
  const d = new Date(iso);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) });
}

/** Plain words for a one-line preview: no markdown signs. */
export function noticePlain(md: string) {
  return md
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/\[([^\]]+)\]\((https:\/\/[^)]+)\)/g, "$1")
    .replace(/^\s*[-•]\s+/gm, "• ")
    .replace(/\s*\n\s*/g, " ")
    .trim();
}

// ── "each visit" notices closed in this visit (this tab, until it is closed) ──
const VISIT_KEY = "sp-notices-closed-this-visit";
function closedThisVisit(): string[] {
  try { const v = JSON.parse(sessionStorage.getItem(VISIT_KEY) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; }
}
function rememberClosed(id: string) {
  try { sessionStorage.setItem(VISIT_KEY, JSON.stringify([...new Set([...closedThisVisit(), id])])); } catch { /* private mode: closes until reload */ }
}

// ── one shared store ─────────────────────────────────────────────────────────
type State = { items: Notice[]; loading: boolean; loaded: boolean };
let state: State = { items: [], loading: false, loaded: false };
const subs = new Set<() => void>();
const set = (s: Partial<State>) => { state = { ...state, ...s }; subs.forEach(f => f()); };
let inFlight: Promise<void> | null = null;
let lastLoad = 0;

export function loadNotices(force = false): Promise<void> {
  if (inFlight) return inFlight;
  if (!force && state.loaded && Date.now() - lastLoad < 60_000) return Promise.resolve();
  set({ loading: true });
  inFlight = apiFetch(`${API_URL}/announcements`)
    .then(r => (r.ok ? r.json() : null))
    .then((rows: Notice[] | null) => {
      if (Array.isArray(rows)) {
        const hidden = closedThisVisit();
        lastLoad = Date.now();
        set({ items: rows.map(n => (n.everyVisit && hidden.includes(n.id) ? { ...n, closed: true } : n)), loaded: true });
      }
    })
    .catch(() => {})
    .finally(() => { inFlight = null; set({ loading: false }); });
  return inFlight;
}

function patch(ids: string[], p: Partial<Notice>) {
  set({ items: state.items.map(n => (ids.includes(n.id) ? { ...n, ...p } : n)) });
}

function post(path: string) {
  apiFetch(`${API_URL}/announcements/${path}`, { method: "POST" }).catch(() => {});
}

export const noticeActions = {
  seen(id: string) {
    const n = state.items.find(x => x.id === id);
    if (!n || n.seen) return;
    patch([id], { seen: true });
    post(`${id}/seen`);
  },
  opened(id: string) {
    const n = state.items.find(x => x.id === id);
    if (!n || n.opened) return;
    patch([id], { seen: true, opened: true });
    post(`${id}/opened`);
  },
  /**
   * The banner's X: the banner stops showing on every device; the notice stays in the list.
   * An "each visit" notice is hidden only for this visit and comes back the next time the app is opened.
   */
  closed(id: string) {
    if (state.items.find(x => x.id === id)?.everyVisit) rememberClosed(id);
    patch([id], { seen: true, closed: true });
    post(`${id}/closed`);
  },
  /** Task notice: mark done (or undo) for the whole studio. Returns an error message, or null. */
  async setDone(id: string, done: boolean): Promise<string | null> {
    const before = state.items.find(x => x.id === id)?.done ?? null;
    patch([id], { done: done ? { byName: "You", at: new Date().toISOString() } : null, seen: true });
    try {
      const r = await apiFetch(`${API_URL}/announcements/${id}/${done ? "done" : "undone"}`, { method: "POST" });
      const b = await r.json().catch(() => ({}));
      if (!r.ok) { patch([id], { done: before }); return b.message || "Could not save. Try again."; }
      patch([id], { done: b.done ?? null });
      return null;
    } catch {
      patch([id], { done: before });
      return "Could not save. Check the internet and try again.";
    }
  },
  seenAll() {
    const fresh = state.items.filter(n => !n.seen).map(n => n.id);
    if (!fresh.length) return;
    patch(fresh, { seen: true });
    post("read-all");
  },
};

export function useNotices() {
  const s = useSyncExternalStore(
    cb => { subs.add(cb); return () => { subs.delete(cb); }; },
    () => state,
    () => state,
  );
  useEffect(() => { loadNotices(); }, []);
  const unseen = s.items.filter(n => !n.seen);
  /** For the banner: live, meant for a banner, not closed yet, and (a task) not done by the studio. Newest first. */
  const banner = s.items.filter(n => n.live && n.showBanner && !n.closed && !(n.isTask && n.done));
  return { ...s, unseen, banner, refresh: () => loadNotices(true) };
}
