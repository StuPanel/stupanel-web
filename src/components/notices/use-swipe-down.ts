"use client";

/**
 * Phone sheets: drag the top part (handle, picture) down to close, like a native bottom sheet.
 * Returns props for the drag area and a style for the sheet. Short drags spring back.
 */
import { useRef, useState, type CSSProperties, type PointerEvent } from "react";

const LEAVE_MS = 260;
const EASE = "cubic-bezier(.2,.8,.2,1)";

/** Only on phone-width screens (the sheets are centred windows on bigger screens). */
const phone = () => typeof window !== "undefined" && window.innerWidth < 640;

export function useSwipeDown(onClose: () => void, distance = 90) {
  const start = useRef<{ y: number; t: number; id: number } | null>(null);
  const [dy, setDy] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [settling, setSettling] = useState(false);
  const [leaving, setLeaving] = useState(false);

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
      // Let go far or fast enough: slide the rest of the way down, then close.
      if (moved > distance || fast) { setLeaving(true); setDy(window.innerHeight); setTimeout(onClose, LEAVE_MS); }
      else { setSettling(true); setDy(0); setTimeout(() => setSettling(false), 200); }
    },
    onPointerCancel() { start.current = null; setDragging(false); setDy(0); },
    style: { touchAction: "none" } as CSSProperties,
  };

  // While dragging the sheet follows the finger; on release it slides away or springs back.
  // animation: none — the sheet's slide-in animation (fill "both") would otherwise hold it in place.
  const active = dy > 0 || dragging || settling || leaving;
  const sheetStyle: CSSProperties | undefined = active
    ? {
        transform: `translateY(${dy}px)`,
        animation: "none",
        transition: dragging ? "none" : leaving ? `transform ${LEAVE_MS}ms cubic-bezier(.4,0,1,1)` : `transform 220ms ${EASE}`,
      }
    : undefined;
  /** For the dark backdrop: fades out as the sheet goes down. */
  const backdropStyle: CSSProperties | undefined = active
    ? { opacity: leaving ? 0 : Math.max(0, 1 - dy / 500), transition: dragging ? "none" : `opacity ${leaving ? LEAVE_MS : 220}ms ${EASE}`, animation: "none" }
    : undefined;

  return { handle, sheetStyle, backdropStyle, reset: () => { setDy(0); setLeaving(false); } };
}
