"use client";
/** Website → Contact: the other towns a studio covers, one chip each. Enter, a comma or leaving the box adds what is typed. */
import { useState } from "react";
import { X } from "lucide-react";
import { inputCls } from "@/components/ui/form-kit";

/** The server keeps as many (site-kit.ts). */
export const MAX_AREAS = 12;

export function TownsInput({ id, value, city, onChange }: { id: string; value: string[]; /** The studio's own town is not added again */ city?: string; onChange: (l: string[]) => void }) {
  const [typed, setTyped] = useState("");
  const full = value.length >= MAX_AREAS;
  const add = (text: string) => {
    const have = new Set([city?.trim().toLowerCase() ?? "", ...value.map(v => v.toLowerCase())]);
    const more = text.split(/[,،;\n]/).map(x => x.replace(/\s+/g, " ").trim().slice(0, 40)).filter(x => x && !have.has(x.toLowerCase()) && !!have.add(x.toLowerCase()));
    if (more.length) onChange([...value, ...more].slice(0, MAX_AREAS));
    setTyped("");
  };
  return (
    <div className="grid gap-2">
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Towns you cover">
          {value.map(v => (
            <li key={v} className="h-8 max-lg:h-10 pl-3 pr-1 max-w-full rounded-full bg-[#EEE8FD] text-[#5B3FD0] text-[13px] font-semibold inline-flex items-center gap-1">
              <span className="truncate">{v}</span>
              <button type="button" onClick={() => onChange(value.filter(x => x !== v))} aria-label={`Remove ${v}`} className="w-6 h-6 max-lg:w-8 max-lg:h-8 rounded-full hover:bg-[#DDD2FA] inline-flex items-center justify-center flex-none"><X className="w-3.5 h-3.5" aria-hidden /></button>
            </li>
          ))}
        </ul>
      )}
      <input id={id} className={inputCls} value={typed} disabled={full} placeholder={full ? "That is the most" : value.length ? "Add another town" : "Cumilla, Noakhali"} enterKeyHint="done"
        onChange={e => (/[,،;\n]/.test(e.target.value) ? add(e.target.value) : setTyped(e.target.value))} onBlur={() => typed.trim() && add(typed)}
        onKeyDown={e => { if (e.nativeEvent.isComposing) return; if (e.key === "Enter") { e.preventDefault(); add(typed); } else if (e.key === "Backspace" && !typed && value.length) onChange(value.slice(0, -1)); }} />
    </div>
  );
}
