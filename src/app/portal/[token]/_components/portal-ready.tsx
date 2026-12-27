"use client";

/** "Your photos and films are ready": the first thing the client sees on Home once a program's files are open. */
import { ArrowRight, CalendarClock } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { fmtDate, localDateStr } from "@/lib/format";
import { daysLeft } from "@/lib/delivery";
import { Cover, CoverTitle } from "./portal-cover";
import { programName, type PortalBooking } from "./portal-data";

const n = (v: number, w: string) => `${v.toLocaleString("en-US")} ${w}${v === 1 ? "" : "s"}`;
/** "photos and films", from what is really there. */
export function readyWords(b: PortalBooking): { what: string; line: string } {
  const c = b.delivery?.drive, r2 = b.delivery?.r2Files ?? [];
  const photos = (c?.photos ?? 0) + r2.filter(f => f.mimeType?.startsWith("image/")).length, films = (c?.films ?? 0) + r2.filter(f => f.mimeType?.startsWith("video/")).length;
  const links = b.delivery?.links.length ?? 0;
  return {
    what: photos && films ? "photos and films" : photos ? "photos" : films ? (films === 1 ? "film" : "films") : "files",
    line: [photos && n(photos, "photo"), films && n(films, "film"), !photos && !films && links && n(links, "link")].filter(Boolean).join(", ").replace(/, ([^,]*)$/, " and $1"),
  };
}

export function ReadyCard({ b, studio, small, onOpen }: { b: PortalBooking; studio: string; small?: boolean; onOpen: () => void }) {
  const [now] = useState(() => localDateStr());
  const { what, line } = readyWords(b);
  const until = b.delivery?.until, left = until ? daysLeft(until, now) : null, soon = left !== null && left <= 7;
  return (
    <button type="button" onClick={onOpen} className="group block w-full text-left rounded-[28px] overflow-hidden shadow-[0_1px_2px_rgba(22,18,40,.05),0_22px_48px_-30px_rgba(11,31,27,.7)] active:scale-[.995] transition-transform">
      <Cover cover={b.cover} studio={studio} className={small ? "h-[230px]" : "h-[380px] sm:h-[420px]"}>
        <span className="absolute inset-x-0 bottom-0 p-5 sm:p-7 flex flex-col sm:flex-row sm:items-end justify-between gap-4 text-white">
          <span className="min-w-0">
            <span className="block text-[14px] font-semibold text-white/85 truncate">{programName(b)}</span>
            <CoverTitle as="span" className={cn("mt-1", small ? "text-[28px]" : "text-[38px] sm:text-[48px]")}>Your {what} {what === "film" ? "is" : "are"} ready</CoverTitle>
            <span className="mt-2 block text-[14px] text-white/85 tabular-nums">{line}</span>
            {until && <span className={cn("mt-2 inline-flex items-center gap-1.5 text-[13px] font-semibold", soon ? "h-8 px-3 rounded-full bg-[#FFDF9E] text-[#5C3A00]" : "text-white/85")}><CalendarClock className="w-4 h-4" aria-hidden="true" />{soon ? (left! <= 0 ? "Last day today. Save them now" : `${left === 1 ? "1 day" : `${left} days`} left to save them`) : `Here until ${fmtDate(until)}`}</span>}
          </span>
          <span className="h-[52px] px-6 rounded-full bg-white group-hover:bg-white/90 text-[#0F2E2A] text-[16px] font-bold inline-flex items-center justify-center gap-2 flex-shrink-0 transition-colors">See and save<ArrowRight className="w-[18px] h-[18px] transition-transform group-hover:translate-x-0.5" aria-hidden="true" /></span>
        </span>
      </Cover>
    </button>
  );
}
