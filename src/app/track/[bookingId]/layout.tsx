import type { Metadata } from "next";
import { linkMeta } from "@/lib/link-card";
import { ClientPage } from "@/components/public/client-page";

/** The tab title and the preview card in WhatsApp / Facebook: the studio's name and logo only. */
export async function generateMetadata({ params }: { params: Promise<{ bookingId: string }> }): Promise<Metadata> {
  const { bookingId } = await params;
  return linkMeta("track", bookingId, "Your program", "See where your program with {studio} stands.");
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <ClientPage>{children}</ClientPage>;
}
