"use client";

import { useState, useEffect } from "react";
import { Loader2, Camera, Video, Image, Film, Navigation, Briefcase, Tag, CheckCircle2, HandCoins } from "lucide-react";
import { cn } from "@/lib/utils";
import { apiFetch, API_URL as API } from "@/lib/api";
import { formatCurrency, fmtDate, currencySymbol, currencyPad, localDateStr } from "@/lib/format";
import { type TileColor } from "@/components/ui/apple";
import { Field, FormDrawer, FormGroup, inputCls } from "@/components/ui/form-kit";
import { payoutLine, type Payout } from "@/lib/member-prefs";
import { askConfirm, notify } from "@/components/feedback";
import { AccountPicker } from "@/components/account-picker";
import { jumpToField } from "@/lib/jump-to-field";
import { NotLoaded } from "@/components/ui/section-state";

// ─── Types ──────────────────────────────────────────────────────────────────
export interface Member {
  id: string; memberId: string; username: string | null; email: string; memberType?: string;
  firstName: string; lastName?: string; phone?: string; bio?: string;
  memberRoles: string[]; roleLevels?: Record<string, string>; isActive: boolean; planPausedAt?: string | null;
  login?: import("./member-drawer").MemberLogin;
  payRate?: number | null; payRateType?: string | null;
  roleRates?: { roleId: string; rate: number; rateType: string; withSetup?: number; workType?: string; label?: string; note?: string }[];
  setup?: { id: string; category: string; name: string; rent: number; rentUnit: string; rents?: Record<string, number> }[];
  createdAt: string; adminNotes?: string;
  /** The member's own photo (they add it in their panel). */
  avatarUrl?: string | null;
}

export interface ProgramEntry {
  id: string; bookingNumber: string; eventName?: string;
  eventDate?: string; status: string; currency: string;
  role: string; totalBill: number; paid?: number; due?: number; /** Due today / for work still to come. */ now?: number; later?: number; note: string; clientName: string;
}

export interface UpcomingDay {
  bookingId: string; bookingNumber: string; eventName?: string; clientName: string;
  date: string; location?: string; work: string[];
}

export interface SalarySlip {
  id: string; month: number; year: number;
  baseSalary: string; deductions: string; netSalary: string;
  notes?: string; status: string; paidAt?: string;
  /** Not paid and its month has come. */
  due?: boolean;
}

export interface ProfileData {
  member: Member;
  /** What the member set for themselves (older API: missing). */
  prefs?: import("@/lib/member-prefs").MemberPrefs;
  upcoming?: UpcomingDay[];
  stats: { totalPrograms: number; thisMonthPrograms: number; lifetimeEarned: number; totalPaid: number; pendingAmount: number; programsOwed?: number; salaryOwed?: number; later?: number; advance?: number; extra?: number };
  programs: ProgramEntry[];
  salarySlips: SalarySlip[];
  /** Which half of the pay this viewer may see (older API: missing = everything). */
  sees?: { programs: boolean; salary: boolean };
}

export const ROLES: Record<string, { label: string; icon: React.ElementType; tile: TileColor }> = {
  photographer:    { label: "Photographer",    icon: Camera,     tile: "blue" },
  cinematographer: { label: "Cinematographer", icon: Video,      tile: "deep" },
  photo_editor:    { label: "Photo Editor",    icon: Image,      tile: "green" },
  video_editor:    { label: "Video Editor",    icon: Film,       tile: "orchid" },
  drone_pilot:     { label: "Drone Pilot",     icon: Navigation, tile: "teal" },
  assistant:       { label: "Assistant",       icon: Briefcase,  tile: "ink" },
};
export const role = (id: string) => ROLES[id] ?? { label: id.replace(/_/g, " "), icon: Tag, tile: "violet" as TileColor };
export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// ─── Pay a member (split over the programs they are owed for) ───────────────
type Due = { id: string; bookingNumber: string; eventName: string | null; date: string; bill: number; paid: number; due: number; now: number; later: number };
const PAY_METHODS = [{ v: "cash", l: "Cash" }, { v: "mobile_banking", l: "Mobile wallet" }, { v: "bank_transfer", l: "Bank" }, { v: "other", l: "Other" }];
const r2 = (n: number) => Math.round(n * 100) / 100;
/** What is due today first (oldest program first), then work still to come; anything over goes on the last one (same rule as the API). */
function autoSplit(progs: Due[], amount: number): Record<string, number> {
  const out: Record<string, number> = {};
  let left = r2(amount);
  const give = (id: string, most: number) => { const t = r2(Math.min(left, most)); if (t > 0) { out[id] = r2((out[id] ?? 0) + t); left = r2(left - t); } };
  for (const p of progs) give(p.id, p.now);
  for (const p of progs) give(p.id, p.later);
  if (left > 0 && progs.length) { const last = progs[progs.length - 1].id; out[last] = r2((out[last] ?? 0) + left); }
  return out;
}

export function PayDrawer({ member, onClose, onSaved, payout, own }: { /** The owner takes their own pay (My work). */ own?: boolean; member: Pick<Member, "id" | "firstName">; onClose: () => void; onSaved: () => void; /** How the member asked to be paid. */ payout?: Payout | null }) {
  const [dues, setDues] = useState<Due[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [amount, setAmount] = useState("");
  const [split, setSplit] = useState<Record<string, number>>({});
  const [custom, setCustom] = useState(false);
  // Start on the way the member asked to be paid.
  const [method, setMethod] = useState(() => !payout ? "cash" : payout.method === "bank" ? "bank_transfer" : payout.method === "cash" ? "cash" : payout.method === "other" ? "other" : "mobile_banking");
  const [walletId, setWalletId] = useState("");
  const [date, setDate] = useState(() => localDateStr());
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [tries, setTries] = useState(0);
  useEffect(() => {
    let live = true;
    apiFetch(`${API}/team/${member.id}/dues`).then(r => r.ok ? r.json() : null).then(d => {
      if (!live) return;
      if (!d) { setFailed(true); return; }
      const list: Due[] = d.programs ?? [];
      setDues(list);
      // Starts on what is due today; work still to come is paid ahead only when the studio asks for it.
      const now = Number(d.now ?? d.totalDue ?? 0);
      if (now > 0) { setAmount(String(now)); setSplit(autoSplit(list, now)); }
    }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [member.id, tries]);

  const total = r2((dues ?? []).reduce((s, p) => s + p.due, 0));
  const now = r2((dues ?? []).reduce((s, p) => s + p.now, 0)), later = r2(total - now);
  const nothing = !!dues && !dues.length;
  const amt = parseFloat(amount) || 0;
  const splitSum = r2(Object.values(split).reduce((s, v) => s + (v || 0), 0));
  const setAmountAuto = (v: string) => { setAmount(v); if (!custom && dues) setSplit(autoSplit(dues, parseFloat(v) || 0)); };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!(amt > 0)) { setError(own ? "Write how much you are taking." : "Write how much you are paying."); jumpToField("amount"); return; }
    if (!walletId) { setError("Pick the account the money was paid from."); jumpToField("wallet"); return; }
    if (!dues?.length) return;
    if (Math.abs(splitSum - amt) > 0.009) { setError(`The programs add up to ${formatCurrency(splitSum)}, not ${formatCurrency(amt)}.`); return; }
    const over = amt > total + 0.009 || (dues ?? []).some(p => (split[p.id] ?? 0) > p.due + 0.009);
    if (over && !(await askConfirm({
      title: "Pay more than is due?",
      message: amt > total + 0.009
        ? `${own ? "You have" : `${member.firstName} has`} ${formatCurrency(total)} left to get in all. You are ${own ? "taking" : "paying"} ${formatCurrency(amt - total)} extra.`
        : `One program gets more than its bill (${(dues ?? []).filter(p => (split[p.id] ?? 0) > p.due + 0.009).map(p => p.eventName || p.bookingNumber).join(", ")}).`,
      confirmLabel: "Pay anyway", cancelLabel: "Go back",
    }))) return;
    setSaving(true); setError("");
    try {
      const r = await apiFetch(`${API}/team/${member.id}/payments`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: amt, walletId, method, date, note: note.trim() || undefined, allowOver: over || undefined,
          split: Object.entries(split).filter(([, v]) => v > 0).map(([bookingId, v]) => ({ bookingId, amount: v })),
        }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setError(Array.isArray(d.message) ? d.message[0] : d.message || "Couldn't save. Please try again."); return; }
      notify(own ? `You took ${formatCurrency(amt)}` : `Paid ${formatCurrency(amt)} to ${member.firstName}`); onSaved(); onClose();
    } catch { setError("Couldn't save. Check your internet and try again."); }
    finally { setSaving(false); }
  }

  return (
    <FormDrawer open onTop onClose={onClose} icon={HandCoins} color="green" title={own ? "Take my pay" : `Pay ${member.firstName}`}
      sub={failed ? "Couldn't load what is due" : dues === null ? "Loading…" : now > 0 ? `Due now: ${formatCurrency(now)}${later > 0 ? `, ${formatCurrency(later)} later` : ""}` : later > 0 ? `Nothing due now, ${formatCurrency(later)} for work still to come` : "Nothing due right now"}
      footer={<>
        <button type="button" onClick={onClose} className="flex-1 h-12 rounded-full bg-[#EEEBF4] text-[15px] font-semibold text-[#17151F] hover:bg-[#E4E0EC]">Cancel</button>
        <button type="submit" form="pay-form" disabled={saving || !dues?.length}
          className="flex-[1.4] h-12 rounded-full bg-[#1F8A5B] hover:bg-[#19744C] disabled:opacity-60 text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2">
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}Save payment
        </button>
      </>}>
      {failed && !dues && <div className="bg-white rounded-[16px]"><NotLoaded what="What is due did not load." onRetry={() => { setFailed(false); setTries(t => t + 1); }} /></div>}
      {nothing && <p className="px-4 py-3 rounded-[14px] bg-[#E7F5EE] text-[#14613F] text-sm">{own ? "Nothing is left for you to take. New pay shows here when you work on a program." : `${member.firstName} has nothing left to get for programs. A new bill shows here when they work on a program.`}</p>}
      <form id="pay-form" onSubmit={submit} noValidate hidden={!dues?.length}>
        {error && <div role="alert" className="mb-4 px-4 py-3 rounded-[14px] bg-[#FDECEF] text-[#8A2340] text-sm font-medium">{error}</div>}
        <FormGroup title="Payment">
          <Field label="Amount" required name="amount">
            {id => (
              <div>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6B6680] text-sm">{currencySymbol().trim()}</span>
                  <input style={{ paddingLeft: currencyPad() }} id={id} type="number" inputMode="numeric" min="0" step="100" autoFocus value={amount}
                    onChange={e => setAmountAuto(e.target.value)} placeholder="0"
                    className={cn(inputCls, "pl-8 h-12 text-lg font-bold tabular-nums", amt > total && total >= 0 && dues && "ring-2 ring-[#F2B04B]")} />
                </div>
                {now > 0 && later > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {[{ l: "Due now", v: now }, { l: "All, with work to come", v: total }].map(o => (
                      <button key={o.l} type="button" aria-pressed={Math.abs(amt - o.v) < 0.009} onClick={() => { setCustom(false); setAmount(String(o.v)); if (dues) setSplit(autoSplit(dues, o.v)); }}
                        className={cn("min-h-[36px] px-3 rounded-full text-[12.5px] font-semibold tabular-nums", Math.abs(amt - o.v) < 0.009 ? "bg-[#17151F] text-white" : "bg-[#F5F3FA] text-[#4A4658]")}>{o.l} {formatCurrency(o.v)}</button>
                    ))}
                  </div>
                )}
                {dues && amt > total + 0.009 && (
                  <p role="alert" className="mt-2 text-[12px] font-medium text-[#823072] bg-[#FBF2FA] rounded-xl px-3 py-2">
                    More than due — {formatCurrency(amt - total)} extra. You&apos;ll be asked to confirm.
                  </p>
                )}
              </div>
            )}
          </Field>
          <Field label="Paid by">{() => (
            <div className="flex flex-wrap gap-1.5">
              {PAY_METHODS.map(o => <button key={o.v} type="button" onClick={() => setMethod(o.v)}
                className={cn("h-9 px-3 rounded-full text-[12px] font-semibold", method === o.v ? "bg-[#17151F] text-white" : "bg-[#F5F3FA] text-[#4A4658]")}>{o.l}</button>)}
              {payout && (
                <p className="w-full mt-1 text-[12.5px] text-[#4A4658] rounded-[12px] bg-[#E7F5EE] px-3 py-2">
                  {member.firstName} asked to be paid by <b>{payoutLine(payout)}</b>
                </p>
              )}
            </div>
          )}</Field>
          <div className="px-4 py-3" data-field="wallet"><AccountPicker label="Paid from" value={walletId} method={method} payOut={amt} onChange={setWalletId} /></div>
          <Field label="Date">{id => <input id={id} type="date" value={date} max={localDateStr()} onChange={e => setDate(e.target.value)} className={inputCls} />}</Field>
          <Field label="Note">{id => <input id={id} value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. transaction ID" className={inputCls} />}</Field>
        </FormGroup>

        {dues && dues.length > 0 && (
          <FormGroup title="Goes to these programs" note={custom ? "Change how much each program gets." : "Finished work first, oldest program first."}>
            {dues.map(p => {
              const v = split[p.id] ?? 0;
              return (
                <div key={p.id} className="px-4 py-2.5 flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-[#17151F] truncate">{p.eventName || p.bookingNumber}</p>
                    <p className="text-xs text-[#6B6680] tabular-nums">{p.bookingNumber} · {fmtDate(p.date)} · {p.now > 0 ? `owed ${formatCurrency(p.now)}` : `${formatCurrency(p.later)} later`}</p>
                  </div>
                  {custom ? (
                    <input type="number" min="0" aria-label={`Amount for ${p.bookingNumber}`} value={v || ""}
                      onChange={e => setSplit(sp => ({ ...sp, [p.id]: r2(parseFloat(e.target.value) || 0) }))}
                      className="w-28 h-11 px-2 rounded-[12px] border border-[#E6E2EE] text-[16px] sm:text-sm text-right tabular-nums" />
                  ) : (
                    <span className={cn("text-sm font-bold tabular-nums", v >= p.due && v > 0 ? "text-[#1F8A5B]" : v > 0 ? "text-[#823072]" : "text-[#A29DB3]")}>
                      {v > 0 ? formatCurrency(v) : "—"}
                    </span>
                  )}
                </div>
              );
            })}
            <div className="px-4 py-2.5 flex items-center justify-between text-xs">
              <button type="button" onClick={() => { if (custom && dues) setSplit(autoSplit(dues, amt)); setCustom(c => !c); }} className="min-h-[36px] font-semibold text-[#5B3FD0]">
                {custom ? "Split by itself again" : "Choose amounts myself"}
              </button>
              <span className={cn("font-semibold tabular-nums", Math.abs(splitSum - amt) > 0.009 ? "text-[#C2304F]" : "text-[#6B6680]")}>Total {formatCurrency(splitSum)}</span>
            </div>
          </FormGroup>
        )}
      </form>
    </FormDrawer>
  );
}

export type MemberPayment = { id: string; date: string; amount: number; account: string | null; method: string; note?: string; fromProfile: boolean; parts: { bookingId: string; bookingNumber: string; eventName: string | null; amount: number }[] };
