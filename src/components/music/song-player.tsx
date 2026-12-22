"use client";

/**
 * The client's song player (Faisal 5-DEC-2026): tap a song and it plays at once, a bar you can drag,
 * clear "playing now", back / forward, and the next song after one ends. One YouTube player is reused,
 * so changing songs is instant (no new frame each time). Shared by the client's page and the studio's song pickers;
 * when one player starts, every other one on the page pauses.
 */
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Copy, ExternalLink, Loader2, LocateFixed, Maximize2, Minimize2, Pause, Play, RotateCcw, RotateCw, SkipBack, SkipForward, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { notify } from "@/components/feedback";
import type { MusicSong } from "@/lib/music";

/* Just the parts of the YouTube IFrame API used here. */
type YTPlayer = {
  loadVideoById: (id: string) => void; playVideo: () => void; pauseVideo: () => void; seekTo: (s: number, ahead: boolean) => void;
  getCurrentTime: () => number; getDuration: () => number; getPlayerState: () => number; destroy: () => void;
};
type YTNamespace = { Player: new (el: HTMLElement, opts: object) => YTPlayer; PlayerState: { ENDED: number; PLAYING: number; PAUSED: number; BUFFERING: number; CUED: number } };
type YTWindow = Window & { YT?: YTNamespace; onYouTubeIframeAPIReady?: () => void };

let apiPromise: Promise<YTNamespace> | null = null;
/** Load the YouTube player API once per page. */
export function loadYouTube(): Promise<YTNamespace> {
  const w = window as YTWindow;
  if (w.YT?.Player) return Promise.resolve(w.YT);
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((resolve, reject) => {
    const before = w.onYouTubeIframeAPIReady;
    w.onYouTubeIframeAPIReady = () => { before?.(); if (w.YT) resolve(w.YT); };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    s.async = true;
    s.onerror = () => { apiPromise = null; reject(new Error("YouTube didn't load")); };
    document.head.appendChild(s);
  });
  return apiPromise;
}

export const clock = (s: number) => {
  if (!Number.isFinite(s) || s < 0) s = 0;
  const m = Math.floor(s / 60), r = Math.floor(s % 60);
  return `${m}:${r < 10 ? "0" : ""}${r}`;
};

export const copySongLink = (url: string) => navigator.clipboard.writeText(url).then(() => notify("Link copied"), () => notify("Couldn't copy the link", { error: true }));

export type PlayerApi = ReturnType<typeof usePlayer>;
const PLAY_EVENT = "sp-song-play";

/** One player for the sheet. `play(song, queue)` starts a song; the queue gives back / forward. */
/** `bare`: YouTube's own buttons and bar are left out of the video (the page gives its own). */
export function usePlayer(opts?: { bare?: boolean }) {
  const bare = !!opts?.bare;
  const host = useRef<HTMLDivElement | null>(null);
  const yt = useRef<YTPlayer | null>(null);
  const ready = useRef(false);
  const [song, setSong] = useState<MusicSong | null>(null);
  const [queue, setQueue] = useState<MusicSong[]>([]);
  /** Which list the song was started from, so an inline player opens under that row only. */
  const [place, setPlace] = useState("");
  const [state, setState] = useState<"idle" | "loading" | "playing" | "paused">("idle");
  const [time, setTime] = useState(0);
  const [dur, setDur] = useState(0);
  /** Where the song was when it last started playing: YouTube flashes its own sign for a moment after each start. */
  const [playFrom, setPlayFrom] = useState(0);
  const [failed, setFailed] = useState(false);
  /** This one song can't play here (its owner turned off playing on other sites, or it was removed). */
  const [songErr, setSongErr] = useState(false);
  const pending = useRef<string | null>(null);
  const queueRef = useRef<MusicSong[]>([]);
  const songRef = useRef<MusicSong | null>(null);
  useEffect(() => { queueRef.current = queue; songRef.current = song; }, [queue, song]);
  const me = useId();
  // Another player on the page started: this one pauses.
  useEffect(() => {
    const on = (e: Event) => {
      if ((e as CustomEvent<string>).detail === me) return;
      try { if (yt.current && ready.current) yt.current.pauseVideo(); } catch { /* not ready */ }
    };
    window.addEventListener(PLAY_EVENT, on);
    return () => window.removeEventListener(PLAY_EVENT, on);
  }, []);

  // Start loading the API as soon as the sheet opens, so the first tap plays without a wait.
  useEffect(() => { loadYouTube().catch(() => setFailed(true)); }, []);

  const start = useCallback((id: string) => {
    // Its place left the page (an inline player closed): drop it; the next place makes a new one.
    if (host.current && !host.current.isConnected) {
      try { yt.current?.destroy(); } catch { /* gone */ }
      yt.current = null; ready.current = false; host.current = null; pending.current = id; return;
    }
    if (yt.current && ready.current) { yt.current.loadVideoById(id); return; }
    pending.current = id;
    if (yt.current || !host.current) return;
    const create = (Y: YTNamespace) => {
      if (yt.current || !host.current) return;
      const el = document.createElement("div");
      host.current.appendChild(el);
      const first = pending.current ?? id;
      yt.current = new Y.Player(el, {
        host: "https://www.youtube-nocookie.com",
        videoId: first,
        width: "100%", height: "100%",
        playerVars: { autoplay: 1, rel: 0, playsinline: 1, modestbranding: 1, iv_load_policy: 3, ...(bare ? { controls: 0, disablekb: 1, fs: 0 } : {}) },
        events: {
          // The player was made with the song already in it: load again only if another song was asked for meanwhile.
          onReady: () => { ready.current = true; const p = pending.current; pending.current = null; if (p && p !== first) yt.current?.loadVideoById(p); else yt.current?.playVideo(); },
          onStateChange: (e: { data: number }) => {
            if (e.data === Y.PlayerState.PLAYING) { try { setPlayFrom(yt.current?.getCurrentTime() || 0); } catch { /* not ready */ } setState("playing"); window.dispatchEvent(new CustomEvent(PLAY_EVENT, { detail: me })); }
            else if (e.data === Y.PlayerState.PAUSED) setState("paused");
            else if (e.data === Y.PlayerState.BUFFERING) setState(s => (s === "playing" ? s : "loading"));
            else if (e.data === Y.PlayerState.ENDED) {
              // The next song in the list plays by itself.
              const q = queueRef.current, cur = songRef.current;
              const i = cur ? q.findIndex(x => x.youtubeId === cur.youtubeId) : -1;
              if (i >= 0 && i < q.length - 1) { songRef.current = q[i + 1]; setSongErr(false); setSong(q[i + 1]); setTime(0); setDur(0); setState("loading"); yt.current?.loadVideoById(q[i + 1].youtubeId); }
              else setState("paused");
            }
          },
          onError: () => { setState("paused"); setSongErr(true); },
        },
      });
    };
    // Already loaded: make the player inside the tap itself, so phones let it start playing.
    const w = window as YTWindow;
    if (w.YT?.Player) create(w.YT);
    else loadYouTube().then(create).catch(() => setFailed(true));
  }, [bare, me]);

  // The time and length, a few times a second while it plays.
  useEffect(() => {
    if (state !== "playing" && state !== "loading") return;
    const id = setInterval(() => {
      const p = yt.current; if (!p || !ready.current) return;
      setTime(p.getCurrentTime() || 0);
      const d = p.getDuration() || 0; if (d) setDur(d);
    }, 250);
    return () => clearInterval(id);
  }, [state]);

  useEffect(() => () => { try { yt.current?.destroy(); } catch { /* already gone */ } yt.current = null; ready.current = false; }, []);

  const play = useCallback((s: MusicSong, list: MusicSong[], from = "") => {
    setPlace(from);
    setQueue(list.length ? list : [s]); queueRef.current = list.length ? list : [s];
    if (songRef.current?.youtubeId === s.youtubeId && yt.current && ready.current) {
      // Tapping the song that is on: pause or go on.
      if (yt.current.getPlayerState() === 1) yt.current.pauseVideo(); else yt.current.playVideo();
      return;
    }
    songRef.current = s; setSongErr(false); setSong(s); setTime(0); setDur(0); setState("loading");
    start(s.youtubeId);
  }, [start]);

  const step = useCallback((d: -1 | 1) => {
    const q = queueRef.current, cur = songRef.current;
    const i = cur ? q.findIndex(x => x.youtubeId === cur.youtubeId) : -1;
    const next = q[i + d];
    if (!next) return;
    songRef.current = next; setSongErr(false); setSong(next); setTime(0); setDur(0); setState("loading");
    start(next.youtubeId);
  }, [start]);

  const index = song ? queue.findIndex(x => x.youtubeId === song.youtubeId) : -1;
  /** Where the YouTube player lives (a callback, so the dock can hand it to its div). */
  // The player's place can move (an inline player opens under the song that plays): it is made again there.
  const setHost = useCallback((el: HTMLDivElement | null) => {
    if (!el || el === host.current) return;
    if (yt.current) { try { yt.current.destroy(); } catch { /* gone */ } yt.current = null; ready.current = false; }
    host.current = el;
    const want = pending.current ?? songRef.current?.youtubeId;
    if (want) start(want);
  }, [start]);
  return {
    host: setHost, song, state, time, dur, playFrom, failed, songErr, broken: failed || songErr, hasPrev: index > 0, hasNext: index >= 0 && index < queue.length - 1,
    place, play, prev: () => step(-1), next: () => step(1),
    toggle: () => { const p = yt.current; if (!p || !ready.current) return; if (state === "playing") p.pauseVideo(); else p.playVideo(); },
    seek: (s: number) => { const p = yt.current; if (!p || !ready.current) return; const t = Math.max(0, Math.min(dur || s, s)); p.seekTo(t, true); setTime(t); },
    stop: () => { try { yt.current?.pauseVideo(); } catch { /* not ready */ } songRef.current = null; pending.current = null; setSong(null); setState("idle"); },
    isOn: (id: string) => song?.youtubeId === id,
  };
}

/** Three small bars that move while a song plays (still when motion is reduced). */
export function Bars({ color, still }: { color: string; still?: boolean }) {
  return (
    <span className="inline-flex items-end gap-[2px] h-3" aria-hidden>
      {[0, 1, 2].map(i => (
        <span key={i} className={cn("w-[3px] h-3 rounded-full origin-bottom", !still && "motion-safe:animate-[sp-eq_0.9s_ease-in-out_infinite]")}
          style={{ backgroundColor: color, animationDelay: `${i * 0.15}s`, transform: still ? `scaleY(${[0.5, 0.9, 0.65][i]})` : undefined }} />
      ))}
    </span>
  );
}

/** The player at the bottom of the sheet: picture, bar to drag, back / play / forward. */
export function PlayerDock({ p, brand, action, labels }: {
  p: PlayerApi; brand: string;
  /** A button at the end of the controls (the client's page puts "Next part" here). */
  action?: React.ReactNode;
  labels: { close: string; play: string; pause: string; prev: string; next: string; back10: string; fwd10: string; seek: string; failed: string; cantPlay: string; youtube: string; full?: string; exitFull?: string };
}) {
  const [drag, setDrag] = useState<number | null>(null);
  const { host, ...q } = p;
  // Always in the page (hidden with no song), so the one YouTube player inside is never thrown away.
  const song = q.song ?? { youtubeId: "", title: "", thumb: "", url: "" };
  const shown = drag ?? q.time;
  const max = Math.max(q.dur, 1);
  const pct = Math.min(100, (shown / max) * 100);
  const iconBtn = "w-11 h-11 rounded-full flex items-center justify-center text-[#17151F] hover:bg-[#F1EFF6] disabled:opacity-30";
  return (
    // On a computer the player is one low row (picture and name | bar and buttons), so the songs keep the room.
    <div className={cn("border-t border-[#ECEAF1] bg-white px-3 sm:px-4 pt-3 pb-2 space-y-2 lg:space-y-0 lg:items-center lg:gap-6 lg:px-7 lg:py-2.5", q.song ? "lg:flex" : "hidden")} role="region" aria-label="Player">
      <div className="flex gap-3 items-start lg:items-center lg:w-[40%] lg:flex-shrink-0">
        {/* The YouTube player stays on screen (as YouTube asks) — a small picture of the song. */}
        {/* Space kept in the row while the picture is full screen, so nothing jumps. */}
        <div className="relative w-[148px] sm:w-[200px] lg:w-[132px] aspect-video flex-shrink-0">
          <CleanVideo q={q} host={host} brand={brand} thumb={song.thumb}
            labels={{ full: labels.full ?? "Full screen", exitFull: labels.exitFull ?? "Exit full screen", play: labels.play, pause: labels.pause, seek: labels.seek }}
            className="absolute inset-0 rounded-[10px]" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[11.5px] font-bold uppercase tracking-wide inline-flex items-center gap-1.5" style={{ color: q.broken ? "#C2304F" : brand }}>
            {!q.broken && <Bars color={brand} still={q.state !== "playing"} />}{q.broken ? labels.cantPlay : q.state === "playing" ? "Playing now" : q.state === "loading" ? "Loading…" : "Paused"}
          </p>
          <p className="text-[14px] font-bold text-[#17151F] leading-snug line-clamp-2">{song.title}</p>
          {song.channel && <p className="text-[12px] text-[#6B6680] truncate">{song.channel}</p>}
        </div>
        <button type="button" onClick={q.stop} aria-label={labels.close} className="w-9 h-9 -mr-1 rounded-full flex items-center justify-center text-[#6B6680] hover:bg-[#F1EFF6] flex-shrink-0"><X className="w-4 h-4" /></button>
      </div>

      <div className="space-y-2 lg:space-y-1 lg:flex-1 lg:min-w-0">
      {q.broken ? (
        <p className="text-[12.5px] text-[#4A4658] flex items-center gap-2 flex-wrap">
          <span className="flex-1 min-w-[160px]">{labels.failed}</span>
          <a href={song.url} target="_blank" rel="noreferrer" className="h-9 px-3.5 rounded-full border border-[#E6E3EC] text-[13px] font-semibold text-[#17151F] inline-flex items-center gap-1.5"><ExternalLink className="w-3.5 h-3.5" />{labels.youtube}</a>
        </p>
      ) : (
        <div className="flex items-center gap-2">
          <span className="w-10 text-right text-[12px] tabular-nums text-[#4A4658]">{clock(shown)}</span>
          <input type="range" min={0} max={max} step={0.5} value={Math.min(shown, max)} aria-label={labels.seek} aria-valuetext={`${clock(shown)} of ${clock(q.dur)}`}
            onChange={e => setDrag(Number(e.target.value))}
            onPointerUp={() => { if (drag !== null) { q.seek(drag); setDrag(null); } }}
            onKeyUp={() => { if (drag !== null) { q.seek(drag); setDrag(null); } }}
            onBlur={() => { if (drag !== null) { q.seek(drag); setDrag(null); } }}
            className="sp-seek flex-1 h-6 cursor-pointer touch-none"
            style={{ ["--sp-seek" as string]: brand, background: `linear-gradient(to right, ${brand} ${pct}%, #E6E3EC ${pct}%) center / 100% 4px no-repeat` }} />
          <span className="w-10 text-[12px] tabular-nums text-[#4A4658]">{clock(q.dur)}</span>
        </div>
      )}

      <div className="flex items-center gap-1">
        <button type="button" aria-label={labels.prev} disabled={!q.hasPrev} onClick={q.prev} className={iconBtn}><SkipBack className="w-5 h-5" fill="currentColor" /></button>
        <button type="button" aria-label={labels.back10} onClick={() => q.seek(q.time - 10)} className={cn(iconBtn, action ? "hidden min-[430px]:flex" : "hidden min-[360px]:flex")}><RotateCcw className="w-[18px] h-[18px]" /></button>
        <button type="button" aria-label={q.state === "playing" ? labels.pause : labels.play} onClick={q.toggle}
          className="w-12 h-12 rounded-full text-white flex items-center justify-center flex-shrink-0" style={{ backgroundColor: brand }}>
          {q.state === "playing" ? <Pause className="w-5 h-5" fill="currentColor" /> : <Play className="w-5 h-5 ml-0.5" fill="currentColor" />}
        </button>
        <button type="button" aria-label={labels.fwd10} onClick={() => q.seek(q.time + 10)} className={cn(iconBtn, action ? "hidden min-[430px]:flex" : "hidden min-[360px]:flex")}><RotateCw className="w-[18px] h-[18px]" /></button>
        <button type="button" aria-label={labels.next} disabled={!q.hasNext} onClick={q.next} className={iconBtn}><SkipForward className="w-5 h-5" fill="currentColor" /></button>
        {action && <div className="ml-auto min-w-0">{action}</div>}
      </div>
      </div>
    </div>
  );
}

/**
 * A clean video picture (Faisal 9-DEC-2026): YouTube's own buttons, title, share and logo never show over it.
 * The YouTube frame is three times taller than the box and centred, so its top and bottom bars sit outside the box,
 * and a clear layer on top takes every tap (tap = play / pause), so YouTube's hover buttons never come up.
 * One small button in the corner opens it full screen, with our own play, bar and close there.
 */
function useCleanVideo() {
  const box = useRef<HTMLDivElement | null>(null);
  const [full, setFull] = useState(false);
  const [chrome, setChrome] = useState(true);
  const hideAt = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wake = useCallback(() => {
    setChrome(true);
    if (hideAt.current) clearTimeout(hideAt.current);
    hideAt.current = setTimeout(() => setChrome(false), 2800);
  }, []);
  const enter = useCallback(() => {
    setFull(true); wake();
    const el = box.current as (HTMLDivElement & { webkitRequestFullscreen?: () => void }) | null;
    try {
      // Real full screen where the browser allows it (computer, Android, iPad); on iPhone the box fills the screen instead.
      if (el?.requestFullscreen) el.requestFullscreen().then(() => {
        try { (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.("landscape").catch(() => {}); } catch { /* not allowed */ }
      }).catch(() => {});
      else el?.webkitRequestFullscreen?.();
    } catch { /* stays as the screen-filling box */ }
  }, [wake]);
  const exit = useCallback(() => {
    setFull(false);
    try { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch { /* none */ }
    try { screen.orientation?.unlock?.(); } catch { /* none */ }
  }, []);
  useEffect(() => {
    if (!full) return;
    const onFs = () => { if (!document.fullscreenElement && !(document as Document & { webkitFullscreenElement?: Element }).webkitFullscreenElement) setFull(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopImmediatePropagation(); exit(); } };
    document.addEventListener("fullscreenchange", onFs);
    document.addEventListener("webkitfullscreenchange", onFs);
    window.addEventListener("keydown", onKey, true);
    return () => { document.removeEventListener("fullscreenchange", onFs); document.removeEventListener("webkitfullscreenchange", onFs); window.removeEventListener("keydown", onKey, true); };
  }, [full, exit]);
  useEffect(() => () => { if (hideAt.current) clearTimeout(hideAt.current); }, []);
  // A sheet that slid in keeps a transform, which would hold the full-screen box inside it: lift that while full.
  useEffect(() => {
    if (!full) return;
    const sheet = box.current?.closest<HTMLElement>(".sp-drawer");
    sheet?.classList.add("sp-fs-host");
    return () => sheet?.classList.remove("sp-fs-host");
  }, [full]);
  return { box, full, chrome, wake, enter, exit };
}

function CleanVideo({ q, host, brand, thumb, labels, className }: {
  q: Omit<PlayerApi, "host">; host: (el: HTMLDivElement | null) => void; brand: string; thumb: string;
  labels: { full: string; exitFull: string; play: string; pause: string; seek: string }; className?: string;
}) {
  const { box, full: fullOn, chrome: chromeOn, wake, enter, exit } = useCleanVideo();
  const [drag, setDrag] = useState<number | null>(null);
  const shown = drag ?? q.time, max = Math.max(q.dur, 1), pct = Math.min(100, (shown / max) * 100);
  const commit = () => { if (drag !== null) { q.seek(drag); setDrag(null); } };
  const playing = q.state === "playing";
  const full = fullOn && !!q.song;
  // Paused or loading: the controls stay up.
  const chrome = chromeOn || !playing;
  const v = { full, chrome, wake, enter, exit };
  const tap = () => {
    if (q.broken) return;
    if (v.full && !v.chrome) { v.wake(); return; }
    q.toggle(); if (v.full) v.wake();
  };
  return (
    <div ref={box} className={cn("overflow-hidden bg-black isolate", v.full ? "fixed inset-0 z-[300] rounded-none sp-fs-in" : className)}>
      {/* The frame is 3× taller than the box, so YouTube's top and bottom bars fall outside it. */}
      <div ref={host} className="absolute inset-x-0 top-[-100%] h-[300%] pointer-events-none [&>iframe]:w-full [&>iframe]:h-full" />
      {/* The song's picture covers the start, while YouTube still flashes its own play / pause sign; it fades out once it plays. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {thumb && <img src={thumb} alt="" aria-hidden className={cn("absolute inset-0 w-full h-full object-cover pointer-events-none transition-opacity duration-500",
        q.broken || q.state === "loading" || (q.state === "playing" && q.time - q.playFrom < 1.6) ? "opacity-100" : "opacity-0")} />}
      {/* Takes every tap, so YouTube's own buttons never appear. */}
      <button type="button" onClick={tap} aria-label={playing ? labels.pause : labels.play} tabIndex={v.full ? 0 : -1}
        className={cn("absolute inset-0 z-10 cursor-pointer", v.full && !v.chrome && "cursor-none")} />
      {q.state === "loading" && !q.broken && <span className="absolute inset-0 z-20 flex items-center justify-center bg-black/25 pointer-events-none"><Loader2 className={cn("text-white animate-spin", v.full ? "w-9 h-9" : "w-5 h-5")} /></span>}

      {!v.full && !q.broken && (
        <button type="button" onClick={v.enter} aria-label={labels.full}
          className="sp-press absolute z-20 right-1.5 bottom-1.5 w-7 h-7 rounded-full bg-black/55 backdrop-blur-sm text-white flex items-center justify-center ring-1 ring-white/15 hover:bg-black/75 transition-colors
            before:absolute before:-inset-2 before:content-['']">
          <Maximize2 className="w-3.5 h-3.5" aria-hidden />
        </button>
      )}

      {v.full && (
        <div className={cn("absolute inset-0 z-20 pointer-events-none transition-opacity duration-300", v.chrome ? "opacity-100" : "opacity-0")}>
          <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/60 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/75 to-transparent" />
          <div className="absolute top-[max(14px,env(safe-area-inset-top))] inset-x-4 flex items-start gap-3">
            <p className="flex-1 min-w-0 text-white text-[15px] font-semibold leading-snug line-clamp-2 drop-shadow">{q.song?.title}</p>
            <button type="button" onClick={v.exit} aria-label={labels.exitFull} tabIndex={v.chrome ? 0 : -1}
              className="sp-press pointer-events-auto w-11 h-11 rounded-full bg-white/15 backdrop-blur-md text-white flex items-center justify-center ring-1 ring-white/20 hover:bg-white/25 flex-shrink-0">
              <Minimize2 className="w-5 h-5" aria-hidden />
            </button>
          </div>
          {!playing && q.state !== "loading" && (
            <span className="absolute inset-0 flex items-center justify-center">
              <span className="w-[72px] h-[72px] rounded-full bg-white/15 backdrop-blur-md ring-1 ring-white/25 flex items-center justify-center sp-pop">
                <Play className="w-8 h-8 text-white ml-1" fill="currentColor" aria-hidden />
              </span>
            </span>
          )}
          <div className="absolute inset-x-4 bottom-[max(16px,env(safe-area-inset-bottom))] flex items-center gap-3 pointer-events-auto">
            <button type="button" onClick={() => { q.toggle(); v.wake(); }} aria-label={playing ? labels.pause : labels.play} tabIndex={v.chrome ? 0 : -1}
              className="sp-press w-12 h-12 rounded-full text-white flex items-center justify-center flex-shrink-0 shadow-lg" style={{ backgroundColor: brand }}>
              {playing ? <Pause className="w-5 h-5" fill="currentColor" aria-hidden /> : <Play className="w-5 h-5 ml-0.5" fill="currentColor" aria-hidden />}
            </button>
            <span className="w-10 text-right text-[12.5px] tabular-nums text-white/85">{clock(shown)}</span>
            <input type="range" min={0} max={max} step={0.5} value={Math.min(shown, max)} aria-label={labels.seek} aria-valuetext={`${clock(shown)} of ${clock(q.dur)}`} tabIndex={v.chrome ? 0 : -1}
              onChange={e => { setDrag(Number(e.target.value)); v.wake(); }} onPointerUp={commit} onKeyUp={commit} onBlur={commit}
              className="sp-seek flex-1 min-w-0 h-6 cursor-pointer touch-none"
              style={{ ["--sp-seek" as string]: "#fff", background: `linear-gradient(to right, #fff ${pct}%, rgba(255,255,255,.28) ${pct}%) center / 100% 4px no-repeat` }} />
            <span className="w-10 text-[12.5px] tabular-nums text-white/85">{clock(q.dur)}</span>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * A small player that opens right under the song that plays (studio song pickers): the picture, a bar to drag,
 * back / play / forward. Render it once, under the row whose song is on.
 */
export function InlinePlayer({ p, color = "#0B7F60" }: { p: PlayerApi; color?: string }) {
  const [drag, setDrag] = useState<number | null>(null);
  const { host, ...q } = p;
  const shown = drag ?? q.time;
  const max = Math.max(q.dur, 1);
  const pct = Math.min(100, (shown / max) * 100);
  const commit = () => { if (drag !== null) { q.seek(drag); setDrag(null); } };
  const btn = "w-9 h-9 rounded-full flex items-center justify-center text-[#17151F] hover:bg-white disabled:opacity-30 flex-shrink-0";
  return (
    <div className="mt-1.5 rounded-[12px] bg-[#EEF6F3] p-2 flex gap-2.5 items-center" role="region" aria-label="Player">
      <div className="relative w-[112px] sm:w-[144px] aspect-video rounded-[8px] overflow-hidden bg-black flex-shrink-0">
        <div ref={host} className="absolute inset-0 [&>iframe]:w-full [&>iframe]:h-full" />
        {q.state === "loading" && <span className="absolute inset-0 flex items-center justify-center bg-black/30 pointer-events-none"><Loader2 className="w-4 h-4 text-white animate-spin" /></span>}
      </div>
      <div className="flex-1 min-w-0 space-y-1">
        {q.broken ? (
          <p className="text-[12px] text-[#4A4658]">This song can&apos;t play here. <a href={q.song?.url} target="_blank" rel="noreferrer" className="font-semibold text-[#0A7259] underline">Open it on YouTube</a></p>
        ) : (
          <div className="flex items-center gap-1.5">
            <span className="w-9 text-right text-[11.5px] tabular-nums text-[#4A4658]">{clock(shown)}</span>
            <input type="range" min={0} max={max} step={0.5} value={Math.min(shown, max)} aria-label="Song position" aria-valuetext={`${clock(shown)} of ${clock(q.dur)}`}
              onChange={e => setDrag(Number(e.target.value))} onPointerUp={commit} onKeyUp={commit} onBlur={commit}
              className="sp-seek flex-1 min-w-0 h-6 cursor-pointer touch-none"
              style={{ ["--sp-seek" as string]: color, background: `linear-gradient(to right, ${color} ${pct}%, #D5E3DE ${pct}%) center / 100% 4px no-repeat` }} />
            <span className="w-9 text-[11.5px] tabular-nums text-[#4A4658]">{clock(q.dur)}</span>
          </div>
        )}
        <div className="flex items-center gap-0.5">
          <button type="button" aria-label="Previous song" disabled={!q.hasPrev} onClick={q.prev} className={btn}><SkipBack className="w-4 h-4" fill="currentColor" /></button>
          <button type="button" aria-label="Back 10 seconds" onClick={() => q.seek(q.time - 10)} className={cn(btn, "hidden sm:flex")}><RotateCcw className="w-4 h-4" /></button>
          <button type="button" aria-label={q.state === "playing" ? "Pause" : "Play"} onClick={q.toggle}
            className="w-10 h-10 rounded-full text-white flex items-center justify-center flex-shrink-0" style={{ backgroundColor: color }}>
            {q.state === "playing" ? <Pause className="w-4 h-4" fill="currentColor" /> : <Play className="w-4 h-4 ml-0.5" fill="currentColor" />}
          </button>
          <button type="button" aria-label="Forward 10 seconds" onClick={() => q.seek(q.time + 10)} className={cn(btn, "hidden sm:flex")}><RotateCw className="w-4 h-4" /></button>
          <button type="button" aria-label="Next song" disabled={!q.hasNext} onClick={q.next} className={btn}><SkipForward className="w-4 h-4" fill="currentColor" /></button>
          <button type="button" aria-label="Close the player" onClick={q.stop} className={cn(btn, "ml-auto text-[#6B6680]")}><X className="w-4 h-4" /></button>
        </div>
      </div>
    </div>
  );
}

/**
 * The player bar at the bottom of the page while a song is on: back / pause / next, the song's name, and a bar to drag
 * to any moment. The video itself stays in the song's card, so no card changes its size.
 * Used by the Music Library and by Music Selection.
 * Faisal 12-DEC-2026: two more buttons — find the song that plays on the page (after scrolling away or opening
 * another folder), and open it on YouTube.
 */
export function PlayerBar({ p, onFind }: { p: Omit<PlayerApi, "host">; /** Take the page to the playing song's card */ onFind?: () => void }) {
  const [drag, setDrag] = useState<number | null>(null);
  if (!p.song) return null;
  const shown = drag ?? p.time, max = Math.max(p.dur, 1), pct = Math.min(100, (shown / max) * 100);
  const commit = () => { if (drag !== null) { p.seek(drag); setDrag(null); } };
  const btn = "sp-press w-10 h-10 rounded-full flex items-center justify-center text-white hover:bg-white/10 disabled:opacity-30 flex-shrink-0";
  const seek = p.broken ? (
            <p className="text-[12.5px] text-[#B9D2CC]">This song can&apos;t play here. <a href={p.song.url} target="_blank" rel="noreferrer" className="font-semibold text-white underline">Open it on YouTube</a></p>
          ) : (
            <div className="flex items-center gap-2">
              <span className="w-9 text-right text-[11.5px] tabular-nums text-[#B9D2CC]">{clock(shown)}</span>
              <input type="range" min={0} max={max} step={0.5} value={Math.min(shown, max)} aria-label="Song position" aria-valuetext={`${clock(shown)} of ${clock(p.dur)}`}
                onChange={e => setDrag(Number(e.target.value))} onPointerUp={commit} onKeyUp={commit} onBlur={commit}
                className="sp-seek flex-1 min-w-0 h-6 cursor-pointer touch-none"
                style={{ ["--sp-seek" as string]: "#3CCB9C", background: `linear-gradient(to right, #3CCB9C ${pct}%, rgba(255,255,255,.22) ${pct}%) center / 100% 4px no-repeat` }} />
              <span className="w-9 text-[11.5px] tabular-nums text-[#B9D2CC]">{clock(p.dur)}</span>
            </div>
          );
  const name = <><Bars color="#3CCB9C" still={p.state !== "playing"} /><span className="truncate">{p.song.title}</span></>;
  const url = p.song.url;
  return (
    <div role="region" aria-label="Player" className="sp-player-in fixed z-[55] left-1/2 bottom-[calc(env(safe-area-inset-bottom)+92px)] lg:bottom-5 w-[min(94vw,760px)] rounded-[22px] bg-[#0F2E2A] text-white px-3 py-2.5 shadow-[0_22px_50px_-18px_rgba(15,46,42,.7)]">
      <div className="flex items-center gap-1 sm:gap-2">
        <button type="button" aria-label="Previous song" disabled={!p.hasPrev} onClick={p.prev} className={btn}><SkipBack className="w-4 h-4" fill="currentColor" /></button>
        <button type="button" aria-label={p.state === "playing" ? "Pause" : "Play"} onClick={p.toggle} className="sp-press w-11 h-11 rounded-full bg-[#3CCB9C] text-[#0F2E2A] flex items-center justify-center flex-shrink-0">
          {p.state === "loading" ? <Loader2 className="w-5 h-5 animate-spin" /> : p.state === "playing" ? <Pause className="w-5 h-5" fill="currentColor" /> : <Play className="w-5 h-5 ml-0.5" fill="currentColor" />}
        </button>
        <button type="button" aria-label="Next song" disabled={!p.hasNext} onClick={p.next} className={btn}><SkipForward className="w-4 h-4" fill="currentColor" /></button>
        {/* On a phone the name has its own line under the buttons, so it stays readable. */}
        <div className="flex-1 min-w-0 px-1.5">
          <p className="hidden sm:flex text-[13.5px] font-bold truncate items-center gap-2">{name}</p>
          <div className="hidden sm:block">{seek}</div>
        </div>
        {onFind && <button type="button" aria-label="Show this song on the page" title="Show this song on the page" onClick={onFind} className={btn}><LocateFixed className="w-4 h-4" /></button>}
        <button type="button" aria-label="Copy the song's link" title="Copy link" onClick={() => copySongLink(url)} className={btn}><Copy className="w-4 h-4" /></button>
        <a href={p.song.url} target="_blank" rel="noreferrer" aria-label="Open on YouTube" title="Open on YouTube" className={btn}><ExternalLink className="w-4 h-4" /></a>
        <span className="w-px h-6 bg-white/15 mx-0.5 flex-shrink-0" aria-hidden />
        <button type="button" aria-label="Close the player" onClick={p.stop} className={btn}><X className="w-4 h-4" /></button>
      </div>
      <div className="sm:hidden px-1 pt-1.5"><p className="px-1 text-[13.5px] font-bold flex items-center gap-2 min-w-0">{name}</p>{seek}</div>
    </div>
  );
}
