"use client";

/** Pay a month's salary, and make or change a salary slip. Used on Team pay (To pay and Salary). */
import { useState } from "react";
import { Banknote, Loader2, Wallet } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { currencyPad, currencySymbol, formatCurrency, localDateStr } from "@/lib/format";
import { cn } from "@/lib/utils";
import { notify } from "@/components/feedback";
import { AccountPicker } from "@/components/account-picker";
import { Field, FormDrawer, FormGroup, inputCls } from "@/components/ui/form-kit";
import { jumpToField } from "@/lib/jump-to-field";
import { MONTHS } from "@/lib/team-money";
import { amounts, isRec, nums, useAllPages, type Read } from "@/lib/use-section";
import { NotLoaded } from "@/components/ui/section-state";

export type SalaryToPay = { id: string; name: string; month: number; year: number; amount: number };
const cancelCls = "flex-1 h-12 rounded-full bg-[#EEEBF4] text-[15px] font-semibold text-[#17151F] hover:bg-[#E4E0EC]";
const goCls = "flex-[1.4] h-12 rounded-full bg-[#1F8A5B] hover:bg-[#19744C] disabled:opacity-60 text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2";
const why = async (r: Response, fallback: string) => { const d = await r.json().catch(() => ({})); return (Array.isArray(d?.message) ? d.message[0] : d?.message) || fallback; };
const Err = ({ text }: { text: string }) => text ? <div role="alert" className="mb-4 px-4 py-3 rounded-[14px] bg-[#FDECEF] text-[#8A2340] text-sm font-medium">{text}</div> : null;

export function SalaryPayDrawer({ slip, onClose, onSaved, own }: { /** The owner takes their own (My work). */ own?: boolean; slip: SalaryToPay; onClose: () => void; onSaved: () => void }) {
  const [walletId, setWalletId] = useState("");
  const [date, setDate] = useState(() => localDateStr());
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  async function save() {
    if (!walletId) { setErr("Pick the account the salary was paid from."); jumpToField("wallet"); return; }
    setSaving(true); setErr("");
    try {
      const r = await apiFetch(`${API}/salary/${slip.id}/pay`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ walletId, date: date || undefined }) });
      if (!r.ok) { setErr(await why(r, "Couldn't save. Please try again.")); return; }
      notify(own ? "Salary taken" : `Salary paid to ${slip.name}`); onSaved(); onClose();
    } catch { setErr("Couldn't save. Check your internet and try again."); }
    finally { setSaving(false); }
  }
  return (
    <FormDrawer open onTop onClose={onClose} icon={Wallet} color="green" title={own ? "Take my salary" : `Pay ${slip.name}`} sub={`Salary, ${MONTHS[slip.month - 1]} ${slip.year}`}
      footer={<>
        <button type="button" onClick={onClose} className={cancelCls}>Cancel</button>
        <button type="button" onClick={save} disabled={saving} className={goCls}>{saving && <Loader2 className="w-4 h-4 animate-spin" />}Save payment</button>
      </>}>
      <Err text={err} />
      <FormGroup title="Payment">
        <div className="px-4 py-3.5 flex items-center justify-between gap-3">
          <span className="text-[13px] font-semibold text-[#4A4658]">{own ? "Your salary" : "Salary to pay"}</span>
          <span className="text-xl font-extrabold text-[#17151F] tabular-nums">{formatCurrency(slip.amount)}</span>
        </div>
        <div className="px-4 py-3" data-field="wallet"><AccountPicker label={own ? "Take it from" : "Paid from"} value={walletId} method="cash" payOut={slip.amount} onChange={setWalletId} /></div>
        <Field label="Date">{id => <input id={id} type="date" value={date} max={localDateStr()} onChange={e => setDate(e.target.value)} className={inputCls} />}</Field>
      </FormGroup>
    </FormDrawer>
  );
}

export interface SalaryMember { id: string; firstName: string; lastName?: string | null; payRate?: number | string | null; payRateType?: string | null }
export interface Slip {
  id: string; month: number; year: number; baseSalary: number | string; programBonus: number | string; deductions: number | string; netSalary: number | string;
  status: string; notes?: string | null; paidAt?: string | null; teamMember: { id: string; firstName: string; lastName?: string | null };
}
export const readSlips: Read<{ rows: Slip[]; total: number; pages: number }> = v => (nums(v, ["total", "totalPages"]) && Array.isArray(v.data) && v.data.every(s => amounts(s, ["netSalary", "month", "year"]) && typeof s.id === "string" && isRec(s.teamMember))
  ? { rows: v.data as unknown as Slip[], total: v.total as number, pages: v.totalPages as number } : null);
export const monthlyOf = (m?: SalaryMember) => (m?.payRateType === "monthly" && Number(m.payRate) > 0 ? Number(m.payRate) : 0);

/** Make a slip, or change one. A slip already made for that person and month opens for changing instead of being written over. */
export function SlipDrawer({ slip, members, slips, slipsYear, start, onClose, onSaved }: {
  slip: Slip | null; members: SalaryMember[]; /** Every slip of `slipsYear`. */ slips: Slip[]; slipsYear: number; start: { month: number; year: number }; onClose: () => void; onSaved: () => void;
}) {
  const now = new Date(), cy = now.getFullYear();
  const [edit, setEdit] = useState<Slip | null>(slip);
  const [f, setF] = useState(() => ({
    memberId: slip?.teamMember.id ?? "", month: slip?.month ?? start.month, year: slip?.year ?? start.year,
    base: slip ? String(Number(slip.baseSalary) || "") : "", bonus: slip ? String(Number(slip.programBonus) || "") : "", cut: slip ? String(Number(slip.deductions) || "") : "", notes: slip?.notes ?? "",
  }));
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const set = (k: "base" | "bonus" | "cut" | "notes") => (e: { target: { value: string } }) => setF(p => ({ ...p, [k]: e.target.value }));
  // A slip of another year: that year is asked for, so one that is already there is not written over.
  const other = useAllPages(!edit && f.year !== slipsYear ? `${API}/salary?year=${f.year}&limit=100` : "", readSlips);
  const known = f.year === slipsYear ? slips : other.data;
  const there = !edit ? known?.find(s => s.teamMember.id === f.memberId && s.month === f.month && s.year === f.year) : undefined;
  const net = Math.round(((parseFloat(f.base) || 0) + (parseFloat(f.bonus) || 0) - (parseFloat(f.cut) || 0)) * 100) / 100;
  const paid = edit?.status === "paid";
  const name = (m?: { firstName: string; lastName?: string | null }) => `${m?.firstName ?? ""} ${m?.lastName ?? ""}`.trim();

  function pick(id: string) {
    const m = members.find(x => x.id === id);
    // Their monthly salary from the price list, unless something was typed already.
    setF(p => ({ ...p, memberId: id, base: !p.base || members.some(x => String(monthlyOf(x)) === p.base) ? String(monthlyOf(m) || "") : p.base }));
  }
  function openThere(s: Slip) {
    setEdit(s); setErr("");
    setF({ memberId: s.teamMember.id, month: s.month, year: s.year, base: String(Number(s.baseSalary) || ""), bonus: String(Number(s.programBonus) || ""), cut: String(Number(s.deductions) || ""), notes: s.notes ?? "" });
  }
  async function save() {
    if (!f.memberId) { setErr("Choose the team member."); jumpToField("member"); return; }
    if (!edit && !known) { setErr(`The slips of ${f.year} are not here yet, so it is not known whether there is one already.`); return; }
    if (there) { setErr("There is already a slip for this month. Open it to change it."); return; }
    if (!(net > 0)) { setErr(net < 0 ? "The cut is more than the salary." : "Write the salary."); jumpToField(net < 0 ? "cut" : "base"); return; }
    setSaving(true); setErr("");
    const body = { baseSalary: parseFloat(f.base) || 0, programBonus: parseFloat(f.bonus) || 0, deductions: parseFloat(f.cut) || 0, notes: f.notes.trim() };
    try {
      const r = await apiFetch(edit ? `${API}/salary/${edit.id}` : `${API}/salary`, {
        method: edit ? "PATCH" : "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(edit ? body : { ...body, teamMemberId: f.memberId, month: f.month, year: f.year }),
      });
      if (!r.ok) { setErr(await why(r, "Couldn't save. Please try again.")); return; }
      notify(edit ? "Slip changed" : "Slip made"); onSaved(); onClose();
    } catch { setErr("Couldn't save. Check your internet and try again."); }
    finally { setSaving(false); }
  }
  const money = (k: "base" | "bonus" | "cut", label: string, hint?: string) => (
    <Field label={label} name={k} hint={hint} required={k === "base"}>{id => (
      <div className="relative">
        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6B6680] text-sm">{currencySymbol().trim()}</span>
        <input id={id} type="number" inputMode="decimal" min="0" style={{ paddingLeft: currencyPad() }} value={f[k]} onChange={set(k)} placeholder="0" className={cn(inputCls, "pl-8 tabular-nums font-semibold")} />
      </div>
    )}</Field>
  );
  const years = [cy + 1, cy, cy - 1, cy - 2];

  return (
    <FormDrawer open onClose={onClose} icon={Banknote} color="green" title={edit ? "Salary slip" : "New salary slip"} sub={edit ? `${name(edit.teamMember)}, ${MONTHS[edit.month - 1]} ${edit.year}` : "One slip for each person and month"}
      footer={<>
        <button type="button" onClick={onClose} className={cancelCls}>Cancel</button>
        <button type="button" onClick={save} disabled={saving || !!there} className={goCls}>{saving && <Loader2 className="w-4 h-4 animate-spin" />}{edit ? "Save changes" : "Make slip"}</button>
      </>}>
      <Err text={err} />
      {paid && <p role="note" className="mb-4 px-4 py-3 rounded-[14px] bg-[#FFF3E0] text-[#7A4800] text-[13.5px]">This salary is paid. If you change the amount, the account it was paid from changes too.</p>}
      {!edit && (
        <FormGroup title="Who and when">
          <Field label="Team member" required name="member">{id => (
            <select id={id} value={f.memberId} onChange={e => pick(e.target.value)} className={inputCls}>
              <option value="">Choose…</option>
              {members.map(m => <option key={m.id} value={m.id}>{name(m)}</option>)}
            </select>
          )}</Field>
          <div className="grid grid-cols-2">
            <Field label="Month">{id => <select id={id} value={f.month} onChange={e => setF(p => ({ ...p, month: +e.target.value }))} className={inputCls}>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select>}</Field>
            <Field label="Year">{id => <select id={id} value={f.year} onChange={e => setF(p => ({ ...p, year: +e.target.value }))} className={inputCls}>{years.map(y => <option key={y} value={y}>{y}</option>)}</select>}</Field>
          </div>
          {other.state === "error" && <NotLoaded what={`The slips of ${f.year} did not load.`} onRetry={other.retry} className="py-4" />}
          {there && (
            <div role="status" className="px-4 py-3 flex flex-wrap items-center gap-3 bg-[#FFF3E0]">
              <p className="flex-1 min-w-[180px] text-[13.5px] text-[#7A4800]">{name(there.teamMember)} already has a slip for {MONTHS[there.month - 1]}: {formatCurrency(Number(there.netSalary))}{there.status === "paid" ? ", paid" : ""}.</p>
              <button type="button" onClick={() => openThere(there)} className="h-10 px-4 rounded-full bg-white text-[13px] font-semibold text-[#7A4800]">Open it</button>
            </div>
          )}
        </FormGroup>
      )}
      <FormGroup title="Amount">
        {money("base", "Salary")}
        {money("bonus", "Bonus", "Festival or other extra. Program pay is not written here.")}
        {money("cut", "Cut", "Advance taken, leave without pay")}
        <div className="px-4 py-3.5 flex items-center justify-between gap-3 bg-[#FAF9FC] rounded-b-[20px]">
          <span className="text-[13.5px] font-bold text-[#4A4658]">To pay</span>
          <span className={cn("text-xl font-extrabold tabular-nums", net < 0 ? "text-[#C2304F]" : "text-[#17151F]")}>{formatCurrency(net)}</span>
        </div>
      </FormGroup>
      <FormGroup><Field label="Note">{id => <textarea id={id} rows={2} maxLength={2000} value={f.notes} onChange={set("notes")} className={cn(inputCls, "h-auto py-2.5 resize-y")} />}</Field></FormGroup>
    </FormDrawer>
  );
}
