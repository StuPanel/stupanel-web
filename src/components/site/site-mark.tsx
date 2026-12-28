/**
 * The studio's logo and name in one place of the website (top, scroll bar, bottom of the page, opening). Without
 * anything set in Design → Brand it draws exactly what the website had before.
 */
import { darkFoot, darkPage, logoFor, longName, nameStyled, nameVars, TURN, type BrandPlace, type Shows } from "@/lib/site-brand";
import { hasBangla } from "@/lib/site-fonts";
import type { SiteData } from "./site-view";
import { useWords } from "./words";

export const siteName = (d: SiteData) => d.brand?.name?.text || d.studio.name;

export function SiteMark({ data, place, over }: { data: SiteData; place: BrandPlace | "opening"; /** On top of a photo (Gallery White) */ over?: boolean }) {
  const { type } = useWords();
  const { brand: b, studio, content: c, theme } = data;
  const name = siteName(data), line = place === "bar" ? "" : b?.name?.line ?? "";
  const dark = over || (place === "opening" || place === "footer" ? darkFoot(theme, c.style, place === "opening") : darkPage(theme, c.style?.bg));
  const what: Shows = place === "opening"
    ? (b?.show?.opening === "name" ? "name" : "logo")
    : b?.show?.[place] ?? (place === "header" && c.showLogo ? "logo" : "name");
  const pick = logoFor(b, !!dark) ?? (studio.logoUrl ? { logo: null } : null);
  const showLogo = what !== "name" && !!pick, showName = what !== "logo" || !pick;
  const alt = showName ? "" : name;
  // The size of this place; without one, the size for all places (set on the whole page) goes on.
  const size = b?.sizes?.[place], cls = `blogo${size ? " sz" : ""}`, scale = size ? { ["--blz" as string]: size / 100 } : undefined;

  // eslint-disable-next-line @next/next/no-img-element
  const img = !showLogo ? null : pick!.logo ? <img className={cls} src={pick!.logo.url} width={pick!.logo.w} height={pick!.logo.h} alt={alt} style={{ ...scale, ...("turn" in pick! && pick!.turn ? { filter: TURN[pick!.turn] } : {}) }} />
    // The logo from Settings.
    // eslint-disable-next-line @next/next/no-img-element
    : <img className={`logo ${cls}`} src={studio.logoUrl!} alt={alt} style={scale} />;
  if (!showName) return img;

  const own = nameStyled(b?.name) || !!line || showLogo || hasBangla(name) || place === "opening" || !!type;
  const text = own
    ? <span className={`nm${hasBangla(name) ? " bn" : ""}`}>{name}{line && <small className={hasBangla(line) ? "bn" : undefined}>{line}</small>}</span>
    : place === "header" ? <span className="cz" style={{ display: "block", fontSize: "clamp(18px,2vw,26px)", letterSpacing: ".14em", lineHeight: 1.1 }}>{name}</span>
    : name;
  if (!own) return text;
  const vars = nameVars({ ...b?.name, text: name }, name + line, data.fonts, type?.drawn);
  return <span className={`mk mk-${place}${longName(vars) ? " long" : ""}${showLogo ? (b?.both === "top" && place !== "bar" ? " top" : " side") : ""}${dark ? " ond" : ""}`} style={vars}>{img}{text}</span>;
}
