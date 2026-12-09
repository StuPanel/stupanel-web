"use client";

/**
 * Smart hint (Faisal 8-DEC-2026): a label that explains itself.
 * The words get a soft dotted line. On a computer, resting the mouse on them for a moment brings up a small card;
 * on a phone, a tap does. No extra button, nothing to press to get work done.
 * Keep a warning that must be read (e.g. "this cannot be undone") on the screen, never in a hint.
 */
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

const REST_MS = 450;
const WIDTH = 280;

export function Hint({ children, text, example, className }: {
  /** The words on the screen. */
  children: React.ReactNode;
  /** One or two plain sentences: what this is. */
  text: string;
  /** A short "for example" line (optional). */
  example?: string;
  className?: string;
}) {
  const id = useId();
  const anchor = useRef<HTMLSpanElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Where the card is (null = put away): under the words, above them when there is no room; never off the screen. */
  const [pos, setPos] = useState<{ left: number; top: number; up: boolean; arrow: number } | null>(null);
  const open = !!pos;

  const wait = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null; } };
  const hide = useCallback(() => { wait(); setPos(null); }, []);
  const show = useCallback(() => {
    wait();
    const r = anchor.current?.getBoundingClientRect();
    if (!r) return;
    const w = Math.min(WIDTH, window.innerWidth - 24);
    const left = Math.max(12, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - 12));
    const up = window.innerHeight - r.bottom < 150 && r.top > 150;
    setPos({ left, top: up ? r.top - 8 : r.bottom + 8, up, arrow: Math.max(16, Math.min(r.left + r.width / 2 - left, w - 16)) });
  }, []);

  // The page moved under it: put it away.
  useEffect(() => {
    if (!open) return;
    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    return () => { window.removeEventListener("scroll", hide, true); window.removeEventListener("resize", hide); };
  }, [open, hide]);

  // A tap or a click anywhere else, or Escape, puts it away.
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!anchor.current?.contains(e.target as Node)) hide(); };
    // Escape closes only the hint, not the form it sits in (so it is caught first and goes no further).
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopImmediatePropagation(); e.preventDefault(); hide(); } };
    document.addEventListener("pointerdown", away);
    window.addEventListener("keydown", key, true);
    return () => { document.removeEventListener("pointerdown", away); window.removeEventListener("keydown", key, true); };
  }, [open, hide]);
  useEffect(() => wait, []);

  return (
    <>
      <span ref={anchor} role="button" tabIndex={0} aria-describedby={open ? id : undefined} aria-expanded={open}
        onPointerEnter={e => { if (e.pointerType === "mouse") { wait(); timer.current = setTimeout(show, REST_MS); } }}
        onPointerLeave={e => { if (e.pointerType === "mouse") hide(); }}
        onClick={e => { e.stopPropagation(); e.preventDefault(); if (open) hide(); else show(); }}
        onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (open) hide(); else show(); } }}
        onBlur={hide}
        className={cn("cursor-help underline decoration-dotted decoration-[#B9B2CC] decoration-[1.5px] underline-offset-[5px] rounded-[4px] outline-none focus-visible:ring-2 focus-visible:ring-[#7D5CEF]/40", open && "decoration-[#7D5CEF]", className)}>
        {children}
      </span>
      {pos && typeof document !== "undefined" && createPortal(
        <div id={id} role="tooltip" style={{ left: pos.left, top: pos.top, width: Math.min(WIDTH, window.innerWidth - 24) }}
          className={cn("sp-hint fixed z-[200] pointer-events-none", pos.up && "sp-hint-up")}>
          <div className="relative rounded-[16px] border border-[#EEEBF4] bg-white/[.97] px-3.5 py-3 text-left shadow-[0_18px_40px_-18px_rgba(23,21,31,.45),0_2px_6px_rgba(23,21,31,.06)] backdrop-blur-xl">
            <span aria-hidden style={{ left: pos.arrow - 5 }} className={cn("absolute w-2.5 h-2.5 rotate-45 bg-white border-[#EEEBF4]", pos.up ? "-bottom-[5px] border-r border-b" : "-top-[5px] border-l border-t")} />
            <p className="text-[13px] leading-[19px] font-medium text-[#17151F] normal-case tracking-normal">{text}</p>
            {example && <p className="mt-1.5 text-[12px] leading-[17px] font-medium text-[#6B6680] normal-case tracking-normal"><span className="font-bold text-[#5B3FD0]">Example: </span>{example}</p>}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
