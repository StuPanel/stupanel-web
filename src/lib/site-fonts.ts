/**
 * The font library of studio websites: free Google fonts, each checked for the weights it really has (a weight a
 * font does not have makes Google refuse the whole request). "*" at the end of the weights = has Bangla letters.
 */
export type FontGroup = "Elegant" | "Modern" | "Handwriting" | "বাংলা";
export type SiteFont = { name: string; group: FontGroup; weights: number[]; bn: boolean };

const LIST: Record<FontGroup, string> = {
  Elegant: "Playfair Display:4567|Cormorant Garamond:34567|Bodoni Moda:4567|Cinzel:4567|Cinzel Decorative:47|Fraunces:34567|Marcellus:4|Italiana:4|Prata:4|Libre Baskerville:4567|EB Garamond:4567|Lora:4567|DM Serif Display:4|Gilda Display:4|Forum:4|Tenor Sans:4|Bellefair:4|Old Standard TT:47|Crimson Text:467|Yeseva One:4|Abril Fatface:4|Gloock:4|Instrument Serif:4|Philosopher:47",
  Modern: "Montserrat:34567|Jost:34567|Outfit:34567|Mulish:34567|Lato:347|Raleway:34567|Syncopate:47|Poppins:34567|Josefin Sans:34567|DM Sans:34567|Hanken Grotesk:34567|Inter:34567|Work Sans:34567|Manrope:34567|Urbanist:34567|Quicksand:34567|Syne:4567|Unbounded:34567|Michroma:4|Source Sans 3:34567|Oswald:34567|Bebas Neue:4",
  Handwriting: "Pinyon Script:4|Great Vibes:4|Allura:4|Parisienne:4|Sacramento:4|Alex Brush:4|Dancing Script:4567|Bad Script:4|Italianno:4|Tangerine:47|Mr De Haviland:4|Herr Von Muellerhoff:4|Monsieur La Doulaise:4|Petit Formal Script:4|Satisfy:4|Kaushan Script:4|Caveat:4567|Homemade Apple:4|Marck Script:4|Rouge Script:4",
  "বাংলা": "Hind Siliguri:34567*|Tiro Bangla:4*|Noto Serif Bengali:34567*|Noto Sans Bengali:34567*|Anek Bangla:34567*|Galada:4*|Atma:34567*|Mina:47*|Baloo Da 2:4567*|Alkatra:4567*",
};
export const SITE_FONT_LIST: SiteFont[] = (Object.keys(LIST) as FontGroup[]).flatMap(group => LIST[group].split("|").map(x => {
  const [name, w] = x.split(":");
  return { name, group, bn: w.endsWith("*"), weights: w.replace("*", "").split("").map(n => Number(n) * 100) };
}));
export const fontByName = (name?: string) => SITE_FONT_LIST.find(f => f.name === name);

export const hasBangla = (s?: string | null) => /[\u0980-\u09FF]/.test(s ?? "");
/** Bangla letters inside a font that has none: a serif for elegant and handwriting fonts, a plain one for modern fonts. */
export const banglaPartner = (f?: SiteFont) => (f?.bn ? f.name : f?.group === "Modern" ? "Hind Siliguri" : "Tiro Bangla");

/** The weight a font has that is nearest to the one asked for. */
export const nearWeight = (f: SiteFont | undefined, w: number) => (f ? f.weights.reduce((a, b) => (Math.abs(b - w) < Math.abs(a - w) ? b : a)) : w);

/** One stylesheet address for these fonts and weights; null when there is nothing to load. */
export function fontsHref(want: { name: string; weight?: number }[]): string | null {
  const by = new Map<string, Set<number>>();
  for (const { name, weight } of want) {
    const f = fontByName(name);
    if (!f) continue;
    if (!by.has(name)) by.set(name, new Set());
    by.get(name)!.add(nearWeight(f, weight ?? 400));
  }
  if (!by.size) return null;
  return `https://fonts.googleapis.com/css2?${[...by].map(([n, w]) => `family=${n.replace(/ /g, "+")}:wght@${[...w].sort((a, b) => a - b).join(";")}`).join("&")}&display=swap`;
}
