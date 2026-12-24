"use client";

/** Where the owner's own pay goes, as two big choices. */
import { cn } from "@/lib/utils";
import type { PayTo } from "@/lib/my-work";

const OPTIONS: { v: PayTo; title: string; text: string }[] = [
  { v: "me", title: "It comes to me", text: "Counted as a cost of the program, like any team member. It waits for you in My money." },
  { v: "studio", title: "It stays in studio profit", text: "No cost is counted, so the program shows more profit." },
];

export function PayChoice({ value, onChange, busy }: { value: PayTo; onChange: (v: PayTo) => void; busy?: boolean }) {
  return (
    <div role="radiogroup" aria-label="Where your pay goes" className="grid gap-2">
      {OPTIONS.map(o => {
        const on = value === o.v;
        return (
          <button key={o.v} type="button" role="radio" aria-checked={on} disabled={busy} onClick={() => !on && onChange(o.v)}
            className={cn("sp-press w-full flex items-start gap-3 rounded-[18px] px-4 py-3.5 text-left border-[1.5px] bg-white", on ? "border-[#7D5CEF] bg-[#F7F4FE]" : "border-[#E4E0EC] hover:border-[#CFC8DE]")}>
            <span aria-hidden className={cn("mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-colors", on ? "border-[#7D5CEF]" : "border-[#CFC8DE]")}>
              <span className={cn("w-2.5 h-2.5 rounded-full bg-[#7D5CEF] transition-transform duration-200 motion-reduce:transition-none", on ? "scale-100" : "scale-0")} />
            </span>
            <span className="min-w-0">
              <span className="block text-[15px] font-semibold text-[#17151F]">{o.title}</span>
              <span className="block text-[13px] text-[#6B6680] leading-snug mt-0.5">{o.text}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
