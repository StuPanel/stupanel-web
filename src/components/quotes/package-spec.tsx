"use client";

/**
 * A package's details on a quote, laid out the way a client reads them (Faisal 9-DEC-2026: the plain
 * one-tick-per-line list was hard to read — which days, how many photographers, what they get).
 *
 * The text stays the source (the studio can still edit it, old quotes keep working): each line is sorted into
 *   · the days it covers        "Holud + Wedding + Reception (Walima)"
 *   · the team, day by day      "Holud (Bride's side): 1 Lead Photographer, 1 Senior Cinematographer"
 *   · one team for every day    "1 Lead Photographer"
 *   · what the client gets      "300 edited photos", "Delivered via Online + USB drive"…
 */
import { BookOpen, Camera, Check, Clapperboard, Clock, Film, HardDrive, Images, Plane, RefreshCw, Sparkles, User, Video, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type SpecCrew = { count: number; label: string };
export type SpecTeam = { days: string[]; side: "bride" | "groom" | null; crew: SpecCrew[]; everyDay?: boolean };
export type Spec = { days: string[]; team: SpecTeam[]; gets: string[] };

const ROLE = /(photographer|cinematographer|videographer|photo editor|video editor|editor|drone pilot|drone operator|drone|assistant|makeup artist|light ?man)s?$/i;
function crewOf(part: string): SpecCrew | null {
  const m = part.trim().match(/^(\d{1,3})\s*[×x]?\s+(.+)$/);
  return m && ROLE.test(m[2].trim()) ? { count: Number(m[1]), label: m[2].trim() } : null;
}
function crewList(text: string): SpecCrew[] | null {
  const parts = text.split(/,\s*/).filter(Boolean);
  const out = parts.map(crewOf);
  return parts.length && out.every(Boolean) ? (out as SpecCrew[]) : null;
}
const splitDays = (s: string) => s.split(/\s*\+\s*|\s*·\s*/).map(x => x.trim()).filter(Boolean);

/** Sort the text's lines; `dayNames` (the quote's days) helps spot a one-day line like "Wedding". */
export function parseSpec(text: string | null | undefined, dayNames: string[] = []): Spec {
  const lines = (text ?? "").split("\n").map(l => l.replace(/^[\s•\-–✓]+/, "").trim()).filter(Boolean);
  const known = new Set(dayNames.map(d => d.trim().toLowerCase()).filter(Boolean));
  const spec: Spec = { days: [], team: [], gets: [] };
  const everyDay: SpecCrew[] = [];
  lines.forEach((line, i) => {
    // The days: the first line, made only of day names ("Holud + Wedding").
    if (i === 0 && !/\d/.test(line) && !line.includes(":")) {
      const ds = splitDays(line);
      if (ds.length > 1 || (ds.length === 1 && known.has(ds[0].toLowerCase()))) { spec.days = ds; return; }
    }
    // A team for some days (and one side): "Holud (Bride's side): 1 Lead Photographer, …".
    const per = line.match(/^(.+?)(?:\s*\((bride|groom)'s side\))?\s*:\s*(.+)$/i);
    if (per) {
      const crew = crewList(per[3]);
      if (crew) { spec.team.push({ days: splitDays(per[1]), side: per[2] ? (per[2].toLowerCase() as "bride" | "groom") : null, crew }); return; }
    }
    // One team for every day: "1 Lead Photographer" (or a few, comma-separated).
    const crew = crewList(line);
    if (crew) { everyDay.push(...crew); return; }
    spec.gets.push(line);
  });
  if (everyDay.length) spec.team.unshift({ days: spec.days, side: null, crew: everyDay, everyDay: true });
  return spec;
}

export const specHasShape = (s: Spec) => s.team.length > 0 || s.days.length > 0;

function roleIcon(label: string): LucideIcon {
  const l = label.toLowerCase();
  if (l.includes("cinemato") || l.includes("videograph")) return Video;
  if (l.includes("drone")) return Plane;
  if (l.includes("editor")) return Clapperboard;
  if (l.includes("photograph")) return Camera;
  return User;
}
function getIcon(text: string): LucideIcon {
  const l = text.toLowerCase();
  if (/^also\b/.test(l)) return Sparkles;
  if (/deliver|usb|pen ?drive|google drive|online/.test(l)) return HardDrive;
  if (/trailer|video|film|teaser|reel|highlight/.test(l)) return Film;
  if (/photo|picture|image/.test(l)) return Images;
  if (/album|book|print/.test(l)) return BookOpen;
  if (/change|correction|revision/.test(l)) return RefreshCw;
  if (/coverage|hour|day/.test(l)) return Clock;
  return Check;
}
const sideLabel = (s: SpecTeam["side"]) => (s === "bride" ? "Bride's side" : s === "groom" ? "Groom's side" : "");

function Label({ children, rule }: { children: React.ReactNode; rule?: boolean }) {
  return rule
    ? <p className="mb-2.5 flex items-center gap-2 text-[12.5px] font-bold text-[#6B6680] after:content-[''] after:flex-1 after:h-px after:bg-[#E9E5F1]">{children}</p>
    : <p className="text-[12px] font-semibold text-[#6B6680] mb-1.5">{children}</p>;
}

/**
 * The package's details. `dense` for narrow places (the studio's quote drawer, the form).
 * Text with no days or team (most extras) shows as a tidy list.
 */
export function PackageSpec({ text, dayNames, dense, className }: { text?: string | null; dayNames?: string[]; dense?: boolean; className?: string }) {
  const spec = parseSpec(text, dayNames);
  if (!spec.days.length && !spec.team.length && !spec.gets.length) return null;
  const onlyGets = !specHasShape(spec);
  const gets = spec.gets.length > 0 && (!dense ? (
    <ul className="grid gap-2 sm:grid-cols-2">
      {spec.gets.map((g, i) => {
        const I = getIcon(g);
        return (
          <li key={i} className="flex items-center gap-3 p-2.5 sm:p-3 rounded-[14px] bg-[#F7F6FA] text-[13.5px] font-semibold leading-snug text-[#33303F]">
            <span className="w-8 h-8 rounded-[10px] bg-white text-[#5B3FD0] flex items-center justify-center flex-shrink-0 shadow-[0_1px_2px_rgba(22,18,40,.07)]"><I className="w-4 h-4" /></span>
            <span className="min-w-0">{g}</span>
          </li>
        );
      })}
    </ul>
  ) :
    <ul className={cn("grid gap-x-5 gap-y-1.5", !dense && spec.gets.length > 2 && "sm:grid-cols-2")}>
      {spec.gets.map((g, i) => {
        const I = getIcon(g);
        return (
          <li key={i} className="flex items-start gap-2 text-[13px] leading-[19px] text-[#33303F]">
            <span className="mt-px w-[18px] h-[18px] rounded-full bg-[#E3F2F1] text-[#126B66] flex items-center justify-center flex-shrink-0"><I className="w-[11px] h-[11px]" strokeWidth={2.4} /></span>
            <span className="min-w-0">{g}</span>
          </li>
        );
      })}
    </ul>
  );
  if (onlyGets) return <div className={className}>{gets}</div>;

  return (
    <div className={cn("space-y-3.5", className)}>
      {spec.team.length > 0 ? (
        <div>
          <Label rule={!dense}>{dense ? "Team" : spec.team.length > 1 || spec.team.some(t => !t.everyDay) ? "Your team, day by day" : "Your team"}</Label>
          <div className={cn("rounded-[14px] border border-[#E9E5F1] divide-y divide-[#EEEBF4] overflow-hidden", dense ? "bg-[#FCFBFE]" : "bg-white")}>
            {spec.team.map((t, i) => (
              <div key={i} className={cn("px-3 py-2.5 flex flex-col gap-2", !dense && "px-3.5 py-3 sm:flex-row sm:items-center sm:gap-4")}>
                <div className={cn("min-w-0 flex flex-wrap items-center gap-x-2 gap-y-1", !dense && "sm:block sm:w-[170px] sm:flex-shrink-0")}>
                  <p className="text-[13px] font-semibold text-[#17151F] leading-tight">
                    {t.everyDay ? (spec.team.length > 1 ? "Every day" : t.days.length > 1 ? "Every day" : t.days[0] ?? "Team") : t.days.join(" · ")}
                  </p>
                  {t.everyDay && t.days.length > 1 && <p className="w-full text-[12px] text-[#6B6680] leading-tight sm:mt-0.5">{t.days.join(" · ")}</p>}
                  {t.side && <span className={cn("sm:mt-1 inline-flex h-5 px-2 rounded-full text-[11px] font-semibold items-center", t.side === "bride" ? "bg-[#FBF2FA] text-[#9E3A8C]" : "bg-[#E8F0FA] text-[#1F5C99]")}>{sideLabel(t.side)}</span>}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {t.crew.map((c, j) => {
                    const I = roleIcon(c.label);
                    return (
                      <span key={j} className="inline-flex items-center gap-1.5 h-7 pl-1 pr-2.5 rounded-full bg-white border border-[#E4E0EC] text-[12.5px] text-[#33303F] whitespace-nowrap">
                        <span className="w-5 h-5 rounded-full bg-[#E3F2F1] text-[#126B66] flex items-center justify-center"><I className="w-3 h-3" strokeWidth={2.2} /></span>
                        <b className="font-bold text-[#17151F] tabular-nums">{c.count}</b>{c.label}
                      </span>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : spec.days.length > 0 && (
        <div>
          <Label>Covers</Label>
          <div className="flex flex-wrap gap-1.5">
            {spec.days.map(d => <span key={d} className="h-7 px-2.5 rounded-full bg-[#F1EFF6] text-[12.5px] font-semibold text-[#4A4658] inline-flex items-center">{d}</span>)}
          </div>
        </div>
      )}
      {gets && (
        <div>
          <Label rule={!dense}>What you get</Label>
          {gets}
        </div>
      )}
    </div>
  );
}
