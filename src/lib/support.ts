import { apiFetch, API_URL as API } from "@/lib/api";

/** Support tickets: the words and small helpers both sides use (the studio's page and Super Admin → Support). */
export const CATEGORIES = [
  { value: "general", label: "General question" },
  { value: "technical", label: "Not working" },
  { value: "billing", label: "Billing / payment" },
  { value: "website", label: "Website / domain" },
  { value: "bug", label: "Bug report" },
  { value: "feature", label: "Feature request" },
] as const;
export const categoryLabel = (v: string) => CATEGORIES.find(c => c.value === v)?.label ?? v;

export interface Picture { path: string; w: number; h: number; url?: string | null }

/** One key per message being written: the same send twice (double tap, bad line) stays one message. */
export const sendKey = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`);

export function ago(d: string) {
  const s = (Date.now() - new Date(d).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  const y = new Date(d).getFullYear() !== new Date().getFullYear();
  return new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(y ? { year: "numeric" } : {}), timeZone: "Asia/Dhaka" });
}
export const when = (d: string) => new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Dhaka" });
/** 95 → "1 h 35 min" */
export function span(min: number | null | undefined) {
  if (min === null || min === undefined) return "—";
  const m = Math.max(0, Math.round(min));
  if (m < 1) return "under 1 min";
  if (m < 60) return `${m} min`;
  if (m < 1440) return `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`;
  const h = Math.round((m % 1440) / 60);
  return `${Math.floor(m / 1440)} d${h ? ` ${h} h` : ""}`;
}

/** The server's own words when it says no; a plain sentence when it can't be reached. */
export async function readAnswer<T>(r: Response): Promise<T> {
  const b = await r.json().catch(() => ({}));
  if (r.ok) return b as T;
  const m = (b as { message?: string | string[] }).message;
  const text = r.status === 429 && (!m || String(m).includes("Throttler")) ? "Too fast. Wait a moment and try again." : Array.isArray(m) ? m[0] : m;
  throw Object.assign(new Error(text || "Something went wrong. Try again."), { status: r.status, newer: !!(b as { newer?: boolean }).newer });
}
export async function supportApi<T>(path: string, init: { method?: string; body?: unknown; form?: FormData } = {}): Promise<T> {
  let r: Response;
  try {
    r = await apiFetch(`${API}/support${path}`, {
      method: init.method ?? (init.body || init.form ? "POST" : "GET"),
      ...(init.form ? { body: init.form } : init.body !== undefined ? { body: JSON.stringify(init.body), headers: { "Content-Type": "application/json" } } : {}),
    });
  } catch { throw new Error("No connection. Check the internet and try again."); }
  return readAnswer<T>(r);
}

/** Fired after an answer was read, so the menu's count goes away at once. */
export const SUPPORT_READ_EVENT = "sp-support-read";
export async function loadSupportUnread(): Promise<number | null> {
  try { return (await supportApi<{ count: number }>("/unread")).count; } catch { return null; }
}
