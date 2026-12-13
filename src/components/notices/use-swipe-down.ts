"use client";

/**
 * Phone sheets: drag the top part (handle, picture) down to close, like a native bottom sheet.
 * Returns props for the drag area and a style for the sheet. Short drags spring back.
 */
import { useRef, useState, type CSSProperties, type PointerEvent } from "react";

/** Only on phone-width screens (the sheets are centred windows on bigger screens). */
const phone = () => typeof window !== "undefined" && window.innerWidth < 640;

export function useSwipeDown(onClose: () => void, distance = 90) {
  const start = useRef<{ y: number; t: number; id: number } | null>(null);
  const [dy, setDy] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [settling, setSettling] = useState(false);

  const handle = {
    onPointerDown(e: PointerEvent<HTMLElement>) {
      if (!phone() || (e.pointerType === "mouse" && e.button !== 0)) return;
      if ((e.target as HTMLElement).closest("button,a")) return; // the X keeps working as a tap
      start.current = { y: e.clientY, t: performance.now(), id: e.pointerId };
      e.currentTarget.setPointerCapture?.(e.pointerId);
      setDragging(true);
    },
    onPointerMove(e: PointerEvent<HTMLElement>) {
      if (!start.current || e.pointerId !== start.current.id) return;
      setDy(Math.max(0, e.clientY - start.current.y));
    },
    onPointerUp(e: PointerEvent<HTMLElement>) {
      if (!start.current || e.pointerId !== start.current.id) return;
      const moved = Math.max(0, e.clientY - start.current.y);
      const fast = moved > 30 && moved / Math.max(1, performance.now() - start.current.t) > 0.6;
      start.current = null;
      setDragging(false);
      if (moved > distance || fast) { setDy(window.innerHeight); setTimeout(onClose, 180); }
      else { setSettling(true); setDy(0); setTimeout(() => setSettling(false), 200); }
    },
    onPointerCancel() { start.current = null; setDragging(false); setDy(0); },
    style: { touchAction: "none" } as CSSProperties,
  };

  // While dragging the sheet follows the finger; on release it slides away or springs back.
  const sheetStyle: CSSProperties | undefined = dy || dragging || settling
    ? { transform: `translateY(${dy}px)`, transition: dragging ? "none" : "transform 180ms cubic-bezier(.2,.8,.2,1)" }
    : undefined;

  return { handle, sheetStyle, reset: () => setDy(0) };
}
