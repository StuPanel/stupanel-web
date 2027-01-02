/**
 * What a visitor chose on a studio's website (a package, its extras, the days of an extra, or a package of the price
 * list with add-ons), on its way to the booking form. Each day and extra is known by its id, so two with the same name
 * stay two. It goes along three ways: in the address of the form's page, in this tab's memory and in its storage; any
 * one of them is enough, also where a browser keeps no storage.
 */
import { extraCost, money, offerRows, priceNow, type SiteOffer } from "@/lib/site-offer-kit";

export type PickedExtra = { id: string; name: string; /** With its days and price, as shown in the form */ text: string; cost: number; /** Priced per day: the days it is for */ dayIds?: string[] };
export type Picked = { offer: string; name: string; days: { id: string; name: string }[]; extras: PickedExtra[]; /** The package's own price; null = ask */ price: number | null };
/** `pkg`, `addons`: a package of the price list. `lost`: something was chosen and can't be read any more. */
export type Build = { pkg: string; addons: string[]; picked?: Picked; lost?: { /** The package itself is still there */ offer?: string } };

export const totalOf = (p: Picked) => (p.price === null ? null : p.price + p.extras.reduce((n, e) => n + e.cost, 0));

/** The choice on this package: `ids` of extras, and for one priced per day its days (none given = every day). */
export function pickOn(o: SiteOffer, cur: string, ids: string[], dayIds: Record<string, string[]>, /** "Wedding (Day 2)" */ dayName: (name: string, n: number) => string): Picked {
  const { days, extras } = offerRows(o), many = days.length > 1;
  const label = (i: number) => (days.some((d, k) => k !== i && d.name === days[i].name) ? dayName(days[i].name, i + 1) : days[i].name);
  return {
    offer: o.id, name: o.name, price: priceNow(o).price, days: days.map(d => ({ id: d.id, name: d.name })),
    extras: extras.filter(e => ids.includes(e.id)).map(e => {
      const own = e.perDay && many ? dayIds[e.id] ?? days.map(d => d.id) : undefined, cost = extraCost(e, days.length, own);
      const on = own ? ` — ${days.map((d, i) => (own.includes(d.id) ? label(i) : "")).filter(Boolean).join(", ")}` : "";
      return { id: e.id, name: e.name, cost, text: `${e.name}${on}${cost ? ` (+${money(cost, cur)})` : ""}`, ...(own ? { dayIds: own } : {}) };
    }),
  };
}

// ─── Keeping it ──────────────────────────────────────────────────────────────
const keyOf = (slug: string) => `sg-build-${slug}`;
const memory = new Map<string, Build>();
export function saveBuild(slug: string, b: Build) {
  memory.set(slug, b);
  try { sessionStorage.setItem(keyOf(slug), JSON.stringify(b)); } catch { /* no storage here: the memory and the address have it */ }
}
export function clearBuild(slug: string) {
  memory.delete(slug);
  try { sessionStorage.removeItem(keyOf(slug)); } catch { /* no storage */ }
}

const ID = /^[a-z0-9]{1,16}$/;
/** "offer=royal&x=x1.x3&d=x1-d1-d2": only ids, nothing about the visitor. */
export function pickQuery(p: Picked): string {
  const q = new URLSearchParams({ offer: p.offer });
  if (p.extras.length) q.set("x", p.extras.map(e => e.id).join("."));
  const d = p.extras.filter(e => e.dayIds).map(e => [e.id, ...e.dayIds!].join("-"));
  if (d.length) q.set("d", d.join("."));
  return q.toString();
}

const texts = (v: unknown, n: number) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, n) : []);
const obj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
function readStored(v: unknown): Build | null {
  if (!obj(v)) return null;
  const pkg = typeof v.pkg === "string" ? v.pkg : "", addons = texts(v.addons, 20), p = v.picked;
  // Kept by a page from before ids.
  if (typeof v.offer === "string") return { pkg: "", addons: [], lost: { offer: v.offer } };
  if (!obj(p)) return pkg || addons.length ? { pkg, addons } : null;
  const ok = typeof p.offer === "string" && typeof p.name === "string" && Array.isArray(p.days) && Array.isArray(p.extras) && (p.price === null || typeof p.price === "number")
    && p.days.every(d => obj(d) && typeof d.id === "string" && typeof d.name === "string") && p.extras.every(e => obj(e) && typeof e.id === "string" && typeof e.name === "string" && typeof e.text === "string" && typeof e.cost === "number");
  return ok ? { pkg, addons: [], picked: p as unknown as Picked } : { pkg: "", addons: [], lost: typeof p.offer === "string" ? { offer: p.offer } : {} };
}

/** Is there anything to bring over? (the form is drawn once more with it; the server can't know) */
export function hasBuild(slug: string): boolean {
  const q = new URLSearchParams(window.location.search);
  if (q.get("offer") || q.get("package")) return true;
  return memory.has(slug) || (() => { try { return sessionStorage.getItem(keyOf(slug)) !== null; } catch { return false; } })();
}

/**
 * The choice as it can be booked now. `offers`: the website's packages with their days and extras (the form's page has
 * them): what was chosen is looked up there again, so names and prices are today's. What is not there any more is `lost`.
 */
export function readBuild(slug: string, again?: { offers: SiteOffer[]; cur: string; dayName: (name: string, n: number) => string }): Build {
  // In this tab the newest choice is in the memory; the address still says the page before while a new one is drawn.
  const mem = memory.get(slug), q = new URLSearchParams(mem ? "" : window.location.search), id = q.get("offer");
  let b: Build | null = null, ask: { offer: string; ids: string[]; days: Record<string, string[]> } | null = null;
  if (id) {
    ask = { offer: id, ids: (q.get("x") ?? "").split(".").filter(Boolean), days: {} };
    for (const part of (q.get("d") ?? "").split(".").filter(Boolean)) { const [e, ...on] = part.split("-"); ask.days[e] = on; }
    if (![...ask.ids, ...Object.keys(ask.days), ...Object.values(ask.days).flat()].every(x => ID.test(x))) return { pkg: "", addons: [], lost: { offer: id } };
  } else {
    let raw: unknown = mem ?? null;
    if (!raw) try { const t = sessionStorage.getItem(keyOf(slug)); raw = t === null ? null : JSON.parse(t); } catch { return { pkg: "", addons: [], lost: {} }; }
    b = readStored(raw);
    const pkg = q.get("package");
    if (pkg && b?.picked?.name !== pkg) return { pkg, addons: b && !b.picked ? b.addons : [] };
    if (b?.picked) ask = { offer: b.picked.offer, ids: b.picked.extras.map(e => e.id), days: Object.fromEntries(b.picked.extras.filter(e => e.dayIds).map(e => [e.id, e.dayIds!])) };
  }
  if (!ask) return b ?? { pkg: "", addons: [] };
  if (!again) return b ?? { pkg: "", addons: [] };
  const want = ask, o = again.offers.find(x => x.id === want.offer);
  if (!o) return { pkg: "", addons: [], lost: {} };
  const rows = offerRows(o), gone = want.ids.some(x => !rows.extras.some(e => e.id === x)) || Object.values(want.days).some(on => !on.length || on.some(x => !rows.days.some(d => d.id === x)));
  if (gone) return { pkg: "", addons: [], lost: { offer: o.id } };
  return { pkg: o.name, addons: [], picked: pickOn(o, again.cur, want.ids, want.days, again.dayName) };
}

// ─── Sending it once ─────────────────────────────────────────────────────────
const sendKey = (slug: string) => `sg-send-${slug}`;
const sent = new Map<string, { mark: string; id: string }>();
const markOf = (t: string) => { let a = 5381, b = 52711; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = (a * 33) ^ c; b = (b * 31) ^ c; } return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}${t.length}`; };
/** The same words sent again (no answer came) keep their id; other words, or after an answer, get a new one. Only a mark of the words is kept. */
export function sendIdFor(slug: string, words: string, make: () => string): string {
  const mark = markOf(words);
  let was = sent.get(slug) ?? null;
  if (!was) try { const v = JSON.parse(sessionStorage.getItem(sendKey(slug)) ?? "null"); if (obj(v) && typeof v.mark === "string" && typeof v.id === "string") was = { mark: v.mark, id: v.id }; } catch { /* no storage */ }
  const now = was?.mark === mark ? was : { mark, id: make() };
  sent.set(slug, now);
  try { sessionStorage.setItem(sendKey(slug), JSON.stringify(now)); } catch { /* no storage */ }
  return now.id;
}
export function sendDone(slug: string) { sent.delete(slug); try { sessionStorage.removeItem(sendKey(slug)); } catch { /* no storage */ } }
