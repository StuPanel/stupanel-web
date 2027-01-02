"use client";

/**
 * The draft of the website on its way to StuPanel. It lives outside the page, so leaving the page (or a refresh) loses
 * nothing that is not saved yet.
 *
 *  - One save at a time, in order. Only an answer makes a draft "saved".
 *  - No answer: the very same draft is sent again first (StuPanel knows it when it did arrive), then what came after it.
 *  - Another window saved first: nothing is sent until the person chose which version stays.
 *  - `hold`: what is on the screen at this moment goes, and what is typed from now on waits. For Publish and the like.
 */
import { useCallback, useSyncExternalStore } from "react";
import { notify } from "@/components/feedback";
import { keepHere, readKept } from "@/lib/kept-draft";
import { sendJson, whose } from "@/lib/saver";
import { isRec, type Rec } from "@/lib/use-section";
import type { Version } from "./changes";

export type DraftState = "saved" | "waiting" | "saving" | "failed" | "clash";
/** For the screen: the state, and why the last save did not go through. */
export type DraftNow = { state: DraftState; why: string };
type Saved = (answer: Rec, sent: Version) => void;
const WAIT = 700;

export class DraftKeeper {
  rev: string | undefined;
  /** What StuPanel has, as far as it answered. */
  private theme: string | null = null;
  /** The newest draft of the screen that was not handed over yet, and the ones handed over, in order. */
  private next: Version | null = null;
  private jobs: Version[] = [];
  private unsure: Version | null = null; private over = false; private held = false; private tries = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running: Promise<void> | null = null;
  private heard = new Set<() => void>();
  /** The page that shows it (none while it is closed). */
  private page: Saved | null = null;
  now: DraftNow = { state: "saved", why: "" };
  constructor(private owner: string) {}

  listen = (f: () => void) => { this.heard.add(f); return () => { this.heard.delete(f); }; };
  private set(state: DraftState, why = "") {
    if (this.now.state === state && this.now.why === why) return;
    this.now = { state, why };
    this.heard.forEach(f => f());
  }
  private get key() { return `website:${this.owner}`; }
  get dirty() { return !!this.next || this.jobs.length > 0; }
  /** The newest draft that is not saved yet. */
  get unsaved(): Version | null { return this.next ?? this.jobs.at(-1) ?? null; }
  private keep() { const v = this.unsaved; keepHere(this.key, v && { ...v, rev: this.rev ?? null }); }

  /** The draft as StuPanel answered it (opened, published, taken back). */
  know(rev: string | undefined, theme: string) { this.rev = rev; this.theme = theme; }
  /** Nothing of ours is left to send: the draft is now StuPanel's. */
  reset(rev: string | undefined, theme: string) { this.stop(); this.next = null; this.jobs = []; this.unsure = null; this.over = false; this.tries = 0; this.know(rev, theme); this.keep(); this.set("saved"); }

  /** A change on the screen. */
  edit(v: Version) {
    this.next = v; this.keep();
    if (this.now.state === "saved") this.set("waiting");
    if (!this.held && this.now.state !== "clash") this.soon(WAIT);
  }
  private stop() { if (this.timer) clearTimeout(this.timer); this.timer = null; }
  private soon(ms: number) { this.stop(); this.timer = setTimeout(() => { this.timer = null; void this.flush(); }, ms); }

  private hand() {
    if (!this.next) return;
    const last = this.jobs.at(-1);
    // One that has not left yet and is not in doubt is simply replaced by the newer one.
    if (last && this.jobs.length > 1 && last !== this.unsure) this.jobs[this.jobs.length - 1] = this.next; else this.jobs.push(this.next);
    this.next = null;
  }
  /** Everything that waits goes now. */
  flush = async () => {
    if (this.now.state === "clash") return;
    if (!this.held) { this.stop(); this.hand(); }
    await this.run();
  };
  private run(): Promise<void> { return this.running ??= this.work().finally(() => { this.running = null; }); }

  private async work() {
    while (this.jobs.length) {
      const job = this.jobs[0];
      if (whose() !== this.owner) { this.reset(this.rev, this.theme ?? ""); return; }
      this.set("saving", this.now.why);
      const r = await sendJson("PATCH", "/site", { content: job.content, ...(job.theme !== this.theme ? { theme: job.theme } : {}), ...(this.over ? {} : { base: this.rev }) });
      const good = r.status >= 200 && r.status < 300 && isRec(r.data) && isRec(r.data.content) && typeof r.data.rev === "string" ? r.data : null;
      if (good) {
        this.jobs.shift(); this.unsure = null; this.over = false; this.tries = 0;
        this.know(good.rev as string, String(good.theme)); this.keep();
        this.page?.(good, job);
        continue;
      }
      const refused = r.status >= 400 && r.status < 500 && ![401, 408, 429].includes(r.status);
      if (refused) { this.next ??= this.jobs.at(-1) ?? null; this.jobs = []; this.unsure = null; this.over = false; this.stop(); this.keep(); }
      else this.unsure = job;
      if (r.status === 409) { this.set("clash"); return; }
      this.set("failed", refused ? r.message || "StuPanel could not save it." : r.status ? "StuPanel could not save it." : "No answer came.");
      this.tries++;
      if (!refused && !this.held) this.soon(Math.min(30_000, 3000 * this.tries));
      if (!this.page && this.tries === 1) notify("Your last website changes are not saved yet. Open Website again to send them.", { error: true });
      return;
    }
    this.set(this.next ? "waiting" : "saved");
  }

  /** What is on the screen now goes, and nothing typed from here on, until `release`. True when StuPanel has it. */
  async hold(): Promise<boolean> {
    this.stop(); this.hand(); this.held = true;
    if (this.now.state === "clash") return false;
    await this.run();
    return !this.jobs.length && !["failed", "clash"].includes(this.now.state);
  }
  release() {
    if (!this.held) return;
    this.held = false;
    if (this.now.state === "clash") return;
    if (this.jobs.length) this.soon(3000); else if (this.next) { this.set("waiting"); this.soon(0); }
  }
  retry = () => { this.tries = 0; return this.flush(); };
  /** The person chose: what is on this screen stays, over the other window's. */
  mine = () => { this.over = true; this.set("waiting"); return this.flush(); };

  /** What a refresh of the page left here; given once. */
  left(): (Version & { rev?: string }) | null {
    const v = readKept(this.key);
    return isRec(v) && typeof v.theme === "string" && isRec(v.content) ? { theme: v.theme, content: v.content as unknown as Version["content"], rev: typeof v.rev === "string" ? v.rev : undefined } : null;
  }
  /** Nothing is on its way any more. */
  quiet = async () => { while (this.running) await this.running; };
  /** A page opens it; what this gives back is for when that page closes: what waits goes then. */
  join = (saved: Saved) => { this.page = saved; return () => { if (this.page !== saved) return; this.page = null; this.held = false; if (this.dirty) void this.flush(); }; };
}

let one: { owner: string; keeper: DraftKeeper } | null = null;
let ready = false;
/** The draft of the person and studio signed in now. */
export function draftKeeper(): DraftKeeper {
  const owner = whose();
  if (one?.owner !== owner) one = { owner, keeper: new DraftKeeper(owner) };
  if (!ready && typeof window !== "undefined") {
    ready = true;
    window.addEventListener("beforeunload", e => { if (!one?.keeper.dirty) return; void one.keeper.flush(); e.preventDefault(); e.returnValue = ""; });
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden" && one?.keeper.dirty) void one.keeper.flush(); });
    window.addEventListener("online", () => { if (one?.keeper.now.state === "failed") void one.keeper.retry(); });
  }
  return one.keeper;
}
export const useDraftNow = (k: DraftKeeper) => useSyncExternalStore(k.listen, useCallback(() => k.now, [k]), () => k.now);

/**
 * The screen after StuPanel tidied what it was sent (spaces cut, a photo that is gone taken out): each part that was not
 * touched since is shown as it is saved, and what was changed meanwhile stays.
 */
export function settled(screen: Version, sent: Version, got: Version, equal: (a: unknown, b: unknown) => boolean): Version {
  const a = screen.content as unknown as Rec, s = sent.content as unknown as Rec, g = got.content as unknown as Rec;
  const out: Rec = { ...a };
  let moved = false;
  for (const k of new Set([...Object.keys(a), ...Object.keys(g)])) {
    if (a[k] !== s[k] || equal(a[k], g[k])) continue;
    moved = true;
    if (g[k] === undefined) delete out[k]; else out[k] = g[k];
  }
  const theme = screen.theme === sent.theme ? got.theme : screen.theme;
  return moved || theme !== screen.theme ? { theme, content: moved ? out as unknown as Version["content"] : screen.content } : screen;
}
