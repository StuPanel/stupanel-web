/** The pages of the Website editor: their names, what they are for, where they stand in the menu and what the preview shows beside them. */
import { BarChart3, BookOpen, Clapperboard, Droplet, Home, Images, LayoutDashboard, LayoutGrid, LayoutTemplate, Link2, MessageSquareQuote, Package, Palette, PenLine, Phone, Scale, Search, Sparkles, TrendingUp, Type, Users } from "lucide-react";
import type { Icon } from "./ed-kit";

export type Tab = "overview" | "visitors" | "home" | "about" | "albums" | "films" | "stories" | "packages" | "more" | "contact" | "legal"
  | "design" | "layout" | "colours" | "fonts" | "brand" | "words" | "address" | "seo" | "tracking" | "photos";
export type TabInfo = { name: string; icon: Icon; help: string; /** No preview: the settings take the page */ wide?: boolean; /** The website's page beside it */ page?: string };

export const TABS: Record<Tab, TabInfo> = {
  overview: { name: "Overview", icon: LayoutDashboard, wide: true, help: "How your website is doing, and what is left to finish." },
  visitors: { name: "Visitors", icon: TrendingUp, wide: true, help: "How many people visit, where they come from and what they open." },
  home: { name: "Home page", icon: Home, page: "", help: "The parts of your Home page, top to bottom. Open a part to change it, or drag it to move it." },
  about: { name: "About", icon: Users, page: "about", help: "Your story, your photo and your team." },
  albums: { name: "Albums", icon: Images, page: "portfolio", help: "Each album is a wedding you covered." },
  films: { name: "Films", icon: Clapperboard, page: "films", help: "Your wedding films from YouTube." },
  stories: { name: "Stories", icon: BookOpen, page: "stories", help: "Short posts about weddings. They help people find you on Google." },
  packages: { name: "Packages", icon: Package, page: "packages", help: "What you sell. Each package has its own page and link; the first two show on Home." },
  more: { name: "Reviews & FAQ", icon: MessageSquareQuote, page: "reviews", help: "Words from your clients, and answers people always ask for." },
  contact: { name: "Contact", icon: Phone, page: "contact", help: "How visitors reach you." },
  legal: { name: "Terms & privacy", icon: Scale, page: "terms", help: "Your own rules, linked at the bottom of every page." },
  design: { name: "Look", icon: Palette, page: "", help: "Colours, fonts and layout in one step. Your words, photos and logo stay as they are." },
  layout: { name: "Layout", icon: LayoutTemplate, page: "", help: "Pick a layout for each part. All of them fit phones by themselves." },
  colours: { name: "Colours", icon: Droplet, page: "", help: "Start from a ready set, or choose each colour yourself." },
  fonts: { name: "Fonts", icon: Type, page: "", help: "Start with a ready pair, then change any part." },
  brand: { name: "Logo & name", icon: Sparkles, page: "", help: "Set once and used on every page." },
  words: { name: "Words", icon: PenLine, page: "", help: "Every title and button can say what you want. Press a text in the preview to change it." },
  address: { name: "Address & domain", icon: Link2, wide: true, help: "Where people find your website, and whether it is online." },
  seo: { name: "Google & sharing", icon: Search, help: "How your website looks in Google, and when someone shares your link." },
  tracking: { name: "Ads & analytics", icon: BarChart3, wide: true, help: "See which ads and pages bring bookings. All of these are optional." },
  photos: { name: "All photos", icon: LayoutGrid, wide: true, help: "Every photo on your website. Add photos here or right where you use them." },
};
export type GroupId = "pages" | "look" | "settings";
export const GROUPS: { id: GroupId; name: string; tabs: Tab[] }[] = [
  { id: "pages", name: "Pages", tabs: ["home", "about", "albums", "films", "stories", "packages", "more", "contact", "legal"] },
  { id: "look", name: "Design", tabs: ["design", "layout", "colours", "fonts", "brand", "words"] },
  { id: "settings", name: "Settings", tabs: ["address", "seo", "tracking"] },
];
export const groupOf = (t: Tab): GroupId | null => GROUPS.find(g => g.tabs.includes(t))?.id ?? null;
/** The settings a page of the website belongs to (someone walked there in the preview). */
export const TAB_OF_PAGE: Record<string, Tab> = { "": "home", about: "about", portfolio: "albums", films: "films", stories: "stories", packages: "packages", reviews: "more", faq: "more", contact: "contact", terms: "legal", privacy: "legal", "thank-you": "words" };

/** "Find a setting": every setting by the words a studio would type, and the page it is on. */
export const FIND: { what: string; tab: Tab; words?: string; part?: string }[] = [
  { what: "Headline and first words", tab: "home", part: "first", words: "title hero text kicker intro introduction script small line" },
  { what: "First screen photos", tab: "home", part: "photos", words: "main cover banner slideshow slider hero computer phone picture image" },
  { what: "Order of the Home page parts", tab: "home", words: "move sort section hide show arrange" }, { what: "Moving words", tab: "home", part: "marquee", words: "events marquee holud mehendi reception" },
  { what: "About title, text and photo", tab: "about", words: "story studio us" }, { what: "Team", tab: "about", words: "member staff people photographer" }, { what: "QR code for ID cards", tab: "about", words: "card scan" },
  { what: "Albums and covers", tab: "albums", words: "portfolio gallery wedding photos category" }, { what: "Place, date and words of an album", tab: "albums", words: "venue location story text google" }, { what: "YouTube films", tab: "films", words: "video cinematography trailer" }, { what: "Stories (blog)", tab: "stories", words: "post article news" },
  { what: "Packages and prices", tab: "packages", words: "price offer discount extras service" }, { what: "Reviews", tab: "more", words: "testimonial client feedback" }, { what: "Questions and answers", tab: "more", part: "faqs", words: "faq help" },
  { what: "Phone, WhatsApp and email", tab: "contact", words: "number call mobile" }, { what: "Address and open hours", tab: "contact", words: "office location time map" }, { what: "Your city and the towns you cover", tab: "contact", part: "towns", words: "google area district place where work local travel" }, { what: "Facebook, Instagram, YouTube links", tab: "contact", words: "social media page" }, { what: "Line at the bottom of the page", tab: "contact", words: "footer" },
  { what: "Terms and conditions", tab: "legal", words: "rules advance policy" }, { what: "Privacy policy", tab: "legal", part: "privacy", words: "data" },
  { what: "Look of the website", tab: "design", words: "theme template style design" }, { what: "My saved designs", tab: "design", words: "keep save theme" }, { what: "First screen layout", tab: "layout", words: "hero photo left right side flip mirror" }, { what: "Menu at the top", tab: "layout", words: "header navigation bar logo place" }, { what: "Album layout", tab: "layout", words: "grid mosaic left right" }, { what: "Bottom of the page layout", tab: "layout", words: "footer" }, { what: "Movement", tab: "layout", words: "animation motion moving" },
  { what: "Colours", tab: "colours", words: "color background text accent dark theme" }, { what: "Buttons and corners", tab: "colours", words: "round shape" }, { what: "Fonts", tab: "fonts", words: "letter type typeface upload bangla size" },
  { what: "Logo", tab: "brand", words: "upload mark picture size bigger smaller" }, { what: "Name on the website", tab: "brand", words: "studio title lettering" }, { what: "Tab icon", tab: "brand", words: "favicon browser" }, { what: "Titles and buttons", tab: "words", words: "text wording book us change translate" }, { what: "Language, Bangla or English", tab: "words", words: "বাংলা bengali translate" },
  { what: "Website address", tab: "address", words: "link url stupanel.com rename change" }, { what: "Your own domain", tab: "address", words: "dns .com connect domain" }, { what: "Take the website offline", tab: "address", words: "unpublish hide close status online" },
  { what: "Title and text in Google", tab: "seo", words: "seo search description" }, { what: "Your photos in Google", tab: "seo", words: "images pictures description alt seo" }, { what: "Picture of a shared link", tab: "seo", words: "facebook whatsapp share image preview" }, { what: "Google Search Console", tab: "seo", words: "verify sitemap bing code" }, { what: "Hide from Google", tab: "seo", words: "noindex search engines" },
  { what: "Facebook Pixel", tab: "tracking", words: "meta ads conversion" }, { what: "Google Analytics", tab: "tracking", words: "ga4 measurement statistics" }, { what: "Google Tag Manager", tab: "tracking", words: "gtm" }, { what: "Facebook catalogue", tab: "tracking", words: "catalog feed products shop" },
  { what: "All photos", tab: "photos", words: "library upload delete unused storage" }, { what: "Visitors", tab: "visitors", words: "traffic statistics views visits" },
];
export function findSettings(q: string) {
  const ws = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!ws.length) return [];
  const score = (f: (typeof FIND)[number]) => { const a = `${f.what} ${TABS[f.tab].name}`.toLowerCase(), b = `${a} ${f.words ?? ""}`; return ws.every(w => b.includes(w)) ? (ws.every(w => a.includes(w)) ? 2 : 1) : 0; };
  return FIND.map(f => ({ f, s: score(f) })).filter(x => x.s).sort((x, y) => y.s - x.s).slice(0, 7).map(x => x.f);
}
