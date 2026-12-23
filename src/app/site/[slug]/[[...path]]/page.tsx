/**
 * A studio's public website: app.stupanel.com/site/<address>[/page].
 * The published copy is read on the server (readable by Google) and kept in Vercel's cache for 5 minutes;
 * Publish / Unpublish / a new address clear it at once (the API calls /api/site-refresh), so changes still show straight away.
 * ?preview=1 shows the studio's own draft instead (needs the studio to be signed in).
 */
import { lettersIcon } from "@/lib/site-brand";
import { coloursOf, textOn } from "@/lib/site-style";
import { siteName } from "@/components/site/site-mark";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, permanentRedirect } from "next/navigation";
import { SITE_ROOT } from "@/lib/site-url";
import { API_URL } from "@/lib/api";
import { SiteView, type SiteData, type SiteMember, type SitePageName } from "@/components/site/site-view";
import { SitePreview } from "./preview";
import { SiteBeacon, SiteTracking } from "@/components/site/site-tracking";
import { ldJson, offerSummary, pageSeo, shareImage, siteHome, structuredData } from "@/lib/site-seo";
import { liveOffers } from "@/lib/site-offer-kit";
import { slimSite } from "@/lib/site-slim";

const PAGES: Record<string, string> = {
  portfolio: "Portfolio", films: "Films", packages: "Packages", about: "About", reviews: "Reviews",
  faq: "Questions", contact: "Book your date", privacy: "Privacy", terms: "Terms", stories: "Stories", "thank-you": "Thank you",
};

/** /portfolio/<album> opens that album; /stories/<story> is one story; /packages/<package> is one website package.
 *  Anything unknown shows the site's own "not here" page. */
function route(path: string[] | undefined): { page: SitePageName; albumId?: string; storyId?: string; offerId?: string; memberId?: string } {
  if (!path?.length) return { page: "home" };
  const [first, second, ...rest] = path;
  // A team member's page: /team/TM-016 (from their ID card QR, or a click on the About page)
  if (first === "team" && second && !rest.length) return /^[A-Za-z0-9-]{1,20}$/.test(second) ? { page: "member", memberId: second.toUpperCase() } : { page: "notfound" };
  if (rest.length || !(first in PAGES)) return { page: "notfound" };
  if (second && first === "portfolio") return { page: "portfolio", albumId: second };
  if (second && first === "stories") return { page: "stories", storyId: second };
  if (second && first === "packages") return { page: "packages", offerId: decodeURIComponent(second).toLowerCase() };
  return second ? { page: "notfound" } : { page: first as SitePageName };
}

/** The site, or { redirect } (an old address after a rename), or { offline } (closed, unpaid or taken down). */
type Loaded = SiteData | { redirect: string } | { offline: true };
const isSite = (d: Loaded | null): d is SiteData => !!d && "studio" in d;

async function load(slug: string): Promise<Loaded | null> {
  if (!/^[a-z0-9-]{1,40}$/.test(slug)) return null;
  try {
    const res = await fetch(`${API_URL}/public/site/${slug}`, { signal: AbortSignal.timeout(15_000), next: { revalidate: 300, tags: [`site:${slug}`] } });
    return res.ok ? ((await res.json()) as Loaded) : null;
  } catch {
    return null;
  }
}

/** Served on <address>.stupanel.com (the middleware rewrote it here)? Then links have no /site/<address> part. */
async function onSubdomain(slug: string) {
  return (await headers()).get("x-site-host") === slug;
}
/** A live own domain: visitors on <address>.stupanel.com go there (not on the domain itself, not the preview). */
type Query = Record<string, string | string[] | undefined>;
/** What came after the "?" goes along (utm_source of an ad, ?v=1 of an ID card, the package chosen). */
const ask = (q: Query) => { const s = new URLSearchParams(Object.entries(q).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : []))).toString(); return s ? `?${s}` : ""; };
async function toOwnDomain(slug: string, domain: string | null | undefined, path: string[] | undefined, q: Query) {
  if (!domain) return;
  const h = await headers();
  if (h.get("x-site-host") !== slug || h.get("x-site-domain") === domain) return;
  permanentRedirect(`https://${domain}${path?.length ? `/${path.join("/")}` : "/"}${ask(q)}`);
}
/** Where an old address (after a rename) sends visitors. */
async function movedTo(slug: string, to: string, path?: string[]) {
  const rest = path?.length ? `/${path.join("/")}` : "";
  return (await onSubdomain(slug)) ? `https://${to}.${SITE_ROOT}${rest || "/"}` : `/site/${to}${rest}`;
}

/** On the studio's own domain an old address (renamed lately) is shown directly, not redirected. */
async function loadHere(slug: string): Promise<Loaded | null> {
  const d = await load(slug);
  if (d && "redirect" in d && (await headers()).get("x-site-domain")) return load(d.redirect);
  return d;
}

type Props = { params: Promise<{ slug: string; path?: string[] }>; searchParams: Promise<{ preview?: string; v?: string }> };

/** A team member's page: the site plus { member }. Same 5-minute cache as the site, cleared with it. */
async function loadMember(slug: string, memberId: string): Promise<(SiteData & { member: SiteMember }) | { offline: true } | null> {
  if (!/^[a-z0-9-]{1,40}$/.test(slug)) return null;
  try {
    const res = await fetch(`${API_URL}/public/site/${slug}/team/${encodeURIComponent(memberId)}`, { signal: AbortSignal.timeout(15_000), next: { revalidate: 300, tags: [`site:${slug}`] } });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

/** The studio's own browser tab icon (Design → Brand); without a logo, the first letters of its name (Faisal 23-DEC-2026). */
function tabIcons(d: SiteData): Metadata["icons"] {
  const b = d.brand, logo = b?.icon ?? b?.light ?? b?.dark;
  if (b?.show?.tab !== "letters" && logo) {
    // The address changes with the logo, so browsers never keep an old icon.
    const at = (s: number) => `${API_URL}/public/site/${d.slug}/icon.png?s=${s}&v=${logo.url.replace(/[^a-z0-9]/gi, "").slice(-16)}`;
    return { icon: [{ url: at(64), type: "image/png", sizes: "64x64" }], shortcut: [{ url: at(64), type: "image/png" }], apple: [{ url: at(180), sizes: "180x180" }] };
  }
  const { btn: ac } = coloursOf(d.theme, d.content.style);
  return { icon: [{ url: lettersIcon(siteName(d), ac, textOn(ac)), type: "image/svg+xml" }] };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const meta = await pageMetadata(props);
  const { slug } = await props.params;
  const d = (await props.searchParams).preview ? null : await loadHere(slug);
  const icons = d && isSite(d) ? tabIcons(d) : undefined;
  return icons ? { ...meta, icons } : meta;
}

async function pageMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const [{ slug, path }, q] = await Promise.all([params, searchParams]);
  if (q.preview) return { title: "Website preview", robots: { index: false } };
  const r = route(path);
  if (r.page === "member" && r.memberId) {
    // A person's page: never in Google (it is for their ID card and the studio's visitors).
    const m = await loadMember(slug, r.memberId);
    if (!m || "offline" in m) return { title: "Page not found", robots: { index: false } };
    const title = m.member.left ? `ID ${m.member.memberId} | ${m.studio.name}` : `${m.member.name} | ${m.studio.name}`;
    return { title: { absolute: title }, robots: { index: false, follow: false } };
  }
  const d = await loadHere(slug);
  // Here too (not only in the page): search engines get a real 308 for an old address, since metadata is
  // ready before the page streams.
  if (d && "redirect" in d) permanentRedirect(`${await movedTo(slug, d.redirect, path)}${ask(q)}`);
  if (d && "offline" in d) return { title: "Website not available", robots: { index: false } };
  if (isSite(d)) await toOwnDomain(slug, d.domain, path, q);
  if (!isSite(d)) return { title: "Page not found", robots: { index: false } };
  // The studio's own name and words, never StuPanel's, even on these two.
  const quiet = (t: string) => ({ title: { absolute: `${t} | ${d.studio.name}` }, description: pageSeo(d, "home").description, robots: { index: false } });
  if (r.page === "notfound") return quiet("Page not found");
  if (r.page === "thank-you") return quiet("Thank you");
  const album = r.albumId ? d.content.albums.find(a => a.id === r.albumId) : undefined;
  const story = r.storyId ? (d.content.stories ?? []).find(x => x.id === r.storyId) : undefined;
  const offer = r.offerId ? liveOffers(d).find(x => x.id === r.offerId) : undefined;
  const own = pageSeo(d, r.page);
  const title = offer ? `${offer.name} | ${d.studio.name}` : story ? `${story.title} | ${d.studio.name}` : album ? `${album.title} | ${d.studio.name}` : own.title;
  const description = offer ? offerSummary(offer, d) : story ? story.text.replace(/\s+/g, " ").slice(0, 155) : album ? `${album.title} — ${album.photos.length} photos by ${d.studio.name}.` : own.description;
  // Each page's own picture: the package cover, the album cover, the story picture — with its Adjust.
  const img = offer ? shareImage(d, offer.cover ?? offer.photos[0], `offer:${offer.id}`, offer)
    : album ? shareImage(d, album.cover ?? album.photos[0], `album:${album.id}`)
    : story ? shareImage(d, story.cover ?? undefined, `story:${story.id}`)
    : shareImage(d);
  const home = siteHome(d);
  const here = r.page === "home" ? "/" : `/${r.page}${r.albumId ? `/${r.albumId}` : r.storyId ? `/${r.storyId}` : r.offerId ? `/${r.offerId}` : ""}`;
  const seo = d.content.seo;
  return {
    title: { absolute: title }, description,
    metadataBase: new URL(home),
    alternates: { canonical: `${home}${here}` },
    robots: seo?.hidden ? { index: false, follow: false } : { index: true, follow: true },
    openGraph: { title, description, url: `${home}${here}`, siteName: d.studio.name, type: "website", images: img ? [img] : undefined },
    twitter: { card: img ? "summary_large_image" : "summary", title, description, images: img ? [img.url] : undefined },
    verification: { google: seo?.google || undefined, other: seo?.bing ? { "msvalidate.01": seo.bing } : undefined },
  };
}

export default async function StudioSitePage({ params, searchParams }: Props) {
  const [{ slug, path }, q] = await Promise.all([params, searchParams]);
  const r = route(path);
  if (q.preview) return <SitePreview page={r.page === "member" ? "notfound" : r.page} albumId={r.albumId} storyId={r.storyId} offerId={r.offerId} />;
  if (r.page === "member" && r.memberId) {
    const m = await loadMember(slug, r.memberId);
    if (m && "offline" in m) return <SiteOffline />;
    if (!m) notFound();
    // A QR code printed before the website got a new address: on to the new one (with ?v=1, so it still says "verified").
    if (m.slug !== slug && !(await headers()).get("x-site-domain")) permanentRedirect(`${await movedTo(slug, m.slug, path)}${ask(q)}`);
    await toOwnDomain(slug, m.domain, path, q);
    const base = (await onSubdomain(slug)) ? "" : undefined;
    const { member, ...site } = m;
    return <>
      <SiteBeacon slug={site.slug} />
      <SiteView key={`member-${member.memberId}`} data={site} base={base} page="member" member={member} scan={q.v === "1" && !member.left} />
    </>;
  }
  const data = await loadHere(slug);
  if (data && "redirect" in data) permanentRedirect(`${await movedTo(slug, data.redirect, path)}${ask(q)}`);
  if (data && "offline" in data) return <SiteOffline />;
  if (!isSite(data)) notFound();
  await toOwnDomain(slug, data.domain, path, q);
  const missing = (r.albumId && !data.content.albums.some(a => a.id === r.albumId)) || (r.storyId && !(data.content.stories ?? []).some(x => x.id === r.storyId))
    || (r.offerId && !liveOffers(data).some(x => x.id === r.offerId));
  const page = missing ? "notfound" : r.page;
  const base = (await onSubdomain(slug)) ? "" : undefined;
  const ld = structuredData(data, page, missing ? undefined : r.offerId);
  return <>
    {data.content.tracking && <SiteTracking ids={data.content.tracking} />}
    <SiteBeacon slug={data.slug} />
    {ld.map((o, i) => <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(o) }} />)}
    <SiteView key={`${page}-${r.storyId ?? ""}-${r.offerId ?? ""}`} data={slimSite(data, page)} base={base} page={page} albumId={missing ? undefined : r.albumId} storyId={missing ? undefined : r.storyId} offerId={missing ? undefined : r.offerId} />
  </>;
}

/** Closed, unpaid or taken down: no studio name, no reason — just that it isn't available. */
function SiteOffline() {
  return (
    <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 24, background: "#F7F5F2", color: "#2A2622", fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif", textAlign: "center" }}>
      <div style={{ maxWidth: 420 }}>
        <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#8A8178" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ marginBottom: 18 }}>
          <circle cx="12" cy="12" r="9" /><path d="M8 12h8" />
        </svg>
        <h1 style={{ fontSize: 22, fontWeight: 600, margin: "0 0 10px" }}>This website is not available right now</h1>
        <p style={{ margin: 0, color: "#6B635B", lineHeight: 1.6 }}>Please check back later.</p>
      </div>
    </main>
  );
}
