"use client";

/**
 * AI audit of StuPanel's picks (Faisal 6-DEC-2026). Gemini listens to each pick and suggests tags from our own lists;
 * nothing changes on a pick until the team presses Take AI's / Add AI's / Keep ours here.
 * The top card shows how the line is going. The Gemini keys and the songs a day are in Settings → Music.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { bringUp, inPlace } from "./keep-place";
import { AlertTriangle, Bot, Check, CheckCheck, Flame, Headphones, KeyRound, ListPlus, Loader2, Pause, Play, Plus, RefreshCw, Pencil, RotateCcw, Save, Search, Trash2, Undo2, X } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { API_URL as API } from "@/lib/api";
import { askConfirm, notify } from "@/components/feedback";
import { ago, type AiStatus } from "./ai-keys";
import { FilterBar, NO_FILTERS, TEMPO, VOICE, type Facets, type Filters } from "./filter-bar";
import { ReviewPlayer, type ReviewSong } from "./review-player";

const authH = () => ({ "Content-Type": "application/json", Authorization: `Bearer ${sessionStorage.getItem("admin_token") ?? ""}` });
type Tag = { id: string; name: string; parent?: string | null; hidden?: boolean; /** A shot: the block it is listed in */ group?: string | null; /** An event type: wedding | other */ section?: string };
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
  note: string | null; error: string | null; status: string; decision: Decision | null;
};
type Lists = { EVENTS: Tag[]; VIDEOS: Tag[]; MOODS: Tag[]; LANGS: Tag[]; /** The blocks an event type's shots are listed in, in order */ GROUPS?: { id: string; name: string }[] };
type Show = "check" | "failed" | "decided";
type Decision = "take" | "merge" | "keep" | "pick";
/** The tags the team tapped on (a "pick" decision). */
type Picked = { events: string[]; videos: string[]; moods: string[]; language: string | null; tempo?: string | null; vocals?: string | null; year?: number | null };
/** What the team changed on a song and has not saved yet. */
type Draft = { on: Picked; extra: Record<"events" | "videos" | "moods", string[]> };
/** A song just saved, to bring it back: the song as it was, what was saved, and its place in the list. */
type Saved = { s: Suggestion; on: Picked; at: number };
const NO_EXTRA: Draft["extra"] = { events: [], videos: [], moods: [] };
const SURE = 80; // the AI's tags at or above this are the ones "Take" and "Add" use (same as the API)

const msg = (d: { message?: string | string[] }, fallback: string) => (Array.isArray(d.message) ? d.message[0] : d.message) || fallback;

const sure = (l: Scored[]) => l.filter(x => x.c >= SURE).map(x => x.id);
/** What "Take AI's" saves (the same rule as the API: sure of no event at all, ours stay). */
const aiChoice = (s: Suggestion): Picked => ({
  events: sure(s.ai.events).length ? sure(s.ai.events) : s.now.events, videos: sure(s.ai.videos), moods: sure(s.ai.moods),
  language: s.ai.language ?? s.now.language, tempo: s.ai.tempo ?? s.now.tempo ?? null, vocals: s.ai.vocals ?? s.now.vocals ?? null, year: s.ai.year ?? s.now.year ?? null,
});
const ourChoice = (s: Suggestion): Picked => ({ events: s.now.events, videos: s.now.videos, moods: s.now.moods, language: s.now.language, tempo: s.now.tempo ?? null, vocals: s.now.vocals ?? null, year: s.now.year ?? null });
/** The tags a decision puts on the pick. */
function savedBy(s: Suggestion, d: Decision, tags?: Picked): Picked {
  if (d === "pick" && tags) return tags;
  if (d === "take") return aiChoice(s);
  const now = ourChoice(s);
  if (d === "keep") return now;
  const join = (a: string[], b: Scored[]) => [...new Set([...a, ...sure(b)])];
  return { events: join(now.events, s.ai.events), videos: join(now.videos, s.ai.videos), moods: join(now.moods, s.ai.moods), language: now.language ?? s.ai.language, tempo: now.tempo ?? s.ai.tempo ?? null, vocals: now.vocals ?? s.ai.vocals ?? null, year: now.year ?? s.ai.year ?? null };
}
/** Those tags ticked again on the song; the ones that are neither on the pick nor from the AI are shown as added by hand. */
const draftOf = (s: Suggestion, on: Picked): Draft => {
  const own = (k: "events" | "videos" | "moods") => on[k].filter(id => !s.now[k].includes(id) && !s.ai[k].some(x => x.id === id));
  return { on, extra: { events: own("events"), videos: own("videos"), moods: own("moods") } };
};
/** The same tags, in whatever order they were tapped. */
const same = (a: Picked, b: Picked) => {
  const key = (p: Picked) => JSON.stringify([[...p.events].sort(), [...p.videos].sort(), [...p.moods].sort(), p.language ?? null, p.tempo ?? null, p.vocals ?? null, p.year ?? null]);
  return key(a) === key(b);
};
// Unsaved changes and the songs saved last stay while the team looks at another tab or reloads the page.
const DRAFTS = "sp_admin_ai_drafts", LAST = "sp_admin_ai_last";
function recall<T>(key: string, empty: T): T { try { return JSON.parse(sessionStorage.getItem(key) ?? "null") ?? empty; } catch { return empty; } }
function keepFor(key: string, v: unknown) { try { sessionStorage.setItem(key, JSON.stringify(v)); } catch { /* full or private: only this page then */ } }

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
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() => recall(DRAFTS, {}));
  const [last, setLast] = useState<Saved[]>(() => recall(LAST, []));
  useEffect(() => keepFor(DRAFTS, drafts), [drafts]);
  useEffect(() => keepFor(LAST, last), [last]);
  const [failed, setFailed] = useState(false);
  const setDraft = (id: string, d: Draft | null) => setDrafts(all => { const next = { ...all }; if (d) next[id] = d; else delete next[id]; return next; });
  /** Songs on the screen now: the next page starts a little before their end (the list gets shorter as songs are decided, one maybe in this moment). */
  const have = useRef(0);
  useEffect(() => { have.current = rows?.length ?? 0; }, [rows]);
  /** The newest question to the server: an older, slower answer is not shown over it. */
  const asked = useRef(0);
  const waitNext = useRef<string | null>(null);
  /** A song opened again from Done: put first when "To check" is loaded. */
  const opened = useRef<Suggestion | null>(null);

  const loadStatus = useCallback(async () => {
    const r = await fetch(`${API}/admin/music/ai`, { headers: authH() }).catch(() => null);
    if (r?.ok) { const d: AiStatus = await r.json(); setSt(d); onCount(d.toCheck); }
  }, [onCount]);
  const loadRows = useCallback(async (s: Show, p = 1) => {
    if (p > 1) setLoadingMore(true);
    const mine = ++asked.current;
    const qs = new URLSearchParams({ show: s, sort, page: String(p), ...(p > 1 ? { skip: String(Math.max(0, have.current - 5)) } : {}), ...(qNow ? { q: qNow } : {}), ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) });
    const r = await fetch(`${API}/admin/music/ai/suggestions?${qs}`, { headers: authH() }).catch(() => null);
    setLoadingMore(false);
    if (mine !== asked.current) return;
    if (!r?.ok) { if (p === 1) setFailed(true); else setMore(false); return; }
    setFailed(false);
    const d = await r.json();
    if (mine !== asked.current) return;
    // Older API answered with a plain list.
    let got: Suggestion[] = Array.isArray(d) ? d : d.rows ?? [];
    const o = opened.current;
    if (o && p === 1 && s === "check") { opened.current = null; got = [o, ...got.filter(x => x.youtubeId !== o.youtubeId)]; setPlaying(o.youtubeId); }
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
    // No internet: said, and the buttons work again (it was left hanging and every button stayed off).
    const r = await fetch(`${API}/admin/music/ai/${path}`, { method, headers: authH(), body: method === "DELETE" ? undefined : JSON.stringify(body) }).catch(() => null);
    if (!r) { notify("No answer from the server. Check the internet and try again.", { error: true }); return undefined; }
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { notify(msg(d, "Couldn't do that"), { error: true }); return null; }
    return d;
  }

  /** Send a song back to the AI's line: its answer is thrown away and the AI listens again. */
  async function retry(s: Suggestion) {
    if (s.status === "done" && !(await askConfirm({ title: "Let the AI listen again?", message: `${s.title}\nThis answer is thrown away${drafts[s.youtubeId] ? ", with the changes you made" : ""}. The song goes back in the line and comes here again when the AI has heard it.`, confirmLabel: "Listen again" }))) return;
    setBusy(s.youtubeId + "retry");
    const ok = await call(`${s.youtubeId}/retry`);
    setBusy(null);
    if (ok) { notify("Back in the line: the AI will listen again"); gone(s); }
  }

  async function decide(s: Suggestion, decision: Decision, tags?: Picked) {
    setBusy(s.youtubeId + decision);
    const ok = await call(`${s.youtubeId}/decide`, tags ? { decision, tags } : { decision });
    setBusy(null);
    if (!ok) return;
    notify(decision === "pick" ? "Your chosen tags are on the pick now" : decision === "take" ? "AI's tags are on the pick now" : decision === "merge" ? "AI's tags added to ours" : "Kept our tags");
    setLast(l => [...l.filter(x => x.s.youtubeId !== s.youtubeId), { s, on: savedBy(s, decision, tags), at: Math.max(0, (rows ?? []).findIndex(x => x.youtubeId === s.youtubeId)) }].slice(-20));
    gone(s);
  }
  /**
   * The song saved last, back as it was before saving, with the same tags ticked (Faisal 24-DEC-2026: a wrong tag was
   * noticed right after). Again and again goes further back.
   */
  async function backToLast() {
    const x = last[last.length - 1];
    if (!x) return;
    setBusy("back");
    const ok = await call(`${x.s.youtubeId}/reopen`, { before: ourChoice(x.s) });
    setBusy(null);
    if (ok !== undefined) setLast(l => l.slice(0, -1));
    if (!ok) return;
    showAgain(x.s, x.on, x.at);
  }
  /** A song from Done, to change what was saved: its tags stay on the pick until the new ones are saved. */
  async function change(s: Suggestion) {
    setBusy(s.youtubeId + "reopen");
    const ok = await call(`${s.youtubeId}/reopen`);
    setBusy(null);
    if (!ok) return;
    setLast(l => l.filter(x => x.s.youtubeId !== s.youtubeId));
    showAgain({ ...s, status: "done", decision: null }, ourChoice(s), 0);
  }
  function showAgain(s: Suggestion, on: Picked, at: number) {
    setDraft(s.youtubeId, draftOf(s, on));
    if (show === "check") {
      setRows(l => { const rest = (l ?? []).filter(x => x.youtubeId !== s.youtubeId); return [...rest.slice(0, at), s, ...rest.slice(at)]; });
      setTotal(n => n + 1);
      setPlaying(s.youtubeId);
    } else { opened.current = s; setPlaying(null); setShow("check"); }
    void loadStatus();
  }
  /** Take a song off the list at once; while listening, the next one plays. */
  function gone(s: Suggestion) {
    // Take it off the list at once; while listening, the next one plays.
    if (playing === s.youtubeId) {
      const n = nextAfter(s.youtubeId), b = before(s.youtubeId);
      if (!n && more) waitNext.current = b;
      setPlaying(n ?? b);
    }
    setDraft(s.youtubeId, null);
    setTotal(n => Math.max(0, n - 1));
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
  const before = (id: string) => list[list.findIndex(r => r.youtubeId === id) - 1]?.youtubeId ?? null;
  const goOn = (id: string) => { const n = nextAfter(id); if (n) setPlaying(n); else if (more) waitNext.current = id; else notify("This is the last song in the list"); };
  // Next was pressed on the last loaded song while the rest was still coming: go on as soon as it is here.
  useEffect(() => {
    const id = waitNext.current, i = id ? list.findIndex(r => r.youtubeId === id) : -1;
    if (i < 0 || !list[i + 1]) return;
    waitNext.current = null;
     
    if (playing === id) setPlaying(list[i + 1].youtubeId);
  }, [list, playing]);
  // Listening near the end of what is loaded: the next songs come by themselves (the list under the player does not scroll).
  const near = playing ? list.length - list.findIndex(r => r.youtubeId === playing) <= 10 : false;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (near && more && !loadingMore) void loadRows(show, page + 1);
  }, [near, more, loadingMore, loadRows, show, page]);
  const lastSaved = last[last.length - 1];
  const playingRow = playing ? list.find(r => r.youtubeId === playing) : undefined;

  if (!st) return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-indigo-400" /></div>;

  return (
    <div className="space-y-4">
      <StatusCard st={st} busy={busy} onAct={async (what) => {
        setBusy(what);
        let d: AiStatus | null = null;
        if (what === "run") { d = await call("run"); if (d) notify(!d.waiting ? "No song is waiting for the AI" : d.quotaUntil || d.usedToday >= d.dailyLimit ? "Today's limit is used up. The AI goes on by itself when Google opens it again." : "Started — suggestions appear here in a minute or two"); }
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

      {lastSaved && !playing && show === "check" && (
        <div className="rounded-xl bg-slate-800 border border-slate-700 pl-4 pr-2 py-2 flex items-center gap-3">
          <p className="flex-1 min-w-0 truncate text-sm text-slate-300">Saved last: <span className="text-white font-medium">{lastSaved.s.title}</span></p>
          <button type="button" onClick={() => void backToLast()} disabled={busy === "back"} className="h-9 px-3 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 flex-shrink-0 disabled:opacity-50">
            {busy === "back" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Undo2 className="w-3.5 h-3.5" />}Bring it back
          </button>
        </div>
      )}

      {!rows && failed ? (
        <div className="text-center py-12"><p className="text-sm text-slate-300 mb-3">The songs could not be loaded.</p>
          <button type="button" onClick={() => { setFailed(false); void loadRows(show, 1); }} className="h-9 px-3.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-100 text-sm font-semibold inline-flex items-center gap-1.5"><RefreshCw className="w-4 h-4" />Try again</button></div>
      ) : !rows ? <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-indigo-400" /></div>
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
                onRetry={() => void retry(s)} onChange={() => void change(s)} draft={drafts[s.youtubeId]} onDraft={d => setDraft(s.youtubeId, d)}
                onAddTag={async (t) => {
                  const r = await fetch(`${API}/admin/music/tags`, { method: "POST", headers: authH(), body: JSON.stringify({ kind: t.kind, name: t.name, also: [], countries: [], hidden: false }) }).catch(() => null);
                  const d = await r?.json().catch(() => ({})) ?? {};
                  if (!r?.ok) { notify(msg(d, "Couldn't add the tag"), { error: true }); return; }
                  notify(`“${t.name}” is now a tag for every studio`); await onTagsChanged();
                }} />
            ))}
            <div ref={sentinel} aria-hidden className="h-1" />
            {loadingMore && <div className="flex justify-center py-4"><Loader2 className="w-5 h-5 animate-spin text-indigo-400" /></div>}
          </div>
        )}

      {playing && playingRow && show === "check" && (
        <ReviewPlayer songs={songs} current={playing} checked={new Set()} onPick={setPlaying} onClose={() => setPlaying(null)}
          stage keepLabel="Next" onKeep={goOn} total={total} autoNext={false} hold={!!drafts[playingRow.youtubeId] && !same(drafts[playingRow.youtubeId].on, aiChoice(playingRow))}
          back={lastSaved ? { label: "Last saved song", title: `Bring back: ${lastSaved.s.title}`, busy: busy === "back", onClick: () => void backToLast() } : undefined} removeLabel="" undo={null} onUndo={() => undefined}
          side={<Compare key={playingRow.youtubeId} s={playingRow} lists={lists} busy={busy} onDecide={(d, t) => void decide(playingRow, d, t)} onRemove={() => void removeSong(playingRow)} onPin={() => void pin(playingRow)} onRetry={() => void retry(playingRow)} draft={drafts[playingRow.youtubeId]} onDraft={d => setDraft(playingRow.youtubeId, d)} compact />} />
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
function SuggestionCard({ s, lists, busy, playing, onPlay, onDecide, onRemove, onRetry, onAddTag, onPin, onChange, draft, onDraft }: {
  onChange: () => void; draft?: Draft; onDraft: (d: Draft | null) => void;
  s: Suggestion; lists: Lists; busy: string | null; playing: boolean; onPlay: () => void;
  onDecide: (d: Decision, t?: Picked) => void; onRemove: () => void; onRetry: () => void; onAddTag: (t: Suggestion["newTags"][number]) => Promise<void>; onPin: () => void;
}) {
  const conf = s.confidence ?? 0;
  return (
    <div className={cn("bg-slate-800 border rounded-xl overflow-clip", playing ? "border-indigo-500" : "border-slate-700")}>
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
            {s.status === "decided" && s.decision && <span className="h-6 px-2 rounded-md bg-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center flex-shrink-0">{s.decision === "take" ? "Took AI's" : s.decision === "merge" ? "Added AI's" : s.decision === "pick" ? "Your choice" : "Kept ours"}</span>}
          </div>
          {s.note && <p className="text-xs text-slate-300 mt-1.5 line-clamp-2">“{s.note}”</p>}
          {s.status === "failed" && <p className="text-xs text-rose-300 mt-1.5">{s.error || "Gemini could not listen to it."}</p>}
        </div>
      </div>

      {s.status !== "failed" && <div className="px-3 sm:px-4 pb-3"><Compare key={s.youtubeId} s={s} lists={lists} busy={busy} onDecide={onDecide} onRemove={onRemove} onPin={onPin} onRetry={s.status === "done" ? onRetry : undefined} draft={draft} onDraft={onDraft} /></div>}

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
        <div className="border-t border-slate-700/70 px-3 sm:px-4 py-2.5 flex justify-end gap-2">
          {s.status === "decided" && (
            <button type="button" onClick={onChange} disabled={!!busy} title="Open it again with the tags that were saved" className="h-8 px-3 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50">
              {busy === s.youtubeId + "reopen" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Pencil className="w-3.5 h-3.5" />}Change tags
            </button>
          )}
          <button type="button" onClick={onRetry} disabled={!!busy} className="h-8 px-3 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5">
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
 * It has no scroll of its own: a list that scrolls inside a panel that scrolls catches the finger on a phone and stops
 * at its end (Faisal 24-DEC-2026). The search and Done stay on top while the tags scroll under them.
 */
function TagTree({ kind, list, groups, isOn, name, onPick, onClose }: {
  kind: "events" | "videos" | "moods" | "language"; list: Tag[]; groups: { id: string; name: string }[];
  isOn: (id: string) => boolean; name: (id: string) => string; onPick: (id: string) => void; onClose: (e: React.MouseEvent<HTMLElement>) => void;
}) {
  const [find, setFind] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const w = find.trim().toLowerCase();
  const live = list.filter(t => !t.hidden);
  const chip = (t: Tag, label = t.name) => {
    const sel = isOn(t.id);
    return (
      <button key={t.id} type="button" aria-pressed={sel} onClick={ev => inPlace(ev.currentTarget, () => onPick(t.id))}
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
      <div data-bar className="sticky top-0 z-10 -mx-2.5 -mt-2.5 px-2.5 py-2.5 rounded-t-lg bg-slate-900 flex items-center gap-2">
        <input value={find} onChange={e => { const box = e.currentTarget.closest<HTMLElement>("[data-tags]"); flushSync(() => setFind(e.target.value)); bringUp(box); }} placeholder={kind === "events" ? "Search, or open an event type below" : "Search a tag"} aria-label="Search a tag to add"
          className="flex-1 min-w-0 h-9 px-3 rounded-md bg-slate-800 border border-slate-600 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
        <button type="button" onClick={onClose} className="h-9 px-3 rounded-md bg-slate-700 hover:bg-slate-600 text-xs font-semibold text-slate-100">Done</button>
      </div>
      {kind !== "events" ? (
        <div className="flex flex-wrap gap-1.5">{live.filter(fits).map(t => chip(t))}</div>
      ) : (
        <div className="space-y-1">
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
                  onClick={ev => {
                    const row = ev.currentTarget;
                    inPlace(row, () => setOpen(open === e.id ? null : e.id));
                    // Its shots are below the edge: bring the event up, just under the search.
                    if (open !== e.id) bringUp(row, { under: row.parentElement?.parentElement?.parentElement?.querySelector<HTMLElement>("[data-bar]")?.offsetHeight, need: row.nextElementSibling as HTMLElement });
                  }}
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
function Compare({ s, lists, busy, onDecide, onRemove, onRetry, onPin, compact, draft, onDraft }: {
  /** Changes not saved yet; they stay when the team goes to another song and back */ draft?: Draft; onDraft: (d: Draft | null) => void;
  s: Suggestion; lists: Lists; busy: string | null; onDecide: (d: Decision, t?: Picked) => void; onRemove?: () => void; /** Send the song back to the AI's line */ onRetry?: () => void;
  /** Pin as trending / take the pin off */ onPin?: () => void; compact?: boolean;
}) {
  // A shot is named with its event type ("Muslim wedding › Couple"): the same shot name sits under several of them.
  const name = (l: Tag[], id: string) => { const t = l.find(x => x.id === id); if (!t) return id; const p = t.parent ? l.find(x => x.id === t.parent) : null; return p ? `${p.name} › ${t.name}` : t.name; };
  /** Tags the team added by hand to this answer (not on the pick, not suggested by the AI) */
  const extra = draft?.extra ?? NO_EXTRA;
  const [adding, setAdding] = useState<"events" | "videos" | "moods" | null>(null);

  /** Open or close "Other tag": the list comes to the top; closed, the row with the chosen tags does. */
  const openTags = (k: "events" | "videos" | "moods" | null, row: HTMLElement | null) => {
    flushSync(() => setAdding(k));
    bringUp(k ? row?.querySelector<HTMLElement>("[data-tags]") ?? null : row);
  };

  const start = aiChoice(s);
  const on = draft?.on ?? start;
  const setOn = (f: Picked | ((p: Picked) => Picked)) => onDraft({ on: typeof f === "function" ? f(on) : f, extra });
  const changed = !same(on, start);
  const addTag = (k: "events" | "videos" | "moods", id: string) => {
    const plus = (l: string[]) => (l.includes(id) ? l : [...l, id]);
    onDraft({ on: { ...on, [k]: plus(on[k]) }, extra: { ...extra, [k]: plus(extra[k]) } });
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
  /** "Add AI's" and "Keep ours" do not use the ticks: said first when some were changed. */
  const without = async (d: "merge" | "keep") => {
    if (changed && !(await askConfirm({ title: d === "merge" ? "Add the AI's tags to ours?" : "Keep our tags as they are?", message: "You changed some ticks here. This button does not use them; “Save ticked” does.", confirmLabel: d === "merge" ? "Add AI's" : "Keep ours" }))) return;
    onDecide(d);
  };
  const count = on.events.length + on.videos.length + on.moods.length;

  // A plain function, not a component: a component made in here is a new one on every tap, so React threw every tag away
  // and rebuilt it, and the panel jumped to the top (Faisal 23-DEC-2026).
  const chip = ({ k, id, label, pct, note, key = id }: { k: Kind; id: string; label: string; pct?: number; note: string; key?: string }) => {
    const sel = isOn(k, id);
    if (!done) return <span key={key} className="h-7 px-2 rounded-md text-xs inline-flex items-center gap-1 bg-slate-700 text-slate-200">{label}{pct !== undefined && <span className="tabular-nums opacity-60 whitespace-nowrap flex-shrink-0">{pct}%</span>}</span>;
    return (
      <button key={key} type="button" aria-pressed={sel} onClick={() => flip(k, id)} title={`${note} — tap to ${sel ? "leave it off" : "put it on"}`}
        className={cn("min-h-7 max-w-full [overflow-wrap:anywhere] py-0.5 px-2 rounded-md text-xs text-left inline-flex items-center gap-1 border transition-colors",
          sel ? "bg-indigo-500/25 border-indigo-400/70 text-white" : "bg-transparent border-slate-600 border-dashed text-slate-400 hover:text-slate-200 hover:border-slate-400")}>
        {sel ? <Check className="w-3 h-3 text-indigo-300 flex-shrink-0" /> : <Plus className="w-3 h-3 opacity-60 flex-shrink-0" />}{label}{pct !== undefined && <span className="tabular-nums opacity-60 whitespace-nowrap flex-shrink-0">{pct}%</span>}
      </button>
    );
  };

  return (
    <div data-compare className={cn(compact ? "space-y-3 flex-1 flex flex-col" : "rounded-lg border border-slate-700/70 overflow-clip")}>
      {compact && <p className="text-sm font-semibold text-white truncate">{s.title} {s.confidence !== null && <span className="ml-1 align-middle"><SureBadge c={s.confidence} /></span>}</p>}
      {done && <p className={cn("text-[11px] text-slate-400", compact ? "" : "px-3 pt-2")}>Tap any tag to put it on or leave it off, or add another with <b className="text-slate-200">Other tag</b>. <span className="text-indigo-300">Ticked</span> tags are saved.</p>}
      <div className={cn(!compact && "divide-y divide-slate-700/70")}>
        <div className={cn("grid grid-cols-2 sm:grid-cols-[5.5rem_1fr_1fr] gap-3 px-3 py-1.5 text-[11px] font-semibold text-slate-500", compact ? "sm:grid-cols-[4.5rem_1fr_1fr] px-0" : "bg-slate-900/40")}>
          <span className="hidden sm:block" /><span>Now</span><span>AI suggests</span>
        </div>
        {rowsOf.map(r => (
          <div key={r.label} data-row={r.kind} className={cn("grid grid-cols-2 sm:grid-cols-[5.5rem_1fr_1fr] gap-x-3 gap-y-1 px-3 py-2", compact && "sm:grid-cols-[4.5rem_1fr_1fr] px-0 py-1.5")}>
            <span className="col-span-2 sm:col-span-1 text-[11px] font-semibold text-slate-400 sm:pt-1">{r.label}</span>
            <div className="flex flex-wrap gap-1 items-center">
              {r.now.length ? r.now.map(id => chip({ k: r.kind, id, label: name(r.l, id), note: "On the pick now" })) : <span className="text-xs text-slate-600">none</span>}
            </div>
            <div className="flex flex-wrap gap-1 items-center">
              {r.kind !== "language" && extra[r.kind].map(id => chip({ k: r.kind, id, key: "x" + id, label: name(r.l, id), note: "Added by you" }))}
              {done && r.kind !== "language" && r.l.some(t => !t.hidden) && (r.kind !== "videos" || r.now.length + r.ai.length > 0) && (
                <button type="button" onClick={ev => openTags(adding === r.kind ? null : r.kind as "events" | "videos" | "moods", ev.currentTarget.closest<HTMLElement>("[data-row]"))} aria-expanded={adding === r.kind}
                  className="h-7 px-2 rounded-md text-xs font-semibold inline-flex items-center gap-1 bg-slate-700 hover:bg-slate-600 text-slate-100"><Plus className="w-3 h-3" />Other tag</button>
              )}
              {r.ai.length ? r.ai.map(x => chip({ k: r.kind, id: x.id, label: name(r.l, x.id), pct: x.c, note: x.c < SURE ? "The AI is not sure" : r.now.includes(x.id) ? "Same as now" : "Not on the pick yet" })) : <span className="text-xs text-slate-600">none</span>}
            </div>
            {/* The whole list of tags, across the full width under the row */}
            {r.kind !== "language" && adding === r.kind && (
              <div data-tags className="col-span-2 sm:col-span-3"><TagTree kind={r.kind} list={r.l} groups={lists.GROUPS ?? []} isOn={id => isOn(r.kind, id)} name={id => name(r.l, id)}
                  onPick={id => { const k = r.kind as "events" | "videos" | "moods"; if (r.now.includes(id) || r.ai.some(x => x.id === id) || extra[k].includes(id)) flip(k, id); else addTag(k, id); }}
                  onClose={ev => openTags(null, ev.currentTarget.closest<HTMLElement>("[data-row]"))} /></div>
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
        // Always in reach (Faisal 24-DEC-2026): the tags scroll behind it. In a card of the list, while its tag list is open.
        <div data-foot className={cn("space-y-2", compact ? "sticky -bottom-px pb-px z-20 !mt-auto pt-2.5 bg-slate-950 lg:bg-slate-800 border-t border-slate-700" : cn("px-3 py-2.5", adding ? "sticky bottom-0 z-20 bg-slate-900 border-t border-slate-700" : "bg-slate-900/40"))}>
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
              <button key={d} type="button" title={title} disabled={!!busy} onClick={() => void without(d)}
                className="h-10 sm:h-9 px-2 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-50 bg-slate-700 hover:bg-slate-600 text-slate-100">
                {busy === s.youtubeId + d ? <Loader2 className="w-4 h-4 animate-spin" /> : d === "merge" ? <Plus className="w-4 h-4 hidden min-[400px]:block" /> : <X className="w-4 h-4 hidden min-[400px]:block" />}{label}
              </button>
            ))}
          </div>
          <div className={cn("flex items-center justify-between gap-x-1 sm:gap-2", adding && "max-lg:[@media(max-height:700px)]:hidden")}>
            {changed ? <button type="button" onClick={() => onDraft(null)} className="text-xs text-slate-400 hover:text-white inline-flex items-center gap-1"><RotateCcw className="w-3 h-3" /><span className="sm:hidden lg:max-2xl:inline">Reset</span><span className="hidden sm:inline lg:max-2xl:hidden">Back to the AI&apos;s choice</span></button> : <span />}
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
                className="h-8 px-2.5 rounded-lg text-xs font-semibold text-slate-200 hover:bg-slate-700 inline-flex items-center gap-1.5 disabled:opacity-50"><RotateCcw className="w-3.5 h-3.5" /><span>Ask<span className={cn(changed && "hidden sm:inline")}> the AI</span> again</span></button>
            )}
            {onRemove && (
              <button type="button" onClick={onRemove} disabled={!!busy} className="h-8 px-2.5 rounded-lg text-xs font-semibold text-rose-300 hover:bg-rose-500/15 inline-flex items-center gap-1.5 disabled:opacity-50">
                {busy === s.youtubeId + "remove" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}<span className="whitespace-nowrap">Remove<span className={cn(changed && "hidden sm:inline")}> song</span></span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
