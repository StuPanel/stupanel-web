"use client";

/**
 * One part of the client portal that comes from the API (the portal itself, the photo selections, the music, a program's
 * files). Only the newest question counts; when it does not come, what was there stays and `failed` says so.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { portalHeaders } from "@/lib/portal-session";
import { isRec } from "@/lib/use-section";

const TOO_LONG = 30_000;
/** Asks once. No internet, too slow, an error or not readable: no data. `status` 0 = no answer at all. */
export async function askPortal<T>(url: string, token: string, read: (v: unknown) => T | null, stop: AbortController): Promise<{ data: T | null; status: number; why: string }> {
  const late = setTimeout(() => stop.abort(), TOO_LONG);
  let status = 0;
  try {
    const r = await fetch(url, { headers: portalHeaders(token), signal: stop.signal });
    status = r.status;
    const v: unknown = await r.json();
    return r.ok ? { data: read(v), status, why: "" } : { data: null, status, why: isRec(v) && typeof v.message === "string" ? v.message : "" };
  } catch { return { data: null, status: status >= 200 && status < 300 ? 0 : status, why: "" }; }
  finally { clearTimeout(late); }
}

export type PortalPart<T> = {
  data: T | null; /** The last answer was not usable: `data` is from before, or not there. */ failed: boolean;
  status: number; why: string; busy: boolean;
  /** Goes up with every answer / with every one that could be read. */ answers: number; loads: number;
  /** When `data` came. */ at: number;
  retry: () => void;
  /** Something that is really so on the server now. An answer still on its way may be older, so it is asked for again. */
  change: (fn: (d: T) => T) => void;
};
type Got<T> = { url: string; data: T | null; failed: boolean; status: number; why: string; answers: number; loads: number; at: number };
const none = <T,>(url: string, data: T | null = null): Got<T> => ({ url, data, failed: false, status: 0, why: "", answers: 0, loads: 0, at: 0 });

/** `url` "" asks nothing. `start` = what is known already, shown until the answer is here. */
export function usePortalPart<T>(url: string, token: string, read: (v: unknown) => T | null, start?: T | null): PortalPart<T> {
  const [got, setGot] = useState<Got<T>>(() => none(url, start ?? null));
  const [busy, setBusy] = useState(!!url);
  const asking = useRef<AbortController | null>(null), how = useRef(read);
  useEffect(() => { how.current = read; });
  const load = useCallback(async () => {
    if (!url) return;
    asking.current?.abort();
    const mine = new AbortController();
    asking.current = mine; setBusy(true);
    const r = await askPortal(url, token, v => how.current(v), mine);
    if (asking.current !== mine) return;
    asking.current = null; setBusy(false);
    setGot(g => {
      const was = g.url === url ? g : none<T>(url);
      return { url, data: r.data ?? was.data, failed: r.data === null, status: r.status, why: r.why, answers: was.answers + 1, loads: was.loads + (r.data === null ? 0 : 1), at: r.data === null ? was.at : Date.now() };
    });
  }, [url, token]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); return () => { asking.current?.abort(); asking.current = null; }; }, [load]);
  const change = useCallback((fn: (d: T) => T) => {
    setGot(g => (g.data === null ? g : { ...g, data: fn(g.data) }));
    if (asking.current) void load();
  }, [load]);
  const now = got.url === url ? got : none<T>(url);
  return { ...now, busy: !!url && busy, retry: load, change };
}
