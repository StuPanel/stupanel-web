"use client";

/**
 * What an editor needs before starting (Faisal 23-DEC-2026): the names for the video and when each day is shot.
 * Used on the member's editing page and on the no-login work link.
 */
import { CalendarDays, Copy } from "lucide-react";
import { notify } from "@/components/feedback";
import { cn } from "@/lib/utils";
import { fmtDate, localDateStr } from "@/lib/format";

export type EditStart = { open: boolean; from: string | null; items: Record<string, string> } | null | undefined;
export type EditDay = { name: string | null; date: string | null };
export type EditNames = { bride: string; groom: string; other: string } | null | undefined;

/** Before the shoot: from when they can start ("" once it is open). */
export const waitsFor = (start: EditStart) => (start && !start.open && start.from ? fmtDate(start.from) : "");

export function ShootDays({ days, className }: { days: EditDay[]; className?: string }) {
  if (!days.length) return null;
  const today = localDateStr();
  return (
    <ul className={cn("divide-y divide-[#EEEBF4]", className)}>
      {days.map((d, i) => {
        const date = (d.date ?? "").slice(0, 10), past = !!date && date < today, now = date === today;
        return (
          <li key={i} className="flex items-center gap-3 py-2.5">
            <CalendarDays className="w-4 h-4 text-[#6B6680] flex-shrink-0" aria-hidden />
            <span className="flex-1 min-w-0 text-[14.5px] font-semibold text-[#17151F] break-words">{d.name || "Program day"}</span>
            <span className="text-right">
              <span className="block text-[14px] text-[#17151F] tabular-nums">{date ? fmtDate(date) : "No date yet"}</span>
              {date && <span className={cn("block text-[12px]", past || now ? "text-[#14613F]" : "text-[#6B6680]")}>{now ? "Today" : past ? "Shot" : "Still to come"}</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function NamesForVideo({ names }: { names: EditNames }) {
  if (!names) return null;
  const rows = [["Bride", names.bride], ["Groom", names.groom], ["Other words", names.other]].filter(r => r[1]);
  // Copied, not typed again: the spelling in the trailer must be the studio's.
  const copy = async (v: string) => { try { await navigator.clipboard.writeText(v); notify("Copied"); } catch { notify("Couldn't copy", { error: true }); } };
  return (
    <dl className="divide-y divide-[#EEEBF4]">
      {rows.map(([k, v]) => (
        <div key={k} className="flex items-center gap-3 py-1.5">
          <dt className="w-24 flex-shrink-0 text-[13px] text-[#6B6680]">{k}</dt>
          <dd className="flex-1 min-w-0 text-[16px] font-bold text-[#17151F] break-words">{v}</dd>
          <button type="button" onClick={() => copy(v)} aria-label={`Copy ${v}`} className="w-11 h-11 rounded-full flex items-center justify-center text-[#6B6680] hover:bg-[#F5F3FA]"><Copy className="w-4 h-4" /></button>
        </div>
      ))}
    </dl>
  );
}
