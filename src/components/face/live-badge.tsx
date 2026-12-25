import { cn } from "@/lib/utils";

/** The beating red dot of something that is live. */
export function LiveDot({ className }: { className?: string }) {
  return (
    <span className={cn("relative inline-flex w-2 h-2 flex-shrink-0", className)} aria-hidden>
      <span className="absolute inset-0 rounded-full bg-[#E5304F] opacity-60 animate-ping motion-reduce:hidden" />
      <span className="relative w-2 h-2 rounded-full bg-[#E5304F]" />
    </span>
  );
}
export const LIVE_PILL = "h-6 px-2.5 rounded-full bg-[#FDECEF] text-[#A82743] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap flex-shrink-0";
