"use client";

/**
 * Website → Packages: packages made for the website. Each one gets its own page and link (for Facebook ads):
 * photos, price and offer, short facts, day plan, what the client gets, extras, a film and questions.
 * "Make from my package" fills everything the studio's own package already knows and marks what is left.
 */
import { AutofillAdd, AutofillText } from "@/lib/site-autofill";
import { useEffect, useMemo, useState } from "react";
import { AdvanceMismatch } from "@/components/advance-mismatch";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, ChevronDown, ChevronUp, Copy, Crop, ExternalLink, Eye, EyeOff, ImagePlus, Loader2, Package, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { SwitchRow, inputCls } from "@/components/ui/form-kit";
import { Sec } from "./ed-kit";
import { askConfirm, notify } from "@/components/feedback";
import { API_URL as API, apiFetch } from "@/lib/api";
import { cn } from "@/lib/utils";
import { HOME_PACKAGES, cropStyle, type SiteContent, type SiteCrop } from "@/components/site/site-view";
import { liveOffers, type SiteOffer } from "@/lib/site-offer-kit";

type Photo = { id: string; url: string; thumbUrl?: string | null; blur: string };
const small = (p: Photo) => p.thumbUrl || p.url;
const MAX = 200;

/** A studio package (Packages page), as the API sends it. */
type Program = {
  id: string; name: string; description?: string | null; category?: string | null; basePrice: string | number; priceIsNegotiable?: boolean;
  durationHours?: string | number | null; durationDays?: number | null; durationUnit?: string | null; deliveryDays?: number | null;
  deliverablesDescription?: string | null; eventTypesIncluded?: string[]; staffing?: { role: string; level?: string; count: number }[];
  photoEditCount?: number | null; photoEditAll?: boolean | null; trailerCount?: number | null; fullVideoCount?: number | null; ritualsIncluded?: string[];
  deliveryMethod?: string | null; isActive?: boolean; updatedAt: string; deletedAt?: string | null;
  /** A team for each day (same shape as the package form saves). */
  dayPlan?: { days?: { name?: string; places?: PlanPlace[] }[] } | null;
};
type PlanPlace = { side?: string | null; shifts?: { start?: string | null; end?: string | null; crew?: { role?: string; level?: string; count?: number }[] }[] };

/** How the cover sits in each look's card (width / height), so "Adjust" shows the same frame. */
export const OFFER_RATIO: Record<string, number> = { signature: 3 / 4.1, editorial: 4 / 5, cream: 3 / 2, dark: 16 / 9, gold: 3 / 2, mono: 4 / 5, heritage: 3 / 2, holud: 3 / 2 };

const slug = (v: string) => (v || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50).replace(/-+$/g, "");
const tmpId = () => `new-${Math.random().toString(36).slice(2, 8)}`;
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; };

export const emptyOffer = (): SiteOffer => ({
  id: tmpId(), name: "", group: "", tagline: "", cover: null, photos: [], price: null, was: null, from: false, badge: "", ends: "",
  facts: [], days: [], gets: [], extras: [], film: "", filmId: null, note: "", faqs: [], hidden: false, src: null, srcAt: "",
});

const ROLE: Record<string, [string, string]> = {
  photographer: ["photographer", "photographers"], cinematographer: ["cinematographer", "cinematographers"], drone_pilot: ["drone pilot", "drone pilots"],
};
const DELIVERY: Record<string, string> = { pendrive: "On a USB drive", google_drive: "Online on Google Drive", both: "Online and on a USB drive" };

const LEVELS = ["lead", "senior", "", "junior"];
const levelOf = (v?: string | null) => (LEVELS.includes(v ?? "") ? v ?? "" : "");
/** "1 lead photographer, 1 photographer": roles in the order written; in a role lead, senior, no level, junior (same as the API). */
function crewText(per: Map<string, number>) {
  const roles = [...new Set(Array.from(per.keys(), k => k.split("|")[0]))];
  return roles.flatMap(r => LEVELS.filter(lv => per.has(`${r}|${lv}`)).map(lv => {
    const n = per.get(`${r}|${lv}`)!;
    return `${n} ${lv ? `${lv} ` : ""}${ROLE[r][n > 1 ? 1 : 0]}`;
  })).join(", ");
}

/** The team of a studio package as one short line: "2 photographers, 1 cinematographer". */
function teamLine(p: Program) {
  const per = new Map<string, number>();
  for (const s of p.staffing ?? []) if (ROLE[s.role] && Number(s.count) > 0) per.set(`${s.role}|${levelOf(s.level)}`, (per.get(`${s.role}|${levelOf(s.level)}`) ?? 0) + Number(s.count));
  return crewText(per);
}

/** "17:00" → "5:00 PM". */
const clock = (t?: string | null) => {
  const m = t ? /^(\d{1,2}):(\d{2})$/.exec(t) : null;
  if (!m) return "";
  const h = Number(m[1]);
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? "AM" : "PM"}`;
};
/** The people a client sees at one place: role by role, the most on any one shift. */
function placeTeam(p: PlanPlace) {
  const per = new Map<string, number>();
  for (const sh of p.shifts ?? []) for (const c of sh.crew ?? []) {
    const r = c.role ?? "";
    const key = `${r}|${levelOf(c.level)}`;
    if (ROLE[r] && num(c.count)) per.set(key, Math.max(per.get(key) ?? 0, num(c.count)));
  }
  return { text: crewText(per), people: Array.from(per.values()).reduce((a, b) => a + b, 0) };
}
/**
 * The website's day list from the package's team for each day (the same rules as the API's planDays in
 * site/offer-from-package.ts): each day with its own team; a day at two places names both sides.
 */
function planDays(p: Program, fallbackHours: string): { days: SiteOffer["days"]; people: number } | null {
  const list = p.dayPlan?.days ?? [];
  if (!list.length) return null;
  let people = 0;
  const days = list.slice(0, 7).map(d => {
    const places = d.places ?? [];
    const teams = places.map(placeTeam);
    people = Math.max(people, teams.reduce((n, t) => n + t.people, 0));
    const times = places.flatMap(pl => pl.shifts ?? []).filter(sh => clock(sh.start));
    const starts = times.map(sh => sh.start as string).sort(), ends = times.map(sh => sh.end ?? "").filter(e => clock(e)).sort();
    const hours = fallbackHours || (starts.length ? [clock(starts[0]), ends.length ? clock(ends[ends.length - 1]) : ""].filter(Boolean).join(" – ") : "");
    const team = places.length === 2
      ? places.map((pl, i) => `${pl.side === "groom" ? "Groom's side" : "Bride's side"}: ${teams[i].text || "team to be set"}`).join(" · ")
      : teams[0]?.text ?? "";
    return { name: (d.name ?? "").trim(), hours, team };
  }).filter(d => d.name);
  return days.length ? { days, people } : null;
}

/** Everything a studio package already knows, as a website package (the rest is left empty to fill in). */
function fromProgram(p: Program, keep?: SiteOffer): SiteOffer {
  const days = p.durationUnit === "days" && num(p.durationDays) ? num(p.durationDays) : 1;
  const hours = num(p.durationHours);
  const planned = planDays(p, num(p.durationHours) ? `${num(p.durationHours)} hours` : "");
  // With a team for each day: the most people working at the same time; else the one team list added up.
  const people = planned ? planned.people : (p.staffing ?? []).filter(s => ROLE[s.role]).reduce((n, s) => n + num(s.count), 0);
  const films = num(p.trailerCount) + num(p.fullVideoCount);
  const facts: SiteOffer["facts"] = [];
  if (days > 1) facts.push({ v: String(days), l: "days" }); else if (hours) facts.push({ v: String(hours), l: "hours" });
  if (people) facts.push({ v: String(people), l: people > 1 ? "people" : "person" });
  if (films) facts.push({ v: String(films), l: films > 1 ? "films" : "film" });
  if (p.photoEditAll) facts.push({ v: "All", l: "photos edited" });
  else if (num(p.photoEditCount)) facts.push({ v: String(num(p.photoEditCount)), l: "photos" });
  if (num(p.deliveryDays)) facts.push({ v: String(num(p.deliveryDays)), l: "days delivery" });
  // Days: the events the package covers (Holud, Wedding…), one per day when they match the number of days.
  const events = (p.eventTypesIncluded?.length ? p.eventTypesIncluded : p.ritualsIncluded ?? []).filter(Boolean);
  const team = teamLine(p);
  const dayList: SiteOffer["days"] = planned ? planned.days : events.length
    ? events.slice(0, 7).map(e => ({ name: e, hours: hours ? `${hours} hours` : "", team }))
    : days > 1 ? Array.from({ length: Math.min(days, 7) }, (_, i) => ({ name: `Day ${i + 1}`, hours: hours ? `${hours} hours` : "", team })) : [];
  const gets: SiteOffer["gets"] = [];
  if (p.photoEditAll) gets.push({ t: "All photos edited", d: "" });
  else if (num(p.photoEditCount)) gets.push({ t: `${num(p.photoEditCount)} edited photos`, d: "" });
  const vid = [num(p.trailerCount) ? `${num(p.trailerCount) > 1 ? `${num(p.trailerCount)} trailers` : "Trailer"}` : "", num(p.fullVideoCount) ? `${num(p.fullVideoCount) > 1 ? `${num(p.fullVideoCount)} full films` : "full film"}` : ""].filter(Boolean).join(" and ");
  if (vid) gets.push({ t: vid.charAt(0).toUpperCase() + vid.slice(1), d: "" });
  if (team) gets.push({ t: "The team", d: team.charAt(0).toUpperCase() + team.slice(1) });
  if (p.deliveryMethod && DELIVERY[p.deliveryMethod] || num(p.deliveryDays)) gets.push({ t: num(p.deliveryDays) ? `Ready in ${num(p.deliveryDays)} days` : "Delivery", d: p.deliveryMethod ? DELIVERY[p.deliveryMethod] ?? "" : "" });
  const desc = (p.description ?? "").trim().split(/\n+/).map(x => x.trim()).filter(Boolean);
  const price = num(p.basePrice) || null;
  const base = keep ?? emptyOffer();
  return {
    ...base,
    name: keep?.name || p.name, group: keep?.group || p.category || "",
    tagline: keep?.tagline || (desc[0] ?? "").slice(0, 160),
    // While an offer runs, the package's new price becomes the struck "old" price (when it is still higher).
    ...(keep?.was ? { price: keep.price, was: price && price > (keep.price ?? 0) ? price : keep.was } : { price, was: null }),
    from: keep?.from ?? false,
    facts: facts.slice(0, 6), days: dayList, gets: gets.slice(0, 10),
    note: keep?.note || desc.slice(1).join("\n").slice(0, 1000),
    src: p.id, srcAt: p.updatedAt,
  };
}

/** What a package still needs before it looks good (shown as "Fill this"). */
function missing(o: SiteOffer): string[] {
  const out: string[] = [];
  if (!o.cover) out.push("cover photo");
  if (o.photos.length < 3) out.push("more photos");
  if (!o.tagline) out.push("one line");
  if (!o.days.length) out.push("day plan");
  if (!o.gets.length) out.push("what you get");
  if (!o.extras.length) out.push("extras");
  return out;
}

const Need = ({ on }: { on: boolean }) => (on ? <span className="ml-2 inline-flex items-center h-5 px-2 rounded-full bg-[#FFF4D6] text-[#8A5A00] text-[11px] font-bold align-middle">Fill this</span> : null);
const iconBtn = "w-10 h-10 rounded-[12px] bg-[#F5F3FA] hover:bg-[#EEEBF4] disabled:opacity-30 text-[#6B6680] flex items-center justify-center flex-shrink-0";
const delBtn = "w-10 h-10 rounded-[12px] bg-[#F5F3FA] hover:bg-[#FDECEF] hover:text-[#C2304F] text-[#6B6680] flex items-center justify-center flex-shrink-0";
const addBtn = "w-full px-4 py-3 text-left text-[14px] font-semibold text-[#7D5CEF] inline-flex items-center gap-2";
const pill = "h-9 px-3 rounded-full bg-[#F1EEF8] hover:bg-[#E7E2F3] text-[13px] font-semibold text-[#4A4658] inline-flex items-center gap-1.5";
const money = (n: number | null) => (n === null ? "Ask for the price" : `৳ ${n.toLocaleString("en-IN")}`);

export function PackagesTab({ c, setMany, photo, choose, adjust, theme, link, published, openPicker, openId }: {
  c: SiteContent; setMany: (patch: Partial<SiteContent>) => void;
  photo: (id: string | null | undefined) => Photo | undefined;
  choose: (title: string, value: string[], done: (ids: string[]) => void, multi?: boolean, max?: number, first?: string[]) => void;
  adjust: (key: string, id: string | null | undefined, title: string, ratio: number) => void;
  theme: string; /** The website address of a page */ link: (path: string) => string; published: boolean;
  /** Open "Make from my package" at once (the link from a package's own form). */ openPicker?: boolean;
  /** Open this website package at once. */ openId?: string | null;
}) {
  const offers = c.offers ?? [];
  const crops: Record<string, SiteCrop> = c.crop ?? {};
  const [open, setOpen] = useState<string | null>(openId ?? null);
  // Coming from a package's own form: bring that package into view.
  useEffect(() => {
    if (!openId) return;
    const t = setTimeout(() => document.getElementById(`offer-${openId}`)?.scrollIntoView({ block: "start", behavior: "smooth" }), 400);
    return () => clearTimeout(t);
  }, [openId]);
  const [programs, setPrograms] = useState<Program[] | null>(null);
  const [importing, setImporting] = useState(!!openPicker);
  const [loadErr, setLoadErr] = useState(false);

  // The studio's own packages: for "Make from my package" and "changed since".
  useEffect(() => {
    let on = true;
    apiFetch(`${API}/packages`).then(async r => { if (!on) return; if (r.ok) setPrograms(((await r.json()) as Program[]).filter(p => !p.deletedAt)); else setLoadErr(true); }).catch(() => on && setLoadErr(true));
    return () => { on = false; };
  }, []);
  const byId = useMemo(() => new Map((programs ?? []).map(p => [p.id, p])), [programs]);

  const save = (list: SiteOffer[], crop?: Record<string, SiteCrop>) => setMany(crop ? { offers: list, crop } : { offers: list });
  const put = (id: string, patch: Partial<SiteOffer>) => save(offers.map(o => (o.id === id ? { ...o, ...patch } : o)));
  /** The web address from the name, once (a temporary one is replaced; the studio can still change it). */
  const settleId = (o: SiteOffer) => {
    if (!o.id.startsWith("new-") || !o.name.trim()) return;
    const want = slug(o.name) || "package";
    let id = want;
    for (let k = 2; offers.some(x => x.id === id && x !== o); k++) id = `${want.slice(0, 46)}-${k}`;
    renameId(o, id);
  };
  const renameId = (o: SiteOffer, id: string) => {
    if (!id || id === o.id) return;
    const crop = { ...crops };
    if (crop[`offer:${o.id}`]) { crop[`offer:${id}`] = crop[`offer:${o.id}`]; delete crop[`offer:${o.id}`]; }
    save(offers.map(x => (x === o ? { ...x, id } : x)), crop);
    if (open === o.id) setOpen(id);
  };
  const add = (o: SiteOffer) => {
    save([...offers, o]); setOpen(o.id);
    // It is at the bottom of the list: bring it into view.
    setTimeout(() => document.getElementById(`offer-${o.id}`)?.scrollIntoView({ block: "start", behavior: "smooth" }), 250);
  };
  const remove = async (o: SiteOffer) => {
    if (!(await askConfirm({ title: `Remove ${o.name || "this package"} from the website?`, message: published ? "Its page and link stop working after you publish. Your studio package is not touched." : "Your studio package is not touched.", confirmLabel: "Remove", danger: true }))) return;
    const crop = { ...crops }; delete crop[`offer:${o.id}`];
    save(offers.filter(x => x !== o), crop);
  };
  // The packages the Home page shows: the first ones that are live (not hidden), in this order
  const homeIds = liveOffers({ content: c } as never).slice(0, HOME_PACKAGES).map(o => o.id);
  const homeOn = !(c.hide ?? []).includes("packages");
  const move = (i: number, by: number) => { const list = [...offers]; const [x] = list.splice(i, 1); list.splice(i + by, 0, x); save(list); };
  const makeFrom = (p: Program) => {
    const o = fromProgram(p);
    let id = slug(o.name) || "package";
    for (let k = 2; offers.some(x => x.id === id); k++) id = `${(slug(o.name) || "package").slice(0, 46)}-${k}`;
    add({ ...o, id });
    setImporting(false);
    notify(`${p.name} added. Fill the parts marked "Fill this".`);
  };
  const refresh = (o: SiteOffer, p: Program) => { put(o.id, fromProgram(p, o)); notify("Price and details updated from your package"); };
  const copy = async (path: string) => { try { await navigator.clipboard.writeText(link(path)); notify("Link copied"); } catch { notify("Could not copy. Select the link and copy it.", { error: true }); } };
  // Category suggestions: ones already used on website packages first, then the studio's own package categories, then its events.
  const groups: string[] = [];
  for (const g of [...offers.map(o => o.group), ...(programs ?? []).map(p => p.category ?? ""), ...(c.events ?? [])]) {
    const t = (g ?? "").trim();
    if (t && !groups.some(x => x.toLowerCase() === t.toLowerCase())) groups.push(t);
  }

  return (
    <>
      <Sec icon={Package} tone="violet" title="Your packages" where="Packages page and Home"
        help={`Tap a package to edit it. Each one has its own page and link for Facebook, WhatsApp or an ad. Use the arrows to change the order: the top ${HOME_PACKAGES} show on the Home page (when Packages is on in Home parts), all of them on the Packages page.`}>
        {/* The count and the two ways to add stay at the top; a new package goes to the bottom of the list and opens. */}
        <div className="px-4 py-3 flex items-center gap-2 flex-wrap border-b border-[#F1EEF8]">
          <p className="text-[13px] font-semibold text-[#4A4658] flex-1 min-w-[140px]" aria-live="polite">{offers.length} package{offers.length === 1 ? "" : "s"}{offers.some(o => o.hidden) ? ` · ${offers.filter(o => o.hidden).length} hidden` : ""}</p>
          <button type="button" disabled={offers.length >= MAX} onClick={() => add(emptyOffer())} className="h-10 px-4 rounded-full bg-[#F1EEF8] hover:bg-[#E7E2F3] disabled:opacity-40 text-sm font-semibold text-[#4A4658] inline-flex items-center gap-1.5"><Plus className="w-4 h-4" />Start empty</button>
          <button type="button" disabled={offers.length >= MAX} onClick={() => setImporting(true)} className="h-10 px-4 rounded-full bg-[#7D5CEF] hover:bg-[#6143CF] disabled:opacity-40 text-white text-sm font-semibold inline-flex items-center gap-1.5"><Package className="w-4 h-4" />Make from my package</button>
        </div>
        {offers.length === 0 && (
          <div className="px-4 py-6 text-center">
            <Package className="w-8 h-8 mx-auto text-[#A29DB3]" aria-hidden="true" />
            <p className="text-[15px] font-semibold text-[#17151F] mt-2">No website packages yet</p>
            <p className="text-[13px] text-[#6B6680] mt-1 max-w-[380px] mx-auto">Start from one of your packages — the price, days, team and photos count come in by themselves.</p>
          </div>
        )}
        {offers.map((o, i) => {
          const cover = photo(o.cover) ?? photo(o.photos[0]);
          const need = missing(o);
          const src = o.src ? byId.get(o.src) : undefined;
          const changed = !!src && !!o.srcAt && new Date(src.updatedAt).getTime() > new Date(o.srcAt).getTime() + 1000;
          const isOpen = open === o.id;
          const onHome = homeIds.includes(o.id);
          return (
            <div key={o.id} id={`offer-${o.id}`} className="px-4 py-3.5 scroll-mt-24">
              <div className="flex gap-3 items-center">
                <button type="button" onClick={() => setOpen(isOpen ? null : o.id)} className="flex gap-3 items-center flex-1 min-w-0 text-left" aria-expanded={isOpen}>
                  <span className="w-[64px] h-[64px] rounded-[12px] overflow-hidden bg-[#F5F3FA] flex-shrink-0 flex items-center justify-center text-[#A29DB3]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {cover ? <img src={small(cover)} alt="" className="w-full h-full object-cover" style={cropStyle(crops[`offer:${o.id}`])} /> : <ImagePlus className="w-5 h-5" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold text-[#17151F] truncate">{o.name || "New package"}{o.hidden && <span className="ml-2 text-[11px] font-bold text-[#6B6680] bg-[#F1EEF8] rounded-full px-2 py-0.5 align-middle">Hidden</span>}{onHome && <span className={cn("ml-2 text-[11px] font-bold rounded-full px-2 py-0.5 align-middle", homeOn ? "text-[#5B3FD0] bg-[#EEE8FD]" : "text-[#6B6680] bg-[#F1EEF8]")} title={homeOn ? "Shown on the Home page" : "Would show on the Home page — Packages is off in Home parts"}>{homeOn ? "On Home page" : "Home (off)"}</span>}</span>
                    <span className="block text-[13px] text-[#6B6680] truncate">{[o.group, money(o.price)].filter(Boolean).join(" · ")}</span>
                    {need.length > 0 && <span className="block text-[12px] text-[#8A5A00] truncate">Add: {need.join(", ")}</span>}
                  </span>
                  {isOpen ? <ChevronUp className="w-5 h-5 text-[#6B6680] flex-shrink-0" /> : <ChevronDown className="w-5 h-5 text-[#6B6680] flex-shrink-0" />}
                </button>
                {offers.length > 1 && (
                  <span className="flex flex-col gap-1 flex-shrink-0">
                    <button type="button" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move ${o.name || "package"} up`} className="w-8 h-8 rounded-full bg-[#F5F3FA] hover:bg-[#EEEBF4] disabled:opacity-30 flex items-center justify-center text-[#4A4658]"><ArrowUp className="w-4 h-4" /></button>
                    <button type="button" disabled={i === offers.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${o.name || "package"} down`} className="w-8 h-8 rounded-full bg-[#F5F3FA] hover:bg-[#EEEBF4] disabled:opacity-30 flex items-center justify-center text-[#4A4658]"><ArrowDown className="w-4 h-4" /></button>
                  </span>
                )}
              </div>
              {changed && src && (
                <div className="mt-2.5 rounded-[12px] bg-[#EEF4FF] text-[#1E3A8A] px-3 py-2.5 text-[13px] flex items-center gap-2 flex-wrap">
                  <span className="flex-1 min-w-[180px]">Your package <b>{src.name}</b> changed (now {money(num(src.basePrice) || null)}).</span>
                  <button type="button" onClick={() => refresh(o, src)} className="h-8 px-3 rounded-full bg-white text-[13px] font-semibold inline-flex items-center gap-1.5"><RefreshCw className="w-3.5 h-3.5" />Update price and details</button>
                  <button type="button" onClick={() => put(o.id, { srcAt: src.updatedAt })} className="h-8 px-3 rounded-full text-[13px] font-semibold">Keep mine</button>
                </div>
              )}
              {isOpen && (
                <OfferEditor o={o} i={i} count={offers.length} put={p => put(o.id, p)} settle={() => settleId(o)} rename={id => renameId(o, id)} taken={id => offers.some(x => x.id === id && x !== o)}
                  photo={photo} crops={crops} choose={choose} adjust={adjust} theme={theme} groups={groups} link={link} copy={copy} published={published}
                  move={by => move(i, by)} remove={() => remove(o)} />
              )}
            </div>
          );
        })}
      </Sec>

      {importing && (
        <>
          <div className="fixed inset-0 z-[60] bg-[#17151F]/45" onClick={() => setImporting(false)} aria-hidden="true" />
          <div role="dialog" aria-modal="true" aria-labelledby="imp-title" className="fixed z-[70] inset-x-0 bottom-0 sm:inset-0 sm:m-auto sm:max-w-[520px] sm:h-fit max-h-[86dvh] overflow-y-auto bg-white rounded-t-[24px] sm:rounded-[24px] shadow-2xl p-5">
            <div className="flex items-center gap-3 mb-3">
              <h2 id="imp-title" className="text-[17px] font-bold text-[#17151F] flex-1">Make from my package</h2>
              <button type="button" onClick={() => setImporting(false)} aria-label="Close" className="w-9 h-9 rounded-full bg-[#F5F3FA] hover:bg-[#EEEBF4] flex items-center justify-center"><X className="w-4 h-4" /></button>
            </div>
            <p className="text-[13px] text-[#6B6680] mb-3">The name, price, days, team, photos and films come in by themselves. You add the photos, one line about it and the extras.</p>
            {programs === null && !loadErr && <p className="py-6 text-center text-[#6B6680]"><Loader2 className="w-5 h-5 animate-spin inline" /></p>}
            {loadErr && <p className="py-4 text-[13px] text-[#C2304F]">Your packages could not load. Check your internet and open this again.</p>}
            {programs?.length === 0 && <p className="py-4 text-[13px] text-[#6B6680]">You have no packages yet. Add them on the Packages page, or start empty.</p>}
            <div className="divide-y divide-[#EEEBF4]">
              {(programs ?? []).map(p => {
                const used = offers.some(o => o.src === p.id);
                return (
                  <button key={p.id} type="button" onClick={() => makeFrom(p)} className="w-full text-left py-3 flex items-center gap-3 hover:bg-[#FAF9FD] px-1 rounded-[10px]">
                    <span className="flex-1 min-w-0">
                      <span className="block text-[15px] font-semibold text-[#17151F] truncate">{p.name}{p.isActive === false && <span className="ml-2 text-[11px] text-[#6B6680]">(off)</span>}</span>
                      <span className="block text-[13px] text-[#6B6680] truncate">{[p.category, money(num(p.basePrice) || null), teamLine(p)].filter(Boolean).join(" · ")}</span>
                    </span>
                    {used ? <span className="text-[12px] text-[#187A42] font-semibold inline-flex items-center gap-1"><Check className="w-3.5 h-3.5" />On the website</span> : <Plus className="w-4 h-4 text-[#7D5CEF]" />}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </>
  );
}

/** One numbered part of a package: what it is, what it changes on the website, and whether it is filled. */
function Step({ n, title, help, done, optional, children, open = true, onToggle, summary }: {
  n: number; title: string; help: string; done: boolean; optional?: boolean; children: React.ReactNode;
  /** Folded parts show one line of what is in them; tap to open. */ open?: boolean; onToggle?: () => void; summary?: string;
}) {
  const dot = (
    <span className={cn("w-7 h-7 rounded-full text-[12px] font-bold flex items-center justify-center flex-shrink-0", done ? "bg-[#E2F4EA] text-[#1F8A5B]" : optional ? "bg-[#F1EEF8] text-[#6B6680]" : "bg-[#FFF4D6] text-[#8A5A00]")}>
      {done ? <Check className="w-3.5 h-3.5" /> : n}
    </span>
  );
  if (onToggle && !open) {
    return (
      <section className="rounded-[16px] bg-white border border-[#ECE8F4]">
        <button type="button" onClick={onToggle} aria-expanded={false} className="w-full flex items-center gap-3 px-3.5 sm:px-4 py-2.5 min-h-14 text-left rounded-[16px] hover:bg-[#FBFAFE]">
          {dot}
          <span className="min-w-0 flex-1">
            <span className="block text-[14.5px] font-bold text-[#17151F] leading-tight">{title}{optional && !done && <span className="ml-2 text-[11px] font-semibold text-[#8B86A0] align-middle">Optional</span>}</span>
            <span className={cn("block text-[13px] truncate mt-0.5", done || optional ? "text-[#6B6680]" : "text-[#8A5A00]")}>{summary || (optional ? "Nothing added" : "Fill this")}</span>
          </span>
          <ChevronDown className="w-5 h-5 text-[#6B6680] flex-shrink-0" aria-hidden="true" />
        </button>
      </section>
    );
  }
  return (
    <section className={cn("rounded-[16px] bg-white border p-3.5 sm:p-4", onToggle ? "border-[#CFC2F8] shadow-[0_10px_24px_-18px_rgba(91,63,208,.5)]" : "border-[#ECE8F4]")}>
      {onToggle && (
        <button type="button" onClick={onToggle} aria-expanded aria-label={`Close ${title}`} className="float-right -mt-1 -mr-1 w-9 h-9 rounded-full hover:bg-[#F5F3FA] flex items-center justify-center text-[#6B6680]"><ChevronUp className="w-5 h-5" /></button>
      )}
      <header className="flex items-start gap-3 mb-3">
        {dot}
        <div className="min-w-0 flex-1">
          <h4 className="text-[14.5px] font-bold text-[#17151F] leading-tight">{title}{!done && !optional && <Need on />}{optional && !done && <span className="ml-2 text-[11px] font-semibold text-[#8B86A0] align-middle">Optional</span>}</h4>
          <p className="text-[12.5px] text-[#6B6680] mt-1 leading-relaxed">{help}</p>
        </div>
      </header>
      {children}
    </section>
  );
}

/** How the package's card looks on the website (simple, the same in every look), updated while typing. */
function CardPreview({ o, cover, crop }: { o: SiteOffer; cover?: Photo; crop?: SiteCrop }) {
  const facts = o.facts.slice(0, 3).map(f => [f.v, f.l].filter(Boolean).join(" ")).filter(Boolean);
  return (
    <div className="rounded-[16px] bg-white border border-[#ECE8F4] p-3 flex gap-3 items-center">
      <span className="w-[92px] h-[70px] rounded-[10px] overflow-hidden bg-[#EEEBF4] flex-shrink-0 relative flex items-center justify-center text-[#A29DB3]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {cover ? <img src={small(cover)} alt="" className="w-full h-full object-cover" style={cropStyle(crop)} /> : (
          <span title="No photo yet: the website shows a designed picture in your look's colours" className="absolute inset-0 flex items-center justify-center bg-[#2A2340] text-[#F1E3B8] text-[30px] font-serif">
            <span className="absolute inset-[6px] border border-[#F1E3B8]/40 rounded-[6px]" />{(o.name.trim()[0] ?? "★").toUpperCase()}
          </span>
        )}
        {(o.badge || o.was) && <span className="absolute left-1 top-1 rounded-[4px] bg-[#17151F]/80 text-white text-[9px] font-bold px-1.5 py-0.5">{o.badge || "Offer"}</span>}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[11px] font-bold tracking-wide text-[#8B86A0] uppercase">On the website</span>
        <span className="block text-[15px] font-bold text-[#17151F] truncate">{o.name || "Package name"}</span>
        <span className="block text-[12.5px] text-[#6B6680] truncate">{o.tagline || "One line about it"}</span>
        <span className="block text-[12.5px] text-[#4A4658] truncate">{facts.join(" · ") || "Short facts"}{" · "}<b className="font-semibold text-[#17151F]">{o.price === null ? "Ask for the price" : `${o.from ? "from " : ""}${money(o.price)}`}</b>{o.was !== null && <s className="ml-1 text-[#A29DB3]">{money(o.was)}</s>}</span>
      </span>
    </div>
  );
}

function Rows<T>({ list, max, empty, set, row, add, label }: {
  list: T[]; max: number; empty: T; set: (l: T[]) => void; label: string;
  row: (x: T, put: (p: Partial<T>) => void, i: number) => React.ReactNode; add: string;
}) {
  return (
    <div>
      {list.map((x, i) => (
        <div key={i} className="flex gap-2 items-start py-1.5">
          <div className="flex-1 min-w-0">{row(x, p => set(list.map((y, k) => (k === i ? { ...y, ...p } : y))), i)}</div>
          <button type="button" aria-label={`Move ${label} ${i + 1} up`} disabled={i === 0} onClick={() => { const l = [...list]; [l[i - 1], l[i]] = [l[i], l[i - 1]]; set(l); }} className={cn(iconBtn, "hidden sm:flex")}><ArrowUp className="w-4 h-4" /></button>
          <button type="button" aria-label={`Remove ${label} ${i + 1}`} onClick={() => set(list.filter((_, k) => k !== i))} className={delBtn}><Trash2 className="w-4 h-4" /></button>
        </div>
      ))}
      {list.length < max && <button type="button" onClick={() => set([...list, empty])} className={cn(addBtn, "px-0")}><Plus className="w-4 h-4" />{add}</button>}
    </div>
  );
}

function OfferEditor({ o, i, count, put, settle, rename, taken, photo, crops, choose, adjust, theme, groups, link, copy, published, move, remove }: {
  o: SiteOffer; i: number; count: number; put: (p: Partial<SiteOffer>) => void; settle: () => void; rename: (id: string) => void; taken: (id: string) => boolean;
  photo: (id: string | null | undefined) => Photo | undefined; crops: Record<string, SiteCrop>;
  choose: (title: string, value: string[], done: (ids: string[]) => void, multi?: boolean, max?: number, first?: string[]) => void;
  adjust: (key: string, id: string | null | undefined, title: string, ratio: number) => void;
  theme: string; groups: string[]; link: (path: string) => string; copy: (path: string) => void; published: boolean;
  move: (by: number) => void; remove: () => void;
}) {
  const [addr, setAddr] = useState<string | null>(null);
  const cover = photo(o.cover) ?? photo(o.photos[0]);
  const name = o.name || "this package";
  const path = `/packages/${o.id}`;
  const listId = `grp-${i}`;
  const gallery = o.photos.map(id => photo(id)).filter((p): p is Photo => !!p);
  const movePhoto = (k: number, by: number) => { const l = [...o.photos]; const [x] = l.splice(k, 1); l.splice(k + by, 0, x); put({ photos: l }); };
  // One part open at a time; the others are one line each, so the whole package fits on a screen.
  const [at, setAt] = useState<number>(o.name ? 0 : 1);
  const few = (l: string[], n = 3) => { const t = l.map(x => x.trim()).filter(Boolean); return t.slice(0, n).join(", ") + (t.length > n ? ` +${t.length - n}` : ""); };
  const sum: Record<number, string> = {
    1: [o.name, o.group, o.tagline].map(x => x.trim()).filter(Boolean).join(" · "),
    2: o.cover || o.photos.length ? `${o.cover ? "Cover chosen" : "No cover yet"} · ${o.photos.length} photo${o.photos.length === 1 ? "" : "s"}` : "",
    3: o.price === null ? "" : `${o.from ? "from " : ""}${money(o.price)}${o.was !== null && o.was > o.price ? ` · offer, was ${money(o.was)}${o.ends ? ` until ${o.ends}` : ""}` : ""}${o.badge ? ` · “${o.badge}”` : ""}`,
    4: few(o.facts.map(f => [f.v, f.l].filter(Boolean).join(" "))),
    5: few(o.days.map(d => d.name)),
    6: few(o.gets.map(g => g.t)),
    7: few(o.extras.map(x => x.name)),
    8: o.film ? "Film added" : "",
    9: [o.note.trim() ? "Good to know written" : "", o.faqs.length ? `${o.faqs.length} question${o.faqs.length === 1 ? "" : "s"}` : ""].filter(Boolean).join(" · "),
    10: `${o.hidden ? "Hidden" : "Shown on the website"} · /packages/${o.id}`,
  };
  const fold = (n: number) => ({ open: at === n, onToggle: () => setAt(at === n ? 0 : n), summary: sum[n] });
  return (
    <div className="mt-3 rounded-[18px] bg-[#F7F5FB] p-2.5 sm:p-3.5 space-y-2.5">
      <CardPreview o={o} cover={cover} crop={crops[`offer:${o.id}`]} />
      <Step n={1} {...fold(1)} title="Name and one line" done={!!o.name && !!o.tagline} help="Shown big on the card and at the top of the package page. The category puts it under a tab (Wedding, Holud…).">
      <div className="grid sm:grid-cols-2 gap-2.5">
        <label className="block"><span className="block text-[13px] font-semibold text-[#4A4658] mb-1">Name *</span>
          <input className={inputCls} value={o.name} maxLength={80} placeholder="Royal Wedding" onChange={e => put({ name: e.target.value })} onBlur={settle} /></label>
        <label className="block"><span className="block text-[13px] font-semibold text-[#4A4658] mb-1">Category (tab on the page)</span>
          <input className={inputCls} value={o.group} maxLength={40} placeholder="Wedding" list={listId} onChange={e => put({ group: e.target.value })} />
          <datalist id={listId}>{groups.map(g => <option key={g} value={g} />)}</datalist>
          {groups.length > 0 && (
            <span className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="Choose a category">
              {groups.slice(0, 14).map(g => {
                const on = g.toLowerCase() === o.group.trim().toLowerCase();
                return (
                  <button key={g} type="button" aria-pressed={on} onClick={() => put({ group: on ? "" : g })}
                    className={`h-8 px-3 rounded-full text-[12.5px] font-semibold border transition-colors ${on ? "bg-[#7D5CEF] border-[#7D5CEF] text-white" : "bg-white border-[#E3DFEC] text-[#4A4658] hover:border-[#7D5CEF] hover:text-[#5B3FD0]"}`}>
                    {g}
                  </button>
                );
              })}
            </span>
          )}</label>
      </div>
      <div className="mt-2.5 flex items-center justify-between gap-2 mb-1"><span className="block text-[13px] font-semibold text-[#4A4658]">One line about it</span>
        <AutofillText field="package.tagline" value={o.tagline} onFill={v => put({ tagline: v })} ctx={{ events: o.days.map(d => d.name), packageName: o.name }} /></div>
      <label className="block"><span className="sr-only">One line about it</span>
        <input className={inputCls} value={o.tagline} maxLength={160} placeholder="Holud, wedding and reception — the whole story" onChange={e => put({ tagline: e.target.value })} /></label>

      </Step>
      <Step n={2} {...fold(2)} title="Photos" done={!!o.cover && o.photos.length >= 3} help="The cover is the photo on the card, and the picture Facebook and WhatsApp show when the link is shared. The other photos are on the package page. Without a photo the website shows a designed picture in your look's colours.">
      <div className="flex gap-3 items-start flex-wrap">
        <div className="w-[104px]">
          <button type="button" onClick={() => choose(`Cover of ${name}`, o.cover ? [o.cover] : [], ids => put({ cover: ids[0] ?? null }), false, 1, o.photos)}
            aria-label={cover ? `Change the cover of ${name}` : `Choose a cover for ${name}`}
            className="w-[104px] h-[104px] rounded-[14px] overflow-hidden bg-white border border-dashed border-[#C9C3DA] hover:border-[#7D5CEF] flex items-center justify-center text-[#6B6680]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {cover ? <img src={small(cover)} alt="" className="w-full h-full object-cover" style={cropStyle(crops[`offer:${o.id}`])} /> : <ImagePlus className="w-6 h-6" />}
          </button>
          <p className="text-xs text-[#6B6680] mt-1 text-center">Cover</p>
          {cover && <button type="button" onClick={() => adjust(`offer:${o.id}`, cover.id, `Cover of ${name}`, OFFER_RATIO[theme] ?? 3 / 2)} className="mt-1 w-full h-8 rounded-full bg-white hover:bg-[#EEEBF4] border border-[#EEEBF4] text-xs font-semibold text-[#4A4658] inline-flex items-center justify-center gap-1"><Crop className="w-3.5 h-3.5" />Adjust</button>}
        </div>
        <div className="flex-1 min-w-[200px]">
          <div className="flex gap-1.5 flex-wrap">
            {gallery.map((p, k) => (
              <div key={p.id} className="relative w-[64px] h-[64px] rounded-[10px] overflow-hidden group">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={small(p)} alt="" loading="lazy" className="w-full h-full object-cover" />
                <span className="absolute inset-x-0 bottom-0 flex justify-between bg-black/45 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
                  <button type="button" disabled={k === 0} onClick={() => movePhoto(k, -1)} aria-label={`Move photo ${k + 1} earlier`} className="w-7 h-6 text-white disabled:opacity-30 flex items-center justify-center"><ArrowLeft className="w-3.5 h-3.5" /></button>
                  <button type="button" disabled={k === gallery.length - 1} onClick={() => movePhoto(k, 1)} aria-label={`Move photo ${k + 1} later`} className="w-7 h-6 text-white disabled:opacity-30 flex items-center justify-center"><ArrowRight className="w-3.5 h-3.5" /></button>
                </span>
              </div>
            ))}
          </div>
          <button type="button" onClick={() => choose(`Photos for ${name} `, o.photos, ids => put({ photos: ids, cover: o.cover ?? ids[0] ?? null }), true, 200)} className={cn(pill, "mt-2")}><ImagePlus className="w-4 h-4" />{o.photos.length ? `Change photos (${o.photos.length})` : "Choose photos"}</button>
          <p className="text-xs text-[#6B6680] mt-1.5">Shown on the package page; visitors tap one to see it big and swipe through.</p>
        </div>
      </div>

      </Step>
      <Step n={3} {...fold(3)} title="Price and offer" done={o.price !== null} help="Leave the price empty to show “Ask for the price”. For an offer, write the old price too: it shows struck through, with the end date.">
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        <label className="block"><span className="block text-[12px] text-[#6B6680] mb-1">Price (৳)</span>
          <input className={inputCls} inputMode="numeric" value={o.price ?? ""} placeholder="Ask for the price" onChange={e => { const v = e.target.value.replace(/\D/g, ""); put({ price: v ? Number(v) : null }); }} /></label>
        <label className="block"><span className="block text-[12px] text-[#6B6680] mb-1">Old price (offer)</span>
          <input className={inputCls} inputMode="numeric" value={o.was ?? ""} placeholder="—" onChange={e => { const v = e.target.value.replace(/\D/g, ""); put({ was: v ? Number(v) : null }); }} /></label>
        <label className="block col-span-2 sm:col-span-1"><span className="block text-[12px] text-[#6B6680] mb-1">Offer ends</span>
          <input type="date" className={inputCls} value={o.ends} disabled={!o.was} onChange={e => put({ ends: e.target.value })} /></label>
      </div>
      {o.was !== null && o.price !== null && o.was <= o.price && <p className="text-xs text-[#C2304F] mt-1.5">The old price must be higher than the price to show as an offer.</p>}
      {o.was !== null && o.ends && <p className="text-xs text-[#6B6680] mt-1.5">After this day the old price comes back by itself.</p>}
      <div className="grid sm:grid-cols-2 gap-2.5 mt-2.5">
        <label className="flex items-center gap-2 text-[14px] text-[#17151F] min-h-[44px]"><input type="checkbox" className="w-4 h-4 accent-[#7D5CEF]" checked={o.from} onChange={e => put({ from: e.target.checked })} />Show as &quot;from&quot; price</label>
        <div className="flex items-center gap-2"><label className="block flex-1 min-w-0"><span className="sr-only">Label on the card</span>
          <input className={inputCls} value={o.badge} maxLength={30} placeholder="Label on the card: Most loved" onChange={e => put({ badge: e.target.value })} /></label>
          <AutofillText field="package.badge" value={o.badge} onFill={v => put({ badge: v })} ctx={{ events: o.days.map(d => d.name), packageName: o.name }} /></div>
      </div>

      </Step>
      <Step n={4} {...fold(4)} title="Short facts" done={o.facts.length > 0} help="Two to three small facts under the name on the card (3 days · 4 people · 3 films). All of them show as tiles on the package page.">
      <Rows label="fact" list={o.facts} max={50} empty={{ v: "", l: "" }} set={l => put({ facts: l })} add="Add a fact"
        row={(f, p) => <div className="grid grid-cols-[90px_1fr] gap-2"><input aria-label="Number" className={inputCls} value={f.v} maxLength={12} placeholder="3" onChange={e => p({ v: e.target.value })} /><input aria-label="What" className={inputCls} value={f.l} maxLength={24} placeholder="days" onChange={e => p({ l: e.target.value })} /></div>} />

      </Step>
      <Step n={5} {...fold(5)} title="Day by day" done={o.days.length > 0} help="One row for each event. On the package page they show in order, and the booking form opens one event for each row, so the client only picks the dates.">
      <Rows label="day" list={o.days} max={50} empty={{ name: "", hours: "", team: "" }} set={l => put({ days: l })} add="Add a day"
        row={(d, p) => <div className="grid sm:grid-cols-[1fr_110px_1.4fr] gap-2"><input aria-label="Event" className={inputCls} value={d.name} maxLength={40} placeholder="Holud" onChange={e => p({ name: e.target.value })} /><input aria-label="Hours" className={inputCls} value={d.hours} maxLength={24} placeholder="6 hours" onChange={e => p({ hours: e.target.value })} /><input aria-label="Team" className={inputCls} value={d.team} maxLength={240} placeholder="1 photographer, 1 cinematographer" onChange={e => p({ team: e.target.value })} /></div>} />

      </Step>
      <Step n={6} {...fold(6)} title="What the client gets" done={o.gets.length > 0} help="Photos, films, album, delivery time. Each line shows with a tick on the package page.">
      <Rows label="item" list={o.gets} max={50} empty={{ t: "", d: "" }} set={l => put({ gets: l })} add="Add a line"
        row={(g, p) => <div className="grid sm:grid-cols-[1fr_1.4fr] gap-2"><input aria-label="What" className={inputCls} value={g.t} maxLength={60} placeholder="40-page album" onChange={e => p({ t: e.target.value })} /><input aria-label="Detail" className={inputCls} value={g.d} maxLength={160} placeholder="Photos chosen online (optional)" onChange={e => p({ d: e.target.value })} /></div>} />

      </Step>
      <Step n={7} {...fold(7)} title="Extras (add-ons)" done={o.extras.length > 0} help="Things the client can tick, like Drone or a second album. The total updates as they tick, and you see what they chose on the lead. A per-day extra on a package of several days is counted for each day the client picks.">
      <Rows label="extra" list={o.extras} max={50} empty={{ name: "", price: 0 }} set={l => put({ extras: l })} add="Add an extra"
        row={(x, p) => <div><div className="grid grid-cols-[1fr_120px] gap-2"><input aria-label="Extra" className={inputCls} value={x.name} maxLength={60} placeholder="Drone" onChange={e => p({ name: e.target.value })} /><input aria-label="Price" className={inputCls} inputMode="numeric" value={x.price || ""} placeholder="৳ 0" onChange={e => p({ price: Number(e.target.value.replace(/\D/g, "")) || 0 })} /></div>
          {o.days.length > 1 && <label className="mt-1 flex items-center gap-2 text-[13px] text-[#4A4658] min-h-[36px]"><input type="checkbox" className="w-4 h-4 accent-[#7D5CEF]" checked={!!x.perDay} onChange={e => p({ perDay: e.target.checked || undefined })} />Price is for one day — the client picks the days</label>}</div>} />

      </Step>
      <Step n={8} {...fold(8)} title="Film" optional done={!!o.film} help="A YouTube link of a trailer for this package. It plays on the package page (optional).">
      <input aria-label="YouTube link" className={inputCls} inputMode="url" value={o.film ?? ""} maxLength={200} placeholder="https://youtu.be/… (a trailer of this package)" onChange={e => put({ film: e.target.value })} />
      {!!o.film?.trim() && !/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))[A-Za-z0-9_-]{11}/.test(o.film) && <p className="mt-1.5 text-[13px] text-[#8A5200]">This is not a link of a YouTube film, so it is not on the package yet.</p>}

      </Step>
      <Step n={9} {...fold(9)} title="Good to know and questions" optional done={!!o.note || o.faqs.length > 0} help="Advance, travel, what changes are possible. Questions open with a tap on the package page (optional).">
      <div className="flex justify-end mb-1.5"><AutofillText field="package.note" value={o.note} onFill={v => put({ note: v })} ctx={{ events: o.days.map(d => d.name), packageName: o.name }} /></div>
      <textarea aria-label="Good to know" className={inputCls.replace("h-11", "min-h-[84px] py-2.5 leading-relaxed")} value={o.note} maxLength={1000} placeholder="A 30% advance books your date. Outside the city we add travel." onChange={e => put({ note: e.target.value })} />
      <AdvanceMismatch what="This note" text={o.note} onFix={v => put({ note: v })} />
      <Rows label="question" list={o.faqs} max={50} empty={{ q: "", a: "" }} set={l => put({ faqs: l })} add="Add a question"
        row={(f, p) => <div className="grid gap-2"><input aria-label="Question" className={inputCls} value={f.q} maxLength={160} placeholder="Can we swap a day?" onChange={e => p({ q: e.target.value })} /><input aria-label="Answer" className={inputCls} value={f.a} maxLength={800} placeholder="Answer" onChange={e => p({ a: e.target.value })} /></div>} />
      <div className="mt-1"><AutofillAdd field="package.faq" max={50} ctx={{ events: o.days.map(d => d.name), packageName: o.name }} have={o.faqs.map(f => f.q)}
        onAdd={v => put({ faqs: [...o.faqs.filter(f => f.q.trim() || f.a.trim()), { q: v.a, a: v.b }].slice(0, 50) })} /></div>

      </Step>
      <Step n={10} {...fold(10)} title="Link and showing it" done help="Use this link on Facebook, in an ad or on WhatsApp. Turn it off to keep the package here without showing it.">
      {addr === null ? (
        <div className="flex items-center gap-2 flex-wrap">
          <code className="text-[13px] bg-white border border-[#EEEBF4] rounded-[10px] px-3 py-2 break-all flex-1 min-w-[200px]">{link(path)}</code>
          <button type="button" onClick={() => copy(path)} className={pill}><Copy className="w-4 h-4" />Copy</button>
          {published && <a href={link(path)} target="_blank" rel="noopener noreferrer" className={pill}><ExternalLink className="w-4 h-4" />Open</a>}
          <button type="button" onClick={() => setAddr(o.id.startsWith("new-") ? "" : o.id)} className="h-9 px-2 text-[13px] font-semibold text-[#5B3FD0]">Change</button>
        </div>
      ) : (
        <div>
          <div className="flex gap-2 items-center">
            <span className="text-[13px] text-[#6B6680] whitespace-nowrap">/packages/</span>
            <input aria-label="Link" className={inputCls} value={addr} maxLength={50} onChange={e => setAddr(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-{2,}/g, "-"))} />
            <button type="button" disabled={!slug(addr) || taken(slug(addr))} onClick={() => { rename(slug(addr)); setAddr(null); }} className="h-11 px-4 rounded-full bg-[#7D5CEF] disabled:opacity-40 text-white text-sm font-semibold">Save</button>
            <button type="button" onClick={() => setAddr(null)} className="h-11 px-3 text-sm font-semibold text-[#6B6680]">Cancel</button>
          </div>
          <p className="text-xs text-[#B45309] mt-1.5">{taken(slug(addr)) ? "Another package has this link." : "Links you already shared or used in ads stop working after a change."}</p>
        </div>
      )}
      {!published && <p className="text-xs text-[#6B6680] mt-1.5">The link works after you publish the website.</p>}

      <div className="mt-3 rounded-[14px] bg-[#F7F5FB]">
        <SwitchRow label="Show on the website" hint={o.hidden ? "Hidden: visitors don't see it; it stays here." : undefined} on={!o.hidden} onChange={v => put({ hidden: !v })} />
      </div>
      <div className="flex gap-2 mt-3 flex-wrap items-center">
        <button type="button" disabled={i === 0} onClick={() => move(-1)} aria-label="Move up" className={iconBtn}><ArrowUp className="w-4 h-4" /></button>
        <button type="button" disabled={i === count - 1} onClick={() => move(1)} aria-label="Move down" className={iconBtn}><ArrowDown className="w-4 h-4" /></button>
        <span className="text-xs text-[#6B6680]">{o.hidden ? <EyeOff className="w-3.5 h-3.5 inline" /> : <Eye className="w-3.5 h-3.5 inline" />} Order on the website</span>
        <button type="button" onClick={remove} className="ml-auto h-10 px-3.5 rounded-full bg-[#FDECEF] hover:bg-[#F9D9E0] text-[#C2304F] text-sm font-semibold inline-flex items-center gap-1.5"><Trash2 className="w-4 h-4" />Remove</button>
      </div>
      </Step>
    </div>
  );
}
