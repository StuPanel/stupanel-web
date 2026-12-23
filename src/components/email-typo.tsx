"use client";

import { emailFix } from "@/lib/email-fix";

/** Under an email field: "Did you mean rahim@gmail.com? Use this" when the address looks mistyped. */
export function EmailTypo({ value, onFix }: { value: string; onFix: (v: string) => void }) {
  const fix = emailFix(value);
  if (!fix) return null;
  return (
    <button type="button" onClick={() => onFix(fix)} aria-live="polite"
      className="mt-2 w-full min-h-[44px] px-3.5 py-2 rounded-[14px] bg-[#FFF3E0] text-[#6B4100] text-[13.5px] text-left hover:bg-[#FFECCF] transition-colors">
      Did you mean <b className="break-all">{fix}</b>? <span className="font-bold underline">Use this</span>
    </button>
  );
}
