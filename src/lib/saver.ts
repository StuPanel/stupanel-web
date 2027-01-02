"use client";

/**
 * Settings that save by themselves. What the server really has (`server`) and what was changed here but is not saved yet
 * are kept apart, so a page can show the change at once and still say what counts now.
 *
 *  - One save at a time, in order; only the fields that were changed are sent, and a newer value of a field that still
 *    waits takes the older one's place.
 *  - Refused by the server: only that change goes back, and the reason is told. No answer: it stays on screen as not
 *    saved, to try again or undo.
 *  - It lives outside the page: leaving it sends what waits, coming back shows what did not go through.
 */
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { API_URL as API } from "@/lib/api";
import { callApi } from "@/lib/call-api";
import { notify } from "@/components/feedback";
import { askFor, isRec, type Read, type Rec } from "@/lib/use-section";

// ─── Values ──────────────────────────────────────────────────────────────────
const json = (v: unknown): string => Array.isArray(v) ? `[${v.map(json).join()}]` : isRec(v) ? `{${Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => `${k}:${json(v[k])}`).join()}}` : JSON.stringify(v ?? null);
/** The same value, whatever the order of its fields. */
export const sameValue = (a: unknown, b: unknown) => json(a) === json(b);
/** `b` laid over `a`, field by field; a list is taken whole. */
export function over(a: Rec, b: Rec): Rec {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) if (v !== undefined) out[k] = isRec(v) && isRec(a[k]) ? over(a[k], v) : v;
  return out;
}
/** Only the fields of `next` that are not as in `base`. */
export function changedIn(base: unknown, next: Rec): Rec {
  const out: Rec = {};
  for (const [k, v] of Object.entries(next)) {
    const was = isRec(base) ? base[k] : undefined;
    if (v === undefined || sameValue(was, v)) continue;
    out[k] = isRec(v) && isRec(was) ? changedIn(was, v) : v;
  }
  return out;
}

// ─── The saver ───────────────────────────────────────────────────────────────
export type Answer = { status: number; message?: string; /** The whole record as it is now, when the server says it. */ record?: Rec | null; /** Somebody else changed it first: read again, and the person chooses. */ changed?: boolean };
export type Plan = {
  /** Where the record is read, and how to know it. */ url: string; read: Read<Rec>;
  send: (fields: Rec, server: Rec) => Promise<Answer>;
  /** After a save that went through. */ saved?: (fields: Rec, server: Rec) => void;
  /** What to call this in "… is not saved". */ what: string;
};
type Change = { fields: Rec; state: "waiting" | "saving" | "failed"; why: string; /** Somebody else changed it first: only the person decides to save over that. */ clash?: boolean; timer?: ReturnType<typeof setTimeout>; done: ((ok: boolean) => void)[] };
export type Kept = {
  /** As saved. null = not known (yet). */ server: Rec | null;
  /** With the changes that are not saved yet. */ shown: Rec | null;
  /** The last read did not come. */ failed: boolean; loading: boolean;
  /** Changes on their way, and those that did not go through. */ saving: boolean; unsaved: { fields: Rec; why: string }[];
  /** Goes up with every save that went through. */ saves: number;
};

const TOO_LONG = 30_000;
const NO_ANSWER = "No answer came. Check the internet.";
/** PATCH / PUT with a limit on the wait; status 0 = no answer. */
export async function sendJson(method: string, path: string, body: unknown, limit = TOO_LONG, headers: Record<string, string> = {}, /** The answer is a new sign-in: its cookie must be kept. */ signsIn = false): Promise<Answer & { data: Rec | null }> {
  const stop = new AbortController(), late = setTimeout(() => stop.abort(), limit), text = JSON.stringify(body);
  try {
    const r = await callApi(`${API}${path}`, { method, headers: { "Content-Type": "application/json", ...headers }, body: text, signal: stop.signal, ...(signsIn ? { credentials: "include" as const } : {}), keepalive: text.length < 15_000 });
    const d: unknown = await r.json().catch(() => null), data = isRec(d) ? d : null, m = data?.message;
    return { status: r.status, data, message: Array.isArray(m) ? String(m[0]) : typeof m === "string" ? m : undefined, changed: data?.code === "SETTINGS_CHANGED" };
  } catch { return { status: 0, data: null }; }
  finally { clearTimeout(late); }
}

/** Whose settings these are. A change made in one studio must never be sent to another one. */
export function whose(): string {
  let t = "";
  try { t = localStorage.getItem("access_token") ?? ""; const p = JSON.parse(atob(t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))) as Rec; return `${String(p.sub ?? p.id)}|${String(p.companyId)}`; } catch { return t; }
}

const share = (a: Rec, b: Rec) => Object.keys(a).some(k => k in b);

export class Saver {
  private list: Change[] = [];
  private server: Rec | null = null;
  private failed = false; private loading = false; private running = false; private turn = 0; private saves = 0;
  private heard = new Set<() => void>();
  open = 0;
  now: Kept = { server: null, shown: null, failed: false, loading: true, saving: false, unsaved: [], saves: 0 };
  constructor(private plan: Plan, private owner: string) {}

  listen = (f: () => void) => { this.heard.add(f); return () => { this.heard.delete(f); }; };
  private tell() {
    this.now = {
      server: this.server, shown: this.server && this.list.reduce((s, c) => over(s, c.fields), this.server), failed: this.failed, loading: this.loading,
      saving: this.list.some(c => c.state !== "failed"), unsaved: this.list.filter(c => c.state === "failed").map(c => ({ fields: c.fields, why: c.why })), saves: this.saves,
    };
    this.heard.forEach(f => f());
  }
  /** Something is not saved (yet). */
  get dirty() { return this.list.length > 0; }

  load = async () => {
    const mine = ++this.turn, saves = this.saves;
    this.loading = true; this.failed = false; this.tell();
    const { data } = await askFor(`${API}${this.plan.url}`, this.plan.read, new AbortController());
    if (mine !== this.turn) return;
    // Something was saved while this answer was on its way: it may be from before that.
    if (data && (saves !== this.saves || this.list.some(c => c.state === "saving"))) { await this.idle(); if (mine === this.turn) await this.load(); return; }
    this.loading = false; this.failed = !data;
    if (data) this.server = data;
    this.tell();
  };
  private idle = () => new Promise<void>(r => { const look = () => { if (this.list.some(c => c.state === "saving")) return; off(); r(); }; const off = this.listen(look); look(); });

  /** What another part of the page learned or saved by itself. */
  learn = (fields: Rec) => { if (this.server) { this.server = over(this.server, fields); this.tell(); } };

  /** Shown at once; true when it is saved, false when it was refused or did not go through. `wait`: a moment for more typing. */
  save = (fields: Rec, wait = 0) => new Promise<boolean>(done => {
    // A change of the same thing that is not on its way yet becomes one with this (the newer value counts).
    const old = this.list.filter(c => c.state !== "saving" && share(c.fields, fields));
    old.forEach(c => clearTimeout(c.timer));
    const c: Change = { fields: [...old.map(x => x.fields), fields].reduce(over, {}), state: old.some(x => x.clash) ? "failed" : "waiting", clash: old.some(x => x.clash), why: old.find(x => x.clash)?.why ?? "", done: [...old.flatMap(x => x.done), done] };
    this.list = [...this.list.filter(x => !old.includes(x)), c];
    if (c.state === "failed") { this.tell(); return; }
    if (wait) c.timer = setTimeout(() => { c.timer = undefined; void this.run(); }, wait);
    this.tell();
    if (!wait) void this.run();
  });
  /** A page shows it: read it again. What it gives back is for when that page closes. */
  enter = () => { this.open++; void this.load(); return () => { this.open--; this.flush(); }; };
  /** Everything that waits goes now. */
  flush = () => { this.list.forEach(c => { clearTimeout(c.timer); c.timer = undefined; }); void this.run(); };
  retry = () => { this.list.forEach(c => { if (c.state === "failed") { c.state = "waiting"; c.clash = false; } }); this.tell(); this.flush(); };
  /** What did not go through is given up: back to what is saved. */
  undo = () => { this.list = this.list.filter(c => c.state !== "failed"); this.tell(); };

  private end(c: Change, ok: boolean) { const all = c.done; c.done = []; all.forEach(f => f(ok)); }
  private run = async () => {
    if (this.running) return;
    this.running = true;
    try {
      for (;;) {
        let c = this.list.find(x => x.state === "waiting" && !x.timer);
        if (!c) return;
        if (whose() !== this.owner) { this.list = []; this.tell(); return; }
        c.state = "saving"; this.tell();
        const r = await this.plan.send(c.fields, this.server ?? {});
        const sent = c, off = () => { this.list = this.list.filter(x => x !== sent); };
        if (r.status >= 200 && r.status < 300) {
          off(); this.saves++;
          this.server = r.record ?? over(this.server ?? {}, c.fields);
          this.tell(); this.plan.saved?.(c.fields, this.server);
          this.end(c, true); continue;
        }
        if (r.status >= 400 && r.status < 500 && ![401, 408, 429].includes(r.status) && !r.changed) {
          off(); this.tell();
          notify(r.message || "That could not be saved.", { error: true });
          this.end(c, false); continue;
        }
        // Not known to be saved. A newer change of the same thing takes it along.
        const newer = this.list.find(x => x !== sent && x.state === "waiting" && share(x.fields, sent.fields));
        if (newer) {
          off(); newer.fields = over(c.fields, newer.fields); newer.done.push(...c.done);
          if (!r.changed) { this.tell(); continue; }
          c = newer; clearTimeout(c.timer); c.timer = undefined;
        }
        c.state = "failed"; c.clash = !!r.changed; c.why = r.status ? r.message && r.status < 500 ? r.message : "The server could not save it." : NO_ANSWER;
        this.tell(); this.end(c, false);
        if (r.changed) await this.load();
        if (!this.open) notify(`${this.plan.what}: the last change is not saved. Open the page again to send it.`, { error: true });
      }
    } finally { this.running = false; }
  };
}

const savers = new Map<string, Saver>();
let ready = false;
function start() {
  if (ready) return;
  ready = true;
  const all = (f: (s: Saver) => void) => savers.forEach(f);
  window.addEventListener("beforeunload", e => { if (![...savers.values()].some(s => s.dirty)) return; all(s => s.flush()); e.preventDefault(); });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") all(s => s.flush()); });
  window.addEventListener("online", () => all(s => { if (s.now.unsaved.length) s.retry(); }));
}

/** The saver of `name` for the person and studio signed in now. It is read again each time a page opens it. */
export function useSaver(name: string, plan: Plan) {
  const [saver] = useState(() => {
    const owner = whose(), key = `${owner}|${name}`, kept = savers.get(key);
    if (kept?.dirty || kept?.open) return kept;
    const s = new Saver(plan, owner);
    savers.set(key, s);
    return s;
  });
  useEffect(() => {
    start();
    return saver.enter();
  }, [saver]);
  const now = useSyncExternalStore(saver.listen, useCallback(() => saver.now, [saver]), () => saver.now);
  return { ...now, save: saver.save, retry: saver.retry, undo: saver.undo, load: saver.load, learn: saver.learn };
}
