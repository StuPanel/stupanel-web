/**
 * Website → Design → Brand: which logo or lettering shows in each place. Saved with the website's content (ids of
 * uploaded logos); visitors get the resolved copy from the server (stupanel-api site-brand.ts, same rules).
 */
import type { CSSProperties } from "react";
import { banglaPartner, fontByName, fontsHref, hasBangla, isScript, nearWeight, type OwnFont } from "./site-fonts";
import { isDark, isHex, layoutOf, type SiteStyle } from "./site-style";

export type Tone = "dark" | "light" | "color";
/** A logo the studio uploaded. */
export type SiteLogo = { id: string; url: string; w: number; h: number; tone: Tone; solid: boolean; cut: { url: string; w: number; h: number; tone: Tone } | null; at: string };
export type BrandPlace = "header" | "bar" | "footer";
/** Where the logo has a size of its own. */
export type LogoPlace = BrandPlace | "opening";
export type Shows = "logo" | "name" | "both";
export type NameStyle = { font?: string; size?: number; gap?: number; caps?: boolean; weight?: number; color?: string };
export type SiteBrand = {
  light?: string; dark?: string; icon?: string; cut?: string[]; /** % for every place without a size of its own */ size?: number; /** % in each place by itself */ sizes?: Partial<Record<LogoPlace, number>>; both?: "side" | "top";
  show?: Partial<Record<BrandPlace, Shows>> & { opening?: "letters" | "logo" | "name" | "none"; tab?: "logo" | "letters" };
  name?: NameStyle & { text?: string; line?: string };
};
export type ShownLogo = { url: string; w: number; h: number; tone: Tone; solid: boolean };
export type BrandView = Omit<SiteBrand, "light" | "dark" | "icon" | "cut"> & { light?: ShownLogo; dark?: ShownLogo; icon?: ShownLogo };

export const shownLogo = (b: SiteBrand | undefined, logos: SiteLogo[], id?: string): ShownLogo | undefined => {
  const l = logos.find(x => x.id === id);
  if (!l) return undefined;
  return l.cut && b?.cut?.includes(l.id) ? { ...l.cut, solid: false } : { url: l.url, w: l.w, h: l.h, tone: l.tone, solid: l.solid };
};
/** The editor's preview: ids → logos (visitors get this from the server). */
export function brandView(b: SiteBrand | undefined, logos: SiteLogo[], styled: boolean): BrandView | undefined {
  if (!b || !Object.keys(b).length) return undefined;
  const { text, line, ...style } = b.name ?? {};
  return { size: b.size, sizes: b.sizes, both: b.both, show: b.show, name: { text, line, ...(styled ? style : {}) }, light: shownLogo(b, logos, b.light), dark: shownLogo(b, logos, b.dark), icon: shownLogo(b, logos, b.icon) };
}

/** Is the page itself dark (the header and the bar sit on it)? The bottom of the page is always dark, except Gallery White's. */
export const darkPage = (theme: string, bg?: string) => (bg ? (isHex(bg) ? isDark(bg) : bg === "night") : theme === "dark");
/** Is the bottom of the page (and the opening) dark? Always, unless the studio chose a light colour for it; Gallery White's own small one is part of the page. */
export const darkFoot = (theme: string, style?: SiteStyle, opening?: boolean) => (!opening && layoutOf(theme, style).foot === "plain" ? darkPage(theme, style?.bg) : isHex(style?.dark) ? isDark(style.dark) : true);

/** The logo for a light or a dark place. With only one uploaded, a one-colour logo is turned white (or black) so it can be read. */
export function logoFor(b: { light?: ShownLogo; dark?: ShownLogo } | undefined, dark: boolean): { logo: ShownLogo; turn?: "white" | "black" } | null {
  const own = dark ? b?.dark : b?.light, other = dark ? b?.light : b?.dark;
  if (own) return { logo: own };
  if (!other) return null;
  if (!other.solid && other.tone === (dark ? "dark" : "light")) return { logo: other, turn: dark ? "white" : "black" };
  return { logo: other };
}
/**
 * The logo's box in each place on a computer (site.css "blogo"): its usual width and height, the most it may grow to,
 * and the limits of the one older size for all places. The editor's sliders use it, so a slider never has a part that
 * does nothing, and begins at the size that is really seen.
 */
type Box = { w: number; h: number; max: [number, number]; old: [number, number]; /** The older size never changed its width */ still?: boolean; top: number };
export function logoBox(place: LogoPlace, side: boolean, foot: string, headH = 54): Box {
  if (place === "header") return { w: side ? 200 : 220, h: headH, max: [side ? 245 : 374, 200], old: [side ? 245 : 374, 200], top: 300 };
  if (place === "bar") return { w: 150, h: 38, max: [side ? 216 : 240, 68], old: [150, 46], still: true, top: 200 };
  if (place === "opening") return { w: 360, h: 120, max: [1000, 480], old: [1000, 270], top: 300 };
  if (foot === "plain") return { w: 200, h: 44, max: [420, 150], old: [200, 150], still: true, top: 300 };
  if (foot === "center" || foot === "slim") return { w: 220, h: 54, max: [foot === "slim" ? 374 : 560, 200], old: [374, 200], top: 300 };
  return side ? { w: 90, h: 64, max: [120, 192], old: [120, 192], top: 300 } : { w: 200, h: 64, max: [290, 192], old: [270, 192], top: 300 };
}
/** The slider of one place: its end, and where it stands now. */
export function logoSlide(b: SiteBrand, place: LogoPlace, box: Box, logo?: { w: number; h: number }): { value: number; max: number } {
  const five = (n: number) => Math.round(n / 5) * 5, a = logo && logo.h ? logo.w / logo.h : box.w / box.h;
  /** The % at which a logo of this shape fills a box. */
  const at = (w: number, h: number) => Math.min(w, a * h) / Math.min(box.w, a * box.h) * 100;
  const max = Math.max(100, Math.min(box.top, five(at(...box.max)))), own = b.sizes?.[place], k = (b.size ?? 100) / 100;
  const seen = at(Math.min(box.w * (box.still ? 1 : k), box.old[0]), Math.min(box.h * k, box.old[1]));
  return { max, value: Math.min(max, Math.max(50, own ?? five(seen))) };
}
export const TURN: Record<"white" | "black", string> = { white: "brightness(0) invert(1)", black: "brightness(0)" };

export const nameStyled = (n?: SiteBrand["name"]) => !!n && (["font", "size", "gap", "caps", "weight", "color"] as const).some(k => n[k] !== undefined);

/** CSS variables of the studio's own lettering; what is not set keeps the look's (see .sg .nm in site.css). */
export function nameVars(n: SiteBrand["name"], text: string, own?: OwnFont[], /** The titles' font, which draws the name until it gets its own */ drawn?: { w: [number, number]; caps: boolean; gap: number }): CSSProperties {
  const v: Record<string, string> = {}, f = fontByName(n?.font, own), bn = hasBangla(text);
  if (f) {
    const base = f.group === "Modern" ? "sans-serif" : f.group === "Handwriting" ? "cursive" : "serif";
    v["--nmf"] = `'${f.name}',${bn && !f.bn ? `'${banglaPartner(f)}',` : ""}${base}`;
    v["--nmw"] = String(nearWeight(f, n?.weight ?? 400));
    // A handwriting font in capitals can't be read.
    if (n?.caps === undefined && isScript(f)) v["--nmt"] = "none";
    if (n?.gap === undefined && isScript(f)) v["--nmg"] = "0em";
  } else if (n?.weight) v["--nmw"] = String(n.weight);
  if (n?.size) v["--nmz"] = String(n.size / 100);
  if (n?.gap !== undefined) v["--nmg"] = `${n.gap / 100}em`;
  if (n?.caps !== undefined) v["--nmt"] = n.caps ? "uppercase" : "none";
  if (n?.color) v["--nmc"] = n.color;
  // How wide the name is, in letters' heights: on one line, and on two (a long word is never broken). The website
  // makes the letters smaller when the name would not fit its place, so no name or size can spoil the page.
  const words = (n?.text || text).split(/\s+/).filter(Boolean).map(w => [...w].length), all = words.reduce((a, w) => a + w + 1, -1);
  const script = isScript(f), caps = n?.caps ?? !script;
  const by = f?.w ?? drawn?.w, up = f || !drawn ? caps : drawn.caps;
  // A font whose letters were measured is never guessed narrower than it is.
  const em = (bn ? 0.62 : Math.max(drawn && !f ? 0 : script ? 0.48 : caps ? 0.78 : 0.6, by ? (up ? by[0] : by[1] * 1.08) / 100 : 0)) + (bn ? 0 : Math.max(0, n?.gap ?? (drawn && !f ? drawn.gap : script ? 0 : 14)) / 100) + ((n?.weight ?? 400) >= 600 ? 0.05 : 0);
  v["--n1"] = String(Math.round(Math.max(1, all) * em * 100) / 100);
  v["--n2"] = String(Math.round(Math.max(1, ...words, all * 0.58) * em * 100) / 100);
  return v as CSSProperties;
}
/** The font files the lettering needs. */
export function nameFontsHref(b: BrandView | SiteBrand | undefined, text: string): string | null {
  const f = fontByName(b?.name?.font);
  const bn = hasBangla(text) || hasBangla(b?.name?.line);
  if (!f && !(b && bn)) return null;
  const w = b?.name?.weight ?? 400;
  return fontsHref([...(f ? [{ name: f.name, weight: w }] : []), ...(bn ? [{ name: banglaPartner(f), weight: w }] : [])]);
}

/** Too long to stand beside a logo on a phone: the logo goes above it there. */
export const longName = (v: CSSProperties) => Number((v as Record<string, string>)["--n2"]) > 9;

export const initialsOf = (s: string) => s.split(/\s+/).filter(Boolean).slice(0, 2).map(w => [...w][0]?.toUpperCase()).join("") || "S";
/** The tab icon made of the first letters of the name. */
export function lettersIcon(name: string, bg: string, ink: string) {
  // A Bangla letter with its vowel sign is one letter to the reader, so only the first word's letter is used.
  const t = hasBangla(name) ? [...name.trim()][0] ?? "S" : initialsOf(name);
  const esc = t.replace(/[<>&"']/g, "");
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${bg}"/><text x="32" y="33" text-anchor="middle" dominant-baseline="central" font-family="Georgia,'Noto Serif Bengali',serif" font-size="${esc.length > 1 ? 30 : 38}" fill="${ink}">${esc}</text></svg>`)}`;
}
