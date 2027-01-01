/**
 * Accounts, Payments and Reports as a person uses them: the real pages in a made-up browser (jsdom) against a made-up
 * server that answers late, fails, or answers in the wrong order. Made-up money only. Run: npm run test:money
 */
import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { JSDOM } = require("jsdom");
const dom = new JSDOM("<!doctype html><body></body>", { url: "http://localhost/", pretendToBeVisual: true });
const w = dom.window;
for (const k of ["window", "document", "HTMLElement", "Element", "Node", "Event", "CustomEvent", "MouseEvent", "KeyboardEvent", "MutationObserver", "localStorage", "getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame", "DocumentFragment", "HTMLInputElement", "HTMLSelectElement"])
  Object.defineProperty(globalThis, k, { value: k === "window" ? w : typeof w[k] === "function" && /^[a-z]/.test(k) ? w[k].bind(w) : w[k], configurable: true, writable: true });
Object.defineProperty(globalThis, "navigator", { value: w.navigator, configurable: true });
class Quiet { observe() {} unobserve() {} disconnect() {} }
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true, ResizeObserver: Quiet, IntersectionObserver: Quiet });
w.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
w.HTMLElement.prototype.scrollIntoView = () => {};

type Ask = { url: string; path: string; q: URLSearchParams; answer: (body: unknown, status?: number) => Promise<void>; cut: () => Promise<void>; done: boolean };
/* eslint-disable @typescript-eslint/no-require-imports */
const { act } = require("react") as typeof import("react");
const { createRoot } = require("react-dom/client") as typeof import("react-dom/client");
/* eslint-enable @typescript-eslint/no-require-imports */
import { AuthProvider, useAuth } from "../src/context/auth-context";
import Payments from "../src/app/(app)/payments/page";
import Accounts from "../src/app/(app)/accounts/page";
import Reports from "../src/app/(app)/reports/page";

let asks: Ask[] = [], auto: (a: Ask) => unknown = () => undefined, root: ReturnType<typeof createRoot>, currency = "BDT";
const tick = (ms = 0) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
// The server never hears that a request was given up: a late answer always arrives, as it can for real.
globalThis.fetch = ((input: string) => new Promise((res, rej) => {
  const u = new URL(input), a: Ask = {
    url: input, path: u.pathname.replace("/v1", ""), q: u.searchParams, done: false,
    answer: async (body, status = 200) => { a.done = true; await act(async () => { res(new Response(JSON.stringify(body), { status })); await new Promise(r => setTimeout(r, 0)); }); },
    cut: async () => { a.done = true; await act(async () => { rej(new TypeError("Failed to fetch")); await new Promise(r => setTimeout(r, 0)); }); },
  };
  const now = a.path === "/auth/me" ? { id: "u1", role: "owner", firstName: "Made", email: "a@b.test" } : a.path === "/companies/me" ? { name: "Made Up Studio", currency }
    : a.path === "/pay-claims" || a.path === "/wa-templates" || a.path === "/accounts/options" ? [] : auto(a);
  if (now !== undefined) { a.done = true; res(new Response(JSON.stringify(now), { status: 200 })); return; }
  asks.push(a);
})) as typeof fetch;

function Ready({ children }: { children: React.ReactNode }) { return useAuth().ready ? <>{children}</> : null; }
async function open(page: React.ReactNode) {
  await act(async () => { root = createRoot(document.body.appendChild(document.createElement("div"))); root.render(<AuthProvider><Ready>{page}</Ready></AuthProvider>); });
  await tick(5);
}
const text = () => document.body.textContent ?? "";
const has = (...t: string[]) => t.forEach(x => assert.ok(text().includes(x), `should show "${x}", shows: ${text().slice(0, 900)}`));
const not = (...t: string[]) => t.forEach(x => assert.ok(!text().includes(x), `should not show "${x}"`));
const button = (name: string | RegExp) => { const b = [...document.querySelectorAll("button")].find(e => { const t = (e.getAttribute("aria-label") ?? e.textContent ?? "").trim(); return typeof name === "string" ? t === name : name.test(t); }); assert.ok(b, `no button ${name}`); return b as HTMLButtonElement; };
const press = (name: string | RegExp) => act(async () => { button(name).click(); });
async function put(el: Element | null, value: string) {
  assert.ok(el);
  await act(async () => { Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!.call(el, value); el.dispatchEvent(new w.Event(el.tagName === "SELECT" ? "change" : "input", { bubbles: true })); });
}
/** The request still waiting for an answer. */
const waiting = (path: string, want: Record<string, string> = {}) => { const a = asks.filter(x => !x.done && x.path === path && Object.entries(want).every(([k, v]) => (x.q.get(k) ?? "") === v)).pop(); assert.ok(a, `nothing asked ${path} ${JSON.stringify(want)}; asked: ${asks.filter(x => !x.done).map(x => x.url).join(" ")}`); return a; };

beforeEach(() => { asks = []; auto = () => undefined; currency = "BDT"; localStorage.setItem("access_token", "made-up"); });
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
