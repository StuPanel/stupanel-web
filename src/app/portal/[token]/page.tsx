"use client";

/**
 * The client portal. Organised by program so a client with many programs is never lost:
 *  • Home — what you need to do (sign, choose photos/songs, pay to get files) and what's coming up
 *  • Programs — coming up / done; tap one for everything about it in order
 *    (days → payment → agreement → album photos → music → files)
 *  • Money — paid and due, per program, with invoices, receipts and quotes
 *  • Chat — messages with the studio
 * The view lives in the address (?v=…, ?p=<program>) so the phone's back button works.
 */
import { LinkFailed } from "@/components/public/link-failed";
import { Suspense, use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { MessageCircle, Phone, WifiOff, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { API_URL as API } from "@/lib/api";
import { useBrandColor } from "@/lib/use-studio-look";
import { CARD_SHADOW } from "@/components/ui/apple";
import { PublicLoading, PublicMessage, PublicShell } from "@/components/public/public-shell";
import { StudioButtons } from "@/components/public/studio-buttons";
import { StudioLinks } from "@/components/public/studio-links";
import type { ClientGalleryCard } from "@/lib/photos";
import { PortalPhotos } from "./_components/portal-photos";
import { PortalMusic } from "./_components/portal-music";
import type { ClientMusic } from "@/lib/music";
import { usePortalPart } from "@/lib/portal-part";
import { setStudioClock, useStudioDay } from "@/lib/studio-clock";
import { isRec } from "@/lib/use-section";
import { NotFresh } from "@/components/ui/section-state";
import { clearPortalSession, waLink } from "@/lib/portal-session";
import { setStudioCountry } from "@/lib/phone";
import { PortalChat } from "./_components/portal-chat";
import { PortalLock, type PortalMeta } from "./_components/portal-lock";
import { readPortal, studioOf, todosFor, todosOf, type PortalBooking, type PortalCorrections, type Todo } from "./_components/portal-data";
import { HomeView, MoneyView, PortalNav, ProgramsView, type View } from "./_components/portal-home";
import { ProgramPage, type ProgramTab } from "./_components/portal-program";

const VIEWS: View[] = ["home", "programs", "money", "chat"];
const TITLE: Record<View, string> = { home: "", programs: "Your programs", money: "Money", chat: "Messages" };

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default function ClientPortalPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  return <Suspense fallback={<PublicLoading />}><Portal key={token} token={token} /></Suspense>;
}

const readPhotos = (v: unknown) => (Array.isArray(v) && v.every(g => isRec(g) && typeof g.id === "string" && typeof g.status === "string") ? v as ClientGalleryCard[] : null);
const readMusic = (v: unknown) => (Array.isArray(v) && v.every(m => isRec(m) && typeof m.bookingId === "string" && Array.isArray(m.parts) && isRec(m.counts)) ? v as ClientMusic[] : null);
const NO_PHOTOS: ClientGalleryCard[] = [], NO_MUSIC: ClientMusic[] = [];
const clockText = (at: number) => new Date(at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

/** What a client sees when the portal did not open although the link may be fine. */
export function PortalOffline({ onRetry, busy }: { onRetry: () => void; busy: boolean }) {
  return (
    <PublicMessage icon={WifiOff} title="Your page did not open" text="Check your internet, then try again. It can also be that the page is busy for a moment.">
      <button type="button" onClick={onRetry} disabled={busy} className="mt-5 h-12 px-6 rounded-full bg-[#17151F] hover:bg-[#2A2733] text-white text-[15px] font-semibold disabled:opacity-60">{busy ? "Opening…" : "Try again"}</button>
    </PublicMessage>
  );
}

function Portal({ token }: { token: string }) {
  const brand = useBrandColor();
  const search = useSearchParams();
  const base = `${API}/public/portal/${token}`;
  const portal = usePortalPart(`${base}?lean=1`, token, v => {
    const d = readPortal(v);
    // Before the page is drawn with it: every date on it is the studio's.
    if (d) setStudioClock(d.clock);
    return d;
  });
  const { data, retry: reload, answers, status } = portal;
  // Each part on its own: one that does not come leaves the others alone, and says so.
  const photoPart = usePortalPart(data ? `${base}/photos` : "", token, readPhotos), musicPart = usePortalPart(data ? `${base}/music` : "", token, readMusic);
  const photos = photoPart.data ?? NO_PHOTOS, music = musicPart.data ?? NO_MUSIC;
  const { retry: readPhotosAgain } = photoPart, { retry: readMusicAgain } = musicPart;

  // The code is asked for (again), or the link was replaced by a new one.
  const shut = status === 401 ? "locked" : status === 410 ? "retired" : null;
  const [meta, setMeta] = useState<PortalMeta | null | undefined>(undefined);
  /** The code was just entered: wait for this answer. */
  const [unlocked, setUnlocked] = useState(-1);
  useEffect(() => {
    if (!shut) return;
    let live = true;
    if (shut === "locked") clearPortalSession(token);
    fetch(`${base}/meta`).then(m => (m.ok ? m.json() : null)).catch(() => null).then(m => { if (live) { setStudioCountry(m?.studio?.country); setMeta(m); } });
    return () => { live = false; };
  }, [shut, token, base]);
  useEffect(() => { if (data) setStudioCountry(data.company.country); }, [data]);
  // A part that is not let in any more: the portal knows why.
  const barred = photoPart.status === 401 || musicPart.status === 401;
  useEffect(() => { if (barred) reload(); }, [barred, reload]);

  // Back on the page after a while (from WhatsApp, from the bank's app), back online, or a new day at the studio: what
  // changed shows by itself.
  const asked = useRef(0), on = !!data && !shut, bad = portal.failed || photoPart.failed || musicPart.failed;
  useEffect(() => { asked.current = Date.now(); }, [answers]);
  const again = useCallback(() => { asked.current = Date.now(); reload(); readPhotosAgain(); readMusicAgain(); }, [reload, readPhotosAgain, readMusicAgain]);
  useEffect(() => {
    if (!on) return;
    const look = () => { if (document.visibilityState === "visible" && Date.now() - asked.current > 45_000) again(); };
    const online = () => { if (bad) again(); };
    document.addEventListener("visibilitychange", look); window.addEventListener("focus", look); window.addEventListener("online", online);
    return () => { document.removeEventListener("visibilitychange", look); window.removeEventListener("focus", look); window.removeEventListener("online", online); };
  }, [on, bad, again]);
  const day = useStudioDay(), dayRead = useRef(day);
  useEffect(() => { if (day !== dayRead.current) { dayRead.current = day; if (on) again(); } }, [day, on, again]);

  // ── Where we are ──
  const pid = search.get("p");
  const openPart = search.get("open") ?? undefined;
  // The program's tab (?t=); "open" from a to-do picks one too (pay → Payment, photos → Album, music → Music).
  const tabParam = search.get("t") as ProgramTab | null;
  const tab: ProgramTab | null = tabParam ?? (openPart === "money" ? "payment" : openPart === "music" ? "music" : openPart?.startsWith("photos") ? "album" : null);
  const v = search.get("v") as View | null;
  const view: View | null = pid ? null : v && VIEWS.includes(v) ? v : "home";

  // Same page, so change only the address (instant; Next keeps useSearchParams in step). Back still works.
  const go = useCallback((qs: string) => {
    window.history.pushState(null, "", qs ? `?${qs}` : window.location.pathname);
    window.scrollTo({ top: 0 });
  }, []);
  const goView = (to: View) => go(to === "home" ? "" : `v=${to}`);
  const openProgram = (id: string, part?: string) => go(`p=${id}${part ? `&open=${encodeURIComponent(part)}` : ""}`);
  // Changing tab inside a program: same history entry kind as the rest, so Back returns to the tab before.
  const onTab = (t: ProgramTab) => { if (pid) go(`p=${pid}&t=${t}`); };
  function onTodo(t: Todo) {
    if (t.href) { window.location.href = t.href; return; }
    if (t.view) { goView(t.view); return; }
    // Paying unlocks the files, so "pay to get your files" opens the Files tab (the lock shows how to pay).
    if (t.bookingId && t.part === "files") { go(`p=${t.bookingId}&t=files`); return; }
    if (t.bookingId) { openProgram(t.bookingId, t.part === "photos" && t.galleryId ? `photos:${t.galleryId}` : t.part); return; }
    // A photo selection with no program (client only): it opens right on Home
    if (t.part === "photos" && t.galleryId) go(`open=${encodeURIComponent(`photos:${t.galleryId}`)}`);
    // Client-only music, the same way
    if (t.part === "music" && t.musicId) go(`open=${encodeURIComponent(`music:${t.musicId}`)}`);
  }

  // `day`: what is late or over changes at midnight without a new answer.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const todos = useMemo(() => (data ? todosOf(data, photos, music) : []), [data, photos, music, day]);

  if (shut) return meta === undefined || (unlocked === answers && portal.busy) ? <PublicLoading /> : <PortalLock token={token} kind={shut} meta={meta} onUnlocked={() => { setUnlocked(answers); reload(); }} />;
  // Only when StuPanel itself says so is a link dead. No internet or a busy server is not a dead link.
  if (status === 404 && /portal link/i.test(portal.why)) return <LinkFailed kind="portal" token={token}><PublicMessage icon={XCircle} tone="red" title="This link isn't working" text="This portal link is invalid or has been turned off. Please ask your studio for a new one." /></LinkFailed>;
  if (!data) return portal.failed ? <PortalOffline onRetry={reload} busy={portal.busy} /> : <PublicLoading />;

  const studio = studioOf(data);
  const chat = data.company.portalShowMessages !== false;
  const wa = data.company.phone ? waLink(data.company.phone, `Hi ${data.company.name}, `) : null;
  const program = pid ? data.bookings.find(b => b.id === pid) : undefined;
  const only = data.bookings.length === 1 ? data.bookings[0] : undefined;
  // Reading the messages, or opening files, changes what Home shows: kept in step without loading again.
  const readChat = (unread: number) => { if (data.unread !== unread) portal.change(d => ({ ...d, unread })); };
  const ofProgram = (id: string, fn: (b: PortalBooking) => PortalBooking) => portal.change(d => ({ ...d, bookings: d.bookings.map(b => (b.id === id ? fn(b) : b)) }));
  const sawFiles = (id: string, now: { seenAt: string; added: number }) => ofProgram(id, b => (b.delivery ? { ...b, delivery: { ...b.delivery, ...now } } : b));
  const corrected = (id: string, c: PortalCorrections) => ofProgram(id, b => ({ ...b, corrections: c, correctionsFailed: false }));
  // Photos and music: what is not known, and what is from before.
  const extras = [{ what: "album photos", part: photoPart }, { what: "music", part: musicPart }], out = extras.filter(x => x.part.failed);
  const known = out.length || portal.failed ? "no" as const : extras.some(x => x.part.data === null) ? "asking" as const : "yes" as const;
  const missing = out.filter(x => x.part.data === null);
  const afterChange = () => { readPhotosAgain(); readMusicAgain(); if (openPart) window.history.replaceState(null, "", pid ? `?p=${pid}` : window.location.pathname); };
  // Photo selections made with just the client, no program (Faisal 6-DEC-2026): shown on Home
  const loosePhotos = photos.filter(g => !g.bookingId);
  const looseOpen = !pid && openPart?.startsWith("photos:") ? openPart.slice(7) : undefined;
  const looseMusic = music.filter(m => m.clientOnly);
  const musicOpen = !pid && openPart?.startsWith("music:") ? openPart.slice(6) : undefined;

  return (
    <PublicShell studio={data.company} sub="Client portal" className="pb-28 sm:pb-8" width="max-w-[1180px]"
      right={
        <>
          <StudioButtons buttons={data.company.buttons} />
          {data.company.phone && (
            <a href={`tel:${data.company.phone}`} aria-label={`Call ${data.company.name}`} title="Call"
              className={cn(data.company.buttons?.length && "max-sm:hidden", "w-10 h-10 rounded-full bg-white/80 hover:bg-white text-[#17151F] flex items-center justify-center shadow-[0_1px_2px_rgba(22,18,40,.08)]")}><Phone className="w-4 h-4" /></a>
          )}
          {wa && (
            <a href={wa} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp ${data.company.name}`}
              className="h-10 px-3.5 rounded-full bg-[#1F8A5B] hover:bg-[#19744C] text-white text-[13px] font-semibold inline-flex items-center gap-1.5"><MessageCircle className="w-4 h-4" /><span className="hidden sm:inline">WhatsApp</span></a>
          )}
        </>
      }>
      {portal.failed && <NotFresh className="mb-4" what={`This page could not be loaded again. What you see is from ${clockText(portal.at)}.`} onRetry={again} busy={portal.busy} />}
      {!portal.failed && out.length > 0 && view !== "money" && view !== "chat" && (
        <NotFresh className="mb-4" busy={out.some(x => x.part.busy)} onRetry={() => out.forEach(x => x.part.retry())}
          what={missing.length ? `Your ${missing.map(x => x.what).join(" and ")} did not load, so something you need to do may be missing here.` : `Your ${out.map(x => x.what).join(" and ")} could not be checked again. What you see is from before.`} />
      )}
      {view === "home" && (
        <section className="mb-5">
          <p className="text-[13px] text-[#6B6680]">{greeting()}</p>
          <h1 className="mt-0.5 text-[28px] sm:text-[32px] font-extrabold tracking-[-0.02em] text-[#17151F] leading-tight">Hi {data.client.firstName}</h1>
          {data.company.portalWelcomeMessage && (
            <p className={cn("mt-4 bg-white rounded-[20px] px-4 py-3.5 text-[14px] text-[#33303F] leading-relaxed", CARD_SHADOW)}>{data.company.portalWelcomeMessage}</p>
          )}
        </section>
      )}
      {view && view !== "home" && <h1 className="mb-4 text-[24px] sm:text-[28px] font-extrabold tracking-[-0.02em] text-[#17151F]">{TITLE[view]}</h1>}

      <PortalNav view={view ?? "programs"} onView={v => (v === "programs" && only ? openProgram(only.id) : goView(v))} chat={chat} badge={todos.length} more={known === "no"} unread={view === "chat" ? 0 : data.unread ?? 0} one={!!only} />

      {view === "home" && <HomeView data={data} todos={todos} known={known} onTodo={onTodo} onOpen={(id, t) => (t ? go(`p=${id}&t=${t}`) : openProgram(id))} onView={goView} />}
      {view === "home" && loosePhotos.length > 0 && (
        <section className="mt-6 max-w-[820px]">
          <h2 className="px-1 mb-2 text-[17px] font-extrabold text-[#17151F]">Album photos</h2>
          <div className={cn("bg-white rounded-[22px] pt-4 pb-0.5", CARD_SHADOW)}>
            <PortalPhotos key={looseOpen ?? "list"} token={token} galleries={loosePhotos} brand={brand} onChanged={afterChange} autoOpen={looseOpen} />
          </div>
        </section>
      )}
      {view === "home" && looseMusic.length > 0 && (
        <section className="mt-6 max-w-[820px]">
          <h2 className="px-1 mb-2 text-[17px] font-extrabold text-[#17151F]">Music</h2>
          <div className={cn("bg-white rounded-[22px] py-1.5", CARD_SHADOW)}>
            {looseMusic.map(m => (
              <PortalMusic key={`${m.bookingId}-${musicOpen === m.bookingId ? "open" : ""}`} token={token} music={m} brand={brand} onChanged={afterChange} onRefresh={readMusicAgain} autoOpen={musicOpen === m.bookingId} />
            ))}
          </div>
        </section>
      )}
      {view === "programs" && <ProgramsView data={data} todos={todos} onOpen={id => openProgram(id)} />}
      {view === "money" && <MoneyView data={data} token={token} stamp={portal.loads} onOpen={openProgram} />}
      {view === "chat" && <div className="max-w-[820px]"><PortalChat token={token} brand={brand} companyName={data.company.name} onRead={readChat} /></div>}

      {pid && (program ? (
        <ProgramPage key={program.id} b={program} token={token} brand={brand} studio={studio}
          todos={todosFor(todos, program.id)}
          invoices={data.company.portalShowInvoices !== false ? data.invoices.filter(i => i.bookingId === program.id) : []}
          paid={data.company.portalShowPayments !== false && [...data.payments, ...(data.refunds ?? [])].some(p => p.bookingId === program.id)}
          contracts={(data.contracts ?? []).filter(c => c.bookingId === program.id)}
          photos={photos.filter(g => g.bookingId === program.id)} music={music.find(m => m.bookingId === program.id)}
          tab={tab} onTab={onTab}
          open={openPart} stamp={portal.loads} onSeen={sawFiles} onCorrections={corrected} onReload={reload} onMusicRefresh={readMusicAgain} only={!!only} onBack={() => goView(only ? "home" : "programs")} onChanged={afterChange} onTodo={onTodo} />
      ) : (
        <div className={cn("bg-white rounded-[22px] p-7 text-center", CARD_SHADOW)}>
          <p className="text-[17px] font-extrabold text-[#17151F]">Program not found</p>
          <p className="mt-1 text-[14px] text-[#6B6680]">It may have been removed.</p>
          <button type="button" onClick={() => goView("programs")} className="mt-4 h-10 px-5 rounded-full bg-[#17151F] text-white text-sm font-semibold">All programs</button>
        </div>
      ))}
      <StudioLinks studio={data.company} className="mt-6" />
    </PublicShell>
  );
}
