"use client";

/**
 * An amount box with the currency sign in its own space, so "৳" never runs into the number
 * (it sat on top of "52000" on phones — Faisal 9-DEC-2026). Shows 52,000 when not being typed in.
 */
import { useState } from "react";
import { cn } from "@/lib/utils";

const grouped = (raw: string) => {
  if (!raw) return "";
  const [i, d] = raw.split(".");
  const n = Number(i || 0);
  return `${isFinite(n) ? n.toLocaleString("en-US") : i}${d !== undefined ? `.${d}` : ""}`;
};
export const cleanAmount = (v: string) => v.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1");

export function MoneyInput({ value, onChange, sym, id, label, small, invalid, className }: {
  /** The raw text, e.g. "52000" or "12.5". */
  value: string; onChange: (raw: string) => void; sym: string;
  id?: string; label?: string; small?: boolean; invalid?: boolean; className?: string;
}) {
  const [typing, setTyping] = useState(false);
  return (
    <div className={cn(
      "flex items-center gap-1.5 rounded-[12px] bg-[#F5F3FA] border border-transparent transition-colors",
      "focus-within:bg-white focus-within:border-[#7D5CEF] focus-within:ring-4 focus-within:ring-[#7D5CEF]/12",
      small ? "h-9 px-3" : "h-11 px-3.5", invalid && "ring-2 ring-[#C2304F]/40", className,
    )}>
      <span aria-hidden className={cn("flex-shrink-0 text-[#6B6680] font-medium select-none", small ? "text-[13px]" : "text-[14px]")}>{sym}</span>
      <input id={id} aria-label={label} inputMode="decimal" autoComplete="off" placeholder="0"
        value={typing ? value : grouped(value)}
        onFocus={() => setTyping(true)} onBlur={() => setTyping(false)}
        onChange={e => onChange(cleanAmount(e.target.value))}
        className={cn("flex-1 min-w-0 w-full bg-transparent outline-none tabular-nums text-[#17151F] placeholder:text-[#A29DB3]", small ? "text-[14px]" : "text-[15px]")} />
    </div>
  );
}
