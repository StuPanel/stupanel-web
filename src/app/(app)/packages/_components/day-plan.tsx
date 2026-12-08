"use client";

/**
 * A team for each day of a package (Faisal 8-DEC-2026).
 * One card per day: one place, or two (bride's side and groom's side, each with its own team);
 * a place has shifts, a shift has the roles it needs. People are chosen later, in the program.
 */
import { Copy, Film, Minus, Plus, Trash2, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { Hint } from "@/components/ui/hint";
import { timeRange, type StudioShift } from "@/lib/shifts";
import { TEAM_ROLES } from "../../team/_components/rate-card";
import { CREW_LEVELS, crewKey, crewLabel, planTotals, sortCrew, type PlanCrew, type PlanDay, type PlanPlace, type PlanShift } from "./summary";

export type RoleOption = { id: string; label: string };

const uid = () => Math.random().toString(36).slice(2, 10);
const SIDE = {
  bride: { label: "Bride's side", text: "text-[#B42335]", dot: "bg-[#B42335]", box: "bg-[#FFF6F7] border-[#F8DADF]" },
  groom: { label: "Groom's side", text: "text-[#1F5C99]", dot: "bg-[#1F5C99]", box: "bg-[#F3F8FE] border-[#D6E6F7]" },
} as const;

export const shiftOf = (s: StudioShift, crew: PlanCrew[] = []): PlanShift => ({ id: uid(), label: s.name, start: s.start, end: s.end, crew });
/** A day as it starts: one place, the studio's first shift, and the team the package already had. */
export const newDay = (name: string, shifts: StudioShift[], crew: PlanCrew[] = []): PlanDay => ({
  id: uid(), name, places: [{ side: null, shifts: shifts[0] ? [shiftOf(shifts[0], crew.map(c => ({ ...c })))] : [] }],
});
const copyPlace = (p: PlanPlace, side: PlanPlace["side"]): PlanPlace => ({ side, shifts: p.shifts.map(s => ({ ...s, id: uid(), crew: s.crew.map(c => ({ ...c })) })) });

const pick = "h-11 rounded-[14px] border border-dashed border-[#B9B2CC] bg-transparent px-3 text-[14px] font-semibold text-[#5B3FD0] cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[#7D5CEF]/40";
const round = "w-10 h-10 sm:w-9 sm:h-9 rounded-full border border-[#E4E0EC] bg-white text-[#4A4658] flex items-center justify-center hover:bg-[#F5F3FA] flex-shrink-0";

function RoleRow({ c, name, onCount, onLevel, onRemove }: { c: PlanCrew; /** The role's name without the level */ name: string; onCount: (n: number) => void; onLevel: (level?: string) => void; onRemove: () => void }) {
  const Icon = TEAM_ROLES.find(r => r.id === c.role)?.icon ?? User;
  const label = crewLabel(c.role, c.level, name);
  return (
    <div className="flex items-center gap-2 p-2 rounded-[14px] bg-white shadow-[0_1px_2px_rgba(23,21,31,.05)]">
      <span aria-hidden className="w-9 h-9 rounded-[11px] bg-[#EEE8FD] text-[#5B3FD0] hidden min-[420px]:flex items-center justify-center flex-shrink-0"><Icon className="w-[18px] h-[18px]" /></span>
      <span className="flex-1 min-w-0 pl-1.5 min-[420px]:pl-0">
        <span className="block text-[14px] leading-5 font-bold text-[#17151F] truncate">{name}</span>
        <select aria-label={`Level of ${name}`} value={c.level ?? ""} onChange={e => onLevel(e.target.value || undefined)}
          className={cn("block h-7 -ml-1 pl-1 pr-0.5 max-w-full rounded-[8px] bg-transparent text-[12px] font-semibold cursor-pointer outline-none hover:bg-[#F5F3FA] focus-visible:ring-2 focus-visible:ring-[#7D5CEF]/40", c.level ? "text-[#5B3FD0]" : "text-[#6B6680]")}>
          <option value="">No level</option>
          {CREW_LEVELS.map(l => <option key={l.id} value={l.id}>{l.label}</option>)}
          {c.level && !CREW_LEVELS.some(l => l.id === c.level) && <option value={c.level}>{crewLabel("", c.level, "").trim()}</option>}
        </select>
      </span>
      <button type="button" onClick={() => (c.count > 1 ? onCount(c.count - 1) : onRemove())} aria-label={c.count > 1 ? `One fewer ${label}` : `Remove ${label}`} className={cn(round, c.count === 1 && "text-[#C2304F]")}>
        {c.count > 1 ? <Minus className="w-4 h-4" /> : <Trash2 className="w-4 h-4" />}
      </button>
      <span aria-live="polite" className="w-5 text-center text-[15px] font-extrabold tabular-nums text-[#17151F]">{c.count}</span>
      <button type="button" onClick={() => onCount(Math.min(99, c.count + 1))} aria-label={`One more ${label}`} className={round}><Plus className="w-4 h-4" /></button>
    </div>
  );
}

function PlaceBox({ day, place, onChange, roles, shifts }: {
  day: string; place: PlanPlace; onChange: (p: PlanPlace) => void; roles: RoleOption[]; shifts: StudioShift[];
}) {
  const side = place.side ? SIDE[place.side] : null;
  const where = side ? `${day}, ${side.label}` : day;
  const people = place.shifts.reduce((n, s) => Math.max(n, s.crew.reduce((a, c) => a + c.count, 0)), 0);
  const setShift = (id: string, p: Partial<PlanShift>) => onChange({ ...place, shifts: place.shifts.map(s => (s.id === id ? { ...s, ...p } : s)) });
  const free = shifts.filter(s => !place.shifts.some(x => x.label.toLowerCase() === s.name.toLowerCase()));
  const roleLabel = (id: string) => roles.find(r => r.id === id)?.label ?? id;
  return (
    <div className={cn("rounded-[18px] border p-3 space-y-3", side ? side.box : "bg-[#F8F7FB] border-[#EEEBF4]")}>
      {side && (
        <div className="flex items-center gap-2">
          <span aria-hidden className={cn("w-2 h-2 rounded-full", side.dot)} />
          <span className={cn("text-[14px] font-extrabold", side.text)}>{side.label}</span>
          <span className="ml-auto text-[12px] font-semibold text-[#6B6680]">{people} {people === 1 ? "person" : "people"}</span>
        </div>
      )}
      {place.shifts.map(s => {
        const known = shifts.some(x => x.name === s.label);
        // A role can be on the list once for each level (and once without one).
        const freeLevel = (role: string) => ["", ...CREW_LEVELS.map(l => l.id)].find(l => !s.crew.some(c => crewKey(c) === `${role}|${l}`));
        const left = roles.filter(r => freeLevel(r.id) !== undefined);
        const setLevel = (c: PlanCrew, level?: string) => {
          const twin = s.crew.find(x => x !== c && x.role === c.role && (x.level ?? "") === (level ?? ""));
          const next = twin
            ? s.crew.filter(x => x !== c).map(x => (x === twin ? { ...x, count: Math.min(99, x.count + c.count) } : x))
            : s.crew.map(x => (x === c ? { role: c.role, ...(level ? { level } : {}), count: c.count } : x));
          setShift(s.id, { crew: sortCrew(next) });
        };
        return (
          <div key={s.id} className="space-y-2">
            <div className="flex items-center gap-2">
              <select aria-label={`Shift for ${where}`} value={s.label}
                onChange={e => { const n = shifts.find(x => x.name === e.target.value); if (n) setShift(s.id, { label: n.name, start: n.start, end: n.end }); }}
                className="h-10 max-w-[45%] rounded-full border border-[#E4E0EC] bg-white pl-3.5 pr-2 text-[13px] font-bold text-[#17151F] cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[#7D5CEF]/40">
                {!known && <option value={s.label}>{s.label}</option>}
                {shifts.filter(x => x.name === s.label || !place.shifts.some(y => y.label === x.name)).map(x => <option key={x.id} value={x.name}>{x.name}</option>)}
              </select>
              <span className="flex-1 min-w-0 text-[12px] font-medium text-[#6B6680] truncate">{timeRange(s.start, s.end)}</span>
              {place.shifts.length > 1 && (
                <button type="button" onClick={() => onChange({ ...place, shifts: place.shifts.filter(x => x.id !== s.id) })} aria-label={`Remove the ${s.label} shift from ${where}`}
                  className="w-10 h-10 sm:w-9 sm:h-9 rounded-full text-[#C2304F] hover:bg-[#FDECEF] flex items-center justify-center flex-shrink-0"><Trash2 className="w-4 h-4" /></button>
              )}
            </div>
            {s.crew.map(c => (
              <RoleRow key={crewKey(c)} c={c} name={roleLabel(c.role)}
                onCount={n => setShift(s.id, { crew: s.crew.map(x => (x === c ? { ...x, count: n } : x)) })}
                onLevel={level => setLevel(c, level)}
                onRemove={() => setShift(s.id, { crew: s.crew.filter(x => x !== c) })} />
            ))}
            {left.length > 0 && (
              <select aria-label={`Add a role to the ${s.label} shift of ${where}`} value="" className={cn(pick, "w-full")}
                onChange={e => { const role = e.target.value, level = freeLevel(role); if (role && level !== undefined) setShift(s.id, { crew: sortCrew([...s.crew, { role, ...(level ? { level } : {}), count: 1 }]) }); }}>
                <option value="">{s.crew.length ? "+ Add role" : "+ Add role, e.g. Photographer"}</option>
                {left.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
              </select>
            )}
          </div>
        );
      })}
      {free.length > 0 && place.shifts.length < 4 && (
        <select aria-label={`Add a shift to ${where}`} value="" className={cn(pick, "w-full border-none bg-transparent px-1 h-10")}
          onChange={e => { const n = shifts.find(x => x.name === e.target.value); if (n) onChange({ ...place, shifts: [...place.shifts, shiftOf(n)] }); }}>
          <option value="">{place.shifts.length ? "+ Add another shift" : "+ Add a shift"}</option>
          {free.map(x => <option key={x.id} value={x.name}>{x.name}{timeRange(x.start, x.end) ? ` (${timeRange(x.start, x.end)})` : ""}</option>)}
        </select>
      )}
    </div>
  );
}

function Switch({ on, onChange, label, hint, example }: { on: boolean; onChange: (v: boolean) => void; label: string; hint: string; example?: string }) {
  return (
    <span className={cn("h-11 pl-3.5 pr-1.5 rounded-full border text-[13px] font-bold inline-flex items-center gap-2.5 flex-shrink-0 transition-colors", on ? "bg-[#EEE8FD] border-[#D9CFFA] text-[#5B3FD0]" : "bg-white border-[#E4E0EC] text-[#4A4658]")}>
      <Hint text={hint} example={example}>{label}</Hint>
      <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
        className={cn("relative w-10 h-8 rounded-full flex items-center outline-none focus-visible:ring-2 focus-visible:ring-[#7D5CEF]/40")}>
        <span aria-hidden className={cn("relative block w-10 h-6 rounded-full transition-colors", on ? "bg-[#7D5CEF]" : "bg-[#D5D0E0]")}>
          <span className={cn("absolute top-[3px] left-[3px] w-[18px] h-[18px] rounded-full bg-white shadow transition-transform motion-reduce:transition-none", on && "translate-x-4")} />
        </span>
      </button>
    </span>
  );
}

export function DayPlanEditor({ days, onChange, roles, shifts }: {
  /** The package's days, in order (their names come from "Days included"). */
  days: PlanDay[]; onChange: (days: PlanDay[]) => void; roles: RoleOption[]; shifts: StudioShift[];
}) {
  const setDay = (id: string, p: Partial<PlanDay>) => onChange(days.map(d => (d.id === id ? { ...d, ...p } : d)));
  const t = planTotals({ days });
  if (!days.length) return <p className="p-4 text-[13px] text-[#6B6680]">Choose the days above first. Each day then gets its own team here.</p>;
  return (
    <div className="p-3 space-y-3">
      {days.map((d, i) => {
        const two = d.places.length === 2;
        return (
          <div key={d.id} className="rounded-[20px] bg-white border border-[#EEEBF4] p-3 space-y-3">
            <div className="flex items-center gap-3">
              <span aria-hidden className="w-11 h-11 rounded-[14px] bg-gradient-to-br from-[#8E70F5] to-[#5B3FD0] text-white flex flex-col items-center justify-center flex-shrink-0 shadow-[0_8px_16px_-10px_rgba(91,63,208,.8)]">
                <span className="text-[10px] leading-3 font-semibold opacity-85">Day</span>
                <span className="text-[17px] leading-5 font-extrabold">{i + 1}</span>
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-[16px] font-extrabold text-[#17151F] truncate">{d.name}</span>
                <span className="block text-[12px] text-[#6B6680]">{two ? "Two teams at the same time" : "One team, one place"}</span>
              </span>
              <Switch label="Two places" on={two} hint="Turn this on when your team works at two places at the same time on this day. Each place gets its own team." example="Holud at the bride's home and at the groom's home on the same evening."
                onChange={v => setDay(d.id, v
                  ? { places: [{ ...d.places[0], side: "bride" }, copyPlace(d.places[0], "groom")], videos: d.videos ?? "each" }
                  : { places: [{ ...d.places[0], side: null }], videos: undefined })} />
            </div>
            {d.places.map((p, j) => (
              <PlaceBox key={p.side ?? "one"} day={d.name} place={p} roles={roles} shifts={shifts}
                onChange={np => setDay(d.id, { places: d.places.map((x, k) => (k === j ? np : x)) })} />
            ))}
            {two && (
              <div className="rounded-[16px] bg-[#F8F7FB] border border-[#EEEBF4] p-2.5 space-y-2">
                <p className="flex items-center gap-2 px-1 text-[13px] font-bold text-[#4A4658]"><Film aria-hidden className="w-4 h-4 text-[#5B3FD0]" /><Hint text="How many videos the client gets for this day: one for each place, or both places edited into one." example="Holud at two homes, one for each side = 2 Holud videos.">Videos for this day</Hint></p>
                <div role="radiogroup" aria-label={`Videos for ${d.name}`} className="flex p-1 rounded-full bg-white border border-[#E4E0EC]">
                  {([["each", "One for each side"], ["together", "One together"]] as const).map(([v, l]) => (
                    <button key={v} type="button" role="radio" aria-checked={(d.videos ?? "each") === v} onClick={() => setDay(d.id, { videos: v })}
                      className={cn("flex-1 h-9 rounded-full text-[13px] font-semibold transition-colors", (d.videos ?? "each") === v ? "bg-[#17151F] text-white" : "text-[#4A4658]")}>{l}</button>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })}
      {days.length > 1 && (
        <button type="button"
          onClick={() => onChange(days.map((d, i) => (i === 0 ? d : { ...d, videos: days[0].videos, places: days[0].places.map(p => copyPlace(p, p.side)) })))}
          className="w-full h-11 rounded-[14px] border border-[#E4E0EC] bg-white text-[14px] font-semibold text-[#4A4658] inline-flex items-center justify-center gap-2 hover:bg-[#F5F3FA]">
          <Copy aria-hidden className="w-4 h-4" />Copy {days[0].name}&apos;s team to every day
        </button>
      )}
      <div className="rounded-[18px] bg-gradient-to-br from-[#17151F] to-[#2B2250] px-4 py-3.5 flex items-center gap-5 text-white">
        {([[t.days, t.days === 1 ? "day" : "days", ""], [t.shifts, t.shifts === 1 ? "shift" : "shifts", ""], [t.seats, t.seats === 1 ? "seat" : "seats", "A seat is one person on one shift. In a program you put a team member on each seat."]] as const).map(([n, l, h]) => (
          <span key={l} className="flex flex-col"><span className="text-[20px] leading-6 font-extrabold tabular-nums">{n}</span><span className="text-[12px] font-semibold text-white/70">{h ? <Hint text={h} className="decoration-white/40">{l}</Hint> : l}</span></span>
        ))}
        <span className="ml-auto text-right"><span className="block text-[12px] font-semibold text-white/70"><Hint text="The biggest team you need working at the same moment. Check that you have this many people free." className="decoration-white/40">Most people at one time</Hint></span><span className="block text-[20px] leading-6 font-extrabold tabular-nums">{t.peak}</span></span>
      </div>
    </div>
  );
}
