/**
 * Settings → Notifications → "Ask before emailing a client".
 *
 * On (the default since 4-DEC-2026, Faisal: a wrong tap must not email a client): before a change that would
 * email the client, the studio picks "Change only" or "Change and email".
 * Off: every client email goes without a question. The answer becomes a query string for the request:
 *
 *   const q = await askEmail("sendDeliveryReady", { to: client.email, what: "Mark Ready" });
 *   if (q === null) return;               // cancelled
 *   apiFetch(`${API}/bookings/${id}/status${q}`, …)   // q = "" (email) or "?notify=0" (no email)
 */
import { apiFetch, API_URL as API } from "@/lib/api";
import { askConfirm, askMail } from "@/components/feedback";
import { loadEmailProblems, problemOf } from "@/lib/email-problems";
import type { WhoRow } from "@/components/who-gets-email";

export type ClientEmail = "sendBookingConfirmation" | "sendQuoteEmail" | "sendInvoiceEmail" | "sendPaymentReceipt" | "sendDeliveryReady";

const DEFAULTS: Record<ClientEmail | "askFirst", boolean> = {
  sendBookingConfirmation: true, sendQuoteEmail: true, sendInvoiceEmail: true, sendPaymentReceipt: true, sendDeliveryReady: true, askFirst: true,
};
/** What the client gets, in the studio's words. */
export const EMAIL_NAME: Record<ClientEmail, string> = {
  sendBookingConfirmation: "program confirmation",
  sendQuoteEmail: "quotation",
  sendInvoiceEmail: "invoice",
  sendPaymentReceipt: "payment receipt",
  sendDeliveryReady: "“your photos & videos are ready”",
};

let cache: { at: number; prefs: Record<string, unknown>; team: Record<string, unknown> } | null = null;

/** Call after the Notifications switches change. */
export function forgetEmailPrefs() { cache = null; }

async function prefs(): Promise<Record<string, unknown>> {
  if (cache && Date.now() - cache.at < 60_000) return cache.prefs;
  try {
    const r = await apiFetch(`${API}/companies/me`);
    const c = r.ok ? await r.json() : null;
    cache = { at: Date.now(), prefs: (c?.notificationPrefs?.client ?? {}) as Record<string, unknown>, team: (c?.notificationPrefs?.team ?? {}) as Record<string, unknown> };
  } catch { cache = { at: Date.now(), prefs: {}, team: {} }; }
  return cache.prefs;
}

/** Settings → Notifications → "Ask before emailing the team" (on unless switched off; Faisal 12-DEC-2026). */
export async function teamMailAsks(): Promise<boolean> {
  await prefs();
  const v = cache?.team?.askFirst;
  return typeof v === "boolean" ? v : true;
}

/**
 * A click that would email team members: say who gets what, then "do it and email" or "do it only".
 * "email" | "quiet" | null (cancelled). Without anyone to tell, or with the switch off: "email" (no question).
 */
export async function askTeamMail(mail: string, o: { names: string[]; both: string; only: string }): Promise<"email" | "quiet" | null> {
  const names = o.names.filter(Boolean);
  if (!names.length || !(await teamMailAsks())) return "email";
  const who = names.length <= 3 ? names.join(", ") : `${names.slice(0, 3).join(", ")} and ${names.length - 3} more`;
  const pick = await askMail({ title: "Email the team too?", message: `${who} will get ${mail}.`, both: o.both, only: o.only });
  return pick;
}

/** A button whose only job is to email a team member (Resend invite…): one "are you sure?". */
export async function confirmTeamMail(o: { name: string; mail: string; confirmLabel?: string }): Promise<boolean> {
  if (!(await teamMailAsks())) return true;
  return askConfirm({ title: "Email this team member?", message: `${o.name} will get ${o.mail}.`, confirmLabel: o.confirmLabel ?? "Send email" });
}

/** " The last email to this address did not arrive…" before the studio sends one more there. */
async function warn(to?: string | null) {
  const p = to ? problemOf(await loadEmailProblems(), to) : null;
  return p ? ` The last email to this address did not arrive: ${p.reasonText.charAt(0).toLowerCase()}${p.reasonText.slice(1)}.` : "";
}

const on = (p: Record<string, unknown>, k: ClientEmail | "askFirst") => (typeof p[k] === "boolean" ? (p[k] as boolean) : DEFAULTS[k]);

/**
 * "" = go ahead (email as usual), "?notify=0" = change only, null = cancelled.
 * Asks only when the switch is on, that email is on, and the client has an email address
 * (`to: null` / "" = no address → nothing to ask).
 */
export async function askEmail(key: ClientEmail | ClientEmail[], o: { to?: string | null; name?: string | null; what?: string; only?: string; both?: string } = {}): Promise<"" | "?notify=0" | null> {
  if (o.to === null || o.to === "") return "";
  const p = await prefs();
  const keys = (Array.isArray(key) ? key : [key]).filter((k) => on(p, k));
  if (!on(p, "askFirst") || !keys.length) return "";
  const names = keys.map((k) => EMAIL_NAME[k]);
  const pick = await askMail({
    title: "Email the client too?",
    message: `${o.name ? `${o.name}${o.to ? ` (${o.to})` : ""}` : o.to || "The client"} will get the ${names.join(" and the ")} email${names.length > 1 ? "s" : ""}.${await warn(o.to)}`,
    both: o.both ?? (o.what ? `${o.what} and email` : "Change and email"),
    only: o.only ?? (o.what ? `${o.what} only` : "Change only"),
  });
  return pick === "email" ? "" : pick === "quiet" ? "?notify=0" : null;
}

/**
 * The same question for a client email that has no switch of its own (photo selection sent or opened again,
 * the answer to a change the client asked for). `mail` = what the client gets, in the studio's words.
 * "" = go ahead, "?notify=0" = do it without the email, null = cancelled.
 */
export async function askClientMail(mail: string, o: { to?: string | null; name?: string | null; both: string; only: string }): Promise<"" | "?notify=0" | null> {
  if (o.to === null || o.to === "") return "";
  if (!on(await prefs(), "askFirst")) return "";
  const pick = await askMail({
    title: "Email the client too?",
    message: `${o.name ? `${o.name}${o.to ? ` (${o.to})` : ""}` : o.to || "The client"} will get ${mail}.${await warn(o.to)}`,
    both: o.both, only: o.only,
  });
  return pick === "email" ? "" : pick === "quiet" ? "?notify=0" : null;
}
/**
 * The program's date changed: the client's line in the "Who gets an email?" window (Faisal 24-DEC-2026). Shown every
 * time, whatever "Ask before emailing a client" says: this email never goes by itself.
 */
export async function newDateRow(o: { to?: string | null; name?: string | null; now: string }): Promise<WhoRow | null> {
  if (!o.to) return null;
  return { id: "client", name: o.name || o.to, tag: "Client", tone: "violet", line: `The program is now on ${o.now}`, email: o.to, note: (await warn(o.to)).trim() || undefined };
}

/** The program is cancelled: the client's line starts without a tick, so nobody hears it by mistake (Faisal 25-DEC-2026). */
export async function cancelledRow(o: { to?: string | null; name?: string | null }): Promise<WhoRow | null> {
  if (!o.to) return null;
  return { id: "client", name: o.name || o.to, tag: "Client", tone: "violet", line: "Your booking is cancelled", email: o.to, off: true, note: (await warn(o.to)).trim() || "Tick to email the client too" };
}

/** Will askClientMail show its question? (So another "are you sure?" can be skipped.) */
export async function clientMailAsks(to?: string | null) {
  if (to === null || to === "") return false;
  return on(await prefs(), "askFirst");
}

/** The client's line in the "Who gets an email?" window; null = nothing to ask (no address, that email is off, or never asked). */
export async function clientRow(key: ClientEmail | ClientEmail[], o: { to?: string | null; name?: string | null }): Promise<WhoRow | null> {
  if (!o.to) return null;
  const p = await prefs();
  const keys = (Array.isArray(key) ? key : [key]).filter((k) => on(p, k));
  if (!on(p, "askFirst") || !keys.length) return null;
  const line = keys.map((k) => EMAIL_NAME[k]).join(" and ");
  return { id: "client", name: o.name || o.to, tag: "Client", tone: "violet", line: line.charAt(0).toUpperCase() + line.slice(1), email: o.to, note: (await warn(o.to)).trim() || undefined };
}

/** Will askEmail show its question for this email? (So another "are you sure?" can be skipped.) */
export async function emailAsks(key: ClientEmail, to?: string | null) {
  if (to === null || to === "") return false;
  const p = await prefs();
  return on(p, "askFirst") && on(p, key);
}

const DELIVERY = ["ready_for_delivery", "delivered"];
/** The client email a status change sends, if any (the server sends the same ones). */
export function statusEmail(from: string | undefined, to: string): ClientEmail | null {
  if (to === "confirmed" && from !== "confirmed") return "sendBookingConfirmation";
  if (DELIVERY.includes(to) && !DELIVERY.includes(from ?? "")) return "sendDeliveryReady";
  return null;
}

/** For a program's status change: "" / "?notify=0" / null (cancelled). */
export async function askStatusEmail(from: string | undefined, to: string, client?: { firstName?: string | null; lastName?: string | null; email?: string | null } | null, what?: string) {
  const key = statusEmail(from, to);
  if (!key) return "" as const;
  const name = [client?.firstName, client?.lastName].filter(Boolean).join(" ") || null;
  // email undefined = not loaded here (ask anyway); null = the client has none (nothing to ask).
  return askEmail(key, { to: client?.email, name, what });
}

/**
 * A button whose only job is to email the client ("Email the link", "Send reminder"): one "are you sure?" first,
 * so a stray click does not reach the client (Faisal 12-DEC-2026). Follows "Ask before emailing a client".
 */
export async function confirmClientMail(o: { to?: string | null; name?: string | null; mail: string; confirmLabel?: string }): Promise<boolean> {
  if (!(await clientMailAsks(o.to))) return true;
  return askConfirm({
    title: "Email the client now?",
    message: `${o.name ? `${o.name}${o.to ? ` (${o.to})` : ""}` : o.to || "The client"} will get ${o.mail}.${await warn(o.to)}`,
    confirmLabel: o.confirmLabel ?? "Send email",
  });
}
