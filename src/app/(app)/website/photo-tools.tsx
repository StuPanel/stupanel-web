"use client";
/** Choosing, ordering and framing photos in the Website editor. */
import { useEffect, useRef, useState } from "react";
import { Check, Crop, ImagePlus, Loader2, Upload, X } from "lucide-react";
import { cropStyle, type SiteCrop } from "@/components/site/site-view";
import { cn } from "@/lib/utils";

export type Photo = { id: string; url: string; thumbUrl?: string | null; width: number; height: number; blur: string; sizeBytes?: number; /** Nothing on the website (draft or published) uses it since then */ unusedSince?: string | null };
export const small = (p: Photo) => p.thumbUrl || p.url;

/** No own cover: pick YouTube's cover or one of three moments from the film (about ¼, ½, ¾ in). */
export function FramePick({ vid, value, onPick, name, onAdjust, crop }: { vid: string; value: number; onPick: (n: number) => void; name: string; onAdjust: () => void; crop?: SiteCrop }) {
  const opts = [{ n: 0, label: "Cover" }, { n: 1, label: "Moment 1" }, { n: 2, label: "Moment 2" }, { n: 3, label: "Moment 3" }];
  return (
    <div role="group" aria-label={`Picture from ${name}`}>
      <p className="text-[13px] font-semibold text-[#4A4658] mb-1.5">No cover photo? Pick a picture from the film</p>
      <div className="grid grid-cols-4 gap-1.5 max-w-[420px]">
        {opts.map(o => {
          const on = value === o.n;
          return (
            <button key={o.n} type="button" aria-pressed={on} onClick={() => onPick(o.n)} aria-label={`${o.label} of ${name}`}
              className={`relative rounded-[9px] overflow-hidden border-2 transition-colors ${on ? "border-[#7D5CEF]" : "border-transparent hover:border-[#C9C3DA]"}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`https://i.ytimg.com/vi/${vid}/${o.n ? `mq${o.n}` : "mqdefault"}.jpg`} alt="" className="block w-full aspect-video object-cover" loading="lazy" style={on ? cropStyle(crop) : undefined} />
              <span className={`absolute inset-x-0 bottom-0 text-[12px] font-semibold py-0.5 text-center ${on ? "bg-[#7D5CEF] text-white" : "bg-black/55 text-white"}`}>{o.label}</span>
            </button>
          );
        })}
      </div>
      <button type="button" onClick={onAdjust} className="mt-1.5 h-8 px-3 rounded-full bg-[#F5F3FA] hover:bg-[#EEEBF4] text-[12px] font-semibold text-[#4A4658] inline-flex items-center gap-1.5"><Crop className="w-3.5 h-3.5" />Adjust this picture</button>
    </div>
  );
}

/** A picture from a YouTube film, as a Photo the Adjust window can open (1280 × 720). */
export const ytPhoto = (vid: string, n: number): Photo => ({ id: `yt-${vid}-${n}`, url: `https://i.ytimg.com/vi/${vid}/maxres${n || "default"}.jpg`, width: 1280, height: 720, blur: "" });

export const ytId = (v: string) => /(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([A-Za-z0-9_-]{11})/.exec(v || "")?.[1] ?? null;

/** A link that is not a YouTube film is not shown on the website: say so at the box. */
export const badFilm = (v: string) => (v.trim() && !ytId(v) ? <span className="text-[13px] text-[#8A5200]">This is not a link of a YouTube film, so it is not on the website yet.</span> : undefined);

export function Slot({ p, label, onPick, onClear, crop, onAdjust }: { p: Photo | undefined; label: string; onPick: () => void; onClear: () => void; crop?: SiteCrop; onAdjust?: () => void }) {
  return (
    <div className="relative w-[112px]">
      <button type="button" onClick={onPick} aria-label={p ? `Change ${label}` : `Choose ${label}`}
        className="w-[112px] h-[112px] rounded-[14px] overflow-hidden bg-[#F5F3FA] border border-dashed border-[#C9C3DA] hover:border-[#7D5CEF] flex items-center justify-center text-[#6B6680] transition-colors">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {p ? <img src={small(p)} alt="" className="w-full h-full object-cover" style={{ backgroundImage: `url(${p.blur})`, backgroundSize: "cover", ...cropStyle(crop) }} /> : <ImagePlus className="w-6 h-6" />}
      </button>
      {p && <button type="button" onClick={onClear} aria-label={`Remove ${label}`} className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-[#17151F] text-white flex items-center justify-center"><X className="w-3.5 h-3.5" /></button>}
      <p className="text-xs text-[#6B6680] mt-1.5 text-center">{label}</p>
      {p && onAdjust && <button type="button" onClick={onAdjust} className="mt-1 w-full h-8 rounded-full bg-[#F5F3FA] hover:bg-[#EEEBF4] text-xs font-semibold text-[#4A4658] inline-flex items-center justify-center gap-1"><Crop className="w-3.5 h-3.5" />Adjust</button>}
    </div>
  );
}

/** Move and zoom a photo inside the shape it has on the website. Nothing is cut from the photo itself. */
/** One device's photos for the first screen: small pictures in the frame's own shape, each opening its own Adjust. */
export function ScreenPhotos({ icon, title, shape, ratio, photos, crop, first, empty, onChoose, onClear, onAdjust, onOrder }: {
  icon: React.ReactNode; title: string; shape: string; ratio: number; photos: Photo[]; crop: (id: string, i: number) => { x: number; y: number; z: number } | undefined;
  /** Mark the first photo as the one shown first */ first?: boolean; empty: string; onChoose: () => void; onClear: () => void; onAdjust: (id: string, i: number) => void; /** The photos in their new order, after a drag */ onOrder: (ids: string[]) => void;
}) {
  // Drag to reorder: with a mouse, press and move; with a finger, hold a moment first (so the page can still be scrolled).
  const box = useRef<HTMLDivElement>(null);
  const [order, setOrder] = useState<string[] | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const st = useRef({ id: "", x: 0, y: 0, timer: 0, active: false, skipClick: false, order: [] as string[] });
  const ids = photos.map(p => p.id);
  const idsKey = ids.join();
  const begin = () => {
    const s = st.current;
    s.active = true; s.order = idsKey ? idsKey.split(",") : [];
    setOrder(s.order); setDragId(s.id);
    try { navigator.vibrate?.(12); } catch { /* not allowed */ }
  };
  const over = (x: number, y: number) => {
    const s = st.current;
    const el = document.elementFromPoint(x, y)?.closest("[data-pid]");
    const to = el?.getAttribute("data-pid");
    if (!el || !to || to === s.id || !box.current?.contains(el)) return;
    const next = [...s.order];
    const from = next.indexOf(s.id), at = next.indexOf(to);
    if (from < 0 || at < 0) return;
    next.splice(from, 1); next.splice(at, 0, s.id);
    s.order = next; setOrder(next);
  };
  const finish = () => {
    const s = st.current;
    window.clearTimeout(s.timer);
    if (!s.active) return;
    s.active = false; s.skipClick = true;
    window.setTimeout(() => { s.skipClick = false; }, 350);
    setOrder(null); setDragId(null);
    if (s.order.join() !== idsKey) onOrder(s.order);
  };
  const finishRef = useRef(finish); const overRef = useRef(over); const beginRef = useRef(begin);
  useEffect(() => { finishRef.current = finish; overRef.current = over; beginRef.current = begin; });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    // Not passive: once a drag has started the page must not scroll under the finger.
    const move = (e: TouchEvent) => {
      const s = st.current, t = e.touches[0];
      if (!t) return;
      if (s.active) { e.preventDefault(); overRef.current(t.clientX, t.clientY); }
      else if (Math.hypot(t.clientX - s.x, t.clientY - s.y) > 10) window.clearTimeout(s.timer);
    };
    el.addEventListener("touchmove", move, { passive: false });
    return () => el.removeEventListener("touchmove", move);
  }, [idsKey]);
  const mouseDown = (id: string, e: React.MouseEvent) => {
    if (e.button !== 0) return;
    const s = st.current; s.id = id; s.x = e.clientX; s.y = e.clientY;
    const move = (ev: MouseEvent) => {
      if (!s.active && Math.hypot(ev.clientX - s.x, ev.clientY - s.y) > 6) beginRef.current();
      if (s.active) { ev.preventDefault(); overRef.current(ev.clientX, ev.clientY); }
    };
    const up = () => { window.removeEventListener("mousemove", move); window.removeEventListener("mouseup", up); finishRef.current(); };
    window.addEventListener("mousemove", move); window.addEventListener("mouseup", up);
  };
  const touchStart = (id: string, e: React.TouchEvent) => {
    const s = st.current, t = e.touches[0];
    s.id = id; s.x = t.clientX; s.y = t.clientY;
    window.clearTimeout(s.timer);
    s.timer = window.setTimeout(() => beginRef.current(), 260);
  };
  const shown = order ? order.map(id => photos.find(p => p.id === id)).filter((p): p is Photo => !!p) : photos;
  return (
    <div className="rounded-[16px] border border-[#E7E3F1] bg-[#FBFAFE] p-3.5">
      <div className="flex items-center gap-2">
        <span className="w-8 h-8 rounded-full bg-[#EEE9FB] text-[#6143CF] flex items-center justify-center">{icon}</span>
        <div className="min-w-0">
          <div className="text-sm font-semibold text-[#1F1B2E]">{title}</div>
          <div className="text-xs text-[#6B6680]">{shape}{photos.length ? `, ${photos.length} chosen` : ""}</div>
        </div>
      </div>
      {photos.length > 0 ? (
        <>
          <div ref={box} className="flex gap-2.5 mt-3.5 flex-wrap select-none">
            {shown.map((p, i) => {
              const k = crop(p.id, ids.indexOf(p.id));
              return (
                <div key={p.id} data-pid={p.id} className="relative" style={{ aspectRatio: String(ratio), height: 76 }}>
                <button type="button" aria-label={`Photo ${i + 1}: tap to adjust, drag to change the order`}
                  onClick={() => { if (st.current.skipClick) return; onAdjust(p.id, ids.indexOf(p.id)); }}
                  onMouseDown={e => mouseDown(p.id, e)} onTouchStart={e => touchStart(p.id, e)} onTouchEnd={() => finishRef.current()} onTouchCancel={() => finishRef.current()}
                  onContextMenu={e => e.preventDefault()} onDragStart={e => e.preventDefault()}
                  className={cn("relative rounded-[10px] overflow-hidden bg-[#F1EEF8] outline-none transition-[transform,box-shadow,opacity] duration-200 hover:ring-2 hover:ring-[#7D5CEF] focus-visible:ring-2 focus-visible:ring-[#7D5CEF]", "w-full h-full", dragId === p.id ? "ring-2 ring-[#7D5CEF] scale-105 shadow-lg opacity-80 z-10 cursor-grabbing" : "cursor-grab")}
                  style={{ WebkitTouchCallout: "none" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={small(p)} alt="" loading="lazy" draggable={false} className="w-full h-full object-cover pointer-events-none" style={k ? { objectPosition: `${k.x}% ${k.y}%`, transformOrigin: `${k.x}% ${k.y}%`, scale: k.z > 1 ? String(k.z) : undefined } : undefined} />
                  <span className="absolute left-1 top-1 min-w-5 h-5 px-1 rounded-full bg-white/90 text-[12px] font-bold text-[#4A4658] flex items-center justify-center">{first && i === 0 ? "First" : i + 1}</span>
                  <span className="absolute right-1 bottom-1 w-6 h-6 rounded-full bg-black/60 text-white flex items-center justify-center"><Crop className="w-3 h-3" /></span>
                </button>
                {!dragId && <button type="button" onClick={() => onOrder(ids.filter(id => id !== p.id))} aria-label={`Remove photo ${i + 1}`}
                  className="group/rm absolute -right-3 -top-3 z-10 w-10 h-10 flex items-center justify-center"><span className="w-7 h-7 rounded-full bg-white border border-[#E4E0EC] shadow text-[#4A4658] group-hover/rm:bg-[#FDECEC] group-hover/rm:text-[#C0392B] flex items-center justify-center"><X className="w-3.5 h-3.5" /></span></button>}
                </div>
              );
            })}
          </div>
          <p className="text-xs text-[#6B6680] mt-2">Tap a photo to move or zoom it inside the frame.{photos.length > 1 ? " To change the order, hold a photo and drag it." : ""} The cross removes a photo from here.</p>
        </>
      ) : <p className="text-[13px] text-[#6B6680] mt-3">{empty}</p>}
      <div className="flex gap-2 mt-3 flex-wrap">
        <button type="button" onClick={onChoose} className="we-btn plain sm"><ImagePlus className="w-4 h-4" />{photos.length ? "Change photos" : "Choose photos"}</button>
        {photos.length > 0 && <button type="button" onClick={onClear} className="we-btn quiet sm">Clear</button>}
      </div>
    </div>
  );
}

export function PhotoPicker({ photos, title, multi, max, value, done, onClose, onUpload, uploading, first, note }: {
  /** What could not be uploaded, and trying that again; photos that came then are chosen too. */ note?: (add: (p: Photo[]) => void) => React.ReactNode;
  /** Photos to list before the others (an album's own photos when choosing its cover) */ first?: string[];
  photos: Photo[]; title: string; multi: boolean; max: number; value: string[]; done: (ids: string[]) => void; onClose: () => void;
  /** Add photos from the computer or phone right here; they also land in All photos. */
  onUpload: (files: FileList | null) => Promise<Photo[]>; uploading: { done: number; total: number } | null;
}) {
  const file = useRef<HTMLInputElement>(null);
  // Photos already in this place come first (in their order), then the rest, newest first.
  const lead = [...new Set([...value, ...(first ?? [])])];
  const shown = [...lead.map(id => photos.find(p => p.id === id)).filter((p): p is Photo => !!p), ...photos.filter(p => !lead.includes(p.id))];
  const add = async (files: FileList | null) => {
    const wait = onUpload(files);
    if (file.current) file.current.value = "";
    chose(await wait);
  };
  const chose = (added: Photo[]) => {
    if (!added.length) return;
    if (!multi) { done([added[0].id]); onClose(); return; }
    setSel(s => [...s, ...added.map(p => p.id)].slice(0, max));
  };
  const [sel, setSel] = useState<string[]>(value.filter(id => photos.some(p => p.id === id)));
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  const tap = (id: string) => {
    if (!multi) { done([id]); onClose(); return; }
    setSel(s => (s.includes(id) ? s.filter(x => x !== id) : s.length >= max ? s : [...s, id]));
  };
  return (
    <>
      <div className="sp-backdrop z-[65]" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label={title} className="fixed z-[70] inset-x-0 bottom-0 sm:inset-0 sm:m-auto sm:max-w-[640px] sm:h-fit max-h-[86dvh] bg-white rounded-t-[24px] sm:rounded-[24px] flex flex-col shadow-2xl">
        <div className="flex items-center gap-3 px-5 pt-5 pb-3">
          <div className="flex-1 min-w-0">
            <h2 className="text-[18px] font-extrabold text-[#17151F] truncate">{title}</h2>
            {multi && <p className="text-[13px] text-[#6B6680]">{sel.length} chosen (up to {max}). The order you tap is the order shown.</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="w-9 h-9 flex items-center justify-center rounded-full bg-[#F5F3FA] text-[#6B6680]"><X className="w-4 h-4" /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 pb-4">
          <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" multiple={multi} hidden onChange={e => add(e.target.files)} />
          {note?.(chose)}
          {<div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              <button type="button" disabled={!!uploading} onClick={() => file.current?.click()}
                className="aspect-square rounded-[12px] border border-dashed border-[#7D5CEF] bg-[#F5F3FA] text-[#7D5CEF] flex flex-col items-center justify-center gap-1 text-xs font-semibold text-center px-1">
                {uploading ? <><Loader2 className="w-5 h-5 animate-spin" />{uploading.done} of {uploading.total}</> : <><Upload className="w-5 h-5" />Upload from this device</>}
              </button>
              {shown.map(p => {
                const n = sel.indexOf(p.id);
                return (
                  <button key={p.id} type="button" onClick={() => tap(p.id)} aria-pressed={n >= 0} aria-label={n >= 0 ? "Chosen photo" : "Choose this photo"}
                    className={cn("relative aspect-square rounded-[12px] overflow-hidden border-[3px] bg-[#F1EEF8] flex items-center justify-center p-1", n >= 0 ? "border-[#7D5CEF]" : "border-transparent")}>
                    {/* The whole photo in its own shape, so wide and tall ones are easy to tell apart. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={small(p)} alt="" loading="lazy" className="max-w-full max-h-full rounded-[6px] object-contain" style={{ aspectRatio: `${p.width} / ${p.height}` }} />
                    <span className="absolute left-1 bottom-1 px-1.5 h-5 rounded-full bg-white/90 text-[12px] font-bold text-[#4A4658] flex items-center">{p.width > p.height * 1.1 ? "Wide" : p.height > p.width * 1.1 ? "Tall" : "Square"}</span>
                    {n >= 0 && <span className="absolute top-1 right-1 min-w-6 h-6 px-1 rounded-full bg-[#7D5CEF] text-white text-xs font-bold flex items-center justify-center">{multi ? n + 1 : <Check className="w-3.5 h-3.5" />}</span>}
                  </button>
                );
              })}
            </div>}
        </div>
        {multi && (
          <div className="px-5 py-4 border-t border-[#EEEBF4]">
            <button type="button" onClick={() => { done(sel); onClose(); }} className="w-full h-11 rounded-full bg-[#7D5CEF] hover:bg-[#6143CF] text-white text-sm font-semibold">Use {sel.length} photo{sel.length === 1 ? "" : "s"}</button>
          </div>
        )}
      </div>
    </>
  );
}
