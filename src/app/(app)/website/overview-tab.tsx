"use client";
/** Website → Overview: the last 30 days, what is left to finish (worked out from the website itself), and the newest enquiries. */
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Pencil, Share2 } from "lucide-react";
import { API_URL as API, apiFetch } from "@/lib/api";
import type { SiteContent } from "@/components/site/site-view";
import { cn } from "@/lib/utils";
import { small, ytId, type Photo } from "./photo-tools";
import type { Tab } from "./tabs";

type Totals = { views: number; visitors: number; contacts: number; leads: number };
export type OverviewData = { totals: Totals | null; before: { views: number; visitors: number; leads: number } | null; leads: { id: string; name: string; eventType: string | null; date: string | null; packageName: string | null; at: string; opened: boolean }[] | null };
type Task = { what: string; why: string; done: boolean; act: string; tab: Tab; part?: string };

/** What a website needs to look finished and bring bookings. */
export function tasksOf(c: SiteContent, o: { photo: (id?: string | null) => unknown; contact?: { phone: string; city?: string }; published: boolean; logo: boolean }): Task[] {
  const first = !!(o.photo(c.heroPhotos[0]) || (c.slides ?? []).some(id => o.photo(id)));
  const packs = (c.offers ?? []).filter(x => !x.hidden && x.name), bare = packs.filter(x => !o.photo(x.cover) && !x.photos.some(id => o.photo(id))).length;
  const albums = c.albums.filter(a => a.title.trim() && a.photos.length).length;
  return [
    { what: "Write the first words", why: "The headline is the first thing visitors read.", done: !!c.headline.trim(), act: "Write", tab: "home", part: "first" },
    { what: "Choose the first screen photo", why: "One strong wide photo makes the first impression.", done: first, act: "Choose", tab: "home", part: "photos" },
    { what: "Show six albums", why: albums ? `You have ${albums}. Six fill your Portfolio page.` : "People book after they see your work.", done: albums >= 6, act: "Add albums", tab: "albums" },
    packs.length ? { what: "Give every package a photo", why: bare ? `${bare} package${bare > 1 ? "s have" : " has"} no photo yet.` : "Every package has a photo.", done: !bare, act: "Add photos", tab: "packages" }
      : { what: "Add your packages", why: "Visitors see what they get and the price, and book from there.", done: false, act: "Add", tab: "packages" },
    { what: "Add five reviews", why: `You have ${c.reviews.length}. Real words from clients build trust.`, done: c.reviews.filter(r => r.text.trim()).length >= 5, act: "Add reviews", tab: "more" },
    { what: "Add a wedding film", why: "A film keeps visitors longer on your website.", done: !!ytId(c.filmUrl), act: "Add", tab: "films" },
    { what: "Fill in phone and WhatsApp", why: "So people can call or write with one tap.", done: !!((c.phone.trim() || o.contact?.phone) && (c.whatsapp.trim() || c.phone.trim() || o.contact?.phone)), act: "Fill in", tab: "contact" },
    { what: "Write your city", why: "People search with a place, like “wedding photographer Feni”.", done: !!(c.city?.trim() || o.contact?.city), act: "Write", tab: "contact", part: "towns" },
    { what: "Add your logo", why: "It shows on every page and in the browser tab.", done: o.logo, act: "Add", tab: "brand" },
  ];
}

const day = (iso: string) => {
  const d = new Date(iso), a = new Date(); a.setHours(0, 0, 0, 0);
  const gone = Math.floor((a.getTime() - new Date(d).setHours(0, 0, 0, 0)) / 86_400_000);
  return gone <= 0 ? "Today" : gone === 1 ? "Yesterday" : gone < 7 ? `${gone} days ago` : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
};

export function OverviewTab({ c, tasks, name, address, online, logo, photo, go, onShare }: {
  c: SiteContent; tasks: Task[]; name: string; address: string; online: boolean; logo?: string | null; photo?: Photo; go: (t: Tab, part?: string) => void; onShare: () => void;
}) {
  const [d, setD] = useState<OverviewData | null | "bad">(null);
  useEffect(() => {
    let on = true;
    apiFetch(`${API}/site/overview`).then(async r => { if (on) setD(r.ok ? await r.json() : "bad"); }).catch(() => on && setD("bad"));
    return () => { on = false; };
  }, []);
  const t = d && d !== "bad" ? d.totals : null, was = d && d !== "bad" ? d.before : null, leads = d && d !== "bad" ? d.leads : null;
  const [all, setAll] = useState(false);
  const left = tasks.filter(x => !x.done), done = tasks.length - left.length, shown = all ? tasks : [...left, ...tasks.filter(x => x.done)].slice(0, Math.max(5, left.length));
  const diff = (now: number, then?: number) => (then ? `${now >= then ? "+" : ""}${Math.round(((now - then) / then) * 100)}% on the 30 days before` : null);
  const stat = (label: string, v: number | undefined, note?: string | null) => (
    <div className="px-5 lg:px-6 py-3.5 lg:py-5 flex lg:block items-center justify-between">
      <p className="we-help">{label}</p>
      <div className="max-lg:text-right"><p className="text-[22px] lg:text-[30px] leading-[30px] lg:leading-[38px] font-extrabold tabular-nums">{v === undefined ? <span className="inline-block w-10 h-6 rounded bg-[#EEEBF4] align-middle" aria-label="Loading" /> : v.toLocaleString("en-US")}</p>{note && <p className="we-cap !font-medium">{note}</p>}</div>
    </div>
  );
  return (
    <div className="grid gap-6 max-w-[1060px]">
      {d === "bad" ? <p className="we-box px-6 py-5 we-help">The numbers could not load. Open this page again in a moment.</p>
        : d && !t ? null : (
          <button type="button" onClick={() => go("visitors")} aria-label="Open Visitors" className="we-box text-left grid lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-[#EEEBF4] hover:border-[#C9C1DE] transition-colors">
            {stat("Visitors", t?.visitors, t ? diff(t.visitors, was?.visitors) : null)}{stat("Booking forms", t?.leads, t ? diff(t.leads, was?.leads) : null)}{stat("Tapped call or WhatsApp", t?.contacts)}
          </button>
        )}
      <div className="flex flex-wrap gap-6 items-start">
        <div className="flex-[999_1_420px] min-w-0 grid gap-6">
          <section className="we-box overflow-hidden">
            <header className="min-h-[60px] px-6 max-lg:px-5 py-2.5 flex items-center justify-between gap-3"><h2 className="text-[16px] font-semibold">{left.length ? "To finish" : "Your website is complete"}</h2><span className="we-help tabular-nums">{done} of {tasks.length} done</span></header>
            {shown.map(x => (
              <div key={x.what} className="flex items-center gap-3.5 min-h-[64px] px-6 max-lg:px-5 py-2.5 border-t border-[#EEEBF4]">
                <span className={cn("w-[22px] h-[22px] rounded-full flex-none inline-flex items-center justify-center", x.done ? "bg-[#E6F4EC] text-[#1C7A4A]" : "border-2 border-[#C9C3DA]")} aria-hidden="true">{x.done && <Check className="w-3.5 h-3.5" strokeWidth={3} />}</span>
                <span className="flex-1 min-w-0"><span className={cn("block we-name", x.done && "!text-[#6B6680]")}>{x.what}{x.done && <span className="sr-only"> (done)</span>}</span>{!x.done && <span className="block we-help">{x.why}</span>}</span>
                {!x.done && <button type="button" onClick={() => go(x.tab, x.part)} className="we-btn plain sm">{x.act}</button>}
              </div>
            ))}
            {!all && shown.length < tasks.length && <button type="button" onClick={() => setAll(true)} className="w-full h-12 border-t border-[#EEEBF4] we-help hover:bg-[#FAF9FC]">Show all {tasks.length}</button>}
          </section>
          {leads && (
            <section className="we-box overflow-hidden">
              <header className="min-h-[60px] pl-6 max-lg:pl-5 pr-3 py-2.5 flex items-center justify-between gap-3"><h2 className="text-[16px] font-semibold">New from the website</h2><Link href="/leads" className="we-btn quiet sm">Open Leads<ArrowRight className="w-4 h-4" aria-hidden /></Link></header>
              {leads.length === 0 ? <p className="px-6 max-lg:px-5 pb-6 we-help">Nobody has sent the booking form yet. Requests show here and in your Leads.</p> : leads.map(l => (
                <Link key={l.id} href="/leads" className="flex items-center gap-3.5 min-h-[64px] px-6 max-lg:px-5 py-2.5 border-t border-[#EEEBF4] hover:bg-[#FAF9FC]">
                  <span className="flex-1 min-w-0"><span className="we-name flex items-center gap-2"><span className="truncate">{l.name}</span>{!l.opened && <span className="we-pill wait !h-5 !px-2">New</span>}</span>
                    <span className="block we-help truncate">{[l.eventType, l.date && new Date(`${l.date}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }), l.packageName].filter(Boolean).join(", ") || "Asked about your work"}</span></span>
                  <span className="we-help flex-none">{day(l.at)}</span>
                </Link>
              ))}
            </section>
          )}
        </div>
        <section className="we-box flex-[1_1_300px] overflow-hidden">
          <button type="button" onClick={() => go("home")} aria-label="Edit your Home page" className="block w-full aspect-[16/10] relative overflow-hidden bg-[#17151F] text-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {photo && <img src={small(photo)} alt="" className="absolute inset-0 w-full h-full object-cover" />}
            <span className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-black/20" aria-hidden="true" />
            <span className="absolute left-5 right-5 bottom-4 text-left"><span className="block text-[13px] opacity-90 truncate">{c.script}</span><span className="block text-[22px] leading-7 font-bold line-clamp-2">{c.headline || name}</span></span>
          </button>
          <div className="p-5">
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {logo && <span className="w-9 h-9 rounded-[10px] bg-[#F1EEF8] p-1 flex items-center justify-center flex-none"><img src={logo} alt="" className="max-w-full max-h-full object-contain" /></span>}
              <div className="min-w-0 flex-1"><p className="we-name truncate">{name}</p><p className="we-help truncate">{address}</p></div>
            </div>
            <div className="flex gap-2 mt-4"><button type="button" onClick={() => go("home")} className="we-btn plain sm flex-1"><Pencil className="w-4 h-4" aria-hidden />Edit website</button><button type="button" disabled={!online} onClick={onShare} className="we-btn plain sm flex-1"><Share2 className="w-4 h-4" aria-hidden />Share link</button></div>
          </div>
        </section>
      </div>
    </div>
  );
}
