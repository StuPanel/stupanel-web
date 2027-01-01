"use client";

/**
 * Member panel: what the member tells the studio about themselves —
 * days they can't work and how they want to be paid. (Asking for new prices: rate-requests.tsx.)
 */
import { useState } from "react";
import { CalendarOff, Check, Loader2, Plus, Trash2, Wallet } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { askConfirm, notify } from "@/components/feedback";
import { Field, FormDrawer, inputCls } from "@/components/ui/form-kit";
import { Empty, List, Row, Section, card, linkBtn, softBtn } from "@/components/ui/profile-page";
import {
  PAYOUT_METHODS, dayRange, payoutLabel, todayStr,
  type DayOff, type MemberPrefs, type Payout, type PayoutMethod,
} from "@/lib/member-prefs";

async function send(path: string, method: string, body?: unknown): Promise<MemberPrefs | null> {
  try {
    const r = await apiFetch(`${API}${path}`, { method, headers: { "Content-Type": "application/json" }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { notify(Array.isArray(d?.message) ? d.message[0] : d?.message || "Couldn't save", { error: true }); return null; }
    return d as MemberPrefs;
  } catch { notify("Couldn't save — check your internet", { error: true }); return null; }
}

// ─── Days I can't work ──────────────────────────────────────────────────────
/** `own`: the studio owner's own days (My work). */
export function DaysOffSection({ prefs, onChange, own, locked }: { own?: boolean; /** The list is from before: saving it again could bring back or lose a day. */ locked?: boolean; prefs: MemberPrefs; onChange: (p: MemberPrefs) => void }) {
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const today = todayStr();
  const list = prefs.daysOff.filter(d => d.to >= today);

  function start() { setFrom(""); setTo(""); setNote(""); setOpen(true); }

  async function add() {
    if (!from) { notify("Choose the day", { error: true }); return; }
    if (to && to < from) { notify("The last day can't be before the first day", { error: true }); return; }
    setBusy(true);
    const next = await send("/member/days-off", "PATCH", { items: [...prefs.daysOff, { from, to: to || from, note: note.trim() || undefined }] });
    setBusy(false);
    if (!next) return;
    onChange(next);
    setOpen(false);
    // Already on a shift that day: say so, so they tell the studio (the studio also sees it on Equipment).
    const raw = (next as MemberPrefs & { clashes?: unknown }).clashes;
    const clash = Array.isArray(raw) ? (raw as { date: string; number: string; name: string }[]) : [];
    if (clash.length) {
      await askConfirm({
        title: "You're already on a shift then",
        message: `${clash.map(c => `${dayRange({ from: c.date, to: c.date } as DayOff)} — ${[c.number, c.name].filter(Boolean).join(" · ")}`).join("\n")}\n\nThe day off is saved. ${own ? "Give this shift to someone else on the program." : "Please tell the studio, so they can give this shift to someone else."}`,
        confirmLabel: "OK", cancelLabel: "Close",
      });
    } else notify(own ? "Saved" : "Saved — the studio will see it");
  }
  async function remove(d: DayOff) {
    if (!(await askConfirm({ title: "Remove this day off?", message: `${dayRange(d)} — ${own ? "you show as free on this day again" : "the studio can give you work on this day again"}.`, confirmLabel: "Remove" }))) return;
    const next = await send("/member/days-off", "PATCH", { items: prefs.daysOff.filter(x => x.id !== d.id) });
    if (next) onChange(next);
  }

  return (
    <Section title="Days I can't work" action={list.length > 0 ? <button type="button" onClick={start} disabled={locked} className={linkBtn}><Plus className="w-3.5 h-3.5" />Add</button> : undefined}>
      {list.length === 0 ? (
        <Empty icon={CalendarOff} title="No days off" text={own ? "Going away or busy? Add the days, and you show as off when a shift is given." : "Going away or busy? Add the days, so the studio doesn't give you a shift then."}>
          <button type="button" onClick={start} disabled={locked} className={softBtn}><Plus className="w-4 h-4" />Add days off</button>
        </Empty>
      ) : (
        <List>
          {list.map(d => (
            <Row key={d.id} icon={CalendarOff} color="red" title={dayRange(d)} sub={d.note || (d.from <= today ? "Today" : own ? "Shown when a shift is given" : "The studio sees this")}
              right={<button type="button" disabled={locked} onClick={() => remove(d)} aria-label={`Remove ${dayRange(d)}`} className="w-9 h-9 rounded-full flex items-center justify-center text-[#A29DB3] hover:bg-[#FDECEF] hover:text-[#C2304F]"><Trash2 className="w-4 h-4" /></button>} />
          ))}
        </List>
      )}

      <FormDrawer open={open} onClose={() => { if (!busy) setOpen(false); }} icon={CalendarOff} color="red" title="Add days off" sub={own ? "Shown when you or a manager gives a shift" : "The studio sees these before giving you a shift"}
        footer={<>
          <button type="button" onClick={() => setOpen(false)} disabled={busy} className="h-12 px-6 rounded-full bg-[#F1EFF6] hover:bg-[#E9E6F0] text-[#17151F] text-[15px] font-semibold">Cancel</button>
          <button type="button" onClick={add} disabled={busy || !from} className="flex-1 h-12 rounded-full bg-[#7D5CEF] hover:bg-[#6B4AE0] disabled:opacity-50 text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2">
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}Save
          </button>
        </>}>
        <div className={cn(card, "divide-y divide-[#EEEBF4]")}>
          <div className="grid grid-cols-2">
            <Field label="From" required>{id => <input id={id} type="date" min={today} value={from} onChange={e => { setFrom(e.target.value); if (to && e.target.value > to) setTo(""); }} className={inputCls} />}</Field>
            <Field label="To" hint="Leave empty for one day">{id => <input id={id} type="date" min={from || today} value={to} onChange={e => setTo(e.target.value)} className={inputCls} />}</Field>
          </div>
          <Field label="Why (optional)" hint="Only the studio sees this.">{id => <input id={id} value={note} maxLength={120} onChange={e => setNote(e.target.value)} placeholder="e.g. Family wedding" className={inputCls} />}</Field>
        </div>
      </FormDrawer>
    </Section>
  );
}

// ─── How I get paid ─────────────────────────────────────────────────────────
export function PayoutSection({ prefs, onChange }: { prefs: MemberPrefs; onChange: (p: MemberPrefs) => void }) {
  const p = prefs.payout;
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<Payout>({ method: "bkash" });
  const [busy, setBusy] = useState(false);
  const wallet = PAYOUT_METHODS.find(m => m.v === f.method)?.wallet;

  function start() { setF(p ?? { method: "bkash" }); setOpen(true); }
  async function save() {
    setBusy(true);
    const next = await send("/member/payout", "PATCH", { payout: f });
    setBusy(false);
    if (next) { onChange(next); setOpen(false); notify("Saved — the studio will see it when paying you"); }
  }
  const set = (k: keyof Payout, v: string) => setF(x => ({ ...x, [k]: v }));

  return (
    <Section title="How I get paid" action={p ? <button type="button" onClick={start} className={linkBtn}>Change</button> : undefined}>
      {!p ? (
        <Empty icon={Wallet} title="Not set yet" text="Tell the studio where to send your money — bKash, Nagad, bank or cash.">
          <button type="button" onClick={start} className={softBtn}><Plus className="w-4 h-4" />Add payment details</button>
        </Empty>
      ) : (
        <List>
          <Row icon={Wallet} color="green" title={payoutLabel(p.method)}
            sub={[p.method === "bank" ? p.bankName : "", p.number, p.accountName, p.method === "bank" ? p.branch : "", p.note].filter(Boolean).join(" · ") || (p.method === "cash" ? "Paid by hand" : "")} />
        </List>
      )}

      <FormDrawer open={open} onClose={() => { if (!busy) setOpen(false); }} icon={Wallet} color="green" title="How I get paid" sub="Only the studio sees this"
        footer={<>
          <button type="button" onClick={() => setOpen(false)} disabled={busy} className="h-12 px-6 rounded-full bg-[#F1EFF6] hover:bg-[#E9E6F0] text-[#17151F] text-[15px] font-semibold">Cancel</button>
          <button type="button" onClick={save} disabled={busy} className="flex-1 h-12 rounded-full bg-[#7D5CEF] hover:bg-[#6B4AE0] disabled:opacity-50 text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2">
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}Save
          </button>
        </>}>
        <div className={cn(card, "p-4 mb-4")}>
          <p className="text-[13px] font-bold text-[#4A4658] mb-2">Pay me by</p>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Pay me by">
            {PAYOUT_METHODS.map(m => (
              <button key={m.v} type="button" role="radio" aria-checked={f.method === m.v} onClick={() => setF(x => ({ ...x, method: m.v as PayoutMethod }))}
                className={cn("h-10 px-4 rounded-full text-[13.5px] font-semibold inline-flex items-center gap-1.5", f.method === m.v ? "bg-[#17151F] text-white" : "bg-[#F5F3FA] text-[#4A4658] hover:bg-[#EEEBF4]")}>
                {f.method === m.v && <Check className="w-3.5 h-3.5" />}{m.l}
              </button>
            ))}
          </div>
        </div>
        {f.method !== "cash" && (
          <div className={cn(card, "divide-y divide-[#EEEBF4]")}>
            <Field label={wallet ? `${payoutLabel(f.method)} number` : f.method === "bank" ? "Account number" : "Number / ID"} required={wallet || f.method === "bank"}>
              {id => <input id={id} inputMode={wallet ? "tel" : "text"} value={f.number ?? ""} onChange={e => set("number", e.target.value)} placeholder={wallet ? "01XXXXXXXXX" : ""} className={inputCls} />}
            </Field>
            <Field label="Account name" hint={wallet ? "The name on the account, if it isn't yours" : undefined}>{id => <input id={id} value={f.accountName ?? ""} onChange={e => set("accountName", e.target.value)} className={inputCls} />}</Field>
            {f.method === "bank" && (
              <div className="grid grid-cols-2">
                <Field label="Bank">{id => <input id={id} value={f.bankName ?? ""} onChange={e => set("bankName", e.target.value)} placeholder="e.g. DBBL" className={inputCls} />}</Field>
                <Field label="Branch">{id => <input id={id} value={f.branch ?? ""} onChange={e => set("branch", e.target.value)} className={inputCls} />}</Field>
              </div>
            )}
            <Field label="Note (optional)">{id => <input id={id} value={f.note ?? ""} onChange={e => set("note", e.target.value)} placeholder="e.g. Personal number, not agent" className={inputCls} />}</Field>
          </div>
        )}
        <p className="px-1 mt-3 text-xs text-[#6B6680] leading-relaxed">The studio sees this on your profile when it pays you. StuPanel never sends money by itself.</p>
      </FormDrawer>
    </Section>
  );
}
