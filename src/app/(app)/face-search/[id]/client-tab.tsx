"use client";

/**
 * Photos the client and guests sent, waiting for a yes (they join the gallery, one credit each) or a no: at the top of
 * the Photos tab, only when something is waiting. Who may send, and how many: Settings → Photos coming in.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, CheckCheck, ImageOff, Loader2, X } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { askConfirm, notify } from "@/components/feedback";
import { CARD_SHADOW } from "@/components/ui/apple";
import { num, type FaceDetail } from "@/lib/face";

type Waiting = { id: string; name: string; size: number; /** The guest who sent it; null = the client */ from?: string | null };
type Panel = { sent: number; added: number; refused: number; waiting: Waiting[]; done?: number };
const json = (body: unknown) => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
export function ClientTab({ g, onChanged, onSettings }: { g: FaceDetail; onChanged: () => void; /** Opens the settings */ onSettings?: () => void }) {
  const [p, setP] = useState<Panel | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const base = `${API}/face-search/${g.id}/client`;

  /** Goes up at the start and end of every save: a background read that began before a save is thrown away. */
  const stamp = useRef(0);
  const load = useCallback(async () => {
    const at = stamp.current;
    const r = await apiFetch(base).catch(() => null);
    if (at !== stamp.current) return;
    if (!r?.ok) return;
    const d = (await r.json()) as Panel;
    if (at !== stamp.current) return;
    setP(d);
    // A photo that is no longer waiting is no longer picked.
    setPicked(s => { const ids = new Set(d.waiting.map(w => w.id)); const next = new Set([...s].filter(x => ids.has(x))); return next.size === s.size ? s : next; });
  }, [base]);

  // New photos can come in at any time: look again every 20 seconds while it is on.
  useEffect(() => {
    const first = setTimeout(() => void load(), 0);
    const t = setInterval(() => { if (document.visibilityState === "visible") void load(); }, 20_000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [load]);

  async function call(tag: string, path: string, body: unknown, okText: (d: Panel) => string) {
    stamp.current++; setBusy(tag);
    try {
      const r = await apiFetch(`${base}${path}`, json(body));
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { notify(d?.message || "Could not save. Please try again.", { error: true }); return null; }
      setP(d as Panel); notify(okText(d as Panel));
      return d as Panel;
    } catch { notify("No internet. Please try again.", { error: true }); return null; }
    finally { stamp.current++; setBusy(null); }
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

  // Out of the way until something is waiting.
  if (!p || p.waiting.length === 0) return null;
  const waiting = p.waiting;
  const all = picked.size === waiting.length && waiting.length > 0;
  const ids = picked.size ? [...picked] : waiting.map(w => w.id);
  const toggle = (id: string) => setPicked(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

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
