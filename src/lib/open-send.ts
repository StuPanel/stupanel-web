"use client";

/**
 * Something that was sent and must not happen twice (a payment, a new cost), from the moment it goes until the server surely
 * answered. It keeps its id and what was in it in this browser, so closing the window, a refresh or a closed tab never
 * turns "no answer" into a second one: sent again with the same id, the server knows it.
 */
import { useCallback, useMemo, useSyncExternalStore } from "react";
import { newUuid } from "@/lib/new-uuid";
import { isRec } from "@/lib/use-section";
import { whose } from "@/lib/saver";

export type OpenSend<B> = { id: string; body: B; /** When it was last sent */ at: number };
const heard = new Set<() => void>();
/** For a browser without storage: this page still remembers. */
const here = new Map<string, string>();
const keyOf = (name: string) => `sp-open-send:${whose()}:${name}`;
const read = (key: string) => { try { return localStorage.getItem(key) ?? here.get(key) ?? null; } catch { return here.get(key) ?? null; } };
function write(key: string, v: string | null) {
  if (v === null) here.delete(key); else here.set(key, v);
  try { if (v === null) localStorage.removeItem(key); else localStorage.setItem(key, v); } catch { /* `here` has it */ }
  heard.forEach(f => f());
}
const listen = (f: () => void) => { heard.add(f); window.addEventListener("storage", f); return () => { heard.delete(f); window.removeEventListener("storage", f); }; };

export function useOpenSend<B>(name: string) {
  const key = keyOf(name);
  const raw = useSyncExternalStore(listen, useCallback(() => read(key), [key]), () => null);
  const open = useMemo<OpenSend<B> | null>(() => { try { const v: unknown = JSON.parse(raw ?? "null"); return isRec(v) && typeof v.id === "string" && isRec(v.body) ? v as unknown as OpenSend<B> : null; } catch { return null; } }, [raw]);
  /** Written down before it goes. The same `id` = the same thing once more. */
  const start = useCallback((body: B, id: string = newUuid()): OpenSend<B> => { const x = { id, body, at: Date.now() }; write(key, JSON.stringify(x)); return x; }, [key]);
  /** The server surely answered (or the person gave it up). */
  const clear = useCallback((id: string) => { const v = read(key); if (v?.includes(id)) write(key, null); }, [key]);
  return { open, start, clear };
}
/** What was typed in the open window is kept here now: closing it does not ask "Discard your changes?". */
export const windowIsKept = () => document.querySelectorAll("[data-sp-dirty]").forEach(x => x.removeAttribute("data-sp-dirty"));
/** The server said no and did nothing: asking the same again gives the same. Anything else without a yes is "not known". */
export const saidNo = (status: number) => status >= 400 && status < 500 && ![401, 408, 429].includes(status);
