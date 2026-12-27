import type { Metadata } from "next";
import { linkMeta } from "@/lib/link-card";
import { ClientPage } from "@/components/public/client-page";

/** The tab title and the preview card in WhatsApp / Messenger: the studio's name and logo only. */
export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  return linkMeta("delivery", token, "Photos and films", "The photos and films from {studio}.");
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <ClientPage>{children}</ClientPage>;
}
