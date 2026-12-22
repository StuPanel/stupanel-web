"use client";

/** One line of the Activity log: who, what they did, the time, and what changed (old → new). */
import { useState } from "react";
import Link from "next/link";
import { ArrowRight, LifeBuoy, Pencil, Plus, Send, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Initial } from "@/components/ui/apple";
import { ROLE_LABEL, activityHref, clock, shown, type ActivityItem, type ActivityWho } from "@/lib/activity";

export function WhoFace({ who, size = 40 }: { who: ActivityWho; size?: number }) {
  if (who.role === "support") return <span className="rounded-full bg-[#16141D] text-white flex items-center justify-center flex-shrink-0" style={{ width: size, height: size }} aria-hidden><LifeBuoy style={{ width: size * 0.45, height: size * 0.45 }} /></span>;
  // eslint-disable-next-line @next/next/no-img-element
  if (who.avatarUrl) return <img src={who.avatarUrl} alt="" width={size} height={size} loading="lazy" referrerPolicy="no-referrer" className="rounded-full object-cover flex-shrink-0 bg-[#EEE8FD]" style={{ width: size, height: size }} />;
  return <Initial name={who.name} size={size} />;
}

const MARK = {
  added: { icon: Plus, cls: "bg-[#1F8A5B]", word: "Added" }, changed: { icon: Pencil, cls: "bg-[#1F5C99]", word: "Changed" }, deleted: { icon: Trash2, cls: "bg-[#C2304F]", word: "Deleted" },
  sent: { icon: Send, cls: "bg-[#5B3FD0]", word: "Sent" }, other: { icon: Pencil, cls: "bg-[#6B6680]", word: "" },
} as const;

export function ActivityLine({ i, showDate, here }: { i: ActivityItem; /** e.g. "22 Dec" before the time */ showDate?: string; /** The record this list is already on: no link back to it. */ here?: string }) {
  const [all, setAll] = useState(false);
  const mark = MARK[i.verb] ?? MARK.other, Mark = mark.icon;
  const values = i.changes.filter(c => c.from !== undefined || c.to !== undefined);
  const names = i.changes.filter(c => c.from === undefined && c.to === undefined).map(c => c.label);
  const href = activityHref(i);
  const goes = href && !(here && href.split("?")[0].endsWith(here));
  const list = all ? values : values.slice(0, 2);
  return (
    <li className="flex items-start gap-3 px-4 sm:px-5 py-3.5">
      <span className="relative flex-shrink-0">
        <WhoFace who={i.who} />
        <span className={cn("absolute -bottom-0.5 -right-1 w-[18px] h-[18px] rounded-full border-2 border-white text-white flex items-center justify-center", mark.cls)} aria-hidden><Mark className="w-2.5 h-2.5" strokeWidth={3} /></span>
      </span>
      <div className="flex-1 min-w-0">
        <div className="flex items-baseline justify-between gap-3">
          <p className="min-w-0 text-[13px] text-[#6B6680] truncate"><b className="text-[14px] font-bold text-[#17151F]">{i.who.name}</b> {ROLE_LABEL[i.who.role]}</p>
          <time dateTime={i.at} className="flex-shrink-0 text-[12.5px] text-[#6B6680] tabular-nums">{showDate ? `${showDate}, ` : ""}{clock(i.at)}</time>
        </div>
        {goes
          ? <Link href={href} className="group block py-0.5 text-[14.5px] text-[#17151F] break-words leading-snug first-letter:uppercase hover:text-[#5B3FD0]">{i.text}<ArrowRight className="inline w-3.5 h-3.5 ml-1.5 -mt-0.5 text-[#5B3FD0] transition-transform group-hover:translate-x-0.5" aria-label="Open" /></Link>
          : <p className="py-0.5 text-[14.5px] text-[#17151F] break-words leading-snug first-letter:uppercase">{i.text}</p>}
        {(values.length > 0 || names.length > 0) && (
          <div className="mt-1.5 space-y-1 text-[13.5px] text-[#4A4658]">
            {list.map(c => (
              <p key={c.label} className="break-words">
                {c.label}: <span className={cn("text-[#6B6680]", c.from && "line-through")}>{shown(c.from)}</span> <ArrowRight className="inline w-3 h-3 -mt-0.5 text-[#6B6680]" aria-label="changed to" /> <b className="font-semibold text-[#17151F]">{shown(c.to)}</b>
              </p>
            ))}
            {names.length > 0 && <p className="break-words">{names.join(", ")} changed</p>}
            {values.length > 2 && <button type="button" onClick={() => setAll(v => !v)} className="min-h-[32px] text-[13px] font-semibold text-[#5B3FD0]">{all ? "Show less" : `Show ${values.length - 2} more`}</button>}
          </div>
        )}
        {i.times > 1 && <p className="mt-1 text-[13px] text-[#6B6680]">Saved {i.times} times since {clock(i.firstAt)}</p>}
      </div>
    </li>
  );
}
