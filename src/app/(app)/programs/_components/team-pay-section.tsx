"use client";

/**
 * Team pay on a program: each person's bill, what they've been paid, what's left,
 * and a Pay button. Payments are saved on the program (costEntries[].payments),
 * so the member's profile, salary page and reports see them too.
 */
import { useState } from "react";
import { AccountPicker } from "@/components/account-picker";
import { Check, ChevronRight, Loader2, Lock, Trash2, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";
import { apiFetch, API_URL as API } from "@/lib/api";
import { formatCurrency, currencySymbol, currencyPad, localDateStr } from "@/lib/format";
import { askConfirm, notify } from "@/components/feedback";
import { CARD_SHADOW } from "@/components/ui/apple";
import { FormDrawer, FormGroup, Field, inputCls } from "@/components/ui/form-kit";
import { fmtDate } from "./constants";
import { BILL_LOCKED_STATUSES, type Booking, type CostEntry, type TeamMember } from "./types";
import { jumpToField } from "@/lib/jump-to-field";
import { entryDue, entryMoney } from "@/lib/team-money";
import { OwnerMark } from "@/components/owner-mark";
import { useAuth } from "@/context/auth-context";
import { editorPayMissing } from "./editor-pay";
import { lineTotal, needsPrice, onSalary } from "./pricing";

const METHODS = [{ v: "cash", l: "Cash" }, { v: "mobile_banking", l: "Mobile wallet" }, { v: "bank_transfer", l: "Bank" }, { v: "other", l: "Other" }];
const methodName = (v: string) => METHODS.find(m => m.v === v)?.l ?? v;

export function TeamPaySection({ booking, onSaved, onPay, canPay = true, team = [] }: {
  booking: Booking; onSaved: () => void;
  /** Open the place where this person's pay is written. */
  onPay?: (memberId: string) => void;
  /** Managers pay only when the owner ticked Team pay for them. */
  canPay?: boolean;
  team?: TeamMember[];
}) {
  const entries = (booking.costEntries ?? []) as CostEntry[];
  const me = useAuth().user;
  const isOwner = (id?: string | null) => !!id && !!team.find(t => t.id === id)?.isOwner;
  const [paying, setPaying] = useState<CostEntry | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  // People on the program whose pay is on no bill yet: on a shift without any line, or an editor chosen later.
  const onShifts = [...new Map((booking.eventDays ?? []).flatMap(d => (d.shifts ?? []).flatMap(s => (s.assignments ?? []).map(a => [a.id, a.name] as const)))).entries()]
    .filter(([id]) => id && !entries.some(e => e.memberId === id) && !onSalary(team.find(t => t.id === id)))
    .map(([id, name]) => { const m = team.find(t => t.id === id); return { id, name: (m ? `${m.firstName} ${m.lastName ?? ""}`.trim() : name) || "Team member", what: "On a shift" }; });
  const cancelled = booking.status === "cancelled" || booking.status === "refunded";
  const unset = cancelled ? [] : [...onShifts, ...(booking.editorAssignments ?? []).filter(e => editorPayMissing(entries, e.userId, e.role, team) && !entries.some(x => x.memberId === e.userId && (x.lines ?? []).some(needsPrice)) && !onShifts.some(o => o.id === e.userId))
    .map(e => ({ id: e.userId, name: `${e.user?.firstName ?? ""} ${e.user?.lastName ?? ""}`.trim() || "An editor", what: e.role === "photo_editor" ? "Photo editor" : "Video editor" }))];
  if (!entries.length && !unset.length) return null;
  const notBooked = booking.status === "inquiry" || booking.status === "quote_sent";
  const locked = BILL_LOCKED_STATUSES.includes(booking.status);
  const today = localDateStr();
  const all = entries.map(e => entryDue(booking, e, today));
  const total = all.reduce((s, m) => s + m.bill, 0), paid = all.reduce((s, m) => s + m.paid, 0), nowAll = all.reduce((s, m) => s + m.now, 0), laterAll = all.reduce((s, m) => s + m.later, 0);

  async function undo(e: CostEntry, pid: string) {
    if (!e.memberId) return;
    setBusy(pid);
    try {
      const r = await apiFetch(`${API}/bookings/${booking.id}/team-pay/${e.memberId}/${pid}`, { method: "DELETE" });
      if (r.ok) { notify("Payment removed"); onSaved(); } else notify("Couldn't remove it", { error: true });
    } finally { setBusy(null); }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <h2 className="flex-1 px-1 text-[13px] font-bold text-[#4A4658]">Team pay</h2>
        {locked && <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6B6680] bg-[#F1EFF6] px-2 py-0.5 rounded-full"><Lock className="w-3 h-3" />Bill locked</span>}
      </div>
      <div className={cn("bg-white rounded-[20px] divide-y divide-[#EEEBF4] overflow-hidden", CARD_SHADOW)}>
        {entries.map(e => {
          const { bill, paid: p, due, now, later, last } = entryDue(booking, e, today), extra = Math.max(0, p - bill);
          // Only the owner takes the owner's own pay.
          const own = isOwner(e.memberId), mayTake = canPay && (!own || e.memberId === me?.id);
          return (
            <div key={e.id} className="px-4 py-3">
              <div className="flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <p className="text-[15px] font-semibold text-[#17151F] truncate">{e.memberName}{own && <OwnerMark className="ml-1.5" />}</p>
                  <p className="text-xs text-[#6B6680]">
                    {e.inProfit ? <>Work worth {formatCurrency(lineTotal(e.lines ?? []), booking.currency)}, stays in the studio&apos;s profit{(bill > 0 || p > 0) && ". "}</> : null}
                    {(!e.inProfit || bill > 0 || p > 0) && <>{notBooked ? "Planned" : "Bill"} {formatCurrency(notBooked ? Number(e.totalBill || 0) : bill, booking.currency)}{p > 0 && <> · paid {formatCurrency(p, booking.currency)}</>}{later > 0 && last && <> · works {fmtDate(last)}</>}</>}
                  </p>
                </div>
                {!cancelled && !locked && !e.inProfit && onPay && e.memberId && (e.lines ?? []).some(needsPrice) ? (
                  <button type="button" onClick={() => onPay(e.memberId!)} className="h-10 px-3.5 rounded-full bg-[#FFF1DC] hover:bg-[#FFE8C6] text-[13px] font-bold text-[#8A5200] inline-flex items-center gap-0.5">Set pay<ChevronRight className="w-4 h-4" aria-hidden /></button>
                ) : null}
                {due > 0 ? (
                  <>
                    <span className="text-right">
                      {now > 0 && <span className="block text-sm font-bold text-[#C2304F] tabular-nums">{formatCurrency(now, booking.currency)}</span>}
                      {later > 0 && <span className="block text-[13px] font-semibold text-[#4A4658] tabular-nums">{formatCurrency(later, booking.currency)} later</span>}
                    </span>
                    {e.memberId && mayTake && (
                      <button type="button" onClick={() => setPaying(e)}
                        className="h-10 px-4 rounded-full bg-[#7D5CEF] hover:bg-[#6C4BE0] text-white text-xs font-semibold inline-flex items-center gap-1">
                        <Wallet className="w-3.5 h-3.5" />{own ? "Take" : "Pay"}
                      </button>
                    )}
                  </>
                ) : bill > 0 || p > 0 ? (
                  <>
                    {extra > 0.009
                      ? <span className="text-xs font-semibold text-[#823072] bg-[#FBF2FA] px-2 py-1 rounded-full tabular-nums">Paid {formatCurrency(extra, booking.currency)} extra</span>
                      : <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1F8A5B] bg-[#F0FAF4] px-2 py-1 rounded-full"><Check className="w-3 h-3" />Paid</span>}
                    {e.memberId && mayTake && (
                      <button type="button" onClick={() => setPaying(e)} aria-label={own ? "Take more" : `Pay ${e.memberName} more`}
                        className="h-10 px-4 rounded-full bg-[#F5F3FA] text-[#5B3FD0] text-xs font-semibold inline-flex items-center gap-1">
                        <Wallet className="w-3.5 h-3.5" />{own ? "Take" : "Pay"}
                      </button>
                    )}
                  </>
                ) : e.inProfit ? <span className="text-xs font-semibold text-[#14613F] bg-[#E7F5EE] px-2.5 py-1 rounded-full whitespace-nowrap">In profit</span> : null}
              </div>
              {(e.payments ?? []).length > 0 && (
                <div className="mt-1.5 space-y-1">
                  {e.payments!.map(x => (
                    <div key={x.id} className="flex items-center gap-2 text-xs text-[#6B6680] pl-2 border-l-2 border-[#CDEBDB]">
                      <span className="flex-1 truncate">{fmtDate(x.date)} · {x.walletName ?? methodName(x.method)}{x.note ? ` · ${x.note}` : ""}</span>
                      <span className="font-semibold text-[#1F8A5B] tabular-nums">{formatCurrency(x.amount, booking.currency)}</span>
                      {mayTake && <button type="button" onClick={() => undo(e, x.id)} disabled={busy === x.id} aria-label="Remove this payment"
                        className="w-9 h-9 -my-1.5 rounded-full flex items-center justify-center text-[#6B6680] hover:text-[#C2304F]">
                        {busy === x.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                      </button>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
        {unset.map(u => (
          <button key={`${u.id}-${u.what}`} type="button" disabled={!onPay} onClick={() => onPay?.(u.id)} className="w-full flex items-center gap-3 px-4 py-3 text-left bg-[#FFF8EC] hover:bg-[#FFF1DC]">
            <span className="flex-1 min-w-0">
              <span className="block text-[15px] font-semibold text-[#17151F] truncate">{u.name}</span>
              <span className="block text-xs text-[#6B4000]">{u.what}. <b>Pay not set</b></span>
            </span>
            <span className="text-[13px] font-bold text-[#8A5200] inline-flex items-center gap-0.5">Add pay<ChevronRight className="w-4 h-4" aria-hidden /></span>
          </button>
        ))}
        {notBooked && total === 0 && entries.length > 0 && <p className="px-4 py-2.5 text-[12.5px] text-[#6B6680]">Not confirmed yet, so nothing is owed. The bills count when you confirm the program.</p>}
        <div className="flex items-center justify-between px-4 py-2.5 bg-[#FAF9FC] text-[13px]">
          <span className="text-[#6B6680]">Total {formatCurrency(total, booking.currency)} · paid {formatCurrency(paid, booking.currency)}</span>
          <span className={cn("font-bold text-right", nowAll > 0 ? "text-[#C2304F]" : "text-[#1F8A5B]")}>Due {formatCurrency(nowAll, booking.currency)}{laterAll > 0 && <span className="font-semibold text-[#4A4658]">, {formatCurrency(laterAll, booking.currency)} later</span>}</span>
        </div>
      </div>
      <PayMember booking={booking} entry={paying} onClose={() => setPaying(null)} onSaved={onSaved} />
    </div>
  );
}

function PayMember({ booking, entry, onClose, onSaved }: { booking: Booking; entry: CostEntry | null; onClose: () => void; onSaved: () => void }) {
  const due = entry ? entryMoney(booking.status, entry).due : 0;
  const [form, setForm] = useState({ amount: "", method: "cash", date: "", note: "", walletId: "" });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const [forId, setForId] = useState<string | null>(null);
  if (entry && forId !== entry.id) {
    setForId(entry.id);
    setForm({ amount: String(due), method: "cash", date: localDateStr(), note: "", walletId: "" });
    setErr("");
  }
  if (!entry && forId) setForId(null);

  async function save() {
    const amount = parseFloat(form.amount) || 0;
    if (amount <= 0) { setErr("Write the amount."); jumpToField("amount"); return; }
    if (!form.walletId) { setErr("Pick the account the money was paid from."); jumpToField("wallet"); return; }
    const over = amount > due + 0.009;
    if (over && !(await askConfirm({
      title: "Pay more than the bill?",
      message: `Only ${formatCurrency(due, booking.currency)} is due to ${entry!.memberName} on this program. You are paying ${formatCurrency(amount - due, booking.currency)} extra.`,
      confirmLabel: "Pay anyway", cancelLabel: "Go back",
    }))) return;
    setSaving(true); setErr("");
    try {
      const r = await apiFetch(`${API}/bookings/${booking.id}/team-pay`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId: entry!.memberId, amount, method: form.method, date: form.date || undefined, note: form.note.trim() || undefined, walletId: form.walletId, allowOver: over || undefined }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setErr(Array.isArray(d.message) ? d.message[0] : d.message || "Couldn't save."); return; }
      notify(`Paid ${formatCurrency(amount, booking.currency)} to ${entry!.memberName}`);
      onSaved(); onClose();
    } catch { setErr("Something went wrong."); }
    finally { setSaving(false); }
  }

  return (
    <FormDrawer open={!!entry} onTop onClose={onClose} icon={Wallet} color="green" title={`Pay ${entry?.memberName ?? ""}`}
      sub={`${booking.eventName ?? booking.bookingNumber} · ${formatCurrency(due, booking.currency)} left`}
      footer={<>
        <button type="button" onClick={onClose} className="flex-1 h-12 rounded-full bg-[#EEEBF4] text-[15px] font-semibold text-[#17151F]">Cancel</button>
        <button type="button" onClick={save} disabled={saving}
          className="flex-[1.4] h-12 rounded-full bg-[#1F8A5B] hover:bg-[#19744C] disabled:opacity-60 text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2">
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}Save payment
        </button>
      </>}>
      {err && <div role="alert" className="mb-4 px-4 py-3 rounded-[14px] bg-[#FDECEF] text-[#8A2340] text-sm font-medium">{err}</div>}
      <FormGroup title="Payment">
        <Field label="Amount" required name="amount">{id => (
          <div className="relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6B6680] text-sm">{currencySymbol().trim()}</span>
            <input style={{ paddingLeft: currencyPad() }} id={id} type="number" inputMode="numeric" min="0" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))}
              className={cn(inputCls, "pl-8 h-12 text-lg font-bold tabular-nums", (parseFloat(form.amount) || 0) > due && "ring-2 ring-[#F2B04B]")} />
            {(parseFloat(form.amount) || 0) > due && (
              <p role="alert" className="mt-2 text-[12px] font-medium text-[#823072] bg-[#FBF2FA] rounded-xl px-3 py-2">
                More than due — {formatCurrency((parseFloat(form.amount) || 0) - due, booking.currency)} extra. You&apos;ll be asked to confirm.
              </p>
            )}
          </div>
        )}</Field>
        <Field label="Paid by">{() => (
          <div className="flex flex-wrap gap-1.5">
            {METHODS.map(o => <button key={o.v} type="button" onClick={() => setForm(f => ({ ...f, method: o.v }))}
              className={cn("h-9 px-3 rounded-full text-[12px] font-semibold", form.method === o.v ? "bg-[#17151F] text-white" : "bg-[#F5F3FA] text-[#4A4658]")}>{o.l}</button>)}
          </div>
        )}</Field>
        <div className="px-4 py-3"><AccountPicker key={entry?.id ?? "none"} label="Paid from" value={form.walletId} method={form.method} payOut={parseFloat(form.amount) || 0} onChange={w => setForm(f => ({ ...f, walletId: w }))} /></div>
        <Field label="Date">{id => <input id={id} type="date" value={form.date} max={localDateStr()} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} className={inputCls} />}</Field>
        <Field label="Note">{id => <input id={id} value={form.note} onChange={e => setForm(f => ({ ...f, note: e.target.value }))} placeholder="e.g. transaction ID" className={inputCls} />}</Field>
      </FormGroup>
    </FormDrawer>
  );
}
