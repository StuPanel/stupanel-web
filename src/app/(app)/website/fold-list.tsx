"use client";

/**
 * A list that stays tidy however long it gets (Website → Reviews, Questions): the count and "Add" sit at the top
 * and never move; each entry is one short row (its title and first words) that opens to edit; a new entry goes
 * on top (Faisal 4-DEC-2026: the newest first, the older ones move down) and opens. Arrows change the order the website shows.
 */
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Check, ChevronDown, ChevronUp, Plus, Trash2 } from "lucide-react";
import { askConfirm } from "@/components/feedback";
import { cn } from "@/lib/utils";

const iconBtn = "w-9 h-9 rounded-full bg-[#F5F3FA] hover:bg-[#EEEBF4] disabled:opacity-30 flex items-center justify-center text-[#4A4658] flex-shrink-0";

export function FoldList<T>({ list, max, empty, set, noun, title, words, done, filled, edit, extraAdd, emptyText, thumb, keyOf, addLabel, plural }: {
  list: T[]; max: number; empty: T; set: (l: T[]) => void;
  /** "review", "question" */ noun: string;
  /** The row's bold line and the lighter line under it. */
  title: (x: T) => string; words: (x: T) => string;
  /** Everything the website needs is filled. */ done: (x: T) => boolean;
  /** Something was typed (so removing it asks first). */ filled: (x: T) => boolean;
  edit: (x: T, put: (p: Partial<T>) => void, i: number) => React.ReactNode;
  /** A small picture in place of the number (albums, stories). */ thumb?: (x: T) => React.ReactNode;
  /** A stable key for each entry (its id). */ keyOf?: (x: T, i: number) => string | number;
  /** The Add button's words ("Add an album"). */ addLabel?: string;
  /** "stories" (default: noun + s). */ plural?: string;
  /** Another way to add (suggestions), beside the Add button. */ extraAdd?: React.ReactNode;
  emptyText: string;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const [fresh, setFresh] = useState(0);
  const rows = useRef<(HTMLDivElement | null)[]>([]);
  // A new entry is at the bottom: bring it into view and put the cursor in its first box.
  useEffect(() => {
    if (!fresh) return;
    const el = rows.current[0];
    el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    el?.querySelector<HTMLElement>("input, textarea")?.focus({ preventScroll: true });
  }, [fresh]);

  const add = () => { set([empty, ...list]); setOpen(0); setFresh(n => n + 1); };
  const move = (i: number, by: number) => {
    const l = [...list]; const [x] = l.splice(i, 1); l.splice(i + by, 0, x); set(l);
    setOpen(o => (o === i ? i + by : o === i + by ? i : o));
  };
  const remove = async (i: number) => {
    if (filled(list[i]) && !(await askConfirm({ title: `Remove this ${noun}?`, message: `“${title(list[i])}” is taken off the website when you publish.`, confirmLabel: "Remove", danger: true }))) return;
    set(list.filter((_, k) => k !== i));
    setOpen(o => (o === null || o === i ? null : o > i ? o - 1 : o));
  };

  return (
    <div>
      <div className="px-4 py-3 flex items-center gap-2 flex-wrap border-b border-[#F1EEF8]">
        <p className="text-[13px] font-semibold text-[#4A4658] flex-1 min-w-[120px]" aria-live="polite">{max >= 100 ? `${list.length} ${list.length === 1 ? noun : plural ?? `${noun}s`}` : `${list.length} of ${max} ${plural ?? `${noun}s`}`}</p>
        {extraAdd}
        <button type="button" onClick={add} disabled={list.length >= max}
          className="h-10 px-4 rounded-full bg-[#7D5CEF] hover:bg-[#6143CF] disabled:opacity-40 text-white text-sm font-semibold inline-flex items-center gap-1.5"><Plus className="w-4 h-4" />{addLabel ?? `Add a ${noun}`}</button>
      </div>
      {list.length === 0 && <p className="px-4 py-6 text-center text-[14px] text-[#6B6680]">{emptyText}</p>}
      {list.map((x, i) => {
        const isOpen = open === i;
        const ok = done(x);
        return (
          <div key={keyOf ? keyOf(x, i) : i} ref={el => { rows.current[i] = el; }} className={cn("px-4 scroll-mt-28 scroll-mb-8", isOpen ? "py-3.5 bg-[#FBFAFE]" : "py-2")}>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setOpen(isOpen ? null : i)} aria-expanded={isOpen} className="flex items-center gap-3 flex-1 min-w-0 text-left min-h-12">
                {thumb ? thumb(x) : (
                  <span className={cn("w-7 h-7 rounded-full text-[12px] font-bold flex items-center justify-center flex-shrink-0", ok ? "bg-[#E2F4EA] text-[#1F8A5B]" : "bg-[#FFF4D6] text-[#8A5A00]")}>
                    {ok ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : i + 1}
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold text-[#17151F] truncate">{title(x)}</span>
                  {!isOpen && <span className={cn("block text-[13px] truncate", ok ? "text-[#6B6680]" : "text-[#8A5A00]")}>{words(x) || "Tap to fill this in"}</span>}
                </span>
                {isOpen ? <ChevronUp className="w-5 h-5 text-[#6B6680] flex-shrink-0" /> : <ChevronDown className="w-5 h-5 text-[#6B6680] flex-shrink-0" />}
              </button>
              {list.length > 1 && <>
                <button type="button" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move ${noun} ${i + 1} up`} className={cn(iconBtn, "hidden sm:flex")}><ArrowUp className="w-4 h-4" /></button>
                <button type="button" disabled={i === list.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${noun} ${i + 1} down`} className={cn(iconBtn, "hidden sm:flex")}><ArrowDown className="w-4 h-4" /></button>
              </>}
              <button type="button" onClick={() => void remove(i)} aria-label={`Remove ${noun} ${i + 1}`} className="w-9 h-9 rounded-full bg-[#F5F3FA] hover:bg-[#FDECEF] hover:text-[#C2304F] text-[#6B6680] flex items-center justify-center flex-shrink-0"><Trash2 className="w-4 h-4" /></button>
            </div>
            {isOpen && (
              <div className={cn("mt-2.5", !thumb && "sm:pl-10")}>
                {edit(x, p => set(list.map((y, k) => (k === i ? { ...y, ...p } : y))), i)}
                {list.length > 1 && (
                  <div className="mt-2 flex gap-2 sm:hidden">
                    <button type="button" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move ${noun} ${i + 1} up`} className={iconBtn}><ArrowUp className="w-4 h-4" /></button>
                    <button type="button" disabled={i === list.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${noun} ${i + 1} down`} className={iconBtn}><ArrowDown className="w-4 h-4" /></button>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
