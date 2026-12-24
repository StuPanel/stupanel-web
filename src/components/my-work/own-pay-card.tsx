"use client";

/**
 * "Your pay on this program": only for the owner, on a program they work on. Says what their work is worth and lets them
 * choose, for this program alone, whether it comes to them or stays in the studio's profit. The bar shows both at once.
 */
import { useState } from "react";
import { ChevronRight, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/lib/format";
import { notify } from "@/components/feedback";
import { card } from "@/components/ui/profile-page";
import { saveMyWork, useMyWork, type PayTo } from "@/lib/my-work";
import { lineTotal, needsPrice } from "@/app/(app)/programs/_components/pricing";
import type { Booking } from "@/app/(app)/programs/_components/types";

export function OwnPayCard({ booking: b, userId, net, profit, onSaved, onWrite }: {
  booking: Booking; userId?: string; net: number; profit: number; onSaved: () => void | Promise<unknown>; /** Open the place where the amount is written. */ onWrite: () => void;
}) {
  const [busy, setBusy] = useState<PayTo | null>(null);
  const salary = (useMyWork()?.monthly ?? 0) > 0;
  const entry = (b.costEntries ?? []).find(e => !!userId && e.memberId === userId);
  const working = !!userId && ((b.eventDays ?? []).some(d => (d.shifts ?? []).some(s => (s.assignments ?? []).some(a => a.id === userId))) || (b.editorAssignments ?? []).some(e => e.userId === userId));
  if ((!entry && !working) || b.status === "cancelled" || b.status === "refunded") return null;

  const worth = entry ? (entry.lines ? lineTotal(entry.lines) : Number(entry.totalBill || 0)) : 0;
  const m = (n: number) => formatCurrency(n, b.currency);
  if ((!entry || !(worth > 0)) && salary) {
    return (
      <section aria-label="Your pay on this program" className={cn(card, "mb-6 p-5")}>
        <h2 className="text-[16px] font-bold text-[#17151F]">Your pay on this program</h2>
        <p className="text-[13px] text-[#6B6680] mt-0.5">Your monthly salary covers it. You can still <button type="button" onClick={onWrite} className="font-semibold text-[#5B3FD0] underline underline-offset-2">write an amount</button> for this program.</p>
      </section>
    );
  }
  if (!entry || !(worth > 0)) {
    return (
      <section aria-label="Your pay on this program" className={cn(card, "mb-6 p-5 flex flex-wrap items-center gap-3")}>
        <div className="flex-1 min-w-[200px]">
          <h2 className="text-[16px] font-bold text-[#17151F]">Your pay on this program</h2>
          <p className="text-[13px] text-[#6B6680] mt-0.5">No amount is written for your work yet.</p>
        </div>
        <button type="button" onClick={onWrite} className="h-10 px-4 rounded-full bg-[#FFF1DC] hover:bg-[#FFE8C6] text-[13.5px] font-bold text-[#7A4800] inline-flex items-center gap-1">Write it<ChevronRight className="w-4 h-4" aria-hidden /></button>
      </section>
    );
  }

  const inProfit = !!entry.inProfit, mine = Number(entry.totalBill || 0), paid = Number(entry.paidAmount || 0);
  // The price without VAT: VAT is the government's, never profit.
  const price = Math.max(0, net - Number((b as { taxAmount?: number | string }).taxAmount ?? 0));
  const others = Math.round((price - profit - mine) * 100) / 100;
  const both = profit + mine;
  async function choose(to: PayTo) {
    if (busy || (to === "studio") === inProfit) return;
    setBusy(to);
    const r = await saveMyWork(`/programs/${b.id}/pay-to`, { payTo: to });
    if ("error" in r) notify(r.error, { error: true });
    else { notify(to === "me" ? "Your pay comes to you" : "Your pay stays in the studio's profit"); await onSaved(); }
    setBusy(null);
  }
  const part = (n: number) => ({ flexGrow: Math.max(0, n), flexBasis: 0 });
  const waits = Math.max(0, mine - paid);

  return (
    <section aria-label="Your pay on this program" className={cn(card, "mb-6 p-5 sm:p-6")}>
      <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
        <div className="flex-1 min-w-[220px]">
          <h2 className="text-[16px] font-bold text-[#17151F]">Your pay on this program</h2>
          <p className="text-[13px] text-[#6B6680] mt-0.5">{(entry.lines ?? []).filter(l => Number(l.amount) > 0).map(l => `${l.label} ${l.kind === "deduction" ? "−" : ""}${m(Number(l.amount))}`).join(", ") || m(worth)}</p>
          {(entry.lines ?? []).some(needsPrice) && <button type="button" onClick={onWrite} className="mt-1 text-[13px] font-semibold text-[#8A5200] underline underline-offset-2">Part of your work has no amount. Write it</button>}
        </div>
        <div role="group" aria-label="Where your pay goes" className="grid grid-cols-2 gap-1 p-1 rounded-full bg-[#F1EFF6] w-full sm:w-[320px]">
          {([["me", "Comes to me"], ["studio", "Stays in profit"]] as const).map(([v, l]) => {
            const on = (v === "studio") === inProfit;
            return (
              <button key={v} type="button" aria-pressed={on} disabled={!!busy} onClick={() => choose(v)}
                className={cn("sp-press h-11 rounded-full text-[14px] font-semibold inline-flex items-center justify-center gap-1.5", on ? "bg-white text-[#17151F] shadow-[0_1px_3px_rgba(22,18,40,.14)]" : "text-[#4A4658] hover:text-[#17151F]")}>
                {busy === v && <Loader2 className="w-4 h-4 animate-spin" />}{l}
              </button>
            );
          })}
        </div>
      </div>

      {price > 0 && profit >= 0 && (
        <div role="img" aria-label={`Costs ${m(others)}, your pay ${m(mine)}, profit ${m(profit)}`} className="mt-5 flex gap-1 h-3">
          {[[others, "#B9C9C5"], [mine, "#17151F"], [profit, "#1FAE7E"]].map(([n, c], i) => (
            <span key={i} className={cn("rounded-full transition-[flex-grow] duration-500 ease-out motion-reduce:transition-none", Number(n) > 0 && "min-w-[6px]")} style={{ ...part(Number(n)), background: String(c) }} />
          ))}
        </div>
      )}
      <dl className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-3">
        {([["Program price", m(price), ""], ["Other costs", `−${m(Math.max(0, others))}`, "#B9C9C5"], ["Your pay", mine > 0 ? `−${m(mine)}` : m(0), "#17151F"], [profit < 0 ? "Studio loss" : "Studio profit", m(Math.abs(profit)), "#1FAE7E"]] as const).map(([l, v, dot], i) => (
          <div key={l} className="min-w-0">
            <dt className="text-[13px] text-[#6B6680] inline-flex items-center gap-1.5">{dot && <span aria-hidden className="w-2.5 h-2.5 rounded-full" style={{ background: dot }} />}{l}</dt>
            <dd className={cn("text-[17px] font-bold tabular-nums", i === 3 ? (profit < 0 ? "text-[#C2304F]" : "text-[#14613F]") : "text-[#17151F]")}>{v}</dd>
          </div>
        ))}
      </dl>
      <p aria-live="polite" className="mt-4 rounded-[14px] bg-[#E7F5EE] px-4 py-3 text-[14px] font-medium text-[#14613F] leading-snug">
        {inProfit
          ? <>{profit >= 0 ? <>All {m(profit)} is the studio&rsquo;s profit.</> : <>Your work is not counted as a cost.</>} Nothing waits for you in My money.</>
          : <>{waits > 0 ? <>{m(waits)} waits for you in My money{paid > 0 && <>, you already took {m(paid)}</>}</> : <>You already took {m(paid)}</>}{profit >= 0 && <>, and {m(profit)} is the studio&rsquo;s profit. Together {m(both)}</>}.</>}
      </p>
    </section>
  );
}
