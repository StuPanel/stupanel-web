"use client";
/**
 * The frame of the Face Search settings, for one gallery and for all galleries: the menu with "Find a setting", one page
 * at a time, and the phone beside it. On a phone: the list, then one page. Everything saves by itself.
 */
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertCircle, ArrowLeft, Check, ChevronRight, Eye, Loader2, Search, Undo2 } from "lucide-react";
import { useBackClose } from "@/lib/back-stack";
import type { FaceDetail, FaceSettings } from "@/lib/face";
import { useGoTo } from "./kit";
import { findSetting, nowOf, PAGES, type PageId, type View } from "./model";
import { PhoneSheet, PhoneSide } from "./phone";
import type { SaveView } from "./use-save";
import "./settings.css";

export function SaveNote({ v }: { v: SaveView }) {
  return (
    <div className="flex items-center gap-1.5 flex-none">
      <span role="status" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#6B6680] whitespace-nowrap">
        {v.state === "saving" ? <><Loader2 className="w-4 h-4 animate-spin" aria-hidden />Saving…</> : v.state === "error" ? <span className="text-[#B42335] inline-flex items-center gap-1.5"><AlertCircle className="w-4 h-4" aria-hidden />Not saved</span>
          : v.state === "saved" ? <><Check className="w-4 h-4 text-[#1F8A5B]" strokeWidth={3} aria-hidden />Saved</> : <span className="max-sm:hidden">Saves by itself</span>}
      </span>
      {v.state === "error" && <button type="button" onClick={v.retry} className="h-10 px-3 rounded-full text-[13px] font-bold text-[#5B3FD0] hover:bg-[#EEE8FD]">Try again</button>}
      {v.canUndo && v.state !== "error" && <button type="button" onClick={v.undo} className="h-10 px-3 rounded-full text-[13px] font-bold text-[#17151F] hover:bg-[#F1EEF8] inline-flex items-center gap-1.5"><Undo2 className="w-4 h-4" aria-hidden />Undo</button>}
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
export function SettingsFrame({ pages, page, onPage, title, g, s, studio, begin, view, slot, children }: {
  pages: PageId[]; /** null = nothing opened: the list on a phone, the first page on a computer */ page: PageId | null; onPage: (p: PageId | null) => void;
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
  useBackClose(page !== null && typeof window !== "undefined" && window.matchMedia("(max-width: 1023px)").matches, () => onPage(null));
  // A page starts at its top (a setting found by its name scrolls there itself).
  const jump = !!row;
  useEffect(() => { if (jump) return; work.current?.scrollTo({ top: 0 }); if (window.matchMedia("(max-width: 1023px)").matches) window.scrollTo({ top: 0 }); }, [page, jump]);

  const groups: { head?: string; items: PageId[] }[] = [];
  for (const p of pages) { const head = g ? PAGES[p].head : p === "mark" ? "In all galleries" : PAGES[p].head; if (head || !groups.length) groups.push({ head, items: [p] }); else groups[groups.length - 1].items.push(p); }
  const phone = { g, s, studio, views: info.views, view: shown, onView: see };
  const closePeek = useCallback(() => setPeek(false), []);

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
        <div className="lg:hidden sticky top-16 z-10 -mx-3 sm:-mx-4 px-3 sm:px-4 py-2 mb-3 flex items-center gap-3 sp-topbar">
          <button type="button" aria-label="Back to the list of settings" onClick={() => onPage(null)} className="w-11 h-11 rounded-full bg-white flex items-center justify-center flex-none shadow-[0_1px_3px_rgba(22,18,40,.12)]"><ArrowLeft className="w-4 h-4" aria-hidden /></button>
          <div className="flex-1 min-w-0"><p className="text-[14px] font-bold truncate">{title}</p></div>
          <SaveNote v={view} />
          <button type="button" className="fs-btn" onClick={() => setPeek(true)}>Preview</button>
        </div>
        <div className="fs-in" key={cur}>
          <div className="fs-h flex items-start gap-3">
            <div className="flex-1 min-w-0"><h1>{info.name}</h1><p>{info.sub}</p></div>
            <button type="button" className="fs-btn hidden lg:inline-flex min-[75rem]:!hidden mt-1" onClick={() => setPeek(true)}><Eye className="w-4 h-4" aria-hidden />Preview</button>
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
