/** The published website of an address, from the API (Vercel keeps it 5 minutes; Publish clears it). Server only. */
import { API_URL } from "@/lib/api";
import type { SiteData } from "@/components/site/site-view";

/** The server did not answer. Never the same as "there is no such website": Google would drop the page. */
export class SiteBusy extends Error {
  constructor() { super("The website server did not answer"); this.name = "SiteBusy"; }
}

/** One public answer about a website; null = it isn't there. A lost connection or a busy server is tried once more, then SiteBusy. */
export async function siteAnswer<T>(slug: string, more = ""): Promise<T | null> {
  if (!/^[a-z0-9-]{1,40}$/.test(slug)) return null;
  for (let i = 0; i < 2; i++) {
    if (i) await new Promise(r => setTimeout(r, 400));
    try {
      const res = await fetch(`${API_URL}/public/site/${slug}${more}`, { signal: AbortSignal.timeout(i ? 15_000 : 8_000), next: { revalidate: 300, tags: [`site:${slug}`] } });
      if (res.ok) return (await res.json()) as T;
      if (res.status < 500 && res.status !== 429 && res.status !== 408) return null;
    } catch { /* tried once more */ }
  }
  throw new SiteBusy();
}

/** The website to read now: an address from before a rename leads to the new one. */
export async function loadPublishedSite(slug: string): Promise<SiteData | null> {
  type Answer = SiteData | { offline: true } | { redirect: string };
  let d = await siteAnswer<Answer>(slug);
  if (d && "redirect" in d) d = await siteAnswer<Answer>(d.redirect);
  return d && "studio" in d ? d : null;
}
