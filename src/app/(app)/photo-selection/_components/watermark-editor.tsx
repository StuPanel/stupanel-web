"use client";

/**
 * The watermark on a selection's photos, in the selection's settings (Faisal 5-DEC-2026: clean, one column).
 * A big preview on one of the studio's own photos, then: what the mark is (studio name or logo), how big and
 * how strong, and where it sits. Every change is saved at once and the preview follows it.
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

export function WatermarkEditor({ mark, studio, photo, save }: {
  mark: Mark; studio: string; photo: string; save: (patch: Partial<Mark>) => void;
}) {
  const kind = mark.watermarkKind === "logo" && mark.watermarkLogo ? "logo" : mark.watermarkKind ?? "text";
  const at = mark.watermarkX != null && mark.watermarkY != null ? { x: mark.watermarkX, y: mark.watermarkY } : fromPos(mark.watermarkPos);
  const [size, setSize] = useState(mark.watermarkSize ?? 30);
  const [strength, setStrength] = useState(mark.watermarkOpacity ?? 55);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const later = (patch: Partial<Mark>) => { if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => save(patch), 450); };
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
    <section aria-label="Watermark" className="mb-5">
      <h3 className="px-1 mb-2 text-[13px] font-bold text-[#4A4658]">Watermark</h3>
      <div className="bg-white rounded-[20px] overflow-hidden shadow-[0_1px_2px_rgba(22,18,40,.05),0_8px_24px_rgba(22,18,40,.05)]">
        {/* Preview on one of your photos */}
        <div className="relative w-full aspect-[3/2] bg-[#1E1C26] overflow-hidden" style={{ containerType: "inline-size" }}>
          {photo
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={photo} alt="" referrerPolicy="no-referrer" className="absolute inset-0 w-full h-full object-cover" />
            : <div className="absolute inset-0 bg-gradient-to-br from-[#2B3A36] via-[#55706A] to-[#C9D6D1]" />}
          {kind === "logo" && mark.watermarkLogo
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={mark.watermarkLogo} alt="" className="pointer-events-none object-contain transition-all duration-200" style={{ ...place, width: `${size}cqw`, maxHeight: "40cqw" }} />
            : <span className="pointer-events-none font-bold text-white whitespace-nowrap leading-none transition-all duration-200" style={{ ...place, fontSize: `${(size * 0.1267).toFixed(2)}cqw`, textShadow: "0 0 .3cqw rgba(0,0,0,.6)" }}>{text}</span>}
          <span className="absolute left-3 bottom-3 h-6 px-2.5 rounded-full bg-black/45 backdrop-blur text-white text-[11px] font-semibold inline-flex items-center">Preview</span>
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
            {([["Size", size, 5, 80, (v: number) => { setSize(v); later({ watermarkSize: v }); }], ["Strength", strength, 10, 100, (v: number) => { setStrength(v); later({ watermarkOpacity: v }); }]] as const).map(([label, v, min, max, set]) => (
              <label key={label} className="flex items-center gap-3">
                <span className="w-[68px] text-[14px] font-medium text-[#17151F]">{label}</span>
                <input type="range" min={min} max={max} value={v} onChange={e => set(Number(e.target.value))} aria-label={label}
                  className="flex-1 min-w-0 h-9 accent-[#7D5CEF] cursor-pointer" />
                <span className="w-10 text-right text-[13px] font-semibold tabular-nums text-[#6B6680]">{v}%</span>
              </label>
            ))}
          </div>

          {/* Where it sits */}
          <div className="px-4 py-3.5 flex items-center gap-4">
            <div className="flex-1 min-w-0">
              <p className="text-[14px] font-medium text-[#17151F]">Place</p>
              <p className="text-[12.5px] text-[#6B6680] mt-0.5">{SPOT_NAME[`${at.x},${at.y}`] ?? "Custom"}</p>
            </div>
            <div role="radiogroup" aria-label="Where the watermark sits" className="grid grid-cols-3 gap-1 p-1 rounded-[14px] bg-[#F1EFF6] w-[114px] flex-shrink-0">
              {SPOTS.map(p => {
                const on = at.x === p.x && at.y === p.y;
                return (
                  <button key={`${p.x},${p.y}`} type="button" role="radio" aria-checked={on} aria-label={SPOT_NAME[`${p.x},${p.y}`]} title={SPOT_NAME[`${p.x},${p.y}`]}
                    onClick={() => save({ watermarkX: p.x, watermarkY: p.y })}
                    className={cn("h-8 rounded-[10px] flex items-center justify-center transition-colors", on ? "bg-[#7D5CEF]" : "bg-white hover:bg-[#EEE8FD]")}>
                    <span className={cn("w-2 h-2 rounded-full", on ? "bg-white" : "bg-[#C9C2DA]")} />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
      <p className="px-1 mt-2 text-xs text-[#6B6680] leading-relaxed">Changes are saved at once and show on the client&apos;s photos right away.</p>
    </section>
  );
}
