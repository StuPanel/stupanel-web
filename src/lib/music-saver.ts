"use client";

/**
 * A music selection's videos, saved by themselves a moment after a change. What is not saved yet lives here, not in the
 * page: leaving the page sends it at once, coming back shows it again, and closing the tab asks first.
 * One save at a time for each selection, always the newest; nothing is sent when nothing really changed.
 */
import { useEffect, useSyncExternalStore } from "react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { notify } from "@/components/feedback";
import { isRec, type Read } from "@/lib/use-section";
import type { MusicPart, MusicSelection } from "@/lib/music";

export type MusicDraft<P extends MusicPart = MusicPart> = {
  /** The last answer of the server: what the client chose, the status… */ view: MusicSelection;
  /** As on the screen, saved or not. */ parts: P[]; once: boolean;
  /** untouched = nothing was changed since it was opened. */ state: "untouched" | "waiting" | "saving" | "failed" | "saved";
  /** In the server's words, when it refused. */ why: string;
  /** It is not there any more (deleted). */ gone: boolean;
};
type Kept = MusicDraft & { title: string; /** What the server has, as it would be sent. */ sent: string };

const drafts = new Map<string, Kept>(), told = new Set<() => void>(), watched = new Map<string, number>(), saves = new Map<string, number>();
const timers = new Map<string, ReturnType<typeof setTimeout>>(), running = new Map<string, Promise<boolean>>();
const put = (id: string, d: Kept) => { drafts.set(id, d); told.forEach(f => f()); };
const drop = (id: string) => { clearTimeout(timers.get(id)); timers.delete(id); drafts.delete(id); told.forEach(f => f()); };
const listen = (f: () => void) => { told.add(f); return () => { told.delete(f); }; };
const bodyOf = (d: Pick<Kept, "parts" | "once" | "view">) => JSON.stringify({ parts: d.parts, perPart: d.view.perPart, songOnce: d.once });
const unsaved = (d: Kept) => bodyOf(d) !== d.sent;
const TOO_LONG = 30_000, WAIT = 700, NO_ANSWER = "No answer came. Check the internet.";

/** A selection as the server gives it; anything else is not one. */
export const readSelection: Read<MusicSelection> = v => (isRec(v) && Array.isArray(v.parts) && typeof v.perPart === "number" && typeof v.status === "string" && isRec(v.picks) && isRec(v.counts) ? v as unknown as MusicSelection : null);
/** A video that never had a folder list takes the one the server made from its name, so it can be changed here. */
const filled = (parts: MusicPart[], v: MusicSelection) => (parts.every(p => Array.isArray(p.tags)) ? parts
  : parts.map(p => (Array.isArray(p.tags) ? p : { ...p, tags: v.parts.find(x => x.key === p.key)?.tags ?? [] })));

async function run(id: string): Promise<boolean> {
  for (;;) {
    const d = drafts.get(id);
    if (!d) return true;
    if (!unsaved(d)) { if (d.state !== "untouched" && d.state !== "saved") put(id, { ...d, state: "saved", why: "" }); return true; }
    const body = bodyOf(d), stop = new AbortController(), late = setTimeout(() => stop.abort(), TOO_LONG);
    put(id, { ...d, state: "saving" });
    let v: MusicSelection | null = null, status = 0, why = NO_ANSWER;
    try {
      const r = await apiFetch(`${API}/music/booking/${id}`, {
        // Still sent when the tab is being closed (browsers allow this up to 64 KB).
        method: "PUT", headers: { "Content-Type": "application/json" }, body, signal: stop.signal, keepalive: body.length < 15_000,
      });
      status = r.status;
      const got = await r.json().catch(() => null);
      if (r.ok) v = readSelection(got, new URLSearchParams());
      else { const m = isRec(got) ? got.message : null; why = String((Array.isArray(m) ? m[0] : m) || "The server could not save it."); }
    } catch { /* no answer */ } finally { clearTimeout(late); }
    const now = drafts.get(id);
    if (!now) return true; // turned off or deleted meanwhile
    if (v) {
      saves.set(id, (saves.get(id) ?? 0) + 1);
      const mine = JSON.parse(body) as { parts: MusicPart[]; songOnce: boolean };
      put(id, { ...now, view: v, parts: filled(now.parts, v), sent: bodyOf({ parts: filled(mine.parts, v), once: mine.songOnce, view: v }), why: "", gone: false });
      continue; // changed again meanwhile: the newer one goes next; else it says "saved"
    }
    if (bodyOf(now) !== body) continue; // this one did not arrive, but there is a newer one to send
    put(id, { ...now, state: "failed", why, gone: status === 404 });
    return false;
  }
}

/** Save now, not in a moment. True = the server has everything that is on the screen. */
export function flushMusic(id: string): Promise<boolean> {
  clearTimeout(timers.get(id)); timers.delete(id);
  const on = running.get(id);
  if (on) return on.then(ok => (ok && drafts.has(id) && unsaved(drafts.get(id)!) ? flushMusic(id) : ok));
  const d = drafts.get(id);
  if (!d || !unsaved(d)) { if (d && (d.state === "waiting" || d.state === "failed")) put(id, { ...d, state: "saved", why: "" }); return Promise.resolve(true); }
  const p = run(id).finally(() => {
    running.delete(id);
    if ((watched.get(id) ?? 0) > 0) return;
    // The page was left: a saved one is not kept; one that did not arrive stays here and says so.
    const e = drafts.get(id);
    if (e && !unsaved(e)) drop(id);
    else if (e) notify(e.gone ? `“${e.title}” is not there any more, so its last changes were not saved.` : `The last changes to the music of “${e.title}” are not saved. Open it again to try once more.`, { error: true });
    if (e?.gone) drop(id);
  });
  running.set(id, p);
  return p;
}

/** How many saves went through: asked before loading, so an answer older than a save is known. */
export const musicSaves = (id: string) => saves.get(id) ?? 0;
/** The server's copy came. What was typed here and is not saved yet stays. `mark` = musicSaves() from before it was asked for. */
export function openMusic(id: string, view: MusicSelection, title: string, mark: number) {
  const d = drafts.get(id);
  if (d && (running.has(id) || unsaved(d))) { put(id, { ...d, title }); void flushMusic(id); return; }
  if (d && mark !== musicSaves(id)) return;
  const at = { view, parts: view.parts, once: !!view.songOnce };
  put(id, { ...at, title, state: "untouched", why: "", gone: false, sent: bodyOf(at) });
}
/** Changed on the screen. Saved a moment later, and only when it is different from what the server has. */
export function editMusic(id: string, change: (d: { parts: MusicPart[]; once: boolean }) => { parts?: MusicPart[]; once?: boolean }) {
  const d = drafts.get(id);
  if (!d) return;
  const next = { ...d, ...change(d) }, busy = running.has(id);
  clearTimeout(timers.get(id)); timers.delete(id);
  if (!busy && !unsaved(next)) { put(id, { ...next, state: d.state === "untouched" ? "untouched" : "saved", why: "" }); return; }
  put(id, { ...next, state: busy ? "saving" : "waiting" });
  if (!busy) timers.set(id, setTimeout(() => void flushMusic(id), WAIT));
}
/** A new status, or what the client sent: the server's answer to something else than a save. */
export function setMusicView(id: string, view: MusicSelection) { const d = drafts.get(id); if (d) put(id, { ...d, view: { ...view, perPart: d.view.perPart } }); }
/** Turned off or deleted: nothing of it may be sent any more. */
export const dropMusic = drop;
export const nameMusic = (id: string, title: string) => { const d = drafts.get(id); if (d && title) put(id, { ...d, title }); };

let ready = false;
function start() {
  if (ready) return;
  ready = true;
  const each = (f: (id: string, d: Kept) => void) => [...drafts].forEach(([k, d]) => f(k, d));
  const sendWaiting = () => each(id => { if (timers.has(id)) void flushMusic(id); });
  window.addEventListener("beforeunload", ev => { if ([...drafts.values()].some(d => unsaved(d) && !d.gone)) { sendWaiting(); ev.preventDefault(); } });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") sendWaiting(); });
  window.addEventListener("online", () => each((id, d) => { if (d.state === "failed" && !d.gone) void flushMusic(id); }));
}

/** For as long as the selection's page is open. Null until the server's copy came. */
export function useMusicDraft<P extends MusicPart>(id: string): MusicDraft<P> | null {
  const d = useSyncExternalStore(listen, () => drafts.get(id) ?? null, () => null);
  useEffect(() => {
    start();
    watched.set(id, (watched.get(id) ?? 0) + 1);
    return () => {
      watched.set(id, (watched.get(id) ?? 1) - 1);
      const e = drafts.get(id);
      if (!e) return;
      if (!running.has(id) && !unsaved(e)) drop(id); else if (timers.has(id)) void flushMusic(id);
    };
  }, [id]);
  return d as MusicDraft<P> | null;
}
