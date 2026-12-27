"use client";

/** Until when the files stay, and the studio's own words with the delivery. */
import { useState } from "react";
import { CalendarClock, CalendarX2, MessageCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { fmtDate, localDateStr } from "@/lib/format";
import { daysLeft } from "@/lib/delivery";
import { waLink } from "@/lib/portal-session";

const leftText = (n: number) => (n <= 0 ? "Today is the last day" : n === 1 ? "Tomorrow is the last day" : `${n} days left`);

/** A calm line; in the last week it stands out, because then it is easy to lose everything. */
export function UntilNote({ until, onSave }: { until?: string | null; onSave?: () => void }) {
  const [now] = useState(() => localDateStr());
  if (!until) return null;
  const n = daysLeft(until, now), soon = n <= 7;
  return (
    <div role={soon ? "alert" : undefined} className={cn("rounded-[24px] p-4 sm:px-6 sm:py-5 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5", soon ? "bg-[#FFF1D6] text-[#5C3A00]" : "bg-white text-[#0F2E2A] shadow-[0_1px_2px_rgba(15,46,42,.05)]")}>
      <span className="flex items-center gap-3.5 flex-1 min-w-0">
        <span className={cn("w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0", soon ? "bg-[#FFDF9E]" : "bg-[#E3F4EE] text-[#0B7F60]")}><CalendarClock className="w-5 h-5" aria-hidden="true" /></span>
        <span className="min-w-0">
          <span className="block text-[16px] font-bold leading-snug">{soon ? `${leftText(n)}. Save your files now` : `These files stay here until ${fmtDate(until)}`}</span>
          <span className={cn("block text-[14px] leading-snug", soon ? "text-[#704A08]" : "text-[#4A6762]")}>{soon ? `After ${fmtDate(until)} they can no longer be opened or saved here.` : "Save your own copy before that. After that day they are gone from here."}</span>
        </span>
      </span>
      {onSave && <button type="button" onClick={onSave} className={cn("h-11 px-5 rounded-full text-[14px] font-bold flex-shrink-0 transition active:scale-[.98]", soon ? "bg-[#5C3A00] hover:bg-[#452B00] text-white" : "bg-[#EEF4F2] hover:bg-[#E3F4EE] text-[#0F2E2A]")}>Save everything</button>}
    </div>
  );
}

export function StudioNote({ note, studio }: { note?: string | null; studio: string }) {
  if (!note?.trim()) return null;
  return (
    <figure className="rounded-[24px] bg-white p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,46,42,.05)]">
      <blockquote className="text-[16px] leading-relaxed text-[#0F2E2A] whitespace-pre-line [overflow-wrap:anywhere]">{note.trim()}</blockquote>
      <figcaption className="mt-2 text-[13px] font-semibold text-[#4A6762]">{studio}</figcaption>
    </figure>
  );
}

/** The last day is over. */
export function FilesOver({ until, studio, phone, program }: { until?: string | null; studio: string; phone?: string | null; program: string }) {
  const wa = waLink(phone ?? undefined, `Hi ${studio}, the files of ${program} are no longer on the page. Can I still get them?`);
  return (
    <section className="rounded-[26px] bg-white p-7 sm:p-10 text-center shadow-[0_1px_2px_rgba(15,46,42,.05)]">
      <span className="mx-auto w-14 h-14 rounded-full bg-[#EEF4F2] text-[#4A6762] flex items-center justify-center"><CalendarX2 className="w-6 h-6" aria-hidden="true" /></span>
      <h2 className="mt-4 text-[20px] sm:text-[22px] font-extrabold text-[#0F2E2A]">These files are no longer here</h2>
      <p className="mt-1.5 mx-auto max-w-[440px] text-[15px] leading-relaxed text-[#4A6762]">{until ? `They were kept until ${fmtDate(until)}. ` : ""}If you still need them, ask {studio}.</p>
      {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="mt-5 h-12 px-6 rounded-full bg-[#1F8A5B] hover:bg-[#19744C] text-white text-[15px] font-bold inline-flex items-center gap-2"><MessageCircle className="w-4 h-4" aria-hidden="true" />Ask on WhatsApp</a>}
    </section>
  );
}
