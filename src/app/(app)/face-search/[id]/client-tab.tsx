"use client";

/**
 * Photos the client and guests add to a gallery. Two parts, used in two places:
 *  - part="settings" (Settings → Photos from client and guests): turn it on, the client's link, who among the
 *    guests may add, and the limits;
 *  - part="queue" (top of the Photos tab, only when something is waiting): say yes (the photos join the
 *    gallery, one credit each) or no.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, CheckCheck, Copy, ImageOff, Link2, Loader2, RefreshCw, Send, ShieldCheck, UserPlus, Users, X } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { askConfirm, notify } from "@/components/feedback";
import { CARD_SHADOW } from "@/components/ui/apple";
import { SwitchRow } from "@/components/ui/form-kit";
import { num, type FaceDetail } from "@/lib/face";

type Waiting = { id: string; name: string; size: number; /** The guest who sent it; null = the client */ from?: string | null };
type GuestWho = "off" | "all" | "registered" | "family";
type Panel = { on: boolean; limit: number; /** Missing while the server does not know about guests' photos yet: the guests' part is then not shown */ guestWho?: GuestWho; guestLimit?: number; /** false = photos join the gallery at once (missing on an older server: the switch is then not shown) */ review?: boolean; key: string | null; token: string; sent: number; added: number; refused: number; waiting: Waiting[]; done?: number };
const json = (body: unknown) => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const LIMITS = [50, 100, 200, 500, 1000, 2000];
const GUEST_LIMITS = [3, 5, 10, 20, 50, 100];
const WHO: { v: GuestWho; label: string }[] = [
  { v: "off", label: "Nobody" }, { v: "all", label: "Every guest" },
  { v: "registered", label: "Guests who left a number or email" }, { v: "family", label: "Family and VIP links only" },
];

export type ClientPanel = Panel;
export function ClientTab({ g, onChanged, part, onPanel, onSettings }: { g: FaceDetail; onChanged: () => void; part: "settings" | "queue"; /** Told every time the settings are read or saved */ onPanel?: (p: Panel) => void; /** Queue: opens the settings */ onSettings?: () => void }) {
  const [p, setP] = useState<Panel | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const base = `${API}/face-search/${g.id}/client`;

  /** Goes up at the start and end of every save: a background read that began before a save is thrown away. */
  const stamp = useRef(0);
  const load = useCallback(async () => {
    const at = stamp.current;
    const r = await apiFetch(base).catch(() => null);
    if (at !== stamp.current) return;
    if (!r?.ok) { setFailed(true); return; }
    const d = (await r.json()) as Panel;
    if (at !== stamp.current) return;
    setFailed(false); setP(d); onPanel?.(d);
    // A photo that is no longer waiting is no longer picked.
    setPicked(s => { const ids = new Set(d.waiting.map(w => w.id)); const next = new Set([...s].filter(x => ids.has(x))); return next.size === s.size ? s : next; });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base]);

  // New photos can come in at any time: look again every 20 seconds while it is on.
  useEffect(() => {
    const first = setTimeout(() => void load(), 0);
    const t = setInterval(() => { if (document.visibilityState === "visible") void load(); }, 20_000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [load]);

  /**
   * `hope`: what the setting will be once saved. It shows at once, so a switch moves the moment it is pressed
   * (the server answers a few seconds later, because it also looks into Google Drive). If the save fails the
   * setting goes back and the studio is told.
   */
  async function call(tag: string, path: string, body: unknown, okText?: (d: Panel) => string, hope?: Partial<Panel>) {
    const before = p;
    stamp.current++;
    if (hope && before) { const now = { ...before, ...hope }; setP(now); onPanel?.(now); } else setBusy(tag);
    const back = () => { if (hope && before) { setP(before); onPanel?.(before); } };
    try {
      const r = await apiFetch(`${base}${path}`, json(body));
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { back(); notify(d?.message || "Could not save. Please try again.", { error: true }); return null; }
      setP(d as Panel); onPanel?.(d as Panel);
      if (okText) notify(okText(d as Panel));
      return d as Panel;
    } catch { back(); notify("No internet. Please try again.", { error: true }); return null; }
    finally { stamp.current++; setBusy(null); }
  }

  const link = p?.key ? `${typeof window === "undefined" ? "" : window.location.origin}/f/${p.token}/add?k=${p.key}` : "";
  const copy = async () => { try { await navigator.clipboard.writeText(link); notify("Link copied"); } catch { notify("Could not copy. Press and hold the link to copy it.", { error: true }); } };
  const share = () => window.open(`https://wa.me/?text=${encodeURIComponent(`Add your own photos to "${g.title}" here:\n${link}`)}`, "_blank", "noopener");

  async function newLink() {
    if (!(await askConfirm({ title: "Make a new link?", message: "The link you sent before stops working. Photos already sent stay.", confirmLabel: "Make new link" }))) return;
    await call("link", "/link", {}, () => "New link made");
  }
  async function setReview(on: boolean) {
    if (!on && !(await askConfirm({ title: "Add photos without checking?", message: "Photos from the client and guests will join the gallery at once, and guests can find them. Each one uses a credit, up to the limits you set. You can turn checking back on any time.", confirmLabel: "Add without checking" }))) return;
    const d = await call("review", "", { review: on }, x => (x.review === false ? "Photos now join the gallery at once" : "Photos wait for your yes again"), { review: on });
    if (d) onChanged();
  }
  async function approve(ids: string[]) {
    const d = await call("yes", "/approve", { ids }, x => `${num(x.done ?? ids.length)} photo${(x.done ?? ids.length) === 1 ? "" : "s"} added to the gallery`);
    if (d) { setPicked(new Set()); onChanged(); }
  }
  async function refuse(ids: string[]) {
    if (!(await askConfirm({ title: `Leave out ${num(ids.length)} photo${ids.length === 1 ? "" : "s"}?`, message: ids.length === 1 ? "It will not be added and will not show here again. It stays in your Google Drive. No credit is used." : "They will not be added and will not show here again. They stay in your Google Drive. No credit is used.", confirmLabel: "Leave out" }))) return;
    const d = await call("no", "/refuse", { ids }, x => `${num(x.done ?? ids.length)} left out`);
    if (d) setPicked(new Set());
  }

  // The queue stays out of the way until something is waiting.
  if (part === "queue" && (!p || p.waiting.length === 0)) return null;
  if (!p) return (
    <div className={cn("bg-white rounded-[20px] p-8 text-center", CARD_SHADOW)}>
      {failed
        ? <><p className="text-[15px] font-semibold text-[#17151F]">Could not open this</p><button type="button" onClick={() => void load()} className="mt-3 h-11 px-5 rounded-full bg-[#17151F] text-white text-[14px] font-semibold">Try again</button></>
        : <Loader2 className="w-6 h-6 animate-spin text-[#7D5CEF] mx-auto" aria-label="Loading" />}
    </div>
  );

  const waiting = p.waiting;
  const guestsReady = p.guestWho !== undefined;
  const gw: GuestWho = p.guestWho ?? "off";
  const all = picked.size === waiting.length && waiting.length > 0;
  const ids = picked.size ? [...picked] : waiting.map(w => w.id);
  const toggle = (id: string) => setPicked(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  if (part === "settings") return (
    <div className="space-y-4">
      <section className={cn("bg-white rounded-[20px] overflow-hidden", CARD_SHADOW)} aria-label="Let the client add photos">
        <div className="p-4 sm:p-5 flex items-start gap-3">
          <span className="w-10 h-10 rounded-[13px] bg-[#EEE8FD] text-[#5B3FD0] flex items-center justify-center flex-shrink-0" aria-hidden><UserPlus className="w-5 h-5" /></span>
          <div className="min-w-0 flex-1">
            <h2 className="text-[16px] font-bold text-[#17151F]">Photos from the client</h2>
            <p className="text-[13.5px] text-[#6B6680] leading-relaxed mt-0.5">Send the client a private link. They add photos from their own phone. Nothing joins the gallery until you say yes.</p>
          </div>
        </div>
        <div className="border-t border-[#EEEBF4]">
          <SwitchRow label="Let the client add photos" hint={p.on ? "On. Turn it off any time; photos already sent stay here." : "Off. Nobody can send photos."} on={p.on}
            onChange={v => void call("on", "", { on: v }, d => (d.on ? "Turned on. Send the link to your client." : "Turned off"), { on: v })} />
        </div>
        {p.on && (
          <div className="border-t border-[#EEEBF4] p-4 sm:p-5 space-y-4">
            <div>
              <p className="text-[13px] font-semibold text-[#4A4658] mb-1.5">The client&rsquo;s link</p>
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="flex-1 min-w-0 h-12 px-3.5 rounded-[14px] bg-[#F5F3FA] flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-[#6B6680] flex-shrink-0" aria-hidden />
                  <span className="text-[13.5px] text-[#17151F] truncate select-all">{link}</span>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={copy} className="flex-1 sm:flex-none h-12 px-4 rounded-full bg-[#17151F] text-white text-[14px] font-semibold inline-flex items-center justify-center gap-2"><Copy className="w-4 h-4" />Copy</button>
                  <button type="button" onClick={share} className="flex-1 sm:flex-none h-12 px-4 rounded-full bg-[#1F8A5B] text-white text-[14px] font-semibold inline-flex items-center justify-center gap-2"><Send className="w-4 h-4" />WhatsApp</button>
                </div>
              </div>
              <p className="text-[12.5px] text-[#6B6680] mt-2 flex items-start gap-1.5"><ShieldCheck className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" aria-hidden />Anyone with this link can send photos, so give it only to the client.
                <button type="button" onClick={newLink} disabled={busy === "link"} className="font-semibold text-[#5B3FD0] hover:underline whitespace-nowrap inline-flex items-center gap-1 ml-1"><RefreshCw className="w-3 h-3" />New link</button>
              </p>
            </div>
          </div>
        )}
      </section>

      {guestsReady && <section className={cn("bg-white rounded-[20px] overflow-hidden", CARD_SHADOW)} aria-label="Photos from guests">
        <div className="p-4 sm:p-5 flex items-start gap-3">
          <span className="w-10 h-10 rounded-[13px] bg-[#E3F4EC] text-[#17694A] flex items-center justify-center flex-shrink-0" aria-hidden><Users className="w-5 h-5" /></span>
          <div className="min-w-0 flex-1">
            <h2 className="text-[16px] font-bold text-[#17151F]">Photos from guests</h2>
            <p className="text-[13.5px] text-[#6B6680] leading-relaxed mt-0.5">After a guest finds their photos, they see &ldquo;Add your photos&rdquo; under them. Their photos also wait for your yes.</p>
          </div>
        </div>
        <div className="border-t border-[#EEEBF4] p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <label htmlFor="guest-who" className="text-[13.5px] font-semibold text-[#17151F]">Who can add photos</label>
            <select id="guest-who" value={gw} disabled={busy === "who"} onChange={e => void call("who", "", { guestWho: e.target.value }, d => ((d.guestWho ?? "off") === "off" ? "Guests can no longer add photos" : "Saved"), { guestWho: e.target.value as Panel["guestWho"] })}
              className="h-11 pl-3.5 pr-8 rounded-full bg-[#F5F3FA] text-[14px] font-semibold text-[#17151F] cursor-pointer max-w-full">
              {WHO.map(w => <option key={w.v} value={w.v}>{w.label}</option>)}
            </select>
          </div>
          {gw !== "off" && (
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="guest-limit" className="text-[13.5px] font-semibold text-[#17151F]">Most photos one guest can send</label>
              <select id="guest-limit" value={p.guestLimit ?? 10} disabled={busy === "glimit"} onChange={e => void call("glimit", "", { guestLimit: Number(e.target.value) }, d => `Each guest can send up to ${num(d.guestLimit ?? 10)}`, { guestLimit: Number(e.target.value) })}
                className="h-11 pl-3.5 pr-8 rounded-full bg-[#F5F3FA] text-[14px] font-semibold text-[#17151F] cursor-pointer">
                {[...new Set([...GUEST_LIMITS, p.guestLimit ?? 10])].sort((a, b) => a - b).map(n => <option key={n} value={n}>{num(n)}</option>)}
              </select>
            </div>
          )}
        </div>
      </section>}

      {p.review !== undefined && (p.on || gw !== "off") && (
        <section className={cn("bg-white rounded-[20px] overflow-hidden", CARD_SHADOW)} aria-label="Check before adding">
          <SwitchRow label="Check photos before they join the gallery" on={p.review}
            hint={p.review ? "On. Every photo waits for your yes or no." : "Off. Photos join the gallery at once and use one credit each, without asking you."}
            onChange={v => void setReview(v)} />
        </section>
      )}

      {(p.on || gw !== "off") && (
        <section className={cn("bg-white rounded-[20px] p-4 sm:p-5", CARD_SHADOW)} aria-label="Total limit">
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="client-limit" className="text-[13.5px] text-[#17151F]"><span className="font-semibold">{guestsReady ? "Most photos this gallery takes in total" : "Most photos the client can send"}</span><span className="block text-[12.5px] text-[#6B6680]">{guestsReady ? "From the client and all guests together · " : ""}{num(p.sent)} sent so far</span></label>
              <select id="client-limit" value={p.limit} disabled={busy === "limit"} onChange={e => void call("limit", "", { limit: Number(e.target.value) }, d => `Limit set to ${num(d.limit)}`, { limit: Number(e.target.value) })}
                className="h-11 pl-3.5 pr-8 rounded-full bg-[#F5F3FA] text-[14px] font-semibold text-[#17151F] cursor-pointer">
                {[...new Set([...LIMITS, p.limit])].sort((a, b) => a - b).map(n => <option key={n} value={n}>{num(n)}</option>)}
              </select>
            </div>
        </section>
      )}

      <p className="text-[13px] text-[#6B6680] px-1">{p.review === false
        ? `Photos that come in join the gallery at once.${waiting.length ? ` ${num(waiting.length)} could not be added (not enough credits, or the gallery is closed): they wait at the top of the Photos tab.` : ""}`
        : `Photos that come in wait at the top of the Photos tab for your yes or no${waiting.length ? `: ${num(waiting.length)} waiting now` : ""}.`}</p>
    </div>
  );

  return (
    <div className="mb-5">
        <section className={cn("bg-white rounded-[20px] overflow-hidden", CARD_SHADOW)} aria-label="Waiting for you">
          <div className="p-4 sm:p-5 flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="flex-1 min-w-[180px]">
              <h2 className="text-[16px] font-bold text-[#17151F]">From the client and guests <span className="text-[#6B6680] font-semibold">{num(waiting.length)} waiting</span></h2>
              <p className="text-[13px] text-[#6B6680] mt-0.5">Add them to the gallery or leave them out. {num(p.added)} added so far · {num(p.refused)} left out{onSettings && <> · <button type="button" onClick={onSettings} className="font-semibold text-[#5B3FD0] hover:underline">Settings</button></>}</p>
            </div>
            {waiting.length > 0 && (
              <button type="button" onClick={() => setPicked(all ? new Set() : new Set(waiting.map(w => w.id)))} className="h-10 px-4 rounded-full bg-[#F5F3FA] text-[13.5px] font-semibold text-[#17151F] inline-flex items-center gap-1.5">
                <CheckCheck className="w-4 h-4" />{all ? "Choose none" : "Choose all"}
              </button>
            )}
          </div>
          {waiting.length === 0 ? (
            <div className="border-t border-[#EEEBF4] px-5 py-10 text-center">
              <p className="text-[15px] font-semibold text-[#17151F]">Nothing is waiting</p>
              <p className="text-[13.5px] text-[#6B6680] mt-1">{p.on || gw !== "off" ? "When the client or a guest sends photos, they show here for your yes or no." : "Turn it on above to get photos from the client or from guests."}</p>
            </div>
          ) : (
            <>
              <ul className="border-t border-[#EEEBF4] p-3 sm:p-4 grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2">
                {waiting.map(w => {
                  const on = picked.has(w.id);
                  return (
                    <li key={w.id}>
                      <button type="button" role="checkbox" aria-checked={on} aria-label={w.name} onClick={() => toggle(w.id)}
                        className={cn("relative block w-full aspect-square rounded-[14px] overflow-hidden bg-[#F1EFF6] transition-shadow", on && "ring-[3px] ring-[#7D5CEF]")}>
                        <Thumb src={`${base}/thumb/${encodeURIComponent(w.id)}`} />
                        {w.from && <span className="absolute inset-x-0 bottom-0 px-1.5 py-1 bg-gradient-to-t from-black/70 to-transparent text-white text-[10.5px] font-semibold truncate text-left">{w.from.replace(/ [0-9a-f]{6}$/i, "")}</span>}
                        <span className={cn("absolute left-1.5 top-1.5 w-6 h-6 rounded-full flex items-center justify-center border-2", on ? "bg-[#7D5CEF] border-[#7D5CEF] text-white" : "bg-white/80 border-white text-transparent")} aria-hidden><Check className="w-3.5 h-3.5" /></span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <div className="sticky bottom-0 border-t border-[#EEEBF4] bg-white/95 backdrop-blur p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-2.5">
                <p className="flex-1 text-[13px] text-[#6B6680]">{picked.size ? `${num(picked.size)} chosen` : `All ${num(waiting.length)}`} · adding uses {num(ids.length)} credit{ids.length === 1 ? "" : "s"} ({num(g.credits.total)} left)</p>
                <div className="flex gap-2">
                  <button type="button" disabled={!!busy} onClick={() => void refuse(ids)} className="flex-1 sm:flex-none h-12 px-5 rounded-full bg-[#F5F3FA] text-[#17151F] text-[14.5px] font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50">
                    {busy === "no" ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />}Leave out
                  </button>
                  <button type="button" disabled={!!busy} onClick={() => void approve(ids)} className="flex-1 sm:flex-none h-12 px-5 rounded-full bg-[#7D5CEF] hover:bg-[#6B4AE0] text-white text-[14.5px] font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50">
                    {busy === "yes" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}Add {picked.size ? num(picked.size) : "all"} to gallery
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
    </div>
  );
}

/** One waiting photo's small picture. It is private (read with the studio's sign-in), and loaded only when it comes into view. */
function Thumb({ src }: { src: string }) {
  const box = useRef<HTMLSpanElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [bad, setBad] = useState(false);
  useEffect(() => {
    let made: string | null = null, gone = false;
    const el = box.current; if (!el) return;
    const io = new IntersectionObserver(async ([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      for (let i = 0; i < 3 && !gone; i++) {
        const r = await apiFetch(src).catch(() => null);
        if (r?.ok) { made = URL.createObjectURL(await r.blob()); if (!gone) setUrl(made); return; }
        // Google needs a moment to make the small picture of a photo that just arrived.
        await new Promise(res => setTimeout(res, 2500 * (i + 1)));
      }
      if (!gone) setBad(true);
    }, { rootMargin: "300px" });
    io.observe(el);
    return () => { gone = true; io.disconnect(); if (made) URL.revokeObjectURL(made); };
  }, [src]);
  return (
    <span ref={box} className="absolute inset-0 flex items-center justify-center">
      {url
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={url} alt="" className="w-full h-full object-cover" />
        : bad ? <ImageOff className="w-5 h-5 text-[#9A95AB]" aria-label="No preview" /> : <span className="w-full h-full animate-pulse bg-[#E9E5F1]" />}
    </span>
  );
}
