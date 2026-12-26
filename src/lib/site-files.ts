/** A studio website's sitemap.xml and robots.txt (served from /api/site-file and /site/<address>/…). */
import { loadPublishedSite, SiteBusy } from "@/lib/site-load";
import { siteHome, sitemapPaths } from "@/lib/site-seo";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const CACHE = "public, max-age=0, s-maxage=60";

/** The server did not answer: "come back later", never "nothing here" or "keep out". */
const later = (e: unknown) => { if (!(e instanceof SiteBusy)) throw e; return new Response("Please try again later", { status: 503, headers: { "retry-after": "120", "cache-control": "no-store" } }); };

/** Every page with something on it, and its pictures (for Google Images). */
export const sitemapResponse = (slug: string) => sitemap(slug).catch(later);
async function sitemap(slug: string) {
  const d = await loadPublishedSite(slug);
  if (!d || d.content.seo?.hidden) return new Response("Not found", { status: 404 });
  const home = siteHome(d);
  const day = (d.publishedAt ?? "").slice(0, 10);
  const urls = sitemapPaths(d).map(p => {
    const date = p.date || day;
    const pics = (p.images ?? []).map(u => `<image:image><image:loc>${esc(u)}</image:loc></image:image>`).join("");
    return `  <url><loc>${esc(home + p.path)}</loc>${date ? `<lastmod>${date}</lastmod>` : ""}${pics}</url>`;
  });
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls.join("\n")}\n</urlset>\n`;
  return new Response(xml, { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": CACHE } });
}

/**
 * Open to search engines. A website hidden from Google is open too: its pages say "noindex", and Google has to be able
 * to read that to take them out of search. No sitemap then.
 */
export const robotsResponse = (slug: string) => robots(slug).catch(later);
async function robots(slug: string) {
  const d = await loadPublishedSite(slug);
  const body = !d ? "User-agent: *\nDisallow: /\n"
    : `User-agent: *\nAllow: /\nDisallow: /thank-you\n${d.content.seo?.hidden ? "" : `\nSitemap: ${siteHome(d)}/sitemap.xml\n`}`;
  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": CACHE } });
}
