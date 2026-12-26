/**
 * "Make it yours" for studio websites: a few chosen fonts, colours, corners, buttons, headings and logo
 * placements on top of the look, so studios in one town don't end up with the same website. Every choice is
 * a CSS variable or a class on the site's root; "theme" (or missing) keeps what the look does.
 * Collected from wedding photographers' sites Faisal likes (23-NOV-2026), with free Google fonts.
 */
import type { CSSProperties } from "react";

export type SiteStyle = {
  font?: string; accent?: string; bg?: string; corners?: string; button?: string; heading?: string; logo?: string; logoSize?: string;
  /** Layouts: first screen, albums, bottom of the page (missing = the look's own) */
  hero?: string; albums?: string; foot?: string;
  /** The layout shown the other way round (photo left instead of right…). Kept by its name, so it counts only while that layout is used and is still there when the studio comes back to it. */
  heroFlip?: string; logoFlip?: string; albumsFlip?: string; footFlip?: string;
  /** Own colours (#RRGGBB) of the text, the buttons and the dark parts */
  ink?: string; btn?: string; dark?: string;
  /** How much moves: soft or none (missing = as the look) */
  motion?: string;
};

/** Main colours of each look (site.css). sc = small titles, ond = text on the dark parts, ond2 / sc2 = its accents. */
export type LookColors = { btn: string; bg: string; ink: string; dark: string; ond: string; ac: string; sc: string; ond2: string; sc2: string };
export const LOOK_COLORS: Record<string, LookColors> = {
  signature: { btn: "#D4A843", bg: "#FEF1E4", ink: "#2A211B", dark: "#2A211B", ond: "#FEF1E4", ac: "#D4A843", sc: "#A9772A", ond2: "#F6E3B9", sc2: "#E0B95C" },
  editorial: { btn: "#151515", bg: "#FFFFFF", ink: "#151515", dark: "#151515", ond: "#FFFFFF", ac: "#151515", sc: "#6B6B6B", ond2: "#FFFFFF", sc2: "#CFCFCF" },
  cream: { btn: "#5E6F5A", bg: "#FBF7F1", ink: "#2F2A26", dark: "#3B4A3A", ond: "#FBF7F1", ac: "#5E6F5A", sc: "#5E6F5A", ond2: "#F1E3D8", sc2: "#DCE5D6" },
  dark: { btn: "#E6C58F", bg: "#0B1320", ink: "#F2EEE6", dark: "#060B14", ond: "#F2EEE6", ac: "#E6C58F", sc: "#E6C58F", ond2: "#E6C58F", sc2: "#E6C58F" },
  gold: { btn: "#0F3D36", bg: "#FAF6EE", ink: "#2A1F14", dark: "#0F3D36", ond: "#FAF6EE", ac: "#B8964A", sc: "#8A6B2A", ond2: "#F4E7C6", sc2: "#E7CF98" },
  mono: { btn: "#1A1A1A", bg: "#FFFFFF", ink: "#1A1A1A", dark: "#0B0B0B", ond: "#FFFFFF", ac: "#1A1A1A", sc: "#6F6F6F", ond2: "#FFFFFF", sc2: "#BDBDBD" },
  heritage: { btn: "#7D1F2C", bg: "#FFF9F5", ink: "#2B1013", dark: "#5A121D", ond: "#FFF3EC", ac: "#A3222F", sc: "#A3222F", ond2: "#F6DFC0", sc2: "#EFC592" },
  holud: { btn: "#33240A", bg: "#FFFBEF", ink: "#33240A", dark: "#33240A", ond: "#FFF6DC", ac: "#F2A71B", sc: "#B4560A", ond2: "#FFDD85", sc2: "#FFC94D" },
};

/** The layouts each look has by itself. slides, mosaic and plain are Gallery White's own. */
export type Layout = { hero: string; head: string; albums: string; foot: string };
export type Flips = { hero: boolean; head: boolean; albums: boolean; foot: boolean };
const USUAL: Layout = { hero: "frame", head: "center", albums: "cards", foot: "cols" };
const LOOK_LAYOUT: Record<string, Layout> = {
  mono: { hero: "slides", head: "left", albums: "mosaic", foot: "plain" },
  heritage: { hero: "split", head: "left", albums: "grid", foot: "cols" },
  holud: { hero: "split", head: "center", albums: "mix", foot: "center" },
};
export const lookLayout = (theme: string): Layout => LOOK_LAYOUT[theme] ?? USUAL;
/** What a website shows: the studio's choice, else the look's own. Gallery White's own layouts exist only there. */
export function layoutOf(theme: string, s?: SiteStyle): Layout & { flip: Flips } {
  const l = lookLayout(theme);
  const now = {
    hero: s?.hero && s.hero !== "slides" ? s.hero : l.hero,
    head: s?.logo || l.head,
    albums: s?.albums && s.albums !== "mosaic" ? s.albums : l.albums,
    foot: s?.foot || l.foot,
  };
  const flip = (k: keyof Layout, v?: string) => !!v && v === now[k] && !!SIDES[`${k}.${v}`];
  return { ...now, flip: { hero: flip("hero", s?.heroFlip), head: flip("head", s?.logoFlip), albums: flip("albums", s?.albumsFlip), foot: flip("foot", s?.footFlip) } };
}
/** Layouts with two sides: what moves, its two places, and which of them the layout has by itself. The others look the same both ways. */
export const SIDES: Record<string, { what: string; sides: [string, string]; usual: 0 | 1; /** The change is seen on phones too */ phone?: boolean }> = {
  "hero.frame": { what: "Photo", sides: ["Left", "Right"], usual: 0 },
  "hero.full": { what: "Words", sides: ["Left", "Right"], usual: 0 },
  "hero.split": { what: "Photo", sides: ["Left", "Right"], usual: 1 },
  "hero.mid": { what: "Words", sides: ["Above the photo", "Below"], usual: 0, phone: true },
  "head.left": { what: "Name", sides: ["Left", "Right"], usual: 0 },
  "head.min": { what: "Menu button", sides: ["Left", "Right"], usual: 0 },
  "albums.mix": { what: "Big photo", sides: ["Left", "Right"], usual: 0 },
  "albums.mosaic": { what: "First big photo", sides: ["Left", "Right"], usual: 0 },
  "foot.cols": { what: "Name", sides: ["Left", "Right"], usual: 0 },
  "foot.slim": { what: "Name", sides: ["Left", "Right"], usual: 0 },
  "foot.plain": { what: "Name", sides: ["Left", "Right"], usual: 0 },
};
export const HEROES = [["frame", "Photo and words"], ["full", "Full screen photo"], ["split", "Half and half"], ["mid", "Words in the middle"]] as const;
export const HEADERS = [["center", "Name in the middle"], ["left", "Name on the left"], ["stack", "Name above the menu"], ["min", "Only a menu button"]] as const;
export const ALBUM_GRIDS = [["cards", "Tall cards"], ["grid", "Two in a row"], ["mix", "Big and small"]] as const;
export const FOOTERS = [["cols", "Columns"], ["center", "Middle"], ["slim", "Small"]] as const;
export const MOTIONS = [["", "Full"], ["soft", "Soft"], ["none", "None"]] as const;

type Pair = { id: string; name: string; like: string; q: string; fd: string; fp: string; fb: string; fs?: string; fdw?: number; tt?: "none" | "uppercase"; ls?: string };
export const FONT_PAIRS: Pair[] = [
  { id: "classic", name: "Classic", like: "Cormorant + Montserrat", q: "family=Cormorant+Garamond:ital,wght@0,300;0,400;0,500;1,400&family=Montserrat:wght@400;500;600", fd: "'Cormorant Garamond',serif", fp: "'Cormorant Garamond',serif", fb: "'Montserrat',sans-serif", fdw: 400, tt: "none" },
  { id: "editorial", name: "Editorial", like: "Bodoni + Source Sans", q: "family=Bodoni+Moda:ital,opsz,wght@0,6..96,400;0,6..96,500;1,6..96,400&family=Source+Sans+3:wght@400;600", fd: "'Bodoni Moda',serif", fp: "'Bodoni Moda',serif", fb: "'Source Sans 3',sans-serif", fdw: 400, tt: "none" },
  { id: "timeless", name: "Timeless", like: "Playfair + Lato", q: "family=Playfair+Display:ital,wght@0,400;0,500;1,400&family=Lato:wght@400;700", fd: "'Playfair Display',serif", fp: "'Playfair Display',serif", fb: "'Lato',sans-serif", fdw: 400, tt: "none" },
  { id: "soft", name: "Soft", like: "Playfair + Mulish", q: "family=Playfair+Display:ital,wght@0,400;0,500;1,400&family=Mulish:wght@400;600", fd: "'Playfair Display',serif", fp: "'Playfair Display',serif", fb: "'Mulish',sans-serif", fdw: 400, tt: "none" },
  { id: "royal", name: "Royal", like: "Cinzel + Bad Script", q: "family=Cinzel:wght@400;500&family=Bad+Script&family=Playfair+Display:ital,wght@0,400;1,400&family=Montserrat:wght@400;500;600", fd: "'Cinzel',serif", fp: "'Playfair Display',serif", fb: "'Montserrat',sans-serif", fs: "'Bad Script',cursive", fdw: 400, tt: "uppercase" },
  { id: "modern", name: "Modern classic", like: "Jost + Old Standard", q: "family=Jost:wght@300;400;500&family=Old+Standard+TT:ital,wght@0,400;1,400", fd: "'Jost',sans-serif", fp: "'Old Standard TT',serif", fb: "'Jost',sans-serif", fdw: 300, tt: "uppercase", ls: ".08em" },
  { id: "film", name: "Film house", like: "Montserrat bold + Crimson", q: "family=Montserrat:wght@400;500;700&family=Crimson+Text:ital,wght@0,400;1,400", fd: "'Montserrat',sans-serif", fp: "'Crimson Text',serif", fb: "'Montserrat',sans-serif", fdw: 700, tt: "uppercase", ls: ".16em" },
  { id: "clean", name: "Clean", like: "Hanken Grotesk", q: "family=Hanken+Grotesk:wght@300;400;500;600", fd: "'Hanken Grotesk',sans-serif", fp: "'Hanken Grotesk',sans-serif", fb: "'Hanken Grotesk',sans-serif", fdw: 500, tt: "none" },
];

export const ACCENTS: { id: string; name: string; hex: string }[] = [
  { id: "ink", name: "Black", hex: "#1D1D1D" },
  { id: "forest", name: "Forest green", hex: "#132F23" },
  { id: "antique", name: "Antique gold", hex: "#B18006" },
  { id: "gold", name: "Bright gold", hex: "#D4AF37" },
  { id: "rose", name: "Terracotta rose", hex: "#CA786C" },
  { id: "slate", name: "Slate", hex: "#707070" },
  { id: "navy", name: "Navy", hex: "#1B2A4A" },
  { id: "maroon", name: "Maroon", hex: "#6E1F2B" },
];

type Bg = { id: string; name: string; swatch: string; vars: Record<string, string> };
export const BACKGROUNDS: Bg[] = [
  { id: "white", name: "White", swatch: "#FFFFFF", vars: { "--bg": "#FFFFFF", "--ink": "#1D1D1D", "--card": "#FFFFFF", "--panel": "#F5F4F1", "--ph": "#EEEDEA", "--line": "#E3E2DE", "--sh": "0,0,0" } },
  { id: "soft", name: "Soft white", swatch: "#F7F8FA", vars: { "--bg": "#F7F8FA", "--ink": "#1A202C", "--card": "#FFFFFF", "--panel": "#EEF1F5", "--ph": "#E7EAEF", "--line": "#DFE3EA", "--sh": "26,32,44" } },
  { id: "cream", name: "Cream", swatch: "#FEF1E4", vars: { "--bg": "#FEF1E4", "--ink": "#2A211B", "--card": "#FFFFFF", "--panel": "#F8E3CF", "--ph": "#E9DCCD", "--line": "#E6D2B8", "--sh": "84,56,20" } },
  { id: "night", name: "Night", swatch: "#1B1D27", vars: { "--bg": "#1B1D27", "--ink": "#F2EEE6", "--card": "#232634", "--panel": "#232634", "--ph": "#2A2D3B", "--line": "#353A4E", "--sh": "0,0,0", "--mut": "#C9C3B6", "--ond2": "#F2EEE6" } },
];

export const CORNERS = [["square", "Sharp"], ["soft", "Slightly round"], ["round", "Very round"]] as const;
export const BUTTONS = [["solid", "Filled"], ["outline", "Outline"], ["line", "Underline"]] as const;
export const HEADINGS = [["normal", "Normal letters"], ["caps", "CAPITALS"]] as const;
export const LOGO_SIZES = [["s", "Small", 40], ["m", "Medium", 54], ["l", "Large", 74]] as const;

const HEX = /^#[0-9a-fA-F]{6}$/;
/** Black or white text on a colour, whichever reads better. */
export function textOn(hex: string) {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const lum = (c: number) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  const L = 0.2126 * lum(r) + 0.7152 * lum(g) + 0.0722 * lum(b);
  return L > 0.4 ? "#141414" : "#FFFFFF";
}
/** Contrast ratio of two colours (for the "hard to read" warning). */
export function contrast(a: string, b: string) {
  const L = (hex: string) => { const n = parseInt(hex.slice(1), 16); return [16, 8, 0].map(s => { const c = ((n >> s) & 255) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }).reduce((t, c, i) => t + c * [0.2126, 0.7152, 0.0722][i], 0); };
  const [x, y] = [L(a), L(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
export const accentHex = (s?: SiteStyle) => (s?.accent ? (HEX.test(s.accent) ? s.accent : ACCENTS.find(a => a.id === s.accent)?.hex) : undefined);

export const isHex = (v?: string): v is string => !!v && HEX.test(v);
const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
/** `part` (0–1) of colour a in colour b. */
export const mix = (a: string, b: string, part: number) => { const y = rgb(b); return `#${rgb(a).map((v, i) => Math.round(v * part + y[i] * (1 - part)).toString(16).padStart(2, "0")).join("").toUpperCase()}`; };
export const isDark = (hex: string) => contrast("#FFFFFF", hex) >= contrast("#141414", hex);
/** Black or white, whichever is easier to read on a colour. */
export const bestOn = (hex: string) => (contrast("#FFFFFF", hex) >= contrast("#141414", hex) ? "#FFFFFF" : "#141414");
/** The first of these that can be read on `on`; the last one if none can. */
const readable = (on: string, need: number, ...c: string[]) => c.find(x => contrast(x, on) >= need) ?? c[c.length - 1];

export type Colours = LookColors & { btnt: string };
/** The colours a website really uses: the studio's own, else the look's, kept readable on each other. */
export function coloursOf(theme: string, s?: SiteStyle): Colours {
  const look = LOOK_COLORS[theme] ?? LOOK_COLORS.gold, set = BACKGROUNDS.find(b => b.id === s?.bg)?.vars;
  const bg = isHex(s?.bg) ? s.bg : set?.["--bg"] ?? look.bg, own = accentHex(s), dark = isHex(s?.dark) ? s.dark : look.dark;
  const ink = isHex(s?.ink) ? s.ink : set?.["--ink"] ?? (contrast(look.ink, bg) >= 7 ? look.ink : bestOn(bg));
  // A page of a new colour must not swallow the look's own buttons.
  const btn = isHex(s?.btn) ? s.btn : own ?? (isHex(s?.bg) ? readable(bg, 1.6, look.btn, look.ac, ink) : look.btn), ond = isHex(s?.dark) ? readable(dark, 7, look.ond, bestOn(dark)) : look.ond;
  const newPage = isHex(s?.bg) || s?.bg === "night";
  return {
    bg, ink, dark, ond, btn, btnt: isHex(s?.btn) || btn !== (own ?? look.btn) ? bestOn(btn) : textOn(btn),
    ac: own ?? (newPage ? readable(bg, 1.6, look.ac, look.sc, ink) : look.ac),
    sc: own ?? (newPage ? readable(bg, 3.6, look.sc, look.ac, mix(ink, bg, 0.75)) : look.sc),
    ond2: isHex(s?.dark) ? readable(dark, 4.5, look.ond2, ond) : look.ond2,
    sc2: isHex(s?.dark) ? readable(dark, 3, look.sc2, ond) : look.sc2,
  };
}
/** CSS variables of the studio's own colours; only what was changed. */
function colourVars(theme: string, s: SiteStyle): Record<string, string> {
  const c = coloursOf(theme, s), v: Record<string, string> = {}, page = isHex(s.bg);
  if (page) {
    const night = isDark(c.bg);
    Object.assign(v, {
      "--bg": c.bg, "--ink": c.ink, "--ac": c.ac, "--sc": c.sc, "--card": night ? mix("#FFFFFF", c.bg, 0.07) : mix("#FFFFFF", c.bg, 0.7),
      "--panel": mix(c.ink, c.bg, 0.06), "--ph": mix(c.ink, c.bg, 0.12), "--line": mix(c.ink, c.bg, 0.18), "--sh": night ? "0,0,0" : rgb(mix(c.ink, c.bg, 0.8)).join(","),
    });
  } else if (isHex(s.ink)) v["--ink"] = c.ink;
  if (page || isHex(s.ink)) v["--mut"] = readable(c.bg, 4.5, mix(c.ink, c.bg, 0.72), c.ink);
  if (isHex(s.btn) || (page && !s.accent && c.btn !== (LOOK_COLORS[theme] ?? LOOK_COLORS.gold).btn)) Object.assign(v, { "--btn": c.btn, "--btnt": c.btnt });
  if (isHex(s.dark)) Object.assign(v, { "--dark": c.dark, "--ond": c.ond, "--ond2": c.ond2, "--sc2": c.sc2 });
  // The play button and the button beside the film stand on the dark part: a button of nearly the same colour would vanish.
  if (isHex(s.btn) || isHex(s.dark)) { const f = readable(c.dark, 1.8, c.btn, c.sc2); Object.assign(v, { "--fbt": f, "--fbtt": bestOn(f) }); }
  return v;
}

/** Root class names, CSS variables and the extra Google Fonts query for a site's own style. */
export function styleOf(s: SiteStyle | undefined, theme: string) {
  const cls: string[] = [];
  const vars: Record<string, string> = {};
  let fontQuery: string | null = null;
  const look = lookLayout(theme), lay = layoutOf(theme, s);
  // The six first looks place their name by themselves in site.css.
  if (s?.logo || look.head !== "center" && theme !== "mono") cls.push(`st-l-${lay.head}`);
  if (!s) return { cls: cls.length ? ` ${cls.join(" ")}` : "", style: undefined as CSSProperties | undefined, fontQuery };
  for (const [k, on] of Object.entries(lay.flip)) if (on) cls.push(`fl-${k}-${lay[k as keyof Layout]}`);
  const pair = FONT_PAIRS.find(p => p.id === s.font);
  if (pair) {
    fontQuery = pair.q;
    Object.assign(vars, { "--fd": pair.fd, "--fp": pair.fp, "--fb": pair.fb, "--fdw": String(pair.fdw ?? 400), "--tt": pair.tt ?? "none" });
    if (pair.fs) vars["--fs"] = pair.fs;
    if (pair.ls) { vars["--hls"] = pair.ls; cls.push("st-ls"); }
    cls.push("st-font");
  }
  const bg = BACKGROUNDS.find(b => b.id === s.bg);
  if (bg) { Object.assign(vars, bg.vars); cls.push(`st-bg-${bg.id}`); }
  const ac = accentHex(s);
  if (ac) { cls.push("st-ac"); Object.assign(vars, { "--ac": ac, "--btn": ac, "--btnt": textOn(ac), "--badge": ac, "--badget": textOn(ac), "--sc": ac }); }
  // The ready "Night" page: small titles and lines made for a light page would nearly vanish on it.
  if (s.bg === "night" && !ac) { const c = coloursOf(theme, s); Object.assign(vars, { "--sc": c.sc, "--ac": c.ac }); }
  const mine = colourVars(theme, s);
  if (Object.keys(mine).length) {
    Object.assign(vars, mine);
    cls.push("st-own");
    if (isHex(s.bg)) cls.push(isDark(s.bg) ? "st-night" : "st-day");
    if (mine["--fbt"]) cls.push("st-fb");
  }
  if (s.motion === "soft" || s.motion === "none") cls.push(`mo-${s.motion}`);
  if (CORNERS.some(([id]) => id === s.corners)) cls.push(`st-r-${s.corners}`);
  if (s.button === "solid" || s.button === "outline" || s.button === "line") cls.push(`st-b-${s.button}`);
  if (s.heading === "normal") { vars["--tt"] = "none"; cls.push("st-h-normal"); }
  if (s.heading === "caps") { vars["--tt"] = "uppercase"; cls.push("st-h-caps"); }
  const size = LOGO_SIZES.find(x => x[0] === s.logoSize);
  if (size) vars["--logoh"] = `${size[2]}px`;
  return { cls: cls.length ? ` ${cls.join(" ")}` : "", style: (Object.keys(vars).length ? vars : undefined) as CSSProperties | undefined, fontQuery };
}

const pickOne = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];
/** Ready sets of colours that go together (Design → Colours). */
export const COLOUR_SETS: { name: string; bg: string; ink: string; accent: string; btn: string; dark: string }[] = [
  { name: "Emerald and gold", bg: "#FAF6EE", ink: "#2A1F14", accent: "#B8964A", btn: "#0F3D36", dark: "#0F3D36" },
  { name: "Bridal red", bg: "#FFF9F5", ink: "#2B1013", accent: "#A3222F", btn: "#7D1F2C", dark: "#5A121D" },
  { name: "Marigold", bg: "#FFFBEF", ink: "#33240A", accent: "#C9640F", btn: "#33240A", dark: "#33240A" },
  { name: "Black and white", bg: "#FFFFFF", ink: "#161616", accent: "#161616", btn: "#161616", dark: "#161616" },
  { name: "Sage", bg: "#F6F7F2", ink: "#26302A", accent: "#5E7256", btn: "#4A5E43", dark: "#2F3D2C" },
  { name: "Rose", bg: "#FFF7F6", ink: "#3A2226", accent: "#B4566A", btn: "#8E3B4E", dark: "#4B1F2A" },
  { name: "Navy", bg: "#F6F8FB", ink: "#18233A", accent: "#9A7434", btn: "#1B2A4A", dark: "#141F38" },
  { name: "Night and champagne", bg: "#0B1320", ink: "#F2EEE6", accent: "#E6C58F", btn: "#E6C58F", dark: "#060B14" },
  { name: "Wine night", bg: "#1D0D12", ink: "#F6E9E6", accent: "#E0A86B", btn: "#E0A86B", dark: "#12070B" },
];
export const setOf = (s?: SiteStyle) => COLOUR_SETS.find(c => c.bg === s?.bg && c.ink === s.ink && c.accent === s.accent && c.btn === s.btn && c.dark === s.dark);

/** "Make one for me": a random mix that still looks right (light pages most of the time). */
export function randomStyle(prev?: SiteStyle): SiteStyle {
  for (let i = 0; i < 6; i++) {
    const { name, ...colours } = pickOne([...COLOUR_SETS, ...COLOUR_SETS.filter(c => !isDark(c.bg))]);
    if (name === setOf(prev)?.name) continue;
    const s: SiteStyle = {
      ...colours,
      font: pickOne(FONT_PAIRS).id,
      corners: pickOne(["square", "square", "soft", "round"]),
      button: pickOne(["solid", "solid", "outline"]),
      logo: pickOne(HEADERS)[0], hero: pickOne(HEROES)[0], albums: pickOne(ALBUM_GRIDS)[0], foot: pickOne(FOOTERS)[0],
      logoSize: prev?.logoSize, motion: prev?.motion,
    };
    if (SIDES[`hero.${s.hero}`] && Math.random() < 0.4) s.heroFlip = s.hero;
    if (SIDES[`albums.${s.albums}`] && Math.random() < 0.4) s.albumsFlip = s.albums;
    return Object.fromEntries(Object.entries(s).filter(([, v]) => v)) as SiteStyle;
  }
  return { font: "classic", accent: "ink", corners: "square", button: "solid", logo: "center" };
}
