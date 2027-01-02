"use client";

/**
 * What a client chose and StuPanel does not have yet, kept in this tab: after a refresh, or when the screen was closed by
 * the phone's Back, it comes back instead of being gone. Only until it is saved or given up.
 */
import { useCallback, useEffect, useSyncExternalStore } from "react";

const heard = new Set<() => void>();
const at = (key: string) => `sp-unsaved:${key}`;
export function keepHere(key: string, value: unknown | null) {
  const had = hasKept(key);
  try { if (value === null) sessionStorage.removeItem(at(key)); else sessionStorage.setItem(at(key), JSON.stringify(value)); } catch { /* storage is off or full: the screen still has it */ }
  if (had !== hasKept(key)) heard.forEach(f => f());
}
export function readKept(key: string): unknown {
  try { return JSON.parse(sessionStorage.getItem(at(key)) ?? "null"); } catch { return null; }
}
export function hasKept(key: string) { try { return sessionStorage.getItem(at(key)) !== null; } catch { return false; } }
const listen = (f: () => void) => { heard.add(f); return () => { heard.delete(f); }; };
export const useHasKept = (key: string) => useSyncExternalStore(listen, useCallback(() => hasKept(key), [key]), () => false);

/** The browser asks before the page is left or refreshed while something could not be saved. */
export function useLeaveGuard(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const ask = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [on]);
}

/** PUT / POST with a limit on the wait; status 0 = no answer. */
export async function sendPick(url: string, init: RequestInit, limit = 30_000): Promise<{ status: number; ok: boolean; data: Record<string, unknown>; why: string }> {
  const stop = new AbortController(), late = setTimeout(() => stop.abort(), limit);
  try {
    const r = await fetch(url, { ...init, signal: stop.signal }), d: unknown = await r.json().catch(() => null);
    const data = typeof d === "object" && d !== null ? d as Record<string, unknown> : {}, m = Array.isArray(data.message) ? data.message[0] : data.message;
    return { status: r.status, ok: r.ok, data, why: typeof m === "string" && r.status < 500 && r.status !== 429 ? m : "" };
  } catch { return { status: 0, ok: false, data: {}, why: "" }; }
  finally { clearTimeout(late); }
}
/** StuPanel said no, and asking the same again changes nothing by itself. */
export const isRefusal = (status: number) => status >= 400 && status < 500 && ![408, 429].includes(status);
export const NEED_CODE = "Your access code is needed again. Reload this page to enter it: what you chose here is kept.";
/** Waits this long for the last save before asking what to do. */
export const soon = <T,>(p: Promise<T>, ms = 8000) => Promise.race([p, new Promise<false>(r => setTimeout(() => r(false), ms))]);
