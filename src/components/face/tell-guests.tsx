"use client";

/**
 * "12 guests have new photos. Email them now?": comes up by itself when photos added to a published gallery have
 * finished uploading and were read (lib/face-tell.ts). Nothing goes to a guest until the studio presses the button.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Images, Loader2, Mail, MessageCircle } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { notify } from "@/components/feedback";
import { errText, num } from "@/lib/face";
import { onWatch, unwatchFace, watched, watchFace } from "@/lib/face-tell";
import { faceUploadsRunning } from "@/lib/drive-uploader";

type State = { title: string; busy: boolean; ask: boolean; guests: number; emails: number; phones: number };
const g = (n: number) => `${num(n)} guest${n === 1 ? "" : "s"}`;
/** Another window or form is open: wait, so typing is not covered. */
const covered = () => !!document.querySelector(".sp-modal, .sp-drawer, [aria-modal='true']");

export function TellGuests() {
  const router = useRouter();
  const [ask, setAsk] = useState<(State & { id: string }) | null>(null);
  const [sending, setSending] = useState(false);
  const open = useRef(false), looking = useRef(false), go = useRef<HTMLButtonElement>(null);
  useEffect(() => { open.current = !!ask; if (ask) go.current?.focus(); }, [ask]);

  const look = useCallback(async () => {
    if (open.current || looking.current || document.visibilityState !== "visible") return;
    looking.current = true;
    try {
      for (const id of watched()) {
        if (faceUploadsRunning(id)) { watchFace(id); continue; }
        const r = await apiFetch(`${API}/face-search/${id}/tell`).catch(() => null);
        if (r && [403, 404].includes(r.status)) { unwatchFace(id); continue; }
        const s = r?.ok ? await r.json().catch(() => null) as State | null : null;
        if (!s) continue;
        if (s.busy) { watchFace(id); continue; }
        if (!s.ask) continue;
        if (covered()) { watchFace(id); continue; }
        setAsk({ ...s, id });
        return;
      }
    } finally { looking.current = false; }
  }, []);
  useEffect(() => {
    const t = setInterval(() => { if (watched().length) void look(); }, 6000);
    const off = onWatch(() => { setTimeout(() => void look(), 400); });
    return () => { clearInterval(t); off(); };
  }, [look]);

  const later = useCallback(async () => {
    if (!ask || sending) return;
    unwatchFace(ask.id); setAsk(null);
    await apiFetch(`${API}/face-search/${ask.id}/tell/later`, { method: "POST" }).catch(() => null);
  }, [ask, sending]);
  useEffect(() => {
    if (!ask) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); void later(); } };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [ask, later]);
  if (!ask) return null;

  async function send() {
    const a = ask!;
    if (!a.emails) { unwatchFace(a.id); setAsk(null); void apiFetch(`${API}/face-search/${a.id}/tell/later`, { method: "POST" }).catch(() => null); router.push(`/face-search/${a.id}?tab=guests`); return; }
    setSending(true);
    const r = await apiFetch(`${API}/face-search/${a.id}/notify`, { method: "POST" }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setSending(false);
    if (!r?.ok) return notify(r?.status === 429 ? "Please wait a minute, then try again." : errText(d, "The emails did not go. Please try again."), { error: true });
    unwatchFace(a.id); setAsk(null);
    notify(d.emailed ? `${g(d.emailed)} emailed` : "Everyone is up to date");
    window.dispatchEvent(new Event("stupanel:face-told"));
  }

  return (
    <>
      <div className="sp-backdrop z-[88]" onClick={() => void later()} />
      <div className="fixed inset-0 z-[89] flex items-end sm:items-center justify-center p-3 sm:p-4 pb-[max(env(safe-area-inset-bottom),12px)] pointer-events-none">
        <div role="dialog" aria-modal="true" aria-labelledby="tell-t" className="sp-modal pointer-events-auto w-full max-w-md p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <span className="w-11 h-11 rounded-[14px] bg-[#EEE8FD] text-[#5B3FD0] flex items-center justify-center flex-shrink-0"><Images className="w-5 h-5" aria-hidden /></span>
            <div className="min-w-0 flex-1">
              <h3 id="tell-t" className="font-bold text-[#17151F] text-[18px] leading-snug">{g(ask.guests)} {ask.guests === 1 ? "has" : "have"} new photos</h3>
              <p className="text-[13.5px] text-[#6B6680] mt-0.5 break-words">Your new photos are ready in “{ask.title}”. Nobody is told until you press the button.</p>
            </div>
          </div>
          <ul className="mt-4 rounded-[16px] bg-[#F7F5FB] px-4 py-1 divide-y divide-[#E9E5F2]">
            {ask.emails > 0 && <li className="py-3 flex items-center gap-3 text-[14px] text-[#17151F]"><Mail className="w-4.5 h-4.5 text-[#5B3FD0] flex-shrink-0" aria-hidden /><span><b>{g(ask.emails)}</b> by email, with a button to their own photos</span></li>}
            {ask.phones > 0 && <li className="py-3 flex items-center gap-3 text-[14px] text-[#17151F]"><MessageCircle className="w-4.5 h-4.5 text-[#176B47] flex-shrink-0" aria-hidden /><span><b>{g(ask.phones)}</b> on WhatsApp: you send those from the Guests tab</span></li>}
          </ul>
          <div className="mt-5 flex gap-3">
            <button type="button" onClick={() => void later()} disabled={sending} className="h-11 px-5 rounded-full bg-[#F1EFF6] text-[#17151F] text-sm font-semibold hover:bg-[#E4E0EC] transition-colors disabled:opacity-50">Not now</button>
            <button ref={go} type="button" onClick={() => void send()} disabled={sending} className="flex-1 h-11 px-4 rounded-full bg-[#7D5CEF] hover:bg-[#6143CF] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60">
              {sending && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />}{sending ? "Sending…" : ask.emails ? `Email ${g(ask.emails)}` : "Open the Guests tab"}
            </button>
          </div>
          <p className="mt-3 text-[12.5px] text-[#6B6680] text-center">You can also do it later in the Guests tab.</p>
        </div>
      </div>
    </>
  );
}
