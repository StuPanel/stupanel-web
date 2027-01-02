"use client";

/**
 * What is being written in support, by ticket: the words, the pictures and everything sent that is not surely there yet.
 * It lives outside the page, so another ticket, another page or a refresh never loses it. Each send has one key of its
 * own: sent again with it, StuPanel knows it, so "no answer" never becomes two messages.
 */
import { useCallback, useMemo, useSyncExternalStore } from "react";
import { callApi } from "@/lib/call-api";
import { API_URL as API } from "@/lib/api";
import { isRec, type Rec } from "@/lib/use-section";
import { whose, type Answer } from "@/lib/saver";
import { getPlatformUser } from "@/lib/platform-api";
import { isSupportTab } from "@/lib/support-tab";
import { sendKey, type Picture } from "@/lib/support";

export const MAX_PICTURES = 5;
/** up = on its way, ok = StuPanel has it, bad = it did not go through (again or away, never left out in silence). */
export type Pic = { id: string; state: "up" | "ok" | "bad"; path?: string; w?: number; h?: number; url?: string | null; why?: string };
/** sending → here (StuPanel has it, the conversation is being read again) | unsure (no answer came) | no (refused, nothing was sent) */
export type Out = { key: string; text: string; pics: Pic[]; extra: Rec; state: "sending" | "here" | "unsure" | "no"; why?: string; newer?: boolean; at: number };
type Sent = Answer & { data?: Rec | null };
export type Draft = { text: string; pics: Pic[]; extra: Rec; out: Out[] };
const EMPTY: Draft = { text: "", pics: [], extra: {}, out: [] };

/** Files and their small pictures: only this page has them, a refresh does not. */
const files = new Map<string, File>(), looks = new Map<string, string>();
const now = new Map<string, Draft>(), heard = new Set<() => void>();
const DAYS = 14 * 864e5;

/** `desk`: StuPanel's own panel. Never another person's, nor the owner's words in a support visit. */
const keyOf = (name: string, desk: boolean) => `sp-support:${desk ? `desk:${getPlatformUser()?.id ?? ""}` : `${isSupportTab() ? "visit:" : ""}${whose()}`}:${name}`;
const isPic = (v: unknown): v is Pic => isRec(v) && typeof v.id === "string" && typeof v.state === "string";
const isOut = (v: unknown): v is Out => isRec(v) && typeof v.key === "string" && typeof v.text === "string" && Array.isArray(v.pics) && v.pics.every(isPic) && isRec(v.extra) && typeof v.at === "number";
function stored(key: string): Draft {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    if (!isRec(v) || typeof v.text !== "string" || !Array.isArray(v.pics) || !isRec(v.extra) || !Array.isArray(v.out)) return EMPTY;
    return {
      text: v.text, extra: v.extra,
      // The page was closed while it went up: the file is gone from here, so it has to be chosen again.
      pics: v.pics.filter(isPic).map(p => (p.state === "ok" ? p : { ...p, state: "bad" as const, why: "Not sent up. Choose it again." })),
      out: v.out.filter(isOut).filter(o => o.state !== "here").map(o => (o.state === "sending" ? { ...o, state: "unsure" as const } : o)),
    };
  } catch { return EMPTY; }
}
function get(key: string): Draft {
  let d = now.get(key);
  if (!d) now.set(key, d = stored(key));
  return d;
}
const isEmpty = (d: Draft) => !d.text && !d.pics.length && !d.out.length && !Object.keys(d.extra).length;
function set(key: string, change: (d: Draft) => Draft) {
  const d = change(get(key));
  now.set(key, d);
  try { if (isEmpty(d)) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify({ ...d, at: Date.now() })); } catch { /* this page still knows */ }
  heard.forEach(f => f());
}
const listen = (f: () => void) => { heard.add(f); return () => { heard.delete(f); }; };
/** Words nobody came back to for two weeks go. */
let swept = false;
function sweep() {
  if (swept) return;
  swept = true;
  try { for (const k of Object.keys(localStorage)) if (k.startsWith("sp-support:")) { const v: unknown = JSON.parse(localStorage.getItem(k) ?? "null"); if (!isRec(v) || typeof v.at !== "number" || Date.now() - v.at > DAYS) localStorage.removeItem(k); } } catch { /* private window */ }
}

const drop = (p: Pic) => { const u = looks.get(p.id); if (u) URL.revokeObjectURL(u); looks.delete(p.id); files.delete(p.id); };
/** The picture to show: the file itself while this page has it, else StuPanel's. */
export const lookOf = (p: Pic) => looks.get(p.id) ?? p.url ?? null;
const readPicture = (v: unknown): Picture | null => (isRec(v) && typeof v.path === "string" && !!v.path && typeof v.w === "number" && typeof v.h === "number" ? v as unknown as Picture : null);

async function sendUp(key: string, id: string, path: string) {
  const file = files.get(id), put = (x: Partial<Pic>) => set(key, d => ({ ...d, pics: d.pics.map(p => (p.id === id ? { ...p, ...x } : p)) }));
  if (!file) return put({ state: "bad", why: "Choose it again." });
  put({ state: "up", why: undefined });
  const stop = new AbortController(), late = setTimeout(() => stop.abort(), 90_000);
  try {
    const form = new FormData(); form.append("file", file);
    const r = await callApi(`${API}${path}`, { method: "POST", body: form, signal: stop.signal });
    const b: unknown = await r.json().catch(() => null), done = r.ok ? readPicture(b) : null;
    if (done) { put({ state: "ok", path: done.path, w: done.w, h: done.h, url: done.url ?? null }); return; }
    const m = isRec(b) ? b.message : null, said = Array.isArray(m) ? m[0] : m;
    put({ state: "bad", why: r.status === 429 ? "Too fast. Wait a moment, then try again." : r.status >= 400 && r.status < 500 && typeof said === "string" ? said : "It did not go up. Try again." });
  } catch { put({ state: "bad", why: "It did not go up. Check the internet." }); }
  finally { clearTimeout(late); }
}

const OK_TYPES = ["image/jpeg", "image/png", "image/webp"];
const bodyPics = (pics: Pic[]) => pics.filter(p => p.state === "ok" && p.path).map(p => ({ path: p.path!, w: p.w!, h: p.h! }));
/** StuPanel said no and kept nothing. Anything else without a yes may have arrived. */
const refused = (s: number) => s >= 400 && s < 500 && s !== 408;

export function useSupportDraft({ name, desk = false, upload, post, onHere }: {
  /** A ticket's id, or "new". */ name: string; desk?: boolean; /** Where its pictures go. */ upload: string;
  /** Sends it: the body to send is made from what was written down. */ post: (o: Out & { files: { path: string; w: number; h: number }[] }) => Promise<Sent>;
  /** StuPanel has it: read the conversation again. */ onHere: (o: Out, data: Rec | null | undefined) => Promise<unknown> | void;
}) {
  const key = keyOf(name, desk);
  const d = useSyncExternalStore(listen, useCallback(() => { sweep(); return get(key); }, [key]), () => EMPTY);

  const setText = useCallback((v: string | ((t: string) => string)) => set(key, x => ({ ...x, text: typeof v === "function" ? v(x.text) : v })), [key]);
  const setExtra = useCallback((v: Rec) => set(key, x => ({ ...x, extra: Object.fromEntries(Object.entries({ ...x.extra, ...v }).filter(([, y]) => y !== undefined)) })), [key]);
  const clear = useCallback(() => set(key, x => { x.pics.forEach(drop); return { ...EMPTY, out: x.out }; }), [key]);

  // ── Pictures ──
  const pics = useMemo(() => ({
    items: d.pics, busy: d.pics.some(p => p.state === "up"), bad: d.pics.filter(p => p.state === "bad").length,
    add: (list: Iterable<File> | null | undefined, onError: (text: string) => void) => {
      const all = [...(list ?? [])];
      for (const f of all) {
        if (!OK_TYPES.includes(f.type)) { onError("Only JPG, PNG or WebP pictures."); continue; }
        if (f.size > 10 * 1024 * 1024) { onError("This picture is over 10 MB."); continue; }
        if (get(key).pics.length >= MAX_PICTURES) { onError(`At most ${MAX_PICTURES} pictures in one message.`); break; }
        const id = sendKey();
        files.set(id, f); looks.set(id, URL.createObjectURL(f));
        set(key, x => ({ ...x, pics: [...x.pics, { id, state: "up" }] }));
        void sendUp(key, id, upload);
      }
    },
    remove: (id: string) => set(key, x => { x.pics.filter(p => p.id === id).forEach(drop); return { ...x, pics: x.pics.filter(p => p.id !== id) }; }),
    retry: (id: string) => void sendUp(key, id, upload),
    /** The file is still here, so it can go up again without choosing it again. */ canRetry: (id: string) => files.has(id),
  }), [d.pics, key, upload]);

  // ── Sending ──
  const change = useCallback((k: string, x: Partial<Out> | null) => set(key, v => ({ ...v, out: x ? v.out.map(o => (o.key === k ? { ...o, ...x } : o)) : v.out.filter(o => { if (o.key === k) o.pics.forEach(drop); return o.key !== k; }) })), [key]);
  const deliver = async (k: string, more: Rec = {}) => {
    const was = get(key).out.find(x => x.key === k);
    if (!was) return;
    const o: Out = { ...was, extra: { ...was.extra, ...more }, state: "sending", why: undefined, newer: undefined };
    change(k, o);
    const r = await post({ ...o, files: bodyPics(o.pics) }).catch((): Sent => ({ status: 0 }));
    if (r.status >= 200 && r.status < 300) {
      change(k, { state: "here" });
      await onHere(o, r.data);
      change(k, null);
    } else if (refused(r.status)) change(k, { state: "no", why: r.status === 429 && (!r.message || r.message.includes("Throttler")) ? "Too fast. Wait a moment and try again." : r.message || "It was not sent. Try again.", newer: r.data?.newer === true });
    else { change(k, { state: "unsure" }); await onHere(o, null); }
  };
  /** Takes what is written out of the box and sends it. What is typed from now on is the next message. Gives back why not. */
  const send = (extra: Rec = {}): string => {
    const x = get(key), text = x.text.trim();
    if (x.pics.some(p => p.state === "up")) return "A picture is still going up. Wait a moment.";
    const bad = x.pics.filter(p => p.state === "bad").length;
    if (bad) return bad === 1 ? "1 picture did not go up. Try it again or take it away, then send." : `${bad} pictures did not go up. Try them again or take them away, then send.`;
    if (x.pics.length > MAX_PICTURES) return `At most ${MAX_PICTURES} pictures in one message. Take some away.`;
    if (!text && !x.pics.length) return "Write your message.";
    const o: Out = { key: sendKey(), text, pics: x.pics, extra, state: "sending", at: Date.now() };
    set(key, v => ({ text: "", pics: [], extra: {}, out: [...v.out, o] }));
    void deliver(o.key);
    return "";
  };
  /** Not sent: back into the box, before what was typed since. A team note makes the whole a team note: it must never go to a studio. */
  const edit = (k: string, extra: Rec = {}) => set(key, v => {
    const o = v.out.find(x => x.key === k);
    return o ? { text: [o.text, v.text].filter(t => t.trim()).join("\n\n"), pics: [...o.pics, ...v.pics], extra: { ...extra, ...v.extra, ...(extra.internal ? { internal: true } : {}) }, out: v.out.filter(x => x.key !== k) } : v;
  });
  /** These are in the conversation that was just read: nothing is open about them any more. */
  const settle = useCallback((keys: Iterable<string>) => { const have = new Set(keys); if (get(key).out.some(o => have.has(o.key))) set(key, v => ({ ...v, out: v.out.filter(o => { if (have.has(o.key)) o.pics.forEach(drop); return !have.has(o.key); }) })); }, [key]);

  return { ...d, pics, setText, setExtra, clear, send, again: (k: string, more: Rec = {}) => { const o = get(key).out.find(x => x.key === k); if (o?.state === "unsure" || o?.state === "no") void deliver(k, more); }, edit, forget: (k: string) => change(k, null), settle, sending: d.out.some(o => o.state === "sending") };
}
export type SupportDraft = ReturnType<typeof useSupportDraft>;
