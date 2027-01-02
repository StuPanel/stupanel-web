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
import { MessageCircle, Phone, XCircle } from "lucide-react";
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
import { portalHeaders, clearPortalSession, waLink } from "@/lib/portal-session";
import { setStudioCountry } from "@/lib/phone";
import { PortalChat } from "./_components/portal-chat";
import { PortalLock, type PortalMeta } from "./_components/portal-lock";
import { studioOf, todosFor, todosOf, type PortalData, type Todo } from "./_components/portal-data";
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
  return <Suspense fallback={<PublicLoading />}><Portal token={token} /></Suspense>;
}

function Portal({ token }: { token: string }) {
  const brand = useBrandColor();
  const search = useSearchParams();
  const [data, setData] = useState<PortalData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [gate, setGate] = useState<null | { kind: "locked" | "retired"; meta: PortalMeta | null }>(null);
  const [music, setMusic] = useState<ClientMusic[]>([]);
  const [photos, setPhotos] = useState<ClientGalleryCard[]>([]);

  const loadExtras = useCallback(async () => {
    try {
      const [r, p] = await Promise.all([
        fetch(`${API}/public/portal/${token}/music`, { headers: portalHeaders(token) }),
        fetch(`${API}/public/portal/${token}/photos`, { headers: portalHeaders(token) }),
      ]);
      if (r.ok) setMusic(await r.json());
      if (p.ok) setPhotos(await p.json());
    } catch { /* music and photos are extras — the portal works without them */ }
  }, [token]);
  // Photos and music load after the portal; the state is only set once the fetch resolves.
  useEffect(() => { if (data) loadExtras(); }, [!!data]); // eslint-disable-line react-hooks/exhaustive-deps, react-hooks/set-state-in-effect

  // `quiet`: a look for news while the portal is open; a dropped connection then changes nothing on the screen.
  async function loadPortal(quiet = false) {
    try {
      const r = await fetch(`${API}/public/portal/${token}?lean=1`, { headers: portalHeaders(token) });
      if (r.status === 401 || r.status === 410) {
        if (r.status === 401) clearPortalSession(token);
        const meta = await fetch(`${API}/public/portal/${token}/meta`).then(m => (m.ok ? m.json() : null)).catch(() => null);
        setStudioCountry(meta?.studio?.country);
        setGate({ kind: r.status === 410 ? "retired" : "locked", meta });
        return;
      }
      if (!r.ok) throw new Error();
      const d = await r.json();
      setStudioCountry(d?.company?.country);
      setData(d);
      setGate(null);
      seen.current = Date.now();
    } catch {
      if (!quiet) setError("This portal link is invalid or has been turned off.");
    } finally {
      setLoading(false);
    }
  }

  // Load once per link; loadPortal only sets state after the fetch resolves.
  // eslint-disable-next-line react-hooks/exhaustive-deps, react-hooks/set-state-in-effect
  useEffect(() => { loadPortal(); }, [token]);

  // Back on the page after a while (from WhatsApp, from the bank's app): what the studio changed shows by itself.
  const seen = useRef(0);
  useEffect(() => {
    const look = () => { if (document.visibilityState === "visible" && seen.current && Date.now() - seen.current > 45_000) { seen.current = Date.now(); void loadPortal(true); void loadExtras(); } };
    document.addEventListener("visibilitychange", look); window.addEventListener("focus", look);
    return () => { document.removeEventListener("visibilitychange", look); window.removeEventListener("focus", look); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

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

  const todos = useMemo(() => (data ? todosOf(data, photos, music) : []), [data, photos, music]);

  if (loading) return <PublicLoading />;
  if (gate) return <PortalLock token={token} kind={gate.kind} meta={gate.meta} onUnlocked={() => { setLoading(true); setGate(null); loadPortal(); }} />;
  if (error || !data) return <LinkFailed kind="portal" token={token}><PublicMessage icon={XCircle} tone="red" title="This link isn't working" text={error || "Please ask your studio for a new link."} /></LinkFailed>;

  const studio = studioOf(data);
  const chat = data.company.portalShowMessages !== false;
  const wa = data.company.phone ? waLink(data.company.phone, `Hi ${data.company.name}, `) : null;
  const program = pid ? data.bookings.find(b => b.id === pid) : undefined;
  const only = data.bookings.length === 1 ? data.bookings[0] : undefined;
  // Reading the messages, or opening files, changes what Home shows: kept in step without loading again.
  const readChat = (unread: number) => setData(d => (d && d.unread !== unread ? { ...d, unread } : d));
  const sawFiles = (id: string) => setData(d => (d ? { ...d, bookings: d.bookings.map(b => (b.id === id && b.delivery ? { ...b, delivery: { ...b.delivery, seenAt: new Date().toISOString(), added: 0 } } : b)) } : d));
  const afterChange = () => { loadExtras(); if (openPart) window.history.replaceState(null, "", pid ? `?p=${pid}` : window.location.pathname); };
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

      <PortalNav view={view ?? "programs"} onView={v => (v === "programs" && only ? openProgram(only.id) : goView(v))} chat={chat} badge={todos.length} unread={view === "chat" ? 0 : data.unread ?? 0} one={!!only} />

      {view === "home" && <HomeView data={data} todos={todos} onTodo={onTodo} onOpen={(id, t) => (t ? go(`p=${id}&t=${t}`) : openProgram(id))} onView={goView} />}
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
              <PortalMusic key={`${m.bookingId}-${musicOpen === m.bookingId ? "open" : ""}`} token={token} music={m} brand={brand} onChanged={afterChange} autoOpen={musicOpen === m.bookingId} />
            ))}
          </div>
        </section>
      )}
      {view === "programs" && <ProgramsView data={data} todos={todos} onOpen={id => openProgram(id)} />}
      {view === "money" && <MoneyView data={data} onOpen={openProgram} />}
      {view === "chat" && <div className="max-w-[820px]"><PortalChat token={token} brand={brand} companyName={data.company.name} onRead={readChat} /></div>}

      {pid && (program ? (
        <ProgramPage key={program.id} b={program} token={token} brand={brand} studio={studio}
          todos={todosFor(todos, program.id)}
          invoices={data.company.portalShowInvoices !== false ? data.invoices.filter(i => i.bookingId === program.id) : []}
          payments={data.company.portalShowPayments !== false ? data.payments.filter(p => p.bookingId === program.id) : []}
          refunds={data.company.portalShowPayments !== false ? (data.refunds ?? []).filter(r => r.bookingId === program.id) : []}
          contracts={(data.contracts ?? []).filter(c => c.bookingId === program.id)}
          photos={photos.filter(g => g.bookingId === program.id)} music={music.find(m => m.bookingId === program.id)}
          tab={tab} onTab={onTab}
          open={openPart} onSeen={sawFiles} only={!!only} onBack={() => goView(only ? "home" : "programs")} onChanged={afterChange} onTodo={onTodo} />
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
