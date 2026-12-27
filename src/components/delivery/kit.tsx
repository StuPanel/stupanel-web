"use client";

/** Small shared pieces of the delivery pages: buttons, a picture that fades in, the full-screen page. */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, Film as FilmIcon, ImageIcon, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { useBackClose } from "@/lib/back-stack";
import { picOf, type Film, filmLine } from "@/lib/delivery";

export const INK = "text-[#0F2E2A]", SOFT = "text-[#4A6762]", TEAL = "bg-[#0B7F60]";
export const PILL = "inline-flex items-center justify-center gap-2 rounded-full font-bold transition active:scale-[.98] disabled:opacity-60 disabled:active:scale-100 whitespace-nowrap";
export const MAIN = cn(PILL, "h-[54px] px-7 text-[16px] bg-[#0B7F60] hover:bg-[#096B51] text-white");
export const QUIET = cn(PILL, "h-11 px-5 text-[14px] bg-white hover:bg-[#EEF4F2] text-[#0F2E2A] shadow-[0_1px_2px_rgba(15,46,42,.08)]");

/** A picture from Google. While it loads its place is a calm grey; if it never comes, a small mark. */
export function Pic({ id, px, alt = "", className, film, eager, style }: { id: string; px: number; alt?: string; className?: string; film?: boolean; eager?: boolean; style?: React.CSSProperties }) {
  const [state, setState] = useState<"" | "ok" | "again" | "none">("");
  const Icon = film ? FilmIcon : ImageIcon;
  // Google sometimes refuses a picture when very many are asked for at once: ask once more a little later.
  useEffect(() => { if (state !== "again") return; const t = setTimeout(() => setState(""), 1500 + Math.random() * 2500); return () => clearTimeout(t); }, [state]);
  const [tries, setTries] = useState(0);
  if (state === "none") return <span className={cn("flex items-center justify-center bg-[#DCE6E3] text-[#7C948F]", className)}><Icon className="w-6 h-6" aria-hidden="true" /></span>;
  if (state === "again") return <span className={cn("block bg-[#DCE6E3]", className)} />;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={picOf(id, px)} alt={alt} referrerPolicy="no-referrer" decoding="async" loading={eager ? "eager" : "lazy"} draggable={false} style={style}
      onLoad={() => setState("ok")} onError={() => { setTries(tries + 1); setState(tries < 2 ? "again" : "none"); }}
      className={cn("bg-[#DCE6E3] object-cover transition-opacity duration-300", state === "ok" ? "opacity-100" : "opacity-0", className)} />
  );
}

/** A film's tile: its still, its name and its length. */
export function FilmTile({ f, onOpen, big, className }: { f: Film; onOpen: () => void; big?: boolean; className?: string }) {
  return (
    <button type="button" onClick={onOpen} aria-label={`Play ${f.title}`} className={cn("group relative block w-full overflow-hidden rounded-[20px] bg-[#22302D] text-left", className)}>
      <Pic id={f.id} px={big ? 1600 : 800} film eager={big} className="absolute inset-0 w-full h-full group-hover:scale-[1.02] !transition-[opacity,transform] !duration-500 !bg-[#22302D]" />
      <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-3/5 bg-[linear-gradient(180deg,rgba(11,15,14,0),rgba(11,15,14,.88))]" />
      <span className={cn("absolute flex items-center text-white", big ? "inset-x-4 bottom-4 sm:inset-x-6 sm:bottom-6 gap-3.5" : "inset-x-3 bottom-3 gap-2.5")}>
        <span className={cn("rounded-full bg-white text-[#0F2E2A] flex items-center justify-center flex-shrink-0", big ? "w-14 h-14" : "w-9 h-9")}><Play className={cn(big ? "w-5 h-5" : "w-3.5 h-3.5", "ml-0.5")} fill="currentColor" aria-hidden="true" /></span>
        <span className="min-w-0">
          <span className={cn("block font-bold truncate", big ? "text-[19px] sm:text-[22px]" : "text-[14px]")}>{f.title}</span>
          <span className={cn("block truncate text-white/85 tabular-nums", big ? "text-[14px]" : "text-[12px]")}>{filmLine(f)}</span>
        </span>
      </span>
    </button>
  );
}

/** A page of its own over everything; the phone's Back closes it. */
export function FullPage({ label, dark, onClose, children, scroller, className }: { label: string; dark?: boolean; onClose: () => void; children: React.ReactNode; scroller?: React.Ref<HTMLDivElement>; className?: string }) {
  useBackClose(true, onClose);
  useEffect(() => {
    document.documentElement.classList.add("sp-locked");
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector("[data-over-page]")) onClose(); };
    window.addEventListener("keydown", k);
    return () => { document.documentElement.classList.remove("sp-locked"); window.removeEventListener("keydown", k); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // On the body, so nothing around it (a blurred bar, a moving card) can hold it back.
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={label} ref={scroller}
      className={cn("fixed inset-0 z-[70] overflow-y-auto overscroll-contain sp-fade-in", dark ? "bg-[#0B0F0E] text-white" : "bg-[#F4F7F6] text-[#0F2E2A]", className)}>{children}</div>, document.body);
}
export function BackButton({ onClick, dark, label = "Back" }: { onClick: () => void; dark?: boolean; label?: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={label}
      className={cn("w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0 transition active:scale-95", dark ? "bg-white/15 hover:bg-white/25 text-white" : "bg-white hover:bg-[#EEF4F2] text-[#0F2E2A] shadow-[0_1px_2px_rgba(15,46,42,.08)]")}>
      <ArrowLeft className="w-5 h-5" />
    </button>
  );
}
