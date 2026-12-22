/**
 * Super Admin → Music → Picks: the ready lists ("Trending", "New"…) and the filters (Faisal 23-DEC-2026).
 * Only sorting and counting; nothing here changes a song.
 */
import type { Facets, Filters } from "./filter-bar";

export type PickRow = {
  youtubeId: string; events: string[]; moods: string[]; language: string | null; tempo?: string | null; vocals?: string | null;
  trendingAt?: string | null; trendStudios?: number; createdAt?: string;
};
type Tag = { id: string; parent?: string | null; hidden?: boolean };
export type View = "all" | "trending" | "new" | "nofolder" | "nolang";

const DAY = 86_400_000;
/** "New" is what the studios' New & Trending counts as new (the API's NEW_DAYS). */
export const NEW_DAYS = 14;
/** A trending pin older than this is marked as old. */
export const OLD_PIN_DAYS = 30;
/** Most songs one change takes (the API's limit). */
export const BULK_MAX = 200;

const time = (v?: string | null) => (v ? new Date(v).getTime() : 0);
export const daysSince = (v: string | null | undefined, now: number) => Math.max(0, Math.floor((now - time(v)) / DAY));
export const oldPin = (r: PickRow, now: number) => !!r.trendingAt && now - time(r.trendingAt) > OLD_PIN_DAYS * DAY;

/**
 * Is the song in a folder studios can open? An event type with parts (Muslim wedding) is not one by itself;
 * an event without parts (Travel) is.
 */
export function folderTest(events: Tag[]) {
  const shown = events.filter(t => !t.hidden);
  const live = new Set(shown.map(t => t.id));
  const parents = new Set(shown.filter(t => t.parent).map(t => t.parent as string));
  const folders = new Set(shown.filter(t => (t.parent ? live.has(t.parent) : !parents.has(t.id))).map(t => t.id));
  return (r: PickRow) => r.events.some(e => folders.has(e));
}

export function inView(view: View, events: Tag[], now: number): (r: PickRow) => boolean {
  if (view === "trending") return r => !!r.trendingAt || !!r.trendStudios;
  if (view === "new") return r => !!r.createdAt && now - time(r.createdAt) <= NEW_DAYS * DAY;
  if (view === "nofolder") { const has = folderTest(events); return r => !has(r); }
  if (view === "nolang") return r => !r.language;
  return () => true;
}

/** Trending in the order studios see it: newest pin first, then the songs most studios used. */
export const byTrend = (a: PickRow, b: PickRow) => time(b.trendingAt) - time(a.trendingAt) || (b.trendStudios ?? 0) - (a.trendStudios ?? 0);

/** An event type holds the songs of all its parts. */
const eventsOf = (r: PickRow, parentOf: Map<string, string>) => new Set(r.events.flatMap(e => (parentOf.has(e) ? [e, parentOf.get(e) as string] : [e])));

export function filterPicks<R extends PickRow>(rows: R[], f: Filters, events: Tag[]): { list: R[]; facets: Facets } {
  const parentOf = new Map(events.filter(t => t.parent).map(t => [t.id, t.parent as string]));
  const facets: Facets = { language: {}, vocals: {}, tempo: {}, mood: {}, event: {} };
  const keys = Object.keys(facets) as (keyof Filters)[];
  const list: R[] = [];
  for (const r of rows) {
    const has: Record<keyof Filters, Iterable<string>> = {
      language: r.language ? [r.language] : [], vocals: r.vocals ? [r.vocals] : [], tempo: r.tempo ? [r.tempo] : [],
      mood: new Set(r.moods), event: eventsOf(r, parentOf),
    };
    const miss = keys.filter(k => f[k] && ![...has[k]].includes(f[k]));
    if (!miss.length) list.push(r);
    // Each choice says how many songs it would leave together with the other filters.
    for (const k of keys) if (!miss.length || (miss.length === 1 && miss[0] === k)) for (const id of has[k]) facets[k][id] = (facets[k][id] ?? 0) + 1;
  }
  return { list, facets };
}
