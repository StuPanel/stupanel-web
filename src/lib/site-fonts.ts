/**
 * The font library of studio websites: free Google fonts, each checked for the weights it really has (a weight a
 * font does not have makes Google refuse the whole request). "*" at the end of the weights = has Bangla letters.
 * The two last numbers: the average width of a capital and of a small letter, in % of the letters' height (measured
 * from the font files); they keep long words inside the page.
 */
export type FontGroup = "Elegant" | "Modern" | "Handwriting" | "বাংলা";
export type SiteFont = { name: string; /** What people read: an uploaded font's name is own-<id> */ label: string; group: FontGroup | "My fonts"; weights: number[]; bn: boolean; w: [number, number] };
/** A font file the studio uploaded (stupanel-api site-words.ts). Its family name on the page is own-<id>. */
export type OwnFont = { id: string; name: string; ext: "woff2" | "woff" | "ttf" | "otf"; weights: number[]; italic: boolean; bn: boolean; latin: boolean; w: [number, number] };

const LIST: Record<FontGroup, string> = {
  Elegant: "Playfair Display:4567:64,49|Cormorant Garamond:34567:63,42|Bodoni Moda:4567:69,51|Cinzel:4567:67,63|Cinzel Decorative:47:69,67|Fraunces:34567:70,52|Marcellus:4:62,49|Italiana:4:57,47|Prata:4:74,53|Libre Baskerville:4567:79,56|EB Garamond:4567:66,42|Lora:4567:66,51|DM Serif Display:4:60,49|Gilda Display:4:67,49|Forum:4:55,44|Tenor Sans:4:71,52|Bellefair:4:63,39|Old Standard TT:47:71,46|Crimson Text:467:63,43|Yeseva One:4:67,56|Abril Fatface:4:67,52|Gloock:4:68,52|Instrument Serif:4:48,37|Philosopher:47:62,46",
  Modern: "Montserrat:34567:70,56|Jost:34567:60,45|Outfit:34567:64,49|Mulish:34567:66,51|Lato:347:65,48|Raleway:34567:65,51|Syncopate:47:81,83|Poppins:34567:61,55|Josefin Sans:34567:68,48|DM Sans:34567:62,51|Hanken Grotesk:34567:61,49|Inter:34567:66,52|Work Sans:34567:65,54|Manrope:34567:61,51|Urbanist:34567:60,49|Quicksand:34567:63,51|Syne:4567:63,49|Unbounded:34567:83,67|Michroma:4:97,70|Source Sans 3:34567:56,46|Oswald:34567:48,39|Bebas Neue:4:38,38",
  Handwriting: "Pinyon Script:4:66,36|Great Vibes:4:94,30|Allura:4:65,35|Parisienne:4:90,36|Sacramento:4:95,31|Alex Brush:4:80,34|Dancing Script:4567:58,38|Bad Script:4:64,38|Italianno:4:58,27|Tangerine:47:71,23|Mr De Haviland:4:47,25|Herr Von Muellerhoff:4:48,26|Monsieur La Doulaise:4:107,30|Petit Formal Script:4:84,57|Satisfy:4:55,40|Kaushan Script:4:64,43|Caveat:4567:51,36|Homemade Apple:4:80,60|Marck Script:4:68,40|Rouge Script:4:65,29",
  "বাংলা": "Hind Siliguri:34567*:57,47|Tiro Bangla:4*:69,49|Noto Serif Bengali:34567*:66,53|Noto Sans Bengali:34567*:63,52|Anek Bangla:34567*:55,47|Galada:4*:58,42|Atma:34567*:55,41|Mina:47*:60,49|Baloo Da 2:4567*:57,48|Alkatra:4567*:57,45",
};
export const SITE_FONT_LIST: SiteFont[] = (Object.keys(LIST) as FontGroup[]).flatMap(group => LIST[group].split("|").map(x => {
  const [name, w, wide] = x.split(":");
  return { name, label: name, group, bn: w.endsWith("*"), weights: w.replace("*", "").split("").map(n => Number(n) * 100), w: wide.split(",").map(Number) as [number, number] };
}));
/** Joined handwriting: far wider capitals than small letters give an uploaded one away. In capitals it cannot be read. */
export const isScript = (f?: SiteFont) => !!f && (f.group === "Handwriting" || (f.group === "My fonts" && f.w[0] > f.w[1] * 1.75));
export const ownFont = (f: OwnFont): SiteFont => ({ name: `own-${f.id}`, label: f.name, group: "My fonts", weights: f.weights, bn: f.bn, w: f.w });
/** A font of the library, or one the studio uploaded (own-<id>); undefined = not there (any more), the look's font is used. */
export const fontByName = (name?: string, own?: OwnFont[]): SiteFont | undefined => {
  if (!name) return undefined;
  if (!name.startsWith("own-")) return SITE_FONT_LIST.find(f => f.name === name);
  const f = own?.find(x => `own-${x.id}` === name);
  return f && ownFont(f);
};
/** The rules that load uploaded fonts. Ids are checked, so nothing else can get into the page's styles. */
export function ownFontCss(own: OwnFont[] | undefined, api: string): string {
  const kind = { woff2: "woff2", woff: "woff", ttf: "truetype", otf: "opentype" };
  return (own ?? []).filter(f => /^[0-9a-f-]{36}$/.test(f.id) && kind[f.ext]).map(f =>
    `@font-face{font-family:'own-${f.id}';src:url('${api}/public/site/-/font/${f.id}') format('${kind[f.ext]}');font-weight:${f.weights.length > 1 ? `${Math.min(...f.weights)} ${Math.max(...f.weights)}` : Number(f.weights[0]) || 400};font-display:swap}`).join("");
}
const BASE: Record<SiteFont["group"], string> = { Elegant: "serif", Modern: "sans-serif", Handwriting: "cursive", "বাংলা": "sans-serif", "My fonts": "sans-serif" };
/** font-family: the font, then a Bangla one for the letters it does not have. */
export const stackOf = (f: SiteFont, bangla?: string) => `'${f.name}',${f.bn || !bangla ? "" : `'${bangla}',`}${BASE[f.group]}`;

export const hasBangla = (s?: string | null) => /[\u0980-\u09FF]/.test(s ?? "");
/** Bangla letters inside a font that has none: a serif for elegant and handwriting fonts, a plain one for modern fonts. */
export const banglaPartner = (f?: SiteFont) => (f?.bn ? f.name : f?.group === "Modern" ? "Hind Siliguri" : "Tiro Bangla");

/** The weight a font has that is nearest to the one asked for. */
export const nearWeight = (f: SiteFont | undefined, w: number) => (f ? f.weights.reduce((a, b) => (Math.abs(b - w) < Math.abs(a - w) ? b : a)) : w);

/** One stylesheet address for these fonts and weights; null when there is nothing to load. */
export function fontsHref(want: { name: string; weight?: number }[]): string | null {
  const by = new Map<string, Set<number>>();
  for (const { name, weight } of want) {
    // Uploaded fonts come from ownFontCss, not from Google.
    const f = fontByName(name);
    if (!f) continue;
    if (!by.has(name)) by.set(name, new Set());
    by.get(name)!.add(nearWeight(f, weight ?? 400));
  }
  if (!by.size) return null;
  return `https://fonts.googleapis.com/css2?${[...by].map(([n, w]) => `family=${n.replace(/ /g, "+")}:wght@${[...w].sort((a, b) => a - b).join(";")}`).join("&")}&display=swap`;
}
