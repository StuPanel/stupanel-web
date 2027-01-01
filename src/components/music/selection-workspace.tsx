"use client";

/**
 * Music Selection — one program's (or one client's) music, video by video (Faisal 7-DEC-2026).
 * Left: the videos. Middle: for the open video, how many songs the client picks, the lists its songs come from,
 * the song folders (event type → shots; several event types allowed) and the songs the client will see.
 * Right: a summary, sharing and what the client chose. Changes are saved as you go.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft, Check, ChevronLeft, ChevronRight, ClipboardCopy, Copy, ExternalLink, Eye, EyeOff, ListMusic, Loader2, Music2, Lock, LockOpen, Minus, Play, Plus, Send, Trash2, TriangleAlert, X,
} from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useStickyFit } from "@/lib/sticky-fit";
import { askConfirm, notify } from "@/components/feedback";
import { CARD_SHADOW } from "@/components/ui/apple";
import { FormDrawer, inputCls } from "@/components/ui/form-kit";
import { SelectLinkModal } from "@/components/select-link-modal";
import { NotLoaded } from "@/components/ui/section-state";
import { askFor, isRec, useSection, type Read } from "@/lib/use-section";
import { dropMusic, editMusic, flushMusic, musicSaves, nameMusic, openMusic, setMusicView, useMusicDraft } from "@/lib/music-saver";
import { LoadMore } from "./load-more";
import { PortalAccessModal } from "@/components/portal-access-modal";
import { PlayerBar, copySongLink, usePlayer, type PlayerApi } from "@/components/music/song-player";
import { limitOf, musicAsText, searchSongs, youtubeIdOf, EMPTY_CATALOG, blockOf, eventHead, shotBlocks, type LibrarySong, type MusicPart, type MusicSelection, type MusicTag, type PartTag, type TagCatalog } from "@/lib/music";

type Source = "mine" | "picks" | "community" | "clients";
const SOURCE_NAME: Record<Source, string> = { mine: "My songs", picks: "StuPanel picks", community: "Popular in studios", clients: "From my clients" };
const SOURCE_ORDER: Source[] = ["picks", "mine", "community", "clients"];
type PreviewSong = { youtubeId: string; title: string; channel?: string; thumb: string; url: string; src: Source; left?: boolean };
type Preview = {
  folders: { id: string; name: string; event: string | null; video: string | null; songs: PreviewSong[] }[];
  counts: Record<string, number>;
  sources: { allowed: Source[]; usual: Source[]; on: Source[]; counts: Partial<Record<Source, number>> };
  total: number;
};
type Client = { id: string; firstName: string; lastName?: string | null; phone?: string | null; email?: string | null };
type Part = MusicPart & { src?: Source[] };
/** The ready video names Faisal chose (7-DEC-2026). None is ticked by itself. */
const QUICK = ["Holud Trailer", "Holud Full film", "Wedding Trailer", "Wedding Full film", "Reception Trailer", "Reception Full film", "Engagement Full film", "Pre-wedding", "Post-wedding"];
type Opened = { link: { url: string } | null; firstSrc?: Source[]; clientOnly: { title: string | null; clientId: string | null } | null; selection: MusicSelection | null; defaultParts: Part[] };
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const readOpened: Read<Opened> = v => (isRec(v) && "selection" in v && (v.selection === null || (isRec(v.selection) && Array.isArray(v.selection.parts) && isRec(v.selection.picks) && isRec(v.selection.counts)))
  ? { ...v, defaultParts: Array.isArray(v.defaultParts) ? v.defaultParts : [] } as unknown as Opened : null);
type ProgramName = { id: string; eventName: string | null; bookingNumber: string; client?: Client | null };
const readPrograms: Read<ProgramName[]> = v => (Array.isArray(v) ? v as ProgramName[] : null);
const readClient: Read<Client> = v => (isRec(v) && typeof v.id === "string" && typeof v.firstName === "string" ? v as unknown as Client : null);
const readTags: Read<TagCatalog> = v => (isRec(v) && Array.isArray(v.events) ? { ...EMPTY_CATALOG, ...v } as TagCatalog : null);
const json = { "Content-Type": "application/json" };
const err = async (r: Response) => { const d = await r.json().catch(() => ({})); return (Array.isArray(d.message) ? d.message[0] : d.message) || "Something went wrong — try again"; };
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const SAVE_TEXT = {
  untouched: "Saved as you go. The client's link shows your changes at once.", waiting: "Saving…", saving: "Saving…",
  failed: "Your last changes are not saved.", saved: "All changes saved. The client's link shows them now.",
};
const sameTag = (a: PartTag, b: PartTag) => (a.event ?? "") === (b.event ?? "") && (a.video ?? "") === (b.video ?? "");
/** What a preview depends on: the folders, the lists and the kind of wedding — not the songs left out. */
const previewKey = (p: Part | undefined) => (p ? JSON.stringify([p.key, p.label, p.tags ?? null, p.src ?? null, p.scope ?? null, p.event ?? null, p.video ?? null]) : "");

export function SelectionWorkspace({ id }: { id: string }) {
  const router = useRouter();
  const [state, setState] = useState<"loading" | "missing" | "error" | "off" | "ready">("loading");
  /** The videos and "use each song only once", as on the screen: saved as you go, one save at a time (lib/music-saver). */
  const draft = useMusicDraft<Part>(id);
  const [startParts, setStartParts] = useState<Part[]>([]);
  const sel = state === "ready" ? draft?.view ?? null : null;
  const parts = useMemo(() => (state === "ready" ? draft?.parts ?? [] : startParts), [state, draft?.parts, startParts]);
  const once = !!draft?.once;
  const saving = draft?.state ?? "untouched";
  /** What kind of selection it is: nothing known until it has loaded. */
  const [kind, setKind] = useState<{ clientOnly: boolean; title: string; clientId: string | null } | null>(null);
  const [link, setLink] = useState<{ url: string } | null | undefined>(undefined);
  const tagList = useSection(`${API}/music/tags`, readTags);
  const cat = tagList.data ?? EMPTY_CATALOG;
  const [cur, setCur] = useState("");
  const [phoneView, setPhoneView] = useState<"list" | "video">("list");
  // The side columns stick while the songs scroll; each is only as tall as the room under it and scrolls inside.
  const leftBox = useStickyFit<HTMLDivElement>();
  const rightBox = useStickyFit<HTMLDivElement>();
  const [preview, setPreview] = useState<{ key: string; data: Preview } | null>(null);
  /** The songs of the open video could not be loaded (for this key): every folder is shown then, so the page still works. */
  const [noSongsFor, setNoSongsFor] = useState("");
  const [songTries, setSongTries] = useState(0);
  /** The lists a new video suggests songs from: only StuPanel picks, unless the studio switched them off (the server says). */
  const [firstSrc, setFirstSrc] = useState<Source[]>(["picks"]);
  const [totals, setTotals] = useState<Record<string, number | null>>({});
  const [openEv, setOpenEv] = useState<string | null>(null);
  const [allEvents, setAllEvents] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  /** One player for the page: the video sits in the playing song's card, with a bar below to drag to any moment (8-DEC-2026). */
  const { host: playerHost, ...player } = usePlayer({ bare: true });
  const playing = player.song?.youtubeId ?? "";
  // The folder list and the song list each scroll by themselves; the page stays where it is (Faisal 8-DEC-2026).
  const foldersCol = useStickyFit<HTMLDivElement>(player.song ? 92 : 0);
  const songsCol = useStickyFit<HTMLDivElement>(player.song ? 92 : 0);
  const [byHand, setByHand] = useState(false);
  const [sharing, setSharing] = useState(false);
  /** The look at the numbers before sending */
  const [checking, setChecking] = useState(false);
  const [portal, setPortal] = useState(false);
  const [busy, setBusy] = useState("");
  const [shown, setShown] = useState(12);
  /** On a phone the long folder list stays closed until asked for. */
  const [foldersOpen, setFoldersOpen] = useState(false);

  const asking = useRef<AbortController | null>(null);
  const load = useCallback(async () => {
    asking.current?.abort();
    if (!UUID.test(id)) { setState("missing"); return; }
    const mine = new AbortController(), mark = musicSaves(id);
    asking.current = mine;
    const { data: d, status } = await askFor(`${API}/music/booking/${id}`, readOpened, mine);
    if (asking.current !== mine) return;
    asking.current = null;
    if (!d) { setState(status === 404 ? "missing" : "error"); return; }
    setLink(d.link ?? null);
    if (Array.isArray(d.firstSrc)) setFirstSrc(d.firstSrc);
    setKind({ clientOnly: !!d.clientOnly, title: d.clientOnly?.title ?? "", clientId: d.clientOnly?.clientId ?? null });
    if (!d.selection) { dropMusic(id); setStartParts(d.defaultParts); setState("off"); return; }
    openMusic(id, d.selection, d.clientOnly?.title || "this program", mark); setState("ready");
    const list = d.selection.parts as Part[];
    setCur(c => (c && list.some(p => p.key === c) ? c : list.find(p => !p.off)?.key ?? ""));
    // How many songs each video gives right now (for the ticks in the list)
    for (const p of list.filter(x => !x.off)) void countSongs(p);
    async function countSongs(p: Part) {
      const r = await apiFetch(`${API}/music/booking/${id}/part-preview`, { method: "POST", headers: json, body: JSON.stringify({ part: p }) }).catch(() => null);
      const v: Preview | null = r?.ok ? await r.json().catch(() => null) : null;
      // The open video's own count is newer than this one.
      setTotals(t => (t[p.key] === undefined || t[p.key] === null ? { ...t, [p.key]: typeof v?.total === "number" ? v.total : null } : t));
    }
  }, [id]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); return () => { asking.current?.abort(); asking.current = null; }; }, [load]);
  const again = () => { setState("loading"); void load(); };

  // The program's name and client — for the header and for sharing. A client-only selection says its own.
  const programs = useSection(kind && !kind.clientOnly ? `${API}/music/programs` : "", readPrograms);
  const program = programs.data?.find(p => p.id === id) ?? null;
  const title = kind?.title || program?.eventName || program?.bookingNumber || "";
  const clientId = kind?.clientId ?? program?.client?.id ?? null;
  // The whole client, with the email the link can go to; without access to clients, what the program says.
  const person = useSection(clientId ? `${API}/clients/${clientId}` : "", readClient);
  const client = person.data ?? (person.state === "error" ? program?.client ?? null : null);
  const clientFailed = !client && (programs.state === "error" || person.state === "error" || (programs.state === "ready" && !clientId) || (!!kind?.clientOnly && !clientId));
  const clientAgain = () => { if (programs.state !== "idle" && !clientId) programs.retry(); else person.retry(); };
  useEffect(() => { if (state === "ready") nameMusic(id, title); }, [id, title, state]);

  const perPart = sel?.perPart ?? 3;
  const live = useMemo(() => parts.filter(p => !p.off), [parts]);
  const part = live.find(p => p.key === cur) ?? live[0];
  const pKey = previewKey(part);

  /** Change the videos; the change is saved a moment later. */
  const edit = (fn: (list: Part[]) => Part[]) => editMusic(id, d => ({ parts: fn(d.parts as Part[]) }));
  const patch = (key: string, change: Partial<Part>) => edit(list => list.map(p => (p.key === key ? { ...p, ...change } : p)));

  /** Before anything reaches the client or changes the status: what is on the screen has to be saved first. */
  async function savedFirst(what: string) {
    setBusy("flush");
    const ok = await flushMusic(id);
    setBusy("");
    if (!ok) notify(`Your last changes are not saved yet, so ${what}. Try again.`, { error: true });
    return ok;
  }

  // What the open video gives the client right now
  const partRef = useRef<Part | undefined>(undefined);
  useEffect(() => { partRef.current = part; });
  useEffect(() => {
    if (!pKey || state !== "ready") return;
    let off = false;
    const t = setTimeout(async () => {
      const p = partRef.current;
      if (!p) return;
      const r = await apiFetch(`${API}/music/booking/${id}/part-preview`, { method: "POST", headers: json, body: JSON.stringify({ part: p }) }).catch(() => null);
      const v: Preview | null = r?.ok ? await r.json().catch(() => null) : null;
      if (off) return;
      if (!v || !Array.isArray(v.folders)) { setNoSongsFor(pKey); return; }
      setNoSongsFor(""); setPreview({ key: pKey, data: v });
    }, 250);
    return () => { off = true; clearTimeout(t); };
  }, [pKey, id, state, songTries]);

  const pv = preview && preview.key === pKey ? preview.data : null;
  /** The songs of this video did not come. */
  const songsFailed = !pv && !!pKey && noSongsFor === pKey;
  const songsAgain = () => { setNoSongsFor(""); setSongTries(n => n + 1); };
  /** Song counts per folder; the last ones stay while new ones load, so folders do not come and go at every tick. */
  const folderCounts = preview?.data.counts;
  const skip = useMemo(() => new Set(part?.skip ?? []), [part]);
  const hand = useMemo(() => (part?.groups ?? []).flatMap(g => g.songs), [part]);
  const folderSongs = useMemo(() => (pv ? pv.folders.flatMap(f => f.songs.map(s => ({ ...s, folder: f.name }))) : []), [pv]);
  const seenCount = hand.length + folderSongs.filter(s => !skip.has(s.youtubeId)).length;
  /** Songs a video gives now: the open one from what is on screen, the others from their last count. */
  const totalOf = (p: Part) => (pv && part && p.key === part.key ? seenCount : totals[p.key]);

  /** The songs on the screen, in order (hand-picked first): what the cards show and what plays next. */
  const cards = [...hand.map(s => ({ ...s, thumb: `https://i.ytimg.com/vi/${s.youtubeId}/mqdefault.jpg`, hand: true as const, folder: "Added by hand", src: "mine" as Source })),
    ...folderSongs.filter(s => !hand.some(h => h.youtubeId === s.youtubeId)).map(s => ({ ...s, hand: false as const }))].slice(0, shown);
  const asSong = (s: { youtubeId: string; title: string; channel?: string; thumb: string }) => ({ youtubeId: s.youtubeId, title: s.title, channel: s.channel, thumb: s.thumb, url: `https://www.youtube.com/watch?v=${s.youtubeId}` });

  // Keep the open video's count for the list: without it a video went back to its old count ("No songs yet") once another was opened.
  const openKey = part?.key;
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (pv && openKey) setTotals(t => (t[openKey] === seenCount ? t : { ...t, [openKey]: seenCount })); }, [pv, openKey, seenCount]);

  const need = part ? limitOf(part, perPart) : 0;
  const tags = useMemo(() => part?.tags ?? [], [part]);
  const sources = pv?.sources.on ?? part?.src ?? [];
  const topAll = useMemo(() => cat.events.filter(e => !e.parent), [cat.events]);
  const shotsOf = useCallback((ev: string) => cat.events.filter(e => e.parent === ev), [cat.events]);
  const isWhole = (ev: string) => tags.some(t => t.event === ev && !t.video);
  const shotsOn = (ev: string) => shotsOf(ev).filter(s => tags.some(t => t.event === s.id && !t.video));
  const used = (ev: string) => isWhole(ev) || shotsOn(ev).length > 0;
  /** A folder with no song gives the client nothing, so it is not offered (Faisal 22-DEC-2026); a ticked one always shows. */
  const hasSongs = (fid: string) => (folderCounts ? (folderCounts[fid] ?? 0) > 0 : songsFailed);
  // In the server's order (Faisal 7-DEC-2026): a wedding's events as they happen, then the other events A to Z.
  const top = topAll;
  const offered = top.filter(e => used(e.id) || hasSongs(e.id));
  const blocks = useMemo(() => shotBlocks(cat), [cat]);
  // Shown at first: a wedding's events usual in the studio's country, and whatever is in use. The rest wait behind a button.
  const shortList = new Set<string>(top.filter(e => used(e.id) || (e.section !== "other" && !e.more)).map(e => e.id));
  /** A folder shows the client 40 songs at most: 40 here means "40 or more". */
  const many = (n: number | undefined) => (n === undefined ? "" : n >= 40 ? "40+" : String(n));
  const otherTags = tags.filter(t => t.video || !t.event || !cat.events.some(e => e.id === t.event));
  const nameOf = (list: MusicTag[], tid?: string) => (tid ? list.find(x => x.id === tid)?.name ?? tid.replace(/_/g, " ") : "");
  const tagText = (t: PartTag) => [nameOf(cat.events, t.event), nameOf(cat.videos, t.video)].filter(Boolean).join(" · ");
  const folderText = (p: Part | undefined) => {
    const list = p?.tags ?? [];
    if (!p || !Array.isArray(p.tags)) return "Folders from its name";
    if (!list.length) return "No folder ticked";
    const out: string[] = [];
    for (const e of top) {
      const whole = list.some(t => t.event === e.id && !t.video);
      const sh = shotsOf(e.id).filter(s => list.some(t => t.event === s.id && !t.video));
      if (whole) out.push(`${e.name} (all)`); else if (sh.length) out.push(`${e.name} › ${sh.map(s => s.name).join(", ")}`);
    }
    for (const t of list) if (t.video || !t.event || !cat.events.some(e => e.id === t.event)) out.push(tagText(t));
    return out.join("  +  ") || "No folder ticked";
  };

  function tickEvent(ev: string) {
    if (!part) return;
    const shots = new Set(shotsOf(ev).map(s => s.id));
    if (used(ev)) patch(part.key, { tags: tags.filter(t => t.video || (t.event !== ev && !shots.has(t.event ?? ""))) });
    else { patch(part.key, { tags: [...tags, { event: ev }] }); setOpenEv(ev); }
  }
  function tickShot(ev: string, shot: string) {
    if (!part) return;
    const on = tags.some(t => t.event === shot && !t.video);
    if (on) {
      const rest = tags.filter(t => !(t.event === shot && !t.video));
      // The last shot taken off: the whole event type is used again
      const left = shotsOf(ev).some(s => rest.some(t => t.event === s.id && !t.video));
      patch(part.key, { tags: left ? rest : [...rest, { event: ev }] });
    } else patch(part.key, { tags: [...tags.filter(t => !(t.event === ev && !t.video)), { event: shot }] });
  }
  function toggleSource(s: Source) {
    if (!part || !pv) return;
    const now = new Set<Source>(sources);
    if (now.has(s)) now.delete(s); else now.add(s);
    patch(part.key, { src: SOURCE_ORDER.filter(x => now.has(x)) });
  }
  async function setNeed(n: number, p: Part | undefined = part) {
    if (!p || !sel) return;
    const have = sel.picks[p.key]?.length ?? 0;
    if (n > 0 && have > n && !(await askConfirm({ title: `Keep only ${plural(n, "song")}?`, message: `The client already chose ${have} for ${p.label}. Their last ${plural(have - n, "song")} will be taken off.`, confirmLabel: "Yes, keep fewer", danger: true }))) return;
    patch(p.key, { max: n });
  }
  function leaveOut(ytId: string) {
    if (!part) return;
    const list = part.skip ?? [];
    patch(part.key, { skip: list.includes(ytId) ? list.filter(x => x !== ytId) : [...list, ytId] });
  }
  function addVideo(label: string) {
    const l = label.trim().slice(0, 60);
    if (!l) return;
    if (parts.some(p => !p.off && p.label.toLowerCase() === l.toLowerCase())) { notify("That video is already in the list", { error: true }); return; }
    const key = `custom-${Date.now()}`;
    // A new video starts with no folder ticked: the studio chooses them (nothing is picked from its name).
    edit(list => [...list, { key, label: l, kind: "custom", tags: [], src: firstSrc }]);
    setCur(key); setNewName(""); setAdding(false); setPhoneView("video"); setShown(12);
  }
  /** Send to the client: first a look at how many songs each video asks for. Once the client has sent theirs, there is nothing left to set. */
  async function send() {
    if (sel?.status === "submitted" || !live.length) await share(); else setChecking(true);
  }
  async function share() {
    if (!(await savedFirst("nothing was sent"))) return;
    setChecking(false); setSharing(true);
  }
  async function removeVideo() {
    if (!part || !sel) return;
    const have = sel.picks[part.key]?.length ?? 0;
    if (!(await askConfirm({ title: `Take ${part.label} off?`, message: have ? `The client chose ${plural(have, "song")} for it. They will be removed.` : "The client will no longer be asked for its songs.", confirmLabel: "Take off", danger: true }))) return;
    const key = part.key;
    edit(list => (part.vkey ? list.map(p => (p.key === key ? { ...p, off: true } : p)) : list.filter(p => p.key !== key)));
    setCur(live.find(p => p.key !== key)?.key ?? ""); setPhoneView("list");
  }
  function addByHand(s: { youtubeId: string; title: string; channel?: string }) {
    if (!part) return;
    if (hand.some(x => x.youtubeId === s.youtubeId)) { notify("That song is already added", { error: true }); return; }
    const groups = part.groups ?? [];
    const g = groups.find(x => x.id === "studio");
    const song = { youtubeId: s.youtubeId, title: s.title, ...(s.channel ? { channel: s.channel } : {}) };
    patch(part.key, { groups: g ? groups.map(x => (x.id === "studio" ? { ...x, songs: [...x.songs, song] } : x)) : [{ id: "studio", name: "Studio's favourites", songs: [song] }, ...groups] });
    notify("Added — the client sees it first");
  }
  function removeHand(ytId: string) {
    if (!part) return;
    patch(part.key, { groups: (part.groups ?? []).map(g => ({ ...g, songs: g.songs.filter(s => s.youtubeId !== ytId) })).filter(g => g.songs.length) });
  }

  async function start() {
    setBusy("start");
    const r = await apiFetch(`${API}/music/booking/${id}`, { method: "PUT", headers: json, body: JSON.stringify({}) }).catch(() => null);
    setBusy("");
    if (!r || !r.ok) { notify(r ? await err(r) : "Couldn't start — try again", { error: true }); return; }
    notify("Music selection is on"); again();
  }
  async function setLinkOn(on: boolean, reset?: boolean) {
    if (!(await savedFirst("the link was not changed"))) return false;
    const r = await apiFetch(`${API}/music/booking/${id}/link`, { method: "POST", headers: json, body: JSON.stringify({ on, reset: !!reset }) }).catch(() => null);
    if (!r || !r.ok) { notify(r ? await err(r) : "Couldn't change the link", { error: true }); return false; }
    const d = await r.json(); setLink(d.link ?? null);
    return true;
  }
  async function emailLink() {
    if (!(await savedFirst("the email was not sent"))) return false;
    const r = await apiFetch(`${API}/music/booking/${id}/link/email`, { method: "POST", headers: json, body: "{}" }).catch(() => null);
    if (!r || !r.ok) { notify(r ? await err(r) : "Couldn't send the email", { error: true }); return false; }
    return true;
  }
  async function setStatus(status: "open" | "submitted" | "off") {
    if (status === "off" && !(await askConfirm({ title: "Turn music selection off?", message: "The client will no longer see it. Their songs are kept if you turn it on again.", confirmLabel: "Turn off", danger: true }))) return;
    if (!(await savedFirst("the status was not changed"))) return;
    setBusy(status);
    const r = await apiFetch(`${API}/music/booking/${id}/status`, { method: "POST", headers: json, body: JSON.stringify({ status }) }).catch(() => null);
    setBusy("");
    if (!r || !r.ok) { notify(r ? await err(r) : "Couldn't change it", { error: true }); return; }
    const v: MusicSelection = await r.json();
    notify(status === "open" ? "Opened — the client can change the songs" : status === "submitted" ? "Locked" : "Music selection turned off");
    if (v.status === "off") { dropMusic(id); setStartParts(v.parts as Part[]); setState("off"); } else setMusicView(id, v);
  }
  /** A client-only selection can be deleted (a program's is turned off instead). */
  async function removeSelection() {
    if (!(await askConfirm({ title: "Delete this music selection?", message: "The client won't see it any more and its link stops working. This can't be undone here.", confirmLabel: "Delete", danger: true }))) return;
    setBusy("delete");
    const r = await apiFetch(`${API}/music/client/${id}`, { method: "DELETE" }).catch(() => null);
    setBusy("");
    if (!r || !r.ok) { notify(r ? await err(r) : "Couldn't delete — try again", { error: true }); return; }
    dropMusic(id); notify("Deleted"); router.push("/music-selection");
  }
  async function seeAsClient() {
    let url = link?.url;
    if (!url) {
      if (!(await askConfirm({ title: "Turn the client's link on?", message: "To see it as the client, this music needs its link. Nothing is sent to the client.", confirmLabel: "Turn on and open" }))) return;
      const r = await apiFetch(`${API}/music/booking/${id}/link`, { method: "POST", headers: json, body: JSON.stringify({ on: true }) }).catch(() => null);
      if (!r || !r.ok) { notify("Couldn't make the link", { error: true }); return; }
      const d = await r.json(); setLink(d.link ?? null); url = d.link?.url;
    }
    if (!url) return;
    if (saving === "untouched" || saving === "saved") { window.open(url, "_blank", "noopener"); return; }
    // Opened now (a browser allows it only during the tap) and filled once the changes are saved.
    const tab = window.open("about:blank", "_blank");
    if (tab) tab.opener = null;
    if (!(await savedFirst("the client's page would not show them"))) { tab?.close(); return; }
    if (tab) tab.location.replace(url); else notify("Allow pop-ups for StuPanel to see it as the client", { error: true });
  }
  function copyList() {
    if (!sel) return;
    navigator.clipboard.writeText(musicAsText(title || "Music", sel.parts, sel.picks, sel.clientNote)).then(() => notify("Song list copied"), () => notify("Couldn't copy", { error: true }));
  }

  if (state === "loading") return <div className="space-y-3"><div className="sp-skel h-14 rounded-[22px]" /><div className="sp-skel h-96 rounded-[22px]" /></div>;
  if (state === "missing") return (
    <div className="text-center py-16">
      <p className="text-[17px] font-bold text-[#17151F]">This music selection was not found</p>
      <Link href="/music-selection" className="mt-3 inline-flex h-11 px-5 rounded-full bg-[#17151F] text-white text-sm font-semibold items-center">Back to Music Selection</Link>
    </div>
  );

  if (state === "error") return (
    <div className={cn("bg-white rounded-[22px]", CARD_SHADOW)}>
      <NotLoaded what="This music selection did not load. Nothing of it is lost." onRetry={again} className="pt-14 pb-4" />
      <p className="pb-12 text-center"><Link href="/music-selection" className="text-[14px] font-semibold text-[#5B3FD0]">Back to Music Selection</Link></p>
    </div>
  );

  const back = <Link href="/music-selection" aria-label="Back to all music selections" className="w-11 h-11 rounded-full bg-white text-[#4A4658] flex items-center justify-center shadow-[0_1px_2px_rgba(22,18,40,.08)] hover:bg-[#F5F3FA] flex-shrink-0"><ArrowLeft className="w-5 h-5" /></Link>;
  const heading = (
    <div className="min-w-0 flex-1 basis-[240px]">
      <p className="text-[13px] font-semibold text-[#6B6680]">Music Selection · {kind?.clientOnly ? "Client only" : "Program"}</p>
      <h1 className="text-[22px] sm:text-[24px] leading-tight font-extrabold text-[#17151F] truncate">{title || "Music"}</h1>
    </div>
  );

  if (state === "off") return (
    <div>
      <div className="flex flex-wrap items-center gap-3 mb-5">{back}{heading}</div>
      <div className={cn("bg-white rounded-[22px] p-6 sm:p-8 text-center", CARD_SHADOW)}>
        <span className="mx-auto w-14 h-14 rounded-2xl bg-[#EEE8FD] text-[#5B3FD0] flex items-center justify-center"><ListMusic className="w-7 h-7" /></span>
        <h2 className="mt-4 text-[19px] font-extrabold text-[#17151F]">Music selection is off for this program</h2>
        <p className="mt-1 text-[14px] text-[#6B6680] max-w-[460px] mx-auto">Start it to choose the songs your client may pick from, video by video. {parts.length ? `It starts with ${plural(parts.length, "video")}: ${parts.slice(0, 4).map(p => p.label).join(", ")}${parts.length > 4 ? "…" : ""}.` : ""}</p>
        <button type="button" onClick={start} disabled={!!busy} className="mt-5 h-12 px-6 rounded-full bg-[#7D5CEF] text-white text-[15px] font-bold inline-flex items-center gap-2 disabled:opacity-50">
          {busy === "start" && <Loader2 className="w-4 h-4 animate-spin" />}Start music selection
        </button>
      </div>
    </div>
  );
  if (!sel) return null;

  const ready = live.filter(p => (totalOf(p) ?? 0) >= Math.max(1, limitOf(p, perPart))).length;
  const sent = sel.status === "submitted";
  const wantsChange = sent && !!sel.reopenRequestedAt;
  const chosen = part ? sel.picks[part.key] ?? [] : [];
  const hidden = parts.filter(p => p.off);
  const noSongs = !!pv && seenCount === 0;

  const videoList = (
    <nav aria-label="Videos" className={cn("bg-white rounded-[22px] p-2.5 flex flex-col gap-1", CARD_SHADOW)}>
      <p className="px-2.5 pt-1.5 pb-1 text-[12px] font-bold text-[#6B6680]">Videos for this client <span className="sm:hidden font-semibold">· {sent ? `client sent ${plural(sel.counts.total, "song")}` : `${ready} of ${live.length} ready`}</span></p>
      {live.map(p => {
        const n = totalOf(p), cap = limitOf(p, perPart), ok = (n ?? 0) >= Math.max(1, cap), on = p.key === part?.key, picked = sel.picks[p.key]?.length ?? 0;
        return (
          <button key={p.key} type="button" aria-current={on} onClick={() => { setCur(p.key); setPhoneView("video"); setShown(12); player.stop(); setOpenEv(null); }}
            className={cn("flex items-center gap-2.5 min-h-[58px] px-2.5 py-2 rounded-2xl text-left transition-colors active:scale-[.99]", on ? "bg-[#EEE8FD]" : "hover:bg-[#F5F3FA]")}>
            <span className={cn("w-[26px] h-[26px] rounded-full flex items-center justify-center flex-shrink-0", n == null ? "bg-[#F5F3FA] text-[#A29DB3]" : ok ? "bg-[#7D5CEF] text-white" : "bg-[#FFF1D6] text-[#8A5A00]")}>
              {n === undefined ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : n === null ? "?" : ok ? <Check className="w-3.5 h-3.5" strokeWidth={3} /> : <TriangleAlert className="w-3.5 h-3.5" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className={cn("block text-[14.5px] text-[#17151F] truncate", on ? "font-extrabold" : "font-semibold")}>{p.label}</span>
              <span className={cn("block text-[12.5px] truncate", n != null && !ok ? "text-[#8A5A00]" : "text-[#6B6680]")}>
                {picked ? `Client chose ${picked}${cap ? ` of ${cap}` : ""}` : n === undefined ? "Counting songs…" : n === null ? "Open it to count its songs" : n ? `Client picks ${cap || "any"} · ${plural(n, "song")}` : "No songs yet"}
              </span>
            </span>
            <ChevronRight className="w-4 h-4 text-[#A29DB3] flex-shrink-0 lg:hidden" />
          </button>
        );
      })}
      {adding ? (
        <div className="mt-1 p-2 rounded-2xl bg-[#F5F3FA] sp-reveal">
          <div className="flex gap-2">
            <input autoFocus value={newName} onChange={e => setNewName(e.target.value)} maxLength={60} placeholder="Video name, e.g. Holud Trailer" aria-label="New video name"
              onKeyDown={e => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); addVideo(newName); } }} className={cn(inputCls, "flex-1 min-w-0 bg-white")} />
            <button type="button" onClick={() => addVideo(newName)} disabled={!newName.trim()} className="h-11 px-4 rounded-full bg-[#7D5CEF] text-white text-[13px] font-bold disabled:opacity-45">Add</button>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {QUICK.filter(q => !live.some(p => p.label.toLowerCase() === q.toLowerCase())).map(q => (
              <button key={q} type="button" onClick={() => addVideo(q)} className="h-9 px-3 rounded-full bg-white text-[13px] font-semibold text-[#4A4658] hover:bg-[#EEE8FD] active:scale-[.97] transition">{q}</button>
            ))}
            <button type="button" onClick={() => { setAdding(false); setNewName(""); }} className="h-9 px-3 rounded-full text-[13px] font-semibold text-[#6B6680]">Cancel</button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setAdding(true)} className="mt-1 h-[46px] rounded-2xl border-[1.5px] border-dashed border-[#B9B2CC] text-[#5B3FD0] text-[14px] font-bold inline-flex items-center justify-center gap-2 hover:bg-[#F5F3FA] active:scale-[.99] transition"><Plus className="w-4 h-4" strokeWidth={2.6} />Add a video</button>
      )}
      {hidden.length > 0 && (
        <div className="mt-1 px-2.5 py-2 text-[12.5px] text-[#6B6680]">
          Taken off:{" "}
          {hidden.map(p => <button key={p.key} type="button" onClick={() => patch(p.key, { off: false })} className="mr-1.5 mt-1 inline-flex items-center gap-1 h-8 px-2.5 rounded-full bg-[#F5F3FA] font-semibold text-[#4A4658] hover:bg-[#EEE8FD]"><Plus className="w-3 h-3" />{p.label}</button>)}
        </div>
      )}
    </nav>
  );

  const summary = (
    <aside aria-label="Summary" className="bg-[#17151F] text-white rounded-[22px] p-[18px] flex flex-col gap-3.5">
      {wantsChange && <p className="rounded-2xl bg-[#FDECEF] text-[#8F1F3A] px-3 py-2.5 text-[13px] font-semibold">The client wants to change the songs{sel.reopenReason ? ` — “${sel.reopenReason}”` : ""}. Open it again to let them.</p>}
      {part && <>
        <p className="text-[12px] font-bold text-[#B9A8F5]">For {part.label}</p>
        <dl className="flex flex-col gap-2.5 text-[14px] leading-5">
          {([["Client picks", need ? plural(need, "song") : "As many as they like"], ["From", sources.map(s => SOURCE_NAME[s]).join(", ") || "No list ticked"], ["Folders", folderText(part)], ["To choose", pv ? plural(seenCount, "song") : "…"]] as const).map(([k, v]) => (
            <div key={k} className="flex gap-2.5"><dt className="w-[78px] flex-shrink-0 text-[#C9C3D9]">{k}</dt><dd className="font-bold min-w-0 break-words">{v}</dd></div>
          ))}
        </dl>
        <div className="h-px bg-white/15" />
      </>}
      <p className="text-[12px] font-bold text-[#B9A8F5]">All videos</p>
      <ul className="flex flex-col gap-2">
        {live.map(p => { const n = totalOf(p); const ok = n === null || (n ?? 0) >= Math.max(1, limitOf(p, perPart)); return (
          <li key={p.key} className="flex items-center gap-2.5 text-[13.5px]"><span className={cn("w-2 h-2 rounded-full flex-shrink-0", ok ? "bg-[#9B82F3]" : "bg-[#F0B44C]")} /><span className="flex-1 min-w-0 truncate">{p.label}</span><span className="text-[#C9C3D9] tabular-nums">{n === null ? "?" : n ?? "…"}</span></li>
        ); })}
      </ul>
      <button type="button" onClick={() => void send()} className="mt-1 h-[46px] rounded-full bg-[#9B82F3] text-[#17151F] text-[14.5px] font-extrabold inline-flex items-center justify-center gap-2 active:scale-[.98] transition"><Send className="w-4 h-4" />Send to client</button>
      <div className="flex flex-wrap gap-2">
        {sent
          ? <button type="button" onClick={() => setStatus("open")} disabled={!!busy} className="h-10 px-3.5 rounded-full bg-white/10 text-[13px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"><LockOpen className="w-3.5 h-3.5" />Open again</button>
          : <button type="button" onClick={() => setStatus("submitted")} disabled={!!busy || !sel.counts.total} title={sel.counts.total ? "Stop changes and keep these songs" : "You can lock once the client has chosen a song"} className="h-10 px-3.5 rounded-full bg-white/10 text-[13px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"><Lock className="w-3.5 h-3.5" />Lock</button>}
        <button type="button" onClick={copyList} disabled={!sel.counts.total} className="h-10 px-3.5 rounded-full bg-white/10 text-[13px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"><ClipboardCopy className="w-3.5 h-3.5" />Copy song list</button>
        {kind?.clientOnly
          ? <button type="button" onClick={removeSelection} disabled={!!busy} className="h-10 px-3.5 rounded-full bg-white/10 text-[13px] font-semibold text-[#F5B8C4] inline-flex items-center gap-1.5 disabled:opacity-50"><Trash2 className="w-3.5 h-3.5" />Delete</button>
          : <button type="button" onClick={() => setStatus("off")} disabled={!!busy} className="h-10 px-3.5 rounded-full bg-white/10 text-[13px] font-semibold text-[#F5B8C4] disabled:opacity-50">Turn off</button>}
      </div>
      {sel.clientNote && <p className="rounded-2xl bg-white/10 px-3 py-2.5 text-[13px] leading-5"><span className="font-bold">Client&apos;s own note:</span> {sel.clientNote}</p>}
      <p className="min-h-[36px] text-[12.5px] leading-[18px] text-[#C9C3D9]">{SAVE_TEXT[saving]}</p>
    </aside>
  );

  const editor = part ? (
    <section aria-label={part.label} className={cn("bg-white rounded-[22px] p-4 sm:p-[18px] flex flex-col gap-4 min-w-0", CARD_SHADOW)}>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => setPhoneView("list")} aria-label="Back to the videos" className="lg:hidden w-11 h-11 rounded-full bg-[#F5F3FA] text-[#4A4658] flex items-center justify-center flex-shrink-0"><ChevronLeft className="w-5 h-5" /></button>
        <h2 className="text-[19px] sm:text-[20px] leading-tight font-extrabold text-[#17151F] flex-1 basis-[150px] min-w-0 truncate">{part.label}</h2>
        <button type="button" onClick={removeVideo} aria-label={`Take ${part.label} off`} title="Take this video off" className="w-11 h-11 rounded-full text-[#A29DB3] hover:bg-[#FDECEF] hover:text-[#C2304F] flex items-center justify-center transition-colors"><Trash2 className="w-[18px] h-[18px]" /></button>
      </div>

      {/* A new studio does not know this number can be changed: it has its own line, in plain words (Faisal 23-DEC-2026). */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl bg-[#EEE8FD] px-4 py-3">
        <div className="flex-1 basis-[220px] min-w-0">
          <p className="text-[15px] font-extrabold text-[#17151F]">{need ? `The client can choose ${plural(need, "song")} for this video` : "The client can choose as many songs as they like"}</p>
          <p className="mt-0.5 text-[13px] text-[#4A4658]">{part.max === undefined && !chosen.length ? `Every new video starts with ${perPart || "no limit"}. Change it here if you need more or fewer.` : "Use − and + to change it."}</p>
        </div>
        <SongStepper value={need} label={part.label} onChange={n => void setNeed(n)} />
      </div>

      {chosen.length > 0 && (
        <div className="rounded-2xl bg-[#E9F7F0] p-3">
          <p className="text-[13px] font-bold text-[#17603F] inline-flex items-center gap-1.5"><Check className="w-4 h-4" />The client chose {plural(chosen.length, "song")}{sent ? " and sent them" : " so far"}</p>
          <ul className="mt-2 flex flex-col gap-1.5">
            {chosen.map((s, i) => (
              <ChosenSong key={s.youtubeId || i} n={i + 1} s={s} player={player} host={playerHost}
                onPlay={() => player.play(asSong(s), chosen.filter(x => !x.byName && x.youtubeId).map(asSong), CHOSEN)} />
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <h3 className="text-[13px] font-bold text-[#4A4658]">1 · Suggest songs from</h3>
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
          {(pv?.sources.allowed ?? preview?.data.sources.allowed ?? SOURCE_ORDER).slice().sort((a, b) => SOURCE_ORDER.indexOf(a) - SOURCE_ORDER.indexOf(b)).map(s => {
            const on = sources.includes(s);
            return (
              <button key={s} type="button" aria-pressed={on} disabled={!pv} onClick={() => toggleSource(s)}
                className={cn("inline-flex items-center gap-2 min-h-[44px] pl-2.5 pr-3.5 rounded-full border-[1.5px] text-[13.5px] sm:text-[14px] font-bold text-left transition-colors active:scale-[.98] disabled:opacity-60",
                  on ? "bg-[#EEE8FD] border-[#7D5CEF] text-[#5B3FD0]" : "bg-white border-[#E6E2EE] text-[#4A4658] hover:bg-[#F5F3FA]")}>
                <span className={cn("w-5 h-5 rounded-full border-[1.5px] flex items-center justify-center flex-shrink-0", on ? "bg-[#7D5CEF] border-[#7D5CEF] text-white" : "bg-white border-[#A29DB3] text-transparent")}><Check className="w-3 h-3" strokeWidth={4} /></span>
                <span className="min-w-0 flex-1">{SOURCE_NAME[s]}</span>
                {/* Kept while the counts reload, so the chips don't change width and move the folders under the finger. */}
                <span className="min-w-[2ch] text-right text-[12.5px] font-semibold opacity-75 tabular-nums">{pv ? many(pv.sources.counts[s] ?? 0) : "…"}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-4 items-start">
        <div ref={foldersCol} className="w-full lg:w-[252px] flex-shrink-0 flex flex-col gap-0.5 lg:sticky lg:top-[76px] lg:pr-1 overscroll-contain [&>*]:flex-shrink-0">
          <h3 className="pb-1.5 text-[13px] font-bold text-[#4A4658]">2 · Song folders <span className="font-medium text-[#6B6680]">· tick one or more</span></h3>
          <button type="button" onClick={() => setFoldersOpen(o => !o)} aria-expanded={foldersOpen}
            className="lg:hidden flex items-center gap-3 min-h-[56px] px-3.5 py-2 mb-1 rounded-2xl bg-[#F5F3FA] text-left active:scale-[.99] transition">
            <span className="min-w-0 flex-1 text-[14px] font-bold text-[#5B3FD0] leading-5">{folderText(part)}</span>
            <span className="text-[13px] font-bold text-[#5B3FD0] flex-shrink-0">{foldersOpen ? "Done" : "Change"}</span>
          </button>
          <div className={cn("flex-col gap-0.5", foldersOpen ? "flex" : "hidden lg:flex")}>
          {otherTags.length > 0 && <p className="text-[12px] font-semibold text-[#6B6680] pb-1">From the video&apos;s name · tap × to take it off</p>}
          {otherTags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pb-1.5">
              {otherTags.map(t => (
                <button key={`${t.event}-${t.video}`} type="button" onClick={() => patch(part.key, { tags: tags.filter(x => !sameTag(x, t)) })} aria-label={`Take the folder ${tagText(t)} off`}
                  className="inline-flex items-center gap-1.5 min-h-[36px] pl-3 pr-2 rounded-full bg-[#7D5CEF] text-white text-[12.5px] font-bold active:scale-[.97] transition">{tagText(t)}<X className="w-3.5 h-3.5" /></button>
              ))}
            </div>
          )}
          {tagList.state === "error" && <NotLoaded what="The song folders did not load." onRetry={tagList.retry} className="py-4" />}
          {!folderCounts && !songsFailed && tagList.state !== "error" && <p className="px-1 py-2 text-[13px] text-[#6B6680]" role="status">Looking for folders with songs…</p>}
          {folderCounts && !offered.length && tagList.state === "ready" && <p className="px-1 py-2 text-[13px] leading-[19px] text-[#6B6680]">No folder has songs in the lists ticked above. Tick another list.</p>}
          {offered.filter(e => allEvents || shortList.has(e.id)).map((e, i, list) => {
            const on = used(e.id), head = eventHead(e) !== eventHead(list[i - 1]) ? eventHead(e) : "", open = (openEv ?? top.find(x => used(x.id))?.id) === e.id, shots = shotsOf(e.id).filter(s => hasSongs(s.id) || tags.some(t => t.event === s.id && !t.video)), cnt = pv?.counts[e.id], onShots = shotsOn(e.id);
            return (
              <div key={e.id} className="flex flex-col">
                {head && <p className={cn("flex items-center gap-2.5 px-1 pb-1.5 text-[11.5px] font-semibold text-[#6B6680] select-none cursor-default", i > 0 ? "pt-4" : "pt-1")}><span>{head}</span><span className="h-px flex-1 bg-[#E6E1F0]" aria-hidden /></p>}
                <div className={cn("flex items-center rounded-[14px] transition-colors", on ? "bg-[#EEE8FD] text-[#5B3FD0]" : cnt ? "text-[#17151F]" : "text-[#6B6680]")}>
                  <button type="button" onClick={() => tickEvent(e.id)} aria-pressed={on} aria-label={`${on ? "Stop using" : "Use"} ${e.name}`} className="w-11 h-11 flex items-center justify-center flex-shrink-0 rounded-[14px]">
                    <span className={cn("w-5 h-5 rounded-md border-[1.5px] flex items-center justify-center", on ? "bg-[#7D5CEF] border-[#7D5CEF] text-white" : "bg-white border-[#A29DB3] text-transparent")}><Check className="w-3.5 h-3.5" strokeWidth={3.5} /></span>
                  </button>
                  <button type="button" onClick={() => setOpenEv(open ? "" : e.id)} aria-expanded={open} className={cn("flex-1 min-w-0 flex items-center gap-2 min-h-[44px] pr-3 text-left text-[14px]", on ? "font-extrabold" : "font-semibold")}>
                    <span className="flex-1 min-w-0">{e.name}{on && <span className="ml-1.5 text-[12px] font-semibold opacity-80 whitespace-nowrap">{onShots.length ? plural(onShots.length, "shot") : "all"}</span>}</span>
                    <span className="text-[13px] font-semibold tabular-nums">{many(cnt)}</span>
                    <ChevronRight className={cn("w-4 h-4 transition-transform duration-200", open && "rotate-90")} />
                  </button>
                </div>
                {open && (
                  <div className="ml-[21px] mt-0.5 mb-2 pl-2 border-l-2 border-[#EEE8FD] flex flex-col gap-0.5 sp-reveal">
                    <p className="px-2 pt-1.5 pb-0.5 min-h-[44px] text-[12.5px] leading-[18px] text-[#6B6680]">
                      {folderCounts && !hasSongs(e.id) ? "No songs here yet, so the client gets none from it. Choose another folder too." : !shots.length ? (on ? "No smaller folders with songs yet. The client sees every song of this event type." : "No smaller folders with songs yet. Tick the event type to use all its songs.")
                        : !on ? "Tick a shot, or tick the event type to use all of it." : onShots.length ? "Only the ticked shots are used." : "The whole event type is used. Tick shots to narrow it."}
                    </p>
                    {blocks.map(([g, label]) => {
                      const list = shots.filter(s => blockOf(blocks, s) === g);
                      if (!list.length) return null;
                      return (
                        <div key={g} className="flex flex-col gap-0.5">
                          <p className="px-2 pt-2 pb-0.5 text-[12px] font-bold text-[#6B6680]">{label}</p>
                          {list.map(s => {
                            const t = tags.some(x => x.event === s.id && !x.video), k = pv?.counts[s.id];
                            return (
                              <button key={s.id} type="button" aria-pressed={t} onClick={() => tickShot(e.id, s.id)}
                                className={cn("flex items-center gap-2.5 min-h-[40px] px-2 rounded-[10px] text-left text-[13.5px] transition-colors", t ? "bg-[#F5F3FA] font-bold text-[#17151F]" : cn("font-medium hover:bg-[#F5F3FA]", k ? "text-[#17151F]" : "text-[#6B6680]"))}>
                                <span className={cn("w-[18px] h-[18px] rounded-md border-[1.5px] flex items-center justify-center flex-shrink-0", t ? "bg-[#7D5CEF] border-[#7D5CEF] text-white" : "bg-white border-[#A29DB3] text-transparent")}><Check className="w-3 h-3" strokeWidth={3.5} /></span>
                                <span className="flex-1 min-w-0">{s.name}</span>
                                <span className="text-[12px] text-[#6B6680] tabular-nums">{many(k)}</span>
                              </button>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
          {!allEvents && offered.some(e => !shortList.has(e.id)) && (
            <button type="button" onClick={() => setAllEvents(true)} className="mt-1 h-10 px-3 rounded-full text-[13px] font-semibold text-[#5B3FD0] hover:bg-[#F5F3FA] self-start">Show other events ({offered.filter(e => !shortList.has(e.id)).length})</button>
          )}
          </div>
        </div>

        <div ref={songsCol} className="flex-1 min-w-0 w-full flex flex-col gap-3 lg:sticky lg:top-[76px] lg:pr-1 overscroll-contain [&>*]:flex-shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[13px] font-bold text-[#4A4658] flex-1 basis-[180px]">3 · The client will see <span className="text-[#5B3FD0]">{pv ? plural(seenCount, "song") : "…"}</span></h3>
            <button type="button" onClick={() => setByHand(true)} className="h-10 px-3.5 rounded-full border border-[#E6E2EE] bg-white text-[#5B3FD0] text-[13px] font-bold inline-flex items-center gap-1.5 hover:bg-[#F5F3FA] active:scale-[.97] transition"><Plus className="w-3.5 h-3.5" strokeWidth={2.6} />Add one song by hand</button>
          </div>
          {songsFailed && <NotLoaded what="The songs of this video did not load." onRetry={songsAgain} className="py-10 rounded-[18px] bg-[#F7F5FB]" />}
          {!pv && !songsFailed && <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">{[0, 1, 2].map(i => <div key={i} className="sp-skel h-36 rounded-2xl" />)}</div>}
          {noSongs && hand.length === 0 && (
            <div className="rounded-[18px] bg-[#FFF6E5] text-[#5C3D00] p-4 text-[14px] leading-[21px]">{tags.length === 0 && (part?.groups ?? []).length === 0 ? <><b>No folder ticked yet.</b> Tick the song folders for this video — nothing is chosen for you. The client sees no songs here until you do.</> : <><b>No songs for this video yet.</b> Tick another list above, or choose a folder that has songs.</>}</div>
          )}
          {pv && need > 0 && seenCount > 0 && seenCount < need && (
            <div className="rounded-[18px] bg-[#FFF6E5] text-[#5C3D00] px-4 py-3 text-[13.5px] leading-5">The client picks {need}, but only {plural(seenCount, "song")} {seenCount === 1 ? "is" : "are"} here. Add folders or lists, or ask for fewer songs.</div>
          )}
          {/* A ticked folder whose songs all sit in an earlier folder gives the client nothing new: say so (Faisal 9-DEC-2026 audit). */}
          {pv && (() => {
            const hidden = pv.folders.filter(f => !f.songs.length && (pv.counts[f.event ?? ""] ?? 0) > 0).map(f => f.name);
            if (!hidden.length) return null;
            const one = hidden.length === 1;
            return (
              <div className="rounded-[18px] bg-[#F5F3FA] text-[#4A4658] px-4 py-3 text-[13px] leading-5">
                <b>{hidden.join(", ")}</b>: no new songs. {one ? "Its songs are" : "Their songs are"} already in another folder you ticked, so the client won&apos;t see {one ? "it" : "them"} as a folder of {one ? "its" : "their"} own.
              </div>
            );
          })()}
          {pv && (hand.length > 0 || folderSongs.length > 0) && (
            <ul className="grid grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2.5 sm:gap-3">
              {cards.map(s => {
                const out = !s.hand && skip.has(s.youtubeId), on = playing === s.youtubeId && player.place !== CHOSEN;
                return (
                  <li key={s.youtubeId} className={cn("rounded-2xl bg-[#F5F3FA] p-1.5 pb-2 flex flex-col gap-1.5 transition-opacity", out && "opacity-50")}>
                    <div className="relative aspect-video rounded-[11px] overflow-hidden bg-[#E6E2EE]">
                      {on ? <>
                          <div ref={playerHost} className="absolute inset-0 [&>iframe]:w-full [&>iframe]:h-full" />
                          <button type="button" onClick={player.toggle} aria-label={player.state === "playing" ? "Pause" : "Play"} className="absolute inset-0" />
                          {player.state === "loading" && <span className="absolute inset-0 flex items-center justify-center bg-black/30 pointer-events-none"><Loader2 className="w-5 h-5 text-white animate-spin" /></span>}
                        </>
                        : <>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={s.thumb} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
                          <button type="button" onClick={() => player.play(asSong(s), cards.map(asSong))} aria-label={`Play ${s.title}`} className="absolute inset-0 flex items-center justify-center group">
                            <span className="w-9 h-9 rounded-full bg-white/95 text-[#17151F] flex items-center justify-center shadow group-hover:scale-110 transition-transform"><Play className="w-4 h-4 fill-current ml-0.5" /></span>
                          </button>
                        </>}
                      {!on && <span className="pointer-events-none absolute left-1.5 top-1.5 h-5 px-1.5 rounded-full bg-[#17151F]/80 text-white text-[11px] font-semibold flex items-center">{s.hand ? "By hand" : SOURCE_NAME[s.src]}</span>}
                      {on && <button type="button" onClick={player.stop} aria-label="Close the player" className="absolute right-1 top-1 w-8 h-8 rounded-full bg-[#17151F]/80 text-white flex items-center justify-center"><X className="w-3.5 h-3.5" /></button>}
                    </div>
                    <div className="px-1 min-w-0">
                      <p className="text-[13.5px] font-bold text-[#17151F] truncate" title={s.title}>{s.title}</p>
                      <p className="text-[12px] font-semibold text-[#5B3FD0] truncate">{s.folder}</p>
                    </div>
                    {s.hand
                      ? <button type="button" onClick={() => removeHand(s.youtubeId)} className="h-10 rounded-full bg-white text-[#4A4658] text-[12.5px] font-bold hover:bg-[#FDECEF] hover:text-[#C2304F] active:scale-[.97] transition">Remove</button>
                      : <button type="button" onClick={() => leaveOut(s.youtubeId)} aria-pressed={out} className={cn("h-10 rounded-full text-[12.5px] font-bold inline-flex items-center justify-center gap-1.5 active:scale-[.97] transition", out ? "bg-[#7D5CEF] text-white" : "bg-white text-[#4A4658] hover:bg-[#EEE8FD]")}>
                        {out ? <><Eye className="w-3.5 h-3.5" />Put back</> : <><EyeOff className="w-3.5 h-3.5" />Leave out</>}
                      </button>}
                  </li>
                );
              })}
            </ul>
          )}
          {pv && hand.length + folderSongs.length > shown && <LoadMore key={`${part.key}-${shown}`} onMore={() => setShown(n => n + 24)} />}
        </div>
      </div>
    </section>
  ) : (
    <section className={cn("bg-white rounded-[22px] p-8 text-center text-[14px] text-[#6B6680]", CARD_SHADOW)}>Add a video to choose its songs.</section>
  );

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 mb-4">
        {back}{heading}
        <div className="flex items-center gap-2 w-full sm:w-auto">
        <span className="hidden sm:inline text-[13px] font-semibold text-[#6B6680] mr-1">{sent ? <span className="text-[#1F8A5B]">Client sent {plural(sel.counts.total, "song")}</span> : `${ready} of ${live.length} videos ready`}</span>
        <button type="button" onClick={seeAsClient} className="h-11 px-4 rounded-full border border-[#E6E2EE] bg-white text-[#4A4658] text-[14px] font-bold inline-flex items-center gap-1.5 hover:bg-[#F5F3FA] active:scale-[.98] transition"><ExternalLink className="w-4 h-4" /><span className="hidden sm:inline">See it as the client</span><span className="sm:hidden">Preview</span></button>
        <button type="button" onClick={() => void send()} className="h-11 px-5 rounded-full bg-[#7D5CEF] text-white text-[14px] font-bold inline-flex items-center gap-1.5 shadow-[0_8px_20px_-10px_rgba(125,92,239,.7)] active:scale-[.98] transition flex-1 sm:flex-none justify-center"><Send className="w-4 h-4" />Send to client</button>
        </div>
      </div>

      {saving === "failed" && draft && (
        <div role="alert" className="mb-4 rounded-[18px] bg-[#FDECEF] text-[#8F1F3A] px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-2.5">
          <p className="flex-1 basis-[220px] text-[14px] leading-5">{draft.gone ? <><b>This music selection is not there any more.</b> Your last changes can&apos;t be saved.</> : <><b>Your last changes are not saved.</b> {draft.why} They stay here until they are.</>}</p>
          {!draft.gone && <button type="button" onClick={() => void flushMusic(id)} className="h-10 px-4 rounded-full bg-[#C2304F] text-white text-[13px] font-bold flex-shrink-0">Save again</button>}
        </div>
      )}

      {/* One song, one video. Songs that were in two videos before are shown, never removed by themselves. */}
      <div className={cn("bg-white rounded-[22px] p-2.5 mb-4", CARD_SHADOW, phoneView === "video" && "hidden lg:block")}>
        <button type="button" role="checkbox" aria-checked={once} onClick={() => editMusic(id, d => ({ once: !d.once }))}
          className="w-full flex items-center gap-3 min-h-[48px] px-2.5 py-1.5 rounded-2xl text-left hover:bg-[#F5F3FA] active:scale-[.995] transition">
          <span className={cn("w-6 h-6 rounded-lg border-[1.5px] flex items-center justify-center flex-shrink-0", once ? "bg-[#7D5CEF] border-[#7D5CEF] text-white" : "bg-white border-[#A29DB3] text-transparent")}><Check className="w-4 h-4" strokeWidth={3.5} /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-extrabold text-[#17151F]">Use each song only once</span>
            <span className="block text-[13px] leading-[18px] text-[#6B6680]">{once ? "A song chosen for one video can't be chosen for another. The client can move it." : "The client can choose the same song for several videos."}</span>
          </span>
        </button>
        {once && (sel.repeats?.length ?? 0) > 0 && (
          <div className="mt-1.5 rounded-2xl bg-[#FFF6E5] px-3.5 py-3">
            <p className="text-[13.5px] font-bold text-[#8A5A00] flex items-start gap-1.5"><TriangleAlert className="w-4 h-4 flex-shrink-0 mt-0.5" />{plural(sel.repeats!.length, "song")} {sel.repeats!.length === 1 ? "is" : "are"} already in more than one video</p>
            <p className="mt-0.5 text-[13px] leading-[18px] text-[#4A4658]">Nothing was removed. {sent ? "To change it, open the list again for the client." : "The client sees it on their page and can take it off."}</p>
            <ul className="mt-2 flex flex-col gap-2">
              {sel.repeats!.map(x => (
                <li key={x.youtubeId} className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                  <span className="text-[13.5px] font-semibold text-[#17151F] line-clamp-1 basis-full sm:basis-auto sm:max-w-[420px]">{x.title}</span>
                  {x.parts.map(p => (
                    <button key={p.key} type="button" onClick={() => { setCur(p.key); setPhoneView("video"); setShown(12); player.stop(); setOpenEv(null); }}
                      className="h-9 px-3 rounded-full bg-white text-[12.5px] font-bold text-[#5B3FD0] hover:bg-[#EEE8FD] active:scale-[.97] transition max-w-full truncate">{p.label}</button>
                  ))}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="lg:grid lg:grid-cols-[260px_minmax(0,1fr)] 2xl:grid-cols-[260px_minmax(0,1fr)_290px] gap-4 items-start">
        <div ref={leftBox} className={cn("flex flex-col gap-4 lg:sticky lg:top-[76px] overscroll-contain", phoneView === "video" && "hidden lg:flex")}>
          {videoList}
          <div className="2xl:hidden">{summary}</div>
        </div>
        <div className={cn(phoneView === "list" && "hidden lg:block")}>{editor}</div>
        <div ref={rightBox} className="hidden 2xl:block 2xl:sticky 2xl:top-[76px] overscroll-contain">{summary}</div>
      </div>

      <PlayerBar p={player} />
      {player.song && <div className="h-24" aria-hidden />}
      {byHand && part && <AddByHand onClose={() => setByHand(false)} onAdd={addByHand} cat={cat} video={part.label} added={new Set(hand.map(x => x.youtubeId))} />}
      {checking && (
        <FormDrawer open onClose={() => setChecking(false)} icon={ListMusic} color="orchid" title="Check before you send" sub="How many songs the client can choose for each video"
          footer={<>
            <button type="button" onClick={() => setChecking(false)} className="h-11 px-5 rounded-full bg-white text-[#4A4658] text-sm font-semibold">Not yet</button>
            <button type="button" onClick={() => void share()} disabled={!!busy} className="ml-auto h-11 px-5 rounded-full bg-[#7D5CEF] text-white text-sm font-bold inline-flex items-center gap-1.5 disabled:opacity-60">{busy === "flush" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}Yes, send</button>
          </>}>
          <ul className="flex flex-col gap-2.5">
            {live.map(p => {
              const cap = limitOf(p, perPart), n = totalOf(p), few = n != null && n < Math.max(1, cap);
              return (
                <li key={p.key} className="rounded-[18px] bg-white border border-[#E6E2EE] p-4 flex flex-wrap items-center gap-x-3 gap-y-3">
                  <div className="flex-1 basis-[120px] min-w-0">
                    <p className="text-[15px] font-bold text-[#17151F] break-words">{p.label}</p>
                    <p className={cn("mt-0.5 text-[13px]", few ? "text-[#8A5A00] font-semibold" : "text-[#6B6680]")}>{n === undefined ? "Counting songs…" : n === null ? "How many songs it has is not known: they did not load" : n === 0 ? "No songs to choose from yet" : few ? `Only ${plural(n, "song")} to choose from` : `${plural(n, "song")} to choose from`}</p>
                    {few && <button type="button" onClick={() => { setChecking(false); setCur(p.key); setPhoneView("video"); }} className="mt-1 h-8 text-[13px] font-bold text-[#5B3FD0]">Add songs</button>}
                  </div>
                  <SongStepper value={cap} label={p.label} onChange={v => void setNeed(v, p)} />
                </li>
              );
            })}
          </ul>
          <p className="mt-4 px-1 text-[13px] leading-5 text-[#6B6680]">{live.every(p => limitOf(p, perPart) > 0) && <>In all, the client can choose <b className="text-[#17151F]">{plural(live.reduce((t, p) => t + limitOf(p, perPart), 0), "song")}</b>. </>}You can still change these numbers after sending.</p>
        </FormDrawer>
      )}
      {sharing && client && (
        <SelectLinkModal title="Send to client" what={kind?.clientOnly ? "this music" : "this program's music"} client={client} link={link} onSet={setLinkOn}
          message={url => `Hi ${client.firstName}, please choose the songs for ${title || "your videos"} here — no code needed:\n${url}`}
          onEmail={emailLink} onPortal={() => { setSharing(false); setPortal(true); }} onClose={() => setSharing(false)} />
      )}
      {sharing && !client && (
        <FormDrawer open onClose={() => setSharing(false)} icon={Send} color="orchid" title="Send to client" footer={<button type="button" onClick={() => setSharing(false)} className="h-11 px-5 rounded-full bg-[#17151F] text-white text-sm font-semibold">Close</button>}>
          {clientFailed ? <NotLoaded what="The client's details did not load, so the link can't be sent from here yet." onRetry={clientAgain} className="py-10" />
            : <p role="status" className="py-10 text-center text-[14px] text-[#4A4658] inline-flex w-full items-center justify-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />Loading the client&apos;s details…</p>}
        </FormDrawer>
      )}
      {portal && client && <PortalAccessModal client={client} onClose={() => setPortal(false)} />}
    </div>
  );
}

/** The list the player was started from: its video then sits in that row, not in the song cards below. */
const CHOSEN = "chosen";

/** − 3 songs + */
function SongStepper({ value, label, onChange }: { value: number; label: string; onChange: (n: number) => void }) {
  const btn = "w-10 h-10 rounded-full bg-[#F5F3FA] text-[#17151F] flex items-center justify-center disabled:opacity-40 active:scale-[.94] transition";
  return (
    <div role="group" aria-label={`Songs the client can choose for ${label}`} className="inline-flex items-center gap-0.5 h-12 px-1 rounded-full bg-white border border-[#E6E2EE] flex-shrink-0">
      <button type="button" onClick={() => onChange(Math.max(1, (value || 1) - 1))} disabled={value === 1} aria-label="One song fewer" className={btn}><Minus className="w-4 h-4" /></button>
      <span aria-live="polite" className="min-w-[72px] text-center text-[14.5px] font-extrabold tabular-nums text-[#17151F]">{value ? plural(value, "song") : "No limit"}</span>
      <button type="button" onClick={() => onChange(Math.min(50, (value || 0) + 1))} disabled={value >= 50} aria-label="One song more" className={btn}><Plus className="w-4 h-4" /></button>
    </div>
  );
}

/** A song the client chose: tap it to hear it here (the bar below has the rest), copy its link, or open it on YouTube. */
function ChosenSong({ n, s, player, host, onPlay }: { n: number; s: MusicSelection["picks"][string][number]; player: Omit<PlayerApi, "host">; host: PlayerApi["host"]; onPlay: () => void }) {
  const noLink = s.byName || !s.youtubeId;
  const on = !noLink && player.place === CHOSEN && player.song?.youtubeId === s.youtubeId;
  const playing = on && player.state === "playing";
  const icon = "sp-press w-10 h-10 rounded-full text-[#4A4658] hover:bg-[#F5F3FA] hover:text-[#5B3FD0] flex items-center justify-center flex-shrink-0 transition-colors";
  const text = (
    <span className="min-w-0 flex-1">
      <span className={cn("block text-[14px] font-semibold break-words line-clamp-3 sm:line-clamp-2", on ? "text-[#5B3FD0]" : "text-[#17151F]")}>{s.title}</span>
      {s.from === "client" && <span className="mt-0.5 inline-flex h-5 px-1.5 rounded-full bg-[#EEE8FD] text-[#5B3FD0] text-[11px] font-bold items-center">{s.byName ? "Client wrote this name, no link" : "Client\u2019s own song"}</span>}
      {s.note && <span className="block text-[13px] text-[#4A4658] mt-0.5 break-words">{s.note}</span>}
    </span>
  );
  return (
    <li className={cn("flex items-center gap-1 rounded-xl bg-white pl-2.5 pr-1.5 py-1.5 transition-shadow", on && "ring-2 ring-[#7D5CEF]")}>
      <span className="w-6 h-6 rounded-full bg-[#E9F7F0] text-[#17603F] text-[12px] font-bold flex items-center justify-center flex-shrink-0 mr-1.5">{n}</span>
      {noLink ? (
        <span className="flex items-center gap-2.5 flex-1 min-w-0">
          <span className="w-[72px] h-[42px] rounded-lg bg-[#F1EFF6] text-[#8A8599] flex items-center justify-center flex-shrink-0" aria-hidden><Music2 className="w-4 h-4" /></span>
          {text}
        </span>
      ) : (
        <button type="button" onClick={onPlay} aria-label={`${playing ? "Pause" : "Play"} ${s.title}`} className="group flex items-center gap-2.5 flex-1 min-w-0 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7D5CEF]">
          <span className="relative w-[72px] h-[42px] rounded-lg overflow-hidden flex-shrink-0 bg-[#EEEBF4]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={s.thumb || `https://i.ytimg.com/vi/${s.youtubeId}/mqdefault.jpg`} alt="" className="absolute inset-0 w-full h-full object-cover" loading="lazy" />
            {/* The video plays small in the picture's place, drawn at a normal size and scaled down. */}
            {on && <span ref={host as React.Ref<HTMLSpanElement>} className="absolute left-0 top-0 w-[288px] h-[168px] origin-top-left scale-[.25] pointer-events-none [&>iframe]:w-full [&>iframe]:h-full" />}
            {!playing && (
              <span className="absolute inset-0 flex items-center justify-center">
                <span className="w-7 h-7 rounded-full bg-white/95 text-[#17151F] flex items-center justify-center shadow group-hover:scale-110 transition-transform">
                  {on && player.state === "loading" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-current ml-0.5" />}
                </span>
              </span>
            )}
          </span>
          {text}
        </button>
      )}
      {/* One above the other on a phone, so the song's name has room. */}
      <span className="flex flex-col sm:flex-row flex-shrink-0">
      {!noLink && <button type="button" onClick={() => copySongLink(s.url)} aria-label={`Copy the link of ${s.title}`} title="Copy link" className={icon}><Copy className="w-4 h-4" /></button>}
      <a href={s.url} target="_blank" rel="noreferrer" aria-label={noLink ? `Look for ${s.title} on YouTube` : `Open ${s.title} on YouTube`} title={noLink ? "Look for it on YouTube" : "Open on YouTube"} className={icon}><ExternalLink className="w-4 h-4" /></a>
      </span>
    </li>
  );
}

/** Add one song to a video by hand: paste a YouTube link, or find it in the studio's own songs. */
function AddByHand({ onClose, onAdd, cat, video, added }: { onClose: () => void; onAdd: (s: { youtubeId: string; title: string; channel?: string }) => void; cat: TagCatalog; video: string;
  /** Songs this video already has by hand: their button reads "Added" (Faisal 9-DEC-2026 audit). */
  added: Set<string> }) {
  const [q, setQ] = useState("");
  const [library, setLibrary] = useState<LibrarySong[] | null>(null);
  const [found, setFound] = useState<{ youtubeId: string; title: string; channel?: string } | null>(null);
  const [looking, setLooking] = useState(false);
  useEffect(() => { apiFetch(`${API}/music/songs`).then(r => (r.ok ? r.json() : [])).then(l => setLibrary(Array.isArray(l) ? l : [])).catch(() => setLibrary([])); }, []);
  const linkId = youtubeIdOf(q);
  useEffect(() => {
    if (!linkId) return;
    let off = false;
    const t = setTimeout(async () => {
      setLooking(true);
      const r = await apiFetch(`${API}/music/lookup?url=${encodeURIComponent(q.trim())}`).catch(() => null);
      const d = r && r.ok ? await r.json().catch(() => null) : null;
      if (!off) { setFound(d?.youtubeId ? d : null); setLooking(false); }
    }, 350);
    return () => { off = true; clearTimeout(t); };
  }, [linkId, q]);
  const hits = useMemo(() => (library && !linkId ? searchSongs(library, q, cat).slice(0, 30).map(h => h.song) : []), [library, q, cat, linkId]);
  const row = (s: { youtubeId: string; title: string; channel?: string }) => (
    <li key={s.youtubeId} className="flex items-center gap-3 p-2 rounded-2xl bg-white">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`https://i.ytimg.com/vi/${s.youtubeId}/mqdefault.jpg`} alt="" className="w-16 h-10 rounded-lg object-cover flex-shrink-0" />
      <span className="min-w-0 flex-1"><span className="block text-[14px] font-semibold text-[#17151F] truncate">{s.title}</span>{s.channel && <span className="block text-[12.5px] text-[#6B6680] truncate">{s.channel}</span>}</span>
      {added.has(s.youtubeId)
        ? <span className="h-10 px-3.5 rounded-full bg-[#E6F4EC] text-[#1F8A5B] text-[13px] font-bold inline-flex items-center gap-1.5 flex-shrink-0"><Check className="w-4 h-4" aria-hidden />Added</span>
        : <button type="button" onClick={() => onAdd(s)} className="h-10 px-4 rounded-full bg-[#EEE8FD] text-[#5B3FD0] text-[13px] font-bold hover:bg-[#E4DEF8] active:scale-[.97] transition flex-shrink-0">Add</button>}
    </li>
  );
  return (
    <FormDrawer open onClose={onClose} icon={ListMusic} color="orchid" title="Add one song by hand" sub={`For ${video}. The client sees it first.`}
      footer={<button type="button" onClick={onClose} className="h-11 px-5 rounded-full bg-[#17151F] text-white text-sm font-semibold ml-auto">Done</button>}>
      <label className="block px-1 mb-1.5 text-[13px] font-bold text-[#4A4658]" htmlFor="ms-hand">Paste a YouTube link, or type a song&apos;s name</label>
      <input id="ms-hand" autoFocus value={q} onChange={e => { setQ(e.target.value); setFound(null); }} placeholder="https://youtu.be/…  or  a song in My songs" className={cn(inputCls, "bg-white w-full")} />
      <ul className="mt-3 flex flex-col gap-2">
        {linkId ? (looking ? <li className="text-[13px] text-[#6B6680] px-1 inline-flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />Looking for the song…</li>
          : found ? row(found) : <li className="text-[13px] text-[#6B6680] px-1">Couldn&apos;t find that video. Check the link.</li>)
          : library === null ? <li className="sp-skel h-14 rounded-2xl" />
            : hits.length ? hits.map(row)
              : <li className="text-[13px] text-[#6B6680] px-1">{q.trim() ? "No song in My songs has that name. Paste its YouTube link instead." : "My songs is empty. Paste a YouTube link."}</li>}
      </ul>
    </FormDrawer>
  );
}
