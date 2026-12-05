"use client";

/**
 * One music part's song folders and hand-picked groups (Faisal 5-DEC-2026).
 * Folders (tags): which songs the client is shown — chosen the way the Music Library filters (an event, then its
 *   parts, a kind of video, or the studio's own tag like "Cake cutting").
 * Groups: songs picked by hand under a name ("Studio's favourites"), shown to the client first. Songs come from a
 *   YouTube link or the library, which opens folder by folder; every song can be heard right there.
 * Used by the studio (everything) and by a video editor (only what they added).
 */
import { useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, ChevronLeft, ChevronRight, Folder, Loader2, Minus, Pause, Play, Plus, Search, Star, Tag, X } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { notify } from "@/components/feedback";
import { InlinePlayer, usePlayer, type PlayerApi } from "@/components/music/song-player";
import { partTagName, tagIdOf, ytThumb, type LibrarySong, type MusicSong, type MusicTag, type PartGroup, type PartSong, type PartTag } from "@/lib/music";

export type TagSource = { events: MusicTag[]; videos: MusicTag[]; own: string[] };

/** Tags of every song a client could be shown (library + allowed outside songs). Loaded once per page. */
type TagRow = { events: string[]; videos: string[]; tags: string[] };
let folderSongs: Promise<TagRow[] | null> | null = null;
function loadFolderSongs() {
  folderSongs ??= apiFetch(`${API}/music/folder-songs`)
    .then(r => (r.ok ? r.json() : null))
    .then((d: { e: string[]; v: string[]; t: string[] }[] | null) => (Array.isArray(d) ? d.map(x => ({ events: x.e, videos: x.v, tags: x.t })) : null))
    .catch(() => { folderSongs = null; return null; });
  return folderSongs;
}

/** How many songs a client could get from a folder (its event and that event's parts, the studio's own tag, the video kind). */
function countTag(rows: TagRow[], t: PartTag, source: TagSource) {
  const ids = t.event ? [t.event, ...source.events.filter(k => k.parent === t.event).map(k => k.id)] : [];
  return rows.filter(s => (!t.event || s.events.some(e => ids.includes(e)) || s.tags.includes(t.event))
    && (!t.video || (t.event ? !s.videos.length || s.videos.includes(t.video) : s.videos.includes(t.video)))).length;
}

/**
 * The first folder for a new music-only part, picked so it has songs:
 * its own name when that finds songs ("Cake cutting"), else an event named inside it ("Holud Entry" → Holud), else none.
 */
export async function folderFor(label: string, source: TagSource): Promise<PartTag[]> {
  const id = tagIdOf(label);
  const known = source.events.find(e => [e.name, ...e.also].some(x => tagIdOf(x) === id));
  const own: PartTag[] = known ? [{ event: known.id }] : id ? [{ event: id }] : [];
  const rows = await loadFolderSongs();
  if (!rows) return own;
  if (own.length && countTag(rows, own[0], source) > 0) return own;
  const words = ` ${label.toLowerCase()} `;
  const inside = source.events
    .flatMap(e => [e.name, ...e.also].map(n => ({ e, n: n.toLowerCase() })))
    .filter(({ n }) => n.length > 2 && words.includes(` ${n} `))
    .sort((a, b) => b.n.length - a.n.length)
    .map(({ e }) => ({ event: e.id }) as PartTag)
    .find(t => countTag(rows, t, source) > 0);
  return inside ? [inside] : [];
}

const chip = "h-8 px-3 rounded-full text-[12.5px] font-semibold inline-flex items-center gap-1.5";
const pick = (on: boolean) => cn("min-h-[34px] px-3 rounded-full text-[12.5px] font-semibold inline-flex items-center gap-1.5 border transition-colors",
  on ? "bg-[#0B7F60] border-[#0B7F60] text-white" : "bg-white border-[#DCE6E2] text-[#33303F] hover:border-[#9CCFC0]");
const sameTag = (a: PartTag, b: PartTag) => (a.event ?? "") === (b.event ?? "") && (a.video ?? "") === (b.video ?? "");
const asSong = (x: { youtubeId: string; title: string; channel?: string | null; thumb?: string }): MusicSong =>
  ({ youtubeId: x.youtubeId, title: x.title, channel: x.channel ?? undefined, thumb: x.thumb || ytThumb(x.youtubeId), url: `https://www.youtube.com/watch?v=${x.youtubeId}` });

/** The part's folders as chips, with a chooser laid out like the Music Library's filters. */
export function PartTags({ tags, source, editable, onChange, library, loadLibrary, preview }: {
  tags: PartTag[]; source: TagSource; editable: boolean; onChange: (t: PartTag[]) => void;
  /** The studio's songs, for counts next to each choice (loaded when the chooser opens). */
  library?: LibrarySong[] | null; loadLibrary?: () => void;
  /** Open a folder to hear its songs and take some out of this part (studio only). */
  preview?: { bookingId: string; partKey: string; skip: string[]; onSkip: (skip: string[]) => void };
}) {
  const [open, setOpen] = useState(false);
  // Song counts, so a folder that gives the client nothing is marked.
  const [rows, setRows] = useState<TagRow[] | null>(null);
  useEffect(() => { if (!editable) return; let on = true; loadFolderSongs().then(r => { if (on) setRows(r); }); return () => { on = false; }; }, [editable]);
  /** The folder that is open (its songs listed under the chips). */
  const [shown, setShown] = useState("");
  const keyOf = (t: PartTag) => `${t.event ?? ""}|${t.video ?? ""}`;
  const shownTag = tags.find(t => keyOf(t) === shown);
  const add = (t: PartTag) => {
    if (tags.some(x => sameTag(x, t))) { notify(`${partTagName(t, source)} is already a folder here`, { error: true }); return false; }
    if (tags.length >= 8) { notify("Up to 8 song folders for one part", { error: true }); return false; }
    onChange([...tags, t]); return true;
  };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5 items-center">
        {tags.length === 0 && !editable && <span className="text-[12.5px] text-[#9893A8]">No song folders</span>}
        {tags.map(t => {
          const name = partTagName(t, source);
          const on = shown === keyOf(t);
          const empty = !!rows && countTag(rows, t, source) === 0;
          return (
            <span key={keyOf(t)} title={empty ? "No songs in this folder yet: the client gets nothing from it" : undefined}
              className={cn(chip, on ? "bg-[#0B7F60] text-white" : empty ? "bg-[#FFF1DC] text-[#8A5200]" : "bg-[#E3F4EE] text-[#0A5C47]", editable && "pr-1.5")}>
              {preview ? (
                <button type="button" aria-expanded={on} onClick={() => setShown(on ? "" : keyOf(t))} title="See the songs in this folder" className="inline-flex items-center gap-1.5">
                  <Folder className="w-3 h-3" />{name}{empty && <span className="font-medium opacity-80">· no songs</span>}<ChevronDown className={cn("w-3 h-3 transition-transform", on && "rotate-180")} />
                </button>
              ) : <><Tag className="w-3 h-3" />{name}</>}
              {editable && (
                <button type="button" aria-label={`Remove the ${name} folder`} onClick={() => { if (on) setShown(""); onChange(tags.filter(x => !sameTag(x, t))); }}
                  className={cn("w-6 h-6 -my-1 rounded-full flex items-center justify-center", on ? "hover:bg-white/20" : "hover:bg-white/70")}><X className="w-3 h-3" /></button>
              )}
            </span>
          );
        })}
        {editable && (
          <button type="button" aria-expanded={open} onClick={() => { setOpen(o => !o); if (!library) loadLibrary?.(); }}
            className={cn(chip, "border border-dashed border-[#9CCFC0] text-[#0A7259] bg-white hover:bg-[#F2FAF7]")}>
            {open ? <ChevronDown className="w-3 h-3 rotate-180" /> : <Plus className="w-3 h-3" />}Song folder
          </button>
        )}
      </div>
      {preview && shownTag && (
        <FolderSongs key={shown} bookingId={preview.bookingId} part={preview.partKey} tag={shownTag} name={partTagName(shownTag, source)}
          skip={preview.skip} onSkip={editable ? preview.onSkip : undefined} onClose={() => setShown("")} />
      )}
      {open && editable && <FolderChooser bookingId={preview?.bookingId} source={source} library={library ?? null} onAdd={t => { if (add(t)) setOpen(false); }} onClose={() => setOpen(false)} />}
    </div>
  );
}

function FolderChooser({ source, library, onAdd, onClose, bookingId }: { source: TagSource; library: LibrarySong[] | null; onAdd: (t: PartTag) => void; onClose: () => void; bookingId?: string }) {
  const [peek, setPeek] = useState(false);
  const [event, setEvent] = useState("");
  const [ritual, setRitual] = useState("");
  const [video, setVideo] = useState("");
  const [typed, setTyped] = useState("");
  const [moreEv, setMoreEv] = useState(false);
  // Count from every song the client could see; older servers: the studio's own library.
  const [rows, setRows] = useState<TagRow[] | null>(null);
  useEffect(() => { let on = true; loadFolderSongs().then(r => { if (on) setRows(r); }); return () => { on = false; }; }, []);
  const songs: TagRow[] = rows ?? library ?? [];
  const known = !!(rows || library);
  const kidsOf = (id: string) => source.events.filter(t => t.parent === id);
  const evCount = (id: string) => { const ids = [id, ...kidsOf(id).map(k => k.id)]; return songs.filter(s => s.events.some(e => ids.includes(e))).length; };
  const n = (x: number) => (known ? <span className="opacity-60 tabular-nums">{x}</span> : null);
  /** Songs for a folder the way the client gets them: the event (or its parts), and the video kind if set (a song with no video kind fits any). */
  const fits = (t: PartTag) => {
    const ids = t.event ? [t.event, ...kidsOf(t.event).map(k => k.id)] : [];
    return songs.filter(s => (!t.event || s.events.some(e => ids.includes(e))) && (!t.video || (t.event ? !s.videos.length || s.videos.includes(t.video) : s.videos.includes(t.video)))).length;
  };
  // Events that stand on their own; ones the studio has songs for (or with parts under them) first, the rest behind More.
  const top = source.events.filter(t => !t.parent);
  const ranked = [...top].sort((a, b) => evCount(b.id) - evCount(a.id));
  // Only folders that have songs are offered (Faisal 5-DEC): an empty one would show the client nothing.
  const withSongs = known ? ranked.filter(t => evCount(t.id) > 0) : ranked;
  const usual = withSongs.filter(t => !t.more);
  const rest = withSongs.filter(t => t.more);
  const shownEvents = (usual.length ? usual : withSongs).slice(0, 10);
  const rituals = event ? kidsOf(event).filter(k => !known || songs.some(s => s.events.includes(k.id))) : [];
  const eventName = source.events.find(t => t.id === event)?.name ?? "";
  const chosen: PartTag = { ...(ritual || event ? { event: ritual || event } : {}), ...(video ? { video } : {}) };
  const count = fits(chosen);
  const ready = !!(chosen.event || chosen.video) && (!known || count > 0);

  function addTyped() {
    const id = tagIdOf(typed);
    if (!id) { notify("Write the folder in English letters, e.g. Cake cutting", { error: true }); return; }
    // A shared tag with that name is used as it is; anything else is the studio's own tag.
    const ev = source.events.find(e => [e.name, ...e.also].some(x => tagIdOf(x) === id));
    const vi = source.videos.find(v => [v.name, ...v.also].some(x => tagIdOf(x) === id));
    onAdd(ev ? { event: ev.id } : vi ? { video: vi.id } : { event: id });
  }

  return (
    <div className="rounded-[16px] bg-white border border-[#DCE6E2] p-3 space-y-3 shadow-[0_10px_28px_-20px_rgba(15,74,62,.45)]">
      {/* Event, then its parts — like the Music Library. Choosing an event puts the rest away and opens its parts. */}
      <div>
        <p className="text-[12px] font-bold text-[#4A6762] mb-1.5">{event ? "Event" : "Choose an event"}</p>
        {event ? (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button type="button" onClick={() => { setEvent(""); setRitual(""); }}
                className="min-h-[34px] pl-2 pr-3 rounded-full text-[12.5px] font-semibold text-[#4A4658] bg-[#F4F7F6] hover:bg-[#E9F1EE] inline-flex items-center gap-1">
                <ChevronLeft className="w-3.5 h-3.5" aria-hidden />All events
              </button>
              <button type="button" onClick={() => bookingId && setPeek(v => !v)} title={bookingId ? "Hear the songs in this folder" : undefined} className={pick(true)}>
                <Check className="w-3.5 h-3.5" aria-hidden />{eventName}{n(evCount(event))}
              </button>
            </div>
            {rituals.length > 0 && (
              <div className="rounded-[14px] bg-[#EEF6F3] border border-[#CDE5DC] p-2.5 sp-fade-in">
                <p className="text-[12px] font-bold text-[#0A5C47] px-0.5 mb-1.5">Which part of {eventName}?</p>
                <div className="flex gap-1.5 flex-wrap" role="group" aria-label={`Parts of ${eventName}`}>
                  <button type="button" aria-pressed={!ritual} onClick={() => setRitual("")} className={pick(!ritual)}>Whole {eventName}{n(evCount(event))}</button>
                  {rituals.map(t => {
                    const on = ritual === t.id;
                    return <button key={t.id} type="button" aria-pressed={on} onClick={() => setRitual(on ? "" : t.id)} className={pick(on)}>{t.name}{n(songs.filter(s => s.events.includes(t.id)).length)}</button>;
                  })}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Event">
            {(moreEv ? withSongs : shownEvents).map(t => (
              <button key={t.id} type="button" onClick={() => { setEvent(t.id); setRitual(""); }} className={pick(false)}>
                {t.name}{kidsOf(t.id).length > 0 && <ChevronRight className="w-3 h-3 opacity-60" aria-hidden />}{n(evCount(t.id))}
              </button>
            ))}
            {(rest.length > 0 || withSongs.length > shownEvents.length) && (
              <button type="button" onClick={() => setMoreEv(m => !m)} className="min-h-[34px] px-3 rounded-full text-[12.5px] font-semibold border border-dashed border-[#9CCFC0] text-[#0A7259]">
                {moreEv ? "Fewer events" : `More events (${withSongs.length - shownEvents.length})`}
              </button>
            )}
          </div>
        )}
      </div>

      <div>
        <p className="text-[12px] font-bold text-[#4A6762] mb-1.5">Kind of video <span className="font-medium text-[#8A8599]">(optional)</span></p>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Kind of video">
          {/* Counted inside the chosen event, so "Highlight 656" never sits under an event of 429 songs. */}
          {source.videos.map(t => ({ t, c: fits({ ...(chosen.event ? { event: chosen.event } : {}), video: t.id }) }))
            .filter(({ t, c }) => !known || c > 0 || video === t.id).map(({ t, c }) => {
            const on = video === t.id;
            return <button key={t.id} type="button" aria-pressed={on} onClick={() => setVideo(on ? "" : t.id)} className={pick(on)}>{t.name}{n(c)}</button>;
          })}
        </div>
      </div>

      {bookingId && peek && ready && (
        <FolderSongs key={`${chosen.event ?? ""}|${chosen.video ?? ""}`} bookingId={bookingId} tag={chosen} name={partTagName(chosen, source)} onClose={() => setPeek(false)} />
      )}
      <div className="flex items-center gap-2 flex-wrap rounded-[12px] bg-[#F4F7F6] px-3 py-2">
        <span className="flex-1 min-w-[140px] text-[13px] text-[#4A4658]">{chosen.event || chosen.video
          ? <>New folder: <b className="text-[#17151F]">{partTagName(chosen, source)}</b>{known && <> · {count ? (count > 40 ? `${count} songs, the client sees the best 40` : `${count} song${count === 1 ? "" : "s"}`) : <span className="text-[#C2304F] font-semibold">no songs — choose another</span>}</>}</>
          : "Choose an event, a kind of video, or both"}</span>
        {bookingId && ready && (
          <button type="button" aria-expanded={peek} onClick={() => setPeek(v => !v)} className="h-9 px-3.5 rounded-full bg-white border border-[#DCE6E2] text-[12.5px] font-semibold text-[#0A7259] inline-flex items-center gap-1">
            <Play className="w-3.5 h-3.5" fill="currentColor" />{peek ? "Hide songs" : "Hear songs"}
          </button>
        )}
        <button type="button" onClick={onClose} className="h-9 px-3.5 rounded-full text-[12.5px] font-semibold text-[#4A4658] hover:bg-white">Cancel</button>
        <button type="button" disabled={!ready} onClick={() => onAdd(chosen)} className="h-9 px-4 rounded-full bg-[#0B7F60] text-white text-[12.5px] font-bold disabled:opacity-40 inline-flex items-center gap-1"><Plus className="w-3.5 h-3.5" />Add folder</button>
      </div>

      {source.own.some(o => !known || songs.some(s => s.tags.includes(o))) && (
        <div>
          <p className="text-[12px] font-bold text-[#4A6762] mb-1.5">Your tags</p>
          <div className="flex flex-wrap gap-1.5">
            {source.own.filter(o => tagIdOf(o) && (!known || songs.some(s => s.tags.includes(o)))).map(o => (
              <button key={o} type="button" onClick={() => onAdd({ event: tagIdOf(o) })} className={pick(false)}>
                <Tag className="w-3 h-3" aria-hidden />{o}{n(songs.filter(s => s.tags.includes(o)).length)}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex gap-1.5">
        <input value={typed} onChange={e => setTyped(e.target.value)} maxLength={40}
          onKeyDown={e => { if (e.key === "Enter" && !e.nativeEvent.isComposing && typed.trim()) { e.preventDefault(); addTyped(); } }}
          placeholder="Or type your own, e.g. Cake cutting" aria-label="Your own song folder"
          className="flex-1 min-w-0 h-9 px-3 rounded-[10px] bg-[#F5F7F6] text-[13px] text-[#17151F] border border-transparent outline-none focus:bg-white focus:border-[#0B7F60]" />
        <button type="button" disabled={!typed.trim()} onClick={addTyped} className="h-9 px-3.5 rounded-full bg-white border border-[#9CCFC0] text-[#0A7259] text-[12.5px] font-bold disabled:opacity-40">Add</button>
      </div>
    </div>
  );
}

/** Hand-picked groups of one part. `me`: an editor's name — they change only the groups they added. */
export function PartGroups({ groups, me, library, loadLibrary, source, onChange }: {
  groups: PartGroup[]; me?: string; library: LibrarySong[] | null; loadLibrary?: () => void; source?: TagSource; onChange: (g: PartGroup[]) => void;
}) {
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const mine = (g: PartGroup) => (me ? g.by === me : true);
  const newGroup = () => {
    const n = name.trim() || (me ? `${me}'s picks` : "Studio's favourites");
    if (groups.length >= 6) { notify("Up to 6 groups for one part", { error: true }); return; }
    if (groups.some(g => g.name.toLowerCase() === n.toLowerCase())) { notify(`${n} is already there`, { error: true }); return; }
    onChange([...groups, { id: `g${Date.now().toString(36)}`, name: n, songs: [], ...(me ? { by: me } : {}) }]);
    setName(""); setNaming(false);
  };
  return (
    <div className="space-y-2">
      {groups.map(g => (
        <GroupBox key={g.id} g={g} editable={mine(g)} library={library} loadLibrary={loadLibrary} source={source}
          onChange={next => onChange(groups.map(x => (x.id === g.id ? next : x)))}
          onRemove={() => onChange(groups.filter(x => x.id !== g.id))} />
      ))}
      {naming ? (
        <div className="flex gap-1.5">
          <input value={name} onChange={e => setName(e.target.value)} maxLength={50} autoFocus
            onKeyDown={e => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); newGroup(); } if (e.key === "Escape") setNaming(false); }}
            placeholder={me ? `${me}'s picks` : "Studio's favourites"} aria-label="Group name"
            className="flex-1 min-w-0 h-9 px-3 rounded-[10px] bg-white text-[13px] text-[#17151F] border border-[#E3EEEA] outline-none focus:border-[#0B7F60]" />
          <button type="button" onClick={newGroup} className="h-9 px-3.5 rounded-full bg-[#0B7F60] text-white text-[12.5px] font-bold">Make group</button>
          <button type="button" onClick={() => setNaming(false)} aria-label="Cancel" className="w-9 h-9 rounded-full bg-white text-[#6B6680] flex items-center justify-center"><X className="w-4 h-4" /></button>
        </div>
      ) : (
        <button type="button" onClick={() => setNaming(true)}
          className={cn(chip, "bg-[#FFF6E0] text-[#8A5A00] hover:bg-[#FCEFCC]")}><Star className="w-3.5 h-3.5" />Hand-pick songs</button>
      )}
    </div>
  );
}

/** One song you can hear on the spot: tap it to play; the player opens right under it. */
function SongRow({ s, queue, player, place, right }: { s: MusicSong; queue: MusicSong[]; player: PlayerApi; place: string; right?: React.ReactNode }) {
  // The same song can sit in the group and in a library folder: only the row it was started from is "on".
  const on = player.isOn(s.youtubeId) && player.place === place;
  const playing = on && (player.state === "playing" || player.state === "loading");
  return (
    <li>
      <div className={cn("flex items-center gap-2 rounded-[10px] p-1.5", on && "bg-[#E3F4EE]")}>
        <button type="button" onClick={() => player.play(s, queue, place)} aria-label={`${playing ? "Pause" : "Play"} ${s.title}`}
          className="flex items-center gap-2.5 flex-1 min-w-0 text-left">
          <span className="relative w-12 h-8 rounded-[6px] overflow-hidden flex-shrink-0 bg-[#EEEBF4]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={s.thumb} alt="" className="w-full h-full object-cover" loading="lazy" />
            <span className={cn("absolute inset-0 flex items-center justify-center", on ? "bg-black/50" : "bg-black/15")}>
              {playing ? <Pause className="w-3.5 h-3.5 text-white" fill="currentColor" /> : <Play className="w-3.5 h-3.5 text-white ml-0.5" fill="currentColor" />}
            </span>
          </span>
          <span className={cn("flex-1 min-w-0 text-[13px] truncate", on ? "font-bold text-[#0A5C47]" : "text-[#17151F]")} title={s.title}>{s.title}</span>
        </button>
        {right}
      </div>
      {on && <InlinePlayer p={player} />}
    </li>
  );
}

function GroupBox({ g, editable, library, loadLibrary, source, onChange, onRemove }: {
  g: PartGroup; editable: boolean; library: LibrarySong[] | null; loadLibrary?: () => void; source?: TagSource;
  onChange: (g: PartGroup) => void; onRemove: () => void;
}) {
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [lib, setLib] = useState(false);
  const player = usePlayer();
  const addSong = (s: PartSong) => {
    if (g.songs.some(x => x.youtubeId === s.youtubeId)) { notify("Already in this group", { error: true }); return; }
    if (g.songs.length >= 30) { notify("Up to 30 songs in a group", { error: true }); return; }
    onChange({ ...g, songs: [...g.songs, { youtubeId: s.youtubeId, title: s.title, ...(s.channel ? { channel: s.channel } : {}) }] });
  };
  async function byLink() {
    if (!link.trim()) return;
    setBusy(true);
    try {
      const r = await apiFetch(`${API}/music/lookup?url=${encodeURIComponent(link.trim())}`);
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { notify((Array.isArray(d.message) ? d.message[0] : d.message) || "That link didn't work", { error: true }); return; }
      addSong(d); setLink("");
    } finally { setBusy(false); }
  }
  const mineSongs = g.songs.map(asSong);
  return (
    <div className="rounded-[12px] bg-[#FFFBF0] border border-[#F3E3BC] p-2.5 space-y-2">
      <p className="flex items-center gap-2 text-[13px] font-bold text-[#5C3D00]">
        <Star className="w-3.5 h-3.5 fill-current" /><span className="flex-1 min-w-0 truncate">{g.name}</span>
        <span className="text-[11.5px] font-semibold text-[#8A6A2E]">{g.songs.length} song{g.songs.length === 1 ? "" : "s"}{g.by ? ` · ${g.by}` : ""}</span>
        {editable && <button type="button" aria-label={`Remove the group ${g.name}`} onClick={onRemove} className="w-8 h-8 -my-1 rounded-full hover:bg-white flex items-center justify-center text-[#8A6A2E]"><X className="w-4 h-4" /></button>}
      </p>
      {g.songs.length > 0 && (
        <ul className="space-y-0.5">
          {mineSongs.map(x => (
            <SongRow key={x.youtubeId} s={x} queue={mineSongs} player={player} place="group" right={editable && (
              <button type="button" aria-label={`Take ${x.title} out`} onClick={() => { if (player.isOn(x.youtubeId)) player.stop(); onChange({ ...g, songs: g.songs.filter(y => y.youtubeId !== x.youtubeId) }); }}
                className="w-8 h-8 rounded-full hover:bg-white flex items-center justify-center text-[#C2304F] flex-shrink-0"><X className="w-4 h-4" /></button>
            )} />
          ))}
        </ul>
      )}
      {editable && (
        <>
          <div className="flex gap-1.5">
            <input value={link} onChange={e => setLink(e.target.value)} onKeyDown={e => { if (e.key === "Enter") byLink(); }}
              placeholder="Paste a YouTube link" aria-label={`Add a song to ${g.name}`}
              className="flex-1 min-w-0 h-9 px-3 rounded-[10px] bg-white text-[13px] text-[#17151F] border border-[#F3E3BC] outline-none focus:border-[#0B7F60]" />
            <button type="button" onClick={byLink} disabled={busy || !link.trim()} aria-label="Add song"
              className="w-9 h-9 rounded-full bg-[#0B7F60] text-white flex items-center justify-center disabled:opacity-40 flex-shrink-0">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            </button>
          </div>
          {loadLibrary && (
            <button type="button" aria-expanded={lib} onClick={() => { setLib(v => !v); if (!library) loadLibrary(); if (lib) player.stop(); }}
              className="text-[12.5px] font-semibold text-[#0A7259] inline-flex items-center gap-1">
              <ChevronDown className={cn("w-3.5 h-3.5", lib && "rotate-180")} />{lib ? "Hide my library" : "Pick from my library"}
            </button>
          )}
          {lib && <LibraryFolders library={library} source={source} player={player} has={id => g.songs.some(y => y.youtubeId === id)} onAdd={addSong} />}
        </>
      )}
    </div>
  );
}

type FolderDef = { id: string; name: string; songs: LibrarySong[]; kids?: FolderDef[]; total?: number };

/** The library, folder by folder (events with their parts, kinds of video, your tags); a search shows every match. */
function LibraryFolders({ library, source, player, has, onAdd }: {
  library: LibrarySong[] | null; source?: TagSource; player: PlayerApi; has: (id: string) => boolean; onAdd: (s: PartSong) => void;
}) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string[]>([]);
  const src = source ?? { events: [], videos: [], own: [] };
  const sections = useMemo(() => {
    const songs = library ?? [];
    const named = (list: MusicTag[], id: string) => list.find(t => t.id === id)?.name ?? id.replace(/_/g, " ").replace(/^./, c => c.toUpperCase());
    const ev: FolderDef[] = src.events.filter(t => !t.parent).map(t => {
      const kids = src.events.filter(k => k.parent === t.id);
      const ids = [t.id, ...kids.map(k => k.id)];
      const all = songs.filter(s => s.events.some(e => ids.includes(e)));
      const kidFolders = kids.map(k => ({ id: `ev-${k.id}`, name: k.name, songs: songs.filter(s => s.events.includes(k.id)) })).filter(f => f.songs.length);
      const own = songs.filter(s => s.events.includes(t.id) && !kids.some(k => s.events.includes(k.id)));
      return { id: `ev-${t.id}`, name: t.name, songs: kidFolders.length ? own : all, kids: kidFolders, total: all.length };
    }).filter(f => (f.total ?? 0) > 0).sort((a, b) => (b.total ?? 0) - (a.total ?? 0));
    // Tags on songs that are not in the catalog any more still make a folder.
    const known = new Set(src.events.map(t => t.id));
    const lost = [...new Set(songs.flatMap(s => s.events).filter(e => !known.has(e)))].map(id => ({ id: `ev-${id}`, name: named(src.events, id), songs: songs.filter(s => s.events.includes(id)) }));
    const vids: FolderDef[] = src.videos.map(t => ({ id: `vi-${t.id}`, name: t.name, songs: songs.filter(s => s.videos.includes(t.id)) })).filter(f => f.songs.length);
    const ownTags = [...new Set(songs.flatMap(s => s.tags))].sort((a, b) => a.localeCompare(b));
    const own: FolderDef[] = ownTags.map(t => ({ id: `ow-${t}`, name: t, songs: songs.filter(s => s.tags.includes(t)) }));
    const none = songs.filter(s => !s.events.length && !s.videos.length && !s.tags.length);
    return [
      { title: "Events", folders: [...ev, ...lost] },
      { title: "Kinds of video", folders: vids },
      { title: "Your tags", folders: own },
      ...(none.length ? [{ title: "Not tagged", folders: [{ id: "none", name: "Songs with no tag", songs: none }] }] : []),
    ].filter(x => x.folders.length);
  }, [library, src.events, src.videos]);

  if (library === null) return <p className="text-[12.5px] text-[#6B6680] p-2">Loading your library…</p>;
  if (!library.length) return <p className="text-[12.5px] text-[#6B6680] p-2">Your library is empty. Add songs in Music Library.</p>;
  const query = q.trim().toLowerCase();
  const found = query ? library.filter(x => x.title.toLowerCase().includes(query) || x.tags.some(t => t.toLowerCase().includes(query)) || (x.altNames ?? "").toLowerCase().includes(query)) : [];
  const toggle = (id: string, songs: LibrarySong[]) => setOpen(o => {
    if (o.includes(id)) { if (songs.some(s => player.isOn(s.youtubeId))) player.stop(); return o.filter(x => x !== id); }
    return [...o, id];
  });
  const list = (songs: LibrarySong[], place: string) => {
    const queue = songs.map(asSong);
    return (
      <ul className="space-y-0.5 pt-1">
        {queue.map(x => (
          <SongRow key={x.youtubeId} s={x} queue={queue} player={player} place={place} right={has(x.youtubeId)
            ? <span className="h-8 px-3 rounded-full bg-[#E6F4EC] text-[#1F8A5B] text-[12px] font-semibold inline-flex items-center flex-shrink-0">Added</span>
            : <button type="button" onClick={() => onAdd(x)} aria-label={`Add ${x.title}`} className="h-8 px-3 rounded-full bg-[#0B7F60] text-white text-[12px] font-semibold inline-flex items-center gap-1 flex-shrink-0"><Plus className="w-3.5 h-3.5" />Add</button>} />
        ))}
      </ul>
    );
  };
  const folder = (f: FolderDef, depth = 0): React.ReactNode => {
    const on = open.includes(f.id);
    const total = f.kids?.length ? new Set([...f.songs, ...f.kids.flatMap(k => k.songs)].map(s => s.id)).size : f.songs.length;
    return (
      <div key={f.id} className={cn("rounded-[10px]", depth ? "bg-[#F7FAF9]" : "bg-white border border-[#ECE6D4]")}>
        <button type="button" aria-expanded={on} onClick={() => toggle(f.id, [...f.songs, ...(f.kids ?? []).flatMap(k => k.songs)])}
          className="w-full flex items-center gap-2 px-2.5 min-h-[40px] text-left">
          <Folder className={cn("w-4 h-4 flex-shrink-0", on ? "text-[#0B7F60]" : "text-[#8A8599]")} fill={on ? "#CDE5DC" : "none"} />
          <span className={cn("flex-1 min-w-0 truncate text-[13px]", on ? "font-bold text-[#0A5C47]" : "font-semibold text-[#33303F]")}>{f.name}</span>
          <span className="text-[12px] tabular-nums text-[#8A8599]">{total}</span>
          <ChevronDown className={cn("w-4 h-4 text-[#8A8599] transition-transform", on && "rotate-180")} />
        </button>
        {on && (
          <div className="px-2 pb-2 space-y-1">
            {f.kids?.map(k => folder(k, depth + 1))}
            {f.songs.length > 0 && (f.kids?.length ? <><p className="text-[11.5px] font-semibold text-[#6B6680] px-1 pt-1">Other {f.name} songs</p>{list(f.songs, f.id)}</> : list(f.songs, f.id))}
          </div>
        )}
      </div>
    );
  };
  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#9893A8]" />
        <input value={q} onChange={e => setQ(e.target.value)} type="search" placeholder="Search your library" aria-label="Search your library"
          className="w-full h-9 pl-8 pr-3 rounded-[10px] bg-white text-[13px] border border-[#F3E3BC] outline-none focus:border-[#0B7F60] [&::-webkit-search-cancel-button]:hidden" />
      </div>
      {query ? (found.length ? <div className="rounded-[10px] bg-white border border-[#ECE6D4] px-1.5 pb-1.5">{list(found.slice(0, 60), "search")}</div>
        : <p className="text-[12.5px] text-[#6B6680] px-1">No song with that name. Paste its YouTube link above.</p>) : (
        <div className="max-h-[420px] overflow-y-auto space-y-2.5 pr-0.5">
          {sections.map(sec => (
            <div key={sec.title} className="space-y-1.5">
              <p className="text-[11.5px] font-bold text-[#8A6A2E] px-0.5">{sec.title}</p>
              {sec.folders.map(f => folder(f))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}


type FolderSong = MusicSong & { src?: string; skipped?: boolean };
const SHOW_FIRST = 8;

/**
 * The songs one folder gives the client for this part (Faisal 5-DEC-2026): play any of them on the spot; − takes a
 * song out of this part (the client won't be offered it here), + puts it back. Without `onSkip` it only lists.
 */
function FolderSongs({ bookingId, part, tag, name, skip = [], onSkip, onClose }: {
  bookingId: string; part?: string; tag: PartTag; name: string; skip?: string[]; onSkip?: (skip: string[]) => void; onClose: () => void;
}) {
  const [songs, setSongs] = useState<FolderSong[] | null>(null);
  const [all, setAll] = useState(false);
  const player = usePlayer();
  useEffect(() => {
    const q = new URLSearchParams({ ...(tag.event ? { event: tag.event } : {}), ...(tag.video ? { video: tag.video } : {}), ...(part ? { part } : {}) });
    let on = true;
    apiFetch(`${API}/music/booking/${bookingId}/folder?${q}`).then(r => (r.ok ? r.json() : null)).then(d => { if (on) setSongs(Array.isArray(d?.songs) ? d.songs : []); }).catch(() => on && setSongs([]));
    return () => { on = false; };
  }, [bookingId, part, tag.event, tag.video]);
  const out = new Set(skip);
  const list = songs ?? [];
  const kept = list.filter(x => !out.has(x.youtubeId));
  const taken = list.filter(x => out.has(x.youtubeId));
  const shown = all ? kept : kept.slice(0, SHOW_FIRST);
  const queue = shown.map(x => asSong(x));
  const src = (x: FolderSong) => (x.src === "picks" ? "StuPanel pick" : x.src === "community" ? "Popular in studios" : x.src === "clients" ? "From other clients" : "Your library");
  return (
    <div className="rounded-[16px] bg-white border border-[#CDE5DC] p-2.5 space-y-2 sp-fade-in">
      <div className="flex items-center gap-2 px-1">
        <Folder className="w-4 h-4 text-[#0B7F60]" fill="#CDE5DC" />
        <p className="flex-1 min-w-0 text-[13.5px] font-bold text-[#17151F] truncate">{name}</p>
        <span className="text-[12px] text-[#6B6680] tabular-nums">{songs ? `${kept.length} song${kept.length === 1 ? "" : "s"}${taken.length ? ` · ${taken.length} taken out` : ""}` : "…"}</span>
        <button type="button" onClick={() => { player.stop(); onClose(); }} aria-label="Close the folder" className="w-8 h-8 rounded-full hover:bg-[#F4F7F6] flex items-center justify-center text-[#6B6680]"><X className="w-4 h-4" /></button>
      </div>
      {onSkip && <p className="text-[12px] text-[#6B6680] px-1">Tap a song to listen. <b className="text-[#33303F]">−</b> takes it out for this video, <b className="text-[#33303F]">+</b> puts it back.</p>}
      {songs === null ? <p className="text-[12.5px] text-[#6B6680] p-2 inline-flex items-center gap-2"><Loader2 className="w-3.5 h-3.5 animate-spin" />Loading songs…</p>
        : !list.length ? <p className="text-[12.5px] text-[#6B6680] p-2">No songs in this folder yet.</p> : (
        <>
          <ul className="space-y-0.5">
            {queue.map(x => (
              <SongRow key={x.youtubeId} s={x} queue={queue} player={player} place="folder" right={(
                <span className="flex items-center gap-1.5 flex-shrink-0">
                  <span className="hidden sm:inline text-[11.5px] text-[#8A8599]">{src(shown.find(y => y.youtubeId === x.youtubeId)!)}</span>
                  {onSkip && (
                    <button type="button" aria-label={`Take ${x.title} out for this video`} title="Take out for this video"
                      onClick={() => { if (player.isOn(x.youtubeId)) player.stop(); onSkip([...skip, x.youtubeId]); }}
                      className="w-8 h-8 rounded-full bg-[#FDECEF] text-[#C2304F] flex items-center justify-center"><Minus className="w-4 h-4" /></button>
                  )}
                </span>
              )} />
            ))}
          </ul>
          {kept.length > SHOW_FIRST && (
            <button type="button" onClick={() => setAll(v => !v)} className="w-full h-9 rounded-full text-[12.5px] font-semibold text-[#0A7259] hover:bg-[#F2FAF7] inline-flex items-center justify-center gap-1">
              {all ? "Show less" : `See all ${kept.length}`}<ChevronDown className={cn("w-3.5 h-3.5", all && "rotate-180")} />
            </button>
          )}
          {onSkip && taken.length > 0 && (
            <div className="rounded-[12px] bg-[#F7F6FA] p-2">
              <p className="text-[11.5px] font-semibold text-[#6B6680] px-1 mb-1">Taken out for this video</p>
              <ul className="space-y-0.5">
                {taken.map(x => (
                  <li key={x.youtubeId} className="flex items-center gap-2 p-1 opacity-70">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={x.thumb || ytThumb(x.youtubeId)} alt="" className="w-10 h-7 rounded-[5px] object-cover flex-shrink-0 grayscale" loading="lazy" />
                    <span className="flex-1 min-w-0 text-[12.5px] text-[#4A4658] truncate line-through">{x.title}</span>
                    <button type="button" aria-label={`Put ${x.title} back`} title="Put back" onClick={() => onSkip(skip.filter(y => y !== x.youtubeId))}
                      className="w-8 h-8 rounded-full bg-[#E3F4EE] text-[#0A5C47] flex items-center justify-center flex-shrink-0"><Plus className="w-4 h-4" /></button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}
