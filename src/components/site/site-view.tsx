"use client";

/**
 * A studio's public website (Home). One structure for every theme: the theme only changes the
 * colours, fonts and shapes in site.css. Used by /site/[slug] (published) and by the studio's
 * own preview of the draft.
 */
import { nameFontsHref, type BrandView, type SiteBrand } from "@/lib/site-brand";
import { hasBangla, ownFontCss, type OwnFont } from "@/lib/site-fonts";
import { SiteMark, siteName } from "./site-mark";
import { TITLE, WordsProvider, useWords, useWordsOf } from "./words";
import { usualWord, type SiteWordsOwn } from "@/lib/site-words";
import type { SiteFonts } from "@/lib/site-type";
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { API_URL as API } from "@/lib/api";
import { InnerPage } from "./site-pages";
import { FilmTheater } from "./site-film";
import { FILM_FRAME, aboutFrame, albumFrame, albumPlace, fitOf, heroFrame as heroShape, placeOf, storyFrame, type Fit } from "@/lib/site-frames";
import { PackageBrowser, familyOf } from "./site-packages";
import { PhotoViewer } from "./site-viewer";
import { OfferCards, bookChoices } from "./site-offers";
import { liveOffers, type SiteOffer } from "@/lib/site-offer-kit";
import { albumName, longDate, photoAlt, type SiteSeo } from "@/lib/site-seo";
import { coloursOf, isDark, layoutOf, styleOf, type SiteStyle } from "@/lib/site-style";
import { packageDetail, siteTrack, type SiteTrackingIds } from "./site-tracking";
import "./site.css";

export type SitePhoto = { url: string; /** 900 px copy for phones and grids */ sm?: string | null; w: number; h: number; /** Tiny blurred preview; not sent for photos inside albums */ blur?: string };
/** A person in the studio's team (About page). */
export type SiteTeamMember = {
  id: string; name: string; role: string; photo: string | null;
  /** A member of the studio's Team (name, title and photo from their profile); none = added by hand */
  userId?: string;
  /** Their page: /team/<memberId> (only on the published site, for members of the Team) */
  memberId?: string;
};
/** One team member's own page (/team/TM-016): who they are, never their work. Left the studio: only `left`. */
export type SiteMember = {
  memberId: string; left?: boolean;
  name?: string; role?: string; photo?: string | null; crop?: SiteCrop | null; since?: number | null; about?: string | null;
  years?: string | null; weddings?: string | null; skills?: string[];
  instagram?: string | null; facebook?: string | null;
};
export type SiteStory = { id: string; title: string; date: string; cover: string | null; text: string };
/** How a photo sits in its frame: centre point in % and zoom (1 = fills the frame). */
export type SiteCrop = { x: number; y: number; z: number };
/** A photo placed differently on computers and phones: both go into the page, site.css picks one (img[data-fit]). */
export const fitProps = (f?: Fit): { style: React.CSSProperties; "data-fit"?: string } => {
  if (!f || (!f.c && !f.p)) return { style: {} };
  const c = f.c ?? MIDDLE, p = f.p ?? MIDDLE;
  if (c.x === p.x && c.y === p.y && c.z === p.z) return { style: cropStyle(c) };
  return { "data-fit": f.small ? "s" : "", style: { "--fc": `${c.x}% ${c.y}%`, "--fcz": c.z, "--fp": `${p.x}% ${p.y}%`, "--fpz": p.z } as React.CSSProperties };
};
const MIDDLE: SiteCrop = { x: 50, y: 50, z: 1 };
export const cropStyle = (c?: SiteCrop): React.CSSProperties => (c ? { objectPosition: `${c.x}% ${c.y}%`, transformOrigin: `${c.x}% ${c.y}%`, scale: c.z > 1 ? String(c.z) : undefined } : {});
export type SiteAddon = { id: string; name: string; price: number; currency: string; unit: string };
export type SiteAlbum = { id: string; title: string; tag: string; cover: string | null; photos: string[]; /** Where it was, the day (YYYY-MM-DD) and a few words (optional) */ place?: string; date?: string; text?: string };
export type SitePackage = {
  id: string; name: string; group: string; price: number; currency: string; team: string; lines: string[];
  /** Details for grouping and comparing (newer servers only). */
  days?: number; photoOnly?: boolean; hours?: number | null; photos?: number | null; /** Every photo edited */ photosAll?: boolean; trailers?: number | null; films?: number | null;
  note?: string; extras?: string[]; delivery?: string | null;
};
export type SiteContent = {
  script: string; headline: string; kicker: string; intro: string; heroPhotos: string[]; /** Slideshow photos of the Gallery White look */ slides?: string[]; /** Main Home photo on phones */ mobileSlides?: string[]; events: string[];
  aboutTitle: string; aboutText: string; aboutPhoto: string | null; albums: SiteAlbum[];
  filmUrl: string; filmTitle: string; filmPhoto: string | null; filmId?: string | null; /** No own cover: 0 = YouTube's cover, 1–3 = a moment from the film */ filmFrame?: number; showPackages: boolean; showLogo?: boolean;
  reviews: { text: string; name: string }[];
  films?: { url: string; title: string; id: string; /** Own cover photo */ cover?: string | null; /** No own cover: 0 = YouTube's cover, 1–3 = a moment */ frame?: number }[]; faqs?: { q: string; a: string }[];
  stories?: SiteStory[]; team?: SiteTeamMember[]; /** Clicking a member opens their page */ teamClick?: boolean; /** ID card QR codes */ teamQr?: boolean; hide?: string[]; /** Parts of Home, top to bottom */ homeOrder?: string[]; crop?: Record<string, SiteCrop>;
  phone: string; whatsapp: string; email: string; address: string; hours: string;
  /** The studio's town and the other towns it covers (Contact) */ city?: string; areas?: string[];
  facebook: string; instagram: string; youtube: string; footerLine: string;
  /** Own Terms / Privacy page text (empty = the standard words). See site-legal.ts for the writing rules. */
  termsText?: string; privacyText?: string;
  /** Google and sharing (older drafts may not have it) */
  seo?: SiteSeo;
  /** Facebook Pixel / Google Analytics / Tag Manager ids */
  tracking?: SiteTrackingIds;
  /** The studio's own fonts, colour, corners, buttons, headings, logo (empty = as the look) */
  style?: SiteStyle;
  /** Logos and name (the editor's copy; visitors get SiteData.brand) */
  brand?: SiteBrand;
  /** Own fonts, own wording, and the usual words in Bangla (Design → Fonts, Words) */
  fonts?: SiteFonts; words?: SiteWordsOwn; lang?: "bn";
  /** Website packages, each with its own page (empty = the studio's price list) */
  offers?: SiteOffer[];
};
export type SiteData = {
  /** The studio's plan takes the "Made with StuPanel" line off. */
  noBrand?: boolean;
  /** The studio's own domain when it works (visitors on the stupanel.com address are sent there). */
  domain?: string | null;
  /** When the published copy was made (sitemap date). */
  publishedAt?: string | null;
  /** The website is not published: only the ID card check, without menu and footer (their pages do not exist). */
  checkOnly?: boolean;
  slug: string; theme: string; studio: { name: string; logoUrl: string | null }; /** The studio's money */ currency?: string;
  /** Logos, tab icon and lettering of the name (Design → Brand). */
  brand?: BrandView;
  /** Uploaded fonts this website uses. */
  fonts?: OwnFont[];
  content: SiteContent; photos: Record<string, SitePhoto>; packages: SitePackage[]; addons?: SiteAddon[];
};

export const SITE_FONTS: Record<string, string> = {
  signature: "family=Cinzel+Decorative:wght@400;700&family=Pinyon+Script&family=Playfair+Display:ital,wght@0,400;0,500;1,400&family=Montserrat:wght@400;500;600",
  editorial: "family=Cormorant+Garamond:ital,wght@0,300;0,400;0,500;1,400&family=Jost:wght@300;400;500",
  cream: "family=Fraunces:ital,opsz,wght@0,9..144,300;0,9..144,400;1,9..144,300&family=Pinyon+Script&family=DM+Sans:wght@300;400;500",
  dark: "family=Bodoni+Moda:ital,opsz,wght@0,6..96,400;0,6..96,500;1,6..96,400&family=Pinyon+Script&family=Jost:wght@300;400;500",
  gold: "family=Playfair+Display:ital,wght@0,400;0,500;1,400&family=Pinyon+Script&family=Mulish:wght@300;400;600",
  heritage: "family=Marcellus&family=Great+Vibes&family=Lato:wght@400;700",
  holud: "family=Outfit:wght@300;400;500;600&family=Sacramento",
  mono: "family=Hanken+Grotesk:wght@300;400;500;600",
};
export const fontHref = (theme: string) => `https://fonts.googleapis.com/css2?${SITE_FONTS[theme] ?? SITE_FONTS.signature}&display=swap`;

/** Website packages shown on the Home page (Faisal 24-NOV): the first two, then "See all packages". */
export const HOME_PACKAGES = 2;

/** Today as YYYY-MM-DD in the visitor's own time (a wedding date is never in the past). */
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

/**
 * The booking form's package list: grouped the way the Packages page groups them (Wedding, Photo only…), each
 * with its price, so a long list reads at a glance. One group (or none): a plain list.
 */
function PackageOptions({ packages }: { packages: SitePackage[] }) {
  const { s } = useWords();
  const label = (p: SitePackage) => (p.price > 0 ? `${p.name} · ${money(p.price, p.currency)}` : p.name);
  const groups: [string, SitePackage[]][] = [];
  for (const p of packages) {
    const g = (p.group || "").trim();
    const at = groups.find(([n]) => n === g);
    if (at) at[1].push(p); else groups.push([g, [p]]);
  }
  if (groups.length < 2) return <>{packages.map(p => <option key={p.id} value={p.name}>{label(p)}</option>)}</>;
  return <>{groups.map(([g, list]) => (
    <optgroup key={g || "other"} label={g || s("fGroupOther")}>
      {list.map(p => <option key={p.id} value={p.name}>{label(p)}</option>)}
    </optgroup>
  ))}</>;
}

export type SitePageName = "home" | "portfolio" | "films" | "packages" | "about" | "reviews" | "faq" | "contact" | "privacy" | "terms" | "stories" | "thank-you" | "notfound" | "member";

const initials = (s: string) => s.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase()).join("") || "S";
export const money = (n: number, cur: string) => (cur === "BDT" ? `৳ ${n.toLocaleString("en-IN")}` : `${cur} ${n.toLocaleString("en-US")}`);
/** 017… (Bangladesh) → 88017…; anything else keeps its digits. */
export const waLink = (v: string) => {
  const d = v.replace(/\D/g, "").replace(/^00/, "");
  // 01712… and 1712… (Bangladesh, written without the country) → 8801712…
  return d ? `https://wa.me/${d.startsWith("0") ? "88" + d : /^1[3-9]\d{8}$/.test(d) ? "880" + d : d}` : "";
};

export const ICON = {
  fb: <path d="M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v6h4v-6h3l1-4h-4V8z" />,
  ig: <><rect x="3.5" y="3.5" width="17" height="17" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.3" cy="6.7" r=".6" /></>,
  yt: <><rect x="2.5" y="5.5" width="19" height="13" rx="4" /><path d="M10 9.5l5 2.5-5 2.5z" /></>,
  wa: <path d="M21 11.5a8.5 8.5 0 0 1-12.6 7.4L3 20l1.2-5.1A8.5 8.5 0 1 1 21 11.5z" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
  prev: <path d="M15 5l-7 7 7 7" />,
  next: <path d="M9 5l7 7-7 7" />,
  menu: <path d="M4 8h16M4 16h16" />,
};
export const Ic = ({ d, size = 18, w = 1.5 }: { d: React.ReactNode; size?: number; w?: number }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round">{d}</svg>
);

/** A photo that shows its tiny blurred copy until the real one arrives. */
export function Ph({ p, alt, eager, className, style, sizes, crop }: { p?: SitePhoto; alt: string; eager?: boolean; className?: string; style?: React.CSSProperties; /** Position and zoom chosen by the studio for this place */ crop?: Fit; /** How wide it is shown (CSS sizes); picks the small or the full copy */ sizes?: string }) {
  if (!p) return <div className={`ph ${className ?? ""}`} style={{ width: "100%", height: "100%", ...style }} aria-hidden="true" />;
  const small = p.sm && p.w > 900 ? p.sm : null, fit = fitProps(crop);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img className={`ph ${className ?? ""}`} src={p.url} srcSet={small ? `${small} 900w, ${p.url} ${p.w}w` : undefined} sizes={small ? sizes ?? "(max-width: 860px) 92vw, 50vw" : undefined}
      alt={alt} width={p.w} height={p.h} loading={eager ? "eager" : "lazy"} decoding="async" fetchPriority={eager ? "high" : undefined} data-fit={fit["data-fit"]} style={{ backgroundImage: p.blur ? `url(${p.blur})` : undefined, ...style, ...fit.style }} />
  );
}

/**
 * The picture a package shows when the studio has not chosen a photo yet: the look's own colours, a pattern and the
 * package's first letter, so a card is never an empty box. The pattern is picked from the name, so packages differ.
 */
export function AutoArt({ name, className }: { name: string; className?: string }) {
  const clean = (name || "").trim();
  let h = 0;
  for (let k = 0; k < clean.length; k++) h = (h * 31 + clean.charCodeAt(k)) >>> 0;
  const kind = h % 3;
  const letter = (clean.match(/[A-Za-z0-9\u0980-\u09FF]/)?.[0] ?? "★").toUpperCase();
  return (
    <span className={`ofauto k${kind} ${className ?? ""}`} aria-hidden="true">
      <svg className="ofautp" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice">
        {kind === 0 && Array.from({ length: 9 }, (_, k) => <circle key={k} cx="200" cy="150" r={34 + k * 26} />)}
        {kind === 1 && Array.from({ length: 16 }, (_, k) => <g key={k}><line x1={-150 + k * 44} y1="0" x2={k * 44 + 50} y2="300" /><line x1={k * 44 + 50} y1="0" x2={-150 + k * 44} y2="300" /></g>)}
        {kind === 2 && Array.from({ length: 12 }, (_, k) => <ellipse key={k} cx="200" cy="150" rx="150" ry="44" transform={`rotate(${k * 15} 200 150)`} />)}
      </svg>
      <span className="ofautf" />
      <span className="ofautl">{letter}</span>
    </span>
  );
}

/** A story's cover; a story without one (the starter guides a new site gets) shows the look's own pattern, not an empty box. */
export function StoryPic({ p, title, sizes, crop }: { p?: SitePhoto; title: string; sizes: string; crop?: Fit }) {
  return p ? <Ph p={p} alt={title} sizes={sizes} crop={crop} /> : <AutoArt name={title} className="stauto" />;
}

/** An album opens over the page, but its card is a real link: Google finds the album through it, and it can be opened in a new tab. */
const opens = (open: () => void) => (e: React.MouseEvent) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return; e.preventDefault(); open(); };

/** An album as a clean photo; its name and "View gallery" come in on hover (always shown on touch screens). */
export function AlbumCard({ a, href, photo, crop, onOpen, i, eager, count, place }: { a: SiteAlbum; /** Its size in "Two in a row" and "Big and small" */ place?: string; href: string; photo?: SitePhoto; crop?: Fit; onOpen: () => void; i: number; eager?: boolean; count?: boolean }) {
  const { w, t, s, k } = useWords();
  return (
    <a href={href} data-album={a.id} className={`alc${place ? ` ${place}` : ""}`} style={{ ["--i" as string]: Math.min(i, 9) }} onClick={opens(onOpen)} aria-label={`Open the album ${a.title}`}
      // Touch screens have no hover: the card under the finger gets the same look, and keeps it for a moment.
      onTouchStart={e => { document.querySelectorAll(".sg .alc.tch").forEach(x => x.classList.remove("tch")); e.currentTarget.classList.add("tch"); }}
      onTouchEnd={e => { const el = e.currentTarget; setTimeout(() => el.classList.remove("tch"), 1600); }}
      onTouchCancel={e => { const el = e.currentTarget; setTimeout(() => el.classList.remove("tch"), 1600); }}>
      <Ph p={photo} alt={albumName(a)} eager={eager} sizes={!place ? "(max-width: 860px) 46vw, 300px" : place === "a-s" ? "(max-width: 860px) 46vw, 320px" : place === "a-x" ? "(max-width: 860px) 92vw, 1224px" : "(max-width: 860px) 92vw, 620px"} crop={crop} />
      <span className="alo">
        <span className="alf" aria-hidden="true" />
        <span className="pf alt">{a.title}</span>
        {a.tag && <span className="cap altag">{t(count ? `${k(a.tag)}  ·  ${s("photosN", { n: a.photos.length })}` : k(a.tag))}</span>}
        <span className="cap gold alb">{w("viewGallery")}</span>
      </span>
    </a>
  );
}

/** The albums in the layout the studio chose: tall cards (as always), two in a row, or big and small ones in turn. */
export function AlbumGrid({ kind, L, albums, photos, crops, onOpen, className, style, eager = 0, count, children }: { kind: string; L: (path: string) => string; albums: SiteAlbum[]; photos: Record<string, SitePhoto>; crops?: Record<string, SiteCrop>; onOpen: (a: SiteAlbum) => void; className: string; style?: React.CSSProperties; /** How many load at once */ eager?: number; count?: boolean; children?: React.ReactNode }) {
  const n = albums.length;
  return (
    <div className={`${className}${kind === "grid" || kind === "mix" ? ` ag-${kind}` : ""}`} style={style}>
      {albums.map((a, i) => <AlbumCard key={a.id} a={a} href={L(`/portfolio/${a.id}`)} place={albumPlace(kind, i, n)} photo={photos[a.cover ?? a.photos[0] ?? ""]} crop={fitOf(crops, `album:${a.id}`, albumFrame(kind, i, n))} onOpen={() => onOpen(a)} i={i} eager={i < eager} count={count} />)}
      {children}
    </div>
  );
}

/** Gallery look: photos fill the first screen and change by themselves; arrows move by hand. */
function MonoHero({ slides, crops, name, still }: { still?: boolean; slides: SitePhoto[]; /** One per slide, in the same order */ crops?: Fit[]; name: string }) {
  const [n, setN] = useState(0);
  const count = slides.length;
  useEffect(() => {
    if (still || count < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setN(v => (v + 1) % count), 5500);
    return () => clearInterval(t);
  }, [count, still]);
  return (
    <section className="mhero" aria-label={`${name}: selected photos`}>
      {!count && <AutoArt name={name} />}
      {slides.map((p, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={p.url} src={p.url} srcSet={p.sm && p.w > 900 ? `${p.sm} 900w, ${p.url} ${p.w}w` : undefined} sizes="100vw" alt={i ? "" : `${name}: wedding photo`} className={i === n ? "on" : undefined} loading={i === 0 ? "eager" : "lazy"} fetchPriority={i === 0 ? "high" : undefined}
          {...fitProps(crops?.[i])} style={{ backgroundImage: p.blur ? `url(${p.blur})` : undefined, ...fitProps(crops?.[i]).style }} />
      ))}
      {count > 1 && <>
        <button type="button" className="mprev" aria-label="Previous photo" onClick={() => setN(v => (v - 1 + count) % count)}><Ic d={ICON.prev} size={22} w={1.2} /></button>
        <button type="button" className="mnext" aria-label="Next photo" onClick={() => setN(v => (v + 1) % count)}><Ic d={ICON.next} size={22} w={1.2} /></button>
      </>}
    </section>
  );
}

/** First five looks, computers only: more photos laid over the main Home photo, changing by themselves with a slow fade. */
function HeroSlides({ slides, crops, phone, phoneCrops, still }: { still?: boolean; slides: SitePhoto[]; crops?: Fit[]; /** Tall photos for phones; none = phones use the computer ones */ phone: SitePhoto[]; phoneCrops?: Fit[] }) {
  // 0 = the first photo. Computers: the main photo, then `slides`. Phones: `phone` when chosen, else the same as computers.
  const [n, setN] = useState(0);
  const desk = slides.length + 1;
  useEffect(() => {
    const count = phone.length && window.matchMedia("(max-width: 860px)").matches ? phone.length : desk;
    if (still || count < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setN(v => (v + 1) % count), 5000);
    return () => clearInterval(t);
  }, [desk, phone.length, still]);
  return (
    <>
      {slides.map((p, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={p.url} src={p.url} srcSet={p.sm && p.w > 900 ? `${p.sm} 900w, ${p.url} ${p.w}w` : undefined} sizes="(max-width: 860px) 92vw, 1400px" alt="" loading="lazy" className={`hsl${phone.length ? "" : " both"}${i + 1 === n ? " on" : ""}`} {...fitProps(crops?.[i])} />
      ))}
      {phone.map((p, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={p.url} src={p.sm ?? p.url} srcSet={p.sm && p.w > 900 ? `${p.sm} 900w, ${p.url} ${p.w}w` : undefined} sizes="92vw" alt="" loading="lazy" className={`hml${i === n % phone.length ? " on" : ""}`} {...fitProps(phoneCrops?.[i])} style={{ backgroundImage: p.blur ? `url(${p.blur})` : undefined, ...fitProps(phoneCrops?.[i]).style }} />
      ))}
    </>
  );
}

/** Gallery look: albums in groups of five, one large and four small, the large one changing sides; names sit under the photos. */
export function MonoAlbums({ L, albums, photos, crops, onOpen, rows }: { L: (path: string) => string; albums: SiteAlbum[]; photos: Record<string, SitePhoto>; crops?: Record<string, SiteCrop>; onOpen: (a: SiteAlbum) => void; /** Portfolio page: three in a row, all the same size */ rows?: boolean }) {
  const card = (a: SiteAlbum, i: number, big: boolean, eager?: boolean) => (
    <a href={L(`/portfolio/${a.id}`)} key={a.id} data-album={a.id} className={`mal${big ? " big" : ""}`} onClick={opens(() => onOpen(a))} aria-label={`Open the album ${a.title}`}>
      <span className="mim"><Ph p={photos[a.cover ?? a.photos[0] ?? ""]} alt={albumName(a)} eager={eager} sizes={big ? "(max-width: 860px) 92vw, 620px" : rows ? "(max-width: 860px) 92vw, 400px" : "(max-width: 860px) 46vw, 300px"} crop={fitOf(crops, `album:${a.id}`, albumFrame("mosaic", i, albums.length, rows))} /></span>
      <span className="mnm">{a.title}</span>
    </a>
  );
  if (rows) return <div className="mwork">{albums.map((a, i) => card(a, i, false, i < 3))}</div>;
  const groups: SiteAlbum[][] = [];
  for (let i = 0; i < albums.length; i += 5) groups.push(albums.slice(i, i + 5));
  return <>{groups.map((g, k) => <div key={k} className={`mgrid${k % 2 ? " flip" : ""}`}>{g.map((a, i) => card(a, k * 5 + i, i === 0))}</div>)}</>;
}

const shortDate = (d: string, lang?: string) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString(lang === "bn" ? "bn-BD" : "en-US", { day: "numeric", month: "short", year: "numeric" }) : "");
/** Gallery look: stories as plain rows, photo on the left, title and date beside it, a hairline between. */
export function MonoRows({ stories, photos, crops, L }: { stories: SiteStory[]; photos: Record<string, SitePhoto>; crops?: Record<string, SiteCrop>; L: (path: string) => string }) {
  const { s, lang } = useWords();
  return (
    <div className="mrows">
      {stories.map(x => (
        <Link key={x.id} href={L(`/stories/${x.id}`)} className="mrow">
          <span className="mri"><StoryPic p={photos[x.cover ?? ""]} title={x.title} sizes="(max-width: 860px) 92vw, 480px" crop={fitOf(crops, `story:${x.id}`, storyFrame("mono", "list"))} /></span>
          <span className="mrt">
            <span className="mrh">{x.title}</span>
            <span className="mrd">{[shortDate(x.date, lang), s("mView")].filter(Boolean).join("  ·  ")}</span>
          </span>
        </Link>
      ))}
    </div>
  );
}

/** First five looks, Home: one story told big (photo, date, title, a few lines) and the next three as a short list beside it. */
function HomeStories({ theme, stories, photos, crops, L }: { theme: string; stories: SiteStory[]; photos: Record<string, SitePhoto>; crops?: Record<string, SiteCrop>; L: (path: string) => string }) {
  const [f, ...rest] = stories;
  const { w, t, lang } = useWords();
  const excerpt = (t: string) => { const x = t.replace(/\s+/g, " ").trim(); return x.length > 180 ? `${x.slice(0, 180).replace(/\s+\S*$/, "")}…` : x; };
  return (
    <section id="stories" className="hst">
      <div className="wrap sec">
        <div style={{ textAlign: "center" }}><Heading k="stories" /></div>
        <div className={`hstg${rest.length ? "" : " one"}`}>
          <Link href={L(`/stories/${f.id}`)} className="hstf rv">
            <span className="hstp"><span className="hsti"><StoryPic p={photos[f.cover ?? ""]} title={f.title} sizes="(max-width: 860px) 92vw, 720px" crop={fitOf(crops, `story:${f.id}`, storyFrame(theme, "home"))} /></span></span>
            <span className="hstx">
              {f.date && <span className="cap hstd">{t(shortDate(f.date, lang))}</span>}
              <span className="hstt pf">{f.title}</span>
              {f.text && <span className="hste">{excerpt(f.text)}</span>}
              <span className="cap ul hstr">{w("storyRead")}</span>
            </span>
          </Link>
          {rest.length > 0 && (
            <div className="hstl">
              {rest.map(x => (
                <Link key={x.id} href={L(`/stories/${x.id}`)} className="hstrw rv">
                  <span className="hstti"><StoryPic p={photos[x.cover ?? ""]} title={x.title} sizes="160px" crop={fitOf(crops, `story:${x.id}`, storyFrame(theme, "home", 1))} /></span>
                  <span className="hstrx">
                    {x.date && <span className="cap hstd">{t(shortDate(x.date, lang))}</span>}
                    <span className="hstrt pf">{x.title}</span>
                  </span>
                </Link>
              ))}
              <Link href={L("/stories")} className="cap ol hsta">{w("storiesAll")}</Link>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

/** Gallery look, Home: photos across the whole first screen, one plain sentence, the mosaic of albums, then the stories. */
/** Every part of Home once: the studio's order first, parts it does not name after, in the usual order. */
const HOME_ORDER = ["marquee", "about", "albums", "film", "stories", "packages", "reviews"];
export function homeOrderOf(order?: string[]): string[] {
  const own = (order ?? []).filter((k, i, all) => HOME_ORDER.includes(k) && all.indexOf(k) === i);
  return [...own, ...HOME_ORDER.filter(k => !own.includes(k))];
}

/** Gallery White's first photos: its slideshow, or without one the main photos and the album covers. */
function slideIds({ content: c, photos }: SiteData) {
  const own = (c.slides ?? []).filter(id => photos[id]);
  const ids = (own.length ? own : [...c.heroPhotos, ...c.albums.map(a => a.cover ?? a.photos[0])]).filter((id, k, all): id is string => !!id && !!photos[id] && all.indexOf(id) === k).slice(0, 8);
  return { ids, own: own.length > 0 };
}

/** Gallery White writes the small line and the headline as one sentence: "The story of" + "Your wedding" → "The story of your wedding". */
const oneLine = (a: string, b: string) => [a, a && /^(Your|Our|The|A|An|Every|One|Two|Love|Weddings?)\b/.test(b) ? b[0].toLowerCase() + b.slice(1) : b].filter(Boolean).join(" ");

function MonoHome({ data, L, openAlbum, hero }: { /** Another first screen than its own slideshow */ hero?: React.ReactNode; data: SiteData; L: (path: string) => string; openAlbum: (a: SiteAlbum) => void }) {
  const { content: c, photos } = data;
  const { w, t, fit } = useWords();
  const { ids, own } = slideIds(data), lay = layoutOf(data.theme, c.style);
  const stories = (c.stories ?? []).slice(0, 6);
  const hide = c.hide ?? [];
  return (
    <>
      {hero ?? <><MonoHero still={c.style?.motion === "none"} slides={ids.map(id => photos[id])} crops={ids.map((id, i) => fitOf(c.crop, `slide:${id}`, heroShape("slides"), !own && i === 0 ? "hero0" : undefined))} name={siteName(data)} />
      <section className="wrap mst">
        <h1 className="cz" style={fit(`${c.script} ${c.headline}`)}>{t(oneLine(c.script, c.headline), "headline")}</h1>
        {c.intro && <p>{t(c.intro, "intro")}</p>}
      </section></>}
      {homeOrderOf(c.homeOrder).map(k => <Fragment key={k}>{k === "albums" ? c.albums.length > 0 && !hide.includes("albums") && (
        <section id="albums" className="wrap" style={hero ? { paddingTop: "clamp(40px,6vw,90px)" } : undefined}>
          {lay.albums === "mosaic" ? <MonoAlbums L={L} albums={c.albums.slice(0, 10)} photos={photos} crops={c.crop} onOpen={openAlbum} />
            : <AlbumGrid L={L} kind={lay.albums} className="agrid" style={{ marginBottom: 30 }} albums={c.albums.slice(0, 8)} photos={photos} crops={c.crop} onOpen={openAlbum} />}
          {c.albums.length > 5 && <div className="mmore"><Link href={L("/portfolio")} className="mlk">{w("mAllWork")}</Link></div>}
        </section>
      ) : k === "stories" ? stories.length > 0 && !hide.includes("stories") && <section className="wrap" style={{ paddingTop: "clamp(40px,6vw,90px)" }}><MonoRows stories={stories} photos={photos} crops={c.crop} L={L} /></section> : null}</Fragment>)}
      <div style={{ height: "clamp(60px,8vw,110px)" }} />
    </>
  );
}

/** Comes up from below tilted in 3D and settles flat, once, when it scrolls into view (CSS .ab3d). */
function Rise3D({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!("IntersectionObserver" in window)) { el.classList.add("in"); return; }
    const io = new IntersectionObserver(es => {
      if (es.some(e => e.isIntersecting)) { el.classList.add("in"); io.disconnect(); }
    }, { threshold: 0.18 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} className="ab3d" style={style}>{children}</div>;
}

/** A part's small line and title, by the start of their keys in site-words.ts ("albums" = albumsLine, albumsTitle). */
export function Heading({ k, light }: { k: string; light?: boolean }) {
  const { w, s, fit } = useWords();
  const line = w(`${k}Line`);
  return (
    <>
      {line && <div className="sc sch" style={light ? { color: "var(--sc2)" } : undefined}>{line}</div>}
      <h2 className="cz h2" style={fitted(fit(s(`${k}Title`)))}>{w(`${k}Title`)}</h2>
    </>
  );
}
/** No empty style="" on a page that has nothing of its own. */
const fitted = (s: React.CSSProperties) => (Object.keys(s).length ? s : undefined);

/**
 * The studio's address as tidy lines. Lines the studio typed itself stay as they are. One long line with commas
 * becomes street lines (up to about 26 letters each) and a last line "City 3900, Country". Empty parts (", ,") go,
 * and words typed all in small letters get a capital ("mizan road" → "Mizan Road").
 */
export function addressLines(a: string): string {
  const raw = (a || "").trim();
  if (!raw) return "";
  if (raw.includes("\n")) return raw.split(/\n+/).map(l => l.trim()).filter(Boolean).join("\n");
  const SMALL = new Set(["of", "and", "the", "to", "at", "in", "on", "no", "no."]);
  const cap = (w: string) => (/^[a-z][a-z.'-]{2,}$/.test(w) && !SMALL.has(w) ? w[0].toUpperCase() + w.slice(1) : w);
  const parts = raw.split(",").map(p => p.trim().replace(/\s+/g, " ")).filter(Boolean).map(p => p.split(" ").map(cap).join(" "));
  if (parts.length < 3) return parts.join(", ");
  // The end: city, country and postcode in any order → "Feni 3900, Bangladesh".
  const code = parts.findIndex((p, i) => i >= parts.length - 3 && /^\d{3,7}$/.test(p));
  let tail: string[];
  let head: string[];
  if (code >= 0) {
    const rest = parts.filter((_, i) => i !== code);
    const last2 = rest.slice(-2);
    tail = last2.length === 2 ? [`${last2[0]} ${parts[code]}`, last2[1]] : [`${last2[0]} ${parts[code]}`];
    head = rest.slice(0, -2);
  } else {
    tail = parts.slice(-2);
    head = parts.slice(0, -2);
  }
  const lines: string[] = [];
  let cur = "";
  for (const p of head) {
    if (cur && (cur.length + p.length + 2) > 26) { lines.push(`${cur},`); cur = p; }
    else cur = cur ? `${cur}, ${p}` : p;
  }
  if (cur) lines.push(`${cur},`);
  lines.push(tail.join(", "));
  return lines.join("\n");
}

/** The bottom of the page in its two other layouts: everything in the middle, or one small strip. */
function OtherFoot({ kind, data, L, more, wa, cta }: { kind: string; data: SiteData; L: (path: string) => string; more: [string, React.ReactNode][]; wa: string; /** Where its button goes; null = no button (the booking form is on this page) */ cta: string | null }) {
  const { w, s, t, fit } = useWords();
  const { content: c, studio } = data;
  const social = (c.facebook || c.instagram || c.youtube || wa) && (
    <div className="ft-s">
      {c.facebook && <a className="fic" href={c.facebook} target="_blank" rel="noopener noreferrer" aria-label="Facebook"><Ic d={ICON.fb} /></a>}
      {c.instagram && <a className="fic" href={c.instagram} target="_blank" rel="noopener noreferrer" aria-label="Instagram"><Ic d={ICON.ig} /></a>}
      {c.youtube && <a className="fic" href={c.youtube} target="_blank" rel="noopener noreferrer" aria-label="YouTube"><Ic d={ICON.yt} /></a>}
      {wa && <a className="fic" href={wa} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp"><Ic d={ICON.wa} /></a>}
    </div>
  );
  const reach = (c.phone || c.email) && <div className="ft-r">
    {c.phone && <a className="fl" href={`tel:${c.phone.replace(/[^\d+]/g, "")}`}>{c.phone}</a>}
    {c.email && <a className="fl fem" href={`mailto:${c.email}`}>{c.email}</a>}
  </div>;
  const place = (c.address || c.hours) && <div className="ft-a">{c.address && <address>{addressLines(c.address).replace(/,?\n/g, ", ")}</address>}{c.hours && <p>{c.hours}</p>}</div>;
  return (
    <footer className={`ft ft-${kind}`}>
      <div className="wrap">
        {kind === "center" && cta && <div className="ft-c">
          {s("endLine") && <div className="sc rv">{w("endLine")}</div>}
          <h2 className="cz rv" style={fit(s("endTitle"))}>{w("endTitle")}</h2>
          <Link href={cta} className="cap fbtn">{w("bookDate")}</Link>
        </div>}
        <div className="ft-m">
          <div className="cz ft-n"><SiteMark data={data} place="footer" /></div>
          {kind === "center" && c.footerLine && <p className="ft-l">{t(c.footerLine, "footerLine")}</p>}
          <nav className="ft-k" aria-label="Bottom of the page">{more.map(([h, x]) => <Link key={h} className="fl" href={h}>{x}</Link>)}</nav>
          {kind === "center" && place}
          {kind === "center" ? <>{reach}{social}</> : <div className="ft-e">{reach}{social}</div>}
        </div>
        <div className="ft-b">
          <span>© {new Date().getFullYear()} {studio.name}.{kind === "slim" && c.address ? ` ${addressLines(c.address).replace(/,?\n/g, ", ")}` : ""}{kind === "center" && s("endRights") && <> {w("endRights")}</>}</span>
          <span><Link className="fl" href={L("/privacy")}>{w("endPrivacy")}</Link><Link className="fl" href={L("/terms")}>{w("endTerms")}</Link>{!data.noBrand && <a href="https://stupanel.com" target="_blank" rel="noopener noreferrer" className="fl">Made with StuPanel</a>}</span>
        </div>
      </div>
    </footer>
  );
}

export function SiteView(p: SiteViewProps) {
  const words = useWordsOf(p.data, p.preview && p.edit);
  return <WordsProvider value={words}><SitePage {...p} /></WordsProvider>;
}

type SiteViewProps = { data: SiteData; preview?: boolean; /** In the editor with its Words tab open: texts can be pressed */ edit?: boolean; /** "" on <address>.stupanel.com; default /site/<address> */ base?: string; page?: SitePageName; albumId?: string; storyId?: string; /** One website package's own page */ offerId?: string; /** A team member's page */ member?: SiteMember; /** Opened from the ID card QR: the "verified" bar */ scan?: boolean };

function SitePage({ data, preview, edit, base, page = "home", albumId, storyId, offerId, member, scan }: SiteViewProps) {
  const { w, s, t, k, fit, type, lang } = useWords();
  const { content: c, photos, studio, packages, checkOnly: only } = data;
  const root = useRef<HTMLDivElement>(null);
  const hero = useRef<HTMLElement>(null);
  const [menu, setMenu] = useState(false);
  // The open menu takes the keyboard: focus goes to its close button.
  useEffect(() => { if (menu) (document.querySelector(".sg .mnu .x") as HTMLButtonElement | null)?.focus(); }, [menu]);
  // By its id, so the editor's preview shows an album as it is being changed.
  const [albumOpen, setAlbum] = useState<string | null>(albumId ?? null);
  const album = albumOpen ? c.albums.find(a => a.id === albumOpen) ?? null : null;
  const [shot, setShot] = useState<number | null>(null);
  const [rev, setRev] = useState(0);
  const [ask, setAsk] = useState("");
  // A slim bar with the menu and Book us comes back when the visitor scrolls up.
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    // Phones: the WhatsApp button waits until the first screen starts to move, so it never lies on "See our work" (site.css .scr).
    const on = () => { const y = window.scrollY; setStuck(y > 500 && y < last); last = y; root.current?.classList.toggle("scr", y > 60); };
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  // The opening curtain plays once per visit, not on every load.
  useLayoutEffect(() => {
    try {
      if (sessionStorage.getItem("sg-in") === data.slug) root.current?.classList.add("noin");
      else sessionStorage.setItem("sg-in", data.slug);
    } catch { /* private window */ }
  }, [data.slug]);

  useEffect(() => {
    const html = document.documentElement;
    html.style.scrollBehavior = "smooth";
    return () => { html.style.scrollBehavior = ""; };
  }, []);

  // The two hero cards follow the mouse a little (no re-render: straight to CSS).
  useEffect(() => {
    const el = hero.current;
    if (!el || !window.matchMedia("(hover:hover) and (prefers-reduced-motion:no-preference)").matches) return;
    let raf = 0;
    const move = (e: MouseEvent) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        el.style.setProperty("--mx", (((e.clientX - r.left) / r.width) - 0.5).toFixed(3));
        el.style.setProperty("--my", (((e.clientY - r.top) / r.height) - 0.5).toFixed(3));
      });
    };
    el.addEventListener("mousemove", move);
    return () => { el.removeEventListener("mousemove", move); cancelAnimationFrame(raf); };
  }, []);

  // Album and photo viewer: the phone's Back button closes them; the page behind does not scroll.
  const home = page === "home";
  /** A page of this site (keeps the preview flag). */
  const L = useCallback((path: string) => `${base ?? `/site/${data.slug}`}${path}${preview ? "?preview=1" : ""}` || "/", [base, data.slug, preview]);
  // Opening an album changes the address (so its link can be shared) without leaving the page.
  const openAlbum = (a: SiteAlbum) => { history.pushState({ sgAlbum: a.id }, "", L(`/portfolio/${a.id}`)); setAlbum(a.id); };
  const closeAlbum = useCallback(() => {
    if (history.state?.sgAlbum) history.back();
    else { setAlbum(null); setShot(null); if (albumId) history.replaceState(null, "", L("/portfolio")); }
  }, [albumId, L]);
  useEffect(() => {
    const pop = () => { setShot(null); setAlbum(null); };
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);
  useEffect(() => {
    const lock = !!album || menu;
    document.body.style.overflow = lock ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [album, menu]);
  const shots = album ? album.photos.map(id => photos[id]).filter(Boolean) : [];
  const step = useCallback((by: number) => setShot(s => (s === null || !shots.length ? s : (s + by + shots.length) % shots.length)), [shots.length]);
  useEffect(() => {
    if (!album && !menu) return;
    const key = (e: KeyboardEvent) => {
      // The photo viewer handles its own keys.
      if (e.key === "Escape" && shot === null) { if (menu) setMenu(false); else closeAlbum(); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [album, menu, shot, step, closeAlbum]);
  const closeShot = useCallback(() => setShot(null), []);

  /** A menu link, by its address. */
  const nv = (href: string, x: string) => { const at = href.replace(/\?.*$/, "").split("/").pop() ?? ""; const key = `nav${at[0]?.toUpperCase() ?? ""}${at.slice(1)}`; return s(key) === x ? w(key) : t(x); };
  const words = c.headline.split(/\s+/).filter(Boolean);
  const [aboutScript, ...aboutRest] = c.aboutTitle.split(/\s+/).filter(Boolean);
  const filmPoster = c.filmPhoto && photos[c.filmPhoto] ? photos[c.filmPhoto].url : "";
  const wa = waLink(c.whatsapp || c.phone);
  const films = c.films ?? [];
  /** The gallery look: full-screen photo, plain type, a mosaic of albums. */
  const mono = data.theme === "mono";
  const homeFamilies = Array.from(new Set(packages.map(p => familyOf(p.name).toLowerCase())));
  const homeList = packages.filter(p => homeFamilies.slice(0, HOME_PACKAGES).includes(familyOf(p.name).toLowerCase()));
  const hide = c.hide ?? [];
  const router = useRouter();
  const thanks = useCallback(() => router.push(L("/thank-you")), [router, L]);
  const nav = [
    c.albums.length ? [L("/portfolio"), s("navPortfolio")] : null, films.length || c.filmId ? [L("/films"), s("navFilms")] : null, [L("/about"), s("navAbout")],
    packages.length || liveOffers(data).length ? [L("/packages"), s("navPackages")] : null, (c.stories ?? []).length ? [L("/stories"), s("navStories")] : null,
  ].filter(Boolean) as [string, string][];
  const bookHref = home && !mono ? "#book" : L("/contact");
  // Reviews and FAQ sit in the footer and the phone menu, not the top bar (Faisal, 22-NOV).
  const more = [...nav, c.reviews.length ? [L("/reviews"), s("navReviews")] : null, (c.faqs ?? []).length ? [L("/faq"), s("navFaq")] : null, [L("/contact"), s("navContact")]].filter(Boolean) as [string, string][];
  const left = nav.slice(0, Math.ceil(nav.length / 2)), right = nav.slice(Math.ceil(nav.length / 2));
  /** Extra photos for the main Home photo (computers). */
  const heroMore = (c.slides ?? []).filter((id, k, all) => photos[id] && id !== c.heroPhotos[0] && all.indexOf(id) === k);
  /** Tall photos chosen for phones. */
  const heroPhone = (c.mobileSlides ?? []).filter((id, k, all) => photos[id] && all.indexOf(id) === k);
  const d = (s: number) => ({ animationDelay: `calc(var(--d) + ${s}s)` });
  const slot = [
    { transform: "translateY(0) rotate(0deg) scale(1)", opacity: 1, zIndex: 3 },
    { transform: "translateY(22px) rotate(3deg) scale(.96)", opacity: 0.85, zIndex: 2 },
    { transform: "translateY(44px) rotate(-3deg) scale(.92)", opacity: 0.6, zIndex: 1 },
  ];
  const nRev = c.reviews.length;
  /** The studio's own fonts, colour, corners, buttons, headings and logo place (Look → Make it yours). */
  const own = styleOf(c.style, data.theme), lay = layoutOf(data.theme, c.style);
  /** Nothing changes or moves by itself (Design → Movement). */
  const still = c.style?.motion === "none";
  const over = (home && (lay.hero === "slides" || lay.hero === "full")) || (mono && ( page === "about" && !!c.aboutPhoto && !!photos[c.aboutPhoto]));
  const name = siteName(data);
  const nameFonts = nameFontsHref(data.brand, name);
  /** The studio chose what opens the website (its logo, its name or nothing); otherwise the look's own letters. */
  const chosen = data.brand?.show?.opening, opening = !!chosen && chosen !== "letters", ownOpening = opening && chosen !== "none";

  /** The parts of Home between the top photo and the booking form; the studio orders them (Look → Home page parts). */
  const homeParts: Record<string, React.ReactNode> = !home || mono ? {} : {
    marquee: c.events.length > 0 && !hide.includes("marquee") && (
          <div aria-hidden="true" style={{ overflow: "hidden", padding: "10px 0 40px" }}>
            <div className="mq cz out">{[...c.events, ...c.events, ...c.events, ...c.events].map((e, i) => <span key={i} className={i % 2 ? "fill" : undefined}>{t(k(e))}</span>)}</div>
          </div>
        ),
    about: (<section id="about" className="wrap g2 sec">
          <div className="rv">
            {aboutRest.length > 0 && <div className="sc sch">{t(aboutScript.toLowerCase(), "aboutTitle")}</div>}
            <h2 className="cz h2" style={{ marginBottom: 26, ...fit(c.aboutTitle) }}>{t(aboutRest.length ? aboutRest.join(" ") : aboutScript, "aboutTitle")}</h2>
            {c.aboutText.split(/\n+/).filter(Boolean).map((x, i) => <p key={i} style={{ margin: "0 0 18px", maxWidth: 460 }}>{t(x, "aboutText")}</p>)}
            <a href="#book" className="cap ul" style={{ display: "inline-block", marginTop: 12 }}>{w("talk")}</a>
          </div>
          <Rise3D style={{ position: "relative", margin: "0 22px 22px 0" }}>
            <div className="frm" aria-hidden="true" style={{ position: "absolute", inset: 0, border: "1px solid var(--ac)", transform: "translate(22px, 22px)" }} />
            <div className="ph" style={{ position: "relative", aspectRatio: "4 / 4.6", overflow: "hidden" }}>
              {photos[c.aboutPhoto ?? ""] ? <Ph className="par" crop={fitOf(c.crop, "about", aboutFrame(data.theme))} p={photos[c.aboutPhoto ?? ""]} alt={`${studio.name} at work`} style={{ width: "100%", height: "100%", objectFit: "cover", transform: "scale(1.15)" }} /> : <AutoArt name={name} />}
            </div>
          </Rise3D>
        </section>),
    albums: c.albums.length > 0 && !hide.includes("albums") && (
          <section id="albums" style={{ paddingBottom: "clamp(70px,8vw,120px)" }}>
            <div className="wrap rv" style={{ textAlign: "center", marginBottom: 40 }}><Heading k="albums" /></div>
            <AlbumGrid L={L} kind={lay.albums} className="wrap agrid" albums={c.albums.slice(0, 8)} photos={photos} crops={c.crop} onOpen={openAlbum} />
            <div style={{ textAlign: "center", marginTop: 50 }}><Link href={L("/portfolio")} className="cap ol">{w("albumsAll")}</Link></div>
          </section>
        ),
    film: c.filmId && !hide.includes("film") && (
          <section id="film" style={{ background: "var(--dark)", color: "var(--ond)", padding: "clamp(70px,9vw,120px) 0" }}>
            <div className="wrap" style={{ textAlign: "center" }}>
              <Heading k="film" light />
              <div style={{ height: 40 }} />
              <FilmTheater id={c.filmId} title={c.filmTitle} big className="cine rv" poster={filmPoster || undefined} frame={c.filmFrame} posterStyle={cropStyle(placeOf(c.crop, c.filmPhoto ? "film" : "filmf", FILM_FRAME.c))} />
              {c.filmTitle && <p className="pf" style={{ margin: "34px 0 0", fontSize: 22, fontStyle: "italic" }}>{c.filmTitle}</p>}
              {films.some(f => f.id !== c.filmId) && <Link href={L("/films")} className="cap ol fmore">{w("filmMore")}</Link>}
            </div>
          </section>
        ),
    stories: (c.stories ?? []).length > 0 && !hide.includes("stories") && <HomeStories theme={data.theme} stories={(c.stories ?? []).slice(0, 4)} photos={photos} crops={c.crop} L={L} />,
    packages: liveOffers(data).length > 0 && !hide.includes("packages") ? (
          <section id="packages" className="wrap sec" style={{ textAlign: "center" }}>
            <Heading k="packages" />
            {/* Home shows the first two (the studio orders them in Website → Packages); the rest are one tap away */}
            <OfferCards data={data} L={L} limit={HOME_PACKAGES} />
            {liveOffers(data).length > HOME_PACKAGES && <div style={{ marginTop: 44 }}><Link href={L("/packages")} className="cap ol">{w("packagesAllN", { n: liveOffers(data).length })}</Link></div>}
          </section>
        ) : packages.length > 0 && !hide.includes("packages") && (
          <section id="packages" className="wrap sec" style={{ textAlign: "center" }}>
            <Heading k="packages" />
            {/* The studio's price list: the first two packages (with their versions), then the Packages page */}
            <PackageBrowser packages={homeList} heading="h3" ask={p => <a href="#book" className="cap ul" onClick={() => setAsk(p.name)}>{w("packageAsk")}</a>} />
            {homeFamilies.length > HOME_PACKAGES && <div style={{ marginTop: 44 }}><Link href={L("/packages")} className="cap ol">{w("packagesAll")}</Link></div>}
          </section>
        ),
    reviews: nRev > 0 && !hide.includes("reviews") && (
          <section id="reviews" style={{ background: "var(--panel)", padding: "clamp(70px,9vw,120px) 28px clamp(80px,9vw,130px)", textAlign: "center" }}>
            <Heading k="reviews" />
            <div style={{ height: 56 }} />
            <div className="deck" aria-live="polite">
              {c.reviews.map((r, i) => {
                const k = (i - rev + nRev) % nRev;
                return (
                  <figure key={i} className="rvw" aria-hidden={k !== 0} style={{ margin: 0, ...(slot[k] ?? { ...slot[2], opacity: 0 }) }}>
                    <blockquote className="pf" style={{ margin: "0 0 20px", fontSize: "clamp(17px,2vw,22px)", fontStyle: "italic", lineHeight: 1.55 }}>“{r.text}”</blockquote>
                    {r.name && <figcaption className="cap">{t(r.name)}</figcaption>}
                  </figure>
                );
              })}
            </div>
            {nRev > 1 && <button type="button" onClick={() => setRev((rev + 1) % nRev)} className="cap ol nrv" style={{ marginTop: 60, background: "transparent", cursor: "pointer", color: "var(--ink)", fontFamily: "var(--fm,inherit)" }}>{w("reviewNext")}</button>}
          </section>
        ),
  };

  const albumsHref = hide.includes("albums") ? L("/portfolio") : "#albums";
  const heroWords = <>
    {c.script && <div className="sc hscr" style={{ lineHeight: 1, marginLeft: 6 }}><span className="wr" style={d(0.4)}>{t(c.script, "script")}</span></div>}
    <h1 className="cz hh1" style={{ margin: "6px 0 0", lineHeight: 1.04, letterSpacing: ".04em", ...fit(c.headline) }}>
      {words.map((x, i) => (
        <span key={i}><span className="wd"><span style={d(0.7 + i * 0.15)}>{t(x, "headline")}</span></span>{words.length <= 3 ? <br /> : " "}</span>
      ))}
    </h1>
    {c.kicker && <div style={{ display: "flex", alignItems: "center", gap: 16, margin: "30px 0 26px" }}><span style={{ width: 70, height: 1, background: "var(--ac)", flex: "none" }} /><span className="cap">{t(c.kicker, "kicker")}</span></div>}
    {c.intro && <p className="hintro" style={{ margin: "0 0 34px", maxWidth: 420 }}>{t(c.intro, "intro")}</p>}
    <div className="hbtns" style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
      <a href={bookHref} className={`cap gold shine btn${c.albums.length > 0 ? " hbk" : ""}`}>{w("bookDate")}</a>
      {c.albums.length > 0 && <a href={albumsHref} className="cap ol">{w("seeAlbums")}</a>}
      {/* Phones: Book us is already in the header, so the one button here opens the work. */}
      {c.albums.length > 0 && <a href={albumsHref} className="cap gold shine btn hwk">{w("seeWork")}</a>}
    </div>
  </>;
  /** Photos of the first screen in the other layouts: the same ones, in the same order. */
  const heroIds = mono ? slideIds(data).ids : [c.heroPhotos[0], ...heroMore].filter(id => id && photos[id]);
  const heroCrop = (id: string, i: number) => fitOf(c.crop, `slide:${id}`, heroShape(lay.hero), i === 0 ? "hero0" : undefined);
  /** No photo chosen yet: the look's own picture, never an empty box. */
  const noPhoto = <AutoArt name={name} />;
  const heroSlides = (heroIds.length > 1 || heroPhone.length > 0) && <HeroSlides still={still} slides={heroIds.slice(1).map(id => photos[id])} crops={heroIds.slice(1).map((id, i) => heroCrop(id, i + 1))} phone={heroPhone.map(id => photos[id])} phoneCrops={heroPhone.map(id => fitOf(c.crop, `mslide:${id}`, { c: heroShape(lay.hero).p, p: heroShape(lay.hero).p }))} />;
  const heroOther = lay.hero !== "frame" && lay.hero !== "slides" && (
    <section className={`hx hx-${lay.hero}${isDark(coloursOf(data.theme, c.style).btn) ? " dk" : ""}`}>
      <div className="hxp">
        {photos[heroIds[0]] ? <Ph p={photos[heroIds[0]]} alt={`${studio.name}: wedding photo`} eager crop={heroIds[0] ? heroCrop(heroIds[0], 0) : undefined} sizes={lay.hero === "split" ? "(max-width: 860px) 100vw, 50vw" : "100vw"} /> : noPhoto}
        {heroSlides}
      </div>
      <div className="hxt">{heroWords}</div>
    </section>
  );
  const heroFrame = (
    <section ref={hero} className="wrap hero" style={{ paddingTop: 30, paddingBottom: 120 }}>
      <div className="hcol" style={{ position: "relative", padding: "0 40px 70px 0" }}>
        <div className="card dev hmain" style={{ aspectRatio: "3 / 2", rotate: "-1.5deg", translate: "calc(var(--mx, 0) * -14px) calc(var(--my, 0) * -10px)", transition: "translate .6s ease-out", ...d(0.35) }}>
          {photos[heroIds[0]] ? <Ph p={photos[heroIds[0]]} alt={`${studio.name}: wedding photo`} eager crop={heroIds[0] ? heroCrop(heroIds[0], 0) : undefined} sizes="(max-width: 860px) 92vw, 1400px" /> : noPhoto}
          {heroSlides}
        </div>
        <div className="card dev hsec" style={{ position: "absolute", right: 0, bottom: 0, width: "42%", aspectRatio: "3 / 3.6", rotate: "4deg", translate: "calc(var(--mx, 0) * 26px) calc(var(--my, 0) * 18px)", transition: "translate .6s ease-out", ...d(0.7) }}>
          <Ph p={photos[c.heroPhotos[1]]} alt={`${studio.name}: portrait`} eager crop={{ c: c.crop?.hero1, p: c.crop?.hero1 }} />
        </div>
        <div className="bob badge" aria-hidden="true" style={{ position: "absolute", left: -18, bottom: 18, width: 128, height: 128, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", translate: "calc(var(--mx, 0) * -30px) calc(var(--my, 0) * -22px)" }}>
          <svg className="spin" viewBox="0 0 128 128" width="128" height="128" style={{ position: "absolute", inset: 0 }}>
            <defs><path id="sgc" d="M64 64m-46 0a46 46 0 1 1 92 0a46 46 0 1 1-92 0" /></defs>
            <text fill="var(--badget)" style={{ fontFamily: "var(--fb)", fontSize: 10, letterSpacing: hasBangla(s("badge")) ? 0 : "3.4px", fontWeight: 600 }} {...(s("badge") !== usualWord("badge") ? { textLength: 285, lengthAdjust: hasBangla(s("badge")) ? "spacingAndGlyphs" : "spacing" } as const : {})}><textPath href="#sgc">{`${s("badge").toUpperCase()} ✦ ${s("badge").toUpperCase()} ✦ `}</textPath></text>
          </svg>
          <span className="sc" style={{ fontSize: 40, color: "var(--badget)", lineHeight: 1 }}>{initials(name).toLowerCase()}</span>
        </div>
      </div>
      <div className="htxt">
        {heroWords}
      </div>
    </section>
  );

  return (
    <div ref={root} id="top" lang={lang} style={data.brand?.size || type ? { ...own.style, ...type?.vars, ...(data.brand?.size ? { ["--blz" as string]: data.brand.size / 100 } : {}) } : own.style} className={`sg${data.theme && data.theme !== "signature" ? ` t-${data.theme}` : ""}${home ? " home" : " noin inner"}${over ? " ovr" : ""}${chosen === "none" ? " noopen" : ""}${own.cls}${type?.cls ?? ""}${edit ? " eds" : ""}`}>
      <link rel="stylesheet" href={fontHref(data.theme)} precedence="default" />
      {own.fontQuery && <link rel="stylesheet" href={`https://fonts.googleapis.com/css2?${own.fontQuery}&display=swap`} precedence="default" />}
      {type?.hrefs.map(h => <link key={h} rel="stylesheet" href={h} precedence="default" />)}
      {!!data.fonts?.length && <style dangerouslySetInnerHTML={{ __html: ownFontCss(data.fonts, API) }} />}
      {nameFonts && <link rel="stylesheet" href={nameFonts} precedence="default" />}
      <div className="prog" aria-hidden="true" />

      {home && !still && ownOpening && <div className="cur own" aria-hidden="true"><SiteMark data={data} place="opening" /></div>}
      {home && !still && !opening && <div className="cur" aria-hidden="true">
        <svg width="190" height="190" viewBox="0 0 200 200" fill="none">
          <circle cx="100" cy="100" r="92" stroke="var(--ac)" strokeWidth="1" />
          <path d="M100 22l14 14-14 14-14-14z" stroke="var(--ac)" strokeWidth="1" />
          <text x="100" y="118" textAnchor="middle" fill="var(--ond2)" style={{ fontFamily: "var(--fd)", fontSize: 44 }}>{initials(name)}</text>
          <text x="100" y="150" textAnchor="middle" fill="var(--ac)" style={{ fontFamily: "var(--fb)", fontSize: 9, letterSpacing: hasBangla(name) ? 0 : 5 }}>{name.toUpperCase().slice(0, 22)}</text>
        </svg>
      </div>}

      {only ? <header className="wrap" style={{ textAlign: "center", padding: "30px 0 24px" }}><SiteMark data={data} place="header" /></header> : <>
      <header className={`wrap hd${name.split(/\s+/).some(x => [...x].length > 7) ? " lng" : ""}`}>
        <button type="button" className="mbtn" aria-label="Open the menu" aria-expanded={menu} onClick={() => setMenu(true)}><Ic d={ICON.menu} size={26} /></button>
        <nav className="cap hnav" aria-label="Main" style={{ display: "flex", gap: 34 }}>{left.map(([h, x]) => <Link key={h} className="navl" href={h} aria-current={h === L(`/${page}`) ? "page" : undefined}>{nv(h, x)}</Link>)}</nav>
        <Link href={L("")} style={{ textAlign: "center", gridColumn: 2 }} aria-label={`${name}, home`}>
          <SiteMark data={data} place="header" over={over} />
        </Link>
        <div className="cap" style={{ display: "flex", gap: 30, justifyContent: "flex-end", alignItems: "center" }}>
          {right.map(([h, x]) => <Link key={h} className="navl" href={h} aria-current={h === L(`/${page}`) ? "page" : undefined}>{nv(h, x)}</Link>)}
          <Link href={bookHref} className="gold shine hbook" style={{ padding: "13px 22px" }}>{w("book")}</Link>
        </div>
      </header>

      <div className={`mnu${menu ? " on" : ""}`} aria-hidden={!menu} role="dialog" aria-modal={menu || undefined} aria-label="Menu">
        <button type="button" className="x" aria-label="Close the menu" onClick={() => setMenu(false)} tabIndex={menu ? 0 : -1}><Ic d={ICON.x} size={26} /></button>
        {[[L(""), s("navHome")] as [string, string], ...more].map(([h, x], i) => (
          <Link key={h} href={h} onClick={() => setMenu(false)} tabIndex={menu ? 0 : -1} aria-current={h === L(`/${page}`) || (page === "home" && h === L("")) ? "page" : undefined} style={{ ["--i" as string]: i }}>{nv(h, x)}</Link>
        ))}
        {/* The one thing a visitor came for, right in the menu. */}
        <Link href={bookHref} onClick={() => setMenu(false)} tabIndex={menu ? 0 : -1} className="cap mbook" style={{ ["--i" as string]: more.length + 1, marginTop: 18, fontFamily: "var(--fm,var(--fb))", padding: "15px 30px", border: "1px solid currentColor", fontSize: "calc(12px*var(--zm,1))", letterSpacing: ".2em" }}>{w("bookDate")}</Link>
      </div>
      </>}

      <main>
        {!home ? <InnerPage page={page} data={data} preview={preview} L={L} openAlbum={openAlbum} wa={wa} thanks={thanks} storyId={storyId} offerId={offerId} member={member} scan={scan} /> : mono ? <MonoHome data={data} L={L} openAlbum={openAlbum} hero={lay.hero === "slides" ? undefined : heroOther || heroFrame} /> : <>
        {heroOther || heroFrame}

        {homeOrderOf(c.homeOrder).map(k => <Fragment key={k}>{homeParts[k]}</Fragment>)}

        <section id="book" className="wrap sec">
          <div className="rv" style={{ background: "var(--card)", boxShadow: "0 30px 70px rgba(var(--sh),.16)", padding: "clamp(44px,6vw,70px) clamp(22px, 6vw, 90px)", textAlign: "center", borderTop: "4px solid var(--ac)" }}>
            <BookForm slug={data.slug} preview={preview} packages={bookChoices(data)} kinds={c.events} ask={ask} setAsk={setAsk} wa={wa} onDone={thanks} />
          </div>
        </section>
        </>}
      </main>

      {only ? null : lay.foot === "center" || lay.foot === "slim" ? <OtherFoot kind={lay.foot} data={data} L={L} more={more.map(([h, x]) => [h, nv(h, x)])} wa={wa} cta={page !== "contact" && page !== "thank-you" ? bookHref : null} />
      : lay.foot === "plain" ? (
        <footer className="wrap mft">
          <div>
            {data.brand?.show?.footer && <SiteMark data={data} place="footer" />}
            <span>© {new Date().getFullYear()} {studio.name}</span>
            <span className="mfl"><Link href={L("/privacy")}>{w("mPrivacy")}</Link><Link href={L("/terms")}>{w("mTerms")}</Link>{!data.noBrand && <a href="https://stupanel.com" target="_blank" rel="noopener noreferrer">Made with StuPanel</a>}</span>
          </div>
          <div className="mfl">
            {c.instagram && <a href={c.instagram} target="_blank" rel="noopener noreferrer">Instagram</a>}
            {c.youtube && <a href={c.youtube} target="_blank" rel="noopener noreferrer">YouTube</a>}
            {c.facebook && <a href={c.facebook} target="_blank" rel="noopener noreferrer">Facebook</a>}
            {c.phone && <a href={`tel:${c.phone.replace(/[^\d+]/g, "")}`}>{c.phone}</a>}
          </div>
        </footer>
      ) : (
      <footer style={{ background: "var(--dark)", color: "var(--ond)", position: "relative", overflow: "hidden" }}>
        {/* Not on the booking form's own page or right after sending it. */}
        {page !== "contact" && page !== "thank-you" && <div className="wrap" style={{ paddingTop: "clamp(70px,9vw,110px)", textAlign: "center" }}>
          {s("endLine") && <div className="sc rv" style={{ fontSize: "calc(clamp(34px, 3.4vw, 48px)*var(--zs,1))", lineHeight: 1, color: "var(--sc2)" }}>{w("endLine")}</div>}
          <h2 className="cz rv" style={{ margin: "4px 0 28px", fontSize: TITLE("clamp(26px, 3.2vw, 46px)"), letterSpacing: ".08em", lineHeight: 1.1, ...fit(s("endTitle")) }}>{w("endTitle")}</h2>
          <Link href={bookHref} className="cap fbtn" style={{ display: "inline-block", padding: "18px 38px", border: "1px solid var(--ond2)", color: "var(--ond2)" }}>{w("bookDate")}</Link>
        </div>}
        <div className="wrap" style={{ paddingTop: "clamp(60px,8vw,90px)" }}>
          <div className="fline" aria-hidden="true" style={{ height: 1, background: "var(--ond2)", opacity: 0.35, transformOrigin: "left" }} />
          <div className="fcols" style={{ padding: "60px 0 56px" }}>
            <div>
              <div className="cz" style={{ fontSize: 24, letterSpacing: ".14em", lineHeight: 1.2 }}><SiteMark data={data} place="footer" /></div>
              {c.footerLine && <p style={{ margin: "20px 0 0", maxWidth: 260, opacity: 0.8 }}>{t(c.footerLine, "footerLine")}</p>}
            </div>
            {(c.address || c.hours) && (
              <div>
                <div className="cap" style={{ fontSize: "calc(11px*var(--zm,1))", color: "var(--ond2)", marginBottom: 16 }}>{w("endOffice")}</div>
                {c.address && <address className="fadr">{addressLines(c.address)}</address>}
                {c.hours && <p className="fhrs">{c.hours}</p>}
              </div>
            )}
            {(c.phone || c.email || wa) && (
              <div className="fcon">
                <div className="cap" style={{ fontSize: "calc(11px*var(--zm,1))", color: "var(--ond2)", marginBottom: 16 }}>{w("endContact")}</div>
                {c.phone && <><a className="fl" href={`tel:${c.phone.replace(/[^\d+]/g, "")}`}>{c.phone}</a><br /></>}
                {c.email && <><a className="fl fem" href={`mailto:${c.email}`}>{c.email}</a><br /></>}
                {wa && <a className="fl" href={wa} target="_blank" rel="noopener noreferrer">{w("waChat")}</a>}
              </div>
            )}
            <div>
              <div className="cap" style={{ fontSize: "calc(11px*var(--zm,1))", color: "var(--ond2)", marginBottom: 16 }}>{w("endExplore")}</div>
              {more.map(([h, x]) => <span key={h}><Link className="fl" href={h}>{x}</Link><br /></span>)}
            </div>
            {(c.facebook || c.instagram || c.youtube || wa) && (
              <div>
                <div className="cap" style={{ fontSize: "calc(11px*var(--zm,1))", color: "var(--ond2)", marginBottom: 16 }}>{w("endFollow")}</div>
                <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                  {c.facebook && <a className="fic" href={c.facebook} target="_blank" rel="noopener noreferrer" aria-label="Facebook"><Ic d={ICON.fb} /></a>}
                  {c.instagram && <a className="fic" href={c.instagram} target="_blank" rel="noopener noreferrer" aria-label="Instagram"><Ic d={ICON.ig} /></a>}
                  {c.youtube && <a className="fic" href={c.youtube} target="_blank" rel="noopener noreferrer" aria-label="YouTube"><Ic d={ICON.yt} /></a>}
                  {wa && <a className="fic" href={wa} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp"><Ic d={ICON.wa} /></a>}
                </div>
              </div>
            )}
          </div>
        </div>
        <div className="wrap" style={{ position: "relative", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 20, flexWrap: "wrap", paddingTop: 22, paddingBottom: 26, fontSize: 12 }}>
          <span style={{ opacity: 0.75 }}>© {new Date().getFullYear()} {studio.name}.{s("endRights") && <> {w("endRights")}</>}</span>
          <span style={{ display: "flex", gap: 22, opacity: 0.75, flexWrap: "wrap" }}><Link className="fl" href={L("/privacy")}>{w("endPrivacy")}</Link><Link className="fl" href={L("/terms")}>{w("endTerms")}</Link>{!data.noBrand && <a href="https://stupanel.com" target="_blank" rel="noopener noreferrer" className="fl">Made with StuPanel</a>}</span>
          <a href="#top" className="cap ftop" style={{ display: "flex", alignItems: "center", gap: 12, fontSize: "calc(10px*var(--zm,1))", color: "var(--ond2)" }}>{w("endTop")}<span style={{ width: 44, height: 44, border: "1px solid var(--ond2)", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center" }}><Ic d={<path d="M12 20V5M5 11l7-7 7 7" />} size={14} w={1.6} /></span></a>
        </div>
      </footer>
      )}

      {album && (
        <div className="ab" role="dialog" aria-modal="true" aria-label={album.title}>
          <div className="abh">
            <div style={{ minWidth: 0 }}>
              {album.tag && <div className="cap" style={{ fontSize: "calc(10.5px*var(--zm,1))", color: "var(--mut)" }}>{t(k(album.tag))}</div>}
              <h1 className="pf" style={{ margin: 0, fontWeight: "inherit", fontSize: "clamp(20px,3vw,30px)", lineHeight: 1.2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{album.title}</h1>
            </div>
            <button type="button" className="abx" onClick={closeAlbum} aria-label="Close the album" autoFocus><Ic d={ICON.x} size={20} /></button>
          </div>
          {(album.place || album.date || album.text) && (
            <div className="abt">
              {(album.place || album.date) && <p className="abw">{[album.place, longDate(album.date, lang)].filter(Boolean).map((x, i) => <span key={i}>{t(x!)}</span>)}</p>}
              {album.text?.split(/\n+/).filter(Boolean).map((x, i) => <p key={i}>{t(x)}</p>)}
            </div>
          )}
          <div className="abg">
            {shots.map((p, i) => (
              <button type="button" key={p.url} onClick={() => setShot(i)} aria-label={`Open photo ${i + 1} of ${shots.length}`} className={i === 0 && p.w > p.h ? "wide" : undefined} style={{ ["--i" as string]: Math.min(i, 12) }}>
                <Ph p={p} alt={photoAlt(albumName(album), studio.name, i + 1, lang)} eager={i < 4} sizes="(max-width: 860px) 46vw, 32vw" />
              </button>
            ))}
          </div>
        </div>
      )}
      {album && shot !== null && shots[shot] && <PhotoViewer shots={shots} at={shot} title={album.title} onStep={step} onClose={closeShot} />}
      {!only && <div className={`stk${stuck ? " on" : ""}`} aria-hidden={!stuck}>
        {/* Phone: the menu button. Computer: the same links as the top of the page (Faisal, 1-DEC). */}
        <button type="button" className="mbtn2" aria-label="Open the menu" onClick={() => setMenu(true)} tabIndex={stuck ? 0 : -1}><Ic d={ICON.menu} size={24} /></button>
        <nav className="cap snav" aria-label="Main">{left.map(([h, x]) => <Link key={h} className="navl" href={h} tabIndex={stuck ? 0 : -1} aria-current={h === L(`/${page}`) ? "page" : undefined}>{nv(h, x)}</Link>)}</nav>
        <Link href={L("")} className="cz sname" tabIndex={stuck ? 0 : -1} style={{ fontSize: 17, letterSpacing: ".14em" }} aria-label={`${name}, home`}><SiteMark data={data} place="bar" /></Link>
        <div className="cap snav r">
          {right.map(([h, x]) => <Link key={h} className="navl" href={h} tabIndex={stuck ? 0 : -1} aria-current={h === L(`/${page}`) ? "page" : undefined}>{nv(h, x)}</Link>)}
          <Link href={bookHref} className="gold" tabIndex={stuck ? 0 : -1} style={{ padding: "11px 18px", fontSize: "calc(10px*var(--zm,1))" }}>{w("book")}</Link>
        </div>
      </div>}
      {wa && !album && <a className="waf" href={wa} target="_blank" rel="noopener noreferrer" aria-label="Chat on WhatsApp"><Ic d={ICON.wa} size={26} w={1.6} /></a>}
      {/* Not inside the editor's phone frame (the studio knows it is a preview there); only on the full preview page. */}
      {preview && typeof window !== "undefined" && window.self === window.top && <div className="pvb" role="status">Preview: only you can see this</div>}
    </div>
  );
}

type Ev = { kind: string; other: string; date: string; shift: string; pkg: string };
const NEW_EV: Ev = { kind: "", other: "", date: "", shift: "", pkg: "" };
/** Events offered in the form when the studio has not listed its own. */
const DEFAULT_KINDS = ["Holud", "Mehendi", "Akdh", "Wedding", "Reception", "Engagement", "Birthday"];
const OTHER = "__other";
/** What the visitor put together on the Packages page, carried to the form (this browser tab only). */
export const buildKey = (slug: string) => `sg-build-${slug}`;
export type Build = { pkg: string; addons: string[]; /** Website package: its address, its days (one event each) and the plain names of the extras */ offer?: string; days?: string[]; extras?: string[]; /** Per-day extras: the days picked */ extraDays?: Record<string, string[]> };
export function readBuild(slug: string): Build {
  try {
    const b = JSON.parse(sessionStorage.getItem(buildKey(slug)) || "null");
    const list = (v: unknown, n: number) => (Array.isArray(v) ? v.filter((x: unknown): x is string => typeof x === "string").slice(0, n) : []);
    const ed: Record<string, string[]> = {};
    if (b?.extraDays && typeof b.extraDays === "object") for (const [k, v] of Object.entries(b.extraDays as Record<string, unknown>).slice(0, 10)) ed[k.slice(0, 60)] = list(v, 7);
    return { pkg: typeof b?.pkg === "string" ? b.pkg : "", addons: list(b?.addons, 20), offer: typeof b?.offer === "string" ? b.offer : undefined, days: list(b?.days, 6), extras: list(b?.extras, 10), extraDays: ed };
  } catch { return { pkg: "", addons: [] }; }
}

const never = () => () => {};
/**
 * What this browser tab remembers (a package put together earlier, or `?package=`). The server cannot know it, so the
 * first drawing leaves it out and `kept` turns true right after: the page starts once more with it. Without this React
 * found two different pages and drew everything again (error 418, audit 23-DEC-2026).
 */
export function useKept(slug: string): boolean {
  const live = useSyncExternalStore(never, () => true, () => false);
  return useMemo(() => {
    if (!live) return false;
    const b = readBuild(slug);
    return !!b.pkg || !!b.offer || b.addons.length > 0 || !!new URLSearchParams(window.location.search).get("package");
  }, [live, slug]);
}

type BookFormProps = Parameters<typeof BookFormBody>[0];
export function BookForm(p: Omit<BookFormProps, "live">) {
  const live = useKept(p.slug);
  return <BookFormBody key={live ? "kept" : "new"} {...p} live={live} />;
}

function BookFormBody({ live, slug, preview, packages, kinds: own, ask, setAsk, wa, bare, onDone, chosen, offer }: {
  /** This tab remembers something (useKept) */ live: boolean;
  slug: string; preview?: boolean; packages: SitePackage[]; /** The studio's own events (Website → Home); empty = the usual ones */ kinds?: string[];
  ask: string; setAsk: (v: string) => void; wa: string;
  /** The page already has the heading */ bare?: boolean; /** After a sent enquiry (goes to the Thank-you page) */ onDone?: () => void;
  /** Extras picked on a package's own page (shown and sent instead of the remembered ones) */ chosen?: string[];
  /** The website package being booked: one event per day of it, and what to send with the enquiry */ offer?: { id: string; days: string[]; extras: string[]; extraDays?: Record<string, string[]> };
}) {
  const { w, s, fit, lang, k: kind } = useWords();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState("");
  // The first event's package is `ask` (set by "Ask about this"); the others keep their own.
  // A website package opens one event per day of it (Holud, Wedding…): the visitor only picks the dates.
  // A website package (from its own page, or the one remembered from it) is booked as one package for all its days
  const remembered = (): { id: string; days: string[]; extras: string[]; extraDays?: Record<string, string[]> } | undefined => {
    if (offer) return offer;
    if (!live) return undefined;
    const b = readBuild(slug);
    return b.offer && b.pkg === ask ? { id: b.offer, days: b.days ?? [], extras: b.extras ?? [], extraDays: b.extraDays } : undefined;
  };
  const locked = remembered();
  const [events, setEvents] = useState<Ev[]>(() => {
    const days = locked?.days ?? [];
    // Each event carries the package; no per-day package picker (Leads audit round 4)
    return days.length ? days.slice(0, 6).map((k, i) => ({ ...NEW_EV, kind: k.slice(0, 60), pkg: i || locked ? ask : "" })) : [NEW_EV];
  });
  const kinds = [...new Set((own ?? []).map(k => k.trim()).filter(k => k && k.length <= 60))];
  const kindList = [...new Set([...(kinds.length ? kinds : DEFAULT_KINDS), ...events.map(e => e.kind).filter(k => k && k !== OTHER)])];
  /** What goes with the enquiry for a website package: its address and the extras by their plain names */
  const pkgInfo = locked;
  const [kept, setAddons] = useState<string[]>(() => (live ? readBuild(slug).addons : []));
  const addons = chosen ?? kept;
  const setEv = (i: number, patch: Partial<Ev>) => setEvents(list => list.map((e, k) => (k === i ? { ...e, ...patch } : e)));

  const send = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const f = new FormData(form);
    // The message shows by the button; the box that needs fixing gets the cursor (on a phone it is far up the page).
    const bad = (field: string, msg: string) => {
      setErr(msg);
      const el = form.elements.namedItem(field) as HTMLInputElement | null;
      if (el?.focus) { el.focus({ preventScroll: true }); el.scrollIntoView({ behavior: "smooth", block: "center" }); }
    };
    const list = events.map((ev, i) => ({
      kind: (ev.kind === OTHER ? ev.other.trim() : ev.kind).slice(0, 60) || undefined,
      date: ev.date || undefined, shift: ev.shift || undefined, packageName: (i === 0 ? ask : ev.pkg) || undefined,
    })).filter(ev => ev.kind || ev.date || ev.shift || ev.packageName);
    const body = {
      // A number typed with a Bangla keyboard (০১৭…) is a number too.
      name: String(f.get("name") || "").trim(), phone: String(f.get("phone") || "").replace(/[০-৯]/g, d => String(d.charCodeAt(0) - 0x09e6)).trim(), email: String(f.get("email") || "").trim() || undefined,
      date: list.find(ev => ev.date)?.date, packageName: ask || undefined,
      events: list.length > 1 || list[0]?.shift || list[0]?.kind ? list : undefined, addons: addons.length ? addons : undefined,
      message: String(f.get("message") || "").trim() || undefined, website: String(f.get("website") || "") || undefined,
      ...(pkgInfo && ask ? { offerId: pkgInfo.id, extras: pkgInfo.extras.length ? pkgInfo.extras : undefined, extraDays: pkgInfo.extraDays && Object.keys(pkgInfo.extraDays).length ? pkgInfo.extraDays : undefined } : {}),
    };
    if (!body.name) return bad("name", s("eName"));
    if (body.phone.replace(/\D/g, "").length < 7) return bad("phone", s("ePhone"));
    // A Bangladesh mobile has 11 digits (01712345678); the studio needs it right to call back.
    const pd = body.phone.replace(/\D/g, "");
    if (!/^\s*(\+|00)(?!\s*880)/.test(body.phone) && ((pd.startsWith("01") && pd.length !== 11) || (pd.startsWith("8801") && pd.length !== 13))) return bad("phone", s("ePhoneBd"));
    if (body.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(body.email)) return bad("email", s("eEmail"));
    setErr("");
    const finish = () => { try { sessionStorage.removeItem(buildKey(slug)); } catch { /* private window */ } if (onDone) onDone(); else setDone(true); };
    if (preview) return finish();
    setBusy(true);
    try {
      const res = await fetch(`${API}/public/site/${slug}/enquiry`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (res.ok) {
        // A website package: its id, name and total go with the Lead (the server priced it from the published site).
        const j = (await res.json().catch(() => null)) as { offerId?: string; offerName?: string; value?: number | null; currency?: string } | null;
        siteTrack("lead", j?.offerId ? packageDetail({ id: j.offerId, name: j.offerName || body.packageName || j.offerId }, j.value, j.currency || "BDT") : { content_name: body.packageName || undefined });
        finish();
      }
      else if (res.status === 429) setErr(s("eMany"));
      else {
        // The server says what is wrong (for example the phone number); otherwise a plain message.
        const j = (await res.json().catch(() => null)) as { message?: string | string[]; code?: string } | null;
        const m = Array.isArray(j?.message) ? j?.message[0] : j?.message;
        setErr(j?.code === "offer_gone" ? s("eOffer") : res.status === 400 && m && lang !== "bn" ? m : s("eFail"));
      }
    } catch {
      setErr(s("eNet"));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="ok" role="status">
        {s("doneLine") && <div className="sc sch">{w("doneLine")}</div>}
        <h2 className="cz h2" style={{ marginBottom: 14, ...fit(s("doneTitle")) }}>{w("doneTitle")}</h2>
        <p style={{ margin: "0 auto 26px", maxWidth: 460 }}>{preview ? "This is the preview, so nothing was sent." : w("doneText")}</p>
        {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="cap ol">{w("waNow")}</a>}
      </div>
    );
  }
  return (
    <>
      {!bare && <>
        {s("formLine") && <div className="sc sch">{w("formLine")}</div>}
        <h2 className="cz h2" style={{ marginBottom: 14, letterSpacing: ".1em", ...fit(s("formTitle")) }}>{w("formTitle")}</h2>
        {s("formSub") ? <p style={{ margin: "0 auto 40px", maxWidth: 460 }}>{w("formSub")}</p> : <div style={{ height: 26 }} />}
      </>}
      <form onSubmit={send} onInput={() => { if (err) setErr(""); }} style={{ textAlign: "left" }} noValidate>
        <div className="fm2" style={{ marginTop: 0 }}>
          <label><span className="cap" style={{ fontSize: "calc(11.5px*var(--zm,1))" }}>{w("fName")}</span><input type="text" name="name" autoComplete="name" maxLength={150} required /></label>
          <label><span className="cap" style={{ fontSize: "calc(11.5px*var(--zm,1))" }}>{w("fPhone")}</span><input type="tel" name="phone" autoComplete="tel" inputMode="tel" maxLength={30} required /></label>
        </div>
        <label style={{ display: "block", marginTop: 26 }}><span className="cap" style={{ fontSize: "calc(11.5px*var(--zm,1))" }}>{w("fEmail")}</span><input type="email" name="email" autoComplete="email" inputMode="email" maxLength={255} spellCheck={false} autoCapitalize="none" /></label>
        {events.map((ev, i) => (
          <fieldset key={i} className="evr">
            <legend className="cap" style={{ fontSize: "calc(11.5px*var(--zm,1))" }}>{events.length > 1 ? w("fEventN", { n: i + 1 }) : w("fYourEvent")}</legend>
            <label className="evk"><span className="cap" style={{ fontSize: "calc(11.5px*var(--zm,1))" }}>{w("fEvent")}</span>
              <select value={ev.kind} onChange={e => setEv(i, { kind: e.target.value })}>
                <option value="">{s("fUnsure")}</option>
                {kindList.map(k => <option key={k} value={k}>{kind(k)}</option>)}
                <option value={OTHER}>{s("fOther")}</option>
              </select>
            </label>
            {ev.kind === OTHER && <label className="evo"><span className="cap" style={{ fontSize: "calc(11.5px*var(--zm,1))" }}>{w("fWhich")}</span><input type="text" value={ev.other} maxLength={60} placeholder={s("fWhichEg")} onChange={e => setEv(i, { other: e.target.value })} /></label>}
            <label className="evd"><span className="cap" style={{ fontSize: "calc(11.5px*var(--zm,1))" }}>{w("fDate")}</span><input type="date" value={ev.date} min={today()} onChange={e => setEv(i, { date: e.target.value })} /></label>
            <label className="evt"><span className="cap" style={{ fontSize: "calc(11.5px*var(--zm,1))" }}>{w("fTime")}</span>
              <select value={ev.shift} onChange={e => setEv(i, { shift: e.target.value })}>
                <option value="">{s("fUnsure")}</option>{([["Morning", "fMorning"], ["Day", "fDay"], ["Evening", "fEvening"], ["Full day", "fFullDay"]] as const).map(([v, k]) => <option key={v} value={v}>{s(k)}</option>)}
              </select>
            </label>
            {packages.length > 0 && !locked && (
              <label className="evp"><span className="cap" style={{ fontSize: "calc(11.5px*var(--zm,1))" }}>{w("fPackage")}</span>
                <select value={i === 0 ? ask : ev.pkg} onChange={e => (i === 0 ? setAsk(e.target.value) : setEv(i, { pkg: e.target.value }))}>
                  <option value="">{s("fUnsure")}</option>
                  <PackageOptions packages={packages} />
                </select>
              </label>
            )}
            {events.length > 1 && <button type="button" className="evx" aria-label={`Remove event ${i + 1}`} onClick={() => { if (i === 0) setAsk(events[1].pkg); setEvents(list => list.filter((_, k) => k !== i)); }}><Ic d={ICON.x} size={16} /></button>}
          </fieldset>
        ))}
        {locked && ask && (
          <p className="cap" style={{ fontSize: "calc(11.5px*var(--zm,1))", marginTop: 22, opacity: 0.85 }}>{w("fLocked", { name: ask })}</p>
        )}
        {events.length < 6 && <button type="button" className="cap ul evadd" style={{ marginTop: 18, fontSize: "calc(10px*var(--zm,1))" }} onClick={() => setEvents(list => [...list, NEW_EV])}>{w("fAdd")}</button>}
        {addons.length > 0 && (
          <div style={{ marginTop: 26 }}>
            <span className="cap" style={{ fontSize: "calc(11px*var(--zm,1))", display: "block", marginBottom: 8 }}>{w("fAddons")}</span>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {addons.map(a => <button type="button" key={a} className="chip" onClick={() => setAddons(l => l.filter(x => x !== a))} aria-label={`Remove ${a}`}>{a}<Ic d={ICON.x} size={12} /></button>)}
            </div>
          </div>
        )}
        <label style={{ display: "block", marginTop: 26 }}><span className="cap" style={{ fontSize: "calc(11.5px*var(--zm,1))" }}>{w("fNote")}</span><textarea name="message" maxLength={1000} placeholder={s("fNoteEg")} /></label>
        <label className="hp" aria-hidden="true">Website<input type="text" name="website" tabIndex={-1} autoComplete="off" /></label>
        {err && <p className="err" role="alert">{err}</p>}
        <div style={{ textAlign: "center", marginTop: 34 }}>
          <button type="submit" disabled={busy} className="cap gold shine btn" style={{ padding: "19px 44px", opacity: busy ? 0.6 : 1 }}>{busy ? w("fSending") : w("formSend")}</button>
        </div>
      </form>
    </>
  );
}
