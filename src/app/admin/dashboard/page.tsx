"use client";

/**
 * Super Admin home (Faisal 2-DEC-2026): one look answers "is anything wrong, and what waits for me?".
 * Order on the page: system status → what needs the team → money → studios → latest events.
 * All numbers come from GET /admin/home; the page asks again every minute.
 * Under it: the daily watch (./watch.tsx) — studio problems, heavy use, quiet payers, new studios, usage, admin team.
 */

import { AdminAppHint } from "../_components/admin-app";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle, ArrowDownRight, ArrowUpRight, Building2, CheckCircle2, ChevronRight, CircleAlert, Clock,
  CreditCard, Database, HardDrive, KeyRound, LifeBuoy, Mail, RefreshCw, Save, Server, ShieldCheck,
} from "lucide-react";
import { API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Watch } from "./watch";

type Check = { ok: boolean };
type Todo = { key: string; level: "urgent" | "soon"; count: number | null; label: string; detail: string; href: string };
type StudioState = "paid" | "trial" | "ending" | "expired" | "suspended";
type Studio = {
  id: string; name: string; slug: string; logoUrl: string | null; plan: string | null; state: StudioState; free: boolean;
  daysLeft: number | null; lastActiveAt: string | null; programs30: number; users: number; createdAt: string;
};
type Event = { kind: "studio" | "payment" | "ticket" | "storage"; text: string; at: string; href: string };
type Home = {
  checkedAt: string;
  health: {
    ok: boolean; problems: string[];
    api: Check & { uptimeMinutes: number; version: string | null };
    database: Check & { pingMs: number };
    email: Check & { sent24h: number; failed24h: number };
    backup: Check & { at: string | null; hoursAgo: number | null };
    logins: Check & { failed24h: number };
  };
  todo: Todo[];
  kpi: {
    mrr: number; incomeMonth: number; incomeLastMonth: number; paying: number; free: number; trial: number; ending: number;
    expired: number; suspended: number; total: number; newThisMonth: number; activeToday: number; programsMonth: number;
  };
  income: { key: string; label: string; total: number }[];
  studios: Studio[];
  activity: Event[];
};

const token = () => (typeof window !== "undefined" ? sessionStorage.getItem("admin_token") ?? "" : "");
const tk = (n: number) => `৳${Math.round(n).toLocaleString("en-IN")}`;
const clock = (d: string) => new Intl.DateTimeFormat("en-GB", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Dhaka" }).format(new Date(d));
const DAY = 864e5;
const QUIET_DAYS = 14;

function ago(d: string | null) {
  if (!d) return "Never";
  const min = Math.floor((Date.now() - +new Date(d)) / 60000);
  if (min < 1) return "Just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ago`;
  const days = Math.floor(h / 24);
  if (days === 1) return "Yesterday";
  if (days < 60) return `${days} days ago`;
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(new Date(d));
}
const isQuiet = (s: Studio) => (s.state === "paid" || s.state === "trial") && (!s.lastActiveAt || Date.now() - +new Date(s.lastActiveAt) > QUIET_DAYS * DAY);

/** One name and one colour for each studio state, used by the bar, its legend and the table. */
const STATES = [
  { key: "paying", label: "Paying", bar: "bg-emerald-400", pill: "bg-emerald-500/15 text-emerald-300" },
  { key: "free", label: "Free access", bar: "bg-sky-400", pill: "bg-sky-500/15 text-sky-300" },
  { key: "trial", label: "On trial", bar: "bg-indigo-400", pill: "bg-indigo-500/20 text-indigo-200" },
  { key: "ending", label: "Grace days", bar: "bg-amber-400", pill: "bg-amber-500/15 text-amber-300" },
  { key: "expired", label: "Locked", bar: "bg-rose-400", pill: "bg-rose-500/15 text-rose-300" },
  { key: "suspended", label: "Suspended", bar: "bg-slate-500", pill: "bg-slate-600/40 text-slate-300" },
] as const;
type StateKey = (typeof STATES)[number]["key"];
const stateOf = (s: Studio): StateKey => (s.state === "suspended" ? "suspended" : s.free ? "free" : s.state === "paid" ? "paying" : s.state);

function daysText(s: Studio) {
  if (s.state === "suspended") return "";
  if (s.state === "expired") return "View only";
  if (s.daysLeft === null) return "";
  if (s.state === "ending") return s.daysLeft <= 0 ? "Locks today" : `Locks in ${s.daysLeft} day${s.daysLeft > 1 ? "s" : ""}`;
  if (s.daysLeft <= 0) return "Ends today";
  return `${s.daysLeft} day${s.daysLeft > 1 ? "s" : ""} left`;
}

/** Plan, trial or free access runs out within a week, or the studio is already in its grace days. */
const endsSoon = (s: Studio) => s.state === "ending" || (s.state !== "expired" && s.state !== "suspended" && s.daysLeft !== null && s.daysLeft <= 7);

const card = "bg-slate-800 border border-slate-700 rounded-xl";
const focus = "outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900";

/* ── System status ───────────────────────────────────────────────────────── */

function HealthItem({ icon: Icon, name, value, ok }: { icon: React.ComponentType<{ className?: string }>; name: string; value: string; ok: boolean }) {
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <span className={cn("w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0", ok ? "bg-slate-700/60 text-slate-300" : "bg-rose-500/20 text-rose-300")}>
        <Icon className="w-4 h-4" />
      </span>
      <div className="min-w-0">
        <p className="text-xs text-slate-400 leading-snug">{name}</p>
        <p className={cn("text-sm font-medium leading-snug mt-0.5", ok ? "text-slate-100" : "text-rose-300")}>
          {!ok && <span className="sr-only">Problem: </span>}{value}
        </p>
      </div>
    </div>
  );
}

function Status({ h }: { h: Home["health"] }) {
  const n = h.problems.length;
  return (
    <section aria-label="System status" className={cn("rounded-xl border", n ? "bg-rose-950/40 border-rose-500/40" : "bg-emerald-950/30 border-emerald-500/25")}>
      <div className="px-5 pt-5 pb-4 flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3.5 min-w-0">
          <span className={cn("w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0", n ? "bg-rose-500/20 text-rose-300" : "bg-emerald-500/15 text-emerald-300")}>
            {n ? <AlertTriangle className="w-6 h-6" /> : <ShieldCheck className="w-6 h-6" />}
          </span>
          <div>
            <p className="text-lg font-semibold text-white leading-snug">{n ? `${n} problem${n > 1 ? "s" : ""} to look at` : "Everything is working"}</p>
            <p className="text-sm text-slate-300 mt-0.5">
              {n ? h.problems[0] + (n > 1 ? ` and ${n - 1} more` : "") : "Site, database, emails and backup are all fine"}
            </p>
          </div>
        </div>
        <Link href="/admin/system" className={cn("text-sm font-medium text-indigo-300 hover:text-indigo-200 inline-flex items-center gap-1 min-h-11 flex-shrink-0 rounded", focus)}>
          System health<ChevronRight className="w-4 h-4" />
        </Link>
      </div>
      <div className={cn("px-5 py-4 border-t grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-5 gap-y-4", n ? "border-rose-500/25" : "border-emerald-500/15")}>
          <HealthItem icon={Server} name="Site" ok={h.api.ok} value={h.api.uptimeMinutes < 60 ? `Up ${h.api.uptimeMinutes} min` : h.api.uptimeMinutes < 2880 ? `Up ${Math.floor(h.api.uptimeMinutes / 60)} h` : `Up ${Math.floor(h.api.uptimeMinutes / 1440)} days`} />
          <HealthItem icon={Database} name="Database" ok={h.database.ok} value={h.database.ok ? `Fast, ${h.database.pingMs} ms` : `Slow, ${h.database.pingMs} ms`} />
          <HealthItem icon={Mail} name="Emails in 24 hours" ok={h.email.ok} value={h.email.failed24h ? `${h.email.failed24h} failed of ${h.email.sent24h + h.email.failed24h}` : `${h.email.sent24h} sent, 0 failed`} />
          <HealthItem icon={Save} name="Last database copy" ok={h.backup.ok} value={h.backup.hoursAgo === null ? "None found" : h.backup.hoursAgo < 1 ? "Less than 1 h ago" : `${h.backup.hoursAgo} h ago`} />
          <HealthItem icon={KeyRound} name="Wrong sign-ins in 24 hours" ok={h.logins.ok} value={`${h.logins.failed24h}`} />
      </div>
    </section>
  );
}

/* ── What needs the team ─────────────────────────────────────────────────── */

function NeedsYou({ todo }: { todo: Todo[] }) {
  const urgent = todo.filter(t => t.level === "urgent").length;
  return (
    <section className={cn(card, "flex flex-col min-w-0")}>
      <div className="px-5 pt-4 pb-3 border-b border-slate-700/70 flex items-baseline justify-between gap-x-3 gap-y-0.5 flex-wrap">
        <h2 className="text-base font-semibold text-white">Needs you</h2>
        <p className="text-sm text-slate-400">{todo.length ? `${urgent} for today, ${todo.length - urgent} for this week` : "Nothing waiting"}</p>
      </div>
      {todo.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-12">
          <CheckCircle2 className="w-9 h-9 text-emerald-400" />
          <p className="text-white font-medium mt-3">You are all caught up</p>
          <p className="text-sm text-slate-400 mt-1 max-w-xs">No payments to check, no tickets waiting and no plan is about to end.</p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-700/60">
          {todo.map(t => {
            const now = t.level === "urgent";
            return (
              <li key={t.key}>
                <Link href={t.href} className={cn("flex items-center gap-3.5 px-5 py-3 min-h-16 hover:bg-slate-700/40 transition-colors", focus, "focus-visible:ring-offset-0")}>
                  <span className={cn("w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 text-base font-bold tabular-nums", now ? "bg-rose-500/20 text-rose-200" : "bg-amber-500/15 text-amber-200")}>
                    {t.count ?? <CircleAlert className="w-5 h-5" />}
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-medium text-white">{t.label}</span>
                    <span className="block text-sm text-slate-400 truncate">{t.detail}</span>
                  </span>
                  <span className={cn("text-xs font-medium px-2 py-1 rounded-md flex-shrink-0", now ? "bg-rose-500/15 text-rose-300" : "bg-slate-700 text-slate-300")}>{now ? "Today" : "This week"}</span>
                  <ChevronRight className="w-4 h-4 text-slate-500 flex-shrink-0" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/* ── Money ───────────────────────────────────────────────────────────────── */

function Money({ kpi, income }: { kpi: Home["kpi"]; income: Home["income"] }) {
  const top = Math.max(1, ...income.map(m => m.total));
  const diff = kpi.incomeMonth - kpi.incomeLastMonth;
  const thisKey = income[income.length - 1]?.key;
  return (
    <section className={cn(card, "p-5 flex flex-col min-w-0")}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm text-slate-400">Income every month from plans</h2>
          <p className="text-3xl font-bold text-white tabular-nums mt-1">{tk(kpi.mrr)}</p>
        </div>
        <Link href="/admin/revenue" className={cn("text-sm font-medium text-indigo-300 hover:text-indigo-200 inline-flex items-center gap-1 rounded min-h-11 -mt-2.5", focus)}>
          Income<ChevronRight className="w-4 h-4" />
        </Link>
      </div>
      <div className="mt-4 flex items-baseline gap-2 flex-wrap">
        <p className="text-sm text-slate-300">Received this month <span className="font-semibold text-white tabular-nums">{tk(kpi.incomeMonth)}</span></p>
        {diff !== 0 && (
          <p className={cn("text-sm inline-flex items-center gap-0.5", diff > 0 ? "text-emerald-300" : "text-amber-300")}>
            {diff > 0 ? <ArrowUpRight className="w-4 h-4" /> : <ArrowDownRight className="w-4 h-4" />}
            {tk(Math.abs(diff))} {diff > 0 ? "more" : "less"} than last month
          </p>
        )}
      </div>
      <figure className="mt-5 flex-1 flex flex-col" aria-label={`Plan income for the last 6 months: ${income.map(m => `${m.label} ${tk(m.total)}`).join(", ")}`}>
        <div className="flex items-end gap-2 sm:gap-3 flex-1 min-h-36" aria-hidden="true">
          {income.map(m => (
            <div key={m.key} className="flex-1 h-full flex flex-col justify-end items-center gap-1.5 min-w-0">
              <span className={cn("text-xs tabular-nums", m.key === thisKey ? "text-white font-medium" : "text-slate-400")}>{m.total ? tk(m.total) : "–"}</span>
              <div className={cn("w-full max-w-14 rounded-t-md", m.key === thisKey ? "bg-indigo-400" : "bg-slate-600")} style={{ height: `${Math.max(3, (m.total / top) * 100)}%` }} />
            </div>
          ))}
        </div>
        <div className="flex gap-2 sm:gap-3 mt-2 border-t border-slate-700 pt-2" aria-hidden="true">
          {income.map(m => <span key={m.key} className={cn("flex-1 text-center text-xs", m.key === thisKey ? "text-white font-medium" : "text-slate-400")}>{m.label}</span>)}
        </div>
      </figure>
    </section>
  );
}

/* ── Studios at a glance ─────────────────────────────────────────────────── */

function StudioMix({ kpi }: { kpi: Home["kpi"] }) {
  const counts: Record<StateKey, number> = { paying: kpi.paying, free: kpi.free, trial: kpi.trial, ending: kpi.ending, expired: kpi.expired, suspended: kpi.suspended };
  const shown = STATES.filter(s => counts[s.key] > 0);
  const facts = [
    { label: "Joined this month", value: kpi.newThisMonth },
    { label: "Opened StuPanel today", value: kpi.activeToday },
    { label: "Programs added this month", value: kpi.programsMonth },
  ];
  return (
    <section className={cn(card, "p-5 grid gap-6 lg:grid-cols-[1fr_auto] lg:items-center")}>
      <div className="min-w-0">
        <h2 className="text-base font-semibold text-white">{kpi.total} studio{kpi.total === 1 ? "" : "s"}</h2>
        <div className="flex h-3 rounded-full overflow-hidden bg-slate-700 mt-3 gap-0.5" role="img" aria-label={shown.map(s => `${counts[s.key]} ${s.label}`).join(", ")}>
          {shown.map(s => <div key={s.key} className={cn(s.bar, "min-w-2")} style={{ flexGrow: counts[s.key] }} />)}
        </div>
        <ul className="flex flex-wrap gap-x-5 gap-y-2 mt-3.5">
          {STATES.map(s => (
            <li key={s.key} className={cn("flex items-center gap-2 text-sm", counts[s.key] ? "text-slate-200" : "text-slate-500")}>
              <span className={cn("w-2.5 h-2.5 rounded-sm", s.bar, !counts[s.key] && "opacity-40")} />
              <span className="font-semibold tabular-nums">{counts[s.key]}</span>{s.label}
            </li>
          ))}
        </ul>
      </div>
      <dl className="grid grid-cols-3 gap-4 lg:gap-8 lg:pl-8 lg:border-l border-slate-700">
        {facts.map(f => (
          <div key={f.label}>
            <dd className="text-2xl font-bold text-white tabular-nums">{f.value}</dd>
            <dt className="text-xs sm:text-sm text-slate-400 mt-0.5 leading-snug">{f.label}</dt>
          </div>
        ))}
      </dl>
    </section>
  );
}

/* ── Studio list ─────────────────────────────────────────────────────────── */

const FILTERS = [
  { key: "all", label: "All" },
  { key: "paying", label: "Paying" },
  { key: "trial", label: "On trial" },
  { key: "problem", label: "Ended or locked" },
  { key: "quiet", label: `Quiet ${QUIET_DAYS}+ days` },
] as const;
type Filter = (typeof FILTERS)[number]["key"];

function StatePill({ s }: { s: Studio }) {
  const st = STATES.find(x => x.key === stateOf(s))!;
  return <span className={cn("inline-flex items-center text-xs font-medium px-2 py-1 rounded-md whitespace-nowrap", st.pill)}>{st.label}</span>;
}

function Studios({ studios }: { studios: Studio[] }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [all, setAll] = useState(false);
  const match = useCallback((s: Studio, f: Filter) => {
    if (f === "all") return true;
    if (f === "quiet") return isQuiet(s);
    if (f === "problem") return s.state === "ending" || s.state === "expired" || s.state === "suspended";
    return stateOf(s) === f;
  }, []);
  const rows = useMemo(() => studios.filter(s => match(s, filter)), [studios, filter, match]);
  const visible = all ? rows : rows.slice(0, 8);

  return (
    <section className={card}>
      <div className="px-5 pt-4 pb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-white">Studios, latest active first</h2>
        <Link href="/admin/studios" className={cn("text-sm font-medium text-indigo-300 hover:text-indigo-200 inline-flex items-center gap-1 rounded", focus)}>
          Manage studios<ChevronRight className="w-4 h-4" />
        </Link>
      </div>
      <div className="px-5 pb-3 flex gap-2 overflow-x-auto" role="group" aria-label="Show studios">
        {FILTERS.map(f => {
          const n = studios.filter(s => match(s, f.key)).length;
          const on = filter === f.key;
          return (
            <button key={f.key} type="button" aria-pressed={on} onClick={() => { setFilter(f.key); setAll(false); }}
              className={cn("h-9 px-3 rounded-lg text-sm font-medium whitespace-nowrap transition-colors cursor-pointer", focus,
                on ? "bg-indigo-500 text-white" : "bg-slate-700/60 text-slate-300 hover:bg-slate-700")}>
              {f.label} <span className={cn("tabular-nums", on ? "text-indigo-100" : "text-slate-400")}>{n}</span>
            </button>
          );
        })}
      </div>

      {rows.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-slate-400 border-t border-slate-700/70">No studio matches this.</p>
      ) : (
        <>
          {/* Desktop: table */}
          <div className="hidden md:block border-t border-slate-700/70 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-slate-400">
                  <th scope="col" className="font-medium px-5 py-2.5">Studio</th>
                  <th scope="col" className="font-medium px-3 py-2.5">Status</th>
                  <th scope="col" className="font-medium px-3 py-2.5">Last active</th>
                  <th scope="col" className="font-medium px-5 py-2.5 text-right">Programs in 30 days</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700/60">
                {visible.map(s => (
                  <tr key={s.id} className="hover:bg-slate-700/30 transition-colors">
                    <td className="px-5 py-2.5">
                      <Link href={`/admin/studios/${s.id}`} className={cn("flex items-center gap-3 rounded-lg min-w-0", focus)}>
                        <Logo s={s} />
                        <span className="min-w-0">
                          <span className="block font-medium text-white truncate">{s.name}</span>
                          <span className="block text-xs text-slate-400 truncate">{s.plan ?? "No plan yet"} · {s.users} {s.users === 1 ? "person" : "people"}</span>
                        </span>
                      </Link>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <StatePill s={s} />
                      <span className={cn("block text-xs mt-1", endsSoon(s) ? "text-amber-300" : "text-slate-400")}>{daysText(s) || "\u00a0"}</span>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <span className={isQuiet(s) ? "text-amber-300" : "text-slate-200"}>{ago(s.lastActiveAt)}</span>
                      {isQuiet(s) && <span className="block text-xs mt-1 text-amber-300">Quiet</span>}
                    </td>
                    <td className="px-5 py-2.5 text-right tabular-nums text-slate-200">{s.programs30}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Phone: one block per studio */}
          <ul className="md:hidden divide-y divide-slate-700/60 border-t border-slate-700/70">
            {visible.map(s => (
              <li key={s.id}>
                <Link href={`/admin/studios/${s.id}`} className={cn("flex items-center gap-3 px-5 py-3", focus, "focus-visible:ring-offset-0")}>
                  <Logo s={s} />
                  <span className="flex-1 min-w-0">
                    <span className="flex items-center gap-2">
                      <span className="font-medium text-white truncate">{s.name}</span>
                      <StatePill s={s} />
                    </span>
                    <span className={cn("block text-sm mt-0.5", isQuiet(s) ? "text-amber-300" : "text-slate-400")}>
                      {isQuiet(s) ? "Quiet, last active " : "Active "}{ago(s.lastActiveAt).toLowerCase()}{daysText(s) ? ` · ${daysText(s)}` : ""}
                    </span>
                    <span className="block text-sm text-slate-400">{s.programs30} program{s.programs30 === 1 ? "" : "s"} in 30 days, {s.users} {s.users === 1 ? "person" : "people"}</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-500 flex-shrink-0" />
                </Link>
              </li>
            ))}
          </ul>

          {rows.length > 8 && (
            <div className="border-t border-slate-700/70 p-2">
              <button type="button" onClick={() => setAll(v => !v)} className={cn("w-full h-11 rounded-lg text-sm font-medium text-indigo-300 hover:bg-slate-700/40 cursor-pointer", focus)}>
                {all ? "Show fewer" : `Show all ${rows.length}`}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function Logo({ s }: { s: Studio }) {
  return s.logoUrl
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={s.logoUrl} alt="" width={36} height={36} loading="lazy" className="w-9 h-9 rounded-lg object-cover bg-slate-700 flex-shrink-0" />
    : <span className="w-9 h-9 rounded-lg bg-slate-700 text-slate-200 text-sm font-semibold flex items-center justify-center flex-shrink-0">{s.name.trim()[0]?.toUpperCase() ?? "S"}</span>;
}

/* ── Latest events ───────────────────────────────────────────────────────── */

const EVENT_ICON = { studio: Building2, payment: CreditCard, ticket: LifeBuoy, storage: HardDrive } as const;

function Latest({ events }: { events: Event[] }) {
  return (
    <section className={card}>
      <h2 className="px-5 pt-4 pb-3 text-base font-semibold text-white border-b border-slate-700/70">Latest</h2>
      {events.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-slate-400">Nothing new yet. New studios, payments and tickets show here.</p>
      ) : (
        <ul className="divide-y divide-slate-700/60">
          {events.map((e, i) => {
            const Icon = EVENT_ICON[e.kind] ?? Clock;
            return (
              <li key={i}>
                <Link href={e.href} className={cn("flex items-start gap-3 px-5 py-3 hover:bg-slate-700/40 transition-colors", focus, "focus-visible:ring-offset-0")}>
                  <span className="w-8 h-8 rounded-lg bg-slate-700/70 text-slate-300 flex items-center justify-center flex-shrink-0"><Icon className="w-4 h-4" /></span>
                  <span className="min-w-0">
                    <span className="block text-sm text-slate-100 [overflow-wrap:anywhere]">{e.text}</span>
                    <span className="block text-xs text-slate-400 mt-0.5">{ago(e.at)}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/* ── Page ────────────────────────────────────────────────────────────────── */

function Skeleton() {
  const b = "bg-slate-800 border border-slate-700 rounded-xl animate-pulse motion-reduce:animate-none";
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading">
      <div className={cn(b, "h-24")} />
      <div className="grid gap-5 xl:grid-cols-12"><div className={cn(b, "h-80 xl:col-span-7")} /><div className={cn(b, "h-80 xl:col-span-5")} /></div>
      <div className={cn(b, "h-28")} />
      <div className={cn(b, "h-96")} />
    </div>
  );
}

export default function AdminDashboard() {
  const router = useRouter();
  const [data, setData] = useState<Home | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`${API}/admin/home`, { headers: { Authorization: `Bearer ${token()}` } });
      if (r.status === 401) { router.replace("/admin/login"); return; }
      if (!r.ok) throw new Error(r.status === 403 ? "Your role cannot see the dashboard." : "The dashboard did not load.");
      setData(await r.json()); setError("");
    } catch (e) {
      // A failed quiet refresh keeps the last good numbers on screen; the status line says they are old.
      setError(e instanceof TypeError ? "No connection to StuPanel." : (e as Error).message);
    } finally { setBusy(false); }
  }, [router]);

  useEffect(() => {
    const first = setTimeout(() => void load(), 0);
    const t = setInterval(() => { if (document.visibilityState === "visible") void load(); }, 60_000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [load]);

  const again = () => { setBusy(true); void load(); };

  const today = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Dhaka" }).format(new Date());

  return (
    <div className="p-4 sm:p-6 md:p-8 space-y-5 w-full min-w-0">
      <AdminAppHint />
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-white">Today</h1>
          <p className="text-sm text-slate-400 mt-0.5" aria-live="polite">
            {today}{data ? ` · checked at ${clock(data.checkedAt)}` : ""}
          </p>
        </div>
        <button type="button" onClick={again} disabled={busy}
          className={cn("h-11 px-4 rounded-lg bg-slate-800 border border-slate-700 text-sm font-medium text-slate-200 hover:bg-slate-700 inline-flex items-center gap-2 whitespace-nowrap flex-shrink-0 cursor-pointer disabled:opacity-60 disabled:cursor-default", focus)}>
          <RefreshCw className={cn("w-4 h-4", busy && "animate-spin motion-reduce:animate-none")} />{busy ? "Checking" : "Check again"}
        </button>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-5 py-4 flex items-center gap-3 flex-wrap">
          <AlertTriangle className="w-5 h-5 text-rose-300 flex-shrink-0" />
          <p className="text-sm text-rose-100 flex-1 min-w-48">{error}{data ? ` Showing the numbers from ${clock(data.checkedAt)}.` : " Check your internet and try again."}</p>
          <button type="button" onClick={again} className={cn("h-9 px-3 rounded-lg bg-rose-500/20 text-rose-100 text-sm font-medium hover:bg-rose-500/30 cursor-pointer", focus)}>Try again</button>
        </div>
      )}

      {!data ? (!error && <Skeleton />) : (
        <>
          <Status h={data.health} />
          <div className="grid gap-5 xl:grid-cols-12">
            <div className="xl:col-span-7 min-w-0 flex [&>section]:flex-1"><NeedsYou todo={data.todo} /></div>
            <div className="xl:col-span-5 min-w-0 flex [&>section]:flex-1"><Money kpi={data.kpi} income={data.income} /></div>
          </div>
          <StudioMix kpi={data.kpi} />
          <Watch />
          <div className="grid gap-5 xl:grid-cols-12 xl:items-start">
            <div className="xl:col-span-8 min-w-0"><Studios studios={data.studios} /></div>
            <div className="xl:col-span-4 min-w-0"><Latest events={data.activity} /></div>
          </div>
        </>
      )}
    </div>
  );
}
