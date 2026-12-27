"use client";
import { Hint } from "@/components/ui/hint";
import { SearchInline } from "@/components/ui/apple";

/**
 * Music for one program (studio side).
 * Off → "Let the client choose music" with the parts taken from the program (days + planned videos).
 * On → status, the client's songs per part (in their order, with notes), the studio's suggestions, lock / open again.
 * The client chooses in their portal, or on a direct link (no code) for this program's music only.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Check, ChevronDown, Copy, ExternalLink, Library, Link2, Loader2, Lock, LockOpen, Music2, Plus, Search, Settings2, X,
} from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { askConfirm, notify } from "@/components/feedback";
import { PortalAccessModal } from "@/components/portal-access-modal";
import { SelectLinkModal } from "@/components/select-link-modal";
import { inputCls } from "@/components/ui/form-kit";
import { PartGroups, PartTags } from "./music-parts";
import { limitOf, musicAsText, partSlug, type LibrarySong, type MusicPart, type MusicSelection, type MusicSuggestion, type MusicTag } from "@/lib/music";
import type { Booking } from "./types";
import { confirmClientMail } from "@/lib/ask-email";

type Client = { id: string; firstName: string; lastName?: string | null; phone?: string | null; email?: string | null };

const FOLD_KEY = "sp-music-folded";
const chip = "h-8 px-3 rounded-full text-[12.5px] font-semibold inline-flex items-center gap-1.5";
const err = async (r: Response) => { const d = await r.json().catch(() => ({})); return (Array.isArray(d.message) ? d.message[0] : d.message) || "Something went wrong"; };

export function MusicSection({ booking, member = false }: { booking: Booking; /** a video editor in the member panel: no client-portal access window */ member?: boolean }) {
  const [sel, setSel] = useState<MusicSelection | null>(null);
  const [defaults, setDefaults] = useState<MusicPart[]>([]);
  /** The program's days (with the shared event each name means) and the kinds of video — for the parts builder. */
  const [days, setDays] = useState<{ name: string; event?: string }[]>([]);
  const [videoKinds, setVideoKinds] = useState<MusicTag[]>([]);
  const [eventTags, setEventTags] = useState<MusicTag[]>([]);
  const [newOnly, setNewOnly] = useState("");
  /** The viewer folded or opened the music card (null: the card decides). */
  const [folded, setFolded] = useState<boolean | null>(() => { try { const v = localStorage.getItem(FOLD_KEY); return v === null ? null : v === "1"; } catch { return null; } });
  const [loading, setLoading] = useState(true);
  const [setup, setSetup] = useState(false);
  const [parts, setParts] = useState<MusicPart[]>([]);
  const [perPart, setPerPart] = useState(3);
  /** "Use each song only once": on for a new selection. */
  const [once, setOnce] = useState(true);
  const [libQ, setLibQ] = useState("");
  const suggestBox = useRef<HTMLDivElement>(null);
  const linkInput = useRef<HTMLInputElement>(null);
  const [newPart, setNewPart] = useState("");
  const [busy, setBusy] = useState("");
  const [link, setLink] = useState("");
  const [forPart, setForPart] = useState("");
  const [library, setLibrary] = useState<LibrarySong[] | null>(null);
  const [showLib, setShowLib] = useState(false);
  const [portal, setPortal] = useState(false);
  const [sharing, setSharing] = useState(false);
  /** The direct link (no code) for this program's music. undefined = not loaded yet. */
  const [shareLink, setShareLink] = useState<{ url: string } | null | undefined>(undefined);
  /** The studio's own music tags (e.g. Outdoor trailer) — offered as parts too. */
  const [ownTags, setOwnTags] = useState<string[]>([]);
  /** Ideas for the parts builder from the server (older servers: none, then the plain video list is shown). */
  const [ideas, setIdeas] = useState<PartIdeas | null>(null);
  useEffect(() => {
    apiFetch(`${API}/music/tags`).then(r => (r.ok ? r.json() : null)).then(d => { if (d) { setVideoKinds(d.videos ?? []); setEventTags(d.events ?? []); setOwnTags(Array.isArray(d.own) ? d.own : []); } }).catch(() => {});
  }, []);

  const client = (booking as unknown as { client?: Client }).client;
  const program = booking.eventName || booking.bookingNumber;

  const load = useCallback(async () => {
    try {
      const r = await apiFetch(`${API}/music/booking/${booking.id}`);
      if (r.ok) { const d = await r.json(); setSel(d.selection); setDefaults(d.defaultParts ?? []); setDays(d.days ?? []); setIdeas(d.ideas ?? null); setShareLink(d.link ?? null); }
    } finally { setLoading(false); }
  }, [booking.id]);
  useEffect(() => { load(); }, [load]);
  // Videos added or removed on the Editing tab change the music parts: load them again.
  useEffect(() => {
    const on = (e: Event) => { if ((e as CustomEvent<string>).detail === booking.id) void load(); };
    window.addEventListener("sp-program-videos", on);
    return () => window.removeEventListener("sp-program-videos", on);
  }, [load, booking.id]);

  /** Another kind of wedding: new ideas, and the parts already ticked keep to the new kind. */
  async function chooseKind(kind: string) {
    if (!ideas || (ideas.kind ?? "any") === kind) return;
    setBusy("kind");
    try {
      const r = await apiFetch(`${API}/music/booking/${booking.id}/ideas?kind=${encodeURIComponent(kind)}`);
      if (!r.ok) { notify(await err(r), { error: true }); return; }
      const next: PartIdeas = await r.json();
      setIdeas(next);
      // Moments of the old kind (Mala Bodol on a Muslim wedding) go; the rest keep to the new kind
      // Only moments of the old kind (Mala Bodol on a Muslim wedding) go; other events (Engagement…) stay
      const kindMoment = (k: string) => (ideas.days.flatMap(d => d.ideas).find(i => i.key === k)?.group ?? "").endsWith(" moments");
      setParts(parts.filter(p => !kindMoment(p.key))
        .map(p => (p.key.startsWith("p-") ? { ...p, scope: next.kind ?? undefined } : p)));
    } finally { setBusy(""); }
  }

  function openSetup() { openSetupWith(defaults); }
  function openSetupWith(defaults: MusicPart[]) {
    const start = sel ? sel.parts : defaults;
    // Saved parts keep the kind of wedding they were made for (the studio may have chosen another than the program's)
    const saved = start.find(p => p.key.startsWith("p-") && p.scope)?.scope;
    const savedAny = !!sel && start.some(p => p.key.startsWith("p-")) && !saved && !!ideas?.kind;
    const want = saved ?? (savedAny ? "any" : null);
    if (ideas && want && want !== (ideas.kind ?? "any")) {
      apiFetch(`${API}/music/booking/${booking.id}/ideas?kind=${encodeURIComponent(want)}`).then(r => (r.ok ? r.json() : null)).then(d => { if (d) setIdeas(d); }).catch(() => {});
    }
    // Parts made before the kind of wedding was kept get the program's kind, so their songs keep to it too
    const kind = saved ?? (sel ? undefined : ideas?.kind ?? undefined);
    setParts(start.map(p => (kind && p.key.startsWith("p-") && !p.scope ? { ...p, scope: kind } : p)));
    setPerPart(sel?.perPart ?? 3); setOnce(sel ? !!sel.songOnce : true); setNewPart(""); setSetup(true);
  }

  async function put(body: object, okText?: string) {
    const r = await apiFetch(`${API}/music/booking/${booking.id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!r.ok) { notify(await err(r), { error: true }); return false; }
    setSel(await r.json()); if (okText) notify(okText);
    return true;
  }

  async function saveSetup() {
    // A part still in the box counts too — no need to press Add first
    const typed = newPart.trim();
    const all = typed && !parts.some(p => p.label.toLowerCase() === typed.toLowerCase())
      ? [...parts, { key: `custom-${Date.now()}`, label: typed, kind: "custom" as const, tags: [] }] : parts;
    if (!all.length) { notify("Add at least one part", { error: true }); return; }
    // A smaller number than the client already chose takes their last songs off — say so first
    if (sel && !(await okToCut(all.map(p => ({ part: p, cap: limitOf(p, perPart) }))))) return;
    setBusy("setup");
    if (await put({ parts: all, perPart, songOnce: once }, sel ? "Saved" : "Music is on — the client can choose in their portal")) { setNewPart(""); setSetup(false); }
    setBusy("");
  }

  async function setLinkOn(on: boolean, reset?: boolean) {
    const r = await apiFetch(`${API}/music/booking/${booking.id}/link`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ on, reset: !!reset }) });
    if (!r.ok) { notify(await err(r), { error: true }); return false; }
    const d = await r.json(); setShareLink(d.link ?? null);
    return true;
  }
  async function emailLink() {
    // A stray tap must not email the client (Faisal 12-DEC-2026).
    if (!(await confirmClientMail({ to: client?.email ?? null, name: [client?.firstName, client?.lastName].filter(Boolean).join(" ") || null, mail: "an email with the link to choose their songs" }))) return false;
    const r = await apiFetch(`${API}/music/booking/${booking.id}/link/email`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }).catch(() => null);
    if (!r || !r.ok) { notify(r ? await err(r) : "Couldn't send the email", { error: true }); return false; }
    return true;
  }

  async function setStatus(status: "open" | "submitted" | "off") {
    if (status === "off" && !(await askConfirm({ title: "Turn music off for this program?", message: "The client will no longer see it. Their songs are kept if you turn it on again.", confirmLabel: "Turn off", danger: true }))) return;
    setBusy(status);
    const r = await apiFetch(`${API}/music/booking/${booking.id}/status`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) });
    setBusy("");
    if (!r.ok) { notify(await err(r), { error: true }); return; }
    const v: MusicSelection = await r.json();
    setSel(v.status === "off" ? null : v);
    notify(status === "open" ? "Opened — the client can change the songs" : status === "submitted" ? "Locked" : "Music turned off");
  }

  async function addSuggestion(s: { youtubeId: string; title: string; channel?: string }) {
    if (!sel) return;
    const had = sel.suggestions.find(x => x.youtubeId === s.youtubeId);
    if (had) {
      // Already suggested: add this part to it ("Every part" covers everything).
      if (!had.parts.length || (forPart && had.parts.includes(forPart))) { notify("Already suggested for this part", { error: true }); return; }
      const parts = forPart ? [...had.parts, forPart] : [];
      await put({ suggestions: sel.suggestions.map(x => (x.youtubeId === s.youtubeId ? { ...x, parts } : x)) }, "Suggestion added");
      return;
    }
    await put({ suggestions: [...sel.suggestions, { youtubeId: s.youtubeId, title: s.title, ...(s.channel ? { channel: s.channel } : {}), parts: forPart ? [forPart] : [] }] }, "Suggestion added");
  }

  async function copyLink(url: string) {
    try { await navigator.clipboard.writeText(url); notify("YouTube link copied"); } catch { notify("Could not copy. Open the song and copy its link.", { error: true }); }
  }

  async function addByLink() {
    if (!link.trim()) return;
    setBusy("link");
    try {
      const r = await apiFetch(`${API}/music/lookup?url=${encodeURIComponent(link.trim())}`);
      if (!r.ok) { notify(await err(r), { error: true }); return; }
      await addSuggestion(await r.json()); setLink("");
    } finally { setBusy(""); }
  }

  async function openLibrary() {
    setShowLib(v => !v);
    if (library) return;
    const r = await apiFetch(`${API}/music/songs`).catch(() => null);
    setLibrary(r?.ok ? await r.json() : []);
  }

  function copyList() {
    if (!sel) return;
    navigator.clipboard.writeText(musicAsText(program, sel.parts, sel.picks, sel.clientNote)).then(() => notify("Song list copied"), () => notify("Couldn't copy", { error: true }));
  }

  const tagSource = { events: eventTags, videos: videoKinds, own: ownTags };
  async function loadLib() {
    if (library) return;
    const r = await apiFetch(`${API}/music/songs`).catch(() => null);
    setLibrary(r?.ok ? await r.json() : []);
  }
  /** Lowering how many songs a video takes drops the client's last ones: ask first. */
  async function okToCut(list: { part: MusicPart; cap: number }[]) {
    if (!sel) return true;
    const cut = list.map(({ part, cap }) => ({ part, have: (sel.picks[part.key] ?? []).length, cap })).filter(x => x.cap > 0 && x.have > x.cap);
    if (!cut.length) return true;
    return askConfirm({
      title: "The client already chose more songs",
      message: cut.map(x => `${x.part.label}: ${x.have} chosen → only the first ${x.cap} stay`).join("\n") + "\nThe others are taken off.",
      confirmLabel: "Keep the first ones", danger: true,
    });
  }
  async function setPartCap(p: MusicPart, v: string) {
    if (!sel) return;
    const max = v === "d" ? undefined : Number(v);
    if (!(await okToCut([{ part: p, cap: limitOf({ max }, sel.perPart) }]))) return;
    await savePart(p.key, { max }, "Saved");
  }
  /** Change one part and save at once. */
  async function savePart(key: string, patch: Partial<MusicPart>, okText?: string) {
    if (!sel) return;
    await put({ parts: sel.parts.map(p => (p.key === key ? { ...p, ...patch, ...(patch.off === false ? { off: undefined } : {}) } : p)) }, okText);
  }
  /** A video part is hidden (the video list would bring it back); a music-only part is removed. */
  async function hidePart(p: MusicPart) {
    if (!sel) return;
    const chosen = (sel.picks[p.key] ?? []).length;
    if (!(await askConfirm({
      title: p.vkey ? `Hide ${p.label} from the client?` : `Remove ${p.label}?`,
      message: chosen ? `The client chose ${chosen} song${chosen === 1 ? "" : "s"} for it.${p.vkey ? " They are kept if you bring it back." : " They go too."}` : p.vkey ? "You can bring it back below." : "The client won't see it any more.",
      confirmLabel: p.vkey ? "Hide" : "Remove", danger: true,
    }))) return;
    setBusy("part");
    if (p.vkey) await savePart(p.key, { off: true }, `${p.label} hidden`);
    else await put({ parts: sel.parts.filter(x => x.key !== p.key) }, `${p.label} removed`);
    setBusy("");
  }
  async function addOnly() {
    const label = newOnly.trim();
    if (!sel || !label) return;
    if (sel.parts.some(p => p.label.toLowerCase() === label.toLowerCase())) { notify(`${label} is already a part`, { error: true }); return; }
    // It starts with no song folder — they are ticked by hand (nothing is chosen from the name).
    setBusy("part");
    const ok = await put({ parts: [...sel.parts, { key: `custom-${Date.now()}`, label, kind: "custom", tags: [] }] }, `${label} added`);
    setBusy(""); if (ok) setNewOnly("");
  }

  if (loading) return <div className="rounded-[16px] bg-[#F5F3FA] p-4"><div className="sp-skel h-4 w-40 rounded-full" /></div>;

  // ── Off ──
  if (!sel && !setup) {
    return (
      <div className="rounded-[16px] bg-[#F5F3FA] p-4 flex items-center gap-3">
        <span className="w-10 h-10 rounded-[12px] bg-[#F7E6F3] flex items-center justify-center flex-shrink-0"><Music2 className="w-5 h-5 text-[#9E3A8C]" /></span>
        <div className="flex-1 min-w-0">
          <p className="text-[14px] font-bold text-[#17151F]">Music</p>
          <p className="text-[12.5px] text-[#6B6680]">Let the client choose songs for {defaults.map(p => p.label).slice(0, 3).join(", ")}{defaults.length > 3 ? "…" : ""} in their portal.</p>
        </div>
        <button type="button" disabled={busy === "setup"} onClick={async () => {
          // The program has its own video list: each video is a part already — turn on straight away.
          // Fresh parts: videos may have been added on this page since it opened.
          setBusy("setup");
          const r = await apiFetch(`${API}/music/booking/${booking.id}`).catch(() => null);
          const fresh: MusicPart[] = r?.ok ? ((await r.json()).defaultParts ?? defaults) : defaults;
          setDefaults(fresh);
          if (!fresh.some(p => p.vkey)) { setBusy(""); openSetupWith(fresh); return; }
          await put({ parts: fresh, perPart: 3 }, "Music is on — one part for each video"); setBusy("");
        }} className="h-9 px-4 rounded-full bg-[#7D5CEF] text-white text-[13px] font-semibold flex-shrink-0 disabled:opacity-60">Turn on</button>
      </div>
    );
  }

  // ── Set-up / edit parts ──
  if (setup) {
    return (
      <div className="rounded-[16px] bg-[#F5F3FA] p-4 space-y-3">
        <div>
          <p className="text-[14px] font-bold text-[#17151F] flex items-center gap-2"><Music2 className="w-4 h-4 text-[#9E3A8C]" />Which videos need music?</p>
          <p className="text-[12.5px] text-[#6B6680] mt-0.5">Tick the videos and moments you will make. The client opens each one and gets songs suggested for it.</p>
        </div>
        {/* One row per day, then the whole program. With ideas: the best few parts for each, the rest under More. */}
        {ideas ? (
          <div className="space-y-2">
            {(ideas.kinds?.length ?? 0) > 0 && (ideas.detected || ideas.days.some(d => d.event && WEDDING_DAYS.includes(d.event))) && (
              <div className="rounded-[14px] bg-white p-3">
                <p className="text-[13px] font-bold text-[#17151F]">Kind of wedding</p>
                <p className="text-[12px] text-[#6B6680] mb-2">Songs are suggested for this kind only{ideas.detected && ideas.kind === ideas.detected ? " — read from the program" : ""}. Then tick the parts of each day below.</p>
                <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Kind of wedding">
                  {[...(ideas.kinds ?? []), { id: "any", name: "Any wedding" }].map(k => {
                    const on = (ideas.kind ?? "any") === k.id;
                    return (
                      <button key={k.id} type="button" role="radio" aria-checked={on} disabled={busy === "kind"} onClick={() => chooseKind(k.id)}
                        className={cn("h-9 px-3.5 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5", on ? "bg-[#17151F] text-white" : "bg-[#F5F3FA] text-[#4A4658] hover:bg-[#EEEBF4]")}>
                        {on && <Check className="w-3.5 h-3.5" strokeWidth={3} />}{k.name}
                      </button>
                    );
                  })}
                  {busy === "kind" && <Loader2 className="w-4 h-4 animate-spin text-[#7D5CEF] self-center" />}
                </div>
              </div>
            )}
            {[...ideas.days.map(d => ({ name: d.name as string | null, list: d.ideas })), { name: null, list: ideas.whole }].map(row => (
              <IdeaRow key={row.name ?? "*"} day={row.name} list={row.list} others={row.name ? ideas.others : []}
                title={row.name ?? (ideas.days.length ? "For the whole program" : "Videos")} parts={parts} setParts={setParts} />
            ))}
          </div>
        ) : (
        <div className="space-y-2">
          {[...days.map(d => ({ day: d as { name: string; event?: string } | null })), { day: null }].map(({ day }) => {
            const key = (video: string | null) => `p-${day ? partSlug(day.name) : "all"}-${video ?? "any"}`;
            const has = (video: string | null) => parts.some(p => p.key === key(video));
            const toggle = (video: string | null, name: string) => {
              const k = key(video);
              if (has(video)) { setParts(parts.filter(p => p.key !== k)); return; }
              const label = [day?.name, name].filter(Boolean).join(" · ").slice(0, 60);
              setParts([...parts, { key: k, label, kind: day && video ? "custom" : day ? "day" : "video", ...(day?.event ? { event: day.event } : {}), ...(video ? { video } : {}) }]);
            };
            const n = parts.filter(p => p.key.startsWith(`p-${day ? partSlug(day.name) : "all"}-`)).length;
            return (
              <div key={day?.name ?? "*"} className="rounded-[14px] bg-white p-3">
                <p className="text-[13px] font-bold text-[#17151F] mb-2 flex items-center gap-2">{day ? day.name : days.length ? "For the whole program" : "Videos"}
                  {n > 0 && <span className="h-5 px-1.5 rounded-full bg-[#EEE8FD] text-[#5B3FD0] text-[11px] font-bold inline-flex items-center">{n}</span>}</p>
                <div className="flex flex-wrap gap-1.5">
                  {day && (
                    <button type="button" aria-pressed={has(null)} onClick={() => toggle(null, "")} title="One choice of songs for this day, whatever the video"
                      className={cn(chip, has(null) ? "bg-[#7D5CEF] text-white" : "bg-[#F5F3FA] text-[#4A4658] hover:bg-[#EEEBF4]")}>{has(null) && <Check className="w-3 h-3" strokeWidth={3} />}Any video</button>
                  )}
                  {videoKinds.map(v => (
                    <button key={v.id} type="button" aria-pressed={has(v.id)} onClick={() => toggle(v.id, v.name)}
                      className={cn(chip, has(v.id) ? "bg-[#7D5CEF] text-white" : "bg-[#F5F3FA] text-[#4A4658] hover:bg-[#EEEBF4]")}>{has(v.id) && <Check className="w-3 h-3" strokeWidth={3} />}{v.name}</button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        )}
        {/* Parts made by hand (and older ones) */}
        {parts.some(p => p.vkey && !p.off) && (
          <p className="text-[12.5px] text-[#4A4658] rounded-[12px] bg-white px-3 py-2">
            <b className="text-[#17151F]">From the Editing tab:</b> {parts.filter(p => p.vkey && !p.off).map(p => p.label).join(", ")}. These come in by themselves — hide one from the music card.
          </p>
        )}
        {(parts.some(p => !p.key.startsWith("p-") && !p.vkey) || ownTags.length > 0) && (
          <div className="flex flex-wrap gap-1.5">
            {parts.filter(p => !p.key.startsWith("p-") && !p.vkey).map(p => (
              <span key={p.key} className={cn(chip, "bg-white text-[#17151F] pr-1.5")}>
                {p.label}
                <button type="button" aria-label={`Remove ${p.label}`} onClick={() => setParts(parts.filter(x => x.key !== p.key))} className="w-5 h-5 rounded-full hover:bg-[#EEEBF4] flex items-center justify-center text-[#6B6680]"><X className="w-3 h-3" /></button>
              </span>
            ))}
            {ownTags.filter(t => !parts.some(p => p.label.toLowerCase() === t.toLowerCase())).map(t => (
              <button key={`tag-${t}`} type="button" onClick={() => setParts([...parts, { key: `custom-${Date.now()}-${t.length}`, label: t, kind: "custom", tags: [] }])} className={cn(chip, "border border-dashed border-[#CFC8DD] text-[#6B6680]")}><Plus className="w-3 h-3" />{t}</button>
            ))}
          </div>
        )}
        <div className="flex gap-2">
          <input value={newPart} onChange={e => setNewPart(e.target.value)} placeholder="Something else — e.g. Bride entry, Cake cutting" aria-label="New part name" maxLength={60}
            onKeyDown={e => { if (e.key === "Enter" && newPart.trim()) { setParts([...parts, { key: `custom-${Date.now()}`, label: newPart.trim(), kind: "custom", tags: [] }]); setNewPart(""); } }}
            className={cn(inputCls, "h-10 bg-white")} />
          <button type="button" disabled={!newPart.trim()} onClick={() => { setParts([...parts, { key: `custom-${Date.now()}`, label: newPart.trim(), kind: "custom", tags: [] }]); setNewPart(""); }}
            className="h-10 px-4 rounded-[12px] bg-white text-[#5B3FD0] text-[13px] font-semibold disabled:opacity-50 flex-shrink-0">Add</button>
        </div>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <p className="text-[13px] font-semibold text-[#4A4658]">Songs the client can choose for each video <span className="font-normal text-[#8A8599]">— change one video on its card</span></p>
          <div className="flex items-center gap-1 bg-white rounded-full p-0.5 flex-wrap" role="group" aria-label="Songs per part">
            {[1, 2, 3, 5, 10].map(n => (
              <button key={n} type="button" aria-pressed={perPart === n} onClick={() => setPerPart(n)}
                className={cn("min-w-9 h-9 px-2 rounded-full text-[13px] font-bold", perPart === n ? "bg-[#17151F] text-white" : "text-[#4A4658]")}>{n}</button>
            ))}
            <input type="number" inputMode="numeric" min={1} max={100} aria-label="Another number" placeholder="Other"
              value={perPart > 0 && ![1, 2, 3, 5, 10].includes(perPart) ? perPart : ""}
              onChange={e => { const n = Math.round(Number(e.target.value)); if (n >= 1) setPerPart(Math.min(100, n)); }}
              className={cn("w-[68px] h-9 rounded-full text-center text-[13px] font-bold outline-none focus-visible:ring-2 focus-visible:ring-[#7D5CEF] placeholder:font-semibold placeholder:text-[#8A8599]",
                perPart > 0 && ![1, 2, 3, 5, 10].includes(perPart) ? "bg-[#17151F] text-white" : "bg-[#F5F3FA] text-[#17151F]")} />
            <button type="button" aria-pressed={perPart === 0} onClick={() => setPerPart(0)}
              className={cn("h-9 px-3 rounded-full text-[13px] font-bold whitespace-nowrap", perPart === 0 ? "bg-[#17151F] text-white" : "text-[#4A4658]")}>No limit</button>
          </div>
        </div>
        <button type="button" role="checkbox" aria-checked={once} onClick={() => setOnce(!once)} className="w-full flex items-center gap-2.5 min-h-[44px] text-left">
          <span className={cn("w-5 h-5 rounded-md border-[1.5px] flex items-center justify-center flex-shrink-0", once ? "bg-[#7D5CEF] border-[#7D5CEF] text-white" : "bg-white border-[#A29DB3] text-transparent")}><Check className="w-3.5 h-3.5" strokeWidth={3.5} /></span>
          <span className="min-w-0 text-[13px] font-semibold text-[#4A4658]">Use each song only once <span className="font-normal text-[#6B6680]">— a song chosen for one video can&apos;t be chosen for another</span></span>
        </button>
        <div className="flex gap-2 pt-1">
          <button type="button" onClick={() => setSetup(false)} className="h-10 px-4 rounded-full bg-white text-[#4A4658] text-[13px] font-semibold">Cancel</button>
          <button type="button" onClick={saveSetup} disabled={busy === "setup"} className="flex-1 h-10 rounded-full bg-[#7D5CEF] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60">
            {busy === "setup" && <Loader2 className="w-4 h-4 animate-spin" />}{sel ? "Save" : "Turn on music"}
          </button>
        </div>
      </div>
    );
  }

  // ── On ──
  const s = sel!;
  const sent = s.status === "submitted";
  const wantsChange = sent && !!s.reopenRequestedAt;
  // Folded by default (a line and the videos with their counts); open when the client asks for a change.
  const open = folded === null ? wantsChange : !folded;
  const toggle = () => { const n = open; setFolded(n); try { localStorage.setItem(FOLD_KEY, n ? "1" : "0"); } catch { /* private mode */ } };

  return (
    <div className="rounded-[16px] bg-[#F5F3FA] p-4">
      <div className="flex items-start gap-3">
        <button type="button" onClick={toggle} aria-expanded={open} className="flex items-start gap-3 flex-1 min-w-0 text-left">
        <span className="w-10 h-10 rounded-[12px] bg-[#F7E6F3] flex items-center justify-center flex-shrink-0"><Music2 className="w-5 h-5 text-[#9E3A8C]" /></span>
        <div className="flex-1 min-w-0">
          <p className="text-[14px] font-bold text-[#17151F]">Music</p>
          <p className="text-[12.5px] mt-0.5">
            {wantsChange ? <span className="font-semibold text-[#C2304F]">Client wants to change the songs{s.reopenReason ? ` — “${s.reopenReason}”` : ""}</span>
              : sent ? <span className="font-semibold text-[#1F8A5B] inline-flex items-center gap-1"><Check className="w-3.5 h-3.5" />Client sent {s.counts.total} song{s.counts.total === 1 ? "" : "s"}{s.submittedAt ? ` · ${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(new Date(s.submittedAt))}` : ""}</span>
              : s.counts.total ? <span className="text-[#6B6680]">Client is choosing — {s.counts.filled} of {s.counts.parts} parts so far</span>
              : <span className="text-[#6B6680]">Waiting for the client · {s.parts.some(p => !p.off && p.max !== undefined) ? "songs per video set below" : s.perPart ? `up to ${s.perPart} per video` : "any number per video"}</span>}
          </p>
          {!open && (
            <span className="mt-2 flex flex-wrap gap-1.5">
              {s.parts.filter(p => !p.off).map(p => {
                const n = (s.picks[p.key] ?? []).length;
                return (
                  <span key={p.key} className={cn("h-6 px-2 rounded-full text-[11.5px] font-semibold inline-flex items-center gap-1", n ? "bg-[#E3F4EE] text-[#0A5C47]" : "bg-white text-[#6B6680]")}>
                    {n > 0 && <Check className="w-3 h-3" strokeWidth={3} />}{p.label}<span className="opacity-60 tabular-nums">{limitOf(p, s.perPart) ? `${n}/${limitOf(p, s.perPart)}` : n}</span>
                  </span>
                );
              })}
            </span>
          )}
        </div>
        <ChevronDown className={cn("w-5 h-5 text-[#6B6680] flex-shrink-0 mt-2.5 transition-transform", open && "rotate-180")} aria-hidden />
        </button>
        <button type="button" onClick={openSetup} aria-label="Change parts" className="w-9 h-9 rounded-full bg-white flex items-center justify-center text-[#6B6680] flex-shrink-0"><Settings2 className="w-4 h-4" /></button>
      </div>

      {open && (
      <div className="sp-fade-in">
      <div className="flex flex-wrap gap-1.5 mt-3">
        {sent
          ? <button type="button" onClick={() => setStatus("open")} disabled={!!busy} className={cn(chip, wantsChange ? "bg-[#7D5CEF] text-white" : "bg-white text-[#17151F]")}><LockOpen className="w-3.5 h-3.5" />Open again for the client</button>
          : <button type="button" onClick={() => setStatus("submitted")} disabled={!!busy || !s.counts.total} title={s.counts.total ? "Stop changes and keep these songs" : "You can lock once the client has chosen a song"} className={cn(chip, "bg-white text-[#17151F] disabled:opacity-50")}><Lock className="w-3.5 h-3.5" />Lock now</button>}
        {s.counts.total > 0 && <button type="button" onClick={copyList} className={cn(chip, "bg-white text-[#17151F]")}><Copy className="w-3.5 h-3.5" />Copy list</button>}
        {client && !sent && <button type="button" onClick={() => setSharing(true)} className={cn(chip, "bg-[#E2F4EA] text-[#1F8A5B]")}><Link2 className="w-3.5 h-3.5" />Share with client</button>}
        <button type="button" onClick={() => setStatus("off")} disabled={!!busy} className={cn(chip, "text-[#6B6680]")}>Turn off</button>
      </div>

      {/* One card per part: the client's songs, the song folders the client sees, and songs picked by hand. */}
      <div className="mt-3 space-y-2">
        {s.parts.filter(p => !p.off).map(p => {
          const list = s.picks[p.key] ?? [];
          return (
            <div key={p.key} className="rounded-[14px] bg-white p-3 space-y-2.5">
              <p className="text-[13.5px] font-bold text-[#17151F] flex items-center justify-between gap-2"><span className="min-w-0 truncate">{p.label}
                {p.by && <span className="ml-1.5 text-[11.5px] font-semibold text-[#6B6680]">added by {p.by}</span>}</span>
                <span className="flex items-center gap-1.5 flex-shrink-0">
                  {/* How many songs the client may choose for this video — shown plainly, changed right here */}
                  <label className="h-8 pl-2.5 pr-1 rounded-full bg-[#F5F3FA] text-[12px] font-semibold text-[#4A4658] inline-flex items-center gap-1" title="How many songs the client can choose for this video">
                    <span className="tabular-nums">{list.length} of</span>
                    <select value={p.max === undefined ? "d" : String(p.max)} disabled={!!busy}
                      onChange={e => void setPartCap(p, e.target.value)}
                      aria-label={`Songs the client can choose for ${p.label}`}
                      className="h-7 rounded-full bg-white px-1.5 text-[12px] font-bold text-[#17151F] outline-none focus-visible:ring-2 focus-visible:ring-[#7D5CEF]">
                      <option value="d">{s.perPart ? `${s.perPart} (same as all)` : "any (same as all)"}</option>
                      {[1, 2, 3, 4, 5, 6, 8, 10, 15, 20].filter(n => p.max === n || n !== s.perPart).map(n => <option key={n} value={n}>{n}</option>)}
                      <option value="0">no limit</option>
                    </select>
                  </label>
                  <button type="button" disabled={!!busy} onClick={() => hidePart(p)} aria-label={`${p.vkey ? "Hide" : "Remove"} ${p.label}`} title={p.vkey ? "Hide from the client" : "Remove this part"}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-[#8A8599] hover:bg-[#F5F3FA]"><X className="w-4 h-4" /></button>
                </span></p>
              <PartTags tags={p.tags ?? []} source={tagSource} editable={!sent} library={library} loadLibrary={loadLib} onChange={tags => savePart(p.key, { tags })}
                preview={{ bookingId: booking.id, partKey: p.key, skip: p.skip ?? [], onSkip: skip => savePart(p.key, { skip }) }} />
              <PartGroups groups={p.groups ?? []} library={library} loadLibrary={loadLib} source={tagSource} onChange={groups => savePart(p.key, { groups })} />
              {list.length > 0 && (
                <ol className="pt-2 border-t border-[#F1EFF6] space-y-2">
                  {list.map((x, i) => (
                    <li key={x.youtubeId} className="flex items-center gap-2.5">
                      <span className="w-5 text-[12px] font-bold text-[#5B3FD0] tabular-nums">{i + 1}.</span>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={x.thumb} alt="" className="w-14 h-9 rounded-[8px] object-cover flex-shrink-0 bg-[#EEEBF4]" loading="lazy" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] font-semibold text-[#17151F] truncate">{x.title}</span>
                        <span className="block text-[12px] text-[#6B6680] truncate">{x.note ? `“${x.note}”` : x.from === "studio" ? "From the suggestions" : "Client's own link"}</span>
                      </span>
                      <button type="button" onClick={() => copyLink(x.url)} aria-label={`Copy the YouTube link of ${x.title}`} title="Copy YouTube link"
                        className="h-8 px-2.5 rounded-full bg-[#F5F3FA] text-[#17151F] text-[12.5px] font-semibold inline-flex items-center gap-1 hover:bg-[#EEEBF4] flex-shrink-0"><Copy className="w-3.5 h-3.5" /><span className="hidden sm:inline">Copy link</span></button>
                      <a href={x.url} target="_blank" rel="noreferrer" aria-label={`Open ${x.title} on YouTube`} className="w-8 h-8 rounded-full flex items-center justify-center text-[#6B6680] hover:bg-[#F5F3FA] flex-shrink-0"><ExternalLink className="w-4 h-4" /></a>
                    </li>
                  ))}
                </ol>
              )}
              {list.length === 0 && sent && <p className="text-[12.5px] text-[#A29DB3]">No song chosen — your choice</p>}
            </div>
          );
        })}
        {!sent && (
          <div className="rounded-[14px] border border-dashed border-[#CFC8DD] p-3">
            <p className="text-[13px] font-bold text-[#17151F]">Add a music-only part</p>
            <p className="text-[12px] text-[#6B6680] mb-2">For a moment that needs its own song but isn&apos;t a video, e.g. Holud Entry, Cake cutting.</p>
            <div className="flex gap-2">
              <input value={newOnly} onChange={e => setNewOnly(e.target.value)} maxLength={60} placeholder="e.g. Holud Entry" aria-label="Music-only part name"
                onKeyDown={e => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); addOnly(); } }}
                className={cn(inputCls, "h-10 bg-white")} />
              <button type="button" disabled={!newOnly.trim() || !!busy} onClick={addOnly} className="h-10 px-4 rounded-full bg-[#7D5CEF] text-white text-[13px] font-semibold disabled:opacity-50 flex-shrink-0">Add</button>
            </div>
          </div>
        )}
        {s.parts.some(p => p.off) && (
          <p className="text-[12.5px] text-[#6B6680] flex flex-wrap items-center gap-1.5">Hidden from the client:
            {s.parts.filter(p => p.off).map(p => (
              <button key={p.key} type="button" disabled={!!busy} onClick={() => savePart(p.key, { off: false }, `${p.label} is back`)}
                className={cn(chip, "bg-white text-[#17151F]")}><Plus className="w-3 h-3" />{p.label}</button>
            ))}
          </p>
        )}
        {s.clientNote && <p className="rounded-[14px] bg-white p-3 text-[13px] text-[#4A4658]"><b className="text-[#17151F]">Client&apos;s note:</b> {s.clientNote}</p>}
      </div>

      {/* Older suggestions (before hand-picked groups): shown while any are left. The client sees them as "Studio's picks". */}
      {s.suggestions.length > 0 && (
      <div ref={suggestBox} className="mt-3 rounded-[16px] bg-white/70 p-3 scroll-mt-24">
        <p className="flex items-center justify-between text-[14px] font-bold text-[#17151F]">
          <span className="inline-flex items-center gap-1.5"><Library className="w-4 h-4 text-[#9E3A8C]" />Your earlier suggestions</span>
          <span className="text-[12px] font-semibold text-[#6B6680] tabular-nums">{s.suggestions.length} suggested</span>
        </p>
        <p className="text-[12px] text-[#6B6680] mt-0.5 mb-2">The client sees your suggestions first when they choose.<Hint text="Pick the part, then paste a YouTube link or take a song from your library. Library songs that fit a part are also shown by themselves." /></p>
        <div className="flex gap-2">
          <select value={forPart} onChange={e => setForPart(e.target.value)} aria-label="Suggest for" className="h-10 px-2.5 rounded-[12px] bg-white text-[13px] text-[#17151F] outline-none flex-shrink-0 max-w-[40%]">
            <option value="">Every part</option>
            {s.parts.map(p => <option key={p.key} value={p.key}>{p.label}</option>)}
          </select>
          <input ref={linkInput} value={link} onChange={e => setLink(e.target.value)} onKeyDown={e => { if (e.key === "Enter") addByLink(); }} placeholder="Paste a YouTube link" aria-label="YouTube link" className={cn(inputCls, "h-10 bg-white")} />
          <button type="button" onClick={addByLink} disabled={busy === "link" || !link.trim()} className="h-10 w-10 rounded-[12px] bg-[#7D5CEF] text-white flex items-center justify-center disabled:opacity-50 flex-shrink-0" aria-label="Add suggestion">
            {busy === "link" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
          </button>
        </div>
        <button type="button" onClick={openLibrary} className="mt-2 text-[13px] font-semibold text-[#5B3FD0] inline-flex items-center gap-1.5"><Library className="w-3.5 h-3.5" />{showLib ? "Hide my library" : "Pick from my library"}</button>
        {showLib && (
          <>
          {(library?.length ?? 0) > 6 && <SearchInline boxClassName="h-10 mt-2" value={libQ} onChange={e => setLibQ(e.target.value)} placeholder="Search your library" aria-label="Search your library" />}
          <ul className="mt-2 max-h-72 overflow-y-auto rounded-[14px] bg-white divide-y divide-[#EEEBF4]">
            {library === null && <li className="p-3 text-[13px] text-[#6B6680]">Loading…</li>}
            {library?.length === 0 && <li className="p-3 text-[13px] text-[#6B6680]">Your library is empty. Add songs in <a href="/music" className="font-semibold text-[#5B3FD0]">Music Library</a>.</li>}
            {library?.filter(x => !libQ.trim() || x.title.toLowerCase().includes(libQ.trim().toLowerCase())).map(x => {
              const was = s.suggestions.find(y => y.youtubeId === x.youtubeId);
              const has = !!was && (!was.parts.length || (!!forPart && was.parts.includes(forPart)));
              return (
                <li key={x.id} className="flex items-center gap-2.5 p-2.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={x.thumb} alt="" className="w-12 h-8 rounded-[6px] object-cover flex-shrink-0" loading="lazy" />
                  <span className="flex-1 min-w-0 text-[13px] text-[#17151F] truncate">{x.title}</span>
                  <button type="button" disabled={has} onClick={() => addSuggestion(x)} className="h-8 px-3 rounded-full bg-[#EEE8FD] text-[#5B3FD0] text-[12.5px] font-semibold disabled:opacity-50 flex-shrink-0">{has ? "Added" : "Suggest"}</button>
                </li>
              );
            })}
          </ul>
          </>
        )}
        {s.suggestions.length > 0 && (
          <ul className="mt-2 space-y-1.5">
            {s.suggestions.map((x: MusicSuggestion) => (
              <li key={x.youtubeId} className="flex items-center gap-2.5 rounded-[12px] bg-white p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={x.thumb} alt="" className="w-12 h-8 rounded-[6px] object-cover flex-shrink-0" loading="lazy" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-semibold text-[#17151F] truncate">{x.title}</span>
                  <span className="block text-[12px] text-[#6B6680] truncate">{x.parts.length ? x.parts.map(k => s.parts.find(p => p.key === k)?.label ?? k).join(", ") : "Every part"}</span>
                </span>
                <button type="button" aria-label={`Remove ${x.title}`} onClick={() => put({ suggestions: s.suggestions.filter(y => y.youtubeId !== x.youtubeId) })} className="w-8 h-8 rounded-full flex items-center justify-center text-[#C2304F] hover:bg-[#FDECEF] flex-shrink-0"><X className="w-4 h-4" /></button>
              </li>
            ))}
          </ul>
        )}
      </div>
      )}
      </div>
      )}

      {sharing && client && (
        <SelectLinkModal title="Share music choosing" what={booking.bookingNumber ? "this program's music" : "this music"} client={client} link={shareLink}
          onSet={setLinkOn}
          message={url => `Hi ${client.firstName}, please choose the songs for ${program} here — no code needed:\n${url}`}
          onEmail={member ? undefined : emailLink} onPortal={member ? undefined : () => { setSharing(false); setPortal(true); }} onClose={() => setSharing(false)} />
      )}
      {portal && client && <PortalAccessModal client={client} onClose={() => setPortal(false)} />}
    </div>
  );
}

// ─── Parts builder ideas (Faisal 24-NOV): the best few for each day, the rest under More ───
type Idea = { key: string; label: string; kind: "day" | "video" | "custom"; event?: string; video?: string; scope?: string; count: number; group: string };
type PartIdeas = { kind: string | null; kindName: string | null; detected?: string | null; kinds?: { id: string; name: string }[]; days: { name: string; event?: string; ideas: Idea[] }[]; whole: Idea[]; others: { event: string; name: string; count: number }[] };
const SHOWN = 4;
/** Days that belong to a wedding: show the kind of wedding choice. */
const WEDDING_DAYS = ["wedding", "holud", "reception", "akdh", "mehendi", "sangeet"];

function IdeaRow({ day, title, list, others, parts, setParts }: {
  day: string | null; title: string; list: Idea[]; others: PartIdeas["others"]; parts: MusicPart[]; setParts: (p: MusicPart[]) => void;
}) {
  const [more, setMore] = useState(false);
  const [q, setQ] = useState("");
  const prefix = `p-${day ? partSlug(day) : "all"}-`;
  const short = (label: string) => (day && label.startsWith(`${day} · `) ? label.slice(day.length + 3) : day && label === day ? "Any video" : label);
  const has = (key: string) => parts.some(p => p.key === key);
  const toggle = (i: { key: string; label: string; kind: Idea["kind"]; event?: string; video?: string; scope?: string }) =>
    setParts(has(i.key) ? parts.filter(p => p.key !== i.key)
      : [...parts, { key: i.key, label: i.label, kind: i.kind, ...(i.event ? { event: i.event } : {}), ...(i.video ? { video: i.video } : {}), ...(i.scope ? { scope: i.scope } : {}) }]);
  // Other events (an engagement filmed on this day…) as ideas too
  const extra: Idea[] = others.map(o => ({ key: `${prefix}e-${o.event}`.slice(0, 60), label: `${day} · ${o.name}`.slice(0, 60), kind: "custom", event: o.event, count: o.count, group: "Other events" }));
  const all = [...list, ...extra];
  const top = list.slice(0, SHOWN);
  // Chosen parts of this row that are not among the first few (or are older parts) stay in view
  const chosenElse = parts.filter(p => p.key.startsWith(prefix) && !top.some(i => i.key === p.key));
  const rest = all.filter(i => !top.some(t => t.key === i.key) && !chosenElse.some(c => c.key === i.key));
  const n = parts.filter(p => p.key.startsWith(prefix)).length;
  const query = q.trim().toLowerCase();
  const found = rest.filter(i => !query || short(i.label).toLowerCase().includes(query));
  const groups = [...new Set(found.map(i => i.group))];
  const ideaChip = (i: Idea | MusicPart, count?: number) => (
    <button key={i.key} type="button" aria-pressed={has(i.key)} onClick={() => toggle(i)}
      className={cn(chip, has(i.key) ? "bg-[#7D5CEF] text-white" : "bg-[#F5F3FA] text-[#4A4658] hover:bg-[#EEEBF4]")}>
      {has(i.key) && <Check className="w-3 h-3" strokeWidth={3} />}{short(i.label)}
      {count !== undefined && <span className={cn("text-[11px] font-semibold", has(i.key) ? "text-white/75" : "text-[#9893A8]")} title={`${count} song${count === 1 ? "" : "s"} to suggest`}>{count}</span>}
    </button>
  );
  return (
    <div className="rounded-[14px] bg-white p-3">
      <p className="text-[13px] font-bold text-[#17151F] mb-2 flex items-center gap-2">{title}
        {n > 0 && <span className="h-5 px-1.5 rounded-full bg-[#EEE8FD] text-[#5B3FD0] text-[11px] font-bold inline-flex items-center">{n}</span>}</p>
      <div className="flex flex-wrap gap-1.5">
        {top.map(i => ideaChip(i, i.count))}
        {chosenElse.map(p => ideaChip(p, all.find(i => i.key === p.key)?.count))}
        {rest.length > 0 && (
          <button type="button" aria-expanded={more} onClick={() => setMore(m => !m)}
            className={cn(chip, "border border-dashed border-[#CFC8DD] text-[#5B3FD0] bg-white hover:bg-[#F7F5FB]")}>
            {more ? <ChevronDown className="w-3 h-3 rotate-180" /> : <Plus className="w-3 h-3" />}{more ? "Less" : `More (${rest.length})`}
          </button>
        )}
        {top.length === 0 && chosenElse.length === 0 && rest.length === 0 && <span className="text-[12.5px] text-[#9893A8]">No songs for this yet — add your own part below.</span>}
      </div>
      {more && (
        <div className="mt-3 pt-3 border-t border-[#EEEBF4] space-y-2.5">
          {rest.length > 8 && (
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#9893A8]" />
              <input value={q} onChange={e => setQ(e.target.value)} placeholder="Find a video or a moment" aria-label={`Find a part for ${title}`}
                className={cn(inputCls, "h-9 pl-8 text-[13px]")} />
            </div>
          )}
          {groups.map(g => (
            <div key={g}>
              <p className="text-[11.5px] font-semibold text-[#6B6680] mb-1.5">{g}</p>
              <div className="flex flex-wrap gap-1.5">{found.filter(i => i.group === g).map(i => ideaChip(i, i.count))}</div>
            </div>
          ))}
          {found.length === 0 && <p className="text-[12.5px] text-[#9893A8]">Nothing matches.</p>}
        </div>
      )}
    </div>
  );
}
