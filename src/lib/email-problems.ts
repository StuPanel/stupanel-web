"use client";

/**
 * Emails that did not arrive (GET /email-problems): the page /email-problems, and the mark beside an address.
 * One list for the whole app, asked for again after a minute.
 */
import { useEffect, useState } from "react";
import { apiFetch, API_URL as API } from "@/lib/api";

export type EmailProblem = {
  id: string; address: string; reason: string; reasonText: string; aboutAddress: boolean; who: string;
  person: { type: "client" | "member" | "studio"; id: string; name: string; email: string | null; phone: string | null } | null;
  emails: { id: string; kind: string; what: string; subject: string; at: string; canSend: boolean }[]; more: number;
};
export const EMAIL_PROBLEMS_CHANGED = "stupanel:email-problems";
let cache: { at: number; key: string; list: Promise<EmailProblem[] | null> } | null = null;

export function loadEmailProblems(fresh = false): Promise<EmailProblem[] | null> {
  let key = "";
  try { key = localStorage.getItem("access_token") ?? ""; } catch { /* private mode */ }
  if (!key) return Promise.resolve(null);
  if (!fresh && cache && cache.key === key && Date.now() - cache.at < 60_000) return cache.list;
  const list = apiFetch(`${API}/email-problems`).then(r => (r.ok ? r.json() : null)).then(d => (Array.isArray(d?.items) ? d.items as EmailProblem[] : null)).catch(() => null);
  cache = { at: Date.now(), key, list };
  // A failed answer is not kept.
  void list.then(l => { if (!l && cache?.list === list) cache = null; });
  return list;
}
/** Something changed (sent again, done): every mark looks again. */
export function emailProblemsChanged() { cache = null; window.dispatchEvent(new Event(EMAIL_PROBLEMS_CHANGED)); }

export function useEmailProblems() {
  const [list, setList] = useState<EmailProblem[] | null | undefined>(undefined);
  useEffect(() => {
    let on = true;
    const load = () => { void loadEmailProblems().then(l => { if (on) setList(l); }); };
    load();
    window.addEventListener(EMAIL_PROBLEMS_CHANGED, load);
    return () => { on = false; window.removeEventListener(EMAIL_PROBLEMS_CHANGED, load); };
  }, []);
  return list;
}

/** The open problem of one address (only when it is about the address itself, not a used-up plan). */
export const problemOf = (list: EmailProblem[] | null | undefined, email?: string | null) => {
  const k = email?.trim().toLowerCase();
  return (k && list?.find(p => p.aboutAddress && p.address === k)) || null;
};
