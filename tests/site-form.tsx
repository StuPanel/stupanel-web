/** One page of a studio's public website as its visitors get it: cut down to what that page needs. */
import { InnerPage } from "../src/components/site/site-pages";
import type { SiteData, SitePageName } from "../src/components/site/site-view";
import { WordsProvider, useWordsOf } from "../src/components/site/words";
import { useRouter } from "./fake-navigation";
import { slimSite } from "../src/lib/site-slim";
export type { SiteData };
export function ContactForm({ page, data }: { page: SitePageName; data: SiteData }) {
  const L = (p: string) => p || "/", router = useRouter(), P = InnerPage as unknown as React.ComponentType<Record<string, unknown>>;
  const words = useWordsOf(data);
  return <WordsProvider value={words}><P page={page} data={slimSite(data, page)} L={L} openAlbum={() => {}} wa="" thanks={() => router.push("/thank-you")} offerId={page === "packages" ? "royal" : undefined} /></WordsProvider>;
}
