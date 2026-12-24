"use client";

/**
 * The studio's watermark editor, shared by Photo Selection and AI Face Search (Faisal 5-DEC-2026: clean, one column).
 * A big preview on one of the studio's own photos, then: what the mark is (studio name or logo), how big and
 * how strong, and where it sits — a spot from the 9, then dragged anywhere by mouse or finger (or arrow keys).
 * Every change is saved at once and the preview follows it.
 */
import { useRef, useState } from "react";
import { ImageUp, Loader2, Trash2 } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { notify } from "@/components/feedback";

export type Mark = {
  watermarkKind?: "text" | "logo"; watermarkText?: string; watermarkLogo?: string;
  watermarkPos?: string; watermarkSize?: number; watermarkOpacity?: number; watermarkX?: number | null; watermarkY?: number | null;
};

/** Where the 9 spots sit (0 = left / top edge, 100 = right / bottom edge), the same sums as the server. */
const SPOTS = [0, 50, 100].flatMap(y => [0, 50, 100].map(x => ({ x, y })));
const SPOT_NAME: Record<string, string> = { "0,0": "Top left", "50,0": "Top", "100,0": "Top right", "0,50": "Left", "50,50": "Middle", "100,50": "Right", "0,100": "Bottom left", "50,100": "Bottom", "100,100": "Bottom right" };
const fromPos = (p?: string) => {
  const s = p ?? "cc";
  return { x: s[1] === "l" ? 0 : s[1] === "r" ? 100 : 50, y: s[0] === "t" ? 0 : s[0] === "b" ? 100 : 50 };
};

export function WatermarkEditor({ mark, studio, photo, save, bare }: {
  /** No heading and no line under it (the page around it says them) */ bare?: boolean; mark: Mark; studio: string; photo: string; save: (patch: Partial<Mark>) => void;
}) {
  const kind = mark.watermarkKind === "logo" && mark.watermarkLogo ? "logo" : "text";
  const [at, setAt] = useState(() => (mark.watermarkX != null && mark.watermarkY != null ? { x: mark.watermarkX, y: mark.watermarkY } : fromPos(mark.watermarkPos)));
  const [drag, setDrag] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const markEl = useRef<HTMLElement>(null);
  const [size, setSize] = useState(mark.watermarkSize ?? 30);
  const [strength, setStrength] = useState(mark.watermarkOpacity ?? 55);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const later = (patch: Partial<Mark>) => { if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => save(patch), 450); };
  const moveTo = (x: number, y: number, now = false) => {
    const p = { x: Math.min(100, Math.max(0, Math.round(x))), y: Math.min(100, Math.max(0, Math.round(y))) };
    setAt(p);
    if (now) save({ watermarkX: p.x, watermarkY: p.y }); else later({ watermarkX: p.x, watermarkY: p.y });
  };
  /** Where on the mark it was picked up, so it moves with the pointer without jumping (Faisal 5-DEC-2026). */
  const grab = useRef({ dx: 0, dy: 0 });
  /** Only the mark itself (and a little around it) can be picked up; a press elsewhere on the photo does nothing. */
  function start(e: React.PointerEvent) {
    const m = markEl.current?.getBoundingClientRect();
    if (!m) return;
    const pad = 14;
    if (e.clientX < m.left - pad || e.clientX > m.right + pad || e.clientY < m.top - pad || e.clientY > m.bottom + pad) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    grab.current = { dx: e.clientX - (m.left + m.width / 2), dy: e.clientY - (m.top + m.height / 2) };
    setDrag(true);
  }
  /** The mark's middle follows the pointer (minus where it was picked up); the same 0–100 the server uses. */
  function follow(e: React.PointerEvent) {
    const b = box.current?.getBoundingClientRect(), m = markEl.current?.getBoundingClientRect();
    if (!b || !m) return;
    const free = { w: Math.max(1, b.width - m.width), h: Math.max(1, b.height - m.height) };
    const cx = e.clientX - grab.current.dx, cy = e.clientY - grab.current.dy;
    moveTo(((cx - b.left - m.width / 2) / free.w) * 100, ((cy - b.top - m.height / 2) / free.h) * 100);
  }
  const [hover, setHover] = useState(false);
  function over(e: React.PointerEvent) {
    if (drag) return follow(e);
    const m = markEl.current?.getBoundingClientRect();
    setHover(!!m && e.clientX >= m.left - 14 && e.clientX <= m.right + 14 && e.clientY >= m.top - 14 && e.clientY <= m.bottom + 14);
  }
  const text = (mark.watermarkText ?? "").trim() || studio || "Your studio";

  async function upload(f: File | undefined) {
    if (!f) return;
    if (!/^image\/(png|webp)$/.test(f.type)) return notify("Use a PNG or WebP logo with a see-through background.", { error: true });
    if (f.size > 2 * 1024 * 1024) return notify("This file is larger than 2 MB. Please use a smaller logo.", { error: true });
    setBusy(true);
    const form = new FormData(); form.append("file", f);
    const r = await apiFetch(`${API}/face-search/watermark-logo`, { method: "POST", body: form }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r?.ok || !d.url) return notify(d.message || "Could not upload the logo. Please try again.", { error: true });
    save({ watermarkLogo: d.url, watermarkKind: "logo" });
    if (d.hasAlpha === false) notify("This logo has a solid background. A PNG with a see-through background looks better.");
  }

  // The mark on the preview: the same place and size sums as the photos the client gets.
  const place: React.CSSProperties = { position: "absolute", left: `${at.x}%`, top: `${at.y}%`, transform: `translate(-${at.x}%, -${at.y}%)`, opacity: strength / 100 };
  const pill = (on: boolean) => cn("flex-1 h-9 rounded-full text-[13px] font-semibold transition-all", on ? "bg-white text-[#17151F] shadow-[0_1px_3px_rgba(22,18,40,.14)]" : "text-[#6B6680] hover:text-[#17151F]");

  return (
    <section aria-label="Watermark" className={bare ? undefined : "mb-5"}>
      {!bare && <h3 className="px-1 mb-2 text-[13px] font-bold text-[#4A4658]">Watermark</h3>}
      <div className="bg-white rounded-[20px] overflow-hidden shadow-[0_1px_2px_rgba(22,18,40,.05),0_8px_24px_rgba(22,18,40,.05)]">
        {/* Preview on one of your photos */}
        <div ref={box} tabIndex={0} role="application" aria-label={`Preview. The watermark is ${at.x}% across and ${at.y}% down. Drag it, or use the arrow keys.`}
          onPointerDown={start} onPointerMove={over} onPointerLeave={() => setHover(false)}
          onPointerUp={() => setDrag(false)} onPointerCancel={() => setDrag(false)}
          onDragStart={e => e.preventDefault()}
          onKeyDown={e => { const k = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[e.key]; if (k) { e.preventDefault(); const n = e.shiftKey ? 10 : 2; moveTo(at.x + k[0] * n, at.y + k[1] * n); } }}
          className={cn("relative w-full aspect-[3/2] bg-[#1E1C26] overflow-hidden select-none touch-none focus:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-[#7D5CEF]/50", drag ? "cursor-grabbing" : hover ? "cursor-grab" : "cursor-default")}
          style={{ containerType: "inline-size" }}>
          {photo
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={photo} alt="" referrerPolicy="no-referrer" draggable={false} className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none" />
            : <div className="absolute inset-0 bg-gradient-to-br from-[#2B3A36] via-[#55706A] to-[#C9D6D1]" />}
          {kind === "logo" && mark.watermarkLogo
            // eslint-disable-next-line @next/next/no-img-element
            ? <img ref={markEl as React.RefObject<HTMLImageElement>} src={mark.watermarkLogo} alt="" draggable={false} className={cn("pointer-events-none object-contain", !drag && "transition-[left,top,transform,width,opacity] duration-200")} style={{ ...place, width: `${size}cqw`, maxHeight: "40cqw", outline: drag || hover ? "1.5px dashed rgba(255,255,255,.85)" : undefined, outlineOffset: 4 }} />
            : <span ref={markEl as React.RefObject<HTMLSpanElement>} className={cn("pointer-events-none font-bold text-white whitespace-nowrap leading-none", !drag && "transition-[left,top,transform,font-size,opacity] duration-200")} style={{ ...place, fontSize: `${(size * 0.1267).toFixed(2)}cqw`, textShadow: "0 0 .3cqw rgba(0,0,0,.6)", outline: drag || hover ? "1.5px dashed rgba(255,255,255,.85)" : undefined, outlineOffset: 4 }}>{text}</span>}
          {/* A light grid while dragging, to line it up */}
          {drag && <span aria-hidden className="absolute inset-0 pointer-events-none" style={{ backgroundImage: "linear-gradient(rgba(255,255,255,.28) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.28) 1px, transparent 1px)", backgroundSize: "33.333% 33.333%" }} />}
          <span className="absolute left-3 bottom-3 h-6 px-2.5 rounded-full bg-black/45 backdrop-blur text-white text-[11px] font-semibold inline-flex items-center pointer-events-none">{drag ? "Moving…" : "Drag the mark to move it"}</span>
        </div>

        <div className="divide-y divide-[#EEEBF4]">
          {/* What the mark is */}
          <div className="px-4 py-3.5 space-y-3">
            <div role="radiogroup" aria-label="Watermark shows" className="flex p-1 rounded-full bg-[#F1EFF6]">
              <button type="button" role="radio" aria-checked={kind === "text"} onClick={() => save({ watermarkKind: "text" })} className={pill(kind === "text")}>Studio name</button>
              <button type="button" role="radio" aria-checked={kind === "logo"} onClick={() => (mark.watermarkLogo ? save({ watermarkKind: "logo" }) : file.current?.click())} className={pill(kind === "logo")}>Logo</button>
            </div>
            {kind === "text" ? (
              <input defaultValue={mark.watermarkText ?? ""} maxLength={40} placeholder={studio || "Your studio name"} aria-label="Watermark text"
                onBlur={e => { if (e.target.value.trim() !== (mark.watermarkText ?? "")) save({ watermarkText: e.target.value.trim() }); }}
                className="w-full h-11 px-4 rounded-[12px] bg-[#F5F3FA] text-[15px] outline-none border border-transparent focus:bg-white focus:border-[#7D5CEF]" />
            ) : (
              <div className="flex items-center gap-3">
                <span className="w-16 h-11 rounded-[12px] flex items-center justify-center overflow-hidden flex-shrink-0 bg-[repeating-conic-gradient(#C9C4D6_0_25%,#E6E2EE_0_50%)] bg-[length:10px_10px]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={mark.watermarkLogo} alt="Your watermark logo" className="max-w-full max-h-full object-contain p-1" />
                </span>
                <p className="flex-1 min-w-0 text-[12.5px] text-[#6B6680] leading-snug">PNG or WebP with a see-through background, up to 2 MB.</p>
                <button type="button" onClick={() => file.current?.click()} disabled={busy} className="h-9 px-3.5 rounded-full bg-[#F1EFF6] text-[#17151F] text-[13px] font-semibold inline-flex items-center gap-1.5 flex-shrink-0 disabled:opacity-60">
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImageUp className="w-4 h-4" />}Change
                </button>
                <button type="button" aria-label="Remove logo" onClick={() => save({ watermarkLogo: "", watermarkKind: "text" })} className="w-9 h-9 rounded-full bg-[#FDECEF] text-[#C2304F] flex items-center justify-center flex-shrink-0"><Trash2 className="w-4 h-4" /></button>
              </div>
            )}
            {kind === "text" && busy && <p className="text-[12.5px] text-[#6B6680] inline-flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" />Uploading your logo…</p>}
            <input ref={file} type="file" accept="image/png,image/webp" className="hidden" onChange={e => { void upload(e.target.files?.[0]); e.target.value = ""; }} />
          </div>

          {/* How big and how strong */}
          <div className="px-4 py-3.5 space-y-3">
            <Slider label="Size" value={size} min={5} max={80} onChange={v => { setSize(v); later({ watermarkSize: v }); }} />
            <Slider label="Strength" value={strength} min={10} max={100} onChange={v => { setStrength(v); later({ watermarkOpacity: v }); }} />
          </div>

          {/* Where it sits */}
          <div className="px-4 py-3.5 flex items-center gap-4">
            <div className="flex-1 min-w-0">
              <p className="text-[14px] font-medium text-[#17151F]">Place</p>
              <p className="text-[12.5px] text-[#6B6680] mt-0.5">{SPOT_NAME[`${at.x},${at.y}`] ?? `Moved by hand · ${at.x}% across, ${at.y}% down`}</p>
            </div>
            <div role="radiogroup" aria-label="Where the watermark sits" className="grid grid-cols-3 gap-1 p-1 rounded-[14px] bg-[#F1EFF6] w-[114px] flex-shrink-0">
              {SPOTS.map(p => {
                const on = at.x === p.x && at.y === p.y;
                return (
                  <button key={`${p.x},${p.y}`} type="button" role="radio" aria-checked={on} aria-label={SPOT_NAME[`${p.x},${p.y}`]} title={SPOT_NAME[`${p.x},${p.y}`]}
                    onClick={() => moveTo(p.x, p.y, true)}
                    className={cn("h-8 rounded-[10px] flex items-center justify-center transition-colors", on ? "bg-[#7D5CEF]" : "bg-white hover:bg-[#EEE8FD]")}>
                    <span className={cn("w-2 h-2 rounded-full", on ? "bg-white" : "bg-[#C9C2DA]")} />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
      {!bare && <p className="px-1 mt-2 text-xs text-[#6B6680] leading-relaxed">Pick a spot, then drag the mark on the preview to move it a little. Changes are saved at once.</p>}
    </section>
  );
}

function Slider({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <label className="flex items-center gap-3">
      <span className="w-[68px] text-[14px] font-medium text-[#17151F]">{label}</span>
      <input type="range" min={min} max={max} value={value} onChange={e => onChange(Number(e.target.value))} aria-label={label}
        className="flex-1 min-w-0 h-9 accent-[#7D5CEF] cursor-pointer" />
      <span className="w-10 text-right text-[13px] font-semibold tabular-nums text-[#6B6680]">{value}%</span>
    </label>
  );
}
