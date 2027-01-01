"use client";

/**
 * The private note of a team member, saved by itself a moment after the typing stops. What is not saved yet lives here,
 * not in the page: leaving the page sends it at once, coming back shows it again, and closing the tab asks first.
 * One save at a time for each person, so an older text never lands on a newer one.
 */
import { useEffect, useSyncExternalStore } from "react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { notify } from "@/components/feedback";

export type Note = { text: string; state: "waiting" | "saving" | "failed" | "saved"; /** The person is not on the team any more. */ gone?: boolean };
type Kept = Note & { member: string; name: string };
const notes = new Map<string, Kept>(), told = new Set<() => void>(), watched = new Map<string, number>();
const timers = new Map<string, ReturnType<typeof setTimeout>>(), running = new Set<string>();
const put = (key: string, e: Kept) => { notes.set(key, e); told.forEach(f => f()); };
const drop = (key: string) => { notes.delete(key); told.forEach(f => f()); };
const listen = (f: () => void) => { told.add(f); return () => { told.delete(f); }; };
const TOO_LONG = 30_000, WAIT = 1000;

async function flush(key: string) {
  clearTimeout(timers.get(key)); timers.delete(key);
  if (running.has(key) || !notes.has(key) || notes.get(key)!.state === "saved") return;
  running.add(key);
  try {
    for (;;) {
      const e = notes.get(key)!, text = e.text, stop = new AbortController(), late = setTimeout(() => stop.abort(), TOO_LONG);
      put(key, { ...e, state: "saving" });
      const r = await apiFetch(`${API}/team/${e.member}/admin-notes`, {
        // Still sent when the tab is being closed (browsers allow this for small texts).
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ notes: text }), signal: stop.signal, keepalive: text.length < 15_000,
      }).catch(() => null).finally(() => clearTimeout(late));
      const now = notes.get(key)!;
      if (now.text !== text) { clearTimeout(timers.get(key)); timers.delete(key); continue; } // typed on meanwhile: the newer text goes next
      const open = (watched.get(key) ?? 0) > 0, gone = r?.status === 404;
      if (r?.ok) { if (open) put(key, { ...now, state: "saved" }); else drop(key); }
      else {
        put(key, { ...now, state: "failed", gone });
        if (!open) notify(gone ? `${now.name} is not on the team any more, so the note was not saved.` : `The note about ${now.name} is not saved. Open their page to try again.`, { error: true });
      }
      return;
    }
  } finally { running.delete(key); }
}

let ready = false;
function start() {
  if (ready) return;
  ready = true;
  const each = (f: (key: string, e: Kept) => void) => [...notes].forEach(([k, e]) => f(k, e));
  window.addEventListener("beforeunload", ev => {
    if (![...notes.values()].some(e => e.state !== "saved" && !e.gone)) return;
    each((k, e) => { if (e.state === "waiting") void flush(k); });
    ev.preventDefault();
  });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") each((k, e) => { if (e.state === "waiting") void flush(k); }); });
  window.addEventListener("online", () => each((k, e) => { if (e.state === "failed" && !e.gone) void flush(k); }));
}

/** For the whole time the person's page is open: `note` is what was typed there (null = as the server has it). */
export function useNote(user: string, member: string, name: string) {
  const key = `${user}|${member}`;
  const note: Note | null = useSyncExternalStore(listen, () => notes.get(key) ?? null, () => null);
  useEffect(() => {
    start();
    watched.set(key, (watched.get(key) ?? 0) + 1);
    return () => {
      watched.set(key, (watched.get(key) ?? 1) - 1);
      const e = notes.get(key);
      if (e?.state === "saved") drop(key); else if (e?.state === "waiting") void flush(key);
    };
  }, [key]);
  return {
    note,
    type: (text: string) => {
      put(key, { text, member, name, state: running.has(key) ? "saving" : "waiting" });
      clearTimeout(timers.get(key)); timers.set(key, setTimeout(() => void flush(key), WAIT));
    },
    /** Now, not in a moment (the person left the box, or pressed Try again). */
    save: () => void flush(key),
  };
}
