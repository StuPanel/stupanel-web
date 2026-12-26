/** Where a photo is shown on the website now, in the look and layout the studio uses: what the Adjust window shows. */
import { liveOffers } from "@/lib/site-offer-kit";
import { FILM_FRAME, aboutFrame, albumFrame, heroFrame, offerFrame, offerPageFrame, storyFrame, type Spot } from "@/lib/site-frames";
import { layoutOf, type SiteStyle } from "@/lib/site-style";
import { HOME_PACKAGES, type SiteContent } from "@/components/site/site-view";

export function spotsOf(c: SiteContent, theme: string, styleAllowed: boolean) {
  const lay = layoutOf(theme, styleAllowed ? (c.style as SiteStyle | undefined) : undefined), mono = theme === "mono", on = (part: string) => !(c.hide ?? []).includes(part);
  return {
    album(id: string): Spot[] {
      const i = Math.max(0, c.albums.findIndex(a => a.id === id)), n = c.albums.length, home = Math.min(n, lay.albums === "mosaic" ? 10 : 8), arch = theme === "cream" && lay.albums === "cards";
      return [...(on("albums") && i < home ? [{ where: "Home", arch, ...albumFrame(lay.albums, i, home) }] : []), { where: "Portfolio", arch, ...albumFrame(lay.albums, i, n, true) }];
    },
    story(id: string): Spot[] {
      const shown = (c.stories ?? []).filter(x => (x.title.trim() && x.text.trim()) || x.id === id), i = shown.findIndex(x => x.id === id);
      return [...(on("stories") && i < (mono ? 6 : 4) ? [{ where: "Home", ...storyFrame(theme, "home", i) }] : []), { where: "Stories", ...storyFrame(theme, "list") }, { where: "Story page", ...storyFrame(theme, "page") }];
    },
    offer(id: string): Spot[] {
      const live = liveOffers({ content: c } as never), o = (c.offers ?? []).find(x => x.id === id);
      // Not on the website yet: as if it came last.
      const k = live.findIndex(x => x.id === id), i = k < 0 ? live.length : k, n = k < 0 ? live.length + 1 : live.length, home = Math.min(n, HOME_PACKAGES);
      const shots = new Set([o?.cover, ...(o?.photos ?? [])].filter(Boolean)).size;
      return [...(on("packages") && !mono && i < home ? [{ where: "Home", ...offerFrame(theme, i, home) }] : []), { where: "Packages", ...offerFrame(theme, i, n) }, { where: "Package page", ...offerPageFrame(theme, shots) }];
    },
    about: (): Spot[] => [...(on("about") && !mono ? [{ where: "Home", ...aboutFrame(theme) }] : []), { where: "About", ...aboutFrame(theme) }],
    film: (main?: boolean): Spot[] => [...(main && on("film") && !mono ? [{ where: "Home", ...FILM_FRAME }] : []), { where: "Films", ...FILM_FRAME }],
    /** `alone`: phones have photos of their own, so this one is only on computers. */
    hero: (alone: boolean): Spot[] => [{ where: "Home", ...heroFrame(lay.hero, lay.flip.hero), only: alone ? "c" as const : undefined }],
    heroPhone: (): Spot[] => [{ where: "Home", ...heroFrame(lay.hero, lay.flip.hero), only: "p" as const }],
  };
}
