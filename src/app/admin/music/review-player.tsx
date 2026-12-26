"use client";

/**
 * Listen to songs one after another inside the admin page, to decide quickly which to keep.
 * The player sits at the bottom of the page; the next song starts by itself when one ends.
 * "Keep" marks a song as checked (remembered in this browser) and goes to the next one;
 * "Remove" takes it off the list at once (with Undo) and goes to the next one.
 */
import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, ChevronUp, ExternalLink, Loader2, Pause, Play, SkipBack, SkipForward, Trash2, Undo2, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type ReviewSong = { youtubeId: string; title: string; channel?: string | null; url: string; tags: string[] };

const KEY = "sp_admin_music_checked";
/** Songs already listened to and kept, remembered in this browser only. */
export function loadChecked(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(KEY) ?? "[]")); } catch { return new Set(); }
}
export function saveChecked(s: Set<string>) {
  try { localStorage.setItem(KEY, JSON.stringify([...s])); } catch { /* private window: forget it */ }
}

const clock = (n: number) => { const s = Math.max(0, Math.floor(n)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

export function ReviewPlayer({ songs, current, onPick, onClose, onKeep, onRemove, removeLabel, undo, onUndo, checked, side, keepLabel = "Keep", total, autoNext = true, hold = false, back, stage = false }: {
  songs: ReviewSong[]; current: string; onPick: (id: string) => void; onClose: () => void;
  onKeep: (id: string) => void; onRemove?: (id: string) => Promise<void>; removeLabel: string;
  undo: string | null; onUndo: () => void; checked: Set<string>;
  /** Shown beside the controls: the playing song's tags, to change them while listening. */
  side?: React.ReactNode;
  /** The green button's name ("Keep"; the AI audit uses it to go to the next song). */
  keepLabel?: string;
  /** Songs in the whole list, when only a part of it is loaded. */
  total?: number;
  /** "Next song by itself" at the start. The AI audit leaves it off: the song stays until the team goes on (Faisal 24-DEC-2026). */
  autoNext?: boolean;
  /** Something here is not saved yet: never go to the next song by itself. */
  hold?: boolean;
  /** Bring the song saved last back. */
  back?: { label: string; title: string; busy?: boolean; onClick: () => void };
  /**
   * On a computer: the video big over the whole left side, with our own line to move through the song under it and the
   * buttons below (Faisal 26-DEC-2026). YouTube does not notice the mouse until the video is clicked, so its title and
   * buttons do not come up over the song; the click gives them (quality, captions, full screen) until the mouse leaves.
   */
  stage?: boolean;
}) {
  const i = Math.max(0, songs.findIndex(s => s.youtubeId === current));
  const song = songs[i] ?? null;
  const [auto, setAuto] = useState(autoNext);
  const [small, setSmall] = useState(false);
  const [busy, setBusy] = useState(false);
  /** The song whose video was clicked: YouTube's own buttons work there now. */
  const [openId, setOpenId] = useState<string | null>(null);
  const video = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const prev = songs[i - 1]?.youtubeId;
  const next = songs[i + 1]?.youtubeId;

  // Where the song is (YouTube reports it a few times a second): the line to move through it with the video hidden.
  const [pos, setPos] = useState<{ id: string; t: number; d: number; on: boolean } | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const songId = song?.youtubeId ?? "";
  const here = pos && pos.id === songId ? pos : null;
  const cmd = (func: string, args: unknown[] = []) => frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args }), "*");
  const idRef = useRef(songId);
  useEffect(() => { idRef.current = songId; });

  // YouTube tells the page when a song ends (enablejsapi); then the next one starts.
  const state = useRef({ auto, next, onPick, hold });
  useEffect(() => { state.current = { auto, next, onPick, hold }; });
  useEffect(() => {
    function onMessage(e: MessageEvent) {
      if (!/youtube(-nocookie)?\.com$/.test(new URL(e.origin).hostname)) return;
      let d: { event?: string; info?: number | { playerState?: number } } | null = null;
      try { d = typeof e.data === "string" ? JSON.parse(e.data) : e.data; } catch { return; }
      if (d?.event === "infoDelivery" && d.info && typeof d.info === "object") {
        const inf = d.info as { currentTime?: number; duration?: number; playerState?: number };
        setPos(p => {
          const base = p && p.id === idRef.current ? p : { id: idRef.current, t: 0, d: 0, on: true };
          return { ...base, t: inf.currentTime ?? base.t, d: inf.duration || base.d, on: inf.playerState === undefined ? base.on : inf.playerState === 1 || inf.playerState === 3 };
        });
      }
      const ended = (d?.event === "onStateChange" && d.info === 0) || (d?.event === "infoDelivery" && typeof d.info === "object" && d.info?.playerState === 0);
      const s = state.current;
      if (ended && s.auto && !s.hold && s.next) s.onPick(s.next);
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  // The mouse left the video, or something else was touched: YouTube's buttons go away and our keys work again.
  const own = stage && openId === songId && !!songId;
  useEffect(() => {
    if (!own) return;
    function away(e: PointerEvent) {
      if (document.fullscreenElement || video.current?.contains(e.target as Node)) return;
      if (e.type === "pointermove" && e.pointerType !== "mouse") return;
      setOpenId(null);
      if (document.activeElement === frame.current) frame.current?.blur();
    }
    document.addEventListener("pointermove", away);
    document.addEventListener("pointerdown", away);
    return () => { document.removeEventListener("pointermove", away); document.removeEventListener("pointerdown", away); };
  }, [own]);

  /** Let go of the line: the song goes on from there. */
  function seek() {
    if (drag == null) return;
    cmd("seekTo", [drag, true]);
    setPos(p => (p && p.id === songId ? { ...p, t: drag } : p));
    setDrag(null);
  }

  // Keyboard: K keep, R remove, N next, P previous (not while typing in a box).
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      if (!song || e.metaKey || e.ctrlKey || e.altKey || (t && /INPUT|TEXTAREA|SELECT/.test(t.tagName) && !/^(range|checkbox)$/.test((t as HTMLInputElement).type))) return;
      const k = e.key.toLowerCase();
      if (k === "k") onKeep(song.youtubeId);
      else if (k === "r" && onRemove && !busy) void remove();
      else if (k === "n" && next) onPick(next);
      else if (k === "p" && prev) onPick(prev);
      else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  async function remove() {
    if (!song || !onRemove) return;
    setBusy(true);
    try { await onRemove(song.youtubeId); } finally { setBusy(false); }
  }

  if (!song) return null;
  const listen = () => frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), "*");
  const btn = "h-9 px-3 rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40";

  const line = (
    <div className="flex items-center gap-3">
      <button type="button" onClick={() => cmd(here?.on ? "pauseVideo" : "playVideo")} aria-label={here?.on ? "Pause" : "Play"}
        className="h-11 w-11 lg:h-8 lg:w-8 rounded-full bg-white text-slate-900 inline-flex items-center justify-center flex-shrink-0">
        {here?.on ? <Pause className="w-5 h-5 lg:w-4 lg:h-4" fill="currentColor" /> : <Play className="w-5 h-5 lg:w-4 lg:h-4 ml-0.5" fill="currentColor" />}
      </button>
      <span className="text-xs text-slate-300 tabular-nums w-10 text-right">{clock(drag ?? here?.t ?? 0)}</span>
      <input type="range" min={0} max={Math.max(1, Math.round(here?.d ?? 0))} step={1} value={Math.round(drag ?? here?.t ?? 0)} disabled={!here?.d}
        aria-label="Where in the song"
        onChange={e => setDrag(Number(e.target.value))} onPointerUp={seek} onPointerCancel={seek} onKeyUp={seek} onBlur={seek}
        className="flex-1 min-w-0 h-8 accent-rose-500 cursor-pointer" />
      <span className="text-xs text-slate-400 tabular-nums w-10">{clock(here?.d ?? 0)}</span>
    </div>
  );

  return (
    // Phones and tablets: a full screen of its own (video on top, big buttons, the tags below to scroll).
    // Computers: a bar fixed at the bottom of the page, the tags beside the controls.
    <div role="region" aria-label="Song player" className="fixed inset-0 z-[60] bg-slate-950 flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] lg:pt-2 lg:pb-3 lg:sticky lg:inset-auto lg:bottom-0 lg:z-30 lg:-mx-8 lg:px-8 lg:bg-transparent lg:bg-gradient-to-t lg:from-slate-950 lg:via-slate-950/95 lg:to-transparent">
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-3 lg:items-start lg:bg-slate-800 lg:border lg:border-slate-600 lg:rounded-2xl lg:shadow-2xl lg:shadow-black/50 p-3">
        <div className={cn("flex flex-col md:flex-row gap-3 md:items-center lg:flex-col lg:items-stretch lg:flex-1 min-w-0 flex-shrink-0", stage ? "lg:h-[min(68vh,640px)]" : "2xl:flex-row 2xl:items-center")}>
        <div ref={video} onClick={stage ? () => setOpenId(songId) : undefined} title={stage && !own ? "Click for YouTube's own buttons (quality, captions, full screen)" : undefined}
          className={cn("relative rounded-xl overflow-hidden bg-black w-full md:w-[320px] lg:max-w-full aspect-video", stage ? "flex-shrink-0 lg:flex-shrink lg:min-h-0 lg:w-full lg:cursor-pointer" : "flex-shrink-0", small && "hidden")}>
          <iframe ref={frame} key={song.youtubeId} onLoad={listen}
            src={`https://www.youtube-nocookie.com/embed/${song.youtubeId}?autoplay=1&rel=0&enablejsapi=1&playsinline=1`}
            title={song.title} allow="autoplay; encrypted-media" allowFullScreen className={cn("absolute inset-0 w-full h-full border-0", stage && !own && "lg:pointer-events-none")} />
        </div>
        <div className={cn("flex-1 min-w-0 space-y-3 lg:space-y-2.5", stage && "lg:flex-none")}>
          {stage && <div className="hidden lg:block">{line}</div>}
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <p className="text-xs text-slate-400 tabular-nums">Song {i + 1} of {Math.max(total ?? 0, songs.length)}{checked.has(song.youtubeId) && <span className="ml-2 text-emerald-300">· kept before</span>}</p>
              <p className="text-base lg:text-[15px] font-semibold text-white line-clamp-2 lg:truncate">{song.title}</p>
              <p className="text-xs text-slate-400 truncate">{song.channel}</p>
            </div>
            <button type="button" onClick={() => setSmall(v => !v)} aria-label={small ? "Show the video" : "Hide the video"} className="h-10 w-10 lg:h-8 lg:w-8 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 inline-flex items-center justify-center flex-shrink-0">
              {small ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
            </button>
            <button type="button" onClick={onClose} aria-label="Close the player" className="h-10 w-10 lg:h-8 lg:w-8 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 inline-flex items-center justify-center flex-shrink-0"><X className="w-4 h-4" /></button>
          </div>
          {/* Video hidden (just listening): play / pause and the line to move through the song */}
          {small && <div className={cn(stage && "lg:hidden")}>{line}</div>}
          {/* Phones: four big buttons in one row for the thumb. */}
          <div className="grid grid-cols-[56px_1fr_1fr_56px] gap-2 lg:flex lg:items-center lg:flex-wrap">
            <button type="button" onClick={() => prev && onPick(prev)} disabled={!prev} title="Previous (P)" aria-label="Previous song" className={cn(btn, "h-12 lg:h-9 lg:w-9 px-0 bg-slate-700 hover:bg-slate-600 text-slate-200")}><SkipBack className="w-5 h-5 lg:w-4 lg:h-4" /></button>
            <button type="button" onClick={() => onKeep(song.youtubeId)} title={`${keepLabel} and play the next (K)`} className={cn(btn, "h-12 lg:h-9 text-base lg:text-sm bg-emerald-600 hover:bg-emerald-500 text-white")}><Check className="w-5 h-5 lg:w-4 lg:h-4" />{keepLabel}</button>
            {onRemove ? <button type="button" onClick={() => void remove()} disabled={busy} title={`${removeLabel} and play the next (R)`} className={cn(btn, "h-12 lg:h-9 text-base lg:text-sm bg-rose-600/90 hover:bg-rose-500 text-white")}>{busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <Trash2 className="w-5 h-5 lg:w-4 lg:h-4" />}{removeLabel}</button> : <span />}
            <button type="button" onClick={() => next && onPick(next)} disabled={!next} title="Next without deciding (N)" aria-label="Next song" className={cn(btn, "h-12 lg:h-9 lg:w-9 px-0 bg-slate-700 hover:bg-slate-600 text-slate-200")}><SkipForward className="w-5 h-5 lg:w-4 lg:h-4" /></button>
            <div className="col-span-4 flex items-center gap-3 lg:contents">
              <label className="inline-flex items-center gap-2 text-sm lg:text-xs text-slate-300 lg:ml-1 cursor-pointer select-none min-h-[40px] lg:min-h-0">
                <input type="checkbox" checked={auto} onChange={e => setAuto(e.target.checked)} className="accent-indigo-500 w-5 h-5 lg:w-4 lg:h-4" />Next song by itself
              </label>
              {back && (
                <button type="button" onClick={back.onClick} disabled={back.busy} title={back.title}
                  className="ml-auto lg:ml-0 h-9 px-3 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50">
                  {back.busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Undo2 className="w-3.5 h-3.5" />}{back.label}
                </button>
              )}
              <a href={song.url} target="_blank" rel="noreferrer" className={cn("ml-auto text-xs text-slate-400 hover:text-white items-center gap-1", back ? "hidden lg:inline-flex" : "inline-flex")}>YouTube<ExternalLink className="w-3 h-3" /></a>
            </div>
          </div>
          {undo && (
            <p role="status" className="text-sm lg:text-xs text-slate-300 flex items-center gap-2">
              <span className="truncate">{undo}</span>
              <button type="button" onClick={onUndo} className="text-indigo-300 hover:text-white font-semibold inline-flex items-center gap-1 flex-shrink-0 min-h-[40px] lg:min-h-0"><Undo2 className="w-3.5 h-3.5" />Undo</button>
            </p>
          )}
          <p className="hidden lg:block text-[11px] text-slate-500">Keys: K {keepLabel.toLowerCase()}{onRemove ? ` · R ${removeLabel.toLowerCase()}` : ""} · N next · P previous</p>
        </div>
        </div>
        {side && <div className="flex-1 min-h-0 lg:flex-none lg:w-[58%] xl:w-[50%] lg:border-l border-t lg:border-t-0 border-slate-700 lg:pl-4 overflow-x-hidden overflow-y-auto overscroll-contain lg:min-h-[260px] lg:max-h-[min(68vh,640px)]"><div className="pt-3 lg:pt-0 min-h-full flex flex-col">{side}</div></div>}
      </div>
    </div>
  );
}
