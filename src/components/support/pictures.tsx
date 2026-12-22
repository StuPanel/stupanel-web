"use client";

/** Pictures in support messages: choose, paste or drop them, see them while writing, open them in a message. */
import { useCallback, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ImageOff, ImagePlus, Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Picture } from "@/lib/support";

const MAX = 5;
type Item = { id: number; preview: string; done: Picture | null; error?: string };

export function usePictures(upload: (form: FormData) => Promise<Picture>, onError: (text: string) => void) {
  const [items, setItems] = useState<Item[]>([]);
  const n = useRef(0);
  const count = useRef(0);
  const add = useCallback((files: Iterable<File> | null | undefined) => {
    const pics = [...(files ?? [])].filter(f => f.type.startsWith("image/"));
    if (!pics.length) return;
    if (count.current + pics.length > MAX) onError(`At most ${MAX} pictures in one message.`);
    for (const f of pics.slice(0, Math.max(0, MAX - count.current))) {
      if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) { onError("Only JPG, PNG or WebP pictures."); continue; }
      if (f.size > 10 * 1024 * 1024) { onError("This picture is over 10 MB."); continue; }
      count.current++;
      const id = ++n.current;
      const preview = URL.createObjectURL(f);
      setItems(l => [...l, { id, preview, done: null }]);
      const form = new FormData(); form.append("file", f);
      upload(form).then(done => setItems(l => l.map(x => (x.id === id ? { ...x, done } : x))))
        .catch(e => { count.current--; URL.revokeObjectURL(preview); setItems(l => l.filter(x => x.id !== id)); onError((e as Error).message); });
    }
  }, [upload, onError]);
  const remove = (id: number) => { count.current--; setItems(l => l.filter(x => { if (x.id === id) URL.revokeObjectURL(x.preview); return x.id !== id; })); };
  const clear = useCallback(() => { count.current = 0; setItems(l => { l.forEach(x => URL.revokeObjectURL(x.preview)); return []; }); }, []);
  return {
    items, add, remove, clear, busy: items.some(x => !x.done), ready: items.flatMap(x => (x.done ? [{ path: x.done.path, w: x.done.w, h: x.done.h }] : [])),
    onPaste: (e: React.ClipboardEvent) => { if (e.clipboardData.files.length) { e.preventDefault(); add(e.clipboardData.files); } },
  };
}
type Pics = ReturnType<typeof usePictures>;

export function PictureButton({ pics, dark, label }: { pics: Pics; dark?: boolean; label?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={e => { pics.add(e.target.files); e.target.value = ""; }} />
      <button type="button" onClick={() => ref.current?.click()} aria-label="Add pictures" title="Add pictures"
        className={cn("h-10 rounded-full inline-flex items-center justify-center gap-1.5 text-[13px] font-semibold transition-colors flex-shrink-0", label ? "px-4" : "w-10",
          dark ? "text-slate-300 hover:bg-slate-700" : "bg-[#F5F3FA] text-[#4A4658] hover:bg-[#EEEBF4]")}>
        <ImagePlus className="w-[18px] h-[18px]" />{label}
      </button>
    </>
  );
}

export function PictureTray({ pics }: { pics: Pics }) {
  if (!pics.items.length) return null;
  return (
    <div className="flex flex-wrap gap-2 pt-1">
      {pics.items.map(x => (
        <div key={x.id} className="relative w-16 h-16 rounded-[12px] overflow-hidden bg-black/10">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={x.preview} alt="Picture to send" className={cn("w-full h-full object-cover", !x.done && "opacity-50")} />
          {!x.done && <Loader2 className="absolute inset-0 m-auto w-5 h-5 text-white animate-spin" />}
          <button type="button" onClick={() => pics.remove(x.id)} disabled={!x.done} aria-label="Remove picture" className="absolute top-0.5 right-0.5 w-6 h-6 rounded-full bg-black/60 text-white flex items-center justify-center disabled:hidden"><X className="w-3.5 h-3.5" /></button>
        </div>
      ))}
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
