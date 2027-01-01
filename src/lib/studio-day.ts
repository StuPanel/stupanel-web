"use client";
import { useEffect, useRef } from "react";

/** The day it is now in a time zone ("2031-01-05"). Empty when the zone is not known here. */
export function dayIn(timeZone: string, at = new Date()): string {
  try { return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at); } catch { return ""; }
}
/** The hour it is now in a time zone, 0–23. */
export function hourIn(timeZone: string, at = new Date()): number {
  try { return Number(new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23" }).format(at)); } catch { return at.getHours(); }
}
/** A plain day as a date to read its parts from with getUTC…(): no time zone can move it. */
export const plainDay = (day: string) => new Date(`${day}T00:00:00Z`);
export const daysBetween = (from: string, to: string) => Math.round((plainDay(to).getTime() - plainDay(from).getTime()) / 86400000);
export const addDays = (day: string, n: number) => new Date(plainDay(day).getTime() + n * 86400000).toISOString().slice(0, 10);

/** Runs when the person comes back to this page (another tab or app), at most once in `everyMs`. */
export function useReturn(back: () => void, everyMs: number) {
  const run = useRef(back), last = useRef(0);
  useEffect(() => { run.current = back; });
  useEffect(() => {
    last.current = Date.now();
    const on = () => { if (document.visibilityState !== "visible" || Date.now() - last.current < everyMs) return; last.current = Date.now(); run.current(); };
    document.addEventListener("visibilitychange", on); window.addEventListener("focus", on);
    return () => { document.removeEventListener("visibilitychange", on); window.removeEventListener("focus", on); };
  }, [everyMs]);
}
