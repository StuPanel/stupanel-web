"use client";

/**
 * One face gallery: its photos (read from the program's Google Drive), the guests who searched,
 * the link / QR to share and the settings.
 */
import { use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle, ArrowLeft, Check, CheckCircle2, ChevronDown, Coins, Eye, EyeOff, FolderOpen, FolderUp, HardDrive,
  ImagePlus, Images, Loader2, MonitorUp, PackageCheck, Radio, RefreshCw, ScanFace, Settings as SettingsIcon, Share2,
  Star, Trash2, Users, X,
} from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { askConfirm, notify } from "@/components/feedback";
import { CARD_SHADOW, EmptyState, Group } from "@/components/ui/apple";
import { FormDrawer, inputCls } from "@/components/ui/form-kit";
import { sameStep, useBackClose } from "@/lib/back-stack";
import { smooth } from "@/lib/smooth";
import { SettingsSkeleton } from "@/components/face/settings/frame";
import { samePage } from "@/components/face/settings/use-back";
import { CouldNotLoad } from "@/components/ui/could-not-load";
import { NotFresh } from "@/components/ui/section-state";
import { isRec, useRecord, type Read } from "@/lib/use-section";
import { useGrown, useTicked } from "@/lib/use-grown";
import { confirmFace, useFaceSync, type SyncAsk } from "@/lib/face-sync";
import { ShareTab } from "./share-tab";
import { GallerySettings } from "@/components/face/settings/gallery";
import { isPage, type PageId } from "@/components/face/settings/model";
import { useWholeWindow } from "@/lib/whole-window";
import { PublishCheck, PublishStrip, publishChecks, toFix, type CheckGo } from "./publish-check";
import { GuestsTab } from "./guests-tab";
import { watchFace } from "@/lib/face-tell";
import { ClientTab } from "./client-tab";
import { LiveTab } from "./live-tab";
import { LIVE_PILL, LiveDot } from "@/components/face/live-badge";
import { useLiveNow } from "@/lib/live-now";
import { PhotoViewer } from "@/components/photo-viewer";
import { ClientPreview } from "@/components/client-preview";
import { CoverPicker, sendCover, type CoverItem } from "@/components/cover-picker";
import { applyDuplicateChoice, checkDuplicates, uploadToDrive } from "@/lib/drive-uploader";
import { checkSamePhotos, type SameCheck } from "@/lib/same-photo";
import { byFolder, canUpload, isRawName } from "@/lib/photos";
import {
  FACE_STATUS, FACE_UPLOAD_PATH, day, errText, facePhotoUrl, num, photosOf,
  type Credits, type FaceDetail, type FacePhoto,
} from "@/lib/face";

type Tab = "photos" | "guests" | "live" | "share" | "settings";
const TABS = ["photos", "guests", "live", "share", "settings"] as const;
type Filter = "" | "ready" | "waiting" | "noface" | "failed" | "hidden" | "highlights";
/** A gallery as the server says it: anything else is not taken for one. */
const galleryOf: Read<FaceDetail> = v => (isRec(v) && typeof v.id === "string" && typeof v.status === "string" && v.status in FACE_STATUS && isRec(v.counts) && isRec(v.settings) && Array.isArray(v.folders) ? v as unknown as FaceDetail : null);
const asJson = (r: Response) => r.json().catch(() => null) as Promise<unknown>;
const json = (body: unknown, method = "POST") => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export default function FaceGalleryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const rec = useRecord(`${API}/face-search/${id}`, galleryOf);
  const { load, soon, put } = rec;
  /** Read for this address only. */
  const g = rec.data?.id === id ? rec.data : null;
  const [tab, showTab] = useState<Tab>(() => { const v = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("tab"); return TABS.includes(v as Tab) ? (v as Tab) : "photos"; });
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);
  /** The page open in Settings (null: the list on a phone, Overview on a computer); in the address as &set=. */
  const [page, setPage] = useState<PageId | null>(() => { const v = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("set"); return isPage(v) && v !== "new" ? v : null; });
  /** Where the settings say "Saved" and offer Undo: in this page's header. */
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  /** The "Ready to publish?" list is open. */
  const [checking, setChecking] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [choosingCover, setChoosingCover] = useState(false);

  /** Where Settings was opened from, and on which page: Back goes there. */
  const [from, setFrom] = useState<{ tab: Tab; page: PageId | null }>({ tab: "photos", page });
  const address = useCallback((t: Tab, p: PageId | null) => sameStep(`/face-search/${id}${t === "photos" ? "" : `?tab=${t}${t === "settings" && p ? `&set=${p}` : ""}`}`), [id]);
  const setTab = (t: Tab) => { if (t !== tab) smooth(() => { showTab(t); address(t, null); }); };
  /** Opens a page of Settings. */
  const openPage = useCallback((p: PageId | null) => smooth(() => { setPage(p); address("settings", p); }), [address]);
  const toSettings = (p: PageId | null = null) => {
    if (tab === "settings") return openPage(p);
    smooth(() => { setFrom({ tab, page: p }); setPage(p); showTab("settings"); address("settings", p); });
  };
  // Back, one place at a time: the page in Settings, Settings, the other tabs, then the list of galleries.
  const deep = tab === "settings" && !samePage(page, from.page, "overview");
  const toEntry = () => openPage(from.page), leaveSettings = () => setTab(from.tab), toPhotos = () => setTab("photos");
  useBackClose(tab !== "photos" && (tab !== "settings" || from.tab !== "photos"), toPhotos);
  useBackClose(tab === "settings", leaveSettings);
  useBackClose(deep, toEntry);
  const oneBack = deep ? toEntry : tab === "settings" ? leaveSettings : null;
  const inSettings = tab === "settings";
  useWholeWindow(inSettings);

  /** What a change answered: shown at once, then read again (another change may have gone through beside it). */
  const setG = useCallback((d: unknown) => { const x = galleryOf(d, new URLSearchParams()); if (x) put(x); void load(); }, [put, load]);
  const look = useCallback(() => { soon(); setTick(n => n + 1); }, [soon]);
  /** Something was changed here: an answer that is still on its way is from before it. */
  const changed = useCallback(() => { void load(); setTick(n => n + 1); }, [load]);
  const sync = useFaceSync(id, a => {
    changed();
    if (a.state === "sure" && a.added) notify(`${num(a.added)} photo${a.added === 1 ? "" : "s"} added. They are being read now.`);
  });
  // Out already: ask about guests with new photos (now, and when photos being read are done).
  const published = g?.status === "published";
  useEffect(() => { if (published) watchFace(id, 8_000); }, [published, id, tick]);

  // Someone is sending now: the sign in the header, and new photos show without a refresh.
  const live = useLiveNow().get(id);
  const livePhotos = live ? live.photos : -1, seenPhotos = useRef(-1);
  useEffect(() => {
    if (livePhotos < 0) return;
    const more = livePhotos > seenPhotos.current && seenPhotos.current >= 0;
    seenPhotos.current = livePhotos;
    if (!more) return;
    const t = setTimeout(look, 3000); // the gallery takes them in a moment later
    return () => clearTimeout(t);
  }, [livePhotos, look]);

  // While photos are being read, look again every few seconds.
  const waiting = g?.counts.waiting ?? 0;
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(look, 4000);
    return () => clearInterval(t);
  }, [waiting, look]);

  async function act(action: "publish" | "unpublish" | "close" | "reopen") {
    if (busy) return;
    setBusy(true);
    const r = await apiFetch(`${API}/face-search/${id}/action`, json({ action })).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    // No answer: it may have been done. The gallery is read again before anything is said about it.
    if (!r) { void load(); return notify("No answer came. Look at the gallery’s status before you try again.", { error: true }); }
    if (!r.ok) { void load(); return notify(errText(d, "Could not do that. Please try again."), { error: true }); }
    setG(d);
    if (action === "publish") setChecking(false);
    // Opening a closed gallery goes back to what it was: published before = guests can use it again.
    notify(d.status === "published" ? (action === "publish" ? "Published. Guests can find their photos now." : "Open again. Guests can find their photos.") : action === "close" ? "Gallery closed." : action === "reopen" ? "Open again. Publish it when the photos are ready." : "Unpublished. Guests can't see the photos now.");
  }

  if (rec.failed && rec.status === 404) return <EmptyState icon={ScanFace} title="Gallery not found" text="It may have been removed." action={<Link href="/face-search" className="h-11 px-5 rounded-full bg-[#17151F] text-white text-sm font-semibold inline-flex items-center">Back to AI Face Search</Link>} />;
  if (!g && rec.failed) return <CouldNotLoad what="this gallery" onRetry={rec.retry} />;
  if (!g && inSettings) return <SettingsSkeleton />;
  if (!g) return <div className="py-24 flex justify-center text-[#A29DB3]"><Loader2 className="w-6 h-6 animate-spin" /></div>;

  const st = FACE_STATUS[g.status];
  const c = g.counts;
  // Guests who searched with a selfie (older servers: all guests).
  const searched = c.searched ?? c.guests;
  const foundPct = searched ? Math.round((c.found / searched) * 100) : 0;
  const checks = publishChecks(g);
  // Nothing to look at: publish at once. Otherwise show the list first.
  const tryPublish = () => (toFix(checks) ? setChecking(true) : act("publish"));
  async function goFix(to: CheckGo) {
    if (to === "retry") {
      const r = await apiFetch(`${API}/face-search/${id}/retry`, json({})).catch(() => null);
      changed(); if (r?.ok) notify("Trying again"); else notify(errText(r ? await r.json().catch(() => ({})) : {}, "Could not try again. Please try later."), { error: true });
      return;
    }
    setChecking(false);
    if (to === "add") return setAdding(true);
    if (to === "credits") return router.push("/face-search/credits");
    if (to === "share") return setTab("share");
    if (to === "failed") return setTab("photos");
    toSettings(to);
  }

  const plain = cn("h-11 px-4 rounded-full bg-white text-[13px] font-semibold text-[#17151F] inline-flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-50", CARD_SHADOW);
  /** Phones: inside a settings page only that page shows, with its own bar. */
  const quiet = inSettings && page !== null;
  const names = { photos: { label: "Photos", icon: Images, count: c.photos }, guests: { label: "Guests", icon: Users, count: c.guests }, live: { label: "Live", icon: Radio, dot: !!live }, share: { label: "Share", icon: Share2 }, settings: { label: "Settings", icon: SettingsIcon } };

  return (
    <div className={cn("@container", inSettings && "lg:h-full lg:flex lg:flex-col")}>
      {/* The name, the parts of the gallery and what to do next. In one row when there is room; the name never gets squeezed. */}
      <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-3", inSettings ? "mb-4 lg:mb-0 lg:px-5 lg:py-2.5 lg:bg-white lg:border-b lg:border-[#EEEBF4] lg:flex-none" : "mb-5", quiet && "max-lg:hidden")}>
        <div className="flex items-center gap-3 min-w-0 flex-1 basis-[260px]">
          {oneBack
            ? <button type="button" onClick={oneBack} aria-label="Back" className={cn("w-11 h-11 rounded-full bg-white flex items-center justify-center text-[#17151F] flex-shrink-0", CARD_SHADOW)}><ArrowLeft className="w-4 h-4" /></button>
            : <Link href="/face-search" aria-label="Back to AI Face Search" className={cn("w-11 h-11 rounded-full bg-white flex items-center justify-center text-[#17151F] flex-shrink-0", CARD_SHADOW)}><ArrowLeft className="w-4 h-4" /></Link>}
          <button type="button" onClick={() => setChoosingCover(true)} title="Change the cover photo" aria-label="Change the cover photo"
            className="w-11 h-11 rounded-[13px] overflow-hidden bg-[#F1EFF6] flex-shrink-0 flex items-center justify-center text-[#A29DB3] hover:ring-2 hover:ring-[#7D5CEF] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#7D5CEF]/40">
            {g.cover
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={facePhotoUrl(g.cover, 160)} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
              : <Images className="w-5 h-5" />}
          </button>
          <div className="min-w-0">
            <h1 className="text-[18px] font-extrabold tracking-[-0.02em] text-[#17151F] leading-tight line-clamp-2">{g.title}</h1>
            <p className="text-xs text-[#6B6680] mt-0.5 truncate">{(g.program ? [g.program.client, g.program.number, day(g.program.eventDate)] : [g.client?.name, "Client only"]).filter(Boolean).join(" · ")}</p>
          </div>
          {/* One above the other while Live is on: the name keeps its room. */}
          <div className="flex flex-col items-start max-lg:items-end gap-1 flex-shrink-0 max-lg:ml-auto">
          <span className={cn("px-2.5 py-1 rounded-full text-xs font-bold whitespace-nowrap", st.badge)}>{st.label}</span>
          {live && (tab === "live"
            ? <span className={LIVE_PILL}><LiveDot />Live now</span>
            : <button type="button" onClick={() => setTab("live")} title="Photos are coming in. Open Live" className={cn(LIVE_PILL, "relative before:absolute before:-inset-x-2 before:-bottom-3 before:top-0 hover:bg-[#FADCE2] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#7D5CEF]/40")}><LiveDot />Live now</button>)}
          </div>
        </div>
        <Sections value={tab} onChange={t => (t === "settings" ? toSettings() : setTab(t))} tabs={TABS.map(t => ({ id: t, ...names[t] }))} />
        <div className="flex items-center gap-2 flex-wrap @min-[1080px]:order-3">
          {inSettings && <div ref={setSlot} className="max-lg:hidden mr-1" />}
          <button type="button" onClick={() => setPreviewing(true)} className={plain}><Eye className="w-4 h-4" />Guest preview</button>
          {tab !== "settings" && <button type="button" onClick={() => setAdding(true)} className={cn(plain, g.status === "published" && "!bg-[#17151F] !text-white")}><ImagePlus className="w-4 h-4" />Add photos</button>}
          {g.status !== "published" && (g.status === "closed"
            ? <button type="button" disabled={busy} onClick={() => act("reopen")} className="h-11 px-5 rounded-full bg-[#17151F] text-white text-[13px] font-semibold disabled:opacity-50 inline-flex items-center gap-1.5">{busy && <Loader2 className="w-4 h-4 animate-spin" />}{g.publishedAt ? "Open for guests again" : "Open again"}</button>
            : <button type="button" disabled={busy} onClick={tryPublish} title={c.ready ? "" : "Add photos first"} className="h-11 px-5 rounded-full bg-[#1F8A5B] text-white text-[13px] font-semibold disabled:opacity-50 inline-flex items-center gap-1.5">{busy && <Loader2 className="w-4 h-4 animate-spin" />}Publish</button>)}
        </div>
      </div>

      <div className={cn("empty:hidden", inSettings && "lg:px-5 lg:pt-3", quiet && !rec.failed && "max-lg:hidden")}>
        {rec.failed && <NotFresh className="mb-4" what="Could not read this gallery again. What you see here may be from a few minutes ago." onRetry={changed} busy={rec.busy} action="Try again" />}
        {sync.open && <NotFresh className="mb-4" what="Some uploaded photos are safe on your Google Drive, but the gallery has not confirmed them yet. It is tried again by itself; no credit is taken twice." onRetry={sync.again} busy={sync.busy} action="Try now" />}
        {g.off && (
          <div role="status" className="mb-4 rounded-[18px] bg-[#FDECEF] p-4 flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-[#A82743] flex-shrink-0" />
            <p className="flex-1 text-[14px] text-[#7A1F33]">{g.off} You can&apos;t add photos and guests can&apos;t search until it is on again.</p>
          </div>
        )}
        {!g.ready && (
          <div className="mb-4 rounded-[18px] bg-[#FFF3E0] p-4 flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-[#8A5200] flex-shrink-0" />
            <p className="flex-1 text-[14px] text-[#6B4100]"><b>Face search is being set up.</b> Photos you add wait here and are read once setup is finished.</p>
          </div>
        )}
        {/* In Settings the same list is on Overview */}
        {g.status === "draft" && !inSettings && <PublishStrip list={checks} onOpen={() => setChecking(true)} />}
      </div>
      <PublishCheck open={checking} list={checks} busy={busy} published={g.status !== "draft"} onClose={() => setChecking(false)} onGo={goFix} onPublish={() => act("publish")} />

      {(tab === "photos" || tab === "guests") && (
        <div className={cn("bg-white rounded-[20px] grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 mb-5 overflow-hidden", CARD_SHADOW)}>
          <Stat label="Photos ready" value={num(c.ready)} sub={c.waiting ? `${num(c.waiting)} being read` : c.failed ? `${num(c.failed)} could not be read` : `${num(c.faces)} faces found`} />
          <Stat label="No face found" value={num(c.noFace)} sub="Shown only as Highlights" />
          <Stat label="Guests" value={num(searched)} sub="Searched with a selfie" />
          <Stat label="Found their photos" value={num(c.found)} sub={searched ? `${foundPct}% of guests` : "No guests yet"} good={searched > 0} />
          <Stat label="Credits used here" value={num(g.creditsUsed)} sub={g.creditsUsed > c.photos ? `${num(g.credits.total)} left · incl. removed` : `${num(g.credits.total)} left`} />
        </div>
      )}

      {/* Photos the client or guests sent wait here for a yes or a no (nothing shows when none are waiting). */}
      {tab === "photos" && <ClientTab g={g} onChanged={changed} onSettings={() => toSettings("in")} />}
      {tab === "photos" && <Photos key={g.id} g={g} tick={tick} onChanged={load} onSaved={setG} onAdd={() => setAdding(true)} />}
      {previewing && <ClientPreview src={`${g.link}?preview=1`} title="Guest preview" onClose={() => setPreviewing(false)}
        note={g.status === "published" ? "What guests see when they open the link. Taps here are not counted." : "What guests will see once you publish. A search works only after Publish."} />}
      {choosingCover && <FaceCover g={g} onClose={() => setChoosingCover(false)} onSaved={setG} />}
      {tab === "guests" && <GuestsTab id={g.id} title={g.title} status={g.status} onSettings={toSettings} />}
      {tab === "live" && <LiveTab g={g} onSettings={() => toSettings("in")} onChanged={changed} />}
      {tab === "share" && <ShareTab g={g} onSaved={setG} onSettings={toSettings} />}
      {tab === "settings" && <GallerySettings g={g} page={page} onPage={openPage} onBack={oneBack ?? leaveSettings} slot={slot} onSaved={setG} onLost={load} onCover={() => setChoosingCover(true)} onRemoved={() => router.replace("/face-search")} onAct={act}
        looks={g.status === "draft" ? checks.filter(x => (x.tone === "stop" || x.tone === "warn") && !x.set).map(x => ({ key: x.title, title: x.title, text: x.text, stop: x.tone === "stop", button: x.go?.label, onPress: x.go && (() => void goFix(x.go!.to)) })) : []} />}

      {adding && <AddPhotos g={g} onClose={() => setAdding(false)} onRefresh={changed}
        onAdded={() => { setAdding(false); setTab("photos"); changed(); }} />}
    </div>
  );
}

/** The parts of a gallery. Beside the name when there is room, else a bar of its own under it: always fully visible. */
function Sections({ tabs, value, onChange }: { tabs: { id: Tab; label: string; icon: React.ElementType; count?: number; dot?: boolean }[]; value: Tab; onChange: (t: Tab) => void }) {
  return (
    <div role="tablist" aria-label="Gallery sections" className={cn("order-last w-full bg-white rounded-[20px] p-1.5 grid grid-cols-5 gap-1 @min-[1080px]:order-none @min-[1080px]:w-auto @min-[1080px]:flex @min-[1080px]:rounded-full @min-[1080px]:p-1", CARD_SHADOW)}>
      {tabs.map(t => {
        const on = t.id === value;
        return (
          <button key={t.id} type="button" role="tab" aria-selected={on} onClick={() => onChange(t.id)}
            className={cn("min-h-[56px] sm:min-h-[44px] min-w-0 rounded-[14px] flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-2 px-1 text-[12.5px] sm:text-[13.5px] font-semibold transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-[#7D5CEF]/40",
              "@min-[1080px]:!min-h-9 @min-[1080px]:rounded-full @min-[1080px]:px-3.5",
              on ? "bg-[#EEE8FD] text-[#4B32B8]" : "text-[#4A4658] hover:bg-[#F5F3FA] hover:text-[#17151F]")}>
            <t.icon className="w-[18px] h-[18px] flex-shrink-0 @min-[1080px]:hidden" />
            <span className="truncate max-w-full inline-flex items-center gap-1.5">{t.dot && <LiveDot className="m-0.5" />}{t.label}</span>
            {t.count !== undefined && t.count > 0 && <span className={cn("hidden sm:inline text-[12px] font-bold tabular-nums", on ? "text-[#4B32B8]" : "text-[#6B6680]")}>{num(t.count)}</span>}
          </button>
        );
      })}
    </div>
  );
}

function Stat({ label, value, sub, good }: { label: string; value: string; sub: string; good?: boolean }) {
  return (
    <div className="px-4 py-3.5 border-b sm:border-b-0 border-r border-[#EEEBF4] last:border-r-0 min-w-0">
      <p className="text-xs font-semibold text-[#6B6680] truncate">{label}</p>
      <p className="text-[24px] font-extrabold tracking-[-0.03em] text-[#17151F] tabular-nums leading-tight">{value}</p>
      <p className={cn("text-xs truncate", good ? "text-[#176B47] font-bold" : "text-[#6B6680]")}>{sub}</p>
    </div>
  );
}

// ─── Photos ───────────────────────────────────────────────────────────────────

function Photos({ g, tick, onChanged, onSaved, onAdd }: { g: FaceDetail; tick: number; onChanged: () => void; /** The gallery as a change answered it */ onSaved: (d: unknown) => void; onAdd: () => void }) {
  const [filter, setFilter] = useState<Filter>("");
  const [folder, setFolder] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const url = useMemo(() => {
    const p = new URLSearchParams();
    if (filter) p.set("filter", filter);
    if (folder !== null) p.set("folder", folder);
    return `${API}/face-search/${g.id}/photos${p.size ? `?${p}` : ""}`;
  }, [g.id, filter, folder]);
  const list = useGrown(url, photosOf);
  const { load, soon, patch } = list;
  const photos = list.rows ?? [];
  const { picked, toggle, clear } = useTicked(url, list.rows);
  /** The photo opened big. It is this photo, wherever it stands in the list. */
  const [open, setOpen] = useState<{ of: string; id: string } | null>(null);
  /** A photo in the viewer may not belong to this filter any more: the list is read again when the viewer is closed. */
  const [late, setLate] = useState(false);
  const openAt = open?.of === url ? photos.findIndex(p => p.id === open.id) : -1;
  const setOpenAt = (i: number | null) => {
    const p = i === null ? null : photos[i];
    setOpen(p ? { of: url, id: p.id } : null);
    if (!p && late) { setLate(false); void load(); }
  };
  // It left the list (removed, or read again): the viewer closes, and does not come back by itself.
  if (open && list.rows && openAt < 0) setOpen(null);

  // Looked at again while photos are read, sent or added: what "Show more" brought stays on the page.
  const first = useRef(tick);
  useEffect(() => { if (first.current !== tick && !late) { first.current = tick; soon(); } }, [tick, soon, late]);

  /** Nothing is done with a list that may not be true any more. */
  const blocked = busy || list.old;
  /** Sends a change. `null` = it did not go through; then the list is read again, as it may have been done anyway. */
  async function send(path: string, body: unknown, method: string, no: string) {
    setBusy(true);
    const r = await apiFetch(`${API}/face-search/${g.id}${path}`, json(body, method)).catch(() => null);
    const d = r?.ok ? await asJson(r) : null;
    setBusy(false);
    if (r?.ok) return isRec(d) ? d : {};
    void load({ old: true }); onChanged();
    notify(r ? no : "No answer came. The photos are read again, so you can see if it was done.", { error: true });
    return null;
  }
  const some = (n: number, all: number) => (n < all ? ` ${num(all - n)} ${all - n === 1 ? "was" : "were"} no longer in the gallery.` : "");

  async function change(body: { highlight?: boolean; hidden?: boolean }, done: string) {
    if (blocked || !picked.size) return;
    const ids = new Set(picked), d = await send("/photos", { ids: [...ids], ...body }, "PATCH", "Could not change these photos. Please try again.");
    if (!d) return;
    notify(done + some(typeof d.changed === "number" ? d.changed : ids.size, ids.size));
    clear(); patch(l => ({ ...l, rows: l.rows.map(x => (ids.has(x.id) ? { ...x, ...body } : x)) }));
    void load({ old: true }); onChanged();
  }
  /** One photo from the viewer: highlight, hide / show. */
  async function changeOne(p: FacePhoto, body: { highlight?: boolean; hidden?: boolean }, done: string) {
    if (blocked || !(await send("/photos", { ids: [p.id], ...body }, "PATCH", "Could not change this photo. Please try again."))) return;
    notify(done);
    patch(l => ({ ...l, rows: l.rows.map(x => (x.id === p.id ? { ...x, ...body } : x)) }));
    // In a list of Highlights or Hidden it may not belong any more: it stays until the viewer is closed.
    if (filter === "highlights" || filter === "hidden") setLate(true); else void load();
    onChanged();
  }
  async function setCover(next: string | null) {
    const d = await send("", { coverPhotoId: next }, "PATCH", "Could not set the cover. Please try again.");
    if (!d) return false;
    onSaved(d);
    notify(next ? "Cover photo set — guests see it first" : "Cover photo removed — StuPanel chooses one");
    return true;
  }
  const gone = (ids: Set<string>) => patch(l => { const rows = l.rows.filter(x => !ids.has(x.id)); return { total: Math.max(rows.length, l.total - (l.rows.length - rows.length)), rows }; });
  async function removeOne(p: FacePhoto) {
    if (blocked || !(await askConfirm({ title: "Remove this photo?", message: "It leaves this gallery and guests stop seeing it. The file stays on your Google Drive.", confirmLabel: "Remove", danger: true }))) return;
    if (!(await send("/photos/remove", { ids: [p.id] }, "POST", "Could not remove this photo. Please try again."))) return;
    notify("Photo removed");
    const i = photos.findIndex(x => x.id === p.id), next = photos[i + 1] ?? photos[i - 1];
    setOpen(next ? { of: url, id: next.id } : null); setLate(false);
    gone(new Set([p.id])); void load(); onChanged();
  }
  async function remove() {
    if (blocked || !picked.size) return;
    const ids = new Set(picked), n = ids.size;
    if (!(await askConfirm({ title: `Remove ${n} photo${n === 1 ? "" : "s"}?`, message: "They leave this gallery and guests stop seeing them. The files stay on your Google Drive. Credits are not given back, but adding the same photos again is free.", confirmLabel: "Remove", danger: true }))) return;
    const d = await send("/photos/remove", { ids: [...ids] }, "POST", "Could not remove these photos. Please try again.");
    if (!d) return;
    const did = typeof d.removed === "number" ? d.removed : n;
    notify(`${num(did)} photo${did === 1 ? "" : "s"} removed.${some(did, n)}`);
    clear(); gone(ids); void load({ old: true }); onChanged();
  }
  async function cover() {
    const [first] = [...picked];
    if (!blocked && first && (await setCover(first))) clear();
  }
  async function retry() {
    if (busy) return;
    const r = await apiFetch(`${API}/face-search/${g.id}/retry`, json({})).catch(() => null);
    if (r?.ok) notify("Trying again");
    else notify(errText(r ? await r.json().catch(() => ({})) : {}, "Could not try again. Please try later."), { error: true });
    void load({ old: true }); onChanged();
  }

  const c = g.counts;
  if (!c.photos) return (
    <EmptyState icon={ImagePlus} title="No photos yet" text={g.program ? "Upload your best photos from this phone or computer, or pick the program's folders on Google Drive. Each photo is read once and uses 1 credit." : "Upload your best photos from this phone or computer — they are saved on your Google Drive. Each photo is read once and uses 1 credit."}
      action={<button type="button" onClick={onAdd} className="h-11 px-5 rounded-full bg-[#7D5CEF] text-white text-sm font-semibold inline-flex items-center gap-1.5"><ImagePlus className="w-4 h-4" />Add photos</button>} />
  );

  const filters: { value: Filter; label: string; count?: number; dot?: string }[] = [
    { value: "", label: "All", count: c.photos },
    // "Ready" only helps while some photos are still being read or failed; when all are ready it repeats "All".
    ...(c.ready !== c.photos ? [{ value: "ready" as Filter, label: "Ready", count: c.ready, dot: "#1F8A5B" }] : []),
    ...(c.waiting ? [{ value: "waiting" as Filter, label: "Being read", count: c.waiting, dot: "#D98A00" }] : []),
    ...(c.noFace ? [{ value: "noface" as Filter, label: "No face found", count: c.noFace, dot: "var(--tx-8A8599, #8A8599)" }] : []),
    ...(c.failed ? [{ value: "failed" as Filter, label: "Could not be read", count: c.failed, dot: "#C2304F" }] : []),
    { value: "highlights", label: "Highlights", dot: "var(--tx-7D5CEF, #7D5CEF)" },
    ...(c.hidden ? [{ value: "hidden" as Filter, label: "Hidden", count: c.hidden, dot: "var(--tx-17151F, #17151F)" }] : []),
  ];
  const folderAt = folder === null ? "all" : String(g.folders.findIndex(f => f.name === folder));

  return (
    <div className={picked.size ? "pb-36 sm:pb-24" : ""}>
      {/* One quiet bar: which folder, and which photos. It looks different from the section bar above on purpose. */}
      <div className={cn("bg-white rounded-[18px] p-2 mb-3 flex flex-col sm:flex-row sm:items-center gap-2", CARD_SHADOW)}>
        {g.folders.length > 1 && (
          <label className="relative inline-flex items-center flex-shrink-0 max-w-full">
            <span className="sr-only">Folder</span>
            <FolderOpen className="w-4 h-4 text-[#9A5B00] absolute left-3.5 pointer-events-none" />
            <select value={folderAt} onChange={e => { const v = e.target.value; setFolder(v === "all" ? null : g.folders[Number(v)]?.name ?? null); setOpen(null); setLate(false); }}
              className="h-10 w-full sm:w-auto sm:max-w-[240px] pl-10 pr-9 rounded-full bg-[#F5F3FA] text-[13px] font-semibold text-[#17151F] appearance-none truncate focus:outline-none focus-visible:ring-4 focus-visible:ring-[#7D5CEF]/40">
              <option value="all">All folders ({num(c.photos)})</option>
              {g.folders.map((f, i) => <option key={f.name} value={i}>{f.name || "Other photos"} ({num(f.photos)})</option>)}
            </select>
            <ChevronDown className="w-4 h-4 text-[#6B6680] absolute right-3.5 pointer-events-none" />
          </label>
        )}
        {g.folders.length > 1 && <span aria-hidden className="hidden sm:block w-px h-6 bg-[#EEEBF4]" />}
        <div role="group" aria-label="Show photos" className="flex gap-1 overflow-x-auto flex-1 min-w-0 [scrollbar-width:none]">
          {filters.map(f => {
            const on = f.value === filter;
            return (
              <button key={f.value || "all"} type="button" aria-pressed={on} onClick={() => { setFilter(f.value); setOpen(null); setLate(false); }}
                className={cn("h-10 px-3 rounded-full text-[13px] font-semibold whitespace-nowrap inline-flex items-center gap-1.5 flex-shrink-0 transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-[#7D5CEF]/40",
                  on ? "bg-[#EEE8FD] text-[#4B32B8]" : "text-[#4A4658] hover:bg-[#F5F3FA]")}>
                {f.dot && <span className="w-2 h-2 rounded-full" style={{ background: f.dot }} />}
                {f.label}
                {f.count !== undefined && <span className={cn("text-[12px] tabular-nums", on ? "text-[#4B32B8]/80" : "text-[#6B6680]")}>{num(f.count)}</span>}
              </button>
            );
          })}
        </div>
      </div>
      {filter === "failed" && c.failed > 0 && (
        <button type="button" onClick={retry} className={cn("mb-4 h-10 px-4 rounded-full bg-white text-[13px] font-semibold text-[#17151F] inline-flex items-center gap-1.5", CARD_SHADOW)}><RefreshCw className="w-4 h-4" />Try these again</button>
      )}

      {list.failed && <NotFresh className="mb-3" what="Could not read these photos again, so they may have changed. Nothing can be done with them until they are read." onRetry={() => void load()} busy={list.busy} action="Try again" />}
      {list.state === "error" ? <CouldNotLoad what="the photos" onRetry={() => void load()} />
        : list.state === "loading" ? <div className="py-16 flex justify-center text-[#A29DB3]"><Loader2 className="w-6 h-6 animate-spin" /></div>
        : !photos.length ? <p className="text-center text-sm text-[#6B6680] py-12">Nothing here.</p>
        : (
          <>
            <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-7 gap-1.5 sm:gap-2">
              {photos.map((p, i) => {
                const on = picked.has(p.id);
                const label = p.status === "failed" ? "Not read" : p.status !== "ready" ? "Reading…" : p.hidden ? "Hidden" : `${p.faceCount ?? 0} face${p.faceCount === 1 ? "" : "s"}`;
                const canOpen = p.status === "ready" || p.status === "failed";
                return (
                  <div key={p.id} className={cn("relative aspect-[4/5] rounded-[12px] overflow-hidden bg-[#F1EFF6] group", on && "ring-[3px] ring-[#7D5CEF]")}>
                  {/* Tap = open the photo; while some are ticked, tap = tick too. */}
                  <button type="button" onClick={() => (picked.size || !canOpen ? toggle(p.id) : setOpenAt(i))} title={p.error || p.fileName} aria-label={picked.size ? `Choose ${p.fileName}` : `Open ${p.fileName}`}
                    className="absolute inset-0 w-full h-full focus:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-[#7D5CEF]/60">
                    {p.status === "ready" || p.status === "failed"
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={facePhotoUrl(p, 320)} alt={p.fileName} loading="lazy" referrerPolicy="no-referrer" className={cn("w-full h-full object-cover", p.hidden && "opacity-40")} />
                      : <span className="absolute inset-0 flex items-center justify-center text-[#A29DB3]"><Loader2 className="w-5 h-5 animate-spin" /></span>}
                    <span className={cn("absolute left-1.5 bottom-1.5 h-[22px] px-2 rounded-full text-[11.5px] font-bold inline-flex items-center",
                      p.status === "failed" ? "bg-[#FDECEF] text-[#A82743]" : p.hidden ? "bg-[#17151F]/80 text-white" : "bg-white/90 text-[#17151F]")}>{label}</span>
                    {p.highlight && <span className="absolute left-1.5 top-1.5 w-6 h-6 rounded-full bg-[#7D5CEF] text-white flex items-center justify-center"><Star className="w-3.5 h-3.5" fill="currentColor" /></span>}
                    {g.coverPhotoId === p.id && <span className="absolute left-1.5 top-9 h-[22px] px-2 rounded-full bg-[#17151F]/85 text-white text-[11px] font-bold inline-flex items-center">Cover</span>}
                  </button>
                  <button type="button" onClick={() => toggle(p.id)} aria-pressed={on} aria-label={on ? `Untick ${p.fileName}` : `Tick ${p.fileName}`} title={on ? "Untick" : "Tick to choose"}
                    className="absolute right-0 top-0 w-11 h-11 flex items-start justify-end p-1.5 focus:outline-none">
                    <span className={cn("w-6 h-6 rounded-full flex items-center justify-center border-2 transition-opacity", on ? "bg-[#7D5CEF] border-[#7D5CEF] text-white" : "bg-black/20 border-white text-transparent [@media(hover:hover)]:opacity-0 group-hover:opacity-100")}><Check className="w-3.5 h-3.5" strokeWidth={3} /></span>
                  </button>
                  </div>
                );
              })}
            </div>
            {list.more !== "no" && (
              <div className="flex flex-col items-center gap-2 mt-5">
                {list.more === "error" && <p role="alert" className="text-[13px] text-[#A82743]">The next photos did not load.</p>}
                <button type="button" onClick={list.showMore} disabled={list.more === "loading"} className={cn("h-11 px-5 rounded-full bg-white text-[13px] font-semibold text-[#17151F] inline-flex items-center gap-2", CARD_SHADOW)}>
                  {list.more === "loading" && <Loader2 className="w-4 h-4 animate-spin" />}{list.more === "error" ? "Try again" : "Show more"} ({num(list.left)} left)
                </button>
              </div>
            )}
          </>
        )}

      {openAt >= 0 && (() => {
        const ph = photos;
        const p = ph[openAt];
        const url = (x: FacePhoto | undefined, w: number) => (x && (x.status === "ready" || x.status === "failed") ? facePhotoUrl(x, w) : "");
        const isCover = g.coverPhotoId === p.id;
        const btn = "disabled:opacity-50 h-10 px-3.5 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5";
        return (
          <PhotoViewer count={ph.length} index={openAt} onIndex={setOpenAt} onClose={() => setOpenAt(null)}
            src={url(p, 1600)} srcAt={i => url(ph[i], 1600)} thumbAt={i => url(ph[i], 320)} zoomAt={i => url(ph[i], 2560)}
            preload={[ph[openAt + 1], ph[openAt + 2], ph[openAt - 1]].map(x => url(x, 1600)).filter(Boolean)}
            title={p.fileName} sub={[p.folder, p.status === "failed" ? "Could not be read" : p.status !== "ready" ? "Being read" : `${p.faceCount ?? 0} face${p.faceCount === 1 ? "" : "s"} found`, p.hidden ? "Hidden from guests" : ""].filter(Boolean).join(" · ")}
            onKey={e => { if (e.key.toLowerCase() === "h") { void changeOne(p, { highlight: !p.highlight }, p.highlight ? "Highlight removed" : "Marked as Highlight"); return true; } return false; }}
            footer={
              <div className="max-w-2xl mx-auto flex flex-wrap items-center justify-center gap-2">
                <button type="button" disabled={blocked} onClick={() => changeOne(p, { highlight: !p.highlight }, p.highlight ? "Highlight removed" : "Marked as Highlight")} className={cn(btn, p.highlight ? "bg-white text-[#5B3FD0]" : "bg-white/10 hover:bg-white/20")}><Star className="w-4 h-4" fill={p.highlight ? "currentColor" : "none"} />Highlight</button>
                <button type="button" disabled={blocked} onClick={() => changeOne(p, { hidden: !p.hidden }, p.hidden ? "Shown to guests again" : "Hidden from guests")} className={cn(btn, p.hidden ? "bg-white text-[#17151F]" : "bg-white/10 hover:bg-white/20")}>{p.hidden ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}{p.hidden ? "Show to guests" : "Hide"}</button>
                {p.status === "ready" && <button type="button" disabled={blocked} onClick={() => void setCover(isCover ? null : p.id)} className={cn(btn, isCover ? "bg-white text-[#17151F]" : "bg-white/10 hover:bg-white/20")}><Images className="w-4 h-4" />{isCover ? "Cover photo" : "Set as cover"}</button>}
                <button type="button" disabled={blocked} onClick={() => removeOne(p)} aria-label="Remove photo" className="w-10 h-10 rounded-full bg-white/10 hover:bg-[#C2304F] disabled:opacity-50 flex items-center justify-center"><Trash2 className="w-4 h-4" /></button>
              </div>
            } />
        );
      })()}

      {picked.size > 0 && (() => {
        // Phone: one switch each for Highlight and Hide, so every action fits on screen without sliding.
        const chosen = photos.filter(p => picked.has(p.id));
        const allStar = chosen.length > 0 && chosen.every(p => p.highlight);
        const allHidden = chosen.length > 0 && chosen.every(p => p.hidden);
        return (
          <>
            <div role="toolbar" aria-label="Chosen photos" className="sm:hidden fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+84px)] z-30 bg-[#17151F] text-white rounded-[24px] px-2 pt-1.5 pb-2 shadow-[0_18px_40px_-12px_rgba(23,21,31,.6)] animate-[sp-sheet-up_.22s_cubic-bezier(.2,.8,.2,1)_both]">
              <div className="flex items-center justify-between pl-3">
                <span className="text-[13.5px] font-bold tabular-nums" aria-live="polite">{picked.size} chosen</span>
                <button type="button" onClick={clear} className="h-11 px-3 rounded-full text-[13.5px] font-semibold text-white/80 active:bg-white/10">Cancel</button>
              </div>
              <div className="flex gap-1">
                <Tile off={blocked} icon={Star} label={allStar ? "No highlight" : "Highlight"} on={allStar} onClick={() => change({ highlight: !allStar }, allStar ? "Highlight removed" : "Marked as Highlights")} />
                <Tile off={blocked} icon={allHidden ? Eye : EyeOff} label={allHidden ? "Show" : "Hide"} onClick={() => change({ hidden: !allHidden }, allHidden ? "Shown to guests again" : "Hidden from guests")} />
                {picked.size === 1 && <Tile off={blocked} icon={Images} label="Cover" onClick={cover} />}
                <Tile off={blocked} icon={Trash2} label="Remove" onClick={remove} danger />
              </div>
            </div>
            <div className="max-sm:hidden fixed left-1/2 -translate-x-1/2 bottom-[calc(env(safe-area-inset-bottom)+84px)] lg:bottom-6 z-30 max-w-[calc(100vw-24px)]">
              <div className="bg-[#17151F] text-white rounded-full pl-4 pr-1.5 py-1.5 flex items-center gap-1 shadow-[0_18px_40px_-12px_rgba(23,21,31,.6)] overflow-x-auto [scrollbar-width:none]">
                <span className="text-[13px] font-bold tabular-nums whitespace-nowrap mr-1">{picked.size} chosen</span>
                <Act off={blocked} icon={Star} label="Highlight" onClick={() => change({ highlight: true }, "Marked as Highlights")} />
                <Act off={blocked} icon={X} label="No highlight" onClick={() => change({ highlight: false }, "Highlight removed")} />
                <Act off={blocked} icon={EyeOff} label="Hide" onClick={() => change({ hidden: true }, "Hidden from guests")} />
                <Act off={blocked} icon={Check} label="Show" onClick={() => change({ hidden: false }, "Shown to guests again")} />
                {picked.size === 1 && <Act off={blocked} icon={Images} label="Cover" onClick={cover} />}
                <Act off={blocked} icon={Trash2} label="Remove" onClick={remove} danger />
                <button type="button" onClick={clear} aria-label="Clear" className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center flex-shrink-0"><X className="w-4 h-4" /></button>
              </div>
            </div>
          </>
        );
      })()}
    </div>
  );
}

function Tile({ icon: Icon, label, onClick, danger, on, off }: { icon: React.ElementType; label: string; onClick: () => void; danger?: boolean; on?: boolean; off?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={off} className={cn("disabled:opacity-50 flex-1 min-w-0 h-[58px] rounded-[16px] flex flex-col items-center justify-center gap-1 text-[12px] font-semibold bg-white/[.07] active:bg-white/15 active:scale-[.97] transition", danger && "text-[#FF9DB0]")}>
      <Icon className="w-[18px] h-[18px]" fill={on ? "currentColor" : "none"} aria-hidden />
      <span className="truncate max-w-full px-1">{label}</span>
    </button>
  );
}

function Act({ icon: Icon, label, onClick, danger, off }: { icon: React.ElementType; label: string; onClick: () => void; danger?: boolean; off?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={off} className={cn("disabled:opacity-50 h-10 px-3 rounded-full text-[12.5px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap flex-shrink-0 hover:bg-white/10", danger && "text-[#FF9DB0]")}>
      <Icon className="w-4 h-4" />{label}
    </button>
  );
}

// ─── Add photos ───────────────────────────────────────────────────────────────

type Folder = { path: string; photos: number; added: number; raw: number; other: number };
type Sources = { /** Drive did not answer: an empty list is then not "no photos" */ unread?: boolean; driveConnected: boolean; credits: Credits; raw?: Folder[]; delivery?: Folder[]; uploaded?: Folder[] };
type Way = "upload" | "raw" | "delivery";
const cleanFolder = (s: string) => s.replace(/[\\/]+/g, "-").replace(/\s+/g, " ").trim().slice(0, 120);

/** What to say when nothing is known yet, or the gallery takes nothing in. */
const NOT_YET = "These photos are safe on your Google Drive, but the gallery has not confirmed them yet. It is tried again by itself.";
const HELD = "These photos are on your Google Drive, but this gallery takes no photos in right now. Open it again, then add them here.";

/**
 * Three ways in, the cheapest first:
 *  - Upload: pick only the good photos on this phone or computer. They go to the program's Drive ("Face search / <folder>")
 *    and are added as they arrive. Each photo costs 1 credit, so this is what we suggest.
 *  - Raw files / Delivery files: whole folders of this program that are already on Drive.
 */
function AddPhotos({ g, onClose, onAdded, onRefresh }: { g: FaceDetail; onClose: () => void; onAdded: () => void; onRefresh: () => void }) {
  const id = g.id;
  // Each Drive list is asked for on its own and shown as soon as it arrives; Upload needs neither.
  const [raw, setRaw] = useState<{ folders: Folder[]; uploaded: Folder[] } | null>(null);
  const [delivery, setDelivery] = useState<Folder[] | null>(null);
  const [driveOk, setDriveOk] = useState<boolean | null>(null);
  /** Drive lists that could not be read; `look` goes up with Try again. */
  const [lost, setLost] = useState({ raw: false, delivery: false });
  const [look, setLook] = useState(0);
  const [credits, setCredits] = useState<Credits | null>(g.credits ?? null);
  const [way, setWay] = useState<Way>("upload");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [files, setFiles] = useState<File[]>([]);
  const [folderName, setFolderName] = useState("");
  const [saving, setSaving] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let on = true;
    const ask = (only: "raw" | "delivery") => apiFetch(`${API}/face-search/${id}/sources?only=${only}`).then(r => (r.ok ? r.json() : null)).catch(() => null) as Promise<Sources | null>;
    void ask("raw").then(d => {
      if (!on) return;
      setLost(l => ({ ...l, raw: !d || (!!d.unread && !d.raw?.length) }));
      setRaw({ folders: d?.raw ?? [], uploaded: d?.uploaded ?? [] });
      if (d) { setDriveOk(d.driveConnected); setCredits(d.credits); } else setDriveOk(v => v ?? true);
    });
    void ask("delivery").then(d => {
      if (!on) return;
      setLost(l => ({ ...l, delivery: !d || (!!d.unread && !d.delivery?.length) }));
      setDelivery(d?.delivery ?? []);
      if (d) setDriveOk(d.driveConnected);
    });
    return () => { on = false; };
  }, [id, look]);

  const have = credits?.total ?? 0;
  const list = way === "raw" ? raw?.folders ?? null : way === "delivery" ? delivery : [];
  const folders = list ?? [];
  const photos = useMemo(() => files.filter(canUpload), [files]);
  // Photos that are already in this gallery are found by content as soon as they are picked, and left out.
  const [same, setSame] = useState<{ of: File[]; res: SameCheck | null; failed?: boolean } | null>(null);
  const [again, setAgain] = useState(0);
  useEffect(() => {
    if (!photos.length) return;
    let on = true;
    checkSamePhotos(id, photos, () => !on).then(res => { if (on) setSame({ of: photos, res }); }, () => { if (on) setSame({ of: photos, res: null, failed: true }); });
    return () => { on = false; };
  }, [id, photos, again]);
  const checked = same?.of === photos ? same : null;
  const checking = photos.length > 0 && !checked;
  const found = checked?.res ?? null;
  const good = found ? photos.filter(f => !found.skip.has(f) && !found.back.has(f)) : photos;
  const back = found?.back.size ?? 0;
  const twice = found ? found.skip.size - found.here : 0;
  const rawLeft = files.filter(f => isRawName(f.name)).length;
  const otherLeft = files.length - photos.length - rawLeft;
  const groups = [...byFolder(good).entries()];
  const waiting = (raw?.uploaded ?? []).reduce((n, f) => n + (f.photos - f.added), 0);
  const toAdd = way === "upload" ? good.length + back : folders.filter(f => picked.has(f.path)).reduce((n, f) => n + (f.photos - f.added), 0);
  // Photos that come back from Drive were paid for before.
  const cost = way === "upload" ? good.length : toAdd;
  const short = cost > have;

  async function addFromDrive() {
    if (!toAdd || saving || way === "upload") return;
    setSaving(true);
    const r = await apiFetch(`${API}/face-search/${id}/import`, json({ source: way, folders: [...picked] })).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setSaving(false);
    // No answer: they may be in. Adding the same folder again never adds or charges a photo twice.
    if (!r) { onRefresh(); return notify("No answer came, so it is not known if the photos were added. Press Add again: nothing is added or charged twice.", { error: true }); }
    if (!r.ok) return notify(errText(d, "Could not add the photos. Please try again."), { error: true });
    notify(d.added ? `${num(d.added)} photos added. They are being read now.` : "These photos are already in the gallery.");
    onAdded();
  }

  async function catchUp(quiet = false, ask: SyncAsk = {}) {
    const d = await confirmFace(id, ask, true);
    if (d.state !== "sure") return d;
    if (d.added) onRefresh();
    if (d.short) notify(`${num(d.short)} uploaded photo${d.short === 1 ? " is" : "s are"} waiting: not enough credits.`, { error: true });
    else if (d.added && !quiet) notify(`${num(d.added)} photo${d.added === 1 ? "" : "s"} added. They are being read now.`);
    return d;
  }

  async function upload() {
    // A program's photos go into its raw files; a client-only gallery's into its own folder (id = the gallery)
    const programId = g.program?.id;
    const where = programId ? { kind: "raw" as const, id: programId } : { kind: "selection" as const, id };
    if (!toAdd || saving || !found) return;
    setSaving(true);
    let returned = 0;
    if (back) {
      const r = await apiFetch(`${API}/face-search/${id}/uploads/restore`, json({ ids: [...found.back.values()] })).catch(() => null);
      const d = r ? await r.json().catch(() => ({})) : {};
      if (!r?.ok) { setSaving(false); if (!r) onRefresh(); return notify(r ? errText(d, "Could not add the photos. Please try again.") : "No answer came. Press Add again: nothing is added or charged twice.", { error: true }); }
      returned = Number(d.added) || 0;
      if (returned) onRefresh();
      if (!good.length) {
        setSaving(false);
        notify(returned ? `${num(returned)} photo${returned === 1 ? "" : "s"} added back. No credits used.` : "These photos are already in the gallery.");
        return onAdded();
      }
    }
    // The folder check (same names) for every folder first: nothing is sent when it can't be done.
    const there: string[] = [];
    const plans: { path: string; files: File[]; plans?: ReturnType<typeof applyDuplicateChoice>["plans"] }[] = [];
    try {
      for (const [name, list] of groups) {
        const folder = cleanFolder(name || folderName);
        const path = folder ? `${FACE_UPLOAD_PATH}/${folder}` : FACE_UPLOAD_PATH;
        // A photo that is already in the Drive folder is not sent again; the catch-up adds it.
        const check = await checkDuplicates({ files: list, bookingId: where.id, folderFor: () => path, kind: where.kind });
        const plan = applyDuplicateChoice(check, "skip");
        there.push(...[...check.same.values()].map(x => x.id));
        plans.push({ path, files: plan.files, plans: plan.plans });
      }
    } catch {
      setSaving(false);
      return notify("Could not check your Google Drive, so nothing was uploaded. Please try again.", { error: true });
    }
    // Catch up a few seconds after files arrive (and at least every 20 s while they keep coming).
    let timer: ReturnType<typeof setTimeout> | undefined;
    let first = 0, held = false;
    const soon = () => {
      const now = Date.now();
      if (!first) first = now;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { timer = undefined; first = 0; void catchUp(true).then(d => { if (d.state === "held" && !held) { held = true; notify(HELD, { error: true }); } }); }, now - first > 20000 ? 0 : 3000);
    };
    let started = 0;
    for (const plan of plans) {
      started += plan.files.length;
      uploadToDrive({
        kind: where.kind, files: plan.files, bookingId: where.id, bookingName: g.program?.eventName || g.title,
        folderFor: () => plan.path, plans: plan.plans, onDone: soon,
        // Kept with the unfinished list, so an upload continued after a closed tab still lands in this gallery.
        syncPath: `/face-search/${id}/uploads/sync`,
      });
    }
    setSaving(false);
    if (started) { notify(`Uploading ${num(started)} photo${started === 1 ? "" : "s"}. They join the gallery as they arrive.`); soon(); if (there.length) void catchUp(true, { ids: there }); }
    else {
      const d = await catchUp(true, { ids: there });
      if (d.state === "unknown") notify(NOT_YET, { error: true });
      else if (d.state === "held") notify(HELD, { error: true });
      else if (d.added) notify(`${num(d.added)} photo${d.added === 1 ? " was" : "s were"} already on Drive and ${d.added === 1 ? "is" : "are"} added now.`);
      else if (!d.short) notify("These photos are already in the gallery.");
    }
    onAdded();
  }

  async function addWaiting() {
    if (saving) return;
    setSaving(true);
    const d = await catchUp(false, { all: true });
    setSaving(false);
    if (d.state === "held") return notify(HELD, { error: true });
    if (d.state === "unknown") notify(NOT_YET, { error: true });
    if (d.state === "unknown" || d.added) onAdded();
  }

  const pick = (list: FileList | null) => { setFiles([...(list ?? [])]); };

  return (
    <FormDrawer open onClose={onClose} icon={ImagePlus} color="violet" title="Add photos" sub={g.program ? `Only photos of ${g.program.number}. They stay in your Google Drive.` : `Photos for ${g.client?.name || "this client"}. They are saved on your Google Drive.`}
      footer={<>
        <button type="button" onClick={onClose} className="h-12 px-5 rounded-full bg-[#F5F3FA] text-[15px] font-semibold text-[#17151F]">Cancel</button>
        <button type="button" onClick={way === "upload" ? upload : addFromDrive} disabled={!toAdd || saving || short || (way === "upload" && !found)}
          className="flex-1 h-12 rounded-full bg-[#7D5CEF] text-white text-[15px] font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-2">
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}
          {way === "upload" ? (checking ? "Checking photos…" : found && !toAdd ? "No new photos" : toAdd ? `${good.length ? "Upload" : "Add back"} ${num(toAdd)} photo${toAdd === 1 ? "" : "s"}` : "Choose photos first") : toAdd ? `Add ${num(toAdd)} photos` : "Choose folders"}
        </button>
      </>}>
      {g.program && <div role="radiogroup" aria-label="Where are the photos?" className="grid grid-cols-3 gap-2 mb-4">
        {([
          { v: "upload", label: "Upload", hint: "Best: only good photos", icon: MonitorUp },
          { v: "raw", label: "Raw files", hint: raw ? `${raw.folders.length} folder${raw.folders.length === 1 ? "" : "s"}` : "On Drive", icon: HardDrive },
          { v: "delivery", label: "Delivery files", hint: delivery ? `${delivery.length} folder${delivery.length === 1 ? "" : "s"}` : "On Drive", icon: PackageCheck },
        ] as { v: Way; label: string; hint: string; icon: React.ElementType }[]).map(o => {
          const on = way === o.v;
          return (
            <button key={o.v} type="button" role="radio" aria-checked={on} onClick={() => { setWay(o.v); setPicked(new Set()); }}
              className={cn("relative min-w-0 rounded-[16px] px-2 py-3 flex flex-col items-center gap-1 text-center transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-[#7D5CEF]/40",
                on ? "bg-[#EEE8FD] ring-2 ring-[#7D5CEF]" : cn("bg-white", CARD_SHADOW))}>
              <o.icon className={cn("w-5 h-5", on ? "text-[#4B32B8]" : "text-[#4A4658]")} />
              <span className={cn("text-[13.5px] font-bold leading-tight", on ? "text-[#4B32B8]" : "text-[#17151F]")}>{o.label}</span>
              <span className="text-[11.5px] leading-tight text-[#6B6680]">{o.hint}</span>
            </button>
          );
        })}
      </div>}

      {driveOk === false ? <p className={cn("bg-white rounded-[20px] p-4 text-sm text-[#4A4658]", CARD_SHADOW)}>Google Drive is not connected. Connect it in <Link href="/settings?pane=integrations" className="font-semibold text-[#5B3FD0]">Settings</Link> first.</p>
        : way === "upload" ? (
          <>
            <div className="mb-4 rounded-[16px] bg-[#EEE8FD] px-3.5 py-3 flex gap-3">
              <Coins className="w-5 h-5 text-[#4B32B8] flex-shrink-0 mt-0.5" />
              <p className="text-[13px] leading-snug text-[#33268A]"><b>Each photo uses 1 credit.</b> Pick your good photos only. Leave out blurred, repeated and test shots, and you pay for less. Want your logo on them? Export with your watermark before you upload.</p>
            </div>

            {waiting > 0 && (
              <div className={cn("bg-white rounded-[20px] p-4 mb-4 flex items-center gap-3", CARD_SHADOW)}>
                <p className="flex-1 text-[13.5px] text-[#17151F]"><b>{num(waiting)} uploaded photo{waiting === 1 ? " is" : "s are"} not in the gallery yet.</b> <span className="text-[#6B6680]">Adding {waiting === 1 ? "it" : "them"} uses {num(Math.min(waiting, have))} credit{Math.min(waiting, have) === 1 ? "" : "s"}.</span></p>
                <button type="button" onClick={addWaiting} disabled={saving || !have} className="h-10 px-4 rounded-full bg-[#17151F] text-white text-[13px] font-semibold disabled:opacity-50 flex-shrink-0">Add now</button>
              </div>
            )}

            <div className={cn("bg-white rounded-[20px] p-5 text-center", CARD_SHADOW)}>
              <span className="mx-auto w-12 h-12 rounded-[16px] bg-[#EEE8FD] text-[#4B32B8] flex items-center justify-center mb-3"><MonitorUp className="w-6 h-6" /></span>
              <p className="text-[15px] font-bold text-[#17151F]">Upload from this phone or computer</p>
              <p className="text-[13px] text-[#6B6680] mt-1 mb-4">JPG, PNG, WebP or HEIC. They are saved in this program&apos;s Google Drive, in &quot;{FACE_UPLOAD_PATH}&quot;.</p>
              <div className="flex flex-wrap justify-center gap-2">
                <button type="button" onClick={() => fileInput.current?.click()} className="h-11 px-5 rounded-full bg-[#17151F] text-white text-[13.5px] font-semibold inline-flex items-center gap-1.5"><ImagePlus className="w-4 h-4" />Choose photos</button>
                <button type="button" onClick={() => folderInput.current?.click()} className="h-11 px-5 rounded-full bg-[#F5F3FA] text-[#17151F] text-[13.5px] font-semibold hidden [@media(pointer:fine)]:inline-flex items-center gap-1.5"><FolderUp className="w-4 h-4" />Choose a folder</button>
              </div>
              <input ref={fileInput} type="file" multiple accept="image/jpeg,image/png,image/webp,image/heic,image/heif" className="hidden" onChange={e => { pick(e.target.files); e.target.value = ""; }} />
              <input ref={folderInput} type="file" multiple className="hidden" {...({ webkitdirectory: "", directory: "" } as Record<string, string>)} onChange={e => { pick(e.target.files); e.target.value = ""; }} />
            </div>

            {files.length > 0 && (
              <div className={cn("bg-white rounded-[20px] p-4 mt-4", CARD_SHADOW)}>
                <p className="text-[14px] font-bold text-[#17151F] flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 text-[#1F8A5B]" />{found && !toAdd ? "Nothing new to upload" : `${num(toAdd)} photo${toAdd === 1 ? "" : "s"} ready to upload`}</p>
                {checking && <p className="text-[12.5px] text-[#6B6680] mt-1" role="status">Checking for photos you already have…</p>}
                {checked?.failed && <p className="text-[12.5px] text-[#A82743] mt-1" role="alert">Could not check for photos you already have. <button type="button" onClick={() => { setSame(null); setAgain(n => n + 1); }} className="font-semibold underline">Try again</button></p>}
                {found && found.here > 0 && <p className="text-[12.5px] text-[#4A4658] mt-1">{num(found.here)} already in this gallery, left out. No credits used.</p>}
                {twice > 0 && <p className="text-[12.5px] text-[#4A4658] mt-1">{num(twice)} picked twice, left out.</p>}
                {back > 0 && <p className="text-[12.5px] text-[#4A4658] mt-1">{num(back)} removed from this gallery before: added back free.</p>}
                {rawLeft > 0 && <p className="text-[12.5px] text-[#8A5200] mt-1">{num(rawLeft)} RAW file{rawLeft === 1 ? "" : "s"} left out. Export JPGs first.</p>}
                {otherLeft > 0 && <p className="text-[12.5px] text-[#A82743] mt-1">{num(otherLeft)} other file{otherLeft === 1 ? "" : "s"} left out (not a photo).</p>}
                {groups.some(([name]) => name) ? (
                  <ul className="mt-3 space-y-1.5">
                    {groups.map(([name, list]) => (
                      <li key={name} className="flex items-center gap-2 text-[13.5px] text-[#17151F]"><FolderOpen className="w-4 h-4 text-[#9A5B00] flex-shrink-0" /><span className="flex-1 min-w-0 truncate font-semibold">{name || "Other photos"}</span><span className="tabular-nums text-[#6B6680]">{num(list.length)}</span></li>
                    ))}
                  </ul>
                ) : good.length > 0 && (
                  <div className="mt-3">
                    {/* Folders this gallery already has: one tap puts the new photos in the same folder */}
                    {g.folders.some(f => f.name) && (
                      <div className="mb-3">
                        <p className="text-xs font-semibold text-[#6B6680] mb-1.5">Add to a folder you already have</p>
                        <div className="flex flex-wrap gap-1.5">
                          {g.folders.filter(f => f.name).map(f => { const on = folderName.trim().toLowerCase() === f.name.toLowerCase(); return (
                            <button key={f.name} type="button" aria-pressed={on} onClick={() => setFolderName(on ? "" : f.name)}
                              className={cn("sp-press min-h-10 max-w-full pl-3 pr-3.5 rounded-full border text-[13.5px] font-semibold inline-flex items-center gap-2 transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-[#7D5CEF]/40", on ? "bg-[#F3EEFF] border-[#B9ADEB] text-[#4B32B8]" : "bg-white border-[#DDD8E8] text-[#17151F] hover:bg-[#F5F3FA]")}>
                              {on ? <Check className="w-4 h-4 flex-shrink-0" strokeWidth={3} aria-hidden /> : <FolderOpen className="w-4 h-4 flex-shrink-0 text-[#9A5B00]" aria-hidden />}
                              <span className="truncate">{f.name}</span><span className="tabular-nums text-[12.5px] font-medium text-[#6B6680]">{num(f.photos)}</span>
                            </button>
                          ); })}
                        </div>
                      </div>
                    )}
                    <label htmlFor="fs-up-folder" className="block text-xs font-semibold text-[#6B6680] mb-1.5">{g.folders.some(f => f.name) ? "Or a new folder name (optional)" : "Folder name (optional)"}</label>
                    <input id="fs-up-folder" className={inputCls} value={folderName} maxLength={120} placeholder="Holud, Wedding, Reception" onChange={e => setFolderName(e.target.value)} />
                  </div>
                )}
              </div>
            )}
          </>
        )
        : list === null ? (
          <div className="py-10 flex flex-col items-center gap-2 text-[#6B6680]" role="status">
            <Loader2 className="w-6 h-6 animate-spin text-[#A29DB3]" aria-hidden />
            <p className="text-[13px]">Looking in this program&apos;s {way === "raw" ? "raw files" : "delivery files"} on Drive…</p>
          </div>
        )
        : lost[way] ? <CouldNotLoad what="the folders on Google Drive" onRetry={() => { setRaw(null); setDelivery(null); setLook(n => n + 1); }} />
        : folders.length === 0 ? <p className={cn("bg-white rounded-[20px] p-4 text-sm text-[#4A4658]", CARD_SHADOW)}>No photos in this program&apos;s {way === "raw" ? "raw files" : "delivery files"} yet. Use Upload, or add them from the program page first.</p>
        : (
          <Group title={`${g.program?.number ? `${g.program.number}: ` : ""}${way === "raw" ? "raw files" : "delivery files"}`} note="RAW camera files (CR3, ARW, NEF) and videos are left out and cost nothing.">
            {folders.map(f => {
              const left = f.photos - f.added;
              const on = picked.has(f.path);
              const parts = [`${num(f.photos)} photo${f.photos === 1 ? "" : "s"}`, f.added ? `${num(f.added)} already added` : "", f.raw ? `${num(f.raw)} RAW left out` : "", f.other ? `${num(f.other)} other files left out` : ""].filter(Boolean);
              return (
                <button key={f.path} type="button" disabled={!left} aria-pressed={on}
                  onClick={() => setPicked(s => { const n = new Set(s); if (n.has(f.path)) n.delete(f.path); else n.add(f.path); return n; })}
                  className={cn("w-full text-left px-4 py-3 flex items-center gap-3 min-h-[60px] disabled:opacity-55", on && "bg-[#F6F2FF]")}>
                  <span className={cn("w-6 h-6 rounded-[8px] border-2 flex items-center justify-center flex-shrink-0", on ? "bg-[#7D5CEF] border-[#7D5CEF] text-white" : "border-[#D6D2E0] text-transparent")}><Check className="w-3.5 h-3.5" strokeWidth={3} /></span>
                  <FolderOpen className="w-5 h-5 text-[#9A5B00] flex-shrink-0" />
                  <span className="flex-1 min-w-0">
                    <span className="block text-[14px] font-semibold text-[#17151F] truncate">{f.path || "Main folder"}</span>
                    <span className={cn("block text-xs", !f.photos ? "text-[#A82743]" : "text-[#6B6680]")}>{!f.photos ? "Only RAW files here. Export JPGs first." : parts.join(" · ")}</span>
                  </span>
                  <span className="text-[15px] font-bold tabular-nums text-[#17151F]">{num(left)}</span>
                </button>
              );
            })}
          </Group>
        )}

      {driveOk !== false && (
        <div className={cn("bg-white rounded-[20px] px-4 py-3.5 text-[13.5px] space-y-2 mt-4", CARD_SHADOW)}>
          <p className="flex justify-between"><span className="text-[#6B6680]">Photos to add</span><b className="tabular-nums">{num(toAdd)}</b></p>
          <p className="flex justify-between"><span className="text-[#6B6680]">Credits needed (1 per photo)</span><b className="tabular-nums">{num(cost)}</b></p>
          <p className="flex justify-between pt-2 border-t border-[#EEEBF4]"><span className="text-[#6B6680]">Your credits after this</span><b className={cn("tabular-nums", short && "text-[#A82743]")}>{short ? `${num(cost - have)} short` : num(have - cost)}</b></p>
          {short && <p className="text-[#A82743] text-[13px]">Not enough credits. You have {num(have)}. <Link href="/face-search/credits" className="font-semibold underline">See credits</Link></p>}
          <p className="text-xs text-[#6B6680]">{way === "upload" ? "The upload runs in the corner of the screen. You can keep working." : "Reading runs in the background. You can keep working."}</p>
        </div>
      )}
    </FormDrawer>
  );
}

// ─── Cover photo ──────────────────────────────────────────────────────────────

/** Choose the cover: the first photo guests see, and the picture of the link on WhatsApp / Facebook. */
function FaceCover({ g, onClose, onSaved }: { g: FaceDetail; onClose: () => void; onSaved: (d: FaceDetail) => void }) {
  const list = useGrown(`${API}/face-search/${g.id}/photos?filter=ready`, photosOf, 120);
  const items: CoverItem[] = (list.rows ?? []).filter(p => !p.hidden).map(p => ({ id: p.id, src: facePhotoUrl(p, 320), name: p.fileName }));
  return (
    <CoverPicker items={items} current={g.coverPhotoId ?? null} loading={list.state === "loading"} onRetry={list.state === "error" ? () => void list.load() : undefined} who="a guest" auto="the first Highlight (or the first photo)"
      cover={g.cover ? facePhotoUrl(g.cover, 1200) : ""} focus={g.coverFocus ?? null} uploaded={!!g.coverImage}
      onUpload={async file => {
        const r = await sendCover(`${API}/face-search/${g.id}/cover`, file, apiFetch);
        if (!r.ok) { notify(r.error, { error: true }); return false; }
        onSaved(r.data as FaceDetail);
        notify("Cover uploaded — now adjust how it sits");
        return true;
      }}
      onFocus={async focus => {
        const r = await apiFetch(`${API}/face-search/${g.id}`, json({ coverFocus: focus }, "PATCH")).catch(() => null);
        if (!r?.ok) { notify("Could not save. Please try again.", { error: true }); return false; }
        onSaved(await r.json());
        notify("Cover saved");
        return true;
      }}
      more={list.more !== "no" ? { left: list.left, busy: list.more === "loading", failed: list.more === "error", load: list.showMore } : undefined}
      onClose={onClose}
      onPick={async id => {
        const r = await apiFetch(`${API}/face-search/${g.id}`, json({ coverPhotoId: id }, "PATCH")).catch(() => null);
        if (!r?.ok) { notify("Could not set the cover. Please try again.", { error: true }); return false; }
        onSaved(await r.json());
        notify(id ? "Cover photo set — guests see it first" : "StuPanel chooses the cover now");
        return true;
      }} />
  );
}
