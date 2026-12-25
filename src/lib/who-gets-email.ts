/**
 * The rows of the "Who gets an email?" window (components/who-gets-email.tsx).
 * Team members come from the server (POST /bookings/team-preview), worked out the same way as the emails themselves.
 */
import { apiFetch, API_URL as API } from "@/lib/api";
import { notify, askConfirm } from "@/components/feedback";
import { askWho, type WhoRow } from "@/components/who-gets-email";
import { askStatusEmail, clientRow, statusEmail, teamMailAsks } from "@/lib/ask-email";
import { loadEmailProblems, problemOf } from "@/lib/email-problems";

type Told = { id: string; name: string; email: string | null; why: "no_email" | "not_joined" | null; what: "added" | "removed" | "changed" | "cancelled" | "back"; line: string };
const TAG: Record<Told["what"], Pick<WhoRow, "tag" | "tone">> = {
  added: { tag: "Added", tone: "green" }, removed: { tag: "Removed", tone: "red" }, changed: { tag: "Changed", tone: "amber" },
  cancelled: { tag: "Cancelled", tone: "red" }, back: { tag: "On again", tone: "green" },
};
export const CLIENT = "client";

/** The team members a save would tell. null = could not be worked out (said to the studio; nothing is saved). */
export async function teamRows(body: { bookingId?: string; eventDays?: unknown; coverageSide?: string; status?: string }): Promise<WhoRow[] | null> {
  const r = await apiFetch(`${API}/bookings/team-preview`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  const d = r?.ok ? await r.json().catch(() => null) as { people?: Told[] } | null : null;
  if (!d?.people) { notify("Couldn't check who gets an email. Nothing is saved yet, please try again.", { error: true }); return null; }
  const bad = await loadEmailProblems();
  return d.people.map(p => ({
    id: p.id, name: p.name, line: p.line, ...TAG[p.what], email: p.why ? null : p.email,
    note: p.why === "no_email" ? "No email address: only a phone notification" : p.why === "not_joined" ? "Has not joined yet: no email goes" : problemOf(bad, p.email) ? "The last email to this address did not arrive" : undefined,
  }));
}

/** The team part of the address: "" = everyone, "team=0" = nobody, "team=a,b" = only them. */
export function teamQuery(rows: WhoRow[], ticked: string[]) {
  const team = rows.filter(r => r.id !== CLIENT), on = team.filter(r => ticked.includes(r.id));
  return on.length === team.length ? "" : on.length ? `team=${on.map(r => r.id).join(",")}` : "team=0";
}

/**
 * A program is cancelled, deleted or opened again: one window with who is told. Resolves to the query for the request
 * ("" or "?team=…&notify=0"), or null when the studio goes back. Other status changes ask about the client only.
 */
export async function askStatusChange(b: { id: string; status: string; client?: { firstName?: string | null; lastName?: string | null; email?: string | null } | null }, to: string, o: { label: string; title?: string; message?: string; back?: string; sure?: boolean }): Promise<string | null> {
  const off = (s: string) => ["cancelled", "refunded", "deleted"].includes(s);
  if (off(to) === off(b.status)) return askStatusEmail(b.status, to, b.client, o.label);
  const danger = off(to);
  const key = to === "deleted" ? null : statusEmail(b.status, to);
  const [asks, client] = await Promise.all([teamMailAsks(), key ? clientRow(key, { to: b.client?.email, name: [b.client?.firstName, b.client?.lastName].filter(Boolean).join(" ") }) : null]);
  const team = asks ? await teamRows({ bookingId: b.id, status: to }) : [];
  if (!team) return null;
  const rows = [...(client ? [client] : []), ...team];
  if (!rows.length) return !o.sure || await askConfirm({ title: o.title, message: o.message ?? "", confirmLabel: o.label, cancelLabel: o.back, danger }) ? "" : null;
  const ticked = await askWho({ title: o.title, message: `${o.message ? `${o.message} ` : ""}Take the tick off anyone who should not be told.`, rows, save: o.label, back: o.back, danger });
  if (!ticked) return null;
  const q = [teamQuery(rows, ticked), client && !ticked.includes(CLIENT) ? "notify=0" : ""].filter(Boolean).join("&");
  return q ? `?${q}` : "";
}
