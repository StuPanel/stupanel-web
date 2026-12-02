/** /site/<address>/robots.txt. Studio domains are sent to /api/site-file instead (middleware). */
import { robotsResponse } from "@/lib/site-files";

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  return robotsResponse((await params).slug);
}
