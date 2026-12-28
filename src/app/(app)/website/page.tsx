"use client";
/* eslint-disable react-hooks/refs -- useRowDrag hands out event handlers; they read its ref on a press, never while drawing */

/**
 * Website: the studio builds its own public site here (new arrangement, Faisal 24-DEC-2026). Its own menu on the left,
 * the settings of one page in the middle, the live website beside them. Every change is saved as a draft straight
 * away; visitors see it only after Publish, where each change is listed and can be taken back by itself.
 */
import { AdvanceMismatch } from "@/components/advance-mismatch";
import { Hint } from "@/components/ui/hint";
import { shrink } from "@/lib/shrink-photo";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ArrowDown, ArrowLeft, ArrowUp, BookOpen, Check, Clapperboard, Copy, Crop, Download, ExternalLink, Eye, EyeOff, Globe, ImagePlus, Images, Loader2, MessageSquareQuote, Monitor, PenLine, Plus, Share2, Smartphone, Trash2, Undo2, Users } from "lucide-react";
import "./website.css";
import { SITE_SUBDOMAINS, siteUrl } from "@/lib/site-url";
import { DomainGuide } from "./domain-guide";
import { SeoPreview, SeoTab } from "./seo-tab";
import { TrackingTab } from "./tracking-tab";
import { VisitorsTab } from "./visitors-tab";
import { HomeTab, PARTS } from "./home-tab";
import { OverviewTab, tasksOf } from "./overview-tab";
import { ColoursTab } from "./colours-tab";
import { LayoutTab } from "./layout-tab";
import { LOOKS, LookTab, type Design, type SavedDesign } from "./look-tab";
import { layoutOf } from "@/lib/site-style";
import { dropStale, heroFrame, placeOf, savePlaces, viewsOf, withoutPlaces, type Spot } from "@/lib/site-frames";
import { spotsOf } from "./spots";
import { BrandTab } from "./brand-tab";
import { FontsTab } from "./fonts-tab";
import { OWN, PAGE_OF, WordsTab } from "./words-tab";
import { Stage, useWide, type Device, type TextSpot } from "./stage";
import { Alert, PhoneMenu, PlanLink, PublishSheet, SideMenu, StatusPill, TopBar, mainLabel, mainOff, type PublishState, type Status } from "./shell";
import { TABS, TAB_OF_PAGE, groupOf, type Tab } from "./tabs";
import { changesOf, type Change, type Version } from "./changes";
import { EditorCtx } from "./editor-ctx";
import { ListEditor, ListRow, Thumb } from "./list-editor";
import { FramePick, PhotoPicker, ScreenPhotos, Slot, badFilm, small, ytId, ytPhoto, type Photo } from "./photo-tools";
import { brandView, type SiteLogo } from "@/lib/site-brand";
import { usualWord, wordInfo } from "@/lib/site-words";
import type { OwnFont } from "@/lib/site-fonts";
import { PackagesTab } from "./packages-tab";
import { TeamSheet } from "./team-sheet";
import { FrameModal } from "@/components/site/frame-modal";
import { MemberSitePanel } from "@/components/team/member-site-panel";
import { AutofillAdd, AutofillText } from "@/lib/site-autofill";
import { MAX_AREAS, TownsInput } from "./towns-input";
import { RowsSkeleton, EmptyState } from "@/components/ui/apple";
import { Field, SwitchRow, inputCls } from "@/components/ui/form-kit";
import { Pick2, Sec, Warn, moved, useRowDrag } from "./ed-kit";
import { askConfirm, notify, copyText } from "@/components/feedback";
import { useBackClose } from "@/lib/back-stack";
import { API_URL as API, apiFetch } from "@/lib/api";
import { cn } from "@/lib/utils";
import { LEGAL_MAX, standardLegal } from "@/components/site/site-legal";
import { cropStyle, type SiteAlbum, type SiteContent, type SiteCrop, type SiteTeamMember } from "@/components/site/site-view";

/** Shape of each place a photo goes (width / height), so the framing window matches the website. */
type Mine = {
  slug: string; theme: string; content: SiteContent; isPublished: boolean;
  /** Which draft this is; sent back with a save, so an older window never writes over a newer draft. */
  rev?: string;
  /** The studio's own details, used where a contact box is empty */
  contact?: { phone: string; email: string; address: string; city?: string };
  publishedAt: string | null; hasChanges: boolean;
  /** What was published last (kept while the website is offline); null = never */ published?: Version | null;
  /** Logos uploaded for the website (Design → Logo & name) */
  logos?: SiteLogo[];
  /** Font files the studio uploaded, and whether its plan has that (Design → Fonts) */
  fonts?: OwnFont[]; fontsAllowed?: boolean;
  /** Designs the studio kept (Design → Look) */
  designs?: SavedDesign[];
  photos: Photo[]; photoLimit: number; /** Unused photos are removed for good after this many days */ unusedDays?: number; studio: { name: string; logoUrl: string | null };
  /** Visitors can't see the website now: StuPanel took it offline, the studio is closed, or the plan is unpaid. */
  offline?: "admin" | "closed" | "unpaid" | "plan" | null; offlineNote?: string | null;
  /** Days an old address keeps sending visitors to the new one after a change. */
  renameHoldDays?: number;
  /** Own Google titles, share picture and codes are part of the plan (switch "website_seo") */
  seoAllowed?: boolean;
  /** Facebook Pixel / Google Analytics are part of the plan (switch "website_tracking") */
  trackingAllowed?: boolean;
  /** Own fonts / colours / buttons are part of the plan (switch "website_style") */
  styleAllowed?: boolean;
  /** The studio's own domain (pending until its DNS records work, then live). */
  customDomain?: string | null; customDomainState?: "pending" | "live" | null;
  /** The studio's Team for Website → Team: who is shown, with their own name, title and photo */
  people?: { id: string; memberId: string | null; name: string; title: string; photo: string | null; crop?: SiteCrop | null; show: boolean; isOwner?: boolean }[];
};

const areaCls = inputCls.replace("h-11", "min-h-[96px] py-2.5 leading-relaxed");
const newId = () => Math.random().toString(36).slice(2, 10);
/** "Meherab Hosen Munna" → MM (first and last word, as the Team page shows). */
const initialsOf = (n: string) => { const w = n.trim().split(/\s+/).filter(Boolean); return ((w[0]?.[0] ?? "") + (w.length > 1 ? w[w.length - 1][0] : "")).toUpperCase(); };
/** Website → Settings → Your own domain. */
type DomainInfo = {
  allowed: boolean; ready: boolean; domain: string | null; main?: string; twin?: string | null; state: "pending" | "live" | null;
  error?: string | null; checkedAt?: string | null;
  records: { type: "A" | "CNAME" | "TXT"; name: string; value: string; why: string }[];
  parts?: { name: string; ok: boolean }[];
};

/** "December 2026" */
const monthOf = (d?: string) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { month: "long", year: "numeric" }) : "");
const OFFLINE = "That did not work. Check your internet and try again.";

export default function WebsitePage() {
  const [site, setSite] = useState<Mine | null>(null);
  /** Website → Team: a member's website settings open; picking who from the Team to show */
  const [memberEdit, setMemberEdit] = useState<string | null>(null);
  const [teamPick, setTeamPick] = useState(false);
  const [state, setState] = useState<"load" | "ok" | "denied" | "error">("load");
  const [saving, setSaving] = useState<"idle" | "saving" | "saved">("idle");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState<{ done: number; total: number } | null>(null);
  const [slug, setSlug] = useState("");
  const [slugNote, setSlugNote] = useState<{ ok: boolean; message: string } | null>(null);
  /** The address can only be typed in after "Change address" (no change by a slip). */
  const [editSlug, setEditSlug] = useState(false);
  /** Changing the address of a website that was ever published: warning, then a code from the owner's email. */
  const [addrStep, setAddrStep] = useState<null | "warn" | "code">(null);
  const [addrCode, setAddrCode] = useState("");
  const [addrTo, setAddrTo] = useState("");
  const [addrOk, setAddrOk] = useState(false);
  const [pick, setPick] = useState<{ title: string; multi: boolean; max: number; value: string[]; done: (ids: string[]) => void; first?: string[] } | null>(null);
  // A link from another page can open a page directly: /website?tab=packages (&add=1 opens "Add a package", &open= one package).
  const [wanted] = useState(() => { const t = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("tab") : null; return t && t in TABS ? (t as Tab) : null; });
  const [tab, setTab] = useState<Tab>(wanted ?? "overview");
  /** Phones: the list of pages is showing. */
  const [atMenu, setAtMenu] = useState(!wanted);
  /** The one item of the page's list that is open (albums, films, stories, reviews, questions, people added by hand). */
  const [item, setItem] = useState<number | null>(null);
  /** The part of the Home page that is open, and its Words / Photos. */
  const [part, setPart] = useState<string | null>("first");
  const [firstView, setFirstView] = useState<"words" | "photos">("words");
  const [moreList, setMoreList] = useState<"reviews" | "faqs">("reviews");
  const [legalList, setLegalList] = useState<"terms" | "privacy">("terms");
  const [addPackage, setAddPackage] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("add") === "1");
  /** The website package that is open, by its address part. */
  const [offer, setOffer] = useState<string | null>(() => (typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("open") : null));
  const wide = useWide();
  /** The website over the whole window: enlarged on a computer, "Preview" on a phone. */
  const [over, setOver] = useState(false);
  /** Beside the settings: as a computer or a phone, or put away; and how wide the settings are (all kept on this device). */
  const [view, setView] = useState<{ device: Device; hidden: boolean; work: number | null }>({ device: "computer", hidden: false, work: null });
  useEffect(() => { const t = setTimeout(() => { try { const v = JSON.parse(localStorage.getItem("we-view") ?? "null"); if (v) setView({ device: v.device === "phone" ? "phone" : "computer", hidden: v.hidden === true, work: typeof v.work === "number" ? v.work : null }); } catch { /* storage off */ } }, 0); return () => clearTimeout(t); }, []);
  const putView = (v: Partial<typeof view>, keep = true) => { const next = { ...view, ...v }; setView(next); if (keep) try { localStorage.setItem("we-view", JSON.stringify(next)); } catch { /* storage off */ } };
  const [overDevice, setOverDevice] = useState<Device | null>(null);
  const [dragging, setDragging] = useState<{ x: number; w: number } | null>(null);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const work = useRef<HTMLDivElement>(null);
  const [pubOpen, setPubOpen] = useState(false);
  const [toast, setToast] = useState<{ text: string; undo: boolean; n: number } | null>(null);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 6000); return () => clearTimeout(t); }, [toast]);
  const say = useCallback((text: string, undo = false) => setToast(t => ({ text, undo, n: (t?.n ?? 0) + 1 })), []);
  const editorCtx = useMemo(() => ({ slot, say }), [slot, say]);
  const reopen = useRef(false);
  /** The place of the logo being changed: the preview goes there. */
  const lookAt = useRef<string | null>(null);
  const [library, setLibrary] = useState<"all" | "unused">("all");
  const [allPhotos, setAllPhotos] = useState(false);
  /** Time the page opened, for "days left" on unused photos. */
  const [openedAt] = useState(() => Date.now());
  const [frame, setFrame] = useState<{ base: string; photo: Photo; title: string; spots: Spot[]; round?: boolean; /** Its key from before */ old?: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<{ theme?: string; content?: SiteContent }>({});
  const fileRef = useRef<HTMLInputElement>(null);
  /** The phone preview: gets every change at once (no reload, no wait for the save). */
  const frameRef = useRef<HTMLIFrameElement>(null);

  // The newest site state. Changes made from a picker that stayed open while photos were uploading must
  // build on this, not on the copy the picker saw when it opened (that copy did not have the new photos).
  const live = useRef<Mine | null>(null);
  /** The draft our changes are made on. */
  const rev = useRef<string | undefined>(undefined);
  const take = useCallback((d: Mine) => { rev.current = d.rev; live.current = d; setSite(d); }, []);
  const load = useCallback(async () => {
    try {
      const res = await apiFetch(`${API}/site`);
      if (res.status === 403) return setState("denied");
      if (!res.ok) return setState("error");
      const d = (await res.json()) as Mine;
      take(d); setSlug(d.slug); setState("ok");
    } catch { setState("error"); }
  }, [take]);
  useEffect(() => { load(); }, [load]);

  /** The save on its way: saves go one after another, so an older draft never lands after a newer one. */
  const inFlight = useRef<Promise<void> | null>(null);
  const failed = useRef(0);
  const flushRef = useRef<() => Promise<void>>(async () => {});
  /** The website was changed in another window (or by someone else) while this one had changes of its own: the person decides. */
  const [clash, setClash] = useState(false);
  const clashed = useRef(false);
  const flush = useCallback(async (mine = false) => {
    while (inFlight.current) await inFlight.current;
    if (clashed.current && !mine) return;
    const body = pending.current;
    pending.current = {};
    if (!body.theme && !body.content) return;
    setSaving("saving");
    const run = (async () => {
      try {
        const res = await apiFetch(`${API}/site`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, base: mine ? undefined : rev.current }) });
        if (res.status === 409) {
          pending.current = { ...body, ...pending.current };
          clashed.current = true; setClash(true); setSaving("idle");
          return;
        }
        if (!res.ok) throw new Error();
        const d = (await res.json()) as Mine;
        rev.current = d.rev;
        clashed.current = false; setClash(false);
        // Keep what is on screen (the person may still be typing); take only the server's status.
        setSite(s => (s ? { ...s, hasChanges: d.hasChanges, isPublished: d.isPublished } : d));
        failed.current = 0;
        setSaving(Object.keys(pending.current).length ? "saving" : "saved");
      } catch {
        // Kept, not lost: anything newer wins, and the save tries again by itself.
        pending.current = { ...body, ...pending.current };
        failed.current += 1;
        setSaving("idle");
        if (failed.current === 1) notify("Could not save — trying again. Keep this page open.", { error: true });
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => { void flushRef.current(); }, Math.min(30_000, 3000 * failed.current));
      }
    })();
    inFlight.current = run;
    try { await run; } finally { inFlight.current = null; }
  }, []);
  useEffect(() => { flushRef.current = () => flush(); }, [flush]);
  /** Everything typed is on the server; false = it is not (no internet, or a newer draft), so nothing may be published or replaced now. */
  const saved = useCallback(async () => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    await flush();
    return !Object.keys(pending.current).length;
  }, [flush]);
  // Closing the tab with a change not saved yet asks first.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (Object.keys(pending.current).length || inFlight.current) { e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);
  const queue = (patch: { theme?: string; content?: SiteContent }) => {
    pending.current = { ...pending.current, ...patch };
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { void flush(); }, 700);
  };
  useEffect(() => () => { if (timer.current) { clearTimeout(timer.current); void flush(); } }, [flush]);

  // Undo: the draft as it was before each change made in this visit (typing in one box counts as one change).
  const past = useRef<{ content: SiteContent; theme: string }[]>([]);
  const lastChange = useRef<{ key: string; t: ReturnType<typeof setTimeout> | null }>({ key: "", t: null });
  const [undoable, setUndoable] = useState(0);
  useLayoutEffect(() => { live.current = site; });
  const put = (next: Mine) => { live.current = next; setSite(next); };
  /** A member shown or hidden (saved at once on their profile): keep the list and the preview in step. */
  const setPeopleShow = (id: string, show: boolean) => {
    const s = live.current;
    if (s) put({ ...s, people: (s.people ?? []).map(p => (p.id === id ? { ...p, show } : p)) });
  };
  const reloadPreview = () => {
    // Their name, title or photo may have changed: read the team again.
    apiFetch(`${API}/site`).then(r => (r.ok ? r.json() : null)).then((d: Mine | null) => {
      const s = live.current;
      if (d?.people && s) put({ ...s, people: d.people });
    }).catch(() => {});
  };
  // A member's settings save by themselves while their sheet is open: read the team again shortly after.
  const peopleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const peopleChanged = (id: string, show: boolean) => {
    setPeopleShow(id, show);
    if (peopleTimer.current) clearTimeout(peopleTimer.current);
    peopleTimer.current = setTimeout(reloadPreview, 500);
  };
  const [showBusy, setShowBusy] = useState<string | null>(null);
  /** Show or hide a member of the Team (saved at once, like in their profile). */
  const showMember = async (id: string, show: boolean) => {
    if (showBusy) return;
    setShowBusy(id);
    try {
      const r = await apiFetch(`${API}/site/members/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ show }) });
      if (!r.ok) { notify(show ? "Couldn't show them" : "Couldn't hide them", { error: true }); return; }
      setPeopleShow(id, show);
      // The last one picked: nothing left to choose from.
      if (show && !(live.current?.people ?? []).some(p => !p.show)) setTeamPick(false);
      notify(show ? "Shown on the website" : "Hidden from the website");
    } finally { setShowBusy(null); }
  };
  const remember = (key: string, typing = false) => {
    const site = live.current;
    if (!site) return;
    setToast(null);
    const last = lastChange.current;
    const same = typing && last.key === key && last.t !== null;
    if (last.t) clearTimeout(last.t);
    last.key = key;
    last.t = setTimeout(() => { last.t = null; }, 1500);
    if (same) return;
    past.current = [...past.current.slice(-49), { content: site.content, theme: site.theme }];
    setUndoable(past.current.length);
  };
  const undo = () => {
    const prev = past.current.pop();
    const site = live.current;
    if (!site || !prev) return;
    setToast(null);
    lastChange.current.key = "";
    setUndoable(past.current.length);
    put({ ...site, content: prev.content, theme: prev.theme, hasChanges: true });
    queue({ content: prev.content, theme: prev.theme });
  };
  const set = <K extends keyof SiteContent>(key: K, value: SiteContent[K]) => {
    if (!live.current) return;
    remember(key, typeof value === "string");
    const site = live.current;
    const content = dropStale(site.content, { ...site.content, [key]: value }, ytId);
    put({ ...site, content, hasChanges: true });
    queue({ content });
  };
  /** Logo and name: sliders and typing count as one change each, so Undo goes back a step at a time. */
  const setBrand = (brand: SiteContent["brand"], key: string) => {
    if (!live.current) return;
    remember(key, true);
    if (/^brand\.(show|sizes)\.opening/.test(key)) reopen.current = true;
    const place = /^brand\.(?:show|sizes)\.(header|bar|footer)/.exec(key)?.[1];
    if (place) lookAt.current = place;
    const site = live.current;
    const content = { ...site.content, brand };
    if (!brand) delete content.brand;
    put({ ...site, content, hasChanges: true });
    queue({ content });
  };
  /** Fonts and words: like setBrand, and "nothing set" leaves no trace in the website. */
  const setDesign = (patch: Partial<Pick<SiteContent, "fonts" | "words" | "lang" | "style">>, key: string) => {
    if (!live.current) return;
    remember(key, true);
    const site = live.current;
    const content = dropStale(site.content, { ...site.content, ...patch }, ytId);
    for (const k of ["fonts", "words", "lang"] as const) if (content[k] === undefined) delete content[k];
    put({ ...site, content, hasChanges: true });
    queue({ content });
  };
  /** A whole design at once: the look, its colours, shapes and layouts, and its fonts. */
  const setLook = (d: Design, key: string) => {
    if (!live.current) return;
    remember(key);
    const site = live.current;
    const content = { ...site.content, style: d.style ?? {}, fonts: d.fonts && Object.keys(d.fonts).length ? d.fonts : undefined };
    if (!content.fonts) delete content.fonts;
    put({ ...site, theme: d.theme, content, hasChanges: true });
    queue({ theme: d.theme, content });
  };
  /** Only one of the changes since the last publish is taken back. */
  const undoOne = (ch: Change) => {
    if (!live.current) return;
    remember(`undo.${ch.id}`);
    const site = live.current, next = ch.undo({ theme: site.theme, content: site.content });
    put({ ...site, theme: next.theme, content: next.content, hasChanges: true });
    queue({ theme: next.theme, content: next.content });
  };
  /** Several fields in one save (two set() calls in a row would lose the first). */
  const setMany = (patch: Partial<SiteContent>) => {
    if (!live.current) return;
    remember(Object.keys(patch).join());
    const site = live.current;
    const content = dropStale(site.content, { ...site.content, ...patch }, ytId);
    put({ ...site, content, hasChanges: true });
    queue({ content });
  };
  // Send the draft to the phone preview as it changes; the preview asks for it when it (re)loads.
  /** What a press in the preview does: open the text's box in Words, open the part's settings (Pages), or nothing special. */
  const mode = useRef({ edit: false, pick: false });
  const isPages = groupOf(tab) === "pages";
  useLayoutEffect(() => { mode.current = { edit: tab === "words", pick: isPages && !over }; }, [tab, isPages, over]);
  const [wordFocus, setWordFocus] = useState<{ key: string; n: number } | null>(null);
  /** The text being changed, shown in the preview (again after it opened another page). */
  const showing = useRef<{ key: string; page: string } | null>(null);
  const tellPreview = useCallback((m: object) => frameRef.current?.contentWindow?.postMessage(m, window.location.origin), []);
  /** The box of a text got the cursor: the preview shows where that text is. */
  const showText = useCallback((key: string, group: string) => { const at = { key, page: PAGE_OF[group] ?? "" }; showing.current = at; tellPreview({ type: "sg-show", ...at }); }, [tellPreview]);
  const draftMsg = useCallback(() => {
    const st = live.current;
    if (!st) return null;
    const photos: Record<string, { url: string; sm: string | null; w: number; h: number; blur?: string }> = {};
    for (const p of st.photos) photos[p.id] = { url: p.url, sm: p.thumbUrl ?? null, w: p.width, h: p.height, blur: p.blur };
    // The team as the site shows it: members with their own name, title and photo (as the server does).
    const people = st.people ?? [];
    const shown = people.filter(p => p.show);
    const placed = new Set((st.content.team ?? []).map(r => r.userId).filter(Boolean));
    const crop: Record<string, SiteCrop> = { ...(st.content.crop ?? {}) };
    const asMember = (id: string, p: (typeof people)[number], own?: string | null): SiteTeamMember => {
      if (p.photo) photos[`u:${p.id}`] = { url: p.photo, sm: p.photo, w: 600, h: 600 };
      if (p.crop) crop[`team:${id}`] = p.crop;
      return { id, userId: p.id, memberId: p.memberId ?? undefined, name: p.name, role: p.title, photo: p.photo ? `u:${p.id}` : own ?? null };
    };
    const team: SiteTeamMember[] = [
      ...(st.content.team ?? []).flatMap(r => {
        if (!r.userId) return r.name ? [r] : [];
        const p = shown.find(x => x.id === r.userId);
        return p ? [asMember(r.id, p, r.photo)] : [];
      }),
      ...shown.filter(p => !placed.has(p.id) && !p.isOwner).map(p => asMember(`m${p.id.replace(/-/g, "").slice(0, 20)}`, p)),
    ];
    // The studio owner comes first until they are moved.
    const boss = shown.find(p => p.isOwner && !placed.has(p.id));
    if (boss) team.unshift(asMember(`m${boss.id.replace(/-/g, "").slice(0, 20)}`, boss));
    return { type: "sg-draft", brand: brandView(st.content.brand, st.logos ?? [], st.styleAllowed !== false), theme: st.theme, content: { ...st.content, team, crop }, photos, fonts: st.fontsAllowed ? st.fonts ?? [] : [], styleOk: st.styleAllowed !== false, edit: mode.current.edit, pick: mode.current.pick };
  }, []);
  useEffect(() => {
    const t = setTimeout(() => { const m = draftMsg(); if (m) frameRef.current?.contentWindow?.postMessage({ ...m, ...(reopen.current ? { reopen: true } : {}), ...(lookAt.current ? { look: lookAt.current } : {}) }, window.location.origin); reopen.current = false; lookAt.current = null; }, reopen.current ? 300 : 60);
    return () => clearTimeout(t);
  }, [site?.content, site?.theme, site?.photos, site?.people, site?.logos, site?.fonts, tab, over, draftMsg]);
  /** A text of the website opened right where it stands (computers). */
  const [spot, setSpot] = useState<TextSpot | null>(null);
  // The preview shows the page that is being edited; it is told only when that changes.
  const sent = useRef<{ page: string; part: string | null }>({ page: "", part: null });
  const lastGroup = useRef<string | null>(null);
  const target = (() => {
    const c = site?.content;
    if (!c || !isPages) return null;
    const page = TABS[tab].page ?? "";
    if (tab === "home") return { page, part: part ?? null };
    if (tab === "albums") { const a = item !== null ? c.albums[item] : undefined; return { page: a?.id && a.title.trim() && a.photos.length ? `portfolio/${a.id}` : page, part: null }; }
    if (tab === "stories") { const x = item !== null ? (c.stories ?? [])[item] : undefined; return { page: x?.id && x.title.trim() && x.text.trim() ? `stories/${x.id}` : page, part: null }; }
    if (tab === "packages") { const o = (c.offers ?? []).find(x => x.id === offer); return { page: o && !o.hidden && o.name.trim() && !o.id.startsWith("new-") ? `packages/${o.id}` : page, part: null }; }
    if (tab === "more") return { page: moreList === "faqs" ? "faq" : "reviews", part: null };
    if (tab === "legal") return { page: legalList, part: null };
    return { page, part: null };
  })();
  const toPage = target?.page, toPart = target?.part ?? null, group = groupOf(tab);
  useEffect(() => {
    const came = lastGroup.current; lastGroup.current = group;
    // Look, Colours… start from Home, then leave the preview where the studio walked to.
    const to = toPage !== undefined ? { page: toPage, part: toPart } : group === "look" && came !== "look" ? { page: "", part: null } : null;
    if (!to || (sent.current.page === to.page && sent.current.part === to.part)) return;
    // Closing a part does not move the page.
    if (to.page === sent.current.page && to.part === null && toPage === "" && group === "pages") { sent.current = to; return; }
    sent.current = to;
    setTimeout(() => setSpot(null), 0);
    tellPreview({ type: "sg-go", ...to });
  }, [toPage, toPart, group, tellPreview]);

  const go = (t: Tab, p?: string) => {
    setTab(t); setAtMenu(false); setItem(null); setOffer(null); setPubOpen(false); setOver(false); setAddPackage(false); setSpot(null);
    if (t === "home" && p) { if (p === "photos") { setPart("first"); setFirstView("photos"); } else { setPart(p); if (p === "first") setFirstView("words"); } }
    if (t === "more") setMoreList(p === "faqs" ? "faqs" : "reviews");
    if (t === "legal") setLegalList(p === "privacy" ? "privacy" : "terms");
    if (!wide) window.scrollTo({ top: 0 });
    // The box itself, once its page is drawn.
    if (p === "towns") setTimeout(() => { const el = document.getElementById(p); el?.scrollIntoView({ block: "center" }); el?.querySelector("input")?.focus({ preventScroll: true }); }, 120);
  };
  /** The settings of a part that was pressed in the preview. */
  const openPart = (id: string) => {
    const c = live.current?.content; if (!c) return;
    const [kind, key] = [id.split(":")[0], id.includes(":") ? id.slice(id.indexOf(":") + 1) : ""];
    const at = (l: { id: string }[] | undefined) => { const i = (l ?? []).findIndex(x => x.id === key); return i < 0 ? null : i; };
    /** The website leaves out what is half written: the n-th shown one, in the whole list. */
    const nth = <T,>(l: T[], shown: (x: T) => boolean) => { let n = Number(key); const i = l.findIndex(x => shown(x) && n-- === 0); return i < 0 ? null : i; };
    if (kind === "album") { go("albums"); setItem(at(c.albums)); }
    else if (kind === "story") { go("stories"); setItem(at(c.stories)); }
    else if (kind === "offer") { go("packages"); setOffer((c.offers ?? []).find(o => o.id.toLowerCase() === key.toLowerCase())?.id ?? null); }
    else if (kind === "review") { go("more"); setItem(nth(c.reviews, r => !!r.text.trim())); }
    else if (kind === "faq") { go("more", "faqs"); setItem(nth(c.faqs ?? [], f => !!f.q.trim() && !!f.a.trim())); }
    else if (kind === "footer") { if (tab !== "contact") { sent.current = { page: "contact", part: null }; go("contact"); } }
    else if (kind in PARTS && !sent.current.page) { sent.current = { page: "", part: kind }; if (tab !== "home") go("home"); setPart(kind); if (kind === "first" && firstView === "photos") setFirstView("words"); }
  };
  const openText = (x: { key: string; x: number; y: number; w: number; h: number }) => {
    const c = live.current?.content; if (!c || !wide) return;
    if (x.key.startsWith("c:")) {
      const f = OWN.flatMap(g => g.fields).find(y => y[0] === x.key.slice(2));
      if (f) setSpot({ ...x, label: f[1], value: String(c[f[0]] ?? ""), usual: "", max: f[2], long: !!f[3] });
      return;
    }
    const info = wordInfo(x.key), usual = info ? usualWord(x.key, c.lang) : "";
    // Words with a number or a name in them are changed in Words, where that is explained.
    if (!info || usual.includes("{")) return;
    const v = c.words?.[x.key];
    setSpot({ ...x, label: info.label ?? usualWord(x.key), value: typeof v === "string" ? v : "", usual, max: info.long ? 400 : 80, long: !!info.long });
  };
  const typeText = (v: string) => {
    const c = live.current?.content; if (!c || !spot) return;
    if (spot.key.startsWith("c:")) return set(spot.key.slice(2) as "headline", v);
    const words = { ...(c.words ?? {}) }, t = v.replace(/\n/g, " ");
    if (t) words[spot.key] = t; else delete words[spot.key];
    setDesign({ words: Object.keys(words).length ? words : undefined }, `words.${spot.key}.text`);
  };
  /** Someone walked to another page in the preview: its settings open beside it. */
  const walked = (page: string) => {
    if (page === sent.current.page) return;
    sent.current = { page, part: null };
    if (!mode.current.pick) return;
    const [first, second] = page.split("/"), t = TAB_OF_PAGE[first];
    if (!t || t === "words") return;
    go(t, first === "faq" ? "faqs" : first === "privacy" ? "privacy" : undefined);
    if (t === "home") setPart(null);
    const c = live.current?.content;
    if (second && c) { if (t === "packages") setOffer(second); else { const i = (t === "albums" ? c.albums : c.stories ?? []).findIndex(x => x.id === second); setItem(i < 0 ? null : i); } }
  };
  // An open item starts at its top; Back returns to the same place in the list (the work column on a computer, the page on a phone).
  const opened = item !== null || offer !== null, listAt = useRef(0);
  useEffect(() => { listAt.current = 0; }, [tab]);
  useEffect(() => {
    if (wide === null) return;
    const el = work.current, move = (top: number) => (wide ? el?.scrollTo({ top }) : window.scrollTo({ top }));
    if (opened) { move(0); return; }
    move(listAt.current);
    const from: HTMLElement | Window | null = wide ? el : window, on = () => { listAt.current = wide ? el?.scrollTop ?? 0 : window.scrollY; };
    from?.addEventListener("scroll", on, { passive: true });
    return () => from?.removeEventListener("scroll", on);
  }, [opened, wide, tab]);
  const heard = useRef<(d: Record<string, unknown>) => void>(() => {});
  useLayoutEffect(() => {
    heard.current = d => {
      if (d.type === "sg-ready") {
        const m = draftMsg(); if (m) tellPreview(m);
        if (d.first) { if (sent.current.page || sent.current.part) tellPreview({ type: "sg-go", ...sent.current }); }
        if (mode.current.edit && showing.current) tellPreview({ type: "sg-show", ...showing.current });
      }
      if (d.type === "sg-word" && typeof d.key === "string") { setOver(false); setWordFocus(f => ({ key: d.key as string, n: (f?.n ?? 0) + 1 })); }
      if (d.type === "sg-part" && typeof d.id === "string") { openPart(d.id); const x = d.text as Parameters<typeof openText>[0] | null; setTimeout(() => (x && typeof x.key === "string" ? openText(x) : setSpot(null)), 0); }
      if (d.type === "sg-at" && typeof d.page === "string") walked(d.page);
      if (d.type === "sg-moved") setSpot(null);
      if (d.type === "sg-esc") { setSpot(null); setOver(false); }
    };
  });
  useEffect(() => {
    const on = (e: MessageEvent) => { if (e.origin === window.location.origin && e.source === frameRef.current?.contentWindow && e.data && typeof e.data === "object") heard.current(e.data); };
    window.addEventListener("message", on);
    return () => window.removeEventListener("message", on);
  }, []);
  // The address keeps the page, so a reload or a shared link opens the same one.
  useEffect(() => {
    const u = new URL(window.location.href), want = wide === false && atMenu ? null : tab;
    if (u.searchParams.get("tab") === want && !u.searchParams.has("add") && !u.searchParams.has("open")) return;
    if (want) u.searchParams.set("tab", want); else u.searchParams.delete("tab");
    u.searchParams.delete("add"); u.searchParams.delete("open");
    window.history.replaceState(window.history.state, "", u);
  }, [tab, atMenu, wide]);
  const closeOver = useCallback(() => setOver(false), []);
  // The phone's Back: preview → item → list of pages.
  useBackClose(wide === false && !atMenu, () => setAtMenu(true));
  useBackClose(item !== null || offer !== null, () => { setItem(null); setOffer(null); });
  useBackClose(over, closeOver);

  // Address: checked while typing, saved when it is free.
  useEffect(() => {
    if (!site || slug === site.slug) return;
    let old = false; // the answer about letters typed before is not about these
    const t = setTimeout(async () => {
      const res = await apiFetch(`${API}/site/slug-check?slug=${encodeURIComponent(slug)}`).catch(() => null);
      const d = res?.ok ? await res.json() : null;
      if (d && !old) setSlugNote(d);
    }, 400);
    return () => { old = true; clearTimeout(t); };
  }, [slug, site]);
  const saveSlug = async (code?: string) => {
    setBusy(true);
    try {
      const res = await apiFetch(`${API}/site`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug, code }) });
      const d = await res.json();
      if (!res.ok) return notify(Array.isArray(d.message) ? d.message[0] : d.message || "Could not change the address", { error: true });
      setSite(s => (s ? { ...s, slug: d.slug } : d)); setSlug(d.slug); setEditSlug(false); setAddrStep(null); setAddrCode(""); notify("Address changed");
    } catch { notify(OFFLINE, { error: true }); } finally { setBusy(false); }
  };
  /** Ever published → warning and email code first; never published → change at once. */
  const startSlugChange = () => {
    if (!site?.publishedAt) return void saveSlug();
    setAddrOk(false); setAddrCode(""); setAddrStep("warn");
  };
  // ── Own domain ──
  const [dom, setDom] = useState<DomainInfo | null>(null);
  // Live, and its records still point here (looked at once a day). A look that could not be done says nothing.
  const domWorks = dom?.state === "live" && (!dom.error || /^Could not check/.test(dom.error));
  const [domInput, setDomInput] = useState("");
  const [domBusy, setDomBusy] = useState<"" | "connect" | "check" | "code" | "remove">("");
  const [domStep, setDomStep] = useState<null | "warn" | "code">(null);
  const [domCode, setDomCode] = useState("");
  const [domTo, setDomTo] = useState("");
  const domCall = useCallback(async (path: string, body?: unknown, kind: typeof domBusy = "check") => {
    setDomBusy(kind);
    try {
      const res = await apiFetch(`${API}/site/domain${path}`, body === undefined && !path ? undefined : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) { notify(Array.isArray(d.message) ? d.message[0] : d.message || "Something went wrong", { error: true }); return null; }
      return d;
    } catch { notify(OFFLINE, { error: true }); return null; } finally { setDomBusy(""); }
  }, []);
  useEffect(() => {
    if (tab !== "address" || dom) return;
    const id = setTimeout(async () => { const d = await domCall(""); if (d) setDom(d); }, 0);
    return () => clearTimeout(id);
  }, [tab, dom, domCall]);
  const connectDomain = async () => {
    const d = await domCall("", { domain: domInput }, "connect");
    if (d) { setDom(d); setDomInput(""); setSite(s => (s ? { ...s, customDomain: d.domain, customDomainState: d.state } : s)); notify("Domain added — now add the records below"); }
  };
  const checkDomain = async () => {
    const d = await domCall("/check", {}, "check");
    if (d) { setDom(d); setSite(s => (s ? { ...s, customDomainState: d.state } : s)); notify(d.state === "live" ? "Your domain works" : "Not ready yet"); }
  };
  const sendDomainCode = async () => {
    const d = await domCall("/code", {}, "code");
    if (d) { setDomTo(d.to); setDomStep("code"); notify("Code sent"); }
  };
  const removeDomain = async () => {
    const d = await domCall("/remove", { code: domCode }, "remove");
    if (d) { setDom(d); setDomStep(null); setDomCode(""); setSite(s => (s ? { ...s, customDomain: null, customDomainState: null } : s)); notify("Domain disconnected"); }
  };

  const sendAddrCode = async () => {
    setBusy(true);
    try {
      const res = await apiFetch(`${API}/site/address-code`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug }) });
      const d = await res.json();
      if (!res.ok) return notify(Array.isArray(d.message) ? d.message[0] : d.message || "Could not send the code", { error: true });
      setAddrTo(d.to); setAddrStep("code"); notify("Code sent");
    } catch { notify(OFFLINE, { error: true }); } finally { setBusy(false); }
  };

  /** Throw away everything changed since the last publish. */
  const discard = async () => {
    if (!site) return;
    if (!(await askConfirm({ title: "Go back to the published version?", message: "Every change you made since you last published will be removed. Your uploaded photos stay in All photos.", confirmLabel: "Remove my changes" }))) return;
    setBusy(true);
    try {
      // What was typed goes anyway: nothing to save first.
      if (timer.current) { clearTimeout(timer.current); timer.current = null; }
      pending.current = {};
      while (inFlight.current) await inFlight.current;
      const res = await apiFetch(`${API}/site/revert`, { method: "POST" });
      if (!res.ok) throw new Error();
      pending.current = {}; clashed.current = false; setClash(false);
      take((await res.json()) as Mine);
      past.current = []; setUndoable(0);
      notify("Back to the published version");
    } catch { notify("That did not work. Try again.", { error: true }); } finally { setBusy(false); }
  };
  const publish = async (on: boolean) => {
    if (!site) return;
    if (!on && !(await askConfirm({ title: "Take the website offline?", message: "Visitors will see \"not found\" until you publish again. Nothing is deleted.", confirmLabel: "Take offline" }))) return;
    setBusy(true);
    try {
      if (!(await saved())) return void (clashed.current || notify("Your last changes are not saved yet, so nothing was published. Check your internet and try again.", { error: true }));
      const res = await apiFetch(`${API}/site/${on ? "publish" : "unpublish"}`, { method: "POST" });
      if (!res.ok) throw new Error();
      const d = (await res.json()) as Mine;
      take(d);
      if (on) { past.current = []; setUndoable(0); }
      notify(on ? "Published. Visitors now see this version." : "The website is offline");
    } catch { notify("That did not work. Try again.", { error: true }); } finally { setBusy(false); }
  };

  /** Online again with what visitors saw before; changes made since then still wait for Publish. */
  const backOnline = async () => {
    setBusy(true);
    try {
      if (!(await saved())) return void (clashed.current || notify("Your last changes are not saved yet. Check your internet and try again.", { error: true }));
      const res = await apiFetch(`${API}/site/online`, { method: "POST" });
      if (!res.ok) throw new Error();
      take((await res.json()) as Mine);
      notify("Your website is online again");
    } catch { notify("That did not work. Try again.", { error: true }); } finally { setBusy(false); }
  };

  /** Remove, for good, every photo the website does not use. */
  const cleanup = async (count: number, mb: string) => {
    if (!(await askConfirm({ title: `Remove ${count} unused photo${count > 1 ? "s" : ""}?`, message: `They are not used anywhere on your website, neither in your changes nor in the published version. They are deleted for good (${mb}). This cannot be undone.`, confirmLabel: "Remove for good", danger: true }))) return;
    setBusy(true);
    try {
      if (!(await saved())) throw new Error();
      const res = await apiFetch(`${API}/site/photos/cleanup`, { method: "POST" });
      if (!res.ok) throw new Error();
      take((await res.json()) as Mine);
      past.current = []; setUndoable(0); // the removed photos cannot come back
      notify("Unused photos removed");
    } catch { notify("That did not work. Try again.", { error: true }); } finally { setBusy(false); }
  };
  const upload = async (files: FileList | null): Promise<Photo[]> => {
    if (!files?.length || !site) return [];
    const room = site.photoLimit - site.photos.length;
    const pics = Array.from(files).filter(f => f.type.startsWith("image/")), list = pics.slice(0, room);
    if (!list.length) { notify(room <= 0 ? `The website holds ${site.photoLimit} photos. Remove some first.` : "Choose JPG, PNG or WebP photos.", { error: true }); return []; }
    if (pics.length > list.length) notify(`Only ${list.length} added: the website holds ${site.photoLimit} photos.`);
    else if (files.length > list.length) notify("Some files are not photos and were left out.");
    let failed = 0, why = "";
    const added: Photo[] = [];
    setUploading({ done: 0, total: list.length });
    for (let i = 0; i < list.length; i++) {
      try {
        const fd = new FormData();
        fd.append("file", await shrink(list[i]), "photo.jpg");
        const res = await apiFetch(`${API}/site/photos`, { method: "POST", body: fd });
        if (!res.ok) { if (res.status === 400) why = String((await res.json().catch(() => null))?.message ?? ""); throw new Error(); }
        const p = (await res.json()) as Photo;
        added.push(p);
        if (live.current) put({ ...live.current, photos: [p, ...live.current.photos] });
      } catch { failed++; }
      setUploading({ done: i + 1, total: list.length });
    }
    setUploading(null);
    if (fileRef.current) fileRef.current.value = "";
    if (failed) notify(`${failed} photo${failed > 1 ? "s" : ""} could not be added. ${why || "Try again."}`, { error: true });
    return added;
  };
  const removePhoto = async (p: Photo) => {
    if (!(await askConfirm({ title: "Remove this photo?", message: "It is taken off the website and deleted. This cannot be undone.", confirmLabel: "Remove", danger: true }))) return;
    if (!(await saved())) return notify("Your last changes are not saved yet. Try again in a moment.", { error: true });
    const res = await apiFetch(`${API}/site/photos/${p.id}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) return notify("Could not remove the photo. Try again.", { error: true });
    take(await res.json());
    past.current = []; setUndoable(0); // the removed photo cannot come back
  };

  // Back on this window after a while: a draft changed on the phone or by the other owner is read again, so work goes on from the newest.
  useEffect(() => {
    let left = 0;
    const on = async () => {
      if (document.hidden) { left = Date.now(); return; }
      if (!left || Date.now() - left < 20_000 || Object.keys(pending.current).length || inFlight.current || clashed.current) return;
      left = 0;
      const d = await apiFetch(`${API}/site`).then(r => (r.ok ? (r.json() as Promise<Mine>) : null)).catch(() => null);
      if (!d || d.rev === rev.current || Object.keys(pending.current).length || inFlight.current) return;
      take(d); past.current = []; setUndoable(0);
    };
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, [take]);
  const newest = async () => { pending.current = {}; clashed.current = false; setClash(false); past.current = []; setUndoable(0); await load(); notify("This is the newest version"); };

  const changes = useMemo(() => (site ? changesOf({ theme: site.theme, content: site.content }, site.published ?? null, id => LOOKS.find(l => l.id === id)?.name ?? id) : []), [site]);

  if (state === "load") return <div className="we p-4 lg:p-8"><RowsSkeleton n={6} /></div>;
  if (state !== "ok" || !site) {
    return <div className="we p-4 lg:p-8"><EmptyState icon={Globe} title={state === "denied" ? "Only the studio owner can edit the website" : "The website page could not load"} text={state === "denied" ? "Ask the owner to make changes here." : "Check your internet and open this page again."} /></div>;
  }

  const c = site.content;
  /** The categories the other albums use (for album i). */
  const tagsBut = (i: number) => { const out: string[] = []; (c?.albums ?? []).forEach((a, k) => { const t = (a.tag ?? "").trim(); if (k !== i && t && !out.some(x => x.toLowerCase() === t.toLowerCase())) out.push(t); }); return out.slice(0, 12); };
  /** The spelling another album already uses for the same category ("wedding " → "Wedding"), if any. */
  const sameTag = (v: string, i: number) => tagsBut(i).find(t => t.toLowerCase() === v.trim().toLowerCase()) ?? null;
  const byId = new Map(site.photos.map(p => [p.id, p]));
  const origin = typeof window !== "undefined" ? window.location.origin : "https://app.stupanel.com";
  const url = site.customDomain && site.customDomainState === "live" ? `https://${site.customDomain}` : siteUrl(site.slug, "", origin);
  const choose = (title: string, value: string[], done: (ids: string[]) => void, multi = false, max = 1, first?: string[]) => setPick({ title, multi, max, value, done, first });

  const ph = (id: string | null | undefined) => (id ? byId.get(id) : undefined);
  // Website → Team: the studio's order; members shown in their profile but not placed yet come at the end.
  const people = site.people ?? [];
  const shownIds = new Set(people.filter(p => p.show).map(p => p.id));
  const placedIds = new Set((c.team ?? []).map(r => r.userId).filter(Boolean));
  const asPlace = (p: (typeof people)[number]): SiteTeamMember => ({ id: `m${p.id.replace(/-/g, "").slice(0, 20)}`, name: "", role: "", photo: null, userId: p.id });
  const teamRows: SiteTeamMember[] = [
    ...people.filter(p => p.show && p.isOwner && !placedIds.has(p.id)).map(asPlace),
    ...(c.team ?? []).filter(r => !r.userId || shownIds.has(r.userId)),
    ...people.filter(p => p.show && !p.isOwner && !placedIds.has(p.id)).map(asPlace),
  ];
  function setRows(next: SiteTeamMember[]) { set("team", next.map(r => (r.userId ? { id: r.id, name: "", role: "", photo: r.photo ?? null, userId: r.userId } : r))); }
  const crops = c.crop ?? {};
  /** Gallery White: the photos of its full-screen slideshow. */
  const slides = (c.slides ?? []).filter(id => byId.has(id));
  const mono = site.theme === "mono";
  // Photos the website does not use: the server knows the published side (unusedSince), the draft is checked here.
  const draftJson = JSON.stringify(c);
  const unusedList = site.photos.filter(p => p.unusedSince && !draftJson.includes(`"${p.id}"`));
  const unusedIds = new Set(unusedList.map(p => p.id));
  const unusedDays = site.unusedDays ?? 30;
  const unusedMb = `${(unusedList.reduce((n, p) => n + (p.sizeBytes ?? 0) * 1.35, 0) / 1048576).toFixed(1)} MB`;
  const daysLeft = (p: Photo) => {
    // A photo added after the page opened has a later date than openedAt: never count more than the full period.
    const gone = Math.max(0, Math.floor((openedAt - new Date(p.unusedSince!).getTime()) / 86_400_000));
    const left = Math.min(unusedDays, unusedDays - gone);
    return left <= 1 ? "removed soon" : `${left} days left`;
  };
  /** Tall photos for the main photo on phones (first five looks). */
  /** Computer photos of the first screen: the main photo, then the others (Gallery White: its slideshow). */
  const deskIds = (mono ? slides : [c.heroPhotos[0], ...slides]).filter((id, k, all): id is string => !!id && byId.has(id) && all.indexOf(id) === k);
  const firstPhoto = byId.get(deskIds[0] ?? c.heroPhotos[0] ?? c.albums.map(a => a.cover ?? a.photos[0]).find(Boolean) ?? "") ?? site.photos[0];
  /** The first screen's layout: Gallery White's own slideshow needs no phone photos; each layout has its own frame. */
  const heroLay = layoutOf(site.theme, site.styleAllowed === false ? undefined : c.style), heroKind = heroLay.hero, slideshow = heroKind === "slides", { c: heroRatio, p: heroTall } = heroFrame(heroKind, heroLay.flip.hero);
  const phoneSlides = (c.mobileSlides ?? []).filter(id => byId.has(id));
  /** Open the framing window for the photo in one place (hero0, about, album:<id>…). */
  const adjust = (base: string, id: string | null | undefined, title: string, spots: Spot[], more?: { round?: boolean; old?: string }) => { const photo = ph(id); if (photo) setFrame({ base, photo, title, spots, ...more }); };
  const spots = spotsOf(c, site.theme, site.styleAllowed !== false);
  /** How a photo sits in a small picture of this shape in the editor. */
  const seen = (base: string, ratio = 1, old?: string) => placeOf(crops, base, ratio, old);
  /** Adjust a picture from a film (no own cover); a new choice of picture starts without the old adjustment. */
  const adjustYt = (base: string, vid: string, n: number, title: string) => setFrame({ base, photo: ytPhoto(vid, n), title, spots: spots.film(base === "filmf") });
  /** Another picture from the film: together, so one Undo takes both back. */
  const pickFrame = (base: string, patch: Partial<SiteContent>) => setMany({ ...patch, crop: withoutPlaces(crops, base) });


  // ── What visitors do not see yet ──
  const host = url.replace(/^https?:\/\//, "");
  const published = site.published ?? null, fresh = !site.isPublished && !site.publishedAt, off = !site.isPublished && !fresh;
  const dirty = fresh ? false : published ? changes.length > 0 : site.hasChanges;
  const logo = (() => { const v = brandView(c.brand, site.logos ?? [], site.styleAllowed !== false); return v?.icon?.url ?? v?.light?.url ?? v?.dark?.url ?? site.studio.logoUrl; })();
  const siteTitle = c.brand?.name?.text || site.studio.name;
  /** Google gets the city from the studio's settings when the website's own box is empty. */
  const seoContent = c.city?.trim() || !site.contact?.city ? c : { ...c, city: site.contact.city };
  const tasks = tasksOf(c, { photo: ph, contact: site.contact, published: site.isPublished, logo: !!logo });
  const info = { busy, fresh, off, dirty, n: changes.length };
  const status: Status = site.offline ? { kind: "bad", text: "Not visible" } : fresh ? { kind: "off", text: "Not published yet" } : off ? { kind: "wait", text: "Offline" } : { kind: "ok", text: "Online" };
  const pub: PublishState = {
    ...info, status, saving, list: changes, left: tasks.filter(t => !t.done).slice(0, 3).map(t => t.what.toLowerCase()),
    onPublish: () => void publish(true), onOnline: () => void backOnline(), onUndoOne: undoOne, onRemoveAll: () => void discard(), go: t => go(t),
  };
  const counts: Partial<Record<Tab, number>> = { albums: c.albums.length, films: (c.films ?? []).length + (ytId(c.filmUrl) ? 1 : 0), stories: (c.stories ?? []).length, packages: (c.offers ?? []).length, more: c.reviews.length + (c.faqs ?? []).length };
  const menu = { go, counts, changed: new Set(changes.map(x => x.tab)), photos: { n: site.photos.length, max: site.photoLimit } };
  const share = async () => {
    // A phone has its own share window (WhatsApp, Messenger…); elsewhere the link is copied.
    if (navigator.share && wide === false) { try { await navigator.share({ title: siteTitle, url }); } catch { /* closed */ } return; }
    void copyText(url, "Link");
  };

  // ── The page that is open ──
  const T = TABS[tab], films = c.films ?? [], stories = c.stories ?? [], faqs = c.faqs ?? [];
  const person = tab === "about" && item !== null ? teamRows[item] : undefined;
  const detail: string | null = (() => {
    if (tab === "packages") { const o = (c.offers ?? []).find(x => x.id === offer); return o ? o.name || "New package" : null; }
    if (item === null) return null;
    if (tab === "albums") return c.albums[item] ? c.albums[item].title.trim() || "New album" : null;
    if (tab === "films") return films[item] ? films[item].title.trim() || "New film" : null;
    if (tab === "stories") return stories[item] ? stories[item].title.trim() || "New story" : null;
    if (tab === "more") return moreList === "reviews" ? (c.reviews[item] ? c.reviews[item].name.trim() || "New review" : null) : faqs[item] ? faqs[item].q.trim() || "New question" : null;
    return person && !person.userId ? person.name.trim() || "New person" : null;
  })();
  const back = () => { setItem(null); setOffer(null); };
  const hasStage = !T.wide, beside = hasStage && !!wide && !view.hidden;
  const setPerson = (i: number, patch: Partial<SiteTeamMember>) => setRows(teamRows.map((y, k) => (k === i ? { ...y, ...patch } : y)));
  const pic = (p: Photo | undefined, crop: SiteCrop | undefined, icon: React.ReactNode, wideThumb?: boolean) => (
    // eslint-disable-next-line @next/next/no-img-element
    <Thumb wide={wideThumb}>{p ? <img src={small(p)} alt="" loading="lazy" className="w-full h-full object-cover" style={cropStyle(crop)} /> : icon}</Thumb>
  );
  const unusedShown = library === "unused" ? unusedList : site.photos, shownPhotos = allPhotos ? unusedShown : unusedShown.slice(0, 40);

  const body = (
    <>
      {tab === "overview" && <OverviewTab c={c} tasks={tasks} name={siteTitle} address={host} online={site.isPublished && !site.offline} logo={logo} photo={firstPhoto} go={go} onShare={() => void share()} />}
      {tab === "visitors" && <VisitorsTab active published={site.isPublished} albums={c.albums} stories={stories} offers={c.offers ?? []} />}

      {tab === "home" && (
        <HomeTab c={c} mono={mono} open={part} onOpen={setPart} view={firstView} onView={setFirstView} set={set} setMany={setMany} goTab={go}
          photos={
          <div className="px-4 grid gap-3">
            <p className="we-help">{slideshow ? "Gallery White fills the first screen with these, one after another." : "Computers and phones each have their own photos: one frame is wide, the other is tall. With more than one they change by themselves."}</p>
            <ScreenPhotos icon={<Monitor className="w-4 h-4" />} title={slideshow ? "Home screen photos" : "Computer"} shape={slideshow || heroKind === "full" ? "Wide photos, across the whole screen" : heroKind === "split" ? "Photos for half the screen, about square" : heroKind === "mid" ? "Very wide photos, 2:1 frame" : "Wide photos, 3:2 frame"} ratio={heroRatio}
              photos={deskIds.map(id => byId.get(id)!)} crop={(id, i) => seen(`slide:${id}`, heroRatio, !mono && i === 0 ? "hero0" : undefined)} first={!mono}
              empty={mono ? "Nothing chosen yet, so the site shows your album covers here." : "Nothing chosen yet."}
              onChoose={() => choose(slideshow ? "Home screen photos (wide)" : "Computer photos (wide)", deskIds, ids => mono ? set("slides", ids) : setMany({ heroPhotos: ids[0] ? [ids[0], ...(c.heroPhotos[1] && c.heroPhotos[1] !== ids[0] ? [c.heroPhotos[1]] : [])] : [], slides: ids.slice(1) }), true, mono ? 40 : 41)}
              onClear={() => mono ? set("slides", []) : setMany({ heroPhotos: [], slides: [] })}
              onAdjust={(id, i) => adjust(`slide:${id}`, id, `${slideshow || !phoneSlides.length ? "First screen" : "Computer"} photo ${i + 1}`, spots.hero(!slideshow && phoneSlides.length > 0), { old: !mono && i === 0 ? "hero0" : undefined })}
              onOrder={ids => {
                if (mono) return set("slides", ids);
                setMany({ heroPhotos: ids[0] ? [ids[0], ...(c.heroPhotos[1] && c.heroPhotos[1] !== ids[0] ? [c.heroPhotos[1]] : [])] : [], slides: ids.slice(1) });
              }} />
            {!slideshow && (
              <ScreenPhotos icon={<Smartphone className="w-4 h-4" />} title="Phone" shape={heroKind === "full" ? "Tall photos, across the whole screen" : "Tall photos, 4:5 frame"} ratio={heroTall}
                photos={phoneSlides.map(id => byId.get(id)!)} crop={id => seen(`mslide:${id}`, heroTall)} first
                empty="Nothing chosen yet, so phones show the computer photos cut to the tall frame."
                onChoose={() => choose("Phone photos (tall)", phoneSlides, ids => set("mobileSlides", ids), true, 40)}
                onClear={() => set("mobileSlides", [])}
                onAdjust={(id, i) => adjust(`mslide:${id}`, id, `Phone photo ${i + 1}`, spots.heroPhone())}
                onOrder={ids => set("mobileSlides", ids)} />
            )}
          </div>
          } />
      )}

      {tab === "about" && (person && !person.userId && item !== null ? (
        <div className="px-6 max-lg:px-5 py-5 grid gap-4">
          <Slot p={ph(person.photo)} crop={seen(`team:${person.id}`)} label="Photo" onAdjust={() => adjust(`team:${person.id}`, person.photo, `${person.name || "Team member"}: photo`, [{ where: "About", c: 1, p: 1 }], { round: true })}
            onPick={() => choose("Team member photo", person.photo ? [person.photo] : [], ids => setPerson(item, { photo: ids[0] ?? null }))} onClear={() => setPerson(item, { photo: null })} />
          <label className="grid gap-1.5"><span className="text-[13px] font-semibold text-[#4A4658]">Name</span><input className={inputCls} placeholder="Rakib Hasan" value={person.name} maxLength={80} onChange={e => setPerson(item, { name: e.target.value })} /></label>
          <label className="grid gap-1.5"><span className="text-[13px] font-semibold text-[#4A4658]">What they do</span><input className={inputCls} placeholder="Photographer, Founder…" value={person.role} maxLength={60} list="team-roles" onChange={e => setPerson(item, { role: e.target.value })} /></label>
          <datalist id="team-roles">{["Founder", "Lead photographer", "Photographer", "Cinematographer", "Lead cinematographer", "Video editor", "Photo editor", "Drone pilot", "Studio manager"].map(r => <option key={r} value={r} />)}</datalist>
          <div className="mt-3 pt-5 border-t border-[#EEEBF4]"><button type="button" onClick={() => { setItem(null); setRows(teamRows.filter((_, x) => x !== item)); say("Person deleted", true); }} className="we-btn red sm"><Trash2 className="w-4 h-4" aria-hidden />Delete this person</button></div>
        </div>
      ) : (
        <>
          <Sec title="Your story">
        <Field label="Title" hint="The first word is shown in handwriting." action={<AutofillText field="about.title" value={c.aboutTitle} onFill={v => set("aboutTitle", v)} ctx={{ events: c.events }} />}>{id => <input id={id} className={inputCls} value={c.aboutTitle} maxLength={40} onChange={e => set("aboutTitle", e.target.value)} />}</Field>
        <Field label="Text" action={<AutofillText field="about.text" value={c.aboutText} onFill={v => set("aboutText", v)} ctx={{ events: c.events }} />}>{id => <textarea id={id} className={areaCls.replace("min-h-[96px]", "min-h-[150px]")} value={c.aboutText} maxLength={900} onChange={e => set("aboutText", e.target.value)} />}</Field>
        <div className="px-4 py-3.5"><Slot p={ph(c.aboutPhoto)} crop={seen("about")} onAdjust={() => adjust("about", c.aboutPhoto, "About photo", spots.about())} label="Photo" onPick={() => choose("About photo (tall)", c.aboutPhoto ? [c.aboutPhoto] : [], ids => set("aboutPhoto", ids[0] ?? null))} onClear={() => set("aboutPhoto", null)} /></div>
          </Sec>
          <Sec title="Your team" flush help="Members of your StuPanel team come with their own name, title and photo. Others can be added by hand.">
            <div className="px-2 pb-1">
              <SwitchRow label="Open a member's page on click" hint="Clicking a member opens their own page." on={!!c.teamClick} onChange={v => set("teamClick", v)} />
              <SwitchRow label="QR code for ID cards" hint={<>Each member gets a QR code (their profile → Website).<Hint text="Scanning it opens their page and shows if they still work here." /></>} on={!!c.teamQr} onChange={v => set("teamQr", v)} />
            </div>
            <TeamRows rows={teamRows} people={people} photo={ph} crops={crops} busy={showBusy} onOrder={setRows} onMember={setMemberEdit} onPerson={setItem} onHide={id => void showMember(id, false)} onDelete={i => { setRows(teamRows.filter((_, x) => x !== i)); say("Person deleted", true); }} />
            {teamRows.length === 0 && <p className="px-6 py-6 we-help text-center border-t border-[#EEEBF4]">Nobody is on the website yet.</p>}
            <div className="px-6 max-lg:px-5 pt-4 flex flex-wrap gap-2">
              {people.some(p => !p.show) && <button type="button" onClick={() => setTeamPick(true)} className="we-btn plain sm"><Users className="w-4 h-4" aria-hidden />Choose from your team</button>}
              {(c.team ?? []).length < 200 && <button type="button" onClick={() => { const next = [...teamRows, { id: newId(), name: "", role: "", photo: null }]; setRows(next); setItem(next.length - 1); }} className="we-btn plain sm"><Plus className="w-4 h-4" aria-hidden />Add someone else</button>}
              {c.teamQr && people.length > 0 && (
                <button type="button" onClick={async () => {
                  const list = people.filter(p => p.memberId).map(p => ({ name: p.name, memberId: p.memberId!, link: `${url}/team/${p.memberId}?v=1` }));
                  try { const { qrSheet, saveFile } = await import("@/lib/member-qr"); saveFile(await qrSheet(list, site.studio.name), "team-qr-codes.pdf"); } catch { notify("Couldn't make the file", { error: true }); }
                }} className="we-btn plain sm"><Download className="w-4 h-4" aria-hidden />Everyone&apos;s QR codes (PDF)</button>
              )}
            </div>
          </Sec>
        </>
      ))}

      {tab === "albums" && (
        <ListEditor list={c.albums} max={200} noun="album" first="your first album" empty={{ id: "", title: "", tag: "", cover: null, photos: [] } as SiteAlbum} open={item} onOpen={setItem} keyOf={a => a.id || "new"}
          set={l => set("albums", l.map(a => (a.id ? a : { ...a, id: newId() })))} title={a => a.title.trim() || "New album"} sub={a => [a.tag.trim(), a.place?.trim(), `${a.photos.length} photo${a.photos.length === 1 ? "" : "s"}`].filter(Boolean).join(", ")}
          warn={a => (!a.photos.length ? "Add photos" : !a.title.trim() ? "Add a name" : undefined)} filled={a => !!(a.title.trim() || a.photos.length || a.place?.trim() || a.date || a.text?.trim())}
          icon={Images} emptyTitle="Show your first wedding" emptyText="Choose a name and a few photos. Six albums make a full Portfolio page."
          thumb={a => pic(ph(a.cover) ?? ph(a.photos[0]), seen(`album:${a.id}`), <ImagePlus className="w-4 h-4" aria-hidden />)}
          edit={(a, put, i) => {
            const cover = ph(a.cover) ?? ph(a.photos[0]), name = a.title || "this album";
            const pickPhotos = () => choose(`Photos for ${name}`, a.photos, ids => put({ photos: ids, cover: a.cover && ids.includes(a.cover) ? a.cover : ids[0] ?? null }), true, 500);
            const pickCover = () => choose(`Cover of ${name}`, a.cover ? [a.cover] : [], ids => put({ cover: ids[0] ?? null, photos: ids[0] && !a.photos.includes(ids[0]) ? [ids[0], ...a.photos].slice(0, 500) : a.photos }), false, 1, a.photos);
            return (
              <div className="grid gap-4">
                <label className="grid gap-1.5"><span className="text-[13px] font-semibold text-[#4A4658]">Album name</span><input className={inputCls} placeholder="Bride and groom’s names" value={a.title} maxLength={60} onChange={e => put({ title: e.target.value })} /></label>
                <div className="grid gap-1.5">
                  <label className="grid gap-1.5"><span className="text-[13px] font-semibold text-[#4A4658]">Category</span><input className={inputCls} placeholder="Wedding" value={a.tag} maxLength={30} onBlur={() => { const same = sameTag(a.tag, i); if (same && same !== a.tag.trim()) put({ tag: same }); }} onChange={e => put({ tag: e.target.value })} /></label>
                  {tagsBut(i).length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Use a category you already have">
                      {tagsBut(i).map(t => <button key={t} type="button" aria-pressed={t.toLowerCase() === a.tag.trim().toLowerCase()} onClick={() => put({ tag: t })} className={cn("h-8 max-lg:h-10 px-3 rounded-full text-[13px] font-semibold border transition-colors", t.toLowerCase() === a.tag.trim().toLowerCase() ? "bg-[#EEE8FD] border-transparent text-[#5B3FD0]" : "bg-white border-[#E4E0EC] text-[#4A4658] hover:bg-[#F1EEF8]")}>{t}</button>)}
                    </div>
                  )}
                </div>
                <div className="grid gap-2">
                  <div className="flex justify-between items-baseline"><span className="text-[13px] font-semibold text-[#4A4658]">Photos</span><span className="we-cap">{a.photos.length ? `${a.photos.length} photo${a.photos.length === 1 ? "" : "s"}, the cover first` : ""}</span></div>
                  <div className="grid grid-cols-3 @[560px]:grid-cols-4 gap-2.5">
                    {cover && (
                      <button type="button" onClick={pickCover} aria-label={`Change the cover of ${name}`} className="relative aspect-[3/4] rounded-[10px] overflow-hidden bg-[#F1EEF8]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={small(cover)} alt="" className="w-full h-full object-cover" style={cropStyle(seen(`album:${a.id}`, 3 / 4))} /><span className="we-pill absolute left-1.5 bottom-1.5 bg-white !h-[22px] text-[#17151F]">Cover</span>
                      </button>
                    )}
                    {a.photos.filter(id => id !== cover?.id && byId.has(id)).slice(0, 7).map(id => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={id} src={small(byId.get(id)!)} alt="" loading="lazy" className="w-full aspect-[3/4] rounded-[10px] object-cover" />
                    ))}
                    <button type="button" onClick={pickPhotos} className="aspect-[3/4] rounded-[10px] border-[1.5px] border-dashed border-[#C9C3DA] hover:bg-[#EEE8FD] text-[#5B3FD0] text-[13px] font-semibold flex flex-col items-center justify-center gap-1 text-center px-1"><ImagePlus className="w-5 h-5" aria-hidden />{a.photos.length > 8 ? `All ${a.photos.length}` : a.photos.length ? "Add or change" : "Add photos"}</button>
                  </div>
                  {cover && <div className="flex gap-2 flex-wrap mt-1"><button type="button" onClick={pickCover} className="we-btn plain sm"><Images className="w-4 h-4" aria-hidden />Change cover</button><button type="button" onClick={() => adjust(`album:${a.id}`, cover.id, `Cover of ${name}`, spots.album(a.id))} className="we-btn plain sm"><Crop className="w-4 h-4" aria-hidden />Adjust cover</button></div>}
                </div>
                <div className="grid gap-4 pt-5 border-t border-[#EEEBF4]">
                  <div><h3 className="text-[15px] font-semibold">About this day <span className="font-normal text-[#6B6680]">(optional)</span></h3><p className="we-help mt-0.5">Shown at the top of the album. It also helps Google find it.</p></div>
                  <div className="grid grid-cols-1 @[430px]:grid-cols-2 gap-4">
                    <label className="grid gap-1.5"><span className="text-[13px] font-semibold text-[#4A4658]">Place</span><input className={inputCls} placeholder={`Venue, ${c.city?.trim() || site.contact?.city || "Feni"}`} value={a.place ?? ""} maxLength={80} onChange={e => put({ place: e.target.value || undefined })} /></label>
                    <label className="grid gap-1.5"><span className="text-[13px] font-semibold text-[#4A4658]">Date</span><input className={inputCls} type="date" value={a.date ?? ""} onChange={e => put({ date: e.target.value || undefined })} /></label>
                  </div>
                  <div className="grid gap-1.5">
                    <div className="flex items-end justify-between gap-3 min-h-8"><label htmlFor={`words-${a.id}`} className="text-[13px] font-semibold text-[#4A4658] pb-0.5">A few words</label>
                      {a.title.trim() && <AutofillText field="album.text" value={a.text ?? ""} onFill={v => put({ text: v })} ctx={{ album: a.title, place: a.place, month: monthOf(a.date), category: a.tag, city: c.city }} />}</div>
                    <textarea id={`words-${a.id}`} className={areaCls} placeholder="Two or three lines: the venue, the colours, a moment you remember." value={a.text ?? ""} maxLength={1200} onChange={e => put({ text: e.target.value || undefined })} />
                    <span className="we-cap">Write the family&apos;s details only with their permission.</span>
                  </div>
                </div>
              </div>
            );
          }} />
      )}

      {tab === "films" && (
        <>
          {detail === null && <Sec title="Main film" help="Shown big on Home and first on the Films page. Leave the link empty to hide it.">
        <Field label="YouTube link" hint={badFilm(c.filmUrl)}>{id => <input id={id} className={inputCls} inputMode="url" placeholder="https://youtu.be/…" value={c.filmUrl} maxLength={200} onChange={e => set("filmUrl", e.target.value)} />}</Field>
        <Field label="Film name" action={<AutofillText field="film.title" value={c.filmTitle} onFill={v => set("filmTitle", v)} ctx={{ events: c.events }} />}>{id => <input id={id} className={inputCls} placeholder="The couple’s wedding film" value={c.filmTitle} maxLength={80} onChange={e => set("filmTitle", e.target.value)} />}</Field>
        <div className="px-4 py-3.5"><Slot p={ph(c.filmPhoto)} crop={seen("film")} onAdjust={() => adjust("film", c.filmPhoto, "Film cover", spots.film(true))} label="Cover photo" onPick={() => choose("Film cover (wide)", c.filmPhoto ? [c.filmPhoto] : [], ids => set("filmPhoto", ids[0] ?? null))} onClear={() => set("filmPhoto", null)} /></div>
        {!c.filmPhoto && ytId(c.filmUrl) && <div className="px-4 pb-3.5"><FramePick vid={ytId(c.filmUrl)!} value={c.filmFrame ?? 0} onPick={n => pickFrame("filmf", { filmFrame: n })} name={c.filmTitle || "the film"} crop={seen("filmf", 16 / 9)} onAdjust={() => adjustYt("filmf", ytId(c.filmUrl)!, c.filmFrame ?? 0, `Picture of ${c.filmTitle || "the film"}`)} /></div>}
          </Sec>}
          {detail === null && <Sec title="More films" flush help="On the Films page, under the main film. Without a cover of your own, a picture from the film is used."><span className="block h-3" /></Sec>}
          <div className={detail === null ? "border-t border-[#EEEBF4]" : undefined}>
          <ListEditor list={films} max={200} noun="film" first="another film" empty={{ url: "", title: "", id: "" } as (typeof films)[number]} open={item} onOpen={setItem} set={l => set("films", l)}
            title={f => f.title.trim() || (ytId(f.url) ? "Film without a name" : "New film")} sub={f => f.url.trim() || "No link yet"} warn={f => (ytId(f.url) ? undefined : f.url.trim() ? "This is not a YouTube film" : "Add a YouTube link")} filled={f => !!(f.url.trim() || f.title.trim() || f.cover)}
            icon={Clapperboard} emptyTitle="Add more films" emptyText="Paste the YouTube links of your trailers and films."
            thumb={f => { const p = ph(f.cover), vid = ytId(f.url); return p ? pic(p, vid ? seen(`filmc:${vid}`, 16 / 9) : undefined, null, true) : (
              // eslint-disable-next-line @next/next/no-img-element
              <Thumb wide>{vid ? <img src={`https://i.ytimg.com/vi/${vid}/${f.frame ? `mq${f.frame}` : "mqdefault"}.jpg`} alt="" loading="lazy" className="w-full h-full object-cover" style={cropStyle(seen(`filmf:${vid}`, 16 / 9))} /> : <Clapperboard className="w-4 h-4" aria-hidden />}</Thumb>
            ); }}
            edit={(f, put, i) => {
              const vid = ytId(f.url), name = f.title || `film ${i + 1}`;
              return (
                <div className="grid gap-4">
                  <div className="grid gap-1.5"><label className="grid gap-1.5"><span className="text-[13px] font-semibold text-[#4A4658]">YouTube link</span><input className={inputCls} placeholder="https://youtu.be/…" value={f.url} maxLength={200} inputMode="url" onChange={e => put({ url: e.target.value })} /></label>{badFilm(f.url)}</div>
                  <label className="grid gap-1.5"><span className="text-[13px] font-semibold text-[#4A4658]">Film name</span><input className={inputCls} placeholder="The couple’s wedding film" value={f.title} maxLength={80} onChange={e => put({ title: e.target.value })} /></label>
                  <div className="flex flex-wrap gap-x-5 gap-y-3 items-start">
                    <Slot p={ph(f.cover)} crop={vid ? seen(`filmc:${vid}`) : undefined} label="Cover photo" onAdjust={vid ? () => adjust(`filmc:${vid}`, f.cover, `Cover of ${name}`, spots.film()) : undefined}
                      onPick={() => choose(`Cover of ${name} (wide)`, f.cover ? [f.cover] : [], ids => put({ cover: ids[0] ?? null }))} onClear={() => put({ cover: null })} />
                    {!ph(f.cover) && vid && <div className="flex-1 min-w-[230px]"><FramePick vid={vid} value={f.frame ?? 0} onPick={n => pickFrame(`filmf:${vid}`, { films: films.map((x, k) => (k === i ? { ...x, frame: n } : x)) })} name={name} crop={seen(`filmf:${vid}`, 16 / 9)} onAdjust={() => adjustYt(`filmf:${vid}`, vid, f.frame ?? 0, `Picture of ${name}`)} /></div>}
                  </div>
                </div>
              );
            }} />
          </div>
        </>
      )}

      {tab === "stories" && (
        <ListEditor list={stories} max={200} noun="story" plural="stories" first="your first story" empty={{ id: "", title: "", date: "", cover: null, text: "" } as (typeof stories)[number]} open={item} onOpen={setItem} keyOf={x => x.id || "new"}
          set={l => set("stories", l.map(x => (x.id ? x : { ...x, id: newId() })))} title={x => x.title.trim() || "New story"} sub={x => x.text.trim().slice(0, 120) || "No text yet"}
          warn={x => (x.title.trim() && x.text.trim() ? undefined : "Shown when it has a title and text")} filled={x => !!(x.title.trim() || x.text.trim() || x.cover)}
          icon={BookOpen} emptyTitle="Write your first story" emptyText="A few lines about a wedding you covered are enough."
          thumb={x => pic(ph(x.cover), seen(`story:${x.id}`), <BookOpen className="w-4 h-4" aria-hidden />)}
          edit={(x, put) => (
            <div className="grid gap-4">
              <label className="grid gap-1.5"><span className="text-[13px] font-semibold text-[#4A4658]">Title</span><input className={inputCls} placeholder="A winter wedding story" value={x.title} maxLength={100} onChange={e => put({ title: e.target.value })} /></label>
              <label className="grid gap-1.5"><span className="text-[13px] font-semibold text-[#4A4658]">Date</span><input className={inputCls} placeholder="" value={x.date} maxLength={10} type="date" onChange={e => put({ date: e.target.value })} /></label>
              <label className="grid gap-1.5"><span className="text-[13px] font-semibold text-[#4A4658]">Text</span><textarea className={areaCls.replace("min-h-[96px]", "min-h-[220px]")} placeholder="Write the story. An empty line starts a new paragraph." value={x.text} maxLength={4000} onChange={e => put({ text: e.target.value })} /></label>
              <Slot p={ph(x.cover)} crop={seen(`story:${x.id}`)} onAdjust={() => adjust(`story:${x.id}`, x.cover, "Story cover", spots.story(x.id))} label="Cover photo" onPick={() => choose("Story cover (wide)", x.cover ? [x.cover] : [], ids => put({ cover: ids[0] ?? null }))} onClear={() => put({ cover: null })} />
            </div>
          )} />
      )}

      {tab === "packages" && <PackagesTab c={c} setMany={setMany} photo={ph} choose={choose} adjust={(id, photo, title) => adjust(`offer:${id}`, photo, title, spots.offer(id))} published={site.isPublished} link={path => `${url}${path}`} openPicker={addPackage} open={offer} onOpen={setOffer} />}

      {tab === "more" && (
        <>
          {detail === null && <div className="px-6 max-lg:px-5 py-4 border-b border-[#EEEBF4]"><Pick2 label="Reviews or questions" value={moreList} onPick={v => { setItem(null); setMoreList(v); }} options={[["reviews", `Reviews (${c.reviews.length})`], ["faqs", `Questions (${faqs.length})`]]} /></div>}
          {moreList === "reviews" ? (
            <ListEditor key="r" list={c.reviews} max={8} noun="review" first="your first review" empty={{ text: "", name: "" }} set={l => set("reviews", l)} open={item} onOpen={setItem}
              title={r => r.name.trim() || "New review"} sub={r => r.text.trim() || "No words yet"} warn={r => (!r.text.trim() ? "Write what they said" : !r.name.trim() ? "Add the client's name" : undefined)} filled={r => !!(r.text.trim() || r.name.trim())}
              icon={MessageSquareQuote} emptyTitle="Add what a client said" emptyText="Use real words from your clients, with their permission. Up to eight."
              edit={(r, put) => (
                <div className="grid gap-4">
                  <label className="grid gap-1.5"><span className="text-[13px] font-semibold text-[#4A4658]">Client name</span><input className={inputCls} placeholder="Tania Rahman" value={r.name} maxLength={60} onChange={e => put({ name: e.target.value })} /></label>
                  <label className="grid gap-1.5"><span className="text-[13px] font-semibold text-[#4A4658]">What they said</span><textarea className={areaCls} placeholder="What the client said" value={r.text} maxLength={400} onChange={e => put({ text: e.target.value })} /></label>
                </div>
              )} />
          ) : (
            <ListEditor key="q" list={faqs} max={200} noun="question" first="your first question" empty={{ q: "", a: "" }} set={l => set("faqs", l)} open={item} onOpen={setItem}
              title={f => f.q.trim() || "New question"} sub={f => f.a.trim() || "No answer yet"} warn={f => (f.q.trim() && f.a.trim() ? undefined : "Shown when it has an answer")} filled={f => !!(f.q.trim() || f.a.trim())}
              icon={MessageSquareQuote} emptyTitle="Answer what people always ask" emptyText="How to book, how much is the advance, when the photos are ready."
              extraAdd={faqs.length < 200 ? <AutofillAdd field="faq" max={200} ctx={{ events: c.events }} have={faqs.map(f => f.q)} onAdd={v => set("faqs", [...faqs.filter(f => f.q.trim() || f.a.trim()), { q: v.a, a: v.b }].slice(0, 200))} /> : undefined}
              edit={(f, put) => (
                <div className="grid gap-4">
                  <label className="grid gap-1.5"><span className="text-[13px] font-semibold text-[#4A4658]">Question</span><input className={inputCls} placeholder="How do we book a date?" value={f.q} maxLength={160} onChange={e => put({ q: e.target.value })} /></label>
                  <label className="grid gap-1.5"><span className="text-[13px] font-semibold text-[#4A4658]">Answer</span><textarea className={areaCls} placeholder="Answer" value={f.a} maxLength={800} onChange={e => put({ a: e.target.value })} /></label>
                </div>
              )} />
          )}
        </>
      )}

      {tab === "contact" && <>
        <Sec title="Reach you" help="Empty boxes use the phone, email and address from your studio settings.">
        <Field label="Phone">{id => <input id={id} placeholder={site.contact?.phone || undefined} className={inputCls} inputMode="tel" value={c.phone} maxLength={30} onChange={e => set("phone", e.target.value)} />}</Field>
        <Field label="WhatsApp number" hint={!c.whatsapp.trim() && (c.phone || site.contact?.phone) ? `Empty: the WhatsApp button opens ${c.phone || site.contact?.phone}.` : undefined}>{id => <input id={id} className={inputCls} inputMode="tel" value={c.whatsapp} maxLength={30} onChange={e => set("whatsapp", e.target.value)} />}</Field>
        <Field label="Email">{id => <input id={id} placeholder={site.contact?.email || undefined} className={inputCls} inputMode="email" value={c.email} maxLength={120} onChange={e => set("email", e.target.value)} />}</Field>
        <Field label="Address">{id => <input id={id} placeholder={site.contact?.address || undefined} className={inputCls} value={c.address} maxLength={200} onChange={e => set("address", e.target.value)} />}</Field>
        <Field label="Open hours" action={<AutofillText field="contact.hours" value={c.hours} onFill={v => set("hours", v)} ctx={{ events: c.events }} />}>{id => <input id={id} className={inputCls} placeholder="Sat to Thu, 10 am to 8 pm" value={c.hours} maxLength={80} onChange={e => set("hours", e.target.value)} />}</Field>
        </Sec>
        <Sec title="Where you work" id="towns" help="People search with a place, like “wedding photographer Feni”. It goes into your Google titles, and the towns also show on your Contact page.">
        <Field label="Your city">{id => <input id={id} className={inputCls} placeholder={site.contact?.city || "Feni"} value={c.city ?? ""} maxLength={40} onChange={e => set("city", e.target.value || undefined)} />}</Field>
        <Field label="Other towns you cover" hint={`Up to ${MAX_AREAS}. Only towns you really travel to.`}>{id => <TownsInput id={id} value={c.areas ?? []} city={c.city?.trim() || site.contact?.city} onChange={l => set("areas", l.length ? l : undefined)} />}</Field>
        </Sec>
        <Sec title="Social pages">
        <Field label="Facebook page">{id => <input id={id} className={inputCls} inputMode="url" placeholder="https://facebook.com/…" value={c.facebook} maxLength={200} onChange={e => set("facebook", e.target.value)} />}</Field>
        <Field label="Instagram">{id => <input id={id} className={inputCls} inputMode="url" placeholder="https://instagram.com/…" value={c.instagram} maxLength={200} onChange={e => set("instagram", e.target.value)} />}</Field>
        <Field label="YouTube channel">{id => <input id={id} className={inputCls} inputMode="url" placeholder="https://youtube.com/…" value={c.youtube} maxLength={200} onChange={e => set("youtube", e.target.value)} />}</Field>
        </Sec>
        <Sec title="Bottom of every page">
        <Field label="One line about the studio (footer)" action={<AutofillText field="footer.line" value={c.footerLine} onFill={v => set("footerLine", v)} ctx={{ events: c.events }} />}>{id => <input id={id} className={inputCls} value={c.footerLine} maxLength={160} onChange={e => set("footerLine", e.target.value)} />}</Field>
        </Sec>
      </>}

      {tab === "legal" && (() => {
        const kind = legalList, key = kind === "terms" ? "termsText" : "privacyText", val = c[key] ?? "", label = kind === "terms" ? "Terms" : "Privacy";
        return (
          <div className="px-6 max-lg:px-5 py-4 grid gap-3.5">
            <Pick2 label="Which page" value={legalList} onPick={setLegalList} options={[["terms", "Terms"], ["privacy", "Privacy"]]} />
            <textarea key={kind} aria-label={`${label} page text`} className={areaCls.replace("min-h-[96px]", "min-h-[380px]")} value={val} maxLength={LEGAL_MAX}
              placeholder={`## Bookings\nYour date is held once the advance is paid.\n\n## Payments\n- Advance: 50% to book the date\n- The rest: on the wedding day`} onChange={e => set(key, e.target.value)} />
            <p className="we-help flex justify-between gap-4"><span>Start a line with ## for a heading, or with - for a point. An empty box shows StuPanel&apos;s standard words.</span><span className="tabular-nums flex-none">{val.length.toLocaleString("en-US")} / {LEGAL_MAX.toLocaleString("en-US")}</span></p>
            <AdvanceMismatch what={`Your ${label.toLowerCase()} page`} text={val} onFix={v => set(key, v)} />
            <div className="flex flex-wrap items-center gap-2">
              <AutofillText field={`legal.${kind}`} value={val} onFill={v => set(key, v)} ctx={{ events: c.events }} />
              {!val.trim() ? <button type="button" onClick={() => set(key, standardLegal(kind, site.studio.name))} className="we-btn plain sm">Start from the standard words</button>
                : <button type="button" onClick={() => { set(key, ""); say("Back to the standard words", true); }} className="we-btn plain sm">Use the standard words</button>}
            </div>
          </div>
        );
      })()}

      {tab === "design" && (
        <LookTab now={{ theme: site.theme, style: c.style, fonts: c.fonts }} own={site.fonts ?? []} styled={site.styleAllowed !== false} designs={site.designs ?? []}
          studio={{ name: siteTitle, script: c.script, headline: c.headline, photo: firstPhoto && small(firstPhoto) }}
          onDesign={setLook} onDesigns={designs => { if (live.current) put({ ...live.current, designs }); }} />
      )}
      {tab === "layout" && <>
        <LayoutTab theme={site.theme} style={c.style} styled={site.styleAllowed !== false} onChange={(style, key) => setDesign({ style }, key)} />
        <Sec title="Order of the Home page parts" help="Albums, films, packages, reviews: which come first, and which are left out."><div className="px-4 pb-2"><button type="button" onClick={() => { go("home"); setPart(null); }} className="we-btn plain sm">Open Home page</button></div></Sec>
      </>}
      {tab === "colours" && <ColoursTab theme={site.theme} style={c.style} styled={site.styleAllowed !== false} onChange={(style, key) => setDesign({ style }, key)} />}
      {tab === "brand" && (
        <BrandTab brand={c.brand} logos={site.logos ?? []} studio={site.studio} theme={site.theme} style={c.style} showLogo={c.showLogo} styled={site.styleAllowed !== false} fonts={site.fontsAllowed ? site.fonts : undefined}
          onChange={setBrand} onLogos={logos => { if (live.current) put({ ...live.current, logos }); }} />
      )}
      {tab === "fonts" && (
        <FontsTab fonts={c.fonts} style={c.style} theme={site.theme} own={site.fonts ?? []} styled={site.styleAllowed !== false} canUpload={!!site.fontsAllowed} headline={c.headline}
          onChange={setDesign} onOwn={fonts => { if (live.current) put({ ...live.current, fonts }); }} />
      )}
      {tab === "words" && <WordsTab content={c} theme={site.theme} focus={wordFocus} onWords={(words, key) => setDesign({ words }, key)} onLang={lang => setDesign({ lang }, "words.lang")} onText={(k, v) => set(k, v)} onFocusWord={showText} />}

      {tab === "address" && <>
        <Sec title="Website address" help={site.publishedAt ? "Free with StuPanel. Changing it needs a code from the studio owner's email." : "Free with StuPanel. The link works after you publish."}>
        <Field label="Your website link" hint={slugNote && slug !== site.slug ? <span className={slugNote.ok ? "text-[#187A42]" : "text-[#C2304F]"}>{slugNote.message}</span> : editSlug ? "Small letters, numbers and dashes." : undefined}>
          {id => (
            <div className="flex gap-2 items-center flex-wrap">
              <div className="flex items-center flex-1 min-w-[220px]">
                {!SITE_SUBDOMAINS && <span className="text-[13px] text-[#6B6680] mr-1.5 hidden sm:inline">{origin.replace(/^https?:\/\//, "")}/site/</span>}
                <input id={id} className={cn(inputCls, !editSlug && "bg-[#F7F5FB] text-[#4A4658]")} value={slug} maxLength={40} autoCapitalize="none" spellCheck={false}
                  readOnly={!editSlug} onChange={e => { setSlugNote(null); setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "")); }} />
                {SITE_SUBDOMAINS && <span className="text-[13px] text-[#6B6680] ml-1.5 hidden sm:inline">.stupanel.com</span>}
              </div>
              {editSlug
                ? <>
                  <button type="button" disabled={busy || slug === site.slug || !slugNote?.ok} onClick={startSlugChange} className="h-11 px-4 rounded-[12px] bg-[#17151F] disabled:opacity-40 text-white text-sm font-semibold">Use this address</button>
                  <button type="button" onClick={() => { setSlug(site.slug); setSlugNote(null); setEditSlug(false); }} className="h-11 px-3.5 rounded-[12px] bg-[#F5F3FA] hover:bg-[#EEEBF4] text-sm font-semibold">Cancel</button>
                </>
                : <>
                  <button type="button" onClick={() => setEditSlug(true)} className="h-11 px-3.5 rounded-[12px] bg-[#F5F3FA] hover:bg-[#EEEBF4] text-sm font-semibold">Change address</button>
                  <button type="button" onClick={() => { void copyText(url, "Link"); }} className="h-11 px-3.5 rounded-[12px] bg-[#F5F3FA] hover:bg-[#EEEBF4] text-sm font-semibold inline-flex items-center gap-1.5"><Copy className="w-4 h-4" />Copy</button>
                  {site.isPublished && <a href={url} target="_blank" rel="noopener noreferrer" className="h-11 px-3.5 rounded-[12px] bg-[#F5F3FA] hover:bg-[#EEEBF4] text-sm font-semibold inline-flex items-center gap-1.5"><ExternalLink className="w-4 h-4" />Open</a>}
                </>}
            </div>
          )}
        </Field>
        </Sec>
        <Sec title="Your own domain" help={dom?.domain ? undefined : "Have a domain like yourstudio.com? Connect it and your website opens there. Your stupanel.com address keeps working and sends visitors to it."}>
        {!dom ? <div className="px-4 py-6 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-[#9A94AE]" /></div>
          : !dom.allowed ? <p className="px-4 py-3.5 text-[13px] text-[#6B6680]">Your plan doesn&apos;t include your own domain.</p>
          : !dom.domain ? (
            <Field label="Your domain" hint="Buy it from a domain company (Namecheap, GoDaddy, a .com.bd seller…) first. Type it without https://">
              {id => (
                <div className="flex gap-2 flex-wrap">
                  <input id={id} className={cn(inputCls, "flex-1 min-w-[220px]")} value={domInput} placeholder="yourstudio.com" autoCapitalize="none" spellCheck={false} inputMode="url"
                    onChange={e => setDomInput(e.target.value.trim().toLowerCase())} onKeyDown={e => { if (e.key === "Enter" && domInput) void connectDomain(); }} />
                  <button type="button" disabled={!domInput || !!domBusy} onClick={connectDomain} className="h-11 px-4 rounded-[12px] bg-[#17151F] disabled:opacity-40 text-white text-sm font-semibold inline-flex items-center gap-2">{domBusy === "connect" && <Loader2 className="w-4 h-4 animate-spin" />}Connect</button>
                </div>
              )}
            </Field>
          ) : (
            <div className="px-4 py-3.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-[15px] text-[#17151F] break-all">{dom.domain}</span>
                {domWorks
                  ? <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-[#E7F6EC] text-[#187A42]"><Check className="w-3.5 h-3.5" />Working</span>
                  : dom.state === "live" ? <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-[#FDECEF] text-[#A3243F]">Stopped working</span>
                  : <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-[#FFF4E5] text-[#B45309]"><Loader2 className="w-3.5 h-3.5" />Waiting for the records</span>}
                {domWorks && <a href={`https://${dom.domain}`} target="_blank" rel="noopener noreferrer" className="ml-auto h-9 px-3 rounded-[10px] bg-[#F5F3FA] hover:bg-[#EEEBF4] text-[13px] font-semibold inline-flex items-center gap-1.5"><ExternalLink className="w-4 h-4" />Open</a>}
              </div>
              {domWorks
                ? <p className="text-[13px] text-[#4A4658] mt-1.5">Your website opens at <b>{dom.domain}</b>{dom.twin ? <> (and <b>{dom.twin}</b>)</> : null}. {site.slug}.stupanel.com sends visitors there. Keep the records at your domain company as they are.</p>
                : <DomainGuide dom={{ ...dom, domain: dom.domain }} studioName={site.studio.name} address={url.replace(/^https?:\/\//, "")} busy={domBusy === "check"} onCheck={checkDomain} />}
              <div className="mt-3 flex gap-2 flex-wrap">
                <button type="button" disabled={!!domBusy} onClick={() => { setDomCode(""); setDomStep("warn"); }} className="h-10 px-4 rounded-full border border-[#F3C9D2] text-[13px] font-semibold text-[#C2304F] hover:bg-[#FFF1F4] disabled:opacity-50">Disconnect domain</button>
              </div>
            </div>
          )}
        </Sec>
        <Sec title="Online or offline" help="Offline, visitors see that the website is not here. Nothing is deleted.">
          <div className="px-4 py-3.5 flex flex-wrap items-center gap-3">
            <StatusPill s={status} />
            <span className="we-help flex-1 basis-[200px]">{site.offline ? "Visitors can't see it now." : site.isPublished && site.publishedAt ? `Last published ${new Date(site.publishedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}` : fresh ? "Publish when you are ready. Bookings from the website go to your Leads." : "You took it offline. Putting it online shows what visitors saw before."}</span>
            {site.isPublished ? <button type="button" disabled={busy} onClick={() => publish(false)} className="we-btn red sm">Take the website offline</button>
              : off && <button type="button" disabled={busy} onClick={() => void backOnline()} className="we-btn plain sm">Put it online</button>}
          </div>
        </Sec>
      </>}
      {tab === "seo" && (
        <SeoTab content={seoContent} studio={site.studio} onOpen={go} url={url} allowed={site.seoAllowed !== false} photo={ph} onChange={seo => set("seo", seo)}
          onChoosePicture={() => choose("Share picture (wide works best)", c.seo?.image ? [c.seo.image] : [], ids => set("seo", { ...(c.seo ?? { title: "", description: "", image: null, pages: {}, google: "", bing: "", hidden: false }), image: ids[0] ?? null }))} />
      )}
      {tab === "tracking" && <TrackingTab content={c} allowed={site.trackingAllowed !== false} onChange={t => set("tracking", t)} slug={site.slug} published={site.isPublished} />}

      {tab === "photos" && (
        <div className="grid gap-5 max-w-[1060px]">
          {site.photos.length > site.photoLimit && (
            <Warn><b>Your plan shows {site.photoLimit.toLocaleString("en-US")} photos on the website.</b> You have {site.photos.length.toLocaleString("en-US")}: visitors see the first {site.photoLimit.toLocaleString("en-US")} in page order, the rest stay here, hidden. Remove some, or move to a bigger plan, and they all show again.</Warn>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Pick2 label="Which photos" value={library} onPick={v => { setLibrary(v); setAllPhotos(false); }} className="!bg-[#E9E5F2]" options={[["all", `All (${site.photos.length})`], ["unused", `Not used (${unusedList.length})`]]} />
            {library === "unused" && unusedList.length > 0 && <button type="button" disabled={busy} onClick={() => cleanup(unusedList.length, unusedMb)} className="we-btn red ml-auto"><Trash2 className="w-4 h-4" aria-hidden />Delete all {unusedList.length} ({unusedMb})</button>}
          </div>
          {library === "unused" && <p className="we-help">{unusedList.length ? `These are not used anywhere on your website. Photos nobody uses are removed for good after ${unusedDays} days, to save space.` : "Every photo here is used on your website."}</p>}
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={e => upload(e.target.files)} />
          <div className="grid grid-cols-3 sm:grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2.5 sm:gap-4">
            <button type="button" disabled={!!uploading} onClick={() => fileRef.current?.click()} className="aspect-square rounded-[14px] border-[1.5px] border-dashed border-[#C9C3DA] hover:border-[#7D5CEF] bg-white text-[#5B3FD0] flex flex-col items-center justify-center gap-1.5 text-[13px] font-semibold">
              {uploading ? <><Loader2 className="w-5 h-5 animate-spin" aria-hidden />{uploading.done} of {uploading.total}</> : <><ImagePlus className="w-5 h-5" aria-hidden />Add photos</>}
            </button>
            {shownPhotos.map(p => (
              <div key={p.id} className="relative aspect-square rounded-[14px] overflow-hidden group bg-[#F1EEF8]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={small(p)} alt="" loading="lazy" className="w-full h-full object-cover" style={{ backgroundImage: `url(${p.blur})`, backgroundSize: "cover" }} />
                {unusedIds.has(p.id) && <span className="absolute left-1.5 bottom-1.5 right-1.5 px-1.5 py-1 rounded-[8px] bg-black/70 text-white text-[12px] leading-tight font-semibold text-center">{library === "unused" ? daysLeft(p) : "Not used"}</span>}
                <button type="button" onClick={() => removePhoto(p)} aria-label="Remove this photo" title="Remove this photo" className="absolute top-1.5 right-1.5 w-9 h-9 rounded-full bg-black/60 text-white flex items-center justify-center lg:opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"><Trash2 className="w-4 h-4" aria-hidden /></button>
              </div>
            ))}
          </div>
          {unusedShown.length > shownPhotos.length && <button type="button" onClick={() => setAllPhotos(true)} className="we-btn plain justify-self-center">Show all {unusedShown.length} photos</button>}
        </div>
      )}
    </>
  );

  return (
    <EditorCtx.Provider value={editorCtx}>
    <div className="we we-app">
      <SideMenu tab={tab} {...menu} />
      <div className="we-main relative">
        <TopBar p={pub} url={url} slug={site.slug} onCopy={() => void copyText(url, "Link")} undoable={undoable} onUndo={undo} open={pubOpen && !!wide} setOpen={setPubOpen} />
        {clash && (
          <Alert title="Your website was changed in another window" actions={<><button type="button" onClick={() => void newest()} className="we-btn plain sm">Show the newest</button><button type="button" onClick={() => void flush(true)} className="we-btn quiet sm">Keep what is on this screen</button></>}>
            It may be your phone, another tab or another owner. Your last changes here are not saved yet. Which one should stay?
          </Alert>
        )}
        {site.offline && (
          <Alert red title="Visitors can't see your website right now">
            {site.offline === "admin" ? <>StuPanel has taken it offline.{site.offlineNote ? ` Note: ${site.offlineNote}` : ""} Please contact StuPanel support.</>
              : site.offline === "unpaid" ? <>Your StuPanel plan has ended. It comes back as soon as the plan is paid.</>
              : site.offline === "plan" ? <>A studio website is not part of your plan. <PlanLink /></>
              : <>Your studio is closed. It comes back if the studio is opened again.</>}
          </Alert>
        )}

        {/* Phones: the website itself, then the list of its pages */}
        <div className={cn("lg:hidden", !atMenu && "hidden")}>
          <div className="flex items-center gap-3 mb-4 px-1"><h1 className="we-title !text-[24px] !leading-[30px] flex-1">Website</h1><button type="button" onClick={() => go("address")} aria-label={`${status.text}. Open Address & domain`}><StatusPill s={status} /></button></div>
          <div className="we-box flex items-center pl-4 pr-1.5 py-1 mb-5">
            <a href={site.isPublished ? url : `/site/${site.slug}?preview=1`} target="_blank" rel="noopener noreferrer" className="flex-1 min-w-0 py-3 font-semibold truncate">{host}</a>
            <button type="button" className="we-ico" onClick={() => void copyText(url, "Link")} aria-label="Copy the link"><Copy className="w-[18px] h-[18px]" aria-hidden /></button>
            {site.isPublished && <button type="button" className="we-ico" onClick={() => void share()} aria-label="Share the link"><Share2 className="w-[18px] h-[18px]" aria-hidden /></button>}
          </div>
          <PhoneMenu tab={null} {...menu} />
        </div>

        <div className={cn("we-body", atMenu && "max-lg:hidden")}>
          {T.wide ? (
            <div className="we-wide" key={tab}>
              <div className="flex items-start gap-1 mb-5 lg:mb-7">
                <button type="button" onClick={() => setAtMenu(true)} aria-label="Back to all pages" className="we-ico lg:hidden -ml-2 -mt-1.5"><ArrowLeft className="w-5 h-5" aria-hidden /></button>
                <div className="min-w-0 flex-1"><h1 className="we-title lg:!text-[24px] lg:!leading-[30px]">{T.name}</h1><p className="we-help lg:!text-[14px] mt-1">{T.help}</p></div>
              </div>
              <div className={tab === "overview" || tab === "visitors" || tab === "photos" ? "max-w-[1060px]" : "we-widein"}>{body}</div>
            </div>
          ) : (
            <div className="we-work relative flex-none max-lg:!w-full" style={{ width: beside ? `clamp(340px, ${view.work ?? 416}px, calc(100% - 340px))` : "100%" }}>
              <div className="we-head">
                {detail !== null ? (
                  <div className="flex items-center gap-1.5 -ml-2.5"><button type="button" onClick={back} aria-label={`Back to ${T.name}`} className="we-ico"><ArrowLeft className="w-5 h-5" aria-hidden /></button><h1 className="we-title truncate">{detail}</h1></div>
                ) : (
                  <div className="flex items-start gap-3">
                    <button type="button" onClick={() => setAtMenu(true)} aria-label="Back to all pages" className="we-ico lg:hidden -ml-2.5 -mr-2 -mt-2"><ArrowLeft className="w-5 h-5" aria-hidden /></button>
                    <h1 className="we-title min-w-0 flex-1">{T.name}</h1>
                    <span ref={setSlot} className="flex-none empty:hidden -my-1 max-lg:-my-2" />
                    {view.hidden && <button type="button" onClick={() => putView({ hidden: false })} className="we-btn plain sm hidden lg:inline-flex"><Eye className="w-4 h-4" aria-hidden />Show the preview</button>}
                  </div>
                )}
                {detail === null && <p className="we-help mt-1">{T.help}</p>}
              </div>
              <div ref={work} className="we-scroll @container" key={tab}>{body}</div>
              {beside && (
                <div role="separator" aria-orientation="vertical" aria-label="Width of the settings" aria-valuenow={view.work ?? 416} aria-valuemin={340} aria-valuemax={1200} tabIndex={0} title="Drag to make the settings wider or narrower. Press twice for the usual width."
                  onPointerDown={e => { if (e.button) return; e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); setDragging({ x: e.clientX, w: e.currentTarget.parentElement!.offsetWidth }); }}
                  onPointerMove={e => { if (dragging) putView({ work: Math.max(340, dragging.w + e.clientX - dragging.x) }, false); }}
                  onPointerUp={e => { if (dragging) { setDragging(null); putView({ work: e.currentTarget.parentElement!.offsetWidth }); } }} onPointerCancel={() => setDragging(null)} onDoubleClick={() => putView({ work: null })}
                  onKeyDown={e => { const by = e.key === "ArrowLeft" ? -32 : e.key === "ArrowRight" ? 32 : 0; if (by) { e.preventDefault(); putView({ work: Math.max(340, e.currentTarget.parentElement!.offsetWidth + by) }); } }}
                  className="group absolute right-[-7px] top-0 bottom-0 w-[13px] z-10 cursor-col-resize touch-none !outline-none flex justify-center">
                  <span className={cn("w-px h-full bg-[#E4E0EC] transition-all group-hover:w-[3px] group-hover:bg-[#7D5CEF] group-focus-visible:w-[3px] group-focus-visible:bg-[#7D5CEF]", dragging && "!w-[3px] !bg-[#7D5CEF]")} />
                </div>
              )}
            </div>
          )}
          <Stage slug={site.slug} address={host} frameRef={frameRef} where={over ? "over" : beside ? "beside" : "away"} device={over ? overDevice ?? (wide ? view.device : "phone") : view.device} onDevice={d => (over ? setOverDevice(d) : putView({ device: d }))}
            onBig={() => { setOverDevice(null); setOver(true); }} onClose={closeOver} onHide={() => putView({ hidden: true })} still={!!dragging}
            hint={isPages ? "Press any part or text to change it" : tab === "words" ? "Press a text to change it" : undefined}
            instead={tab === "seo" ? <SeoPreview content={seoContent} studio={site.studio} url={url} photo={ph} /> : undefined} spot={spot} onSpot={typeText} onSpotClose={() => setSpot(null)} />
        </div>

        {/* Phones: always at hand, above the app's own bar */}
        <div className="lg:hidden sticky z-30 mt-5 bottom-[calc(env(safe-area-inset-bottom)+88px)] flex gap-2 p-2 rounded-full bg-white border border-[#E4E0EC] shadow-[0_12px_30px_-8px_rgba(22,18,40,.35)]">
          {undoable > 0 && <button type="button" disabled={busy} onClick={undo} aria-label="Undo the last change" className="we-btn plain !w-11 !h-11 !p-0"><Undo2 className="w-[18px] h-[18px]" aria-hidden /></button>}
          <button type="button" onClick={() => { setOverDevice(null); setOver(true); }} className="we-btn plain !h-11 flex-1"><Eye className="w-4 h-4" aria-hidden />Preview</button>
          <button type="button" disabled={mainOff(info)} onClick={() => (off ? void backOnline() : setPubOpen(true))} className="we-btn main !h-11 flex-[1.5]">{busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />}{mainLabel(info)}</button>
        </div>
        {pubOpen && wide === false && <PublishSheet p={pub} onClose={() => setPubOpen(false)} />}

        {toast && <div className="we-toast" role="status" key={toast.n}><span>{toast.text}</span>{toast.undo && undoable > 0 && <button type="button" onClick={undo} className="font-bold text-[#B9F0D9] hover:underline">Undo</button>}</div>}
      {domStep && dom?.domain && (
        <>
          <div className="fixed inset-0 z-[60] bg-[#17151F]/45" onClick={() => !domBusy && setDomStep(null)} aria-hidden="true" />
          <div role="dialog" aria-modal="true" aria-labelledby="dom-title" className="fixed z-[70] inset-x-0 bottom-0 sm:inset-0 sm:m-auto sm:max-w-[480px] sm:h-fit max-h-[94dvh] overflow-y-auto bg-white rounded-t-[24px] sm:rounded-[24px] shadow-2xl p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-full bg-[#FFF1F4] text-[#C2304F] flex items-center justify-center flex-shrink-0"><AlertTriangle className="w-5 h-5" aria-hidden="true" /></span>
              <div className="min-w-0">
                <h2 id="dom-title" className="text-[17px] font-bold text-[#17151F]">{domStep === "warn" ? `Disconnect ${dom.domain}?` : "Type the code from the email"}</h2>
                <p className="text-sm text-[#4A4658] mt-1">Your website stays at <b>{site.slug}.stupanel.com</b>.</p>
              </div>
            </div>
            {domStep === "warn" ? (
              <>
                <ul className="mt-4 space-y-2.5 text-[13px] leading-snug text-[#4A4658]">
                  <li className="flex gap-2"><span aria-hidden="true">•</span><span>People who open <b>{dom.domain}</b> won&apos;t see your website any more.</span></li>
                  <li className="flex gap-2"><span aria-hidden="true">•</span><span>Links, cards and QR codes with this domain stop working, and Google drops it after some days.</span></li>
                </ul>
                <div className="mt-5 flex gap-2 justify-end">
                  <button type="button" disabled={!!domBusy} onClick={() => setDomStep(null)} className="h-11 px-4 rounded-full bg-[#F5F3FA] hover:bg-[#EEEBF4] text-sm font-semibold">Keep it</button>
                  <button type="button" disabled={!!domBusy} onClick={sendDomainCode} className="h-11 px-4 rounded-full bg-[#C2304F] hover:bg-[#A82843] disabled:opacity-40 text-white text-sm font-semibold inline-flex items-center gap-2">{domBusy === "code" && <Loader2 className="w-4 h-4 animate-spin" />}Send code to the owner</button>
                </div>
              </>
            ) : (
              <>
                <p className="mt-4 text-[13px] text-[#4A4658]">We sent a 6-digit code to <b>{domTo}</b>. It works for 15 minutes.</p>
                <label htmlFor="dom-code" className="sr-only">6-digit code</label>
                <input id="dom-code" value={domCode} onChange={e => setDomCode(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder="123456" autoFocus
                  className="mt-3 h-12 w-full rounded-[12px] border border-[#E1DCEC] px-4 text-center text-xl font-semibold tracking-[.4em] tabular-nums outline-none focus:border-[#7D5CEF]" />
                <div className="mt-5 flex gap-2 justify-end flex-wrap">
                  <button type="button" disabled={!!domBusy} onClick={sendDomainCode} className="h-11 px-4 rounded-full text-sm font-semibold text-[#5B3FD0] hover:bg-[#F1EEF8] mr-auto">Send again</button>
                  <button type="button" disabled={!!domBusy} onClick={() => setDomStep(null)} className="h-11 px-4 rounded-full bg-[#F5F3FA] hover:bg-[#EEEBF4] text-sm font-semibold">Cancel</button>
                  <button type="button" disabled={!!domBusy || domCode.length !== 6} onClick={removeDomain} className="h-11 px-4 rounded-full bg-[#C2304F] hover:bg-[#A82843] disabled:opacity-40 text-white text-sm font-semibold inline-flex items-center gap-2">{domBusy === "remove" && <Loader2 className="w-4 h-4 animate-spin" />}Disconnect</button>
                </div>
              </>
            )}
          </div>
        </>
      )}
      {addrStep && (
        <>
          <div className="fixed inset-0 z-[60] bg-[#17151F]/45" onClick={() => !busy && setAddrStep(null)} aria-hidden="true" />
          <div role="dialog" aria-modal="true" aria-labelledby="addr-title" className="fixed z-[70] inset-x-0 bottom-0 sm:inset-0 sm:m-auto sm:max-w-[480px] sm:h-fit max-h-[94dvh] overflow-y-auto bg-white rounded-t-[24px] sm:rounded-[24px] shadow-2xl p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-full bg-[#FFF4E5] text-[#B45309] flex items-center justify-center flex-shrink-0"><AlertTriangle className="w-5 h-5" aria-hidden="true" /></span>
              <div className="min-w-0">
                <h2 id="addr-title" className="text-[17px] font-bold text-[#17151F]">{addrStep === "warn" ? "Change your website address?" : "Type the code from the email"}</h2>
                <p className="text-sm text-[#4A4658] mt-1 break-all"><b>{site.slug}.stupanel.com</b> → <b>{slug}.stupanel.com</b></p>
              </div>
            </div>
            {addrStep === "warn" ? (
              <>
                <ul className="mt-4 space-y-2.5 text-[13px] leading-snug text-[#4A4658]">
                  <li className="flex gap-2"><span aria-hidden="true">•</span><span>Your old address sends visitors to the new one for <b>{site.renameHoldDays ?? 30} days</b>. After that it stops working, and <b>another studio can take it</b>.</span></li>
                  <li className="flex gap-2"><span aria-hidden="true">•</span><span>Links you already shared — Facebook posts, visiting cards, QR codes, WhatsApp — will need the new address.</span></li>
                  <li className="flex gap-2"><span aria-hidden="true">•</span><span>Google needs some days to show the new address.</span></li>
                </ul>
                <label className="mt-4 flex items-start gap-2.5 text-[13px] text-[#17151F] cursor-pointer">
                  <input type="checkbox" checked={addrOk} onChange={e => setAddrOk(e.target.checked)} className="w-4 h-4 mt-0.5 accent-[#7D5CEF]" />
                  <span>I understand. Send a code to the studio owner&apos;s email to confirm.</span>
                </label>
                <div className="mt-5 flex gap-2 justify-end">
                  <button type="button" disabled={busy} onClick={() => setAddrStep(null)} className="h-11 px-4 rounded-full bg-[#F5F3FA] hover:bg-[#EEEBF4] text-sm font-semibold">Keep my address</button>
                  <button type="button" disabled={busy || !addrOk} onClick={sendAddrCode} className="h-11 px-4 rounded-full bg-[#7D5CEF] hover:bg-[#6143CF] disabled:opacity-40 text-white text-sm font-semibold inline-flex items-center gap-2">{busy && <Loader2 className="w-4 h-4 animate-spin" />}Send code</button>
                </div>
              </>
            ) : (
              <>
                <p className="mt-4 text-[13px] text-[#4A4658]">We sent a 6-digit code to <b>{addrTo}</b>. It works for 15 minutes.</p>
                <label htmlFor="addr-code" className="sr-only">6-digit code</label>
                <input id="addr-code" value={addrCode} onChange={e => setAddrCode(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder="123456"
                  className="mt-3 h-12 w-full rounded-[12px] border border-[#E1DCEC] px-4 text-center text-xl font-semibold tracking-[.4em] tabular-nums outline-none focus:border-[#7D5CEF]" autoFocus />
                <div className="mt-5 flex gap-2 justify-end flex-wrap">
                  <button type="button" disabled={busy} onClick={sendAddrCode} className="h-11 px-4 rounded-full text-sm font-semibold text-[#5B3FD0] hover:bg-[#F1EEF8] mr-auto">Send again</button>
                  <button type="button" disabled={busy} onClick={() => setAddrStep(null)} className="h-11 px-4 rounded-full bg-[#F5F3FA] hover:bg-[#EEEBF4] text-sm font-semibold">Cancel</button>
                  <button type="button" disabled={busy || addrCode.length !== 6} onClick={() => saveSlug(addrCode)} className="h-11 px-4 rounded-full bg-[#7D5CEF] hover:bg-[#6143CF] disabled:opacity-40 text-white text-sm font-semibold inline-flex items-center gap-2">{busy && <Loader2 className="w-4 h-4 animate-spin" />}Change address</button>
                </div>
              </>
            )}
          </div>
        </>
      )}
      {pick && <PhotoPicker photos={site.photos} {...pick} onUpload={upload} uploading={uploading} onClose={() => setPick(null)} />}
      {memberEdit && (
        <TeamSheet title={(site.people ?? []).find(p => p.id === memberEdit)?.name ?? "Team member"} onClose={() => setMemberEdit(null)}>
          <MemberSitePanel userId={memberEdit} onSaved={ms => peopleChanged(memberEdit, ms.show)} />
        </TeamSheet>
      )}
      {teamPick && (
        <TeamSheet title="Choose from your team" onClose={() => setTeamPick(false)}>
          <p className="text-[14px] text-[#6B6680] mb-3">Tap someone to show them on the website. Their name, title and photo come from their profile; you can change how they appear with Edit.</p>
          <ul className="bg-white rounded-[18px] border border-[#EEEBF3] divide-y divide-[#EEEBF3] overflow-hidden">
            {(site.people ?? []).filter(p => !p.show).map(p => (
              <li key={p.id}>
                <button type="button" disabled={!!showBusy} onClick={() => showMember(p.id, true)} className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-[#F7F5FC] disabled:opacity-60">
                  <span className="w-11 h-11 rounded-full overflow-hidden bg-[#EEE8FD] text-[#5B3FD0] text-[13px] font-semibold flex items-center justify-center flex-shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {p.photo ? <img src={p.photo} alt="" className="w-full h-full object-cover" style={cropStyle(p.crop ?? undefined)} /> : initialsOf(p.name)}
                  </span>
                  <span className="flex-1 min-w-0"><span className="block text-[15px] font-semibold text-[#17151F] truncate">{p.name}</span><span className="block text-[13px] text-[#6B6680] truncate">{[p.title, p.memberId].filter(Boolean).join(" · ")}</span></span>
                  {showBusy === p.id ? <Loader2 className="w-5 h-5 text-[#7D5CEF] animate-spin" /> : <Plus className="w-5 h-5 text-[#7D5CEF]" />}
                </button>
              </li>
            ))}
          </ul>
        </TeamSheet>
      )}
      {frame && (() => {
        const views = viewsOf(frame.spots, frame.photo.width / Math.max(1, frame.photo.height)).map(x => ({ key: x.shape as string, label: x.label, note: x.note, ratio: x.ratio, round: frame.round, shape: x.arch ? "999px 999px 0 0" : undefined }));
        // One shape for every frame (a round team photo) stays under its plain key.
        const plain = !!frame.round;
        return <FrameModal photo={frame.photo} title={frame.title} views={views} onClose={() => setFrame(null)}
          inherit={(x, moved) => plain ? crops[frame.base] : placeOf({ ...crops, ...Object.fromEntries(Object.entries(moved).map(([k, v]) => [`${frame.base}:${k}`, v])) }, frame.base, x.ratio, frame.old)}
          onSave={(all, moved) => {
            const v = Object.values(all)[0], next = plain ? (v.x === 50 && v.y === 50 && v.z === 1 ? withoutPlaces(crops, frame.base) : { ...crops, [frame.base]: v }) : savePlaces(crops, frame.base, moved, frame.old);
            if (Object.keys(moved).length) set("crop", next);
            setFrame(null);
          }} />;
      })()}
      </div>
    </div>
    </EditorCtx.Provider>
  );
}

/** Everyone shown on the About page: StuPanel team members and people added by hand, in the website's order. */
function TeamRows({ rows, people, photo, crops, busy, onOrder, onMember, onPerson, onHide, onDelete }: {
  rows: SiteTeamMember[]; people: NonNullable<Mine["people"]>; photo: (id: string | null | undefined) => Photo | undefined; crops: Record<string, SiteCrop>; busy: string | null;
  onOrder: (l: SiteTeamMember[]) => void; onMember: (id: string) => void; onPerson: (i: number) => void; onHide: (id: string) => void; onDelete: (i: number) => void;
}) {
  const drag = useRowDrag(rows.length, (a, b) => onOrder(moved(rows, a, b)));
  return (
    <div ref={drag.box} className="border-t border-[#EEEBF4]">
      {rows.map((m, i) => {
        const p = m.userId ? people.find(x => x.id === m.userId) : undefined, name = p?.name || m.name.trim() || "New person", own = photo(m.photo);
        const src = p?.photo ?? (own ? small(own) : null), open = () => (p ? onMember(p.id) : onPerson(i));
        return (
          <ListRow key={m.id} title={name} sub={p ? p.title || "From your team" : m.role || "Added by hand"} warn={!p && !m.name.trim() ? "Add a name to show them" : undefined} onOpen={open} menuLabel={`More for ${name}`}
            grip={rows.length > 1 ? drag.grip(i, name) : undefined} style={drag.style(i)} lifted={drag.lifted === i}
            thumb={<span className="w-11 h-11 rounded-full overflow-hidden bg-[#EEE8FD] text-[#5B3FD0] text-[13px] font-semibold flex items-center justify-center flex-none">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {busy === p?.id && p ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : src ? <img src={src} alt="" className="w-full h-full object-cover" style={cropStyle((p ? p.crop : crops[`team:${m.id}`]) ?? undefined)} /> : initialsOf(name)}</span>}
            menu={[
              { label: "Edit", icon: PenLine, onClick: open },
              i > 0 && { label: "Move up", icon: ArrowUp, onClick: () => onOrder(moved(rows, i, i - 1)) },
              i < rows.length - 1 && { label: "Move down", icon: ArrowDown, onClick: () => onOrder(moved(rows, i, i + 1)) },
              p ? { label: "Hide from the website", icon: EyeOff, off: !!busy, onClick: () => onHide(p.id) } : { label: "Delete", icon: Trash2, bad: true, onClick: () => onDelete(i) },
            ]} />
        );
      })}
    </div>
  );
}
