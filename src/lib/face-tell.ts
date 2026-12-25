/**
 * Photos added to a gallery that is already out: guests are not emailed by themselves, the studio is asked when the
 * upload is complete and the photos are read (Faisal 25-DEC-2026). This keeps which galleries to look at; the window is
 * components/face/tell-guests.tsx, on every page of the studio panel, so leaving the gallery while it uploads is fine.
 */
const KEY = "stupanel:face-tell";
const EVENT = "stupanel:face-tell";
/** How long a gallery is watched after the last sign of life (an upload, photos being read). */
const KEEP = 90_000;

type Watched = Record<string, number>;
const read = (): Watched => { try { return JSON.parse(sessionStorage.getItem(KEY) || "{}") as Watched; } catch { return {}; } };
const write = (w: Watched) => { try { sessionStorage.setItem(KEY, JSON.stringify(w)); } catch { /* private mode */ } };

/** Look at this gallery now, and go on until it is quiet. */
export function watchFace(id: string, forMs = KEEP) {
  const w = read(), fresh = !(w[id] > Date.now());
  w[id] = Math.max(w[id] ?? 0, Date.now() + forMs); write(w);
  if (fresh) window.dispatchEvent(new Event(EVENT)); // looked at already: the next round is enough
}
/** An upload whose photos go to a gallery: "/face-search/<id>/uploads/sync". */
export const faceOfPath = (path?: string) => /^\/face-search\/([\w-]+)\/uploads\/sync/.exec(path ?? "")?.[1] ?? null;
export function watched(): string[] {
  const w = read(), now = Date.now(), live = Object.keys(w).filter(id => w[id] > now);
  if (live.length !== Object.keys(w).length) write(Object.fromEntries(live.map(id => [id, w[id]])));
  return live;
}
export function unwatchFace(id: string) { const w = read(); delete w[id]; write(w); }
export function onWatch(fn: () => void) { window.addEventListener(EVENT, fn); return () => window.removeEventListener(EVENT, fn); }
