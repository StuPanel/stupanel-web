"use client";

/** The client's own link for relatives: photos and films only, no payments and no messages. On and off as they like. */
import { useState } from "react";
import { Check, Copy, Loader2, Share, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { askConfirm, copyText, notify } from "@/components/feedback";
import { isTouch } from "@/lib/delivery-save";
import { PILL } from "./kit";

export function ShareFamily({ token, program, save }: { token: string | null; program: string; save: (on: boolean) => Promise<string | null> }) {
  const [t, setT] = useState(token);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const url = t ? `${window.location.origin}/d/${t}` : "";
  async function set(on: boolean) {
    if (busy) return;
    if (!on && !(await askConfirm({ title: "Turn the link off?", message: "People who have it can no longer open the photos and films here. You can make a new link later.", confirmLabel: "Turn off", danger: true }))) return;
    setBusy(true);
    try { setT(await save(on)); setCopied(false); }
    catch { notify("That did not work. Check your internet and try again.", { error: true }); }
    finally { setBusy(false); }
  }
  async function give() {
    if (isTouch() && navigator.share) { try { await navigator.share({ title: program, text: `Photos and films: ${program}`, url }); } catch { /* closed the sheet */ } return; }
    await copyText(url); setCopied(true); setTimeout(() => setCopied(false), 2500);
  }
  return (
    <section aria-labelledby="family" className="rounded-[26px] bg-white p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,46,42,.05)] flex flex-col sm:flex-row sm:items-center gap-4">
      <span className="hidden sm:flex w-12 h-12 rounded-full bg-[#E3F4EE] text-[#0B7F60] items-center justify-center flex-shrink-0"><Users className="w-5 h-5" aria-hidden="true" /></span>
      <div className="flex-1 min-w-0">
        <h2 id="family" className="text-[17px] font-bold text-[#0F2E2A]">Share with family and friends</h2>
        <p className="mt-0.5 text-[14px] leading-relaxed text-[#4A6762]">{t ? "The link is on. Anyone who has it sees the photos and films, and nothing else from this page." : "Give them their own link. They see the photos and films, never your payments or messages."}</p>
        {t && <p className="mt-1.5 text-[13px] font-semibold text-[#0F2E2A] truncate">{url.replace(/^https?:\/\//, "")}</p>}
      </div>
      {t ? (
        <div className="flex gap-2 flex-shrink-0">
          <button type="button" onClick={() => set(false)} disabled={busy} className={cn(PILL, "h-12 px-4 text-[14px] text-[#9C2340] hover:bg-[#FDECEF]")}>Turn off</button>
          <button type="button" onClick={give} className={cn(PILL, "h-12 px-5 text-[15px] flex-1 bg-[#0F2E2A] hover:bg-[#1A443E] text-white")}>{copied ? <Check className="w-[18px] h-[18px]" aria-hidden="true" /> : isTouch() ? <Share className="w-[18px] h-[18px]" aria-hidden="true" /> : <Copy className="w-[18px] h-[18px]" aria-hidden="true" />}{copied ? "Copied" : isTouch() ? "Send link" : "Copy link"}</button>
        </div>
      ) : (
        <button type="button" onClick={() => set(true)} disabled={busy} className={cn(PILL, "h-12 px-5 text-[15px] flex-shrink-0 bg-[#0F2E2A] hover:bg-[#1A443E] text-white")}>{busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}Make a link</button>
      )}
    </section>
  );
}
