"use client";

/**
 * Pay for a plan: three steps (Choose plan ✓ → Pay → Send the details), with the order on the right.
 * Opened from Plan & billing: /billing/checkout?plan=<slug>&cycle=monthly|yearly.
 * The payment is checked by StuPanel by hand (TrxID); the plan turns on when it is accepted.
 */
import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowDownRight, CalendarPlus, ArrowUpRight, Check, CheckCircle2, Clock, Copy, Loader2, ShieldCheck, Tag } from "lucide-react";
import { NotLoaded, Waiting } from "@/components/ui/section-state";
import { API_URL } from "@/lib/api";
import { billingChanged, refreshBilling, useFreshBilling, useOpenedAt } from "@/lib/billing-status";
import { sendJson } from "@/lib/saver";
import { isRec, nums, useAnswer, useSection, type Read, type Rec } from "@/lib/use-section";
import { daysText, forgetCouponCode, savedCouponCode } from "@/lib/coupon-link";
import { cn } from "@/lib/utils";
import {
  METHOD_COLOR, METHOD_LABEL, fmtDate, money, planLines, readRequest, regularOf, yearlySavePercent,
  type Account, type Interval, type Method, type PayRequest, type Plan, type Quote,
} from "@/lib/billing";

export default function CheckoutPage() {
  return <Suspense fallback={<div className="flex justify-center py-24"><Loader2 className="w-6 h-6 animate-spin text-[#7D5CEF]" /></div>}><Checkout /></Suspense>;
}

type Plans = { plans: Plan[]; accounts: Account[]; instructions: string | null };
const readPlans: Read<Plans> = v => (isRec(v) && Array.isArray(v.plans) && v.plans.every(p => nums(p, ["priceMonthly", "priceYearly"]) && typeof p.id === "string" && typeof p.slug === "string")
  && Array.isArray(v.accounts) && v.accounts.every(x => isRec(x) && typeof x.method === "string" && typeof x.number === "string") ? v as unknown as Plans : null);
const readQuote = (v: Rec | null): Quote | null => (v && typeof v.kind === "string" && Array.isArray(v.overLimits) && nums(v.pay, ["amount", "fullPrice", "discount", "credit"]) && typeof v.pay.currency === "string" ? v as unknown as Quote : null);
/** Which coupon to count with: one that is found by itself (a link, or one that can be used again), a typed one, or none. */
type Code = { by: "auto" | "typed"; code: string } | { by: "none" };

function Checkout() {
  const q = useSearchParams();
  const router = useRouter();
  const since = useOpenedAt(), billing = useFreshBilling(since), status = billing.fresh;
  const ofPlans = useSection(`${API_URL}/billing/plans`, readPlans), plans = ofPlans.data?.plans, accounts = ofPlans.data?.accounts ?? [], instructions = ofPlans.data?.instructions ?? null;
  const [interval, setIv] = useState<Interval>(q.get("cycle") === "yearly" ? "yearly" : "monthly");
  const [chosen, setMethod] = useState<Method | null>(null), method = chosen ?? accounts[0]?.method ?? null;
  const [sender, setSender] = useState("");
  const [trx, setTrx] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [sent, setSent] = useState<PayRequest | null>(null);
  const [couponOpen, setCouponOpen] = useState(false);
  const [couponText, setCouponText] = useState(() => (q.get("coupon") || savedCouponCode()).toUpperCase());
  const [code, setCode] = useState<Code>(() => ({ by: "auto", code: (q.get("coupon") || savedCouponCode()).toUpperCase() }));
  /** The price was another one when the money may have been sent: said until this payment is sent. */
  const [was, setWas] = useState<{ for: string; amount: number } | null>(null);

  // Only the plan that was chosen: one that is not offered any more is never swapped for another.
  const slug = q.get("plan"), plan = plans?.find(p => p.slug === slug) ?? null;
  const pending = !sent && status?.pendingRequest ? status.pendingRequest : null;

  // What paying means now, in one answer: the plan, its length, the coupon and the unused time together. Asked again when one of them changes.
  const about = plan ? `${plan.id}:${interval}` : "", key = plan && status && !pending && !sent ? `${about}:${code.by}:${code.by === "none" ? "" : code.code}` : "";
  const ask = useAnswer<Quote>(key, async () => {
    const r = await sendJson("POST", "/billing/quote", { planId: plan!.id, interval, ...(code.by === "none" ? {} : code.code ? { couponCode: code.code } : { saved: true }) });
    return { data: r.status >= 200 && r.status < 300 ? readQuote(r.data) : null, why: r.status >= 400 && r.status < 500 && r.status !== 429 ? r.message : undefined };
  });
  const quote = ask.data, pay = quote?.pay ?? null, couponNow = pay?.coupon ?? null, useCoupon = !!couponNow?.used;
  const ready = !!pay && !pay.blocked && !!status, amount = pay?.amount ?? 0, moved = was && was.for === about && pay && was.amount !== pay.amount ? was.amount : null;
  // A coupon for the whole price: no money to send, so no number or TrxID is asked for.
  const free = ready && amount === 0;
  const account = accounts.find(a => a.method === method) ?? null;
  const senderOk = /^01\d{9}$/.test(sender.replace(/\D/g, ""));
  const trxOk = /^[A-Z0-9]{8,12}$/.test(trx);

  function setCycle(iv: Interval) {
    if (busy) return;
    setIv(iv); setError("");
    if (plan) router.replace(`/billing/checkout?plan=${plan.slug}&cycle=${iv}`, { scroll: false });
  }
  function copy(text: string) {
    navigator.clipboard?.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => {});
  }
  const applyCoupon = () => { const c = couponText.trim(); if (!c || busy) return; if (code.by === "typed" && code.code === c) ask.retry(); else setCode({ by: "typed", code: c }); };
  const noCoupon = () => { setCode({ by: "none" }); setCouponText(""); setCouponOpen(false); forgetCouponCode(); };

  function done(r: PayRequest) {
    forgetCouponCode(); setSent(r); void billingChanged();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !plan || !ready || !pay || (!free && (!method || !senderOk || !trxOk))) return;
    setBusy(true); setError("");
    const r = await sendJson("POST", "/billing/requests", {
      planId: plan.id, interval, method: method ?? "bkash", expectedAmount: pay.amount, ...(moved !== null ? { shownAmount: moved } : {}),
      ...(free ? {} : { senderNumber: sender.replace(/\D/g, ""), trxId: trx }), ...(useCoupon ? { couponCode: couponNow!.code } : {}),
    });
    const made = r.status >= 200 && r.status < 300 ? readRequest(r.data) : null;
    if (made) done(made);
    else if (r.data?.code === "PRICE_CHANGED") { setWas(w => (w?.for === about ? w : { for: about, amount: pay.amount })); ask.retry(); }
    else {
      // Refused, or no answer: what the server has is what counts, not what this page thinks it sent.
      const now = await billingChanged(), here = now?.pendingRequest ?? null;
      if (here && (free ? here.amount === 0 && here.planId === plan.id : here.trxId === trx)) done(here);
      else if (r.status >= 400 && r.status < 500) setError(r.message || "Could not send. Please try again.");
      else setError(now ? "It did not reach us. Nothing you typed is lost: send it again." : "No answer came, so it is not known if it reached us. Send it again: the same payment is never counted twice.");
    }
    setBusy(false);
  }

  const back = <Link href="/billing#plans" className="mt-4 h-11 px-5 rounded-full bg-[#17151F] text-white text-sm font-bold inline-flex items-center">See the plans</Link>;
  // What was typed stays in this page through every retry below.
  if (!sent && (!status || !plans)) return (
    <div className="max-w-[640px] mx-auto rounded-[24px] bg-white border border-[#E3DFEC]">
      {(!status && billing.failed) || ofPlans.state === "error"
        ? <NotLoaded what="Your plan and the prices could not be read, so nothing can be paid yet. Please don't send money before they are here." onRetry={() => { if (!status) void refreshBilling(); if (ofPlans.state === "error") ofPlans.retry(); }} className="py-16" />
        : <Waiting s={{ state: "loading", retry: () => {} }} tall />}
    </div>
  );
  if (!plan) return (
    <div className="max-w-[560px] mx-auto py-16 text-center">
      <p className="text-[18px] font-bold text-[#17151F]">{slug ? "This plan can't be chosen any more" : "Choose a plan first"}</p>
      <p className="mt-1 text-[14px] text-[#6B6680]">{slug ? "It is not offered now, or the link is an old one. Choose one of the plans we have." : "Then you come back here to pay for it."}</p>
      {back}
    </div>
  );

  const waiting = pending;
  const step = sent ? 3 : 2, regular = regularOf(plan, interval), full = pay?.fullPrice ?? (interval === "yearly" ? plan.priceYearly : plan.priceMonthly);

  return (
    <div className="max-w-[1080px] mx-auto">
      <Link href="/billing" className="inline-flex items-center gap-1.5 h-10 -ml-2 px-2 rounded-full text-sm font-semibold text-[#4A4658] hover:bg-white">
        <ArrowLeft className="w-4 h-4" />Plan &amp; billing
      </Link>
      <h1 className="mt-2 text-[28px] sm:text-[32px] font-extrabold tracking-[-0.02em] text-[#17151F] leading-tight">
        {sent ? "Payment sent for checking" : quote?.kind === "upgrade" ? `Upgrade to ${plan.name}` : quote?.kind === "downgrade" ? `Switch to ${plan.name}` : quote?.kind === "renew" ? `Renew ${plan.name}` : `Switch on ${plan.name}`}
      </h1>
      <p className="mt-1 text-[15px] text-[#4A4658]">
        {sent ? "We check it by hand, usually within a few hours, and email you when your plan is on." : free ? "Your coupon covers the price. Your plan turns on as soon as we check it." : "Send the money, then tell us the transaction ID. Your plan turns on as soon as we check it."}
      </p>

      {/* Steps */}
      <ol className="mt-5 flex items-center gap-1.5 sm:gap-2" aria-label="Steps">
        {["Choose plan", "Pay", sent ? "Being checked" : "Checked"].map((t, i) => {
          const n = i + 1, done = n < step, on = n === step;
          return (
            <li key={t} className="flex items-center gap-2 flex-shrink-0">
              {i > 0 && <span className="w-3 sm:w-6 h-px bg-[#D9D4E5]" aria-hidden="true" />}
              <span className={cn("h-9 pl-1.5 pr-3 sm:pr-3.5 rounded-full inline-flex items-center gap-1.5 sm:gap-2 text-[13px] sm:text-[13.5px] font-semibold",
                done ? "bg-[#E6F4EC] text-[#1F6B47]" : on ? "bg-[#17151F] text-white" : "bg-white text-[#8A8599] border border-[#E3DFEC]")} aria-current={on ? "step" : undefined}>
                <span className={cn("w-6 h-6 rounded-full inline-flex items-center justify-center text-xs", done ? "bg-[#1F8A5B] text-white" : on ? "bg-white text-[#17151F]" : "bg-[#F5F3FA]")}>
                  {done ? <Check className="w-3.5 h-3.5" strokeWidth={3} /> : n}
                </span>{t}
              </span>
            </li>
          );
        })}
      </ol>

      <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_360px] items-start">
        {/* Left */}
        <div className={cn("space-y-5 lg:order-1", sent ? "order-1" : "order-2")}>
          {sent ? (
            <section className="rounded-[24px] bg-white border border-[#E3DFEC] p-6 sm:p-8">
              <div className="w-14 h-14 rounded-2xl bg-[#E6F4EC] text-[#1F8A5B] flex items-center justify-center"><CheckCircle2 className="w-7 h-7" /></div>
              {sent.state === "approved" && <p className="mt-4 text-[14px] font-semibold text-[#1F6B47]">This payment was checked and accepted already.</p>}
              <p className="mt-4 text-[18px] font-bold text-[#17151F]">{sent.amount > 0 ? <>{money(sent.amount, sent.currency)} by {METHOD_LABEL[sent.method]}</> : "Nothing to pay"}</p>
              <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-[14px]">
                <dt className="text-[#6B6680]">Plan</dt><dd className="text-[#17151F] font-medium">{sent.planName} · {sent.interval === "yearly" ? "1 year" : "1 month"}</dd>
                {sent.amount > 0 && <>
                  <dt className="text-[#6B6680]">From</dt><dd className="text-[#17151F] font-medium">{sent.senderNumber}</dd>
                  <dt className="text-[#6B6680]">TrxID</dt><dd className="text-[#17151F] font-mono font-semibold">{sent.trxId}</dd>
                </>}
              </dl>
              <p className="mt-5 rounded-2xl bg-[#F7F5FB] px-4 py-3 text-[14px] text-[#4A4658] flex gap-2.5"><Clock className="w-5 h-5 text-[#7D5CEF] flex-shrink-0" />{status?.access.mode === "read_only" ? "Your studio opens again as soon as we check it. All your work is safe." : "You can keep working."} Plan &amp; billing shows &quot;Being checked&quot; until then.</p>
              <Link href="/billing" className="mt-6 h-12 px-6 rounded-full bg-[#17151F] text-white text-[15px] font-bold inline-flex items-center justify-center">Back to Plan &amp; billing</Link>
            </section>
          ) : waiting ? (
            <section className="rounded-[24px] bg-[#F6F2FF] border border-[#CFC2F8] p-6 text-[#5B3FD0]">
              <p className="font-bold text-[17px]">A payment is already being checked</p>
              <p className="mt-1 text-[14px]">{waiting.planName} · {money(waiting.amount, waiting.currency)} · TrxID <span className="font-mono font-semibold">{waiting.trxId}</span>. Wait for it to be checked before sending another one.</p>
              <Link href="/billing" className="mt-4 h-11 px-5 rounded-full bg-[#5B3FD0] text-white text-sm font-bold inline-flex items-center">Back to Plan &amp; billing</Link>
            </section>
          ) : !ready ? (
            <section className="rounded-[24px] bg-white border border-[#E3DFEC] p-6 text-[14px] text-[#4A4658]">
              {ask.state === "error" ? <NotLoaded what={ask.why || "The price could not be confirmed. Please don't send money yet."} onRetry={ask.retry} className="py-6" />
                : pay?.blocked ? <p role="alert">{pay.blocked}</p>
                : <><Waiting s={{ state: "loading", retry: () => {} }} /><p className="text-center">Confirming the price. How to pay shows here then.</p></>}
            </section>
          ) : free ? (
            <form onSubmit={submit} className="rounded-[24px] bg-white border border-[#E3DFEC] p-5 sm:p-6">
              <p className="text-[17px] font-bold text-[#17151F]">Nothing to pay</p>
              <p className="mt-1 text-[14px] text-[#4A4658]">Your coupon covers the whole price. Send it to us and we switch on {plan.name} after a quick check.</p>
              {error && <p role="alert" className="mt-3 rounded-xl bg-[#FDECEF] px-3.5 py-2.5 text-sm text-[#C2304F]">{error}</p>}
              <button type="submit" disabled={busy} className="mt-5 h-[52px] w-full rounded-full bg-[#7D5CEF] hover:bg-[#6B4BDD] text-white text-[16px] font-bold inline-flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed">
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}Ask for {plan.name}
              </button>
            </form>
          ) : accounts.length === 0 ? (
            <p className="rounded-[24px] bg-white border border-[#E3DFEC] p-6 text-[14px] text-[#4A4658]">Payment numbers are not set up yet. Please write to StuPanel from Support to pay.</p>
          ) : (
            <>
              {moved !== null && (
                <section role="alert" className="rounded-[24px] bg-[#FFF6E5] border border-[#F2DDAE] p-5 text-[14px] leading-6 text-[#5C3D00]">
                  <p className="font-bold text-[16px]">The price changed from {money(moved, pay!.currency)} to {money(amount, pay!.currency)}</p>
                  <p className="mt-1">{quote!.credit > 0 ? "The unused time on your plan gets a little less as the days pass. " : ""}Nothing was sent for checking yet. If you already sent {money(moved, pay!.currency)}, don&apos;t send money again: send the details below and we see that you were shown {money(moved, pay!.currency)}. If you haven&apos;t paid yet, send {money(amount, pay!.currency)}.</p>
                </section>
              )}
              {/* 1. Send the money */}
              <section className="rounded-[24px] bg-white border border-[#E3DFEC] p-5 sm:p-6">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-[17px] font-bold text-[#17151F]">1. Send the money</p>
                    <p className="text-[13.5px] text-[#6B6680]">Choose your app</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[12.5px] text-[#6B6680]">Amount to send</p>
                    <p className="text-[28px] font-extrabold tracking-[-0.02em] tabular-nums text-[#17151F] leading-none mt-1">{money(amount, pay!.currency)}</p>
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Pay with">
                  {accounts.map(a => (
                    <button key={a.method} type="button" role="radio" aria-checked={method === a.method} disabled={busy} onClick={() => setMethod(a.method)}
                      className={cn("h-12 rounded-2xl border-2 text-[15px] font-bold transition-colors", method === a.method ? "text-white" : "bg-white text-[#4A4658] border-[#E3DFEC] hover:border-[#CFC8DC]")}
                      style={method === a.method ? { background: METHOD_COLOR[a.method], borderColor: METHOD_COLOR[a.method] } : undefined}>
                      {METHOD_LABEL[a.method]}
                    </button>
                  ))}
                </div>
                {account && (
                  <div className="mt-5 grid gap-5 sm:grid-cols-[1fr_1fr]">
                    <div className="rounded-2xl p-4 text-white flex flex-col justify-between min-h-[132px]" style={{ background: METHOD_COLOR[account.method] }}>
                      <p className="text-[13px] opacity-90">{METHOD_LABEL[account.method]} number</p>
                      <p className="text-[26px] font-extrabold tracking-[0.04em] tabular-nums">{account.number}</p>
                      <button type="button" onClick={() => copy(account.number)} className="self-start h-9 px-3.5 rounded-full bg-white/20 hover:bg-white/30 text-[13px] font-bold inline-flex items-center gap-1.5">
                        {copied ? <><Check className="w-4 h-4" strokeWidth={3} />Copied</> : <><Copy className="w-4 h-4" />Copy number</>}
                      </button>
                    </div>
                    <ol className="space-y-3 text-[14px] text-[#4A4658]">
                      <li className="flex gap-3"><span className="w-6 h-6 rounded-full bg-[#F5F3FA] text-[12px] font-bold text-[#17151F] inline-flex items-center justify-center flex-shrink-0">a</span><span>Open {METHOD_LABEL[account.method]} and choose <b className="text-[#17151F]">Send Money</b>.</span></li>
                      <li className="flex gap-3"><span className="w-6 h-6 rounded-full bg-[#F5F3FA] text-[12px] font-bold text-[#17151F] inline-flex items-center justify-center flex-shrink-0">b</span><span>Send exactly <b className="text-[#17151F]">{money(amount, pay!.currency)}</b> to this number.</span></li>
                      <li className="flex gap-3"><span className="w-6 h-6 rounded-full bg-[#F5F3FA] text-[12px] font-bold text-[#17151F] inline-flex items-center justify-center flex-shrink-0">c</span><span>Keep the <b className="text-[#17151F]">TrxID</b> from the SMS (it looks like 9AB12CD34E).</span></li>
                    </ol>
                  </div>
                )}
                {instructions && <p className="mt-4 text-[13px] text-[#6B6680] whitespace-pre-line">{instructions}</p>}
              </section>

              {/* 2. Tell us */}
              <form onSubmit={submit} className="rounded-[24px] bg-white border border-[#E3DFEC] p-5 sm:p-6">
                <p className="text-[17px] font-bold text-[#17151F]">2. Tell us about the payment</p>
                <p className="text-[13.5px] text-[#6B6680]">We match these with our {account ? METHOD_LABEL[account.method] : ""} account. Nothing else is needed.</p>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-[13px] font-semibold text-[#4A4658]">The number you sent from</span>
                    <input value={sender} disabled={busy} onChange={e => setSender(e.target.value)} required inputMode="tel" autoComplete="tel" placeholder="01XXXXXXXXX"
                      aria-invalid={!!sender && !senderOk} className="mt-1.5 h-12 w-full rounded-xl border border-[#E3DFEC] px-3.5 text-[15px] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#7D5CEF]/30 focus:border-[#7D5CEF]" />
                    {sender && !senderOk && <span className="block text-xs text-[#C2304F] mt-1">An 11-digit number starting with 01.</span>}
                  </label>
                  <label className="block">
                    <span className="text-[13px] font-semibold text-[#4A4658]">Transaction ID (TrxID)</span>
                    <input value={trx} disabled={busy} onChange={e => setTrx(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} required maxLength={12} placeholder="9AB12CD34E" autoComplete="off"
                      aria-invalid={!!trx && !trxOk} className="mt-1.5 h-12 w-full rounded-xl border border-[#E3DFEC] px-3.5 text-[15px] font-mono uppercase tracking-wide focus:outline-none focus:ring-2 focus:ring-[#7D5CEF]/30 focus:border-[#7D5CEF]" />
                    {trx && !trxOk && <span className="block text-xs text-[#C2304F] mt-1">8–12 letters and numbers, as in the SMS.</span>}
                  </label>
                </div>
                {error && <p role="alert" className="mt-3 rounded-xl bg-[#FDECEF] px-3.5 py-2.5 text-sm text-[#C2304F]">{error}</p>}
                <button type="submit" disabled={busy || !method || !senderOk || !trxOk}
                  className="mt-5 h-[52px] w-full rounded-full bg-[#7D5CEF] hover:bg-[#6B4BDD] text-white text-[16px] font-bold inline-flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed">
                  {busy && <Loader2 className="w-4 h-4 animate-spin" />}Send for checking · {money(amount, pay!.currency)}
                </button>
              </form>
            </>
          )}
        </div>

        {/* Right: the order */}
        <aside className={cn("lg:order-2 lg:sticky lg:top-24 rounded-[24px] bg-white border border-[#E3DFEC] p-5 sm:p-6", sent ? "order-2" : "order-1")}>
          <p className="text-[13px] text-[#6B6680]">Your plan</p>
          <div className="flex items-center justify-between gap-2">
            <p className="text-[20px] font-extrabold text-[#17151F]">{plan.name}</p>
            <span className="rounded-full bg-[#EEE8FD] px-2.5 py-0.5 text-xs font-bold text-[#5B3FD0]">{interval === "yearly" ? "Yearly" : "Monthly"}</span>
          </div>
          <p className="mt-1 flex items-baseline gap-1.5">
            <span className="text-[28px] font-extrabold tracking-[-0.02em] tabular-nums text-[#17151F]">{money(pay ? pay.fullPrice - pay.discount : full, pay?.currency ?? plan.currency)}</span>
            <span className="text-sm text-[#6B6680]">/ {interval === "yearly" ? "year" : "month"}</span>
          </p>
          {!sent && (
            <div className="mt-3 grid grid-cols-2 rounded-full bg-[#F5F3FA] p-1" role="radiogroup" aria-label="How long">
              {(["monthly", "yearly"] as Interval[]).map(iv => (
                <button key={iv} type="button" role="radio" aria-checked={interval === iv} onClick={() => setCycle(iv)}
                  className={cn("h-9 rounded-full text-[13.5px] font-semibold", interval === iv ? "bg-[#17151F] text-white" : "text-[#4A4658]")}>
                  {iv === "monthly" ? "Monthly" : `Yearly${yearlySavePercent(plan) ? ` · save ${yearlySavePercent(plan)}%` : ""}`}
                </button>
              ))}
            </div>
          )}
          <ul className="mt-4 space-y-2 text-[13.5px] text-[#4A4658] hidden sm:block">
            {planLines(plan, 5).map(l => <li key={l} className="flex gap-2"><Check className="w-4 h-4 text-[#7D5CEF] flex-shrink-0 mt-0.5" strokeWidth={3} />{l}</li>)}
          </ul>
          <div className="mt-4 pt-4 border-t border-[#EEEBF4] space-y-2 text-[14px]">
            {!sent && !waiting && (couponNow ? (
              <p className="rounded-xl bg-[#E9F5EF] px-3 py-2 text-[13px] text-[#1F6B47] flex items-center gap-2 flex-wrap">
                <Tag className="w-4 h-4" /><b>{couponNow.label}</b>
                {!useCoupon && <span className="text-[#4A4658]">: your first-month offer saves more, so it is used</span>}
                <button type="button" disabled={busy} onClick={noCoupon} className="ml-auto underline text-xs text-[#4A4658]">Remove</button>
              </p>
            ) : ask.state === "loading" && code.by !== "none" ? (
              <p role="status" className="text-[13px] text-[#6B6680] flex items-center gap-2 flex-wrap"><Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden />{code.code ? `Checking ${code.code}…` : "Looking for your coupon…"}
                {code.code && <button type="button" onClick={noCoupon} className="ml-auto underline text-xs text-[#4A4658]">Go on without it</button>}</p>
            ) : !couponOpen && !pay?.couponError ? (
              <button type="button" onClick={() => setCouponOpen(true)} className="text-[13.5px] font-semibold text-[#5B3FD0] inline-flex items-center gap-1.5"><Tag className="w-4 h-4" />Have a coupon?</button>
            ) : (
              <div>
                <div className="flex gap-2">
                  <input value={couponText} onChange={e => setCouponText(e.target.value.toUpperCase())} maxLength={50} placeholder="Coupon code" aria-label="Coupon code" disabled={busy}
                    onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); applyCoupon(); } }}
                    className="h-10 flex-1 min-w-0 rounded-xl border border-[#E3DFEC] px-3 text-sm uppercase tracking-wide" />
                  <button type="button" disabled={busy || !couponText.trim()} onClick={applyCoupon} className="h-10 px-4 rounded-xl bg-[#17151F] text-white text-sm font-semibold disabled:opacity-50">Apply</button>
                </div>
                {pay?.couponError && <p role="alert" className="text-xs text-[#C2304F] mt-1.5">{pay.couponError} The price below is without it.</p>}
              </div>
            ))}
            <p className="flex justify-between text-[#4A4658]"><span>Price</span><span className="tabular-nums">{regular && regular > full && <span className="line-through text-[#8A8599] mr-1.5"><span className="sr-only">Regular price </span>{money(regular, plan.currency)}</span>}{money(full, plan.currency)}</span></p>
            {pay && pay.discount > 0 && <p className="flex justify-between text-[#1F8A5B]"><span>{useCoupon ? "Coupon" : `${pay.offerPercent ?? 0}% first-month offer`}</span><span className="tabular-nums">− {money(pay.discount, pay.currency)}</span></p>}
            {pay && pay.credit > 0 && <p className="flex justify-between gap-3 text-[#1F8A5B]"><span>Unused {quote?.currentPlanName ?? "plan"} time ({quote?.creditDays} day{quote?.creditDays === 1 ? "" : "s"})</span><span className="tabular-nums whitespace-nowrap">− {money(pay.credit, pay.currency)}</span></p>}
            {useCoupon && couponNow!.bonusDays > 0 && <p className="flex justify-between text-[#1F8A5B]"><span>Free time on your plan</span><span>+ {daysText(couponNow!.bonusDays)}</span></p>}
            {useCoupon && couponNow!.bonusCredits > 0 && <p className="flex justify-between text-[#1F8A5B]"><span>Free Face Search credits</span><span className="tabular-nums">+ {couponNow!.bonusCredits.toLocaleString("en")}</span></p>}
            <p className="flex justify-between text-[16px] font-extrabold text-[#17151F] pt-1"><span>To pay now</span><span className="tabular-nums">{ready ? money(amount, pay!.currency) : sent ? money(sent.amount, sent.currency) : "…"}</span></p>
            {!sent && !waiting && <ChangeNote quote={quote} error={ask.state === "error" ? ask.why || "The price could not be confirmed." : ""} plan={plan} interval={interval} bonusDays={useCoupon ? couponNow!.bonusDays : 0} onYearly={() => setCycle("yearly")} />}
          </div>
          <p className="mt-4 text-[12.5px] text-[#6B6680] flex items-center gap-1.5"><ShieldCheck className="w-4 h-4 text-[#1F8A5B]" />Checked by StuPanel · your data stays safe</p>
        </aside>
      </div>
    </div>
  );
}

/** Under the total: what happens to the plan now when this payment is checked. */
function ChangeNote({ quote: q, error, plan, interval, bonusDays, onYearly }: {
  quote: Quote | null; error: string; plan: Plan; interval: Interval; bonusDays: number; onYearly: () => void;
}) {
  const span = interval === "yearly" ? "a full year" : "a full month";
  if (error) return <p role="alert" className="rounded-xl bg-[#FDECEF] px-3 py-2.5 text-[13px] text-[#C2304F]">{error}</p>;
  if (!q) return <p className="text-xs text-[#6B6680] inline-flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" />Working out the price…</p>;
  if (q.pay.blocked) return (
    <div role="alert" className="rounded-xl bg-[#FFF6E5] px-3 py-2.5 text-[13px] text-[#8A5300]">
      {q.pay.blocked}{interval === "monthly" && <button type="button" onClick={onYearly} className="ml-1 font-bold underline">Choose yearly</button>}
    </div>
  );
  if (q.kind === "upgrade") return (
    <div className="space-y-2">
      <p className="rounded-xl bg-[#F1FAF5] px-3 py-2.5 text-[13px] text-[#1F6B47] flex gap-2">
        <ArrowUpRight className="w-4 h-4 flex-shrink-0 mt-0.5" />
        <span>{plan.name} starts as soon as the payment is checked, for {span}.{q.credit > 0 ? ` What is left of your ${q.currentPlanName ?? "plan"} comes off the price.` : ""}</span>
      </p>
      <FreeDays q={q} plan={plan} bonusDays={bonusDays} />
    </div>
  );
  if (q.kind === "downgrade") return (
    <div className="rounded-xl bg-[#F7F5FB] px-3 py-2.5 text-[13px] text-[#4A4658] space-y-1.5">
      <p className="flex gap-2"><ArrowDownRight className="w-4 h-4 flex-shrink-0 mt-0.5 text-[#7D5CEF]" />
        <span>Your {q.currentPlanName ?? "plan"} keeps running {q.afterLaunch ? "for the time you paid for" : <>until <b className="text-[#17151F]">{fmtDate(q.currentEndsAt)}</b></>}. {plan.name} starts then, for {span}. Nothing is given back for the time left.</span></p>
      {q.overLimits.length > 0 ? (
        <>
          <OverList q={q} name={plan.name} />
          <p>Nothing is deleted. What is over is kept, hidden, until you move to a bigger plan. Team members over the limit are switched off; you choose who stays on in Team. We remind you 7 days and 1 day before.</p>
        </>
      ) : <p>Everything you have fits {plan.name}.</p>}
    </div>
  );
  if (q.kind === "renew" && q.currentEndsAt) return <p className="text-xs text-[#6B6680]">{q.afterLaunch ? "Added after the time you already paid for." : `Added after your paid time, which ends ${fmtDate(q.currentEndsAt)}.`}</p>;
  return (
    <div className="space-y-2">
    <FreeDays q={q} plan={plan} bonusDays={bonusDays} />
    <div className={cn(q.overLimits.length > 0 && "rounded-xl bg-[#F7F5FB] px-3 py-2.5 text-[13px] text-[#4A4658] space-y-1.5")}>
      <p className={cn(!q.overLimits.length && "text-xs text-[#6B6680]")}>{plan.name} starts as soon as the payment is checked.</p>
      {q.overLimits.length > 0 && <>
        <OverList q={q} name={plan.name} />
        <p>Nothing is deleted. What is over is kept, hidden, until you move to a bigger plan. Team members over the limit are switched off; you choose who stays on in Team.</p>
      </>}
    </div>
    </div>
  );
}

/** Free trial days left are never lost: they come before the paid time (Faisal 23-DEC-2026). */
function FreeDays({ q, plan, bonusDays }: { q: Quote; plan: Plan; bonusDays: number }) {
  if (q.afterLaunch) return (
    <p className="rounded-xl bg-[#F1FAF5] px-3 py-2.5 text-[13px] text-[#1F6B47] flex gap-2">
      <CalendarPlus className="w-4 h-4 flex-shrink-0 mt-0.5" />
      <span><b>Your paid time does not start yet.</b> {plan.name} is on as soon as we check the payment. On StuPanel&apos;s launch day you get 30 free days, and your paid time starts after them.</span>
    </p>
  );
  if (!q.freeDays || !q.endsAt) return null;
  return (
    <p className="rounded-xl bg-[#F1FAF5] px-3 py-2.5 text-[13px] text-[#1F6B47] flex gap-2">
      <CalendarPlus className="w-4 h-4 flex-shrink-0 mt-0.5" />
      <span><b>Your {q.freeDays} free day{q.freeDays === 1 ? "" : "s"} left {q.freeDays === 1 ? "is" : "are"} added.</b> {plan.name} runs until {fmtDate(new Date(new Date(q.endsAt).getTime() + bonusDays * 864e5).toISOString())}.</span>
    </p>
  );
}

/** What the studio has now that this plan does not allow. */
function OverList({ q, name }: { q: Quote; name: string }) {
  return (
    <>
      <p className="font-semibold text-[#17151F] pt-1">Over the {name} limits now</p>
      <ul className="space-y-0.5">
        {q.overLimits.map(o => <li key={o.key} className="flex justify-between gap-3"><span>{o.label}</span><span className="tabular-nums font-semibold text-[#A15C07]">{o.used.toLocaleString("en-US")} / {o.max.toLocaleString("en-US")}</span></li>)}
      </ul>
    </>
  );
}
