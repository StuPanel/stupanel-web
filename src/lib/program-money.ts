/**
 * What a client owes on a program: the same rule as the API (core/money/program-money.ts).
 *  • Not booked yet (inquiry, quote sent): its price is an estimate, nothing is owed.
 *  • Cancelled or refunded: nothing is owed; the studio has what it kept.
 *  • Booked: price with VAT, less what is paid.
 */
type Money = { status?: string; grandTotal: unknown; paidAmount: unknown };
const r2 = (n: number) => Math.round(n * 100) / 100;
export const notBooked = (status?: string) => status === "inquiry" || status === "quote_sent";
export const calledOff = (status?: string) => status === "cancelled" || status === "refunded";
/** What is not paid of the price, whatever the program's status. */
export const leftOf = (b: Money) => r2(Math.max(0, (Number(b.grandTotal) || 0) - (Number(b.paidAmount) || 0)));
export const dueOf = (b: Money) => (notBooked(b.status) || calledOff(b.status) ? 0 : leftOf(b));
