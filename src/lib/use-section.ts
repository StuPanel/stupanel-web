"use client";

/**
 * One part of a page that comes from the API. It remembers what it was asked for: an answer to an older question is
 * never shown, and a part that did not come says so instead of looking empty or zero.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { callApi, isAdminCall } from "@/lib/call-api";
import { mustStop } from "@/lib/platform-api";

export type Rec = Record<string, unknown>;
export const isRec = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);
/** Every one of these is a real number: a missing amount must never be read as zero. */
export const nums = (v: unknown, keys: string[]): v is Rec => isRec(v) && keys.every(k => typeof v[k] === "number" && Number.isFinite(v[k]));

/** Reads an answer: null when it is not what was asked for. `q` is what the asked address says after the "?". */
export type Read<T> = (v: unknown, q: URLSearchParams) => T | null;
export const listOf = <T,>(good: (x: unknown) => boolean): Read<T[]> => v => (Array.isArray(v) && v.every(good) ? v as T[] : null);

const TOO_LONG = 30_000;
/** Asks once. No internet, cut off, too slow, an error or not readable: no data. */
export async function askFor<T>(url: string, read: Read<T>, stop: AbortController): Promise<{ data: T | null; status: number }> {
  const timer = setTimeout(() => stop.abort(), TOO_LONG);
  let status = 0;
  try {
    const r = await callApi(url, { signal: stop.signal });
    status = r.status;
    // StuPanel's own panel: a sign-in that ended goes to its sign-in page, a role that may not see this is told so.
    if (isAdminCall(url)) mustStop(r);
    return { data: r.ok ? read(await r.json(), new URL(url, window.location.origin).searchParams) : null, status };
  } catch { return { data: null, status }; }
  finally { clearTimeout(timer); }
}

/**
 * One question that is more than an address (a POST that changes nothing), asked again when `key` changes. Only the
 * answer to the key of now is ever given: a late one of another plan, code or length is dropped. "" asks nothing.
 */
export function useAnswer<T>(key: string, ask: (stop: AbortSignal) => Promise<{ data: T | null; /** Why not, in the server's words. */ why?: string }>, /** How long an answer may take (ms). */ limit = TOO_LONG) {
  const [tries, setTries] = useState(0);
  const [got, setGot] = useState<{ asked: string; data: T | null; why: string } | null>(null);
  const asked = `${tries}|${key}`, how = useRef(ask);
  useEffect(() => { how.current = ask; });
  useEffect(() => {
    if (!key) return;
    let live = true;
    const stop = new AbortController(), late = setTimeout(() => stop.abort(), limit);
    how.current(stop.signal).catch(() => ({ data: null, why: undefined })).then(r => { clearTimeout(late); if (live) setGot({ asked, data: r.data, why: r.why ?? "" }); });
    return () => { live = false; clearTimeout(late); stop.abort(); };
  }, [asked, key, limit]);
  const now = key && got?.asked === asked ? got : null;
  const retry = useCallback(() => setTries(t => t + 1), []);
  return { state: !key ? "idle" as const : !now ? "loading" as const : now.data === null ? "error" as const : "ready" as const, data: now?.data ?? null, why: now?.why ?? "", retry };
}

export type Section<T> = {
  state: "idle" | "loading" | "error" | "ready"; data: T | null;
  /** The same question is asked again (after a change): what is shown stays until the new answer. */ busy: boolean;
  /** HTTP status of a failed answer; 0 = none came. */ status: number;
  retry: () => void;
};

/** The last answer that came, also while a newer one is on its way or did not come. */
export function useLast<T>(s: Section<T>): T | null {
  const [last, setLast] = useState<T | null>(null);
  if (s.data !== null && s.data !== last) setLast(s.data);
  return s.data ?? last;
}

/**
 * One page of a list, asked by its whole address (search, filter, page). Only the answer to the address of now is shown.
 * Asked again (a higher `gen`), what was there stays until the new answer; `old` = nothing should be done with these rows now.
 */
export function useKept<T>(url: string, read: Read<T>, gen = 0) {
  const s = useSection(url, read, gen);
  const [last, setLast] = useState<{ url: string; data: T } | null>(null);
  if (s.data !== null && !s.busy && (last?.url !== url || last.data !== s.data)) setLast({ url, data: s.data });
  const data = s.data ?? (last?.url === url ? last.data : null);
  return { ...s, data, state: data !== null ? "ready" as const : s.state, /** Shown from before: asking again did not work. */ failed: data !== null && s.state === "error", old: s.busy || s.state === "error" };
}

/**
 * One record a page is about, that can be asked for again after each change (`await load()`) and patched in place.
 * Only the newest question counts; when it does not come, what was there stays and `failed` says so.
 */
export function useRecord<T>(url: string, read: Read<T>) {
  const [got, setGot] = useState<{ data: T | null; failed: boolean; status: number }>({ data: null, failed: false, status: 0 });
  /** Asked for again and not here yet: what is shown is from before. */
  const [busy, setBusy] = useState(true);
  const asking = useRef<AbortController | null>(null);
  /** What came, or null: nothing did, or another question was asked meanwhile. */
  const load = useCallback(async (): Promise<T | null> => {
    if (!url) return null;
    asking.current?.abort();
    const mine = new AbortController();
    asking.current = mine; setBusy(true);
    const { data, status } = await askFor(url, read, mine);
    if (asking.current !== mine) return null;
    asking.current = null; setBusy(false);
    setGot(g => ({ data: data ?? g.data, failed: data === null, status }));
    return data;
  }, [url, read]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); return () => { asking.current?.abort(); asking.current = null; }; }, [load]);
  const patch = useCallback((change: (d: T) => T) => setGot(g => (g.data === null ? g : { ...g, data: change(g.data) })), []);
  /** A part that was really changed on the server: an answer still on its way may be older, so it is asked for again. */
  const change = useCallback((fn: (d: T) => T) => { patch(fn); if (asking.current) void load(); }, [patch, load]);
  /** The whole record as a change answered it. An answer still on its way may be older, so it is asked for again. */
  const put = useCallback((data: T) => { setGot({ data, failed: false, status: 200 }); if (asking.current) void load(); }, [load]);
  const retry = useCallback(() => { setGot(g => ({ ...g, failed: false })); void load(); }, [load]);
  /** Asks when there is time: an answer on its way is waited for first, so looking often never stops the looking. */
  const late = useRef(false);
  const soon = useCallback(() => { if (asking.current) late.current = true; else void load(); }, [load]);
  useEffect(() => { if (!busy && late.current) { late.current = false; void load(); } }, [busy, load]);
  return { ...got, busy, load, soon, patch, change, put, retry };
}

/**
 * Every row of a list the API gives in pages, or nothing: one page that did not come, or a count that does not add up
 * (something was added while the pages were read; then it is read again), is never shown as the whole.
 */
export function useAllPages<T extends { id: string }>(url: string, read: Read<{ rows: T[]; total: number; pages: number }>, gen = 0): Section<T[]> {
  const [tries, setTries] = useState(0);
  const [got, setGot] = useState<{ asked: string; url: string; data: T[] | null; status: number } | null>(null);
  const asked = `${gen}|${tries}|${url}`;
  useEffect(() => {
    if (!url) return;
    let live = true;
    const stop = new AbortController(), at = (n: number) => `${url}${url.includes("?") ? "&" : "?"}page=${n}`;
    (async () => {
      let status = 0;
      for (let round = 0; round < 3 && live; round++) {
        const first = await askFor(at(1), read, stop);
        const rest = first.data ? await Promise.all(Array.from({ length: Math.max(0, first.data.pages - 1) }, (_, i) => askFor(at(i + 2), read, stop))) : [];
        const all = [first, ...rest], bad = all.find(p => !p.data);
        status = (bad ?? first).status;
        if (bad) break;
        const rows = [...new Map(all.flatMap(p => p.data!.rows).map(r => [r.id, r])).values()];
        if (rows.length === first.data!.total && all.every(p => p.data!.total === first.data!.total)) { if (live) setGot({ asked, url, data: rows, status }); return; }
      }
      if (live) setGot({ asked, url, data: null, status });
    })();
    return () => { live = false; stop.abort(); };
  }, [asked, url, read]);
  const retry = useCallback(() => setTries(t => t + 1), []);
  const now = got?.asked === asked ? got : null, before = !now && got?.url === url ? got.data : null;
  return {
    state: !url ? "idle" : now ? (now.data === null ? "error" : "ready") : before !== null ? "ready" : "loading",
    data: url ? now?.data ?? before : null, busy: !!url && !now, status: now?.status ?? 0, retry,
  };
}

/** `url` "" asks nothing. A higher `gen` asks the same again (something was saved). */
export function useSection<T>(url: string, read: Read<T>, gen = 0): Section<T> {
  const [tries, setTries] = useState(0);
  const [got, setGot] = useState<{ asked: string; url: string; data: T | null; status: number } | null>(null);
  const asked = `${gen}|${tries}|${url}`;
  useEffect(() => {
    if (!url) return;
    let live = true;
    const stop = new AbortController();
    askFor(url, read, stop).then(r => { if (live) setGot({ asked, url, ...r }); });
    return () => { live = false; stop.abort(); };
  }, [asked, url, read]);
  const retry = useCallback(() => setTries(t => t + 1), []);
  // Only the answer to what is asked now counts; until it is here this part is loading.
  const now = got?.asked === asked ? got : null, before = !now && got?.url === url ? got.data : null;
  return {
    state: !url ? "idle" : now ? (now.data === null ? "error" : "ready") : before !== null ? "ready" : "loading",
    data: url ? now?.data ?? before : null, busy: !!url && !now, status: now?.status ?? 0, retry,
  };
}

export type Pages<T> = Omit<Section<T[]>, "data"> & {
  /** Every loaded page, first to last, all of one question. */ data: T[] | null;
  more: "no" | "can" | "loading" | "error"; showMore: () => void;
};

/**
 * A list that grows with "Show more". All its pages belong to one question: with another one it starts again at the
 * first page, and a "more" still on its way is dropped. Asked again after a change, it stays as long as it was.
 */
export function usePages<T>(url: string, read: Read<T>, lastOf: (page: T) => number, gen = 0): Pages<T> {
  const [tries, setTries] = useState(0);
  const [got, setGot] = useState<{ asked: string; url: string; data: T[] | null; status: number } | null>(null);
  const [extra, setExtra] = useState<{ asked: string; state: "loading" | "error" } | null>(null);
  const asked = `${gen}|${tries}|${url}`;
  const open = useRef({ url: "", pages: 1 });
  const stopMore = useRef<AbortController | null>(null);
  const pageAt = (n: number) => `${url}${url.includes("?") ? "&" : "?"}page=${n}`;
  useEffect(() => {
    let live = true;
    const stop = new AbortController(), many = open.current.url === url ? open.current.pages : 1;
    Promise.all(Array.from({ length: many }, (_, i) => askFor(`${url}${url.includes("?") ? "&" : "?"}page=${i + 1}`, read, stop))).then(all => {
      if (!live) return;
      const bad = all.find(x => x.data === null);
      let data = bad ? null : all.map(x => x.data as T);
      // Fewer pages than before (lines were deleted): the empty ones at the end go.
      if (data) { data = data.slice(0, Math.max(1, lastOf(data[data.length - 1]))); open.current = { url, pages: data.length }; }
      setGot({ asked, url, data, status: (bad ?? all[0]).status });
    });
    return () => { live = false; stop.abort(); stopMore.current?.abort(); stopMore.current = null; };
  }, [asked, url, read, lastOf]);
  const retry = useCallback(() => setTries(t => t + 1), []);
  const now = got?.asked === asked ? got : null, before = !now && got?.url === url ? got.data : null;
  const data = now?.data ?? before, left = !!data && data.length < lastOf(data[data.length - 1]);
  const waiting = extra?.asked === asked ? extra.state : null;
  const showMore = () => {
    // While the list itself is on its way there is nothing to add to.
    if (!now?.data || !left || stopMore.current) return;
    const stop = new AbortController(), at = now.data.length + 1;
    stopMore.current = stop; setExtra({ asked, state: "loading" });
    askFor(pageAt(at), read, stop).then(r => {
      if (stopMore.current !== stop) return; // another question was asked meanwhile
      stopMore.current = null;
      if (r.data === null) { setExtra({ asked, state: "error" }); return; }
      const page = r.data;
      open.current = { url, pages: at };
      setExtra(null); setGot(g => (g?.asked === asked && g.data ? { ...g, data: [...g.data, page] } : g));
    });
  };
  return { state: now ? (now.data === null ? "error" : "ready") : before ? "ready" : "loading", data, busy: !now, status: now?.status ?? 0, retry, more: !left ? "no" : waiting ?? "can", showMore };
}

/** Every one of these is an amount: the API sends some as numbers and some as their text ("500.00"). */
export const amounts = (v: unknown, keys: string[]): v is Rec => isRec(v) && keys.every(k => (typeof v[k] === "number" || (typeof v[k] === "string" && v[k] !== "")) && Number.isFinite(Number(v[k])));

/**
 * What a list with a search box, one filter and pages is asked for. Another word or filter starts at page 1 in the
 * same step, so no page of the old choice is ever asked for; a word counts a moment after the typing stops.
 */
export function useListAsk(filterAtFirst = "") {
  const [typed, setTyped] = useState("");
  const [ask, setAsk] = useState({ search: "", filter: filterAtFirst, page: 1 });
  const word = typed.trim();
  useEffect(() => {
    const t = setTimeout(() => setAsk(a => (a.search === word ? a : { ...a, search: word, page: 1 })), word ? 300 : 0);
    return () => clearTimeout(t);
  }, [word]);
  const setPage = useCallback((page: number) => setAsk(a => ({ ...a, page })), []);
  const setFilter = useCallback((filter: string) => setAsk(a => ({ ...a, filter, page: 1 })), []);
  return { ...ask, typed, setTyped, typing: word !== ask.search, setPage, setFilter };
}
