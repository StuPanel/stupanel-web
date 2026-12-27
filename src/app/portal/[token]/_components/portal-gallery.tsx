"use client";

/**
 * A program's files when there is no album to show yet: money due (the cover softened behind a lock, how much is
 * left, how to pay, what is waiting), nothing delivered yet, or only links. The album itself is components/delivery.
 */
import { HowToPay } from "@/components/pay-accounts/how-to-pay";
import { ExternalLink, Lock, MessageCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { waLink } from "@/lib/portal-session";
import { Cover, CoverTitle } from "./portal-cover";
import { money, programName, type PortalBooking, type Studio } from "./portal-data";

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const kindOf = (photos: number, videos: number, other: number) =>
  [photos && plural(photos, "photo"), videos && plural(videos, "film"), other && plural(other, "file")].filter(Boolean).join(" · ");

// ─── Money due: the lock ─────────────────────────────────────────────────────

export function LockedFiles({ b, token, studio, due }: { b: PortalBooking; token: string; studio: Studio; due: number }) {
  const preview = b.delivery?.preview ?? [];
  const photos = preview.reduce((s, g) => s + g.photos, 0);
  const videos = preview.reduce((s, g) => s + g.videos, 0);
  const other = preview.reduce((s, g) => s + g.count - g.photos - g.videos, 0);
  const links = b.delivery?.links.length ?? 0;
  const what = kindOf(photos, videos, other) || (links ? plural(links, "link") : "");
  const ways = studio.payAccounts ?? [];
  const told = waLink(studio.phone, `Hi ${studio.name}, I've paid ${money(due, b.currency)} for ${programName(b)}. Please open my files.`);
  return (
    <div>
      <Cover cover={b.cover} studio={studio.name} blur dim="all" className="h-[300px] sm:h-[320px] rounded-[26px]">
        <div className="absolute inset-x-0 bottom-0 px-5 pb-12 text-center text-white">
          <span className="mx-auto w-12 h-12 rounded-full bg-white/15 border border-white/35 flex items-center justify-center"><Lock className="w-5 h-5" /></span>
          <CoverTitle className="mt-3 text-[34px] sm:text-[40px]">Your photos are ready</CoverTitle>
          {what && <p className="mt-1.5 text-[13.5px] text-white/85">{what} waiting for you</p>}
        </div>
      </Cover>

      <div className="relative -mt-7 mx-2 sm:mx-auto sm:max-w-[520px] bg-white rounded-[22px] p-5 shadow-[0_1px_2px_rgba(22,18,40,.05),0_18px_40px_-24px_rgba(22,18,40,.45)]">
        <p className="text-[13px] font-semibold text-[#6B6680]">Pay the rest and they open here</p>
        <p className="mt-1 text-[32px] font-extrabold tracking-[-0.02em] text-[#17151F] tabular-nums">{money(due, b.currency)}</p>
        <p className="text-[13px] text-[#6B6680] tabular-nums">{money(b.paidAmount, b.currency)} of {money(b.grandTotal, b.currency)} paid</p>
        {ways.length > 0 && <HowToPay accounts={ways} className="mt-4" paid={{ source: "portal", token, bookingId: b.id, due, currency: b.currency, studioName: studio.name, studioPhone: studio.phone }} />}
        {ways.length === 0 && told && (
          <a href={told} target="_blank" rel="noopener noreferrer"
            className="mt-4 h-12 rounded-2xl bg-[#17151F] hover:bg-[#2A2733] text-white text-[14.5px] font-bold flex items-center justify-center gap-2">
            <MessageCircle className="w-4 h-4" />I&apos;ve paid — tell {studio.name}
          </a>
        )}
        <p className="mt-2.5 text-center text-[12.5px] text-[#6B6680]">They check the payment and open your files.</p>
      </div>

      {preview.length > 0 && (
        <section aria-labelledby="waiting" className="mt-6 sm:max-w-[520px] sm:mx-auto">
          <h2 id="waiting" className="px-2 mb-2 text-[13px] font-bold text-[#6B6680]">What is waiting</h2>
          <ul className="bg-white rounded-[20px] px-4 divide-y divide-[#F0EEF3]">
            {preview.map(g => (
              <li key={g.name} className="min-h-[48px] flex items-center gap-3">
                <span className="flex-1 min-w-0 text-[14px] font-semibold text-[#17151F] truncate">{g.name}</span>
                <span className="text-[12.5px] text-[#6B6680] tabular-nums">{kindOf(g.photos, g.videos, g.count - g.photos - g.videos)}</span>
                <Lock className="w-3.5 h-3.5 text-[#A29DB3]" aria-hidden="true" />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** Files are on their way (nothing delivered yet). */
export function FilesSoon({ b, studio }: { b: PortalBooking; studio: Studio }) {
  return (
    <Cover cover={b.cover} studio={studio.name} dim="all" className="h-[260px] rounded-[26px]">
      <div className="absolute inset-x-0 bottom-0 p-6 text-center text-white">
        <CoverTitle className="text-[30px] sm:text-[36px]">Your photos are on their way</CoverTitle>
        <p className="mt-2 text-[13.5px] text-white/85">{studio.name} is working on them. They open right here when they are ready.</p>
      </div>
    </Cover>
  );
}

/** Older deliveries: links the studio added. */
/** Where a link goes, in words a client knows ("Google Drive"), never the long address. */
function linkPlace(url: string): string {
  try {
    const h = new URL(url).hostname.replace(/^www\./, "");
    if (h.includes("drive.google") || h.includes("docs.google")) return "Google Drive";
    if (h.includes("photos.google") || h === "photos.app.goo.gl") return "Google Photos";
    if (h.includes("dropbox")) return "Dropbox";
    if (h.includes("youtu")) return "YouTube";
    if (h.includes("wetransfer") || h === "we.tl") return "WeTransfer";
    if (h.includes("onedrive") || h.includes("1drv")) return "OneDrive";
    return h;
  } catch { return "Link"; }
}

/**
 * Files the studio delivered as links. `main` = the links are the whole delivery (no photos shown here):
 * a clear "ready" card with one big button per link. Otherwise a quiet list under the gallery.
 */
export function LinkList({ links, main }: { links: { id: string; title: string; url: string | null }[]; main?: boolean }) {
  const open = links.filter(l => !!l.url);
  if (!open.length) return null;
  if (main) {
    return (
      <section aria-label="Your files" className="bg-white rounded-[22px] p-5 sm:p-7 shadow-[0_1px_2px_rgba(22,18,40,.05),0_10px_28px_-20px_rgba(22,18,40,.28)]">
        <p className="text-[12.5px] font-semibold text-[#17754D]">Ready</p>
        <h2 className="mt-1 text-[22px] sm:text-[26px] font-extrabold tracking-[-0.02em] text-[#17151F] leading-tight">Your files are ready</h2>
        <p className="mt-1.5 text-[14px] text-[#6B6680]">{open.length === 1 ? "Tap the button to open them. Save your favourites to your phone or computer." : "Each button opens one set of files. Save your favourites to your phone or computer."}</p>
        <ul className="mt-5 space-y-2.5">
          {open.map((l, i) => (
            <li key={l.id}>
              <a href={l.url!} target="_blank" rel="noopener noreferrer"
                className={cn("min-h-[56px] px-5 rounded-2xl flex items-center gap-3 transition-colors",
                  i === 0 ? "bg-[#17151F] hover:bg-[#2A2733] text-white" : "bg-[#F3F3F1] hover:bg-[#ECEAF0] text-[#17151F]")}>
                <span className="flex-1 min-w-0">
                  <span className="block text-[15px] font-bold truncate">{open.length === 1 && !l.title ? "Open your files" : `Open ${l.title || "your files"}`}</span>
                  <span className={cn("block text-[12.5px] truncate", i === 0 ? "text-white/65" : "text-[#6B6680]")}>Opens in {linkPlace(l.url!)}</span>
                </span>
                <ExternalLink className="w-[18px] h-[18px] flex-shrink-0" />
              </a>
            </li>
          ))}
        </ul>
      </section>
    );
  }
  return (
    <ul className="bg-white rounded-[20px] px-4 divide-y divide-[#F0EEF3]">
      {open.map(l => (
        <li key={l.id}>
          <a href={l.url!} target="_blank" rel="noopener noreferrer" className="min-h-[52px] flex items-center gap-3 text-[#17151F]">
            <span className="flex-1 min-w-0">
              <span className="block text-[14px] font-semibold truncate">{l.title || "Your files"}</span>
              <span className="block text-[12px] text-[#6B6680] truncate">Opens in {linkPlace(l.url!)}</span>
            </span>
            <ExternalLink className="w-4 h-4 text-[#9A95A8]" />
          </a>
        </li>
      ))}
    </ul>
  );
}
