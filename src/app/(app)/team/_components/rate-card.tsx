"use client";

/**
 * Team member "Work & pay" and "Setup" editors.
 *
 * Rate line = one price for (kind of work, unit, program type).
 *   rate      → work only (they use someone else's gear)
 *   withSetup → with their own gear (shoot roles only)
 *   workType  → "" = all programs, or a work type from Settings (e.g. Wedding)
 * Setup item = a piece of gear they own + rent paid to them when someone else uses it.
 */
import { useState } from "react";
import { Aperture, Box, Briefcase, Camera, Film, Image as ImageIcon, Lightbulb, Mic, Navigation, Package, Plus, Trash2, Video } from "lucide-react";
import { cn } from "@/lib/utils";
import { Tile, type TileColor } from "@/components/ui/apple";
import { inputCls } from "@/components/ui/form-kit";
import { currencySymbol, currencyPad, formatCurrency } from "@/lib/format";

export type RateLine = { id: string; roleId: string; unit: string; rate: string; withSetup: string; workType: string; label: string };
/** A piece of gear in the editor: one rent box per unit (shift / day / program). */
export type SetupItem = { id: string; category: string; name: string; rents: Record<string, string> };
/** A saved piece of gear (API shape). `rent` + `rentUnit` = the main price; `rents` = every unit that has a price. */
export type SavedGear = { id: string; category: string; name: string; rent: number; rentUnit: string; rents?: Record<string, number> };
export const RENT_UNITS = [{ v: "per_shift", l: "Per shift", s: "shift" }, { v: "per_day", l: "Per day", s: "day" }, { v: "per_program", l: "Per program", s: "program" }] as const;

/** Every rent a piece of gear has, in unit order. Old gear has a single rent. */
export function gearRents(g: Pick<SavedGear, "rent" | "rentUnit" | "rents">): { unit: string; short: string; amount: number }[] {
  const map: Record<string, number> = g.rents && Object.keys(g.rents).length ? g.rents : (Number(g.rent) > 0 ? { [g.rentUnit || "per_shift"]: Number(g.rent) } : {});
  return RENT_UNITS.filter(u => Number(map[u.v]) > 0).map(u => ({ unit: u.v, short: u.s, amount: Number(map[u.v]) }));
}
export function setupToItems(setup: SavedGear[] | undefined | null): SetupItem[] {
  return Array.isArray(setup) ? setup.map(g => ({
    id: g.id || uid(), category: g.category, name: g.name,
    rents: Object.fromEntries(gearRents(g).map(r => [r.unit, String(r.amount)])),
  })) : [];
}
export function itemsToSetup(items: SetupItem[]): SavedGear[] {
  return items.filter(g => g.name.trim()).map(g => {
    const rents: Record<string, number> = {};
    for (const u of RENT_UNITS) { const n = parseFloat(g.rents[u.v] ?? ""); if (n > 0) rents[u.v] = n; }
    const main = RENT_UNITS.find(u => rents[u.v] != null)?.v ?? "per_shift";
    return { id: g.id, category: g.category, name: g.name.trim(), rent: rents[main] ?? 0, rentUnit: main, rents };
  });
}
export const gearHasRent = (g: SetupItem) => RENT_UNITS.some(u => (g.rents[u.v] ?? "").trim() !== "");
export type RoleInfo = { id: string; label: string; icon: React.ElementType; tile: string };

export const uid = () => Math.random().toString(36).slice(2, 10);

/** Built-in kinds of work (custom ones come from /team/custom-roles). */
export const TEAM_ROLES: RoleInfo[] = [
  { id: "photographer", label: "Photographer", icon: Camera, tile: "blue" },
  { id: "cinematographer", label: "Cinematographer", icon: Video, tile: "deep" },
  { id: "photo_editor", label: "Photo Editor", icon: ImageIcon, tile: "green" },
  { id: "video_editor", label: "Video Editor", icon: Film, tile: "orchid" },
  { id: "drone_pilot", label: "Drone Pilot", icon: Navigation, tile: "teal" },
  { id: "assistant", label: "Assistant", icon: Briefcase, tile: "ink" },
];

/** A saved rate line (API shape). */
export type SavedRate = { roleId: string; rateType: string; rate: number; withSetup?: number; workType?: string; label?: string; note?: string };

export function ratesToLines(rates: SavedRate[] | undefined | null): RateLine[] {
  return Array.isArray(rates) ? rates.map(r => ({
    id: uid(), roleId: r.roleId, unit: r.rateType || "per_program", rate: r.rate ? String(r.rate) : "",
    withSetup: r.withSetup != null ? String(r.withSetup) : "", workType: r.workType ?? "", label: r.label ?? "",
  })) : [];
}
export function linesToRates(lines: RateLine[], onlyRoles?: string[]): SavedRate[] {
  return lines
    .filter(l => (!onlyRoles || onlyRoles.includes(l.roleId)) && (l.rate.trim() !== "" || l.withSetup.trim() !== ""))
    .map(l => ({
      roleId: l.roleId, rateType: l.unit, rate: parseFloat(l.rate) || 0,
      ...(l.withSetup.trim() !== "" && !isEditorRole(l.roleId) ? { withSetup: parseFloat(l.withSetup) } : {}),
      ...(l.workType ? { workType: l.workType } : {}),
      ...(l.unit === "custom" && l.label.trim() ? { label: l.label.trim() } : {}),
    }));
}

const MOST = 10_000_000;
/** What is wrong with each price that cannot be saved as it is typed, by line. */
export function rateFaults(lines: RateLine[]): Record<string, string> {
  const out: Record<string, string> = {}, seen = new Map<string, string>();
  for (const l of lines) {
    if (l.rate.trim() === "" && l.withSetup.trim() === "") continue;
    if ([l.rate, l.withSetup].some(v => v.trim() !== "" && !(Number(v) >= 0 && Number(v) <= MOST))) { out[l.id] = `A price must be a number from 0 to ${MOST.toLocaleString("en-US")}.`; continue; }
    if (l.unit !== "custom") continue;
    const name = l.label.trim().toLowerCase(), key = `${l.roleId}|${l.workType}|${name}`;
    if (!name) out[l.id] = "One price has no name yet. It is saved when you name it.";
    else if (seen.has(key)) out[l.id] = `“${l.label.trim()}” is there twice. Give one another name to save it.`;
    else seen.set(key, l.id);
  }
  return out;
}

/** Studio price for the same work + unit (+ program type, falling back to "all programs"). */
export function studioPrice(studio: SavedRate[] | undefined, l: Pick<RateLine, "roleId" | "unit" | "workType" | "label">) {
  if (!studio?.length) return undefined;
  const same = (r: SavedRate) => r.roleId === l.roleId && r.rateType === l.unit && (l.unit !== "custom" || (r.label ?? "") === l.label);
  return studio.find(r => same(r) && (r.workType ?? "") === l.workType) ?? (l.workType ? studio.find(r => same(r) && !r.workType) : undefined);
}

const SHOOT_UNITS = [
  { v: "per_shift", l: "Per shift" },
  { v: "per_day", l: "Full day" },
  { v: "per_program", l: "Whole program" },
  { v: "per_hour", l: "Per hour (overtime)" },
];
const UNITS_BY_ROLE: Record<string, { v: string; l: string }[]> = {
  photo_editor: [
    { v: "per_program", l: "Whole program" },
    { v: "per_album", l: "Album design" },
    { v: "per_photo", l: "Per photo" },
    { v: "per_hour", l: "Per hour" },
  ],
  video_editor: [
    { v: "per_program", l: "Whole program" },
    { v: "per_trailer", l: "Trailer / highlight" },
    { v: "per_full_video", l: "Full video" },
    { v: "per_reel", l: "Reel" },
    { v: "per_hour", l: "Per hour" },
  ],
};
const CUSTOM = { v: "custom", l: "Other (name it)" };

export const isEditorRole = (roleId: string) => roleId === "photo_editor" || roleId === "video_editor";
export function unitsFor(roleId: string) { return [...(UNITS_BY_ROLE[roleId] ?? SHOOT_UNITS), CUSTOM]; }
export function unitLabel(roleId: string, unit: string, label?: string) {
  if (unit === "custom") return label || "Other";
  return unitsFor(roleId).find(u => u.v === unit)?.l ?? unit.replace(/^per_/, "per ").replace(/_/g, " ");
}

/** The one way a kind of work is priced: the studio's "Pay team by" (per shift, or per program); editing is per program. */
export const mainUnit = (roleId: string, payMode?: string) => (isEditorRole(roleId) || payMode === "per_program" ? "per_program" : "per_shift");
/** First line for a newly picked role: per shift / per program by Settings, editors per program. */
export function firstLine(roleId: string, defaultUnit: string): RateLine {
  const unit = isEditorRole(roleId) ? "per_program" : (defaultUnit === "per_shift" ? "per_shift" : "per_program");
  return { id: uid(), roleId, unit, rate: "", withSetup: "", workType: "", label: "" };
}

// ─── Work & pay ─────────────────────────────────────────────────────────────
/**
 * For each kind of work and program type: the price of one shift (or of the program), which counts by itself, and under it
 * as many prices as they like with a name of their own (Faisal 28-DEC-2026). Those are picked per person in Team pay.
 */
/** `workTypes` = the types that are on (offered for a new price). `allTypes` = every type, so a price
 *  written for a type that was later turned off still shows its name, not its code. */
export function RateEditor({ roles, lines, onChange, workTypes, allTypes, fallback, emptyText, payMode, unsaved, faults }: {
  roles: RoleInfo[]; lines: RateLine[]; onChange: (lines: RateLine[]) => void; workTypes: { id: string; name: string }[]; allTypes?: { id: string; name: string }[];
  /** Studio prices — shown as grey hints in empty boxes. */
  fallback?: SavedRate[];
  emptyText?: string;
  /** Settings → Team & pay → Pay team by. */
  payMode?: string;
  /** For a list that saves by itself: the prices shown are not all saved yet, and what is wrong with a line. */
  unsaved?: boolean; faults?: Record<string, string>;
}) {
  if (!roles.length) return <p className="px-4 py-4 text-sm text-[#A29DB3]">{emptyText ?? "Pick what they do first — then set a price for each."}</p>;
  return (
    <div className="divide-y divide-[#EEEBF4]">
      {roles.map(r => <RoleRates key={r.id} role={r} lines={lines} onChange={onChange} workTypes={workTypes} allTypes={allTypes} fallback={fallback} payMode={payMode} unsaved={unsaved} faults={faults} />)}
    </div>
  );
}

type Sel = { unit: string; workType: string; label: string };
const hasPrice = (l: RateLine) => l.rate.trim() !== "" || l.withSetup.trim() !== "";
const fmtNum = (v: string) => { const n = parseFloat(v); return Number.isFinite(n) ? `${currencySymbol().trim()}${n.toLocaleString("en-US")}` : ""; };

function RoleRates({ role: r, lines, onChange, workTypes, allTypes, fallback, payMode, unsaved, faults }: {
  role: RoleInfo; lines: RateLine[]; onChange: (lines: RateLine[]) => void; workTypes: { id: string; name: string }[]; allTypes?: { id: string; name: string }[]; fallback?: SavedRate[]; payMode?: string; unsaved?: boolean; faults?: Record<string, string>;
}) {
  const Icon = r.icon;
  const editor = isEditorRole(r.id);
  const mine = lines.filter(l => l.roleId === r.id);
  // Until the person picks something, show the first saved price (lines can arrive after the first render).
  const unit = mainUnit(r.id, payMode);
  const [picked, setPicked] = useState<string | null>(null);
  const main = mine.filter(l => l.unit === unit);
  const sel: Sel = { unit, workType: picked ?? (main.find(hasPrice) ?? main[0])?.workType ?? "", label: "" };
  const current = main.find(l => l.workType === sel.workType);
  // A type that is off keeps its name and says so; one that was deleted says that.
  const typeName = (id: string) => {
    if (!id) return "All programs";
    const on = workTypes.find(w => w.id === id); if (on) return on.name;
    const off = allTypes?.find(w => w.id === id);
    return off ? `${off.name} (turned off)` : "Deleted program type";
  };

  /** Write a price for the pair that is picked now (makes the line the first time). */
  function setPrice(p: Partial<Pick<RateLine, "rate" | "withSetup">>) {
    if (current) onChange(lines.map(l => (l.id === current.id ? { ...l, ...p } : l)));
    else onChange([...lines, { id: uid(), roleId: r.id, unit: sel.unit, workType: sel.workType, label: sel.label, rate: "", withSetup: "", ...p }]);
  }
  const saved = mine.filter(hasPrice).sort((a, b) =>
    (a.workType ? 1 : 0) - (b.workType ? 1 : 0) || typeName(a.workType).localeCompare(typeName(b.workType)) || (a.unit === unit ? 0 : 1) - (b.unit === unit ? 0 : 1)
    || unitsFor(r.id).findIndex(u => u.v === a.unit) - unitsFor(r.id).findIndex(u => u.v === b.unit));
  const hint = studioPrice(fallback, { roleId: r.id, ...sel });
  const sample = parseFloat(current?.withSetup || current?.rate || "") || 0;
  /** Prices with a name of their own for the program type that is picked. */
  const own = mine.filter(l => l.unit !== unit && l.workType === sel.workType);
  const nameOf = (l: RateLine) => l.unit === "custom" ? l.label : unitLabel(r.id, l.unit);
  const change = (id: string, p: Partial<RateLine>) => onChange(lines.map(l => (l.id === id ? { ...l, ...p } : l)));
  const [added, setAdded] = useState<string | null>(null);

  return (
    <div className="px-4 py-4">
      <div className="flex items-center gap-2.5 mb-3">
        <Tile icon={Icon} color={r.tile as TileColor} size={28} />
        <p className="flex-1 text-[15px] font-bold text-[#17151F]">{r.label}</p>
        {saved.length > 0 && <span className="text-[12px] font-semibold text-[#6B6680]">{saved.length} price{saved.length === 1 ? "" : "s"}</span>}
      </div>

      <div className="rounded-[16px] bg-[#FAF9FC] border border-[#EEEBF4] p-3">
        <div>
          <label className="block min-w-0">
            <span className="block px-0.5 mb-1 text-[12px] font-bold text-[#4A4658]">Program type</span>
            <select aria-label={`${r.label} — for which programs`} value={sel.workType} onChange={e => setPicked(e.target.value)}
              className={cn(inputCls, "h-10 text-sm pr-7 cursor-pointer w-full bg-white", sel.workType && "bg-[#EEE8FD] text-[#5B3FD0] font-semibold")}>
              <option value="">All programs</option>
              {workTypes.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
              {sel.workType && !workTypes.some(w => w.id === sel.workType) && <option value={sel.workType}>{typeName(sel.workType)}</option>}
            </select>
          </label>
        </div>
        <p className="mt-3.5 px-0.5 text-[14px] font-bold text-[#17151F]">{unit === "per_shift" ? "Price for 1 shift" : "Price for the whole program"}</p>
        <p className="px-0.5 text-[12.5px] text-[#6B6680]">{unit === "per_shift" ? (sample > 0 ? <>1 shift {fmtNum(String(sample))}, 2 shifts {fmtNum(String(sample * 2))}. It counts by itself.</> : "Write the amount for one shift. 2 shifts count double by itself.") : "One amount, however many days it takes."}</p>
        <div className={cn("grid gap-2 mt-2", editor ? "grid-cols-1" : "grid-cols-2")}>
          <Money label={editor ? `${r.label} price` : `${r.label} — work only`} title={editor ? "Price" : "Work only"} sub={editor ? undefined : "Uses someone else's gear"}
            value={current?.rate ?? ""} onChange={v => setPrice({ rate: v })} hint={hint?.rate} />
          {!editor && <Money label={`${r.label} — with own setup`} title="With own setup" sub="Brings own gear" accent
            value={current?.withSetup ?? ""} onChange={v => setPrice({ withSetup: v })} hint={current?.rate.trim() ? undefined : hint?.withSetup} />}
        </div>
        <p className="mt-2 px-0.5 text-[11.5px] text-[#8A8599]" aria-live="polite">
          {current && hasPrice(current)
            ? faults?.[current.id] ? <span className="font-semibold text-[#C2304F]">{faults[current.id]}</span> : <>{unsaved ? "Not saved yet: for" : "Saved for"} <strong className="font-semibold text-[#4A4658]">{typeName(sel.workType)}</strong>. Pick another program type to give it its own price.</>
            : <>No price yet for <strong className="font-semibold text-[#4A4658]">{typeName(sel.workType)}</strong>{sel.workType && main.some(l => !l.workType && hasPrice(l)) ? ". The “All programs” price is used." : hint ? ". The studio price is used." : "."}</>}
        </p>

        <p className="mt-4 pt-3.5 border-t border-[#EEEBF4] px-0.5 text-[14px] font-bold text-[#17151F]">Your own prices</p>
        <p className="px-0.5 text-[12.5px] text-[#6B6680]">{editor ? "Name it as you like: Reel, Trailer, Album design." : "Name it as you like: Full day, Half day, Only Akd."} You pick it in the program, under Team pay.</p>
        {own.map(l => {
          const name = nameOf(l), twice = name.trim() !== "" && own.some(x => x.id !== l.id && nameOf(x).trim().toLowerCase() === name.trim().toLowerCase());
          return (
            <div key={l.id} className="mt-2 rounded-[14px] bg-white border border-[#EEEBF4] p-2.5">
              <div className="flex items-center gap-1">
                <input value={name} maxLength={60} autoFocus={added === l.id} onChange={e => change(l.id, { unit: "custom", label: e.target.value })} aria-label={`${r.label}: name of this price`}
                  placeholder={editor ? "Name, e.g. Reel" : "Name, e.g. Full day"} className={cn(inputCls, "h-10 text-sm font-semibold flex-1 min-w-0")} />
                <button type="button" onClick={() => onChange(lines.filter(x => x.id !== l.id))} aria-label={`Remove ${name || "this price"}`}
                  className="w-10 h-10 rounded-full flex items-center justify-center text-[#8A8599] hover:bg-[#FDECEF] hover:text-[#C2304F] flex-shrink-0"><Trash2 className="w-4 h-4" /></button>
              </div>
              {hasPrice(l) && !name.trim() && <p className="mt-1 px-0.5 text-[12px] font-semibold text-[#C2304F]">Write a name for this price.</p>}
              {twice && <p className="mt-1 px-0.5 text-[12px] font-semibold text-[#C2304F]">This name is here twice. Give one another name.</p>}
              <div className={cn("grid gap-2 mt-2", editor ? "grid-cols-1" : "grid-cols-2")}>
                <Money label={`${name || "Own price"}: ${editor ? "price" : "work only"}`} title={editor ? "Price" : "Work only"} value={l.rate} onChange={v => change(l.id, { rate: v })} />
                {!editor && <Money label={`${name || "Own price"}: with own setup`} title="With own setup" accent value={l.withSetup} onChange={v => change(l.id, { withSetup: v })} />}
              </div>
            </div>
          );
        })}
        <button type="button" onClick={() => { const id = uid(); setAdded(id); onChange([...lines, { id, roleId: r.id, unit: "custom", workType: sel.workType, label: "", rate: "", withSetup: "" }]); }}
          className="mt-2 h-10 px-3.5 rounded-full bg-[#EEE8FD] text-[#5B3FD0] text-[13px] font-semibold inline-flex items-center gap-1.5"><Plus className="w-3.5 h-3.5" />Add your own price</button>
      </div>

      {saved.length > 0 && (
        <ul className="mt-2.5 rounded-[16px] border border-[#EEEBF4] divide-y divide-[#EEEBF4] overflow-hidden" aria-label={`${r.label} — saved prices`}>
          {saved.map(l => {
            const on = l.workType === sel.workType;
            return (
              <li key={l.id} className={cn("flex items-center", on ? "bg-[#F3EFFE]" : "bg-white")}>
                <button type="button" onClick={() => setPicked(l.workType)} aria-pressed={on}
                  className="flex-1 min-w-0 flex items-center gap-3 pl-3.5 pr-1 py-2.5 text-left hover:bg-[#F7F5FB]">
                  <span className="flex-1 min-w-0">
                    <span className="block text-[13.5px] font-semibold text-[#17151F] truncate">{typeName(l.workType)}</span>
                    <span className="block text-[12px] text-[#6B6680] truncate">{l.unit === "per_shift" ? "1 shift" : l.unit === "per_program" ? "Whole program" : nameOf(l) || "No name yet"}</span>
                  </span>
                  <span className="text-right flex-shrink-0 leading-tight">
                    {!editor && l.withSetup.trim() !== "" ? (<>
                      <span className="block text-[13.5px] font-bold text-[#17151F] tabular-nums">{fmtNum(l.withSetup)}<span className="text-[11.5px] font-medium text-[#6B6680]"> with setup</span></span>
                      {l.rate.trim() !== "" && <span className="block text-[12px] font-semibold text-[#6B6680] tabular-nums">{fmtNum(l.rate)} work only</span>}
                    </>) : l.rate.trim() !== "" && <span className="block text-[13.5px] font-bold text-[#17151F] tabular-nums">{fmtNum(l.rate)}</span>}
                  </span>
                </button>
                <button type="button" onClick={() => onChange(lines.filter(x => x.id !== l.id))} aria-label={`Remove ${unitLabel(r.id, l.unit, l.label)} · ${typeName(l.workType)}`}
                  className="w-10 h-10 mr-1 rounded-full flex items-center justify-center text-[#A29DB3] hover:bg-[#FDECEF] hover:text-[#C2304F] flex-shrink-0">
                  <Trash2 className="w-4 h-4" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Money({ value, onChange, label, title, sub, accent, hint }: { value: string; onChange: (v: string) => void; label: string; title: string; sub?: string; accent?: boolean; hint?: number }) {
  return (
    <label className="block">
      <span className="block px-0.5 mb-1 min-w-0">
        <span className={cn("block text-[12px] font-bold whitespace-nowrap", accent ? "text-[#5B3FD0]" : "text-[#4A4658]")}>{title}</span>
        {sub && <span className="block text-[11px] text-[#9893A8] truncate">{sub}</span>}
      </span>
      <span className="relative block">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6B6680] text-sm">{currencySymbol().trim()}</span>
        <input style={{ paddingLeft: currencyPad() }} type="number" inputMode="numeric" min="0" step="100" aria-label={label} value={value} placeholder={hint != null ? `${hint} (studio)` : "0"}
          onChange={e => onChange(e.target.value)} className={cn(inputCls, "h-10 pl-7 pr-2 text-sm tabular-nums bg-white", accent && value && "text-[#5B3FD0] font-semibold")} />
      </span>
    </label>
  );
}

// ─── Setup (own gear) ───────────────────────────────────────────────────────
export const SETUP_CATS: { v: string; l: string; icon: React.ElementType; tile: TileColor; ph: string }[] = [
  { v: "camera", l: "Cameras (with lens)", icon: Camera, tile: "blue", ph: "e.g. Sony A7 IV with 24-70" },
  { v: "lens", l: "Extra lenses", icon: Aperture, tile: "deep", ph: "e.g. 70-200mm f/2.8" },
  { v: "light", l: "Light setups", icon: Lightbulb, tile: "orchid", ph: "e.g. Godox SL60 ×2 with stands" },
  { v: "gimbal", l: "Gimbal / stabilizer", icon: Video, tile: "teal", ph: "e.g. DJI RS 3" },
  { v: "drone", l: "Drones", icon: Navigation, tile: "green", ph: "e.g. DJI Mini 4 Pro" },
  { v: "audio", l: "Audio", icon: Mic, tile: "red", ph: "e.g. Rode Wireless GO" },
  { v: "kit", l: "Full kits", icon: Package, tile: "violet", ph: "e.g. Photo kit: body + 2 lenses + light" },
  { v: "other", l: "Other", icon: Box, tile: "ink", ph: "e.g. Monitor, tripod" },
];

/**
 * `own`: the member edits their own list — names only. Rent prices are the studio's, so they are
 * shown as text (when set) and cannot be typed.
 */
export function SetupEditor({ items, onChange, own = false, you = false }: { items: SetupItem[]; onChange: (items: SetupItem[]) => void; own?: boolean; /** The studio owner's own gear: they set the rent too. */ you?: boolean }) {
  const set = (id: string, p: Partial<SetupItem>) => onChange(items.map(i => i.id === id ? { ...i, ...p } : i));
  const add = (category: string) => onChange([...items, { id: uid(), category, name: "", rents: {} }]);
  const used = SETUP_CATS.filter(c => items.some(i => i.category === c.v));
  const unused = SETUP_CATS.filter(c => !items.some(i => i.category === c.v));

  return (
    <div>
      {used.map(c => {
        const mine = items.filter(i => i.category === c.v);
        return (
          <section key={c.v} className="mb-5">
            <h3 className="px-1 mb-2 text-[13px] font-bold text-[#4A4658] flex items-center gap-2"><Tile icon={c.icon} color={c.tile} size={20} />{c.l}</h3>
            <div className="bg-white rounded-[20px] divide-y divide-[#EEEBF4] shadow-[0_1px_2px_rgba(22,18,40,.05),0_8px_24px_rgba(22,18,40,.05)]">
              {mine.map(i => (
                <div key={i.id} className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <input aria-label={`${c.l} — name`} value={i.name} onChange={e => set(i.id, { name: e.target.value })} placeholder={c.ph} className={cn(inputCls, "h-10 text-sm flex-1 min-w-0")} />
                    <button type="button" onClick={() => onChange(items.filter(x => x.id !== i.id))} aria-label={`Remove ${i.name || c.l}`}
                      className="w-9 h-9 rounded-full flex items-center justify-center text-[#A29DB3] hover:bg-[#FDECEF] hover:text-[#C2304F] flex-shrink-0">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  {own ? (
                    <p className="mt-1.5 px-0.5 text-[12px] text-[#6B6680]">
                      {gearHasRent(i)
                        ? <>Rent: {RENT_UNITS.filter(u => (i.rents[u.v] ?? "").trim() !== "").map(u => `${formatCurrency(Number(i.rents[u.v]))} / ${u.s}`).join(" · ")} <span className="text-[#8A8599]">· set by the studio</span></>
                        : "The studio sets the rent for this."}
                    </p>
                  ) : <div className="grid grid-cols-3 gap-2 mt-2">
                    {RENT_UNITS.map(u => (
                      <label key={u.v} className="block min-w-0">
                        <span className="block px-0.5 mb-1 text-[11.5px] font-bold text-[#4A4658] truncate">{u.l}</span>
                        <span className="relative block">
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#6B6680] text-sm">{currencySymbol().trim()}</span>
                          <input style={{ paddingLeft: currencyPad() }} type="number" inputMode="numeric" min="0" step="100" aria-label={`${i.name || c.l} — rent ${u.l.toLowerCase()}`}
                            value={i.rents[u.v] ?? ""} onChange={e => set(i.id, { rents: { ...i.rents, [u.v]: e.target.value } })} placeholder="—"
                            className={cn(inputCls, "h-10 pl-7 pr-1.5 text-sm tabular-nums w-full", (i.rents[u.v] ?? "") !== "" && "font-semibold text-[#17151F]")} />
                        </span>
                      </label>
                    ))}
                  </div>}
                </div>
              ))}
              <button type="button" onClick={() => add(c.v)} className="w-full flex items-center gap-1.5 px-4 py-3 text-[13px] font-semibold text-[#5B3FD0] hover:bg-[#F7F5FB] rounded-b-[20px]">
                <Plus className="w-3.5 h-3.5" />Add {c.l.toLowerCase().replace(/s$/, "")}
              </button>
            </div>
          </section>
        );
      })}

      <section>
        <h3 className="px-1 mb-2 text-[13px] font-bold text-[#4A4658]">{used.length ? "Add more" : own || you ? "What gear do you own?" : "What gear do they own?"}</h3>
        <div className="flex flex-wrap gap-2">
          {unused.map(c => {
            const Icon = c.icon;
            return (
              <button key={c.v} type="button" onClick={() => add(c.v)}
                className="inline-flex items-center gap-2 h-10 pl-1.5 pr-3.5 rounded-full bg-white text-[13px] font-semibold text-[#4A4658] hover:bg-[#EEEBF4] shadow-[0_1px_2px_rgba(22,18,40,.06)]">
                <Tile icon={Icon} color={c.tile} size={28} /><Plus className="w-3 h-3 -mr-1" />{c.l}
              </button>
            );
          })}
        </div>
        {own ? (
          <p className="px-1 mt-3 text-xs text-[#6B6680] leading-relaxed">
            Add your own cameras, lenses, lights and other gear, so the studio knows what you can bring. The studio sets the rent price for each one.
          </p>
        ) : you ? (
          <p className="px-1 mt-3 text-xs text-[#6B6680] leading-relaxed">
            Each piece can have its own rent <strong>per shift</strong>, <strong>per day</strong> and <strong>per program</strong>. Fill the ones you use and leave the rest empty. The rent is yours when <strong>someone else</strong> works with your gear on a program.
          </p>
        ) : <p className="px-1 mt-3 text-xs text-[#6B6680] leading-relaxed">
          Each piece of gear can have its own rent <strong>per shift</strong>, <strong>per day</strong> and <strong>per program</strong> — fill the ones you use and leave the rest empty. The rent goes to this member when <strong>someone else</strong> works with their gear on a program. When they use it themselves, the &quot;With own setup&quot; price is used instead.
        </p>}
      </section>
    </div>
  );
}
