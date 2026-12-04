"use client";

/** Main categories and their sub-categories: rename, emoji, colour, order, hide. Nothing is deleted, so old costs keep their place. */
import { useState } from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff, Loader2, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { notify } from "@/components/feedback";
import { costApi, type Cat } from "./kit";

const COLORS = ["#38BDF8", "#818CF8", "#34D399", "#FBBF24", "#E879F9", "#A78BFA", "#F472B6", "#2DD4BF", "#FB923C", "#94A3B8", "#F87171", "#A3E635"];

export function CategoriesTab({ cats, onChanged }: { cats: Cat[]; onChanged: (c: Cat[]) => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [newMain, setNewMain] = useState("");
  const [newSub, setNewSub] = useState<Record<string, string>>({});
  const [showHidden, setShowHidden] = useState(false);

  async function call(key: string, path: string, method: string, body: unknown, ok?: string) {
    setBusy(key);
    try { onChanged(await costApi<Cat[]>(path, { method, body })); if (ok) notify(ok); return true; }
    catch (e) { notify((e as Error).message, { error: true }); return false; }
    finally { setBusy(null); }
  }
  const patch = (c: Cat, body: Record<string, unknown>, ok?: string) => call(c.id, `/categories/${c.id}`, "PATCH", body, ok);
  async function addMain() {
    const name = newMain.trim();
    if (!name) return;
    if (await call("new", "/categories", "POST", { name, icon: "📁", color: COLORS[cats.length % COLORS.length] }, "Category added")) setNewMain("");
  }
  async function addSub(c: Cat) {
    const name = (newSub[c.id] ?? "").trim();
    if (!name) return;
    if (await call(`sub-${c.id}`, "/categories", "POST", { name, parentId: c.id }, "Sub-category added")) setNewSub(s => ({ ...s, [c.id]: "" }));
  }
  /** Swap places with the neighbour (sort numbers are rewritten 10, 20, 30… so they never tie). */
  async function move(list: Cat[], i: number, by: number) {
    const j = i + by;
    if (j < 0 || j >= list.length) return;
    const order = [...list];
    [order[i], order[j]] = [order[j], order[i]];
    setBusy(order[i].id);
    try {
      let last: Cat[] = cats;
      for (const [k, c] of order.entries()) if (c.sortOrder !== (k + 1) * 10) last = await costApi<Cat[]>(`/categories/${c.id}`, { method: "PATCH", body: { sortOrder: (k + 1) * 10 } });
      onChanged(last);
    } catch (e) { notify((e as Error).message, { error: true }); }
    finally { setBusy(null); }
  }

  const mains = cats.filter(c => showHidden || !c.archived);
  const hidden = cats.filter(c => c.archived).length + cats.reduce((t, c) => t + c.subs.filter(s => s.archived).length, 0);

  return (
    <div className="mt-5 max-w-3xl">
      <p className="text-sm text-slate-400">Each cost goes in a category, and can go in one of its sub-categories. A hidden one leaves the add form; its old costs stay where they are.</p>
      {hidden > 0 && <button type="button" onClick={() => setShowHidden(h => !h)} className="mt-2 text-sm text-emerald-300">{showHidden ? "Hide the hidden ones" : `Show ${hidden} hidden`}</button>}

      <ul className="mt-4 space-y-3">
        {mains.map((c, i) => (
          <li key={c.id} className={cn("bg-slate-800/60 border border-slate-700/60 rounded-2xl p-3 sm:p-4", c.archived && "opacity-60")}>
            <div className="flex items-center gap-2">
              <input defaultValue={c.icon ?? ""} maxLength={4} aria-label={`Emoji for ${c.name}`} onBlur={e => { const v = e.target.value.trim(); if (v !== (c.icon ?? "")) patch(c, { icon: v }); }}
                className="w-11 h-11 rounded-xl text-center text-xl bg-slate-900 border border-slate-700 outline-none focus:border-emerald-500" style={{ background: `${c.color ?? "#64748B"}26` }} />
              <input defaultValue={c.name} maxLength={80} aria-label="Category name" onBlur={e => { const v = e.target.value.trim(); if (v && v !== c.name) patch(c, { name: v }, "Renamed"); else e.target.value = c.name; }}
                className="flex-1 min-w-0 h-11 rounded-xl bg-transparent border border-transparent hover:border-slate-700 focus:border-emerald-500 focus:bg-slate-900 px-3 text-[15px] font-semibold text-white outline-none" />
              <span className="hidden md:inline text-xs text-slate-500 whitespace-nowrap">{c.costs + c.subs.reduce((t, s) => t + s.costs, 0)} costs</span>
              {busy === c.id && <Loader2 className="w-4 h-4 animate-spin text-slate-400" />}
              <button type="button" onClick={() => move(mains, i, -1)} disabled={i === 0} aria-label="Move up" className="w-8 h-8 sm:w-9 sm:h-9 rounded-full hover:bg-slate-700 text-slate-400 flex items-center justify-center disabled:opacity-25"><ArrowUp className="w-4 h-4" /></button>
              <button type="button" onClick={() => move(mains, i, 1)} disabled={i === mains.length - 1} aria-label="Move down" className="w-8 h-8 sm:w-9 sm:h-9 rounded-full hover:bg-slate-700 text-slate-400 flex items-center justify-center disabled:opacity-25"><ArrowDown className="w-4 h-4" /></button>
              <button type="button" onClick={() => patch(c, { archived: !c.archived }, c.archived ? "Shown again" : "Hidden")} aria-label={c.archived ? "Show" : "Hide"} title={c.archived ? "Show again" : "Hide"} className="w-9 h-9 rounded-full hover:bg-slate-700 text-slate-400 flex items-center justify-center">{c.archived ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}</button>
            </div>
            <div className="flex gap-2 mt-2 pl-[52px] overflow-x-auto [scrollbar-width:none] py-0.5">
              {COLORS.map(col => (
                <button key={col} type="button" onClick={() => patch(c, { color: col })} aria-label={`Colour ${col}`} aria-pressed={c.color === col}
                  className={cn("w-6 h-6 rounded-full border-2 flex-shrink-0", c.color === col ? "border-white" : "border-transparent")} style={{ background: col }} />
              ))}
            </div>
            <ul className="mt-3 pl-[52px] space-y-1.5">
              {c.subs.filter(s => showHidden || !s.archived).map(s => (
                <li key={s.id} className={cn("flex items-center gap-2", s.archived && "opacity-60")}>
                  <span className="text-slate-600">└</span>
                  <input defaultValue={s.name} maxLength={80} aria-label="Sub-category name" onBlur={e => { const v = e.target.value.trim(); if (v && v !== s.name) patch(s, { name: v }, "Renamed"); else e.target.value = s.name; }}
                    className="flex-1 min-w-0 h-9 rounded-lg bg-transparent border border-transparent hover:border-slate-700 focus:border-emerald-500 focus:bg-slate-900 px-2.5 text-sm text-slate-200 outline-none" />
                  <span className="text-xs text-slate-500">{s.costs}</span>
                  <button type="button" onClick={() => patch(s, { archived: !s.archived }, s.archived ? "Shown again" : "Hidden")} aria-label={s.archived ? "Show" : "Hide"} className="w-8 h-8 rounded-full hover:bg-slate-700 text-slate-500 flex items-center justify-center">{s.archived ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}</button>
                </li>
              ))}
              <li className="flex items-center gap-2">
                <span className="text-slate-600">└</span>
                <input value={newSub[c.id] ?? ""} onChange={e => setNewSub(x => ({ ...x, [c.id]: e.target.value }))} onKeyDown={e => { if (e.key === "Enter") addSub(c); }} maxLength={80} placeholder="Add a sub-category"
                  className="flex-1 min-w-0 h-9 rounded-lg bg-slate-900/60 border border-slate-700/60 px-2.5 text-sm text-white placeholder:text-slate-500 outline-none focus:border-emerald-500" />
                <button type="button" onClick={() => addSub(c)} disabled={!(newSub[c.id] ?? "").trim() || busy === `sub-${c.id}`} aria-label="Add sub-category" className="w-8 h-8 rounded-full bg-slate-700 text-white flex items-center justify-center disabled:opacity-30"><Plus className="w-4 h-4" /></button>
              </li>
            </ul>
          </li>
        ))}
      </ul>

      <div className="mt-4 flex gap-2">
        <input value={newMain} onChange={e => setNewMain(e.target.value)} onKeyDown={e => { if (e.key === "Enter") addMain(); }} maxLength={80} placeholder="New main category, e.g. Travel"
          className="flex-1 h-11 rounded-full bg-slate-800 border border-slate-700 px-4 text-sm text-white placeholder:text-slate-500 outline-none focus:border-emerald-500" />
        <button type="button" onClick={addMain} disabled={!newMain.trim() || busy === "new"} className="h-11 px-5 rounded-full bg-emerald-500 text-slate-950 text-sm font-semibold disabled:opacity-40 inline-flex items-center gap-1.5"><Plus className="w-4 h-4" />Add</button>
      </div>
    </div>
  );
}
