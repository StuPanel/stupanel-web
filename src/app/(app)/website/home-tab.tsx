"use client";
/* eslint-disable react-hooks/refs -- useRowDrag hands out event handlers; they read its ref on a press, never while drawing */
/**
 * Website → Home page: its parts in the order visitors see them. A part opens in its place with its own settings; its
 * handle moves it, its switch leaves it out of Home. The first screen is always first and the booking form always last.
 */
import { useEffect, useRef } from "react";
import { ArrowRight, ChevronRight, GripVertical, Lock } from "lucide-react";
import { Field, inputCls } from "@/components/ui/form-kit";
import { homeOrderOf, type SiteContent } from "@/components/site/site-view";
import { AutofillButton, AutofillText, nextOf, useAutofill } from "@/lib/site-autofill";
import { cn } from "@/lib/utils";
import { Pick2, Warn, moved, useRowDrag } from "./ed-kit";
import { ytId } from "./photo-tools";
import type { Tab } from "./tabs";

export const PARTS: Record<string, string> = { first: "First screen", marquee: "Moving words", about: "About the studio", albums: "Albums", film: "Wedding film", stories: "Stories", packages: "Packages", reviews: "Reviews", booking: "Booking form" };
const n = (k: number, one: string, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;
const areaCls = inputCls.replace("h-11", "min-h-[96px] py-2.5 leading-relaxed");
/** Parts the Gallery White look does not draw on Home. */
const MONO_HAS = new Set(["first", "albums", "stories"]);

export function HomeTab({ c, mono, open, onOpen, view, onView, set, setMany, goTab, photos }: {
  c: SiteContent; mono: boolean; /** The part that is open */ open: string | null; onOpen: (k: string | null) => void;
  view: "words" | "photos"; onView: (v: "words" | "photos") => void;
  set: <K extends keyof SiteContent>(k: K, v: SiteContent[K]) => void; setMany: (p: Partial<SiteContent>) => void; goTab: (t: Tab, group?: string) => void;
  /** First screen photos (computer and phone) */ photos: React.ReactNode;
}) {
  const order = homeOrderOf(c.homeOrder), hide = c.hide ?? [];
  const drag = useRowDrag(order.length, (a, b) => set("homeOrder", moved(order, a, b)));
  // Opened from the preview or the finder: its row is brought into view.
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => { if (open) root.current?.querySelector(`[data-part="${open}"]`)?.scrollIntoView({ block: "nearest" }); }, [open]);
  const sum: Record<string, string> = {
    first: c.headline || "No headline yet", marquee: c.events.join(", ") || "No words yet", about: c.aboutTitle || "No title yet", albums: c.albums.length ? n(c.albums.length, "album") : "No albums yet",
    film: ytId(c.filmUrl) ? c.filmTitle || "One film" : "No film yet", stories: (c.stories ?? []).length ? n(c.stories!.length, "story", "stories") : "No stories yet",
    packages: (c.offers ?? []).filter(o => !o.hidden && o.name).slice(0, 2).map(o => o.name).join(", ") || "Your price list", reviews: c.reviews.length ? n(c.reviews.length, "review") : "No reviews yet", booking: "Requests go to your Leads",
  };
  const link = (text: string, label: string, tab: Tab, group?: string) => <div className="px-4 pb-1"><p className="we-help">{text}</p><button type="button" onClick={() => goTab(tab, group)} className="we-btn plain sm mt-3">{label}<ArrowRight className="w-4 h-4" aria-hidden /></button></div>;
  const body: Record<string, () => React.ReactNode> = {
    first: () => <>
      <div className="px-4 pb-2"><Pick2 label="First screen" value={view} onPick={onView} options={[["words", "Words"], ["photos", "Photos"]]} /></div>
      {view === "words" ? <FirstWords c={c} set={set} setMany={setMany} /> : photos}
    </>,
    marquee: () => <Field label="Words" hint="The events you cover, with a comma between them. Visitors also choose from these in the booking form."
      action={<AutofillText field="home.events" value={c.events.join(", ")} onFill={v => set("events", v.split(",").map(s => s.trim()).filter(Boolean).slice(0, 50))} />}>
      {id => <input id={id} key={c.events.join(",")} className={inputCls} defaultValue={c.events.join(", ")} onBlur={e => { const l = e.target.value.split(",").map(s => s.trim().slice(0, 24)).filter(Boolean).slice(0, 50); if (l.join() !== c.events.join()) set("events", l); }} />}
    </Field>,
    about: () => link("Home shows the title, text and photo of your About page.", "Edit the About page", "about"),
    albums: () => link("Home shows your first eight albums, in the order of your Albums page.", "Edit albums", "albums"),
    film: () => link("Home shows your main film, big. The others are on the Films page.", "Edit films", "films"),
    stories: () => link("Home shows your first four stories.", "Edit stories", "stories"),
    packages: () => link("Home shows the first two packages of your Packages page.", "Edit packages", "packages"),
    reviews: () => link("Home shows your reviews one after another.", "Edit reviews", "more"),
    booking: () => link("Always the last part of Home. Requests from it arrive in your Leads.", "Change its words", "words"),
  };
  const row = (k: string, i: number | null) => {
    const on = !hide.includes(k) || k === "about", isOpen = open === k, can = i !== null && k !== "about";
    return (
      <div key={k} data-part={k} data-row={i !== null ? "" : undefined} style={i !== null ? drag.style(i) : undefined} className={cn("relative", i !== null && drag.lifted === i && "z-[5]")}>
        <div className={cn("we-row", isOpen && "on", i !== null && drag.lifted === i && "lift")}>
          {i === null ? <span className="w-7 h-10 inline-flex items-center justify-center text-[#8A8599] flex-none" title="Always here"><Lock className="w-[15px] h-[15px]" aria-hidden /></span>
            : <button {...drag.grip(i, PARTS[k])}><GripVertical className="w-[18px] h-[18px]" aria-hidden /></button>}
          <button type="button" className="we-open" aria-expanded={isOpen} onClick={() => onOpen(isOpen ? null : k)}>
            <span className="min-w-0 flex-1 grid gap-px"><span className={cn("we-name truncate", !on && "!text-[#6B6680]")}>{PARTS[k]}</span><span className="we-help truncate">{on ? sum[k] : "Hidden on Home"}</span></span>
          </button>
          {can && <button type="button" role="switch" className="we-sw" aria-checked={on} aria-label={`Show ${PARTS[k]} on Home`} onClick={() => set("hide", on ? [...hide, k] : hide.filter(x => x !== k))} />}
          <button type="button" tabIndex={-1} aria-hidden="true" onClick={() => onOpen(isOpen ? null : k)} className="w-7 h-10 inline-flex items-center justify-center text-[#6B6680] flex-none"><ChevronRight className={cn("w-[18px] h-[18px] transition-transform", isOpen && "rotate-90")} /></button>
        </div>
        {isOpen && <div className="px-2 max-lg:px-1 pt-4 pb-6 border-b border-[#EEEBF4]">
          {mono && !MONO_HAS.has(k) && <Warn className="mx-4 mb-4">The Gallery White look does not show this part on Home.</Warn>}
          {body[k]()}
        </div>}
      </div>
    );
  };
  return (
    <div ref={root}>
      {row("first", null)}
      <div ref={drag.box}>{order.map((k, i) => row(k, i))}</div>
      {row("booking", null)}
    </div>
  );
}

/** The four texts of the first screen, with one button that fills them together. */
function FirstWords({ c, set, setMany }: { c: SiteContent; set: <K extends keyof SiteContent>(k: K, v: SiteContent[K]) => void; setMany: (p: Partial<SiteContent>) => void }) {
  const ctx = { events: c.events };
  const script = useAutofill("home.script", ctx).texts, headline = useAutofill("home.headline", ctx).texts, kicker = useAutofill("home.kicker", ctx).texts, intro = useAutofill("home.intro", ctx).texts;
  const fill = () => {
    const pick = (l: string[], now: string) => nextOf(l, t => t.trim() === (now ?? "").trim());
    const p: Partial<SiteContent> = {}, a = pick(script, c.script), b = pick(headline, c.headline), d = pick(kicker, c.kicker), e = pick(intro, c.intro);
    if (a !== null) p.script = a; if (b !== null) p.headline = b; if (d !== null) p.kicker = d; if (e !== null) p.intro = e;
    if (Object.keys(p).length) setMany(p);
  };
  const count = (v: string, max: number) => <span className="we-cap tabular-nums">{v.length} / {max}</span>;
  return (
    <>
      <Field label="Small handwritten line" action={count(c.script, 40)}>{id => <input id={id} className={inputCls} value={c.script} maxLength={40} onChange={e => set("script", e.target.value)} />}</Field>
      <Field label="Big headline" hint="Two or three words look best." action={count(c.headline, 60)}>{id => <input id={id} className={inputCls} value={c.headline} maxLength={60} onChange={e => set("headline", e.target.value)} />}</Field>
      <Field label="Line under the headline" action={count(c.kicker, 80)}>{id => <input id={id} className={inputCls} value={c.kicker} maxLength={80} placeholder="Photography and films, your city" onChange={e => set("kicker", e.target.value)} />}</Field>
      <Field label="Short introduction" action={count(c.intro, 300)}>{id => <textarea id={id} className={areaCls} value={c.intro} maxLength={300} onChange={e => set("intro", e.target.value)} />}</Field>
      {(headline.length > 0 || script.length > 0) && <div className="px-4 pt-1"><AutofillButton onClick={fill} label="Autofill these words" /></div>}
    </>
  );
}

