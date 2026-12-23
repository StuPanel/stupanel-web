/**
 * A studio website's Terms and Privacy pages.
 * The studio can write its own (Website → Terms & privacy); until then these standard words are shown.
 * Simple writing rules, so any studio can lay out a policy without HTML:
 *   "## Heading" on its own line → a heading in the site's own heading font
 *   "- point" lines → a list
 *   a blank line → a new paragraph
 */
export type LegalPage = "terms" | "privacy";
export type LegalBlock = { kind: "h"; text: string } | { kind: "p"; text: string } | { kind: "ul"; items: string[] };

export const LEGAL_MAX = 15000;

/** The standard words, written in the same simple format, so a studio can start from them and change what it likes. */
export function standardLegal(page: LegalPage, studio: string, lang?: string): string {
  if (lang === "bn") return page === "privacy"
    ? [
        "## এই ওয়েবসাইট কী তথ্য নেয়",
        `বুকিং ফর্ম পাঠালে ${studio} আপনার লেখা তথ্যগুলো পায়: নাম, ফোন নম্বর, অনুষ্ঠানের তারিখ, বেছে নেওয়া প্যাকেজ ও আপনার বার্তা। শুধু ঘুরে দেখলে কোনো ব্যক্তিগত তথ্য নেওয়া হয় না।`,
        "## কী কাজে লাগে",
        `শুধু আপনার প্রশ্নের উত্তর দিতে ও বুকিং সাজাতে। ${studio} আপনার তথ্য বিজ্ঞাপনদাতাদের কাছে বিক্রি বা শেয়ার করে না।`,
        "## কোথায় রাখা হয়",
        `বার্তাগুলো StuPanel-এ রাখা হয়। এই সফটওয়্যার দিয়ে ${studio} তাদের বুকিং সামলায়।`,
        "## ভিডিও ও ফন্ট",
        "ভিডিও চলে YouTube-এর গোপনীয়তা-বান্ধব প্লেয়ারে, আর শুধু আপনি প্লে চাপলেই লোড হয়। কিছু ফন্ট Google Fonts থেকে লোড হয়।",
        "## আপনার অধিকার",
        `আপনার পাঠানো তথ্য দেখতে, ঠিক করতে বা মুছতে চাইলে যোগাযোগ পাতা থেকে ${studio}-এর সাথে কথা বলুন।`,
      ].join("\n\n")
    : [
        "## ছবি ও ভিডিও",
        `এই ওয়েবসাইটের প্রতিটি ছবি ও ভিডিও ${studio}-এর, পরিবারের অনুমতি নিয়ে দেখানো হয়েছে। দয়া করে কপি বা ব্যবহার করবেন না।`,
        "## দাম",
        "এখানে দেখানো দাম একটি ধারণা। চূড়ান্ত দাম আপনার তারিখ, জায়গা ও অনুষ্ঠানের ওপর নির্ভর করে, এবং কোটেশনে নিশ্চিত করা হয়।",
        "## বুকিং",
        `ফর্ম পাঠানো মানে শুধু জানতে চাওয়া, বুকিং নয়। ${studio} নিশ্চিত করার পরই আপনার তারিখ রাখা হয়।`,
        "## পরিবর্তন",
        `${studio} যেকোনো সময় এই ওয়েবসাইট, প্যাকেজ ও শর্ত বদলাতে পারে।`,
      ].join("\n\n");
  return page === "privacy"
    ? [
        "## What this site collects",
        `When you send the booking form, ${studio} receives what you typed: your name, phone number, wedding date, the package you picked and your message. Nothing is collected if you only look around.`,
        "## What it is used for",
        `Only to answer your enquiry and plan your booking. ${studio} does not sell or share your details with advertisers.`,
        "## Where it is kept",
        `Enquiries are stored in StuPanel, the studio software ${studio} uses to manage its bookings.`,
        "## Videos and fonts",
        "Films play from YouTube's privacy-enhanced player and only load when you press play. Fonts are loaded from Google Fonts.",
        "## Your choices",
        `To see, correct or delete what you sent, contact ${studio} using the details on the Contact page.`,
      ].join("\n\n")
    : [
        "## Photos and films",
        `Every photo and film on this site belongs to ${studio} and is shown with the families' permission. Please do not copy or reuse them.`,
        "## Prices",
        "Prices shown are a guide. Your final price depends on your dates, places and the events you choose, and is confirmed in your quote.",
        "## Bookings",
        `Sending the form is an enquiry, not a booking. Your date is held only after ${studio} confirms it with you.`,
        "## Changes",
        `${studio} may update this site, its packages and these terms at any time.`,
      ].join("\n\n");
}

/** Turns the written text into headings, paragraphs and lists. Lines next to each other stay in one paragraph. */
export function parseLegal(src: string): LegalBlock[] {
  const out: LegalBlock[] = [];
  let para: string[] = [];
  let list: string[] = [];
  const flushPara = () => { if (para.length) { out.push({ kind: "p", text: para.join("\n") }); para = []; } };
  const flushList = () => { if (list.length) { out.push({ kind: "ul", items: list }); list = []; } };
  for (const raw of src.replace(/\r/g, "").split("\n")) {
    const line = raw.trim();
    if (!line) { flushPara(); flushList(); continue; }
    const h = /^#{1,3}\s+(.+)$/.exec(line);
    if (h) { flushPara(); flushList(); out.push({ kind: "h", text: h[1].trim() }); continue; }
    const li = /^(?:[-*•]|\d+[.)])\s+(.+)$/.exec(line);
    if (li) { flushPara(); list.push(li[1].trim()); continue; }
    flushList();
    para.push(line);
  }
  flushPara(); flushList();
  return out;
}
