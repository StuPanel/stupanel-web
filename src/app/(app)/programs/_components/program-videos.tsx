"use client";

/**
 * The program's videos (Faisal 5-DEC-2026): the studio writes each one once — a day and a name, "Holud" + "Full film".
 * Each one is given to an editor right here (click it → a short list opens under it), and the client's music parts are
 * made from the same list.
 */
import { useState } from "react";
import { BookOpen, Camera, ChevronDown, Clapperboard, Film, Loader2, Plus, Smartphone, Sparkles, UserPlus, Users, X, Zap } from "lucide-react";
import { PersonPicker, type PickPerson } from "./person-picker";
import { fmtDate } from "./constants";
import { Tile } from "@/components/ui/apple";
import { askConfirm, notify } from "@/components/feedback";
import { apiFetch, API_URL as API } from "@/lib/api";
import { QUICK_PHOTOS, QUICK_VIDEOS, isPhotoKey, typeOf, videoKey, videoLabel, type ProgramVideo } from "@/lib/work-items";

const OPEN_KEY = "sp-program-videos-open";
/** How each kind of video looks in the list. */
const KIND: Record<string, { name: string; icon: React.ElementType; bg: string; fg: string }> = {
  full_video: { name: "Full film", icon: Film, bg: "#E3F4EE", fg: "#0A5C47" },
  highlight_video: { name: "Highlight", icon: Sparkles, bg: "#FFF1DC", fg: "#8A5200" },
  teaser: { name: "Teaser", icon: Zap, bg: "#F7E6F3", fg: "#7A2C6C" },
  reel: { name: "Reel", icon: Smartphone, bg: "#E6F0FB", fg: "#1F5C99" },
  photo_delivery: { name: "Photos", icon: Camera, bg: "#EEE8FD", fg: "#5B3FD0" },
  album: { name: "Album", icon: BookOpen, bg: "#FDECEF", fg: "#A3243F" },
  other: { name: "Video", icon: Clapperboard, bg: "#EEF2F1", fg: "#33504B" },
};
/** A video of no editor kind still says what it is when its name does ("Holud Trailer" → Trailer). */
const OTHER_NAMES: [RegExp, string][] = [[/\btrailer\b|ট্রেইলার/i, "Trailer"], [/\boutdoor\b|আউটডোর/i, "Outdoor"], [/\bpromo\b/i, "Promo"], [/\bsong\b|গান/i, "Song"]];
const kindName = (key: string, name: string, fallback: string) => typeOf(key) === "other" ? OTHER_NAMES.find(([re]) => re.test(name))?.[1] ?? fallback : fallback;

export const WHOLE = "";

export function ProgramVideos({ bookingId, days, videos: all, whoHas, onSaved, newest, mode = "video", people, chosenFor, onAssign, wholeEditors, onAssignAll, dates = {} }: {
  bookingId: string;
  /** "photo": the program's photo work (Photos, Album…) for photo editors; same list underneath. */
  mode?: "video" | "photo";
  /** The program's days by name ("Holud", "Wedding"). */
  days: string[];
  videos: ProgramVideo[];
  /** Editor names for a video key. */
  whoHas: (key: string) => string[];
  onSaved: (list: ProgramVideo[]) => void;
  /** The list as it is now (null: it did not load). The whole list is sent when one is added, so never from an older one. */
  newest: () => Promise<ProgramVideo[] | null>;
  /** Who can be chosen, and who has each item now (ids). */
  people: PickPerson[];
  chosenFor: (key: string) => string[];
  /** The editors of one item, after a choice. */
  onAssign: (key: string, ids: string[]) => void;
  /** Editors on the program without a list of their own: they do all of it. */
  wholeEditors: { id: string; name: string }[];
  /** Give everything that has no editor yet (or, with no list, the whole work) to one person. */
  onAssignAll: (id: string) => void;
  /** The date of each day by its name. */
  dates?: Record<string, string>;
}) {
  const photo = mode === "photo";
  // One list holds both; each card shows its own kind.
  const videos = all.filter(v => isPhotoKey(v.key) === photo);
  const openKey = photo ? `${OPEN_KEY}-photos` : OPEN_KEY;
  const [day, setDay] = useState(days[0] ?? WHOLE);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  // Open while there is something to do (no list yet, or a video without an editor); the viewer's own choice wins.
  const [chosen, setChosen] = useState<boolean | null>(() => {
    try { const v = localStorage.getItem(photo ? `${OPEN_KEY}-photos` : OPEN_KEY); return v ? v === "1" : null; } catch { return null; }
  });
  /** The item whose list of editors is open ("*": everything at once). */
  const [pick, setPickRaw] = useState<string | null>(null);
  // Once someone is choosing here the card stays open, also when the last item got its editor.
  const setPick = (k: string | null) => { setPickRaw(k); if (chosen === null) setChosen(true); };
  const open = chosen ?? (!videos.length || videos.some(v => !whoHas(v.key).length));

  type Row = { day: string; name: string; key?: string; as?: "photo" };
  async function save(make: (own: Row[]) => Row[], ok?: string) {
    const failed = `Couldn't save the ${photo ? "photo work" : "videos"}`;
    setBusy(true);
    try {
      const now = await newest();
      if (!now) { notify(`The newest list did not load, so nothing was changed. Check the internet and try again.`, { error: true }); return false; }
      // Only the studio's own list is sent back; older plan items stay where they are.
      // Both cards' items go back together, each with its key so photo work stays photo work.
      const own = now.filter(v => v.own).map(v => ({ day: v.day, name: v.name, key: v.key }));
      const r = await apiFetch(`${API}/bookings/${bookingId}/videos`, {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ videos: make(own) }),
      }).catch(() => null);
      const d = await r?.json().catch(() => null);
      if (!r?.ok || !Array.isArray(d)) {
        notify(r ? d?.message || failed : "No answer came, so we are checking what was saved.", { error: true });
        const after = r ? null : await newest();
        if (after) onSaved(after);
        return false;
      }
      onSaved(d);
      // Music makes its parts from this list: tell it to look again.
      window.dispatchEvent(new CustomEvent("sp-program-videos", { detail: bookingId }));
      if (ok) notify(ok);
      return true;
    } finally { setBusy(false); }
  }

  async function add(n = name) {
    const clean = n.trim();
    if (!clean) return;
    const key = videoKey(day, clean, photo ? "photo" : undefined).toLowerCase();
    if (all.some(v => v.key.toLowerCase() === key)) { notify(`${videoLabel(day, clean)} is already on the list`, { error: true }); return; }
    if (await save(own => (own.some(v => v.key?.toLowerCase() === key) ? own : [...own, { day, name: clean, ...(photo ? { as: "photo" as const } : {}) }]), `${videoLabel(day, clean)} added`)) setName("");
  }

  async function remove(v: ProgramVideo) {
    const who = whoHas(v.key);
    if (who.length) {
      const yes = await askConfirm({
        title: `Remove ${v.label}?`,
        message: `${who.join(", ")} ${who.length > 1 ? "have" : "has"} it. It is taken off them too, unless they already sent work for it.`,
        confirmLabel: "Remove", danger: true,
      });
      if (!yes) return;
    }
    await save(own => own.filter(x => x.key !== v.key), `${v.label} removed`);
  }

  const groups = [...days, WHOLE].map(d => ({ day: d, list: videos.filter(v => (v.day || WHOLE) === d) })).filter(g => g.list.length);
  const free = videos.filter(v => !whoHas(v.key).length).length;

  const toggleOpen = () => { const n = !open; setChosen(n); try { localStorage.setItem(openKey, n ? "1" : "0"); } catch { /* private mode */ } };

  return (
    <div className="rounded-2xl border border-[#DCE9E4] bg-white overflow-hidden">
      <button type="button" aria-expanded={open} onClick={toggleOpen} className="w-full flex items-center gap-3 p-3 text-left hover:bg-[#F7FBF9]">
        <Tile icon={photo ? Camera : Clapperboard} color={photo ? "violet" : "teal"} size={36} />
        <div className="flex-1 min-w-0">
          <p className="text-[14px] font-bold text-[#17151F]">{photo ? "Photos in this program" : "Videos in this program"}</p>
          {videos.length > 0 ? (
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-[#4A6762]">
              <span className={`h-6 px-2 rounded-full text-[12px] font-semibold inline-flex items-center gap-1.5 ${free ? "bg-[#FFF1DC] text-[#8A5200]" : "bg-[#E3F4EE] text-[#0A5C47]"}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${free ? "bg-[#E08A00]" : "bg-[#1FAE7E]"}`} aria-hidden />
                {free ? `${free} without an editor` : "All have an editor"}
              </span>
              {groups.map(g => <span key={g.day || "whole"} className="whitespace-nowrap"><b className="text-[#17151F] font-semibold">{g.day || "Whole program"}</b> {g.list.length}</span>)}
            </p>
          ) : <p className="text-[12.5px] text-[#6B6680]">{photo ? "Write the photo work (Holud photos, Wedding album…), then choose who edits each." : "Write the program\u2019s videos, then choose who edits each. Music uses the same list."}</p>}
        </div>
        <ChevronDown className={`w-5 h-5 text-[#6B6680] flex-shrink-0 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>

      {open && (
      <div className="px-3 pb-3 space-y-3">
        {(free > 1 || !videos.length || wholeEditors.length > 0) && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              {wholeEditors.map(e => (
                <span key={e.id} className="h-9 pl-1 pr-3 rounded-full bg-[#E3F4EE] text-[#0A5C47] text-[13px] font-semibold inline-flex items-center gap-2 min-w-0 max-w-full">
                  <span className="w-7 h-7 rounded-full bg-[#0B7F60] text-white text-[12px] font-bold flex items-center justify-center flex-shrink-0" aria-hidden>{e.name.charAt(0).toUpperCase()}</span>
                  <span className="truncate">{e.name} · {videos.length ? "nothing chosen yet" : `all ${photo ? "photo" : "video"} work`}</span>
                </span>
              ))}
              {(free > 1 || !videos.length) && (
                <button type="button" aria-expanded={pick === "*"} onClick={() => setPick(pick === "*" ? null : "*")}
                  className="h-10 px-4 rounded-full bg-[#0B7F60] hover:bg-[#0A7259] text-white text-[13px] font-bold inline-flex items-center gap-1.5">
                  <Users className="w-4 h-4" />{free > 1 ? `One editor for ${free === videos.length ? "all" : "the other"} ${free}` : `Choose ${photo ? "a photo" : "a video"} editor`}
                </button>
              )}
            </div>
            {pick === "*" && (
              <PersonPicker label={photo ? "Photo editor for all of it" : "Video editor for all of it"} people={people} chosen={videos.length ? [] : wholeEditors.map(e => e.id)}
                onPick={id => { onAssignAll(id); setPick(null); }} onClose={() => setPick(null)} />
            )}
          </div>
        )}
        {groups.map(g => (
          <div key={g.day || "whole"} className="rounded-[16px] bg-[#F2F8F6] border-l-[3px] border-[#0B7F60] p-2.5 space-y-1.5">
            <p className="flex items-center gap-2 px-1">
              <span className="text-[13.5px] font-bold text-[#0F2E2A]">{g.day || "Whole program"}</span>
              {dates[g.day] && <span className="text-[12.5px] text-[#4A6762]">{fmtDate(dates[g.day])}</span>}
              <span className="h-5 px-2 rounded-full bg-white text-[11.5px] font-bold text-[#0A5C47] inline-flex items-center tabular-nums">{g.list.length}</span>
            </p>
            {g.list.map(v => {
              const who = whoHas(v.key);
              const k = KIND[typeOf(v.key)] ?? KIND.other;
              return (
                <div key={v.key} className="space-y-1.5">
                  <div className={`flex items-center rounded-[12px] bg-white border pr-1.5 transition-colors ${pick === v.key ? "border-[#0B7F60]" : "border-[#E3EEEA] hover:border-[#A9D3C5]"}`}>
                    {/* The whole row opens the editors for it. */}
                    <button type="button" aria-expanded={pick === v.key} onClick={() => setPick(pick === v.key ? null : v.key)}
                      aria-label={`${v.label}: ${who.length ? `${who.join(", ")}, change the editor` : "choose an editor"}`}
                      className="flex-1 min-w-0 min-h-[52px] flex items-center gap-2.5 pl-2 py-1.5 text-left">
                      <span className="w-8 h-8 rounded-[10px] flex items-center justify-center flex-shrink-0" style={{ backgroundColor: k.bg, color: k.fg }}><k.icon className="w-4 h-4" aria-hidden /></span>
                      <span className="flex-1 min-w-0 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="min-w-0 grow basis-[170px]">
                          <span className="block text-[14px] font-semibold text-[#17151F] truncate" title={v.label}>{v.label}</span>
                          <span className="block text-[12px] text-[#6B6680]">{kindName(v.key, v.name, k.name)}</span>
                        </span>
                        {who.length ? (
                          <span className="h-8 pl-1 pr-2 rounded-full bg-[#E3F4EE] text-[#0A5C47] text-[12.5px] font-semibold inline-flex items-center gap-1.5 min-w-0 max-w-full sm:max-w-[240px]">
                            <span className="w-6 h-6 rounded-full bg-[#0B7F60] text-white text-[11px] font-bold flex items-center justify-center flex-shrink-0" aria-hidden>{who[0].charAt(0).toUpperCase()}</span>
                            <span className="truncate">{who.join(", ")}</span>
                            <ChevronDown className="w-3.5 h-3.5 flex-shrink-0" aria-hidden />
                          </span>
                        ) : (
                          <span className="h-8 px-3 rounded-full border border-[#0B7F60] text-[#0A7259] text-[12.5px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap">
                            <UserPlus className="w-3.5 h-3.5" aria-hidden />Choose editor
                          </span>
                        )}
                      </span>
                    </button>
                    {v.own && (
                      <button type="button" aria-label={`Remove ${v.label} from the list`} title="Remove from the list" disabled={busy} onClick={() => remove(v)}
                        className="w-10 h-10 rounded-full inline-flex items-center justify-center text-[#6B6680] hover:bg-[#F4F7F6] flex-shrink-0"><X className="w-4 h-4" /></button>
                    )}
                  </div>
                  {pick === v.key && (
                    <PersonPicker label={`Editor for ${v.label}`} people={people} chosen={chosenFor(v.key)} manyLabel="More than one editor"
                      onPick={(id, add) => {
                        const now = chosenFor(v.key);
                        if (add) { onAssign(v.key, now.includes(id) ? now.filter(x => x !== id) : [...now, id]); return; }
                        onAssign(v.key, [id]); setPick(null);
                      }}
                      onClear={() => { onAssign(v.key, []); setPick(null); }} onClose={() => setPick(null)} />
                  )}
                </div>
              );
            })}
          </div>
        ))}

        <div className="rounded-xl border border-dashed border-[#D9D3E6] p-2.5 space-y-2">
          <p className="text-[12.5px] font-semibold text-[#33303F]">{photo ? "Add photo work" : "Add a video"}</p>
          <div className="flex gap-1.5 flex-wrap">
            <select aria-label="Day" value={day} onChange={e => setDay(e.target.value)}
              className="h-10 px-2.5 rounded-[12px] bg-[#F5F3FA] text-[13.5px] text-[#17151F] border border-transparent outline-none focus:bg-white focus:border-[#0B7F60]">
              {days.map(d => <option key={d} value={d}>{d}</option>)}
              <option value={WHOLE}>Whole program</option>
            </select>
            <input value={name} maxLength={60} onChange={e => setName(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); add(); } }}
              placeholder={photo ? `e.g. ${day ? videoLabel(day, "Couple portraits") : "Couple portraits"}` : `Video name, e.g. ${day ? videoLabel(day, "Outdoor") : "Outdoor"}`} aria-label={photo ? "Photo work name" : "Video name"}
              className="flex-1 min-w-[160px] h-10 px-3 rounded-[12px] bg-[#F5F3FA] text-[13.5px] text-[#17151F] border border-transparent outline-none focus:bg-white focus:border-[#0B7F60]" />
            <button type="button" onClick={() => add()} disabled={!name.trim() || busy}
              className="h-10 px-4 rounded-full bg-[#0B7F60] hover:bg-[#0A7259] text-white text-[13px] font-bold inline-flex items-center gap-1.5 disabled:opacity-40">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}Add
            </button>
          </div>
          <div className="flex gap-1.5 flex-wrap items-center">
            <span className="text-[11.5px] font-semibold text-[#8A8599]">Quick add:</span>
            {(photo ? QUICK_PHOTOS : QUICK_VIDEOS).map(q => (
              <button key={q} type="button" disabled={busy} onClick={() => add(q)}
                className="min-h-[32px] px-3 rounded-full bg-[#F1EFF6] hover:bg-[#E4E0EC] text-[12.5px] font-semibold text-[#33303F] disabled:opacity-40">{q}</button>
            ))}
          </div>
        </div>
      </div>
      )}
    </div>
  );
}
