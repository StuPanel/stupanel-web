import type { AreaKey } from "@/lib/access";

/**
 * What one person's bill on a program really is (same rule as the API's core/money/program-money.ts memberMoney):
 * a program that is not confirmed owes nothing; a cancelled one only what was paid and the approved costs they paid themselves.
 */
type Entry = { totalBill?: number | string; paidAmount?: number | string; lines?: { key?: string; amount?: number | string }[] };
const r2 = (n: number) => Math.round(n * 100) / 100;
export function entryMoney(status: string, e: Entry) {
  const paid = r2(Number(e.paidAmount || 0));
  const costs = r2((e.lines ?? []).reduce((s, l) => s + (String(l.key ?? "").startsWith("claim|") ? Number(l.amount || 0) : 0), 0));
  if (status === "inquiry" || status === "quote_sent") return { bill: paid, paid, due: 0 };
  const bill = status === "cancelled" || status === "refunded" ? Math.max(paid, costs) : r2(Number(e.totalBill || 0));
  return { bill, paid, due: r2(Math.max(0, bill - paid)) };
}

type Day = { date?: string | null; shifts?: { assignments?: { id?: string }[] }[] };
/** Due today or after work still to come (same rule as the API's core/money/member-balance.ts). `last` = their last own day. */
export function entryDue(b: { status: string; eventDays?: Day[] | null; eventDate?: string | null; eventEndDate?: string | null }, e: Entry & { memberId?: string }, today: string) {
  const m = entryMoney(b.status, e), days = b.eventDays ?? [];
  const mine = days.filter(d => (d.shifts ?? []).some(s => (s.assignments ?? []).some(a => !!a.id && a.id === e.memberId)));
  let dates = (mine.length ? mine : days).map(d => d.date ?? "");
  if (!mine.length || !dates.some(Boolean)) dates = [...dates, b.eventDate ?? "", b.eventEndDate ?? ""];
  const last = dates.filter(Boolean).map(d => d.slice(0, 10)).sort().pop() ?? "";
  if (!last || last <= today || ["cancelled", "refunded", "editing", "ready_for_delivery", "delivered", "completed"].includes(b.status)) return { ...m, last, now: m.due, later: 0 };
  const costs = (e.lines ?? []).reduce((s, l) => s + (String(l.key ?? "").startsWith("claim|") ? Number(l.amount || 0) : 0), 0);
  const now = r2(Math.min(m.due, Math.max(0, costs - m.paid)));
  return { ...m, last, now, later: r2(m.due - now) };
}

/** May this person do this part of Team pay? The owner always; a manager when the owner ticked it. */
export const mayPay = (user: { role?: string; permissions?: string[] } | null | undefined, area: AreaKey = "team-pay") =>
  user?.role !== "manager" || (user.permissions ?? []).includes(area);

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
