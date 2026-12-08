/**
 * Whose side of a wedding the studio covers: the bride's, the groom's or both.
 * A program has one (or none); a day of the program can have its own.
 */
import { cn } from "@/lib/utils";

export type Side = "bride" | "groom" | "both";

export const SIDES: { id: Side; label: string; short: string }[] = [
  { id: "bride", label: "Bride's side", short: "Bride" },
  { id: "groom", label: "Groom's side", short: "Groom" },
  { id: "both", label: "Both sides", short: "Both" },
];

/** A stored value → a side we know, or null. */
export function cleanSide(v: unknown): Side | null {
  const s = typeof v === "string" ? v.trim().toLowerCase() : "";
  return s === "bride" || s === "groom" || s === "both" ? s : null;
}

/** "Bride's side" / "Groom's side" / "Both sides"; "" when not said. */
export const sideLabel = (v: unknown) => SIDES.find(s => s.id === cleanSide(v))?.label ?? "";

/** The side of one day: its own if it has one, else the program's. */
export const daySide = (day: { side?: unknown } | null | undefined, programSide?: unknown) => cleanSide(day?.side) ?? cleanSide(programSide);

/** Program types about a couple ask "Whose side?" unless the studio turned it off (same rule as the server). */
/**
 * The name each day goes by wherever days are told apart by name (footage folders, the video list, music).
 * The day's own name; only when the program has that day at two places (once for the bride's side and once for the
 * groom's) the place is added: "Holud · Bride's side". Same rule as the API (bookings/coverage-side.ts).
 */
export function dayTitles(days: { eventType?: string | null; side?: unknown }[] | null | undefined): string[] {
  const list = days ?? [];
  const sidesOf = new Map<string, Set<string>>();
  for (const d of list) {
    const n = (d.eventType ?? "").trim().toLowerCase(), s = cleanSide(d.side);
    if (!n || (s !== "bride" && s !== "groom")) continue;
    sidesOf.set(n, (sidesOf.get(n) ?? new Set()).add(s));
  }
  return list.map(d => {
    const name = (d.eventType ?? "").trim(), s = cleanSide(d.side);
    return name && (s === "bride" || s === "groom") && (sidesOf.get(name.toLowerCase())?.size ?? 0) > 1 ? `${name} · ${sideLabel(s)}` : name;
  });
}
/** How many days a program really has: a day at two places is one day. */
export const dayCount = (days: { eventType?: string | null; date?: string | null }[] | null | undefined) =>
  new Set((days ?? []).map((d, i) => ((d.eventType ?? "").trim() || d.date ? `${(d.eventType ?? "").trim().toLowerCase()}|${d.date ?? ""}` : `#${i}`))).size;

export function typeHasSides(t?: { id?: string; name?: string; sides?: boolean } | null): boolean {
  if (!t) return false;
  if (typeof t.sides === "boolean") return t.sides;
  return /wedding|engagement|biye|bibaho|nikah|akd|holud|haldi|mehe?ndi|reception|walima|bou.?bhat|বিয়ে|বিবাহ/.test(`${t.id ?? ""} ${t.name ?? ""}`.toLowerCase());
}

// Colour is not the only sign — the words are always there.
const TONE: Record<Side, string> = {
  bride: "bg-[#FBF0DF] text-[#8F5410]", // warm gold — red read as a warning (Faisal 6-DEC-2026)
  groom: "bg-[#E6F0FB] text-[#1F5C99]",
  both: "bg-[#EEE8FD] text-[#5B3FD0]",
};
const TONE_DARK: Record<Side, string> = {
  bride: "bg-[#B36B12]/30 text-[#FFD9A3]",
  groom: "bg-[#1F5C99]/35 text-[#BBD9FF]",
  both: "bg-[#5B3FD0]/35 text-[#D5C8FF]",
};

/** A small pill: "Bride's side". Renders nothing when the side is not set. */
export function SideBadge({ side, short, dark, className }: { side: unknown; short?: boolean; dark?: boolean; className?: string }) {
  const s = cleanSide(side);
  if (!s) return null;
  const it = SIDES.find(x => x.id === s)!;
  return (
    <span className={cn("inline-flex items-center h-[22px] px-2 rounded-full text-[11.5px] font-bold whitespace-nowrap", (dark ? TONE_DARK : TONE)[s], className)}
      title={`Coverage: ${it.label}`}>
      {short ? it.short : it.label}
    </span>
  );
}

/** Three buttons to choose the side; pressing the chosen one again clears it. */
export function SidePicker({ value, onChange, label = "Whose side?", size = "md", segment }: { value: Side | null; onChange: (s: Side | null) => void; label?: string; size?: "sm" | "md"; /** One-line switch with short words (Bride, Groom, Both) */ segment?: boolean }) {
  if (segment) return (
    <div role="radiogroup" aria-label={label} className="grid grid-cols-3 p-1 rounded-full bg-[#F5F3FA] max-w-[360px]">
      {SIDES.map(s => {
        const on = value === s.id;
        return (
          <button key={s.id} type="button" role="radio" aria-checked={on} aria-label={s.label} onClick={() => onChange(on ? null : s.id)}
            className={cn("h-10 rounded-full text-[13.5px] font-semibold transition-all duration-200", on ? "bg-[#17151F] text-white shadow-sm" : "text-[#4A4658] hover:text-[#17151F]")}>
            {s.short}
          </button>
        );
      })}
    </div>
  );
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {SIDES.map(s => {
        const on = value === s.id;
        return (
          <button key={s.id} type="button" role="radio" aria-checked={on} onClick={() => onChange(on ? null : s.id)}
            className={cn("rounded-full font-semibold transition-colors", size === "sm" ? "h-8 px-3 text-[12.5px]" : "h-9 px-3.5 text-[13px]",
              on ? "bg-[#17151F] text-white" : "bg-[#F5F3FA] text-[#4A4658] hover:bg-[#EEEBF4]")}>
            {s.label}
          </button>
        );
      })}
    </div>
  );
}
