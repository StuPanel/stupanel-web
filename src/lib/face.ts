/**
 * AI Face Search: shared types and helpers for the studio pages and the guest page.
 */
import type { Read } from "@/lib/use-section";
import type { Piece } from "@/lib/use-grown";
import type { CoverFocus } from "@/lib/cover-focus";
import { drivePhoto } from "@/lib/photos";

export type FaceStatus = "draft" | "published" | "closed";
export type Strictness = "strict" | "balanced" | "loose";
export type FaceSettings = {
  guestsSee: "own" | "all"; highlightsForAll: boolean; strictness: Strictness;
  downloads: boolean; pin: string; welcome: string;
  /** A second code for the couple and family: whoever types it sees every photo ("" = off) */
  fullPin?: string;
  /** The last day the gallery is open, YYYY-MM-DD ("" = no end) */
  expiresAt?: string;
  /** Guests may save many photos at once (Download all, Choose); `downloads` is the single photo's Download */
  downloadAll?: boolean;
  /** The file guests save: as uploaded, or up to 3840 px (medium) / 2560 px (small) */
  downloadSize?: "original" | "medium" | "small";
  /** Ask guests for a name and WhatsApp number: off, optional (they can skip), required (before any photo) */
  register?: "off" | "optional" | "required";
  /** The studio's pages guests are asked to follow before the photos ("" = none) */
  followFacebook?: string; followInstagram?: string;
  /** Put the studio's name on every photo guests see or save ("" text = the studio's name) */
  watermark?: boolean; watermarkText?: string;
  watermarkKind?: "text" | "logo"; watermarkLogo?: string;
  watermarkPos?: "tl" | "tc" | "tr" | "cl" | "cc" | "cr" | "bl" | "bc" | "br";
  /** Share of the photo's width, 5–60 */ watermarkSize?: number; /** 5–100 */ watermarkOpacity?: number;
  /** Placed by hand: how far across and down, 0–100 each (null = use watermarkPos) */
  watermarkX?: number | null; watermarkY?: number | null;
  /** Email a guest when their photos are ready; auto = by itself, manual = when the studio presses the button */
  notifyEmail?: boolean; notifyWhen?: "auto" | "manual";
  /** What the details form asks for besides the name (both hidden = the number is asked) */
  askPhone?: "hide" | "optional" | "required"; askEmail?: "hide" | "optional" | "required";
  /** The guest's name in the details form */
  askName?: "hide" | "optional" | "required";
  /** With WhatsApp and Email both optional: one of the two is needed */
  contactOne?: boolean;
  /** The all-photos link: also ask its code; ask for details first. The VIP link: also ask the guests' code. */
  fullAskPin?: boolean; fullRegister?: boolean; vipAskPin?: boolean;
  /** When guests are asked to follow the studio's pages, and the card's rules and words */
  followWhen?: "off" | "before" | "results" | "open" | "download" | "downloaded";
  followSkip?: boolean; followAgain?: boolean; followTitle?: string; followText?: string;
  /** "Book us" card after the photos (WhatsApp with a ready message) and a review link */
  bookButton?: boolean; bookWhatsApp?: string; bookText?: string; reviewUrl?: string;
  /** A button beside the studio's name over the guest's photos: its link ('' = no button) and words ('' = the usual ones) */
  topLink?: string; topLabel?: string;
  /** When the Book us card shows (end of the photos, or slides up), ask again after Not now, keep it at the end too */
  bookWhen?: "end" | "results" | "downloaded" | "afterFollow"; bookAgain?: boolean; bookKeepCard?: boolean;
  /** Share button in the opened photo, and the caption copied with it ("" = Photo by @handle) */
  shareButton?: boolean; shareCaption?: string;
  /** The message sent to guests ("" = the usual one); {name} {event} {studio} {count} {link} are filled in */
  message?: string;
  /** StuPanel Live (phone app): photos wait hidden until approved; who may send; most photos (0 = no limit); minutes between "new photos" emails */
  liveReview?: boolean; liveWho?: "team" | "studio" | "chosen"; liveMembers?: string[]; liveMax?: number; liveNotifyMin?: number;
  /** Photos from the client and guests (changed on their own route: see use-client-panel) */
  clientUpload?: boolean; guestUpload?: "off" | "all" | "registered" | "family";
  /** The guests' link asks for the guests' code (off: the code is kept, nobody types it) */
  pinOn?: boolean;
  /** true = this gallery has its own watermark / cards; false = the ones the studio's galleries share */
  ownMark?: boolean; ownCards?: boolean;
};
/** How many galleries share the studio's watermark and cards. */
export type FaceSharing = { all: number; mark: number; cards: number };

/** One phone sending with StuPanel Live, as the gallery's Live tab shows it. */
export type LiveDevice = {
  id: string; userName: string | null; deviceName: string | null; appVersion: string | null; photos: number;
  startedAt: string; lastSeenAt: string; lastPhotoAt: string | null; blocked: boolean; state: "sending" | "idle" | "ended" | "stopped";
};
export type LivePanel = { review: boolean; max: number | null; totals: { sent: number; waitingReview: number; guestsWithPhotos: number; creditsUsed: number; onTheWay?: number }; /** Credits are used up: Live photos wait on Drive */ noCredits?: boolean; devices: LiveDevice[] };

/** Where the StuPanel Live Android app is downloaded from until it is on Google Play (public, any studio). */
export const LIVE_APP_PAGE = "/live-app";
export type FaceCounts = { photos: number; ready: number; waiting: number; failed: number; noFace: number; faces: number; hidden: number; guests: number; /** Guests who searched with a selfie */ searched?: number; found: number };
export type Credits = { plan: number; purchased: number; total: number; planResetAt: string | null };
export type Cover = { /** Set for guests when the cover carries the watermark */ id?: string; driveFileId: string; width: number | null; height: number | null; /** A cover the studio uploaded from its computer or phone */ url?: string; sm?: string } | null;

export type FaceGallery = {
  id: string; title: string; status: FaceStatus; bookingId: string; link: string; settings: FaceSettings;
  /** The two other share links: every photo (couple and family), and VIP (no details asked) */
  links?: { full: string | null; vip: string | null };
  publishedAt: string | null; closedAt: string | null; createdAt: string;
  program: { id?: string; number: string; eventName: string | null; eventDate: string | null; client: string } | null;
  /** A client-only gallery's client (no program; Faisal 6-DEC-2026) */
  client?: { id: string; name: string } | null;
  counts: FaceCounts; cover: Cover;
  /** The cover the studio chose (null = StuPanel picks the first highlight, else the first photo). */
  coverPhotoId?: string | null;
  /** A cover uploaded from the studio's computer or phone, and how the cover sits in its frame. */
  coverImage?: { url: string; sm: string; w: number; h: number } | null; coverFocus?: CoverFocus | null;
};
export type FaceDetail = FaceGallery & { /** Photos already prepared with the watermark (null = no watermark) */ marked?: { made: number; total: number } | null; ready: boolean; /** Set while StuPanel has Face Search switched off (for everyone or this studio): the sentence to show. */ off?: string | null; folders: { name: string; photos: number }[]; creditsUsed: number; credits: Credits; /** Missing on an older server */ sharing?: FaceSharing };

export type FacePhoto = {
  id: string; fileName: string; folder: string | null; driveFileId: string; width: number | null; height: number | null;
  highlight: boolean; takenAt: string | null;
  /** Guest side, when the gallery has a watermark: where this photo is served with the watermark (no Drive id is sent then) */
  wm?: string;
  /** Guest side, when the gallery saves photos smaller (Medium / Small): where the saved file comes from */
  file?: string;
  /** Guest side: the file to save, straight from Google (galleries without a watermark) */
  direct?: string; /** The original file's size */ bytes?: number;
  status?: "pending" | "processing" | "ready" | "failed"; error?: string | null; faceCount?: number; skippedFaces?: number; hidden?: boolean;
};

/** One piece of a gallery's photos (GET …/photos). */
export const photosOf: Read<Piece<FacePhoto>> = v => {
  const d = v as { total?: unknown; photos?: unknown } | null;
  return d && typeof d === "object" && typeof d.total === "number" && Array.isArray(d.photos) && d.photos.every(x => x && typeof x.id === "string") ? { total: d.total, rows: d.photos as FacePhoto[] } : null;
};

export type FaceGuest = {
  id: string; name: string | null; phone: string | null; email: string | null; channel: string | null;
  matchCount: number; searches: number; lastSearchAt: string | null; registeredAt: string | null;
  linkSentAt: string | null; openedAt: string | null; downloads: number; createdAt: string;
  /** The link they came through: "full" = all photos (couple and family), "vip" = family and VIP */ via?: string | null;
  /** Photos the guest had when they were last told */ notifiedCount?: number;
  /** New photos since they were told (or never told): the link can be sent now */ due?: boolean;
  /** Came back after the message went out */ opened?: boolean;
  /** The ready WhatsApp message with the guest's own link (guests with a number) */ text?: string;
};
/** What the Guests tab gets: the guests and how messages are set for this gallery. */
export type FaceGuestList = { guests: FaceGuest[]; status?: FaceStatus; message?: string; notifyEmail?: boolean; notifyWhen?: "auto" | "manual"; mailNow?: boolean };
/** The message guests get when the studio writes none of its own (the same words as on the server). */
export const DEFAULT_GUEST_MESSAGE = "Hi {name}, your photos from {event} are ready. We found {count} of you. See them here: {link}";

export const FACE_STATUS: Record<FaceStatus, { label: string; badge: string; dot: string }> = {
  draft: { label: "Not published", badge: "bg-[#F1EFF6] text-[#4A4658]", dot: "bg-[#B5B0C4]" },
  published: { label: "Published", badge: "bg-[#E2F4EA] text-[#1F8A5B]", dot: "bg-[#1F8A5B]" },
  closed: { label: "Closed", badge: "bg-[#F5F3FA] text-[#6B6680]", dot: "bg-[#D6D2E0]" },
};

export const num = (n: number) => n.toLocaleString("en");
/** The words on the studio's own button when none are written: "Follow now" for a Facebook or Instagram page, else "Visit now". */
export function topButtonLabel(url: string, label?: string | null) {
  if (label?.trim()) return label.trim();
  let host = "";
  try { host = new URL(url).hostname.toLowerCase(); } catch { /* not a link */ }
  return /(^|\.)(facebook\.com|fb\.com|fb\.me|instagram\.com)$/.test(host) ? "Follow now" : "Visit now";
}
const SOCIAL = /(^|\.)(facebook\.com|fb\.com|fb\.me|instagram\.com)$/;
/**
 * The link the studio's own button opens. A website gets "utm_source=face-search", so the studio's visitor numbers
 * can say the visit came from a Face Search gallery; a Facebook or Instagram page is left as it is.
 */
export function topButtonHref(url: string) {
  try {
    const u = new URL(url);
    if (SOCIAL.test(u.hostname.toLowerCase()) || u.searchParams.has("utm_source")) return url;
    u.searchParams.set("utm_source", "face-search");
    return u.toString();
  } catch { return url; }
}
/** The cover of the guest's welcome screen, small and big: with the gallery's watermark when it has one, an uploaded cover as it is. */
export function faceCoverUrls(g: { cover?: Cover; watermark?: string | null } | null, base: string) {
  const c = g?.cover;
  if (!c) return { small: "", big: "" };
  if (c.url) return { small: c.url, big: c.url };
  if (g?.watermark && c.id) return { small: `${base}/photo/${c.id}/480.jpg?v=${g.watermark}`, big: `${base}/photo/${c.id}/1600.jpg?v=${g.watermark}` };
  return { small: facePhotoUrl(c, 480), big: facePhotoUrl(c, 1200) };
}
export const facePhotoUrl = (p: { driveFileId: string; wm?: string; url?: string; sm?: string }, width = 480) =>
  p.url ? (width <= 900 && p.sm ? p.sm : p.url) : p.wm ? p.wm.replace("{size}", String(width <= 480 ? 480 : width <= 1600 ? 1600 : 2560)) : drivePhoto(p.driveFileId, width);
/**
 * The file a guest saves, from Google's picture server. A page may read it (unlike Drive's own download link), and no
 * StuPanel server is needed in between. Original ("=d") is the camera's file byte for byte (checked 23-DEC-2026: same
 * SHA-256 as on Drive). Medium / Small: the longer side at most 3840 / 2560 px (the same words as GOOGLE_SIZE in the API).
 */
export const faceFileFromGoogle = (driveFileId: string, size: "original" | "medium" | "small") =>
  `https://lh3.googleusercontent.com/d/${driveFileId}=${size === "medium" ? "s3840-l85" : size === "small" ? "s2560-l80" : "d"}`;
export const day = (d?: string | null) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");
export const dayTime = (d?: string | null) => (d ? new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }) : "");
export const errText = (d: { message?: string | string[] } | null | undefined, fallback: string) =>
  (Array.isArray(d?.message) ? d?.message[0] : d?.message) || fallback;

/** Where photos uploaded from a phone or computer go inside the program's raw files on Drive. */
export const FACE_UPLOAD_PATH = "Face search";
