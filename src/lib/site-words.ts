/**
 * Every word a studio website writes by itself (menus, titles, buttons, the booking form…), in English and Bangla.
 * The studio can change any of them (Website → Design → Words, Faisal 23-DEC-2026) or leave optional lines out.
 * Saved as `words` in the website's content: key → own wording, or false = left out. Nothing saved = these words.
 * {n}, {name}… are filled in by the website and are kept in the studio's own wording too.
 */
export type SiteWordsOwn = Record<string, string | false>;
/** `off`: the line may be left out. `long`: a sentence (a bigger box in the editor). */
type W = { en: string; bn: string; off?: boolean; long?: boolean; label?: string };
type Group = { id: string; title: string; where: string; /** Shown first; the rest sit under "Small words" */ main?: boolean; words: Record<string, W> };

const w = (en: string, bn: string, o: Omit<W, "en" | "bn"> = {}): W => ({ en, bn, ...o });
/** The small line above a title. */
const line = (en: string, bn: string): W => ({ en, bn, off: true, label: "Small line above" });
const title = (en: string, bn: string): W => ({ en, bn, label: "Title" });
const sub = (en: string, bn: string): W => ({ en, bn, off: true, long: true, label: "Sentence under it" });

export const WORD_GROUPS: Group[] = [
  { id: "menu", title: "Menu", where: "Every page", main: true, words: {
    navPortfolio: w("Portfolio", "অ্যালবাম"), navFilms: w("Films", "ভিডিও"), navAbout: w("About", "আমাদের কথা"), navPackages: w("Packages", "প্যাকেজ"), navStories: w("Stories", "গল্প"),
    navReviews: w("Reviews", "রিভিউ"), navFaq: w("FAQ", "জিজ্ঞাসা"), navContact: w("Contact", "যোগাযোগ"), navHome: w("Home", "হোম"),
  } },
  { id: "buttons", title: "Main buttons", where: "Every page", main: true, words: {
    book: w("Book us", "বুক করুন", { label: "Button at the top" }), bookDate: w("Book your date", "তারিখ বুক করুন", { label: "Big button" }),
    seeAlbums: w("See our albums", "অ্যালবাম দেখুন", { label: "Second button, first screen" }), seeWork: w("See our work", "আমাদের কাজ দেখুন", { label: "Button on phones, first screen" }),
    talk: w("Talk to the studio", "আমাদের সাথে কথা বলুন", { label: "Under About" }), waChat: w("Chat on WhatsApp", "হোয়াটসঅ্যাপে কথা বলুন", { label: "WhatsApp" }),
  } },
  { id: "albums", title: "Albums", where: "Home", main: true, words: {
    albumsLine: line("recent", "সাম্প্রতিক"), albumsTitle: title("Albums", "অ্যালবাম"), albumsAll: w("View all albums", "সব অ্যালবাম দেখুন", { label: "Button" }), viewGallery: w("View gallery", "ছবি দেখুন", { label: "On each album" }),
  } },
  { id: "film", title: "Film", where: "Home", main: true, words: {
    filmLine: line("wedding", "বিয়ের"), filmTitle: title("Films", "ভিডিও"), filmMore: w("More films", "আরও ভিডিও", { label: "Button" }),
  } },
  { id: "stories", title: "Stories", where: "Home", main: true, words: {
    storiesLine: line("from our", "আমাদের"), storiesTitle: title("Stories", "গল্প"), storyRead: w("Read the story", "গল্পটা পড়ুন", { label: "Link" }), storiesAll: w("All stories", "সব গল্প", { label: "Button" }),
  } },
  { id: "packages", title: "Packages", where: "Home", main: true, words: {
    packagesLine: line("our", "আমাদের"), packagesTitle: title("Packages", "প্যাকেজ"), packagesAllN: w("See all {n} packages", "সব {n}টি প্যাকেজ দেখুন", { label: "Button" }), packagesAll: w("See all packages", "সব প্যাকেজ দেখুন", { label: "Button (price list)" }),
    packageView: w("View package", "প্যাকেজ দেখুন", { label: "On each package" }), packageAsk: w("Ask about this", "এটি নিয়ে জানতে চাই", { label: "Link (price list)" }),
  } },
  { id: "reviews", title: "Reviews", where: "Home", main: true, words: {
    reviewsLine: line("kind", "সবার"), reviewsTitle: title("Words", "ভালোবাসা"), reviewNext: w("Next review", "পরের রিভিউ", { label: "Button" }),
  } },
  { id: "book", title: "Booking form", where: "Home, Contact", main: true, words: {
    formLine: line("save", "ঠিক করুন"), formTitle: title("Your date", "আপনার তারিখ"), formSub: sub("Tell us the date and we will get back to you with a quote.", "তারিখটা জানান, আমরা খরচসহ সব জানিয়ে দেব।"), formSend: w("Send enquiry", "পাঠিয়ে দিন", { label: "Send button" }),
  } },
  { id: "end", title: "Bottom of the page", where: "Every page", main: true, words: {
    endLine: line("let us tell", "এবার বলি"), endTitle: title("Your story next", "আপনার গল্প"),
    endOffice: w("Office", "অফিস", { label: "Heading: address" }), endContact: w("Contact", "যোগাযোগ", { label: "Heading: phone" }), endExplore: w("Explore", "ঘুরে দেখুন", { label: "Heading: pages" }), endFollow: w("Follow", "ফলো করুন", { label: "Heading: social" }),
    endRights: w("All rights reserved.", "সর্বস্বত্ব সংরক্ষিত।", { off: true }), endTop: w("Back to top", "উপরে যান"), endPrivacy: w("Privacy", "গোপনীয়তা"), endTerms: w("Terms", "শর্তাবলি"),
  } },
  { id: "pPortfolio", title: "Portfolio page", where: "Portfolio", main: true, words: {
    portfolioLine: line("our", "আমাদের"), portfolioTitle: title("Portfolio", "কাজ"), portfolioSub: sub("Every album is one family's day. Open one to see it in full.", "প্রতিটি অ্যালবাম একটি পরিবারের একটি দিন। খুলে পুরোটা দেখুন।"),
    all: w("All", "সব", { label: "First button of the list" }), photosN: w("{n} photos", "{n}টি ছবি", { label: "Count on an album" }),
  } },
  { id: "pFilms", title: "Films page", where: "Films", main: true, words: {
    filmsLine: line("wedding", "বিয়ের"), filmsTitle: title("Films", "ভিডিও"), filmsSub: sub("Cut to the sound of the day itself. Press play and turn the volume up.", "সেই দিনের আসল আওয়াজ আর হাসিতে সাজানো। শব্দ বাড়িয়ে দেখুন।"), filmsLoad: w("Load more films ({n} more)", "আরও ভিডিও দেখুন (আরও {n}টি)", { label: "Button" }),
  } },
  { id: "pPackages", title: "Packages page", where: "Packages", main: true, words: {
    packLine: line("our", "আমাদের"), packTitle: title("Packages", "প্যাকেজ"),
    packSub: sub("Open a package to see every day, what you get and the price. Add the extras you like and ask for your date.", "প্যাকেজ খুলে দেখুন প্রতিটি দিন, কী কী পাবেন আর খরচ। বাড়তি কিছু চাইলে যোগ করে তারিখ জানান।"),
    packSub2: { ...sub("Clear prices, no surprises. Tell us your events and we will shape one around your days.", "পরিষ্কার দাম, লুকানো কিছু নেই। আপনার অনুষ্ঠানগুলো জানান, সেভাবেই সাজিয়ে দেব।"), label: "Sentence under it (price list)" },
    packBetween: w("Something in between?", "মাঝামাঝি কিছু চান?", { label: "Box at the end" }), packBetweenSub: w("Tell us your days and the people, and we will shape a package for you.", "কয় দিন আর কতজন লোক লাগবে জানান, আপনার মতো করে প্যাকেজ বানিয়ে দেব।", { long: true, label: "Box at the end, sentence" }),
    packOwn: w("Build my own", "নিজের মতো বানাই", { label: "Box at the end, button" }), packWa: w("Ask on WhatsApp", "হোয়াটসঅ্যাপে জিজ্ঞেস করুন", { label: "WhatsApp button" }),
  } },
  { id: "pAbout", title: "About page", where: "About", main: true, words: {
    aboutLine: line("about", "আমাদের"), aboutPage: title("The studio", "স্টুডিও"), teamLine: { ...line("meet", "পরিচয়"), label: "Small line above the team" }, teamTitle: w("The team", "আমাদের টিম", { label: "Title of the team" }),
  } },
  { id: "pReviews", title: "Reviews page", where: "Reviews", main: true, words: {
    revLine: line("kind", "সবার"), revTitle: title("Words", "ভালোবাসা"), revSub: sub("What families told us after their albums arrived.", "অ্যালবাম হাতে পেয়ে পরিবারগুলো যা বলেছেন।"),
  } },
  { id: "pFaq", title: "Questions page", where: "FAQ", main: true, words: {
    faqLine: line("good to", "জেনে"), faqTitle: title("Know", "রাখুন"), faqSub: sub("The questions couples ask us most.", "যে প্রশ্নগুলো সবচেয়ে বেশি শুনি।"),
  } },
  { id: "pContact", title: "Contact page", where: "Contact", main: true, words: {
    contactLine: line("save", "ঠিক করুন"), contactTitle: title("Your date", "আপনার তারিখ"), contactSub: sub("Tell us the date and the events. We answer every enquiry ourselves.", "তারিখ আর অনুষ্ঠানগুলো জানান। প্রতিটি বার্তার উত্তর আমরা নিজেরাই দিই।"),
    contactPhone: w("Phone", "ফোন"), contactEmail: w("Email", "ইমেইল"), contactOffice: w("Office", "অফিস"), contactHours: w("Hours", "সময়"), contactAreas: w("Where we work", "যেখানে কাজ করি", { label: "Heading: towns" }),
  } },
  { id: "pStories", title: "Stories page", where: "Stories", main: true, words: {
    storyLine: line("wedding", "বিয়ের"), storyTitle: title("Stories", "গল্প"), storySub: sub("Notes from the weddings we photograph.", "যে বিয়েগুলোর ছবি তুলি, সেখান থেকে কিছু কথা।"), storyOne: w("a story", "একটি গল্প", { label: "Above a story without a date" }),
  } },
  { id: "pThanks", title: "Thank-you page", where: "After the form is sent", main: true, words: {
    thanksLine: line("thank", "অনেক"), thanksTitle: title("You", "ধন্যবাদ"), thanksText: w("Your enquiry reached {studio}. We will call or message you soon.", "আপনার বার্তা {studio} পেয়েছে। খুব শিগগিরই আমরা যোগাযোগ করব।", { long: true, label: "Message" }), backHome: w("Back to home", "হোমে ফিরুন", { label: "Button" }),
  } },
  { id: "mono", title: "Gallery White", where: "Only the Gallery White look", words: {
    mWork: w("Work", "কাজ"), mAllWork: w("All work", "সব কাজ"), mAbout: w("About {studio}", "{studio} সম্পর্কে"), mBooking: w("Make a booking", "বুকিং দিন"), mBookingSub: w("Fill in the form and we will prepare your quotation.", "ফর্মটা পূরণ করুন, আমরা খরচের হিসাব পাঠিয়ে দেব।", { long: true }),
    mView: w("View", "দেখুন"), mPrivacy: w("Privacy Policy", "গোপনীয়তা নীতি"), mTerms: w("Terms & Conditions", "শর্তাবলি"),
  } },
  { id: "form", title: "Booking form boxes", where: "Booking form", words: {
    fName: w("Your name", "আপনার নাম"), fPhone: w("Phone or WhatsApp", "ফোন বা হোয়াটসঅ্যাপ"), fEmail: w("Email", "ইমেইল"), fYourEvent: w("Your event", "আপনার অনুষ্ঠান"), fEventN: w("Event {n}", "অনুষ্ঠান {n}"), fEvent: w("Event", "অনুষ্ঠান"),
    fUnsure: w("Not sure", "ঠিক হয়নি"), fOther: w("Other", "অন্য কিছু"), fWhich: w("Which event?", "কোন অনুষ্ঠান?"), fWhichEg: w("e.g. Aqiqah, anniversary", "যেমন: আকিকা, বিবাহবার্ষিকী"), fDate: w("Date", "তারিখ"), fTime: w("Time of day", "কোন সময়"),
    fMorning: w("Morning", "সকাল"), fDay: w("Day", "দিন"), fEvening: w("Evening", "সন্ধ্যা"), fFullDay: w("Full day", "সারা দিন"), fPackage: w("Package", "প্যাকেজ"), fLocked: w("Package: {name}. Only the dates are needed for each event.", "প্যাকেজ: {name}। শুধু প্রতিটি অনুষ্ঠানের তারিখ দিন।", { long: true }),
    fAdd: w("+ Add another event", "+ আরেকটি অনুষ্ঠান যোগ করুন"), fAddons: w("Add-ons you picked", "আপনার বেছে নেওয়া বাড়তি সেবা"), fNote: w("Anything we should know", "আর কিছু জানাতে চান?"), fNoteEg: w("Venue, number of guests, anything special", "কোথায় অনুষ্ঠান, কতজন অতিথি, বিশেষ কিছু"), fSending: w("Sending", "পাঠানো হচ্ছে"),
    fGroupOther: w("Other packages", "অন্য প্যাকেজ"),
    doneLine: w("thank you", "ধন্যবাদ"), doneTitle: w("Enquiry sent", "বার্তা পাঠানো হয়েছে"), doneText: w("We have your date. The studio will call or message you soon.", "আপনার তারিখ পেয়েছি। স্টুডিও শিগগিরই যোগাযোগ করবে।", { long: true }), waNow: w("Chat on WhatsApp now", "এখনই হোয়াটসঅ্যাপে কথা বলুন"),
    eName: w("Please write your name.", "আপনার নাম লিখুন।"), ePhone: w("Please write a phone number we can reach you on.", "যোগাযোগের জন্য একটি ফোন নম্বর লিখুন।", { long: true }), ePhoneBd: w("Please write the 11-digit mobile number, like 01712345678.", "১১ সংখ্যার মোবাইল নম্বর লিখুন, যেমন 01712345678।", { long: true }), eEmail: w("Please check the email address.", "ইমেইল ঠিকানাটা আবার দেখুন।"),
    eChanged: w("This package changed a moment ago. Please open it again and check what you chose.", "এই প্যাকেজ একটু আগে বদলেছে। আবার খুলে আপনার বাছাই দেখে নিন।", { long: true }), eAgain: w("We did not get an answer. Press send again: your message is never counted twice.", "উত্তর পাওয়া যায়নি। আবার পাঠান চাপুন: একই বার্তা দুইবার ধরা হবে না।", { long: true }),
    pickLost: w("We could not bring over the package you chose. Please choose it again, or send your message without it.", "আপনি যে প্যাকেজ বেছেছিলেন সেটা এখানে আনা যায়নি। আবার বেছে নিন, অথবা প্যাকেজ ছাড়াই বার্তা পাঠান।", { long: true }), pickOpen: w("Choose the package again", "প্যাকেজ আবার বেছে নিন"),
    eMany: w("Too many tries. Please wait a minute and send again.", "অনেকবার চেষ্টা হয়েছে। এক মিনিট পর আবার পাঠান।", { long: true }), eOffer: w("This package is not offered now. Please open the packages page again and choose another one.", "এই প্যাকেজটা এখন আর নেই। প্যাকেজের পাতা আবার খুলে অন্য একটা বেছে নিন।", { long: true }), eFail: w("That did not go through. Please check the phone number and send again.", "পাঠানো যায়নি। ফোন নম্বরটা দেখে আবার পাঠান।", { long: true }), eNet: w("No internet connection. Please try again.", "ইন্টারনেট সংযোগ নেই। আবার চেষ্টা করুন।", { long: true }),
  } },
  { id: "offer", title: "One package's page", where: "Packages", words: {
    oAsk: w("Ask for the price", "দাম জানতে যোগাযোগ করুন"), oFrom: w("from", "শুরু"), oFromCap: w("From", "শুরু"), oPrice: w("Price", "দাম"), oTotal: w("Total", "মোট"), oOffer: w("Offer", "অফার"), oToday: w("Offer ends today", "অফার আজই শেষ"), oLeft: w("Offer: {n} days left", "অফার: আর {n} দিন"), oUntil: w("Offer until {date}", "অফার {date} পর্যন্ত"),
    oEnds: w("Offer ends in", "অফার শেষ হতে বাকি"), oD1: w("day", "দিন"), oDn: w("days", "দিন"), oH: w("hrs", "ঘণ্টা"), oM: w("min", "মিনিট"), oS: w("sec", "সেকেন্ড"),
    oExtras: w("Add extras", "বাড়তি সেবা যোগ করুন"), oPerDay: w("per day", "প্রতিদিন"), oFree: w("Free", "ফ্রি"), oBook: w("Book this package", "এই প্যাকেজ বুক করুন"), oBookShort: w("Book this", "বুক করুন"), oTrust: w("No payment now. We confirm your date first.", "এখন কোনো টাকা লাগবে না। আগে আপনার তারিখ নিশ্চিত করি।", { long: true, off: true }),
    oDays: w("Your {n} days", "আপনার {n} দিন"), oTheDay: w("The day", "অনুষ্ঠানের দিন"), oDayN: w("Day {n}", "দিন {n}"), oDay: w("Day", "দিন"), oGets: w("What you get", "যা যা পাবেন"), oFilm: w("The film", "ভিডিও"), oKnow: w("Good to know", "জেনে রাখুন"), oDate: w("Ask for your date", "আপনার তারিখ জানান"),
    oBride: w("Bride's side", "কনের পক্ষ"), oGroom: w("Groom's side", "বরের পক্ষ"),
  } },
  { id: "list", title: "Price list", where: "Packages (from your price list)", words: {
    lPhoto: w("Photo only", "শুধু ছবি"), lDay: w("1 day", "১ দিন"), lDays: w("{n} days", "{n} দিন"), lStandard: w("Standard", "স্ট্যান্ডার্ড"), lLite: w("Lite", "লাইট"), lCompare: w("Compare packages", "প্যাকেজ তুলনা করুন"),
    lDaysHours: w("{n} days · {h} hours each", "{n} দিন · প্রতিদিন {h} ঘণ্টা"), lDaysCover: w("{n} days of coverage", "{n} দিনের কাজ"), lHoursCover: w("{n} hours of coverage", "{n} ঘণ্টার কাজ"), lAllPhotos: w("All photos edited", "সব ছবি এডিট করা"), lPhotos: w("{n} edited photos", "{n}টি এডিট করা ছবি"),
    lTrailer: w("{n} trailer", "{n}টি ট্রেইলার"), lTrailers: w("{n} trailers", "{n}টি ট্রেইলার"), lFilm: w("{n} full film", "{n}টি ফুল ভিডিও"), lFilms: w("{n} full films", "{n}টি ফুল ভিডিও"),
    lOwnLine: w("build", "বানান"), lOwn: w("Your own", "নিজের মতো"), lStep1: w("1. Start with a package", "১. একটি প্যাকেজ বেছে নিন"), lStep2: w("2. Add what you need", "২. যা দরকার যোগ করুন"), lYours: w("Your package", "আপনার প্যাকেজ"), lNone: w("No package yet", "এখনো প্যাকেজ বাছা হয়নি"),
    lGuide: w("A guide price for one event. The studio confirms the final quote.", "একটি অনুষ্ঠানের আনুমানিক দাম। চূড়ান্ত হিসাব স্টুডিও জানাবে।", { long: true }), lSend: w("Send this to the studio", "স্টুডিওকে পাঠান"), lCustom: w("Need something between two packages, or more days? We make custom quotes every week.", "দুই প্যাকেজের মাঝামাঝি কিছু বা আরও দিন লাগবে? আমরা আপনার মতো করে হিসাব দিই।", { long: true, off: true }), lCustomBtn: w("Ask for a custom quote", "আলাদা হিসাব চাই"),
    tPrice: w("Price", "দাম"), tTeam: w("Team", "টিম"), tCover: w("Coverage", "কাজের সময়"), tPhotos: w("Edited photos", "এডিট করা ছবি"), tFilms: w("Films", "ভিডিও"), tAlso: w("Also", "আরও"), tDelivery: w("Delivery", "ডেলিভারি"), tAll: w("All", "সব"),
  } },
  { id: "other", title: "Other small words", where: "Here and there", words: {
    badge: w("Booking this season", "এই মৌসুমের বুকিং চলছে", { label: "Round badge on the photo" }), lostLine: w("lost", "পাওয়া যায়নি"), lostTitle: w("Page", "পাতা"), lostText: w("This page is not here any more. The albums and packages are one tap away.", "এই পাতাটি এখন আর নেই। অ্যালবাম ও প্যাকেজ এক চাপ দূরে।", { long: true }),
    privacyLine: w("your", "আপনার"), privacyTitle: w("Privacy", "গোপনীয়তা"), termsLine: w("the", "আমাদের"), termsTitle: w("Terms", "শর্তাবলি"),
    soonAlbums: w("Albums are on their way.", "অ্যালবাম শিগগিরই আসছে।"), soonFilms: w("Films are on their way.", "ভিডিও শিগগিরই আসছে।"), soonReviews: w("Reviews are on their way.", "রিভিউ শিগগিরই আসছে।"), soonStories: w("Stories are on their way.", "গল্প শিগগিরই আসছে।"), soonFaq: w("Ask us anything on the Contact page.", "যেকোনো প্রশ্ন যোগাযোগ পাতা থেকে জিজ্ঞেস করুন।"), soonPackages: w("Ask us for the current packages.", "এখনকার প্যাকেজ জানতে যোগাযোগ করুন।"),
    mYears: w("Experience", "অভিজ্ঞতা"), mWeddings: w("Weddings", "বিয়ে"), mMeet: w("meet", "পরিচয়"), mSince: w("Since {n}", "{n} থেকে"),
  } },
];

const ALL: Record<string, W> = Object.assign({}, ...WORD_GROUPS.map(g => g.words));
export const WORD_KEYS = Object.keys(ALL);
export const wordInfo = (key: string) => ALL[key];
export type WordVars = Record<string, string | number>;

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
export const bnDigits = (s: string | number) => String(s).replace(/\d/g, d => BN_DIGITS[Number(d)]);

type Has = { words?: SiteWordsOwn; lang?: string };
/** The website's own word before the studio changed it. */
export const usualWord = (key: string, lang?: string) => (lang === "bn" ? ALL[key]?.bn : ALL[key]?.en) ?? "";
/** The word to show; "" when the studio left it out. */
export function wordOf(c: Has, key: string, vars?: WordVars): string {
  const own = c.words?.[key];
  if (own === false) return "";
  const s = own || usualWord(key, c.lang);
  return vars ? s.replace(/\{(\w+)\}/g, (all, k) => (k in vars ? (c.lang === "bn" && typeof vars[k] === "number" ? bnDigits(vars[k]) : String(vars[k])) : all)) : s;
}
/** Placeholders the usual word has and the studio's wording lost ("{n}"): the number would not show. */
export const lostParts = (key: string, own: string) => (ALL[key]?.en.match(/\{\w+\}/g) ?? []).filter(p => !own.includes(p));

/** What the studio's price list says about the team, in Bangla. */
const TEAM_BN: [RegExp, string][] = [[/drone pilots?/gi, "ড্রোন পাইলট"], [/photographers?/gi, "ফটোগ্রাফার"], [/cinematographers?/gi, "সিনেমাটোগ্রাফার"], [/photo editors?/gi, "ফটো এডিটর"], [/video editors?/gi, "ভিডিও এডিটর"], [/assistants?/gi, "সহকারী"]];
export const teamWords = (s: string, lang?: string) => (lang === "bn" ? bnDigits(TEAM_BN.reduce((t, [a, b]) => t.replace(a, b), s)).replace(/([০-৯]+) (?=[\u0980-\u09FF])/g, "$1 জন ") : s);
/** Names of events the form offers when the studio listed none (the English one is what the studio receives). */
export const KIND_BN: Record<string, string> = { Holud: "হলুদ", Mehendi: "মেহেদি", Akdh: "আকদ", Wedding: "বিয়ে", Reception: "বৌভাত / রিসেপশন", Engagement: "এনগেজমেন্ট", Birthday: "জন্মদিন" };
