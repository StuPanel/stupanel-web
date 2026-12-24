"use client";

import { ProgramTypeText } from "@/components/program-type";
import { SideBadge, daySide } from "@/lib/coverage-side";
import { useState, useEffect } from "react";
import { CalendarDays, CalendarPlus, Download, ExternalLink, MapPin, Phone } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { fmtDate, localDateStr } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Chips, DateBox, EmptyState, Group, PageHeader } from "@/components/ui/apple";
import { FormDrawer } from "@/components/ui/form-kit";
import { downloadIcs, googleCalendarUrl, type CalDay } from "@/lib/calendar";
import { LoadFailed, NextUp, Spinner, StatusBadge, daysUntil } from "../_components/kit";
import Link from "next/link";
import { StudioLogo } from "@/components/studio-logo";
import { EntryRow, MonthCalendar, type CalEntry } from "@/components/month-calendar";
import { timeRange } from "@/lib/shifts";

const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

interface Event {
  id: string; bookingNumber: string; eventName?: string;
  eventDate?: string; eventLocation?: string; status: string;
  clientName: string; clientPhone: string; days: string[];
  /** The days I work on this program. */
  myDays?: { date: string; part: string; location: string; shifts: string[]; start?: string | null; mapUrl?: string | null; side?: string | null }[];
  /** Whose side the program covers: bride | groom | both. */
  coverageSide?: string | null;
  typeName?: string | null;
  /** Which studio (one login, many studios). */
  studio?: Studio;
}
type Studio = { userId: string; name: string; logoUrl: string | null; current: boolean };

/** The days I work on a program (yyyy-mm-dd). */
const workDates = (e: Event) => (e.myDays?.length ? e.myDays.map(d => d.date) : e.days.length ? e.days : e.eventDate ? [e.eventDate] : [])
  .map(d => String(d).slice(0, 10)).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d));

/** My work days on a program, as calendar entries (whole days). */
function calDays(e: Event): CalDay[] {
  const name = e.eventName || "Program";
  const who = [e.clientName && `Client: ${e.clientName}`, e.clientPhone].filter(Boolean).join(" · ");
  const link = typeof window !== "undefined" ? `${window.location.origin}/member/programs/${e.id}` : "";
  const mine = e.myDays?.length ? e.myDays
    : (e.days.length ? e.days : e.eventDate ? [e.eventDate] : []).map(date => ({ date, part: "", location: e.eventLocation ?? "", shifts: [] as string[] }));
  return mine.filter(d => /^\d{4}-\d{2}-\d{2}/.test(d.date)).sort((a, b) => a.date.localeCompare(b.date)).map(d => ({
    date: d.date.slice(0, 10),
    title: d.part && d.part.toLowerCase() !== name.toLowerCase() ? `${d.part} — ${name}` : name,
    location: d.location || e.eventLocation || undefined,
    details: [e.typeName && `Program type: ${e.typeName}`, who, d.shifts.length ? `Shift: ${d.shifts.join(", ")}` : "", link].filter(Boolean).join("\n"),
  }));
}

/** The side I work for on this program: the one side of my days, else the program's. */
const mySide = (e: Event) => {
  const sides = [...new Set((e.myDays ?? []).map(d => daySide(d, e.coverageSide)).filter(Boolean))];
  return sides.length === 1 ? sides[0] : sides.length ? null : e.coverageSide ?? null;
};

/** My shift on the next day I work (e.g. "Evening (5:00 PM – 10:00 PM)"). */
const nextShift = (e: Event) => {
  const today = localDateStr();
  const d = (e.myDays ?? []).filter(x => x.date.slice(0, 10) >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
  return d?.shifts.join(", ") ?? "";
};

const isOff = (e: Event) => e.status === "cancelled" || e.status === "refunded";
/** The day a program stands on in the list: my next work day on it, or my last one when it is over. */
const listDay = (e: Event, now: Date) => nextWorkDay(e, now) || workDates(e).sort().slice(-1)[0] || (e.eventDate ? String(e.eventDate).slice(0, 10) : "");
/** Where I work that day. */
const placeOn = (e: Event, day: string) => (e.myDays ?? []).find(d => d.date.slice(0, 10) === day)?.location || e.eventLocation || "";

const STATUS_DOT: Record<string, [string, string]> = {
  confirmed: ["bg-[#7D5CEF]", "bg-[#EEE8FD] text-[#5B3FD0]"], advance_received: ["bg-[#5B3FD0]", "bg-[#EEE8FD] text-[#5B3FD0]"],
  in_progress: ["bg-[#126B66]", "bg-[#E0F2F1] text-[#126B66]"], editing: ["bg-[#1F5C99]", "bg-[#E6F0FB] text-[#1F5C99]"],
  completed: ["bg-[#1F8A5B]", "bg-[#EEEDF2] text-[#4A4658]"], delivered: ["bg-[#4A4658]", "bg-[#EEEDF2] text-[#4A4658]"],
};

/** Only the days I work, one entry each (with my shift and the place). Cancelled programs are left out. */
function myEntries(events: Event[], many: boolean): CalEntry[] {
  return events.filter(e => !isOff(e)).flatMap(e => {
    const [dot, chip] = STATUS_DOT[e.status] ?? ["bg-[#7D5CEF]", "bg-[#EEE8FD] text-[#5B3FD0]"];
    const name = e.eventName || "Program";
    const elsewhere = !!e.studio && !e.studio.current;
    // A program with days where I am on no shift (I edit it) has no work day for me on the calendar.
    const mine = e.myDays?.length ? e.myDays
      : e.days.length ? []
      : e.eventDate ? [{ date: String(e.eventDate), part: "", location: e.eventLocation ?? "", shifts: [] as string[], start: null, side: e.coverageSide }] : [];
    return mine.filter(d => /^\d{4}-\d{2}-\d{2}/.test(d.date)).map((d, i) => ({
      key: `${e.studio?.userId ?? ""}${e.id}-${i}`, date: d.date.slice(0, 10), dot, chip, side: daySide(d, e.coverageSide),
      title: d.part && d.part.toLowerCase() !== name.toLowerCase() ? `${name} · ${d.part}` : name,
      sub: [many && e.studio ? e.studio.name : "", e.typeName, d.shifts.join(", ") || (d.start ? timeRange(d.start, null) : ""), d.location || e.eventLocation, e.clientName].filter(Boolean).join(" · "),
      href: elsewhere ? undefined : `/member/programs/${e.id}`,
    }));
  });
}

/** The first of my work days that is today or later ("" when none). A program of several days stays open until its last day. */
const nextWorkDay = (e: Event, now: Date) => {
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  return workDates(e).map(d => d.slice(0, 10)).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= today).sort()[0] ?? "";
};
const isOpen = (e: Event, now: Date) => e.status !== "completed" && !isOff(e) && !!nextWorkDay(e, now);

export default function SchedulePage() {
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const [filter, setFilter] = useState<"upcoming" | "all">("upcoming");
  const [cal, setCal] = useState<Event | null>(null);
  const [studios, setStudios] = useState<Studio[]>([]);
  const [view, setView] = useState<"calendar" | "list">("calendar");
  const [ym, setYm] = useState(() => { const n = new Date(); return { y: n.getFullYear(), m: n.getMonth() }; });

  useEffect(() => {
    apiFetch(`${API}/member/schedule`)
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(d => { setEvents(d.events ?? []); setStudios(d.studios ?? []); setFailed(false); })
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }, [tries]);

  if (loading) return <Spinner />;
  if (failed) return <LoadFailed what="your schedule" onRetry={() => { setLoading(true); setTries(n => n + 1); }} />;

  const now = new Date(); now.setHours(0, 0, 0, 0);
  const byDay = (a: Event, b: Event) => (listDay(a, now) || "9999").localeCompare(listDay(b, now) || "9999");
  const shown = (filter === "upcoming" ? events.filter(e => isOpen(e, now)) : [...events]).sort(byDay);
  const groups: Record<string, Event[]> = {};
  for (const e of shown) {
    const at = listDay(e, now), dt = at ? new Date(`${at}T00:00:00`) : null;
    const key = dt && !isNaN(dt.getTime()) ? `${MONTHS_LONG[dt.getMonth()]} ${dt.getFullYear()}` : "No date";
    (groups[key] ??= []).push(e);
  }
  // The soonest coming program across all studios (the list comes grouped by studio).
  const next = events.filter(e => isOpen(e, now)).sort((a, b) => nextWorkDay(a, now).localeCompare(nextWorkDay(b, now)))[0];
  const nextDays = next ? daysUntil(nextWorkDay(next, now)) : null;
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const upcomingDays = events.filter(e => !isOff(e)).flatMap(calDays).filter(d => d.date >= today);
  const many = studios.length > 1;
  // A day booked by two studios → show it on both.
  const byDate = new Map<string, Set<string>>();
  for (const e of events) {
    if (isOff(e) || !e.studio) continue;
    for (const d of workDates(e)) (byDate.get(d) ?? byDate.set(d, new Set()).get(d)!).add(e.studio.name);
  }
  const clashWith = (e: Event) => {
    const names = new Set<string>();
    for (const d of workDates(e)) for (const n of byDate.get(d) ?? []) if (n !== e.studio?.name) names.add(n);
    return [...names];
  };
  const softBtn = "h-10 px-4 rounded-full bg-white hover:bg-[#F5F3FA] text-[#17151F] text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 shadow-[0_1px_2px_rgba(22,18,40,.06)]";

  return (
    <div>
      <PageHeader icon={CalendarDays} color="red" title="My schedule" sub={many ? `Your work from ${studios.length} studios — only you see this` : "Where and when you work"}>
        {upcomingDays.length > 0 && (
          <button type="button" onClick={() => downloadIcs(upcomingDays, "schedule", "My StuPanel schedule")} className={softBtn}
            title="Downloads a calendar file with all your coming work days. Open it to add them to your phone or computer calendar.">
            <CalendarPlus className="w-4 h-4" />Add all to my calendar
          </button>
        )}
      </PageHeader>

      {next && nextDays !== null && (
        <NextUp days={nextDays} title={next.eventName || "Program"} href={next.studio && !next.studio.current ? "/member/schedule" : `/member/programs/${next.id}`}
          sub={`${many && next.studio ? `${next.studio.name} · ` : ""}${next.typeName ? `${next.typeName} · ` : ""}${next.clientName} · ${fmtDate(nextWorkDay(next, now))}${placeOn(next, nextWorkDay(next, now)) ? ` · ${placeOn(next, nextWorkDay(next, now))}` : ""}`} />
      )}

      <Chips label="View" value={view} onChange={setView}
        options={[{ value: "calendar", label: "Calendar" }, { value: "list", label: "List", count: events.length }]} />

      {view === "calendar" ? (() => {
        const entries = myEntries(events, many);
        const key = `${ym.y}-${String(ym.m + 1).padStart(2, "0")}`;
        const month = entries.filter(e => e.date.startsWith(key)).sort((a, b) => a.date.localeCompare(b.date));
        return (
          <>
            <MonthCalendar year={ym.y} month={ym.m} onMonth={(y, m) => setYm({ y, m })} entries={entries} />
            {month.length === 0
              ? <EmptyState icon={CalendarDays} title="No work this month" text="Only the days you work show here. Swipe to another month." />
              : <Group title="My work days this month">{month.map(e => <EntryRow key={e.key} e={e} withDate />)}</Group>}
          </>
        );
      })() : <>
      <Chips label="Show" value={filter} onChange={setFilter}
        options={[{ value: "upcoming", label: "Coming up" }, { value: "all", label: "All", count: events.length }]} />

      {shown.length === 0 ? (
        <EmptyState icon={CalendarDays} title={filter === "upcoming" ? "Nothing coming up" : "No programs yet"} text="Your work days show up here." />
      ) : Object.entries(groups).map(([month, list]) => (
        <Group key={month} title={month}>
          {list.map(ev => {
            const at = listDay(ev, now), place = placeOn(ev, at);
            const d = daysUntil(at);
            const open = isOpen(ev, now) && d !== null;
            const elsewhere = !!ev.studio && !ev.studio.current;
            const clash = open ? clashWith(ev) : [];
            const rowCls = "flex-1 min-w-0 flex items-start gap-3 pl-4 sm:pl-5 pr-2 py-3.5 transition-colors";
            const Row = ({ children }: { children: React.ReactNode }) => elsewhere
              ? <div className={rowCls} title={`Switch to ${ev.studio!.name} (studio name in the menu) to open this program`}>{children}</div>
              : <Link href={`/member/programs/${ev.id}`} className={cn(rowCls, "hover:bg-[#F7F5FB]")}>{children}</Link>;
            return (
              <div key={`${ev.studio?.userId ?? ""}${ev.id}`} className="flex items-stretch">
              <Row>
                <DateBox date={at || undefined} />
                <span className="flex-1 min-w-0">
                  <span className="flex items-center gap-2">
                    <span className="text-[15px] font-semibold text-[#17151F] truncate">{ev.eventName || "Program"}</span>
                    <SideBadge side={mySide(ev)} short className="flex-shrink-0" />
                  </span>
                  {many && ev.studio && (
                    <span className="mt-0.5 flex items-center gap-1.5 text-[12px] font-semibold text-[#5B3FD0] min-w-0">
                      <StudioLogo url={ev.studio.logoUrl} name={ev.studio.name} size={16} className="rounded-[5px]" />
                      <span className="truncate">{ev.studio.name}</span>
                    </span>
                  )}
                  {elsewhere && <span className="block text-[11.5px] text-[#8A8599]">Switch studio to open</span>}
                  <span className="block text-xs text-[#6B6680] truncate">
                    <ProgramTypeText name={ev.typeName} />{ev.clientName}{place && <> · <MapPin className="inline w-3 h-3 -mt-0.5" /> {place}</>}
                    {ev.clientPhone && <> · <Phone className="inline w-3 h-3 -mt-0.5" /> {ev.clientPhone}</>}
                  </span>
                  {(ev.days.length > 1 || open || nextShift(ev)) && (
                    <span className="mt-1.5 flex flex-wrap gap-1">
                      {clash.length > 0 && (
                        <span className="text-[11px] px-2 py-0.5 rounded-full font-bold bg-[#FDECEF] text-[#C2304F]">Same day at {clash.join(", ")}</span>
                      )}
                      {open && nextShift(ev) && (
                        <span className="text-[11px] px-2 py-0.5 rounded-full font-bold bg-[#EEE8FD] text-[#5B3FD0]">{nextShift(ev)}</span>
                      )}
                      {open && (
                        <span className={cn("text-[11px] px-2 py-0.5 rounded-full font-bold",
                          d === 0 ? "bg-[#FDECEF] text-[#C2304F]" : d! <= 3 ? "bg-[#FBF2FA] text-[#823072]" : "bg-[#F5F3FA] text-[#4A4658]")}>
                          {d === 0 ? "Today" : d === 1 ? "Tomorrow" : `In ${d} days`}
                        </span>
                      )}
                      {ev.days.length > 1 && ev.days.map((x, i) => {
                        const dt = new Date(x);
                        return <span key={i} className="text-[11px] px-2 py-0.5 rounded-full font-semibold bg-[#F5F3FA] text-[#4A4658]">{isNaN(dt.getTime()) ? x : `${dt.getDate()} ${MONTHS_SHORT[dt.getMonth()]}`}</span>;
                      })}
                    </span>
                  )}
                </span>
                <StatusBadge status={ev.status} />
              </Row>
              {calDays(ev).length > 0 && (
                <button type="button" onClick={() => setCal(ev)} aria-label={`Add ${ev.eventName || "program"} to my calendar`} title="Add to my calendar"
                  className="w-12 flex-shrink-0 flex items-center justify-center text-[#6B6680] hover:bg-[#F7F5FB] hover:text-[#5B3FD0] transition-colors">
                  <CalendarPlus className="w-[18px] h-[18px]" />
                </button>
              )}
              </div>
            );
          })}
        </Group>
      ))}
      </>}

      <FormDrawer open={!!cal} onClose={() => setCal(null)} icon={CalendarPlus} color="red" title="Add to my calendar" sub={cal?.eventName || "Program"}
        footer={<button type="button" onClick={() => setCal(null)} className="flex-1 h-12 rounded-full bg-[#F1EFF6] hover:bg-[#E9E6F0] text-[#17151F] text-[15px] font-semibold">Close</button>}>
        {cal && (() => {
          const days = calDays(cal);
          return (
            <>
              {days.length > 1 && (
                <button type="button" onClick={() => downloadIcs(days, cal.id, cal.eventName || cal.bookingNumber)}
                  className="w-full h-12 mb-4 rounded-full bg-[#17151F] hover:bg-black text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2">
                  <Download className="w-4 h-4" />Add all {days.length} days (calendar file)
                </button>
              )}
              <div className="space-y-3">
                {days.map((d, i) => (
                  <div key={`${d.date}-${i}`} className="bg-white rounded-[20px] p-4 shadow-[0_1px_2px_rgba(22,18,40,.05),0_8px_24px_rgba(22,18,40,.05)]">
                    <div className="flex items-center gap-3">
                      <DateBox date={d.date} />
                      <div className="min-w-0">
                        <p className="text-[15px] font-semibold text-[#17151F] truncate">{d.title}</p>
                        <p className="text-[12.5px] text-[#6B6680] truncate">{fmtDate(d.date)}{d.location ? ` · ${d.location}` : ""}</p>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 mt-3">
                      <a href={googleCalendarUrl(d)} target="_blank" rel="noopener noreferrer"
                        className="h-11 rounded-full bg-[#EEE8FD] hover:bg-[#E2D9FC] text-[#5B3FD0] text-[13px] font-semibold inline-flex items-center justify-center gap-1.5">
                        <ExternalLink className="w-4 h-4 flex-shrink-0" />Google Calendar
                      </a>
                      <button type="button" onClick={() => downloadIcs([d], cal.id, `${d.title} ${d.date}`)}
                        className="h-11 rounded-full bg-[#F1EFF6] hover:bg-[#E9E6F0] text-[#17151F] text-[13px] font-semibold inline-flex items-center justify-center gap-1.5">
                        <Download className="w-4 h-4 flex-shrink-0" />Calendar file
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <p className="px-1 mt-4 text-xs text-[#6B6680] leading-relaxed">
                <b className="text-[#4A4658]">Google Calendar</b> opens with the day filled in — press Save there. <b className="text-[#4A4658]">Calendar file</b> downloads a file; open it to add the day to your phone, Apple or Outlook calendar. Entries are whole-day and do not change by themselves if the studio moves the date.
              </p>
            </>
          );
        })()}
      </FormDrawer>
    </div>
  );
}
