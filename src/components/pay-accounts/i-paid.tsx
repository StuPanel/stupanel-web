"use client";
/**
 * "I've paid — tell the studio" (Faisal 10-DEC-2026, design board 5): the client says how much they sent,
 * to which account, and the transaction ID. The studio gets a notice to check it; nothing counts as money until
 * the studio records it. Afterwards the client can also send the same message on WhatsApp.
 */
import { useState } from "react";
import { Check, Loader2, MessageCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { API_URL as API } from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import { portalHeaders, waLink } from "@/lib/portal-session";
import { showNumber, type PayAccount } from "@/lib/pay-accounts";

export type PaidTarget = {
  source: "quote" | "portal" | "invoice";
  token: string;
  /** Portal only: which program. */
  bookingId?: string;
  /** Most the client can say they paid. */
  due: number;
  /** Filled in to start with (the advance, or what is due). */
  suggest?: number;
  currency: string;
  studioName: string;
  studioPhone?: string | null;
};

type Sent = { summary: { what: string; amount: number; currency: string; sentTo: string; trxId: string }; whatsapp: { phone: string | null; text: string } };

const label = (a: PayAccount) => `${a.title}${a.how && a.provider !== "bank" ? ` ${a.how}` : ""} · ${a.provider === "bank" ? a.number : showNumber(a.number)}`;
/** "the advance for Wedding (QT-1028)" → "Advance · Wedding (QT-1028)"; "for X" → "X". */
const forText = (w: string) => w.startsWith("the advance for ") ? `Advance · ${w.slice(16)}` : w.replace(/^for /, "").replace(/^invoice /, "Invoice ");
const field = "w-full h-12 rounded-[14px] border border-[#DCE6E3] bg-white px-3.5 text-[16px] text-[#0F2E2A] focus:outline-none focus:ring-2 focus:ring-[#0B7F60]/30 focus:border-[#0B7F60]";

export function IPaid({ accounts, target, className }: { accounts: PayAccount[]; target: PaidTarget; className?: string }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(() => String(Math.min(target.suggest ?? target.due, target.due) || ""));
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [trx, setTrx] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<Sent | null>(null);

  if (!accounts.length || target.due <= 0) return null;

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const n = Number(amount);
    if (!(n > 0)) return setError("Type the amount you sent.");
    if (n > target.due + 0.009) return setError(`That is more than what is due (${formatCurrency(target.due, target.currency)}).`);
    if (trx.replace(/\s+/g, "").length < 4) return setError("Type the transaction ID from your SMS or app.");
    setBusy(true);
    const headers = target.source === "portal" ? portalHeaders(target.token, { "Content-Type": "application/json" }) : { "Content-Type": "application/json" };
    const r = await fetch(`${API}/public/pay-claims/${target.source}/${encodeURIComponent(target.token)}`, {
      method: "POST", headers, body: JSON.stringify({ amount: n, accountId, trxId: trx, ...(target.bookingId ? { bookingId: target.bookingId } : {}) }),
    }).catch(() => null);
    setBusy(false);
    if (!r) return setError("No connection. Check your internet and try again.");
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return setError(r.status === 429 ? "Too many tries. Please wait a minute." : (Array.isArray(j?.message) ? j.message[0] : j?.message) || "Could not send. Try again.");
    setSent(j as Sent);
  }

  if (sent) {
    const wa = waLink(sent.whatsapp.phone ?? target.studioPhone, sent.whatsapp.text);
    const rows: [string, string][] = [["For", forText(sent.summary.what)], ["Amount", formatCurrency(sent.summary.amount, sent.summary.currency)], ["Sent to", sent.summary.sentTo], ["Trx ID", sent.summary.trxId]];
    return (
      <div className={cn("rounded-[22px] border border-[#CFE9DE] bg-[#F3FAF7] p-4", className)} role="status">
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 rounded-full bg-[#0B7F60] flex items-center justify-center flex-shrink-0"><Check className="w-5 h-5 text-white" strokeWidth={3} /></span>
          <div className="min-w-0">
            <p className="text-[16px] font-bold text-[#0F2E2A]">Sent to {target.studioName}</p>
            <p className="text-[13px] leading-[19px] text-[#4A6762] mt-0.5">They will check it and confirm. You will get a receipt by email once it is confirmed.</p>
          </div>
        </div>
        <dl className="mt-3.5 rounded-[14px] bg-white border border-[#E3EFEA] px-3.5 py-2.5 grid grid-cols-[72px_minmax(0,1fr)] gap-y-1.5 text-[13.5px]">
          {rows.map(([k, v]) => (<div key={k} className="contents"><dt className="font-semibold text-[#6B8580]">{k}</dt><dd className="font-semibold text-[#0F2E2A] tabular-nums break-words">{v}</dd></div>))}
        </dl>
        {wa && (
          <div className="mt-3.5">
            <p className="text-[13px] font-bold text-[#1F3F3A] mb-1.5">Want to tell them on WhatsApp too?</p>
            <pre className="whitespace-pre-wrap font-sans text-[13px] leading-[19px] text-[#1F3F3A] rounded-[14px] bg-white border border-[#E3EFEA] px-3.5 py-2.5">{sent.whatsapp.text}</pre>
            <a href={wa} target="_blank" rel="noopener noreferrer" className="mt-2.5 h-12 rounded-full bg-[#25D366] hover:bg-[#1FBE5B] text-[#0B2E1C] text-[15px] font-bold flex items-center justify-center gap-2">
              <MessageCircle className="w-4 h-4" />Send on WhatsApp
            </a>
            <p className="text-[12px] text-[#6B8580] text-center mt-1.5">Opens WhatsApp with this message written. You press Send.</p>
          </div>
        )}
      </div>
    );
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={cn("w-full h-12 rounded-full bg-[#0F2E2A] hover:bg-[#1F3F3A] text-white text-[15px] font-bold flex items-center justify-center gap-2", className)}>
        <Check className="w-4 h-4" />I&apos;ve paid — tell {target.studioName}
      </button>
    );
  }

  return (
    <form onSubmit={send} className={cn("rounded-[22px] border border-[#E8EFED] bg-white p-4 space-y-3.5", className)} aria-label="Tell the studio you paid" noValidate>
      <div>
        <p className="text-[16px] font-bold text-[#0F2E2A]">Tell {target.studioName} you paid</p>
        <p className="text-[13px] text-[#4A6762] mt-0.5">They check it in their account, then confirm.</p>
      </div>
      <label className="block">
        <span className="block text-[13px] font-semibold text-[#1F3F3A] mb-1">How much did you send?</span>
        <input className={cn(field, "tabular-nums")} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))} aria-describedby="ipaid-due" />
        <span id="ipaid-due" className="block text-[12px] text-[#6B8580] mt-1">Due now: {formatCurrency(target.due, target.currency)}</span>
      </label>
      <label className="block">
        <span className="block text-[13px] font-semibold text-[#1F3F3A] mb-1">Sent to</span>
        <select className={field} value={accountId} onChange={(e) => setAccountId(e.target.value)}>
          {accounts.map((a) => <option key={a.id} value={a.id}>{label(a)}</option>)}
        </select>
      </label>
      <label className="block">
        <span className="block text-[13px] font-semibold text-[#1F3F3A] mb-1">Transaction ID</span>
        <input className={cn(field, "uppercase tracking-wide placeholder:normal-case placeholder:tracking-normal")} value={trx} onChange={(e) => setTrx(e.target.value.slice(0, 40))} placeholder="From your SMS or app" autoCapitalize="characters" autoComplete="off" spellCheck={false} />
      </label>
      {error && <p role="alert" className="text-[13px] font-semibold text-[#B42318] bg-[#FEF3F2] rounded-[12px] px-3 py-2">{error}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={() => { setOpen(false); setError(null); }} className="h-12 px-5 rounded-full bg-[#EEF4F2] text-[15px] font-bold text-[#1F3F3A]">Cancel</button>
        <button type="submit" disabled={busy} className="flex-1 h-12 rounded-full bg-[#0B7F60] hover:bg-[#0A7259] disabled:opacity-60 text-white text-[15px] font-bold inline-flex items-center justify-center gap-2">
          {busy && <Loader2 className="w-4 h-4 animate-spin" />}Send to {target.studioName.length > 18 ? "the studio" : target.studioName}
        </button>
      </div>
    </form>
  );
}
