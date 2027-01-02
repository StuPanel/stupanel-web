"use client";

import { useBackClose } from "@/lib/back-stack";
import { useEffect, useState } from "react";
import { AlertTriangle, Check, CheckCircle2, Clock, Download, Loader2, X, XCircle } from "lucide-react";
import Link from "next/link";
import { can, getPlatformUser, mustStop } from "@/lib/platform-api";
import { API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { askConfirm } from "@/components/feedback";

function getToken() { return sessionStorage.getItem("admin_token") ?? ""; }
function authH() { return { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` }; }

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

interface Summary { total: number; count: number; byMethod: Record<string, number>; byPlan: Record<string, number>; pending: { count: number; amount: number } }
const taka = (n: number) => `৳${Math.round(n).toLocaleString("en-IN")}`;
const bdToday = () => new Date(Date.now() + 6 * 3600e3).toISOString().slice(0, 10);

export default function AdminBillingPage() {
  const me = getPlatformUser();
  const [from, setFrom] = useState(() => `${bdToday().slice(0, 7)}-01`);
  const [to, setTo] = useState(bdToday);
  const [sum, setSum] = useState<Summary | null>(null);
  const [exporting, setExporting] = useState(false);
  const [tab, setTab] = useState<"pending" | "all">("pending");
  // Back from another tab comes back to the first one, instead of leaving the page.
  useBackClose(tab !== "pending", () => setTab("pending"));
  const [rows, setRows] = useState<Req[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<Req | null>(null);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);


  async function load(which = tab) {
    setLoading(true);
    const res = await fetch(`${API}/admin/billing/requests?status=${which}`, { headers: authH() });
    if (mustStop(res)) return;
    setRows(await res.json());
    setLoading(false);
  }


  useEffect(() => { load(tab); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [tab]);

  async function loadSummary(f = from, t = to) {
    const res = await fetch(`${API}/admin/billing/summary?from=${f}&to=${t}`, { headers: authH() });
    if (res.ok) setSum(await res.json());
  }
  useEffect(() => { loadSummary(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [from, to]);

  async function exportCsv() {
    setExporting(true);
    try {
      const res = await fetch(`${API}/admin/billing/export?from=${from}&to=${to}`, { headers: authH() });
      if (!res.ok) throw new Error();
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = `stupanel-plan-payments-${from}-to-${to}.csv`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { flash("Could not download the file", false); } finally { setExporting(false); }
  }

  function flash(text: string, ok = true) {
    setMsg({ text, ok });
    setTimeout(() => setMsg(null), 3000);
  }

  async function approve(r: Req) {
    if (!(await askConfirm({ message: `${r.duplicateTrx ? "⚠️ This TrxID was already used on another request. Check carefully — it may be a double claim.\n\n" : ""}Confirm ${METHOD_LABEL[r.method]} payment ${r.trxId} of ৳${r.amount} from ${r.company.name}?\n\nOnly confirm after checking the money arrived in your account.`, title: "Confirm payment?", confirmLabel: "Yes, confirm" }))) return;
    setBusy(r.id);
    const res = await fetch(`${API}/admin/billing/requests/${r.id}/approve`, { method: "POST", headers: authH() });
    const b = await res.json().catch(() => ({}));
    setBusy(null);
    if (res.ok) { flash(`${r.company.name} is on${b.afterLaunch ? ". Its paid time starts 30 days after launch day" : `, paid until ${fmt(b.periodEnd)}${b.freeDays ? ` (${b.freeDays} free trial day${b.freeDays === 1 ? "" : "s"} added)` : ""}`}`); load(); loadSummary(); }
    else flash(b.message ?? "Could not approve", false);
  }

  async function reject() {
    if (!rejecting) return;
    setBusy(rejecting.id);
    const res = await fetch(`${API}/admin/billing/requests/${rejecting.id}/reject`, {
      method: "POST", headers: authH(), body: JSON.stringify({ reason }),
    });
    const b = await res.json().catch(() => ({}));
    setBusy(null);
    if (res.ok) { flash("Request rejected"); setRejecting(null); setReason(""); load(); loadSummary(); }
    else flash(Array.isArray(b.message) ? b.message[0] : b.message ?? "Could not reject", false);
  }


  return (
    <div className="p-6 md:p-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Payments</h1>
        <p className="text-sm text-slate-400 mt-1">Check the money in your bKash / Nagad / Rocket app, then confirm. Confirming activates the studio&apos;s plan automatically.</p>
      </div>

      {msg && (
        <div className={cn("rounded-lg px-4 py-2.5 text-sm font-medium", msg.ok ? "bg-emerald-950/50 text-emerald-300" : "bg-red-950/50 text-red-300")}>{msg.text}</div>
      )}

      {/* Money in, for a date range */}
      <div className="rounded-xl border border-slate-700 bg-slate-800 p-5 space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[180px]">
            <p className="font-semibold text-white">Money received</p>
            <p className="text-xs text-slate-400 mt-0.5">Approved plan payments by approval date (Bangladesh time).</p>
          </div>
          <label className="text-xs text-slate-400">From<input type="date" value={from} max={to} onChange={e => setFrom(e.target.value)} className="mt-1 block rounded-lg border border-slate-700 bg-slate-900 text-white px-2.5 py-1.5 text-sm" /></label>
          <label className="text-xs text-slate-400">To<input type="date" value={to} min={from} onChange={e => setTo(e.target.value)} className="mt-1 block rounded-lg border border-slate-700 bg-slate-900 text-white px-2.5 py-1.5 text-sm" /></label>
          <button onClick={exportCsv} disabled={exporting} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600 px-3 py-2 text-sm font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-60">
            {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}Download CSV
          </button>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-lg bg-slate-900/60 border border-slate-700 p-3"><p className="text-xs text-slate-400">Received</p><p className="text-lg font-bold text-emerald-300">{sum ? taka(sum.total) : "…"}</p><p className="text-[11px] text-slate-500">{sum?.count ?? 0} payments</p></div>
          <div className="rounded-lg bg-slate-900/60 border border-slate-700 p-3"><p className="text-xs text-slate-400">Waiting to check</p><p className="text-lg font-bold text-amber-300">{sum ? taka(sum.pending.amount) : "…"}</p><p className="text-[11px] text-slate-500">{sum?.pending.count ?? 0} requests (all dates)</p></div>
          <div className="rounded-lg bg-slate-900/60 border border-slate-700 p-3"><p className="text-xs text-slate-400">By method</p>
            {sum && Object.keys(sum.byMethod).length ? Object.entries(sum.byMethod).map(([k, v]) => <p key={k} className="text-xs text-slate-200 flex justify-between"><span>{METHOD_LABEL[k as Method] ?? k}</span><span>{taka(v)}</span></p>) : <p className="text-xs text-slate-500">—</p>}
          </div>
          <div className="rounded-lg bg-slate-900/60 border border-slate-700 p-3"><p className="text-xs text-slate-400">By plan</p>
            {sum && Object.keys(sum.byPlan).length ? Object.entries(sum.byPlan).map(([k, v]) => <p key={k} className="text-xs text-slate-200 flex justify-between gap-2"><span className="truncate">{k}</span><span>{taka(v)}</span></p>) : <p className="text-xs text-slate-500">—</p>}
          </div>
        </div>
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
              {t === "pending" ? "Waiting" : "All"}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="flex justify-center py-16"><Loader2 className="w-5 h-5 animate-spin text-violet-600" /></div>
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
                    <span className="font-semibold">৳{r.amount.toLocaleString("en-IN")}</span> · {METHOD_LABEL[r.method]} · TrxID <span className="font-mono font-semibold">{r.trxId}</span> {r.senderNumber ? <>· from <span className="font-mono">{r.senderNumber}</span></> : r.amount === 0 ? "· nothing to pay, the coupon covers it" : null}
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {r.planName} · {r.interval === "yearly" ? "Yearly" : "Monthly"} · submitted {fmt(r.submittedAt)}
                    {r.company.phone ? ` · ${r.company.phone}` : ""}{r.company.email ? ` · ${r.company.email}` : ""}
                  </p>
                  {r.coupon && (
                    <p className="text-xs text-amber-300 mt-0.5">
                      Coupon <span className="font-mono font-semibold">{r.coupon.code}</span>
                      {r.coupon.off > 0 ? ` · ৳${r.coupon.off.toLocaleString("en-IN")} off${r.fullPrice ? ` the ৳${r.fullPrice.toLocaleString("en-IN")} price` : ""}` : ""}
                      {r.coupon.bonusDays > 0 ? ` · ${r.coupon.bonusDays} free day${r.coupon.bonusDays === 1 ? "" : "s"}` : ""}
                      {r.coupon.bonusCredits > 0 ? ` · ${r.coupon.bonusCredits} free Face Search credit${r.coupon.bonusCredits === 1 ? "" : "s"}` : ""}
                    </p>
                  )}
                  {r.shownAmount != null && r.shownAmount !== r.amount && <p className="text-xs text-amber-300 mt-0.5">The page showed ৳{r.shownAmount.toLocaleString("en-IN")} before the price changed. The studio may have sent that amount: compare before you accept.</p>}
                  {r.kind === "upgrade" && <p className="text-xs text-sky-300 mt-0.5">Bigger plan · starts when approved{r.credit ? ` · ৳${r.credit.amount.toLocaleString("en-IN")} unused ${r.credit.from ?? "plan"} time (${r.credit.days} day${r.credit.days === 1 ? "" : "s"}) taken off${r.fullPrice ? ` the ৳${r.fullPrice.toLocaleString("en-IN")} price` : ""}` : ""}</p>}
                  {r.kind === "downgrade" && <p className="text-xs text-violet-300 mt-0.5">Smaller plan · starts when the plan now ends (not at once)</p>}
                  {!r.coupon && r.offerPercent ? <p className="text-xs text-amber-300 mt-0.5">Trial offer · {r.offerPercent}% off the first month{r.fullPrice ? ` (full price ৳${r.fullPrice.toLocaleString("en-IN")})` : ""}</p> : null}
                  {r.state === "rejected" && r.rejectReason && <p className="text-xs text-red-400 mt-0.5">Reason: {r.rejectReason}</p>}
                  {r.state === "approved" && <p className="text-xs text-emerald-400 mt-0.5">{r.afterLaunch ? "Paid time starts 30 days after launch day" : <>Active until {fmt(r.periodEnd)}{r.freeDays ? ` · ${r.freeDays} day${r.freeDays === 1 ? "" : "s"} from the free trial added` : ""}</>}</p>}
                  {r.reviewedBy && r.state !== "pending" && <p className="text-[11px] text-slate-500 mt-0.5">Checked by {r.reviewedBy}</p>}
                </div>
                {r.state === "pending" && (
                  <div className="flex gap-2">
                    <button onClick={() => { setRejecting(r); setReason(""); }} disabled={busy === r.id}
                      className="rounded-lg border border-slate-700 px-3 py-2 text-sm font-medium text-slate-300 hover:bg-slate-700 disabled:opacity-60">
                      Reject
                    </button>
                    <button onClick={() => approve(r)} disabled={busy === r.id}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60">
                      {busy === r.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} Confirm
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {rejecting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setRejecting(null)} />
          <div className="relative w-full max-w-md rounded-xl bg-slate-900 p-5 shadow-xl">
            <div className="flex items-center justify-between">
              <p className="font-semibold text-white">Reject payment from {rejecting.company.name}</p>
              <button onClick={() => setRejecting(null)} className="text-slate-400 hover:text-white"><X className="w-4 h-4" /></button>
            </div>
            <p className="text-xs text-slate-400 mt-1">The studio will see this reason.</p>
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3}
              placeholder="e.g. No payment found with this TrxID"
              className="mt-3 w-full rounded-lg border border-slate-700 bg-slate-800 text-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/30" />
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={() => setRejecting(null)} className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300">Cancel</button>
              <button onClick={reject} disabled={reason.trim().length < 3 || busy === rejecting.id}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60">Reject</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
