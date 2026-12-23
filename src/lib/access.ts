/**
 * What a manager can open. The owner ticks each feature for each manager on the Team page;
 * the API enforces the same areas (stupanel-api src/modules/auth/permissions.ts).
 */
export const FEATURE_GROUPS = ["Programs", "Clients", "Money", "Team", "Studio", "Settings"] as const;

/** Every feature the owner can tick for a manager, one by one (Faisal 25-NOV-2026). Same keys as the API. */
export const AREAS = [
  { key: "programs", group: "Programs", label: "Programs", hint: "Add and edit programs, checklist, raw files, editing" },
  { key: "calendar", group: "Programs", label: "Calendar", hint: "See programs on the calendar" },
  { key: "delivery", group: "Programs", label: "Delivery", hint: "Deliver files to clients" },
  { key: "music", group: "Programs", label: "Music", hint: "Songs for the videos" },
  { key: "photo-selection", group: "Programs", label: "Photo selection", hint: "Client picks photos for the album" },
  { key: "face-search", group: "Programs", label: "Face search", hint: "Guests find their photos" },
  { key: "contracts", group: "Programs", label: "Contracts", hint: "Make and send contracts" },
  { key: "clients", group: "Clients", label: "Clients", hint: "Client list, profiles, client portal" },
  { key: "leads", group: "Clients", label: "Leads", hint: "Enquiries that are not programs yet" },
  { key: "referrals", group: "Clients", label: "Referrals", hint: "Who brings you work" },
  { key: "payments", group: "Money", label: "Payments", hint: "Take payments and refunds" },
  { key: "invoices", group: "Money", label: "Invoices", hint: "Make and send invoices" },
  { key: "quotes", group: "Money", label: "Quotes", hint: "Price offers for clients" },
  { key: "accounts", group: "Money", label: "Accounts & expenses", hint: "Cash and bank, balances, expenses, transfers" },
  { key: "team", group: "Team", label: "Team", hint: "Team list, rates, profiles" },
  { key: "team-pay", group: "Team", label: "Team pay", hint: "Pay the team for programs" },
  { key: "salary", group: "Team", label: "Salary", hint: "Monthly salaries" },
  { key: "expense-claims", group: "Team", label: "Expense claims", hint: "Costs the team asks back" },
  { key: "dashboard", group: "Studio", label: "Dashboard", hint: "Home page with today's numbers" },
  { key: "reports", group: "Studio", label: "Reports", hint: "Income, profit, top clients" },
  { key: "packages", group: "Studio", label: "Packages", hint: "Packages and add-ons" },
  { key: "equipment", group: "Studio", label: "Equipment", hint: "Equipment list" },
  { key: "chat", group: "Studio", label: "Chat", hint: "Team chat and messages" },
  { key: "whatsapp", group: "Studio", label: "WhatsApp templates", hint: "Ready messages for WhatsApp (also opens them in Settings)", pane: "whatsapp" },
  { key: "website", group: "Studio", label: "Website", hint: "Studio website: pages, packages, photos, publish" },
  { key: "activity", group: "Studio", label: "Activity log", hint: "Who did what in the studio", risk: "Sees everything everyone does, money and salary too" },
  // Settings, one page at a time (Faisal 30-NOV-2026). Plan & Billing, the owner's profile, Security and
  // Your data are never given. `risk` ones are never ticked by a button; the owner ticks them by hand.
  { key: "set-general", group: "Settings", label: "Studio details", hint: "Name, phone, address, currency, time zone", pane: "general" },
  { key: "set-branding", group: "Settings", label: "Logo", hint: "Logo on quotes, invoices and emails", pane: "branding" },
  { key: "set-online", group: "Settings", label: "Website & social", hint: "Website and social pages", pane: "online" },
  { key: "set-appearance", group: "Settings", label: "Backdrop", hint: "The studio backdrop (Logo & look page)", pane: "branding" },
  { key: "set-menu", group: "Settings", label: "Side menu", hint: "Side menu and phone buttons", pane: "menu" },
  { key: "set-payment", group: "Settings", label: "How clients pay you", hint: "bKash, Nagad and bank shown to clients", pane: "payment", risk: "Can change the numbers clients send money to" },
  { key: "set-quotes", group: "Settings", label: "Quotes", hint: "What every new quote starts with", pane: "quotes" },
  { key: "set-invoices", group: "Settings", label: "Invoices & receipts", hint: "Invoice design and due date", pane: "invoices" },
  { key: "set-numbering", group: "Settings", label: "Codes & numbers", hint: "Codes for programs, invoices, quotes", pane: "numbering" },
  { key: "set-tax", group: "Settings", label: "Tax", hint: "Tax on programs, quotes and invoices", pane: "tax" },
  { key: "set-catalog", group: "Settings", label: "Services list", hint: "Ready-made invoice lines", pane: "catalog" },
  { key: "set-worktypes", group: "Settings", label: "Program types", hint: "Kinds of programs and their days", pane: "worktypes" },
  { key: "set-bookings", group: "Settings", label: "Shifts & program rules", hint: "Shifts, rules, cancellation, reminders", pane: "bookings", also: ["shifts", "reminders"] },
  { key: "set-team", group: "Settings", label: "Team pay", hint: "How the team is paid, studio prices", pane: "team", risk: "Can change team pay rates, their own too" },
  { key: "set-referrals", group: "Settings", label: "Referral pay", hint: "Pay for people who bring programs", pane: "referrals" },
  { key: "set-portal", group: "Settings", label: "Client portal", hint: "What clients see in their portal", pane: "portal" },
  { key: "set-delivery", group: "Settings", label: "Delivery", hint: "When clients get their files", pane: "delivery" },
  { key: "set-features", group: "Settings", label: "Photo selection", hint: "Album photo choosing on or off", pane: "features" },
  { key: "set-music", group: "Settings", label: "Music for videos", hint: "Song choosing and lists", pane: "music" },
  { key: "set-notifications", group: "Settings", label: "Emails & reminders", hint: "Which emails and reminders go out", pane: "notifications", also: ["reminders"], risk: "Can turn off the emails that come to you" },
  { key: "set-integrations", group: "Settings", label: "Google Drive", hint: "Connect Drive for deliveries and raw files", pane: "integrations" },
] as const;
export type AreaKey = (typeof AREAS)[number]["key"];
export const ALL_AREAS: AreaKey[] = AREAS.map(a => a.key);
/** Parts that carry a risk: no button ticks them, the owner does it by hand. */
export const RISKY = new Set<string>(AREAS.flatMap(a => ("risk" in a ? [a.key] : [])));
/** "Give full access" and "Everyday settings" never include the risky ones. */
export const SAFE_AREAS: AreaKey[] = ALL_AREAS.filter(k => !RISKY.has(k));

/** Settings pages a manager may open (owner: every page). null = everything. */
export function settingsPanesFor(user: Who): Set<string> | null {
  if (!user || user.role !== "manager") return null;
  const mine = new Set(user.permissions ?? []);
  return new Set(AREAS.flatMap(a => ("pane" in a && mine.has(a.key) ? [a.pane, ...("also" in a ? a.also : [])] : [])));
}

const ROUTE_AREA: Record<string, AreaKey | "any" | "owner"> = {
  "/dashboard": "dashboard", "/reports": "reports",
  "/programs": "programs", "/calendar": "calendar", "/checklist": "programs", "/delivery": "delivery",
  "/music": "music", "/music-selection": "music", "/photo-selection": "photo-selection", "/album-studio": "photo-selection", "/face-search": "face-search", "/contracts": "contracts",
  "/clients": "clients", "/leads": "leads", "/referrals": "referrals",
  "/payments": "payments", "/invoices": "invoices", "/quotes": "quotes", "/expenses": "accounts", "/accounts": "accounts",
  "/team": "team", "/salary": "salary", "/team-pay": "team-pay",
  "/packages": "packages", "/equipment": "equipment", "/activity": "activity",
  "/chat": "chat", "/whatsapp": "whatsapp",
  "/website": "website",
  "/notifications": "any", "/email-problems": "any", "/support": "any", "/account": "any",
  "/settings": "owner", "/billing": "owner",
};

type Who = { role?: string; permissions?: string[] } | null | undefined;

export function canOpen(user: Who, href: string): boolean {
  if (!user || user.role !== "manager") return true;
  const base = "/" + (href.split("?")[0].split("/")[1] ?? "");
  const need = ROUTE_AREA[base];
  if (need === undefined || need === "any") return true;
  // Settings: a manager with at least one settings page ticked.
  if (base === "/settings") return (settingsPanesFor(user)?.size ?? 0) > 0;
  if (need === "owner") return false;
  // Team pay holds three parts: any one of them opens the page (it shows only the ticked ones).
  if (base === "/team-pay" || base === "/salary") return ["team-pay", "salary", "expense-claims"].some(k => (user.permissions ?? []).includes(k));
  return (user.permissions ?? []).includes(need);
}

/** Where a manager lands: the first page they can open. */
export function homeFor(user: Who): string {
  for (const h of ["/dashboard", "/programs", "/calendar", "/clients", "/leads", "/payments", "/invoices", "/quotes", "/accounts", "/team", "/team-pay", "/salary", "/delivery", "/music", "/music-selection", "/photo-selection", "/face-search", "/contracts", "/referrals", "/reports", "/packages", "/equipment", "/chat", "/whatsapp", "/website", "/activity"]) {
    if (canOpen(user, h)) return h;
  }
  return "/account";
}
