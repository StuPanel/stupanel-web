"use client";
/**
 * Website → Design → Words (Faisal 23-DEC-2026): every title, button and message of the website in the studio's own
 * words, in English or Bangla. Pressing a text in the preview opens its box here.
 */
import { useEffect, useRef, useState } from "react";
import { ChevronDown, Eye, EyeOff, Languages, MousePointerClick, PenLine, RotateCcw, Search } from "lucide-react";
import { askConfirm } from "@/components/feedback";
import { inputCls } from "@/components/ui/form-kit";
import { cn } from "@/lib/utils";
import { WORD_GROUPS, lostParts, usualWord, wordInfo, type SiteWordsOwn } from "@/lib/site-words";
import type { SiteContent } from "@/components/site/site-view";
import { Seg } from "./brand-tab";
import { Sec, TabIntro } from "./ed-kit";
import { Cols } from "./split";

type Own = "script" | "headline" | "kicker" | "intro" | "aboutTitle" | "aboutText" | "footerLine";
/** The studio's own texts, also editable under Pages; the same text in both places. */
const OWN: { id: string; title: string; where: string; fields: [Own, string, number, boolean?][] }[] = [
  { id: "c1", title: "First screen", where: "Home", fields: [["script", "Small line above", 40], ["headline", "Headline", 60], ["kicker", "Line under it", 80], ["intro", "Short introduction", 300, true]] },
  { id: "c2", title: "About the studio", where: "Home, About", fields: [["aboutTitle", "Title", 40], ["aboutText", "Text", 900, true]] },
  { id: "c3", title: "Line about the studio", where: "Bottom of the page", fields: [["footerLine", "One line", 160]] },
];
/** Parts the Gallery White look does not have, and the ones only it has. */
const NOT_MONO = new Set(["albums", "film", "stories", "reviews", "book", "end", "pPortfolio", "pAbout", "pContact", "c3"]);
/** Which page of the website shows a group (for the preview). */
export const PAGE_OF: Record<string, string> = { pPortfolio: "portfolio", pFilms: "films", pPackages: "packages", pAbout: "about", pReviews: "reviews", pFaq: "faq", pContact: "contact", pStories: "stories", pThanks: "thank-you", offer: "packages", list: "packages", form: "contact" };
export const groupOfWord = (key: string) => (key.startsWith("c:") ? OWN.find(g => g.fields.some(f => f[0] === key.slice(2)))?.id : WORD_GROUPS.find(g => key in g.words)?.id);

export function WordsTab({ content: c, theme, onWords, onText, onLang, focus, onFocusWord }: {
  content: SiteContent; theme: string;
  onWords: (w: SiteWordsOwn | undefined, key: string) => void; onText: (k: Own, v: string) => void; onLang: (l: "bn" | undefined) => void;
  /** A text pressed in the preview (n grows with each press) */ focus: { key: string; n: number } | null;
  /** The box being typed in: the preview shows where that text is */ onFocusWord: (key: string, group: string) => void;
}) {
  const words = c.words ?? {}, bn = c.lang === "bn", mono = theme === "mono";
  const [open, setOpen] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(0);
  if (focus && focus.n !== seen) { setSeen(focus.n); setQ(""); setOpen(groupOfWord(focus.key) ?? null); }
  useEffect(() => {
    if (!focus) return;
    const t = setTimeout(() => {
      const el = root.current?.querySelector<HTMLElement>(`[data-k="${CSS.escape(focus.key)}"]`);
      if (!el) return;
      el.scrollIntoView({ block: "center", behavior: "smooth" });
      el.focus({ preventScroll: true });
    }, 60);
    return () => clearTimeout(t);
  }, [focus]);

  const put = (key: string, v: string | false | undefined, how: string) => {
    const next = { ...words };
    if (v === undefined || v === "") delete next[key]; else next[key] = v;
    onWords(Object.keys(next).length ? next : undefined, `words.${key}.${how}`);
  };
  const count = Object.keys(words).length;
  const find = q.trim().toLowerCase();
  const hit = (key: string, label: string) => !find || [label, words[key] || "", usualWord(key), usualWord(key, "bn")].some(x => String(x).toLowerCase().includes(find));
  const groups = WORD_GROUPS.filter(g => (mono ? !NOT_MONO.has(g.id) : g.id !== "mono"));
  const own = OWN.filter(g => !(mono && NOT_MONO.has(g.id)));

  const word = (gid: string, key: string) => {
    const info = wordInfo(key), v = words[key], off = v === false, usual = usualWord(key, c.lang), lost = typeof v === "string" && v ? lostParts(key, v) : [];
    const id = `w-${key}`, label = info.label ?? usualWord(key);
    const box = { id, "data-k": key, value: typeof v === "string" ? v : "", placeholder: usual, disabled: off, maxLength: info.long ? 400 : 80, onFocus: () => onFocusWord(key, gid) };
    return (
      <div key={key} className="px-4 py-3">
        <div className="flex items-center gap-2 min-h-8">
          <label htmlFor={id} className={cn("text-[13px] font-semibold", off ? "text-[#8A8597] line-through" : "text-[#17151F]")}>{label}</label>
          {v !== undefined && !off && <span className="w-2 h-2 rounded-full bg-[#7D5CEF]" title="Changed" aria-label="Changed" />}
          <span className="ml-auto flex">
            {v !== undefined && !off && <button type="button" onClick={() => put(key, undefined, "off")} className="h-9 w-9 rounded-full hover:bg-[#F1EEF8] text-[#5F5A72] inline-flex items-center justify-center" aria-label={`${label}: back to the usual words`} title="Back to the usual words"><RotateCcw className="w-4 h-4" /></button>}
            {info.off && <button type="button" onClick={() => put(key, off ? undefined : false, "hide")} aria-pressed={off} className="h-9 w-9 rounded-full hover:bg-[#F1EEF8] text-[#5F5A72] inline-flex items-center justify-center" aria-label={off ? `Show: ${label}` : `Leave out: ${label}`} title={off ? "Show this line" : "Leave this line out"}>{off ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button>}
          </span>
        </div>
        {off ? <p className="text-[13px] text-[#5F5A72]">Not shown on the website.</p>
          : info.long ? <textarea {...box} rows={2} onChange={e => put(key, e.target.value.replace(/\n/g, " "), "text")} className={cn(inputCls, "h-auto min-h-[76px] py-2.5 leading-relaxed placeholder:text-[#77718C]")} />
          : <input {...box} onChange={e => put(key, e.target.value, "text")} className={cn(inputCls, "placeholder:text-[#77718C]")} />}
        {lost.length > 0 && <p className="mt-1.5 text-[12.5px] text-[#8A5200]" role="status">Keep {lost.join(" ")} in your words. The website puts the {lost.includes("{n}") ? "number" : "name or date"} there.</p>}
      </div>
    );
  };
  const fold = (id: string, title: string, where: string, changed: number, body: React.ReactNode) => {
    const isOpen = !!find || open === id;
    return (
      <div key={id}>
        <button type="button" aria-expanded={isOpen} onClick={() => setOpen(open === id ? null : id)} className="w-full min-h-[56px] px-4 py-2 flex items-center gap-2 text-left hover:bg-[#FBFAFE]">
          <span className="flex-1 min-w-0"><span className="block text-[14.5px] font-semibold text-[#17151F]">{title}</span><span className="block text-[12px] text-[#5F5A72]">{where}</span></span>
          {changed > 0 && <span className="h-6 px-2 rounded-full bg-[#F1EEF8] text-[12px] font-semibold text-[#5B3FD0] inline-flex items-center">{changed} changed</span>}
          {!find && <ChevronDown className={cn("w-5 h-5 text-[#5F5A72] transition-transform", isOpen && "rotate-180")} aria-hidden />}
        </button>
        {isOpen && <div className="pb-2 bg-[#FDFCFF] divide-y divide-[#F4F1FA]">{body}</div>}
      </div>
    );
  };
  const section = (main: boolean) => groups.filter(g => !!g.main === main).map(g => {
    const keys = Object.keys(g.words).filter(k => hit(k, g.words[k].label ?? ""));
    return keys.length ? fold(g.id, g.title, g.where, Object.keys(g.words).filter(k => k in words).length, keys.map(k => word(g.id, k))) : null;
  });
  const mainRows = section(true), smallRows = section(false);
  const ownRows = own.map(g => {
    const fs = g.fields.filter(([k, l]) => !find || l.toLowerCase().includes(find) || String(c[k] ?? "").toLowerCase().includes(find));
    return fs.length ? fold(g.id, g.title, g.where, 0, fs.map(([k, l, max, long]) => (
      <div key={k} className="px-4 py-3">
        <label htmlFor={`c-${k}`} className="block text-[13px] font-semibold text-[#17151F] mb-1.5">{l}</label>
        {long ? <textarea id={`c-${k}`} data-k={`c:${k}`} value={c[k] ?? ""} maxLength={max} onFocus={() => onFocusWord(`c:${k}`, g.id)} onChange={e => onText(k, e.target.value)} className={cn(inputCls, "h-auto min-h-[110px] py-2.5 leading-relaxed")} />
          : <input id={`c-${k}`} data-k={`c:${k}`} value={c[k] ?? ""} maxLength={max} onFocus={() => onFocusWord(`c:${k}`, g.id)} onChange={e => onText(k, e.target.value)} className={inputCls} />}
      </div>
    ))) : null;
  });
  const none = find && ![...ownRows, ...mainRows, ...smallRows].some(Boolean);

  return (
    <div ref={root}>
      <TabIntro icon={PenLine} title="Words" text="Every title and button can say what you want." />
      <p className="hidden lg:flex -mt-3 mb-5 px-1 gap-2 text-[13px] text-[#4A4658]"><MousePointerClick className="w-4 h-4 text-[#7D5CEF] flex-shrink-0 mt-0.5" aria-hidden />Press any text in the preview to change it.</p>
      <Sec icon={Languages} tone="teal" where="Every page" title="Language of the website" help="Menus, titles, buttons and the booking form change at once. What you wrote yourself stays as you wrote it.">
        <div className="px-4 py-3.5"><Seg label="Language of the website" value={bn ? "bn" : "en"} options={[["en", "English"], ["bn", "বাংলা"]]} onPick={v => onLang(v === "bn" ? "bn" : undefined)} /></div>
      </Sec>
      <label className="relative block mb-5"><Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5F5A72]" aria-hidden /><input type="search" aria-label="Find a text" placeholder="Find a text, like “Book us”" value={q} onChange={e => setQ(e.target.value)} className={cn(inputCls, "pl-10 bg-white shadow-[0_1px_4px_rgba(22,18,40,.08)]")} /></label>
      {none && <p className="mb-6 px-4 py-6 rounded-[18px] bg-white text-center text-[13.5px] text-[#5F5A72]">No text found. Try another word.</p>}
      <Cols left={(ownRows.some(Boolean) || mainRows.some(Boolean)) && (
        <Sec icon={PenLine} tone="violet" title="Titles and buttons" help="An empty box keeps the grey words."
          right={count ? <button type="button" onClick={async () => { if (await askConfirm({ title: "Bring back the usual words?", message: `${count} text${count > 1 ? "s" : ""} you changed go back to the website's own words. Your headline and texts under Pages stay.`, confirmLabel: "Bring back" })) onWords(undefined, "words.off"); }} className="h-9 px-3 rounded-full text-[13px] font-semibold text-[#5B3FD0] hover:bg-[#F1EEF8] inline-flex items-center gap-1.5 flex-shrink-0"><RotateCcw className="w-3.5 h-3.5" aria-hidden />Reset all</button> : undefined}>
          {ownRows}{mainRows}
        </Sec>
      )} right={smallRows.some(Boolean) && <Sec icon={PenLine} tone="slate" title="Small words" help="The booking form, prices and messages. Most studios leave these.">{smallRows}</Sec>} />
    </div>
  );
}
