"use client";
/**
 * The frame of the Face Search settings, for one gallery and for all galleries: the menu with "Find a setting", one page
 * at a time, and the phone beside it. On a phone: the list, then one page. Everything saves by itself.
 */
import { cn } from "@/lib/utils";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertCircle, ArrowLeft, Check, ChevronRight, Eye, Loader2, Search, Undo2 } from "lucide-react";
import { smooth } from "@/lib/smooth";
import type { FaceDetail, FaceSettings } from "@/lib/face";
import { useGoTo } from "./kit";
import { findSetting, nowOf, PAGES, type PageId, type View } from "./model";
import { PhoneSheet, PhoneSide } from "./phone";
import type { SaveView } from "./use-save";
import { StuckBar } from "@/components/ui/stuck-bar";
import "./settings.css";

export function SaveNote({ v }: { v: SaveView }) {
  return (
    <div className="flex items-center gap-1.5 flex-none">
      <span role="status" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#6B6680] whitespace-nowrap">
        {v.state === "saving" ? <><Loader2 className="w-4 h-4 animate-spin" aria-hidden />Saving…</> : v.state === "error" ? <span className="text-[#B42335] inline-flex items-center gap-1.5"><AlertCircle className="w-4 h-4" aria-hidden />{v.unsaved > 1 ? <>{v.unsaved}<span className="max-sm:hidden"> changes</span> not saved</> : "Not saved"}</span>
          : v.state === "saved" ? <><Check className="w-4 h-4 text-[#1F8A5B]" strokeWidth={3} aria-hidden />Saved</> : <span className="max-sm:hidden">Saves by itself</span>}
      </span>
      {v.state === "error" && <button type="button" onClick={v.retry} className="h-10 px-3 rounded-full text-[13px] font-bold text-[#5B3FD0] hover:bg-[#EEE8FD]">Try again</button>}
      {v.state === "error" && <button type="button" onClick={v.drop} title="Leave the settings as they are saved" className="h-10 px-3 rounded-full text-[13px] font-bold text-[#6B6680] hover:bg-[#F1EEF8]">Leave it</button>}
      {v.canUndo && <button type="button" onClick={v.undo} className={cn(v.state === "error" && "max-sm:hidden", "h-10 px-3 rounded-full text-[13px] font-bold text-[#17151F] hover:bg-[#F1EEF8] inline-flex items-center gap-1.5")}><Undo2 className="w-4 h-4" aria-hidden />Undo</button>}
    </div>
  );
}

function Find({ pages, go }: { pages: PageId[]; go: (p: PageId, row?: string) => void }) {
  const [q, setQ] = useState(""), [at, setAt] = useState(0), box = useId();
  const hits = findSetting(q, pages);
  const pick = (i: number) => { const h = hits[i]; if (h) { setQ(""); go(h.page, h.row); } };
  return (
    <div className="fs-find" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setQ(""); }}>
      <Search className="w-4 h-4" aria-hidden />
      <input type="search" role="combobox" aria-expanded={!!q.trim()} aria-controls={box} aria-autocomplete="list" aria-label="Find a setting" placeholder="Find a setting" value={q} autoComplete="off" className="fs-inp"
        onChange={e => { setQ(e.target.value); setAt(0); }}
        onKeyDown={e => {
          if (e.key === "Escape" && q) { e.stopPropagation(); setQ(""); }
          if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setAt(a => (hits.length ? (a + (e.key === "ArrowDown" ? 1 : -1) + hits.length) % hits.length : 0)); }
          if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); pick(at); }
        }} />
      {q.trim() && (
        <div id={box} role="listbox" aria-label="Settings" className="fs-found">
          {hits.map((h, i) => <button key={h.what} type="button" role="option" aria-selected={i === at} onMouseEnter={() => setAt(i)} onClick={() => pick(i)}><span className="fs-n block">{h.what}</span><span className="fs-d block !mt-0">{PAGES[h.page].name}</span></button>)}
          {!hits.length && <p className="fs-d p-3">Nothing found. Try “code”, “download” or “email”.</p>}
        </div>
      )}
    </div>
  );
}

export type Goto = (p: PageId, row?: string) => void;
export function SettingsFrame({ pages, page, onPage, onBack, title, g, s, studio, begin, view, slot, children }: {
  pages: PageId[]; /** null = nothing opened: the list on a phone, the first page on a computer */ page: PageId | null; onPage: (p: PageId | null) => void; /** The arrow over a page on a phone: the same place as the Back button */ onBack: () => void;
  /** Over the page's name on a phone */ title: string; g: FaceDetail | null; s: FaceSettings; studio: string; begin?: string; view: SaveView; /** Where the saving line sits in the page's own header */ slot: HTMLElement | null;
  children: (page: PageId, go: Goto, see: (v: View) => void) => React.ReactNode;
}) {
  const cur = page ?? pages[0], info = PAGES[cur];
  const [row, setRow] = useState<{ name: string; n: number } | null>(null);
  const [seen, setSeen] = useState<{ page: PageId; view: View }>({ page: cur, view: info.views[0] });
  const [peek, setPeek] = useState(false);
  const shown = seen.page === cur ? seen.view : info.views[0];
  const see = useCallback((v: View) => setSeen({ page: cur, view: v }), [cur]);
  const work = useRef<HTMLDivElement>(null);
  const go: Goto = (p, r) => { onPage(p); setRow(r ? { name: r, n: Date.now() } : null); };
  useGoTo(row);
  // A page starts at its top (a setting found by its name scrolls there itself).
  const jump = !!row;
  // Phones: the list comes back where it was left.
  const listAt = useRef(0), was = useRef(page);
  useEffect(() => {
    if (page) return;
    const keep = () => { if (!was.current) listAt.current = window.scrollY; };
    window.addEventListener("scroll", keep, { passive: true });
    return () => window.removeEventListener("scroll", keep);
  }, [page]);
  useLayoutEffect(() => {
    if (was.current === page) return;
    was.current = page;
    if (jump && page) return;
    work.current?.scrollTo({ top: 0 });
    if (window.matchMedia("(max-width: 1023px)").matches) {
      const top = page ? 0 : listAt.current;
      window.scrollTo({ top });
      // The browser's own Back puts the page at the top a moment later.
      if (top) requestAnimationFrame(() => window.scrollTo({ top }));
    }
  }, [page, jump]);

  const groups: { head?: string; items: PageId[] }[] = [];
  for (const p of pages) { const head = g ? PAGES[p].head : p === "mark" ? "In all galleries" : PAGES[p].head; if (head || !groups.length) groups.push({ head, items: [p] }); else groups[groups.length - 1].items.push(p); }
  const phone = { g, s, studio, views: info.views, view: shown, onView: see };
  const closePeek = useCallback(() => smooth(() => setPeek(false)), []), openPeek = () => smooth(() => setPeek(true));

  return (
    <div className="fs fs-body pv">
      <nav aria-label="Face Search settings" className={page ? "fs-menu max-lg:hidden" : "fs-menu"}>
        <Find pages={pages} go={go} />
        <div className="fs-list">
          {groups.map((x, i) => (
            <div key={i}>
              {x.head && <p className="fs-g">{x.head}</p>}
              <div className={`fs-block${!x.head && i === 0 ? " max-lg:mt-3" : ""}`}>
                {x.items.map(p => { const I = PAGES[p].icon; return (
                  <button key={p} type="button" className="fs-i" aria-current={p === cur ? "page" : undefined} onClick={() => go(p)}>
                    <I className="w-[19px] h-[19px]" aria-hidden /><span><b>{PAGES[p].name}</b><small>{nowOf(p, s, g, begin)}</small></span><ChevronRight className="go w-4 h-4" aria-hidden />
                  </button>
                ); })}
              </div>
            </div>
          ))}
        </div>
      </nav>
      <div ref={work} className={page ? "fs-work min-w-0" : "fs-work min-w-0 max-lg:hidden"}>
        <StuckBar className="under lg:hidden sticky top-16 z-10 -mx-3 sm:-mx-4 px-3 sm:px-4 py-2 mb-3 flex items-center gap-3">
          <button type="button" aria-label="Back" onClick={onBack} className="w-11 h-11 rounded-full bg-white flex items-center justify-center flex-none shadow-[0_1px_3px_rgba(22,18,40,.12)]"><ArrowLeft className="w-4 h-4" aria-hidden /></button>
          <div className="flex-1 min-w-0"><p className="text-[14px] font-bold truncate">{title}</p></div>
          <SaveNote v={view} />
          <button type="button" className={cn("fs-btn", view.state === "error" && "max-sm:hidden")} onClick={openPeek}>Preview</button>
        </StuckBar>
        <div className="fs-in" key={`${cur}|${view.drops}`}>
          <div className="fs-h flex items-start gap-3">
            <div className="flex-1 min-w-0"><h1>{info.name}</h1><p>{info.sub}</p></div>
            <button type="button" className="fs-btn hidden lg:inline-flex min-[75rem]:!hidden mt-1" onClick={openPeek}><Eye className="w-4 h-4" aria-hidden />Preview</button>
          </div>
          {children(cur, go, see)}
        </div>
      </div>
      <PhoneSide {...phone} />
      {peek && createPortal(<PhoneSheet {...phone} onClose={closePeek} />, document.body)}
      {slot && createPortal(<SaveNote v={view} />, slot)}
    </div>
  );
}

/** While it loads: the same shape, so nothing jumps when it comes. */
export function SettingsSkeleton() {
  const bar = "rounded-full bg-[#E9E5F1] animate-pulse";
  return (
    <div role="status" aria-label="Loading" className="fs lg:h-full lg:flex lg:flex-col">
      <div className="flex items-center gap-3 mb-4 lg:mb-0 lg:px-5 lg:py-2.5 lg:bg-white lg:border-b lg:border-[#EEEBF4] lg:flex-none"><span className={`${bar} w-11 h-11`} /><span className={`${bar} w-44 h-5`} /></div>
      <div className="fs-body pv">
        <div className="fs-menu">{Array.from({ length: 7 }, (_, i) => <span key={i} className="h-[46px] rounded-[13px] bg-white/70 animate-pulse max-lg:mb-2" />)}</div>
        <div className="fs-work max-lg:hidden"><div className="fs-in"><span className={`${bar} w-56 h-7`} /><span className="h-[300px] rounded-[20px] bg-white/80 animate-pulse" /></div></div>
      </div>
    </div>
  );
}
