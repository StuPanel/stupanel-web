"use client";

/**
 * One print export from the first page to the last: what is really saved is counted, it can be stopped at any moment,
 * and it goes on from where it was. It works on its own copy of the pages: the saved ones, whatever is changed later.
 */
import { albumApi, type DriveExport } from "./api";
import { drawSpread, pageName, toJpeg, type ExportOptions } from "./export";
import { sizeOf, type APhoto, type Spread } from "./types";

type Writable = { write: (b: Blob) => Promise<void>; close: () => Promise<void> };
export type DirHandle = { getFileHandle: (n: string, o: { create: boolean }) => Promise<{ createWritable: () => Promise<Writable> }> };
export type Folder = { id: string; url: string; email: string };
type Pdf = { addPage: (f: number[], o: "landscape") => unknown; addImage: (...a: unknown[]) => unknown; output: (k: "blob") => Blob };
export type Job = {
  albumId: string; title: string; spreads: Spread[]; byId: Map<string, APhoto>; o: ExportOptions; kind: "jpeg" | "pdf";
  /** Where it goes: a Drive folder, a folder on this computer, or (none of both) the browser's downloads. */ folder?: Folder; dir?: DirHandle | null; pdf?: Pdf | null;
  /** Pages still to do. */ todo: number[]; /** Photos that could not be read, by page. */ grey: Map<number, number>;
  /** The PDF itself is saved. */ pdfSaved: boolean;
  /** A file on its way to Google: after a cut it goes on from there instead of being sent twice. */ sending?: { name: string; url: string; blob: Blob };
};
export const pagesSaved = (j: Job) => j.spreads.length - j.todo.length;
export const greyOf = (j: Job) => [...j.grey.values()].reduce((a, b) => a + b, 0);
const pdfName = (j: Job) => pageName(0, j.title).replace(/-01\.jpg$/, ".pdf");
/** The files a finished export has. */
export const filesOf = (j: Job) => (j.kind === "pdf" ? [pdfName(j)] : j.spreads.map((_, i) => pageName(i, j.title)));

export class Stopped extends Error { constructor() { super("Stopped"); } }
/** The answer, or Stopped the moment the person stops: a slow photo or upload never keeps them waiting. */
export function orStop<T>(p: Promise<T>, s: AbortSignal): Promise<T> {
  return new Promise((ok, no) => {
    const cut = () => no(new Stopped());
    if (s.aborted) { cut(); return; }
    s.addEventListener("abort", cut, { once: true });
    p.then(ok, no).finally(() => s.removeEventListener("abort", cut));
  });
}
const pause = (ms: number) => new Promise(r => setTimeout(r, ms));

/** How much Google has of a file it was sent: all, up to a byte, or the session is gone. */
async function sentSoFar(url: string, size: number, signal: AbortSignal): Promise<"all" | "gone" | number> {
  const r = await fetch(url, { method: "PUT", headers: { "Content-Range": `bytes */${size}` }, signal });
  if (r.ok) return "all";
  if (r.status === 308) { const had = r.headers.get("Range"); return had ? Number(had.split("-")[1]) + 1 : 0; }
  return "gone";
}
/** One file to Google: an upload session from our API, then the bytes straight from the browser. */
async function toDrive(j: Job, name: string, blob: Blob, signal: AbortSignal) {
  let last: unknown = null;
  for (let i = 0; i < 4; i++) {
    try {
      let from = 0;
      if (j.sending?.name === name) {
        const at = await sentSoFar(j.sending.url, j.sending.blob.size, signal);
        if (at === "all") { j.sending = undefined; return; }
        if (at === "gone") j.sending = undefined; else from = at;
      }
      if (j.sending?.name !== name) j.sending = { name, blob, url: (await albumApi.driveFile(j.albumId, j.folder!.id, name, blob.size, signal)).uploadUrl };
      const { blob: b, url } = j.sending;
      const r = await fetch(url, { method: "PUT", headers: { "Content-Type": b.type || "image/jpeg", ...(from ? { "Content-Range": `bytes ${from}-${b.size - 1}/${b.size}` } : {}) }, body: from ? b.slice(from) : b, signal });
      if (r.ok) { j.sending = undefined; return; }
      last = new Error(`Google Drive said ${r.status}`);
    } catch (e) {
      if (signal.aborted) throw new Stopped();
      last = e;
      // Our own server refused it (the folder is gone, Drive is full…): asking again does not help.
      const status = (e as { status?: number })?.status;
      if (status && status < 500) break;
    }
    await orStop(pause(700), signal);
  }
  throw new Error(`${name} could not be saved to Google Drive. ${(last as Error)?.message || "Check the internet."}`);
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
async function keep(j: Job, name: string, blob: Blob, signal: AbortSignal) {
  if (j.folder) return toDrive(j, name, blob, signal);
  if (j.dir) { const w = await (await j.dir.getFileHandle(name, { create: true })).createWritable(); await w.write(blob); await w.close(); return; }
  download(blob, name); await orStop(pause(400), signal);
}

/** Draws and saves what is still to do. Ends by itself when all is saved; throws Stopped or what went wrong, and can be called again. */
export async function runExport(j: Job, signal: AbortSignal, tell: (page: number) => void) {
  const z = sizeOf(j.o.size), edge = (j.o.bleedMm / 25.4) * 2, pw = z.w + edge, ph = z.h + edge;
  const canvas = document.createElement("canvas");
  try {
    if (j.kind === "pdf" && !j.pdf) {
      const { jsPDF } = await orStop(import("jspdf"), signal);
      j.pdf = new jsPDF({ orientation: "landscape", unit: "in", format: [pw, ph], compress: false }) as unknown as Pdf;
    }
    while (j.todo.length) {
      const i = j.todo[0], name = pageName(i, j.title);
      if (signal.aborted) throw new Stopped();
      tell(i);
      let blob = j.sending?.name === name ? j.sending.blob : null;
      if (!blob) {
        const r = await orStop(drawSpread(j.spreads[i], j.byId, { ...j.o, quality: 0.95 }, canvas), signal);
        j.grey.set(i, r.missing.length);
        blob = await orStop(toJpeg(r.canvas, j.pdf ? 0.92 : 0.95), signal);
      }
      if (j.pdf) {
        const bytes = new Uint8Array(await orStop(blob.arrayBuffer(), signal));
        if (i > 0) j.pdf.addPage([pw, ph], "landscape");
        j.pdf.addImage(bytes, "JPEG", 0, 0, pw, ph, undefined, "NONE");
      } else await orStop(keep(j, name, blob, signal), signal);
      j.todo.shift();
    }
    if (j.pdf && !j.pdfSaved) { await orStop(keep(j, pdfName(j), j.pdf.output("blob"), signal), signal); j.pdfSaved = true; }
  } finally { canvas.width = canvas.height = 1; }
}

/** Every file of a Drive export was sent: written down, and looked up in the folder. */
export async function finishExport(j: Job): Promise<DriveExport & { missing: string[] | null }> {
  const f = await albumApi.driveDone(j.albumId, j.folder!.id, j.spreads.length, { names: filesOf(j) });
  return { ...f, missing: Array.isArray(f.missing) ? f.missing : null };
}
/** Files that are not in the folder after all: to be made and sent again. */
export function sendAgain(j: Job, missing: string[]) {
  if (j.kind === "pdf") j.pdfSaved = false;
  else j.todo = j.spreads.map((_, i) => i).filter(i => missing.includes(pageName(i, j.title)));
}
