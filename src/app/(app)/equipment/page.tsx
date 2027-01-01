"use client";

/**
 * Equipment: all gear in one place — the studio's and every team member's — and who and what is free on a date.
 * Nothing is typed twice: who works and which gear is out comes from the programs' days and shifts.
 * One gear entry is one unit that goes out as a whole ("Camera" = camera with its lens).
 * Two tabs: "On a date" (people and gear: working / off / free, by shift) and "All gear" (the register with history).
 */
import { Hint } from "@/components/ui/hint";
import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle, Camera, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Lightbulb, Loader2, Mic, Move3d, Package, Plane,
  Plus, Trash2, UserRound, Users, Wrench,
} from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { askFor, isRec, nums, useSection, type Read, type Section } from "@/lib/use-section";
import { NotLoaded } from "@/components/ui/section-state";
import { jumpToField } from "@/lib/jump-to-field";
import { cn } from "@/lib/utils";
import { formatCurrency, localDateStr } from "@/lib/format";
import { timeRange } from "@/lib/shifts";
import { askConfirm, notify } from "@/components/feedback";
import { CARD_SHADOW, EmptyState, MainButton, PageHeader, RowsSkeleton, SearchField, Tile, type TileColor } from "@/components/ui/apple";
import { Field, FormDrawer, FormGroup, MoreDetails, PillPicker, SwitchRow, inputCls } from "@/components/ui/form-kit";

type Kind = "camera" | "light" | "gimbal" | "drone" | "audio" | "other";
type State = "ok" | "service" | "out";
type Place = { bookingId: string; number: string; name: string; day: string; shift: string; start: string | null; end: string | null };
type Use = Place & { date: string; userId: string; usedBy: string };
type Unit = {
  key: string; ownerId: string; ownerName: string; itemId: string; name: string; kind: Kind; state: State; lend: boolean;
  inside: string; rents: Record<string, number> | null;
  brand: string | null; model: string | null; serialNumber: string | null; purchaseDate: string | null; purchasePrice: number | null; currentValue: number | null;
  timesOut: number; programs: number; outToday: boolean; next: Use | null; last: Use | null;
};
type Attention = {
  type: "gear_service" | "gear_out" | "gear_not_lent" | "person_off" | "person_inactive";
  key: string; name: string; owner?: string; note?: string; usedBy?: string;
  date: string; bookingId: string; number: string; program: string; day: string; shift: string;
};
type Register = { today: string; kinds: { id: Kind; name: string; total: number; studio: number; members: number }[]; units: Unit[]; owners: { id: string; name: string }[]; attention?: Attention[] };
type Item = { key: string; name: string; owner: string; ownerId: string };
type Board = {
  date: string; today: string;
  people: { role: string; total: number; working: { id: string; name: string; as: string; where: Place[] }[]; off: { id: string; name: string; note: string }[]; free: { id: string; name: string }[] }[];
  gear: { kind: Kind; name: string; total: number; out: (Item & { usedBy: string; where: Place[] })[]; service: Item[]; withOwner: (Item & { ownerOut: boolean })[]; free: Item[]; broken: Item[] }[];
  clashes: { type: "person" | "gear"; id: string; name: string; date: string; a: Place; b: Place }[];
  programs: Place[];
  shifts: { id: string; name: string; start: string | null; end: string | null }[];
};
type History = { rent?: number; rows: (Place & { date: string; usedBy: string })[]; users: { name: string; times: number }[]; programs: number };

const lists = (v: Record<string, unknown>, keys: string[]) => keys.every(k => Array.isArray(v[k]));
const readRegister: Read<Register> = v => (isRec(v) && typeof v.today === "string" && lists(v, ["kinds", "units", "owners"]) && (v.units as unknown[]).every(u => isRec(u) && typeof u.key === "string" && typeof u.name === "string") ? v as unknown as Register : null);
/** The answer names its date: another day's board is never taken for this one. */
const readBoard: Read<Board> = (v, q) => (isRec(v) && typeof v.date === "string" && typeof v.today === "string" && (!q.get("date") || v.date === q.get("date")) && lists(v, ["people", "gear", "clashes", "programs", "shifts"]) ? v as unknown as Board : null);
const readHistory: Read<History> = v => (nums(v, ["programs"]) && lists(v, ["rows", "users"]) ? v as unknown as History : null);

/** A price as people write it: "45000", "45,000.50", "৪৫,০০০". null = left empty; undefined = not an amount (never read as empty). */
export function readPrice(text: string): number | null | undefined {
  const t = text.trim().replace(/[০-৯]/g, d => String(d.charCodeAt(0) - 0x09E6));
  if (!t) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(t) && !/^\d{1,3}(,\d{2,3})*,\d{3}(\.\d{1,2})?$/.test(t)) return undefined;
  const n = Number(t.replace(/,/g, ""));
  return n <= 9_999_999_999.99 ? n : undefined;
}
const TOO_LONG = 30_000;
/** Sends a change. null = no answer came (no internet, or too slow): it may or may not have been saved. */
async function send(url: string, method: string, body?: unknown): Promise<Response | null> {
  const stop = new AbortController(), late = setTimeout(() => stop.abort(), TOO_LONG);
  try { return await apiFetch(url, { method, signal: stop.signal, ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}) }); }
  catch { return null; } finally { clearTimeout(late); }
}

const KIND: Record<Kind, { name: string; icon: React.ElementType; color: TileColor }> = {
  camera: { name: "Camera", icon: Camera, color: "ink" }, light: { name: "Light setup", icon: Lightbulb, color: "orchid" },
  gimbal: { name: "Gimbal", icon: Move3d, color: "blue" }, drone: { name: "Drone", icon: Plane, color: "teal" },
  audio: { name: "Audio", icon: Mic, color: "violet" }, other: { name: "Other", icon: Package, color: "deep" },
};
const STATE: Record<State, { label: string; cls: string }> = {
  ok: { label: "OK", cls: "bg-[#E9F5EF] text-[#1F8A5B]" },
  service: { label: "In service", cls: "bg-[#FFF3E0] text-[#7A4800]" },
  out: { label: "Out of use", cls: "bg-[#EEEDF2] text-[#4A4658]" },
};
const ROLE: Record<string, string> = { photographer: "Photographers", cinematographer: "Cinematographers", drone_pilot: "Drone pilots", assistant: "Assistants" };
const roleName = (r: string) => ROLE[r] ?? r.replace(/[_-]+/g, " ").replace(/^./, c => c.toUpperCase());
const err = async (r: Response) => { const d = await r.json().catch(() => ({})); return (Array.isArray(d.message) ? d.message[0] : d.message) || "Something went wrong"; };
const asDate = (d: string) => new Date(`${d}T12:00:00Z`);
const longDate = (d: string) => asDate(d).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const shortDate = (d: string) => asDate(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const addDays = (d: string, n: number) => { const x = asDate(d); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const placeText = (p: Place) => [p.number, p.name, p.day].filter(Boolean).join(" · ");
const shiftText = (p: { shift: string; start: string | null; end: string | null }) => [p.shift, timeRange(p.start, p.end)].filter(Boolean).join(" · ") || "Whole day";

export default function EquipmentPage() {
  const [tab, setTab] = useState<"date" | "all">("date");
  const [form, setForm] = useState<{ unit?: Unit } | null>(null);
  /** Goes up after a change: the register and the board are asked for again. */
  const [gen, setGen] = useState(0);
  const all = useSection(`${API}/equipment/register`, readRegister, gen), reg = all.data;
  /** The day and the shift on the board: they stay while gear is changed and while the other tab is open. */
  const [view, setView] = useState<View>({ date: "", shift: null });

  const tabs = [{ id: "date" as const, label: "Free on a date", icon: CalendarDays }, { id: "all" as const, label: "All gear", icon: Wrench, n: reg?.units.filter(u => u.state !== "out").length }];

  return (
    <div>
      <PageHeader icon={Wrench} color="ink" title="Equipment" sub="Your gear and your team's in one place — and who and what is free on a date">
        <MainButton icon={Plus} onClick={() => setForm({})}>Add studio gear</MainButton>
      </PageHeader>

      <div className="flex gap-1.5 overflow-x-auto -mx-1 px-1 pb-1 mb-4 [scrollbar-width:none]" role="tablist" aria-label="Equipment">
        {tabs.map(t => { const on = tab === t.id; return (
          <button key={t.id} type="button" role="tab" aria-selected={on} onClick={() => setTab(t.id)}
            className={cn("h-11 pl-3.5 pr-4 rounded-full text-[13.5px] font-bold whitespace-nowrap inline-flex items-center gap-2 transition-all flex-shrink-0",
              on ? "bg-[#7D5CEF] text-white shadow-[0_10px_22px_-12px_rgba(125,92,239,.9)]" : "bg-white text-[#4A4658] hover:bg-[#F5F3FA]")}>
            <t.icon className="w-4 h-4" />{t.label}
            {t.n != null && <span className={cn("h-5 min-w-5 px-1.5 rounded-full text-[11.5px] font-bold inline-flex items-center justify-center tabular-nums", on ? "bg-white/25" : "bg-[#F5F3FA] text-[#6B6680]")}>{t.n}</span>}
          </button>
        ); })}
      </div>

      {all.state === "error" && tab === "date" && <div className="mb-4 bg-white rounded-[20px]"><NotLoaded what="Your gear list did not load, so shifts that need a change are not shown." onRetry={all.retry} className="py-5" /></div>}
      {(reg?.attention?.length ?? 0) > 0 && <NeedsChange list={reg!.attention!} />}

      {tab === "date" ? <DateBoard view={view} onView={setView} gen={gen} /> : <AllGear all={all} onOpen={u => setForm({ unit: u })} onAdd={() => setForm({})} />}

      {form && <GearDrawer unit={form.unit} known={reg?.units.map(u => u.key) ?? null} onClose={unsure => { setForm(null); if (unsure) setGen(g => g + 1); }} onSaved={text => { notify(text); setForm(null); setGen(g => g + 1); }} />}
    </div>
  );
}

/* ───────── Needs a change: booked gear or people that changed after the shift was planned ───────── */

const WHY: Record<Attention["type"], (a: Attention) => string> = {
  gear_service: a => `${a.name} (${a.owner}) is in service — ${a.usedBy} has it on this shift`,
  gear_out: a => `${a.name} (${a.owner}) is out of use — ${a.usedBy} has it on this shift`,
  gear_not_lent: a => `${a.owner} no longer lends ${a.name} — ${a.usedBy} has it on this shift`,
  person_off: a => `${a.name} said they can't work this day${a.note ? ` (${a.note})` : ""}`,
  person_inactive: a => `${a.name} is switched off in Team but is on this shift`,
};
function NeedsChange({ list }: { list: Attention[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? list : list.slice(0, 4);
  return (
    <section className="mb-5 rounded-[22px] bg-[#FFF8EC] border border-[#F5D9A8] p-4 sm:p-5" aria-label="Needs a change">
      <div className="flex items-center gap-2.5 mb-3">
        <span className="w-9 h-9 rounded-xl bg-[#FFE7BF] text-[#7A4800] inline-flex items-center justify-center flex-shrink-0"><AlertTriangle className="w-[18px] h-[18px]" /></span>
        <div className="min-w-0">
          <h2 className="text-[15px] font-bold text-[#17151F]">{list.length === 1 ? "1 shift needs a change" : `${list.length} shifts need a change`}</h2>
          <p className="text-[12.5px] text-[#7A4800]">Something changed after these shifts were planned. Open the program and pick other gear or another person.</p>
        </div>
      </div>
      <ul className="space-y-2">
        {shown.map(a => (
          <li key={`${a.type}|${a.key}|${a.bookingId}|${a.date}`}>
            <Link href={`/programs/${a.bookingId}`} className="flex items-start gap-3 rounded-2xl bg-white px-3.5 py-3 hover:bg-[#FFFDF8] transition-colors">
              <span className="text-[12px] font-bold text-[#7A4800] bg-[#FFF3E0] rounded-lg px-2 py-1 whitespace-nowrap tabular-nums">{shortDate(a.date)}</span>
              <span className="min-w-0">
                <span className="block text-[13.5px] font-semibold text-[#17151F] leading-snug">{WHY[a.type](a)}</span>
                <span className="block text-[12.5px] text-[#6B6680] truncate">{[a.number, a.program, a.day, a.shift].filter(Boolean).join(" · ")}</span>
              </span>
              <ChevronRight className="w-4 h-4 text-[#B8B4C6] ml-auto mt-1 flex-shrink-0" />
            </Link>
          </li>
        ))}
      </ul>
      {list.length > 4 && (
        <button type="button" onClick={() => setAll(v => !v)} className="mt-3 h-10 px-4 rounded-full bg-white text-[13px] font-bold text-[#7A4800] hover:bg-[#FFF3E0]">
          {all ? "Show fewer" : `Show all ${list.length}`}
        </button>
      )}
    </section>
  );
}

/* ───────── On a date: who and what is working, off and free ───────── */

function Count({ n, label, tone }: { n: number; label: string; tone: "free" | "out" | "off" | "plain" }) {
  const cls = tone === "free" ? "text-[#1F8A5B]" : tone === "out" ? "text-[#1F5C99]" : tone === "off" ? "text-[#7A4800]" : "text-[#6B6680]";
  return <span className="inline-flex items-baseline gap-1"><b className={cn("text-[15px] tabular-nums", cls)}>{n}</b><span className="text-[12.5px] text-[#6B6680]">{label}</span></span>;
}
type Shift = Board["shifts"][number];
type View = { /** "" = today, as the studio's clock has it */ date: string; /** null = any time that day */ shift: Shift | null };
function DateBoard({ view, onView, gen }: { view: View; onView: (change: (v: View) => View) => void; gen: number }) {
  const [known, setKnown] = useState<{ today: string; shifts: Shift[] } | null>(null);
  // The shift as Settings have it now; one that is not there any more is "any time".
  const shift = view.shift && (known ? known.shifts.find(x => x.id === view.shift!.id) ?? null : view.shift);
  const qs = new URLSearchParams({ ...(view.date ? { date: view.date } : {}), ...(shift ? { label: shift.name, ...(shift.start && shift.end ? { start: shift.start, end: shift.end } : {}) } : {}) });
  const board = useSection(`${API}/equipment/board?${qs}`, readBoard, gen), b = board.data;
  // The studio's day and its shifts stay for the buttons while another day is on its way.
  if (b && (known?.today !== b.today || known.shifts !== b.shifts)) setKnown({ today: b.today, shifts: b.shifts });
  const setDate = (date: string) => onView(v => ({ ...v, date }));
  const setShift = (s: Shift | null) => onView(v => ({ ...v, shift: s }));
  /** Find by name; show everyone, only the free or only the busy; gear by kind or by owner; which rows are open. */
  const [find, setFind] = useState("");
  const [show, setShow] = useState<"all" | "free" | "busy">("all");
  const [by, setBy] = useState<"kind" | "owner">("kind");
  const [opened, setOpened] = useState<Record<string, boolean>>({});

  const today = known?.today ?? localDateStr(), day = view.date || today;
  const chip = (on: boolean) => cn("h-10 px-3.5 rounded-full text-[13px] font-semibold whitespace-nowrap inline-flex items-center gap-1.5 flex-shrink-0 transition-colors", on ? "bg-[#17151F] text-white" : "bg-white text-[#4A4658] hover:bg-[#F5F3FA]");

  /* The date and the shift: one card. It is always there, so a day that did not load can be left. */
  const head = (
    <div className={cn("bg-white rounded-[20px] p-3 sm:p-4 mb-3", CARD_SHADOW)}>
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => setDate(addDays(day, -1))} aria-label="The day before" className="w-11 h-11 rounded-full bg-[#F5F3FA] text-[#17151F] inline-flex items-center justify-center flex-shrink-0"><ChevronLeft className="w-5 h-5" /></button>
        <label className="relative flex-1 min-w-0 text-center cursor-pointer rounded-[14px] py-1 hover:bg-[#F7F5FB]">
          <span className="block text-[16px] sm:text-[18px] font-bold text-[#17151F] truncate">{longDate(day)}</span>
          <span className="text-[12.5px] text-[#6B6680] inline-flex items-center gap-1.5 justify-center"><CalendarDays className="w-3.5 h-3.5" />
            {day === today ? "Today" : day === addDays(today, 1) ? "Tomorrow" : day < today ? "In the past" : `In ${Math.round((asDate(day).getTime() - asDate(today).getTime()) / 86400000)} days`} · tap to change</span>
          <input type="date" value={day} onChange={e => e.target.value && setDate(e.target.value)} aria-label="Choose a date"
            onClick={e => { try { (e.currentTarget as HTMLInputElement).showPicker?.(); } catch { /* opens the usual way */ } }}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
        </label>
        {day !== today && <button type="button" onClick={() => setDate(today)} className="h-11 px-4 rounded-full bg-[#F5F3FA] text-[#17151F] text-[13px] font-semibold flex-shrink-0">Today</button>}
        <button type="button" onClick={() => setDate(addDays(day, 1))} aria-label="The day after" className="w-11 h-11 rounded-full bg-[#F5F3FA] text-[#17151F] inline-flex items-center justify-center flex-shrink-0"><ChevronRight className="w-5 h-5" /></button>
      </div>
      <div className="flex gap-1.5 overflow-x-auto mt-3 pt-3 border-t border-[#EEEBF4] [scrollbar-width:none]" role="tablist" aria-label="Shift">
        <button type="button" role="tab" aria-selected={!shift} onClick={() => setShift(null)} className={chip(!shift)}>Any time that day</button>
        {(known?.shifts ?? []).map(s => (
          <button key={s.id} type="button" role="tab" aria-selected={shift?.id === s.id} onClick={() => setShift(shift?.id === s.id ? null : s)} className={chip(shift?.id === s.id)}>
            {s.name}{s.start && s.end && <span className={cn("text-[12px] font-medium", shift?.id === s.id ? "text-white/70" : "text-[#A29DB3]")}>{timeRange(s.start, s.end)}</span>}
          </button>
        ))}
      </div>
    </div>
  );
  if (!b) return <div>{head}{board.state === "error"
    ? <div className={cn("bg-white rounded-[20px]", CARD_SHADOW)}><NotLoaded what={`Who and what is free on ${longDate(day)}${shift ? ` (${shift.name})` : ""} did not load.`} onRetry={board.retry} className="py-14" /></div>
    : <div role="status" aria-label="Loading"><RowsSkeleton n={5} /></div>}</div>;

  const anyGear = b.gear.length > 0;
  const q = find.trim().toLowerCase();
  const hit = (...words: (string | undefined)[]) => !q || words.some(w => (w ?? "").toLowerCase().includes(q));
  const want = (state: "free" | "busy") => show === "all" || show === state;
  const isOpen = (id: string, size: number) => (q ? true : opened[id] ?? size <= 8);
  const flip = (id: string, size: number) => setOpened(o => ({ ...o, [id]: !isOpen(id, size) }));
  const whereText = (w: Place[]) => w.map(x => `${placeText(x)} — ${shiftText(x)}`).join("; ");
  const ownerText = (x: Item) => (x.ownerId === "studio" || x.owner === "Studio" ? "Studio" : `${x.owner}'s`);

  // Someone with two roles is in two rows, but is one person: count each once.
  const peopleTotal = new Set(b.people.flatMap(x => [...x.free, ...x.working, ...x.off].map(y => y.id))).size;
  const peopleFree = new Set(b.people.flatMap(x => x.free.map(y => y.id))).size;
  const gearTotal = b.gear.reduce((n, x) => n + x.total, 0);
  const gearFree = b.gear.reduce((n, x) => n + x.free.length, 0);

  /** Every piece of gear with its state on this date — for the "by owner" view. */
  type Piece = Item & { kind: Kind; state: "free" | "out" | "service" | "withOwner" | "broken"; note?: string };
  const pieces: Piece[] = b.gear.flatMap(g => [
    ...g.free.map(x => ({ ...x, kind: g.kind, state: "free" as const })),
    ...g.out.map(x => ({ ...x, kind: g.kind, state: "out" as const, note: `Used by ${x.usedBy} · ${whereText(x.where)}` })),
    ...g.service.map(x => ({ ...x, kind: g.kind, state: "service" as const })),
    ...g.withOwner.map(x => ({ ...x, kind: g.kind, state: "withOwner" as const, note: x.ownerOut ? "Stays home — its owner works with other gear" : "Comes only when its owner works" })),
    ...g.broken.map(x => ({ ...x, kind: g.kind, state: "broken" as const, note: "Out of use" })),
  ]);
  const owners = [...new Map(pieces.map(x => [x.ownerId, ownerText(x) === "Studio" ? "Studio" : x.owner])).entries()]
    .map(([id, name]) => ({ id, name, items: pieces.filter(x => x.ownerId === id) }))
    .sort((x, y) => (x.id === "studio" ? -1 : y.id === "studio" ? 1 : x.name.localeCompare(y.name)));

  return (
    <div aria-busy={board.busy} className={cn("transition-opacity", board.busy && "opacity-60")}>
      {head}
      {board.busy && <p role="status" className="mb-3 px-1 text-[13px] text-[#6B6680] flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" aria-hidden />Getting what is free now…</p>}

      {/* The day at a glance */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <Glance icon={CalendarDays} color="ink" big={String(b.programs.length)} label={b.programs.length === 1 ? "Program" : "Programs"} sub={b.programs.length ? "on this date" : "Everyone is free"} />
        <Glance icon={Users} color="violet" big={`${peopleFree}`} of={peopleTotal} label="People free" bar={peopleTotal ? peopleFree / peopleTotal : 0} />
        <Glance icon={Wrench} color="teal" big={`${gearFree}`} of={gearTotal} label="Gear free" bar={gearTotal ? gearFree / gearTotal : 0} />
        <Glance icon={AlertTriangle} color={b.clashes.length ? "red" : "deep"} big={String(b.clashes.length)} label={b.clashes.length === 1 ? "Clash" : "Clashes"} sub={b.clashes.length ? "On two programs at once" : "Nothing overlaps"} alert={b.clashes.length > 0} />
      </div>

      {/* The same person or gear on two programs at the same time */}
      {b.clashes.length > 0 && (
        <div className="rounded-[20px] bg-[#FDECEF] p-4 mb-4" role="alert">
          <p className="text-[14px] font-bold text-[#C2304F] inline-flex items-center gap-2"><AlertTriangle className="w-4 h-4" />On two programs at the same time</p>
          <ul className="mt-2 space-y-1.5">
            {b.clashes.map((c, i) => (
              <li key={i} className="text-[13.5px] text-[#17151F]"><b>{c.name}</b> — {placeText(c.a)} ({shiftText(c.a)}) and {placeText(c.b)} ({shiftText(c.b)})</li>
            ))}
          </ul>
        </div>
      )}

      {/* Programs on this date */}
      {b.programs.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1 mb-4 [scrollbar-width:none]">
          {b.programs.map((p, i) => (
            <Link key={i} href={`/programs/${p.bookingId}`} className={cn("bg-white rounded-[16px] px-3.5 py-2.5 flex items-center gap-3 flex-shrink-0 max-w-[320px] hover:bg-[#F7F5FB]", CARD_SHADOW)}>
              <Tile icon={Camera} color="ink" size={34} />
              <span className="min-w-0"><span className="block text-[13.5px] font-bold text-[#17151F] truncate">{p.name || p.number}{p.day ? ` · ${p.day}` : ""}</span><span className="block text-[12px] text-[#6B6680] truncate">{p.number} · {shiftText(p)}</span></span>
              <ChevronRight className="w-4 h-4 text-[#A29DB3] flex-shrink-0" />
            </Link>
          ))}
        </div>
      )}

      {/* Find, and show only the free or only the busy */}
      <div className="flex flex-col sm:flex-row gap-2 mb-4">
        <SearchField className="flex-1" value={find} onChange={setFind} placeholder="Find a person or a piece of gear" />
        <div className="flex gap-1.5 flex-shrink-0" role="tablist" aria-label="Show">
          {([["all", "Everyone"], ["free", "Only free"], ["busy", "Only busy"]] as const).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={show === id} onClick={() => setShow(id)} className={chip(show === id)}>{label}</button>
          ))}
        </div>
      </div>

      {/* People: one row per role; open a row for the names */}
      <SectionTitle icon={Users} title="People" note={`${peopleFree} free of ${peopleTotal}`} />
      {b.people.length === 0 ? <div className="mb-6"><EmptyState icon={Users} title="No team members yet" text="Add your photographers and cinematographers in Team — they show here with who is free." /></div> : (
        <div className={cn("bg-white rounded-[20px] divide-y divide-[#EEEBF4] overflow-hidden mb-6", CARD_SHADOW)}>
          {b.people.map(p => {
            const id = `p:${p.role}`; const open = isOpen(id, p.total);
            const free = want("free") ? p.free.filter(x => hit(x.name)) : [];
            const working = want("busy") ? p.working.filter(x => hit(x.name, whereText(x.where))) : [];
            const off = want("busy") ? p.off.filter(x => hit(x.name)) : [];
            if (q && !free.length && !working.length && !off.length) return null;
            return (
              <section key={p.role} aria-label={roleName(p.role)}>
                <RowHead open={open} onClick={() => flip(id, p.total)} icon={UserRound} color="violet" title={roleName(p.role)} free={p.free.length} total={p.total}
                  parts={[{ n: p.free.length, tone: "free" }, { n: p.working.length, tone: "out" }, { n: p.off.length, tone: "off" }]}
                  counts={<><Count n={p.free.length} label="free" tone="free" /><Count n={p.working.length} label="working" tone="out" />{p.off.length > 0 && <Count n={p.off.length} label="day off" tone="off" />}</>} />
                {open && (
                  <div className="px-4 pb-4 sm:pl-[68px] grid gap-x-6 gap-y-3 md:grid-cols-2">
                    {want("free") && (free.length > 0 || !q) && <Bucket label="Free" tone="free" empty="Nobody is free">{free.map(x => <Pill key={x.id} tone="free" title={x.name} />)}</Bucket>}
                    {want("busy") && (working.length > 0 || off.length > 0 || (show === "busy" && !q)) && (
                      <Bucket label="Busy" tone="out" empty="Nobody is busy">
                        {working.map(x => <Pill key={x.id} tone="out" title={x.name} sub={whereText(x.where)} />)}
                        {off.map(x => <Pill key={x.id} tone="off" title={x.name} sub={x.note ? `Day off — ${x.note}` : "Day off"} />)}
                      </Bucket>
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Gear: by kind, or by whose setup it is */}
      <SectionTitle icon={Wrench} title="Gear" note={`${gearFree} free of ${gearTotal}`}>
        {anyGear && (
          <div className="flex gap-1 p-1 rounded-full bg-white" role="tablist" aria-label="Group gear">
            {([["kind", "By kind"], ["owner", "By owner"]] as const).map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={by === id} onClick={() => setBy(id)}
                className={cn("h-8 px-3 rounded-full text-[12.5px] font-semibold", by === id ? "bg-[#17151F] text-white" : "text-[#4A4658] hover:bg-[#F5F3FA]")}>{label}</button>
            ))}
          </div>
        )}
      </SectionTitle>
      {!anyGear ? <EmptyState icon={Wrench} title="No gear in the list yet" text="Add the studio's gear here, and each member's own gear in their profile. Then this shows how many are free." /> : by === "kind" ? (
        <div className={cn("bg-white rounded-[20px] divide-y divide-[#EEEBF4] overflow-hidden mb-3", CARD_SHADOW)}>
          {b.gear.map(g => {
            const k = KIND[g.kind]; const id = `g:${g.kind}`; const open = isOpen(id, g.total);
            const free = want("free") ? g.free.filter(x => hit(x.name, x.owner)) : [];
            const out = want("busy") ? g.out.filter(x => hit(x.name, x.owner, x.usedBy)) : [];
            const service = want("busy") ? g.service.filter(x => hit(x.name, x.owner)) : [];
            const withOwner = show === "all" ? g.withOwner.filter(x => hit(x.name, x.owner)) : [];
            const broken = show === "all" ? g.broken.filter(x => hit(x.name, x.owner)) : [];
            if (q && !free.length && !out.length && !service.length && !withOwner.length && !broken.length) return null;
            return (
              <section key={g.kind} aria-label={k.name}>
                <RowHead open={open} onClick={() => flip(id, g.total)} icon={k.icon} color={k.color} title={k.name} free={g.free.length} total={g.total}
                  parts={[{ n: g.free.length, tone: "free" }, { n: g.out.length, tone: "out" }, { n: g.service.length, tone: "off" }, { n: g.withOwner.length, tone: "plain" }]}
                  counts={<><Count n={g.free.length} label="free" tone="free" /><Count n={g.out.length} label="out" tone="out" />{g.service.length > 0 && <Count n={g.service.length} label="in service" tone="off" />}{g.withOwner.length > 0 && <Count n={g.withOwner.length} label="with owner only" tone="plain" />}{g.broken.length > 0 && <Count n={g.broken.length} label="out of use" tone="plain" />}</>} />
                {open && (
                  <div className="px-4 pb-4 sm:pl-[68px] grid gap-x-6 gap-y-3 md:grid-cols-2">
                    {want("free") && (free.length > 0 || !q) && <Bucket label="Free" tone="free" empty="None free">{free.map(x => <Pill key={x.key} tone="free" title={x.name} sub={ownerText(x) === "Studio" ? "Studio" : `${x.owner}'s — can be rented`} />)}</Bucket>}
                    {(out.length > 0 || service.length > 0 || withOwner.length > 0 || broken.length > 0 || (show === "busy" && !q)) && (
                      <Bucket label="Not free" tone="out" empty="Nothing is out">
                        {out.map(x => <Pill key={x.key} tone="out" title={x.name} sub={`${ownerText(x)} · used by ${x.usedBy} · ${whereText(x.where)}`} />)}
                        {service.map(x => <Pill key={x.key} tone="off" title={x.name} sub={`${ownerText(x)} · in service`} />)}
                        {withOwner.map(x => <Pill key={x.key} tone="plain" title={x.name} sub={`${x.owner}'s — ${x.ownerOut ? "stays home, its owner works with other gear" : "comes only when its owner works"}`} />)}
                        {broken.map(x => <Pill key={x.key} tone="plain" title={x.name} sub={`${ownerText(x)} · out of use`} />)}
                      </Bucket>
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <div className={cn("bg-white rounded-[20px] divide-y divide-[#EEEBF4] overflow-hidden mb-3", CARD_SHADOW)}>
          {owners.map(o => {
            const id = `o:${o.id}`; const open = isOpen(id, o.items.length);
            const items = o.items.filter(x => hit(x.name, x.owner, KIND[x.kind].name) && (show === "all" || (show === "free" ? x.state === "free" : x.state === "out" || x.state === "service")));
            if ((q || show !== "all") && !items.length) return null;
            const n = (st: Piece["state"]) => o.items.filter(x => x.state === st).length;
            return (
              <section key={o.id} aria-label={o.name}>
                <RowHead open={open} onClick={() => flip(id, o.items.length)} icon={o.id === "studio" ? Package : UserRound} color={o.id === "studio" ? "ink" : "violet"}
                  title={o.id === "studio" ? "Studio's gear" : `${o.name}'s setup`} free={n("free")} total={o.items.length - n("broken")}
                  parts={[{ n: n("free"), tone: "free" }, { n: n("out"), tone: "out" }, { n: n("service"), tone: "off" }, { n: n("withOwner"), tone: "plain" }]}
                  counts={<><Count n={n("free")} label="free" tone="free" /><Count n={n("out")} label="out" tone="out" />{n("service") > 0 && <Count n={n("service")} label="in service" tone="off" />}{n("withOwner") > 0 && <Count n={n("withOwner")} label="with owner only" tone="plain" />}{n("broken") > 0 && <Count n={n("broken")} label="out of use" tone="plain" />}</>} />
                {open && (
                  <div className="px-4 pb-4 sm:pl-[68px] flex flex-wrap gap-2">
                    {items.map(x => <Pill key={x.key} tone={x.state === "free" ? "free" : x.state === "out" ? "out" : x.state === "service" ? "off" : "plain"} icon={KIND[x.kind].icon}
                      title={x.name} sub={x.state === "free" ? `${KIND[x.kind].name} · free` : x.state === "service" ? `${KIND[x.kind].name} · in service` : x.note} />)}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
      {anyGear && <p className="px-1 text-xs text-[#6B6680] leading-relaxed mb-6">Counted from the shifts of your programs.<Hint text="A person who works with their own setup takes all of their own gear. Gear rented from a shop is not counted. A member&apos;s gear is free for others only when its owner allows renting it — and renting it is never free: the rent goes to the owner on the team bill." /></p>}
    </div>
  );
}

/* Small parts of the date board */

const TONE = { free: { dot: "bg-[#1F8A5B]", bg: "bg-[#E9F5EF]", text: "text-[#1F8A5B]" }, out: { dot: "bg-[#1F5C99]", bg: "bg-[#E3EEF9]", text: "text-[#1F5C99]" }, off: { dot: "bg-[#E08A00]", bg: "bg-[#FFF3E0]", text: "text-[#7A4800]" }, plain: { dot: "bg-[#A29DB3]", bg: "bg-[#F1EEF8]", text: "text-[#4A4658]" } } as const;
type Tone = keyof typeof TONE;

/** One number of the day, with what it counts. */
function Glance({ icon, color, big, of, label, sub, bar, alert }: { icon: React.ElementType; color: TileColor; big: string; of?: number; label: string; sub?: string; bar?: number; alert?: boolean }) {
  return (
    <div className={cn("bg-white rounded-[20px] p-3.5", CARD_SHADOW, alert && "ring-2 ring-[#C2304F]/40")}>
      <span className="flex items-center gap-2.5">
        <Tile icon={icon} color={color} size={34} />
        <span className={cn("text-[24px] font-bold tabular-nums leading-none", alert ? "text-[#C2304F]" : "text-[#17151F]")}>{big}{of != null && <span className="text-[14px] font-semibold text-[#6B6680]"> / {of}</span>}</span>
      </span>
      <span className="block text-[13.5px] font-bold text-[#17151F] mt-2">{label}</span>
      {bar != null ? <span className="block h-1.5 rounded-full bg-[#EEEBF4] mt-1.5 overflow-hidden" aria-hidden><span className="block h-full rounded-full bg-[#1F8A5B]" style={{ width: `${Math.round(bar * 100)}%` }} /></span>
        : <span className="block text-[12px] text-[#6B6680]">{sub}</span>}
    </div>
  );
}

function SectionTitle({ icon: Icon, title, note, children }: { icon: React.ElementType; title: string; note: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 px-1 mb-2 min-h-10">
      <Icon className="w-4 h-4 text-[#4A4658]" /><h2 className="text-[15px] font-bold text-[#17151F]">{title}</h2>
      <span className="text-[12.5px] text-[#6B6680]">{note}</span><span className="flex-1" />{children}
    </div>
  );
}

/** A row that opens: its name, how many are free, and a bar of free / busy. */
function RowHead({ open, onClick, icon, color, title, free, total, parts, counts }: {
  open: boolean; onClick: () => void; icon: React.ElementType; color: TileColor; title: string; free: number; total: number;
  parts: { n: number; tone: Tone }[]; counts: React.ReactNode;
}) {
  return (
    <button type="button" onClick={onClick} aria-expanded={open} className="w-full text-left flex items-center gap-3 px-4 py-3 min-h-[68px] hover:bg-[#F7F5FB]">
      <Tile icon={icon} color={color} size={40} />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2"><span className="text-[15px] font-bold text-[#17151F] truncate">{title}</span><span className="text-[12.5px] text-[#6B6680] flex-shrink-0"><b className="text-[#1F8A5B] tabular-nums">{free}</b> free of {total}</span></span>
        <span className="flex h-1.5 rounded-full bg-[#EEEBF4] overflow-hidden mt-1.5 max-w-[420px]" aria-hidden>
          {parts.filter(x => x.n > 0).map((x, i) => <span key={i} className={cn("h-full", TONE[x.tone].dot)} style={{ width: `${(x.n / Math.max(1, total)) * 100}%` }} />)}
        </span>
        <span className="flex flex-wrap gap-x-4 gap-y-0.5 mt-1.5">{counts}</span>
      </span>
      <ChevronDown className={cn("w-5 h-5 text-[#A29DB3] flex-shrink-0 transition-transform", open && "rotate-180")} />
    </button>
  );
}

/** A group of names inside an opened row. */
function Bucket({ label, tone, empty, children }: { label: string; tone: Tone; empty: string; children: React.ReactNode }) {
  const list = (Array.isArray(children) ? children.flat() : [children]).filter(Boolean);
  return (
    <div>
      <p className={cn("text-[11.5px] font-bold uppercase tracking-wide mb-1.5", TONE[tone].text)}>{label} · {list.length}</p>
      {list.length ? <div className="flex flex-wrap gap-2">{list}</div> : <p className="text-[13px] text-[#6B6680]">{empty}</p>}
    </div>
  );
}

/** One person or one piece of gear: a short pill; busy ones carry where they are. */
function Pill({ title, sub, tone, icon: Icon }: { title: string; sub?: string; tone: Tone; icon?: React.ElementType }) {
  return (
    <span className={cn("inline-flex items-center gap-2 rounded-[14px] px-3 py-1.5 max-w-full", TONE[tone].bg)}>
      {Icon ? <Icon className={cn("w-3.5 h-3.5 flex-shrink-0", TONE[tone].text)} /> : <span className={cn("w-2 h-2 rounded-full flex-shrink-0", TONE[tone].dot)} />}
      <span className="min-w-0"><span className="block text-[13.5px] font-semibold text-[#17151F] truncate">{title}</span>{sub && <span className="block text-[12px] text-[#4A4658] leading-snug">{sub}</span>}</span>
    </span>
  );
}

/* ───────── All gear ───────── */

function AllGear({ all, onOpen, onAdd }: { all: Section<Register>; onOpen: (u: Unit) => void; onAdd: () => void }) {
  const reg = all.data;
  const [q, setQ] = useState("");
  const [owner, setOwner] = useState<"all" | "studio" | "team">("all");
  const [kind, setKind] = useState<Kind | "">("");
  const [by, setBy] = useState<"owner" | "kind">("owner");
  const [opened, setOpened] = useState<Record<string, boolean>>({});
  const list = useMemo(() => {
    const w = q.trim().toLowerCase();
    return (reg?.units ?? []).filter(u => (owner === "all" || (owner === "studio") === (u.ownerId === "studio")) && (!kind || u.kind === kind)
      && (!w || `${u.name} ${u.ownerName} ${u.inside} ${u.brand ?? ""} ${u.model ?? ""} ${u.serialNumber ?? ""} ${KIND[u.kind].name}`.toLowerCase().includes(w)));
  }, [reg, q, owner, kind]);
  if (all.state === "error") return <div className={cn("bg-white rounded-[20px]", CARD_SHADOW)}><NotLoaded what="Your gear did not load." onRetry={all.retry} className="py-14" /></div>;
  if (!reg) return <div role="status" aria-label="Loading"><RowsSkeleton n={6} /></div>;
  if (reg.units.length === 0) return (
    <EmptyState icon={Wrench} title="No gear in the list yet" text="Add the studio's cameras, light setups, gimbals and drones here. Each team member's own gear is added in their profile (Team) and shows here too."
      action={<MainButton icon={Plus} onClick={onAdd}>Add studio gear</MainButton>} />
  );
  const chip = (on: boolean) => cn("h-10 px-3.5 rounded-full text-[13px] font-semibold whitespace-nowrap inline-flex items-center gap-1.5 flex-shrink-0 transition-colors", on ? "bg-[#17151F] text-white" : "bg-white text-[#4A4658] hover:bg-[#F5F3FA]");
  const kinds = reg.kinds.filter(k => k.total > 0);
  /** The list in groups that open: whose setup it is, or what kind it is. Studio first. */
  const groups = by === "owner"
    ? [...new Map(list.map(u => [u.ownerId, u.ownerName])).entries()]
        .map(([id, name]) => ({ id: `o:${id}`, title: id === "studio" ? "Studio's gear" : `${name}'s setup`, sub: "", icon: (id === "studio" ? Package : UserRound) as React.ElementType, color: (id === "studio" ? "ink" : "violet") as TileColor, units: list.filter(u => u.ownerId === id), studio: id === "studio" }))
        .sort((x, y) => (x.studio ? -1 : y.studio ? 1 : x.title.localeCompare(y.title)))
    : (Object.keys(KIND) as Kind[]).map(k => ({ id: `k:${k}`, title: KIND[k].name, sub: "", icon: KIND[k].icon, color: KIND[k].color, units: list.filter(u => u.kind === k), studio: false })).filter(g => g.units.length > 0);
  return (
    <div aria-busy={all.busy} className={cn("transition-opacity", all.busy && "opacity-60")}>
      {all.busy && <p role="status" className="mb-3 px-1 text-[13px] text-[#6B6680] flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" aria-hidden />Getting the newest list…</p>}
      {/* How many of each kind */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        {kinds.map(k => { const c = KIND[k.id]; const on = kind === k.id; return (
          <button key={k.id} type="button" aria-pressed={on} onClick={() => setKind(on ? "" : k.id)} className={cn("text-left bg-white rounded-[20px] p-3.5 transition-shadow", CARD_SHADOW, on && "ring-2 ring-[#7D5CEF]")}>
            <span className="flex items-center gap-2.5"><Tile icon={c.icon} color={c.color} size={34} /><span className="text-[22px] font-bold text-[#17151F] tabular-nums leading-none">{k.total}</span></span>
            <span className="block text-[13.5px] font-bold text-[#17151F] mt-2">{c.name}</span>
            <span className="block text-[12px] text-[#6B6680]">Studio {k.studio} · Team {k.members}</span>
          </button>
        ); })}
      </div>
      <SearchField className="mb-3" value={q} onChange={setQ} placeholder="Search gear, owner or serial number" />
      <div className="flex gap-1.5 overflow-x-auto -mx-1 px-1 pb-1 mb-4 [scrollbar-width:none]" role="tablist" aria-label="Whose gear">
        {([["all", "All"], ["studio", "Studio's"], ["team", "Team's"]] as const).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={owner === id} onClick={() => setOwner(id)} className={chip(owner === id)}>{label}</button>
        ))}
        <span className="flex-1" />
        <div className="flex gap-1 p-1 rounded-full bg-white flex-shrink-0" role="tablist" aria-label="Group gear">
          {([["owner", "By owner"], ["kind", "By kind"]] as const).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={by === id} onClick={() => setBy(id)}
              className={cn("h-8 px-3 rounded-full text-[12.5px] font-semibold", by === id ? "bg-[#17151F] text-white" : "text-[#4A4658] hover:bg-[#F5F3FA]")}>{label}</button>
          ))}
        </div>
      </div>
      {list.length === 0 ? <EmptyState icon={Wrench} title="Nothing matches" text="Try another word, or show all gear." /> : (
        <div className="space-y-3 mb-6">
          {groups.map(g => { const open = q.trim() ? true : opened[g.id] ?? groups.length <= 3; const out = g.units.filter(u => u.outToday).length; const bad = g.units.filter(u => u.state !== "ok").length; return (
            <section key={g.id} className={cn("bg-white rounded-[20px] overflow-hidden", CARD_SHADOW)} aria-label={g.title}>
              <button type="button" aria-expanded={open} onClick={() => setOpened(o => ({ ...o, [g.id]: !open }))} className="w-full text-left flex items-center gap-3 px-4 py-3 min-h-[64px] hover:bg-[#F7F5FB]">
                <Tile icon={g.icon} color={g.color} size={40} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-bold text-[#17151F] truncate">{g.title}</span>
                  <span className="block text-[12.5px] text-[#6B6680] truncate">{g.units.length} {g.units.length === 1 ? "piece" : "pieces"}{out ? ` · ${out} out today` : ""}{bad ? ` · ${bad} not in use` : ""}{g.sub ? ` · ${g.sub}` : ""}</span>
                </span>
                <ChevronDown className={cn("w-5 h-5 text-[#A29DB3] flex-shrink-0 transition-transform", open && "rotate-180")} />
              </button>
              {open && <div className="divide-y divide-[#EEEBF4] border-t border-[#EEEBF4]">
                {g.units.map(u => { const c = KIND[u.kind]; return (
            <button key={u.key} type="button" disabled={all.busy} onClick={() => onOpen(u)} className="w-full text-left flex items-center gap-3 px-4 py-3 min-h-[68px] hover:bg-[#F7F5FB]">
              <Tile icon={c.icon} color={c.color} size={40} />
              <span className="min-w-0 flex-1">
                <span className="block text-[14.5px] font-semibold text-[#17151F] truncate">{u.name}</span>
                <span className="block text-[12.5px] text-[#6B6680] truncate">{c.name} · {u.ownerId === "studio" ? "Studio" : `${u.ownerName}'s${u.lend ? " · can be rented" : ""}`}</span>
                <span className={cn("block text-[12.5px] truncate mt-0.5", u.outToday ? "font-semibold text-[#1F5C99]" : "text-[#6B6680]")}>
                  {u.outToday && u.next ? `Out today — ${u.next.usedBy}, ${u.next.name || u.next.number}` : u.next ? `Next: ${shortDate(u.next.date)} — ${u.next.usedBy}, ${u.next.name || u.next.number}` : u.timesOut ? `Went out ${u.timesOut} time${u.timesOut === 1 ? "" : "s"} · nothing coming up` : "Not used on a program yet"}
                </span>
              </span>
              {u.state !== "ok" && <span className={cn("text-[11.5px] font-bold px-2.5 py-1 rounded-full flex-shrink-0", STATE[u.state].cls)}>{STATE[u.state].label}</span>}
              <ChevronRight className="w-4 h-4 text-[#A29DB3] flex-shrink-0" />
            </button>
          ); })}
              </div>}
            </section>
          ); })}
        </div>
      )}
    </div>
  );
}

/* ───────── One unit: add / change, and where it went ───────── */

function GearDrawer({ unit, known, onClose, onSaved }: { unit?: Unit; /** The gear in the list when this was opened (null: it had not loaded). */ known: string[] | null; /** unsure: a change got no answer, so the lists are asked for again. */ onClose: (unsure: boolean) => void; onSaved: (text: string) => void }) {
  const studio = !unit || unit.ownerId === "studio";
  const [name, setName] = useState(unit?.name ?? "");
  const [kind, setKind] = useState<Kind>(unit?.kind ?? "camera");
  const [state, setState] = useState<State>(unit?.state ?? "ok");
  const [inside, setInside] = useState(unit?.inside ?? "");
  const [lend, setLend] = useState(unit?.lend ?? false);
  const [more, setMore] = useState({ brand: unit?.brand ?? "", model: unit?.model ?? "", serialNumber: unit?.serialNumber ?? "", purchaseDate: unit?.purchaseDate?.slice(0, 10) ?? "", purchasePrice: unit?.purchasePrice != null ? String(unit.purchasePrice) : "", currentValue: unit?.currentValue != null ? String(unit.currentValue) : "" });
  const [busy, setBusy] = useState<"" | "save" | "remove">("");
  const [error, setError] = useState("");
  /** Goes up when a mistake is in the purchase details: they open, so it can be seen. */
  const [openMore, setOpenMore] = useState(0);
  const past = useSection(unit ? `${API}/equipment/history?key=${encodeURIComponent(unit.key)}` : "", readHistory), hist = past.data;
  /** All of it is here; 40 at a time are shown. */
  const [shown, setShown] = useState(40);
  /** The gear of before this form opened, and whether an add got no answer: then the list is looked at before it is added again. */
  const before = useRef(known), unsure = useRef(false);

  /** While a change is on its way the form stays: what came of it is said here. */
  const close = () => { if (!busy) onClose(unsure.current); };

  async function save() {
    if (busy) return;
    const stop = (msg: string, field: string) => { setError(msg); if (field !== "name" && !document.querySelector(`[data-field="${field}"]`)) setOpenMore(n => n + 1); jumpToField(field); };
    if (studio && name.trim().length < 2) return stop("Write the name of the gear.", "name");
    const price = readPrice(more.purchasePrice), worth = readPrice(more.currentValue);
    if (studio && price === undefined) return stop("The price paid is not a number. Write it like 45000 or 45000.50, or leave it empty.", "purchasePrice");
    if (studio && worth === undefined) return stop("Worth now is not a number. Write it like 45000 or 45000.50, or leave it empty.", "currentValue");
    setBusy("save"); setError("");
    try {
      // The last try to add it got no answer: if it is in the list, it was saved then.
      if (!unit && unsure.current) {
        const { data } = await askFor(`${API}/equipment/register`, readRegister, new AbortController());
        if (!data) { setError("Still no answer. Nothing you wrote is lost; check your internet and press Add gear again."); return; }
        const same = data.units.filter(u => u.ownerId === "studio" && u.name === name.trim());
        if (before.current ? same.some(u => !before.current!.includes(u.key)) : same.length > 0 && !(await askConfirm({ message: `“${name.trim()}” is in your gear list. Add one more with this name?` }))) { onSaved("Added to your gear"); return; }
        unsure.current = false;
      }
      const r = studio
        ? await send(unit ? `${API}/equipment/${unit.itemId}` : `${API}/equipment`, unit ? "PATCH" : "POST", {
          name: name.trim(), category: kind, status: state === "service" ? "maintenance" : state === "out" ? "retired" : "available", notes: inside.trim() || null,
          brand: more.brand.trim() || null, model: more.model.trim() || null, serialNumber: more.serialNumber.trim() || null,
          // null clears it; a field that is left out stays as it is.
          purchaseDate: more.purchaseDate || null, purchasePrice: price, currentValue: worth,
        })
        : await send(`${API}/equipment/member-gear`, "PATCH", { memberId: unit!.ownerId, itemId: unit!.itemId, lend, state, inside: inside.trim() });
      if (!r) { unsure.current = true; setError("No answer came, so it may not be saved. Nothing you wrote is lost; check your internet and try again."); return; }
      if (!r.ok) { setError(await err(r)); return; }
      onSaved(unit ? "Saved" : "Added to your gear");
    } finally { setBusy(""); }
  }
  async function remove() {
    if (!unit || !studio || busy) return;
    if (!(await askConfirm({ message: `Remove “${unit.name}” from your gear? Programs that already used it keep their record.`, danger: true }))) return;
    setBusy("remove"); setError("");
    try {
      const r = await send(`${API}/equipment/${unit.itemId}`, "DELETE");
      if (!r) { unsure.current = true; setError("No answer came, so it may not be removed. Check your internet and try again."); return; }
      // Not there any more: it was removed already (by the try before, or by someone else).
      if (!r.ok && r.status !== 404) { setError(await err(r)); return; }
      onSaved("Removed");
    } finally { setBusy(""); }
  }

  const c = KIND[kind];
  const rent = unit?.rents ? Object.entries(unit.rents).filter(([, v]) => v > 0).map(([u, v]) => `${formatCurrency(v)} ${u.replace("per_", "a ")}`).join(" · ") : "";
  return (
    <FormDrawer open onClose={close} icon={c.icon} color={c.color} title={unit ? unit.name : "Add studio gear"}
      sub={unit ? (studio ? "Studio gear" : `${unit.ownerName}'s own gear`) : "One entry is one unit that goes out as a whole"}
      footer={
        <div className="flex-1 min-w-0">
          {error && <div role="alert" className="mb-3 px-4 py-3 rounded-[14px] bg-[#FDECEF] text-[#8A2340] text-sm font-medium">{error}</div>}
          <div className="flex gap-3">
          <button type="button" onClick={close} disabled={!!busy} className="h-11 px-5 rounded-full bg-[#F5F3FA] text-[#17151F] text-sm font-semibold disabled:opacity-45">Cancel</button>
          <button type="button" onClick={save} disabled={!!busy} className="flex-1 h-11 px-5 rounded-full bg-[#7D5CEF] text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-45">
            {busy === "save" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}{unit ? "Save" : "Add gear"}
          </button>
          </div>
        </div>
      }>
      {studio ? (
        <FormGroup title="The gear">
          <Field label="Name" name="name" required hint="Your own name for it. A camera goes with its lens — no need to list lenses separately.">
            {id => <input id={id} value={name} onChange={e => setName(e.target.value)} maxLength={200} placeholder={kind === "camera" ? "e.g. Sony A7 IV with 24-70" : kind === "light" ? "e.g. Godox light setup 1" : "e.g. DJI RS 3"} className={inputCls} />}
          </Field>
          <Field label="Kind">{() => <PillPicker label="Kind" value={kind} onChange={v => setKind(v)} options={(Object.keys(KIND) as Kind[]).map(k => ({ value: k, label: KIND[k].name, icon: KIND[k].icon }))} />}</Field>
          <Field label="What is inside (optional)" hint="For your own reference — it is not counted">
            {id => <textarea id={id} value={inside} onChange={e => setInside(e.target.value)} rows={2} maxLength={500} placeholder="e.g. body, 24-70 lens, 2 batteries, charger, bag" className={cn(inputCls, "h-auto py-2.5 resize-none")} />}
          </Field>
        </FormGroup>
      ) : (
        <FormGroup title="The gear" note={<>The name, kind and rent are changed in <Link href={`/team/${unit!.ownerId}`} className="font-semibold text-[#5B3FD0] hover:underline">{unit!.ownerName}&apos;s profile</Link>.</>}>
          <div className="px-4 py-3.5">
            <p className="text-[15px] font-semibold text-[#17151F]">{unit!.name}</p>
            <p className="text-[13px] text-[#6B6680] mt-0.5">{KIND[unit!.kind].name}{rent ? ` · Rent ${rent}` : " · No rent set"}</p>
          </div>
          <SwitchRow label="Can be rented to others" hint={`On: other members can take it for rent (the rent goes to ${unit!.ownerName}) — counted as free when ${unit!.ownerName} is not out with it. Off: it only comes when ${unit!.ownerName} works. ${unit!.ownerName} can change this too.`} on={lend} onChange={setLend} />
          <Field label="What is inside (optional)">
            {id => <textarea id={id} value={inside} onChange={e => setInside(e.target.value)} rows={2} maxLength={200} placeholder="e.g. body, 24-70 lens, 2 batteries" className={cn(inputCls, "h-auto py-2.5 resize-none")} />}
          </Field>
        </FormGroup>
      )}

      <FormGroup title="State" note={<>In service and Out of use are not counted as free.<Hint text="Whether it is out on a program comes from the programs — you never set that by hand." /></>}>
        <Field label="State">{() => <PillPicker label="State" value={state} onChange={v => setState(v)} options={(Object.keys(STATE) as State[]).map(s => ({ value: s, label: STATE[s].label }))} />}</Field>
      </FormGroup>

      {studio && (
        <MoreDetails key={openMore} defaultOpen={openMore > 0} title="Purchase details" sub="Brand, serial number, price">
          <FormGroup>
            <Field label="Brand">{id => <input id={id} value={more.brand} onChange={e => setMore(m => ({ ...m, brand: e.target.value }))} maxLength={100} className={inputCls} />}</Field>
            <Field label="Model">{id => <input id={id} value={more.model} onChange={e => setMore(m => ({ ...m, model: e.target.value }))} maxLength={100} className={inputCls} />}</Field>
            <Field label="Serial number">{id => <input id={id} value={more.serialNumber} onChange={e => setMore(m => ({ ...m, serialNumber: e.target.value }))} maxLength={100} className={inputCls} />}</Field>
            <Field label="Bought on">{id => (
              <div className="flex items-center gap-2">
                <input id={id} type="date" value={more.purchaseDate} onChange={e => setMore(m => ({ ...m, purchaseDate: e.target.value }))} className={cn(inputCls, "flex-1")} />
                {more.purchaseDate && <button type="button" onClick={() => setMore(m => ({ ...m, purchaseDate: "" }))} className="h-11 px-4 rounded-full bg-[#F1EFF6] hover:bg-[#E9E6F0] text-[13px] font-semibold text-[#17151F] flex-shrink-0">Clear date</button>}
              </div>
            )}</Field>
            <Field label="Price paid" name="purchasePrice">{id => <input id={id} inputMode="decimal" value={more.purchasePrice} onChange={e => setMore(m => ({ ...m, purchasePrice: e.target.value }))} className={inputCls} />}</Field>
            <Field label="Worth now" name="currentValue">{id => <input id={id} inputMode="decimal" value={more.currentValue} onChange={e => setMore(m => ({ ...m, currentValue: e.target.value }))} className={inputCls} />}</Field>
          </FormGroup>
        </MoreDetails>
      )}

      {unit && (
        <FormGroup title="Where it went" note={hist && hist.rows.length > 0 ? `${hist.rows.length} time${hist.rows.length === 1 ? "" : "s"} on ${hist.programs} program${hist.programs === 1 ? "" : "s"}${hist.users.length ? ` · most used by ${hist.users[0].name}` : ""}${hist.rent ? ` · rent earned ${formatCurrency(hist.rent)}` : ""}` : undefined}>
          {past.state === "error" ? <NotLoaded what="Where it went did not load." onRetry={past.retry} className="py-6" />
            : !hist ? <div role="status" aria-label="Loading" className="px-4 py-5 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-[#A29DB3]" /></div>
            : hist.rows.length === 0 ? <p className="px-4 py-4 text-[14px] text-[#6B6680]">Not used on a program yet. It shows here as soon as someone is put on a shift with it.</p>
            : hist.rows.slice(0, shown).map((r, i) => (
              <Link key={i} href={`/programs/${r.bookingId}`} className="flex items-center gap-3 px-4 py-3 hover:bg-[#F7F5FB]">
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] font-semibold text-[#17151F] truncate">{shortDate(r.date)} · {r.name || r.number}{r.day ? ` · ${r.day}` : ""}</span>
                  <span className="block text-[12.5px] text-[#6B6680] truncate">{r.usedBy} · {shiftText(r)}</span>
                </span>
                <ChevronRight className="w-4 h-4 text-[#A29DB3] flex-shrink-0" />
              </Link>
            ))}
          {hist && hist.rows.length > shown && (
            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <p className="text-[12.5px] text-[#6B6680] tabular-nums">{shown} of {hist.rows.length}</p>
              <button type="button" onClick={() => setShown(n => n + 40)} className="h-10 px-4 rounded-full bg-[#F1EFF6] hover:bg-[#E9E6F0] text-[13px] font-semibold text-[#17151F]">Show more</button>
            </div>
          )}
        </FormGroup>
      )}

      {unit && studio && (
        <button type="button" onClick={remove} disabled={!!busy} className="disabled:opacity-45 mx-auto mb-2 h-11 px-5 rounded-full text-[#C2304F] text-sm font-semibold inline-flex items-center gap-2 hover:bg-[#FDECEF]">{busy === "remove" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}Remove this gear</button>
      )}
    </FormDrawer>
  );
}
