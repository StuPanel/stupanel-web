"use client";

/**
 * Smart hint (Faisal 9-DEC-2026, style C): the label stays as it is and a small "What's this?" sits after it.
 * Tapping it opens the explanation as a panel right under the label, as wide as the field it belongs to;
 * "Close", a tap anywhere else or Escape puts it away. No dotted lines or symbols to guess.
 * `compact` (tight spots: a pill, a number strip) shows a small round "?" instead of the words.
 * `tone="dark"` for labels on dark cards.
 * Keep a warning that must be read (e.g. "this cannot be undone") on the screen, never in a hint.
 */
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";

const MAX_W = 520;

export function Hint({ children, text, example, className, compact, tone }: {
  /** The words on the screen (the label). Leave out for a "What's this?" alone after a sentence. */
  children?: React.ReactNode;
  /** One or two plain sentences: what this is. */
  text: string;
  /** A short "for example" line (optional). */
  example?: string;
  className?: string;
  /** A small round "?" instead of "What's this?" — for tight spots. */
  compact?: boolean;
  /** "dark" on dark cards. */
  tone?: "dark";
}) {
  const id = useId();
  const btn = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  /** Where the panel is (null = closed): under the label, as wide as its field; above it when there is no room below. */
  const [pos, setPos] = useState<{ left: number; top: number; width: number; up: boolean } | null>(null);
  const open = !!pos;
  const dark = tone === "dark";

  const hide = useCallback(() => setPos(null), []);
  const show = useCallback(() => {
    const b = btn.current;
    if (!b) return;
    const r = b.getBoundingClientRect();
    // The field this label belongs to: its row, field or card; the panel lines up with it.
    const box = (b.closest("[data-field], .sp-set-row, label, [data-hint-box]") ?? b.parentElement)?.getBoundingClientRect() ?? r;
    const vw = window.innerWidth;
    const width = Math.min(MAX_W, Math.max(260, box.width), vw - 24);
    const left = Math.max(12, Math.min(box.left, vw - width - 12));
    const up = window.innerHeight - r.bottom < 190 && r.top > 190;
    // Above: over the whole line it belongs to (a note of two lines stays readable), not just the button.
    setPos({ left, width, top: up ? Math.min(r.top, box.top) - 8 : r.bottom + 8, up });
  }, []);

  // The page moved under it: the panel follows its label; once the label is off the screen it closes.
  useEffect(() => {
    if (!open) return;
    let frame = 0;
    const follow = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const r = btn.current?.getBoundingClientRect();
        if (!r || r.bottom < 0 || r.top > window.innerHeight) hide(); else show();
      });
    };
    window.addEventListener("scroll", follow, true);
    window.addEventListener("resize", follow);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("scroll", follow, true); window.removeEventListener("resize", follow); };
  }, [open, hide, show]);

  // A tap anywhere else, or Escape, puts it away (Escape closes only the panel, not the form it sits in).
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!btn.current?.contains(t) && !panel.current?.contains(t)) hide();
    };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopImmediatePropagation(); e.preventDefault(); hide(); btn.current?.focus(); } };
    document.addEventListener("pointerdown", away);
    window.addEventListener("keydown", key, true);
    return () => { document.removeEventListener("pointerdown", away); window.removeEventListener("keydown", key, true); };
  }, [open, hide]);

  const label = typeof children === "string" ? children : "";
  return (
    <>
      {children}
      <button ref={btn} type="button" aria-expanded={open} aria-controls={open ? id : undefined}
        aria-label={compact ? `What is ${label || "this"}?` : open ? "Close explanation" : undefined}
        // Inside a <label> a tap must not also jump into the field.
        onClick={e => { e.preventDefault(); e.stopPropagation(); if (open) hide(); else show(); }}
        className={cn(
          "align-middle outline-none focus-visible:ring-2 rounded-full transition-colors normal-case tracking-normal",
          dark ? "focus-visible:ring-white/50" : "focus-visible:ring-[#7D5CEF]/40",
          compact
            ? cn("ml-1.5 inline-flex items-center justify-center w-[18px] h-[18px] text-[11px] font-extrabold leading-none relative before:absolute before:-inset-3 before:content-['']",
                dark ? (open ? "bg-white text-[#17151F]" : "bg-white/20 text-white") : (open ? "bg-[#5B3FD0] text-white" : "bg-[#EEE8FD] text-[#5B3FD0]"))
            : cn("ml-2 inline-flex items-center gap-0.5 h-6 px-1.5 -mx-0.5 text-[12px] font-bold whitespace-nowrap",
                dark ? "text-white/85 hover:text-white" : "text-[#5B3FD0] hover:bg-[#F1ECFE]"),
          className,
        )}>
        {compact ? "?" : <>{open ? "Close" : "What's this?"}{open ? <ChevronUp aria-hidden className="w-3.5 h-3.5" /> : <ChevronDown aria-hidden className="w-3.5 h-3.5" />}</>}
      </button>
      {pos && typeof document !== "undefined" && createPortal(
        <div ref={panel} id={id} role="region" aria-label={label ? `About ${label}` : "About this"}
          style={{ left: pos.left, top: pos.top, width: pos.width }}
          className={cn("sp-hintc fixed z-[200]", pos.up && "sp-hintc-up")}>
          <div className="rounded-[16px] border border-[#E2DCF5] bg-[#F7F4FE] px-4 py-3 text-left shadow-[0_18px_40px_-20px_rgba(23,21,31,.45),0_2px_6px_rgba(23,21,31,.06)]">
            <p className="text-[13.5px] leading-[20px] font-medium text-[#17151F] normal-case tracking-normal">{text}</p>
            {example && <p className="mt-1.5 text-[12.5px] leading-[18px] font-medium text-[#4A4658] normal-case tracking-normal"><span className="font-bold text-[#5B3FD0]">Example: </span>{example}</p>}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
