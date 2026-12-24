import { cn } from "@/lib/utils";

/**
 * The kind of program as the studio named it ("Muslim wedding", "Sanatani wedding", "Birthday"), for the people who work
 * on it. Nothing when the studio chose none.
 */
export function ProgramTypeChip({ name, dark, className }: { name?: string | null; /** On a dark card */ dark?: boolean; className?: string }) {
  if (!name) return null;
  return <span title={`Program type: ${name}`} className={cn("inline-flex items-center min-h-6 px-2.5 py-0.5 rounded-full text-[12px] font-bold leading-tight", dark ? "bg-white/15 text-white" : "bg-[#E3F4EE] text-[#0A5C47]", className)}>{name}</span>;
}

/** The same at the start of a list row's second line: "Muslim wedding · Riya · Feni". It comes first, so a narrow phone never cuts it. */
export function ProgramTypeText({ name }: { name?: string | null }) {
  return name ? <><b className="font-semibold text-[#17151F]">{name}</b> · </> : null;
}
