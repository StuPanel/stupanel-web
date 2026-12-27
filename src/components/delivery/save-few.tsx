"use client";

/**
 * Saves the photos a person picked (or the one that is open). An iPhone wants a second tap when fetching took long.
 * Give it a `key` of the photos and the size, so another choice starts clean.
 */
import { useEffect, useRef, useState } from "react";
import { Check, Download, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { count, downloadOf, type DeliveryFile } from "@/lib/delivery";
import { fetchFew, giveFew, isApplePhone, Stopped, type Size } from "@/lib/delivery-save";

type S = { k: "idle" | "tap" | "done" | "failed"; missed?: DeliveryFile[]; saved?: number } | { k: "busy"; n: number };

export function SaveFew({ list, size, label, className, onDone, dark }: { list: DeliveryFile[]; size: Size; label: string; className?: string; onDone?: () => void; dark?: boolean }) {
  const [s, setS] = useState<S>({ k: "idle" });
  const got = useRef<{ files: File[]; missed: DeliveryFile[] } | null>(null);
  const run = useRef<AbortController | null>(null);
  useEffect(() => () => run.current?.abort(), []);

  async function give() {
    const g = got.current; if (!g) return;
    const r = await giveFew(g.files);
    if (r === "tap" || r === "closed") { setS({ k: "tap" }); return; }
    setS({ k: "done", missed: g.missed, saved: g.files.length });
    onDone?.();
  }
  async function start() {
    if (s.k === "busy") return;
    if (s.k === "tap") return give();
    const c = new AbortController(); run.current = c;
    setS({ k: "busy", n: 0 });
    try {
      got.current = await fetchFew(list, size, n => { if (!c.signal.aborted) setS({ k: "busy", n }); }, c.signal);
      if (c.signal.aborted) return;
      if (!got.current.files.length) { setS({ k: "failed", missed: got.current.missed }); return; }
      await give();
    } catch (e) { if (!(e instanceof Stopped) && !c.signal.aborted) setS({ k: "failed" }); }
  }
  const missed = (s.k === "done" || s.k === "failed") && s.missed?.length ? s.missed : null;
  const text = s.k === "busy" ? (list.length > 1 ? `Getting ${Math.min(s.n + 1, list.length)} of ${list.length}` : "Getting it…")
    : s.k === "tap" ? (list.length > 1 ? `Tap to save ${list.length}` : "Tap to save")
    : s.k === "done" ? (isApplePhone() ? "Done" : "Saved") : s.k === "failed" ? "Try again" : label;
  return (
    <div className="min-w-0 flex-1">
      <button type="button" onClick={start} disabled={!list.length} className={cn(className, "w-full")} aria-live="polite">
        {s.k === "busy" ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> : s.k === "done" ? <Check className="w-5 h-5" aria-hidden="true" /> : <Download className="w-5 h-5" aria-hidden="true" />}{text}
      </button>
      {s.k === "failed" && !missed && <p role="alert" className={cn("mt-2 text-center text-[13px]", dark ? "text-white/80" : "text-[#4A6762]")}>It did not come through. Check your internet and try again.</p>}
      {missed && (
        <p role="alert" className={cn("mt-2 text-center text-[13px] leading-relaxed", dark ? "text-white/80" : "text-[#4A6762]")}>
          {missed.length === 1 ? "One photo" : count(missed.length, "photo")} can only be saved from Google: {missed.slice(0, 5).map((f, i) => <span key={f.id}>{i ? ", " : ""}<a className="font-bold underline" href={downloadOf(f.id)} target="_blank" rel="noopener noreferrer">{f.name}</a></span>)}{missed.length > 5 ? "…" : ""}
        </p>
      )}
    </div>
  );
}
