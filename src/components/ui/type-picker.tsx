"use client";

/**
 * Program type chooser. One tidy field shows the chosen type; under it sit the few types this person
 * picks most (one tap). Tapping the field opens the whole list, in groups: a sheet that slides up on a
 * phone, a panel that drops under the field on a computer. Arrow keys, Enter and Esc work.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search } from "lucide-react";
import { cn } from "@/lib/utils";

type T = { id: string; name: string };
const KEY = "sp.typePicks";
const GROUPS: [string, RegExp][] = [
  ["Weddings", /wedding|engagement|holud|nikah|akd|reception|বিয়ে|বিবাহ|গায়ে|আকদ/i],
  ["Shoots", /shoot|portrait|session|শুট/i],
];
const groupOf = (name: string) => (/pre-?wedding/i.test(name) ? "Shoots" : GROUPS.find(([, re]) => re.test(name))?.[0] ?? "Events and more");

function readPicks(): Record<string, number> {
  try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch { return {}; }
}

export function TypePicker({ types, value, onChange, emptyText }: { types: T[]; value: string; onChange: (id: string) => void; emptyText?: string }) {
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  // Read once, on first use (these forms open after the page is on screen).
  const [picks, setPicks] = useState<Record<string, number>>(() => (typeof window === "undefined" ? {} : readPicks()));
  const [phone, setPhone] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const chosen = types.find(t => t.id === value);

  // The three this person picks most; before any pick, the first three of the studio's list.
  const quick = useMemo(() => {
    const ranked = [...types].sort((a, b) => (picks[b.id] ?? 0) - (picks[a.id] ?? 0));
    const top = (Object.keys(picks).length ? ranked : types).slice(0, 3);
    return chosen && !top.some(t => t.id === chosen.id) ? [chosen, ...top.slice(0, 2)] : top;
  }, [types, picks, chosen]);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? types.filter(t => t.name.toLowerCase().includes(s)) : types;
  }, [types, q]);
  const grouped = useMemo(() => {
    const order = ["Weddings", "Shoots", "Events and more"];
    const m = new Map<string, T[]>();
    for (const t of shown) { const g = groupOf(t.name); m.set(g, [...(m.get(g) ?? []), t]); }
    const gs = order.filter(g => m.has(g)).map(g => ({ g, items: m.get(g)! }));
    return gs.length > 1 && types.length > 5 ? gs : [{ g: "", items: shown }];
  }, [shown, types.length]);
  const flat = grouped.flatMap(x => x.items);

  const openIt = () => {
    setPhone(window.matchMedia("(max-width: 639px)").matches);
    setQ(""); setAt(Math.max(0, types.findIndex(t => t.id === value))); setClosing(false); setOpen(true);
  };
  const close = () => { setClosing(true); window.setTimeout(() => { setOpen(false); setClosing(false); }, 170); };
  const pick = (id: string) => {
    if (id !== value) onChange(id);
    const next = { ...picks, [id]: (picks[id] ?? 0) + 1 };
    setPicks(next); try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode */ }
    if (open) close();
  };

  // Computer: a click outside closes the panel.
  useEffect(() => {
    if (!open || phone) return;
    const off = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) close(); };
    document.addEventListener("mousedown", off);
    return () => document.removeEventListener("mousedown", off);
  }, [open, phone]);
  useEffect(() => { if (open) list.current?.querySelector<HTMLElement>(`[data-i="${at}"]`)?.scrollIntoView({ block: "nearest" }); }, [open, at]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") { e.stopPropagation(); close(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); setAt(i => Math.min(flat.length - 1, i + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setAt(i => Math.max(0, i - 1)); }
    else if (e.key === "Enter" && flat[at]) { e.preventDefault(); pick(flat[at].id); }
  };

  if (!types.length) return <p className="text-[13px] text-[#6B6680]">{emptyText ?? "Set program types in Settings → Program types."}</p>;

  let n = -1;
  const body = (
    <>
      {types.length > 7 && (
        <div className="px-3 pt-3 pb-1">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#6B6680] pointer-events-none" aria-hidden />
            <input autoFocus={!phone} value={q} onChange={e => { setQ(e.target.value); setAt(0); }} onKeyDown={onKey} placeholder="Search types" aria-label="Search program types"
              className="w-full h-11 pl-10 pr-3 rounded-full bg-[#F5F3FA] text-[14.5px] text-[#17151F] placeholder:text-[#6B6680] !outline-none !ring-0 focus:bg-[#EFECF6] transition-colors" />
          </div>
        </div>
      )}
      <div ref={list} role="listbox" aria-label="Program type" tabIndex={-1} onKeyDown={onKey} className="overflow-y-auto overscroll-contain px-2 pb-2 pt-1 max-h-[min(60vh,420px)] outline-none">
        {flat.length === 0 && <p className="px-3 py-6 text-center text-[13.5px] text-[#6B6680]">No type with that name</p>}
        {grouped.map(({ g, items }) => (
          <div key={g || "all"}>
            {g && <p className="px-3 pt-3 pb-1 text-[12px] font-bold text-[#6B6680]">{g}</p>}
            {items.map(t => { n += 1; const i = n; const on = t.id === value; return (
              <button key={t.id} type="button" role="option" aria-selected={on} data-i={i} onClick={() => pick(t.id)} onMouseEnter={() => setAt(i)}
                className={cn("w-full min-h-[46px] px-3 rounded-[14px] flex items-center gap-3 text-left text-[15px] transition-colors",
                  on ? "font-bold text-[#17151F]" : "font-medium text-[#2B2838]", at === i ? "bg-[#F1EEF9]" : "")}>
                <span className="flex-1 min-w-0 truncate">{t.name}</span>
                {on && <Check className="w-[18px] h-[18px] text-[#7D5CEF] flex-shrink-0" aria-hidden />}
              </button>
            ); })}
          </div>
        ))}
      </div>
    </>
  );

  return (
    <div ref={wrap} className="relative">
      <button type="button" aria-haspopup="listbox" aria-expanded={open} onClick={() => (open ? close() : openIt())}
        className={cn("w-full h-12 pl-4 pr-3 rounded-[14px] bg-[#F5F3FA] hover:bg-[#EFECF6] flex items-center gap-2 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#7D5CEF]", open && "ring-2 ring-[#7D5CEF] bg-white")}>
        <span className={cn("flex-1 min-w-0 truncate text-[15px]", chosen ? "font-semibold text-[#17151F]" : "text-[#6B6680]")}>{chosen?.name ?? "Choose a type"}</span>
        <ChevronDown className={cn("w-[18px] h-[18px] text-[#6B6680] flex-shrink-0 transition-transform duration-200", open && "rotate-180")} aria-hidden />
      </button>

      {/* One-tap picks */}
      {quick.length > 1 && (
        <div className="flex flex-wrap gap-2 mt-2.5" role="group" aria-label="Types you pick most">
          {quick.map(t => (
            <button key={t.id} type="button" aria-pressed={t.id === value} onClick={() => pick(t.id)}
              className={cn("h-9 px-3.5 rounded-full text-[13px] font-semibold transition-colors duration-150 active:scale-[.97]", t.id === value ? "bg-[#17151F] text-white" : "bg-[#F5F3FA] text-[#4A4658] hover:bg-[#EEEBF4]")}>{t.name}</button>
          ))}
          {types.length > quick.length && (
            <button type="button" onClick={openIt} className="h-9 px-3 rounded-full text-[13px] font-semibold text-[#5B3FD0] hover:bg-[#F1EEF9] transition-colors">All {types.length} types</button>
          )}
        </div>
      )}

      {/* Computer: the list drops under the field */}
      {open && !phone && (
        <div className={cn("absolute z-40 left-0 right-0 top-[54px] bg-white rounded-[18px] shadow-[0_18px_50px_-12px_rgba(22,18,40,.28),0_0_0_1px_rgba(22,18,40,.06)] overflow-hidden origin-top",
          closing ? "animate-[sp-fade-out_.16s_ease-in_both]" : "animate-[sp-pop_.2s_cubic-bezier(.2,.8,.2,1)_both]")}>
          {body}
        </div>
      )}

      {/* Phone: a sheet slides up */}
      {open && phone && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-[80] flex flex-col justify-end" role="dialog" aria-modal="true" aria-label="Program type">
          <div onClick={close} className={cn("absolute inset-0 bg-[#16141D]/45", closing ? "animate-[sp-fade-out_.17s_ease-in_both]" : "animate-[sp-fade_.2s_ease-out_both]")} />
          <div className={cn("relative bg-white rounded-t-[26px] pb-[max(12px,env(safe-area-inset-bottom))] shadow-2xl",
            closing ? "animate-[sp-sheet-down_.17s_ease-in_both]" : "animate-[sp-sheet-up_.28s_cubic-bezier(.2,.8,.2,1)_both]")}>
            <span aria-hidden className="block w-10 h-1.5 rounded-full bg-[#D9D5E3] mx-auto mt-2.5" />
            <div className="flex items-center justify-between px-5 pt-3 pb-1">
              <p className="text-[17px] font-extrabold text-[#17151F]">Program type</p>
              <button type="button" onClick={close} className="h-10 px-3 rounded-full text-[14px] font-semibold text-[#5B3FD0]">Close</button>
            </div>
            {body}
          </div>
        </div>, document.body)}
    </div>
  );
}
