"use client";

/** StuPanel's own panel: a part that is loading, did not load, or is from before. Never an empty list or a zero instead. */
import { Loader2, RotateCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/lib/format";

const box = "bg-slate-800 border border-slate-700 rounded-xl";
const btn = "h-9 px-4 rounded-lg border border-slate-600 text-xs font-semibold text-slate-100 hover:bg-slate-700 inline-flex items-center gap-1.5 disabled:opacity-60";

export function AdminWaiting({ className }: { className?: string }) {
  return <div role="status" aria-label="Loading" className={cn("flex justify-center py-16", className)}><Loader2 className="w-6 h-6 animate-spin text-indigo-400" aria-hidden /></div>;
}
export function AdminNotLoaded({ what, onRetry, plain, className }: { what: string; onRetry: () => void; /** Already inside a card. */ plain?: boolean; className?: string }) {
  return (
    <div role="alert" className={cn("flex flex-col items-center gap-3 text-center px-5 py-12", !plain && box, className)}>
      <p className="text-sm text-slate-200">{what}</p>
      <button type="button" onClick={onRetry} className={btn}><RotateCw className="w-3.5 h-3.5" aria-hidden />Load it again</button>
    </div>
  );
}
export function AdminNotFresh({ what, onRetry, busy, action = "Load it again", className }: { what: string; onRetry: () => void; busy?: boolean; action?: string; className?: string }) {
  return (
    <div role="alert" className={cn("rounded-xl border border-amber-700/60 bg-amber-900/20 text-amber-200 px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-2", className)}>
      <p className="flex-1 basis-[220px] text-[13px] leading-5">{what}</p>
      <button type="button" onClick={onRetry} disabled={busy} className={btn}><RotateCw className={cn("w-3.5 h-3.5", busy && "animate-spin")} aria-hidden />{action}</button>
    </div>
  );
}
/** The end of a list that is read in pieces: how much of it is here, and the rest. */
export function AdminMore({ shown, total, more, onMore, className }: { shown: number; total: number; more: "no" | "can" | "loading" | "error"; onMore: () => void; className?: string }) {
  if (more === "no") return null;
  return (
    <div className={cn("px-4 py-3 flex flex-wrap items-center justify-between gap-2", className)}>
      <p className="text-xs text-slate-400" role={more === "error" ? "alert" : undefined}>{more === "error" ? "The rest did not load." : `${shown.toLocaleString()} of ${total.toLocaleString()} shown`}</p>
      <button type="button" onClick={onMore} disabled={more === "loading"} className={btn}>{more === "loading" && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden />}{more === "error" ? "Try again" : "Show more"}</button>
    </div>
  );
}

/** An amount in its own currency: ৳1,00,000 or $1,200.50. Never one currency under another's sign. */
export const money = (amount: number, currency: string) => currency === "BDT" ? `৳${amount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}` : formatCurrency(amount, currency);
export type Sum = { currency: string; amount: number };
/** Several currencies next to each other, taka first; nothing at all is ৳0. */
export const sums = (l: Sum[], or = "BDT") => l.length ? [...l].sort((a, b) => Number(b.currency === "BDT") - Number(a.currency === "BDT")).map(x => money(x.amount, x.currency)).join(" + ") : money(0, or);
