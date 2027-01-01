"use client";

/**
 * What the Reports page asks the API for, each part on its own (lib/use-section.ts), and how each answer is checked.
 */
import { isRec, listOf, nums, type Read, type Rec } from "@/lib/use-section";

export interface Summary {
  year: number; totalPrograms: number; contractValue: number; netRevenue: number;
  /** Inside netRevenue: netRevenue − vat − totalCost = netProfit. */
  vat: number;
  collected: number; outstanding: number; totalDiscount: number;
  teamCost: number; transportCost: number; albumCost: number; equipCost: number;
  otherCost: number; spentCost?: number; totalCost: number; netProfit: number; margin: number;
  month?: number | null;
  /** The studio's own money (Faisal 22-DEC-2026): real profit = programs' profit + other income − office − salaries. */
  studio?: {
    otherIncome: number; office: number; salaries: number; gear: number; ownerTook: number; ownerPut: number;
    byCategory: Record<string, number>; invoicesWithoutProgram: number; /** VAT inside that money; realProfit leaves it out. */ invoicesVat?: number; realProfit: number;
  };
  /** Only when the studio pays referrals (Settings → Referrals); counted in totalCost and netProfit. */
  referralPay?: { earned: number; paid: number; owed: number; waiting: number } | null;
}
export interface MonthlyData { month: number; programs: number; revenue: number; vat: number; costs: number; profit: number; realProfit?: number; otherIncome?: number; office?: number; salaries?: number; gear?: number }
export interface TopClient { client: { id: string; firstName: string; lastName?: string; phone?: string }; revenue: number; programs: number }
export interface StatusItem { status: string; count: number; revenue: number }
export interface TeamEarning { memberName: string; totalEarned: number; paid?: number; owed?: number; later?: number; programs: number }

const cents = (n: number) => Math.round(n * 100) / 100;
/** The VAT of an answer; worked out from the same sum when the server does not name it yet. */
const vatOf = (v: Rec, sales: string, costs: string, profit: string) => (typeof v.vat === "number" ? v.vat : cents((v[sales] as number) - (v[costs] as number) - (v[profit] as number)));

export const readSummary: Read<Summary> = (v, q) => {
  if (!nums(v, ["year", "totalPrograms", "netRevenue", "collected", "outstanding", "totalDiscount", "teamCost", "transportCost", "albumCost", "equipCost", "otherCost", "totalCost", "netProfit", "margin"])) return null;
  if (v.year !== Number(q.get("year")) || (v.month ?? 0) !== Number(q.get("month") ?? 0)) return null;
  if (v.studio !== undefined && !(nums(v.studio, ["otherIncome", "office", "salaries", "gear", "ownerTook", "ownerPut", "invoicesWithoutProgram", "realProfit"]) && isRec(v.studio.byCategory))) return null;
  return { ...v, vat: vatOf(v, "netRevenue", "totalCost", "netProfit") } as unknown as Summary;
};
export const readMonthly: Read<MonthlyData[]> = v =>
  (Array.isArray(v) && v.length === 12 && v.every(m => nums(m, ["month", "programs", "revenue", "costs", "profit"])) ? v.map(m => ({ ...m, vat: vatOf(m, "revenue", "costs", "profit") }) as unknown as MonthlyData) : null);
export const readClients = listOf<TopClient>(x => nums(x, ["revenue", "programs"]) && isRec(x.client) && typeof x.client.id === "string");
export const readStatus = listOf<StatusItem>(x => nums(x, ["count", "revenue"]) && typeof x.status === "string");
export const readTeam = listOf<TeamEarning>(x => nums(x, ["totalEarned", "programs"]));
export const readYears: Read<number[]> = v => { const l = Array.isArray(v) ? v.map(Number).filter(Boolean) : []; return l.length ? l : null; };
