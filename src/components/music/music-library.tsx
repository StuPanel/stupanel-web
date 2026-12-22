"use client";

/**
 * Music Library: the songs this studio suggests to clients.
 * A song is tagged with what it fits — the event (Holud, Wedding…) and the kind of video (Trailer, Full video…) —
 * from one list every studio shares, so "Holud · Trailer" means the same everywhere. A song without tags is in no folder yet (it can still be added to a video by hand).
 * A video is in the library once: adding it again adds the new tags to the song that is already there.
 * Tabs: StuPanel picks (first, and open when the page opens — Faisal 23-NOV), My songs, Popular in studios (own country or worldwide; no studio is named) and From my clients —
 * each can be turned off in Settings → Music. A song from outside is added to My songs with one press.
 * Search finds a song by its name, artist, any tag or other name of a tag (haldi → Holud), or a pasted YouTube link.
 */
import { LoadMore } from "./load-more";
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowUp, Building2, Check, ChevronRight, Copy, ExternalLink, FolderOpen, Maximize2, Minimize2, EyeOff, Undo2, Flame, Globe2, Heart, Grid2x2, LayoutGrid, Loader2, Mic2, Minus, Music2, Pause, Pencil, Piano, Play, Plus, Search, Settings, ListFilter, SkipBack, SkipForward, Sparkles, Square, Trash2, Users, X, TrendingUp } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useStickyFit } from "@/lib/sticky-fit";
import { SearchField } from "@/components/ui/apple";
import { askConfirm, notify } from "@/components/feedback";
import { PlayerBar, usePlayer } from "@/components/music/song-player";
import { CARD_SHADOW, EmptyState, PageHeader } from "@/components/ui/apple";
import { Field, FormDrawer, FormGroup, SwitchRow, inputCls } from "@/components/ui/form-kit";
import {
  EMPTY_CATALOG, TEMPOS, VOCALS, blockOf, plainText, erasOf, eventHead, hasEvent, markMatch, shotBlocks, searchSongs, tagName, youtubeIdOf,
  type LibrarySong, type MusicTag, type OutsideMusic, type OutsideSong, type TagCatalog,
} from "@/lib/music";

const err = async (r: Response) => { const d = await r.json().catch(() => ({})); return (Array.isArray(d.message) ? d.message[0] : d.message) || "Something went wrong"; };
const thumbOf = (id: string) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;

/** The studio's Music Library. `member`: a video editor in the member panel — same library, no studio settings links. */
/** After a long scroll down the song list: one tap back to the search and filters at the top. */
function BackToTop({ raised }: { raised?: boolean }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const on = () => setShow(window.scrollY > 900);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })}
      aria-label="Back to the top (search and filters)" title="Back to the top"
      className={cn("fixed right-4 lg:right-8 z-40 w-12 h-12 rounded-full bg-[#7D5CEF] text-white shadow-[0_10px_24px_-8px_rgba(91,63,208,.75)] inline-flex items-center justify-center transition-all duration-300 hover:bg-[#6A4BE0] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#7D5CEF]/40",
        raised ? "bottom-[calc(env(safe-area-inset-bottom)+204px)] sm:bottom-[calc(env(safe-area-inset-bottom)+172px)] lg:bottom-24" : "bottom-[calc(env(safe-area-inset-bottom)+96px)] lg:bottom-8",
        show ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3 pointer-events-none")} tabIndex={show ? 0 : -1}>
      <ArrowUp className="w-5 h-5" />
    </button>
  );
}


/** Songs in a row on a computer screen when the person has not chosen (Faisal 5-DEC-2026). */
const DEFAULT_COLS = 5;
/** A big screen (1536 px and up) shows five; a laptop (1280 to 1535) four, so the buttons on a card have room beside the folder list. */
const XXL = "(min-width: 1536px)";
const subscribeXxl = (cb: () => void) => { const m = window.matchMedia(XXL); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); };
/** The blocks a shot list is shown in, in this order (the server says which block a shot is in). */
/** Songs shown at first, and added by each "Show more". */
const PAGE = 30;
/** A computer-wide screen (1280 px and up), where the usual is five; a small laptop shows three. */
const XL = "(min-width: 1280px)";
const subscribeXl = (cb: () => void) => { const m = window.matchMedia(XL); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); };

/** The song facts of any song in the lists (only StuPanel picks carry them). */
const fact = (s: LibrarySong | OutsideSong) => s as { tempo?: string | null; vocals?: string | null; era?: string | null };

/** The parts of the Filters panel. `voice` holds who sings, or "instrumental" (music only). */
type FxKey = "lang" | "voice" | "mood" | "tempo" | "era" | "video";
type Fx = Record<FxKey, string[]>;
const NO_FX: Fx = { lang: [], voice: [], mood: [], tempo: [], era: [], video: [] };
const FX_KEYS: FxKey[] = ["lang", "voice", "mood", "tempo", "era", "video"];
/** What a song says for one part: its values, or null when that is not known yet (the AI check has not reached it). */
function fxValues(s: LibrarySong | OutsideSong, k: FxKey): string[] | null {
  const f = fact(s);
  switch (k) {
    case "lang": return s.language === "instrumental" ? [] : s.language ? [s.language] : null;
    case "voice": return s.language === "instrumental" ? ["instrumental"] : f.vocals ? [f.vocals] : null;
    case "mood": return s.moods.length ? s.moods : null;
    case "tempo": return f.tempo ? [f.tempo] : null;
    case "era": return f.era ? [f.era] : null;
    case "video": return s.videos;
  }
}
/** Does the song fit every part that has a choice (`skip`: leave one part out, to count that part's choices)? */
const fxFits = (s: LibrarySong | OutsideSong, fx: Fx, skip?: FxKey) =>
  FX_KEYS.every(k => k === skip || !fx[k].length || (fxValues(s, k) ?? []).some(v => fx[k].includes(v)));

export function MusicLibrary({ member = false, headerExtra }: { member?: boolean; /** A button next to "Add song" (the studio's client-only music) */ headerExtra?: React.ReactNode }) {
  const [songs, setSongs] = useState<LibrarySong[]>([]);
  const [cat, setCat] = useState<TagCatalog>(EMPTY_CATALOG);
  const [loading, setLoading] = useState(true);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [q, setQ] = useState("");
  const [event, setEvent] = useState("");
  /** The shots ticked under the chosen event type (Holud › Bride single…). None = every song of the event. */
  const [shots, setShots] = useState<string[]>([]);
  /** The Filters panel (Faisal 22-DEC-2026): several choices in each part. A song fits when it matches one choice of
   * every part that has any (Bangla + Hindi = either; Bangla + Female voice = both). Empty every time the page opens. */
  const [fx, setFx] = useState<Fx>(NO_FX);
  /** Long lists come a page at a time. */
  const [pg, setPg] = useState({ k: "", n: 1 });
  /** Phones: the filters wait behind one button, and open as a sheet. */
  const [sheet, setSheet] = useState<false | "folders" | "filters">(false);
  /** Phones: the search box stays folded until its button is pressed (or something is typed in it). */
  const [searchOpen, setSearchOpen] = useState(false);
  /** Phones: one song in a row (the usual) or two small ones; kept on this device. */
  const [mcols, setMcols] = useState<1 | 2>(() => { try { return localStorage.getItem("sp-music-cols-m2") === "1" ? 1 : 2; } catch { return 2; } });
  const pickMcols = (n: 1 | 2) => { setMcols(n); try { if (n === 1) localStorage.setItem("sp-music-cols-m2", "1"); else localStorage.removeItem("sp-music-cols-m2"); } catch { /* private window */ } };
  /** Songs in one row on a wide screen: 0 = the usual three; the studio's choice is kept on this device. */
  // Songs in a row on a computer: five unless the person chose otherwise (Faisal 5-DEC-2026; a new key, so
  // everyone starts from five once). 0 = the usual five.
  const [cols, setCols] = useState(() => { try { const n = Number(localStorage.getItem("sp-music-cols2")); return n >= 2 && n <= 6 ? n : 0; } catch { return 0; } });
  const xl = useSyncExternalStore(subscribeXl, () => window.matchMedia(XL).matches, () => true);
  const xxl = useSyncExternalStore(subscribeXxl, () => window.matchMedia(XXL).matches, () => true);
  const usual = xxl ? DEFAULT_COLS : xl ? 4 : 3;
  const pickCols = (n: number) => { const v = n === usual ? 0 : n; setCols(v); try { if (v) localStorage.setItem("sp-music-cols2", String(v)); else localStorage.removeItem("sp-music-cols2"); } catch { /* private window */ } };
  /** One YouTube player for the page; it sits in the card of the song that plays, with our own bar to drag. */
  const { host: playerHost, ...player } = usePlayer({ bare: true });
  /** The add / edit drawer: a song to edit, or a link to start a new one with. */
  const [form, setForm] = useState<{ song?: LibrarySong; url?: string; from?: OutsideSong } | null>(null);
  /** Songs from outside the studio's library (StuPanel picks, other studios, its clients). */
  const [out, setOut] = useState<OutsideMusic | null>(null);
  // Opens on StuPanel picks from the first moment (no "My songs" flash while loading). If the studio turned picks
  // off, or there are none, it moves to My songs once the lists have loaded.
  const [tab, setTab] = useState<"mine" | "favs" | "picks" | "fresh" | "community" | "clients" | "hidden">("picks");
  /** New & Trending shows one of its two lists at a time; null = trending when there is any, else new. */
  const [freshPick, setFreshPick] = useState<"trending" | "new" | null>(null);
  const freshMode = freshPick ?? ((out?.fresh?.trending.length ?? 0) > 0 ? "trending" : "new");
  const [tabTouched, setTabTouched] = useState(false);
  const picksOn = !!out && out.settings.picks !== "off" && out.picks.length > 0;
  if (tab === "picks" && !tabTouched && !loading && !picksOn) setTab("mine");
  /** The song just hidden, for Undo (a few seconds). */
  const [justHid, setJustHid] = useState<OutsideSong | null>(null);
  /** The studio's favourite songs (starred from any list), newest first. */
  const [favs, setFavs] = useState<{ youtubeId: string; title: string; channel: string | null; thumb: string; url: string }[]>([]);
  const [world, setWorld] = useState(false);

  const load = useCallback(async () => {
    try {
      const [s, t, o, f] = await Promise.all([apiFetch(`${API}/music/songs`), apiFetch(`${API}/music/tags`), apiFetch(`${API}/music/outside`).catch(() => null), apiFetch(`${API}/music/favorites`).catch(() => null)]);
      if (f?.ok) setFavs((await f.json()).favorites ?? []);
      if (s.ok) setSongs(await s.json());
      if (t.ok) setCat({ ...EMPTY_CATALOG, ...(await t.json()) });
      if (o?.ok) setOut(await o.json());
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    apiFetch(`${API}/companies/settings`).then(r => (r.ok ? r.json() : null)).then(d => { if (d) setEnabled(!!d.features?.musicSelection); }).catch(() => {});
  }, []);

  // One search over all four lists; each tab shows how many it found.
  const lists = useMemo(() => {
    const mineIds = new Set(songs.map(s => s.youtubeId));
    const live = (l: OutsideSong[]) => l.map(s => ({ ...s, mine: mineIds.has(s.youtubeId) }));
    // Favourites: the richest copy of each starred song (own library first), else the saved name.
    const all = new Map<string, LibrarySong | OutsideSong>();
    for (const l of [live(out?.fromClients ?? []), live(out?.community.world ?? []), live(out?.community.country ?? []), live(out?.picks ?? []), songs as (LibrarySong | OutsideSong)[]]) for (const x of l) all.set(x.youtubeId, x);
    const favList = favs.map(f => all.get(f.youtubeId) ?? ({ youtubeId: f.youtubeId, title: f.title, channel: f.channel ?? undefined, thumb: f.thumb, url: f.url, events: [], videos: [], moods: [], language: null, mine: mineIds.has(f.youtubeId) } as OutsideSong));
    return {
      favs: favList as (LibrarySong | OutsideSong)[],
      mine: songs as (LibrarySong | OutsideSong)[],
      picks: live(out?.picks ?? []) as (LibrarySong | OutsideSong)[],
      fresh: live((freshMode === "trending" ? out?.fresh?.trending : out?.fresh?.new) ?? []) as (LibrarySong | OutsideSong)[],
      community: live((world ? out?.community.world : out?.community.country) ?? []) as (LibrarySong | OutsideSong)[],
      clients: live(out?.fromClients ?? []).filter(s => !s.mine) as (LibrarySong | OutsideSong)[],
      hidden: live(out?.hiddenSongs ?? []) as (LibrarySong | OutsideSong)[],
    };
  }, [songs, out, world, favs, freshMode]);
  const foundIn = useMemo(() => ({
    mine: searchSongs(lists.mine, q, cat).map(h => h.song), favs: searchSongs(lists.favs, q, cat).map(h => h.song), picks: searchSongs(lists.picks, q, cat).map(h => h.song), fresh: searchSongs(lists.fresh, q, cat).map(h => h.song),
    community: searchSongs(lists.community, q, cat).map(h => h.song), clients: searchSongs(lists.clients, q, cat).map(h => h.song),
    hidden: searchSongs(lists.hidden, q, cat).map(h => h.song),
  }), [lists, q, cat]);
  const source = lists[tab];
  const found = foundIn[tab];
  const factsOf = useMemo(() => source.map(fact), [source]);
  const eras = useMemo(() => erasOf(factsOf), [factsOf]);
  /** What the Event and Video rows leave, before the Sound row: its chips count from this. */
  const kids = useCallback((id: string) => cat.events.filter(c => c.parent === id), [cat.events]);
  /** A song is in an event type's folder when it has the event's tag or one of its shots. */
  const tagOf = useCallback((id: string) => cat.events.find(t => t.id === id), [cat.events]);
  const inEvent = useCallback((s: { events: string[] }, id: string) => hasEvent(s.events, tagOf(id)) || kids(id).some(c => hasEvent(s.events, c)), [kids, tagOf]);
  const inFolder = useCallback((s: { events: string[] }) => (!event || inEvent(s, event)) && (!shots.length || shots.some(x => hasEvent(s.events, tagOf(x)))), [event, shots, inEvent, tagOf]);
  const blocks = useMemo(() => shotBlocks(cat), [cat]);
  /** Shots whose name (or another name of it) is what was typed: "couple" → Holud › Couple, Muslim wedding › Couple… */
  const folderHits = useMemo(() => {
    const w = plainText(q);
    if (w.length < 3 || event) return [];
    const fits = (t: MusicTag) => { const n = plainText(t.name); return n === w || n.startsWith(w) || n.includes(` ${w}`) || t.also.some(a => plainText(a) === w); };
    return cat.events.filter(t => t.parent && fits(t))
      .map(shot => ({ shot, event: cat.events.find(e => e.id === shot.parent) }))
      .filter((h): h is { shot: MusicTag; event: MusicTag } => !!h.event)
      .map(h => ({ ...h, count: source.filter(s => hasEvent(s.events, h.shot)).length }))
      .filter(h => h.count > 0)
      .slice(0, 12);
  }, [q, event, cat.events, source]);
  const inPlace = useMemo(() => found.filter(inFolder), [found, inFolder]);
  const shown = useMemo(() => inPlace.filter(s => fxFits(s, fx)), [inPlace, fx]);
  /**
   * Folders with a song in this list (Faisal 22-DEC-2026): an empty one is not shown, and comes back by itself with its
   * first song. Counted before the search and the filters, so the list does not jump while someone types or filters.
   */
  const filled = useMemo(() => new Set(cat.events.filter(t => source.some(s => hasEvent(s.events, t))).map(t => t.id)), [cat.events, source]);
  const usedEvents = cat.events.filter(t => !t.parent && (filled.has(t.id) || event === t.id || kids(t.id).some(c => filled.has(c.id))));
  // The events usual in the studio's country come first; the rest wait behind "More events" (the chosen one always shows).
  /** StuPanel can switch instrumental music off for everyone (admin → Music → Tags): then nothing here asks about it. */
  const hasInst = cat.languages.some(l => l.id === "instrumental");
  const eventName = cat.events.find(t => t.id === event)?.name ?? "";
  const fxOn = FX_KEYS.reduce((n, k) => n + fx[k].length, 0);
  const filtering = !!(event || shots.length || fxOn);
  // A new list or filter starts from the first page again.
  const pageKey = [tab, freshMode, event, shots.join(","), JSON.stringify(fx), q, world].join("|");
  const pages = pg.k === pageKey ? pg.n : 1;
  /** The video shown big, over the page. */
  const [big, setBig] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const onId = player.song?.youtubeId ?? "";
  // One video for the whole page: it is laid over the picture of the song that plays, so a new song starts in the
  // same player at once (no new player each time). Big view is the same video, over the page.
  const placeRef = useRef<() => void>(() => {});
  useLayoutEffect(() => {
    const place = () => {
      const el = layer.current, box = root.current;
      if (!el || !box) return;
      if (big && onId) { el.style.cssText = ""; return; }
      // No song on (or its card is not on the page): the player waits off the screen, ready for the next tap.
      const pic = onId ? box.querySelector<HTMLElement>(`[data-song-pic="${onId}"]`) : null;
      if (!pic) { el.style.cssText = "left:-9999px;top:0;width:320px;height:180px;"; return; }
      const a = pic.getBoundingClientRect(), b = box.getBoundingClientRect();
      el.style.cssText = `left:${a.left - b.left}px;top:${a.top - b.top}px;width:${a.width}px;height:${a.height}px;`;
    };
    placeRef.current = place;
    place();
  });
  useEffect(() => {
    const box = root.current; if (!box) return;
    const again = () => placeRef.current();
    const ro = new ResizeObserver(again); ro.observe(box);
    // Cards rise into place when a list opens: measure once more after that.
    const t = setTimeout(again, 480);
    return () => { ro.disconnect(); clearTimeout(t); };
  }, [pageKey, pages, onId]);
  useEffect(() => { if (!big) return; const k = (e: KeyboardEvent) => { if (e.key === "Escape") setBig(false); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [big]);
  /** Songs (after the search) that fit an event: its own tag or one of its rituals. A chip with none is not shown (the chosen one always is). */
  const evCount = (id: string) => found.filter(s => inEvent(s, id)).length;
  const shotCount = (id: string) => found.filter(s => hasEvent(s.events, tagOf(id))).length;
  const pasted = youtubeIdOf(q);
  const tabs = [
    { id: "picks" as const, label: "StuPanel picks", icon: Sparkles, on: (loading && !out) || (!!out && out.settings.picks !== "off") },
    { id: "fresh" as const, label: "New & Trending", icon: TrendingUp, on: !!out && out.settings.picks !== "off" && ((out.fresh?.trending.length ?? 0) + (out.fresh?.new.length ?? 0) > 0) },
    { id: "mine" as const, label: "My songs", icon: Music2, on: true },
    { id: "favs" as const, label: "Favourites", icon: Heart, on: true },
    { id: "community" as const, label: "Popular in studios", icon: Building2, on: !!out && out.settings.community !== "off" },
    { id: "clients" as const, label: "From my clients", icon: Users, on: !!out && out.settings.fromClients !== "off" },
    // Only when something is hidden; quieter than the other tabs.
    { id: "hidden" as const, label: "Hidden", icon: EyeOff, on: lists.hidden.length > 0 || tab === "hidden" },
  ].filter(t => t.on);

  const favIds = useMemo(() => new Set(favs.map(f => f.youtubeId)), [favs]);
  /** Star / unstar a song (any list). */
  async function toggleFav(s: LibrarySong | OutsideSong) {
    const on = !favIds.has(s.youtubeId);
    const r = await apiFetch(`${API}/music/favorite`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ youtubeId: s.youtubeId, title: s.title, channel: s.channel ?? null, on }) }).catch(() => null);
    if (!r?.ok) { notify("Couldn't save", { error: true }); return; }
    setFavs((await r.json()).favorites ?? []);
    notify(on ? "Added to Favourites" : "Taken out of Favourites");
  }
  /** The YouTube link on the clipboard in one tap. */
  async function copyLink(s: LibrarySong | OutsideSong) {
    try { await navigator.clipboard.writeText(s.url); notify("Link copied"); }
    catch { notify("Couldn't copy", { error: true }); }
  }

  /** Never show this outside song to this studio again (it moves to the Hidden tab, with Undo for a few seconds). */
  async function hide(s: OutsideSong) {
    const r = await apiFetch(`${API}/music/hide`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ youtubeId: s.youtubeId, hidden: true }) }).catch(() => null);
    if (!r?.ok) { notify("Couldn't hide", { error: true }); return; }
    const drop = (l: OutsideSong[]) => l.filter(x => x.youtubeId !== s.youtubeId);
    setOut(o => (o ? { ...o, picks: drop(o.picks), fromClients: drop(o.fromClients), community: { country: drop(o.community.country), world: drop(o.community.world) }, hiddenSongs: [s, ...drop(o.hiddenSongs ?? [])] } : o));
    setJustHid(s);
  }
  // The Undo bar goes away by itself.
  useEffect(() => { if (!justHid) return; const t = setTimeout(() => setJustHid(null), 8000); return () => clearTimeout(t); }, [justHid]);
  /** Bring hidden songs back into the lists (one, or all). */
  async function unhide(list: OutsideSong[]) {
    const ok = await Promise.all(list.map(s => apiFetch(`${API}/music/hide`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ youtubeId: s.youtubeId, hidden: false }) }).then(r => r.ok).catch(() => false)));
    if (ok.some(x => !x)) notify("Couldn't bring every song back. Try again.", { error: true });
    else notify(list.length === 1 ? "Shown again" : `${list.length} songs shown again`);
    setJustHid(null);
    const o = await apiFetch(`${API}/music/outside`).catch(() => null);
    if (o?.ok) { const d: OutsideMusic = await o.json(); setOut(d); if (tab === "hidden" && !(d.hiddenSongs ?? []).length) setTab("mine"); }
  }

  async function remove(s: LibrarySong) {
    if (!(await askConfirm({ title: "Remove this song?", message: s.title, confirmLabel: "Remove", danger: true }))) return;
    const r = await apiFetch(`${API}/music/songs/${s.id}`, { method: "DELETE" }).catch(() => null);
    if (!r?.ok) { notify("Couldn't remove", { error: true }); return; }
    setSongs(p => p.filter(x => x.id !== s.id)); notify("Removed");
  }

  /** Event types in the list: the ones with shots first (Holud, the weddings), then the rest, fullest first. */
  // In the server's order: a wedding's events as they happen, then the other events A to Z.
  // The folder list is as tall as the room under it (and above the player bar), so its last rows can always be reached.
  const foldersBox = useStickyFit<HTMLElement>(player.song ? 92 : 0);
  const folderEvents = usedEvents.map(t => ({ t, n: evCount(t.id), ch: kids(t.id).filter(c => filled.has(c.id) || shots.includes(c.id)) }));
  const clearAll = () => { setEvent(""); setShots([]); setFx(NO_FX); };
  /** The folder the songs are filed in: the event type, and inside it the shots (in their blocks). Same list on a computer (left panel) and in the phone's sheet. */
  const row = (on: boolean, dim: boolean) => cn("sp-press w-full min-h-11 px-3 rounded-[14px] text-left text-[14px] inline-flex items-center gap-2 transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-[#7D5CEF]/40",
    on ? "bg-[#EEE8FD] text-[#5B3FD0] font-extrabold" : cn("font-semibold hover:bg-[#F5F3FA]", dim ? "text-[#6B6680]" : "text-[#17151F]"));
  const folders = (
    <div className="flex flex-col gap-0.5">
      <button type="button" aria-pressed={!event} onClick={() => { setEvent(""); setShots([]); }}
        className={cn("sp-press w-full min-h-11 px-3 rounded-[14px] text-left text-[14px] font-bold inline-flex items-center gap-2 transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-[#7D5CEF]/40", !event ? "bg-[#7D5CEF] text-white" : "text-[#17151F] hover:bg-[#F5F3FA]")}>
        <span className="flex-1">All songs</span><span className="text-[13px] tabular-nums">{found.length}</span>
      </button>
      {!folderEvents.some(x => x.t.section) && <p className="px-3 pt-3 pb-1 text-xs font-bold text-[#6B6680]">Event type</p>}
      {folderEvents.map(({ t, n, ch }, i) => {
        const on = event === t.id;
        const head = eventHead(t) !== eventHead(folderEvents[i - 1]?.t) ? eventHead(t) : "";
        return (
          <div key={t.id}>
            {/* A section label, not a folder: small, with a line running to the edge, so nobody tries to open it */}
            {head && <p className="flex items-center gap-2.5 pl-3 pr-1 pt-4 pb-1.5 text-[11.5px] font-semibold text-[#6B6680] select-none cursor-default"><span>{head}</span><span className="h-px flex-1 bg-[#E6E1F0]" aria-hidden /></p>}
            <button type="button" aria-expanded={on} onClick={() => { setEvent(on ? "" : t.id); setShots([]); }} className={row(on, !n)}>
              <span className="flex-1 min-w-0 truncate">{t.name}</span>
              <span className="text-[13px] font-semibold tabular-nums">{n}</span>
              <ChevronRight className={cn("w-4 h-4 flex-shrink-0 transition-transform duration-200", on && "rotate-90")} aria-hidden />
            </button>
            {on && (
              <div className="sp-reveal ml-3 pl-2 mt-0.5 mb-2 border-l-2 border-[#EEE8FD] flex flex-col gap-0.5" role="group" aria-label={`Shots of ${t.name}`}>
                {ch.length === 0 && <p className="px-2 py-2 text-[13px] leading-snug text-[#6B6680]">No smaller folders with songs yet. Songs here are kept under the event type only.</p>}
                {blocks.map(([g, label]) => {
                  const list = ch.filter(c => blockOf(blocks, c) === g);
                  if (!list.length) return null;
                  return (
                    <Fragment key={g}>
                      <p className="px-2 pt-2.5 pb-0.5 text-xs font-bold text-[#6B6680]">{label}</p>
                      {list.map(c => { const ticked = shots.includes(c.id), k = shotCount(c.id); return (
                        <button key={c.id} type="button" aria-pressed={ticked} onClick={() => setShots(p => (ticked ? p.filter(x => x !== c.id) : [...p, c.id]))}
                          className={cn("sp-press w-full min-h-10 px-2 rounded-[10px] text-left text-[13.5px] inline-flex items-center gap-2.5 transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-[#7D5CEF]/40", ticked ? "bg-[#F5F3FA] font-bold text-[#17151F]" : cn("font-medium hover:bg-[#F5F3FA]", k ? "text-[#17151F]" : "text-[#6B6680]"))}>
                          <span className={cn("w-[18px] h-[18px] rounded-[6px] border-[1.5px] flex items-center justify-center flex-shrink-0 transition-colors", ticked ? "bg-[#7D5CEF] border-[#7D5CEF] text-white" : "bg-white border-[#A29DB3] text-transparent")}><Check className="w-3 h-3" strokeWidth={3.5} aria-hidden /></span>
                          <span className="flex-1 min-w-0">{c.name}</span>
                          <span className="text-xs text-[#6B6680] tabular-nums">{k}</span>
                        </button>
                      ); })}
                    </Fragment>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
  /** A filter as one small pill-shaped menu. */
  const asSong = (s: LibrarySong | OutsideSong) => ({ youtubeId: s.youtubeId, title: s.title, channel: s.channel ?? undefined, thumb: s.thumb, url: s.url });
  /** The songs on the page, in order: when one ends the next plays. */
  const queue = shown.slice(0, pages * PAGE).map(asSong);

  // ── Find the playing song (Faisal 12-DEC-2026) ──
  // Where a song was started from (list, folder, filters, search), so "Show this song" can take the page back there.
  type Place = { tab: typeof tab; freshPick: typeof freshPick; world: boolean; q: string; event: string; shots: string[]; fx: Fx };
  const placeOf = useRef(new Map<string, Place>());
  const here = (): Place => ({ tab, freshPick, world, q, event, shots, fx });
  const playFrom = (s: Parameters<typeof asSong>[0]) => {
    // The whole queue comes from this place too (next / back play its songs).
    const at = here();
    for (const x of queue) placeOf.current.set(x.youtubeId, at);
    placeOf.current.set(s.youtubeId, at);
    player.play(asSong(s), queue);
  };
  const [seek, setSeek] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const findSong = () => {
    const id = player.song?.youtubeId;
    if (!id) return;
    if (!shown.some(s => s.youtubeId === id)) {
      // Not in what the page shows now: back to the list and folder it was started from.
      const at = placeOf.current.get(id);
      if (at) {
        setTabTouched(true); setTab(at.tab); setFreshPick(at.freshPick); setWorld(at.world); setQ(at.q); setEvent(at.event); setShots(at.shots);
        setFx(at.fx);
      } else {
        // Started elsewhere (a song from the next button…): show every song of the list, searched by its name.
        setEvent(""); setShots([]); setFx(NO_FX); setQ(player.song?.title ?? "");
      }
    }
    setSeek(id);
  };
  // After the page shows the right list: open enough pages, then bring the card to the middle and make it shine.
  useEffect(() => {
    if (!seek) return;
    const i = shown.findIndex(s => s.youtubeId === seek);
    const id = requestAnimationFrame(() => {
      if (i >= pages * PAGE) { setPg({ k: pageKey, n: Math.ceil((i + 1) / PAGE) }); return; }
      const card = root.current?.querySelector<HTMLElement>(`[data-song-pic="${seek}"]`)?.closest("li");
      setSeek(null);
      if (!card) { if (i < 0) notify("This song is not in this list any more"); return; }
      card.scrollIntoView({ behavior: "smooth", block: "center" });
      setFlash(seek);
      setTimeout(() => setFlash(f => (f === seek ? null : f)), 1800);
    });
    return () => cancelAnimationFrame(id);
  }, [seek, shown, pages, pageKey]);
  /** The parts of the Filters panel, each with its choices; a choice's number is how many songs it would show. */
  const fxParts = useMemo(() => {
    const voices = [...VOCALS, ...(hasInst ? [{ id: "instrumental", name: "Instrumental (music only)" }] : [])];
    const parts: { k: FxKey; title: string; opts: { id: string; name: string }[]; fact?: boolean }[] = [
      { k: "lang", title: "Language", opts: cat.languages.filter(l => l.id !== "instrumental") },
      { k: "voice", title: "Voice", opts: voices, fact: true },
      { k: "mood", title: "Mood", opts: cat.moods, fact: true },
      { k: "tempo", title: "Tempo", opts: TEMPOS, fact: true },
      { k: "era", title: "Released", opts: eras, fact: true },
      { k: "video", title: "Kind of video", opts: cat.videos },
    ];
    return parts.map(p => {
      const base = inPlace.filter(s => fxFits(s, fx, p.k));
      const opts = p.opts.map(o => ({ ...o, n: base.filter(s => (fxValues(s, p.k) ?? []).includes(o.id)).length }))
        // Long lists keep only the choices that have songs; short fixed ones (voice, tempo) keep all, greyed at 0.
        .filter(o => o.n > 0 || fx[p.k].includes(o.id) || p.k === "voice" || p.k === "tempo");
      const unknown = p.fact ? base.filter(s => fxValues(s, p.k) === null).length : 0;
      return { ...p, opts, unknown, total: base.length };
    }).filter(p => p.opts.some(o => o.n > 0) || fx[p.k].length > 0);
  }, [cat, eras, hasInst, inPlace, fx]);
  const fxToggle = (k: FxKey, id: string) => setFx(f => ({ ...f, [k]: f[k].includes(id) ? f[k].filter(x => x !== id) : [...f[k], id] }));
  const fxName = (k: FxKey, id: string) => fxParts.find(p => p.k === k)?.opts.find(o => o.id === id)?.name
    ?? (k === "lang" ? tagName(cat.languages, id) : k === "mood" ? tagName(cat.moods, id) : k === "video" ? tagName(cat.videos, id) : id);
  const fxPanel = (
    <div className="flex flex-col gap-5">
      {fxParts.map(p => (
        <fieldset key={p.k} className="min-w-0">
          <legend className="text-[12.5px] font-bold uppercase tracking-[.06em] text-[#6B6680] mb-2">{p.title}{fx[p.k].length > 0 && <span className="ml-1.5 normal-case tracking-normal text-[#5B3FD0]">· {fx[p.k].length} chosen</span>}</legend>
          <div className="flex flex-wrap gap-1.5">
            {p.opts.map(o => { const on = fx[p.k].includes(o.id); const none = !on && o.n === 0; return (
              <button key={o.id} type="button" aria-pressed={on} disabled={none} onClick={() => fxToggle(p.k, o.id)}
                className={cn("sp-press min-h-10 pl-3.5 pr-3 rounded-full border text-[13.5px] font-semibold inline-flex items-center gap-2 transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-[#7D5CEF]/40",
                  on ? "bg-[#7D5CEF] border-[#7D5CEF] text-white" : "bg-white border-[#DDD8E8] text-[#17151F] hover:bg-[#F5F3FA]", none && "opacity-45 cursor-not-allowed hover:bg-white")}>
                {on && <Check className="w-3.5 h-3.5 -ml-0.5" aria-hidden />}{o.name}
                <span className={cn("tabular-nums text-[12px] font-semibold", on ? "text-white/80" : "text-[#6B6680]")}>{o.n}</span>
              </button>
            ); })}
          </div>
          {p.unknown > 0 && <p className="mt-2 text-[12.5px] leading-snug text-[#6B6680]">{p.unknown} of {p.total} song{p.total === 1 ? "" : "s"} not checked for this yet — they don&apos;t show when you choose here.</p>}
        </fieldset>
      ))}
      {fxParts.length === 0 && <p className="text-[14px] text-[#6B6680]">No filters for these songs yet.</p>}
    </div>
  );
  /** Where a song is filed, in a few words: "Holud › Bride single". */
  const folderOf = (s: { events: string[] }) => {
    const names = s.events.map(id => { const t = cat.events.find(x => x.id === id); return t?.parent ? `${tagName(cat.events, t.parent)} › ${t.name}` : null; }).filter(Boolean) as string[];
    const list = names.length ? names : s.events.map(id => tagName(cat.events, id));
    return list.length ? list[0] + (list.length > 1 ? ` +${list.length - 1}` : "") : "";
  };
  // The studio's own count of songs in a row applies on wide screens; phones and tablets keep one and two.
  const m2 = mcols === 2;
  // Usual: three on a small laptop, five on a computer screen. A chosen count applies from laptop width up.
  const perRow = cols || usual;
  const gridCls = cn("grid sm:grid-cols-2 gap-4", m2 ? "grid-cols-2 max-sm:gap-2.5" : "grid-cols-1", cols ? "lg:[grid-template-columns:repeat(var(--cols),minmax(0,1fr))]" : "lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5", perRow >= 5 && "xl:gap-3");
  const gridStyle = cols ? ({ ["--cols" as string]: cols } as React.CSSProperties) : undefined;
  /** Many small cards: the tags are left out so the title and the buttons still fit. */
  const small = perRow >= 4;

  return (
    <div ref={root} className="relative">
      <BackToTop raised={!!player.song} />
      <PageHeader icon={Music2} color="orchid" title="Music Library" sub={`${songs.length} song${songs.length === 1 ? "" : "s"} — suggested to clients when they choose music`}>
        {headerExtra}
        <button type="button" onClick={() => setForm({})} className="h-11 px-5 rounded-full bg-[#7D5CEF] text-white text-sm font-semibold inline-flex items-center gap-1.5 shadow-[0_10px_24px_-12px_rgba(125,92,239,.9)]">
          <Plus className="w-4 h-4" />Add song
        </button>
      </PageHeader>

      {enabled === false && !member && (
        <div className="mb-5 rounded-[18px] bg-[#FBF2FA] p-4 flex items-center gap-3">
          <p className="flex-1 text-[14px] text-[#58244E]"><b>Music selection is turned off.</b> Turn it on to let clients choose songs from their portal.</p>
          <Link href="/settings?pane=music" className="h-10 px-4 rounded-full bg-[#9E3A8C] text-white text-[13px] font-semibold inline-flex items-center flex-shrink-0">Open Settings</Link>
        </div>
      )}

      {/* Where the songs come from */}
      {tabs.length > 1 && (
        <div className="flex gap-1.5 overflow-x-auto -mx-1 px-1 pb-1 mb-3 [scrollbar-width:none]" role="tablist" aria-label="Songs from">
          {/* A list with no songs is not shown (the first and the open one always stay). */}
          {tabs.filter((t, i) => loading || i === 0 || tab === t.id || lists[t.id].length > 0).map(t => { const on = tab === t.id; const n = (q ? foundIn : lists)[t.id].length; return (
            <button key={t.id} type="button" role="tab" aria-selected={on} onClick={() => { setTabTouched(true); setTab(t.id); clearAll(); }}
              className={cn("h-11 pl-3.5 pr-4 rounded-full text-[13.5px] font-bold whitespace-nowrap inline-flex items-center gap-2 transition-all flex-shrink-0",
                on ? "bg-[#7D5CEF] text-white shadow-[0_10px_22px_-12px_rgba(125,92,239,.9)]"
                  : t.id === "hidden" ? "bg-transparent border border-dashed border-[#CFC8DD] text-[#6B6680] hover:bg-white/60"
                  : "bg-white text-[#4A4658] hover:bg-[#F5F3FA]")}>
              <t.icon className="w-4 h-4" />{t.label}
              {!loading && <span className={cn("h-5 min-w-5 px-1.5 rounded-full text-[11.5px] font-bold inline-flex items-center justify-center tabular-nums", on ? "bg-white/25" : q && n ? "bg-[#EEE8FD] text-[#5B3FD0]" : "bg-[#F5F3FA] text-[#6B6680]")}>{n}</span>}
            </button>
          ); })}
          {!member && <Link href="/settings?pane=music" aria-label="Library settings" title="Library settings — choose which lists you and your clients see"
            className="ml-auto h-11 pl-3.5 pr-4 rounded-full bg-white text-[#4A4658] hover:bg-[#F5F3FA] text-[13.5px] font-bold inline-flex items-center gap-2 flex-shrink-0 max-sm:w-11 max-sm:px-0 max-sm:justify-center"><Settings className="w-4 h-4" aria-hidden /><span className="max-sm:hidden">Settings</span></Link>}
        </div>
      )}
      {justHid && (
        <div role="status" className="fixed z-[60] left-1/2 -translate-x-1/2 bottom-[calc(env(safe-area-inset-bottom)+88px)] lg:bottom-6 w-[min(92vw,440px)] rounded-full bg-[#17151F] text-white pl-5 pr-2 py-2 flex items-center gap-3 shadow-[0_18px_40px_-16px_rgba(22,18,40,.6)]">
          <span className="flex-1 min-w-0 text-[13.5px] truncate">Hidden for the studio · in the Hidden tab</span>
          <button type="button" onClick={() => void unhide([justHid])} className="h-9 px-4 rounded-full bg-white/15 hover:bg-white/25 text-[13px] font-semibold inline-flex items-center gap-1.5 flex-shrink-0"><Undo2 className="w-3.5 h-3.5" />Undo</button>
        </div>
      )}

      {tab === "fresh" && (
        <div className="mb-3 rounded-[16px] bg-white/70 px-4 py-2 flex items-center gap-3 flex-wrap text-[13px] text-[#4A4658]">
          <p className="flex-1 min-w-[200px]">{freshMode === "trending" ? "Songs studios are using this month, and StuPanel's own choices. No studio is named." : "Songs StuPanel added in the last two weeks, and songs that came out this year or last."}</p>
          <div className="inline-flex p-1 rounded-full bg-[#F5F3FA]" role="radiogroup" aria-label="Which songs">
            {(["trending", "new"] as const).map(m => { const n = out?.fresh?.[m].length ?? 0; const on = freshMode === m; return (
              <button key={m} type="button" role="radio" aria-checked={on} disabled={!n && !on} onClick={() => { setFreshPick(m); }}
                className={cn("h-8 px-3 rounded-full text-[12.5px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-40", on ? "bg-[#17151F] text-white" : "text-[#4A4658]")}>
                {m === "trending" ? <Flame className="w-3.5 h-3.5" aria-hidden /> : <Sparkles className="w-3.5 h-3.5" aria-hidden />}{m === "trending" ? "Trending" : "New"}<span className="tabular-nums opacity-70">{n}</span>
              </button>
            ); })}
          </div>
        </div>
      )}

      {(tab === "community" || tab === "hidden") && (
        <div className="mb-3 rounded-[16px] bg-white/70 px-4 py-2 flex items-center gap-3 flex-wrap text-[13px] text-[#4A4658]">
          <p className="flex-1 min-w-[200px]">{tab === "community" ? "What other studios use, most used first. No studio is named." : "Songs hidden by you or your team."}</p>
          {tab === "hidden" && lists.hidden.length > 1 && (
            <button type="button" onClick={() => void unhide(lists.hidden as OutsideSong[])} className="h-9 px-4 rounded-full bg-[#17151F] text-white text-[13px] font-semibold inline-flex items-center gap-1.5">Show all again</button>
          )}
          {tab === "community" && (
            <div className="inline-flex p-1 rounded-full bg-[#F5F3FA]" role="radiogroup" aria-label="Which studios">
              <button type="button" role="radio" aria-checked={!world} onClick={() => setWorld(false)} className={cn("h-8 px-3 rounded-full text-[12.5px] font-semibold", !world ? "bg-[#17151F] text-white" : "text-[#4A4658]")}>My country</button>
              <button type="button" role="radio" aria-checked={world} onClick={() => setWorld(true)} className={cn("h-8 px-3 rounded-full text-[12.5px] font-semibold inline-flex items-center gap-1", world ? "bg-[#17151F] text-white" : "text-[#4A4658]")}><Globe2 className="w-3.5 h-3.5" />Worldwide</button>
            </div>
          )}
        </div>
      )}

      <div className="xl:flex xl:items-start xl:gap-5">
        {/* Computer: the folders stay at the side while the songs scroll */}
        <nav ref={foldersBox} aria-label="Song folders" className="hidden xl:block w-[252px] flex-shrink-0 sticky top-[76px] max-h-[calc(100dvh-92px)] overflow-y-auto overscroll-contain bg-white rounded-[22px] p-2.5 border border-[#E6E1F0] shadow-[0_10px_28px_-18px_rgba(40,28,96,.35)]">{folders}</nav>

        <div className="flex-1 min-w-0">
          {/* Find: search, then what the songs are for. One panel, so it reads as one tool. */}
          <section aria-label="Find songs" className="bg-white rounded-[20px] p-2.5 mb-3 flex flex-col gap-2 border border-[#E6E1F0] shadow-[0_10px_28px_-18px_rgba(40,28,96,.35)]">
            <div className={cn("items-center gap-2 flex-wrap sm:flex", searchOpen || q ? "flex" : "hidden")}>
              <SearchField className="flex-1 min-w-[200px] [&_.sp-sx]:h-10" autoFocus={searchOpen} value={q} onChange={setQ} label="Search songs"
                placeholder="Search a song, artist or tag, or paste a YouTube link" />
              <button type="button" onClick={() => setSheet("filters")} aria-haspopup="dialog" className={cn("sp-press hidden sm:inline-flex h-10 pl-3.5 pr-4 rounded-full border items-center gap-2 text-[13.5px] font-bold flex-shrink-0 focus:outline-none focus-visible:ring-4 focus-visible:ring-[#7D5CEF]/40", fxOn ? "bg-[#F3EEFF] border-[#B9ADEB] text-[#4B32B8]" : "bg-white border-[#DDD8E8] text-[#17151F] hover:bg-[#F5F3FA]")}>
                <ListFilter className="w-4 h-4" aria-hidden />Filters
                {fxOn > 0 && <span className="min-w-5 h-5 px-1.5 rounded-full bg-[#7D5CEF] text-white text-[11.5px] font-bold inline-flex items-center justify-center tabular-nums">{fxOn}</span>}
              </button>
              {/* How many songs sit in one row (wide screens). The usual is five. */}
              <div role="group" aria-label="Songs in a row" className="hidden lg:flex items-center gap-0.5 h-10 px-1 rounded-full bg-white border border-[#DDD8E8] flex-shrink-0">
                <button type="button" aria-label="Bigger cards" title="Bigger cards" disabled={perRow <= 2} onClick={() => pickCols(perRow - 1)} className="w-7 h-7 rounded-full bg-[#F1EFF6] hover:bg-[#EEE8FD] text-[#17151F] flex items-center justify-center disabled:opacity-40"><Minus className="w-4 h-4" /></button>
                <span className="px-1.5 text-[13px] font-semibold text-[#17151F] tabular-nums whitespace-nowrap inline-flex items-center gap-1.5"><LayoutGrid className="w-4 h-4 text-[#6B6680]" />{perRow} in a row</span>
                <button type="button" aria-label="Smaller cards" title="Smaller cards" disabled={perRow >= 6} onClick={() => pickCols(perRow + 1)} className="w-7 h-7 rounded-full bg-[#F1EFF6] hover:bg-[#EEE8FD] text-[#17151F] flex items-center justify-center disabled:opacity-40"><Plus className="w-4 h-4" /></button>
              </div>
            </div>

            {/* Phones and small laptops: the folders open as a sheet */}
            <div className="flex items-center gap-2 xl:hidden">
              <button type="button" onClick={() => setSheet("folders")} aria-haspopup="dialog" className={cn("sp-press flex-1 min-w-0 h-12 pl-4 pr-3 rounded-full border text-left inline-flex items-center gap-2.5", event ? "bg-[#F3EEFF] border-[#B9ADEB] text-[#4B32B8]" : "bg-white border-[#DDD8E8] text-[#17151F]")}>
                <FolderOpen className="w-4 h-4 flex-shrink-0" aria-hidden />
                <span className="flex-1 min-w-0 truncate text-[14px] font-bold">{event ? eventName + (shots.length ? ` › ${shots.map(id => tagName(cat.events, id)).join(", ")}` : "") : "All songs"}</span>
                <span className="text-[13px] font-semibold flex-shrink-0">Change</span>
              </button>
              <button type="button" onClick={() => setSheet("filters")} aria-haspopup="dialog" aria-label={fxOn ? `Filters, ${fxOn} on` : "Filters"} className={cn("sp-press sm:hidden relative w-12 h-12 rounded-full border inline-flex items-center justify-center flex-shrink-0", fxOn ? "bg-[#F3EEFF] border-[#B9ADEB] text-[#4B32B8]" : "bg-white border-[#DDD8E8] text-[#17151F]")}>
                <ListFilter className="w-[18px] h-[18px]" aria-hidden />
                {fxOn > 0 && <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-[#7D5CEF] text-white text-[11.5px] font-bold inline-flex items-center justify-center">{fxOn}</span>}
              </button>
              <button type="button" onClick={() => { const open = !searchOpen; setSearchOpen(open); if (open) setTimeout(() => root.current?.querySelector<HTMLInputElement>('section[aria-label="Find songs"] input[type="search"]')?.focus(), 60); }} aria-expanded={searchOpen || !!q} aria-label="Search songs" className={cn("sp-press sm:hidden w-12 h-12 rounded-full border inline-flex items-center justify-center flex-shrink-0", searchOpen || q ? "bg-[#F3EEFF] border-[#B9ADEB] text-[#4B32B8]" : "bg-white border-[#DDD8E8] text-[#17151F]")}><Search className="w-[18px] h-[18px]" aria-hidden /></button>
            </div>

            {/* A search for a shot ("couple"): the folders with that name, each with its event type, so it is clear which Couple is meant */}
            {!loading && folderHits.length > 0 && (
              <div className="px-1.5 pt-0.5">
                <p className="text-[12.5px] font-semibold text-[#6B6680] mb-1.5">Folders called &quot;{q.trim()}&quot; — choose which one you mean</p>
                <div className="flex flex-wrap gap-1.5">
                  {folderHits.map(h => (
                    <button key={h.shot.id} type="button" onClick={() => { setEvent(h.event.id); setShots([h.shot.id]); setQ(""); }}
                      className="sp-press min-h-10 max-w-full pl-3 pr-3.5 rounded-full border border-[#DDD8E8] bg-white hover:bg-[#F5F3FA] text-[13.5px] inline-flex items-center gap-2 focus:outline-none focus-visible:ring-4 focus-visible:ring-[#7D5CEF]/40">
                      <FolderOpen className="w-4 h-4 flex-shrink-0 text-[#5B3FD0]" aria-hidden />
                      <span className="truncate"><span className="font-medium text-[#4A4658]">{h.event.name} › </span><b className="font-bold text-[#17151F]">{h.shot.name}</b></span>
                      <span className="tabular-nums text-[12.5px] font-medium text-[#6B6680]">{h.count}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {!loading && (
              <div className="flex items-center gap-2 flex-wrap min-h-7 px-1.5">
                <p className="text-[13.5px] text-[#4A4658]" role="status"><b className="text-[#17151F]">{event ? eventName : "All songs"}</b> · <span className="tabular-nums">{shown.length}</span> song{shown.length === 1 ? "" : "s"}</p>
                {shots.map(id => (
                  <button key={id} type="button" onClick={() => setShots(p => p.filter(x => x !== id))} aria-label={`Remove ${tagName(cat.events, id)}`} className="sp-press sp-fade-in h-7 pl-3 pr-2 rounded-full bg-[#EEE8FD] text-[#5B3FD0] text-[13px] font-bold inline-flex items-center gap-1.5">{tagName(cat.events, id)}<X className="w-3.5 h-3.5" aria-hidden /></button>
                ))}
                {FX_KEYS.flatMap(k => fx[k].map(id => (
                  <button key={k + id} type="button" onClick={() => fxToggle(k, id)} aria-label={`Remove ${fxName(k, id)}`} className="sp-press sp-fade-in h-7 pl-3 pr-2 rounded-full bg-[#EEE8FD] text-[#5B3FD0] text-[13px] font-bold inline-flex items-center gap-1.5">{fxName(k, id)}<X className="w-3.5 h-3.5" aria-hidden /></button>
                )))}
                {filtering && <button type="button" onClick={clearAll} className="ml-auto h-7 px-3 rounded-full bg-[#F5F3FA] text-[12.5px] font-semibold text-[#17151F] inline-flex items-center gap-1.5 flex-shrink-0"><X className="w-3.5 h-3.5" />Clear filters</button>}
              </div>
            )}
          </section>

          {loading ? (
            <div className={gridCls} style={gridStyle}>{[0, 1, 2].map(i => <div key={i} className={cn("bg-white rounded-[22px] p-2.5", CARD_SHADOW)}><div className="sp-skel aspect-video rounded-[16px]" /><div className="sp-skel h-4 w-2/3 rounded-full mt-4 mx-1" /><div className="sp-skel h-3 w-1/3 rounded-full mt-2 mb-2 mx-1" /></div>)}</div>
          ) : tab === "favs" && source.length === 0 ? (
            <EmptyState icon={Heart} title="No favourites yet" text="Tap ♥ on any song — in My songs, StuPanel picks or the other lists — and it shows here." />
          ) : tab !== "mine" && source.length === 0 ? (
            <EmptyState icon={tab === "picks" ? Sparkles : tab === "community" ? Building2 : Users}
              title={tab === "picks" ? "No StuPanel picks yet" : tab === "community" ? (world ? "Nothing here yet" : "Nothing from your country yet") : "Nothing from your clients yet"}
              text={tab === "picks" ? "StuPanel will add songs here for every kind of video."
                : tab === "community" ? (world ? "A song shows here when two studios use it, or clients have chosen it a few times." : "A song shows here when two studios in your country use it. Try Worldwide.")
                : "When a client pastes their own YouTube link while choosing music, the song shows here."} />
          ) : songs.length === 0 && tab === "mine" ? (
            <EmptyState icon={Music2} title="No songs yet" text="Add the songs you like to use — for a Holud trailer, a wedding film, a reel. Clients see them as your suggestions when they choose music."
              action={<button type="button" onClick={() => setForm({})} className="mt-4 h-11 px-5 rounded-full bg-[#7D5CEF] text-white text-sm font-semibold inline-flex items-center gap-1.5"><Plus className="w-4 h-4" />Add your first song</button>} />
          ) : shown.length === 0 ? (
            <div className={cn("bg-white rounded-[22px] py-12 px-6 text-center", CARD_SHADOW)}>
              <span className="w-14 h-14 rounded-full bg-[#F5F3FA] flex items-center justify-center mx-auto"><Search className="w-6 h-6 text-[#A29DB3]" /></span>
              <p className="mt-4 text-base font-bold text-[#17151F]">{pasted ? (tab === "mine" ? "This song is not in your library" : "This song is not in this list") : "No song found"}</p>
              <p className="mt-1 text-[13.5px] text-[#6B6680]">{pasted ? "Add it with the tags it fits." : q ? `Nothing matches “${q.trim()}”${filtering ? " with these filters" : ""}.` : "No song in this folder yet."}</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button type="button" onClick={() => setForm(pasted ? { url: q.trim() } : {})} className="h-10 px-4 rounded-full bg-[#7D5CEF] text-white text-[13px] font-semibold inline-flex items-center gap-1.5"><Plus className="w-4 h-4" />{pasted ? "Add this song" : "Add from YouTube"}</button>
                {filtering && <button type="button" onClick={clearAll} className="h-10 px-4 rounded-full bg-[#F5F3FA] text-[#17151F] text-[13px] font-semibold">Clear filters</button>}
              </div>
            </div>
          ) : (
            <>
            <ul className={gridCls} style={gridStyle}>
              {shown.slice(0, pages * PAGE).map((s, i) => {
                const lib = "id" in s ? (s as LibrarySong) : null;
                const o = lib ? null : (s as OutsideSong);
                const ownTags = lib?.tags ?? [];
                const key = lib?.id ?? s.youtubeId;
                const untagged = !s.events.length && !s.videos.length && !ownTags.length;
                const folder = folderOf(s);
                const fav = favIds.has(s.youtubeId);
                const on = player.isOn(s.youtubeId);
                return (
                  <li key={key} className={cn("@container relative min-w-0 flex sp-pop-in", !on && "hover:z-20 focus-within:z-20")} style={{ animationDelay: `${Math.min(i % PAGE, 10) * 35}ms` }}>
                  <div className={cn("bg-white rounded-[22px] p-2.5 flex flex-col min-w-0 w-full transition-shadow", !on && "sp-lift", on && "ring-2 ring-[#7D5CEF]", flash === s.youtubeId && "ring-4 ring-[#3CCB9C] animate-pulse", m2 && "max-sm:rounded-[18px] max-sm:p-2", CARD_SHADOW)}>
                    <div data-song-pic={s.youtubeId} className="relative aspect-video rounded-[16px] overflow-hidden bg-[#17151F]">
                      {on ? null : (
                        <button type="button" onClick={() => playFrom(s)} aria-label={`Play ${s.title}`} className="group absolute inset-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={s.thumb} alt="" loading="lazy" className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" />
                          <span className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent" />
                          <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-white/95 flex items-center justify-center shadow-lg transition-transform group-hover:scale-110"><Play className="w-5 h-5 text-[#17151F] ml-0.5" fill="currentColor" /></span>
                          {lib && lib.usedCount > 0 && <span className="absolute left-2 bottom-2 h-6 px-2 rounded-full bg-white/95 text-[#9E3A8C] text-[11.5px] font-bold inline-flex items-center gap-1"><Flame className="w-3 h-3" />chosen {lib.usedCount}×</span>}
                          {o && (o.studios || o.times) && (
                            <span className="absolute left-2 bottom-2 h-6 px-2 rounded-full bg-white/95 text-[#17151F] text-[11.5px] font-bold inline-flex items-center gap-1">
                              {o.studios ? <><Building2 className="w-3 h-3 text-[#5B3FD0]" />{o.studios} studio{o.studios === 1 ? "" : "s"}{o.chosen ? <span className="text-[#9E3A8C] inline-flex items-center gap-0.5 ml-1"><Flame className="w-3 h-3" />{o.chosen}×</span> : null}</>
                                : <><Users className="w-3 h-3 text-[#5B3FD0]" />{o.times} client{o.times === 1 ? "" : "s"}</>}
                            </span>
                          )}
                          {/* New & Trending: why the song is here, when no studio count says it */}
                          {tab === "fresh" && o?.why && !o.studios && (
                            <span className="absolute left-2 bottom-2 h-6 px-2 rounded-full bg-white/95 text-[#17151F] text-[11.5px] font-bold inline-flex items-center gap-1">
                              {o.why === "pinned" ? <><Flame className="w-3 h-3 text-[#9E3A8C]" />Trending</> : o.why === "added" ? <><Sparkles className="w-3 h-3 text-[#5B3FD0]" />Just added</> : <><Sparkles className="w-3 h-3 text-[#5B3FD0]" />{o.year}</>}
                            </span>
                          )}
                          {/* Music without singing: said on the picture, so it shows on small cards too */}
                          {s.language === "instrumental" && <span className="absolute left-2 top-2 h-6 px-2 rounded-full bg-[#DDF3EE] text-[#0F5A4C] text-[11.5px] font-bold inline-flex items-center gap-1 shadow-sm"><Piano className="w-3 h-3" aria-hidden />Instrumental</span>}
                          {lib && !lib.shared && <span className="absolute right-2 top-2 h-6 px-2 rounded-full bg-black/60 text-white text-[11px] font-semibold inline-flex items-center gap-1" title="Not shared with other studios"><EyeOff className="w-3 h-3" />Private</span>}
                        </button>
                      )}
                    </div>
                    <div className="px-1.5 pt-2.5 flex-1 min-w-0">
                      <p title={s.title} className={cn("text-[14.5px] font-bold text-[#17151F] truncate leading-snug", m2 && "max-sm:text-[13px]")}>
                        {markMatch(s.title, q).map((m, k) => (m.hit ? <mark key={k} className="bg-[#EEE8FD] text-[#5B3FD0] rounded-[4px] px-0.5">{m.text}</mark> : <span key={k}>{m.text}</span>))}
                      </p>
                      {folder && <p className="text-[12.5px] font-semibold text-[#5B3FD0] truncate mt-0.5" title={folder}>{folder}</p>}
                      <div className={cn("flex flex-wrap gap-1 mt-2.5", small && (cols ? "lg:hidden" : "xl:hidden"), m2 && "max-sm:hidden")}>
                        {s.events.map(id => <span key={id} className="h-6 px-2 rounded-full bg-[#EEE8FD] text-[#5B3FD0] text-[11.5px] font-semibold inline-flex items-center">{tagName(cat.events, id)}</span>)}
                        {s.videos.map(id => <span key={id} className="h-6 px-2 rounded-full bg-[#E6EEF8] text-[#1F5C99] text-[11.5px] font-semibold inline-flex items-center">{tagName(cat.videos, id)}</span>)}
                        {ownTags.map(t => <span key={t} className="h-6 px-2 rounded-full bg-[#F5F3FA] text-[#4A4658] text-[11.5px] font-semibold inline-flex items-center">{t}</span>)}
                        {s.language && s.language !== "instrumental" && <span className="h-6 px-2 rounded-full border border-[#E3DFEC] text-[#6B6680] text-[11.5px] font-semibold inline-flex items-center">{tagName(cat.languages, s.language)}</span>}
                        {s.moods.map(id => <span key={id} className="h-6 px-2 rounded-full border border-[#E3DFEC] text-[#6B6680] text-[11.5px] font-semibold inline-flex items-center">{tagName(cat.moods, id)}</span>)}
                        {untagged && <span className="h-6 px-2 rounded-full bg-[#F5F3FA] text-[#6B6680] text-[11.5px] font-semibold inline-flex items-center" title="This song is in no song folder yet, so no video shows it by itself">No folder yet</span>}
                      </div>
                    </div>
                    <div className={cn("relative flex items-center gap-0 @[190px]:gap-0.5 pt-2 mt-2 border-t border-[#F1EFF6]", m2 && "max-sm:pt-2 max-sm:mt-2")}>
                      {tab === "hidden" && o ? <button type="button" onClick={() => void unhide([o])} className="sp-press h-8 @[236px]:h-9 w-8 @[200px]:w-auto @[200px]:px-3 rounded-full flex-shrink-0 text-[13px] font-semibold text-white bg-[#7D5CEF] hover:bg-[#6143CF] inline-flex items-center justify-center gap-1"><Undo2 className="w-3.5 h-3.5 flex-shrink-0" /><span className="hidden @[200px]:inline">Show again</span></button>
                        : lib ? <button type="button" onClick={() => setForm({ song: lib })} aria-label={`Edit the tags of ${s.title}`} className="sp-press h-8 @[236px]:h-9 w-8 @[200px]:w-auto @[200px]:px-3 rounded-full flex-shrink-0 text-[13px] font-semibold text-[#5B3FD0] bg-[#F3EFFE] hover:bg-[#EEE8FD] inline-flex items-center justify-center gap-1"><Pencil className="w-3.5 h-3.5 flex-shrink-0" /><span className="hidden @[200px]:inline">Edit tags</span></button>
                        : o!.mine ? <span className="h-8 @[236px]:h-9 w-8 @[200px]:w-auto @[200px]:px-3 rounded-full flex-shrink-0 text-[13px] font-semibold text-[#1F8A5B] bg-[#E2F4EA] inline-flex items-center justify-center gap-1" title="In my songs"><Check className="w-3.5 h-3.5 flex-shrink-0" strokeWidth={3} /><span className="hidden @[200px]:inline">Added</span></span>
                        : (
                          <span className="sp-tip-host flex-shrink-0">
                            <button type="button" onClick={() => setForm({ url: s.url, from: o! })} aria-label={`Add ${s.title} to my songs`} aria-describedby={`add-tip-${key}`} className="sp-press h-8 w-8 @[236px]:w-auto @[236px]:px-2.5 rounded-full text-[12px] font-bold text-white bg-[#7D5CEF] hover:bg-[#6143CF] inline-flex items-center justify-center gap-1 whitespace-nowrap"><Plus className="w-3.5 h-3.5 flex-shrink-0" /><span className="hidden @[236px]:inline">My songs</span></button>
                            <span id={`add-tip-${key}`} role="tooltip" className="sp-tip pointer-events-none absolute z-30 left-0 right-0 bottom-full mb-2 rounded-[12px] bg-[#17151F] text-white text-[12.5px] leading-snug font-medium px-3 py-2 shadow-[0_14px_30px_-14px_rgba(22,18,40,.6)]">Adds this song to My songs. Clients then see it as your suggestion.</span>
                          </span>
                        )}
                      <span className="flex-1" />
                      <button type="button" onClick={() => copyLink(s)} aria-label={`Copy the link of ${s.title}`} title="Copy link" className="sp-press w-[26px] @[190px]:w-8 @[236px]:w-9 h-8 @[236px]:h-9 rounded-full flex items-center justify-center flex-shrink-0 text-[#6B6680] hover:bg-[#F5F3FA]"><Copy className="w-[15px] h-[15px]" /></button>
                      <a href={s.url} target="_blank" rel="noreferrer" aria-label={`Open ${s.title} on YouTube`} title="Open on YouTube" className={cn("sp-press w-[26px] @[190px]:w-8 @[236px]:w-9 h-8 @[236px]:h-9 rounded-full flex items-center justify-center flex-shrink-0 text-[#6B6680] hover:bg-[#F5F3FA]")}><ExternalLink className="w-[15px] h-[15px]" /></a>
                      {lib ? <button type="button" onClick={() => remove(lib)} aria-label={`Remove ${s.title}`} title="Remove" className={cn("sp-press w-[26px] @[190px]:w-8 @[236px]:w-9 h-8 @[236px]:h-9 rounded-full flex items-center justify-center flex-shrink-0 text-[#C2304F] hover:bg-[#FDECEF]")}><Trash2 className="w-[15px] h-[15px]" /></button>
                        : tab === "hidden" ? null : <button type="button" onClick={() => hide(o!)} aria-label={`Hide ${s.title}`} title="Don't show me this song" className={cn("sp-press w-[26px] @[190px]:w-8 @[236px]:w-9 h-8 @[236px]:h-9 rounded-full flex items-center justify-center flex-shrink-0 text-[#6B6680] hover:bg-[#F5F3FA]")}><EyeOff className="w-[15px] h-[15px]" /></button>}
                      <button type="button" onClick={() => toggleFav(s)} aria-pressed={fav} aria-label={fav ? `Take ${s.title} out of Favourites` : `Add ${s.title} to Favourites`} title={fav ? "In Favourites" : "Add to Favourites"}
                        className={cn("sp-press w-[26px] @[190px]:w-8 @[236px]:w-9 h-8 @[236px]:h-9 rounded-full flex items-center justify-center flex-shrink-0 transition-colors", fav ? "text-[#C2304F] bg-[#FDECEF]" : "text-[#6B6680] hover:bg-[#F5F3FA]")}><Heart key={String(fav)} className={cn("w-[15px] h-[15px]", fav && "sp-heart")} fill={fav ? "currentColor" : "none"} /></button>
                    </div>
                  </div>
                  </li>
                );
              })}
            </ul>
            {/* More songs come by themselves as the list is scrolled. */}
            {shown.length > pages * PAGE && <LoadMore key={`${pageKey}-${pages}`} onMore={() => setPg({ k: pageKey, n: pages + 1 })} />}
            {/* Room under the last row, so the player bar never covers it. */}
            {player.song && <div className="h-24" aria-hidden />}
          </>
          )}

        </div>
      </div>

      {/* Phones and small laptops: the folders as a sheet from the bottom */}
      {sheet && (
        <div className={cn("fixed inset-0 z-[1000]", sheet === "folders" && "xl:hidden")} role="dialog" aria-modal="true" aria-label={sheet === "folders" ? "Song folders" : "Filters"}>
          <button type="button" aria-label="Close" onClick={() => setSheet(false)} className="absolute inset-0 bg-[#17151F]/45 sp-fade-in" />
          <div className={cn("absolute inset-x-0 bottom-0 max-h-[86dvh] flex flex-col bg-white rounded-t-[26px] shadow-[0_-18px_50px_-20px_rgba(23,21,31,.55)] sp-sheet-in",
            sheet === "filters" ? "sm:inset-y-3 sm:right-3 sm:left-auto sm:w-[440px] sm:max-h-none sm:rounded-[26px]" : "sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-[440px]")}>
            <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-[#F1EFF6]">
              <div>
                <p className="text-[17px] font-bold text-[#17151F]">{sheet === "folders" ? "Song folders" : "Filters"}</p>
                <p className="text-[13px] text-[#6B6680]">{sheet === "folders" ? "Choose an event type, then tick its shots" : "Choose as many as you like · songs that fit every part show"}</p>
              </div>
              <button type="button" onClick={() => setSheet(false)} aria-label="Close" className="w-11 h-11 rounded-full bg-[#F5F3FA] text-[#17151F] flex items-center justify-center"><X className="w-4 h-4" /></button>
            </div>
            {sheet === "folders" ? <div className="flex-1 overflow-y-auto px-3 py-3">{folders}</div> : (
              <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-5">
                <button type="button" onClick={() => setSheet("folders")} className={cn("sp-press xl:hidden h-12 flex-none pl-4 pr-3 rounded-full border text-left inline-flex items-center gap-2.5", event ? "bg-[#F3EEFF] border-[#B9ADEB] text-[#4B32B8]" : "bg-white border-[#DDD8E8] text-[#17151F]")}>
                  <FolderOpen className="w-4 h-4 flex-shrink-0" aria-hidden />
                  <span className="flex-1 min-w-0 truncate text-[15px] font-semibold">Event type: {event ? eventName : "All songs"}</span>
                  <span className="text-[13px] font-semibold flex-shrink-0">Change</span>
                </button>
                {fxPanel}
                <div className="sm:hidden flex items-center justify-between gap-3 pt-1">
                  <span className="text-[14px] font-semibold text-[#17151F]">Songs in a row</span>
                  <div role="group" aria-label="Songs in a row" className="flex items-center gap-0.5 h-12 px-1 rounded-full bg-white border border-[#DDD8E8]">
                    <button type="button" aria-pressed={!m2} aria-label="One song in a row" onClick={() => pickMcols(1)} className={cn("w-10 h-10 rounded-full flex items-center justify-center", !m2 ? "bg-[#7D5CEF] text-white" : "text-[#4A4658]")}><Square className="w-4 h-4" /></button>
                    <button type="button" aria-pressed={m2} aria-label="Two songs in a row" onClick={() => pickMcols(2)} className={cn("w-10 h-10 rounded-full flex items-center justify-center", m2 ? "bg-[#7D5CEF] text-white" : "text-[#4A4658]")}><Grid2x2 className="w-4 h-4" /></button>
                  </div>
                </div>
              </div>
            )}
            <div className="flex items-center gap-2 px-5 pt-3 pb-[max(14px,env(safe-area-inset-bottom))] border-t border-[#F1EFF6]">
              {(sheet === "folders" ? !!event || shots.length > 0 : fxOn > 0) && <button type="button" onClick={() => { if (sheet === "folders") { setEvent(""); setShots([]); } else setFx(NO_FX); }} className="h-12 px-4 rounded-full bg-[#F5F3FA] text-[#17151F] text-[14px] font-semibold">Clear</button>}
              <button type="button" onClick={() => setSheet(false)} className="sp-press flex-1 h-12 rounded-full bg-[#7D5CEF] text-white text-[15px] font-semibold">Show {shown.length} song{shown.length === 1 ? "" : "s"}</button>
            </div>
          </div>
        </div>
      )}

      {/* The one video of the page: over the playing song's picture, or big over the page */}
      <div ref={layer} inert={!player.song} className={cn(big && player.song ? "fixed inset-0 z-[54] flex items-center justify-center bg-[#0B1F1B]/85 sp-fade-in p-4 pb-32 lg:pb-28" : "absolute z-10 rounded-[16px] overflow-hidden bg-black")}>
        {big && player.song && <button type="button" aria-label="Close the big view" onClick={() => setBig(false)} className="absolute inset-0 cursor-default" />}
        <div className={cn("sp-vid relative overflow-hidden bg-black", big && player.song ? "w-[min(100%,1100px,calc((100dvh-240px)*16/9))] aspect-video rounded-[18px] shadow-[0_30px_80px_-20px_rgba(0,0,0,.8)]" : "w-full h-full")}>
          <div ref={playerHost} className="absolute inset-0 [&>iframe]:absolute [&>iframe]:left-0 [&>iframe]:top-[-100%] [&>iframe]:w-full [&>iframe]:h-[300%]" />
          {/* A tap on the video pauses or goes on (the buttons and the bar are in the player bar below) */}
          <button type="button" onClick={player.toggle} aria-label={player.state === "playing" ? "Pause" : "Play"} className="absolute inset-0" />
          {player.state === "loading" && <span className="absolute inset-0 flex items-center justify-center bg-black/30 pointer-events-none"><Loader2 className="w-5 h-5 text-white animate-spin" /></span>}
          <button type="button" onClick={() => setBig(v => !v)} aria-label={big ? "Make the video small again" : "Show the video big"} title={big ? "Small again" : "Show big"}
            className={cn("absolute top-2 left-2 rounded-full bg-black/65 text-white flex items-center justify-center sp-vid-btn transition-opacity", big ? "w-10 h-10" : "w-8 h-8")}>{big ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}</button>
          <button type="button" onClick={() => { setBig(false); player.stop(); }} aria-label="Close player" className={cn("absolute top-2 right-2 rounded-full bg-black/65 text-white flex items-center justify-center", big ? "w-10 h-10" : "w-8 h-8")}><X className="w-4 h-4" /></button>
        </div>
      </div>

      <PlayerBar p={player} onFind={findSong} />

      {form && <SongDrawer cat={cat} songs={songs} song={form.song} url={form.url} from={form.from} onClose={() => setForm(null)}
        onSaved={(s, text) => { setSongs(p => (p.some(x => x.id === s.id) ? p.map(x => (x.id === s.id ? s : x)) : [s, ...p])); setCat(c => ({ ...c, own: [...new Set([...c.own, ...s.tags])].sort((a, b) => a.localeCompare(b)) })); notify(text); setForm(null); }} />}
    </div>
  );
}

/** Chips to pick tags from one list; tags that are not usual in the studio's country sit behind "More". */
function TagPicker({ list, value, onChange, single, label, blocks }: { list: MusicTag[]; value: string[]; onChange: (v: string[]) => void; single?: boolean; label: string; /** The blocks an event type's shots are listed in (Whole video, Portraits…) */ blocks?: [string, string][] }) {
  const [more, setMore] = useState(false);
  // Tags that sit under another one (the rituals of a Sanatani wedding) are shown under it, once it is chosen.
  const top = list.filter(t => !t.parent);
  const shown = top.filter(t => more || !t.more || value.includes(t.id));
  const hidden = top.length - shown.length;
  const kidsOf = (id: string) => list.filter(t => t.parent === id);
  const toggle = (id: string) => {
    if (!value.includes(id)) return onChange(single ? [id] : [...value, id]);
    // Taking an event off also takes its rituals off.
    const kids = new Set(kidsOf(id).map(t => t.id));
    onChange(value.filter(x => x !== id && !kids.has(x)));
  };
  const pill = (t: MusicTag, on: boolean, small?: boolean) => (
    <button key={t.id} type="button" aria-pressed={on} onClick={() => toggle(t.id)}
      className={cn("rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5 transition-all active:scale-95", small ? "h-8 px-3" : "h-9 px-3.5",
        on ? "bg-[#7D5CEF] text-white shadow-[0_6px_14px_-8px_rgba(125,92,239,.9)]" : small ? "bg-white text-[#4A4658] hover:text-[#17151F]" : "bg-[#F5F3FA] text-[#4A4658] hover:bg-[#EEEBF4]")}>
      {on && <Check className="w-3.5 h-3.5" strokeWidth={3} />}{t.name}
    </button>
  );
  const open = top.filter(t => value.includes(t.id) && kidsOf(t.id).length > 0);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
        {shown.map(t => pill(t, value.includes(t.id)))}
        {hidden > 0 && <button type="button" onClick={() => setMore(true)} className="h-9 px-3.5 rounded-full text-[13px] font-semibold text-[#5B3FD0] border border-dashed border-[#CFC8DD] hover:bg-[#F3EFFE]">More ({hidden})</button>}
      </div>
      {open.map(p => (
        <div key={p.id} className="rounded-[14px] bg-[#F6F2FF] p-2.5" role="group" aria-label={`Parts of ${p.name}`}>
          <p className="text-xs font-bold text-[#4B32B8] px-1 mb-1.5">{p.name}: which parts? (none = the whole wedding)</p>
          {blocks?.length ? blocks.map(([g, name]) => {
            const inBlock = kidsOf(p.id).filter(t => blockOf(blocks, t) === g);
            return inBlock.length ? (
              <div key={g} className="mb-2 last:mb-0">
                <p className="text-[11.5px] font-semibold text-[#6B6680] px-1 mb-1">{name}</p>
                <div className="flex flex-wrap gap-1.5">{inBlock.map(t => pill(t, value.includes(t.id), true))}</div>
              </div>
            ) : null;
          }) : <div className="flex flex-wrap gap-1.5">{kidsOf(p.id).map(t => pill(t, value.includes(t.id), true))}</div>}
        </div>
      ))}
    </div>
  );
}

/** Ask StuPanel to add a tag for every studio. Until it is added the studio keeps it as its own tag. */
function SuggestTag({ onOwn }: { onOwn: (name: string) => void }) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<"event" | "video">("event");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  async function send() {
    const n = name.trim().replace(/\s+/g, " ");
    if (n.length < 2 || busy) return;
    setBusy(true);
    try {
      const r = await apiFetch(`${API}/music/tags/suggest`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, name: n }) });
      if (!r.ok) { notify(await err(r), { error: true }); return; }
      const d = await r.json();
      if (d.exists && !d.tag.hidden) notify(`That is already in the list as “${d.tag.name}” — tick it above (it may be under More).`);
      else { onOwn(n); notify(d.exists ? "StuPanel is not offering that tag right now. It is saved as your own tag." : "Sent to StuPanel. Until it is added for everyone, it is saved as your own tag."); }
      setName(""); setOpen(false);
    } finally { setBusy(false); }
  }
  if (!open) return (
    <button type="button" onClick={() => setOpen(true)} className="self-start text-[13px] font-semibold text-[#5B3FD0] hover:underline">Missing an event or a kind of video? Suggest a tag for every studio</button>
  );
  return (
    <div className="rounded-2xl bg-[#F8F6FC] p-3 space-y-2.5">
      <p className="text-[13px] font-semibold text-[#17151F]">Suggest a tag for every studio</p>
      <div className="inline-flex p-1 rounded-full bg-white" role="group" aria-label="Kind of tag">
        {([["event", "Event"]] as const).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={kind === id} onClick={() => setKind(id)} className={cn("h-8 px-3.5 rounded-full text-[13px] font-semibold", kind === id ? "bg-[#17151F] text-white" : "text-[#4A4658]")}>{label}</button>
        ))}
      </div>
      <div className="flex gap-2">
        <input value={name} onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); void send(); } }} maxLength={40} autoFocus
          placeholder={kind === "event" ? "e.g. Cake cutting" : "e.g. Drone film"} aria-label="Name of the tag" className={inputCls} />
        <button type="button" onClick={() => void send()} disabled={busy || name.trim().length < 2} className="h-11 px-4 rounded-full bg-[#7D5CEF] text-white text-[13px] font-semibold disabled:opacity-50 inline-flex items-center gap-1.5 flex-shrink-0">{busy && <Loader2 className="w-4 h-4 animate-spin" />}Send</button>
      </div>
      <p className="text-[12px] text-[#6B6780]">StuPanel looks at it and adds it for all studios if it fits. Your studio&apos;s name is not shown to anyone.</p>
      <button type="button" onClick={() => setOpen(false)} className="text-[13px] font-semibold text-[#6B6780] hover:underline">Cancel</button>
    </div>
  );
}

function SongDrawer({ cat, songs, song, url: startUrl, from, onClose, onSaved }: {
  cat: TagCatalog; songs: LibrarySong[]; song?: LibrarySong; url?: string;
  /** A song from outside the library: its tags are ticked to start with. */
  from?: OutsideSong;
  onClose: () => void; onSaved: (s: LibrarySong, text: string) => void;
}) {
  const [url, setUrl] = useState(startUrl ?? "");
  const [info, setInfo] = useState<{ youtubeId: string; title: string; channel?: string } | null>(song ? { youtubeId: song.youtubeId, title: song.title, channel: song.channel } : null);
  /** What was ticked by itself after the link was pasted (so the person knows to check it). */
  const [filled, setFilled] = useState<{ from: "stupanel" | "studios" | "name"; what: string[] } | null>(null);
  /** Mood, language and own tags are folded away until asked for: fewer choices on the first look. */
  const [moreOpen, setMoreOpen] = useState(!!song);
  const [checking, setChecking] = useState(false);
  const [problem, setProblem] = useState("");
  const [events, setEvents] = useState<string[]>(song?.events ?? from?.events ?? []);
  const [videos, setVideos] = useState<string[]>(song?.videos ?? from?.videos ?? []);
  const [moods, setMoods] = useState<string[]>(song?.moods ?? from?.moods ?? []);
  const [language, setLanguage] = useState<string[]>(song?.language ? [song.language] : from?.language ? [from.language] : []);
  const [own, setOwn] = useState<string[]>(song?.tags ?? []);
  const [newOwn, setNewOwn] = useState("");
  const [altNames, setAltNames] = useState(song?.altNames ?? from?.altNames ?? "");
  const [shared, setShared] = useState(song?.shared ?? true);
  const [saving, setSaving] = useState(false);

  /** Music only, no singing. */
  const inst = language[0] === "instrumental";
  const hasInst = cat.languages.some(l => l.id === "instrumental");
  // What is ticked right now, for the link check below (it must not undo the person's own ticks).
  const cur = useRef({ events, videos, moods, language, own });
  useEffect(() => { cur.current = { events, videos, moods, language, own }; });

  // A pasted link is checked with YouTube a moment after typing stops.
  const id = song ? song.youtubeId : youtubeIdOf(url);
  useEffect(() => {
    if (song) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setProblem("");
    if (!url.trim()) { setInfo(null); return; }
    if (!id) { setInfo(null); setProblem("That is not a YouTube link. Open the song on YouTube, tap Share, and paste the link here."); return; }
    let off = false;
    setChecking(true);
    const t = setTimeout(async () => {
      const r = await apiFetch(`${API}/music/lookup?url=${encodeURIComponent(url.trim())}`).catch(() => null);
      if (off) return;
      if (r?.ok) {
        const d = await r.json();
        setInfo(d);
        // Tick what we can work out, but never over something the person (or the list it came from) already ticked.
        const gs = d.guess as { from: "stupanel" | "studios" | "name"; events: string[]; videos: string[]; moods: string[]; language: string | null; tags: string[] } | null;
        if (gs && !from) {
          const now = cur.current, what: string[] = [];
          if (!now.events.length && gs.events.length) { setEvents(gs.events); what.push("event"); }
          if (!now.videos.length && gs.videos.length) { setVideos(gs.videos); what.push("kind of video"); }
          if (!now.moods.length && gs.moods.length) { setMoods(gs.moods); what.push("mood"); }
          if (!now.language.length && gs.language) { setLanguage([gs.language]); what.push(gs.language === "instrumental" ? "Instrumental (no singing)" : "language"); }
          if (!now.own.length && gs.tags.length) { setOwn(gs.tags); what.push("your own tags"); }
          setFilled(what.length ? { from: gs.from, what } : null);
        }
      } else { setInfo(null); setProblem(r ? await err(r) : "Could not check the link — is the internet on?"); }
      setChecking(false);
    }, 450);
    return () => { off = true; clearTimeout(t); setChecking(false); };
  }, [url, id, song]);

  /** The same video already in the library (when adding). */
  const have = !song && id ? songs.find(s => s.youtubeId === id) : undefined;
  const allOwn = [...new Set([...cat.own, ...own])];
  function addOwn() {
    const t = newOwn.trim().replace(/\s+/g, " ").slice(0, 60);
    if (!t) return;
    if (!own.some(x => x.toLowerCase() === t.toLowerCase())) setOwn(o => [...o, t]);
    setNewOwn("");
  }

  async function save() {
    if (!info) return;
    setSaving(true);
    try {
      const typed = newOwn.trim().replace(/\s+/g, " ").slice(0, 60);
      const tags = typed && !own.some(x => x.toLowerCase() === typed.toLowerCase()) ? [...own, typed] : own;
      const body = { events, videos, moods, language: language[0] ?? null, tags, altNames: altNames.trim() || null, shared };
      const r = song
        ? await apiFetch(`${API}/music/songs/${song.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
        : await apiFetch(`${API}/music/songs`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: url.trim(), ...body }) });
      if (!r.ok) { notify(await err(r), { error: true }); return; }
      const d = await r.json();
      onSaved(d, song ? "Saved" : d.already ? (d.tagsAdded ? "Already in your library — the new tags were added to it" : "This song is already in your library") : "Song added");
    } finally { setSaving(false); }
  }

  return (
    <FormDrawer open onClose={onClose} icon={Music2} color="orchid" title={song ? "Edit song" : "Add a song"} sub={song ? "What does this song fit?" : "Paste a YouTube link, then tick what it fits"}
      footer={
        <>
          <button type="button" onClick={onClose} className="h-11 px-5 rounded-full bg-[#F5F3FA] text-[#17151F] text-sm font-semibold">Cancel</button>
          <button type="button" onClick={save} disabled={!info || saving || checking}
            className="flex-1 h-11 px-5 rounded-full bg-[#7D5CEF] text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-45">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}{song ? "Save" : have ? "Add these tags to it" : "Add to my library"}
          </button>
        </>
      }>
      {!song && (
        <FormGroup title="The song">
          <Field label="YouTube link" required>
            {fid => <input id={fid} value={url} onChange={e => setUrl(e.target.value)} inputMode="url" autoFocus placeholder="https://youtube.com/watch?v=…" className={inputCls} />}
          </Field>
          {problem && <p className="text-[13px] text-[#C2304F]">{problem}</p>}
          {checking && !info && <p className="text-[13px] text-[#6B6680] inline-flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" />Checking with YouTube…</p>}
        </FormGroup>
      )}

      {info && (
        <div className={cn("bg-white rounded-[20px] p-3 mb-4 flex items-center gap-3 sp-fade-in", CARD_SHADOW)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={thumbOf(info.youtubeId)} alt="" className="w-[104px] h-[60px] rounded-[12px] object-cover flex-shrink-0 bg-[#EEEBF4]" />
          <div className="min-w-0">
            <p className="text-[14px] font-bold text-[#17151F] line-clamp-2 leading-snug">{info.title}</p>
            {info.channel && <p className="text-[12.5px] text-[#6B6680] truncate">{info.channel}</p>}
          </div>
        </div>
      )}
      {have && (
        <div className="mb-4 rounded-[16px] bg-[#EEE8FD] px-4 py-3 text-[13.5px] text-[#3B2A8C] sp-fade-in">
          <b>This song is already in your library.</b> It will not be added twice — the tags you tick here are added to it.
          {(have.events.length > 0 || have.videos.length > 0) && <span className="block mt-1 text-[12.5px] text-[#5B3FD0]">Now: {[...have.events.map(e => tagName(cat.events, e)), ...have.videos.map(v => tagName(cat.videos, v))].join(", ")}</span>}
        </div>
      )}

      {filled && (
        <div role="status" className="mb-4 rounded-[16px] bg-[#E2F4EA] px-4 py-3 text-[13.5px] text-[#14532F] sp-fade-in">
          <b>We ticked the {filled.what.join(", ").replace(/, ([^,]*)$/, " and $1")} for you</b>
          {filled.from === "stupanel" ? " (StuPanel's tags for this song)." : filled.from === "studios" ? " (what most studios chose for this song)." : " (read from the song's name)."} Please check, and change anything that is wrong.
        </div>
      )}

      {(hasInst || inst) && <FormGroup title="Is there singing in it?" note="Instrumental is music only — good behind decoration shots, rituals and entries">
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="With singing or music only">
          {([["song", "With singing", Mic2], ["instrumental", "Instrumental", Piano]] as const).map(([id, label, Icon]) => { const on = (id === "instrumental") === inst; return (
            <button key={id} type="button" aria-pressed={on} onClick={() => setLanguage(id === "instrumental" ? ["instrumental"] : inst ? [] : language)}
              className={cn("h-12 rounded-[14px] border text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-[#7D5CEF]/40",
                on ? "bg-[#7D5CEF] border-[#7D5CEF] text-white" : "bg-white border-[#DDD8E8] text-[#17151F] hover:border-[#7D5CEF]")}>
              <Icon className="w-4 h-4" aria-hidden />{label}
            </button>
          ); })}
        </div>
      </FormGroup>}
      {/* The kind of video is chosen inside the event type now ("Whole video": Trailer, Teaser…), not in a list of its own (8-DEC-2026) */}
      <FormGroup title="Which event?" note="Leave empty if it fits any event. Open an event type to say which shot or which video (Trailer, Reel…) it is for.">
        <TagPicker list={cat.events} value={events} onChange={setEvents} label="Event" blocks={shotBlocks(cat)} />
      </FormGroup>
      {/* Mood, language and own tags: filled in by themselves where possible, and folded away so the form is short */}
      {!moreOpen && (
        <button type="button" onClick={() => setMoreOpen(true)} aria-expanded={false} className={cn("w-full text-left bg-white rounded-[20px] px-4 py-3.5 mb-4 flex items-center gap-3", CARD_SHADOW)}>
          <span className="flex-1 min-w-0">
            <span className="block text-[14px] font-bold text-[#17151F]">{inst ? "Mood and your own tags" : "Mood, language and your own tags"}</span>
            <span className="block text-[12.5px] text-[#6B6680] truncate">{[...language.filter(l => l !== "instrumental").map(l => tagName(cat.languages, l)), ...moods.map(m => tagName(cat.moods, m)), ...own].join(" · ") || "Optional. They help when searching."}</span>
          </span>
          <span className="h-9 px-3.5 rounded-full bg-[#EEE8FD] text-[#4B32B8] text-[13px] font-semibold inline-flex items-center flex-shrink-0">{(language.length && !inst) || moods.length || own.length ? "Change" : "Add"}</span>
        </button>
      )}
      {moreOpen && <>
      <FormGroup title={inst ? "Mood" : "Mood and language"} note="Optional — they help when searching">
        <TagPicker list={cat.moods} value={moods} onChange={setMoods} label="Mood" />
        {!inst && <>
          <div className="h-px bg-[#F1EFF6] my-1" />
          <TagPicker list={cat.languages.filter(l => l.id !== "instrumental")} value={language} onChange={setLanguage} single label="Language" />
        </>}
      </FormGroup>
      <FormGroup title="Your own tags" note="Only for your studio — e.g. Bride entry, Cake cutting">
        {allOwn.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {allOwn.map(t => { const on = own.includes(t); return (
              <button key={t} type="button" aria-pressed={on} onClick={() => setOwn(o => (on ? o.filter(x => x !== t) : [...o, t]))}
                className={cn("h-9 px-3.5 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5", on ? "bg-[#17151F] text-white" : "bg-[#F5F3FA] text-[#4A4658] hover:bg-[#EEEBF4]")}>{on && <Check className="w-3.5 h-3.5" strokeWidth={3} />}{t}</button>
            ); })}
          </div>
        )}
        <div className="flex gap-2">
          <input value={newOwn} onChange={e => setNewOwn(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addOwn(); } }} maxLength={60} placeholder="New tag of your own" aria-label="New tag of your own" className={inputCls} />
          <button type="button" onClick={addOwn} disabled={!newOwn.trim()} className="h-11 px-4 rounded-full bg-[#EEE8FD] text-[#5B3FD0] text-[13px] font-semibold disabled:opacity-50 inline-flex items-center gap-1 flex-shrink-0"><Plus className="w-4 h-4" />Add</button>
        </div>
        <SuggestTag onOwn={t => setOwn(o => (o.some(x => x.toLowerCase() === t.toLowerCase()) ? o : [...o, t]))} />
      </FormGroup>
      </>}
      <FormGroup title="More">
        <Field label="Other names (optional)" hint="Words people may search this song by — another spelling, the name in your language">
          {fid => <input id={fid} value={altNames} onChange={e => setAltNames(e.target.value)} maxLength={255} placeholder="e.g. কেশরিয়া, kesaria" className={inputCls} />}
        </Field>
        <SwitchRow label="Share with other studios" hint="Only the song and its tags are shared — never your studio's name or anything about your clients" on={shared} onChange={setShared} />
      </FormGroup>
    </FormDrawer>
  );
}
