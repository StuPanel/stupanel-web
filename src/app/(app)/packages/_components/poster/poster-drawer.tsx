"use client";

/**
 * The package poster (Faisal 8/9-DEC-2026; design boards "Poster", "PosterLook", "PhonePoster").
 * Left: the poster itself (the same drawing that is downloaded). Right: Arrange (layout, parts in order,
 * show / hide, own note), Look (photo, colours, lettering, corners, text size) and Size.
 * Changes save by themselves. "Use this design for all my packages" (on by default) shares the look with every
 * package; each package keeps its own photo. Owners and managers with the Packages area can use it.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import { ArrowDown, ArrowUp, Building2, Check, Download, GripVertical, ImageIcon, Images, Loader2, MapPin, MessageSquareText, Move, Package, QrCode, Share2, Tag, Users, X } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { notify } from "@/components/feedback";
import { Hint } from "@/components/ui/hint";
import type { CoverFocus } from "@/lib/cover-focus";
import type { Pkg } from "../summary";
import { DEFAULT_DESIGN, POSTER_PARTS, SIZES, THEME_SWATCH, drawComparison, drawPoster, setPosterFont, type PosterContent, type PosterDesign, type PosterPart } from "./draw";
import { compareLines, getsText, kickerText, priceText, teamRows } from "./content";

type Info = {
  design: PosterDesign; shared: boolean;
  photo: { url: string; sm: string; w: number; h: number; focus: CoverFocus } | null;
  studio: { name: string; logoUrl: string | null; phone: string | null; address: string | null };
  link: string | null; canHideMark: boolean;
};

const PARTS: Record<PosterPart, { label: string; icon: React.ElementType }> = {
  studio: { label: "Studio and logo", icon: Building2 },
  photo: { label: "Photo", icon: ImageIcon },
  name: { label: "Package name", icon: Package },
  team: { label: "Team for each day", icon: Users },
  gets: { label: "What the client gets", icon: Check },
  price: { label: "Price", icon: Tag },
  contact: { label: "Phone and address", icon: MapPin },
  qr: { label: "QR code", icon: QrCode },
  note: { label: "Your own note", icon: MessageSquareText },
};
const LAYOUTS: { id: PosterDesign["layout"]; label: string }[] = [
  { id: "top", label: "Photo on top" }, { id: "full", label: "Full photo" }, { id: "beside", label: "Photo beside" }, { id: "none", label: "No photo" },
];

const loadImage = (src: string, cors: boolean) => new Promise<HTMLImageElement | null>(res => {
  const img = new Image();
  if (cors) img.crossOrigin = "anonymous";
  img.onload = () => res(img); img.onerror = () => res(null);
  img.src = src;
});
/** The app's font under the name next/font gave it (the canvas needs the real name). */
function useAppFont() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const fam = getComputedStyle(document.documentElement).getPropertyValue("--font-jakarta").trim() || getComputedStyle(document.body).fontFamily.split(",")[0];
    setPosterFont(fam);
    Promise.all([400, 500, 600, 700, 800].map(w => document.fonts.load(`${w} 40px ${fam}`).catch(() => null))).then(() => setReady(true), () => setReady(true));
  }, []);
  return ready;
}
const fileName = (name: string, ext: string) => `${name.replace(/[^\p{L}\p{N} ._-]/gu, "").replace(/\s+/g, " ").trim() || "Package"} poster.${ext}`;

/** Download (or share on a phone) a finished poster at full size: PNG, or a PDF for A4. */
async function exportPoster(draw: (c: HTMLCanvasElement, scale: number) => void, size: PosterDesign["size"], name: string, share: boolean) {
  const out = document.createElement("canvas");
  draw(out, SIZES[size].out / SIZES[size].w);
  if (size === "a4") {
    const { jsPDF } = await import("jspdf");
    const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
    pdf.addImage(out.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, 210, 297);
    const blob = pdf.output("blob");
    return deliver(blob, fileName(name, "pdf"), share);
  }
  const blob = await new Promise<Blob | null>(r => out.toBlob(r, "image/png"));
  if (!blob) throw new Error("The poster could not be made");
  return deliver(blob, fileName(name, "png"), share);
}
async function deliver(blob: Blob, name: string, share: boolean) {
  const file = new File([blob], name, { type: blob.type });
  if (share && typeof navigator !== "undefined" && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: name }).catch(() => {});
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
const canShareFiles = () => typeof navigator !== "undefined" && !!navigator.canShare && /Android|iPhone|iPad/i.test(navigator.userAgent);

// ─── Small controls ───────────────────────────────────────────────────────────
function Segmented<T extends string>({ label, value, options, onChange }: { label: React.ReactNode; value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div>
      <p className="text-[13px] font-bold text-[#17151F] mb-2">{label}</p>
      <div role="radiogroup" className="grid gap-1 p-1 rounded-[14px] bg-[#EEEBF4]" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
        {options.map(o => (
          <button key={o.id} type="button" role="radio" aria-checked={value === o.id} onClick={() => onChange(o.id)}
            className={cn("h-10 rounded-[11px] text-[13px] font-semibold transition-colors", value === o.id ? "bg-white text-[#17151F] shadow-[0_1px_3px_rgba(23,21,31,.12)]" : "text-[#6B6680] hover:text-[#17151F]")}>{o.label}</button>
        ))}
      </div>
    </div>
  );
}
function Toggle({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)}
      className={cn("relative w-[46px] h-[28px] rounded-full transition-colors flex-shrink-0 disabled:opacity-40 disabled:cursor-not-allowed", on ? "bg-[#7D5CEF]" : "bg-[#D9D4E4]")}>
      <span className={cn("absolute top-[2px] left-[2px] w-[24px] h-[24px] rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,.18)] transition-transform", on && "translate-x-[18px]")} />
    </button>
  );
}

/** The parts list: drag by the handle (mouse or finger), or use the arrow keys on it. */
function PartsList({ parts, onChange, notes }: { parts: PosterDesign["parts"]; onChange: (p: PosterDesign["parts"]) => void; notes: Partial<Record<PosterPart, string>> }) {
  const list = useRef<HTMLUListElement>(null);
  const [drag, setDrag] = useState<PosterPart | null>(null);
  const move = (from: number, to: number) => {
    if (to < 0 || to >= parts.length || from === to) return;
    const next = parts.slice(); const [m] = next.splice(from, 1); next.splice(to, 0, m); onChange(next);
  };
  const onDown = (e: React.PointerEvent, id: PosterPart) => {
    e.preventDefault();
    setDrag(id);
    const el = e.currentTarget as HTMLElement; el.setPointerCapture(e.pointerId);
    let cur = parts;
    const onMove = (ev: PointerEvent) => {
      const rows = [...(list.current?.children ?? [])] as HTMLElement[];
      const from = cur.findIndex(p => p.id === id);
      let to = rows.findIndex(r => { const b = r.getBoundingClientRect(); return ev.clientY < b.top + b.height / 2; });
      if (to === -1) to = rows.length - 1; else if (to > from) to -= 1;
      if (to !== from && to >= 0) { const next = cur.slice(); const [m] = next.splice(from, 1); next.splice(to, 0, m); cur = next; onChange(next); }
    };
    const onUp = () => { setDrag(null); el.removeEventListener("pointermove", onMove); el.removeEventListener("pointerup", onUp); el.removeEventListener("pointercancel", onUp); };
    el.addEventListener("pointermove", onMove); el.addEventListener("pointerup", onUp); el.addEventListener("pointercancel", onUp);
  };
  return (
    <ul ref={list} className="space-y-1.5" aria-label="Parts of the poster, in order">
      {parts.map((p, i) => {
        const meta = PARTS[p.id];
        const note = notes[p.id];
        return (
          <li key={p.id} className={cn("flex items-center gap-2 p-1.5 pr-2.5 rounded-[14px] bg-white transition-shadow", drag === p.id && "shadow-[0_10px_26px_-10px_rgba(23,21,31,.35)] ring-2 ring-[#7D5CEF]/40")}>
            <button type="button" aria-label={`Move ${meta.label}. Drag, or use the up and down arrow keys.`} onPointerDown={e => onDown(e, p.id)}
              onKeyDown={e => { if (e.key === "ArrowUp") { e.preventDefault(); move(i, i - 1); } if (e.key === "ArrowDown") { e.preventDefault(); move(i, i + 1); } }}
              className="w-9 h-10 rounded-[10px] text-[#A39FB0] hover:text-[#17151F] hover:bg-[#F5F3FA] flex items-center justify-center cursor-grab active:cursor-grabbing touch-none focus-visible:ring-2 focus-visible:ring-[#7D5CEF]/50 outline-none">
              <GripVertical className="w-4 h-4" />
            </button>
            <span aria-hidden className={cn("w-9 h-9 rounded-[11px] flex items-center justify-center flex-shrink-0", p.on ? "bg-[#EEE8FD] text-[#5B3FD0]" : "bg-[#F1EFF5] text-[#A39FB0]")}><meta.icon className="w-[17px] h-[17px]" /></span>
            <span className="flex-1 min-w-0">
              <span className={cn("block text-[14px] font-semibold truncate", p.on ? "text-[#17151F]" : "text-[#8A8698]")}>{meta.label}</span>
              {note && <span className="block text-[11.5px] text-[#8A5A00] truncate">{note}</span>}
            </span>
            <span className="hidden sm:flex">
              <button type="button" aria-label={`Move ${meta.label} up`} disabled={i === 0} onClick={() => move(i, i - 1)} className="w-7 h-8 text-[#A39FB0] hover:text-[#17151F] disabled:opacity-30 flex items-center justify-center"><ArrowUp className="w-3.5 h-3.5" /></button>
              <button type="button" aria-label={`Move ${meta.label} down`} disabled={i === parts.length - 1} onClick={() => move(i, i + 1)} className="w-7 h-8 text-[#A39FB0] hover:text-[#17151F] disabled:opacity-30 flex items-center justify-center"><ArrowDown className="w-3.5 h-3.5" /></button>
            </span>
            <Toggle on={p.on} label={`Show ${meta.label}`} onChange={v => onChange(parts.map(x => (x.id === p.id ? { ...x, on: v } : x)))} />
          </li>
        );
      })}
    </ul>
  );
}

// ─── The poster of one package ────────────────────────────────────────────────
export function PosterDrawer({ pkg, onClose }: { pkg: Pkg; onClose: () => void }) {
  const fontReady = useAppFont();
  const [info, setInfo] = useState<Info | null>(null);
  const [failed, setFailed] = useState(false);
  const [design, setDesign] = useState<PosterDesign>(DEFAULT_DESIGN);
  const [shared, setShared] = useState(true);
  const [focus, setFocus] = useState<CoverFocus>({ x: 50, y: 50, z: 1 });
  const [photo, setPhoto] = useState<HTMLImageElement | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [logo, setLogo] = useState<HTMLImageElement | null>(null);
  const [qr, setQr] = useState<HTMLCanvasElement | null>(null);
  const [tab, setTab] = useState<"arrange" | "look" | "size">("arrange");
  const [save, setSave] = useState<"" | "saving" | "saved" | "error">("");
  const [uploading, setUploading] = useState(false);
  const [moving, setMoving] = useState(false);
  const [busy, setBusy] = useState<"" | "download" | "share">("");
  /** What the server has (JSON); a change is saved only when it differs. Empty until the poster is loaded. */
  const savedRef = useRef("");
  const preview = useRef<HTMLCanvasElement>(null);
  const file = useRef<HTMLInputElement>(null);

  const loadPhoto = useCallback(async (has: boolean) => {
    if (!has) { setPhoto(null); setPhotoUrl(old => { if (old) URL.revokeObjectURL(old); return null; }); return; }
    const r = await apiFetch(`${API}/packages/${pkg.id}/poster/photo`).catch(() => null);
    if (!r?.ok) { setPhoto(null); return; }
    const url = URL.createObjectURL(await r.blob());
    const img = await loadImage(url, false);
    setPhoto(img);
    setPhotoUrl(old => { if (old) URL.revokeObjectURL(old); return url; });
  }, [pkg.id]);

  // Load the poster's data, the photo, the logo and the QR code.
  useEffect(() => {
    let live = true;
    apiFetch(`${API}/packages/${pkg.id}/poster`).then(r => (r.ok ? r.json() : Promise.reject())).then(async (d: Info) => {
      if (!live) return;
      const f = d.photo?.focus ?? { x: 50, y: 50, z: 1 };
      savedRef.current = JSON.stringify({ design: d.design, shared: d.shared, focus: f });
      setInfo(d); setDesign(d.design); setShared(d.shared); setFocus(f);
      loadPhoto(!!d.photo);
      if (d.studio.logoUrl) loadImage(d.studio.logoUrl, true).then(i => live && setLogo(i));
      if (d.link) { const c = document.createElement("canvas"); await QRCode.toCanvas(c, d.link, { margin: 0, width: 330, errorCorrectionLevel: "M", color: { dark: "#111111", light: "#FFFFFF" } }); if (live) setQr(c); }
    }).catch(() => live && setFailed(true));
    return () => { live = false; };
  }, [pkg.id, loadPhoto]);
  useEffect(() => () => { if (photoUrl) URL.revokeObjectURL(photoUrl); }, [photoUrl]);

  const content: PosterContent = useMemo(() => ({
    studio: { name: info?.studio.name ?? "", logo },
    photo: photo ? { img: photo, focus } : null,
    kicker: kickerText(pkg), name: pkg.name, team: teamRows(pkg), gets: getsText(pkg), price: priceText(pkg),
    phone: info?.studio.phone ?? null, address: info?.studio.address ?? null, qr,
  }), [info, logo, photo, focus, pkg, qr]);

  // Draw the preview (the same drawing as the file).
  useEffect(() => {
    if (!info || !fontReady || !preview.current) return;
    const id = requestAnimationFrame(() => preview.current && drawPoster(preview.current, design, content, 0.62));
    return () => cancelAnimationFrame(id);
  }, [info, fontReady, design, content]);

  // Save by itself, a moment after the last change.
  const pending = useRef<{ design: PosterDesign; shared: boolean; focus: CoverFocus } | null>(null);
  const flush = useCallback(async () => {
    const p = pending.current; if (!p) return;
    pending.current = null;
    setSave("saving");
    const body = JSON.stringify(p);
    const r = await apiFetch(`${API}/packages/${pkg.id}/poster`, { method: "PUT", headers: { "Content-Type": "application/json" }, body }).catch(() => null);
    if (r?.ok) savedRef.current = body;
    setSave(r?.ok ? "saved" : "error");
    if (!r?.ok) notify("The poster design could not be saved. Check the connection and try again.", { error: true });
  }, [pkg.id]);
  useEffect(() => {
    if (!savedRef.current) return;
    const now = { design, shared, focus };
    if (JSON.stringify(now) === savedRef.current) { pending.current = null; return; }
    pending.current = now;
    setSave("saving");
    const t = setTimeout(flush, 700);
    return () => clearTimeout(t);
  }, [design, shared, focus, flush]);
  const close = useCallback(() => { if (pending.current) flush(); onClose(); }, [flush, onClose]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) close(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  const set = (patch: Partial<PosterDesign>) => setDesign(d => ({ ...d, ...patch }));

  const upload = async (f: File | undefined) => {
    if (!f) return;
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { notify("Choose a JPG, PNG or WebP photo.", { error: true }); return; }
    if (f.size > 25 * 1024 * 1024) { notify("This photo is bigger than 25 MB. Choose a smaller one.", { error: true }); return; }
    setUploading(true);
    const fd = new FormData(); fd.append("file", f);
    const r = await apiFetch(`${API}/packages/${pkg.id}/poster/photo`, { method: "POST", body: fd }).catch(() => null);
    setUploading(false);
    if (!r?.ok) { const m = await r?.json().catch(() => null); notify(m?.message ?? "The photo could not be saved. Try again.", { error: true }); return; }
    const d: Info = await r.json();
    setInfo(i => (i ? { ...i, photo: d.photo } : i));
    setFocus({ x: 50, y: 50, z: 1 });
    await loadPhoto(true);
    if (design.layout === "none") set({ layout: "top" });
    if (!design.parts.find(p => p.id === "photo")?.on) set({ parts: design.parts.map(p => (p.id === "photo" ? { ...p, on: true } : p)) });
  };
  const removePhoto = async () => {
    const r = await apiFetch(`${API}/packages/${pkg.id}/poster/photo`, { method: "DELETE" }).catch(() => null);
    if (!r?.ok) { notify("The photo could not be removed. Try again.", { error: true }); return; }
    setInfo(i => (i ? { ...i, photo: null } : i)); setMoving(false); loadPhoto(false);
  };

  // Move the photo by dragging the poster; zoom with the slider.
  const dragFrom = useRef<{ x: number; y: number; f: CoverFocus } | null>(null);
  const onPreviewDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!moving || !photo) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragFrom.current = { x: e.clientX, y: e.clientY, f: focus };
  };
  const onPreviewMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = dragFrom.current; if (!s || !preview.current) return;
    const box = preview.current.getBoundingClientRect();
    const bw = box.width * (design.layout === "beside" ? 0.42 : 1);
    const bh = box.height * (design.layout === "top" ? (design.size === "square" ? 0.42 : 0.4) : 1);
    const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));
    setFocus({ ...s.f, x: clamp(s.f.x - ((e.clientX - s.x) / bw) * 100), y: clamp(s.f.y - ((e.clientY - s.y) / bh) * 100) });
  };
  const onPreviewUp = () => { dragFrom.current = null; };

  const download = async (share: boolean) => {
    setBusy(share ? "share" : "download");
    try { await exportPoster((c, s) => drawPoster(c, design, content, s), design.size, pkg.name, share); }
    catch { notify("The poster could not be made. Try again.", { error: true }); }
    setBusy("");
  };

  const partNotes: Partial<Record<PosterPart, string>> = {
    photo: design.layout === "none" ? "Hidden in this layout" : !info?.photo ? "No photo yet (add it in Look)" : undefined,
    price: priceText(pkg) ? undefined : "No price in this package",
    contact: info && !info.studio.phone && !info.studio.address ? "Add them in Settings" : undefined,
    qr: info && !info.link ? "Website not live yet" : undefined,
    team: teamRows(pkg).length ? undefined : "No team in this package",
  };

  return (
    <>
      <div className="sp-backdrop z-40" onClick={close} />
      <div role="dialog" aria-modal="true" aria-label={`Poster for ${pkg.name}`}
        className="fixed z-50 inset-0 sm:inset-4 lg:inset-y-6 lg:inset-x-[max(24px,calc((100vw-1180px)/2))] bg-[#F5F3FA] sm:rounded-[28px] shadow-[0_30px_80px_-20px_rgba(23,21,31,.45)] flex flex-col overflow-hidden animate-[sp-sheet-up_.22s_cubic-bezier(.2,.8,.2,1)_both]">
        <div className="flex items-center gap-3 px-4 sm:px-5 py-3.5 border-b border-[#EAE6F1] bg-white/70 backdrop-blur">
          <span className="w-10 h-10 rounded-[12px] bg-[#EEE8FD] text-[#5B3FD0] flex items-center justify-center flex-shrink-0"><Images className="w-5 h-5" /></span>
          <div className="flex-1 min-w-0">
            <h2 className="text-[18px] font-extrabold tracking-[-0.02em] text-[#17151F] leading-tight truncate">Poster · {pkg.name}</h2>
            <p className="text-[12.5px] text-[#6B6680]" aria-live="polite">{save === "saving" ? "Saving…" : save === "saved" ? "Saved" : save === "error" ? "Not saved" : "Changes save by themselves"}</p>
          </div>
          <button type="button" onClick={close} aria-label="Close" className="w-10 h-10 flex items-center justify-center rounded-full bg-white hover:bg-[#EEEBF4] text-[#6B6680]"><X className="w-4 h-4" /></button>
        </div>

        {failed ? (
          <div className="flex-1 flex items-center justify-center p-8 text-center text-[14px] text-[#6B6680]">The poster could not be opened. Close it and try again.</div>
        ) : !info ? (
          <div className="flex-1 flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-[#7D5CEF]" /></div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">
            {/* The poster */}
            <div className="sticky top-0 z-10 lg:static lg:flex-1 flex flex-col items-center justify-center gap-2 p-3 sm:p-6 bg-[radial-gradient(circle_at_30%_20%,#EAF6F2,transparent_60%),#EFECF5] shadow-[0_8px_20px_-16px_rgba(23,21,31,.4)] lg:shadow-none">
              <canvas ref={preview} role="img" aria-label={`Poster preview for ${pkg.name}`}
                onPointerDown={onPreviewDown} onPointerMove={onPreviewMove} onPointerUp={onPreviewUp} onPointerCancel={onPreviewUp}
                className={cn("max-w-full max-h-[38vh] sm:max-h-[48vh] lg:max-h-[calc(100vh-210px)] w-auto h-auto rounded-[10px] lg:rounded-[14px] shadow-[0_24px_50px_-20px_rgba(23,21,31,.45)] bg-white", moving && photo && "cursor-move touch-none ring-4 ring-[#7D5CEF]/40")} />
              {moving && photo && <p className="text-[12.5px] font-semibold text-[#5B3FD0] inline-flex items-center gap-1.5"><Move className="w-3.5 h-3.5" />Drag the poster to move the photo</p>}
            </div>

            {/* The controls */}
            <div className="lg:w-[400px] flex-shrink-0 flex flex-col lg:border-l border-[#EAE6F1] bg-[#F5F3FA] lg:min-h-0">
              <div role="tablist" aria-label="Poster settings" className="grid grid-cols-3 gap-1 m-4 mb-0 p-1 rounded-[14px] bg-[#E7E3EF]">
                {(["arrange", "look", "size"] as const).map(t => (
                  <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
                    className={cn("h-10 rounded-[11px] text-[13.5px] font-bold capitalize", tab === t ? "bg-white text-[#17151F] shadow-[0_1px_3px_rgba(23,21,31,.12)]" : "text-[#6B6680] hover:text-[#17151F]")}>{t}</button>
                ))}
              </div>
              <div className="flex-1 lg:overflow-y-auto p-4 space-y-5">
                {tab === "arrange" && (
                  <>
                    <div>
                      <p className="text-[13px] font-bold text-[#17151F] mb-2"><Hint text="Where the photo goes. The other parts arrange themselves around it." example="Full photo: the photo covers the whole poster and the words sit on it.">Layout</Hint></p>
                      <div role="radiogroup" className="grid grid-cols-4 gap-2">
                        {LAYOUTS.map(l => (
                          <button key={l.id} type="button" role="radio" aria-checked={design.layout === l.id} onClick={() => set({ layout: l.id })}
                            className={cn("rounded-[14px] p-2 bg-white border-2 text-center transition-colors", design.layout === l.id ? "border-[#7D5CEF]" : "border-transparent hover:border-[#DCD6E8]")}>
                            <LayoutIcon id={l.id} />
                            <span className="block mt-1.5 text-[11.5px] font-semibold text-[#17151F] leading-tight">{l.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <p className="text-[13px] font-bold text-[#17151F] mb-2"><Hint text="Drag a part by its handle to change its place on the poster, or switch it off to hide it. The parts at the top that are on the photo stay on the photo." example="Put the price first to make it stand out.">Parts, in order</Hint></p>
                      <PartsList parts={design.parts} onChange={parts => set({ parts })} notes={partNotes} />
                    </div>
                    {design.parts.find(p => p.id === "note")?.on && (
                      <label className="block">
                        <span className="text-[13px] font-bold text-[#17151F]">Your own note</span>
                        <textarea value={design.note} maxLength={120} rows={2} onChange={e => set({ note: e.target.value })} placeholder="For example: Book before 31 December and get a free album."
                          className="mt-2 w-full rounded-[14px] bg-white border border-[#E4E0EC] px-3.5 py-2.5 text-[14px] text-[#17151F] outline-none focus:border-[#7D5CEF] resize-none" />
                        <span className="block text-right text-[11.5px] text-[#8A8698] tabular-nums">{design.note.length}/120</span>
                      </label>
                    )}
                  </>
                )}

                {tab === "look" && (
                  <>
                    <div>
                      <p className="text-[13px] font-bold text-[#17151F] mb-2"><Hint text="A photo for this package's poster. Each package keeps its own photo, even when the design is shared.">Photo</Hint></p>
                      <div className="flex items-center gap-3 p-2 rounded-[16px] bg-white">
                        <span className="w-16 h-16 rounded-[12px] overflow-hidden bg-[#EEEBF4] flex items-center justify-center flex-shrink-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {photoUrl ? <img src={photoUrl} alt="" className="w-full h-full object-cover" /> : <ImageIcon className="w-5 h-5 text-[#A39FB0]" />}
                        </span>
                        <div className="flex-1 min-w-0 flex flex-wrap gap-1.5">
                          <button type="button" onClick={() => file.current?.click()} disabled={uploading} className="h-9 px-3.5 rounded-full bg-[#17151F] text-white text-[12.5px] font-bold inline-flex items-center gap-1.5 disabled:opacity-60">{uploading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}{info.photo ? "Change photo" : "Choose a photo"}</button>
                          {info.photo && <button type="button" aria-pressed={moving} onClick={() => setMoving(m => !m)} className={cn("h-9 px-3.5 rounded-full text-[12.5px] font-bold inline-flex items-center gap-1.5", moving ? "bg-[#7D5CEF] text-white" : "bg-[#EEEBF4] text-[#17151F]")}><Move className="w-3.5 h-3.5" />{moving ? "Done moving" : "Move and zoom"}</button>}
                          {info.photo && <button type="button" onClick={removePhoto} className="h-9 px-3 rounded-full text-[12.5px] font-semibold text-[#C2304F] hover:bg-[#FDECEF]">Remove</button>}
                        </div>
                        <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={e => { upload(e.target.files?.[0]); e.target.value = ""; }} />
                      </div>
                      {info.photo && moving && (
                        <label className="mt-3 flex items-center gap-3 px-1">
                          <span className="text-[12.5px] font-semibold text-[#6B6680] w-10">Zoom</span>
                          <input type="range" min={1} max={3} step={0.05} value={focus.z} onChange={e => setFocus(f => ({ ...f, z: Number(e.target.value) }))} className="flex-1 accent-[#7D5CEF]" aria-label="Zoom the photo" />
                          <span className="text-[12.5px] tabular-nums text-[#6B6680] w-10 text-right">{focus.z.toFixed(1)}×</span>
                        </label>
                      )}
                    </div>
                    <div>
                      <p className="text-[13px] font-bold text-[#17151F] mb-2">Colours</p>
                      <div role="radiogroup" aria-label="Colours" className="flex flex-wrap gap-2.5">
                        {(Object.keys(THEME_SWATCH) as (keyof typeof THEME_SWATCH)[]).map(k => (
                          <button key={k} type="button" role="radio" aria-checked={design.theme === k} aria-label={THEME_SWATCH[k].label} title={THEME_SWATCH[k].label} onClick={() => set({ theme: k })}
                            className={cn("w-11 h-11 rounded-full border-2 transition-transform", design.theme === k ? "border-[#7D5CEF] scale-105" : "border-white shadow-[0_0_0_1px_#E4E0EC]")} style={{ background: THEME_SWATCH[k].fill }} />
                        ))}
                        <label title="Your own colour" className={cn("relative w-11 h-11 rounded-full border-2 cursor-pointer overflow-hidden", design.theme === "custom" ? "border-[#7D5CEF] scale-105" : "border-white shadow-[0_0_0_1px_#E4E0EC]")}
                          style={{ background: design.theme === "custom" ? design.color : "conic-gradient(#E94B4B,#F2C94C,#3BB273,#2D9CDB,#9B51E0,#E94B4B)" }}>
                          <input type="color" aria-label="Your own colour" value={design.color} onChange={e => set({ theme: "custom", color: e.target.value.toUpperCase() })} className="absolute inset-0 opacity-0 cursor-pointer" />
                        </label>
                      </div>
                    </div>
                    <Segmented label="Lettering" value={design.font} onChange={font => set({ font })} options={[{ id: "modern", label: "Modern" }, { id: "classic", label: "Classic" }, { id: "bold", label: "Bold" }]} />
                    <Segmented label="Corners" value={design.corners} onChange={corners => set({ corners })} options={[{ id: "round", label: "Round" }, { id: "soft", label: "Soft" }, { id: "square", label: "Square" }]} />
                    <Segmented label={<Hint text="The poster makes the text smaller by itself when a package has a lot to say.">Text size</Hint>} value={design.text} onChange={text => set({ text })} options={[{ id: "s", label: "Small" }, { id: "m", label: "Normal" }, { id: "l", label: "Large" }]} />
                    <div className="flex items-center gap-3 p-3.5 rounded-[16px] bg-white">
                      <span className="flex-1 min-w-0">
                        <span className="block text-[14px] font-semibold text-[#17151F]">&ldquo;Made with StuPanel&rdquo;</span>
                        <span className="block text-[12px] text-[#6B6680]">{info.canHideMark ? "A small line at the bottom of the poster." : "Can be switched off on the Business plan."}</span>
                      </span>
                      <Toggle on={design.mark || !info.canHideMark} disabled={!info.canHideMark} label="Show Made with StuPanel" onChange={mark => set({ mark })} />
                    </div>
                  </>
                )}

                {tab === "size" && (
                  <div role="radiogroup" aria-label="Size" className="space-y-2">
                    {(Object.keys(SIZES) as PosterDesign["size"][]).map(s => (
                      <button key={s} type="button" role="radio" aria-checked={design.size === s} onClick={() => set({ size: s })}
                        className={cn("w-full flex items-center gap-3 p-3 rounded-[16px] bg-white border-2 text-left", design.size === s ? "border-[#7D5CEF]" : "border-transparent hover:border-[#DCD6E8]")}>
                        <span aria-hidden className="w-12 h-12 flex items-center justify-center flex-shrink-0">
                          <span className="block bg-[#DCD6E8] rounded-[4px]" style={{ width: 40 * Math.min(1, SIZES[s].w / SIZES[s].h), height: 40 * Math.min(1, SIZES[s].h / SIZES[s].w) }} />
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-[14px] font-bold text-[#17151F]">{SIZES[s].label.split(" · ")[0]}</span>
                          <span className="block text-[12.5px] text-[#6B6680]">{SIZES[s].label.split(" · ")[1]} · {s === "a4" ? "PDF" : `${SIZES[s].w} × ${SIZES[s].h} PNG`}</span>
                        </span>
                        {design.size === s && <Check className="w-5 h-5 text-[#7D5CEF]" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="sticky bottom-0 lg:static p-4 border-t border-[#EAE6F1] bg-white/90 backdrop-blur space-y-3">
                <div className="flex items-center gap-3">
                  <span className="flex-1 min-w-0 text-[13px] font-semibold text-[#17151F]"><Hint text="On: this look is used by the posters of all your packages, and changing it here changes them all. Each package still shows its own name, team, price and photo. Off: this package gets its own look." example="Make one look you like once, and every package poster follows it.">Use this design for all my packages</Hint></span>
                  <Toggle on={shared} onChange={setShared} label="Use this design for all my packages" />
                </div>
                <div className="flex gap-2">
                  {canShareFiles() && (
                    <button type="button" onClick={() => download(true)} disabled={!!busy} className="h-12 px-4 rounded-full bg-[#EEEBF4] text-[#17151F] text-[14px] font-bold inline-flex items-center gap-2 disabled:opacity-60">
                      {busy === "share" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />}Share
                    </button>
                  )}
                  <button type="button" onClick={() => download(false)} disabled={!!busy} className="flex-1 h-12 rounded-full bg-[#7D5CEF] hover:bg-[#6B4CE0] text-white text-[14.5px] font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60">
                    {busy === "download" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}Download {design.size === "a4" ? "PDF" : "poster"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function LayoutIcon({ id }: { id: PosterDesign["layout"] }) {
  const ph = "bg-[#C7BDE8]", tx = "bg-[#E4E0EC]";
  return (
    <span aria-hidden className="relative block mx-auto w-9 h-14 rounded-[6px] overflow-hidden bg-[#F5F3FA] border border-[#E4E0EC]">
      {id === "top" && <><span className={cn("absolute inset-x-0 top-0 h-[42%]", ph)} /><span className={cn("absolute left-1 right-3 top-[52%] h-1 rounded", tx)} /><span className={cn("absolute left-1 right-1 top-[64%] h-1 rounded", tx)} /><span className={cn("absolute left-1 right-2 top-[76%] h-1 rounded", tx)} /></>}
      {id === "full" && <><span className={cn("absolute inset-0", ph)} /><span className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[#5B3FD0]/60 to-transparent" /><span className="absolute left-1 right-3 bottom-3 h-1 rounded bg-white/80" /><span className="absolute left-1 right-2 bottom-1.5 h-1 rounded bg-white/60" /></>}
      {id === "beside" && <><span className={cn("absolute inset-y-0 left-0 w-[42%]", ph)} /><span className={cn("absolute left-[52%] right-1 top-3 h-1 rounded", tx)} /><span className={cn("absolute left-[52%] right-1 top-5 h-1 rounded", tx)} /><span className={cn("absolute left-[52%] right-2 top-7 h-1 rounded", tx)} /></>}
      {id === "none" && <><span className={cn("absolute left-1 right-3 top-3 h-1.5 rounded bg-[#C7BDE8]")} /><span className={cn("absolute left-1 right-1 top-6 h-1 rounded", tx)} /><span className={cn("absolute left-1 right-2 top-8 h-1 rounded", tx)} /><span className={cn("absolute left-1 right-1 top-10 h-1 rounded", tx)} /></>}
    </span>
  );
}

// ─── The comparison poster ─────────────────────────────────────────────────────
export function ComparisonDrawer({ pkgs, onClose }: { pkgs: Pkg[]; onClose: () => void }) {
  const fontReady = useAppFont();
  const [info, setInfo] = useState<Info | null>(null);
  const [order, setOrder] = useState(pkgs);
  const [title, setTitle] = useState("Our packages");
  const [design, setDesign] = useState<PosterDesign>(DEFAULT_DESIGN);
  const [logo, setLogo] = useState<HTMLImageElement | null>(null);
  const [busy, setBusy] = useState(false);
  const preview = useRef<HTMLCanvasElement>(null);

  // The studio's shared look and its name / logo come with any package's poster data.
  useEffect(() => {
    let live = true;
    apiFetch(`${API}/packages/${pkgs[0].id}/poster`).then(r => (r.ok ? r.json() : Promise.reject())).then((d: Info) => {
      if (!live) return;
      setInfo(d); setDesign(d.design);
      if (d.studio.logoUrl) loadImage(d.studio.logoUrl, true).then(i => live && setLogo(i));
      const types = [...new Set(pkgs.map(p => p.category).filter(Boolean))];
      setTitle(types.length === 1 ? `Our ${types[0]!.toLowerCase()} packages` : "Our packages");
    }).catch(() => live && setInfo({ design: DEFAULT_DESIGN, shared: true, photo: null, studio: { name: "", logoUrl: null, phone: null, address: null }, link: null, canHideMark: false }));
    return () => { live = false; };
  }, [pkgs]);

  const content = useMemo(() => ({
    studio: { name: info?.studio.name ?? "", logo }, photo: null, kicker: "", name: "", team: [], gets: "", price: null, phone: null, address: null, qr: null,
    title: title.trim() || "Our packages",
    columns: order.map(p => ({ name: p.name, price: priceText(p), lines: compareLines(p) })),
  }), [info, logo, order, title]);

  useEffect(() => {
    if (!info || !fontReady || !preview.current) return;
    const id = requestAnimationFrame(() => preview.current && drawComparison(preview.current, design, content, 0.62));
    return () => cancelAnimationFrame(id);
  }, [info, fontReady, design, content]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const move = (i: number, to: number) => { if (to < 0 || to >= order.length) return; const n = order.slice(); const [m] = n.splice(i, 1); n.splice(to, 0, m); setOrder(n); };
  const download = async (share: boolean) => {
    setBusy(true);
    try { await exportPoster((c, s) => drawComparison(c, design, content, s), design.size, "Packages compared", share); }
    catch { notify("The poster could not be made. Try again.", { error: true }); }
    setBusy(false);
  };

  return (
    <>
      <div className="sp-backdrop z-40" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label="Comparison poster"
        className="fixed z-50 inset-0 sm:inset-4 lg:inset-y-6 lg:inset-x-[max(24px,calc((100vw-1180px)/2))] bg-[#F5F3FA] sm:rounded-[28px] shadow-[0_30px_80px_-20px_rgba(23,21,31,.45)] flex flex-col overflow-hidden animate-[sp-sheet-up_.22s_cubic-bezier(.2,.8,.2,1)_both]">
        <div className="flex items-center gap-3 px-4 sm:px-5 py-3.5 border-b border-[#EAE6F1] bg-white/70 backdrop-blur">
          <span className="w-10 h-10 rounded-[12px] bg-[#EEE8FD] text-[#5B3FD0] flex items-center justify-center flex-shrink-0"><Images className="w-5 h-5" /></span>
          <div className="flex-1 min-w-0">
            <h2 className="text-[18px] font-extrabold tracking-[-0.02em] text-[#17151F] leading-tight truncate">Comparison poster</h2>
            <p className="text-[12.5px] text-[#6B6680]">{order.length} packages side by side, in your poster look</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="w-10 h-10 flex items-center justify-center rounded-full bg-white hover:bg-[#EEEBF4] text-[#6B6680]"><X className="w-4 h-4" /></button>
        </div>
        {!info ? <div className="flex-1 flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-[#7D5CEF]" /></div> : (
          <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">
            <div className="sticky top-0 z-10 lg:static lg:flex-1 flex items-center justify-center p-3 sm:p-6 bg-[radial-gradient(circle_at_30%_20%,#EAF6F2,transparent_60%),#EFECF5] shadow-[0_8px_20px_-16px_rgba(23,21,31,.4)] lg:shadow-none">
              <canvas ref={preview} role="img" aria-label="Comparison poster preview" className="max-w-full max-h-[38vh] sm:max-h-[48vh] lg:max-h-[calc(100vh-210px)] w-auto h-auto rounded-[14px] shadow-[0_24px_50px_-20px_rgba(23,21,31,.45)] bg-white" />
            </div>
            <div className="lg:w-[400px] flex-shrink-0 flex flex-col lg:border-l border-[#EAE6F1] lg:min-h-0">
              <div className="flex-1 lg:overflow-y-auto p-4 space-y-5">
                <label className="block">
                  <span className="text-[13px] font-bold text-[#17151F]">Title</span>
                  <input value={title} maxLength={50} onChange={e => setTitle(e.target.value)} className="mt-2 w-full h-11 rounded-[14px] bg-white border border-[#E4E0EC] px-3.5 text-[14px] text-[#17151F] outline-none focus:border-[#7D5CEF]" />
                </label>
                <div>
                  <p className="text-[13px] font-bold text-[#17151F] mb-2">Packages, in order</p>
                  <ul className="space-y-1.5">
                    {order.map((p, i) => (
                      <li key={p.id} className="flex items-center gap-2 p-2 pl-3.5 rounded-[14px] bg-white">
                        <span className="flex-1 min-w-0 text-[14px] font-semibold text-[#17151F] truncate">{p.name}</span>
                        <span className="text-[12.5px] text-[#6B6680] tabular-nums">{priceText(p) ?? ""}</span>
                        <button type="button" aria-label={`Move ${p.name} up`} disabled={i === 0} onClick={() => move(i, i - 1)} className="w-8 h-9 text-[#6B6680] hover:text-[#17151F] disabled:opacity-30 flex items-center justify-center"><ArrowUp className="w-4 h-4" /></button>
                        <button type="button" aria-label={`Move ${p.name} down`} disabled={i === order.length - 1} onClick={() => move(i, i + 1)} className="w-8 h-9 text-[#6B6680] hover:text-[#17151F] disabled:opacity-30 flex items-center justify-center"><ArrowDown className="w-4 h-4" /></button>
                      </li>
                    ))}
                  </ul>
                </div>
                <Segmented label="Size" value={design.size} onChange={size => setDesign(d => ({ ...d, size }))} options={[{ id: "tall", label: "Tall" }, { id: "square", label: "Square" }, { id: "a4", label: "A4 (PDF)" }]} />
                <p className="text-[12.5px] text-[#6B6680]">Colours, lettering and corners come from your package poster design. Change them in any package&rsquo;s poster.</p>
              </div>
              <div className="sticky bottom-0 lg:static p-4 border-t border-[#EAE6F1] bg-white/90 backdrop-blur flex gap-2">
                {canShareFiles() && <button type="button" onClick={() => download(true)} disabled={busy} className="h-12 px-4 rounded-full bg-[#EEEBF4] text-[#17151F] text-[14px] font-bold inline-flex items-center gap-2 disabled:opacity-60"><Share2 className="w-4 h-4" />Share</button>}
                <button type="button" onClick={() => download(false)} disabled={busy} className="flex-1 h-12 rounded-full bg-[#7D5CEF] hover:bg-[#6B4CE0] text-white text-[14.5px] font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60">
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}Download {design.size === "a4" ? "PDF" : "poster"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

export { POSTER_PARTS };
