/**
 * AI Face Search settings: the pages, where every setting is, what each page says in one line, and the settings that
 * cancel each other. One gallery has all pages; "for all galleries" has New galleries and the two shared ones.
 */
import { CalendarHeart, DoorClosed, Download, Droplet, Eye, ListChecks, LockKeyhole, Mail, Megaphone, Plus, Upload, UserRound, type LucideIcon } from "lucide-react";
import type { FaceDetail, FaceSettings } from "@/lib/face";

export type PageId = "overview" | "basic" | "links" | "details" | "see" | "down" | "in" | "tell" | "mark" | "cards" | "close" | "new";
export type View = "land" | "pin" | "register" | "wait" | "results" | "photo" | "mail" | "wa" | "follow" | "book" | "top";
export type Save = (patch: Partial<FaceSettings>, extra?: { title?: string }) => Promise<boolean>;

type PageInfo = { name: string; head?: string; sub: string; icon: LucideIcon; views: View[] };
export const PAGES: Record<PageId, PageInfo> = {
  overview: { name: "Overview", icon: ListChecks, views: ["land"], sub: "What happens when a guest opens the link, step by step. Press a step to change it." },
  basic: { name: "Name and cover", head: "This gallery", icon: CalendarHeart, views: ["land"], sub: "The first thing a guest sees, and how long the gallery stays open." },
  links: { name: "Links and codes", icon: LockKeyhole, views: ["pin", "land"], sub: "Who can get in, link by link. Every code is here and nowhere else." },
  details: { name: "Guest details", icon: UserRound, views: ["register", "wait"], sub: "What you ask a guest. You see the answers in the Guests tab." },
  see: { name: "What guests see", head: "Photos", icon: Eye, views: ["results"], sub: "Which photos open after the selfie." },
  down: { name: "Downloads", icon: Download, views: ["results", "photo"], sub: "What a guest can save on their phone." },
  in: { name: "Photos coming in", icon: Upload, views: ["results"], sub: "Who else can put photos in this gallery, and what you check first." },
  tell: { name: "Messages", icon: Mail, views: ["mail", "wa"], sub: "How guests hear that their photos are ready." },
  mark: { name: "Watermark", head: "Your studio, in all galleries", icon: Droplet, views: ["photo"], sub: "Your name or logo on the photos guests see and save." },
  cards: { name: "Follow, book and review", icon: Megaphone, views: ["follow", "book", "photo", "top"], sub: "What guests can do for your studio while they enjoy their photos." },
  close: { name: "Close or remove", head: "When it is over", icon: DoorClosed, views: ["land"], sub: "When the event is over." },
  new: { name: "New galleries", icon: Plus, views: ["land"], sub: "What a new gallery starts with, so you do not set the same things every time." },
};
export const GALLERY_PAGES: PageId[] = ["overview", "basic", "links", "details", "see", "down", "in", "tell", "mark", "cards", "close"];
export const STUDIO_PAGES: PageId[] = ["new", "mark", "cards"];
export const VIEW_NAME: Record<View, string> = { land: "First screen", pin: "Code", register: "The form", wait: "Signed up early", results: "Their photos", photo: "One photo", mail: "Email", wa: "WhatsApp", follow: "Follow", book: "Book us", top: "Button" };

export const isPage = (v: unknown): v is PageId => typeof v === "string" && v in PAGES;

// ─── What the settings add up to ─────────────────────────────────────────────

/** The guests' link asks for its code. */
export const asksPin = (s: FaceSettings) => !!s.pin && s.pinOn !== false;
export const asksDetails = (s: FaceSettings) => (s.register ?? "off") !== "off" && (s.askName !== "hide" || s.askPhone !== "hide" || s.askEmail !== "hide");
export const asksContact = (s: FaceSettings) => (s.register ?? "off") !== "off" && (s.askPhone !== "hide" || s.askEmail !== "hide");
export const followOn = (s: FaceSettings) => (s.followWhen ?? "downloaded") !== "off" && !!(s.followFacebook || s.followInstagram);
export const bookOn = (s: FaceSettings) => s.bookButton !== false && !!s.bookWhatsApp;
export const shortDay = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

export const cardsNow = (s: FaceSettings) => [followOn(s) ? "Follow" : "", bookOn(s) ? "Book us" : "", s.reviewUrl ? "Review" : "", s.shareButton !== false && s.downloads ? "Share" : "", s.topLink ? "Button" : ""].filter(Boolean).join(", ") || "All off";
const BEGIN_NAME: Record<string, string> = { simple: "Selfie only", private: "Private wedding", open: "Open event", later: "Sign up now, photos later", last: "Same as my last gallery" };

/** The line under a page's name in the menu. */
export function nowOf(id: PageId, s: FaceSettings, g: FaceDetail | null, begin = "simple"): string {
  const status = !g ? "" : g.status === "closed" ? "Closed" : g.status === "draft" ? "Not published yet" : "Open for guests";
  switch (id) {
    case "overview": case "close": return status;
    case "basic": return s.expiresAt ? `Open until ${shortDay(s.expiresAt)}` : "No end day";
    case "links": return asksPin(s) ? "Guests type a code" : "No code for guests";
    case "details": return !asksDetails(s) ? "Nothing is asked" : s.register === "required" ? "Asked, must answer" : "Asked, can skip";
    case "see": return s.guestsSee === "all" ? "Every photo" : s.highlightsForAll ? "Their own and Highlights" : "Only their own";
    case "down": return !s.downloads ? "Off" : s.watermark ? "On, with watermark" : `On, ${s.downloadSize ?? "original"} size`;
    case "in": return ["Live app", s.clientUpload ? "client" : "", s.guestUpload && s.guestUpload !== "off" ? "guests" : ""].filter(Boolean).join(", ");
    case "tell": return !asksContact(s) ? "Nobody to send to" : s.notifyEmail === false || s.askEmail === "hide" ? "WhatsApp by hand" : s.notifyWhen === "manual" ? "Email when you press" : "Email when you publish";
    case "mark": return s.watermark ? "On" : "Off";
    case "cards": return cardsNow(s);
    case "new": return BEGIN_NAME[begin] ?? "Selfie only";
  }
}

// ─── Settings that cancel each other ─────────────────────────────────────────

export type Problem = { id: string; page: PageId; title: string; text: string };
export function problems(s: FaceSettings): Problem[] {
  const out: Problem[] = [];
  const late = (w?: string) => w === "downloaded" || w === "download";
  if (!s.downloads && followOn(s) && late(s.followWhen ?? "downloaded")) out.push({ id: "follow", page: "cards", title: "Nobody sees your Follow card", text: "It comes with a download, and downloads are off." });
  if (!s.downloads && bookOn(s) && s.bookWhen === "downloaded" && s.bookKeepCard === false) out.push({ id: "book", page: "cards", title: "Nobody sees your Book us card", text: "It comes after a download, and downloads are off." });
  if (asksDetails(s) && !asksContact(s)) out.push({ id: "contact", page: "details", title: "You can't send guests their photos", text: "They are not asked for a number or an email." });
  else if (asksContact(s) && s.askEmail === "hide" && s.notifyEmail !== false && s.notifyWhen !== "manual") out.push({ id: "email", page: "tell", title: "Nobody can be emailed", text: "Guests are not asked for an email." });
  return out;
}

// ─── Find a setting ──────────────────────────────────────────────────────────

/** `row` = the setting's id on its page (data-set). */
export const FIND: { what: string; page: PageId; row?: string; words?: string }[] = [
  { what: "Name guests see", page: "basic", row: "title", words: "title event gallery rename" }, { what: "Short note", page: "basic", row: "welcome", words: "welcome message text first screen" },
  { what: "Cover photo", page: "basic", row: "cover", words: "picture image link preview facebook whatsapp" }, { what: "Last open day", page: "basic", row: "end", words: "expire end date close by itself deadline" },
  { what: "Guests' code", page: "links", row: "pin", words: "pin password lock 4 digit private" }, { what: "Family code", page: "links", row: "fullPin", words: "all photos couple pin password" },
  { what: "All photos link asks for a code", page: "links", words: "couple family full" }, { what: "VIP link", page: "links", words: "special guests code" },
  { what: "Ask guests who they are", page: "details", row: "register", words: "form name register sign up" }, { what: "WhatsApp number of guests", page: "details", row: "askPhone", words: "phone mobile number form" },
  { what: "Email of guests", page: "details", row: "askEmail", words: "mail address form" }, { what: "Guests can skip the form", page: "details", row: "skip", words: "required must optional" },
  { what: "Photos a guest gets", page: "see", row: "guestsSee", words: "own all every privacy" }, { what: "Highlights for everyone", page: "see", row: "high", words: "couple stage star" },
  { what: "Face matching", page: "see", row: "strictness", words: "strict balanced loose accuracy wrong photos ai" },
  { what: "Guests can save photos", page: "down", row: "downloads", words: "download off on" }, { what: "Save all at once", page: "down", row: "downloadAll", words: "download all many" }, { what: "File size", page: "down", row: "size", words: "original medium small quality 4k download" },
  { what: "Who can send with the Live app", page: "in", row: "liveWho", words: "phone camera photographer team member" }, { what: "Check Live photos first", page: "in", row: "liveReview", words: "approve review hidden" }, { what: "Limit for the Live app", page: "in", row: "liveMax", words: "stop after credits most" },
  { what: "The client can add photos", page: "in", row: "client", words: "upload couple private link" }, { what: "Guests can add photos", page: "in", row: "guest", words: "upload send" }, { what: "Check photos before they join", page: "in", row: "check", words: "approve review yes no" }, { what: "Most photos in total", page: "in", row: "total", words: "limit" },
  { what: "Email guests their photos", page: "tell", row: "mail", words: "notify send ready" }, { what: "When the email goes", page: "tell", row: "when", words: "auto by itself manual" }, { what: "How often guests are emailed", page: "tell", row: "gap", words: "minutes hour live every" }, { what: "WhatsApp message", page: "tell", row: "message", words: "text words send" },
  { what: "Watermark", page: "mark", words: "logo name mark on photos place size strength" }, { what: "Follow card", page: "cards", row: "follow", words: "instagram facebook page like" }, { what: "Book us card", page: "cards", row: "book", words: "whatsapp booking number message" },
  { what: "Review link", page: "cards", row: "review", words: "google facebook rating" }, { what: "Share button on photos", page: "cards", row: "share", words: "tag caption instagram" }, { what: "Button beside your name", page: "cards", row: "top", words: "website link visit now" },
  { what: "Unpublish", page: "close", row: "unpublish", words: "hide draft take back" }, { what: "Close this gallery", page: "close", row: "close", words: "stop end" }, { what: "Remove this gallery", page: "close", row: "remove", words: "delete" },
  { what: "What a new gallery starts as", page: "new", words: "default setup begin" }, { what: "Galleries that share your settings", page: "new", row: "galleries", words: "old older all together" },
];
export function findSetting(q: string, pages: PageId[]) {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const list = FIND.filter(f => pages.includes(f.page));
  const has = (t: string) => words.every(w => t.toLowerCase().includes(w));
  // The setting's own name first, then the words people use for it.
  return [...list.filter(f => has(f.what)), ...list.filter(f => !has(f.what) && has(`${f.what} ${f.words ?? ""} ${PAGES[f.page].name}`))].slice(0, 8);
}
