"use client";

/** Choices that StuPanel does not have yet: said plainly, with a way to try again and an open way to give them up. */
import { Loader2, RotateCw, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

/** Before the screen closes: nothing is thrown away without the client saying so. */
export function LeaveUnsaved({ what, why, busy, onRetry, onStay, onDiscard }: {
  /** "3 changes", "Your songs" */ what: string; why: string; busy: boolean; onRetry: () => void; onStay: () => void; onDiscard: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[96] flex items-end sm:items-center justify-center p-4 bg-black/55 backdrop-blur-sm sp-fade-in" role="alertdialog" aria-modal="true" aria-labelledby="sp-leave-title" aria-describedby="sp-leave-text">
      <div className="w-full max-w-sm bg-white rounded-[28px] p-6 text-center shadow-2xl sp-pop-in mb-[env(safe-area-inset-bottom)]">
        <span className="w-14 h-14 mx-auto rounded-full bg-[#FFF3E0] text-[#8A5200] flex items-center justify-center"><TriangleAlert className="w-7 h-7" aria-hidden="true" /></span>
        <h2 id="sp-leave-title" className="mt-4 text-[20px] leading-tight font-extrabold tracking-[-0.01em] text-[#17151F]">{what} not saved yet</h2>
        <p id="sp-leave-text" className="mt-2 text-[14.5px] leading-relaxed text-[#4A4658]">{why || "Check your internet, then try again."}</p>
        <button type="button" autoFocus onClick={onRetry} disabled={busy} className="mt-5 w-full h-12 rounded-full bg-[#17151F] hover:bg-[#2A2733] text-white text-[15px] font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60">
          {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <RotateCw className="w-4 h-4" aria-hidden="true" />}{busy ? "Saving…" : "Try again"}
        </button>
        <button type="button" onClick={onStay} className="mt-2 w-full h-12 rounded-full bg-[#F1EFF6] hover:bg-[#E8E4F2] text-[#17151F] text-[14.5px] font-semibold">Stay here</button>
        <button type="button" onClick={onDiscard} className="mt-1 w-full h-11 rounded-full text-[14px] font-semibold text-[#B42347] hover:bg-[#FDECEF]">Close without saving</button>
      </div>
    </div>
  );
}

/** On the screen itself, while something is not saved. */
export function NotSavedBar({ text, busy, onRetry, onDiscard, className }: { text: string; busy?: boolean; onRetry: () => void; onDiscard?: () => void; className?: string }) {
  return (
    <div role="alert" className={cn("rounded-2xl bg-[#FFF6E5] text-[#5C3D00] px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-2.5", className)}>
      <p className="flex-1 basis-[220px] text-[13.5px] leading-5">{text}</p>
      <span className="flex gap-2">
        <button type="button" onClick={onRetry} disabled={busy} className="h-11 px-4 rounded-full bg-white text-[13px] font-semibold inline-flex items-center gap-2 disabled:opacity-60"><RotateCw className={cn("w-4 h-4", busy && "animate-spin")} aria-hidden="true" />Try again</button>
        {onDiscard && <button type="button" onClick={onDiscard} className="h-11 px-3 rounded-full text-[13px] font-semibold text-[#9C2340] hover:bg-white/60">Give them up</button>}
      </span>
    </div>
  );
}
