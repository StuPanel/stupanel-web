"use client";

/**
 * The messages of one chat, as every chat screen shows them (studio, member panel, client page, program chats).
 *  - Only the answer to the newest question about the chat that is open now counts.
 *  - A read that fails keeps what is on the screen and says so; it is never an empty chat or "all read".
 *  - Nothing is asked while the person does not see the chat (another tab, the phone's Back to the list): asking marks
 *    messages as read.
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { isRec, type Read } from "@/lib/use-section";

export type Msg = { id: string; createdAt: string; content: string };
export type Thread<M> = { list: M[]; /** There are older ones than the first of the list. */ older: boolean };

const sooner = (a: Msg, b: Msg) => a.createdAt < b.createdAt || (a.createdAt === b.createdAt && a.id < b.id);

/** The newest part of the chat, just read, laid over what was loaded before. */
export function withNewest<M extends Msg>(had: Thread<M> | null, part: Thread<M>): Thread<M> {
  const first = part.list[0], last = part.list.at(-1);
  if (!had || !first || !last) return part;
  const now = new Map(part.list.map(m => [m.id, m]));
  // Written while this answer was on its way: not in it yet.
  const after = had.list.filter(m => sooner(last, m) && !now.has(m.id));
  const before = had.list.filter(m => sooner(m, first));
  // Nothing in common: there may be a hole between them, so the older ones are read again when asked for.
  const joined = !before.length || had.list.some(m => now.has(m.id));
  return joined && before.length ? { list: [...before, ...part.list, ...after], older: had.older } : { list: [...part.list, ...after], older: part.older };
}
/** Older ones, asked for from the first of the list. */
export function withOlder<M extends Msg>(had: Thread<M>, part: Thread<M>): Thread<M> {
  const have = new Set(had.list.map(m => m.id));
  return { list: [...part.list.filter(m => !have.has(m.id)), ...had.list], older: part.older };
}
/** One message that came by itself, or the answer to a message sent. */
export function withOne<M extends Msg>(had: Thread<M>, m: M): Thread<M> {
  if (had.list.some(x => x.id === m.id)) return had;
  const at = had.list.findLastIndex(x => sooner(x, m));
  return { ...had, list: [...had.list.slice(0, at + 1), m, ...had.list.slice(at + 1)] };
}

// ─── Seen ────────────────────────────────────────────────────────────────────
const onSight = (f: () => void) => { document.addEventListener("visibilitychange", f); return () => document.removeEventListener("visibilitychange", f); };
const onWide = (f: () => void) => { const m = window.matchMedia("(min-width: 768px)"); m.addEventListener("change", f); return () => m.removeEventListener("change", f); };
/** Does the person really see the chat: the page is in front, and on a phone the chat (not the list) is open. */
export function useSeen(openOnPhone = true) {
  const front = useSyncExternalStore(onSight, () => document.visibilityState === "visible", () => false);
  const wide = useSyncExternalStore(onWide, () => window.matchMedia("(min-width: 768px)").matches, () => true);
  return front && (wide || openOnPhone);
}

// ─── A chat read over HTTP ───────────────────────────────────────────────────
type Part<M> = Thread<M> & { unread: number; read: number };
const readPart = <M extends Msg>(v: unknown): Part<M> | null => (isRec(v) && Array.isArray(v.messages) && v.messages.every(m => isRec(m) && typeof m.id === "string" && typeof m.createdAt === "string" && typeof m.content === "string")
  && typeof v.older === "boolean" && typeof v.unread === "number" ? { list: v.messages as M[], older: v.older, unread: v.unread, read: typeof v.read === "number" ? v.read : 0 } : null);
const TOO_LONG = 30_000;
async function askPart<M extends Msg>(get: (q: string, stop: AbortSignal) => Promise<Response>, q: string, stop: AbortController): Promise<Part<M> | null> {
  const late = setTimeout(() => stop.abort(), TOO_LONG);
  try { const r = await get(q, stop.signal); return r.ok ? readPart<M>(await r.json()) : null; } catch { return null; } finally { clearTimeout(late); }
}

export function useThread<M extends Msg>({ id, seen, get, onRead, every = 4000 }: {
  /** Which chat; "" = none. */ id: string; seen: boolean;
  /** Asks the API: `q` is what stands after the "?". */ get: (q: string, stop: AbortSignal) => Promise<Response>;
  /** What the server marked read now, and how many are still unread there. */ onRead?: (unread: number, read: number, id: string) => void; every?: number;
}) {
  const [got, setGot] = useState<{ id: string; thread: Thread<M> | null; failed: boolean; more: "idle" | "loading" | "error" }>({ id: "", thread: null, failed: false, more: "idle" });
  const now = useRef({ id, get, onRead }), asking = useRef<{ id: string; stop: AbortController } | null>(null), older = useRef<AbortController | null>(null);
  useEffect(() => { now.current = { id, get, onRead }; });

  const load = useCallback(async () => {
    const mine = now.current.id;
    if (!mine || asking.current?.id === mine) return;
    asking.current?.stop.abort();
    const me = { id: mine, stop: new AbortController() };
    asking.current = me;
    const part = await askPart<M>(now.current.get, "page=1", me.stop);
    if (asking.current !== me) return;
    asking.current = null;
    setGot(g => { const had = g.id === mine ? g : { id: mine, thread: null, failed: false, more: "idle" as const }; return part ? { ...had, thread: withNewest(had.thread, part), failed: false } : { ...had, failed: true }; });
    if (part) now.current.onRead?.(part.unread, part.read, mine);
  }, []);

  useEffect(() => {
    if (!id || !seen) return;
    void Promise.resolve().then(load);
    const t = setInterval(() => void load(), every);
    // No longer seen, or another chat: an answer still on its way is dropped.
    return () => { clearInterval(t); asking.current?.stop.abort(); asking.current = null; };
  }, [id, seen, every, load]);
  useEffect(() => () => { older.current?.abort(); older.current = null; }, [id]);

  const mine = got.id === id ? got : null, thread = mine?.thread ?? null;
  const showOlder = () => {
    if (!thread?.older || older.current || !thread.list.length) return;
    const stop = new AbortController(), from = thread.list[0].id;
    older.current = stop; setGot(g => ({ ...g, more: "loading" }));
    void askPart<M>(get, `before=${encodeURIComponent(from)}`, stop).then(part => {
      if (older.current !== stop) return;
      older.current = null;
      setGot(g => (g.id !== id || !g.thread ? g : part ? { ...g, more: "idle", thread: g.thread.list[0]?.id === from ? withOlder(g.thread, part) : g.thread } : { ...g, more: "error" }));
      if (part) now.current.onRead?.(part.unread, part.read, id);
    });
  };
  const add = useCallback((m: M) => setGot(g => (g.id === now.current.id && g.thread ? { ...g, thread: withOne(g.thread, m) } : g)), []);
  const retry = useCallback(() => { setGot(g => ({ ...g, failed: false })); void load(); }, [load]);
  return {
    list: thread?.list ?? null, older: !thread?.older ? "no" as const : mine?.more === "idle" ? "can" as const : mine!.more,
    /** Nothing is here and the read failed / what is here is from before. */ failed: !!mine?.failed, showOlder, add, retry, load,
  };
}

// ─── A list beside the chat, asked again and again ───────────────────────────
/** The newest answer to the question of now. A slow answer is waited for; another question (a new search) drops it. */
export function usePolled<T>(url: string, ask: (url: string, stop: AbortController) => Promise<{ data: T | null }>, every: number) {
  const [got, setGot] = useState<{ url: string; data: T | null; /** When it was asked. */ at: number; failed: boolean } | null>(null);
  const asking = useRef<{ url: string; stop: AbortController; again: boolean } | null>(null), how = useRef({ ask, url });
  useEffect(() => { how.current = { ask, url }; });
  const load = useCallback(async () => {
    const mine = how.current.url;
    // Asked again while an answer is on its way (something was read or sent since): once more after it.
    if (asking.current?.url === mine) { asking.current.again = true; return; }
    asking.current?.stop.abort();
    for (;;) {
      const me = { url: mine, stop: new AbortController(), again: false }, at = Date.now();
      asking.current = me;
      const { data } = await how.current.ask(mine, me.stop);
      if (asking.current !== me) return;
      setGot(g => (data !== null ? { url: mine, data, at, failed: false } : { url: mine, data: g?.url === mine ? g.data : null, at: g?.url === mine ? g.at : 0, failed: true }));
      if (!me.again || data === null) { asking.current = null; return; }
    }
  }, []);
  useEffect(() => {
    if (!url) return;
    void Promise.resolve().then(load);
    const look = () => { if (document.visibilityState === "visible" && !asking.current) void load(); };
    const t = setInterval(look, every);
    document.addEventListener("visibilitychange", look);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", look); asking.current?.stop.abort(); asking.current = null; };
  }, [url, every, load]);
  const mine = got?.url === url ? got : null;
  return { data: mine?.data ?? null, at: mine?.at ?? 0, failed: !!mine?.failed, load };
}
export const readRows = <T,>(good: (x: unknown) => boolean): Read<{ rows: T[]; total: number }> => v => (Array.isArray(v) && v.every(good) ? { rows: v as T[], total: v.length } : isRec(v) && Array.isArray(v.rows) && v.rows.every(good) && typeof v.total === "number" ? { rows: v.rows as T[], total: v.total } : null);
