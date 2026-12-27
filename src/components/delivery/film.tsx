"use client";

/** One film: it plays here in Google Drive's own player, and is saved with the browser's normal download. */
import { useState } from "react";
import { Download, ExternalLink, Play } from "lucide-react";
import { bytesText, downloadOf, drivePageOf, filmLine, playerOf, type Film } from "@/lib/delivery";
import { isTouch } from "@/lib/delivery-save";
import { cn } from "@/lib/utils";
import { BackButton, FilmTile, FullPage, Pic, PILL } from "./kit";

export function FilmPage({ films, start, onClose }: { films: Film[]; start: string; onClose: () => void }) {
  const [id, setId] = useState(start);
  const [on, setOn] = useState(false);
  const f = films.find(x => x.id === id) ?? films[0];
  const rest = films.filter(x => x.id !== f.id);
  return (
    <FullPage label={f.title} dark onClose={onClose}>
      <div className="max-w-[1120px] mx-auto sm:px-6 pb-16">
        <div className="px-4 sm:px-0 py-3 flex items-center gap-3"><BackButton dark onClick={onClose} /><p className="min-w-0 truncate text-[15px] font-bold">{f.title}</p></div>
        <div className={cn("relative bg-black overflow-hidden sm:rounded-[24px]", f.tall ? "mx-auto h-[min(72dvh,760px)] aspect-[9/16] max-w-full" : "w-full aspect-video")}>
          {on ? (
            <iframe key={f.id} src={playerOf(f.id)} title={f.title} allow="autoplay; fullscreen; encrypted-media" allowFullScreen referrerPolicy="no-referrer" className="absolute inset-0 w-full h-full border-0" />
          ) : (
            <button type="button" onClick={() => setOn(true)} aria-label={`Play ${f.title}`} className="group absolute inset-0">
              <Pic id={f.id} px={1600} film eager className="absolute inset-0 w-full h-full !bg-[#16201E]" />
              <span aria-hidden="true" className="absolute inset-0 bg-black/20" />
              <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[72px] h-[72px] rounded-full bg-white text-[#0F2E2A] flex items-center justify-center transition group-hover:scale-105"><Play className="w-7 h-7 ml-1" fill="currentColor" /></span>
            </button>
          )}
        </div>
        <div className="px-4 sm:px-0 mt-6 flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="flex-1 min-w-0">
            <h1 className="text-[24px] sm:text-[28px] font-bold tracking-[-0.01em] leading-tight [overflow-wrap:anywhere]">{f.title}</h1>
            <p className="mt-1 text-[14px] text-white/75 tabular-nums">{filmLine(f)}</p>
          </div>
          <a href={downloadOf(f.id)} target="_blank" rel="noopener noreferrer" className={cn(PILL, "h-[54px] px-7 text-[16px] bg-white hover:bg-white/90 text-[#0F2E2A]")}><Download className="w-5 h-5" aria-hidden="true" />Save film, {bytesText(f.size)}</a>
        </div>
        <p className="px-4 sm:px-0 mt-4 max-w-[640px] text-[14px] leading-relaxed text-white/75">
          The saved film has the full quality; here it plays a little lighter. {f.size > 1.5 * 1024 ** 3 && isTouch() ? "It is large for a phone: use Wi-Fi and check your free space, or open this page on a computer. " : ""}
          Not playing yet? A new film can need some time at Google first.{" "}
          <a href={drivePageOf(f.id)} target="_blank" rel="noopener noreferrer" className="font-bold text-white underline underline-offset-4 whitespace-nowrap">Open in Google Drive<ExternalLink className="inline w-3.5 h-3.5 ml-1 -mt-0.5" aria-hidden="true" /></a>
        </p>
        {rest.length > 0 && (
          <section className="px-4 sm:px-0 mt-9" aria-label="More films">
            <h2 className="mb-3 text-[16px] font-bold">Watch next</h2>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {rest.map(x => <FilmTile key={x.id} f={x} className="aspect-video" onOpen={() => { setOn(false); setId(x.id); document.querySelector("[role=dialog]")?.scrollTo({ top: 0 }); }} />)}
            </div>
          </section>
        )}
      </div>
    </FullPage>
  );
}
