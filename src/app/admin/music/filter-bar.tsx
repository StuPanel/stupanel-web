"use client";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

type Tag = { id: string; name: string; parent?: string | null };
export const TEMPO = [["slow", "Slow"], ["mid", "Medium"], ["fast", "Fast"]] as const;
export const VOICE = [["female", "Female"], ["male", "Male"], ["duet", "Duet"], ["group", "Group"]] as const;
/** What a list can be filtered by. `differs` (AI audit only): the AI heard another language than our pick has. */
export type Filters = { language: string; vocals: string; tempo: string; mood: string; event: string };
export const NO_FILTERS: Filters = { language: "", vocals: "", tempo: "", mood: "", event: "" };
export type Facets = Record<keyof Filters, Record<string, number>>;

/**
 * Filters for the AI audit (Faisal 22-DEC-2026) and the picks (23-DEC-2026): language, voice, tempo, mood, event and its shots. Each choice shows
 * how many songs it would leave; an event type holds the songs of all its shots.
 */
export function FilterBar({ lists, facets, value, onChange }: { lists: { EVENTS: Tag[]; MOODS: Tag[]; LANGS: Tag[] }; facets: Facets; value: Filters; onChange: (f: Filters) => void }) {
  const set = (k: keyof Filters, v: string) => onChange({ ...value, [k]: v });
  const n = (k: keyof Filters, id: string) => facets[k]?.[id] ?? 0;
  const tags = (k: keyof Filters, l: Tag[]) => l.filter(t => n(k, t.id) > 0 || value[k] === t.id).map(t => [t.id, t.name] as const);
  const picked = lists.EVENTS.find(t => t.id === value.event);
  const parent = picked?.parent ?? value.event;
  const shots = parent ? tags("event", lists.EVENTS.filter(t => t.parent === parent)) : [];
  const box = (label: string, k: keyof Filters, v: string, opts: (readonly [string, string])[], all: string, back = "") => (
    <select key={label} value={v} onChange={e => set(k, e.target.value || back)} aria-label={label}
      className={cn("h-9 min-w-0 w-full sm:w-auto sm:max-w-[13rem] px-2.5 rounded-lg border text-sm outline-none focus:border-indigo-500 truncate", v && v !== back ? "bg-indigo-500/20 border-indigo-400/60 text-white font-semibold" : "bg-slate-800 border-slate-700 text-slate-300")}>
      <option value="">{all}</option>
      {opts.map(([id, name]) => <option key={id} value={id} className="bg-slate-800 text-white">{name} ({n(k, id)})</option>)}
    </select>
  );
  const differs = n("language", "differs") > 0 || value.language === "differs";
  return (
    <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
      {box("Language", "language", value.language, [...tags("language", lists.LANGS), ...(differs ? [["differs", "Not the same as ours"] as const] : [])], "Any language")}
      {box("Voice", "vocals", value.vocals, VOICE.filter(([id]) => n("vocals", id) > 0 || value.vocals === id), "Any voice")}
      {box("Tempo", "tempo", value.tempo, TEMPO.filter(([id]) => n("tempo", id) > 0 || value.tempo === id), "Any tempo")}
      {box("Mood", "mood", value.mood, tags("mood", lists.MOODS), "Any mood")}
      {box("Event", "event", parent, tags("event", lists.EVENTS.filter(t => !t.parent)), "Any event")}
      {parent && shots.length > 0 && box("Folder of this event", "event", picked?.parent ? value.event : "", shots, "Any folder of it", parent)}
      {Object.values(value).some(Boolean) && (
        <button type="button" onClick={() => onChange(NO_FILTERS)} className="h-9 px-2.5 rounded-lg text-sm font-semibold text-slate-300 hover:text-white hover:bg-slate-700 inline-flex items-center justify-center gap-1.5"><X className="w-3.5 h-3.5" />Clear</button>
      )}
    </div>
  );
}
