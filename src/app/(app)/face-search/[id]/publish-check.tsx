"use client";

/**
 * "Ready to publish?" — what a studio should look at before guests get the link.
 * Built only from what the gallery page already has, so it is always in step with it.
 *   stop = guests could not use it (Publish waits)   warn = works, but something is missing   info = good to know
 */
import { AlertCircle, AlertTriangle, CheckCircle2, ClipboardCheck, Info, Loader2, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { CARD_SHADOW } from "@/components/ui/apple";
import { FormDrawer } from "@/components/ui/form-kit";
import { num, type FaceDetail } from "@/lib/face";
import { asksPin, problems, type PageId } from "@/components/face/settings/model";

export type CheckGo = "add" | "retry" | "failed" | "credits" | "share" | PageId;
export type Check = { tone: "stop" | "warn" | "info" | "ok"; title: string; text?: string; go?: { label: string; to: CheckGo }; /** About the settings themselves (the settings' own Overview lists these already) */ set?: boolean };

/** Today in Bangladesh as YYYY-MM-DD (the gallery's last day ends at midnight there). */
const todayBD = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);

export function publishChecks(g: FaceDetail): Check[] {
  const c = g.counts;
  const s = g.settings;
  const out: Check[] = [];
  const pl = (n: number, w: string) => `${num(n)} ${w}${n === 1 ? "" : "s"}`;

  // Things that stop guests from using the gallery.
  if (g.off) out.push({ tone: "stop", title: "Face Search is switched off", text: g.off });
  if (!g.ready) out.push({ tone: "stop", title: "Face Search is still being set up", text: "Guests can't search yet. Photos you add wait and are read once it is ready." });
  if (!c.ready && c.waiting) out.push({ tone: "stop", title: `${pl(c.waiting, "photo")} still being read`, text: "Publish opens as soon as the first photo is ready. It takes a few seconds per photo." });
  else if (!c.ready) out.push({ tone: "stop", title: "No photos yet", text: "Add your photos first. Guests find themselves in these.", go: { label: "Add photos", to: "add" } });
  if (s.expiresAt && s.expiresAt < todayBD()) out.push({ tone: "stop", title: "The last open day has passed", text: `It was set to close after ${s.expiresAt}. Guests would see “closed”. Change or clear the date.`, go: { label: "Change date", to: "basic" } });

  // It works, but something is missing.
  if (c.ready && c.waiting) out.push({ tone: "warn", title: `${pl(c.waiting, "photo")} still being read`, text: "You can publish now. These join by themselves when ready, and guests who searched are looked at again." });
  if (c.failed) out.push({ tone: "warn", title: `${pl(c.failed, "photo")} could not be read`, text: "Guests won't find themselves in these. Try again, or remove them.", go: { label: "Try again", to: "retry" } });
  if (g.credits.total <= 0) out.push({ tone: "warn", title: "No credits left", text: "Photos you add from now on will wait until you buy credits.", go: { label: "Buy credits", to: "credits" } });
  else if (g.credits.total < 50) out.push({ tone: "warn", title: `Only ${pl(g.credits.total, "credit")} left`, text: "Each new photo uses 1 credit. Top up before the event if you will add more.", go: { label: "Buy credits", to: "credits" } });

  for (const p of problems(s)) out.push({ tone: "warn", title: p.title, text: p.text, go: { label: "Change", to: p.page }, set: true });

  // Good to know.
  if (c.noFace && c.noFace >= Math.max(5, c.ready * 0.3)) out.push({ tone: "info", title: `${pl(c.noFace, "photo")} with no face`, text: "Decor, venue and detail shots. Guests see them only if you mark them as Highlights." });
  if (asksPin(s)) out.push({ tone: "info", title: `Guests need the code ${s.pin}`, text: "Put it on the QR poster or in your message, or guests can't get in.", go: { label: "Open Share", to: "share" } });
  if (s.guestsSee === "all") out.push({ tone: "info", title: "Every guest sees every photo", text: "The selfie only puts their own photos first.", go: { label: "Change", to: "see" } });

  // What is fine (shown short, after the rest).
  if (c.ready) out.push({ tone: "ok", title: `${pl(c.ready, "photo")} ready`, text: c.faces ? `${num(c.faces)} faces found` : undefined });
  out.push({ tone: "ok", title: "Guest link and QR are ready" });
  return out;
}

const TONE = {
  stop: { icon: AlertCircle, ring: "bg-[#FDECEF] text-[#A82743]", label: "Must fix" },
  warn: { icon: AlertTriangle, ring: "bg-[#FFF3E0] text-[#8A5200]", label: "Check" },
  info: { icon: Info, ring: "bg-[#EEE8FD] text-[#4B32B8]", label: "Good to know" },
  ok: { icon: CheckCircle2, ring: "bg-[#E2F4EA] text-[#1F8A5B]", label: "Ready" },
} as const;

/** How many things to look at before publishing (stop + warn). */
export const toFix = (list: Check[]) => list.filter(x => x.tone === "stop" || x.tone === "warn").length;

/** A one-line strip on galleries not published yet: "2 things to check before you publish". */
export function PublishStrip({ list, onOpen }: { list: Check[]; onOpen: () => void }) {
  const n = toFix(list);
  const stop = list.some(x => x.tone === "stop");
  return (
    <div className={cn("mb-4 rounded-[18px] bg-white p-3 pl-4 flex items-center gap-3", CARD_SHADOW)}>
      <span className={cn("w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0", n ? (stop ? TONE.stop.ring : TONE.warn.ring) : TONE.ok.ring)}>
        {n ? <ClipboardCheck className="w-[18px] h-[18px]" /> : <CheckCircle2 className="w-[18px] h-[18px]" />}
      </span>
      <p className="flex-1 min-w-0 text-[14px] text-[#17151F] leading-snug">
        {n ? <><b>{n} thing{n === 1 ? "" : "s"} to check</b> <span className="text-[#6B6680]">before you publish</span></> : <><b>Ready to publish.</b> <span className="text-[#6B6680]">Everything looks good.</span></>}
      </p>
      <button type="button" onClick={onOpen} className="h-10 px-4 rounded-full bg-[#F5F3FA] text-[13px] font-semibold text-[#17151F] hover:bg-[#EEEBF4] flex-shrink-0">{n ? "Check" : "See list"}</button>
    </div>
  );
}

/** The list itself, in a side sheet. Publish waits while something must be fixed. */
export function PublishCheck({ open, list, busy, onClose, onGo, onPublish, published }: {
  open: boolean; list: Check[]; busy: boolean; published: boolean;
  onClose: () => void; onGo: (to: CheckGo) => void; onPublish: () => void;
}) {
  const stop = list.some(x => x.tone === "stop");
  const n = toFix(list);
  const order = ["stop", "warn", "info", "ok"] as const;
  return (
    <FormDrawer open={open} onClose={onClose} icon={ClipboardCheck} color="green" title={published ? "Gallery check" : "Ready to publish?"}
      sub={stop ? "Fix the red ones first" : n ? `${n} thing${n === 1 ? "" : "s"} to look at. You can still publish.` : "Everything looks good"}
      footer={published
        ? <button type="button" onClick={onClose} className="flex-1 h-12 rounded-full bg-[#17151F] text-white text-[14px] font-semibold">Done</button>
        : <>
          <button type="button" onClick={onClose} className="h-12 px-5 rounded-full bg-white text-[14px] font-semibold text-[#17151F] border border-[#EEEBF4]">Not yet</button>
          <button type="button" disabled={stop || busy} onClick={onPublish} className="flex-1 h-12 rounded-full bg-[#1F8A5B] text-white text-[14px] font-semibold disabled:opacity-40 inline-flex items-center justify-center gap-2">
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}{n && !stop ? "Publish anyway" : "Publish"}
          </button>
        </>}>
      <div className="space-y-4">
        {order.map(tone => {
          const rows = list.filter(x => x.tone === tone);
          if (!rows.length) return null;
          const T = TONE[tone];
          return (
            <section key={tone}>
              <h3 className="px-1 mb-2 text-[12px] font-bold text-[#6B6680]">{T.label}</h3>
              <ul className={cn("bg-white rounded-[18px] divide-y divide-[#F1EFF6]", CARD_SHADOW)}>
                {rows.map(x => (
                  <li key={x.title} className={cn("flex gap-3 p-3.5", tone === "ok" && "py-3")}>
                    <span className={cn("w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0", T.ring)}><T.icon className="w-4 h-4" /></span>
                    <div className="flex-1 min-w-0">
                      <p className="text-[14px] font-semibold text-[#17151F] leading-snug">{x.title}</p>
                      {x.text && <p className="text-[13px] text-[#6B6680] leading-snug mt-0.5">{x.text}</p>}
                      {x.go && (
                        <button type="button" onClick={() => onGo(x.go!.to)} className="mt-2 h-9 px-3.5 rounded-full bg-[#F5F3FA] text-[13px] font-semibold text-[#17151F] hover:bg-[#EEEBF4] inline-flex items-center gap-1.5">
                          {x.go.to === "retry" && <RefreshCw className="w-3.5 h-3.5" />}{x.go.label}
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </FormDrawer>
  );
}
