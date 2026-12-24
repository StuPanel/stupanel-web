"use client";

/** The next shoot large on the dark card, the days ahead by month, and what is done in its own list. */
import { ProgramTypeChip, ProgramTypeText } from "@/components/program-type";
import { useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight, MapPin } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/lib/format";
import { DateBox } from "@/components/ui/apple";
import { card } from "@/components/ui/profile-page";
import type { EditJob, MyWork, Shoot } from "@/lib/my-work";
import { DueChip } from "./editing";

const day = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { ...o, timeZone: "UTC" });
const add = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const gap = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
const nice = (r: string) => r.charAt(0).toUpperCase() + r.slice(1);
const FIRST = 8;

const role = (s: Shoot) => {
  // The role's name already carries the level ("Lead Cinematographer").
  return [nice(s.roles.map(x => x.toLowerCase()).join(", ")), s.ownSetup ? "own setup" : s.gear?.length ? s.gear.join(", ") : ""].filter(Boolean).join(", ");
};

export function Shoots({ d, go }: { d: MyWork; go: (t: "editing" | "money") => void }) {
  const [more, setMore] = useState(false);
  const [past, setPast] = useState(false);
  const [pastMore, setPastMore] = useState(false);
  const dated = d.shoots.coming.filter(s => s.date), undated = d.shoots.coming.filter(s => !s.date);
  const next = dated[0], rest = dated.slice(1);
  const shown = more ? rest : rest.slice(0, FIRST);
  const months = [...new Set(shown.map(s => s.date!.slice(0, 7)))];
  const strip = Array.from({ length: 14 }, (_, i) => add(d.today, i));
  const busy = new Set(dated.map(s => s.date!)), off = (x: string) => d.daysOff.some(o => x >= o.from && x <= o.to);
  const n = next ? gap(d.today, next.date!) : 0;
  const salaryReady = d.money.salaryReady ?? 0, ready = d.money.ready + salaryReady;
  const editing = d.editing.filter(e => e.status !== "delivered");

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-5 lg:items-start">
      <div className="min-w-0">
        <section className="sp-pop-in rounded-[26px] bg-[#143A34] text-white p-5 sm:p-7 mb-5" aria-label="Your next shoot">
          {next ? (
            <div className="flex flex-wrap items-end gap-x-6 gap-y-5">
              <div className="flex-1 min-w-[240px]">
                <div className="flex flex-wrap items-center gap-2"><p className="text-[14px] font-semibold text-white/80">{n === 0 ? "You shoot today" : n === 1 ? "Your next shoot is tomorrow" : `Your next shoot is in ${n} days`}</p><ProgramTypeChip name={next.typeName} dark /></div>
                <h2 className="mt-1.5 text-[22px] sm:text-[27px] font-extrabold tracking-[-0.02em] leading-tight break-words">{next.program}</h2>
                <p className="mt-2 text-[14px] text-white/85">{day(next.date!, { weekday: "short", day: "numeric", month: "short" })}{next.part ? `, ${next.part}` : ""}{next.shifts.length ? `. ${next.shifts.join(", ")}` : ""}</p>
                {next.place && (next.mapUrl
                  ? <a href={next.mapUrl} target="_blank" rel="noopener noreferrer" className="mt-0.5 text-[14px] text-white/85 underline decoration-white/40 underline-offset-2 hover:decoration-white inline-flex items-center gap-1"><MapPin className="w-3.5 h-3.5 flex-shrink-0" aria-hidden />{next.place}</a>
                  : <p className="mt-0.5 text-[14px] text-white/85">{next.place}</p>)}
                {role(next) && <p className="mt-0.5 text-[14px] text-white/85">{role(next)}</p>}
              </div>
              <div className="flex gap-2 w-full sm:w-auto">
                <Link href={`/programs/${next.bookingId}?tab=team`} className="sp-press flex-1 sm:flex-none h-11 px-5 rounded-full bg-white text-[#143A34] text-[14px] font-bold inline-flex items-center justify-center whitespace-nowrap">Open program</Link>
                <Link href={`/programs/${next.bookingId}?tab=raw`} className="sp-press flex-1 sm:flex-none h-11 px-5 rounded-full bg-white/12 hover:bg-white/20 text-white text-[14px] font-semibold inline-flex items-center justify-center whitespace-nowrap">Raw files</Link>
              </div>
            </div>
          ) : (
            <div>
              <h2 className="text-[22px] font-extrabold tracking-[-0.02em]">No shoot coming up</h2>
              <p className="mt-1.5 text-[14px] text-white/85">Put yourself on a shift in a program, like anyone on your team. It shows here at once.</p>
              <Link href="/programs" className="sp-press mt-4 h-11 px-5 rounded-full bg-white text-[#143A34] text-[14px] font-bold inline-flex items-center">See programs</Link>
            </div>
          )}
          <ol className="mt-5 pt-4 border-t border-white/12 grid grid-cols-7 lg:grid-cols-[repeat(14,minmax(0,1fr))] gap-1.5" aria-label="The next 14 days">
            {strip.map((x, i) => {
              const on = busy.has(x), away = off(x);
              return (
                <li key={x} className={cn("rounded-[12px] py-1.5 text-center", on ? "bg-white text-[#143A34]" : i === 0 ? "bg-white/12" : "")}
                  aria-label={`${day(x, { weekday: "long", day: "numeric", month: "long" })}${on ? ", you shoot" : away ? ", day off" : ""}`}>
                  <span className={cn("block text-[11px] font-semibold", on ? "text-[#143A34]/80" : "text-white/70")}>{day(x, { weekday: "short" })}</span>
                  <span className={cn("block text-[15px] font-bold tabular-nums", away && !on && "line-through text-white/60")}>{Number(x.slice(8))}</span>
                </li>
              );
            })}
          </ol>
        </section>

        {rest.length > 0 && (
          <section className={cn(card, "mb-5 overflow-hidden")} aria-label="After that">
            <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-2">
              <h2 className="text-[17px] font-bold text-[#17151F]">After that</h2>
              <Link href="/calendar" className="text-[13.5px] font-semibold text-[#5B3FD0] hover:underline">See in Calendar</Link>
            </div>
            {months.map(m => (
              <div key={m}>
                <h3 className="px-5 pt-3 pb-1 text-[13px] font-semibold text-[#6B6680]">{day(`${m}-01`, { month: "long", year: "numeric" })}</h3>
                <div className="divide-y divide-[#EEEBF4]">{shown.filter(s => s.date!.startsWith(m)).map((s, i) => <ShootRow key={`${s.bookingId}-${s.date}-${i}`} s={s} />)}</div>
              </div>
            ))}
            {rest.length > FIRST && !more && <button type="button" onClick={() => setMore(true)} className="w-full h-12 border-t border-[#EEEBF4] text-[14px] font-semibold text-[#5B3FD0] hover:bg-[#F7F5FB]">Show {rest.length - FIRST} more</button>}
          </section>
        )}
        {undated.length > 0 && (
          <section className={cn(card, "mb-5 overflow-hidden")} aria-label="No date yet">
            <h2 className="px-5 pt-4 pb-2 text-[17px] font-bold text-[#17151F]">No date yet</h2>
            <div className="divide-y divide-[#EEEBF4]">{undated.map((s, i) => <ShootRow key={i} s={s} />)}</div>
          </section>
        )}
        {d.shoots.pastTotal > 0 && (
          <section className={cn(card, "mb-5 overflow-hidden")} aria-label="Done">
            <button type="button" aria-expanded={past} onClick={() => setPast(p => !p)} className="w-full flex items-center gap-3 px-5 py-4 text-left hover:bg-[#F7F5FB]">
              <span className="flex-1 text-[17px] font-bold text-[#17151F]">Done</span>
              <span className="text-[14px] text-[#6B6680] tabular-nums">{d.shoots.pastTotal} {d.shoots.pastTotal === 1 ? "day" : "days"}</span>
              <ChevronDown className={cn("w-5 h-5 text-[#6B6680] transition-transform", past && "rotate-180")} aria-hidden />
            </button>
            {past && (
              <div className="sp-fade-in border-t border-[#EEEBF4]">
                <div className="divide-y divide-[#EEEBF4]">{(pastMore ? d.shoots.past : d.shoots.past.slice(0, FIRST)).map((s, i) => <ShootRow key={`${s.bookingId}-${s.date}-${i}`} s={s} />)}</div>
                {d.shoots.past.length > FIRST && !pastMore && <button type="button" onClick={() => setPastMore(true)} className="w-full h-12 border-t border-[#EEEBF4] text-[14px] font-semibold text-[#5B3FD0] hover:bg-[#F7F5FB]">Show {d.shoots.past.length - FIRST} more</button>}
                {pastMore && d.shoots.pastTotal > d.shoots.past.length && <p className="px-5 py-3 text-[13px] text-[#6B6680]">Older ones are on the Programs page.</p>}
              </div>
            )}
          </section>
        )}
      </div>

      <aside className="space-y-5 mb-5">
        <section className={cn(card, "p-5")} aria-label="Your pay">
          <p className="text-[14px] font-semibold text-[#4A4658]">Ready for you to take</p>
          <p className="mt-1 text-[30px] font-extrabold tracking-[-0.02em] text-[#17151F] tabular-nums leading-tight">{formatCurrency(ready)}</p>
          <p className="text-[13px] text-[#6B6680]">{ready > 0 ? (d.money.ready > 0 ? (salaryReady > 0 ? "For work you finished, and your salary" : "For work you finished") : "Your salary") : d.money.later > 0 ? `${formatCurrency(d.money.later)} comes after the work is done` : d.payTo === "studio" ? "Your pay stays in the studio's profit" : "Nothing waits right now"}</p>
          <button type="button" onClick={() => go("money")} className={cn("sp-press mt-4 w-full h-11 rounded-full text-[14px] font-semibold", ready > 0 ? "bg-[#7D5CEF] hover:bg-[#6B4AE0] text-white" : "bg-[#F1EFF6] hover:bg-[#E9E6F0] text-[#17151F]")}>See my money</button>
        </section>
        <section className={cn(card, "overflow-hidden")} aria-label="Your editing">
          <div className="flex items-center justify-between px-5 pt-4 pb-2"><h2 className="text-[17px] font-bold text-[#17151F]">Your editing</h2>{editing.length > 3 && <button type="button" onClick={() => go("editing")} className="text-[13.5px] font-semibold text-[#5B3FD0]">See all {editing.length}</button>}</div>
          {editing.length ? <div className="divide-y divide-[#EEEBF4]">{editing.slice(0, 3).map(e => <EditLine key={e.id} e={e} today={d.today} />)}</div> : <p className="px-5 pb-5 text-[14px] text-[#6B6680]">Nothing to edit right now.</p>}
        </section>
      </aside>
    </div>
  );
}

function ShootRow({ s }: { s: Shoot }) {
  return (
    <Link href={`/programs/${s.bookingId}?tab=team`} className="flex items-center gap-3.5 px-5 py-3 hover:bg-[#F7F5FB] transition-colors">
      <DateBox date={s.date ? `${s.date}T12:00:00` : null} />
      <span className="flex-1 min-w-0">
        <span className="block text-[15px] font-semibold text-[#17151F] truncate">{s.program}{s.part && !s.program.toLowerCase().includes(s.part.toLowerCase()) ? `, ${s.part}` : ""}</span>
        <span className="block text-[13px] text-[#6B6680] truncate"><ProgramTypeText name={s.typeName} />{[role(s), s.shifts.join(", ")].filter(Boolean).join(". ")}{!s.booked ? ". Not confirmed yet" : ""}</span>
      </span>
      {!!s.worth && <span className="text-right flex-shrink-0">
        <span className="block text-[15px] font-bold text-[#17151F] tabular-nums">{formatCurrency(s.worth)}</span>
        {(s.inProfit || (s.forDays ?? 1) > 1) && <span className="block text-[12px] text-[#6B6680]">{s.inProfit ? "in profit" : `for ${s.forDays} days`}</span>}
      </span>}
      <ChevronRight className="w-4 h-4 text-[#A29DB3] flex-shrink-0 max-sm:hidden" aria-hidden />
    </Link>
  );
}

function EditLine({ e, today }: { e: EditJob; today: string }) {
  return (
    <Link href={`/my-work/editing/${e.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-[#F7F5FB] transition-colors">
      <span className="flex-1 min-w-0">
        <span className="block text-[14.5px] font-semibold text-[#17151F] truncate">{e.items.join(", ") || (e.role === "photo_editor" ? "Photo editing" : "Video editing")}</span>
        <span className="block text-[13px] text-[#6B6680] truncate">{e.program}</span>
      </span>
      <DueChip e={e} today={today} />
    </Link>
  );
}
