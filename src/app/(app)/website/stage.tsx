"use client";
/**
 * The website beside its settings. One and the same frame everywhere, so nothing reloads: beside the work column on a
 * computer, over the whole window when it is enlarged, and over the page on a phone.
 */
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, EyeOff, Maximize2, Monitor, Smartphone } from "lucide-react";
import { inputCls } from "@/components/ui/form-kit";
import { cn } from "@/lib/utils";
import { Pick2 } from "./ed-kit";

export type Device = "computer" | "phone";
/** A text of the website opened right where it stands: its box, in the frame's own measure. */
export type TextSpot = { key: string; x: number; y: number; w: number; h: number; label: string; value: string; usual: string; max: number; long: boolean };

/** Is the window wide enough for the menu, the settings and the website side by side? */
export function useWide() {
  const [wide, setWide] = useState<boolean | null>(null);
  useEffect(() => { const m = window.matchMedia("(min-width: 1024px)"), on = () => setWide(m.matches); on(); m.addEventListener("change", on); return () => m.removeEventListener("change", on); }, []);
  return wide;
}

export function Stage({ slug, address, frameRef, where, device, onDevice, onBig, onClose, onHide, still, hint, instead, spot, onSpot, onSpotClose }: {
  slug: string; address: string; frameRef: React.RefObject<HTMLIFrameElement | null>;
  /** beside the settings, over everything, or away (still loaded) */ where: "beside" | "over" | "away";
  device: Device; onDevice: (d: Device) => void; onBig: () => void; onClose: () => void; onHide: () => void;
  /** The line beside it is being dragged */ still: boolean; hint?: string; /** Shown in place of the website (Google's result) */ instead?: React.ReactNode;
  spot: TextSpot | null; onSpot: (v: string) => void; onSpotClose: () => void;
}) {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    if (!box) return;
    const ro = new ResizeObserver(([e]) => { if (e.contentRect.width) setSize({ w: e.contentRect.width, h: e.contentRect.height }); });
    ro.observe(box);
    return () => ro.disconnect();
  }, [box]);
  // The frame is made the first time it is seen, then stays.
  const [made, setMade] = useState(false);
  if (where !== "away" && !instead && !made) setMade(true);
  const over = where === "over";
  useEffect(() => {
    if (!over) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", key); document.body.style.overflow = ""; };
  }, [over, onClose]);
  const phone = device === "phone";
  // A computer is drawn at least 1280 wide and made smaller; a phone keeps the shape of a phone (390 × 844),
  // a little bigger when there is room. Only in a very low window it is cut shorter.
  const w = phone ? 390 : Math.max(1280, size.w), rim = phone ? 16 : 2;
  const scale = !size.w ? 0.5 : phone ? Math.min(1.25, (size.w - rim) / 390, Math.max(0.55, (size.h - rim) / 844)) : (size.w - rim) / w;
  const h = !size.h ? 844 : phone ? Math.min(844, (size.h - rim) / scale) : (size.h - rim) / scale;
  return (
    <aside aria-label="Your website" role={over ? "dialog" : undefined} aria-modal={over || undefined}
      className={cn("we-stage", over ? "fixed inset-0 z-[60] bg-[#F5F3FA]" : where === "beside" ? "hidden lg:flex flex-1 px-5 xl:px-6 pb-5" : "hidden")}>
      <div className={cn("we-stagebar", over && "px-3 sm:px-5 bg-white border-b border-[#E4E0EC]")}>
        {over && <button type="button" onClick={onClose} aria-label="Back to editing" className="we-btn plain sm"><ArrowLeft className="w-4 h-4" aria-hidden />Back<span className="hidden sm:inline -ml-1">to editing</span></button>}
        {instead && !over ? <p className="we-help">How others see it</p> : <>
          <Pick2 label="Size of the preview" value={device} onPick={onDevice} className={cn("!bg-[#E9E5F2]", over && "mx-auto")} options={[["computer", <span key="c" className="inline-flex items-center gap-1.5"><Monitor className="w-4 h-4" aria-hidden /><span className={over ? "max-sm:sr-only" : "max-xl:sr-only"}>Computer</span></span>], ["phone", <span key="p" className="inline-flex items-center gap-1.5"><Smartphone className="w-4 h-4" aria-hidden /><span className={over ? "max-sm:sr-only" : "max-xl:sr-only"}>Phone</span></span>]]} />
          {over ? <span className="we-help hidden md:block truncate max-w-[30vw]">{address}</span> : <>
            <span className="we-help flex-1 text-right truncate max-2xl:invisible">{hint}</span>
            <button type="button" onClick={onHide} className="we-ico" aria-label="Hide the preview" title="Hide the preview"><EyeOff className="w-[18px] h-[18px]" aria-hidden /></button>
            <button type="button" onClick={onBig} className="we-btn plain sm"><Maximize2 className="w-4 h-4" aria-hidden />Enlarge</button>
          </>}
        </>}
      </div>
      {instead && !over && <div className="flex-1 min-h-0 overflow-y-auto">{instead}</div>}
      <div ref={setBox} className={cn("flex-1 min-h-0 flex justify-center items-center overflow-hidden relative", over && "m-3 sm:m-5", instead && !over && "hidden")}>
        {made && (
          <div className={cn("relative overflow-hidden bg-white flex-none", phone ? "rounded-[30px] border-[8px] border-[#17151F]" : "rounded-[16px] border border-[#DAD5E4]")}
            style={{ width: phone ? 390 * scale + rim : "100%", height: phone ? h * scale + rim : "100%", boxShadow: "0 20px 50px -24px rgba(22,18,40,.4)" }}>
            <iframe ref={frameRef} src={`/site/${slug}?preview=1`} title="Preview of your website" className={cn("border-0 absolute left-0 top-0 origin-top-left", still && "pointer-events-none")} style={{ width: w, height: h, transform: `scale(${scale})` }} />
            {spot && !over && <SpotBox key={spot.key} spot={spot} scale={scale} room={{ w: phone ? 390 * scale : size.w, h: h * scale }} onChange={onSpot} onClose={onSpotClose} />}
          </div>
        )}
      </div>
    </aside>
  );
}

/** Typing over a text right on the website. */
function SpotBox({ spot, scale, room, onChange, onClose }: { spot: TextSpot; scale: number; room: { w: number; h: number }; onChange: (v: string) => void; onClose: () => void }) {
  const [v, setV] = useState(spot.value);
  const el = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  useEffect(() => { el.current?.focus({ preventScroll: true }); el.current?.select(); }, []);
  const W = Math.min(340, room.w - 16), H = spot.long ? 210 : 132;
  const left = Math.min(Math.max(8, spot.x * scale), Math.max(8, room.w - W - 8)), under = (spot.y + spot.h) * scale + 8;
  const top = under + H < room.h ? under : Math.max(8, spot.y * scale - H - 8);
  const box = { ref: el, value: v, maxLength: spot.max, placeholder: spot.usual, "aria-label": spot.label, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => { setV(e.target.value); onChange(e.target.value); } };
  return (
    <div role="dialog" aria-label={`Change: ${spot.label}`} className="absolute z-10 bg-white rounded-[16px] p-3" style={{ left, top, width: W, boxShadow: "var(--we-pop), 0 0 0 1px var(--we-line)" }}
      onKeyDown={e => { if (e.key === "Escape" || (e.key === "Enter" && !spot.long && !e.nativeEvent.isComposing)) { e.stopPropagation(); e.preventDefault(); onClose(); } }}>
      <p className="we-cap mb-1.5 flex justify-between gap-3"><span className="truncate">{spot.label}</span><span className="tabular-nums">{v.length} / {spot.max}</span></p>
      {spot.long ? <textarea {...box} rows={4} className={cn(inputCls, "h-auto py-2 resize-none leading-relaxed")} /> : <input {...box} className={inputCls} />}
      <div className="mt-2 flex justify-end"><button type="button" onClick={onClose} className="we-btn plain sm">Done</button></div>
    </div>
  );
}
