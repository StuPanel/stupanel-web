"use client";
import type { MenuChoice } from "@/lib/studio-menu";

/**
 * Building blocks for the Settings screen (macOS System Settings style):
 * a pane header, grouped white cards with hairline rows, and right-aligned
 * controls. Changes save on their own — toggles and pickers right away,
 * text when you leave the field.
 */
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, ChevronLeft, Info, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Tile } from "@/components/ui/apple";
import type { StudioShift } from "@/lib/shifts";

// ─── Save context ─────────────────────────────────────────────────────────────
export type SaveState = "idle" | "saving" | "saved" | "error";
export type Patch = (payload: Record<string, unknown>) => Promise<boolean>;

// Company settings as the API returns them (many loosely-typed fields).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Company = Record<string, any>;
/** Studio settings from GET /companies/settings (defaults already filled in). */
export type Shift = { id: string; name: string };
export type ShiftTemplate = { id: string; name: string; shifts: Shift[] };
export type WorkType = { id: string; name: string; active: boolean; events: { id: string; name: string }[]; /** Ask "Whose side?" (bride / groom / both) on programs of this type. */ sides?: boolean };
export type StudioSettings = {
  language: { ui: "en" | "bn-smart" };
  features: { photoSelection: boolean; musicSelection: boolean; albumTracking: boolean; faceRecognition: boolean };
  workTypes: WorkType[];
  shiftTemplates: ShiftTemplate[];
  /** The studio's shifts with their usual time (older servers: missing). */
  shifts?: StudioShift[];
  teamPay: { mode: "per_shift" | "per_program" };
  booking: { warnDoubleBooking: boolean; askBeforeConfirm: boolean; autoStatus?: boolean };
  delivery: { lockWhenDue: boolean; managerCanUnlock: boolean; clientCorrections?: boolean; correctionLimit?: number };
  /** Referral pay: off by default; the studio's default rate (percent of profit or fixed amount). */
  referrals?: { pay: boolean; rateType: "percent" | "fixed"; rateValue: number; payAnytime?: boolean };
  paymentReminders: { enabled: boolean; daysBefore: number; afterEveryDays: number; maxAfter: number };
  eventReminders: { team: boolean; client: boolean };
  studioRates: { roleId: string; rateType: string; rate: number; withSetup?: number; workType?: string; label?: string }[];
  /** Music library: which outside lists the studio and its clients see (older servers: missing). */
  music?: { picks: "off" | "me" | "clients"; community: "off" | "me" | "clients"; fromClients: "off" | "me" | "clients"; share: boolean; outsideLimit: number; hidden: string[] };
  /** The backdrop for the whole studio (null = not chosen yet). */
  appearance?: { backdrop: "violet" | "golden" | "mehendi" | "lagoon" | "plain" | null };
  /** Codes and starting numbers for programs, quotes, receipts and agreements (the invoice code is invoicePrefix). */
  numbering?: Record<"program" | "quote" | "receipt" | "agreement", { prefix: string; start: number }>;
  /** The studio's side menu (Settings → Menu); older servers: missing. */
  menu?: MenuChoice;
};
type PatchStudio = <K extends keyof StudioSettings>(key: K, value: StudioSettings[K]) => Promise<boolean>;

type Ctx = { data: Company; patch: Patch; state: SaveState; studio: StudioSettings | null; patchStudio: PatchStudio };
export const SettingsCtx = createContext<Ctx>({ data: {}, patch: async () => false, state: "idle", studio: null, patchStudio: async () => false });
export const useSettings = () => useContext(SettingsCtx);

// ─── Icon tile (shared, see components/ui/apple.tsx) ─────────────────────────
export { Tile } from "@/components/ui/apple";

// ─── Pane header ──────────────────────────────────────────────────────────────
export function PaneHeader({ icon, color, title, sub, onBack }: {
  icon: React.ElementType; color: string; title: string; sub: string; onBack?: () => void;
}) {
  const { state } = useSettings();
  return (
    <div className="mb-6">
      {onBack && (
        <button onClick={onBack}
          className="md:hidden -ml-2 mb-3 h-10 pl-1 pr-3 rounded-full inline-flex items-center gap-1 text-sm font-semibold text-[#5B3FD0] hover:bg-[#EEE8FD]">
          <ChevronLeft className="w-5 h-5" /> Settings
        </button>
      )}
      <div className="flex items-center gap-4">
        <Tile icon={icon} color={color} size={52} />
        <div className="min-w-0 flex-1">
          <h1 className="text-[22px] sm:text-[26px] font-extrabold tracking-[-0.02em] text-[#17151F] leading-tight">{title}</h1>
          <p className="text-sm text-[#6B6680] mt-0.5">{sub}</p>
        </div>
        <SaveBadge state={state} />
      </div>
    </div>
  );
}

function SaveBadge({ state }: { state: SaveState }) {
  if (state === "saving") return (
    <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B6680]" role="status">
      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Saving…
    </span>
  );
  if (state === "saved") return (
    <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-[#1F8A5B]" role="status">
      <Check className="w-3.5 h-3.5" /> Saved
    </span>
  );
  return null;
}

// ─── Hint (ⓘ) ────────────────────────────────────────────────────────────────
/** A small ⓘ beside a name. The explanation opens on hover or focus (computer) and on a press (phone);
 *  Esc, a press elsewhere or scrolling closes it. It stays inside the screen. */
export function Hint({ children, label }: { children: React.ReactNode; label?: string }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number; up: boolean } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLSpanElement>(null);
  const pinned = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const id = useId();

  const place = useCallback(() => {
    const r = btn.current?.getBoundingClientRect(); if (!r) return;
    const w = Math.min(300, window.innerWidth - 24);
    const left = Math.max(12, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - 12));
    const up = r.bottom + 180 > window.innerHeight && r.top > 200;
    setPos({ left, top: up ? r.top - 8 : r.bottom + 8, up });
  }, []);
  const show = useCallback(() => { place(); setOpen(true); }, [place]);
  const hide = useCallback(() => { pinned.current = false; setOpen(false); }, []);

  useEffect(() => {
    if (!open) return;
    const out = (e: Event) => { if (!btn.current?.contains(e.target as Node) && !box.current?.contains(e.target as Node)) hide(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") hide(); };
    document.addEventListener("pointerdown", out); document.addEventListener("keydown", key);
    window.addEventListener("scroll", hide, true); window.addEventListener("resize", hide);
    return () => { document.removeEventListener("pointerdown", out); document.removeEventListener("keydown", key); window.removeEventListener("scroll", hide, true); window.removeEventListener("resize", hide); };
  }, [open, hide]);

  const over = (e: React.PointerEvent) => { if (e.pointerType !== "mouse") return; if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(show, 120); };
  const away = (e: React.PointerEvent) => { if (e.pointerType !== "mouse") return; if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => { if (!pinned.current) setOpen(false); }, 140); };

  return (
    <>
      <button ref={btn} type="button" aria-label={`About ${label ?? "this"}`} aria-expanded={open} aria-describedby={open ? id : undefined}
        onPointerEnter={over} onPointerLeave={away} onFocus={e => { if (e.target.matches(":focus-visible")) show(); }} onBlur={() => { if (!pinned.current) setOpen(false); }}
        onClick={e => { e.preventDefault(); e.stopPropagation(); if (open && pinned.current) hide(); else { pinned.current = true; show(); } }}
        className={cn("flex-shrink-0 w-7 h-7 -my-1 rounded-full inline-flex items-center justify-center transition-colors", open ? "bg-[#EEE8FD] text-[#5B3FD0]" : "text-[#A29DB3] hover:text-[#5B3FD0] hover:bg-[#F1EFF6]")}>
        <Info className="w-[15px] h-[15px]" />
      </button>
      {/* On the page itself, not inside the pane: a moving parent would shift a fixed box. */}
      {open && pos && createPortal(
        <span ref={box} id={id} role="tooltip" onPointerEnter={over} onPointerLeave={away}
          className="sp-hint fixed z-[70] block rounded-[14px] bg-[#17151F] text-white text-[12.5px] font-medium leading-relaxed px-3.5 py-2.5 shadow-[0_14px_34px_-10px_rgba(20,16,42,.45)] normal-case tracking-normal text-left"
          style={{ left: pos.left, top: pos.top, width: Math.min(300, typeof window !== "undefined" ? window.innerWidth - 24 : 300), transform: pos.up ? "translateY(-100%)" : undefined }}>
          {children}
        </span>,
        document.body,
      )}
    </>
  );
}

// ─── Group (white card of rows) ───────────────────────────────────────────────
export function Group({ title, note, children, className }: {
  title?: string; note?: React.ReactNode; children: React.ReactNode; className?: string;
}) {
  return (
    <section className={cn("mb-7", className)}>
      {title && <h2 className="px-1 mb-2 text-[13px] font-bold text-[#4A4658] flex items-center gap-1">{title}{note && <Hint label={title}>{note}</Hint>}</h2>}
      <div className="sp-card bg-white rounded-[20px] shadow-[0_1px_2px_rgba(22,18,40,.05),0_8px_24px_rgba(22,18,40,.05)] divide-y divide-[#EEEBF4] overflow-hidden">
        {children}
      </div>
      {note && !title && <p className="px-1 mt-2 text-xs text-[#6B6680] leading-relaxed">{note}</p>}
    </section>
  );
}

// ─── Row ──────────────────────────────────────────────────────────────────────
/** One setting. `id` is what search jumps to. `stack` puts the control under the label.
 *  The explanation sits behind a small ⓘ (hover on a computer, press on a phone); `keep` leaves it in the open
 *  for the few that warn about something. */
export function Row({ id, label, hint, children, stack, disabled, badge, keep }: {
  id?: string; label: React.ReactNode; hint?: React.ReactNode; children?: React.ReactNode;
  stack?: boolean; disabled?: boolean; badge?: string; keep?: boolean;
}) {
  return (
    <div id={id ? `set-${id}` : undefined}
      className={cn("sp-set-row px-4 sm:px-5 py-3.5 scroll-mt-28", disabled && "opacity-55",
        stack ? "space-y-2.5" : "flex items-center gap-4 min-h-[60px]")}>
      <div className={cn("min-w-0", !stack && "flex-1")}>
        <p className="text-sm font-semibold text-[#17151F] flex items-center gap-1">
          <span className="min-w-0">{label}</span>
          {hint && !keep && <Hint label={typeof label === "string" ? label : "this setting"}>{hint}</Hint>}
          {badge && <span className="ml-1 text-[11px] font-bold uppercase tracking-wide text-[#5B3FD0] bg-[#EEE8FD] px-2 py-0.5 rounded-full">{badge}</span>}
        </p>
        {hint && keep && <p className="text-xs text-[#6B6680] mt-0.5 leading-relaxed">{hint}</p>}
      </div>
      {children !== undefined && (stack ? <div>{children}</div> : <div className="flex-shrink-0 max-w-[60%] flex justify-end">{children}</div>)}
    </div>
  );
}

// ─── Switch ───────────────────────────────────────────────────────────────────
export function Switch({ on, onChange, label, disabled }: {
  on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean;
}) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled}
      onClick={() => onChange(!on)}
      className={cn(
        "relative inline-flex w-[46px] h-[28px] rounded-full transition-colors duration-200 flex-shrink-0",
        "focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3FD0] focus-visible:ring-offset-2 disabled:cursor-not-allowed",
        on ? "bg-[#7D5CEF]" : "bg-[#E3DFEC]",
      )}>
      <span className={cn(
        "absolute top-[3px] w-[22px] h-[22px] rounded-full bg-white shadow-[0_1px_3px_rgba(22,18,40,.25)] transition-transform duration-200",
        on ? "translate-x-[21px]" : "translate-x-[3px]",
      )} />
    </button>
  );
}

// ─── Pickers & fields ────────────────────────────────────────────────────────
/** Local editing copy that follows the saved value when it changes from outside. */
export function useSynced<T>(value: T): [T, (v: T) => void] {
  const [v, setV] = useState(value);
  const [prev, setPrev] = useState(value);
  if (value !== prev) { setPrev(value); setV(value); }
  return [v, setV];
}
/**
 * Saves typed text on its own: 1.2 s after typing stops, and if the field goes away
 * (page change, tab closed) before it lost focus. Leaving the field still saves at once.
 */
function useAutoCommit(v: string, value: string, onCommit: (v: string) => void, clean: (v: string) => string = (x) => x) {
  const sent = useRef(value);
  const latest = useRef({ v, value, onCommit, clean });
  useEffect(() => { latest.current = { v, value, onCommit, clean }; });
  useEffect(() => { sent.current = value; }, [value]);
  const commit = useCallback(() => {
    const { v: cur, value: saved, onCommit: send, clean: fix } = latest.current;
    const next = fix(cur);
    if (next !== saved && next !== sent.current) { sent.current = next; send(next); }
  }, []);
  useEffect(() => {
    if (clean(v) === value) return;
    const t = setTimeout(commit, 1200);
    return () => clearTimeout(t);
  }, [v, value, commit, clean]);
  useEffect(() => {
    const flush = () => commit();
    window.addEventListener("pagehide", flush);
    return () => { window.removeEventListener("pagehide", flush); flush(); };
  }, [commit]);
  return commit;
}
const trimText = (x: string) => x.trim();

const fieldBase =
  "h-10 rounded-full bg-[#F5F3FA] text-sm text-[#17151F] placeholder:text-[#9893A8] focus:outline-none focus:ring-2 focus:ring-[#5B3FD0]/40 transition-shadow";

export function Select<T extends string | number>({ value, options, onChange, label, wide }: {
  value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string; wide?: boolean;
}) {
  return (
    <div className="relative">
      <select aria-label={label} value={String(value)}
        onChange={e => {
          const raw = e.target.value;
          const opt = options.find(o => String(o.value) === raw);
          if (opt) onChange(opt.value);
        }}
        className={cn(fieldBase, "appearance-none pl-4 pr-9 font-semibold cursor-pointer max-w-full truncate", wide ? "w-full" : "w-auto")}
        style={{ WebkitAppearance: "none" }}>
        {options.map(o => <option key={String(o.value)} value={String(o.value)}>{o.label}</option>)}
      </select>
      <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#6B6680] pointer-events-none" />
    </div>
  );
}

/** Text that saves when you leave the field, press Enter, or stop typing for a moment. */
export function TextField({ value, onCommit, label, placeholder, type = "text", wide, maxLength, mono, align = "left" }: {
  value: string; onCommit: (v: string) => void; label: string; placeholder?: string;
  type?: string; wide?: boolean; maxLength?: number; mono?: boolean; align?: "left" | "right";
}) {
  const [v, setV] = useSynced(value);
  const commit = useAutoCommit(v, value, onCommit, trimText);
  return (
    <input aria-label={label} type={type} value={v} placeholder={placeholder} maxLength={maxLength}
      onChange={e => setV(e.target.value)} onBlur={commit}
      onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setV(value); }}
      className={cn(fieldBase, "px-4", wide ? "w-full" : "w-[220px] sm:w-[280px] xl:w-[340px] max-w-full", mono && "tracking-wide",
        align === "right" && "text-right")} />
  );
}

export function NumberField({ value, onCommit, label, min, max, step = 1, suffix }: {
  value: number; onCommit: (v: number) => void; label: string; min: number; max: number; step?: number; suffix?: string;
}) {
  const [v, setV] = useSynced(String(value));
  function commit() {
    let n = Number(v);
    if (!Number.isFinite(n) || v.trim() === "") n = value;
    n = Math.min(max, Math.max(min, n));
    setV(String(n));
    if (n !== value) onCommit(n);
  }
  return (
    <div className="relative inline-flex items-center">
      <input aria-label={label} type="number" inputMode="decimal" min={min} max={max} step={step} value={v}
        onChange={e => setV(e.target.value)} onBlur={commit}
        onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
        className={cn(fieldBase, "w-[110px] pl-4 text-right tabular-nums font-semibold", suffix ? "pr-12" : "pr-4")} />
      {suffix && <span className="absolute right-4 text-xs font-semibold text-[#6B6680] pointer-events-none">{suffix}</span>}
    </div>
  );
}

export function TextArea({ value, onCommit, label, placeholder, rows = 4, maxLength, mono }: {
  value: string; onCommit: (v: string) => void; label: string; placeholder?: string; rows?: number; maxLength?: number; mono?: boolean;
}) {
  const [v, setV] = useSynced(value);
  const commit = useAutoCommit(v, value, onCommit);
  return (
    <div>
      <textarea aria-label={label} value={v} rows={rows} placeholder={placeholder} maxLength={maxLength}
        onChange={e => setV(e.target.value)}
        onBlur={commit}
        className={cn("w-full px-4 py-3 rounded-[16px] bg-[#F5F3FA] text-sm text-[#17151F] placeholder:text-[#9893A8] leading-relaxed",
          "focus:outline-none focus:ring-2 focus:ring-[#5B3FD0]/40 resize-y")} />
      {maxLength && <p className="text-xs text-[#6B6680] text-right mt-1 tabular-nums">{v.length}/{maxLength}</p>}
    </div>
  );
}

/** Segmented control (like macOS appearance pickers). */
export function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex p-1 rounded-full bg-[#F5F3FA] gap-1 flex-wrap">
      {options.map(o => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
          className={cn("h-8 px-3.5 rounded-full text-xs font-bold transition-colors",
            value === o.value ? "bg-white text-[#5B3FD0] shadow-[0_1px_3px_rgba(22,18,40,.12)]" : "text-[#4A4658] hover:text-[#17151F]")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Small "coming soon" row. */
export function SoonRow({ id, label, hint }: { id?: string; label: string; hint: string }) {
  return <Row id={id} label={label} hint={hint} badge="Coming soon" disabled />;
}
