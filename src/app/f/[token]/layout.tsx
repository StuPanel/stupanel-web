/**
 * The link preview of a Face Search guest link (WhatsApp, Facebook, Messenger): the studio's name, the gallery
 * and its cover photo, instead of StuPanel's own card. Read on the server from the same public data the page uses.
 */
import type { Metadata } from "next";
import { Suspense } from "react";
import { faceCoverUrls, type Cover } from "@/lib/face";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/v1";
const APP = (process.env.NEXT_PUBLIC_APP_URL || "https://app.stupanel.com").replace(/\/$/, "");

type Open = {
  title: string; studio: { name: string; logoUrl: string | null };
  cover: Cover; watermark?: string | null;
};

/** What the link opens (the same answer serves the card and the cover below: asked once, kept five minutes). */
async function opened(token: string): Promise<Open | null> {
  try {
    const r = await fetch(`${API}/public/face/${encodeURIComponent(token)}`, { signal: AbortSignal.timeout(15_000), next: { revalidate: 300 } });
    return r.ok ? ((await r.json()) as Open) : null;
  } catch { return null; }
}

/** The cover is asked for with the page itself, before its script has run. It comes in on its own: the page never waits for it. */
async function CoverFirst({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { small } = faceCoverUrls(await opened(token), `${API}/public/face/${encodeURIComponent(token)}`);
  return small ? <link rel="preload" as="image" href={small} fetchPriority="high" referrerPolicy="no-referrer" /> : null;
}

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const g = await opened(token);
  if (!g?.title) return { title: "Your photos", robots: { index: false, follow: false } };

  const studio = g.studio?.name || "Your studio";
  const title = `${g.title} — ${studio}`;
  const description = `Your photos from ${g.title}, by ${studio}. Take one selfie and see every photo you are in.`;
  const url = `${APP}/f/${encodeURIComponent(token)}`;
  // Served from StuPanel's own address (cover.jpg): link readers can't open Google Drive's photo links.
  const image = g.cover || g.studio?.logoUrl ? `${url}/cover.jpg` : undefined;

  return {
    title, description,
    robots: { index: false, follow: false },
    openGraph: { type: "website", url, siteName: studio, title, description, ...(image ? { images: [{ url: image, alt: g.title, ...(g.cover ? { width: 1200, height: 630, type: "image/jpeg" } : {}) }] } : {}) },
    twitter: { card: image && g.cover ? "summary_large_image" : "summary", title, description, ...(image ? { images: [image] } : {}) },
  };
}

export default function Layout({ children, params }: { children: React.ReactNode; params: Promise<{ token: string }> }) {
  return <><Suspense fallback={null}><CoverFirst params={params} /></Suspense>{children}</>;
}
