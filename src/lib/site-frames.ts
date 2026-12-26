/**
 * The frames a website photo is shown in, and where it was placed in each (Adjust).
 *
 * One photo can be shown in frames of different shapes: an album is a tall card in one layout, a wide one in another,
 * and often has another shape on a phone. A placing is saved for each SHAPE ("album:<id>:m"), so what the studio sees in
 * Adjust is what visitors see, and changing the layout brings back the placing made for that shape.
 * The key without a shape ("album:<id>") is from before 26-DEC-2026: it is used where no shape of its own was placed.
 *
 * The numbers were measured on the real website: 8 looks, every layout, 390–1920 px wide, 1–9 albums, 1–6 packages.
 * A new layout or look: add its frames here (the site asks this file which placing to use, the editor which to show).
 */
import type { SiteCrop } from "@/components/site/site-view";

/** s very tall, t tall, q about square, m 4:3 to 3:2, w 16:9, x wider. */
export type Shape = "s" | "t" | "q" | "m" | "w" | "x";
const ORDER: Shape[] = ["s", "t", "q", "m", "w", "x"];
export const shapeOf = (ratio: number): Shape => (ratio < 0.7 ? "s" : ratio < 0.95 ? "t" : ratio < 1.16 ? "q" : ratio < 1.66 ? "m" : ratio < 2 ? "w" : "x");

/** A frame's width / height on a computer and on a phone. `small`: the phone shape starts at 640 px, not at 860. `whole`: computers show the whole photo, nothing is cut. */
export type Frame = { c: number; p: number; small?: boolean; whole?: boolean };
const same = (r: number): Frame => ({ c: r, p: r });

type Crops = Record<string, SiteCrop> | undefined;
const CENTRE: SiteCrop = { x: 50, y: 50, z: 1 };

/** The key of the placing used for a photo in a frame of this shape: its own, else the old one for all shapes, else the nearest shape's. */
export function placeKey(crops: Crops, base: string, ratio: number, old?: string): string | undefined {
  if (!crops) return undefined;
  const shape = shapeOf(ratio), at = ORDER.indexOf(shape);
  const near = [...ORDER].sort((a, b) => Math.abs(ORDER.indexOf(a) - at) - Math.abs(ORDER.indexOf(b) - at));
  return [`${base}:${shape}`, base, ...(old ? [old] : []), ...near.map(s => `${base}:${s}`)].find(k => crops[k]);
}
export const placeOf = (crops: Crops, base: string, ratio: number, old?: string): SiteCrop | undefined => { const k = placeKey(crops, base, ratio, old); return k ? crops?.[k] : undefined; };

/** One photo's placing on computers and phones. */
export type Fit = { c?: SiteCrop; p?: SiteCrop; small?: boolean };
export const fitOf = (crops: Crops, base: string, f: Frame, old?: string): Fit => ({ c: f.whole ? undefined : placeOf(crops, base, f.c, old), p: placeOf(crops, base, f.p, old), small: f.small });

/** Every key of a photo's place, old and new. */
export const placeKeys = (crops: Crops, base: string) => Object.keys(crops ?? {}).filter(k => k === base || (k.startsWith(`${base}:`) && k.length === base.length + 2));
export function withoutPlaces(crops: Record<string, SiteCrop>, ...bases: string[]) {
  const next = { ...crops };
  for (const b of bases) for (const k of placeKeys(crops, b)) delete next[k];
  return next;
}

// ── The frames of each kind of photo ──

/** Which card an album gets in "Two in a row" and "Big and small": its class in site.css. */
export function albumPlace(kind: string, i: number, n: number): string | undefined {
  if (kind === "grid") return n % 2 && i === n - 1 && n > 1 ? "a-x" : "a-w";
  if (kind !== "mix") return undefined;
  // Four at a time: a big one, two small ones and a wide one; what is left at the end fills its row.
  const at = i % 4, left = n - (i - at);
  if (left >= 4) return ["a-b", "a-s", "a-s", "a-w"][at];
  return left === 3 ? ["a-b", "a-w a-3", "a-w a-3"][at] : left === 2 ? "a-w a-2" : "a-x";
}
/** An album's card. `rows`: Gallery White's Portfolio page, all the same size. */
export function albumFrame(kind: string, i: number, n: number, rows?: boolean): Frame {
  if (kind === "mosaic") {
    if (rows) return same(1.5);
    if (i % 5) return same(1.5);
    // The big one of a group of five is as high as the small ones beside it.
    const g = Math.min(5, n - i);
    return { c: g === 1 ? 2.33 : g < 4 ? 2.6 : 1.33, p: 1.5 };
  }
  if (kind === "grid") return albumPlace(kind, i, n) === "a-x" ? { c: 2.33, p: 1.5 } : same(1.5);
  if (kind === "mix") {
    const place = albumPlace(kind, i, n);
    return place === "a-b" ? { c: 0.88, p: 1.5 } : place === "a-s" ? { c: 0.88, p: 0.8 } : place === "a-w" ? { c: 1.82, p: 1.5 } : place === "a-x" ? { c: 1.8, p: 1.5 } : { c: 1.82, p: 0.8 };
  }
  return same(0.8);
}

/** The first screen's photos, in each layout. */
export const HERO_FRAME: Record<string, Frame> = { frame: { c: 1.5, p: 0.8 }, full: { c: 1.6, p: 0.52 }, slides: { c: 1.6, p: 1.33 }, split: { c: 0.91, p: 0.92 }, mid: { c: 2.1, p: 0.87 } };
/** `flip`: the layout the other way round ("Words in the middle" with the photo first is a little lower). */
export const heroFrame = (hero: string, flip?: boolean): Frame => (hero === "mid" && flip ? { c: 2.6, p: 0.92 } : HERO_FRAME[hero] ?? HERO_FRAME.frame);

export const aboutFrame = (theme: string): Frame => (theme === "mono" ? { c: 3.23, p: 1.62 } : same(0.87));
export const FILM_FRAME = same(16 / 9);

export const storyFrame = (theme: string, where: "home" | "list" | "page", i = 0): Frame =>
  same(where === "page" ? 16 / 9 : theme === "mono" ? 1.74 : where === "list" ? 4 / 3 : theme === "cream" ? (i ? 1 : 1.18) : i ? 4 / 3 : 1.5);

/** The package cards of the two newest looks are those of the look nearest to them. */
const CARDS_OF: Record<string, string> = { heritage: "gold", holud: "cream" };
export const cardsOf = (theme?: string) => CARDS_OF[theme ?? ""] ?? (theme || "signature");
export function offerFrame(theme: string, i: number, n: number): Frame {
  const k = cardsOf(theme);
  if (k === "signature") return n === 1 ? { c: 2.33, p: 0.87, small: true } : n === 2 || n === 4 ? same(1.11) : { c: 0.73, p: 0.87, small: true };
  if (k === "dark") return i === 0 && n !== 2 ? { c: 2.47, p: 1.18, small: true } : i === 0 ? same(1.78) : { c: 1.78, p: 1.18, small: true };
  if (k === "editorial") return i === 0 && n !== 2 ? same(1.33) : same(0.8);
  if (k === "mono") return n === 1 ? same(1.4) : n % 2 && i === n - 1 ? { c: 0.8, p: 1.33, small: true } : same(0.8);
  return same(1.5);
}
/** The big photo on a package's own page; `shots` = how many photos the page shows. */
export function offerPageFrame(theme: string, shots: number): Frame {
  const k = cardsOf(theme);
  if (k === "signature" || k === "dark") return { c: 1.89, p: 0.59 };
  if (k === "mono") return { ...same(0.8), whole: true };
  return { c: shots === 1 ? 1.97 : 1.46, p: 0.8 };
}

// ── For the Adjust window ──

/** A place on the website, as the studio knows it ("Home", "Portfolio page"). */
export type Spot = Frame & { where: string; /** Only computers (phones have photos of their own) */ only?: "c" | "p"; /** Rounded top, as on the site */ arch?: boolean };
export type View = { shape: Shape; ratio: number; label: string; note: string; arch?: boolean };

/** The different shapes a photo has on the website, each with a name and where it shows. `photo`: its own width / height. */
export function viewsOf(spots: Spot[], photo: number): View[] {
  const got = new Map<Shape, { r: number[]; at: { where: string; d: "c" | "p" }[]; arch: boolean }>();
  for (const s of spots) for (const d of ["c", "p"] as const) {
    if ((s.only && s.only !== d) || (s.whole && d === "c")) continue;
    const k = shapeOf(s[d]), g = got.get(k) ?? { r: [], at: [], arch: !!s.arch };
    g.r.push(s[d]); g.arch = g.arch && !!s.arch;
    if (!g.at.some(x => x.where === s.where && x.d === d)) g.at.push({ where: s.where, d });
    got.set(k, g);
  }
  const list = [...got.entries()], wheres = [...new Set(spots.map(s => s.where))];
  const name = { c: "Computer", p: "Phone" };
  /** Each shape belongs to one device: the device is its whole name. */
  const plain = list.length === 2 && list.every(([, g]) => new Set(g.at.map(a => a.d)).size === 1) && list[0][1].at[0].d !== list[1][1].at[0].d;
  const and = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(", ")} and ${l[l.length - 1]}` : l[0]);
  return list.map(([shape, g]) => {
    /** Each place with the one device it has this shape on; none = on both. */
    const parts = wheres.flatMap(w => {
      const ds = g.at.filter(a => a.where === w).map(a => a.d);
      return !ds.length ? [] : [{ w, d: ds.length === 2 ? undefined : ds[0] }];
    });
    const d = parts[0].d, one = d && parts.every(x => x.d === d) ? d : undefined, places = parts.map(x => x.w);
    const label = plain ? name[g.at[0].d] : one ? (parts.length > 1 ? `${name[one]}: ${places.join(" + ")}` : `${places[0]} (${name[one].toLowerCase()})`) : parts.map(x => (x.d ? `${x.w} (${name[x.d].toLowerCase()})` : x.w)).join(" + ");
    const note = `Shown like this: ${one ? `${and(places)}, on a ${name[one].toLowerCase()}` : and(parts.map(x => (x.d ? `${x.w} on a ${name[x.d].toLowerCase()}` : x.w)))}.`;
    // Frames of one shape differ a little (4:3 and 3:2): show the one that cuts the most, so nothing seen here is cut there.
    const ratio = g.r.some(r => r > photo) ? Math.max(...g.r) : Math.min(...g.r);
    return { shape, ratio, label, note, arch: g.arch };
  });
}

/** Save the placings of the window: only what was moved; a photo back in the middle everywhere needs nothing. */
export function savePlaces(crops: Record<string, SiteCrop>, base: string, moved: Partial<Record<Shape, SiteCrop>>, old?: string) {
  const next = { ...crops };
  for (const [k, v] of Object.entries(moved)) next[`${base}:${k}`] = v;
  const keys = placeKeys(next, base), mid = (v?: SiteCrop) => !!v && v.x === CENTRE.x && v.y === CENTRE.y && v.z === CENTRE.z;
  return keys.every(k => mid(next[k])) && !(old && next[old]) ? withoutPlaces(next, base) : next;
}

type Content = { albums?: { id: string; cover: string | null; photos: string[] }[]; stories?: { id: string; cover: string | null }[]; offers?: { id: string; cover: string | null; photos: string[] }[]; films?: { url: string; cover?: string | null }[]; team?: { id: string; photo?: string | null }[]; heroPhotos?: (string | null)[]; filmUrl?: string; filmPhoto?: string | null; aboutPhoto?: string | null; crop?: Record<string, SiteCrop> };
/** A place that now shows another photo starts without the old photo's placing. Placings of deleted things stay, so Undo brings them back. */
export function dropStale<T extends Content>(was: Content, now: T, filmId: (url: string) => string | null): T {
  if (!now.crop || was === now) return now;
  const gone: string[] = [];
  const check = (kind: string, a: { id: string; cover: string | null; photos?: string[] }[] | undefined, b: typeof a) => {
    if (a === b) return;
    const old = new Map((a ?? []).map(x => [x.id, x.cover ?? x.photos?.[0] ?? null]));
    for (const x of b ?? []) { const o = old.get(x.id); if (o && o !== (x.cover ?? x.photos?.[0] ?? null)) gone.push(`${kind}:${x.id}`); }
  };
  check("album", was.albums, now.albums); check("story", was.stories, now.stories); check("offer", was.offers, now.offers);
  const films = (c: Content) => (c.films ?? []).flatMap(f => { const id = filmId(f.url); return id ? [{ id, cover: f.cover ?? null }] : []; });
  if (was.films !== now.films) check("filmc", films(was), films(now));
  const team = (c: Content) => c.team?.map(m => ({ id: m.id, cover: m.photo ?? null }));
  if (was.team !== now.team) check("team", team(was), team(now));
  if (was.filmUrl !== now.filmUrl && filmId(was.filmUrl ?? "") !== filmId(now.filmUrl ?? "")) gone.push("filmf");
  if (was.filmPhoto && was.filmPhoto !== now.filmPhoto) gone.push("film");
  if (was.aboutPhoto && was.aboutPhoto !== now.aboutPhoto) gone.push("about");
  const dead = gone.filter(b => placeKeys(now.crop, b).length);
  let crop = dead.length ? withoutPlaces(now.crop, ...dead) : now.crop;
  // The main photo's placing was once kept under "hero0": it stays with that photo when another one comes first.
  const first = was.heroPhotos?.[0];
  if (crop.hero0 && first && first !== now.heroPhotos?.[0]) {
    const { hero0, ...rest } = crop;
    crop = placeKeys(rest, `slide:${first}`).length ? rest : { ...rest, [`slide:${first}`]: hero0 };
  }
  return crop === now.crop ? now : { ...now, crop };
}
