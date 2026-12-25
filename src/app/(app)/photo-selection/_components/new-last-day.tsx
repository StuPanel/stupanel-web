"use client";

/** The last day to choose is over and the studio opens it (again): a new last day, or no limit. */
import { useState } from "react";
import { CalendarClock } from "lucide-react";
import { cn } from "@/lib/utils";
import { localDateStr } from "@/lib/format";
import { FormDrawer, inputCls } from "@/components/ui/form-kit";
import { CARD_SHADOW } from "@/components/ui/apple";

const CHOICES = [{ v: "3", l: "3 days" }, { v: "7", l: "7 days" }, { v: "14", l: "14 days" }, { v: "date", l: "Pick a date" }, { v: "", l: "No limit" }];

export function NewLastDay({ who, was, onDone }: {
  who: string; was: string;
  /** The end of the new last day, null = no limit, undefined = cancelled */
  onDone: (day: string | null | undefined) => void;
}) {
  const [pick, setPick] = useState("7");
  const [date, setDate] = useState("");
  const until = (() => {
    if (!pick) return null;
    if (pick === "date") return date ? new Date(`${date}T23:59:00`) : undefined;
    const d = new Date(); d.setDate(d.getDate() + Number(pick)); d.setHours(23, 59, 0, 0);
    return d;
  })();
  return (
    <FormDrawer open onTop onClose={() => onDone(undefined)} icon={CalendarClock} color="red" title="Give more time" sub={`The last day was ${was}`}
      footer={
        <>
          <button type="button" onClick={() => onDone(undefined)} className="h-11 px-5 rounded-full bg-[#F1EFF6] hover:bg-[#E4E0EC] text-sm font-semibold text-[#17151F]">Cancel</button>
          <button type="button" disabled={until === undefined} onClick={() => onDone(until ? until.toISOString() : null)}
            className="flex-1 h-11 rounded-full bg-[#7D5CEF] text-white text-sm font-semibold disabled:opacity-45">Continue</button>
        </>
      }>
      <p className="px-1 mb-3 text-[14px] text-[#4A4658] leading-relaxed">{who} can&apos;t choose after the last day. How long should {who} get now?</p>
      <div className={cn("bg-white rounded-[20px] p-3.5", CARD_SHADOW)}>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="New last day">
          {CHOICES.map(c => (
            <button key={c.v} type="button" role="radio" aria-checked={pick === c.v} onClick={() => setPick(c.v)}
              className={cn("h-10 px-4 rounded-full text-[13px] font-semibold transition-colors", pick === c.v ? "bg-[#17151F] text-white" : "bg-[#F5F3FA] text-[#4A4658] hover:bg-[#EEEBF4]")}>{c.l}</button>
          ))}
        </div>
        {pick === "date" && <input type="date" value={date} min={localDateStr()} onChange={e => setDate(e.target.value)} aria-label="Last day" className={cn(inputCls, "mt-3")} />}
        <p className="mt-3 text-[13px] text-[#6B6680]">{until ? `Until ${until.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}, end of the day.` : until === null ? "No last day: they can choose any time." : "Pick the day."}</p>
      </div>
    </FormDrawer>
  );
}
