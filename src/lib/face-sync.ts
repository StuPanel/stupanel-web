"use client";

/**
 * "Bring in the photos that reached Google Drive" for a Face Search gallery. The photos are safe on Drive; whether the
 * gallery took them in is only known when the server says so. An answer that did not come (or Drive that did not
 * answer the server) is kept as open and asked again, also after a refresh. Asking twice never adds or charges twice.
 */
import { useEffect, useRef, useState } from "react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { isRec } from "@/lib/use-section";

export type SyncAsk = { all?: boolean; ids?: string[] };
export type SyncAnswer = { state: "sure"; added: number; short: number } | { /** The gallery takes nothing in now (closed, or Face Search is off) */ state: "held" } | { state: "unknown" };
type Need = { all: boolean; ids: string[]; /** Goes up with each new wish */ n: number; /** Tried and not confirmed */ open: boolean; tries: number };

const KEY = "stupanel:face-sync", TOO_LONG = 90_000;
const PAUSES = [5_000, 15_000, 40_000, 90_000, 180_000];
const needs = new Map<string, Need>(), line = new Map<string, Promise<SyncAnswer>>(), last = new Map<string, SyncAnswer>();
const timers = new Map<string, ReturnType<typeof setTimeout>>(), running = new Set<string>();
const fns = new Set<(id: string, landed?: SyncAnswer) => void>();
const tell = (id: string, landed?: SyncAnswer) => fns.forEach(f => f(id, landed));

const keep = () => { try { const o = [...needs].filter(([, n]) => n.open).map(([id, { all, ids }]) => [id, { all, ids }]); if (o.length) sessionStorage.setItem(KEY, JSON.stringify(Object.fromEntries(o))); else sessionStorage.removeItem(KEY); } catch { /* private mode: only this page remembers */ } };
function kept(id: string): SyncAsk | null { try { const v = JSON.parse(sessionStorage.getItem(KEY) || "{}")?.[id]; return isRec(v) ? { all: v.all === true, ids: Array.isArray(v.ids) ? v.ids.filter(x => typeof x === "string") : [] } : null; } catch { return null; } }

async function once(id: string): Promise<SyncAnswer> {
  const need = needs.get(id);
  // The one before already asked for this too.
  if (!need) return last.get(id) ?? { state: "sure", added: 0, short: 0 };
  const at = need.n, stop = new AbortController(), late = setTimeout(() => stop.abort(), TOO_LONG);
  clearTimeout(timers.get(id)); running.add(id); tell(id);
  const body = { ...(need.all ? { all: true } : {}), ...(need.ids.length ? { ids: need.ids } : {}) };
  let status = 0, d: unknown = null;
  try {
    const r = await apiFetch(`${API}/face-search/${id}/uploads/sync`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: stop.signal });
    status = r.status; if (r.ok) d = await r.json();
  } catch { d = null; }
  clearTimeout(late); running.delete(id);
  const a: SyncAnswer = !isRec(d) || typeof d.added !== "number" || d.unread ? { state: "unknown" } : d.held ? { state: "held" } : { state: "sure", added: d.added, short: Number(d.short) || 0 };
  last.set(id, a);
  // Gone (404) or not this person's: nothing to ask again.
  if (a.state !== "unknown" || status === 404 || status === 403) { if (needs.get(id)?.n === at) needs.delete(id); }
  else {
    const pause = PAUSES[need.tries];
    need.open = true; need.tries++;
    if (pause) timers.set(id, setTimeout(() => void confirmFace(id, null), pause));
  }
  keep(); tell(id);
  return a;
}

/** Asks the gallery to take in what is on Drive. `null` = only what is still open, once more (told to `useFaceSync`). */
export function confirmFace(id: string, ask: SyncAsk | null, quiet = false): Promise<SyncAnswer> {
  const was = needs.get(id);
  if (ask) needs.set(id, { all: !!ask.all || !!was?.all, ids: [...new Set([...(was?.ids ?? []), ...(ask.ids ?? [])])].slice(-5000), n: (was?.n ?? 0) + 1, open: was?.open ?? false, tries: 0 });
  else if (!was) return Promise.resolve({ state: "sure", added: 0, short: 0 });
  const p = (line.get(id) ?? Promise.resolve()).then(() => once(id));
  line.set(id, p);
  if (!quiet) void p.then(a => tell(id, a));
  return p;
}

/** Photos on Drive that the gallery has not confirmed yet. `onLanded`: a later try got its answer. */
export function useFaceSync(id: string, onLanded: (a: SyncAnswer) => void) {
  const [s, setS] = useState({ open: false, busy: false });
  const told = useRef(onLanded);
  useEffect(() => { told.current = onLanded; });
  useEffect(() => {
    const look = () => setS({ open: !!needs.get(id)?.open, busy: running.has(id) });
    const fn = (of: string, a?: SyncAnswer) => { if (of !== id) return; look(); if (a) told.current(a); };
    fns.add(fn);
    const before = needs.has(id) ? null : kept(id);
    if (before) { void confirmFace(id, before); const n = needs.get(id); if (n) n.open = true; }
    look();
    return () => { fns.delete(fn); };
  }, [id]);
  return { ...s, again: () => { const n = needs.get(id); if (n) n.tries = 0; void confirmFace(id, null); } };
}
