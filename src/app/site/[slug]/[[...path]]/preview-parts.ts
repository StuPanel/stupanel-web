/** Which settings a place on the website belongs to (the editor's preview): from the page's own sections and links, so the public website needs nothing extra. */

/** "/site/chobi/portfolio/abc" → "portfolio/abc". */
export const ownPath = (at: string, slug: string) => at.replace(new RegExp(`^/site/${slug}/?`), "").replace(/\/$/, "");

const HOME: [string, string][] = [["#about", "about"], ["#albums", "albums"], ["#film", "film"], ["#stories", "stories"], ["#packages", "packages"], ["#reviews", "reviews"], ["#book", "booking"], [".mq", "marquee"], [".hero, .hx, .mhero, .mst", "first"]];
const PLACE: Record<string, string> = { first: ".sg main > .hero, .sg main > .hx, .sg main > :first-child", marquee: ".sg main .mq", footer: ".sg footer" };

/** The element of a part, to bring it into view. */
export function partEl(id: string): Element | null {
  if (id === "marquee") return document.querySelector(PLACE.marquee)?.parentElement ?? null;
  if (PLACE[id]) return document.querySelector(PLACE[id]);
  const sel = HOME.find(([, k]) => k === id)?.[0];
  return sel ? document.querySelector(sel) : null;
}

/** What was pressed: the part's settings, and the text itself when it is one that can be typed over. Null = let the website do it (its menu, tabs, "Show more"). */
export function partAt(t: Element | null, path: string): { id: string; el: Element; text: Element | null } | null {
  if (!t?.closest || !t.closest(".sg") || t.closest("header, .mnu, .stk, .ab, .lb, dialog")) return null;
  const text = t.closest("[data-w]");
  const album = t.closest("[data-album]");
  if (album) return { id: `album:${album.getAttribute("data-album")}`, el: album, text: null };
  const link = t.closest("a[href]"), to = /\/(stories|packages)\/([^/?#]+)/.exec(link?.getAttribute("href") ?? "");
  if (link && to) return { id: `${to[1] === "stories" ? "story" : "offer"}:${decodeURIComponent(to[2])}`, el: link, text: null };
  const foot = t.closest("footer");
  if (foot) return link && /^\/site\//.test(link.getAttribute("href") ?? "") && !text ? null : { id: "footer", el: foot, text };
  if (!path) {
    for (const [sel, id] of HOME) { const el = t.closest(sel); if (el) return { id, el: id === "marquee" ? el.parentElement ?? el : el, text }; }
    const main = t.closest("main > *");
    return main ? { id: main === main.parentElement?.firstElementChild ? "first" : "page", el: main, text } : null;
  }
  const main = t.closest("main > *") ?? t.closest("main");
  if (!main) return null;
  const q = t.closest(".fq");
  if (q) return { id: `faq:${[...(q.parentElement?.children ?? [])].indexOf(q)}`, el: q, text: null };
  const r = path === "reviews" ? t.closest(".rvw") : null;
  if (r) return { id: `review:${[...document.querySelectorAll(".sg .rvw")].indexOf(r)}`, el: r, text: null };
  // Tabs and "Show more" on the page keep working.
  if (t.closest("button") && !text) return null;
  return { id: "page", el: main, text };
}
