import type { CostEntry, TeamMember } from "./types";
import { onSalary } from "./pricing";

/**
 * An editor chosen after the program was made is not on the team bill until someone writes their pay (Faisal
 * 23-DEC-2026). null = not set yet. A 0 typed by hand counts as set (someone who edits without pay for each program).
 */
export function editorPay(entries: CostEntry[] | null | undefined, userId: string, role: string): number | null {
  const e = (entries ?? []).find(x => x.memberId === userId);
  if (!e) return null;
  if (e.inProfit) return 0; // the owner's own work, left in the studio's profit: nothing to write
  // The old form kept one amount without lines.
  if (!e.lines) return Number(e.totalBill) > 0 ? Number(e.totalBill) : null;
  const lines = e.lines.filter(l => l.key === `edit|${role}`);
  if (!lines.length) return null;
  const sum = lines.reduce((s, l) => s + Number(l.amount || 0), 0);
  return sum > 0 || lines.some(l => l.edited) ? sum : null;
}

/** Pay still to be written for this editor (not for people on a monthly salary). */
export const editorPayMissing = (entries: CostEntry[] | null | undefined, userId: string, role: string, team: Pick<TeamMember, "id" | "payRate" | "payRateType">[]) =>
  editorPay(entries, userId, role) === null && !onSalary(team.find(t => t.id === userId));
