/** /site/<address>/sitemap.xml. Studio domains are sent to /api/site-file instead (middleware). */
import { sitemapResponse } from "@/lib/site-files";

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  return sitemapResponse((await params).slug);
}
