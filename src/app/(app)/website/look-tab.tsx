"use client";
/**
 * Website → Design → Look (Faisal 23-DEC-2026): the eight looks as pictures of the studio's own Home page, a mix made by
 * the app, and the designs the studio kept.
 */
import { useState } from "react";
import { BookmarkPlus, Check, Loader2, Palette, RotateCcw, Shuffle, Sparkles, Trash2 } from "lucide-react";
import { API_URL as API, apiFetch } from "@/lib/api";
import { askConfirm, notify } from "@/components/feedback";
import { cn } from "@/lib/utils";
import { fontsHref, ownFontCss, type OwnFont } from "@/lib/site-fonts";
import { randomStyle, type SiteStyle } from "@/lib/site-style";
import type { SiteFonts } from "@/lib/site-type";
import { Sec, TabIntro } from "./ed-kit";
import { cardFonts, LookCard, type CardStudio } from "./look-card";

export type SavedDesign = { id: string; name: string; theme: string; style: SiteStyle; fonts: SiteFonts; at: string };
export type Design = { theme: string; style?: SiteStyle; fonts?: SiteFonts };
export const LOOKS: { id: string; name: string; note: string }[] = [
  /** New websites start with this one (Faisal 23-NOV-2026). */
  { id: "gold", name: "Classic Gold", note: "Emerald and gold" },
  { id: "heritage", name: "Heritage Red", note: "Bridal red, sari border" },
  { id: "holud", name: "Holud Bright", note: "Marigold, round, playful" },
  { id: "signature", name: "Signature", note: "Peach and gold, decorative" },
  { id: "editorial", name: "Editorial White", note: "Clean black and white" },
  { id: "cream", name: "Soft Cream", note: "Sage green, round arches" },
  { id: "dark", name: "Cinematic Dark", note: "Navy and champagne" },
  { id: "mono", name: "Gallery White", note: "Full-screen photos, plain type" },
];
const MAX = 12;
/** Same design? Order of the parts does not matter, and an empty part is no part. */
const print = (d: Design) => {
  const flat = (o: unknown): unknown => (o && typeof o === "object" ? Object.entries(o).filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => [k, flat(v)]).filter(([, v]) => !(Array.isArray(v) && !v.length)).sort(([a], [b]) => (String(a) < String(b) ? -1 : 1)) : o);
  return JSON.stringify([d.theme, flat(d.style ?? {}), flat(d.fonts ?? {})]);
};
const card = (on: boolean) => cn("flex flex-col justify-start text-left rounded-[16px] p-2 border-2 transition-colors min-w-0 w-full", on ? "border-[#7D5CEF] bg-[#F5F3FA]" : "border-transparent hover:bg-[#F5F3FA]");
const GRID = "p-3 grid grid-cols-2 @[640px]:grid-cols-3 @[1000px]:grid-cols-4 gap-2";

export function LookTab({ now, studio, own, styled, designs, onDesign, onDesigns }: {
  now: Design; studio: CardStudio; own: OwnFont[]; /** Fonts and colours are in the plan */ styled: boolean; designs: SavedDesign[];
  onDesign: (d: Design, key: string) => void; onDesigns: (l: SavedDesign[]) => void;
}) {
  const [name, setName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Kept through a change of look: the size of the logo belongs to the logo. */
  const keep: SiteStyle = now.style?.logoSize ? { logoSize: now.style.logoSize } : {};
  const mine = print(now), changed = mine !== print({ theme: now.theme, style: keep });
  const same = (d: Design) => print({ ...d, style: { ...d.style, ...keep } }) === mine;

  const save = async () => {
    const n = (name ?? "").trim();
    if (!n) return;
    setBusy(true);
    try {
      const res = await apiFetch(`${API}/site/designs`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: n, theme: now.theme, style: now.style ?? {}, fonts: now.fonts ?? {} }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return notify(Array.isArray(d.message) ? d.message[0] : d.message || "The design could not be saved. Try again.", { error: true });
      onDesigns(d.designs); setName(null); notify(`${n} is saved`);
    } catch { notify("The design could not be saved. Check your internet and try again.", { error: true }); }
    finally { setBusy(false); }
  };
  const remove = async (d: SavedDesign) => {
    if (!(await askConfirm({ title: `Remove ${d.name}?`, message: "Only the saved design is removed. Your website stays as it is.", confirmLabel: "Remove", danger: true }))) return;
    const res = await apiFetch(`${API}/site/designs/${d.id}`, { method: "DELETE" }).catch(() => null);
    const r = await res?.json().catch(() => null);
    if (!res?.ok) return notify(r?.message || "The design could not be removed. Try again.", { error: true });
    onDesigns(r.designs); notify("Design removed");
  };

  const href = fontsHref([...LOOKS.map(l => ({ theme: l.id }) as Design), ...designs].flatMap(d => { const f = cardFonts({ ...d, own }); return [{ name: f.title.name, weight: d.fonts?.title?.weight ?? f.kit.weight }, { name: f.line.name }]; }));
  return (
    <div>
      {href && <link rel="stylesheet" href={href} />}
      {own.length > 0 && <style dangerouslySetInnerHTML={{ __html: ownFontCss(own, API) }} />}
      <TabIntro icon={Palette} title="Look" text="Choose a look, then change its layout, colours and fonts in the tabs above." />
      <Sec icon={Palette} tone="violet" where="Every page" title="Looks" help="Each picture is your own Home page. A look brings its own colours, fonts and layout; your words, photos and logo stay. Undo takes you back.">
        <div className={GRID} role="radiogroup" aria-label="Website look">
          {LOOKS.map(l => {
            const on = now.theme === l.id;
            return (
              <button key={l.id} type="button" role="radio" aria-checked={on} onClick={() => { if (!on) onDesign({ theme: l.id, style: keep }, `look.${l.id}`); }} className={card(on)}>
                <LookCard theme={l.id} studio={studio} />
                <span className="flex items-center gap-1.5 text-[13.5px] font-bold text-[#17151F] mt-2 px-0.5">{l.name}{on && <Check className="w-4 h-4 text-[#7D5CEF] flex-shrink-0" aria-hidden />}</span>
                <span className="block text-[12px] text-[#5F5A72] leading-snug px-0.5">{on && changed ? "With your changes" : l.note}</span>
              </button>
            );
          })}
        </div>
        <div className="px-4 py-3.5 flex flex-wrap items-center gap-2">
          <button type="button" disabled={!styled} onClick={() => onDesign({ theme: now.theme, style: randomStyle(now.style) }, `look.mix.${Date.now()}`)} className="h-11 px-4 rounded-[12px] bg-[#17151F] disabled:opacity-40 text-white text-[13.5px] font-semibold inline-flex items-center gap-2"><Shuffle className="w-4 h-4" aria-hidden />Mix one for me</button>
          {changed && <button type="button" onClick={() => onDesign({ theme: now.theme, style: keep }, "look.back")} className="h-11 px-4 rounded-[12px] bg-[#F5F3FA] hover:bg-[#EEEBF4] text-[13.5px] font-semibold text-[#17151F] inline-flex items-center gap-2"><RotateCcw className="w-4 h-4" aria-hidden />Back to the look</button>}
          <p className="flex-1 basis-[200px] text-[12.5px] text-[#5F5A72]">{styled ? "Mixes colours, fonts and layouts that go together. Press again for another." : <>Your own colours, fonts and layouts are not part of your plan. <a href="/billing" className="font-semibold underline">See Plan &amp; billing</a></>}</p>
        </div>
      </Sec>

      <Sec icon={Sparkles} tone="amber" title="My designs" help="Keep a design you like and come back to it any time. Saving or removing one doesn't change your website.">
        {designs.length > 0 && (
          <div className={GRID}>
            {designs.map(d => {
              const on = same(d);
              return (
                <div key={d.id} className="relative min-w-0">
                  <button type="button" aria-pressed={on} onClick={() => { if (!on) onDesign({ theme: d.theme, style: { ...d.style, ...keep }, fonts: d.fonts }, `look.saved.${d.id}`); }} className={card(on)}>
                    <LookCard theme={d.theme} style={styled ? d.style : undefined} fonts={styled ? d.fonts : undefined} own={own} studio={studio} />
                    <span className="block text-[13.5px] font-bold text-[#17151F] mt-2 px-0.5 pr-10 truncate">{d.name}</span>
                    <span className="block text-[12px] text-[#5F5A72] leading-snug px-0.5 pr-10 truncate">{on ? "In use now" : LOOKS.find(l => l.id === d.theme)?.name}</span>
                  </button>
                  <button type="button" onClick={() => void remove(d)} aria-label={`Remove ${d.name}`} className="absolute right-1.5 bottom-1.5 h-10 w-10 rounded-full hover:bg-[#FBE7EC] text-[#B4294A] inline-flex items-center justify-center"><Trash2 className="w-4 h-4" /></button>
                </div>
              );
            })}
          </div>
        )}
        {designs.length >= MAX ? <p className="px-4 py-3.5 text-[13px] text-[#4A4658]">You can keep {MAX} designs. Remove one to save another.</p>
          : name === null ? (
            <div className="px-4 py-3.5"><button type="button" onClick={() => setName("")} className="h-11 px-4 rounded-[12px] bg-[#7D5CEF] hover:bg-[#6143CF] text-white text-[13.5px] font-semibold inline-flex items-center gap-2"><BookmarkPlus className="w-4 h-4" aria-hidden />Save this design</button></div>
          ) : (
            <form className="px-4 py-3.5 flex flex-wrap items-center gap-2" onSubmit={e => { e.preventDefault(); void save(); }}>
              <input autoFocus value={name} maxLength={40} onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === "Escape") { e.stopPropagation(); setName(null); } }} aria-label="Name of the design" placeholder="Name it, for example Winter 2027" className="h-11 px-3.5 rounded-[12px] border border-[#DAD5E4] bg-white text-[14px] text-[#17151F] flex-1 min-w-[200px]" />
              <button type="submit" disabled={busy || !name.trim()} className="h-11 px-4 rounded-[12px] bg-[#7D5CEF] hover:bg-[#6143CF] disabled:opacity-50 text-white text-[13.5px] font-semibold inline-flex items-center gap-2">{busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />}Save</button>
              <button type="button" onClick={() => setName(null)} className="h-11 px-3.5 rounded-[12px] bg-[#F5F3FA] hover:bg-[#EEEBF4] text-[13.5px] font-semibold text-[#17151F]">Cancel</button>
            </form>
          )}
      </Sec>
    </div>
  );
}
