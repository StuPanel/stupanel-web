"use client";

/**
 * A list read in pieces (`skip` / `take`) that grows with "Show more". Everything on the screen belongs to one address
 * (this gallery, this filter, this folder): a late answer to another one is dropped. Read again after a change it stays
 * as long as it was, and all of it is read anew, so nothing old is left at the end.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { askFor, type Read } from "@/lib/use-section";

export type Piece<T, X = unknown> = { rows: T[]; total: number; /** Another mark = something in the list changed: two pieces with other marks do not belong together */ mark?: string; /** What the list says about all of it (sums) */ extra?: X };
/** The most the server gives at once. */
const MOST = 500;
const at = (url: string, skip: number, take: number) => `${url}${url.includes("?") ? "&" : "?"}skip=${skip}&take=${take}`;

/** The first `want` rows as they are now. When something was added or removed between two pieces, they are read once more. */
export async function readWhole<T extends { id: string }, X>(url: string, read: Read<Piece<T, X>>, want: number, stop: AbortController): Promise<Piece<T, X> | null> {
  for (let round = 0; ; round++) {
    const all = await Promise.all(Array.from({ length: Math.ceil(want / MOST) }, (_, i) => askFor(at(url, i * MOST, Math.min(MOST, want - i * MOST)), read, stop)));
    if (all.some(x => !x.data)) return null;
    const { total, mark, extra } = all[all.length - 1].data!, rows = [...new Map(all.flatMap(x => x.data!.rows).map(r => [r.id, r])).values()];
    if (round === 2 || (all.every(x => x.data!.total === total && x.data!.mark === mark) && rows.length >= Math.min(want, total))) return { rows, total, mark, extra };
  }
}

const NONE = { url: "", failed: false, old: false, busy: true };
export function useGrown<T extends { id: string }, X = unknown>(url: string, read: Read<Piece<T, X>>, size = 200) {
  const [got, setGot] = useState<(Piece<T, X> & { url: string }) | null>(null);
  const [mark, setMark] = useState(NONE);
  const [extra, setExtra] = useState<{ url: string; state: "loading" | "error" } | null>(null);
  const asking = useRef<AbortController | null>(null), adding = useRef<AbortController | null>(null), again = useRef(false);
  const long = useRef({ url: "", n: 0 });

  /** Asks now; only this answer counts. `old`: what is shown is known to be from before a change. `rows`: how long it should be. */
  const load = useCallback(async ({ old = false, rows = 0 }: { old?: boolean; rows?: number } = {}) => {
    asking.current?.abort(); adding.current?.abort(); adding.current = null; again.current = false;
    const mine = new AbortController();
    asking.current = mine;
    setExtra(rows ? { url, state: "loading" } : null);
    setMark(m => (m.url === url ? { ...m, old: m.old || old, busy: true } : { ...NONE, url, old }));
    const r = await readWhole(url, read, Math.max(size, rows, long.current.url === url ? long.current.n : 0), mine);
    if (asking.current !== mine) return;
    asking.current = null; setExtra(null);
    setMark(m => ({ url, failed: !r, old: !r && m.old, busy: false }));
    if (r) { long.current = { url, n: r.rows.length }; setGot({ url, ...r }); }
  }, [url, read, size]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); return () => { asking.current?.abort(); adding.current?.abort(); asking.current = adding.current = null; }; }, [load]);
  /** Asks when there is time: an answer on its way is waited for first, so looking often never stops the looking. */
  const soon = useCallback(() => { if (asking.current) again.current = true; else void load(); }, [load]);
   
  useEffect(() => { if (!mark.busy && again.current) void load(); }, [mark, load]);
  /** What the server just confirmed, shown at once (an answer still on its way may be older: call `load` after it). */
  const patch = useCallback((fn: (p: Piece<T, X>) => Piece<T, X>) => setGot(g => (g?.url === url ? { ...g, ...fn(g) } : g)), [url]);

  const here = got?.url === url ? got : null, m = mark.url === url ? mark : NONE;
  const showMore = () => {
    if (!here || adding.current || here.rows.length >= here.total) return;
    const n = here.rows.length;
    if (asking.current || m.failed) return void load({ rows: n + size });
    const stop = new AbortController();
    adding.current = stop; setExtra({ url, state: "loading" });
    void askFor(at(url, n, size), read, stop).then(({ data }) => {
      if (adding.current !== stop) return;
      adding.current = null;
      if (!data) return setExtra({ url, state: "error" });
      const ids = new Set(here.rows.map(x => x.id));
      // The list changed since its start was read: all of it is read again, this long.
      if (data.total !== here.total || data.mark !== here.mark || data.rows.some(x => ids.has(x.id))) return void load({ rows: n + size });
      long.current = { url, n: n + data.rows.length };
      setExtra(null); setGot(g => (g?.url === url ? { ...g, rows: [...g.rows, ...data.rows] } : g));
    });
  };
  const left = here ? Math.max(0, here.total - here.rows.length) : 0;
  return {
    rows: here?.rows ?? null, total: here?.total ?? 0, left, extra: here?.extra ?? null,
    state: here ? "ready" as const : m.failed && !m.busy ? "error" as const : "loading" as const,
    /** Shown from before: asking again did not work. */ failed: !!here && m.failed,
    /** What is shown may not be true any more: nothing is done with it. */ old: !!here && (m.old || m.failed),
    busy: m.busy, more: !left ? "no" as const : extra?.url === url ? extra.state : "can" as const,
    load, soon, patch, showMore,
  };
}

/** Ticked rows of one list: another list starts with none, and a row that is no longer there is no longer ticked. */
export function useTicked(of: string, rows: { id: string }[] | null) {
  const [t, setT] = useState<{ of: string; ids: string[] }>({ of: "", ids: [] });
  const picked = useMemo(() => { const here = new Set((rows ?? []).map(r => r.id)); return new Set(t.of === of ? t.ids.filter(x => here.has(x)) : []); }, [t, of, rows]);
  const set = useCallback((ids: Iterable<string>) => setT({ of, ids: [...ids] }), [of]);
  const toggle = (id: string) => set(picked.has(id) ? [...picked].filter(x => x !== id) : [...picked, id]);
  const clear = useCallback(() => set([]), [set]);
  return { picked, set, toggle, clear };
}
