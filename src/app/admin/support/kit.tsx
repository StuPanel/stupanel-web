"use client";

/** Shared bits of Super Admin → Support: types, words, the API. */
import { API_URL as API } from "@/lib/api";
import { readAnswer, type Picture } from "@/lib/support";

export type Status = "open" | "in_progress" | "waiting" | "resolved" | "closed";
export interface Row {
  id: string; ticketNumber: string; subject: string; status: Status; priority: string; category: string; companyName: string; assignedToId: string | null; assignedToName: string | null;
  late: boolean; waitingOnUs: boolean; dueAt: string | null; waitingSince: string | null; lastMessageAt: string; messages: { content: string; senderType: string }[]; _count: { messages: number };
}
export interface Counts { todo: number; late: number; mine: number; mineLate: number; none: number; waiting: number }
export interface Msg { id: string; senderType: string; senderName: string; kind: string; content: string; isInternal: boolean; createdAt: string; attachments: Picture[] }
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

export async function deskApi<T>(path: string, init: { method?: string; body?: unknown; form?: FormData } = {}): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`${API}/admin/support${path}`, {
      method: init.method ?? (init.body || init.form ? "POST" : "GET"),
      headers: { Authorization: `Bearer ${sessionStorage.getItem("admin_token") ?? ""}`, ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}) },
      body: init.form ?? (init.body !== undefined ? JSON.stringify(init.body) : undefined),
    });
  } catch { throw new Error("No connection. Check the internet and try again."); }
  return readAnswer<T>(r);
}
export const visible = () => document.visibilityState === "visible";
export const sel = "h-10 rounded-lg bg-slate-900 border border-slate-700 text-[13px] text-slate-200 px-2.5";
