"use client";

/**
 * "Who gets an email?": shown on top when a save, a cancel or a delete would tell people. Every person is listed with
 * what they are told and starts ticked; taking a tick off means that person is not told (Faisal 25-DEC-2026).
 * Everything goes at once with the save. askWho() resolves to the ticked ids, or null when the studio goes back.
 * <WhoHost /> is mounted once by <FeedbackHost />.
 */
import { useEffect, useId, useRef, useState } from "react";
import { Check, Mail } from "lucide-react";
import { cn } from "@/lib/utils";

export type WhoRow = {
  id: string; name: string;
  /** Short word on the right: Added, Removed, Client… */
  tag: string; tone: "green" | "red" | "amber" | "violet" | "blue";
  /** What it is about: the day, the shift, the work */
  line: string;
  email: string | null;
  /** Said under the name in amber: no email address, not joined yet, the last email bounced */
  note?: string;
  /** Starts without a tick (the client of a cancelled program) */
  off?: boolean;
};
export type WhoAsk = {
  title?: string; message?: string; rows: WhoRow[];
  /** The verb on the button: "Save", "Create", "Cancel program" */
  save: string; back?: string; danger?: boolean;
};
type Open = WhoAsk & { resolve: (ids: string[] | null) => void };
let push: ((a: Open) => void) | null = null;

export function askWho(a: WhoAsk): Promise<string[] | null> {
  return new Promise(resolve => {
    if (push) push({ ...a, resolve });
    else resolve(typeof window !== "undefined" && window.confirm(`${a.title ?? "Who gets an email?"}\n\n${a.rows.map(r => `${r.name}: ${r.tag}`).join("\n")}`) ? a.rows.filter(r => !r.off).map(r => r.id) : null);
  });
}

const TONE = {
  green: "bg-[#E2F4EA] text-[#176B47]", red: "bg-[#FDECEF] text-[#A32644]", amber: "bg-[#FFF0D6] text-[#7A4A00]",
  violet: "bg-[#EEE8FD] text-[#5B3FD0]", blue: "bg-[#E6EEF8] text-[#1F5C99]",
};

export function WhoHost() {
  const [ask, setAsk] = useState<Open | null>(null);
  const [off, setOff] = useState<string[]>([]);
  const t = useId(), box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    push = a => { setOff(a.rows.filter(r => r.off).map(r => r.id)); setAsk(old => { old?.resolve(null); return a; }); };
    return () => { push = null; };
  }, []);
  useEffect(() => {
    if (!ask) return;
    const from = document.activeElement as HTMLElement | null;
    box.current?.querySelector<HTMLElement>("[data-go]")?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); ask.resolve(null); setAsk(null); }
      if (e.key !== "Tab") return;
      const all = [...(box.current?.querySelectorAll<HTMLElement>("input, button") ?? [])];
      const i = all.indexOf(document.activeElement as HTMLElement);
      if (e.shiftKey ? i <= 0 : i === all.length - 1) { e.preventDefault(); all[e.shiftKey ? all.length - 1 : 0]?.focus(); }
    };
    window.addEventListener("keydown", key, true);
    return () => { window.removeEventListener("keydown", key, true); from?.focus?.(); };
  }, [ask]);
  if (!ask) return null;
  const done = (ids: string[] | null) => { ask.resolve(ids); setAsk(null); };
  const on = ask.rows.filter(r => !off.includes(r.id)), mails = on.filter(r => r.email).length;
  const flip = (id: string) => setOff(o => (o.includes(id) ? o.filter(x => x !== id) : [...o, id]));
  return (
    <>
      <div className="sp-backdrop z-[90]" onClick={() => done(null)} />
      <div className="fixed inset-0 z-[91] flex items-end sm:items-center justify-center p-3 sm:p-4 pb-[max(env(safe-area-inset-bottom),12px)] pointer-events-none">
        <div ref={box} role="dialog" aria-modal="true" aria-labelledby={t} className="sp-modal pointer-events-auto w-full max-w-md max-h-[min(86dvh,680px)] flex flex-col overflow-hidden">
          <div className="px-5 pt-5 pb-3 flex items-start gap-3">
            <span className={cn("w-11 h-11 rounded-[14px] flex items-center justify-center flex-shrink-0", ask.danger ? "bg-[#FDECEF] text-[#C2304F]" : "bg-[#EEE8FD] text-[#5B3FD0]")}><Mail className="w-5 h-5" aria-hidden /></span>
            <div className="min-w-0 flex-1">
              <h3 id={t} className="font-bold text-[#17151F] text-[18px] leading-snug">{ask.title ?? "Who gets an email?"}</h3>
              <p className="text-[#6B6680] text-[13.5px] mt-0.5">{ask.message ?? "Sent as soon as you save. Take the tick off anyone who should not be told."}</p>
            </div>
          </div>
          {ask.rows.length > 1 && (
            <div className="px-5 pb-2 flex items-center justify-between gap-3">
              <p className="text-[13px] font-semibold text-[#4A4658]" aria-live="polite">{on.length} of {ask.rows.length} ticked</p>
              <button type="button" onClick={() => setOff(on.length ? ask.rows.map(r => r.id) : [])} className="h-9 px-3 -mr-3 rounded-full text-[13px] font-semibold text-[#5B3FD0] hover:bg-[#F3EFFF]">{on.length ? "Untick all" : "Tick all"}</button>
            </div>
          )}
          <ul className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 pb-1">
            {ask.rows.map(r => {
              const ticked = !off.includes(r.id);
              return (
                <li key={r.id}>
                  <label className="flex items-start gap-3 rounded-[16px] px-2.5 py-3 cursor-pointer hover:bg-[#F7F5FB] transition-colors">
                    <input type="checkbox" checked={ticked} onChange={() => flip(r.id)} aria-label={`Tell ${r.name}`} className="peer sr-only" />
                    <span aria-hidden className={cn("mt-0.5 w-6 h-6 rounded-[8px] flex items-center justify-center flex-shrink-0 border-2 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-[#7D5CEF]/50 peer-focus-visible:ring-offset-2", ticked ? "bg-[#7D5CEF] border-[#7D5CEF] text-white" : "bg-white border-[#C9C4D6] text-transparent")}><Check className="w-4 h-4" strokeWidth={3} /></span>
                    <span className={cn("min-w-0 flex-1 transition-opacity", !ticked && "opacity-55")}>
                      <span className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-[#17151F]">{r.name}</span>
                        <span className={cn("h-6 px-2.5 rounded-full text-[12px] font-semibold inline-flex items-center flex-shrink-0", TONE[r.tone])}>{r.tag}</span>
                      </span>
                      {r.line && <span className="block text-[13px] text-[#4A4658] mt-0.5 break-words">{r.line}</span>}
                      {r.email && <span className="block text-[12.5px] text-[#6B6680] mt-0.5 [overflow-wrap:anywhere]">{r.email}</span>}
                      {r.note && <span className="block text-[12.5px] text-[#8A5200] mt-0.5">{r.note}</span>}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          <div className="px-5 pt-3 pb-5 flex gap-3 border-t border-[#EEEBF4]">
            <button type="button" onClick={() => done(null)} className="h-11 px-5 rounded-full bg-[#F1EFF6] text-[#17151F] text-sm font-semibold hover:bg-[#E4E0EC] transition-colors">{ask.back ?? "Go back"}</button>
            <button type="button" data-go onClick={() => done(on.map(r => r.id))}
              className={cn("flex-1 h-11 px-4 rounded-full text-white text-sm font-semibold transition-colors", ask.danger ? "bg-[#C2304F] hover:bg-[#A82843]" : "bg-[#7D5CEF] hover:bg-[#6143CF]")}>
              {mails ? `${ask.save} and email ${mails}` : on.length ? `${ask.save} and tell ${on.length}` : `${ask.save}, no email`}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
