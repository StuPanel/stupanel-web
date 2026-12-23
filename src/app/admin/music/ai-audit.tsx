"use client";

/**
 * AI audit of StuPanel's picks (Faisal 6-DEC-2026). Gemini listens to each pick and suggests tags from our own lists;
 * nothing changes on a pick until the team presses Take AI's / Add AI's / Keep ours here.
 * The top card shows how the line is going. The Gemini keys and the songs a day are in Settings → Music.
 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal, flushSync } from "react-dom";
import { AlertTriangle, Bot, Check, CheckCheck, Flame, Headphones, KeyRound, ListPlus, Loader2, Pause, Play, Plus, RefreshCw, RotateCcw, Save, Search, Trash2, X } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { API_URL as API } from "@/lib/api";
import { askConfirm, notify } from "@/components/feedback";
import { ago, type AiStatus } from "./ai-keys";
import { FilterBar, NO_FILTERS, TEMPO, VOICE, type Facets, type Filters } from "./filter-bar";
import { ReviewPlayer, type ReviewSong } from "./review-player";

const authH = () => ({ "Content-Type": "application/json", Authorization: `Bearer ${sessionStorage.getItem("admin_token") ?? ""}` });
/** Computers (the player is a bar at the bottom); phones and tablets get full screens. */
const WIDE = "(min-width: 1024px)";
const useWide = () => useSyncExternalStore(cb => { const m = window.matchMedia(WIDE); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); }, () => window.matchMedia(WIDE).matches, () => true);

type Tag = { id: string; name: string; also?: string[]; parent?: string | null; hidden?: boolean; /** A shot: the block it is listed in */ group?: string | null; /** An event type: wedding | other */ section?: string };
type Scored = { id: string; c: number };
/** What a song is like, apart from where it fits: the Music Library filters by these. */
type Facts = { tempo?: string | null; vocals?: string | null; year?: number | null };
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
          keepLabel="Next" onKeep={id => setPlaying(nextAfter(id))} removeLabel="" undo={null} onUndo={() => undefined} note={playingRow.note}
          side={<Compare key={playingRow.youtubeId} s={playingRow} lists={lists} busy={busy} onDecide={(d, t) => void decide(playingRow, d, t)} onRemove={() => void removeSong(playingRow)} onPin={() => void pin(playingRow)} onRetry={() => void retry(playingRow)} compact />} />
      )}
    </div>
  );
}

/* ── The card at the top: how the line is going, and the key ─────────────────── */
function StatusCard({ st, busy, onAct }: {
  st: AiStatus; busy: string | null; onAct: (what: "run" | "pause" | "older") => void;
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
          <span className="min-w-0">{st.problem.text}{keyBad && " Press Run now to check the key again, or put a new key in Settings, Music — songs wait in the line and nothing is lost."} <span className="opacity-60">({ago(st.problem.at)})</span></span>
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
        <Link href="/admin/settings/music" className="h-9 px-3 rounded-lg border border-slate-600 text-slate-200 hover:bg-slate-700 text-xs font-semibold inline-flex items-center gap-1.5">
          <KeyRound className="w-3.5 h-3.5" />{st.key.set ? `${st.keys?.length ?? 1} Gemini key${(st.keys?.length ?? 1) === 1 ? "" : "s"}, up to ${st.dailyLimit} songs a day` : "Add a Gemini key"}
        </Link>
        {st.olderPicks > 0 && (
          <button type="button" disabled={busy === "older"} onClick={() => onAct("older")} className="sm:ml-auto h-8 px-3 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50">
            {busy === "older" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ListPlus className="w-3.5 h-3.5" />}Add {st.olderPicks} older pick{st.olderPicks === 1 ? "" : "s"} to the line
          </button>
        )}
      </div>
    </div>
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

      {/* While it plays, its tags are in the player: two copies side by side would not agree with each other. */}
      {playing ? <p className="px-3 sm:px-4 pb-3 text-xs text-indigo-300 inline-flex items-center gap-1.5"><Headphones className="w-3.5 h-3.5" />You are checking this song in the player.</p>
        : s.status !== "failed" && <div className="px-3 sm:px-4 pb-3"><Compare key={s.youtubeId} s={s} lists={lists} busy={busy} onDecide={onDecide} onRemove={onRemove} onPin={onPin} onRetry={s.status === "done" ? onRetry : undefined} /></div>}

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

/** Phones: the tags to add from get the whole screen, over the player (in the page they had a finger's width of room). */
function TagSheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return createPortal(
    <div className="fixed inset-0 z-[70] bg-slate-950 flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]" role="dialog" aria-modal="true" aria-label={title} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-800">
        <p className="flex-1 text-base font-bold text-white">{title}</p>
        <button type="button" onClick={onClose} className="h-10 px-4 rounded-lg bg-indigo-600 text-white text-sm font-semibold inline-flex items-center gap-1.5"><Check className="w-4 h-4" />Done</button>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4">{children}</div>
    </div>, document.body);
}

/**
 * Every tag of one kind to add from. For events: the event types on the left and the open one's shots, block by block,
 * on the right (on a phone the shots open under their event type). A search shows every match with its event type.
 */
function TagTree({ kind, list, groups, isOn, onPick, sheet }: {
  kind: "events" | "videos" | "moods" | "language"; list: Tag[]; groups: { id: string; name: string }[];
  isOn: (id: string) => boolean; onPick: (id: string) => void; /** On its own screen (phones): it scrolls with the screen */ sheet: boolean;
}) {
  const live = list.filter(t => !t.hidden);
  const events = live.filter(t => !t.parent);
  const shotsOf = (e: string) => live.filter(t => t.parent === e);
  const picked = (e: Tag) => shotsOf(e.id).filter(t => isOn(t.id)).length + (isOn(e.id) ? 1 : 0);
  const [find, setFind] = useState("");
  // The wide layout always has one event type open: the first that already has a tag on.
  const [wide, setWide] = useState<string | null>(() => (events.find(e => picked(e) > 0) ?? events[0])?.id ?? null);
  const [open, setOpen] = useState<string | null>(null);
  const w = find.trim().toLowerCase();
  const fits = (t: Tag, parent?: Tag) => [`${parent ? `${parent.name} ` : ""}${t.name}`, ...(t.also ?? [])].some(n => n.toLowerCase().includes(w));

  const chip = (t: Tag, label = t.name) => {
    const sel = isOn(t.id);
    return (
      <button key={t.id} type="button" aria-pressed={sel} onClick={() => onPick(t.id)}
        className={cn("min-h-9 @xl:min-h-8 px-2.5 py-1 rounded-md text-[13px] @xl:text-xs text-left inline-flex items-center gap-1.5 border transition-colors", sel ? "bg-indigo-500/25 border-indigo-400/70 text-white" : "bg-slate-800 border-slate-600 text-slate-200 hover:border-slate-400")}>
        {sel ? <Check className="w-3 h-3 text-indigo-300 flex-shrink-0" /> : <Plus className="w-3 h-3 opacity-60 flex-shrink-0" />}{label}
      </button>
    );
  };
  /** An event type's shots, block by block */
  const shots = (e: Tag) => {
    const all = shotsOf(e.id);
    const blocks = [...groups.map(g => ({ id: g.id, name: g.name, tags: all.filter(t => (t.group ?? "rituals") === g.id) })), { id: "rest", name: "More", tags: all.filter(t => !groups.some(g => g.id === (t.group ?? "rituals"))) }].filter(b => b.tags.length);
    return (
      <div className="space-y-2.5">
        {blocks.map(b => (
          <div key={b.id}>
            <p className="text-[11px] font-semibold text-slate-400 mb-1">{b.name}</p>
            <div className="flex flex-wrap gap-1.5">{b.tags.map(t => chip(t))}</div>
          </div>
        ))}
        <div>
          <p className="text-[11px] font-semibold text-slate-400 mb-1">No one shot</p>
          <div className="flex flex-wrap gap-1.5">{chip(e, `Whole event: ${e.name}`)}</div>
        </div>
      </div>
    );
  };
  const wideEvent = events.find(e => e.id === wide);
  const hits = w ? events.map(e => ({ e, tags: [...(fits(e) ? [e] : []), ...shotsOf(e.id).filter(t => fits(t, e))] })).filter(x => x.tags.length) : [];

  return (
    <div data-picker className={cn("@container", !sheet && "rounded-lg border border-indigo-400/40 bg-slate-900 p-2.5")}>
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input value={find} onChange={e => setFind(e.target.value)} placeholder={kind === "events" ? "Search every event and shot" : "Search a tag"} aria-label="Search a tag to add"
            className="w-full h-9 pl-8 pr-3 rounded-md bg-slate-800 border border-slate-600 text-base sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-400" />
        </div>
      {kind !== "events" ? (
        <div className="mt-2.5 flex flex-wrap gap-1.5">{live.filter(t => !w || fits(t)).map(t => chip(t))}</div>
      ) : w ? (
        <div className={cn("mt-2.5 space-y-2.5", !sheet && "max-h-72 overflow-y-auto overscroll-contain pr-1")}>
          {!hits.length && <p className="text-xs text-slate-400 py-3 text-center">No tag with that name.</p>}
          {hits.map(({ e, tags }) => (
            <div key={e.id}>
              <p className="text-[11px] font-semibold text-slate-400 mb-1">{e.name}</p>
              <div className="flex flex-wrap gap-1.5">{tags.map(t => chip(t, t.id === e.id ? "Whole event" : t.name))}</div>
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-2.5 @xl:grid @xl:grid-cols-[13rem_1fr] @xl:gap-3">
          <div className="@xl:max-h-72 @xl:overflow-y-auto overscroll-contain @xl:pr-1 space-y-0.5 @xl:border-r border-slate-700">
            {events.map((e, i) => {
              const n = picked(e);
              const isOpen = open === e.id, isWide = wide === e.id;
              const head = e.section && e.section !== events[i - 1]?.section ? (e.section === "wedding" ? "Wedding events" : "Other events") : null;
              return (
                <div key={e.id}>
                  {head && <p className={cn("px-2 pb-1 text-[11px] font-semibold text-slate-500", i > 0 && "pt-2")}>{head}</p>}
                  <button type="button" aria-expanded={isOpen || isWide}
                    onClick={ev => {
                      // Closing the one above would move this row away from the finger: keep it where it was tapped.
                      const row = ev.currentTarget, was = row.getBoundingClientRect().top;
                      flushSync(() => { setWide(e.id); setOpen(isOpen ? null : e.id); });
                      let box = row.parentElement;
                      while (box && !(box.scrollHeight > box.clientHeight && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
                      if (box) box.scrollTop += row.getBoundingClientRect().top - was;
                    }}
                    className={cn("w-full min-h-10 @xl:min-h-8 px-2 rounded-md text-sm @xl:text-[13px] text-left flex items-center gap-2 text-slate-200 hover:bg-slate-800", isOpen && "bg-slate-800 text-white", isWide ? "@xl:bg-indigo-500/20 @xl:text-white" : "@xl:bg-transparent @xl:hover:bg-slate-800")}>
                    <span className="flex-1 min-w-0 truncate font-medium">{e.name}</span>
                    {n > 0 && <span className="h-5 px-1.5 rounded bg-indigo-500/30 text-indigo-100 text-[11px] font-semibold tabular-nums inline-flex items-center">{n} on</span>}
                    <span className={cn("@xl:hidden text-slate-500 transition-transform", isOpen && "rotate-90")} aria-hidden>›</span>
                  </button>
                  {isOpen && <div className="@xl:hidden px-2 py-2.5">{shots(e)}</div>}
                </div>
              );
            })}
          </div>
          <div className="hidden @xl:block max-h-72 overflow-y-auto overscroll-contain pr-1">
            {wideEvent && <><p className="text-sm font-semibold text-white mb-2">{wideEvent.name}</p>{shots(wideEvent)}</>}
          </div>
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
            className={cn("h-7 px-2 rounded text-xs font-medium", value === id ? "bg-indigo-500/40 text-white" : "text-slate-400 enabled:hover:text-white")}>{name}</button>
        ))}
      </span>
    </div>
  );
}

/**
 * The song's tags to check, grouped by event (Faisal 23-DEC-2026: one long list left half the panel empty and the list
 * jumped to the top on every tap). Every tag, the song's own and the AI's, is there once: ticked = saved. It starts with
 * the AI's sure tags on, the way "Take AI's" would save them; once something is changed, the main button saves exactly
 * what is on. A tag the song already has says "now". What is listed never depends on what is ticked, so nothing moves.
 */
function Compare({ s, lists, busy, onDecide, onRemove, onRetry, onPin, compact }: {
  s: Suggestion; lists: Lists; busy: string | null; onDecide: (d: Decision, t?: Picked) => void; onRemove?: () => void; /** Send the song back to the AI's line */ onRetry?: () => void;
  /** Pin as trending / take the pin off */ onPin?: () => void; /** Inside the player: the main buttons stay in sight */ compact?: boolean;
}) {
  type Multi = "events" | "videos" | "moods";
  type Kind = Multi | "language";
  /** Tags the team added by hand to this answer (not on the pick, not suggested by the AI) */
  const [extra, setExtra] = useState<Record<Multi, string[]>>({ events: [], videos: [], moods: [] });
  const [adding, setAdding] = useState<Multi | null>(null);
  const wideScreen = useWide();

  const sure = (l: Scored[]) => l.filter(x => x.c >= SURE).map(x => x.id);
  const start: Picked = { events: sure(s.ai.events), videos: sure(s.ai.videos), moods: sure(s.ai.moods), language: s.ai.language ?? s.now.language, tempo: s.ai.tempo ?? s.now.tempo ?? null, vocals: s.ai.vocals ?? s.now.vocals ?? null, year: s.ai.year ?? s.now.year ?? null };
  const [on, setOn] = useState<Picked>(start);
  // The same tags put back in another order are not a change.
  const same = (a: string[], b: string[]) => a.length === b.length && a.every(x => b.includes(x));
  const changed = !same(on.events, start.events) || !same(on.videos, start.videos) || !same(on.moods, start.moods) || on.language !== start.language || on.tempo !== start.tempo || on.vocals !== start.vocals || on.year !== start.year;
  const done = s.status === "done";
  const nowOf: Record<Kind, string[]> = { events: s.now.events, videos: s.now.videos, moods: s.now.moods, language: s.now.language ? [s.now.language] : [] };
  const aiOf: Record<Kind, Scored[]> = { events: s.ai.events, videos: s.ai.videos, moods: s.ai.moods, language: s.ai.language ? [{ id: s.ai.language, c: s.ai.languageC ?? 0 }] : [] };
  const listOf: Record<Kind, Tag[]> = { events: lists.EVENTS, videos: lists.VIDEOS, moods: lists.MOODS, language: lists.LANGS };
  /** Every tag to show for a kind, each once: the AI's, the song's own, then the ones added by hand */
  const idsOf = (k: Kind) => [...new Set([...aiOf[k].map(x => x.id), ...nowOf[k], ...(k === "language" ? [] : extra[k])])];

  const isOn = (k: Kind, id: string) => (!done ? nowOf[k].includes(id) : k === "language" ? on.language === id : on[k].includes(id));
  const flip = (k: Kind, id: string) => setOn(p => (k === "language"
    ? { ...p, language: p.language === id ? null : id }
    : { ...p, [k]: p[k].includes(id) ? p[k].filter(x => x !== id) : [...p[k], id] }));
  const add = (k: Multi, id: string) => {
    if (!idsOf(k).includes(id)) setExtra(p => ({ ...p, [k]: [...p[k], id] }));
    flip(k, id);
  };
  const count = on.events.length + on.videos.length + on.moods.length;

  // Plain functions, not components: a component made in here would be a new one on every tap, and React would throw
  // away and rebuild every tag (that is what made the panel jump to the top).
  const chip = (k: Kind, id: string, label = listOf[k].find(x => x.id === id)?.name ?? id) => {
    const sel = isOn(k, id), ai = aiOf[k].find(x => x.id === id), had = nowOf[k].includes(id);
    const inside = <>
      {sel ? <Check className="w-3 h-3 text-indigo-300 flex-shrink-0" /> : <Plus className="w-3 h-3 opacity-60 flex-shrink-0" />}<span className="truncate">{label}</span>
      {ai && <span className="tabular-nums text-[11px] opacity-60">{ai.c}%</span>}
      {done && had && <span className="text-[10px] font-semibold text-emerald-300">now</span>}
    </>;
    const look = cn("h-9 sm:h-8 max-w-full px-2 rounded-md text-xs inline-flex items-center gap-1 border", sel ? "bg-indigo-500/25 border-indigo-400/70 text-white" : "bg-transparent border-slate-600 border-dashed text-slate-400");
    if (!done) return <span key={id} className={look} title={sel ? "On the song" : "The AI suggested it, not on the song"}>{inside}</span>;
    const note = !ai ? (had ? "On the song now, the AI did not suggest it" : "Added by you") : ai.c < SURE ? "The AI is not sure" : had ? "On the song now" : "Not on the song yet";
    return <button key={id} type="button" aria-pressed={sel} onClick={() => flip(k, id)} title={`${note}. Click to ${sel ? "leave it off" : "put it on"}.`} className={cn(look, "transition-colors", !sel && "hover:text-slate-200 hover:border-slate-400")}>{inside}</button>;
  };

  // The events the tags sit under, in the lists' own order; "Couple" under Reception and "Couple" under Akdh are two tags.
  const place = new Map(lists.EVENTS.map((t, i) => [t.id, i]));
  const tagOf = (id: string) => lists.EVENTS.find(t => t.id === id);
  const eventIds = idsOf("events").sort((a, b) => (place.get(a) ?? 9999) - (place.get(b) ?? 9999));
  const homes = [...new Set(eventIds.map(id => tagOf(id)?.parent ?? id))].sort((a, b) => (place.get(a) ?? 9999) - (place.get(b) ?? 9999))
    .map(id => ({ id, name: tagOf(id)?.name ?? id, tags: eventIds.filter(x => (tagOf(x)?.parent ?? x) === id) }));
  const flipAll = (ids: string[], put: boolean) => setOn(p => ({ ...p, events: put ? [...new Set([...p.events, ...ids])] : p.events.filter(x => !ids.includes(x)) }));

  const other = (k: Multi) => done && listOf[k].some(t => !t.hidden) && (
    <button type="button" onClick={() => setAdding(adding === k ? null : k)} aria-expanded={adding === k}
      className={cn("rounded-md text-xs font-semibold inline-flex items-center gap-1 flex-shrink-0", k === "events" ? "h-8 px-2.5" : "h-7 sm:h-6 px-2", adding === k ? "bg-white text-slate-900" : "bg-slate-700 hover:bg-slate-600 text-slate-100")}>{adding === k ? <><X className="w-3 h-3" />Close the list</> : <><Plus className="w-3 h-3" />Other tag</>}</button>
  );
  const tree = (k: Multi) => {
    if (adding !== k) return null;
    const t = <TagTree kind={k} list={listOf[k]} groups={lists.GROUPS ?? []} isOn={id => isOn(k, id)} onPick={id => add(k, id)} sheet={!wideScreen} />;
    return wideScreen ? t : <TagSheet title={`${k === "events" ? "Events" : k === "moods" ? "Moods" : "Kinds of video"}: ${on[k].length} on`} onClose={() => setAdding(null)}>{t}</TagSheet>;
  };
  const box = "rounded-lg bg-slate-900/50 border border-slate-700/60 p-2.5 min-w-0";
  const tool = "h-8 px-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50";
  const main = "h-11 sm:h-9 px-2 sm:px-4 rounded-lg text-[13px] sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-50";

  return (
    <div className={cn("@container", compact ? "" : "rounded-lg border border-slate-700/70 overflow-hidden")}>
      <div className={cn("space-y-2.5", !compact && "p-2.5 sm:p-3")}>
        {(compact || done) && (
          <div className="flex items-center gap-x-1 gap-y-1.5 flex-wrap">
            {compact && s.confidence !== null && <SureBadge c={s.confidence} />}
            <span className="hidden @2xl:block flex-1 min-w-0 truncate text-xs text-slate-400 px-1" >Ticked tags are saved. <span className="text-emerald-300 font-semibold">now</span> = already on the song.</span>
            <span className="flex-1 @2xl:hidden" />
            {onPin && done && (
              <button type="button" onClick={onPin} disabled={!!busy} aria-pressed={!!s.trendingAt}
                title={s.trendingAt ? "Pinned as trending: shown first under New & Trending. Click to take the pin off." : "Pin as trending: shows this song first under New & Trending in every studio"}
                className={cn(tool, s.trendingAt ? "bg-pink-500/20 text-pink-200 hover:bg-pink-500/30" : "text-slate-200 hover:bg-slate-700")}>
                {busy === s.youtubeId + "pin" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Flame className="w-3.5 h-3.5" />}{s.trendingAt ? "Trending" : "Pin"}
              </button>
            )}
            {onRetry && done && <button type="button" onClick={onRetry} disabled={!!busy} title="Throw this answer away and let the AI listen to the song again" className={cn(tool, "text-slate-200 hover:bg-slate-700")}><RotateCcw className="w-3.5 h-3.5" />Ask again</button>}
            {onRemove && done && <button type="button" onClick={onRemove} disabled={!!busy} title="Remove this song from StuPanel's picks" className={cn(tool, "text-rose-300 hover:bg-rose-500/15")}>{busy === s.youtubeId + "remove" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}Remove</button>}
          </div>
        )}

        {/* Where it fits: one box per event */}
        <div className="flex items-center gap-2 min-h-8">
          <p className="text-sm font-semibold text-white">Events</p>
          {done && <span className="text-xs text-slate-400 tabular-nums whitespace-nowrap">{on.events.length} of {eventIds.length}<span className="hidden @[19rem]:inline"> ticked</span></span>}
          <span className="flex-1" />
          {done && <button type="button" onClick={() => setOn(start)} title="Back to the AI's choice" aria-label="Back to the AI's choice" aria-hidden={!changed} tabIndex={changed ? 0 : -1} className={cn(tool, "text-slate-300 hover:bg-slate-700 hover:text-white", !changed && "invisible")}><RotateCcw className="w-3.5 h-3.5" /><span className="hidden @md:inline">AI&apos;s choice</span></button>}
          {other("events")}
        </div>
        {tree("events")}
        {homes.length ? (
          <div className="grid gap-2 @xl:grid-cols-2 @4xl:grid-cols-3">
            {homes.map(h => {
              const n = h.tags.filter(id => isOn("events", id)).length;
              return (
                <div key={h.id} className={box}>
                  <div className="flex items-center gap-2 mb-1.5">
                    <p className={cn("text-xs font-semibold truncate flex-1", n ? "text-slate-100" : "text-slate-500")}>{h.name}</p>
                    {done && h.tags.length > 1 && <button type="button" onClick={() => flipAll(h.tags, n === 0)} aria-label={`${n ? "Leave off" : "Put on"} every ${h.name} tag`} className="h-6 px-1.5 -my-1 rounded text-[11px] font-semibold text-slate-400 hover:text-white hover:bg-slate-700">{n ? "All off" : "All on"}</button>}
                  </div>
                  <div className="flex flex-wrap gap-1.5">{h.tags.map(id => chip("events", id, id === h.id && tagOf(id) ? "Whole event" : undefined))}</div>
                </div>
              );
            })}
          </div>
        ) : <p className={cn(box, "text-xs text-slate-400")}>No event yet.{done && " Add one with Other tag."}</p>}
        {idsOf("videos").length > 0 && <div className={box}><p className="text-xs font-semibold text-slate-300 mb-1.5">Kind of video</p><div className="flex flex-wrap gap-1.5">{idsOf("videos").map(id => chip("videos", id))}</div></div>}

        {/* What it is like: the Music Library filters by these */}
        <div className="grid gap-2 @xl:grid-cols-2 @5xl:grid-cols-[1fr_auto_auto]">
          <div className={box}>
            <div className="flex items-center gap-2 mb-1.5"><p className="text-xs font-semibold text-slate-300 flex-1">Mood</p><span className="-my-1">{other("moods")}</span></div>
            <div className="flex flex-wrap gap-1.5">{idsOf("moods").length ? idsOf("moods").map(id => chip("moods", id)) : <span className="text-xs text-slate-500">none</span>}</div>
          </div>
          <div className={box}>
            <p className="text-xs font-semibold text-slate-300 mb-1.5">Language</p>
            <div className="flex flex-wrap gap-1.5">{idsOf("language").length ? idsOf("language").map(id => chip("language", id)) : <span className="text-xs text-slate-500">none</span>}</div>
          </div>
          <div className={cn(box, "@xl:col-span-2 @5xl:col-span-1 flex flex-wrap gap-x-4 gap-y-2 items-center")}>
            <FactChoice label="Tempo" opts={TEMPO} value={on.tempo} off={!done} onPick={v => setOn(p => ({ ...p, tempo: v }))} />
            <FactChoice label="Voice" opts={VOICE} value={on.vocals} off={!done} onPick={v => setOn(p => ({ ...p, vocals: v }))} />
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-400">Year
              <input type="number" inputMode="numeric" min={1930} max={2100} disabled={!done} value={on.year ?? ""} placeholder="—" onChange={e => setOn(p => ({ ...p, year: e.target.value ? Number(e.target.value) : null }))}
                className="h-8 w-[4.5rem] px-2 rounded-md bg-slate-900 border border-slate-700 text-xs text-white tabular-nums outline-none focus:border-indigo-500 disabled:opacity-70" />
            </label>
          </div>
        </div>
        {tree("moods")}
      </div>

      {done && (
        <div className={cn("grid grid-cols-3 sm:flex gap-2", compact ? "sticky bottom-0 z-10 mt-2.5 pt-2.5 pb-px bg-slate-950 lg:bg-slate-800 border-t border-slate-700" : "px-2.5 sm:px-3 py-2.5 bg-slate-900/40 border-t border-slate-700/70")}>
          {changed ? (
            <button type="button" title="Save exactly the ticked tags" disabled={!!busy || count === 0} onClick={() => onDecide("pick", on)} className={cn(main, "sm:min-w-36 bg-indigo-600 hover:bg-indigo-700 text-white")}>
              {busy === s.youtubeId + "pick" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4 hidden min-[400px]:block" />}Save ticked
            </button>
          ) : (
            <button type="button" title="Use the AI's sure tags instead of ours" disabled={!!busy} onClick={() => onDecide("take")} className={cn(main, "sm:min-w-36 bg-indigo-600 hover:bg-indigo-700 text-white")}>
              {busy === s.youtubeId + "take" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4 hidden min-[400px]:block" />}Take AI&apos;s
            </button>
          )}
          {([["merge", "Add AI's", "Keep ours and add the AI's sure tags"], ["keep", "Keep ours", "Leave the pick as it is"]] as const).map(([d, label, title]) => (
            <button key={d} type="button" title={title} disabled={!!busy} onClick={() => onDecide(d)} className={cn(main, "bg-slate-700 hover:bg-slate-600 text-slate-100")}>
              {busy === s.youtubeId + d ? <Loader2 className="w-4 h-4 animate-spin" /> : d === "merge" ? <Plus className="w-4 h-4 hidden min-[400px]:block" /> : <X className="w-4 h-4 hidden min-[400px]:block" />}{label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
