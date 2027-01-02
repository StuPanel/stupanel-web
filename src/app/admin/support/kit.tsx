"use client";

/** Shared bits of Super Admin → Support: types, words, the API. */
import { API_URL as API } from "@/lib/api";
import { type Picture } from "@/lib/support";
import { isRec, type Read, type Rec } from "@/lib/use-section";
import { sendJson } from "@/lib/saver";

export type Status = "open" | "in_progress" | "waiting" | "resolved" | "closed";
export interface Row {
  id: string; ticketNumber: string; subject: string; status: Status; priority: string; category: string; companyName: string; assignedToId: string | null; assignedToName: string | null;
  late: boolean; waitingOnUs: boolean; dueAt: string | null; waitingSince: string | null; lastMessageAt: string; messages: { content: string; senderType: string }[]; _count: { messages: number };
}
export interface Counts { todo: number; late: number; mine: number; mineLate: number; none: number; waiting: number }
export interface Msg { id: string; senderType: string; senderName: string; kind: string; content: string; isInternal: boolean; /** Its own send, when I wrote it. */ key?: string; createdAt: string; attachments: Picture[] }
export interface Person { id: string; name: string; email: string; takes: boolean }
type Contact = { email: string; phone?: string | null };
export interface Detail extends Omit<Row, "companyName" | "messages" | "_count"> {
  companyId: string; createdAt: string; firstResponseAt: string | null; reopenedCount: number; rating: number | null; ratingNote: string | null; resolvedByName: string | null;
  context: { page?: string; device?: string } | null; more: boolean; messages: Msg[]; canMove: boolean; here: { name: string; typing: boolean }[];
  company: { id: string; name: string; plan?: { name: string } | null; createdAt: string; access: { state: string; daysLeft: number | null } | null } | null;
  owner: (Contact & { firstName: string; lastName?: string | null }) | null; openedBy: (Contact & { name: string; role: string }) | null;
  team: Person[]; others: { id: string; ticketNumber: string; subject: string; status: Status; lastMessageAt: string }[];
}
export interface Saved { id: string; group: string; title: string; body: string; uses: number }

export const STATUS: Record<Status, { label: string; cls: string }> = {
  open: { label: "Needs an answer", cls: "bg-amber-500/15 text-amber-200" },
  in_progress: { label: "We are on it", cls: "bg-sky-500/15 text-sky-200" },
  waiting: { label: "Waiting for studio", cls: "bg-violet-500/15 text-violet-200" },
  resolved: { label: "Solved", cls: "bg-emerald-500/15 text-emerald-200" },
  closed: { label: "Closed", cls: "bg-slate-500/20 text-slate-300" },
};
export const PRIORITIES = ["low", "medium", "high", "urgent"];
export const PRIORITY: Record<string, string> = { low: "text-slate-400", medium: "text-slate-300", high: "text-orange-300", urgent: "text-red-300 font-semibold" };

/** "2 h left", "3 h late" */
export function clock(due: string | null) {
  if (!due) return null;
  const m = Math.round((new Date(due).getTime() - Date.now()) / 60000), a = Math.abs(m);
  const t = a < 60 ? `${a} min` : a < 2880 ? `${Math.round(a / 60)} h` : `${Math.round(a / 1440)} days`;
  return m < 0 ? { late: true, soon: false, text: `${t} late` } : { late: false, soon: m <= 60, text: `${t} left` };
}

export const DESK = `${API}/admin/support`;
/** A change on the desk: status 0 = no answer came. */
export const sendDesk = (method: string, path: string, body: unknown = {}) => sendJson(method, `/admin/support${path}`, body);
const isRow = (v: unknown) => isRec(v) && typeof v.id === "string" && typeof v.subject === "string" && typeof v.status === "string" && Array.isArray(v.messages);
export const readRows: Read<{ items: Row[]; total: number; pages: number; counts: Counts }> = v => (isRec(v) && Array.isArray(v.items) && v.items.every(isRow) && typeof v.total === "number" && typeof v.pages === "number" && isRec(v.counts) ? { items: v.items as Row[], total: v.total, pages: Math.max(1, v.pages), counts: v.counts as unknown as Counts } : null);
export const readDetail: Read<Detail> = v => (isRow(v) && typeof (v as Rec).more === "boolean" && Array.isArray((v as Rec).team) && ((v as Rec).messages as unknown[]).every(m => isRec(m) && typeof m.id === "string" && typeof m.createdAt === "string" && typeof m.content === "string") ? v as unknown as Detail : null);
export const readPeople: Read<Person[]> = v => (Array.isArray(v) && v.every(p => isRec(p) && typeof p.id === "string" && typeof p.name === "string") ? v as Person[] : null);
export const readSaved: Read<Saved[]> = v => (Array.isArray(v) && v.every(p => isRec(p) && typeof p.id === "string" && typeof p.body === "string") ? v as Saved[] : null);
/** The saved replies, and whether they came. */
export type SavedList = { data: Saved[] | null; failed: boolean; busy: boolean; retry: () => void; load: () => Promise<Saved[] | null> };
export const visible = () => document.visibilityState === "visible";
export const sel = "h-10 rounded-lg bg-slate-900 border border-slate-700 text-[13px] text-slate-200 px-2.5";
