/** <address>.stupanel.com/robots.txt (and a studio's own domain); why it lives here: ../sitemap/route.ts. */
import { robotsResponse } from "@/lib/site-files";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const slug = req.headers.get("x-site-host") ?? "";
  return /^[a-z0-9][a-z0-9-]{0,62}$/.test(slug) ? robotsResponse(slug) : new Response("Not found", { status: 404 });
}
