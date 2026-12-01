"use client";

/**
 * Dashboard — "what needs me today". One call (/dashboard/home) fills the page:
 * a greeting with today's numbers, today's programs and the week, what is waiting on the studio,
 * four money cards, where every program stands, what just happened, and money by month.
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity, AlertTriangle, ArrowDownLeft, ArrowUpRight, Banknote, CalendarDays, Camera, ChevronRight, Clock, CreditCard,
  Eye, EyeOff, FileSignature, Film, Images, MapPin, MessageCircle, Music, Sparkles, Target, TrendingDown, TrendingUp,
  UserPlus, Users,
} from "lucide-react";
import { MyWorkCard } from "@/components/my-work-card";
import { SideBadge } from "@/lib/coverage-side";
import { apiFetch, API_URL as API } from "@/lib/api";
import { dashRead, dashWrite } from "@/lib/dash-cache";
import { useAuth } from "@/context/auth-context";
import { cn } from "@/lib/utils";
import { formatCurrency, formatCurrencyCompact } from "@/lib/format";

type TodayProgram = { id: string; name: string; side?: string | null; client: string; time?: string | null; place?: string | null; team: number; teamMissing?: boolean };
type Waiting = { id: string; type: string; title: string; body: string; href: string; urgent?: boolean };
export type Home = {
  today: TodayProgram[];
  next: { id: string; name: string; date: string; days: number } | null;
  week: { date: string; n: number }[];
  waiting: Waiting[]; waitingTotal: number;
  money: { monthIn: number; monthChange: number | null; due: number; dueClients: number; next30: number; next30Programs: number; teamOwed: number; teamMembers: number };
  pipeline: { key: string; label: string; count: number }[];
  activity: { id: string; kind: string; text: string; at: string; href?: string }[];
  chart: { month: number; total: number; booked: number }[];
  newLeads: number;
  month?: { date: string; n: number }[];
  upcoming?: { id: string; name: string; date: string; client: string }[];
};

const WAIT: Record<string, { icon: React.ElementType; cls: string }> = {
  payment: { icon: Banknote, cls: "bg-[#E4F6EE] text-[#177A52]" }, review: { icon: Film, cls: "bg-[#ECE8FF] text-[#5B3FD0]" }, lead: { icon: Target, cls: "bg-[#FFEDE6] text-[#C2501F]" },
  photos: { icon: Images, cls: "bg-[#E3F1FF] text-[#1F64B8]" }, team: { icon: Users, cls: "bg-[#FFF3D9] text-[#8A5A00]" }, overdue: { icon: AlertTriangle, cls: "bg-[#FDECEF] text-[#B32A49]" },
  contract: { icon: FileSignature, cls: "bg-[#EEF0F6] text-[#3A4460]" }, music: { icon: Music, cls: "bg-[#ECE8FF] text-[#5B3FD0]" }, upcoming: { icon: CalendarDays, cls: "bg-[#E3F1FF] text-[#1F64B8]" },
};
const ACT: Record<string, { icon: React.ElementType; cls: string }> = {
  payment: { icon: ArrowDownLeft, cls: "text-[#177A52]" }, photos: { icon: Images, cls: "text-[#1F64B8]" },
  contract: { icon: FileSignature, cls: "text-[#3A4460]" }, lead: { icon: Target, cls: "text-[#C2501F]" },
  edit: { icon: Film, cls: "text-[#5B3FD0]" }, chat: { icon: MessageCircle, cls: "text-[#1F64B8]" },
};
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function ago(iso: string) {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 1) return "Just now";
  if (m < 60) return `${m} min ago`;
  if (m < 60 * 24) return `${Math.round(m / 60)} h ago`;
  const d = Math.round(m / 1440);
  return d === 1 ? "Yesterday" : `${d} days ago`;
}
const greeting = () => { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; };
const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;

const GLASS = "rounded-[22px] bg-white/60 backdrop-blur-xl border border-white/80 shadow-[0_10px_34px_-12px_rgba(46,56,110,0.18)]";
const INNER = "rounded-[14px] bg-white/85 shadow-[0_1px_2px_rgba(46,56,110,0.05)]";
const INK = "text-[#1B2440]", SUB = "text-[#5B6478]", MUTE = "text-[#8089A0]";
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function DashboardHome({ preset }: { preset?: Home }) {
  const { user } = useAuth();
  const [d, setD] = useState<Home | null>(preset ?? null);
  const [show, setShow] = useState(true);
  const [allWaiting, setAllWaiting] = useState(false);
  const [now, setNow] = useState<Date | null>(null);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { try { if (localStorage.getItem("sp_hide_amounts") === "1") setShow(false); } catch { /* ignore */ } }, []);
  const toggle = () => setShow(v => { try { localStorage.setItem("sp_hide_amounts", v ? "1" : "0"); } catch { /* ignore */ } return !v; });
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setNow(new Date()); const t = setInterval(() => setNow(new Date()), 20000); return () => clearInterval(t); }, []);

  const load = useCallback(async () => {
    const kept = dashRead<Home>("/dashboard/home");
    if (kept) setD(kept);
    try { const r = await apiFetch(`${API}/dashboard/home`); if (r.ok) { const v = (await r.json()) as Home; setD(v); dashWrite("/dashboard/home", v); } } catch { /* keep what is shown */ }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (!preset) load(); }, [load, preset]);

  const money = (n: number) => (show ? formatCurrency(n, "BDT") : "৳ ••••");
  const hide = (t: string) => (show ? t : t.replace(/৳\s?[\d,.]+[KM]?/g, "৳ ••••"));
  const today = now ?? new Date();
  const todayKey = ymd(today);
  const waiting = d ? (allWaiting ? d.waiting : d.waiting.slice(0, 4)) : [];
  const chartMax = Math.max(1, ...(d?.chart ?? []).map(m => Math.max(m.total, m.booked)));
  const pipeTotal = Math.max(1, (d?.pipeline ?? []).reduce((s, p) => s + p.count, 0));
  const weekN = (d?.week ?? []).reduce((s, w) => s + w.n, 0);
  const dim = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  const monthMap = new Map((d?.month ?? d?.week ?? []).map(m => [m.date, m.n]));
  const monthN = [...monthMap].filter(([k]) => k.startsWith(todayKey.slice(0, 7))).reduce((s, [, n]) => s + n, 0);

  const hello = (
    <section className={cn(GLASS, "p-5 sm:p-6 relative")}>
      <p className="text-[12px] font-semibold tracking-[0.02em] text-[#5B3FD0] inline-flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-[#22B573]" />{today.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}</p>
      <h1 className={cn("mt-1.5 text-[22px] sm:text-[26px] font-semibold tracking-[-0.02em] leading-[1.2] text-balance pr-10", INK)}>
        {greeting()}{user?.firstName ? `, ${user.firstName}` : ""} — {!d ? "…" : d.today.length ? `${plural(d.today.length, "program")} today.` : "a free day."}
      </h1>
      <div className="mt-4 flex flex-wrap gap-2">
        <Fact href="#waiting" icon={Clock} hot={!!d?.waitingTotal} text={!d ? "…" : d.waitingTotal ? `${d.waitingTotal} waiting on you` : "Nothing waiting"} />
        <Fact href="/leads" icon={Target} text={!d ? "…" : plural(d.newLeads, "new lead")} />
        <Fact href="/payments" icon={Banknote} text={!d ? "…" : `${money(d.money.monthIn)} this month`} />
      </div>
      <button onClick={toggle} aria-pressed={!show} aria-label={show ? "Hide amounts" : "Show amounts"}
        className={cn("absolute top-4 right-4 w-10 h-10 rounded-full bg-white/80 hover:bg-white inline-flex items-center justify-center transition-colors", SUB)}>
        {show ? <EyeOff className="w-[17px] h-[17px]" /> : <Eye className="w-[17px] h-[17px]" />}
      </button>
    </section>
  );

  return (
    <div className="relative">
      {/* A soft cool wash behind the whole page */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0"
        style={{ background: "radial-gradient(900px 620px at 12% 0%, #D9DEFF 0%, rgba(217,222,255,0) 70%), radial-gradient(900px 700px at 100% 100%, #FFDCD2 0%, rgba(255,220,210,0) 68%), radial-gradient(700px 500px at 70% 10%, #E3EEFF 0%, rgba(227,238,255,0) 70%), #F6F7FC" }} />

      <div className="relative z-[1] mx-auto max-w-[1180px] grid grid-cols-1 xl:grid-cols-[300px_minmax(0,1fr)] gap-4 xl:gap-5 items-start">
        <div className="xl:hidden">{hello}</div>

        {/* Left rail — today */}
        <div className="space-y-4 min-w-0">
          <h2 className={cn("hidden xl:block text-[26px] font-semibold tracking-[-0.02em] pt-1 pb-0.5", INK)}>Today&apos;s programs</h2>

          {!d ? <div className={cn(GLASS, "p-5")}><div className="sp-skel h-4 w-32 rounded-full" /><div className="sp-skel h-3 w-44 rounded-full mt-3" /></div>
            : d.today.length === 0 ? (
              <section className={cn(GLASS, "p-5")} style={{ backgroundImage: "linear-gradient(140deg, rgba(255,255,255,.75), rgba(226,224,255,.55))" }}>
                <span className="w-10 h-10 rounded-[12px] bg-white/90 flex items-center justify-center"><Camera className="w-[18px] h-[18px] text-[#5B3FD0]" /></span>
                <p className={cn("mt-4 text-[17px] font-semibold", INK)}>A free day</p>
                <p className={cn("text-[13px] mt-0.5", SUB)}>{d.next ? <>Next: <Link href={`/programs/${d.next.id}`} className="font-semibold text-[#5B3FD0] hover:underline">{d.next.name}</Link> in {plural(d.next.days, "day")}.</> : "No program booked today."}</p>
                <Link href="/programs?new=1" className={cn("mt-4 h-10 px-4 rounded-[12px] bg-white hover:bg-[#F6F5FF] text-[13.5px] font-semibold inline-flex items-center shadow-[0_1px_2px_rgba(46,56,110,0.08)]", INK)}>New program</Link>
              </section>
            ) : d.today.map((p, i) => (
              <Link key={p.id} href={`/programs/${p.id}`} className={cn(GLASS, "block p-4 hover:bg-white/80 transition-colors")}
                style={i === 0 ? { backgroundImage: "linear-gradient(140deg, rgba(255,255,255,.8), rgba(226,224,255,.6))" } : undefined}>
                <span className="flex items-center justify-between gap-2">
                  <span className="h-7 px-2.5 rounded-full bg-[#5B3FD0] text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5 tabular-nums"><Clock className="w-3.5 h-3.5" />{p.time || "All day"}</span>
                  <SideBadge side={p.side} short />
                </span>
                <span className={cn("mt-3 block text-[16px] font-semibold leading-snug", INK)}>{p.name}</span>
                <span className={cn("block text-[13px]", SUB)}>{p.client}</span>
                <span className={cn("mt-3 pt-3 border-t border-[#1B2440]/[0.07] flex flex-col gap-1.5 text-[12.5px]", SUB)}>
                  {p.place && <span className="inline-flex items-center gap-1.5 min-w-0"><MapPin className="w-3.5 h-3.5 flex-shrink-0" /><span className="truncate">{p.place}</span></span>}
                  {p.teamMissing
                    ? <span className="inline-flex items-center gap-1.5 font-semibold text-[#B32A49]"><AlertTriangle className="w-3.5 h-3.5" />Team not set</span>
                    : <span className="inline-flex items-center gap-1.5"><Users className="w-3.5 h-3.5" />{plural(p.team, "member")} going</span>}
                </span>
              </Link>
            ))}

          {/* This week */}
          <section className={cn(GLASS, "p-4")}>
            <div className="flex items-center justify-between"><h3 className={cn("text-[15px] font-semibold", INK)}>This week</h3><span className={cn("text-[12px]", MUTE)}>{d ? (weekN ? plural(weekN, "program") : "No programs yet") : ""}</span></div>
            <div className="mt-3 grid grid-cols-7 gap-1">
              {(d?.week ?? Array.from({ length: 7 }, () => ({ date: "", n: 0 }))).map((w, i) => {
                const dt = w.date ? new Date(`${w.date}T00:00:00`) : null; const on = w.date === todayKey;
                return (
                  <Link key={i} href={w.date ? `/calendar?date=${w.date}` : "/calendar"} aria-label={dt ? `${dt.toDateString()}, ${plural(w.n, "program")}` : "Calendar"}
                    className={cn("relative rounded-[12px] pt-1.5 pb-2.5 text-center transition-colors", on ? "bg-[#5B3FD0] shadow-[0_6px_14px_-4px_rgba(91,63,208,0.55)]" : "bg-white/70 hover:bg-white")}>
                    <span className={cn("block text-[10.5px] font-semibold", on ? "text-white/75" : MUTE)}>{dt ? DAYS[dt.getDay()][0] : "·"}</span>
                    <span className={cn("block text-[15px] font-semibold tabular-nums leading-tight", on ? "text-white" : INK)}>{dt ? dt.getDate() : ""}</span>
                    {w.n > 0 && <span className={cn("absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full", on ? "bg-white" : "bg-[#5B3FD0]")} />}
                  </Link>
                );
              })}
            </div>
          </section>

          {/* Live activity */}
          <section className={cn(GLASS, "p-4")}>
            <div className="flex items-center justify-between"><h3 className={cn("text-[15px] font-semibold inline-flex items-center gap-2", INK)}><Activity className="w-4 h-4 text-[#5B3FD0]" />Live activity</h3>
              <span className="text-[11.5px] font-semibold text-[#177A52] inline-flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-[#22B573]" />Live</span></div>
            {!d ? <div className="sp-skel h-3 w-40 rounded-full mt-3" /> : d.activity.length === 0
              ? <p className={cn("mt-2 text-[12.5px] leading-relaxed", SUB)}>Payments, client picks, signatures and new leads will appear here the moment they happen.</p>
              : <ul className="mt-2.5 space-y-0.5">{d.activity.slice(0, 5).map(a => {
                const t = ACT[a.kind] ?? ACT.chat; const Icon = t.icon;
                const row = <><Icon className={cn("w-4 h-4 mt-[1px] flex-shrink-0", t.cls)} /><span className="min-w-0 flex-1"><span className={cn("block text-[13px] leading-snug", INK)}>{hide(a.text)}</span><time dateTime={a.at} className={cn("text-[11.5px]", MUTE)}>{ago(a.at)}</time></span></>;
                return <li key={a.id}>{a.href ? <Link href={a.href} className="flex gap-2.5 px-2 py-1.5 -mx-2 rounded-[10px] hover:bg-white/80 transition-colors">{row}</Link> : <div className="flex gap-2.5 py-1.5">{row}</div>}</li>;
              })}</ul>}
          </section>

          {/* Quick actions */}
          <section className={cn(GLASS, "p-2.5 grid grid-cols-2 gap-2")}>
            <Quick href="/programs?new=1" icon={CalendarDays} bg="#5B3FD0" label="New program" />
            <Quick href="/payments?new=1" icon={CreditCard} bg="#1FA971" label="Record payment" />
            <Quick href="/clients?new=1" icon={UserPlus} bg="#F0A020" label="Add client" />
            <Quick href="/photo-selection" icon={Images} bg="#E5508A" label="Photo selection" />
          </section>
        </div>

        {/* Main column */}
        <div className="space-y-4 min-w-0">
          <div className="hidden xl:grid grid-cols-[minmax(0,1fr)_280px] gap-4">
            {hello}
            <section className={cn(GLASS, "p-5 flex items-center gap-4")}>
              <ClockFace now={now} />
              <div>
                <p className={cn("text-[34px] font-semibold tracking-[-0.03em] leading-none tabular-nums", INK)}>{now ? now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(/\s?[AP]M/, "") : "–:––"}<span className="text-[13px] font-semibold ml-1 tracking-normal">{now ? (now.getHours() < 12 ? "AM" : "PM") : ""}</span></p>
                <p className={cn("mt-1.5 text-[12.5px]", SUB)}>{now ? now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }) : " "}</p>
              </div>
            </section>
          </div>

          <MyWorkCard hideAmounts={!show} />

          {/* The month */}
          <section className={cn(GLASS, "p-5")}>
            <Head title={`${MONTHS_FULL[today.getMonth()]} programs`} note={d ? (monthN ? `${monthN} booked` : "") : ""} link={{ href: "/calendar", label: "Calendar" }} />
            <div className="mt-3 grid grid-cols-7 sm:grid-cols-[repeat(16,minmax(0,1fr))] gap-y-2">
              {Array.from({ length: dim }, (_, i) => {
                const key = `${todayKey.slice(0, 8)}${String(i + 1).padStart(2, "0")}`; const n = monthMap.get(key) ?? 0; const on = key === todayKey; const past = key < todayKey;
                return (
                  <Link key={i} href={`/calendar?date=${key}`} aria-label={`${i + 1} ${MONTHS_FULL[today.getMonth()]}, ${plural(n, "program")}`} className="flex justify-center">
                    <span className={cn("relative w-9 h-9 rounded-full inline-flex items-center justify-center text-[12.5px] font-medium tabular-nums transition-colors",
                      on ? "bg-[#5B3FD0] text-white font-semibold shadow-[0_6px_14px_-4px_rgba(91,63,208,0.55)]" : n ? "bg-[#E9E5FF] text-[#4A31B8] font-semibold hover:bg-[#DDD7FF]" : cn("bg-white/70 hover:bg-white", past ? MUTE : SUB))}>
                      {i + 1}
                      {n > 1 && <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#1B2440] text-white text-[10px] font-semibold inline-flex items-center justify-center">{n}</span>}
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>

          {/* Waiting on you */}
          <section id="waiting" className={cn(GLASS, "p-5 scroll-mt-24")}>
            <Head title="Waiting on you" count={d?.waitingTotal} />
            <div className="mt-3 space-y-2">
              {!d ? <div className={cn(INNER, "h-14 sp-skel")} /> : d.waiting.length === 0 ? (
                <div className={cn(INNER, "px-4 h-12 flex items-center gap-3 text-[13.5px]", SUB)}><Sparkles className="w-4 h-4 text-[#5B3FD0]" />All caught up — nothing needs you right now.</div>
              ) : waiting.map(w => {
                const t = WAIT[w.type] ?? WAIT.upcoming; const Icon = t.icon;
                return (
                  <Link key={w.id} href={w.href} className={cn(INNER, "flex items-center gap-3 px-3.5 py-2.5 min-h-[58px] hover:bg-white transition-colors")}>
                    <span className={cn("w-9 h-9 rounded-[11px] flex items-center justify-center flex-shrink-0", t.cls)}><Icon className="w-[17px] h-[17px]" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2"><span className={cn("text-[14px] font-semibold truncate", INK)}>{w.title}</span>
                        {w.urgent && <span className="h-5 px-2 rounded-full bg-[#FFF1D6] text-[#8A5A00] text-[11px] font-semibold inline-flex items-center flex-shrink-0">Soon</span>}</span>
                      <span className={cn("block text-[12.5px] truncate", SUB)}>{hide(w.body)}</span>
                    </span>
                    <ChevronRight className="w-4 h-4 text-[#A9B0C2] flex-shrink-0" />
                  </Link>
                );
              })}
            </div>
            {d && d.waiting.length > 4 && (
              <button onClick={() => setAllWaiting(v => !v)} className="mt-2.5 h-10 w-full rounded-[12px] text-[13px] font-semibold text-[#5B3FD0] hover:bg-white/70 transition-colors">
                {allWaiting ? "Show less" : `Show ${d.waiting.length - 4} more`}
              </button>
            )}
          </section>

          {/* Money this month · Coming up */}
          <section className={cn(GLASS, "p-5 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_260px] gap-5")}>
            <div className="min-w-0">
              <Head title="This month" link={{ href: "/payments", label: "Payments" }} />
              <p className={cn("text-[12.5px] -mt-0.5", SUB)}>{MONTHS_FULL[today.getMonth()]} {today.getFullYear()}</p>
              <div className={cn(INNER, "mt-3.5 grid grid-cols-2 sm:grid-cols-4 gap-y-4 px-4 py-4")}>
                <Stat label="Received" value={d ? money(d.money.monthIn) : null}
                  sub={d && d.money.monthChange !== null ? <span className={cn("inline-flex items-center gap-1 font-semibold", d.money.monthChange >= 0 ? "text-[#177A52]" : "text-[#B32A49]")}>{d.money.monthChange >= 0 ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}{d.money.monthChange > 0 ? "+" : ""}{d.money.monthChange}%</span> : ""} />
                <Stat label="Clients still owe" value={d ? money(d.money.due) : null} sub={d ? plural(d.money.dueClients, "client") : ""} />
                <Stat label="Coming in 30 days" value={d ? money(d.money.next30) : null} sub={d ? plural(d.money.next30Programs, "program") : ""} />
                <Stat label="To pay your team" value={d ? money(d.money.teamOwed) : null} sub={d ? (d.money.teamMembers ? plural(d.money.teamMembers, "member") : "Nobody is owed") : ""} />
              </div>
              {/* Money by month */}
              <div className="mt-5 flex items-center gap-4 text-[12px]">
                <span className={cn("font-semibold mr-auto", INK)}>Money in {today.getFullYear()}</span>
                <span className={cn("inline-flex items-center gap-1.5", SUB)}><span className="w-2 h-2 rounded-full bg-[#5B3FD0]" />Received</span>
                <span className={cn("inline-flex items-center gap-1.5", SUB)}><span className="w-2 h-2 rounded-full bg-[#CFC8F6]" />Booked</span>
              </div>
              <div className="mt-3 flex items-end gap-1.5 sm:gap-3 h-32" role="img" aria-label="Money received and booked each month">
                {(d?.chart ?? Array.from({ length: 12 }, (_, i) => ({ month: i + 1, total: 0, booked: 0 }))).map((m, i) => {
                  const cur = i === today.getMonth();
                  return (
                    <div key={i} className="flex-1 h-full flex flex-col justify-end items-center gap-1.5" title={`${MONTHS[i]}: received ${show ? formatCurrency(m.total, "BDT") : "hidden"}, booked ${show ? formatCurrency(m.booked, "BDT") : "hidden"}`}>
                      <div className="w-full flex-1 flex items-end justify-center gap-[3px]">
                        <span className={cn("w-1/2 max-w-[10px] rounded-full", d ? "bg-[#CFC8F6]" : "sp-skel")} style={{ height: `${d ? Math.max(3, (m.booked / chartMax) * 100) : 30 + ((i * 37) % 50)}%` }} />
                        <span className={cn("w-1/2 max-w-[10px] rounded-full", d ? "bg-[#5B3FD0]" : "sp-skel")} style={{ height: `${d ? Math.max(3, (m.total / chartMax) * 100) : 20 + ((i * 23) % 40)}%` }} />
                      </div>
                      <span className={cn("text-[11px]", cur ? "font-semibold text-[#5B3FD0]" : MUTE)}>{MONTHS[i][0]}</span>
                    </div>
                  );
                })}
              </div>
              {d && <p className={cn("mt-3 text-[12.5px]", SUB)}>Received <b className={cn("font-semibold", INK)}>{show ? formatCurrencyCompact(d.chart.reduce((s, m) => s + m.total, 0), "BDT") : "৳ ••••"}</b> of <b className={cn("font-semibold", INK)}>{show ? formatCurrencyCompact(d.chart.reduce((s, m) => s + m.booked, 0), "BDT") : "৳ ••••"}</b> booked this year.</p>}
            </div>
            <div className="lg:border-l lg:border-[#1B2440]/[0.07] lg:pl-5 min-w-0">
              <Head title="Coming up" link={{ href: "/programs", label: "All" }} />
              <div className="mt-3 space-y-2">
                {!d ? <div className={cn(INNER, "h-14 sp-skel")} /> : !(d.upcoming ?? []).length
                  ? <div className={cn(INNER, "px-4 py-3.5 text-[13px]", SUB)}>No upcoming programs yet.</div>
                  : (d.upcoming ?? []).slice(0, 5).map(u => {
                    const dt = new Date(`${u.date}T00:00:00`);
                    return (
                      <Link key={u.id} href={`/programs/${u.id}`} className={cn(INNER, "flex items-center gap-3 px-3 py-2.5 hover:bg-white transition-colors")}>
                        <span className="w-10 flex-shrink-0 text-center"><span className="block text-[10.5px] font-semibold text-[#5B3FD0]">{MONTHS[dt.getMonth()]}</span><span className={cn("block text-[17px] font-semibold leading-none tabular-nums", INK)}>{dt.getDate()}</span></span>
                        <span className="min-w-0 flex-1"><span className={cn("block text-[13.5px] font-semibold truncate", INK)}>{u.name}</span><span className={cn("block text-[12px] truncate", SUB)}>{DAYS[dt.getDay()]} · {u.client}</span></span>
                      </Link>
                    );
                  })}
              </div>
            </div>
          </section>

          {/* Where every program stands */}
          <section className={cn(GLASS, "p-5")}>
            <Head title="Where your programs stand" link={{ href: "/programs", label: "All programs" }} />
            <div className="mt-3.5 grid grid-cols-2 sm:grid-cols-5 gap-2">
              {(d?.pipeline ?? Array.from({ length: 5 }, (_, i) => ({ key: String(i), label: "", count: 0 }))).map((p, i) => (
                <Link key={p.key} href={`/programs?status=${p.key}`} className={cn(INNER, "px-3.5 py-3 hover:bg-white transition-colors", i === 4 && "col-span-2 sm:col-span-1")}>
                  <span className={cn("block text-[12.5px]", SUB)}>{p.label || " "}</span>
                  <span className={cn("mt-0.5 block text-[22px] font-semibold tabular-nums leading-tight", INK)}>{d ? p.count : "–"}</span>
                  <span className="mt-2 block h-1 rounded-full bg-[#1B2440]/[0.07] overflow-hidden"><span className="block h-full rounded-full bg-[#5B3FD0]" style={{ width: `${(p.count / pipeTotal) * 100}%`, opacity: 1 - i * 0.14 }} /></span>
                </Link>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

const MONTHS_FULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function ClockFace({ now }: { now: Date | null }) {
  const h = now ? ((now.getHours() % 12) + now.getMinutes() / 60) * 30 : 0, m = now ? now.getMinutes() * 6 : 0;
  return (
    <svg viewBox="0 0 64 64" className="w-[68px] h-[68px] flex-shrink-0" aria-hidden="true">
      <circle cx="32" cy="32" r="30" fill="rgba(255,255,255,.85)" />
      {Array.from({ length: 12 }, (_, i) => <line key={i} x1="32" y1="5" x2="32" y2={i % 3 === 0 ? 10 : 8} stroke="#1B2440" strokeOpacity={i % 3 === 0 ? 0.55 : 0.25} strokeWidth="1.4" strokeLinecap="round" transform={`rotate(${i * 30} 32 32)`} />)}
      {now && <>
        <line x1="32" y1="32" x2="32" y2="17" stroke="#1B2440" strokeWidth="2.6" strokeLinecap="round" transform={`rotate(${h} 32 32)`} />
        <line x1="32" y1="32" x2="32" y2="10" stroke="#5B3FD0" strokeWidth="1.8" strokeLinecap="round" transform={`rotate(${m} 32 32)`} />
      </>}
      <circle cx="32" cy="32" r="2.4" fill="#5B3FD0" />
    </svg>
  );
}
function Head({ title, count, note, link }: { title: string; count?: number; note?: string; link?: { href: string; label: string } }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className={cn("text-[16px] font-semibold inline-flex items-center gap-2", INK)}>{title}
        {!!count && <span className="h-[22px] min-w-[22px] px-1.5 rounded-full bg-[#5B3FD0] text-white text-[12px] font-semibold inline-flex items-center justify-center tabular-nums">{count}</span>}
        {note && <span className={cn("text-[12.5px] font-normal", MUTE)}>{note}</span>}</h2>
      {link && <Link href={link.href} className="text-[13px] font-semibold text-[#5B3FD0] hover:underline inline-flex items-center gap-0.5 min-h-[32px]">{link.label}<ArrowUpRight className="w-3.5 h-3.5" /></Link>}
    </div>
  );
}
function Fact({ href, icon: Icon, text, hot }: { href: string; icon: React.ElementType; text: string; hot?: boolean }) {
  return (
    <Link href={href} className={cn("h-9 px-3.5 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors shadow-[0_1px_2px_rgba(46,56,110,0.06)]",
      hot ? "bg-[#5B3FD0] text-white hover:bg-[#4E35BC]" : cn("bg-white/85 hover:bg-white", INK))}>
      <Icon className={cn("w-4 h-4", !hot && "text-[#5B3FD0]")} />{text}
    </Link>
  );
}
function Quick({ href, icon: Icon, bg, label }: { href: string; icon: React.ElementType; bg: string; label: string }) {
  return (
    <Link href={href} className="rounded-[14px] bg-white/70 hover:bg-white p-3 transition-colors">
      <span className="w-8 h-8 rounded-[10px] flex items-center justify-center text-white" style={{ background: bg }}><Icon className="w-4 h-4" /></span>
      <span className={cn("mt-2.5 block text-[12.5px] font-semibold", INK)}>{label}</span>
    </Link>
  );
}
function Stat({ label, value, sub }: { label: string; value: string | null; sub: React.ReactNode }) {
  return (
    <div className="min-w-0 pr-2">
      <p className={cn("text-[12px]", SUB)}>{label}</p>
      {value === null ? <div className="sp-skel h-5 w-20 rounded-full mt-1.5" /> : <p className={cn("mt-0.5 text-[19px] font-semibold tracking-[-0.01em] tabular-nums truncate", INK)}>{value}</p>}
      <p className={cn("text-[11.5px] h-4", MUTE)}>{sub}</p>
    </div>
  );
}
