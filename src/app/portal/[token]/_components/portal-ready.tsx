"use client";

/**
 * Finished work on Home. New to the client: a large "Your photos and films are ready" on top. Already seen: a large
 * card only when nothing else is going on; with another program running, a quiet row lower on the page.
 */
import { ArrowRight, CalendarClock, ChevronRight, Images, Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import { fmtDate } from "@/lib/format";
import { studioDay } from "@/lib/studio-clock";
import { daysLeft } from "@/lib/delivery";
import { Cover, CoverTitle } from "./portal-cover";
import { CARD } from "./portal-todo";
import { dueOf, filesLocked, filesNew, money, programName, workDone, type PortalBooking } from "./portal-data";

const n = (v: number, w: string) => `${v.toLocaleString("en-US")} ${w}${v === 1 ? "" : "s"}`;
/** "photos and films", from what is really there. */
export function readyWords(b: PortalBooking): { what: string; line: string } {
  const c = b.delivery?.drive, r2 = b.delivery?.r2Files ?? [];
  const photos = (c?.photos ?? 0) + r2.filter(f => f.mimeType?.startsWith("image/")).length, films = (c?.films ?? 0) + r2.filter(f => f.mimeType?.startsWith("video/")).length;
  const links = b.delivery?.links.length ?? 0, other = (c ? c.photos + c.films + c.other : 0) + r2.length - photos - films;
  return {
    what: photos && films ? "photos and films" : photos ? "photos" : films ? (films === 1 ? "film" : "films") : "files",
    line: [photos && n(photos, "photo"), films && n(films, "film"), other && n(other, photos || films ? "other file" : "file"), !photos && !films && !other && links && n(links, "link")].filter(Boolean).join(", ").replace(/, ([^,]*)$/, " and $1"),
  };
}

export function ReadyCard({ b, studio, small, onOpen }: { b: PortalBooking; studio: string; small?: boolean; onOpen: () => void }) {
  const now = studioDay();
  const { what, line } = readyWords(b);
  const seen = !filesNew(b), added = b.delivery?.seenAt ? b.delivery.added ?? 0 : 0;
  const title = seen ? programName(b) : added ? (added === 1 ? "A new file is here" : `${added.toLocaleString("en-US")} new files are here`) : `Your ${what} ${what === "film" ? "is" : "are"} ready`;
  const until = b.delivery?.until, left = until ? daysLeft(until, now) : null, soon = left !== null && left <= 7;
  return (
    <button type="button" onClick={onOpen} className="group block w-full text-left rounded-[28px] overflow-hidden shadow-[0_1px_2px_rgba(22,18,40,.05),0_22px_48px_-30px_rgba(11,31,27,.7)] active:scale-[.995] transition-transform">
      <Cover cover={b.cover} studio={studio} className={small ? "h-[230px]" : "h-[380px] sm:h-[420px]"}>
        <span className="absolute inset-x-0 bottom-0 p-5 sm:p-7 flex flex-col sm:flex-row sm:items-end justify-between gap-4 text-white">
          <span className="min-w-0">
            <span className="block text-[14px] font-semibold text-white/85 truncate">{seen ? `Your ${what}` : programName(b)}</span>
            <CoverTitle as="span" className={cn("mt-1", small ? "text-[28px]" : "text-[38px] sm:text-[48px]")}>{title}</CoverTitle>
            <span className="mt-2 block text-[14px] text-white/85 tabular-nums">{line}{!workDone(b) && ". The rest is still being made"}</span>
            {until && <span className={cn("mt-2 inline-flex items-center gap-1.5 text-[13px] font-semibold", soon ? "h-8 px-3 rounded-full bg-[#FFDF9E] text-[#5C3A00]" : "text-white/85")}><CalendarClock className="w-4 h-4" aria-hidden="true" />{soon ? (left! <= 0 ? "Last day today. Save them now" : `${left === 1 ? "1 day" : `${left} days`} left to save them`) : `Here until ${fmtDate(until)}`}</span>}
          </span>
          <span className="h-[52px] px-6 rounded-full bg-white group-hover:bg-white/90 text-[#0F2E2A] text-[16px] font-bold inline-flex items-center justify-center gap-2 flex-shrink-0 transition-colors">See and save<ArrowRight className="w-[18px] h-[18px] transition-transform group-hover:translate-x-0.5" aria-hidden="true" /></span>
        </span>
      </Cover>
    </button>
  );
}

/** One finished program among others: a small picture, what is in it, and how long it stays. */
export function FilesRow({ b, studio, onOpen }: { b: PortalBooking; studio: string; onOpen: () => void }) {
  const locked = filesLocked(b), { what, line } = readyWords(b), until = b.delivery?.until;
  return (
    <button type="button" onClick={onOpen} className={cn(CARD, "w-full p-2.5 flex items-center gap-3.5 text-left hover:-translate-y-0.5 transition-transform")}>
      <Cover cover={b.cover} studio={studio} dim="none" className="w-[84px] h-[64px] rounded-[14px] flex-shrink-0">
        {!b.cover && <span className="absolute inset-0 flex items-center justify-center text-white/70"><Images className="w-5 h-5" aria-hidden="true" /></span>}
      </Cover>
      <span className="flex-1 min-w-0">
        <span className="block text-[15px] font-bold text-[#17151F] truncate">{programName(b)}</span>
        <span className="block text-[13px] text-[#6B6680] truncate tabular-nums">{locked ? `${what.charAt(0).toUpperCase()}${what.slice(1)} ready` : line || "Your files"}</span>
        {locked ? <span className="mt-0.5 text-[12.5px] font-semibold text-[#B42347] flex items-center gap-1 tabular-nums"><Lock className="w-3.5 h-3.5" aria-hidden="true" />{money(dueOf(b), b.currency)} to open them</span>
          : until && <span className="block text-[12.5px] text-[#6B6680] tabular-nums">Here until {fmtDate(until)}</span>}
      </span>
      <span className="hidden sm:inline-flex h-9 px-4 rounded-full bg-[#F1EFF6] text-[13px] font-bold text-[#17151F] items-center">{locked ? "See how" : "Open"}</span>
      <ChevronRight className="w-4 h-4 text-[#9A95A8] flex-shrink-0 sm:hidden" aria-hidden="true" />
    </button>
  );
}
