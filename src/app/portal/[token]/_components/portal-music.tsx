"use client";

/**
 * The client's "choose your music" screen, inside the client portal.
 * One part at a time (Holud, Wedding, Teaser…): listen, add, put in order, add a note.
 * Every change saves by itself. Sending shows the whole list first and warns about empty parts.
 */
import { createPortal } from "react-dom";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, CheckCircle2, ChevronDown, Loader2, Pencil, Lock, Mic2, Music2, Pause, Piano, Play, Plus, Send, Star, X,
} from "lucide-react";
import { Bars, PlayerDock, clock, usePlayer } from "@/components/music/song-player";

/** Songs a folder shows before "See all". */
const FIRST = 3;
import { cn } from "@/lib/utils";
import { portalMusicApi, type SelectApi } from "@/lib/select-api";
import { NEED_CODE, isRefusal, keepHere, readKept, sendPick, soon, useHasKept, useLeaveGuard } from "@/lib/kept-draft";
import { LeaveUnsaved, NotSavedBar } from "@/components/public/not-saved";
import { isRec } from "@/lib/use-section";
import { useBackClose } from "@/lib/back-stack";
import { EMPTY_CATALOG, NOTE_MAX, NOTE_TAGS, joinNote, searchSongs, splitNote, splitSongs, toggleNoteTag, youtubeIdOf, type ClientGroup, type ClientMusic, type MusicPick, type MusicSong, limitOf, songKeyOf } from "@/lib/music";

const T = {
    card: "Choose your music", cardSub: "Tell us the songs you want in your videos", open: "Choose songs", see: "See your songs", change: "Change songs",
    done: (a: number, b: number) => `${a} of ${b} videos done`, sent: "Sent to the studio", sentOn: (d: string) => `Sent on ${d}`,
    yours: "Your choices", upTo: (n: number) => (n === 1 ? "One song for this video." : n ? `Up to ${n} songs. The first one is your first choice.` : "Choose as many songs as you like. The first one is your first choice."), none: "No song yet. Add one from below.",
    note: "Your own note — e.g. start from 1:20", addNote: "Add a note", moreNote: "Edit note", closeNote: "Close", saveNote: "Save note", noteHelp: "Tap what fits. The studio's editor will see it.", removeNote: (n: string) => `Remove the note: ${n}`,
    own: "Add your own song", ownHint: "Not in the list? Paste its YouTube link, or just write the song's name.", ownHow: "Open the song on YouTube → Share → Copy link → paste here", ownByName: "Add by name", ownNameHelp: "No link? Add it by its name and the singer. A link is better: the studio then knows the exact song.", ownFind: "Find it on YouTube", notAdded: "This song is not added yet", addIt: "Add it", leaveOut: "Leave it out", manyFound: (n: number) => `This looks like ${n} songs. Each song needs its own place, so the editor gets every one right.`, addMany: (n: number) => `Add as ${n} songs`, oneSong: "It’s one song", manyAdded: (n: number, left: number, cap: number) => left ? `${n} added. ${left} more did not fit: this video takes up to ${cap} song${cap === 1 ? "" : "s"}. ${left === 1 ? "It is" : "They are"} still in the box: remove a song first to add ${left === 1 ? "it" : "them"}.` : `${n} song${n === 1 ? "" : "s"} added, each in its own place.`, manyFailed: (n: number) => `${n} link${n === 1 ? "" : "s"} could not be added. Check ${n === 1 ? "it" : "them"} and try again.`, byName: "You wrote this name", paste2: "Link or song name", noteFor: "Note",
    paste: "Paste a YouTube link", add: "Add", ideas: "Suggested by the studio", studioPick: "From the suggestions", srcPicks: "StuPanel pick", fromStudio: "From the studio", srcCommunity: "Popular with other couples", srcClients: "Chosen by other clients", findIdea: "Search these songs", all: "All", sung: "With singing", inst: "Instrumental", soundLabel: "Show songs", noSound: "No song of this kind here. Choose All to see every song.", noIdea: "No song with that name here. You can paste your own YouTube link above.", added: "Added", listen: "Listen",
    full: (n: number) => n === 1 ? "You already chose the song for this video. To use this one instead, remove it first." : `You already chose ${n} songs for this video. To add this one, remove one of your picks first.`, seePicks: "My picks", limit: (n: number) => `${n} of ${n} chosen`, dup: "This song is already in this part.",
    usedIn: (p: string) => `Already chosen for ${p}`, alsoIn: (p: string) => `Also in ${p}`, moveHere: "Move it here", keepThere: "Keep it there", movedFrom: (p: string, n: number, cap: number) => `Moved here from ${p}${cap ? ` · ${n} of ${cap}` : ""}`,
    inOther: "In another video", onceWhy: "Each song can be used for one video only.", takenLeft: (n: number) => `${n === 1 ? "One song is" : `${n} songs are`} already chosen for another video and still in the box. Add ${n === 1 ? "it" : "one"} alone to move it here.`, notKept: (s: string, p: string) => `“${s}” is already chosen for ${p}, so it was not added here.`,
    notSent: "Not sent. Check your internet and try again.", notAsked: "Your request was not sent. What you wrote is still here. Please try again.",
    saving: "Saving…", saved: "Saved", notSaved: "Not saved — check your internet", next: "Next video", back: "Back", review: "Review & send",
    reviewTitle: "Check your songs", reviewSub: "This is what the studio will get.", empty: "No song chosen — the studio will pick one", warn: (l: string) => `You have not chosen a song for: ${l}. You can still send — the studio will choose for those.`,
    anyNote: "Anything else about the music? (optional)", send: "Send to the studio", sending: "Sending…", after: "After sending, the list is locked. You can ask the studio to open it again.",
    locked: "Your songs are with the studio", lockedSub: "Need a change? Ask the studio to open it again.", ask: "Ask to change", why: "What do you want to change? (optional)", askSend: "Send request", asked: "Request sent — the studio will open it for you.",
    pickFor: (p: string) => `Pick for ${p}`, pickThis: "Pick this song", addedTo: (n: number, cap: number) => cap ? `Added to your choices · ${n} of ${cap}` : `Added to your choices · ${n}`, allChosen: (cap: number) => `All ${cap} chosen for this video`, chosenAll: (n: number) => `${n} of ${n} chosen`, progress: (a: number, b: number) => `${a} of ${b} videos have songs`, studioChooses: "The studio will choose", nSongs: (n: number) => `${n} song${n === 1 ? "" : "s"}`,
    noteLabel: "Anything else about the music?", sentTitle: "Sent to the studio!", sentText: (p: string) => `Your songs for ${p} are with the studio now. You can see them here any time.`, doneBtn: "Done",
    swipe: "Swipe left or right to move between videos", yourSongs: "Your songs", edit: "Edit", seeAll: (n: number) => `See all ${n} songs`, less: "Show less", picked: "Picked", yourPick: (n: number) => `Your ${n === 1 ? "1st" : n === 2 ? "2nd" : n === 3 ? "3rd" : `${n}th`} pick`,
    play: "Play", pause: "Pause", prev: "Previous song", nextSong: "Next song", back10: "Back 10 seconds", fwd10: "Forward 10 seconds", seek: "Song position",
    failed: "It may not be allowed to play outside YouTube. Open it there to listen.", cantPlay: "Can't play here", tapHint: "Tap a song to listen", playingNow: "Playing now", forYou: "Picked for you",
    first: "1st choice", order: (n: number) => `${n}${n === 2 ? "nd" : n === 3 ? "rd" : "th"} choice`, up: "Move up", down: "Move down", remove: "Remove", close: "Close", youtube: "Open on YouTube", songs: (n: number) => `${n} song${n === 1 ? "" : "s"}`,
} as const;

const fmt = (d: string | null) => d ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(new Date(d)) : "";

/** Folder colours on the client's music page, after the studio's own colour for the first folder. */
const FOLDER_TONES = ["#9B3F72", "#A9640F", "#2F5DA8", "#0E7C86", "#B5473A", "#6B4FA8"];

function Thumb({ song, onPlay, playing, label }: { song: MusicSong; onPlay: () => void; playing: boolean; label: string }) {
  return (
    <button type="button" onClick={onPlay} aria-label={`${label}: ${song.title}`}
      className="relative w-[72px] h-[46px] rounded-[10px] overflow-hidden flex-shrink-0 bg-[#EEEBF4]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={song.thumb} alt="" className="w-full h-full object-cover" loading="lazy" />
      <span className={cn("absolute inset-0 flex items-center justify-center", playing ? "bg-black/55" : "bg-black/25")}>
        <span className="w-6 h-6 rounded-full bg-white/95 flex items-center justify-center">{playing ? <Pause className="w-3 h-3 text-[#17151F]" fill="currentColor" /> : <Play className="w-3 h-3 text-[#17151F] ml-0.5" fill="currentColor" />}</span>
      </span>
    </button>
  );
}

/** The music card. Inside the portal it uses the portal link; a direct link (/m/…) passes its own api and opens at once. */
export function PortalMusic({ token, api, music, brand, onChanged, onRefresh, autoOpen, hero }: {
  /** Reads `music` again while the songs stay open (the studio opened or closed the choice meanwhile). */ onRefresh?: () => void;
  token?: string; api?: SelectApi; music: ClientMusic; brand: string; onChanged: () => void; autoOpen?: boolean;
  /** The music link's own page: progress and one big button instead of the portal's small row. */
  hero?: boolean;
}) {
  const [open, setOpen] = useState(!!autoOpen);
  const sheetApi = useMemo(() => api ?? portalMusicApi(token ?? "", music.bookingId), [api, token, music.bookingId]);
  const t = T;
  const sent = music.status === "submitted";
  const left = useHasKept(sheetApi.url("")) && !open && <p role="status" className={cn("text-[12.5px] font-semibold text-[#8A5200]", hero ? "mt-3 text-center" : "mx-4 sm:mx-5 -mt-2 mb-4 px-1")}>Your last songs are not saved yet. Open it to save them.</p>;

  const sheet = open && createPortal(<MusicSheet api={sheetApi} music={music} brand={brand} onRefresh={onRefresh}
    onClose={() => { setOpen(false); onChanged(); }} />, document.body);

  if (hero) {
    const { filled, parts, total } = music.counts;
    const pct = parts ? Math.round((filled / parts) * 100) : 0;
    return (
      <>
        <div className="px-5 pb-5">
          {sent ? (
            <div className="rounded-[18px] bg-[#E7F5EE] px-4 py-3.5 flex items-center gap-3">
              <CheckCircle2 className="w-6 h-6 text-[#17754D] flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-[14.5px] font-bold text-[#14613F]">{t.sent}</p>
                <p className="text-[12.5px] text-[#14613F]">{total} song{total === 1 ? "" : "s"} for {filled} of {parts} videos</p>
              </div>
            </div>
          ) : (
            <div>
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-[13px] font-semibold text-[#33303F]">{total ? t.done(filled, parts) : `${parts} video${parts === 1 ? "" : "s"} to choose songs for`}</p>
                {total > 0 && <p className="text-[12.5px] text-[#6B6680] tabular-nums">{total} song{total === 1 ? "" : "s"}</p>}
              </div>
              <div className="mt-2 h-2 rounded-full bg-[#ECEAF1] overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={parts} aria-valuenow={filled} aria-label="Videos with songs">
                <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.max(pct, total ? 6 : 0)}%`, backgroundColor: brand }} />
              </div>
            </div>
          )}
          <button type="button" onClick={() => setOpen(true)}
            className="mt-4 w-full h-12 rounded-full text-white text-[15px] font-bold inline-flex items-center justify-center gap-2 hover:opacity-90 active:scale-[.99] transition"
            style={{ backgroundColor: brand, boxShadow: `0 10px 24px -12px ${brand}` }}>
            <Music2 className="w-[18px] h-[18px]" />{sent ? t.see : total ? t.change : t.open}
          </button>
          {left}
        </div>
        {sheet}
      </>
    );
  }

  return (
    <>
      <div className="mx-4 sm:mx-5 mb-4 rounded-2xl p-3.5 flex items-center gap-3" style={{ backgroundColor: `${brand}12` }}>
        <span className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 text-white" style={{ backgroundColor: brand }}>
          <Music2 className="w-5 h-5" />
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold text-[#17151F]">{sent ? "Your music" : t.card}</p>
          <p className="text-xs text-[#4A4658]">
            {sent ? <span className="inline-flex items-center gap-1 text-[#17754D] font-semibold"><CheckCircle2 className="w-3.5 h-3.5" />{t.sent}</span>
              : music.counts.total ? t.done(music.counts.filled, music.counts.parts) : t.cardSub}
          </p>
        </div>
        <button type="button" onClick={() => setOpen(true)}
          className="h-10 px-4 rounded-full text-white text-sm font-semibold flex-shrink-0 hover:opacity-90" style={{ backgroundColor: brand }}>
          {sent ? t.see : music.counts.total ? t.change : t.open}
        </button>
      </div>
      {left}
      {/* On the page itself — inside the program card a transform would trap the full-screen sheet. */}
      {sheet}
    </>
  );
}

type Draft = { picks: Record<string, MusicPick[]>; note: string };
/** Songs that were not saved when the page was left, only when they can be read. */
function keptSongs(key: string): Draft | null {
  const v = readKept(key);
  return isRec(v) && typeof v.note === "string" && isRec(v.picks) && Object.values(v.picks).every(l => Array.isArray(l) && l.every(x => isRec(x) && typeof x.youtubeId === "string" && typeof x.title === "string")) ? v as unknown as Draft : null;
}

function MusicSheet({ api, music, brand, onClose, onRefresh }: {
  api: SelectApi; music: ClientMusic; brand: string; onClose: () => void; onRefresh?: () => void;
}) {
  const t = T;
  const key = api.url("");
  const [start] = useState(() => keptSongs(key));
  const [picks, setPicks] = useState<Record<string, MusicPick[]>>(music.status === "open" && start ? start.picks : music.picks);
  const [status, setStatus] = useState(music.status);
  const [note, setNote] = useState((music.status === "open" ? start?.note : undefined) ?? music.clientNote ?? "");
  const [step, setStep] = useState(0); // parts.length = review
  const player = usePlayer({ bare: true });
  /** The song group open in this part (hand-picked first). */
  const [opened, setOpened] = useState<string[]>([]);
  const [link, setLink] = useState("");
  /** Several songs typed into the one box (a list, commas, two links…): offered as separate songs. */
  const many = useMemo(() => splitSongs(link), [link]);
  /** The chosen song whose ready notes are open. */
  const [noteOpen, setNoteOpen] = useState("");
  /** Search inside the suggestions of the part that is open. */
  const [find, setFind] = useState("");
  /** Sound filter: every song, only songs with singing, or music only. */
  const [sound, setSound] = useState<"" | "sung" | "inst">("");
  const [adding, setAdding] = useState(false);
  const [msg, setMsg] = useState("");
  /** A short note after a song is added (Faisal 9-DEC-2026 audit): where it went, and "Next video" once this one is full. */
  const [added, setAdded] = useState<{ n: number; full: boolean; at: number; from?: string } | null>(null);
  /** Each song for one video only (the studio's tick), and which uploads are the same song. */
  const [once, setOnce] = useState(!!music.songOnce);
  const [same, setSame] = useState<Record<string, string>>(music.same ?? {});
  /** A song that another video already has: move it here, or leave it there? */
  const [ask, setAsk] = useState<{ song: MusicPick; typed: boolean } | null>(null);
  /** Moving on with a song typed but not added yet: the step it was going to, asked first so the song is not lost. */
  const [going, setGoing] = useState<number | null>(null);
  const addedSeq = useRef(0);
  useEffect(() => { if (!added) return; const id = setTimeout(() => setAdded(null), added.full ? 6000 : 2600); return () => clearTimeout(id); }, [added]);
  const [save, setSave] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [sending, setSending] = useState(false);
  const [asking, setAsking] = useState(false);
  const [why, setWhy] = useState("");
  const [asked, setAsked] = useState(!!music.reopenRequestedAt);
  // When they sent it: set fresh on Send (an older send date may still be on the page).
  const [sentAt, setSentAt] = useState<string | null>(music.status === "open" ? null : music.submittedAt ?? null);
  /** The "sent" moment after Send to the studio. */
  const [sentPop, setSentPop] = useState(false);
  /** Which way the part slid in (swipe / next / back), for the slide animation. */
  const [dir, setDir] = useState<"l" | "r" | "">("");
  const touch = useRef<{ x: number; y: number; t: number } | null>(null);
  const scroller = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  /** Not with the studio yet. `latest` is always the newest choice, also before the screen is drawn again. */
  const dirty = useRef(!!start);
  const latest = useRef<Draft>({ picks, note });
  const [unsaved, setUnsaved] = useState(!!start), [whyNot, setWhyNot] = useState("");
  /** StuPanel said no (sent from another phone…): it waits for the client to decide. */
  const refused = useRef(false);
  const keepIt = useCallback(() => { setUnsaved(dirty.current); keepHere(key, dirty.current ? latest.current : null); }, [key]);
  const commit = useCallback((next: Partial<Draft>, mine = true) => {
    latest.current = { ...latest.current, ...next };
    if (mine) dirty.current = true;
    setPicks(latest.current.picks); setNote(latest.current.note); keepIt();
  }, [keepIt]);
  const [leaving, setLeaving] = useState<"" | "wait" | "ask">("");
  const [askErr, setAskErr] = useState("");

  const parts = music.parts;
  const [swiped] = useState(() => { try { return localStorage.getItem("sp-music-swiped") === "1"; } catch { return false; } });
  const locked = status !== "open";
  const part = parts[Math.min(step, parts.length - 1)];
  const list = picks[part.key] ?? [];
  const review = step >= parts.length;
  /** This video already has as many songs as the studio allows. */
  const cap = limitOf(part, music.perPart);
  const full = !!cap && (picks[part.key]?.length ?? 0) >= cap;
  // A message goes away by itself after a while.
  useEffect(() => { if (!msg) return; const id = setTimeout(() => setMsg(""), 6000); return () => clearTimeout(id); }, [msg]);
  const goTo = (i: number, leave = false) => {
    if (i === step || i < 0 || i > parts.length) return;
    if (!leave && !locked && step < parts.length && link.trim().length >= 2) { setMsg(""); setAsk(null); setAdded(null); setGoing(i); return; }
    setGoing(null); setLink("");
    setDir(i > step ? "l" : "r"); setStep(i); setMsg(""); setAsk(null); setAdded(null); setOpened([]); setFind("");
    // A new video starts at its top, not halfway down where the last one was left.
    scroller.current?.scrollTo({ top: 0 });
  };
  const goNext = () => goTo(step + 1);
  // The part on screen keeps its tab in view (after a swipe or Next part).
  useEffect(() => { tabRefs.current[step]?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" }); }, [step]);
  /** Swipe left / right on the page changes the video (not while typing, dragging the bar or reviewing). */
  const onTouchStart = (e: React.TouchEvent) => {
    const el = e.target as HTMLElement;
    touch.current = el.closest("input, textarea, [data-noswipe]") ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY, t: e.timeStamp };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const s0 = touch.current; touch.current = null;
    if (!s0 || review || locked) return;
    const dx = e.changedTouches[0].clientX - s0.x, dy = e.changedTouches[0].clientY - s0.y;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.8 || e.timeStamp - s0.t > 800) return;
    const next = dx < 0 ? step + 1 : step - 1;
    if (next >= 0 && next < parts.length) { goTo(next); try { localStorage.setItem("sp-music-swiped", "1"); } catch { /* private mode */ } }
  };
  // The review list needs the room: the player closes there.
  useEffect(() => { if (review) player.stop(); }, [review]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = useMemo(() => parts.reduce((n, p) => n + (picks[p.key]?.length ?? 0), 0), [parts, picks]);
  const emptyParts = parts.filter(p => !(picks[p.key]?.length));

  const refresh = useRef(onRefresh);
  useEffect(() => { refresh.current = onRefresh; });
  /** What the studio has, as far as this page knows. */
  const saved = useRef<Draft>({ picks: music.picks, note: music.clientNote ?? "" });
  /** Which save of this page this is: one that is slow on its way never lands on top of a newer one. */
  const [by] = useState(() => Math.random().toString(36).slice(2, 12)), turn = useRef(0);
  const bodyOf = useCallback((d: Draft) => JSON.stringify({ picks: d.picks, clientNote: d.note, turn: { by, n: ++turn.current } }), [by]);
  /** true = saved, false = not saved, null = saved, but a song another video already has was left out. */
  const pushOnce = useCallback(async (): Promise<boolean | null> => {
    setSave("saving");
    const sent = latest.current, body = bodyOf(sent);
    const r = await sendPick(api.url(""), { method: "PUT", headers: api.headers({ "Content-Type": "application/json" }), body, keepalive: body.length < 60_000 }, 45_000);
    if (!r.ok) {
      // Kept here, and tried again by itself unless StuPanel said no.
      const no = isRefusal(r.status);
      refused.current = no && dirty.current; setWhyNot(r.status === 401 ? NEED_CODE : no ? r.why : "");
      setSave("error"); keepIt();
      if (no && r.status !== 401) refresh.current?.();
      return false;
    }
    // A change made while this was on its way is still to be saved.
    if (latest.current === sent) dirty.current = false;
    saved.current = sent; setWhyNot("");
    const d = r.data as { songOnce?: boolean; notKept?: { part: string; youtubeId: string; title: string; label: string }[] };
    // The studio may have changed its tick while this page was open.
    if (typeof d.songOnce === "boolean") setOnce(d.songOnce);
    if (d.notKept?.length) {
      const gone = d.notKept, left = (p: Draft["picks"]) => Object.fromEntries(Object.entries(p).map(([k, l]) => [k, l.filter(x => !gone.some(g => g.part === k && (g.youtubeId === x.youtubeId || (x.byName && g.title === x.title))))]));
      saved.current = { ...sent, picks: left(sent.picks) };
      commit({ picks: left(latest.current.picks) }, false);
      setMsg(T.notKept(gone[0].title, gone[0].label)); setSave("saved");
      return null;
    }
    setSave("saved"); keepIt();
    return true;
  }, [api, bodyOf, commit, keepIt]);
  /** One save at a time, until nothing is left. Asked for while one runs: the same answer, with the newest change in it. */
  const running = useRef<Promise<boolean | null> | null>(null);
  const flush = useCallback((): Promise<boolean | null> => {
    if (running.current) return running.current;
    const run = async () => {
      let out: boolean | null = true;
      while (dirty.current) {
        if (refused.current) return false;
        const r = await pushOnce();
        if (r === false) return false;
        if (r === null) out = null;
      }
      return out;
    };
    const mine = run().catch(() => false as const).finally(() => { if (running.current === mine) running.current = null; });
    running.current = mine;
    return mine;
  }, [pushOnce]);
  const retrySave = () => { refused.current = false; return flush(); };
  /** The client gives up what could not be saved: back to what the studio has. */
  const giveUp = () => { dirty.current = false; refused.current = false; setWhyNot(""); setSave("idle"); commit(saved.current, false); };

  // Save by itself, a moment after the last change
  useEffect(() => {
    if (!dirty.current || refused.current) return;
    const id = setTimeout(() => void flush(), 700);
    return () => clearTimeout(id);
  }, [picks, note, flush]);
  // Not saved (no internet): tried again every few seconds and as soon as the phone is back online.
  useEffect(() => {
    if (save !== "error") return;
    const again = () => void flush(), id = setInterval(again, 6000);
    window.addEventListener("online", again);
    return () => { clearInterval(id); window.removeEventListener("online", again); };
  }, [save, flush]);
  // Leaving the page (another app, closing the tab): the newest choice goes out at once, also beside one that is on its way.
  useEffect(() => {
    const go = () => {
      if (document.visibilityState !== "hidden" || !dirty.current || refused.current) return;
      if (!running.current) { void flush(); return; }
      const body = bodyOf(latest.current);
      void sendPick(api.url(""), { method: "PUT", headers: api.headers({ "Content-Type": "application/json" }), body, keepalive: body.length < 60_000 });
    };
    document.addEventListener("visibilitychange", go);
    return () => document.removeEventListener("visibilitychange", go);
  }, [api, bodyOf, flush]);
  // Closed another way (the phone's Back): the last change still goes to the studio.
  useEffect(() => () => { void flush(); }, [flush]);
  useLeaveGuard(save === "error" && unsaved);

  /** Nothing is thrown away by closing: it waits for the last save, and asks when that does not go through. */
  async function close(again = false) {
    if (leaving === "wait") return;
    if (!dirty.current) { onClose(); return; }
    setLeaving("wait");
    if ((await soon(again ? retrySave() : flush())) !== false) { setLeaving(""); onClose(); } else setLeaving("ask");
  }
  const shutNow = useRef(onClose);
  useEffect(() => { shutNow.current = onClose; });
  useEffect(() => { if (leaving === "ask" && !unsaved) shutNow.current(); }, [leaving, unsaved]);
  useBackClose(save === "error" && unsaved && leaving !== "ask", () => void close());

  // The studio opened the choice again, or it was sent from another phone, while this was open.
  const known = useRef(music.status);
  useEffect(() => {
    if (known.current === music.status) return;
    known.current = music.status;
    setStatus(music.status); setAsked(!!music.reopenRequestedAt); setSentAt(music.status === "open" ? null : music.submittedAt ?? null); setAsking(false); setStep(0);
    saved.current = { picks: music.picks, note: music.clientNote ?? "" };
    if (!dirty.current) commit({ picks: music.picks, note: music.clientNote ?? "" }, false);
    else if (music.status === "open") { refused.current = false; void flush(); }
  }, [music, commit, flush]);

  /** The other videos that have this song (only when each song is for one video). */
  const usedIn = (s: { youtubeId: string; title: string; byName?: boolean }, here = part.key, map = same) =>
    !once ? [] : parts.filter(p => p.key !== here && (picks[p.key] ?? []).some(x => songKeyOf(x, map) === songKeyOf(s, map)));
  const names = (l: { label: string }[]) => l.map(p => p.label).join(l.length > 2 ? ", " : " and ");
  const isSame = (a: MusicPick, b: { youtubeId: string; title: string; byName?: boolean }, map = same) => (once ? songKeyOf(a, map) === songKeyOf(b, map) : a.youtubeId === b.youtubeId);

  function change(next: MusicPick[]) {
    setMsg(""); setAsk(null);
    commit({ picks: { ...latest.current.picks, [part.key]: next } });
  }
  /** `typed` = it came from the "own song" box; `map` = the same-song list, when a link just added to it. */
  function addSong(s: MusicSong & { byName?: true }, from: "studio" | "client", typed = false, map = same) {
    setAsk(null);
    // As it is now: the link was looked up for a moment, and songs may have been added or taken out meanwhile.
    const list = latest.current.picks[part.key] ?? [];
    if (list.some(x => isSame(x, s, map))) { setMsg(t.dup); return false; }
    if (cap && list.length >= cap) { setMsg(t.full(cap)); return false; }
    const song: MusicPick = { youtubeId: s.youtubeId, title: s.title, channel: s.channel, thumb: s.thumb, url: s.url, from, ...(s.byName ? { byName: true as const } : {}) };
    if (usedIn(song, part.key, map).length) { setMsg(""); setAdded(null); setAsk({ song, typed }); return false; }
    change([...list, song]);
    addedSeq.current += 1;
    setAdded({ n: list.length + 1, full: !!cap && list.length + 1 >= cap, at: addedSeq.current });
    return true;
  }
  /** The song leaves the video it was in and comes to this one, with the note the client wrote. */
  function moveHere() {
    if (!ask) return;
    const { song, typed } = ask, from = usedIn(song);
    setAsk(null);
    if (cap && list.length >= cap) { setMsg(t.full(cap)); return; }
    const note = from.flatMap(p => picks[p.key] ?? []).find(x => isSame(x, song) && x.note)?.note;
    const gone = new Set(from.map(p => p.key));
    setMsg("");
    const p = latest.current.picks;
    commit({ picks: {
      ...Object.fromEntries(Object.entries(p).map(([k, l]) => [k, gone.has(k) ? l.filter(x => !isSame(x, song)) : l])),
      [part.key]: [...(p[part.key] ?? []), { ...song, ...(note ? { note } : {}) }],
    } });
    if (typed) setLink("");
    addedSeq.current += 1;
    setAdded({ n: list.length + 1, full: !!cap && list.length + 1 >= cap, at: addedSeq.current, ...(from.length ? { from: names(from) } : {}) });
  }
  function setNoteAt(i: number, v: string) { change(list.map((x, j) => (j === i ? { ...x, note: v } : x))); }
  function move(i: number, d: -1 | 1) {
    const j = i + d; if (j < 0 || j >= list.length) return;
    const next = [...list]; [next[i], next[j]] = [next[j], next[i]]; change(next);
  }

  async function addOwn() {
    const url = link.trim(); if (!url) return;
    if (cap && list.length >= cap) { setMsg(t.full(cap)); return; }
    setAdding(true); setMsg("");
    try {
      const r = await fetch(api.url("/lookup"), {
        method: "POST", headers: api.headers({ "Content-Type": "application/json" }), body: JSON.stringify({ url }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setMsg(Array.isArray(d.message) ? d.message[0] : d.message || "Could not add this link."); return; }
      const song: MusicSong = { youtubeId: d.youtubeId, title: d.title, channel: d.channel, thumb: `https://i.ytimg.com/vi/${d.youtubeId}/mqdefault.jpg`, url: `https://www.youtube.com/watch?v=${d.youtubeId}` };
      const map = typeof d.same === "string" ? { ...same, [d.youtubeId]: d.same } : same;
      if (map !== same) setSame(map);
      if (addSong(song, "client", true, map)) setLink("");
    } catch { setMsg(t.notSaved); } finally { setAdding(false); }
  }

  /** The client's own song by its name only (no link): the studio looks for it. */
  function addByName() {
    const song = byNameSong(link);
    if (!song) return;
    if (list.some(x => x.byName && x.title.toLowerCase() === song.title.toLowerCase())) { setMsg(t.dup); return; }
    if (addSong(song as MusicPick & { byName?: true }, "client", true)) setLink("");
  }

  /** A song by its name only, with a stand-in id made from the name (the server makes its own when it saves). */
  function byNameSong(raw: string): MusicPick | null {
    const name = raw.replace(/\s+/g, " ").trim().slice(0, 120);
    if (name.length < 2) return null;
    let h = 5381;
    for (const ch of name.toLowerCase()) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0;
    const id = `n_${h.toString(36).padStart(9, "0").slice(0, 9)}`;
    return { youtubeId: id, title: name, thumb: "", url: `https://www.youtube.com/results?search_query=${encodeURIComponent(name)}`, from: "client", byName: true };
  }

  /** Several songs typed into the one box: each goes in as its own song (links looked up, names as names). */
  async function addMany(typed: string[]) {
    const here = part.key;
    setAdding(true); setMsg("");
    const next = [...list];
    let added = 0, failed = 0, taken = 0;
    let map = same;
    const rest: string[] = [];
    try {
      for (const part of typed) {
        if (cap && next.length >= cap) { rest.push(part); continue; }
        let song: MusicPick | null = null;
        if (youtubeIdOf(part)) {
          const r = await fetch(api.url("/lookup"), { method: "POST", headers: api.headers({ "Content-Type": "application/json" }), body: JSON.stringify({ url: part }) }).catch(() => null);
          const d = r ? await r.json().catch(() => ({})) : {};
          if (!r?.ok || !d.youtubeId) { failed++; rest.push(part); continue; }
          if (typeof d.same === "string") map = { ...map, [d.youtubeId]: d.same };
          song = { youtubeId: d.youtubeId, title: d.title, channel: d.channel, thumb: `https://i.ytimg.com/vi/${d.youtubeId}/mqdefault.jpg`, url: `https://www.youtube.com/watch?v=${d.youtubeId}`, from: "client" };
        } else song = byNameSong(part);
        if (!song || next.some(x => isSame(x, song!, map) || (x.byName && song!.byName && x.title.toLowerCase() === song!.title.toLowerCase()))) continue;
        if (usedIn(song, here, map).length) { taken++; rest.push(part); continue; }
        next.push(song); added++;
      }
      if (map !== same) setSame(map);
      if (added) {
        // Songs added or taken out while the links were looked up stay as they are now.
        const now = latest.current.picks[here] ?? [], fresh = next.slice(list.length).filter(x => !now.some(y => isSame(y, x, map)));
        change([...now, ...fresh].slice(0, cap || undefined));
      }
      // What did not go in stays in the box, so nothing the client wrote is lost.
      setLink(rest.join(", "));
      const left = rest.length - failed - taken;
      setMsg([added || left ? t.manyAdded(added, left, cap) : "", taken ? t.takenLeft(taken) : "", failed ? t.manyFailed(failed) : ""].filter(Boolean).join(" "));
    } finally { setAdding(false); }
  }

  async function send() {
    if (sending) return;
    setSending(true); setMsg("");
    try {
      const ok = await flush();
      // Left out a song: its message is on the screen, and the client looks at the list once more.
      if (ok !== true) { if (ok === false) setMsg(whyNot || t.notSaved); return; }
      const r = await sendPick(api.url("/submit"), { method: "POST", headers: api.headers() });
      if (!r.ok) {
        setMsg(r.status === 401 ? NEED_CODE : r.why || t.notSent);
        // Sent already (the first answer did not arrive, or from another phone): show how it is.
        if (isRefusal(r.status) && r.status !== 401) onRefresh?.();
        return;
      }
      setStatus("submitted"); setSentAt(typeof r.data.submittedAt === "string" ? r.data.submittedAt : new Date().toISOString()); setStep(0); player.stop(); setSentPop(true);
    } finally { setSending(false); }
  }

  async function askReopen() {
    if (sending) return;
    setSending(true); setAskErr("");
    const r = await sendPick(api.url("/reopen"), { method: "POST", headers: api.headers({ "Content-Type": "application/json" }), body: JSON.stringify({ reason: why }) });
    setSending(false);
    if (r.ok) { setAsked(true); setAsking(false); return; }
    setAskErr(r.status === 401 ? NEED_CODE : r.why || t.notAsked);
    if (isRefusal(r.status) && r.status !== 401) onRefresh?.();
  }

  // Song groups for this part: hand-picked ones first, then one per song folder. Older servers send one list.
  const groups: ClientGroup[] = music.groups?.[part.key]
    ?? ((music.ideas[part.key] ?? []).length ? [{ id: "ideas", name: t.ideas, kind: "tag" as const, songs: music.ideas[part.key] }] : []);
  const everySong: ClientGroup["songs"] = [];
  for (const g of groups) for (const x of g.songs) if (!everySong.some(y => y.youtubeId === x.youtubeId)) everySong.push(x);
  // The sound filter only shows when these songs have both kinds.
  const instCount = everySong.filter(s => s.instrumental).length;
  const hasSound = instCount > 0 && instCount < everySong.length;
  const keep = (l: ClientGroup["songs"]) => (hasSound && sound ? l.filter(s => (sound === "inst") === !!s.instrumental) : l);
  const sections = groups;
  const searched = find.trim() ? keep(searchSongs(everySong, find, EMPTY_CATALOG).map(h => h.song)) : [];
  const isPlaying = (id: string) => player.isOn(id) && (player.state === "playing" || player.state === "loading");
  const pickedAt = (id: string) => list.findIndex(x => (once && !x.byName ? (same[x.youtubeId] ?? x.youtubeId) === (same[id] ?? id) : x.youtubeId === id));
  const groupOf = (id: string) => groups.find(g => g.songs.some(x => x.youtubeId === id));
  // Where each song comes from, so the client can tell the studio's own songs from the rest.
  const fromOf = (s: ClientGroup["songs"][number]) => (s.src === "picks" ? t.srcPicks : s.src === "community" ? t.srcCommunity : s.src === "clients" ? t.srcClients
    : groupOf(s.youtubeId)?.kind === "picked" ? s.channel ?? "" : [t.fromStudio, s.channel].filter(Boolean).join(" · "));
  // One suggested song: tap it to play (tap again to pause); + adds it.
  const ideaRow = (s: ClientGroup["songs"][number], queue: ClientGroup["songs"], place: string) => {
    const on = player.isOn(s.youtubeId) && player.place === place, at = pickedAt(s.youtubeId), other = at < 0 ? usedIn(s) : [];
    return (
      <li key={s.youtubeId} className={cn("rounded-2xl border p-2 flex items-center gap-2.5 transition-colors bg-white", !on && "border-[#F1EFF6]")}
        style={on ? { borderColor: brand, boxShadow: `0 0 0 1px ${brand}` } : undefined}>
        <button type="button" onClick={() => player.play(s, queue, place)} aria-label={`${isPlaying(s.youtubeId) ? t.pause : t.play}: ${s.title}`} aria-current={on ? "true" : undefined}
          className="flex items-center gap-2.5 min-w-0 flex-1 text-left">
          <span className="relative w-[72px] h-[46px] rounded-[10px] overflow-hidden flex-shrink-0 bg-[#EEEBF4]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={s.thumb} alt="" className="w-full h-full object-cover" loading="lazy" />
            <span className={cn("absolute inset-0 flex items-center justify-center", on ? "bg-black/55" : "bg-black/20")}>
              {on ? <Bars color="#fff" still={!isPlaying(s.youtubeId) || player.state === "loading"} /> : <span className="w-6 h-6 rounded-full bg-white/95 flex items-center justify-center"><Play className="w-3 h-3 text-[#17151F] ml-0.5" fill="currentColor" /></span>}
            </span>
          </span>
          <span className="min-w-0 flex-1">
            <span className="text-[13.5px] font-semibold leading-snug line-clamp-2 [overflow-wrap:anywhere]" style={{ color: on ? brand : "#17151F" }}>{s.title}</span>
            {other.length > 0 && <span className="text-xs font-semibold leading-snug text-[#8A5200] line-clamp-2">{t.usedIn(names(other))}</span>}
            <span className="block text-xs text-[#6B6680] truncate">
              {at >= 0 ? <span className="font-semibold text-[#17754D]">✓ {t.yourPick(at + 1)} · </span> : null}
              {on ? <span className="font-semibold" style={{ color: brand }}>{player.broken ? t.cantPlay : player.state === "loading" ? "…" : `${t.playingNow} · ${clock(player.time)}`}</span>
                : <>{s.instrumental && <span className="inline-flex items-center gap-0.5 mr-1 font-semibold text-[#0F5A4C]"><Piano className="w-3 h-3" aria-hidden />{t.inst} ·</span>}{fromOf(s)}</>}
            </span>
          </span>
        </button>
        {at >= 0
          ? <span className="w-10 h-10 rounded-full bg-[#E6F4EC] text-[#17754D] flex items-center justify-center flex-shrink-0" aria-label={t.picked}><Check className="w-5 h-5" /></span>
          : <button type="button" onClick={() => addSong(s, "studio")} aria-label={other.length ? `${t.usedIn(names(other))}. ${t.moveHere}: ${s.title}` : `${t.add}: ${s.title}`}
              className={cn("w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0", full || other.length ? "bg-[#EEEBF4] text-[#6B6680]" : "text-white")} style={full || other.length ? undefined : { backgroundColor: brand }}><Plus className="w-5 h-5" /></button>}
      </li>
    );
  };

  // a plain function (not a component) so typing a note never loses focus
  const songRow = (s: MusicPick, i: number) => {
    const { tags, text } = splitNote(s.note);
    const open = noteOpen === s.youtubeId;
    return (
    <li key={s.youtubeId} className="rounded-2xl bg-white border border-[#F1EFF6] p-2.5">
      <div className="flex items-center gap-2.5">
        <span className="w-6 h-6 rounded-full text-white text-[12px] font-bold flex items-center justify-center flex-shrink-0" style={{ backgroundColor: brand }}>{i + 1}</span>
        {s.byName
          ? <span className="w-[72px] h-[46px] rounded-[10px] flex items-center justify-center flex-shrink-0 bg-[#EEEBF4] text-[#6B6680]" aria-hidden><Music2 className="w-5 h-5" /></span>
          : <Thumb song={s} label={t.listen} playing={isPlaying(s.youtubeId)} onPlay={() => player.play(s, list.filter(x => !x.byName))} />}
        <div className="min-w-0 flex-1">
          <p className="text-[13.5px] font-semibold leading-snug line-clamp-2" style={{ color: player.isOn(s.youtubeId) ? brand : "#17151F" }}>{s.title}</p>
          <p className="text-xs text-[#6B6680] truncate">{i === 0 ? t.first : t.order(i + 1)}{s.byName ? ` · ${t.byName}` : s.from === "studio" ? ` · ${t.studioPick}` : ""}</p>
          {usedIn(s).length > 0 && <p className="text-xs font-semibold text-[#8A5200] line-clamp-2">{t.alsoIn(names(usedIn(s)))}</p>}
        </div>
        {/* Up / down stacked and one remove, so the song's name keeps the room on a phone (Faisal 9-DEC-2026 audit). */}
        {!locked && (
          <div className="flex items-center flex-shrink-0 -mr-1">
            {list.length > 1 && (
              <div className="flex flex-col">
                <button type="button" aria-label={t.up} disabled={i === 0} onClick={() => move(i, -1)} className="w-9 h-[26px] rounded-full flex items-center justify-center text-[#6B6680] hover:bg-[#F1EFF6] disabled:opacity-25"><ArrowUp className="w-4 h-4" /></button>
                <button type="button" aria-label={t.down} disabled={i === list.length - 1} onClick={() => move(i, 1)} className="w-9 h-[26px] rounded-full flex items-center justify-center text-[#6B6680] hover:bg-[#F1EFF6] disabled:opacity-25"><ArrowDown className="w-4 h-4" /></button>
              </div>
            )}
            <button type="button" aria-label={t.remove} onClick={() => change(list.filter((_, j) => j !== i))} className="w-10 h-10 rounded-full flex items-center justify-center text-[#C2304F] hover:bg-[#FEF5F7]"><X className="w-4 h-4" /></button>
          </div>
        )}
      </div>
      {locked ? (s.note && <p className="mt-2 text-[13px] text-[#4A4658] pl-8">“{s.note}”</p>) : (
          <>
            {/* The notes, small and quiet under the song (Faisal 9-DEC-2026); they are changed in the editor. */}
            {!open && (
              <div className="mt-1.5 pl-8 flex flex-wrap items-center gap-1">
                {tags.map(tg => (
                  <span key={tg} className="inline-flex items-center h-6 px-2 rounded-full text-[11.5px] font-semibold" style={{ backgroundColor: `${brand}14`, color: brand }}>{tg}</span>
                ))}
                {text && <span className="inline-flex items-center h-6 max-w-full px-2 rounded-full bg-[#F4F2F8] text-[11.5px] text-[#4A4658]"><span className="truncate">“{text}”</span></span>}
                <button type="button" aria-expanded={false} onClick={() => setNoteOpen(s.youtubeId)}
                  className="relative inline-flex items-center gap-1 h-6 px-1.5 rounded-full text-[11.5px] font-semibold hover:bg-[#F4F2F8] before:absolute before:-inset-y-2.5 before:inset-x-0 before:content-['']" style={{ color: brand }}>
                  {tags.length || text ? <><Pencil className="w-3 h-3" aria-hidden />{t.moreNote}</> : <><Plus className="w-3 h-3" aria-hidden />{t.addNote}</>}
                </button>
              </div>
            )}
            {open && (
              <div className="mt-2 rounded-xl bg-[#F7F5FB] p-2.5 sp-fade-in">
                <p className="text-[12.5px] font-semibold text-[#6B6680] mb-2">{t.noteHelp}</p>
                <div className="flex flex-wrap gap-1.5">
                  {NOTE_TAGS.map(n => {
                    const on = tags.includes(n.text);
                    return (
                      <button key={n.text} type="button" aria-pressed={on} onClick={() => setNoteAt(i, toggleNoteTag(s.note, n.text))}
                        className={cn("min-h-[40px] px-3 rounded-full text-[13px] font-semibold border transition-colors active:scale-[.97]", on ? "text-white border-transparent" : "bg-white border-[#E4E0EC] text-[#33303F]")}
                        style={on ? { backgroundColor: brand } : undefined}>{n.text}</button>
                    );
                  })}
                </div>
                <input value={text} maxLength={Math.max(0, NOTE_MAX - joinNote(tags, "").length - 3)} placeholder={t.note} aria-label={t.note}
                  onChange={e => setNoteAt(i, joinNote(tags, e.target.value))}
                  onKeyDown={e => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); setNoteOpen(""); } }}
                  className="mt-2 w-full h-11 px-3 rounded-xl bg-white text-[14px] text-[#17151F] placeholder:text-[#8A8599] outline-none focus:ring-2 focus:ring-[#B5B0C4]" />
                {/* The note saves by itself; this button makes that plain and closes the editor. */}
                <div className="mt-2 flex justify-end">
                  <button type="button" onClick={() => setNoteOpen("")}
                    className="h-10 px-5 rounded-full text-white text-[13.5px] font-bold inline-flex items-center gap-1.5 active:scale-[.97] transition" style={{ backgroundColor: brand }}>
                    <Check className="w-4 h-4" aria-hidden />{t.saveNote}
                  </button>
                </div>
              </div>
            )}
          </>
      )}
    </li>
    );
  };

  // Every video with its songs — the review before sending, and what the client sees once it is sent.
  const done = parts.length - emptyParts.length;
  /** Every chosen song with a video, in order: back / next in the player go through them all. */
  const playable = parts.flatMap(p => (picks[p.key] ?? []).filter(x => !x.byName && x.youtubeId));
  const summary = (
    <div className="space-y-3">
      <div className="rounded-[20px] bg-white border border-[#ECEAF1] p-3.5">
        <div className="flex items-center justify-between gap-2 mb-2">
          <p className="text-[13.5px] font-bold text-[#17151F]">{t.progress(done, parts.length)}</p>
          <span className="text-[12.5px] font-semibold text-[#6B6680] tabular-nums">{t.nSongs(total)}</span>
        </div>
        <div className="h-2 rounded-full bg-[#EEEBF4] overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={parts.length} aria-valuenow={done} aria-label="Videos with songs">
          <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${parts.length ? (done / parts.length) * 100 : 0}%`, backgroundColor: brand }} />
        </div>
      </div>
      {parts.map((p, i) => {
        const songs = picks[p.key] ?? [];
        return (
          <section key={p.key} className="rounded-[20px] bg-white border border-[#ECEAF1] overflow-hidden">
            <div className="flex items-center gap-2.5 px-3.5 pt-3 pb-2.5">
              <span className={cn("w-7 h-7 rounded-full text-[12px] font-bold flex items-center justify-center flex-shrink-0", songs.length ? "text-white" : "bg-[#FFF1DC] text-[#8A5200]")}
                style={songs.length ? { backgroundColor: brand } : undefined}>{songs.length ? <Check className="w-3.5 h-3.5" strokeWidth={3} /> : i + 1}</span>
              <div className="min-w-0 flex-1">
                <p className="text-[14.5px] font-bold text-[#17151F] truncate">{p.label}</p>
                <p className={cn("text-[12px]", songs.length ? "text-[#6B6680]" : "text-[#8A5200] font-semibold")}>{songs.length ? t.nSongs(songs.length) : t.studioChooses}</p>
              </div>
              {!locked && (
                <button type="button" onClick={() => goTo(i)} className="h-8 px-3 rounded-full bg-[#F4F3F8] text-[12.5px] font-semibold inline-flex items-center gap-1 flex-shrink-0" style={{ color: brand }}>
                  <Pencil className="w-3.5 h-3.5" aria-hidden />{t.edit}
                </button>
              )}
            </div>
            {songs.length > 0 && (
              <ol className="border-t border-[#F3F1F7] divide-y divide-[#F3F1F7]">
                {songs.map((s2, j) => {
                  // A song with a video plays here too, also after sending (Faisal 9-DEC-2026): tap the picture or the name.
                  const can = !s2.byName && !!s2.youtubeId, on = can && isPlaying(s2.youtubeId);
                  const play = () => { if (can) player.play(s2, playable, "summary"); };
                  return (
                  <li key={s2.youtubeId} className="flex items-start gap-3 px-3.5 py-2.5">
                    <button type="button" onClick={play} disabled={!can} aria-label={can ? `${on ? t.pause : t.listen}: ${s2.title}` : s2.title}
                      className="relative w-[60px] h-[38px] rounded-[8px] overflow-hidden flex-shrink-0 bg-[#EEEBF4] disabled:cursor-default">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {s2.thumb ? <img src={s2.thumb} alt="" className="w-full h-full object-cover" loading="lazy" /> : !can ? <Music2 className="w-4 h-4 m-auto mt-[11px] text-[#8A8599]" aria-hidden /> : null}
                      {can && (
                        <span className={cn("absolute inset-0 flex items-center justify-center", on ? "bg-black/55" : "bg-black/20")}>
                          <span className="w-5 h-5 rounded-full bg-white/95 flex items-center justify-center">{on ? <Pause className="w-2.5 h-2.5 text-[#17151F]" fill="currentColor" /> : <Play className="w-2.5 h-2.5 text-[#17151F] ml-px" fill="currentColor" />}</span>
                        </span>
                      )}
                      <span className="absolute left-1 top-1 min-w-[18px] h-[18px] px-1 rounded-full bg-black/70 text-white text-[11px] font-bold flex items-center justify-center tabular-nums">{j + 1}</span>
                    </button>
                    <span className="min-w-0 flex-1">
                      <span role={can ? "button" : undefined} tabIndex={-1} onClick={play}
                        className={cn("text-[13.5px] font-semibold leading-snug line-clamp-2 [overflow-wrap:anywhere]", can && "cursor-pointer")} style={{ color: player.isOn(s2.youtubeId) ? brand : "#17151F" }}>{s2.title}</span>
                      <span className="block text-[11.5px] text-[#8A8599] mt-0.5">{j === 0 ? t.first : t.order(j + 1)}</span>
                      {usedIn(s2, p.key).length > 0 && <span className="block text-[11.5px] font-semibold text-[#8A5200]">{t.alsoIn(names(usedIn(s2, p.key)))}</span>}
                      {s2.note && <span className="mt-1.5 block rounded-[10px] bg-[#F7F5FB] px-2.5 py-1.5 text-[12.5px] text-[#4A4658]">“{s2.note}”</span>}
                    </span>
                  </li>
                  );
                })}
              </ol>
            )}
          </section>
        );
      })}
    </div>
  );

  return (
    <>
      <div className="sp-backdrop z-[60]" onClick={() => void close()} />
      {/* Songs and the note save by themselves, so closing never asks — unless a song is still typed in the
          "own song" box and not added yet (Faisal 9-DEC-2026: playing or seeking a song asked "Discard your changes?"). */}
      <div role="dialog" aria-modal="true" aria-label={t.card} data-sp-own-guard={unsaved && save === "error" ? "dirty" : link.trim() ? undefined : ""} className="sp-drawer z-[70] sm:max-w-[560px] lg:max-w-[1080px] flex flex-col bg-[#F7F6FA]">
        {/* Header */}
        <div className="px-4 sm:px-5 lg:px-7 pt-5 pb-3 flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl flex items-center justify-center text-white flex-shrink-0" style={{ backgroundColor: brand }}><Music2 className="w-5 h-5" /></span>
          <div className="min-w-0 flex-1">
            <h2 className="text-[18px] font-extrabold text-[#17151F] leading-tight truncate">{t.card}</h2>
            <p className="text-[13px] text-[#6B6680] truncate">{music.program}</p>
          </div>
          <button type="button" onClick={() => void close()} disabled={leaving === "wait"} aria-label={t.close} className="w-9 h-9 rounded-full bg-white flex items-center justify-center text-[#6B6680] flex-shrink-0">{leaving === "wait" ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />}</button>
        </div>

        {save === "error" && unsaved && <NotSavedBar className="mx-4 sm:mx-5 lg:mx-7 mb-3" text={whyNot ? `${whyNot} Your last change is not saved.` : "Your last change is not saved yet. We keep trying; do not close this page."} onRetry={() => void retrySave()} onDiscard={whyNot ? giveUp : undefined} />}

        {/* Parts */}
        {!review && !locked && (
          <div role="tablist" className="px-4 sm:px-5 lg:px-7 pb-2 lg:pb-3 flex gap-1.5 overflow-x-auto [scrollbar-width:none] scroll-px-4">
            {parts.map((p, i) => {
              const n = picks[p.key]?.length ?? 0, on = i === step;
              return (
                <button key={p.key} ref={el => { tabRefs.current[i] = el; }} role="tab" aria-selected={on} type="button" onClick={() => goTo(i)}
                  className={cn("h-9 px-3.5 rounded-full text-[13px] font-semibold whitespace-nowrap inline-flex items-center gap-1.5 flex-shrink-0", on ? "text-white" : "bg-white text-[#4A4658]")}
                  style={on ? { backgroundColor: brand } : undefined}>
                  {n > 0 && <Check className="w-3.5 h-3.5" />}{p.label}<span className="opacity-70 tabular-nums">{limitOf(p, music.perPart) ? `${n}/${limitOf(p, music.perPart)}` : n}</span>
                </button>
              );
            })}
          </div>
        )}

        <div ref={scroller} className={cn("flex-1 overflow-y-auto px-4 sm:px-5 pb-5", review || locked ? "lg:px-7" : "lg:overflow-hidden lg:px-7 lg:pb-0")} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
          {!review && !locked && parts.length > 1 && step === 0 && !swiped && (
            <p className="mb-2 -mt-0.5 text-[12px] text-[#6B6680] flex items-center justify-center gap-1.5 [@media(pointer:fine)]:hidden"><ArrowLeft className="w-3 h-3" aria-hidden />{t.swipe}<ArrowRight className="w-3 h-3" aria-hidden /></p>
          )}
          {locked && (
            <div className="mb-3 rounded-2xl bg-[#F0FAF4] border border-[#E7F5EE] p-3.5">
              <p className="text-sm font-bold text-[#14613F] flex items-center gap-1.5"><Lock className="w-4 h-4" />{t.locked}</p>
              <p className="text-[13px] text-[#14613F] mt-0.5">{sentAt ? `${t.sentOn(fmt(sentAt))}. ` : ""}{asked ? t.asked : t.lockedSub}</p>
              {!asked && !asking && <button type="button" onClick={() => setAsking(true)} className="mt-2.5 h-9 px-4 rounded-full bg-white text-[#14613F] text-[13px] font-semibold border border-[#CDEBDB]">{t.ask}</button>}
              {asking && (
                <div className="mt-2.5 space-y-2">
                  <textarea value={why} onChange={e => setWhy(e.target.value)} rows={2} maxLength={500} placeholder={t.why} aria-label={t.why} className="w-full rounded-xl bg-white p-2.5 text-[13px] outline-none border border-[#CDEBDB]" />
                  {askErr && <p role="alert" className="text-[13px] font-semibold text-[#9C2340]">{askErr}</p>}
                  <button type="button" onClick={askReopen} disabled={sending} className="h-11 px-4 rounded-full bg-[#1F8A5B] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-60">
                    {sending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}{t.askSend}
                  </button>
                </div>
              )}
            </div>
          )}

          {review || locked ? (
            <div className="sp-fade-in lg:max-w-[680px] lg:mx-auto lg:pb-2">
              {review && !locked && <>
                <h3 className="text-[19px] font-extrabold text-[#17151F] leading-tight">{t.reviewTitle}</h3>
                <p className="text-[13px] text-[#6B6680] mt-0.5 mb-3">{t.reviewSub}</p>
              </>}
              {summary}
              {review && !locked && (
                <>
                  <label className="block mt-4">
                    <span className="block text-[13px] font-bold text-[#17151F] mb-1.5">{t.noteLabel} <span className="font-normal text-[#8A8599]">(optional)</span>
                      <span className="float-right text-[12.5px] font-normal text-[#6B6680]" aria-live="polite">{save === "saving" ? t.saving : save === "saved" ? t.saved : save === "error" ? t.notSaved : ""}</span></span>
                    <textarea value={note} disabled={sending} onChange={e => commit({ note: e.target.value })} rows={3} maxLength={1000} placeholder="e.g. Keep the songs soft for the Holud"
                      className="w-full rounded-2xl bg-white border border-[#ECEAF1] p-3 text-sm outline-none focus:border-[#B5B0C4] placeholder:text-[#A29DB3]" />
                  </label>
                  <p className="mt-2 text-[12px] text-[#6B6680] flex items-center gap-1.5"><Lock className="w-3.5 h-3.5 flex-shrink-0" aria-hidden />{t.after}</p>
                </>
              )}
              {locked && music.clientNote && <p className="mt-3 rounded-2xl bg-white border border-[#ECEAF1] p-3 text-[13px] text-[#4A4658]"><b className="text-[#17151F]">{t.noteLabel}</b><br />{music.clientNote}</p>}
            </div>
          ) : (
            /* On a computer (Faisal 9-DEC-2026 audit): the studio's songs on the left, the client's choices and own song on
               the right, each scrolling on its own, so the choices are always in sight. A phone keeps one column. */
            <div key={step} className={cn(dir === "l" ? "sp-slide-l" : dir === "r" ? "sp-slide-r" : undefined,
              "lg:h-full lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-7")}>
              <div className="lg:order-2 lg:h-full lg:overflow-y-auto lg:overscroll-contain lg:-mr-2 lg:pr-2 lg:pb-5">
              <div className="flex items-baseline justify-between mb-1.5 mt-1">
                <h3 className="text-sm font-bold text-[#17151F]">{t.yours} <span className="text-[#8A8599] tabular-nums">({cap ? `${list.length}/${cap}` : list.length})</span></h3>
              </div>
              {!locked && <p className="text-xs text-[#6B6680] mb-2">{t.upTo(cap)}</p>}
              {list.length === 0 ? <p className="rounded-2xl border border-dashed border-[#E4E0EC] bg-white/60 p-4 text-center text-[13px] text-[#6B6680]">{t.none}</p>
                : <ol className="space-y-2">{list.map((s, i) => songRow(s, i))}</ol>}


              {!locked && (
                <>
                  <div className="mt-4 rounded-2xl border-[1.5px] border-dashed p-3.5" style={{ borderColor: `${brand}80`, backgroundColor: `${brand}0D` }}>
                    <div className="flex items-center gap-3 mb-2.5">
                      <span className="w-10 h-10 rounded-full text-white flex items-center justify-center flex-shrink-0" style={{ backgroundColor: brand }}><Plus className="w-5 h-5" aria-hidden /></span>
                      <div className="min-w-0">
                        <p className="text-[15px] font-extrabold leading-tight" style={{ color: brand }}>{t.own}</p>
                        <p className="text-[13px] text-[#4A4658]">{t.ownHint}</p>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <input value={link} onChange={e => { setGoing(null); setLink(e.target.value); }} onKeyDown={e => { if (e.key === "Enter" && !e.nativeEvent.isComposing && !adding) { if (many.length) addMany(many); else if (youtubeIdOf(link)) addOwn(); else addByName(); } }} placeholder={t.paste2} aria-label={t.paste2}
                        className="flex-1 min-w-0 h-11 px-3.5 rounded-xl bg-white text-[16px] sm:text-sm outline-none focus:ring-2 focus:ring-[#B5B0C4]" />
                      {/* A name or a list gets its own buttons below, so this one shows only for a link (or an empty box). */}
                      {!many.length && (link.trim().length < 2 || youtubeIdOf(link)) && (
                      <button type="button" onClick={() => addOwn()} disabled={adding || link.trim().length < 2} className="h-11 px-4 rounded-xl text-white text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 flex-shrink-0" style={{ backgroundColor: brand }}>
                        {adding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}{t.add}
                      </button>
                      )}
                    </div>
                    {many.length ? (
                      <div className="mt-2.5 rounded-xl bg-white p-3 text-[13px] text-[#4A4658]" role="status">
                        <p className="font-semibold text-[#17151F]">{t.manyFound(many.length)}</p>
                        <ol className="mt-2 space-y-1">
                          {many.slice(0, 8).map((x, i) => (
                            <li key={i} className="flex items-start gap-2 min-w-0"><span className="w-5 h-5 rounded-full text-white text-[11px] font-bold flex items-center justify-center flex-shrink-0 mt-px" style={{ backgroundColor: brand }}>{i + 1}</span><span className="min-w-0 break-words">{x}</span></li>
                          ))}
                          {many.length > 8 && <li className="pl-7 text-[#6B6680]">+{many.length - 8}</li>}
                        </ol>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button type="button" onClick={() => addMany(many)} disabled={adding} className="inline-flex items-center gap-1.5 h-11 px-4 rounded-full text-white text-[13.5px] font-bold active:scale-[.98] transition disabled:opacity-50" style={{ backgroundColor: brand }}>{adding ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <Plus className="w-4 h-4" aria-hidden />}{t.addMany(many.length)}</button>
                          <button type="button" onClick={() => (youtubeIdOf(link) ? addOwn() : addByName())} disabled={adding}
                            className="inline-flex items-center h-11 px-4 rounded-full bg-white border text-[13.5px] font-bold disabled:opacity-50" style={{ borderColor: `${brand}66`, color: brand }}>{t.oneSong}</button>
                        </div>
                      </div>
                    ) : link.trim().length >= 2 && !youtubeIdOf(link) ? (
                      <div className="mt-2.5 rounded-xl bg-white p-3 text-[13px] text-[#4A4658]">
                        <p>{t.ownNameHelp}</p>
                        <div className="mt-2.5 flex flex-wrap gap-2">
                          <button type="button" onClick={addByName} className="inline-flex items-center gap-1.5 h-11 px-4 rounded-full text-white text-[13.5px] font-bold active:scale-[.98] transition" style={{ backgroundColor: brand }}><Plus className="w-4 h-4" aria-hidden />{t.ownByName}</button>
                          <a href={`https://www.youtube.com/results?search_query=${encodeURIComponent(link.trim())}`} target="_blank" rel="noreferrer"
                            className="inline-flex items-center h-11 px-4 rounded-full bg-white border text-[13.5px] font-bold" style={{ borderColor: `${brand}66`, color: brand }}>{t.ownFind}</a>
                        </div>
                      </div>
                    ) : <p className="mt-2 text-xs text-[#6B6680]">{t.ownHow}</p>}
                  </div>
                </>
              )}
              </div>

              <div className="lg:order-1 lg:h-full lg:overflow-y-auto lg:overscroll-contain lg:-ml-2 lg:pl-2 lg:pr-1 lg:pb-5">
              {!locked && (
                <>
                  {groups.length > 0 && (
                    <section className="mt-5 lg:mt-1" aria-label={t.ideas}>
                      <div className="flex items-baseline justify-between gap-2 mb-2.5">
                        <h3 className="text-[15px] font-bold text-[#17151F]">{t.ideas}</h3>
                        <span className="text-[12px] text-[#6B6680]">{t.tapHint}</span>
                      </div>
                      {everySong.length > 6 && (
                        <input value={find} onChange={e => setFind(e.target.value)} type="search" placeholder={t.findIdea} aria-label={t.findIdea}
                          className="w-full h-11 px-4 mb-2.5 rounded-full bg-white border border-[#F1EFF6] text-[14px] outline-none focus:border-[#B5B0C4] [&::-webkit-search-cancel-button]:hidden" />
                      )}
                      {hasSound && (
                        <div role="group" aria-label={t.soundLabel} className="flex gap-1.5 mb-2.5 overflow-x-auto [scrollbar-width:none]">
                          {([["", t.all, everySong.length], ["sung", t.sung, everySong.length - instCount], ["inst", t.inst, instCount]] as const).map(([id, label, n]) => {
                            const on = sound === id;
                            return (
                              <button key={id || "all"} type="button" aria-pressed={on} onClick={() => setSound(id)}
                                className={cn("h-9 px-3.5 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5 flex-shrink-0 border transition-colors",
                                  on ? "text-white border-transparent" : "bg-white border-[#F1EFF6] text-[#4A4658]")}
                                style={on ? { backgroundColor: brand } : undefined}>
                                {id === "inst" ? <Piano className="w-3.5 h-3.5" aria-hidden /> : id === "sung" ? <Mic2 className="w-3.5 h-3.5" aria-hidden /> : null}
                                {label}<span className={cn("tabular-nums", on ? "opacity-80" : "text-[#8A8599]")}>{n}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                      {find.trim() ? (
                        searched.length ? <ul className="space-y-1.5">{searched.map(s => ideaRow(s, searched, "search"))}</ul>
                          : <p className="text-[13px] text-[#6B6680] px-1 py-2">{t.noIdea}</p>
                      ) : (
                        <div className="space-y-5">
                          {/* One section per folder: hand-picked first, each showing a few songs until "See all". */}
                          {sections.map((g, gi) => {
                            // A song the client chose moves up to their choices; it comes back here when they remove it.
                            const all = keep(g.songs).filter(x => pickedAt(x.youtubeId) < 0);
                            if (!all.length) return null;
                            // Next plays on through the whole folder; a song past the first few opens it so its row is seen.
                            const open = opened.includes(g.id) || (player.place === g.id && all.findIndex(x => x.youtubeId === player.song?.youtubeId) >= FIRST);
                            const shown = open ? all : all.slice(0, FIRST);
                            const picked = g.kind === "picked";
                            // Each folder is a chapter with its own colour (Faisal 9-DEC-2026, style C): a mark, a fading rule, a line holding its songs.
                            const ni = sections.filter(x => x.kind !== "picked").indexOf(g);
                            const tone = picked ? "#B07A10" : ni <= 0 ? brand : FOLDER_TONES[(ni - 1) % FOLDER_TONES.length];
                            return (
                              <div key={g.id} className="sp-chapter" style={{ animationDelay: `${Math.min(gi, 6) * 60}ms` }}>
                                <div className="flex items-center gap-3 px-0.5 pt-1 pb-2">
                                  <span className="w-[38px] h-[38px] rounded-[12px] flex items-center justify-center flex-shrink-0 text-white"
                                    style={{ backgroundColor: tone, boxShadow: `0 8px 18px -10px ${tone}` }}>
                                    {picked ? <Star className="w-[18px] h-[18px]" fill="currentColor" aria-hidden /> : <Music2 className="w-[18px] h-[18px]" aria-hidden />}
                                  </span>
                                  <div className="min-w-0">
                                    <p className="text-[15.5px] font-bold text-[#17151F] truncate leading-tight">{g.name}</p>
                                    <p className="text-[12px] text-[#6B6680] truncate">{picked ? `${t.forYou}${g.by ? ` · ${g.by}` : ""}` : t.songs(all.length)}</p>
                                  </div>
                                  <span className="flex-1 min-w-[12px] h-px" aria-hidden style={{ background: "linear-gradient(90deg,#DAD6E3,transparent)" }} />
                                  {/* "See all" is under the songs, where the eye is after the last one (Faisal 27-DEC-2026); up here only closing. */}
                                  {open && all.length > FIRST && (
                                    <button type="button" aria-expanded onClick={() => setOpened(o => o.filter(x => x !== g.id))}
                                      className="h-9 px-3 rounded-full text-[12.5px] font-semibold inline-flex items-center gap-1 flex-shrink-0 bg-white border border-[#ECEAF1]" style={{ color: brand }}>
                                      {t.less}<ChevronDown className="w-3.5 h-3.5 rotate-180" aria-hidden />
                                    </button>
                                  )}
                                </div>
                                <div className="ml-[18px] pl-3 border-l-[3px]" style={{ borderColor: `${tone}33` }}>
                                  <ul className="space-y-1.5">{shown.map(s => ideaRow(s, all, g.id))}</ul>
                                  {!open && all.length > FIRST && (
                                    <button type="button" aria-expanded={false} onClick={() => setOpened(o => [...o, g.id])}
                                      className="mt-2 w-full h-12 rounded-2xl text-[14px] font-bold inline-flex items-center justify-center gap-1.5 active:scale-[.99] transition" style={{ color: brand, backgroundColor: `${brand}17` }}>
                                      {t.seeAll(all.length)}<ChevronDown className="w-4 h-4" aria-hidden />
                                    </button>
                                  )}
                                  {open && all.length > FIRST && (
                                    <button type="button" onClick={e => { const top = e.currentTarget.closest(".sp-chapter"); setOpened(o => o.filter(x => x !== g.id)); requestAnimationFrame(() => top?.scrollIntoView({ block: "start" })); }}
                                      className="mt-2 w-full h-10 rounded-full text-[13px] font-semibold" style={{ color: brand }}>
                                      {t.less}
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  )}
                </>
              )}
              </div>
            </div>
          )}
        </div>

        {/* A song was added: say where it went; once this video is full, offer the next one. */}
        {added && !msg && !ask && !locked && !review && (
          <div key={added.at} role="status" className="mx-3 sm:mx-4 mb-2 rounded-2xl bg-white border border-[#E6F4EC] px-3 py-2 flex items-center gap-2.5 shadow-[0_14px_34px_-18px_rgba(15,46,42,.45)] sp-pop">
            <span className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 text-white" style={{ backgroundColor: brand }}><Check className="w-4 h-4" aria-hidden /></span>
            <p className="flex-1 min-w-0 text-[13px] font-semibold text-[#17151F] leading-snug">{added.from ? t.movedFrom(added.from, added.n, cap) : added.full ? t.allChosen(cap) : t.addedTo(added.n, cap)}</p>
            {added.full ? (
              <button type="button" onClick={() => { setAdded(null); goNext(); }} className="h-9 px-3.5 rounded-full text-white text-[12.5px] font-bold inline-flex items-center gap-1 flex-shrink-0" style={{ backgroundColor: brand }}>
                {step < parts.length - 1 ? t.next : t.review}<ArrowRight className="w-3.5 h-3.5" aria-hidden />
              </button>
            ) : (
              <button type="button" onClick={() => { setAdded(null); scroller.current?.scrollTo({ top: 0, behavior: "smooth" }); }} className="h-9 px-3 rounded-full text-[12.5px] font-bold flex-shrink-0" style={{ color: brand }}>{t.seePicks}</button>
            )}
          </div>
        )}

        {/* Messages (like "you already chose 3") float just above the player and footer, so they are always seen. */}
        {msg && (
          <div role="alert" className="mx-3 sm:mx-4 mb-2 rounded-2xl bg-[#17151F] text-white px-3.5 py-3 flex items-start gap-3 shadow-[0_16px_40px_-16px_rgba(0,0,0,.55)] sp-pop">
            <span className="w-8 h-8 rounded-full bg-[#F2B84B] text-[#17151F] flex items-center justify-center flex-shrink-0 text-[15px] font-extrabold" aria-hidden>!</span>
            <p className="flex-1 min-w-0 text-[13.5px] leading-snug pt-1">{msg}</p>
            {full && (
              <button type="button" onClick={() => { setMsg(""); scroller.current?.scrollTo({ top: 0, behavior: "smooth" }); }}
                className="h-8 px-3 rounded-full bg-white text-[#17151F] text-[12.5px] font-bold flex-shrink-0">{t.seePicks}</button>
            )}
            <button type="button" onClick={() => setMsg("")} aria-label={t.close} className="w-8 h-8 -mr-1 rounded-full hover:bg-white/10 flex items-center justify-center flex-shrink-0"><X className="w-4 h-4" /></button>
          </div>
        )}

        {/* Another video already has this song (Faisal 27-DEC-2026): it moves here, or stays there. */}
        {ask && !msg && !locked && !review && usedIn(ask.song).length > 0 && (
          <div role="alertdialog" aria-label={t.usedIn(names(usedIn(ask.song)))} className="mx-3 sm:mx-4 mb-2 rounded-2xl bg-[#17151F] text-white px-3.5 py-3 shadow-[0_16px_40px_-16px_rgba(0,0,0,.55)] sp-pop sm:flex sm:items-center sm:gap-4">
            <div className="flex items-start gap-3 sm:flex-1 sm:min-w-0">
              <span className="w-8 h-8 rounded-full bg-[#F2B84B] text-[#17151F] flex items-center justify-center flex-shrink-0"><Music2 className="w-4 h-4" aria-hidden /></span>
              <div className="flex-1 min-w-0">
                <p className="text-[14px] font-bold leading-snug [overflow-wrap:anywhere]">{t.usedIn(names(usedIn(ask.song)))}</p>
                <p className="text-[12.5px] text-white/75 truncate">{ask.song.title}</p>
                <p className="text-[12.5px] text-white/75">{t.onceWhy}</p>
              </div>
            </div>
            <div className="mt-2.5 sm:mt-0 flex gap-2 sm:flex-shrink-0">
              <button type="button" onClick={() => { if (ask.typed) setLink(""); setAsk(null); }} className="flex-1 sm:flex-none h-11 px-4 rounded-full bg-white/15 hover:bg-white/20 text-white text-[13.5px] font-bold">{t.keepThere}</button>
              <button type="button" onClick={moveHere} className="flex-1 sm:flex-none h-11 px-4 rounded-full bg-white text-[#17151F] text-[13.5px] font-bold">{t.moveHere}</button>
            </div>
          </div>
        )}

        {/* A song typed in the box and not added: add it or leave it out, before going on (31-DEC-2026). */}
        {going !== null && !msg && !ask && !added && !locked && !review && (
          <div role="alertdialog" aria-label={t.notAdded} className="mx-3 sm:mx-4 mb-2 rounded-2xl bg-[#17151F] text-white px-3.5 py-3 shadow-[0_16px_40px_-16px_rgba(0,0,0,.55)] sp-pop sm:flex sm:items-center sm:gap-4">
            <div className="flex items-start gap-3 sm:flex-1 sm:min-w-0">
              <span className="w-8 h-8 rounded-full bg-[#F2B84B] text-[#17151F] flex items-center justify-center flex-shrink-0"><Music2 className="w-4 h-4" aria-hidden /></span>
              <div className="flex-1 min-w-0">
                <p className="text-[14px] font-bold leading-snug">{t.notAdded}</p>
                <p className="text-[12.5px] text-white/75 truncate">{link.trim()}</p>
              </div>
            </div>
            <div className="mt-2.5 sm:mt-0 flex gap-2 sm:flex-shrink-0">
              <button type="button" onClick={() => goTo(going, true)} disabled={adding} className="flex-1 sm:flex-none h-11 px-4 rounded-full bg-white/15 hover:bg-white/20 text-white text-[13.5px] font-bold">{t.leaveOut}</button>
              <button type="button" onClick={() => { setGoing(null); if (many.length) void addMany(many); else if (youtubeIdOf(link)) void addOwn(); else addByName(); }} disabled={adding} className="flex-1 sm:flex-none h-11 px-4 rounded-full bg-white text-[#17151F] text-[13.5px] font-bold">{t.addIt}</button>
            </div>
          </div>
        )}

        {/* The player: stays while the client moves between parts. */}
        <PlayerDock p={player} brand={brand}
          action={!locked && !review && player.song ? (
            <div className="flex items-center justify-end gap-1.5 min-w-0">
              {pickedAt(player.song.youtubeId) >= 0
                  ? <>
                    <span className="h-11 px-3 rounded-full bg-[#E6F4EC] text-[#17754D] text-sm font-semibold inline-flex items-center gap-1.5 min-w-0"><Check className="w-4 h-4 flex-shrink-0" /><span className="truncate">{t.picked}</span></span>
                    <button type="button" onClick={() => { setNoteOpen(list[pickedAt(player.song!.youtubeId)]?.youtubeId ?? ""); scroller.current?.scrollTo({ top: 0, behavior: "smooth" }); }}
                      className="h-11 px-4 rounded-full bg-white border text-sm font-bold inline-flex items-center gap-1.5 flex-shrink-0" style={{ borderColor: brand, color: brand }}><Pencil className="w-4 h-4" aria-hidden />{t.noteFor}</button>
                  </>
                  : <button type="button" onClick={() => { if (player.song) addSong(player.song, "studio"); }}
                      className={cn("h-11 px-5 rounded-full text-sm font-semibold inline-flex items-center gap-1.5 min-w-0 max-w-full", full || usedIn(player.song).length ? "bg-[#EEEBF4] text-[#4A4658]" : "text-white")}
                      style={full || usedIn(player.song).length ? undefined : { backgroundColor: brand }}>
                      <Plus className="w-4 h-4 flex-shrink-0" /><span className="truncate">{full ? t.limit(cap) : usedIn(player.song).length ? t.inOther : t.pickThis}</span>
                    </button>}
            </div>
          ) : undefined}
          labels={{ close: t.close, play: t.play, pause: t.pause, prev: t.prev, next: t.nextSong, back10: t.back10, fwd10: t.fwd10, seek: t.seek, failed: t.failed, cantPlay: t.cantPlay, youtube: t.youtube }} />

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3 bg-white/85 backdrop-blur border-t border-[#F1EFF6] flex items-center gap-2">
          {locked ? (
            <>
              <span className="flex-1 text-[13px] text-[#6B6680] inline-flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 text-[#17754D]" />{t.songs(total)}</span>
              <button type="button" onClick={() => void close()} className="h-11 px-6 rounded-full text-white text-sm font-semibold" style={{ backgroundColor: brand }}>{t.close}</button>
            </>
          ) : review ? (
            <div className="flex-1 flex items-center gap-2 lg:max-w-[680px] lg:mx-auto">
              <button type="button" onClick={() => goTo(parts.length - 1)} className="h-11 px-4 rounded-full bg-[#F1EFF6] text-[#33303F] text-sm font-semibold inline-flex items-center gap-1.5"><ArrowLeft className="w-4 h-4" />{t.back}</button>
              <button type="button" onClick={send} disabled={sending || total === 0} className="flex-1 h-11 rounded-full text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50" style={{ backgroundColor: brand }}>
                {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}{sending ? t.sending : t.send}
              </button>
            </div>
          ) : (
            <>
              <span className={cn("flex-1 text-[13px] inline-flex items-center gap-1.5", save === "error" ? "text-[#C2304F]" : "text-[#6B6680]")} aria-live="polite">
                {save === "saving" && <><Loader2 className="w-3.5 h-3.5 animate-spin" />{t.saving}</>}
                {save === "saved" && <><Check className="w-3.5 h-3.5 text-[#17754D]" />{t.saved}</>}
                {save === "error" && t.notSaved}
              </span>
              {/* Next part always stays here; with a song on, the button to pick it sits beside the player (Faisal 9-DEC-2026). */}
              {player.song ? (
                <button type="button" onClick={goNext}
                  className="h-11 px-4 rounded-full bg-white border text-[13.5px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap" style={{ borderColor: brand, color: brand }}>
                  {step < parts.length - 1 ? t.next : t.review}<ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button type="button" onClick={goNext}
                  className="h-11 px-5 rounded-full text-white text-sm font-semibold inline-flex items-center gap-1.5" style={{ backgroundColor: brand }}>
                  {step < parts.length - 1 ? t.next : t.review}<ArrowRight className="w-4 h-4" />
                </button>
              )}
            </>
          )}
        </div>
      </div>
      {leaving === "ask" && unsaved && <LeaveUnsaved what="Your last change is" why={whyNot} busy={save === "saving"} onRetry={() => void close(true)} onStay={() => setLeaving("")} onDiscard={giveUp} />}
      {sentPop && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center p-6 bg-black/45 sp-fade-in" role="alertdialog" aria-modal="true" aria-labelledby="sp-sent-title">
          <div className="relative w-full max-w-[340px] rounded-[28px] bg-white px-6 pt-8 pb-6 text-center shadow-[0_30px_80px_-20px_rgba(0,0,0,.45)] sp-pop">
            {/* A check that draws itself, with a few dots bursting out */}
            <div className="relative mx-auto w-20 h-20">
              {[0, 1, 2, 3, 4, 5, 6, 7].map(k => (
                <span key={k} className="sp-burst absolute left-1/2 top-1/2 w-2 h-2 -ml-1 -mt-1 rounded-full"
                  style={{ backgroundColor: k % 2 ? "#F2B84B" : brand, ["--a" as string]: `${k * 45}deg` }} aria-hidden />
              ))}
              <svg viewBox="0 0 80 80" className="relative w-20 h-20" aria-hidden>
                <circle cx="40" cy="40" r="36" fill={brand} className="sp-ring" />
                <path d="M24 41 l11 11 l21 -23" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" className="sp-tick" />
              </svg>
            </div>
            <h3 id="sp-sent-title" className="mt-5 text-[20px] font-extrabold text-[#17151F]">{t.sentTitle}</h3>
            <p className="mt-1.5 text-[14px] text-[#4A4658] leading-relaxed">{t.sentText(music.program)}</p>
            <p className="mt-3 text-[13px] font-semibold text-[#6B6680]">{t.nSongs(total)}</p>
            <button type="button" autoFocus onClick={() => setSentPop(false)} className="mt-5 w-full h-12 rounded-full text-white text-[15px] font-bold" style={{ backgroundColor: brand }}>{t.doneBtn}</button>
          </div>
        </div>
      )}
    </>
  );
}
