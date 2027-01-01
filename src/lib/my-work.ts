"use client";

/**
 * The studio owner as a team member ("My work"). The menu asks once per session whether they are on the team;
 * joining or leaving changes it at once everywhere.
 */
import { useEffect, useState } from "react";
import { API_URL as API, apiFetch } from "@/lib/api";
import { useAuth } from "@/context/auth-context";
import type { DayOff } from "@/lib/member-prefs";

export type PayTo = "me" | "studio";
export type MyWorkStatus = { on: boolean; wasOn: boolean; payTo: PayTo; memberRoles: string[]; roleLevels: Record<string, string>; showOnWebsite: boolean; /** Monthly salary, 0 = none. */ monthly?: number };
export type Shoot = {
  bookingId: string; number: string; program: string; typeName?: string | null; status: string; booked: boolean; date: string | null; part: string; place: string; mapUrl: string | null;
  shifts: string[]; roles: string[]; ownSetup?: boolean; gear?: string[]; start?: string | null; worth?: number; inProfit?: boolean; forDays?: number;
};
export type EditJob = {
  id: string; role: string; status: string; due: string | null; finishedAt: string | null; items: string[];
  start: { open: boolean; from: string | null }; bookingId: string; program: string; typeName?: string | null; number: string; programStatus: string;
};
export type MoneyRow = {
  bookingId: string; number: string; program: string; status: string; date: string | null; done: boolean; what: { label: string; amount: number; kind: string }[];
  worth: number; inProfit: boolean; bill: number; paid: number; now: number; later: number;
};
export type SalaryRow = { id: string; month: number; year: number; amount: number; paid: boolean; paidOn: string | null; account: string | null; due: boolean };
export type Taken = { id: string; date: string; amount: number; account: string | null; note?: string; parts: { bookingId: string; bookingNumber: string; eventName: string | null; amount: number }[] };
type Rate = { roleId: string; rate: number; rateType: string; withSetup?: number; workType?: string; label?: string };
type Gear = { id: string; category: string; name: string; rent: number; rentUnit: string; rents?: Record<string, number>; lend?: boolean; state?: string; inside?: string };
export type MyWork = MyWorkStatus & {
  name: string; avatarUrl: string | null; today: string; memberId?: string; lastRoles?: string[];
  shoots: { coming: Shoot[]; past: Shoot[]; pastTotal: number }; /** Every job still to do, and the newest finished ones. */ editing: EditJob[];
  money: { ready: number; salaryReady?: number; salary?: SalaryRow[]; later: number; takenThisMonth: number; rows: MoneyRow[]; taken: Taken[] };
  setup: Gear[]; roleRates: Rate[]; daysOff: DayOff[]; workTypes: Record<string, string>;
};

const EVENT = "sp:my-work";
let cache: MyWorkStatus | null = null, loading = false;
export function setMyWork(s: MyWorkStatus) { cache = { on: s.on, wasOn: s.wasOn, payTo: s.payTo, memberRoles: s.memberRoles, roleLevels: s.roleLevels, showOnWebsite: s.showOnWebsite, monthly: s.monthly ?? 0 }; window.dispatchEvent(new Event(EVENT)); }

/** null while loading, and for everybody who is not the owner. */
export function useMyWork(): MyWorkStatus | null {
  const owner = useAuth().user?.role === "owner";
  const [s, setS] = useState<MyWorkStatus | null>(cache);
  useEffect(() => {
    if (!owner) return;
    const sync = () => setS(cache);
    window.addEventListener(EVENT, sync);
    sync();
    if (!cache && !loading) {
      loading = true;
      apiFetch(`${API}/my-work/me`).then(r => (r.ok ? r.json() : null)).then(d => { if (d && !cache) setMyWork(d); }).catch(() => {}).finally(() => { loading = false; });
    }
    return () => window.removeEventListener(EVENT, sync);
  }, [owner]);
  return owner ? s : null;
}

/** Save something of my own work. The message to show, or null when it went well. */
export async function saveMyWork(path: string, body: unknown, method = "PATCH"): Promise<{ error: string } | { data: unknown }> {
  try {
    const r = await apiFetch(`${API}/my-work${path}`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return { error: (Array.isArray(d.message) ? d.message[0] : d.message) || "Couldn't save. Please try again." };
    return { data: d };
  } catch { return { error: "Couldn't save. Check your internet and try again." }; }
}
