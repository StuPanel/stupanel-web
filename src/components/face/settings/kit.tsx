"use client";
/** The rows and controls of the Face Search settings. Everything saves by itself. */
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { useAutoCommit, useSynced } from "@/app/(app)/settings/_ui";

export function Card({ title, note, children }: { title?: string; note?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="fs-grp">
      {title && <h2>{title}</h2>}
      <div className="fs-block">{children}</div>
      {note && <p className="fs-note">{note}</p>}
    </section>
  );
}

/** `set` = the name "Find a setting" goes to. `wide` = on phones the control gets its own line. */
export function Row({ set, label, hint, sub, stack, wide, children, below }: {
  set?: string; label: React.ReactNode; hint?: React.ReactNode; sub?: boolean; stack?: boolean; wide?: boolean; children?: React.ReactNode; below?: React.ReactNode;
}) {
  return (
    <div data-set={set} className={cn("fs-r", sub && "sub", stack && "stack", wide && "wide")}>
      <div className="fs-x"><p className="fs-n">{label}</p>{hint && <p className="fs-d">{hint}</p>}</div>
      {children && <div className="fs-e">{children}</div>}
      {below}
    </div>
  );
}

export function Sw({ label, on, onChange, disabled }: { label: string; on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} className="fs-sw" />;
}

/** Two or three choices beside each other. Arrow keys move between them. */
export function Seg<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const move = (e: React.KeyboardEvent) => {
    const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const i = (options.findIndex(o => o.value === value) + d + options.length) % options.length;
    onChange(options[i].value);
    (box.current?.children[i] as HTMLElement | undefined)?.focus();
  };
  return (
    <div ref={box} role="radiogroup" aria-label={label} onKeyDown={move} className="fs-seg">
      {options.map(o => <button key={o.value} type="button" role="radio" aria-checked={o.value === value} tabIndex={o.value === value ? 0 : -1} onClick={() => o.value !== value && onChange(o.value)}>{o.label}</button>)}
    </div>
  );
}

export function Sel<T extends string>({ label, value, options, onChange, disabled }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; disabled?: boolean }) {
  return <select aria-label={label} value={value} disabled={disabled} onChange={e => onChange(e.target.value as T)} className="fs-inp">{options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select>;
}

/** Saves when you leave the field, press Enter, or stop typing for a moment. */
export function Txt({ label, value, onSave, placeholder, maxLength, type = "text", inputMode, need }: {
  label: string; value: string; onSave: (v: string) => void; placeholder?: string; maxLength?: number; type?: string; inputMode?: "numeric" | "tel" | "url"; /** An empty field goes back to what it was */ need?: boolean;
}) {
  const [v, setV] = useSynced(value);
  const commit = useAutoCommit(v, value, onSave, x => x.trim() || (need ? value : ""));
  return <input aria-label={label} type={type} inputMode={inputMode} value={v} placeholder={placeholder} maxLength={maxLength} className="fs-inp"
    onChange={e => setV(e.target.value)} onBlur={() => { if (need && !v.trim()) setV(value); commit(); }}
    onKeyDown={e => { if (e.key === "Enter" && !e.nativeEvent.isComposing) (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setV(value); }} />;
}
export function Area({ label, value, onSave, placeholder, maxLength, rows = 3, blanks }: {
  label: string; value: string; onSave: (v: string) => void; placeholder?: string; maxLength: number; rows?: number; /** Words that are filled in for each guest: [shown, put in] */ blanks?: [string, string][];
}) {
  const [v, setV] = useSynced(value);
  const box = useRef<HTMLTextAreaElement>(null);
  const commit = useAutoCommit(v, value, onSave);
  const put = (w: string) => {
    const el = box.current, base = v || placeholder || "", at = v && el ? el.selectionStart : base.length;
    const gap = at > 0 && !/\s$/.test(base.slice(0, at)) ? " " : "";
    if (base.length + gap.length + w.length > maxLength) return;
    setV(base.slice(0, at) + gap + w + base.slice(at));
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(at + gap.length + w.length, at + gap.length + w.length); });
  };
  return (
    <div className="w-full">
      <textarea ref={box} aria-label={label} rows={rows} value={v} placeholder={placeholder} maxLength={maxLength} className="fs-inp" onChange={e => setV(e.target.value)} onBlur={commit} />
      <div className="mt-2 flex items-start gap-3">
        {blanks ? <div className="fs-chips flex-1"><span className="fs-d !mt-0">Put in:</span>{blanks.map(([l, w]) => <button key={w} type="button" onMouseDown={e => e.preventDefault()} onClick={() => put(w)}>{l}</button>)}</div> : <span className="flex-1" />}
        <span className="fs-d tabular-nums">{v.length}/{maxLength}</span>
      </div>
      {blanks && v && <button type="button" onClick={() => { setV(""); onSave(""); }} className="mt-1 text-[13px] font-bold text-[#5B3FD0] hover:underline min-h-8">Use the usual message</button>}
    </div>
  );
}

const four = () => String(1000 + Math.floor(Math.random() * 9000));
/** A new 4-digit code that is not the other one. */
export const freshCode = (other?: string) => { let v = four(); while (v === other) v = four(); return v; };

/** Four numbers: type your own or take a new one. Saved as soon as the fourth is there. */
export function Code({ label, value, other, onSave }: { label: string; value: string; other?: string; onSave: (v: string) => void }) {
  const [v, setV] = useSynced(value);
  const same = v.length === 4 && v === other;
  return (
    <>
      <input aria-label={`${label}, 4 numbers`} inputMode="numeric" autoComplete="off" maxLength={4} value={v} aria-invalid={same || undefined} className="fs-inp pin"
        onChange={e => { const n = e.target.value.replace(/\D/g, "").slice(0, 4); setV(n); if (n.length === 4 && n !== other && n !== value) onSave(n); }}
        onBlur={() => { if (v.length !== 4 || same) setV(value); }} />
      <button type="button" className="fs-btn" onClick={() => { const n = freshCode(other); setV(n); onSave(n); }}>New code</button>
      {same && <span role="alert" className="sr-only">This must be different from the other code.</span>}
    </>
  );
}

export function Warn({ children, fix, onFix }: { children: React.ReactNode; fix: string; onFix: () => void }) {
  return <div className="fs-warn" role="note"><span>{children}</span><button type="button" className="fs-btn" onClick={onFix}>{fix}</button></div>;
}

/** Goes to a setting found by its name: into view, with a short ring around it. */
export function useGoTo(row: { name: string; n: number } | null) {
  useEffect(() => {
    if (!row?.name) return;
    let tries = 0;
    // A page that still reads its part (photos from guests) gets a moment.
    const t = setInterval(() => {
      const el = document.querySelector<HTMLElement>(`[data-set="${row.name}"]`);
      if (!el && ++tries < 15) return;
      clearInterval(t);
      if (!el) return;
      el.scrollIntoView({ block: "center", behavior: "auto" });
      el.classList.remove("hit"); void el.offsetWidth; el.classList.add("hit");
      setTimeout(() => el.classList.remove("hit"), 2500);
      el.querySelector<HTMLElement>("button, input, select, textarea")?.focus({ preventScroll: true });
    }, 120);
    return () => clearInterval(t);
  }, [row]);
}
