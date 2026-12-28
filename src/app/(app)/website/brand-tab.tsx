"use client";
/**
 * Website → Design → Brand: the logo for light and dark places, where the logo or the name shows, how the name is
 * written, and the browser tab icon. Set once, used on every page (Faisal 23-DEC-2026).
 */
import { useLayoutEffect, useRef, useState } from "react";
import { AlertTriangle, Check, ImagePlus, Loader2, RotateCcw, Search, Trash2 } from "lucide-react";
import { API_URL as API, apiFetch } from "@/lib/api";
import { notify } from "@/components/feedback";
import { Field, inputCls } from "@/components/ui/form-kit";
import { cn } from "@/lib/utils";
import { TURN, lettersIcon, darkFoot, darkPage, logoBox, logoFor, logoSlide, nameVars, shownLogo, type LogoPlace, type NameStyle, type SiteBrand, type SiteLogo } from "@/lib/site-brand";
import { SITE_FONT_LIST, banglaPartner, fontByName, fontsHref, hasBangla, nearWeight, ownFont, type FontGroup, type OwnFont, type SiteFont } from "@/lib/site-fonts";
import { LOGO_SIZES, coloursOf, contrast, layoutOf, textOn, type SiteStyle } from "@/lib/site-style";
import { Sec, Cols } from "./ed-kit";

type Props = {
  brand: SiteBrand | undefined; logos: SiteLogo[]; studio: { name: string; logoUrl: string | null }; theme: string; style?: SiteStyle; showLogo?: boolean; styled: boolean; /** Uploaded fonts (Design → Fonts) */ fonts?: OwnFont[];
  onChange: (b: SiteBrand | undefined, key: string) => void; onLogos: (l: SiteLogo[]) => void;
};

/** Ready-made ways to write a name; each works with English and Bangla names. */
const PRESETS: { id: string; label: string; s: NameStyle }[] = [
  { id: "classic", label: "Classic", s: { font: "Playfair Display", gap: 10, caps: true, weight: 400 } },
  { id: "grand", label: "Grand", s: { font: "Cinzel", gap: 14, caps: true, weight: 500 } },
  { id: "airy", label: "Thin and wide", s: { font: "Jost", gap: 32, caps: true, weight: 300, size: 90 } },
  { id: "sign", label: "Signature", s: { font: "Great Vibes", gap: 0, caps: false, weight: 400, size: 150 } },
  { id: "bold", label: "Bold", s: { font: "Montserrat", gap: -1, caps: false, weight: 700 } },
  { id: "mag", label: "Magazine", s: { font: "Bodoni Moda", gap: 0, caps: false, weight: 500, size: 115 } },
];
const PRESETS_BN: typeof PRESETS = [
  { id: "bn-book", label: "Classic", s: { font: "Tiro Bangla", gap: 0, caps: false, weight: 400, size: 115 } },
  { id: "bn-grand", label: "Grand", s: { font: "Noto Serif Bengali", gap: 0, caps: false, weight: 600 } },
  { id: "bn-flow", label: "Signature", s: { font: "Galada", gap: 0, caps: false, weight: 400, size: 125 } },
  { id: "bn-clean", label: "Clean", s: { font: "Hind Siliguri", gap: 0, caps: false, weight: 500 } },
  { id: "bn-bold", label: "Bold", s: { font: "Baloo Da 2", gap: 0, caps: false, weight: 700 } },
  { id: "bn-play", label: "Playful", s: { font: "Atma", gap: 0, caps: false, weight: 500, size: 115 } },
];
const NAME_KEYS = ["font", "size", "gap", "caps", "weight", "color"] as const;

export function Seg<T extends string>({ value, options, onPick, label }: { value: T; options: [T, string][]; onPick: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-[13px] bg-[#F1EEF8] p-1 max-w-full">
      {options.map(([v, n]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => value !== v && onPick(v)}
          className={cn("min-h-9 px-3 rounded-[10px] text-[13px] font-semibold transition-colors whitespace-nowrap", value === v ? "bg-white text-[#5B3FD0] shadow-[0_1px_4px_rgba(22,18,40,.16)]" : "text-[#5F5A72] hover:text-[#17151F]")}>{n}</button>
      ))}
    </div>
  );
}
export function Slide({ label, say = label, value, min, max, step = 1, unit = "%", onChange, onReset }: { label: string; /** Its full name, when several have the same label */ say?: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (v: number) => void; onReset?: () => void }) {
  return (
    <div className="flex items-center gap-3 px-4 py-2 min-h-[56px]">
      <span className="w-[84px] flex-shrink-0 text-[14px] font-semibold text-[#17151F]">{label}</span>
      <input type="range" aria-label={say} min={min} max={max} step={step} value={value} onChange={e => onChange(Number(e.target.value))} className="flex-1 min-w-0 h-11 cursor-pointer accent-[#7D5CEF]" />
      <span className="w-12 text-right text-[13px] tabular-nums text-[#5F5A72]">{value}{unit}</span>
      <button type="button" onClick={onReset} aria-label={`${say}: back to the usual`} className={cn("w-9 h-9 rounded-full flex items-center justify-center text-[#5F5A72] hover:bg-[#F1EEF8]", !onReset && "invisible")}><RotateCcw className="w-4 h-4" /></button>
    </div>
  );
}

export function BrandTab({ brand, logos, studio, theme, style, showLogo, styled, fonts: ownFonts, onChange, onLogos }: Props) {
  const b: SiteBrand = brand ?? {};
  const [busy, setBusy] = useState<null | "light" | "dark" | "icon">(null);
  const [fonts, setFonts] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const target = useRef<"light" | "dark" | "icon">("light");
  const look = coloursOf(theme, style), { bg: page, ink, btn } = look;

  /** Empty parts are left out, so "nothing set" stays the website as it was. */
  const save = (next: SiteBrand, key: string) => {
    if (next.sizes) next = { ...next, sizes: Object.fromEntries(Object.entries(next.sizes).filter(([, v]) => v !== undefined)) };
    const out = Object.fromEntries(Object.entries(next).filter(([, v]) => v !== undefined && !(typeof v === "object" && v && !Object.keys(v).length))) as SiteBrand;
    onChange(Object.keys(out).length ? out : undefined, key);
  };
  const setName = (patch: Partial<NonNullable<SiteBrand["name"]>>, key: string) => {
    const n = Object.fromEntries(Object.entries({ ...b.name, ...patch }).filter(([, v]) => v !== undefined && v !== "")) as SiteBrand["name"];
    save({ ...b, name: n }, `brand.name.${key}`);
  };

  /** An upload takes a moment: it is placed on the newest settings, not on the ones from when it began. */
  const latest = useRef({ b, logos });
  useLayoutEffect(() => { latest.current = { b, logos }; });
  const upload = async (f: File | null, where: "light" | "dark" | "icon") => {
    if (f && f.size > 8 * 1024 * 1024) return notify("This file is too big. Use one under 8 MB.", { error: true });
    setBusy(where);
    try {
      const fd = new FormData();
      if (f) fd.append("file", f, f.name);
      const res = await apiFetch(`${API}/site/logos${f ? "" : "/from-settings"}`, { method: "POST", body: f ? fd : undefined });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return notify(Array.isArray(d.message) ? d.message[0] : d.message || "The logo could not be saved. Try again.", { error: true });
      const { logo, cutFirst } = d as { logo: SiteLogo; cutFirst: boolean };
      const now = latest.current;
      onLogos([logo, ...now.logos.filter(x => x.id !== logo.id)]);
      const first = !now.b.light && !now.b.dark && where !== "icon";
      save({
        ...now.b, [where]: logo.id, cut: cutFirst ? [...(now.b.cut ?? []), logo.id] : now.b.cut,
        // The first logo shows at the top and in the scroll bar at once: that is why it was added.
        ...(first && !now.b.show?.header ? { show: { header: "logo" as const, bar: "logo" as const, footer: "logo" as const, ...now.b.show } } : {}),
      }, `brand.${where}.${logo.id}`);
    } catch { notify("The logo could not be saved. Check your internet and try again.", { error: true }); }
    finally { setBusy(null); if (file.current) file.current.value = ""; }
  };
  const choose = (where: "light" | "dark" | "icon") => { target.current = where; file.current?.click(); };

  const light = shownLogo(b, logos, b.light), dark = shownLogo(b, logos, b.dark);
  const tile = (where: "light" | "dark") => {
    const isDark = where === "dark", pick = logoFor({ light, dark }, isDark), own = isDark ? dark : light;
    const raw = logos.find(l => l.id === (isDark ? b.dark : b.light));
    const src = pick?.logo.url ?? (!pick && studio.logoUrl) ?? null;
    return (
      <div className="min-w-0">
        <button type="button" disabled={!!busy} onClick={() => choose(where)} aria-label={`${own ? "Change" : "Add"} the logo for ${where} places`}
          className={cn("relative w-full h-[132px] rounded-[16px] border-[1.5px] flex flex-col items-center justify-center gap-1.5 p-4 text-[13px] font-semibold transition-colors overflow-hidden", own ? "border-solid border-[#E4E0EC]" : "border-dashed border-[#B9B2CC] hover:border-[#7D5CEF]")}
          style={{ background: isDark ? look.dark : "#FFFFFF", color: isDark ? "#FFFFFF" : "#3D3950" }}>
          {busy === where ? <><Loader2 className="w-5 h-5 animate-spin" />Preparing the logo</>
            // eslint-disable-next-line @next/next/no-img-element
            : src ? <img src={src} alt="" className="max-h-[84px] max-w-full object-contain" style={{ filter: pick?.turn ? TURN[pick.turn] : undefined }} />
            : <><ImagePlus className="w-5 h-5" />Add your logo</>}
        </button>
        <p className="mt-1.5 text-[13px] font-semibold text-[#17151F]">{isDark ? "On dark places" : "On light places"}</p>
        <p className="text-[13px] text-[#5F5A72] leading-snug">{own ? "Your logo" : pick ? (pick.turn ? `Made ${pick.turn} from your other logo` : "Your other logo is used") : studio.logoUrl ? "From your studio settings" : "PNG without background is best"}</p>
        <div className="flex flex-wrap gap-1.5 mt-2">
          <button type="button" disabled={!!busy} onClick={() => choose(where)} className="h-10 px-3.5 rounded-full bg-[#F1EEF8] hover:bg-[#E7E2F3] text-[13px] font-semibold text-[#4A4658]">{own ? "Change" : "Upload"}</button>
          {own && <button type="button" onClick={() => save({ ...b, [where]: undefined }, `brand.${where}.off`)} aria-label={`Remove the logo for ${where} places`} className="h-10 w-10 rounded-full hover:bg-[#FBE7EC] text-[#B4294A] inline-flex items-center justify-center"><Trash2 className="w-4 h-4" /></button>}
        </div>
        {raw?.cut && (
          <label className="mt-2 flex items-center gap-2 min-h-10 text-[13px] font-medium text-[#3D3950] cursor-pointer">
            <input type="checkbox" className="w-[18px] h-[18px] accent-[#7D5CEF]" checked={!!b.cut?.includes(raw.id)}
              onChange={e => save({ ...b, cut: e.target.checked ? [...(b.cut ?? []), raw.id] : (b.cut ?? []).filter(x => x !== raw.id) }, `brand.cut.${raw.id}`)} />
            Take off its background
          </label>
        )}
        {own?.solid && !raw?.cut && <p className="mt-2 text-[13px] text-[#8A5200] flex gap-1.5"><AlertTriangle className="w-4 h-4 flex-shrink-0" aria-hidden />This picture has a background, so it shows as a box. A PNG without background looks cleaner.</p>}
        {own && !own.solid && Math.max(own.w, own.h) < 180 && <p className="mt-2 text-[13px] text-[#8A5200] flex gap-1.5"><AlertTriangle className="w-4 h-4 flex-shrink-0" aria-hidden />This logo is small and may look soft. Upload a bigger one if you have it.</p>}
      </div>
    );
  };

  const anyLogo = !!light || !!dark || !!studio.logoUrl;
  const at = (p: "header" | "bar" | "footer") => (b.show?.[p] ?? (p === "header" && showLogo && anyLogo ? "logo" : "name"));
  const setShow = (p: string, v: string) => save({ ...b, show: { ...b.show, [p]: v } }, `brand.show.${p}`);
  const opening = b.show?.opening ?? (theme === "mono" ? "none" : "letters");
  const hiddenName = anyLogo && (theme === "mono" ? !b.show?.footer || at("footer") === "logo" : at("footer") === "logo") && at("header") === "logo" && at("bar") === "logo" && opening !== "name";
  const usesBoth = (["header", "bar", "footer"] as const).some(p => at(p) === "both");

  /** The logo's own size in one place, right under what shows there. */
  const sizeOf = (p: LogoPlace) => {
    const shows = p === "opening" ? opening : at(p);
    if (!anyLogo || (shows !== "logo" && shows !== "both")) return null;
    const lay = layoutOf(theme, style), onDark = p === "opening" || p === "footer" ? darkFoot(theme, style, p === "opening") : darkPage(theme, style?.bg);
    const box = logoBox(p, shows === "both" && (b.both !== "top" || p === "bar"), lay.foot, LOGO_SIZES.find(x => x[0] === style?.logoSize)?.[2]);
    const { value, max } = logoSlide(b, p, box, logoFor({ light, dark }, !!onDark)?.logo);
    // 100 is only written down where an older size for all places would show instead.
    const put = (v: number | undefined, key: string) => save({ ...b, sizes: { ...b.sizes, [p]: v } }, `brand.sizes.${p}${key}`);
    return <Slide label="Logo size" say={`Logo size, ${{ header: "top of the page", bar: "bar while scrolling", footer: "bottom of the page", opening: "when it opens" }[p]}`} value={value} min={50} max={max} step={5} onChange={v => put(v === 100 && !b.size ? undefined : v, "")} onReset={value !== 100 ? () => put(b.size ? 100 : undefined, ".off") : undefined} />;
  };

  const text = b.name?.text || studio.name, bn = hasBangla(text), n = b.name ?? {};
  const f = fontByName(n.font, ownFonts), presets = bn ? PRESETS_BN : PRESETS;
  const nameOn = NAME_KEYS.some(k => n[k] !== undefined);
  const lowContrast = n.color && contrast(n.color, page) < 3;
  const weights = f ? f.weights : [300, 400, 500, 600, 700];
  const presetHref = fontsHref([...presets.map(p => ({ name: p.s.font!, weight: p.s.weight })), ...(n.font ? [{ name: n.font, weight: n.weight }] : []), ...(bn && f && !f.bn ? [{ name: banglaPartner(f), weight: n.weight }] : [])]);
  const gapNow = n.gap ?? ({ gold: 10, editorial: 20, cream: 0, mono: -1 } as Record<string, number>)[theme] ?? 14;

  const iconLogo = shownLogo(b, logos, b.icon) ?? light ?? dark;
  // Without a logo the website shows the first letters of the name.
  const tab = !iconLogo ? "letters" : b.show?.tab ?? "logo";

  return (
    <div>
      {presetHref && <link rel="stylesheet" href={presetHref} />}
      <input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden onChange={e => { const x = e.target.files?.[0]; if (x) void upload(x, target.current); }} />

      <Cols left={<>
      <Sec title="Logo" help="One logo is enough: a one-colour logo is turned white by itself on dark places. Upload a second one if yours needs it.">
        <div className="p-4 grid grid-cols-2 gap-3.5">{tile("light")}{tile("dark")}</div>
        {!b.light && !b.dark && studio.logoUrl && (
          <div className="px-4 py-3 flex flex-wrap items-center gap-3">
            <p className="flex-1 basis-[180px] text-[13px] text-[#4A4658]">Your studio already has a logo in Settings.</p>
            <button type="button" disabled={!!busy} onClick={() => upload(null, "light")} className="h-11 px-4 rounded-[12px] bg-[#7D5CEF] hover:bg-[#6143CF] disabled:opacity-50 text-white text-[13px] font-semibold inline-flex items-center gap-2">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}Use that logo</button>
          </div>
        )}
        {logos.length > 1 && (
          <div className="px-4 py-3.5">
            <p className="text-[13px] font-semibold text-[#17151F]">Logos you uploaded</p>
            <p className="text-[13px] text-[#5F5A72]">Press one to use it on light places.</p>
            <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
              {logos.map(l => (
                <button key={l.id} type="button" onClick={() => save({ ...b, light: l.id }, `brand.light.${l.id}`)} aria-label="Use this logo" aria-pressed={b.light === l.id}
                  className={cn("w-[84px] h-[60px] flex-shrink-0 rounded-[12px] border-2 p-2 flex items-center justify-center", b.light === l.id ? "border-[#7D5CEF]" : "border-[#ECE9F2] hover:border-[#C9C1DE]")} style={{ background: l.tone === "light" && !l.solid ? "#17151F" : "#fff" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={l.url} alt="" className="max-w-full max-h-full object-contain" />
                </button>
              ))}
            </div>
          </div>
        )}
      </Sec>

      <Sec title="What shows where" help="Choose the logo, the name, or both for each place. The logo has its own size in each one.">
        {([["header", "Top of the page"], ["bar", "Bar while scrolling"], ["footer", "Bottom of the page"]] as const).map(([p, label]) => (
          <div key={p}><div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <span className="text-[14px] font-semibold text-[#17151F]">{label}</span>
            {anyLogo ? <Seg label={label} value={at(p)} options={[["logo", "Logo"], ["name", "Name"], ["both", "Both"]]} onPick={v => setShow(p, v)} /> : <span className="text-[13px] text-[#5F5A72]">Name (add a logo first)</span>}
          </div>{sizeOf(p)}</div>
        ))}
        <div><div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <span className="text-[14px] font-semibold text-[#17151F]">When it opens</span>
          <Seg label="When it opens" value={opening} options={[...(theme === "mono" ? [] : [["letters", "Letters"] as ["letters", string]]), ...(anyLogo ? [["logo", "Logo"] as ["logo", string]] : []), ["name", "Name"], ["none", "Nothing"]]} onPick={v => setShow("opening", v)} />
        </div>{sizeOf("opening")}</div>
        {usesBoth && (
          <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <span className="text-[14px] font-semibold text-[#17151F]">Logo and name</span>
            <Seg label="Logo and name" value={b.both ?? "side"} options={[["side", "Side by side"], ["top", "Logo above"]]} onPick={v => save({ ...b, both: v === "top" ? "top" : undefined }, "brand.both")} />
          </div>
        )}
      </Sec>

      </>} right={<>
      <Sec title="Your name" help="Write it the way your visitors know you. Your studio's name in StuPanel stays the same.">
        <Field label="Name on the website">{id => <input id={id} className={inputCls} value={b.name?.text ?? ""} placeholder={studio.name} maxLength={60} onChange={e => setName({ text: e.target.value }, "text")} />}</Field>
        <Field label="Small line under it" hint="Leave empty for none. For example: Wedding photography, Feni">{id => <input id={id} className={inputCls} value={b.name?.line ?? ""} maxLength={60} onChange={e => setName({ line: e.target.value }, "line")} />}</Field>
 {hiddenName && (
          <div className="px-4 py-3 flex flex-wrap items-center gap-3 bg-[#FFF8EA]" role="status">
            <p className="flex-1 basis-[160px] text-[13px] leading-snug text-[#7A5410]">Only your logo shows now, so the name is not on the website.</p>
            <button type="button" onClick={() => save({ ...b, show: { ...b.show, header: "both" } }, "brand.show.header")} className="h-10 px-3.5 rounded-full bg-white border border-[#E8D7AE] hover:bg-[#FFF1D6] text-[13px] font-semibold text-[#5A4A22]">Show the name too</button>
          </div>
        )}
        {!styled && <p className="px-4 py-3 text-[13px] text-[#7A5410] bg-[#FFF8EA]">Your own lettering is not part of your plan. <a href="/billing" className="font-semibold underline">See Plan &amp; billing</a></p>}
        <fieldset disabled={!styled} className={cn("contents", !styled && "[&_button]:opacity-50")}>
          <div className="p-4">
            <p className="text-[14px] font-semibold text-[#17151F]">Designs</p>
            <div className="mt-2 grid grid-cols-2 @[560px]:grid-cols-3 @[820px]:grid-cols-2 @[1100px]:grid-cols-3 gap-2">
              <button type="button" aria-pressed={!nameOn} onClick={() => setName(Object.fromEntries(NAME_KEYS.map(k => [k, undefined])), "off")} className={cn("rounded-[14px] border-2 p-1.5 text-left", !nameOn ? "border-[#7D5CEF]" : "border-[#ECE9F2] hover:border-[#C9C1DE]")}>
                <span className="h-[68px] rounded-[10px] flex items-center justify-center text-[14px] font-semibold text-[#5F5A72] bg-[#F5F3FA]">As the look</span>
                <span className="block px-1 pt-1.5 pb-0.5 text-[13px] font-semibold text-[#17151F]">Usual</span>
              </button>
              {presets.map(p => {
                const on = NAME_KEYS.filter(k => k !== "color" && k !== "size").every(k => n[k] === p.s[k]);
                return (
                  <button key={p.id} type="button" aria-pressed={on} onClick={() => setName({ ...Object.fromEntries(NAME_KEYS.filter(k => k !== "color").map(k => [k, undefined])), ...p.s }, `design.${p.id}`)} className={cn("rounded-[14px] border-2 p-1.5 text-left min-w-0", on ? "border-[#7D5CEF]" : "border-[#ECE9F2] hover:border-[#C9C1DE]")}>
                    <span className="h-[68px] rounded-[10px] flex items-center justify-center overflow-hidden px-2" style={{ background: page, color: n.color ?? ink }}><Sample text={text} s={p.s} px={17} /></span>
                    <span className="block px-1 pt-1.5 pb-0.5 text-[13px] font-semibold text-[#17151F]">{p.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="px-4 py-3">
            <button type="button" aria-expanded={fonts} onClick={() => setFonts(v => !v)} className="w-full min-h-[52px] px-3.5 rounded-[14px] border border-[#E1DCEC] bg-white flex items-center gap-3 text-left hover:border-[#C9C1DE]">
              <span className="flex-1 min-w-0"><span className="block text-[12px] text-[#5F5A72]">Font</span><span className="block text-[17px] leading-tight text-[#17151F] truncate" style={{ fontFamily: f ? `'${f.name}'` : undefined }}>{f?.label ?? "As the look"}</span></span>
              <span className="text-[13px] font-semibold text-[#5B3FD0]">{fonts ? "Close" : "All fonts"}</span>
            </button>
            {fonts && <FontPicker own={ownFonts} value={n.font} sample={text} onPick={name => setName({ font: name, weight: name ? nearWeight(fontByName(name, ownFonts), n.weight ?? 400) : n.weight }, "font")} />}
          </div>
          <Slide label="Size" value={n.size ?? 100} min={60} max={200} step={5} onChange={v => setName({ size: v === 100 ? undefined : v }, "size")} onReset={n.size ? () => setName({ size: undefined }, "size.off") : undefined} />
          {!bn && <Slide label="Letter gap" value={gapNow} min={-5} max={40} onChange={v => setName({ gap: v }, "gap")} onReset={n.gap !== undefined ? () => setName({ gap: undefined }, "gap.off") : undefined} />}
          {!bn && (
            <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2"><span className="text-[14px] font-semibold text-[#17151F]">Letters</span>
              <Seg label="Letters" value={n.caps === undefined ? "look" : n.caps ? "caps" : "normal"} options={[["look", "As the look"], ["caps", "CAPITALS"], ["normal", "Normal"]]} onPick={v => setName({ caps: v === "look" ? undefined : v === "caps" }, "caps")} />
            </div>
          )}
          {weights.length > 1 && (
            <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2"><span className="text-[14px] font-semibold text-[#17151F]">Thickness</span>
              <Seg label="Thickness" value={String(nearWeight(f, n.weight ?? 400))} options={weights.filter(w => w !== 500 || weights.length < 4).map(w => [String(w), ({ 300: "Thin", 400: "Normal", 500: "Medium", 600: "Strong", 700: "Bold" } as Record<number, string>)[w]])} onPick={v => setName({ weight: Number(v) }, "weight")} />
            </div>
          )}
          <div className="px-4 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-[14px] font-semibold text-[#17151F]">Colour</span>
              <div className="flex items-center gap-2">
                {n.color && <button type="button" onClick={() => setName({ color: undefined }, "color.off")} className="h-10 px-3.5 rounded-full bg-[#F1EEF8] hover:bg-[#E7E2F3] text-[13px] font-semibold text-[#4A4658]">As the look</button>}
                <label className="h-11 px-3 rounded-[12px] border border-[#E1DCEC] bg-white inline-flex items-center gap-2 text-[13px] font-semibold text-[#4A4658] cursor-pointer"><input type="color" aria-label="Colour of the name" value={n.color ?? ink} onChange={e => setName({ color: e.target.value.toUpperCase() }, "color")} className="w-7 h-7 p-0 border-0 bg-transparent cursor-pointer" />{n.color ?? "Choose"}</label>
              </div>
            </div>
            {lowContrast && <p className="mt-2 text-[13px] text-[#8A5200] flex gap-1.5" role="status"><AlertTriangle className="w-4 h-4 flex-shrink-0" aria-hidden />This colour is hard to read on your page. Pick a {contrast("#000000", page) > 8 ? "darker" : "lighter"} one.</p>}
            {n.color && <p className="mt-1.5 text-[13px] text-[#5F5A72]">On dark places the name keeps its light colour, so it can always be read.</p>}
          </div>
        </fieldset>
      </Sec>

      <Sec title="Tab icon" help="The small picture beside your website's title in the browser.">
        <div className="p-4 flex flex-wrap items-center gap-4">
          <div className="h-10 pl-2.5 pr-4 rounded-t-[12px] bg-[#EEEBF4] inline-flex items-center gap-2 max-w-[230px]" aria-hidden="true">
            {tab === "letters" || !iconLogo
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={lettersIcon(text, btn, textOn(btn))} alt="" className="w-[18px] h-[18px] rounded-[4px]" />
              // eslint-disable-next-line @next/next/no-img-element
              : <span className="w-[18px] h-[18px] rounded-[4px] flex items-center justify-center overflow-hidden" style={{ background: iconLogo.tone === "light" ? "#141414" : "#fff" }}><img src={iconLogo.url} alt="" className="max-w-full max-h-full object-contain" /></span>}
            <span className="text-[13px] text-[#17151F] truncate">{text}</span>
          </div>
          <Seg label="Tab icon" value={tab as string} options={[...(iconLogo ? [["logo", "Logo"] as [string, string]] : []), ["letters", "Letters"]]} onPick={v => setShow("tab", v)} />
        </div>
        <div className="px-4 py-3 flex flex-wrap items-center gap-2">
          <p className="flex-1 basis-[180px] text-[13px] text-[#4A4658]">{b.icon ? "Your own icon is used." : "A long logo is hard to see this small. A square icon looks best."}</p>
          <button type="button" disabled={!!busy} onClick={() => choose("icon")} className="h-10 px-3.5 rounded-full bg-[#F1EEF8] hover:bg-[#E7E2F3] text-[13px] font-semibold text-[#4A4658] inline-flex items-center gap-2">{busy === "icon" && <Loader2 className="w-4 h-4 animate-spin" />}{b.icon ? "Change icon" : "Upload an icon"}</button>
          {b.icon && <button type="button" onClick={() => save({ ...b, icon: undefined }, "brand.icon.off")} className="h-10 px-3.5 rounded-full text-[13px] font-semibold text-[#B4294A] hover:bg-[#FBE7EC]">Remove</button>}
        </div>
      </Sec>
      </>} />
    </div>
  );
}

/** The name drawn small, never wider than its box. */
function Sample({ text, s, px }: { text: string; s: NameStyle; px: number }) {
  const v = nameVars(s, text) as Record<string, string>, bn = hasBangla(text);
  // Two short lines at most, the letters small enough for the box (--n2 = the width it needs, in letters' heights).
  const size = Math.max(10, Math.min(px * (s.size ?? 100) / 100, 112 / Number(v["--n2"])));
  return <span className="max-w-full text-center" style={{ fontFamily: v["--nmf"], fontWeight: Number(v["--nmw"]), letterSpacing: bn ? 0 : v["--nmg"], textTransform: v["--nmt"] as "none", fontSize: size, lineHeight: 1.25, textWrap: "balance" }}>{text}</span>;
}

/** The font library: groups, search and the studio's own words as the sample. Fonts load as their group opens. */
export function FontPicker({ value, sample, onPick, own = [], back = "Back to the look's own font", start }: { value?: string; sample: string; onPick: (name?: string) => void; /** Fonts the studio uploaded */ own?: OwnFont[]; back?: string; /** The group that opens first */ start?: FontGroup }) {
  type G = SiteFont["group"];
  const mine = own.map(ownFont);
  const [group, setGroup] = useState<G>(fontByName(value, own)?.group ?? start ?? (hasBangla(sample) ? "বাংলা" : "Elegant"));
  const [q, setQ] = useState("");
  const at: G = group === "My fonts" && !mine.length ? "Elegant" : group;
  const list = [...mine, ...SITE_FONT_LIST].filter(f => (q.trim() ? f.label.toLowerCase().includes(q.trim().toLowerCase()) : f.group === at));
  const href = fontsHref(list.map(f => ({ name: f.name })));
  const latin = (f: SiteFont) => own.find(o => `own-${o.id}` === f.name)?.latin !== false;
  const text = (f: SiteFont) => (!latin(f) || (f.bn && f.group === "বাংলা" && !hasBangla(sample)) ? "বিয়ের গল্প" : !f.bn && hasBangla(sample) ? "Our story" : sample);
  return (
    <div className="mt-2.5">
      {href && <link rel="stylesheet" href={href} />}
      <label className="relative block"><Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5F5A72]" aria-hidden /><input type="search" aria-label="Search fonts" placeholder="Search fonts" value={q} onChange={e => setQ(e.target.value)} className={cn(inputCls, "pl-10")} /></label>
      {!q.trim() && (
        <div className="flex flex-wrap gap-1.5 mt-2.5" role="radiogroup" aria-label="Kind of font">
          {([...(mine.length ? ["My fonts"] : []), "Elegant", "Modern", "Handwriting", "বাংলা"] as G[]).map(g => <button key={g} type="button" role="radio" aria-checked={at === g} onClick={() => setGroup(g)} className={cn("h-10 px-3.5 rounded-full text-[13px] font-semibold", at === g ? "bg-[#17151F] text-white" : "bg-[#F1EEF8] text-[#4A4658] hover:bg-[#E7E2F3]")}>{g}</button>)}
        </div>
      )}
      <div className="mt-2.5 max-h-[340px] overflow-y-auto rounded-[14px] border border-[#ECE9F2] divide-y divide-[#F1EEF8]">
        {value && <button type="button" onClick={() => onPick(undefined)} className="w-full min-h-[48px] px-3.5 text-left text-[14px] font-semibold text-[#5B3FD0] hover:bg-[#F7F5FB]">{back}</button>}
        {list.map(f => (
          <button key={f.name} type="button" aria-pressed={value === f.name} onClick={() => onPick(f.name)} className={cn("w-full min-h-[56px] px-3.5 py-2 flex items-center gap-3 text-left hover:bg-[#F7F5FB]", value === f.name && "bg-[#F3EEFF]")}>
            <span className="flex-1 min-w-0 truncate text-[21px] leading-[1.45] text-[#17151F]" style={{ fontFamily: `'${f.name}'` }}>{text(f)}</span>
            <span className="text-[12px] text-[#5F5A72] flex-shrink-0 max-w-[45%] truncate">{f.label}</span>
            {value === f.name && <Check className="w-4 h-4 text-[#5B3FD0] flex-shrink-0" aria-hidden />}
          </button>
        ))}
        {!list.length && <p className="px-3.5 py-6 text-center text-[13px] text-[#5F5A72]">No font with this name. Try another word.</p>}
      </div>
    </div>
  );
}
