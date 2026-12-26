"use client";

/**
 * Website editor building blocks. A section (Sec) is a title, one plain line and its boxes. Beside the preview the
 * sections stand under each other in the work column; on a page without a preview (Address, Ads…) the title stands
 * left of its boxes. website.css decides which, so a screen is written once.
 */
import { useEffect, useRef, useState } from "react";
import { MoreHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";

export type Icon = React.ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>;

export function Sec({ title, help, right, children, className, flush, id }: {
  /** To jump to it from another page of the editor */ id?: string;
  title: React.ReactNode; help?: React.ReactNode; right?: React.ReactNode; children: React.ReactNode; className?: string;
  /** The children reach the edges (rows of a list) */ flush?: boolean;
}) {
  return (
    <section id={id} className={cn("we-sec", id && "scroll-mt-24", className)}>
      <header>
        <div className="flex-1 min-w-0">
          <h3>{title}</h3>
          {help && <p className="we-help mt-1">{help}</p>}
        </div>
        {right}
      </header>
      <div className={cn("we-secbody", flush && "flush")}>{children}</div>
    </section>
  );
}

/** Two or three choices beside each other. */
export function Pick2<T extends string>({ label, value, options, onPick, className }: { label: string; value: T; options: (readonly [T, React.ReactNode])[]; onPick: (v: T) => void; className?: string }) {
  return (
    <div className={cn("we-seg", className)} role="radiogroup" aria-label={label}>
      {options.map(([id, n]) => <button key={id} type="button" role="radio" aria-checked={value === id} onClick={() => onPick(id)}>{n}</button>)}
    </div>
  );
}

/** A small note in amber: something is missing or will not work. */
export function Warn({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("rounded-[12px] bg-[#FFF3E0] text-[#7A4B00] px-3.5 py-3 text-[13px] leading-[19px]", className)}>{children}</div>;
}

export type MenuEntry = { label: string; icon?: Icon; onClick: () => void; /** Red */ bad?: boolean; off?: boolean };
/** The "⋯" button of a row, with everything that can be done to it. */
export function RowMenu({ label, items }: { label: string; items: (MenuEntry | false | null | undefined)[] }) {
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const list = items.filter(Boolean) as MenuEntry[];
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); setOpen(false); btn.current?.focus(); }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const all = [...(root.current?.querySelectorAll<HTMLButtonElement>(".we-drop button") ?? [])], at = all.indexOf(document.activeElement as HTMLButtonElement);
        all[(at + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length]?.focus();
      }
    };
    document.addEventListener("pointerdown", away); document.addEventListener("keydown", key, true);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", key, true); };
  }, [open]);
  if (!list.length) return null;
  return (
    <div ref={root} className="flex-none">
      <button ref={btn} type="button" className="we-ico" aria-label={label} aria-haspopup="menu" aria-expanded={open}
        onClick={() => { const r = btn.current!.getBoundingClientRect(); setUp(window.innerHeight - r.bottom < list.length * 46 + (window.innerWidth < 1024 ? 180 : 24)); setOpen(v => !v); }}><MoreHorizontal className="w-[18px] h-[18px]" aria-hidden /></button>
      {open && (
        <div role="menu" className={cn("we-drop", up && "up")}>
          {list.map(m => (
            <button key={m.label} type="button" role="menuitem" disabled={m.off} className={m.bad ? "bad" : undefined} onClick={() => { setOpen(false); m.onClick(); }}>
              {m.icon && <m.icon className="w-4 h-4" aria-hidden />}{m.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Moving rows by their handle: with a mouse or a finger the row follows the pointer and the others make room; the new
 * order is given once, when it is let go (so Undo takes back the whole move). On the keyboard: arrow up / down.
 */
export function useRowDrag(n: number, onMove: (from: number, to: number) => void) {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [drag, setDrag] = useState<{ from: number; to: number; dy: number; h: number } | null>(null);
  const st = useRef<{ from: number; to: number; y: number; tops: number[]; hs: number[]; scroller: HTMLElement | null; s0: number; last: number; raf: number } | null>(null);
  const scrollOf = (s: HTMLElement | null) => (s ? s.scrollTop : window.scrollY);
  const place = () => {
    const d = st.current; if (!d) return;
    const dy = d.last - d.y + scrollOf(d.scroller) - d.s0, mid = d.tops[d.from] + d.hs[d.from] / 2 + dy;
    let to = d.from;
    while (to < n - 1 && mid > d.tops[to + 1] + d.hs[to + 1] / 2) to++;
    while (to > 0 && mid < d.tops[to - 1] + d.hs[to - 1] / 2) to--;
    d.to = to; setDrag({ from: d.from, to, dy, h: d.hs[d.from] });
  };
  const tick = () => {
    const d = st.current; if (!d) return;
    const r = d.scroller?.getBoundingClientRect() ?? { top: 0, bottom: window.innerHeight }, by = d.last < r.top + 50 ? -9 : d.last > r.bottom - 50 ? 9 : 0;
    if (by) { if (d.scroller) d.scroller.scrollTop += by; else window.scrollBy(0, by); place(); }
    d.raf = requestAnimationFrame(tick);
  };
  const end = (keep: boolean) => { const d = st.current; if (!d) return; cancelAnimationFrame(d.raf); st.current = null; setDrag(null); if (keep && d.to !== d.from) onMove(d.from, d.to); };
  useEffect(() => () => { if (st.current) cancelAnimationFrame(st.current.raf); }, []);
  const grip = (i: number, name: string) => ({
    type: "button" as const, className: "we-grip", "aria-label": `Move ${name}`, title: "Drag to move. On the keyboard: arrow up or down.",
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.button || !box) return;
      e.preventDefault(); e.currentTarget.focus({ preventScroll: true }); e.currentTarget.setPointerCapture(e.pointerId);
      const rows = [...box.querySelectorAll<HTMLElement>(":scope > [data-row]")].map(x => x.getBoundingClientRect());
      const sc = box.closest<HTMLElement>(".we-scroll"), scroller = sc && sc.scrollHeight > sc.clientHeight && getComputedStyle(sc).overflowY !== "visible" ? sc : null;
      st.current = { from: i, to: i, y: e.clientY, last: e.clientY, tops: rows.map(r => r.top), hs: rows.map(r => r.height), scroller, s0: scrollOf(scroller), raf: 0 };
      st.current.raf = requestAnimationFrame(tick);
      place();
    },
    onPointerMove: (e: React.PointerEvent) => { if (st.current) { st.current.last = e.clientY; place(); } },
    onPointerUp: () => end(true), onPointerCancel: () => end(false),
    onKeyDown: (e: React.KeyboardEvent) => { const by = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0; if (by && i + by >= 0 && i + by < n) { e.preventDefault(); onMove(i, i + by); } },
  });
  const style = (i: number): React.CSSProperties | undefined => {
    if (!drag) return undefined;
    if (i === drag.from) return { transform: `translateY(${drag.dy}px)`, transition: "none" };
    const by = drag.from < i && i <= drag.to ? -drag.h : drag.to <= i && i < drag.from ? drag.h : 0;
    return { transform: `translateY(${by}px)`, transition: "transform .16s" };
  };
  return { box: setBox, grip, style, lifted: drag?.from ?? null };
}
export const moved = <T,>(l: T[], from: number, to: number) => { const next = [...l]; const [x] = next.splice(from, 1); next.splice(to, 0, x); return next; };

/** A page's sections: one under another, or two side by side when the settings are dragged wide. */
export function Cols({ left, right }: { left: React.ReactNode; right: React.ReactNode }) {
  return <div className="@[820px]:grid @[820px]:grid-cols-2 @[820px]:items-start"><div className="min-w-0">{left}</div><div className="min-w-0 border-t border-[#EEEBF4] @[820px]:border-t-0 @[820px]:border-l">{right}</div></div>;
}
