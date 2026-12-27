/**
 * The studio's own buttons beside its name on a client's page ("Visit website", "Follow"), chosen in Settings → Client
 * portal. The addresses are the ones the studio saved in Social & Links.
 */
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

export type ButtonKind = "website" | "facebook" | "instagram" | "youtube" | "tiktok";
export type StudioButton = { kind: ButtonKind; label: string; url: string };
export const BUTTON_WORDS: Record<ButtonKind, string> = { website: "Visit website", facebook: "Follow on Facebook", instagram: "Follow on Instagram", youtube: "Watch on YouTube", tiktok: "Follow on TikTok" };
const SHORT: Record<ButtonKind, string> = { website: "Website", facebook: "Follow", instagram: "Follow", youtube: "YouTube", tiktok: "Follow" };

/** A visit to the studio's website says it came from the client's page (the studio's visitor numbers show it). */
export function buttonHref(b: Pick<StudioButton, "kind" | "url">) {
  if (b.kind !== "website") return b.url;
  try { const u = new URL(b.url); if (!u.searchParams.has("utm_source")) u.searchParams.set("utm_source", "client-portal"); return u.toString(); } catch { return b.url; }
}

/** On a phone only the first one stands beside the name (the others are at the bottom of the page). */
export function StudioButtons({ buttons }: { buttons?: StudioButton[] | null }) {
  return (buttons ?? []).map((b, i) => (
    <a key={b.kind} href={buttonHref(b)} target="_blank" rel="noopener noreferrer" aria-label={b.label || BUTTON_WORDS[b.kind]}
      className={cn("h-10 px-3.5 sm:px-4 rounded-full text-[13px] sm:text-[13.5px] font-bold items-center gap-1 transition active:scale-[.98] whitespace-nowrap max-w-[46vw]",
        i === 0 ? "inline-flex bg-[#17151F] hover:bg-[#2A2733] text-white" : cn(i === 1 ? "hidden md:inline-flex" : "hidden lg:inline-flex", "bg-white/80 hover:bg-white text-[#17151F] shadow-[0_1px_2px_rgba(22,18,40,.08)]"))}>
      {b.label ? <span className="truncate">{b.label}</span> : <><span className="sm:hidden">{SHORT[b.kind]}</span><span className="hidden sm:inline">{BUTTON_WORDS[b.kind]}</span></>}
      <ArrowUpRight className="w-3.5 h-3.5 flex-shrink-0" aria-hidden="true" />
    </a>
  ));
}
