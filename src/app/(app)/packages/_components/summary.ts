/**
 * Package helpers shared by the Packages page and the quote form:
 * the package shape and its "what you get" lines.
 */
import { TEAM_ROLES } from "../../team/_components/rate-card";

export interface StaffingLine { role: string; level?: string; count: number; }

/** A team for each day (same shape as the API's dayPlan). */
/** `level` is optional ("lead" | "senior" | "junior"): a package may ask for "1 Lead Photographer". */
export type PlanCrew = { role: string; level?: string; count: number };
export const CREW_LEVELS = [{ id: "lead", label: "Lead" }, { id: "senior", label: "Senior" }, { id: "junior", label: "Junior" }];
const levelRank = (l?: string) => (l === "lead" ? 0 : l === "senior" ? 1 : l === "junior" ? 3 : 2);
export const crewKey = (c: { role: string; level?: string }) => `${c.role}|${c.level ?? ""}`;
/** Roles stay in the order they were added; inside one role: lead, senior, no level, junior (the server orders the same way). */
export function sortCrew<T extends { role: string; level?: string }>(list: T[]): T[] {
  const first = new Map<string, number>();
  list.forEach((c, i) => { if (!first.has(c.role)) first.set(c.role, i); });
  return [...list].sort((a, b) => first.get(a.role)! - first.get(b.role)! || levelRank(a.level) - levelRank(b.level));
}
export type PlanShift = { id: string; label: string; start: string | null; end: string | null; crew: PlanCrew[] };
export type PlanPlace = { side: "bride" | "groom" | null; shifts: PlanShift[] };
export type PlanDay = { id: string; name: string; videos?: "each" | "together"; places: PlanPlace[] };
export type DayPlan = { days: PlanDay[] };

export interface Pkg {
  id: string; name: string; description?: string; category?: string;
  basePrice: number; currency: string; priceIsNegotiable: boolean;
  durationHours?: number; durationDays?: number; durationUnit?: "hours" | "days";
  deliveryDays?: number; deliverablesDescription?: string;
  eventTypesIncluded?: string[]; staffing?: StaffingLine[];
  /** A team for each day; null / missing = the same team every day. */
  dayPlan?: DayPlan | null;
  photoEditCount?: number; trailerCount?: number; fullVideoCount?: number;
  /** Every photo edited ("All photos edited" instead of a number). */
  photoEditAll?: boolean;
  ritualsIncluded?: string[]; deliveryMethod?: string;
  isActive: boolean; isVisibleInPortal: boolean; sortOrder: number;
  /** Made from a StuPanel ready-made package and not edited yet */
  isSample?: boolean; readyKey?: string | null;
  /** Client corrections after delivery: null = the studio's setting; limit 0 = no limit. */
  correctionsIncluded?: boolean | null; correctionLimit?: number | null;
}

export const DELIVERY_METHODS = [
  { value: "google_drive", label: "Online (Google Drive)" },
  { value: "pendrive", label: "USB drive" },
  { value: "both", label: "Online + USB drive" },
  { value: "other", label: "Other" },
];
export const DELIVERY_LABELS: Record<string, string> = Object.fromEntries(DELIVERY_METHODS.map(d => [d.value, d.value === "other" ? "Custom delivery" : d.label]));

/** Old packages saved day keys like "pre_wedding"; show them readable. */
export const dayLabel = (v: string) => (/^[a-z_]+$/.test(v) ? v.split("_").map(w => w[0].toUpperCase() + w.slice(1)).join(" ") : v);
export const roleLabel = (r: string) => TEAM_ROLES.find(x => x.id === r)?.label ?? r;
/** Level names (a role in a package can have one; older packages also saved "associate" and "top_senior"). */
export const LEVEL_LABELS: Record<string, string> = { junior: "Junior", associate: "Associate", senior: "Senior", lead: "Lead", top_senior: "Top Senior" };

/** "What you get" lines — shared by the card and the drawer preview. */
export function summaryLines(p: Partial<Pkg>): string[] {
  const lines: string[] = [];
  (p.staffing ?? []).forEach(s => {
    const level = s.level ? `${LEVEL_LABELS[s.level] ?? s.level} ` : "";
    lines.push(`${s.count} ${level}${roleLabel(s.role)}${s.count > 1 ? "s" : ""}`);
  });
  if (p.durationUnit === "days" && p.durationDays) lines.push(`${p.durationDays} day${p.durationDays > 1 ? "s" : ""} coverage`);
  else if (p.durationHours) lines.push(`${p.durationHours} hour${p.durationHours > 1 ? "s" : ""} coverage`);
  if (p.photoEditAll) lines.push("All photos edited");
  else if (p.photoEditCount) lines.push(`${p.photoEditCount} edited photo${p.photoEditCount > 1 ? "s" : ""}`);
  if (p.trailerCount || p.fullVideoCount) {
    lines.push([
      p.trailerCount ? `${p.trailerCount} trailer${p.trailerCount > 1 ? "s" : ""}` : null,
      p.fullVideoCount ? `${p.fullVideoCount} full video${p.fullVideoCount > 1 ? "s" : ""}` : null,
    ].filter(Boolean).join(" + "));
  }
  if (p.ritualsIncluded?.length) lines.push(`Also: ${p.ritualsIncluded.join(", ")}`);
  if (p.deliveryMethod) lines.push(`Delivered via ${DELIVERY_LABELS[p.deliveryMethod] ?? p.deliveryMethod}`);
  if (p.correctionsIncluded) lines.push(p.correctionLimit ? `${p.correctionLimit} change${p.correctionLimit > 1 ? "s" : ""} after delivery for each video or photo set` : "Changes after delivery included");
  return lines;
}


// ─── A team for each day ─────────────────────────────────────────────────────
/** Role by role, the most a place needs at one moment (its biggest shift). */
function placePeak(p: PlanPlace) {
  const m = new Map<string, number>();
  for (const s of p.shifts) for (const c of s.crew) m.set(crewKey(c), Math.max(m.get(crewKey(c)) ?? 0, c.count));
  return m;
}
function dayPeak(d: PlanDay) {
  const m = new Map<string, number>();
  for (const p of d.places) for (const [key, n] of placePeak(p)) m.set(key, (m.get(key) ?? 0) + n);
  return m;
}
/** The package's one team list from its plan: for each role the most needed on one day (the server works out the same). */
export function planStaffing(plan: DayPlan): StaffingLine[] {
  const best = new Map<string, number>();
  for (const d of plan.days) for (const [key, n] of dayPeak(d)) best.set(key, Math.max(best.get(key) ?? 0, n));
  return sortCrew([...best].map(([key, count]) => { const [role, level] = key.split("|"); return { role, ...(level ? { level } : {}), count }; }));
}
/** Days, shifts, seats (one person on one shift) and the most people working at the same time. */
export function planTotals(plan: DayPlan) {
  let shifts = 0, seats = 0, peak = 0;
  for (const d of plan.days) {
    let now = 0;
    for (const p of d.places) {
      let most = 0;
      for (const s of p.shifts) { shifts++; const n = s.crew.reduce((a, c) => a + c.count, 0); seats += n; most = Math.max(most, n); }
      now += most;
    }
    peak = Math.max(peak, now);
  }
  return { days: plan.days.length, shifts, seats, peak };
}
/** "Lead Photographer" / "Photographer". */
export const crewLabel = (role: string, level?: string, name = roleLabel(role)) => `${level ? `${LEVEL_LABELS[level] ?? level} ` : ""}${name}`;
export type TeamGroup = { days: string[]; two: boolean; places: { side: PlanPlace["side"]; crew: { role: string; level?: string; count: number }[] }[] };
/**
 * The card's team blocks: days that have exactly the same team share one block ("Holud · Biye · Bou Bhat"),
 * so a four-day package with one team is not written four times. A place shows its biggest shift, role by role.
 */
export function planGroups(plan: DayPlan): TeamGroup[] {
  const out: (TeamGroup & { key: string })[] = [];
  for (const d of plan.days) {
    const places = d.places.map(p => ({
      side: p.side,
      crew: sortCrew([...placePeak(p)].map(([key, count]) => { const [role, level] = key.split("|"); return { role, ...(level ? { level } : {}), count }; })),
    }));
    const key = JSON.stringify(places);
    const same = out.find(g => g.key === key);
    if (same) same.days.push(d.name); else out.push({ key, days: [d.name], two: d.places.length === 2, places });
  }
  return out.map(({ days, two, places }) => ({ days, two, places }));
}

/**
 * The team, day by day, as quote lines the client reads (only when it says more than one list would):
 * "Holud (Bride's side): 1 Lead Photographer, 1 Senior Cinematographer". Days with the same team share a line.
 * [] when every day has the same team at one place (the plain team list says it all).
 */
export function planTeamLines(plan: DayPlan | null | undefined): string[] {
  if (!plan?.days?.length) return [];
  const groups = planGroups(plan);
  if (groups.length < 2 && !groups.some(g => g.two)) return [];
  const crew = (list: { role: string; level?: string; count: number }[]) =>
    list.map(c => `${c.count} ${crewLabel(c.role, c.level)}${c.count > 1 ? "s" : ""}`).join(", ");
  const out: string[] = [];
  for (const g of groups) {
    const days = g.days.join(" + ");
    for (const pl of g.places) {
      if (!pl.crew.length) continue;
      const side = g.two && pl.side ? ` (${pl.side === "bride" ? "Bride's side" : "Groom's side"})` : "";
      out.push(`${days}${side}: ${crew(pl.crew)}`);
    }
  }
  return out;
}

/** Names of the days a package covers at two places at once (lower case). */
export function twoPlaceDays(plan: DayPlan | null | undefined): Set<string> {
  return new Set((plan?.days ?? []).filter(d => d.places.length === 2).map(d => d.name.trim().toLowerCase()));
}
