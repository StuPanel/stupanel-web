"use client";

/**
 * The studio's day on a client's page. The server decides what is due, over or today by the studio's own day, so the
 * page asks the server's clock too: a phone in another country, or one with a wrong clock, shows the same as the studio.
 */
import { useEffect, useState } from "react";
import { fmtDate, localDateStr } from "@/lib/format";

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

/**
 * A date in words ("3 Jan 2027"). A calendar day (an event, a due date: saved as a day, or as midnight UTC) is that day
 * everywhere; a moment (signed, sent) is the studio's day then. The phone's own time zone never moves it.
 */
export function studioDate(d: string | Date | null | undefined): string {
  if (!d) return fmtDate(d);
  const s = typeof d === "string" ? d : Number.isNaN(d.getTime()) ? "" : d.toISOString(), at = Date.parse(s);
  if (Number.isNaN(at)) return fmtDate(null);
  return fmtDate(`${/^\d{4}-\d{2}-\d{2}(T00:00:00(\.0+)?Z)?$/.test(s) ? s.slice(0, 10) : studioDay(at)}T12:00:00`);
}
