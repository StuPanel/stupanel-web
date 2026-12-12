"use client";

/**
 * StuPanel team: the music every studio can get.
 *  • Picks — songs StuPanel adds (by YouTube link) with tags and, if wanted, the countries they are for.
 *  • Community — every song studios share, one row per song: make it a pick, take it out, or say
 *    "this is the same song as that one" (two uploads of one song are then counted together).
 */
import { useBackClose } from "@/lib/back-stack";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Ban, Bot, Building2, Check, CheckCircle2, CopyX, ExternalLink, Flame, GitMerge, Headphones, Loader2, Music2, Pencil, Play, Plus, Search, Sparkles, Tags, Trash2, Volume2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { TEMPOS, VOCALS } from "@/lib/music";
import { API_URL as API } from "@/lib/api";
import { askConfirm, notify } from "@/components/feedback";
import { SongOrder } from "./song-order";
import { ReviewPlayer, loadChecked, saveChecked, type ReviewSong } from "./review-player";
import { SongTags, type SongTagValues } from "./song-tags";
import { AiAudit } from "./ai-audit";
import { TagOrganizer } from "./tag-organizer";
import { Duplicates } from "./duplicates";

const authH = () => ({ "Content-Type": "application/json", Authorization: `Bearer ${sessionStorage.getItem("admin_token") ?? ""}` });
type Tag = { id: string; name: string };
type Row = {
  youtubeId: string; title: string; channel?: string | null; thumb: string; url: string;
  events: string[]; videos: string[]; moods: string[]; language: string | null; altNames?: string | null;
  tempo?: string | null; vocals?: string | null; year?: number | null; trendingAt?: string | null;
  isPick: boolean; blocked: boolean; mergeInto?: string | null; countries?: string[];
  studios?: number; chosen?: number; shown?: boolean;
};
type Data = { catalog: Row[]; community: Row[]; studiosSharing: number };

type FullTag = Tag & { also: string[]; countries: string[]; hidden: boolean; added: boolean; parent?: string | null; group?: string | null; section?: "wedding" | "other"; /** What it is for — told to the AI audit */ note?: string };
type TagKind = "event" | "video" | "mood" | "language";
type Suggested = { kind: TagKind; id: string; name: string; studios: number; at: string };
type TagData = { events: FullTag[]; videos: FullTag[]; moods: FullTag[]; languages: FullTag[]; suggested: Suggested[]; groups?: { id: string; name: string }[] };
const KINDS: { kind: TagKind; key: "events" | "videos" | "moods" | "languages"; title: string }[] = [
  { kind: "event", key: "events", title: "Events" }, { kind: "video", key: "videos", title: "Kinds of video" },
  { kind: "mood", key: "moods", title: "Moods" }, { kind: "language", key: "languages", title: "Languages" },
];
const nameOf = (l: Tag[], id: string) => l.find(t => t.id === id)?.name ?? id;

export default function AdminMusicPage() {
  const router = useRouter();
  const [data, setData] = useState<Data | null>(null);
  const [tab, setTab] = useState<"picks" | "community" | "removed" | "dupes" | "tags" | "ai">("picks");
  const [aiCount, setAiCount] = useState(0);
  const [dupeCount, setDupeCount] = useState(0);
  // Back from another tab comes back to the first one, instead of leaving the page.
  useBackClose(tab !== "picks", () => setTab("picks"));
  // A link like /admin/music?tab=tags (Settings → Music tags) opens that tab.
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tab");
    if (t !== "picks" && t !== "community" && t !== "removed" && t !== "dupes" && t !== "tags" && t !== "ai") return;
    const id = setTimeout(() => setTab(t), 0);
    return () => clearTimeout(id);
  }, []);
  const [tags, setTags] = useState<TagData | null>(null);
  const [tagForm, setTagForm] = useState<{ kind: TagKind; tag?: FullTag; suggestion?: Suggested } | null>(null);
  // Pickers offer the tags studios can choose; names of hidden ones still show on songs that have them.
  const EVENTS = useMemo(() => tags?.events ?? [], [tags]);
  const VIDEOS = useMemo(() => tags?.videos ?? [], [tags]);
  const MOODS = useMemo(() => tags?.moods ?? [], [tags]);
  const LANGS = useMemo(() => tags?.languages ?? [], [tags]);
  const [q, setQ] = useState("");
  const [form, setForm] = useState<Partial<Row> & { url?: string } | null>(null);
  // Listening: the song playing, songs already kept (this browser), filters for going through a list.
  const [playing, setPlaying] = useState<string | null>(null);
  const [checked, setChecked] = useState<Set<string>>(() => new Set());
  useEffect(() => { const id = setTimeout(() => setChecked(loadChecked()), 0); return () => clearTimeout(id); }, []);
  const [eventFilter, setEventFilter] = useState("");
  const [onlyNew, setOnlyNew] = useState(false);
  const [undo, setUndo] = useState<{ text: string; run: () => Promise<void> } | null>(null);

  const load = useCallback(async () => {
    const r = await fetch(`${API}/admin/music`, { headers: authH() });
    if (r.status === 401 || r.status === 403) { router.replace("/admin/login"); return; }
    if (r.ok) setData(await r.json());
    const t = await fetch(`${API}/admin/music/tags`, { headers: authH() });
    if (t.ok) setTags(await t.json());
    // How many pairs of picks look like the same song (the Possible duplicates tab).
    const du = await fetch(`${API}/admin/music/duplicates`, { headers: authH() });
    if (du.ok) setDupeCount(((await du.json()).pairs ?? []).length);
  }, [router]);

  async function tagCall(path: string, body: Record<string, unknown>, text: string) {
    const r = await fetch(`${API}/admin/music/${path}`, { method: "POST", headers: authH(), body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { notify((Array.isArray(d.message) ? d.message[0] : d.message) || "Couldn't save", { error: true }); return false; }
    notify(text); await load(); return true;
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  async function save(body: Record<string, unknown>, text: string) {
    const r = await fetch(`${API}/admin/music`, { method: "POST", headers: authH(), body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { notify((Array.isArray(d.message) ? d.message[0] : d.message) || "Couldn't save", { error: true }); return false; }
    notify(text); await load(); return true;
  }
  async function remove(row: Row) {
    if (!(await askConfirm({ title: "Remove from StuPanel's list?", message: `${row.title}\nIt stops being a pick, and any "removed" or "same song as" mark on it is cleared.`, confirmLabel: "Remove", danger: true }))) return;
    const r = await fetch(`${API}/admin/music/${row.youtubeId}`, { method: "DELETE", headers: authH() });
    if (!r.ok) { notify("Couldn't remove", { error: true }); return; }
    notify("Removed"); load();
  }

  const picks = useMemo(() => (data?.catalog ?? []).filter(c => c.isPick && !c.blocked && !c.mergeInto), [data]);
  const removed = useMemo(() => (data?.catalog ?? []).filter(c => c.blocked || c.mergeInto), [data]);
  /** How many picks have each tag (for the Tags tab). */
  const tagCounts = useMemo(() => {
    const c = { event: {} as Record<string, number>, video: {} as Record<string, number>, mood: {} as Record<string, number>, language: {} as Record<string, number> };
    for (const r of picks) {
      for (const e of r.events) c.event[e] = (c.event[e] ?? 0) + 1;
      for (const v of r.videos) c.video[v] = (c.video[v] ?? 0) + 1;
      for (const m of r.moods) c.mood[m] = (c.mood[m] ?? 0) + 1;
      if (r.language) c.language[r.language] = (c.language[r.language] ?? 0) + 1;
    }
    return c;
  }, [picks]);
  const [tagBusy2, setTagBusy2] = useState(false);
  const listening = tab === "picks" || tab === "community";
  const base = useMemo(() => (tab === "picks" ? picks : tab === "community" ? data?.community ?? [] : removed), [tab, picks, data, removed]);
  const eventsInList = useMemo(() => [...new Set(base.flatMap(r => r.events))], [base]);
  const list = base
    .filter(r => { const k = q.trim().toLowerCase(); return !k || r.title.toLowerCase().includes(k) || (r.channel ?? "").toLowerCase().includes(k) || r.youtubeId === k; })
    .filter(r => !listening || !eventFilter || r.events.includes(eventFilter))
    .filter(r => !listening || !onlyNew || !checked.has(r.youtubeId) || r.youtubeId === playing);
  const keptHere = base.filter(r => checked.has(r.youtubeId)).length;
  const songs: ReviewSong[] = list.map(r => ({ youtubeId: r.youtubeId, title: r.title, channel: r.channel, url: r.url,
    tags: [...r.events.map(e => nameOf(EVENTS, e)), ...r.videos.map(v => nameOf(VIDEOS, v))] }));
  const nextAfter = (id: string) => { const i = list.findIndex(r => r.youtubeId === id); return list[i + 1]?.youtubeId ?? null; };

  /** Change the playing pick's tags at once (only what changed), without reloading the list. */
  const [tagBusy, setTagBusy] = useState(false);
  async function setSongTags(row: Row, patch: Partial<SongTagValues>) {
    const before = data;
    setData(d => (d ? { ...d, catalog: d.catalog.map(c => (c.youtubeId === row.youtubeId ? { ...c, ...patch } : c)) } : d));
    setTagBusy(true);
    try {
      const r = await fetch(`${API}/admin/music`, { method: "POST", headers: authH(), body: JSON.stringify({ url: row.url, ...patch }) });
      if (!r.ok) { setData(before); const d = await r.json().catch(() => ({})); notify((Array.isArray(d.message) ? d.message[0] : d.message) || "Couldn't save the tag", { error: true }); }
    } catch { setData(before); notify("Couldn't save the tag", { error: true }); }
    finally { setTagBusy(false); }
  }
  const playingRow = tab === "picks" && playing ? picks.find(r => r.youtubeId === playing) : undefined;
  /** A new event (or a part under one) added while listening: for every studio, then on this song. */
  async function addEventTag(name: string, parent: string | null): Promise<string | null> {
    const r = await fetch(`${API}/admin/music/tags`, { method: "POST", headers: authH(), body: JSON.stringify({ kind: "event", name, also: [], countries: [], hidden: false, parent }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d?.id) { notify((Array.isArray(d.message) ? d.message[0] : d.message) || "Couldn't add the tag", { error: true }); return null; }
    const t = await fetch(`${API}/admin/music/tags`, { headers: authH() });
    if (t.ok) setTags(await t.json());
    notify(parent ? `“${name}” added as a part — for every studio` : `“${name}” added — for every studio`);
    return d.id as string;
  }

  function keep(id: string) {
    const s = new Set(checked); s.add(id); setChecked(s); saveChecked(s);
    setPlaying(nextAfter(id)); setUndo(null);
  }
  /** Remove (picks) or take out (studios' songs) while listening: no question, Undo instead. */
  async function quickRemove(id: string) {
    const row = list.find(r => r.youtubeId === id); if (!row) return;
    const after = nextAfter(id);
    if (tab === "picks") {
      const r = await fetch(`${API}/admin/music/${row.youtubeId}`, { method: "DELETE", headers: authH() });
      if (!r.ok) { notify("Couldn't remove", { error: true }); return; }
      setUndo({ text: `Removed “${row.title}”`, run: async () => { await save({ url: row.url, title: row.title, isNew: true, isPick: true, blocked: false, mergeInto: null, events: row.events, videos: row.videos, moods: row.moods, language: row.language, altNames: row.altNames ?? null, countries: row.countries ?? [] }, "Put back"); } });
    } else {
      const r = await fetch(`${API}/admin/music`, { method: "POST", headers: authH(), body: JSON.stringify({ url: row.url, blocked: true, isPick: false }) });
      if (!r.ok) { notify("Couldn't take it out", { error: true }); return; }
      setUndo({ text: `Took out “${row.title}”`, run: async () => { await fetch(`${API}/admin/music/${row.youtubeId}`, { method: "DELETE", headers: authH() }); notify("Put back"); await load(); } });
    }
    setPlaying(after);
    await load();
  }

  return (
    <div className="p-6 md:p-8 space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-white">Music</h1>
          <p className="text-sm text-slate-400 mt-0.5">StuPanel picks for every studio, and the songs studios share{data ? ` · ${data.studiosSharing} studio${data.studiosSharing === 1 ? "" : "s"} sharing` : ""}</p>
        </div>
        <button type="button" onClick={() => setForm({ url: "", isPick: true, events: [], videos: [], moods: [], language: null, countries: [] })}
          className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center gap-1.5"><Plus className="w-4 h-4" />Add a pick</button>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {([["picks", `Picks (${picks.length})`, Sparkles], ["community", `Shared by studios (${data?.community.length ?? 0})`, Building2], ["removed", `Removed & merged (${removed.length})`, Ban], ["dupes", `Possible duplicates${dupeCount ? ` (${dupeCount})` : ""}`, CopyX], ["tags", `Tags${tags?.suggested.length ? ` (${tags.suggested.length} new)` : ""}`, Tags], ["ai", `AI audit${aiCount ? ` (${aiCount})` : ""}`, Bot]] as const).map(([id, label, Icon]) => (
          <button key={id} type="button" onClick={() => { setTab(id); setPlaying(null); setEventFilter(""); setUndo(null); }} className={cn("h-9 px-3.5 rounded-lg text-sm font-semibold inline-flex items-center gap-1.5", tab === id ? "bg-indigo-600 text-white" : "bg-slate-800 text-slate-300 hover:bg-slate-700")}><Icon className="w-4 h-4" />{label}</button>
        ))}
        <div className={cn("relative w-full sm:w-auto sm:ml-auto", (tab === "tags" || tab === "ai" || tab === "dupes") && "hidden")}>
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search name or channel" className="h-9 w-full sm:w-64 pl-9 pr-3 rounded-lg bg-slate-800 border border-slate-700 text-sm text-white placeholder:text-slate-500 outline-none focus:border-indigo-500" />
        </div>
      </div>

      {listening && data && base.length > 0 && (
        <div className="flex items-center gap-2 flex-wrap bg-slate-800/60 border border-slate-700 rounded-xl p-2.5">
          <button type="button" onClick={() => { const first = list.find(r => !checked.has(r.youtubeId)) ?? list[0]; if (first) { setPlaying(first.youtubeId); setUndo(null); } }}
            disabled={list.length === 0}
            className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-40">
            <Headphones className="w-4 h-4" />Listen one by one
          </button>
          <select value={eventFilter} onChange={e => setEventFilter(e.target.value)} aria-label="Event"
            className="h-9 px-2.5 rounded-lg bg-slate-800 border border-slate-700 text-sm text-white outline-none focus:border-indigo-500 max-w-[14rem]">
            <option value="">All events</option>
            {eventsInList.map(e => <option key={e} value={e}>{nameOf(EVENTS, e)} ({base.filter(r => r.events.includes(e)).length})</option>)}
          </select>
          <label className="h-9 px-3 rounded-lg bg-slate-800 border border-slate-700 text-sm text-slate-200 inline-flex items-center gap-2 cursor-pointer select-none">
            <input type="checkbox" checked={onlyNew} onChange={e => setOnlyNew(e.target.checked)} className="accent-indigo-500 w-4 h-4" />Not kept yet
          </label>
          <span className="text-xs text-slate-400 ml-auto tabular-nums">Kept {keptHere} of {base.length}{checked.size > 0 && <button type="button" onClick={async () => { if (await askConfirm({ title: "Start the checking again?", message: "Forgets which songs you kept in this browser. No song is removed.", confirmLabel: "Start again" })) { const s2 = new Set<string>(); setChecked(s2); saveChecked(s2); } }} className="ml-2 text-indigo-300 hover:text-white">Start again</button>}</span>
        </div>
      )}

      {tab === "dupes" ? (
        <Duplicates onCount={setDupeCount} onChanged={load} />
      ) : tab === "ai" ? (
        <AiAudit lists={{ EVENTS, VIDEOS, MOODS, LANGS, GROUPS: tags?.groups }} onCount={setAiCount} onTagsChanged={async () => { const t = await fetch(`${API}/admin/music/tags`, { headers: authH() }); if (t.ok) setTags(await t.json()); }} />
      ) : tab === "tags" ? (
        !tags ? <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-indigo-400" /></div> : (
          <div className="space-y-4">
            <SongOrder />
            {/* Instrumental music: one switch for the whole feature (it hides or shows the "Instrumental" language tag) */}
            {(() => { const t = tags.languages.find(x => x.id === "instrumental"); if (!t) return null; const on = !t.hidden; return (
              <div className="bg-slate-800 border border-slate-700 rounded-xl p-4 flex items-start gap-4">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-white">Instrumental music</p>
                  <p className="text-xs text-slate-400 mt-1">On: studios see the Sound filter (With singing / Instrumental), the &ldquo;Is there singing in it?&rdquo; question when adding a song, and links are marked Instrumental by themselves. Off: all of that is hidden for every studio. Songs already marked keep their mark and it shows again when this is turned back on.</p>
                </div>
                <button type="button" role="switch" aria-checked={on} aria-label="Instrumental music"
                  onClick={() => void tagCall("tags", { kind: "language", id: t.id, name: t.name, also: t.also, countries: t.countries, hidden: on }, on ? "Instrumental music is off for every studio" : "Instrumental music is on")}
                  className={cn("relative w-12 h-7 rounded-full flex-shrink-0 transition-colors", on ? "bg-emerald-500" : "bg-slate-600")}>
                  <span className={cn("absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white transition-transform", on && "translate-x-5")} />
                </button>
              </div>
            ); })()}
            {tags.suggested.length > 0 && (
              <div className="bg-slate-800 border border-amber-500/40 rounded-xl overflow-hidden">
                <p className="px-4 py-3 text-sm font-semibold text-amber-200 border-b border-slate-700/70">Suggested by studios</p>
                <div className="divide-y divide-slate-700/70">
                  {tags.suggested.map(sg => (
                    <div key={sg.kind + sg.id} className="p-3 flex items-center gap-3 flex-wrap">
                      <div className="min-w-0 flex-1 basis-48">
                        <p className="text-sm font-semibold text-white">{sg.name}</p>
                        <p className="text-xs text-slate-400">{sg.kind === "event" ? "Event" : "Kind of video"} · asked by {sg.studios} studio{sg.studios === 1 ? "" : "s"}</p>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button type="button" onClick={() => tagCall("tags/resolve", { kind: sg.kind, id: sg.id, action: "approve" }, `“${sg.name}” is now a tag for every studio`)} className="h-8 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1"><Check className="w-3.5 h-3.5" />Add for everyone</button>
                        <button type="button" onClick={() => setTagForm({ kind: sg.kind, suggestion: sg })} className="h-8 px-3 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-semibold inline-flex items-center gap-1"><GitMerge className="w-3.5 h-3.5" />Another name of…</button>
                        <button type="button" onClick={() => tagCall("tags/resolve", { kind: sg.kind, id: sg.id, action: "reject" }, "Not added")} className="h-8 px-3 rounded-lg bg-slate-700 hover:bg-rose-600 text-slate-200 text-xs font-semibold inline-flex items-center gap-1"><X className="w-3.5 h-3.5" />No</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <TagOrganizer tags={tags} counts={tagCounts} busy={tagBusy2}
              onEdit={(kind, tag) => setTagForm({ kind, tag })} onAdd={kind => setTagForm({ kind })}
              onDelete={async (kind, t) => { setTagBusy2(true); try { return await tagCall("tags/delete", { kind, id: t.id }, `“${t.name}” is deleted`); } finally { setTagBusy2(false); } }}
              onHide={async (kind, t, hidden) => { setTagBusy2(true); try { return await tagCall("tags/hide", { kind, id: t.id, hidden }, hidden ? `“${t.name}” is taken out` : `“${t.name}” is back`); } finally { setTagBusy2(false); } }}
              onAddShot={async (parent, name, group) => { setTagBusy2(true); try { return await tagCall("tags", { kind: "event", name, also: [], countries: [], hidden: false, parent: parent.id, group }, `“${name}” added to ${parent.name}`); } finally { setTagBusy2(false); } }} />
          </div>
        )
      ) : !data ? <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-indigo-400" /></div>
        : list.length === 0 ? (
          <div className="text-center py-16 bg-slate-800 border border-slate-700 rounded-xl">
            <Music2 className="w-8 h-8 text-slate-600 mx-auto mb-2" />
            <p className="text-slate-400 text-sm">{tab === "picks" ? "No picks yet. Add songs for each kind of video — new studios' clients see them from the first day." : tab === "community" ? "No studio has shared a song yet." : "Nothing removed or merged."}</p>
          </div>
        ) : (
          <div className="bg-slate-800 border border-slate-700 rounded-xl divide-y divide-slate-700/70 overflow-hidden">
            {list.map(r => (
              <div key={r.youtubeId} className={cn("p-3 flex items-center gap-3 flex-wrap transition-colors", playing === r.youtubeId && "bg-indigo-600/15")}>
                <button type="button" onClick={() => { setPlaying(playing === r.youtubeId ? null : r.youtubeId); setUndo(null); }} aria-label={playing === r.youtubeId ? `Stop ${r.title}` : `Play ${r.title}`}
                  className="group relative w-24 h-[54px] rounded-lg overflow-hidden bg-slate-700 flex-shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={r.thumb} alt="" loading="lazy" className="w-full h-full object-cover" />
                  <span className={cn("absolute inset-0 flex items-center justify-center transition-colors", playing === r.youtubeId ? "bg-indigo-900/60" : "bg-black/25 group-hover:bg-black/45")}>
                    <span className="w-8 h-8 rounded-full bg-white/95 text-slate-900 flex items-center justify-center shadow">
                      {playing === r.youtubeId ? <Volume2 className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5 fill-current" />}
                    </span>
                  </span>
                </button>
                <div className="min-w-0 flex-1 basis-56">
                  <p className="text-sm font-semibold text-white truncate">{listening && checked.has(r.youtubeId) && <CheckCircle2 className="w-4 h-4 text-emerald-400 inline -mt-0.5 mr-1.5" aria-label="Kept" />}{r.title}</p>
                  <p className="text-xs text-slate-400 truncate">{r.channel}
                    {r.studios !== undefined && <span className="ml-2 text-indigo-300 inline-flex items-center gap-1"><Building2 className="w-3 h-3" />{r.studios} studio{r.studios === 1 ? "" : "s"}</span>}
                    {!!r.chosen && <span className="ml-2 text-pink-300 inline-flex items-center gap-1"><Flame className="w-3 h-3" />chosen {r.chosen}×</span>}
                    {tab === "community" && !r.shown && <span className="ml-2 text-slate-500">not shown to studios yet (needs 2 studios or 3 choices)</span>}
                    {r.mergeInto && <span className="ml-2 text-amber-300">same song as {r.mergeInto}</span>}
                    {r.blocked && <span className="ml-2 text-rose-300">removed from the community list</span>}
                  </p>
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {r.events.map(e => <span key={e} className="h-5 px-1.5 rounded bg-indigo-500/20 text-indigo-200 text-[11px] font-semibold inline-flex items-center">{nameOf(EVENTS, e)}</span>)}
                    {r.videos.map(v => <span key={v} className="h-5 px-1.5 rounded bg-sky-500/20 text-sky-200 text-[11px] font-semibold inline-flex items-center">{nameOf(VIDEOS, v)}</span>)}
                    {r.language && <span className="h-5 px-1.5 rounded bg-slate-700 text-slate-300 text-[11px] font-semibold inline-flex items-center">{nameOf(LANGS, r.language)}</span>}
                    {(r.countries ?? []).length > 0 && <span className="h-5 px-1.5 rounded bg-emerald-500/20 text-emerald-200 text-[11px] font-semibold inline-flex items-center">{r.countries!.join(", ")}</span>}
                    {tab === "community" && r.isPick && <span className="h-5 px-1.5 rounded bg-amber-500/20 text-amber-200 text-[11px] font-semibold inline-flex items-center gap-1"><Sparkles className="w-3 h-3" />Pick</span>}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {tab === "community" && !r.isPick && <button type="button" onClick={() => setForm({ ...r, url: r.url, isPick: true, countries: [] })} className="h-8 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1"><Sparkles className="w-3.5 h-3.5" />Make a pick</button>}
                  {tab === "community" && <button type="button" title="This is another upload of a song that is already in the list" onClick={() => setForm({ ...r, url: r.url, isPick: false, mergeInto: "" })} className="h-8 px-3 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-semibold inline-flex items-center gap-1"><GitMerge className="w-3.5 h-3.5" />Same as…</button>}
                  {tab === "community" && <button type="button" onClick={async () => { if (await askConfirm({ title: "Take this song out of the community list?", message: `${r.title}\nNo studio will see it under "Popular in studios". Studios that added it keep it in their own library.`, confirmLabel: "Take out", danger: true })) save({ url: r.url, blocked: true, isPick: false }, "Taken out of the community list"); }} className="h-8 w-8 rounded-lg bg-slate-700 hover:bg-rose-600 text-slate-200 inline-flex items-center justify-center" aria-label="Take out of the community list" title="Take out of the community list"><Ban className="w-3.5 h-3.5" /></button>}
                  {tab === "picks" && <button type="button" aria-pressed={!!r.trendingAt} title={r.trendingAt ? "Pinned as trending: shown first under New & Trending. Click to take the pin off." : "Pin as trending: shows this song first under New & Trending in every studio"}
                    onClick={() => void save({ url: r.url, trending: !r.trendingAt }, r.trendingAt ? "Trending pin taken off" : "Pinned as trending")}
                    className={cn("h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1", r.trendingAt ? "bg-pink-500/25 text-pink-200 hover:bg-pink-500/35" : "bg-slate-700 hover:bg-slate-600 text-slate-200")}><Flame className="w-3.5 h-3.5" />{r.trendingAt ? "Trending" : "Pin"}</button>}
                  {tab === "picks" && <button type="button" onClick={() => setForm({ ...r, url: r.url })} className="h-8 px-3 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-semibold inline-flex items-center gap-1"><Pencil className="w-3.5 h-3.5" />Edit</button>}
                  {tab !== "community" && <button type="button" onClick={() => remove(r)} className="h-8 w-8 rounded-lg bg-slate-700 hover:bg-rose-600 text-slate-200 inline-flex items-center justify-center" aria-label="Remove" title={tab === "removed" ? "Put it back" : "Remove"}><Trash2 className="w-3.5 h-3.5" /></button>}
                  <a href={r.url} target="_blank" rel="noreferrer" className="h-8 w-8 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 inline-flex items-center justify-center" aria-label="Open on YouTube"><ExternalLink className="w-3.5 h-3.5" /></a>
                </div>
              </div>
            ))}
          </div>
        )}

      {listening && playing && songs.some(x => x.youtubeId === playing) && (
        <ReviewPlayer songs={songs} current={playing} checked={checked} onPick={id => { setPlaying(id); }} onClose={() => setPlaying(null)}
          onKeep={keep} onRemove={quickRemove} removeLabel={tab === "picks" ? "Remove" : "Take out"}
          undo={undo?.text ?? null} onUndo={async () => { const u = undo; setUndo(null); if (u) await u.run(); }}
          side={playingRow ? <SongTags value={{ events: playingRow.events, videos: playingRow.videos, moods: playingRow.moods, language: playingRow.language }} lists={{ EVENTS, VIDEOS, MOODS, LANGS }} busy={tagBusy} onChange={p => void setSongTags(playingRow, p)} onCreate={addEventTag} /> : undefined} />
      )}

      {tagForm && tags && <TagForm kind={tagForm.kind} tag={tagForm.tag} suggestion={tagForm.suggestion} list={tags[KINDS.find(k => k.kind === tagForm.kind)!.key]} onClose={() => setTagForm(null)}
        onSave={async (path, body, text) => { if (await tagCall(path, body, text)) setTagForm(null); }} />}
      {form && <PickForm key={form.youtubeId ?? "new"} tags={{ EVENTS, VIDEOS, MOODS, LANGS }} start={form} onClose={() => setForm(null)}
        onOpenPick={id => { const row = picks.find(r => r.youtubeId === id); if (row) setForm({ ...row, url: row.url }); }} onSave={async body => { if (await save(body, form.mergeInto !== undefined ? "Counted as the same song" : "Saved")) setForm(null); }} />}
    </div>
  );
}

function Chips({ list, value, onChange, single }: { list: (Tag & { parent?: string | null })[]; value: string[]; onChange: (v: string[]) => void; single?: boolean }) {
  // Tags under another one (the rituals of a Sanatani wedding) show under it once it is ticked.
  const top = list.filter(t => !t.parent);
  const kidsOf = (id: string) => list.filter(t => t.parent === id);
  const toggle = (id: string) => {
    if (!value.includes(id)) return onChange(single ? [id] : [...value, id]);
    const kids = new Set(kidsOf(id).map(t => t.id));
    onChange(value.filter(x => x !== id && !kids.has(x)));
  };
  const chip = (t: Tag) => { const on = value.includes(t.id); return (
    <button key={t.id} type="button" aria-pressed={on} onClick={() => toggle(t.id)}
      className={cn("h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1", on ? "bg-indigo-600 text-white" : "bg-slate-700 text-slate-300 hover:bg-slate-600")}>{on && <Check className="w-3 h-3" strokeWidth={3} />}{t.name}</button>
  ); };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">{top.map(chip)}</div>
      {top.filter(t => value.includes(t.id) && kidsOf(t.id).length > 0).map(p => (
        <div key={p.id} className="rounded-lg border border-indigo-500/40 bg-indigo-500/10 p-2.5">
          <p className="text-xs font-semibold text-indigo-200 mb-1.5">{p.name}: which rituals? (none = the whole wedding)</p>
          <div className="flex flex-wrap gap-1.5">{kidsOf(p.id).map(chip)}</div>
        </div>
      ))}
    </div>
  );
}

function TagForm({ kind, tag, suggestion, list, onClose, onSave }: {
  kind: TagKind; tag?: FullTag; suggestion?: Suggested; list: FullTag[]; onClose: () => void;
  onSave: (path: string, body: Record<string, unknown>, text: string) => Promise<void>;
}) {
  const [name, setName] = useState(tag?.name ?? "");
  const [also, setAlso] = useState((tag?.also ?? []).join(", "));
  const [note, setNote] = useState(tag?.note ?? "");
  const [countries, setCountries] = useState((tag?.countries ?? []).join(", "));
  const [hidden, setHidden] = useState(tag?.hidden ?? false);
  const [parent, setParent] = useState(tag?.parent ?? "");
  const [sameAs, setSameAs] = useState("");
  const [busy, setBusy] = useState(false);
  const label = "block text-xs font-semibold text-slate-400 mb-1.5";
  const input = "w-full h-10 px-3 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white placeholder:text-slate-500 outline-none focus:border-indigo-500";
  const kindName = KINDS.find(k => k.kind === kind)!.title.toLowerCase();
  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-start justify-center p-4 overflow-y-auto" onClick={onClose}>
      <div className="w-full max-w-lg bg-slate-800 border border-slate-700 rounded-2xl p-5 my-8 space-y-4" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-white">{suggestion ? `“${suggestion.name}” is another name of…` : tag ? `Tag: ${tag.name}` : `New tag (${kindName})`}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="w-8 h-8 rounded-lg hover:bg-slate-700 text-slate-400 inline-flex items-center justify-center"><X className="w-4 h-4" /></button>
        </div>
        {suggestion ? (
          <div>
            <label className={label}>The tag that means the same</label>
            <div className="flex flex-wrap gap-1.5">
              {list.map(t => <button key={t.id} type="button" aria-pressed={sameAs === t.id} onClick={() => setSameAs(t.id)} className={cn("h-8 px-3 rounded-lg text-xs font-semibold", sameAs === t.id ? "bg-indigo-600 text-white" : "bg-slate-700 text-slate-300 hover:bg-slate-600")}>{t.name}</button>)}
            </div>
            <p className="text-xs text-slate-500 mt-2">Studios that search or type “{suggestion.name}” will then get that tag.</p>
          </div>
        ) : (
          <>
            <div><label className={label}>Name (what studios see)</label><input value={name} onChange={e => setName(e.target.value)} autoFocus={!tag} maxLength={60} placeholder="e.g. Cake cutting" className={input} /></div>
            <div><label className={label}>Other names, with commas (any language)</label><textarea value={also} onChange={e => setAlso(e.target.value)} rows={3} placeholder="cake, কেক কাটা" className={cn(input, "h-auto py-2")} /></div>
            {kind !== "video" && (
              <div>
                <label htmlFor="tag-note" className={label}>For the AI: what is this tag for? <span className="font-medium text-[#6B6680]">(optional)</span></label>
                <textarea id="tag-note" value={note} onChange={e => setNote(e.target.value)} rows={3} maxLength={300} placeholder="e.g. The bride's bath on the wedding morning. Soft, emotional songs; no dance songs." className={cn(input, "h-auto py-2")} />
                <p className="mt-1 text-[12px] leading-[17px] text-[#6B6680]">The AI reads this when it files songs. Write it for a new tag, or when the AI keeps getting a tag wrong. Songs already checked are not checked again by themselves. {note.length}/300</p>
              </div>
            )}
            <div><label className={label}>Countries where it is shown first (empty = everywhere)</label><input value={countries} onChange={e => setCountries(e.target.value)} placeholder="BD, IN or Bangladesh, India" className={input} /></div>
            {kind === "event" && (!tag || tag.added) && (
              <div>
                <label htmlFor="tag-under" className={label}>Sits under (a ritual of…)</label>
                <select id="tag-under" value={parent} onChange={e => setParent(e.target.value)} className={input}>
                  <option value="">Nothing: an event of its own</option>
                  {list.filter(t => !t.parent && t.id !== tag?.id && !t.hidden).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
                <p className="text-xs text-slate-500 mt-1.5">Choose Sanatani wedding to add a ritual to it. Studios see it after they choose that event.</p>
              </div>
            )}
            {tag && <label className="flex items-center gap-2 text-sm text-slate-200"><input type="checkbox" checked={hidden} onChange={e => setHidden(e.target.checked)} className="w-4 h-4 accent-indigo-500" />Hide from the pickers (songs that have it keep it)</label>}
          </>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="h-9 px-4 rounded-lg bg-slate-700 text-slate-200 text-sm font-semibold">Cancel</button>
          <button type="button" disabled={busy || (suggestion ? !sameAs : name.trim().length < 2)}
            onClick={async () => {
              setBusy(true);
              try {
                if (suggestion) await onSave("tags/resolve", { kind, id: suggestion.id, action: "same", sameAs }, "Added as another name");
                else await onSave("tags", { kind, id: tag?.id, name, also: also.split(","), countries: countries.split(","), hidden, ...(kind !== "video" ? { note } : {}), ...(kind === "event" && (!tag || tag.added) ? { parent: parent || null } : {}) }, tag ? "Tag saved" : "Tag added for every studio");
              } finally { setBusy(false); }
            }}
            className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-50">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}Save
          </button>
        </div>
      </div>
    </div>
  );
}

type Similar = { youtubeId: string; title: string; alreadyPick: boolean; matches: { score: number; why: string; song: { youtubeId: string; title: string; channel: string | null; thumb: string; tags: number } }[] };

function PickForm({ tags, start, onClose, onSave, onOpenPick }: { tags: { EVENTS: FullTag[]; VIDEOS: FullTag[]; MOODS: FullTag[]; LANGS: FullTag[] }; start: Partial<Row> & { url?: string }; onClose: () => void; onSave: (body: Record<string, unknown>) => Promise<void>; onOpenPick: (youtubeId: string) => void }) {
  const pick = (l: FullTag[], on: string[]) => l.filter(t => !t.hidden || on.includes(t.id));
  const merging = start.mergeInto !== undefined && !start.isPick;
  const [url, setUrl] = useState(start.url ?? "");
  const [events, setEvents] = useState(start.events ?? []);
  const [videos, setVideos] = useState(start.videos ?? []);
  const [moods, setMoods] = useState(start.moods ?? []);
  const [language, setLanguage] = useState(start.language ? [start.language] : []);
  const [countries, setCountries] = useState((start.countries ?? []).join(", "));
  const [altNames, setAltNames] = useState(start.altNames ?? "");
  const [tempo, setTempo] = useState(start.tempo ?? "");
  const [vocals, setVocals] = useState(start.vocals ?? "");
  const [year, setYear] = useState(start.year ? String(start.year) : "");
  const [mergeInto, setMergeInto] = useState("");
  const [trending, setTrending] = useState(!!start.trendingAt);
  const [busy, setBusy] = useState(false);
  // Add a pick: is this link another upload of a song already in the list? (Faisal 9-DEC-2026)
  const isNew = !start.url && !start.youtubeId && !merging;
  const [similar, setSimilar] = useState<Similar | null>(null);
  const [checking, setChecking] = useState(false);
  useEffect(() => {
    if (!isNew) return;
    const link = url.trim();
    if (!/youtu\.?be|^[\w-]{11}$/.test(link)) { const id0 = setTimeout(() => setSimilar(null), 0); return () => clearTimeout(id0); }
    let gone = false;
    const id = setTimeout(async () => {
      setChecking(true);
      const r = await fetch(`${API}/admin/music/similar`, { method: "POST", headers: authH(), body: JSON.stringify({ url: link }) }).catch(() => null);
      if (gone) return;
      setChecking(false);
      setSimilar(r?.ok ? await r.json() : null);
    }, 500);
    return () => { gone = true; clearTimeout(id); };
  }, [url, isNew]);
  const label = "block text-xs font-semibold text-slate-400 mb-1.5";
  const input = "w-full h-10 px-3 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white placeholder:text-slate-500 outline-none focus:border-indigo-500";
  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-start justify-center p-4 overflow-y-auto" onClick={onClose}>
      <div className="w-full max-w-xl bg-slate-800 border border-slate-700 rounded-2xl p-5 my-8 space-y-4" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-white">{merging ? "Same song as…" : start.title ? "StuPanel pick" : "Add a pick"}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="w-8 h-8 rounded-lg hover:bg-slate-700 text-slate-400 inline-flex items-center justify-center"><X className="w-4 h-4" /></button>
        </div>
        {start.title && <p className="text-sm text-slate-300">{start.title}</p>}
        {!start.title && (
          <div>
            <label className={label}>YouTube link</label>
            <div className="relative">
              <input value={url} onChange={e => setUrl(e.target.value)} autoFocus placeholder="https://youtube.com/watch?v=…" className={cn(input, "pr-9")} />
              {checking && <Loader2 className="w-4 h-4 text-slate-500 animate-spin absolute right-3 top-1/2 -translate-y-1/2" />}
            </div>
            {similar && !checking && (similar.alreadyPick || similar.matches.length > 0) && (
              <div className="mt-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 space-y-2.5">
                <p className="text-[13px] text-amber-100 flex gap-2 leading-snug">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-px text-amber-300" />
                  {similar.alreadyPick
                    ? <span>This link is already a StuPanel pick.</span>
                    : <span><b>{similar.title}</b> looks like a song that is already in the list. Is it the same song?</span>}
                </p>
                {similar.matches.map(m => (
                  <div key={m.song.youtubeId} className="flex items-center gap-2.5 bg-slate-900/60 rounded-lg p-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={m.song.thumb} alt="" className="w-16 h-9 rounded object-cover flex-shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-white truncate" title={m.song.title}>{m.song.title}</p>
                      <p className="text-[11px] text-slate-400 truncate">{m.song.channel ?? ""}{m.song.tags ? ` · ${m.song.tags} tags` : ""} · {m.score}% alike</p>
                    </div>
                    <button type="button" onClick={() => onOpenPick(m.song.youtubeId)}
                      className="h-8 px-2.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-100 text-xs font-semibold whitespace-nowrap flex-shrink-0">Edit that one</button>
                  </div>
                ))}
                {!similar.alreadyPick && <p className="text-[11px] text-amber-200/70">Another song with a similar name? Fill in the tags and save as usual.</p>}
              </div>
            )}
          </div>
        )}
        {merging ? (
          <div>
            <label className={label}>YouTube link of the song this is the same as</label>
            <input value={mergeInto} onChange={e => setMergeInto(e.target.value)} autoFocus placeholder="https://youtube.com/watch?v=…" className={input} />
            <p className="text-xs text-slate-500 mt-1.5">Studios and choices of this upload are then counted with that song, and only that one shows in “Popular in studios”.</p>
          </div>
        ) : (
          <>
            <div><label className={label}>Event (none = any)</label><Chips list={pick(tags.EVENTS, events)} value={events} onChange={setEvents} /></div>
            <div><label className={label}>Mood</label><Chips list={pick(tags.MOODS, moods)} value={moods} onChange={setMoods} /></div>
            <div><label className={label}>Language</label><Chips list={pick(tags.LANGS, language)} value={language} onChange={setLanguage} single /></div>
            <div className="grid grid-cols-3 gap-3">
              <div><label className={label}>Tempo</label><select value={tempo} onChange={e => setTempo(e.target.value)} className={input}><option value="">Not set</option>{TEMPOS.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></div>
              <div><label className={label}>Who sings</label><select value={vocals} onChange={e => setVocals(e.target.value)} className={input}><option value="">Not set</option>{VOCALS.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></div>
              <div><label className={label}>Year it came out</label><input value={year} onChange={e => setYear(e.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" placeholder="2019" className={input} /></div>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div><label className={label}>Countries (empty = every country)</label><input value={countries} onChange={e => setCountries(e.target.value)} placeholder="BD, IN or Bangladesh, India" className={input} /></div>
              <div><label className={label}>Other names (for search)</label><input value={altNames} onChange={e => setAltNames(e.target.value)} placeholder="another spelling, local name" className={input} /></div>
            </div>
            <button type="button" onClick={() => setTrending(v => !v)} aria-pressed={trending}
              className={cn("w-full flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors", trending ? "border-pink-500/40 bg-pink-500/10" : "border-slate-700 bg-slate-900/40 hover:border-slate-600")}>
              <span className={cn("w-8 h-8 rounded-lg inline-flex items-center justify-center flex-shrink-0", trending ? "bg-pink-500/25 text-pink-200" : "bg-slate-800 text-slate-400")}><Flame className="w-4 h-4" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-white">Pin as trending</span>
                <span className="block text-xs text-slate-400">Shows this song first under New &amp; Trending in every studio</span>
              </span>
              <span className={cn("w-9 h-5 rounded-full relative flex-shrink-0 transition-colors", trending ? "bg-pink-500" : "bg-slate-600")}>
                <span className={cn("absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all", trending ? "left-[18px]" : "left-0.5")} />
              </span>
            </button>
          </>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="h-9 px-4 rounded-lg bg-slate-700 text-slate-200 text-sm font-semibold">Cancel</button>
          <button type="button" disabled={busy || !url.trim() || (merging && !mergeInto.trim())}
            onClick={async () => {
              setBusy(true);
              try {
                await onSave(merging ? { url, mergeInto, isPick: false }
                  : { url, isNew: !start.url && !start.youtubeId, isPick: true, blocked: false, mergeInto: null, events, videos, moods, language: language[0] ?? null, altNames, tempo: tempo || null, vocals: vocals || null, year: year ? Number(year) : null, countries: countries.split(",").map(c => c.trim()).filter(Boolean),
                    ...(trending !== !!start.trendingAt ? { trending } : {}) });
              } finally { setBusy(false); }
            }}
            className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-50">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}{merging ? "Count as the same song" : "Save pick"}
          </button>
        </div>
      </div>
    </div>
  );
}
