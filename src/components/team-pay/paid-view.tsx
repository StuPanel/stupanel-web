"use client";

/** Team pay → Paid: every payment to the team in one month, for programs and salary, with undo. */
import { useState } from "react";
import { ChevronLeft, ChevronRight, Loader2, Undo2, Wallet } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { fmtDate, formatCurrency, localDateStr } from "@/lib/format";
import { EmptyState, Group, RowsSkeleton } from "@/components/ui/apple";
import { Avatar } from "@/components/ui/profile-kit";
import { askConfirm, notify } from "@/components/feedback";
import { MONTHS } from "@/lib/team-money";
import { nums, useSection, type Read } from "@/lib/use-section";
import { LoadError } from "./load-error";

type Item = {
  id: string; kind: "program" | "salary"; memberId: string | null; name: string; date: string; amount: number; account: string | null; note: string | null;
  parts: { id: string; number: string; name: string | null; amount: number }[]; salary?: { month: number; year: number };
};
/** The answer names its month: another month's list is never taken for this one. */
const readPaid: Read<{ month: string; items: Item[]; total: number }> = (v, q) => (nums(v, ["total"]) && v.month === q.get("month") && Array.isArray(v.items) && v.items.every(x => nums(x, ["amount"]) && typeof x.id === "string" && Array.isArray(x.parts))
  ? v as unknown as { month: string; items: Item[]; total: number } : null);
const step = (m: string, n: number) => { const [y, mo] = m.split("-").map(Number); const d = new Date(Date.UTC(y, mo - 1 + n, 1)); return d.toISOString().slice(0, 7); };

export function PaidView() {
  const thisMonth = localDateStr().slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  /** Goes up when a payment was undone: the month is asked for again. */
  const [gen, setGen] = useState(0);
  const list = useSection(`${API}/team/paid?month=${month}`, readPaid, gen), shown = list.data;
  const [busy, setBusy] = useState<string | null>(null);
  const label = `${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`;

  async function undo(x: Item) {
    if (!(await askConfirm({
      title: "Undo this payment?", danger: true, confirmLabel: "Undo payment",
      message: `${formatCurrency(x.amount)} to ${x.name} goes back into ${x.account ?? "the account"}, and it is owed again.`,
    }))) return;
    setBusy(x.id);
    try {
      const r = x.kind === "salary"
        ? await apiFetch(`${API}/salary/${x.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: "draft" }) })
        : await apiFetch(`${API}/team/${x.memberId}/payments/${encodeURIComponent(x.id)}`, { method: "DELETE" });
      if (!r.ok) { const e = await r.json().catch(() => ({})); notify(e?.message || "Couldn't undo it", { error: true }); return; }
      notify("Payment undone"); setGen(g => g + 1);
    } catch { notify("Couldn't undo it", { error: true }); }
    finally { setBusy(null); }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 mb-4">
        <div className="bg-white rounded-full p-1 inline-flex items-center shadow-[0_1px_2px_rgba(22,18,40,.06)]">
          <button type="button" aria-label="Month before" onClick={() => setMonth(m => step(m, -1))} className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-[#F5F3FA]"><ChevronLeft className="w-5 h-5" /></button>
          <span className="min-w-[132px] text-center text-[14px] font-bold text-[#17151F]" aria-live="polite">{label}</span>
          <button type="button" aria-label="Next month" disabled={month >= thisMonth} onClick={() => setMonth(m => step(m, 1))} className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-[#F5F3FA] disabled:opacity-30"><ChevronRight className="w-5 h-5" /></button>
        </div>
        {shown && <p className="text-[14px] text-[#4A4658]">Paid to the team: <b className="text-[17px] font-extrabold text-[#17151F] tabular-nums">{formatCurrency(shown.total)}</b></p>}
      </div>
      {list.state === "error" ? <LoadError what={`What you paid in ${label} did not load`} onRetry={list.retry} /> : !shown ? <RowsSkeleton n={4} /> : shown.items.length === 0 ? (
        <EmptyState icon={Wallet} title={`No payments in ${label}`} text="Program pay and salary show here once you save them." />
      ) : (
        <Group>
          {shown.items.map(x => (
            <div key={x.id} className="flex items-center gap-3 pl-4 pr-2 py-3 min-h-[68px]">
              <Avatar name={x.name} size={38} />
              <div className="flex-1 min-w-0">
                <p className="text-[15px] font-semibold text-[#17151F] truncate">{x.name}</p>
                <p className="text-[12.5px] text-[#6B6680] truncate">{x.salary ? `${MONTHS[x.salary.month - 1]} ${x.salary.year} salary` : x.parts.length === 1 ? x.parts[0].name || x.parts[0].number : `${x.parts.length} programs: ${x.parts.map(p => p.number).join(", ")}`}</p>
                <p className="text-[12.5px] text-[#6B6680] truncate">{[fmtDate(x.date), x.account, x.note].filter(Boolean).join(", ")}</p>
              </div>
              <span className="text-[15.5px] font-extrabold text-[#1F8A5B] tabular-nums flex-shrink-0">{formatCurrency(x.amount)}</span>
              <button type="button" onClick={() => undo(x)} disabled={busy === x.id || list.busy || (x.kind === "program" && !x.memberId)} aria-label={`Undo payment to ${x.name}`} title="Undo payment"
                className="w-11 h-11 rounded-full flex items-center justify-center text-[#6B6680] hover:bg-[#FDECEF] hover:text-[#C2304F] flex-shrink-0 disabled:opacity-40">
                {busy === x.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Undo2 className="w-4 h-4" />}
              </button>
            </div>
          ))}
        </Group>
      )}
    </div>
  );
}
