/**
 * A client's delivery (the photos and films a studio hands over), as the client's pages show it.
 * Pictures and films go straight from the studio's Google Drive to the client, never through our server
 * (Faisal 27-DEC-2026: a delivery costs StuPanel nothing).
 */

/** One file, as the API sends it. `taken` is the camera's own time, without a time zone. */
export type DeliveryFile = { id: string; name: string; type: string; size: number; path: string; taken?: string; w?: number; h?: number; secs?: number };

export type Album = { key: string; name: string; under: string; photos: DeliveryFile[]; cover: DeliveryFile };
export type Film = DeliveryFile & { title: string; tall: boolean };
export type Delivery = { albums: Album[]; films: Film[]; others: DeliveryFile[]; photos: number; photoBytes: number; filmBytes: number };

export const isPhoto = (f: { type: string }) => f.type.startsWith("image/");
export const isFilm = (f: { type: string }) => f.type.startsWith("video/");

/** A picture of a file at a size. Works for photos and for a film's still. */
export const picOf = (id: string, px: number) => `https://lh3.googleusercontent.com/d/${encodeURIComponent(id)}=s${px}`;
/** The untouched photo as the studio uploaded it (only right for pictures: checked by size when it is saved). */
export const originalOf = (id: string) => `https://lh3.googleusercontent.com/d/${encodeURIComponent(id)}=d`;
/** Google's own download of any file (films, PDFs): the browser's normal download, which can go on after a break. */
export const downloadOf = (id: string) => `https://drive.usercontent.google.com/download?id=${encodeURIComponent(id)}&export=download&confirm=t`;
export const playerOf = (id: string) => `https://drive.google.com/file/d/${encodeURIComponent(id)}/preview`;
/** A film's shape (width / height), held between a tall reel and a wide cinema film. No size known: an ordinary wide film. */
export const filmShape = (w?: number, h?: number) => (w && h ? Math.min(2.4, Math.max(0.5, w / h)) : 16 / 9);
export const drivePageOf = (id: string) => `https://drive.google.com/file/d/${encodeURIComponent(id)}/view`;

const natural = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
const segs = (p: string) => p.split("/").filter(Boolean);
const stem = (n: string) => n.replace(/\.[^.]+$/, "");

/** A name no person gave: a phone's or camera's number, or a long code. */
const machineName = (n: string) => /^[0-9a-f]{8}-[0-9a-f-]{20,}$|^[0-9a-f]{16,}$|^(dji|mvi|img|vid|dsc|dscf|gopr|gx|c|a|p)[_-]?\d{3,}[\w-]*$|^[\d_\- .()]+$/i.test(n.trim());

/** How the studio arranged the page: its order of the folders and films, and its names ("a:<folder>", "f:<film id>"). */
export type DeliveryLook = { albums: string[]; films: string[]; names: Record<string, string> };
/** The ones the studio put in order come first, in that order; the rest stay as they were. */
function inOrder<T>(list: T[], keys: string[] | undefined, keyOf: (x: T) => string): T[] {
  if (!keys?.length) return list;
  const at = new Map(keys.map((k, i) => [k, i]));
  return list.map((x, i) => ({ x, i, n: at.get(keyOf(x)) ?? keys.length })).sort((a, b) => a.n - b.n || a.i - b.i).map(e => e.x);
}

export function buildDelivery(files: DeliveryFile[], look?: DeliveryLook | null): Delivery {
  const photos = files.filter(isPhoto), films = files.filter(isFilm), others = files.filter(f => !isPhoto(f) && !isFilm(f));

  // "Photos/Holud" and "Photos/Wedding" are Holud and Wedding: a folder everything shares says nothing.
  let paths = photos.map(f => segs(f.path));
  const shared = () => paths.length > 0 && paths.every(p => p.length > 0 && p[0] === paths[0][0]) && paths.some(p => p.length > 1);
  let drop = 0;
  while (shared()) { paths = paths.map(p => p.slice(1)); drop++; }
  const by = new Map<string, DeliveryFile[]>();
  for (const f of photos) { const l = by.get(f.path); if (l) l.push(f); else by.set(f.path, [f]); }
  const albums: Album[] = [...by].map(([path, list]) => {
    let p = segs(path).slice(drop);
    if (p.length > 1 && /^(photos?|pictures?|images?)$/i.test(p[0])) p = p.slice(1);
    list.sort((a, b) => natural(a.name, b.name));
    return { key: path || "/", name: p[p.length - 1] ?? (by.size > 1 ? "More photos" : "Photos"), under: p.slice(0, -1).join(", "), photos: list, cover: list.find(f => (f.w ?? 0) > (f.h ?? 0)) ?? list[0] };
  });
  const first = (a: Album) => a.photos.reduce((m, f) => (f.taken && (!m || f.taken < m) ? f.taken : m), "");
  const timed = albums.length > 0 && albums.every(a => first(a));
  albums.sort((a, b) => (timed ? first(a).localeCompare(first(b)) : 0) || natural(a.key, b.key));
  for (const a of albums) { const n = look?.names[`a:${a.key === "/" ? "" : a.key}`]; if (n) { a.name = n; a.under = ""; } }
  const albumsNow = inOrder(albums, look?.albums, a => (a.key === "/" ? "" : a.key));

  const inFolder = new Map<string, number>();
  for (const f of films) inFolder.set(f.path, (inFolder.get(f.path) ?? 0) + 1);
  const named: Film[] = films.map(f => {
    const s = stem(f.name), folder = segs(f.path).pop();
    const title = folder && (inFolder.get(f.path) === 1 || machineName(s)) && !/^(photos?|videos?)$/i.test(folder) ? folder : s.replace(/_+/g, " ").trim() || "Film";
    return { ...f, title, tall: !!f.w && !!f.h && f.h > f.w };
  });
  for (const f of named) { const n = look?.names[`f:${f.id}`]; if (n) f.title = n; }
  // Two films with one name ("Reel", "Reel"): number them.
  const seen = new Map<string, number>();
  for (const f of named) seen.set(f.title, (seen.get(f.title) ?? 0) + 1);
  const nth = new Map<string, number>();
  for (const f of named) if ((seen.get(f.title) ?? 0) > 1) { const n = (nth.get(f.title) ?? 0) + 1; nth.set(f.title, n); f.title = `${f.title} ${n}`; }
  // The longest one is the film of the day: it goes first and large. The rest as the studio put them, tall reels last.
  named.sort((a, b) => Number(a.tall) - Number(b.tall) || natural(`${a.path}/${a.name}`, `${b.path}/${b.name}`));
  const main = named.reduce<Film | null>((m, f) => (!f.tall && (!m || (f.secs ?? 0) > (m.secs ?? 0) || (!f.secs && !m.secs && f.size > m.size)) ? f : m), null);
  if (main) { named.splice(named.indexOf(main), 1); named.unshift(main); }
  const filmsNow = inOrder(named, look?.films, f => f.id);

  const sum = (l: DeliveryFile[]) => l.reduce((s, f) => s + (f.size || 0), 0);
  return { albums: albumsNow, films: filmsNow, others: others.sort((a, b) => natural(`${a.path}/${a.name}`, `${b.path}/${b.name}`)), photos: photos.length, photoBytes: sum(photos), filmBytes: sum(films) };
}

// ─── A long album, by the hour ───────────────────────────────────────────────

export type Part = { label: string; photos: DeliveryFile[] };
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const hour = (h: number) => `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;
/** "2026-12-13T17:40:12" → "5:40 PM" */
export function clock(taken?: string) {
  const m = /T(\d{2}):(\d{2})/.exec(taken ?? "");
  return m ? `${Number(m[1]) % 12 || 12}:${m[2]} ${Number(m[1]) < 12 ? "AM" : "PM"}` : "";
}

/**
 * The album in the order of the day with a heading for each hour. Only when nearly every photo knows its time
 * (edited copies can lose it) and there is more than one hour; otherwise one part, in the order of the file names.
 */
export function partsOf(photos: DeliveryFile[]): Part[] {
  const timed = photos.filter(f => f.taken);
  const keyOf = (f: DeliveryFile) => f.taken!.slice(0, 13);
  if (timed.length < photos.length * 0.95 || new Set(timed.map(keyOf)).size < 2) return [{ label: "", photos }];
  const list = [...photos].sort((a, b) => (a.taken ?? "9").localeCompare(b.taken ?? "9") || natural(a.name, b.name));
  const days = new Set(timed.map(f => f.taken!.slice(0, 10))).size;
  const out: (Part & { k: string })[] = [];
  for (const f of list) {
    const k = f.taken ? keyOf(f) : "more";
    if (out[out.length - 1]?.k !== k) {
      const [, m, d] = (f.taken ?? "").slice(0, 10).split("-").map(Number);
      out.push({ k, label: f.taken ? `${days > 1 ? `${d} ${MONTH[m - 1]}, ` : ""}${hour(Number(f.taken.slice(11, 13)))}` : "More", photos: [] });
    }
    out[out.length - 1].photos.push(f);
  }
  return out;
}

// ─── Rows of photos, each in its own shape ───────────────────────────────────

export type Row = { top: number; height: number; label?: string; part: number; cells: { f: DeliveryFile; x: number; w: number }[] };
export const HEAD_H = 46;
const shapeOf = (f: DeliveryFile) => (f.w && f.h ? Math.min(2.4, Math.max(0.55, f.w / f.h)) : 1.5);

/** Lays the photos out in full rows for a width. On a phone the first wide photo of an hour fills the row. */
export function rowsOf(parts: Part[], width: number, gap: number, target: number, lead: boolean): { rows: Row[]; height: number } {
  const rows: Row[] = [];
  let top = 0;
  parts.forEach((p, part) => {
    if (p.label) { rows.push({ top, height: HEAD_H, label: p.label, part, cells: [] }); top += HEAD_H; }
    let line: DeliveryFile[] = [], sum = 0;
    const put = (height: number, full: boolean) => {
      let x = 0;
      const cells = line.map((f, i) => { const last = full && i === line.length - 1; const w = last ? width - x : Math.round(shapeOf(f) * height); const c = { f, x, w }; x += w + gap; return c; });
      rows.push({ top, height: Math.round(height), part, cells }); top += Math.round(height) + gap; line = []; sum = 0;
    };
    p.photos.forEach((f, i) => {
      if (lead && i === 0 && p.photos.length > 3 && shapeOf(f) >= 1.2) { line = [f]; put(width / shapeOf(f), true); return; }
      line.push(f); sum += shapeOf(f);
      const h = (width - gap * (line.length - 1)) / sum;
      if (h <= target) put(h, true);
    });
    // The last row keeps the normal height when it is not full, so one photo is never blown up.
    if (line.length) { const h = (width - gap * (line.length - 1)) / sum; put(Math.min(h, target * 1.15), h <= target * 1.15); }
    top += p.label ? 10 : 0;
  });
  return { rows, height: top };
}

/** "12 – 14 Dec 2026", or both dates in full when they are in different months. */
export function daysText(from?: string | null, to?: string | null, fmt: (d: string) => string = d => d) {
  if (!from) return undefined;
  const a = fmt(from), z = to && to.slice(0, 10) !== from.slice(0, 10) ? fmt(to) : "";
  if (!z) return a;
  return a.slice(a.indexOf(" ")) === z.slice(z.indexOf(" ")) ? `${a.slice(0, a.indexOf(" "))} – ${z}` : `${a} – ${z}`;
}

// ─── Words ───────────────────────────────────────────────────────────────────

export const count = (n: number, one: string) => `${n.toLocaleString("en-US")} ${one}${n === 1 ? "" : "s"}`;
export function bytesText(n: number) {
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(1)} GB`;
  if (n >= 1024 ** 2) { const v = n / 1024 ** 2; return `${v < 10 ? v.toFixed(1) : Math.round(v)} MB`; }
  return `${Math.max(1, Math.round(n / 1024))} KB`;
}
export function lengthText(secs?: number) {
  if (!secs) return "";
  const h = Math.floor(secs / 3600), m = Math.floor((secs % 3600) / 60), s = secs % 60;
  return h ? `${h} h${m ? ` ${m} min` : ""}` : m ? `${m} min${s && m < 60 ? ` ${s} s` : ""}` : `${s} s`;
}
export const filmLine = (f: Film) => [lengthText(f.secs), bytesText(f.size)].filter(Boolean).join(", ");
export const whatIsIn = (d: Pick<Delivery, "photos"> & { films: { length: number }; others: { length: number } }) =>
  [d.photos && count(d.photos, "photo"), d.films.length && count(d.films.length, "film"), d.others.length && count(d.others.length, "file")].filter(Boolean).join(", ").replace(/, ([^,]*)$/, " and $1");

// ─── Links to files somewhere else (another Drive, YouTube…) ──────────────────

export type LinkKind = { kind: "file" | "folder" | "youtube" | "other"; id: string; key?: string; place: string };
const PLACES: [RegExp, string][] = [
  [/(^|\.)(drive|docs)\.google\.com$/, "Google Drive"], [/(^|\.)photos\.google\.com$|^photos\.app\.goo\.gl$/, "Google Photos"], [/(^|\.)dropbox\.com$/, "Dropbox"],
  [/(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/, "YouTube"], [/(^|\.)wetransfer\.com$|^we\.tl$/, "WeTransfer"], [/(^|\.)(onedrive\.live\.com|1drv\.ms)$/, "OneDrive"],
  [/(^|\.)vimeo\.com$/, "Vimeo"], [/(^|\.)facebook\.com$|^fb\.watch$/, "Facebook"], [/(^|\.)mega\.(nz|io)$/, "MEGA"], [/(^|\.)terabox\w*\.com$/, "TeraBox"],
];
const DRIVE_ID = /^[\w-]{15,}$/, YT_ID = /^[\w-]{11}$/;
/** What a link is, so a film from another Drive can play on the page instead of only being an address. */
export function linkKind(url: string): LinkKind {
  let u: URL;
  try { u = new URL(url); } catch { return { kind: "other", id: "", place: "Link" }; }
  const host = u.hostname.toLowerCase().replace(/^www\./, ""), place = PLACES.find(([re]) => re.test(host))?.[1] ?? host;
  const parts = u.pathname.split("/").filter(Boolean), key = u.searchParams.get("resourcekey") ?? undefined;
  if (/(^|\.)drive\.google\.com$|^drive\.usercontent\.google\.com$/.test(host)) {
    const at = (w: string) => parts[parts.indexOf(w) + 1] ?? "";
    if (parts.includes("folders") && DRIVE_ID.test(at("folders"))) return { kind: "folder", id: at("folders"), key, place: "Google Drive" };
    const id = parts.includes("d") ? at("d") : u.searchParams.get("id") ?? "";
    if (DRIVE_ID.test(id)) return { kind: /folder/i.test(u.pathname) ? "folder" : "file", id, key, place: "Google Drive" };
  }
  if (place === "YouTube") {
    const id = host === "youtu.be" ? parts[0] : u.searchParams.get("v") ?? (["embed", "shorts", "live"].includes(parts[0]) ? parts[1] : "");
    if (YT_ID.test(id ?? "")) return { kind: "youtube", id: id!, place };
  }
  return { kind: "other", id: "", place };
}
const withKey = (url: string, key?: string) => (key ? `${url}${url.includes("?") ? "&" : "?"}resourcekey=${encodeURIComponent(key)}` : url);
/** The address that shows a link inside our page; null = it can only be opened where it lives. */
export function linkFrame(k: LinkKind): string | null {
  if (k.kind === "file") return withKey(playerOf(k.id), k.key);
  if (k.kind === "folder") return `${withKey(`https://drive.google.com/embeddedfolderview?id=${encodeURIComponent(k.id)}`, k.key)}#grid`;
  if (k.kind === "youtube") return `https://www.youtube-nocookie.com/embed/${k.id}?rel=0`;
  return null;
}
export const linkStill = (k: LinkKind, px: number) => (k.kind === "file" ? picOf(k.id, px) : k.kind === "youtube" ? `https://i.ytimg.com/vi/${k.id}/hqdefault.jpg` : null);

// ─── How long the files stay ─────────────────────────────────────────────────

/** Whole days from today to the last day: 0 = today is the last day. */
export function daysLeft(until: string, today: string) {
  return Math.round((Date.parse(`${until.slice(0, 10)}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
}
