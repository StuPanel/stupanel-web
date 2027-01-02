"use client";

/** What waits for the owner, what comes after the work is done, and what they took. Same numbers as Team pay. */
import { useState } from "react";
import Link from "next/link";
import { HandCoins, Loader2, Trash2, Wallet } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { fmtDate, fmtMonthYear, formatCurrency } from "@/lib/format";
import { askConfirm, notify } from "@/components/feedback";
import { Chip, Empty, card } from "@/components/ui/profile-page";
import { Salary } from "./salary";
import { PayDrawer } from "@/app/(app)/team/_components/pay-drawer";
import type { MoneyRow, MyWork, Taken } from "@/lib/my-work";

const FIRST = 12;
const state = (r: MoneyRow): { tone: "green" | "grey" | "violet" | "blue"; text: string } =>
  r.now > 0 ? { tone: "violet", text: "Ready to take" }
    : r.later > 0 ? { tone: "blue", text: r.date ? `After ${fmtDate(r.date)}` : "After the shoot" }
    : r.inProfit && !(r.paid > 0) ? { tone: "grey", text: "Left in profit" }
    : r.paid > 0 && r.paid + 0.009 >= r.bill ? { tone: "green", text: "Taken" }
    : { tone: "grey", text: "Not confirmed yet" };

export function Money({ d, old, reload, me }: { d: MyWork; /** What is shown is from before. */ old: boolean; reload: () => Promise<unknown>; me: { id: string; firstName: string } }) {
  const [paying, setPaying] = useState(false);
  const [all, setAll] = useState(false);
  const [allTaken, setAllTaken] = useState(false);
  const [undoing, setUndoing] = useState("");
  const { ready, later, takenThisMonth, taken } = d.money;
  // Ready first, then what comes later, then the rest (newest first).
  const rank = (r: MoneyRow) => (r.now > 0 ? 0 : r.later > 0 ? 1 : 2);
  const rows = [...d.money.rows].sort((a, b) => rank(a) - rank(b) || (rank(a) === 2 ? String(b.date).localeCompare(String(a.date)) : String(a.date ?? "9").localeCompare(String(b.date ?? "9"))));
  const can = ready > 0 || later > 0;
  const salaryReady = d.money.salaryReady ?? 0;

  async function undo(t: Taken) {
    if (!(await askConfirm({ title: "Undo this payment?", message: `${formatCurrency(t.amount)} goes back into ${t.account ?? "the account"} and waits for you again.`, confirmLabel: "Undo payment", danger: true }))) return;
    setUndoing(t.id);
    const r = await apiFetch(`${API}/team/${me.id}/payments/${t.id}`, { method: "DELETE" }).catch(() => null);
    if (r?.ok) notify("Payment undone");
    else notify(r ? "Couldn't undo it. Please try again." : "No answer came, so it is not known if it was undone. Look at the list again.", { error: true });
    await reload();
    setUndoing("");
  }

  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[1.35fr_1fr_1fr] mb-5">
        <section className={cn(card, "p-5 flex flex-wrap items-end justify-between gap-4 sm:col-span-2 lg:col-span-1")} aria-label="Ready to take">
          <div><p className="text-[14px] font-semibold text-[#4A4658]">Ready to take</p><p className="mt-1 text-[30px] font-extrabold tracking-[-0.02em] tabular-nums leading-tight text-[#17151F]">{formatCurrency(ready + salaryReady)}</p>{ready > 0 && salaryReady > 0 && <p className="text-[13px] text-[#6B6680]">{formatCurrency(ready)} for programs, {formatCurrency(salaryReady)} salary</p>}</div>
          {can && <button type="button" disabled={old} onClick={() => setPaying(true)} className={cn("disabled:opacity-50 sp-press h-11 px-5 rounded-full text-[14px] font-semibold inline-flex items-center justify-center gap-2 max-sm:w-full", ready > 0 ? "bg-[#7D5CEF] hover:bg-[#6B4AE0] text-white" : "bg-[#F1EFF6] hover:bg-[#E9E6F0] text-[#17151F]")}><HandCoins className="w-4 h-4" aria-hidden />{ready > 0 ? "Take my pay" : "Take some early"}</button>}
        </section>
        <section className={cn(card, "p-5")} aria-label="Later"><p className="text-[14px] font-semibold text-[#4A4658]">After the work is done</p><p className="mt-1 text-[24px] font-extrabold tracking-[-0.02em] tabular-nums text-[#17151F]">{formatCurrency(later)}</p></section>
        <section className={cn(card, "p-5")} aria-label="Taken this month"><p className="text-[14px] font-semibold text-[#4A4658]">Taken in {fmtMonthYear(d.today)}</p><p className="mt-1 text-[24px] font-extrabold tracking-[-0.02em] tabular-nums text-[#17151F]">{formatCurrency(takenThisMonth)}</p></section>
      </div>

      <Salary d={d} old={old} me={me} reload={reload} />
      {rows.length === 0 ? ((d.monthly ?? 0) > 0 || (d.money.salary ?? []).length > 0 ? null : <Empty icon={Wallet} title="No pay yet" text="When you are on a program and your amount is written there, it shows here." />) : (
        <section className={cn(card, "mb-5 overflow-hidden")} aria-label="Pay for each program">
          <h2 className="px-5 pt-4 pb-3 text-[17px] font-bold text-[#17151F]">For each program</h2>
          <ul className="divide-y divide-[#EEEBF4] border-t border-[#EEEBF4]">
            {(all ? rows : rows.slice(0, FIRST)).map(r => {
              const s = state(r);
              return (
                <li key={r.bookingId}>
                  <Link href={`/programs/${r.bookingId}?tab=team`} className="px-5 py-3.5 grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,1.1fr)_minmax(0,1.3fr)_170px_120px] items-center gap-x-4 gap-y-1 hover:bg-[#F7F5FB] transition-colors">
                    <span className="min-w-0 text-[15px] font-semibold text-[#17151F] truncate">{r.program}</span>
                    <span className="min-w-0 text-[13.5px] text-[#4A4658] max-md:order-3 max-md:col-span-2">{r.what.map(w => w.label).join(", ") || r.number}</span>
                    <span className="max-md:order-4 max-md:col-span-2 max-md:mt-1"><Chip tone={s.tone}>{s.text}</Chip></span>
                    <span className="text-right">
                      <span className="block text-[15px] font-bold text-[#17151F] tabular-nums">{formatCurrency(r.inProfit && !(r.bill > 0) ? 0 : r.bill || r.worth)}</span>
                      {r.inProfit ? <span className="block text-[12px] text-[#6B6680] tabular-nums">worth {formatCurrency(r.worth)}</span> : r.paid > 0 && r.now + r.later > 0 ? <span className="block text-[12px] text-[#6B6680] tabular-nums">{formatCurrency(r.paid)} taken</span> : null}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          {rows.length > FIRST && !all && <button type="button" onClick={() => setAll(true)} className="w-full h-12 border-t border-[#EEEBF4] text-[14px] font-semibold text-[#5B3FD0] hover:bg-[#F7F5FB]">Show {rows.length - FIRST} more</button>}
        </section>
      )}

      {taken.length > 0 && (
        <section className={cn(card, "mb-5 overflow-hidden")} aria-label="What you took">
          <h2 className="px-5 pt-4 pb-3 text-[17px] font-bold text-[#17151F]">What you took</h2>
          <ul className="divide-y divide-[#EEEBF4] border-t border-[#EEEBF4]">
            {taken.slice(0, allTaken ? undefined : FIRST).map(t => (
              <li key={t.id} className="flex items-center gap-3 px-5 py-3">
                <span className="flex-1 min-w-0">
                  <span className="block text-[15px] font-semibold text-[#17151F]">{fmtDate(t.date)}{t.account ? <span className="font-normal text-[#4A4658]">, from {t.account}</span> : null}</span>
                  <span className="block text-[13px] text-[#6B6680] truncate">{t.parts.map(p => p.eventName || p.bookingNumber).join(", ")}{t.note ? `. ${t.note}` : ""}</span>
                </span>
                <span className="text-[15px] font-bold text-[#14613F] tabular-nums">{formatCurrency(t.amount)}</span>
                <button type="button" onClick={() => undo(t)} disabled={!!undoing || old} aria-label={`Undo the payment of ${formatCurrency(t.amount)} on ${fmtDate(t.date)}`} className="w-11 h-11 rounded-full text-[#6B6680] hover:text-[#C2304F] hover:bg-[#FDECEF] disabled:opacity-50 flex items-center justify-center flex-shrink-0">{undoing === t.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}</button>
              </li>
            ))}
          </ul>
          {taken.length > FIRST && !allTaken && <button type="button" onClick={() => setAllTaken(true)} className="w-full h-12 border-t border-[#EEEBF4] text-[14px] font-semibold text-[#5B3FD0] hover:bg-[#F7F5FB]">Show {taken.length - FIRST} more</button>}
        </section>
      )}
      <p className="px-1 mb-5 text-[13px] text-[#6B6680]">This is what you earn for your own work. Taking the studio&rsquo;s profit is separate: Accounts, Owner took.</p>
      {paying && <PayDrawer own member={me} onClose={() => { setPaying(false); void reload(); }} onSaved={() => {}} />}
    </div>
  );
}
