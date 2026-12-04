"use client";

/** Shared bits of Super Admin → StuPanel costs: types, money words, the API and the sheet that slides up. */
import { useEffect } from "react";
import { X } from "lucide-react";
import { API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";

export type Cat = { id: string; name: string; icon: string | null; color: string | null; sortOrder: number; archived: boolean; costs: number; subs: Cat[] };
export type CatRef = { id: string; name: string; icon?: string | null; color?: string | null } | null;
export type Entry = {
  id: string; date: string; title: string; vendor: string | null; amount: number; currency: "BDT" | "USD"; rate: number; amountBdt: number;
  kind: "once" | "bill" | "usage"; billId: string | null; paidVia: string | null; note: string | null; receiptUrl: string | null;
  categoryId: string | null; category: CatRef; sub: CatRef;
};
export type Bill = {
  id: string; name: string; vendor: string | null; amount: number; currency: "BDT" | "USD"; every: "month" | "quarter" | "year"; nextDue: string;
  paidVia: string | null; note: string | null; ended: boolean; categoryId: string | null; category: CatRef; sub: CatRef; monthlyBdt: number; daysLeft: number | null;
};
export type CatTotal = { id: string | null; name: string; icon: string | null; color: string | null; total: number; subs: { id: string; name: string; total: number }[] };
export type Summary = {
  period: { kind: "month"; month: string } | { kind: "year"; year: string };
  spent: number; count: number; before: number; change: number | null;
  income: { plans: number; credits: number; storage: number; total: number }; left: number;
  categories: CatTotal[]; trend: { month: string; total: number }[];
  fixed: { monthly: number; yearly: number; bills: number }; due: Bill[]; latest: Entry[]; usdRate: number; years: string[];
};
export type Period = { kind: "month"; month: string } | { kind: "year"; year: string };

export const PAID_VIA = ["bKash", "Nagad", "Card", "Bank", "Cash", "PayPal", "Other"];
export const KIND_WORD: Record<Entry["kind"], string> = { once: "One time", bill: "Bill", usage: "By use" };
export const EVERY_WORD: Record<Bill["every"], string> = { month: "Every month", quarter: "Every 3 months", year: "Every year" };

export const taka = (n: number) => `৳${Math.round(n).toLocaleString("en-IN")}`;
export const money = (n: number, c: "BDT" | "USD") => (c === "USD" ? `$${n.toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}` : taka(n));
export const monthName = (ym: string, long = true) => new Date(`${ym}-01T00:00:00Z`).toLocaleString("en-GB", { month: long ? "long" : "short", year: long ? "numeric" : undefined, timeZone: "UTC" });
export const dayName = (d: string) => {
  const t = todayBD();
  if (d === t) return "Today";
  const y = new Date(Date.parse(`${t}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  if (d === y) return "Yesterday";
  return new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: d.slice(0, 4) === t.slice(0, 4) ? undefined : "numeric", timeZone: "UTC" });
};
/** "Due in 3 days", "2 days late". */
export const dueWord = (d: number | null) => d === null ? "Stopped" : d < 0 ? `${-d} day${d === -1 ? "" : "s"} late` : d === 0 ? "Due today" : d === 1 ? "Due tomorrow" : `Due in ${d} days`;
export const todayBD = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);
export const thisMonth = () => todayBD().slice(0, 7);
export const shiftMonth = (ym: string, by: number) => {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};
export const periodQuery = (p: Period) => (p.kind === "month" ? `month=${p.month}` : `year=${p.year}`);
export const periodWord = (p: Period) => (p.kind === "month" ? monthName(p.month) : `Year ${p.year}`);

const token = () => (typeof window !== "undefined" ? sessionStorage.getItem("admin_token") ?? "" : "");

/** A call to /admin/costs. Throws the server's own words when it says no. */
export async function costApi<T>(path: string, init: { method?: string; body?: unknown; form?: FormData } = {}): Promise<T> {
  const r = await fetch(`${API}/admin/costs${path}`, {
    method: init.method ?? (init.body || init.form ? "POST" : "GET"),
    headers: { Authorization: `Bearer ${token()}`, ...(init.body ? { "Content-Type": "application/json" } : {}) },
    body: init.form ?? (init.body ? JSON.stringify(init.body) : undefined),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) {
    const m = (d as { message?: string | string[] }).message;
    throw new Error(Array.isArray(m) ? m[0] : m || (r.status === 403 ? "Your role cannot change costs." : "Could not do that. Please try again."));
  }
  return d as T;
}

/** The CSV of the costs that match, saved as a file. */
export async function downloadCsv(query: string, name: string) {
  const r = await fetch(`${API}/admin/costs/export.csv?${query}`, { headers: { Authorization: `Bearer ${token()}` } });
  if (!r.ok) throw new Error("Could not make the file.");
  const url = URL.createObjectURL(await r.blob());
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** All categories as a flat list for a picker: main ones and their subs under them. */
export function flatCats(cats: Cat[], withArchived = false) {
  const out: { id: string; label: string; main: Cat; sub: Cat | null }[] = [];
  for (const c of cats) {
    if (c.archived && !withArchived) continue;
    out.push({ id: c.id, label: `${c.icon ?? ""} ${c.name}`.trim(), main: c, sub: null });
    for (const s of c.subs) if (!s.archived || withArchived) out.push({ id: s.id, label: `${c.name} › ${s.name}`, main: c, sub: s });
  }
  return out;
}

/** A sheet that slides up on a phone and sits on the right on a computer. */
export function Sheet({ open, title, onClose, children, footer, tall }: { open: boolean; title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; /** Same height on a phone whatever is inside (so it does not jump as panels change) */ tall?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    const was = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", k); document.body.style.overflow = was; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-[2px]" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label={title}
        className={cn("absolute bg-slate-900 border-slate-700 flex flex-col shadow-2xl",
          "inset-x-0 bottom-0 max-h-[94dvh] rounded-t-[26px] border-t", tall && "h-[94dvh]",
          "sm:inset-y-0 sm:right-0 sm:left-auto sm:w-[460px] sm:h-auto sm:max-h-none sm:rounded-none sm:border-t-0 sm:border-l")}>
        <div className="sm:hidden w-10 h-1 bg-slate-600 rounded-full mx-auto mt-2.5" />
        <div className="flex items-center gap-3 px-5 pt-3 sm:pt-5 pb-3">
          <h2 className="flex-1 text-lg font-semibold text-white">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="w-9 h-9 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center"><X className="w-4 h-4" /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 pb-4">{children}</div>
        {footer && <div className="px-5 py-4 border-t border-slate-800 bg-slate-900 pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </div>
  );
}

export const field = "w-full h-11 rounded-xl bg-slate-800 border border-slate-700 px-3.5 text-[15px] text-white placeholder:text-slate-500 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/25";
export const label = "block text-xs font-medium text-slate-400 mb-1.5";

/** A dot or emoji for a category. */
export function CatIcon({ c, size = 36 }: { c: CatRef; size?: number }) {
  return (
    <span className="rounded-xl flex items-center justify-center flex-shrink-0" style={{ width: size, height: size, background: `${c?.color ?? "#64748B"}26`, fontSize: size * 0.48 }}>
      {c?.icon ?? "❔"}
    </span>
  );
}
