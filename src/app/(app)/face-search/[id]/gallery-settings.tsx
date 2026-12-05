"use client";

/**
 * A face gallery's settings (redone 3-DEC-2026, Faisal: clean, nothing twice, anyone can set it up).
 * Six sections on the left, one at a time on the right. "Start here" has ready setups that fill in the
 * settings and the list of what a guest goes through. A setting's extra options show only while its
 * switch is on. Everything saves by itself.
 */
import { localDateStr } from "@/lib/format";
import { useEffect, useRef, useState } from "react";
import {
  Check, ChevronRight, Download, Images, ImageUp, KeyRound, Loader2, Megaphone, Minus, Plus, Send, Sparkles, Trash2,
} from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { askConfirm, notify } from "@/components/feedback";
import { Tile } from "@/components/ui/apple";
import { PillSelect } from "@/components/ui/pill-select";
import { Group, PaneHeader, Row, Segmented, SettingsCtx, Switch, TextArea, TextField, type SaveState } from "@/app/(app)/settings/_ui";
import { DEFAULT_GUEST_MESSAGE, errText, type FaceDetail, type FaceSettings } from "@/lib/face";
import { PhonePreview, type Screen } from "./phone-preview";
import { ClientTab, type ClientPanel } from "./client-tab";

type Save = (patch: Partial<FaceSettings>, extra?: { title?: string }) => Promise<void>;
export type PageId = "start" | "access" | "photos" | "incoming" | "tell" | "grow";
type Page = { id: PageId; title: string; sub: string; now: string; icon: React.ElementType; color: string };

const CARD = "bg-white rounded-[22px] shadow-[0_1px_2px_rgba(22,18,40,.05),0_8px_24px_rgba(22,18,40,.05)]";
const pill = "h-10 px-4 rounded-full text-[13.5px] font-semibold inline-flex items-center gap-1.5 flex-shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3FD0]/50";
const SCREEN_OF: Record<PageId, Screen> = { start: "land", access: "register", photos: "results", incoming: "results", tell: "wait", grow: "follow" };

/** Does the form ask for anything, and for a way to reach the guest? */
const asksDetails = (s: FaceSettings) => (s.register ?? "off") !== "off" && (s.askName !== "hide" || s.askPhone !== "hide" || s.askEmail !== "hide");
const asksContact = (s: FaceSettings) => (s.register ?? "off") !== "off" && (s.askPhone !== "hide" || s.askEmail !== "hide");
const followOn = (s: FaceSettings) => (s.followWhen ?? "downloaded") !== "off" && !!(s.followFacebook || s.followInstagram);
const bookOn = (s: FaceSettings) => s.bookButton !== false && !!s.bookWhatsApp;

export function GallerySettings({ g, onSaved, onRemoved, onAct, start }: { g: FaceDetail; onSaved: (g: FaceDetail) => void; onRemoved: () => void; onAct: (a: "close" | "reopen") => void; start?: "live" | "add" | PageId }) {
  const [s, setS] = useState<FaceSettings>(g.settings);
  const [page, setPage] = useState<PageId>(!start ? "start" : start === "live" || start === "add" ? "incoming" : start);
  // Photos from client and guests: what the list says about it (read from the gallery, then kept fresh by its own screen).
  const [addP, setAddP] = useState<ClientPanel | null>(null);
  /** The screen shown in the phone preview: follows the section, and the studio can pick another. */
  const [screen, setScreen] = useState<Screen>("land");
  /** Phones: the list of sections first, one section after a tap. */
  const [open, setOpen] = useState(!!start);
  const [state, setState] = useState<SaveState>("idle");
  const latest = useRef(g.settings);
  const calm = useRef<ReturnType<typeof setTimeout> | null>(null);

  const save: Save = async (patch, extra = {}) => {
    const next = { ...latest.current, ...patch };
    latest.current = next; setS(next); setState("saving");
    const r = await apiFetch(`${API}/face-search/${g.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ settings: next, ...extra }) }).catch(() => null);
    if (!r?.ok) { setState("error"); notify("Could not save. Please try again.", { error: true }); return; }
    onSaved(await r.json());
    setState("saved");
    if (calm.current) clearTimeout(calm.current);
    calm.current = setTimeout(() => setState("idle"), 2200);
  };

  const addSet = addP ?? { on: !!(g.settings as { clientUpload?: boolean }).clientUpload, guestWho: ((g.settings as { guestUpload?: string }).guestUpload ?? "off") };
  const addNow = [addSet.on ? "client" : "", addSet.guestWho && addSet.guestWho !== "off" ? "guests" : ""].filter(Boolean).join(" and ");
  const growNow = [followOn(s) ? "Follow" : "", bookOn(s) ? "Book us" : "", s.reviewUrl ? "Review" : "", s.shareButton !== false ? "Share" : ""].filter(Boolean).join(", ") || "All off";
  const pages: Page[] = [
    { id: "start", title: "Start here", sub: "Pick a ready setup, then the name guests see and how long the gallery stays open.", icon: Sparkles, color: "violet",
      now: g.status === "closed" ? "Closed" : g.status === "draft" ? "Not published yet" : s.expiresAt ? `Open until ${shortDay(s.expiresAt)}` : "Open, no end day" },
    { id: "access", title: "Who can open it", sub: "Codes for the links, and what a guest gives before the photos.", icon: KeyRound, color: "blue",
      now: [s.pin ? "Code" : "No code", s.fullPin ? "all-photos code" : "", asksDetails(s) ? "details asked" : ""].filter(Boolean).join(", ") },
    { id: "photos", title: "Photos and downloads", sub: "Which photos a guest sees, and what they can save.", icon: Images, color: "green",
      now: [s.guestsSee === "all" ? "All photos" : "Only their own", s.downloads ? "downloads on" : "no downloads", s.watermark ? "watermark" : ""].filter(Boolean).join(", ") },
    { id: "incoming", title: "Photos coming in", sub: "Photos sent with the Live app while you shoot, and photos from the client and guests.", icon: ImageUp, color: "teal",
      now: [s.liveReview ? "Live: check first" : "Live: straight to guests", addNow ? `also from ${addNow}` : ""].filter(Boolean).join(", ") },
    { id: "tell", title: "Telling guests", sub: "How a guest finds out that their photos are ready.", icon: Send, color: "ink",
      now: !asksContact(s) ? "Nobody to send to" : s.notifyEmail === false ? "WhatsApp by hand" : s.notifyWhen === "manual" ? "Email when you press" : "Email by itself" },
    { id: "grow", title: "Grow your studio", sub: "Small cards a guest can see: follow, book, review and share. Turn on the ones you want.", icon: Megaphone, color: "orchid", now: growNow },
  ];
  const cur = pages.find(x => x.id === page)!;
  const go = (id: PageId) => { setPage(id); setOpen(true); setScreen(SCREEN_OF[id]); };

  const body = page === "start" ? <StartSec g={g} s={s} save={save} go={go} onAct={onAct} onRemoved={onRemoved} />
    : page === "access" ? <AccessSec g={g} s={s} save={save} />
    : page === "photos" ? <PhotosSec s={s} save={save} />
    : page === "incoming" ? <><LiveSec s={s} save={save} /><h2 className="px-1 mb-2 text-[13px] font-bold text-[#4A4658]">From the client and guests</h2><ClientTab part="settings" g={g} onChanged={() => {}} onPanel={setAddP} /></>
    : page === "tell" ? <TellSec g={g} s={s} save={save} toAccess={() => go("access")} />
    : <GrowSec g={g} s={s} save={save} onScreen={setScreen} />;

  return (
    <SettingsCtx.Provider value={{ data: {}, patch: async () => false, state, studio: null, patchStudio: async () => false }}>
      <div className="md:grid md:grid-cols-[272px_minmax(0,1fr)] xl:grid-cols-[264px_minmax(0,1fr)_258px] md:gap-6 md:items-start">
        {/* Wide screens: the six sections, always in view */}
        <aside className={cn("hidden md:block sticky top-[68px] sp-glass p-2", CARD)}>
          <nav aria-label="Gallery settings" className="flex flex-col gap-0.5">
            {pages.map(p => {
              const on = p.id === page;
              return (
                <button key={p.id} type="button" onClick={() => go(p.id)} aria-current={on ? "page" : undefined}
                  className={cn("w-full min-h-[58px] px-2.5 py-2 rounded-[14px] flex items-center gap-3 text-left transition-colors active:scale-[.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3FD0]/50", on ? "bg-[#EEE8FD]" : "hover:bg-[#F5F3FA]")}>
                  <Tile icon={p.icon} color={p.color} size={32} />
                  <span className="min-w-0 flex-1">
                    <span className={cn("block text-[14.5px] leading-tight", on ? "font-bold text-[#4B32B8]" : "font-semibold text-[#17151F]")}>{p.title}</span>
                    <span className="block text-[12px] text-[#6B6680] truncate mt-0.5">{p.now}</span>
                  </span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Phones: the six sections as a list */}
        <div className={cn("md:hidden", open && "hidden")}>
          <div className={cn("overflow-hidden", CARD, "rounded-[20px]")}>
            {pages.map((p, i) => (
              <button key={p.id} type="button" onClick={() => go(p.id)} className="w-full flex items-center gap-3.5 pl-4 pr-3 min-h-[72px] text-left active:bg-[#F5F3FA]">
                <Tile icon={p.icon} color={p.color} size={36} />
                <span className={cn("flex-1 min-w-0 py-3.5 flex items-center gap-2 self-stretch", i > 0 && "border-t border-[#EEEBF4]")}>
                  <span className="flex-1 min-w-0">
                    <span className="block text-[16px] font-bold text-[#17151F]">{p.title}</span>
                    <span className="block text-[13px] text-[#6B6680] truncate mt-0.5">{p.now}</span>
                  </span>
                  <ChevronRight className="w-[18px] h-[18px] text-[#B5B0C4] flex-shrink-0" />
                </span>
              </button>
            ))}
          </div>
          <p className="px-1 mt-3 text-[13px] text-[#6B6680]">Every change saves by itself.</p>
        </div>

        {/* One section */}
        <div className={cn("min-w-0 w-full", !open && "hidden md:block")}>
          <div key={page} className="sp-pane-in">
            <PaneHeader icon={cur.icon} color={cur.color} title={cur.title} sub={cur.sub} onBack={() => setOpen(false)} />
            {body}
          </div>
        </div>
        <PhonePreview g={g} s={s} screen={screen} onScreen={setScreen} />
      </div>
    </SettingsCtx.Provider>
  );
}

/** The extra options of a setting, shown only while its switch is on: a tinted, indented block under the row. */
function Sub({ children }: { children: React.ReactNode }) {
  return <div className="sp-pane-in bg-[#F7F5FB] divide-y divide-[#E4E0EC] [&_.sp-set-row]:pl-7 sm:[&_.sp-set-row]:pl-9">{children}</div>;
}

const shortDay = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

type Ask = "hide" | "optional" | "required";
const ASK: { value: Ask; label: string }[] = [{ value: "hide", label: "Off" }, { value: "optional", label: "Optional" }, { value: "required", label: "Required" }];

/** Saves a dragged or typed value a moment after the last change. */
function useLater() {
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  return (fn: () => void, ms = 700) => { if (t.current) clearTimeout(t.current); t.current = setTimeout(fn, ms); };
}

/** A new 4-digit code that is not the other one. */
const freshCode = (other: string) => { let v = ""; do { v = String(Math.floor(1000 + Math.random() * 9000)); } while (v === other); return v; };

// ─── Start here ──────────────────────────────────────────────────────────────

type Preset = { id: string; title: string; text: string; changes: string; patch: (s: FaceSettings) => Partial<FaceSettings>; is: (s: FaceSettings) => boolean };
const FORM: Partial<FaceSettings> = { askName: "required", askPhone: "optional", askEmail: "optional", contactOne: true };
const PRESETS: Preset[] = [
  { id: "private", title: "Private wedding", text: "A code to get in. Each guest sees only their own photos.",
    changes: "A guests' code is set, guests see only their own photos, and they are asked who they are (they can skip).",
    patch: s => ({ pin: s.pin || freshCode(s.fullPin ?? ""), guestsSee: "own", register: "optional", ...FORM, downloads: true }),
    is: s => !!s.pin && s.guestsSee === "own" && s.register === "optional" },
  { id: "open", title: "Open event", text: "No code, no form. Everyone sees every photo.",
    changes: "The guests' code is turned off, nothing is asked, and guests see every photo.",
    patch: () => ({ pin: "", guestsSee: "all", register: "off", downloads: true, downloadAll: true }),
    is: s => !s.pin && s.guestsSee === "all" && (s.register ?? "off") === "off" },
  { id: "later", title: "Collect guests now, photos later", text: "Guests sign up at the event. They get their photos when you publish.",
    changes: "Guests must give their name and a WhatsApp number or email, and emails go by themselves when you publish. Keep the gallery unpublished until the photos are ready.",
    patch: () => ({ guestsSee: "own", register: "required", ...FORM, notifyEmail: true, notifyWhen: "auto" }),
    is: s => s.register === "required" && s.askEmail !== "hide" && s.notifyEmail !== false && (s.notifyWhen ?? "auto") === "auto" && !followOn(s) },
  { id: "grow", title: "Grow my studio", text: "Guests give a number, then see Follow and Book us.",
    changes: "Guests must give their name and WhatsApp number. The Follow, Book us and Share cards are turned on (add your pages and number in Grow your studio).",
    patch: s => ({ guestsSee: "own", register: "required", askName: "required", askPhone: "required", followWhen: (s.followWhen ?? "downloaded") === "off" ? "downloaded" : s.followWhen ?? "downloaded", bookButton: true, shareButton: true }),
    is: s => s.register === "required" && s.askPhone === "required" && (s.followWhen ?? "downloaded") !== "off" && s.bookButton !== false },
];

function StartSec({ g, s, save, go, onAct, onRemoved }: { g: FaceDetail; s: FaceSettings; save: Save; go: (id: PageId) => void; onAct: (a: "close" | "reopen") => void; onRemoved: () => void }) {
  const active = PRESETS.find(p => p.is(s))?.id;
  async function use(p: Preset) {
    if (!(await askConfirm({ title: `Use "${p.title}"?`, message: `${p.changes}\n\nYour other settings stay as they are, and you can change any of these after.`, confirmLabel: "Use this setup" }))) return;
    await save(p.patch(s));
    notify(`"${p.title}" is set`);
  }
  async function remove() {
    if (!(await askConfirm({ title: "Remove this gallery?", message: "Guests can't open the link any more and the face data is deleted. Your photos stay on Google Drive. Credits already used are not given back.", confirmLabel: "Remove gallery", danger: true }))) return;
    const r = await apiFetch(`${API}/face-search/${g.id}`, { method: "DELETE" }).catch(() => null);
    if (!r?.ok) return notify("Could not remove the gallery. Please try again.", { error: true });
    notify("Gallery removed"); onRemoved();
  }
  return (
    <>
      <section aria-label="Ready setups" className="mb-7">
        <h2 className="px-1 mb-2 text-[13px] font-bold text-[#4A4658]">Ready setups</h2>
        <div className="grid sm:grid-cols-2 gap-2.5">
          {PRESETS.map(p => {
            const on = active === p.id;
            return (
              <button key={p.id} type="button" aria-pressed={on} onClick={() => void use(p)}
                className={cn("sp-card text-left rounded-[18px] bg-white px-4 py-3.5 transition-all active:scale-[.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3FD0]/50",
                  on ? "ring-2 ring-[#7D5CEF] shadow-[0_8px_24px_-12px_rgba(125,92,239,.5)]" : "ring-1 ring-[#EEEBF4] hover:ring-[#CFC2F8]")}>
                <span className="flex items-center gap-2 text-[15px] font-bold text-[#17151F]">{p.title}
                  {on && <span className="ml-auto w-5 h-5 rounded-full bg-[#7D5CEF] text-white flex items-center justify-center flex-shrink-0"><Check className="w-3 h-3" strokeWidth={3.5} aria-hidden /><span className="sr-only">In use</span></span>}
                </span>
                <span className="block text-[13px] leading-snug text-[#6B6680] mt-0.5">{p.text}</span>
              </button>
            );
          })}
        </div>
        <p className="px-1 mt-2 text-xs text-[#6B6680]">A setup fills in the settings for you. You can change any of them after.</p>
      </section>

      <Journey g={g} s={s} go={go} />

      <Group title="Basics">
        <Row label="Name guests see">
          <TextField label="Name guests see" value={g.title} maxLength={150} onCommit={v => { if (v) void save({}, { title: v }); }} />
        </Row>
        <Row stack label="Short note" hint="One line under the name on the first screen.">
          <TextArea label="Short note" value={s.welcome} rows={2} maxLength={300} placeholder="Thank you for celebrating with us" onCommit={v => save({ welcome: v })} />
        </Row>
        <Row label="Last open day" hint={s.expiresAt ? `Closes by itself after ${shortDay(s.expiresAt)}. Nothing is deleted.` : "No end. Open until you close it."}>
          <div className="flex items-center gap-2 flex-wrap justify-end">
            <input type="date" aria-label="Last open day" value={s.expiresAt ?? ""} min={localDateStr()} onChange={e => save({ expiresAt: e.target.value })}
              className="h-10 px-4 rounded-full bg-[#F5F3FA] text-sm font-semibold text-[#17151F] focus:outline-none focus:ring-2 focus:ring-[#5B3FD0]/40" />
            {s.expiresAt && <button type="button" onClick={() => save({ expiresAt: "" })} className={cn(pill, "bg-[#F5F3FA] text-[#17151F]")}>No end</button>}
          </div>
        </Row>
      </Group>

      <Group title="Close or remove">
        <Row label={g.status === "closed" ? "This gallery is closed" : "Close this gallery"} hint="Guests can't open it. Nothing is deleted, and you can open it again.">
          <button type="button" onClick={() => onAct(g.status === "closed" ? "reopen" : "close")} className={cn(pill, "bg-[#F5F3FA] text-[#17151F]")}>{g.status === "closed" ? "Open again" : "Close"}</button>
        </Row>
        <Row label="Remove this gallery" hint="Can't be undone. The face data is deleted; photos stay on Drive.">
          <button type="button" onClick={remove} className={cn(pill, "bg-[#FDECEF] text-[#A82743]")}><Trash2 className="w-4 h-4" />Remove</button>
        </Row>
      </Group>
    </>
  );
}

/** What a guest goes through, step by step, read from the settings. A step that is off is greyed; each one opens its section. */
function Journey({ g, s, go }: { g: FaceDetail; s: FaceSettings; go: (id: PageId) => void }) {
  const draft = g.status === "draft";
  const asks = asksDetails(s);
  const form = [s.askName !== "hide" ? "name" : "", s.askPhone !== "hide" ? "WhatsApp" : "", s.askEmail !== "hide" ? "email" : ""].filter(Boolean).join(", ");
  const mail = asksContact(s) && s.askEmail !== "hide" && s.notifyEmail !== false;
  const cards = [followOn(s) ? "Follow" : "", bookOn(s) ? "Book us" : "", s.reviewUrl ? "Review" : ""].filter(Boolean).join(", ");
  const steps: { on: boolean; title: string; text: string; to: PageId }[] = [
    { on: true, title: "Scans the QR or opens the link", text: "Sees the name and your note", to: "start" },
    { on: !!s.pin, title: "Types the code", text: "4 digits, printed on the poster", to: "access" },
    { on: true, title: "Takes one selfie", text: "The picture itself is not kept", to: "photos" },
    { on: asks, title: "Says who they are", text: `${form}${s.register === "optional" && !draft ? " · can skip" : ""}`, to: "access" },
    draft
      ? { on: true, title: "Sees \"You are on the list\"", text: asks ? "No photos yet: the gallery is not published" : "Nothing is asked, so guests can't sign up before you publish", to: "access" }
      : { on: true, title: s.guestsSee === "all" ? "Gets every photo" : "Gets their own photos", text: !s.downloads ? "Can look, no download" : s.downloadAll === false ? "Can download one by one" : "Can download all at once", to: "photos" },
    { on: mail, title: draft ? "Gets an email when you publish" : "Gets an email for new photos", text: s.notifyWhen === "manual" ? "When you press the button in Guests" : "Sent by itself", to: "tell" },
    { on: !!cards, title: "Sees your cards", text: cards, to: "grow" },
  ];
  let n = 0;
  return (
    <section aria-label="What a guest goes through" className="mb-7">
      <h2 className="px-1 mb-2 text-[13px] font-bold text-[#4A4658]">What a guest goes through{draft ? " (before you publish)" : ""}</h2>
      <ol className={cn("sp-card overflow-hidden divide-y divide-[#EEEBF4]", CARD, "rounded-[20px]")}>
        {steps.map(x => (
          <li key={x.title}>
            <button type="button" onClick={() => go(x.to)} className="w-full min-h-[56px] px-4 sm:px-5 py-2.5 flex items-center gap-3 text-left hover:bg-[#FAF9FC] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#5B3FD0]/50">
              <span aria-hidden className={cn("w-7 h-7 rounded-full flex-shrink-0 flex items-center justify-center text-[12px] font-extrabold tabular-nums", x.on ? "bg-[#EEE8FD] text-[#4B32B8]" : "bg-[#F1EFF6] text-[#9C97AC]")}>{x.on ? ++n : "–"}</span>
              <span className={cn("min-w-0 flex-1", !x.on && "opacity-55")}>
                <span className="block text-[14px] font-semibold text-[#17151F]">{x.title}</span>
                <span className="block text-[12.5px] text-[#6B6680]">{x.on ? x.text : "Off"}</span>
              </span>
              <ChevronRight className="w-4 h-4 text-[#B5B0C4] flex-shrink-0" aria-hidden />
            </button>
          </li>
        ))}
      </ol>
      {draft && <p className="px-1 mt-2 text-xs text-[#6B6680] leading-relaxed">Taking photos now and sending them later? Print the Guests QR (Share tab) for the event and keep the gallery unpublished. When the edited photos are in, press Publish: every guest on the list gets their own photos.</p>}
    </section>
  );
}

// ─── Who can open it ─────────────────────────────────────────────────────────

function CodeRow({ label, off, on, value, other, onSave }: { label: string; off: string; on: string; value: string; other: string; onSave: (v: string) => void }) {
  const [code, setCode] = useState(value);
  const later = useLater();
  const live = code.length > 0;
  const same = code.length === 4 && code === other;
  return (
    <>
      <Row label={label} hint={!live ? off : same ? "This must be different from the other code." : code.length < 4 ? "Type all 4 digits." : on}>
        <Switch label={label} on={live} onChange={v => { const next = v ? freshCode(other) : ""; setCode(next); onSave(next); }} />
      </Row>
      {live && (
        <Sub>
          <Row label="4-digit code">
            <div className="flex items-center gap-2 flex-wrap justify-end">
              <input aria-label={`${label}, 4 digits`} inputMode="numeric" maxLength={4} value={code} aria-invalid={same}
                onChange={e => { const v = e.target.value.replace(/\D/g, "").slice(0, 4); setCode(v); if ((v.length === 4 && v !== other) || v === "") later(() => onSave(v), 400); }}
                className={cn("h-10 w-[112px] rounded-full bg-white text-center text-[16px] font-bold tabular-nums tracking-[0.35em] text-[#17151F] focus:outline-none focus:ring-2 focus:ring-[#5B3FD0]/40", same && "ring-2 ring-[#C2304F]/60")} />
              <button type="button" onClick={() => { const v = freshCode(other); setCode(v); onSave(v); }} className={cn(pill, "bg-white text-[#17151F]")}>New code</button>
            </div>
          </Row>
        </Sub>
      )}
    </>
  );
}

function AccessSec({ g, s, save }: { g: FaceDetail; s: FaceSettings; save: Save }) {
  const reg = s.register ?? "off";
  const phoneAsk: Ask = s.askPhone ?? "optional", mailAsk: Ask = s.askEmail ?? "optional", nameAsk: Ask = s.askName ?? "required";
  const oneOf = s.contactOne ?? true;
  return (
    <>
      <Group title="Codes">
        <CodeRow label="Guests' code" off="Off. Anyone with the link can take a selfie." on="Guests type it before the selfie. It can be printed on the poster."
          value={s.pin} other={s.fullPin ?? ""} onSave={v => void save({ pin: v })} />
        <CodeRow label="All-photos code" off="Off. For the couple and family: one code that opens every photo." on="Whoever types it sees every photo, not only their own."
          value={s.fullPin ?? ""} other={s.pin} onSave={v => void save({ fullPin: v })} />
      </Group>

      <Group title="Guest details">
        <Row label="Ask guests who they are" hint={reg === "off" ? "Off. Photos open right after the selfie, and nobody can be told about new photos." : "On. You see the answers in the Guests tab."}>
          <Switch label="Ask guests who they are" on={reg !== "off"} onChange={v => save({ register: v ? "optional" : "off" })} />
        </Row>
        {reg !== "off" && (
          <Sub>
            <Row label="Name"><Segmented<Ask> label="Name" value={nameAsk} onChange={v => save({ askName: v })} options={ASK} /></Row>
            <Row label="WhatsApp number"><Segmented<Ask> label="WhatsApp number" value={phoneAsk} onChange={v => save({ askPhone: v })} options={ASK} /></Row>
            <Row label="Email" hint={mailAsk === "hide" ? undefined : "Guests with an email get their photos by themselves."}><Segmented<Ask> label="Email" value={mailAsk} onChange={v => save({ askEmail: v })} options={ASK} /></Row>
            {phoneAsk === "optional" && mailAsk === "optional" && (
              <Row label="One of WhatsApp or Email is needed">
                <Switch label="One of WhatsApp or Email is needed" on={oneOf} onChange={v => save({ contactOne: v })} />
              </Row>
            )}
            <Row label="Guests can skip the form" hint={reg === "required" ? "Off. No photo opens until the form is filled in." : g.status === "draft" ? "On. Until you publish, the form can't be skipped: that is how guests sign up." : "On. The form comes after the selfie, with \"Not now\"."}>
              <Switch label="Guests can skip the form" on={reg === "optional"} onChange={v => save({ register: v ? "optional" : "required" })} />
            </Row>
          </Sub>
        )}
      </Group>
    </>
  );
}

// ─── Photos and downloads ────────────────────────────────────────────────────

const SIZES: { value: NonNullable<FaceSettings["downloadSize"]>; label: string; text: string }[] = [
  { value: "original", label: "Original", text: "The file exactly as you uploaded it." },
  { value: "medium", label: "Medium", text: "Same pixels, file about 30–60% smaller. No difference anyone can see." },
  { value: "small", label: "Small", text: "Same pixels, file about 40–70% smaller. Quickest on mobile data." },
];

function PhotosSec({ s, save }: { s: FaceSettings; save: Save }) {
  const size = s.downloadSize ?? "original";
  return (
    <>
      <Group title="What a guest sees">
        <Row label="Photos shown" hint={s.guestsSee === "all" ? "Their own photos first, then every other photo." : "Only the photos their face is in. Best for privacy."}>
          <Segmented<"own" | "all"> label="Photos shown" value={s.guestsSee} onChange={v => save({ guestsSee: v })} options={[{ value: "own", label: "Only their own" }, { value: "all", label: "All photos" }]} />
        </Row>
        <Row label="Highlights for everyone" hint="Photos you mark as Highlights: the couple, the stage, the venue.">
          <Switch label="Highlights for everyone" on={s.highlightsForAll} onChange={v => save({ highlightsForAll: v })} />
        </Row>
        <Row label="Face matching" hint={{ strict: "Fewest wrong photos. A guest may miss a few of their own.", balanced: "Best for most events.", loose: "Finds more photos. A similar face may slip in now and then." }[s.strictness]}>
          <Segmented<FaceSettings["strictness"]> label="Face matching" value={s.strictness} onChange={v => save({ strictness: v })}
            options={[{ value: "strict", label: "Strict" }, { value: "balanced", label: "Balanced" }, { value: "loose", label: "Loose" }]} />
        </Row>
      </Group>

      <Group title="Saving photos">
        <Row label={<span className="inline-flex items-center gap-2"><Download className="w-4 h-4 text-[#5B3FD0]" aria-hidden />Guests can download</span>} hint={s.downloads ? undefined : "Off. Guests can look at their photos but not save them."}>
          <Switch label="Guests can download" on={s.downloads} onChange={v => save({ downloads: v })} />
        </Row>
        {s.downloads && (
          <Sub>
            <Row label="File size" hint={s.watermark ? "With the watermark on, guests save a 2560 px copy with your mark." : SIZES.find(x => x.value === size)!.text}>
              <Segmented<NonNullable<FaceSettings["downloadSize"]>> label="File size" value={size} onChange={v => save({ downloadSize: v })} options={SIZES.map(({ value, label }) => ({ value, label }))} />
            </Row>
            <Row label="Download all at once" hint={s.downloadAll === false ? "Off. One photo at a time, from the opened photo." : undefined}>
              <Switch label="Download all at once" on={s.downloadAll !== false} onChange={v => save({ downloadAll: v })} />
            </Row>
          </Sub>
        )}
      </Group>

      <h2 className="px-1 mb-2 text-[13px] font-bold text-[#4A4658]">Watermark</h2>
      <MarkSec s={s} save={save} />
    </>
  );
}

// ─── Telling guests ──────────────────────────────────────────────────────────

/** Fills the blanks of a message with sample values, to show what a guest will read. */
function sampleMessage(t: string, event: string, studio: string) {
  const body = (t.trim() || DEFAULT_GUEST_MESSAGE).replace(/\{name\}/gi, "Guest").replace(/\{event\}/gi, event).replace(/\{studio\}/gi, studio).replace(/\{count\}/gi, "12 photos");
  const link = "app.stupanel.com/f/…";
  return /\{link\}/i.test(t.trim() || DEFAULT_GUEST_MESSAGE) ? body.replace(/\{link\}/gi, link) : `${body}\n${link}`;
}

const GAPS = [{ value: "0", label: "As they come" }, { value: "15", label: "15 min" }, { value: "30", label: "30 min" }, { value: "60", label: "1 hour" }];

function TellSec({ g, s, save, toAccess }: { g: FaceDetail; s: FaceSettings; save: Save; toAccess: () => void }) {
  const [msg, setMsg] = useState(s.message ?? "");
  const [edit, setEdit] = useState(!!s.message);
  const box = useRef<HTMLTextAreaElement>(null);
  const later = useLater();
  const set = (v: string) => { setMsg(v); later(() => save({ message: v })); };
  const gap = String(s.liveNotifyMin ?? 30);
  /** Put a blank where the cursor is. */
  const add = (word: string) => {
    const el = box.current; const base = msg || DEFAULT_GUEST_MESSAGE;
    const pos = msg && el ? el.selectionStart : base.length; const next = `${base.slice(0, pos)}${word}${base.slice(pos)}`.slice(0, 400);
    set(next); requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(pos + word.length, pos + word.length); });
  };
  return (
    <>
      {!asksContact(s) && (
        <div className="mb-7 rounded-[20px] bg-[#FFF3E0] px-4 sm:px-5 py-4 text-[14px] text-[#6B4100] flex flex-col sm:flex-row sm:items-center gap-3">
          <p className="flex-1"><b>There is nobody to send to yet.</b> Guests are not asked for a number or an email.</p>
          <button type="button" onClick={toAccess} className={cn(pill, "bg-[#17151F] text-white")}>Ask for details</button>
        </div>
      )}

      <Group title="Email">
        <Row label="Email guests their photos" hint={s.notifyEmail === false ? "Off. No guest is emailed." : "The email has a button that opens the guest's own photos, with no selfie and no code."}>
          <Switch label="Email guests their photos" on={s.notifyEmail !== false} onChange={v => save({ notifyEmail: v })} />
        </Row>
        {s.notifyEmail !== false && (
          <Sub>
            <Row label="Send" hint={s.notifyWhen === "manual" ? "Only when you press \"Check for new photos\" in Guests." : "When you publish, and again when new photos of a guest are added."}>
              <Segmented<"auto" | "manual"> label="When the emails go" value={s.notifyWhen ?? "auto"} onChange={v => save({ notifyWhen: v })} options={[{ value: "auto", label: "By itself" }, { value: "manual", label: "When I press" }]} />
            </Row>
            {(s.notifyWhen ?? "auto") === "auto" && (
              <Row stack label="While photos keep coming, at most one email every">
                <Segmented<string> label="Email spacing" value={GAPS.some(x => x.value === gap) ? gap : "30"} onChange={v => save({ liveNotifyMin: Number(v) })} options={GAPS} />
              </Row>
            )}
          </Sub>
        )}
      </Group>

      <Group title="WhatsApp" note="WhatsApp messages that go by themselves will come later as a paid extra.">
        <Row label="You send it from the Guests tab" hint="Press Send for a guest: your WhatsApp opens with the message and their own link already written.">
          <button type="button" aria-expanded={edit} onClick={() => setEdit(v => !v)} className={cn(pill, "bg-[#F5F3FA] text-[#17151F]")}>{edit ? "Hide the message" : "Edit the message"}</button>
        </Row>
        {edit && (
          <Sub>
            <div className="px-4 sm:px-5 py-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,260px)] items-start">
              <div>
                <textarea ref={box} aria-label="Message" rows={4} maxLength={400} placeholder={DEFAULT_GUEST_MESSAGE} value={msg} onChange={e => set(e.target.value)}
                  className="w-full px-4 py-3 rounded-[16px] bg-white text-sm text-[#17151F] placeholder:text-[#9893A8] leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#5B3FD0]/40 resize-y min-h-[112px]" />
                <div className="flex flex-wrap items-center gap-1.5 mt-2">
                  <span className="text-xs font-semibold text-[#6B6680] mr-1">Add a blank:</span>
                  {[["{name}", "Guest's name"], ["{event}", "Event"], ["{count}", "Number of photos"], ["{studio}", "Your studio"], ["{link}", "Their link"]].map(([w, label]) => (
                    <button key={w} type="button" onClick={() => add(w)} className="h-8 px-3 rounded-full bg-white hover:bg-[#EEE8FD] text-xs font-bold text-[#17151F]">{label}</button>
                  ))}
                </div>
                <div className="flex items-center justify-between mt-2">
                  <p className="text-xs text-[#6B6680] tabular-nums">{msg.length}/400</p>
                  {msg && <button type="button" onClick={() => { setMsg(""); void save({ message: "" }); }} className="text-xs font-bold text-[#5B3FD0] hover:underline">Use the usual message</button>}
                </div>
              </div>
              <div aria-label="What the guest reads" className="rounded-[18px] bg-[#EDE8E1] p-3">
                <p className="text-[12px] font-semibold text-[#6B6680] text-center mb-2">What the guest reads</p>
                <p className="rounded-[14px] rounded-tr-[5px] bg-[#DCF7C5] px-3.5 py-2.5 text-[13.5px] leading-relaxed text-[#17151F] whitespace-pre-wrap [overflow-wrap:anywhere] shadow-[0_1px_1px_rgba(0,0,0,.08)]">{sampleMessage(msg, g.title, "your studio")}</p>
              </div>
            </div>
          </Sub>
        )}
      </Group>
    </>
  );
}

// ─── Grow your studio ────────────────────────────────────────────────────────

type FollowWhen = NonNullable<FaceSettings["followWhen"]>;
const MOMENTS: { value: Exclude<FollowWhen, "off">; label: string; text: string }[] = [
  { value: "downloaded", label: "After a download (best)", text: "The guest has their photo, then the card asks. The most follows, no annoyance." },
  { value: "results", label: "When the photos appear", text: "The card slides up a moment after the guest sees their photos." },
  { value: "open", label: "When a photo is opened", text: "The card comes up over the first photo the guest opens." },
  { value: "download", label: "When Download is pressed", text: "The card comes first; the photo saves from the card's button." },
  { value: "before", label: "Before the photos", text: "A whole screen before the photos open. Some guests find it annoying." },
];
const BOOK_MOMENTS: { value: NonNullable<FaceSettings["bookWhen"]>; label: string; text: string }[] = [
  { value: "end", label: "At the end of the photos", text: "A card after the last photo. Never in the way." },
  { value: "afterFollow", label: "After the follow card", text: "Slides up right after the follow card is closed." },
  { value: "downloaded", label: "After a download", text: "Slides up once the guest has saved a photo." },
  { value: "results", label: "When the photos appear", text: "Slides up a moment after the guest sees their photos." },
];

/** A saved WhatsApp number as people write it: "8801712…" → "01712…", other countries with "+". */
const localNumber = (v: string) => (v.startsWith("880") ? `0${v.slice(3)}` : /^\d{8,15}$/.test(v) && !v.startsWith("0") ? `+${v}` : v);

type Grow = { follow: number; instagram: number; facebook: number; share: number; book: number; review: number };

/** What guests did for the studio in this gallery: people, each counted once. */
function GrowNumbers({ id }: { id: string }) {
  const [n, setN] = useState<Grow | null>(null);
  useEffect(() => {
    let on = true;
    apiFetch(`${API}/face-search/${id}/grow`).then(r => (r.ok ? r.json() : null)).then(d => { if (on) setN(d); }).catch(() => undefined);
    return () => { on = false; };
  }, [id]);
  const tiles: { label: string; value: number | undefined }[] = [
    { label: "Followed", value: n?.follow }, { label: "Shared a photo", value: n?.share }, { label: "Asked to book", value: n?.book }, { label: "Opened reviews", value: n?.review },
  ];
  return (
    <section aria-label="What guests did" className="mb-7">
      <h2 className="px-1 mb-2 text-[13px] font-bold text-[#4A4658]">What guests did so far</h2>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {tiles.map(t => (
          <div key={t.label} className="sp-card rounded-[18px] bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(23,21,31,.04),0_10px_26px_-18px_rgba(40,28,96,.2)]">
            <p className="text-[24px] font-extrabold tabular-nums text-[#17151F] leading-none">{n ? t.value : "–"}</p>
            <p className="text-[12.5px] font-semibold text-[#4A4658] mt-1.5">{t.label}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function GrowSec({ g, s, save, onScreen }: { g: FaceDetail; s: FaceSettings; save: Save; onScreen: (x: Screen) => void }) {
  const when: FollowWhen = s.followWhen ?? "downloaded";
  const follow = when !== "off";
  const pages = !!(s.followFacebook || s.followInstagram);
  const holds = when === "before" || when === "download";
  const book = s.bookButton !== false;
  const bookWhen = s.bookWhen ?? "end";
  const [words, setWords] = useState(!!(s.followTitle || s.followText));
  const handle = (() => { try { return s.followInstagram ? new URL(s.followInstagram).pathname.split("/").filter(Boolean)[0] ?? "" : ""; } catch { return ""; } })();
  const again = s.followAgain !== false;
  return (
    <>
      <GrowNumbers id={g.id} />

      <Group title="Cards guests see">
        {/* Follow */}
        <Row label="Follow us" hint={!follow ? "Off." : pages ? MOMENTS.find(m => m.value === when)?.text : "Add your Instagram or Facebook page to show it."}>
          <Switch label="Follow us" on={follow} onChange={v => { void save({ followWhen: v ? "downloaded" : "off" }); onScreen("follow"); }} />
        </Row>
        {follow && (
          <Sub>
            <Row label="Instagram"><TextField label="Instagram" value={s.followInstagram ?? ""} maxLength={200} placeholder="instagram.com/yourstudio" onCommit={v => { void save({ followInstagram: v }); onScreen("follow"); }} /></Row>
            <Row label="Facebook page"><TextField label="Facebook page" value={s.followFacebook ?? ""} maxLength={200} placeholder="facebook.com/yourstudio" onCommit={v => { void save({ followFacebook: v }); onScreen("follow"); }} /></Row>
            <Row label="Show it">
              <PillSelect label="When the follow card shows" value={when} onChange={v => { void save({ followWhen: v as FollowWhen }); onScreen("follow"); }} options={MOMENTS.map(({ value, label }) => ({ value, label }))} />
            </Row>
            {holds && (
              <Row label="Guests can skip" hint={s.followSkip === false ? (when === "before" ? "Off. The photos open only after a page was opened." : "Off. The download goes on only after a page was opened.") : undefined}>
                <Switch label="Guests can skip" on={s.followSkip !== false} onChange={v => { void save({ followSkip: v }); onScreen("follow"); }} />
              </Row>
            )}
            <Row label="The words on the card" hint={words ? "Leave empty for the usual words." : undefined}>
              <button type="button" aria-expanded={words} onClick={() => setWords(v => !v)} className={cn(pill, "bg-white text-[#17151F]")}>{words ? "Hide" : "Change"}</button>
            </Row>
            {words && <>
              <Row stack label="Title"><TextField label="Card title" value={s.followTitle ?? ""} maxLength={80} placeholder="Enjoying your photos?" onCommit={v => { void save({ followTitle: v }); onScreen("follow"); }} /></Row>
              <Row stack label="Text"><TextArea label="Card text" value={s.followText ?? ""} rows={2} maxLength={200} placeholder="Follow us to see more of our work." onCommit={v => { void save({ followText: v }); onScreen("follow"); }} /></Row>
            </>}
          </Sub>
        )}

        {/* Book us */}
        <Row label="Book us" hint={!book ? "Off." : s.bookWhatsApp ? "The guest's WhatsApp opens with the message ready; they only press Send." : "Add your WhatsApp number to show it."}>
          <Switch label="Book us" on={book} onChange={v => { void save({ bookButton: v }); onScreen("book"); }} />
        </Row>
        {book && (
          <Sub>
            <Row label="WhatsApp number"><TextField label="Booking WhatsApp number" value={localNumber(s.bookWhatsApp ?? "")} maxLength={20} placeholder="01XXXXXXXXX" onCommit={v => { void save({ bookWhatsApp: v }); onScreen("book"); }} /></Row>
            <Row stack label="Message" hint={<>Leave empty for the usual one. You can use {"{studio}"} and {"{event}"}.</>}>
              <TextArea label="Booking message" value={s.bookText ?? ""} rows={2} maxLength={300} placeholder="Hi {studio}, I saw my photos from {event}. I would like to book you for my event." onCommit={v => { void save({ bookText: v }); onScreen("book"); }} />
            </Row>
            <Row label="Show it" hint={BOOK_MOMENTS.find(m => m.value === bookWhen)?.text}>
              <PillSelect label="When the Book us card shows" value={bookWhen} onChange={v => { void save({ bookWhen: v as NonNullable<FaceSettings["bookWhen"]> }); onScreen("book"); }} options={BOOK_MOMENTS.map(({ value, label }) => ({ value, label }))} />
            </Row>
            {bookWhen !== "end" && (
              <Row label="Also keep it after the photos">
                <Switch label="Also keep it after the photos" on={s.bookKeepCard !== false} onChange={v => { void save({ bookKeepCard: v }); onScreen("book"); }} />
              </Row>
            )}
          </Sub>
        )}

        {/* Review */}
        <Row label="Leave a review" hint={s.reviewUrl ? "Shown with the Book us card." : "Paste your Google or Facebook review link to show it."}>
          <TextField label="Review link" value={s.reviewUrl ?? ""} maxLength={300} placeholder="g.page/r/…/review" onCommit={v => { void save({ reviewUrl: v }); onScreen("book"); }} />
        </Row>

        {/* Share */}
        <Row label="Share with your tag" hint={s.shareButton === false ? "Off." : "A Share button in the opened photo (phones and tablets). The caption is copied for the guest to paste."}>
          <Switch label="Share with your tag" on={s.shareButton !== false} onChange={v => save({ shareButton: v })} />
        </Row>
        {s.shareButton !== false && (
          <Sub>
            <Row stack label="Caption" hint={<>Leave empty for &quot;📸 Photo by {handle ? `@${handle}` : "your studio name"}&quot;. You can use {"{handle}"}, {"{studio}"} and {"{event}"}.</>}>
              <TextField label="Share caption" value={s.shareCaption ?? ""} maxLength={200} placeholder={`📸 Photo by ${handle ? `@${handle}` : "{studio}"}`} onCommit={v => save({ shareCaption: v })} />
            </Row>
          </Sub>
        )}
      </Group>

      {(follow || book) && (
        <Group title="One rule for every card">
          <Row label="Ask again on a later visit" hint={again ? "On. A guest who pressed Not now is asked once more when they come back." : "Off. Not now means not again on that phone."}>
            <Switch label="Ask again on a later visit" on={again} onChange={v => save({ followAgain: v, bookAgain: v })} />
          </Row>
        </Group>
      )}
    </>
  );
}

// ─── Watermark ───────────────────────────────────────────────────────────────

const SPOTS: { x: number; y: number; label: string }[] = [
  { x: 3, y: 3, label: "Top left" }, { x: 50, y: 3, label: "Top centre" }, { x: 97, y: 3, label: "Top right" },
  { x: 3, y: 50, label: "Middle left" }, { x: 50, y: 50, label: "Centre" }, { x: 97, y: 50, label: "Middle right" },
  { x: 3, y: 97, label: "Bottom left" }, { x: 50, y: 97, label: "Bottom centre" }, { x: 97, y: 97, label: "Bottom right" },
];
/** Where the old nine-place setting sits, as the two numbers used now. */
const fromPos = (p?: string) => ({ x: p?.[1] === "l" ? 3 : p?.[1] === "c" ? 50 : 97, y: p?.[0] === "t" ? 3 : p?.[0] === "c" ? 50 : 97 });

/**
 * The logo as guests will get it: the empty space around it cut off (the server does the same).
 * `ar` is width / height. If the picture can't be read here, the logo is shown as it is.
 */
function useTightLogo(url: string) {
  const [out, setOut] = useState<{ url: string; src: string; ar: number } | null>(null);
  useEffect(() => {
    if (!url) return;
    let on = true;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (!on) return;
      let src = url, ar = img.naturalWidth / Math.max(1, img.naturalHeight);
      try {
        const scale = Math.min(1, 800 / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.max(1, Math.round(img.naturalWidth * scale)), h = Math.max(1, Math.round(img.naturalHeight * scale));
        const c = document.createElement("canvas"); c.width = w; c.height = h;
        const x = c.getContext("2d", { willReadFrequently: true });
        if (x) {
          x.drawImage(img, 0, 0, w, h);
          const d = x.getImageData(0, 0, w, h).data;
          let l = w, t = h, r = -1, b = -1;
          for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) if (d[(yy * w + xx) * 4 + 3] > 12) { if (xx < l) l = xx; if (xx > r) r = xx; if (yy < t) t = yy; if (yy > b) b = yy; }
          if (r >= l && b >= t && (r - l + 1 < w || b - t + 1 < h)) {
            const k = document.createElement("canvas"); k.width = r - l + 1; k.height = b - t + 1;
            k.getContext("2d")?.drawImage(c, l, t, k.width, k.height, 0, 0, k.width, k.height);
            src = k.toDataURL("image/png"); ar = k.width / k.height;
          }
        }
      } catch { /* the storage did not allow reading the pixels: show it as it is */ }
      setOut({ url, src, ar });
    };
    img.onerror = () => { if (on) setOut({ url, src: url, ar: 3 }); };
    img.src = url;
    return () => { on = false; };
  }, [url]);
  return out && out.url === url ? out : null;
}

/** A number with a slider, − / + for one step, and a box to type in. */
function Dial({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  const set = (v: number) => onChange(Math.min(max, Math.max(min, Math.round(v))));
  const btn = "w-10 h-10 rounded-full bg-[#F5F3FA] text-[#17151F] flex items-center justify-center flex-shrink-0 disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3FD0]/50";
  return (
    <div className="flex items-center gap-2">
      <button type="button" className={btn} aria-label={`${label}: less`} disabled={value <= min} onClick={() => set(value - 1)}><Minus className="w-4 h-4" /></button>
      <input type="range" aria-label={label} min={min} max={max} value={value} onChange={e => set(Number(e.target.value))} className="flex-1 min-w-0 h-10 accent-[#7D5CEF]" />
      <button type="button" className={btn} aria-label={`${label}: more`} disabled={value >= max} onClick={() => set(value + 1)}><Plus className="w-4 h-4" /></button>
      <span className="relative flex-shrink-0">
        <input type="number" aria-label={`${label} as a number`} min={min} max={max} value={value} onChange={e => { if (e.target.value !== "") set(Number(e.target.value)); }}
          className="w-[78px] h-10 rounded-full bg-[#F5F3FA] pl-3 pr-8 text-right text-sm font-bold tabular-nums text-[#17151F] focus:outline-none focus:ring-2 focus:ring-[#5B3FD0]/40 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none" />
        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#6B6680] pointer-events-none">%</span>
      </span>
    </div>
  );
}

type Backdrop = "mixed" | "dark" | "light";
/**
 * A sample picture for the preview: no people, no real photo. "Mixed" runs from dark to bright with soft shapes,
 * so a white logo, a black logo and a coloured one can all be judged on it.
 */
function Sample({ kind }: { kind: Backdrop }) {
  if (kind === "dark") return <span aria-hidden className="absolute inset-0 bg-[linear-gradient(160deg,#3B3350_0%,#17151F_100%)]" />;
  if (kind === "light") return <span aria-hidden className="absolute inset-0 bg-[linear-gradient(160deg,#FFFFFF_0%,#E9E5F1_100%)]" />;
  return (
    <svg aria-hidden viewBox="0 0 300 300" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full">
      <defs>
        <linearGradient id="fs-sky" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#F6E7D4" /><stop offset=".45" stopColor="#C9B6DC" /><stop offset="1" stopColor="#2B2540" /></linearGradient>
      </defs>
      <rect width="300" height="300" fill="url(#fs-sky)" />
      <circle cx="78" cy="84" r="34" fill="#FFF6E6" opacity=".9" />
      <path d="M0 210 Q60 150 130 196 T300 170 V300 H0Z" fill="#6C5A8E" opacity=".75" />
      <path d="M0 250 Q90 200 170 240 T300 222 V300 H0Z" fill="#241F36" />
    </svg>
  );
}

function MarkSec({ s, save }: { s: FaceSettings; save: Save }) {
  async function turn(on: boolean) {
    if (!on) return save({ watermark: false });
    const ok = await askConfirm({
      title: "Turn on the watermark?",
      message: "What changes for guests:\n• Photos open a little slower, because each one passes through StuPanel to get the watermark.\n• They get a copy up to 2560 px wide, not your original file.\n• Your logo or text is put on every photo, where and how big you choose.\n\nOur advice: keep this off and export your photos with your own watermark from Lightroom or Photoshop. Guests then get them fast and in full quality.",
      confirmLabel: "Turn on anyway",
    });
    if (ok) await save({ watermark: true });
  }
  return (
    <>
      <Group note="Off is best: export your photos with your own watermark, and guests get them fast and sharp.">
        <Row label="Watermark on guest photos" hint="Your logo or name is put on every photo a guest sees or saves.">
          <Switch label="Watermark on guest photos" on={!!s.watermark} onChange={turn} />
        </Row>
      </Group>
      {s.watermark && <MarkEditor s={s} save={save} />}
    </>
  );
}

/** The watermark's own fields (Face Search and Photo Selection share this editor). */
export type MarkFields = Pick<FaceSettings, "watermarkText" | "watermarkKind" | "watermarkLogo" | "watermarkPos" | "watermarkSize" | "watermarkOpacity" | "watermarkX" | "watermarkY">;

export function MarkEditor({ s, save }: { s: MarkFields; save: (patch: Partial<MarkFields>) => Promise<unknown> | void }) {
  const start = s.watermarkX != null && s.watermarkY != null ? { x: s.watermarkX, y: s.watermarkY } : fromPos(s.watermarkPos);
  const [kind, setKind] = useState<"text" | "logo">(s.watermarkKind ?? "text");
  const [logo, setLogo] = useState(s.watermarkLogo ?? "");
  const [at, setAt] = useState(start);
  const [size, setSize] = useState(s.watermarkSize ?? 18);
  const [opacity, setOpacity] = useState(s.watermarkOpacity ?? 100);
  const [back, setBack] = useState<Backdrop>("mixed");
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const later = useLater();

  const place = (x: number, y: number, now = false) => {
    const p = { x: Math.min(100, Math.max(0, Math.round(x))), y: Math.min(100, Math.max(0, Math.round(y))) };
    setAt(p);
    if (now) void save({ watermarkX: p.x, watermarkY: p.y }); else later(() => save({ watermarkX: p.x, watermarkY: p.y }), 500);
  };

  async function upload(f: File | undefined) {
    if (!f) return;
    if (!/^image\/(png|webp)$/.test(f.type)) return notify("Use a PNG or WebP logo with a see-through background.", { error: true });
    if (f.size > 2 * 1024 * 1024) return notify("This file is larger than 2 MB. Please use a smaller logo.", { error: true });
    setBusy(true);
    const form = new FormData(); form.append("file", f);
    const r = await apiFetch(`${API}/face-search/watermark-logo`, { method: "POST", body: form }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r?.ok || !d.url) return notify(errText(d, "Could not upload the logo. Please try again."), { error: true });
    setLogo(d.url); setKind("logo");
    void save({ watermarkLogo: d.url, watermarkKind: "logo" });
    if (d.hasAlpha === false) notify("This logo has a solid background. A PNG with a see-through background looks better.");
  }

  const tight = useTightLogo(logo);
  const useLogo = kind === "logo" && !!logo;
  const text = (s.watermarkText ?? "").trim() || "Your studio name";
  const frame = { at, size, opacity, back, useLogo, logo: tight?.src ?? logo, ar: tight?.ar ?? null, text, place };

  return (
    <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_300px] xl:gap-6 xl:items-start">
      {/* The preview: one wide photo and one tall photo, so the mark is judged on both */}
      <section aria-label="Preview" className="mb-7 xl:order-2 xl:sticky xl:top-[68px]">
        <div className="px-1 mb-2 flex items-center justify-between gap-2">
          <h2 className="text-[13px] font-bold text-[#4A4658]">Preview</h2>
          <Segmented<Backdrop> label="Preview background" value={back} onChange={setBack} options={[{ value: "mixed", label: "Mixed" }, { value: "dark", label: "Dark" }, { value: "light", label: "Light" }]} />
        </div>
        <div className={cn("p-3 flex xl:flex-col items-end xl:items-center justify-center gap-3", CARD, "rounded-[20px]")}>
          <Frame {...frame} ratio={3 / 2} label="Wide photo" className="w-[58%] xl:w-full max-w-[300px]" />
          <Frame {...frame} ratio={2 / 3} label="Tall photo" className="w-[26%] xl:w-[150px] max-w-[150px]" />
        </div>
        <p className="px-1 mt-2 text-xs text-[#6B6680] leading-relaxed">Sample pictures, not your photos. Drag the mark on either one to move it; both show the same place.</p>
      </section>

      <div className="min-w-0 xl:order-1">
        <Group title="The mark">
          <Row label="Use">
            <Segmented<"logo" | "text"> label="Watermark kind" value={kind} onChange={v => { setKind(v); void save({ watermarkKind: v }); }} options={[{ value: "logo", label: "My logo" }, { value: "text", label: "Text" }]} />
          </Row>
          {kind === "logo" ? (
            <Row stack label="Logo" hint={logo ? "PNG or WebP with a see-through background, up to 2 MB." : "Upload a PNG or WebP with a see-through background (up to 2 MB). Until then the text is used."}>
              <div className="flex items-center gap-2">
                <span className="w-[72px] h-10 rounded-[12px] flex items-center justify-center overflow-hidden flex-shrink-0 bg-[repeating-conic-gradient(#8A8599_0_25%,#A29DB3_0_50%)] bg-[length:12px_12px]">
                  {logo
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={tight?.src ?? logo} alt="Your watermark logo" className="max-w-full max-h-full object-contain p-1" />
                    : <ImageUp className="w-4 h-4 text-white" />}
                </span>
                <button type="button" onClick={() => file.current?.click()} disabled={busy} className={cn(pill, "bg-[#7D5CEF] text-white disabled:opacity-60")}>
                  {busy && <Loader2 className="w-4 h-4 animate-spin" />}{logo ? "Change" : "Upload"}
                </button>
                {logo && <button type="button" aria-label="Remove logo" onClick={() => { setLogo(""); setKind("text"); void save({ watermarkLogo: "", watermarkKind: "text" }); }} className="w-10 h-10 rounded-full bg-[#F5F3FA] text-[#A82743] flex items-center justify-center flex-shrink-0"><Trash2 className="w-4 h-4" /></button>}
                <input ref={file} type="file" accept="image/png,image/webp" className="hidden" onChange={e => { void upload(e.target.files?.[0]); e.target.value = ""; }} />
              </div>
            </Row>
          ) : (
            <Row label="Text" hint="Leave it empty to use your studio name.">
              <TextField label="Watermark text" value={s.watermarkText ?? ""} maxLength={40} placeholder="Your studio name" onCommit={v => save({ watermarkText: v })} />
            </Row>
          )}
        </Group>

        <Group title="Size and strength" note={useLogo && tight && size > 40 * tight.ar ? "This logo is tall, so on a wide photo it stops growing at 60% of the photo's height." : undefined}>
          <Row stack label="Size" hint="The mark's width as a share of the photo's width.">
            <Dial label="Size" value={size} min={3} max={80} onChange={v => { setSize(v); later(() => save({ watermarkSize: v }), 500); }} />
          </Row>
          <Row stack label="Strength" hint="100 is solid. Lower lets the photo show through.">
            <Dial label="Strength" value={opacity} min={5} max={100} onChange={v => { setOpacity(v); later(() => save({ watermarkOpacity: v }), 500); }} />
          </Row>
        </Group>

        <Group title="Place" note="Pick a corner, fine-tune with the two sliders, or drag the mark on the preview.">
          <Row stack label="Where it sits">
            <div className="flex gap-4 items-center flex-wrap">
              <div role="group" aria-label="Quick places" className="grid grid-cols-3 gap-1 w-[120px] p-1 rounded-[14px] bg-[#F5F3FA] flex-shrink-0">
                {SPOTS.map(p => {
                  const on = at.x === p.x && at.y === p.y;
                  return (
                    <button key={p.label} type="button" aria-pressed={on} aria-label={p.label} title={p.label} onClick={() => place(p.x, p.y, true)}
                      className={cn("h-9 rounded-[10px] flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3FD0]/50", on ? "bg-[#7D5CEF]" : "bg-white hover:bg-[#EEE8FD]")}>
                      <span className={cn("w-2 h-2 rounded-full", on ? "bg-white" : "bg-[#C9C2DA]")} />
                    </button>
                  );
                })}
              </div>
              <div className="flex-1 min-w-[200px] space-y-1">
                {([["x", "Across"], ["y", "Down"]] as const).map(([k, label]) => (
                  <label key={k} className="flex items-center gap-2 text-xs font-semibold text-[#6B6680]">
                    <span className="w-12">{label}</span>
                    <input type="range" min={0} max={100} value={at[k]} aria-label={`${label} (0 to 100)`} onChange={e => place(k === "x" ? Number(e.target.value) : at.x, k === "y" ? Number(e.target.value) : at.y)} className="flex-1 min-w-0 h-9 accent-[#7D5CEF]" />
                    <span className="w-8 text-right tabular-nums text-[#17151F]">{at[k]}</span>
                  </label>
                ))}
              </div>
            </div>
          </Row>
        </Group>
      </div>
    </div>
  );
}

/** One sample photo with the mark on it. The mark can be dragged, or moved with the arrow keys. */
function Frame({ ratio, label, className, at, size, opacity, back, useLogo, logo, ar, text, place }: {
  ratio: number; label: string; className?: string; at: { x: number; y: number }; size: number; opacity: number; back: Backdrop;
  useLogo: boolean; logo: string; ar: number | null; text: string; place: (x: number, y: number, now?: boolean) => void;
}) {
  const [drag, setDrag] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLElement>(null);
  /** The pointer is where the middle of the mark should be. */
  function follow(e: React.PointerEvent) {
    const b = box.current?.getBoundingClientRect(), m = mark.current?.getBoundingClientRect();
    if (!b || !m) return;
    const free = { w: Math.max(1, b.width - m.width), h: Math.max(1, b.height - m.height) };
    place(((e.clientX - b.left - m.width / 2) / free.w) * 100, ((e.clientY - b.top - m.height / 2) / free.h) * 100);
  }
  // Same sums as the server: the width is a share of the photo's width, and a logo is never taller than 60% of the photo.
  const maxH = 60 / ratio; // in % of the frame's width
  const logoW = ar ? Math.min(size, maxH * ar) : size;
  // left: X% with translate(-X%) puts the mark's left edge at X% of the free space, the same way the server places it.
  const pos: React.CSSProperties = { position: "absolute", left: `${at.x}%`, top: `${at.y}%`, transform: `translate(-${at.x}%, -${at.y}%)`, opacity: opacity / 100 };
  return (
    <figure className={cn("min-w-0", className)}>
      <div ref={box} tabIndex={0} role="application" aria-label={`${label}. Watermark position: ${at.x}% across, ${at.y}% down. Use the arrow keys to move it.`}
        onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); setDrag(true); follow(e); }}
        onPointerMove={e => { if (drag) follow(e); }}
        onPointerUp={() => setDrag(false)} onPointerCancel={() => setDrag(false)}
        onKeyDown={e => { const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (k) { e.preventDefault(); const n = e.shiftKey ? 10 : 1; place(at.x + k[0] * n, at.y + k[1] * n); } }}
        className={cn("relative w-full rounded-[12px] overflow-hidden touch-none select-none ring-1 ring-black/5 focus:outline-none focus-visible:ring-4 focus-visible:ring-[#7D5CEF]/50", drag ? "cursor-grabbing" : "cursor-grab")}
        style={{ aspectRatio: String(ratio), containerType: "inline-size" }}>
        <Sample kind={back} />
        {useLogo
          // eslint-disable-next-line @next/next/no-img-element
          ? <img ref={mark as React.RefObject<HTMLImageElement>} src={logo} alt="" draggable={false} className="block pointer-events-none" style={{ ...pos, width: `${logoW}cqw`, height: ar ? `${logoW / ar}cqw` : "auto", maxHeight: `${maxH}cqw`, objectFit: "contain" }} />
          : <span ref={mark as React.RefObject<HTMLSpanElement>} className="font-bold text-white whitespace-nowrap leading-none pointer-events-none" style={{ ...pos, fontSize: `${(size * 0.1267).toFixed(2)}cqw`, textShadow: "0 0 .25cqw rgba(0,0,0,.7)" }}>{text}</span>}
        {drag && <span aria-hidden className="absolute inset-0 pointer-events-none" style={{ backgroundImage: "linear-gradient(rgba(255,255,255,.35) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.35) 1px, transparent 1px)", backgroundSize: "33.333% 33.333%" }} />}
      </div>
      <figcaption className="mt-1.5 text-[11.5px] font-semibold text-[#6B6680] text-center">{label}</figcaption>
    </figure>
  );
}

// ─── Photos coming in: StuPanel Live ─────────────────────────────────────────

type TeamPerson = { id: string; firstName?: string | null; lastName?: string | null; role?: string; isActive?: boolean; memberType?: string };

function LiveSec({ s, save }: { s: FaceSettings; save: Save }) {
  const who = s.liveWho ?? "team";
  const [team, setTeam] = useState<TeamPerson[] | null>(null);
  useEffect(() => {
    if (who !== "chosen" || team) return;
    apiFetch(`${API}/team`).then(r => (r.ok ? r.json() : [])).then(d => setTeam(Array.isArray(d) ? d.filter((x: TeamPerson) => x.role === "staff" && x.isActive !== false && x.memberType !== "freelancer") : [])).catch(() => setTeam([]));
  }, [who, team]);
  const chosen = new Set(s.liveMembers ?? []);
  return (
    <Group title="StuPanel Live app" note="Photos go up from the phone while you shoot. Each photo costs 1 credit. You and your managers can always send.">
      <Row stack label="Who can send">
        <Segmented<NonNullable<FaceSettings["liveWho"]>> label="Who can send" value={who} onChange={v => save({ liveWho: v })}
          options={[{ value: "team", label: "Program team" }, { value: "studio", label: "Only owner and managers" }, { value: "chosen", label: "Chosen people" }]} />
      </Row>
      {who === "chosen" && (
        <Sub>
          {!team ? <div className="px-5 py-4 text-[13px] text-[#6B6680] inline-flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />Loading the team…</div>
            : !team.length ? <div className="px-5 py-4 text-[13px] text-[#6B6680]">No team members with a login yet.</div>
            : team.map(t => {
              const on = chosen.has(t.id);
              const name = [t.firstName, t.lastName].filter(Boolean).join(" ") || "Team member";
              return (
                <Row key={t.id} label={name}>
                  <Switch label={name} on={on} onChange={v => save({ liveMembers: v ? [...chosen, t.id] : [...chosen].filter(x => x !== t.id) })} />
                </Row>
              );
            })}
        </Sub>
      )}
      <Row label="Check photos first" hint={s.liveReview ? "On. Photos wait hidden until you approve them in the Live tab." : "Off. Photos from the app reach the guests at once."}>
        <Switch label="Check photos first" on={!!s.liveReview} onChange={v => save({ liveReview: v })} />
      </Row>
      <Row label="Stop after" hint={s.liveMax ? `The app stops at ${s.liveMax.toLocaleString("en")} photos, so a mistake can't use up your credits.` : "No limit."}>
        <TextField label="Most photos from the app" type="number" align="right" placeholder="No limit" value={s.liveMax ? String(s.liveMax) : ""} onCommit={v => save({ liveMax: Math.max(0, Math.min(50000, Math.round(Number(v) || 0))) })} />
      </Row>
    </Group>
  );
}
