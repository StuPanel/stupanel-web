"use client";

/**
 * What is being written and sent in the chats, kept outside the screens: another contact, another tab or a slow
 * connection never mixes or loses it.
 *  - A draft belongs to one chat. Sending takes the words out of the box; what is typed after that is another message.
 *  - Each message gets its id here before it goes. No answer = not known if it arrived: the same message with the same id
 *    is sent again and the server writes it down once.
 *  - One at a time per chat, in the order they were written. Refused by the server: it stays, with the reason.
 */
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { whose } from "@/lib/saver";
import { notify } from "@/components/feedback";

export type Sent = { ok: true; message?: unknown } | { refused: string } | { unsure: true };
export type Out = { id: string; text: string; state: "sending" | "waiting" | "unsure" | "refused"; why: string };
type Send = (id: string, text: string) => Promise<Sent>;
type Box = { draft: string; out: Out[]; send: Send | null; done: ((m: unknown, id: string) => void) | null; running: boolean; timer?: ReturnType<typeof setTimeout>; tries: number; heard: Set<() => void>; now: { draft: string; out: Out[] } };

const boxes = new Map<string, Box>();
const AGAIN = [3000, 10_000];
const boxOf = (key: string): Box => {
  let b = boxes.get(key);
  if (!b) { b = { draft: "", out: [], send: null, done: null, running: false, tries: 0, heard: new Set(), now: { draft: "", out: [] } }; boxes.set(key, b); }
  return b;
};
const tell = (b: Box) => { b.now = { draft: b.draft, out: b.out }; b.heard.forEach(f => f()); };
const change = (b: Box, id: string, to: Partial<Out> | null) => { b.out = to ? b.out.map(o => (o.id === id ? { ...o, ...to } : o)) : b.out.filter(o => o.id !== id); tell(b); };
const newId = () => {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  const h = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)); h[12] = "4"; h[16] = "89ab"[Math.floor(Math.random() * 4)];
  return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].map(x => x.join("")).join("-");
};

async function run(b: Box) {
  if (b.running) return;
  b.running = true; clearTimeout(b.timer); b.timer = undefined;
  try {
    for (;;) {
      const o = b.out.find(x => x.state !== "refused");
      if (!o || !b.send) return;
      change(b, o.id, { state: "sending", why: "" });
      const r = await b.send(o.id, o.text).catch((): Sent => ({ unsure: true }));
      if (!b.out.some(x => x.id === o.id)) { b.tries = 0; continue; } // seen in the chat meanwhile: it arrived
      if ("ok" in r) { b.tries = 0; b.done?.(r.message, o.id); change(b, o.id, null); continue; }
      if ("refused" in r) { b.tries = 0; change(b, o.id, { state: "refused", why: r.refused }); if (!b.heard.size) notify(`A message was not sent. ${r.refused}`, { error: true }); continue; }
      const wait = AGAIN[b.tries++];
      change(b, o.id, wait ? { state: "sending", why: "No answer yet. Trying again…" } : { state: "unsure", why: "No answer came, so it may not have arrived." });
      // Nobody is looking at this chat now.
      if (!wait && !b.heard.size) notify("A message is not sent yet. Open the chat to send it again.", { error: true });
      if (wait) b.timer = setTimeout(() => void run(b), wait);
      return;
    }
  } finally { b.running = false; }
}
const kick = (b: Box) => { if (b.out.some(o => o.state !== "refused")) { b.tries = 0; void run(b); } };

let ready = false;
function start() {
  if (ready) return;
  ready = true;
  window.addEventListener("online", () => boxes.forEach(kick));
  window.addEventListener("beforeunload", e => { if ([...boxes.values()].some(b => b.out.length)) e.preventDefault(); });
}

const actsOf = (key: string) => {
  const b = boxOf(key);
  return {
    setDraft: (t: string) => { b.draft = t; tell(b); },
    /** Takes the words in the box and sends them. */
    post: () => {
      const text = b.draft.trim();
      if (!text || !key) return false;
      b.draft = ""; b.out = [...b.out, { id: newId(), text, state: b.out.some(o => o.state !== "refused") ? "waiting" : "sending", why: "" }]; tell(b);
      void run(b);
      return true;
    },
    again: (id: string) => { b.tries = 0; if (b.out.find(o => o.id === id)?.state === "refused") change(b, id, { state: "waiting", why: "" }); void run(b); },
    /** Back into the box, before what is being typed. */
    edit: (id: string) => { const o = b.out.find(x => x.id === id); if (!o) return; b.draft = b.draft ? `${o.text}\n${b.draft}` : o.text; change(b, id, null); },
    drop: (id: string) => change(b, id, null),
    /** These are in the chat: they arrived, whatever the answer was. */
    arrived: (ids: Set<string>) => { if (b.out.some(o => ids.has(o.id))) { b.out = b.out.filter(o => !ids.has(o.id)); b.tries = 0; tell(b); void run(b); } },
    /** The connection is back. */ kick: () => kick(b),
  };
};

/** The box of one chat. `send` and `done` are those of the screen that shows it now. */
export function useOutbox(chat: string, send: Send, done: (message: unknown, id: string) => void) {
  const key = chat ? `${whose()}|${chat}` : "", how = useRef({ send, done });
  useEffect(() => { how.current = { send, done }; });
  useEffect(() => {
    if (!key) return;
    start();
    const box = boxOf(key), mine = (m: unknown, id: string) => how.current.done(m, id);
    box.send = how.current.send; box.done = mine;
    return () => { if (box.done === mine) box.done = null; };
  }, [key]);
  const now = useSyncExternalStore(useCallback((f: () => void) => { const box = boxOf(key); box.heard.add(f); return () => { box.heard.delete(f); }; }, [key]), () => boxOf(key).now, () => boxOf(key).now);
  return {
    draft: now.draft, out: now.out,
    ...actsOf(key),
  };
}
export type Outbox = ReturnType<typeof useOutbox>;

/** Reads what an HTTP send answered. Refused only when the server said so; everything else may have arrived. */
export async function sentBy(ask: () => Promise<Response>): Promise<Sent> {
  const limit = new Promise<never>((_, no) => setTimeout(() => no(new Error("late")), 20_000));
  try {
    const r = await Promise.race([ask(), limit]), d: unknown = await r.json().catch(() => null);
    const message = typeof d === "object" && d !== null ? (d as { message?: unknown }).message : null;
    if (r.ok) return { ok: true, message: d };
    if (r.status >= 500 || [401, 408, 425, 429].includes(r.status)) return { unsure: true };
    const why = Array.isArray(message) ? message[0] : message;
    return { refused: typeof why === "string" && why ? why : "It could not be sent." };
  } catch { return { unsure: true }; }
}
