"use client";

import { ProgramTypeText } from "@/components/program-type";
import { SideBadge, sideLabel } from "@/lib/coverage-side";
import {
  AlertTriangle, ArrowRight, Camera, CalendarDays, CheckCircle2, Clock, HardDrive, Hourglass,
  LayoutDashboard, Loader2, MapPin, MessageCircle, Play, ReceiptText, TrendingUp, Video, Wallet,
} from "lucide-react";
import { API_URL as API } from "@/lib/api";
import { isRec, listOf, nums, useRecord, useSection, type Read } from "@/lib/use-section";
import { NotLoaded, Waiting } from "@/components/ui/section-state";
import { formatCurrency, fmtDate } from "@/lib/format";
import { DateBox, Group, ListRow, PageHeader, StatCard, type TileColor } from "@/components/ui/apple";
import { Chip, List, Row, Section, card, linkBtn } from "@/components/ui/profile-page";
import { cn } from "@/lib/utils";
import { NextUp, StatusBadge, daysUntil } from "../_components/kit";
import { TodayCard, WeekStrip, type Week } from "./my-week";
import type { MemberPrefs } from "@/lib/member-prefs";
import Link from "next/link";

interface DashData {
  total: number;
  upcoming: number;
  statusCounts: Record<string, number>;
  recentUpcoming: {
    id: string; bookingNumber: string; eventName?: string; coverageSide?: string | null; /** "Muslim wedding" */ typeName?: string | null;
    eventDate?: string; eventLocation?: string; status: string;
    /** The member's own next day on this program ("Wedding"), when they work only some days. */
    dayName?: string | null;
    deliveryLink?: string;
    client: { firstName: string; lastName?: string; phone?: string };
  }[];
}
interface EarningStats { totalEarned: number; pendingAmount: number; thisMonthEarned: number; totalPaid: number; upcomingAmount?: number; advanceAhead?: number; }

type Todo = { kind: "changes" | "complete" | "late" | "start" | "soon"; assignmentId: string; program: string; role: string; deadline: string | null; days: number | null };
interface Home {
  todos: Todo[];
  editing: { active: number; notStarted: number; beforeShoot?: number; inProgress: number; waiting: number; changes: number; approved: number; nextDeadline: { date: string; assignmentId: string; program: string } | null };
  messages: { unread: number; last: { content: string; createdAt: string; unread: boolean } | null };
}
type RawTodo = { id: string; program: string; date: string };
type CostTodo = { id: string; bookingId: string; status: string; amount: number; category: string; reviewNote: string | null; program?: { id: string; eventName: string | null; bookingNumber: string } };

const ACTIVE = ["confirmed", "advance_received", "in_progress", "editing", "ready_for_delivery"];
const editKind = (role: string) => (role === "photo_editor" ? "Photo editing" : "Video editing");
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/** What one to-do line says. Each line opens the place where it is done. */
function todoText(t: Todo): { icon: React.ElementType; color: string; title: string; sub: string } {
  const due = t.deadline ? `due ${fmtDate(t.deadline)}` : "";
  switch (t.kind) {
    case "changes": return { icon: AlertTriangle, color: "red", title: `Changes asked — ${t.program}`, sub: `${editKind(t.role)} · fix them and send a new version` };
    case "late": return { icon: Clock, color: "red", title: `Late — ${t.program}`, sub: `${editKind(t.role)} · was ${due}${t.days !== null ? ` (${plural(-t.days, "day")} late)` : ""}` };
    case "complete": return { icon: CheckCircle2, color: "green", title: `Ready to finish — ${t.program}`, sub: "Everything is approved. Open it and press Editing complete." };
    case "soon": return { icon: Hourglass, color: "orchid", title: `${t.days === 0 ? "Due today" : t.days === 1 ? "Due tomorrow" : `Due in ${t.days} days`} — ${t.program}`, sub: `${editKind(t.role)} · ${due}` };
    default: return { icon: Play, color: "violet", title: `Start editing — ${t.program}`, sub: [editKind(t.role), due].filter(Boolean).join(" · ") };
  }
}

const readDash: Read<DashData> = v => (nums(v, ["total", "upcoming"]) && isRec(v.statusCounts) && Array.isArray(v.recentUpcoming) ? v as unknown as DashData : null);
const readEarnings: Read<EarningStats> = v => (isRec(v) && nums(v.stats, ["totalEarned", "pendingAmount", "thisMonthEarned", "totalPaid"]) ? v.stats as unknown as EarningStats : null);
const readHome: Read<Home> = v => (isRec(v) && Array.isArray(v.todos) && nums(v.editing, ["active", "notStarted", "inProgress", "waiting", "changes", "approved"]) && nums(v.messages, ["unread"]) ? v as unknown as Home : null);
const readRaw: Read<{ todos: RawTodo[]; unknown?: number }> = v => (isRec(v) && Array.isArray(v.todos) ? v as unknown as { todos: RawTodo[]; unknown?: number } : null);
const readCosts = listOf<CostTodo>(c => isRec(c) && typeof c.id === "string" && typeof c.status === "string");
const readClaims: Read<CostTodo[]> = (v, q) => (isRec(v) ? readCosts(v.rows, q) : null);
const readWeek: Read<Week> = v => (isRec(v) && Array.isArray(v.days) && v.days.length > 0 && v.days.every(d => isRec(d) && Array.isArray(d.items)) ? v as unknown as Week : null);
const readPrefs: Read<MemberPrefs> = v => (isRec(v) && Array.isArray(v.daysOff) ? v as unknown as MemberPrefs : null);

/** A part of the page that did not come. */
const Missing = ({ what, onRetry }: { what: string; onRetry: () => void }) => <div className={cn(card, "mb-5")}><NotLoaded what={what} onRetry={onRetry} className="py-5" /></div>;

export default function MemberDashboardPage() {
  // Each part comes, fails and is tried again on its own. Raw files ask Google Drive, so they can take longer.
  const dash = useSection(`${API}/member/dashboard`, readDash), pay = useSection(`${API}/member/earnings`, readEarnings), work = useSection(`${API}/member/home`, readHome);
  const raw = useSection(`${API}/member/home/raw`, readRaw), claims = useSection(`${API}/member/claims?status=rejected&take=500`, readClaims);
  const wk = useRecord(`${API}/member/week`, readWeek), pr = useRecord(`${API}/member/prefs`, readPrefs);
  const data = dash.data, earnings = pay.data, home = work.data, week = wk.data, prefs = pr.data;
  const rawTodos = raw.data?.todos ?? [];
  // A cost the studio declined — fix it and send again.
  const costTodos = (claims.data ?? []).filter(c => c.status === "rejected");

  const activeCount = data ? ACTIVE.reduce((s, k) => s + (data.statusCounts[k] ?? 0), 0) : 0;
  const next = data?.recentUpcoming[0] ?? null;
  const nextDays = next ? daysUntil(next.eventDate) : null;
  const todos = home?.todos ?? [];
  const todoCount = todos.length + rawTodos.length + costTodos.length;
  const ed = home?.editing;
  const msg = home?.messages;
  // Today's work, else tomorrow's, gets the big card.
  const bigDay = week?.days[0]?.items.length ? { day: week.days[0], today: true } : week?.days[1]?.items.length ? { day: week.days[1], today: false } : null;

  return (
    <div>
      <PageHeader icon={LayoutDashboard} color="violet" title="My dashboard" sub="What to do now, your programs and your pay" />

      {bigDay ? <TodayCard day={bigDay.day} isToday={bigDay.today} /> : next && nextDays !== null && nextDays >= 0 && (
        <NextUp days={nextDays} title={next.eventName || "Program"} href={`/member/programs/${next.id}`}
          sub={`${next.typeName ? `${next.typeName} · ` : ""}${sideLabel(next.coverageSide) ? `${sideLabel(next.coverageSide)} · ` : ""}${next.client.firstName} ${next.client.lastName ?? ""} · ${next.dayName ? `${next.dayName}, ` : ""}${fmtDate(next.eventDate)}${next.eventLocation ? ` · ${next.eventLocation}` : ""}`} />
      )}

      {work.state === "error" && <Missing what="Your editing work, what to do now and your studio messages did not load." onRetry={work.retry} />}
      {claims.state === "error" && <Missing what="Your costs did not load, so one the studio declined would not show here." onRetry={claims.retry} />}
      {raw.state === "error" ? <Missing what="Your raw files could not be checked, so files you still have to upload would not show here." onRetry={raw.retry} />
        : !!raw.data?.unknown && <Missing what={`The raw files of ${plural(raw.data.unknown, "program")} could not be checked, so files you still have to upload may not show here.`} onRetry={raw.retry} />}
      {(work.state === "loading" || claims.state === "loading" || raw.state === "loading") && <p role="status" className="mb-3 px-1 text-[13px] text-[#6B6680] flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" aria-hidden />Checking what you have to do…</p>}
      {todoCount > 0 && (
        <Section title={`To do now · ${todoCount}`}>
          <List>
            {todos.map(t => { const x = todoText(t); return <Row key={t.assignmentId} href={`/member/editing/${t.assignmentId}`} icon={x.icon} color={x.color as TileColor} title={x.title} sub={x.sub} />; })}
            {costTodos.map(c => (
              <Row key={`cost-${c.id}`} href={`/member/programs/${c.bookingId}?tab=pay`} icon={ReceiptText} color="red"
                title={`Cost declined — ${c.program?.eventName || c.program?.bookingNumber || "program"}`}
                sub={`${formatCurrency(c.amount)}${c.reviewNote ? ` · Studio: ${c.reviewNote}` : ""} · fix it and send again`} />
            ))}
            {rawTodos.map(t => (
              <Row key={`raw-${t.id}`} href={`/member/programs/${t.id}?tab=raw`} icon={HardDrive} color="blue" title={`Upload your raw files — ${t.program}`} sub={`You worked on ${fmtDate(t.date)} · nothing uploaded yet`} />
            ))}
          </List>
        </Section>
      )}

      {!week && (wk.failed ? <Missing what="Your week did not load, so it is not known here if you have work." onRetry={wk.retry} /> : <div className={cn(card, "mb-7")}><Waiting s={{ state: "loading", retry: wk.retry }} /></div>)}
      {week && pr.failed && !prefs && <Missing what="Your days off did not load, so they can't be changed here yet." onRetry={pr.retry} />}
      {week && (
        <WeekStrip week={week} prefs={prefs} onPrefs={p => {
          pr.patch(() => p);
          wk.patch(w => ({ ...w, days: w.days.map(d => ({ ...d, off: p.daysOff.find(o => d.date >= o.from && d.date <= o.to) ?? null })) }));
        }} />
      )}

      {dash.state === "error" && <Missing what="Your programs did not load." onRetry={dash.retry} />}
      {dash.state === "loading" && <div className={cn(card, "mb-5")}><Waiting s={dash} /></div>}
      {data && <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 mb-3">
        <StatCard icon={Camera} color="deep" label="All programs" value={data.total} href="/member/programs" />
        <StatCard icon={CalendarDays} color="red" label="Next 30 days" value={data.upcoming} href="/member/schedule" />
        <div className="col-span-2 lg:col-span-1"><StatCard icon={Clock} color="teal" label="Active" value={activeCount} /></div>
      </div>}

      {pay.state === "error" && <Missing what="Your pay did not load." onRetry={pay.retry} />}
      {pay.state === "loading" && <div className={cn(card, "mb-5")}><Waiting s={pay} /></div>}
      {earnings && (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 mb-7">
          <StatCard icon={TrendingUp} color="green" label="Earned this month" value={formatCurrency(earnings.thisMonthEarned)} href="/member/earnings" />
          <StatCard icon={Wallet} color="blue" label="Total earned" value={formatCurrency(earnings.totalEarned)} sub={`Paid ${formatCurrency(earnings.totalPaid)}${earnings.advanceAhead ? ` · ${formatCurrency(earnings.advanceAhead)} advance` : ""}`} href="/member/earnings" />
          <div className="col-span-2 lg:col-span-1"><StatCard icon={Hourglass} color="orchid" label="Still to get" value={formatCurrency(earnings.pendingAmount)} sub={earnings.upcomingAmount ? `+ ${formatCurrency(earnings.upcomingAmount)} after work coming up` : undefined} href="/member/earnings" /></div>
        </div>
      )}

      {(ed && ed.active > 0 || msg?.last) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-5 [&>*]:min-w-0">
          {ed && ed.active > 0 && (
            <Section title="My editing work" action={<Link href="/member/editing" className={linkBtn}>Open editing <ArrowRight className="w-3.5 h-3.5" /></Link>}>
              <div className={cn(card, "p-4")}>
                <div className="grid grid-cols-4 gap-2 text-center">
                  {([["Not started", ed.notStarted, "text-[#17151F]"], ["In progress", ed.inProgress, "text-[#1F5C99]"], ["In review", ed.waiting + ed.approved, "text-[#823072]"], ["Changes", ed.changes, ed.changes ? "text-[#C2304F]" : "text-[#17151F]"]] as const).map(([label, n, tone]) => (
                    <div key={label} className="rounded-[14px] bg-[#F7F5FB] px-1 py-2.5 min-w-0">
                      <p className={cn("text-[22px] font-extrabold tabular-nums leading-none", tone)}>{n}</p>
                      <p className="text-[11.5px] font-semibold text-[#6B6680] mt-1.5 truncate">{label}</p>
                    </div>
                  ))}
                </div>
                {!!ed.beforeShoot && (
                  <p className="mt-3 text-[13px] text-[#4A4658]"><b className="font-semibold text-[#17151F]">{plural(ed.beforeShoot, "program")}</b> waiting for the shoot. {ed.beforeShoot === 1 ? "It" : "They"} will show here to start on the shoot day.</p>
                )}
                {ed.nextDeadline && (
                  <Link href={`/member/editing/${ed.nextDeadline.assignmentId}`} className="mt-3 flex items-center gap-2 rounded-[14px] bg-[#F7F5FB] hover:bg-[#EEE8FD] px-3.5 py-2.5 text-[13px]">
                    <Video className="w-4 h-4 text-[#5B3FD0] flex-shrink-0" />
                    <span className="min-w-0 flex-1 truncate text-[#4A4658]">Next deadline <b className="text-[#17151F]">{fmtDate(ed.nextDeadline.date)}</b> · {ed.nextDeadline.program}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#8A8599] flex-shrink-0" />
                  </Link>
                )}
              </div>
            </Section>
          )}
          {msg?.last && (
            <Section title="Studio messages" action={<Link href="/member/chat" className={linkBtn}>Open chat <ArrowRight className="w-3.5 h-3.5" /></Link>}>
              <List>
                <Row href="/member/chat" icon={MessageCircle} color="teal"
                  title={msg.unread > 0 ? `${plural(msg.unread, "new message")} from the studio` : "Latest from the studio"}
                  sub={msg.last.content} right={msg.unread > 0 ? <Chip tone="violet">New</Chip> : <span className="text-[12px] text-[#8A8599] whitespace-nowrap">{fmtDate(msg.last.createdAt)}</span>} />
              </List>
            </Section>
          )}
        </div>
      )}

      {data && <Group title="Coming up" action={<Link href="/member/programs" className="text-[13px] font-semibold text-[#5B3FD0] inline-flex items-center gap-1">All programs <ArrowRight className="w-3.5 h-3.5" /></Link>}>
        {data.recentUpcoming.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-[#A29DB3]">No programs coming up.</p>
        ) : data.recentUpcoming.map(b => (
          <ListRow key={b.id} href={`/member/programs/${b.id}`}
            title={<span className="flex items-center gap-3"><DateBox date={b.eventDate} /><span className="min-w-0"><span className="flex items-center gap-1.5 min-w-0"><span className="truncate">{b.eventName || "Program"}</span><SideBadge side={b.coverageSide} short className="flex-shrink-0" /></span>
              <span className="block text-xs font-normal text-[#6B6680] truncate"><ProgramTypeText name={b.typeName} />{b.client.firstName} {b.client.lastName ?? ""}{b.dayName ? ` · ${b.dayName}` : ""}{b.eventLocation ? <> · <MapPin className="inline w-3 h-3 -mt-0.5" /> {b.eventLocation}</> : null}</span></span></span>}
            right={<StatusBadge status={b.status} />} />
        ))}
      </Group>}
    </div>
  );
}
