"use client";

/**
 * The program's videos (Faisal 5-DEC-2026): the studio writes each one once — a day and a name, "Holud" + "Full film".
 * Editors tick theirs from this list, and the client's music parts are made from it.
 */
import { useState } from "react";
import { Clapperboard, Loader2, Plus, X } from "lucide-react";
import { Tile } from "@/components/ui/apple";
import { askConfirm, notify } from "@/components/feedback";
import { apiFetch, API_URL as API } from "@/lib/api";
import { QUICK_VIDEOS, videoKey, videoLabel, type ProgramVideo } from "@/lib/work-items";

export const WHOLE = "";

export function ProgramVideos({ bookingId, days, videos, whoHas, onSaved }: {
  bookingId: string;
  /** The program's days by name ("Holud", "Wedding"). */
  days: string[];
  videos: ProgramVideo[];
  /** Editor names for a video key. */
  whoHas: (key: string) => string[];
  onSaved: (list: ProgramVideo[]) => void;
}) {
  const [day, setDay] = useState(days[0] ?? WHOLE);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(next: { day: string; name: string }[], ok?: string) {
    setBusy(true);
    try {
      const r = await apiFetch(`${API}/bookings/${bookingId}/videos`, {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ videos: next }),
      });
      const d = await r.json().catch(() => null);
      if (!r.ok || !Array.isArray(d)) { notify(d?.message || "Couldn't save the videos", { error: true }); return false; }
      onSaved(d);
      if (ok) notify(ok);
      return true;
    } finally { setBusy(false); }
  }
  // Only the studio's own list is sent back; older plan items stay where they are.
  const own = videos.filter(v => v.own).map(v => ({ day: v.day, name: v.name }));

  async function add(n = name) {
    const clean = n.trim();
    if (!clean) return;
    const key = videoKey(day, clean).toLowerCase();
    if (videos.some(v => v.key.toLowerCase() === key)) { notify(`${videoLabel(day, clean)} is already on the list`, { error: true }); return; }
    if (await save([...own, { day, name: clean }], `${videoLabel(day, clean)} added`)) setName("");
  }

  async function remove(v: ProgramVideo) {
    const who = whoHas(v.key);
    if (who.length) {
      const yes = await askConfirm({
        title: `Remove ${v.label}?`,
        message: `${who.join(", ")} ${who.length > 1 ? "have" : "has"} this video. It is taken off them too, unless they already sent work for it.`,
        confirmLabel: "Remove", danger: true,
      });
      if (!yes) return;
    }
    await save(own.filter(x => !(x.day === v.day && x.name === v.name)), `${v.label} removed`);
  }

  const groups = [...days, WHOLE].map(d => ({ day: d, list: videos.filter(v => (v.day || WHOLE) === d) })).filter(g => g.list.length);
  const free = videos.filter(v => !whoHas(v.key).length).length;

  return (
    <div className="rounded-2xl border border-[#E6E2EE] overflow-hidden">
      <div className="flex items-center gap-3 p-3">
        <Tile icon={Clapperboard} color="teal" size={36} />
        <div className="flex-1 min-w-0">
          <p className="text-[14px] font-bold text-[#17151F]">Videos in this program</p>
          <p className="text-[12.5px] text-[#6B6680]">You write the list. Editors tick theirs, and Music uses the same list.</p>
        </div>
        {videos.length > 0 && (
          <span className="text-[12px] font-semibold text-[#6B6680] flex-shrink-0 hidden sm:inline">
            {videos.length} video{videos.length === 1 ? "" : "s"}{free ? ` · ${free} without an editor` : ""}
          </span>
        )}
      </div>

      <div className="px-3 pb-3 space-y-3">
        {groups.map(g => (
          <div key={g.day || "whole"} className="space-y-1.5">
            <p className="text-[11.5px] font-bold uppercase tracking-wide text-[#8A8599]">{g.day || "Whole program"}</p>
            {g.list.map(v => {
              const who = whoHas(v.key);
              return (
                <div key={v.key} className={`flex items-center gap-2 rounded-xl px-3 py-2 ${who.length ? "bg-[#F7F5FB]" : "bg-[#FFF3E0]"}`}>
                  <span className="flex-1 min-w-0 text-[14px] font-semibold text-[#17151F] truncate">{v.label}</span>
                  <span className={`text-[12px] truncate max-w-[45%] ${who.length ? "text-[#6B6680]" : "text-[#9A5B00] font-semibold"}`}>{who.length ? who.join(", ") : "No editor yet"}</span>
                  {v.own && (
                    <button type="button" aria-label={`Remove ${v.label}`} disabled={busy} onClick={() => remove(v)}
                      className="w-8 h-8 rounded-full inline-flex items-center justify-center text-[#8A8599] hover:bg-white flex-shrink-0"><X className="w-4 h-4" /></button>
                  )}
                </div>
              );
            })}
          </div>
        ))}

        <div className="rounded-xl border border-dashed border-[#D9D3E6] p-2.5 space-y-2">
          <p className="text-[12.5px] font-semibold text-[#33303F]">Add a video</p>
          <div className="flex gap-1.5 flex-wrap">
            <select aria-label="Day" value={day} onChange={e => setDay(e.target.value)}
              className="h-10 px-2.5 rounded-[12px] bg-[#F5F3FA] text-[13.5px] text-[#17151F] border border-transparent outline-none focus:bg-white focus:border-[#0B7F60]">
              {days.map(d => <option key={d} value={d}>{d}</option>)}
              <option value={WHOLE}>Whole program</option>
            </select>
            <input value={name} maxLength={60} onChange={e => setName(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); add(); } }}
              placeholder={`Video name, e.g. ${day ? `${day} ` : ""}Outdoor`} aria-label="Video name"
              className="flex-1 min-w-[160px] h-10 px-3 rounded-[12px] bg-[#F5F3FA] text-[13.5px] text-[#17151F] border border-transparent outline-none focus:bg-white focus:border-[#0B7F60]" />
            <button type="button" onClick={() => add()} disabled={!name.trim() || busy}
              className="h-10 px-4 rounded-full bg-[#0B7F60] hover:bg-[#0A7259] text-white text-[13px] font-bold inline-flex items-center gap-1.5 disabled:opacity-40">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}Add
            </button>
          </div>
          <div className="flex gap-1.5 flex-wrap items-center">
            <span className="text-[11.5px] font-semibold text-[#8A8599]">Quick add:</span>
            {QUICK_VIDEOS.map(q => (
              <button key={q} type="button" disabled={busy} onClick={() => add(q)}
                className="min-h-[32px] px-3 rounded-full bg-[#F1EFF6] hover:bg-[#E4E0EC] text-[12.5px] font-semibold text-[#33303F] disabled:opacity-40">{q}</button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Tick which videos one editor makes. */
export function VideoTicks({ videos, value, onChange, whoElse }: {
  videos: ProgramVideo[]; value: string[]; onChange: (v: string[]) => void; whoElse: (key: string) => string[];
}) {
  if (!videos.length) return <p className="text-[12.5px] text-[#9A5B00] bg-[#FFF3E0] rounded-xl px-3 py-2">Add the program&apos;s videos above first, then tick the ones this editor makes.</p>;
  return (
    <div className="space-y-1.5" role="group" aria-label="Videos this editor makes">
      {videos.map(v => {
        const on = value.includes(v.key);
        const others = whoElse(v.key);
        return (
          <label key={v.key} className={`flex items-center gap-2.5 rounded-xl px-3 min-h-[44px] cursor-pointer ${on ? "bg-[#E3F4EE]" : "bg-[#F7F5FB]"}`}>
            <input type="checkbox" aria-label={v.label} checked={on} onChange={() => onChange(on ? value.filter(k => k !== v.key) : [...value, v.key])}
              className="w-[18px] h-[18px] accent-[#0B7F60]" />
            <span className={`flex-1 min-w-0 text-[13.5px] truncate ${on ? "font-bold text-[#0A7259]" : "font-semibold text-[#33303F]"}`}>{v.label}</span>
            {others.length > 0 && <span className="text-[11.5px] text-[#6B6680] truncate max-w-[40%]">{others.join(", ")}</span>}
          </label>
        );
      })}
    </div>
  );
}
