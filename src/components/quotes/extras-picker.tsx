"use client";

/**
 * Pick extras for a quote from one tidy list (Faisal 9-DEC-2026: twenty open chips filled the screen, worse on a phone).
 * The form shows one "Add an extra" button; this sheet lists the extras by kind, with search, and ticks what is on the quote.
 * Phone: a sheet from the bottom. Computer: a centred panel.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Plus, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Tile } from "@/components/ui/apple";
import { formatCurrency } from "@/lib/format";
import { EXTRA_CATEGORIES, extraLook, unitLabel, type Extra } from "@/lib/extras";

const num = (v: unknown) => { const n = Number(v); return isFinite(n) ? n : 0; };

export function ExtrasPicker({ extras, picked, onToggle, onClose }: {
  extras: Extra[]; picked: Set<string>; onToggle: (x: Extra, on: boolean) => void; onClose: () => void;
}) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    window.addEventListener("keydown", onKey, true);
    // A computer gets the search box ready; a phone keeps its keyboard down until asked.
    if (window.matchMedia("(min-width: 640px)").matches) search.current?.focus();
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const kindOf = (x: Extra) => (x.category && (EXTRA_CATEGORIES as readonly string[]).includes(x.category) ? x.category : "Other");
  const kinds = useMemo(() => EXTRA_CATEGORIES.filter(k => extras.some(x => kindOf(x) === k)), [extras]);
  const shown = extras.filter(x => (!cat || kindOf(x) === cat) && (!q.trim() || `${x.name} ${x.description ?? ""} ${x.category ?? ""}`.toLowerCase().includes(q.trim().toLowerCase())));
  const groups = kinds.map(k => ({ k, list: shown.filter(x => kindOf(x) === k) })).filter(g => g.list.length);
  const count = extras.filter(x => picked.has(x.id)).length;

  return (
    <>
      <div className="sp-backdrop z-[60]" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label="Add extras"
        className="fixed z-[61] inset-x-0 bottom-0 sm:inset-auto sm:left-1/2 sm:top-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 w-full sm:w-[560px] max-h-[86dvh] sm:max-h-[80vh] flex flex-col bg-white rounded-t-[24px] sm:rounded-[24px] shadow-[0_24px_60px_-12px_rgba(22,18,40,.35)] sp-sheet-in">
        <div className="sm:hidden pt-2.5 flex justify-center"><span className="w-10 h-1 rounded-full bg-[#E4E0EC]" /></div>
        <div className="px-5 pt-3 sm:pt-5 pb-3 flex items-center gap-3">
          <div className="flex-1 min-w-0">
            <h3 className="text-[18px] font-extrabold tracking-[-0.01em] text-[#17151F]">Add extras</h3>
            <p className="text-[13px] text-[#6B6680]">Tap to add or take off. Prices can be changed on the quote.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="w-9 h-9 rounded-full bg-[#F5F3FA] hover:bg-[#EEEBF4] flex items-center justify-center text-[#6B6680]"><X className="w-4 h-4" /></button>
        </div>
        <div className="px-5 pb-3 space-y-2.5">
          <label className="flex items-center gap-2 h-11 px-3.5 rounded-[12px] bg-[#F5F3FA] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#7D5CEF]/30">
            <Search className="w-4 h-4 text-[#8A8599]" />
            <input ref={search} value={q} onChange={e => setQ(e.target.value)} placeholder="Search drone, album, photographer…" aria-label="Search extras"
              className="flex-1 min-w-0 bg-transparent outline-none text-[15px] text-[#17151F] placeholder:text-[#A29DB3]" />
          </label>
          {kinds.length > 1 && (
            <div className="flex gap-1.5 overflow-x-auto -mx-5 px-5 pb-0.5 [scrollbar-width:none]">
              {["", ...kinds].map(k => (
                <button key={k || "all"} type="button" onClick={() => setCat(k)} aria-pressed={cat === k}
                  className={cn("h-8 px-3 rounded-full text-[13px] font-semibold whitespace-nowrap flex-shrink-0", cat === k ? "bg-[#17151F] text-white" : "bg-[#F5F3FA] text-[#4A4658] hover:bg-[#EEEBF4]")}>
                  {k || "All"}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-3 sm:px-4 pb-3 border-t border-[#EEEBF4]">
          {groups.length === 0 && <p className="py-10 text-center text-[14px] text-[#8A8599]">No extra matches “{q}”.</p>}
          {groups.map(g => (
            <section key={g.k} className="pt-3">
              <p className="px-2 pb-1.5 text-[12px] font-semibold text-[#8A8599]">{g.k}</p>
              <ul className="space-y-1">
                {g.list.map(x => {
                  const on = picked.has(x.id);
                  const L = extraLook(x.category);
                  return (
                    <li key={x.id}>
                      <button type="button" onClick={() => onToggle(x, !on)} aria-pressed={on}
                        className={cn("w-full flex items-center gap-3 px-2 py-2 rounded-[14px] text-left transition-colors", on ? "bg-[#F0EBFD]" : "hover:bg-[#F7F5FB]")}>
                        <Tile icon={L.icon} color={L.color} size={36} />
                        <span className="flex-1 min-w-0">
                          <span className="block text-[14px] font-semibold text-[#17151F] truncate">{x.name}</span>
                          <span className="block text-[12.5px] text-[#6B6680] truncate">{[unitLabel(x.unit), x.description].filter(Boolean).join(" · ")}</span>
                        </span>
                        <span className="text-[14px] font-bold text-[#17151F] tabular-nums whitespace-nowrap">{formatCurrency(num(x.defaultPrice), x.currency)}</span>
                        <span className={cn("w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 transition-colors", on ? "bg-[#7D5CEF] text-white" : "bg-white border border-[#E4E0EC] text-[#5B3FD0]")}>
                          {on ? <Check className="w-4 h-4" strokeWidth={2.6} /> : <Plus className="w-4 h-4" />}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>

        <div className="px-5 py-3.5 border-t border-[#EEEBF4] flex items-center gap-3 pb-[max(14px,env(safe-area-inset-bottom))]">
          <p className="flex-1 text-[13px] text-[#6B6680]">{count ? <><b className="text-[#17151F]">{count}</b> on this quote</> : "None added yet"}</p>
          <button type="button" onClick={onClose} className="h-11 px-6 rounded-full bg-[#7D5CEF] hover:bg-[#6B4AE0] text-white text-[15px] font-semibold">Done</button>
        </div>
      </div>
    </>
  );
}
