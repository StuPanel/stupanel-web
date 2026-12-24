"use client";

/**
 * Choose one person, right under the thing they are chosen for (Faisal 23-DEC-2026: a video opens its own short list of
 * editors; no long page of everyone). People with the role come first; search finds anyone else on the team.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Search, UserMinus } from "lucide-react";
import { OwnerMark } from "@/components/owner-mark";
import { cn } from "@/lib/utils";

export type PickPerson = { id: string; name: string; /** Has the role this work needs. */ fits: boolean; /** The studio owner */ owner?: boolean };

export function PersonPicker({ people, chosen, onPick, onClear, onClose, label, manyLabel }: {
  people: PickPerson[];
  chosen: string[];
  /** `add`: together with the ones already chosen. */
  onPick: (id: string, add: boolean) => void;
  /** Leave it without anyone (shown when someone is chosen). */
  onClear?: () => void;
  onClose: () => void;
  /** For screen readers: "Editor for Holud Trailer". */
  label: string;
  /** Allows more than one person, with this text. */
  manyLabel?: string;
}) {
  const [q, setQ] = useState("");
  const [many, setMany] = useState(chosen.length > 1);
  const box = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // A keyboard can start typing at once; on a phone the keyboard would cover the list.
    if (window.matchMedia("(pointer: fine)").matches) search.current?.focus({ preventScroll: true });
    box.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, []);

  const find = q.trim().toLowerCase();
  const shown = useMemo(() => {
    const hit = people.filter(p => p.name.toLowerCase().includes(find));
    const fit = hit.filter(p => p.fits || chosen.includes(p.id)), rest = hit.filter(p => !p.fits && !chosen.includes(p.id));
    // Others show when searching, or when nobody has the role.
    return { fit, rest: find || !people.some(p => p.fits) ? rest : [], hidden: find ? 0 : rest.length };
  }, [people, find, chosen]);

  const row = (p: PickPerson) => {
    const on = chosen.includes(p.id);
    return (
      <button key={p.id} type="button" aria-pressed={on} onClick={() => onPick(p.id, many)}
        className={cn("w-full min-h-[44px] flex items-center gap-2.5 rounded-[12px] px-2 text-left transition-colors", on ? "bg-[#E3F4EE]" : "hover:bg-[#F2F8F6]")}>
        <span className={cn("w-7 h-7 rounded-full flex items-center justify-center text-[12px] font-bold flex-shrink-0", on ? "bg-[#0B7F60] text-white" : "bg-[#EEF2F1] text-[#33504B]")} aria-hidden>
          {on ? <Check className="w-4 h-4" /> : p.name.charAt(0).toUpperCase()}
        </span>
        <span className={cn("flex-1 min-w-0 truncate text-[14px]", on ? "font-bold text-[#0A5C47]" : "font-semibold text-[#17151F]")}>{p.name}</span>
        {p.owner && <OwnerMark />}
      </button>
    );
  };

  return (
    <div ref={box} role="group" aria-label={label} className="sp-fade-in rounded-[14px] border border-[#CFE3DC] bg-white p-2 shadow-[0_8px_24px_-14px_rgba(23,21,31,0.3)]"
      onKeyDown={e => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }}>
      <label className="flex items-center gap-2 h-11 px-3 rounded-[12px] bg-[#F4F7F6] focus-within:ring-2 focus-within:ring-[#0B7F60]/30">
        <Search className="w-4 h-4 text-[#6B6680] flex-shrink-0" aria-hidden />
        <input ref={search} value={q} onChange={e => setQ(e.target.value)} placeholder="Search a name" aria-label="Search a name" style={{ outline: "none" }}
          className="flex-1 min-w-0 bg-transparent text-[16px] sm:text-[14px] text-[#17151F] outline-none" />
      </label>
      <div className="mt-1.5 max-h-[232px] overflow-y-auto overscroll-contain space-y-0.5">
        {shown.fit.map(row)}
        {shown.rest.length > 0 && <p className="px-2 pt-2 pb-1 text-[12px] font-semibold text-[#6B6680]">Others on your team</p>}
        {shown.rest.map(row)}
        {!shown.fit.length && !shown.rest.length && <p className="px-2 py-3 text-[13px] text-[#6B6680]">{people.length ? "Nobody by that name on your team." : "Nobody on your team yet. Add people in Team."}</p>}
        {shown.hidden > 0 && shown.fit.length > 0 && <p className="px-2 pt-1.5 text-[12px] text-[#6B6680]">Search to find someone else on your team.</p>}
      </div>
      <div className="mt-1.5 pt-1.5 border-t border-[#EEF2F1] flex flex-wrap items-center gap-x-2">
        {manyLabel && chosen.length > 0 && (
          <label className="min-h-[40px] px-2 inline-flex items-center gap-2 text-[13px] text-[#4A4658] cursor-pointer">
            <input type="checkbox" checked={many} onChange={e => setMany(e.target.checked)} className="w-4 h-4 accent-[#0B7F60]" />{manyLabel}
          </label>
        )}
        {onClear && chosen.length > 0 && (
          <button type="button" onClick={onClear} className="min-h-[40px] px-2 rounded-full text-[13px] font-semibold text-[#A3243F] inline-flex items-center gap-1.5"><UserMinus className="w-4 h-4" />Take off</button>
        )}
        <button type="button" onClick={onClose} className="ml-auto min-h-[40px] px-3 rounded-full text-[13px] font-semibold text-[#17151F] hover:bg-[#F4F7F6]">Close</button>
      </div>
    </div>
  );
}
