/**
 * Seats of a shift: what the package asks for ("1 Lead Photographer, 1 Photographer") against the people on it.
 * A person fills the seat of their role and level first; anyone else with that role fills what is still empty
 * (so a seat never stays "empty" just because the level was not written on the person).
 */
import type { Shift } from "./types";

export type Seat = { role: string; level?: string; count: number; filled: number; left: number };

export function shiftSeats(sh: Pick<Shift, "needs" | "assignments">): Seat[] {
  const seats: Seat[] = (sh.needs ?? []).filter(n => n.count > 0).map(n => ({ role: n.role, level: n.level || undefined, count: n.count, filled: 0, left: n.count }));
  const spare: { role: string }[] = [];
  for (const a of sh.assignments) {
    const own = seats.find(s => s.role === a.role && (s.level ?? "") === (a.level ?? "") && s.filled < s.count);
    if (own) own.filled++; else spare.push(a);
  }
  for (const a of spare) {
    const any = seats.find(s => s.role === a.role && s.filled < s.count);
    if (any) any.filled++;
  }
  for (const s of seats) s.left = s.count - s.filled;
  return seats;
}
