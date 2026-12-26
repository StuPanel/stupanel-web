/**
 * Google and sharing for studio websites: titles, descriptions, share picture, the site's own address,
 * structured data (schema.org) and the sitemap. Plain functions, used by the page, sitemap.xml and the editor.
 */
import { placeKey } from "@/lib/site-frames";
import type { SiteAlbum, SiteData, SitePageName } from "@/components/site/site-view";
import { hasBangla } from "@/lib/site-fonts";
import { priceNow, siteToday, type SiteOffer } from "@/lib/site-offer-kit";
import { SITE_ROOT } from "@/lib/site-url";
import { wordOf } from "@/lib/site-words";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/v1";

export type SiteSeo = {
  title: string; description: string; image: string | null;
  pages: Record<string, { title: string; description: string }>;
  google: string; bing: string; hidden: boolean;
};
export const EMPTY_SEO: SiteSeo = { title: "", description: "", image: null, pages: {}, google: "", bing: "", hidden: false };

/** Pages with their own Google title (Home uses the main title). Name = what the visitor sees in the menu. */
export const SEO_PAGES: [key: string, name: string][] = [
  ["portfolio", "Portfolio"], ["films", "Films"], ["packages", "Packages"], ["about", "About"],
  ["reviews", "Reviews"], ["faq", "Questions"], ["contact", "Book your date"], ["stories", "Stories"],
];
/** The photo a shared link of Home shows, as an id (also used by the editor's own picture of it). */
export const shareId = (c: SiteData["content"], has: (id: string) => boolean = () => true) =>
  [c.seo?.image, c.heroPhotos[0], c.slides?.[0], ...c.albums.map(a => a.cover ?? a.photos[0])].find((id): id is string => !!id && has(id));
const PAGE_NAME: Record<string, string> = Object.fromEntries([...SEO_PAGES, ["privacy", "Privacy"], ["terms", "Terms"]]);

/** Google shows about 60 characters of a title and 155 of a description. */
export const TITLE_FIT = 60;
export const DESC_FIT = 155;

/** https://pickphoto.com (live own domain) or https://pickphoto.stupanel.com — no trailing slash. */
export function siteHome(d: Pick<SiteData, "slug" | "domain">) {
  return d.domain ? `https://${d.domain}` : `https://${d.slug}.${SITE_ROOT}`;
}

const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).replace(/\s+\S*$/, "")}…` : s);

/** The page's name in the studio's own words or Bangla; the usual names stay when neither is set. */
const NAV: Record<string, string> = { portfolio: "navPortfolio", films: "navFilms", packages: "navPackages", about: "navAbout", reviews: "navReviews", faq: "navFaq", contact: "bookDate", stories: "navStories", privacy: "endPrivacy", terms: "endTerms" };
const pageName = (c: SiteData["content"], page: string) => (NAV[page] && (c.lang || c.words?.[NAV[page]]) ? wordOf(c, NAV[page]) : "") || PAGE_NAME[page] || "Page";

/** The town is said already ("Wedding Photography in Feni"), so it is not said twice. */
const says = (text: string, town: string) => text.toLowerCase().includes(town.toLowerCase());
/** Text with the town after it when it is not in there yet. */
const withTown = (text: string, town: string, sep = ", ") => (town && !says(text, town) ? `${text}${sep}${town}` : text);
/** The studio's town, and the other towns it covers. */
export const townOf = (c: Pick<SiteData["content"], "city">) => (c.city ?? "").trim();
export const areasOf = (c: Pick<SiteData["content"], "city" | "areas">) => (c.areas ?? []).map(a => a.trim()).filter(a => a && a.toLowerCase() !== townOf(c).toLowerCase());
const and = (list: string[], word: string) => (list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")} ${word} ${list[list.length - 1]}`);

/** Automatic title and description of a page (what Google gets when the studio leaves the boxes empty). */
export function autoSeo(d: SiteData, page: string) {
  const c = d.content, name = d.studio.name, town = townOf(c), bn = c.lang === "bn";
  const own = c.intro || c.footerLine || `Wedding photography and films by ${name}.`;
  // Where the studio works goes last and is never cut off; the words before it are shortened instead.
  const areas = areasOf(c).slice(0, 3);
  const place = !town ? "" : bn ? (areas.length ? `${and([town, ...areas], "ও")}।` : `${town}।`)
    : areas.length ? `Based in ${town}, covering ${and(areas, "and")}.` : says(own, town) ? "" : `Based in ${town}.`;
  const desc = place ? `${cut(own, DESC_FIT - place.length - 1)} ${place}` : own;
  if (page === "home") {
    const line = c.kicker || "Wedding photography";
    return { title: `${name} | ${withTown(line, says(name, town) ? "" : town, bn || hasBangla(line) ? ", " : " in ")}`, description: cut(desc, DESC_FIT) };
  }
  const about = c.aboutText ? cut(c.aboutText.replace(/\s+/g, " "), DESC_FIT) : desc;
  const per: Record<string, string> = c.lang === "bn" ? {
    portfolio: `${name}-এর বিয়ের অ্যালবাম: হলুদ, বিয়ে ও রিসেপশন।`, films: `${name}-এর বিয়ের ভিডিও ও ট্রেইলার।`, packages: `${name}-এর ছবি ও ভিডিও প্যাকেজ, দামসহ।`, about,
    reviews: `${name} সম্পর্কে পরিবারগুলো যা বলেন।`, faq: `বুকিংয়ের আগে সবাই ${name}-কে যা জিজ্ঞেস করেন।`, contact: `আপনার তারিখ জানান, ${name} বুক করুন।`, stories: `${name}-এর তোলা বিয়ের গল্প।`,
  } : {
    portfolio: `Wedding albums by ${name}: holud, wedding and reception.`,
    films: `Wedding films and trailers by ${name}.`,
    packages: `Photography and film packages of ${name}, with prices.`,
    about,
    reviews: `What couples say about ${name}.`,
    faq: `Questions couples ask ${name} before booking.`,
    contact: `Check your date and book ${name}.`,
    stories: `Wedding stories by ${name}.`,
  };
  const text = per[page] ?? desc;
  return { title: `${pageName(c, page)} | ${withTown(name, town)}`, description: cut(place && text !== desc && !says(text, town) ? `${cut(text, DESC_FIT - place.length - 1)} ${place}` : text, DESC_FIT) };
}

/** Title and description Google gets for a page: the studio's own words, else automatic. */
export function pageSeo(d: SiteData, page: string) {
  const seo = { ...EMPTY_SEO, ...(d.content.seo ?? {}) };
  const auto = autoSeo(d, page);
  if (page === "home") return { title: seo.title || auto.title, description: seo.description || auto.description };
  const own = seo.pages[page];
  return { title: own?.title || auto.title, description: own?.description || auto.description };
}

/** "14 December 2026" (Bangla websites: in Bangla). */
export const longDate = (d: string | undefined, lang?: string) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString(lang === "bn" ? "bn-BD" : "en-GB", { day: "numeric", month: "long", year: "numeric" }) : "");

/** An album's name with the place it was, when the studio wrote one. The studio's own town is never put in as a guess. */
export const albumName = (a: SiteAlbum) => withTown(a.title, (a.place ?? "").trim());
/** An album's own title and description in Google. */
export function albumSeo(d: SiteData, a: SiteAlbum) {
  const by = withTown(d.studio.name, townOf(d.content)), day = longDate(a.date), text = (a.text ?? "").replace(/\s+/g, " ").trim();
  return { title: `${albumName(a)} | ${d.studio.name}`, description: cut(text || `${[albumName(a), day].filter(Boolean).join(", ")}: ${a.photos.length} photo${a.photos.length === 1 ? "" : "s"} by ${by}.`, DESC_FIT) };
}
/** A package's own title in Google. */
export const offerTitle = (d: SiteData, o: SiteOffer) => `${o.name} | ${withTown(d.studio.name, townOf(d.content))}`;
/** What a picture shows, for Google Images and for people who cannot see it: "Mahfuz & Asma Wedding, Feni, photo 3 by Pick Photo". */
export function photoAlt(what: string, studio: string, n?: number, lang?: string) {
  if (lang === "bn") return `${what}${n ? `, ${n} নম্বর ছবি` : ", ছবি"}, তুলেছে ${studio}`;
  return `${what}, photo${n ? ` ${n}` : ""} by ${studio}`;
}

/** The picture a shared link shows: the studio's choice, else the first main photo. Phone-size copy when there is one. */
/**
 * The link picture (WhatsApp / Facebook): the photo cut by StuPanel to 1200 × 630 — the shape Facebook shows big —
 * where the studio's Adjust put it (cropKey, e.g. "offer:<id>"), as a JPEG. Width and height are given so the
 * picture shows on the very first share.
 */
export function shareImage(d: SiteData, photoId?: string | null, cropKey?: string, /** A website package: its name, price and offer label are written on the picture */ offer?: { id: string; price: number | null; was: number | null; ends: string; badge: string; name: string }) {
  const id = photoId && d.photos[photoId] ? photoId : shareId(d.content, x => !!d.photos[x]);
  const p = id ? d.photos[id] : undefined;
  if (!p || !id) return undefined;
  // `v` changes with the words on the picture, so Facebook and WhatsApp fetch a new one after a price change.
  const v = offer ? [offer.name.length, offer.price ?? "", offer.was ?? "", offer.ends, offer.badge.length, siteToday() > (offer.ends || "9999") ? "x" : ""].join("-") : "";
  // The link picture is wide (1200 × 630): the placing made for a wide frame.
  const place = cropKey ? placeKey(d.content.crop, cropKey, 1200 / 630) : undefined;
  const q = new URLSearchParams({ p: id, ...(place ? { c: place } : {}), ...(offer ? { o: offer.id, v } : {}) });
  return { url: `${API_URL}/public/site/${encodeURIComponent(d.slug)}/share.jpg?${q}`, width: 1200, height: 630, type: "image/jpeg" };
}

/** Google reads at most 1,000 pictures of a page. */
const MAX_IMAGES = 1000;
/** Pages worth listing for search engines (empty pages are left out), each with its pictures. */
export function sitemapPaths(d: SiteData): { path: string; date?: string; images?: string[] }[] {
  const c = d.content;
  const urls = (ids: (string | null | undefined)[]) => [...new Set(ids.map(id => (id ? d.photos[id]?.url : undefined)).filter((u): u is string => !!u))].slice(0, MAX_IMAGES);
  const out: { path: string; date?: string; images?: string[] }[] = [{ path: "/", images: urls([...c.heroPhotos, ...(c.slides ?? [])]) }, { path: "/portfolio", images: urls(c.albums.map(a => a.cover ?? a.photos[0])) }];
  for (const a of c.albums) out.push({ path: `/portfolio/${a.id}`, images: urls([a.cover, ...a.photos]) });
  if (c.filmUrl || (c.films ?? []).length) out.push({ path: "/films" });
  const offers = (c.offers ?? []).filter(o => !o.hidden && o.name);
  if ((c.showPackages && d.packages.length) || offers.length) out.push({ path: "/packages" });
  for (const o of offers) out.push({ path: `/packages/${o.id}`, images: urls([o.cover, ...o.photos]) });
  out.push({ path: "/about", images: urls([c.aboutPhoto]) });
  if (c.reviews.length) out.push({ path: "/reviews" });
  if ((c.faqs ?? []).length) out.push({ path: "/faq" });
  out.push({ path: "/contact" });
  if ((c.stories ?? []).length) {
    out.push({ path: "/stories" });
    for (const s of c.stories ?? []) out.push({ path: `/stories/${s.id}`, date: s.date || undefined, images: urls([s.cover]) });
  }
  return out;
}

/** schema.org data for Google: the studio as a local business on Home, questions and answers on the FAQ page. */
export function structuredData(d: SiteData, page: SitePageName, offerId?: string, albumId?: string): object[] {
  const c = d.content, home = siteHome(d), town = townOf(c);
  const album = page === "portfolio" && albumId ? c.albums.find(a => a.id === albumId) : undefined;
  if (album) {
    // The album's pictures with who took them (Google Images shows the credit).
    const by = { "@type": "Organization", name: d.studio.name, url: `${home}/` }, seo = albumSeo(d, album);
    return [{
      "@context": "https://schema.org", "@type": "ImageGallery", name: albumName(album), description: seo.description, url: `${home}/portfolio/${album.id}`, author: by,
      ...(album.date ? { dateCreated: album.date } : {}), ...(album.place ? { contentLocation: { "@type": "Place", name: album.place } } : {}),
      image: album.photos.map(id => d.photos[id]).filter(Boolean).slice(0, 30).map((p, i) => ({
        "@type": "ImageObject", contentUrl: p.url, width: p.w, height: p.h, name: photoAlt(albumName(album), d.studio.name, i + 1), creator: by, creditText: d.studio.name, copyrightNotice: d.studio.name,
      })),
    }];
  }
  const offer = page === "packages" && offerId ? (c.offers ?? []).find(o => o.id === offerId && !o.hidden) : undefined;
  if (offer) {
    // A package as a product (Google and Facebook read the name, picture and price).
    const img = shareImage(d, offer.cover ?? offer.photos[0], `offer:${offer.id}`);
    return [{
      "@context": "https://schema.org", "@type": "Product", name: offer.name, description: offerSummary(offer, d),
      ...(img ? { image: img.url } : {}), brand: { "@type": "Brand", name: d.studio.name },
      ...(priceNow(offer).price !== null ? { offers: { "@type": "Offer", price: priceNow(offer).price, priceCurrency: d.currency ?? "BDT", availability: "https://schema.org/InStock", url: `${home}/packages/${offer.id}` } } : {}),
    }];
  }
  if (page === "home") {
    const img = shareImage(d);
    const sameAs = [c.facebook, c.instagram, c.youtube].filter(Boolean);
    return [{
      "@context": "https://schema.org",
      "@type": "ProfessionalService",
      "@id": `${home}/#studio`,
      name: d.studio.name,
      url: `${home}/`,
      description: pageSeo(d, "home").description,
      ...(img ? { image: img.url } : {}),
      ...(d.brand?.light?.url || d.studio.logoUrl ? { logo: d.brand?.light?.url || d.studio.logoUrl } : {}),
      ...(c.phone ? { telephone: c.phone } : {}),
      ...(c.email ? { email: c.email } : {}),
      ...(c.address || town ? { address: { "@type": "PostalAddress", ...(c.address ? { streetAddress: c.address } : {}), ...(town ? { addressLocality: town } : {}) } } : {}),
      ...(town ? { areaServed: [town, ...areasOf(c)].map(name => ({ "@type": "City", name })) } : {}),
      ...(sameAs.length ? { sameAs } : {}),
    }, {
      "@context": "https://schema.org", "@type": "WebSite", name: d.studio.name, url: `${home}/`,
    }];
  }
  if (page === "faq" && (c.faqs ?? []).length) {
    return [{
      "@context": "https://schema.org", "@type": "FAQPage",
      mainEntity: (c.faqs ?? []).map(f => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
    }];
  }
  return [];
}

/** A line about a website package for Google and shared links: its tagline, else its facts and price. */
export function offerSummary(o: SiteOffer, d: SiteData): string {
  const facts = o.facts.map(f => [f.v, f.l].filter(Boolean).join(" ")).filter(Boolean).join(", ");
  const now = priceNow(o).price;
  const price = now !== null ? `${o.from ? "From " : ""}${d.currency === "BDT" || !d.currency ? "৳" : `${d.currency} `}${now.toLocaleString("en-IN")}` : "";
  const line = [o.tagline, facts, price].filter(Boolean).join(" · ");
  return (line || `${o.name} by ${d.studio.name}.`).slice(0, 155);
}

/** JSON for a <script type="application/ld+json">: "<" escaped so text can never close the tag. */
export const ldJson = (o: object) => JSON.stringify(o).replace(/</g, "\\u003c");
