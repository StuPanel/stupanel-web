"use client";
/* eslint-disable react-hooks/refs -- useRowDrag hands out event handlers; they read its ref on a press, never while drawing */

/**
 * A list on the website (albums, films, stories, reviews, questions): short rows with a picture, a name and what is
 * missing; everything that can be done to one is under its "⋯". A press opens it in the same place, with Back above.
 * A new one goes on top (Faisal 4-DEC-2026) and opens. Deleting offers Undo.
 */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowUp, ArrowUpToLine, GripVertical, PenLine, Plus, Search, Trash2 } from "lucide-react";
import { inputCls } from "@/components/ui/form-kit";
import { cn } from "@/lib/utils";
import { RowMenu, moved, useRowDrag, type Icon, type MenuEntry } from "./ed-kit";
import { useEditor } from "./editor-ctx";

/** One row: handle, picture, name, line, note in amber, "⋯". */
export function ListRow({ grip, style, lifted, thumb, title, tags, sub, warn, onOpen, menu, menuLabel, children }: {
  grip?: React.ComponentProps<"button">; style?: React.CSSProperties; lifted?: boolean; thumb?: React.ReactNode; title: string; tags?: React.ReactNode; sub?: string; warn?: string;
  onOpen: () => void; menu: (MenuEntry | false | null | undefined)[]; menuLabel: string; children?: React.ReactNode;
}) {
  return (
    <div data-row style={style} className={cn("relative", lifted && "z-[5]")}>
      <div className={cn("we-row", lifted && "lift")}>
        {grip ? <button {...grip}><GripVertical className="w-[18px] h-[18px]" aria-hidden /></button> : <span className="w-2 flex-none" />}
        <button type="button" onClick={onOpen} className="we-open">
          {thumb}
          <span className="min-w-0 flex-1 grid gap-px">
            <span className="we-name truncate">{title}{tags}</span>
            {sub && <span className="we-help truncate">{sub}</span>}
            {warn && <span className="we-cap !text-[#8A5200] truncate">{warn}</span>}
          </span>
        </button>
        <RowMenu label={menuLabel} items={menu} />
      </div>
      {children}
    </div>
  );
}

/** The box a row's picture stands in. */
export function Thumb({ children, wide }: { children: React.ReactNode; wide?: boolean }) {
  return <span className={cn("h-12 rounded-[10px] overflow-hidden bg-[#F1EEF8] flex-none flex items-center justify-center text-[#8A8599]", wide ? "w-[68px]" : "w-12")}>{children}</span>;
}

/** Nothing here yet: what this page is for, and the one button to start. */
export function EmptyList({ icon: I, title, text, children }: { icon: Icon; title: string; text: string; children: React.ReactNode }) {
  return (
    <div className="px-8 py-11 flex flex-col items-center text-center">
      <span className="we-ghost mb-4" aria-hidden="true"><span><I className="w-7 h-7" /></span></span>
      <h2 className="text-[17px] leading-6 font-semibold">{title}</h2>
      <p className="we-help mt-1.5 max-w-[300px]">{text}</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">{children}</div>
    </div>
  );
}

export function FindBox({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <label className="relative block px-4 py-3 border-b border-[#EEEBF4]">
      <Search className="w-[18px] h-[18px] absolute left-8 top-1/2 -translate-y-1/2 text-[#6B6680]" aria-hidden />
      <input type="search" aria-label={label} placeholder={label} value={value} onChange={e => onChange(e.target.value)} className={cn(inputCls, "!pl-11")} />
    </label>
  );
}

export function ListEditor<T>({ list, max, empty, set, open, onOpen, noun, first, plural, title, sub, warn, filled, thumb, keyOf, edit, extraAdd, icon, emptyTitle, emptyText, newest = "top" }: {
  list: T[]; max: number; empty: T; set: (l: T[]) => void;
  /** The one that is open (its place in the list) */ open: number | null; onOpen: (i: number | null) => void;
  /** "album" */ noun: string; /** "your first album" */ first: string; plural?: string;
  title: (x: T) => string; sub: (x: T) => string; /** What it still needs before visitors see it well */ warn?: (x: T) => string | undefined;
  /** Something was typed or chosen (an untouched new one is dropped again on Back) */ filled: (x: T) => boolean;
  thumb?: (x: T) => React.ReactNode; keyOf?: (x: T, i: number) => string | number;
  edit: (x: T, put: (p: Partial<T>) => void, i: number) => React.ReactNode;
  /** Another way to add, above the list */ extraAdd?: React.ReactNode;
  icon: Icon; emptyTitle: string; emptyText: string; newest?: "top" | "bottom";
}) {
  const { slot, say } = useEditor();
  const [q, setQ] = useState("");
  const many = plural ?? `${noun}s`, cap = noun[0].toUpperCase() + noun.slice(1);
  const drag = useRowDrag(list.length, (a, b) => set(moved(list, a, b)));
  const now = useRef({ list, set, filled });
  useEffect(() => { now.current = { list, set, filled }; });
  const was = useRef<number | null>(open), deleted = useRef(false);
  useEffect(() => {
    const before = was.current; was.current = open;
    if (deleted.current) { deleted.current = false; return; }
    const { list: l, set: put, filled: has } = now.current;
    if (before !== null && open === null && l[before] !== undefined && !has(l[before])) put(l.filter((_, i) => i !== before));
  }, [open]);

  const add = () => { if (list.length >= max) return say(`The website holds ${max} ${many}. Delete one first.`); setQ(""); set(newest === "top" ? [empty, ...list] : [...list, empty]); onOpen(newest === "top" ? 0 : list.length); };
  const remove = (i: number) => { if (open !== null) { deleted.current = true; onOpen(null); } set(list.filter((_, k) => k !== i)); say(`${cap} deleted`, true); };
  const x = open !== null ? list[open] : undefined;

  if (x !== undefined && open !== null) {
    return (
      <div key={keyOf ? keyOf(x, open) : open} className="px-6 max-lg:px-5 pt-5 pb-7">
        {warn?.(x) && filled(x) && <p className="mb-4 rounded-[12px] bg-[#FFF3E0] text-[#7A4B00] px-3.5 py-2.5 text-[13px] font-semibold">{warn(x)}</p>}
        {edit(x, p => set(list.map((y, k) => (k === open ? { ...y, ...p } : y))), open)}
        <div className="mt-7 pt-5 border-t border-[#EEEBF4]"><button type="button" onClick={() => remove(open)} className="we-btn red sm"><Trash2 className="w-4 h-4" aria-hidden />Delete this {noun}</button></div>
      </div>
    );
  }
  if (!list.length) return <EmptyList icon={icon} title={emptyTitle} text={emptyText}><button type="button" onClick={add} className="we-btn main">Add {first}</button>{extraAdd}</EmptyList>;
  const find = q.trim().toLowerCase();
  const rows = list.map((y, i) => ({ y, i })).filter(({ y }) => !find || `${title(y)} ${sub(y)}`.toLowerCase().includes(find));
  return (
    <div>
      {slot && createPortal(<button type="button" onClick={add} className="we-btn plain sm"><Plus className="w-4 h-4" aria-hidden />Add {/^[aeiou]/.test(noun) ? "an" : "a"} {noun}</button>, slot)}
      {list.length > 5 && <FindBox value={q} onChange={setQ} label={`Find by name in ${list.length} ${many}`} />}
      {extraAdd && <div className="px-4 py-2.5 border-b border-[#EEEBF4]">{extraAdd}</div>}
      <div ref={drag.box}>
        {rows.map(({ y, i }) => (
          <ListRow key={keyOf ? keyOf(y, i) : i} title={title(y)} sub={sub(y)} warn={warn?.(y)} thumb={thumb?.(y)} onOpen={() => onOpen(i)} menuLabel={`More for ${title(y)}`}
            grip={!find && list.length > 1 ? drag.grip(i, title(y)) : undefined} style={find ? undefined : drag.style(i)} lifted={drag.lifted === i}
            menu={[
              { label: "Edit", icon: PenLine, onClick: () => onOpen(i) },
              i > 1 && { label: "Move to the top", icon: ArrowUpToLine, onClick: () => set(moved(list, i, 0)) },
              i > 0 && { label: "Move up", icon: ArrowUp, onClick: () => set(moved(list, i, i - 1)) },
              i < list.length - 1 && { label: "Move down", icon: ArrowDown, onClick: () => set(moved(list, i, i + 1)) },
              { label: "Delete", icon: Trash2, bad: true, onClick: () => remove(i) },
            ]} />
        ))}
      </div>
      {!rows.length && <p className="we-help px-6 py-8 text-center">Nothing has that name.</p>}
    </div>
  );
}
