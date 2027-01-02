"use client";

/**
 * A gallery's Live tab: StuPanel Live (the phone app). Get the app, see which phones are sending now,
 * stop one, and — when "Check before guests see them" is on — approve the photos that came in.
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Ban, Camera, Check, CheckCheck, ChevronRight, Copy, Download, EyeOff, Loader2, Smartphone, Trash2, Undo2 } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { askConfirm, notify } from "@/components/feedback";
import { CARD_SHADOW } from "@/components/ui/apple";
import { CameraGuideSheet } from "@/components/face/camera-guide";
import { ComputerSender } from "@/components/face/computer-sender";
import { NotFresh, NotLoaded } from "@/components/ui/section-state";
import { LIVE_APP_PAGE, facePhotoUrl, num, photosOf, type FaceDetail, type LiveDevice, type LivePanel } from "@/lib/face";
import { useGrown } from "@/lib/use-grown";
import { isRec, nums, useRecord, type Read } from "@/lib/use-section";

const panelOf: Read<LivePanel> = v => (isRec(v) && Array.isArray(v.devices) && nums(v.totals, ["sent", "waitingReview"]) ? v as unknown as LivePanel : null);
const json = (body: unknown) => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

const ago = (iso: string | null) => {
  if (!iso) return "—";
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s} s ago`;
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
};

const STATE: Record<LiveDevice["state"], { label: string; cls: string }> = {
  sending: { label: "Live now", cls: "bg-[#E7F5EE] text-[#176B47]" },
  idle: { label: "Quiet", cls: "bg-[#F1EFF6] text-[#4A4658]" },
  ended: { label: "Stopped Live", cls: "bg-[#F1EFF6] text-[#6B6680]" },
  stopped: { label: "Stopped by you", cls: "bg-[#FDECEF] text-[#A82743]" },
};

export function LiveTab({ g, onSettings, onChanged }: { g: FaceDetail; onSettings: () => void; onChanged: () => void }) {
  const panel = useRecord(`${API}/live/${g.id}/panel`, panelOf), p = panel.data;
  /** The photos that wait for a yes: their own list, with their own count and their own "could not load". */
  const queue = useGrown(`${API}/face-search/${g.id}/photos?filter=review`, photosOf, 120);
  const { load: loadPanel, soon: soonPanel } = panel, { load: loadQueue, soon: soonQueue } = queue;
  const [busy, setBusy] = useState<string | null>(null);
  const [guide, setGuide] = useState(false);

  // Live means live: look again every 10 seconds while this tab is open.
  const look = useCallback(() => { soonPanel(); soonQueue(); }, [soonPanel, soonQueue]);
  useEffect(() => { const t = setInterval(look, 10_000); return () => clearInterval(t); }, [look]);

  async function block(d: LiveDevice, blocked: boolean) {
    if (busy || (blocked && !(await askConfirm({ title: `Stop ${d.userName || "this phone"}?`, message: "Photos from this phone stop going to this event at once. You can allow it again any time.", confirmLabel: "Stop this phone", danger: true })))) return;
    setBusy(d.id);
    const r = await apiFetch(`${API}/live/${g.id}/devices/${d.id}`, json({ blocked })).catch(() => null);
    setBusy(null);
    if (r?.ok) panel.patch(x => ({ ...x, devices: x.devices.map(y => (y.id === d.id ? { ...y, blocked, state: blocked ? "stopped" : y.state === "stopped" ? "idle" : y.state } : y)) }));
    void loadPanel();
    if (r?.ok) notify(blocked ? "This phone is stopped for this event." : "This phone can send again.");
    else notify(r ? "Could not change it. Please try again." : "No answer came. Look at the phone’s status here before you try again.", { error: true });
  }

  /** A yes or a no for photos that wait. What the server confirmed leaves the list at once; then the list is read again. */
  async function decide(tag: string, path: string, init: RequestInit, ids: string[], ok: (n: number) => string) {
    setBusy(tag);
    const r = await apiFetch(`${API}/face-search/${g.id}${path}`, init).catch(() => null);
    const d: unknown = r?.ok ? await r.json().catch(() => null) : null;
    setBusy(null);
    if (r?.ok) {
      const set = new Set(ids), n = isRec(d) ? Number(d.changed ?? d.removed) : NaN;
      queue.patch(l => { const rows = l.rows.filter(x => !set.has(x.id)); return { rows, total: Math.max(rows.length, l.total - (l.rows.length - rows.length)) }; });
      notify(ok(Number.isFinite(n) ? n : ids.length));
    } else notify(r ? "Could not do that. Please try again." : "No answer came. The photos that wait are read again, so you can see if it was done.", { error: true });
    void loadQueue(r?.ok ? {} : { old: true }); void loadPanel(); onChanged();
  }
  const blocked = !!busy || queue.old;
  async function approve(ids: string[]) {
    if (!ids.length || blocked) return;
    await decide("approve", "/photos", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids, hidden: false }) }, ids,
      n => (n === 1 ? "Approved — guests can get it now." : `${num(n)} photos approved — guests can get them now.`));
  }
  async function remove(ids: string[]) {
    if (blocked || !(await askConfirm({ title: ids.length === 1 ? "Take this photo out?" : `Take ${ids.length} photos out?`, message: "It leaves the gallery; the file stays on your Drive. The credit is not given back.", confirmLabel: "Take out", danger: true }))) return;
    await decide("remove", "/photos/remove", json({ ids }), ids, n => (n === 1 ? "Photo taken out." : `${num(n)} photos taken out.`));
  }

  const rows = queue.rows ?? [];
  /** The list's own count; while it is not known, what the numbers above say. */
  const waits = queue.state === "ready" && !queue.failed ? queue.total : p && !panel.failed ? p.totals.waitingReview : queue.rows ? queue.total : null;
  const appLink = typeof window === "undefined" ? LIVE_APP_PAGE : `${window.location.origin}${LIVE_APP_PAGE}`;
  const sending = p?.devices.filter(d => d.state === "sending").length ?? 0;

  return (
    <div className="space-y-5">
      {/* The app */}
      <div className={cn("bg-[#17151F] text-white rounded-[24px] p-5 sm:p-6 flex flex-col md:flex-row md:items-center gap-4")}>
        <span className="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center flex-shrink-0"><Smartphone className="w-6 h-6" /></span>
        <div className="flex-1 min-w-0">
          <p className="text-[16px] font-bold">StuPanel Live app</p>
          <p className="text-[13.5px] text-white/75 mt-0.5">Send photos from the camera while you shoot. Android. Install it on the phone each photographer carries, sign in, pick this event.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={LIVE_APP_PAGE} target="_blank" className="h-11 px-4 rounded-full bg-white text-[#17151F] text-[13.5px] font-semibold inline-flex items-center gap-1.5"><Download className="w-4 h-4" />Get the app</Link>
          <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(appLink); notify("Link copied — send it to your photographers."); } catch { notify("Could not copy.", { error: true }); } }}
            className="h-11 px-4 rounded-full bg-white/10 text-white text-[13.5px] font-semibold inline-flex items-center gap-1.5 hover:bg-white/15"><Copy className="w-4 h-4" />Copy link for the team</button>
        </div>
      </div>

      {/* Camera set-up guide */}
      <button type="button" onClick={() => setGuide(true)} className={cn("w-full text-left bg-white rounded-[20px] p-4 sm:p-5 flex items-center gap-4 hover:bg-[#FAF9FC] transition-colors", CARD_SHADOW)}>
        <span className="w-12 h-12 rounded-2xl bg-[#EEE8FD] text-[#5B3FD0] flex items-center justify-center flex-shrink-0"><Camera className="w-6 h-6" /></span>
        <span className="flex-1 min-w-0">
          <span className="block text-[15.5px] font-bold text-[#17151F]">Connect your camera</span>
          <span className="block text-[13.5px] text-[#6B6680] mt-0.5">Step-by-step for Sony and the phone camera: what to do on the phone, then on the camera.</span>
        </span>
        <ChevronRight className="w-5 h-5 text-[#8A8599] flex-shrink-0" aria-hidden="true" />
      </button>
      {guide && <CameraGuideSheet onClose={() => setGuide(false)} />}

      {/* From a folder on this computer */}
      <ComputerSender galleryId={g.id} title={g.title} onSent={look} />

      {panel.failed && p && <NotFresh what="Could not look at the phones and numbers again. What you see may be a little old." onRetry={() => void loadPanel()} busy={panel.busy} action="Try again" />}

      {p?.noCredits && (
        <div role="status" className="rounded-[20px] bg-[#FFF4DC] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex-1 min-w-0">
            <p className="text-[15px] font-bold text-[#5E3E06]">{p.totals.onTheWay ? `${num(p.totals.onTheWay)} Live photo${p.totals.onTheWay === 1 ? "" : "s"} waiting: no credits left` : "No credits left"}</p>
            <p className="text-[13.5px] text-[#7A5410] mt-0.5">New photos stay safe on your Drive. They go into the gallery by themselves when you add credits.</p>
          </div>
          <Link href="/face-search/credits" className="h-11 px-5 rounded-full bg-[#17151F] text-white text-[13.5px] font-semibold inline-flex items-center justify-center flex-shrink-0">Get credits</Link>
        </div>
      )}

      {/* Numbers */}
      <div className={cn("bg-white rounded-[20px] grid grid-cols-2 lg:grid-cols-4 overflow-hidden", CARD_SHADOW)}>
        <Num label="Phones live now" value={p ? num(sending) : "…"} sub={p ? `${num(p.devices.length)} phone${p.devices.length === 1 ? "" : "s"} used for this event` : ""} good={sending > 0} />
        <Num label="Photos from the app" value={p ? num(p.totals.sent) : "…"} sub={p?.totals.onTheWay ? `${num(p.totals.onTheWay)} more on the way` : p?.max ? `Limit ${num(p.max)}` : "No limit"} />
        <Num label="Waiting for you" value={waits === null ? "…" : num(waits)} sub={p?.review ? "Check before guests see them" : "Guests see them at once"} />
        <Num label="Guests who got photos" value={p ? num(p.totals.guestsWithPhotos) : "…"} sub={`${num(p?.totals.creditsUsed ?? 0)} credits for app photos`} />
      </div>

      {/* Phones */}
      <section>
        <div className="flex items-end justify-between gap-3 px-1 mb-2">
          <h2 className="text-[13px] font-bold text-[#4A4658]">Phones</h2>
          <button type="button" onClick={onSettings} className="text-[13px] font-semibold text-[#5B3FD0]">Live settings</button>
        </div>
        <div className={cn("bg-white rounded-[20px] overflow-hidden", CARD_SHADOW)}>
          {!p && panel.failed ? <NotLoaded what="The phones and numbers did not load. It is tried again every few seconds." onRetry={panel.retry} />
            : !p ? <div className="p-6 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-[#8A8599]" /></div>
            : !p.devices.length ? (
              <p className="p-6 text-[14px] text-[#6B6680] text-center">No phone has sent photos to this event yet. Open StuPanel Live on a phone, sign in and choose <b className="text-[#17151F]">{g.title}</b>.</p>
            ) : p.devices.map((d, i) => (
              <div key={d.id} className={cn("px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center gap-3", i > 0 && "border-t border-[#EEEBF4]")}>
                <div className="flex-1 min-w-0">
                  <p className="text-[14.5px] font-semibold text-[#17151F] truncate">{d.userName || "Team member"} <span className="font-normal text-[#6B6680]">· {d.deviceName || "Android phone"}</span></p>
                  <p className="text-[12.5px] text-[#6B6680]">{num(d.photos)} photo{d.photos === 1 ? "" : "s"} · last photo {ago(d.lastPhotoAt)} · seen {ago(d.lastSeenAt)}{d.appVersion ? ` · app ${d.appVersion}` : ""}</p>
                </div>
                <span className={cn("self-start sm:self-center h-7 px-2.5 rounded-full text-[12px] font-bold inline-flex items-center", STATE[d.state].cls)}>{STATE[d.state].label}</span>
                {d.blocked
                  ? <button type="button" disabled={!!busy} onClick={() => block(d, false)} className="h-10 px-4 rounded-full bg-[#F5F3FA] text-[#17151F] text-[13px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"><Undo2 className="w-4 h-4" />Allow again</button>
                  : <button type="button" disabled={!!busy} onClick={() => block(d, true)} className={cn("h-10 px-4 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50", d.state === "ended" ? "bg-[#F5F3FA] text-[#4A4658]" : "bg-[#FDECEF] text-[#A82743]")}><Ban className="w-4 h-4" />{d.state === "ended" ? "Block this phone" : "Stop this phone"}</button>}
              </div>
            ))}
        </div>
      </section>

      {/* Check first */}
      {(p?.review || rows.length > 0 || queue.state === "error" || queue.failed || !!waits) && (
        <section aria-label="Waiting for you">
          <div className="flex flex-wrap items-end justify-between gap-3 px-1 mb-2">
            <h2 className="text-[13px] font-bold text-[#4A4658] inline-flex items-center gap-1.5"><EyeOff className="w-4 h-4" />Waiting for you{waits ? ` (${num(waits)})` : ""}</h2>
            {rows.length > 0 && (
              <button type="button" disabled={blocked} onClick={() => approve(rows.map(x => x.id))}
                className="h-10 px-4 rounded-full bg-[#1F8A5B] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50">
                {busy === "approve" ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCheck className="w-4 h-4" />}{queue.left ? `Approve these ${num(rows.length)}` : "Approve all"}
              </button>
            )}
          </div>
          {queue.failed && <NotFresh className="mb-3" what="Could not look at the waiting photos again, so they may have changed. Try again before you decide." onRetry={() => void loadQueue()} busy={queue.busy} action="Try again" />}
          {queue.state === "error" ? (
            <div className={cn("bg-white rounded-[20px]", CARD_SHADOW)}><NotLoaded what="The photos that wait for you did not load." onRetry={() => void loadQueue()} /></div>
          ) : queue.state === "loading" ? (
            <div role="status" aria-label="Loading" className={cn("bg-white rounded-[20px] p-6 flex justify-center", CARD_SHADOW)}><Loader2 className="w-5 h-5 animate-spin text-[#8A8599]" /></div>
          ) : !rows.length ? (
            <div className={cn("bg-white rounded-[20px] p-6 text-center text-[14px] text-[#6B6680]", CARD_SHADOW)}>Nothing waiting. Photos from the app show up here first; guests get them after you approve.</div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2">
              {rows.map(x => (
                <div key={x.id} className="relative aspect-square rounded-[14px] overflow-hidden bg-[#EEEBF4] group">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={facePhotoUrl(x, 320)} alt={x.fileName} loading="lazy" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  <div className="absolute inset-x-1.5 bottom-1.5 flex gap-1.5">
                    <button type="button" disabled={blocked} onClick={() => approve([x.id])} aria-label={`Approve ${x.fileName}`} className="disabled:opacity-60 flex-1 h-9 rounded-full bg-[#1F8A5B] text-white inline-flex items-center justify-center shadow"><Check className="w-4 h-4" strokeWidth={3} /></button>
                    <button type="button" disabled={blocked} onClick={() => remove([x.id])} aria-label={`Take out ${x.fileName}`} className="disabled:opacity-60 w-9 h-9 rounded-full bg-white/95 text-[#A82743] inline-flex items-center justify-center shadow"><Trash2 className="w-4 h-4" /></button>
                  </div>
                </div>
              ))}
            </div>
          )}
          {queue.more !== "no" && (
            <div className="flex flex-col items-center gap-2 mt-4">
              {queue.more === "error" && <p role="alert" className="text-[13px] text-[#A82743]">The next photos did not load.</p>}
              <button type="button" onClick={queue.showMore} disabled={queue.more === "loading"} className={cn("h-11 px-5 rounded-full bg-white text-[13px] font-semibold text-[#17151F] inline-flex items-center gap-2", CARD_SHADOW)}>
                {queue.more === "loading" && <Loader2 className="w-4 h-4 animate-spin" />}{queue.more === "error" ? "Try again" : "Show more"} ({num(queue.left)} left)
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function Num({ label, value, sub, good }: { label: string; value: string; sub: string; good?: boolean }) {
  return (
    <div className="px-4 py-3.5 border-b lg:border-b-0 border-r border-[#EEEBF4] last:border-r-0 min-w-0">
      <p className="text-xs font-semibold text-[#6B6680] truncate">{label}</p>
      <p className={cn("text-[24px] font-extrabold tracking-[-0.03em] tabular-nums leading-tight", good ? "text-[#176B47]" : "text-[#17151F]")}>{value}</p>
      <p className="text-xs text-[#6B6680] truncate">{sub}</p>
    </div>
  );
}
