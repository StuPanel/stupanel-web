"use client";

/**
 * Dashboard — "what needs me today". One call (/dashboard/home) fills the page:
 * a greeting with today's numbers, today's programs and the week, what is waiting on the studio,
 * four money cards, where every program stands, what just happened, and money by month.
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle, ArrowDownLeft, BarChart3, Banknote, CalendarDays, Camera, Check, ChevronRight, Clock, CreditCard,
  Eye, EyeOff, FileSignature, Film, Images, MapPin, MessageCircle, Music, Plus, Target, TrendingDown, TrendingUp,
  UserPlus, Users, Wallet,
} from "lucide-react";
import { MyWorkCard } from "@/components/my-work-card";
import { SideBadge } from "@/lib/coverage-side";
import { apiFetch, API_URL as API } from "@/lib/api";
import { dashRead, dashWrite } from "@/lib/dash-cache";
import { useAuth } from "@/context/auth-context";
import { cn } from "@/lib/utils";
import { formatCurrency, formatCurrencyCompact } from "@/lib/format";
import { CARD_SHADOW, Tile } from "@/components/ui/apple";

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
};

const WAIT: Record<string, { icon: React.ElementType; color: string }> = {
  payment: { icon: Banknote, color: "green" }, review: { icon: Film, color: "orchid" }, lead: { icon: Target, color: "red" },
  photos: { icon: Images, color: "teal" }, team: { icon: Users, color: "blue" }, overdue: { icon: AlertTriangle, color: "red" },
  contract: { icon: FileSignature, color: "ink" }, music: { icon: Music, color: "orchid" }, upcoming: { icon: CalendarDays, color: "deep" },
};
const ACT: Record<string, { icon: React.ElementType; cls: string }> = {
  payment: { icon: ArrowDownLeft, cls: "bg-[#E3F4EC] text-[#1F8A5B]" }, photos: { icon: Images, cls: "bg-[#E0F2F1] text-[#126B66]" },
  contract: { icon: FileSignature, cls: "bg-[#EEEDF2] text-[#17151F]" }, lead: { icon: Target, cls: "bg-[#FDECEF] text-[#C2304F]" },
  edit: { icon: Film, cls: "bg-[#FBF2FA] text-[#9E3A8C]" }, chat: { icon: MessageCircle, cls: "bg-[#E6F0FB] text-[#1F5C99]" },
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

export function DashboardHome({ preset }: { preset?: Home }) {
  const { user } = useAuth();
  const [d, setD] = useState<Home | null>(preset ?? null);
  const [show, setShow] = useState(true);
  const [allWaiting, setAllWaiting] = useState(false);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { try { if (localStorage.getItem("sp_hide_amounts") === "1") setShow(false); } catch { /* ignore */ } }, []);
  const toggle = () => setShow(v => { try { localStorage.setItem("sp_hide_amounts", v ? "1" : "0"); } catch { /* ignore */ } return !v; });

  const load = useCallback(async () => {
    const kept = dashRead<Home>("/dashboard/home");
    if (kept) setD(kept);
    try { const r = await apiFetch(`${API}/dashboard/home`); if (r.ok) { const v = (await r.json()) as Home; setD(v); dashWrite("/dashboard/home", v); } } catch { /* keep what is shown */ }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (!preset) load(); }, [load, preset]);

  const money = (n: number) => (show ? formatCurrency(n, "BDT") : "৳ ••••");
  const now = new Date();
  const dateLine = now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const waiting = d ? (allWaiting ? d.waiting : d.waiting.slice(0, 5)) : [];
  const chartMax = Math.max(1, ...(d?.chart ?? []).map(m => Math.max(m.total, m.booked)));
  const pipeTotal = Math.max(1, (d?.pipeline ?? []).reduce((s, p) => s + p.count, 0));

  return (
    <div>
      {/* 1 — Today, in one line */}
      <section className={cn("relative bg-white rounded-[24px] p-5 sm:p-6 mb-4", CARD_SHADOW)}>
        <div className="flex flex-col lg:flex-row lg:items-center gap-5">
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold text-[#6B6680] pr-12 sm:pr-0">{dateLine}</p>
            <h1 className="mt-1 text-[24px] sm:text-[30px] font-extrabold tracking-[-0.025em] text-[#17151F] leading-[1.15] text-balance">
              {greeting()}{user?.firstName ? `, ${user.firstName}` : ""}.{" "}
              <span className="text-[#5B3FD0]">{!d ? "…" : d.today.length ? `${plural(d.today.length, "program")} today` : "No program today"}</span>
            </h1>
            <div className="mt-3.5 flex flex-wrap gap-2">
              <Fact href="#waiting" icon={Clock} tone={d && d.waitingTotal ? "warn" : "calm"} text={!d ? "…" : d.waitingTotal ? `${plural(d.waitingTotal, "thing")} waiting on you` : "Nothing waiting on you"} />
              <Fact href="/leads" icon={Target} tone="calm" text={!d ? "…" : `${plural(d.newLeads, "new lead")}`} />
              <Fact href="/payments" icon={Banknote} tone="calm" text={!d ? "…" : `${money(d.money.monthIn)} this month`} />
            </div>
          </div>
          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2">
            <Link href="/programs?new=1" className="col-span-2 justify-center h-11 px-5 rounded-full bg-[#7D5CEF] hover:bg-[#6B4AE0] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"><Plus className="w-4 h-4" />New program</Link>
            <Link href="/payments?new=1" className="justify-center h-11 px-4 rounded-full bg-[#F5F3FA] hover:bg-[#EEEBF4] text-[#17151F] text-sm font-semibold inline-flex items-center gap-2 transition-colors"><CreditCard className="w-4 h-4" />Record payment</Link>
            <Link href="/clients?new=1" className="justify-center h-11 px-4 rounded-full bg-[#F5F3FA] hover:bg-[#EEEBF4] text-[#17151F] text-sm font-semibold inline-flex items-center gap-2 transition-colors"><UserPlus className="w-4 h-4" />Add client</Link>
            <button onClick={toggle} aria-pressed={!show} aria-label={show ? "Hide amounts" : "Show amounts"}
              className="absolute top-4 right-4 sm:static w-11 h-11 rounded-full bg-[#F5F3FA] hover:bg-[#EEEBF4] text-[#4A4658] inline-flex items-center justify-center transition-colors">
              {show ? <EyeOff className="w-[18px] h-[18px]" /> : <Eye className="w-[18px] h-[18px]" />}
            </button>
          </div>
        </div>
      </section>

      <MyWorkCard hideAmounts={!show} />

      {/* 2 — Today + the week · Waiting on you */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 mb-4">
        <section className={cn("xl:col-span-5 bg-white rounded-[24px] overflow-hidden flex flex-col", CARD_SHADOW)}>
          <Head title="Today" link={{ href: "/calendar", label: "Calendar" }} />
          <div className="flex-1">
            {!d ? <Skel n={2} /> : d.today.length === 0 ? (
              <div className="px-5 pb-5">
                <div className="rounded-[18px] bg-[#F7F5FB] p-4 flex items-center gap-3.5">
                  <span className="w-11 h-11 rounded-full bg-white flex items-center justify-center flex-shrink-0"><Camera className="w-5 h-5 text-[#5B3FD0]" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-bold text-[#17151F]">A free day</p>
                    {d.next
                      ? <p className="text-[13px] text-[#4A4658] truncate">Next: <Link href={`/programs/${d.next.id}`} className="font-semibold text-[#5B3FD0] hover:underline">{d.next.name}</Link> in {plural(d.next.days, "day")}</p>
                      : <p className="text-[13px] text-[#4A4658]">Nothing booked yet.</p>}
                  </div>
                </div>
              </div>
            ) : d.today.map(p => (
              <Link key={p.id} href={`/programs/${p.id}`} className="flex items-start gap-3.5 px-5 py-3.5 hover:bg-[#F7F5FB] transition-colors border-t border-[#EEEBF4] first:border-t-0">
                <span className="mt-0.5 w-[62px] flex-shrink-0 rounded-[12px] bg-[#EEE8FD] text-center py-2">
                  <span className="block text-[13px] font-extrabold text-[#5B3FD0] leading-none tabular-nums">{p.time || "All day"}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 min-w-0"><span className="text-[15px] font-bold text-[#17151F] truncate">{p.name}</span><SideBadge side={p.side} short className="flex-shrink-0" /></span>
                  <span className="block text-[13px] text-[#4A4658] truncate">{p.client}</span>
                  <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-[#6B6680]">
                    {p.place && <span className="inline-flex items-center gap-1 min-w-0"><MapPin className="w-3.5 h-3.5 flex-shrink-0" /><span className="truncate">{p.place}</span></span>}
                    {p.teamMissing
                      ? <span className="inline-flex items-center gap-1 font-semibold text-[#A3243F]"><AlertTriangle className="w-3.5 h-3.5" />Team not set</span>
                      : <span className="inline-flex items-center gap-1"><Users className="w-3.5 h-3.5" />{plural(p.team, "member")}</span>}
                  </span>
                </span>
                <ChevronRight className="w-4 h-4 text-[#B4AFC4] mt-1.5 flex-shrink-0" />
              </Link>
            ))}
          </div>
          {/* The week */}
          <div className="border-t border-[#EEEBF4] px-3 sm:px-4 py-3.5 grid grid-cols-7 gap-1.5">
            {(d?.week ?? Array.from({ length: 7 }, () => ({ date: "", n: 0 }))).map((w, i) => {
              const dt = w.date ? new Date(`${w.date}T00:00:00`) : null;
              const isToday = w.date === todayKey;
              return (
                <Link key={i} href={w.date ? `/calendar?date=${w.date}` : "/calendar"} aria-label={dt ? `${dt.toDateString()}, ${plural(w.n, "program")}` : "Calendar"}
                  className={cn("rounded-[14px] py-2 text-center transition-colors", isToday ? "bg-[#16141D] text-white" : w.n ? "bg-[#EEE8FD] hover:bg-[#E3DAFC]" : "hover:bg-[#F5F3FA]")}>
                  <span className={cn("block text-[11px] font-semibold", isToday ? "text-white/70" : "text-[#6B6680]")}>{dt ? DAYS[dt.getDay()] : "·"}</span>
                  <span className={cn("block text-[17px] font-extrabold tabular-nums leading-tight", isToday ? "text-white" : "text-[#17151F]")}>{dt ? dt.getDate() : ""}</span>
                  <span className={cn("block text-[11px] font-bold h-4", isToday ? "text-white/85" : "text-[#5B3FD0]")}>{w.n ? plural(w.n, "shoot") : ""}</span>
                </Link>
              );
            })}
          </div>
        </section>

        <section id="waiting" className={cn("xl:col-span-7 bg-white rounded-[24px] overflow-hidden scroll-mt-24", CARD_SHADOW)}>
          <Head title="Waiting on you" count={d?.waitingTotal} />
          {!d ? <Skel n={4} /> : d.waiting.length === 0 ? (
            <div className="px-5 pb-6 pt-1 flex items-center gap-3.5">
              <span className="w-11 h-11 rounded-full bg-[#E3F4EC] flex items-center justify-center"><Check className="w-5 h-5 text-[#1F8A5B]" /></span>
              <div><p className="text-[15px] font-bold text-[#17151F]">All caught up</p><p className="text-[13px] text-[#4A4658]">Payments to chase, edits to check and new leads will show here.</p></div>
            </div>
          ) : (
            <>
              {waiting.map(w => {
                const t = WAIT[w.type] ?? WAIT.upcoming;
                return (
                  <Link key={w.id} href={w.href} className="flex items-center gap-3.5 px-5 py-3 min-h-[62px] hover:bg-[#F7F5FB] transition-colors border-t border-[#EEEBF4] first:border-t-0">
                    <Tile icon={t.icon} color={t.color} size={36} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2"><span className="text-[14.5px] font-bold text-[#17151F] truncate">{w.title}</span>
                        {w.urgent && <span className="h-5 px-1.5 rounded-full bg-[#FDECEF] text-[#A3243F] text-[11px] font-bold inline-flex items-center flex-shrink-0">Soon</span>}</span>
                      <span className="block text-[13px] text-[#4A4658] truncate">{show ? w.body : w.body.replace(/৳\s?[\d,.]+[KM]?/g, "৳ ••••")}</span>
                    </span>
                    <ChevronRight className="w-4 h-4 text-[#B4AFC4] flex-shrink-0" />
                  </Link>
                );
              })}
              {d.waiting.length > 5 && (
                <button onClick={() => setAllWaiting(v => !v)} className="w-full h-11 border-t border-[#EEEBF4] text-[13px] font-semibold text-[#5B3FD0] hover:bg-[#F7F5FB] transition-colors">
                  {allWaiting ? "Show less" : `Show all ${d.waiting.length}`}
                </button>
              )}
            </>
          )}
        </section>
      </div>

      {/* 3 — Money */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4 mb-4">
        <MoneyCard href="/payments" icon={Banknote} color="green" label="Received this month" value={d ? money(d.money.monthIn) : null}
          sub={d ? (d.money.monthChange === null ? "Nothing in the same days before" : <span className={cn("inline-flex items-center gap-1 font-semibold", d.money.monthChange >= 0 ? "text-[#1F8A5B]" : "text-[#C2304F]")}>{d.money.monthChange >= 0 ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}{d.money.monthChange > 0 ? "+" : ""}{d.money.monthChange}% <span className="text-[#6B6680] font-medium">vs same days before</span></span>) : ""} />
        <MoneyCard href="/payments?tab=due" icon={Clock} color="red" label="Clients still owe" value={d ? money(d.money.due) : null} sub={d ? `From ${plural(d.money.dueClients, "client")}` : ""} />
        <MoneyCard href="/calendar" icon={CalendarDays} color="deep" label="Coming in next 30 days" value={d ? money(d.money.next30) : null} sub={d ? `Due on ${plural(d.money.next30Programs, "program")}` : ""} />
        <MoneyCard href="/team-pay" icon={Wallet} color="blue" label="To pay your team" value={d ? money(d.money.teamOwed) : null} sub={d ? (d.money.teamMembers ? `To ${plural(d.money.teamMembers, "member")}` : "Nobody is owed") : ""} />
      </div>

      {/* 4 — Where every program stands */}
      <section className={cn("bg-white rounded-[24px] mb-4 overflow-hidden", CARD_SHADOW)}>
        <Head title="Where your programs stand" link={{ href: "/programs", label: "All programs" }} />
        <div className="px-5 pb-5">
          <div className="flex h-2.5 rounded-full overflow-hidden bg-[#F1EEF9]" aria-hidden="true">
            {(d?.pipeline ?? []).map((p, i) => p.count > 0 && <span key={p.key} style={{ width: `${(p.count / pipeTotal) * 100}%`, background: PIPE[i % PIPE.length] }} />)}
          </div>
          <div className="mt-3 grid grid-cols-6 lg:grid-cols-5 gap-2">
            {(d?.pipeline ?? Array.from({ length: 5 }, (_, i) => ({ key: String(i), label: "", count: 0 }))).map((p, i) => (
              <Link key={p.key} href={`/programs?status=${p.key}`} className={cn("rounded-[16px] bg-[#F7F5FB] hover:bg-[#F1EEF9] px-3.5 py-3 transition-colors lg:col-span-1", i < 3 ? "col-span-2" : "col-span-3")}>
                <span className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: PIPE[i % PIPE.length] }} /><span className="text-[13px] font-semibold text-[#4A4658] truncate">{p.label || " "}</span></span>
                <span className="mt-1 block text-[24px] font-extrabold text-[#17151F] tabular-nums leading-none">{d ? p.count : "–"}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 5 — Money by month · Just now */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <section className={cn("xl:col-span-7 bg-white rounded-[24px] overflow-hidden", CARD_SHADOW)}>
          <Head title={`Money in ${now.getFullYear()}`} link={{ href: "/reports", label: "Reports" }} />
          <div className="px-5 pb-5">
            <div className="flex items-center gap-4 text-[12.5px] text-[#4A4658] mb-3">
              <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-[3px] bg-[#7D5CEF]" />Received</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-[3px] bg-[#DCD3FA]" />Booked (program value)</span>
            </div>
            <div className="flex items-end gap-1.5 sm:gap-2.5 h-44" role="img" aria-label="Money received and booked each month">
              {(d?.chart ?? Array.from({ length: 12 }, (_, i) => ({ month: i + 1, total: 0, booked: 0 }))).map((m, i) => {
                const cur = i === now.getMonth();
                return (
                  <div key={i} className="flex-1 h-full flex flex-col justify-end items-center gap-1.5" title={`${MONTHS[i]}: received ${show ? formatCurrency(m.total, "BDT") : "hidden"}, booked ${show ? formatCurrency(m.booked, "BDT") : "hidden"}`}>
                    <div className="w-full flex-1 flex items-end justify-center gap-[3px]">
                      <span className={cn("w-1/2 max-w-[18px] rounded-t-[5px]", d ? "bg-[#DCD3FA]" : "sp-skel")} style={{ height: `${d ? Math.max(2, (m.booked / chartMax) * 100) : 30 + ((i * 37) % 50)}%` }} />
                      <span className={cn("w-1/2 max-w-[18px] rounded-t-[5px]", d ? "bg-[#7D5CEF]" : "sp-skel")} style={{ height: `${d ? Math.max(2, (m.total / chartMax) * 100) : 20 + ((i * 23) % 40)}%` }} />
                    </div>
                    <span className={cn("text-xs", cur ? "font-bold text-[#5B3FD0]" : "text-[#6B6680]")}>{MONTHS[i][0]}</span>
                  </div>
                );
              })}
            </div>
            {d && <p className="mt-3 text-[13px] text-[#4A4658]">Received <b className="text-[#17151F]">{show ? formatCurrencyCompact(d.chart.reduce((s, m) => s + m.total, 0), "BDT") : "৳ ••••"}</b> of <b className="text-[#17151F]">{show ? formatCurrencyCompact(d.chart.reduce((s, m) => s + m.booked, 0), "BDT") : "৳ ••••"}</b> booked this year.</p>}
          </div>
          <Link href="/reports" className="flex items-center gap-3 px-5 py-3 border-t border-[#EEEBF4] hover:bg-[#F7F5FB] transition-colors">
            <Tile icon={BarChart3} color="blue" size={32} /><span className="flex-1 text-sm font-semibold text-[#17151F]">See full reports</span><ChevronRight className="w-4 h-4 text-[#B4AFC4]" />
          </Link>
        </section>

        <section className={cn("xl:col-span-5 bg-white rounded-[24px] overflow-hidden", CARD_SHADOW)}>
          <Head title="Just now" />
          {!d ? <Skel n={4} /> : d.activity.length === 0 ? (
            <p className="px-5 pb-6 text-[13.5px] text-[#4A4658]">Payments, client picks, signed contracts and new leads will show here as they happen.</p>
          ) : d.activity.map(a => {
            const t = ACT[a.kind] ?? ACT.chat; const Icon = t.icon;
            const row = (<>
              <span className={cn("w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0", t.cls)}><Icon className="w-[17px] h-[17px]" /></span>
              <span className="min-w-0 flex-1 text-[13.5px] text-[#17151F] leading-snug">{show ? a.text : a.text.replace(/৳\s?[\d,.]+[KM]?/g, "৳ ••••")}</span>
              <time dateTime={a.at} className="text-[12px] text-[#6B6680] flex-shrink-0 tabular-nums">{ago(a.at)}</time>
            </>);
            const cls = "flex items-center gap-3 px-5 py-2.5 min-h-[54px] border-t border-[#EEEBF4] first:border-t-0";
            return a.href ? <Link key={a.id} href={a.href} className={cn(cls, "hover:bg-[#F7F5FB] transition-colors")}>{row}</Link> : <div key={a.id} className={cls}>{row}</div>;
          })}
        </section>
      </div>
    </div>
  );
}

const PIPE = ["#7D5CEF", "#126B66", "#1F5C99", "#9E3A8C", "#8E8A9C"];

function Head({ title, count, link }: { title: string; count?: number; link?: { href: string; label: string } }) {
  return (
    <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3">
      <h2 className="text-[15px] font-bold text-[#17151F] inline-flex items-center gap-2">{title}
        {!!count && <span className="h-[22px] min-w-[22px] px-1.5 rounded-full bg-[#16141D] text-white text-[12px] font-bold inline-flex items-center justify-center tabular-nums">{count}</span>}</h2>
      {link && <Link href={link.href} className="text-[13px] font-semibold text-[#5B3FD0] hover:bg-[#F1EEF9] inline-flex items-center gap-0.5 h-9 px-2.5 -mr-2.5 rounded-full">{link.label}<ChevronRight className="w-3.5 h-3.5" /></Link>}
    </div>
  );
}
function Fact({ href, icon: Icon, text, tone }: { href: string; icon: React.ElementType; text: string; tone: "warn" | "calm" }) {
  return (
    <Link href={href} className={cn("h-9 px-3.5 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors",
      tone === "warn" ? "bg-[#FFF4E0] text-[#7A4F00] hover:bg-[#FFEBC7]" : "bg-[#F5F3FA] text-[#17151F] hover:bg-[#EEEBF4]")}>
      <Icon className="w-4 h-4" />{text}
    </Link>
  );
}
function MoneyCard({ href, icon, color, label, value, sub }: { href: string; icon: React.ElementType; color: string; label: string; value: string | null; sub: React.ReactNode }) {
  return (
    <Link href={href} className={cn("block bg-white rounded-[20px] p-4 transition-transform duration-200 hover:-translate-y-0.5", CARD_SHADOW)}>
      <div className="flex items-center gap-2.5"><Tile icon={icon} color={color} size={28} /><p className="text-[13px] font-semibold text-[#4A4658] leading-tight">{label}</p></div>
      {value === null ? <div className="sp-skel h-7 w-28 rounded-full mt-3" /> : <p className="mt-3 text-[22px] sm:text-[26px] font-extrabold tracking-[-0.02em] text-[#17151F] tabular-nums leading-none truncate">{value}</p>}
      <p className="mt-2 text-xs text-[#6B6680] truncate">{sub || " "}</p>
    </Link>
  );
}
function Skel({ n }: { n: number }) {
  return <>{Array.from({ length: n }).map((_, i) => (
    <div key={i} className="flex items-center gap-3 px-5 py-3 min-h-[62px]"><div className="sp-skel w-9 h-9 rounded-[10px]" /><div className="flex-1 space-y-2"><div className="sp-skel h-3.5 w-44 rounded-full" /><div className="sp-skel h-3 w-28 rounded-full" /></div></div>
  ))}</>;
}
