/**
 * Website → Design → Fonts: the studio's own fonts for titles, small lines, text, and menus and buttons, on top of the
 * look (Faisal 23-DEC-2026). Nothing set and no own words = nothing here runs and the website stays as it was.
 */
import { banglaPartner, fontByName, fontsHref, hasBangla, isScript, nearWeight, stackOf, type OwnFont, type SiteFont } from "./site-fonts";
import { FONT_PAIRS, type SiteStyle } from "./site-style";
import type { SiteWordsOwn } from "./site-words";

export type FontRole = "title" | "line" | "text" | "menu";
export type RoleStyle = { font?: string; size?: number; weight?: number; gap?: number; caps?: boolean };
export type SiteFonts = Partial<Record<FontRole, RoleStyle>> & { /** Bangla letters of titles and small lines */ bn?: string };

type Kit = { title: string; line: string; names: string; text: string; weight: number; caps: boolean; gap: number };
/** The fonts of each look (site.css). */
export const LOOK_FONTS: Record<string, Kit> = {
  signature: { title: "Cinzel Decorative", line: "Pinyon Script", names: "Playfair Display", text: "Montserrat", weight: 400, caps: true, gap: 12 },
  editorial: { title: "Cormorant Garamond", line: "Cormorant Garamond", names: "Cormorant Garamond", text: "Jost", weight: 300, caps: true, gap: 20 },
  cream: { title: "Fraunces", line: "Pinyon Script", names: "Fraunces", text: "DM Sans", weight: 300, caps: false, gap: 0 },
  dark: { title: "Bodoni Moda", line: "Pinyon Script", names: "Bodoni Moda", text: "Jost", weight: 400, caps: true, gap: 12 },
  gold: { title: "Playfair Display", line: "Pinyon Script", names: "Playfair Display", text: "Mulish", weight: 400, caps: true, gap: 10 },
  mono: { title: "Hanken Grotesk", line: "Hanken Grotesk", names: "Hanken Grotesk", text: "Hanken Grotesk", weight: 600, caps: false, gap: -2 },
  heritage: { title: "Marcellus", line: "Great Vibes", names: "Marcellus", text: "Lato", weight: 400, caps: false, gap: 1 },
  holud: { title: "Outfit", line: "Sacramento", names: "Outfit", text: "Outfit", weight: 500, caps: false, gap: -1 },
};
const familyIn = (stack: string) => /'([^']+)'/.exec(stack)?.[1] ?? "";
/** What the look, with the studio's font pair and heading choice, uses now. */
export function kitOf(theme: string, style?: SiteStyle): Kit {
  const look = LOOK_FONTS[theme] ?? LOOK_FONTS.signature, pair = FONT_PAIRS.find(p => p.id === style?.font);
  const caps = style?.heading === "caps" ? true : style?.heading === "normal" ? false : pair ? pair.tt === "uppercase" : look.caps;
  if (!pair) return { ...look, caps };
  return { title: familyIn(pair.fd), line: pair.fs ? familyIn(pair.fs) : look.line, names: familyIn(pair.fp), text: familyIn(pair.fb), weight: pair.fdw ?? 400, caps, gap: pair.ls ? Math.round(parseFloat(pair.ls) * 100) : look.gap };
}

type Has = { fonts?: SiteFonts; words?: SiteWordsOwn; lang?: string; style?: SiteStyle };
/** Has the studio changed fonts or words? Only then may anything about the letters differ from the look. */
export const typeOn = (c: Has) => !!(c.lang || (c.fonts && Object.keys(c.fonts).length) || (c.words && Object.keys(c.words).length));

export type TypeView = { cls: string; vars: Record<string, string>; hrefs: string[]; /** How wide a word is in a title, in letters' heights */ wide: (word: string) => number; /** What draws the titles */ drawn: { w: [number, number]; caps: boolean; gap: number } };

const wideOf = (word: string, f: SiteFont, caps: boolean, more: number) => hasBangla(word)
  ? [...word].filter(ch => !/[\u0981\u09BC\u09C1-\u09C4\u09CD]/.test(ch)).length * 0.62
  : [...word].reduce((n, ch) => n + (caps || /[A-Z0-9]/.test(ch) ? f.w[0] : f.w[1]) / 100 + more, 0);
/** The same for a website whose fonts were not changed: the look's own title font. */
export function lookWide(theme: string, style?: SiteStyle) {
  const kit = kitOf(theme, style), f = fontByName(kit.title);
  return (word: string) => (f ? wideOf(word, f, kit.caps, Math.max(0, kit.gap) / 100 + (kit.weight >= 600 ? 0.05 : 0)) : 0);
}

/** Classes, CSS variables and font files of the studio's own fonts. null = nothing changed. */
export function typeOf(theme: string, c: Has, own?: OwnFont[]): TypeView | null {
  if (!typeOn(c)) return null;
  const f = c.fonts ?? {}, kit = kitOf(theme, c.style), vars: Record<string, string> = {}, cls = ["fx"];
  const pick = (ref?: string) => fontByName(ref, own);
  const want: { name: string; weight?: number }[] = [];
  const need = (x: SiteFont, ...weights: number[]) => { for (const w of weights) want.push({ name: x.name, weight: nearWeight(x, w) }); };
  const bangla = pick(f.bn);

  // Titles
  const title = pick(f.title?.font), script = isScript(title);
  const bnT = bangla ?? fontByName(title?.bn ? title.name : banglaPartner(title ?? fontByName(kit.title)), own)!;
  const wT = title ? nearWeight(title, f.title?.weight ?? kit.weight) : f.title?.weight;
  if (script) cls.push("fx-s");
  vars["--fd"] = title ? stackOf(title, bnT.name) : stackOf(fontByName(kit.title)!, bnT.name);
  if (title) { need(title, wT!); cls.push("fx-t"); }
  // The look's own file has only the weights it needs; another thickness is loaded beside it.
  else if (wT) need(fontByName(kit.title)!, wT);
  if (wT) { vars["--fdw"] = String(title ? wT : nearWeight(fontByName(kit.title), wT)); cls.push("fx-tw"); }
  // Names of albums, packages and couples follow the titles; a handwriting or very wide font would make them hard to read.
  const names = title && !script && title.w[1] < 60 ? title : undefined;
  vars["--fp"] = stackOf(names ?? fontByName(kit.names)!, bnT.name);
  if (names) { need(names, 400); cls.push("fx-n"); }
  const caps = f.title?.caps ?? (script ? false : kit.caps), gap = f.title?.gap ?? (script ? 0 : undefined);
  if (f.title?.caps !== undefined || script) { vars["--tt"] = caps ? "uppercase" : "none"; cls.push("fx-tc"); }
  if (gap !== undefined) { vars["--tgap"] = `${gap / 100}em`; cls.push("fx-tg"); }
  if (f.title?.size) vars["--zt"] = String(f.title.size / 100);
  need(bnT, wT ?? kit.weight, 400);

  // The small line above a title
  const lineF = pick(f.line?.font), bnL = bangla ?? (lineF?.bn ? lineF : bnT);
  vars["--fs"] = stackOf(lineF ?? fontByName(kit.line)!, bnL.name);
  if (lineF) { need(lineF, f.line?.weight ?? 400); cls.push("fx-l"); }
  if (f.line?.weight) { vars["--lnw"] = String(nearWeight(lineF ?? fontByName(kit.line), f.line.weight)); if (!lineF) need(fontByName(kit.line)!, f.line.weight); cls.push("fx-lw"); }
  if (f.line?.gap !== undefined) { vars["--lgap"] = `${f.line.gap / 100}em`; cls.push("fx-lg"); }
  if (f.line?.caps !== undefined) { vars["--lt"] = f.line.caps ? "uppercase" : "none"; cls.push("fx-lc"); }
  if (f.line?.size) vars["--zs"] = String(f.line.size / 100);
  need(bnL, f.line?.weight ?? 400);

  // Text, then menus and buttons (they follow the text's font until they get their own)
  const reading = fontByName("Hind Siliguri")!;
  const text = pick(f.text?.font), bnX = text?.bn ? text : reading;
  vars["--fb"] = stackOf(text ?? fontByName(kit.text)!, bnX.name);
  if (text) need(text, f.text?.weight ?? 400, 600);
  if (f.text?.weight) { vars["--xw"] = String(nearWeight(text ?? fontByName(kit.text), f.text.weight)); if (!text) need(fontByName(kit.text)!, f.text.weight); cls.push("fx-xw"); }
  if (f.text?.size) vars["--zx"] = String(f.text.size / 100);
  need(bnX, 400, 600);

  const menu = pick(f.menu?.font), bnM = menu?.bn ? menu : bnX;
  if (menu) { vars["--fm"] = stackOf(menu, bnM.name); need(menu, f.menu?.weight ?? 600, 400); need(bnM, 600); }
  if (f.menu?.weight) { vars["--mw"] = String(nearWeight(menu ?? text ?? fontByName(kit.text), f.menu.weight)); if (!menu) need(text ?? fontByName(kit.text)!, f.menu.weight); cls.push("fx-mw"); }
  if (f.menu?.gap !== undefined) { vars["--mgap"] = `${f.menu.gap / 100}em`; cls.push("fx-mg"); }
  if (f.menu?.caps !== undefined) { vars["--mt"] = f.menu.caps ? "uppercase" : "none"; cls.push("fx-mc"); }
  if (f.menu?.size) vars["--zm"] = String(f.menu.size / 100);
  if (c.lang === "bn") cls.push("l-bn");

  const drawn = title ?? fontByName(kit.title)!, spread = Math.max(0, gap ?? kit.gap) / 100, bold = (wT ?? kit.weight) >= 600 ? 0.05 : 0;
  const wide = (word: string) => wideOf(word, drawn, caps, spread + bold);
  const href = fontsHref(want);
  return { cls: ` ${cls.join(" ")}`, vars, hrefs: href ? [href] : [], wide, drawn: { w: drawn.w, caps, gap: Math.max(14, spread * 100) } };
}
