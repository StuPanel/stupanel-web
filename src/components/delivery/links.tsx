"use client";

/**
 * Files that live somewhere else and came as a link (another Google Drive, YouTube…): a film plays here and is saved
 * here; a folder opens here; anything else opens where it lives.
 */
import { useState } from "react";
import { Download, ExternalLink, Folder, Link2, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { downloadOf, linkFrame, linkKind, linkStill, type LinkKind } from "@/lib/delivery";
import { BackButton, FilmBox, FullPage, PILL, SaveTop } from "./kit";

export type DeliveryLink = { id: string; title: string; url: string | null };
type Item = { id: string; title: string; url: string; k: LinkKind };

const itemsOf = (links: DeliveryLink[]): Item[] => links.filter((l): l is DeliveryLink & { url: string } => !!l.url && /^https?:\/\//i.test(l.url))
  .map(l => { const k = linkKind(l.url); return { id: l.id, url: l.url, k, title: l.title?.trim() || (k.kind === "folder" ? "Your files" : k.kind === "other" ? `Your files on ${k.place}` : "Your film") }; });

export function DeliveryLinks({ links, title, headClass }: { links: DeliveryLink[]; title: string; headClass: string }) {
  const items = itemsOf(links);
  const [open, setOpen] = useState<Item | null>(null);
  if (!items.length) return null;
  const tiles = items.filter(i => i.k.kind === "file" || i.k.kind === "youtube"), rows = items.filter(i => !tiles.includes(i));
  return (
    <section aria-label={title} className="space-y-4 sm:space-y-5">
      <h2 className={headClass}>{title}</h2>
      {tiles.length > 0 && (
        <div className={cn("grid gap-3 sm:gap-4", tiles.length > 1 && "grid-cols-2", tiles.length > 2 && "lg:grid-cols-3")}>
          {tiles.map((i, n) => <LinkTile key={i.id} i={i} big={tiles.length === 1} onOpen={() => setOpen(i)} className={cn(tiles.length > 1 && tiles.length % 2 === 1 && n === 0 && "col-span-2 lg:col-span-1")} />)}
        </div>
      )}
      {rows.length > 0 && (
        <ul className="bg-white rounded-[24px] divide-y divide-[#E8EFED] shadow-[0_1px_2px_rgba(15,46,42,.05)] overflow-hidden">
          {rows.map(i => {
            const Icon = i.k.kind === "folder" ? Folder : Link2;
            const inside = (
              <>
                <span className="w-11 h-11 rounded-[14px] bg-[#E3F4EE] text-[#0B7F60] flex items-center justify-center flex-shrink-0"><Icon className="w-5 h-5" aria-hidden="true" /></span>
                <span className="flex-1 min-w-0"><span className="block text-[16px] font-bold text-[#0F2E2A] [overflow-wrap:anywhere] leading-snug">{i.title}</span><span className="block text-[13px] text-[#4A6762]">{i.k.kind === "folder" ? "A folder. See and save the files" : `Opens in ${i.k.place}`}</span></span>
                <span className="h-10 px-4 rounded-full bg-[#EEF4F2] text-[14px] font-bold text-[#0F2E2A] inline-flex items-center gap-1.5 flex-shrink-0">Open{i.k.kind === "other" && <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />}</span>
              </>
            );
            const cls = "w-full px-4 py-3.5 flex items-center gap-3.5 text-left hover:bg-[#F7FAF9] transition-colors";
            return <li key={i.id}>{i.k.kind === "folder" ? <button type="button" onClick={() => setOpen(i)} className={cls}>{inside}</button> : <a href={i.url} target="_blank" rel="noopener noreferrer" className={cls}>{inside}</a>}</li>;
          })}
        </ul>
      )}
      {open && <LinkPage i={open} onClose={() => setOpen(null)} />}
    </section>
  );
}

function LinkTile({ i, big, onOpen, className }: { i: Item; big: boolean; onOpen: () => void; className?: string }) {
  const [ok, setOk] = useState(false);
  const still = linkStill(i.k, big ? 1600 : 800);
  return (
    <button type="button" onClick={onOpen} aria-label={`Open ${i.title}`} className={cn("group relative block w-full overflow-hidden rounded-[20px] bg-[radial-gradient(120%_90%_at_80%_0%,#1E5A4D_0%,#0B1F1B_62%)] text-left aspect-video", big && "!rounded-[24px] lg:aspect-[21/9]", className)}>
      {/* A private file has no still: the dark tile stays */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {still && <img src={still} alt="" referrerPolicy="no-referrer" decoding="async" loading="lazy" onLoad={e => setOk(e.currentTarget.naturalWidth > 60)} className={cn("absolute inset-0 w-full h-full object-cover transition-[opacity,transform] duration-500 group-hover:scale-[1.02]", ok ? "opacity-100" : "opacity-0")} />}
      <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-3/5 bg-[linear-gradient(180deg,rgba(11,15,14,0),rgba(11,15,14,.88))]" />
      <span className={cn("absolute flex items-center text-white", big ? "inset-x-4 bottom-4 sm:inset-x-6 sm:bottom-6 gap-3.5" : "inset-x-3 bottom-3 gap-2.5")}>
        <span className={cn("rounded-full bg-white text-[#0F2E2A] flex items-center justify-center flex-shrink-0", big ? "w-14 h-14" : "w-9 h-9")}><Play className={cn(big ? "w-5 h-5" : "w-3.5 h-3.5", "ml-0.5")} fill="currentColor" aria-hidden="true" /></span>
        <span className="min-w-0">
          <span className={cn("block font-bold truncate", big ? "text-[19px] sm:text-[22px]" : "text-[14px]")}>{i.title}</span>
          <span className={cn("block truncate text-white/85", big ? "text-[14px]" : "text-[12px]")}>{i.k.place}</span>
        </span>
      </span>
    </button>
  );
}

function LinkPage({ i, onClose }: { i: Item; onClose: () => void }) {
  const folder = i.k.kind === "folder", frame = linkFrame(i.k)!;
  return (
    <FullPage label={i.title} dark onClose={onClose}>
      <div className={cn("max-w-[1120px] mx-auto sm:px-6", folder ? "h-full flex flex-col pb-4" : "pb-16")}>
        <div className="px-4 sm:px-0 py-3 flex items-center gap-3"><BackButton dark onClick={onClose} /><p className="min-w-0 flex-1 truncate text-[15px] font-bold">{i.title}</p>{i.k.kind === "file" && !i.k.key && <SaveTop href={downloadOf(i.k.id)} label={`Save ${i.title}`} />}</div>
        {!folder ? <FilmBox src={frame} title={i.title} still={i.k.kind === "file" ? i.k.id : undefined} /> : <div className="relative overflow-hidden sm:rounded-[24px] flex-1 min-h-[320px] bg-white">
          <iframe src={frame} title={i.title} allow="autoplay; fullscreen; encrypted-media" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" className="absolute inset-0 w-full h-full border-0" />
        </div>}
        <div className={cn("px-4 sm:px-0 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 flex-shrink-0", folder ? "mt-4" : "mt-6")}>
          <p className="flex-1 min-w-0 text-[14px] leading-relaxed text-white/75">
            {folder ? "Tap a file to see it and save it. To save the whole folder at once, open it in Google Drive." : i.k.kind === "file" ? "The saved file has the full quality; here it plays a little lighter." : ""}
          </p>
          <div className="flex flex-col sm:flex-row gap-2.5">
            {i.k.kind === "file" && !i.k.key && <a href={downloadOf(i.k.id)} target="_blank" rel="noopener noreferrer" className={cn(PILL, "h-[54px] px-7 text-[16px] bg-white hover:bg-white/90 text-[#0F2E2A]")}><Download className="w-5 h-5" aria-hidden="true" />Save it</a>}
            <a href={i.url} target="_blank" rel="noopener noreferrer" className={cn(PILL, "h-[54px] px-6 text-[15px]", folder ? "bg-white hover:bg-white/90 text-[#0F2E2A]" : "bg-white/15 hover:bg-white/25 text-white")}><ExternalLink className="w-4 h-4" aria-hidden="true" />Open in {i.k.place}</a>
          </div>
        </div>
      </div>
    </FullPage>
  );
}
