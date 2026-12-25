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
  FACE_STATUS, FACE_UPLOAD_PATH, day, errText, facePhotoUrl, num,
  type Credits, type FaceDetail, type FacePhoto,
} from "@/lib/face";

type Tab = "photos" | "guests" | "live" | "share" | "settings";
const TABS = ["photos", "guests", "live", "share", "settings"] as const;
type Filter = "" | "ready" | "waiting" | "noface" | "failed" | "hidden" | "highlights";
const json = (body: unknown, method = "POST") => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export default function FaceGalleryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [g, setG] = useState<FaceDetail | null>(null);
  const [missing, setMissing] = useState(false);
  const [failed, setFailed] = useState(false);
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

  const load = useCallback(async () => {
    const r = await apiFetch(`${API}/face-search/${id}`).catch(() => null);
    if (r?.status === 404) return setMissing(true);
    if (r?.ok) setG(await r.json());
    setFailed(!r?.ok);
  }, [id]);
  useEffect(() => { load(); }, [load]);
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
    const t = setTimeout(() => { load(); setTick(n => n + 1); }, 3000); // the gallery takes them in a moment later
    return () => clearTimeout(t);
  }, [livePhotos, load]);

  // While photos are being read, look again every few seconds.
  const waiting = g?.counts.waiting ?? 0;
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => { load(); setTick(n => n + 1); }, 4000);
    return () => clearInterval(t);
  }, [waiting, load]);

  async function act(action: "publish" | "unpublish" | "close" | "reopen") {
    if (busy) return;
    setBusy(true);
    const r = await apiFetch(`${API}/face-search/${id}/action`, json({ action })).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r?.ok) return notify(errText(d, "Could not do that. Please try again."), { error: true });
    setG(d);
    if (action === "publish") setChecking(false);
    // Opening a closed gallery goes back to what it was: published before = guests can use it again.
    notify(d.status === "published" ? (action === "publish" ? "Published. Guests can find their photos now." : "Open again. Guests can find their photos.") : action === "close" ? "Gallery closed." : action === "reopen" ? "Open again. Publish it when the photos are ready." : "Unpublished. Guests can't see the photos now.");
  }

  if (missing) return <EmptyState icon={ScanFace} title="Gallery not found" text="It may have been removed." action={<Link href="/face-search" className="h-11 px-5 rounded-full bg-[#17151F] text-white text-sm font-semibold inline-flex items-center">Back to AI Face Search</Link>} />;
  if (!g && failed) return <CouldNotLoad what="this gallery" onRetry={() => { setFailed(false); void load(); }} />;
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
      if (r?.ok) { notify("Trying again"); load(); setTick(n => n + 1); } else notify(errText(r ? await r.json().catch(() => ({})) : {}, "Could not try again. Please try later."), { error: true });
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

      <div className={cn("empty:hidden", inSettings && "lg:px-5 lg:pt-3", quiet && "max-lg:hidden")}>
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
      {tab === "photos" && <ClientTab g={g} onChanged={() => { load(); setTick(n => n + 1); }} onSettings={() => toSettings("in")} />}
      {tab === "photos" && <Photos g={g} tick={tick} onChanged={load} onAdd={() => setAdding(true)} />}
      {previewing && <ClientPreview src={`${g.link}?preview=1`} title="Guest preview" onClose={() => setPreviewing(false)}
        note={g.status === "published" ? "What guests see when they open the link. Taps here are not counted." : "What guests will see once you publish. A search works only after Publish."} />}
      {choosingCover && <FaceCover g={g} onClose={() => setChoosingCover(false)} onSaved={setG} />}
      {tab === "guests" && <GuestsTab id={g.id} title={g.title} status={g.status} onSettings={toSettings} />}
      {tab === "live" && <LiveTab g={g} onSettings={() => toSettings("in")} onChanged={() => { load(); setTick(n => n + 1); }} />}
      {tab === "share" && <ShareTab g={g} onSaved={setG} onSettings={toSettings} />}
      {tab === "settings" && <GallerySettings g={g} page={page} onPage={openPage} onBack={oneBack ?? leaveSettings} slot={slot} onSaved={setG} onCover={() => setChoosingCover(true)} onRemoved={() => router.replace("/face-search")} onAct={act}
        looks={g.status === "draft" ? checks.filter(x => (x.tone === "stop" || x.tone === "warn") && !x.set).map(x => ({ key: x.title, title: x.title, text: x.text, stop: x.tone === "stop", button: x.go?.label, onPress: x.go && (() => void goFix(x.go!.to)) })) : []} />}

      {adding && <AddPhotos g={g} onClose={() => setAdding(false)} onRefresh={() => { load(); setTick(n => n + 1); }}
        onAdded={() => { setAdding(false); setTab("photos"); load(); setTick(n => n + 1); }} />}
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

function Photos({ g, tick, onChanged, onAdd }: { g: FaceDetail; tick: number; onChanged: () => void; onAdd: () => void }) {
  const [filter, setFilter] = useState<Filter>("");
  const [folder, setFolder] = useState<string | null>(null);
  const [list, setList] = useState<{ total: number; photos: FacePhoto[] } | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [more, setMore] = useState(false);
  /** The list could not be read; `again` goes up with Try again. */
  const [failed, setFailed] = useState(false);
  const [again, setAgain] = useState(0);
  /** The photo opened big (its place in the list). */
  const [openAt, setOpenAt] = useState<number | null>(null);

  const query = useCallback((skip: number) => {
    const p = new URLSearchParams({ take: "200", skip: String(skip) });
    if (filter) p.set("filter", filter);
    if (folder !== null) p.set("folder", folder);
    return apiFetch(`${API}/face-search/${g.id}/photos?${p}`).then(r => (r.ok ? r.json() : null)).catch(() => null);
  }, [g.id, filter, folder]);

  const shownFor = useRef<typeof query | null>(null);
  useEffect(() => {
    let on = true;
    // Looked at again while photos are read: what "Show more" brought stays on the page.
    const same = shownFor.current === query;
    query(0).then(d => {
      if (!on) return;
      setFailed(!d);
      if (!d) return;
      shownFor.current = query;
      setList(l => { if (!same || !l || l.photos.length <= d.photos.length || d.photos.length < 200) return d; const ids = new Set(d.photos.map((p: FacePhoto) => p.id)); return { total: d.total, photos: [...d.photos, ...l.photos.slice(200).filter(p => !ids.has(p.id))].slice(0, d.total) }; });
    });
    return () => { on = false; };
  }, [query, tick, again]);

  async function loadMore() {
    if (!list || more) return;
    setMore(true);
    const d = await query(list.photos.length);
    setMore(false);
    if (!d) return notify("Could not load more photos. Please try again.", { error: true });
    setList(l => { const ids = new Set((l?.photos ?? []).map(p => p.id)); return { total: d.total, photos: [...(l?.photos ?? []), ...d.photos.filter((p: FacePhoto) => !ids.has(p.id))] }; });
  }

  function toggle(id: string) { setPicked(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; }); }

  async function change(body: Record<string, unknown>, done: string) {
    if (busy || !picked.size) return;
    setBusy(true);
    const r = await apiFetch(`${API}/face-search/${g.id}/photos`, json({ ids: [...picked], ...body }, "PATCH")).catch(() => null);
    setBusy(false);
    if (!r?.ok) return notify("Could not change these photos. Please try again.", { error: true });
    notify(done); setPicked(new Set()); const d = await query(0); if (d) setList(d); onChanged();
  }
  /** One photo from the viewer: highlight, hide / show. */
  async function changeOne(p: FacePhoto, body: { highlight?: boolean; hidden?: boolean }, done: string) {
    const r = await apiFetch(`${API}/face-search/${g.id}/photos`, json({ ids: [p.id], ...body }, "PATCH")).catch(() => null);
    if (!r?.ok) return notify("Could not change this photo. Please try again.", { error: true });
    notify(done);
    setList(l => (l ? { ...l, photos: l.photos.map(x => (x.id === p.id ? { ...x, ...body } : x)) } : l));
    onChanged();
  }
  async function coverOne(p: FacePhoto) {
    const next = g.coverPhotoId === p.id ? null : p.id;
    const r = await apiFetch(`${API}/face-search/${g.id}`, json({ coverPhotoId: next }, "PATCH")).catch(() => null);
    if (!r?.ok) return notify("Could not set the cover. Please try again.", { error: true });
    notify(next ? "Cover photo set — guests see it first" : "Cover photo removed — StuPanel chooses one"); onChanged();
  }
  async function removeOne(p: FacePhoto) {
    if (!(await askConfirm({ title: "Remove this photo?", message: "It leaves this gallery and guests stop seeing it. The file stays on your Google Drive.", confirmLabel: "Remove", danger: true }))) return;
    const r = await apiFetch(`${API}/face-search/${g.id}/photos/remove`, json({ ids: [p.id] })).catch(() => null);
    if (!r?.ok) return notify("Could not remove this photo. Please try again.", { error: true });
    notify("Photo removed");
    setList(l => (l ? { total: l.total - 1, photos: l.photos.filter(x => x.id !== p.id) } : l));
    setOpenAt(i => (i === null || !list ? null : list.photos.length <= 1 ? null : Math.min(i, list.photos.length - 2)));
    onChanged();
  }

  async function remove() {
    if (busy || !picked.size) return;
    const n = picked.size;
    if (!(await askConfirm({ title: `Remove ${n} photo${n === 1 ? "" : "s"}?`, message: "They leave this gallery and guests stop seeing them. The files stay on your Google Drive. Credits are not given back, but adding the same photos again is free.", confirmLabel: "Remove", danger: true }))) return;
    setBusy(true);
    const r = await apiFetch(`${API}/face-search/${g.id}/photos/remove`, json({ ids: [...picked] })).catch(() => null);
    setBusy(false);
    if (!r?.ok) return notify("Could not remove these photos. Please try again.", { error: true });
    notify(`${n} photo${n === 1 ? "" : "s"} removed`); setPicked(new Set()); const d = await query(0); if (d) setList(d); onChanged();
  }
  async function cover() {
    const [first] = [...picked];
    const r = await apiFetch(`${API}/face-search/${g.id}`, json({ coverPhotoId: first }, "PATCH")).catch(() => null);
    if (!r?.ok) return notify("Could not set the cover. Please try again.", { error: true });
    notify("Cover photo set"); setPicked(new Set()); onChanged();
  }
  async function retry() {
    const r = await apiFetch(`${API}/face-search/${g.id}/retry`, json({})).catch(() => null);
    if (r?.ok) { notify("Trying again"); onChanged(); }
    else notify(errText(r ? await r.json().catch(() => ({})) : {}, "Could not try again. Please try later."), { error: true });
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
            <select value={folderAt} onChange={e => { const v = e.target.value; setFolder(v === "all" ? null : g.folders[Number(v)]?.name ?? null); setPicked(new Set()); }}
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
              <button key={f.value || "all"} type="button" aria-pressed={on} onClick={() => { setFilter(f.value); setPicked(new Set()); }}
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

      {list === null && failed ? <CouldNotLoad what="the photos" onRetry={() => { setFailed(false); setAgain(n => n + 1); }} />
        : list === null ? <div className="py-16 flex justify-center text-[#A29DB3]"><Loader2 className="w-6 h-6 animate-spin" /></div>
        : list.photos.length === 0 ? <p className="text-center text-sm text-[#6B6680] py-12">Nothing here.</p>
        : (
          <>
            <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-7 gap-1.5 sm:gap-2">
              {list.photos.map((p, i) => {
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
            {list.photos.length < list.total && (
              <div className="flex justify-center mt-5">
                <button type="button" onClick={loadMore} disabled={more} className={cn("h-11 px-5 rounded-full bg-white text-[13px] font-semibold text-[#17151F] inline-flex items-center gap-2", CARD_SHADOW)}>
                  {more && <Loader2 className="w-4 h-4 animate-spin" />}Show more ({num(list.total - list.photos.length)} left)
                </button>
              </div>
            )}
          </>
        )}

      {openAt !== null && list?.photos[openAt] && (() => {
        const ph = list.photos;
        const p = ph[openAt];
        const url = (x: FacePhoto | undefined, w: number) => (x && (x.status === "ready" || x.status === "failed") ? facePhotoUrl(x, w) : "");
        const isCover = g.coverPhotoId === p.id;
        const btn = "h-10 px-3.5 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5";
        return (
          <PhotoViewer count={ph.length} index={openAt} onIndex={setOpenAt} onClose={() => setOpenAt(null)}
            src={url(p, 1600)} srcAt={i => url(ph[i], 1600)} thumbAt={i => url(ph[i], 320)} zoomAt={i => url(ph[i], 2560)}
            preload={[ph[openAt + 1], ph[openAt + 2], ph[openAt - 1]].map(x => url(x, 1600)).filter(Boolean)}
            title={p.fileName} sub={[p.folder, p.status === "failed" ? "Could not be read" : p.status !== "ready" ? "Being read" : `${p.faceCount ?? 0} face${p.faceCount === 1 ? "" : "s"} found`, p.hidden ? "Hidden from guests" : ""].filter(Boolean).join(" · ")}
            onKey={e => { if (e.key.toLowerCase() === "h") { void changeOne(p, { highlight: !p.highlight }, p.highlight ? "Highlight removed" : "Marked as Highlight"); return true; } return false; }}
            footer={
              <div className="max-w-2xl mx-auto flex flex-wrap items-center justify-center gap-2">
                <button type="button" onClick={() => changeOne(p, { highlight: !p.highlight }, p.highlight ? "Highlight removed" : "Marked as Highlight")} className={cn(btn, p.highlight ? "bg-white text-[#5B3FD0]" : "bg-white/10 hover:bg-white/20")}><Star className="w-4 h-4" fill={p.highlight ? "currentColor" : "none"} />Highlight</button>
                <button type="button" onClick={() => changeOne(p, { hidden: !p.hidden }, p.hidden ? "Shown to guests again" : "Hidden from guests")} className={cn(btn, p.hidden ? "bg-white text-[#17151F]" : "bg-white/10 hover:bg-white/20")}>{p.hidden ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}{p.hidden ? "Show to guests" : "Hide"}</button>
                {p.status === "ready" && <button type="button" onClick={() => coverOne(p)} className={cn(btn, isCover ? "bg-white text-[#17151F]" : "bg-white/10 hover:bg-white/20")}><Images className="w-4 h-4" />{isCover ? "Cover photo" : "Set as cover"}</button>}
                <button type="button" onClick={() => removeOne(p)} aria-label="Remove photo" className="w-10 h-10 rounded-full bg-white/10 hover:bg-[#C2304F] flex items-center justify-center"><Trash2 className="w-4 h-4" /></button>
              </div>
            } />
        );
      })()}

      {picked.size > 0 && (() => {
        // Phone: one switch each for Highlight and Hide, so every action fits on screen without sliding.
        const chosen = (list?.photos ?? []).filter(p => picked.has(p.id));
        const allStar = chosen.length > 0 && chosen.every(p => p.highlight);
        const allHidden = chosen.length > 0 && chosen.every(p => p.hidden);
        return (
          <>
            <div role="toolbar" aria-label="Chosen photos" className="sm:hidden fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+84px)] z-30 bg-[#17151F] text-white rounded-[24px] px-2 pt-1.5 pb-2 shadow-[0_18px_40px_-12px_rgba(23,21,31,.6)] animate-[sp-sheet-up_.22s_cubic-bezier(.2,.8,.2,1)_both]">
              <div className="flex items-center justify-between pl-3">
                <span className="text-[13.5px] font-bold tabular-nums" aria-live="polite">{picked.size} chosen</span>
                <button type="button" onClick={() => setPicked(new Set())} className="h-11 px-3 rounded-full text-[13.5px] font-semibold text-white/80 active:bg-white/10">Cancel</button>
              </div>
              <div className="flex gap-1">
                <Tile icon={Star} label={allStar ? "No highlight" : "Highlight"} on={allStar} onClick={() => change({ highlight: !allStar }, allStar ? "Highlight removed" : "Marked as Highlights")} />
                <Tile icon={allHidden ? Eye : EyeOff} label={allHidden ? "Show" : "Hide"} onClick={() => change({ hidden: !allHidden }, allHidden ? "Shown to guests again" : "Hidden from guests")} />
                {picked.size === 1 && <Tile icon={Images} label="Cover" onClick={cover} />}
                <Tile icon={Trash2} label="Remove" onClick={remove} danger />
              </div>
            </div>
            <div className="max-sm:hidden fixed left-1/2 -translate-x-1/2 bottom-[calc(env(safe-area-inset-bottom)+84px)] lg:bottom-6 z-30 max-w-[calc(100vw-24px)]">
              <div className="bg-[#17151F] text-white rounded-full pl-4 pr-1.5 py-1.5 flex items-center gap-1 shadow-[0_18px_40px_-12px_rgba(23,21,31,.6)] overflow-x-auto [scrollbar-width:none]">
                <span className="text-[13px] font-bold tabular-nums whitespace-nowrap mr-1">{picked.size} chosen</span>
                <Act icon={Star} label="Highlight" onClick={() => change({ highlight: true }, "Marked as Highlights")} />
                <Act icon={X} label="No highlight" onClick={() => change({ highlight: false }, "Highlight removed")} />
                <Act icon={EyeOff} label="Hide" onClick={() => change({ hidden: true }, "Hidden from guests")} />
                <Act icon={Check} label="Show" onClick={() => change({ hidden: false }, "Shown to guests again")} />
                {picked.size === 1 && <Act icon={Images} label="Cover" onClick={cover} />}
                <Act icon={Trash2} label="Remove" onClick={remove} danger />
                <button type="button" onClick={() => setPicked(new Set())} aria-label="Clear" className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center flex-shrink-0"><X className="w-4 h-4" /></button>
              </div>
            </div>
          </>
        );
      })()}
    </div>
  );
}

function Tile({ icon: Icon, label, onClick, danger, on }: { icon: React.ElementType; label: string; onClick: () => void; danger?: boolean; on?: boolean }) {
  return (
    <button type="button" onClick={onClick} className={cn("flex-1 min-w-0 h-[58px] rounded-[16px] flex flex-col items-center justify-center gap-1 text-[12px] font-semibold bg-white/[.07] active:bg-white/15 active:scale-[.97] transition", danger && "text-[#FF9DB0]")}>
      <Icon className="w-[18px] h-[18px]" fill={on ? "currentColor" : "none"} aria-hidden />
      <span className="truncate max-w-full px-1">{label}</span>
    </button>
  );
}

function Act({ icon: Icon, label, onClick, danger }: { icon: React.ElementType; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button type="button" onClick={onClick} className={cn("h-10 px-3 rounded-full text-[12.5px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap flex-shrink-0 hover:bg-white/10", danger && "text-[#FF9DB0]")}>
      <Icon className="w-4 h-4" />{label}
    </button>
  );
}

// ─── Add photos ───────────────────────────────────────────────────────────────

type Folder = { path: string; photos: number; added: number; raw: number; other: number };
type Sources = { driveConnected: boolean; credits: Credits; raw?: Folder[]; delivery?: Folder[]; uploaded?: Folder[] };
type Way = "upload" | "raw" | "delivery";
const cleanFolder = (s: string) => s.replace(/[\\/]+/g, "-").replace(/\s+/g, " ").trim().slice(0, 120);

/** Bring in the photos that reached the program's Drive upload folder but are not in the gallery yet. */
async function syncFaceUploads(id: string, ask: { all?: boolean; ids?: string[] } = {}): Promise<{ added: number; short: number }> {
  const r = await apiFetch(`${API}/face-search/${id}/uploads/sync`, json(ask)).catch(() => null);
  const d = r?.ok ? await r.json().catch(() => ({})) : {};
  return { added: Number(d.added) || 0, short: Number(d.short) || 0 };
}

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
      setLost(l => ({ ...l, raw: !d }));
      setRaw({ folders: d?.raw ?? [], uploaded: d?.uploaded ?? [] });
      if (d) { setDriveOk(d.driveConnected); setCredits(d.credits); } else setDriveOk(v => v ?? true);
    });
    void ask("delivery").then(d => {
      if (!on) return;
      setLost(l => ({ ...l, delivery: !d }));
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
    if (!r?.ok) return notify(errText(d, "Could not add the photos. Please try again."), { error: true });
    notify(d.added ? `${num(d.added)} photos added. They are being read now.` : "These photos are already in the gallery.");
    onAdded();
  }

  async function catchUp(quiet = false, ask: { all?: boolean; ids?: string[] } = {}) {
    const d = await syncFaceUploads(id, ask);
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
      if (!r?.ok) { setSaving(false); return notify(errText(d, "Could not add the photos. Please try again."), { error: true }); }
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
    let first = 0;
    const soon = () => {
      const now = Date.now();
      if (!first) first = now;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { timer = undefined; first = 0; void catchUp(true); }, now - first > 20000 ? 0 : 3000);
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
    else { const d = await catchUp(true, { ids: there }); notify(d.added ? `${num(d.added)} photos were already on Drive and are added now.` : "These photos are already in the gallery."); }
    onAdded();
  }

  async function addWaiting() {
    if (saving) return;
    setSaving(true);
    const d = await catchUp(false, { all: true });
    setSaving(false);
    if (d.added) onAdded();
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
  const [list, setList] = useState<{ total: number; photos: FacePhoto[] } | null>(null);
  const [more, setMore] = useState(false);
  const ask = useCallback((skip: number) => apiFetch(`${API}/face-search/${g.id}/photos?take=120&skip=${skip}&filter=ready`).then(r => (r.ok ? r.json() : null)).catch(() => null), [g.id]);
  useEffect(() => { let on = true; void ask(0).then(d => { if (on) setList(d ?? { total: 0, photos: [] }); }); return () => { on = false; }; }, [ask]);
  const items: CoverItem[] = (list?.photos ?? []).filter(p => !p.hidden).map(p => ({ id: p.id, src: facePhotoUrl(p, 320), name: p.fileName }));
  return (
    <CoverPicker items={items} current={g.coverPhotoId ?? null} loading={list === null} who="a guest" auto="the first Highlight (or the first photo)"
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
      more={list ? { left: list.total - list.photos.length, busy: more, load: async () => { setMore(true); const d = await ask(list.photos.length); setMore(false); if (d) setList({ total: d.total, photos: [...list.photos, ...d.photos] }); } } : undefined}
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
