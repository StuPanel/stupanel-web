"use client";

/**
 * Super Admin home, second half (Faisal 4-DEC-2026): what to look at every day beyond money and health.
 * Six parts, in the order they matter: studios with a problem → heavy use → paying studios gone quiet →
 * new studios that got stuck → how much StuPanel is used → what the admin team did.
 * A part with nothing to show is one calm line, so the page stays short on a good day.
 * Numbers come from GET /admin/watch; asked again every two minutes.
 */
import { plainAction } from "../_components/admin-action";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity, AlertTriangle, Bug, CheckCircle2, Gauge, HardDrive, KeyRound, Mail, ScanFace, ShieldCheck, Sprout, TrendingDown, Zap,
} from "lucide-react";
import { API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";

type S = { id: string | null; name: string };
type Watch = {
  checkedAt: string;
  problems: {
    count: number; errorsTotal: number;
    errors: (S & { count: number; last: { method: string; path: string; message: string | null; at: string } | null })[];
    emailsFailed: (S & { count: number })[]; loginsFailed: (S & { count: number })[]; stuck: (S & { count: number })[];
  };
  heavy: {
    limits: { id: string; name: string; plan: string | null; what: string; used: number; max: number; pct: number }[];
    storageTop: { id: string; name: string; mb: number }[];
    creditsLow: (S & { left: number })[];
    spikes: (S & { what: string; today: number; usual: number })[];
  };
  money: { quietPaying: { id: string; name: string; days: number | null }[] };
  fresh: { stuck: { id: string; name: string; days: number; lastSeen: number | null }[]; trialsEnding: { id: string; name: string; daysLeft: number; programs: number; clients: number }[] };
  usage: {
    studios: { total: number; today: number; week: number; month: number };
    features: { label: string; studios: number; items: number }[];
    sitesLive: number; quoteViews24h: number; guestSearches24h: number; siteViews: number;
  };
  security: {
    adminActions24h: number; latest: { by: string; action: string; studio: string | null; at: string }[];
    visits: (S & { by: string; mode: string; reason: string | null; at: string; open: boolean; changes: number; emergency: boolean })[];
    dbMb: number | null; storageMb: number;
  };
};

const token = () => (typeof window !== "undefined" ? sessionStorage.getItem("admin_token") ?? "" : "");
const card = "bg-slate-800 border border-slate-700 rounded-xl";
const focus = "outline-none focus-visible:ring-2 focus-visible:ring-indigo-400";
const clock = (d: string) => new Intl.DateTimeFormat("en-GB", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Dhaka" }).format(new Date(d));
const size = (mb: number) => (mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${Math.round(mb)} MB`);
const n = (v: number) => v.toLocaleString("en-IN");

function Part({ icon: Icon, title, note, tone = "plain", children }: {
  icon: React.ComponentType<{ className?: string }>; title: string; note: string; tone?: "plain" | "bad" | "warn" | "good"; children?: React.ReactNode;
}) {
  const ring = tone === "bad" ? "bg-rose-500/20 text-rose-200" : tone === "warn" ? "bg-amber-500/15 text-amber-200" : tone === "good" ? "bg-emerald-500/15 text-emerald-300" : "bg-slate-700 text-slate-200";
  return (
    <section className={cn(card, "min-w-0 flex flex-col")}>
      <div className="px-5 pt-4 pb-3 flex items-center gap-3">
        <span className={cn("w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0", ring)}><Icon className="w-[18px] h-[18px]" /></span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold text-white leading-tight">{title}</h2>
          <p className="text-sm text-slate-400 truncate">{note}</p>
        </div>
      </div>
      {children && <div className="border-t border-slate-700/70">{children}</div>}
    </section>
  );
}

/** One line: what it is about, the studio, a number on the right. */
function Line({ href, title, sub, right, tone }: { href?: string | null; title: string; sub?: string; right?: React.ReactNode; tone?: "bad" | "warn" }) {
  const body = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-white truncate">{title}</span>
        {sub && <span className="block text-[13px] text-slate-400 truncate">{sub}</span>}
      </span>
      {right != null && <span className={cn("text-sm font-semibold tabular-nums flex-shrink-0", tone === "bad" ? "text-rose-300" : tone === "warn" ? "text-amber-300" : "text-slate-200")}>{right}</span>}
    </>
  );
  const cls = "flex items-center gap-3 px-5 py-2.5 min-h-12";
  return href ? <Link href={href} className={cn(cls, "hover:bg-slate-700/40 transition-colors", focus)}>{body}</Link> : <div className={cls}>{body}</div>;
}
const Sub = ({ children }: { children: React.ReactNode }) => <p className="px-5 pt-3 pb-1 text-xs font-semibold text-slate-400">{children}</p>;
const studioHref = (id: string | null) => (id ? `/admin/studios/${id}` : null);

export function Watch() {
  const [w, setW] = useState<Watch | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`${API}/admin/watch`, { headers: { Authorization: `Bearer ${token()}` } });
      if (!r.ok) throw new Error();
      setW(await r.json()); setFailed(false);
    } catch { setFailed(true); }
  }, []);
  useEffect(() => {
    const first = setTimeout(() => void load(), 0);
    const t = setInterval(() => { if (document.visibilityState === "visible") void load(); }, 120_000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [load]);

  if (!w) return failed ? <p className={cn(card, "px-5 py-4 text-sm text-slate-400")}>The daily watch did not load. It tries again in two minutes.</p>
    : <div className={cn(card, "h-40 animate-pulse motion-reduce:animate-none")} aria-hidden />;

  const p = w.problems, h = w.heavy, u = w.usage, sec = w.security;
  const heavyCount = h.limits.length + h.creditsLow.length + h.spikes.length;
  const freshCount = w.fresh.stuck.length + w.fresh.trialsEnding.length;

  return (
    <div className="space-y-5">
      <div className="flex items-baseline justify-between gap-3 flex-wrap pt-2">
        <h2 className="text-lg font-bold text-white">Daily watch</h2>
        <p className="text-sm text-slate-400">Last 24 hours unless it says otherwise · checked at {clock(w.checkedAt)}</p>
      </div>

      <div className="grid gap-5 xl:grid-cols-2 xl:items-start">
        {/* 1 — Studios with a problem */}
        <Part icon={p.count ? AlertTriangle : CheckCircle2} tone={p.errors.length ? "bad" : p.count ? "warn" : "good"} title="Studios with a problem"
          note={p.count ? `${p.errorsTotal ? `${n(p.errorsTotal)} crash${p.errorsTotal === 1 ? "" : "es"}` : "No crashes"} · ${p.emailsFailed.length + p.loginsFailed.length + p.stuck.length} other thing${p.emailsFailed.length + p.loginsFailed.length + p.stuck.length === 1 ? "" : "s"} to look at` : "No crashes, no failed emails, nothing stuck"}>
          {p.count > 0 && (
            <div className="pb-2">
              {p.errors.length > 0 && <Sub><Bug className="w-3.5 h-3.5 inline -mt-0.5 mr-1" />Something crashed for them</Sub>}
              {p.errors.map((e, i) => <Line key={`e${i}`} href={studioHref(e.id)} tone="bad" title={e.name} right={`${e.count}×`}
                sub={e.last ? `${e.last.method} ${e.last.path} — ${e.last.message ?? "error"} · ${clock(e.last.at)}` : undefined} />)}
              {p.emailsFailed.length > 0 && <Sub><Mail className="w-3.5 h-3.5 inline -mt-0.5 mr-1" />Emails that did not arrive</Sub>}
              {p.emailsFailed.map((e, i) => <Line key={`m${i}`} href={studioHref(e.id)} tone="warn" title={e.name} right={`${e.count} failed`} />)}
              {p.loginsFailed.length > 0 && <Sub><KeyRound className="w-3.5 h-3.5 inline -mt-0.5 mr-1" />Many wrong sign-ins</Sub>}
              {p.loginsFailed.map((e, i) => <Line key={`l${i}`} href={studioHref(e.id)} tone="warn" title={e.name} sub="Someone cannot get in, or someone is trying passwords" right={`${e.count}×`} />)}
              {p.stuck.length > 0 && <Sub><ScanFace className="w-3.5 h-3.5 inline -mt-0.5 mr-1" />Face Search photos stuck for 30 minutes or more</Sub>}
              {p.stuck.map((e, i) => <Line key={`s${i}`} href={studioHref(e.id)} tone="warn" title={e.name} right={`${n(e.count)} photos`} />)}
            </div>
          )}
        </Part>

        {/* 2 — Heavy use */}
        <Part icon={Gauge} tone={h.spikes.length ? "warn" : heavyCount ? "plain" : "good"} title="Heavy use"
          note={heavyCount ? `${h.limits.length} near a plan limit · ${h.creditsLow.length} low on credits · ${h.spikes.length} unusual` : "Nobody is near a limit or using far more than usual"}>
          {(heavyCount > 0 || h.storageTop.length > 0) && (
            <div className="pb-2">
              {h.spikes.length > 0 && <Sub><Zap className="w-3.5 h-3.5 inline -mt-0.5 mr-1" />Far more than their usual day</Sub>}
              {h.spikes.map((x, i) => <Line key={`k${i}`} href={studioHref(x.id)} tone="warn" title={x.name} sub={`Usually about ${x.usual} ${x.what} a day`} right={`${n(x.today)} ${x.what} today`} />)}
              {h.limits.length > 0 && <Sub>At 80% of a plan limit or more — may want a bigger plan</Sub>}
              {h.limits.map((x, i) => <Line key={`p${i}`} href={studioHref(x.id)} tone={x.pct >= 100 ? "bad" : "warn"} title={x.name} sub={`${x.what} · ${x.plan ?? "plan"}`} right={`${n(x.used)} of ${n(x.max)} · ${x.pct}%`} />)}
              {h.creditsLow.length > 0 && <Sub>Face Search credits almost gone</Sub>}
              {h.creditsLow.map((x, i) => <Line key={`c${i}`} href={studioHref(x.id)} tone="warn" title={x.name} right={`${n(x.left)} left`} />)}
              {h.storageTop.length > 0 && <Sub><HardDrive className="w-3.5 h-3.5 inline -mt-0.5 mr-1" />Most storage used</Sub>}
              {h.storageTop.map((x, i) => <Line key={`g${i}`} href={studioHref(x.id)} title={x.name} right={size(x.mb)} />)}
            </div>
          )}
        </Part>

        {/* 3 — Paying studios gone quiet */}
        <Part icon={TrendingDown} tone={w.money.quietPaying.length ? "warn" : "good"} title="Paying studios gone quiet"
          note={w.money.quietPaying.length ? `${w.money.quietPaying.length} have not opened StuPanel for 14 days or more — worth a call` : "Every paying studio used StuPanel in the last 14 days"}>
          {w.money.quietPaying.length > 0 && <div className="py-1">{w.money.quietPaying.map((x, i) => <Line key={i} href={studioHref(x.id)} tone="warn" title={x.name} right={x.days === null ? "Never opened" : `${x.days} days`} />)}</div>}
        </Part>

        {/* 4 — New studios */}
        <Part icon={Sprout} tone={freshCount ? "warn" : "good"} title="New studios"
          note={freshCount ? `${w.fresh.stuck.length} joined but added nothing · ${w.fresh.trialsEnding.length} trial${w.fresh.trialsEnding.length === 1 ? "" : "s"} ending` : "No new studio is stuck, no trial ends in 3 days"}>
          {freshCount > 0 && (
            <div className="pb-2">
              {w.fresh.stuck.length > 0 && <Sub>Joined in the last 30 days, no client or program yet — may need help to start</Sub>}
              {w.fresh.stuck.map((x, i) => <Line key={`n${i}`} href={studioHref(x.id)} tone="warn" title={x.name} sub={x.lastSeen === null ? "Never opened after signing up" : x.lastSeen === 0 ? "Opened today" : `Last opened ${x.lastSeen} day${x.lastSeen === 1 ? "" : "s"} ago`} right={x.days === 0 ? "Joined today" : `Joined ${x.days}d ago`} />)}
              {w.fresh.trialsEnding.length > 0 && <Sub>Trial ends in 3 days or less</Sub>}
              {w.fresh.trialsEnding.map((x, i) => <Line key={`t${i}`} href={studioHref(x.id)} title={x.name} sub={`${x.programs} program${x.programs === 1 ? "" : "s"} · ${x.clients} client${x.clients === 1 ? "" : "s"} so far`} right={x.daysLeft === 0 ? "Ends today" : `${x.daysLeft}d left`} />)}
            </div>
          )}
        </Part>

        {/* 5 — How much StuPanel is used */}
        <Part icon={Activity} title="How much StuPanel is used" note={`${u.studios.today} of ${u.studios.total} studios opened it today · ${u.studios.week} this week · ${u.studios.month} in 30 days`}>
          <div className="px-5 py-4">
            <p className="text-xs font-semibold text-slate-400 mb-2">Used in the last 30 days — studios using it, and how many were made</p>
            <ul className="space-y-2">
              {u.features.map(f => (
                <li key={f.label} className="flex items-center gap-3 text-sm">
                  <span className="w-40 flex-shrink-0 text-slate-200 truncate">{f.label}</span>
                  <span className="flex-1 h-2 rounded-full bg-slate-700 overflow-hidden" aria-hidden><span className="block h-full rounded-full bg-indigo-400" style={{ width: `${u.studios.total ? Math.round((f.studios / u.studios.total) * 100) : 0}%` }} /></span>
                  <span className="w-28 text-right tabular-nums text-slate-300 flex-shrink-0">{f.studios} studio{f.studios === 1 ? "" : "s"} · {n(f.items)}</span>
                </li>
              ))}
            </ul>
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 pt-4 border-t border-slate-700/70">
              {[["Websites live", u.sitesLive], ["Website views, today and yesterday", u.siteViews], ["Quotes opened by clients", u.quoteViews24h], ["Guests who searched their face", u.guestSearches24h]].map(([k, v]) => (
                <div key={k as string}><dd className="text-xl font-bold text-white tabular-nums">{n(v as number)}</dd><dt className="text-xs text-slate-400 leading-snug">{k}</dt></div>
              ))}
            </dl>
          </div>
        </Part>

        {/* 6 — Security and system */}
        <Part icon={ShieldCheck} tone={sec.visits.some(v => v.emergency) ? "warn" : "plain"} title="Admin team and system"
          note={`${sec.adminActions24h} admin change${sec.adminActions24h === 1 ? "" : "s"} · ${sec.visits.length} studio visit${sec.visits.length === 1 ? "" : "s"} · database ${sec.dbMb == null ? "size unknown" : size(sec.dbMb)} · files ${size(sec.storageMb)}`}>
          {(sec.visits.length > 0 || sec.latest.length > 0) && (
            <div className="pb-2">
              {sec.visits.length > 0 && <Sub>Studios opened by the team (Log in as studio)</Sub>}
              {sec.visits.map((v, i) => <Line key={`v${i}`} href={studioHref(v.id)} tone={v.emergency ? "bad" : undefined} title={`${v.name} — ${v.by}`}
                sub={`${v.emergency ? "EMERGENCY · " : ""}${v.mode === "view" ? "only looked" : "could change things"}${v.reason ? ` · ${v.reason}` : ""}`} right={`${v.open ? "in now" : clock(v.at)} · ${v.changes} change${v.changes === 1 ? "" : "s"}`} />)}
              {sec.latest.length > 0 && <Sub>Latest changes made in the admin panel</Sub>}
              {sec.latest.map((a, i) => <Line key={`a${i}`} href="/admin/audit-logs" title={plainAction(a.action)} sub={`${a.by}${a.studio ? ` · ${a.studio}` : ""}`} right={clock(a.at)} />)}
            </div>
          )}
        </Part>
      </div>
    </div>
  );
}
