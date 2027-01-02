/**
 * Website packages: plain helpers (no React), so the server pages (titles, sitemap) can use them too.
 */
import type { SiteData } from "@/components/site/site-view";

export type SiteOffer = {
  id: string; name: string; group: string; tagline: string; cover: string | null; photos: string[];
  price: number | null; was: number | null; from: boolean; badge: string; ends: string;
  facts: { v: string; l: string }[]; days: { /** Stays while the day is renamed or moved (missing on a page kept from before) */ id?: string; name: string; hours: string; team: string }[];
  gets: { t: string; d: string }[];
  /** perDay: the price is for one event / day; with several days the visitor picks the days (price × days) */
  extras: { /** Like a day's id */ id?: string; name: string; price: number; perDay?: boolean }[];
  film?: string; filmId?: string | null; note: string; faqs: { q: string; a: string }[]; hidden: boolean;
  src: string | null; srcAt: string;
};

/** How many days, extras, facts… one package holds: the same in the editor, on the website, in its form and in the API. */
export const OFFER_ROWS = 50;

export const money = (n: number, cur: string) => (cur === "BDT" ? `৳ ${n.toLocaleString("en-IN")}` : `${cur} ${n.toLocaleString("en-US")}`);

/** The days and extras, each with its id; one without gets it from its place, as the API does (site-kit.ts `rowIds`). */
export function offerRows(o: Pick<SiteOffer, "days" | "extras">) {
  const withId = <T extends { id?: string }>(list: T[], letter: string): (T & { id: string })[] => {
    const own = new Set(list.map(x => x.id).filter(Boolean));
    return list.map((x, i) => { if (x.id) return { ...x, id: x.id }; let n = i + 1; while (own.has(`${letter}${n}`)) n++; own.add(`${letter}${n}`); return { ...x, id: `${letter}${n}` }; });
  };
  return { days: withId(o.days, "d"), extras: withId(o.extras, "x") };
}

/** Packages visitors may see (the studio can keep one off the site). */
export const liveOffers = (d: Pick<SiteData, "content">) => (d.content.offers ?? []).filter(o => !o.hidden && o.name);

/** Today in Bangladesh (+6), the same on the server and in every browser: an offer ends at midnight there. */
export const siteToday = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);

/** The price today: after the offer's last day the old price comes back by itself. */
export function priceNow(o: SiteOffer): { price: number | null; was: number | null; offer: boolean } {
  const over = !!o.ends && o.ends < siteToday();
  if (over && o.was !== null) return { price: o.was, was: null, offer: false };
  return { price: o.price, was: o.was, offer: o.was !== null };
}


/** An extra's price for the days chosen (per-day extras on a package of several days count each day). */
export function extraCost(e: { price: number; perDay?: boolean }, dayCount: number, chosen?: string[]): number {
  if (!e.perDay || dayCount < 2) return e.price;
  return e.price * Math.max(1, chosen?.length ?? dayCount);
}
