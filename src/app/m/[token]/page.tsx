"use client";

/**
 * Direct link to choose songs for one program — no access code. The same music screen as
 * the client portal, so whatever is picked or sent here shows in the portal too (and the
 * other way round). The link opens only this one program's music.
 */
import { setStudioClock, studioDate, type StudioClock } from "@/lib/studio-clock";
import { LinkFailed } from "@/components/public/link-failed";
import { use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, Check, LayoutGrid, Link2Off, WifiOff, Music2, Phone } from "lucide-react";
import { ClientWelcome, RecordArt } from "@/components/public/client-welcome";
import { useBackClose } from "@/lib/back-stack";
import { API_URL } from "@/lib/api";
import { drivePhoto } from "@/lib/photos";
import type { CoverFocus } from "@/lib/cover-focus";
import { StudioLogo } from "@/components/studio-logo";
import { useBrandColor } from "@/lib/use-studio-look";
import { linkMusicApi, linkMusicCover } from "@/lib/select-api";
import { useCoverFirst } from "@/lib/cover-first";
import { AlbumOpening } from "@/components/public/album-opening";
import { limitOf, type ClientMusic } from "@/lib/music";
import { isRec } from "@/lib/use-section";
import { NotFresh } from "@/components/ui/section-state";
import { CARD_SHADOW } from "@/components/ui/apple";
import { PublicMessage, PublicShell } from "@/components/public/public-shell";
import { PortalLink, type LinkBrand } from "@/components/public/portal-link";
import { PortalMusic } from "@/app/portal/[token]/_components/portal-music";

export default function MusicLinkPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const accent = useBrandColor();
  const api = useMemo(() => linkMusicApi(token), [token]);
  /** The program's photo (from its photo selection), for the welcome screen */
  type Cover = { url?: string; drive?: string; path?: string; focus?: CoverFocus } | null;
  type Shown = { music: ClientMusic; brand: LinkBrand; cover?: Cover; clock?: StudioClock };
  const [data, setData] = useState<Shown | null>(null);
  // Welcome screen first (Faisal's mock-up, same as photo choosing); Start opens the songs
  const [intro, setIntro] = useState<"show" | "leaving" | "gone">("show");
  // Phone Back from the songs goes back to the welcome screen (like photo choosing)
  useBackClose(intro === "gone", () => setIntro("show"));
  const [failed, setFailed] = useState(false);
  const [offline, setOffline] = useState(false);
  const [first, setFirst] = useState(true);

  const asking = useRef(0);
  const load = useCallback(async () => {
    const mine = ++asking.current;
    const r = await fetch(api.url("")).catch(() => null), d: unknown = r?.ok ? await r.json().catch(() => null) : null;
    // Asked again meanwhile: only the newest answer counts.
    if (mine !== asking.current) return;
    if (isRec(d) && isRec(d.music) && isRec(d.brand)) { setStudioClock((d as unknown as Shown).clock); setData(d as unknown as Shown); setOffline(false); }
    // Only "not found" is a dead link. No internet or a busy server: try again.
    else if (r && [403, 404, 410].includes(r.status)) setFailed(true);
    else setOffline(true);
  }, [api]);
  // The state is only set once the answer is here.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  const c = data?.cover;
  const big = !data ? undefined : c?.url ? c.url : c?.drive ? drivePhoto(c.drive, 1600) : c?.path ? `${API_URL}${c.path.replace("{size}", "1600")}` : "";
  // The small one is here already: it was asked for with the page itself
  const small = big === undefined ? undefined : big && linkMusicCover(token);
  const [stage] = useCoverFirst(small, big);

  if (failed) return <LinkFailed kind="music" token={token}><PublicMessage icon={Link2Off} tone="red" title="This link is not working" text="Please ask the studio for a new one." /></LinkFailed>;
  if (offline && !data) return (
    <PublicMessage icon={WifiOff} title="Could not open your music" text="Check your internet, then try again.">
      <button type="button" onClick={() => { setOffline(false); load(); }} className="mt-5 h-12 px-6 rounded-full bg-[#17151F] text-white text-[15px] font-semibold">Try again</button>
    </PublicMessage>
  );
  if (!data || (intro === "show" && stage === "wait")) return <AlbumOpening solid text="Opening your music" pic={linkMusicCover(token)} />;
  const { music, brand } = data;
  // One number for every video: say it; different numbers: each video shows its own
  const caps = [...new Set(music.parts.filter(p => !p.off).map(p => limitOf(p, music.perPart)))];
  if (intro !== "gone") {
    const sent = music.status === "submitted";
    const { parts, total } = music.counts;
    return (
      <ClientWelcome fixed showBrand={!brand.noBrand} studio={brand.studio} logo={brand.logoUrl} pic={big} picSmall={small} focus={c?.focus} art={<RecordArt studio={brand.studio} logo={brand.logoUrl} />}
        label={sent ? "Your music" : "Choose your music"} title={music.program}
        chips={sent ? [
          // Sent: what they sent, not what to do (Faisal 9-DEC-2026 audit)
          { icon: Music2, text: `${parts} video${parts === 1 ? "" : "s"}` },
          { icon: Check, text: `${total} song${total === 1 ? "" : "s"} sent` },
        ] : [
          { icon: Music2, text: `${parts} video${parts === 1 ? "" : "s"}` },
          ...(caps.length === 1 && caps[0] ? [{ icon: Check, text: `Pick ${caps[0]} each` }] : []),
        ]}
        hello={<><span className="font-bold">{brand.firstName ? `Hi ${brand.firstName},` : "Hello,"}</span> {sent ? "your songs are with the studio." : "pick the songs for your videos."}</>}
        button={sent ? "See your songs" : total ? "Continue choosing" : "Start choosing"}
        leaving={intro === "leaving"} onStart={() => { setIntro("leaving"); setTimeout(() => setIntro("gone"), 420); }} />
    );
  }
  const steps = ["Listen to the songs", caps.length === 1 && caps[0] ? `Pick up to ${caps[0]} for each video` : "Pick songs for each video (each shows how many)", "Send them to the studio"];
  return (
    <PublicShell bare studio={{ name: brand.studio, logoUrl: brand.logoUrl, noBrand: brand.noBrand, backdrop: brand.backdrop }} width="max-w-[560px]">
      {/* The studio first: its logo in the middle and its name under it. */}
      <header className="flex flex-col items-center text-center pt-6 sm:pt-10 pb-6 sp-fade-in">
        <div className="relative">
          <span className="absolute -inset-5 rounded-full blur-2xl opacity-40" style={{ backgroundColor: accent }} aria-hidden />
          <div className="relative p-1.5 rounded-[30px] bg-white/80 backdrop-blur shadow-[0_18px_40px_-18px_rgba(23,21,31,.45)]">
            <StudioLogo url={brand.logoUrl} name={brand.studio} size={96} className="rounded-[24px]" />
          </div>
        </div>
        <p className="mt-4 text-[24px] sm:text-[26px] font-extrabold tracking-[-0.02em] text-[#17151F] leading-tight [text-wrap:balance]">{brand.studio}</p>
        <p className="mt-1 inline-flex items-center gap-1.5 text-[13px] font-semibold" style={{ color: accent }}>
          <Music2 className="w-3.5 h-3.5" aria-hidden />Music for your videos
        </p>
      </header>

      {offline && <NotFresh className="mb-4" what="Your songs could not be read again. What you see is from before." onRetry={() => void load()} />}
      <div className={`bg-white rounded-[26px] pt-5 ${CARD_SHADOW}`}>
        <div className="px-5 pb-4">
          <h1 className="text-[22px] font-extrabold tracking-[-0.02em] text-[#17151F]">Hi {brand.firstName || "there"}!</h1>
          <p className="text-[14px] text-[#6B6680] mt-1 leading-relaxed">
            Pick the songs you want in the videos of <span className="font-semibold text-[#33303F]">{music.program}</span>.
          </p>
          {music.eventDate && (
            <span className="mt-2.5 inline-flex items-center gap-1.5 h-7 px-3 rounded-full bg-[#F4F3F8] text-[12.5px] font-medium text-[#4A4658]">
              <CalendarDays className="w-3.5 h-3.5" aria-hidden />{studioDate(music.eventDate)}
            </span>
          )}
        </div>
        {music.status !== "submitted" && (
          <ol className="mx-5 mb-4 grid grid-cols-3 gap-2" aria-label="How it works">
            {steps.map((x, i) => (
              <li key={x} className="rounded-[14px] bg-[#F7F6FA] px-2.5 py-2.5 text-center">
                <span className="mx-auto w-6 h-6 rounded-full text-white text-[12px] font-bold flex items-center justify-center" style={{ backgroundColor: accent }}>{i + 1}</span>
                <span className="mt-1.5 block text-[11.5px] leading-snug text-[#4A4658]">{x}</span>
              </li>
            ))}
          </ol>
        )}
        <PortalMusic hero api={api} music={music} brand={accent} autoOpen={first} onRefresh={load}
          onChanged={() => { setFirst(false); load(); }} />
      </div>
      {brand.phone && (
        <a href={`tel:${brand.phone}`} className="mt-4 flex items-center justify-center gap-1.5 text-[13px] text-[#6B6680] hover:text-[#17151F]">
          <Phone className="w-3.5 h-3.5" aria-hidden />Questions? Call {brand.studio}
        </a>
      )}
      {brand.portalUrl && <PortalLink url={brand.portalUrl} icon={LayoutGrid} />}
    </PublicShell>
  );
}
