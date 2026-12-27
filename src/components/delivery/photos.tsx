"use client";

/**
 * One album: all its photos, however many. Only the rows near the screen exist on the page, so 2,000 photos scroll
 * like 20. A handle on the side jumps through the day; Select picks some (or a whole hour) to save.
 */
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Check, Share } from "lucide-react";
import { cn } from "@/lib/utils";
import { PhotoViewer } from "@/components/photo-viewer";
import { bytesText, clock, count, HEAD_H, partsOf, picOf, rowsOf, type Album, type DeliveryFile, type Row } from "@/lib/delivery";
import { canShareFiles, getPhoto, isFew, isTouch, sizeOfPhotos, type Size } from "@/lib/delivery-save";
import { BackButton, FullPage, MAIN, Pic, PILL, QUIET } from "./kit";
import { SaveFew } from "./save-few";

const GAP = 3;
/** A phone keeps to 4096 px on the long side (a 45-megapixel picture can close the tab); a computer shows every pixel. */
const fullPx = () => (isTouch() ? 4096 : 0);
const wordFor = (f?: DeliveryFile) => (!isTouch() || (f?.w && f.h && Math.max(f.w, f.h) <= 4096) ? "Full quality" : "High quality");
const zoomPx = (f: DeliveryFile) => (isTouch() && (f.w ?? 9999) * (f.h ?? 9999) > 26e6 ? 4096 : 0);
/** Someone saving data, or on a very slow line, stays on the screen-size photo; zooming in still brings the sharp one. */
const lightLine = () => { const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection; return !!c?.saveData || /2g/.test(c?.effectiveType ?? ""); };
const AHEAD = 900;

const Cell = memo(function Cell({ f, x, w, h, on, picking, onTap, onHold }: { f: DeliveryFile; x: number; w: number; h: number; on: boolean; picking: boolean; onTap: (f: DeliveryFile) => void; onHold: (f: DeliveryFile) => void }) {
  const need = Math.max(w, h) * (typeof window === "undefined" ? 1 : Math.min(2, window.devicePixelRatio || 1));
  return (
    <button type="button" onClick={() => onTap(f)} onContextMenu={e => { if (isTouch()) { e.preventDefault(); onHold(f); } }} aria-pressed={picking ? on : undefined} aria-label={picking ? `${on ? "Leave out" : "Pick"} ${f.name}` : `Open ${f.name}`}
      style={{ left: x, width: w, height: h }} className={cn("absolute top-0 overflow-hidden [-webkit-touch-callout:none] select-none", picking && on ? "bg-[#CFE2DD]" : "bg-[#DCE6E3]")}>
      <Pic id={f.id} px={need > 1100 ? 1600 : need > 520 ? 900 : 480} eager className={cn("absolute inset-0 w-full h-full !transition-[opacity,transform,border-radius] !duration-200", picking && on && "scale-[.88] rounded-[14px]")} />
      {picking && (on
        ? <span className="absolute right-2 top-2 w-7 h-7 rounded-full bg-[#0B7F60] text-white flex items-center justify-center"><Check className="w-4 h-4" strokeWidth={3} /></span>
        : <span className="absolute right-2 top-2 w-6 h-6 rounded-full border-2 border-white bg-[#0B1F1B]/25" />)}
    </button>
  );
});

export function AlbumPage({ albums, start, onClose, onSaveMany }: {
  albums: Album[]; start: string; onClose: () => void;
  /** Too many to hand over one by one: open the page that saves many. */
  onSaveMany: (list: DeliveryFile[], size: Size, title: string) => void;
}) {
  const [key, setKey] = useState(start);
  const album = albums.find(a => a.key === key) ?? albums[0];
  const parts = useMemo(() => partsOf(album.photos), [album]);
  const flat = useMemo(() => parts.flatMap(p => p.photos), [parts]);
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  const [size, setSize] = useState<Size>("full");
  const [open, setOpen] = useState<number | null>(null);

  // ── Size and scroll ──
  const page = useRef<HTMLDivElement>(null), body = useRef<HTMLDivElement>(null), tabs = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [view, setView] = useState({ top: 0, h: 900 });
  useLayoutEffect(() => {
    const el = body.current; if (!el) return;
    const read = () => setWidth(el.clientWidth);
    read();
    const o = new ResizeObserver(read); o.observe(el);
    return () => o.disconnect();
  }, []);
  const wide = width >= 640;
  const { rows, height } = useMemo(() => (width ? rowsOf(parts, width, GAP, wide ? (width > 1100 ? 270 : 220) : 150, !wide) : { rows: [] as Row[], height: 0 }), [parts, width, wide]);

  const offset = () => (body.current && page.current ? body.current.getBoundingClientRect().top - page.current.getBoundingClientRect().top + page.current.scrollTop : 0);
  const frame = useRef(0);
  const onScroll = useCallback(() => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const p = page.current; if (!p) return;
      setView(v => { const top = p.scrollTop - offset(); return Math.abs(v.top - top) < 60 && v.h === p.clientHeight ? v : { top, h: p.clientHeight }; });
    });
  }, []);
  useEffect(() => {
    const p = page.current; if (!p) return;
    onScroll(); p.addEventListener("scroll", onScroll, { passive: true }); window.addEventListener("resize", onScroll);
    return () => { p.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); if (frame.current) cancelAnimationFrame(frame.current); frame.current = 0; };
  }, [onScroll]);
  function choose(k: string) { setKey(k); page.current?.scrollTo({ top: 0 }); setView(v => ({ ...v, top: 0 })); }
  useEffect(() => { tabs.current?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "center" }); }, [key]);

  const shown = rows.filter(r => r.top + r.height > view.top - AHEAD && r.top < view.top + view.h + AHEAD);

  // ── Picking ──
  const picks = useMemo(() => albums.flatMap(a => a.photos).filter(f => picked.has(f.id)), [albums, picked]);
  const toggle = useCallback((list: DeliveryFile[], on?: boolean) => setPicked(old => {
    const s = new Set(old), put = on ?? !list.every(f => s.has(f.id));
    for (const f of list) if (put) s.add(f.id); else s.delete(f.id);
    return s;
  }), []);
  const at = useMemo(() => new Map(flat.map((f, i) => [f.id, i])), [flat]);
  const held = useRef(0);
  const onTap = useCallback((f: DeliveryFile) => { if (Date.now() - held.current < 500) return; if (picking) toggle([f]); else setOpen(at.get(f.id) ?? 0); }, [picking, toggle, at]);
  const onHold = useCallback((f: DeliveryFile) => { held.current = Date.now(); navigator.vibrate?.(12); setPicking(true); toggle([f], true); }, [toggle]);
  const stop = () => { setPicking(false); setPicked(new Set()); };

  const bigSize = bytesText(sizeOfPhotos(picks, "full")), smallSize = bytesText(sizeOfPhotos(picks, "phone"));
  const cta = picks.length ? `Save ${count(picks.length, "photo")}` : "Tap the photos you want";
  const cur = open !== null ? flat[open] : null;

  return (
    <FullPage label={`${album.name}, ${count(album.photos.length, "photo")}`} onClose={onClose} scroller={page}>
      <header className="sticky top-0 z-20 bg-[#F4F7F6]/92 backdrop-blur-xl">
        <div className="max-w-[1480px] mx-auto px-4 sm:px-6 pt-3 pb-2.5 flex items-center gap-3">
          <BackButton onClick={onClose} />
          <div className="flex-1 min-w-0">
            <h1 className="text-[18px] sm:text-[20px] font-bold leading-tight truncate">{picking ? "Pick photos" : album.name}</h1>
            <p className="text-[13px] text-[#4A6762] tabular-nums truncate">{picking ? (picks.length ? `${count(picks.length, "photo")} picked` : "Tap the ones you want") : [album.under, count(album.photos.length, "photo")].filter(Boolean).join(", ")}</p>
          </div>
          {picking && <button type="button" onClick={() => toggle(flat)} aria-label={flat.every(f => picked.has(f.id)) ? "Pick none" : `Pick all ${flat.length}`} className={cn(QUIET, "max-sm:px-4")}>{flat.every(f => picked.has(f.id)) ? "None" : "All"}<span className={cn("hidden tabular-nums", !flat.every(f => picked.has(f.id)) && "sm:inline")}>{flat.length.toLocaleString("en-US")}</span></button>}
          <button type="button" onClick={() => (picking ? stop() : setPicking(true))} className={QUIET}>{picking ? "Cancel" : "Select"}</button>
        </div>
        {albums.length > 1 && (
          <div ref={tabs} className="max-w-[1480px] mx-auto px-4 sm:px-6 pb-2.5 flex gap-2 overflow-x-auto no-scrollbar">
            {albums.map(a => (
              <button key={a.key} type="button" onClick={() => choose(a.key)} aria-current={a.key === album.key ? "page" : undefined}
                className={cn("h-10 px-4 rounded-full text-[14px] font-semibold whitespace-nowrap flex-shrink-0 transition-colors", a.key === album.key ? "bg-[#0F2E2A] text-white" : "bg-white hover:bg-[#EEF4F2]")}>
                {a.name}{a.under && albums.some(b => b !== a && b.name === a.name) ? `, ${a.under}` : ""}
              </button>
            ))}
          </div>
        )}
      </header>

      <div className={cn("max-w-[1480px] mx-auto sm:px-6", picking ? "pb-56" : "pb-16")}>
        <div ref={body} className="relative" style={{ height: height || "60vh" }}>
          {shown.map(r => (
            <div key={`${album.key}:${r.top}`} className="absolute inset-x-0" style={{ top: r.top, height: r.height }}>
              {r.label ? (
                <div className="h-full px-4 sm:px-0 flex items-end justify-between pb-1.5" style={{ height: HEAD_H }}>
                  <h2 className="text-[14px] font-bold leading-[30px]">{r.label}</h2>
                  {picking && <button type="button" onClick={() => toggle(parts[r.part].photos)} className="h-11 -mb-1.5 px-1 text-[13px] font-bold text-[#0B7F60]">{parts[r.part].photos.every(f => picked.has(f.id)) ? "Pick none" : `Pick all ${parts[r.part].photos.length}`}</button>}
                </div>
              ) : r.cells.map(c => <Cell key={c.f.id} f={c.f} x={c.x} w={c.w} h={r.height} on={picked.has(c.f.id)} picking={picking} onTap={onTap} onHold={onHold} />)}
            </div>
          ))}
        </div>
      </div>

      {height > view.h * 4 && <Jump page={page} body={body} rows={rows} view={view} height={height} flat={flat} at={at} low={picking} />}

      {picking && (
        <div className="fixed z-30 inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-[430px] rounded-[28px] bg-white p-3.5 shadow-[0_24px_48px_-16px_rgba(15,46,42,.5)]">
          <SizePick size={size} onSize={setSize} small={picks.length ? `About ${smallSize}` : "Quick to send"} full={picks.length ? bigSize : "For printing"} />
          <div className="mt-3 flex">
            {picks.length && !isFew(picks, size)
              ? <button type="button" onClick={() => onSaveMany(picks, size, count(picks.length, "photo"))} className={cn(MAIN, "w-full")}>{cta}</button>
              : <SaveFew key={`${size}:${picks.map(f => f.id).join()}`} list={picks} size={size} label={cta} className={MAIN} />}
          </div>
        </div>
      )}

      {cur && open !== null && (
        <div data-over-page>
          <PhotoViewer count={flat.length} index={open} onIndex={setOpen} onClose={() => setOpen(null)}
            src={picOf(cur.id, 1600)} srcAt={i => (flat[i] ? picOf(flat[i].id, 1600) : "")} thumbAt={i => (flat[i] ? picOf(flat[i].id, 480) : "")} zoomAt={i => (flat[i] ? picOf(flat[i].id, zoomPx(flat[i])) : "")} fullAt={lightLine() ? undefined : i => (flat[i] ? picOf(flat[i].id, fullPx()) : "")} fullWord={wordFor(cur)}
            preload={[flat[open + 1], flat[open + 2], flat[open - 1]].filter(Boolean).map(f => picOf(f!.id, 1600))}
            title={album.name} sub={clock(cur.taken) || undefined}
            top={
              <button type="button" aria-pressed={picked.has(cur.id)} aria-label={picked.has(cur.id) ? "Picked. Tap to leave it out" : "Pick this photo"} onClick={() => { setPicking(true); toggle([cur]); }}
                className={cn("w-10 h-10 rounded-full flex items-center justify-center transition", picked.has(cur.id) ? "bg-[#0B7F60]" : "bg-white/10 hover:bg-white/20")}><Check className="w-5 h-5" strokeWidth={2.6} /></button>
            }
            footer={<ViewerBar key={cur.id} f={cur} />} />
        </div>
      )}
    </FullPage>
  );
}

export function SizePick({ size, onSize, small, full }: { size: Size; onSize: (s: Size) => void; small: string; full: string }) {
  return (
    <div role="group" aria-label="Photo size" className="flex gap-1 p-1 rounded-[18px] bg-[#EEF4F2]">
      {([["phone", "Phone size", small], ["full", "Full size", full]] as const).map(([k, t, s]) => (
        <button key={k} type="button" onClick={() => onSize(k)} aria-pressed={size === k} className={cn("flex-1 h-[52px] rounded-[14px] transition-colors", size === k && "bg-white shadow-[0_1px_3px_rgba(15,46,42,.14)]")}>
          <span className="block text-[14px] font-bold leading-tight">{t}</span>
          <span className="block text-[12px] font-semibold text-[#4A6762] tabular-nums">{s}</span>
        </button>
      ))}
    </div>
  );
}

function ViewerBar({ f }: { f: DeliveryFile }) {
  const [file, setFile] = useState<File | null>(null);
  const [can] = useState(canShareFiles);
  // Fetched while the person looks at the photo, so Share opens at once (phones need the tap itself).
  useEffect(() => {
    if (!can) return;
    const c = new AbortController();
    const t = setTimeout(() => { getPhoto(f, "phone", { signal: c.signal }).then(r => setFile(new File([r.blob], r.name, { type: r.blob.type }))).catch(() => undefined); }, 500);
    return () => { clearTimeout(t); c.abort(); };
  }, [f, can]);
  const btn = cn(PILL, "h-[52px] px-5 text-[15px]");
  return (
    <div className="max-w-md mx-auto flex items-start gap-2.5">
      {can && <button type="button" disabled={!file} onClick={() => { if (file) navigator.share({ files: [file] }).catch(() => undefined); }} className={cn(btn, "flex-1 bg-white/15 hover:bg-white/25 text-white")}><Share className="w-[18px] h-[18px]" aria-hidden="true" />Share</button>}
      <SaveFew list={[f]} size="full" label="Save photo" dark className={cn(btn, "bg-white hover:bg-white/90 text-[#0F2E2A]")} />
    </div>
  );
}

/** The handle on the right: drag it to go through a long album; it says the time (or the photo's number) there. */
function Jump({ page, body, rows, view, height, flat, at, low }: { page: React.RefObject<HTMLDivElement | null>; body: React.RefObject<HTMLDivElement | null>; rows: Row[]; view: { top: number; h: number }; height: number; flat: DeliveryFile[]; at: Map<string, number>; low: boolean }) {
  const rail = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState(false);
  const [seen, setSeen] = useState(false);
  // It shows while the page moves and goes away again.
  const first = useRef(true);
  useEffect(() => { if (first.current || view.top < 20) { first.current = false; return; } setSeen(true); if (drag) return; const t = setTimeout(() => setSeen(false), 1600); return () => clearTimeout(t); }, [view.top, drag]);
  const max = Math.max(1, height - view.h + 60);
  const share = Math.min(1, Math.max(0, view.top / max));
  const row = rows.find(r => r.cells.length > 0 && r.top + r.height > view.top + 40) ?? rows[rows.length - 1];
  const f = row?.cells[0]?.f;
  const word = f ? (clock(f.taken) && rows.some(r => r.label) ? clock(f.taken) : `${((at.get(f.id) ?? 0) + 1).toLocaleString("en-US")} of ${flat.length.toLocaleString("en-US")}`) : "";
  const to = (y: number) => {
    const r = rail.current?.getBoundingClientRect(), p = page.current, b = body.current; if (!r || !p || !b) return;
    const start = b.getBoundingClientRect().top - p.getBoundingClientRect().top + p.scrollTop;
    p.scrollTo({ top: start + Math.min(1, Math.max(0, (y - r.top - 22) / (r.height - 44))) * max });
  };
  return (
    <div ref={rail} className={cn("fixed right-0 top-32 w-3 z-20 pointer-events-none", low ? "bottom-56" : "bottom-10")}>
      <div role="slider" aria-label="Go through the album" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)} aria-valuetext={word} tabIndex={0}
        onKeyDown={e => { const d = e.key === "ArrowDown" || e.key === "PageDown" ? 1 : e.key === "ArrowUp" || e.key === "PageUp" ? -1 : 0; if (d) { e.preventDefault(); page.current?.scrollBy({ top: d * view.h }); } }}
        onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); setDrag(true); }} onPointerMove={e => { if (drag) to(e.clientY); }} onPointerUp={() => setDrag(false)} onPointerCancel={() => setDrag(false)}
        style={{ top: `calc(${share * 100}% - ${share * 44}px)` }}
        className={cn("absolute right-1.5 h-11 px-4 rounded-full bg-[#0B1F1B] text-white text-[14px] font-bold tabular-nums whitespace-nowrap flex items-center shadow-[0_8px_24px_-8px_rgba(0,0,0,.6)] touch-none cursor-grab transition-opacity duration-300 focus-visible:opacity-100 focus-visible:pointer-events-auto",
          seen || drag ? "opacity-100 pointer-events-auto" : "opacity-0")}>{word}</div>
    </div>
  );
}
