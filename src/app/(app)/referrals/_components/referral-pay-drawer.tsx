"use client";
/**
 * One referrer's referral pay: totals, their own rate, programs (what each earns and when it can be paid),
 * Pay (split oldest first, like team pay) and earlier payments with Undo.
 * Data: GET /referrers/:id, PATCH /referrers/:id/rate, POST/DELETE /referrers/:id/payouts.
 */
import { useEffect, useState } from "react";
import { CheckCircle2, Clock, HandCoins, Loader2, Undo2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { API_URL as API } from "@/lib/api";
import { saidNo, useOpenSend, windowIsKept, type OpenSend } from "@/lib/open-send";
import { sendJson } from "@/lib/saver";
import { askFor, isRec, nums, useRecord, type Read } from "@/lib/use-section";
import { NotFresh, NotLoaded } from "@/components/ui/section-state";
import { currencyPad, currencySymbol, fmtDate, formatCurrency, localDateStr } from "@/lib/format";
import { Field, FormDrawer, FormGroup, inputCls } from "@/components/ui/form-kit";
import { AccountPicker } from "@/components/account-picker";
import { askConfirm, notify } from "@/components/feedback";
import type { ReferrerKind } from "@/components/ui/referrer-picker";
import { jumpToField } from "@/lib/jump-to-field";

type RateType = "percent" | "fixed";
type Rate = { type: RateType; value: number; from: "program" | "person" | "studio" };
type Program = { id: string; number: string; name: string; date: string | null; status: string; total: number; rate: Rate; earned: number; paid: number; owed: number; waiting: number; ready: boolean; clientDue?: number };
type Payout = { id: string; date: string; amount: number; account: string | null; method: string; note: string | null; parts: { bookingId: string; bookingNumber: string; eventName: string | null; amount: number }[] };
type Detail = {
  id: string; kind: ReferrerKind; name: string; phone?: string | null; rateType: RateType | null; rateValue: number | null;
  studioRate: { type: RateType; value: number }; pay: boolean;
  earned: number; paid: number; owed: number; waiting: number; programs: Program[]; payouts: Payout[];
};

const METHODS = [{ v: "cash", l: "Cash" }, { v: "mobile_banking", l: "Mobile wallet" }, { v: "bank_transfer", l: "Bank" }, { v: "other", l: "Other" }];
const METHOD_LABEL: Record<string, string> = Object.fromEntries(METHODS.map(m => [m.v, m.l]));
export const rateLabel = (t: RateType, v: number) => (Number(v) === 0 ? "No referral pay" : t === "percent" ? `${v}% of profit` : `${formatCurrency(v)} per program`);
type PayBody = { amount: number; walletId: string; method: string; date: string; note?: string };
const detailOf: Read<Detail> = v => (nums(v, ["earned", "paid", "owed", "waiting"]) && typeof v.id === "string" && typeof v.pay === "boolean" && isRec(v.studioRate) && Array.isArray(v.programs) && Array.isArray(v.payouts) ? v as unknown as Detail : null);

export function ReferralPayDrawer({ referrerId, onClose, onChanged }: { referrerId: string; onClose: () => void; onChanged: () => void }) {
  const url = `${API}/referrers/${referrerId}`;
  const rec = useRecord(url, detailOf), d = rec.data?.id === referrerId ? rec.data : null;
  /** One thing at a time: paying, the rate, or taking a payment back. */
  const [busy, setBusy] = useState("");
  /** A payment that was sent and has no sure answer yet. Until it has, nothing else is done here. */
  const sent = useOpenSend<PayBody>(`refpay:${referrerId}`), open = busy === "pay" ? null : sent.open;
  /** What is shown is from before, or something is on its way: no action is taken on it. */
  const blocked = !!busy || rec.busy || rec.failed || !!open;
  // Own rate and amount: what was typed stays typed when the numbers are read again; else they follow the newest ones.
  const [draft, setDraft] = useState<{ own: boolean; type: RateType; value: string } | null>(null);
  const rate = draft ?? { own: !!d?.rateType, type: d?.rateType ?? d?.studioRate.type ?? "percent", value: String(d?.rateValue ?? d?.studioRate.value ?? "") };
  const [typed, setTyped] = useState<string | null>(null);
  const amount = typed ?? (d && d.owed > 0 ? String(d.owed) : "");
  const [method, setMethod] = useState("cash");
  const [walletId, setWalletId] = useState("");
  const [date, setDate] = useState(() => localDateStr());
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const { load, put } = rec;

  // It went through after all: the payment stands in "Paid before".
  const found = !!open && !!d?.payouts.some(p => p.id === open.id), { clear } = sent;
  useEffect(() => {
    if (!found || !open) return;
    clear(open.id); notify(`The payment of ${formatCurrency(open.body.amount)} was saved`); onChanged();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [found]);

  /** The newest state, to see what became of something without an answer. null = that did not come either. */
  async function look(): Promise<Detail | null> {
    const { data } = await askFor(url, detailOf, new AbortController());
    if (data) put(data); else void load();
    onChanged();
    return data;
  }
  async function act(what: string, work: () => Promise<void>) {
    if (busy) return;
    setBusy(what); setError("");
    try { await work(); } finally { setBusy(""); }
  }

  async function saveRate(own: boolean) {
    if (!d || blocked) return;
    const v = parseFloat(rate.value);
    if (own && (!(v >= 0) || (rate.type === "percent" && v > 100))) { notify(rate.type === "percent" ? "Write a percent from 0 to 100." : "Write the amount."); return; }
    const want = own ? { rateType: rate.type, rateValue: Math.round(v * 100) / 100 } : { rateType: null, rateValue: null };
    const done = () => { setDraft(null); notify(own ? `${d.name}: ${rateLabel(rate.type, v)}` : `${d.name} uses the studio's referral pay`); };
    await act("rate", async () => {
      const r = await sendJson("PATCH", `/referrers/${d.id}/rate`, want);
      if (r.status >= 200 && r.status < 300) { done(); await load(); onChanged(); return; }
      if (saidNo(r.status)) { notify(r.message || "Couldn't save. Please try again.", { error: true }); await load(); return; }
      const now = await look();
      if (now && now.rateType === want.rateType && now.rateValue === want.rateValue) done();
      else notify(now ? "The rate was not saved. Please try again." : "No answer came, so it is not known if the rate was saved.", { error: true });
    });
  }

  /** Sends a payment, or the same one once more: with its id it is never paid twice. */
  const deliver = (x: OpenSend<PayBody>) => act("pay", async () => {
    sent.start(x.body, x.id);
    const r = await sendJson("POST", `/referrers/${referrerId}/payouts`, { ...x.body, requestId: x.id });
    if (r.status >= 200 && r.status < 300 && r.data?.batchId === x.id) {
      clear(x.id); setTyped(null); setNote("");
      notify(`Paid ${formatCurrency(x.body.amount)}${d ? ` to ${d.name}` : ""}`);
    } else if (saidNo(r.status)) { clear(x.id); setError(r.message || "This payment was not saved."); }
    else windowIsKept();
    await load(); onChanged();
  });
  async function pay(e: React.FormEvent) {
    e.preventDefault();
    if (!d || blocked) return;
    const amt = parseFloat(amount) || 0;
    if (!(amt > 0)) { setError("Write how much you are paying."); jumpToField("ref-amount"); return; }
    if (amt > d.owed + 0.009) { setError(`Only ${formatCurrency(d.owed)} can be paid now.`); jumpToField("ref-amount"); return; }
    if (!walletId) { setError("Pick the account the money was paid from."); return; }
    await deliver(sent.start({ amount: amt, walletId, method, date, note: note.trim() || undefined }));
  }
  /** Given up, only when it surely can't arrive any more and is not among the payments. */
  async function giveUp(x: OpenSend<PayBody>) {
    if (Date.now() - x.at < 120_000) { notify("It may still be on its way. Wait two minutes, or press Ask again.", { error: true }); return; }
    await act("look", async () => {
      const now = await look();
      if (!now) { notify("Could not look at the payments. Please try again.", { error: true }); return; }
      if (now.payouts.some(p => p.id === x.id)) return; // it is there: said by itself
      clear(x.id); notify("This payment was not made. You can pay again.");
    });
  }

  async function undo(p: Payout) {
    if (!d || blocked) return;
    if (!(await askConfirm({ title: "Undo this payment?", message: `${formatCurrency(p.amount)} paid on ${fmtDate(p.date)} is removed from ${d.name}'s referral pay and from Accounts.`, confirmLabel: "Undo payment", cancelLabel: "Keep it", danger: true }))) return;
    await act(`undo:${p.id}`, async () => {
      const r = await sendJson("DELETE", `/referrers/${d.id}/payouts/${p.id}`, {});
      if (r.status >= 200 && r.status < 300) { notify("Payment removed"); await load(); onChanged(); return; }
      const now = await look();
      if (now && !now.payouts.some(x => x.id === p.id)) notify("Payment removed");
      else notify(!now ? "No answer came, so it is not known if the payment was removed." : saidNo(r.status) && r.message ? r.message : "The payment was not removed. Please try again.", { error: true });
    });
  }

  const amt = parseFloat(amount) || 0;
  return (
    <FormDrawer open onClose={onClose} icon={HandCoins} color="green" title={d ? `Referral pay · ${d.name}` : "Referral pay"}
      sub={!d ? (rec.failed ? "Couldn't load" : "Loading…") : !d.pay ? "Referral pay is off" : d.owed > 0 ? `Can pay now: ${formatCurrency(d.owed)}` : "Nothing to pay right now"}
      footer={<>
        <button type="button" onClick={onClose} className="flex-1 h-12 rounded-full bg-[#EEEBF4] text-[15px] font-semibold text-[#17151F] hover:bg-[#E4E0EC]">Close</button>
        {d && d.pay && d.owed > 0 && !open && (
          <button type="submit" form="ref-pay-form" disabled={blocked}
            className="flex-[1.4] h-12 rounded-full bg-[#1F8A5B] hover:bg-[#19744C] disabled:opacity-60 text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2">
            {busy === "pay" || rec.busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}Save payment
          </button>
        )}
      </>}>
      {!d ? (
        rec.failed && !rec.busy ? <NotLoaded what="This person's referral pay did not load." onRetry={rec.retry} className="py-16" /> : <div role="status" aria-label="Loading" className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-[#7D5CEF]" /></div>
      ) : (
        <form id="ref-pay-form" onSubmit={pay} noValidate>
          {rec.failed && <NotFresh className="mb-4" what="Could not read the newest amounts. What you see is from before, so paying, the rate and Undo wait until they are here." onRetry={() => void load()} busy={rec.busy} action="Try again" />}
          {open && (
            <div role="alert" className="mb-4 rounded-[18px] bg-[#FFF6E5] text-[#5C3D00] px-4 py-3.5">
              <p className="text-[14px] leading-5"><b>{formatCurrency(open.body.amount)} was sent on {fmtDate(open.body.date)}, but no answer came.</b> It is not known yet if it was saved. Ask again before you pay anything else: it is never paid twice.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => void deliver(open)} disabled={!!busy} className="h-10 px-4 rounded-full bg-[#17151F] text-white text-[13.5px] font-semibold disabled:opacity-60">Ask again</button>
                <button type="button" onClick={() => void giveUp(open)} disabled={!!busy} className="h-10 px-4 rounded-full bg-white text-[#5C3D00] text-[13.5px] font-semibold disabled:opacity-60">Don&apos;t send it</button>
              </div>
            </div>
          )}
          {!d.pay && <p className="mb-4 rounded-[14px] bg-[#F5F3FA] px-4 py-3 text-[13.5px] text-[#4A4658]">Referral pay is off in Settings → Referrals, so nothing can be paid here now.</p>}
          <div className="grid grid-cols-2 gap-2.5 mb-5">
            {[
              { k: "Earned", v: d.earned, tone: "text-[#17151F]" },
              { k: "Paid", v: d.paid, tone: "text-[#17151F]" },
              { k: "Can pay now", v: d.owed, tone: "text-[#1F8A5B]" },
              { k: "Waiting", v: d.waiting, tone: "text-[#9A5B00]", hint: d.waiting <= 0 ? undefined : (() => { const due = d.programs.filter(p => p.waiting > 0).reduce((t, p) => t + (p.clientDue ?? 0), 0); return due > 0 ? `Can be paid once the client pays the ${formatCurrency(due)} still due` : "Can be paid once the client has paid in full"; })() },
            ].map(x => (
              <div key={x.k} className="rounded-[16px] bg-white px-3.5 py-3">
                <p className="text-[12px] font-semibold text-[#6B6680]">{x.k}</p>
                <p className={cn("text-[18px] font-bold tabular-nums", x.tone)}>{formatCurrency(x.v)}</p>
                {x.hint && <p className="text-[11px] text-[#8A859A] leading-tight mt-0.5">{x.hint}</p>}
              </div>
            ))}
          </div>

          {error && <div role="alert" className="mb-4 px-4 py-3 rounded-[14px] bg-[#FDECEF] text-[#8A2340] text-sm font-medium">{error}</div>}

          {d.pay && d.owed > 0 && !open && (
            <FormGroup title="Pay now" note="Goes to the oldest programs first.">
              <Field label="Amount" required name="ref-amount">
                {id => (
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6B6680] text-sm">{currencySymbol().trim()}</span>
                    <input style={{ paddingLeft: currencyPad() }} id={id} type="number" inputMode="numeric" min="0" value={amount}
                      onChange={e => setTyped(e.target.value)} className={cn(inputCls, "h-12 pl-8 text-lg font-bold tabular-nums", amt > d.owed + 0.009 && "ring-2 ring-[#F2B04B]")} />
                  </div>
                )}
              </Field>
              <Field label="Paid by">{() => (
                <div className="flex flex-wrap gap-1.5">
                  {METHODS.map(o => <button key={o.v} type="button" onClick={() => setMethod(o.v)} aria-pressed={method === o.v}
                    className={cn("h-9 px-3 rounded-full text-[12px] font-semibold", method === o.v ? "bg-[#17151F] text-white" : "bg-[#F5F3FA] text-[#4A4658]")}>{o.l}</button>)}
                </div>
              )}</Field>
              <div className="px-4 py-3"><AccountPicker key={d.payouts.length} label="Paid from" value={walletId} method={method} payOut={amt} onChange={setWalletId} /></div>
              <Field label="Date">{id => <input id={id} type="date" value={date} max={localDateStr()} onChange={e => setDate(e.target.value)} className={inputCls} />}</Field>
              <Field label="Note">{id => <input id={id} value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. transaction ID" className={inputCls} />}</Field>
            </FormGroup>
          )}

          <FormGroup title="Referral pay for this person" note={rate.own ? "Used on this person's programs unless a program has its own." : `Uses the studio's: ${rateLabel(d.studioRate.type, d.studioRate.value)}. Change it in Settings → Referrals.`}>
            <div className="px-4 py-3 flex flex-wrap items-center gap-2">
              <button type="button" disabled={blocked} onClick={() => { if (d.rateType) void saveRate(false); else setDraft(null); }}
                className={cn("disabled:opacity-60 h-9 px-3.5 rounded-full text-[12.5px] font-semibold", !rate.own ? "bg-[#17151F] text-white" : "bg-[#F5F3FA] text-[#4A4658]")} aria-pressed={!rate.own}>Studio&apos;s</button>
              <button type="button" disabled={blocked} onClick={() => setDraft({ ...rate, own: true })} aria-pressed={rate.own}
                className={cn("disabled:opacity-60 h-9 px-3.5 rounded-full text-[12.5px] font-semibold", rate.own ? "bg-[#17151F] text-white" : "bg-[#F5F3FA] text-[#4A4658]")}>Own rate</button>
            </div>
            {rate.own && (
              <div className="px-4 pb-3 flex flex-wrap items-center gap-2">
                <select aria-label="Kind of referral pay" value={rate.type} onChange={e => setDraft({ ...rate, type: e.target.value as RateType })} className={cn(inputCls, "w-auto")}>
                  <option value="percent">% of profit</option>
                  <option value="fixed">Fixed amount</option>
                </select>
                <input aria-label={rate.type === "percent" ? "Percent of profit" : "Amount per program"} type="number" min="0" max={rate.type === "percent" ? 100 : undefined}
                  value={rate.value} onChange={e => setDraft({ ...rate, value: e.target.value })} className={cn(inputCls, "w-28 tabular-nums")} />
                <button type="button" onClick={() => void saveRate(true)} disabled={blocked}
                  className="h-10 px-4 rounded-full bg-[#7D5CEF] text-white text-[13px] font-semibold disabled:opacity-60 inline-flex items-center gap-1.5">
                  {busy === "rate" && <Loader2 className="w-3.5 h-3.5 animate-spin" />}Save rate
                </button>
              </div>
            )}
          </FormGroup>

          <FormGroup title={`Programs (${d.programs.length})`}>
            {d.programs.length === 0 ? <p className="px-4 py-3 text-sm text-[#6B6680]">No programs yet.</p> : d.programs.map(p => {
              const off = p.status === "cancelled" || p.status === "refunded";
              return (
                <div key={p.id} className="px-4 py-2.5 flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <p className={cn("text-sm font-semibold truncate", off ? "text-[#9A95AC] line-through" : "text-[#17151F]")}>{p.name}</p>
                    <p className="text-xs text-[#6B6680] truncate">{p.number}{p.date ? ` · ${fmtDate(p.date)}` : ""} · {rateLabel(p.rate.type, p.rate.value)}{p.rate.from === "program" ? " (this program)" : ""}</p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-sm font-bold tabular-nums text-[#17151F]">{formatCurrency(p.earned)}</p>
                    <p className={cn("text-[11.5px] font-semibold", p.owed > 0 ? "text-[#1F8A5B]" : p.waiting > 0 ? "text-[#9A5B00]" : "text-[#8A859A]")}>
                      {off ? "Cancelled" : p.owed > 0 ? `${formatCurrency(p.owed)} to pay` : p.waiting > 0 ? <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" />{(p.clientDue ?? 0) > 0 ? `Waiting · client owes ${formatCurrency(p.clientDue!)}` : "Waiting"}</span> : p.earned > 0 ? "Paid" : "—"}
                    </p>
                  </div>
                </div>
              );
            })}
          </FormGroup>

          {d.payouts.length > 0 && (
            <FormGroup title="Paid before">
              {d.payouts.map(p => (
                <div key={p.id} className="px-4 py-2.5 flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-[#17151F] tabular-nums">{formatCurrency(p.amount)}</p>
                    <p className="text-xs text-[#6B6680] truncate">{fmtDate(p.date)} · {METHOD_LABEL[p.method] ?? p.method}{p.account ? ` · ${p.account}` : ""} · {p.parts.map(x => x.bookingNumber).join(", ")}{p.note ? ` · ${p.note}` : ""}</p>
                  </div>
                  <button type="button" onClick={() => void undo(p)} disabled={blocked} className="disabled:opacity-50 h-9 px-3 rounded-full bg-[#F5F3FA] text-[12px] font-semibold text-[#4A4658] hover:bg-[#EEEBF4] inline-flex items-center gap-1">
                    {busy === `undo:${p.id}` ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Undo2 className="w-3.5 h-3.5" />}Undo
                  </button>
                </div>
              ))}
            </FormGroup>
          )}
        </form>
      )}
    </FormDrawer>
  );
}
