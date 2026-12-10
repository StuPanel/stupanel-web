/**
 * Every Settings pane and every setting in it, in one list.
 * The sidebar, the mobile list and search all read from here, so a new
 * setting only needs a line here plus a <Row id="…"> in its pane.
 * `keywords` can hold other words people may type (including Bangla).
 */
import {
  Building2, Palette, Globe, CreditCard, FileText, Receipt, Percent, BookOpen,
  CalendarDays, Hash, Monitor, Bell, Shield, HardDrive, Images, Layers, UserCog, PackageCheck, CircleUserRound, MessageSquareText, Music2, Database, PanelLeft, Crown, Handshake, Clock, Mail,
} from "lucide-react";

export type PaneId =
  | "general" | "branding" | "online" | "menu"
  | "worktypes" | "shifts" | "bookings"
  | "payment" | "quotes" | "invoices" | "tax" | "catalog" | "numbering"
  | "team" | "referrals"
  | "portal" | "delivery" | "features" | "music" | "integrations"
  | "notifications" | "reminders" | "whatsapp"
  | "profile" | "security" | "billing" | "data";

export type Pane = { id: PaneId; title: string; sub: string; icon: React.ElementType; color: string; keywords?: string };
export type Entry = { id: string; pane: PaneId; section: string; label: string; keywords?: string };

// Tile colours come from the design-system tokens only.
const C = {
  violet: "var(--tx-7D5CEF, #7D5CEF)", deep: "var(--tx-5B3FD0, #5B3FD0)", ink: "var(--tx-16141D, #16141D)", teal: "#126B66",
  blue: "#1F5C99", orchid: "var(--tx-9E3A8C, #9E3A8C)", green: "#1F8A5B", red: "#C2304F", lavender: "#B29DF8",
};

/** Plain names a new studio understands, in the order a studio thinks about them (Faisal 2-DEC-2026). */
export const GROUPS: { title: string; panes: Pane[] }[] = [
  {
    title: "Your studio",
    panes: [
      { id: "general", title: "Studio details", sub: "Name, phone, address, currency, time zone and language", icon: Building2, color: C.blue, keywords: "general studio profile country" },
      { id: "branding", title: "Logo & look", sub: "Your logo, and the backdrop for your whole studio", icon: Palette, color: C.violet, keywords: "logo branding appearance theme backdrop background colour color glass look" },
      { id: "online", title: "Website & social", sub: "Your website and social pages, shown to clients", icon: Globe, color: C.teal, keywords: "facebook instagram youtube tiktok links social" },
      { id: "menu", title: "Side menu", sub: "Hide or reorder menu items, and the phone buttons", icon: PanelLeft, color: C.ink, keywords: "sidebar side menu order hide show phone bottom bar buttons navigation customise customize" },
    ],
  },
  {
    title: "Programs",
    panes: [
      { id: "worktypes", title: "Program types", sub: "Kinds of programs and the days each one has", icon: Layers, color: C.orchid, keywords: "wedding corporate holud biye parts work types" },
      { id: "shifts", title: "Shifts", sub: "Shift names and their usual times", icon: Clock, color: C.deep, keywords: "shift time day evening night full day morning start end" },
      { id: "bookings", title: "Program rules", sub: "Double booking, confirming, status and cancellation", icon: CalendarDays, color: C.blue, keywords: "booking event rules cancel policy" },
    ],
  },
  {
    title: "Money",
    panes: [
      { id: "payment", title: "How clients pay you", sub: "bKash, Nagad, Rocket and bank, shown on quotes and invoices", icon: CreditCard, color: C.green, keywords: "payment methods bank bkash nagad rocket" },
      { id: "quotes", title: "Quotes", sub: "What every new quote starts with", icon: FileText, color: C.deep, keywords: "quote quotation" },
      { id: "invoices", title: "Invoices & receipts", sub: "Invoice design and payment due date", icon: Receipt, color: C.orchid, keywords: "invoice receipt" },
      { id: "tax", title: "Tax", sub: "Tax added to programs, quotes and invoices", icon: Percent, color: C.red, keywords: "vat gst" },
      { id: "catalog", title: "Services list", sub: "Ready-made lines for invoices", icon: BookOpen, color: C.teal, keywords: "service catalog services price" },
      { id: "numbering", title: "Codes & numbers", sub: "Codes for programs, invoices, quotes, receipts and agreements", icon: Hash, color: C.ink, keywords: "numbering number prefix code serial id PRG INV QT RCT AGR" },
    ],
  },
  {
    title: "Team",
    panes: [
      { id: "team", title: "Team pay", sub: "How your team is paid, and your studio prices", icon: UserCog, color: C.blue, keywords: "salary freelancer payment rate price studio prices" },
      { id: "referrals", title: "Referral pay", sub: "Pay the people who bring you programs", icon: Handshake, color: C.teal, keywords: "referral refer commission bring client reference রেফারেল কমিশন" },
    ],
  },
  {
    title: "Clients & delivery",
    panes: [
      { id: "portal", title: "Client portal", sub: "What clients see in their portal", icon: Monitor, color: C.blue, keywords: "client portal" },
      { id: "delivery", title: "Delivery", sub: "When clients can get their photos and videos", icon: PackageCheck, color: C.teal, keywords: "lock due drive changes corrections" },
      { id: "features", title: "Photo selection", sub: "Clients choose their album photos — on or off", icon: Images, color: C.red, keywords: "photo selection album pick favourite feature on off" },
      { id: "music", title: "Music for videos", sub: "Song choosing, song lists and sharing", icon: Music2, color: C.orchid, keywords: "music song library community stupanel picks share suggest clients popular feature on off" },
      { id: "integrations", title: "Google Drive", sub: "Drive accounts for deliveries and raw files", icon: HardDrive, color: C.green, keywords: "integrations drive google raw" },
    ],
  },
  {
    title: "Messages",
    panes: [
      { id: "notifications", title: "Emails", sub: "Which emails go to you, your team and clients", icon: Mail, color: C.red, keywords: "notifications email alert usage limit log" },
      { id: "reminders", title: "Reminders", sub: "Program and payment reminders that go out by themselves", icon: Bell, color: C.violet, keywords: "reminder payment due event program tomorrow baki" },
      { id: "whatsapp", title: "WhatsApp messages", sub: "Ready messages you send to clients from a program", icon: MessageSquareText, color: C.green, keywords: "whatsapp message template sms" },
    ],
  },
  {
    title: "Account",
    panes: [
      { id: "profile", title: "My account", sub: "Your name, phone, password, sign-in email and devices", icon: CircleUserRound, color: C.deep, keywords: "profile account me name password phone 2-step two factor" },
      { id: "security", title: "Team sign-in & safety", sub: "Who is signed in, signing out, and the studio owner", icon: Shield, color: C.ink, keywords: "security session timeout owner ownership" },
      { id: "billing", title: "Plan & billing", sub: "Your plan, days left and payments", icon: Crown, color: C.deep, keywords: "plan billing subscription trial renew pay upgrade package" },
      { id: "data", title: "Your data", sub: "Download everything as Excel, or delete the studio", icon: Database, color: C.red, keywords: "export excel download backup delete close remove account studio data" },
    ],
  },
];

/** Older links and names that still open the right page. */
export const PANE_ALIASES: Record<string, PaneId> = { appearance: "branding" };

export const PANES: Pane[] = GROUPS.flatMap(g => g.panes);
export const paneById = (id: string) => PANES.find(p => p.id === (PANE_ALIASES[id] ?? id));

export const ENTRIES: Entry[] = [
  // General
  { id: "supportAccess", pane: "security", section: "StuPanel support", label: "Ask me before support opens my studio", keywords: "support admin login access privacy allow permission" },
  { id: "name", pane: "general", section: "Studio", label: "Studio name", keywords: "company business" },
  { id: "phone", pane: "general", section: "Studio", label: "Phone", keywords: "mobile contact number" },
  
  { id: "address", pane: "general", section: "Location", label: "Address", keywords: "location" },
  { id: "city", pane: "general", section: "Location", label: "City", keywords: "town" },
  { id: "state", pane: "general", section: "Location", label: "State / Division", keywords: "region division" },
  { id: "country", pane: "general", section: "Location", label: "Country", keywords: "nation" },
  { id: "currency", pane: "general", section: "Region", label: "Currency", keywords: "taka bdt usd money" },
  { id: "timezone", pane: "general", section: "Region", label: "Time zone", keywords: "time clock" },
  { id: "language", pane: "general", section: "Language", label: "App language", keywords: "bangla bengali english" },

  // Features
  { id: "f-photoSelection", pane: "features", section: "Photo selection", label: "Photo selection", keywords: "pick favourite album select" },
  { id: "f-musicSelection", pane: "music", section: "Music for clients", label: "Music selection", keywords: "song youtube" },
    { id: "menu-order", pane: "menu", section: "Side menu", label: "Side menu order and hidden items", keywords: "sidebar hide show order" },
  { id: "menu-phone", pane: "menu", section: "Phone bottom bar", label: "Phone bottom bar buttons", keywords: "mobile bottom tab" },
  { id: "billing-open", pane: "billing", section: "Plan", label: "Plan & billing", keywords: "plan trial renew" },


  // Work types & shifts
  { id: "workTypes", pane: "worktypes", section: "Program types", label: "Program types and their parts", keywords: "work type wedding corporate school birthday parts days holud biye reception shift template" },

  // Team
  { id: "teamPay", pane: "team", section: "Pay", label: "Pay team by", keywords: "per shift per program rate salary" },
  { id: "clientContact", pane: "team", section: "What the team sees", label: "Client's phone and address", keywords: "client phone email address privacy freelancer team lead contact" },
  { id: "studio-rates", pane: "team", section: "Studio prices", label: "Studio prices for each kind of work", keywords: "rate price photographer cinematographer drone editor setup gear" },

  // Referrals
  { id: "ref-pay", pane: "referrals", section: "Referral pay", label: "Pay people who refer programs", keywords: "commission referral pay on off" },
  { id: "ref-rate", pane: "referrals", section: "Referral pay", label: "Usual referral pay", keywords: "percent profit fixed amount rate commission" },
  { id: "ref-anytime", pane: "referrals", section: "Referral pay", label: "Pay any time", keywords: "before full payment advance early due commission" },

  // Delivery
  { id: "d-lockWhenDue", pane: "delivery", section: "Payment", label: "Lock delivery while money is due", keywords: "due lock unpaid" },
  { id: "mu-picks", pane: "music", section: "Song lists", label: "StuPanel picks", keywords: "stupanel songs suggest" },
  { id: "mu-community", pane: "music", section: "Song lists", label: "Popular in studios", keywords: "community other studios popular" },
  { id: "mu-clients", pane: "music", section: "Song lists", label: "From my clients", keywords: "client songs pasted" },
  { id: "mu-limit", pane: "music", section: "Song lists", label: "Extra songs for each video", keywords: "limit how many outside" },
  { id: "mu-share", pane: "music", section: "Sharing", label: "Share my songs with other studios", keywords: "share community private" },
  { id: "mu-hidden", pane: "music", section: "Sharing", label: "Hidden songs", keywords: "hide hidden bring back" },
  { id: "d-managerCanUnlock", pane: "delivery", section: "Payment", label: "Managers can unlock", keywords: "manager unlock" },
  { id: "d-clientCorrections", pane: "delivery", section: "Changes after delivery", label: "Clients can ask for changes", keywords: "correction change revision edit after delivery" },
  { id: "d-correctionLimit", pane: "delivery", section: "Changes after delivery", label: "How many times", keywords: "correction limit revision" },

  // Branding
  { id: "logo", pane: "branding", section: "Logo", label: "Studio logo", keywords: "image upload picture" },
  { id: "logo-preview", pane: "branding", section: "Preview", label: "Where your logo appears", keywords: "preview" },

  // Online
  { id: "website", pane: "online", section: "Website", label: "Website", keywords: "url site own domain" },
  { id: "facebookUrl", pane: "online", section: "Social profiles", label: "Facebook", keywords: "fb" },
  { id: "instagramUrl", pane: "online", section: "Social profiles", label: "Instagram", keywords: "insta" },
  { id: "youtubeUrl", pane: "online", section: "Social profiles", label: "YouTube", keywords: "video" },
  { id: "tiktokUrl", pane: "online", section: "Social profiles", label: "TikTok" },
  { id: "otherLinks", pane: "online", section: "Other links", label: "Other links", keywords: "portfolio link" },

  // Payment
  { id: "bankName", pane: "payment", section: "Bank transfer", label: "Bank name", keywords: "bank" },
  { id: "bankBranch", pane: "payment", section: "Bank transfer", label: "Branch", keywords: "bank branch" },
  { id: "bankAccountName", pane: "payment", section: "Bank transfer", label: "Account holder name" },
  { id: "bankAccountNumber", pane: "payment", section: "Bank transfer", label: "Account number", keywords: "a/c" },
  { id: "bankRoutingNumber", pane: "payment", section: "Bank transfer", label: "Routing number" },
  { id: "bkashNumber", pane: "payment", section: "Mobile banking", label: "bKash", keywords: "bikash mobile banking" },
  { id: "nagadNumber", pane: "payment", section: "Mobile banking", label: "Nagad", keywords: "mobile banking" },
  { id: "rocketNumber", pane: "payment", section: "Mobile banking", label: "Rocket", keywords: "mobile banking" },

  // Quotes
  { id: "defaultValidityDays", pane: "quotes", section: "Defaults", label: "Quote valid for", keywords: "validity expire days" },
  { id: "defaultAdvancePercent", pane: "quotes", section: "Defaults", label: "Advance payment", keywords: "advance percent" },
  { id: "defaultTerms", pane: "quotes", section: "Terms", label: "Terms & conditions", keywords: "terms policy" },

  // Invoices
  { id: "invoiceDesign", pane: "invoices", section: "Design", label: "Invoice designer", keywords: "template design colour color font logo signature paper size a4 a5 pos vat look" },
  { id: "invoiceDueDays", pane: "invoices", section: "Payment", label: "Payment due", keywords: "due days deadline last event" },
  { id: "num-program", pane: "numbering", section: "Programs and invoices", label: "Program code", keywords: "number PRG id" },
  { id: "invoicePrefix", pane: "numbering", section: "Programs and invoices", label: "Invoice code", keywords: "number INV prefix" },
  { id: "num-program-start", pane: "numbering", section: "Programs and invoices", label: "Program and invoice starting number", keywords: "number serial start" },
  { id: "num-quote", pane: "numbering", section: "Quotations", label: "Quote code", keywords: "number QT" },
  { id: "num-receipt", pane: "numbering", section: "Money receipts", label: "Receipt code", keywords: "number RCT MR" },
  { id: "num-agreement", pane: "numbering", section: "Agreements", label: "Agreement code", keywords: "number AGR contract" },

  // Tax
  { id: "taxOn", pane: "tax", section: "Tax", label: "Add tax", keywords: "vat gst on off" },
  { id: "taxLabel", pane: "tax", section: "Tax", label: "Tax name", keywords: "vat gst label" },
  { id: "defaultTaxPercent", pane: "tax", section: "Tax", label: "Tax rate", keywords: "percent vat" },

  // Catalog
  { id: "catalog-list", pane: "catalog", section: "Services", label: "Services list", keywords: "add service price package" },

  // Bookings / programs
  { id: "defaultCancellationPolicy", pane: "bookings", section: "Cancellation", label: "Cancellation policy", keywords: "cancel refund" },
  { id: "shifts", pane: "shifts", section: "Shifts", label: "Shifts and their time", keywords: "shift time day evening night full day morning start end" },
  { id: "b-warnDoubleBooking", pane: "bookings", section: "Rules", label: "Warn about double booking", keywords: "same day clash conflict" },
  { id: "b-askBeforeConfirm", pane: "bookings", section: "Rules", label: "Ask before confirming", keywords: "confirm check" },
  { id: "b-autoStatus", pane: "bookings", section: "Rules", label: "Move status by itself", keywords: "automatic status shooting editing completed date passed" },

  // Portal
  { id: "portalWelcomeMessage", pane: "portal", section: "Welcome", label: "Welcome message", keywords: "greeting" },
  { id: "portalShowQuotes", pane: "portal", section: "Tabs clients see", label: "Quotes tab" },
  { id: "portalShowInvoices", pane: "portal", section: "Tabs clients see", label: "Invoices tab" },
  { id: "portalShowPayments", pane: "portal", section: "Tabs clients see", label: "Payments tab" },
  { id: "portalShowMessages", pane: "portal", section: "Tabs clients see", label: "Messages tab", keywords: "chat" },

  // Notifications
  { id: "email-usage", pane: "notifications", section: "Email use", label: "Emails used this month", keywords: "email limit usage count quota how many sent" },
  { id: "n-onNewBooking", pane: "notifications", section: "Emails to you", label: "New program created", keywords: "booking" },
  { id: "n-onBookingConfirmed", pane: "notifications", section: "Emails to you", label: "Program confirmed", keywords: "booking" },
  { id: "n-onBookingCancelled", pane: "notifications", section: "Emails to you", label: "Program cancelled", keywords: "booking" },
  { id: "n-onPaymentReceived", pane: "notifications", section: "Emails to you", label: "Payment received", keywords: "money" },
  { id: "n-onInvoicePaid", pane: "notifications", section: "Emails to you", label: "Invoice fully paid" },
  { id: "n-onNewClient", pane: "notifications", section: "Emails to you", label: "New client added" },
  { id: "n-onDeliveryUploaded", pane: "notifications", section: "Emails to you", label: "Delivery files uploaded" },
  { id: "er-team", pane: "reminders", section: "Program reminders", label: "Remind the team", keywords: "event program reminder tomorrow team staff" },
  { id: "er-client", pane: "reminders", section: "Program reminders", label: "Remind the client", keywords: "event program reminder tomorrow client" },
  { id: "er-days", pane: "reminders", section: "Program reminders", label: "How early (days before)", keywords: "event reminder days remind alert before" },
  { id: "pr-enabled", pane: "reminders", section: "Payment reminders", label: "Remind clients about due payments", keywords: "payment reminder due baki" },
  { id: "pr-daysBefore", pane: "reminders", section: "Payment reminders", label: "Reminder before the program", keywords: "payment reminder days" },
  { id: "pr-afterEveryDays", pane: "reminders", section: "Payment reminders", label: "Reminder after the program, every", keywords: "payment reminder days" },
  { id: "pr-maxAfter", pane: "reminders", section: "Payment reminders", label: "Reminders after the program", keywords: "payment reminder times" },
  { id: "n-sendBookingConfirmation", pane: "notifications", section: "Emails to clients", label: "Program confirmation", keywords: "booking client email" },
  { id: "n-sendQuoteEmail", pane: "notifications", section: "Emails to clients", label: "Quotation sent", keywords: "client email" },
  { id: "n-sendQuoteAccepted", pane: "notifications", section: "Emails to clients", label: "Quote accepted", keywords: "client email thank you advance pay accept" },
  { id: "n-sendInvoiceEmail", pane: "notifications", section: "Emails to clients", label: "Invoice sent", keywords: "client email" },
  { id: "n-sendPaymentReceipt", pane: "notifications", section: "Emails to clients", label: "Payment receipt", keywords: "client email money" },
  { id: "n-sendDeliveryReady", pane: "notifications", section: "Emails to clients", label: "Delivery ready", keywords: "client email photos" },
  { id: "n-askFirst", pane: "notifications", section: "Emails to clients", label: "Ask before emailing a client", keywords: "change only email client confirm ask" },
  { id: "set-email-log", pane: "notifications", section: "Email log", label: "Email log", keywords: "sent emails history who when" },
  { id: "n-onAssigned", pane: "notifications", section: "Emails to your team", label: "Added, moved or removed from a program", keywords: "team member email assign schedule moved removed change" },
  { id: "n-onEditorAssigned", pane: "notifications", section: "Emails to your team", label: "New editing work", keywords: "team editor email assign deadline" },

  // My profile
  { id: "profile-info", pane: "profile", section: "Personal info", label: "Name and phone", keywords: "first last name mobile" },
  { id: "profile-password", pane: "profile", section: "Password", label: "Change password", keywords: "password" },
  { id: "profile-security", pane: "profile", section: "Sign-in & security", label: "Sign-in email, recovery email, 2-step sign-in", keywords: "2fa two factor otp google authenticator app code recovery email change email gmail lost" },
  { id: "profile-devices", pane: "profile", section: "Signed-in devices", label: "Signed-in devices", keywords: "session device log out sign out phone lost login" },

  // Security
  { id: "resetEmail", pane: "security", section: "Studio sign-in", label: "Password reset email", keywords: "forgot password" },
  { id: "sessionTimeoutMinutes", pane: "security", section: "Studio sign-in", label: "Sign out after inactivity", keywords: "session timeout sign off" },
  { id: "ownership", pane: "security", section: "Studio owner", label: "Give the studio to someone else", keywords: "owner ownership transfer sell new owner change owner" },
  { id: "loginActivity", pane: "security", section: "Who is signed in", label: "Who is signed in", keywords: "login history device session sign out log out phone lost" },

  // Integrations
  { id: "drive-accounts", pane: "integrations", section: "Accounts", label: "Google Drive accounts", keywords: "connect gmail storage delivery" },
  { id: "drive-add", pane: "integrations", section: "Accounts", label: "Add Google Drive account", keywords: "connect" },
  { id: "raw-drive", pane: "integrations", section: "Raw files", label: "Raw files account", keywords: "raw camera backup" },
  { id: "export", pane: "data", section: "Download", label: "Download all your data", keywords: "export excel xlsx backup" },
  { id: "deleteStudio", pane: "data", section: "Danger zone", label: "Delete this studio", keywords: "delete remove close account" },
];

/** Case-insensitive; every word typed must appear somewhere in the entry. Best matches first. */
export function searchSettings(q: string) {
  const words = q.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const scored: { entry: Entry; pane: Pane; score: number }[] = [];
  const all: { entry: Entry; pane: Pane }[] = [
    // Each pane is also a result (e.g. "invoice" → the Invoices pane).
    ...PANES.map(p => ({ entry: { id: "", pane: p.id, section: "", label: p.title, keywords: `${p.sub} ${p.keywords ?? ""}` }, pane: p })),
    ...ENTRIES.map(e => ({ entry: e, pane: paneById(e.pane)! })),
  ];
  for (const { entry, pane } of all) {
    const label = entry.label.toLowerCase();
    const hay = `${label} ${entry.section} ${pane.title} ${entry.keywords ?? ""}`.toLowerCase();
    if (!words.every(w => hay.includes(w))) continue;
    let score = 0;
    for (const w of words) {
      if (label.startsWith(w)) score += 4;
      else if (label.includes(w)) score += 2;
      else score += 1;
    }
    if (!entry.id) score += 1; // pane itself slightly ahead of ties
    scored.push({ entry, pane, score });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, 12);
}
