/** Music selection — shapes shared by the studio, the client portal and the editor. */
/** A part of a program that needs music: a day and/or a kind of video ("Holud · Trailer"). */
export type MusicPart = { key: string; label: string; kind: "day" | "video" | "custom"; event?: string; video?: string; /** Kind of wedding (sanatani, muslim): songs only for another kind are not suggested */ scope?: string;
  /** Made from the program's video with this key (Editing tab). */ vkey?: string;
  /** Songs the client may choose for this video (0 = no limit); none = the selection's number. */ max?: number;
  /** Song folders: an event and/or a kind of video, or the studio's own tag id ("cake_cutting"). */ tags?: PartTag[];
  /** Songs picked by hand, shown to the client first. */ groups?: PartGroup[];
  /** An editor's name when an editor added this music-only part. */ by?: string;
  /** A video part the studio hid from the client. */ off?: boolean;
  /** Songs the studio took out of this part's folders (YouTube ids). */ skip?: string[] };
export type PartTag = { event?: string; video?: string };
export type PartSong = { youtubeId: string; title: string; channel?: string };
export type PartGroup = { id: string; name: string; songs: PartSong[]; by?: string };
/** What the client gets per part: hand-picked groups first, then a group per tag. */
export type ClientGroup = { id: string; name: string; kind: "picked" | "tag"; by?: string; songs: (MusicSong & { src?: "picks" | "community" | "clients" })[] };
export const ytThumb = (id: string) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
/** A tag's id from a name the studio typed ("Cake cutting" → "cake_cutting"); empty when no Latin letters. */
export const tagIdOf = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40);
/** A part tag's name: the event and the kind of video, or the studio's own tag in plain words. */
export function partTagName(t: PartTag, cat: { events: MusicTag[]; videos: MusicTag[] }) {
  return [t.event ? tagName(cat.events, t.event) : "", t.video ? tagName(cat.videos, t.video) : ""].filter(Boolean).join(" · ");
}
export type MusicSong = { youtubeId: string; title: string; channel?: string; thumb: string; url: string; /** Music only, no singing */ instrumental?: boolean };
export type MusicPick = MusicSong & { note?: string; from: "studio" | "client"; /** Written by the client as a name only, no link: `youtubeId` is a stand-in, `url` looks for it on YouTube */ byName?: true };
export type MusicSuggestion = MusicSong & { parts: string[] };
export type MusicCounts = { total: number; filled: number; parts: number; empty: string[] };

export type MusicSelection = {
  status: "open" | "submitted" | "off";
  parts: MusicPart[];
  perPart: number;
  suggestions: MusicSuggestion[];
  picks: Record<string, MusicPick[]>;
  counts: MusicCounts;
  clientNote: string | null;
  submittedAt: string | null;
  reopenRequestedAt: string | null;
  reopenReason: string | null;
  /** "Use each song only once" (27-DEC-2026): a song chosen for one video cannot be chosen for another. */
  songOnce?: boolean;
  /** For the studio: songs that are in more than one video now. */
  repeats?: { youtubeId: string; title: string; parts: { key: string; label: string }[] }[];
};

/** A song in the studio's library. `tags` are the studio's own (private) tags; the rest are shared tag ids. */
export type LibrarySong = MusicSong & {
  id: string; tags: string[]; usedCount: number;
  events: string[]; videos: string[]; moods: string[]; language: string | null;
  altNames: string | null; shared: boolean;
};
/** A song from outside the studio's library: a StuPanel pick, a community song, or one its clients brought. */
export type OutsideSong = MusicSong & {
  events: string[]; videos: string[]; moods: string[]; language: string | null; altNames?: string | null;
  /** StuPanel picks: what the song is like — how fast, who sings, the year and its era ("2010s", "classic") */
  tempo?: string | null; vocals?: string | null; year?: number | null; era?: string | null;
  /** In "New & Trending": why the song is there */
  why?: "pinned" | "studios" | "added" | "year";
  studios?: number; chosen?: number; times?: number;
  /** already in the studio's own library */
  mine: boolean;
};
export type MusicSourceMode = "off" | "me" | "clients";
export type MusicSettings = { picks: MusicSourceMode; community: MusicSourceMode; fromClients: MusicSourceMode; share: boolean; outsideLimit: number; hiddenCount?: number };
export type OutsideMusic = {
  settings: MusicSettings; country: string;
  picks: OutsideSong[]; community: { country: OutsideSong[]; world: OutsideSong[] }; fromClients: OutsideSong[];
  /** "New & Trending": what StuPanel pinned or studios used lately, and what was just added or came out lately */
  fresh?: { trending: OutsideSong[]; new: OutsideSong[] };
  /** Songs the studio hid, newest first (anyone who can hide one can bring it back). */
  hiddenSongs?: OutsideSong[];
};

/** One shared tag; `also` = other names for it (any language); `more` = not usual in this studio's country. */
export type MusicTag = { id: string; name: string; also: string[]; more: boolean; /** Event tags only: the event this one sits under (a ritual of a Sanatani wedding) */ parent?: string; /** A shot only: the block it is listed in (setting, portraits, entries, rituals, moments…) */ group?: string;
  /** An event type only: one of a wedding's events, or any other event */ section?: "wedding" | "other";
  /** Older tags that are out of the list now; a song that has one of them counts for this tag too ("Wedding" for Muslim wedding) */ takes?: string[] };
export type TagCatalog = { events: MusicTag[]; videos: MusicTag[]; moods: MusicTag[]; languages: MusicTag[]; own: string[]; /** The blocks an event type's shots are listed in, in order */ groups?: { id: string; name: string }[] };
/** The blocks of shots, in order: [id, name]. The server sends them; the five below are for an older answer. */
export const shotBlocks = (cat: TagCatalog): [string, string][] => (cat.groups?.length ? cat.groups.map(g => [g.id, g.name] as [string, string])
  : [["setting", "Setting"], ["portraits", "Portraits"], ["entries", "Entries"], ["rituals", "Rituals"], ["moments", "Moments"]]);
/** A shot's block; one the page does not know is listed with the rituals. */
export const blockOf = (blocks: [string, string][], t: MusicTag) => (t.group && blocks.some(b => b[0] === t.group) ? t.group : "rituals");
/** The heading an event type sits under in a picker: a wedding's events, other events, and last the ones not usual in the studio's country. */
export const eventHead = (t: MusicTag | undefined) => (!t?.section ? "" : t.more ? "More events" : t.section === "wedding" ? "Wedding events" : "Other events");
/** The song has this tag, or an older tag that counts for it. */
export const hasEvent = (events: string[], t: MusicTag | undefined) => !!t && (events.includes(t.id) || (t.takes ?? []).some(x => events.includes(x)));
/** The same short name the server makes for a day ("Gaye Holud" → "gaye-holud"), used in a part's key. */
export const partSlug = (name: string) => name.toLowerCase().replace(/[^a-z0-9\u0980-\u09ff]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
/** What a song is like, apart from where it fits: the library's "tempo", "voice" and "era" filters. */
export const TEMPOS = [{ id: "slow", name: "Slow" }, { id: "mid", name: "Medium" }, { id: "fast", name: "Fast" }];
export const VOCALS = [{ id: "female", name: "Female voice" }, { id: "male", name: "Male voice" }, { id: "duet", name: "Duet" }, { id: "group", name: "Group" }];
export const eraName = (era: string) => (era === "classic" ? "Before 2000" : era);
/** The eras the songs have, newest first. */
export function erasOf(songs: { era?: string | null }[]) {
  const ids = [...new Set(songs.map(s => s.era).filter((e): e is string => !!e))];
  return ids.sort((a, b) => (a === "classic" ? 1 : b === "classic" ? -1 : b.localeCompare(a))).map(id => ({ id, name: eraName(id) }));
}
/** A filter on a song fact is offered only when at least a quarter of the list has that fact: otherwise it would hide most songs for no reason. */
export const factKnown = <T,>(songs: T[], has: (s: T) => boolean) => songs.length > 0 && songs.filter(has).length * 4 >= songs.length;

export const EMPTY_CATALOG: TagCatalog = { events: [], videos: [], moods: [], languages: [], own: [] };
/** A tag's name. A tag that is hidden now (so not in the list) is still on old songs: its id is shown as plain words. */
export const tagName = (list: MusicTag[], id: string) => list.find(t => t.id === id)?.name ?? id.replace(/_/g, " ").replace(/^./, c => c.toUpperCase());

/** The 11-character video id in a pasted YouTube link (or null). */
export function youtubeIdOf(input: string): string | null {
  const raw = input.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(raw)) return raw;
  const m = /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/|v\/))([A-Za-z0-9_-]{11})/.exec(raw);
  return m ? m[1] : null;
}

/**
 * Several songs typed into the one "Add your own song" box (Faisal 9-DEC-2026): split on new lines, commas,
 * semicolons, " / ", "|" and bullets, and around every YouTube link, with "1." / "2)" / "-" numbering taken off.
 * Fewer than two parts: [] (it is one song).
 */
export function splitSongs(text: string): string[] {
  const LINK = /(https?:\/\/)?(www\.|m\.)?(youtube\.com|youtu\.be)\/\S+/gi;
  let raw = text ?? "";
  // Two links or more: each is its own song. One link with words around it is one song (its name and its link).
  if ((raw.match(LINK) ?? []).length >= 2) raw = raw.replace(LINK, m => `\n${m}\n`);
  // A one-line box turns a pasted list into one line: "1. A 2. B" → a new line before each number.
  raw = raw.replace(/\s(?=\d{1,2}\s*[.)]\s)/g, "\n");
  const parts = raw
    .split(/\r?\n|[;|•،]|,/)
    .map(x => x.replace(/^\s*(?:\d{1,2}\s*[.)\-:]|[-*–—])\s*/, "").replace(/\s+/g, " ").trim())
    .filter(x => x.length >= 2);
  return parts.length >= 2 ? parts.slice(0, 30) : [];
}

// ─── Search ──────────────────────────────────────────────────────────────────

/** Lower case, no accents or punctuation, single spaces: "Tum-Hi  HO!" → "tum hi ho". */
export const plainText = (s: string) =>
  (s ?? "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").replace(/\s+/g, " ").trim();

/** Are two words the same but for a small typing mistake? (1 slip in a short word, 2 in a long one) */
function nearly(a: string, b: string) {
  if (a === b) return true;
  const max = a.length <= 3 ? 0 : a.length <= 6 ? 1 : 2;
  if (!max || Math.abs(a.length - b.length) > max) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let low = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
        i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1] ? prev[j - 1] : 99); // two letters swapped
      cur.push(v); if (v < low) low = v;
    }
    if (low > max) return false;
    prev = cur;
  }
  return prev[b.length] <= max;
}

/** How well one typed word matches a text: 0 = not at all. Starts-with beats inside beats "nearly". */
function wordScore(token: string, text: string, words: string[], squashed: string) {
  if (!text) return 0;
  if (text.startsWith(token)) return 100;
  if (words.some(w => w.startsWith(token))) return 80;
  if (text.includes(token)) return 60;
  if (squashed.includes(token)) return 55; // "tumhiho" finds "tum hi ho"
  if (words.some(w => nearly(token, w) || (w.length > token.length + 1 && nearly(token, w.slice(0, token.length))))) return 40;
  return 0;
}

export type SongHit<T> = { song: T; score: number };
type Searchable = { youtubeId: string; title: string; channel?: string; altNames?: string | null; usedCount?: number;
  events?: string[]; videos?: string[]; moods?: string[]; language?: string | null; tags?: string[] };

/**
 * Find songs by what the person typed: the song's name (any part of it), its other names, the artist
 * or channel, a tag or any other name of a tag ("haldi", "হলুদ" → Holud), mood, language — or a pasted
 * YouTube link. Every typed word must be found somewhere; small spelling mistakes are forgiven.
 * Best first: name starts with it, name contains it, artist, tag; ties go to the song chosen more often.
 */
export function searchSongs<T extends Searchable>(songs: T[], query: string, cat: TagCatalog): SongHit<T>[] {
  const link = youtubeIdOf(query);
  if (link) return songs.filter(s => s.youtubeId === link).map(song => ({ song, score: 1000 }));
  const whole = plainText(query);
  if (!whole) return songs.map(song => ({ song, score: 0 }));
  const tokens = whole.split(" ");
  const names = (list: MusicTag[], ids: string[] | undefined) => (ids ?? []).flatMap(id => { const t = list.find(x => x.id === id); return t ? [t.name, ...t.also] : []; });
  const out: SongHit<T>[] = [];
  for (const song of songs) {
    const title = plainText(song.title), alt = plainText(song.altNames ?? ""), artist = plainText(song.channel ?? "");
    const tagWords = [...names(cat.events, song.events), ...names(cat.videos, song.videos), ...names(cat.moods, song.moods),
      ...names(cat.languages, song.language ? [song.language] : []), ...(song.tags ?? [])].map(plainText).filter(Boolean);
    const f = {
      title: [title, title.split(" "), title.replace(/ /g, "")] as const,
      alt: [alt, alt.split(" "), alt.replace(/ /g, "")] as const,
      artist: [artist, artist.split(" "), artist.replace(/ /g, "")] as const,
    };
    let total = 0, ok = true;
    for (const t of tokens) {
      const inTitle = wordScore(t, ...f.title), inAlt = wordScore(t, ...f.alt) * 0.9, inArtist = wordScore(t, ...f.artist) * 0.5;
      let inTag = 0;
      for (const w of tagWords) { const v = wordScore(t, w, w.split(" "), w.replace(/ /g, "")) * 0.45; if (v > inTag) inTag = v; }
      const best = Math.max(inTitle, inAlt, inArtist, inTag);
      if (!best) { ok = false; break; }
      total += best;
    }
    if (!ok) continue;
    // The whole phrase at the start of the name is the best match of all.
    if (title.startsWith(whole)) total += 60; else if (title.includes(whole)) total += 25;
    out.push({ song, score: total / tokens.length + Math.min(song.usedCount ?? 0, 50) / 100 });
  }
  return out.sort((a, b) => b.score - a.score);
}

/** The song's name cut into pieces, marking the bits that match what was typed (for bold in the list). */
export function markMatch(title: string, query: string): { text: string; hit: boolean }[] {
  const tokens = plainText(query).split(" ").filter(t => t.length > 1);
  if (!tokens.length) return [{ text: title, hit: false }];
  const lower = title.toLowerCase();
  const marks = new Array(title.length).fill(false);
  for (const t of tokens) {
    let i = lower.indexOf(t);
    while (i >= 0) {
      // A short word only counts at the start of a word ("hi" in "Hi Ho", not inside "Aashiqui").
      const atStart = i === 0 || !/[\p{L}\p{N}]/u.test(lower[i - 1]);
      if (t.length >= 4 || atStart) for (let k = i; k < i + t.length; k++) marks[k] = true;
      i = lower.indexOf(t, i + t.length);
    }
  }
  const out: { text: string; hit: boolean }[] = [];
  for (let i = 0; i < title.length; i++) {
    const last = out[out.length - 1];
    if (last && last.hit === marks[i]) last.text += title[i]; else out.push({ text: title[i], hit: marks[i] });
  }
  return out;
}

/** What the client portal gets for one program. */
export type ClientMusic = Omit<MusicSelection, "suggestions"> & {
  /** The key: the program's id, or a client-only selection's own id (then `clientOnly`; Faisal 6-DEC-2026) */
  bookingId: string; program: string; eventDate: string | null; clientOnly?: boolean;
  /** `src`: where a suggestion comes from when it is not the studio's own — StuPanel picks, other studios, other clients. */
  ideas: Record<string, (MusicSong & { pick: boolean; src?: "picks" | "community" | "clients" })[]>;
  /** Per part: hand-picked groups, then one per tag (servers from 5-DEC-2026). */
  groups?: Record<string, ClientGroup[]>;
  /** Another upload of a song → the one it stands for: two uploads count as one song. */
  same?: Record<string, string>;
};
/** What makes two choices the same song: the name for one written by name, else the video (or the one it stands for). */
export const songKeyOf = (s: { youtubeId: string; title: string; byName?: boolean }, same: Record<string, string> = {}) =>
  s.byName ? `n:${s.title.trim().toLowerCase().replace(/\s+/g, " ")}` : same[s.youtubeId] ?? s.youtubeId;

export const embedUrl = (id: string) => `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`;

/** The list as plain text — to paste to an editor on WhatsApp. */
export function musicAsText(program: string, parts: MusicPart[], picks: Record<string, MusicPick[]>, note?: string | null) {
  const lines = [`🎵 Music — ${program}`];
  for (const p of parts) {
    const list = picks[p.key] ?? [];
    lines.push("", `▸ ${p.label}`);
    if (!list.length) lines.push("   (no song chosen)");
    list.forEach((s, i) => lines.push(`   ${i + 1}. ${s.title}${s.note ? ` — ${s.note}` : ""}`, `      ${s.url}`));
  }
  if (note) lines.push("", `Note: ${note}`);
  return lines.join("\n");
}

/** How many songs the client may choose for a video: its own number, else the selection's (0 = no limit). */
export const limitOf = (part: { max?: number } | undefined, perPart: number) => (part?.max === undefined ? perPart : part.max);

// ─── Ready notes for a chosen song (Faisal 7-DEC-2026) ───────────────────────

/** Notes a client can put on a song with one tap. The first four say how much they want it: only one of them at a time. */
export const NOTE_TAGS: { text: string; one?: boolean }[] = [
  { text: "Must use this song", one: true }, { text: "My first choice", one: true }, { text: "Use if it fits", one: true }, { text: "Backup song", one: true },
  { text: "Use the best part only" }, { text: "Only the music, no singing" }, { text: "Use at the start of the video" }, { text: "Use at the end of the video" },
];
const NOTE_SEP = " · ";
export const NOTE_MAX = 200;
/** A song's note split into the ready notes ticked and the client's own words. */
export function splitNote(note: string | undefined | null): { tags: string[]; text: string } {
  const bits = (note ?? "").split(NOTE_SEP);
  const tags: string[] = [];
  while (bits.length && NOTE_TAGS.some(t => t.text === bits[0].trim()) && !tags.includes(bits[0].trim())) tags.push((bits.shift() as string).trim());
  return { tags, text: bits.join(NOTE_SEP) };
}
/** The ready notes first, then the client's own words; never longer than a note may be. */
export function joinNote(tags: string[], text: string): string {
  const head = NOTE_TAGS.map(t => t.text).filter(t => tags.includes(t)).join(NOTE_SEP);
  const own = text.replace(/\s+/g, " ").trimStart();
  return [head, own].filter(Boolean).join(NOTE_SEP).slice(0, NOTE_MAX);
}
/** Tick or untick a ready note. A "how much I want it" note takes the place of the other one. */
export function toggleNoteTag(note: string | undefined | null, tag: string): string {
  const { tags, text } = splitNote(note);
  const def = NOTE_TAGS.find(t => t.text === tag);
  if (!def) return note ?? "";
  const next = tags.includes(tag) ? tags.filter(t => t !== tag) : [...tags.filter(t => !(def.one && NOTE_TAGS.find(x => x.text === t)?.one)), tag];
  return joinNote(next, text);
}
