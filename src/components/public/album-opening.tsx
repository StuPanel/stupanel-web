"use client";

import { useLayoutEffect, useRef } from "react";
import { leaveOpening } from "@/lib/opening-to-welcome";

/** The picture may be there before the page's script is (it is in the page's own HTML). */
const showWhenIn = (el: HTMLImageElement | null) => { if (el?.complete && el.naturalWidth) el.dataset.on = "1"; };

/** While a client's album is opening: three album prints shuffle softly on the same dark backdrop as the
 *  welcome screen, so the page never looks like empty photo boxes and flows straight into the welcome. */
export function AlbumOpening({ text = "Opening your album", pic, solid }: {
  text?: string;
  /** The cover: shown in the front print as soon as it is there */
  pic?: string;
  /** Dark from the first moment (a page of its own): fading in showed a white page first */
  solid?: boolean;
}) {
  const root = useRef<HTMLDivElement>(null);
  // The welcome screen after it takes over the prints from where they are
  useLayoutEffect(() => { const el = root.current; return () => { if (el) leaveOpening(el); }; }, []);
  return (
    <div ref={root} style={solid ? { animation: "none" } : undefined} className="sp-ld fixed inset-0 z-[70] bg-[#0D0908] text-white flex flex-col items-center justify-center overflow-hidden" role="status" aria-live="polite">
      <div aria-hidden="true" className="sp-ld-glow absolute left-1/2 top-[44%] w-[520px] h-[520px] rounded-full bg-[radial-gradient(closest-side,rgba(125,206,189,.16),rgba(194,120,90,.08)_55%,transparent)]" />
      <div aria-hidden="true" data-o="stack" className="relative w-[118px] aspect-[292/392]">
        <span data-o="l" className="sp-ld-l absolute inset-0 rounded-[10px] bg-[#2c211d] border-[2.5px] border-[#f3ece6]/85 shadow-[0_16px_30px_-16px_rgba(0,0,0,.9)]" />
        <span data-o="r" className="sp-ld-r absolute inset-0 rounded-[10px] bg-[#2c211d] border-[2.5px] border-[#f3ece6]/85 shadow-[0_16px_30px_-16px_rgba(0,0,0,.9)]" />
        <span data-o="f" className="sp-ld-f absolute inset-0 rounded-[10px] overflow-hidden border-[3px] border-white bg-[linear-gradient(160deg,#3a2a24,#1c1412)] shadow-[0_22px_40px_-18px_rgba(0,0,0,.95)]">
          {pic && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={pic} alt="" referrerPolicy="no-referrer" fetchPriority="high" draggable={false} ref={showWhenIn} onLoad={e => showWhenIn(e.currentTarget)}
              className="absolute inset-0 w-full h-full object-cover opacity-0 transition-opacity duration-500 data-[on]:opacity-100" />
          )}
          <span className="sp-ld-sheen absolute inset-y-0 -left-full w-full bg-[linear-gradient(100deg,transparent,rgba(255,255,255,.16),transparent)]" />
        </span>
      </div>
      <p data-o="text" className="relative mt-9 text-[14px] font-semibold tracking-[-0.01em] text-white/80 inline-flex items-end gap-[3px]">
        {text}
        <span className="sp-ld-dot mb-[5px] w-[3px] h-[3px] rounded-full bg-current" />
        <span className="sp-ld-dot mb-[5px] w-[3px] h-[3px] rounded-full bg-current" style={{ animationDelay: ".18s" }} />
        <span className="sp-ld-dot mb-[5px] w-[3px] h-[3px] rounded-full bg-current" style={{ animationDelay: ".36s" }} />
      </p>
    </div>
  );
}
