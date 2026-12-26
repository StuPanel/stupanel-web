/**
 * What the draft has that visitors do not see yet: one line for each change, where it is, and how to take back only
 * that one. Shown before Publish and as the small dots in the menu.
 */
import type { SiteContent } from "@/components/site/site-view";
import type { Tab } from "./tabs";

export type Version = { theme: string; content: SiteContent };
export type Change = { id: string; tab: Tab; what: string; now?: string; /** The draft with only this change taken back */ undo: (d: Version) => Version };

/** The same whatever order the fields are in; an empty value and a missing one are the same. */
const flat = (v: unknown): string => {
  if (v === undefined || v === null || v === "" || v === false) return "";
  if (Array.isArray(v)) return v.length ? `[${v.map(x => flat(x) || "_").join(",")}]` : "";
  if (typeof v === "object") { const s = Object.keys(v as object).sort().map(k => [k, flat((v as Record<string, unknown>)[k])]).filter(([, x]) => x).map(([k, x]) => `${k}:${x}`); return s.length ? `{${s.join(",")}}` : ""; }
  return JSON.stringify(v);
};
export const same = (a: unknown, b: unknown) => flat(a) === flat(b);

type Key = keyof SiteContent;
const FIELDS: [Key | Key[], Tab, string, ("text" | "photos" | "none")?][] = [
  ["script", "home", "Small handwritten line", "text"], ["headline", "home", "Big headline", "text"], ["kicker", "home", "Line under the headline", "text"], ["intro", "home", "Short introduction", "text"],
  [["heroPhotos", "slides"], "home", "First screen photos"], ["mobileSlides", "home", "First screen photos on phones"], ["events", "home", "Moving words", "text"], ["homeOrder", "home", "Order of the Home page parts"],
  ["aboutTitle", "about", "About title", "text"], ["aboutText", "about", "About text"], ["aboutPhoto", "about", "About photo"], ["team", "about", "Team"], ["teamClick", "about", "Open a member's page on click"], ["teamQr", "about", "QR code for ID cards"],
  [["filmUrl", "filmTitle", "filmPhoto", "filmFrame"], "films", "Main film"],
  ["phone", "contact", "Phone", "text"], ["whatsapp", "contact", "WhatsApp number", "text"], ["email", "contact", "Email", "text"], ["address", "contact", "Address", "text"], ["city", "contact", "Your city", "text"], ["areas", "contact", "Other towns you cover", "text"], ["hours", "contact", "Open hours", "text"],
  ["facebook", "contact", "Facebook link", "text"], ["instagram", "contact", "Instagram link", "text"], ["youtube", "contact", "YouTube link", "text"], ["footerLine", "contact", "Line at the bottom of the page", "text"],
  ["termsText", "legal", "Terms and conditions"], ["privacyText", "legal", "Privacy policy"],
  [["brand", "showLogo"], "brand", "Logo and name"], ["words", "words", "Titles and buttons"],
  ["seo", "seo", "Google and sharing"], ["tracking", "tracking", "Ads and analytics"], ["showPackages", "packages", "Packages shown"],
];
/** Lists whose items have an id: each item is its own change. */
const BY_ID: ["albums" | "stories" | "offers", Tab, string, (x: { title?: string; name?: string }) => string][] = [
  ["albums", "albums", "Album", x => x.title ?? ""], ["stories", "stories", "Story", x => x.title ?? ""], ["offers", "packages", "Package", x => x.name ?? ""],
];
const PLAIN: ["films" | "reviews" | "faqs", Tab, string][] = [["films", "films", "More films"], ["reviews", "more", "Reviews"], ["faqs", "more", "Questions and answers"]];
export const PART_NAME: Record<string, string> = { marquee: "Moving words", albums: "Albums", film: "Wedding film", stories: "Stories", packages: "Packages", reviews: "Reviews" };
const LAYOUT = ["hero", "heroFlip", "logo", "logoFlip", "albums", "albumsFlip", "foot", "footFlip", "motion"], COLOUR = ["bg", "ink", "accent", "btn", "dark", "button", "corners"], FONT = ["font", "heading"];
const DERIVED = new Set(["filmId"]);

const put = (d: Version, patch: Partial<SiteContent>): Version => {
  const content = { ...d.content, ...patch } as Record<string, unknown>;
  for (const k of Object.keys(patch)) if (content[k] === undefined) delete content[k];
  return { ...d, content: content as SiteContent };
};
const short = (v: unknown) => { const s = (Array.isArray(v) ? v.join(", ") : String(v ?? "")).replace(/\s+/g, " ").trim(); return s ? (s.length > 60 ? `${s.slice(0, 58)}…` : s) : "Empty"; };

export function changesOf(d: Version, p: Version | null, lookName: (id: string) => string): Change[] {
  if (!p) return [];
  const a = d.content, b = p.content, out: Change[] = [], seen = new Set<string>(DERIVED);
  const add = (tab: Tab, what: string, now: string | undefined, undo: Change["undo"]) => out.push({ id: `${out.length}.${tab}.${what}.${now ?? ""}`, tab, what, now, undo });

  if (d.theme !== p.theme) add("design", "Look", lookName(d.theme), x => ({ ...x, theme: p.theme }));
  for (const [keys, tab, what, kind] of FIELDS) {
    const ks = Array.isArray(keys) ? keys : [keys];
    ks.forEach(k => seen.add(k));
    if (ks.every(k => same(a[k], b[k]))) continue;
    add(tab, what, kind === "text" ? short(a[ks[0]]) : undefined, x => put(x, Object.fromEntries(ks.map(k => [k, b[k]])) as Partial<SiteContent>));
  }
  // Parts switched on or off on Home: one line each.
  seen.add("hide");
  const h1 = a.hide ?? [], h0 = b.hide ?? [];
  for (const k of new Set([...h1, ...h0])) if (h1.includes(k) !== h0.includes(k)) {
    const off = h1.includes(k);
    add("home", `${PART_NAME[k] ?? k} ${off ? "hidden on Home" : "shown on Home"}`, undefined, x => put(x, { hide: off ? (x.content.hide ?? []).filter(y => y !== k) : [...(x.content.hide ?? []), k] }));
  }
  for (const [key, tab, one, nameOf] of BY_ID) {
    seen.add(key);
    type Item = { id: string }; const now = (a[key] ?? []) as Item[], old = (b[key] ?? []) as Item[];
    const list = (x: Version) => (x.content[key] ?? []) as Item[], save = (x: Version, l: Item[]) => put(x, { [key]: l } as Partial<SiteContent>);
    const nm = (x: Item) => nameOf(x as never).trim() || "No name yet";
    for (const x of now) {
      const was = old.find(o => o.id === x.id);
      if (!was) add(tab, `${one} added`, nm(x), v => save(v, list(v).filter(y => y.id !== x.id)));
      else if (!same(was, x)) add(tab, `${one} changed`, nm(x), v => save(v, list(v).map(y => (y.id === x.id ? was : y))));
    }
    old.forEach((x, i) => { if (!now.some(y => y.id === x.id)) add(tab, `${one} deleted`, nm(x), v => { const l = [...list(v)]; l.splice(Math.min(i, l.length), 0, x); return save(v, l); }); });
    const x1 = now.filter(x => old.some(o => o.id === x.id)).map(x => x.id), x0 = old.filter(o => now.some(x => x.id === o.id)).map(o => o.id);
    if (x1.join() !== x0.join()) add(tab, `${one === "Story" ? "Stories" : `${one}s`} in a new order`, undefined, v => { const l = list(v); return save(v, [...l.filter(y => !x0.includes(y.id)), ...x0.map(id => l.find(y => y.id === id)).filter((y): y is Item => !!y)]); });
  }
  for (const [key, tab, name] of PLAIN) {
    seen.add(key);
    if (same(a[key], b[key])) continue;
    const now = ((a[key] ?? []) as object[]).map(flat), old = ((b[key] ?? []) as object[]).map(flat);
    const more = now.filter(x => !old.includes(x)).length, less = old.filter(x => !now.includes(x)).length, both = Math.min(more, less);
    const say = [both ? `${both} changed` : "", more - both ? `${more - both} added` : "", less - both ? `${less - both} deleted` : ""].filter(Boolean).join(", ") || "New order";
    add(tab, name, say, x => put(x, { [key]: b[key] } as Partial<SiteContent>));
  }
  // The design: layout and colours are kept together in `style`.
  seen.add("style");
  const s1 = (a.style ?? {}) as Record<string, unknown>, s0 = (b.style ?? {}) as Record<string, unknown>;
  const group = (keys: string[], tab: Tab, what: string, also?: Key) => {
    if (keys.every(k => same(s1[k], s0[k])) && (!also || same(a[also], b[also]))) return;
    add(tab, what, undefined, y => { const x = also ? put(y, { [also]: b[also] } as Partial<SiteContent>) : y; const s = { ...(x.content.style ?? {}) } as Record<string, unknown>; for (const k of keys) { if (s0[k] === undefined) delete s[k]; else s[k] = s0[k]; } return put(x, { style: s as SiteContent["style"] }); });
  };
  group(LAYOUT, "layout", "Layout"); group(COLOUR, "colours", "Colours, buttons and corners");
  seen.add("fonts"); group(FONT, "fonts", "Fonts", "fonts"); group(["logoSize"], "brand", "Logo size");
  group([...new Set([...Object.keys(s1), ...Object.keys(s0)])].filter(k => ![...LAYOUT, ...COLOUR, ...FONT, "logoSize"].includes(k)), "design", "Other design settings");
  seen.add("lang");
  if (!same(a.lang, b.lang)) add("words", "Language", a.lang === "bn" ? "বাংলা" : "English", x => put(x, { lang: b.lang }));
  seen.add("crop");
  if (!same(a.crop, b.crop)) add("photos", "How photos sit in their frames", undefined, x => put(x, { crop: b.crop }));
  // Anything a newer version of StuPanel adds is never left out of the list.
  const rest = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => !seen.has(k) && !same(a[k as Key], b[k as Key]));
  if (rest.length) add("home", "Other settings", undefined, x => put(x, Object.fromEntries(rest.map(k => [k, b[k as Key]])) as Partial<SiteContent>));
  return out;
}
