"use client";

/** The owner's monthly salary: one row for each month, taken from a studio account like anyone's (Team pay, Salary). */
import { useState } from "react";
import { Loader2, Undo2 } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { fmtDate, formatCurrency } from "@/lib/format";
import { askConfirm, notify } from "@/components/feedback";
import { Chip, card } from "@/components/ui/profile-page";
import { SalaryPayDrawer, type SalaryToPay } from "@/components/team-pay/salary-drawers";
import { MONTHS } from "@/lib/team-money";
import type { MyWork, SalaryRow } from "@/lib/my-work";

const FIRST = 6;
const send = async (path: string, method: string, body: unknown) => {
  const r = await apiFetch(`${API}/salary${path}`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  const d = await r?.json().catch(() => null);
  return r?.ok ? { data: d } : { error: String((Array.isArray(d?.message) ? d.message[0] : d?.message) || "Couldn't save. Please try again.") };
};

export function Salary({ d, old, me, reload }: { d: MyWork; /** What is shown is from before. */ old: boolean; me: { id: string; firstName: string }; reload: () => Promise<unknown> }) {
  const [paying, setPaying] = useState<SalaryToPay | null>(null);
  const [busy, setBusy] = useState("");
  const [all, setAll] = useState(false);
  const rows = d.money.salary ?? [], monthly = d.on ? d.monthly ?? 0 : 0;
  const year = Number(d.today.slice(0, 4)), month = Number(d.today.slice(5, 7));
  const missing = monthly > 0 && !rows.some(s => s.year === year && s.month === month);
  if (!missing && !rows.length) return null;
  const pay = (s: { id: string; month: number; year: number; amount: number }) => setPaying({ id: s.id, name: me.firstName, month: s.month, year: s.year, amount: s.amount });

  /** This month has no slip yet: make it, then ask which account it comes from. */
  async function start() {
    setBusy("new");
    const r = await send("", "POST", { teamMemberId: me.id, month, year, baseSalary: monthly });
    if ("error" in r) notify(r.error!, { error: true });
    else pay({ id: r.data.id, month, year, amount: Number(r.data.netSalary) });
    await reload();
    setBusy("");
  }
  async function undo(s: SalaryRow) {
    if (!(await askConfirm({ title: "Undo this salary?", message: `${formatCurrency(s.amount)} goes back into ${s.account ?? "the account"} and waits for you again.`, confirmLabel: "Undo", danger: true }))) return;
    setBusy(s.id);
    const r = await send(`/${s.id}`, "PATCH", { status: "draft" });
    if ("error" in r) notify(r.error!, { error: true }); else notify("Salary undone");
    await reload();
    setBusy("");
  }
  const take = "sp-press h-11 px-5 rounded-full bg-[#7D5CEF] hover:bg-[#6B4AE0] disabled:opacity-60 text-white text-[14px] font-semibold inline-flex items-center gap-2 flex-shrink-0";

  return (
    <section className={cn(card, "mb-5 overflow-hidden")} aria-label="Monthly salary">
      <h2 className="px-5 pt-4 pb-3 text-[17px] font-bold text-[#17151F]">Monthly salary</h2>
      <ul className="divide-y divide-[#EEEBF4] border-t border-[#EEEBF4]">
        {missing && (
          <li className="flex items-center gap-3 px-5 py-3">
            <span className="flex-1 min-w-0"><span className="block text-[15px] font-semibold text-[#17151F]">{MONTHS[month - 1]} {year}</span><span className="block text-[13px] text-[#6B6680]">Not taken yet</span></span>
            <span className="text-[15px] font-bold text-[#17151F] tabular-nums">{formatCurrency(monthly)}</span>
            <button type="button" onClick={start} disabled={!!busy || old} className={take}>{busy === "new" && <Loader2 className="w-4 h-4 animate-spin" />}Take</button>
          </li>
        )}
        {(all ? rows : rows.slice(0, FIRST)).map(s => (
          <li key={s.id} className="flex items-center gap-3 px-5 py-3">
            <span className="flex-1 min-w-0">
              <span className="block text-[15px] font-semibold text-[#17151F]">{MONTHS[s.month - 1]} {s.year}</span>
              {s.paid ? <span className="block text-[13px] text-[#6B6680] truncate">Taken{s.paidOn ? ` ${fmtDate(s.paidOn)}` : ""}{s.account ? `, from ${s.account}` : ""}</span> : <span className="mt-1 block"><Chip tone={s.due ? "violet" : "grey"}>{s.due ? "Ready to take" : "A month to come"}</Chip></span>}
            </span>
            <span className={cn("text-[15px] font-bold tabular-nums", s.paid ? "text-[#14613F]" : "text-[#17151F]")}>{formatCurrency(s.amount)}</span>
            {s.paid
              ? <button type="button" onClick={() => undo(s)} disabled={!!busy || old} aria-label={`Undo the salary of ${MONTHS[s.month - 1]} ${s.year}`} className="w-11 h-11 rounded-full text-[#6B6680] hover:bg-[#F1EFF6] flex items-center justify-center flex-shrink-0">{busy === s.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Undo2 className="w-4 h-4" />}</button>
              : <button type="button" onClick={() => pay(s)} disabled={!!busy || old || !(s.amount > 0)} className={take}>Take</button>}
          </li>
        ))}
      </ul>
      {rows.length > FIRST && !all && <button type="button" onClick={() => setAll(true)} className="w-full h-12 border-t border-[#EEEBF4] text-[14px] font-semibold text-[#5B3FD0] hover:bg-[#F7F5FB]">Show {rows.length - FIRST} more</button>}
      {paying && <SalaryPayDrawer own slip={paying} onClose={() => { setPaying(null); void reload(); }} onSaved={() => {}} />}
    </section>
  );
}
