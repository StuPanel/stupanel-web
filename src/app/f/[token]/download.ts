import type { FacePhoto } from "@/lib/face";

/**
 * Saving photos on the guest page: files are read piece by piece, so the page always knows how far it is.
 * An original file comes straight from Google (`direct`, byte for byte the camera's file), so any number of guests can
 * save at the same time without waiting for StuPanel's server. If that fails, StuPanel's own link is the second way.
 */

/** No bytes for this long = this try is stuck; the next one starts. */
const STUCK = 25_000;
export const aborted = (e: unknown) => (e as Error)?.name === "AbortError";
const stopError = () => new DOMException("Stopped", "AbortError");

/** Waits, but stops at once when the download is cancelled. */
export function pause(ms: number, signal: AbortSignal) {
  return new Promise<void>((ok, no) => {
    if (signal.aborted) return no(stopError());
    const stop = () => { clearTimeout(t); no(stopError()); };
    const t = setTimeout(() => { signal.removeEventListener("abort", stop); ok(); }, ms);
    signal.addEventListener("abort", stop, { once: true });
  });
}
/** No internet: wait for it to come back (up to a minute) instead of failing at once. */
async function online(signal: AbortSignal) {
  for (let i = 0; i < 60 && typeof navigator !== "undefined" && navigator.onLine === false; i++) await pause(1000, signal);
}

const TYPES: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", heic: "image/heic", heif: "image/heic" };
/** The saved file's name and type: the camera's own for an original, a JPG for the smaller and watermarked files. */
function named(p: FacePhoto, body: Blob[], i: number) {
  const base = (p.fileName || `photo-${i + 1}`).replace(/\.[^.]+$/, "");
  const ext = (p.direct && /\.(jpe?g|png|webp|heic|heif)$/i.exec(p.fileName || "")?.[1]?.toLowerCase()) || "jpg";
  return new File(body, (p.direct && ext !== "jpg") || /\.jpe?g$/i.test(p.fileName || "") ? p.fileName! : `${base}.${ext}`, { type: TYPES[ext] });
}

async function once(url: string, signal: AbortSignal, onBytes: (got: number, of: number) => void) {
  const ctl = new AbortController();
  const stop = () => ctl.abort();
  signal.addEventListener("abort", stop, { once: true });
  let timer = setTimeout(stop, STUCK);
  try {
    const r = await fetch(url, { signal: ctl.signal, referrerPolicy: "no-referrer" });
    if (!r.ok) throw new Error(String(r.status));
    const of = Number(r.headers.get("content-length")) || 0;
    if (!r.body) { const b = await r.blob(); onBytes(b.size, b.size); return [b]; }
    const reader = r.body.getReader();
    const parts: Blob[] = [];
    let got = 0;
    let hold: Uint8Array<ArrayBuffer>[] = [], held = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      clearTimeout(timer); timer = setTimeout(stop, STUCK);
      got += value.length; hold.push(value); held += value.length;
      // Handed to the browser every megabyte, so big files do not pile up in the page's memory.
      if (held > 1_000_000) { parts.push(new Blob(hold)); hold = []; held = 0; }
      onBytes(got, of);
    }
    if (held) parts.push(new Blob(hold));
    if (!got || (of && got < of)) throw new Error("short");
    return parts;
  } finally { clearTimeout(timer); signal.removeEventListener("abort", stop); }
}

/** One photo as a file; null when it could not be had after several tries. Throws only when cancelled. */
export async function getPhoto(p: FacePhoto, i: number, signal: AbortSignal, onBytes: (got: number, of: number) => void): Promise<File | null> {
  const own = p.file as string;
  const ways = p.direct ? [p.direct, p.direct, own, own] : [own, own, own];
  for (let n = 0; n < ways.length; n++) {
    if (n) await pause(600 * n, signal);
    await online(signal);
    if (signal.aborted) throw stopError();
    try { return named(p, await once(ways[n], signal, onBytes), i); }
    catch { if (signal.aborted) throw stopError(); onBytes(0, 0); }
  }
  return null;
}

/** "7.4 MB", "74 MB". */
export const mb = (n: number) => { const m = n / 1e6; return `${m < 10 ? m.toFixed(1) : Math.round(m)} MB`; };
