"use client";
/**
 * StuPanel Live from a computer goes on after a refresh (lib/computer-live.ts). Mostly by itself, with a short message;
 * when the browser wants the person's yes for the folder again, this line stays on every page until they press Go on or Stop.
 */
import { useEffect, useState } from "react";
import { Laptop, Loader2, Play } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { notify } from "@/components/feedback";
import { computerSender, endKept, goOnAfterRefresh, onLiveWaiting } from "@/lib/computer-live";
import type { Kept } from "@/lib/live-keep";

/** Studio and person from the sign-in (one person can work in two studios). */
function signedIn() {
  try {
    const p = JSON.parse(atob((localStorage.getItem("access_token") ?? "").split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))) as { companyId?: string; sub?: string };
    return p.companyId && p.sub ? `${p.companyId}:${p.sub}` : null;
  } catch { return null; }
}

export function LiveGoOn() {
  const { user } = useAuth();
  const [list, setList] = useState<Kept[]>([]);
  const [busy, setBusy] = useState(false);
  const me = user && !user.impersonatedBy ? user.id ?? user.email : null;
  useEffect(() => onLiveWaiting(setList), []);
  useEffect(() => {
    void goOnAfterRefresh(me ? signedIn() : null).then(on => { if (on.length) notify(`Live is still on: sending from “${on[0].folder}”${on[0].title ? ` to ${on[0].title}` : ""}`); });
  }, [me]);

  const k = list[0];
  if (!k) return null;
  async function goOn() {
    setBusy(true);
    const ok = await computerSender(k.galleryId).goOnAsked(k).catch(() => false);
    setBusy(false);
    if (ok) notify("Live is on again");
    else notify(computerSender(k.galleryId).state.error ?? "It could not go on. Choose the folder again in the event’s Live tab.", { error: true });
  }
  return (
    <div role="alert" className="fixed z-[55] inset-x-3 bottom-24 lg:bottom-6 mx-auto max-w-[620px] rounded-[20px] bg-white border border-[#E4E0EC] shadow-[0_24px_60px_-20px_rgba(22,18,40,.45)] p-4 flex flex-wrap items-center gap-3">
      <span className="w-11 h-11 rounded-2xl bg-[#FFF4DC] text-[#7A5410] flex items-center justify-center flex-shrink-0"><Laptop className="w-5 h-5" aria-hidden /></span>
      <div className="flex-1 min-w-[200px]">
        <p className="text-[15px] font-bold text-[#17151F]">Live stopped when the page closed</p>
        <p className="text-[13.5px] text-[#5B5670] break-words">{k.title ? `${k.title} · ` : ""}Folder: {k.folder}. Photos that came in meanwhile go too.</p>
      </div>
      <div className="flex gap-2 ml-auto">
        <button type="button" disabled={busy} onClick={() => void endKept(k)} className="h-11 px-4 rounded-full bg-[#F5F3FA] hover:bg-[#EEEBF4] text-[14px] font-semibold text-[#4A4658]">Stop</button>
        <button type="button" disabled={busy} onClick={() => void goOn()} className="h-11 px-5 rounded-full bg-[#7D5CEF] hover:bg-[#6143CF] text-white text-[14px] font-bold inline-flex items-center gap-2 disabled:opacity-60">
          {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <Play className="w-4 h-4" fill="currentColor" aria-hidden />}Go on
        </button>
      </div>
    </div>
  );
}
