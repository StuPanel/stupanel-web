"use client";
/** Who followed, shared, asked to book or opened the reviews, in one gallery. */
import { useEffect, useState } from "react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";

type Grow = { follow: number; share: number; book: number; review: number; top?: number };

/** What guests did for the studio in this gallery: people, each counted once. */
export function GrowNumbers({ id }: { id: string }) {
  const [n, setN] = useState<Grow | null>(null);
  useEffect(() => {
    let on = true;
    apiFetch(`${API}/face-search/${id}/grow`).then(r => (r.ok ? r.json() : null)).then(d => { if (on) setN(d); }).catch(() => undefined);
    return () => { on = false; };
  }, [id]);
  const tiles: { label: string; value: number | undefined }[] = [
    { label: "Followed", value: n?.follow }, { label: "Shared a photo", value: n?.share }, { label: "Asked to book", value: n?.book }, { label: "Opened reviews", value: n?.review },
    ...(n?.top ? [{ label: "Pressed your button", value: n.top }] : []),
  ];
  // Nothing done yet: nothing to show.
  if (!n || !tiles.some(t => t.value)) return null;
  return (
    <section aria-label="What guests did">
      <h2 className="px-1 mb-2 text-[13px] font-bold text-[#4A4658]">What they did for your studio</h2>
      <div className={cn("grid grid-cols-2 gap-2.5", tiles.length > 4 ? "sm:grid-cols-3 xl:grid-cols-5" : "sm:grid-cols-4")}>
        {tiles.map(t => (
          <div key={t.label} className="sp-card rounded-[18px] bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(23,21,31,.04),0_10px_26px_-18px_rgba(40,28,96,.2)]">
            <p className="text-[24px] font-extrabold tabular-nums text-[#17151F] leading-none">{t.value}</p>
            <p className="text-[12.5px] font-semibold text-[#4A4658] mt-1.5">{t.label}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

