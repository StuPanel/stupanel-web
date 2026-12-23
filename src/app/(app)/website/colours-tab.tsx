"use client";
/** Website → Design → Colours (Faisal 23-DEC-2026): ready sets, each colour by itself with a check that it can be read, buttons and corners. */
import { useState } from "react";
import { AlertTriangle, Droplet, Paintbrush, RotateCcw, Shapes } from "lucide-react";
import { cn } from "@/lib/utils";
import { BUTTONS, COLOUR_SETS, CORNERS, bestOn, coloursOf, contrast, isHex, mix, setOf, type SiteStyle } from "@/lib/site-style";
import { Sec, TabIntro } from "./ed-kit";
import { Cols } from "./split";

type Key = "bg" | "ink" | "accent" | "btn" | "dark";
const KEYS: [Key, string, string][] = [
  ["bg", "Page", "Behind everything"], ["ink", "Text", "Titles and sentences"], ["accent", "Accent", "Small titles, lines and frames"],
  ["btn", "Buttons", "Book us and the other main buttons"], ["dark", "Dark parts", "Phone menu, film part, bottom of the page"],
];
const chip = (on: boolean) => cn("rounded-[14px] border-2 px-3 py-2 text-left transition-colors min-h-[48px] min-w-0", on ? "border-[#7D5CEF] bg-[#F5F3FA]" : "border-[#ECE9F2] hover:border-[#C9C1DE]");

/** The colour as it is written (#A3222F); saved when it is a whole colour. */
function HexBox({ value, label, onPick }: { value: string; label: string; onPick: (v: string) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  const read = (v: string) => { const x = v.trim().replace(/^#?/, "#").toUpperCase(); return /^#[0-9A-F]{3}$/.test(x) ? `#${[...x.slice(1)].map(c => c + c).join("")}` : isHex(x) ? x : null; };
  return (
    <input value={typed ?? value} aria-label={`${label} colour code`} spellCheck={false} maxLength={9} onFocus={e => { setTyped(value); e.target.select(); }}
      onChange={e => { setTyped(e.target.value); const x = read(e.target.value); if (x && e.target.value.replace("#", "").trim().length === 6) onPick(x); }}
      onBlur={() => { const x = typed && read(typed); if (x && x !== value) onPick(x); setTyped(null); }} onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { e.stopPropagation(); setTyped(null); } }}
      className="w-[92px] h-10 px-2.5 rounded-[10px] border border-[#DAD5E4] bg-white text-[13px] font-semibold text-[#17151F] tabular-nums" />
  );
}

export function ColoursTab({ theme, style, styled, onChange }: { theme: string; style?: SiteStyle; /** Part of the plan */ styled: boolean; onChange: (s: SiteStyle, key: string) => void }) {
  const s = style ?? {}, c = coloursOf(theme, styled ? s : undefined), set = setOf(s);
  const now: Record<Key, string> = { bg: c.bg, ink: c.ink, accent: s.accent ? c.ac : c.ac, btn: c.btn, dark: c.dark };
  const put = (patch: Partial<Record<keyof SiteStyle, string | undefined>>, key: string) => { const next = { ...s, ...patch } as SiteStyle; for (const k of Object.keys(patch) as (keyof SiteStyle)[]) if (!next[k]) delete next[k]; onChange(next, `colours.${key}`); };
  const any = KEYS.some(([k]) => s[k]);
  /** The nearest shade of a colour that can be seen on the page. */
  const seen = (hex: string, need: number) => { const to = bestOn(c.bg); for (let p = 0.1; p < 1; p += 0.1) { const x = mix(to, hex, p); if (contrast(x, c.bg) >= need) return x; } return to; };
  const warn: Partial<Record<Key, { text: string; fix: () => void }>> = {};
  if (contrast(c.ink, c.bg) < 4.5) warn.ink = { text: "This text is hard to read on the page.", fix: () => put({ ink: bestOn(c.bg) }, "fix.ink") };
  if (s.accent && contrast(c.ac, c.bg) < 3) warn.accent = { text: "Small titles in this colour are hard to read on the page.", fix: () => put({ accent: seen(c.ac, 3) }, "fix.accent") };
  if ((s.button ?? "solid") === "solid" && contrast(c.btn, c.bg) < 1.5) warn.btn = { text: "This button nearly disappears on the page.", fix: () => put({ btn: seen(c.btn, 3) }, "fix.btn") };

  return (
    <div>
      <TabIntro icon={Droplet} title="Colours" text="Start from a ready set, or choose each colour yourself." />
      {!styled && <p className="mb-5 rounded-[16px] px-4 py-3 text-[13px] text-[#7A5410] bg-[#FFF8EA]">Your own colours are not part of your plan. <a href="/billing" className="font-semibold underline">See Plan &amp; billing</a></p>}
      <fieldset disabled={!styled} className={cn("contents", !styled && "[&_button]:opacity-50")}>
        <Cols left={
          <Sec icon={Droplet} tone="violet" where="Every page" title="Ready sets" help="Colours that go well together. They fit every look."
            right={any ? <button type="button" onClick={() => put({ bg: undefined, ink: undefined, accent: undefined, btn: undefined, dark: undefined }, "off")} className="h-9 px-3 rounded-full text-[13px] font-semibold text-[#5B3FD0] hover:bg-[#F1EEF8] inline-flex items-center gap-1.5 flex-shrink-0"><RotateCcw className="w-3.5 h-3.5" aria-hidden />As the look</button> : undefined}>
            <div className="p-3 grid grid-cols-2 @[430px]:grid-cols-3 @[820px]:grid-cols-2 @[1100px]:grid-cols-3 gap-2" role="radiogroup" aria-label="Ready sets of colours">
              {COLOUR_SETS.map(x => {
                const on = set?.name === x.name;
                return (
                  <button key={x.name} type="button" role="radio" aria-checked={on} onClick={() => { const { name, ...colours } = x; if (!on) put(colours, `set.${name}`); }} className={cn(chip(on), "p-2")}>
                    <span className="flex h-12 rounded-[9px] overflow-hidden border border-[#E4E0EC]" aria-hidden="true"><span className="flex-[2.4] flex items-center justify-center text-[17px] font-semibold" style={{ background: x.bg, color: x.ink, fontFamily: "Georgia,serif" }}>Aa</span>{[...new Set([x.accent, x.btn, x.dark])].map(h => <span key={h} className="flex-1" style={{ background: h }} />)}</span>
                    <span className="block text-[12.5px] font-semibold text-[#17151F] mt-1.5 leading-snug">{x.name}</span>
                  </button>
                );
              })}
            </div>
          </Sec>
        } right={<>
          <Sec icon={Paintbrush} tone="amber" where="Every page" title="Each colour" help="Press a colour to change it, or type its code.">
            {KEYS.map(([k, n, hint]) => (
              <div key={k} className="px-4 py-2.5">
                <div className="flex items-center gap-3">
                  <label className="relative w-11 h-11 rounded-[12px] overflow-hidden border border-[#CFC8DE] cursor-pointer flex-shrink-0 focus-within:ring-2 focus-within:ring-[#7D5CEF] focus-within:ring-offset-2" style={{ background: now[k] }}>
                    <input type="color" value={now[k]} aria-label={`${n} colour`} onChange={e => put({ [k]: e.target.value.toUpperCase() }, k)} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
                  </label>
                  <span className="flex-1 min-w-0"><span className="block text-[14px] font-semibold text-[#17151F]">{n}</span><span className="block text-[12.5px] text-[#5F5A72] leading-snug">{k === "btn" && s.accent && !s.btn ? "Follow the accent until you choose one" : hint}</span></span>
                  <HexBox value={now[k]} label={n} onPick={v => put({ [k]: v }, k)} />
                  <button type="button" onClick={() => put({ [k]: undefined }, `${k}.off`)} disabled={!s[k]} aria-label={`${n}: back to the look's colour`} title="Back to the look's colour" className="w-10 h-10 -mx-1.5 rounded-full hover:bg-[#F1EEF8] text-[#5B3FD0] inline-flex items-center justify-center flex-shrink-0 disabled:invisible"><RotateCcw className="w-4 h-4" aria-hidden /></button>
                </div>
                {warn[k] && <p className="mt-2 text-[13px] text-[#8A5200] flex flex-wrap items-center gap-x-2 gap-y-1" role="status"><AlertTriangle className="w-4 h-4 flex-shrink-0" aria-hidden />{warn[k]!.text}<button type="button" onClick={warn[k]!.fix} className="h-9 px-3 rounded-full bg-[#FFF1D6] hover:bg-[#FFE7BC] font-semibold text-[#6B4200]">Fix it</button></p>}
              </div>
            ))}
          </Sec>
          <Sec icon={Shapes} tone="teal" where="Every page" title="Buttons and corners">
            <div className="px-4 py-3.5">
              <p className="text-[14px] font-semibold text-[#17151F] mb-2">Main buttons</p>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Main buttons">
                {[["", "As the look"] as const, ...BUTTONS].map(([id, n]) => (
                  <button key={id} type="button" role="radio" aria-checked={(s.button ?? "") === id} onClick={() => put({ button: id || undefined }, `button.${id}`)} className={cn(chip((s.button ?? "") === id), "inline-flex items-center gap-2.5")}>
                    {id && <span className="text-[10px] font-semibold tracking-[.16em] px-2.5 py-1.5" aria-hidden="true" style={id === "solid" ? { background: c.btn, color: c.btnt } : id === "outline" ? { boxShadow: `inset 0 0 0 1px ${c.btn}` } : { boxShadow: `inset 0 -2px 0 ${c.btn}`, paddingInline: 2 }}>BOOK</span>}
                    <span className="text-[13px] font-semibold text-[#17151F]">{n}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="px-4 py-3.5">
              <p className="text-[14px] font-semibold text-[#17151F] mb-2">Corners of photos, boxes and buttons</p>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Corners">
                {[["", "As the look"] as const, ...CORNERS].map(([id, n]) => (
                  <button key={id} type="button" role="radio" aria-checked={(s.corners ?? "") === id} onClick={() => put({ corners: id || undefined }, `corners.${id}`)} className={cn(chip((s.corners ?? "") === id), "inline-flex items-center gap-2.5")}>
                    {id && <span className="w-8 h-6 bg-[#7D5CEF] opacity-40" aria-hidden="true" style={{ borderRadius: { square: 0, soft: 4, round: 10 }[id] }} />}
                    <span className="text-[13px] font-semibold text-[#17151F]">{n}</span>
                  </button>
                ))}
              </div>
            </div>
          </Sec>
        </>} />
      </fieldset>
    </div>
  );
}
