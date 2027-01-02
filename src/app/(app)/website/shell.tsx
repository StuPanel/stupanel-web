"use client";
/** The frame of the Website editor: its own menu, the bar on top, the list of changes before Publish, "find a setting" and the phone's menu. */
import { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ChevronRight, Copy, ExternalLink, Loader2, Search, Undo2, X } from "lucide-react";
import { inputCls } from "@/components/ui/form-kit";
import { cn } from "@/lib/utils";
import type { Change } from "./changes";
import type { DraftNow } from "./draft-keeper";
import { GROUPS, TABS, findSettings, groupOf, type GroupId, type Tab } from "./tabs";

export type MenuProps = { tab: Tab | null; go: (t: Tab, part?: string) => void; counts: Partial<Record<Tab, number>>; changed: Set<Tab>; photos: { n: number; max: number } };
const Dot = () => <span className="we-new" role="img" aria-label="Changed, not online yet" title="Changed, not online yet" />;

/** Type a word ("logo", "price", "domain") and go to where it is changed. */
export function FindSetting({ go, className }: { go: (t: Tab, part?: string) => void; className?: string }) {
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0), box = useId();
  const hits = useMemo(() => findSettings(q), [q]);
  const pick = (i: number) => { const h = hits[i]; if (!h) return; setQ(""); go(h.tab, h.part); };
  return (
    <div className={cn("relative", className)} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setQ(""); }}>
      <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#6B6680] pointer-events-none" aria-hidden />
      <input type="search" role="combobox" aria-expanded={!!q.trim()} aria-controls={box} aria-autocomplete="list" aria-label="Find a setting" placeholder="Find a setting" value={q}
        onChange={e => { setQ(e.target.value); setAt(0); }}
        onKeyDown={e => {
          if (e.key === "Escape" && q) { e.stopPropagation(); setQ(""); }
          if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setAt(a => (hits.length ? (a + (e.key === "ArrowDown" ? 1 : -1) + hits.length) % hits.length : 0)); }
          if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); pick(at); }
        }}
        className={cn(inputCls, "!h-9 max-lg:!h-11 !pl-9 !text-[14px] !rounded-[10px]")} />
      {q.trim() && (
        <div id={box} role="listbox" aria-label="Settings" className="absolute z-40 left-0 top-[calc(100%+6px)] w-[300px] max-lg:w-full max-w-[calc(100vw-32px)] bg-white rounded-[14px] p-1.5" style={{ boxShadow: "var(--we-pop), 0 0 0 1px var(--we-line2)" }}>
          {hits.map((h, i) => { const T = TABS[h.tab]; return (
            <button key={h.what} type="button" role="option" aria-selected={i === at} onMouseEnter={() => setAt(i)} onClick={() => pick(i)} className={cn("w-full text-left min-h-11 px-3 py-1.5 rounded-[10px] flex items-center gap-3", i === at && "bg-[#F1EEF8]")}>
              <T.icon className="w-[17px] h-[17px] text-[#6B6680]" aria-hidden /><span className="min-w-0"><span className="block text-[14px] font-semibold truncate">{h.what}</span><span className="block we-cap !font-medium truncate">{T.name}</span></span>
            </button>
          ); })}
          {!hits.length && <p className="px-3 py-3 we-help">Nothing found. Try another word, like “logo” or “price”.</p>}
        </div>
      )}
    </div>
  );
}

export function SideMenu({ tab, go, counts, changed, photos }: MenuProps) {
  const here = tab ? groupOf(tab) : null;
  // Only the group in use is open; Pages when none is.
  const [own, setOwn] = useState<{ tab: Tab | null; open: GroupId | null }>({ tab, open: here ?? "pages" });
  if (own.tab !== tab) setOwn({ tab, open: here ?? own.open });
  const item = (t: Tab) => { const T = TABS[t]; return (
    <button key={t} type="button" onClick={() => go(t)} aria-current={tab === t ? "page" : undefined} className={cn("we-mi", tab === t && "on")}>
      <T.icon className="w-[17px] h-[17px]" aria-hidden /><span className="truncate">{T.name}</span>{changed.has(t) && <Dot />}{counts[t] !== undefined && <b>{counts[t]}</b>}
    </button>
  ); };
  return (
    <nav aria-label="Website" className="we-menu hidden lg:flex w-[212px] xl:w-[232px] flex-none">
      <div className="px-3 pt-4 pb-1"><h2 className="px-2.5 pb-3 text-[16px] leading-[22px] font-bold">Website</h2><FindSetting go={go} /></div>
      <div className="we-mlist">
        {item("overview")}{item("visitors")}
        {GROUPS.map(g => {
          const open = own.open === g.id;
          return (
            <div key={g.id}>
              <button type="button" className="we-mg" aria-expanded={open} onClick={() => setOwn({ tab, open: open ? null : g.id })}>
                <span className="inline-flex items-center gap-2">{g.name}{!open && g.tabs.some(t => changed.has(t)) && <Dot />}</span><ChevronRight className={cn("w-4 h-4 transition-transform", open && "rotate-90")} aria-hidden />
              </button>
              {open && g.tabs.map(item)}
            </div>
          );
        })}
      </div>
      <button type="button" onClick={() => go("photos")} aria-current={tab === "photos" ? "page" : undefined} className={cn("we-meter", tab === "photos" && "on")}>
        <span className="flex justify-between gap-2"><span className="inline-flex items-center gap-2">All photos{changed.has("photos") && <Dot />}</span><span className="tabular-nums text-[#6B6680]">{photos.n.toLocaleString("en-US")} of {photos.max.toLocaleString("en-US")}</span></span>
        <span className="h-[5px] rounded-full bg-[#E4E0EC] block overflow-hidden"><span className={cn("block h-full rounded-full", photos.n > photos.max ? "bg-[#D98A1F]" : "bg-[#7D5CEF]")} style={{ width: `${Math.min(100, Math.max(photos.n ? 2 : 0, (photos.n / Math.max(1, photos.max)) * 100))}%` }} /></span>
      </button>
    </nav>
  );
}

/** Phones: every page as a list. */
export function PhoneMenu({ go, counts, changed, photos }: MenuProps) {
  const row = (t: Tab, more?: string) => { const T = TABS[t]; return (
    <button key={t} type="button" onClick={() => go(t)} className="we-phrow active:bg-[#FAF9FC]">
      <T.icon className="w-[19px] h-[19px] text-[#6B6680]" aria-hidden /><span className="flex-1 min-w-0 we-name truncate">{T.name}</span>{changed.has(t) && <Dot />}
      <span className="we-help tabular-nums">{more ?? counts[t] ?? ""}</span><ChevronRight className="w-[18px] h-[18px] text-[#8A8599]" aria-hidden />
    </button>
  ); };
  return (
    <nav aria-label="Website" className="grid gap-5">
      <FindSetting go={go} />
      <div className="we-box overflow-hidden">{row("overview")}{row("visitors")}</div>
      {GROUPS.map(g => <section key={g.id}><h2 className="we-help !font-semibold px-1 mb-2">{g.name}</h2><div className="we-box overflow-hidden">{g.tabs.map(t => row(t))}{g.id === "pages" && row("photos", `${photos.n.toLocaleString("en-US")} of ${photos.max.toLocaleString("en-US")}`)}</div></section>)}
    </nav>
  );
}

export type Status = { kind: "ok" | "off" | "bad" | "wait"; text: string };
export const StatusPill = ({ s }: { s: Status }) => <span className={cn("we-pill", s.kind)}><i aria-hidden="true" />{s.text}</span>;

export type PublishInfo = { busy: boolean; /** Never published */ fresh: boolean; /** Taken offline by the studio */ off: boolean; dirty: boolean; /** How many changes */ n: number };
export type PublishState = PublishInfo & {
  status: Status; draft: DraftNow; list: Change[];
  onPublish: () => void; onOnline: () => void; onUndoOne: (c: Change) => void; onRemoveAll: () => void; go: (t: Tab) => void; /** Things still to finish (a first publish) */ left: string[];
};
/** The one main button: what it does now, and its words. */
export const mainLabel = (p: PublishInfo) => (p.off ? "Put it online" : p.fresh ? "Publish website" : !p.dirty ? "Published" : p.n ? `Publish ${p.n} change${p.n > 1 ? "s" : ""}` : "Publish changes");
export const mainOff = (p: PublishInfo) => p.busy || (!p.off && !p.fresh && !p.dirty);

/** Only what StuPanel answered is called saved. */
export const savedWords = (p: Pick<PublishState, "draft" | "fresh" | "dirty">) => (p.draft.state === "clash" || p.draft.state === "failed" || p.draft.why ? "Not saved yet" : p.draft.state !== "saved" ? "Saving…" : p.fresh || p.dirty ? "Draft saved" : "Everything is published");

/** Every change since the last publish; each can be taken back by itself. */
export function PublishSheet({ p, onClose, className }: { p: PublishState; onClose: () => void; className?: string }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    root.current?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [onClose]);
  const n = p.n;
  return (
    <>
      <div className="fixed inset-0 z-[41] max-lg:z-[61] max-lg:bg-[#17151F]/45" onClick={onClose} aria-hidden="true" />
      <div ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Publish" className={cn("we-pop we-sheet !outline-none", className)}>
        <div className="px-5 pt-[18px] pb-3.5 flex items-start gap-3">
          <div className="flex-1 min-w-0">
            <h2 className="text-[16px] leading-[22px] font-semibold">{p.fresh ? "Put your website online" : n ? `${n} change${n > 1 ? "s" : ""} not online yet` : "Changes not online yet"}</h2>
            <p className="we-help mt-0.5">{p.fresh ? "Everyone with the link can open it, and booking requests arrive in your Leads." : "Visitors see these after you publish."}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="we-ico -mr-2 -mt-1.5"><X className="w-[18px] h-[18px]" aria-hidden /></button>
        </div>
        {p.fresh && p.left.length > 0 && (
          <div className="mx-5 mb-4 rounded-[12px] bg-[#FFF3E0] text-[#7A4B00] px-3.5 py-3 text-[13px] leading-[19px]"><b className="font-semibold">You can finish these later:</b> {p.left.join(", ")}.</div>
        )}
        {!p.fresh && n > 0 && (
          <div className="max-h-[min(360px,46dvh)] overflow-y-auto">
            {p.list.map(c => (
              <div key={c.id} className="we-chg">
                <button type="button" onClick={() => { onClose(); p.go(c.tab); }} className="flex-1 min-w-0 text-left group"><span className="block text-[14px] font-semibold group-hover:text-[#5B3FD0]">{c.what}</span><span className="block we-help truncate">{TABS[c.tab].name}{c.now ? `: ${c.now}` : ""}</span></button>
                <button type="button" onClick={() => p.onUndoOne(c)} aria-label={`Undo: ${c.what}${c.now ? `, ${c.now}` : ""}`} className="we-btn quiet sm">Undo</button>
              </div>
            ))}
          </div>
        )}
        <div className="px-5 py-3.5 border-t border-[#EEEBF4] flex flex-wrap items-center justify-end gap-2 max-lg:pb-[calc(env(safe-area-inset-bottom)+16px)]">
          {!p.fresh && <button type="button" disabled={p.busy} onClick={() => { onClose(); p.onRemoveAll(); }} className="we-btn quiet !text-[#B42335] hover:!bg-[#FDECEF] mr-auto -ml-3">Undo all</button>}
          <button type="button" onClick={onClose} className="we-btn plain">Not yet</button>
          <button type="button" disabled={p.busy} onClick={() => { onClose(); p.onPublish(); }} className="we-btn main">Publish now</button>
        </div>
      </div>
    </>
  );
}

export function TopBar({ p, url, slug, onCopy, undoable, onUndo, open, setOpen }: { p: PublishState; url: string; slug: string; onCopy: () => void; undoable: number; onUndo: () => void; open: boolean; setOpen: (v: boolean) => void }) {
  const host = url.replace(/^https?:\/\//, ""), live = !p.fresh && !p.off;
  return (
    <div className="we-top hidden lg:flex">
      <div className="flex items-center gap-2 min-w-0">
        <StatusPill s={p.status} />
        {live ? <a href={url} target="_blank" rel="noopener noreferrer" title={`Open ${host}`} className="ml-1 font-semibold truncate hover:underline">{host}</a> : <span className="ml-1 font-semibold truncate text-[#6B6680]">{host}</span>}
        <button type="button" onClick={onCopy} className="we-ico" aria-label="Copy the link" title="Copy the link"><Copy className="w-4 h-4" aria-hidden /></button>
      </div>
      <div className="flex items-center gap-2 flex-none">
        <span className={cn("we-help mr-1", p.draft.state === "saved" && "hidden xl:inline", (p.draft.why || p.draft.state === "clash") && "!text-[#A3243F] !font-semibold")} role="status">{savedWords(p)}</span>
        <button type="button" disabled={!undoable || p.busy} onClick={onUndo} className="we-ico" aria-label="Undo the last change" title="Undo the last change"><Undo2 className="w-[18px] h-[18px]" aria-hidden /></button>
        <a href={live && !p.dirty ? url : `/site/${slug}?preview=1`} target="_blank" rel="noopener noreferrer" className="we-btn plain"><ExternalLink className="w-4 h-4" aria-hidden />{live && !p.dirty ? "View website" : "View draft"}</a>
        <button type="button" disabled={mainOff(p)} onClick={() => (p.off ? p.onOnline() : setOpen(!open))} aria-haspopup={p.off ? undefined : "dialog"} aria-expanded={p.off ? undefined : open} className="we-btn main">{p.busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />}{mainLabel(p)}</button>
      </div>
      {open && <PublishSheet p={p} onClose={() => setOpen(false)} />}
    </div>
  );
}

/** Something about the whole website that needs the studio's eyes: changed elsewhere, or not visible to visitors. */
export function Alert({ title, children, actions, red }: { title: string; children: React.ReactNode; actions?: React.ReactNode; red?: boolean }) {
  return (
    <div role="alert" className={cn("px-4 lg:px-6 py-3 flex flex-wrap items-center gap-x-4 gap-y-2.5 border-b max-lg:rounded-[16px] max-lg:border max-lg:mb-4", red ? "bg-[#FFF1F4] border-[#F3C9D2] text-[#5A1F2C]" : "bg-[#FFF8EA] border-[#F2D9A6] text-[#5A4A22]")}>
      <AlertTriangle className={cn("w-5 h-5", red ? "text-[#C2304F]" : "text-[#B45309]")} aria-hidden />
      <p className="flex-1 basis-[240px] text-[13px] leading-[19px]"><b className="block text-[14px]">{title}</b>{children}</p>
      {actions && <div className="flex gap-2 flex-wrap">{actions}</div>}
    </div>
  );
}
export const PlanLink = () => <Link href="/billing" className="font-semibold underline">See Plan &amp; billing</Link>;
