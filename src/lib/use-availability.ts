"use client";

/** "Is the studio free on these dates?" — asked a moment after the dates change; only the answer for the dates as they are now counts. */
import { useEffect, useState } from "react";
import { API_URL as API } from "@/lib/api";
import { nums, useSection, type Read } from "@/lib/use-section";

export type DayCheck = {
  date: string; programs: { id: string; name: string; number?: string; sameClient?: boolean }[];
  /** Other open leads that asked for the day. */ leads: { id: string; name: string }[]; leadCount?: number;
  busyMembers: number; offMembers?: number; freeMembers: number;
};
export type Availability = { team: number; dates: DayCheck[] };
const read: Read<Availability> = v => (nums(v, ["team"]) && Array.isArray(v.dates)
  && v.dates.every(d => nums(d, ["busyMembers", "freeMembers"]) && typeof d.date === "string" && Array.isArray(d.programs) && Array.isArray(d.leads)) ? v as unknown as Availability : null);

/** `more`: what else the address says, "&not=<lead>" or "&client=<id>". Without a date nothing is asked. */
export function useAvailability(dates: (string | null | undefined)[], more = "") {
  const key = [...new Set(dates.filter(Boolean))].sort().join(","), now = key && `${encodeURIComponent(key)}${more}`;
  const [asked, setAsked] = useState("");
  useEffect(() => { const t = setTimeout(() => setAsked(now), now ? 350 : 0); return () => clearTimeout(t); }, [now]);
  const s = useSection(asked && asked === now ? `${API}/leads/availability?dates=${asked}` : "", read);
  return { state: !now ? "idle" as const : asked !== now ? "loading" as const : s.state, data: s.data, retry: s.retry };
}
