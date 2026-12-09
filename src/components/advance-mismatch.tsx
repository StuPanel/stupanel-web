"use client";
/**
 * A small warning under a text that names another advance % than the studio's usual one
 * (Settings → Quotations → Advance payment), with a one-tap fix. Shows nothing when they agree.
 */
import { AlertTriangle } from "lucide-react";
import { advanceInText, advanceMismatch, retuneAdvance, useStudioAdvancePct } from "@/lib/studio-advance";

export function AdvanceMismatch({ text, onFix, pct: given, what = "This text" }: {
  text: string | null | undefined; onFix: (fixed: string) => void;
  /** The % to match; leave out for the studio's usual one. */
  pct?: number | null; what?: string;
}) {
  const usual = useStudioAdvancePct();
  const pct = given ?? usual;
  if (!text || pct == null || !advanceMismatch(text, pct)) return null;
  const said = [...new Set(advanceInText(text))].filter(n => n !== pct).join("% / ");
  return (
    <p role="status" className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-[12px] bg-[#FFF3E0] px-3 py-2 text-[12.5px] text-[#7A4A00]">
      <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
      <span className="flex-1 min-w-[180px]">{what} says <b>{said}% advance</b>, but {given != null ? "this quote asks" : "your usual advance is"} <b>{pct}%</b>.</span>
      <button type="button" onClick={() => onFix(retuneAdvance(text, pct))} className="h-7 px-2.5 rounded-full bg-white font-semibold text-[#7A4A00] hover:bg-[#FFF8EE]">Change it to {pct}%</button>
    </p>
  );
}
