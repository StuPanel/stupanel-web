"use client";

/**
 * AI audit of StuPanel's picks (Faisal 6-DEC-2026). Gemini listens to each pick and suggests tags from our own lists;
 * nothing changes on a pick until the team presses Take AI's / Add AI's / Keep ours here.
 * The top card shows how the line is going and holds the Gemini key (only its last 4 characters are ever shown).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Bot, Check, CheckCheck, ChevronDown, Flame, Eye, EyeOff, Headphones, KeyRound, ListPlus, Loader2, Pause, Play, Plus, RefreshCw, RotateCcw, Save, Search, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { API_URL as API } from "@/lib/api";
import { askConfirm, notify } from "@/components/feedback";
import { ReviewPlayer, type ReviewSong } from "./review-player";

const authH = () => ({ "Content-Type": "application/json", Authorization: `Bearer ${sessionStorage.getItem("admin_token") ?? ""}` });
type Tag = { id: string; name: string; parent?: string | null; hidden?: boolean; /** A shot: the block it is listed in */ group?: string | null; /** An event type: wedding | other */ section?: string };
type Scored = { id: string; c: number };
export type AiStatus = {
  key: { set: boolean; last4?: string; since?: string };
  paused: boolean; dailyLimit: number; usedToday: number;
  waiting: number; working: number; toCheck: number; failed: number; decided: number; olderPicks: number;
  accepted: { take: number; merge: number; keep: number; rate: number | null };
  lastRunAt: string | null; lastOkAt: string | null;
  problem: { kind: "key" | "quota" | "other"; text: string; at: string } | null;
  quotaUntil: string | null; model: string;
  /** Every Gemini key (9-DEC-2026: up to 40; the next one takes over when one runs out) */
  keys?: GeminiKey[]; maxKeys?: number;
};
/** active = the next song is heard with it · ready = waits its turn · used = today's limit used up · refused = Google says no */
type GeminiKey = {
  id: string; n: number; last4: string; addedAt: string; state: "active" | "ready" | "used" | "refused"; until: string | null; why: string | null; usedToday: number; lastOkAt: string | null;
  /** Why it rests: Google's per-minute limit (back in a minute) or the daily one (back at the reset) */
  limit?: "minute" | "day" | null;
  /** Google's own words when it stopped the key (quota id, message) */
  limitText?: string | null;
  /** Used up for the day without one song: it shares its Google project (and so its limit) with another key */
  sameProject?: boolean;
};
/** What a song is like, apart from where it fits: the Music Library filters by these. */
type Facts = { tempo?: string | null; vocals?: string | null; year?: number | null };
const TEMPO = [["slow", "Slow"], ["mid", "Medium"], ["fast", "Fast"]] as const;
const VOICE = [["female", "Female"], ["male", "Male"], ["duet", "Duet"], ["group", "Group"]] as const;
/** The list's filters, by what the AI heard. `differs`: it heard another language than our pick has. */
type Filters = { language: string; vocals: string; tempo: string; mood: string; event: string };
const NO_FILTERS: Filters = { language: "", vocals: "", tempo: "", mood: "", event: "" };
type Facets = Record<keyof Filters, Record<string, number>>;
type Suggestion = {
  youtubeId: string; title: string; channel: string | null; url: string; thumb: string; doneAt?: string | null;
  /** Pinned as trending: shown first under New & Trending in every studio */
  trendingAt?: string | null;
  now: { events: string[]; videos: string[]; moods: string[]; language: string | null } & Facts;
  ai: { events: Scored[]; videos: Scored[]; moods: Scored[]; language: string | null; languageC: number | null } & Facts;
  confidence: number | null; newTags: { kind: "event" | "video" | "mood"; name: string; why: string }[];
  note: string | null; error: string | null; status: string; decision: "take" | "merge" | "keep" | null;
};
type Lists = { EVENTS: Tag[]; VIDEOS: Tag[]; MOODS: Tag[]; LANGS: Tag[]; /** The blocks an event type's shots are listed in, in order */ GROUPS?: { id: string; name: string }[] };
type Show = "check" | "failed" | "decided";
type Decision = "take" | "merge" | "keep" | "pick";
/** The tags the team tapped on (a "pick" decision). */
type Picked = { events: string[]; videos: string[]; moods: string[]; language: string | null; tempo?: string | null; vocals?: string | null; year?: number | null };
const SURE = 80; // the AI's tags at or above this are the ones "Take" and "Add" use (same as the API)

const msg = (d: { message?: string | string[] }, fallback: string) => (Array.isArray(d.message) ? d.message[0] : d.message) || fallback;
const ago = (iso: string | null) => {
  if (!iso) return "never";
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "just now"; if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60); return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
};

export function AiAudit({ lists, onTagsChanged, onCount }: { lists: Lists; onTagsChanged: () => Promise<void>; onCount: (n: number) => void }) {
  const [st, setSt] = useState<AiStatus | null>(null);
  const [show, setShow] = useState<Show>("check");
  const [rows, setRows] = useState<Suggestion[] | null>(null);
  // 12-DEC-2026: the list comes a page at a time, newest heard first (or surest first), and a song can be searched.
  const [sort, setSort] = useState<"new" | "sure">("new");
  const [q, setQ] = useState("");
  const [qNow, setQNow] = useState("");
  const [page, setPage] = useState(1);
  const [more, setMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [sureAll, setSureAll] = useState(0);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [facets, setFacets] = useState<Facets | null>(null);
  const filtering = Object.values(filters).some(Boolean);
  const [loadingMore, setLoadingMore] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => { const id = setTimeout(() => setQNow(q.trim()), 350); return () => clearTimeout(id); }, [q]);
  const [busy, setBusy] = useState<string | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    const r = await fetch(`${API}/admin/music/ai`, { headers: authH() });
    if (r.ok) { const d: AiStatus = await r.json(); setSt(d); onCount(d.toCheck); }
  }, [onCount]);
  const loadRows = useCallback(async (s: Show, p = 1) => {
    if (p > 1) setLoadingMore(true);
    const qs = new URLSearchParams({ show: s, sort, page: String(p), ...(qNow ? { q: qNow } : {}), ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) });
    const r = await fetch(`${API}/admin/music/ai/suggestions?${qs}`, { headers: authH() }).catch(() => null);
    setLoadingMore(false);
    if (!r?.ok) return;
    const d = await r.json();
    // Older API answered with a plain list.
    const got: Suggestion[] = Array.isArray(d) ? d : d.rows ?? [];
    setRows(l => (p > 1 ? [...(l ?? []), ...got.filter(x => !(l ?? []).some(y => y.youtubeId === x.youtubeId))] : got));
    setPage(p);
    setFacets(d.facets ?? null);
    setMore(Array.isArray(d) ? false : !!d.more);
    setTotal(Array.isArray(d) ? got.length : d.total ?? got.length);
    setSureAll(Array.isArray(d) ? got.filter(x => (x.confidence ?? 0) >= 80).length : d.sure ?? 0);
  }, [sort, qNow, filters]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void loadStatus(); }, [loadStatus]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setRows(null); void loadRows(show, 1); }, [show, loadRows]);
  // More songs come by themselves near the end of the list (no "Show more" button).
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !more || loadingMore) return;
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) void loadRows(show, page + 1); }, { rootMargin: "600px" });
    io.observe(el);
    return () => io.disconnect();
  }, [more, loadingMore, page, show, loadRows, rows]);
  // While the page is open the card keeps itself fresh (new suggestions arrive every few minutes).
  useEffect(() => {
    const id = setInterval(() => { if (document.visibilityState === "visible") void loadStatus(); }, 30_000);
    return () => clearInterval(id);
  }, [loadStatus]);

  async function call(path: string, body: Record<string, unknown> = {}, method = "POST") {
    const r = await fetch(`${API}/admin/music/ai/${path}`, { method, headers: authH(), body: method === "DELETE" ? undefined : JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { notify(msg(d, "Couldn't do that"), { error: true }); return null; }
    return d;
  }

  /** Send a song back to the AI's line: its answer is thrown away and the AI listens again. */
  async function retry(s: Suggestion) {
    const ok = await call(`${s.youtubeId}/retry`);
    if (ok) { notify("Back in the line: the AI will listen again"); setRows(l => l?.filter(x => x.youtubeId !== s.youtubeId) ?? l); void loadStatus(); }
  }

  async function decide(s: Suggestion, decision: Decision, tags?: Picked) {
    setBusy(s.youtubeId + decision);
    const ok = await call(`${s.youtubeId}/decide`, tags ? { decision, tags } : { decision });
    setBusy(null);
    if (!ok) return;
    notify(decision === "pick" ? "Your chosen tags are on the pick now" : decision === "take" ? "AI's tags are on the pick now" : decision === "merge" ? "AI's tags added to ours" : "Kept our tags");
    gone(s);
  }
  /** Take a song off the list at once; while listening, the next one plays. */
  function gone(s: Suggestion) {
    // Take it off the list at once; while listening, the next one plays.
    if (playing === s.youtubeId) setPlaying(nextAfter(s.youtubeId));
    setRows(l => l?.filter(x => x.youtubeId !== s.youtubeId) ?? l);
    void loadStatus();
  }
  /** Remove the song from StuPanel's picks altogether (the same as Remove on the Picks tab). */
  async function removeSong(s: Suggestion) {
    if (!(await askConfirm({ title: "Remove this song from StuPanel's picks?", message: `${s.title}\nStudios won't see it in StuPanel's picks any more, and its AI suggestion goes too. Studios that added it to their own library keep it.`, confirmLabel: "Remove song", danger: true }))) return;
    setBusy(s.youtubeId + "remove");
    const r = await fetch(`${API}/admin/music/${s.youtubeId}`, { method: "DELETE", headers: authH() }).catch(() => null);
    setBusy(null);
    if (!r?.ok) { notify("Couldn't remove the song", { error: true }); return; }
    notify("Song removed from the picks");
    gone(s);
  }

  /** Pin the song as trending (or take the pin off) — the same pin as on the Picks tab. */
  async function pin(s: Suggestion) {
    const on = !s.trendingAt;
    setBusy(s.youtubeId + "pin");
    const r = await fetch(`${API}/admin/music`, { method: "POST", headers: authH(), body: JSON.stringify({ url: s.url, trending: on }) }).catch(() => null);
    setBusy(null);
    if (!r?.ok) { notify("Couldn't change the pin", { error: true }); return; }
    setRows(l => l?.map(x => (x.youtubeId === s.youtubeId ? { ...x, trendingAt: on ? new Date().toISOString() : null } : x)) ?? l);
    notify(on ? "Pinned as trending" : "Trending pin taken off");
  }

  const list = useMemo(() => rows ?? [], [rows]);
  const sureCount = show === "check" ? sureAll : 0;
  const songs: ReviewSong[] = list.map(r => ({ youtubeId: r.youtubeId, title: r.title, channel: r.channel, url: r.url, tags: [] }));
  const nextAfter = (id: string) => { const i = list.findIndex(r => r.youtubeId === id); return list[i + 1]?.youtubeId ?? null; };
  const playingRow = playing ? list.find(r => r.youtubeId === playing) : undefined;

  if (!st) return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-indigo-400" /></div>;

  return (
    <div className="space-y-4">
      <StatusCard st={st} busy={busy} onAct={async (what) => {
        setBusy(what);
        let d: AiStatus | null = null;
        if (what === "run") { d = await call("run"); if (d) notify("Started — suggestions appear here in a minute or two"); }
        if (what === "pause") { d = await call("pause", { paused: !st.paused }); if (d) notify(st.paused ? "Running again" : "Paused"); }
        if (what === "older") {
          const r = await call("queue-older");
          if (r) { notify(r.added ? `${r.added} older pick${r.added === 1 ? "" : "s"} added to the line` : "Every pick is already in the line"); d = r; }
        }
        setBusy(null);
        if (d) { setSt(d); onCount(d.toCheck); }
      }} onLimit={async (n) => { const d = await call("limit", { limit: n }); if (d) { setSt(d); notify("Daily limit saved"); } }}
        onKey={async (key) => { const d = await call("key", { key }); if (d) { setSt(d); notify("Key works and is added"); return true; } return false; }}
        onRemoveKey={async (k) => {
          const last = (st.keys?.length ?? 1) <= 1;
          if (!(await askConfirm({ title: `Remove key ${k.n} (••••${k.last4})?`, message: last ? "It is the only key: the AI stops listening until a new key is put in. Songs in the line and suggestions stay." : "The other keys go on listening. Songs in the line and suggestions stay.", confirmLabel: "Remove key", danger: true }))) return;
          const d = await call(`key?id=${encodeURIComponent(k.id)}`, {}, "DELETE"); if (d) { setSt(d); notify("Key removed"); }
        }}
        onCheckKey={async (k) => {
          setBusy("key" + k.id);
          const d: AiStatus | null = await call(`key/${encodeURIComponent(k.id)}/check`);
          setBusy(null);
          if (d) { setSt(d); const now = d.keys?.find(x => x.id === k.id); notify(now?.state === "refused" ? "Google still refuses this key" : "Google says this key works"); }
        }} />

      {/* What to look at */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="inline-flex p-1 rounded-xl bg-slate-800 border border-slate-700">
          {([["check", "To check", st.toCheck], ["failed", "Couldn't listen", st.failed], ["decided", "Done", st.decided]] as const).map(([id, label, n]) => (
            <button key={id} type="button" onClick={() => { setShow(id); setPlaying(null); }}
              className={cn("h-8 px-3 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5", show === id ? "bg-slate-600 text-white" : "text-slate-400 hover:text-white")}>
              {label}<span className={cn("tabular-nums text-[11px] px-1.5 rounded", show === id ? "bg-slate-500/60" : "bg-slate-700")}>{n}</span>
            </button>
          ))}
        </div>
        {show === "check" && list.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap sm:ml-auto w-full sm:w-auto">
            <button type="button" onClick={() => { setPlaying(list[0].youtubeId); }}
              className="h-9 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 flex-1 sm:flex-none justify-center"><Headphones className="w-4 h-4" />Listen one by one</button>
            {/* It takes every sure song, so it is only offered on the whole list */}
            {sureCount > 0 && !filtering && !qNow && (
              <button type="button" disabled={busy === "bulk"} onClick={async () => {
                if (!(await askConfirm({ title: `Take AI's tags on ${sureCount} song${sureCount === 1 ? "" : "s"}?`, message: "Only songs the AI is at least 80% sure of. Their tags are replaced by the AI's sure tags. You can still change any pick's tags afterwards.", confirmLabel: "Take AI's tags" }))) return;
                setBusy("bulk"); const r = await call("take-sure", { min: 80 }); setBusy(null);
                if (r) { notify(`AI's tags taken on ${r.done} song${r.done === 1 ? "" : "s"}`); void loadRows("check", 1); void loadStatus(); }
              }} className="h-9 px-3.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-100 text-sm font-semibold inline-flex items-center gap-1.5 flex-1 sm:flex-none justify-center disabled:opacity-50">
                {busy === "bulk" ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCheck className="w-4 h-4" />}Take all 80%+ ({sureCount})
              </button>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative flex-1 min-w-[12rem] sm:max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Find a song by name or channel" aria-label="Find a song"
            className="h-9 w-full pl-9 pr-8 rounded-lg bg-slate-800 border border-slate-700 text-sm text-white placeholder:text-slate-500 outline-none focus:border-indigo-500" />
          {q && <button type="button" onClick={() => setQ("")} aria-label="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded text-slate-500 hover:text-white inline-flex items-center justify-center"><X className="w-3.5 h-3.5" /></button>}
        </div>
        {show === "check" && (
          <div className="inline-flex p-1 rounded-lg bg-slate-800 border border-slate-700 text-xs font-semibold">
            {([["new", "Newest first"], ["sure", "Surest first"]] as const).map(([id, label]) => (
              <button key={id} type="button" onClick={() => setSort(id)} aria-pressed={sort === id}
                className={cn("h-7 px-2.5 rounded-md", sort === id ? "bg-slate-600 text-white" : "text-slate-400 hover:text-white")}>{label}</button>
            ))}
          </div>
        )}
        {rows && <span className="text-xs text-slate-500 tabular-nums sm:ml-auto">{qNow || filtering ? `${total} found` : `${Math.min(list.length, total)} of ${total}`}</span>}
      </div>

      {facets && <FilterBar lists={lists} facets={facets} value={filters} onChange={f => { setFilters(f); setPlaying(null); }} />}

      {!rows ? <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-indigo-400" /></div>
        : list.length === 0 ? (
          <div className="text-center py-14 px-6 bg-slate-800 border border-slate-700 rounded-xl">
            <Bot className="w-8 h-8 text-slate-600 mx-auto mb-2" />
            <p className="text-slate-300 text-sm font-medium">{filtering ? "No song here fits these filters" : qNow ? `No song here matches “${qNow}”` : show === "check" ? "Nothing to check right now" : show === "failed" ? "Every song could be listened to" : "No decisions yet"}</p>
            <p className="text-slate-500 text-xs mt-1 max-w-md mx-auto">{show === "check" ? (st.waiting ? `${st.waiting} song${st.waiting === 1 ? " is" : "s are"} waiting for the AI. Suggestions show up here as they come.` : !st.key.set ? "Put a Gemini key in above to start." : st.olderPicks ? "Add the older picks to the line above, and new picks go in by themselves." : "New picks go in the line by themselves.") : show === "failed" ? "Private, removed or region-locked videos end up here." : "Songs you take, add or keep move here."}</p>
          </div>
        ) : (
          <div className="space-y-3">
            {list.map(s => (
              <SuggestionCard key={s.youtubeId} s={s} lists={lists} busy={busy} playing={playing === s.youtubeId}
                onPlay={() => setPlaying(s.youtubeId)} onDecide={(d, t) => void decide(s, d, t)} onRemove={() => void removeSong(s)} onPin={() => void pin(s)}
                onRetry={() => void retry(s)}
                onAddTag={async (t) => {
                  const r = await fetch(`${API}/admin/music/tags`, { method: "POST", headers: authH(), body: JSON.stringify({ kind: t.kind, name: t.name, also: [], countries: [], hidden: false }) });
                  const d = await r.json().catch(() => ({}));
                  if (!r.ok) { notify(msg(d, "Couldn't add the tag"), { error: true }); return; }
                  notify(`“${t.name}” is now a tag for every studio`); await onTagsChanged();
                }} />
            ))}
            <div ref={sentinel} aria-hidden className="h-1" />
            {loadingMore && <div className="flex justify-center py-4"><Loader2 className="w-5 h-5 animate-spin text-indigo-400" /></div>}
          </div>
        )}

      {playing && playingRow && show === "check" && (
        <ReviewPlayer songs={songs} current={playing} checked={new Set()} onPick={setPlaying} onClose={() => setPlaying(null)}
          keepLabel="Next" onKeep={id => setPlaying(nextAfter(id))} removeLabel="" undo={null} onUndo={() => undefined}
          side={<Compare key={playingRow.youtubeId} s={playingRow} lists={lists} busy={busy} onDecide={(d, t) => void decide(playingRow, d, t)} onRemove={() => void removeSong(playingRow)} onPin={() => void pin(playingRow)} onRetry={() => void retry(playingRow)} compact />} />
      )}
    </div>
  );
}

/**
 * Filters for the audit list (Faisal 22-DEC-2026): language, voice, tempo, mood, event and its shots. Each choice shows
 * how many songs it would leave; an event type holds the songs of all its shots.
 */
function FilterBar({ lists, facets, value, onChange }: { lists: Lists; facets: Facets; value: Filters; onChange: (f: Filters) => void }) {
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

/* ── The card at the top: how the line is going, and the key ─────────────────── */
function StatusCard({ st, busy, onAct, onLimit, onKey, onRemoveKey, onCheckKey }: {
  st: AiStatus; busy: string | null; onAct: (what: "run" | "pause" | "older") => void; onLimit: (n: number) => void;
  onKey: (key: string) => Promise<boolean>; onRemoveKey: (k: GeminiKey) => void; onCheckKey: (k: GeminiKey) => void;
}) {
  const keyBad = st.problem?.kind === "key";
  const state = !st.key.set ? { text: "No key yet", cls: "bg-slate-700 text-slate-300" }
    : keyBad ? { text: "Key not working", cls: "bg-rose-500/20 text-rose-200" }
    : st.paused ? { text: "Paused", cls: "bg-amber-500/20 text-amber-200" }
    : st.quotaUntil || st.usedToday >= st.dailyLimit ? { text: "Done for today", cls: "bg-sky-500/20 text-sky-200" }
    : st.waiting ? { text: "Listening", cls: "bg-emerald-500/20 text-emerald-200" }
    : { text: "Up to date", cls: "bg-emerald-500/20 text-emerald-200" };
  const stats: [string, string, string?][] = [
    ["Waiting", String(st.waiting), st.working ? `${st.working} now` : undefined],
    ["To check", String(st.toCheck)],
    ["Today", `${st.usedToday}/${st.dailyLimit}`],
    ["Couldn't listen", String(st.failed)],
    ["Accepted", st.accepted.rate === null ? "—" : `${st.accepted.rate}%`, st.decided ? `of ${st.decided}` : undefined],
  ];

  return (
    <div className={cn("bg-slate-800 border rounded-xl", keyBad ? "border-rose-500/60" : "border-slate-700")}>
      <div className="p-4 flex items-start gap-3 flex-wrap">
        <div className="w-10 h-10 rounded-xl bg-indigo-500/15 text-indigo-300 flex items-center justify-center flex-shrink-0"><Bot className="w-5 h-5" /></div>
        <div className="min-w-0 flex-1 basis-56">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="text-base font-semibold text-white">AI audit</p>
            <span className={cn("h-6 px-2 rounded-md text-xs font-semibold inline-flex items-center gap-1.5", state.cls)}>
              {state.text === "Listening" && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />}{state.text}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">Gemini listens to StuPanel picks and suggests tags from your lists. Nothing changes on a pick until you accept. Last run {ago(st.lastRunAt)}.</p>
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button type="button" disabled={!st.key.set || busy === "run"} onClick={() => onAct("run")}
            className="h-9 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 flex-1 sm:flex-none disabled:opacity-40">
            {busy === "run" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}Run now
          </button>
          <button type="button" disabled={busy === "pause"} onClick={() => onAct("pause")}
            className="h-9 px-3.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-100 text-sm font-semibold inline-flex items-center justify-center gap-1.5 flex-1 sm:flex-none disabled:opacity-40">
            {st.paused ? <><Play className="w-4 h-4" />Resume</> : <><Pause className="w-4 h-4" />Pause</>}
          </button>
        </div>
      </div>

      {st.problem && (
        <div className={cn("mx-4 mb-3 rounded-lg px-3 py-2.5 text-sm flex items-start gap-2", keyBad ? "bg-rose-500/15 text-rose-100" : st.problem.kind === "quota" ? "bg-sky-500/10 text-sky-100" : "bg-amber-500/10 text-amber-100")}>
          <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
          <span className="min-w-0">{st.problem.text}{keyBad && " Press Run now to check the key again, or put a new key in below — songs wait in the line and nothing is lost."} <span className="opacity-60">({ago(st.problem.at)})</span></span>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-px bg-slate-700/70 border-t border-slate-700/70">
        {stats.map(([label, value, sub], i) => (
          <div key={label} className={cn("px-4 py-3 bg-slate-800", i === 4 && "col-span-2 sm:col-span-1")}>
            <p className="text-[11px] text-slate-400">{label}</p>
            <p className="text-lg font-semibold text-white tabular-nums leading-tight mt-0.5">{value}{sub && <span className="text-xs font-normal text-slate-500 ml-1.5">{sub}</span>}</p>
          </div>
        ))}
      </div>

      <div className="border-t border-slate-700/70 px-4 py-3 flex items-center gap-x-4 gap-y-2 flex-wrap text-sm">
        <KeysMenu st={st} busy={busy} onKey={onKey} onRemoveKey={onRemoveKey} onCheckKey={onCheckKey} />
        <label className="flex items-center gap-2 text-slate-400">
          Songs a day
          <select value={st.dailyLimit} onChange={e => onLimit(Number(e.target.value))} aria-label="Songs a day"
            className="h-8 px-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white outline-none focus:border-indigo-500">
            {[...new Set([25, 50, 100, 150, 200, 300, 400, 500, st.dailyLimit])].sort((a, b) => a - b).map(n => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        {st.olderPicks > 0 && (
          <button type="button" disabled={busy === "older"} onClick={() => onAct("older")} className="sm:ml-auto h-8 px-3 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50">
            {busy === "older" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ListPlus className="w-3.5 h-3.5" />}Add {st.olderPicks} older pick{st.olderPicks === 1 ? "" : "s"} to the line
          </button>
        )}
      </div>
    </div>
  );
}

/** "2:00 PM" in Bangladesh time. */
const bdTime = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { timeZone: "Asia/Dhaka", hour: "numeric", minute: "2-digit" });

const KEY_LOOK: Record<GeminiKey["state"], { label: string; pill: string; dot: string }> = {
  active: { label: "In use", pill: "bg-emerald-500/15 text-emerald-200 border-emerald-500/30", dot: "bg-emerald-400 animate-pulse" },
  ready: { label: "Waiting its turn", pill: "bg-slate-700/60 text-slate-300 border-slate-600", dot: "bg-slate-400" },
  used: { label: "Limit used up", pill: "bg-sky-500/15 text-sky-200 border-sky-500/30", dot: "bg-sky-400" },
  refused: { label: "Not working", pill: "bg-rose-500/15 text-rose-200 border-rose-500/30", dot: "bg-rose-400" },
};

/**
 * The Gemini keys (Faisal 9-DEC-2026): a button that opens a list of every key with its state. Keys are used in this
 * order; when one runs out of today's limit, the next one takes over at once.
 */
function KeysMenu({ st, busy, onKey, onRemoveKey, onCheckKey }: {
  st: AiStatus; busy: string | null;
  onKey: (key: string) => Promise<boolean>; onRemoveKey: (k: GeminiKey) => void; onCheckKey: (k: GeminiKey) => void;
}) {
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const keys = st.keys ?? (st.key.set ? [{ id: "k1", n: 1, last4: st.key.last4 ?? "", addedAt: st.key.since ?? "", state: "active" as const, until: null, why: null, usedToday: st.usedToday, lastOkAt: null }] : []);
  const max = st.maxKeys ?? 40;
  const resting = (k: GeminiKey) => k.state === "used" && k.limit === "minute";
  const shared = keys.filter(k => k.sameProject).length;
  const count = (x: GeminiKey["state"] | "resting") => keys.filter(k => (x === "resting" ? k.state === "used" && k.limit === "minute" : x === "used" ? k.state === "used" && k.limit !== "minute" : k.state === x)).length;
  const working = count("active") + count("ready");
  const active = keys.find(k => k.state === "active");

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);

  return (
    <div ref={box} className="relative min-w-0">
      <button type="button" onClick={() => { setOpen(v => !v); if (!keys.length) setAdding(true); }} aria-expanded={open} aria-haspopup="dialog"
        className={cn("h-9 pl-2.5 pr-2 rounded-lg border inline-flex items-center gap-2 text-sm transition-colors max-w-full",
          open ? "bg-slate-900 border-indigo-500/60" : "bg-slate-900/60 border-slate-700 hover:border-slate-500")}>
        <KeyRound className={cn("w-4 h-4 flex-shrink-0", !keys.length ? "text-slate-500" : working ? "text-emerald-300" : count("used") ? "text-sky-300" : "text-rose-300")} />
        {keys.length ? (
          <span className="text-slate-200 truncate">
            Gemini keys <span className="text-slate-500">·</span> <span className="tabular-nums">{keys.length}</span>
            {active && <span className="text-slate-400"> · using <span className="font-mono text-slate-100">#{active.n}</span></span>}
            {count("used") > 0 && <span className="text-sky-300"> · {count("used")} used up</span>}
            {count("refused") > 0 && <span className="text-rose-300"> · {count("refused")} not working</span>}
          </span>
        ) : <span className="text-slate-400">Add a Gemini key</span>}
        <ChevronDown className={cn("w-4 h-4 text-slate-500 flex-shrink-0 transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <div role="dialog" aria-label="Gemini keys"
          className="absolute left-0 top-full mt-2 z-30 w-[min(26rem,calc(100vw-2.5rem))] rounded-xl border border-slate-700 bg-slate-900 shadow-2xl shadow-black/50 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800 flex items-center gap-2">
            <p className="text-sm font-semibold text-white">Gemini keys</p>
            <span className="text-xs text-slate-500 tabular-nums">{keys.length} of {max}</span>
            <div className="ml-auto flex items-center gap-1.5 text-[11px]">
              {working > 0 && <span className="px-1.5 h-5 rounded bg-emerald-500/15 text-emerald-200 inline-flex items-center tabular-nums">{working} ready</span>}
              {count("resting") > 0 && <span className="px-1.5 h-5 rounded bg-amber-500/15 text-amber-200 inline-flex items-center tabular-nums">{count("resting")} resting</span>}
              {count("used") > 0 && <span className="px-1.5 h-5 rounded bg-sky-500/15 text-sky-200 inline-flex items-center tabular-nums">{count("used")} used up</span>}
              {count("refused") > 0 && <span className="px-1.5 h-5 rounded bg-rose-500/15 text-rose-200 inline-flex items-center tabular-nums">{count("refused")} not working</span>}
            </div>
          </div>
          {shared > 0 && (
            <div className="mx-4 mt-3 rounded-lg bg-amber-500/10 border border-amber-500/25 px-3 py-2 text-[12px] leading-snug text-amber-100 flex gap-2">
              <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-px text-amber-300" />
              <span><b>{shared} key{shared === 1 ? "" : "s"}</b> ran out without hearing a single song. Google counts the limit per <b>project</b>, not per key, so keys made in the same Google project share one limit. Make each key in a <b>new project</b> (AI Studio → Create API key → Create in new project), or with another Google account.</span>
            </div>
          )}

          {keys.length > 0 && (
            <ul className="max-h-80 overflow-y-auto overscroll-contain divide-y divide-slate-800">
              {keys.map(k => {
                const look = resting(k) ? { label: "Resting a minute", pill: "bg-amber-500/15 text-amber-200 border-amber-500/30", dot: "bg-amber-400" } : KEY_LOOK[k.state];
                return (
                  <li key={k.id} className={cn("px-4 py-2.5 flex items-center gap-3", k.state === "active" && "bg-emerald-500/[0.04]")}>
                    <span className="w-6 h-6 rounded-md bg-slate-800 text-slate-300 text-xs font-semibold tabular-nums inline-flex items-center justify-center flex-shrink-0">{k.n}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-sm text-slate-100">••••{k.last4}</span>
                        <span className={cn("h-5 px-1.5 rounded border text-[11px] font-semibold inline-flex items-center gap-1", look.pill)}>
                          <span className={cn("w-1.5 h-1.5 rounded-full", look.dot)} />{look.label}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5 truncate" title={k.why ?? undefined}>
                        {k.state === "used" && k.until ? <>Back by itself at <span className={resting(k) ? "text-amber-300" : "text-sky-300"}>{bdTime(k.until)}</span> · </> : null}
                        {k.sameProject ? <span className="text-amber-300/90">Same Google project as another key · </span> : null}
                        {k.state === "refused" ? <span className="text-rose-300/80">{k.why ?? "Google refused this key"}</span>
                          : <>{k.usedToday} song{k.usedToday === 1 ? "" : "s"} today{k.lastOkAt ? ` · last ${ago(k.lastOkAt)}` : ""}</>}
                      </p>
                      {k.state === "used" && k.limitText && (
                        <p className={cn("text-[11px] mt-0.5 line-clamp-2 break-words", /No free use/.test(k.limitText) ? "text-rose-300/90" : "text-slate-500")} title={k.limitText}>
                          Google: {k.limitText}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-0.5 flex-shrink-0">
                      {(k.state === "refused" || k.state === "used") && (
                        <button type="button" title="Check this key with Google again" aria-label={`Check key ${k.n} again`} disabled={busy === "key" + k.id} onClick={() => onCheckKey(k)}
                          className="h-8 w-8 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 inline-flex items-center justify-center disabled:opacity-40">
                          {busy === "key" + k.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                        </button>
                      )}
                      <button type="button" title="Remove this key" aria-label={`Remove key ${k.n}`} onClick={() => onRemoveKey(k)}
                        className="h-8 w-8 rounded-md text-slate-500 hover:text-rose-300 hover:bg-slate-800 inline-flex items-center justify-center">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {adding
            ? <KeyForm hasKey={keys.length > 0} onClose={() => setAdding(false)} onSave={async k => { if (await onKey(k)) setAdding(false); }} />
            : (
              <div className="px-4 py-3 border-t border-slate-800 flex items-center gap-3">
                <button type="button" disabled={keys.length >= max} onClick={() => setAdding(true)}
                  className="h-9 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap flex-shrink-0 disabled:opacity-40">
                  <Plus className="w-4 h-4" />Add a key
                </button>
                <p className="text-[11px] text-slate-500 leading-snug">{keys.length >= max ? `${max} keys at most. Remove one to add another.` : "Used from top to bottom. When one runs out, the next takes over at once."}</p>
              </div>
            )}
        </div>
      )}
    </div>
  );
}

function KeyForm({ hasKey, onClose, onSave }: { hasKey: boolean; onClose: () => void; onSave: (key: string) => Promise<void> }) {
  const [v, setV] = useState("");
  const [shown, setShown] = useState(false);
  const [saving, setSaving] = useState(false);
  return (
    <form className="border-t border-slate-800 px-4 py-3 bg-slate-950/40 space-y-2" onSubmit={async e => { e.preventDefault(); if (!v.trim()) return; setSaving(true); await onSave(v.trim()); setSaving(false); }}>
      <label htmlFor="gemini-key" className="text-xs font-semibold text-slate-300">{hasKey ? "Add another Gemini key" : "Gemini key"}</label>
      <div className="flex gap-2 flex-wrap sm:flex-nowrap">
        <div className="relative flex-1 min-w-0 basis-full sm:basis-auto">
          <input id="gemini-key" type={shown ? "text" : "password"} value={v} onChange={e => setV(e.target.value)} autoComplete="off" spellCheck={false} placeholder="Paste the key from Google AI Studio"
            className="h-10 w-full pl-3 pr-10 rounded-lg bg-slate-800 border border-slate-700 text-sm text-white font-mono placeholder:font-sans placeholder:text-slate-500 outline-none focus:border-indigo-500" />
          <button type="button" onClick={() => setShown(x => !x)} aria-label={shown ? "Hide key" : "Show key"} className="absolute right-1 top-1 h-8 w-8 rounded-md text-slate-400 hover:text-white inline-flex items-center justify-center">{shown ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button>
        </div>
        <button type="submit" disabled={saving || !v.trim()} className="h-10 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 flex-1 sm:flex-none disabled:opacity-40">
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}Test and save
        </button>
        <button type="button" onClick={onClose} className="h-10 px-3 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-sm font-semibold">Cancel</button>
      </div>
      <p className="text-[11px] text-slate-500">The key is checked with Google first, then saved encrypted. Only its last 4 characters are shown again. Get one at aistudio.google.com/apikey.</p>
    </form>
  );
}

/* ── One song's suggestion ──────────────────────────────────────────────────── */
function SuggestionCard({ s, lists, busy, playing, onPlay, onDecide, onRemove, onRetry, onAddTag, onPin }: {
  s: Suggestion; lists: Lists; busy: string | null; playing: boolean; onPlay: () => void;
  onDecide: (d: Decision, t?: Picked) => void; onRemove: () => void; onRetry: () => void; onAddTag: (t: Suggestion["newTags"][number]) => Promise<void>; onPin: () => void;
}) {
  const conf = s.confidence ?? 0;
  return (
    <div className={cn("bg-slate-800 border rounded-xl overflow-hidden", playing ? "border-indigo-500" : "border-slate-700")}>
      <div className="p-3 sm:p-4 flex gap-3">
        <button type="button" onClick={s.status === "done" ? onPlay : () => window.open(s.url, "_blank", "noopener")} aria-label={`Play ${s.title}`}
          className="relative w-24 sm:w-32 aspect-video rounded-lg overflow-hidden bg-slate-900 flex-shrink-0 group">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={s.thumb} alt="" loading="lazy" className="w-full h-full object-cover" />
          <span className="absolute inset-0 bg-black/30 group-hover:bg-black/50 flex items-center justify-center"><Play className="w-6 h-6 text-white" /></span>
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-white truncate" title={s.title}>{s.title}</p>
              <p className="text-xs text-slate-400 truncate">{s.channel}{s.channel && s.doneAt ? " · " : ""}{s.doneAt && <span className="text-slate-500">heard {ago(s.doneAt)}</span>}</p>
            </div>
            {s.trendingAt && <span title="Pinned as trending" className="h-6 px-2 rounded-md bg-pink-500/20 text-pink-200 text-xs font-semibold inline-flex items-center gap-1 flex-shrink-0"><Flame className="w-3 h-3" />Trending</span>}
            {s.status === "done" && <SureBadge c={conf} />}
            {s.status === "decided" && s.decision && <span className="h-6 px-2 rounded-md bg-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center flex-shrink-0">{s.decision === "take" ? "Took AI's" : s.decision === "merge" ? "Added AI's" : "Kept ours"}</span>}
          </div>
          {s.note && <p className="text-xs text-slate-300 mt-1.5 line-clamp-2">“{s.note}”</p>}
          {s.status === "failed" && <p className="text-xs text-rose-300 mt-1.5">{s.error || "Gemini could not listen to it."}</p>}
        </div>
      </div>

      {s.status !== "failed" && <div className="px-3 sm:px-4 pb-3"><Compare key={s.youtubeId} s={s} lists={lists} busy={busy} onDecide={onDecide} onRemove={onRemove} onPin={onPin} onRetry={s.status === "done" ? onRetry : undefined} /></div>}

      {s.newTags.length > 0 && s.status === "done" && (
        <div className="mx-3 sm:mx-4 mb-3 rounded-lg bg-amber-500/10 border border-amber-500/30 p-2.5">
          <p className="text-[11px] font-semibold text-amber-200 mb-1.5">AI thinks these tags are missing from your lists</p>
          <div className="space-y-1.5">
            {s.newTags.map(t => (
              <div key={t.kind + t.name} className="flex items-center gap-2 flex-wrap">
                <span className="text-sm text-white font-medium">{t.name}</span>
                <span className="text-[11px] text-amber-200/70">{t.kind === "event" ? "Event" : t.kind === "video" ? "Kind of video" : "Mood"}</span>
                {t.why && <span className="text-xs text-slate-400 basis-full sm:basis-auto sm:flex-1 min-w-0">{t.why}</span>}
                <button type="button" onClick={async () => { if (await askConfirm({ title: `Add “${t.name}” as a tag?`, message: "It becomes a tag for every studio. It is not put on this song by itself — use Edit on the pick for that.", confirmLabel: "Add tag" })) await onAddTag(t); }}
                  className="h-7 px-2.5 rounded-md bg-amber-500/20 hover:bg-amber-500/30 text-amber-100 text-xs font-semibold inline-flex items-center gap-1 ml-auto"><Plus className="w-3 h-3" />Add tag</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {s.status !== "done" && (
        <div className="border-t border-slate-700/70 px-3 sm:px-4 py-2.5 flex justify-end">
          <button type="button" onClick={onRetry} className="h-8 px-3 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5">
            {s.status === "failed" ? <><RefreshCw className="w-3.5 h-3.5" />Try again</> : <><RotateCcw className="w-3.5 h-3.5" />Ask the AI again</>}
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Every tag of one kind, laid out the way the pickers show them (Faisal 8-DEC-2026): for events, each event type opens
 * to its shots block by block, so the reviewer sees all the places a song could go. A search narrows it.
 */
function TagTree({ kind, list, groups, isOn, name, onPick, onClose }: {
  kind: "events" | "videos" | "moods" | "language"; list: Tag[]; groups: { id: string; name: string }[];
  isOn: (id: string) => boolean; name: (id: string) => string; onPick: (id: string) => void; onClose: () => void;
}) {
  const [find, setFind] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const w = find.trim().toLowerCase();
  const live = list.filter(t => !t.hidden);
  const chip = (t: Tag, label = t.name) => {
    const sel = isOn(t.id);
    return (
      <button key={t.id} type="button" aria-pressed={sel} onClick={() => onPick(t.id)}
        className={cn("min-h-8 px-2.5 py-1 rounded-md text-xs text-left inline-flex items-center gap-1.5 border transition-colors", sel ? "bg-indigo-500/25 border-indigo-400/70 text-white" : "bg-slate-800 border-slate-600 text-slate-200 hover:border-slate-400")}>
        {sel ? <Check className="w-3 h-3 text-indigo-300 flex-shrink-0" /> : <Plus className="w-3 h-3 opacity-60 flex-shrink-0" />}{label}
      </button>
    );
  };
  const events = live.filter(t => !t.parent);
  const shotsOf = (e: string) => live.filter(t => t.parent === e);
  const fits = (t: Tag) => !w || name(t.id).toLowerCase().includes(w);
  return (
    <div className="mt-1 rounded-lg border border-slate-600 bg-slate-900 p-2.5">
      <div className="flex items-center gap-2">
        <input value={find} onChange={e => setFind(e.target.value)} placeholder={kind === "events" ? "Search, or open an event type below" : "Search a tag"} aria-label="Search a tag to add"
          className="flex-1 min-w-0 h-9 px-3 rounded-md bg-slate-800 border border-slate-600 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
        <button type="button" onClick={onClose} className="h-9 px-3 rounded-md bg-slate-700 hover:bg-slate-600 text-xs font-semibold text-slate-100">Done</button>
      </div>
      {kind !== "events" ? (
        <div className="mt-2 flex flex-wrap gap-1.5">{live.filter(fits).map(t => chip(t))}</div>
      ) : (
        <div className="mt-2 max-h-[26rem] overflow-y-auto pr-1 space-y-1 scroll-pt-1">
          {events.map((e, i) => {
            const shots = shotsOf(e.id);
            const hits = w ? shots.filter(fits) : shots;
            if (w && !hits.length && !fits(e)) return null;
            const isOpen = !!w || open === e.id;
            const picked = shots.filter(t => isOn(t.id)).length + (isOn(e.id) ? 1 : 0);
            const head = !w && e.section && e.section !== events[i - 1]?.section ? (e.section === "wedding" ? "Wedding events" : "Other events") : null;
            return (
              <div key={e.id}>
                {head && <p className="px-1 pt-2 pb-1 text-[11px] font-semibold text-slate-500">{head}</p>}
                <button type="button" aria-expanded={isOpen}
                  onClick={ev => { const row = ev.currentTarget; const opening = open !== e.id; setOpen(opening ? e.id : null); if (opening) setTimeout(() => row.scrollIntoView({ block: "start", behavior: "smooth" }), 60); }}
                  className={cn("w-full min-h-9 px-2.5 rounded-md text-sm text-left flex items-center gap-2", isOpen ? "bg-slate-800 text-white" : "text-slate-200 hover:bg-slate-800/70")}>
                  <span className="flex-1 min-w-0 truncate font-medium">{e.name}</span>
                  {picked > 0 && <span className="h-5 px-1.5 rounded bg-indigo-500/30 text-indigo-100 text-[11px] font-semibold tabular-nums inline-flex items-center">{picked} on</span>}
                  <span className="text-[11px] text-slate-500 tabular-nums">{shots.length}</span>
                  <span className={cn("text-slate-500 transition-transform", isOpen && "rotate-90")} aria-hidden>›</span>
                </button>
                {isOpen && (
                  <div className="pl-2.5 pr-1 py-2 space-y-2 border-l border-slate-700 ml-2.5">
                    {(!w || fits(e)) && <div className="flex flex-wrap gap-1.5">{chip(e, `${e.name} (the whole event, no one shot)`)}</div>}
                    {groups.map(g => {
                      const inG = hits.filter(t => (t.group ?? "rituals") === g.id);
                      return inG.length ? (
                        <div key={g.id}>
                          <p className="text-[11px] font-semibold text-slate-500 mb-1">{g.name}</p>
                          <div className="flex flex-wrap gap-1.5">{inG.map(t => chip(t))}</div>
                        </div>
                      ) : null;
                    })}
                    {(() => { const rest = hits.filter(t => !groups.some(g => g.id === (t.group ?? "rituals"))); return rest.length ? <div className="flex flex-wrap gap-1.5">{rest.map(t => chip(t))}</div> : null; })()}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function SureBadge({ c }: { c: number }) {
  const cls = c >= 80 ? "bg-emerald-500/20 text-emerald-200" : c >= 50 ? "bg-sky-500/20 text-sky-200" : "bg-amber-500/20 text-amber-200";
  return <span className={cn("h-6 px-2 rounded-md text-xs font-semibold inline-flex items-center flex-shrink-0 tabular-nums", cls)} title="How sure the AI is overall">{c}% sure</span>;
}

/** One fact about the song (tempo, who sings): one choice, tapped again to take it away. */
function FactChoice({ label, opts, value, off, onPick }: { label: string; opts: readonly (readonly [string, string])[]; value?: string | null; off: boolean; onPick: (v: string | null) => void }) {
  return (
    <div role="group" aria-label={label} className="inline-flex items-center gap-1.5">
      <span className="text-xs text-slate-400">{label}</span>
      <span className="inline-flex p-0.5 rounded-md bg-slate-900 border border-slate-700">
        {opts.map(([id, name]) => (
          <button key={id} type="button" disabled={off} aria-pressed={value === id} onClick={() => onPick(value === id ? null : id)}
            className={cn("h-6 px-2 rounded text-xs font-medium", value === id ? "bg-indigo-500/40 text-white" : "text-slate-400 enabled:hover:text-white")}>{name}</button>
        ))}
      </span>
    </div>
  );
}

/**
 * Our tags now next to the AI's, kind by kind. Every tag can be tapped on or off (Faisal 6-DEC-2026): it starts with
 * the AI's sure tags on, the way "Take AI's" would save them; once something is changed, the main button saves exactly
 * what is on.
 */
function Compare({ s, lists, busy, onDecide, onRemove, onRetry, onPin, compact }: {
  s: Suggestion; lists: Lists; busy: string | null; onDecide: (d: Decision, t?: Picked) => void; onRemove?: () => void; /** Send the song back to the AI's line */ onRetry?: () => void;
  /** Pin as trending / take the pin off */ onPin?: () => void; compact?: boolean;
}) {
  // A shot is named with its event type ("Muslim wedding › Couple"): the same shot name sits under several of them.
  const name = (l: Tag[], id: string) => { const t = l.find(x => x.id === id); if (!t) return id; const p = t.parent ? l.find(x => x.id === t.parent) : null; return p ? `${p.name} › ${t.name}` : t.name; };
  /** Tags the team added by hand to this answer (not on the pick, not suggested by the AI) */
  const [extra, setExtra] = useState<Record<"events" | "videos" | "moods", string[]>>({ events: [], videos: [], moods: [] });
  const [adding, setAdding] = useState<"events" | "videos" | "moods" | null>(null);

  const sure = (l: Scored[]) => l.filter(x => x.c >= SURE).map(x => x.id);
  const start: Picked = { events: sure(s.ai.events), videos: sure(s.ai.videos), moods: sure(s.ai.moods), language: s.ai.language ?? s.now.language, tempo: s.ai.tempo ?? s.now.tempo ?? null, vocals: s.ai.vocals ?? s.now.vocals ?? null, year: s.ai.year ?? s.now.year ?? null };
  const [on, setOn] = useState<Picked>(start);
  const changed = JSON.stringify(on) !== JSON.stringify(start);
  const addTag = (k: "events" | "videos" | "moods", id: string) => {
    setExtra(p => (p[k].includes(id) ? p : { ...p, [k]: [...p[k], id] }));
    setOn(p => (p[k].includes(id) ? p : { ...p, [k]: [...p[k], id] }));
  };
  const done = s.status === "done";
  type Kind = "events" | "videos" | "moods" | "language";
  const rowsOf: { kind: Kind; label: string; l: Tag[]; now: string[]; ai: Scored[] }[] = [
    { kind: "events", label: "Events", l: lists.EVENTS, now: s.now.events, ai: s.ai.events },
    { kind: "videos", label: "Video", l: lists.VIDEOS, now: s.now.videos, ai: s.ai.videos },
    { kind: "moods", label: "Mood", l: lists.MOODS, now: s.now.moods, ai: s.ai.moods },
    { kind: "language", label: "Language", l: lists.LANGS, now: s.now.language ? [s.now.language] : [], ai: s.ai.language ? [{ id: s.ai.language, c: s.ai.languageC ?? 0 }] : [] },
  ];
  const isOn = (k: Kind, id: string) => (k === "language" ? on.language === id : on[k].includes(id));
  const flip = (k: Kind, id: string) => setOn(p => (k === "language"
    ? { ...p, language: p.language === id ? null : id }
    : { ...p, [k]: p[k].includes(id) ? p[k].filter(x => x !== id) : [...p[k], id] }));
  const count = on.events.length + on.videos.length + on.moods.length;

  function Chip({ k, id, label, pct, note }: { k: Kind; id: string; label: string; pct?: number; note: string }) {
    const sel = isOn(k, id);
    if (!done) return <span className="h-7 px-2 rounded-md text-xs inline-flex items-center gap-1 bg-slate-700 text-slate-200">{label}{pct !== undefined && <span className="tabular-nums opacity-60">{pct}%</span>}</span>;
    return (
      <button type="button" aria-pressed={sel} onClick={() => flip(k, id)} title={`${note} — tap to ${sel ? "leave it off" : "put it on"}`}
        className={cn("h-7 px-2 rounded-md text-xs inline-flex items-center gap-1 border transition-colors",
          sel ? "bg-indigo-500/25 border-indigo-400/70 text-white" : "bg-transparent border-slate-600 border-dashed text-slate-400 hover:text-slate-200 hover:border-slate-400")}>
        {sel ? <Check className="w-3 h-3 text-indigo-300" /> : <Plus className="w-3 h-3 opacity-60" />}{label}{pct !== undefined && <span className="tabular-nums opacity-60">{pct}%</span>}
      </button>
    );
  }

  return (
    <div className={cn(compact ? "space-y-3" : "rounded-lg border border-slate-700/70 overflow-hidden")}>
      {compact && <p className="text-sm font-semibold text-white truncate">{s.title} {s.confidence !== null && <span className="ml-1 align-middle"><SureBadge c={s.confidence} /></span>}</p>}
      {done && <p className={cn("text-[11px] text-slate-400", compact ? "" : "px-3 pt-2")}>Tap any tag to put it on or leave it off, or add another with <b className="text-slate-200">Other tag</b>. <span className="text-indigo-300">Ticked</span> tags are saved.</p>}
      <div className={cn(!compact && "divide-y divide-slate-700/70")}>
        <div className={cn("grid grid-cols-2 sm:grid-cols-[5.5rem_1fr_1fr] gap-3 px-3 py-1.5 text-[11px] font-semibold text-slate-500", compact ? "sm:grid-cols-[4.5rem_1fr_1fr] px-0" : "bg-slate-900/40")}>
          <span className="hidden sm:block" /><span>Now</span><span>AI suggests</span>
        </div>
        {rowsOf.map(r => (
          <div key={r.label} className={cn("grid grid-cols-2 sm:grid-cols-[5.5rem_1fr_1fr] gap-x-3 gap-y-1 px-3 py-2", compact && "sm:grid-cols-[4.5rem_1fr_1fr] px-0 py-1.5")}>
            <span className="col-span-2 sm:col-span-1 text-[11px] font-semibold text-slate-400 sm:pt-1">{r.label}</span>
            <div className="flex flex-wrap gap-1 items-center">
              {r.now.length ? r.now.map(id => <Chip key={id} k={r.kind} id={id} label={name(r.l, id)} note="On the pick now" />) : <span className="text-xs text-slate-600">none</span>}
            </div>
            <div className="flex flex-wrap gap-1 items-center">
              {r.kind !== "language" && extra[r.kind].map(id => <Chip key={"x" + id} k={r.kind} id={id} label={name(r.l, id)} note="Added by you" />)}
              {done && r.kind !== "language" && r.l.some(t => !t.hidden) && (r.kind !== "videos" || r.now.length + r.ai.length > 0) && (
                <button type="button" onClick={() => setAdding(adding === r.kind ? null : r.kind as "events" | "videos" | "moods")} aria-expanded={adding === r.kind}
                  className="h-7 px-2 rounded-md text-xs font-semibold inline-flex items-center gap-1 bg-slate-700 hover:bg-slate-600 text-slate-100"><Plus className="w-3 h-3" />Other tag</button>
              )}
              {r.ai.length ? r.ai.map(x => <Chip key={x.id} k={r.kind} id={x.id} label={name(r.l, x.id)} pct={x.c} note={x.c < SURE ? "The AI is not sure" : r.now.includes(x.id) ? "Same as now" : "Not on the pick yet"} />) : <span className="text-xs text-slate-600">none</span>}
            </div>
            {/* The whole list of tags, across the full width under the row */}
            {r.kind !== "language" && adding === r.kind && (
              <div className="col-span-2 sm:col-span-3"><TagTree kind={r.kind} list={r.l} groups={lists.GROUPS ?? []} isOn={id => isOn(r.kind, id)} name={id => name(r.l, id)}
                  onPick={id => { const k = r.kind as "events" | "videos" | "moods"; if (r.now.includes(id) || r.ai.some(x => x.id === id) || extra[k].includes(id)) flip(k, id); else addTag(k, id); }}
                  onClose={() => setAdding(null)} /></div>
            )}
          </div>
        ))}
        {/* What the Music Library filters by, besides mood and language */}
        <div className={cn("grid sm:grid-cols-[5.5rem_1fr] gap-x-3 gap-y-1 px-3 py-2", compact && "sm:grid-cols-[4.5rem_1fr] px-0 py-1.5")}>
          <span className="text-[11px] font-semibold text-slate-400 sm:pt-2">Filters</span>
          <div className="flex flex-wrap gap-x-4 gap-y-2 items-center">
            <FactChoice label="Tempo" opts={TEMPO} value={on.tempo} off={!done} onPick={v => setOn(p => ({ ...p, tempo: v }))} />
            <FactChoice label="Voice" opts={VOICE} value={on.vocals} off={!done} onPick={v => setOn(p => ({ ...p, vocals: v }))} />
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-400">Year
              <input type="number" inputMode="numeric" min={1930} max={2100} disabled={!done} value={on.year ?? ""} placeholder="—" onChange={e => setOn(p => ({ ...p, year: e.target.value ? Number(e.target.value) : null }))}
                className="h-7 w-[4.5rem] px-2 rounded-md bg-slate-900 border border-slate-700 text-xs text-white tabular-nums outline-none focus:border-indigo-500 disabled:opacity-70" />
            </label>
          </div>
        </div>
      </div>
      {done && (
        <div className={cn("space-y-2", compact ? "pt-1" : "px-3 py-2.5 bg-slate-900/40")}>
          <div className="grid grid-cols-3 gap-2">
            {changed ? (
              <button type="button" title="Save exactly the ticked tags" disabled={!!busy || count === 0} onClick={() => onDecide("pick", on)}
                className="h-10 sm:h-9 px-2 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-50 bg-indigo-600 hover:bg-indigo-700 text-white">
                {busy === s.youtubeId + "pick" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}Save ticked
              </button>
            ) : (
              <button type="button" title="Use the AI's sure tags instead of ours" disabled={!!busy} onClick={() => onDecide("take")}
                className="h-10 sm:h-9 px-2 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-50 bg-indigo-600 hover:bg-indigo-700 text-white">
                {busy === s.youtubeId + "take" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}Take AI&apos;s
              </button>
            )}
            {([["merge", "Add AI's", "Keep ours and add the AI's sure tags"], ["keep", "Keep ours", "Leave the pick as it is"]] as const).map(([d, label, title]) => (
              <button key={d} type="button" title={title} disabled={!!busy} onClick={() => onDecide(d)}
                className="h-10 sm:h-9 px-2 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-50 bg-slate-700 hover:bg-slate-600 text-slate-100">
                {busy === s.youtubeId + d ? <Loader2 className="w-4 h-4 animate-spin" /> : d === "merge" ? <Plus className="w-4 h-4 hidden min-[400px]:block" /> : <X className="w-4 h-4 hidden min-[400px]:block" />}{label}
              </button>
            ))}
          </div>
          <div className="flex items-center justify-between gap-2">
            {changed ? <button type="button" onClick={() => setOn(start)} className="text-xs text-slate-400 hover:text-white inline-flex items-center gap-1"><RotateCcw className="w-3 h-3" />Back to the AI&apos;s choice</button> : <span />}
            <span className="flex-1" />
            {onPin && (
              <button type="button" onClick={onPin} disabled={!!busy} aria-pressed={!!s.trendingAt}
                title={s.trendingAt ? "Pinned as trending: shown first under New & Trending. Click to take the pin off." : "Pin as trending: shows this song first under New & Trending in every studio"}
                className={cn("h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50", s.trendingAt ? "bg-pink-500/20 text-pink-200 hover:bg-pink-500/30" : "text-slate-200 hover:bg-slate-700")}>
                {busy === s.youtubeId + "pin" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Flame className="w-3.5 h-3.5" />}{s.trendingAt ? "Trending" : "Pin"}
              </button>
            )}
            {onRetry && (
              <button type="button" onClick={onRetry} disabled={!!busy} title="Throw this answer away and let the AI listen to the song again"
                className="h-8 px-2.5 rounded-lg text-xs font-semibold text-slate-200 hover:bg-slate-700 inline-flex items-center gap-1.5 disabled:opacity-50"><RotateCcw className="w-3.5 h-3.5" />Ask the AI again</button>
            )}
            {onRemove && (
              <button type="button" onClick={onRemove} disabled={!!busy} className="h-8 px-2.5 rounded-lg text-xs font-semibold text-rose-300 hover:bg-rose-500/15 inline-flex items-center gap-1.5 disabled:opacity-50">
                {busy === s.youtubeId + "remove" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}Remove song
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
