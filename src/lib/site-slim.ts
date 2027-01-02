/**
 * What one page of a studio's website needs, and no more (Faisal 5-DEC-2026: lighter pages on slow phones).
 * The whole site goes into every page's HTML otherwise (~150 KB of data); each page keeps the same shape, only
 * the parts it never shows are emptied: package details off the Packages page, album photo lists off Home and
 * Portfolio, story texts off Home and Stories, and every photo that nothing left on the page points at.
 * Counts and links (menus, "See all 28 packages") still work: the lists keep their length.
 */
import type { SiteData, SitePageName } from "@/components/site/site-view";

export function slimSite(d: SiteData, page: SitePageName): SiteData {
  const c = d.content;
  const fullOffers = page === "packages";
  // The form looks up what was chosen on a package: the names and prices of its days and extras.
  const rows = (o: NonNullable<SiteData["content"]["offers"]>[number]) => (page === "contact" ? { days: o.days.map(d => ({ id: d.id, name: d.name, hours: "", team: "" })), extras: o.extras } : { days: [], extras: [] });
  const fullAlbums = page === "home" || page === "portfolio";
  const fullStories = page === "home" || page === "stories";
  const content = {
    ...c,
    // A card needs its name, group, words, price, offer and picture; the rest is on the package's own page.
    offers: fullOffers ? c.offers : (c.offers ?? []).map(o => ({
      ...o, photos: o.cover ? [] : o.photos.slice(0, 1), gets: [], faqs: [], ...rows(o), note: "", film: undefined, filmId: null,
    })),
    // Home shows ten albums at most; words of the others are not read there.
    albums: fullAlbums ? (page === "home" ? c.albums.map((a, i) => (i < 10 || !a.text ? a : { ...a, text: undefined })) : c.albums) : c.albums.map(a => ({ ...a, cover: a.cover ?? a.photos[0] ?? null, photos: [], text: undefined })),
    stories: fullStories ? c.stories : (c.stories ?? []).map(s => ({ ...s, text: "" })),
  };
  const kept = { ...d, content, packages: fullOffers || !(c.offers ?? []).some(o => !o.hidden && o.name) ? d.packages : [], addons: fullOffers ? d.addons : [] };
  // Only the photos something on this page still points at (ids are long and unique, so a text search is exact).
  // Where a photo was placed is not a use of it.
  const text = JSON.stringify({ ...kept, content: { ...content, crop: undefined }, photos: undefined });
  const photos = Object.fromEntries(Object.entries(d.photos).filter(([id]) => text.includes(id)));
  return { ...kept, photos };
}
