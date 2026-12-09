/**
 * Package → what the poster says: the team for each day (days with the same team together, the level
 * written like the website: "1 lead photographer"), what the client gets, and the price.
 */
import { formatCurrency } from "@/lib/format";
import { TEAM_ROLES } from "../../../team/_components/rate-card";
import { LEVEL_LABELS, dayLabel, planGroups, roleLabel, type Pkg } from "../summary";
import type { TeamRow } from "./draw";

const known = (role: string) => TEAM_ROLES.some(r => r.id === role);

/** "1 lead photographer, 2 cinematographers" (a studio's own role keeps its own spelling). */
export function crewText(crew: { role: string; level?: string; count: number }[]) {
  return crew.filter(c => c.count > 0).map(c => {
    const lvl = c.level ? `${(LEVEL_LABELS[c.level] ?? c.level).toLowerCase()} ` : "";
    const name = known(c.role) ? roleLabel(c.role).toLowerCase() : roleLabel(c.role);
    return `${c.count} ${lvl}${name}${c.count > 1 && known(c.role) ? "s" : ""}`;
  }).join(", ");
}

export function teamRows(p: Pkg): TeamRow[] {
  if (p.dayPlan?.days?.length) {
    return planGroups(p.dayPlan).map(g => ({
      days: g.days.map(dayLabel),
      places: g.places.map(pl => ({ side: pl.side ?? null, text: crewText(pl.crew) })),
    }));
  }
  // An older package without a day plan: one row with its team.
  const team = crewText((p.staffing ?? []).map(s => ({ role: s.role, level: s.level, count: s.count })));
  const days = (p.eventTypesIncluded ?? []).map(dayLabel);
  return team ? [{ days: days.length ? [days.join(" · ")] : ["Your day"], places: [{ side: null, text: team }] }] : [];
}

/** "200 edited photos · 2 trailers and 1 full video · ready in 30 days". */
export function getsText(p: Pkg) {
  const out: string[] = [];
  if (p.photoEditAll) out.push("all photos edited");
  else if (p.photoEditCount) out.push(`${p.photoEditCount} edited photo${p.photoEditCount > 1 ? "s" : ""}`);
  const v = [
    p.trailerCount ? `${p.trailerCount} trailer${p.trailerCount > 1 ? "s" : ""}` : "",
    p.fullVideoCount ? `${p.fullVideoCount} full video${p.fullVideoCount > 1 ? "s" : ""}` : "",
  ].filter(Boolean).join(" and ");
  if (v) out.push(v);
  if (p.deliveryDays) out.push(`ready in ${p.deliveryDays} day${p.deliveryDays > 1 ? "s" : ""}`);
  return out.join(" · ");
}

export const priceText = (p: Pkg) => (Number(p.basePrice) > 0 ? formatCurrency(p.basePrice, p.currency) : null);
export const kickerText = (p: Pkg) => (p.category ? `${p.category} package` : "Package");

/** Short lines for a column of the comparison poster. */
export function compareLines(p: Pkg): string[] {
  const rows = teamRows(p).map(r => {
    const people = r.places.length === 2 ? `${r.places.map(pl => pl.text).join(" + ")}` : r.places[0]?.text ?? "";
    return `${r.days.join(" · ")}${r.places.length === 2 ? " (two homes)" : ""}: ${people}`;
  });
  const gets = getsText(p).split(" · ").filter(Boolean);
  return [...rows.slice(0, 3), ...(rows.length > 3 ? [`+ ${rows.length - 3} more`] : []), ...gets];
}
