"use client";

import { useBackClose } from "@/lib/back-stack";
import { useState } from "react";
import { AlertTriangle, Check, CheckCircle2, Clock, Download, Loader2, X, XCircle } from "lucide-react";
import Link from "next/link";
import { can, getPlatformUser } from "@/lib/platform-api";
import { API_URL as API } from "@/lib/api";
import { callApi } from "@/lib/call-api";
import { askFor, isRec, nums, useSection, type Read } from "@/lib/use-section";
import { useGrown, type Piece } from "@/lib/use-grown";
import { sendJson } from "@/lib/saver";
import { went, whyNot } from "@/lib/confirmed";
import { cn } from "@/lib/utils";
import { askConfirm } from "@/components/feedback";
import { AdminMore, AdminNotFresh, AdminNotLoaded, AdminWaiting, money } from "../_components/states";

type Method = "bkash" | "nagad" | "rocket";
interface Req {
  id: string; number: string; state: "pending" | "approved" | "rejected"; amount: number; currency: string;
  method: Method; trxId: string; senderNumber: string | null; planName: string | null; interval: "monthly" | "yearly" | null;
  rejectReason: string | null; submittedAt: string; approvedAt: string | null; periodEnd: string | null;
  duplicateTrx?: boolean; reviewedBy?: string | null;
  fullPrice?: number | null; offerPercent?: number | null; shownAmount?: number | null;
  coupon?: { code: string; off: number; bonusDays: number; bonusCredits: number } | null;
  /** new | renew | upgrade | downgrade, and the unused time on the plan before taken off an upgrade. */
  kind?: "new" | "renew" | "upgrade" | "downgrade" | null;
  credit?: { amount: number; days: number; from: string | null } | null;
  /** Free trial days put before the paid time; before launch there is no date yet. */
  freeDays?: number | null; afterLaunch?: boolean;
  company: { id: string; name: string; email: string | null; phone: string | null; subscriptionStatus: string; subscriptionEndsAt: string | null; trialEndsAt: string | null };
}

const METHOD_LABEL: Record<Method, string> = { bkash: "bKash", nagad: "Nagad", rocket: "Rocket" };

function fmt(d: string | null) {
  return d ? new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
}

/** One currency's money; currencies are never added together. */
interface Of { currency: string; total: number; count: number; byMethod: Record<string, number>; byPlan: Record<string, number>; pending: { count: number; amount: number } }
const isOf = (v: unknown): v is Of => nums(v, ["total", "count"]) && typeof v.currency === "string" && isRec(v.byMethod) && isRec(v.byPlan) && nums(v.pending, ["count", "amount"]);
const readSummary: Read<Of[]> = v => (isRec(v) && Array.isArray(v.byCurrency) && v.byCurrency.length > 0 && v.byCurrency.every(isOf) ? v.byCurrency as Of[] : null);
const readReq: Read<Req> = v => (isRec(v) && typeof v.id === "string" && typeof v.state === "string" && typeof v.amount === "number" && typeof v.currency === "string" && isRec(v.company) ? v as unknown as Req : null);
const NO_QUERY = new URLSearchParams();
const readReqs: Read<Piece<Req>> = v => (isRec(v) && Array.isArray(v.rows) && typeof v.total === "number" && v.rows.every(x => readReq(x, NO_QUERY)) ? v as unknown as Piece<Req> : null);
/** How one request is now: what really happened when no clear answer came. */
const askOne = (id: string) => askFor(`${API}/admin/billing/requests/${id}`, readReq, new AbortController()).then(x => x.data);
const bdToday = () => new Date(Date.now() + 6 * 3600e3).toISOString().slice(0, 10);

export default function AdminBillingPage() {
  const me = getPlatformUser();
  const [from, setFrom] = useState(() => `${bdToday().slice(0, 7)}-01`);
  const [to, setTo] = useState(bdToday);
  const [exporting, setExporting] = useState(false);
  const [tab, setTab] = useState<"pending" | "all">("pending");
  // Back from another tab comes back to the first one, instead of leaving the page.
  useBackClose(tab !== "pending", () => setTab("pending"));
  const list = useGrown(`${API}/admin/billing/requests?status=${tab}`, readReqs, 50);
  const [gen, setGen] = useState(0);
  const days = from && to ? (from <= to ? "" : "The first day is after the last one.") : "Choose both days.";
  const sum = useSection(days ? "" : `${API}/admin/billing/summary?from=${from}&to=${to}`, readSummary, gen);
  /** One payment is decided at a time. */
  const [busy, setBusy] = useState<{ id: string; what: "approve" | "reject" } | null>(null);
  const [rejecting, setRejecting] = useState<Req | null>(null);
  const [reason, setReason] = useState("");
  /** Whose reason that is: closed and opened again, it is still there. */
  const [reasonFor, setReasonFor] = useState("");
  const [why, setWhy] = useState("");
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const rows = list.rows;
  const again = () => { void list.load({ old: true }); setGen(g => g + 1); };

  async function exportCsv() {
    setExporting(true);
    try {
      const res = await callApi(`${API}/admin/billing/export?from=${from}&to=${to}`);
      if (!res.ok) throw new Error();
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = `stupanel-plan-payments-sent-${from}-to-${to}.csv`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { flash("Could not download the file", false); } finally { setExporting(false); }
  }

  /** Good news goes by itself; what went wrong stays until it is closed or something else happens. */
  function flash(text: string, ok = true) {
    const m = { text, ok };
    setMsg(m);
    if (ok) setTimeout(() => setMsg(x => (x === m ? null : x)), 6000);
  }
  const decided = (r: Req) => `${r.company.name}'s payment ${r.trxId} is already ${r.state === "approved" ? "confirmed" : "rejected"}${r.reviewedBy ? ` by ${r.reviewedBy}` : ""}.`;

  async function approve(r: Req) {
    if (busy || list.old) return;
    if (!(await askConfirm({ message: `${r.duplicateTrx ? "⚠️ This TrxID was already used on another request. Check carefully — it may be a double claim.\n\n" : ""}Confirm ${METHOD_LABEL[r.method]} payment ${r.trxId} of ${money(r.amount, r.currency)} from ${r.company.name}?\n\nOnly confirm after checking the money arrived in your account.`, title: "Confirm payment?", confirmLabel: "Yes, confirm" }))) return;
    setBusy({ id: r.id, what: "approve" }); setMsg(null);
    const a = await sendJson("POST", `/admin/billing/requests/${r.id}/approve`, {}), b = a.data ?? {};
    const now = went(a) ? null : await askOne(r.id);
    setBusy(null); again();
    if (went(a) || now?.state === "approved") {
      const until = went(a) ? { periodEnd: b.periodEnd as string | null, freeDays: Number(b.freeDays ?? 0), afterLaunch: !!b.afterLaunch } : { periodEnd: now!.periodEnd, freeDays: now!.freeDays ?? 0, afterLaunch: !!now!.afterLaunch };
      flash(`${r.company.name} is on${until.afterLaunch ? ". Its paid time starts 30 days after launch day" : `, paid until ${fmt(until.periodEnd)}${until.freeDays ? ` (${until.freeDays} free trial day${until.freeDays === 1 ? "" : "s"} added)` : ""}`}`);
    } else if (now && now.state !== "pending") flash(decided(now), false);
    else flash(whyNot(a, now ? `No answer came, and ${r.company.name}'s payment is still waiting. Confirm it again.` : `No answer came, so ${r.company.name}'s payment may or may not be confirmed. Load the list again before you decide. It can't be counted twice.`), false);
  }

  const shutReject = () => { if (!busy) setRejecting(null); };
  async function reject() {
    if (!rejecting || busy || reason.trim().length < 3) return;
    const r = rejecting, said = reason.trim();
    setBusy({ id: r.id, what: "reject" }); setWhy(""); setMsg(null);
    const a = await sendJson("POST", `/admin/billing/requests/${r.id}/reject`, { reason: said });
    const now = went(a) ? null : await askOne(r.id);
    setBusy(null);
    if (went(a) || (now?.state === "rejected" && now.rejectReason === said)) { again(); flash("Request rejected"); setRejecting(null); setReason(""); return; }
    // Somebody else was first: nothing to reject any more.
    if (now && now.state !== "pending") { again(); flash(decided(now), false); setRejecting(null); return; }
    setWhy(whyNot(a, now ? "No answer came, and the payment is still waiting. Your reason is still here: reject it again." : "No answer came, so it may or may not be rejected. Your reason is still here: try again."));
  }

  return (
    <div className="p-6 md:p-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Payments</h1>
        <p className="text-sm text-slate-400 mt-1">Check the money in your bKash / Nagad / Rocket app, then confirm. Confirming activates the studio&apos;s plan automatically.</p>
      </div>

      {msg && (
        <div className={cn("rounded-lg px-4 py-2.5 text-sm font-medium flex items-start gap-3", msg.ok ? "bg-emerald-950/50 text-emerald-300" : "bg-red-950/50 text-red-300")} role={msg.ok ? "status" : "alert"}><span className="flex-1">{msg.text}</span><button type="button" onClick={() => setMsg(null)} aria-label="Close this message" className="opacity-70 hover:opacity-100"><X className="w-4 h-4" /></button></div>
      )}

      {/* Money in, for a date range */}
      <div className="rounded-xl border border-slate-700 bg-slate-800 p-5 space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[180px]">
            <p className="font-semibold text-white">Money received</p>
            <p className="text-xs text-slate-400 mt-0.5">Plan payments by the day you <b className="text-slate-200">confirmed</b> them (Bangladesh time).</p>
          </div>
          <label className="text-xs text-slate-400">From<input type="date" value={from} max={to} onChange={e => setFrom(e.target.value)} className="mt-1 block rounded-lg border border-slate-700 bg-slate-900 text-white px-2.5 py-1.5 text-sm" /></label>
          <label className="text-xs text-slate-400">To<input type="date" value={to} min={from} onChange={e => setTo(e.target.value)} className="mt-1 block rounded-lg border border-slate-700 bg-slate-900 text-white px-2.5 py-1.5 text-sm" /></label>
          <button onClick={exportCsv} disabled={exporting || !!days} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600 px-3 py-2 text-sm font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-60">
            {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}Download CSV
          </button>
        </div>
        {days ? <p role="alert" className="text-sm text-amber-200">{days}</p>
          : sum.state === "error" ? <AdminNotLoaded plain className="py-6" what="The sums of these days did not load." onRetry={sum.retry} />
          : !sum.data ? <AdminWaiting className="py-8" />
          : sum.data.map(c => (
            <div key={c.currency} className="space-y-2">
              {sum.data!.length > 1 && <p className="text-xs font-semibold text-slate-300">{c.currency}</p>}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-lg bg-slate-900/60 border border-slate-700 p-3"><p className="text-xs text-slate-400">Received</p><p className="text-lg font-bold text-emerald-300">{money(c.total, c.currency)}</p><p className="text-[11px] text-slate-400">{c.count} payment{c.count === 1 ? "" : "s"}</p></div>
                <div className="rounded-lg bg-slate-900/60 border border-slate-700 p-3"><p className="text-xs text-slate-400">Waiting to check</p><p className="text-lg font-bold text-amber-300">{money(c.pending.amount, c.currency)}</p><p className="text-[11px] text-slate-400">{c.pending.count} request{c.pending.count === 1 ? "" : "s"} (all dates)</p></div>
                <div className="rounded-lg bg-slate-900/60 border border-slate-700 p-3"><p className="text-xs text-slate-400">By method</p>
                  {Object.keys(c.byMethod).length ? Object.entries(c.byMethod).map(([k, v]) => <p key={k} className="text-xs text-slate-200 flex justify-between gap-2"><span>{METHOD_LABEL[k as Method] ?? k}</span><span>{money(v, c.currency)}</span></p>) : <p className="text-xs text-slate-500">—</p>}
                </div>
                <div className="rounded-lg bg-slate-900/60 border border-slate-700 p-3"><p className="text-xs text-slate-400">By plan</p>
                  {Object.keys(c.byPlan).length ? Object.entries(c.byPlan).map(([k, v]) => <p key={k} className="text-xs text-slate-200 flex justify-between gap-2"><span className="truncate">{k}</span><span>{money(v, c.currency)}</span></p>) : <p className="text-xs text-slate-500">—</p>}
                </div>
              </div>
            </div>
          ))}
        <p className="text-xs text-slate-400">The CSV goes by another day: every request studios <b className="text-slate-200">sent</b> in these days, also the waiting and rejected ones. So its amounts can differ from the sums here.</p>
      </div>

      {can(me, "settings.manage") && (
        <p className="text-xs text-slate-400">The bKash, Nagad and Rocket numbers studios pay to are in <Link href="/admin/settings/payments" className="text-indigo-300 hover:text-indigo-200 underline underline-offset-2">Settings → Payments</Link>. Plan prices are on Plans.</p>
      )}

      {/* Requests */}
      <div className="rounded-xl border border-slate-700 bg-slate-800">
        <div className="flex items-center gap-1 border-b border-slate-700 px-3 pt-3">
          {(["pending", "all"] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)}
              className={cn("px-4 py-2 text-sm font-medium border-b-2 -mb-px",
                tab === t ? "border-violet-500 text-violet-300" : "border-transparent text-slate-400 hover:text-white")}>
              {t === "pending" ? "Waiting" : "All"}{tab === t && rows && <span className="ml-1.5 text-[11px] text-slate-400">{list.total.toLocaleString()}</span>}
            </button>
          ))}
        </div>

        {list.failed && <AdminNotFresh className="m-3" what="The payments could not be read again. What you see is from before, so nothing can be decided on it." onRetry={() => void list.load()} busy={list.busy} />}
        {!rows ? (
          list.state === "error" ? <AdminNotLoaded plain what="The payments did not load, so we can't say if any are waiting." onRetry={() => void list.load()} /> : <AdminWaiting />
        ) : rows.length === 0 ? (
          <p className="py-16 text-center text-sm text-slate-400">{tab === "pending" ? "No payments waiting." : "No payments yet."}</p>
        ) : (
          <ul className="divide-y divide-slate-700">
            {rows.map((r) => (
              <li key={r.id} className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Link href={`/admin/studios/${r.company.id}`} className="font-semibold text-white hover:text-violet-300 hover:underline">{r.company.name}</Link>
                    <span className="text-xs text-slate-400">{r.number}</span>
                    {r.state === "approved" && <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400"><CheckCircle2 className="w-3.5 h-3.5" />Confirmed</span>}
                    {r.state === "rejected" && <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-400"><XCircle className="w-3.5 h-3.5" />Rejected</span>}
                    {r.state === "pending" && <span className="inline-flex items-center gap-1 text-xs font-semibold text-violet-300"><Clock className="w-3.5 h-3.5" />Waiting</span>}
                    {r.duplicateTrx && <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-300 bg-red-950/50 border border-red-900 rounded-full px-2 py-0.5"><AlertTriangle className="w-3 h-3" />TrxID used before</span>}
                  </div>
                  <p className="text-sm text-slate-300 mt-1">
                    <span className="font-semibold">{money(r.amount, r.currency)}</span> · {METHOD_LABEL[r.method]} · TrxID <span className="font-mono font-semibold">{r.trxId}</span> {r.senderNumber ? <>· from <span className="font-mono">{r.senderNumber}</span></> : r.amount === 0 ? "· nothing to pay, the coupon covers it" : null}
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {r.planName} · {r.interval === "yearly" ? "Yearly" : "Monthly"} · submitted {fmt(r.submittedAt)}
                    {r.company.phone ? ` · ${r.company.phone}` : ""}{r.company.email ? ` · ${r.company.email}` : ""}
                  </p>
                  {r.coupon && (
                    <p className="text-xs text-amber-300 mt-0.5">
                      Coupon <span className="font-mono font-semibold">{r.coupon.code}</span>
                      {r.coupon.off > 0 ? ` · ${money(r.coupon.off, r.currency)} off${r.fullPrice ? ` the ${money(r.fullPrice, r.currency)} price` : ""}` : ""}
                      {r.coupon.bonusDays > 0 ? ` · ${r.coupon.bonusDays} free day${r.coupon.bonusDays === 1 ? "" : "s"}` : ""}
                      {r.coupon.bonusCredits > 0 ? ` · ${r.coupon.bonusCredits} free Face Search credit${r.coupon.bonusCredits === 1 ? "" : "s"}` : ""}
                    </p>
                  )}
                  {r.shownAmount != null && r.shownAmount !== r.amount && <p className="text-xs text-amber-300 mt-0.5">The page showed {money(r.shownAmount, r.currency)} before the price changed. The studio may have sent that amount: compare before you accept.</p>}
                  {r.kind === "upgrade" && <p className="text-xs text-sky-300 mt-0.5">Bigger plan · starts when approved{r.credit ? ` · ${money(r.credit.amount, r.currency)} unused ${r.credit.from ?? "plan"} time (${r.credit.days} day${r.credit.days === 1 ? "" : "s"}) taken off${r.fullPrice ? ` the ${money(r.fullPrice, r.currency)} price` : ""}` : ""}</p>}
                  {r.kind === "downgrade" && <p className="text-xs text-violet-300 mt-0.5">Smaller plan · starts when the plan now ends (not at once)</p>}
                  {!r.coupon && r.offerPercent ? <p className="text-xs text-amber-300 mt-0.5">Trial offer · {r.offerPercent}% off the first month{r.fullPrice ? ` (full price ${money(r.fullPrice, r.currency)})` : ""}</p> : null}
                  {r.state === "rejected" && r.rejectReason && <p className="text-xs text-red-400 mt-0.5">Reason: {r.rejectReason}</p>}
                  {r.state === "approved" && <p className="text-xs text-emerald-400 mt-0.5">{r.afterLaunch ? "Paid time starts 30 days after launch day" : <>Active until {fmt(r.periodEnd)}{r.freeDays ? ` · ${r.freeDays} day${r.freeDays === 1 ? "" : "s"} from the free trial added` : ""}</>}</p>}
                  {r.reviewedBy && r.state !== "pending" && <p className="text-[11px] text-slate-500 mt-0.5">Checked by {r.reviewedBy}</p>}
                </div>
                {r.state === "pending" && (
                  <div className="flex gap-2">
                    <button onClick={() => { if (reasonFor !== r.id) { setReason(""); setReasonFor(r.id); } setWhy(""); setRejecting(r); }} disabled={!!busy || list.old}
                      className="rounded-lg border border-slate-700 px-3 py-2 text-sm font-medium text-slate-300 hover:bg-slate-700 disabled:opacity-60">
                      Reject
                    </button>
                    <button onClick={() => void approve(r)} disabled={!!busy || list.old}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60">
                      {busy?.id === r.id && busy.what === "approve" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} Confirm
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {rows && <AdminMore className="border-t border-slate-700" shown={rows.length} total={list.total} more={list.more} onMore={list.showMore} />}
      </div>

      {rejecting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={shutReject} />
          <div className="relative w-full max-w-md rounded-xl bg-slate-900 p-5 shadow-xl">
            <div className="flex items-center justify-between">
              <p className="font-semibold text-white">Reject payment from {rejecting.company.name}</p>
              <button onClick={shutReject} aria-label="Close" className="text-slate-400 hover:text-white"><X className="w-4 h-4" /></button>
            </div>
            <p className="text-xs text-slate-400 mt-1">The studio will see this reason.</p>
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3}
              placeholder="e.g. No payment found with this TrxID"
              className="mt-3 w-full rounded-lg border border-slate-700 bg-slate-800 text-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/30" />
            {why && <p role="alert" className="mt-3 text-[13px] text-red-300 bg-red-950/50 rounded-lg px-3 py-2">{why}</p>}
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={shutReject} className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300">Cancel</button>
              <button onClick={() => void reject()} disabled={reason.trim().length < 3 || !!busy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60">{busy?.what === "reject" && <Loader2 className="w-4 h-4 animate-spin" />}Reject</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
