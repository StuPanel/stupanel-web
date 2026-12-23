"use client";
/**
 * The live preview beside the website editor. For Design it is large, with a computer and a phone size; elsewhere a
 * phone. On small screens it opens over the page. It is always the same frame, so nothing reloads when it changes.
 */
import { useEffect, useState } from "react";
import { EyeOff, Monitor, Smartphone, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type Device = "computer" | "phone";
export function SitePreviewPane({ slug, frameRef, big, peek, onPeek, show, onShow, device, onDevice, onHide, width: room, still, away }: {
  slug: string; frameRef: React.RefObject<HTMLIFrameElement | null>; big: boolean; /** Opened over the page (phones, tablets) */ peek: boolean; onPeek: (v: boolean) => void; show: boolean; onShow: (v: boolean) => void;
  /** Beside Design: the size chosen, and hiding it */ device: Device; onDevice: (d: Device) => void; onHide: () => void;
  /** A phone's width beside Design */ width: number; /** The line is being dragged: the page inside must not catch the mouse */ still: boolean; /** Put away: nothing is drawn on a wide screen */ away?: boolean;
}) {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    // The box is a new one each time the preview is shown again.
    if (!box) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(box);
    return () => ro.disconnect();
  }, [box]);
  useEffect(() => {
    if (!peek) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onPeek(false); };
    window.addEventListener("keydown", key);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", key); document.body.style.overflow = ""; };
  }, [peek, onPeek]);
  // On a phone the phone size comes first; on a computer the computer size.
  const [picked, setPicked] = useState<Device | null>(null);
  const now = peek ? picked ?? "phone" : device;
  const phone = !big && !peek ? true : now === "phone";
  const open = (show && !away) || big || peek;
  const width = phone ? 395 : 1280;
  const scale = !size.w ? 0.7 : phone ? Math.min(1, size.w / width, size.h ? Math.max(0.55, size.h / 850) : 1) : size.w / width;
  return (
    <aside aria-label="Live preview of your website" role={peek ? "dialog" : undefined} aria-modal={peek || undefined}
      className={cn(peek ? "fixed inset-0 z-[60] bg-[#E9E6F1] flex flex-col p-2.5" : big ? cn("hidden lg:flex flex-col sticky top-3 min-w-0 h-[calc(100dvh-24px)]", phone ? "flex-shrink-0 ml-auto" : "flex-1") : "hidden xl:block sticky top-6 flex-shrink-0 ml-auto")} style={big && !peek && phone ? { width: room } : undefined}>
      {!(away && !peek) && <div className={cn("flex items-center gap-2 text-[13px] font-bold text-[#4A4658]", big || peek ? "mb-2 min-h-11" : "mb-2 px-1")}>
        {big || peek ? (
          <>
            <div role="radiogroup" aria-label="Preview size" className="inline-flex rounded-[13px] bg-white p-1 shadow-[0_1px_4px_rgba(22,18,40,.1)]">
              {([["computer", "Computer", Monitor], ["phone", "Phone", Smartphone]] as const).map(([id, n, I]) => (
                <button key={id} type="button" role="radio" aria-checked={now === id} onClick={() => (peek ? setPicked(id) : onDevice(id))} className={cn("h-9 px-3 rounded-[10px] text-[13px] font-semibold inline-flex items-center gap-1.5", now === id ? "bg-[#F1EEF8] text-[#5B3FD0]" : "text-[#5F5A72]")}><I className="w-4 h-4" aria-hidden />{n}</button>
              ))}
            </div>
            <span className={cn("ml-auto text-[12.5px] font-medium text-[#5F5A72] truncate", !peek && phone && "hidden")}>Your draft, live</span>
            {!peek && <button type="button" onClick={onHide} aria-label="Hide the preview" title="Hide the preview" className={cn("h-11 px-3.5 rounded-[13px] bg-white shadow-[0_1px_4px_rgba(22,18,40,.1)] text-[13px] font-semibold text-[#4A4658] hover:text-[#17151F] inline-flex items-center gap-1.5 flex-shrink-0", phone && "ml-auto")}><EyeOff className="w-4 h-4" aria-hidden /><span className={phone ? "sr-only" : ""}>Hide</span></button>}
            {peek && <button type="button" onClick={() => onPeek(false)} aria-label="Close the preview" className="w-11 h-11 rounded-full bg-white flex items-center justify-center text-[#17151F]"><X className="w-5 h-5" /></button>}
          </>
        ) : (
          <>
            <Smartphone className="w-4 h-4" aria-hidden="true" />{show ? "Phone preview" : ""}
            <button type="button" onClick={() => onShow(!show)} aria-pressed={show} className="ml-auto h-7 px-2.5 rounded-full text-xs font-semibold text-[#5B3FD0] hover:bg-[#F1EEF8]">{show ? "Hide" : "Show"}</button>
          </>
        )}
      </div>}
      {open && (
        <div ref={setBox} className={cn(big || peek ? "flex-1 min-h-0 overflow-hidden flex justify-center" : "w-[293px] h-[611px]")}>
          <div className={cn("overflow-hidden bg-white relative", phone ? "rounded-[30px] border-[8px] border-[#17151F] box-content shadow-[0_20px_50px_rgba(22,18,40,.18)]" : "rounded-[18px] border border-[#DAD5E4] shadow-[0_20px_50px_-20px_rgba(22,18,40,.35)]")}
            style={big || peek ? (phone ? { width: (width * scale) - 16, height: Math.max(200, size.h - 16) } : { width: "100%", height: "100%" }) : { width: 277, height: 595 }}>
            <iframe ref={frameRef} src={`/site/${slug}?preview=1`} title="Website preview" className={cn("border-0 origin-top-left absolute left-0 top-0", still && "pointer-events-none")}
              style={big || peek
                ? phone ? { width, height: (size.h - 16) / ((width * scale - 16) / width), transform: `scale(${(width * scale - 16) / width})` } : { width, height: size.h / scale, transform: `scale(${scale})` }
                : { width: 395, height: 850, transform: "scale(0.7)" }} />
          </div>
        </div>
      )}
      {!big && !peek && show && <p className="text-[11px] text-[#6B6680] mt-2 px-1 w-[293px]">Your draft. Changes show here as you type.</p>}
    </aside>
  );
}
