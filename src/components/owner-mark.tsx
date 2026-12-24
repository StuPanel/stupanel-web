import { cn } from "@/lib/utils";

/** The small "Owner" mark beside the studio owner's name wherever the team is listed. */
export function OwnerMark({ className }: { className?: string }) {
  return <span className={cn("inline-flex items-center h-[19px] px-2 rounded-full bg-[#17151F] text-white text-[11px] font-bold leading-none align-middle flex-shrink-0", className)}>Owner</span>;
}
