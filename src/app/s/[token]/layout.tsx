import type { Metadata } from "next";
import { linkMeta } from "@/lib/link-card";
import { linkPhotoCover } from "@/lib/select-api";
import { ClientPage } from "@/components/public/client-page";

/** The tab title and the preview card in WhatsApp / Facebook: the studio's name and logo only. */
export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  return linkMeta("selection", token, "Choose your photos", "Choose the photos for your album — sent by {studio}.");
}

export default async function Layout({ children, params }: { children: React.ReactNode; params: Promise<{ token: string }> }) {
  const { token } = await params;
  // The cover is asked for with the first bytes of the page, not after the script and the whole selection
  return (<>
    <link rel="preload" as="image" href={linkPhotoCover(token)} fetchPriority="high" referrerPolicy="no-referrer" />
    <ClientPage>{children}</ClientPage>
  </>);
}
