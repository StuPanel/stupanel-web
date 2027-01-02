"use client";

import { useBackClose } from "@/lib/back-stack";
import { plainAction } from "../../_components/admin-action";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  Activity, ArrowLeft, Ban, CalendarClock, Camera, CheckCircle, CreditCard, ExternalLink, HardDrive,
  HeartPulse, Images, LifeBuoy, LogIn, Users, Wallet, X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { askConfirm } from "@/components/feedback";
import { API_URL as API } from "@/lib/api";
import { sayWhy } from "@/lib/call-api";
import { isRec, nums, useRecord, type Read } from "@/lib/use-section";
import { useGrown, type Piece } from "@/lib/use-grown";
import { AdminMore, AdminNotFresh, AdminNotLoaded, AdminWaiting, money, sums, type Sum } from "../../_components/states";
import { can, getPlatformUser, isAdminHost } from "@/lib/platform-api";
import { Btn, Msg, Panel, fmtWhen, inp } from "../../_components/staff-kit";

interface Overview {
  studio: {
    id: string; name: string; slug: string; email: string; phone?: string | null; city?: string | null; logoUrl?: string | null;
    createdAt: string; deletedAt?: string | null; isActive: boolean; subscriptionStatus: string;
    trialEndsAt?: string | null; subscriptionEndsAt?: string | null; storageUsedMb: number; r2Enabled: boolean; r2StorageLimitMb: number; currency: string;
    plan?: { id?: string; name: string; priceMonthly: string | number; currency: string } | null; planId?: string | null;
    access: { state: string; daysLeft: number | null; endsAt: string | null; free?: boolean };
  };
  counts: { programs: number; clients: number; users: number; programsLast30: number; clientPayments: number; logins30: number; /** All there are, however many a list shows. */ planRequests: number; tickets: number };
  /** Every payment of the studio's whole time; each currency on its own. */
  money: { planPaid: Sum[]; planPayments: number; pendingRequests: number; clientPaid: Sum[] };
  activity: { lastLoginAt: string | null; daysSinceLogin: number | null; lastProgramAt: string | null; health: number };
  users: { id: string; firstName: string; lastName?: string | null; email: string; phone?: string | null; role: string; memberType: string; isOwner: boolean; isActive: boolean; lastLoginAt?: string | null; createdAt: string }[];
  /** Website photos kept and the limit: the studio's own (own) or else its plan's (plan; 0 = no limit). */
  sitePhotos?: { kept: number; limit: number; from: "studio" | "plan"; own: number | null; plan: number | null; hardMax: number };
}

type PlanPay = { id: string; total: number; currency: string; status: string; paymentMethod: string; paymentReference?: string | null; paidAt?: string | null; createdAt: string };
type Ticket = { id: string; ticketNumber: string; subject: string; status: string; priority: string; category: string; updatedAt: string };
type StudioLine = { id: string; action: string; entityType?: string | null; description?: string | null; createdAt: string };
type TeamLine = { id: string; actorEmail?: string | null; action: string; reason?: string | null; createdAt: string };
const isSums = (v: unknown) => Array.isArray(v) && v.every(x => nums(x, ["amount"]) && typeof x.currency === "string");
const readOverview: Read<Overview> = v => (isRec(v) && isRec(v.studio) && isRec(v.studio.access) && typeof v.studio.name === "string" && nums(v.counts, ["programs", "clients", "users", "planRequests", "tickets"])
  && nums(v.money, ["planPayments", "pendingRequests"]) && isSums(v.money.planPaid) && isSums(v.money.clientPaid) && isRec(v.activity) && Array.isArray(v.users) ? v as unknown as Overview : null);
/** Any of the page's lists: rows with an id, and how many there are in all. */
const readRows = <T,>(v: unknown): Piece<T> | null => (isRec(v) && Array.isArray(v.rows) && v.rows.every(x => isRec(x) && typeof x.id === "string") && typeof v.total === "number" ? v as unknown as Piece<T> : null);

/** One list of this studio, newest first, to its very end with "Show more". */
function Lines<T extends { id: string }>({ id, part, what, none, gen, children }: { id: string; part: string; /** "The plan payments" */ what: string; none: string; /** Goes up after a change of the studio. */ gen: number; children: (rows: T[]) => React.ReactNode }) {
  const l = useGrown<T>(`${API}/admin/studios/${id}/list/${part}`, readRows<T>, 30), { soon } = l;
  useEffect(() => { if (gen) soon(); }, [gen, soon]);
  if (!l.rows) return l.state === "error" ? <AdminNotLoaded plain className="py-6" what={`${what} did not load.`} onRetry={() => void l.load()} /> : <AdminWaiting className="py-8" />;
  return (
    <>
      {l.failed && <AdminNotFresh className="mb-4" what={`${what} could not be read again. What you see is from before.`} onRetry={() => void l.load()} busy={l.busy} />}
      {l.rows.length ? children(l.rows) : <p className="text-sm text-slate-400 text-center py-6">{none}</p>}
      <AdminMore className="-mx-5 -mb-5 mt-5 px-5 border-t border-slate-700/60" shown={l.rows.length} total={l.total} more={l.more} onMore={l.showMore} />
    </>
  );
}

const ACCESS: Record<string, { label: string; cls: string }> = {
  paid: { label: "Paid", cls: "bg-emerald-900/40 text-emerald-300 border-emerald-700" },
  trial: { label: "Trial", cls: "bg-amber-900/40 text-amber-300 border-amber-700" },
  ending: { label: "Ending (grace)", cls: "bg-orange-900/40 text-orange-300 border-orange-700" },
  expired: { label: "Expired · view-only", cls: "bg-red-900/40 text-red-300 border-red-700" },
  suspended: { label: "Suspended", cls: "bg-slate-700 text-slate-300 border-slate-600" },
};
const H = () => ({ "Content-Type": "application/json", Authorization: `Bearer ${sessionStorage.getItem("admin_token") ?? ""}` });
type Tab = "overview" | "users" | "payments" | "support" | "activity";

function Stat({ icon: Icon, label, value, sub, tone = "indigo" }: { icon: React.ComponentType<{ className?: string }>; label: string; value: React.ReactNode; sub?: string; tone?: string }) {
  const tones: Record<string, string> = { indigo: "bg-indigo-600/20 text-indigo-300", green: "bg-emerald-600/20 text-emerald-300", amber: "bg-amber-600/20 text-amber-300", red: "bg-red-600/20 text-red-300", sky: "bg-sky-600/20 text-sky-300" };
  return (
    <div className="bg-slate-800 border border-slate-700 rounded-xl p-4">
      <div className="flex items-center gap-2">
        <span className={cn("w-8 h-8 rounded-lg flex items-center justify-center", tones[tone])}><Icon className="w-4 h-4" /></span>
        <span className="text-xs text-slate-400">{label}</span>
      </div>
      <p className="mt-2 text-xl font-bold text-white tabular-nums">{value}</p>
      {sub && <p className="text-[11px] text-slate-500 mt-0.5">{sub}</p>}
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="flex justify-between gap-4 py-2 text-sm"><span className="text-slate-400">{k}</span><span className="text-slate-200 text-right">{v}</span></div>;
}

export default function Studio360Page() {
  const { id } = useParams<{ id: string }>();
  const me = getPlatformUser();
  const now = useRecord(`${API}/admin/studios/${id}/overview`, readOverview), d = now.data, { load } = now;
  /** Goes up with every change made here: the lists are read again too. */
  const [gen, setGen] = useState(0);
  const [tab, setTab] = useState<Tab>("overview");
  // Back from another tab comes back to the first one, instead of leaving the page.
  useBackClose(tab !== "overview", () => setTab("overview"));
  const [msg, setMsg] = useState<{ error?: string; ok?: string }>({});
  /** Which action the message is about: website photo messages show inside their own panel (the top one is out of view there). */
  const [msgAt, setMsgAt] = useState("");
  const [busy, setBusy] = useState("");
  const [loginAs, setLoginAs] = useState(false);
  /** A support visit either may change things (helping set up) or only looks. */
  const [visitMode, setVisitMode] = useState<"edit" | "view">("edit");
  /** This studio's choice (ask first or not) and where my request stands. */
  const [ask, setAsk] = useState<{ asksFirst: boolean; state: "none" | "asked" | "allowed" | "declined"; canEmergency?: boolean } | null>(null);
  /** Emergency: a StuPanel Owner opens a studio that asks first, without its Allow — their admin password again. */
  const [urgent, setUrgent] = useState(false);
  const [urgentPass, setUrgentPass] = useState("");
  const [reason, setReason] = useState("");
  const [trialDays, setTrialDays] = useState("7");
  const [freeDays, setFreeDays] = useState("30");
  const [freeCustom, setFreeCustom] = useState("45");
  /** Change the plan / set Paid until (a cash or bank payment, a gift month). */
  const [plans, setPlans] = useState<{ id: string; name: string; isActive: boolean }[]>([]);
  const [planPick, setPlanPick] = useState("");
  const [paidUntil, setPaidUntil] = useState("");
  /** This studio's own website photo limit (empty = the plan's). */
  const [photoLimit, setPhotoLimit] = useState("");
  useEffect(() => {
    fetch(`${API}/admin/plans`, { headers: H() }).then(r => (r.ok ? r.json() : [])).then(d => setPlans(Array.isArray(d) ? d : [])).catch(() => {});
  }, []);

  async function act(key: string, fn: () => Promise<Response>, ok: string) {
    if (busy) return;
    setBusy(key); setMsg({}); setMsgAt(key);
    const r = await fn().catch(() => null), b = r && !r.ok ? await r.json().catch(() => ({})) as { message?: string | string[] } : null;
    // Whatever the answer: the page then shows how the studio is now.
    const fresh = await load();
    setGen(g => g + 1); setBusy("");
    if (r?.ok) setMsg({ ok });
    else if (r && r.status < 500) setMsg({ error: (Array.isArray(b?.message) ? b.message[0] : b?.message) || "Something went wrong." });
    else setMsg({ error: fresh ? "No answer came. What you see now is how the studio is: try again if it is not changed." : "No answer came, so it may or may not be changed. Load the page again to see." });
  }

  /** Opens the studio, or — when the studio asks to be asked first — sends the request and waits for the owner. */
  async function doLoginAs(emergency = false) {
    const tabWin = window.open("", "_blank");
    setBusy("login"); setMsg({}); setMsgAt("login");
    try {
      const r = await fetch(`${API}/admin/studios/${id}/impersonate`, { method: "POST", headers: { ...H(), ...sayWhy(reason) }, body: JSON.stringify({ mode: visitMode, ...(emergency ? { emergency: true, password: urgentPass } : {}) }) });
      const b = await r.json();
      if (r.ok && b.needsApproval) { tabWin?.close(); setAsk(a => ({ ...(a ?? {}), asksFirst: true, state: b.state })); return; }
      if (!r.ok || !b.token) throw new Error(b.message || "Could not open the studio.");
      const appBase = isAdminHost() ? "https://app.stupanel.com" : window.location.origin;
      if (tabWin) tabWin.location.href = `${appBase}/auth/callback#token=${encodeURIComponent(b.token)}&role=owner&onboarding=false`;
      setLoginAs(false); setReason(""); setAsk(null); setUrgent(false); setUrgentPass("");
    } catch (e) { tabWin?.close(); setMsg({ error: (e as Error).message }); } finally { setBusy(""); }
  }

  // While the dialog is open: does this studio ask first, and has the owner answered yet.
  useEffect(() => {
    if (!loginAs) return;
    let stop = false;
    const look = async () => {
      const r = await fetch(`${API}/admin/studios/${id}/support-request?mode=${visitMode}`, { headers: H() }).catch(() => null);
      if (!stop && r?.ok) setAsk(await r.json());
    };
    void look();
    const t = setInterval(look, 5000);
    return () => { stop = true; clearInterval(t); };
  }, [loginAs, id, visitMode]);

  if (!d) return (
    <div className="p-6 md:p-8 space-y-5">
      <Link href="/admin/studios" className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white"><ArrowLeft className="w-3.5 h-3.5" />All studios</Link>
      {!now.failed || now.busy ? <AdminWaiting /> : now.status === 404 ? <Msg error="Studio not found." /> : <AdminNotLoaded what="This studio did not load." onRetry={now.retry} />}
    </div>
  );

  const s = d.studio;
  const acc = s.access.free ? { label: "Free access", cls: "bg-sky-900/40 text-sky-300 border-sky-700" } : ACCESS[s.access.state] ?? { label: s.subscriptionStatus, cls: "bg-slate-700 text-slate-300 border-slate-600" };
  const owner = d.users.find(u => u.isOwner);
  const health = d.activity.health;
  const healthTone = health >= 70 ? "green" : health >= 40 ? "amber" : "red";
  const healthText = health >= 70 ? "Healthy" : health >= 40 ? "Needs a nudge" : "At risk";

  const TABS: { key: Tab; label: string; count?: number }[] = [
    { key: "overview", label: "Overview" },
    { key: "users", label: "Users", count: d.users.length },
    { key: "payments", label: "Plan payments", count: d.counts.planRequests },
    { key: "support", label: "Support", count: d.counts.tickets },
    { key: "activity", label: "Activity" },
  ];

  return (
    <div className="p-6 md:p-8 space-y-5">
      <Link href="/admin/studios" className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white"><ArrowLeft className="w-3.5 h-3.5" />All studios</Link>

      {now.failed && <AdminNotFresh what="This studio could not be read again. What you see is from before." onRetry={now.retry} busy={now.busy} />}
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center gap-4">
        <div className="w-14 h-14 rounded-2xl bg-slate-800 border border-slate-700 flex items-center justify-center overflow-hidden flex-shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {s.logoUrl ? <img src={s.logoUrl} alt="" className="w-full h-full object-cover" /> : <Camera className="w-6 h-6 text-slate-500" />}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl font-bold text-white truncate">{s.name}</h1>
            <span className={cn("text-xs px-2 py-0.5 rounded-full border font-medium", acc.cls)}>
              {acc.label}{s.access.daysLeft != null && s.access.state !== "expired" && s.access.state !== "suspended" && ` · ${s.access.daysLeft}d left`}
            </span>
            {s.deletedAt && <span className="text-xs px-2 py-0.5 rounded-full border border-slate-600 bg-slate-700 text-slate-300">Archived</span>}
          </div>
          <p className="text-sm text-slate-400 mt-0.5 truncate">/{s.slug} · {s.plan?.name ?? "No plan"} · joined {fmtWhen(s.createdAt)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {can(me, "studios.impersonate") && !s.deletedAt && (
            <Btn onClick={() => setLoginAs(true)}><LogIn className="w-3.5 h-3.5" />Log in as studio</Btn>
          )}
          {can(me, "studios.suspend") && !s.deletedAt && (
            <Btn variant={s.isActive ? "danger" : "ghost"} loading={busy === "suspend"}
              onClick={async () => { if (s.isActive && !(await askConfirm({ title: `Suspend ${s.name}?`, message: "Its owner and team can't use StuPanel until you turn it back on. Nothing is deleted.", confirmLabel: "Suspend", danger: true }))) return; void act("suspend", () => fetch(`${API}/admin/studios/${id}/${s.isActive ? "suspend" : "reactivate"}`, { method: "PATCH", headers: H() }), s.isActive ? "Studio suspended." : "Studio turned back on."); }}>
              {s.isActive ? <><Ban className="w-3.5 h-3.5" />Suspend</> : <><CheckCircle className="w-3.5 h-3.5" />Turn back on</>}
            </Btn>
          )}
        </div>
      </div>

      {!msgAt.startsWith("photos") && <Msg {...msg} />}

      {loginAs && (
        <div className="fixed inset-0 z-[60] bg-black/60 flex items-center justify-center p-4" onClick={() => setLoginAs(false)}>
          <div onClick={e => e.stopPropagation()} className="w-full max-w-sm bg-slate-900 border border-slate-700 rounded-2xl p-5 space-y-3 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-start gap-3">
              <span className="w-9 h-9 rounded-xl bg-indigo-600/20 text-indigo-300 flex items-center justify-center"><LogIn className="w-4 h-4" /></span>
              <div className="flex-1">
                <p className="text-sm font-semibold text-white">Log in as {s.name}</p>
                <p className="text-xs text-slate-400">Opens the studio app as its owner for up to 2 hours. The owner sees your name, this reason and every change you make, live, and can end the visit.</p>
              </div>
              <button aria-label="Close" onClick={() => setLoginAs(false)} className="text-slate-500 hover:text-slate-300"><X className="w-4 h-4" /></button>
            </div>
            <textarea value={reason} onChange={e => setReason(e.target.value)} rows={3} placeholder="Why? e.g. Ticket #T-1024 — invoice not printing"
              className="w-full rounded-lg bg-slate-800 border border-slate-700 p-3 text-sm text-white placeholder:text-slate-600 outline-none focus:border-indigo-500" />
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="What this visit may do">
              {([["edit", "Can change things", "To set things up for them"], ["view", "Only look", "Nothing can be changed"]] as const).map(([id, label, sub]) => (
                <button key={id} type="button" role="radio" aria-checked={visitMode === id} onClick={() => setVisitMode(id)}
                  className={`text-left rounded-lg border p-2.5 ${visitMode === id ? "border-indigo-500 bg-indigo-600/15" : "border-slate-700 bg-slate-800 hover:border-slate-600"}`}>
                  <span className="block text-[13px] font-semibold text-white">{label}</span><span className="block text-[11.5px] text-slate-400">{sub}</span>
                </button>
              ))}
            </div>
            {ask?.asksFirst && (
              <p className={`text-xs rounded-lg p-2.5 border ${ask.state === "allowed" ? "border-emerald-700 bg-emerald-900/30 text-emerald-300" : ask.state === "declined" ? "border-rose-800 bg-rose-900/30 text-rose-300" : "border-amber-700 bg-amber-900/20 text-amber-300"}`}>
                {ask.state === "allowed" ? "The owner allowed it. You can open the studio now (within 30 minutes)."
                  : ask.state === "asked" ? "Waiting for the owner to press Allow in their panel… this page checks every few seconds."
                  : ask.state === "declined" ? "The owner said not now. You can ask again in 10 minutes."
                  : "This studio asks to be asked first. The owner gets your request and must press Allow before you can enter."}
              </p>
            )}
            <Btn className="w-full h-10" loading={busy === "login"} disabled={(ask?.state !== "allowed" && reason.trim().length < 5) || ask?.state === "asked" || ask?.state === "declined"} onClick={() => doLoginAs()}>
              <ExternalLink className="w-3.5 h-3.5" />{ask?.asksFirst && ask.state !== "allowed" ? (ask.state === "asked" ? "Waiting for the owner…" : "Ask the owner") : "Open studio"}</Btn>
            {ask?.asksFirst && ask.canEmergency && ask.state !== "allowed" && (urgent ? (
              <div className="rounded-lg border border-rose-800 bg-rose-900/20 p-3 space-y-2">
                <p className="text-xs text-rose-200"><b>Emergency access.</b> Opens the studio without the owner&apos;s Allow. Only for something that cannot wait. The owner is told at once, and it is marked in the log. Write the reason above (10 letters or more) and type your admin password.</p>
                <input type="password" autoComplete="current-password" value={urgentPass} onChange={e => setUrgentPass(e.target.value)} placeholder="Your admin password" aria-label="Your admin password"
                  className="w-full h-10 rounded-lg bg-slate-800 border border-slate-700 px-3 text-sm text-white placeholder:text-slate-600 outline-none focus:border-rose-500" />
                <div className="flex gap-2">
                  <button type="button" onClick={() => { setUrgent(false); setUrgentPass(""); }} className="h-9 px-3 rounded-lg bg-slate-800 text-slate-300 text-xs font-semibold">Cancel</button>
                  <button type="button" disabled={busy === "login" || reason.trim().length < 10 || !urgentPass} onClick={() => doLoginAs(true)}
                    className="flex-1 h-9 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold disabled:opacity-50">Open without asking</button>
                </div>
              </div>
            ) : (
              <button type="button" onClick={() => setUrgent(true)} className="w-full text-center text-[11.5px] font-semibold text-rose-300 hover:text-rose-200">Emergency: open without asking</button>
            ))}
          </div>
        </div>
      )}

      {/* Key numbers */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat icon={HeartPulse} label="Health" value={`${health}/100`} sub={healthText} tone={healthTone} />
        <Stat icon={Activity} label="Last active" value={d.activity.daysSinceLogin == null ? "Never" : d.activity.daysSinceLogin === 0 ? "Today" : `${d.activity.daysSinceLogin}d ago`} sub={`${d.counts.logins30} sign-ins in 30 days`} tone="sky" />
        <Stat icon={Camera} label="Programs" value={d.counts.programs} sub={`${d.counts.programsLast30} added in 30 days`} />
        <Stat icon={Wallet} label="Paid to StuPanel" value={sums(d.money.planPaid)} sub={`${d.money.planPayments} payment${d.money.planPayments === 1 ? "" : "s"} in all${d.money.pendingRequests ? ` · ${d.money.pendingRequests} waiting` : ""}`} tone="green" />
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-slate-700 overflow-x-auto">
        {TABS.map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={cn("px-3.5 py-2 text-sm font-medium whitespace-nowrap border-b-2 -mb-px transition-colors",
              tab === t.key ? "border-indigo-500 text-white" : "border-transparent text-slate-400 hover:text-slate-200")}>
            {t.label}{t.count != null && <span className="ml-1.5 text-[11px] text-slate-500">{t.count}</span>}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Panel title="Studio">
            <div className="divide-y divide-slate-700/60 -my-2">
              <Row k="Owner" v={owner ? `${owner.firstName} ${owner.lastName ?? ""}`.trim() : "—"} />
              <Row k="Email" v={s.email} />
              <Row k="Phone" v={s.phone || "—"} />
              <Row k="City" v={s.city || "—"} />
              <Row k="Users" v={d.counts.users} />
              <Row k="Clients" v={d.counts.clients} />
              <Row k="Client payments recorded" v={`${d.counts.clientPayments} · ${sums(d.money.clientPaid, s.currency)}`} />
              <Row k="Storage" v={<span className="inline-flex items-center gap-1"><HardDrive className="w-3 h-3" />{s.storageUsedMb} MB{s.r2Enabled ? ` of ${(s.r2StorageLimitMb / 1024).toFixed(0)} GB` : " · cloud storage off"}</span>} />
              <Row k="Last program added" v={fmtWhen(d.activity.lastProgramAt)} />
            </div>
          </Panel>
          <Panel title="Subscription">
            <div className="divide-y divide-slate-700/60 -my-2">
              <Row k="Plan" v={s.plan ? `${s.plan.name} · ${money(Number(s.plan.priceMonthly), s.plan.currency)}/month` : "—"} />
              <Row k="Status" v={acc.label} />
              <Row k="Trial ends" v={fmtWhen(s.trialEndsAt)} />
              <Row k="Paid until" v={fmtWhen(s.subscriptionEndsAt)} />
            </div>
            {can(me, "studios.edit") && !s.deletedAt && (
              <div className="mt-4 pt-4 border-t border-slate-700/60">
                <p className="text-xs text-slate-400 mb-2 flex items-center gap-1.5"><CalendarClock className="w-3.5 h-3.5" />Give extra trial days (from today, or from the current trial end if later)</p>
                <div className="flex gap-2">
                  <select value={trialDays} onChange={e => setTrialDays(e.target.value)} className={cn(inp, "w-32")}>
                    {["3", "7", "14", "30"].map(n => <option key={n} value={n}>{n} days</option>)}
                  </select>
                  <Btn variant="ghost" loading={busy === "trial"} onClick={() => {
                    const base = Math.max(Date.now(), s.trialEndsAt ? new Date(s.trialEndsAt).getTime() : 0);
                    const until = new Date(base + Number(trialDays) * 864e5).toISOString();
                    act("trial", () => fetch(`${API}/admin/studios/${id}`, { method: "PATCH", headers: H(), body: JSON.stringify({ trialEndsAt: until, subscriptionStatus: s.subscriptionStatus === "active" ? undefined : "trialing" }) }), `Trial extended to ${fmtWhen(until)}.`);
                  }}>Extend trial</Btn>
                </div>
                {/* Free use for a set time: the studio gets the chosen plan without paying, until the day shown. */}
                <p className="text-xs text-slate-400 mt-4 mb-2 flex items-center gap-1.5"><CalendarClock className="w-3.5 h-3.5" />Free access, no payment: choose a plan and how long. It starts now and ends by itself.</p>
                <div className="flex flex-wrap gap-2 items-center">
                  <select value={planPick || s.planId || s.plan?.id || ""} onChange={e => setPlanPick(e.target.value)} className={cn(inp, "w-40")} aria-label="Plan for free access">
                    <option value="" disabled>Plan…</option>
                    {plans.map(p => <option key={p.id} value={p.id}>{p.name}{p.isActive ? "" : " (off)"}</option>)}
                  </select>
                  <select value={freeDays} onChange={e => setFreeDays(e.target.value)} className={cn(inp, "w-36")} aria-label="How long">
                    {[["30", "1 month"], ["60", "2 months"], ["90", "3 months"], ["180", "6 months"], ["365", "1 year"], ["custom", "Other…"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                  {freeDays === "custom" && <input type="number" min={1} max={3650} value={freeCustom} onChange={e => setFreeCustom(e.target.value)} placeholder="Days" aria-label="Number of days" className={cn(inp, "w-24")} />}
                  <Btn variant="ghost" loading={busy === "free"} onClick={() => {
                    const days = Number(freeDays === "custom" ? freeCustom : freeDays);
                    const plan = planPick || s.planId || s.plan?.id;
                    if (!plan) { setMsgAt("free"); setMsg({ error: "Choose a plan first." }); return; }
                    if (!Number.isFinite(days) || days < 1 || days > 3650) { setMsgAt("free"); setMsg({ error: "Type the number of days (1 to 3650)." }); return; }
                    const until = new Date(Date.now() + days * 864e5).toISOString();
                    act("free", () => fetch(`${API}/admin/studios/${id}`, { method: "PATCH", headers: H(), body: JSON.stringify({ planId: plan, subscriptionEndsAt: until }) }), `Free access until ${fmtWhen(until)}.`);
                  }}>Give free access</Btn>
                </div>
                <p className="text-xs text-slate-400 mt-4 mb-2">Plan and Paid until (e.g. paid in cash or by bank). Studios get it at once.</p>
                <div className="flex flex-wrap gap-2">
                  <select value={planPick || s.planId || s.plan?.id || ""} onChange={e => setPlanPick(e.target.value)} className={cn(inp, "w-40")} aria-label="Plan">
                    <option value="" disabled>Plan…</option>
                    {plans.map(p => <option key={p.id} value={p.id}>{p.name}{p.isActive ? "" : " (off)"}</option>)}
                  </select>
                  <input type="date" value={paidUntil || (s.subscriptionEndsAt ? s.subscriptionEndsAt.slice(0, 10) : "")} onChange={e => setPaidUntil(e.target.value)} className={cn(inp, "w-40")} aria-label="Paid until" />
                  <Btn variant="ghost" loading={busy === "plan"} onClick={() => {
                    const body: Record<string, string> = {};
                    if (planPick && planPick !== (s.planId || s.plan?.id)) body.planId = planPick;
                    if (paidUntil) body.subscriptionEndsAt = new Date(`${paidUntil}T23:59:00+06:00`).toISOString();
                    if (!Object.keys(body).length) return;
                    act("plan", () => fetch(`${API}/admin/studios/${id}`, { method: "PATCH", headers: H(), body: JSON.stringify(body) }), "Plan saved.");
                  }}>Save plan</Btn>
                </div>
              </div>
            )}
          </Panel>
          {d.sitePhotos && (() => {
            const sp = d.sitePhotos;
            const planText = sp.plan === null ? `on trial: the Professional plan's, ${sp.limit.toLocaleString()}` : sp.plan === 0 ? "no limit" : sp.plan.toLocaleString();
            const save = (v: number | null) => act(v === null ? "photos-plan" : "photos", () => fetch(`${API}/admin/studios/${id}`, { method: "PATCH", headers: H(), body: JSON.stringify({ sitePhotoLimit: v }) }), v === null ? "Website photos: back to the plan's limit." : `Website photos: ${v === 0 ? "no limit" : v.toLocaleString()} for this studio.`);
            return (
              <Panel title="Website photos">
                <div className="divide-y divide-slate-700/60 -my-2">
                  <Row k="Kept now" v={`${sp.kept.toLocaleString()} of ${sp.limit.toLocaleString()}`} />
                  <Row k="Limit comes from" v={sp.from === "studio" ? `This studio (${sp.own === 0 ? "no limit" : sp.own?.toLocaleString()})` : `The plan (${planText})`} />
                </div>
                {can(me, "studios.edit") && !s.deletedAt && (
                  <div className="mt-4 pt-4 border-t border-slate-700/60">
                    <p className="text-xs text-slate-400 mb-2 flex items-center gap-1.5"><Images className="w-3.5 h-3.5" />A different limit for this studio only (0 = no limit, at most {sp.hardMax.toLocaleString()}). Photos already on the site stay.</p>
                    <div className="flex flex-wrap gap-2">
                      <input type="number" min={0} max={sp.hardMax} step={1} inputMode="numeric" placeholder={sp.own === null ? "Plan's" : String(sp.own)} value={photoLimit} onChange={e => setPhotoLimit(e.target.value)} className={cn(inp, "w-32")} aria-label="Website photos for this studio" />
                      <Btn variant="ghost" loading={busy === "photos"} onClick={() => {
                        const n = Number(photoLimit);
                        if (photoLimit.trim() === "" || !Number.isInteger(n) || n < 0 || n > sp.hardMax) { setMsgAt("photos"); setMsg({ error: `Website photos: a whole number from 0 (no limit) to ${sp.hardMax.toLocaleString()}.` }); return; }
                        save(n); setPhotoLimit("");
                      }}>Save limit</Btn>
                      {sp.own !== null && <Btn variant="ghost" loading={busy === "photos-plan"} onClick={() => save(null)}>Use the plan&apos;s</Btn>}
                    </div>
                    {msgAt.startsWith("photos") && <div className="mt-3"><Msg {...msg} /></div>}
                  </div>
                )}
              </Panel>
            );
          })()}
        </div>
      )}

      {tab === "users" && (
        <Panel>
          <div className="-m-5 divide-y divide-slate-700/60">
            {d.users.map(u => (
              <div key={u.id} className="flex items-center gap-3 px-5 py-3">
                <span className="w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center text-xs font-bold text-white flex-shrink-0">{u.firstName?.[0]?.toUpperCase()}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-white truncate">{`${u.firstName} ${u.lastName ?? ""}`.trim()}{!u.isActive && <span className="ml-2 text-[10px] text-red-300">OFF</span>}</p>
                  <p className="text-xs text-slate-400 truncate">{u.email}{u.phone ? ` · ${u.phone}` : ""}</p>
                </div>
                <span className="text-xs text-slate-400 hidden sm:block">last sign-in {fmtWhen(u.lastLoginAt)}</span>
                <span className="text-[11px] px-2 py-0.5 rounded-full border border-slate-600 text-slate-300 capitalize">{u.isOwner ? "Owner" : u.role}{u.memberType === "freelancer" ? " · freelancer" : ""}</span>
              </div>
            ))}
          </div>
        </Panel>
      )}

      {tab === "payments" && (
        <Panel>
          <Lines<PlanPay> id={id} part="payments" what="The plan payments" none="No plan payments yet." gen={gen}>{rows => (
            <div className="-mx-5 -mt-5 divide-y divide-slate-700/60">
              {rows.map(p => (
                <div key={p.id} className="flex items-center gap-3 px-5 py-3">
                  <CreditCard className="w-4 h-4 text-slate-500" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-white">{money(p.total, p.currency)} <span className="text-xs text-slate-400 capitalize">· {p.paymentMethod}</span></p>
                    <p className="text-xs text-slate-500 truncate">{fmtWhen(p.paidAt ?? p.createdAt)}{p.paymentReference ? ` · TrxID ${p.paymentReference}` : ""}</p>
                  </div>
                  <span className={cn("text-[11px] px-2 py-0.5 rounded-full border",
                    p.status === "paid" ? "border-emerald-700 text-emerald-300 bg-emerald-900/30" : p.status === "sent" ? "border-amber-700 text-amber-300 bg-amber-900/30" : "border-slate-600 text-slate-400")}>
                    {p.status === "paid" ? "Approved" : p.status === "sent" ? "Waiting" : "Rejected"}
                  </span>
                </div>
              ))}
            </div>
          )}</Lines>
          {d.money.pendingRequests > 0 && <Link href="/admin/billing" className="block mt-6 text-xs font-semibold text-indigo-300 hover:text-indigo-200">Review waiting payments →</Link>}
        </Panel>
      )}

      {tab === "support" && (
        <Panel>
          <Lines<Ticket> id={id} part="tickets" what="The support tickets" none="No support tickets." gen={gen}>{rows => (
            <div className="-mx-5 -mt-5 divide-y divide-slate-700/60">
              {rows.map(t => (
                <Link key={t.id} href={`/admin/support?ticket=${t.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-700/30">
                  <LifeBuoy className="w-4 h-4 text-slate-500" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-white truncate">{t.subject}</p>
                    <p className="text-xs text-slate-500">{t.ticketNumber} · {t.category} · {t.priority} · updated {fmtWhen(t.updatedAt)}</p>
                  </div>
                  <span className="text-[11px] px-2 py-0.5 rounded-full border border-slate-600 text-slate-300 capitalize">{t.status.replace(/_/g, " ")}</span>
                </Link>
              ))}
            </div>
          )}</Lines>
        </Panel>
      )}

      {tab === "activity" && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Panel title="What our team did" sub="From the StuPanel activity log">
            <Lines<TeamLine> id={id} part="team-log" what="What our team did" none="Nothing yet." gen={gen}>{rows => (
              <ul className="space-y-2.5">
                {rows.map(l => (
                  <li key={l.id} className="text-xs">
                    <p className="text-slate-200">{plainAction(l.action)}</p>
                    <p className="text-slate-500">{l.actorEmail ?? "System"} · {fmtWhen(l.createdAt)}{l.reason ? ` · “${l.reason}”` : ""}</p>
                  </li>
                ))}
              </ul>
            )}</Lines>
          </Panel>
          <Panel title="Inside the studio" sub="Changes the studio made">
            <Lines<StudioLine> id={id} part="studio-log" what="What the studio did" none="Nothing yet." gen={gen}>{rows => (
              <ul className="space-y-2.5">
                {rows.map(l => (
                  <li key={l.id} className="text-xs">
                    <p className="text-slate-200">{l.description || `${l.action} ${l.entityType ?? ""}`}</p>
                    <p className="text-slate-500">{fmtWhen(l.createdAt)}</p>
                  </li>
                ))}
              </ul>
            )}</Lines>
          </Panel>
        </div>
      )}

      <p className="text-[11px] text-slate-600 flex items-center gap-1"><Users className="w-3 h-3" />Health = recent sign-ins (40) + programs added in the last 30 days (30) + paying (30).</p>
    </div>
  );
}
