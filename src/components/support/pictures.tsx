"use client";

/** Pictures in support messages: choose, paste or drop them, see how far each one is, open them in a message. */
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertCircle, ImageOff, ImagePlus, Loader2, RotateCw, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Picture } from "@/lib/support";
import { lookOf, type Pic, type SupportDraft } from "@/lib/support-draft";

type Pics = SupportDraft["pics"];
export const pastePictures = (pics: Pics, onError: (text: string) => void) => (e: React.ClipboardEvent) => { if (e.clipboardData.files.length) { e.preventDefault(); pics.add(e.clipboardData.files, onError); } };

export function PictureButton({ pics, onError, dark, label }: { pics: Pics; onError: (text: string) => void; dark?: boolean; label?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={e => { onError(""); pics.add([...(e.target.files ?? [])], onError); e.target.value = ""; }} />
      <button type="button" onClick={() => ref.current?.click()} aria-label="Add pictures" title="Add pictures"
        className={cn("h-10 rounded-full inline-flex items-center justify-center gap-1.5 text-[13px] font-semibold transition-colors flex-shrink-0", label ? "px-4" : "w-10",
          dark ? "text-slate-300 hover:bg-slate-700" : "bg-[#F5F3FA] text-[#4A4658] hover:bg-[#EEEBF4]")}>
        <ImagePlus className="w-[18px] h-[18px]" />{label}
      </button>
    </>
  );
}

/** A picture that is not in the conversation yet. */
export function Look({ p, className }: { p: Pic; className?: string }) {
  const [gone, setGone] = useState(false), src = lookOf(p);
  // eslint-disable-next-line @next/next/no-img-element
  return src && !gone ? <img src={src} alt="Picture to send" onError={() => setGone(true)} className={cn("w-full h-full object-cover", className)} />
    : <span className={cn("w-full h-full flex items-center justify-center", className)}><ImageOff className="w-5 h-5 opacity-60" aria-label="Picture to send" /></span>;
}

export function PictureTray({ pics, dark }: { pics: Pics; dark?: boolean }) {
  if (!pics.items.length) return null;
  const bad = pics.items.filter(p => p.state === "bad");
  return (
    <div className="pt-2">
      <div className="flex flex-wrap gap-2">
        {pics.items.map(p => (
          <div key={p.id} className={cn("relative w-16 h-16 rounded-[12px] overflow-hidden", dark ? "bg-slate-700 text-slate-200" : "bg-[#EEEBF4] text-[#4A4658]", p.state === "bad" && "ring-2 ring-[#E0526E]")}>
            <Look p={p} className={p.state === "ok" ? undefined : "opacity-40"} />
            {p.state === "up" && <Loader2 className="absolute inset-0 m-auto w-5 h-5 animate-spin" aria-label="Going up" />}
            {p.state === "bad" && (pics.canRetry(p.id)
              ? <button type="button" onClick={() => pics.retry(p.id)} aria-label="Try this picture again" className="absolute inset-0 m-auto w-9 h-9 rounded-full bg-[#C2304F] text-white flex items-center justify-center"><RotateCw className="w-4 h-4" /></button>
              : <AlertCircle className="absolute inset-0 m-auto w-5 h-5 text-[#C2304F]" aria-hidden />)}
            {p.state !== "up" && <button type="button" onClick={() => pics.remove(p.id)} aria-label="Remove picture" className="absolute top-0.5 right-0.5 w-6 h-6 rounded-full bg-black/60 text-white flex items-center justify-center"><X className="w-3.5 h-3.5" /></button>}
          </div>
        ))}
      </div>
      {bad.length > 0 && <p role="alert" className={cn("text-[13px] mt-1.5", dark ? "text-red-300" : "text-[#C2304F]")}>{bad.length === 1 ? "1 picture is not up yet" : `${bad.length} pictures are not up yet`}: {bad[0].why ?? "Try again."} Nothing is sent without {bad.length === 1 ? "it" : "them"} unless you take {bad.length === 1 ? "it" : "them"} away.</p>}
    </div>
  );
}

/** The pictures of one message; a tap shows one big. */
export function MessagePictures({ list }: { list?: Picture[] }) {
  const [open, setOpen] = useState<string | null>(null);
  if (!list?.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5 mt-1.5">
      {list.map(p => p.url ? (
        <button key={p.path} type="button" onClick={() => setOpen(p.url!)} aria-label="Open picture" className="block rounded-[12px] overflow-hidden bg-black/10" style={{ width: list.length === 1 ? Math.min(260, p.w) : 120 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.url} alt="Picture in this message" loading="lazy" width={p.w} height={p.h} className={cn("w-full object-cover", list.length === 1 ? "h-auto max-h-72" : "h-[120px]")} />
        </button>
      ) : <span key={p.path} className="inline-flex items-center gap-1.5 text-xs opacity-70"><ImageOff className="w-4 h-4" />Picture can&apos;t be shown now</span>)}
      {open && createPortal(
        <div role="dialog" aria-modal="true" aria-label="Picture" tabIndex={-1} ref={el => el?.focus()} onKeyDown={e => { if (e.key === "Escape") setOpen(null); }} onClick={() => setOpen(null)}
          className="fixed inset-0 z-[90] bg-black/85 flex items-center justify-center p-4 outline-none">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={open} alt="Picture in this message, large" className="max-w-full max-h-full object-contain" />
          <button type="button" aria-label="Close" className="absolute top-4 right-4 w-11 h-11 rounded-full bg-white/15 text-white flex items-center justify-center"><X className="w-5 h-5" /></button>
        </div>, document.body)}
    </div>
  );
}
