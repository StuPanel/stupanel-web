"use client";
/**
 * Super Admin → Music → listening: the playing song's tags, laid out like the Music Library filters.
 * One row per kind (Event, Video, Mood, Language). A tag the song has is filled; tap any tag to put it on or take
 * it off. The parts of a wedding (Holud parts, Sanatani rituals…) open under their wedding once it is on.
 * Each tap saves at once.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Loader2, Plus, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { bringUp } from "./keep-place";

type Tag = { id: string; name: string; parent?: string | null; hidden?: boolean; also?: string[] };
export type SongTagValues = { events: string[]; videos: string[]; moods: string[]; language: string | null };
type Lists = { EVENTS: Tag[]; VIDEOS: Tag[]; MOODS: Tag[]; LANGS: Tag[] };

const chip = (on: boolean) => cn(
  "h-10 lg:h-9 px-3.5 rounded-full text-[13px] font-semibold whitespace-nowrap inline-flex items-center gap-1.5 border transition-colors disabled:opacity-60",
  on ? "bg-indigo-600 border-indigo-500 text-white" : "bg-slate-900 border-slate-600 text-slate-200 hover:border-indigo-400 hover:text-white");
const subChip = (on: boolean) => cn(
  "h-9 lg:h-8 px-3 rounded-full text-[12.5px] font-semibold whitespace-nowrap inline-flex items-center gap-1.5 border transition-colors disabled:opacity-60",
  on ? "bg-white border-white text-slate-900" : "bg-transparent border-slate-600 text-slate-300 hover:border-indigo-400 hover:text-white");
const byName = (a: Tag, b: Tag) => a.name.localeCompare(b.name);

const plain = (x: string) => x.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}]+/gu, "");
/** Letters to change to turn a into b (typing mistakes). */
function distance(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 3) return 99;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
/** Tags that already mean what is typed: same name or another name, part of it, or a near spelling. */
export function lookAlike(typed: string, list: Tag[]) {
  const k = plain(typed);
  if (k.length < 2) return { same: null as Tag | null, close: [] as Tag[] };
  let same: Tag | null = null;
  const scored: { t: Tag; d: number }[] = [];
  for (const t of list) {
    const names = [t.name, ...(t.also ?? [])].map(plain).filter(Boolean);
    if (names.includes(k)) { same = t; continue; }
    let d = 99;
    for (const n of names) {
      if (n.length >= 3 && k.length >= 3 && (n.includes(k) || k.includes(n))) d = Math.min(d, 1);
      d = Math.min(d, distance(k, n));
    }
    if (d <= Math.max(1, Math.floor(k.length / 4))) scored.push({ t, d });
  }
  return { same, close: scored.sort((a, b) => a.d - b.d).slice(0, 4).map(x => x.t) };
}

/** "+ New event" / "+ New part": type a name; tags that already mean it come first (spelling slips too). */
function AddTag({ label, all, under, disabled, onUse, onCreate }: {
  label: string; all: Tag[]; under?: Tag; disabled: boolean;
  onUse: (t: Tag) => void; onCreate: (name: string, parent: string | null) => Promise<string | null>;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const { same, close } = useMemo(() => lookAlike(name, all), [name, all]);
  const done = () => { setOpen(false); setName(""); };
  if (!open) return (
    <button type="button" disabled={disabled} onClick={() => setOpen(true)}
      className="h-9 lg:h-8 px-3 rounded-full text-[12.5px] font-semibold inline-flex items-center gap-1 border border-dashed border-slate-500 text-slate-300 hover:border-indigo-400 hover:text-white">
      <Plus className="w-3.5 h-3.5" />{label}
    </button>
  );
  const clean = name.trim().replace(/\s+/g, " ");
  return (
    <div className="w-full rounded-xl bg-slate-900 border border-indigo-400/40 p-2.5 space-y-2">
      <div className="flex items-center gap-2">
        <input autoFocus value={name} onChange={e => setName(e.target.value)} maxLength={60}
          onKeyDown={e => { if (e.key === "Escape") done(); }}
          placeholder={under ? `New part of ${under.name}` : "New event, e.g. Bou bhat"} aria-label={label}
          className="flex-1 min-w-0 h-10 lg:h-9 rounded-lg bg-slate-950 border border-slate-600 px-3 text-sm text-white placeholder:text-slate-500" />
        <button type="button" onClick={done} aria-label="Cancel" className="w-9 h-9 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 inline-flex items-center justify-center flex-shrink-0"><X className="w-4 h-4" /></button>
      </div>
      {same && (
        <div className="text-xs text-amber-200">Already a tag{same.parent ? ` (a part of ${all.find(t => t.id === same.parent)?.name ?? "another event"})` : ""}:
          <button type="button" onClick={() => { onUse(same); done(); }} className="ml-2 h-8 px-3 rounded-full bg-white text-slate-900 text-[12.5px] font-semibold inline-flex items-center gap-1"><Check className="w-3.5 h-3.5" />Use {same.name}</button>
        </div>
      )}
      {!same && close.length > 0 && (
        <div className="text-xs text-slate-300 flex flex-wrap items-center gap-1.5">Did you mean
          {close.map(t => (
            <button key={t.id} type="button" onClick={() => { onUse(t); done(); }} className="h-8 px-3 rounded-full bg-slate-700 hover:bg-slate-600 text-white text-[12.5px] font-semibold">
              {t.name}{t.parent && <span className="text-slate-400"> · {all.find(x => x.id === t.parent)?.name}</span>}
            </button>
          ))}
        </div>
      )}
      {!same && clean.length >= 2 && (
        <button type="button" disabled={saving} onClick={async () => { setSaving(true); try { const id = await onCreate(clean, under?.id ?? null); if (id) done(); } finally { setSaving(false); } }}
          className="h-9 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[13px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-60">
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}{close.length ? `No, add “${clean}” as new` : `Add “${clean}”`}{under ? ` under ${under.name}` : ""}
        </button>
      )}
      <p className="text-[11px] text-slate-500">It goes on this song and into every studio&apos;s list. Add other names later in Tags.</p>
    </div>
  );
}

function Row({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid grid-cols-1 lg:grid-cols-[72px_1fr] gap-1.5 lg:gap-3 items-start">
      <p className="text-xs font-semibold text-slate-400 lg:pt-2.5">{title}</p>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </section>
  );
}

export function SongTags({ value, lists, onChange, busy, onCreate }: {
  value: SongTagValues; lists: Lists; busy: boolean;
  /** Add a new event tag (a part when parent is set) for everyone; gives back its id, or null when it failed. */
  onCreate?: (name: string, parent: string | null) => Promise<string | null>;
  /** Save a change (only the part that changed). */
  onChange: (patch: Partial<SongTagValues>) => void;
}) {
  const [q, setQ] = useState("");
  const k = q.trim().toLowerCase();
  const events = useMemo(() => lists.EVENTS.filter(t => !t.hidden), [lists.EVENTS]);
  const top = events.filter(t => !t.parent).sort(byName);
  const kids = (id: string) => events.filter(t => t.parent === id).sort(byName);
  const parentName = (id?: string | null) => events.find(t => t.id === id)?.name ?? "";
  const has = (key: "events" | "videos" | "moods", id: string) => value[key].includes(id);
  // An event just put on opens its parts under all the events, often below the edge of a phone: bring them up.
  const root = useRef<HTMLDivElement>(null);
  const opened = useRef<string | null>(null);
  useEffect(() => {
    const id = opened.current;
    if (!id || !value.events.includes(id)) return;
    opened.current = null;
    bringUp(root.current?.querySelector<HTMLElement>(`[data-parts="${CSS.escape(id)}"]`) ?? null);
  }, [value.events]);
  const toggle = (key: "events" | "videos" | "moods", id: string) => {
    const on = value[key];
    opened.current = key === "events" && !k && !on.includes(id) && kids(id).length > 0 ? id : null;
    if (on.includes(id)) {
      // Taking a wedding off takes its parts off too.
      const drop = new Set([id, ...(key === "events" ? kids(id).map(c => c.id) : [])]);
      onChange({ [key]: on.filter(x => !drop.has(x)) });
    } else {
      const parent = key === "events" ? events.find(t => t.id === id)?.parent : null;
      onChange({ [key]: [...new Set([...on, ...(parent ? [parent] : []), id])] });
    }
  };

  // Using a tag that already exists (or one just added) puts it on this song with its event.
  const putOn = (id: string, parent?: string | null) => {
    if (value.events.includes(id)) return;
    onChange({ events: [...new Set([...value.events, ...(parent ? [parent] : []), id])] });
  };
  const create = async (name: string, parent: string | null) => {
    if (!onCreate) return null;
    const id = await onCreate(name, parent);
    if (id) putOn(id, parent);
    return id;
  };

  // Searching: every matching tag in one row, with its wedding's name.
  const found = k ? [
    ...events.filter(t => `${t.name} ${parentName(t.parent)}`.toLowerCase().includes(k)).map(t => ({ key: "events" as const, t })),
    ...lists.MOODS.filter(t => !t.hidden && t.name.toLowerCase().includes(k)).map(t => ({ key: "moods" as const, t })),
  ] : [];

  return (
    <div ref={root} className="space-y-3.5">
      <div className="flex items-center gap-2">
        <p className="text-sm font-semibold text-white flex-1">Tags of this song <span className="text-xs font-normal text-slate-400">— tap to put on or take off</span></p>
        {busy && <Loader2 className="w-4 h-4 animate-spin text-indigo-300" aria-label="Saving" />}
        <div className="relative w-40 lg:w-48">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Find a tag" aria-label="Find a tag"
            className="w-full h-9 rounded-full bg-slate-900 border border-slate-600 pl-8 pr-3 text-sm lg:text-xs text-white placeholder:text-slate-500" />
        </div>
      </div>

      {k ? (
        <Row title="Found">
          {found.length === 0 && <span className="text-xs text-slate-400 pt-2">No tag with that name.</span>}
          {found.map(({ key, t }) => {
            const on = has(key, t.id);
            return (
              <button key={`${key}:${t.id}`} type="button" disabled={busy} onClick={() => toggle(key, t.id)} aria-pressed={on} className={chip(on)}>
                {on && <Check className="w-3.5 h-3.5" />}{t.name}{t.parent && <span className={on ? "text-indigo-200" : "text-slate-500"}>· {parentName(t.parent)}</span>}
              </button>
            );
          })}
        </Row>
      ) : (
        <>
          <Row title="Event">
            {top.map(t => {
              const on = has("events", t.id);
              const n = kids(t.id).filter(c => has("events", c.id)).length;
              return (
                <button key={t.id} type="button" disabled={busy} onClick={() => toggle("events", t.id)} aria-pressed={on} className={chip(on)}>
                  {on && <Check className="w-3.5 h-3.5" />}{t.name}{n > 0 && <span className="text-[11px] bg-white/20 rounded-full px-1.5">{n}</span>}
                </button>
              );
            })}
            {onCreate && <AddTag label="New event" all={events} disabled={busy} onUse={t => putOn(t.id, t.parent)} onCreate={create} />}
          </Row>
          {/* The parts of each wedding the song is in, the way the Music Library shows them. */}
          {top.filter(t => has("events", t.id) && (kids(t.id).length > 0 || onCreate)).map(t => (
            <div key={t.id} data-parts={t.id} className="lg:ml-[84px] rounded-2xl bg-indigo-500/10 border border-indigo-400/25 p-2.5">
              <p className="text-xs font-semibold text-indigo-200 mb-1.5">{t.name} — parts{kids(t.id).length === 0 && <span className="font-normal text-slate-400"> (none yet)</span>}</p>
              <div className="flex flex-wrap gap-1.5">
                {kids(t.id).map(c => {
                  const on = has("events", c.id);
                  return (
                    <button key={c.id} type="button" disabled={busy} onClick={() => toggle("events", c.id)} aria-pressed={on} className={subChip(on)}>
                      {on && <Check className="w-3.5 h-3.5" />}{c.name}
                    </button>
                  );
                })}
                {onCreate && <AddTag label="New part" all={events} under={t} disabled={busy} onUse={x => putOn(x.id, x.parent)} onCreate={create} />}
              </div>
            </div>
          ))}
          <Row title="Mood">
            {lists.MOODS.filter(t => !t.hidden).sort(byName).map(t => {
              const on = has("moods", t.id);
              return <button key={t.id} type="button" disabled={busy} onClick={() => toggle("moods", t.id)} aria-pressed={on} className={chip(on)}>{on && <Check className="w-3.5 h-3.5" />}{t.name}</button>;
            })}
          </Row>
          <Row title="Language">
            {lists.LANGS.filter(t => !t.hidden).sort(byName).map(t => {
              const on = value.language === t.id;
              return <button key={t.id} type="button" disabled={busy} onClick={() => onChange({ language: on ? null : t.id })} aria-pressed={on} className={chip(on)}>{on && <Check className="w-3.5 h-3.5" />}{t.name}</button>;
            })}
          </Row>
        </>
      )}
    </div>
  );
}
