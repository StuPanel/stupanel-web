"use client";

/**
 * Super Admin → Music → Picks: what to do with the ticked songs (Faisal 23-DEC-2026). Pin them as trending, take the
 * pins off, or put them all in one folder. Every change can be undone from the same place.
 */
import { useMemo, useState } from "react";
import { Check, Flame, FlameKindling, FolderPlus, Loader2, Search, Undo2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { BULK_MAX } from "./picks-kit";

type Tag = { id: string; name: string; parent?: string | null; hidden?: boolean; also?: string[] };
export type BulkAction = { action: "pin" | "unpin" } | { action: "folder"; event: string; name: string };

const small = "h-9 px-3 rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-40";

export function BulkBar({ count, away, pinned, shown, allShown, busy, onAll, onClear, onClose, onAct, onFolder }: {
  /** Ticked songs; of them not in the list now; of them with a pin */
  count: number; away: number; pinned: number; shown: number; allShown: boolean; busy: boolean;
  onAll: () => void; onClear: () => void; onClose: () => void; onAct: (a: BulkAction) => void; onFolder: () => void;
}) {
  const many = count > BULK_MAX;
  return (
    <div role="region" aria-label="Chosen songs" className="sticky top-2 z-20 bg-slate-800 border border-indigo-500/60 rounded-xl p-2.5 shadow-xl flex items-center gap-2 flex-wrap">
      <div className="min-w-0 flex-1 basis-52 px-1">
        <p className="text-sm font-semibold text-white tabular-nums" aria-live="polite">{count ? `${count} song${count === 1 ? "" : "s"} chosen` : "Tick the songs to change"}</p>
        <p className={cn("text-xs", many ? "text-amber-200" : "text-slate-400")}>
          {many ? `Up to ${BULK_MAX} at a time. Take some off.` : away ? `${away} of them ${away === 1 ? "is" : "are"} not in the list below` : ""}
          {!many && !away && <>
            {shown > 0 && !allShown && <button type="button" onClick={onAll} className="text-indigo-300 hover:text-white font-semibold">{shown > BULK_MAX ? `Choose the first ${BULK_MAX}` : `Choose all ${shown} here`}</button>}
          </>}
          {count > 0 && <button type="button" onClick={onClear} className={cn("text-indigo-300 hover:text-white font-semibold", (many || away > 0 || !allShown) && "ml-3")}>Clear</button>}
        </p>
      </div>
      <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
        <button type="button" disabled={busy || many || count === 0 || pinned === count} onClick={() => onAct({ action: "pin" })} className={cn(small, "bg-pink-500/25 text-pink-100 hover:bg-pink-500/40")}><Flame className="w-4 h-4" />Pin</button>
        <button type="button" disabled={busy || many || pinned === 0} onClick={() => onAct({ action: "unpin" })} className={cn(small, "bg-slate-700 text-slate-200 hover:bg-slate-600")}><FlameKindling className="w-4 h-4" />Take pin off</button>
        <button type="button" disabled={busy || many || count === 0} onClick={onFolder} className={cn(small, "bg-indigo-600 text-white hover:bg-indigo-700")}><FolderPlus className="w-4 h-4" />Put in a folder</button>
        <button type="button" onClick={onClose} className={cn(small, "text-slate-300 hover:text-white hover:bg-slate-700")}>{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />}Done</button>
      </div>
    </div>
  );
}

export function UndoBar({ text, busy, onUndo, onClose }: { text: string; busy: boolean; onUndo: () => void; onClose: () => void }) {
  return (
    <div role="status" className="sticky top-2 z-20 bg-slate-800 border border-emerald-500/50 rounded-xl pl-3.5 pr-2 py-2 shadow-xl flex items-center gap-2">
      <Check className="w-4 h-4 text-emerald-400 flex-shrink-0" />
      <p className="text-sm text-white flex-1 min-w-0">{text}</p>
      <button type="button" disabled={busy} onClick={onUndo} className={cn(small, "bg-slate-700 text-white hover:bg-slate-600")}>{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Undo2 className="w-4 h-4" />}Undo</button>
      <button type="button" onClick={onClose} aria-label="Close" className="w-9 h-9 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700 inline-flex items-center justify-center flex-shrink-0"><X className="w-4 h-4" /></button>
    </div>
  );
}

const plain = (x: string) => x.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();

/** Choose the folder: search by any of its names, or look under its event. */
export function FolderPicker({ events, counts, songs, busy, onPick, onClose }: {
  events: Tag[]; counts: Record<string, number>; songs: number; busy: boolean; onPick: (t: Tag, label: string) => void; onClose: () => void;
}) {
  const [q, setQ] = useState("");
  const groups = useMemo(() => {
    const k = plain(q);
    const hit = (t: Tag) => !k || [t.name, ...(t.also ?? [])].some(n => plain(n).includes(k));
    const live = events.filter(t => !t.hidden);
    return live.filter(t => !t.parent).map(p => {
      const kids = live.filter(t => t.parent === p.id);
      // Searching "Holud" shows all of Holud; searching "dance" shows the dance folders of every event.
      const own = kids.filter(hit);
      return { p, whole: hit(p), kids: own.length ? own : hit(p) ? kids : [] };
    }).filter(g => g.whole || g.kids.length);
  }, [events, q]);
  const row = (t: Tag, label: string, name: string) => (
    <button key={t.id} type="button" disabled={busy} onClick={() => onPick(t, label)}
      className="w-full min-h-[40px] px-3 py-1.5 rounded-lg text-left text-sm text-slate-200 hover:bg-indigo-600 hover:text-white flex items-center gap-2 disabled:opacity-50">
      <span className="flex-1 min-w-0">{name}</span><span className="text-xs tabular-nums opacity-60">{counts[t.id] ?? 0}</span>
    </button>
  );
  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Choose a folder" className="w-full max-w-md max-h-full bg-slate-800 border border-slate-700 rounded-2xl flex flex-col overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="p-4 pb-3 space-y-3 border-b border-slate-700">
          <div className="flex items-start gap-3">
            <div className="flex-1 min-w-0">
              <h2 className="text-lg font-bold text-white">Put {songs} song{songs === 1 ? "" : "s"} in…</h2>
              <p className="text-xs text-slate-400 mt-0.5">They stay in the folders they already have.</p>
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="w-9 h-9 rounded-lg hover:bg-slate-700 text-slate-400 inline-flex items-center justify-center">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />}</button>
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <input value={q} onChange={e => setQ(e.target.value)} autoFocus aria-label="Search folders" placeholder="Search: Holud, couple, dance…" className="h-10 w-full pl-9 pr-3 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white placeholder:text-slate-500 outline-none focus:border-indigo-500" />
          </div>
        </div>
        <div className="overflow-y-auto overscroll-contain p-2 space-y-2">
          {groups.map(({ p, whole, kids }) => (
            <div key={p.id}>
              {kids.length > 0 && <p className="px-3 pt-2 pb-1 text-xs font-semibold text-indigo-300">{p.name}</p>}
              {kids.map(t => row(t, `${p.name} › ${t.name}`, t.name))}
              {whole && row(p, p.name, kids.length ? `Only ${p.name}, no folder` : p.name)}
            </div>
          ))}
          {groups.length === 0 && <p className="text-sm text-slate-400 text-center py-8">No folder by that name</p>}
        </div>
      </div>
    </div>
  );
}
