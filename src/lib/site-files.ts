/** A studio website's sitemap.xml and robots.txt (served from /api/site-file and /site/<address>/…). */
import { loadPublishedSite } from "@/lib/site-load";
import { siteHome, sitemapPaths } from "@/lib/site-seo";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const CACHE = "public, max-age=0, s-maxage=60";

/** Every page with something on it. */
export async function sitemapResponse(slug: string) {
  const d = await loadPublishedSite(slug);
  if (!d || d.content.seo?.hidden) return new Response("Not found", { status: 404 });
  const home = siteHome(d);
  const day = (d.publishedAt ?? "").slice(0, 10);
  const urls = sitemapPaths(d).map(p => {
    const date = p.date || day;
    return `  <url><loc>${esc(home + p.path)}</loc>${date ? `<lastmod>${date}</lastmod>` : ""}</url>`;
  });
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
  return new Response(xml, { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": CACHE } });
}

/** Open to search engines unless the studio hid the website. */
export async function robotsResponse(slug: string) {
  const d = await loadPublishedSite(slug);
  const body = !d || d.content.seo?.hidden
    ? "User-agent: *\nDisallow: /\n"
    : `User-agent: *\nAllow: /\nDisallow: /thank-you\n\nSitemap: ${siteHome(d)}/sitemap.xml\n`;
  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": CACHE } });
}
