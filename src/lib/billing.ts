/**
 * Plan & billing: shared types and small helpers for the billing page, the checkout and the
 * "trial / plan has ended" screen.
 */
import { fmtMoney } from "@/lib/format";
import type { BillingAccess } from "@/components/billing/billing-banner";

export type Interval = "monthly" | "yearly";
export type Method = "bkash" | "nagad" | "rocket";

export interface Plan {
  id: string; name: string; slug: string; description: string | null; tagline: string | null; isPopular: boolean;
  priceMonthly: number; priceYearly: number; currency: string;
  /** The price before the discount, shown struck through (only when higher than the price). */
  regularPriceMonthly?: number | null; regularPriceYearly?: number | null;
  maxClients: number; maxTeamMembers: number; maxBookingsPerMonth: number;
  maxEmailsPerMonth?: number; maxSitePhotos?: number; faceCreditsMonthly?: number;
  features?: { featureKey: string; featureLabel: string; featureValue: string | null }[];
}
export interface Account { method: Method; number: string }
export interface PayRequest {
  id: string; number: string; state: "pending" | "approved" | "rejected"; amount: number; currency: string;
  method: Method; trxId: string; senderNumber: string | null; planId?: string | null; planName: string | null; interval: Interval | null;
  rejectReason: string | null; submittedAt: string; approvedAt: string | null; periodEnd: string | null;
  /** Free trial days put before the paid time; before launch there is no date yet. */
  freeDays?: number | null; afterLaunch?: boolean;
  kind?: ChangeKind | null; credit?: { amount: number; days: number; from: string | null } | null;
}
/** A payment request as the server keeps it; null when it is not one. */
export const readRequest = (v: unknown): PayRequest | null => {
  const r = v as PayRequest | null;
  return r && typeof r === "object" && typeof r.id === "string" && !!r.id && ["pending", "approved", "rejected"].includes(r.state) && typeof r.amount === "number" && typeof r.currency === "string" ? r : null;
};
/** What to pay now, worked out by the server the way it will save it. */
export interface Pay {
  amount: number; fullPrice: number; currency: string; /** Coupon or offer. */ discount: number; /** Unused time on the plan now. */ credit: number; offerPercent: number | null;
  coupon: { code: string; label: string; bonusDays: number; bonusCredits: number; /** false = the offer saves more, so that one counts. */ used: boolean } | null;
  /** Why the code that was typed can't be used, and why this plan can't be paid for now. */ couponError: string | null; blocked: string | null;
}
/** What paying for a plan now means (Faisal 19-DEC-2026). */
export type ChangeKind = "new" | "renew" | "upgrade" | "downgrade";
export interface Quote {
  kind: ChangeKind; planName: string; interval: Interval;
  currentPlanName: string | null; currentEndsAt: string | null;
  /** Unused paid time on the plan now, in taka, taken off a bigger plan. */
  credit: number; creditDays: number;
  startsAt: string;
  /** Free trial days left (added), where the paid time ends, and: before launch, so no dates yet. */
  freeDays?: number; endsAt?: string; afterLaunch?: boolean;
  overLimits: { key: string; label: string; used: number; max: number }[];
  pay: Pay;
}
export type Use = { used: number; max: number | null };
export interface BillingStatus {
  status: string; plan: { id: string; name: string; slug?: string } | null; interval: Interval | null;
  access: BillingAccess; pendingRequest: PayRequest | null; history: PayRequest[];
  /** A smaller plan paid for, starting when the plan now ends. */
  nextPlan?: { id: string; name: string; slug: string; interval: Interval; startsAt: string; afterLaunch?: boolean } | null;
  /** The plan is on and free trial days come before its paid time. */
  free?: { afterLaunch: boolean; paidFrom: string | null; days: number | null } | null;
  /** Win-back offer: percent off the first monthly payment, until a date. */
  offer?: { percent: number; until: string } | null;
  usage?: { planName: string | null; trial: boolean; clients: Use; programsThisMonth: Use; team: Use };
  made?: { clients: number; programs: number; quotes: number; payments: number; paid: number; galleries: number };
}
export interface TrialState { canExtend: boolean; extendedAt: string | null; extendDays: number }

export const METHOD_LABEL: Record<Method, string> = { bkash: "bKash", nagad: "Nagad", rocket: "Rocket" };
export const METHOD_COLOR: Record<Method, string> = { bkash: "#E2136E", nagad: "#EC1C24", rocket: "#8C3494" };

export const money = (n: number, cur = "BDT") => fmtMoney(n, cur);
export const fmtDate = (d: string | null | undefined) =>
  d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—";

/** Unlimited is stored as 9999 (or 0). */
export const unlimited = (n: number) => !n || n >= 9999;
export const limitText = (n: number, what: string) => (unlimited(n) ? `Unlimited ${what}` : `${n.toLocaleString("en-US")} ${what}`);

/** The price for a plan and length; the win-back offer takes its percent off the first monthly payment (the server does the same). */
export function priceOf(p: Plan, iv: Interval, offer?: { percent: number } | null) {
  if (iv === "yearly") return p.priceYearly;
  return offer ? Math.round((p.priceMonthly * (100 - offer.percent)) / 100) : p.priceMonthly;
}
/** The struck-through price for a plan and length, when the plan has one. */
export const regularOf = (p: Plan, iv: Interval) => (iv === "yearly" ? p.regularPriceYearly : p.regularPriceMonthly) ?? null;
/** How much a year costs less than 12 months, in % (0 when it doesn't). */
export const yearlySavePercent = (p: Plan) => (p.priceMonthly > 0 ? Math.max(0, Math.round((1 - p.priceYearly / (p.priceMonthly * 12)) * 100)) : 0);

/** The lines every plan card and the checkout summary show. */
export function planLines(p: Plan, n = 6) {
  return [
    limitText(p.maxClients, "clients"),
    `${unlimited(p.maxBookingsPerMonth) ? "Unlimited" : p.maxBookingsPerMonth} programs a month`,
    limitText(p.maxTeamMembers, "team members"),
    ...(p.features ?? []).map(f => f.featureLabel),
  ].slice(0, n);
}

/** Where "Choose <plan>" goes. */
export const checkoutHref = (slug: string, iv: Interval) => `/billing/checkout?plan=${encodeURIComponent(slug)}&cycle=${iv}`;
