"use client";

/**
 * Terms & conditions as a numbered list: one box per term, add / remove / move (Faisal 9-DEC-2026: one big
 * text box was hard to work with). Saved as plain text, "1. …\n2. …", the same as before.
 */
import { useRef } from "react";
import { ArrowDown, ArrowUp, Plus, RotateCcw, X } from "lucide-react";
import { cn } from "@/lib/utils";

export const splitTerms = (text: string | null | undefined) =>
  (text ?? "").split("\n").filter(l => l.trim()).map(l => l.replace(/^\s*\d{1,2}\s*[.)]\s*/, ""));
export const joinTerms = (items: string[]) => items.map((t, i) => `${i + 1}. ${t}`).join("\n");
/** Empty terms dropped, numbered again — for saving. */
export const tidyTerms = (text: string) => joinTerms(splitTerms(text).map(t => t.trim()).filter(Boolean));

export function TermsEditor({ value, onChange, studioDefault }: { value: string; onChange: (v: string) => void; studioDefault?: string }) {
  const items = splitTerms(value);
  const list = useRef<HTMLOListElement>(null);
  const set = (next: string[]) => onChange(joinTerms(next));
  const focusAt = (i: number) => setTimeout(() => list.current?.querySelectorAll("textarea")[i]?.focus(), 0);
  const add = (at = items.length) => { set([...items.slice(0, at), "", ...items.slice(at)]); focusAt(at); };
  const move = (i: number, by: number) => {
    const j = i + by;
    if (j < 0 || j >= items.length) return;
    const next = [...items]; [next[i], next[j]] = [next[j], next[i]]; set(next); focusAt(j);
  };
  const differs = !!studioDefault && tidyTerms(studioDefault) !== tidyTerms(value);

  return (
    <div>
      <ol ref={list} className="space-y-2">
        {items.map((t, i) => (
          <li key={i} className="group flex items-start gap-2 rounded-[14px] bg-[#F5F3FA] pl-2 pr-1.5 py-1.5 focus-within:bg-white focus-within:ring-2 focus-within:ring-[#7D5CEF]/30 transition-colors">
            <span className="mt-[5px] w-6 h-6 rounded-full bg-white text-[12px] font-bold text-[#5B3FD0] flex items-center justify-center flex-shrink-0 tabular-nums shadow-[0_1px_2px_rgba(22,18,40,.06)]">{i + 1}</span>
            <textarea value={t} rows={Math.min(6, Math.max(1, Math.ceil(t.length / 40)))} aria-label={`Term ${i + 1}`} placeholder="Write a term…"
              onChange={e => set(items.map((x, k) => (k === i ? e.target.value.replace(/\n/g, " ") : x)))}
              onKeyDown={e => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); add(i + 1); }
                if (e.key === "Backspace" && !t && items.length > 1) { e.preventDefault(); set(items.filter((_, k) => k !== i)); focusAt(Math.max(0, i - 1)); }
              }}
              className="flex-1 min-w-0 bg-transparent outline-none resize-none py-[7px] text-[14px] leading-[20px] text-[#17151F] placeholder:text-[#A29DB3] [field-sizing:content]" />
            <div className="flex items-center flex-shrink-0">
              <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move term ${i + 1} up`}
                className="w-7 sm:w-8 h-8 rounded-full flex items-center justify-center text-[#8A8599] hover:bg-[#EEEBF4] disabled:opacity-25 sm:disabled:opacity-0 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"><ArrowUp className="w-3.5 h-3.5" /></button>
              <button type="button" onClick={() => move(i, 1)} disabled={i === items.length - 1} aria-label={`Move term ${i + 1} down`}
                className="w-7 sm:w-8 h-8 rounded-full flex items-center justify-center text-[#8A8599] hover:bg-[#EEEBF4] disabled:opacity-25 sm:disabled:opacity-0 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"><ArrowDown className="w-3.5 h-3.5" /></button>
              <button type="button" onClick={() => set(items.filter((_, k) => k !== i))} aria-label={`Remove term ${i + 1}`}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#A29DB3] hover:bg-[#FDECEF] hover:text-[#C2304F]"><X className="w-4 h-4" /></button>
            </div>
          </li>
        ))}
      </ol>
      {items.length === 0 && <p className="text-[13px] text-[#8A8599] px-1 pb-1">No terms on this quote.</p>}
      <div className={cn("flex flex-wrap items-center gap-2", items.length > 0 && "mt-2.5")}>
        <button type="button" onClick={() => add()} className="h-9 px-3.5 rounded-full border border-dashed border-[#C9C2DA] text-[13px] font-semibold text-[#5B3FD0] inline-flex items-center gap-1.5 hover:bg-[#F5F3FA]"><Plus className="w-3.5 h-3.5" />Add a term</button>
        {differs && (
          <button type="button" onClick={() => onChange(tidyTerms(studioDefault!))} className="h-9 px-3 rounded-full text-[13px] font-semibold text-[#6B6680] inline-flex items-center gap-1.5 hover:bg-[#F5F3FA]"><RotateCcw className="w-3.5 h-3.5" />Use my usual terms</button>
        )}
      </div>
      <p className="mt-2 px-1 text-[12px] text-[#8A8599]">Press Enter for the next term. Your usual terms are in Settings → Quotations.</p>
    </div>
  );
}
