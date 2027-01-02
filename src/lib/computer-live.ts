"use client";
/**
 * StuPanel Live from a computer (Faisal 27-NOV-2026): Chrome / Edge watch a folder on the laptop and send every new
 * JPEG to the event's Face Search gallery, like the phone app does. Photos reach the folder by a tethered camera
 * (Sony Imaging Edge, Canon EOS Utility, Nikon NX Tether…), a card copied in, or Lightroom exports.
 *
 * Same server calls as the phone app (/live/:id/start, session, complete, sync), with this computer's own id, so it
 * shows in the gallery's Live tab as a device the studio can stop, and the gallery's Live rules apply (who may send,
 * the photo limit, check before guests see them).
 *
 * The sender lives here, outside React: it keeps running while the person moves between tabs of StuPanel.
 * Files go straight from the folder to Google (our server only opens the upload), two at a time.
 */
import { photoId } from "@/lib/same-photo";
import { apiFetch, API_URL as API } from "@/lib/api";
import { forgetLive, keepLive, keptLive, type Kept } from "@/lib/live-keep";

type DirHandle = FileSystemDirectoryHandle & {
  values(): AsyncIterable<FileSystemHandle>;
  queryPermission?(o: { mode: "read" }): Promise<PermissionState>;
  requestPermission?(o: { mode: "read" }): Promise<PermissionState>;
};

export type SenderState = {
  status: "idle" | "running" | "paused" | "stopped";
  folder: string | null;
  sent: number;
  waiting: number;
  /** Photos that did not go yet (each once, however often it was tried) */
  failed: number;
  /** Photos on Google Drive that the gallery has not confirmed yet */
  unconfirmed: number;
  /** It was asked, and no sure answer came */
  unsure: boolean;
  /** It is being asked now */
  confirming: boolean;
  /** The newest sent files, newest first */
  recent: { name: string; at: number }[];
  error: string | null;
  /** Photos in the chosen folder that were never sent to this event (counted before Start) */
  notSent: number | null;
  /** Last time the folder was looked at */
  checkedAt: number | null;
};

const POLL_MS = 3000;
const SYNC_EVERY = 5;
const PARALLEL = 2;
const MAX_SEEN = 20000;
const isPhoto = (n: string) => /\.(jpe?g)$/i.test(n) && !n.startsWith(".") && !n.startsWith("._");

export function computerLiveSupported() {
  return typeof window !== "undefined" && "showDirectoryPicker" in window && !window.matchMedia("(pointer: coarse)").matches;
}

function deviceId() {
  const k = "sp_live_pc_id";
  try {
    let id = localStorage.getItem(k);
    if (!id) { id = `pc-${crypto.randomUUID()}`; localStorage.setItem(k, id); }
    return id;
  } catch { return `pc-${Math.random().toString(36).slice(2, 12)}`; }
}
function deviceName() {
  const ua = navigator.userAgent;
  const os = /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "computer";
  const br = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : "Browser";
  return `Computer · ${br} on ${os}`;
}

/** Who is signed in here (studio:person); null = nothing is remembered (a support visit). Set by the app's frame. */
let who: string | null = null;
/** An hour of rest (a lunch, a drive to the venue) still counts as the same event; after this it is not offered any more. */
const KEEP_MS = 12 * 3600_000;
/** After a refresh it goes on by itself; after a longer break the person says so. */
const SELF_MS = 30 * 60_000;

/** Closing or refreshing the page stops sending: the browser asks first, on whatever StuPanel page the person is. */
let warning = false;
function warnOnLeave() {
  if (warning) return;
  warning = true;
  window.addEventListener("beforeunload", e => { if (anySending()) { e.preventDefault(); e.returnValue = ""; } });
  // The browser lets the screen sleep again once the tab was hidden: ask anew when it is back.
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") senders.forEach(s => s.awakeAgain()); });
}

/** The next look, on time also while another tab is in front (public/live-tick.js); the page's own clock when there is no worker. */
let clock: Worker | null | undefined, ticket = 0;
const due = new Map<number, () => void>();
function later(fn: () => void, ms: number): () => void {
  if (clock === undefined) {
    try {
      clock = new Worker("/live-tick.js");
      clock.onmessage = e => { const f = due.get(e.data as number); due.delete(e.data as number); f?.(); };
      clock.onerror = () => { clock = null; const all = [...due.values()]; due.clear(); all.forEach(f => f()); };
    } catch { clock = null; }
  }
  if (!clock) { const t = setTimeout(fn, ms); return () => clearTimeout(t); }
  const id = ++ticket;
  due.set(id, fn);
  clock.postMessage({ id, ms });
  return () => { due.delete(id); };
}

class Sender {
  state: SenderState = { status: "idle", folder: null, sent: 0, waiting: 0, failed: 0, unconfirmed: 0, unsure: false, confirming: false, recent: [], error: null, notSent: null, checkedAt: null };
  private listeners = new Set<(s: SenderState) => void>();
  private dir: DirHandle | null = null;
  private timer: (() => void) | null = null;
  private aliveAt = 0;
  private seen = new Set<string>();
  /** Files seen once: sent only when their size is the same on the next look (the camera finished writing). */
  private settling = new Map<string, number>();
  /** Photos that did not go yet, and how often each was tried: after 5 it is left until "Try again" (one bad file must not go round for ever). */
  private tries = new Map<string, number>();
  private round = 0;
  private queue: { key: string; file: File }[] = [];
  /** Files being sent right now (not in the queue any more, not yet seen). */
  private inflight = new Set<string>();
  private busy = 0;
  /** Sent to Drive, and the gallery did not say yet that it took them in. */
  private unconfirmed = 0;
  private syncing: Promise<void> | null = null;
  private syncTries = 0;
  private syncLater: (() => void) | null = null;
  private wake: { release(): Promise<void> } | null = null;
  private readonly dev = typeof window === "undefined" ? "" : deviceId();

  /** The event's name, for the line shown after a refresh. */
  private title = "";
  private keptAt = 0;
  /** Lets go of "this tab is sending to this event". */
  private free: (() => void) | null = null;

  constructor(private galleryId: string) {}

  /** One tab at a time sends to an event, or every photo would go twice. */
  private async claim(): Promise<boolean> {
    if (this.free || !navigator.locks) return true;
    return new Promise(ok => {
      navigator.locks.request(`sp-live:${this.galleryId}`, { ifAvailable: true }, lock => {
        if (!lock) { ok(false); return; }
        return new Promise<void>(done => { this.free = () => { this.free = null; done(); }; ok(true); });
      }).catch(() => ok(true));
    });
  }

  private keep() {
    if (!this.dir || !who || (this.state.status !== "running" && this.state.status !== "paused")) return;
    this.keptAt = Date.now();
    void keepLive({ galleryId: this.galleryId, title: this.title, folder: this.dir.name, dir: this.dir, who, paused: this.state.status === "paused", sent: this.state.sent, alive: this.keptAt });
  }
  private forget() { this.free?.(); void forgetLive(this.galleryId); dropWaiting(this.galleryId); }

  /** After a refresh: go on where it was. "ask" = the browser wants a click from the person first (or it was long ago). */
  async goOn(k: Kept): Promise<"on" | "paused" | "ask" | "no"> {
    if (this.state.status !== "idle" || this.dir) return "no";
    // The page before this one lets go a moment later.
    let mine = false;
    for (let i = 0; i < 4 && !(mine = await this.claim()); i++) await new Promise(ok => setTimeout(ok, 600));
    if (!mine) return "no"; // another tab is sending
    const dir = k.dir as DirHandle;
    const may = dir.queryPermission ? await dir.queryPermission({ mode: "read" }).catch(() => "prompt") : "granted";
    if (this.state.status !== "idle" || this.dir) return "no"; // chosen anew meanwhile
    if (may !== "granted" || (!k.paused && Date.now() - k.alive > SELF_MS)) { this.free?.(); return "ask"; }
    this.take(k);
    if (k.paused) { this.set({ status: "paused" }); return "paused"; }
    this.set({ status: "running" });
    warnOnLeave();
    void this.keepAwake();
    this.tick();
    return "on";
  }
  /** The person pressed "Go on". */
  async goOnAsked(k: Kept): Promise<boolean> {
    if (this.state.status === "running") return true;
    this.take(k);
    await this.start(true);
    // (a message is shown by the caller; the folder stays chosen in the Live tab)
    return (this.state as SenderState).status === "running";
  }
  private take(k: Kept) {
    this.dir = k.dir as DirHandle;
    this.title = k.title;
    this.loadSeen();
    this.set({ folder: k.folder, sent: k.sent, error: null, notSent: null });
  }

  subscribe(fn: (s: SenderState) => void) { this.listeners.add(fn); fn(this.state); return () => { this.listeners.delete(fn); }; }
  private set(p: Partial<SenderState>) {
    const was = this.state.status;
    this.state = { ...this.state, ...p };
    this.listeners.forEach(f => f(this.state));
    if (was !== this.state.status) tellSending();
  }

  /** Between photos the studio still sees that this computer is on. A studio that stopped it stops it here. */
  private async sayAlive() {
    if (Date.now() - this.aliveAt < 45_000) return;
    this.aliveAt = Date.now();
    const r = await apiFetch(`${API}/live/${this.galleryId}/alive`, { method: "POST", headers: this.headers() }).catch(() => null);
    if (r?.status === 403 && this.state.status === "running") {
      const j = (await r.json().catch(() => null)) as { message?: string } | null;
      this.pause();
      this.set({ error: j?.message ?? "This computer may not send to this event." });
    }
  }

  private seenKey() { return `sp_live_pc_seen:${this.galleryId}:${this.dir?.name ?? ""}`; }
  private loadSeen() {
    try { this.seen = new Set(JSON.parse(localStorage.getItem(this.seenKey()) || "[]")); } catch { this.seen = new Set(); }
  }
  private saveSeen() {
    try { localStorage.setItem(this.seenKey(), JSON.stringify([...this.seen].slice(-MAX_SEEN))); } catch { /* the list is a convenience */ }
  }

  private headers(json = true): Record<string, string> {
    return { ...(json ? { "Content-Type": "application/json" } : {}), "x-live-device": this.dev };
  }

  /** Pick the folder (needs a click). */
  async choose(): Promise<boolean> {
    try {
      const h = await (window as unknown as { showDirectoryPicker(o?: object): Promise<DirHandle> }).showDirectoryPicker({ id: "stupanel-live", mode: "read" });
      if (this.state.status !== "running") this.forget();
      this.dir = h;
      this.queue = []; this.tries.clear();
      this.loadSeen();
      this.set({ folder: h.name, error: null, notSent: null, failed: 0, status: this.state.status === "running" ? "running" : "idle" });
      const n = (await this.list().catch(() => [])).filter(f => !this.seen.has(f.key)).length;
      this.set({ notSent: n });
      return true;
    } catch { return false; }
  }

  /** Start sending. `old`: also the photos already in the folder. */
  async start(old: boolean, title?: string) {
    if (!this.dir) return;
    if (title) this.title = title;
    if (this.dir.queryPermission && (await this.dir.queryPermission({ mode: "read" })) !== "granted") {
      if ((await this.dir.requestPermission?.({ mode: "read" })) !== "granted") { this.set({ error: "The browser did not allow reading the folder." }); return; }
    }
    if (!(await this.claim())) { this.set({ error: "Another tab of this browser is already sending to this event." }); return; }
    const r = await apiFetch(`${API}/live/${this.galleryId}/start`, { method: "POST", headers: this.headers(), body: JSON.stringify({ deviceId: this.dev, deviceName: deviceName(), appVersion: "web" }) }).catch(() => null);
    if (!r?.ok) {
      const j = await r?.json().catch(() => null);
      this.free?.();
      this.set({ error: (j as { message?: string } | null)?.message ?? "Could not start. Check the internet and try again." });
      return;
    }
    if (!old) {
      // Everything in the folder now counts as already there: only new photos go.
      // (a photo that was tried before and did not go is still to be sent)
      for (const f of await this.list()) if (!this.tries.has(f.key)) this.seen.add(f.key);
      this.saveSeen();
    }
    for (const k of this.tries.keys()) this.tries.set(k, 0);
    this.set({ status: "running", error: null, notSent: null });
    this.keep();
    dropWaiting(this.galleryId);
    warnOnLeave();
    void this.keepAwake();
    this.tick();
  }

  /** This folder was used for this event before (the page was closed or loaded again since). */
  get usedBefore() { return this.seen.size > 0; }

  pause() { this.stopTimer(); this.set({ status: "paused" }); this.keep(); void this.wake?.release().catch(() => undefined); this.wake = null; }
  resume() { if (!this.dir) return; this.set({ status: "running", error: null }); this.keep(); warnOnLeave(); void this.keepAwake(); this.tick(); }
  awakeAgain() { if (this.state.status === "running") { this.wake = null; void this.keepAwake(); } }

  async stop() {
    this.stopTimer();
    this.queue = [];
    void this.wake?.release().catch(() => undefined); this.wake = null;
    // What the gallery did not confirm is asked again later, also after Stop.
    await Promise.race([this.sync(), new Promise(ok => setTimeout(ok, 8_000))]);
    await apiFetch(`${API}/live/${this.galleryId}/stop`, { method: "POST", headers: this.headers() }).catch(() => null);
    this.set({ status: "stopped", waiting: 0 });
    this.forget();
  }

  /** The screen stays on while sending (a sleeping laptop stops sending). */
  private async keepAwake() {
    try {
      const wl = (navigator as unknown as { wakeLock?: { request(t: "screen"): Promise<{ release(): Promise<void> }> } }).wakeLock;
      if (wl && !this.wake) this.wake = await wl.request("screen");
    } catch { /* not allowed here: the person keeps the laptop awake */ }
  }

  private stopTimer() { this.timer?.(); this.timer = null; }

  /** JPEGs in the folder and two levels of sub-folders. */
  private async list(): Promise<{ key: string; file: File }[]> {
    const out: { key: string; file: File }[] = [];
    const walk = async (d: DirHandle, depth: number, path: string) => {
      for await (const h of d.values()) {
        if (h.kind === "file" && isPhoto(h.name)) {
          const file = await (h as FileSystemFileHandle).getFile().catch(() => null);
          if (file) out.push({ key: `${path}${h.name}|${file.size}|${file.lastModified}`, file });
        } else if (h.kind === "directory" && depth < 2 && !h.name.startsWith(".")) {
          await walk(h as DirHandle, depth + 1, `${path}${h.name}/`);
        }
      }
    };
    if (this.dir) await walk(this.dir, 0, "");
    return out;
  }

  private tick() {
    this.stopTimer();
    if (this.state.status !== "running") return;
    const mine = ++this.round; // Pause and Go on quickly: only the newest loop goes on
    void (async () => {
      try {
        const now = Date.now();
        const queued = new Set(this.queue.map(q => q.key)), files = await this.list();
        // A photo that was taken out of the folder (or saved anew) is not waited for any more.
        const there = new Set(files.map(f => f.key));
        for (const k of this.tries.keys()) if (!there.has(k) && !queued.has(k) && !this.inflight.has(k)) this.tries.delete(k);
        if (this.state.failed !== this.tries.size) this.settled();
        for (const f of files) {
          if (this.seen.has(f.key) || queued.has(f.key) || this.inflight.has(f.key) || (this.tries.get(f.key) ?? 0) >= 5) continue;
          // Wait until the file stops changing (a camera or Lightroom may still be writing it).
          if (now - f.file.lastModified < 2000) continue;
          const first = this.settling.get(f.key);
          if (first === undefined) { this.settling.set(f.key, now); continue; }
          if (mine !== this.round) return;
          this.settling.delete(f.key);
          this.queue.push(f);
        }
        this.set({ waiting: this.queue.length + this.busy, checkedAt: Date.now() });
        if (Date.now() - this.keptAt > 12_000) this.keep();
        void this.sayAlive();
        this.pump();
      } catch {
        this.set({ error: "The folder could not be read. Choose it again." });
        this.pause();
        return;
      }
      if (mine === this.round) this.timer = later(() => this.tick(), POLL_MS);
    })();
  }

  private pump() {
    while (this.busy < PARALLEL && this.queue.length && this.state.status === "running") {
      const job = this.queue.shift()!;
      this.busy++;
      this.inflight.add(job.key);
      void this.send(job).finally(() => {
        this.busy--;
        this.inflight.delete(job.key);
        this.set({ waiting: this.queue.length + this.busy });
        if (!this.queue.length && !this.busy && this.unconfirmed && !this.syncLater) void this.sync();
        this.pump();
      });
    }
  }

  private async send(job: { key: string; file: File }) {
    const f = job.file;
    try {
      const uploadId = await photoId(f);
      const s = await apiFetch(`${API}/live/${this.galleryId}/session`, { method: "POST", headers: this.headers(), body: JSON.stringify({ fileName: f.name, mimeType: "image/jpeg", size: f.size, folder: "Live", uploadId }) });
      if (!s.ok) {
        const j = (await s.json().catch(() => null)) as { message?: string } | null;
        if (s.status === 403) { this.set({ error: j?.message ?? "This computer may not send to this event." }); this.pause(); this.queue.unshift(job); return; }
        throw new Error("session");
      }
      // `already`: it reached Drive before and only the answer got lost, so it is not sent again.
      const to = (await s.json()) as { uploadUrl?: string; already?: boolean; fileId?: string };
      let id = to.already ? to.fileId : undefined;
      if (!id) {
        const put = await fetch(to.uploadUrl!, { method: "PUT", body: f, headers: { "Content-Type": "image/jpeg" } });
        if (!put.ok) throw new Error("upload");
        id = ((await put.json()) as { id: string }).id;
      }
      const c = await apiFetch(`${API}/live/${this.galleryId}/complete`, { method: "POST", headers: this.headers(), body: JSON.stringify({ fileId: id }) });
      if (!c.ok) throw new Error("complete");
      this.seen.add(job.key); this.saveSeen();
      this.tries.delete(job.key);
      this.unconfirmed++; this.sinceAsked++; rememberSync(this.galleryId, this.unconfirmed);
      this.set({ sent: this.state.sent + 1, unconfirmed: this.unconfirmed, recent: [{ name: f.name, at: Date.now() }, ...this.state.recent].slice(0, 6) });
      this.settled();
      this.keep();
      if (this.sinceAsked >= SYNC_EVERY && !this.syncLater) void this.sync();
    } catch {
      // No internet or a hiccup: it goes again on a later look (the folder still has it).
      if (!navigator.onLine) { this.set({ error: "No internet. Photos wait and go when it is back." }); return; }
      const n = (this.tries.get(job.key) ?? 0) + 1;
      this.tries.set(job.key, n);
      this.settled(job.file.name);
    }
  }

  /** The number of photos that did not go, and what is said about them: gone as soon as the last of them went. */
  private settled(name?: string) {
    const left = [...this.tries.values()], over = left.filter(n => n >= 5).length;
    // Stopped by the studio, or the folder can't be read: that stays said.
    if (this.state.status === "paused" && this.state.error) { this.set({ failed: left.length }); return; }
    this.set({ failed: left.length, error: over ? `${over === 1 && name ? name : over === 1 ? "1 photo" : `${over} photos`} did not go after 5 tries.` : left.some(n => n > 0) ? "A photo could not be sent; it will be tried again." : null });
  }
  /** "Try again" for photos that were given up. */
  retryFailed() {
    for (const k of this.tries.keys()) this.tries.set(k, 0);
    this.set({ error: null });
    if (this.state.status === "running") this.tick();
  }

  /** Photos sent since the gallery was last asked. */
  private sinceAsked = 0;
  /**
   * The gallery adds what arrived and starts reading faces. Until it says so the photos count as not confirmed, and it
   * is asked again (never uploaded again; asking twice adds and charges nothing twice).
   */
  sync(): Promise<void> {
    if (this.syncing) return this.syncing;
    this.syncLater?.(); this.syncLater = null;
    const n = this.unconfirmed;
    this.sinceAsked = 0;
    this.set({ confirming: n > 0 });
    this.syncing = (async () => {
      const stop = new AbortController(), late = setTimeout(() => stop.abort(), 90_000);
      const r = await apiFetch(`${API}/live/${this.galleryId}/sync`, { method: "POST", headers: this.headers(), signal: stop.signal }).catch(() => null);
      const d = r?.ok ? (await r.json().catch(() => null)) as { added?: number; unread?: boolean } | null : null;
      clearTimeout(late);
      const sure = !!d && typeof d.added === "number" && !d.unread;
      if (sure) { this.unconfirmed = Math.max(0, this.unconfirmed - n); this.syncTries = 0; }
      rememberSync(this.galleryId, this.unconfirmed);
      // The gallery is gone: nothing to ask any more.
      if (r?.status === 404) { this.unconfirmed = 0; rememberSync(this.galleryId, 0); }
      this.set({ unconfirmed: this.unconfirmed, unsure: !sure && this.unconfirmed > 0, confirming: false });
      this.syncing = null;
      if (!this.unconfirmed) return;
      // New photos came while it was asked: soon. Not confirmed: after a longer wait each time, ten times.
      const wait = sure ? 3_000 : this.syncTries < 10 ? Math.min(120_000, 5_000 * 2 ** this.syncTries++) : 0;
      if (wait) this.syncLater = later(() => { this.syncLater = null; void this.sync(); }, wait);
    })();
    return this.syncing;
  }
  /** After the page was closed or loaded again: the gallery is asked about the photos it did not confirm. */
  carryOn(n: number) { if (this.unconfirmed || this.syncing || !(n > 0)) return; this.unconfirmed = n; this.set({ unconfirmed: n }); void this.sync(); }
  /** "Try now" on that line. */
  syncNow() { this.syncTries = 0; void this.sync(); }
}

/** Galleries that did not confirm their photos yet, kept in this browser so a closed page does not forget them. */
const OPEN_KEY = "sp_live_pc_open";
type OpenSyncs = Record<string, { n: number; who: string }>;
function openSyncs(): OpenSyncs { try { return (JSON.parse(localStorage.getItem(OPEN_KEY) || "{}") ?? {}) as OpenSyncs; } catch { return {}; } }
function rememberSync(galleryId: string, n: number) {
  try {
    const all = openSyncs(), me = who;
    if (n && me) all[galleryId] = { n, who: me }; else delete all[galleryId];
    localStorage.setItem(OPEN_KEY, JSON.stringify(all));
  } catch { /* only this page remembers */ }
}

const senders = new Map<string, Sender>();
export function computerSender(galleryId: string) {
  let s = senders.get(galleryId);
  if (!s) { s = new Sender(galleryId); senders.set(galleryId, s); }
  return s;
}
/** A gallery whose computer sender is running (to warn before the page is closed). */
export const anySending = () => [...senders.values()].some(s => s.state.status === "running");

/** Which events this page sends to now, and which it just ended. */
const sendingFns = new Set<(s: { on: string[]; ended: string[] }) => void>();
const sendingNow = () => ({ on: [...senders].filter(([, s]) => s.state.status === "running").map(([id]) => id), ended: [...senders].filter(([, s]) => s.state.status === "stopped").map(([id]) => id) });
function tellSending() { const s = sendingNow(); sendingFns.forEach(f => f(s)); }
export function onSending(fn: (s: { on: string[]; ended: string[] }) => void) { sendingFns.add(fn); fn(sendingNow()); return () => { sendingFns.delete(fn); }; }

/** Folders that were sending before the page was refreshed or closed and need the person's click to go on. */
let waiting: Kept[] = [];
const waitingFns = new Set<(w: Kept[]) => void>();
const setWaiting = (w: Kept[]) => { waiting = w; waitingFns.forEach(f => f(w)); };
const dropWaiting = (galleryId: string) => { if (waiting.some(k => k.galleryId === galleryId)) setWaiting(waiting.filter(k => k.galleryId !== galleryId)); };
export function onLiveWaiting(fn: (w: Kept[]) => void) { waitingFns.add(fn); fn(waiting); return () => { waitingFns.delete(fn); }; }
/** "Stop" on that line: this event is not offered again. */
export async function endKept(k: Kept) {
  dropWaiting(k.galleryId);
  const s = computerSender(k.galleryId);
  if (s.state.status !== "running") await s.stop();
}

let looked = false;
/** Once per page load: go on with what was sending. Tells which events go on by themselves. */
export async function goOnAfterRefresh(me: string | null): Promise<Kept[]> {
  who = me;
  if (looked || !me || !computerLiveSupported()) return [];
  looked = true;
  for (const [id, o] of Object.entries(openSyncs())) if (o?.who === me) computerSender(id).carryOn(o.n);
  const on: Kept[] = [];
  for (const k of await keptLive()) {
    if (Date.now() - k.alive > KEEP_MS) { void forgetLive(k.galleryId); continue; }
    if (k.who !== me) continue;
    const r = await computerSender(k.galleryId).goOn(k);
    if (r === "on") on.push(k);
    if (r === "ask") setWaiting([...waiting, k]);
  }
  return on;
}
