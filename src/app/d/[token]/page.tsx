"use client";

/** One delivery by its link, without a code: for the client (sent by the studio) or for family (sent by the client). */
import { use, useCallback, useEffect, useState } from "react";
import { ImageOff, MessageCircle } from "lucide-react";
import { API_URL as API } from "@/lib/api";
import { fmtDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { daysText, type DeliveryFile, type DeliveryLook } from "@/lib/delivery";
import { setStudioCountry } from "@/lib/phone";
import { waLink } from "@/lib/portal-session";
import { setStudioClock, type StudioClock } from "@/lib/studio-clock";
import type { DeliveryLink } from "@/components/delivery/links";
import type { StoredFile } from "@/components/delivery/stored";
import { FilesOver } from "@/components/delivery/until";
import { BUTTON_WORDS, buttonHref, StudioButtons, type StudioButton } from "@/components/public/studio-buttons";
import { DeliveryHome } from "@/components/delivery/home";
import { LinkFailed } from "@/components/public/link-failed";
import { PublicLoading, PublicMessage, PublicShell } from "@/components/public/public-shell";
import { display } from "@/app/portal/[token]/_components/portal-fonts";
import { FilesFailed } from "@/app/portal/[token]/_components/portal-program-files";

type Data = {
  /** family = the client's link for relatives; own = the studio's link for the client (also links, a note and the last day). */
  kind?: "family" | "own";
  /** own only: closed after the last day, or while the studio waits for a payment. */
  shut?: "over" | "due" | null;
  studio: { name: string; logoUrl?: string | null; noBrand?: boolean; backdrop?: string | null; country?: string | null; phone?: string | null; buttons?: StudioButton[] };
  program: { name: string; eventDate?: string | null; eventEndDate?: string | null; cover: { url: string; x: number; y: number } | null };
  files: DeliveryFile[]; look?: DeliveryLook | null; links?: DeliveryLink[]; /** own only: files in StuPanel's own storage */ r2Files?: StoredFile[]; note?: string | null; until?: string | null; clock?: StudioClock;
};

export default function DeliveryLinkPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [d, setD] = useState<Data | null>(null);
  const [bad, setBad] = useState<"" | "off" | "closed" | "over" | "retry">("");
  const load = useCallback(async () => {
    setBad("");
    try {
      const r = await fetch(`${API}/public/delivery/${encodeURIComponent(token)}${new URLSearchParams(window.location.search).get("preview") === "1" ? "?preview=1" : ""}`);
      if (r.ok) { const v = await r.json() as Data; setStudioCountry(v.studio.country); setStudioClock(v.clock); setD(v); }
      else if (r.status === 403) setBad((await r.json().catch(() => null))?.code === "DELIVERY_OVER" ? "over" : "closed");
      else setBad(r.status === 404 ? "off" : "retry");
    } catch { setBad("retry"); }
  }, [token]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  if (bad === "off") return <LinkFailed kind="delivery" token={token}><PublicMessage icon={ImageOff} title="This link is off" text="Ask the person who sent it for a new one." /></LinkFailed>;
  if (bad === "over") return <PublicMessage icon={ImageOff} title="These files are no longer here" text="The time to see and save them is over. Ask the person who sent you the link." />;
  if (bad === "closed") return <PublicMessage icon={ImageOff} title="Not open right now" text="These photos cannot be opened at the moment. Ask the person who sent you the link." />;
  if (bad === "retry") return <div className="min-h-dvh sp-shell flex items-center justify-center p-4"><div className="sp-scene" aria-hidden="true" /><div className="w-full max-w-md"><FilesFailed onRetry={load} /></div></div>;
  if (!d) return <PublicLoading />;
  const { studio, program } = d;
  const wa = d.kind === "own" ? waLink(studio.phone, `Hi ${studio.name}, `) : null;
  return (
    <PublicShell studio={studio} width="max-w-[1180px]"
      right={<>
        <StudioButtons buttons={studio.buttons} />
        {wa && <a href={wa} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp ${studio.name}`} className="h-10 px-3.5 rounded-full bg-[#1F8A5B] hover:bg-[#19744C] text-white text-[13px] font-semibold inline-flex items-center gap-1.5"><MessageCircle className="w-4 h-4" /><span className="hidden sm:inline">WhatsApp</span></a>}
      </>}>
      {d.shut === "over" ? <div className="max-w-[640px] mx-auto"><FilesOver until={d.until} studio={studio.name} phone={studio.phone} program={program.name} /></div>
        : d.shut === "due" ? <Waiting studio={studio.name} phone={studio.phone} program={program.name} />
        : d.files.length || d.links?.length || d.r2Files?.length
          ? <DeliveryHome files={d.files} look={d.look} links={d.links} stored={d.r2Files} note={d.note} until={d.kind === "own" ? d.until : null} studio={studio.name} name={program.name} dates={daysText(program.eventDate, program.eventEndDate, fmtDate)} cover={program.cover} store={`d:${token.slice(0, 12)}`} displayClass={cn(display.className, "font-medium [font-variant-numeric:lining-nums]")} />
          : d.kind === "own" ? <PublicNote title="Your files are on their way" text={`${studio.name} is working on them. They open right here, on this same link.`} />
          : <FilesFailed onRetry={load} />}
      {/* A phone has room for one button at the top; the others stand here */}
      {(studio.buttons?.length ?? 0) > 1 && (
        <nav aria-label="Studio links" className="lg:hidden mt-8 flex flex-wrap justify-center gap-2">
          {studio.buttons!.map(b => <a key={b.kind} href={buttonHref(b)} target="_blank" rel="noopener noreferrer" className="h-10 px-4 rounded-full bg-white text-[13px] font-semibold text-[#17151F] inline-flex items-center">{b.label || BUTTON_WORDS[b.kind]}</a>)}
        </nav>
      )}
    </PublicShell>
  );
}

function PublicNote({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return (
    <section className="max-w-[640px] mx-auto rounded-[26px] bg-white p-7 sm:p-10 text-center shadow-[0_1px_2px_rgba(15,46,42,.05)]">
      <h1 className={cn(display.className, "text-[34px] sm:text-[42px] leading-[1.02] font-medium text-[#0F2E2A] text-balance")}>{title}</h1>
      <p className="mt-3 mx-auto max-w-[440px] text-[15px] leading-relaxed text-[#4A6762]">{text}</p>
      {children}
    </section>
  );
}
/** The studio keeps the files closed for now. Nothing about amounts: a link can be passed on. */
function Waiting({ studio, phone, program }: { studio: string; phone?: string | null; program: string }) {
  const wa = waLink(phone, `Hi ${studio}, I'd like to open the files of ${program}.`);
  return (
    <PublicNote title="Your files are ready" text={`${studio} will open them as soon as the payment is complete. Then they show right here, on this same link.`}>
      {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="mt-6 h-12 px-6 rounded-full bg-[#1F8A5B] hover:bg-[#19744C] text-white text-[15px] font-bold inline-flex items-center gap-2"><MessageCircle className="w-4 h-4" aria-hidden="true" />Message {studio}</a>}
    </PublicNote>
  );
}
