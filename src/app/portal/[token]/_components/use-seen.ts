"use client";

/**
 * Which photos the client has already looked at, and where they stopped — so a big gallery
 * shows "Seen 320 of 800" and offers "Continue where you left off" next time.
 * Kept on this device (browser storage) and sent to StuPanel now and then, so another phone shows the same
 * (Faisal 5-DEC-2026). A photo the client marked counts as seen anyway.
 */
import { useCallback, useEffect, useRef, useState } from "react";

export type LastSpot = { a: string; p: string };
type Stored = { s?: string[]; l?: LastSpot | null };

const key = (galleryId: string) => `sp-seen:${galleryId}`;

function read(galleryId: string): Stored {
  try { return JSON.parse(localStorage.getItem(key(galleryId)) || "{}") as Stored; } catch { return {}; }
}

type Server = { seen?: string[]; spot?: LastSpot | null };
type Send = (body: { seen: string[]; spot: LastSpot | null }) => void;

export function useSeen(galleryId: string | undefined, server?: Server, send?: Send) {
  const seen = useRef<Set<string>>(new Set());
  const last = useRef<LastSpot | null>(null);
  /** Bumps when the seen set grows, so counts recompute. */
  const [version, setVersion] = useState(0);
  /** Where they stopped last time (read once when the gallery opens). */
  const [resume, setResume] = useState<LastSpot | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Seen here but not sent to StuPanel yet; sent a few seconds after scrolling stops. */
  const unsent = useRef<Set<string>>(new Set());
  const spotDirty = useRef(false);
  const sendTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sendRef = useRef(send);
  useEffect(() => { sendRef.current = send; });
  const srv = useRef(server);
  useEffect(() => { srv.current = server; });

  useEffect(() => {
    if (!galleryId) return;
    const d = read(galleryId);
    const s = srv.current;
    // This phone's list and the one from StuPanel (other phones) together.
    seen.current = new Set([...(Array.isArray(d.s) ? d.s : []), ...(s?.seen ?? [])]);
    last.current = d.l && d.l.a && d.l.p ? d.l : s?.spot ?? null;
    setResume(last.current);
    setVersion(v => v + 1);
  }, [galleryId]);

  const flushSend = useCallback(() => {
    if (sendTimer.current) { clearTimeout(sendTimer.current); sendTimer.current = null; }
    if (!sendRef.current || (!unsent.current.size && !spotDirty.current)) return;
    sendRef.current({ seen: [...unsent.current], spot: last.current });
    unsent.current.clear(); spotDirty.current = false;
  }, []);
  const queueSend = useCallback(() => {
    if (sendTimer.current) clearTimeout(sendTimer.current);
    sendTimer.current = setTimeout(flushSend, 4000);
  }, [flushSend]);
  // Leaving the page (or hiding it) sends what is left.
  useEffect(() => {
    const away = () => { if (document.visibilityState === "hidden") flushSend(); };
    document.addEventListener("visibilitychange", away);
    return () => { document.removeEventListener("visibilitychange", away); flushSend(); };
  }, [flushSend]);

  const persist = useCallback(() => {
    if (!galleryId) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      try { localStorage.setItem(key(galleryId), JSON.stringify({ s: [...seen.current], l: last.current })); } catch { /* storage off — fine */ }
    }, 500);
  }, [galleryId]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const markSeen = useCallback((ids: string[]) => {
    let added = false;
    for (const id of ids) if (!seen.current.has(id)) { seen.current.add(id); unsent.current.add(id); added = true; }
    if (added) { setVersion(v => v + 1); persist(); queueSend(); }
  }, [persist, queueSend]);

  const setLast = useCallback((spot: LastSpot) => {
    if (last.current?.a === spot.a && last.current?.p === spot.p) return;
    last.current = spot;
    spotDirty.current = true;
    persist(); queueSend();
  }, [persist, queueSend]);

  const isSeen = useCallback((id: string) => seen.current.has(id), []);

  return { isSeen, version, resume, clearResume: () => setResume(null), markSeen, setLast };
}
