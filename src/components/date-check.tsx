"use client";

/**
 * Dashboard "Is the date free?" (Faisal 2-DEC-2026). Small by default: one line with quick dates.
 * Each date added becomes one row: status, then free photographers / cinematographers / drone / assistants
 * and gear as small counts. Tap a row for the details: programs, enquiries, who is free or busy, gear.
 * "Day" / "Night" narrows it to one shift. Data: GET /dashboard/date-check?dates=YYYY-MM-DD,...
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Aperture, CalendarSearch, Camera, ChevronDown, Loader2, Plane, Plus, Target, UserRound, Video, X } from "lucide-react";
import { API_URL as API } from "@/lib/api";
import { isRec, useSection, type Read } from "@/lib/use-section";
import { addDays, daysBetween, plainDay, useReturn } from "@/lib/studio-day";
import { localDateStr } from "@/lib/format";
import { NotLoaded } from "@/components/ui/section-state";
import { cn } from "@/lib/utils";

type Person = { id: string; name: string };
/** Who is free / working / off and how much gear is free: for the whole day ("") and for each shift. */
type View = {
  roles: { role: string; total: number; free: Person[]; busy: (Person & { program: string })[]; off: Person[] }[];
  gear: { kind: string; name: string; total: number; free: number }[];
};
export type DateCheckDay = {
  date: string;
  programs: { id: string; name: string; side?: string | null; shifts: string[] }[];
  /** Every open enquiry for this day. */
  leads: { id: string; name: string }[]; leadCount: number;
  shifts: string[];
  views: Record<string, View>;
};

const ROLE: Record<string, { short: string; many: string; icon: typeof Camera }> = {
  photographer: { short: "Photo", many: "Photographers", icon: Camera },
  cinematographer: { short: "Video", many: "Cinematographers", icon: Video },
  drone_pilot: { short: "Drone", many: "Drone pilots", icon: Plane },
  assistant: { short: "Assist", many: "Assistants", icon: UserRound },
};
const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MO = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const KEY = "sp_date_check";
const ENQUIRIES = 5;
type Answer = { today: string; day: DateCheckDay };
/** One day, and only the day that was asked for. */
const readDay: Read<Answer> = (v, q) => {
  const d = isRec(v) && Array.isArray(v.dates) ? v.dates[0] : null;
  return isRec(v) && typeof v.today === "string" && isRec(d) && d.date === q.get("dates") && ["programs", "leads", "shifts"].every(k => Array.isArray(d[k])) && typeof d.leadCount === "number" && isRec(d.views) ? { today: v.today, day: d as unknown as DateCheckDay } : null;
};

/** Quick picks: tomorrow, the coming Friday and Saturday. */
function quick(today: string): { key: string; label: string }[] {
  const wd = plainDay(today).getUTCDay(), next = (to: number) => addDays(today, ((to - wd + 7) % 7) || 7);
  const list = [{ key: addDays(today, 1), label: "Tomorrow" }, { key: next(5), label: "Friday" }, { key: next(6), label: "Saturday" }];
  return list.filter((x, i) => list.findIndex(y => y.key === x.key) === i);
}

/** `today`: the studio's own day, from the dashboard. */
export function DateCheck({ today: given }: { today?: string }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [data, setData] = useState<Record<string, Answer | null>>({});
  const [chosen, setShift] = useState<string>("");
  const [open, setOpen] = useState<string | null>(null);
  /** Goes up when the person comes back to the page: what is free may have changed meanwhile. */
  const [gen, setGen] = useState(0);
  useReturn(() => setGen(g => g + 1), 3_000);
  const today = given ?? Object.values(data).find(Boolean)?.today ?? localDateStr();
  const dates = useMemo(() => picked.filter(k => k >= today).slice(0, 3), [picked, today]);

  // The dates stay for next time (this browser only).
  const loaded = useRef(false);
  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    try { const s = JSON.parse(localStorage.getItem(KEY) || "[]");
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (Array.isArray(s)) setPicked([...new Set(s.filter((k: unknown): k is string => typeof k === "string" && /^\d{4}-\d{2}-\d{2}$/.test(k)))]); } catch { /* private window */ }
  }, []);
  const save = (ds: string[]) => { try { localStorage.setItem(KEY, JSON.stringify(ds)); } catch { /* private window */ } return ds; };
  const got = useCallback((k: string, d: Answer | null) => setData(prev => (prev[k] === d ? prev : { ...prev, [k]: d })), []);

  const add = (k: string) => { if (!k || k < today || dates.includes(k)) return; setPicked(save([...dates, k].sort().slice(-3))); setOpen(k); };
  const remove = (k: string) => { setPicked(save(dates.filter(x => x !== k))); if (open === k) setOpen(null); };
  const shifts = useMemo(() => [...new Set(dates.flatMap(k => data[k]?.day.shifts ?? []))], [dates, data]);
  const shift = shifts.includes(chosen) ? chosen : "";
  const picks = quick(today).filter(q => !dates.includes(q.key));

  return (
    <section aria-labelledby="dc-title" className="sp-rise rounded-[24px] bg-white border border-[#14102A]/[0.06] shadow-[0_1px_2px_rgba(20,16,42,0.04),0_18px_40px_-24px_rgba(20,16,42,0.18)] p-4 sm:px-6 sm:py-5">
      <div className="flex flex-col md:flex-row md:items-center gap-3 md:gap-5">
        <div className="flex items-center gap-3 min-w-0 md:flex-1">
          <span className="w-10 h-10 rounded-[13px] bg-[#14102A] text-[#E9C27A] flex items-center justify-center flex-shrink-0"><CalendarSearch className="w-[18px] h-[18px]" /></span>
          <div className="min-w-0">
            <h2 id="dc-title" className="text-[16px] font-semibold tracking-[-0.01em] text-[#14102A] leading-tight">Is the date free?</h2>
            <p className="text-[12.5px] text-[#9591A8] leading-snug truncate">Free team and gear for any date</p>
          </div>
        </div>

        {shifts.length > 1 && dates.length > 0 && (
          <div role="radiogroup" aria-label="Shift" className="self-start md:self-auto inline-flex p-0.5 rounded-full bg-[#F3F1F8] flex-shrink-0">
            {["", ...shifts].map(s => (
              <button key={s || "all"} type="button" role="radio" aria-checked={shift === s} onClick={() => setShift(s)}
                className={cn("h-9 px-3 rounded-full text-[12.5px] font-semibold transition-colors", shift === s ? "bg-white text-[#14102A] shadow-[0_1px_3px_rgba(20,16,42,.12)]" : "text-[#5E5A72] hover:text-[#14102A]")}>
                {s || "Whole day"}
              </button>
            ))}
          </div>
        )}

        {/* Quick dates and a date picker */}
        {dates.length < 3 && (
          <div className="grid grid-cols-4 md:flex gap-1.5 md:gap-2">
            {picks.map(q => { const d = plainDay(q.key); return (
              <button key={q.key} type="button" onClick={() => add(q.key)}
                className="h-11 md:h-10 px-2 md:px-3.5 rounded-[12px] md:rounded-full bg-[#F3F1F8] hover:bg-[#ECE8F6] active:scale-[.97] transition text-[#14102A] flex md:inline-flex flex-col md:flex-row items-center justify-center md:gap-1.5 leading-none">
                <span className="text-[12.5px] md:text-[13px] font-semibold">{q.label}</span>
                <span className="text-[11px] md:text-[12.5px] text-[#9591A8] mt-0.5 md:mt-0 tabular-nums">{d.getUTCDate()} {MO[d.getUTCMonth()]}</span>
              </button>
            ); })}
            <label className="relative h-11 md:h-10 px-2 md:px-3.5 rounded-[12px] md:rounded-full bg-[#14102A] hover:bg-[#2A2540] text-white text-[12.5px] md:text-[13px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer focus-within:ring-4 focus-within:ring-[#7D5CEF]/30">
              <Plus className="w-4 h-4" />Date
              <input type="date" min={today} aria-label="Pick a date to check" onChange={e => { add(e.target.value); e.target.value = ""; }}
                onClick={e => { try { (e.target as HTMLInputElement).showPicker?.(); } catch { /* older browser */ } }}
                className="absolute inset-0 opacity-0 cursor-pointer" />
            </label>
          </div>
        )}
      </div>

      {dates.length > 0 && (
        <div className="mt-4">
          <ul className="rounded-[18px] border border-[#14102A]/[0.07] divide-y divide-[#14102A]/[0.06] overflow-hidden">
            {dates.map((k, i) => <Row key={k} k={k} today={today} gen={gen} got={got} shift={shift} i={i} open={open === k} onToggle={() => setOpen(open === k ? null : k)} onRemove={() => remove(k)} />)}
          </ul>
        </div>
      )}
    </section>
  );
}

/** One day asks for itself: each time it is added, and again when the person comes back. */
function Row({ k, today, gen, got, shift, i, open, onToggle, onRemove }: { k: string; today: string; gen: number; got: (k: string, d: Answer | null) => void; shift: string; i: number; open: boolean; onToggle: () => void; onRemove: () => void }) {
  const s = useSection(`${API}/dashboard/date-check?dates=${k}`, readDay, gen), answer = s.data, d = answer?.day;
  useEffect(() => { got(k, answer); }, [got, k, answer]);
  const [all, setAll] = useState(false);
  const date = plainDay(k), name = `${date.getUTCDate()} ${MO[date.getUTCMonth()]}`;
  const days = daysBetween(today, k);
  const when = days === 0 ? "Today" : days === 1 ? "Tomorrow" : `in ${days} days`;

  const view = useMemo(() => {
    if (!d) return null;
    const v = d.views[shift] ?? d.views[""] ?? { roles: [], gear: [] };
    const programs = d.programs.filter(p => !shift || !p.shifts.length || p.shifts.includes(shift));
    const order = ["photographer", "cinematographer", "drone_pilot", "assistant"];
    const roles = v.roles.filter(r => r.total > 0).sort((a, b) => (order.indexOf(a.role) + 1 || 9) - (order.indexOf(b.role) + 1 || 9));
    const gear = v.gear;
    const gearFree = gear.reduce((n, g) => n + g.free, 0), gearAll = gear.reduce((n, g) => n + g.total, 0);
    const photo = roles.find(r => r.role === "photographer");
    const status = programs.length === 0 ? { t: "Free", c: "bg-[#E4F6EE] text-[#177A52]" }
      : photo && photo.free.length === 0 ? { t: "Full", c: "bg-[#FDECEF] text-[#B32A49]" }
      : { t: `${programs.length} booked`, c: "bg-[#FFF3D9] text-[#8A5A00]" };
    return { programs, roles, gear, gearFree, gearAll, status };
  }, [d, shift]);

  return (
    <li className="sp-rise bg-white" style={{ animationDelay: `${i * 60}ms` }}>
      <div className="flex items-center gap-3 px-3 sm:px-4 py-3">
        <button type="button" onClick={onToggle} aria-expanded={open} className="flex-1 min-w-0 flex flex-col md:flex-row md:items-center gap-2.5 md:gap-4 text-left">
          <span className="flex items-center gap-3 md:w-[210px] flex-shrink-0">
            <span className="w-11 h-11 rounded-[12px] bg-[#F3F1F8] flex flex-col items-center justify-center flex-shrink-0">
              <span className="text-[10px] font-semibold text-[#9591A8] leading-none">{WD[date.getUTCDay()]}</span>
              <span className="text-[17px] font-bold text-[#14102A] leading-none mt-0.5 tabular-nums">{date.getUTCDate()}</span>
            </span>
            <span className="min-w-0">
              <span className="block text-[14px] font-semibold text-[#14102A] leading-tight">{name}</span>
              <span className="text-[12px] text-[#9591A8] inline-flex items-center gap-1">{when}{s.busy && view && <Loader2 className="w-3 h-3 animate-spin" aria-label="Checking again" />}</span>
            </span>
            {view ? <span className={cn("ml-auto md:ml-1 h-6 px-2 rounded-full text-[11.5px] font-bold inline-flex items-center flex-shrink-0", view.status.c)}>{view.status.t}</span>
              : s.state === "error" ? <span className="ml-auto md:ml-1 h-6 px-2 rounded-full text-[11.5px] font-bold inline-flex items-center flex-shrink-0 bg-[#F3F1F8] text-[#5E5A72]">Not known</span>
              : <span role="status" aria-label={`Checking ${name}`} className="ml-auto md:ml-1 h-6 w-14 rounded-full sp-skel" />}
          </span>

          {/* Free counts */}
          <span className="grid grid-cols-5 gap-1.5 md:flex md:gap-2 md:flex-1">
            {view ? <>
              {view.roles.map(r => { const R = ROLE[r.role] ?? { short: r.role, many: r.role, icon: UserRound }; const none = r.free.length === 0; return (
                <span key={r.role} aria-label={`${r.free.length} of ${r.total} ${R.many.toLowerCase()} free`}
                  className={cn("h-9 rounded-[10px] px-1.5 md:px-2 inline-flex items-center justify-center md:justify-start gap-1 md:gap-1.5 text-[13px] font-semibold tabular-nums", none ? "bg-[#FDECEF] text-[#B32A49]" : "bg-[#F1FAF5] text-[#177A52]")}>
                  <R.icon className="w-3.5 h-3.5 flex-shrink-0" /><span>{r.free.length}<span className="opacity-50 font-medium">/{r.total}</span></span>
                  <span className="hidden lg:inline text-[12px] font-medium text-[#5E5A72]">{R.short}</span>
                </span>
              ); })}
              {view.gearAll > 0 && (
                <span aria-label={`${view.gearFree} of ${view.gearAll} gear free`} className="h-9 rounded-[10px] px-2 inline-flex items-center justify-center md:justify-start gap-1.5 text-[13px] font-semibold tabular-nums bg-[#F3F1F8] text-[#14102A]">
                  <Aperture className="w-3.5 h-3.5 text-[#5B3FD0]" /><span>{view.gearFree}<span className="opacity-50 font-medium">/{view.gearAll}</span></span>
                  <span className="hidden lg:inline text-[12px] font-medium text-[#5E5A72]">Gear</span>
                </span>
              )}
            </> : s.state === "error" ? null : Array.from({ length: 5 }, (_, j) => <span key={j} className="h-9 rounded-[10px] sp-skel md:w-16" />)}
          </span>
        </button>
        <span className="flex items-center gap-0.5 self-start md:self-center flex-shrink-0">
          <button type="button" onClick={onToggle} aria-label={open ? "Hide details" : "Show details"} className="w-9 h-9 rounded-full hover:bg-[#F3F1F8] flex items-center justify-center text-[#9591A8]">
            <ChevronDown className={cn("w-4 h-4 transition-transform duration-200", open && "rotate-180")} />
          </button>
          <button type="button" onClick={onRemove} aria-label={`Remove ${name}`} className="w-9 h-9 rounded-full hover:bg-[#F3F1F8] flex items-center justify-center text-[#9591A8]"><X className="w-4 h-4" /></button>
        </span>
      </div>

      {s.state === "error" && <NotLoaded what={`What is free on ${name} did not load.`} onRetry={s.retry} className="px-4 pb-4" />}

      {open && view && (
        <div className="sp-fade-in px-3 sm:px-4 pb-4 pt-1 grid md:grid-cols-2 gap-4 md:gap-6">
          <div className="space-y-1.5">
            <p className="text-[11.5px] font-bold text-[#9591A8]">On this date</p>
            {view.programs.length === 0 && d!.leads.length === 0 && <p className="text-[13px] text-[#5E5A72]">Nothing booked yet.</p>}
            {view.programs.map(p => (
              <Link key={p.id} href={`/programs/${p.id}`} className="flex items-center gap-2.5 px-3 h-10 rounded-[12px] bg-[#F8F7FB] hover:bg-[#F1EEF8] transition-colors">
                <span className="w-1.5 h-5 rounded-full bg-[#7D5CEF] flex-shrink-0" />
                <span className="min-w-0 flex-1 text-[13.5px] font-semibold text-[#14102A] truncate">{p.name}</span>
                <span className="text-[12px] text-[#9591A8] flex-shrink-0">{[p.shifts.join(", "), p.side].filter(Boolean).join(" · ")}</span>
              </Link>
            ))}
            {d!.leadCount > 1 && <p className="pt-1 text-[11.5px] font-bold text-[#9591A8]">{d!.leadCount} enquiries</p>}
            {(all ? d!.leads : d!.leads.slice(0, ENQUIRIES)).map(l => (
              <Link key={l.id} href={`/leads?open=${l.id}`} className="flex items-center gap-2.5 px-3 h-10 rounded-[12px] bg-[#FFF1EA] hover:bg-[#FFE7DB] text-[#B4471A] text-[13px] font-semibold">
                <Target className="w-4 h-4 flex-shrink-0" /><span className="truncate">Enquiry: {l.name}</span>
              </Link>
            ))}
            {d!.leads.length > ENQUIRIES && <button type="button" onClick={() => setAll(v => !v)} className="h-9 px-3 rounded-full text-[13px] font-semibold text-[#B4471A] hover:bg-[#FFF1EA]">{all ? "Show fewer enquiries" : `Show all ${d!.leadCount} enquiries`}</button>}
            <div className="flex gap-2 pt-1.5">
              <Link href={`/programs?new=1&date=${k}`} className="h-9 px-3.5 rounded-full bg-[#14102A] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 hover:bg-[#2A2540]"><Plus className="w-3.5 h-3.5" />New program</Link>
              <Link href={`/calendar?date=${k}`} className="h-9 px-3.5 rounded-full text-[13px] font-semibold text-[#5B3FD0] hover:bg-[#F1ECFF] inline-flex items-center">Calendar</Link>
            </div>
          </div>
          <div className="space-y-2.5">
            {view.roles.map(r => { const R = ROLE[r.role] ?? { short: r.role, many: r.role, icon: UserRound }; return (
              <div key={r.role}>
                <p className="text-[11.5px] font-bold text-[#9591A8] pb-1">{R.many}</p>
                <div className="flex flex-wrap gap-1">
                  {r.free.map(p => <span key={p.id} className="h-7 px-2.5 rounded-full bg-[#E4F6EE] text-[#177A52] text-[12px] font-semibold inline-flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-[#2FA36B]" />{p.name}</span>)}
                  {r.busy.map(p => <span key={p.id} title={p.program} className="h-7 px-2.5 rounded-full bg-[#F3F1F8] text-[#8A869B] text-[12px] font-medium inline-flex items-center">{p.name} · {p.program}</span>)}
                  {r.off.map(p => <span key={p.id} className="h-7 px-2.5 rounded-full bg-[#FDF0F3] text-[#B32A49] text-[12px] font-medium inline-flex items-center">{p.name} · off</span>)}
                </div>
              </div>
            ); })}
            {view.gear.length > 0 && (
              <div>
                <p className="text-[11.5px] font-bold text-[#9591A8] pb-1">Gear</p>
                <div className="flex flex-wrap gap-1">
                  {view.gear.map(g => <span key={g.kind} className={cn("h-7 px-2.5 rounded-full text-[12px] font-semibold inline-flex items-center gap-1", g.free ? "bg-white border border-[#14102A]/[0.1] text-[#14102A]" : "bg-[#F3F1F8] text-[#9591A8]")}>{g.name}<span className={cn("tabular-nums", g.free && "text-[#177A52]")}>{g.free}/{g.total}</span></span>)}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </li>
  );
}
