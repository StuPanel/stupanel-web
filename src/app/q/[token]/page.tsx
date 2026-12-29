"use client";

import { HowToPay } from "@/components/pay-accounts/how-to-pay";
import type { PayAccount } from "@/lib/pay-accounts";
import { LinkFailed } from "@/components/public/link-failed";
import { askConfirm } from "@/components/feedback";
import { sideLabel } from "@/lib/coverage-side";
import { StudioLinks, type StudioLinkFields } from "@/components/public/studio-links";
import { useState, useEffect, use } from "react";
import {
  AlertTriangle, Check, CheckCircle2, ChevronDown, Clock, Home as HomeIcon, Loader2, MapPin, MessageCircle,
  Package as PackageIcon, Phone, Printer, ShieldCheck, Sparkles, X, XCircle,
} from "lucide-react";
import { waLink } from "@/lib/portal-session";
import { cn } from "@/lib/utils";
import { API_URL as API } from "@/lib/api";
import { currencySymbol, fmtDate } from "@/lib/format";
import { StudioLogo } from "@/components/studio-logo";
import { PublicLoading, PublicMessage, PublicShell } from "@/components/public/public-shell";
import { descLines } from "@/lib/desc-lines";
import { PackageSpec, parseSpec } from "@/components/quotes/package-spec";
import { splitTerms } from "@/components/quotes/terms-editor";
import { advanceWords } from "@/lib/quote-advance";

interface QuoteItem { id: string; name: string; description?: string; qty: number; unitPrice: number; total: number; isPackageBase?: boolean; kind?: string; days?: string[]; }
interface QuoteDay { id: string; eventType: string; date: string; location: string }
interface Quote {
  id: string; quoteNumber: string; status: string; version: number;
  eventType?: string; eventDate?: string; venue?: string; currency: string; eventDays?: QuoteDay[]; coverageSide?: string | null;
  subtotal: number; discountAmount: number; taxAmount: number; grandTotal: number;
  advanceRequired: number; advanceMode?: string | null; advanceNote?: string | null; validUntil?: string; notes?: string; termsAndConditions?: string;
  items: QuoteItem[];
  client: { firstName: string; lastName?: string; phone?: string; email?: string };
  program?: { name: string; category?: string };
  /** Days the package covers at two homes at the same time ("Holud"). */
  twoPlaces?: string[];
  /** Booked already: what is still due on the program. */
  booking?: { number: string; due: number; paid: number; cancelled: boolean };
  company: { name: string; email?: string; phone?: string; address?: string; logoUrl?: string; currency: string; payAccounts?: PayAccount[] } & StudioLinkFields;
  acceptedAt?: string; rejectedAt?: string;
}

const STATUS_CFG: Record<string, { label: string; color: string; bg: string; border: string }> = {
  draft:     { label: "Draft",     color: "text-[#4A4658]", bg: "bg-[#F1EFF6]", border: "border-[#E4E0EC]" },
  sent:      { label: "Awaiting reply",color: "text-[#1F5C99]", bg: "bg-[#E8F0FA]", border: "border-[#C9DCF0]" },
  viewed:    { label: "Awaiting reply",color: "text-[#1F5C99]", bg: "bg-[#E8F0FA]", border: "border-[#C9DCF0]" },
  accepted:  { label: "Accepted",  color: "text-[#17754D]", bg: "bg-[#E7F5EE]", border: "border-[#CDEBDB]" },
  rejected:  { label: "Declined",  color: "text-[#C2304F]", bg: "bg-[#FDECEF]", border: "border-[#F6CFD8]" },
  expired:   { label: "Expired",   color: "text-[#9A5B00]", bg: "bg-[#FFF3E0]", border: "border-[#F6E3B8]" },
  converted: { label: "Confirmed", color: "text-[#126B66]", bg: "bg-[#E3F2F1]", border: "border-[#BFE0DD]" },
};

export default function PublicQuotePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [done, setDone] = useState<"accepted" | "rejected" | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showRejectModal, setShowRejectModal] = useState(false);
  /** Accept / decline did not go through: say so (it failed silently before). */
  const [failed, setFailed] = useState("");
  /** Terms: the first three, the rest on "Show all". */
  const [allTerms, setAllTerms] = useState(false);

  // The studio's own Preview (?viewer=studio): not counted as the client opening it, and no Accept / Reject.
  const [studio] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("viewer") === "studio");
  useEffect(() => {
    fetch(`${API}/public/quotes/${token}${studio ? "?viewer=studio" : ""}`)
      .then(r => { if (!r.ok) { setNotFound(true); return null; } return r.json(); })
      .then(d => { if (d) setQuote(d); })
      .finally(() => setLoading(false));
  }, [token, studio]);

  async function accept() {
    // One tap on a phone is easy to do by mistake: ask once.
    if (!(await askConfirm({ title: "Accept this quotation?", message: `You are saying yes to ${quote?.quoteNumber ?? "this quotation"}. The studio will then confirm your date.`, confirmLabel: "Yes, accept", positive: true }))) return;
    setSubmitting(true); setFailed("");
    const r = await fetch(`${API}/public/quotes/${token}/accept`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ version: quote?.version }) }).catch(() => null);
    setSubmitting(false);
    if (r?.ok) { setDone("accepted"); setQuote(q => q ? { ...q, status: "accepted" } : q); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    const d = r ? await r.json().catch(() => ({})) : {};
    // The studio changed it meanwhile: show the new one, and say so.
    if (r?.status === 409) {
      const fresh = await fetch(`${API}/public/quotes/${token}`).then(x => (x.ok ? x.json() : null)).catch(() => null);
      if (fresh) { setQuote(fresh); window.scrollTo({ top: 0, behavior: "smooth" }); }
    }
    setFailed((Array.isArray(d.message) ? d.message[0] : d.message) || "It didn't go through. Check your internet and try again.");
  }

  async function reject() {
    setSubmitting(true); setFailed("");
    const r = await fetch(`${API}/public/quotes/${token}/reject`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: rejectReason, version: quote?.version }),
    }).catch(() => null);
    setSubmitting(false);
    setShowRejectModal(false);
    if (r?.ok) { setDone("rejected"); setQuote(q => q ? { ...q, status: "rejected" } : q); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    const d = r ? await r.json().catch(() => ({})) : {};
    // Answered on another phone, or changed by the studio meanwhile: show how it is now.
    if (r && r.status < 500) {
      const fresh = await fetch(`${API}/public/quotes/${token}`).then(x => (x.ok ? x.json() : null)).catch(() => null);
      if (fresh) setQuote(fresh);
    }
    setFailed((Array.isArray(d.message) ? d.message[0] : d.message) || "It didn't go through. Check your internet and try again.");
  }

  if (loading) return <PublicLoading />;
  if (notFound || !quote) return <LinkFailed kind="quote" token={token}><PublicMessage icon={AlertTriangle} title="Quotation not found" text="This quotation link isn't working or was removed. Please ask the studio for a new link." /></LinkFailed>;

  const sym = currencySymbol(quote.currency);
  const money = (n: number | string) => `${sym}${Number(n).toLocaleString(quote.currency === "BDT" || quote.currency === "INR" ? "en-IN" : "en-US")}`;
  const sc = STATUS_CFG[quote.status] ?? STATUS_CFG.sent;
  const isExpired = quote.status === "expired";
  const canAct = !studio && ["sent", "viewed"].includes(quote.status) && !done;
  const clientName = `${quote.client.firstName} ${quote.client.lastName ?? ""}`.trim();
  const contact = [quote.company.phone, quote.company.email].filter(Boolean).join(" · ");
  const qDays = quote.eventDays ?? [];
  const now = new Date(), today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const dayNames = new Map(qDays.map((d, i) => [d.id, d.eventType || `Day ${i + 1}`]));
  const adv = advanceWords(quote.advanceMode, quote.advanceNote);
  const hasAdvance = Number(quote.advanceRequired) > 0;
  const afterAccept = !hasAdvance ? "The studio will be in touch to confirm your booking."
    : adv.required ? "The studio will confirm your booking once the advance is paid."
    : "Your date is held. The studio will tell you about the advance.";
  const banner = done === "accepted"
    ? { tone: "green", icon: CheckCircle2, title: "Thank you — you accepted this quote", text: afterAccept }
    : done === "rejected" ? { tone: "ink", icon: XCircle, title: "You declined this quote", text: "Your answer was sent to the studio. Ask them any time for a new quote." }
    : quote.status === "converted" ? { tone: "green", icon: CheckCircle2, title: "Your booking is confirmed", text: "The studio will be in touch with you soon." }
    : quote.status === "accepted" ? { tone: "green", icon: CheckCircle2, title: "You accepted this quote", text: afterAccept }
    : quote.status === "rejected" ? { tone: "ink", icon: XCircle, title: "You declined this quote", text: "Ask the studio if you'd like a new one." }
    : isExpired ? { tone: "amber", icon: AlertTriangle, title: "This quote has expired", text: "Please ask the studio for a fresh quote." }
    // The studio is changing a quote whose link the client already has (a declined quote goes back to draft when edited).
    : quote.status === "draft" && !studio ? { tone: "ink", icon: Clock, title: "The studio is still working on this quotation", text: "You can answer it once the studio sends it." }
    : null;
  const toneCls = { green: "bg-[#E7F5EE] text-[#14613F]", ink: "bg-[#F1EFF6] text-[#33303F]", amber: "bg-[#FFF3E0] text-[#7A4A00]" } as const;

  // ── The approved layout (Faisal 9-DEC-2026): a short heading, the days, the package laid out, the price card
  //    (sticky on a computer), the studio's note and the terms; on a phone a bar with the total and Accept. ──
  const kind = quote.eventType ? quote.eventType.replace(/^(muslim|sanatani|hindu|christian|buddhist)\s+/i, "").toLowerCase() : "";
  const title = kind ? `Your ${kind} quotation` : "Your quotation";
  const isPkg = (it: QuoteItem) => it.kind === "package" || !!it.isPackageBase;
  const pkgs = quote.items.filter(isPkg);
  const others = quote.items.filter(it => !isPkg(it));
  const grand = Number(quote.grandTotal) || 0;
  const pct = grand > 0 ? Math.round((Number(quote.advanceRequired) / grand) * 100) : 0;
  const advNote = adv.note ?? (adv.required && pct > 0 ? `${pct}% of the total.` : undefined);
  const validPast = !!quote.validUntil && String(quote.validUntil).slice(0, 10) < today && !["accepted", "converted"].includes(quote.status);
  const statusText = ["sent", "viewed"].includes(quote.status) ? "Waiting for your reply" : sc.label;
  const phone = quote.company.phone;
  const tel = phone ? `tel:${phone.replace(/[^\d+]/g, "")}` : null;
  const wa = phone ? waLink(phone, `Hi, I have a question about quotation ${quote.quoteNumber}.`) : null;
  const terms = splitTerms(quote.termsAndConditions).filter(t => t.trim());
  const card = "bg-white rounded-[22px] border border-[#E9E5F1] shadow-[0_1px_2px_rgba(22,18,40,.04),0_6px_18px_-10px_rgba(22,18,40,.10)] print:shadow-none";
  const tile = (iso: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
    if (!m) return null;
    const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return { mon: dt.toLocaleString("en", { month: "short" }).toUpperCase(), day: dt.getDate(), wd: dt.toLocaleString("en", { weekday: "short" }).toUpperCase() };
  };
  const twoHome = (name: string) => (quote.twoPlaces ?? []).some(n => n.toLowerCase() === (name ?? "").trim().toLowerCase());

  return (
    <>
      <style>{`@media print { .no-print { display: none !important; } body { background: white !important; } } @page { margin: 1.2cm; }`}</style>

      {showRejectModal && (
        <>
          <div className="sp-backdrop fixed inset-0 z-50" onClick={() => setShowRejectModal(false)} />
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-6 pointer-events-none">
            <div role="dialog" aria-modal="true" aria-label="Decline this quotation" className="sp-modal pointer-events-auto bg-white rounded-t-[26px] sm:rounded-[26px] w-full sm:max-w-sm p-6 pb-8 sm:pb-6 shadow-[0_24px_60px_-18px_rgba(22,18,40,.45)]">
              <h3 className="text-[18px] font-extrabold text-[#17151F]">Decline this quotation?</h3>
              <p className="text-sm text-[#6B6680] mt-1 mb-4">You can tell the studio why (optional).</p>
              <textarea value={rejectReason} onChange={e => setRejectReason(e.target.value)} rows={3} placeholder="Reason (optional)" aria-label="Reason"
                className="w-full px-3.5 py-3 rounded-[14px] bg-[#F5F3FA] text-[15px] text-[#17151F] placeholder:text-[#A29DB3] border border-transparent outline-none focus:bg-white focus:border-[#7D5CEF] resize-none mb-4" />
              <div className="flex gap-2.5">
                <button onClick={() => setShowRejectModal(false)} className="flex-1 h-11 rounded-full bg-[#F1EFF6] hover:bg-[#E4E0EC] text-sm font-semibold text-[#17151F]">Cancel</button>
                <button onClick={reject} disabled={submitting} className="flex-1 h-11 rounded-full bg-[#C2304F] text-white text-sm font-semibold flex items-center justify-center gap-2">
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <XCircle className="w-4 h-4" />}Decline
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      <PublicShell calm studio={quote.company} sub="Quotation" width="max-w-[1120px]" className={canAct ? "pb-28 lg:pb-10" : "pb-10"}
        right={
          <button type="button" onClick={() => window.print()} aria-label="Print or save as PDF"
            className="h-10 px-3.5 rounded-full bg-white hover:bg-[#F7F6FA] border border-[#E9E5F1] text-[13px] font-semibold text-[#17151F] inline-flex items-center gap-1.5">
            <Printer className="w-4 h-4" /><span className="hidden sm:inline">Save as PDF</span>
          </button>
        }>
        {banner && (
          <div className={cn("no-print mb-5 rounded-[18px] px-4 py-3.5 flex items-start gap-3", toneCls[banner.tone as keyof typeof toneCls])} role="status">
            <banner.icon className="w-5 h-5 flex-shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-bold">{banner.title.replace(/quote$/, "quotation")}</p><p className="text-[13px] opacity-85 mt-0.5">{banner.text.replace(/quote\b/, "quotation")}</p>
              {(quote.status === "rejected" || done === "rejected" || (isExpired && !["accepted", "converted"].includes(quote.status))) && phone && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <a href={tel!} className="h-10 px-4 rounded-full bg-white text-[#33303F] text-[13.5px] font-bold inline-flex items-center gap-1.5 shadow-[0_1px_2px_rgba(22,18,40,.08)]"><Phone className="w-4 h-4" />Call {quote.company.name}</a>
                  {waLink(phone, `Hi, about quotation ${quote.quoteNumber} — can we talk about a new one?`) && (
                    <a href={waLink(phone, `Hi, about quotation ${quote.quoteNumber} — can we talk about a new one?`)!} target="_blank" rel="noopener noreferrer" className="h-10 px-4 rounded-full bg-[#1F8A5B] text-white text-[13.5px] font-bold inline-flex items-center gap-1.5"><MessageCircle className="w-4 h-4" />WhatsApp</a>
                  )}
                </div>
              )}
              {quote.status === "accepted" && (
                <>
                  {hasAdvance && <p className="mt-2 text-[14px]">{adv.label}: <b className="tabular-nums">{money(quote.advanceRequired)}</b></p>}
                  {hasAdvance && adv.note && <p className="text-[13px] opacity-85">{adv.note}</p>}
                  {phone && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <a href={tel!} className="h-10 px-4 rounded-full bg-white text-[#14613F] text-[13.5px] font-bold inline-flex items-center gap-1.5 shadow-[0_1px_2px_rgba(22,18,40,.08)]"><Phone className="w-4 h-4" />Call {quote.company.name}</a>
                      {waLink(phone, `Hi, I accepted quotation ${quote.quoteNumber}. How do I pay the advance?`) && (
                        <a href={waLink(phone, `Hi, I accepted quotation ${quote.quoteNumber}. How do I pay the advance?`)!} target="_blank" rel="noopener noreferrer" className="h-10 px-4 rounded-full bg-[#1F8A5B] text-white text-[13.5px] font-bold inline-flex items-center gap-1.5"><MessageCircle className="w-4 h-4" />WhatsApp</a>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
        {/* Accepted with an advance: how to pay it, from the studio's payment accounts as they are now. */}
        {/* Booked: the rest still due on the program, paid the same way. */}
        {quote.status === "converted" && quote.booking && !quote.booking.cancelled && quote.booking.due > 0 && (quote.company.payAccounts?.length ?? 0) > 0 && (
          <HowToPay accounts={quote.company.payAccounts!} title={quote.booking.paid > 0 ? "How to pay the rest" : "How to pay"} className="no-print mb-5"
            paid={studio ? undefined : { source: "quote", token, due: quote.booking.due, suggest: quote.booking.paid > 0 ? quote.booking.due : Number(quote.advanceRequired) || quote.booking.due, currency: quote.currency || quote.company.currency, studioName: quote.company.name, studioPhone: phone }} />
        )}
        {quote.status === "accepted" && hasAdvance && (quote.company.payAccounts?.length ?? 0) > 0 && (
          <HowToPay accounts={quote.company.payAccounts!} title="How to pay the advance" className="no-print mb-5"
            paid={studio ? undefined : { source: "quote", token, due: grand, suggest: Number(quote.advanceRequired), currency: quote.currency || quote.company.currency, studioName: quote.company.name, studioPhone: phone }} />
        )}
        {failed && <p role="alert" className="no-print mb-4 rounded-[14px] bg-[#FDECEF] px-4 py-3 text-[13.5px] font-semibold text-[#9C2340]">{failed}</p>}
        {studio && <p className="no-print mb-4 px-3.5 py-2.5 rounded-[12px] bg-[#EEE8FD] text-[13px] font-semibold text-[#5B3FD0]">Your preview — this is what the client sees. Opening it here doesn&apos;t count as the client seeing it.</p>}

        {/* Heading */}
        <section className="px-1 sm:px-2 pt-1 pb-5 sm:pb-7">
          <div className="flex flex-wrap items-center gap-2 text-[13px] font-semibold text-[#6B6680]">
            <span className="tabular-nums">Quotation · {quote.quoteNumber}</span>
            <span className={cn("inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-[12.5px] font-bold bg-white border", sc.color, sc.border)}>
              {["sent", "viewed"].includes(quote.status) && <i className="w-1.5 h-1.5 rounded-full bg-current" />}{statusText}
            </span>
          </div>
          <h1 className="mt-3 text-[26px] sm:text-[36px] font-extrabold tracking-[-0.03em] leading-[1.1] text-[#17151F] [text-wrap:balance]">{title}</h1>
          <p className="mt-2 text-[15px] sm:text-[16px] text-[#6B6680] leading-relaxed">
            Prepared for <b className="font-bold text-[#17151F]">{clientName}</b>
            {[quote.eventType, sideLabel(quote.coverageSide), quote.program?.name ? `${quote.program.name} package` : null].filter(Boolean).map(t => <span key={t}> · {t}</span>)}
          </p>
        </section>

        <div className="grid gap-3 sm:gap-[18px] lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-x-7 lg:[grid-template-areas:'a_s''b_s'] items-start">
          {/* ── Days, package, extras ── */}
          <div className="flex flex-col gap-3 sm:gap-[18px] min-w-0 lg:[grid-area:a]">
            {(qDays.length > 0 || quote.eventDate) && (
              <section className={cn(card, "p-4 sm:p-6")}>
                <div className="flex items-baseline justify-between gap-3 mb-3 sm:mb-4">
                  <h2 className="text-[17px] sm:text-[18px] font-extrabold tracking-[-0.015em] text-[#17151F]">Your days</h2>
                  {qDays.length > 1 && <span className="text-[13px] font-semibold text-[#6B6680]">{qDays.length} days</span>}
                </div>
                <ol className="grid sm:grid-cols-2 sm:gap-3 divide-y divide-[#EEEBF4] sm:divide-y-0">
                  {(qDays.length ? qDays : [{ id: "one", eventType: quote.eventType ?? "Event", date: String(quote.eventDate ?? "").slice(0, 10), location: quote.venue ?? "" }]).map((d, i) => {
                    const t = d.date ? tile(d.date) : null;
                    return (
                      <li key={d.id} className="flex items-start gap-3.5 py-3 first:pt-0 last:pb-0 sm:p-3.5 sm:first:pt-3.5 sm:last:pb-3.5 sm:rounded-[16px] sm:bg-[#F7F6FA] sm:border sm:border-[#EEEBF4]">
                        <span className="w-[54px] flex-shrink-0 rounded-[12px] bg-white text-center overflow-hidden shadow-[0_1px_2px_rgba(22,18,40,.10)]">
                          <span className="block text-[10.5px] font-extrabold tracking-[.06em] text-white bg-[#5B3FD0] py-[3px]">{t?.mon ?? "DATE"}</span>
                          <span className="block text-[22px] font-extrabold leading-[1.1] pt-1 text-[#17151F] tabular-nums">{t?.day ?? "?"}</span>
                          <span className="block text-[10.5px] font-bold text-[#6B6680] pb-1">{t?.wd ?? "TBC"}</span>
                        </span>
                        <span className="min-w-0 pt-0.5">
                          <span className="block text-[15px] font-extrabold text-[#17151F]">{d.eventType || `Day ${i + 1}`}</span>
                          <span className="mt-0.5 flex items-center gap-1 text-[13px] text-[#6B6680]"><MapPin className="w-3.5 h-3.5 flex-shrink-0" />{d.location || "Venue to be set"}</span>
                          {!t && <span className="block text-[12.5px] text-[#6B6680]">Date to be set</span>}
                          {twoHome(d.eventType) && <span className="mt-1.5 inline-flex items-center gap-1 h-6 px-2 rounded-full bg-[#EEE8FD] text-[11.5px] font-bold text-[#5B3FD0]"><HomeIcon className="w-3 h-3" />Bride&apos;s &amp; groom&apos;s home</span>}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </section>
            )}

            {pkgs.map(it => (
              <section key={it.id} className={cn(card, "p-4 sm:p-6")}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-11 h-11 rounded-[14px] bg-[#7D5CEF] text-white flex items-center justify-center flex-shrink-0"><PackageIcon className="w-5 h-5" /></span>
                    <div className="min-w-0">
                      <h2 className="text-[17px] sm:text-[19px] font-extrabold tracking-[-0.015em] text-[#17151F] leading-tight">{it.name}</h2>
                      {parseSpec(it.description, qDays.map(d => d.eventType)).days.length > 0 && <p className="text-[13px] font-semibold text-[#6B6680]">{parseSpec(it.description, qDays.map(d => d.eventType)).days.join(" + ")}</p>}
                      {it.qty > 1 && <p className="text-[12.5px] text-[#6B6680] tabular-nums">{it.qty} × {money(it.unitPrice)}</p>}
                    </div>
                  </div>
                  <p className="text-[17px] sm:text-[20px] font-extrabold tracking-[-0.01em] text-[#17151F] tabular-nums whitespace-nowrap">{money(it.total)}</p>
                </div>
                {it.description && <PackageSpec text={it.description} dayNames={qDays.map(d => d.eventType)} className="mt-5" />}
              </section>
            ))}

            {others.length > 0 && (
              <section className={cn(card, "p-4 sm:p-6")}>
                <div className="flex items-baseline justify-between gap-3 mb-1">
                  <h2 className="text-[17px] sm:text-[18px] font-extrabold tracking-[-0.015em] text-[#17151F]">{pkgs.length ? (others.every(o => o.kind === "extra") ? "Extras" : "Also included") : "What's included"}</h2>
                  {pkgs.length > 0 && <span className="text-[13px] font-semibold text-[#6B6680]">{others.length} added</span>}
                </div>
                <ul className="divide-y divide-[#EEEBF4]">
                  {others.map(it => (
                    <li key={it.id} className="py-3.5 last:pb-0">
                      <div className="flex items-center gap-3">
                        <span className="w-10 h-10 rounded-[12px] bg-[#EEE8FD] text-[#5B3FD0] flex items-center justify-center flex-shrink-0"><Sparkles className="w-[18px] h-[18px]" /></span>
                        <div className="flex-1 min-w-0">
                          <p className="text-[14.5px] font-bold text-[#17151F]">{it.name}</p>
                          {[descLines(it.description).length <= 1 ? it.description : "", it.days?.length ? it.days.map(id => dayNames.get(id)).filter(Boolean).join(" · ") : "", it.qty > 1 ? `${it.qty} × ${money(it.unitPrice)}` : ""].filter(Boolean).length > 0 && (
                            <p className="text-[12.5px] text-[#6B6680] mt-0.5">{[descLines(it.description).length <= 1 ? it.description : "", it.days?.length ? it.days.map(id => dayNames.get(id)).filter(Boolean).join(" · ") : "", it.qty > 1 ? `${it.qty} × ${money(it.unitPrice)}` : ""].filter(Boolean).join(" · ")}</p>
                          )}
                        </div>
                        <p className="text-[15px] font-extrabold text-[#17151F] tabular-nums whitespace-nowrap">{money(it.total)}</p>
                      </div>
                      {descLines(it.description).length > 1 && <PackageSpec text={it.description} dayNames={qDays.map(d => d.eventType)} dense className="mt-2.5 pl-[52px]" />}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          {/* ── Price card: sticky beside the page on a computer; before the terms on a phone ── */}
          <aside className={cn(card, "overflow-hidden lg:[grid-area:s] lg:sticky lg:top-24")}>
            <div className="p-4 sm:p-[22px]">
              <p className="text-[13px] font-bold text-[#6B6680]">Total</p>
              <p className="mt-1 text-[32px] sm:text-[38px] font-extrabold tracking-[-0.035em] leading-none text-[#17151F] tabular-nums">{money(quote.grandTotal)}</p>
              <div className="mt-4 space-y-2 text-[14px]">
                {quote.items.map(it => (
                  <div key={it.id} className="flex justify-between gap-3 text-[#6B6680]"><span className="min-w-0 truncate">{it.name}</span><b className="font-bold text-[#33303F] tabular-nums">{money(it.total)}</b></div>
                ))}
                {Number(quote.discountAmount) > 0 && <div className="flex justify-between gap-3 text-[#17754D]"><span>Discount</span><b className="font-bold tabular-nums">− {money(quote.discountAmount)}</b></div>}
                {Number(quote.taxAmount) > 0 && <div className="flex justify-between gap-3 text-[#6B6680]"><span>Tax</span><b className="font-bold text-[#33303F] tabular-nums">+ {money(quote.taxAmount)}</b></div>}
              </div>
              {hasAdvance && (
                <div className="mt-4 rounded-[16px] bg-[#FFF4E3] px-4 py-3.5 text-[#8A5300]">
                  <div className="flex items-baseline justify-between gap-3 text-[15px] font-extrabold"><span>{adv.label}</span><span className="tabular-nums">{money(quote.advanceRequired)}</span></div>
                  {advNote && <p className="mt-1 text-[12.5px] leading-snug opacity-90">{advNote}</p>}
                </div>
              )}
              {quote.validUntil && (
                <p className={cn("mt-3 flex items-center gap-2 text-[12.5px] font-semibold", validPast ? "text-[#C2304F]" : "text-[#6B6680]")}><ShieldCheck className="w-3.5 h-3.5" />{validPast ? "Expired on" : "Valid until"} {fmtDate(quote.validUntil)}</p>
              )}
            </div>
            {canAct && (
              <div className="no-print hidden lg:flex flex-col gap-2 px-[22px] py-4 border-t border-[#EEEBF4] bg-[#FAF9FC]">
                <button onClick={accept} disabled={submitting} className="h-12 rounded-[16px] bg-[#7D5CEF] text-white text-[16px] font-extrabold inline-flex items-center justify-center gap-2">
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-[18px] h-[18px]" strokeWidth={2.6} />}Accept quotation
                </button>
                <button onClick={() => setShowRejectModal(true)} className="h-11 rounded-[14px] text-[14px] font-bold text-[#6B6680] inline-flex items-center justify-center gap-1.5 hover:bg-white hover:text-[#C2304F]"><X className="w-4 h-4" />Not right? Decline</button>
              </div>
            )}
            {phone && (
              <div className="no-print flex items-center gap-3 px-4 sm:px-[22px] py-4 border-t border-[#EEEBF4]">
                <StudioLogo url={quote.company.logoUrl} name={quote.company.name} size={38} />
                <div className="flex-1 min-w-0">
                  <p className="text-[14px] font-extrabold text-[#17151F]">Questions?</p>
                  <p className="text-[12.5px] text-[#6B6680] tabular-nums truncate">{phone}</p>
                </div>
                <a href={tel!} aria-label={`Call ${quote.company.name}`} className="w-10 h-10 rounded-[12px] bg-[#F7F6FA] border border-[#E9E5F1] text-[#5B3FD0] flex items-center justify-center"><Phone className="w-[17px] h-[17px]" /></a>
                {wa && <a href={wa} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" className="w-10 h-10 rounded-[12px] bg-[#E7F5EE] border border-[#CDEBDB] text-[#17754D] flex items-center justify-center"><MessageCircle className="w-[17px] h-[17px]" /></a>}
              </div>
            )}
          </aside>

          {/* ── The studio's note and the terms ── */}
          <div className="flex flex-col gap-3 sm:gap-[18px] min-w-0 lg:[grid-area:b]">
            {quote.notes && (
              <section className="relative overflow-hidden flex gap-3 p-4 pl-5 sm:pl-[22px] rounded-[18px] bg-white border border-[#E9E5F1]">
                <span aria-hidden className="absolute left-0 inset-y-0 w-1 bg-[#7D5CEF]" />
                <StudioLogo url={quote.company.logoUrl} name={quote.company.name} size={34} />
                <div className="min-w-0">
                  <p className="text-[13px] font-extrabold text-[#17151F]">A note from {quote.company.name}</p>
                  <p className="mt-0.5 text-[14px] leading-relaxed text-[#33303F] whitespace-pre-line">{quote.notes}</p>
                </div>
              </section>
            )}
            {terms.length > 0 && (
              <section className={cn(card, "p-4 sm:p-6")}>
                <div className="flex items-baseline justify-between gap-3 mb-2">
                  <h2 className="text-[17px] sm:text-[18px] font-extrabold tracking-[-0.015em] text-[#17151F]">Terms</h2>
                  <span className="text-[13px] font-semibold text-[#6B6680]">{terms.length} point{terms.length > 1 ? "s" : ""}</span>
                </div>
                <ol>
                  {terms.map((t, i) => (
                    <li key={i} className={cn("flex items-start gap-3 py-2.5 text-[14px] leading-[22px] text-[#33303F] border-t border-dashed border-[#E9E5F1] first:border-0", i >= 3 && !allTerms && "hidden print:flex")}>
                      <span className="mt-px w-6 h-6 rounded-[8px] bg-[#F7F6FA] border border-[#E9E5F1] text-[12px] font-extrabold text-[#6B6680] flex items-center justify-center flex-shrink-0 tabular-nums">{i + 1}</span>
                      <span className="min-w-0">{t}</span>
                    </li>
                  ))}
                </ol>
                {terms.length > 3 && (
                  <button type="button" onClick={() => setAllTerms(v => !v)} className="no-print mt-2 h-9 px-3.5 rounded-full bg-[#F7F6FA] text-[13px] font-bold text-[#5B3FD0] inline-flex items-center gap-1.5">
                    {allTerms ? "Show fewer" : `Show all ${terms.length} terms`}<ChevronDown className={cn("w-3.5 h-3.5 transition-transform", allTerms && "rotate-180")} />
                  </button>
                )}
              </section>
            )}
          </div>
        </div>

        <footer className="mt-6 sm:mt-8 px-1 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 text-[12.5px] text-[#8A8599]">
          <div className="min-w-0">
            <p><span className="font-semibold text-[#4A4658]">{quote.company.name}</span>{[quote.company.address, contact].filter(Boolean).map(t => <span key={t}> · {t}</span>)}</p>
            <StudioLinks studio={quote.company} className="mt-2" />
          </div>
          <p className="tabular-nums flex-shrink-0">{quote.quoteNumber} · version {quote.version}</p>
        </footer>

        {/* Phone: the total and Accept stay at the bottom */}
        {canAct && (
          <div className="no-print lg:hidden fixed bottom-0 inset-x-0 z-20 px-3.5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] bg-white/90 backdrop-blur-md border-t border-[#E9E5F1] flex items-center gap-2.5">
            <button onClick={() => setShowRejectModal(true)} aria-label="Decline" className="w-12 h-12 rounded-[14px] border border-[#E9E5F1] bg-white text-[#6B6680] flex items-center justify-center flex-shrink-0"><X className="w-5 h-5" /></button>
            <div className="flex-1 min-w-0">
              <p className="text-[11.5px] font-semibold text-[#6B6680] truncate">Total{hasAdvance ? ` · advance ${money(quote.advanceRequired)}` : ""}</p>
              <p className="text-[19px] font-extrabold tracking-[-0.02em] text-[#17151F] tabular-nums leading-tight">{money(quote.grandTotal)}</p>
            </div>
            <button onClick={accept} disabled={submitting} className="h-12 px-5 rounded-[14px] bg-[#7D5CEF] text-white text-[15px] font-extrabold inline-flex items-center gap-2 flex-shrink-0">
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-[18px] h-[18px]" strokeWidth={2.6} />}Accept
            </button>
          </div>
        )}
      </PublicShell>
    </>
  );
}
