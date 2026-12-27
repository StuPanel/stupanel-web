/**
 * Saving photos of a delivery on the client's own phone or computer. Each photo is fetched straight from Google,
 * so nothing passes our server and a lost connection only repeats the photo it was on.
 *  • a few  → iPhone: the share sheet ("Save Images"); Android and computers: normal downloads
 *  • many   → Chrome / Edge on a computer: straight into a folder the person picks, photos already there are skipped
 *             anything else: ZIP files of a size the device can handle, one after another
 */
import { originalOf, picOf, type DeliveryFile } from "@/lib/delivery";
import { ZipStore } from "@/lib/zip-store";

export type Size = "phone" | "full";
/** Long side of a "phone size" photo, and about how big one is (measured on studio photos, 27-DEC-2026). */
const PHONE_PX = 3000;
const PHONE_BYTES = 550_000;
export const sizeOfPhotos = (list: DeliveryFile[], size: Size) => list.reduce((s, f) => s + (size === "full" ? f.size : Math.min(f.size || PHONE_BYTES, PHONE_BYTES)), 0);

// ─── The device ──────────────────────────────────────────────────────────────

const browser = () => typeof window !== "undefined";
/** iPhone and iPad: photos reach the gallery only through the share sheet; a download lands in Files. */
export const isApplePhone = () => browser() && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
/** A phone or tablet (a laptop with a touch screen is a computer). */
export const isTouch = () => browser() && (window.matchMedia("(pointer: coarse)").matches || isApplePhone() || /Android/.test(navigator.userAgent));
export const canPickFolder = () => browser() && "showDirectoryPicker" in window && !isTouch();
const PROBE = () => new File([""], "x.jpg", { type: "image/jpeg" });
export const canShareFiles = () => browser() && !!navigator.canShare?.({ files: [PROBE()] });
/** Up to this many photos are handed over one by one; more go into a folder or a ZIP. */
export const FEW = 20;
const FEW_BYTES = 200 * 1024 ** 2;
export const isFew = (list: DeliveryFile[], size: Size) => list.length <= FEW && sizeOfPhotos(list, size) <= FEW_BYTES;

// ─── One photo ───────────────────────────────────────────────────────────────

export class Stopped extends Error { constructor() { super("stopped"); } }
/** Google gave something else than the photo (a file kind it does not hand out this way): trying again will not help. */
export class NotThis extends Error { constructor() { super("not this file"); } }

const wait = (ms: number, signal?: AbortSignal) => new Promise<void>((ok, no) => {
  if (signal?.aborted) return no(new Stopped());
  const t = setTimeout(() => { signal?.removeEventListener("abort", off); ok(); }, ms);
  const off = () => { clearTimeout(t); no(new Stopped()); };
  signal?.addEventListener("abort", off, { once: true });
});
/** Waits for the internet to come back. */
async function online(signal?: AbortSignal) {
  while (typeof navigator !== "undefined" && navigator.onLine === false) await wait(1000, signal);
}

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };
/** One photo from Google, tried again when the connection breaks or Google says "slow down". */
export async function getPhoto(f: DeliveryFile, size: Size, opts: { signal?: AbortSignal; onTrouble?: (offline: boolean) => void } = {}): Promise<{ blob: Blob; name: string }> {
  let wrong = 0;
  for (let n = 0; ; n++) {
    if (navigator.onLine === false) opts.onTrouble?.(true);
    await online(opts.signal);
    if (opts.signal?.aborted) throw new Stopped();
    const cut = new AbortController();
    const stop = () => cut.abort();
    opts.signal?.addEventListener("abort", stop, { once: true });
    const late = setTimeout(stop, 120_000);
    try {
      const r = await fetch(size === "full" ? originalOf(f.id) : picOf(f.id, PHONE_PX), { referrerPolicy: "no-referrer", credentials: "omit", cache: n ? "reload" : "default", signal: cut.signal });
      if (r.status === 404 || r.status === 403 || r.status === 400) { if (++wrong >= 2) throw new NotThis(); throw new Error(String(r.status)); }
      if (!r.ok) throw new Error(String(r.status));
      const blob = await r.blob();
      if (size === "full") {
        // Whole and untouched, or not at all: Google can answer with a small picture instead of the file.
        if (f.size && blob.size !== f.size) { if (++wrong >= 2) throw new NotThis(); throw new Error("size"); }
        return { blob: new Blob([blob], { type: f.type }), name: f.name };
      }
      if (!blob.type.startsWith("image/") || !blob.size) throw new Error("kind");
      return { blob, name: `${f.name.replace(/\.[^.]+$/, "")}.${EXT[blob.type] ?? "jpg"}` };
    } catch (e) {
      if (opts.signal?.aborted) throw new Stopped();
      if (e instanceof NotThis || n >= 7) throw e;
      opts.onTrouble?.(navigator.onLine === false);
      await wait(Math.min(30_000, 800 * 2 ** n) + Math.random() * 400, opts.signal);
    } finally {
      clearTimeout(late); opts.signal?.removeEventListener("abort", stop);
    }
  }
}

/** Runs `job` over the list, a few at a time, in order of starting. */
async function lanes<T>(list: T[], n: number, job: (x: T) => Promise<void>) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (i < list.length) await job(list[i++]); }));
}

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  // A phone copies a big file slowly: let go of it late.
  setTimeout(() => URL.revokeObjectURL(url), 10 * 60_000);
}

// ─── A few photos ────────────────────────────────────────────────────────────

const unused = (name: string, used: Set<string>) => {
  const dot = name.lastIndexOf("."), a = dot > 0 ? name.slice(0, dot) : name, b = dot > 0 ? name.slice(dot) : "";
  let out = name;
  for (let n = 2; used.has(out.toLowerCase()); n++) out = `${a} (${n})${b}`;
  used.add(out.toLowerCase());
  return out;
};

/** Fetches a few photos; the caller hands them over with `giveFew` (an iPhone needs a tap at that moment). */
export async function fetchFew(list: DeliveryFile[], size: Size, onDone: (n: number) => void, signal: AbortSignal): Promise<{ files: File[]; missed: DeliveryFile[] }> {
  const got = new Map<string, File>(), missed: DeliveryFile[] = [], used = new Set<string>();
  await lanes(list, 4, async f => {
    try { const { blob, name } = await getPhoto(f, size, { signal }); got.set(f.id, new File([blob], unused(name, used), { type: blob.type })); }
    catch (e) { if (e instanceof Stopped) throw e; missed.push(f); }
    onDone(got.size + missed.length);
  });
  return { files: list.map(f => got.get(f.id)).filter((f): f is File => !!f), missed };
}
/** "tap" = the phone wants a fresh tap first; "closed" = the person closed the share sheet. */
export async function giveFew(files: File[]): Promise<"saved" | "tap" | "closed"> {
  if (isApplePhone() && navigator.canShare?.({ files })) {
    try { await navigator.share({ files }); return "saved"; }
    catch (e) { return (e as Error)?.name === "AbortError" ? "closed" : "tap"; }
  }
  for (const f of files) { download(f, f.name); if (files.length > 1) await new Promise(ok => setTimeout(ok, 350)); }
  return "saved";
}

// ─── Many photos ─────────────────────────────────────────────────────────────

const clean = (s: string) => s.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-").replace(/[. ]+$/, "").trim().slice(0, 90) || "Photos";
export const folderNameFor = (program: string) => clean(program.replace(/&/g, "and"));

export type Progress = { done: number; total: number; bytes: number; allBytes: number; missed: DeliveryFile[]; note: "" | "offline" | "slow"; now: string };
type Say = (p: Progress) => void;
type Job = { f: DeliveryFile; dir: string; name: string };

/** Every photo with its folder and a name nobody else there has. The same every time, so going on finds what is there. */
function jobsOf(list: DeliveryFile[], size: Size): Job[] {
  const used = new Map<string, Set<string>>();
  return [...list].sort((a, b) => a.path.localeCompare(b.path) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id)).map(f => {
    const dir = f.path.split("/").filter(Boolean).map(clean).join("/");
    const set = used.get(dir) ?? new Set<string>(); used.set(dir, set);
    const name = size === "full" ? f.name : f.name.replace(/\.[^.]+$/, "") + (/png$/i.test(f.type) ? ".png" : ".jpg");
    return { f, dir, name: unused(clean(name), set) };
  });
}

/* Minimal File System Access types (not in every TypeScript lib yet). */
type FileH = { getFile(): Promise<File>; createWritable(): Promise<{ write(b: Blob): Promise<void>; close(): Promise<void>; abort?(): Promise<void> }> };
export type DirH = { name: string; getDirectoryHandle(n: string, o?: { create?: boolean }): Promise<DirH>; getFileHandle(n: string, o?: { create?: boolean }): Promise<FileH> };
export async function pickFolder(): Promise<DirH | null> {
  try { return await (window as unknown as { showDirectoryPicker(o: { mode: "readwrite"; id?: string }): Promise<DirH> }).showDirectoryPicker({ mode: "readwrite", id: "stupanel-delivery" }); }
  catch (e) { if ((e as Error)?.name === "AbortError") return null; throw e; }
}

/** The disk is full, or the folder is gone or not allowed any more: no use in going on by itself. */
export class CannotWrite extends Error { constructor(public full: boolean) { super("cannot write"); } }

/** Straight into a folder on the computer. A photo that is already there (and whole) is skipped. */
export async function saveToFolder(root: DirH, program: string, list: DeliveryFile[], size: Size, say: Say, signal: AbortSignal) {
  const top = await root.getDirectoryHandle(folderNameFor(program), { create: true }).catch(() => { throw new CannotWrite(false); });
  const dirs = new Map<string, Promise<DirH>>([["", Promise.resolve(top)]]);
  const dirFor = (path: string): Promise<DirH> => {
    const have = dirs.get(path); if (have) return have;
    const cut = path.lastIndexOf("/"), made = dirFor(cut < 0 ? "" : path.slice(0, cut)).then(d => d.getDirectoryHandle(path.slice(cut + 1), { create: true }));
    dirs.set(path, made); return made;
  };
  const jobs = jobsOf(list, size);
  const p: Progress = { done: 0, total: jobs.length, bytes: 0, allBytes: sizeOfPhotos(list, size), missed: [], note: "", now: "" };
  const about = (f: DeliveryFile) => sizeOfPhotos([f], size);
  await lanes(jobs, 5, async j => {
    if (signal.aborted) throw new Stopped();
    let dir: DirH;
    try { dir = await dirFor(j.dir); } catch { throw new CannotWrite(false); }
    const there = await dir.getFileHandle(j.name).then(h => h.getFile()).catch(() => null);
    if (!(there && there.size > 0 && (size === "phone" || there.size === j.f.size))) {
      try {
        const { blob } = await getPhoto(j.f, size, { signal, onTrouble: off => { p.note = off ? "offline" : "slow"; say({ ...p }); } });
        try {
          const w = await (await dir.getFileHandle(j.name, { create: true })).createWritable();
          await w.write(blob); await w.close();
        } catch (e) { throw new CannotWrite((e as Error)?.name === "QuotaExceededError"); }
        p.note = "";
      } catch (e) { if (e instanceof Stopped || e instanceof CannotWrite) throw e; p.missed.push(j.f); }
    }
    p.done++; p.bytes += about(j.f); p.now = j.dir.split("/").pop() ?? ""; say({ ...p, missed: [...p.missed] });
  });
}

/** How big one ZIP may get on this device. */
export const zipLimit = () => (isApplePhone() ? 150 : isTouch() ? 250 : 700) * 1024 ** 2;
export type ZipPart = { n: number; list: DeliveryFile[]; bytes: number; sign: string };
export function zipParts(list: DeliveryFile[], size: Size, limit = zipLimit()): ZipPart[] {
  const out: ZipPart[] = [];
  for (const { f } of jobsOf(list, size)) {
    const b = sizeOfPhotos([f], size), last = out[out.length - 1];
    if (last && last.bytes + b <= limit) { last.list.push(f); last.bytes += b; } else out.push({ n: out.length + 1, list: [f], bytes: b, sign: "" });
  }
  // The same photos give the same sign, so a part saved yesterday is known today — and not when the studio changed them.
  for (const p of out) p.sign = `${size}:${p.list.length}:${p.list[0].id.slice(-8)}:${p.list[p.list.length - 1].id.slice(-8)}`;
  return out;
}

/** Builds one ZIP and hands it to the browser's downloads. Returns the ZIP so it can be handed over again. */
export async function saveZipPart(part: ZipPart, all: DeliveryFile[], name: string, size: Size, say: Say, signal: AbortSignal): Promise<{ blob: Blob; missed: DeliveryFile[] }> {
  const mine = new Set(part.list.map(f => f.id));
  const jobs = jobsOf(all, size).filter(j => mine.has(j.f.id));
  const p: Progress = { done: 0, total: jobs.length, bytes: 0, allBytes: part.bytes, missed: [], note: "", now: "" };
  const zip = new ZipStore();
  let line: Promise<unknown> = Promise.resolve();
  await lanes(jobs, isTouch() ? 4 : 5, async j => {
    try {
      const { blob } = await getPhoto(j.f, size, { signal, onTrouble: off => { p.note = off ? "offline" : "slow"; say({ ...p }); } });
      // One at a time into the ZIP, whichever arrives first.
      await (line = line.catch(() => undefined).then(() => zip.add(j.dir ? `${j.dir}/${j.name}` : j.name, blob, j.f.taken ? new Date(j.f.taken) : undefined)));
      p.note = "";
    } catch (e) { if (e instanceof Stopped) throw e; p.missed.push(j.f); }
    p.done++; p.bytes += sizeOfPhotos([j.f], size); say({ ...p, missed: [...p.missed] });
  });
  if (signal.aborted) throw new Stopped();
  const blob = zip.done();
  if (p.missed.length < jobs.length) download(blob, name);
  return { blob, missed: p.missed };
}

/** Keeps the screen on while saving (a phone that goes to sleep stops). */
export async function stayAwake(): Promise<() => void> {
  type Lock = { release(): Promise<void> };
  const nav = navigator as unknown as { wakeLock?: { request(t: "screen"): Promise<Lock> } };
  let lock: Lock | null = null, over = false;
  const ask = async () => { if (!over && document.visibilityState === "visible") lock = await nav.wakeLock?.request("screen").catch(() => null) ?? null; };
  await ask();
  document.addEventListener("visibilitychange", ask);
  return () => { over = true; document.removeEventListener("visibilitychange", ask); void lock?.release().catch(() => undefined); };
}
