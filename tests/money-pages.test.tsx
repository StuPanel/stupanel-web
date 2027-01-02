/**
 * Accounts, Payments, Reports, Invoices, Quotes, Clients, Leads, Programs, the Calendar, Team, Team pay, Equipment, My work, the member panel, the dashboard, photo selection, music selection, a program's editing, delivery, the album studio and the client's own portal as a person uses them: the real pages in a made-up browser (jsdom) against a made-up
 * server that answers late, fails, or answers in the wrong order. Made-up money only. Run: npm run test:money
 */
import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { JSDOM } = require("jsdom");
const dom = new JSDOM("<!doctype html><body></body>", { url: "http://localhost/", pretendToBeVisual: true });
const w = dom.window;
for (const k of ["window", "document", "HTMLElement", "Element", "Node", "Event", "CustomEvent", "MouseEvent", "KeyboardEvent", "MutationObserver", "NodeFilter", "HTMLSelectElement", "localStorage", "sessionStorage", "getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame", "DocumentFragment", "HTMLInputElement", "HTMLSelectElement", "HTMLTextAreaElement"])
  Object.defineProperty(globalThis, k, { value: k === "window" ? w : typeof w[k] === "function" && /^[a-z]/.test(k) ? w[k].bind(w) : w[k], configurable: true, writable: true });
Object.defineProperty(globalThis, "navigator", { value: w.navigator, configurable: true });
class Quiet { observe() {} unobserve() {} disconnect() {} }
Object.assign(globalThis, { self: w, CSS: { escape: (x: string) => x }, IS_REACT_ACT_ENVIRONMENT: true, ResizeObserver: Quiet, IntersectionObserver: Quiet });
w.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
w.HTMLElement.prototype.scrollIntoView = () => {}; w.HTMLElement.prototype.scrollTo = () => {};

type Ask = { method: string; body: unknown; headers: Record<string, string>; url: string; path: string; q: URLSearchParams; answer: (body: unknown, status?: number) => Promise<void>; cut: () => Promise<void>; done: boolean };
/* eslint-disable @typescript-eslint/no-require-imports */
const React = require("react") as typeof import("react"), { act, useState } = React;
const { createRoot } = require("react-dom/client") as typeof import("react-dom/client");
/* eslint-enable @typescript-eslint/no-require-imports */
import { AuthProvider, useAuth } from "../src/context/auth-context";
import Payments from "../src/app/(app)/payments/page";
import Accounts from "../src/app/(app)/accounts/page";
import Reports from "../src/app/(app)/reports/page";
import Invoices from "../src/app/(app)/invoices/page";
import Quotes from "../src/app/(app)/quotes/page";
import Clients from "../src/app/(app)/clients/page";
import ClientPage from "../src/app/(app)/clients/[id]/page";
import Leads from "../src/app/(app)/leads/page";
import { PaidView } from "../src/components/team-pay/paid-view";
import { ToPayView } from "../src/components/team-pay/to-pay-view";
import { SalaryView } from "../src/components/team-pay/salary-view";
import Team from "../src/app/(app)/team/page";
import MemberPage from "../src/app/(app)/team/[id]/page";
import Calendar from "../src/app/(app)/calendar/page";
import Programs from "../src/app/(app)/programs/page";
import ProgramPage from "../src/app/(app)/programs/[id]/page";
import { dueOf, leftOf } from "../src/lib/program-money";
import { placeIn } from "../src/app/(app)/leads/_components/lead-kit";
import Equipment, { readPrice } from "../src/app/(app)/equipment/page";
import MyWork from "../src/app/(app)/my-work/page";
import MyPrograms from "../src/app/member/programs/page";
import MyEditing from "../src/app/member/editing/page";
import MyDashboard from "../src/app/member/dashboard/page";
import { MyGearCards } from "../src/app/member/_components/my-gear";
import { DashboardHome } from "../src/app/(app)/dashboard/home";
import { DateCheck } from "../src/components/date-check";
import { MyWorkCard } from "../src/components/my-work-card";
import { CURRENCY_OPTIONS, currencySymbol, formatCurrency, hideAmounts } from "../src/lib/format";
import { LeadDrawer } from "../src/app/(app)/leads/_components/lead-drawer";
import type { Lead } from "../src/app/(app)/leads/_components/lead-kit";
import PhotoList from "../src/app/(app)/photo-selection/page";
import PhotoPage from "../src/app/(app)/photo-selection/[id]/page";
import { HandoffPanel } from "../src/app/(app)/photo-selection/_components/handoff";
import type { GalleryDetail } from "../src/lib/photos";
import MusicSelections from "../src/app/(app)/music-selection/page";
import { SelectionWorkspace } from "../src/components/music/selection-workspace";
import { NewClientMusic } from "../src/components/music/client-only-music";
import { emailProblemsChanged } from "../src/lib/email-problems";
import { ClientChanges } from "../src/app/(app)/programs/_components/client-changes";
import { CreativeBriefSection, DeliveryOverview, EditorsSection, PrivateNotes } from "../src/app/(app)/programs/_components/sections";
import { rebase, type Draft } from "../src/app/(app)/programs/_components/editor-draft";
import { DeliveryModal } from "../src/app/(app)/delivery/_components/delivery-modal";
import AlbumList from "../src/app/(app)/album-studio/page";
import AlbumEditor from "../src/app/(app)/album-studio/[id]/page";
import { ExportDialog } from "../src/components/album/export-dialog";
import { VersionsDialog } from "../src/components/album/versions-dialog";
import type { AlbumDetail, Spread } from "../src/lib/album/types";
import SettingsPage from "../src/app/(app)/settings/page";
import InvoiceDesigner from "../src/app/(app)/settings/invoice-design/page";
import PackagesPage from "../src/app/(app)/packages/page";
import { ExtraDrawer, draftOf } from "../src/app/(app)/packages/_components/extras";
import { rateFaults, type RateLine } from "../src/app/(app)/team/_components/rate-card";
import { changedIn, over } from "../src/lib/saver";
import BillingPage from "../src/app/(app)/billing/page";
import CheckoutPage from "../src/app/(app)/billing/checkout/page";
import { BillingBanner } from "../src/components/billing/billing-banner";
import { refreshBilling, useStudioLock } from "../src/lib/billing-status";
import { IntegrationsPane } from "../src/app/(app)/settings/_panes/account";
import { DriveStorage } from "../src/app/(app)/settings/_panes/drive-storage";
import { LOCKED_EVENT, apiFetch } from "../src/lib/api";
import NotificationsPage from "../src/app/(app)/notifications/page";
import { NotificationBell } from "../src/components/layout/notification-bell";
import { AnnouncementBanner } from "../src/components/announcements/announcement-banner";
import { DirectChat } from "../src/app/(app)/chat/_components/direct-chat";
import { ProgramsChat } from "../src/app/(app)/chat/_components/programs-chat";
import MemberChat from "../src/app/member/chat/page";
import { MemberBell } from "../src/app/member/_components/member-topbar";
import { PortalChat } from "../src/app/portal/[token]/_components/portal-chat";
import { withNewest } from "../src/lib/chat-thread";
import PortalPage from "../src/app/portal/[token]/page";
import { Chooser } from "../src/app/portal/[token]/_components/portal-photos";
import { PortalMusic } from "../src/app/portal/[token]/_components/portal-music";
import { linkMusicApi, linkPhotoApi } from "../src/lib/select-api";
import { setStudioClock, studioDate, studioDay } from "../src/lib/studio-clock";
import { live } from "./fake-socket";
import { goTo, setPath, useSearchParams, went } from "./fake-navigation";

/** True: this request for the studio waits for its answer, like the others. */
let meLate: () => boolean = () => false;
/** The same for who is signed in. */
let whoLate = false;
/** Everyone who signs in here is somebody else: nothing kept for one test shows in the next. */
let who = 0;
/** The made-up studio's invoice design. */
let designed: object = {};
let asks: Ask[] = [], auto: (a: Ask) => unknown = () => undefined, root: ReturnType<typeof createRoot>, currency = "BDT", role = "owner";
const tick = (ms = 0) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
// The server never hears that a request was given up: a late answer always arrives, as it can for real.
globalThis.fetch = ((input: string, init?: RequestInit) => new Promise((res, rej) => {
  const u = new URL(input, "http://localhost"), a: Ask = {
    method: init?.method ?? "GET", headers: (init?.headers ?? {}) as Record<string, string>, body: typeof init?.body === "string" ? JSON.parse(init.body) : init?.body ?? null, url: input, path: u.pathname.replace("/v1", ""), q: u.searchParams, done: false,
    answer: async (body, status = 200) => { a.done = true; await act(async () => { res(new Response(JSON.stringify(body), { status })); await new Promise(r => setTimeout(r, 0)); }); },
    cut: async () => { a.done = true; await act(async () => { rej(new TypeError("Failed to fetch")); await new Promise(r => setTimeout(r, 0)); }); },
  };
  const now = a.path === "/auth/me" && !whoLate ? { id: "u1", role, firstName: "Made", email: "a@b.test" } : a.path === "/companies/me" && !meLate() ? { name: "Made Up Studio", currency }
    : a.path.startsWith("/activity/") || a.path === "/numbering" || (a.path === "/studio-invoices/design" && a.method === "GET") ? designed : a.path === "/pay-claims" || a.path === "/wa-templates" || a.path === "/accounts/options" ? [] : auto(a);
  if (now !== undefined) { a.done = true; res(new Response(JSON.stringify(now), { status: 200 })); return; }
  asks.push(a);
})) as typeof fetch;

function Ready({ children }: { children: React.ReactNode }) { return useAuth().ready ? <>{children}</> : null; }
async function open(page: React.ReactNode) {
  await act(async () => { root = createRoot(document.body.appendChild(document.createElement("div"))); root.render(<AuthProvider><Ready>{page}</Ready></AuthProvider>); });
  await tick(5);
}
const text = () => document.body.textContent ?? "";
const has = (...t: string[]) => t.forEach(x => assert.ok(text().includes(x), `should show "${x}", shows: ${text().slice(-2500)}`));
const not = (...t: string[]) => t.forEach(x => assert.ok(!text().includes(x), `should not show "${x}"`));
const button = (name: string | RegExp) => { const b = [...document.querySelectorAll("button")].find(e => { const t = (e.getAttribute("aria-label") ?? e.textContent ?? "").trim(); return typeof name === "string" ? t === name : name.test(t); }); assert.ok(b, `no button ${name}`); return b as HTMLButtonElement; };
const press = (name: string | RegExp) => act(async () => { button(name).click(); });
async function put(el: Element | null, value: string) {
  assert.ok(el);
  await act(async () => { Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!.call(el, value); el.dispatchEvent(new w.Event(el.tagName === "SELECT" ? "change" : "input", { bubbles: true })); });
}
/** The request still waiting for an answer. */
const waiting = (path: string, want: Record<string, string> = {}) => { const a = asks.filter(x => !x.done && x.method === "GET" && x.path === path && Object.entries(want).every(([k, v]) => (x.q.get(k) ?? "") === v)).pop(); assert.ok(a, `nothing asked ${path} ${JSON.stringify(want)}; asked: ${asks.filter(x => !x.done).map(x => x.url).join(" ")}`); return a; };

beforeEach(() => { went.length = 0; goTo("/"); asks = []; designed = {}; auto = () => undefined; meLate = () => false; whoLate = false; currency = "BDT"; role = "owner"; localStorage.clear(); localStorage.setItem("access_token", `made-up-${++who}`); });
afterEach(async () => { await act(async () => root.unmount()); document.body.innerHTML = ""; });

// ─── Payments ────────────────────────────────────────────────────────────────

const pay = (name: string, more: object = {}) => ({ id: name, amount: "500", currency: "BDT", paymentMethod: "cash", paymentStatus: "completed", paymentDate: "2031-01-05", paymentType: "advance", booking: { id: `b${name}`, bookingNumber: "P-1", eventName: name, grandTotal: 1, paidAmount: 0, currency: "BDT" }, client: { id: "c", firstName: "Rina" }, ...more });
const payList = (names: string[], o: { total?: number; stats?: object; rows?: object[] } = {}) => ({ data: o.rows ?? names.map(n => pay(n)), meta: { total: o.total ?? names.length, stats: { totalCollected: 12345, thisMonth: 2345, refunded: 0, methodBreakdown: [{ method: "cash", total: 9000, count: 9 }, { method: "cheque", total: 3345, count: 41 }], ...o.stats } } });
const program = { id: "p1", bookingNumber: "P-7", eventName: "Holud", grandTotal: 900, paidAmount: 0, currency: "BDT", client: { firstName: "Rina" } };

test("Payments: quick method changes end on the last one, though the first answers last", async () => {
  await open(<Payments />);
  await waiting("/payments").answer(payList(["First list"]));
  has("First list", "৳12,345");
  await press(/^Cash/); const cash = waiting("/payments", { paymentMethod: "cash" });
  not("First list"); has("৳12,345");
  await press(/^Cheque/); await waiting("/payments", { paymentMethod: "cheque" }).answer(payList(["Cheque row"]));
  has("Cheque row");
  await cash.answer(payList(["Cash row"])); has("Cheque row"); not("Cash row");
});

test("Payments: a filter or a word on page 2 asks once, for page 1", async () => {
  await open(<Payments />);
  await waiting("/payments").answer(payList(["One"], { total: 50 }));
  await press("Next"); const two = waiting("/payments", { page: "2" });
  await press(/^Cheque/);
  assert.equal(asks.filter(a => a.q.get("paymentMethod") === "cheque").length, 1);
  await waiting("/payments", { paymentMethod: "cheque", page: "1" }).answer(payList(["Cheque row"], { total: 41 }));
  await two.answer(payList(["Page two"], { total: 50 })); has("Cheque row", "1 of 3"); not("Page two");
  await press("Next"); await waiting("/payments", { page: "2", paymentMethod: "cheque" }).answer(payList(["Cheque page two"], { total: 41 }));
  const box = document.querySelector('input[type="search"]');
  await put(box, "ri"); await tick(100); await put(box, "rina"); await tick(350);
  const words = asks.filter(a => a.q.get("search"));
  assert.deepEqual(words.map(a => [a.q.get("search"), a.q.get("page"), a.q.get("paymentMethod")]), [["rina", "1", "cheque"]]);
});

test("Payments: a failed load is not an empty studio; Retry brings it", async () => {
  await open(<Payments />);
  await waiting("/payments").answer({ message: "x" }, 500);
  has("Your payments and their totals did not load."); not("No payments yet", "৳0", "Total received");
  await press("Load it again"); not("did not load"); await waiting("/payments").cut(); has("did not load");
  await press("Load it again"); await waiting("/payments").answer(payList([], { stats: { totalCollected: 0, thisMonth: 0, methodBreakdown: [] } }));
  has("No payments yet", "৳0"); not("did not load");
  // An answer without the totals is not read as zero either.
  await press(/^Cash/); await waiting("/payments", { paymentMethod: "cash" }).answer({ data: [], meta: { total: 0 } });
  has("did not load"); not("৳0");
});

test("Payments: the program picker tells a failed list from no programs", async () => {
  await open(<Payments />);
  await waiting("/payments").answer(payList(["One"]));
  await waiting("/bookings").answer({}, 503);
  await press("Record payment"); await press(/Choose a program/);
  has("Your programs did not load."); not("No programs yet.");
  await act(async () => { ([...document.querySelectorAll("button")].find(b => b.textContent === "Load it again") as HTMLButtonElement).click(); });
  has("Loading your programs"); await waiting("/bookings").answer({ data: [] }); has("No programs yet.");
  // A search: the answer to the newer word stays.
  const box = document.querySelector('input[aria-label="Find a program"]');
  await put(box, "aa"); await tick(320); const old = waiting("/bookings", { search: "aa" });
  await put(box, "holud"); await tick(320); await waiting("/bookings", { search: "holud" }).answer({ data: [program] }); has("Holud");
  await old.answer({ data: [] }); has("Holud");
  await put(box, "zz"); await tick(320); await waiting("/bookings", { search: "zz" }).answer({}, 500);
  has("The search did not go through."); not("No program matches");
});

test("Payments → Due: a failed load can be asked again", async () => {
  await open(<Payments />);
  await press(/^Due$/); await waiting("/payments/dues").answer({}, 500);
  has("What clients still owe did not load."); not("No dues");
  await press("Load it again"); await waiting("/payments/dues").answer({ currency: "BDT", totals: { due: 0, overdue: 0, upcoming: 0, clients: 0, programs: 0 }, clients: [] });
  has("No dues");
});

for (const [cur, sign] of [["BDT", "৳"], ["USD", "$"], ["EUR", "€"]])
  test(`Payments: totals of a ${cur} studio are in ${cur}; each payment keeps its own currency`, async () => {
    currency = cur; await open(<Payments />);
    await waiting("/payments").answer(payList([], { total: 3, rows: [pay("a", { currency: "USD", amount: "70" }), pay("b", { currency: "EUR", amount: "80" }), pay("c", { amount: "90" })], stats: { refunded: 100 } }));
    has(`Total received${sign}12,345`, `after ${sign}100 given back`, `This month${sign}2,345`, "+$70", "+€80", "+৳90");
    if (cur !== "BDT") not("৳12,345", "৳2,345");
  });

// ─── Accounts ────────────────────────────────────────────────────────────────

const LINES = "/accounts/transactions";
const line = (id: string, direction = "in") => ({ id, direction, amount: 10, date: "2031-01-05", day: "2031-01-05", description: id, category: null, sourceType: "other_income", sourceId: null, bookingId: null, program: null, transferId: null, transfer: null, account: { id: "a1", name: "Cash box", type: "cash" }, balanceAfter: null, edited: false, editable: true });
const sumOf = (a: number, b: number) => ({ data: [], days: {}, totals: { in: a, out: b }, kinds: [], meta: { total: 1, page: 1, totalPages: 1 } });
const page = (ids: string[], n: number, of: number, total: number, totals = { in: 700, out: 0 }) => ({ data: ids.map(i => line(i)), days: { "2031-01-05": { in: 70, out: 0 } }, totals, kinds: [], meta: { total, page: n, totalPages: of } });
const accounts = { total: 4321, accounts: [{ id: "a1", name: "Cash box", type: "cash", balance: 4321, openingBalance: 5, isActive: true, isDefault: true }] };
const isSum = { limit: "1" }, isList = { limit: "" };
async function openAccounts() { await open(<Accounts />); await waiting("/accounts").answer(accounts); }

test("Accounts: another period or account clears the old sums; a late old answer is ignored", async () => {
  await openAccounts();
  await waiting(LINES, isSum).answer(sumOf(111, 22)); await waiting(LINES, isList).answer(page(["Old line"], 1, 1, 1)); await tick(200);
  has("৳111", "৳22", "Old line");
  await press("Month before"); not("৳111", "৳22", "Old line");
  const lateSum = waiting(LINES, isSum), lateList = waiting(LINES, isList);
  await press(/^Cash box/);
  await waiting(LINES, { ...isSum, accountId: "a1" }).answer(sumOf(333, 44)); await waiting(LINES, { ...isList, accountId: "a1" }).answer(page(["Box line"], 1, 1, 1)); await tick(200);
  await lateSum.answer(sumOf(555, 66)); await lateList.answer(page(["Late line"], 1, 1, 1)); await tick(200);
  has("৳333", "৳44", "Box line"); not("৳555", "৳66", "Late line");
});

test("Accounts: each part fails and comes back on its own", async () => {
  await open(<Accounts />);
  await waiting("/accounts").answer({}, 500); await waiting(LINES, isSum).answer({}, 500); await waiting(LINES, isList).cut();
  has("Your accounts did not load", "What came in and went out did not load.", "These entries did not load."); not("৳0", "Nothing came in.", "No money in or out");
  const again = () => [...document.querySelectorAll("button")].filter(b => b.textContent === "Load it again") as HTMLButtonElement[];
  await act(async () => again()[1].click()); assert.equal(asks.filter(a => !a.done).length, 1);
  await waiting(LINES, isSum).answer(sumOf(0, 0)); await tick(200); has("৳0", "Nothing came in.", "Your accounts did not load", "These entries did not load.");
  await act(async () => again()[0].click()); await waiting("/accounts").answer(accounts); await tick(200); has("৳4,321");
  await act(async () => again()[0].click()); await waiting(LINES, isList).answer({ ...page([], 1, 1, 0), days: {} }); has("No money in or out"); not("did not load");
});

test("Accounts: Show more, then another filter: nothing is mixed and nothing hangs", async () => {
  await openAccounts(); await waiting(LINES, isSum).answer(sumOf(700, 0));
  await waiting(LINES, isList).answer(page(["All 1", "All 2"], 1, 2, 3));
  has("2 of 3"); await press("Show more"); const late = waiting(LINES, { ...isList, page: "2" });
  await act(async () => { ([...document.querySelectorAll("[role=tab]")].find(b => b.textContent === "Money in") as HTMLButtonElement).click(); }); not("All 1");
  await late.answer(page(["All 3"], 2, 2, 3));
  await waiting(LINES, { ...isList, direction: "in", page: "1" }).answer(page(["In 1", "In 2"], 1, 2, 4, { in: 90, out: 0 }));
  has("In 1", "In 2", "2 of 4", "4 entries", "৳90"); not("All 1", "All 3");
  assert.equal(button("Show more").disabled, false);
  await press("Show more"); await waiting(LINES, { ...isList, direction: "in", page: "2" }).answer(page(["In 2", "In 3", "In 4"], 2, 2, 4, { in: 90, out: 0 }));
  has("In 1", "In 3", "In 4", "4 entries", "৳90"); assert.equal(text().split("In 2").length, 2); assert.ok(!text().includes("Show more"));
});

test("Accounts: a filter changed while the first page is on its way, and back again", async () => {
  await openAccounts(); await waiting(LINES, isSum).answer(sumOf(1, 0));
  const first = waiting(LINES, isList);
  await press("Money out"); const out = waiting(LINES, { ...isList, direction: "out" });
  await press("All"); await first.answer(page(["Too old"], 1, 2, 3)); not("Too old");
  await out.answer(page(["Out 1"], 1, 2, 3)); not("Out 1");
  await waiting(LINES, { ...isList, direction: "" }).answer(page(["Right"], 1, 2, 3)); has("Right", "1 of 3"); assert.equal(button("Show more").disabled, false);
});

test("Accounts: Show more that fails keeps the list and can be pressed again", async () => {
  await openAccounts(); await waiting(LINES, isSum).answer(sumOf(1, 0));
  await waiting(LINES, isList).answer(page(["One"], 1, 2, 2));
  await press("Show more"); await waiting(LINES, { page: "2" }).answer({}, 502); has("One", "The next ones did not load");
  await press("Show more"); await waiting(LINES, { page: "2" }).answer(page(["Two"], 2, 2, 2)); has("One", "Two"); not("did not load");
});

for (const [cur, sign] of [["USD", "$"], ["EUR", "€"]])
  test(`Accounts: a ${cur} studio`, async () => {
    currency = cur; await openAccounts(); await waiting(LINES, isSum).answer(sumOf(111, 22)); await waiting(LINES, isList).answer(page(["One"], 1, 1, 1)); await tick(200);
    has(`${sign}4,321`, `${sign}111`, `${sign}22`); not("৳");
  });

// ─── Reports (kept as it was) ────────────────────────────────────────────────

test("Reports: February is not overwritten by a late January", async () => {
  const sum = (month: number, netProfit: number) => ({ year: new Date().getFullYear(), month, totalPrograms: 1, netRevenue: netProfit, vat: 0, collected: 0, outstanding: 0, totalDiscount: 0, teamCost: 0, transportCost: 0, albumCost: 0, equipCost: 0, otherCost: 0, totalCost: 0, netProfit, margin: 100 });
  auto = a => (a.path === "/dashboard/reports/summary" ? undefined : []);
  await open(<Reports />);
  const pick = () => document.querySelectorAll("select")[1];
  await put(pick(), "1"); const jan = waiting("/dashboard/reports/summary", { month: "1" });
  await put(pick(), "2"); await waiting("/dashboard/reports/summary", { month: "2" }).answer(sum(2, 22000)); has("22,000");
  await jan.answer(sum(1, 9845)); has("22,000"); not("9,845");
});

test("Reports: the VAT of invoices without a program has its own line, and the sum adds up", async () => {
  const zero = { totalPrograms: 0, netRevenue: 0, vat: 0, collected: 11500, outstanding: 0, totalDiscount: 0, teamCost: 0, transportCost: 0, albumCost: 0, equipCost: 0, otherCost: 0, totalCost: 0, netProfit: 0, margin: 0 };
  const studio = (invoicesVat: number, realProfit: number) => ({ otherIncome: 0, office: 0, salaries: 0, gear: 0, ownerTook: 0, ownerPut: 0, byCategory: {}, invoicesWithoutProgram: 11500, invoicesVat, realProfit });
  auto = a => (a.path === "/dashboard/reports/summary" ? undefined : []);
  await open(<Reports />);
  await waiting("/dashboard/reports/summary").answer({ ...zero, year: new Date().getFullYear(), month: null, studio: studio(1500, 10000) });
  has("+ ৳11,500", "VAT in those invoices", "− ৳1,500", "Real profit৳10,000");
  await put(document.querySelectorAll("select")[1], "2");
  await waiting("/dashboard/reports/summary", { month: "2" }).answer({ ...zero, year: new Date().getFullYear(), month: 2, studio: studio(0, 11500) });
  has("Real profit৳11,500"); not("VAT in those invoices");
});

// ─── Invoices ────────────────────────────────────────────────────────────────

const client = { id: "c", firstName: "Rina" };
const bill = (name: string, more: object = {}) => ({ id: `i${name}`, invoiceNumber: name, status: "sent", state: "unpaid", docType: "invoice", publicToken: "t", currency: "BDT", issueDate: "2031-01-05", grandTotal: "1000", paidAmount: "0", balanceDue: "1000", client, ...more });
const bills = (names: string[], total = names.length, stats: object = {}) => ({ data: names.map(n => bill(n)), meta: { total, stats: { total: 77, totalValue: 7777, totalCollected: 3333, totalDue: 4444, paid: 3, unpaid: 30, partlyPaid: 2, overdue: 5, cancelled: 1, draft: 0, quotations: 4, ...stats } } });
const whole = (name: string, more: object = {}) => bill(name, { subtotal: "1000", discountAmount: "0", taxPercent: 0, taxAmount: "0", items: [{ id: "x", name: "Extra album", quantity: 1, unitPrice: 1000, total: 1000 }], payments: [], refunds: [], ...more });
const INV = "/studio-invoices", noDraft = (a: Ask) => (a.path.startsWith("/drafts/") ? {} : undefined);

test("Invoices: quick changes end on the last one, from page 1, and the totals stay", async () => {
  auto = noDraft; await open(<Invoices />);
  await waiting(INV).answer(bills(["INV-1"], 50)); has("INV-1", "৳7,777", "1 of 3");
  await press("Next"); const two = waiting(INV, { page: "2" });
  await press(/^Paid/); const paid = waiting(INV, { state: "paid", page: "1" }); not("INV-1"); has("৳7,777");
  await press(/^Overdue5$/); await waiting(INV, { state: "overdue", page: "1" }).answer(bills(["INV-late"], 5)); has("INV-late");
  await paid.answer(bills(["INV-paid"])); await two.answer(bills(["INV-two"], 50)); has("INV-late"); not("INV-paid", "INV-two", "1 of 3");
  assert.ok(!asks.some(a => a.q.get("state") && a.q.get("page") !== "1"));
  const box = document.querySelector('input[placeholder="Search invoice or client"]');
  await put(box, "ri"); await tick(100); await put(box, "rina"); await tick(350);
  assert.deepEqual(asks.filter(a => a.q.get("search")).map(a => [a.q.get("search"), a.q.get("state"), a.q.get("page")]), [["rina", "overdue", "1"]]);
});

test("Invoices: a failed load is not zero and not empty; Retry brings it", async () => {
  auto = noDraft; await open(<Invoices />);
  await waiting(INV).answer({ message: "x" }, 500); has("Your invoices and their totals did not load."); not("৳0", "No invoices yet", "Total billed");
  await press("Load it again"); await waiting(INV).answer({ data: [], meta: { total: 0 } }); has("did not load"); not("৳0");
  await press("Load it again"); await waiting(INV).answer(bills([], 0, { totalValue: 0, totalCollected: 0, totalDue: 0 })); has("No invoices yet", "৳0"); not("did not load");
});

async function openBill(inv: object) {
  auto = noDraft; await open(<Invoices />); await waiting(INV).answer(bills(["INV-9"]));
  await press(/^Rina.*INV-9/); await waiting(`${INV}/iINV-9`).answer(inv);
}
const got = (id: string, amount: string, paymentStatus: string, more: object = {}) => ({ id, amount, paymentStatus, paymentMethod: "cash", paymentDate: "2031-01-06", receiver: null, ...more });

test("Invoices: an invoice that does not open says so", async () => {
  auto = noDraft; await open(<Invoices />); await waiting(INV).answer(bills(["INV-9"]));
  await press(/^Rina.*INV-9/); await waiting(`${INV}/iINV-9`).answer({ message: "x" }, 500); has("The invoice did not open. Try again.", "INV-9");
});

test("Invoice payments: pending and failed money is shown, not received", async () => {
  await openBill(whole("INV-9", { paidAmount: "300", balanceDue: "700" }));
  await waiting(`${INV}/iINV-9/payments`).answer([got("a", "300", "completed"), got("b", "250", "pending"), got("c", "175", "failed")]);
  has("+৳300", "Pending", "৳250", "Failed", "৳175", "Received in total৳300", "Pending, not received yet৳250"); not("+৳250", "+৳175", "৳725", "These lines come to");
});

test("Invoice payments: money given back is taken off, as on the invoice", async () => {
  await openBill(whole("INV-9", { paidAmount: "600", balanceDue: "400", refunds: [{ amount: "200", refundDate: "2031-01-08" }] }));
  await waiting(`${INV}/iINV-9/payments`).answer([got("a", "500", "completed"), got("b", "300", "completed")]);
  has("Given back to the client", "−৳200", "Payments৳800", "Given back−৳200", "Received in total৳600"); not("These lines come to");
});

test("Invoice payments: a failed load says so; lines that do not agree ask for a fresh look", async () => {
  await openBill(whole("INV-9", { paidAmount: "300", balanceDue: "700" }));
  await waiting(`${INV}/iINV-9/payments`).answer({ message: "x" }, 500); has("The payments of this invoice did not load.", "INV-9"); not("Received in total");
  await press("Load it again"); await waiting(`${INV}/iINV-9`).answer(whole("INV-9", { paidAmount: "300", balanceDue: "700" }));
  await waiting(`${INV}/iINV-9/payments`).answer([got("a", "300", "completed"), got("b", "100", "completed")]); has("These lines come to ৳400", "Received in total৳300");
  await press("Load it again"); await waiting(`${INV}/iINV-9`).answer(whole("INV-9", { paidAmount: "400", balanceDue: "600" }));
  await waiting(`${INV}/iINV-9/payments`).answer([got("a", "300", "completed"), got("b", "100", "completed")]); has("Received in total৳400"); not("These lines come to");
});

// The studio's own settings are asked for twice: by the app (answered at once) and by the form (here, late).
const ME = "/companies/me";
const studio = { name: "Made Up Studio", currency: "USD", defaultTerms: "Usual terms", invoiceDueDays: 30, invoiceDesign: { vat: { on: true, percent: 15, label: "GST" } } };
/** The app's own request is answered; each later one waits. */
function lateStudio() { let first = true; meLate = () => { const now = first; first = false; return !now; }; }
const field = (label: string) => { const l = [...document.querySelectorAll("label")].find(x => x.querySelector("span")?.textContent === label); assert.ok(l, `no field ${label}`); return l.querySelector("input,select") as HTMLInputElement; };
async function newInvoice(draft: object = {}) {
  lateStudio(); auto = a => (a.path === "/drafts/invoice" && a.method === "GET" ? draft : undefined);
  await open(<Invoices />); await tick(5); await waiting(INV).answer(bills(["INV-1"]));
  await press("data" in draft ? "Continue" : "New invoice"); await tick(5);
}
const dayAfter = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

test("New invoice: the studio's defaults fill what is untouched", async () => {
  await newInvoice(); await waiting(ME).answer(studio);
  assert.deepEqual([field("Tax name").value, field("%").value, field("Pay by").value, (document.querySelector('[aria-label="Currency"]') as HTMLSelectElement).value], ["GST", "15", dayAfter(30), "USD"]);
});

test("New invoice: late defaults leave alone what was typed, and fill the rest", async () => {
  await newInvoice();
  await put(field("%"), "5"); await put(field("Pay by"), "2031-12-31");
  await press(/^Note to the client/); await put(document.querySelector('[aria-label="Terms"]'), "My own terms");
  await waiting(ME).answer(studio);
  assert.deepEqual([field("%").value, field("Pay by").value, (document.querySelector('[aria-label="Terms"]') as HTMLTextAreaElement).value], ["5", "2031-12-31", "My own terms"]);
  assert.deepEqual([field("Tax name").value, (document.querySelector('[aria-label="Currency"]') as HTMLSelectElement).value], ["GST", "USD"]);
});

test("New invoice: a VAT emptied on purpose stays empty", async () => {
  await newInvoice(); await put(field("%"), "5"); await put(field("%"), ""); await waiting(ME).answer(studio); assert.equal(field("%").value, "");
});

test("New invoice: late defaults leave a kept draft alone", async () => {
  await newInvoice({ data: { taxLabel: "VAT", taxPercent: 7, currency: "EUR", dueDate: "2031-06-01", terms: "Draft terms", notes: "n", items: [{ id: "x", name: "Draft item", quantity: 1, unitPrice: 50, total: 50 }] } });
  assert.equal(field("%").value, "7"); await waiting(ME).answer(studio);
  assert.deepEqual([field("Tax name").value, field("%").value, field("Pay by").value, (document.querySelector('[aria-label="Currency"]') as HTMLSelectElement).value, (document.querySelector('[aria-label="Terms"]') as HTMLTextAreaElement).value], ["VAT", "7", "2031-06-01", "EUR", "Draft terms"]);
});

test("New invoice: defaults that come after a first tap are not the person's change", async () => {
  await newInvoice();
  await act(async () => { field("Tax name").dispatchEvent(new w.Event("pointerdown", { bubbles: true })); });
  await waiting(ME).answer(studio); await tick(1300);
  assert.equal(asks.filter(a => a.method === "PUT").length, 0);
});

test("New invoice: defaults that do not come are said, and can be asked again", async () => {
  await newInvoice(); await waiting(ME).answer({ message: "x" }, 500); has("Your usual VAT, terms and pay-by days did not load.");
  await put(field("%"), "5"); await press("Load it again"); await waiting(ME).answer(studio); not("did not load"); assert.deepEqual([field("%").value, field("Tax name").value], ["5", "GST"]);
});

const svc = (name: string, more: object = {}) => ({ id: name, name, category: "Drone", unit: "hour", defaultPrice: "500.00", currency: "BDT", isActive: true, ...more });
const CAT = "/service-catalog";
test("Service catalog: nothing of an earlier word is shown; failed, empty and late answers", async () => {
  await newInvoice(); await waiting(ME).answer({ ...studio, currency: "BDT" }); await press("From your services");
  await waiting(CAT).answer({}, 500); has("The services did not load."); not("No services yet");
  await press("Load it again"); await waiting(CAT).answer([svc("Drone hour"), svc("Old one", { isActive: false })]); has("Drone hour", "৳500"); not("Old one");
  const box = document.querySelector('input[placeholder="Search services"]');
  await put(box, "al"); not("Drone hour"); await tick(320); const first = waiting(CAT, { search: "al" });
  await put(box, "album"); await tick(320); await waiting(CAT, { search: "album" }).answer([svc("Extra album")]); has("Extra album");
  await first.answer([svc("Alarm")]); has("Extra album"); not("Alarm");
  await put(box, "zz"); not("Extra album"); await tick(320); await waiting(CAT, { search: "zz" }).cut(); has("The services did not load."); not("Nothing matches");
  await press("Load it again"); await waiting(CAT, { search: "zz" }).answer([]); has("Nothing matches");
  await put(box, ""); await tick(10); await press(/^Drone hour/); has("৳500"); not("৳0500");
});

// ─── Quotes ──────────────────────────────────────────────────────────────────

const offer = (name: string, more: object = {}) => ({ id: `q${name}`, quoteNumber: name, status: "sent", version: 1, currency: "BDT", subtotal: "900", discountAmount: "0", taxAmount: "0", grandTotal: "900", advanceRequired: "0", viewCount: 0, publicToken: "t", client, ...more });
const offers = (names: string[], totalPages = 1, meta: object = {}) => ({ data: names.map(n => offer(n)), meta: { total: 66, page: 1, limit: 20, totalPages, statusCounts: { sent: 21, viewed: 2, accepted: 13, converted: 11, rejected: 9 }, ...meta } });

test("Quotes: quick changes end on the last one; the counters stay, the pages are the filter's", async () => {
  auto = noDraft; await open(<Quotes />);
  await waiting("/quotes").answer(offers(["Q-1"], 4)); has("Q-1", "66 quotes", "1 of 4");
  await press("Next"); const two = waiting("/quotes", { page: "2" });
  await press(/^Booked11$/); const booked = waiting("/quotes", { status: "converted", page: "1" }); not("Q-1"); has("66 quotes", "13");
  await press(/^Accepted13$/); await waiting("/quotes", { status: "accepted", page: "1" }).answer(offers(["Q-acc"], 2)); has("Q-acc", "1 of 2", "66 quotes");
  await booked.answer(offers(["Q-booked"])); await two.answer(offers(["Q-two"], 4)); has("Q-acc", "1 of 2"); not("Q-booked", "Q-two");
  assert.ok(!asks.some(a => a.q.get("status") && a.q.get("page") !== "1"));
});

test("Quotes: a failed load is not zero and not empty; Retry brings it", async () => {
  auto = noDraft; await open(<Quotes />);
  await waiting("/quotes").cut(); has("Your quotes and their numbers did not load."); not("No quotes yet", "0% of all quotes", "Waiting for an answer");
  await press("Load it again"); await waiting("/quotes").answer(offers([], 0, { total: 0, statusCounts: {} })); has("No quotes yet", "0% of all quotes"); not("did not load");
});

test("Quotes: one that does not load never shows another one", async () => {
  auto = noDraft; await open(<Quotes />); await waiting("/quotes").answer(offers(["Q-1", "Q-2"]));
  const rows = () => [...document.querySelectorAll('[role="button"]')] as HTMLElement[];
  await act(async () => rows()[0].click()); await waiting("/quotes/qQ-1").answer({ ...offer("Q-1"), items: [{ id: "x", name: "First package", qty: 1, unitPrice: 900, total: 900 }] }); has("First package");
  await press("Close"); await act(async () => rows()[1].click()); await waiting("/quotes/qQ-2").answer({ message: "x" }, 500); has("This quote did not load."); not("First package");
  await press("Load it again"); await waiting("/quotes/qQ-2").answer({ ...offer("Q-2"), items: [{ id: "y", name: "Second package", qty: 1, unitPrice: 900, total: 900 }] }); has("Second package");
});

// ─── New quote ───────────────────────────────────────────────────────────────

const SET = "/companies/settings";
const quoteStudio = { ...studio, defaultTerms: "1. 30% advance required to confirm.\n2. No refunds.", defaultValidityDays: 10, defaultAdvancePercent: 30 };
const setup = { workTypes: [{ id: "w1", name: "Wedding", events: [] }], quotes: { advanceMode: "later", advanceNote: "Studio line" } };
/** The form asks for the studio when it opens, and again when its window is looked at: both get the answer. */
const usual = async () => { waiting(ME); for (const a of asks.filter(x => !x.done && x.path === ME)) await a.answer(quoteStudio); };
const named = (label: string) => { const el = document.querySelector(`[aria-label="${label}"]`); assert.ok(el, `no ${label}`); return el as HTMLInputElement; };
const byLabel = (start: string) => { const l = [...document.querySelectorAll("label")].find(x => x.textContent?.startsWith(start)) as HTMLLabelElement | undefined; assert.ok(l?.htmlFor, `no field ${start}`); return document.getElementById(l.htmlFor) as HTMLInputElement; };
const terms = () => [...document.querySelectorAll('textarea[aria-label^="Term "]')].map(t => (t as HTMLTextAreaElement).value);
const radio = (name: string) => [...document.querySelectorAll('[role="radio"]')].find(r => r.textContent === name) as HTMLButtonElement;
async function newQuote(draft: object = {}) {
  lateStudio(); auto = a => (a.path === "/drafts/quote" && a.method === "GET" ? draft : a.path === "/packages" || a.path === "/service-catalog" ? [] : undefined);
  await open(<Quotes />); await tick(5); await waiting("/quotes").answer(offers(["Q-1"]));
  await press("data" in draft ? "Continue" : "New quote"); await tick(5);
}
/** A line with a price, so there is an advance to speak of. */
async function priced() { await press("Another line"); await put(named("Line name"), "Shoot"); await put(named("Shoot price"), "1000"); }

test("New quote: the studio's defaults fill what is untouched", async () => {
  await newQuote(); await priced(); await usual(); await waiting(SET).answer(setup);
  assert.deepEqual([byLabel("Tax").value, byLabel("Valid until").value, named("The line under the advance").value, radio("Can pay later").getAttribute("aria-checked")], ["15", dayAfter(10), "Studio line", "true"]);
  assert.deepEqual(terms(), ["30% advance can be paid later. Accept the quote now to hold your date.", "No refunds."]);
});

test("New quote: late defaults leave alone what was typed", async () => {
  await newQuote(); await priced();
  await put(byLabel("Tax"), "5"); await put(byLabel("Valid until"), "2031-12-31"); await put(named("Term 1"), "My own first term"); const mineNow = terms();
  await act(async () => radio("My own words").click()); await put(named("The line under the advance"), "Half now, half later"); await put(named("Advance"), "444");
  await usual(); await waiting(SET).answer(setup);
  assert.deepEqual([byLabel("Tax").value, byLabel("Valid until").value, named("The line under the advance").value, radio("My own words").getAttribute("aria-checked"), named("Advance").value], ["5", "2031-12-31", "Half now, half later", "true", "444"]);
  assert.deepEqual(terms(), mineNow); has("Your usual advance is 30%");
  // The studio's own line still waits behind its way of showing the advance.
  await act(async () => radio("Can pay later").click()); assert.equal(named("The line under the advance").value, "Studio line");
});

test("New quote: a tax emptied on purpose stays empty; the rest is filled", async () => {
  await newQuote(); await put(byLabel("Tax"), "5"); await put(byLabel("Tax"), ""); await usual();
  assert.deepEqual([byLabel("Tax").value, byLabel("Valid until").value, terms()[1]], ["", dayAfter(10), "No refunds."]);
});

test("New quote: terms that come after the advance was chosen follow the choice", async () => {
  await newQuote(); await priced(); await act(async () => radio("Can pay later").click()); await usual();
  assert.deepEqual(terms(), ["30% advance can be paid later. Accept the quote now to hold your date.", "No refunds."]);
  await waiting(SET).answer({ ...setup, quotes: { advanceMode: "required", advanceNote: "" } }); assert.equal(radio("Can pay later").getAttribute("aria-checked"), "true");
  await act(async () => radio("Needed to book").click()); assert.deepEqual(terms(), ["30% advance required to confirm.", "No refunds."]);
});

test("New quote: an Undo of the changed terms also holds for terms that come later", async () => {
  await newQuote(); await priced(); await act(async () => radio("Can pay later").click()); await press("Undo"); await usual();
  assert.deepEqual(terms(), ["30% advance required to confirm.", "No refunds."]);
});

test("New quote: late defaults leave a kept draft alone", async () => {
  await newQuote({ data: { taxPercent: "7", validUntil: "2031-06-01", terms: "1. Draft term", advanceMode: "custom", advanceNote: "Draft line", lines: [{ id: "x", name: "Shoot", qty: 1, unitPrice: 1000, total: 1000 }], days: [] } });
  await usual(); await waiting(SET).answer(setup);
  assert.deepEqual([byLabel("Tax").value, byLabel("Valid until").value, named("The line under the advance").value, terms()], ["7", "2031-06-01", "Draft line", ["Draft term"]]);
  has("Your usual advance is 30%");
});

test("New quote: what does not come is named and asked again alone; a first tap alone keeps no draft", async () => {
  await newQuote(); await act(async () => { byLabel("Tax").dispatchEvent(new w.Event("pointerdown", { bubbles: true })); });
  await waiting(SET).answer(setup); await waiting(ME).answer({ message: "x" }, 500); has("Did not load: your usual VAT, terms and valid-until days."); not("program types and");
  const before = asks.length; await press("Load it again"); assert.deepEqual(asks.slice(before).map(a => a.path), [ME]);
  await usual(); not("Did not load"); assert.equal(byLabel("Tax").value, "15");
  await tick(1300); assert.equal(asks.filter(a => a.method === "PUT").length, 0);
});

test("Edit quote: the studio's defaults change nothing in a made quote", async () => {
  lateStudio(); auto = a => (noDraft(a) ?? (a.path === "/packages" || a.path === "/service-catalog" ? [] : undefined));
  await open(<Quotes />); await waiting("/quotes").answer(offers(["Q-1"]));
  await act(async () => (document.querySelector('[role="button"]') as HTMLElement).click());
  await waiting("/quotes/qQ-1").answer({ ...offer("Q-1", { status: "draft" }), taxPercent: "4", validUntil: "2031-04-04", termsAndConditions: "1. Made term", advanceRequired: "100", advanceMode: "custom", advanceNote: "Made line", items: [{ id: "x", name: "Shoot", qty: 1, unitPrice: 900, total: 900 }] });
  await press("Edit"); await tick(5); await usual(); await waiting(SET).answer(setup);
  const got = [byLabel("Tax").value, byLabel("Valid until").value, terms()[0], named("Advance").value];
  assert.deepEqual(got, ["4", "2031-04-04", "Made term", "100"]);
});

// ─── Clients ─────────────────────────────────────────────────────────────────

const person = (id: string, more: object = {}) => ({ id, firstName: id, lastName: null, phone: "01700000000", vipStatus: false, createdAt: "2031-01-01T00:00:00Z", bookings: [], ...more });
const people = (names: string[], total = names.length) => ({ data: names.map(n => person(n)), meta: { total, vipCount: 2 } });
const searchBox = () => document.querySelector('input[type="search"]');

test("Clients: a failed load is not an empty studio; Retry brings it", async () => {
  await open(<Clients />);
  await waiting("/clients").answer({}, 500);
  has("Your clients did not load."); not("No clients yet");
  await press("Load it again"); not("did not load"); await waiting("/clients").cut(); has("did not load"); not("No clients yet");
  await press("Load it again"); await waiting("/clients").answer(people(["Rina"])); has("Rina", "1 client"); not("did not load");
});

test("Clients: words, filter and pages end on the last choice, whatever answers last", async () => {
  await open(<Clients />);
  await waiting("/clients").answer(people(["First"], 45)); has("1 of 3");
  await press("Next"); const two = waiting("/clients", { page: "2" });
  await put(searchBox(), "ri"); await tick(320); const ri = waiting("/clients", { search: "ri", page: "1" });
  await put(searchBox(), "rina"); await tick(320); await waiting("/clients", { search: "rina", page: "1" }).answer(people(["Rina"])); has("Rina");
  await ri.answer(people(["Ripon"])); await two.answer(people(["Page two"], 45)); has("Rina"); not("Ripon", "Page two");
  assert.equal(asks.filter(a => a.q.get("search") && a.q.get("page") !== "1").length, 0);
  await press(/^VIP/); const vip = waiting("/clients", { vipStatus: "true" }); await press(/^All clients/);
  await waiting("/clients", { vipStatus: "" , search: "rina" }).answer(people(["Rina again"])); await vip.answer({ data: [], meta: { total: 0 } }); has("Rina again"); not("No clients");
});

const prog = (id: string, more: object = {}) => ({ id, bookingNumber: id, eventName: id, eventDate: "2031-02-01T00:00:00Z", status: "confirmed", grandTotal: "100", paidAmount: "100", currency: "BDT", due: 0, ...more });
const profile = (id: string, more: object = {}) => ({ ...person(id), bookings: [], stats: { programs: 0, total: 0, paid: 0, due: 0, nextProgram: null }, owing: [], referrals: [], todos: [], ledger: [], ledgerTotal: 0, quotes: [], contracts: [], galleries: [], music: [], ...more });
/** A client with 101 programs: the page has 100 of them, and the one that owes is the last. */
const many = () => { const all = Array.from({ length: 101 }, (_, i) => prog(`P${i + 1}`)); all[100] = prog("P101", { paidAmount: "40", due: 60 }); return { all, body: profile("Rina", { bookings: all.slice(0, 100), owing: [all[100]], stats: { programs: 101, total: 10100, paid: 10040, due: 60, nextProgram: all[0] } }) }; };
const here = (id: string) => <ClientPage params={Object.assign(Promise.resolve({ id }), { status: "fulfilled", value: { id } }) as Promise<{ id: string }>} />;
const tabOf = (name: RegExp) => act(async () => { ([...document.querySelectorAll('[aria-label="Client sections"] [role="tab"]')].find(b => name.test(b.textContent ?? "")) as HTMLButtonElement).click(); });

test("Client: 101 programs are all counted; the history comes in pages of its own", async () => {
  const { all, body } = many();
  await open(here("Rina")); await waiting("/clients/Rina/profile").answer(body);
  has("101 programs", "৳60", "of ৳10,100", "All 101");
  await tabOf(/^Programs/); const page = (n: number) => ({ data: all.slice((n - 1) * 50, n * 50), meta: { total: 101, page: n, totalPages: 3 } });
  const first = waiting("/clients/Rina/programs", { page: "1" }); has("101 programs"); not("No programs yet");
  await first.answer(page(1)); has("50 of 101");
  await press("Show more"); await waiting("/clients/Rina/programs", { page: "2" }).cut(); has("The next ones did not load", "৳10,100");
  await press("Show more"); await waiting("/clients/Rina/programs", { page: "2" }).answer(page(2));
  await press("Show more"); await waiting("/clients/Rina/programs", { page: "3" }).answer(page(3)); has("P101", "৳60 due"); not("Show more");
  // Paying is for the program that owes, though it is not among the 100 of the page.
  await press("Record payment"); assert.equal((document.querySelector('input[inputmode="decimal"], input[type="number"]') as HTMLInputElement).value, "60");
});

test("Client: an inquiry, a quote or a cancelled program is not due and can't be picked for a payment", async () => {
  const rows = [prog("Inq", { status: "inquiry", paidAmount: "0", due: 0 }), prog("Quo", { status: "quote_sent", paidAmount: "0", due: 0 }), prog("Can", { status: "cancelled", paidAmount: "30", due: 0 })];
  for (const old of [false, true]) { // `old`: an answer without the new fields still follows the rule
    const body = profile("Rina", { bookings: old ? rows.map(r => ({ ...r, due: undefined })) : rows, stats: { programs: 3, total: 30, paid: 30, due: 0, nextProgram: null }, ...(old ? { owing: undefined } : {}) });
    await open(here("Rina")); await waiting("/clients/Rina/profile").answer(body);
    has("All paid"); not("Record payment", " due", "Still due");
    await tabOf(/^Programs/); await waiting("/clients/Rina/programs").answer({ data: body.bookings, meta: { total: 3, totalPages: 1 } }); has("Inq", "Quo", "Can"); not("৳100 due", "৳70 due");
    if (!old) { await act(async () => root.unmount()); document.body.innerHTML = ""; }
  }
});

test("Client: money history in pages, and only the kind picked last", async () => {
  const row = (id: string, type: string) => ({ id, type, date: "2031-01-01T00:00:00Z", title: id, sub: "", amount: 5, currency: "BDT" });
  await open(here("Rina")); await waiting("/clients/Rina/profile").answer(profile("Rina", { ledger: [row("a", "payment")], ledgerTotal: 61 }));
  await tabOf(/^Money/); await waiting("/clients/Rina/ledger").answer({ data: [row("Newest", "payment")], meta: { total: 61, totalPages: 2 } }); has("Newest", "1 of 61");
  await press("Invoices"); const inv = waiting("/clients/Rina/ledger", { type: "invoice" }); await press("Payments");
  await waiting("/clients/Rina/ledger", { type: "payment" }).answer({ data: [row("Only payment", "payment")], meta: { total: 1, totalPages: 1 } });
  await inv.answer({ data: [row("Only invoice", "invoice")], meta: { total: 1, totalPages: 1 } }); has("Only payment"); not("Only invoice");
});

test("Client: offline or a server error is not \"not found\"; a retry that works shows the client", async () => {
  await open(here("Rina")); await waiting("/clients/Rina/profile").cut();
  has("This client did not load."); not("Client not found");
  await press("Load it again"); not("did not load"); await waiting("/clients/Rina/profile").answer({}, 503); has("This client did not load."); not("not found");
  await press("Load it again"); await waiting("/clients/Rina/profile").answer(profile("Rina")); has("Rina"); not("did not load", "not found");
});
test("Client: one that is gone says so", async () => {
  await open(here("Rina")); await waiting("/clients/Rina/profile").answer({ message: "Client not found" }, 404); has("Client not found"); not("did not load");
});

test("Client: going to another client drops the answer and the open form of the one before", async () => {
  const Both = () => here(useSearchParams().get("c")!), to = (id: string) => goTo(`/clients?c=${id}`);
  to("Rina");
  await open(<Both />); const late = waiting("/clients/Rina/profile");
  await act(async () => to("Mitu")); await waiting("/clients/Mitu/profile").answer(profile("Mitu")); has("Mitu");
  await late.answer(profile("Rina")); has("Mitu"); not("Rina");
  // From one that is gone to one that is there.
  await act(async () => to("Gone")); await waiting("/clients/Gone/profile").answer({}, 404); has("Client not found");
  await act(async () => to("Sumi")); not("not found"); await waiting("/clients/Sumi/profile").answer(profile("Sumi")); has("Sumi");
});

// ─── Leads ───────────────────────────────────────────────────────────────────

const lead = (id: string, more: object = {}) => ({ id, name: id, phone: null, email: null, eventType: null, eventDates: [], venue: null, budget: null, source: "facebook", referredBy: null, stage: "new", position: 0, lostReason: null, followUpAt: null, lastContactAt: null, notes: null, activity: [], clientId: null, bookingId: null, quoteId: null, seenAt: "2031-01-01", openedAt: "2031-01-01", createdAt: "2031-01-01T00:00:00Z", ...more });
type L = ReturnType<typeof lead>;
const boardOf = (leads: L[], hidden = { booked: 0, lost: 0 }) => ({ leads: leads.map((l, i) => ({ ...l, position: i })), hidden, stats: { open: leads.length, openValue: 0, newThisWeek: 0, won: 0, lost: 0, winRate: null, followUpsDue: 0, overdue: 0, perStage: {}, sources: [{ source: "facebook", total: 3, won: 0 }, { source: "website", total: 3, won: 0 }], lostReasons: [] } });
const leadRest = (a: Ask) => (a.path.startsWith("/companies") || a.path.endsWith("/opened") || a.path === "/leads/seen" ? {} : undefined);
const col = (n = 0) => [...document.querySelectorAll("#lead-board > div")][n] as HTMLElement;
const cardsIn = (n = 0) => [...col(n).querySelectorAll("[data-lead]")].map(c => c.getAttribute("data-lead"));
const sent = (path: string) => asks.filter(a => a.path === path && a.method === "PATCH").pop()!;
/** Drags a card of the board and lets it go over (or, with "", under) a card of the column. */
async function drag(id: string, overId: string, n = 0) {
  const fire = (el: Element, type: string, y = 0) => act(async () => { const e = new w.Event(type, { bubbles: true, cancelable: true }); Object.assign(e, { clientY: y, dataTransfer: { setData() {} } }); el.dispatchEvent(e); });
  const all = [...col(n).querySelectorAll<HTMLElement>("[data-lead]")];
  all.forEach((c, i) => { c.getBoundingClientRect = () => ({ top: i * 100, height: 80 }) as DOMRect; });
  await fire(document.querySelector(`#lead-board [data-lead="${id}"]`)!, "dragstart");
  const y = overId ? all.findIndex(c => c.dataset.lead === overId) * 100 + 5 : 9999;
  await fire(col(n), "dragover", y); await fire(col(n), "drop", y);
}

test("Leads: a failed first load is not an empty board; Retry brings it", async () => {
  auto = leadRest; await open(<Leads />); await waiting("/leads").answer({}, 500);
  has("Your leads did not load."); not("No leads yet");
  await press("Load it again"); not("did not load"); await waiting("/leads").answer(boardOf([])); has("No leads yet");
});

test("Leads: the 30-day choice ends on the newest answer; a failed refresh keeps the board and says so", async () => {
  auto = leadRest; await open(<Leads />); await waiting("/leads").answer(boardOf([lead("Now"), lead("Won", { stage: "booked" })], { booked: 1, lost: 0 }));
  await press(/^Booked: 1/); await press("Show 1 older"); await waiting("/leads", { older: "1" }).cut();
  has("The newest leads did not load", "Now", "Show 1 older"); not("No leads yet");
  await press("Load it again"); await waiting("/leads", { older: "1" }).answer(boardOf([lead("Now"), lead("Won", { stage: "booked" }), lead("Ancient", { stage: "booked" })]));
  has("Ancient", "Hide older than 30 days"); not("did not load");
});

test("Leads: an answer from before a move never puts the card back; a refused move does", async () => {
  auto = leadRest; await open(<Leads />); await waiting("/leads").answer(boardOf([lead("A"), lead("B"), lead("C")]));
  await drag("C", "A"); assert.deepEqual(cardsIn(), ["C", "A", "B"]); await sent("/leads/C/move").answer({});
  const old = waiting("/leads"); // asked for after the first move, still on its way
  await drag("B", "C"); assert.deepEqual(cardsIn(), ["B", "C", "A"]);
  await old.answer(boardOf([lead("C"), lead("A"), lead("B")])); assert.deepEqual(cardsIn(), ["B", "C", "A"]);
  // A second move waits for the first, so the server gets them in this order.
  await drag("A", "B"); assert.equal(asks.some(a => a.path === "/leads/A/move"), false);
  await sent("/leads/B/move").answer({}); assert.deepEqual(cardsIn(), ["A", "B", "C"]);
  await sent("/leads/A/move").answer({ message: "No" }, 500); await waiting("/leads").cut();
  assert.deepEqual(cardsIn(), ["A", "B", "C"]); has("may be out of date");
  await press("Load it again"); await waiting("/leads").answer(boardOf([lead("B"), lead("C"), lead("A")])); assert.deepEqual(cardsIn(), ["B", "C", "A"]); not("out of date");
});

test("Leads: with a filter on, a card goes between the cards that are seen; the hidden ones keep their order", async () => {
  auto = leadRest; const web = { source: "website" };
  await open(<Leads />); await waiting("/leads").answer(boardOf([lead("h1"), lead("A", web), lead("h2"), lead("B", web), lead("h3"), lead("C", web), lead("h4")]));
  await press(/^Website/); assert.deepEqual(cardsIn(), ["A", "B", "C"]);
  await drag("C", "B"); assert.deepEqual(cardsIn(), ["A", "C", "B"]);
  assert.deepEqual(sent("/leads/C/move").body, { stage: "new", position: 1, afterId: "A", beforeId: "B" });
  await press("All"); assert.deepEqual(cardsIn().slice(0, 6), ["h1", "A", "C", "h2", "B", "h3"]);
  await sent("/leads/C/move").answer({}); await waiting("/leads").answer(boardOf([lead("h1"), lead("A", web), lead("C", web), lead("h2"), lead("B", web), lead("h3"), lead("h4")]));
  await press(/^Website/); await drag("A", ""); assert.deepEqual(sent("/leads/A/move").body, { stage: "new", position: 2, afterId: "B" });
  await sent("/leads/A/move").answer({}); await waiting("/leads").answer(boardOf([lead("h1"), lead("C", web), lead("h2"), lead("B", web), lead("A", web), lead("h3"), lead("h4")]));
  await drag("A", "C"); assert.deepEqual(sent("/leads/A/move").body, { stage: "new", position: 0, beforeId: "C" }); assert.deepEqual(cardsIn(), ["A", "C", "B"]);
});

test("Leads: the place among all cards, seen and hidden", () => {
  const ids = ["h1", "A", "h2", "B", "h3"];
  assert.equal(placeIn(ids, { index: 1, afterId: "A", beforeId: "B" }), 2); assert.equal(placeIn(ids, { index: 0, beforeId: "A" }), 1);
  assert.equal(placeIn(ids, { index: 2, afterId: "B" }), 4); assert.equal(placeIn(ids, { index: 1, afterId: "gone", beforeId: "B" }), 3);
  assert.equal(placeIn(ids, { index: 9, afterId: "gone" }), 5); assert.equal(placeIn([], { index: 3 }), 0);
});

test("Leads: a link opens exactly its lead, also one the board does not have or while the board is late", async () => {
  auto = leadRest; goTo("/leads?open=Old"); await open(<Leads />); has("Opening the lead…");
  await waiting("/leads/Old").answer(lead("Old", { name: "Old wedding", stage: "booked" })); has("Old wedding"); not("Opening the lead");
  assert.deepEqual(went, ["/leads"]);
  await waiting("/leads").answer(boardOf([lead("Here")])); has("Old wedding", "Here");
  // One the board has opens at once.
  const before = asks.length; await act(async () => goTo("/leads?open=Here")); assert.equal(asks.slice(before).some(a => a.path === "/leads/Here"), false); assert.equal(went.length, 2);
});

test("Leads: a link to a lead that is gone, or that did not load, says so; the newer link wins", async () => {
  auto = leadRest; goTo("/leads?open=Gone"); await open(<Leads />); await waiting("/leads").answer(boardOf([lead("Here")]));
  await waiting("/leads/Gone").answer({}, 404); has("Lead not found"); await press("See all leads"); not("Lead not found"); assert.deepEqual(went, ["/leads"]);
  await act(async () => goTo("/leads?open=X")); await waiting("/leads/X").cut(); has("The lead did not load"); not("not found");
  await press("Try again"); const x = waiting("/leads/X");
  await act(async () => goTo("/leads?open=Y")); await waiting("/leads/Y").answer(lead("Y", { name: "Lead Y" })); has("Lead Y");
  await x.answer(lead("X", { name: "Lead X" })); has("Lead Y"); not("Lead X");
});

// ─── Calendar ────────────────────────────────────────────────────────────────

const shoot = (id: string, more: object = {}) => ({ id, bookingNumber: id, eventName: id, status: "confirmed", eventDate: null, eventEndDate: null, eventDays: [], client: { id: "c", firstName: "Rina", lastName: null }, ...more });
const onDays = (...dates: string[]) => ({ eventDate: `${dates[0]}T00:00:00.000Z`, eventDays: dates.map(date => ({ date, eventType: "", shifts: [] })) });
const month = (rows: object[], total = rows.length) => ({ data: rows, meta: { total } });
const dayCell = (label: string) => { const b = [...document.querySelectorAll("button")].find(e => (e.getAttribute("aria-label") ?? "").startsWith(label)); assert.ok(b, `no day ${label}`); return b as HTMLButtonElement; };

test("Calendar: days of a program that began months ago stand on their own dates, and a range on each of its dates", async () => {
  goTo("/calendar"); w.history.replaceState(null, "", "/?date=2031-05-20"); await open(<Calendar />); w.history.replaceState(null, "", "/");
  const a = waiting("/bookings/calendar", { from: "2031-04-27", to: "2031-06-07" }); // the whole sheet of May 2031
  has("Loading"); not("Free day", "No programs this month");
  await a.answer(month([shoot("Long one", onDays("2031-01-10", "2031-05-20", "2031-08-01")), shoot("Trip", { eventDate: "2031-04-29T00:00:00.000Z", eventEndDate: "2031-05-02T00:00:00.000Z" })]));
  has("3 program days"); // 20 May, and 1 and 2 May of the trip
  for (const d of ["20 May", "1 May", "2 May", "30 April"]) assert.match(dayCell(d).getAttribute("aria-label")!, /, 1 program$/);
  for (const d of ["3 May", "19 May", "10 May"]) assert.doesNotMatch(dayCell(d).getAttribute("aria-label")!, /program/);
  await act(async () => dayCell("19 May").click()); has("Free day");
});

test("Calendar: a month that failed, or came in part, is never free; Retry brings it", async () => {
  w.history.replaceState(null, "", "/?date=2031-05-20"); await open(<Calendar />); w.history.replaceState(null, "", "/");
  const ask = () => waiting("/bookings/calendar");
  // `openDay` has the panel of 20 May open.
  await ask().answer({}, 500); has("did not load", "not known to be free", "Not loaded"); not("Free day", "No programs this month", "0 program days");
  await press("Load it again"); not("not known to be free", "Free day"); has("Loading");
  await ask().answer(month([shoot("One", onDays("2031-05-02"))], 150)); has("not known to be free"); not("Free day", "No programs this month", "One");
  await press("Load it again"); await ask().answer(month([shoot("One", onDays("2031-05-02"))])); has("Free day", "1 program day"); not("not known to be free", "did not load");
});

test("Calendar: quick month changes end on the month shown", async () => {
  w.history.replaceState(null, "", "/?date=2031-05-20"); await open(<Calendar />); w.history.replaceState(null, "", "/");
  const may = waiting("/bookings/calendar"); await press("Next month"); const june = waiting("/bookings/calendar", { from: "2031-06-01" });
  await press("Next month"); await waiting("/bookings/calendar", { from: "2031-06-29" }).answer(month([shoot("In July", onDays("2031-07-07"))])); has("July 2031", "In July");
  await june.answer(month([shoot("In June", onDays("2031-06-07"))])); await may.answer(month([shoot("In May", onDays("2031-05-07"))])); has("In July"); not("In June", "In May");
});

// ─── Programs ────────────────────────────────────────────────────────────────

const booking = (id: string, more: object = {}) => ({
  ...shoot(id, onDays("2031-05-20")), currency: "BDT", totalAmount: "1000", discountAmount: "0", taxAmount: "0", grandTotal: "1000", paidAmount: "0", advanceAmount: "0", transportCost: "0", otherCost: "0", albumCost: "0", equipCost: "0",
  teamBillTotal: "0", spentCost: "0", profitAmount: "1000", costEntries: [], payments: [], refunds: [], team: [], editorAssignments: [], ...more,
});
const progList = (names: string[], total = names.length, statusCounts: object = { confirmed: 4, editing: 2 }) => ({ data: names.map(n => booking(n)), meta: { total, totalPages: Math.ceil(total / 20), statusCounts } });
const quiet = (a: Ask) => (a.path.startsWith("/drafts/") ? {} : a.path === "/quotes/loose" ? [] : undefined);

test("Programs: a failed load is not an empty studio; words, filter and pages end on the last choice", async () => {
  auto = quiet; await open(<Programs />);
  await waiting("/bookings").answer({}, 500); has("Your programs did not load."); not("No programs yet");
  await press("Load it again"); await waiting("/bookings").cut(); has("did not load"); not("No programs yet");
  await press("Load it again"); await waiting("/bookings").answer(progList(["First"], 45)); has("First", "1 of 3", "45 programs"); not("did not load");
  await press("Next"); const two = waiting("/bookings", { page: "2" });
  await press(/^Editing/); const ed = waiting("/bookings", { status: "editing", page: "1" }); not("No programs here");
  await put(searchBox(), "rina"); await tick(320); await waiting("/bookings", { search: "rina", status: "editing", page: "1" }).answer(progList(["Rina edit"], 1)); has("Rina edit");
  await ed.answer(progList([], 0)); await two.answer(progList(["Page two"], 45)); has("Rina edit"); not("Page two", "No programs");
  assert.equal(asks.filter(a => a.q.get("status") === "editing" && a.q.get("page") !== "1").length, 0);
});

test("Programs: the list does not wait for the form's parts, and ?status= opens on it", async () => {
  auto = quiet; goTo("/programs?status=editing"); await open(<Programs />);
  assert.deepEqual(asks.map(a => a.path), ["/bookings"]); assert.equal(asks[0].q.get("status"), "editing");
});

test("Programs: a new program for a client that did not load does not open empty", async () => {
  auto = quiet; goTo("/programs?newFor=c9&lead=l9"); await open(<Programs />);
  await waiting("/leads/l9").answer({ id: "l9", eventType: "Holud", eventDates: [], budget: 500 }); await waiting("/clients/c9").cut();
  has("The client for the new program did not load."); not("Fill top to bottom");
  await press("Load it again"); await waiting("/leads/l9").answer({ id: "l9", eventType: "Holud", eventDates: [], budget: 500 }); await waiting("/clients/c9").answer({ id: "c9", firstName: "Sumi" });
  has("Fill top to bottom", "Sumi"); not("did not load");
});

const studioSet = { workTypes: [{ id: "wed", name: "Wedding type", active: true, events: [] }], shifts: [], studioRates: [], teamPay: { mode: "per_shift" }, booking: {} };
const openForm = async () => { await open(<Programs />); await waiting("/bookings").answer(progList([])); await press(/^New program$/); };

test("Program form: each part that did not come is named and asked again alone; Save waits for what the sum needs", async () => {
  auto = quiet; meLate = () => asks.some(a => a.path === "/bookings") && !!document.querySelector('[aria-label="New program"]'); await openForm();
  await waiting("/companies/settings").answer({}, 500); await waiting("/team").cut(); await waiting("/packages").answer([{ id: "k1", name: "Gold pack", basePrice: 500, isActive: true }]); await waiting("/companies/me").answer({}, 503);
  has("program types, shifts and prices", "VAT", "Gold pack"); not("Wedding type");
  const n = asks.length; await press("Load again: team"); assert.deepEqual(asks.slice(n).map(a => a.path), ["/team"]); await waiting("/team").answer([]);
  await press(/^Create program$/); has("Did not load: program types, shifts and prices. Load it again");
  await press("Load again: program types, shifts and prices"); await waiting("/companies/settings").answer(studioSet); not("Did not load: program types"); await press(/^Choose a type/); has("Wedding type"); await press(/^Choose a type/);
  await press(/^Create program$/); has("Did not load: VAT. Load it again");
  await press("Load again: VAT"); await waiting("/companies/me").answer({ name: "S", currency: "BDT", invoiceDesign: { vat: { on: true, percent: 15, label: "VAT" } } });
  assert.equal(document.querySelectorAll('[aria-label^="Load again"]').length, 0);
  await press(/^Create program$/); has("Pick a client");
});

test("Program form: a package or price changed meanwhile comes in when the person is back; what was typed stays", async () => {
  auto = quiet; await openForm();
  await waiting("/companies/settings").answer(studioSet); await waiting("/team").answer([]); await waiting("/packages").answer([{ id: "k1", name: "Gold pack", isActive: true }]);
  await put(document.querySelector('input[placeholder="e.g. Wedding at the community hall"]'), "My own name");
  await act(async () => { document.dispatchEvent(new w.Event("visibilitychange")); });
  has("Gold pack"); await waiting("/packages").answer([{ id: "k1", name: "Gold pack", isActive: true }, { id: "k2", name: "New pack", isActive: true }]); has("New pack");
  await waiting("/team").answer({}, 500); has("Did not load: team"); // the old team stays usable
  assert.equal((document.querySelector('input[placeholder="e.g. Wedding at the community hall"]') as HTMLInputElement).value, "My own name");
  await waiting("/companies/settings").answer(studioSet); await press(/^Create program$/); not("Did not load: team. Load it again");
});

const pageOfProgram = (id: string) => <ProgramPage params={Object.assign(Promise.resolve({ id }), { status: "fulfilled", value: { id } }) as Promise<{ id: string }>} />;
const around = (a: Ask) => (a.path === "/team" ? [] : a.path === "/companies/settings" ? { ...studioSet, delivery: { lockWhenDue: true } } : a.path.startsWith("/bookings/") && a.path.split("/").length > 3 ? [] : a.path.startsWith("/my-work") || a.path.startsWith("/expense") || a.path.startsWith("/email") || a.path.startsWith("/wallets") ? [] : undefined);
const lineOf = (label: string) => { const l = [...document.querySelectorAll("#program-summary ~ * span")].find(e => e.textContent === label); assert.ok(l, `no line "${label}" in ${text().slice(-900)}`); return l.nextElementSibling?.textContent; };

test("Program: offline or a server error is not \"not found\"; a retry that works shows it; a failed refresh keeps it", async () => {
  auto = around; await open(pageOfProgram("P1")); await waiting("/bookings/P1").cut(); has("This program did not load."); not("Program not found");
  await press("Load it again"); not("did not load"); await waiting("/bookings/P1").answer({}, 502); has("This program did not load."); not("not found");
  await press("Load it again"); await waiting("/bookings/P1").answer(booking("P1", { eventName: "Rina wedding" })); has("Rina wedding"); not("did not load", "not found");
});
test("Program: one that is gone says so; another program drops the answer of the one before", async () => {
  auto = around; const Both = () => pageOfProgram(useSearchParams().get("p")!); goTo("/x?p=Gone"); await open(<Both />);
  await waiting("/bookings/Gone").answer({}, 404); has("Program not found"); not("did not load");
  await act(async () => goTo("/x?p=A")); not("not found"); const late = waiting("/bookings/A");
  await act(async () => goTo("/x?p=B")); await waiting("/bookings/B").answer(booking("B", { eventName: "Program B" })); await late.answer(booking("A", { eventName: "Program A" })); has("Program B"); not("Program A");
});
test("Program: team or settings that did not load are named and asked again alone", async () => {
  auto = a => (a.path === "/team" || a.path === "/companies/settings" ? undefined : around(a)); await open(pageOfProgram("P1")); await waiting("/bookings/P1").answer(booking("P1"));
  await waiting("/team").answer({}, 500); await waiting("/companies/settings").answer({ message: "NO_ACCESS" }, 403); has("Your team did not load"); not("Your studio settings did not load");
  const n = asks.length; await press("Load it again"); assert.deepEqual(asks.slice(n).map(a => a.path), ["/team"]); await waiting("/team").answer([]); not("did not load");
});

test("Program: an inquiry or a quote is an estimate, not owed; an advance can still be taken", async () => {
  for (const status of ["inquiry", "quote_sent"]) {
    auto = around; goTo("/"); await open(pageOfProgram("P1")); await waiting("/bookings/P1").answer(booking("P1", { status, advanceAmount: "300" }));
    has("Estimate", "৳1,000", "Not booked yet, so nothing is due.", "Estimated profit", "Take the advance to book it"); not("Client due", "৳1,000 due", "to collect");
    assert.equal(button("Payment").disabled, false); await press(/^Record payment$/); has("Not booked yet. A payment confirms the program."); not("Still to pay"); await press("Cancel");
    await act(async () => { ([...document.querySelectorAll('[role="tab"]')].find(e => /^Money/.test(e.textContent ?? "")) as HTMLButtonElement).click(); });
    has("Estimated costs and profit", "Due৳0"); await act(async () => root.unmount()); document.body.innerHTML = "";
  }
  await open(pageOfProgram("P1"));
});
test("Program: a booked one is owed, a cancelled one is not", async () => {
  auto = around; const Both = () => pageOfProgram(useSearchParams().get("p")!); goTo("/x?p=A"); await open(<Both />);
  await waiting("/bookings/A").answer(booking("A", { paidAmount: "400" })); has("Client due", "৳600"); not("Estimate");
  await act(async () => goTo("/x?p=B")); await waiting("/bookings/B").answer(booking("B", { status: "cancelled", paidAmount: "400", profitAmount: "9999" })); has("৳400 kept"); not("Client due", "৳600", "৳9,999", "Estimate"); assert.equal(button("Payment").disabled, true);
});

test("Program: VAT stands apart from income and profit, and the lines add up", async () => {
  auto = around; await open(pageOfProgram("P1"));
  // 1,000 − 100 = 900, + 15% VAT 135 = 1,035; costs 300 + 50; profit 900 − 350 = 550, as the server saved it.
  await waiting("/bookings/P1").answer(booking("P1", { discountAmount: "100", taxAmount: "135", grandTotal: "1035", transportCost: "50", profitAmount: "550", teamBillTotal: "300", costEntries: [{ id: "e", memberId: "m", memberName: "M", totalBill: 300, paidAmount: 0, lines: [] }] }));
  await act(async () => { ([...document.querySelectorAll('[role="tab"]')].find(e => /^Money/.test(e.textContent ?? "")) as HTMLButtonElement).click(); });
  assert.deepEqual(["Price", "Discount", "VAT", "Client pays, with VAT", "VAT, goes to the government", "Income without VAT", "Team pay", "Transport", "Profit · 61%"].map(lineOf), ["৳1,000", "− ৳100", "+ ৳135", "৳1,035", "− ৳135", "৳900", "− ৳300", "− ৳50", "৳550"]);
});

test("Money rule: what is owed by status", () => {
  const b = (status: string, grandTotal: unknown = "1000", paidAmount: unknown = "400") => ({ status, grandTotal, paidAmount });
  assert.deepEqual(["inquiry", "quote_sent", "confirmed", "delivered", "cancelled", "refunded"].map(s => dueOf(b(s))), [0, 0, 600, 600, 0, 0]);
  assert.equal(leftOf(b("inquiry")), 600); assert.equal(dueOf(b("confirmed", "100", "150")), 0); assert.equal(dueOf(b("confirmed", null, null)), 0);
});

// ─── Team pay ────────────────────────────────────────────────────────────────

const YEAR = new Date().getFullYear(), slip = (id: string, year: number, more: object = {}) => ({ id, month: 1, year, baseSalary: "100", programBonus: "0", deductions: "0", netSalary: "100", status: "draft", teamMember: { id: `m${id}`, firstName: id, lastName: null }, ...more });
const slipsOf = (rows: object[], total = rows.length, totalPages = Math.max(1, Math.ceil(total / 100))) => ({ data: rows, total, totalPages });
const choose = (label: string, option: string) => { const el = document.querySelector(`select[aria-label="${label}"]`) as HTMLSelectElement, o = [...el.options].find(x => x.textContent === option); assert.ok(o, `no option ${option}`); return put(el, o.value); };
const people1 = (a: Ask) => (a.path === "/salary/team-members" ? [] : a.path === "/expense-claims/count" ? { pending: 0 } : undefined);

test("Salary: quick year changes end on the last one", async () => {
  auto = people1; await open(<SalaryView />); const now = waiting("/salary", { year: String(YEAR) });
  await choose("Year", String(YEAR - 1)); const last = waiting("/salary", { year: String(YEAR - 1) });
  await choose("Year", String(YEAR - 2)); await waiting("/salary", { year: String(YEAR - 2) }).answer(slipsOf([slip("Oldest", YEAR - 2)])); has("Oldest");
  await last.answer(slipsOf([slip("Last", YEAR - 1)])); await now.answer(slipsOf([slip("Now", YEAR)])); has("Oldest"); not("No salary slips", "Now", "Last");
});

test("Salary: a year is whole or it says so; a page that failed is not a smaller sum", async () => {
  auto = people1; await open(<SalaryView />); const q = { year: String(YEAR) };
  const all = Array.from({ length: 130 }, (_, i) => slip(`S${i}`, YEAR)), page = (n: number) => slipsOf(all.slice((n - 1) * 100, n * 100), 130);
  await waiting("/salary", { ...q, page: "1" }).answer(page(1)); not("৳10,000"); await waiting("/salary", { ...q, page: "2" }).answer({}, 500);
  has(`The salary slips of ${YEAR} did not load`); not("No salary slips", "৳0", "৳10,000");
  await press("Try again"); not("did not load"); await waiting("/salary", { ...q, page: "1" }).answer(page(1)); await waiting("/salary", { ...q, page: "2" }).answer(page(2)); has("Not paid৳13,000", "S129");
});

test("Salary: pages that do not add up (a slip was made meanwhile) are read again", async () => {
  auto = people1; await open(<SalaryView />); const all = Array.from({ length: 101 }, (_, i) => slip(`S${i}`, YEAR));
  await waiting("/salary", { page: "1" }).answer(slipsOf(all.slice(0, 100), 101)); await waiting("/salary", { page: "2" }).answer(slipsOf([all[99]], 101)); // the last of page 1 came twice
  not("৳10,000"); await waiting("/salary", { page: "1" }).answer(slipsOf(all.slice(0, 100), 101)); await waiting("/salary", { page: "2" }).answer(slipsOf([all[100]], 101)); has("৳10,100");
});

test("Salary: a search that is on stays in sight when a smaller month is picked", async () => {
  auto = people1; await open(<SalaryView />);
  await waiting("/salary").answer(slipsOf([...Array.from({ length: 7 }, (_, i) => slip(`Jan${i}`, YEAR)), slip("Mitu", YEAR, { month: 2 })]));
  await put(searchBox(), "Jan3"); has("Jan3"); not("Jan4");
  await choose("Month", "February"); assert.equal((searchBox() as HTMLInputElement).value, "Jan3"); has('No slips match "Jan3"', "1 slip in February"); not("No salary slips");
  await press("Clear the search"); has("Mitu"); assert.equal(searchBox(), null);
});

test("Salary: the team that did not load is named, and a slip of another year is not written over unseen", async () => {
  auto = a => (a.path === "/accounts/options" ? [] : undefined); await open(<SalaryView />); await waiting("/salary").answer(slipsOf([slip("A", YEAR)]));
  await waiting("/salary/team-members").answer({}, 500); has("Your team did not load", "A"); assert.equal(button("New slip").disabled, true);
  await press("Load it again"); await waiting("/salary/team-members").answer([{ id: "mR", firstName: "Rina" }]);
  await press("New slip"); const [who, , yr] = [...document.querySelectorAll("form select, .sp-drawer select")]; await put(who, "mR"); await put(yr, String(YEAR - 1));
  const other = waiting("/salary", { year: String(YEAR - 1) }); await put(document.querySelector('.sp-drawer input[type="number"]'), "500"); await press("Make slip"); has("not known whether there is one already"); assert.equal(asks.some(a => a.method === "POST"), false);
  await other.answer(slipsOf([slip("R", YEAR - 1, { month: new Date().getMonth() + 1, teamMember: { id: "mR", firstName: "Rina" } })])); has("already has a slip"); assert.equal(button("Make slip").disabled, true);
});

const paidItem = (name: string) => ({ id: name, kind: "program", memberId: "m", name, date: "2031-01-02", amount: 70, account: "Cash", note: null, parts: [{ id: "b", number: "P-1", name: "Holud", amount: 70 }] });
const monthAt = (back: number) => { const d = new Date(); return new Date(Date.UTC(d.getFullYear(), d.getMonth() - back, 1)).toISOString().slice(0, 7); };
test("Paid: quick month changes end on the month shown, and never load for ever", async () => {
  await open(<PaidView />); const m0 = waiting("/team/paid", { month: monthAt(0) });
  await press("Month before"); const m1 = waiting("/team/paid", { month: monthAt(1) }); await press("Month before");
  await waiting("/team/paid", { month: monthAt(2) }).answer({ month: monthAt(2), items: [paidItem("Rina")], total: 70 }); has("Rina", "৳70");
  await m0.answer({ month: monthAt(0), items: [paidItem("Now")], total: 1 }); await m1.cut(); has("Rina"); not("Now", "did not load");
  // The server answering for another month is not this month.
  await press("Month before"); await waiting("/team/paid", { month: monthAt(3) }).answer({ month: monthAt(0), items: [], total: 0 }); has("did not load"); not("No payments in");
  await press("Try again"); await waiting("/team/paid", { month: monthAt(3) }).answer({ month: monthAt(3), items: [], total: 0 }); has("No payments in");
});
test("Paid: when the month does not load again after an undo, it says so", async () => {
  auto = a => (a.method === "DELETE" ? {} : undefined); w.confirm = () => true; await open(<PaidView />); await waiting("/team/paid").answer({ month: monthAt(0), items: [paidItem("Rina")], total: 70 });
  await press("Undo payment to Rina"); await tick(5); await waiting("/team/paid").answer({}, 500); has("did not load"); not("Rina৳", "৳70");
});

const owedTo = (id: string, now: number, more: object = {}) => ({ id, name: id, firstName: id, avatarUrl: null, known: true, removed: false, payout: null, now, later: 0, programs: [{ id: "b", number: "P-1", name: "Holud", date: "2031-01-01", now, later: 0 }], salary: [], ...more });
const toPay = (list: ReturnType<typeof owedTo>[]) => ({ people: list, now: list.reduce((n, p) => n + p.now, 0), later: 0, owedPeople: list.length });
test("To pay: after a payment the old amounts are marked old and nobody can be paid twice from them", async () => {
  auto = a => (a.path === "/team/Rina/dues" ? { programs: [{ id: "b", bookingNumber: "P-1", eventName: "Holud", date: "2031-01-01", bill: 500, paid: 0, due: 500, now: 500, later: 0 }], now: 500 } : a.method === "POST" && a.path === "/team/Rina/payments" ? {} : undefined);
  const was = globalThis.fetch; globalThis.fetch = ((u: string, i?: RequestInit) => (u.includes("/accounts/options") ? Promise.resolve(new Response(JSON.stringify([{ id: "w1", name: "Cash box", type: "cash", isDefault: true, balance: 9999 }]))) : was(u, i))) as typeof fetch;
  await open(<ToPayView />); await waiting("/team/to-pay").answer(toPay([owedTo("Rina", 500), owedTo("Mitu", 300)])); has("To pay now৳800");
  await press("Pay Rina"); await tick(20); await act(async () => { (document.querySelector("#pay-form") as HTMLFormElement).dispatchEvent(new w.Event("submit", { bubbles: true, cancelable: true })); }); await tick(20);
  globalThis.fetch = was;
  const again = waiting("/team/to-pay"); has("Getting the newest amounts", "To pay, before"); not("To pay now"); assert.equal(button("Pay Rina").disabled, true);
  await again.cut(); has("The newest amounts did not load"); assert.equal(button("Pay Rina").disabled, true); assert.equal(button("Pay Mitu").disabled, true); not("Everyone is paid");
  await press("Load it again"); await waiting("/team/to-pay").answer(toPay([owedTo("Mitu", 300)])); has("To pay now৳300"); not("Rina", "did not load", "before"); assert.equal(button("Pay Mitu").disabled, false);
});
test("To pay: a failed first load is not \"everyone is paid\"", async () => {
  await open(<ToPayView />); await waiting("/team/to-pay").answer({}, 500); has("What you owe your team did not load"); not("Everyone is paid", "৳0");
  await press("Try again"); not("did not load"); await waiting("/team/to-pay").answer(toPay([])); has("Everyone is paid");
});

// ─── Team ────────────────────────────────────────────────────────────────────

const mate = (id: string, more: object = {}) => ({ id, memberId: `ID-${id}`, firstName: id, lastName: null, memberRoles: ["photographer"], isActive: true, roleRates: [{ roleId: "photographer", rate: 700, rateType: "per_shift" }], createdAt: "2031-01-01", ...more });
const teamRest = (a: Ask) => (a.path === "/expense-claims/count" ? { pending: 0 } : a.path === "/my-work/me" ? { on: false, wasOn: false, payTo: "me", memberRoles: [], roleLevels: {}, showOnWebsite: false } : undefined);

test("Team: the team, what is owed, roles and settings each stand for themselves", async () => {
  auto = teamRest; await open(<Team />); not("0 active", "No team members yet");
  await waiting("/companies/settings").answer({}, 500); await waiting("/team/owed").cut(); await waiting("/team/custom-roles").answer(["Editor boss"]);
  await waiting("/team").answer([mate("Rina", { memberRoles: ["Editor boss"] }), mate("Mitu")]); // not held back by the ones that failed
  has("Rina", "Mitu", "2 active", "What you owe your team did not load", "Your pay settings did not load"); not("to pay", "৳700");
  const n = asks.length; await act(async () => { ([...document.querySelectorAll("button")].filter(b => b.textContent === "Load it again")[0]).click(); });
  assert.deepEqual(asks.slice(n).map(a => a.path), ["/team/owed"]); await waiting("/team/owed").answer({ Rina: 450 }); has("৳450 to pay"); not("What you owe");
  await press("Load it again"); await waiting("/companies/settings").answer({ teamPay: { mode: "per_shift" } }); has("৳700"); not("did not load");
});
test("Team: a failed team is not an empty one", async () => {
  auto = a => (a.path === "/team" ? undefined : a.path.startsWith("/team/") || a.path === "/companies/settings" ? (a.path === "/team/custom-roles" ? [] : {}) : teamRest(a));
  await open(<Team />); await waiting("/team").answer({}, 503); has("Your team did not load."); not("No team members yet", "0 total");
  await press("Load it again"); await waiting("/team").answer([mate("Rina")]); has("Rina"); not("did not load");
});

const memberData = (id: string, more: object = {}, notes = "") => ({ member: { ...mate(id), email: "", adminNotes: notes, ...more }, stats: { totalPrograms: 1, lifetimeEarned: 500, totalPaid: 200, pendingAmount: 300, programsOwed: 300 }, programs: [], salarySlips: [], upcoming: [] });
const memberAt = (id: string) => <MemberPage params={Object.assign(Promise.resolve({ id }), { status: "fulfilled", value: { id } }) as Promise<{ id: string }>} />;
const memberRest = (a: Ask) => (a.path.startsWith("/referrers/") ? { clients: 0, programs: 0 } : a.path === "/team/custom-roles" ? [] : a.path === "/companies/settings" ? { workTypes: [] } : a.path.endsWith("/payments") && a.method === "GET" ? [] : teamRest(a));
const noteBox = () => document.querySelector('textarea[aria-label="Private notes"]') as HTMLTextAreaElement;
const noteSaves = () => asks.filter(a => a.method === "PATCH" && a.path.endsWith("/admin-notes"));

test("Team member: offline or a server error is not \"not found\"; a retry that works shows them; the payments say when they fail", async () => {
  auto = a => (a.path.endsWith("/payments") ? undefined : memberRest(a)); await open(memberAt("Rina")); await waiting("/team/Rina/profile").cut(); has("This team member did not load."); not("not found");
  await press("Load it again"); await waiting("/team/Rina/profile").answer({}, 500); has("did not load"); not("not found");
  await waiting("/team/Rina/payments").answer({}, 500);
  await press("Load it again"); await waiting("/team/Rina/profile").answer(memberData("Rina")); has("Due to Rina", "৳300", "Their payments did not load.");
  await act(async () => { ([...document.querySelectorAll('[role="tab"]')].find(e => /^Payments/.test(e.textContent ?? "")) as HTMLButtonElement).click(); }); not("No payments yet");
  await press("Load it again"); await waiting("/team/Rina/payments").answer([]); has("No payments yet");
});
test("Team member: gone is gone, no access is no access", async () => {
  auto = memberRest; const Both = () => memberAt(useSearchParams().get("m")!); goTo("/x?m=Gone"); await open(<Both />); await waiting("/team/Gone/profile").answer({}, 404); has("Team member not found");
  await act(async () => goTo("/x?m=Shut")); not("not found"); await waiting("/team/Shut/profile").answer({ message: "NO_ACCESS" }, 403); has("You can't open this page"); not("not found");
});

test("Member note: saved one after the other, newest last; \"Saved\" only when the server has it", async () => {
  auto = memberRest; await open(memberAt("N1")); await waiting("/team/N1/profile").answer(memberData("N1", {}, "Old note")); assert.equal(noteBox().value, "Old note");
  await put(noteBox(), "one"); has("Not saved yet"); await tick(1050); assert.deepEqual(noteSaves().map(a => a.body), [{ notes: "one" }]);
  await put(noteBox(), "one two"); await tick(1050); assert.equal(noteSaves().length, 1); // the first is still on its way
  await noteSaves()[0].answer({}); assert.deepEqual(noteSaves().map(a => a.body), [{ notes: "one" }, { notes: "one two" }]); not("Saved");
  await noteSaves()[1].answer({}); has("Saved"); assert.equal(noteBox().value, "one two");
});
test("Member note: leaving the page at once still saves it; what failed waits there, closing the tab asks", async () => {
  auto = memberRest; const Both = () => { const m = useSearchParams().get("m"); return m ? memberAt(m) : <p>Elsewhere</p>; };
  const closing = () => { const e = new w.Event("beforeunload", { cancelable: true }); w.dispatchEvent(e); return e.defaultPrevented; };
  goTo("/x?m=N2"); await open(<Both />); await waiting("/team/N2/profile").answer(memberData("N2", {}, "Old")); assert.equal(closing(), false);
  await put(noteBox(), "typed and left"); assert.equal(closing(), true); await act(async () => goTo("/x")); has("Elsewhere");
  assert.deepEqual(noteSaves().map(a => a.body), [{ notes: "typed and left" }]); await noteSaves()[0].cut(); assert.equal(closing(), true);
  // Back again, with the server still on the old text: what was typed is there, and can be sent again.
  await act(async () => goTo("/x?m=N2")); await waiting("/team/N2/profile").answer(memberData("N2", {}, "Old")); assert.equal(noteBox().value, "typed and left"); has("Not saved");
  await press("Try again"); await noteSaves()[1].answer({}); has("Saved"); assert.equal(closing(), false);
  await act(async () => goTo("/x")); await act(async () => goTo("/x?m=N2")); await waiting("/team/N2/profile").answer(memberData("N2", {}, "typed and left")); assert.equal(noteBox().value, "typed and left"); assert.equal(noteSaves().length, 2);
});
test("Member note: one person's note never goes to another", async () => {
  auto = memberRest; const Both = () => memberAt(useSearchParams().get("m")!); goTo("/x?m=N3"); await open(<Both />); await waiting("/team/N3/profile").answer(memberData("N3"));
  await put(noteBox(), "about N3"); await act(async () => goTo("/x?m=N4")); await waiting("/team/N4/profile").answer(memberData("N4", {}, "N4 note")); assert.equal(noteBox().value, "N4 note");
  assert.deepEqual(noteSaves().map(a => a.path), ["/team/N3/admin-notes"]); await noteSaves()[0].answer({}); assert.equal(noteBox().value, "N4 note");
});

// ─── Equipment ───────────────────────────────────────────────────────

const unit = (id: string, more: object = {}) => ({ key: `studio:${id}`, ownerId: "studio", ownerName: "Studio", itemId: id, name: `Camera ${id}`, kind: "camera", state: "ok", lend: false, inside: "Two batteries", rents: null,
  brand: null, model: null, serialNumber: null, purchaseDate: "2030-02-03T00:00:00.000Z", purchasePrice: 45000.5, currentValue: 30000, timesOut: 0, programs: 0, outToday: false, next: null, last: null, ...more });
const register = (units: object[], more: object = {}) => ({ today: "2031-01-05", kinds: [{ id: "camera", name: "Camera", total: units.length, studio: units.length, members: 0 }], units, owners: [{ id: "studio", name: "Studio" }], attention: [], ...more });
const shifts = [{ id: "s1", name: "Day", start: "10:00", end: "16:00" }, { id: "s2", name: "Night", start: "18:00", end: "23:00" }];
const board = (date: string, free: string, more: object = {}) => ({ date, today: "2031-01-05", people: [{ role: "photographer", total: 1, working: [], off: [], free: [{ id: "x", name: free }] }], gear: [], clashes: [], programs: [], shifts, ...more });
const past = (n: number, more: object = {}) => ({ rent: 0, programs: n, users: [{ name: "Made Up", times: n }], rows: Array.from({ length: n }, (_, i) => ({ date: "2030-01-01", bookingId: `b${i}`, number: `PRG-${i}`, name: `Wedding ${i}.`, day: "", shift: "Day", start: null, end: null, usedBy: "Made Up" })), ...more });
const change = (method: string) => { const a = asks.filter(x => !x.done && x.method === method).pop(); assert.ok(a, `no ${method} is waiting`); return a; };
const changes = (method: string) => asks.filter(x => x.method === method).length;
const gearBox = (label: string) => { const l = [...document.querySelectorAll("label")].find(x => (x.textContent ?? "").replace(" *", "").trim() === label); assert.ok(l, `no field ${label}`); return document.getElementById(l.htmlFor) as HTMLInputElement; };
/** All gear, with one camera open. */
async function openGear(u: object = unit("a"), rows: object = past(0)) {
  await open(<Equipment />); await waiting("/equipment/board").answer(board("2031-01-05", "Today person")); await waiting("/equipment/register").answer(register([u]));
  await press(/^All gear/); await press(/^Camera aCamera/); await waiting("/equipment/history").answer(rows);
}

test("Equipment: quick day changes end on the last one; the old day is never under the new date", async () => {
  await open(<Equipment />); await waiting("/equipment/register").answer(register([unit("a")]));
  await waiting("/equipment/board").answer(board("2031-01-05", "Sunday person")); has("Sunday person", "Sunday, 5 January 2031");
  await press("The day after"); const six = waiting("/equipment/board", { date: "2031-01-06" }); not("Sunday person"); has("Monday, 6 January 2031");
  await press("The day after"); await waiting("/equipment/board", { date: "2031-01-07" }).answer(board("2031-01-07", "Tuesday person"));
  await six.answer(board("2031-01-06", "Monday person")); has("Tuesday person", "7 January 2031"); not("Monday person");
});

test("Equipment: quick shift changes end on the last one", async () => {
  await open(<Equipment />); await waiting("/equipment/register").answer(register([])); await waiting("/equipment/board").answer(board("2031-01-05", "Any time person"));
  await press(/^Day/); const day = waiting("/equipment/board", { label: "Day", start: "10:00", end: "16:00" }); not("Any time person");
  await press(/^Night/); await waiting("/equipment/board", { label: "Night", start: "18:00" }).answer(board("2031-01-05", "Night person"));
  await day.answer(board("2031-01-05", "Day person")); has("Night person"); not("Day person");
});

test("Equipment: a day that did not load says so, can be tried again or left; another day's answer is not taken", async () => {
  await open(<Equipment />); await waiting("/equipment/register").answer(register([])); await waiting("/equipment/board").answer(board("2031-01-05", "Sunday person"));
  await press("The day after"); await waiting("/equipment/board", { date: "2031-01-06" }).answer({ message: "x" }, 500); has("free on Monday, 6 January 2031 did not load"); not("Sunday person", "People free");
  await press("Load it again"); await waiting("/equipment/board", { date: "2031-01-06" }).cut(); has("did not load");
  await press("Load it again"); await waiting("/equipment/board", { date: "2031-01-06" }).answer(board("2031-01-05", "Wrong day person")); has("did not load"); not("Wrong day person");
  await press("The day before"); await waiting("/equipment/board", { date: "2031-01-05" }).answer(board("2031-01-05", "Back again")); has("Back again"); not("did not load");
});

test("Equipment: a gear list that did not load is not loading for ever, and not empty", async () => {
  await open(<Equipment />); await waiting("/equipment/board").answer(board("2031-01-05", "A person")); await waiting("/equipment/register").answer({}, 500);
  has("Your gear list did not load, so shifts that need a change are not shown."); await press(/^All gear/); has("Your gear did not load."); not("No gear in the list yet");
  await press("Load it again"); await waiting("/equipment/register").answer(register([unit("a")])); has("Camera a"); not("did not load");
});

test("Equipment: after a change the list is asked for again; if that fails the old list is not shown as current", async () => {
  await openGear(); await put(gearBox("Name"), "Camera new"); await press("Save"); await change("PATCH").answer({}); has("Getting the newest list");
  await waiting("/equipment/register").cut(); has("Your gear did not load."); not("Camera a");
  await press("Load it again"); await waiting("/equipment/register").answer(register([unit("a", { name: "Camera new" })])); has("Camera new");
});

test("Equipment: a history that did not load says so and can be tried again; every time it went out can be seen", async () => {
  await openGear(unit("a"), { message: "x" }); has("Where it went did not load."); not("Not used on a program yet. It shows");
  await press("Load it again"); await waiting("/equipment/history", { key: "studio:a" }).cut(); has("Where it went did not load.");
  await press("Load it again"); await waiting("/equipment/history").answer(past(95)); has("95 times on 95 programs", "Wedding 39.", "40 of 95"); not("Wedding 40.");
  await press("Show more"); has("Wedding 79.", "80 of 95"); await press("Show more"); has("Wedding 94."); not("Show more");
});

test("Equipment: the bought date can be taken away; what is not touched is sent as it was", async () => {
  await openGear(); await press(/^Purchase details/); assert.equal(gearBox("Bought on").value, "2030-02-03");
  await press("Clear date"); assert.equal(gearBox("Bought on").value, ""); await press("Save");
  const b = change("PATCH").body as Record<string, unknown>; assert.deepEqual([b.purchaseDate, b.purchasePrice, b.currentValue], [null, 45000.5, 30000]);
});

test("Equipment: a price that is not a number is not saved and clears nothing; an emptied one is cleared", async () => {
  for (const [t, v] of [["", null], ["45000", 45000], ["45,000.50", 45000.5], ["1,25,000", 125000], ["৪৫,০০০", 45000], ["0", 0], ["1.2.3", undefined], ["1.234", undefined], ["12,5", undefined], [".", undefined], ["-5", undefined], ["abc", undefined], ["1e5", undefined], ["99999999999", undefined]] as const) assert.equal(readPrice(t), v, t);
  await openGear(); await press(/^Purchase details/);
  await put(gearBox("Price paid"), "1.2.3"); await press("Save"); has("The price paid is not a number."); assert.equal(changes("PATCH"), 0);
  // Also when the purchase details were closed again: they open, so the mistake can be seen.
  await press(/^Purchase details/); await press("Save"); assert.equal(gearBox("Price paid").value, "1.2.3"); assert.equal(changes("PATCH"), 0);
  await put(gearBox("Price paid"), ""); await put(gearBox("Worth now"), "12,5"); await press("Save"); has("Worth now is not a number."); assert.equal(changes("PATCH"), 0);
  await put(gearBox("Worth now"), "29,500.25"); await press("Save"); const b = change("PATCH").body as Record<string, unknown>; assert.deepEqual([b.purchasePrice, b.currentValue], [null, 29500.25]);
});

test("Equipment: no internet while saving keeps what was written; a second press sends nothing twice", async () => {
  await openGear(); await put(gearBox("Name"), "Renamed"); await press("Save"); await press("Save"); assert.equal(changes("PATCH"), 1);
  assert.ok((button("Cancel") as HTMLButtonElement).disabled); await press("Close"); assert.equal(gearBox("Name").value, "Renamed");
  await change("PATCH").cut(); has("No answer came, so it may not be saved."); assert.equal(gearBox("Name").value, "Renamed");
  await press("Save"); await change("PATCH").answer({ message: "Made-up reason" }, 400); has("Made-up reason"); assert.equal(gearBox("Name").value, "Renamed");
  await press("Save"); await change("PATCH").answer({}); not("Made-up reason"); assert.equal(document.querySelector('[role="dialog"]'), null);
});

test("Equipment: an add that got no answer is looked for before it is added again", async () => {
  const add = async () => { await press(/^Add studio gear/); await put(gearBox("Name"), "Camera a"); await press("Add gear"); await change("POST").cut(); has("may not be saved"); await press("Add gear"); };
  await open(<Equipment />); await waiting("/equipment/board").answer(board("2031-01-05", "P")); await waiting("/equipment/register").answer(register([unit("a")]));
  // It was saved after all: one with this name that was not there before.
  await add(); await waiting("/equipment/register").answer(register([unit("a"), unit("b", { name: "Camera a" })])); assert.equal(changes("POST"), 1); assert.equal(document.querySelector('[role="dialog"]'), null);
  await waiting("/equipment/register").answer(register([unit("a"), unit("b", { name: "Camera a" })]));
  // It was not: then it is sent again.
  await add(); await waiting("/equipment/register").answer(register([unit("a"), unit("b", { name: "Camera a" })])); await tick(5); assert.equal(changes("POST"), 3); await change("POST").answer({});
});

test("Equipment: removing without internet says so, and gear that is gone already counts as removed", async () => {
  w.confirm = () => true; await openGear(); const yes = async () => { await press("Remove this gear"); await tick(5); };
  await yes(); await press("Save"); assert.equal(changes("PATCH"), 0); await change("DELETE").cut(); has("may not be removed"); assert.equal(gearBox("Name").value, "Camera a");
  await yes(); await change("DELETE").answer({ message: "Not Found" }, 404); assert.equal(document.querySelector('[role="dialog"]'), null);
});

test("Equipment: the chosen day and shift stay after gear is changed, and on the other tab", async () => {
  await open(<Equipment />); await waiting("/equipment/register").answer(register([unit("a")])); await waiting("/equipment/board").answer(board("2031-01-05", "P"));
  await press("The day after"); await waiting("/equipment/board", { date: "2031-01-06" }).answer(board("2031-01-06", "P")); await press(/^Night/);
  await waiting("/equipment/board", { date: "2031-01-06", label: "Night" }).answer(board("2031-01-06", "Night person"));
  await press(/^Add studio gear/); await put(gearBox("Name"), "Camera b"); await press("Add gear"); await change("POST").answer({});
  has("Night person", "Getting what is free now"); await waiting("/equipment/board", { date: "2031-01-06", label: "Night", start: "18:00" }).answer(board("2031-01-06", "Newest person")); has("Newest person", "Monday, 6 January 2031");
  await press(/^All gear/); await press(/^Free on a date/); await waiting("/equipment/board", { date: "2031-01-06", label: "Night" }).answer(board("2031-01-06", "Newest person")); has("Newest person");
});

// ─── My work ─────────────────────────────────────────────────────────

const job = (id: string, status: string, more: object = {}) => ({ id, role: "video_editor", status, due: null, finishedAt: status === "delivered" ? "2031-01-01T00:00:00Z" : null, items: [`Film ${id}.`], start: { open: true, from: null }, bookingId: `b${id}`, program: `Wedding ${id}`, number: "P", programStatus: "editing", ...more });
const workOf = (ready: number, more: object = {}) => ({ on: true, wasOn: true, payTo: "me", memberRoles: ["photographer"], roleLevels: {}, showOnWebsite: false, monthly: 0, name: "Made", avatarUrl: null, today: "2031-01-05", shoots: { coming: [], past: [], pastTotal: 0 }, editing: [],
  money: { ready, later: 0, takenThisMonth: 0, rows: [], taken: [{ id: "t1", date: "2031-01-02", amount: 300, account: "Cash", parts: [] }] }, setup: [], roleRates: [], daysOff: [], workTypes: {}, ...more });
const settingsOf = (more: object = {}) => ({ workTypes: [{ id: "w1", name: "Made-up type" }], studioRates: [], teamPay: { mode: "per_program" }, ...more });
const off = (name: string | RegExp) => (button(name) as HTMLButtonElement).disabled;

test("My work: what did not load is not no work; an answer with parts missing is not taken", async () => {
  await open(<MyWork />); await waiting("/my-work").answer({}, 500); has("Couldn't load your work"); not("Do you also shoot or edit?");
  await press("Try again"); await waiting("/my-work").answer({ on: true, wasOn: true }); has("Couldn't load your work");
  await press("Try again"); await waiting("/my-work").answer(workOf(700)); has("৳700");
});

test("My work: after a change only the newest answer counts; until it is here nothing is taken or undone", async () => {
  w.confirm = () => true; goTo("/my-work?tab=money"); await open(<MyWork />); await waiting("/my-work").answer(workOf(700)); await press(/^My money/); assert.ok(!off("Take my pay"));
  await press(/^Undo the payment/); await tick(5); await change("DELETE").answer({}); has("Getting your newest work and pay"); assert.ok(off("Take my pay") && off(/^Undo the payment/));
  await waiting("/my-work").cut(); has("Your newest work and pay did not load."); assert.ok(off("Take my pay") && off(/^Undo the payment/));
  await press("Load it again"); const slow = waiting("/my-work"); assert.ok(off("Take my pay"));
  await slow.answer(workOf(1000)); has("৳1,000"); not("did not load"); assert.ok(!off("Take my pay"));
});

test("My work: an undo that got no answer is not called failed; the newest state is read", async () => {
  w.confirm = () => true; goTo("/my-work?tab=money"); await open(<MyWork />); await waiting("/my-work").answer(workOf(700)); await press(/^My money/);
  await press(/^Undo the payment/); await tick(5); await change("DELETE").cut(); assert.ok(off(/^Undo the payment/));
  const d = workOf(1000); await waiting("/my-work").answer({ ...d, money: { ...d.money, taken: [] } }); has("৳1,000"); not("What you took");
});

test("My work: an old open job is there beside 400 finished ones, and every finished one can be reached", async () => {
  const done = (p: number) => ({ rows: Array.from({ length: p === 14 ? 10 : 30 }, (_, i) => job(`d${(p - 1) * 30 + i}`, "delivered")), total: 400, page: p, pages: 14 });
  goTo("/my-work?tab=editing"); await open(<MyWork />); await waiting("/my-work").answer(workOf(0, { editing: [job("old", "revision_requested"), ...done(1).rows], editingDone: 400 })); await press(/^Editing/);
  has("Film old.", "Mark done"); await waiting("/my-work/editing/done", { page: "1" }).answer(done(1)); has("Film d0.", "Show more (30 of 400)");
  await press(/^Show more/); await waiting("/my-work/editing/done", { page: "2" }).cut(); has("The older ones did not load.", "Film d0.", "Film old.");
  for (let p = 2; p <= 14; p++) { await press(p === 2 ? "Load it again" : /^Show more/); await waiting("/my-work/editing/done", { page: String(p) }).answer(done(p)); }
  has("Film d399.", "Film old."); not("Show more");
});

test("My work: finished editing that did not load says so; the open jobs stay", async () => {
  goTo("/my-work?tab=editing"); await open(<MyWork />); await waiting("/my-work").answer(workOf(0, { editing: [job("a", "assigned")] })); await press(/^Editing/);
  await waiting("/my-work/editing/done").answer({}, 500); has("The editing you finished did not load.", "Film a."); await press("Load it again"); await waiting("/my-work/editing/done").answer({ rows: [], total: 0, pages: 1 }); not("did not load");
});

test("My work setup: prices wait for the studio's pay settings; trying again keeps them", async () => {
  goTo("/my-work?tab=setup"); await open(<MyWork />); await waiting("/my-work").answer(workOf(0, { roleRates: [{ roleId: "photographer", rate: 4000, rateType: "per_shift" }] })); await press(/^Setup/);
  const prices = () => act(async () => { const b = [...document.querySelectorAll('section[aria-label="Your prices"] button')][0] as HTMLButtonElement; assert.ok(!b.disabled); b.click(); });
  await prices(); assert.ok(off("Save")); not("did not load"); await waiting("/companies/settings").answer({ workTypes: [] }); has("so prices can't be changed yet."); assert.ok(off("Save"));
  await press("Load it again"); await waiting("/companies/settings").answer(settingsOf()); not("did not load"); const box = [...document.querySelectorAll<HTMLInputElement>('[role="dialog"] input')].find(x => x.value === "4000"); assert.ok(box, "the saved price is there");
  await put(box, "4500"); await press("Save"); assert.ok(JSON.stringify(change("PATCH").body).includes("4500"));
});

const openJoin = async (form: object = {}) => {
  await open(<MyWork />); await waiting("/my-work").answer({ on: false, wasOn: false, payTo: "me", memberRoles: [], roleLevels: {}, showOnWebsite: false });
  await press("Add me to the team"); await waiting("/my-work/form").answer({ on: false, wasOn: false, payTo: "me", memberRoles: [], roleLevels: {}, showOnWebsite: false, lastRoles: ["photographer"], roleRates: [], setup: [], ...form });
  await waiting("/profile").answer({ firstName: "Made", lastName: "Up", email: "a@b.test" });
};
const inDrawer = (name: string | RegExp) => act(async () => { const b = [...document.querySelector('[role="dialog"]')!.querySelectorAll("button")].find(x => (typeof name === "string" ? (x.textContent ?? "").trim() === name : name.test((x.textContent ?? "").trim()))); assert.ok(b, `no ${name} in the window`); b.click(); });
const nameBox = () => document.querySelector('input[aria-label="First name"]') as HTMLInputElement;

test("Joining the team: without the pay settings or the studio's own kinds of work nothing is saved, and what was written stays", async () => {
  await openJoin(); await put(nameBox(), "Renamed"); await waiting("/team/custom-roles").answer({}, 500); await waiting("/companies/settings").cut();
  has("Your studio's other kinds of work did not load."); await inDrawer("Add me to the team"); assert.equal(changes("PATCH") + changes("POST"), 0);
  await inDrawer("Load it again"); await waiting("/team/custom-roles").answer(["Made-up role"]); has("Made-up role"); assert.equal(nameBox().value, "Renamed");
  await inDrawer("Add me to the team"); assert.equal(changes("PATCH") + changes("POST"), 0); has("Your studio's pay settings did not load, so prices can't be changed yet.");
  await inDrawer("Load it again"); await waiting("/companies/settings").answer(settingsOf({ teamPay: {} })); has("so prices can't be changed yet");
  await inDrawer("Load it again"); await waiting("/companies/settings").answer(settingsOf()); not("did not load"); await inDrawer("Who"); assert.equal(nameBox().value, "Renamed");
  await inDrawer("Add me to the team"); assert.deepEqual(change("PATCH").body, { firstName: "Renamed" });
});

test("Joining the team: details that did not load can be asked for again", async () => {
  await open(<MyWork />); await waiting("/my-work").answer({ on: false, wasOn: false, payTo: "me", memberRoles: [], roleLevels: {}, showOnWebsite: false });
  await press("Add me to the team"); await waiting("/profile").cut(); has("Your details did not load."); await inDrawer("Load it again");
  await waiting("/profile").answer({ firstName: "Made" }); await waiting("/my-work/form").answer({ on: false, payTo: "me", memberRoles: [], lastRoles: [], roleRates: [], setup: [] }); assert.equal(nameBox().value, "Made");
});

// ─── Member panel ────────────────────────────────────────────────────

const mine = (name: string) => ({ id: name, bookingNumber: "P-1", eventName: name, status: "confirmed", client: { id: "c", firstName: "Rina" } });
const edit = (name: string) => ({ id: name, role: "video_editor", status: "assigned", booking: { id: "b", bookingNumber: "P", eventName: name, client: { firstName: "Rina" } } });
const listed = (rows: object[], counts: object, pages = 1, total = rows.length) => ({ data: rows, meta: { total, totalPages: pages, statusCounts: counts } });

for (const [what, Page, path, row, first, second, states] of [
  ["My programs", MyPrograms, "/member/programs", mine, /^Confirmed/, /^Editing/, ["confirmed,advance_received", "editing"]],
  ["My editing", MyEditing, "/member/editing", edit, /^Assigned/, /^In progress/, ["assigned", "in_progress"]],
] as const) test(`${what}: the newest filter and page win; counts come with the list; a failed page is not an empty one`, async () => {
  const counts = { confirmed: 20, editing: 3, assigned: 20, in_progress: 3 };
  await open(<Page />); await waiting(path).answer(listed([row("All one")], counts, 2, 23)); has("All one", "20", "3"); assert.equal(asks.filter(a => a.path === "/member/dashboard").length, 0);
  await press("Next"); const two = waiting(path, { page: "2" }); not("All one"); await press(first); const one = waiting(path, { status: states[0], page: "1" }); await press(second);
  await waiting(path, { status: states[1], page: "1" }).answer(listed([row("Right row")], counts, 1, 3)); await one.answer(listed([row("Old filter")], counts)); await two.answer(listed([row("Old page")], counts));
  has("Right row"); not("Old filter", "Old page");
  await press("All"); await waiting(path).answer({}, 500); has("Couldn't load"); not("Right row", "shows up here"); await press("Try again"); await waiting(path).answer({ data: [], meta: { total: 0 } }); has("Couldn't load");
  await press("Try again"); await waiting(path).answer(listed([row("Back")], counts, 2, 23)); await press("Next"); await waiting(path, { page: "2" }).answer(listed([], counts, 1, 9)); await waiting(path, { page: "1" }).answer(listed([row("Last page there is")], counts, 1, 9)); has("Last page there is");
});

const dashOf = { total: 4, upcoming: 2, statusCounts: { confirmed: 4 }, recentUpcoming: [] }, earnOf = { stats: { totalEarned: 900, pendingAmount: 300, thisMonthEarned: 100, totalPaid: 600 } };
const homeOf = (todos: object[] = []) => ({ todos, editing: { active: 0, notStarted: 0, inProgress: 0, waiting: 0, changes: 0, approved: 0, nextDeadline: null }, messages: { unread: 0, last: null } });
const weekOf = { today: "2031-01-05", days: Array.from({ length: 7 }, (_, i) => ({ date: `2031-01-${String(5 + i).padStart(2, "0")}`, off: null, items: [] })) };

test("Member dashboard: every part fails and comes back on its own, and a failed one never reads as no work", async () => {
  const parts: [string, string, unknown][] = [
    ["/member/dashboard", "Your programs did not load.", dashOf], ["/member/earnings", "Your pay did not load.", earnOf], ["/member/week", "Your week did not load", weekOf],
    ["/member/home", "what to do now and your studio messages did not load", homeOf()], ["/member/home/raw", "Your raw files could not be checked", { todos: [], unknown: 0 }], ["/member/claims", "Your costs did not load", { rows: [], total: 0 }],
  ];
  for (const [path, says, good] of parts) {
    asks = []; await open(<MyDashboard />); await waiting("/member/prefs").answer({ daysOff: [] });
    for (const [p, , g] of parts) if (p !== path) await waiting(p).answer(g);
    await waiting(path).answer({}, 500); has(says); for (const [p, s] of parts) if (p !== path) not(s);
    if (path === "/member/dashboard") { not("No programs coming up.", "All programs"); has("My week", "Still to get"); } if (path === "/member/week") not("No work — you"); if (path === "/member/earnings") not("Still to get");
    await press("Load it again"); assert.equal(asks.filter(a => !a.done).length, 1); await waiting(path).answer(good); not(says); has("My week", "Still to get", "No programs coming up.");
    await act(async () => root.unmount()); document.body.innerHTML = "";
  }
  await open(<MyDashboard />);
});

test("Member dashboard: the parts that are there show while others are on their way; raw files nobody could check are said", async () => {
  await open(<MyDashboard />); await waiting("/member/earnings").answer(earnOf); has("Still to get", "Checking what you have to do"); not("No programs coming up.");
  await waiting("/member/home/raw").answer({ todos: [{ id: "b1", program: "Seen", date: "2031-01-01" }], unknown: 2 }); has("Upload your raw files — Seen", "The raw files of 2 programs could not be checked");
});

const card1 = (more: object = {}) => ({ itemId: "g1", name: "Made-up camera", kind: "camera", state: "ok", lend: false, inside: "", rents: {}, coming: [], past: [], timesOut: 0, rentedOut: 0, rent: { total: 0, unpaid: 0, programs: [] }, ...more });
const lent = () => document.querySelector('[role="switch"]')!.getAttribute("aria-checked");
const gearOpen = async () => { await open(<MyGearCards categories={{ g1: "camera" }} reloadKey={0} />); await waiting("/member/gear").answer({ items: [card1()] }); await press(/^Made-up camera/); };

test("My gear: a list that did not load says so, first and later", async () => {
  const Box = () => { const [n, set] = useState(0); return <><button type="button" onClick={() => set(1)}>List changed</button><MyGearCards categories={{}} reloadKey={n} /></>; };
  await open(<Box />); await waiting("/member/gear").cut(); has("Your gear did not load."); await press("Load it again"); await waiting("/member/gear").answer({ items: [card1()] }); has("Made-up camera"); await press(/^Made-up camera/);
  await press("List changed"); await waiting("/member/gear").answer({}, 500); has("The newest list did not load.", "Made-up camera"); assert.ok(off("In service"));
  await press("Load it again"); await waiting("/member/gear").answer({ items: [card1({ state: "service" })] }); not("did not load"); assert.ok(!off("In service"));
});

test("My gear: a choice shows only once the server confirmed it, as the server has it", async () => {
  await gearOpen(); await press("Can be rented to others"); assert.equal(lent(), "false"); assert.ok(off("In service")); await change("PATCH").answer({ ok: true, gear: { id: "g1", lend: true, state: "service" } }); assert.equal(lent(), "true"); assert.equal(button("In service").getAttribute("aria-pressed"), "true");
  await press("Can be rented to others"); await change("PATCH").answer({ message: "No" }, 400); await waiting("/member/gear").answer({ items: [card1({ lend: true })] }); assert.equal(lent(), "true");
});

test("My gear: no answer: what is saved is read again; when that fails too, it is said and nothing more is changed", async () => {
  await gearOpen(); await press("Can be rented to others"); await change("PATCH").cut(); await waiting("/member/gear").answer({ items: [card1({ lend: true })] }); assert.equal(lent(), "true"); not("not known");
  await press("In service"); await change("PATCH").answer({}, 502); await waiting("/member/gear").answer({ items: [card1({ lend: true })] }); assert.equal(button("In service").getAttribute("aria-pressed"), "false"); not("not known");
  await press("In service"); await change("PATCH").cut(); await waiting("/member/gear").cut(); has("it is not known if the change to Made-up camera was saved"); assert.ok(off("In service"));
  await press("Load it again"); await waiting("/member/gear").answer({ items: [card1({ lend: true, state: "service" })] }); not("not known"); assert.equal(button("In service").getAttribute("aria-pressed"), "true");
});

// ─── Dashboard ───────────────────────────────────────────────────────

const realNow = Date.now;
/** The clock moves on by this much. */
const later = (ms: number) => { const t = Date.now() + ms; Date.now = () => t; };
afterEach(() => { Date.now = realNow; });
const comeBack = () => act(async () => { w.dispatchEvent(new w.Event("focus")); });
const dayOf = (timeZone: string) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const waitLine = (i: number) => ({ id: `w${i}`, type: "payment", title: `Line ${i}.`, body: "Made-up wedding · ৳5,000 due", href: "/programs", level: "normal" });
const homeWith = (more: object = {}, money: object = {}) => ({ date: dayOf("Asia/Dhaka"), timezone: "Asia/Dhaka", currency: "BDT", missing: [], today: [], next: null, days: [], waiting: [], waitingTotal: 0, pipeline: [{ key: "confirmed", label: "Confirmed", count: 3 }], activity: [], upcoming: [],
  money: { monthIn: 7000, monthChange: null, due: 900, dueClients: 2, next30: 0, next30Programs: 0, teamOwed: 300, teamMembers: 1, ...money }, chart: Array.from({ length: 12 }, (_, i) => ({ month: i + 1, total: i * 100 })), newLeads: 0, ...more });
/** A sign-in the device can keep numbers for. */
const signIn = () => localStorage.setItem("access_token", `x.${Buffer.from(JSON.stringify({ sub: "u1", companyId: "c1", sid: "s1" })).toString("base64")}.x`);
const openDash = async (x: object) => { await open(<DashboardHome />); await waiting("/dashboard/home").answer(x); };

test("Dashboard: a first load that failed is said, with a way to try again; nothing reads as zero or done", async () => {
  await open(<DashboardHome />); await waiting("/dashboard/home").answer({}, 500); has("Your dashboard did not load.", "Nothing is known about them now."); not("A free day", "All caught up", "৳0", "Waiting on you"); assert.equal(document.querySelectorAll(".sp-skel").length, 0);
  await press("Load it again"); await waiting("/dashboard/home").answer({ date: "2031-01-05" }); has("did not load"); await press("Load it again"); await waiting("/dashboard/home").answer(homeWith()); has("৳7,000", "All caught up", "nothing is waiting on you"); not("did not load");
});

test("Dashboard: numbers kept from last time are marked; when the newest do not come, it says from when they are", async () => {
  signIn(); await openDash(homeWith()); await act(async () => root.unmount()); document.body.innerHTML = ""; asks = [];
  await open(<DashboardHome />); has("৳7,000", "Getting the newest"); await waiting("/dashboard/home").cut(); has("The newest numbers did not load. What you see is from", "৳7,000");
  await press("Load it again"); await waiting("/dashboard/home").answer(homeWith({}, { monthIn: 8000 })); has("৳8,000"); not("did not load", "৳7,000", "Getting the newest");
  // Kept numbers of another day are not shown at all.
  await act(async () => root.unmount()); document.body.innerHTML = ""; asks = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i)!; if (k.startsWith("sp_dash")) localStorage.setItem(k, localStorage.getItem(k)!.split(dayOf("Asia/Dhaka")).join("2020-01-01")); }
  await open(<DashboardHome />); not("৳8,000");
});

test("Dashboard: coming back asks again, and only the newest answer counts", async () => {
  await openDash(homeWith()); later(31_000); await comeBack(); const slow = waiting("/dashboard/home"); later(31_000); await comeBack(); await waiting("/dashboard/home").answer(homeWith({}, { monthIn: 9000 })); await slow.answer(homeWith({}, { monthIn: 1111 })); has("৳9,000"); not("৳1,111");
});

test("Dashboard: a part that could not be read says so, in its own place, and is never 0", async () => {
  await openDash(homeWith({ missing: ["month", "chart", "due", "team", "activity", "waiting"], chart: null, activity: [{ id: "p-1", kind: "payment", text: "Seen line", at: new Date().toISOString() }] }, { monthIn: null, due: null, dueClients: null, teamOwed: null, teamMembers: null }));
  has("What you received this month did not load.", "Some of these numbers did not load.", "Some reminders could not be checked", "Some of the latest did not load", "Seen line", "Confirmed"); not("৳0 ", "nobody owed", "0 clients", "All caught up", "nothing is waiting"); has("What is waiting on you did not load.");
  await press("Load it again"); await waiting("/dashboard/home").answer(homeWith()); not("did not load", "could not be checked");
});

test("Dashboard: everything that waits can be reached, and the count is the real one", async () => {
  const lines = (n: number) => Array.from({ length: n }, (_, i) => waitLine(i)); await openDash(homeWith({ waiting: lines(40), waitingTotal: 93 })); has("93 open", "93 things", "Line 4.", "Show more (5 of 93)"); not("Line 5.");
  await press(/^Show more/); has("Line 39.", "Show more (40 of 93)"); await press(/^Show more/); has("Line 39.", "Loading"); await waiting("/dashboard/waiting", { limit: "80" }).cut(); has("The rest of the list did not load.", "Line 39.");
  await press("Load it again"); await waiting("/dashboard/waiting", { limit: "80" }).answer({ waiting: lines(80), waitingTotal: 93, missing: [] }); has("Line 79.", "Show more (80 of 93)"); await press(/^Show more/); await waiting("/dashboard/waiting", { limit: "120" }).answer({ waiting: lines(91), waitingTotal: 91, missing: [] });
  has("Line 90.", "91 open"); not("Show more"); assert.equal(document.querySelectorAll("#waiting li").length, 91); await press("Show less"); not("Line 5.");
});

test("Dashboard: two payments that read the same are both there", async () => {
  const a = (id: string) => ({ id, kind: "payment", text: "Rina paid ৳500 (Cash)", at: new Date().toISOString() }); await openDash(homeWith({ activity: [a("p-1"), a("p-2"), a("p-2")] })); assert.equal(text().split("Rina paid ৳500 (Cash)").length - 1, 2);
});

test("Dashboard: amounts are in the studio's currency and can be hidden in every one", async () => {
  currency = "AED"; await openDash(homeWith({ currency: "AED", waiting: [{ ...waitLine(1), body: "Wedding · AED 5,000 still due · program in 3 days" }], waitingTotal: 1 })); has(formatCurrency(7000, "AED"), "AED 5,000 still due"); assert.match(formatCurrency(7000, "AED"), /^AED\s7,000$/); not("৳");
  await press("Hide amounts"); has("AED ••••", "still due · program in 3 days"); not("7,000", "5,000", "900"); assert.ok(![...document.querySelectorAll("[title]")].some(e => /\d{3}/.test(e.getAttribute("title")!)));
  for (const { value: c } of CURRENCY_OPTIONS) for (const t of [formatCurrency(12500.5, c), `${currencySymbol(c)}1,25,000`]) if (!/^[A-Za-z]+\d/.test(t)) assert.ok(!/\d/.test(hideAmounts(`Due ${t} now`)), `${c}: ${hideAmounts(`Due ${t} now`)}`);
  assert.equal(hideAmounts("PRG-1100 · $1.2M due. 3 days, 12 March"), "PRG-1100 · $ •••• due. 3 days, 12 March");
});

test("Dashboard: the day, the month and the days left are the studio's own, not this device's", async () => {
  await openDash(homeWith({ date: "2031-02-28", days: [{ date: "2031-02-28", n: 1 }, { date: "2031-03-01", n: 0 }], upcoming: [{ id: "b", name: "Made-up wedding", date: "2031-03-01", client: "Rina" }] }));
  has("Friday 28 February", "Received in February", "Tomorrow"); assert.ok([...document.querySelectorAll("a")].some(a => a.getAttribute("aria-label") === "Fri 28 Feb, 1 program")); assert.equal([...document.querySelectorAll('[role="img"] .font-semibold')].map(e => e.textContent).join(), "F");
});

const checked = (date: string, more: object = {}) => ({ today: "2031-01-05", dates: [{ date, programs: [], leads: [], leadCount: 0, shifts: [], views: { "": { roles: [], gear: [] } }, ...more }] });
const wedding = (name: string) => ({ programs: [{ id: name, name, shifts: [] }] });

test("Date check: each date loads, fails and is tried again on its own; another day's answer is not taken", async () => {
  await open(<DateCheck today="2031-01-05" />); await press(/^Tomorrow/); await press(/^Saturday/); const six = waiting("/dashboard/date-check", { dates: "2031-01-06" }), sat = waiting("/dashboard/date-check", { dates: "2031-01-11" });
  await six.answer({}, 500); await sat.answer(checked("2031-01-11", wedding("Saturday wedding"))); has("What is free on 6 Jan did not load.", "Not known", "Saturday wedding"); not("What is free on 11 Jan");
  await press("Load it again"); assert.equal(asks.filter(a => !a.done).length, 1); await waiting("/dashboard/date-check", { dates: "2031-01-06" }).answer(checked("2031-01-07")); has("What is free on 6 Jan did not load."); await press("Load it again"); await waiting("/dashboard/date-check", { dates: "2031-01-06" }).answer(checked("2031-01-06")); not("did not load", "Not known"); has("Free");
});

test("Date check: taken away and added again, or after coming back, it is asked again; a failed refresh does not leave the old answer", async () => {
  await open(<DateCheck today="2031-01-05" />); await press(/^Tomorrow/); await waiting("/dashboard/date-check").answer(checked("2031-01-06")); has("Nothing booked yet.");
  await press("Remove 6 Jan"); await press(/^Tomorrow/); not("Nothing booked yet."); await waiting("/dashboard/date-check").answer(checked("2031-01-06", wedding("New wedding"))); has("New wedding", "1 booked");
  later(5_000); await comeBack(); const a = waiting("/dashboard/date-check"); later(5_000); await comeBack(); await waiting("/dashboard/date-check").answer(checked("2031-01-06", wedding("Newest wedding"))); await a.answer(checked("2031-01-06")); has("Newest wedding"); not("Nothing booked yet.");
  later(5_000); await comeBack(); await waiting("/dashboard/date-check").cut(); has("What is free on 6 Jan did not load."); not("Newest wedding", "1 booked");
});

test("Date check: every enquiry can be seen, with the real count; quick dates follow the studio's day", async () => {
  await open(<DateCheck today="2031-01-09" />); has("10 Jan", "11 Jan"); await press(/^Friday|^Tomorrow/); const leads = Array.from({ length: 8 }, (_, i) => ({ id: `l${i}`, name: `Asker ${i}.` }));
  await waiting("/dashboard/date-check", { dates: "2031-01-10" }).answer(checked("2031-01-10", { leads, leadCount: 8 })); has("8 enquiries", "Asker 4."); not("Asker 5."); await press("Show all 8 enquiries"); has("Asker 7."); await press("Show fewer enquiries"); not("Asker 5.");
});

test("My own work (manager): each part on its own; a failed one is not nothing or 0", async () => {
  role = "manager"; await open(<MyWorkCard />); has("My next program", "My editing", "Still to get"); not("Nothing", "৳");
  await waiting("/member/dashboard").answer({}, 500); await waiting("/member/home").cut(); await waiting("/member/earnings").answer({ stats: { pendingAmount: 0 } }); assert.equal(text().split("Did not load").length - 1, 2); has("৳0"); not("Nothing coming up", "Nothing waiting", "0 in all");
  await press("Load My next program again"); assert.equal(asks.filter(a => !a.done).length, 1); await waiting("/member/dashboard").answer({ total: 2, recentUpcoming: [{ id: "b", eventName: "Made-up wedding", eventDate: "2031-01-06" }] }); has("Made-up wedding", "Did not load");
  await press("Load My editing again"); await waiting("/member/home").answer({ todos: [] }); has("Nothing waiting"); not("Did not load");
});

test("My own work (manager): no card once all three said there is nothing", async () => {
  role = "manager"; await open(<MyWorkCard />); await waiting("/member/dashboard").answer({ total: 0, recentUpcoming: [] }); await waiting("/member/home").answer({ todos: [] }); has("My own work"); await waiting("/member/earnings").answer({ stats: { pendingAmount: 0 } }); not("My own work");
});

// ─── Lead window: is the studio free ─────────────────────────────────────────

const freeOn = (date: string, more: object = {}) => ({ team: 4, dates: [{ date, programs: [], leads: [], leadCount: 0, busyMembers: 0, offMembers: 0, freeMembers: 4, ...more }] });
const asLead = (dates: string[]) => ({ id: "l1", name: "Rina", phone: "01700000000", email: null, eventType: null, eventDates: dates, venue: null, budget: null, source: null, referredBy: null, notes: null, followUpAt: null, stage: "new", activity: [], createdAt: "2031-01-01T00:00:00Z", updatedAt: "2031-01-01T00:00:00Z", client: { id: "c1", name: "Rina" }, quote: null, booking: null }) as unknown as Lead;
const openLead = (dates: string[]) => open(<LeadDrawer open lead={asLead(dates)} workTypes={[]} onClose={() => {}} onSaved={() => {}} />);
const dayBox = () => [...document.querySelectorAll<HTMLInputElement>('input[type="date"]')].find(x => x.value.startsWith("2031-02"))!;
const again = (date: string) => freeOn(date, { programs: [{ id: "p9", name: "Earlier wedding", number: "PRG-9", sameClient: true }] });

test("Lead window: only the answer for the dates as they are now counts, and the same-client hint goes with them", async () => {
  await openLead(["2031-02-01"]); await tick(360); await waiting("/leads/availability", { dates: "2031-02-01", not: "l1" }).answer(again("2031-02-01"));
  has("1 program already", "already has PRG-9 on these days");
  await put(dayBox(), "2031-02-02"); not("already has PRG-9", "1 program already"); has("Checking your calendar"); await tick(360); const two = waiting("/leads/availability", { dates: "2031-02-02" });
  await put(dayBox(), "2031-02-03"); await tick(360); await waiting("/leads/availability", { dates: "2031-02-03" }).answer(freeOn("2031-02-03", { freeMembers: 2, offMembers: 1 }));
  await two.answer(again("2031-02-02")); has("you're free", "2 of 4 team free · 1 on a day off"); not("PRG-9");
});

test("Lead window: a check that failed says so, clears the hint and can be tried again; every other lead is counted", async () => {
  await openLead(["2031-02-01"]); await tick(360); await waiting("/leads/availability").answer(again("2031-02-01")); has("PRG-9");
  await put(dayBox(), "2031-02-02"); await tick(360); await waiting("/leads/availability", { dates: "2031-02-02" }).answer({}, 500); has("We couldn't check your calendar"); not("PRG-9", "you're free");
  await press("Load it again"); await waiting("/leads/availability", { dates: "2031-02-02" }).cut(); has("We couldn't check your calendar");
  await press("Load it again"); await waiting("/leads/availability", { dates: "2031-02-02" }).answer(freeOn("2031-02-02", { leads: [{ id: "a", name: "A" }], leadCount: 12 })); has("12 other leads also asked"); not("couldn't check");
  await put(dayBox(), ""); not("other leads"); assert.equal(asks.filter(a => !a.done && a.path === "/leads/availability").length, 0);
});

// ─── Photo selection ─────────────────────────────────────────────────────────

const counts = (more: object = {}) => ({ total: 10, ready: 10, failed: 0, working: 0, picked: 3, important: 0, rejected: 0, ...more });
const gallery = (title: string, more: object = {}) => ({ id: "g1", title, status: "open", deadline: null, allowNotes: true, welcome: null, clientNote: null, submittedAt: null, changedAfterSubmitAt: null, takenAt: null, reopenRequestedAt: null, reopenReason: null, createdAt: "2031-01-01", updatedAt: "2031-01-01",
  program: { id: "p1", name: "Holud", number: "PRG-1", date: null }, client: { id: "c1", name: "Rina A", firstName: "Rina", lastName: "A", phone: null, email: null }, albums: [], counts: counts(), photos: [{ id: "f1", n: "a.jpg", a: null, f: null, m: "selected", st: "ready", d: "drive-1" }], ...more });
const card = (title: string) => ({ ...gallery(title), id: title, covers: [] });
const nothingDone = { drive: null, designer: null, share: null, link: null, canAssign: true };
const sideCalls = (a: Ask) => (a.path.endsWith("/uploads/sync") ? { added: 0, removed: 0, chosen: 0 } : a.path === "/companies/settings" ? { features: {} } : undefined);
async function openGallery(g: object | null = gallery("First look")) { auto = sideCalls; setPath({ id: "g1" }); await open(<PhotoPage />); if (g) await waiting("/photo-selection/g1").answer(g); }

test("Photo selection list: a failed refresh is said, and it recovers", async () => {
  auto = sideCalls; await open(<PhotoList />); await waiting("/photo-selection").answer({}, 500); has("did not load"); not("No photo selections yet"); await press("Try again"); await waiting("/photo-selection").answer([card("Holud photos")]); has("Holud photos"); not("did not load");
  later(70_000); await comeBack(); await waiting("/photo-selection").cut(); has("Holud photos", "could not be refreshed"); await press("Load it again"); await waiting("/photo-selection").answer([card("Newer photos")]); has("Newer photos"); not("could not be refreshed", "Holud photos");
});

test("Photo selection page: an error is not a missing gallery, and a missing one is not an error", async () => {
  await openGallery(null); await waiting("/photo-selection/g1").answer({}, 500); has("This selection did not load"); not("is not here");
  await press("Try again"); await waiting("/photo-selection/g1").answer({}, 404); has("is not here"); not("did not load");
});

test("Photo selection page: the newest answer stays, and a failed refresh never looks current", async () => {
  await openGallery(gallery("First look", { activity: { opens: 1, lastOpenAt: "2031-01-02", lastPickAt: null } })); await waiting("/photo-selection/g1/handoff").answer(nothingDone); has("First look");
  await press("Refresh"); await waiting("/photo-selection/g1").answer({}, 503); has("First look", "could not be refreshed"); not("is not here");
  await press("Load it again"); await waiting("/photo-selection/g1").answer(gallery("Newer look")); has("Newer look"); not("could not be refreshed");
});

test("Photo selection page: numbers that do not come are said; an older number never lands on a newer gallery", async () => {
  await openGallery(gallery("Getting ready", { status: "preparing", counts: counts({ ready: 2, working: 8 }) })); has("Getting photos ready 2 / 10"); await tick(3050);
  await waiting("/photo-selection/g1/progress").cut(); has("The newest numbers did not come"); await tick(6050); const p = waiting("/photo-selection/g1/progress");
  await p.answer({ total: 10, ready: 5, failed: 0, working: 5 }); has("Getting photos ready 5 / 10"); not("newest numbers did not come"); await waiting("/photo-selection/g1").answer(gallery("Getting ready", { status: "preparing", counts: counts({ ready: 6, working: 4 }) })); has("6 / 10");
  assert.equal(asks.filter(a => !a.done && a.path.endsWith("/progress")).length, 0);
});

test("Photo selection: sharing tells an unknown link from no link", async () => {
  await openGallery(); await waiting("/photo-selection/g1/handoff").answer(nothingDone); await press("Share link"); await waiting("/photo-selection/g1/handoff").answer({}, 500); has("we don't know if there is a link"); not("Create link");
  await press("Load it again"); await waiting("/photo-selection/g1/handoff").answer({ ...nothingDone, link: { token: "t", url: "https://made.test/s/t" } }); has("https://made.test/s/t"); not("Create link", "we don't know");
});

test("Get the chosen photos: not known is not \"nothing copied\" or \"no link\"", async () => {
  await open(<HandoffPanel g={gallery("G") as unknown as GalleryDetail} />); has("Looking…"); not("Make a family link", "Copy 1 photo", "Give to a designer");
  await waiting("/photo-selection/g1/handoff").answer({}, 500); has("are not known", "Not known if there is a link already."); not("Make a family link", "Copy 1 photo", "Give to a designer");
  await press("Load it again"); await waiting("/photo-selection/g1/handoff").answer({ ...nothingDone, drive: { state: "running", total: 10, done: 4, copied: 4, skipped: 0, failed: 0, folders: [] } }); has("Copying 4 / 10", "Make a family link"); not("not known");
  await tick(2050); await waiting("/photo-selection/g1/handoff").cut(); has("Copying 4 / 10", "we keep trying"); await tick(6050); await waiting("/photo-selection/g1/handoff").answer({ ...nothingDone, drive: { state: "done", total: 10, done: 10, copied: 10, skipped: 0, failed: 0, folders: [] } }); has("10 copied"); not("we keep trying");
});

test("Get the chosen photos: an action without an answer is looked up; the team that did not load is not an empty team", async () => {
  await open(<HandoffPanel g={gallery("G") as unknown as GalleryDetail} />); await waiting("/photo-selection/g1/handoff").answer(nothingDone); await press("Make a family link"); await change("POST").cut();
  await waiting("/photo-selection/g1/handoff").answer({ ...nothingDone, share: { token: "t", url: "https://made.test/g/t" } }); has("https://made.test/g/t"); not("Make a family link");
  await press("Give to a designer"); await waiting("/team").answer({}, 500); has("Your team did not load."); not("No team members yet"); await press("Load it again"); await waiting("/team").answer([{ id: "m1", firstName: "Sohel", memberRoles: ["photo_editor"] }]); has("Sohel");
});

// ─── Music selection ─────────────────────────────────────────────────────────

const mid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
let madeMusic = 0;
const video = (label: string, more: object = {}) => ({ key: label.toLowerCase(), label, kind: "custom", tags: [], src: ["picks"], ...more });
const chosenMusic = (parts: object[], more: object = {}) => ({ status: "open", parts, perPart: 3, songOnce: false, suggestions: [], picks: {}, counts: { total: 0, filled: 0, parts: parts.length, empty: [] }, clientNote: null, submittedAt: null, reopenRequestedAt: null, reopenReason: null, ...more });
const opened = (id: string, sel: object | null) => ({ selection: sel, defaultParts: [], firstSrc: ["picks"], link: null, clientOnly: { id, title: "Rina's music", clientId: "c1" } });
const musicSides = (a: Ask) => (a.path === "/music/tags" ? { events: [], videos: [], moods: [], languages: [] } : a.path.endsWith("/part-preview") ? { folders: [], counts: {}, sources: { allowed: ["picks"], usual: ["picks"], on: ["picks"], counts: {} }, total: 0 } : a.path === "/clients/c1" ? { id: "c1", firstName: "Rina", lastName: null, phone: null, email: "r@b.test" } : undefined);
/** Each test its own selection: what is not saved is remembered for it. */
async function openMusicPage(sel: object | null = chosenMusic([video("Holud"), video("Wedding")])) { const id = mid(++madeMusic); auto = musicSides; await open(<SelectionWorkspace id={id} />); if (sel) await waiting(`/music/booking/${id}`).answer(opened(id, sel)); await tick(5); return id; }
const sentOf = (a: Ask) => a.body as { parts: { key: string; max?: number }[]; songOnce: boolean };
/** The server keeps what was sent. */
const keep = (a: Ask) => a.answer(chosenMusic(sentOf(a).parts, { songOnce: sentOf(a).songOnce }));
const puts = () => asks.filter(a => a.method === "PUT");
const more = () => act(async () => { (document.querySelector('[aria-label="One song more"]') as HTMLButtonElement).click(); });
const said: string[] = []; w.alert = (t: string) => { said.push(t); };

test("Music selection page: not found, no answer and a server error are three things", async () => {
  const id = await openMusicPage(null); await waiting(`/music/booking/${id}`).answer({}, 500); has("This music selection did not load"); not("was not found"); await press("Load it again"); await waiting(`/music/booking/${id}`).cut(); has("did not load");
  await press("Load it again"); await waiting(`/music/booking/${id}`).answer({}, 404); has("was not found"); not("did not load");
});

test("Music selection page: opening saves nothing, one change saves once, and a change taken back saves nothing", async () => {
  await openMusicPage(); await tick(750); assert.equal(puts().length, 0); await more(); has("Saving…"); await tick(720); assert.equal(puts().length, 1); assert.equal(sentOf(puts()[0]).parts[0].max, 4); await keep(puts()[0]); has("All changes saved"); await tick(1600); assert.equal(puts().length, 1);
  await press(/^Use each song only once/); await press(/^Use each song only once/); await tick(750); assert.equal(puts().length, 1); has("All changes saved");
});

test("Music selection page: one save at a time, and the newest state is the last one sent", async () => {
  await openMusicPage(); await more(); await tick(720); const first = puts()[0]; await more(); await more(); await tick(900); assert.equal(puts().length, 1); has("Saving…"); not("All changes saved");
  await keep(first); await tick(5); assert.equal(puts().length, 2); assert.equal(sentOf(puts()[1]).parts[0].max, 6); has("6 songs"); await keep(puts()[1]); has("All changes saved", "6 songs"); assert.equal(puts().length, 2);
});

test("Music selection page: a failed save stays, says why, and is sent again without another change", async () => {
  await openMusicPage(); await more(); await tick(720); await puts()[0].cut(); has("Your last changes are not saved.", "Check the internet", "4 songs"); not("All changes saved"); await press("Save again"); await puts()[1].answer({ message: "Made-up reason" }, 400); has("Made-up reason");
  await act(async () => { w.dispatchEvent(new w.Event("online")); }); assert.equal(puts().length, 3); assert.equal(sentOf(puts()[2]).parts[0].max, 4); await keep(puts()[2]); has("All changes saved"); not("not saved");
});

test("Music selection page: leaving sends the last change at once; what failed is still there on coming back", async () => {
  const id = await openMusicPage(); await more(); const leave = new w.Event("beforeunload", { cancelable: true }); await act(async () => { w.dispatchEvent(leave); }); assert.ok(leave.defaultPrevented); await tick(5); assert.equal(puts().length, 1); await keep(puts()[0]);
  const calm = new w.Event("beforeunload", { cancelable: true }); w.dispatchEvent(calm); assert.ok(!calm.defaultPrevented);
  await more(); await act(async () => root.unmount()); await tick(5); assert.equal(puts().length, 2); assert.equal(sentOf(puts()[1]).parts[0].max, 5); said.length = 0; await puts()[1].answer({}, 503); assert.match(said.join(), /Rina's music.*not saved/);
  await open(<SelectionWorkspace id={id} />); await waiting(`/music/booking/${id}`).answer(opened(id, chosenMusic([video("Holud", { max: 4 }), video("Wedding")]))); await tick(5); has("5 songs"); assert.equal(puts().length, 3); await keep(puts()[2]); has("All changes saved", "5 songs");
});

test("Music selection page: a list older than the last save does not bring the old videos back", async () => {
  const id = await openMusicPage(); await more(); await act(async () => root.unmount()); await tick(5); await open(<SelectionWorkspace id={id} />); const old = waiting(`/music/booking/${id}`); await keep(puts()[0]);
  await old.answer(opened(id, chosenMusic([video("Holud", { max: 4 }), video("Wedding")]))); has("4 songs"); await tick(750); assert.equal(puts().length, 1);
});

test("Music selection page: nothing is shared while the last change is not saved", async () => {
  await openMusicPage(); await more(); await act(async () => { [...document.querySelectorAll("button")].find(b => b.textContent === "Send to client")!.click(); }); await press("Yes, send"); assert.equal(puts().length, 1); not("Direct link"); said.length = 0; await puts()[0].cut(); not("Direct link"); assert.match(said.join(), /nothing was sent/);
  await press("Yes, send"); await keep(puts()[1]); await tick(5); has("Direct link", "Create link"); await press("Create link"); assert.equal(change("POST").path.endsWith("/link"), true); assert.equal(puts().length, 2);
});

test("Music selection page: a status change waits for the last change; songs that did not load can be asked again", async () => {
  await openMusicPage(chosenMusic([video("Holud")], { counts: { total: 2, filled: 1, parts: 1, empty: [] } })); await more(); await press("Lock"); assert.equal(changes("POST") - asks.filter(a => a.path.endsWith("/part-preview")).length, 0); await keep(puts()[0]); await tick(5); assert.equal((change("POST").body as { status: string }).status, "submitted");
  await change("POST").answer(chosenMusic([video("Holud", { max: 4 })], { status: "submitted" })); has("Open again"); await tick(750); assert.equal(puts().length, 1);
});

test("Music selection page: folders, songs and the client that did not load say so, each with its own retry", async () => {
  const id = mid(++madeMusic); auto = a => (a.path === "/clients/c1" || a.path === "/music/tags" || a.path.endsWith("/part-preview") ? undefined : musicSides(a)); await open(<SelectionWorkspace id={id} />); await waiting(`/music/booking/${id}`).answer(opened(id, chosenMusic([video("Holud")])));
  await tick(300); for (const a of asks.filter(x => !x.done && x.path.endsWith("/part-preview"))) await a.answer({}, 500); await waiting("/music/tags").cut(); await waiting("/clients/c1").cut(); has("The song folders did not load.", "The songs of this video did not load.", "Open it to count its songs"); not("Counting songs", "Looking for folders", "No songs yet");
  await act(async () => { [...document.querySelectorAll("button")].find(b => b.textContent === "Send to client")!.click(); }); await press("Yes, send"); await tick(5); has("client's details did not load"); not("still loading");
});

test("Music selection: the client from the address is kept until found; failed and gone are different", async () => {
  const c = mid(900); w.history.replaceState(null, "", `/music-selection?forClient=${c}`); await open(<MusicSelections />); await waiting("/music/selections").answer([]); await waiting(`/clients/${c}`).answer({}, 500); has("did not load, so their music"); assert.ok(w.location.search.includes(c));
  await press("Load it again"); await waiting(`/clients/${c}`).answer({ id: c, firstName: "Mitu", lastName: null, phone: "017" }); has("Music for a client", "Mitu"); assert.equal(w.location.search, "");
  await act(async () => root.unmount()); document.body.innerHTML = ""; w.history.replaceState(null, "", `/music-selection?forClient=${c}`); await open(<MusicSelections />); await waiting(`/clients/${c}`).answer({}, 404); has("not in your list any more"); await press("OK"); assert.equal(w.location.search, ""); not("any more");
  w.history.replaceState(null, "", "/");
});

test("Music selection: programs and clients that did not load are not \"none yet\"", async () => {
  await open(<MusicSelections />); await waiting("/music/selections").cut(); has("Your music selections did not load"); not("No music selection yet"); await press("Load it again"); await waiting("/music/selections").answer([]); has("No music selection yet");
  await act(async () => { [...document.querySelectorAll("button")].find(b => b.textContent === "For a program")!.click(); }); await waiting("/music/programs").answer({}, 500); has("Your programs did not load."); not("You have no programs yet"); await press("Load it again"); await waiting("/music/programs").answer([]); has("You have no programs yet.");
  await act(async () => root.unmount()); document.body.innerHTML = ""; await open(<NewClientMusic onClose={() => {}} onCreated={() => {}} />); await waiting("/clients").answer({}, 500); has("Your clients did not load."); not("No clients yet");
  await press("Load it again"); await waiting("/clients").answer({ data: [] }); has("No clients yet."); const box = document.querySelector('input[aria-label="Search clients"]'); await put(box, "ri"); await tick(260); const old = waiting("/clients", { search: "ri" }); await put(box, "mitu"); await tick(260);
  await waiting("/clients", { search: "mitu" }).answer({ data: [{ id: "c2", firstName: "Mitu", phone: "017" }] }); await old.answer({ data: [{ id: "c3", firstName: "Riad", phone: "018" }] }); has("Mitu"); not("Riad");
});

// ─── Program → Editing ───────────────────────────────────────────────────────

const madeProgram = (more: object = {}) => ({ id: "b1", bookingNumber: "P-7", eventName: "Holud of Rina", status: "editing", currency: "BDT", grandTotal: 900, paidAmount: 0, client: { id: "c1", firstName: "Rina", email: null }, eventDays: [], costEntries: [], ...more }) as never;
const putOf = (path: string, method = "PATCH") => asks.filter(a => a.path === path && a.method === method);

test("Creative brief: closed only when it is saved; a refusal or no answer keeps what was typed", async () => {
  let told = 0; await open(<CreativeBriefSection booking={madeProgram({ creativeBrief: { videoStyle: "Old look" } })} onSaved={() => { told++; }} />); await press("Edit"); await put(document.querySelector('input[aria-label="Video Style"]'), "New look");
  await press("Save brief"); await change("PATCH").cut(); has("may not be saved", "Save again"); assert.equal((document.querySelector('input[aria-label="Video Style"]') as HTMLInputElement).value, "New look");
  await press("Save again"); await change("PATCH").answer({ message: "Made-up reason" }, 500); has("Made-up reason"); assert.equal(told, 0);
  await press("Save again"); await change("PATCH").answer({ id: "b1", creativeBrief: { videoStyle: "New look" } }); not("Save again", "Made-up reason"); has("New look"); not("Old look"); assert.equal(told, 1);
});

const editor = (userId: string, more: object = {}) => ({ id: `a-${userId}`, userId, role: "video_editor", status: "assigned", editingDeadline: null, deliveryDeadline: null, studioNote: "", user: { firstName: userId, lastName: "" }, submissions: [], progress: { plan: ["teaser"], approved: [], missing: ["teaser"], total: 1, done: 0, canComplete: false }, start: null, ...more });
const film = { key: "teaser", day: "", name: "Teaser", label: "Teaser", own: true };
const mates = ["Sohel", "Mitu", "Rafi"].map(n => ({ id: n, memberId: n, firstName: n, lastName: "", memberRoles: ["video_editor"] }));
const openEditors = (b: object = {}) => { emailProblemsChanged(); auto = a => (a.path === "/companies/settings" ? { notifications: {} } : a.path === "/email-problems" ? { items: [] } : undefined); return open(<EditorsSection booking={madeProgram(b)} teamMembers={mates as never} onSaved={() => {}} />); };
const ED = "/bookings/b1/editors", VI = "/bookings/b1/videos";
const edNote = () => document.querySelector('textarea[id^="ed-"]');

test("Editors: editors and videos load and fail on their own; neither is shown as none", async () => {
  await openEditors({ id: "b1" }); await waiting(ED).answer({}, 500); has("The editors of this program did not load"); not("Nobody yet"); await waiting(VI).cut(); has("The videos and photo work of this program did not load."); not("Write the program");
  await act(async () => { [...document.querySelectorAll("button")].filter(b => b.textContent === "Load it again")[1].click(); }); await waiting(ED).answer([editor("Sohel")]); has("Sohel"); has("The videos and photo work of this program did not load.");
  await press("Load it again"); await waiting(VI).answer([film]); has("Videos in this program"); not("did not load");
});

test("Editors: what was chosen stays when a newer list comes, and someone added elsewhere is not taken off", async () => {
  await openEditors(); await waiting(VI).answer([film]); await waiting(ED).answer([editor("Sohel")]); await press(/^SSohel/); await put(edNote(), "Keep it short"); has("Not saved yet.");
  await press("Save editors"); assert.equal(putOf(ED).length, 0); await waiting(ED).cut(); has("Not saved yet."); assert.equal(putOf(ED).length, 0); assert.match(said.join(), /nothing was saved/);
  await press("Save editors"); await waiting(ED).answer([editor("Sohel"), editor("Mitu")]); has("Mitu", "Not saved yet."); assert.equal(putOf(ED).length, 0); assert.equal((edNote() as HTMLTextAreaElement).value, "Keep it short");
  await press("Save editors"); await waiting(ED).answer([editor("Sohel"), editor("Mitu")]); await tick(5); const b = change("PATCH").body as { known: string[]; editors: Draft[] }; assert.deepEqual(b.known, ["Sohel:video_editor", "Mitu:video_editor"]); assert.deepEqual(b.editors.map(e => [e.userId, e.studioNote]), [["Sohel", "Keep it short"], ["Mitu", ""]]);
  await change("PATCH").answer({ message: "x", code: "EDITORS_CHANGED" }, 409); has("Not saved yet."); await waiting(ED).answer([editor("Sohel")]); has("Not saved yet."); not("Mitu");
  await press("Save editors"); await waiting(ED).answer([editor("Sohel")]); await tick(5); await change("PATCH").answer([editor("Sohel", { studioNote: "Keep it short" })]); not("Not saved yet.");
});

test("Editors: a video is added to the newest list, never to one that did not load", async () => {
  await openEditors(); await waiting(VI).answer([film]); await waiting(ED).answer([]); const box = document.querySelector('input[placeholder]') as HTMLInputElement; await put(box, "Reel"); said.length = 0;
  await act(async () => { box.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Enter", bubbles: true })); }); await waiting(VI).answer({}, 500); assert.equal(putOf(VI, "PUT").length, 0); assert.match(said.join(), /nothing was changed/);
  await act(async () => { box.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Enter", bubbles: true })); }); await waiting(VI).answer([film, { ...film, key: "other|Song", name: "Song", label: "Song" }]); await tick(5); assert.deepEqual((change("PUT").body as { videos: { name: string }[] }).videos.map(v => v.name), ["Teaser", "Song", "Reel"]);
});

test("Editors: choices put on a newer list change only what was chosen", () => {
  const d = (userId: string, deliverables: string[], studioNote = ""): Draft => ({ userId, role: "video_editor", editingDeadline: "", deliveryDeadline: "", studioNote, deliverables });
  const base = [d("a", ["x", "y"]), d("b", ["z"])];
  assert.deepEqual(rebase(base, [d("a", ["x", "n"]), d("b", ["z"]), d("c", ["q"])], [d("a", ["x", "y", "w"], "theirs"), d("e", ["k"])]), [d("a", ["x", "w", "n"], "theirs"), d("e", ["k"]), d("c", ["q"])]);
  assert.deepEqual(rebase(base, [d("a", ["x", "y"])], base), [d("a", ["x", "y"])]); assert.deepEqual(rebase(base, base, [d("b", ["z"])]), [d("b", ["z"])]);
});

const notesPage = (start: string) => { function P() { const [t, set] = useState(start); return <><p>server:{t}</p><PrivateNotes booking={madeProgram({ id: "n1", internalNotes: t })} onSaved={set} /><button onClick={() => set("- From the form")}>form</button></>; } return <P />; };
const addPoint = async (t: string) => { await put(document.querySelector("textarea"), t); await act(async () => { document.querySelector("textarea")!.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Enter", bubbles: true })); }); };

test("Program notes: one save at a time, the newest last; a failed one stays and is sent again", async () => {
  await open(notesPage("- One")); await addPoint("Two"); await addPoint("Three"); assert.equal(asks.filter(a => a.method === "PATCH").length, 1); has("Two", "Three"); const first = change("PATCH"); assert.equal(first.path, "/bookings/n1");
  await first.answer({}); await tick(5); assert.equal(asks.filter(a => a.method === "PATCH").length, 2); assert.equal((change("PATCH").body as { internalNotes: string }).internalNotes, "- One\n- Two\n- Three"); await change("PATCH").cut(); has("Not saved", "Three"); not("server:- One\n- Two\n- Three");
  await act(async () => root.unmount()); document.body.innerHTML = ""; await open(notesPage("- One")); has("Three", "Not saved"); await press(/^Not saved/); await change("PATCH").answer({}); has("Saved", "server:- One\n- Two\n- Three");
  await press("form"); has("From the form"); not("Three");
});

const CO = "/bookings/b1/corrections";
const wish = (status = "open", more: object = {}) => ({ id: "r1", type: "teaser", label: "Teaser", note: "Another song", status, reply: null, createdAt: "2031-01-01T00:00:00Z", resolvedAt: null, ...more });
const wishes = (requests: object[], limit = 1) => ({ rule: { enabled: true, limit, from: "studio" }, package: null, requests });

test("Changes from the client: loading and failing are said; a refused answer keeps the reason", async () => {
  await open(<ClientChanges bookingId="b1" onChanged={() => {}} />); has("Loading the client"); await waiting(CO).cut(); has("did not load"); await press("Load it again"); await waiting(CO).answer(wishes([wish()])); has("Another song", "1 open");
  await press("3"); await change("PATCH").cut(); await waiting(CO).answer(wishes([wish()], 3)); has("Up to 3");
  await press("Can't do this"); const why = () => document.querySelector("textarea") as HTMLTextAreaElement; await put(why(), "The song is not ours"); await press("Send answer"); await tick(5); await change("POST").answer({ message: "Made-up reason" }, 500); assert.equal(why().value, "The song is not ours");
  await press("Send answer"); await tick(5); await change("POST").cut(); assert.equal(why().value, "The song is not ours"); await waiting(CO).answer({}, 500); has("could not be refreshed"); assert.equal(why().value, "The song is not ours");
  await press("Send answer"); await tick(5); await change("POST").answer(wishes([wish("declined", { reply: "The song is not ours" })])); has("Your answer:"); assert.equal(document.querySelector("textarea"), null);
});

// ─── Delivery window ─────────────────────────────────────────────────────────

const DE = "/deliveries/b1", stored = (names: string[], links: object[] = []) => ({ r2Files: names.map(n => ({ id: n, fileName: n, mimeType: "image/jpeg", fileSize: 1000, uploadedAt: "2031-01-01", downloadUrl: "#", folderName: null })), deliveryLink: null, deliveryLinks: links });
const openDelivery = (b: object = {}) => open(<DeliveryModal booking={madeProgram(b)} onClose={() => {}} onSaved={() => {}} />);
const storageIs = (enabled: boolean) => ({ enabled, limitBytes: 1e9, usedBytes: 1e6, endsAt: null, lastDay: null, daysLeft: null, ended: false });

test("Delivery window: storage and its files that did not load are not \"off\" and \"nothing added\"", async () => {
  await openDelivery(); has("Looking"); not("Nothing added yet", "Not available yet"); await waiting("/storage").answer({}, 500); await waiting(DE).cut(); has("they may be missing here", "Did not load. Tap to try again"); not("Nothing added yet", "Coming soon", "Not available yet");
  await press("Load it again"); await waiting(DE).answer(stored(["a.jpg", "b.jpg"])); has("2 files"); not("may be missing"); await press(/^StuPanel StorageDid not load/); await waiting("/storage").answer(storageIs(true)); has("Upload straight from here"); await press(/^StuPanel StorageUpload/); has("Files (2)");
});

test("Delivery window: another program starts clean, and the older one's late answer is not taken", async () => {
  function Two() { const [id, set] = useState("b1"); return <><button onClick={() => set("b2")}>next</button><DeliveryModal booking={madeProgram({ id })} onClose={() => {}} onSaved={() => {}} /></>; }
  await open(<Two />); const one = waiting(DE); await press("next"); await one.answer(stored(["old.jpg"])); not("1 file"); await waiting("/deliveries/b2").answer(stored([])); has("Nothing added yet"); not("1 file");
});

test("Delivery window: a deletion without an answer is looked up; a stage does not send links from before", async () => {
  w.confirm = () => true; await openDelivery({ deliveryLinks: [{ id: "l", title: "Old", url: "https://made.test/old" }] }); await waiting("/storage").answer(storageIs(true)); await waiting(DE).answer(stored(["a.jpg"], [{ id: "l", title: "Newer", url: "https://made.test/new" }])); has("Newer"); not("Old");
  await press("Ready"); await tick(5); assert.equal("deliveryLinks" in (change("PATCH").body as object), false); await change("PATCH").answer({ id: "b1", status: "ready_for_delivery" });
  await press(/^StuPanel Storage1 file/); await press(/^Other Files/); await act(async () => { (document.querySelector('button[title="Delete"]') as HTMLButtonElement).click(); }); await change("DELETE").cut(); has("Files (1)"); await waiting(DE).answer(stored([])); has("No files uploaded yet");
});

test("Delivery card: the number of stored files is the real one, or not known", async () => {
  await open(<DeliveryOverview booking={madeProgram({ deliveryMethod: "r2" })} />); has("Counting files"); await waiting(DE).answer({}, 500); has("How many files is not known"); await press("Count again"); await waiting(DE).answer(stored(["a", "b", "c"])); has("3 files");
});

// ─── Album Studio ────────────────────────────────────────────────────────────

const AL = "/album-studio/al1", sheet = (id: string): Spread => ({ id, look: "mono", variant: "x", bg: "#ffffff", items: [{ k: "text", id: `t${id}`, role: "label", t: `Words ${id}`, x: 1, y: 1, w: 30, size: 6, font: "serif", color: "#17151F" }] }) as never;
const albumOf = (n = 3, more: object = {}) => ({ id: "al1", title: "Rina", size: "12x36", look: "mono", status: "draft", names: {}, rev: 5, spreads: Array.from({ length: n }, (_, i) => sheet(`s${i}`)), source: { gallery: { id: "g", title: "G", status: "taken", albums: [] }, program: null, client: { firstName: "R", lastName: null }, photos: [] }, notes: [], proofUrl: null, approvedAt: null, sentAt: null, printFolder: null, faces: {}, studio: { name: "S", logoUrl: null }, galleryId: "g", updatedAt: "2031-01-01", ...more }) as unknown as AlbumDetail;
const paper = new Proxy({}, { get: (_, k) => (k === "canvas" ? { width: 9, height: 9 } : k === "measureText" ? () => ({ width: 1 }) : k === "filter" ? "none" : () => ({ addColorStop() {} })), set: () => true });
w.HTMLCanvasElement.prototype.getContext = () => paper; w.HTMLCanvasElement.prototype.toBlob = (cb: (b: Blob) => void) => cb(new Blob(["page"], { type: "image/jpeg" }));
const DONE = `${AL}/drive/done`, FILE = `${AL}/drive/file`;
const posted = (path: string) => { const a = asks.filter(x => !x.done && x.path === path).pop(); assert.ok(a, `nothing asked ${path}; asked: ${asks.filter(x => !x.done).map(x => x.url).join(" ")}`); return a; };
const openExport = async (getPages = async () => ({ rev: 5, spreads: albumOf().spreads })) => { const kept: { pages: number | null; of?: number | null }[] = []; await open(<ExportDialog album={albumOf()} spreads={albumOf().spreads} byId={new Map()} checks={0} getPages={getPages} onClose={() => {}} onSaved={f => { kept.push(f); }} />); await press(/^Export 3 pages/); await tick(5); return kept; };
const startDrive = async () => { await posted(`${AL}/drive/start`).answer({ id: "f1", url: "https://made.test/f1", email: "s@made.test" }); await tick(10); };
const sendPage = async (n: number) => { await posted(FILE).answer({ uploadUrl: `http://google.test/up${n}` }); await tick(5); await posted(`/up${n}`).answer({ id: "x" }); await tick(10); };
const exportIs = (more: object = {}) => ({ id: "f1", url: "u", email: "s@made.test", at: "2031-01-01", pages: 3, of: null, shared: false, latest: true, missing: [], ...more });

test("Album list: albums and ready programs that did not load are not none; every ready one is counted", async () => {
  await open(<AlbumList />); await waiting("/album-studio").answer({}, 500); await waiting("/album-studio/ready").cut(); has("Your albums did not load", "couldn't check which programs are ready"); not("No albums yet", "All0");
  await act(async () => { [...document.querySelectorAll("button")].filter(b => b.textContent === "Load it again").forEach(b => b.click()); }); await waiting("/album-studio").answer([]); await waiting("/album-studio/ready").answer(Array.from({ length: 6 }, (_, i) => ({ id: `g${i}`, title: `Set ${i}`, status: "submitted", submittedAt: null, picked: i, program: null, client: "R" })));
  has("No albums yet", "All0", "6 programs are ready", "Set 3"); not("Set 5", "did not load"); await press("Show all 6"); has("Set 5");
});

test("Album versions: a list that did not load is not \"no versions\"", async () => {
  await open(<VersionsDialog albumId="al1" getRev={async () => 5} onClose={() => {}} onRestored={() => {}} />); await waiting(`${AL}/versions`).cut(); has("The earlier versions did not load."); not("No earlier versions yet"); await press("Load it again"); await waiting(`${AL}/versions`).answer([]); has("No earlier versions yet");
});

test("Album export: done only after the folder was checked; an unfinished end is finished again without sending twice", async () => {
  const kept = await openExport(); await startDrive(); await sendPage(1); has("1 of 3"); await sendPage(2); await sendPage(3); has("Checking the folder"); not("Done"); assert.deepEqual((posted(DONE).body as { names: string[] }).names, ["Rina-01.jpg", "Rina-02.jpg", "Rina-03.jpg"]);
  await posted(DONE).cut(); has("the last step did not go through", "Almost done"); not("Done"); assert.equal(kept.length, 0); const sent = asks.filter(a => a.path === FILE).length; await press("Finish again"); await tick(5); await posted(DONE).answer(exportIs({ missing: null })); has("Sent, not checked"); not("Done");
  await press("Check again"); await tick(5); await posted(DONE).answer(exportIs({ missing: ["Rina-02.jpg"] })); has("Some files are missing", "Rina-02.jpg"); assert.equal(asks.filter(a => a.path === FILE).length, sent); await press("Send it again"); await tick(10); assert.equal((posted(FILE).body as { name: string }).name, "Rina-02.jpg"); await sendPage(4); await posted(DONE).answer(exportIs()); has("Done", "3 pages saved to Google Drive");
});

test("Album export: stopped says how many are saved and goes on from there", async () => {
  const kept = await openExport(); await startDrive(); await sendPage(1); await posted(FILE).answer({ uploadUrl: "http://google.test/up2" }); await tick(5); await press("Stop"); await tick(5); has("Stopped", "1 page of 3 is saved", "not complete"); not("Done", "Drawing the page"); assert.deepEqual(posted(DONE).body, { exportId: "f1", pages: 1, of: 3 }); await posted(DONE).answer(exportIs({ pages: 1, of: 3 })); assert.equal(kept[0].of, 3);
  // The page on its way is asked about first: it had arrived, so it is not sent again.
  await press("Go on with page 2"); await tick(10); const ask = posted("/up2"); assert.equal(ask.headers["Content-Range"], "bytes */4"); await ask.answer({ id: "x" }); await tick(10); has("2 of 3"); await sendPage(3); await posted(DONE).answer(exportIs()); has("Done");
});

test("Album export: something that goes wrong is not an endless wait; pages that are not saved are not exported", async () => {
  await openExport(); await startDrive(); await posted(FILE).answer({ message: "This Google Drive is full." }, 400); await tick(5); has("Not finished", "This Google Drive is full.", "No page was saved"); not("Done"); await press("Start a new export"); has("Save to");
  await act(async () => root.unmount()); document.body.innerHTML = ""; asks = []; await openExport(async () => { throw new Error("Your last changes are not saved yet."); }); has("Your last changes are not saved yet.", "Save to"); assert.equal(asks.filter(a => a.path.includes("/drive/")).length, 0);
});

const openAlbum = async (more: object = {}) => { await open(<React.Suspense><AlbumEditor params={Promise.resolve({ id: "al1" })} /></React.Suspense>); await tick(10); await waiting("/album-studio/layouts").answer([]); await waiting(AL).answer(albumOf(3, more)); };

test("Album editor: an export waits for the last change, and takes exactly the saved pages", async () => {
  await openAlbum(); has("1 of 3".replace("1 ", "")); await press("Add text"); await press("Export for print"); await press(/^Export 4? ?3 pages|^Export 3 pages/); await tick(5); has("Saving your last changes"); const save = change("PATCH"); assert.equal((save.body as { base: number }).base, 5);
  await save.cut(); await tick(5); has("not saved yet"); assert.equal(asks.filter(a => a.path.endsWith("/drive/start")).length, 0); await press(/^Export 3 pages/); await tick(5); await change("PATCH").answer({ id: "al1", rev: 6, status: "draft", updatedAt: "x" }); await tick(5); await waiting(`${AL}/rev`).answer({ rev: 6, status: "draft" }); await tick(5); assert.deepEqual(posted(`${AL}/drive/start`).body, { rev: 6 });
});

test("Album editor: with someone else's pages on the server nothing is exported, shown to the client or put back", async () => {
  await openAlbum({ proofUrl: "https://made.test/album/t" }); await press(/^Share with client/); await tick(5); not("Send on WhatsApp"); await waiting(`${AL}/rev`).answer({ rev: 9, status: "draft" }); has("Someone else changed this album", "Turn the link off"); not("Send on WhatsApp"); await press("Close");
  await press("Export for print"); await press(/^Export 3 pages/); await tick(5); await waiting(`${AL}/rev`).answer({ rev: 9, status: "draft" }); await tick(5); assert.equal(asks.filter(a => a.path.endsWith("/drive/start")).length, 0); has("Load their changes", "Keep mine");
});

test("Album editor: an album or layouts that did not load say so, with a retry; a deleted album is another thing", async () => {
  await open(<React.Suspense><AlbumEditor params={Promise.resolve({ id: "al1" })} /></React.Suspense>); await tick(10); await waiting(AL).answer({}, 500); has("This album did not load"); await press("Try again"); await waiting(AL).answer(albumOf()); await waiting("/album-studio/layouts").answer({}, 500); has("Your saved layouts did not load."); await press("Load again"); await waiting("/album-studio/layouts").answer([{ id: "l", name: "Mine", items: [], look: "mono", bg: "#fff", photos: 0 }]); has("My layouts (1)"); not("did not load");
  await act(async () => root.unmount()); document.body.innerHTML = ""; await open(<React.Suspense><AlbumEditor params={Promise.resolve({ id: "al1" })} /></React.Suspense>); await tick(10); await waiting(AL).answer({}, 404); has("not here any more"); not("Try again");
});

test("Program page: a day saved without its shifts does not break the page", async () => {
  await open(pageOfProgram("b1")); await waiting("/bookings/b1").answer(madeProgram({ eventDays: [{ date: "2027-02-01", eventType: "Made-up day" }] }) as object);
  has("Holud of Rina"); not("unexpected error");
});

// ─── Settings ────────────────────────────────────────────────────────────────

const madeTypes = [{ id: "w", name: "Wedding", active: true, events: [{ id: "h", name: "Holud" }] }, { id: "b", name: "Birthday", active: true, events: [] }];
const madeRules = (more: object = {}) => ({
  language: { ui: "en" }, features: { photoSelection: true, musicSelection: true, albumTracking: false, faceRecognition: false }, workTypes: madeTypes, shiftTemplates: [],
  shifts: [{ id: "d", name: "Day", start: "10:00", end: "16:00", active: true }], teamPay: { mode: "per_shift" }, teamView: { clientContact: "all" }, booking: { warnDoubleBooking: true, askBeforeConfirm: true, autoStatus: true },
  delivery: { lockWhenDue: false, managerCanUnlock: false }, paymentReminders: { enabled: false, afterEveryDays: 7, maxAfter: 3 }, eventReminders: { team: true, client: false }, studioRates: [], setup: { done: [], hidden: true }, ...more,
});
const openPaneOf = async (pane: string) => { goTo(`/settings?pane=${pane}`); window.history.replaceState(null, "", `/settings?pane=${pane}`); await open(<SettingsPage />); };
const sentTo = (path: string, method = "PATCH") => asks.filter(a => a.path === path && a.method === method);
const on = (label: string) => document.querySelector(`[role="switch"][aria-label="${label}"]`)!.getAttribute("aria-checked") === "true";
const box = (label: string) => document.querySelector(`input[aria-label="${label}"]`) as HTMLInputElement;
const leave = async (el: HTMLElement) => act(async () => { el.dispatchEvent(new w.FocusEvent("focusout", { bubbles: true })); });

test("Settings: the studio's settings that do not load say so, with a retry; the rest works", async () => {
  await openPaneOf("bookings");
  await waiting("/companies/settings").answer({}, 500); has("These settings did not load.", "Cancellation policy"); not("Warn about double booking");
  await press("Load it again"); await waiting("/companies/settings").cut(); has("These settings did not load.");
  await press("Load it again"); await waiting("/companies/settings").answer(madeRules()); has("Warn about double booking"); not("did not load");
});

test("Settings: the studio's details that do not load leave the other pages usable, and never show empty boxes", async () => {
  await openPaneOf("bookings"); await act(async () => root.unmount()); document.body.innerHTML = "";
  let first = true; meLate = () => { const late = !first; first = false; return late; }; asks = [];
  await openPaneOf("general");
  await waiting("/companies/settings").answer(madeRules()); await waiting("/companies/me").answer({}, 503);
  has("Your studio's details did not load."); assert.equal(document.querySelector('input[aria-label="Studio name"]'), null);
  await press("Program types"); assert.equal(box("Program type name").value, "Wedding");
  await press("Studio details"); await press("Load it again"); await waiting("/companies/me").answer({ name: "Made Up Studio", currency: "BDT" }); assert.equal(box("Studio name").value, "Made Up Studio");
});

test("Settings: changes go one at a time, only what was changed; a refused one takes no other with it", async () => {
  await openPaneOf("bookings"); await waiting("/companies/settings").answer(madeRules());
  await press("Warn about double booking"); await press("Ask before confirming"); await press("Move status by itself");
  assert.deepEqual(sentTo("/companies/settings").map(a => a.body), [{ booking: { warnDoubleBooking: false } }]);
  await change("PATCH").answer({ message: "Made-up refusal" }, 400);
  assert.ok(on("Warn about double booking")); assert.ok(!on("Ask before confirming")); assert.ok(!on("Move status by itself"));
  assert.deepEqual(sentTo("/companies/settings")[1].body, { booking: { askBeforeConfirm: false, autoStatus: false } });
  await change("PATCH").answer(madeRules({ booking: { warnDoubleBooking: true, askBeforeConfirm: false, autoStatus: false } }));
  assert.ok(!on("Ask before confirming")); not("Not saved");
});

test("Settings: an older answer does not undo a newer switch, and no answer keeps the change to save again or undo", async () => {
  await openPaneOf("bookings"); await waiting("/companies/settings").answer(madeRules());
  await press("Warn about double booking"); const first = change("PATCH"); await press("Warn about double booking"); await press("Warn about double booking"); await press("Warn about double booking");
  await first.answer(madeRules({ booking: { warnDoubleBooking: false, askBeforeConfirm: true, autoStatus: true } })); assert.ok(on("Warn about double booking"));
  await change("PATCH").cut(); has("Not saved: Program rules.", "No answer came."); assert.ok(on("Warn about double booking"));
  await press("Save again"); assert.deepEqual(change("PATCH").body, { booking: { warnDoubleBooking: true } }); await change("PATCH").cut();
  await press("Undo my change"); assert.ok(!on("Warn about double booking")); not("Not saved");
});

test("Settings: leaving with a change that fails keeps it, and the page shows it when it is opened again", async () => {
  await openPaneOf("bookings"); await waiting("/companies/settings").answer(madeRules()); await press("Warn about double booking");
  await act(async () => root.unmount()); document.body.innerHTML = ""; await change("PATCH").cut(); await tick(5);
  await openPaneOf("bookings"); await waiting("/companies/settings").answer(madeRules()); has("Not saved: Program rules."); assert.ok(!on("Warn about double booking"));
  await press("Save again"); await change("PATCH").answer(madeRules({ booking: { warnDoubleBooking: false, askBeforeConfirm: true, autoStatus: true } })); not("Not saved"); assert.ok(!on("Warn about double booking"));
});

test("Settings: a list somebody else changed is not overwritten; the person decides", async () => {
  await openPaneOf("worktypes"); await waiting("/companies/settings").answer(madeRules());
  await press("Birthday on"); const a = change("PATCH"); assert.deepEqual((a.body as { known: object }).known, { workTypes: madeTypes });
  await a.answer({ code: "SETTINGS_CHANGED", message: "Someone else changed this list." }, 409);
  const theirs = [{ ...madeTypes[0], name: "Biye" }, madeTypes[1]];
  await waiting("/companies/settings").answer(madeRules({ workTypes: theirs })); has("Not saved: Program types.", "Someone else changed this list."); assert.ok(!on("Birthday on"));
  await press("Undo my change"); assert.ok(on("Birthday on")); assert.equal(box("Program type name").value, "Biye");
});

test("Settings: a part renamed and not answered is sent again with the same name", async () => {
  await openPaneOf("worktypes"); await waiting("/companies/settings").answer(madeRules()); await press("Open Wedding");
  await put(box("Part name"), "Gaye holud"); await leave(box("Part name")); await change("PATCH").answer({}, 500); has("Not saved: Program types.");
  assert.equal(box("Part name").value, "Gaye holud"); await press("Save again");
  assert.equal((change("PATCH").body as { workTypes: typeof madeTypes }).workTypes[0].events[0].name, "Gaye holud");
  await change("PATCH").answer(madeRules({ workTypes: [{ ...madeTypes[0], events: [{ id: "h", name: "Gaye holud" }] }, madeTypes[1]] })); not("Not saved");
});

test("Tax: a failed read is not 'no tax', and a change counts only when it is saved", async () => {
  await openPaneOf("tax"); await waiting("/studio-invoices/design/vat").answer({}, 500); has("it is not known if tax is on"); not("No tax is added");
  await press("Load it again"); await waiting("/studio-invoices/design/vat").answer({ on: false, percent: 5, label: "VAT" }); has("No tax is added.");
  await press("Add tax"); assert.deepEqual(change("PATCH").body, { on: true }); has("Saving… Until then no tax is used.", "No tax is added."); not("5% VAT is added");
  await change("PATCH").cut(); has("Your change is not saved. Still in use: no tax.", "No tax is added."); assert.ok(on("Add tax"));
  await press("Save again"); await change("PATCH").answer({ on: true, percent: 5, label: "VAT" }); has("5% VAT is added to every program"); not("not saved", "Saving");
  await put(box("Tax rate"), "7.5"); await leave(box("Tax rate")); assert.deepEqual(change("PATCH").body, { percent: 7.5 }); has("5% VAT is added"); await change("PATCH").answer({ message: "Made-up refusal" }, 400); assert.equal(box("Tax rate").value, "5");
});

test("Invoice designer: another colour does not bring an older VAT back", async () => {
  await open(<InvoiceDesigner />); has("Your invoice design did not load.");
  designed = { design: { thanksText: "Old words", vat: { on: true, percent: 15, label: "VAT" } }, company: { name: "Made Up Studio" } }; await press("Load it again"); has("Invoice design");
  const thanks = () => document.querySelector('input[aria-label="Thank-you line"]') as HTMLInputElement;
  await put(thanks(), "New words"); await leave(thanks()); await tick(550);
  const a = change("PUT"); assert.equal((a.body as { keepVat: boolean }).keepVat, true); assert.equal((a.body as { design: { thanksText: string } }).design.thanksText, "New words"); await a.cut(); has("Not saved: Invoice design."); assert.equal(thanks().value, "New words");
  await press("Save again"); await change("PUT").answer(designed); await press("Add VAT"); await tick(550); assert.equal((change("PUT").body as { keepVat: boolean }).keepVat, false);
});

const rate = (more: Partial<RateLine>): RateLine => ({ id: Math.random().toString(36), roleId: "photographer", unit: "per_shift", rate: "", withSetup: "", workType: "", label: "", ...more });
test("Studio prices: what cannot be saved is found", () => {
  const a = rate({ rate: "-5" }), b = rate({ unit: "custom", rate: "100" }), c = rate({ unit: "custom", rate: "1", label: "Full day" }), d = rate({ unit: "custom", rate: "2", label: "full DAY " }), e = rate({ unit: "custom" }), f = rate({ withSetup: "20000000" });
  assert.deepEqual(Object.keys(rateFaults([a, b, c, d, e, f, rate({ rate: "0" })])).sort(), [a.id, b.id, d.id, f.id].sort());
});

test("Studio prices: saved in order, shown as not saved until they are, and a wrong one holds back only itself", async () => {
  const line = { roleId: "photographer", rateType: "per_shift", rate: 3000 };
  await openPaneOf("team"); await waiting("/companies/settings").answer(madeRules({ studioRates: [line] })); await waiting("/team/custom-roles").answer([]); has("All prices are saved");
  const price = () => box("Photographer — work only"), rates = () => (change("PATCH").body as { studioRates: object[] }).studioRates;
  await put(price(), "3500"); has("Saving…"); not("All prices are saved"); assert.equal(sentTo("/companies/settings").length, 0);
  await put(price(), "3600"); await tick(950); assert.deepEqual(rates(), [{ ...line, rate: 3600 }]); const first = change("PATCH");
  await put(price(), "3700"); await tick(950); assert.equal(sentTo("/companies/settings").length, 1);
  await first.answer(madeRules({ studioRates: [{ ...line, rate: 3600 }] })); assert.equal(price().value, "3700"); assert.deepEqual(rates(), [{ ...line, rate: 3700 }]);
  await change("PATCH").cut(); has("Your team still gets the saved ones.", "Not saved: Studio prices."); await press("Save again"); await change("PATCH").answer(madeRules({ studioRates: [{ ...line, rate: 3700 }] })); has("All prices are saved");
  // A negative price is not sent; the saved one stays.
  const before = sentTo("/companies/settings").length; await put(price(), "-1"); await tick(950); assert.equal(sentTo("/companies/settings").length, before); has("A price must be a number from 0");
  await put(price(), "3800"); await act(async () => root.unmount()); document.body.innerHTML = ""; await tick(5); assert.deepEqual(rates(), [{ ...line, rate: 3800 }]); // leaving sends it at once
  await change("PATCH").answer(madeRules({ studioRates: [{ ...line, rate: 3800 }] })); await openPaneOf("team");
});

test("Settings values: only changed fields are sent, lists whole", () => {
  assert.deepEqual(changedIn({ a: 1, b: { c: 1, d: [1] }, e: null }, { a: 1, b: { c: 2, d: [1] }, e: null }), { b: { c: 2 } });
  assert.deepEqual(over({ a: 1, b: { c: 1, d: [1, 2] } }, { b: { d: [3] } }), { a: 1, b: { c: 1, d: [3] } });
});

test("Service catalog: not loaded is not empty, and a failed save keeps the form", async () => {
  const s = { id: "s1", name: "Made drone", category: "Drone", unit: "day", defaultPrice: "50", currency: "USD", isActive: true, sortOrder: 0 };
  await openPaneOf("catalog"); await waiting("/service-catalog").answer({}, 500); not("No services yet"); await press("Load it again"); await waiting("/service-catalog").answer([s]); has("Made drone", "USD 50");
  await press("Edit Made drone"); await press("Save"); await change("PATCH").cut(); has("it may not be saved"); await waiting("/service-catalog").answer({}, 500); has("Made drone", "could not be read again");
});

// ─── Packages ────────────────────────────────────────────────────────────────

const madePkg = (id: string, more: object = {}) => ({ id, name: `Pack ${id}`, basePrice: 100, currency: "BDT", isActive: true, priceIsNegotiable: false, category: "Wedding", eventTypesIncluded: ["Holud"], staffing: [], ritualsIncluded: [], ...more });
test("Packages: a failed list is not 'no packages'; every package is counted, and a failed refresh keeps them", async () => {
  await open(<PackagesPage />); await waiting("/packages").answer({}, 500); has("Your packages did not load."); not("No packages yet", "0 packages");
  await press("Load it again"); await waiting("/packages").answer(Array.from({ length: 230 }, (_, i) => madePkg(String(i)))); has("230 packages you offer", "Pack 229");
  await press("Short view"); await press("Short view"); w.confirm = () => true;
  await press("Extras"); has("What you sell on top of a package"); await waiting("/service-catalog").cut(); has("Your extras did not load."); not("No extras yet");
});

test("Package form: nothing is saved before the studio's shifts and roles are here; what was typed stays", async () => {
  await open(<PackagesPage />); await waiting("/packages").answer([madePkg("1")]); await waiting("/companies/settings").answer({}, 500); await waiting("/team/custom-roles").answer([]);
  await press("New package"); await put(document.querySelector('input[placeholder="e.g. Wedding Premium"]'), "My typed name"); has("can't be saved yet"); assert.ok(button("Add package").disabled);
  await press("Load it again"); await waiting("/companies/settings").answer(madeRules({ shifts: [{ id: "n", name: "Made night", start: "18:00", end: "23:00", active: true }] }));
  assert.equal((document.querySelector('input[placeholder="e.g. Wedding Premium"]') as HTMLInputElement).value, "My typed name"); not("can't be saved yet");
  await put(document.querySelector('input[aria-label="New day"]'), "Reception"); await press("Add package");
  const a = change("POST"); assert.match(JSON.stringify((a.body as { dayPlan: object }).dayPlan), /Made night/); await a.cut(); has("not known if it was added"); assert.equal((document.querySelector('input[placeholder="e.g. Wedding Premium"]') as HTMLInputElement).value, "My typed name");
});

test("Extra: a cleared kind is sent as cleared, and its own currency shows and stays", async () => {
  const x = { id: "x1", name: "Made drone", category: "Drone", unit: "day", defaultPrice: 50, currency: "USD", isActive: true } as never; let closed = 0;
  await open(<ExtraDrawer draft={draftOf(x)} onClose={() => { closed++; }} onSaved={() => {}} />); has("$"); not("৳");
  await press("Drone"); await press("Save changes"); const a = change("PATCH"); assert.equal((a.body as { category: unknown }).category, null); assert.ok(!("currency" in (a.body as object)));
  await a.cut(); has("it may not be saved"); assert.equal(closed, 0);
  await put([...document.querySelectorAll("select")].find(e => e.value === "USD")!, "BDT"); await press("Save changes"); assert.equal((change("PATCH").body as { currency: string }).currency, "BDT"); await change("PATCH").answer({ id: "x1" }); assert.equal(closed, 1);
});

// ─── Plan & billing ──────────────────────────────────────────────────────────

const madePlan = (slug: string, more: object = {}) => ({ id: `id-${slug}`, slug, name: `Plan ${slug}`, description: null, tagline: null, isPopular: false, priceMonthly: 1000, priceYearly: 10000, currency: "BDT", maxClients: 5, maxTeamMembers: 5, maxBookingsPerMonth: 5, features: [], ...more });
const madePlans = { plans: [madePlan("small"), madePlan("big", { isPopular: true, priceMonthly: 3000, priceYearly: 30000 })], accounts: [{ method: "bkash", number: "01700000000" }], instructions: null };
const request = (id: string, more: object = {}) => ({ id, number: id, state: "approved", amount: 1000, currency: "BDT", method: "bkash", trxId: `TRX${id}`, senderNumber: "01711111111", planId: "id-small", planName: "Plan small", interval: "monthly", rejectReason: null, submittedAt: "2027-01-01T00:00:00Z", approvedAt: null, periodEnd: null, ...more });
const madeStatus = (more: object = {}) => ({ status: "trialing", plan: null, interval: null, access: { mode: "trial", periodEndsAt: "2027-02-01T00:00:00Z", graceEndsAt: null, daysLeft: 20 }, pendingRequest: null, history: [], ...more });
const madePay = (amount: number, more: object = {}) => ({ amount, fullPrice: 1000, currency: "BDT", discount: 0, credit: 0, offerPercent: null, coupon: null, couponError: null, blocked: null, ...more });
const madeQuote = (amount: number, pay: object = {}, more: object = {}) => ({ kind: "new", planName: "Plan small", interval: "monthly", currentPlanName: null, currentEndsAt: null, credit: 0, creditDays: 0, startsAt: "2027-01-02T00:00:00Z", overLimits: [], pay: madePay(amount, pay), ...more });
const history = (rows: object[], more: object = {}) => ({ rows, total: rows.length, next: null, paid: [], ...more });
const quotes = () => asks.filter(a => a.path === "/billing/quote"), ask = () => { const a = quotes().filter(x => !x.done).pop(); assert.ok(a, "no price is asked"); return a; };
const payBox = () => [...document.querySelectorAll("input")].filter(i => i.getAttribute("aria-label") !== "Coupon code") as HTMLInputElement[];
/** The checkout of a plan, up to where its price is asked. */
const openCheckout = async (q = "plan=small&cycle=monthly") => { goTo(`/billing/checkout?${q}`); await open(<CheckoutPage />); await waiting("/billing/plans").answer(madePlans); await waiting("/billing/status").answer(madeStatus()); };
const fillPay = async () => { const [a, b] = payBox(); await put(a, "01711111111"); await put(b, "MADE123456"); };
const NO_PAY = ["01700000000", "Copy number", "Send exactly"];

test("Plan & billing: each part that does not load says so with a retry; nothing is shown as empty", async () => {
  await open(<BillingPage />);
  await waiting("/billing/status").cut(); has("Your plan did not load"); not("Free trial", "No payments yet"); await waiting("/billing/history").answer(history([request("early")])); has("TRXearly");
  await press("Load it again"); await waiting("/billing/status").answer(madeStatus()); has("Free trial", "20 days left");
  await waiting("/billing/plans").answer({}, 500); has("The plans and their prices did not load."); await waiting("/billing/trial").answer({}, 503); has("could not check if you can still take more free days");
  has("TRXearly"); assert.equal(asks.filter(x => x.path === "/billing/history").length, 1);
  await act(async () => { [...document.querySelectorAll("button")].filter(b => b.textContent === "Load it again").forEach(b => b.click()); });
  await waiting("/billing/plans").answer(madePlans); await waiting("/billing/trial").answer({ canExtend: true, extendedAt: null, extendDays: 7 });
  has("Plan small", "Take 7 more days", "TRXearly"); not("did not load");
});

test("Plan & billing: taking more days reads the plan again, and a lost answer is looked up first", async () => {
  await open(<BillingPage />); await waiting("/billing/status").answer(madeStatus()); await waiting("/billing/plans").answer(madePlans); await waiting("/billing/history").answer(history([])); await waiting("/billing/trial").answer({ canExtend: true, extendedAt: null, extendDays: 7 });
  await press("Take 7 more days"); await change("POST").cut(); await waiting("/billing/trial").answer({ canExtend: false, extendedAt: "2027-01-02T00:00:00Z", extendDays: 7 });
  await waiting("/billing/status").answer(madeStatus({ access: { mode: "trial", periodEndsAt: "2027-02-08T00:00:00Z", graceEndsAt: null, daysLeft: 27 } })); has("27 days left", "Your free days are added"); not("No answer came");
});

test("Payments of the plan: every one can be read, none twice, and the sum is of all of them in their currency", async () => {
  await open(<BillingPage />); await waiting("/billing/history").answer({}, 500); has("Your payments did not load."); not("No payments yet"); await press("Load it again");
  await waiting("/billing/status").answer(madeStatus({ pendingRequest: request("old", { state: "pending" }) })); await waiting("/billing/plans").answer(madePlans); await waiting("/billing/trial").answer({ canExtend: false, extendedAt: null, extendDays: 7 });
  has("Payment waiting to be checked"); const rows = Array.from({ length: 20 }, (_, i) => request(`a${i}`));
  await waiting("/billing/history").answer(history(rows, { total: 23, next: "a19", paid: [{ currency: "BDT", amount: 21000 }, { currency: "USD", amount: 7 }] })); has("20 of 23 payments", "21,000", "7 in all");
  await press("Show older payments"); const more = waiting("/billing/history", { before: "a19" }); await more.cut(); has("The older payments did not load.", "TRXa0");
  await press("Try again"); await waiting("/billing/history", { before: "a19" }).answer(history([request("a19"), request("b1", { planName: "Oldest plan" })], { total: 23 })); has("Oldest plan"); assert.equal(text().split("TRXa19").length, 2); not("Show older");
});

test("Checkout: no number and no amount before status, plans and price are confirmed; what was typed stays", async () => {
  goTo("/billing/checkout?plan=small&cycle=monthly"); await open(<CheckoutPage />);
  await waiting("/billing/plans").answer(madePlans); await waiting("/billing/status").answer({}, 500); has("don't send money before they are here"); not(...NO_PAY); assert.equal(quotes().length, 0);
  await press("Load it again"); await waiting("/billing/status").answer(madeStatus()); not(...NO_PAY); has("Confirming the price");
  await ask().cut(); has("The price could not be confirmed"); not(...NO_PAY); await press("Load it again"); await ask().answer(madeQuote(900, { discount: 100, offerPercent: 10 })); has("01700000000", "৳900");
  await fillPay(); await press(/^Yearly/); not(...NO_PAY); await ask().answer(madeQuote(10000, { fullPrice: 10000 })); has("৳10,000"); assert.deepEqual(payBox().map(i => i.value), ["01711111111", "MADE123456"]);
});

test("Checkout: a plan that is not offered, or none chosen, is never swapped for another", async () => {
  await openCheckout("plan=gone&cycle=monthly"); has("This plan can't be chosen any more"); not("Plan big", ...NO_PAY); assert.equal(quotes().length, 0);
  await act(async () => root.unmount()); document.body.innerHTML = ""; asks = []; await openCheckout("cycle=monthly"); has("Choose a plan first"); assert.equal(quotes().length, 0);
});

test("Checkout: only the newest coupon check counts; a removed one never comes back", async () => {
  await openCheckout("plan=small&cycle=monthly&coupon=link5"); const link = ask(); assert.deepEqual(link.body, { planId: "id-small", interval: "monthly", couponCode: "LINK5" }); has("Checking LINK5"); not(...NO_PAY);
  await press("Go on without it"); const none = ask(); assert.deepEqual(none.body, { planId: "id-small", interval: "monthly" });
  await link.answer(madeQuote(1, { coupon: { code: "LINK5", label: "LINK5: made", bonusDays: 0, bonusCredits: 0, used: true } })); not("LINK5: made"); await none.answer(madeQuote(1000)); has("৳1,000", "01700000000");
  await press("Have a coupon?"); const code = () => document.querySelector('input[aria-label="Coupon code"]'); await put(code(), "slow1"); await press("Apply"); const slow = ask(); await press("Go on without it"); await ask().answer(madeQuote(1000));
  await slow.answer(madeQuote(5, { coupon: { code: "SLOW1", label: "SLOW1: made", bonusDays: 0, bonusCredits: 0, used: true } })); not("SLOW1: made", "৳5 ");
  await press("Have a coupon?"); await put(code(), "bad"); await press("Apply"); await ask().answer(madeQuote(1000, { couponError: "This code is not right." })); has("This code is not right. The price below is without it.", "৳1,000");
  await put(code(), "good"); await press("Apply"); await press(/^Yearly/); assert.deepEqual(ask().body, { planId: "id-small", interval: "yearly", couponCode: "GOOD" });
});

test("Checkout: a coupon that can be used again is waited for before anything can be paid", async () => {
  await openCheckout(); assert.deepEqual(ask().body, { planId: "id-small", interval: "monthly", saved: true }); has("Looking for your coupon"); not(...NO_PAY);
  await ask().answer(madeQuote(700, { discount: 300, coupon: { code: "AGAIN", label: "AGAIN: made", bonusDays: 0, bonusCredits: 0, used: true } })); has("AGAIN: made", "৳700"); await fillPay(); await press(/^Send for checking/);
  assert.deepEqual(change("POST").body, { planId: "id-small", interval: "monthly", method: "bkash", expectedAmount: 700, senderNumber: "01711111111", trxId: "MADE123456", couponCode: "AGAIN" });
});

test("Checkout: the receipt is what the server saved, not what the page thinks", async () => {
  await openCheckout(); await ask().answer(madeQuote(1000)); await fillPay(); await press(/^Send for checking/); await change("POST").answer(request("r1", { state: "pending", amount: 995, trxId: "SERVERTRX1", planName: "Server plan" }));
  has("Payment sent for checking", "৳995", "SERVERTRX1", "Server plan"); not("MADE123456");
});

test("Checkout: a lost answer is looked up: there already = sent; not there = say so and send the same again", async () => {
  await openCheckout(); await ask().answer(madeQuote(1000)); await fillPay(); await press(/^Send for checking/); await change("POST").cut(); await waiting("/billing/status").answer(madeStatus()); has("It did not reach us."); assert.equal(payBox()[1].value, "MADE123456");
  await press(/^Send for checking/); await change("POST").cut(); await waiting("/billing/status").cut(); has("never counted twice"); not("Payment sent for checking");
  await press(/^Send for checking/); await change("POST").answer({}, 502); await waiting("/billing/status").answer(madeStatus({ pendingRequest: request("r2", { state: "pending", trxId: "MADE123456" }) })); has("Payment sent for checking", "MADE123456");
  assert.equal(asks.filter(a => a.path === "/billing/requests").length, 3);
});

test("Checkout: a price that changed is said before anything is sent, with what was shown", async () => {
  await openCheckout(); await ask().answer(madeQuote(700, { credit: 300 }, { kind: "upgrade", credit: 300 })); await fillPay(); await press(/^Send for checking/);
  await change("POST").answer({ statusCode: 409, code: "PRICE_CHANGED", amount: 701, message: "x" }, 409); not(...NO_PAY); await ask().answer(madeQuote(701, { credit: 299 }, { kind: "upgrade", credit: 299 }));
  has("The price changed from ৳700 to ৳701", "don't send money again"); assert.equal(payBox()[1].value, "MADE123456"); await press(/^Send for checking/);
  const b = change("POST").body as { expectedAmount: number; shownAmount: number }; assert.deepEqual([b.expectedAmount, b.shownAmount], [701, 700]);
});

test("Checkout: a payment that is being checked already, or a plan that can't be paid now, shows no way to pay", async () => {
  await openCheckout(); await ask().answer(madeQuote(0, { blocked: "The unused time is worth more." }, { kind: "upgrade" })); has("The unused time is worth more."); not(...NO_PAY);
  await act(async () => { void refreshBilling(); }); await waiting("/billing/status").answer(madeStatus({ pendingRequest: request("r3", { state: "pending" }) })); has("A payment is already being checked", "TRXr3"); not(...NO_PAY);
});

const Lock = () => { const l = useStudioLock(true); return <p>{l.locked ? "LOCKED" : "OPEN"} {l.status?.access.mode ?? "unknown"}</p>; };
const ended = madeStatus({ status: "past_due", access: { mode: "read_only", periodEndsAt: "2026-12-01T00:00:00Z", graceEndsAt: null, daysLeft: null } });
const paid = madeStatus({ status: "active", plan: { id: "id-small", name: "Plan small", slug: "small" }, interval: "monthly", access: { mode: "full", periodEndsAt: "2027-02-01T00:00:00Z", graceEndsAt: null, daysLeft: 30 } });
test("Plan status: one answer for everybody; a failed read keeps what was known, and a renewed plan opens the studio", async () => {
  await open(<><Lock /><BillingBanner /></>); assert.equal(asks.filter(a => a.path === "/billing/status").length, 1);
  await waiting("/billing/status").answer(ended); has("LOCKED read_only");
  await act(async () => { void refreshBilling(); }); await waiting("/billing/status").cut(); has("LOCKED read_only");
  await act(async () => { void refreshBilling(); }); const old = waiting("/billing/status"); await act(async () => { void refreshBilling(); }); await waiting("/billing/status").answer(paid); has("OPEN full"); await old.answer(ended); has("OPEN full");
});

test("Plan status: when the API says locked, it is asked again, and only its answer opens the studio", async () => {
  await open(<Lock />); await waiting("/billing/status").answer(paid); has("OPEN full");
  await act(async () => { void apiFetch("http://localhost/v1/made-up"); }); const before = asks.filter(a => a.path === "/billing/status").length; await asks.find(a => a.path === "/made-up")!.answer({ message: "SUBSCRIPTION_LOCKED" }, 403); await tick(5);
  has("LOCKED"); assert.equal(asks.filter(a => a.path === "/billing/status").length, before + 1); await waiting("/billing/status").cut(); has("LOCKED"); assert.ok(LOCKED_EVENT);
  await act(async () => { void refreshBilling(); }); await waiting("/billing/status").answer(paid); has("OPEN full");
});

// ─── Google Drive ────────────────────────────────────────────────────────────

const drive = (id: string, more: object = {}) => ({ id, googleEmail: `${id}@made.test`, isPrimary: false, totalStorageGb: 15, usedStorageGb: 5, usedPercent: 33, rootFolderUrl: null, connectedAt: "2027-01-01", ...more });
const two = [drive("one", { isPrimary: true }), drive("two")], raw = (chosenId: string | null, usingEmail = "one@made.test") => ({ chosenId, usingId: "x", usingEmail });
const dot = (label: string) => [...document.querySelectorAll('[role="radio"]')].find(e => e.textContent!.startsWith(label)) as HTMLButtonElement;
const isOn = (label: string) => dot(label).getAttribute("aria-checked") === "true";

test("Drive accounts: not loaded is not 'none connected', and one change at a time, told as it went", async () => {
  await open(<IntegrationsPane />); await waiting("/google-drive/raw-account").answer(raw(null)); await waiting("/google-drive/accounts").answer({}, 500); has("They are still connected as they were."); not("No Google Drive connected");
  await press("Load it again"); await waiting("/google-drive/accounts").answer(two); await press("Make main"); assert.ok(button("Make main").disabled); assert.ok(button("Disconnect").disabled);
  await change("PATCH").answer({}, 500); await waiting("/google-drive/accounts").answer({}, 500); has("could not be read again", "two@made.test"); assert.ok(!button("Make main").disabled);
  await press("Make main"); await change("PATCH").answer({ success: true }); await waiting("/google-drive/accounts").answer([drive("two", { isPrimary: true }), drive("one")]); has("two@made.testMain"); assert.ok(waiting("/google-drive/raw-account"));
});

test("Raw files account: a failed read is not 'same as main'; a choice is shown as saved only when it is", async () => {
  await open(<IntegrationsPane />); await waiting("/google-drive/accounts").answer(two); await waiting("/google-drive/raw-account").answer({}, 500); has("Which account raw files go to did not load"); not("Same as main account");
  await act(async () => { button("Load it again").click(); }); await waiting("/google-drive/raw-account").answer(raw(null)); assert.ok(isOn("Same as main"));
  await act(async () => dot("two@").click()); assert.ok(isOn("two@")); has("Saving…", "In use now"); assert.ok(button("Disconnect").disabled); assert.deepEqual(change("PUT").body, { connectionId: "two" });
  await change("PUT").cut(); has("Not saved: Raw files account."); assert.ok(isOn("two@")); await press("Save again"); await change("PUT").answer(raw("two", "two@made.test")); not("Not saved", "In use now"); assert.ok(isOn("two@"));
  w.confirm = () => true;
});

test("Raw files account: one that is not connected any more is said, with the account that is used", async () => {
  await open(<IntegrationsPane />); await waiting("/google-drive/accounts").answer(two); await waiting("/google-drive/raw-account").answer(raw("gone")); has("is not connected any more. Until you choose again, raw files go to one@made.test."); assert.ok(!isOn("Same as main"));
});

const folder = (id: string, bytes: number) => ({ id, name: `Folder ${id}`, url: "https://made.test", kind: "raw", bytes, files: 2, program: null });
const G = 1024 ** 3;
const storage = (items: ReturnType<typeof folder>[], used: number, more: object = {}) => ({ account: { id: "one", email: "one@made.test", usedBytes: used, totalBytes: 15 * G, fresh: true }, totals: { bytes: items.reduce((n, i) => n + i.bytes, 0), folders: items.length, deletedPrograms: 0, noProgram: 0, delivery: 0, raw: 0 }, items, shared: false, truncated: false, ...more });
const openStorage = () => open(<DriveStorage accountId="one" email="one@made.test" onClose={() => {}} onChanged={() => {}} />);
const STORAGE = "/google-drive/accounts/one/storage";

test("Manage storage: after a removal every number is read from Google again, none is worked out here", async () => {
  await openStorage(); await waiting(STORAGE).answer(storage([folder("a", 3 * G), folder("b", G)], 10 * G)); has("10 GB", "Folder a"); not("frees");
  await act(async () => { [...document.querySelectorAll("button")].find(x => x.textContent === "Remove")!.click(); }); await press(/^Move to Drive/); assert.deepEqual(change("POST").body, { folderId: "a", permanent: false });
  await change("POST").answer({ ok: true, bytes: 3 * G, files: 2 }); not("Folder a"); has("The sizes below are from before.", "10 GB"); not("7.0 GB", "7 GB");
  await waiting(STORAGE).answer({}, 500); has("could not be read again", "10 GB"); await press("Load it again"); await waiting(STORAGE).answer(storage([folder("a", 3 * G), folder("b", G)], 10 * G)); has("Google has not taken the removed folder out of its numbers yet"); not("Folder a");
  await press("Load it again"); await waiting(STORAGE).answer(storage([folder("b", G)], 7 * G)); has("7.0 GB", "Folder b"); not("from before", "not taken");
});

test("Manage storage: a part of a Drive is called a part, and no answer to a removal is not a success", async () => {
  await openStorage(); await waiting(STORAGE).answer(storage([], 10 * G, { truncated: true })); has("At least 0 GB", "Not known", "No program folder in the part that could be read"); not("keeps nothing in this Drive");
  await act(async () => root.unmount()); document.body.innerHTML = ""; asks = []; await openStorage(); await waiting(STORAGE).answer(storage([folder("a", G)], 10 * G));
  await press("Remove"); await press(/^Move to Drive/); await change("POST").cut(); has("Folder a"); assert.ok(waiting(STORAGE));
});

// ─── Notifications ───────────────────────────────────────────────────────────

const note = (id: string, type = "lead", more: object = {}) => ({ id, type, priority: "medium", title: `Title ${id}`, body: "made up", createdAt: new Date().toISOString(), ...more });
const notes = (items: object[], more: object = {}) => ({ items, read: [], dismissed: [], marks: true, missing: [], more: false, ...more });
const LIST = "/dashboard/notifications", marked = () => sentNow("/dashboard/notifications/state"), noNotices = (a: Ask) => (a.path === "/announcements" ? [] : undefined);
/** The newest thing sent there that waits for its answer. */
const sentNow = (path: string) => { const a = asks.filter(x => x.path === path && x.method === "POST" && !x.done).pop(); assert.ok(a, `nothing sent ${path}`); return a; };
const count = (t: string) => text().split(t).length - 1;

test("Notifications: a read that fails is not 'All caught up'; a part or the marks missing is said", async () => {
  auto = noNotices; await open(<NotificationsPage />); assert.equal(waiting(LIST).q.get("all"), "1");
  await waiting(LIST).answer({}, 500); has("Your notifications did not load"); not("All caught up", "0 unread");
  await press("Load it again"); await waiting(LIST).answer(notes([], { missing: ["mail", "problems"] })); has("Missing now: emails that did not arrive, things that did not go through.", "Nothing in the parts that could be read"); not("All caught up");
  await press("Load it again"); await waiting(LIST).answer(notes([note("a")], { marks: false })); has("Title a", "Which ones you have read is not known now"); not("unread ·", "Unread (");
  await press("Refresh"); await waiting(LIST).cut(); has("What you see is from before", "Title a");
  await press("Refresh"); await waiting(LIST).answer(notes([])); has("All caught up"); not("Missing now", "from before");
});

test("Notifications: every one can be reached, counted whole; the buttons say what they are about", async () => {
  auto = noNotices; await open(<NotificationsPage />);
  await waiting(LIST).answer(notes([...Array.from({ length: 120 }, (_, i) => note(`L${i}`)), note("q1", "quote"), note("t1", "team")])); has("122 unread · 122 active", "50 of 122", "Mark 122 read", "Clear 122");
  await press("Show more"); await press("Show more"); assert.equal(document.querySelectorAll("li").length, 122); not("Show more");
  await press(/^Quote · 1/); has("Mark 1 read · Quote", "Clear 1 · Quote"); await press("Clear 1 · Quote"); assert.deepEqual(marked().body, { ids: ["q1"], action: "dismiss" }); has("Team · 1", "121 active", "50 of 121"); not("Title q1", "· Quote");
});

test("Notifications: marks go in parts, only what the server wrote down is saved, a failed one is said and sent again", async () => {
  auto = noNotices; await open(<><NotificationBell /><NotificationsPage /></>); assert.equal(asks.filter(a => a.path === LIST && !a.done).length >= 1, true);
  const ids = Array.from({ length: 250 }, (_, i) => `n${i}`); await waiting(LIST).answer(notes(ids.map(i => note(i)))); await press("Mark 250 read"); has("0 unread"); not("not saved yet");
  const first = marked(); assert.equal((first.body as { ids: string[] }).ids.length, 200); await first.answer({ ok: true, ids: ids.slice(0, 200) }); const second = marked(); assert.deepEqual((second.body as { ids: string[] }).ids, ids.slice(200)); await second.cut();
  has("50 marks are not saved yet"); assert.equal(JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => k.startsWith("sp_notif_waits"))!)!).length, 50);
  await press("Save again"); await marked().answer({ ok: true, ids: ids.slice(200) }); not("not saved yet"); assert.ok(!Object.keys(localStorage).some(k => k.startsWith("sp_notif_waits")));
  // An answer asked for before the marks were written must not bring them back.
  await press("Refresh"); await waiting(LIST).answer(notes(ids.map(i => note(i)))); has("0 unread");
});

test("Notifications: not allowed = back to what the server has; another device's marks come in", async () => {
  auto = noNotices; await open(<NotificationsPage />); await waiting(LIST).answer(notes([note("a"), note("b")])); await press("Mark 2 read"); await marked().answer({ message: "Not for you" }, 403); has("2 unread");
  await act(async () => { w.dispatchEvent(new w.StorageEvent("storage", { key: "sp_notif_changed" })); }); await waiting(LIST).answer(notes([note("a"), note("b")], { read: ["a", "b"], dismissed: ["b"] })); has("0 unread · 1 active"); not("Title b");
});

test("Bell: asks only for the newest and says when there are more; a failure is not an empty bell", async () => {
  auto = noNotices; await open(<NotificationBell />); assert.equal(waiting(LIST).q.get("all"), null); await waiting(LIST).answer({}, 500); button("Notifications, not everything could be read");
  await press("Notifications, not everything could be read"); await waiting(LIST).answer(notes([note("a")], { more: true })); has("Title a", "All (1+)", "Clear these 1", "“See all” has every one"); button("Notifications, 1+ unread");
  await press("Dismiss Title a"); assert.deepEqual(marked().body, { ids: ["a"], action: "dismiss" }); not("Title a");
});

test("Member bell: read only when the server wrote it; older ones can be reached", async () => {
  const n = (id: string, read = false) => ({ id, title: `Work ${id}`, body: "", path: "/member", read, createdAt: `2027-01-01T00:00:${id}Z` });
  await open(<MemberBell />); await tick(5); await waiting("/member/notifications").answer({ unread: 2, older: true, items: [n("09"), n("08")] }); await press("Notifications, 2 unread"); await waiting("/member/notifications").answer({ unread: 2, older: true, items: [n("09"), n("08")] });
  await press("Mark all read"); await sentNow("/member/notifications/read").cut(); button("Notifications, 2 unread"); await waiting("/member/notifications").cut(); has("What you see is from before"); await press("Load it again"); await waiting("/member/notifications").answer({ unread: 2, older: true, items: [n("09"), n("08")] });
  await press("Show older"); await waiting("/member/notifications", { before: "08" }).answer({ unread: 2, older: false, items: [n("07")] }); has("Work 07"); not("Show older"); await press("Mark all read"); await sentNow("/member/notifications/read").answer({ read: 2, unread: 0 }); button("Notifications");
});

// ─── Notices from StuPanel ───────────────────────────────────────────────────

const notice = (id: string, more: object = {}) => ({ id, title: `Notice ${id}`, content: "made up", kind: "info", imageUrl: null, buttonLabel: null, buttonPath: null, showBanner: true, startsAt: "2027-01-01T00:00:00Z", expiresAt: null, live: true, seen: true, opened: true, closed: false, isTask: false, everyVisit: false, done: null, ...more });
const NEWS = "/announcements";

test("Notices: a failure is not 'No notices yet'; marks that did not go through are said and sent again", async () => {
  auto = a => (a.path === LIST ? notes([]) : undefined); goTo("/notifications?tab=notices"); w.history.replaceState(null, "", "/notifications?tab=notices"); await open(<NotificationsPage />); await tick(40);
  await waiting(NEWS).answer({}, 500); has("The notices from StuPanel did not load."); not("No notices yet");
  await press("Load it again"); await waiting(NEWS).answer([notice("1", { opened: true }), notice("2", { seen: false, opened: false }), notice("3", { seen: false, opened: false })]); await press("Mark all read");
  const all = sentNow("/announcements/read-all"); assert.deepEqual(all.body, { ids: ["2", "3"] }); await all.cut(); has("2 notices are marked read only here"); await press("Save again"); await sentNow("/announcements/read-all").answer({ ok: true }); not("only here");
  w.history.replaceState(null, "", "/");
});

test("Notices: closed is sent until it is written down; one for each visit is hidden for this visit only", async () => {
  await open(<AnnouncementBanner />); await waiting(NEWS).answer([notice("x"), notice("v", { everyVisit: true })]); has("Notice x"); await press("Close notice"); not("Notice x"); has("Notice v"); const c = sentNow("/announcements/x/closed"); await c.answer({}, 503); await act(async () => { w.dispatchEvent(new w.Event("online")); await new Promise(r => setTimeout(r, 0)); }); await sentNow("/announcements/x/closed").answer({ ok: true });
  await press("Close notice"); not("Notice v"); assert.deepEqual(JSON.parse(w.sessionStorage.getItem("sp-notices-closed-this-visit")!), ["v"]); w.sessionStorage.clear();
});

test("Notices: a task is done only when the server says so; no answer = looked up", async () => {
  await open(<AnnouncementBanner />); const task = (done: object | null) => notice("t", { isTask: true, done }); await waiting(NEWS).answer([task(null)]);
  await press("Mark as done"); has("Notice t"); await sentNow("/announcements/t/done").cut(); has("Notice t"); await waiting(NEWS).answer([task(null)]); has("Notice t");
  await press("Mark as done"); await sentNow("/announcements/t/done").cut(); await waiting(NEWS).answer([task({ byName: "Made", at: "2027-01-02T00:00:00Z" })]); not("Notice t");
});

// ─── Chats ───────────────────────────────────────────────────────────────────

const me = () => localStorage.getItem("access_token")!, when = (n: number) => new Date(1.8e12 + n * 1000).toISOString();
const dm = (n: number, from = "them", more: object = {}) => ({ id: `m${n}`, content: `words ${n}.`, createdAt: when(n), readAt: null, senderUserId: from, senderClientId: null, ...more });
const part = (messages: object[], more: object = {}) => ({ messages, older: false, unread: 0, read: 0, ...more });
const human = (key: string, more: object = {}) => ({ key, name: `Person ${key}`, avatarUrl: null, sub: null, lastMessage: null, lastMessageAt: null, unreadCount: 0, ...more });
const TEAM = "/direct-messages/team", CLIENTS = "/direct-messages/clients", THREAD = "/direct-messages/thread", SEND = "/direct-messages/send";
const words = () => document.querySelector('textarea[aria-label="Message"]') as HTMLTextAreaElement, pick = (name: string) => act(async () => { [...document.querySelectorAll("button")].find(b => b.textContent!.includes(name))!.click(); await new Promise(r => setTimeout(r, 0)); });
const asked = (path: string) => asks.filter(a => a.path === path).length;
/** On a phone the list and the chat are two screens; `see(false)` puts the page in the background. */
const phone = (on: boolean) => { w.matchMedia = () => ({ matches: !on, addEventListener() {}, removeEventListener() {} }); };
const see = (on: boolean) => act(async () => { Object.defineProperty(document, "visibilityState", { value: on ? "visible" : "hidden", configurable: true }); document.dispatchEvent(new w.Event("visibilitychange")); await new Promise(r => setTimeout(r, 0)); });

test("Direct chat: a late answer of another person is dropped; a failed read says so and keeps what is there", async () => {
  await open(<DirectChat kind="team" unread={3} />); await waiting(TEAM).cut(); has("The list did not load."); not("No team members yet"); await press("Load it again"); await waiting(TEAM).answer([human("A", { unreadCount: 3 }), human("B")]);
  await pick("Person A"); const a = waiting(THREAD, { withUserId: "A" }); await pick("Person B"); await a.answer(part([dm(1)])); not("words 1."); await waiting(THREAD, { withUserId: "B" }).answer({}, 500); has("The messages did not load."); not("Send the first message");
  await press("Load it again"); await waiting(THREAD, { withUserId: "B" }).answer(part([dm(2)])); has("words 2."); await pick("Person A"); await waiting(THREAD, { withUserId: "A" }).cut(); const row = [...document.querySelectorAll("button")].find(b => b.textContent!.includes("Person A"))!; assert.ok(row.textContent!.endsWith("3"), "the unread number stays after a failed read");
});

test("Direct chat: older messages come before the first one, all of them, and unread is the server's number", async () => {
  await open(<DirectChat kind="team" unread={null} />); await waiting(TEAM).answer([human("A", { unreadCount: 9 })]); await pick("Person A"); await waiting(THREAD).answer(part([dm(5), dm(6)], { older: true, unread: 4, read: 5 }));
  const row = () => [...document.querySelectorAll("button")].find(b => b.textContent!.includes("Person A"))!.textContent!; assert.ok(row().endsWith("4"));
  await press("Load older messages"); await waiting(THREAD, { before: "m5" }).cut(); has("The older messages did not load.", "words 5."); await press("Try again"); await waiting(THREAD, { before: "m5" }).answer(part([dm(3), dm(4)], { unread: 0, read: 4 }));
  assert.ok(text().indexOf("words 3.") < text().indexOf("words 5.")); not("Load older"); assert.ok(!row().endsWith("4"));
});

test("Direct chat: nothing is asked (or marked read) while the chat is not seen", async () => {
  phone(true); try {
    await open(<DirectChat kind="team" unread={null} />); await waiting(TEAM).answer([human("A")]); await pick("Person A"); await waiting(THREAD).answer(part([dm(1)])); await press("Back to the list"); const n = asked(THREAD);
    await see(false); await see(true); assert.equal(asked(THREAD), n); await pick("Person A"); assert.equal(asked(THREAD), n + 1); has("words 1."); await see(false); assert.equal(asked(THREAD), n + 1); await see(true); assert.equal(asked(THREAD), n + 2);
  } finally { phone(false); await see(true); }
});

test("Client chats: the newest search counts, also for the next look, and everybody it finds can be reached", async () => {
  await open(<DirectChat kind="clients" unread={null} />); await waiting(CLIENTS).answer({ rows: [human("K")], total: 1 }); const box = document.querySelector('input[placeholder^="Search any client"]');
  await put(box, "ra"); await tick(320); const ra = waiting(CLIENTS, { search: "ra" }); await put(box, "rahim"); await tick(320); await ra.answer({ rows: [human("old")], total: 1 }); not("Person old");
  await waiting(CLIENTS, { search: "rahim", limit: "30" }).answer({ rows: Array.from({ length: 30 }, (_, i) => human(`r${i}`)), total: 31 }); has("30 of 31 clients"); await see(false); await see(true); assert.equal(waiting(CLIENTS).q.get("search"), "rahim"); await waiting(CLIENTS).cut(); has("Person r0", "What you see is from before");
  await press("Load it again"); await waiting(CLIENTS).answer({ rows: Array.from({ length: 30 }, (_, i) => human(`r${i}`)), total: 31 }); await press("Show more"); has("Person r0"); await waiting(CLIENTS, { limit: "60" }).answer({ rows: Array.from({ length: 31 }, (_, i) => human(`r${i}`)), total: 31 }); has("Person r30"); not("Show more");
});

test("Direct chat: a draft stays with its person, also after another tab; sending never clears newer words", async () => {
  await open(<DirectChat kind="team" unread={null} />); await waiting(TEAM).answer([human("A"), human("B")]); await pick("Person A"); await waiting(THREAD).answer(part([])); await put(words(), "for A"); await pick("Person B"); assert.equal(words().value, ""); await waiting(THREAD).answer(part([])); await put(words(), "for B");
  await act(async () => root.render(<p />)); await act(async () => root.render(<AuthProvider><DirectChat kind="team" unread={null} /></AuthProvider>)); await tick(5); await waiting(TEAM).answer([human("A"), human("B")]); await pick("Person A"); assert.equal(words().value, "for A"); await waiting(THREAD).answer(part([]));
  await press("Send"); const s = sentNow(SEND), id = (s.body as { id: string }).id; assert.match(id, /^[0-9a-f-]{36}$/); assert.equal(words().value, ""); has("Sending…"); await put(words(), "newer"); await s.answer({ id, content: "for A", createdAt: when(9), readAt: null, senderUserId: "u1", senderClientId: null }, 201); assert.equal(words().value, "newer"); has("for A"); not("Sending…");
  await pick("Person B"); assert.equal(words().value, "for B");
});

test("Sending: no answer = the same message with the same id again, never a second one; seen in the chat = arrived", async () => {
  await open(<DirectChat kind="team" unread={null} />); await waiting(TEAM).answer([human("A")]); await pick("Person A"); await waiting(THREAD).answer(part([])); await put(words(), "once"); await press("Send"); const one = sentNow(SEND); await one.cut(); has("Trying again");
  await tick(3100); const two = sentNow(SEND); assert.deepEqual(two.body, one.body); const id = (two.body as { id: string }).id; await two.answer({}, 502);
  await see(false); await see(true); await waiting(THREAD).answer(part([dm(1, "boss", { id, content: "once" })])); assert.equal(count("once"), 1); not("Trying again");
  await put(words(), "bad"); await press("Send"); await sentNow(SEND).answer({ message: "This person is not in your studio" }, 404); has("Not sent. This person is not in your studio"); await put(words(), "typed"); await press("Edit"); assert.equal(words().value, "bad\ntyped"); not("Not sent.");
});

test("Member and client chats: a failed first read says so; older, drafts and sending work the same", async () => {
  await open(<MemberChat />); await waiting("/member/admin-chat").answer({}, 500); has("your messages"); not("No messages yet"); await press(/again/i); await waiting("/member/admin-chat").answer(part([dm(8)], { older: true })); await press("Load older messages"); await waiting("/member/admin-chat", { before: "m8" }).answer(part([dm(7)])); has("words 7.", "words 8.");
  await act(async () => root.unmount()); document.body.innerHTML = ""; let left = -1; const path = "/public/portal/tok/messages";
  await open(<PortalChat token="tok" brand="#000000" companyName="Made" onRead={n => { left = n; }} />); await waiting(path).cut(); has("Your messages did not load."); assert.equal(left, -1); await press("Load it again"); await waiting(path).answer(part([dm(3)], { older: true, unread: 2 })); assert.equal(left, 2);
  await press("Load older messages"); await waiting(path, { before: "m3" }).answer(part([dm(2)], { unread: 0 })); assert.equal(left, 0); await put(words(), "hello"); await press("Send"); await sentNow(path).answer({ message: "Messages are turned off by the studio." }, 403); has("Not sent. Messages are turned off by the studio.");
});

test("The newest part laid over what is here: nothing is lost, and a hole is never hidden", () => {
  const t = (...n: number[]) => n.map(i => ({ id: `m${i}`, createdAt: when(i), content: "" })), ids = (x: { list: { id: string }[] }) => x.list.map(m => m.id).join();
  assert.equal(ids(withNewest({ list: t(1, 2, 3, 9), older: true }, { list: t(3, 4), older: true })), "m1,m2,m3,m4,m9"); const hole = withNewest({ list: t(1, 2), older: false }, { list: t(50, 51), older: true }); assert.deepEqual([ids(hole), hole.older], ["m50,m51", true]);
});

const prg = (id: string, more: object = {}) => ({ id, bookingNumber: id, eventName: `Program ${id}`, status: "confirmed", client: { firstName: "Rina" }, unreadCount: 0, ...more });
const pm = (n: number, program: string, more: object = {}) => ({ id: `p${n}`, bookingId: program, content: `said ${n}.`, createdAt: when(n), readBy: [], user: { id: "x", firstName: "Made", lastName: "Up", isOwner: false, memberRoles: [] }, ...more });
const heard = (e: string, x?: unknown) => act(async () => { live.now!.hear(e, x); await new Promise(r => setTimeout(r, 0)); });
const onLine = (event: string) => { const s = live.now!.said.filter(x => x.event === event && !x.done).pop(); assert.ok(s, `nothing asked: ${event}`); return s; };
const told = (event: string, d: unknown) => act(async () => { onLine(event).answer(d); await new Promise(r => setTimeout(r, 0)); });
const PROGRAMS = "/chat/bookings", openPrograms = async () => { await open(<ProgramsChat unread={null} />); await waiting(PROGRAMS).answer([prg("P", { unreadCount: 2 }), prg("Q")]); await heard("connect"); };

test("Program chat: each answer belongs to its question; an empty one too; failed = said, with a retry", async () => {
  await openPrograms(); await pick("Program P"); const p = onLine("join_booking"); await pick("Program Q"); await told("join_booking", { bookingId: "Q", messages: [], older: false }); has("No messages yet");
  await act(async () => p.answer({ bookingId: "P", messages: [pm(1, "P")], older: false })); not("said 1."); await pick("Program P"); await told("join_booking", { error: "x" }); has("The messages did not load."); await press("Load it again"); await told("join_booking", { bookingId: "P", messages: [pm(1, "P")], older: true }); has("said 1.");
  await press("Load older messages"); const o = onLine("load_more"); await pick("Program Q"); await act(async () => o.answer({ bookingId: "P", messages: [], older: false })); await told("join_booking", { bookingId: "Q", messages: [pm(5, "Q")], older: true }); has("Load older messages", "said 5."); await press("Load older messages"); await act(async () => onLine("load_more").late()); has("The older messages did not load.");
});

test("Program chat: read is told for what was seen, counted when the server wrote it; not while the chat is hidden", async () => {
  phone(true); try {
    await openPrograms(); await pick("Program P"); await told("join_booking", { bookingId: "P", messages: [pm(1, "P"), pm(2, "P", { readBy: [me()] })], older: false }); assert.deepEqual(onLine("mark_read").body, { bookingId: "P", messageIds: ["p1"] }); const row = () => [...document.querySelectorAll("button")].find(b => b.textContent!.includes("Program P"))!.textContent!; assert.ok(row().endsWith("2"));
    await told("mark_read", { ok: true, unread: 1 }); assert.ok(row().endsWith("1")); await press("Back to the list"); const n = live.now!.said.filter(x => x.event === "mark_read").length; await heard("new_message", pm(3, "P")); assert.equal(live.now!.said.filter(x => x.event === "mark_read").length, n); await pick("Program P"); has("said 3."); assert.deepEqual(onLine("mark_read").body, { bookingId: "P", messageIds: ["p3"] });
  } finally { phone(false); }
});

test("Program chat: a break keeps what is loaded and what was written; the same message goes once when it is back", async () => {
  await openPrograms(); await pick("Program P"); await told("join_booking", { bookingId: "P", messages: [pm(5, "P"), pm(6, "P")], older: true }); await press("Load older messages"); await told("load_more", { bookingId: "P", messages: [pm(4, "P")], older: false });
  await put(words(), "mine"); await press("Send"); const id = onLine("send_message").body.id; await act(async () => onLine("send_message").late()); await heard("disconnect", "transport close"); has("No live connection now", "said 4.", "mine"); await heard("connect"); has("said 4."); await told("join_booking", { bookingId: "P", messages: [pm(6, "P"), pm(7, "P")], older: true }); has("said 4.", "said 5.", "said 7."); not("Load older");
  assert.equal(onLine("send_message").body.id, id); await told("send_message", { ok: true, message: pm(8, "P", { id, content: "mine", readBy: [me()] }) }); await heard("new_message", pm(8, "P", { id, content: "mine", readBy: [me()] })); assert.equal(count("mine"), 1); await heard("message_deleted", { bookingId: "P", id: "p5" }); not("said 5.");
});

// ─── The client's portal ─────────────────────────────────────────────────────

const PT = "/public/portal/tok", NOW = () => ({ now: new Date().toISOString(), offset: 360 });
const madeFiles = (more: object = {}) => ({ fullyPaid: true, dueAmount: 0, r2Files: [], links: [], driveFolderUrl: null, note: null, drive: { photos: 2, films: 0, other: 0, bytes: 2 }, seenAt: null, added: 2, until: null, over: false, ...more });
const madeBooking = (id: string, more: object = {}) => ({ id, bookingNumber: id, eventName: `Event ${id}`, eventDate: "2031-05-01", status: "confirmed", deliveryStatus: "booked", grandTotal: 1000, paidAmount: 400, currency: "BDT", days: [], delivery: null, cover: null, corrections: null, ...more });
const doneOne = (id: string, more: object = {}, files: object = {}) => madeBooking(id, { eventDate: "2026-01-01", status: "delivered", deliveryStatus: "delivered", paidAmount: 1000, delivery: madeFiles(files), ...more });
const madePortal = (more: object = {}, company: object = {}) => ({ client: { firstName: "Rina" }, company: { name: "Made Studio", currency: "BDT", phone: null, buttons: [], ...company }, bookings: [madeBooking("B1")], quotes: [], invoices: [], payments: [], refunds: [], contracts: [], money: [{ currency: "BDT", paid: 400, due: 600, total: 1000 }], unread: 0, clock: NOW(), ...more });
const TOK = Promise.resolve({ token: "tok" });
const openPortal = async (q = "") => { goTo(`/portal/tok${q}`); await open(<PortalPage params={TOK} />); await tick(5); };
const bothParts = async (photos: unknown = [], music: unknown = []) => { await waiting(`${PT}/photos`).answer(photos); await waiting(`${PT}/music`).answer(music); };
const back = async () => { const real = Date.now; Date.now = () => real() + 60_000; try { await act(async () => { w.dispatchEvent(new w.Event("focus")); await new Promise(r => setTimeout(r, 0)); }); } finally { Date.now = real; } };
const DEAD = { statusCode: 404, message: "Portal link is invalid or has been deactivated" };

test("Portal: no internet, a busy server or a strange answer is not a dead link; only StuPanel's own word is", async () => {
  await openPortal(); await waiting(PT).cut(); has("Your page did not open", "Check your internet"); not("isn't working");
  await press("Try again"); await waiting(PT).answer({ message: "x" }, 503); has("Your page did not open"); await press("Try again"); await waiting(PT).answer({ message: "Application not found" }, 404); has("Your page did not open"); not("isn't working");
  await press("Try again"); await waiting(PT).answer({ half: true }); has("Your page did not open"); await press("Try again"); await waiting(PT).answer(madePortal()); has("Hi Rina"); not("did not open");
});

test("Portal: a dead, a replaced and a locked link each say what they are", async () => {
  await openPortal(); await waiting(PT).answer(DEAD, 404); await waiting("/public/link-card").answer({ paused: false }); has("This link isn't working"); not("Try again");
  await act(async () => root.unmount()); document.body.innerHTML = ""; await openPortal(); await waiting(PT).answer({ code: "PORTAL_LINK_RETIRED" }, 410); await waiting(`${PT}/meta`).answer({ active: false, studio: { name: "Made Studio" } }); has("This link is no longer active");
  await act(async () => root.unmount()); document.body.innerHTML = ""; await openPortal(); await waiting(PT).answer({ code: "PORTAL_LOCKED" }, 401); await waiting(`${PT}/meta`).answer({ active: true, studio: { name: "Made Studio" } }); has("Enter the access code Made Studio sent you.");
  await put(document.querySelector("#portal-code"), "1234"); await act(async () => { document.querySelector("form")!.dispatchEvent(new w.Event("submit", { bubbles: true, cancelable: true })); }); await sentNow(`${PT}/unlock`).answer({ session: "S1" });
  const a = waiting(PT); assert.equal(a.headers["X-Portal-Session"], "S1"); await a.answer(madePortal()); has("Hi Rina");
});

test("Portal: a refresh that fails keeps the page and says from when it is; a late older answer changes nothing", async () => {
  await openPortal(); await waiting(PT).answer(madePortal()); await bothParts(); has("Event B1");
  await back(); await waiting(PT).cut(); has("could not be loaded again. What you see is from", "Event B1"); not("Nothing to do right now");
  await press("Load it again"); const old = waiting(PT); await press("Load it again"); await waiting(PT).answer(madePortal({ bookings: [madeBooking("B2")] })); has("Event B2"); not("could not be loaded again");
  await old.answer(madePortal({ bookings: [madeBooking("B9")] })); has("Event B2"); not("Event B9");
  await back(); await waiting(PT).answer(DEAD, 404); await waiting("/public/link-card").answer({ paused: false }); has("This link isn't working");
});

const album1 = (id: string, more: object = {}) => ({ id, title: `Album ${id}`, status: "open", deadline: null, bookingId: "B1", program: "Event B1", photos: 9, picked: 0, covers: [], albums: [], submittedAt: null, ...more });
const songsOf = (more: object = {}) => ({ bookingId: "B1", program: "Event B1", eventDate: null, status: "open", parts: [{ key: "h", label: "Holud film", kind: "custom" }, { key: "w", label: "Wedding film", kind: "custom" }], perPart: 3, picks: {}, counts: { total: 0, filled: 0, parts: 2, empty: [] }, ideas: {}, groups: {}, clientNote: null, submittedAt: null, reopenRequestedAt: null, ...more });
const navBadge = () => [...document.querySelectorAll("nav[aria-label=Portal] button")].find(b => b.textContent!.startsWith("Home"))!.textContent!.slice(4);

test("Portal: photos and music come on their own; 'nothing to do' only when both are known", async () => {
  await openPortal(); await waiting(PT).answer(madePortal()); has("Checking what is next"); not("Nothing to do right now");
  await waiting(`${PT}/photos`).answer({}, 500); not("Nothing to do right now", "Checking"); has("Your album photos did not load, so something you need to do may be missing here."); assert.equal(navBadge(), "");
  await waiting(`${PT}/music`).answer([songsOf()]); has("Choose your songs"); assert.equal(navBadge(), "1+");
  await press("Load it again"); assert.equal(asks.filter(a => !a.done).length, 1); await waiting(`${PT}/photos`).answer([album1("g1")]); has("Choose your album photos", "Choose your songs"); not("did not load"); assert.equal(navBadge(), "2");
  await back(); await waiting(PT).answer(madePortal()); await waiting(`${PT}/photos`).answer([]); await waiting(`${PT}/music`).cut(); has("Your music could not be checked again. What you see is from before.", "Choose your songs"); not("Nothing to do right now");
  await press("Load it again"); await waiting(`${PT}/music`).answer([]); has("Nothing to do right now");
});

test("Portal money: Home and Money show the same sums, each currency by itself", async () => {
  const money = [{ currency: "BDT", paid: 2500, due: 3500, total: 6000 }, { currency: "USD", paid: 172, due: 340, total: 512 }];
  await openPortal(); await waiting(PT).answer(madePortal({ money })); has("Paid ৳2,500 of ৳6,000", "৳3,500 left", "Paid $172 of $512", "$340 left"); not("৳2,672", "৳3,840");
  await act(async () => goTo("/portal/tok?v=money")); has("You've paid৳2,500and $172", "Still to pay৳3,500and $340");
  await waiting(`${PT}/payments`).answer({ rows: [], next: null }); has("Every payment the studio records shows here.");
});

const moneyRow = (id: string, more: object = {}) => ({ id, kind: "payment", amount: 10, currency: "BDT", date: "2031-01-05", bookingId: "B1", method: "cash", reference: null, ...more });
test("Portal payments: older ones come page by page, once each, in their own currency; a page that fails says so", async () => {
  await openPortal("?v=money"); await waiting(PT).answer(madePortal()); await waiting(`${PT}/payments`).cut(); has("Your payments did not load."); not("Every payment the studio records");
  await press("Load it again"); await waiting(`${PT}/payments`).answer({ rows: [moneyRow("a", { amount: 111 }), moneyRow("r", { kind: "refund", currency: "USD", amount: 5 })], next: "c1" }); has("৳111 received", "$5 given back to you", "Event B1 · Cash");
  await press("Show older payments"); await waiting(`${PT}/payments`, { after: "c1" }).answer({}, 500); has("The older payments did not load.", "৳111 received"); await press("Try again");
  await waiting(`${PT}/payments`, { after: "c1" }).answer({ rows: [moneyRow("a", { amount: 111 }), moneyRow("b", { amount: 222 })], next: null }); has("৳222 received"); assert.equal(count("৳111 received"), 1); not("Show older");
  // The portal is read again: the list too, as far as it was open.
  await back(); await waiting(PT).answer(madePortal()); await waiting(`${PT}/payments`, { after: "" }).answer({ rows: [moneyRow("n", { amount: 333 }), moneyRow("a", { amount: 111 })], next: "c2" }); has("৳222 received"); not("৳333"); await waiting(`${PT}/payments`, { after: "c2" }).answer({ rows: [moneyRow("b", { amount: 222 })], next: null }); has("৳333 received", "৳222 received");
});

test("Portal dates: the studio's day counts, also on a phone in another country and across midnight there", async () => {
  // 31 May 20:30 in UTC is 1 June in Bangladesh.
  const real = Date.now, at = Date.parse("2031-05-31T20:30:00Z"); let now = at; Date.now = () => now;
  try {
    const clock = () => ({ now: new Date(now).toISOString(), offset: 360 });
    await openPortal(); await waiting(PT).answer(madePortal({ clock: clock(), bookings: [madeBooking("B1", { eventDate: "2031-06-01" })], quotes: [{ id: "q", quoteNumber: "QT-1", status: "sent", grandTotal: 5, currency: "BDT", validUntil: "2031-05-31", publicToken: "q", createdAt: "2031-05-01" }] }));
    await bothParts([album1("g1", { deadline: "2031-06-01T17:59:00Z" }), album1("g2", { deadline: "2031-05-31T17:59:00Z" })]); has("last day today"); not("QT-1"); assert.equal(navBadge(), "1");
    await act(async () => root.unmount()); document.body.innerHTML = ""; setStudioClock({ now: new Date(now).toISOString(), offset: 360 }); assert.equal(studioDay(), "2031-06-01");
    // The device's own clock is two days behind: the server's counts.
    now = at - 2 * 864e5; setStudioClock({ now: new Date(at).toISOString(), offset: 360 }); assert.equal(studioDay(), "2031-06-01"); now += 22 * 36e5; assert.equal(studioDay(), "2031-06-02");
    // In words, on a phone in Los Angeles: a calendar day stays that day, a moment is the studio's day then.
    const tz = process.env.TZ; process.env.TZ = "America/Los_Angeles"; try { assert.deepEqual(["2031-06-01T00:00:00.000Z", "2031-06-01", "2031-05-31T20:30:00.000Z", "x", null].map(studioDate), ["1 Jun 2031", "1 Jun 2031", "1 Jun 2031", "—", "—"]); } finally { if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz; }
  } finally { Date.now = real; setStudioClock(NOW()); }
});

const asked1 = (note: string) => ({ enabled: true, limit: 2, items: [{ type: "teaser", label: "Teaser", state: "open", used: 1, left: 1, open: { id: "c1", note, at: "2031-01-05T10:00:00Z" }, last: null }] });
const fresh1 = { enabled: true, limit: 2, items: [{ type: "teaser", label: "Teaser", state: "can_ask", used: 0, left: 2, open: null, last: null }] };
const withFix = (c: object | null, more: object = {}) => madePortal({ bookings: [doneOne("B1", { corrections: c, ...more }, { drive: { photos: 0, films: 0, other: 0, bytes: 0 }, links: [{ id: "l1", title: "Film", url: "https://x.test/1" }] })] });
const fixNote = () => document.querySelector("textarea") as HTMLTextAreaElement, FIX = `${PT}/bookings/B1/corrections`;

test("Changes: 'being changed' is what the server says; the studio's answer and the count follow it", async () => {
  await openPortal("?p=B1&t=files"); await waiting(PT).answer(withFix(fresh1)); has("2 changes left"); await press("Ask for a change"); await put(fixNote(), "Please use the other song"); await press(/^Send to the team/); not("Being changed");
  await sentNow(FIX).answer({ ok: true, corrections: asked1("Please use the other song") }); has("Being changed", "Please use the other song"); assert.equal(fixNote(), null);
  await back(); await waiting(PT).answer(withFix({ enabled: true, limit: 2, items: [{ type: "teaser", label: "Teaser", state: "can_ask", used: 0, left: 2, open: null, last: { status: "declined", note: "x", reply: "That song is not free", at: "2031-01-06" } }] })); has("That song is not free", "2 changes left"); not("Being changed");
  await back(); await waiting(PT).answer(withFix(null, { correctionsFailed: true })); has("Your change requests did not load.");
});

test("Changes: a refusal or no answer keeps the note, and the server is asked what is so", async () => {
  await openPortal("?p=B1&t=files"); await waiting(PT).answer(withFix(fresh1)); await press("Ask for a change"); await put(fixNote(), "Please use the other song"); await press(/^Send to the team/);
  await sentNow(FIX).answer({ message: "All 2 changes for Teaser are used." }, 400); has("All 2 changes for Teaser are used."); assert.equal(fixNote().value, "Please use the other song"); await waiting(PT).answer(withFix(fresh1)); assert.equal(fixNote().value, "Please use the other song");
  await press(/^Send to the team/); await sentNow(FIX).cut(); has("we are checking"); assert.equal(fixNote().value, "Please use the other song"); await waiting(PT).answer(withFix(asked1("Please use the other song"))); assert.equal(fixNote(), null); has("Being changed");
});

const FILES_AT = `${PT}/files/B1`, shownNow = () => (sentNow(`${FILES_AT}/seen`).body as { shown: unknown }).shown;
const byName = (n: string) => [...document.querySelectorAll("h1,h2,h3,p,span")].some(e => e.textContent === n);
const withDrive = (files: object = {}) => madePortal({ bookings: [doneOne("B1", {}, files)] });

test("Files: asked for again each time; another file in the same number, a new name and an empty list all show", async () => {
  await openPortal("?p=B1&t=files"); await waiting(PT).answer(withDrive()); const film = (id: string, name: string) => ({ id, name, type: "video/mp4", size: 1, path: "" });
  await waiting(FILES_AT).answer({ files: [film("a", "First film.mp4"), film("b", "Second film.mp4")], mark: "M1", look: null, shareToken: null }); has("First film", "Second film"); assert.deepEqual(shownNow(), { drive: "M1", stored: [], links: [] });
  await sentNow(`${FILES_AT}/seen`).answer({ ok: true, seenAt: "2031-01-01T00:00:00Z", added: 0, changed: false });
  // The same number of files: one is another one, one has a new name, and the family link is on now.
  await back(); await waiting(PT).answer(withDrive({ seenAt: "x", added: 1 })); has("First film"); await waiting(FILES_AT).answer({ files: [film("a", "Renamed film.mp4"), film("c", "Third film.mp4")], mark: "M2", look: null, shareToken: "FAM" }); has("Renamed film", "Third film", "/d/FAM"); not("First film", "Second film"); assert.equal((shownNow() as { drive: string }).drive, "M2");
  await back(); await waiting(PT).answer(withDrive()); await waiting(FILES_AT).cut(); has("could not be checked again. What you see is from before.", "Third film");
  await press("Load it again"); await waiting(FILES_AT).answer({ files: [], mark: "M0", look: null, shareToken: null }); has("There are no files here right now"); not("did not load", "Third film");
  await act(async () => goTo("/portal/tok?p=B1&t=overview")); await act(async () => goTo("/portal/tok?p=B1&t=files")); await waiting(FILES_AT).answer({}, 503); has("could not be checked again");
  assert.ok(!byName("The files did not load"));
});

test("Files: a first list that does not come is 'did not load', never 'no files'; not open any more asks the portal", async () => {
  await openPortal("?p=B1&t=files"); const at2 = (l: object) => madePortal({ bookings: [doneOne("B7", {}, l)] }); goTo("/portal/tok?p=B7&t=files"); await waiting(PT).answer(at2({})); await waiting(`${PT}/files/B7`).answer({}, 503); has("The files did not load"); not("no files here");
  await press("Try again"); await waiting(`${PT}/files/B7`).answer({ code: "DELIVERY_LOCKED" }, 403); await waiting(PT).answer(at2({ fullyPaid: false, dueAmount: 600 })); has("Pay the rest and they open here");
});

const store = (id: string) => ({ id, fileName: `${id}.jpg`, mimeType: "image/jpeg", fileSize: 1, folderName: null, viewUrl: "https://x.test/v", downloadUrl: "https://x.test/d" });
test("Files in StuPanel's storage: seen once they are on the screen and the server says so; what is left stays new", async () => {
  const only = (l: object) => madePortal({ bookings: [doneOne("B1", {}, { drive: { photos: 0, films: 0, other: 0, bytes: 0 }, r2Files: [store("s1"), store("s2")], added: 2, ...l })] });
  await openPortal(); await waiting(PT).answer(only({})); await bothParts(); has("Your photos are ready"); assert.ok(!asks.some(a => a.path.endsWith("/seen")));
  await see(false); await act(async () => goTo("/portal/tok?p=B1&t=files")); assert.ok(!asks.some(a => a.path.endsWith("/seen"))); await see(true); assert.deepEqual(shownNow(), { drive: null, stored: ["s1", "s2"], links: [] });
  await sentNow(`${FILES_AT}/seen`).cut(); await act(async () => goTo("/portal/tok")); has("Your photos are ready");
  await act(async () => goTo("/portal/tok?p=B1&t=files")); await sentNow(`${FILES_AT}/seen`).answer({ ok: true, seenAt: "2031-01-01T00:00:00Z", added: 1, changed: false }); await act(async () => goTo("/portal/tok")); has("A new file is here"); not("Your photos are ready");
  await act(async () => goTo("/portal/tok?p=B1&t=files")); await sentNow(`${FILES_AT}/seen`).answer({ ok: true, seenAt: "2031-01-01T00:00:00Z", added: 0, changed: true }); assert.ok(waiting(PT), "the list changed meanwhile: read again");
});

const PH = "/public/select/photos/L1", MARKS = `${PH}/marks`;
const shot = (id: string, more: object = {}) => ({ id, a: "A", n: `${id}.jpg`, w: 1, h: 1, m: null, no: null, hl: false, f: null, d: null, ...more });
const chooserData = (more: object = {}) => ({ id: "G1", title: "Made album", status: "open", deadline: null, welcome: null, allowNotes: true, clientNote: null, submittedAt: null, takenAt: null, reopenRequestedAt: null, studio: "Made Studio", canChange: true, lockedWhy: "", cover: null, coverId: null, coverUrl: null, albums: [{ id: "A", name: "Main", minPicks: null, maxPicks: 2, allowExtra: false, limit: "2", picked: 0 }], photos: [shot("p1"), shot("p2"), shot("p3")], newCount: 0, ...more });
const putNow = (path: string) => { const a = asks.filter(x => !x.done && x.method === "PUT" && x.path === path).pop(); assert.ok(a, `nothing saved to ${path}`); return a; };
let closed = 0;
const openChooser = async (d = chooserData()) => { closed = 0; sessionStorage.clear(); await open(<Chooser api={linkPhotoApi("L1")} brand="#5B3FD0" onClose={() => { closed++; }} />); await waiting(PH).answer(d); await tick(20); await press(/^(Start|Continue) choosing/); await tick(450); };
const tapPhoto = (n: number) => act(async () => { ([...document.querySelectorAll('[data-pid] button[aria-label="Choose"]')][n] as HTMLButtonElement).click(); });
const closeIt = () => press("Close"), marksOf = (a: { body: unknown }) => (a.body as { changes: { id: string; mark: string }[] }).changes.map(c => `${c.id}:${c.mark}`);

test("Photo choosing: closing waits for the save; when it fails nothing closes until it is saved or given up", async () => {
  await openChooser(); await tapPhoto(0); await closeIt(); assert.equal(closed, 0); await putNow(MARKS).cut(); has("One change is not saved yet", "Check your internet"); assert.equal(closed, 0);
  await press("Stay here"); not("Stay here"); has("We keep trying"); await tapPhoto(1); const box = sessionStorage.getItem(`sp-unsaved:http://localhost/v1${PH}`)!; assert.ok(box.includes("p1") && box.includes("p2"));
  await closeIt(); await putNow(MARKS).answer({}, 500); has("2 changes are not saved yet"); await press(/^Try again/); const a = putNow(MARKS); assert.deepEqual(marksOf(a).sort(), ["p1:selected", "p2:selected"]); await a.answer({ refused: [], albums: [] }); assert.equal(closed, 1); assert.equal(sessionStorage.length, 0);
});

test("Photo choosing: given up only when the client says so; a refresh is asked about first", async () => {
  await openChooser(); await tapPhoto(0); await closeIt(); await putNow(MARKS).cut();
  const e = new w.Event("beforeunload", { cancelable: true }); w.dispatchEvent(e); assert.ok(e.defaultPrevented); await press("Close without saving"); assert.equal(closed, 1); assert.equal(sessionStorage.length, 0);
});

test("Photo choosing: what was not saved is back after a refresh, and goes out", async () => {
  await openChooser(); await tapPhoto(0); await tick(620); await putNow(MARKS).cut(); const left = sessionStorage.getItem(`sp-unsaved:http://localhost/v1${PH}`)!;
  await act(async () => root.unmount()); document.body.innerHTML = ""; asks = []; sessionStorage.setItem(`sp-unsaved:http://localhost/v1${PH}`, left);
  await open(<Chooser api={linkPhotoApi("L1")} brand="#5B3FD0" onClose={() => {}} />); await waiting(PH).answer(chooserData()); await tick(640); const a = putNow(MARKS); assert.deepEqual(marksOf(a), ["p1:selected"]); await a.answer({ refused: [], albums: [] }); assert.equal(sessionStorage.length, 0);
});

test("Photo choosing: StuPanel says no (sent from another phone): said, kept until the client decides, and not sent again and again", async () => {
  await openChooser(); await tapPhoto(0); await tick(620); await putNow(MARKS).answer({ message: "You sent your choice to the studio. Ask them if you need a change." }, 400);
  await waiting(PH).answer(chooserData({ status: "submitted", canChange: false, photos: [shot("p1"), shot("p2", { m: "selected" }), shot("p3")] })); has("You sent your choice to the studio.", "One change you made here is not saved."); await tick(50); assert.ok(!asks.some(x => !x.done && x.method === "PUT"));
  await closeIt(); has("Close without saving"); await press("Stay here"); await press("Discard"); not("not saved"); await waiting(PH).answer(chooserData({ status: "submitted", canChange: false })); await closeIt(); assert.equal(closed, 1);
});

const MU = "/public/select/music/M1", ids = (a: { body: unknown }, k = "h") => ((a.body as { picks: Record<string, { youtubeId: string }[]> }).picks[k] ?? []).map(x => x.youtubeId).join();
const idea = (id: string) => ({ youtubeId: id, title: `Song ${id}`, thumb: "", url: "" });
const withIdeas = (more: object = {}) => songsOf({ groups: { h: [{ id: "g", name: "Picks", kind: "picked", songs: ["one", "two", "three"].map(idea) }], w: [] }, ...more }) as never;
const openMusic = async (m = withIdeas(), more: object = {}) => { closed = 0; await open(<PortalMusic api={linkMusicApi("M1")} music={m} brand="#5B3FD0" autoOpen onChanged={() => { closed++; }} {...more} />); };
const addIt = (id: string) => press(`Add: Song ${id}`);

test("Music: saves go one after the other, the newest last; nothing newer is lost", async () => {
  sessionStorage.clear(); await openMusic(); await addIt("one"); await tick(720); const a = putNow(MU); assert.equal(ids(a), "one"); has("Saving…");
  await addIt("two"); await tick(720); assert.equal(asks.filter(x => x.method === "PUT").length, 1, "one at a time"); await a.answer({ picks: {}, songOnce: false }); await tick(5); const b = putNow(MU); assert.equal(ids(b), "one,two"); const n = (x: typeof a) => (x.body as { turn: { by: string; n: number } }).turn; assert.ok(n(b).n > n(a).n && n(a).by === n(b).by);
  has("Song one", "Song two"); await b.answer({ picks: {}, songOnce: false }); await tick(5); has("Saved"); assert.equal(sessionStorage.length, 0); await press("Close"); assert.equal(closed, 1);
});

test("Music: closing waits for the last save; not saved = ask, with the songs kept", async () => {
  sessionStorage.clear(); await openMusic(); await addIt("one"); await press("Close"); assert.equal(closed, 0); await putNow(MU).cut(); has("Your last change is not saved yet", "Close without saving"); await press("Stay here"); has("We keep trying", "Song one");
  await act(async () => { w.dispatchEvent(new w.Event("online")); await new Promise(r => setTimeout(r, 0)); }); await putNow(MU).answer({}, 502); await press("Close"); await putNow(MU).cut(); await press(/^Try again/); const a = putNow(MU); assert.equal(ids(a), "one"); await a.answer({ picks: {} }); await tick(5); assert.equal(closed, 1); assert.equal(sessionStorage.length, 0);
});

test("Music: what was not saved is back after a refresh; sending waits for it", async () => {
  sessionStorage.clear(); sessionStorage.setItem(`sp-unsaved:http://localhost/v1${MU}`, JSON.stringify({ picks: { h: [{ ...idea("one"), from: "studio" }] }, note: "soft" }));
  await openMusic(); await press(/^Next video/); await press(/^Review & send/); has("Song one"); await press(/^Send to the studio/); const a = putNow(MU); assert.equal(ids(a), "one"); assert.equal((a.body as { clientNote: string }).clientNote, "soft"); assert.ok(!asks.some(x => x.path.endsWith("/submit")));
  await a.answer({ picks: {} }); await tick(5); await sentNow(`${MU}/submit`).cut(); has("Not sent. Check your internet"); not("Sent to the studio!"); await press(/^Send to the studio/); await tick(5); await sentNow(`${MU}/submit`).answer({ status: "submitted", submittedAt: "2031-01-05T00:00:00Z" }); has("Sent to the studio!");
});

test("Music: sent from another phone, or an answer that got lost: shown as it is, the client's own words kept", async () => {
  sessionStorage.clear(); let again = 0, now = withIdeas(), set: (m: never) => void = () => {};
  function Page() { const [m, s] = useState(now); React.useEffect(() => { set = s as never; }, []); return <PortalMusic api={linkMusicApi("M1")} music={m} brand="#5B3FD0" autoOpen onChanged={() => {}} onRefresh={() => { again++; }} />; }
  await open(<Page />); await addIt("one"); await tick(720); await putNow(MU).answer({ message: "Your choices are already sent." }, 400); assert.equal(again, 1); has("Your choices are already sent. Your last change is not saved."); await tick(50); assert.equal(asks.filter(x => x.method === "PUT").length, 1);
  now = withIdeas({ status: "submitted", picks: { h: [{ ...idea("two"), from: "studio" }] }, counts: { total: 1, filled: 1, parts: 2, empty: [] } }); await act(async () => set(now)); has("Your songs are with the studio"); await press("Discard"); has("Song two"); not("not saved");
  await press("Ask to change"); await put(document.querySelector("textarea"), "another song please"); await press("Send request"); await sentNow(`${MU}/reopen`).cut(); has("Your request was not sent."); assert.equal((document.querySelector("textarea") as HTMLTextAreaElement).value, "another song please");
  await press("Send request"); await sentNow(`${MU}/reopen`).answer({ message: "Your choices are still open — you can change them now." }, 400); assert.equal(again, 2); await act(async () => set(withIdeas())); not("Your songs are with the studio"); has("Your choices");
});

// ─── The website: editor, visitors, domain and the public form ───────────────

import WebsitePage from "../src/app/(app)/website/page";
import { settled } from "../src/app/(app)/website/draft-keeper";
import { ContactForm as FormOnSite, type SiteData } from "./site-form";
import { clearBuild, hasBuild } from "../src/lib/site-pick";
import { extraCost, offerRows, type SiteOffer } from "../src/lib/site-offer-kit";
import { slimSite } from "../src/lib/site-slim";
import { FeedbackHost } from "../src/components/feedback";

const SITE = "/site";
const words0 = { script: "", headline: "First words", kicker: "", intro: "", heroPhotos: [], slides: [], events: [], aboutTitle: "", aboutText: "", aboutPhoto: null, team: [], filmUrl: "", filmTitle: "", filmPhoto: null, albums: [], films: [], stories: [], reviews: [], faqs: [], offers: [], hide: [], phone: "", whatsapp: "", email: "", address: "", hours: "", facebook: "", instagram: "", youtube: "", footerLine: "", showPackages: false };
const pictureOf = (id: string) => ({ id, url: `https://x.test/${id}`, thumbUrl: null, width: 3, height: 2, blur: "" });
const madeSite = (rev: string, content: object = {}, more: object = {}) => ({ slug: "made", theme: "gold", content: { ...words0, ...content }, published: { theme: "gold", content: words0 }, rev, isPublished: true, publishedAt: "2031-01-01T00:00:00Z", hasChanges: false, photos: [], photoLimit: 10, studio: { name: "Made Studio", logoUrl: null }, customDomain: null, customDomainState: null, ...more });
const sentAs = (method: string, path: string) => { const a = asks.filter(x => !x.done && x.method === method && x.path === path).pop(); assert.ok(a, `no ${method} ${path}; waiting: ${asks.filter(x => !x.done).map(x => `${x.method} ${x.path}`).join(", ")}`); return a; };
const none = (method: string, path: string) => assert.ok(!asks.some(x => !x.done && x.method === method && x.path === path), `${method} ${path} was sent`);
const bodyOf = (a: Ask) => a.body as { content: { headline: string; aboutText: string }; base?: string };
const openSite = async (tab: string, site = madeSite("r1")) => { w.history.replaceState(null, "", `/website?tab=${tab}`); await open(<><WebsitePage /><FeedbackHost /></>); await waiting(SITE).answer(site); await tick(5); };
const headline = () => [...document.querySelectorAll("textarea, input")].find(e => (e as HTMLInputElement).value.startsWith("First") || e.hasAttribute("data-made")) as HTMLInputElement;
const typeHead = async (v: string) => { const el = headline(); assert.ok(el, "no headline box"); el.setAttribute("data-made", ""); await put(el, v); };
const shut = async () => { await act(async () => root.unmount()); document.body.innerHTML = ""; };

test("Website draft: only an answer makes it saved; a failed save says so, tries again and keeps the words", async () => {
  await openSite("home"); has("Everything is published"); await typeHead("First A"); has("Saving…"); not("Draft saved");
  await tick(720); await sentAs("PATCH", SITE).cut(); has("Not saved yet", "Your last changes are not saved yet", "No answer came."); not("Draft saved");
  const e = new w.Event("beforeunload", { cancelable: true }); w.dispatchEvent(e); assert.ok(e.defaultPrevented);
  await sentAs("PATCH", SITE).answer({}, 502); has("Not saved yet"); await press("Try again"); const a = sentAs("PATCH", SITE); assert.equal(bodyOf(a).content.headline, "First A"); assert.equal(bodyOf(a).base, "r1");
  await a.answer(madeSite("r2", { headline: "First A" })); has("Draft saved"); not("Not saved yet", "Try again"); assert.equal(sessionStorage.length, 0);
});

test("Website draft: after a lost answer the same draft goes first, then the newer words on top of it", async () => {
  await openSite("home"); await typeHead("First A"); await tick(720); const lost = sentAs("PATCH", SITE); await typeHead("First AB"); await lost.cut();
  await press("Try again"); const one = sentAs("PATCH", SITE); assert.equal(bodyOf(one).content.headline, "First A"); assert.equal(bodyOf(one).base, "r1"); await one.answer(madeSite("r2", { headline: "First A" }));
  const two = sentAs("PATCH", SITE); assert.equal(bodyOf(two).content.headline, "First AB"); assert.equal(bodyOf(two).base, "r2"); not("Draft saved"); await two.answer(madeSite("r3", { headline: "First AB" })); has("Draft saved"); assert.equal(headline().value, "First AB");
});

test("Website draft: leaving the page or a refresh brings back what was not saved, and sends it", async () => {
  await openSite("home"); await typeHead("First kept"); await shut(); await sentAs("PATCH", SITE).cut();
  await open(<WebsitePage />); await waiting(SITE).answer(madeSite("r1")); await tick(5); assert.equal(headline().value, "First kept"); await sentAs("PATCH", SITE).cut(); has("Not saved yet");
  // A refresh: nothing is left of this page but what this tab kept.
  const key = Object.keys(sessionStorage).find(k => k.includes("website:"))!, box = sessionStorage.getItem(key)!; await shut(); asks = [];
  localStorage.setItem("access_token", `made-up-${++who}`); sessionStorage.clear(); sessionStorage.setItem(`sp-unsaved:website:made-up-${who}`, box);
  await openSite("home", madeSite("r9", { headline: "First other" })); assert.equal(headline().value, "First kept"); has("are back"); const a = sentAs("PATCH", SITE); assert.equal(bodyOf(a).base, "r1", "on the draft it was made on: StuPanel decides"); await a.answer({ code: "newer_draft", message: "x" }, 409); has("changed in another window"); sessionStorage.clear();
});

test("Website draft: what the server tidied is shown once nobody is typing, and never over newer words", async () => {
  const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b), v = (c: object) => ({ theme: "gold", content: { ...words0, ...c } as never });
  const sent = v({ headline: "A  ", aboutText: "B  " }), got = v({ headline: "A", aboutText: "B" }), newer = { theme: "gold", content: { ...sent.content as object, aboutText: "B  more" } as never };
  assert.deepEqual(settled(newer, sent, got, eq).content, { ...words0, headline: "A", aboutText: "B  more" }); assert.equal(settled(got, got, got, eq), got);
  await openSite("home"); await typeHead("First A  "); headline().focus(); await tick(720); await sentAs("PATCH", SITE).answer(madeSite("r2", { headline: "First A" })); await tick(5); assert.equal(headline().value, "First A  ");
  await act(async () => { headline().blur(); await new Promise(r => setTimeout(r, 5)); }); assert.equal(headline().value, "First A"); await tick(750); none("PATCH", SITE);
});

test("Website: another window was first: nothing is thrown away until the newest is really here", async () => {
  await openSite("home"); await typeHead("First mine"); await tick(720); await sentAs("PATCH", SITE).answer({ code: "newer_draft", message: "x" }, 409); has("changed in another window", "Not saved yet"); await typeHead("First mine 2"); await tick(720); none("PATCH", SITE);
  await press("Show the newest"); await waiting(SITE).cut(); has("could not load. Yours is still on this screen", "changed in another window"); assert.equal(headline().value, "First mine 2"); assert.equal(button("Undo the last change").disabled, false);
  await press("Keep what is on this screen"); const a = sentAs("PATCH", SITE); assert.equal(bodyOf(a).base, undefined); assert.equal(bodyOf(a).content.headline, "First mine 2"); await a.answer(madeSite("r5", { headline: "First mine 2" })); has("Draft saved"); not("another window");
});

test("Website: the newest version replaces the screen, but words typed meanwhile can be brought back", async () => {
  await openSite("home"); await typeHead("First mine"); await tick(720); await sentAs("PATCH", SITE).answer({ code: "newer_draft", message: "x" }, 409);
  await press("Show the newest"); const g = waiting(SITE); await typeHead("First typed meanwhile"); await g.answer(madeSite("r7", { headline: "First of the other" })); assert.equal(headline().value, "First of the other"); has("What you typed meanwhile was not kept"); await press("Undo"); assert.equal(headline().value, "First typed meanwhile");
  await tick(720); assert.equal(bodyOf(sentAs("PATCH", SITE)).base, "r7");
});

const undoAll = async () => { await press(/^Publish \d+ change/); await press("Undo all"); await press("Remove my changes"); };
test("Website: Undo all that fails keeps the changes and the undo steps; a lost answer is looked up", async () => {
  await openSite("home"); await typeHead("First A"); await tick(720); await sentAs("PATCH", SITE).answer(madeSite("r2", { headline: "First A" }));
  await undoAll(); const r = sentAs("POST", `${SITE}/revert`); assert.deepEqual(r.body, { base: "r2" }); await r.answer({}, 500); await waiting(SITE).answer(madeSite("r2", { headline: "First A" }, { hasChanges: true })); has("Your changes are still here"); not("Back to the published version"); assert.equal(headline().value, "First A"); assert.equal(button("Undo the last change").disabled, false);
  await undoAll(); await sentAs("POST", `${SITE}/revert`).cut(); await waiting(SITE).answer(madeSite("r3")); has("Back to the published version"); assert.equal(headline().value, "First words"); assert.equal(button("Undo the last change").disabled, true);
});

test("Website: Publish sends the draft that was looked at; words typed meanwhile stay and wait", async () => {
  await openSite("home"); await typeHead("First A"); await press(/^Publish 1 change/); await press("Publish now"); const s = sentAs("PATCH", SITE); none("POST", `${SITE}/publish`); await typeHead("First AB"); await s.answer(madeSite("r2", { headline: "First A" }));
  const p = sentAs("POST", `${SITE}/publish`); assert.deepEqual(p.body, { base: "r2" }); none("PATCH", SITE); await typeHead("First ABC");
  await p.answer(madeSite("r2", { headline: "First A" }, { published: { theme: "gold", content: { ...words0, headline: "First A" } }, publishedAt: "2031-02-02T00:00:00Z" })); assert.equal(headline().value, "First ABC"); has("waits for the next Publish", "Publish 1 change"); assert.equal(button("Undo the last change").disabled, false);
  await tick(20); const n = sentAs("PATCH", SITE); assert.equal(bodyOf(n).base, "r2"); assert.equal(bodyOf(n).content.headline, "First ABC"); await n.answer(madeSite("r3", { headline: "First ABC" })); has("Draft saved", "Publish 1 change");
});

test("Website: another draft than the one looked at is not published; nor one that is not saved", async () => {
  await openSite("home", madeSite("r1", { headline: "First A" })); await press(/^Publish 1 change/); await press("Publish now"); await sentAs("POST", `${SITE}/publish`).answer({ code: "newer_draft", message: "x" }, 409); await waiting(SITE).answer(madeSite("r8", { headline: "First by another" })); has("nothing was published", "look at it again"); assert.equal(headline().value, "First by another"); not("Visitors now see");
  await typeHead("First B"); await press(/^Publish 1 change/); await press("Publish now"); await sentAs("PATCH", SITE).cut(); has("not saved yet, so nothing was published"); none("POST", `${SITE}/publish`); assert.equal(headline().value, "First B");
});

test("Website: taken offline and online again without touching the draft on the screen", async () => {
  await openSite("address"); await press("Take the website offline"); await press("Take offline"); await sentAs("POST", `${SITE}/unpublish`).answer(madeSite("rX", { headline: "old" }, { isPublished: false })); has("The website is offline", "Put it online");
  await press(/^Put it online$/); await sentAs("POST", `${SITE}/online`).cut(); await waiting(SITE).answer(madeSite("rX", {}, { isPublished: true })); has("online again");
});

const visits = (days: number, n: number) => ({ allowed: true, days, totals: { views: n, visitors: n, contacts: 0, leads: 0 }, before: { views: 0, visitors: 0, leads: 0 }, series: [{ day: "2031-01-01", views: n, visitors: n, contacts: 0, leads: 0 }], top: {}, packages: [] });
const VIS = `${SITE}/visitors`;
test("Visitors: a late answer about 30 days is never under 7 days; a failed load says so", async () => {
  await openSite("visitors"); const late = waiting(VIS, { days: "30" }); await press("7 days"); await late.answer(visits(30, 3030)); not("3,030");
  await waiting(VIS, { days: "7" }).answer({}, 500); has("The visitors of the last 7 days could not load."); not("3,030"); await press("Load it again"); await waiting(VIS, { days: "7" }).answer(visits(7, 707)); has("707");
  await press("Refresh"); has("707"); await waiting(VIS, { days: "7" }).cut(); has("707", "The newest could not load"); await press("Load it again"); await waiting(VIS, { days: "7" }).answer(visits(7, 708)); has("708"); not("could not load");
  // An answer about other days than asked for is no answer.
  await press("3 months"); not("708"); await waiting(VIS, { days: "90" }).answer(visits(30, 909)); not("909"); has("could not load");
});

test("Address: each check is about the address in the box; one that fails can be done again", async () => {
  await openSite("address"); await press("Change address"); const box = () => [...document.querySelectorAll("input")].find(e => e.maxLength === 40)!; await put(box(), "one-name"); has("Checking if this address is free"); await tick(420); const old = waiting(`${SITE}/slug-check`, { slug: "one-name" });
  await put(box(), "two-name"); await tick(420); await old.answer({ slug: "one-name", ok: true, message: "This address is free" }); not("This address is free"); assert.equal(button("Use this address").disabled, true);
  await waiting(`${SITE}/slug-check`, { slug: "two-name" }).cut(); has("We could not check this address."); await press("Check again"); await tick(420); await waiting(`${SITE}/slug-check`, { slug: "two-name" }).answer({ slug: "two-name", ok: true, message: "This address is free" }); has("This address is free"); assert.equal(button("Use this address").disabled, false);
});

const DOM = `${SITE}/domain`, domNow = (more: object = {}) => ({ allowed: true, ready: true, domain: "made.test", main: "made.test", twin: null, state: "live", error: null, checkedAt: "2031-01-01T00:00:00Z", records: [], ...more });
test("Own domain: a load that fails can be tried again; 'could not check' is neither working nor broken", async () => {
  await openSite("address"); await waiting(DOM).cut(); has("Your domain could not load."); await press("Load it again"); await waiting(DOM).answer(domNow()); has("Working", "Last checked");
  await press("Check now"); const c = sentAs("POST", `${DOM}/check`); assert.deepEqual(c.body, { domain: "made.test" }); assert.equal(button("Disconnect domain").disabled, true); await c.cut(); has("Worked when last checked", "Not known now"); not("Stopped working", "Last checked");
  await press("Check again"); await sentAs("POST", `${DOM}/check`).answer(domNow({ error: "Could not check right now. Try again in a minute." })); has("Worked when last checked", "Not known now"); await press("Check again"); await sentAs("POST", `${DOM}/check`).answer(domNow({ error: "Its records no longer point at StuPanel." })); has("Stopped working"); not("Not known now");
});
test("Own domain: a press is for the domain shown; changed meanwhile, the page shows the one of now", async () => {
  await openSite("address"); await waiting(DOM).answer(domNow()); await press("Disconnect domain"); await press("Send code to the owner"); const c = sentAs("POST", `${DOM}/code`); assert.deepEqual(c.body, { domain: "made.test" }); await c.answer({ code: "other_domain", message: "Your domain was changed a moment ago. This is how it is now." }, 409);
  await waiting(DOM).answer(domNow({ domain: "newer.test", main: "newer.test" })); has("newer.test", "changed a moment ago"); not("Send code to the owner");
});

const pics = async (names: string[], type = "image/jpeg") => { const el = document.querySelector('input[type="file"][multiple]') as HTMLInputElement; Object.defineProperty(el, "files", { value: names.map(n => new File(["x"], n, { type })), configurable: true }); await act(async () => { el.dispatchEvent(new w.Event("change", { bubbles: true })); await new Promise(r => setTimeout(r, 5)); }); };
const PHS = `${SITE}/photos`, idOf = (a: Ask) => String((a.body as FormData).get("id"));
test("Photos: nothing is sent when the website is full or over its limit; the limit is asked for first", async () => {
  await openSite("photos", madeSite("r1", {}, { photoLimit: 2, photos: ["a", "b", "c"].map(pictureOf) })); await pics(["1.jpg", "2.jpg"]); none("POST", PHS); await waiting(SITE).answer(madeSite("r1", {}, { photoLimit: 2, photos: ["a", "b", "c"].map(pictureOf) })); await tick(5); none("POST", PHS); has("2 photos did not fit.", "holds 2");
  // Room was made elsewhere.
  await pics(["1.jpg", "2.jpg"]); await waiting(SITE).answer(madeSite("r1", {}, { photoLimit: 2, photos: [pictureOf("a")] })); await tick(5); await sentAs("POST", PHS).answer(pictureOf("n1")); none("POST", PHS); has("1 photo added", "1 photo did not fit.");
});
test("Photos: what failed is counted, and only that is sent again, as the same photo", async () => {
  await openSite("photos"); await pics(["1.jpg", "2.jpg", "3.jpg", "4.txt"].slice(0, 3)); await sentAs("POST", PHS).answer(pictureOf("n1")); await tick(5); const two = sentAs("POST", PHS), id = idOf(two); await two.cut(); await tick(5); await sentAs("POST", PHS).answer({ message: "no" }, 400); await tick(5);
  has("1 photo added", "1 photo did not go through.", "Not a photo we can read: 3.jpg"); await press(/^Try it again/); await tick(5); const again = sentAs("POST", PHS); assert.equal(idOf(again), id); await again.answer(pictureOf("n2")); await tick(5); not("did not go through"); assert.equal(document.querySelectorAll('button[aria-label="Remove this photo"]').length, 2); none("POST", PHS);
});
test("Photos: full in the middle: the rest is not tried, and is counted as not fitting", async () => {
  await openSite("photos"); await pics(["1.jpg", "2.jpg", "3.jpg"]); await sentAs("POST", PHS).answer(pictureOf("n1")); await tick(5); await sentAs("POST", PHS).answer({ code: "photos_full", limit: 1, message: "full" }, 400); await waiting(SITE).answer(madeSite("r1", {}, { photoLimit: 1, photos: [pictureOf("n1")] })); await tick(5); none("POST", PHS); has("2 photos did not fit.", "holds 1"); assert.equal(document.querySelectorAll('button[aria-label="Remove this photo"]').length, 1);
});

// The public form
const made1 = (more: object = {}): SiteOffer => ({ id: "royal", name: "Royal", group: "", tagline: "", cover: null, photos: [], price: 50000, was: null, from: false, badge: "", ends: "", facts: [], days: [{ id: "d1", name: "Wedding", hours: "", team: "" }, { id: "d2", name: "Wedding", hours: "", team: "" }, { id: "d3", name: "Reception", hours: "", team: "" }], gets: [], extras: [{ id: "x1", name: "Drone", price: 1000, perDay: true }, { id: "x2", name: "Album", price: 300 }, { id: "x3", name: "Album", price: 700 }], note: "", faqs: [], hidden: false, src: null, srcAt: "", ...more });
const pub = (offers: SiteOffer[]) => ({ slug: "made", theme: "gold", publishedAt: null, currency: "BDT", studio: { name: "Made Studio", logoUrl: null }, content: { ...words0, offers }, photos: {}, packages: [], addons: [] }) as unknown as SiteData;
const openOnSite = async (page: "contact" | "packages", at: string, offers = [made1()]) => { Object.assign(globalThis, { FormData: w.FormData }); w.history.replaceState(null, "", at); await open(<FormOnSite page={page} data={pub(offers)} />); await tick(5); };
const ENQ = "/public/site/made/enquiry", fill = async () => { await put(document.querySelector('input[name="name"]'), "Rima"); await put(document.querySelector('input[name="phone"]'), "01712345678"); };
const submit = () => act(async () => { document.querySelector("form")!.dispatchEvent(new w.Event("submit", { bubbles: true, cancelable: true })); await new Promise(r => setTimeout(r, 0)); });
const fresh = () => { clearBuild("made"); sessionStorage.clear(); };
const chips = () => [...document.querySelectorAll(".chip")].map(x => x.textContent);

test("Package page: two extras of one name and two days of one name are chosen one by one; the total is the server's", async () => {
  fresh(); await openOnSite("packages", "/packages/royal"); const box = (n: number) => act(async () => { (document.querySelectorAll('.ofx input[type="checkbox"]')[n] as HTMLInputElement).click(); });
  await box(2); has("৳ 50,700"); assert.equal(document.querySelectorAll(".ofx label.on").length, 1); await box(0); has("৳ 53,700"); await press("Wedding (Day 1)"); await press("Reception"); has("৳ 51,700"); assert.deepEqual(chips(), ["Drone — Wedding (Day 2) (+৳ 1,000)", "Album (+৳ 700)"]);
  await fill(); await submit(); const b = sentAs("POST", ENQ).body as Record<string, unknown>; assert.deepEqual([b.offerId, b.extraIds, b.extraDayIds, b.seenTotal, b.addons], ["royal", ["x1", "x3"], { x1: ["d2"] }, 51700, undefined]); assert.equal((b.events as object[]).length, 3);
  await press("Remove Album (+৳ 700)"); has("৳ 51,000"); assert.equal(chips().length, 1);
});

test("Package → form: the choice comes along without any storage in the browser", async () => {
  fresh(); const keep = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage")!, off = { get() { throw new Error("off"); }, configurable: true }; Object.defineProperty(globalThis, "sessionStorage", off);
  try {
    await openOnSite("packages", "/packages/royal"); await act(async () => { (document.querySelectorAll('.ofx input[type="checkbox"]')[1] as HTMLInputElement).click(); }); went.length = 0; await press(/Book this package|book/i); const to = went.at(-1)!; assert.match(to, /offer=royal&x=x2/);
    await shut(); await openOnSite("contact", "/contact"); has("Package: Royal"); assert.deepEqual(chips(), ["Album (+৳ 300)"]); assert.equal(document.querySelectorAll("fieldset.evr").length, 3);
    // A new tab or a refresh: only the address is left.
    await shut(); clearBuild("made"); await openOnSite("contact", `/contact?${to.split("?")[1]}`); has("Package: Royal"); assert.deepEqual(chips(), ["Album (+৳ 300)"]); await fill(); await submit(); assert.deepEqual((sentAs("POST", ENQ).body as { extraIds: string[] }).extraIds, ["x2"]);
  } finally { Object.defineProperty(globalThis, "sessionStorage", keep); }
});

test("Form: a choice that can't be brought back is said, with the way to choose again", async () => {
  for (const at of ["/contact?offer=gone", "/contact?offer=royal&x=x9", "/contact?offer=royal&x=x1&d=x1-d9"]) { fresh(); await openOnSite("contact", at); has("We could not bring over the package you chose", "Choose the package again"); not("Package: Royal"); assert.equal(document.querySelectorAll("fieldset.evr").length, 1); await shut(); }
  fresh(); assert.equal((w.history.replaceState(null, "", "/contact"), hasBuild("made")), false); await openOnSite("contact", "/contact"); not("could not bring over"); await shut();
  fresh(); sessionStorage.setItem("sg-build-made", "{broken"); await openOnSite("contact", "/contact"); has("could not bring over"); fresh();
});

test("Form: no answer, sent again: the same enquiry; other words or a later one is a new one", async () => {
  fresh(); await openOnSite("contact", "/contact"); await fill(); await submit(); await submit(); assert.equal(asks.filter(a => a.path === ENQ).length, 1); const id = (a: Ask) => (a.body as { submissionId: string }).submissionId; const one = sentAs("POST", ENQ); await one.cut(); has("never counted twice");
  await submit(); const two = sentAs("POST", ENQ); assert.equal(id(two), id(one)); await two.answer({}, 503); await put(document.querySelector("textarea"), "more words"); await submit(); const three = sentAs("POST", ENQ); assert.notEqual(id(three), id(one)); await three.answer({ ok: true }); assert.ok(went.at(-1)!.includes("thank-you"));
  await submit(); assert.notEqual(id(sentAs("POST", ENQ)), id(three));
});

test("Form: every advertised day is there, and a package that changed is opened again", async () => {
  fresh(); const many = made1({ days: Array.from({ length: 12 }, (_, i) => ({ id: `d${i + 1}`, name: `Day ${i + 1}`, hours: "", team: "" })) }); await openOnSite("contact", "/contact?offer=royal", [many]); assert.equal(document.querySelectorAll("fieldset.evr").length, 12); await fill(); await submit(); const a = sentAs("POST", ENQ); assert.equal((a.body as { events: object[] }).events.length, 12);
  await a.answer({ code: "offer_changed", message: "x" }, 400); has("This package changed a moment ago"); assert.ok(document.querySelector('.err a[href$="/packages/royal"]'));
});

test("Package rows: ids from their place for a page kept from before, and the form's page has what it needs", () => {
  const old = made1({ days: [{ name: "A", hours: "", team: "" }, { id: "d1", name: "B", hours: "", team: "" }] }); assert.deepEqual(offerRows(old).days.map(d => d.id), ["d2", "d1"]);
  const slim = slimSite(pub([made1()]), "contact").content.offers![0]; assert.equal(slim.days.length, 3); assert.equal(slim.extras.length, 3); assert.equal(slimSite(pub([made1()]), "about").content.offers![0].extras.length, 0); assert.equal(extraCost({ price: 5, perDay: true }, 3, ["d1"]), 5);
});

// ─── Face Search: a gallery, its photos, who sends, the settings, guests' photos, Live from a computer ───
import FacePage from "../src/app/(app)/face-search/[id]/page";
import { useSave } from "../src/components/face/settings/use-save";
import { SaveNote } from "../src/components/face/settings/frame";
import GuestAdd from "../src/app/f/[token]/add/page";
import { computerSender } from "../src/lib/computer-live";
import { confirmFace } from "../src/lib/face-sync";
import type { FaceSettings } from "../src/lib/face";

const faceSet = { guestsSee: "own", strictness: "balanced", clientLimit: 200, liveWho: "team" };
let faceN = 0, FG = "";
const faceOf = (title = "First", more: object = {}, counts: object = {}) => ({ id: FG.split("/")[2], title, status: "draft", link: "http://x/f/t", settings: faceSet, program: { id: "b1", number: "PRG-1", eventName: "Holud", eventDate: null, client: "Rina" }, client: null, cover: null, coverPhotoId: null, folders: [{ name: "Holud", photos: 2 }, { name: "Wedding", photos: 1 }], creditsUsed: 0, credits: { plan: 0, purchased: 50, total: 50, planResetAt: null }, ready: true, off: null,
  counts: { photos: 3, ready: 3, waiting: 0, failed: 0, noFace: 0, faces: 3, hidden: 1, guests: 0, searched: 0, found: 0, ...counts }, ...more });
const shot1 = (id: string, more: object = {}) => ({ id, fileName: `${id}.jpg`, folder: null, driveFileId: `d${id}`, width: 1, height: 1, highlight: false, takenAt: null, status: "ready", faceCount: 1, hidden: false, ...more });
const shots = (ids: string[], total = ids.length) => ({ total, photos: ids.map(x => shot1(x)) });
const noWait = { sent: 0, added: 0, refused: 0, waiting: [] };
const paramsOf = (v: object) => Object.assign(Promise.resolve(v), { status: "fulfilled", value: v }) as unknown as Promise<never>;
/** The gallery's page, open and read. Its parts are left waiting. */
async function openFace(tab = "", g: object | null = {}, counts: object = {}) {
  const id = `face${++faceN}`; FG = `/face-search/${id}`; w.history.replaceState(null, "", `${FG}${tab}`); auto = a => (a.path === "/live/now" ? { galleries: [] } : undefined);
  await open(<><FacePage params={paramsOf({ id })} /><FeedbackHost /></>);
  if (g) { await waiting(FG).answer(faceOf("First", g, counts)); await tick(5); }
}
const P = () => `${FG}/photos`, CL = () => `${FG}/client`;
const names1 = () => [...document.querySelectorAll('button[aria-label^="Tick "],button[aria-label^="Untick "]')].map(x => x.getAttribute("aria-label")!.replace(/^(Unt|T)ick /, "").replace(".jpg", ""));
const sayYes = (name: string) => act(async () => { [...document.querySelectorAll("button")].filter(b => b.textContent === name).pop()!.click(); await new Promise(r => setTimeout(r, 0)); });

test("Face gallery: a status that was confirmed is not undone by an older look; a look that fails says so", async () => {
  await openFace(); await waiting(P()).answer(shots(["a", "b", "c"])); await waiting(CL()).answer(noWait);
  has("Not published"); await press("Publish"); await tick(5);
  await sentAs("POST", `${FG}/action`).answer(faceOf("First", { status: "published" })); has("Published"); await waiting(FG).answer({}, 503); await tick(5);
  has("Could not read this gallery again", "Published"); not("Not published"); await press("Try again"); const old = waiting(FG); await old.answer(faceOf("Newest", { status: "published" })); has("Newest"); not("Could not read this gallery again");
});

test("Face gallery: no answer to Publish is not called a failure, and the status is read again", async () => {
  await openFace("", { status: "closed", publishedAt: "2031-01-01" }); await press("Open for guests again"); await sentAs("POST", `${FG}/action`).cut(); has("No answer came"); await waiting(FG).answer(faceOf("First", { status: "published" })); has("Published");
});

test("Face photos: a late answer of another filter or folder never shows; what was ticked goes with its list", async () => {
  await openFace(); await waiting(P()).answer(shots(["a", "b", "c"])); assert.deepEqual(names1(), ["a", "b", "c"]); await press("Tick a.jpg"); has("1 chosen");
  await press(/^Highlights/); not("1 chosen"); assert.deepEqual(names1(), []); const high = waiting(P(), { filter: "highlights" });
  await press(/^Hidden/); await waiting(P(), { filter: "hidden" }).answer(shots(["h"])); await high.answer(shots(["x"])); assert.deepEqual(names1(), ["h"]);
  await put(document.querySelector("select"), "1"); assert.deepEqual(names1(), []); await waiting(P(), { filter: "hidden", folder: "Wedding" }).cut(); has("Could not load the photos"); await press("Try again"); await waiting(P(), { folder: "Wedding" }).answer(shots(["w"])); assert.deepEqual(names1(), ["w"]);
});

const idsOf = (n: number, from = 0) => Array.from({ length: n }, (_, i) => `m${from + i}`);
test("Face photos: a next page of the filter before is dropped, and a page that no longer fits reads the whole list again", async () => {
  await openFace("", {}, { photos: 202 }); await waiting(P()).answer(shots(idsOf(200), 202)); await press(/^Show more/); const more = waiting(P(), { skip: "200" }); await press(/^Highlights/); await waiting(P(), { filter: "highlights" }).answer(shots(["h"])); await more.answer(shots(idsOf(2, 200), 202)); assert.deepEqual(names1(), ["h"]);
  await press(/^All/); await waiting(P(), { skip: "0" }).answer(shots(idsOf(200), 202)); await press(/^Show more/); await waiting(P(), { skip: "200" }).cut(); has("The next photos did not load."); await press(/^Try again/);
  // A photo was taken out elsewhere: everything moved by one, so one would be lost.
  await waiting(P(), { skip: "200" }).answer(shots(["m201"], 201)); const all = waiting(P(), { skip: "0" }); assert.equal(all.q.get("take"), "400"); await all.answer(shots(idsOf(201, 1), 201)); assert.equal(names1().length, 201); assert.equal(names1()[199], "m200"); not("Show more");
});

test("Face gallery: an older look that arrives after a confirmed change is thrown away", async () => {
  await openFace("", { status: "closed" }, { waiting: 1 }); await tick(4100); const old = waiting(FG); await press("Open again"); await sentAs("POST", `${FG}/action`).answer(faceOf("First", { status: "published" }, { waiting: 1 })); has("Published"); await old.answer(faceOf("Older", { status: "closed" })); has("Published"); not("Older");
});

test("Face photos: after a change the list counts only when it was read again; no answer keeps the ticks", async () => {
  await openFace(); await waiting(P()).answer(shots(["a", "b", "c"])); await press("Tick a.jpg"); await press("Tick b.jpg"); await press("Hide"); const one = sentAs("PATCH", P()); assert.deepEqual(one.body, { ids: ["a", "b"], hidden: true });
  await one.cut(); has("No answer came", "2 chosen"); assert.ok(button("Hide").hasAttribute("disabled")); await waiting(P()).answer({}, 500); has("Could not read these photos again"); assert.ok(button("Hide").hasAttribute("disabled"));
  await press("Try again"); await waiting(P()).answer(shots(["b", "c"])); not("Could not read these photos again"); has("1 chosen");
  await press("Hide"); await sentAs("PATCH", P()).answer({ changed: 0 }); has("1 was no longer in the gallery"); await waiting(P()).answer(shots(["c"])); assert.deepEqual(names1(), ["c"]); not("chosen");
});

test("Face photos: removed is removed, also when an older list arrives after it", async () => {
  await openFace(); await waiting(P()).answer(shots(["a", "b", "c"])); await press("Tick a.jpg"); await press("Remove"); await tick(5); await sayYes("Remove"); await sentAs("POST", `${P()}/remove`).answer({ removed: 1 }); await tick(5); assert.deepEqual(names1(), ["b", "c"]); has("1 photo removed."); await waiting(P()).answer(shots(["b", "c"])); assert.deepEqual(names1(), ["b", "c"]);
});

test("Face upload: photos on Drive that the gallery did not confirm are never \"already in the gallery\"; they are asked about again", async () => {
  await openFace(); await waiting(CL()).answer(noWait); await waiting(P()).answer(shots(["a"]));
  let got: unknown; void confirmFace(FG.split("/")[2], { ids: ["d1"] }, true).then(x => { got = x; }); await tick(5); await sentAs("POST", `${FG}/uploads/sync`).answer({ added: 0, short: 0, unread: true }); await tick(5); assert.deepEqual(got, { state: "unknown" }); has("the gallery has not confirmed them yet");
  assert.match(sessionStorage.getItem("stupanel:face-sync") ?? "", /d1/); await press("Try now"); await tick(5); const again = sentAs("POST", `${FG}/uploads/sync`); assert.deepEqual(again.body, { ids: ["d1"] }); await again.answer({ added: 2, short: 0 }); await tick(5);
  not("has not confirmed them yet"); has("2 photos added."); assert.equal(sessionStorage.getItem("stupanel:face-sync"), null); await waiting(FG).answer(faceOf("After")); has("After");
});

test("Face upload: what was not confirmed before a refresh is asked again when the gallery opens", async () => {
  const id = `face${faceN + 1}`; sessionStorage.setItem("stupanel:face-sync", JSON.stringify({ [id]: { all: true, ids: [] } })); await openFace(); assert.deepEqual(sentAs("POST", `${FG}/uploads/sync`).body, { all: true }); await sentAs("POST", `${FG}/uploads/sync`).cut(); await tick(5); has("has not confirmed them yet"); sessionStorage.clear();
});

test("Face upload: Drive lists that could not be read are not an empty Drive", async () => {
  await openFace(); await press("Add photos"); await waiting(`${FG}/sources`, { only: "raw" }).answer({ driveConnected: true, credits: { total: 50 }, raw: [], uploaded: [], unread: true }); await waiting(`${FG}/sources`, { only: "delivery" }).answer({ driveConnected: true, credits: { total: 50 }, delivery: [] });
  await act(async () => { [...document.querySelectorAll<HTMLElement>('[role="radio"]')].find(x => /Raw files/.test(x.textContent!))!.click(); }); has("Could not load the folders on Google Drive"); not("No photos in this program's raw files");
});

test("Face cover: photos that did not load are not \"no photo yet\"; the next page too", async () => {
  await openFace(); await waiting(P()).answer(shots(["a"])); await press("Change the cover photo"); await waiting(P(), { filter: "ready" }).answer({}, 500); has("The photos of this gallery did not load."); not("No photo of this gallery is ready yet");
  await press("Load it again"); await waiting(P(), { filter: "ready" }).answer(shots(idsOf(120), 121)); not("did not load"); await press(/^Show more/); await waiting(P(), { filter: "ready", skip: "120" }).cut(); has("The next photos did not load."); await press(/^Try again/); await waiting(P(), { filter: "ready", skip: "120" }).answer(shots(["c"], 121)); not("The next photos did not load.", "Show more");
});

const wait1 = (...n: string[]) => ({ ...noWait, added: 4, waiting: n.map(id => ({ id, name: `${id}.jpg`, size: 1, from: null })) });
const ticks = () => [...document.querySelectorAll('[role="checkbox"]')].map(x => x.getAttribute("aria-label")!.replace(".jpg", ""));
test("Face, photos from guests: a look that fails is said and hides nothing; nor does Drive that does not answer", async () => {
  await openFace(); await waiting(CL()).answer({}, 500); has("it is not known if any wait for you"); await press("Try again"); await waiting(CL()).answer(wait1("g1", "g2")); assert.deepEqual(ticks(), ["g1", "g2"]); not("it is not known");
  await press(/^Add all/); await sentAs("POST", `${CL()}/approve`).cut(); has("No answer came"); assert.deepEqual(ticks(), ["g1", "g2"]); await waiting(CL()).cut(); has("This list may be a little old"); assert.deepEqual(ticks(), ["g1", "g2"]);
  await press("Try again"); await waiting(CL()).answer({ ...noWait, unread: true }); has("Google Drive did not answer"); assert.deepEqual(ticks(), ["g1", "g2"]);
});
test("Face, photos from guests: an older look never brings back what was just added", async () => {
  await openFace(); await waiting(CL()).answer(wait1("g1", "g2")); await act(async () => { (document.querySelector('[role="checkbox"]') as HTMLElement).click(); }); await press(/^Add 1/); await sentAs("POST", `${CL()}/approve`).cut(); const old = waiting(CL());
  await press(/^Add 1/); const yes = sentAs("POST", `${CL()}/approve`); assert.deepEqual(yes.body, { ids: ["g1"] }); await yes.answer({ ...wait1("g2"), done: 1 }); await old.answer(wait1("g1", "g2")); assert.deepEqual(ticks(), ["g2"]); has("1 photo added to the gallery");
});

const LP = () => `/live/${FG.split("/")[2]}/panel`, liveOf = (waitingReview: number, more: object = {}) => ({ review: true, max: null, totals: { sent: 9, waitingReview, guestsWithPhotos: 0, creditsUsed: 9 }, devices: [], ...more });
test("Face Live: the waiting photos have their own error, their own count, and grow page by page", async () => {
  await openFace("?tab=live"); await waiting(LP()).answer(liveOf(130)); await waiting(P(), { filter: "review" }).answer({}, 500); has("The photos that wait for you did not load.", "Waiting for you (130)"); not("Nothing waiting."); await press("Load it again");
  const ids = Array.from({ length: 120 }, (_, i) => `r${i}`); await waiting(P(), { filter: "review" }).answer(shots(ids, 130)); has("Approve these 120", "(10 left)"); await press(/^Show more/); await waiting(P(), { filter: "review", skip: "120" }).answer(shots(Array.from({ length: 10 }, (_, i) => `s${i}`), 130)); has("Approve all"); assert.equal(document.querySelectorAll('button[aria-label^="Approve "]').length, 130);
  await press("Approve r0.jpg"); await sentAs("PATCH", P()).answer({ changed: 1 }); has("Waiting for you (129)"); await waiting(P(), { filter: "review" }).cut(); has("Could not look at the waiting photos again"); assert.ok(button("Approve all").hasAttribute("disabled")); assert.equal(document.querySelectorAll('button[aria-label^="Approve "]').length, 129);
});
test("Face Live: the phones not loading does not touch the photos, and no answer to Approve is not a yes", async () => {
  await openFace("?tab=live"); await waiting(LP()).cut(); await waiting(P(), { filter: "review" }).answer(shots(["a", "b"])); has("The phones and numbers did not load.", "Waiting for you (2)"); await press("Approve all"); await sentAs("PATCH", P()).cut(); has("No answer came"); not("photos approved"); assert.ok(button("Approve all").hasAttribute("disabled")); await waiting(P(), { filter: "review" }).answer(shots(["b"])); has("Waiting for you (1)"); assert.ok(!button("Approve all").hasAttribute("disabled"));
});

// Settings
type Sent1 = { settings: FaceSettings; title?: string } | { error: string };
let sends: { patch: Record<string, unknown>; end: (r: Sent1) => Promise<void> }[] = [], hand: ReturnType<typeof useSave>;
const setA = { a: 0, b: 0, c: 0 } as unknown as FaceSettings;
function Saving({ of }: { of: string }) {
  const [base, setBase] = useState(setA);
  const x = useSave({ of, base, send: patch => new Promise(res => { sends.push({ patch: patch as Record<string, unknown>, end: async r => { await act(async () => { if ("settings" in r) setBase(r.settings); res(r); await new Promise(z => setTimeout(z, 0)); }); } }); }) });
  React.useEffect(() => { hand = x; });
  return <><SaveNote v={x.view} /><FeedbackHost /></>;
}
const S = (x: object) => ({ settings: { a: 0, b: 0, c: 0, ...x } as unknown as FaceSettings }), NO = { error: "No" }, set1 = (x: object) => act(async () => { void hand.save(x as Partial<FaceSettings>); await new Promise(r => setTimeout(r, 0)); });
test("Face settings: two changes that failed stay unsaved though a later one is saved; both are tried again", async () => {
  sends = []; await open(<Saving of="one" />); await set1({ a: 1 }); await sends[0].end(NO); has("Not saved"); await set1({ b: 1 }); await sends[1].end(NO); has("2 changes not saved"); await set1({ c: 1 }); await sends[2].end(S({ c: 1 })); has("2 changes not saved"); not("Saved");
  await press("Try again"); await tick(5); assert.deepEqual(sends[3].patch, { a: 1 }); await sends[3].end(NO); await tick(5); assert.deepEqual(sends[4].patch, { b: 1 }); await sends[4].end(S({ b: 1, c: 1 })); has("Not saved"); await press("Try again"); await tick(5); await sends[5].end(S({ a: 1, b: 1, c: 1 })); has("Saved"); not("not saved", "Not saved");
});
test("Face settings: a newer edit wins over the failed one, undo goes to what was really saved, and leaving keeps it", async () => {
  sends = []; await open(<Saving of="two" />); await set1({ a: 1 }); await set1({ a: 2 }); await sends[0].end(NO); assert.equal((hand.s as unknown as { a: number }).a, 2); await tick(5); await sends[1].end(S({ a: 2 })); has("Saved"); not("Not saved"); await press("Undo"); await tick(5); assert.deepEqual(sends[2].patch, { a: 0 }); await sends[2].end(S({}));
  await set1({ b: 5 }); await sends[3].end(NO); await shut(); await open(<Saving of="two" />); has("Not saved"); await press("Leave it"); not("Not saved"); none("POST", "/x");
});

// Guests' photos
type Up = { url: string; file: File; end: (status: number) => Promise<void>; cut: () => Promise<void> };
let ups: Up[] = [];
class FakeXhr { upload: object = {}; status = 0; timeout = 0; url = ""; onload = () => {}; onerror = () => {}; ontimeout = () => {}; open(_m: string, u: string) { this.url = u; } setRequestHeader() {} send(file: File) { ups.push({ url: this.url, file, end: s => act(async () => { this.status = s; this.onload(); await new Promise(r => setTimeout(r, 0)); }), cut: () => act(async () => { this.onerror(); await new Promise(r => setTimeout(r, 0)); }) }); } }
const GA = "/public/face/tok/guest-add", give = async (files: [string, string][]) => { const el = document.querySelector("#pick") as HTMLInputElement; Object.defineProperty(el, "files", { value: files.map(([n, c]) => new File([c], n, { type: "image/jpeg", lastModified: 5 })), configurable: true }); await act(async () => { el.dispatchEvent(new w.Event("change", { bubbles: true })); await new Promise(r => setTimeout(r, 30)); }); };
const openAdd = async (left = 5, sent = 0) => { ups = []; Object.assign(globalThis, { XMLHttpRequest: FakeXhr }); URL.createObjectURL = () => "blob:x"; w.history.replaceState(null, "", "/f/tok/add?g=1"); localStorage.setItem("sp-face:tok", JSON.stringify({ key: "gk" })); await open(<GuestAdd params={paramsOf({ token: "tok" })} />); await tick(5); await waiting(GA).answer({ title: "Holud", studio: "Made", logoUrl: null, open: true, why: null, sent, left, limit: 10, review: true }); };
const sess = () => asks.filter(a => !a.done && a.method === "POST" && a.path === `${GA}/session`), upId = (a: Ask) => (a.body as { uploadId: string }).uploadId;

test("Guest photos: two photos with one name, size and date both go; the same content goes once, whatever its name", async () => {
  await openAdd(); await give([["IMG_1.jpg", "one"], ["IMG_1.jpg", "two"], ["copy.jpg", "one"]]); await tick(20); const two = sess(); assert.equal(two.length, 2); assert.notEqual(upId(two[0]), upId(two[1])); has("The same photo, chosen twice");
});
test("Guest photos: only the server says a photo was sent before; then the numbers are asked again", async () => {
  await openAdd(3, 2); await give([["a.jpg", "one"]]); await tick(10); await sess()[0].answer({ code: "ALREADY_SENT" }, 409); await tick(5); assert.equal(ups.length, 0); has("All 1 sent"); await sentAs("POST", `${GA}/done`).answer({ sent: 4, left: 1, limit: 10 }); has("4 sent so far", "You can add 1 more.");
  // Chosen again later (the studio may have deleted it): asked again, never left out by its name.
  await give([["a.jpg", "other"]]); await tick(10); assert.equal(sess().length, 1);
});
test("Guest photos: sent but not confirmed is asked about, never uploaded again", async () => {
  await openAdd(); await give([["a.jpg", "one"]]); await tick(10); const id = upId(sess()[0]); await sess()[0].answer({ uploadUrl: "http://g/1" }); await tick(5); await ups[0].end(200); await tick(5); const d = sentAs("POST", `${GA}/done`); assert.deepEqual(d.body, { uploadIds: [id] }); has("Waiting for the gallery to confirm the last one"); not("Thank you");
  await d.cut(); await tick(3100); await sentAs("POST", `${GA}/done`).answer({ sent: 0, left: 4, limit: 10, unread: true, arrived: [] }); not("Thank you"); await tick(6100); const last = sentAs("POST", `${GA}/done`); assert.deepEqual(last.body, { uploadIds: [id] }); await last.answer({ sent: 1, left: 4, limit: 10, arrived: [id] }); has("Thank you", "1 sent so far"); assert.equal(ups.length, 1); assert.equal(sess().length, 0);
});
test("Guest photos: a signal lost while sending asks for the same photo again; no room is said, and an older number does not undo it", async () => {
  await openAdd(2); await give([["a.jpg", "one"], ["b.jpg", "two"]]); await tick(10); const [a, b] = sess(), id = upId(a); await a.answer({ uploadUrl: "http://g/1" }); await tick(5); await ups[0].end(200); await tick(5); const late = sentAs("POST", `${GA}/done`); await b.answer({ code: "CLIENT_LIMIT", message: "full" }, 409); await tick(5); has("No room for more photos"); await late.answer({ sent: 1, left: 1, limit: 10, arrived: [id] }); not("You can add 1 more."); await sentAs("POST", `${GA}/done`).answer({ sent: 1, left: 0, limit: 10, arrived: [id] }); not("You can add");
  await shut(); await openAdd(); await give([["c.jpg", "three"]]); await tick(10); const x = upId(sess()[0]); await sess()[0].answer({ uploadUrl: "http://g/2" }); await tick(5); await ups[0].cut(); await press(/^Try again$/); await tick(20); assert.equal(upId(sess()[0]), x);
});
test("Guest photos: a page that could not load is not a broken link", async () => {
  ups = []; w.history.replaceState(null, "", "/f/tok/add?k=key"); await open(<GuestAdd params={paramsOf({ token: "tok" })} />); await tick(5); await waiting("/public/face/tok/client").cut(); has("This page did not load"); not("link is not working"); await press("Try again"); await waiting("/public/face/tok/client").answer({ message: "This link is not working." }, 404); has("This link is not working");
});

// Live from a computer
const pcFile = (n: string, c = n) => ({ kind: "file", name: n, getFile: async () => new File([c], n, { type: "image/jpeg", lastModified: 5 }) });
async function startPc(files: object[], id = `pc${++faceN}`) {
  Object.assign(w, { showDirectoryPicker: async () => ({ kind: "directory", name: "Cam", async *values() { yield* files; } }) }); await act(async () => { root = createRoot(document.body.appendChild(document.createElement("div"))); });
  const s = computerSender(id), L = `/live/${id}`; await s.choose(); const go = s.start(true); await tick(5); await sentAs("POST", `${L}/start`).answer({ ok: true }); await go; await tick(3100); return { s, L, id };
}
const realPut = globalThis.fetch;
/** Google takes the bytes. */
const google = () => { globalThis.fetch = ((u: string, i?: RequestInit) => (String(u).startsWith("http://google/") ? Promise.resolve(new Response(JSON.stringify({ id: "f1" }))) : realPut(u, i))) as typeof fetch; };
const sendPc = async (L: string) => { await sentAs("POST", `${L}/session`).answer({ uploadUrl: "http://google/1" }); await tick(5); await sentAs("POST", `${L}/complete`).answer({ ok: true }); await tick(5); };
test("Live from a computer: photos count as not confirmed until the gallery says so, and are only asked about again", async () => {
  google(); try {
    const { s, L, id } = await startPc([pcFile("a.jpg")]); await sendPc(L); assert.equal(s.state.sent, 1); await sentAs("POST", `${L}/sync`).answer({}, 500); await tick(5); assert.deepEqual([s.state.unconfirmed, s.state.unsure], [1, true]); none("POST", `${L}/session`);
    s.syncNow(); await tick(5); await sentAs("POST", `${L}/sync`).answer({ added: 0, short: 0, unread: true }); await tick(5); assert.equal(s.state.unconfirmed, 1); s.syncNow(); await tick(5); await sentAs("POST", `${L}/sync`).answer({ added: 1, short: 0 }); await tick(5); assert.deepEqual([s.state.unconfirmed, s.state.unsure], [0, false]); assert.ok(!(localStorage.getItem("sp_live_pc_open") ?? "").includes(id)); s.pause();
  } finally { globalThis.fetch = realPut; }
});
test("Live from a computer: one photo that fails twice is one photo, and is forgotten when it went", async () => {
  google(); try {
    const { s, L } = await startPc([pcFile("a.jpg")]); await sentAs("POST", `${L}/session`).answer({}, 500); assert.equal(s.state.failed, 1); await tick(6200); await sentAs("POST", `${L}/session`).answer({}, 500); assert.equal(s.state.failed, 1); assert.match(s.state.error!, /tried again/); await tick(6200); await sendPc(L); assert.deepEqual([s.state.failed, s.state.error, s.state.sent], [0, null, 1]); s.pause();
  } finally { globalThis.fetch = realPut; }
});

// ─── Referrals and the team's costs ──────────────────────────────────────────
import Referrals from "../src/app/(app)/referrals/page";
import { ReferralPayDrawer } from "../src/app/(app)/referrals/_components/referral-pay-drawer";
import { ReferrerPicker } from "../src/components/ui/referrer-picker";
import { BroughtCard } from "../src/app/(app)/team/_components/brought-card";
import { ProgramTeamCosts, WaitingCostsLink } from "../src/components/team-costs";
import { TeamCostsView } from "../src/components/team-pay/team-costs-view";
import { MyCosts } from "../src/app/member/_components/costs";

const refGroup = (more: object = {}) => ({ id: "r1", kind: "person", name: "Rahim", phone: null, email: null, userId: null, clientId: null, rateType: null, rateValue: null, clientCount: 0, programCount: 1, revenue: 9000, earned: 800, paid: 0, owed: 800, waiting: 0, clients: [], programs: [{ id: "b1", number: "P-1", name: "Holud", date: null, status: "confirmed", total: 9000, earned: 800, owed: 800, waiting: 0, paid: 0 }], ...more });
const RP = "/referrers/report", ST = "/companies/settings", refRules = (pay: boolean) => ({ referrals: { pay, rateType: "percent", rateValue: 5 } });


test("Referrals: settings that did not load do not switch referral pay off; a report that did not load is not \"no referrals\"", async () => {
  await open(<Referrals />); await waiting(RP).answer([refGroup()]); await waiting(ST).answer({}, 500); has("Rahim", "it is not known if referral pay is on"); not("No referrals yet"); await press("Try again"); await waiting(ST).answer(refRules(true)); has("Referral pay to give", "800"); not("not known");
  await shut(); await open(<Referrals />); await waiting(RP).cut(); await waiting(ST).answer(refRules(true)); has("Could not load your referrals"); not("No referrals yet", "People who referred"); await press("Try again"); await waiting(RP).answer([]); has("No referrals yet");
});

const D1 = "/referrers/r1", PAYS = `${D1}/payouts`;
const refDetail = (owed = 800, more: object = {}) => ({ id: "r1", kind: "person", name: "Rahim", phone: null, rateType: null, rateValue: null, studioRate: { type: "percent", value: 5 }, pay: true, earned: 1000, paid: 1000 - owed, owed, waiting: 0, programs: [], payouts: [], ...more });
const payRow = (id: string, amount = 300) => ({ id, date: "2031-01-02", amount, account: "Cash", method: "cash", note: null, parts: [{ bookingId: "b1", bookingNumber: "P-1", eventName: null, amount }] });
const amountBox = () => document.querySelector('input[inputmode="numeric"]') as HTMLInputElement;
const openRef = async (d: object | null = refDetail()) => { designed = {}; await open(<><ReferralPayDrawer referrerId="r1" onClose={() => {}} onChanged={() => {}} /><FeedbackHost /></>); if (d) { await waiting(D1).answer(d); await tick(5); } };
const sendRef = async (amount: string) => { await put(amountBox(), amount); await act(async () => { document.querySelector("#ref-pay-form")!.dispatchEvent(new w.Event("submit", { bubbles: true, cancelable: true })); await new Promise(r => setTimeout(r, 0)); }); };
/** The accounts to pay from (this test's own answer: the page's stand-in gives none). */
const withAccount = async (go: () => Promise<void>) => { const was = globalThis.fetch; globalThis.fetch = ((u: string, i?: RequestInit) => (String(u).endsWith("/accounts/options") ? Promise.resolve(new Response(JSON.stringify([{ id: "w1", name: "Cash", type: "cash", isDefault: true }]))) : was(u, i))) as typeof fetch; try { await go(); } finally { globalThis.fetch = was; } };
const reqId = (a: Ask) => (a.body as { requestId: string }).requestId;

test("Referral pay: no answer, closed and opened again: the same payment is asked about, and nothing new is paid before", () => withAccount(async () => {
  await openRef(); await sendRef("300"); const one = sentAs("POST", PAYS), id = reqId(one); await one.cut(); await waiting(D1).cut(); await shut();
  await openRef(); has("300 was sent on", "never paid twice"); assert.ok(!document.querySelector('button[type="submit"]')); assert.equal(amountBox(), null); await press("Ask again"); const two = sentAs("POST", PAYS); assert.equal(reqId(two), id); assert.equal((two.body as { amount: number }).amount, 300);
  await two.answer({ batchId: id, parts: [] }); await waiting(D1).answer(refDetail(500, { payouts: [payRow(id)] })); await tick(5); not("was sent on"); has("Paid before"); assert.ok(document.querySelector('button[type="submit"]')); await sendRef("200"); assert.notEqual(reqId(sentAs("POST", PAYS)), id);
}));
test("Referral pay: the newest list shows that it was saved; a refusal is final; \"don't send\" only when it surely is not there", () => withAccount(async () => {
  await openRef(); await sendRef("300"); const id = reqId(sentAs("POST", PAYS)); await sentAs("POST", PAYS).answer({}, 502); await waiting(D1).answer(refDetail(500, { payouts: [payRow(id)] })); await tick(5); has("was saved"); not("was sent on"); none("POST", PAYS);
  await sendRef("100"); await sentAs("POST", PAYS).answer({ message: "Only 50 can be paid now" }, 400); has("Only 50 can be paid now"); await waiting(D1).answer(refDetail(50)); not("was sent on");
  await sendRef("40"); await sentAs("POST", PAYS).cut(); await waiting(D1).answer(refDetail(50)); await press(/^Don.t send it/); has("It may still be on its way"); has("was sent on"); const k = Object.keys(localStorage).find(x => x.startsWith("sp-open-send:"))!, v = JSON.parse(localStorage.getItem(k)!); await shut(); localStorage.setItem(k, JSON.stringify({ ...v, at: v.at - 200_000 }));
  await openRef(refDetail(50)); await press(/^Don.t send it/); await waiting(D1).cut(); has("was sent on"); await waiting(D1).answer(refDetail(50)); await press(/^Don.t send it/); await waiting(D1).answer(refDetail(50)); await tick(5); not("was sent on"); has("This payment was not made");
}));
test("Referral pay: what was typed stays when the numbers are read again; old numbers block every action", () => withAccount(async () => {
  await openRef(null); await waiting(D1).cut(); has("did not load"); await press("Load it again"); await waiting(D1).answer(refDetail(800, { payouts: [payRow("p1")] })); await put(amountBox(), "123"); await press("Own rate"); const box = () => document.querySelector('input[aria-label="Percent of profit"]') as HTMLInputElement; await put(box(), "7.5");
  await press("Save rate"); assert.ok(button("Undo").hasAttribute("disabled")); assert.ok(document.querySelector('button[type="submit"]')!.hasAttribute("disabled")); assert.deepEqual(sentAs("PATCH", `${D1}/rate`).body, { rateType: "percent", rateValue: 7.5 }); await sentAs("PATCH", `${D1}/rate`).cut(); await waiting(D1).answer(refDetail(600, { payouts: [payRow("p1")] })); await tick(5); has("The rate was not saved"); assert.equal(box().value, "7.5"); assert.equal(amountBox().value, "123");
  await press("Save rate"); await sentAs("PATCH", `${D1}/rate`).cut(); await waiting(D1).answer(refDetail(600, { rateType: "percent", rateValue: 7.5, payouts: [payRow("p1")] })); await tick(5); has("7.5% of profit"); assert.equal(amountBox().value, "123");
  await press("Undo"); await sayYes("Undo payment"); await sentAs("DELETE", `${PAYS}/p1`).cut(); await waiting(D1).cut(); await waiting(D1).cut(); has("it is not known if the payment was removed", "Could not read the newest amounts"); assert.ok(button("Undo").hasAttribute("disabled")); await press("Try again"); await waiting(D1).answer(refDetail(900)); not("Paid before", "Could not read the newest");
}));

test("Who referred: names always belong to the word in the box; a failed search is not \"nobody\"", async () => {
  const got: unknown[] = []; const names = (...n: string[]) => ({ team: n.map(x => ({ userId: x, name: x })), clients: [], people: [], more: { team: 0, clients: 0, people: 0 } });
  await open(<ReferrerPicker value={null} onChange={r => got.push(r)} />); await press(/Who referred/); await tick(5); await waiting("/referrers/options").answer({ ...names("Aaa"), more: { team: 40, clients: 0, people: 0 } }); has("Aaa", "There are more people"); const box1 = document.querySelector('input[aria-label="Search a name or phone"]');
  await put(box1, "zu"); not("Aaa"); await tick(240); const old = waiting("/referrers/options", { q: "zu" }); await put(box1, "zub"); await tick(240); await waiting("/referrers/options", { q: "zub" }).answer(names("Zubair Hossain")); await old.answer(names("Zulfi")); has("Zubair Hossain"); not("Zulfi");
  await put(box1, "zubx"); await tick(240); await waiting("/referrers/options", { q: "zubx" }).cut(); has("The names did not load."); not("Nobody matches"); await press("Load it again"); await waiting("/referrers/options", { q: "zubx" }).answer(names()); has("Nobody matches");
  await put(box1, "zub"); await tick(240); await waiting("/referrers/options", { q: "zub" }).answer(names("Zubair Hossain")); await press(/Zubair/); await sentAs("POST", "/referrers/resolve").cut(); has("nobody is added twice"); await press(/Zubair/); await sentAs("POST", "/referrers/resolve").answer({ id: "x", kind: "member", name: "Zubair Hossain" }); assert.equal(got.length, 1);
});

const CC = "/referrers/member/m1/clients", cl = (n: number, from = 0) => Array.from({ length: n }, (_, i) => ({ id: `c${from + i}`, name: `Client ${from + i}`, createdAt: "2031-01-01", programs: 0 }));
test("Clients a member brought: the count is the whole count, and the list grows to it", async () => {
  await open(<BroughtCard memberId="m1" firstName="Mim" clients={130} programs={0} />); await press(/130 clients/); await waiting(CC).answer({ rows: cl(100), total: 130, mark: "a" }); has("130 clients", "(30 left)"); await press(/^Show more/); await waiting(CC, { skip: "100" }).cut(); has("The next clients did not load."); await press(/^Try again \(/);
  // Another mark: somebody was added and another removed meanwhile, so all of it is read again.
  await waiting(CC, { skip: "100" }).answer({ rows: cl(30, 101), total: 130, mark: "b" }); await waiting(CC, { skip: "0" }).answer({ rows: cl(130, 1), total: 130, mark: "b" }); assert.equal(document.querySelectorAll('a[href^="/clients/"]').length, 130); not("Show more");
});

const EC = "/expense-claims", CNT = "/expense-claims/count", MC = "/member/claims";
const claim1 = (id: string, more: object = {}) => ({ id, bookingId: "b1", userId: "m1", category: "food", amount: 300, approvedAmount: null, spentOn: null, note: null, receiptUrl: null, status: "pending", reviewNote: null, reviewedAt: null, createdAt: "2031-01-01T00:00:00Z", memberName: "Mim", ...more });
const sums = (p = [0, 0], a = [0, 0], j = [0, 0]) => ({ pending: { count: p[0], sum: p[1] }, approved: { count: a[0], sum: a[1] }, rejected: { count: j[0], sum: j[1] } });
const claims1 = (rows: object[], totals: object = sums([rows.length, rows.length * 300]), total = rows.length, mark = "m") => ({ rows, totals, total, mark });

test("Team costs: another filter's late answer never shows, a failed look is not \"nothing to check\", and totals are of all", async () => {
  await open(<TeamCostsView />); const first = waiting(EC, { status: "pending" }); await press("Approved"); await waiting(EC, { status: "approved" }).answer(claims1(Array.from({ length: 100 }, (_, i) => claim1(`a${i}`, { status: "approved", approvedAmount: 250 })), sums([0, 0], [1400, 98000]), 1400)); await first.answer(claims1([])); has("1400 costs · ৳98,000"); not("Nothing to check");
  await press("To check"); await waiting(EC, { status: "pending" }).cut(); has("Could not load"); not("Nothing to check"); await press("Try again"); await waiting(EC, { status: "pending" }).answer(claims1([])); has("Nothing to check");
});
test("Team costs: no answer to Approve: the list is read again before anything else, and keeps what it knew", async () => {
  await open(<><TeamCostsView /><FeedbackHost /></>); await waiting(EC).answer(claims1([claim1("a1")])); await press(/^Approve ৳/); await sentAs("POST", `${EC}/a1/approve`).cut(); has("No answer came"); assert.ok(button(/^Approve ৳/).hasAttribute("disabled")); await waiting(EC).answer({}, 500); has("Could not read these costs again", "Mim"); assert.ok(button(/^Approve ৳/).hasAttribute("disabled")); await press("Try again"); await waiting(EC).answer(claims1([])); has("Nothing to check"); none("POST", `${EC}/a1/approve`);
});
test("Costs of a program: not loaded is not \"no costs\"; another program starts anew", async () => {
  const at = (id: string) => <ProgramTeamCosts bookingId={id} onChanged={() => {}} />; let go: (x: string) => void = () => {}; function Two() { const [id, set] = useState("b1"); React.useEffect(() => { go = set; }, []); return at(id); }
  await open(<Two />); const old = waiting(EC, { bookingId: "b1" }); await act(async () => { go("b2"); }); await waiting(EC, { bookingId: "b2" }).answer({}, 503); has("did not load"); not("No costs from the team"); await old.answer(claims1([claim1("a1")])); not("Mim"); await press("Load it again"); await waiting(EC, { bookingId: "b2" }).answer(claims1(Array.from({ length: 50 }, (_, i) => claim1(`z${i}`)), sums([61, 18300], [2, 900]), 63)); has("61 to check", "Approved ৳900", "(13 left)");
});
test("Waiting costs: not known is said, zero is quiet, and the number follows an answer", async () => {
  await open(<><WaitingCostsLink /><TeamCostsView /></>); await waiting(CNT).cut(); has("It is not known if costs from the team wait for you"); await act(async () => { button("Try again").click(); }); await waiting(CNT).answer({ pending: 2 }); has("2 costs"); await waiting(EC).answer(claims1([claim1("a1")])); await press(/^Approve ৳/); await sentAs("POST", `${EC}/a1/approve`).answer(claim1("a1")); await waiting(CNT).answer({ pending: 0 }); not("from the team to check", "not known");
});

const subOf = (a: Ask) => (a.body as { submissionId: string }).submissionId;
const myCosts = async (rows: object[] = []) => { await open(<><MyCosts bookingId="b1" /><FeedbackHost /></>); await waiting(MC, { bookingId: "b1" }).answer(claims1(rows)); await tick(5); };
const writeCost = async (amount: string) => { await put(document.querySelector('input[inputmode="decimal"]'), amount); await press("Send to studio"); };
test("My cost: no answer, closed and opened again: it is sent with the same id; two costs alike have two ids", async () => {
  await myCosts(); await press("Add a cost"); await writeCost("300"); const one = sentAs("POST", MC), id = subOf(one); await one.cut(); has("it is not known if the studio has this cost"); await waiting(MC).cut(); await shut();
  await myCosts(); has("Food, ৳300: no answer came.".replace("Food", "Transport")); await press("Look and send again"); assert.equal((document.querySelector('input[inputmode="decimal"]') as HTMLInputElement).value, "300"); await press("Send to studio"); const two = sentAs("POST", MC); assert.equal(subOf(two), id); await two.answer({ ...claim1(id, { category: "transport", spentOn: (two.body as { spentOn: string }).spentOn }), existing: true }); await tick(5); has("Sent to the studio"); none("PATCH", `${MC}/${id}`); await waiting(MC).answer(claims1([claim1(id)])); not("no answer came");
  await press("Add a cost"); await writeCost("300"); assert.notEqual(subOf(sentAs("POST", MC)), id);
});
test("My cost: changed before it was sent again: the first one is changed, never a second one made; found in the list it is done", async () => {
  await myCosts(); await press("Add a cost"); await writeCost("300"); const id = subOf(sentAs("POST", MC)); await sentAs("POST", MC).answer({}, 504); await waiting(MC).answer(claims1([])); await writeCost("450"); assert.equal(subOf(sentAs("POST", MC)), id); await sentAs("POST", MC).answer({ ...claim1(id, { category: "transport" }), existing: true }); const ch = sentAs("PATCH", `${MC}/${id}`); assert.equal((ch.body as { amount: number }).amount, 450); await ch.answer(claim1(id, { amount: 450 })); await tick(5); has("Sent to the studio"); await waiting(MC).answer(claims1([claim1(id, { amount: 450 })]));
  await press("Add a cost"); await writeCost("90"); const x = subOf(sentAs("POST", MC)); await sentAs("POST", MC).cut(); await waiting(MC).answer(claims1([claim1(x, { amount: 90, category: "transport" })])); await tick(5); has("Your cost was sent to the studio"); await press("Add a cost"); await writeCost("70"); assert.notEqual(subOf(sentAs("POST", MC)), x);
});
test("My cost: a receipt that was not removed is tried again on the saved cost; the cost is not sent again", async () => {
  await myCosts([claim1("k1", { receiptUrl: "http://x/r.jpg" })]); await press("Change"); await press("Remove"); await press("Save"); await sentAs("PATCH", `${MC}/k1`).answer(claim1("k1")); const del = sentAs("DELETE", `${MC}/k1/receipt`); await del.cut(); await tick(5); has("but the receipt photo was not removed"); await waiting(MC).answer(claims1([claim1("k1", { receiptUrl: "http://x/r.jpg" })])); has("The cost is saved. The receipt photo was not removed."); await press("Try again"); await sentAs("DELETE", `${MC}/k1/receipt`).answer(claim1("k1")); await tick(5); not("was not removed."); none("POST", MC); none("PATCH", `${MC}/k1`);
});
test("My cost: a photo that did not upload says so on the saved cost, and only the photo goes again", async () => {
  const g = globalThis as unknown as { Image: unknown }, had = g.Image, make = document.createElement.bind(document); g.Image = class { naturalWidth = 10; naturalHeight = 10; onload = () => {}; set src(_: string) { setTimeout(() => this.onload(), 0); } }; URL.createObjectURL = () => "blob:x"; URL.revokeObjectURL = () => {};
  Object.assign(globalThis, { FormData: (await import("node:buffer"), (await new Response(new URLSearchParams("a=1")).formData()).constructor) }); document.createElement = ((t: string) => (t === "canvas" ? { getContext: () => ({ fillRect() {}, drawImage() {} }), toBlob: (ok: (b: Blob) => void) => ok(new Blob(["x"], { type: "image/jpeg" })) } : make(t))) as typeof document.createElement;
  try {
    await myCosts(); await press("Add a cost"); const el = document.querySelector('input[type="file"]') as HTMLInputElement; Object.defineProperty(el, "files", { value: [new File(["x"], "r.jpg")], configurable: true }); await act(async () => { el.dispatchEvent(new w.Event("change", { bubbles: true })); }); await writeCost("300"); await tick(10); const id = subOf(sentAs("POST", MC)); await sentAs("POST", MC).answer(claim1(id, { category: "transport" })); await tick(5); if (asks.some(a => !a.done && a.method === "PATCH")) await sentAs("PATCH", `${MC}/${id}`).answer(claim1(id)); await tick(5);
    await sentAs("POST", `${MC}/${id}/receipt`).answer({}, 500); await tick(5); has("Sent to the studio, but the receipt photo did not upload"); await waiting(MC).answer(claims1([claim1(id)])); has("The cost is saved. The receipt photo did not upload."); await press("Try again"); await sentAs("POST", `${MC}/${id}/receipt`).answer(claim1(id, { receiptUrl: "http://x/r.jpg" })); await tick(5); not("did not upload."); none("POST", MC);
  } finally { g.Image = had; document.createElement = make; }
});
test("My costs: not loaded is not empty; all of them can be reached and the sums are of all", async () => {
  await open(<MyCosts title="Costs I paid for programs" canAdd={false} />); await waiting(MC).cut(); has("Your costs did not load."); await press("Load it again"); await waiting(MC).answer(claims1(Array.from({ length: 50 }, (_, i) => claim1(`q${i}`)), sums([230, 69000]), 230)); has("waiting ৳69,000", "(180 left)"); await press(/^Show more/); await waiting(MC, { skip: "50" }).answer(claims1(Array.from({ length: 50 }, (_, i) => claim1(`q${50 + i}`)), sums([230, 69000]), 230)); has("(130 left)");
});

// ─── My account, a studio's own data, and StuPanel's own panel ───────────────
import { MyProfile } from "../src/components/account/my-profile";
import { SignInSecurity } from "../src/components/account/sign-in-security";
import { SignedInDevices, StudioSessions } from "../src/components/account/signed-in-devices";
import { OwnershipPanel } from "../src/components/account/ownership-panel";
import { DeleteDrawer, type DataStatus } from "../src/components/studio-data/studio-data";
import { DataPane } from "../src/app/(app)/settings/_panes/data";
import AdminStudios from "../src/app/admin/studios/page";
import AdminUsers from "../src/app/admin/users/page";
import AdminStudio from "../src/app/admin/studios/[id]/page";
import AdminBilling from "../src/app/admin/billing/page";
import { StudioDeletionsTab } from "../src/app/admin/_components/studio-deletions";
import { sayWhy } from "../src/lib/call-api";

const PF = "/profile", SEC = "/account/security", SESS = "/account/sessions", OWN = "/account/ownership";
const person1 = (o: object = {}) => ({ id: "u1", email: "a@b.test", firstName: "Made", lastName: "Up", phone: "017", bio: null, role: "manager", isOwner: false, hasPassword: true, ...o });
const fieldOf = (label: string) => { const l = [...document.querySelectorAll("label")].find(x => x.textContent!.trim().startsWith(label)); assert.ok(l, `no field ${label}`); return l.querySelector("input, textarea, select") as HTMLInputElement; };
const withHost = (x: React.ReactNode) => open(<>{x}<FeedbackHost /></>);

test("My profile: not loaded is never an empty form; an emptied box takes the value off and the rest is not sent", async () => {
  await withHost(<MyProfile embedded />); await waiting(PF).cut(); has("Your profile did not load"); assert.equal(document.querySelectorAll("form").length, 0);
  await press("Load it again"); await waiting(PF).answer(person1()); assert.equal(fieldOf("Phone").value, "017"); assert.equal(button("Save changes").disabled, true);
  await put(fieldOf("Phone"), ""); await put(fieldOf("Last name"), "Upp "); await press("Save changes"); const a = sentAs("PATCH", PF); assert.deepEqual(a.body, { lastName: "Upp", phone: null });
  await put(fieldOf("Last name"), "Upper"); await put(fieldOf("About"), "New line"); await a.answer({ id: "u1", email: "a@b.test", firstName: "Made", lastName: "Upp", phone: null, bio: null, role: "manager", isOwner: false });
  has("Saved"); assert.equal(fieldOf("Last name").value, "Upper"); assert.equal(fieldOf("About").value, "New line"); assert.equal(fieldOf("Phone").value, "");
  await press("Saved"); assert.deepEqual(sentAs("PATCH", PF).body, { lastName: "Upper", bio: "New line" });
});
test("My profile: no answer keeps what was typed and is not stuck; what StuPanel has then decides", async () => {
  await withHost(<MyProfile embedded />); await waiting(PF).answer(person1()); await put(fieldOf("Phone"), "018"); await press("Save changes"); await sentAs("PATCH", PF).cut(); await waiting(PF).answer(person1()); has("may not be saved"); assert.equal(fieldOf("Phone").value, "018");
  await press("Save changes"); await sentAs("PATCH", PF).answer({}, 502); await waiting(PF).answer(person1({ phone: "018" })); has("Saved"); not("may not be saved");
  await put(fieldOf("Current password"), "old-pass"); await put(fieldOf("New password"), "new-pass-1"); await put(fieldOf("Type it again"), "new-pass-1"); await press("Change password"); await sentAs("PATCH", `${PF}/change-password`).cut(); has("may already be changed"); assert.equal(fieldOf("New password").value, "new-pass-1"); assert.equal(button("Change password").disabled, false); none("GET", PF);
  await press("Change password"); await sentAs("PATCH", `${PF}/change-password`).answer({ message: "Current password is incorrect" }, 400); has("Current password is incorrect"); assert.equal(fieldOf("Current password").value, "old-pass");
  await press("Change password"); await sentAs("PATCH", `${PF}/change-password`).answer({ message: "ok" }); has("Password changed"); assert.equal(fieldOf("New password").value, "");
});

const secure = (o: object = {}) => ({ email: "a@b.test", hasPassword: true, canChange: true, recovery: null, twoFactor: { on: false, app: false, email: false, backupLeft: 0 }, appSaved: false, ...o });
test("Sign-in & security: not loaded, and really not there, are two things", async () => {
  await withHost(<SignInSecurity />); await waiting(SEC).answer({}, 500); has("did not load", "Nothing is changed"); await press("Load it again"); await waiting(SEC).answer(secure()); has("Sign-in email", "a@b.test"); await shut();
  await withHost(<SignInSecurity />); await waiting(SEC).answer(secure({ canChange: false })); has("This sign-in has no email"); not("did not load");
});
test("Sign-in & security: a change without an answer is told as it really is", async () => {
  await withHost(<SignInSecurity />); await waiting(SEC).answer(secure()); await act(async () => { (document.querySelector('[aria-label="Code by email"]') as HTMLElement).click(); }); await put(document.querySelector("#pw-mail"), "pass"); await press("Turn on"); await sentAs("POST", "/account/2fa/email").cut(); await waiting(SEC).answer(secure()); has("nothing is changed yet"); assert.equal((document.querySelector("#pw-mail") as HTMLInputElement).value, "pass");
  await press("Turn on"); await sentAs("POST", "/account/2fa/email").cut(); await waiting(SEC).answer(secure({ twoFactor: { on: true, app: false, email: true, backupLeft: 10 } })); has("2-step sign-in is on", "Your backup codes did not arrive"); assert.equal(document.querySelector("#pw-mail"), null);
  await press("Change"); await put(document.querySelector('input[type="email"]'), "n@b.test"); await put(document.querySelector("#pw-email"), "pass"); await press("Send code to the new email"); const s = sentAs("POST", "/account/email-change"); await press("New codes"); has("Send code to the new email"); await s.answer({ sentTo: "n@b.test" }); await put(document.querySelector("#code-email"), "123456"); await press("Change my sign-in email"); await sentAs("POST", "/account/email-change/confirm").cut(); await waiting(SEC).answer(secure({ email: "n@b.test" })); has("You now sign in with n@b.test");
});

const device = (id: string, o: object = {}) => ({ id, device: `Made ${id}`, type: "phone", ip: null, country: null, lastUsedAt: "2026-12-01T00:00:00Z", signedInAt: `2026-12-01T00:00:0${id.length}Z`, current: false, ...o });
test("Signed-in devices: not loaded is not 'only this device'; a sign-out without an answer is looked up", async () => {
  await withHost(<SignedInDevices />); await waiting(SESS).answer({}, 500); has("we can't say where you are signed in"); not("Only this device"); await press("Load it again"); await waiting(SESS).answer([device("me", { current: true }), device("one"), device("four")]);
  await press("Sign out Made one"); const a = sentAs("POST", `${SESS}/one/sign-out`); assert.equal(button("Sign out Made four").disabled, true); await a.cut(); await waiting(SESS).answer([device("me", { current: true }), device("four")]); has("Made one is signed out"); not("did not go through");
  await press("Sign out Made four"); await sentAs("POST", `${SESS}/four/sign-out`).answer({}, 503); await waiting(SESS).answer([device("me", { current: true }), device("new4", { device: "Made four" })]); has("still signed in");
  await press("Sign out Made four"); await sentAs("POST", `${SESS}/new4/sign-out`).answer({ ok: true }); await waiting(SESS).cut(); has("from before");
});
test("Who is signed in: only a no from StuPanel says 'only the owner'", async () => {
  const P1 = "/account/studio-sessions"; await withHost(<StudioSessions />); await waiting(P1).cut(); has("we can't say where your team"); not("Only the studio owner", "Nobody else"); await press("Load it again"); await waiting(P1).answer([{ userId: "u9", name: "Rina", email: "r@b.test", isOwner: false, isMe: false, avatarUrl: null, devices: [device("one")] }]);
  await press("Sign out everywhere"); await sayYes("Sign out everywhere"); await sentAs("POST", `${P1}/person/u9/sign-out`).cut(); await waiting(P1).answer([]); has("Rina is signed out everywhere", "Nobody else is signed in"); await shut(); await withHost(<StudioSessions />); await waiting(P1).answer({ message: "x" }, 403); has("Only the studio owner can see this");
});

const inviteOf = (to: string) => ({ id: "t1", toEmail: to, toName: null, keepOld: true, expiresAt: "2031-01-08T00:00:00Z" });
test("Giving the studio: the waiting invitation and the team load apart; nothing chosen is lost", async () => {
  await withHost(<OwnershipPanel />); await waiting(OWN).answer(null); has("we can't say if an invitation is waiting"); not("Give the studio"); await press("Load it again"); await waiting(OWN).answer({ pending: null }); await press("Give the studio"); await waiting(`${OWN}/candidates`).cut(); has("nobody can be chosen yet"); not("Nobody in your team");
  await press("Load it again"); await waiting(`${OWN}/candidates`).answer([{ id: "m1", name: "Rina", email: "r@b.test", role: "staff" }]); await put(document.querySelector("select"), "m1"); await put(document.querySelector('input[type="password"]'), "pass"); await press("Send the invitation"); await sentAs("POST", OWN).cut(); await waiting(OWN).answer({ pending: null }); has("no invitation is waiting"); assert.equal(document.querySelector("select")!.value, "m1");
  await press("Send the invitation"); await sentAs("POST", OWN).cut(); await waiting(OWN).answer({ pending: inviteOf("r@b.test") }); has("is waiting", "to accept"); not("no invitation is waiting. Try");
  await press("Cancel"); await sentAs("POST", `${OWN}/cancel`).cut(); await waiting(OWN).answer({ pending: inviteOf("r@b.test") }); has("It is not cancelled yet", "to accept"); await press("Cancel"); await sentAs("POST", `${OWN}/cancel`).answer({}, 504); await waiting(OWN).answer({ pending: null }); has("you are still the owner", "Give the studio");
});

const dataOf = (o: object = {}) => ({ studioName: "Made Up", ownerEmail: "a@b.test", hasPassword: true, scheduledFor: null, requestedAt: null, requestedBy: null, daysLeft: null, deleteAfterDays: 15, lastExportAt: null, counts: { clients: 2, programs: 0, team: 0, invoices: 0, payments: 0, quotes: 0, contracts: 0, photoSelections: 0, songs: 0, gear: 0 }, ...o });
test("Studio data: a file that was made or a download that began is not 'you have it'; only the owner says that", async () => {
  await withHost(<DeleteDrawer status={dataOf({ lastExportAt: new Date().toISOString() }) as DataStatus} onClose={() => {}} />); has("A file was made, but do you have it?"); not("Your data is downloaded", "You have your data"); await press("Continue"); has("I do not have a file with my data"); await press("Back");
  await act(async () => { (document.querySelector('input[type="checkbox"]') as HTMLElement).click(); }); has("You have your data"); await press("Continue"); not("I do not have a file"); for (const b of [...document.querySelectorAll('[role="checkbox"]')]) await act(async () => { (b as HTMLElement).click(); });
  await press("Continue"); await put(document.querySelector("#del-name"), "made up"); await put(document.querySelector("#pw-delete"), "pass"); await press("Send me the confirmation email"); const a = sentAs("POST", "/studio-data/delete/request"); assert.equal((a.body as { exported: boolean }).exported, true); assert.equal((a.body as { confirmations: string[] }).confirmations.length, 5); await a.cut(); has("The email may be on its way"); assert.equal((document.querySelector("#pw-delete") as HTMLInputElement).value, "pass"); await shut();
  await withHost(<DeleteDrawer status={dataOf() as DataStatus} onClose={() => {}} />); has("Download your data first"); assert.equal(document.querySelectorAll('input[type="checkbox"]').length, 0); await shut();
  await withHost(<DataPane />); await waiting("/studio-data/status").answer({}, 500); has("This did not load"); not("Only the studio owner"); await press("Load it again"); await waiting("/studio-data/status").answer(dataOf()); has("Delete this studio");
});

const asTeam = () => { sessionStorage.setItem("admin_token", "made-up"); sessionStorage.setItem("platform_user", JSON.stringify({ permissions: ["*"] })); };
const AS = "/admin/studios", stu = (id: string, o: object = {}) => ({ id, name: `Studio ${id}`, slug: id, email: null, isActive: true, createdAt: "2031-01-01", subscriptionStatus: "active", access: { state: "paid", daysLeft: 3 }, _count: { users: 1, bookings: 1, clients: 1 }, ...o });
const studiosOf = (items: object[], total = items.length, pages = 1) => ({ items, total, pages });
test("Super Admin, Studios: only the answer to what is asked now; old rows can't be changed", async () => {
  asTeam(); await withHost(<AdminStudios />); await waiting(`${AS}/deletions`).answer({ waiting: [] }); await waiting(AS).answer(studiosOf([stu("a")], 40, 3)); has("Studio a", "40 in all"); await press("Next"); const two = waiting(AS, { page: "2" });
  await put(document.querySelector("select"), "trial"); const t = waiting(AS, { status: "trial" }); assert.equal(t.q.get("page"), "1"); await t.answer(studiosOf([stu("b")])); await two.answer(studiosOf([stu("late")], 40, 3)); has("Studio b", "1 found"); not("Studio late");
  await press("Suspend"); await sayYes("Suspend"); const s = sentAs("PATCH", `${AS}/b/suspend`); assert.equal(button("Delete").disabled, true); await s.cut(); await waiting(AS, { status: "trial" }).answer({}, 500); has("from before", "No answer came"); assert.equal(button("Suspend").disabled, true); await press("Load it again"); await waiting(AS).answer(studiosOf([stu("b", { isActive: false })])); await press("Activate"); await sentAs("PATCH", `${AS}/b/reactivate`).answer({ id: "b" }); await waiting(AS).answer(studiosOf([stu("b")])); has("Studio b is on again");
});
test("Super Admin, Archived: not loaded is not 'none'; a restore without an answer is looked up", async () => {
  asTeam(); auto = a => (a.path === AS || a.path === `${AS}/deletions` ? a.path === AS ? studiosOf([]) : { waiting: [] } : undefined); const arch = (id: string) => stu(id, { archivedAt: "2031-01-01", daysLeft: 9, expired: false });
  await withHost(<AdminStudios />); await press("Archived"); await waiting(`${AS}/archived`).answer({ message: "x" }, 500); has("The archived studios did not load"); not("No archived studios"); await press("Load it again"); await waiting(`${AS}/archived`).answer([arch("a"), arch("b")]); has("2 archived studios");
  await press("Restore"); await sentAs("POST", `${AS}/a/restore`).cut(); await waiting(`${AS}/archived`).answer([arch("b")]); await waiting(`${AS}/a`).answer({ slug: "a", deletedAt: null }); has("Studio a is back", "1 archived studio");
  await press("Delete"); await put(document.querySelector("#del-name"), "studio b"); await put(document.querySelector("#del-code"), "123456"); await sayYes("Delete"); await sentAs("POST", `${AS}/b/permanent-delete`).cut(); await waiting(`${AS}/b`).cut(); has("may or may not be deleted"); assert.equal((document.querySelector("#del-name") as HTMLInputElement).value, "studio b");
});
const usersOf = (word: string, on = true) => ({ total: 1, totalUsers: 9, pages: 1, items: [{ id: "s1", name: `Of ${word}`, slug: "s", createdAt: "2031-01-01", state: "open", ownerName: null, counts: { owner: 0, manager: 0, team: 1, freelancer: 0, total: 1 }, users: [{ id: "p1", name: "Rina", email: "r@b.test", username: null, phone: null, kind: "team", works: [], canLogIn: true, isActive: on, isSuperAdmin: false, createdAt: "2031-01-01", lastLoginAt: null, otherStudios: 0, matched: true }] }] });
test("Super Admin, Users: the last word wins, and a change without an answer is not stuck", async () => {
  asTeam(); const U = "/admin/users/by-studio"; await withHost(<AdminUsers />); await waiting(U).cut(); has("The people did not load"); not("0 people", "No studios yet"); const box = () => document.querySelector('[aria-label^="Search studio"]');
  await put(box(), "ab"); await press("Search"); const one = waiting(U, { search: "ab" }); await put(box(), "abc"); await press("Search"); await waiting(U, { search: "abc" }).answer(usersOf("abc")); await one.answer(usersOf("ab")); has("Of abc", "Rina"); not("Of ab1");
  await press("Disable"); await sayYes("Turn off"); const p = sentAs("PATCH", "/admin/users/p1"); assert.deepEqual(p.body, { isActive: false }); await p.cut(); await waiting(U).answer(usersOf("abc", false)); has("it shows how Rina is now", "Disabled"); assert.equal(button("Enable").disabled, false);
});
test("Super Admin, Being deleted: three lists, each with its own trouble and the real counts", async () => {
  asTeam(); const D = `${AS}/deleted`, F = `${AS}/former`; await withHost(<StudioDeletionsTab />); await waiting(`${AS}/deletions`).cut(); await waiting(F).answer({}, 500); await waiting(D).answer({ rows: Array.from({ length: 50 }, (_, i) => ({ id: `d${i}`, name: `Gone ${i}`, requestedAt: null, deletedAt: "2031-01-01T00:00:00Z" })), total: 130, mark: "m" });
  has("we can't say if there are any", "The former owners did not load", "130", "50 of 130 shown"); not("No studio is waiting", "No former owners yet"); await press("Show more"); await waiting(D, { skip: "50" }).answer({ rows: Array.from({ length: 50 }, (_, i) => ({ id: `d${50 + i}`, name: `Gone ${50 + i}`, requestedAt: null, deletedAt: "2031-01-01T00:00:00Z" })), total: 130, mark: "m" }); has("100 of 130 shown");
  const again = [...document.querySelectorAll("button")].filter(b => b.textContent === "Load it again"); assert.equal(again.length, 2); await act(async () => again[1].click()); await waiting(F).answer({ rows: [{ id: "f1", studioName: "Old one", ownerName: "Rina", ownerEmail: "r@b.test", ownerPhone: null, studioPhone: null, joinedAt: null, deletedAt: "2031-01-01T00:00:00Z", deletedBy: "owner" }], total: 1, mark: "m" });
  await press("Remove Rina's contact details"); await press("Remove"); await sentAs("DELETE", `${F}/f1`).cut(); has("Press Remove again", "Remove these contact details?"); await press("Remove"); await sentAs("DELETE", `${F}/f1`).answer({ removed: true }); await waiting(F).answer({ rows: [], total: 0, mark: "n" }); has("No former owners yet");
  assert.deepEqual(sayWhy(" Ticket 1 "), { "X-Reason": "Ticket 1" }); assert.match(sayWhy("মালিক\nফোনে")["X-Reason"], /^utf8:[\x20-\x7e]+$/);
});

const studioPage = (o: object = {}) => ({ studio: { ...stu("a"), storageUsedMb: 1, r2Enabled: false, r2StorageLimitMb: 0, currency: "USD", plan: { id: "p", name: "Pro", priceMonthly: "900", currency: "BDT" } }, counts: { programs: 1, clients: 1, users: 1, programsLast30: 0, clientPayments: 2, logins30: 1, planRequests: 73, tickets: 41 }, money: { planPaid: [{ currency: "USD", amount: 9 }, { currency: "BDT", amount: 700000 }], planPayments: 71, pendingRequests: 1, clientPaid: [{ currency: "USD", amount: 1200.5 }] }, activity: { lastLoginAt: null, daysSinceLogin: 1, lastProgramAt: null, health: 50 }, users: [], ...o });
test("Super Admin, one studio: everything it ever paid, each currency on its own, and lists to their end", async () => {
  asTeam(); setPath({ id: "a" }); await withHost(<AdminStudio />); await waiting("/admin/plans").answer([]); await waiting(`${AS}/a/overview`).cut(); has("This studio did not load"); await press("Load it again"); await waiting(`${AS}/a/overview`).answer(studioPage()); has("৳7,00,000 + $9", "71 payments in all · 1 waiting", "$1,200.5", "Plan payments73", "Support41"); not("৳7,00,009", "৳1,2");
  await press(/^Plan payments/); const L = `${AS}/a/list/payments`, rows = (from: number, n: number) => ({ rows: Array.from({ length: n }, (_, i) => ({ id: `i${from + i}`, total: 9, currency: "USD", status: "paid", paymentMethod: "bkash", createdAt: "2031-01-01" })), total: 73, mark: "m" }); await waiting(L).cut(); has("The plan payments did not load"); not("No plan payments yet"); await press("Load it again"); await waiting(L).answer(rows(0, 30)); has("$9", "30 of 73 shown"); await press("Show more"); await waiting(L, { skip: "30" }).answer(rows(30, 30)); has("60 of 73 shown"); await press("Show more"); await waiting(L, { skip: "60" }).answer(rows(60, 13)); not("shown");
});

const BR = "/admin/billing/requests", BS = "/admin/billing/summary";
const req1 = (id: string, o: object = {}) => ({ id, number: id, state: "pending", amount: 900, currency: "BDT", method: "bkash", trxId: `T${id}`, senderNumber: "017", planName: "Pro", interval: "monthly", rejectReason: null, submittedAt: "2031-01-01", approvedAt: null, periodEnd: null, company: { id: "a", name: `Studio ${id}`, email: null, phone: null }, ...o });
const reqs = (rows: object[], total = rows.length) => ({ rows, total, mark: `m${total}` });
const cur1 = (currency: string, total: number, o: object = {}) => ({ currency, total, count: 1, byMethod: { bkash: total }, byPlan: {}, pending: { count: 0, amount: 0 }, ...o });
const planPays = async (rows: object[] = [req1("r1"), req1("r2", { currency: "USD", amount: 12.5 })], total = rows.length) => { asTeam(); await withHost(<AdminBilling />); await waiting(BS).answer({ byCurrency: [cur1("BDT", 1000)] }); await waiting(BR).answer(reqs(rows, total)); };
test("Plan payments: not loaded is not 'none waiting'; the whole list and its real count", async () => {
  asTeam(); await withHost(<AdminBilling />); await waiting(BR).answer({ message: "x" }, 500); has("we can't say if any are waiting"); not("No payments waiting"); await waiting(BS).cut(); has("The sums of these days did not load"); not("৳0");
  await act(async () => { [...document.querySelectorAll("button")].filter(b => b.textContent === "Load it again").pop()!.click(); }); await waiting(BR, { status: "pending" }).answer(reqs(Array.from({ length: 50 }, (_, i) => req1(`r${i}`)), 260)); has("Waiting260", "50 of 260 shown"); await press(/^All/); await waiting(BR, { status: "all" }).answer(reqs([], 0)); has("No payments yet.");
});
test("Plan payments: sums of the days of now, no currency added to another, and two days explained", async () => {
  await planPays(); has("৳1,000", "$12.5", "The CSV goes by another day"); not("৳12.5"); const days = [...document.querySelectorAll('input[type="date"]')] as HTMLInputElement[], n = days[0].value; await put(days[0], "2026-01-01"); const slow = waiting(BS, { from: "2026-01-01" }); not("৳1,000"); await put(days[0], "2026-02-01"); await waiting(BS, { from: "2026-02-01" }).answer({ byCurrency: [cur1("BDT", 5), cur1("USD", 7)] }); await slow.answer({ byCurrency: [cur1("BDT", 99999)] }); has("৳5", "$7", "USD"); not("৳99,999", "৳12"); await put(days[0], "2099-01-01"); has("The first day is after the last one"); assert.ok(n);
});
test("Plan payments: one decision at a time; without an answer the request itself is asked", async () => {
  await planPays(); await press("Confirm"); await sayYes("Yes, confirm"); const a = sentAs("POST", `${BR}/r1/approve`); for (const b of [...document.querySelectorAll("button")].filter(x => /^( )?(Confirm|Reject)$/.test(x.textContent!))) assert.equal(b.disabled, true);
  await a.cut(); await waiting(`${BR}/r1`).answer(req1("r1", { state: "approved", periodEnd: "2031-02-01", freeDays: 2 })); has("Studio r1 is on, paid until", "2 free trial days"); await waiting(BS).answer({ byCurrency: [cur1("BDT", 1900)] }); await waiting(BR).cut(); has("nothing can be decided on it"); assert.equal((button(/Confirm$/) as HTMLButtonElement).disabled, true); await press("Load it again"); await waiting(BR).answer(reqs([req1("r3")]));
  await press(/Confirm$/); await sayYes("Yes, confirm"); await sentAs("POST", `${BR}/r3/approve`).answer({ message: "This request has already been reviewed" }, 400); await waiting(`${BR}/r3`).answer(req1("r3", { state: "rejected", reviewedBy: "Rina" })); has("already rejected by Rina");
});
test("Plan payments: a rejection that did not go through keeps its reason", async () => {
  await planPays([req1("r1")]); await press("Reject"); await put(document.querySelector("textarea"), "No money came"); await sayYes("Reject"); await sentAs("POST", `${BR}/r1/reject`).cut(); await waiting(`${BR}/r1`).answer(req1("r1")); has("still waiting. Your reason is still here"); assert.equal(document.querySelector("textarea")!.value, "No money came");
  await press("Close"); await press("Reject"); assert.equal(document.querySelector("textarea")!.value, "No money came"); await sayYes("Reject"); assert.deepEqual(sentAs("POST", `${BR}/r1/reject`).body, { reason: "No money came" }); await sentAs("POST", `${BR}/r1/reject`).cut(); await waiting(`${BR}/r1`).answer(req1("r1", { state: "rejected", rejectReason: "No money came" })); has("Request rejected"); assert.equal(document.querySelector("textarea"), null);
});

// ─── Sign-in, create account, first steps ────────────────────────────────────

import LoginPage from "../src/app/(auth)/login/page";
import ChooseStudio from "../src/app/(auth)/choose-studio/page";
import RegisterPage from "../src/app/(auth)/register/page";
import CompleteProfile from "../src/app/(auth)/complete-profile/page";
import OwnStudio from "../src/app/(auth)/own-studio/page";
import InvitePage from "../src/app/(auth)/invite/[token]/page";
import { TwoStepStep } from "../src/components/two-step";
import Onboarding from "../src/app/onboarding/page";
import { StudioSwitcher } from "../src/components/layout/studio-switcher";
import { SetupNudge } from "../src/components/setup-nudge";
import { postPublic } from "../src/lib/studio-session";
import { dialIn, wholePhone, zoneFor } from "../src/lib/studio-place";
import { COUNTRY_BY_CODE } from "../src/lib/countries";

const session1 = (o: object = {}) => ({ accessToken: "made-up-new", user: { id: "u9", role: "owner" }, company: { id: "c9", name: "Mine", onboardingCompleted: true }, ...o });
const signedOut = () => localStorage.removeItem("access_token"), entered = () => localStorage.getItem("access_token") === "made-up-new";
const val = (sel: string) => (document.querySelector(sel) as HTMLInputElement).value;
const shown = (page: React.ReactNode) => act(async () => { root = createRoot(document.body.appendChild(document.createElement("div"))); root.render(<React.Suspense fallback={null}>{page}</React.Suspense>); await new Promise(r => setTimeout(r, 5)); });
const at = (hash: string) => w.history.replaceState(null, "", `/${hash}`);
const anew = async (page: React.ReactNode) => { await act(async () => root.unmount()); document.body.innerHTML = ""; asks = []; await shown(page); };

test("An answer without an account: no internet, a broken page and half an answer are all 'no answer'", async () => {
  await shown(null); const a = postPublic("/x", {}, { lost: "L" }); await sentAs("POST", "/x").cut(); assert.deepEqual([(await a).ok, (await a).lost, (await a).error], [false, true, "L"]);
  const b = postPublic("/x", {}, { lost: "L", good: d => !!(d as { a?: 1 }).a }); await sentAs("POST", "/x").answer({ b: 1 }); assert.equal((await b).lost, true);
  const c = postPublic("/x", {}, { lost: "L" }); await sentAs("POST", "/x").answer({ message: "No" }, 401); assert.deepEqual([(await c).lost, (await c).error], [false, "No"]); const d = postPublic("/x", {}, { lost: "L" }); await sentAs("POST", "/x").answer({ message: "oops" }, 502); assert.deepEqual([(await d).lost, (await d).error], [true, "L"]);
});
test("Sign in: a lost answer frees the button and keeps what was typed", async () => {
  signedOut(); await shown(<LoginPage />); await put(document.querySelector('input[type="password"]'), "Made-up1"); const id = document.querySelector("form input")!; await put(id, "a@b.test");
  await act(async () => { document.querySelector("form")!.requestSubmit(); }); await sentAs("POST", "/auth/login").cut(); has("No answer came"); assert.equal(val('input[type="password"]'), "Made-up1"); assert.equal(entered(), false);
  await act(async () => { document.querySelector("form")!.requestSubmit(); }); await sentAs("POST", "/auth/login").answer({ hello: 1 }); has("No answer came"); assert.equal(entered(), false);
  await act(async () => { document.querySelector("form")!.requestSubmit(); }); await sentAs("POST", "/auth/login").answer(session1()); assert.equal(entered(), true);
});
test("Choose a studio: the list can be asked again, an old link can't", async () => {
  signedOut(); at("#ticket=t1"); await shown(<ChooseStudio />); await sentAs("POST", "/auth/ticket-studios").cut(); has("Your studios did not load"); await press("Try again"); await sentAs("POST", "/auth/ticket-studios").answer({ studios: [{ userId: "s1", companyId: "c", name: "Alpha", logoUrl: null, role: "owner", isOwner: true }] }); has("Alpha");
  await press(/Alpha/); await sentAs("POST", "/auth/choose-studio").cut(); has("Alpha did not open"); await press(/Alpha/); await sentAs("POST", "/auth/choose-studio").answer(session1()); assert.equal(entered(), true);
  signedOut(); await anew(<ChooseStudio />); await sentAs("POST", "/auth/ticket-studios").answer({ message: "This link has expired" }, 401); has("This link has expired"); assert.equal([...document.querySelectorAll("button")].length, 0); at("");
});
test("2-step: a lost code or a lost new code never stays stuck, and nothing lets them in without a yes", async () => {
  let done: unknown = null; await shown(<TwoStepStep step={{ ticket: "t", app: false, email: true, sentTo: "a@b.test" }} onDone={d => { done = d; }} onBack={() => {}} />); await put(document.querySelector("input"), "123456");
  await press("Continue"); await sentAs("POST", "/auth/2fa").cut(); has("No answer came"); assert.equal(button("Continue").disabled, false); await press("Continue"); await sentAs("POST", "/auth/2fa").answer({}); has("No answer came"); assert.equal(done, null);
  await press(/^Send/); await sentAs("POST", "/auth/2fa/resend").cut(); has("may be on its way"); await press("Continue"); await sentAs("POST", "/auth/2fa").answer(session1()); assert.ok(done);
});
test("Invite: not loaded is not 'no longer valid'; a lost Accept says they may be in", async () => {
  signedOut(); const p = Promise.resolve({ token: "k" }), I = "/auth/invites/k", inv = { studio: { name: "Alpha", logoUrl: null }, email: "a@b.test", firstName: "Made", invitedBy: null, expired: false, hasAccount: false };
  await shown(<InvitePage params={p} />); await waiting(I).answer({}, 500); has("The invite did not load"); not("not available"); await press("Try again"); await waiting(I).answer(inv); has("Join Alpha"); await put(document.querySelector('input[autocomplete="new-password"]'), "Made-up-123");
  await act(async () => { document.querySelector("form")!.requestSubmit(); }); await sentAs("POST", `${I}/accept`).cut(); has("you may already be in the team"); assert.equal(val('input[autocomplete="new-password"]'), "Made-up-123"); await press(/^Not for you/); await sentAs("POST", `${I}/decline`).cut(); has("may or may not be declined"); not("Invite declined");
  await anew(<InvitePage params={p} />); await waiting(I).answer({ message: "This invite is no longer valid" }, 404); has("Invite not available"); not("Try again");
});

type Robot = { callback: (t: string) => void } & Record<string, (() => void) | undefined>;
const robots: Robot[] = []; const robotOn = () => { robots.length = 0; w.turnstile = { render: (_: unknown, o: Robot) => { robots.push(o); return `r${robots.length}`; }, remove() {} }; };
test("Create account: no safety rules, no account; each try gets a new check and the words stay", async () => {
  signedOut(); robotOn(); const R = "/auth/signup-rules"; await shown(<RegisterPage />); const go = () => act(async () => { document.querySelector("form")!.requestSubmit(); });
  for (const [k, v] of [["companyName", "Made Up"], ["firstName", "Rina"], ["lastName", "K"], ["email", "r@b.test"], ["password", "Made-up-123"]]) await put(document.querySelector(`#${k}`), v);
  await go(); none("POST", "/auth/register"); has("still loading"); await waiting(R).cut(); has("The safety check did not load"); await go(); none("POST", "/auth/register"); await press("Load it again"); await waiting(R).answer({ robotCheck: 7 }); has("The safety check did not load"); await press("Load it again"); await waiting(R).answer({ robotCheck: "key" }); await tick(5);
  await go(); none("POST", "/auth/register"); has("is not finished yet"); await act(async () => robots[0]["error-callback"]!()); has("check did not finish"); await press("Start the check again"); assert.equal(robots.length, 2); await act(async () => robots[1].callback("tok1")); not("check did not finish");
  await go(); const a = sentAs("POST", "/auth/register"); assert.equal((a.body as { robotToken: string }).robotToken, "tok1"); await a.cut(); has("may already be made"); assert.equal(val("#password"), "Made-up-123"); assert.equal(robots.length, 3); await go(); none("POST", "/auth/register");
  await act(async () => robots[2].callback("tok2")); await go(); const b = sentAs("POST", "/auth/register"); assert.equal((b.body as { robotToken: string }).robotToken, "tok2"); await b.answer({ message: "Email in use" }, 409); has("Email in use"); assert.equal(val("#companyName"), "Made Up"); delete w.turnstile;
});
test("Create account: the check that does not load can be started again", async () => {
  signedOut(); await shown(<RegisterPage />); await waiting("/auth/signup-rules").answer({ robotCheck: "key" }); const s = document.querySelector('script[src*="turnstile"]')!; await act(async () => { s.dispatchEvent(new w.Event("error")); await new Promise(r => setTimeout(r, 0)); }); has("check did not load");
  await press("Start the check again"); robotOn(); await act(async () => { document.querySelector('script[src*="turnstile"]')!.dispatchEvent(new w.Event("load")); await new Promise(r => setTimeout(r, 0)); }); assert.equal(robots.length, 1); not("check did not load"); delete w.turnstile;
});
test("Complete profile: no form before StuPanel's own start; typed words stay after a lost answer", async () => {
  signedOut(); at("#ticket=g1"); const G = "/auth/google/signup-info"; await shown(<CompleteProfile />); assert.equal(document.querySelector("form"), null); await sentAs("POST", G).cut(); has("did not load"); assert.equal(document.querySelector("form"), null); await press("Try again"); await sentAs("POST", G).answer({ email: "r@b.test", suggestedName: "Rina" }); has("r@b.test");
  const box = () => [...document.querySelectorAll("form input")]; await put(box()[0], "My own name"); await put(box()[2], "Made-up-123"); await put(box()[3], "Made-up-123"); await press("Create my studio"); await sentAs("POST", "/auth/google/signup").cut(); has("may already be made"); assert.equal((box()[0] as HTMLInputElement).value, "My own name"); await press("Create my studio"); await sentAs("POST", "/auth/google/signup").answer({ message: "This email has an account" }, 409); has("Go to sign in");
  await anew(<CompleteProfile />); await sentAs("POST", G).answer({ message: "This link has expired" }, 401); has("Start again with Google"); not("Try again"); at("");
  localStorage.setItem("access_token", "made-up-cp"); whoLate = true; await anew(<CompleteProfile />); await waiting("/auth/me").answer({}, 500); has("Your studio did not load"); await press("Try again"); await waiting("/auth/me").answer({ company: { name: "Kept" } }); assert.equal((box()[0] as HTMLInputElement).value, "Kept");
  await put(box()[2], "Made-up-123"); await put(box()[3], "Made-up-123"); await press("Continue to Setup"); await sentAs("PATCH", "/auth/complete-profile").cut(); await waiting("/profile").answer({ hasPassword: false }); has("it may not be saved");
});
const osList = (can: boolean, own = false) => ({ currentUserId: "u1", canOpenOwn: can, invites: [], studios: [{ userId: "u1", name: "Team one", isOwner: false }, ...(own ? [{ userId: "u9", name: "Mine", isOwner: true }] : [])] });
test("Own studio: not known is not 'you can't'; a lost create is looked up and never sent twice", async () => {
  await shown(<OwnStudio />); await waiting("/auth/studios").cut(); has("We can't say yet"); not("You can't open"); await press("Try again"); await waiting("/auth/studios").answer(osList(true)); const box = () => [...document.querySelectorAll("form input")];
  await put(box()[0], "Mine"); await act(async () => { document.querySelector("form")!.requestSubmit(); }); await sentAs("POST", "/auth/own-studio/code").answer({ sentTo: "a@b.test", needPassword: false }); await put(document.querySelector('input[autocomplete="one-time-code"]'), "123456"); await act(async () => { document.querySelector("form")!.requestSubmit(); });
  await sentAs("POST", "/auth/own-studio").cut(); await waiting("/auth/studios").answer(osList(false, true)); has("You have your own studio"); await press("Open Mine"); const s = sentAs("POST", "/auth/switch-studio"); assert.deepEqual(s.body, { userId: "u9" }); await s.answer(session1()); assert.equal(entered(), true);
  localStorage.setItem("access_token", "made-up-os2"); await anew(<OwnStudio />); await waiting("/auth/studios").answer(osList(false)); has("You can't open a studio with this login");
});

test("First steps: time and phone go by the chosen country, never by where the guess came from", async () => {
  await shown(null); const c = (x: string) => COUNTRY_BY_CODE.get(x)!; const US = ["America/New_York", "America/Los_Angeles"];
  assert.equal(zoneFor(c("BD"), "America/New_York", "US", ["Asia/Dhaka"]), "Asia/Dhaka"); assert.equal(zoneFor(c("US"), "America/Los_Angeles", "US", US), "America/Los_Angeles"); assert.equal(zoneFor(c("US"), "Asia/Dhaka", "BD", US), c("US").tz); assert.equal(zoneFor(c("IN"), "Asia/Calcutta", null, ["Asia/Kolkata"]), c("IN").tz);
  assert.equal(dialIn("+8801712345678"), "+880"); assert.equal(wholePhone("+880", "01712345678"), "+8801712345678"); assert.equal(wholePhone("+971", "+8801712345678"), "+8801712345678"); assert.equal(wholePhone("+880", ""), "");
});
const ob = async (o: object = {}) => { meLate = () => true; await shown(<Onboarding />); await waiting("/companies/me").answer({ name: "Alpha Studio", phone: "+8801712345678", logoUrl: null, onboardingCompleted: false, ...o }); };
const SC = "/site/slug-check", ON = "/companies/onboarding";
test("First steps: a late country guess or a late studio never writes over what was chosen", async () => {
  meLate = () => true; await shown(<Onboarding />); const geo = waiting("/api/geo"); not("Continue"); await waiting("/companies/me").cut(); has("Your studio did not load"); await press("Load it again"); await waiting("/companies/me").answer({ name: "Alpha Studio", phone: "+8801712345678", onboardingCompleted: false });
  await press(/^United Arab Emirates|^.{0,4}UAE|Emirates/); await geo.answer({ country: "IN" }); has("AED"); await press("Continue"); assert.equal(val('select[aria-label="Country code"]'), "+880"); assert.equal(val('input[type="tel"]').replace(/\D/g, ""), "1712345678");
});
test("First steps: the address answer counts for that address only; not known asks for a choice", async () => {
  await ob(); await press("Continue"); await tick(480); const old = waiting(SC, { slug: "alpha-studio" }); const box = () => document.querySelector('input[aria-label*="address" i], input#slug, input[placeholder*="studio" i][class*="font-semibold"]') ?? [...document.querySelectorAll("input")].find(i => i.value === "alpha-studio")!; const el = box();
  await put(el, "beta"); await old.answer({ ok: true }); assert.equal(button("Continue").disabled, true); await tick(480); await waiting(SC, { slug: "beta" }).cut(); has("We could not check if beta.stupanel.com is free"); assert.equal(button("Continue").disabled, true);
  await press("Check again"); await tick(480); await waiting(SC, { slug: "beta" }).answer({ ok: false, message: "Taken by another studio" }); has("Taken by another studio"); await press("I'll choose it later"); has("You choose your address later"); assert.equal(button("Continue").disabled, false); await press("Choose it now"); await tick(480); await waiting(SC, { slug: "beta" }).answer({ ok: true }); assert.equal(button("Continue").disabled, false);
});
const toEnd = async () => { await press("Continue"); await tick(480); await waiting(SC).answer({ ok: true }); await press("Continue"); await press("Continue"); await press(/^Finish|Open my studio|^Done/); };
test("First steps: both saves are looked up after a lost answer, and a refresh goes on from there", async () => {
  await ob(); await toEnd(); const f = sentAs("PATCH", ON); assert.equal((f.body as { phone: string }).phone, "+8801712345678"); await f.cut(); await waiting("/companies/me").answer({ name: "Alpha Studio", phone: "", onboardingCompleted: false }); has("your studio is not saved yet"); await press(/^Finish|Open my studio|^Done/);
  await sentAs("PATCH", ON).cut(); await waiting("/companies/me").answer({ name: "Alpha Studio", phone: "", onboardingCompleted: true }); await waiting("/site").answer({ slug: "made-first" }); await sentAs("PATCH", "/site").cut(); await waiting("/site").cut(); has("We can't say yet if alpha-studio.stupanel.com is saved"); none("PATCH", "/site");
  await anew(<Onboarding />); await waiting("/companies/me").answer({ name: "Alpha Studio", phone: "", onboardingCompleted: true }); await waiting("/site").answer({ slug: "made-first" }); none("PATCH", "/site"); has("made-first.stupanel.com", "alpha-studio.stupanel.com is not saved");
  await press("Try to save it again"); await waiting("/site").answer({ slug: "made-first" }); await sentAs("PATCH", "/site").answer({ slug: "alpha-studio" }); not("is not saved"); has("alpha-studio.stupanel.com"); assert.equal(Object.keys(localStorage).some(k => k.startsWith("sp-first-steps")), false);
});
test("First steps: a refresh half-way keeps the words; a refused address says the real one; late packages are said", async () => {
  await ob(); await press("Continue"); await put([...document.querySelectorAll("input")].find(i => i.value === "Alpha Studio")!, "Gamma Films"); await anew(<Onboarding />); await waiting("/companies/me").answer({ name: "Alpha Studio", phone: "", onboardingCompleted: false }); assert.ok([...document.querySelectorAll("input")].some(i => i.value === "Gamma Films")); await tick(480); await waiting(SC, { slug: "gamma-films" }).answer({ ok: true });
  await press("Continue"); await press("Continue"); await press(/^Finish|Open my studio|^Done/); await sentAs("PATCH", ON).answer({ success: true, packagesReady: false }); await waiting("/site").answer({ slug: "made-first" }); await sentAs("PATCH", "/site").answer({ message: "This address was just taken" }, 409); has("made-first.stupanel.com", "gamma-films.stupanel.com is not saved. This address was just taken", "packages are still being added");
});

const SWL = "/auth/studios", swOf = (o: object = {}) => ({ currentUserId: "u1", canOpenOwn: false, studios: [{ userId: "u1", companyId: "c1", name: "Alpha", logoUrl: null, role: "owner", isOwner: true }], invites: [], ...o });
const inv1 = { userId: "i1", companyId: "c2", name: "Beta", logoUrl: null, role: "staff", isOwner: false };
test("Studio switcher: a list that did not load is not 'one studio'; looking back asks again", async () => {
  await withHost(<StudioSwitcher name="Alpha" sub="Owner" />); await waiting(SWL).cut(); has("Studios didn't load"); await act(async () => { w.dispatchEvent(new w.Event("focus")); }); await waiting(SWL).cut(); await press(/Switch studio/); await waiting(SWL).cut(); has("we can't say if you have others"); await press("Load it again"); await waiting(SWL).answer(swOf()); not("did not load"); assert.equal(document.querySelectorAll('[aria-haspopup="dialog"]').length, 0);
});
test("Studio switcher: a confirmed invite goes at once; a lost one is looked up; opening asks again", async () => {
  await withHost(<StudioSwitcher name="Alpha" />); await waiting(SWL).answer(swOf({ invites: [inv1] })); has("1 invite waiting"); await press(/Switch studio/); const before = waiting(SWL); await press(/^Accept/); await sentAs("POST", "/auth/my-invites/i1/accept").answer({ ok: true }); const after = waiting(SWL); await before.answer(swOf({ invites: [inv1] })); assert.equal([...document.querySelectorAll("button")].some(b => /^Accept/.test(b.textContent!)), false); await after.cut(); has("You joined Beta", "could not be read again"); await shut();
  localStorage.setItem("access_token", "made-up-sw2"); await withHost(<StudioSwitcher name="Alpha" />); await waiting(SWL).answer(swOf({ invites: [inv1] })); await press(/Switch studio/); await waiting(SWL).answer(swOf({ invites: [inv1] })); await press(/^Decline/); await sentAs("POST", "/auth/my-invites/i1/decline").cut(); await waiting(SWL).answer(swOf()); has("Invite from Beta declined");
});

const ndSet = (o: object = {}) => ({ setup: {}, ...o });
test("Setup reminder: a check that failed is tried again, and Skip and Hidden stay", async () => {
  meLate = () => true; const real = globalThis.setTimeout; const quick = ((f: () => void, ms?: number) => real(f, ms && ms >= 5000 && ms <= 60_000 && ms !== 30_000 ? 1 : ms)) as typeof setTimeout; globalThis.setTimeout = quick; w.setTimeout = quick;
  try {
    const up = async () => { await open(<SetupNudge />); await waiting("/companies/me").answer({ name: "Alpha" }); await tick(5); }; const miss = async () => { await waiting("/companies/me").cut(); await waiting("/companies/settings").answer(ndSet()); await tick(10); }; await up(); assert.equal(document.querySelector('[role="dialog"]'), null); await miss(); await waiting("/companies/me").answer({ name: "Alpha" }); await waiting("/companies/settings").answer(ndSet()); assert.ok(document.querySelector('[role="dialog"]'));
    await press(/Skip/); await tick(300); assert.equal(document.querySelector('[role="dialog"]'), null); await act(async () => root.unmount()); asks = []; await up(); none("GET", "/companies/settings"); await act(async () => root.unmount());
    localStorage.setItem("sp_signin_at", "77"); asks = []; await up(); for (let i = 0; i < 4; i++) await miss(); assert.equal(asks.filter(a => a.path === "/companies/settings").length, 4); assert.equal(document.querySelector('[role="dialog"]'), null); await act(async () => root.unmount());
    asks = []; await up(); await waiting("/companies/me").answer({ name: "Alpha" }); await waiting("/companies/settings").answer(ndSet({ setup: { hidden: true } })); assert.equal(document.querySelector('[role="dialog"]'), null);
  } finally { globalThis.setTimeout = real; }
});

// ─── Help & Support, and StuPanel's own desk ─────────────────────────────────

import HelpPage from "../src/app/(app)/support/page";
import AdminDesk from "../src/app/admin/support/page";
import SupportSettings from "../src/app/admin/settings/support/page";

const HT = "/support/tickets", tk = (id: string, o: object = {}) => ({ id, ticketNumber: `TKT-${id}`, subject: `About ${id}`, status: "open", priority: "medium", category: "general", createdAt: "2031-01-01T00:00:00.000Z", lastMessageAt: "2031-01-01T00:00:00.000Z", unread: false, _count: { messages: 1 }, messages: [], ...o });
const hList = (ids: string[], pages = 1) => ({ items: ids.map(x => tk(x)), pages }), hStats = (o: object = {}) => ({ open: 2, inProgress: 0, waiting: 0, resolved: 0, closed: 0, total: 2, unread: 0, note: "Our note", ...o });
const sm = (id: string, o: object = {}) => ({ id, senderType: "admin", kind: "message", content: `Text ${id}`, createdAt: "2031-01-01T00:00:00.000Z", mine: false, senderName: "StuPanel Support", attachments: [], ...o });
const ticketOf = (messages: object[], o: object = {}) => tk("t1", { rating: null, ratingNote: null, more: false, messages, ...o });
const bubbles = () => [...document.querySelectorAll("p.whitespace-pre-wrap")].map(p => p.textContent);
const say1 = () => document.querySelector('textarea[aria-label="Your message"]') as HTMLTextAreaElement;
const openHelp = async (messages: object[], o: object = {}) => { goTo("/support?ticket=t1"); await withHost(<HelpPage />); await waiting(HT).answer(hList(["t1"])); await waiting("/support/stats").answer(hStats()); await waiting(`${HT}/t1`).answer(ticketOf(messages, o)); await tick(30); };

test("Support list: the list and its counts fail and load each on their own; rows are only of the filter shown", async () => {
  await withHost(<HelpPage />); await waiting("/support/stats").cut(); await waiting(HT).answer({ message: "x" }, 500); has("Your tickets did not load", "The counts did not load"); not("No tickets here", "How can we help?"); await press("Load it again"); await waiting(HT).answer(hList(["a"], 3)); has("About a", "The counts did not load"); await press("Count again"); await waiting("/support/stats").answer(hStats()); not("The counts did not load"); has("Our note");
  await press("Next"); const two = waiting(HT, { page: "2" }); not("About a"); await act(async () => { [...document.querySelectorAll('[role="tab"]')].find(b => b.textContent!.startsWith("Solved"))!.dispatchEvent(new w.MouseEvent("click", { bubbles: true })); }); const done = waiting(HT, { status: "done", page: "1" }); await two.answer(hList(["late"])); not("About late"); await done.answer(hList(["b"])); has("About b");
  await see(false); await see(true); await waiting(HT, { status: "done" }).cut(); has("could not be read again", "About b");
});
test("Support ticket: a failed read keeps what was there; older messages come once, one request at a time", async () => {
  goTo("/support?ticket=t1"); await withHost(<HelpPage />); await waiting(HT).answer(hList(["t1"])); await waiting("/support/stats").answer(hStats()); await waiting(`${HT}/t1`).cut(); has("This ticket did not load"); await press("Load it again"); const a = waiting(`${HT}/t1`); assert.equal(a.q.get("ack"), "0"); await a.answer(ticketOf([sm("m5"), sm("m6")], { more: true }));
  await press("Older messages"); assert.equal(button("Older messages").disabled, true); await act(async () => { button("Older messages").click(); button("Older messages").click(); }); const olds = asks.filter(x => x.q.get("before") === "m5"); assert.equal(olds.length, 1); await olds[0].cut(); has("The older messages did not load", "Text m5"); await press("Try again");
  await waiting(`${HT}/t1`, { before: "m5" }).answer(ticketOf([sm("m3"), sm("m4"), sm("m5")], { more: false })); assert.deepEqual(bubbles(), ["Text m3", "Text m4", "Text m5", "Text m6"]); not("Older messages");
});
test("Support ticket: an answer is read when it is on the screen, and no other", async () => {
  await openHelp([sm("m1")], { unread: true, status: "waiting" }); const s = sentAs("POST", `${HT}/t1/seen`); assert.deepEqual(s.body, { messageId: "m1" }); await s.answer({ unread: false }); await act(async () => root.unmount()); document.body.innerHTML = ""; asks = [];
  localStorage.setItem("access_token", "made-up-seen2"); await see(false); await openHelp([sm("m1")], { unread: true }); none("POST", `${HT}/t1/seen`); await see(true); await sentAs("POST", `${HT}/t1/seen`).cut(); await act(async () => root.unmount()); document.body.innerHTML = ""; asks = [];
  localStorage.setItem("access_token", "made-up-seen3"); sessionStorage.setItem("sp_support_token", "x"); await openHelp([sm("m1")], { unread: true }); none("POST", `${HT}/t1/seen`); sessionStorage.removeItem("sp_support_token");
});
test("Support answer: a send without an answer stays one send; what is typed meanwhile stays; another page loses nothing", async () => {
  await openHelp([sm("m1")]); await put(say1(), "First words"); await press("Send"); const a = sentAs("POST", `${HT}/t1/reply`), key = (a.body as { key: string }).key; assert.deepEqual([(a.body as { content: string }).content, (a.body as { seen: string }).seen], ["First words", "m1"]); assert.equal(say1().value, ""); has("Sending"); await put(say1(), "Typed meanwhile"); await a.cut(); await waiting(`${HT}/t1`).answer(ticketOf([sm("m1")])); has("Not known if it arrived", "First words"); assert.equal(say1().value, "Typed meanwhile");
  await shut(); asks = []; await openHelp([sm("m1")]); has("Not known if it arrived", "First words"); assert.equal(say1().value, "Typed meanwhile"); await press("Send again"); const b = sentAs("POST", `${HT}/t1/reply`); assert.equal((b.body as { key: string }).key, key); await b.cut(); await waiting(`${HT}/t1`).answer(ticketOf([sm("m1"), sm("m2", { content: "First words", mine: true, senderType: "studio", key })])); not("Not known if it arrived"); assert.equal(bubbles().filter(x => x === "First words").length, 1); assert.equal(say1().value, "Typed meanwhile");
  await press("Send"); await sentAs("POST", `${HT}/t1/reply`).answer({ message: "That is a lot of messages at once." }, 429); has("Not sent", "That is a lot of messages at once."); await put(say1(), "More"); await press("Change it"); assert.equal(say1().value, "Typed meanwhile\n\nMore"); not("Not sent");
});
const pic = (name: string) => new File(["x"], name, { type: "image/png" });
const choose1 = (files: File[]) => act(async () => { const i = document.querySelector('input[type="file"]')!; Object.defineProperty(i, "files", { value: files, configurable: true }); i.dispatchEvent(new w.Event("change", { bubbles: true })); await new Promise(r => setTimeout(r, 0)); });
test("Support pictures: one that did not go up stays, and nothing is sent without it in silence", async () => {
  await openHelp([sm("m1")]); await put(say1(), "With pictures"); await choose1([pic("a.png"), pic("b.png")]); const ups = asks.filter(x => x.path === "/support/files"); assert.equal(ups.length, 2); assert.equal(button("Send").disabled, true); await ups[0].answer({ path: "p/a", w: 1, h: 1, url: null }); await ups[1].cut(); has("1 picture is not up yet"); await press("Send"); none("POST", `${HT}/t1/reply`); has("1 picture did not go up");
  await press("Try this picture again"); await sentAs("POST", "/support/files").answer({ message: "This picture could not be opened." }, 400); has("This picture could not be opened."); await press("Try this picture again"); await sentAs("POST", "/support/files").answer({ path: "p/b", w: 1, h: 1, url: null }); not("not up yet"); await press("Send"); assert.deepEqual((sentAs("POST", `${HT}/t1/reply`).body as { files: { path: string }[] }).files.map(f => f.path), ["p/a", "p/b"]);
});
test("New ticket: closing keeps the words, and no answer never makes two", async () => {
  await withHost(<HelpPage />); await waiting(HT).answer(hList(["a"])); await waiting("/support/stats").answer(hStats()); await press("New ticket"); const f = () => document.querySelector('[role="dialog"]')!; await put(f().querySelector("input:not([type=file])"), "My title"); await put(f().querySelector("textarea"), "What happened"); await press("Close"); await press("New ticket"); assert.equal((f().querySelector("textarea") as HTMLTextAreaElement).value, "What happened");
  await press("Send to StuPanel"); const a = sentAs("POST", HT); await a.cut(); has("your ticket may already be there"); assert.equal(f().querySelector("fieldset")!.disabled, true); await press("Send it again"); const b = sentAs("POST", HT); assert.deepEqual(b.body, a.body); await b.answer({ message: "You have 30 open tickets." }, 429); has("You have 30 open tickets."); assert.equal((f().querySelector("textarea") as HTMLTextAreaElement).value, "What happened"); await press("Send to StuPanel"); await sentAs("POST", HT).answer({ id: "new1" }); assert.ok(went.includes("/?ticket=new1"));
});

const DK = "/admin/support", dRow = (id: string, o: object = {}) => tk(id, { companyName: "Studio", assignedToId: null, assignedToName: null, late: false, waitingOnUs: true, dueAt: null, ...o });
const dList = (ids: string[], o: object = {}) => ({ items: ids.map(x => dRow(x)), total: ids.length, pages: 1, counts: { todo: 2, late: 0, mine: 0, mineLate: 0, none: 2, waiting: 0 }, ...o });
const dOne = (messages: object[], o: object = {}) => dRow("t1", { companyId: "c", more: false, messages, canMove: true, here: [], team: [{ id: "p1", name: "Rina", email: "r@b.test", takes: true }], others: [], company: null, owner: null, openedBy: null, reopenedCount: 0, ...o });
const openDesk = async (at = "/admin/support", team = true) => { asTeam(); goTo(at); await withHost(<AdminDesk />); await waiting(`${DK}/saved`).answer([{ id: "r1", group: "G", title: "Hello", body: "Hi {name}", uses: 0 }]); if (team) await waiting(`${DK}/team`).answer([{ id: "p1", name: "Rina", email: "r@b.test", takes: true }]); };
const tickOf = (id: string) => document.querySelector(`[aria-label="Pick About ${id}"]`) as HTMLInputElement;
test("Support desk, many at once: what failed stays with its reason; a pick never reaches another list", async () => {
  await openDesk(); await waiting(DK).answer(dList(["a", "b", "c"])); await act(async () => { tickOf("a").click(); }); await act(async () => { tickOf("b").click(); }); has("2 picked"); await put(document.querySelector('[aria-label="Set status"]'), "resolved"); const s = sentAs("POST", `${DK}/bulk`); assert.deepEqual(s.body, { ids: ["a", "b"], action: "status", value: "resolved" }); await s.answer({ done: 1, failed: 1, failures: [{ id: "b", why: "Someone else has this ticket." }] }); await waiting(DK).answer(dList(["b", "c"]));
  has("1 not done", "About b: Someone else has this ticket.", "1 picked"); assert.equal(tickOf("b").checked, true); await press("Try it again"); const t = sentAs("POST", `${DK}/bulk`); assert.deepEqual((t.body as { ids: string[] }).ids, ["b"]); await t.cut(); await waiting(DK).answer(dList(["c"])); has("may or may not be changed", "0 picked", "1 left this list"); await put(document.querySelector('[aria-label="Priority"]'), "high"); await waiting(DK, { priority: "high" }).answer(dList(["b"])); not("1 picked"); assert.equal(tickOf("b").checked, false);
});
test("Support desk, a ticket: a failed first read can be tried again; a newer message stops the send and keeps it", async () => {
  await openDesk("/admin/support?ticket=t1"); await waiting(DK).answer(dList(["t1"])); await waiting(`${DK}/t1`).answer({}, 500); has("This ticket did not load"); await press("Load it again"); await waiting(`${DK}/t1`).answer(dOne([sm("m1", { senderType: "studio", isInternal: false, senderName: "Made" })])); has("Text m1"); const ta = () => document.querySelector("textarea") as HTMLTextAreaElement;
  await put(ta(), "My answer"); await press("Send"); const s = sentAs("POST", `${DK}/t1/reply`); assert.deepEqual([(s.body as { seen: string }).seen, (s.body as { then: string }).then], ["m1", "waiting"]); await s.answer({ message: "The studio wrote again while you were writing.", newer: true }, 409); has("The studio wrote again", "My answer"); await waiting(`${DK}/t1`).answer(dOne([sm("m1", { senderType: "studio" }), sm("m2", { senderType: "studio" })])); has("Text m2"); await press("Send anyway"); const t = sentAs("POST", `${DK}/t1/reply`); assert.equal((t.body as { anyway: boolean }).anyway, true); await t.answer({ ok: true }); await waiting(`${DK}/t1`).cut(); has("could not be read again", "Text m2");
  await press("Load it again"); await waiting(`${DK}/t1`).answer(dOne([sm("m2", { senderType: "studio" })])); await press("Team note"); await put(ta(), "Secret"); await press("Add note"); const n = sentAs("POST", `${DK}/t1/reply`); assert.equal((n.body as { internal: boolean }).internal, true); await put(ta(), "For the studio"); await n.answer({ message: "No" }, 400); await press("Change it"); assert.ok(button("Add note")); // never mixed into an answer
  await put(document.querySelector('[aria-label="Status"]'), "resolved"); const c = sentAs("PATCH", `${DK}/t1/status`); await c.cut(); await waiting(`${DK}/t1`).answer(dOne([sm("m2")], { status: "resolved" })); not("No answer came, and it is not changed"); assert.equal((document.querySelector('[aria-label="Status"]') as HTMLSelectElement).value, "resolved");
});
const repOf = (days: number, opened: number) => ({ days, opened, answered: 0, judged: 0, onTime: 0, firstMinutes: null, reopened: 0, solved: 0, rating: null, rated: 0, solveMinutes: null, perDay: [], categories: [], people: [], notes: [] });
test("Support report: only the days chosen now", async () => {
  await openDesk("/admin/support?tab=report", false); const a = waiting(`${DK}/report`, { days: "30" }); await press("7 days"); await a.answer(repOf(30, 999)); not("999"); await waiting(`${DK}/report`, { days: "7" }).cut(); has("The report of 7 days did not load"); await press("Load it again"); await waiting(`${DK}/report`, { days: "7" }).answer(repOf(30, 888)); not("888"); await press("Load it again"); await waiting(`${DK}/report`, { days: "7" }).answer(repOf(7, 77)); has("New tickets77");
});
test("Saved replies and Write to a studio: not loaded is not none; only studios of the word in the box", async () => {
  asTeam(); goTo("/admin/support?tab=saved"); await withHost(<AdminDesk />); await waiting(`${DK}/saved`).cut(); has("The saved replies did not load"); not("No saved replies yet"); await press("Load it again"); await waiting(`${DK}/saved`).answer([]); has("No saved replies yet"); await press("New reply"); const dl = () => document.querySelector('[role="dialog"]')!; await put(dl().querySelectorAll("input")[1], "T"); await put(dl().querySelector("textarea"), "B"); await press("Save"); await sentAs("POST", `${DK}/saved`).cut(); await waiting(`${DK}/saved`).answer([{ id: "r9", group: "General", title: "T", body: "B", uses: 0 }]); assert.equal(document.querySelector('[role="dialog"]'), null);
  await press("Write to a studio"); const q = () => document.querySelector('[placeholder="Studio name"]'); await put(q(), "al"); await tick(320); const old = waiting("/admin/studios", { search: "al" }); await put(q(), "alp"); await old.answer({ items: [{ id: "x", name: "Old find" }] }); not("Old find"); await tick(320); await waiting("/admin/studios", { search: "alp" }).cut(); has("The search did not go through"); await press("Search again"); await waiting("/admin/studios", { search: "alp" }).answer({ items: [{ id: "s1", name: "Alpha" }] }); await press("Alpha"); has("To Alpha");
  await put(dl().querySelectorAll("input")[0], "Title"); await put(dl().querySelector("textarea"), "Words"); await press("Close"); await press("Write to a studio"); has("To Alpha"); await press("Send to Alpha"); const s = sentAs("POST", DK); assert.equal((s.body as { companyId: string }).companyId, "s1"); await s.cut(); has("Alpha may already have it"); await press("Send it again to Alpha"); assert.deepEqual(sentAs("POST", DK).body, s.body);
});
const setOf = (o: object = {}) => ({ answerHours: { low: 24, medium: 12, high: 4, urgent: 2 }, officeHours: { on: false, from: 10, to: 22, offDays: [] }, autoAssign: true, maxPerPerson: 40, closeAfterDays: 3, closeWaitingDays: 7, studioNote: "Note", ...o });
test("Support settings: not read is not the starting values; an unreadable store says so; a lost save is looked up", async () => {
  const SG = `${DK}/settings`; asTeam(); await withHost(<SupportSettings />); await waiting(`${DK}/team`).answer([]); await waiting(SG).answer({ message: "x" }, 503); has("settings could not be read"); assert.equal(document.querySelectorAll('input[type="number"]').length, 0); await press("Load it again"); await waiting(SG).answer(setOf()); const nums1 = () => document.querySelectorAll('input[type="number"]');
  await put(nums1()[4], "55"); await press("Save"); await sentAs("PUT", SG).cut(); await waiting(SG).answer(setOf()); has("it is not saved"); assert.equal((nums1()[4] as HTMLInputElement).value, "55"); await press("Save"); const s = sentAs("PUT", SG); assert.equal("replace" in (s.body as object), false); await s.cut(); await waiting(SG).answer(setOf({ maxPerPerson: 55 })); has("Saved"); await shut();
  await withHost(<SupportSettings />); await waiting(`${DK}/team`).answer([]); await waiting(SG).answer(setOf({ unreadable: true })); has("can't be read any more"); await press("Save"); assert.equal((sentAs("PUT", SG).body as { replace: boolean }).replace, true);
});
