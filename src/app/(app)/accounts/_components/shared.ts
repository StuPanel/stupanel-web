/** Accounts page: the kinds of account and money, their names and icons. */
import type React from "react";
import {
  ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Banknote, Camera, HandCoins, Landmark, PiggyBank, Receipt, Share2, Smartphone,
  Undo2, UserRound, Users, Wallet,
} from "lucide-react";
import { formatCurrency } from "@/lib/format";

export const TYPES = [
  { key: "cash", label: "Cash", tile: "green", icon: Banknote },
  { key: "bkash", label: "bKash", tile: "orchid", icon: Smartphone },
  { key: "nagad", label: "Nagad", tile: "red", icon: Smartphone },
  { key: "rocket", label: "Rocket", tile: "deep", icon: Smartphone },
  { key: "upay", label: "Upay", tile: "blue", icon: Smartphone },
  { key: "bank", label: "Bank", tile: "blue", icon: Landmark },
  { key: "other", label: "Other", tile: "ink", icon: Wallet },
] as const;
export const TYPE = Object.fromEntries(TYPES.map(t => [t.key, t])) as Record<string, (typeof TYPES)[number]>;

export const SOURCE: Record<string, string> = {
  client_payment: "Client payment", other_income: "Other income", expense: "Expense", team_payment: "Team pay", referral_payment: "Referral pay",
  salary: "Salary", refund: "Given back to client", transfer_in: "Transfer in", transfer_out: "Transfer out",
  owner_draw: "Owner took", owner_put: "Owner put in",
};
const SOURCE_ICON: Record<string, React.ElementType> = {
  client_payment: HandCoins, expense: Receipt, team_payment: Users, referral_payment: Share2, salary: Banknote, refund: Undo2,
  transfer_in: ArrowLeftRight, transfer_out: ArrowLeftRight, owner_draw: UserRound, owner_put: PiggyBank,
};
export const iconOf = (source: string | null | undefined, category: string | null | undefined, direction: "in" | "out"): React.ElementType =>
  category === GEAR ? Camera : SOURCE_ICON[source ?? ""] ?? (direction === "in" ? ArrowDownLeft : ArrowUpRight);
/** Gear bought (camera, lens, computer…): shown apart in Reports, not taken off the month's profit (Faisal 22-DEC-2026). */
export const GEAR = "gear_purchase";
export const EXPENSE_CATS = ["rent", "utilities", "internet", "marketing", "transport", "food", "equipment", "printing", "album", "bank_charge", GEAR, "misc"];
export const INCOME_CATS = ["equipment_rent", "print_sale", "album_sale", "other"];
export const CAT_LABEL: Record<string, string> = {
  rent: "Rent", utilities: "Electricity & bills", internet: "Internet", marketing: "Marketing", transport: "Transport", food: "Food",
  equipment: "Gear rent & repair", printing: "Printing", album: "Album", bank_charge: "Bank & bKash charges", misc: "Other",
  [GEAR]: "Gear bought", equipment_rent: "Gear rent", print_sale: "Print sale", album_sale: "Album sale", other: "Other",
};
export const GEAR_KINDS = [["camera", "Camera"], ["light", "Light"], ["gimbal", "Gimbal"], ["drone", "Drone"], ["audio", "Audio"], ["other", "Other"]] as const;
export const label = (s?: string | null) => (s ? CAT_LABEL[s] ?? s.replace(/_/g, " ").replace(/^\w/, c => c.toUpperCase()) : "");
/** "− ৳5,500" (thin space), not "৳-5,500"; "৳10.50", not "৳10.5". */
export const signed = (direction: "in" | "out", n: number) => `${direction === "in" ? "+" : "−"}\u2009${money(n)}`;
export const money = (n: number) => (n < 0 ? "−\u2009" : "") + formatCurrency(Math.abs(Math.round(n * 100) / 100)).replace(/(\.\d)$/, "$10");

export type EntryKind = "income" | "expense" | "owner_draw" | "owner_put";
export const kindOf = (l: Line): EntryKind => l.sourceType === "owner_draw" ? "owner_draw" : l.sourceType === "owner_put" ? "owner_put" : l.direction === "in" ? "income" : "expense";
export const isTransfer = (l: Line) => l.sourceType === "transfer_in" || l.sourceType === "transfer_out";

export interface Account {
  id: string; name: string; type: string; accountNumber?: string | null; bankName?: string | null; branch?: string | null;
  openingBalance: number; balance: number; isDefault: boolean; isActive: boolean;
}
export interface Line {
  id: string; direction: "in" | "out"; amount: number; date: string; /** the day in Bangladesh */ day: string; description: string; category?: string | null;
  sourceType?: string | null; bookingId?: string | null; programDeleted?: boolean; transferId?: string | null; account: { id: string; name: string; type: string };
  program?: { id: string; number: string; name?: string | null } | null; transfer?: { from: string | null; to: string | null } | null;
  createdBy?: string | null; createdAt?: string; edited: boolean; balanceAfter: number | null; editable: boolean;
}
/** The words under a line: "Rent", "Client payment", "bKash → Cash". */
export const kindLabel = (l: Line) =>
  isTransfer(l) && l.transfer?.from && l.transfer.to ? `${l.transfer.from} → ${l.transfer.to}`
    : (l.sourceType === "expense" || l.sourceType === "other_income") && l.category ? label(l.category)
    : SOURCE[l.sourceType ?? ""] ?? "Entry";

/** "Today", "Yesterday", "Mon, 15 Dec" (with the year when it isn't this one). */
export function dayName(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  const dt = new Date(y, m - 1, d), now = new Date();
  const diff = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - dt.getTime()) / 86400e3);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return `${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][dt.getDay()]}, ${d} ${MONTHS[m - 1].slice(0, 3)}${y !== now.getFullYear() ? ` ${y}` : ""}`;
}
export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
