"use client";
/** Website → Design → Layout (Faisal 23-DEC-2026): ready layouts for the first screen, the top, the albums and the bottom, and how much moves. */
import { cn } from "@/lib/utils";
import { ALBUM_GRIDS, FOOTERS, HEADERS, HEROES, MOTIONS, SIDES, layoutOf, lookLayout, type SiteStyle } from "@/lib/site-style";
import { Seg } from "./brand-tab";
import { Sec, Cols } from "./ed-kit";

type Key = "hero" | "logo" | "albums" | "foot";
const P = "photo", D = "var(--tx-17151F, #2B2740)", L = "#A9A6B4";
const box = (x: number, y: number, w: number, h: number, fill = P) => <rect key={`${x}.${y}`} x={x} y={y} width={w} height={h} rx="1.5" {...(fill === P ? { fill: "var(--tx-5B3FD0, #7D5CEF)", fillOpacity: 0.36 } : { fill })} />;
/** Small drawings of the layouts, 100 × 60: coloured = photo, dark = name or title, grey = text. */
const DRAW: Record<string, React.ReactNode> = {
  "hero.frame": [box(6, 11, 52, 38), box(64, 21, 28, 6, D), box(64, 31, 20, 3, L), box(64, 37, 12, 5, D)],
  "hero.full": [box(0, 0, 100, 60), box(8, 36, 44, 7, D), box(8, 47, 26, 3, "#FFFFFF")],
  "hero.split": [box(50, 0, 50, 60), box(8, 20, 30, 7, D), box(8, 31, 22, 3, L), box(8, 38, 12, 5, D)],
  "hero.mid": [box(29, 7, 42, 7, D), box(37, 17, 26, 3, L), box(8, 25, 84, 35)],
  "hero.slides": [box(0, 0, 100, 42), box(8, 47, 40, 6, D), <path key="a" d="M8 18l-3 3 3 3M92 18l3 3-3 3" stroke="#FFFFFF" strokeWidth="1.5" fill="none" />],
  "logo.center": [box(6, 28, 9, 3, L), box(18, 28, 9, 3, L), box(38, 25, 24, 9, D), box(70, 28, 9, 3, L), box(83, 26, 12, 7, P)],
  "logo.left": [box(6, 25, 24, 9, D), box(48, 28, 9, 3, L), box(60, 28, 9, 3, L), box(72, 28, 9, 3, L), box(84, 26, 11, 7, P)],
  "logo.stack": [box(36, 14, 28, 11, D), box(22, 36, 9, 3, L), box(35, 36, 9, 3, L), box(48, 36, 9, 3, L), box(62, 34, 14, 7, P)],
  "logo.min": [box(6, 26, 11, 2, D), box(6, 31, 11, 2, D), box(38, 25, 24, 9, D), box(83, 26, 12, 7, P)],
  "albums.cards": [5, 28, 51, 74].map(x => box(x, 12, 21, 36)),
  "albums.grid": [box(5, 5, 44, 23), box(51, 5, 44, 23), box(5, 31, 44, 23), box(51, 31, 44, 23)],
  "albums.mix": [box(5, 5, 44, 50), box(51, 5, 21, 24), box(74, 5, 21, 24), box(51, 31, 44, 24)],
  "albums.mosaic": [box(5, 5, 44, 46), box(51, 5, 21, 20), box(74, 5, 21, 20), box(51, 31, 21, 20), box(74, 31, 21, 20), box(5, 53, 16, 2, L), box(51, 53, 12, 2, L), box(74, 53, 12, 2, L)],
  "foot.cols": [box(0, 12, 100, 48, D), box(38, 18, 24, 5, "#FFFFFF"), box(8, 34, 22, 6, P), box(42, 34, 14, 3, L), box(42, 40, 12, 3, L), box(72, 34, 14, 3, L), box(72, 40, 12, 3, L)],
  "foot.center": [box(0, 12, 100, 48, D), box(38, 18, 24, 5, "#FFFFFF"), box(34, 32, 32, 6, P), box(30, 43, 40, 3, L), box(42, 50, 16, 3, L)],
  "foot.slim": [box(0, 40, 100, 20, D), box(7, 46, 20, 6, P), box(37, 48, 26, 3, L), box(78, 47, 4, 4, L), box(85, 47, 4, 4, L)],
  "foot.plain": [box(7, 44, 24, 3, D), box(7, 50, 18, 2, L), box(62, 44, 9, 2, L), box(74, 44, 9, 2, L), box(86, 44, 9, 2, L)],
};
/** The other way round, where it is not simply the mirror picture. */
const TURNED: Record<string, React.ReactNode> = {
  "hero.mid": [box(8, 0, 84, 35), box(29, 41, 42, 7, D), box(37, 52, 26, 3, L)],
  "logo.left": [box(6, 28, 9, 3, L), box(18, 28, 9, 3, L), box(30, 28, 9, 3, L), box(42, 26, 11, 7, P), box(70, 25, 24, 9, D)],
};
const drawn = (id: string, turned: boolean) => !turned ? DRAW[id] : TURNED[id] ?? <g transform="translate(100) scale(-1 1)">{DRAW[id]}</g>;
/** Layouts only Gallery White has by itself. */
const OWN: Record<string, string> = { slides: "Slideshow, words below", mosaic: "Mosaic, names below", plain: "One plain line" };

export function LayoutTab({ theme, style, styled, onChange }: { theme: string; style?: SiteStyle; /** Part of the plan */ styled: boolean; onChange: (s: SiteStyle, key: string) => void }) {
  const s = style ?? {}, now = layoutOf(theme, styled ? s : undefined), look = lookLayout(theme);
  const put = (k: keyof SiteStyle, v: string, own: string) => { const next = { ...s, [k]: v }; if (v === own) delete next[k]; onChange(next, `layout.${k}.${v}`); };
  const pick = (k: Key, label: string, list: readonly (readonly [string, string])[]) => {
    const at = k === "logo" ? "head" : k, own = look[at], cur = now[at];
    const all = list.some(([id]) => id === own) ? list : [[own, OWN[own]] as const, ...list];
    const two = SIDES[`${at}.${cur}`], turned = now.flip[at], side = two && (turned ? 1 - two.usual : two.usual);
    const turn = (v: number) => { const f = `${k}Flip` as const, next = { ...s, [f]: cur }; if (v === two.usual) delete next[f]; onChange(next, `layout.${f}`); };
    return (<>
      <div className="p-3 grid grid-cols-2 @[560px]:grid-cols-4 @[820px]:grid-cols-2 gap-2" role="radiogroup" aria-label={label}>
        {all.map(([id, n]) => (
          <button key={id} type="button" role="radio" aria-checked={cur === id} onClick={() => { if (cur !== id) put(k, id, own); }}
            className={cn("rounded-[14px] border-2 p-2 text-left min-w-0 transition-colors flex flex-col justify-start", cur === id ? "border-[#7D5CEF] bg-[#F5F3FA]" : "border-[#ECE9F2] hover:border-[#C9C1DE]")}>
            <svg viewBox="0 0 100 60" className="block w-full rounded-[8px] bg-[#F6F4FB] border border-[#ECE9F2]" aria-hidden="true">{drawn(`${k}.${id}`, cur === id && turned)}</svg>
            <span className="block text-[13px] font-semibold text-[#17151F] mt-1.5 leading-snug">{n}</span>
            {id === own && <span className="block text-[12px] text-[#5F5A72]">The look&apos;s own</span>}
          </button>
        ))}
      </div>
      {two && (
        <div className="mx-3 mb-3 rounded-[14px] bg-[#F9F8FC] border border-[#ECE9F2] pl-4 pr-2 py-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
          <span className="min-w-0">
            <span className="block text-[14px] font-semibold text-[#17151F]">{two.what}</span>
            {!two.phone && at !== "head" && <span className="block text-[12px] text-[#5F5A72]">On computers. Phones stay the same.</span>}
          </span>
          <Seg label={`${label}: ${two.what}`} value={String(side)} options={two.sides.map((n, i) => [String(i), n] as [string, string])} onPick={v => turn(Number(v))} />
        </div>
      )}
    </>);
  };
  return (
    <div>
      {!styled && <p className="mb-5 rounded-[16px] px-4 py-3 text-[13px] text-[#7A5410] bg-[#FFF8EA]">Your own layouts are not part of your plan. <a href="/billing" className="font-semibold underline">See Plan &amp; billing</a></p>}
      <fieldset disabled={!styled} className={cn("contents", !styled && "[&_button]:opacity-50")}>
        <Cols left={<>
          <Sec title="First screen" help="What a visitor sees first.">{pick("hero", "First screen", HEROES)}</Sec>
          <Sec title="Albums">{pick("albums", "Albums", ALBUM_GRIDS)}</Sec>
        </>} right={<>
          <Sec title="Top of the website" help="On computers. Phones always show your name with a menu button.">{pick("logo", "Top of the website", HEADERS)}</Sec>
          <Sec title="Bottom of the page">{pick("foot", "Bottom of the page", FOOTERS)}</Sec>
          <Sec title="Movement" help="How much moves by itself. Visitors who switched movement off on their phone or computer always see none.">
            <div className="px-4 py-3.5 flex flex-wrap items-center gap-x-4 gap-y-2">
              <Seg label="Movement" value={s.motion ?? ""} options={MOTIONS.map(([v, n]) => [v as string, n as string])} onPick={v => put("motion", v, "")} />
              <p className="flex-1 basis-[190px] text-[13px] text-[#5F5A72]">{s.motion === "none" ? "Everything stands still. Photos change only when pressed." : s.motion === "soft" ? "Parts fade in calmly, and words and photos pass by slowly. Nothing turns or shines." : "The opening, sliding words and photos, as the look was made."}</p>
            </div>
          </Sec>
        </>} />
      </fieldset>
    </div>
  );
}
