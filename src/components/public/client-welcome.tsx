"use client";

/**
 * The client's welcome screen (Faisal 6-DEC-2026, his phone mock-up): the studio in a glass pill, the
 * program's photo as album prints, what to do, two chips, one line of hello and one big button. Nothing else.
 * Used by photo choosing and music choosing, so both look the same.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowRight, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { coverPos, coverZoom } from "@/lib/cover-focus";
import { continueWelcome, OPENING_MOVE } from "@/lib/opening-to-welcome";

export function studioNameSize(name: string) {
  const n = (name ?? "").trim().length;
  return n <= 12 ? 21 : n <= 16 ? 20 : n <= 20 ? 18.5 : n <= 26 ? 17 : n <= 32 ? 15.5 : 14.5;
}

export function StudioMark({ name, logo, size, ring }: { name: string; logo?: string | null; size: number; ring?: boolean }) {
  const [bad, setBad] = useState(false);
  const box = { width: size, height: size };
  if (logo && !bad) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={logo} alt="" onError={() => setBad(true)} style={box} className={cn("flex-shrink-0 rounded-full object-contain bg-white p-[3px]", ring && "ring-1 ring-black/[.06] shadow-[0_1px_3px_rgba(22,18,40,.10)]")} />;
  }
  return <span aria-hidden style={box} className={cn("flex-shrink-0 rounded-full flex items-center justify-center font-bold text-white bg-gradient-to-br from-[#0B7F60] to-[#14A37C]", size >= 40 ? "text-[16px]" : "text-[14px]")}>{(name.trim()[0] ?? "S").toUpperCase()}</span>;
}

/**
 * The cover as a soft light behind the welcome: drawn once, very small, and simply stretched. (A live blur over the whole
 * screen had to be worked out again for every frame, which made phones stutter.)
 */
function SoftLight({ src }: { src: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const i = new Image();
    i.referrerPolicy = "no-referrer"; i.src = src;
    i.decode().then(() => {
      const c = ref.current, x = c?.getContext("2d");
      if (!c || !x) return;
      const k = Math.max(c.width / i.naturalWidth, c.height / i.naturalHeight), w = i.naturalWidth * k, h = i.naturalHeight * k;
      // Down to a few dots and up again: soft on every phone, also where a canvas has no blur of its own
      const t = document.createElement("canvas"); t.width = 9; t.height = 12;
      const y = t.getContext("2d");
      if (!y) return;
      y.drawImage(i, (9 - (w * 9) / c.width) / 2, (12 - (h * 12) / c.height) / 2, (w * 9) / c.width, (h * 12) / c.height);
      x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high";
      x.drawImage(t, 0, 0, c.width, c.height);
      c.dataset.on = "1";
    }).catch(() => undefined);
  }, [src]);
  return <canvas ref={ref} width={72} height={96} aria-hidden="true" className="absolute inset-0 w-full h-full saturate-[1.2] opacity-0 transition-opacity duration-[1200ms] ease-out data-[on]:opacity-60" />;
}

/** The big picture comes over the small one once the prints lie still, and only when it is unpacked. */
const sharpLater = (el: HTMLImageElement | null) => {
  if (!el?.complete || !el.naturalWidth || el.dataset.soon) return;
  el.dataset.soon = "1";
  setTimeout(() => el.decode().catch(() => undefined).then(() => { el.dataset.on = "1"; }), OPENING_MOVE + 100);
};

type Focus = Parameters<typeof coverPos>[0];

export function ClientWelcome({ studio, logo, pic, picSmall, focus, art, label, title, chips, hello, button, onStart, cta, leaving, onClose, closeLabel = "Close", fixed, showBrand }: {
  studio: string; logo?: string | null;
  /** The photo, big (fades in over the small one once loaded) */
  pic?: string; picSmall?: string; focus?: Focus;
  /** Shown in the photo's place when there is no photo */
  art?: React.ReactNode;
  label?: string; title: string;
  chips: { icon: React.ElementType; text: string; strong?: boolean }[];
  /** "Hi Ayesha, your photos are ready." */
  hello: React.ReactNode;
  button?: string; onStart?: () => void;
  /** The page's own button(s) in place of the usual one (Face Search keeps its "Find my photos" button) */
  cta?: React.ReactNode;
  /** Sliding away after Start */
  leaving?: boolean;
  onClose?: () => void; closeLabel?: string;
  /** Cover the whole window (a page of its own) instead of its box */
  fixed?: boolean;
  /** "Sent with StuPanel" under the button (Free trial and plans without hide_branding) */
  showBrand?: boolean;
}) {
  const small = picSmall || pic || "";
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { if (root.current) continueWelcome(root.current); }, []);
  return (
    <div ref={root} className={cn("sp-welcome inset-0 z-[70] bg-[#0D0908] text-white overflow-hidden", fixed ? "fixed" : "absolute", leaving && "sp-welcome-out pointer-events-none")}>
      {/* The photo's own colours, blurred, as a soft light behind everything */}
      {small && <SoftLight src={small} />}
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(13,9,8,.2),rgba(13,9,8,.5)_42%,rgba(13,9,8,.96)_64%)]" />

      <div className="relative h-full max-w-md mx-auto flex flex-col pt-[max(18px,calc(env(safe-area-inset-top)+10px))] pb-[max(26px,calc(env(safe-area-inset-bottom)+14px))]">
        {/* The studio: a glass pill that hugs its logo and name */}
        <div className="sp-drop relative px-3 flex-shrink-0 flex justify-center">
          <div className={cn("inline-flex items-center gap-3 max-w-full py-1.5 pl-1.5 pr-5 rounded-full bg-[linear-gradient(180deg,rgba(255,255,255,.16),rgba(255,255,255,.06))] ring-1 ring-white/25 shadow-[inset_0_1px_0_rgba(255,255,255,.14),0_10px_24px_-14px_rgba(0,0,0,.7)]", onClose && "max-w-[calc(100%-96px)]")}>
            <span className="sp-glow rounded-full flex-shrink-0"><StudioMark name={studio} logo={logo} size={48} /></span>
            <span className="min-w-0 font-extrabold tracking-[-0.02em] truncate" style={{ fontSize: studioNameSize(studio) }}>{studio}</span>
          </div>
          {onClose && <button type="button" onClick={onClose} aria-label={closeLabel} className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/12 ring-1 ring-white/15 hover:bg-white/20 flex items-center justify-center transition-colors"><X className="w-[18px] h-[18px]" /></button>}
        </div>

        {/* The photo as album prints: two behind fan out, the photo itself on top */}
        {pic || small ? (
          <div className="relative flex-1 min-h-[220px] flex items-center justify-center px-14 pt-7 pb-9">
            <div data-w="stack" className="relative h-full max-h-[330px] aspect-[292/392]">
              {[0, 1].map(i => (
                <span key={i} data-w={i ? "r" : "l"} aria-hidden="true" className={cn("absolute inset-0 rounded-[20px] overflow-hidden border-[5px] border-[#efe8e2] bg-[#2c211d] shadow-[0_20px_40px_-20px_rgba(0,0,0,.8)]", i ? "sp-print-r" : "sp-print-l")}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={small} alt="" referrerPolicy="no-referrer" draggable={false} className="w-full h-full object-cover opacity-55 blur-[1px]" style={coverPos(focus)} />
                </span>
              ))}
              <div data-w="f" className="sp-print-in absolute inset-0 rounded-[20px] overflow-hidden border-[6px] border-white bg-[#2c211d] shadow-[0_28px_50px_-20px_rgba(0,0,0,.9)]">
                <div className="absolute inset-0" style={coverZoom(focus)}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img data-w="small" decoding="sync" src={small} alt="" aria-hidden="true" referrerPolicy="no-referrer" draggable={false} className="absolute inset-0 w-full h-full object-cover" style={coverPos(focus)} />
                  {pic && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={pic} alt="" referrerPolicy="no-referrer" draggable={false} fetchPriority="high" decoding="async" onContextMenu={e => e.preventDefault()}
                      ref={sharpLater} onLoad={e => sharpLater(e.currentTarget)}
                      className="sp-sharp sp-breathe absolute inset-0 w-full h-full object-cover" style={coverPos(focus)} />
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : <div className="relative flex-1 min-h-[220px] flex items-center justify-center px-10 pt-7 pb-9">{art}</div>}

        <div className="px-6 flex-shrink-0 text-center">
          {label && <p className="sp-rise text-[14px] font-medium text-white/70" style={{ animationDelay: "380ms" }}>{label}</p>}
          <h1 className="sp-rise mt-1.5 text-[34px] leading-[1.04] pb-[0.14em] font-extrabold tracking-[-0.03em] line-clamp-2 [text-wrap:balance]" style={{ animationDelay: "420ms" }}>{title}</h1>
          {chips.length > 0 && (
            <div className="sp-rise mt-3 flex flex-wrap justify-center gap-2" style={{ animationDelay: "480ms" }}>
              {chips.map(c => (
                <span key={c.text} className={cn("h-[30px] px-3 rounded-full ring-1 text-[13px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap", c.strong ? "bg-[#F5A623]/[.18] ring-[#F5A623]/45 text-[#FFD48A]" : "bg-white/[.10] ring-white/20")}>
                  <c.icon className="w-3.5 h-3.5" />{c.text}
                </span>
              ))}
            </div>
          )}
          <p className="sp-rise mt-4 text-[15px] leading-[1.45] text-white/88 line-clamp-3" style={{ animationDelay: "530ms" }}>{hello}</p>
          {cta ? <div className="sp-rise mt-6" style={{ animationDelay: "600ms" }}>{cta}</div> : <button type="button" onClick={onStart}
            className="sp-rise mt-6 w-full h-[50px] rounded-full bg-white text-[#0F2E2A] text-[16px] font-bold inline-flex items-center justify-center gap-2 shadow-[0_16px_34px_-16px_rgba(0,0,0,.6)] active:scale-[.97] transition-transform duration-150 group" style={{ animationDelay: "600ms" }}>
            {button}<ArrowRight className="w-[18px] h-[18px] transition-transform duration-200 group-hover:translate-x-0.5" />
          </button>}
          {showBrand && <p className="sp-rise mt-3 text-[12px] text-white/45" style={{ animationDelay: "650ms" }}>Sent with <b className="font-bold text-white/65">StuPanel</b></p>}
        </div>
      </div>
    </div>
  );
}

/** For a welcome without a photo (music): a record that turns slowly, the studio's logo in its middle. */
export function RecordArt({ studio, logo }: { studio: string; logo?: string | null }) {
  return (
    <div className="sp-print-in relative aspect-square h-full max-h-[300px] max-w-full">
      <span aria-hidden className="absolute -inset-6 rounded-full bg-[#1FAE7E]/25 blur-3xl" />
      <div className="sp-spin-slow relative w-full h-full rounded-full shadow-[0_30px_60px_-24px_rgba(0,0,0,.9)]"
        style={{ background: "repeating-radial-gradient(circle at 50% 50%, #161212 0 2px, #221b1a 2px 4px), radial-gradient(circle at 30% 25%, rgba(255,255,255,.18), transparent 45%)" }}>
        <span aria-hidden className="absolute inset-0 rounded-full bg-[conic-gradient(from_200deg,transparent_0_20%,rgba(255,255,255,.14)_28%,transparent_36%_70%,rgba(255,255,255,.08)_78%,transparent_86%)]" />
        <span className="absolute inset-[31%] rounded-full bg-gradient-to-br from-[#0B7F60] to-[#14A37C] ring-[6px] ring-[#0d0908] flex items-center justify-center overflow-hidden">
          <StudioMark name={studio} logo={logo} size={64} />
        </span>
      </div>
    </div>
  );
}
