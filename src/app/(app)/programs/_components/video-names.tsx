"use client";

/** The names editors write on the videos and albums (Faisal 23-DEC-2026: most trailers carry the bride's and groom's names). */
import { useState } from "react";
import { Check, Loader2, PenLine, Type } from "lucide-react";
import { Tile } from "@/components/ui/apple";
import { notify } from "@/components/feedback";
import { apiFetch, API_URL as API } from "@/lib/api";
import type { Booking } from "./types";

export type VideoNames = { bride?: string; groom?: string; other?: string } | null | undefined;
export const hasNames = (n: VideoNames) => !!(n?.bride || n?.groom || n?.other);

const box = "w-full h-11 px-3 rounded-[12px] bg-[#F4F7F6] text-[16px] sm:text-[14px] text-[#17151F] border border-transparent outline-none focus:bg-white focus:border-[#0B7F60]";

export function VideoNamesCard({ booking, onSaved }: { booking: Booking; onSaved: () => void }) {
  const [saved, setSaved] = useState<VideoNames>(booking.videoNames);
  const [seen, setSeen] = useState(booking.videoNames);
  if (seen !== booking.videoNames) { setSeen(booking.videoNames); setSaved(booking.videoNames); }
  const [form, setForm] = useState<{ bride: string; groom: string; other: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // The client is often the bride or the groom: one tap puts their name in, never by itself.
  const client = [booking.client?.firstName, booking.client?.lastName].filter(Boolean).join(" ").trim();
  const open = () => setForm({ bride: saved?.bride ?? "", groom: saved?.groom ?? "", other: saved?.other ?? "" });

  async function save() {
    if (!form) return;
    setBusy(true);
    try {
      const r = await apiFetch(`${API}/bookings/${booking.id}/video-names`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { notify(d?.message || "Couldn't save the names", { error: true }); return; }
      setSaved(d.videoNames); setForm(null); notify("Names saved. Every editor of this program sees them."); onSaved();
    } catch { notify("Couldn't save the names", { error: true }); }
    finally { setBusy(false); }
  }

  const field = (k: "bride" | "groom", label: string, ph: string) => (
    <div>
      <label htmlFor={`vn-${k}`} className="block text-[12.5px] font-semibold text-[#4A4658] mb-1">{label}</label>
      <input id={`vn-${k}`} value={form![k]} maxLength={120} autoComplete="off" onChange={e => setForm(f => f && { ...f, [k]: e.target.value })} placeholder={ph} className={box} />
      {client && !form![k].trim() && form![k === "bride" ? "groom" : "bride"].trim() !== client && (
        <button type="button" onClick={() => setForm(f => f && { ...f, [k]: client })} className="mt-1 min-h-[32px] text-[12.5px] font-semibold text-[#0A7259] text-left">Use the client&apos;s name: {client}</button>
      )}
    </div>
  );

  return (
    <div className="rounded-2xl border border-[#DCE9E4] bg-white overflow-hidden">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 p-3">
        <Tile icon={Type} color="orchid" size={36} />
        <div className="flex-1 min-w-[190px]">
          <p className="text-[14px] font-bold text-[#17151F]">Names for the videos</p>
          {hasNames(saved) && !form ? (
            <p className="text-[13.5px] text-[#17151F] break-words">
              {[saved?.bride && ["Bride", saved.bride], saved?.groom && ["Groom", saved.groom], saved?.other && ["Also", saved.other]].filter(Boolean).map((x, i) => (
                <span key={i} className="inline-block mr-3"><span className="text-[#6B6680]">{(x as string[])[0]}</span> <b className="font-semibold">{(x as string[])[1]}</b></span>
              ))}
            </p>
          ) : <p className="text-[12.5px] text-[#6B6680]">Bride and groom, spelled the way they should show in the trailer</p>}
        </div>
        {!form && (
          <button type="button" onClick={open} className="h-10 px-3.5 rounded-full bg-[#E3F4EE] hover:bg-[#D3EDE4] text-[13px] font-semibold text-[#0A5C47] inline-flex items-center gap-1.5 flex-shrink-0 max-sm:ml-12">
            <PenLine className="w-3.5 h-3.5" />{hasNames(saved) ? "Edit" : "Add names"}
          </button>
        )}
      </div>
      {form && (
        <form className="px-3 pb-3 space-y-3" onSubmit={e => { e.preventDefault(); save(); }}>
          <div className="grid sm:grid-cols-2 gap-3">{field("bride", "Bride", "e.g. Mim")}{field("groom", "Groom", "e.g. Rubel")}</div>
          <div>
            <label htmlFor="vn-other" className="block text-[12.5px] font-semibold text-[#4A4658] mb-1">Other words to show <span className="font-normal text-[#6B6680]">(not needed)</span></label>
            <input id="vn-other" value={form.other} maxLength={120} autoComplete="off" onChange={e => setForm(f => f && { ...f, other: e.target.value })} placeholder="e.g. Mim weds Rubel, or Rafi turns one" className={box} />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setForm(null)} className="h-11 px-4 rounded-full bg-[#EEF2F1] text-[13.5px] font-semibold text-[#17151F]">Cancel</button>
            <button type="submit" disabled={busy} className="h-11 px-5 rounded-full bg-[#0B7F60] hover:bg-[#0A7259] disabled:opacity-60 text-white text-[13.5px] font-bold inline-flex items-center gap-1.5">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}Save names
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
