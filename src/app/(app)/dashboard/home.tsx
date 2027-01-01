"use client";

/**
 * Dashboard — "what needs me today". One call (/dashboard/home) fills the page:
 * a greeting with today's numbers, today's programs and the week, what is waiting on the studio,
 * four money cards, where every program stands, what just happened, and money by month.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle, ArrowDownLeft, ArrowUpRight, Banknote, CalendarDays, Camera, ChevronRight, CreditCard,
  Eye, EyeOff, FileSignature, Film, HardDrive, Hourglass, Images, Loader2, MessageCircle, Music, Plus, Sparkles, Target, TrendingDown, TrendingUp,
  Send, Timer, Truck, UserPen, UserPlus, Users,
} from "lucide-react";
import { MyWorkCard } from "@/components/my-work-card";
import { DateCheck } from "@/components/date-check";
import { API_URL as API } from "@/lib/api";
import { isRec, nums, useLast, useRecord, useSection, type Read } from "@/lib/use-section";
import { NotLoaded } from "@/components/ui/section-state";
import { daysBetween, dayIn, hourIn, plainDay, useReturn } from "@/lib/studio-day";
import { dashRead, dashWrite } from "@/lib/dash-cache";
import { useAuth } from "@/context/auth-context";
import { cn } from "@/lib/utils";
import { formatCurrency, hiddenAmount, hideAmounts } from "@/lib/format";

type TodayProgram = { id: string; name: string; side?: string | null; client: string; time?: string | null; place?: string | null; team: number; teamMissing?: boolean };
type Waiting = { id: string; type: string; title: string; body: string; href: string; urgent?: boolean; level?: "urgent" | "soon" | "normal" };
export type Home = {
  /** The studio's own day, its time zone and its currency. */
  date: string; timezone: string; currency: string;
  /** Parts that could not be read: their numbers are null, and a list is not said to be whole. */
  missing: string[];
  /** When the answer came (set here). */ at?: number;
  today: TodayProgram[];
  next: { id: string; name: string; date: string; days: number } | null;
  days: { date: string; n: number }[];
  waiting: Waiting[]; waitingTotal: number;
  money: { monthIn: number | null; monthChange: number | null; due: number | null; dueClients: number | null; next30: number; next30Programs: number; teamOwed: number | null; teamMembers: number | null };
  pipeline: { key: string; label: string; count: number }[];
  activity: { id: string; kind: string; text: string; at: string; href?: string }[];
  chart: { month: number; total: number }[] | null;
  upcoming: { id: string; name: string; date: string; client: string }[];
};

const WAIT: Record<string, { icon: React.ElementType; cls: string }> = {
  payment: { icon: Banknote, cls: "bg-[#E4F6EE] text-[#177A52]" }, review: { icon: Film, cls: "bg-[#ECE8FF] text-[#5B3FD0]" }, lead: { icon: Target, cls: "bg-[#FFEDE6] text-[#C2501F]" },
  photos: { icon: Images, cls: "bg-[#E3F1FF] text-[#1F64B8]" }, team: { icon: Users, cls: "bg-[#FFF3D9] text-[#8A5A00]" }, overdue: { icon: AlertTriangle, cls: "bg-[#FDECEF] text-[#B32A49]" },
  contract: { icon: FileSignature, cls: "bg-[#EEF0F6] text-[#3A4460]" }, music: { icon: Music, cls: "bg-[#ECE8FF] text-[#5B3FD0]" }, upcoming: { icon: CalendarDays, cls: "bg-[#E3F1FF] text-[#1F64B8]" },
  backup: { icon: HardDrive, cls: "" }, stuck: { icon: Hourglass, cls: "" },
  editor: { icon: UserPen, cls: "" }, late: { icon: Timer, cls: "" }, delivery: { icon: Truck, cls: "" }, ready: { icon: Send, cls: "" },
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
const greeting = (h: number) => (h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening");
const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;

const CARD = "rounded-[24px] bg-white border border-[#14102A]/[0.06] shadow-[0_1px_2px_rgba(20,16,42,0.04),0_18px_40px_-24px_rgba(20,16,42,0.18)]";
const INK = "text-[#14102A]", SUB = "text-[#5E5A72]", MUTE = "text-[#9591A8]";
const GOLD = "#E9C27A";
const MONTHS_FULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const PAGE = 40;
const lists = (v: Record<string, unknown>, keys: string[]) => keys.every(k => Array.isArray(v[k]));
const amount = (v: unknown) => v === null || (typeof v === "number" && Number.isFinite(v));
const goodHome = (v: unknown): v is Home => isRec(v) && typeof v.date === "string" && typeof v.timezone === "string" && typeof v.currency === "string" && typeof v.waitingTotal === "number"
  && lists(v, ["missing", "today", "days", "waiting", "pipeline", "activity", "upcoming"]) && (v.chart === null || Array.isArray(v.chart)) && isRec(v.money) && nums(v.money, ["next30", "next30Programs"])
  && ["monthIn", "monthChange", "due", "dueClients", "teamOwed", "teamMembers"].every(k => amount((v.money as Record<string, unknown>)[k]));
/** `at`: when the answer came. */
const readHome: Read<Home> = v => (goodHome(v) ? { ...v, at: Date.now() } : null);
type WaitingList = { waiting: Waiting[]; waitingTotal: number; missing: string[] };
const readWaiting: Read<WaitingList> = v => (isRec(v) && nums(v, ["waitingTotal"]) && lists(v, ["waiting", "missing"]) ? v as unknown as WaitingList : null);
const clock = (at: number, timeZone: string) => new Date(at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone });

export function DashboardHome() {
  const { user } = useAuth();
  const home = useRecord(`${API}/dashboard/home`, readHome);
  /** What this device showed last time, only while nothing newer is here and only of the studio's same day. */
  const [kept, setKept] = useState<Home | null>(null);
  const d = home.data ?? kept;
  const [show, setShow] = useState(true);
  const [wants, setWants] = useState(5);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { try { if (localStorage.getItem("sp_hide_amounts") === "1") setShow(false); } catch { /* ignore */ } }, []);
  const toggle = () => setShow(v => { try { localStorage.setItem("sp_hide_amounts", v ? "1" : "0"); } catch { /* ignore */ } return !v; });

  useEffect(() => {
    const k = dashRead<Home>("/dashboard/home:2");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (goodHome(k) && typeof k.at === "number" && k.date === dayIn(k.timezone)) setKept(k);
  }, []);
  // Only a whole answer is kept for next time.
  useEffect(() => { if (home.data && !home.data.missing.length) dashWrite("/dashboard/home:2", home.data); }, [home.data]);
  useReturn(() => { void home.load(); }, 30_000);

  // More of "Waiting on you" than the page brings: asked for from the start each time, so no line is skipped or doubled.
  const long = useSection(d && wants > PAGE ? `${API}/dashboard/waiting?limit=${wants}` : "", readWaiting, d?.at ?? 0), lastLong = useLast(long);
  const list: WaitingList | null = !d ? null : wants > PAGE ? long.data ?? (long.state === "loading" && lastLong ? lastLong : d) : d;
  const waiting = list?.waiting.slice(0, wants) ?? [], waitingTotal = list?.waitingTotal ?? 0;

  const lost = (part: string) => !!d?.missing.includes(part);
  const money = (n: number | null) => (n === null ? "—" : show ? formatCurrency(n, d?.currency) : hiddenAmount(d?.currency));
  const hide = (t: string) => (show ? t : hideAmounts(t));
  // "Md", "Mst" and the like are not a name to greet by: use the next name then.
  const first = (user?.firstName ?? "").trim(), last = (user?.lastName ?? "").trim();
  const hi = /^(md|mohammad|muhammad|mst|mr|mrs|ms|dr)\.?$/i.test(first) && last ? last.split(/\s+/)[0] : first.split(/\s+/).find(w => !/^(md|mst)\.?$/i.test(w)) ?? first;
  // The day and the month are the studio's own (they come with the numbers), not this device's.
  const today = d ? plainDay(d.date) : null, month = today ? today.getUTCMonth() : -1;
  const chartMax = Math.max(1, ...(d?.chart ?? []).map(m => m.total));
  const ribbon = (d?.days ?? []).map(r => ({ dt: plainDay(r.date), key: r.date, n: r.n }));
  const rise = (i: number): React.CSSProperties => ({ animationDelay: `${i * 90}ms` });
  const old = d && (home.failed || !home.data), from = d?.at ? `${d.date === dayIn(d.timezone) ? "" : `${today!.getUTCDate()} ${MONTHS[month]}, `}${clock(d.at, d.timezone)}` : "";
  const again = (what: string, className = "py-4") => <NotLoaded what={what} onRetry={home.retry} className={className} />;

  return (
    <div className="relative">
      <div className="relative z-[1] space-y-4">

        {/* 1 — Today */}
        <section className="sp-hero sp-rise relative overflow-hidden rounded-[28px] text-white p-5 sm:p-8">
          <div className="flex flex-col lg:flex-row lg:items-start gap-4 sm:gap-5">
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium text-white/60">{today ? today.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }) : "\u00a0"}</p>
              <h1 className="mt-1.5 sm:mt-2 text-[28px] sm:text-[38px] font-semibold tracking-[-0.03em] leading-[1.1] text-balance">
                {greeting(d ? hourIn(d.timezone) : new Date().getHours())}{hi ? `, ${hi}` : ""}.
              </h1>
              <p className="mt-1.5 sm:mt-2 text-[15px] sm:text-[17px] text-white/70">
                {!d ? (home.failed ? "Your dashboard did not load." : "…") : <>
                  {d.today.length ? <>You have <b className="font-semibold text-white">{plural(d.today.length, "program")}</b> today</> : <>A free day</>}
                  {waitingTotal ? <> and <a href="#waiting" className="font-semibold underline decoration-white/30 underline-offset-4 hover:decoration-white" style={{ color: GOLD }}>{lost("waiting") ? "at least " : ""}{plural(waitingTotal, "thing")} waiting on you</a>.</> : lost("waiting") ? <>. What is waiting on you did not load.</> : <>, and nothing is waiting on you.</>}
                </>}
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <Link href="/programs?new=1" className="h-11 px-5 rounded-full bg-white text-[#14102A] hover:bg-white/90 text-sm font-semibold inline-flex items-center gap-2 transition-colors"><Plus className="w-4 h-4" />New program</Link>
              <Link href="/payments" className="h-11 px-4 rounded-full bg-white/10 hover:bg-white/[0.16] text-sm font-semibold inline-flex items-center gap-2 transition-colors"><CreditCard className="w-4 h-4" />Record payment</Link>
              <Link href="/clients" aria-label="Add client" className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/[0.16] inline-flex items-center justify-center transition-colors"><UserPlus className="w-[18px] h-[18px]" /></Link>
              <button onClick={toggle} aria-pressed={!show} aria-label={show ? "Hide amounts" : "Show amounts"} className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/[0.16] inline-flex items-center justify-center transition-colors">
                {show ? <EyeOff className="w-[18px] h-[18px]" /> : <Eye className="w-[18px] h-[18px]" />}
              </button>
            </div>
          </div>

          {old && (home.failed ? (
            <div role="alert" className="mt-4 rounded-[18px] bg-white/10 px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[14px]">
              <span className="flex-1 min-w-[200px]">The newest numbers did not load. What you see is from {from}.</span>
              <button type="button" onClick={home.retry} className="h-10 px-4 rounded-full bg-white text-[#14102A] text-[13.5px] font-semibold">Load it again</button>
            </div>
          ) : <p role="status" className="mt-4 text-[13px] text-white/70 flex items-center gap-2"><Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden />From {from}. Getting the newest…</p>)}

          {/* Today's programs */}
          {/* Phones: several programs today sit side by side and swipe, so the card stays one program tall
              and what is below (Is the date free?) keeps its place on the first screen. */}
          <div className={cn("mt-4 sm:mt-7 gap-3", (d?.today.length ?? 0) > 1
            ? "flex md:grid md:grid-cols-2 overflow-x-auto md:overflow-visible snap-x snap-mandatory scroll-px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden -mx-5 px-5 md:mx-0 md:px-0"
            : "grid grid-cols-1 md:grid-cols-2")}>
            {!d ? (home.failed ? null : <div role="status" aria-label="Loading" className="h-[104px] rounded-[20px] bg-white/[0.06]" />) : d.today.length === 0 ? (
              <div className="md:col-span-2 rounded-[20px] bg-white/[0.06] border border-white/10 px-5 py-4 flex items-center gap-4">
                <span className="w-11 h-11 rounded-full bg-white/10 flex items-center justify-center flex-shrink-0"><Camera className="w-5 h-5" /></span>
                <p className="text-[15px] text-white/80">{d.next ? <>Next up: <Link href={`/programs/${d.next.id}`} className="font-semibold text-white hover:underline">{d.next.name}</Link>, in {plural(d.next.days, "day")}.</> : "No program booked yet."}</p>
              </div>
            ) : d.today.map((p, i) => (
              <Link key={p.id} href={`/programs/${p.id}`} style={{ animationDelay: `${180 + i * 110}ms` }} className={cn("sp-rise group rounded-[20px] bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 px-4 py-3 sm:p-5 flex gap-4 transition-colors", d.today.length > 1 && "min-w-[90%] md:min-w-0 snap-start")}>
                <span className="flex-shrink-0 w-[72px]">
                  <span className="block text-[22px] font-semibold tracking-[-0.02em] leading-none tabular-nums">{(p.time || "All day").replace(/\s?[AP]M/, "")}</span>
                  <span className="block mt-1 text-[11.5px] font-medium text-white/55">{p.time ? (/PM/.test(p.time) ? "PM" : "AM") : ""}</span>
                </span>
                <span className="min-w-0 flex-1 border-l border-white/10 pl-4">
                  <span className="flex items-center gap-2 min-w-0"><span className="text-[16px] font-semibold truncate">{p.name}</span>
                    {p.side && <span className="h-5 px-2 rounded-full bg-white/10 text-[11px] font-medium capitalize flex-shrink-0 inline-flex items-center">{p.side}</span>}</span>
                  <span className="mt-0.5 sm:mt-1 block text-[13px] text-white/60 truncate">{[p.client, p.place].filter(Boolean).join(" · ")}</span>
                  <span className="mt-1.5 sm:mt-2.5 block text-[12.5px]">
                    {p.teamMissing
                      ? <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: GOLD }}><AlertTriangle className="w-3.5 h-3.5" />Team not set yet</span>
                      : <span className="inline-flex items-center gap-1.5 text-white/60 whitespace-nowrap"><Users className="w-3.5 h-3.5 flex-shrink-0" />{plural(p.team, "member")} going</span>}
                  </span>
                </span>
                <ArrowUpRight className={cn("w-4 h-4 text-white/30 group-hover:text-white/80 transition-colors flex-shrink-0", d.today.length > 1 && "hidden md:block")} />
              </Link>
            ))}
          </div>

          {/* The next two weeks */}
          {(d || !home.failed) && <div className="mt-4 pt-4 sm:mt-6 sm:pt-5 border-t border-white/10">
            <div className="flex items-center justify-between mb-2 sm:mb-3"><p className="text-[12.5px] font-medium text-white/55">Next 14 days</p><Link href="/calendar" className="text-[12.5px] font-semibold text-white/80 hover:text-white inline-flex items-center gap-1">Calendar<ArrowUpRight className="w-3.5 h-3.5" /></Link></div>
            <div className="grid grid-cols-7 lg:grid-cols-[repeat(14,minmax(0,1fr))] gap-1.5">
              {!d && Array.from({ length: 14 }, (_, i) => <span key={i} className="h-[58px] rounded-[14px] bg-white/[0.05]" />)}
              {ribbon.map((r, i) => (
                <Link key={r.key} href={`/calendar?date=${r.key}`} aria-label={`${DAYS[r.dt.getUTCDay()]} ${r.dt.getUTCDate()} ${MONTHS[r.dt.getUTCMonth()]}, ${plural(r.n, "program")}`}
                  className={cn("rounded-[14px] py-2 text-center transition-colors", i === 0 ? "bg-white text-[#14102A]" : "hover:bg-white/[0.08]")}>
                  <span className={cn("block text-[10.5px] font-medium", i === 0 ? "text-[#5E5A72]" : "text-white/45")}>{DAYS[r.dt.getUTCDay()]}</span>
                  <span className={cn("block text-[16px] font-semibold tabular-nums leading-snug", i !== 0 && !r.n && "text-white/55")}>{r.dt.getUTCDate()}</span>
                  <span className="flex justify-center gap-[3px] h-1.5 mt-0.5">{Array.from({ length: Math.min(r.n, 3) }, (_, k) => <span key={k} className="w-1.5 h-1.5 rounded-full" style={{ background: i === 0 ? "var(--tx-5B3FD0, #5B3FD0)" : GOLD }} />)}</span>
                </Link>
              ))}
            </div>
          </div>}
        </section>

        <MyWorkCard hideAmounts={!show} />

        <DateCheck today={d?.date} />

        {!d && home.failed ? <section className={CARD}>{again("What is waiting on you, your money and your programs did not load. Nothing is known about them now.", "py-14")}</section> : <>

        {/* 2 — Waiting on you · Money */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <section id="waiting" style={rise(1)} className={cn(CARD, "sp-rise lg:col-span-7 p-5 sm:p-7 scroll-mt-24")}>
            <Head title="Waiting on you" note={waitingTotal ? `${lost("waiting") ? "at least " : ""}${waitingTotal} open` : ""} />
            {lost("waiting") && again("Some reminders could not be checked, so this list may not be whole.")}
            {!d ? <div className="sp-skel h-12 rounded-[14px] mt-4" /> : waiting.length === 0 ? lost("waiting") ? null : (
              <p className={cn("mt-4 text-[14.5px] flex items-center gap-2.5", SUB)}><Sparkles className="w-4 h-4 text-[#5B3FD0]" />All caught up. Payments to chase, edits to check and new leads will show here.</p>
            ) : (
              <ul className="mt-2 divide-y divide-[#14102A]/[0.06]">
                {waiting.map(w => {
                  const Icon = (WAIT[w.type] ?? WAIT.upcoming).icon;
                  // Older answers only had "urgent" (payment / team ones meant "soon").
                  const level = w.level ?? (w.urgent ? (["payment", "team"].includes(w.type) ? "soon" : "urgent") : "normal");
                  return (
                    <li key={w.id}>
                      <Link href={w.href} className="group flex items-center gap-4 py-3.5 -mx-2 px-2 rounded-[14px] hover:bg-[#F6F5FA] transition-colors">
                        <span className={cn("w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0", level === "urgent" ? "bg-[#14102A] text-white" : "bg-[#F1EFF8] text-[#5B3FD0]")}><Icon className="w-[17px] h-[17px]" /></span>
                        <span className="min-w-0 flex-1">
                          <span className={cn("block text-[14.5px] font-semibold truncate", INK)}>{w.title}</span>
                          <span className={cn("block text-[13px] truncate", SUB)}>{hide(w.body)}</span>
                        </span>
                        {level === "urgent" && <span className="text-[11.5px] font-semibold text-[#9A6A12] bg-[#FBF1DC] h-6 px-2.5 rounded-full inline-flex items-center flex-shrink-0">Urgent</span>}
                        {level === "soon" && <span className="text-[11.5px] font-semibold text-[#5B3FD0] bg-[#F1EFF8] h-6 px-2.5 rounded-full inline-flex items-center flex-shrink-0">Soon</span>}
                        <ChevronRight className="w-4 h-4 text-[#C9C6D6] group-hover:text-[#5B3FD0] transition-colors flex-shrink-0" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
            {long.state === "error" && <NotLoaded what="The rest of the list did not load." onRetry={long.retry} className="py-4" />}
            {d && (waitingTotal > waiting.length || wants > 5) && (
              <div className="mt-2 flex gap-5">
                {waitingTotal > waiting.length && long.state !== "error" && <button type="button" disabled={long.state === "loading"} onClick={() => setWants(n => (n < PAGE ? PAGE : n + PAGE))} className="h-10 text-[13px] font-semibold text-[#5B3FD0] hover:underline disabled:opacity-60">
                  {long.state === "loading" ? "Loading…" : `Show more (${waiting.length} of ${waitingTotal})`}</button>}
                {wants > 5 && <button type="button" onClick={() => setWants(5)} className="h-10 text-[13px] font-semibold text-[#5B3FD0] hover:underline">Show less</button>}
              </div>
            )}
          </section>

          <section style={rise(2)} className={cn(CARD, "sp-rise lg:col-span-5 p-5 sm:p-7")}>
            <Head title={today ? `Received in ${MONTHS_FULL[month]}` : "Received this month"} link={{ href: "/payments", label: "Payments" }} quiet />
            <div className="mt-2 flex items-end gap-3 flex-wrap">
              {!d ? <div className="sp-skel h-10 w-40 rounded-full" /> : lost("month") ? <p className={cn("text-[14px]", SUB)}>What you received this month did not load.</p> : <p className={cn("text-[38px] sm:text-[44px] font-semibold tracking-[-0.035em] leading-none tabular-nums", INK)}>{money(d.money.monthIn)}</p>}
              {d && d.money.monthChange !== null && (
                <span className={cn("mb-1 h-6 px-2 rounded-full text-[12px] font-semibold inline-flex items-center gap-1", d.money.monthChange >= 0 ? "bg-[#E6F5EE] text-[#177A52]" : "bg-[#FDECEF] text-[#B32A49]")}>
                  {d.money.monthChange >= 0 ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}{d.money.monthChange > 0 ? "+" : ""}{d.money.monthChange}%
                </span>
              )}
            </div>
            {(lost("month") || lost("chart") || lost("due") || lost("team")) && again("Some of these numbers did not load.")}
            {!lost("chart") && <div className="mt-6 flex items-end gap-[5px] sm:gap-2 h-20" role="img" aria-label="Money received each month this year">
              {(d?.chart ?? Array.from({ length: 12 }, (_, i) => ({ month: i + 1, total: 0 }))).map((m, i) => {
                const cur = i === month;
                return (
                  <div key={i} className="flex-1 h-full flex flex-col justify-end items-center gap-1.5" title={`${MONTHS[i]}: ${show ? formatCurrency(m.total, d?.currency) : "hidden"}`}>
                    <span className={cn("w-full rounded-[5px]", !d ? "sp-skel" : cn("sp-grow", cur ? "bg-[#5B3FD0]" : "bg-[#E7E3F6]"))} style={{ animationDelay: `${300 + i * 35}ms`, height: `${d ? Math.max(4, (m.total / chartMax) * 100) : 30 + ((i * 37) % 50)}%` }} />
                    <span className={cn("text-[10.5px]", cur ? "font-semibold text-[#5B3FD0]" : MUTE)}>{MONTHS[i][0]}</span>
                  </div>
                );
              })}
            </div>}
            <dl className="mt-5 divide-y divide-[#14102A]/[0.06] border-t border-[#14102A]/[0.06]">
              <Line href="/payments?view=due" label="Clients still owe" note={!d ? "" : d.money.dueClients === null ? "did not load" : plural(d.money.dueClients, "client")} value={d ? money(d.money.due) : "–"} />
              <Line href="/calendar" label="Coming in 30 days" note={d ? plural(d.money.next30Programs, "program") : ""} value={d ? money(d.money.next30) : "–"} />
              <Line href="/team-pay" label="To pay your team" note={!d ? "" : d.money.teamMembers === null ? "did not load" : d.money.teamMembers ? plural(d.money.teamMembers, "member") : "nobody owed"} value={d ? money(d.money.teamOwed) : "–"} />
            </dl>
          </section>
        </div>

        {/* 3 — Where every program stands */}
        <section style={rise(3)} className={cn(CARD, "sp-rise p-5 sm:p-7")}>
          <Head title="Where your programs stand" link={{ href: "/programs", label: "All programs" }} />
          <ol className="mt-5 grid grid-cols-5 relative">
            <span aria-hidden="true" className="absolute left-[10%] right-[10%] top-[9px] h-px bg-[#14102A]/10" />
            {(d?.pipeline ?? Array.from({ length: 5 }, (_, i) => ({ key: String(i), label: "", count: 0 }))).map(p => (
              <li key={p.key} className="relative text-center">
                <Link href={d ? `/programs?status=${p.key}` : "/programs"} className="group block rounded-[14px] pb-2 hover:bg-[#F6F5FA] transition-colors">
                  <span className={cn("relative mx-auto block w-[19px] h-[19px] rounded-full border-[5px] bg-white", p.count ? "border-[#5B3FD0]" : "border-[#DAD7E6]")} />
                  <span className={cn("mt-3 block text-[26px] sm:text-[32px] font-semibold tracking-[-0.03em] leading-none tabular-nums", p.count ? INK : MUTE)}>{d ? p.count : "–"}</span>
                  <span className={cn("mt-1.5 block text-[11px] sm:text-[13px] px-0.5", SUB)}>{p.label || " "}</span>
                </Link>
              </li>
            ))}
          </ol>
        </section>

        {/* 4 — Coming up · Latest */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section style={rise(4)} className={cn(CARD, "sp-rise p-5 sm:p-7")}>
            <Head title="Coming up" link={{ href: "/programs", label: "All" }} />
            {!d ? <div className="sp-skel h-12 rounded-[14px] mt-4" /> : !d.upcoming.length ? <p className={cn("mt-4 text-[14px]", SUB)}>Nothing booked after today.</p> : (
              <ul className="mt-2 divide-y divide-[#14102A]/[0.06]">
                {d.upcoming.slice(0, 4).map(u => {
                  const dt = plainDay(u.date), left = daysBetween(d.date, u.date);
                  return (
                    <li key={u.id}><Link href={`/programs/${u.id}`} className="flex items-center gap-4 py-3 -mx-2 px-2 rounded-[14px] hover:bg-[#F6F5FA] transition-colors">
                      <span className="w-11 flex-shrink-0 text-center"><span className={cn("block text-[20px] font-semibold leading-none tabular-nums", INK)}>{dt.getUTCDate()}</span><span className={cn("block mt-1 text-[11px] font-medium", MUTE)}>{MONTHS[dt.getUTCMonth()]}</span></span>
                      <span className="min-w-0 flex-1"><span className={cn("block text-[14.5px] font-semibold truncate", INK)}>{u.name}</span><span className={cn("block text-[13px] truncate", SUB)}>{u.client}</span></span>
                      <span className={cn("text-[12.5px] flex-shrink-0", MUTE)}>{left <= 1 ? "Tomorrow" : `in ${left} days`}</span>
                    </Link></li>
                  );
                })}
              </ul>
            )}
          </section>
          <section style={rise(5)} className={cn(CARD, "sp-rise p-5 sm:p-7")}>
            <Head title="Latest" />
            {lost("activity") && again("Some of the latest did not load, so this list may not be whole.")}
            {!d ? <div className="sp-skel h-12 rounded-[14px] mt-4" /> : d.activity.length === 0 ? lost("activity") ? null : <p className={cn("mt-4 text-[14px]", SUB)}>Payments, client picks, signed contracts and new leads will show here as they happen.</p> : (
              <ul className="mt-2 divide-y divide-[#14102A]/[0.06]">
                {d.activity.filter((a, i, all) => all.findIndex(x => x.id === a.id) === i).slice(0, 5).map(a => {
                  const Icon = (ACT[a.kind] ?? ACT.chat).icon;
                  const row = <><span className="w-10 h-10 rounded-full bg-[#F1EFF8] text-[#5B3FD0] flex items-center justify-center flex-shrink-0"><Icon className="w-[17px] h-[17px]" /></span>
                    <span className={cn("min-w-0 flex-1 text-[14px] leading-snug", INK)}>{hide(a.text)}</span>
                    <time dateTime={a.at} className={cn("text-[12.5px] flex-shrink-0", MUTE)}>{ago(a.at)}</time></>;
                  const cls = "flex items-center gap-4 py-3 -mx-2 px-2 rounded-[14px] min-h-[64px]";
                  return <li key={a.id}>{a.href ? <Link href={a.href} className={cn(cls, "hover:bg-[#F6F5FA] transition-colors")}>{row}</Link> : <div className={cls}>{row}</div>}</li>;
                })}
              </ul>
            )}
          </section>
        </div>
        </>}
      </div>
    </div>
  );
}

function Head({ title, note, link, quiet }: { title: string; note?: string; link?: { href: string; label: string }; quiet?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className={cn(quiet ? cn("text-[14px] font-medium", SUB) : cn("text-[18px] font-semibold tracking-[-0.015em]", INK), "inline-flex items-baseline gap-2.5")}>{title}
        {note && <span className={cn("text-[13px] font-normal tracking-normal", MUTE)}>{note}</span>}</h2>
      {link && <Link href={link.href} className="text-[13px] font-semibold text-[#5B3FD0] hover:underline inline-flex items-center gap-0.5 min-h-[32px] whitespace-nowrap flex-shrink-0">{link.label}<ArrowUpRight className="w-3.5 h-3.5" /></Link>}
    </div>
  );
}
function Line({ href, label, note, value }: { href: string; label: string; note: string; value: string }) {
  return (
    <Link href={href} className="flex items-center justify-between gap-3 py-3 -mx-2 px-2 rounded-[12px] hover:bg-[#F6F5FA] transition-colors">
      <dt className={cn("text-[14px]", INK)}>{label}<span className={cn("ml-2 text-[12.5px]", MUTE)}>{note}</span></dt>
      <dd className={cn("text-[15px] font-semibold tabular-nums", INK)}>{value}</dd>
    </Link>
  );
}
