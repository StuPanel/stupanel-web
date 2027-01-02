"use client";

/** What was sent and is not surely in the conversation yet, at the end of it. */
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Look } from "@/components/support/pictures";
import type { Out, SupportDraft } from "@/lib/support-draft";

/** What the person chose for it, without what belonged to that one send. */
const choices = (x: Out["extra"]) => Object.fromEntries(Object.entries(x).filter(([k]) => k !== "seen" && k !== "anyway"));

export function Outbox({ draft, dark, note }: { draft: SupportDraft; dark?: boolean; /** "Team note" on one of these. */ note?: (o: Out) => string}) {
  const btn = cn("h-9 px-3.5 rounded-full text-[13px] font-semibold", dark ? "bg-slate-700 hover:bg-slate-600 text-white" : "bg-white text-[#4A4658] hover:bg-[#F7F5FB]");
  return <>{draft.out.map(o => {
    const wait = o.state === "sending" || o.state === "here", label = note?.(o);
    return (
      <div key={o.key} className="flex justify-end" role={wait ? "status" : "alert"}>
        <div className={cn("max-w-[85%] sm:max-w-[75%] rounded-[18px] px-4 py-2.5 border border-dashed", dark ? "border-slate-500 bg-slate-700/40 text-slate-100" : "border-[#B5A4EE] bg-[#F4F0FF] text-[#17151F]")}>
          <p className={cn("text-xs mb-0.5 inline-flex items-center gap-1.5", dark ? "text-slate-300" : "text-[#5E5970]")}>{wait && <Loader2 className="w-3 h-3 animate-spin" aria-hidden />}{label && <b className="font-semibold">{label}</b>}{o.state === "sending" ? "Sending…" : o.state === "here" ? "Sent" : o.state === "no" ? "Not sent" : "Not known if it arrived"}</p>
          {o.text && <p className="text-[15px] leading-relaxed whitespace-pre-wrap break-words">{o.text}</p>}
          {o.pics.length > 0 && <div className="flex flex-wrap gap-1.5 mt-1.5">{o.pics.map(p => <span key={p.id} className="block w-14 h-14 rounded-[10px] overflow-hidden bg-black/10"><Look p={p} /></span>)}</div>}
          {!wait && <>
            <p className={cn("text-[13px] mt-1.5", dark ? "text-amber-200" : "text-[#8A5200]")}>{o.state === "no" ? o.why : "No answer came. Send it again: if it did arrive, it stays one message."}</p>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {o.newer ? <button type="button" onClick={() => draft.again(o.key, { anyway: true })} className={btn}>Send anyway</button> : <button type="button" onClick={() => draft.again(o.key)} className={btn}>{o.state === "no" ? "Try again" : "Send again"}</button>}
              {o.state === "no" && <button type="button" onClick={() => draft.edit(o.key, choices(o.extra))} className={btn}>Change it</button>}
              <button type="button" onClick={() => draft.forget(o.key)} className={btn}>Take it away</button>
            </div>
          </>}
        </div>
      </div>
    );
  })}</>;
}
