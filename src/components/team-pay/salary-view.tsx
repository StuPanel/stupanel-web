"use client";

/** Team pay → Salary: a slip for each person and month, made, changed, paid and undone here. */
import { useMemo, useState } from "react";
import { Banknote, BadgeCheck, Loader2, Plus, Trash2, Undo2, Wand2 } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { fmtDate, formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import { EmptyState, Group, MainButton, RowsSkeleton, SearchField, StatCard } from "@/components/ui/apple";
import { Avatar } from "@/components/ui/profile-kit";
import { PillSelect } from "@/components/ui/pill-select";
import { askConfirm, notify } from "@/components/feedback";
import { matches } from "@/components/list-ui";
import { MONTHS } from "@/lib/team-money";
import { isRec, useAllPages, useSection, type Read } from "@/lib/use-section";
import { NotLoaded } from "@/components/ui/section-state";
import { SalaryPayDrawer, SlipDrawer, monthlyOf, readSlips, type SalaryMember, type SalaryToPay, type Slip } from "./salary-drawers";
import { LoadError } from "./load-error";

const readMembers: Read<SalaryMember[]> = v => (Array.isArray(v) && v.every(m => isRec(m) && typeof m.id === "string") ? v as SalaryMember[] : null);
const NO_SLIPS: Slip[] = [], NOBODY: SalaryMember[] = [];
const nameOf = (m?: { firstName: string; lastName?: string | null }) => `${m?.firstName ?? ""} ${m?.lastName ?? ""}`.trim() || "Team member";

export function SalaryView() {
  const now = new Date(), cy = now.getFullYear(), cm = now.getMonth() + 1;
  const [year, setYear] = useState(cy);
  const [month, setMonth] = useState(0);
  const [q, setQ] = useState("");
  const [form, setForm] = useState<{ slip: Slip | null } | null>(null);
  const [paying, setPaying] = useState<SalaryToPay | null>(null);
  const [busy, setBusy] = useState("");

  // The whole year is loaded; the month is picked from it (so "already has a slip" is always known).
  const [gen, setGen] = useState(0);
  const load = () => setGen(g => g + 1);
  const all = useAllPages(`${API}/salary?year=${year}&limit=100`, readSlips, gen), slips = all.data ?? NO_SLIPS;
  const team = useSection(`${API}/salary/team-members`, readMembers, gen), members = team.data ?? NOBODY;
  /** Asked for again after a change: nothing is paid, undone or made from the numbers of before. */
  const old = all.busy;

  const inMonth = useMemo(() => slips.filter(s => !month || s.month === month), [slips, month]);
  const list = inMonth.filter(s => matches(q, nameOf(s.teamMember), s.notes ?? ""));
  const sum = (l: Slip[]) => l.reduce((n, s) => n + Number(s.netSalary), 0);
  const paid = inMonth.filter(s => s.status === "paid"), open = inMonth.filter(s => s.status !== "paid");
  const period = month ? `${MONTHS[month - 1]} ${year}` : String(year);

  // People paid by the month who have no slip for the month on the screen (this month when no month is picked).
  const forMonth = month || (year === cy ? cm : 0);
  const missing = forMonth && (year < cy || (year === cy && forMonth <= cm)) ? members.filter(m => monthlyOf(m) > 0 && !slips.some(s => s.teamMember.id === m.id && s.month === forMonth && s.year === year)) : [];

  async function makeAll() {
    if (!(await askConfirm({
      title: `Make ${missing.length} slip${missing.length === 1 ? "" : "s"} for ${MONTHS[forMonth - 1]}?`,
      message: `${missing.map(m => `• ${nameOf(m)}: ${formatCurrency(monthlyOf(m))}`).join("\n")}\n\nNothing is paid yet. You can change a slip before you pay it.`, confirmLabel: "Make slips",
    }))) return;
    setBusy("all");
    let bad = 0;
    for (const m of missing) {
      const r = await apiFetch(`${API}/salary`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ teamMemberId: m.id, month: forMonth, year, baseSalary: monthlyOf(m) }) }).catch(() => null);
      if (!r?.ok) bad++;
    }
    setBusy("");
    if (bad) notify(`${bad} slip${bad === 1 ? "" : "s"} couldn't be made. Try again.`, { error: true }); else notify("Slips made");
    load();
  }
  async function act(s: Slip, kind: "delete" | "undo") {
    const isPaid = s.status === "paid", amount = formatCurrency(Number(s.netSalary));
    if (!(await askConfirm(kind === "undo"
      ? { title: "Undo this payment?", danger: true, confirmLabel: "Undo payment", message: `${amount} goes back into the account it was paid from. The slip stays, not paid.` }
      : { title: "Delete this salary slip?", danger: true, confirmLabel: "Delete", message: isPaid ? `It is already paid. ${amount} goes back into the account it was paid from.` : "It is not paid yet, so no account changes." }))) return;
    setBusy(s.id);
    try {
      const r = await apiFetch(`${API}/salary/${s.id}`, kind === "delete" ? { method: "DELETE" } : { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: "draft" }) });
      if (!r.ok) { const d = await r.json().catch(() => ({})); notify(d?.message || "Couldn't do that. Try again.", { error: true }); return; }
      notify(kind === "delete" ? "Slip deleted" : "Payment undone"); load();
    } catch { notify("Couldn't do that. Try again.", { error: true }); }
    finally { setBusy(""); }
  }

  const years = [...(cm >= 11 ? [cy + 1] : []), cy, cy - 1, cy - 2];
  const icon = "w-11 h-11 rounded-full flex items-center justify-center text-[#6B6680] flex-shrink-0 disabled:opacity-40";

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <PillSelect label="Year" value={String(year)} onChange={v => setYear(+v)} options={years.map(y => ({ value: String(y), label: String(y) }))} />
        <PillSelect label="Month" value={String(month)} onChange={v => setMonth(+v)} options={[{ value: "0", label: "All months" }, ...MONTHS.map((m, i) => ({ value: String(i + 1), label: m }))]} />
        <div className="ml-auto"><MainButton icon={Plus} onClick={() => setForm({ slip: null })} disabled={!team.data}>New slip</MainButton></div>
      </div>

      {team.state === "error" && <div className="mb-4 bg-white rounded-[20px]"><NotLoaded what="Your team did not load, so a new slip can't be made and missing slips are not shown." onRetry={team.retry} className="py-5" /></div>}
      {all.state === "error" ? <LoadError what={`The salary slips of ${year} did not load`} onRetry={all.retry} /> : !all.data ? <RowsSkeleton n={4} /> : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 mb-5">
            <StatCard icon={Banknote} color="orchid" label="Not paid" value={formatCurrency(sum(open))} sub={period} />
            <StatCard icon={BadgeCheck} color="green" label="Paid" value={formatCurrency(sum(paid))} sub={period} />
          </div>
          {missing.length > 0 && (
            <div className="mb-5 flex flex-wrap items-center gap-3 rounded-[18px] bg-[#FFF3E0] px-4 py-3">
              <p className="flex-1 min-w-[200px] text-[14px] text-[#7A4800]"><b>{missing.length === 1 ? nameOf(missing[0]) : `${missing.length} people`}</b> {missing.length === 1 ? "is" : "are"} paid by the month and {missing.length === 1 ? "has" : "have"} no slip for {MONTHS[forMonth - 1]} yet.</p>
              <button type="button" onClick={makeAll} disabled={busy === "all" || old} className="h-10 px-4 rounded-full bg-white text-[13.5px] font-semibold text-[#7A4800] inline-flex items-center gap-1.5">
                {busy === "all" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}Make {missing.length === 1 ? "slip" : "slips"}
              </button>
            </div>
          )}
          {/* A search that is on always shows: it must never hide slips out of sight. */}
          {(inMonth.length > 6 || q.trim() !== "") && <SearchField className="mb-4 sm:max-w-xs" value={q} onChange={setQ} placeholder="Search team member" />}
          {inMonth.length === 0 ? (
            <EmptyState icon={Banknote} title={`No salary slips in ${period}`} text="For people you pay by the month. Pay for programs is under To pay." action={<MainButton icon={Plus} onClick={() => setForm({ slip: null })}>New slip</MainButton>} />
          ) : list.length === 0 ? <EmptyState icon={Banknote} title={`No slips match "${q}"`} text={`${inMonth.length} slip${inMonth.length === 1 ? "" : "s"} in ${period}.`} action={<MainButton onClick={() => setQ("")}>Clear the search</MainButton>} /> : (
            <Group>
              {list.map(s => {
                const isPaid = s.status === "paid", bonus = Number(s.programBonus), cut = Number(s.deductions);
                return (
                  <div key={s.id} className="flex flex-wrap items-center gap-x-2 pl-4 pr-2 py-2">
                    <button type="button" onClick={() => setForm({ slip: s })} aria-label={`Open ${nameOf(s.teamMember)}'s slip for ${MONTHS[s.month - 1]}`} className="flex-1 min-w-[230px] flex items-center gap-3 min-h-[56px] text-left">
                      <Avatar name={nameOf(s.teamMember)} size={38} />
                      <span className="flex-1 min-w-0">
                        <span className="block text-[15px] font-semibold text-[#17151F] truncate">{nameOf(s.teamMember)}</span>
                        <span className="block text-[12.5px] text-[#6B6680]">{MONTHS[s.month - 1]} {s.year}{bonus || cut ? `: ${formatCurrency(Number(s.baseSalary))}${bonus ? ` + ${formatCurrency(bonus)} bonus` : ""}${cut ? ` − ${formatCurrency(cut)} cut` : ""}` : ""}</span>
                        {isPaid && s.paidAt ? <span className="block text-[12.5px] font-semibold text-[#1F8A5B]">Paid {fmtDate(s.paidAt)}</span> : s.notes ? <span className="block text-[12.5px] text-[#6B6680] truncate">{s.notes}</span> : null}
                      </span>
                      <span className={cn("text-[15.5px] font-extrabold tabular-nums flex-shrink-0", isPaid ? "text-[#17151F]" : "text-[#C2304F]")}>{formatCurrency(Number(s.netSalary))}</span>
                    </button>
                    <span className="flex items-center gap-1 ml-auto">
                      {isPaid
                        ? <button type="button" onClick={() => act(s, "undo")} disabled={busy === s.id || old} aria-label="Undo payment" title="Undo payment" className={cn(icon, "hover:bg-[#F1EFF6]")}><Undo2 className="w-4 h-4" /></button>
                        : <button type="button" disabled={old} onClick={() => setPaying({ id: s.id, name: s.teamMember.firstName, month: s.month, year: s.year, amount: Number(s.netSalary) })} className="h-10 px-4 rounded-full bg-[#1F8A5B] hover:bg-[#18724A] disabled:opacity-45 text-white text-[13.5px] font-semibold">Pay</button>}
                      <button type="button" onClick={() => act(s, "delete")} disabled={busy === s.id || old} aria-label="Delete slip" title="Delete slip" className={cn(icon, "hover:bg-[#FDECEF] hover:text-[#C2304F]")}>{busy === s.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}</button>
                    </span>
                  </div>
                );
              })}
            </Group>
          )}
        </>
      )}
      {form && <SlipDrawer slip={form.slip} members={members} slips={slips} slipsYear={year} start={{ month: month || cm, year }} onClose={() => setForm(null)} onSaved={load} />}
      {paying && <SalaryPayDrawer slip={paying} onClose={() => setPaying(null)} onSaved={load} />}
    </div>
  );
}
