"use client";
/**
 * Website → Settings → Google & sharing. What Google shows for each page, the picture a shared link shows
 * (WhatsApp, Facebook, Messenger), the Search Console code and the switch to keep the site out of search.
 * Empty boxes mean "automatic": the preview shows what visitors will get. Goes live with Publish, like the rest.
 */
import { Hint } from "@/components/ui/hint";
import { AutofillPair, AutofillText } from "@/lib/site-autofill";
import { useState } from "react";
import { ChevronDown, Copy, ExternalLink, ImagePlus, X } from "lucide-react";
import { Field, SwitchRow, inputCls } from "@/components/ui/form-kit";
import { Sec, Warn } from "./ed-kit";
import { copyText } from "@/components/feedback";
import { cn } from "@/lib/utils";
import type { Tab } from "./tabs";
import type { SiteContent, SiteData } from "@/components/site/site-view";
import { DESC_FIT, EMPTY_SEO, SEO_PAGES, TITLE_FIT, albumName, albumSeo, autoSeo, photoAlt, shareId, townOf, type SiteSeo } from "@/lib/site-seo";

type Photo = { id: string; url: string; thumbUrl?: string | null; blur: string };

/** The same reading as the server: a code that can't be read would be left out without a word. */
const codeHint = (v: string) => {
  if (!v.trim()) return undefined;
  const code = (/content\s*=\s*["']([^"']+)["']/i.exec(v)?.[1] ?? v).trim();
  return /^[A-Za-z0-9_\-=.]{6,100}$/.test(code) ? <span className="text-[#187A42]">Found: <b className="font-mono break-all">{code}</b></span>
    : <span className="text-[#C2304F]">No code found here. Copy the HTML tag again.</span>;
};

function Count({ n, fit }: { n: number; fit: number }) {
  return <span className={cn("tabular-nums", n > fit ? "text-[#B45309]" : "text-[#6B6680]")}>{n}/{fit}{n > fit ? " · Google may cut the end" : ""}</span>;
}

/** Roughly how a Google result looks: address, blue title, grey text. */
function GoogleCard({ url, name, title, description }: { url: string; name: string; title: string; description: string }) {
  const host = url.replace(/^https?:\/\//, "");
  return (
    <div className="rounded-[14px] border border-[#E6E2EF] bg-white p-3.5 font-[Arial,sans-serif]">
      <div className="flex items-center gap-2.5">
        <span className="w-7 h-7 rounded-full bg-[#F1EEF8] text-[#5B3FD0] text-xs font-bold flex items-center justify-center flex-shrink-0" aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>
        <div className="min-w-0 leading-tight">
          <p className="text-[14px] text-[#202124] truncate">{name}</p>
          <p className="text-[12px] text-[#4D5156] truncate">{host}</p>
        </div>
      </div>
      <p className="mt-2 text-[19px] leading-snug text-[#1A4FA3] line-clamp-1">{title}</p>
      <p className="mt-0.5 text-[14px] leading-[1.5] text-[#4D5156] line-clamp-2">{description}</p>
    </div>
  );
}

/** Roughly how a shared link looks in WhatsApp / Facebook: picture, address, title, text. */
function ShareCard({ photo, url, title, description }: { photo?: Photo; url: string; title: string; description: string }) {
  return (
    <div className="rounded-[14px] border border-[#E6E2EF] bg-[#F7F5FB] overflow-hidden max-w-[420px] lg:max-w-none">
      <div className="aspect-[1.91/1] bg-[#ECE9F3] flex items-center justify-center text-[#6B6680]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {photo ? <img src={photo.thumbUrl || photo.url} alt="" className="w-full h-full object-cover" style={{ backgroundImage: `url(${photo.blur})`, backgroundSize: "cover" }} /> : <span className="text-sm">No picture</span>}
      </div>
      <div className="px-3.5 py-2.5">
        <p className="text-[12px] text-[#6B6680] truncate">{url.replace(/^https?:\/\//, "")}</p>
        <p className="text-[15px] font-semibold text-[#17151F] line-clamp-1">{title}</p>
        <p className="text-[13px] text-[#4A4658] line-clamp-2">{description}</p>
      </div>
    </div>
  );
}

/** Beside the settings: how the website looks in Google and as a shared link. */
export function SeoPreview({ content, studio, url, photo }: { content: SiteContent; studio: SiteData["studio"]; url: string; photo: (id: string | null | undefined) => Photo | undefined }) {
  const name = content.brand?.name?.text || studio.name, seo = { ...EMPTY_SEO, ...(content.seo ?? {}) };
  const auto = autoSeo({ content, studio: { ...studio, name }, slug: "", photos: {}, packages: [] } as unknown as SiteData, "home");
  const title = seo.title || auto.title, description = seo.description || auto.description;
  return (
    <div className="mx-auto max-w-[560px] grid gap-8 py-3 px-1">
      <section><p className="we-help mb-2.5">In Google</p>{seo.hidden ? <Warn>Google is asked not to list your website, so it does not show up in search.</Warn> : <GoogleCard url={url} name={name} title={title} description={description} />}</section>
      <section><p className="we-help mb-2.5">In a WhatsApp or Facebook message</p><ShareCard photo={photo(shareId(content, id => !!photo(id)))} url={url} title={title} description={description} /></section>
    </div>
  );
}

export function SeoTab({ content, studio, url, allowed, photo, onChange, onChoosePicture, onOpen }: {
  /** With the city Google gets (the website's own, else from the studio's settings) */
  content: SiteContent; onOpen: (t: Tab, part?: string) => void; studio: SiteData["studio"];
  /** The website's address (own domain when it works) */
  url: string;
  /** Own titles, picture and codes are part of the plan */
  allowed: boolean;
  photo: (id: string | null | undefined) => Photo | undefined;
  onChange: (seo: SiteSeo) => void;
  onChoosePicture: () => void;
}) {
  const seo: SiteSeo = { ...EMPTY_SEO, ...(content.seo ?? {}) };
  const put = (patch: Partial<SiteSeo>) => onChange({ ...seo, ...patch });
  /** Visitors and Google get the name chosen for the website (Design → Logo & name). */
  const name = content.brand?.name?.text || studio.name;
  const fake = { content, studio: { ...studio, name }, slug: "", photos: {}, packages: [] } as unknown as SiteData;
  const auto = autoSeo(fake, "home");
  const title = seo.title || auto.title, description = seo.description || auto.description;
  const pic = photo(shareId(content, id => !!photo(id)));
  const [open, setOpen] = useState<string | null>(null);
  const town = townOf(content), albums = content.albums.filter(a => a.photos.length && a.title.trim());
  const placed = albums.filter(a => a.place?.trim()).length, told = albums.filter(a => a.text?.trim()).length, first = albums.find(a => a.place?.trim()) ?? albums[0];
  const sitemap = `${url}/sitemap.xml`;
  const copy = (t: string, what: string) => { void copyText(t, what); };

  return (
    <>
      {!allowed && (
        <Warn className="mx-6 max-lg:mx-5 mt-5">Your own Google titles, share picture and Search Console code are not part of your plan. Google still gets good automatic titles. <a href="/billing" className="font-semibold underline">See Plan &amp; billing</a></Warn>
      )}
      {!town && <Warn className="mx-6 max-lg:mx-5 mt-5">Google does not know which city you work in. <button type="button" onClick={() => onOpen("contact", "towns")} className="font-semibold underline">Write your city</button></Warn>}
      <fieldset disabled={!allowed} className="contents">
        <Sec title="How Google shows your website" help="Empty boxes are filled in for you from your Home page. Changes go live when you publish.">
          <div className="px-4 py-3.5 lg:hidden"><GoogleCard url={url} name={name} title={title} description={description} /></div>
          <Field label="Title" hint={<Count n={title.length} fit={TITLE_FIT} />} action={<AutofillText field="seo.title" value={seo.title} onFill={v => put({ title: v })} ctx={{ events: content.events, city: content.city }} />}>
            {id => <input id={id} className={inputCls} value={seo.title} maxLength={70} placeholder={auto.title} onChange={e => put({ title: e.target.value })} />}
          </Field>
          <Field label="Description" action={<AutofillText field="seo.description" value={seo.description} onFill={v => put({ description: v })} ctx={{ events: content.events, city: content.city }} />} hint={<><Count n={description.length} fit={DESC_FIT} /> · Say what you shoot and where, e.g. &ldquo;Wedding photography and films in Feni and Chattogram.&rdquo;</>}>
            {id => <textarea id={id} rows={3} className={cn(inputCls, "h-auto py-2.5 resize-none")} value={seo.description} maxLength={170} placeholder={auto.description} onChange={e => put({ description: e.target.value })} />}
          </Field>
        </Sec>

        <Sec title="When someone shares your link" help={<>WhatsApp, Facebook and Messenger show this picture with the title.<Hint text="A wide photo works best." /></>}>
          <div className="px-4 py-3.5 flex flex-col sm:flex-row gap-4 sm:items-start">
            <div className="relative w-[112px] flex-shrink-0">
              <button type="button" onClick={onChoosePicture} aria-label={seo.image ? "Change share picture" : "Choose share picture"}
                className="w-[112px] h-[112px] rounded-[14px] overflow-hidden bg-[#F5F3FA] border border-dashed border-[#C9C3DA] hover:border-[#7D5CEF] flex items-center justify-center text-[#6B6680] transition-colors">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {photo(seo.image) ? <img src={photo(seo.image)!.thumbUrl || photo(seo.image)!.url} alt="" className="w-full h-full object-cover" /> : <ImagePlus className="w-6 h-6" />}
              </button>
              {seo.image && <button type="button" onClick={() => put({ image: null })} aria-label="Remove share picture" className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-[#17151F] text-white flex items-center justify-center"><X className="w-3.5 h-3.5" /></button>}
              <p className="text-xs text-[#6B6680] mt-1.5 text-center">{seo.image ? "Share picture" : "Main photo is used"}</p>
            </div>
            <div className="flex-1 min-w-0 lg:hidden"><ShareCard photo={pic} url={url} title={title} description={description} /></div>
          </div>
        </Sec>

        <Sec title="Each page (optional)" help={<>Every page already gets its own title.<Hint text="Write your own only where you want different words." /></>}>
          {SEO_PAGES.map(([key, name]) => {
            const own = seo.pages[key] ?? { title: "", description: "" };
            const a = autoSeo(fake, key);
            const mine = !!(own.title || own.description);
            const setPage = (p: Partial<typeof own>) => {
              const next = { ...own, ...p };
              const pages = { ...seo.pages };
              if (next.title || next.description) pages[key] = next; else delete pages[key];
              put({ pages });
            };
            return (
              <div key={key}>
                <button type="button" onClick={() => setOpen(open === key ? null : key)} aria-expanded={open === key}
                  className="w-full flex items-center gap-3 px-4 py-3.5 text-left hover:bg-[#FAF9FD]">
                  <span className="flex-1 min-w-0">
                    <span className="block text-[15px] font-medium text-[#17151F]">{name}</span>
                    <span className="block text-[13px] text-[#6B6680] truncate">{own.title || a.title}</span>
                  </span>
                  <span className={cn("text-[12px] font-semibold px-2 py-0.5 rounded-full", mine ? "bg-[#EAF7EF] text-[#187A42]" : "bg-[#F1EEF8] text-[#6B6680]")}>{mine ? "Your words" : "Automatic"}</span>
                  <ChevronDown className={cn("w-4 h-4 text-[#6B6680] transition-transform", open === key && "rotate-180")} aria-hidden="true" />
                </button>
                {open === key && (
                  <div className="px-4 pb-4 space-y-3">
                    <div className="flex justify-end"><AutofillPair field={`seo.page.${key}`} value={{ a: own.title, b: own.description }} ctx={{ events: content.events, city: content.city }}
                      onFill={v => setPage({ title: v.a, description: v.b })} /></div>
                    <label className="block">
                      <span className="text-[13px] font-semibold text-[#4A4658]">Title</span>
                      <input className={cn(inputCls, "mt-1")} value={own.title} maxLength={70} placeholder={a.title} onChange={e => setPage({ title: e.target.value })} />
                    </label>
                    <label className="block">
                      <span className="text-[13px] font-semibold text-[#4A4658]">Description</span>
                      <textarea rows={2} className={cn(inputCls, "mt-1 h-auto py-2.5 resize-none")} value={own.description} maxLength={170} placeholder={a.description} onChange={e => setPage({ description: e.target.value })} />
                    </label>
                  </div>
                )}
              </div>
            );
          })}
        </Sec>

        <Sec title="Google Search Console" help={<>Free from Google: shows how many people find you in search.<Hint text="It tells Google about your website, so it shows up in search sooner, and shows which words people searched for." /></>}>
          <ol className="px-4 py-3.5 space-y-2 text-[14px] text-[#2D2A38]">
            <li className="flex gap-2.5"><span className="w-6 h-6 rounded-full bg-[#F1EEF8] text-[#5B3FD0] text-xs font-bold flex items-center justify-center flex-shrink-0">1</span>
              <span>Open <a href="https://search.google.com/search-console" target="_blank" rel="noopener noreferrer" className="text-[#5B3FD0] font-semibold inline-flex items-center gap-0.5">Search Console<ExternalLink className="w-3.5 h-3.5" /></a> and sign in with Google.</span></li>
            <li className="flex gap-2.5"><span className="w-6 h-6 rounded-full bg-[#F1EEF8] text-[#5B3FD0] text-xs font-bold flex items-center justify-center flex-shrink-0">2</span>
              <span>Choose <b>URL prefix</b> and type <b className="break-all">{url}</b></span></li>
            <li className="flex gap-2.5"><span className="w-6 h-6 rounded-full bg-[#F1EEF8] text-[#5B3FD0] text-xs font-bold flex items-center justify-center flex-shrink-0">3</span>
              <span>Under <b>HTML tag</b>, copy the code, paste it below and <b>Publish</b>. Then press <b>Verify</b> in Search Console.</span></li>
            <li className="flex gap-2.5"><span className="w-6 h-6 rounded-full bg-[#F1EEF8] text-[#5B3FD0] text-xs font-bold flex items-center justify-center flex-shrink-0">4</span>
              <span>In <b>Sitemaps</b>, add <b>sitemap.xml</b> and press Submit.</span></li>
          </ol>
          <Field label="Google code" hint={codeHint(seo.google) ?? "Paste the whole tag or just the code — both work."}>
            {id => <input id={id} className={inputCls} value={seo.google} maxLength={400} autoCapitalize="none" spellCheck={false} placeholder='<meta name="google-site-verification" content="…" />' onChange={e => put({ google: e.target.value })} />}
          </Field>
          <Field label="Bing code (optional)" hint={codeHint(seo.bing)}>
            {id => <input id={id} className={inputCls} value={seo.bing} maxLength={400} autoCapitalize="none" spellCheck={false} placeholder='<meta name="msvalidate.01" content="…" />' onChange={e => put({ bing: e.target.value })} />}
          </Field>
          <div className="px-4 py-3.5 flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <p className="text-[15px] font-medium text-[#17151F]">Sitemap</p>
              <p className="text-[13px] text-[#6B6680] break-all">{sitemap}</p>
            </div>
            <button type="button" onClick={() => copy(sitemap, "Sitemap link")} className="h-10 px-3.5 rounded-[12px] bg-[#F5F3FA] hover:bg-[#EEEBF4] text-sm font-semibold inline-flex items-center gap-1.5"><Copy className="w-4 h-4" />Copy</button>
          </div>
        </Sec>
      </fieldset>

      <Sec title="Your photos in Google" help="Every photo gets its description by itself, and Google gets a list of all of them.">
        {!first ? <p className="px-4 py-3.5 we-help">Add an album first. Its photos show here.</p> : (
          <>
            <div className="px-4 py-3.5 grid gap-3">
              <div><p className="text-[13px] font-semibold text-[#4A4658]">A photo&apos;s description</p><p className="text-[14px] text-[#17151F] mt-0.5">{photoAlt(albumName(first), name, 1, content.lang)}</p></div>
              <div><p className="text-[13px] font-semibold text-[#4A4658]">An album&apos;s title</p><p className="text-[14px] text-[#17151F] mt-0.5">{albumSeo(fake, first).title}</p></div>
            </div>
            {([["With a place", placed], ["With a few words", told]] as const).map(([what, n]) => (
              <div key={what} className="px-4 min-h-[56px] py-2.5 flex items-center gap-3">
                <span className="flex-1 min-w-0"><span className="block text-[15px] font-medium text-[#17151F]">{what}</span><span className="block text-[13px] text-[#6B6680] tabular-nums">{n} of {albums.length} album{albums.length === 1 ? "" : "s"}</span></span>
                {n < albums.length && <button type="button" onClick={() => onOpen("albums")} className="we-btn plain sm">Open albums</button>}
              </div>
            ))}
          </>
        )}
      </Sec>

      <Sec title="Search engines">
        <SwitchRow label="Show my website in Google" hint={seo.hidden ? "Off: Google and other search engines are asked not to list it. People with the link can still open it." : "On: anyone can find it in search."}
          on={!seo.hidden} onChange={v => put({ hidden: !v })} />
      </Sec>
    </>
  );
}
