"use client";

/**
 * A program's delivery: the cover, the films, the photos by event, and "keep it all". The same page for the client
 * (inside the portal) and for family (their own link).
 */
import { useMemo, useState } from "react";
import { Download, File as FileIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { buildDelivery, bytesText, count, downloadOf, whatIsIn, type DeliveryFile, type DeliveryLook } from "@/lib/delivery";
import type { Size } from "@/lib/delivery-save";
import { FilmTile, Pic, PILL } from "./kit";
import { AlbumPage } from "./photos";
import { FilmPage } from "./film";
import { SaveAllPage } from "./save-all";
import { DeliveryLinks, type DeliveryLink } from "./links";
import { StoredFiles, type StoredFile } from "./stored";
import { StudioNote, UntilNote } from "./until";

type Open = { k: "album"; key: string } | { k: "film"; id: string } | null;
type Many = { photos: DeliveryFile[]; whole: boolean; title: string; size?: Size } | null;
const FILMS = 7;

export function DeliveryHome({ files, look, links = [], stored = [], note, until, studio, name, dates, cover, store, displayClass, children }: {
  files: DeliveryFile[];
  /** The studio's order and names. */
  look?: DeliveryLook | null;
  /** Files that came as a link (another Drive, YouTube…). */
  links?: DeliveryLink[];
  /** Files kept in StuPanel's own storage. */
  stored?: StoredFile[];
  note?: string | null; until?: string | null;
  studio: string; name: string; dates?: string;
  cover?: { url: string; x: number; y: number } | null;
  /** Remembers on this device what is saved already. */
  store: string; displayClass: string;
  /** Under "Keep it all" (the family link). */
  children?: React.ReactNode;
}) {
  const d = useMemo(() => buildDelivery(files, look), [files, look]);
  const [open, setOpen] = useState<Open>(null);
  const [many, setMany] = useState<Many>(null);
  const [allFilms, setAllFilms] = useState(false);
  const main = d.films[0];
  const linked = links.filter(l => !!l.url).length;
  // Only reels: they stand side by side in their own shape, none is cut to a wide picture.
  const big = main && (!main.tall || d.films.length === 1) ? main : null;
  const rest = big ? d.films.slice(1) : d.films;
  const flat = rest.filter(f => !f.tall), tall = rest.filter(f => f.tall);
  const more = d.films.length > FILMS && !allFilms;
  const showFlat = more ? flat.slice(0, 4) : flat, showTall = more ? tall.slice(0, Math.max(2, 6 - showFlat.length)) : tall;
  // Files in StuPanel's own storage are saved one by one, so the button does not promise them too.
  const saveWord = !stored.length ? "Save everything" : d.films.length && d.photos ? "Save photos and films" : d.films.length ? "Save the films" : "Save all photos";
  const everything = () => setMany({ photos: d.albums.flatMap(a => a.photos), whole: true, title: saveWord });
  const canSave = d.photos > 0 || d.films.length > 0;
  // The studio's cover; without one, a photo of the delivery itself (never a film's still with text on it).
  const own = !cover && d.albums[0] ? d.albums[0].cover : null;
  const h2 = cn(displayClass, "text-[34px] sm:text-[44px] leading-none tracking-[-0.01em] text-[#0F2E2A]");

  const words = (
    <>
      <p className="text-[13px] sm:text-[14px] font-semibold text-white/85">{studio}</p>
      <h1 className={cn(displayClass, "mt-2 text-[46px] sm:text-[72px] lg:text-[88px] leading-[.95] tracking-[-0.015em] text-balance [overflow-wrap:anywhere]")}>{name}</h1>
      <p className="mt-3 text-[14px] sm:text-[15px] text-white/85 tabular-nums">{[dates, whatIsIn(canSave ? { ...d, others: [] } : d) || (linked || stored.length ? "Your files are ready" : "")].filter(Boolean).join(". ")}</p>
    </>
  );
  return (
    <div className="space-y-11 sm:space-y-14">
      <div className="space-y-3 sm:space-y-4">
      <div className={cn("relative isolate overflow-hidden rounded-[28px] sm:rounded-[36px] bg-[#0B1F1B] text-white", canSave ? "h-[min(66svh,560px)] min-h-[430px] sm:h-[min(70svh,620px)]" : cover ? "h-[340px] sm:h-[400px]" : "h-[240px] sm:h-[300px]")}>
        {cover
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={cover.url} alt="" referrerPolicy="no-referrer" className="absolute inset-0 w-full h-full object-cover" style={{ objectPosition: `${cover.x}% ${cover.y}%` }} />
          : own ? <Pic id={own.id} px={1600} eager className="absolute inset-0 w-full h-full !bg-[#0B1F1B] object-[50%_32%]" />
          : <span aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(120%_90%_at_80%_0%,#1E5A4D_0%,#0B1F1B_62%)]" />}
        <span aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(180deg,rgba(11,15,14,.2)_0%,rgba(11,15,14,0)_30%,rgba(11,15,14,.86)_100%)]" />
        <div className="absolute inset-x-0 bottom-0 p-5 sm:p-10 flex flex-col sm:flex-row sm:items-end justify-between gap-5 text-center sm:text-left">
          <div className="min-w-0">{words}</div>
          {canSave && (
            <div className="flex flex-col sm:flex-row gap-2.5 flex-shrink-0">
              {d.albums.length > 0
                ? <button type="button" onClick={() => setOpen({ k: "album", key: d.albums[0].key })} className={cn(PILL, "h-[54px] px-7 text-[16px] bg-white hover:bg-white/90 text-[#0F2E2A]")}>See the photos</button>
                : <button type="button" onClick={() => setOpen({ k: "film", id: main.id })} className={cn(PILL, "h-[54px] px-7 text-[16px] bg-white hover:bg-white/90 text-[#0F2E2A]")}>Watch the film{d.films.length > 1 ? "s" : ""}</button>}
              <button type="button" onClick={everything} className={cn(PILL, "h-[50px] sm:h-[54px] px-7 text-[15px] sm:text-[16px] bg-white/15 hover:bg-white/25 backdrop-blur text-white")}><Download className="w-5 h-5" aria-hidden="true" />{saveWord}</button>
            </div>
          )}
        </div>
      </div>

        <UntilNote until={until} onSave={canSave ? everything : undefined} saveWord={saveWord} />
        <StudioNote note={note} studio={studio} />
      </div>

      {main && (
        <section aria-labelledby="films" className="space-y-4 sm:space-y-5">
          <h2 id="films" className={h2}>{d.films.length === 1 ? "The film" : "Films"}</h2>
          {big && <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <FilmTile f={big} big onOpen={() => setOpen({ k: "film", id: big.id })} className={cn("col-span-2 !rounded-[24px]", big.tall ? "aspect-[3/4] sm:aspect-video" : "aspect-video", flat.length === 0 ? "lg:col-span-4 lg:aspect-[21/9]" : flat.length > 1 && "lg:row-span-2 lg:aspect-auto lg:h-full")} />
            {showFlat.map((f, i) => <FilmTile key={f.id} f={f} onOpen={() => setOpen({ k: "film", id: f.id })} className={cn("aspect-video", showFlat.length % 2 === 1 && i === showFlat.length - 1 && "max-lg:col-span-2",
              // On a computer the films beside the big one always fill their side.
              (showFlat.length < 3 || (showFlat.length === 3 && i === 2)) && "lg:col-span-2", showFlat.length === 2 && "lg:aspect-[21/9]")} />)}
          </div>}
          {showTall.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
              {showTall.map(f => <FilmTile key={f.id} f={f} onOpen={() => setOpen({ k: "film", id: f.id })} className="aspect-[4/5]" />)}
            </div>
          )}
          {more && <button type="button" onClick={() => setAllFilms(true)} className={cn(PILL, "h-12 px-6 text-[15px] bg-white hover:bg-[#EEF4F2] text-[#0F2E2A] shadow-[0_1px_2px_rgba(15,46,42,.08)]")}>Show all {d.films.length} films</button>}
        </section>
      )}

      <DeliveryLinks links={links} title={files.length ? "Also for you" : "Your files"} headClass={h2} />

      {d.albums.length > 0 && (
        <section aria-labelledby="photos" className="space-y-4 sm:space-y-5">
          <h2 id="photos" className={h2}>Photos</h2>
          <div className={cn("grid grid-cols-2 gap-x-3 gap-y-5 sm:gap-x-4", d.albums.length === 1 ? "sm:grid-cols-1" : d.albums.length === 2 ? "" : d.albums.length === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3")}>
            {d.albums.map((a, i) => (
              <button key={a.key} type="button" onClick={() => setOpen({ k: "album", key: a.key })} className={cn("group text-left min-w-0", (i === 0 && d.albums.length % 2 === 1 || d.albums.length === 1) && "col-span-2 lg:col-span-1")}>
                <span className={cn("block relative overflow-hidden rounded-[22px] sm:rounded-[24px] bg-[#DCE6E3]", d.albums.length === 1 ? "aspect-[4/3] sm:aspect-[21/9]" : i === 0 && d.albums.length % 2 === 1 ? "aspect-[3/2]" : cn("aspect-[4/5] sm:aspect-[3/2]", d.albums.length === 4 && "lg:aspect-[4/5]"))}>
                  <Pic id={a.cover.id} px={900} className="absolute inset-0 w-full h-full object-[50%_32%] group-hover:scale-[1.03] !transition-[opacity,transform] !duration-500" />
                </span>
                <span className="mt-2.5 flex items-baseline justify-between gap-2">
                  <span className="min-w-0 truncate text-[16px] font-bold text-[#0F2E2A]">{a.name}</span>
                  <span className="text-[13px] font-medium text-[#4A6762] tabular-nums whitespace-nowrap">{count(a.photos.length, "photo")}</span>
                </span>
                {a.under && <span className="block text-[13px] text-[#4A6762] truncate">{a.under}</span>}
              </button>
            ))}
          </div>
        </section>
      )}

      {d.others.length > 0 && (
        <section aria-labelledby="others" className="space-y-3">
          <h2 id="others" className="text-[17px] font-bold text-[#0F2E2A]">Other files</h2>
          <ul className="bg-white rounded-[24px] divide-y divide-[#E8EFED] shadow-[0_1px_2px_rgba(15,46,42,.05)]">
            {d.others.map(f => (
              <li key={f.id} className="px-4 py-3 flex items-center gap-3.5">
                <span className="w-10 h-10 rounded-[12px] bg-[#EEF4F2] text-[#4A6762] flex items-center justify-center flex-shrink-0"><FileIcon className="w-5 h-5" aria-hidden="true" /></span>
                <span className="flex-1 min-w-0"><span className="block text-[15px] font-bold text-[#0F2E2A] truncate">{f.name}</span><span className="block text-[13px] text-[#4A6762]">{bytesText(f.size)}</span></span>
                <a href={downloadOf(f.id)} target="_blank" rel="noopener noreferrer" aria-label={`Save ${f.name}`} className="w-11 h-11 rounded-full bg-[#EEF4F2] hover:bg-[#E3F4EE] text-[#0F2E2A] flex items-center justify-center flex-shrink-0"><Download className="w-[18px] h-[18px]" /></a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <StoredFiles files={stored} title={files.length || linked ? "More files" : "Your files"} headClass={h2} />

      <div className="space-y-4">
        {canSave && (
          <section aria-labelledby="keep" className="rounded-[28px] bg-[#0B1F1B] text-white p-6 sm:p-9 flex flex-col sm:flex-row sm:items-center gap-5 sm:gap-8">
            <div className="flex-1 min-w-0">
              <h2 id="keep" className={cn(displayClass, "text-[34px] sm:text-[44px] leading-none")}>{stored.length ? "Keep your copy" : "Keep it all"}</h2>
              <p className="mt-2.5 max-w-[560px] text-[15px] leading-relaxed text-white/80">{whatIsIn({ ...d, others: [] })}, {bytesText(d.photoBytes + d.filmBytes)}. Keep your own copy on your phone or computer.</p>
            </div>
            <button type="button" onClick={everything} className={cn(PILL, "h-[54px] px-7 text-[16px] bg-white hover:bg-white/90 text-[#0F2E2A]")}><Download className="w-5 h-5" aria-hidden="true" />{saveWord}</button>
          </section>
        )}
        {children}
      </div>

      {open?.k === "album" && <AlbumPage albums={d.albums} start={open.key} onClose={() => setOpen(null)} onSaveMany={(photos, size, title) => setMany({ photos, whole: false, size, title: `Save ${title}` })} />}
      {open?.k === "film" && <FilmPage films={d.films} start={open.id} onClose={() => setOpen(null)} />}
      {many && <SaveAllPage photos={many.photos} films={many.whole ? d.films : []} title={many.title} program={name} size={many.size} store={many.whole ? store : `${store}:some`} onClose={() => setMany(null)} />}
    </div>
  );
}
