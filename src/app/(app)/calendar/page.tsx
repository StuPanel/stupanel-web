"use client";

import { cleanSide, daySide } from "@/lib/coverage-side";
import { CalendarDays as HeaderIcon } from "lucide-react";
import { EmptyState, Group, PageHeader } from "@/components/ui/apple";
import { EntryRow, MONTH_NAMES, MonthCalendar, sheetRange, type CalEntry } from "@/components/month-calendar";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays } from "lucide-react";
import Link from "next/link";
import { API_URL as API } from "@/lib/api";
import { isRec, nums, useSection, type Read } from "@/lib/use-section";


interface Booking {
  coverageSide?: string | null;
  id: string; bookingNumber: string; eventName: string; eventDate?: string | null; eventEndDate?: string | null; eventDays?: Day[];
  eventLocation?: string; status: string; clientName?: string;
  client?: { firstName: string; lastName: string };
}

const STATUS_COLORS: Record<string, { dot: string; badge: string; label: string }> = {
  inquiry:             { dot: "bg-[#C2304F]",   badge: "bg-[#FDECEF] text-[#C2304F]",     label: "Inquiry" },
  quote_sent:          { dot: "bg-[#9E3A8C]",    badge: "bg-[#FBF2FA] text-[#9E3A8C]",       label: "Quote Sent" },
  confirmed:           { dot: "bg-[#7D5CEF]",  badge: "bg-[#EEE8FD] text-[#5B3FD0]",   label: "Confirmed" },
  advance_received:    { dot: "bg-[#5B3FD0]",  badge: "bg-[#EEE8FD] text-[#5B3FD0]",   label: "Confirmed" },
  in_progress:         { dot: "bg-[#126B66]",   badge: "bg-[#E0F2F1] text-[#126B66]",     label: "Shooting" },
  editing:             { dot: "bg-[#1F5C99]",  badge: "bg-[#E6F0FB] text-[#1F5C99]",   label: "Editing" },
  ready_for_delivery:  { dot: "bg-[#7D5CEF]",    badge: "bg-[#7D5CEF] text-white",       label: "Ready" },
  delivered:           { dot: "bg-[#4A4658]",    badge: "bg-[#EEEDF2] text-[#4A4658]",       label: "Delivered" },
  completed:           { dot: "bg-[#1F8A5B]", badge: "bg-[#EEEDF2] text-[#4A4658]", label: "Completed" },
  cancelled:           { dot: "bg-[#8A2E2E]",     badge: "bg-[#F3E3E3] text-[#8A2E2E]",         label: "Cancelled" },
  refunded:            { dot: "bg-[#8A2E2E]",    badge: "bg-[#F3E3E3] text-[#8A2E2E]",       label: "Cancelled" },
};


type Day = { date?: string; eventType?: string; location?: string; side?: string; shifts?: { label?: string; start?: string; end?: string; assignments?: unknown[] }[] };
const fmtT = (t?: string) => { const m = /^(\d{1,2}):(\d{2})$/.exec(t ?? ""); if (!m) return ""; const h = Number(m[1]); return `${h % 12 || 12}:${m[2]} ${h < 12 ? "AM" : "PM"}`; };

const DATE = /^\d{4}-\d{2}-\d{2}/;
/** Every date from `a` to `b` that the sheet shows (`from` to `to`). */
function datesIn(a: string, b: string, from: string, to: string) {
  const out: string[] = [], last = b < to ? b : to;
  for (const d = new Date(`${a > from ? a : from}T00:00:00Z`); d.toISOString().slice(0, 10) <= last; d.setUTCDate(d.getUTCDate() + 1)) out.push(d.toISOString().slice(0, 10));
  return out;
}
type Month = { rows: Booking[]; from: string; to: string };
/** All of the month or nothing: fewer programs than the server counted is not the month. */
const readMonth: Read<Month> = (v, q) => (isRec(v) && nums(v.meta, ["total"]) && Array.isArray(v.data) && v.data.length === v.meta.total && v.data.every(b => isRec(b) && typeof b.id === "string" && typeof b.status === "string")
  ? { rows: v.data as unknown as Booking[], from: q.get("from")!, to: q.get("to")! } : null);

/** One calendar entry per day of a program; one without dated days stands on its dates, first to last. */
function toEntries(b: Booking, from: string, to: string): CalEntry[] {
  const sc = STATUS_COLORS[b.status] ?? STATUS_COLORS.inquiry;
  const client = b.client ? `${b.client.firstName} ${b.client.lastName ?? ""}`.trim() : b.clientName ?? "";
  const name = b.eventName || b.bookingNumber;
  const days = (Array.isArray(b.eventDays) ? b.eventDays : []).filter(d => DATE.test(d?.date ?? ""));
  const base = { dot: sc.dot, chip: sc.badge, badge: { label: sc.label, cls: sc.badge }, href: `/programs?view=${b.id}` };
  if (!days.length) {
    if (!b.eventDate) return [];
    const first = b.eventDate.slice(0, 10), end = (b.eventEndDate ?? "").slice(0, 10);
    return datesIn(first, end > first ? end : first, from, to).map(date => ({ ...base, key: `${b.id}-${date}`, date, title: name, side: cleanSide(b.coverageSide), sub: [client, b.eventLocation].filter(Boolean).join(" · ") }));
  }
  return days.map((d, i) => {
    const shifts = (d.shifts ?? []).map(s => [s.label, s.start && s.end ? `${fmtT(s.start)}–${fmtT(s.end)}` : ""].filter(Boolean).join(" ")).filter(Boolean);
    const people = new Set((d.shifts ?? []).flatMap(s => (s.assignments ?? []) as { id?: string }[]).map(a => a?.id).filter(Boolean)).size;
    return {
      ...base, key: `${b.id}-${i}`, date: d.date!.slice(0, 10), side: daySide(d, b.coverageSide), short: d.eventType || undefined, name,
      title: d.eventType && d.eventType.toLowerCase() !== name.toLowerCase() ? `${name} · ${d.eventType}` : name,
      sub: [client, shifts.join(", "), d.location || b.eventLocation, people ? `${people} on the team` : ""].filter(Boolean).join(" · "),
    };
  });
}

export default function CalendarPage() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  // ?date=YYYY-MM-DD (a day picked on the dashboard): that month, with the day open.
  const [openDay, setOpenDay] = useState<string | null>(null);
  useEffect(() => {
    const d = new URLSearchParams(window.location.search).get("date");
    if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
    const [y, m] = d.split("-").map(Number);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setYear(y); setMonth(m - 1); setOpenDay(d);
  }, []);

  // Every program with a day on the sheet, in one answer: whole, or it says that it did not load.
  const [from, to] = sheetRange(year, month);
  const asked = useSection(`${API}/bookings/calendar?from=${from}&to=${to}`, readMonth), loading = asked.state === "loading", failed = asked.state === "error";
  const entries = useMemo(() => asked.data?.rows.flatMap(b => toEntries(b, asked.data!.from, asked.data!.to)) ?? [], [asked.data]);
  const ym = `${year}-${String(month + 1).padStart(2, "0")}`;
  const thisMonth = entries.filter(e => e.date.startsWith(ym)).sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div>
      <PageHeader icon={HeaderIcon} color="red" title="Calendar" sub="Every day of every program — swipe the month to go back and forth" />
      <MonthCalendar year={year} month={month} onMonth={(y, m) => { setYear(y); setMonth(m); }} entries={entries} loading={loading} failed={failed ? asked.retry : undefined} openDay={openDay}
        emptyDay={() => <Link href="/programs" className="mt-4 inline-flex h-10 px-4 rounded-full bg-[#16141D] text-white text-sm font-semibold items-center">Add program</Link>} />
      {!failed && !loading && (thisMonth.length === 0 ? (
        <EmptyState icon={CalendarDays} title="No programs this month" text="Swipe to another month, or add a program."
          action={<Link href="/programs" className="inline-flex h-10 px-4 rounded-full bg-[#7D5CEF] hover:bg-[#6143CF] text-white text-sm font-semibold items-center">Add program</Link>} />
      ) : (
        <Group title={`${MONTH_NAMES[month]} — every program day`}>
          {thisMonth.map(e => <EntryRow key={e.key} e={e} withDate />)}
        </Group>
      ))}
    </div>
  );
}
