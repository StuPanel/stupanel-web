"use client";

/** What a part of a page shows while it is not there: loading, or that it did not load (with a way to try again). */
import { useEffect, useRef, useState } from "react";
import { Loader2, RotateCw } from "lucide-react";
import { cn } from "@/lib/utils";

/** A part that did not come: never an empty list or a zero. */
export function NotLoaded({ what, onRetry, className, quiet }: { /** "Your payments", "This part"… */ what?: string; onRetry: () => void; className?: string; /** The page already says it at the top. */ quiet?: boolean }) {
  return (
    <div role={quiet ? undefined : "alert"} className={cn("flex flex-col items-center justify-center gap-3 text-center px-5", className ?? "py-8")}>
      <p className="text-sm text-[#4A4658]">{what ?? "This part did not load, so its amounts are not known."}</p>
      <button type="button" onClick={onRetry} className="h-10 px-5 rounded-full bg-[#F1EFF6] hover:bg-[#E8E4F2] text-[14px] font-semibold text-[#17151F] inline-flex items-center gap-2"><RotateCw className="w-4 h-4" aria-hidden />Load it again</button>
    </div>
  );
}

/** What is shown came earlier: asking for it again did not work. */
export function NotFresh({ what, onRetry, busy, className, action = "Load it again" }: { what: string; onRetry: () => void; busy?: boolean; className?: string; /** What the button does. */ action?: string }) {
  return (
    <div role="alert" className={cn("rounded-[18px] bg-[#FFF6E5] text-[#5C3D00] px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-2.5", className)}>
      <p className="flex-1 basis-[220px] text-[13.5px] leading-5">{what}</p>
      <button type="button" onClick={onRetry} disabled={busy} className="h-10 px-4 rounded-full bg-white text-[#5C3D00] text-[13px] font-semibold inline-flex items-center gap-2 disabled:opacity-60"><RotateCw className={cn("w-4 h-4", busy && "animate-spin")} aria-hidden />{action}</button>
    </div>
  );
}

export function Waiting({ s, tall }: { s: { state: string; retry: () => void }; tall?: boolean }) {
  return s.state === "error" ? <NotLoaded quiet onRetry={s.retry} className={tall ? "py-16" : "py-8"} /> : (
    <div role="status" aria-label="Loading" className={cn("flex items-center justify-center", tall ? "py-20" : "py-12")}><Loader2 className="w-6 h-6 animate-spin text-[#7D5CEF]" aria-hidden /></div>
  );
}

/** Keeps a part's place while its next period loads, so the page does not jump under the finger. */
export function Keep({ ready, children }: { ready: boolean; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [tall, setTall] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!ready || !el) return;
    const ro = new ResizeObserver(() => setTall(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ready]);
  return <div ref={box} style={ready ? undefined : { minHeight: tall }}>{children}</div>;
}
