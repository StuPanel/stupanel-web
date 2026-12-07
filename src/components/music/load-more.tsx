"use client";

/**
 * More songs load by themselves as the list is scrolled (Faisal 7-DEC-2026: no "Show more" button to press — a player
 * bar could sit on top of it). Put it after the list and give it a new `key` each time more are shown, so it looks again.
 */
import { useEffect, useRef } from "react";
import { Loader2 } from "lucide-react";

export function LoadMore({ onMore, className }: { onMore: () => void; className?: string }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const cb = useRef(onMore);
  useEffect(() => { cb.current = onMore; });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Starts a little before the end comes into view, so the next songs are there when the person arrives.
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) cb.current(); }, { rootMargin: "500px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={className ?? "flex justify-center py-6"} aria-live="polite">
      <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#6B6680]"><Loader2 className="w-4 h-4 animate-spin" aria-hidden />Loading more songs…</span>
    </div>
  );
}
