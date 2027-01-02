import type { PayAccount } from "@/lib/pay-accounts";
/**
 * Client portal data: the shapes the API sends, small helpers, and the "what you need to do"
 * list. Everything is grouped by program so a client with many programs sees each one on its own.
 */
import { currencySymbol } from "@/lib/format";
import { studioDay, studioNow, type StudioClock, studioDate } from "@/lib/studio-clock";
import { isRec } from "@/lib/use-section";
import { daysLeft } from "@/lib/delivery";
import type { ClientGalleryCard } from "@/lib/photos";
import type { ClientMusic } from "@/lib/music";
import type { StudioButton } from "@/components/public/studio-buttons";
import type { PortalDriveFile } from "./portal-files";

export const sym = (cur = "BDT") => currencySymbol(cur);
export const num = (n: number | string | null | undefined) => Number(n || 0).toLocaleString();
export const money = (n: number | string | null | undefined, cur?: string) => `${sym(cur)}${num(n)}`;

export interface R2File {
  id: string; fileName: string; mimeType: string;
  fileSize: number; viewUrl: string | null; downloadUrl: string | null; folderName?: string | null;
}
export interface ManualLink { id: string; title: string; url: string | null }
export interface BookingDelivery {
  fullyPaid: boolean; dueAmount: number;
  r2Files: R2File[]; driveFiles?: PortalDriveFile[];
  links: ManualLink[]; driveFolderUrl: string | null; driveFolderLocked?: boolean; note: string | null;
  /** How many files are in Drive (the list itself is loaded when the files are opened). null = Drive could not be read. */
  drive?: { photos: number; films: number; other: number; bytes: number } | null;
  /** Locked (money due): what is waiting, by top folder. */
  preview?: { name: string; count: number; bytes: number; videos: number; photos: number }[];
  /** The last day the files stay ("2027-01-31"), and whether that day is over. */
  until?: string | null; over?: boolean;
  /** When the client last looked at the files, and how many came since then (all of them until the first look). */
  seenAt?: string | null; added?: number;
}
export type Studio = { name: string; phone?: string; bkashNumber?: string | null; nagadNumber?: string | null;
  /** The studio's payment accounts as they are now (Settings → Payment accounts). */
  payAccounts?: PayAccount[] };
export type PortalDay = { name: string; date: string | null; location: string | null; side?: string | null };
export type PortalBooking = {
  id: string; bookingNumber: string; eventName?: string;
  /** Whose side the studio covers: bride | groom | both. */
  coverageSide?: string | null;
  eventDate?: string; eventEndDate?: string | null; status: string; deliveryStatus?: string;
  grandTotal: number; paidAmount: number; currency: string;
  eventLocation?: string; deliveryLink?: string;
  days?: PortalDay[];
  delivery?: BookingDelivery | null;
  /** The cover photo the studio chose, with the point that must stay in view (% from left / top). */
  cover?: { url: string; x: number; y: number } | null;
  /** Changes the client may ask for on delivered work (null = not on this program). */
  corrections?: PortalCorrections | null;
  /** They could not be read just now (not the same as none). */
  correctionsFailed?: boolean;
};
export type CorrectionItem = {
  type: string; label: string; state: "can_ask" | "open" | "used_up"; used: number; left: number | null;
  open: { id: string; note: string; at: string } | null;
  last: { status: string; note: string; reply: string | null; at: string | null } | null;
};
export type PortalCorrections = { enabled: boolean; limit: number; items: CorrectionItem[] };
export type PortalQuote = {
  id: string; quoteNumber: string; status: string;
  grandTotal: number; currency: string; validUntil?: string;
  publicToken: string; createdAt: string;
};
export type PortalInvoice = {
  id: string; invoiceNumber: string; status: string;
  grandTotal: number; paidAmount: number; balanceDue: number;
  currency: string; issueDate: string; dueDate?: string; publicToken: string; bookingId?: string | null;
  /** "quotation" = an offer, nothing is owed on it. */ docType?: string;
};
/** Money the studio gave back to the client. */
export type PortalRefund = { id: string; amount: number | string; refundDate: string; bookingId: string; currency?: string };
/** What is paid and what is left, in one currency: the same numbers on Home and on Money. */
export type PortalMoney = { currency: string; paid: number; due: number; total: number };

export type PortalPayment = {
  id: string; amount: number; currency: string;
  paymentMethod?: string; paymentDate: string;
  referenceNumber?: string; notes?: string; bookingId?: string | null;
};
export interface PortalContract {
  id: string; contractNumber: string; title: string; status: string; publicToken: string;
  sentAt?: string | null; signedAt?: string | null; signerName?: string | null; bookingId?: string | null;
  booking?: { eventName?: string | null; eventDate?: string | null } | null;
}
export interface PortalData {
  client: { firstName: string; lastName?: string; email?: string; phone?: string; avatarUrl?: string };
  company: {
    name: string; email?: string; phone?: string; address?: string;
    city?: string; country?: string | null; logoUrl?: string; primaryColor?: string; currency: string;
    portalWelcomeMessage?: string; bkashNumber?: string | null; nagadNumber?: string | null; payAccounts?: PayAccount[];
    portalShowQuotes?: boolean; portalShowInvoices?: boolean;
    portalShowPayments?: boolean; portalShowMessages?: boolean;
    website?: string | null; facebookUrl?: string | null; instagramUrl?: string | null; youtubeUrl?: string | null; tiktokUrl?: string | null;
    otherLinks?: { label?: string; url?: string }[] | null;
    /** The studio's buttons beside its name (Settings → Client portal). */
    buttons?: StudioButton[];
  };
  bookings: PortalBooking[];
  quotes: PortalQuote[];
  invoices: PortalInvoice[];
  payments: PortalPayment[];
  refunds?: PortalRefund[];
  /** Everything paid (less what was given back) and everything left to pay, the studio's currency first. */
  money?: PortalMoney[];
  clock?: StudioClock;
  /** Messages from the studio not read yet. */
  unread?: number;
  /** Agreements the studio sent (never drafts). */
  contracts?: PortalContract[];
}

/** The answer of the API, only when it is a whole portal. */
export const readPortal = (v: unknown): PortalData | null =>
  isRec(v) && isRec(v.client) && isRec(v.company) && ["bookings", "quotes", "invoices", "payments"].every(k => Array.isArray(v[k])) ? v as unknown as PortalData : null;
/** "৳2,340 and $172" */
export const moneyList = (l: PortalMoney[], k: "paid" | "due" | "total") => l.filter(m => m[k]).map(m => money(m[k], m.currency)).join(" and ");

export const studioOf = (d: PortalData): Studio => ({
  name: d.company.name, phone: d.company.phone, bkashNumber: d.company.bkashNumber, nagadNumber: d.company.nagadNumber, payAccounts: d.company.payAccounts ?? [],
});
/** A price counts once the studio has confirmed the program. */
export const hasPrice = (b: PortalBooking) => Number(b.grandTotal) > 0 && !["cancelled", "not_started"].includes(deliveryStatus(b));
export const programName = (b: PortalBooking) => b.eventName || b.bookingNumber;
export const dueOf = (b: PortalBooking) => Math.max(0, Number(b.grandTotal) - Number(b.paidAmount));

// ─── Where a program is ──────────────────────────────────────────────────────

/** Fallback when the API did not send deliveryStatus. */
export function deliveryStatus(b: PortalBooking): string {
  if (b.deliveryStatus) return b.deliveryStatus;
  const s = b.status;
  if (["cancelled", "refunded"].includes(s)) return "cancelled";
  if (["completed", "delivered"].includes(s)) return "delivered";
  if (s === "ready_for_delivery" || b.delivery) return "ready";
  if (s === "editing") return "editing";
  if (s === "in_progress") return "shooting";
  if (["confirmed", "advance_received"].includes(s)) return "booked";
  return "not_started";
}

/** Files in the program's Drive folder. */
export const inDrive = (b: PortalBooking) => { const c = b.delivery?.drive; return c ? c.photos + c.films + c.other : 0; };
/** The studio finished this program: nothing about the making of it (songs…) is asked any more. */
export const workDone = (b: PortalBooking) => ["ready_for_delivery", "delivered", "completed"].includes(b.status);
/** The client can open files right now. */
export const filesOpen = (b: PortalBooking) => {
  const d = b.delivery;
  if (deliveryStatus(b) === "cancelled" || !d || !d.fullyPaid || d.over) return false;
  return inDrive(b) > 0 || d.r2Files.length > 0 || d.links.some(l => !!l.url) || (d.drive === null && workDone(b));
};

/** Files the client has not looked at yet: the first delivery, or something added after the last look. */
export const filesNew = (b: PortalBooking) => filesOpen(b) && (!b.delivery!.seenAt || (b.delivery!.added ?? 0) > 0);
/** Finished and waiting behind a payment. */
export const filesLocked = (b: PortalBooking) => deliveryStatus(b) !== "cancelled" && !!b.delivery && !b.delivery.fullyPaid && !b.delivery.over;
/** The studio still has to do something for it: it is coming, or being made. */
export const isActive = (b: PortalBooking) => deliveryStatus(b) !== "cancelled" && !workDone(b);

const today = () => studioDay();
const lastDay = (b: PortalBooking) => (b.eventEndDate ?? b.eventDate ?? "").slice(0, 10);
const firstDay = (b: PortalBooking) => (b.eventDate ?? "").slice(0, 10);

/** Booked → Event → Editing → Ready. Returns the step the program is on (0–3), or -1 if cancelled. */
export const STEPS = ["Booked", "Event day", "Editing", "Files ready"] as const;
export function stepOf(b: PortalBooking): number {
  const ds = deliveryStatus(b);
  // Not confirmed by the studio yet: there are no steps to show.
  if (ds === "cancelled" || ds === "not_started") return -1;
  if (workDone(b)) return 3;
  // Some files are there, but the studio is still making the rest.
  if (ds === "ready" || ds === "editing") return 2;
  const end = lastDay(b);
  if (end && end < today()) return 2;
  if (ds === "shooting" || (firstDay(b) && firstDay(b) <= today())) return 1;
  return 0;
}
/** Still to come (or today) vs. done. Programs without a date count as upcoming. */
export function isUpcoming(b: PortalBooking) {
  const end = lastDay(b);
  if (deliveryStatus(b) === "cancelled" || workDone(b)) return false;
  return !end || end >= today();
}
/** "In 45 days", "Tomorrow", "Today"; nothing for a program without a date or one that is over. */
export function whenText(b: PortalBooking): string {
  const first = firstDay(b), last = lastDay(b), now = today();
  if (!first || last < now) return "";
  const n = Math.round((Date.parse(`${first}T00:00:00Z`) - Date.parse(`${now}T00:00:00Z`)) / 86400000);
  return n <= 0 ? (last > first ? "Going on now" : "Today") : n === 1 ? "Tomorrow" : `In ${n} days`;
}
/** The words on a program's chip. Files that came before the work is finished are only the first ones. */
export const chipOf = (b: PortalBooking) => { const s = deliveryStatus(b); return s === "ready" && !workDone(b) && !filesLocked(b) ? "partly" : s; };

export const STATUS_CHIP: Record<string, { label: string; color: string }> = {
  not_started: { label: "Not confirmed yet", color: "bg-[#FFF3E0] text-[#9A5B00]" },
  partly: { label: "First files are here", color: "bg-[#7D5CEF] text-white" },
  booked: { label: "Booked", color: "bg-[#EEE8FD] text-[#5B3FD0]" },
  shooting: { label: "Event day", color: "bg-[#EEE8FD] text-[#5B3FD0]" },
  in_progress: { label: "In progress", color: "bg-[#EEE8FD] text-[#5B3FD0]" },
  editing: { label: "Editing", color: "bg-[#FFF3E0] text-[#9A5B00]" },
  ready: { label: "Files ready", color: "bg-[#7D5CEF] text-white" },
  delivered: { label: "Delivered", color: "bg-[#E6F4EC] text-[#1F8A5B]" },
  cancelled: { label: "Cancelled", color: "bg-[#FDECEF] text-[#C2304F]" },
};
export const QUOTE_STATUS: Record<string, { label: string; color: string }> = {
  draft: { label: "Draft", color: "bg-[#F1EFF6] text-[#4A4658]" },
  sent: { label: "Waiting for you", color: "bg-[#FFF3E0] text-[#9A5B00]" },
  viewed: { label: "Waiting for you", color: "bg-[#FFF3E0] text-[#9A5B00]" },
  accepted: { label: "Accepted", color: "bg-[#E7F5EE] text-[#1F8A5B]" },
  rejected: { label: "Declined", color: "bg-[#FDECEF] text-[#C2304F]" },
  expired: { label: "Expired", color: "bg-[#F1EFF6] text-[#8A8599]" },
  converted: { label: "Booked", color: "bg-[#E7F5EE] text-[#1F8A5B]" },
};
export const INV_STATUS: Record<string, { label: string; color: string }> = {
  draft: { label: "Due", color: "bg-[#FDECEF] text-[#C2304F]" },
  sent: { label: "Due", color: "bg-[#FDECEF] text-[#C2304F]" },
  viewed: { label: "Due", color: "bg-[#FDECEF] text-[#C2304F]" },
  paid: { label: "Paid", color: "bg-[#E7F5EE] text-[#1F8A5B]" },
  partially_paid: { label: "Partly paid", color: "bg-[#FFF3E0] text-[#9A5B00]" },
  overdue: { label: "Overdue", color: "bg-[#FDECEF] text-[#C2304F]" },
  void: { label: "Cancelled", color: "bg-[#F1EFF6] text-[#8A8599]" },
};

export const quoteOpen = (q: PortalQuote) =>
  ["sent", "viewed"].includes(q.status) && !(q.validUntil && q.validUntil.slice(0, 10) < today());

// ─── What the client needs to do ─────────────────────────────────────────────

export type TodoKind = "sign" | "photos" | "music" | "pay" | "quote" | "save";
export type Todo = {
  key: string; kind: TodoKind; title: string; sub: string;
  /** Open this program (and this part of it), or go to a link. */
  bookingId?: string; part?: "photos" | "music" | "money" | "files"; galleryId?: string; href?: string;
  /** Client-only music (no program): its own id */
  musicId?: string;
  /** Or a whole view (several quotes → Money). */
  view?: "money";
  soon?: boolean;
};

export function todosOf(d: PortalData, photos: ClientGalleryCard[], music: ClientMusic[]): Todo[] {
  const out: Todo[] = [];
  const name = new Map(d.bookings.map(b => [b.id, programName(b)]));
  const off = new Set(d.bookings.filter(b => deliveryStatus(b) === "cancelled").map(b => b.id));
  const done = new Set(d.bookings.filter(workDone).map(b => b.id));
  for (const c of d.contracts ?? []) {
    // An agreement for a cancelled or finished program is not something to do any more.
    if (c.status === "signed" || (c.bookingId && (off.has(c.bookingId) || done.has(c.bookingId)))) continue;
    out.push({ key: `c${c.id}`, kind: "sign", title: "Sign your agreement", sub: c.booking?.eventName || c.title, href: `/c/${c.publicToken}`, bookingId: c.bookingId ?? undefined });
  }
  for (const g of photos) {
    if (g.status !== "open" || (g.bookingId && off.has(g.bookingId))) continue;
    const until = g.deadline ? Date.parse(g.deadline) : null;
    // The time to choose is over: nothing can be chosen any more, so it is not something to do.
    if (until !== null && until < studioNow()) continue;
    const left = until === null ? null : daysLeft(studioDay(until), today());
    out.push({
      key: `p${g.id}`, kind: "photos", title: g.picked ? "Finish choosing your album photos" : "Choose your album photos",
      sub: [(g.bookingId ? name.get(g.bookingId) : null) ?? g.program, left !== null ? (left <= 0 ? "last day today" : `${left} day${left > 1 ? "s" : ""} left`) : null].filter(Boolean).join(" · "),
      bookingId: g.bookingId ?? undefined, part: "photos", galleryId: g.id, soon: left !== null && left <= 2,
    });
  }
  for (const m of music) {
    // The films are made: choosing songs now would change nothing.
    if (m.status !== "open" || done.has(m.bookingId) || off.has(m.bookingId)) continue;
    out.push({
      key: `m${m.bookingId}`, kind: "music", title: m.counts.total ? "Finish choosing your songs" : "Choose your songs",
      sub: name.get(m.bookingId) ?? m.program, part: "music", ...(m.clientOnly ? { musicId: m.bookingId } : { bookingId: m.bookingId }),
    });
  }
  const quotes = d.quotes.filter(quoteOpen);
  if (quotes.length === 1) {
    const q = quotes[0];
    out.push({ key: `q${q.id}`, kind: "quote", title: "Look at your quote", sub: `${q.quoteNumber} · ${money(q.grandTotal, q.currency)}`, href: `/q/${q.publicToken}` });
  } else if (quotes.length > 1) {
    out.push({ key: "quotes", kind: "quote", title: `Look at your ${quotes.length} quotes`, sub: quotes.map(q => q.quoteNumber).slice(0, 3).join(", ") + (quotes.length > 3 ? "…" : ""), view: "money" });
  }
  const now = today(), byBooking = new Map(d.bookings.map(b => [b.id, b]));
  const locked = new Set(d.bookings.filter(b => dueOf(b) > 0 && filesLocked(b)).map(b => b.id));
  for (const b of d.bookings) {
    // The last days of the files: easy to miss when a newer program is on top.
    const left = b.delivery?.until && filesOpen(b) ? daysLeft(b.delivery.until, now) : null;
    if (left !== null && left <= 7) out.push({ key: `s${b.id}`, kind: "save", title: "Save your files", sub: `${programName(b)} · ${left <= 0 ? "last day today" : left === 1 ? "1 day left" : `${left} days left`}`, bookingId: b.id, part: "files", soon: true });
  }
  // A payment with a date that is close or gone by. Without a date the studio asks for it itself.
  for (const i of d.invoices) {
    const owed = Number(i.balanceDue), day = i.dueDate?.slice(0, 10), b = i.bookingId ? byBooking.get(i.bookingId) : undefined;
    if (!day || owed <= 0 || ["void", "paid"].includes(i.status) || (i.bookingId && (off.has(i.bookingId) || locked.has(i.bookingId) || (b && dueOf(b) <= 0)))) continue;
    const n = daysLeft(day, now);
    if (n > 7) continue;
    out.push({ key: `i${i.id}`, kind: "pay", title: `Pay ${money(owed, i.currency)}`, sub: `${b ? programName(b) : i.invoiceNumber} · ${n < 0 ? `was due ${studioDate(day)}` : n === 0 ? "due today" : `by ${studioDate(day)}`}`,
      ...(b ? { bookingId: b.id, part: "money" as const } : { href: `/inv/${i.publicToken}` }), soon: n <= 0 });
  }
  for (const b of d.bookings) {
    const due = dueOf(b);
    if (due <= 0 || !hasPrice(b)) continue;
    // Files are waiting behind the payment → the most useful reminder.
    if (b.delivery && !b.delivery.fullyPaid && !b.delivery.over) {
      out.push({ key: `f${b.id}`, kind: "pay", title: `Pay ${money(due, b.currency)} to get your files`, sub: programName(b), bookingId: b.id, part: "files", soon: true });
    }
  }
  const order: Record<TodoKind, number> = { save: 0, sign: 1, pay: 2, photos: 3, music: 4, quote: 5 };
  return out.sort((a, b) => Number(!!b.soon) - Number(!!a.soon) || order[a.kind] - order[b.kind]);
}

/** Things to do for one program (shown as a small badge on its card). */
export const todosFor = (todos: Todo[], bookingId: string) => todos.filter(t => t.bookingId === bookingId);
