"use client";
/** Move and zoom a photo inside its frame (website photos, a team member's photo). Nothing is cut from the photo itself. */
import { useEffect, useRef, useState } from "react";
import { Minus, Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { cropStyle, type SiteCrop } from "@/components/site/site-view";

/** One frame the photo is shown in: its own shape and its own placing. */
export interface FrameView { key: string; label: string; ratio: number; round?: boolean; /** CSS border-radius for a special shape (an arch) */ shape?: string; value?: SiteCrop; /** Where on the website this frame is */ note?: string }

const CENTRE: SiteCrop = { x: 50, y: 50, z: 1 }, MAX = 3;
const between = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));

/**
 * The photo is placed once for each frame it is shown in: tabs switch between them and "Use this" saves all of them.
 * The photo follows the mouse or finger exactly; zoom with the slider, the wheel or two fingers, move with the arrow keys.
 */
export function FrameModal({ photo, title, views, inherit, onSave, onClose }: {
  photo: { url: string }; title: string; views: FrameView[];
  /** What a frame that was not placed yet shows, given what was moved in this window */ inherit?: (view: FrameView, moved: Record<string, SiteCrop>) => SiteCrop | undefined;
  /** `all`: every frame as it is seen now; `moved`: only the ones that were changed */ onSave: (all: Record<string, SiteCrop>, moved: Record<string, SiteCrop>) => void; onClose: () => void;
}) {
  const [moved, setMoved] = useState<Record<string, SiteCrop>>({});
  const [tab, setTab] = useState(views[0].key);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const view = views.find(x => x.key === tab) ?? views[0];
  const at = (x: FrameView, m: Record<string, SiteCrop>) => m[x.key] ?? inherit?.(x, m) ?? x.value ?? CENTRE;
  const v = at(view, moved);
  const setV = (f: (c: SiteCrop) => SiteCrop) => setMoved(m => ({ ...m, [view.key]: f(at(view, m)) }));
  const box = useRef<HTMLDivElement>(null);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const round1 = (n: number) => Math.round(between(n, 0, 100) * 10) / 10;

  /** Move by so many pixels of the frame. A side that already fits has nothing to move. */
  const shift = (c: SiteCrop, dx: number, dy: number): SiteCrop => {
    const r = box.current?.getBoundingClientRect();
    if (!r || !size) return c;
    const k = Math.max(r.width / size.w, r.height / size.h) * c.z, overX = size.w * k - r.width, overY = size.h * k - r.height;
    return { ...c, x: overX > 1 ? between(c.x - (dx / overX) * 100, 0, 100) : c.x, y: overY > 1 ? between(c.y - (dy / overY) * 100, 0, 100) : c.y };
  };
  const zoom = (z: number) => setV(c => ({ ...c, z: between(Math.round(z * 100) / 100, 1, MAX) }));
  const move = (e: React.PointerEvent) => {
    const f = fingers.current, was = f.get(e.pointerId);
    if (!was) return;
    const now = { x: e.clientX, y: e.clientY };
    if (f.size === 2) {
      const other = [...f.entries()].find(([id]) => id !== e.pointerId)![1], d0 = Math.hypot(was.x - other.x, was.y - other.y), d1 = Math.hypot(now.x - other.x, now.y - other.y);
      if (d0 > 10) setV(c => ({ ...shift(c, (now.x - was.x) / 2, (now.y - was.y) / 2), z: between(c.z * (d1 / d0), 1, MAX) }));
    } else if (f.size === 1) setV(c => shift(c, now.x - was.x, now.y - was.y));
    f.set(e.pointerId, now);
  };
  const lift = (e: React.PointerEvent) => { fingers.current.delete(e.pointerId); };
  const keys = (e: React.KeyboardEvent) => {
    const by = { ArrowLeft: [10, 0], ArrowRight: [-10, 0], ArrowUp: [0, 10], ArrowDown: [0, -10] }[e.key];
    if (by) { e.preventDefault(); setV(c => shift(c, by[0], by[1])); }
    if (e.key === "+" || e.key === "=") zoom(v.z + 0.1);
    if (e.key === "-") zoom(v.z - 0.1);
  };
  // The wheel zooms (not passive: the window behind must not scroll).
  const wheel = useRef<(e: WheelEvent) => void>(() => {});
  useEffect(() => { wheel.current = e => { e.preventDefault(); setV(c => ({ ...c, z: between(c.z * Math.exp(-e.deltaY / 500), 1, MAX) })); }; });
  useEffect(() => {
    const el = box.current, on = (e: WheelEvent) => wheel.current(e);
    el?.addEventListener("wheel", on, { passive: false });
    return () => el?.removeEventListener("wheel", on);
  }, [tab]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);

  const sized = (x: FrameView): React.CSSProperties => ({ aspectRatio: String(x.ratio), width: x.round ? "min(100%, 340px)" : x.ratio >= 1 ? "100%" : `min(100%, calc(min(420px, 46dvh) * ${x.ratio}))` });
  const clean = (c: SiteCrop): SiteCrop => ({ x: round1(c.x), y: round1(c.y), z: Math.round(c.z * 100) / 100 });
  const save = () => {
    const done = Object.fromEntries(Object.entries(moved).map(([k, c]) => [k, clean(c)]));
    onSave(Object.fromEntries(views.map(x => [x.key, clean(at(x, moved))])), done);
  };
  return (
    <>
      <div className="sp-backdrop z-[90]" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label={`Adjust: ${title}`} className="fixed z-[95] inset-x-0 bottom-0 sm:inset-0 sm:m-auto sm:max-w-[560px] sm:h-fit max-h-[94dvh] overflow-y-auto bg-white rounded-t-[24px] sm:rounded-[24px] shadow-2xl p-5">
        <div className="flex items-center gap-3 mb-4">
          <div className="flex-1 min-w-0">
            <h2 className="text-[18px] font-extrabold text-[#17151F] truncate">Adjust: {title}</h2>
            <p className="text-[13px] text-[#6B6680]">Drag to move it, slide to zoom.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="w-11 h-11 flex-shrink-0 flex items-center justify-center rounded-full bg-[#F5F3FA] text-[#6B6680]"><X className="w-4 h-4" /></button>
        </div>
        {views.length > 1 && (
          <div role="tablist" aria-label="Where the photo shows" className={cn("grid gap-1 p-1 mb-4 rounded-[18px] bg-[#F5F3FA]", views.length === 2 ? "grid-cols-2" : views.length === 3 ? "grid-cols-3" : "grid-cols-2")}>
            {views.map(x => {
              const on = x.key === view.key, w = x.ratio >= 1 ? 20 : 20 * x.ratio;
              return (
                <button key={x.key} type="button" role="tab" aria-selected={on} onClick={() => { fingers.current.clear(); setTab(x.key); }}
                  className={cn("min-h-11 px-2.5 py-1.5 rounded-[14px] text-[13px] leading-[17px] font-semibold transition-colors inline-flex items-center justify-center gap-2", views.length > 2 && "flex-col sm:flex-row gap-1 sm:gap-2", on ? "bg-white text-[#17151F] shadow-[0_1px_4px_rgba(23,21,31,.12)]" : "text-[#6B6680] hover:text-[#17151F]")}>
                  <span aria-hidden className={cn("flex-shrink-0 border-[1.5px] border-current", x.round ? "rounded-full" : "rounded-[3px]")} style={{ width: w, height: w / x.ratio }} />{x.label}
                </button>
              );
            })}
          </div>
        )}
        {/* As high as the tallest frame, so the window and its tabs stay where they are when the tab changes. */}
        <div className="grid items-center">
        {views.length > 1 && views.map(x => <div key={x.key} aria-hidden className="invisible mx-auto [grid-area:1/1]" style={sized(x)} />)}
        <div ref={box} key={view.key} tabIndex={0} role="application" aria-label="Photo in its frame. Arrow keys move it, plus and minus zoom." onKeyDown={keys}
          className={cn("relative mx-auto [grid-area:1/1] overflow-hidden bg-[#F5F3FA] touch-none cursor-grab active:cursor-grabbing select-none outline-none focus-visible:ring-4 focus-visible:ring-[#7D5CEF]/40", view.round ? "rounded-full" : "rounded-[12px]")}
          style={{ ...sized(view), borderRadius: view.shape }}
          onPointerDown={e => { if (fingers.current.size > 1) return; fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); e.currentTarget.setPointerCapture(e.pointerId); }}
          onPointerMove={move} onPointerUp={lift} onPointerCancel={lift}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo.url} alt="" draggable={false} onLoad={e => setSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })} className="absolute inset-0 w-full h-full object-cover pointer-events-none" style={cropStyle({ ...v, z: Math.max(v.z, 1.0001) })} />
        </div>
        </div>
        {view.note && <p className="mt-3 text-[13px] text-[#6B6680] text-center" aria-live="polite">{view.note}</p>}
        <div className="flex items-center gap-2 mt-3">
          <button type="button" onClick={() => zoom(v.z - 0.1)} disabled={v.z <= 1} aria-label="Zoom out" className="w-11 h-11 flex-shrink-0 rounded-full bg-[#F5F3FA] hover:bg-[#EEEBF4] text-[#4A4658] flex items-center justify-center disabled:opacity-40"><Minus className="w-4 h-4" /></button>
          <input type="range" aria-label="Zoom" min={1} max={MAX} step={0.05} value={v.z} onChange={e => zoom(Number(e.target.value))} className="flex-1 min-w-0 accent-[#7D5CEF]" />
          <button type="button" onClick={() => zoom(v.z + 0.1)} disabled={v.z >= MAX} aria-label="Zoom in" className="w-11 h-11 flex-shrink-0 rounded-full bg-[#F5F3FA] hover:bg-[#EEEBF4] text-[#4A4658] flex items-center justify-center disabled:opacity-40"><Plus className="w-4 h-4" /></button>
          <span className="w-10 text-right text-[13px] font-semibold text-[#4A4658] tabular-nums">{v.z.toFixed(1)}×</span>
        </div>
        <div className="flex gap-2 mt-4">
          <button type="button" onClick={() => setV(() => CENTRE)} className="h-11 px-5 rounded-full bg-[#F5F3FA] hover:bg-[#EEEBF4] text-sm font-semibold text-[#4A4658]">Reset</button>
          <button type="button" onClick={save} className="flex-1 h-11 rounded-full bg-[#7D5CEF] hover:bg-[#6143CF] text-white text-sm font-semibold">Use this</button>
        </div>
      </div>
    </>
  );
}
