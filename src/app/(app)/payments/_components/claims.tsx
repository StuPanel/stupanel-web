"use client";
/**
 * "Payments to check" (Faisal 10-DEC-2026, design board 5): a client pressed "I've paid" on the quote, portal or
 * invoice. The studio checks its account, then "Got it — record" (the normal payment, so program, invoice, receipt
 * and Accounts follow) or "Not received" (the client is asked to check, by email). Nothing counts until recorded.
 */
import { useEffect, useState } from "react";
import { BellRing, Check, Loader2, Wallet, X } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { listOf, nums, useSection } from "@/lib/use-section";
import { NotLoaded } from "@/components/ui/section-state";
import { formatCurrency, fmtDate, localDateStr } from "@/lib/format";
import { askMail, notify } from "@/components/feedback";
import { AccountPicker } from "@/components/account-picker";
import { Field, FormDrawer, inputCls } from "@/components/ui/form-kit";

type Claim = {
  id: string; status: string;
  /** The same transaction ID is already on this payment (recorded by hand): recording would count it twice. */
  trxUsedOn?: string | null;
  /** Not booked yet, but this client already has this program on one of the quote's days. */
  sameClientProgram?: { id: string; number: string } | null; source: "quote" | "portal" | "invoice"; amount: number; currency: string; trxId: string; sentTo: string; createdAt: string;
  client: { firstName: string; lastName?: string | null; phone?: string | null } | null;
  booking: { id: string; bookingNumber: string; eventName?: string | null; eventDate?: string | null; grandTotal: number; paidAmount: number } | null;
  quote: { id: string; quoteNumber: string; eventType?: string | null; advanceRequired: number; grandTotal: number; convertedBookingId?: string | null } | null;
  invoice: { id: string; invoiceNumber: string; balanceDue: number } | null;
  wallet: { id: string; name: string; type: string } | null;
};

const NONE: Claim[] = [];
/** The API sends the amount as a number or as its text. */
const readClaims = listOf<Claim>(x => nums({ n: Number((x as Claim | null)?.amount ?? NaN) }, ["n"]) && typeof (x as Claim).id === "string");

const who = (c: Claim) => [c.client?.firstName, c.client?.lastName].filter(Boolean).join(" ") || "A client";
const ago = (d: string) => {
  const m = Math.round((Date.now() - new Date(d).getTime()) / 60000);
  return m < 1 ? "Just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : fmtDate(d);
};
function dueOf(c: Claim) {
  if (c.invoice) return Number(c.invoice.balanceDue);
  if (c.booking) return Number(c.booking.grandTotal) - Number(c.booking.paidAmount);
  return Number(c.quote?.grandTotal ?? 0);
}
function forLine(c: Claim) {
  if (c.invoice) return `Invoice ${c.invoice.invoiceNumber}`;
  if (c.quote && !c.booking) return `Advance · ${c.quote.quoteNumber}`;
  return c.quote ? `Payment · ${c.quote.quoteNumber}` : "Payment";
}

export function ClaimsToCheck({ refreshKey, focus, onRecorded }: { refreshKey: number; focus?: string | null; onRecorded: () => void }) {
  const [recording, setRecording] = useState<Claim | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [tick, setTick] = useState(0);
  const load = () => setTick(t => t + 1);
  const claims = useSection(`${API}/pay-claims`, readClaims, tick + refreshKey), list = claims.data ?? NONE;
  useEffect(() => {
    if (!focus || !list.some(c => c.id === focus)) return;
    document.getElementById(`claim-${focus}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [focus, list]);

  async function notReceived(c: Claim) {
    // Any button that emails a client asks first (Faisal 12-DEC-2026): mark and email, or mark only.
    const pick = await askMail({
      title: "Not received?",
      message: `Marks ${formatCurrency(c.amount, c.currency)} (ID ${c.trxId}) as not received. ${who(c)} can get an email asking them to check the number and transaction ID, then send it again.`,
      both: "Mark and email", only: "Mark only",
    });
    if (!pick) return;
    setBusy(c.id);
    const r = await apiFetch(`${API}/pay-claims/${c.id}/not-received${pick === "quiet" ? "?notify=0" : ""}`, { method: "POST" }).catch(() => null);
    setBusy(null);
    if (!r?.ok) { const j = await r?.json().catch(() => ({})); notify(j?.message || "Could not save. Try again.", { error: true }); return; }
    notify(pick === "quiet" ? "Marked not received." : `Marked not received. ${who(c)} was asked to check.`);
    load();
  }

  async function already(c: Claim) {
    setBusy(c.id);
    const r = await apiFetch(`${API}/pay-claims/${c.id}/already-recorded`, { method: "POST" }).catch(() => null);
    setBusy(null);
    if (!r?.ok) { const j = await r?.json().catch(() => ({})); notify(j?.message || "Could not save. Try again.", { error: true }); return; }
    notify(`Closed. It is the same money as ${c.trxUsedOn} — nothing was counted again.`);
    load();
  }

  // A manager without Accounts may not see these (403): nothing is missing for them.
  if (claims.state === "error" && claims.status !== 403) return <div className="mb-6 bg-white rounded-[20px]"><NotLoaded what="Payments clients say they made did not load." onRetry={claims.retry} className="py-6" /></div>;
  if (!list.length) return null;
  return (
    <section aria-label="Payments to check" className="mb-6">
      <div className="flex items-center gap-2 mb-2.5">
        <BellRing className="w-4 h-4 text-[#B4570B]" />
        <h2 className="text-[15px] font-bold text-[#17151F]">Payments to check</h2>
        <span className="text-[12px] font-bold px-2 py-0.5 rounded-full bg-[#FFF1E0] text-[#9A4A08]">{list.length}</span>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        {list.map(c => {
          const due = dueOf(c);
          return (
            <article key={c.id} id={`claim-${c.id}`} className={cn("bg-white rounded-[20px] p-4 shadow-[0_1px_2px_rgba(22,18,40,.05),0_8px_24px_rgba(22,18,40,.05)] border", focus === c.id ? "border-[#E8A33D] ring-2 ring-[#E8A33D]/25" : "border-transparent")}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[15px] font-bold text-[#17151F]">{who(c)} says they paid <span className="tabular-nums">{formatCurrency(c.amount, c.currency)}</span></p>
                  <p className="text-[12.5px] text-[#6B6680]">Check your account, then record it · {ago(c.createdAt)}</p>
                </div>
                {c.status === "recording" && <span className="text-[11.5px] font-bold px-2 py-0.5 rounded-full bg-[#EEE8FD] text-[#5B3FD0]">Recording…</span>}
              </div>
              <dl className="mt-3 grid grid-cols-[96px_minmax(0,1fr)] gap-y-1.5 text-[13px]">
                {(c.booking || c.quote) && (<><dt className="font-semibold text-[#6B6680]">Program</dt><dd className="font-semibold text-[#17151F] min-w-0">{c.booking?.eventName || c.quote?.eventType || "—"}<span className="block text-[12px] font-normal text-[#6B6680]">{[c.booking?.bookingNumber ?? (c.quote ? "Not booked yet" : null), c.booking?.eventDate ? fmtDate(c.booking.eventDate) : null].filter(Boolean).join(" · ")}</span></dd></>)}
                <dt className="font-semibold text-[#6B6680]">For</dt>
                <dd className="font-semibold text-[#17151F]">{forLine(c)}<span className="block text-[12px] font-normal text-[#6B6680] tabular-nums">{c.quote && !c.booking && Number(c.quote.advanceRequired) > 0 ? `Asked ${formatCurrency(c.quote.advanceRequired, c.currency)} · ` : ""}Due {formatCurrency(due, c.currency)}</span></dd>
                <dt className="font-semibold text-[#6B6680]">Sent to</dt><dd className="font-semibold text-[#17151F] break-words">{c.sentTo}</dd>
                <dt className="font-semibold text-[#6B6680]">Transaction ID</dt><dd className="font-bold text-[#17151F] tabular-nums tracking-wide break-all">{c.trxId}</dd>
              </dl>
              {c.sameClientProgram && !c.trxUsedOn && <p role="alert" className="mt-2.5 text-[12.5px] font-semibold text-[#9C2340] bg-[#FDECEF] rounded-[10px] px-3 py-2">{who(c)} already has <a href={`/programs?view=${c.sameClientProgram.id}`} className="underline">{c.sameClientProgram.number}</a> on these days. Recording this makes another program — if it is for that one, record it there instead.</p>}
              {c.trxUsedOn && <p role="alert" className="mt-2.5 text-[12.5px] font-semibold text-[#9C2340] bg-[#FDECEF] rounded-[10px] px-3 py-2">This transaction ID is already on payment {c.trxUsedOn}. If it is the same money, tap “Already recorded” — recording it again would count it twice.</p>}
              {c.amount > due + 0.009 && <p className="mt-2.5 text-[12.5px] font-semibold text-[#9A4A08] bg-[#FFF5E8] rounded-[10px] px-3 py-2">This is more than is due now ({formatCurrency(due, c.currency)}) — maybe it was already recorded.</p>}
              <div className="mt-3.5 flex gap-2">
                {c.trxUsedOn ? (
                  <button type="button" disabled={!!busy || c.status !== "pending"} onClick={() => already(c)}
                    className="flex-1 h-11 rounded-full bg-[#1F8A5B] hover:bg-[#18724A] disabled:opacity-50 text-white text-[14px] font-bold inline-flex items-center justify-center gap-1.5">
                    {busy === c.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}Already recorded
                  </button>
                ) : (
                <button type="button" disabled={!!busy || c.status !== "pending"} onClick={() => setRecording(c)}
                  className="flex-1 h-11 rounded-full bg-[#1F8A5B] hover:bg-[#18724A] disabled:opacity-50 text-white text-[14px] font-bold inline-flex items-center justify-center gap-1.5">
                  <Check className="w-4 h-4 flex-shrink-0" /><span className="whitespace-nowrap">Got it<span className="hidden sm:inline"> — record</span> · <span className="tabular-nums">{formatCurrency(c.amount, c.currency)}</span></span>
                </button>)}
                <button type="button" disabled={!!busy || c.status !== "pending"} onClick={() => notReceived(c)}
                  className="h-11 px-4 rounded-full bg-[#F1EFF6] hover:bg-[#E4E0EC] disabled:opacity-50 text-[14px] font-semibold text-[#17151F] inline-flex items-center gap-1.5">
                  {busy === c.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />}Not received
                </button>
              </div>
            </article>
          );
        })}
      </div>
      {recording && <RecordSheet claim={recording} onClose={() => setRecording(null)} onDone={() => { setRecording(null); load(); onRecorded(); }} />}
    </section>
  );
}

function RecordSheet({ claim, onClose, onDone }: { claim: Claim; onClose: () => void; onDone: () => void }) {
  const [walletId, setWalletId] = useState(claim.wallet?.id ?? "");
  const [date, setDate] = useState(localDateStr(new Date()));
  const [amount, setAmount] = useState(String(claim.amount));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const method = claim.wallet?.type === "bank" ? "bank_transfer" : "mobile_banking";
  const toBook = !!claim.quote && !claim.booking && !claim.invoice;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const n = Number(amount);
    if (!(n > 0)) return setError("Type the amount.");
    setBusy(true); setError(null);
    const r = await apiFetch(`${API}/pay-claims/${claim.id}/record`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ walletId: walletId || undefined, paymentDate: date, amount: n }) }).catch(() => null);
    setBusy(false);
    if (!r?.ok) { const j = await r?.json().catch(() => ({})); return setError((Array.isArray(j?.message) ? j.message[0] : j?.message) || "Could not record. Try again."); }
    notify(toBook ? `Recorded. ${claim.quote!.quoteNumber} is now a program with this advance.` : "Payment recorded.");
    onDone();
  }

  return (
    <FormDrawer open onClose={onClose} icon={Wallet} color="green" title={`Record ${formatCurrency(Number(amount) || 0, claim.currency)}`}
      sub={`${who(claim)} · ${forLine(claim)}`}
      footer={<>
        <button type="button" onClick={onClose} className="h-11 px-5 rounded-full bg-[#F1EFF6] hover:bg-[#E4E0EC] text-sm font-semibold text-[#17151F]">Cancel</button>
        <button type="submit" form="claim-form" disabled={busy} className="flex-1 h-11 rounded-full bg-[#1F8A5B] hover:bg-[#18724A] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50">
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}Record payment
        </button>
      </>}>
      <form id="claim-form" onSubmit={save} noValidate className="space-y-4">
        {error && <p role="alert" className="text-[13px] font-semibold text-[#C2304F] bg-[#FDECEF] px-3.5 py-2.5 rounded-[12px]">{error}</p>}
        {toBook && <p className="text-[13px] text-[#4A4658] bg-[#F3FAF7] rounded-[12px] px-3.5 py-2.5">{claim.quote!.quoteNumber} is not booked yet. Recording this makes it a program, with this as the advance.</p>}
        <div className="bg-white rounded-[16px] border border-[#EEEBF4] divide-y divide-[#EEEBF4]">
          <div className="grid grid-cols-2">
            <Field label="Amount" required className="min-w-0">{id => <input id={id} inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value.replace(/[^\d.]/g, ""))} className={cn(inputCls, "tabular-nums")} />}</Field>
            <Field label="Date" required className="pl-0 min-w-0">{id => <input id={id} type="date" value={date} max={localDateStr()} onChange={e => setDate(e.target.value)} className={inputCls} />}</Field>
          </div>
          <div className="px-4 py-3.5"><AccountPicker value={walletId} method={method} onChange={setWalletId} /></div>
          <div className="px-4 py-3 text-[13px] text-[#4A4658]">Transaction ID <b className="text-[#17151F] tracking-wide">{claim.trxId}</b> · sent to {claim.sentTo}</div>
        </div>
      </form>
    </FormDrawer>
  );
}
