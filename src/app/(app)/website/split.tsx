"use client";
/**
 * Website → Design: the settings beside the preview (Faisal 23-DEC-2026). The line between them can be dragged; a
 * phone preview takes only a phone's width and the settings get the rest; without the preview they get the whole page.
 * Kept as a share of the page, so opening or closing the side menu moves both together.
 */
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export const MIN_SETTINGS = 360, MIN_PREVIEW = 380, GAP = 24;
const KEY = "site-ed-split", USUAL = 0.36;

/** How wide the settings are (`el` = the row both stand in, once it is there): `mode` computer = the studio's share, phone = all the phone leaves, off = everything. */
export function useSplit(el: HTMLDivElement | null, mode: "computer" | "phone" | "off") {
  const [full, setFull] = useState({ w: 0, h: 0 });
  const [share, setShare] = useState(USUAL);
  const [drag, setDrag] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => { try { const v = Number(localStorage.getItem(KEY)); if (v > 0.15 && v < 0.85) setShare(v); } catch { /* storage off */ } }, 0);
    const read = () => { if (el) setFull({ w: el.clientWidth, h: window.innerHeight }); };
    const ro = new ResizeObserver(read);
    if (el) ro.observe(el);
    window.addEventListener("resize", read);
    return () => { clearTimeout(t); ro.disconnect(); window.removeEventListener("resize", read); };
  }, [el]);
  const max = Math.max(MIN_SETTINGS, full.w - GAP - MIN_PREVIEW);
  const clamp = (px: number) => Math.min(max, Math.max(MIN_SETTINGS, px));
  /** A phone (395 × 850) as tall as the window allows, never wider than half the page. */
  const phone = Math.round(Math.min(411, Math.max(240, ((full.h - 100) / 850) * 395), full.w / 2));
  const width = !full.w ? undefined : mode === "off" ? full.w : mode === "phone" ? Math.max(MIN_SETTINGS, full.w - GAP - phone) : clamp(Math.round(full.w * share));
  const keep = (v: number) => { try { localStorage.setItem(KEY, String(Math.round(v * 1000) / 1000)); } catch { /* storage off */ } };
  const move = (px: number, done?: boolean) => { const v = clamp(px) / full.w; setShare(v); if (done) keep(v); };
  const reset = () => { setShare(USUAL); keep(USUAL); };
  return { width, phone, drag, setDrag, move, reset, min: MIN_SETTINGS, max };
}

/** The line to drag (mouse, finger or arrow keys); two quick presses bring the usual width back. */
export function SplitHandle({ split }: { split: ReturnType<typeof useSplit> }) {
  const start = useRef<{ x: number; w: number; now: number } | null>(null);
  const w = split.width ?? split.min;
  const end = () => { if (start.current) split.move(start.current.now, true); start.current = null; split.setDrag(false); };
  return (
    <div role="separator" aria-orientation="vertical" aria-label="Width of the settings" aria-valuenow={w} aria-valuemin={split.min} aria-valuemax={split.max} tabIndex={0} title="Drag to make the settings wider or narrower"
      onPointerDown={e => { if (e.button) return; e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); start.current = { x: e.clientX, w, now: w }; split.setDrag(true); }}
      onPointerMove={e => { const s = start.current; if (!s) return; s.now = s.w + e.clientX - s.x; split.move(s.now); }}
      onPointerUp={end} onPointerCancel={end} onDoubleClick={split.reset}
      onKeyDown={e => { const by = { ArrowLeft: -32, ArrowRight: 32 }[e.key]; if (by) { e.preventDefault(); split.move(w + by, true); } }}
      className="group hidden lg:flex sticky top-3 h-[calc(100dvh-24px)] w-6 flex-shrink-0 cursor-col-resize touch-none items-center justify-center outline-none">
      <span className={cn("w-[5px] rounded-full transition-all", split.drag ? "h-24 bg-[#7D5CEF]" : "h-14 bg-[#B9B2CC] group-hover:h-20 group-hover:bg-[#7D5CEF] group-focus-visible:h-20 group-focus-visible:bg-[#7D5CEF]")} />
    </div>
  );
}

/** A tab's sections: one under another, or two side by side when the settings are wide. */
export function Cols({ left, right }: { left: React.ReactNode; right: React.ReactNode }) {
  return <div className="@[820px]:grid @[820px]:grid-cols-2 @[820px]:gap-x-6 @[820px]:items-start"><div className="min-w-0">{left}</div><div className="min-w-0">{right}</div></div>;
}
