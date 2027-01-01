import { localDateStr } from "@/lib/format";

export type LeadStage = "new" | "contacted" | "quote_sent" | "negotiation" | "accepted" | "booked" | "lost";

export interface LeadActivity { at: string; by?: string; byName?: string; kind: string; text: string }

export interface Lead {
  id: string;
  updatedAt?: string;
  name: string;
  phone: string | null;
  email: string | null;
  eventType: string | null;
  eventDates: string[];
  venue: string | null;
  budget: string | number | null;
  source: string | null;
  referredBy: string | null;
  stage: LeadStage;
  position: number;
  lostReason: string | null;
  followUpAt: string | null;
  lastContactAt: string | null;
  notes: string | null;
  activity: LeadActivity[];
  /** What they chose on the studio website (a website package page) */
  request?: LeadRequest | null;
  /** When the studio first saw it (null = new) */
  seenAt?: string | null;
  /** When someone at the studio first opened it (null = still on Home as a new lead). */
  openedAt?: string | null;
  /** The client it belongs to (an existing client who asked again, or saved as a client) */
  client?: { id: string; name: string } | null;
  clientId: string | null;
  bookingId: string | null;
  quoteId: string | null;
  createdAt: string;
  quote?: { id: string; quoteNumber: string; status: string; grandTotal: string } | null;
  booking?: { id: string; bookingNumber: string; eventName: string | null; grandTotal: string; paidAmount?: string; status?: string } | null;
  /** The client pressed "I've paid" and the studio has not checked it yet. */
  claim?: { id: string; amount: number; currency: string; trxId: string } | null;
}

/** A booking from a website package page: priced from the published site by the server. */
export interface LeadRequest {
  offer: { id: string; name: string; price: number | null; was: number | null; from?: boolean; link?: string };
  extras: { name: string; price: number }[];
  total: number | null; currency?: string;
  events: { kind: string | null; date: string | null; shift: string | null }[];
  at?: string;
}

export interface LeadStats {
  open: number; openValue: number; newThisWeek: number; won: number; lost: number;
  winRate: number | null; followUpsDue: number; overdue: number;
  perStage: Record<string, { count: number; value: number }>;
  sources: { source: string; total: number; won: number }[];
  lostReasons: { reason: string; count: number }[];
}

export const STAGES: { key: LeadStage; label: string; color: string; soft: string }[] = [
  { key: "new", label: "New", color: "var(--tx-7D5CEF, #7D5CEF)", soft: "var(--tx-EEE8FD, #EEE8FD)" },
  { key: "contacted", label: "Contacted", color: "#1F5C99", soft: "#E3EEF9" },
  { key: "quote_sent", label: "Quote sent", color: "var(--tx-9E3A8C, #9E3A8C)", soft: "var(--tx-F7E6F3, #F7E6F3)" },
  { key: "negotiation", label: "Negotiation", color: "#B4690E", soft: "#FCF0DE" },
  // The client accepted the quote; Booked once the program is made (Faisal 12-DEC-2026).
  { key: "accepted", label: "Accepted", color: "#0E7C86", soft: "#DFF3F4" },
  { key: "booked", label: "Booked", color: "#1F8A5B", soft: "#E2F4EA" },
  { key: "lost", label: "Lost", color: "var(--tx-6B6680, #6B6680)", soft: "var(--tx-EEEBF4, #EEEBF4)" },
];
/** Where a card was dropped: under which seen card, over which one, and the place by number when neither is there. */
export type Place = { index: number; afterId?: string; beforeId?: string };
/** The same place among all cards of the column, also the ones a filter hides. The server uses this same rule. */
export function placeIn(ids: string[], p: Place): number {
  const above = p.afterId ? ids.indexOf(p.afterId) : -1, below = p.beforeId ? ids.indexOf(p.beforeId) : -1;
  return above >= 0 ? above + 1 : below >= 0 ? below : Math.max(0, Math.min(p.index, ids.length));
}
export const stageOf = (k: string) => STAGES.find(s => s.key === k) ?? STAGES[0];

export const LOST_REASONS = [
  { value: "price", label: "Price too high" },
  { value: "date_taken", label: "Date not free" },
  { value: "other_studio", label: "Chose another studio" },
  { value: "no_reply", label: "Stopped replying" },
  { value: "postponed", label: "Event cancelled / postponed" },
  { value: "other", label: "Other" },
];
export const lostLabel = (v?: string | null) => LOST_REASONS.find(r => r.value === v)?.label ?? (v ? v.replace(/_/g, " ") : "Other");

export const money = (v: unknown) => {
  const n = Number(v);
  return v == null || v === "" || isNaN(n) ? 0 : n;
};

const DAY = 86400000;
const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Follow-up badge: overdue / today / tomorrow / a date. */
export function followUpInfo(at: string | null, now = new Date()) {
  if (!at) return null;
  const d = new Date(at);
  if (isNaN(d.getTime())) return null;
  const diff = Math.round((startOf(d).getTime() - startOf(now).getTime()) / DAY);
  // short: for the narrow desktop board columns (the full text shows on hover).
  if (diff < 0) return { tone: "late" as const, text: diff === -1 ? "Overdue 1 day" : `Overdue ${-diff} days`, short: `${-diff}d overdue` };
  if (diff === 0) return { tone: "today" as const, text: "Follow up today", short: "Today" };
  if (diff === 1) return { tone: "soon" as const, text: "Tomorrow" };
  return { tone: "later" as const, text: new Intl.DateTimeFormat("en-GB", { weekday: diff < 7 ? "short" : undefined, day: "numeric", month: "short" }).format(d) };
}

/** How long ago a lead came, exact while it is fresh: "40 sec ago", "12 min ago", "3 h ago", "2 days ago". */
export function cameAgo(at: string, now = Date.now()) {
  const s = Math.max(0, Math.floor((now - new Date(at).getTime()) / 1000));
  if (s < 60) return `${s} sec ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h ${m % 60 ? `${m % 60} min ` : ""}ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d} day${d > 1 ? "s" : ""} ago`;
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(new Date(at));
}

export function ago(at: string | null, now = new Date()) {
  if (!at) return null;
  const ms = now.getTime() - new Date(at).getTime();
  const m = Math.floor(ms / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d ago`;
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(new Date(at));
}

/** "12 Dec" for "2026-12-12". */
export function shortDay(day: string) {
  const d = new Date(`${day}T12:00:00`);
  return isNaN(d.getTime()) ? day : new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(d);
}
export function longDay(day: string) {
  const d = new Date(`${day}T12:00:00`);
  return isNaN(d.getTime()) ? day : new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(d);
}

/** Quick follow-up choices → ISO at 10:00 local. */
export function followUpChoices(now = new Date()) {
  const at = (days: number) => {
    const d = startOf(now); d.setDate(d.getDate() + days); d.setHours(10, 0, 0, 0);
    return d.toISOString();
  };
  return [
    { label: "Today", value: at(0) },
    { label: "Tomorrow", value: at(1) },
    { label: "In 3 days", value: at(3) },
    { label: "Next week", value: at(7) },
  ];
}

export const todayStr = () => localDateStr();

/** The same kind of contact was logged in the last 10 minutes: a second tap on Call adds nothing. */
export function recentlyLogged(lead: Pick<Lead, "activity">, kind: string, now = Date.now()) {
  return (lead.activity ?? []).some(a => a.kind === kind && now - new Date(a.at).getTime() < 10 * 60_000);
}
