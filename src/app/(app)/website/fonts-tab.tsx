"use client";
/**
 * Website → Design → Fonts (Faisal 23-DEC-2026): ready pairs, then a font of its own for titles, small lines, text,
 * and menus and buttons; Bangla letters; and font files the studio uploads (Business plan).
 */
import { useRef, useState } from "react";
import { AlertTriangle, Loader2, RotateCcw, Trash2, Type, Upload, Wand2 } from "lucide-react";
import { API_URL as API, apiFetch } from "@/lib/api";
import { askConfirm, notify } from "@/components/feedback";
import { cn } from "@/lib/utils";
import { SITE_FONT_LIST, banglaPartner, fontByName, fontsHref, isScript, nearWeight, ownFontCss, stackOf, type OwnFont } from "@/lib/site-fonts";
import { FONT_PAIRS, type SiteStyle } from "@/lib/site-style";
import { kitOf, type FontRole, type RoleStyle, type SiteFonts } from "@/lib/site-type";
import { FontPicker, Seg, Slide } from "./brand-tab";
import { Sec, TabIntro } from "./ed-kit";
import { Cols } from "./split";

type Patch = { fonts?: SiteFonts; style?: SiteStyle };
type Props = {
  fonts?: SiteFonts; style?: SiteStyle; theme: string; own: OwnFont[]; /** Fonts and colours are in the plan */ styled: boolean; /** Uploading is in the plan */ canUpload: boolean;
  headline: string; onChange: (p: Patch, key: string) => void; onOwn: (l: OwnFont[]) => void;
};
type Role = FontRole | "bn";
const ROLES: [Role, string, string][] = [
  ["title", "Titles", "Headlines and names of albums and packages"], ["line", "Small line", "The line above a title"], ["text", "Text", "Sentences, reviews, the form"], ["menu", "Menu & buttons", "Menu, buttons and small labels"], ["bn", "বাংলা", "Bangla letters in titles and small lines"],
];
const SAMPLE_FONTS = `https://fonts.googleapis.com/css2?${[...new Set(FONT_PAIRS.flatMap(p => p.q.split("&")))].join("&")}&display=swap`;
const WEIGHT: Record<number, string> = { 300: "Thin", 400: "Normal", 500: "Medium", 600: "Strong", 700: "Bold" };
const chip = (on: boolean) => cn("rounded-[14px] border-2 px-3 py-2.5 text-left transition-colors min-h-[44px] min-w-0", on ? "border-[#7D5CEF] bg-[#F5F3FA]" : "border-[#ECE9F2] hover:border-[#C9C1DE]");

export function FontsTab({ fonts, style, theme, own, styled, canUpload, headline, onChange, onOwn }: Props) {
  const f: SiteFonts = fonts ?? {}, kit = kitOf(theme, style);
  const [role, setRole] = useState<Role>("title");
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  /** Empty parts are left out, so "nothing set" stays the website as it was. */
  const tidy = (x: SiteFonts): SiteFonts | undefined => {
    const out = Object.fromEntries(Object.entries(x).map(([k, v]) => [k, typeof v === "object" && v ? Object.fromEntries(Object.entries(v).filter(([, y]) => y !== undefined)) : v]).filter(([, v]) => v !== undefined && !(typeof v === "object" && !Object.keys(v as object).length))) as SiteFonts;
    return Object.keys(out).length ? out : undefined;
  };
  const put = (r: FontRole, patch: RoleStyle, key: string, more?: Patch) => onChange({ fonts: tidy({ ...f, [r]: { ...f[r], ...patch } }), ...more }, `fonts.${r}.${key}`);
  const inUse = (r: FontRole) => (r === "title" ? kit.title : r === "line" ? kit.line : r === "text" ? kit.text : f.text?.font ?? kit.text);
  const fontOf = (r: Role) => (r === "bn" ? fontByName(f.bn, own) ?? fontByName(banglaPartner(fontByName(f.title?.font, own) ?? fontByName(kit.title)))! : fontByName(f[r]?.font, own) ?? fontByName(inUse(r), own) ?? SITE_FONT_LIST[0]);
  const changed = (r: Role) => (r === "bn" ? !!f.bn : !!f[r]);
  const anyRole = ROLES.some(([r]) => changed(r));

  const upload = async (x: File) => {
    if (x.size > 2 * 1024 * 1024) return notify("This font is too big. Use a file under 2 MB (a WOFF2 is smallest).", { error: true });
    setBusy(true);
    try {
      const fd = new FormData(); fd.append("file", x, x.name);
      const res = await apiFetch(`${API}/site/fonts`, { method: "POST", body: fd });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return notify(Array.isArray(d.message) ? d.message[0] : d.message || "The font could not be saved. Try again.", { error: true });
      onOwn([d as OwnFont, ...own]);
      notify(`${(d as OwnFont).name} is ready. Choose it under “My fonts”.`);
    } catch { notify("The font could not be saved. Check your internet and try again.", { error: true }); }
    finally { setBusy(false); if (file.current) file.current.value = ""; }
  };
  const remove = async (x: OwnFont) => {
    if (!(await askConfirm({ title: `Remove ${x.name}?`, message: "The font file is deleted. You can upload it again later.", confirmLabel: "Remove", danger: true }))) return;
    const res = await apiFetch(`${API}/site/fonts/${x.id}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) { const d = await res?.json().catch(() => null); return notify(d?.message || "The font could not be removed. Try again.", { error: true }); }
    onOwn(own.filter(y => y.id !== x.id)); notify("Font removed");
  };

  const r = role, cur = fontOf(r), s: RoleStyle = r === "bn" ? {} : f[r] ?? {};
  const samples = { title: headline || "Your wedding", line: "The story of", text: "We follow the day as it happens.", menu: "Book your date", bn: "বিয়ের গল্প" };
  const href = fontsHref([...ROLES.map(([x]) => ({ name: fontOf(x).name, weight: x === "bn" ? 400 : f[x]?.weight }))]);
  const weights = cur.weights;
  const caps = r === "title" ? f.title?.caps ?? (style?.heading ? style.heading === "caps" : undefined) : s.caps;
  const wide = r === "title" && cur.w[0] > 78;
  const scriptCaps = (caps ?? (r === "title" && kit.caps && !isScript(cur))) && isScript(cur);

  return (
    <div>
      {href && <link rel="stylesheet" href={href} />}
      <link rel="stylesheet" href={SAMPLE_FONTS} />
      {own.length > 0 && <style dangerouslySetInnerHTML={{ __html: ownFontCss(own, API) }} />}
      <input ref={file} type="file" accept=".ttf,.otf,.woff,.woff2,font/*" hidden onChange={e => { const x = e.target.files?.[0]; if (x) void upload(x); }} />
      <TabIntro icon={Type} title="Fonts" text="Start with a ready pair, then change any part. Every page follows." />
      {!styled && <p className="mb-5 rounded-[16px] px-4 py-3 text-[13px] text-[#7A5410] bg-[#FFF8EA]">Your own fonts are not part of your plan. <a href="/billing" className="font-semibold underline">See Plan &amp; billing</a></p>}
      <fieldset disabled={!styled} className={cn("contents", !styled && "[&_button]:opacity-50")}>
        <Cols left={<>
        <Sec icon={Wand2} tone="violet" where="Every page" title="Ready pairs" help="Titles and text that look good together.">
          <div className="p-3 grid grid-cols-2 @[560px]:grid-cols-3 @[820px]:grid-cols-2 @[1100px]:grid-cols-3 gap-2">
            {[null, ...FONT_PAIRS].map(p => {
              const on = !anyFont(f) && (p ? style?.font === p.id : !style?.font);
              return (
                <button key={p?.id ?? "look"} type="button" aria-pressed={on} className={chip(on)}
                  onClick={() => { const st = { ...style, font: p?.id }; if (!p) delete st.font; onChange({ style: st, fonts: tidy(withoutFonts(f)) }, `fonts.pair.${p?.id ?? "look"}`); }}>
                  <span className="block text-[20px] leading-tight text-[#17151F] truncate" style={p ? { fontFamily: p.fd, fontWeight: p.fdw, textTransform: p.tt, letterSpacing: p.ls } : undefined}>{p ? "Our story" : "As the look"}</span>
                  <span className="block text-[12px] text-[#5F5A72] mt-1 truncate" style={p ? { fontFamily: p.fb } : undefined}>{p ? p.name : "The look's own fonts"}</span>
                </button>
              );
            })}
          </div>
        </Sec>

        <Sec icon={Upload} tone="blue" where="Your fonts" title="My fonts" help="Have a font of your own? Upload it and use it anywhere above, and for your name.">
          {canUpload ? (
            <div className="p-4 flex flex-wrap items-center gap-3">
              <button type="button" disabled={busy || own.length >= 10} onClick={() => file.current?.click()} className="h-11 px-4 rounded-[12px] bg-[#7D5CEF] hover:bg-[#6143CF] disabled:opacity-50 text-white text-[13.5px] font-semibold inline-flex items-center gap-2">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" aria-hidden />}{busy ? "Checking the font" : "Upload a font"}</button>
              <p className="flex-1 basis-[180px] text-[12.5px] text-[#5F5A72]">TTF, OTF, WOFF or WOFF2, up to 2 MB. Upload only fonts you may use on a website.</p>
            </div>
          ) : (
            <p className="px-4 py-3.5 text-[13px] text-[#4A4658]">Uploading your own fonts is part of the Business plan. <a href="/billing" className="font-semibold text-[#5B3FD0] underline">See Plan &amp; billing</a></p>
          )}
          {own.map(x => (
            <div key={x.id} className="px-4 py-2.5 flex items-center gap-3 min-h-[60px]">
              <span className="flex-1 min-w-0"><span className="block text-[20px] leading-[1.4] text-[#17151F] truncate" style={{ fontFamily: `'own-${x.id}'` }}>{x.latin ? "Our story" : "বিয়ের গল্প"}</span><span className="block text-[12px] text-[#5F5A72] truncate">{x.name}{x.bn ? " · has Bangla" : ""}</span></span>
              <button type="button" onClick={() => void remove(x)} aria-label={`Remove ${x.name}`} className="h-10 w-10 rounded-full hover:bg-[#FBE7EC] text-[#B4294A] inline-flex items-center justify-center flex-shrink-0"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
        </Sec>
        </>} right={<>
        <Sec icon={Type} tone="amber" where="Every page" title="Change one part" help="Choose what to change, then its font."
          right={anyRole ? <button type="button" onClick={() => onChange({ fonts: undefined }, "fonts.off")} className="h-9 px-3 rounded-full text-[13px] font-semibold text-[#5B3FD0] hover:bg-[#F1EEF8] inline-flex items-center gap-1.5 flex-shrink-0"><RotateCcw className="w-3.5 h-3.5" aria-hidden />Reset all</button> : undefined}>
          <div className="p-3 grid grid-cols-2 @[560px]:grid-cols-5 @[820px]:grid-cols-2 @[1100px]:grid-cols-4 gap-2" role="radiogroup" aria-label="Part of the website">
            {ROLES.map(([id, name]) => {
              const x = fontOf(id);
              return (
                <button key={id} type="button" role="radio" aria-checked={role === id} onClick={() => setRole(id)} className={cn(chip(role === id), id === "bn" && "col-span-2 @[560px]:col-span-1 @[820px]:col-span-2 @[1100px]:col-span-4")}>
                  <span className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#5F5A72]">{name}{changed(id) && <span className="w-2 h-2 rounded-full bg-[#7D5CEF]" title="Changed" aria-label="Changed" />}</span>
                  <span className="block text-[19px] leading-[1.4] text-[#17151F] truncate" style={{ fontFamily: stackOf(x), fontWeight: id === "bn" ? undefined : f[id]?.weight }}>{x.label}</span>
                </button>
              );
            })}
          </div>
          <div className="px-4 py-3.5">
            <p className="text-[14px] font-semibold text-[#17151F]">{ROLES.find(x => x[0] === r)![1]}</p>
            <p className="text-[12.5px] text-[#5F5A72]">{ROLES.find(x => x[0] === r)![2]}</p>
            {r === "bn"
              ? <FontPicker key="bn" own={own.filter(x => x.bn)} value={f.bn} sample="বিয়ের গল্প" start="বাংলা" back="Choose it for me" onPick={name => onChange({ fonts: tidy({ ...f, bn: name }) }, "fonts.bn")} />
              : <FontPicker key={r} own={own} value={f[r]?.font} sample={samples[r]} start={r === "line" ? "Handwriting" : r === "title" ? "Elegant" : "Modern"} onPick={name => put(r, { font: name, weight: name && s.weight ? nearWeight(fontByName(name, own), s.weight) : undefined }, "font")} />}
            {r === "bn" && f.bn && !fontByName(f.bn, own)?.bn && <p className="mt-2 text-[13px] text-[#8A5200] flex gap-1.5" role="status"><AlertTriangle className="w-4 h-4 flex-shrink-0" aria-hidden />This font has no Bangla letters. Pick one from বাংলা.</p>}
            {r === "bn" && <p className="mt-2 text-[12.5px] text-[#5F5A72]">Bangla sentences and buttons stay in a clear reading font. To change that too, pick a Bangla font under Text.</p>}
            {(r === "text" || r === "menu") && isScript(cur) && <p className="mt-2 text-[13px] text-[#8A5200] flex gap-1.5" role="status"><AlertTriangle className="w-4 h-4 flex-shrink-0" aria-hidden />Handwriting is hard to read in small letters. A Modern font works better here.</p>}
            {scriptCaps && <p className="mt-2 text-[13px] text-[#8A5200] flex gap-1.5" role="status"><AlertTriangle className="w-4 h-4 flex-shrink-0" aria-hidden />Handwriting in capitals is hard to read. Choose Normal letters below.</p>}
            {wide && <p className="mt-2 text-[12.5px] text-[#5F5A72]">These letters are very wide, so long titles show a little smaller to fit the page.</p>}
          </div>
          {r !== "bn" && <>
            <Slide label="Size" value={s.size ?? 100} min={r === "text" ? 85 : 70} max={r === "title" || r === "line" ? 150 : r === "text" ? 125 : 140} step={5} onChange={v => put(r, { size: v === 100 ? undefined : v }, "size")} onReset={s.size ? () => put(r, { size: undefined }, "size.off") : undefined} />
            {r !== "text" && <Slide label="Letter gap" value={s.gap ?? (r === "title" ? (isScript(cur) ? 0 : kit.gap) : r === "menu" ? (theme === "mono" ? 12 : 22) : 0)} min={-5} max={40} onChange={v => put(r, { gap: v }, "gap")} onReset={s.gap !== undefined ? () => put(r, { gap: undefined }, "gap.off") : undefined} />}
            {r !== "text" && (
              <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2"><span className="text-[14px] font-semibold text-[#17151F]">Letters</span>
                <Seg label="Letters" value={caps === undefined ? "look" : caps ? "caps" : "normal"} options={[["look", "As the look"], ["caps", "CAPITALS"], ["normal", "Normal"]]}
                  onPick={v => { const st = { ...style }; delete st.heading; put(r, { caps: v === "look" ? undefined : v === "caps" }, "caps", r === "title" && style?.heading ? { style: st } : undefined); }} />
              </div>
            )}
            {weights.length > 1 && (
              <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2"><span className="text-[14px] font-semibold text-[#17151F]">Thickness</span>
                <Seg label="Thickness" value={s.weight ? String(nearWeight(cur, s.weight)) : ""} options={[["", "Usual"] as [string, string], ...weights.filter(w => weights.length < 4 || (r === "text" ? w <= 500 : w !== 500)).map(w => [String(w), WEIGHT[w]] as [string, string])]} onPick={v => put(r, { weight: v ? Number(v) : undefined }, "weight")} />
              </div>
            )}
          </>}
        </Sec>
        </>} />
      </fieldset>
    </div>
  );
}

const anyFont = (f: SiteFonts) => (["title", "line", "text", "menu"] as const).some(r => f[r]?.font);
/** A ready pair takes the place of fonts chosen one by one; sizes and the Bangla font stay. */
const withoutFonts = (f: SiteFonts): SiteFonts => ({ ...f, ...Object.fromEntries((["title", "line", "text", "menu"] as const).filter(r => f[r]).map(r => [r, { ...f[r], font: undefined, weight: undefined }])) });
