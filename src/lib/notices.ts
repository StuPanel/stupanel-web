"use client";

/**
 * Notices from StuPanel (12-DEC-2026): the banner after login, the bell's Notices tab and the
 * Notices tab on the Notifications page all read one shared list, so closing or opening a
 * notice in one place updates the others. Seen / opened / closed is kept on the server, so a
 * notice closed on the phone stays closed on the computer.
 */
import { useEffect, useSyncExternalStore } from "react";
import { BadgeCheck, Gift, Info, Megaphone, Sparkles, type LucideIcon } from "lucide-react";
import { API_URL } from "@/lib/api";
import { sendJson, whose } from "@/lib/saver";
import { askFor, isRec, type Read } from "@/lib/use-section";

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
/**
 * What the server said (`rows`) and what was done here (`marks`) are kept apart. Seen / opened / closed shows at once,
 * and is sent until the server has written it down; `unsaved` counts those that did not go through yet. A task is done
 * only when the server says so.
 */
type Mark = "seen" | "opened" | "closed";
type State = { items: Notice[]; loading: boolean; loaded: boolean; /** The last read did not come. */ failed: boolean; unsaved: number };
const EMPTY: State = { items: [], loading: false, loaded: false, failed: false, unsaved: 0 };
let state: State = EMPTY, rows: Notice[] = [], owner = "";
const marks = new Map<string, Set<Mark>>(), toSend = new Map<string, Set<Mark>>();
let broken = new Set<string>(), sending = 0, sends = 0, resend: ReturnType<typeof setTimeout> | undefined;
const subs = new Set<() => void>();
function set(p: Partial<State> = {}) {
  const hidden = closedThisVisit();
  const items = rows.map(n => {
    const m = marks.get(n.id);
    return { ...n, seen: n.seen || !!m?.size, opened: n.opened || !!m?.has("opened"), closed: n.closed || !!m?.has("closed") || (n.everyVisit && hidden.includes(n.id)) };
  });
  state = { ...state, ...p, items, unsaved: [...broken].filter(id => toSend.has(id)).length };
  subs.forEach(f => f());
}
const isNotice = (x: unknown): x is Notice => isRec(x) && typeof x.id === "string" && typeof x.title === "string" && typeof x.content === "string" && typeof x.seen === "boolean";
const readNotices: Read<Notice[]> = v => (Array.isArray(v) && v.every(isNotice) ? v : null);

let turn = 0, lastLoad = 0, changed = 0, inFlight: Promise<void> | null = null;
/** Somebody else is signed in on this tab now: nothing of the one before is shown or sent. */
function mine() {
  const me = whose();
  if (me === owner) return;
  owner = me; rows = []; marks.clear(); toSend.clear(); broken = new Set(); turn++; inFlight = null; sending = 0; lastLoad = 0;
  set({ ...EMPTY });
}

export function loadNotices(force = false): Promise<void> {
  mine();
  if (inFlight) return inFlight;
  if (!force && state.loaded && !state.failed && Date.now() - lastLoad < 60_000) return Promise.resolve();
  const me = ++turn;
  set({ loading: true });
  inFlight = (async () => {
    for (;;) {
      const before = changed, { data } = await askFor(`${API_URL}/announcements`, readNotices, new AbortController());
      if (me !== turn) return;
      // A task was changed while this answer was on its way: it may be from before that.
      if (data && before !== changed) continue;
      inFlight = null;
      if (data) { rows = data; lastLoad = Date.now(); }
      set({ loading: false, failed: !data, loaded: state.loaded || !!data });
      if (data) void send();
      return;
    }
  })();
  return inFlight;
}

/** Sends what the server does not have yet, one after another. Nothing here can count twice, so it is simply sent again. */
async function send() {
  if (sending) return;
  const run = sending = ++sends; clearTimeout(resend); resend = undefined;
  try {
    // Only seen: together in one request, by name (a notice that came meanwhile is not among them).
    const seen = [...toSend].filter(([, w]) => w.size === 1 && w.has("seen")).map(([id]) => id);
    if (seen.length > 1) {
      const r = await sendJson("POST", "/announcements/read-all", { ids: seen });
      if (run !== sending) return;
      if (r.status >= 200 && r.status < 300) seen.forEach(id => { const w = toSend.get(id); w?.delete("seen"); if (!w?.size) { toSend.delete(id); broken.delete(id); } });
      else { seen.forEach(id => broken.add(id)); set(); return; }
    }
    for (const [id, set_] of [...toSend]) for (const what of [...set_]) {
      if (run !== sending) return;
      const r = await sendJson("POST", `/announcements/${id}/${what}`, {});
      if (run !== sending) return;
      // Written down, or the notice is gone: nothing left to send.
      if ((r.status >= 200 && r.status < 300) || r.status === 404 || r.status === 403) { set_.delete(what); if (!set_.size) { toSend.delete(id); broken.delete(id); } }
      else { broken.add(id); break; }
    }
    set();
  } finally {
    if (run === sending) { // else somebody else is signed in now
      sending = 0;
      if (broken.size) resend = setTimeout(() => void send(), 30_000);
      else if (toSend.size) void send();
    }
  }
}
function mark(id: string, ...what: Mark[]) { note(id, what); set(); void send(); }
function note(id: string, what: Mark[]) {
  const had = marks.get(id) ?? new Set<Mark>(), fresh = what.filter(x => !had.has(x));
  if (!fresh.length) return;
  marks.set(id, new Set([...had, ...fresh]));
  // "Opened" and "closed" count as seen on the server too.
  const last = fresh.filter(x => x !== "seen" || fresh.length === 1);
  toSend.set(id, new Set([...(toSend.get(id) ?? []), ...last]));
}

export const noticeActions = {
  seen(id: string) {
    const n = state.items.find(x => x.id === id);
    if (n && !n.seen) mark(id, "seen");
  },
  opened(id: string) {
    const n = state.items.find(x => x.id === id);
    if (n && !n.opened) mark(id, "seen", "opened");
  },
  /**
   * The banner's X: the banner stops showing on every device; the notice stays in the list.
   * An "each visit" notice is hidden only for this visit and comes back the next time the app is opened.
   */
  closed(id: string) {
    if (state.items.find(x => x.id === id)?.everyVisit) rememberClosed(id);
    mark(id, "seen", "closed");
  },
  /** Task notice: mark done (or undo) for the whole studio. Shown when the server has it. Returns an error message, or null. */
  async setDone(id: string, done: boolean): Promise<string | null> {
    const r = await sendJson("POST", `/announcements/${id}/${done ? "done" : "undone"}`, {});
    changed++;
    if (r.status >= 200 && r.status < 300 && r.data && "done" in r.data) {
      const now = (isRec(r.data.done) ? r.data.done : null) as Notice["done"];
      rows = rows.map(n => (n.id === id ? { ...n, done: now, seen: true } : n));
      set();
      return null;
    }
    if (r.status >= 400 && r.status < 500) return r.message || "Could not save. Try again.";
    // No answer: it may be saved. How it stands now is read, and only that is shown.
    await loadNotices(true);
    const now = rows.find(n => n.id === id);
    if (!state.failed && now && !!now.done === done) return null;
    return state.failed ? "No answer came, so it is not known if this was saved. Check the internet and look again." : "It was not saved. Try again.";
  },
  seenAll() { state.items.filter(n => !n.seen).forEach(n => note(n.id, ["seen"])); set(); void send(); },
  /** What did not go through is sent again now. */
  again() { void send(); },
};

export function useNotices() {
  const s = useSyncExternalStore(
    cb => { subs.add(cb); return () => { subs.delete(cb); }; },
    () => state,
    () => state,
  );
  useEffect(() => {
    void loadNotices();
    const look = () => { if (document.visibilityState === "visible") void loadNotices(); };
    const online = () => { if (state.failed) void loadNotices(true); void send(); };
    document.addEventListener("visibilitychange", look); window.addEventListener("online", online);
    return () => { document.removeEventListener("visibilitychange", look); window.removeEventListener("online", online); };
  }, []);
  const unseen = s.items.filter(n => !n.seen);
  /** For the banner: live, meant for a banner, not closed yet, and (a task) not done by the studio. Newest first. */
  const banner = s.items.filter(n => n.live && n.showBanner && !n.closed && !(n.isTask && n.done));
  return { ...s, unseen, banner, refresh: () => loadNotices(true) };
}
/** The notice as it is now (a task may have been marked done since it was opened). */
export const useNoticeNow = (n: Notice | null) => { const { items } = useNotices(); return n && (items.find(x => x.id === n.id) ?? n); };
