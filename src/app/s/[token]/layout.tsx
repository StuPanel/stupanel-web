import type { Metadata } from "next";
import { linkMeta } from "@/lib/link-card";
import { LeaveInAppBrowser } from "@/components/leave-in-app-browser";

/** The tab title and the preview card in WhatsApp / Facebook: the studio's name and logo only. */
export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  return linkMeta("selection", token, "Choose your photos", "Choose the photos for your album — sent by {studio}.");
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <><LeaveInAppBrowser />{children}</>;
}
