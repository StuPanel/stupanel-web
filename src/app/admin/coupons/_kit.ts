/** Shared bits of Super Admin → Coupons (v2, Faisal 3-DEC-2026). Rules live in the API (billing/coupon-kit.ts). */
import { API_URL as API } from "@/lib/api";

export type Audience = "all" | "new" | "trial" | "lapsed";
export type Interval = "any" | "monthly" | "yearly";
export type DiscountType = "percent" | "fixed" | "none";

export interface Coupon {
  id: string; code: string; description: string | null;
  discountType: DiscountType; discountValue: number; maxDiscount: number | null;
  bonusDays: number; bonusCredits: number;
  forPlans: boolean; forCredits: boolean; planIds: string[]; interval: Interval;
  audience: Audience; companyIds: string[];
  maxUses: number | null; useCount: number; perStudio: number; minAmount: number | null;
  validFrom: string | null; validUntil: string | null; isActive: boolean; groupName: string | null;
  discountGiven: number; revenue: number; studiosUsed: number; offer: string; createdAt: string;
}
export type Named = { id: string; name: string };
export type Usage = { companyId: string; studio: string; uses: number; discountGiven: number; paid: number; firstUsedAt: string; lastUsedAt: string };

/** The form: strings for the number boxes, so a box can be empty. */
export type Form = {
  code: string; description: string;
  discountType: DiscountType; discountValue: string; maxDiscount: string; bonusDays: string; bonusCredits: string;
  forPlans: boolean; forCredits: boolean; allPlans: boolean; planIds: string[]; interval: Interval;
  audience: Audience; onlyStudios: boolean; studios: Named[];
  maxUses: string; perStudio: string; minAmount: string; validFrom: string; validUntil: string; isActive: boolean;
  // Many codes at once
  bulk: boolean; count: string; prefix: string; groupName: string;
};

export const emptyForm: Form = {
  code: "", description: "", discountType: "percent", discountValue: "", maxDiscount: "", bonusDays: "", bonusCredits: "",
  forPlans: true, forCredits: false, allPlans: true, planIds: [], interval: "any",
  audience: "all", onlyStudios: false, studios: [],
  maxUses: "", perStudio: "1", minAmount: "", validFrom: "", validUntil: "", isActive: true,
  bulk: false, count: "50", prefix: "", groupName: "",
};

/** Ready-made starts, so a common coupon takes a few clicks. */
export const TEMPLATES: { key: string; name: string; sub: string; form: Partial<Form> }[] = [
  { key: "launch", name: "Welcome offer", sub: "New studios, 30% off the first payment", form: { discountType: "percent", discountValue: "30", audience: "new", perStudio: "1" } },
  { key: "months", name: "First 3 months", sub: "50% off 3 monthly payments", form: { discountType: "percent", discountValue: "50", interval: "monthly", perStudio: "3", audience: "new" } },
  { key: "yearly", name: "Yearly bonus", sub: "Pay yearly, get 2 months free", form: { discountType: "none", discountValue: "", bonusDays: "60", interval: "yearly" } },
  { key: "winback", name: "Come back", sub: "Plan ended, ৳200 off to return", form: { discountType: "fixed", discountValue: "200", audience: "lapsed" } },
  { key: "one", name: "One studio", sub: "A private code for chosen studios", form: { onlyStudios: true, discountType: "percent", discountValue: "20" } },
  { key: "credits", name: "Credits sale", sub: "20% off Face Search credit packs", form: { forPlans: false, forCredits: true, discountType: "percent", discountValue: "20" } },
  { key: "event", name: "Event codes", sub: "Many one-time codes for an expo", form: { bulk: true, count: "50", discountType: "percent", discountValue: "25", maxUses: "1" } },
];

export const AUDIENCES: { key: Audience; name: string; sub: string }[] = [
  { key: "all", name: "Every studio", sub: "Anyone who has the code" },
  { key: "new", name: "New studios", sub: "Never paid for a plan yet" },
  { key: "trial", name: "On free trial", sub: "Trial still running" },
  { key: "lapsed", name: "Plan ended", sub: "Trial or plan is over, to win them back" },
];

const tk = (n: number) => `৳${Math.round(n).toLocaleString("en-IN")}`;
export { tk };

export const days = (d: number) => (d % 30 === 0 && d >= 30 ? `${d / 30} month${d === 30 ? "" : "s"}` : `${d} day${d === 1 ? "" : "s"}`);

/** What the studio gets, as the API says it ("30% off (up to ৳500) + 1 month free"), from the form. */
export function offerText(f: Pick<Form, "discountType" | "discountValue" | "maxDiscount" | "bonusDays" | "bonusCredits">) {
  const v = Number(f.discountValue) || 0, cap = Number(f.maxDiscount) || 0, d = Number(f.bonusDays) || 0, c = Number(f.bonusCredits) || 0;
  const parts: string[] = [];
  if (f.discountType === "percent" && v > 0) parts.push(`${v}% off${cap ? ` (up to ${tk(cap)})` : ""}`);
  if (f.discountType === "fixed" && v > 0) parts.push(`${tk(v)} off`);
  if (d) parts.push(`${days(d)} free`);
  if (c) parts.push(`${c.toLocaleString("en")} free Face Search credits`);
  return parts.join(" + ");
}

/** The rules as short phrases, for the list and the summary. */
export function ruleChips(c: Pick<Coupon, "forPlans" | "forCredits" | "planIds" | "interval" | "audience" | "companyIds" | "perStudio" | "minAmount">, plans: Named[]) {
  const out: string[] = [];
  const planNames = c.planIds.map((id) => plans.find((p) => p.id === id)?.name ?? "Old plan");
  if (c.forPlans) out.push(`${c.planIds.length ? planNames.join(", ") : "Any plan"}${c.interval === "monthly" ? ", monthly" : c.interval === "yearly" ? ", yearly" : ""}`);
  if (c.forCredits) out.push("Face Search credits");
  const a = AUDIENCES.find((x) => x.key === c.audience);
  if (c.audience !== "all" && a) out.push(a.name);
  if (c.companyIds.length) out.push(c.companyIds.length === 1 ? "1 chosen studio" : `${c.companyIds.length} chosen studios`);
  if (c.perStudio > 1) out.push(`${c.perStudio} payments per studio`);
  if (c.minAmount) out.push(`From ${tk(c.minAmount)}`);
  return out;
}

export type Status = "active" | "paused" | "scheduled" | "ended" | "used";
export function statusOf(c: Pick<Coupon, "isActive" | "validFrom" | "validUntil" | "maxUses" | "useCount">, now = Date.now()): Status {
  if (!c.isActive) return "paused";
  if (c.validUntil && +new Date(c.validUntil) < now) return "ended";
  if (c.maxUses !== null && c.useCount >= c.maxUses) return "used";
  if (c.validFrom && +new Date(c.validFrom) > now) return "scheduled";
  return "active";
}
export const STATUS_LABEL: Record<Status, string> = { active: "Active", paused: "Paused", scheduled: "Starts later", ended: "Ended", used: "Used up" };

/** A link that fills the code in for the studio (Plan & billing, or Buy credits when it only works on credits). */
export function shareLink(c: Pick<Coupon, "code" | "forPlans">) {
  const origin = typeof window !== "undefined" ? window.location.origin : "https://app.stupanel.com";
  return `${origin}${c.forPlans ? "/billing" : "/face-search/credits"}?coupon=${encodeURIComponent(c.code)}`;
}

export const dhakaDay = (d: string | null) => (d ? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date(d)) : "");
export const niceDay = (d: string | null) => (d ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dhaka" }).format(new Date(d)) : "");

const token = () => (typeof window !== "undefined" ? sessionStorage.getItem("admin_token") ?? "" : "");
/** Calls the admin API; throws the API's own message. */
export async function adminApi<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`${API}/admin${path}`, { ...init, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token()}`, ...(init?.headers ?? {}) } });
  if (r.status === 401) { window.location.assign("/admin/login"); throw new Error("Please sign in again."); }
  const b = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((Array.isArray(b.message) ? b.message[0] : b.message) || (r.status === 403 ? "Your role cannot change coupons." : "Something went wrong. Try again."));
  return b as T;
}

/** The form → the API body. */
export function toBody(f: Form) {
  const n = (s: string) => (s.trim() === "" ? null : Number(s));
  return {
    description: f.description.trim(),
    discountType: f.discountType,
    discountValue: f.discountType === "none" ? 0 : Number(f.discountValue) || 0,
    maxDiscount: f.discountType === "percent" ? n(f.maxDiscount) : null,
    bonusDays: f.forPlans ? Number(f.bonusDays) || 0 : 0,
    bonusCredits: Number(f.bonusCredits) || 0,
    forPlans: f.forPlans, forCredits: f.forCredits,
    planIds: f.forPlans && !f.allPlans ? f.planIds : [],
    interval: f.forPlans ? f.interval : "any",
    audience: f.audience,
    companyIds: f.onlyStudios ? f.studios.map((s) => s.id) : [],
    maxUses: n(f.maxUses), perStudio: Math.max(1, Number(f.perStudio) || 1), minAmount: n(f.minAmount),
    validFrom: f.validFrom || null, validUntil: f.validUntil || null,
    isActive: f.isActive,
  };
}

/** A coupon → the form (to edit or copy it). */
export function toForm(c: Coupon, studios: Named[], copy = false): Form {
  return {
    ...emptyForm,
    code: copy ? "" : c.code, description: c.description ?? "",
    discountType: c.discountType, discountValue: c.discountType === "none" ? "" : String(c.discountValue),
    maxDiscount: c.maxDiscount ? String(c.maxDiscount) : "", bonusDays: c.bonusDays ? String(c.bonusDays) : "", bonusCredits: c.bonusCredits ? String(c.bonusCredits) : "",
    forPlans: c.forPlans, forCredits: c.forCredits, allPlans: c.planIds.length === 0, planIds: c.planIds, interval: c.interval,
    audience: c.audience, onlyStudios: c.companyIds.length > 0,
    studios: c.companyIds.map((id) => studios.find((s) => s.id === id) ?? { id, name: "Studio" }),
    maxUses: c.maxUses ? String(c.maxUses) : "", perStudio: String(c.perStudio || 1), minAmount: c.minAmount ? String(c.minAmount) : "",
    validFrom: dhakaDay(c.validFrom), validUntil: dhakaDay(c.validUntil), isActive: copy ? true : c.isActive,
  };
}

/** A short random code: no 0/O or 1/I. */
export function randomCode(len = 8) {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = ""; for (let i = 0; i < len; i++) s += a[Math.floor(Math.random() * a.length)];
  return s;
}
