"use client";
/** Adding photos to the website: how many fit, what was added, and what did not go through (kept, to try only those again). */
import { useRef, useState } from "react";
import { AlertTriangle, RotateCw, X } from "lucide-react";
import { notify } from "@/components/feedback";
import { API_URL as API, apiFetch } from "@/lib/api";
import { newUuid } from "@/lib/new-uuid";
import { shrink } from "@/lib/shrink-photo";
import { isRec } from "@/lib/use-section";
import type { Photo } from "./photo-tools";

type Item = { id: string; file: File };
type Left = { /** No answer, or the server stumbled: worth another try */ retry: Item[]; /** Not a photo StuPanel can read */ bad: string[]; /** Did not fit */ over: number; limit: number };
const NOTHING: Left = { retry: [], bad: [], over: 0, limit: 0 };
const many = (n: number) => `${n} photo${n === 1 ? "" : "s"}`;
/** A slow line needs time for a big photo. */
const TOO_LONG = 180_000;
const readPhoto = (v: unknown): Photo | null => (isRec(v) && typeof v.id === "string" && typeof v.url === "string" ? v as unknown as Photo : null);

type Sent = { photo: Photo } | { full: number } | { bad: true } | { again: true };
/** `id` is ours: sent again after a lost answer, StuPanel gives the photo that is there already. */
async function sendOne(x: Item): Promise<Sent> {
  const stop = new AbortController(), late = setTimeout(() => stop.abort(), TOO_LONG);
  try {
    const fd = new FormData();
    fd.append("id", x.id);
    fd.append("file", await shrink(x.file), "photo.jpg");
    const r = await apiFetch(`${API}/site/photos`, { method: "POST", body: fd, signal: stop.signal }), d: unknown = await r.json().catch(() => null);
    const photo = r.ok ? readPhoto(d) : null;
    if (photo) return { photo };
    if (isRec(d) && d.code === "photos_full") return { full: Number(d.limit) || 0 };
    return [400, 413, 415, 422].includes(r.status) ? { bad: true } : { again: true };
  } catch { return { again: true }; }
  finally { clearTimeout(late); }
}

export function usePhotoUpload(site: {
  /** What the website has now, and how many it holds */ now: () => { ids: string[]; limit: number } | null;
  added: (p: Photo) => void; /** Asks StuPanel how many there are and how many fit */ look: () => Promise<void>;
}) {
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null);
  const [left, setLeft] = useState<Left>(NOTHING);
  const going = useRef(false);
  const room = () => { const s = site.now(); return s ? Math.max(0, s.limit - s.ids.length) : 0; };

  const run = async (items: Item[], bad: string[]): Promise<Photo[]> => {
    if (going.current || !site.now()) return [];
    going.current = true;
    const out: Left = { retry: [], bad: [...bad], over: 0, limit: site.now()!.limit }, added: Photo[] = [];
    setLeft(NOTHING);
    try {
      // It looks as if they do not fit: photos may have been removed elsewhere, or the plan changed.
      if (items.length > room()) await site.look();
      const list = items.slice(0, room());
      out.over = items.length - list.length; out.limit = site.now()!.limit;
      if (list.length) setBusy({ done: 0, total: list.length });
      for (let i = 0; i < list.length; i++) {
        const r = await sendOne(list[i]);
        if ("photo" in r) { added.push(r.photo); site.added(r.photo); }
        else if ("full" in r) { out.over += list.length - i; if (r.full) out.limit = r.full; await site.look(); break; }
        else if ("bad" in r) out.bad.push(list[i].file.name);
        else out.retry.push(list[i]);
        setBusy({ done: i + 1, total: list.length });
      }
    } finally { going.current = false; setBusy(null); setLeft(out); }
    if (added.length) notify(`${many(added.length)} added`);
    return added;
  };
  return {
    busy, left, clear: () => setLeft(NOTHING),
    /** New files. The ones that did not go through before stay waiting next to them. */
    send: (files: File[]) => {
      const pics = files.filter(f => f.type.startsWith("image/"));
      return files.length ? run([...left.retry, ...pics.map(file => ({ id: newUuid(), file }))], files.filter(f => !pics.includes(f)).map(f => f.name)) : Promise.resolve([]);
    },
    /** Only those that did not go through. */
    again: () => run(left.retry, []),
  };
}

/** What was not added and why; it stays until it is tried again or closed. */
export function UploadNote({ up, onAdded }: { up: ReturnType<typeof usePhotoUpload>; onAdded?: (p: Photo[]) => void }) {
  const { retry, bad, over, limit } = up.left;
  if (up.busy || !(retry.length + bad.length + over)) return null;
  return (
    <div role="alert" className="mb-3 rounded-[14px] bg-[#FFF6E5] text-[#5C3D00] px-4 py-3 flex flex-wrap items-center gap-x-3 gap-y-2.5">
      <AlertTriangle className="w-5 h-5 flex-none" aria-hidden />
      <div className="flex-1 basis-[200px] min-w-0 text-[13.5px] leading-5 grid gap-1">
        {retry.length > 0 && <p><b>{many(retry.length)} did not go through.</b> The others are safe.</p>}
        {over > 0 && <p><b>{many(over)} did not fit.</b> Your website holds {limit.toLocaleString("en-US")}. Remove some first.</p>}
        {bad.length > 0 && <p className="break-words"><b>Not a photo we can read:</b> {bad.slice(0, 3).join(", ")}{bad.length > 3 ? ` and ${bad.length - 3} more` : ""}. Use JPG, PNG or WebP.</p>}
      </div>
      {retry.length > 0 && <button type="button" onClick={async () => { const p = await up.again(); onAdded?.(p); }} className="h-10 px-4 rounded-full bg-white text-[13px] font-semibold inline-flex items-center gap-2"><RotateCw className="w-4 h-4" aria-hidden />Try {retry.length === 1 ? "it" : `these ${retry.length}`} again</button>}
      <button type="button" onClick={up.clear} aria-label="Close this note" className="w-10 h-10 rounded-full hover:bg-white/60 flex items-center justify-center"><X className="w-4 h-4" aria-hidden /></button>
    </div>
  );
}
