"use client";

/**
 * The studio's day on a client's page. The server decides what is due, over or today by the studio's own day, so the
 * page asks the server's clock too: a phone in another country, or one with a wrong clock, shows the same as the studio.
 */
import { useEffect, useState } from "react";
import { localDateStr } from "@/lib/format";

export type StudioClock = { now: string; offset: number };
let skew = 0, offset: number | null = null;

/** From each answer of the server; without one (an older server) the day is the device's. */
export function setStudioClock(c?: StudioClock | null) {
  const at = c ? Date.parse(c.now) : NaN;
  if (Number.isNaN(at) || typeof c?.offset !== "number") return;
  skew = at - Date.now(); offset = c.offset;
}
export const studioNow = () => Date.now() + skew;
/** "2031-01-05": the studio's day at a moment (now, when not said). */
export const studioDay = (at = studioNow()) => (offset === null ? localDateStr(new Date(at)) : new Date(at + offset * 60_000).toISOString().slice(0, 10));

/** The studio's day now; the page is drawn again when it changes at midnight, or when the phone wakes up later. */
export function useStudioDay(): string {
  const [day, setDay] = useState(() => studioDay());
  useEffect(() => {
    const look = () => setDay(studioDay());
    look();
    const every = setInterval(look, 20_000);
    document.addEventListener("visibilitychange", look);
    return () => { clearInterval(every); document.removeEventListener("visibilitychange", look); };
  }, []);
  return day;
}
