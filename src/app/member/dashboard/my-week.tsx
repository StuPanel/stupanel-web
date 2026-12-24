"use client";

/**
 * Member home (Faisal 6-DEC-2026): today's (or tomorrow's) work as one big card — when, where, who else is there and
 * what to bring — and the next 7 days as a strip, where the member can also say "I can't work this day".
 * Days off are the same list as Profile → Days I can't work; the studio sees them before giving a shift.
 */
import { ProgramTypeChip, ProgramTypeText } from "@/components/program-type";
import { useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarOff, Camera, Clock, Loader2, MapPin, Navigation, Package, Phone, Users } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { askConfirm, notify } from "@/components/feedback";
import { sideLabel } from "@/lib/coverage-side";
import { dayRange, type DayOff, type MemberPrefs } from "@/lib/member-prefs";

export type WeekItem = {
  bookingId: string; program: string; typeName?: string | null; part: string; side: string | null; location: string; mapUrl: string | null;
  client: { name: string; phone: string | null };
  shifts: { label: string; start: string | null; end: string | null; text: string }[];
  roles: string[]; gear: string[]; team: { id: string; name: string; role: string; phone: string | null }[];
};
export type WeekDay = { date: string; off: DayOff | null; items: WeekItem[] };
export type Week = { today: string; days: WeekDay[] };

const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MO = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const parts = (d: string) => { const x = new Date(`${d}T00:00:00Z`); return { wd: WD[x.getUTCDay()], n: x.getUTCDate(), mo: MO[x.getUTCMonth()] }; };
const fmtT = (t: string | null) => { const m = /^(\d{1,2}):(\d{2})$/.exec(t ?? ""); if (!m) return ""; const h = Number(m[1]); return `${h % 12 || 12}:${m[2]} ${h < 12 ? "AM" : "PM"}`; };
const timeOf = (it: WeekItem) => {
  const s = it.shifts.map(x => x.start).filter(Boolean).sort()[0] ?? null;
  const e = it.shifts.map(x => x.end).filter(Boolean).sort().slice(-1)[0] ?? null;
  return s ? `${fmtT(s)}${e ? ` – ${fmtT(e)}` : ""}` : it.shifts.map(x => x.label).filter(Boolean).join(", ");
};
const tel = (p: string) => `tel:${p.replace(/[^\d+]/g, "")}`;

/* ── Today / tomorrow ─────────────────────────────────────────────────────── */
export function TodayCard({ day, isToday }: { day: WeekDay; isToday: boolean }) {
  const more = day.items.length - 1;
  const it = day.items[0];
  const when = timeOf(it);
  const side = sideLabel(it.side);
  return (
    <section aria-label={isToday ? "Today's work" : "Tomorrow's work"} className="mb-6 rounded-[24px] overflow-hidden bg-white shadow-[0_1px_2px_rgba(22,18,40,.04),0_12px_32px_rgba(22,18,40,.06)] border border-[#EEEBF4]">
      {/* Top: when and what */}
      <div className={cn("px-5 pt-5 pb-4 text-white", isToday ? "bg-gradient-to-br from-[#6B4AE0] to-[#9B5CE6]" : "bg-gradient-to-br from-[#2D2A3E] to-[#4A4560]")}>
        <div className="flex flex-wrap items-center gap-2 text-[12.5px] font-semibold text-white/85">
          <span className={cn("h-6 px-2.5 rounded-full inline-flex items-center gap-1.5", isToday ? "bg-white/20" : "bg-white/15")}>
            {isToday && <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />}{isToday ? "Today" : "Tomorrow"}
          </span>
          {when && <span className="inline-flex items-center gap-1 whitespace-nowrap"><Clock className="w-3.5 h-3.5" />{when}</span>}
          <ProgramTypeChip name={it.typeName} dark className="sm:ml-auto" />
        </div>
        <h2 className="mt-2.5 text-[22px] sm:text-[24px] font-extrabold leading-tight tracking-tight">{it.part || it.program}</h2>
        <p className="mt-0.5 text-[13.5px] text-white/80 truncate">{[it.part ? it.program : "", side, it.roles.join(" · ")].filter(Boolean).join(" · ")}</p>
      </div>

      <div className="divide-y divide-[#EEEBF4]">
        {/* Where */}
        <div className="px-5 py-3.5 flex items-center gap-3">
          <span className="w-9 h-9 rounded-[12px] bg-[#FDECEF] text-[#C2304F] flex items-center justify-center flex-shrink-0"><MapPin className="w-4 h-4" /></span>
          <div className="min-w-0 flex-1">
            <p className="text-[11.5px] font-semibold text-[#8A8599]">Where</p>
            <p className="text-[14.5px] font-semibold text-[#17151F] truncate">{it.location || "Venue not added yet"}</p>
          </div>
          {it.mapUrl && (
            <a href={it.mapUrl} target="_blank" rel="noopener noreferrer" className="h-9 px-3.5 rounded-full bg-[#F5F3FA] hover:bg-[#EEE8FD] text-[#5B3FD0] text-[13px] font-semibold inline-flex items-center gap-1.5 flex-shrink-0">
              <Navigation className="w-3.5 h-3.5" />Map
            </a>
          )}
        </div>

        {/* The client */}
        {it.client.name && (
          <div className="px-5 py-3.5 flex items-center gap-3">
            <span className="w-9 h-9 rounded-[12px] bg-[#EEE8FD] text-[#5B3FD0] flex items-center justify-center flex-shrink-0"><Camera className="w-4 h-4" /></span>
            <div className="min-w-0 flex-1">
              <p className="text-[11.5px] font-semibold text-[#8A8599]">Client</p>
              <p className="text-[14.5px] font-semibold text-[#17151F] truncate">{it.client.name}</p>
            </div>
            {it.client.phone && (
              <a href={tel(it.client.phone)} aria-label={`Call ${it.client.name}`} className="h-9 px-3.5 rounded-full bg-[#E8F6EE] hover:bg-[#D6F0E1] text-[#1E7A4C] text-[13px] font-semibold inline-flex items-center gap-1.5 flex-shrink-0">
                <Phone className="w-3.5 h-3.5" />Call
              </a>
            )}
          </div>
        )}

        {/* Who else is there */}
        {it.team.length > 0 && (
          <div className="px-5 py-3.5">
            <p className="text-[11.5px] font-semibold text-[#8A8599] flex items-center gap-1.5 mb-2"><Users className="w-3.5 h-3.5" />With you</p>
            <div className="flex flex-wrap gap-2">
              {it.team.map(t => {
                const body = <><span className="w-6 h-6 rounded-full bg-[#EEE8FD] text-[#5B3FD0] text-[11px] font-bold flex items-center justify-center">{t.name.slice(0, 1).toUpperCase()}</span>
                  <span className="min-w-0"><span className="block text-[13px] font-semibold text-[#17151F] truncate max-w-[9rem]">{t.name}</span>{t.role && <span className="block text-[11px] text-[#8A8599] leading-tight">{t.role}</span>}</span>
                  {t.phone && <Phone className="w-3.5 h-3.5 text-[#1E7A4C] ml-1" />}</>;
                return t.phone
                  ? <a key={t.id} href={tel(t.phone)} aria-label={`Call ${t.name}`} className="h-11 pl-1.5 pr-3 rounded-full bg-[#F7F5FB] hover:bg-[#EEE8FD] inline-flex items-center gap-2">{body}</a>
                  : <span key={t.id} className="h-11 pl-1.5 pr-3 rounded-full bg-[#F7F5FB] inline-flex items-center gap-2">{body}</span>;
              })}
            </div>
          </div>
        )}

        {/* What to bring */}
        {it.gear.length > 0 && (
          <div className="px-5 py-3.5">
            <p className="text-[11.5px] font-semibold text-[#8A8599] flex items-center gap-1.5 mb-2"><Package className="w-3.5 h-3.5" />Bring</p>
            <div className="flex flex-wrap gap-1.5">
              {it.gear.map(g => <span key={g} className="h-7 px-3 rounded-full bg-[#FFF3E0] text-[#7A4800] text-[12.5px] font-semibold inline-flex items-center">{g}</span>)}
            </div>
          </div>
        )}

        <Link href={`/member/programs/${it.bookingId}`} className="px-5 py-3.5 flex items-center justify-between text-[13.5px] font-semibold text-[#5B3FD0] hover:bg-[#FBFAFE]">
          <span>Open program{more > 0 ? ` · ${more} more ${isToday ? "today" : "tomorrow"}` : ""}</span><ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </section>
  );
}

/* ── The next 7 days ──────────────────────────────────────────────────────── */
export function WeekStrip({ week, prefs, onPrefs }: {
  week: Week; prefs: MemberPrefs | null; onPrefs: (p: MemberPrefs) => void;
}) {
  const [sel, setSel] = useState(week.days[0]?.date ?? "");
  const [busy, setBusy] = useState(false);
  const day = week.days.find(d => d.date === sel) ?? week.days[0];
  if (!day) return null;

  async function save(items: DayOff[]) {
    setBusy(true);
    try {
      const r = await apiFetch(`${API}/member/days-off`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { notify((Array.isArray(d?.message) ? d.message[0] : d?.message) || "Couldn't save", { error: true }); return null; }
      onPrefs(d as MemberPrefs);
      return d as MemberPrefs;
    } catch { notify("Couldn't save — check your internet", { error: true }); return null; }
    finally { setBusy(false); }
  }
  async function markOff() {
    if (!prefs) return;
    const next = await save([...prefs.daysOff, { id: "", from: day.date, to: day.date }]);
    if (next) notify("Saved — the studio sees you can't work this day");
  }
  async function markFree() {
    if (!prefs || !day.off) return;
    const one = day.off.from === day.off.to;
    if (!one && !(await askConfirm({ title: "Remove these days off?", message: `${dayRange(day.off)} — the studio can give you work on all of these days again.`, confirmLabel: "Remove" }))) return;
    const next = await save(prefs.daysOff.filter(o => o.id !== day.off!.id));
    if (next) notify("You're free this day again");
  }

  const p = parts(day.date);
  const label = day.date === week.days[0]?.date ? "Today" : day.date === week.days[1]?.date ? "Tomorrow" : `${p.wd}, ${p.n} ${p.mo}`;

  return (
    <section aria-label="My week" className="mb-7">
      <div className="flex items-center justify-between mb-2.5 px-1">
        <h2 className="text-[17px] font-bold text-[#17151F]">My week</h2>
        <Link href="/member/schedule" className="text-[13px] font-semibold text-[#5B3FD0] inline-flex items-center gap-1">Full schedule <ArrowRight className="w-3.5 h-3.5" /></Link>
      </div>
      <div className="rounded-[22px] bg-white border border-[#EEEBF4] shadow-[0_1px_2px_rgba(22,18,40,.04)] p-2">
        {/* The 7 days */}
        <div role="tablist" aria-label="Pick a day" className="grid grid-cols-7 gap-1">
          {week.days.map((d, i) => {
            const x = parts(d.date);
            const on = d.date === sel;
            const work = d.items.length;
            return (
              <button key={d.date} type="button" role="tab" aria-selected={on} onClick={() => setSel(d.date)}
                aria-label={`${x.wd} ${x.n} ${x.mo}: ${work ? `${work} work` : d.off ? "not free" : "free"}`}
                className={cn("rounded-[16px] py-2 flex flex-col items-center gap-0.5 transition-colors min-w-0",
                  on ? "bg-[#17151F] text-white" : d.off ? "bg-[#FDF1F3] text-[#A82743] hover:bg-[#FBE4E9]" : "hover:bg-[#F5F3FA] text-[#17151F]")}>
                <span className={cn("text-[11px] font-semibold", on ? "text-white/70" : i === 0 ? "text-[#5B3FD0]" : "text-[#8A8599]")}>{i === 0 ? "Today" : x.wd}</span>
                <span className="text-[17px] font-extrabold tabular-nums leading-tight">{x.n}</span>
                <span className="h-2 flex items-center gap-0.5" aria-hidden>
                  {d.off ? <CalendarOff className={cn("w-2.5 h-2.5", on ? "text-[#FF9DB0]" : "text-[#C2304F]")} />
                    : Array.from({ length: Math.min(work, 3) }).map((_, k) => <span key={k} className={cn("w-1.5 h-1.5 rounded-full", on ? "bg-[#B9A6FF]" : "bg-[#7D5CEF]")} />)}
                </span>
              </button>
            );
          })}
        </div>

        {/* The chosen day */}
        <div className="mt-2 rounded-[16px] bg-[#F7F5FB] p-3">
          <div className="flex items-center gap-2 mb-2">
            <p className="text-[13px] font-bold text-[#17151F] flex-1">{label}</p>
            {day.off && <span className="h-6 px-2 rounded-full bg-[#FDECEF] text-[#A82743] text-[11.5px] font-bold inline-flex items-center gap-1"><CalendarOff className="w-3 h-3" />Not free</span>}
          </div>
          {day.items.length > 0 ? (
            <ul className="space-y-1.5">
              {day.items.map((it, i) => (
                <li key={`${it.bookingId}-${i}`}>
                  <Link href={`/member/programs/${it.bookingId}`} className="flex items-center gap-3 rounded-[12px] bg-white hover:bg-[#FBFAFE] px-3 py-2.5 border border-[#EEEBF4]">
                    <span className="w-1 self-stretch rounded-full bg-[#7D5CEF]" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13.5px] font-semibold text-[#17151F] truncate">{it.part ? `${it.part} · ${it.program}` : it.program}</span>
                      <span className="block text-[12px] text-[#6B6680] truncate"><ProgramTypeText name={it.typeName} />{[timeOf(it), it.location].filter(Boolean).join(" · ") || "Time and venue not added yet"}</span>
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#A29DB3] flex-shrink-0" />
                  </Link>
                </li>
              ))}
              {day.off && <li className="text-[12px] text-[#A82743] px-1">You marked this day as not free, but you have work on it. Tell the studio if you can&apos;t go.</li>}
            </ul>
          ) : day.off ? (
            <div className="flex items-center gap-3 flex-wrap">
              <p className="text-[13px] text-[#4A4658] flex-1 min-w-[12rem]">{day.off.note ? `${day.off.note} · ` : ""}{day.off.from === day.off.to ? "The studio won't give you work this day." : `Part of your days off (${dayRange(day.off)}).`}</p>
              <button type="button" disabled={busy || !prefs} onClick={markFree} className="h-9 px-3.5 rounded-full bg-white border border-[#E4E0EC] hover:bg-[#F5F3FA] text-[13px] font-semibold text-[#17151F] inline-flex items-center gap-1.5 disabled:opacity-50">
                {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}I&apos;m free again
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-3 flex-wrap">
              <p className="text-[13px] text-[#6B6680] flex-1 min-w-[12rem]">No work — you&apos;re free this day.</p>
              <button type="button" disabled={busy || !prefs} onClick={markOff} className="h-9 px-3.5 rounded-full bg-white border border-[#E4E0EC] hover:bg-[#FDF1F3] hover:border-[#F3C6D0] text-[13px] font-semibold text-[#A82743] inline-flex items-center gap-1.5 disabled:opacity-50">
                {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CalendarOff className="w-3.5 h-3.5" />}I can&apos;t work this day
              </button>
            </div>
          )}
        </div>
        <p className="mt-2 px-1 text-[11.5px] text-[#8A8599]">Days further ahead: <Link href="/member/profile#days-off" className="font-semibold text-[#5B3FD0]">Profile → Days I can&apos;t work</Link></p>
      </div>
    </section>
  );
}
