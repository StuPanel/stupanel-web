/**
 * One video or photo set an editor sends (Faisal 25-NOV-2026); same rules as stupanel-api bookings/work-items.ts.
 * Key: "<type>" or "<type>|<day or name>". Versions of one video share the key. Old work has no key: its type.
 */
export const WORK_LABEL: Record<string, string> = {
  highlight_video: "Highlight video", full_video: "Full video", teaser: "Teaser", reel: "Reel",
  photo_delivery: "Photos", album: "Album", other: "Other",
};
export const VIDEO_KINDS = ["highlight_video", "full_video", "teaser", "reel", "other"];
export const PHOTO_KINDS = ["photo_delivery", "album", "other"];

export const cleanSlot = (v: string) => v.replace(/[|\\/]+/g, "-").replace(/\s+/g, " ").trim().slice(0, 80);
export const typeOf = (key: string) => key.split("|")[0];
export const slotOf = (key: string) => (key.includes("|") ? key.slice(key.indexOf("|") + 1) : "");
export const makeKey = (type: string, slot?: string) => { const s = cleanSlot(slot ?? ""); return s ? `${type}|${s}` : type; };
export const keyOf = (s: { itemKey?: string | null; deliverableType: string }) => s.itemKey || s.deliverableType;
export function titleOf(key: string, title?: string | null) {
  if (title?.trim()) return title.trim();
  const t = WORK_LABEL[typeOf(key)] ?? typeOf(key);
  const s = slotOf(key);
  if (!s) return t;
  // A name that already says what it is ("Holud full video"), or an "Other" one, stands alone.
  if (typeOf(key) === "other" || s.toLowerCase().includes(t.toLowerCase().split(" ")[0])) return s;
  return `${s} — ${t}`;
}
/** "Holud Trailer.mp4" → "Holud Trailer" */
export const nameFromFile = (n: string) => cleanSlot(n.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[_]+/g, " "));

/**
 * The program's video list (Faisal 5-DEC-2026), same rules as stupanel-api bookings/program-videos.ts:
 * a day and a name ("Holud" + "Trailer" → "Holud Trailer"); the kind comes from the name when editors know it.
 */
/** `own`: the studio wrote it on the list; otherwise an older plan item (programs planned before the list). */
export type ProgramVideo = { key: string; day: string; name: string; label: string; own?: boolean };
const KIND_WORDS: [RegExp, string][] = [
  [/\b(full[\s-]*(film|video|movie)|documentary|traditional)\b|ফুল/i, "full_video"],
  [/\bhighlights?\b|হাইলাইট/i, "highlight_video"],
  [/\bteaser\b|টিজার/i, "teaser"],
  [/\breels?\b|রিল/i, "reel"],
  [/\bphotos?\b|ছবি/i, "photo_delivery"],
  [/\balbum\b|অ্যালবাম/i, "album"],
];
export function videoLabel(day: string, name: string) {
  const d = cleanSlot(day), n = cleanSlot(name);
  if (!d) return n;
  if (!n) return d;
  // A day at two places ("Holud · Bride's side"): the side goes at the end, "Holud Trailer (Bride)" (same rule as the server).
  const side = /^(.+?) · (Bride|Groom)'s side$/.exec(d);
  if (side) {
    const core = n.toLowerCase().startsWith(side[1].toLowerCase()) ? n : `${side[1]} ${n}`;
    return cleanSlot(/\((bride|groom)\)$/i.test(core) ? core : `${core} (${side[2]})`);
  }
  return n.toLowerCase().startsWith(d.toLowerCase()) ? n : cleanSlot(`${d} ${n}`);
}
export function videoKey(day: string, name: string, as?: "photo") {
  // Added on the Photos list: an album stays an album, anything else is photos (same rule as the server).
  const kind = as === "photo" ? (/\balbum\b|অ্যালবাম/i.test(name) ? "album" : "photo_delivery")
    : KIND_WORDS.find(([re]) => re.test(name))?.[1] ?? "other";
  return makeKey(kind, videoLabel(day, name));
}
/** Names the studio picks from most often. */
export const QUICK_VIDEOS = ["Full film", "Trailer", "Teaser", "Highlight", "Reel", "Outdoor"];
/** Photo work, listed apart and ticked by photo editors (Faisal 5-DEC-2026). */
export const QUICK_PHOTOS = ["Photos", "Edited photos", "Couple portraits", "Family photos", "Album"];
export const isPhotoKey = (key: string) => ["photo_delivery", "album"].includes(key.split("|")[0]);
