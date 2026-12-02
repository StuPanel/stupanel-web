/**
 * <address>.stupanel.com/sitemap.xml (and a studio's own domain). The middleware sends it here with the
 * address in x-site-host: rewritten into /site/<address>/sitemap.xml, Next.js 16.4 on Vercel fails with
 * "Could not resolve param value for segment: slug" (Sentry, 2-DEC-2026). Public data only.
 */
import { sitemapResponse } from "@/lib/site-files";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const slug = req.headers.get("x-site-host") ?? "";
  return /^[a-z0-9][a-z0-9-]{0,62}$/.test(slug) ? sitemapResponse(slug) : new Response("Not found", { status: 404 });
}
