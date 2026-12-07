"use client";

/**
 * StuPanel team → Music → Tags: the whole tag list in one place, the way studios see it (Faisal 7-DEC-2026).
 * Event type → block → shot, then kinds of video, moods and languages. Everything is listed; what is not needed is
 * taken out here (it leaves every picker and the AI's list; songs keep it) and can be put back.
 */
import { useMemo, useState } from "react";
import { ChevronRight, Pencil, Plus, RotateCcw, Search, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { askConfirm } from "@/components/feedback";

export type OrgTag = { id: string; name: string; also: string[]; countries: string[]; hidden: boolean; added: boolean; parent?: string | null; group?: string | null; section?: "wedding" | "other" };
export type OrgKind = "event" | "video" | "mood" | "language";
type Lists = { events: OrgTag[]; videos: OrgTag[]; moods: OrgTag[]; languages: OrgTag[]; groups?: { id: string; name: string }[] };

const FALLBACK_BLOCKS = [{ id: "setting", name: "Setting" }, { id: "portraits", name: "Portraits" }, { id: "entries", name: "Entries" }, { id: "rituals", name: "Rituals" }, { id: "moments", name: "Moments" }];
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

export function TagOrganizer({ tags, counts, busy, onHide, onDelete, onEdit, onAdd, onAddShot }: {
  tags: Lists;
  /** How many of StuPanel's picks have each tag: { event: { holud: 12 }, video: {…} … } */
  counts: Record<OrgKind, Record<string, number>>;
  busy: boolean;
  onHide: (kind: OrgKind, tag: OrgTag, hidden: boolean) => Promise<boolean>;
  /** Delete a taken-out tag for good: it leaves this list too. */
  onDelete: (kind: OrgKind, tag: OrgTag) => Promise<boolean>;
  onEdit: (kind: OrgKind, tag: OrgTag) => void;
  onAdd: (kind: OrgKind) => void;
  onAddShot: (parent: OrgTag, name: string, group: string) => Promise<boolean>;
}) {
  const blocks = tags.groups?.length ? tags.groups : FALLBACK_BLOCKS;
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const [showOut, setShowOut] = useState(true);
  const [q, setQ] = useState("");
  const [draft, setDraft] = useState<{ parent: string; name: string; group: string } | null>(null);
  const key = q.trim().toLowerCase();
  const hit = (t: OrgTag) => !key || t.name.toLowerCase().includes(key) || t.also.some(a => a.toLowerCase().includes(key));

  const top = useMemo(() => tags.events.filter(t => !t.parent), [tags.events]);
  const shotsOf = (id: string) => tags.events.filter(t => t.parent === id);
  const blockOf = (t: OrgTag) => (t.group && blocks.some(b => b.id === t.group) ? t.group : "rituals");
  const live = { types: top.filter(t => !t.hidden).length, shots: tags.events.filter(t => t.parent && !t.hidden && !top.find(p => p.id === t.parent)?.hidden).length };
  const out = tags.events.filter(t => t.hidden).length + tags.moods.filter(t => t.hidden).length + tags.languages.filter(t => t.hidden).length;

  const shownTop = top.filter(t => (showOut || !t.hidden) && (hit(t) || shotsOf(t.id).some(hit)));
  const allOpen = shownTop.length > 0 && shownTop.every(t => open.has(t.id));
  const toggle = (id: string) => setOpen(p => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  async function takeOut(kind: OrgKind, t: OrgTag) {
    if (kind === "event" && !t.parent) {
      const kids = shotsOf(t.id).filter(s => !s.hidden).length;
      if (!(await askConfirm({ title: `Take “${t.name}” out?`, message: `${kids ? `Its ${plural(kids, "shot")} go with it. ` : ""}Studios and the AI audit stop seeing it. Songs that have it keep it, and you can put it back here.`, confirmLabel: "Take out", danger: true }))) return;
    }
    await onHide(kind, t, true);
  }

  /** For good: only for a tag that was taken out first, and asked once more with what goes with it. */
  async function deleteForever(kind: OrgKind, t: OrgTag) {
    const kids = kind === "event" && !t.parent ? shotsOf(t.id).length : 0;
    const n = counts[kind]?.[t.id] ?? 0;
    const up = t.parent ? top.find(p => p.id === t.parent)?.name : "";
    if (!(await askConfirm({
      title: `Delete “${up ? `${up} › ` : ""}${t.name}” forever?`,
      message: `${kids ? `Its ${plural(kids, "shot")} are deleted with it. ` : ""}${n ? `${plural(n, "song")} of StuPanel's picks ${n === 1 ? "has" : "have"} this tag and will stop having it. ` : ""}It leaves this list too and cannot be put back. To get it again you would add it as a new tag.`,
      confirmLabel: "Delete forever", danger: true,
    }))) return;
    await onDelete(kind, t);
  }

  const iconBtn = "w-9 h-9 rounded-lg inline-flex items-center justify-center flex-shrink-0 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:opacity-50";
  const actions = (kind: OrgKind, t: OrgTag, gone: boolean) => (
    <>
      <button type="button" onClick={() => onEdit(kind, t)} aria-label={`Change ${t.name}`} title="Name, other names, countries" className={cn(iconBtn, "text-slate-400 hover:bg-slate-700 hover:text-white")}><Pencil className="w-4 h-4" /></button>
      {gone
        ? <>
            <button type="button" disabled={busy} onClick={() => void onHide(kind, t, false)} className="h-9 px-3 rounded-lg bg-slate-700 hover:bg-emerald-600 text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 flex-shrink-0 disabled:opacity-50"><RotateCcw className="w-3.5 h-3.5" />Put back</button>
            <button type="button" disabled={busy} onClick={() => void deleteForever(kind, t)} aria-label={`Delete ${t.name} forever`} title="Delete forever" className={cn(iconBtn, "text-rose-300 hover:bg-rose-600 hover:text-white")}><Trash2 className="w-4 h-4" /></button>
          </>
        : <button type="button" disabled={busy} onClick={() => void takeOut(kind, t)} aria-label={`Take ${t.name} out`} title="Take out of the list" className={cn(iconBtn, "text-slate-400 hover:bg-rose-600 hover:text-white")}><X className="w-4 h-4" /></button>}
    </>
  );
  const songs = (kind: OrgKind, id: string) => { const n = counts[kind]?.[id] ?? 0; return <span className={cn("text-xs tabular-nums flex-shrink-0 sm:w-[70px] text-right", n ? "text-slate-300" : "text-slate-500 hidden sm:inline")}>{plural(n, "song")}</span>; };

  const flat = (kind: OrgKind, title: string, list: OrgTag[]) => {
    const rows = list.filter(t => (showOut || !t.hidden) && hit(t));
    return (
      <section className="bg-slate-800 border border-slate-700 rounded-xl overflow-hidden">
        <header className="px-4 py-3 flex items-center justify-between gap-2 border-b border-slate-700/70">
          <h3 className="text-sm font-semibold text-white">{title} <span className="text-slate-500 font-normal">({list.filter(t => !t.hidden).length})</span></h3>
          <button type="button" onClick={() => onAdd(kind)} className="h-9 px-3 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-semibold inline-flex items-center gap-1"><Plus className="w-3.5 h-3.5" />Add</button>
        </header>
        {rows.length === 0 ? <p className="px-4 py-4 text-sm text-slate-400">Nothing here matches.</p> : (
          <ul className="divide-y divide-slate-700/50">
            {rows.map(t => (
              <li key={t.id} className="pl-4 pr-2 min-h-[44px] flex items-center gap-2">
                <span className={cn("flex-1 min-w-0 text-sm font-medium truncate", t.hidden ? "text-slate-500 line-through" : "text-slate-100")}>{t.name}</span>
                {songs(kind, t.id)}
                {actions(kind, t, t.hidden)}
              </li>
            ))}
          </ul>
        )}
      </section>
    );
  };

  return (
    <div className="space-y-4">
      <div className="bg-slate-800 border border-slate-700 rounded-xl p-4 space-y-3">
        <div>
          <h2 className="text-base font-bold text-white">The tag list</h2>
          <p className="text-sm text-slate-400 mt-1">Everything studios can file a song under, in the order they see it. Take out what is not needed (×): it leaves every picker and the AI audit, songs that have it keep it, and it can be put back. A tag that is taken out can then be deleted forever with the bin.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="h-8 px-3 rounded-lg bg-slate-900 text-slate-200 text-xs font-semibold inline-flex items-center">{plural(live.types, "event type")}</span>
          <span className="h-8 px-3 rounded-lg bg-slate-900 text-slate-200 text-xs font-semibold inline-flex items-center">{plural(live.shots, "shot")}</span>
          <span className="h-8 px-3 rounded-lg bg-slate-900 text-slate-400 text-xs font-semibold inline-flex items-center">{out} taken out</span>
          <label className="h-9 px-3 rounded-lg bg-slate-900 text-slate-200 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={showOut} onChange={e => setShowOut(e.target.checked)} className="w-4 h-4 accent-indigo-500" />Show what was taken out
          </label>
          <div className="relative w-full sm:w-64 sm:ml-auto">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden />
            <input value={q} onChange={e => setQ(e.target.value)} aria-label="Find a tag" placeholder="Find a tag" className="w-full h-9 pl-9 pr-3 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white placeholder:text-slate-500 outline-none focus:border-indigo-500" />
          </div>
        </div>
      </div>

      <section className="bg-slate-800 border border-slate-700 rounded-xl overflow-hidden">
        <header className="px-4 py-3 flex items-center justify-between gap-2 border-b border-slate-700/70">
          <h3 className="text-sm font-semibold text-white">Event types and their shots</h3>
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => setOpen(allOpen ? new Set() : new Set(shownTop.map(t => t.id)))} className="h-9 px-3 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-semibold">{allOpen ? "Close all" : "Open all"}</button>
            <button type="button" onClick={() => onAdd("event")} className="h-9 px-3 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-semibold inline-flex items-center gap-1"><Plus className="w-3.5 h-3.5" />Event type</button>
          </div>
        </header>
        {shownTop.length === 0 && <p className="px-4 py-4 text-sm text-slate-400">Nothing here matches.</p>}
        {shownTop.map((e, i) => {
          const head = e.section && e.section !== shownTop[i - 1]?.section ? (e.section === "wedding" ? "Wedding" : "Other events") : "";
          const shots = shotsOf(e.id), liveShots = shots.filter(s => !s.hidden).length;
          const isOpen = open.has(e.id) || (!!key && shots.some(hit));
          return (
            <div key={e.id}>
              {head && <p className="px-4 pt-4 pb-1.5 text-xs font-bold text-indigo-300 bg-slate-800">{head}</p>}
              <div className={cn("pl-2 pr-2 min-h-[48px] flex items-center gap-2 border-t border-slate-700/50", isOpen && "bg-slate-700/30")}>
                <button type="button" aria-expanded={isOpen} onClick={() => toggle(e.id)} className="flex-1 min-w-0 min-h-[48px] flex items-center gap-2 text-left rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400">
                  <ChevronRight className={cn("w-4 h-4 text-slate-400 flex-shrink-0 transition-transform duration-200", isOpen && "rotate-90")} aria-hidden />
                  <span className={cn("text-sm font-bold min-w-0 break-words", e.hidden ? "text-slate-500 line-through" : "text-white")}>{e.name}</span>
                  <span className="text-xs text-slate-400 flex-shrink-0">{shots.length ? plural(liveShots, "shot") : "no shots"}</span>
                  {e.countries.length > 0 && e.countries.length <= 4 && <span className="hidden sm:inline text-xs text-emerald-300 flex-shrink-0">{e.countries.join(" ")}</span>}
                </button>
                {songs("event", e.id)}
                {actions("event", e, e.hidden)}
              </div>
              {isOpen && (
                <div className="pl-4 sm:pl-8 pr-2 pb-3 bg-slate-900/40 border-t border-slate-700/40">
                  {e.hidden && <p className="pt-3 text-xs text-amber-200">This event type is taken out, so studios see none of its shots. Put it back to use them.</p>}
                  {blocks.map(b => {
                    const list = shots.filter(s => blockOf(s) === b.id && (showOut || !s.hidden) && (hit(s) || hit(e)));
                    if (!list.length) return null;
                    return (
                      <div key={b.id}>
                        <p className="pt-3 pb-1 text-xs font-bold text-slate-400">{b.name}</p>
                        <ul>
                          {list.map(s => (
                            <li key={s.id} className="min-h-[40px] pl-2 flex items-center gap-2 rounded-lg hover:bg-slate-800/70">
                              <span className={cn("flex-1 min-w-0 text-sm py-1.5 break-words", s.hidden ? "text-slate-500 line-through" : "text-slate-100")}>{s.name}{s.added && <span className="ml-2 text-xs text-indigo-300 no-underline">added</span>}</span>
                              {songs("event", s.id)}
                              {actions("event", s, s.hidden)}
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                  {draft?.parent === e.id ? (
                    <form className="mt-3 flex flex-wrap items-center gap-2" onSubmit={async ev => { ev.preventDefault(); const n = draft.name.trim(); if (n.length < 2 || busy) return; if (await onAddShot(e, n, draft.group)) setDraft(null); }}>
                      <input autoFocus value={draft.name} onChange={ev => setDraft({ ...draft, name: ev.target.value })} maxLength={60} aria-label={`New shot of ${e.name}`} placeholder="Shot name" className="h-10 flex-1 min-w-[160px] px-3 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white placeholder:text-slate-500 outline-none focus:border-indigo-500" />
                      <select value={draft.group} onChange={ev => setDraft({ ...draft, group: ev.target.value })} aria-label="Block" className="h-10 px-3 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white outline-none focus:border-indigo-500">
                        {blocks.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                      </select>
                      <button type="submit" disabled={busy || draft.name.trim().length < 2} className="h-10 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-50">Add shot</button>
                      <button type="button" onClick={() => setDraft(null)} className="h-10 px-3 rounded-lg bg-slate-700 text-slate-200 text-sm font-semibold">Cancel</button>
                    </form>
                  ) : (
                    <button type="button" onClick={() => setDraft({ parent: e.id, name: "", group: "moments" })} className="mt-3 h-9 px-3 rounded-lg border border-dashed border-slate-600 text-slate-300 hover:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1.5"><Plus className="w-3.5 h-3.5" />Add a shot to {e.name}</button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </section>

      {/* Kinds of video are shots of every event type now ("Whole video"), so they have no list of their own here. */}
      <div className="grid lg:grid-cols-2 gap-4 items-start">
        {flat("mood", "Moods", tags.moods)}
        {flat("language", "Languages", tags.languages)}
      </div>
    </div>
  );
}
