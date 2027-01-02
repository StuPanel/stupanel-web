"use client";

/**
 * One program, two ways:
 *  • ProgramCard — the card in the list: the cover (or the date), the name, where it is, money.
 *  • ProgramPage — the cover, then one part at a time in tabs: Overview · Files · Album · Music · Payment.
 *    On a computer the cover, the next step and the summary stay on the left; the tab fills the right.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { API_URL as API } from "@/lib/api";
import { useSeen } from "@/lib/chat-thread";
import { useStudioDay, studioDate } from "@/lib/studio-clock";
import { isRec } from "@/lib/use-section";
import { NotFresh } from "@/components/ui/section-state";
import { HowToPay } from "@/components/pay-accounts/how-to-pay";
import { Corrections } from "./portal-corrections";
import { SideBadge, cleanSide } from "@/lib/coverage-side";
import { ArrowLeft, CheckCircle, ChevronRight, ExternalLink, FileSignature, Images, MapPin, MessageCircle, Music2, Package, Receipt } from "lucide-react";
import { cn } from "@/lib/utils";
import { StuckBar } from "@/components/ui/stuck-bar";
import { portalHeaders, waLink } from "@/lib/portal-session";
import type { ClientGalleryCard } from "@/lib/photos";
import type { ClientMusic } from "@/lib/music";
import { PortalPhotos } from "./portal-photos";
import { PortalMusic } from "./portal-music";
import { DeliverySection } from "./portal-delivery";
import { Cover } from "./portal-cover";
import { FilesSoon, LockedFiles } from "./portal-gallery";
import { FilesOver } from "@/components/delivery/until";
import { ProgramFiles } from "./portal-program-files";
import { PaymentHistory } from "./portal-history";
import { CARD, NextStep } from "./portal-todo";
import {
  INV_STATUS, STEPS, chipOf, deliveryStatus, dueOf, filesLocked, filesOpen, hasPrice, inDrive, isUpcoming, money, programName, stepOf, whenText, workDone,
  type PortalBooking, type PortalContract, type PortalCorrections, type PortalInvoice, type Studio, type Todo,
} from "./portal-data";
import { DocRow, PaymentBar, RowList, StatusChip } from "./portal-ui";

export type ProgramTab = "overview" | "files" | "album" | "music" | "payment";

export const dateRange = (b: PortalBooking) => {
  if (!b.eventDate) return "Date to be set";
  const end = b.eventEndDate && b.eventEndDate.slice(0, 10) !== b.eventDate.slice(0, 10) ? b.eventEndDate : null;
  return end ? `${studioDate(b.eventDate)} – ${studioDate(end)}` : studioDate(b.eventDate);
};
const dayNames = (b: PortalBooking) => (b.days ?? []).map(d => d.name).filter(Boolean);

// ─── Card in the list ────────────────────────────────────────────────────────

/** Booked → Event day → Editing → Files ready, as a thin line with its words. */
export function StepLine({ b }: { b: PortalBooking }) {
  const step = stepOf(b);
  if (step < 0) return null;
  return (
    <span role="img" className="grid grid-cols-4 gap-1.5" aria-label={`Step ${step + 1} of ${STEPS.length}: ${STEPS[step]}`}>
      {STEPS.map((s, i) => (
        <span key={s} className="flex flex-col gap-1.5">
          <span className={cn("h-1 rounded-full", i <= step ? "bg-[#17151F]" : "bg-[#E2DFE8]")} />
          <span className={cn("text-[11.5px] font-semibold", i <= step ? "text-[#17151F]" : "text-[#6B6680]")}>{s}</span>
        </span>
      ))}
    </span>
  );
}

export function ProgramCard({ b, todos, studio, steps, onOpen }: { b: PortalBooking; todos: Todo[]; studio: string; /** Home: also how far the work is. */ steps?: boolean; onOpen: () => void }) {
  const due = dueOf(b);
  const ds = deliveryStatus(b);
  const days = [...new Set(dayNames(b))].filter(n => n !== programName(b)); // "Holud, Wedding" — a Holud at two places is one name here
  const money_ = hasPrice(b)
    // Red only when something waits for it (files, or a date that is close); a program months ahead is not late.
    ? (due > 0 ? <span className={cn("font-bold tabular-nums", filesLocked(b) || todos.some(t => t.kind === "pay") ? "text-[#B42347]" : "text-[#4A4658]")}>{money(due, b.currency)} to pay</span>
      : <span className="font-bold text-[#17754D] inline-flex items-center gap-1"><CheckCircle className="w-3.5 h-3.5" />Paid</span>)
    : null;
  const when = isUpcoming(b) ? whenText(b) : "";
  const body = (
    <div className="px-4 py-3.5 flex items-center gap-3">
      <span className="flex-1 min-w-0">
        <span className="block text-[15.5px] font-bold text-[#17151F] truncate">{programName(b)}</span>
        <span className="block text-[12.5px] text-[#6B6680] leading-snug tabular-nums">{dateRange(b)}{days.length ? ` · ${days.join(", ")}` : ""}</span>
      </span>
      <span className="flex flex-col items-end gap-0.5 text-[12.5px] flex-shrink-0">
        {money_}
        {todos.length > 0 && <span className="text-[#5B3FD0] font-semibold">{todos.length} to do</span>}
      </span>
      <ChevronRight className="w-4 h-4 text-[#9A95A8] flex-shrink-0" />
    </div>
  );
  return (
    <button type="button" onClick={onOpen} className={cn(CARD, "w-full text-left overflow-hidden transition-transform hover:-translate-y-0.5 active:scale-[.995]")}>
      {b.cover || ds === "ready" || ds === "delivered" ? (
        <Cover cover={b.cover} studio={studio} dim="none" className="h-[120px] sm:h-[140px]">
          <span className="absolute left-3 bottom-3"><StatusChip status={chipOf(b)} /></span>
        </Cover>
      ) : (
        <div className="px-4 pt-3.5 -mb-1.5 flex items-center gap-2"><StatusChip status={chipOf(b)} />{when && <span className="ml-auto text-[12.5px] font-semibold text-[#4A4658] tabular-nums">{when}</span>}</div>
      )}
      {body}
      {steps && stepOf(b) >= 0 && <span className="block px-4 pb-4"><StepLine b={b} /></span>}
    </button>
  );
}

// ─── The program page ────────────────────────────────────────────────────────

export function ProgramPage({
  b, token, brand, studio, todos, invoices, paid, contracts, photos, music: chosen, tab, open, only, stamp, onSeen, onCorrections, onReload, onMusicRefresh, onTab, onBack, onChanged, onTodo,
}: {
  b: PortalBooking; token: string; brand: string; studio: Studio; todos: Todo[];
  invoices: PortalInvoice[]; contracts: PortalContract[];
  /** Money came in (or was given back) for it, and the studio shows that. */
  paid: boolean;
  photos: ClientGalleryCard[]; music?: ClientMusic;
  /** Goes up each time the portal was read again. */
  stamp: number;
  /** The server knows now that the client looked at the files; `added` are still new. */
  onSeen: (bookingId: string, now: { seenAt: string; added: number }) => void;
  /** What the server answered after a change was asked for. */
  onCorrections: (bookingId: string, c: PortalCorrections) => void;
  /** Reads the portal again. */
  onReload: () => void;
  onMusicRefresh: () => void;
  /** null = the page picks: the files when they are open, else the overview. */
  tab: ProgramTab | null;
  /** The client's only program: back goes Home. */
  only?: boolean;
  /** Open this straight away (from the to-do list): "photos:<galleryId>" or "music". */
  open?: string;
  onTab: (t: ProgramTab) => void; onBack: () => void; onChanged: () => void; onTodo: (t: Todo) => void;
}) {
  useStudioDay();
  const due = dueOf(b);
  const ds = deliveryStatus(b);
  const cancelled = ds === "cancelled";
  const hasMoney = (Number(b.grandTotal) > 0 && ds !== "not_started") || invoices.length > 0 || paid;
  const kinds = new Set(todos.map(t => t.kind));
  const done = workDone(b), ready = filesOpen(b);
  // The work is finished: the songs are only something to look back at, and nothing is left to choose.
  const music = done && chosen ? (chosen.counts.total ? { ...chosen, status: "submitted" as const } : undefined) : chosen;
  const tabs: { id: ProgramTab; label: string; dot?: boolean }[] = [
    ...(!cancelled && ready ? [{ id: "files" as const, label: "Files" }] : []),
    { id: "overview", label: "Overview" },
    // Nothing to see before the event: the tab comes when there is something behind it.
    ...(!cancelled && !ready && (b.delivery || !isUpcoming(b)) ? [{ id: "files" as const, label: "Files", dot: !!b.delivery && !b.delivery.over }] : []),
    ...(photos.length ? [{ id: "album" as const, label: "Album", dot: kinds.has("photos") }] : []),
    ...(music ? [{ id: "music" as const, label: "Music", dot: kinds.has("music") }] : []),
    ...(hasMoney ? [{ id: "payment" as const, label: "Payment", dot: due > 0 && !cancelled }] : []),
  ];
  const current: ProgramTab = tab && tabs.some(t => t.id === tab) ? tab : ready ? "files" : "overview";
  const photosOpen = open?.startsWith("photos:") ? open.slice(7) : undefined;
  const studioName = studio.name;
  // Open photos and films take the whole width: the summary beside them steps aside.
  const album = current === "files" && ready;

  const summary = (
    <Summary b={b} due={due} cancelled={cancelled} photos={photos} music={music} contracts={contracts} onTab={onTab} hasMoney={hasMoney} />
  );

  return (
    <div className={cn(!album && "lg:grid lg:grid-cols-[340px_minmax(0,1fr)] lg:gap-8 lg:items-start")}>
      <aside className={cn("space-y-4", album ? "hidden" : "lg:sticky lg:top-24 max-lg:mb-1")}>
        {/* The Files tab opens with its own large cover, so the small one steps aside there. */}
        <Cover cover={b.cover} studio={studioName} className={cn("h-[230px] sm:h-[260px] lg:h-[300px] rounded-[26px]", current === "files" && !b.delivery?.over && "hidden")}>
          <div className="absolute inset-x-0 bottom-0 p-5 text-white">
            <span className="flex items-center gap-2"><StatusChip status={chipOf(b)} />{isUpcoming(b) && whenText(b) && <span className="text-[13px] font-semibold text-white">{whenText(b)}</span>}</span>
            <h1 className="mt-2 text-[25px] sm:text-[28px] font-extrabold tracking-[-0.02em] leading-tight">{programName(b)}</h1>
            <p className="mt-0.5 text-[13px] text-white/85 tabular-nums">
              {dateRange(b)}{b.eventLocation ? <> · <MapPin className="inline w-3 h-3 -mt-0.5" /> {b.eventLocation}</> : null}
            </p>
          </div>
        </Cover>
        <div className={cn("hidden space-y-4", !album && "lg:block")}>
          {todos.length > 0 && <NextStep todos={todos} onTodo={onTodo} showProgram={false} />}
          {summary}
        </div>
      </aside>

      <div className="min-w-0">
        <StuckBar as="nav" aria-label="Program sections" className="under sticky top-16 lg:static z-20 -mx-3 px-3 sm:-mx-4 sm:px-4 lg:mx-0 lg:px-0 py-2.5 lg:py-0 lg:mb-5">
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            <button type="button" onClick={onBack} aria-label={only ? "Back to Home" : "All programs"} title={only ? "Home" : "All programs"}
              className="w-10 h-10 rounded-full bg-white border border-[#E6E4EA] hover:border-[#CFCBD8] text-[#17151F] inline-flex items-center justify-center flex-shrink-0"><ArrowLeft className="w-4 h-4" /></button>
            {tabs.map(t => {
              const on = t.id === current;
              return (
                <button key={t.id} type="button" onClick={() => onTab(t.id)} aria-current={on ? "page" : undefined}
                  className={cn("h-10 px-4 rounded-full text-[13.5px] font-bold whitespace-nowrap inline-flex items-center gap-1.5 flex-shrink-0 border transition-colors",
                    on ? "bg-[#17151F] border-[#17151F] text-white" : "bg-white border-[#E6E4EA] text-[#17151F] hover:border-[#CFCBD8]")}>
                  {t.label}
                  {t.dot && !on && <span className="w-1.5 h-1.5 rounded-full bg-[#7D5CEF]" aria-label="something new" />}
                </button>
              );
            })}
          </div>
        </StuckBar>

        <div className="mt-3 lg:mt-0 space-y-4">
          {current === "overview" && (
            <>
              <div className="lg:hidden space-y-4">
                {todos.length > 0 && <NextStep todos={todos} onTodo={onTodo} showProgram={false} />}
                {summary}
              </div>
              <Days b={b} />
              {cancelled && <p className={cn(CARD, "p-4 text-[14px] text-[#4A4658]")}>This program was cancelled.</p>}
              {ds === "not_started" && <p className={cn(CARD, "p-4 text-[14px] text-[#4A4658]")}>{studio.name} has not confirmed this program yet. When it is confirmed, it shows here.</p>}
            </>
          )}

          {current === "files" && <Files b={b} due={due} token={token} brand={brand} studio={studio} stamp={stamp} onSeen={now => onSeen(b.id, now)} onCorrections={c => onCorrections(b.id, c)} onReload={onReload} />}

          {current === "album" && (
            <section className={cn(CARD, "p-3 sm:p-4")} aria-label="Album photos">
              <PortalPhotos key={photosOpen ?? "list"} token={token} galleries={photos} brand={brand} onChanged={onChanged} autoOpen={photosOpen} />
            </section>
          )}

          {current === "music" && music && (
            <section className={cn(CARD, "p-3 sm:p-4")} aria-label="Music">
              <PortalMusic key={open === "music" ? "open" : "row"} token={token} music={music} brand={brand} onChanged={onChanged} onRefresh={onMusicRefresh} autoOpen={open === "music"} />
            </section>
          )}

          {current === "payment" && (
            <Payment b={b} token={token} due={due} cancelled={cancelled} studio={studio} invoices={invoices} paid={paid} stamp={stamp} />
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Parts ───────────────────────────────────────────────────────────────────

/** Where the program is (four steps) and one line for each part; a line opens its tab. */
function Summary({ b, due, cancelled, photos, music, contracts, hasMoney, onTab }: {
  b: PortalBooking; due: number; cancelled: boolean; photos: ClientGalleryCard[]; music?: ClientMusic;
  contracts: PortalContract[]; hasMoney: boolean; onTab: (t: ProgramTab) => void;
}) {
  const step = stepOf(b);
  const d = b.delivery;
  const done = workDone(b);
  const waiting = (d?.preview ?? []).reduce((s, g) => s + g.count, 0);
  const over = !!d?.over;
  const files = !d ? "They show here when they are ready"
    : over ? "No longer here"
    : !d.fullyPaid ? `${waiting ? `${waiting} files` : "Ready"} · open after payment`
    : (n => (n ? `${n.toLocaleString("en-US")} ready to see and save` : "Ready to open"))(inDrive(b) + d.r2Files.length || d.links.length);
  const g = photos[0];
  const album = g ? (g.status === "open" ? (g.picked ? "Choosing — finish when you are ready" : "Choose the photos for your album") : "Sent to the studio") : "";
  const songs = music ? (music.status === "open" ? (music.counts.total ? `${music.counts.total} chosen — finish when you are ready` : "Choose songs for your videos") : "Sent to the studio") : "";
  const rows: { key: string; icon: React.ElementType; name: string; sub: string; tone?: string; tab?: ProgramTab; href?: string }[] = [
    ...(!cancelled && (d || !isUpcoming(b)) ? [{ key: "f", icon: Package, name: "Files", sub: files, tab: "files" as const }] : []),
    ...(g ? [{ key: "a", icon: Images, name: "Album photos", sub: album, tone: g.status === "open" ? "text-[#5B3FD0]" : undefined, tab: "album" as const }] : []),
    ...(music ? [{ key: "m", icon: Music2, name: "Music", sub: songs, tone: music.status === "open" ? "text-[#5B3FD0]" : undefined, tab: "music" as const }] : []),
    ...(hasMoney ? [{
      key: "p", icon: Receipt, name: "Payment", tab: "payment" as const,
      sub: cancelled ? "Cancelled" : due > 0 ? `${money(b.paidAmount, b.currency)} paid · ${money(due, b.currency)} left` : "Fully paid",
      tone: !cancelled && due > 0 ? "text-[#B42347]" : "text-[#17754D]",
    }] : []),
    ...contracts.map(c => ({
      key: `c${c.id}`, icon: FileSignature, name: c.title || "Agreement", href: `/c/${c.publicToken}`,
      sub: c.status === "signed" ? `Signed${c.signedAt ? ` ${studioDate(c.signedAt)}` : ""}` : "Please read and sign",
      tone: c.status === "signed" ? "text-[#17754D]" : "text-[#9A5B00]",
    })),
  ];
  return (
    <section className={cn(CARD, "overflow-hidden")} aria-label="This program">
      {step >= 0 && !done && (
        <div className="px-4 pt-4 pb-3"><StepLine b={b} /></div>
      )}
      <ul className={cn("px-4", step >= 0 && !done && "border-t border-[#F0EEF3]")}>
        {rows.map((r, i) => {
          const inner = (
            <>
              <r.icon className="w-5 h-5 text-[#3A3647] flex-shrink-0" strokeWidth={1.8} />
              <span className="flex-1 min-w-0">
                <span className="block text-[14.5px] font-bold text-[#17151F]">{r.name}</span>
                <span className={cn("block text-[12.5px] truncate", r.tone ?? "text-[#6B6680]")}>{r.sub}</span>
              </span>
              {r.href ? <ExternalLink className="w-4 h-4 text-[#9A95A8]" /> : <ChevronRight className="w-4 h-4 text-[#9A95A8]" />}
            </>
          );
          const cls = cn("w-full min-h-[60px] flex items-center gap-3 text-left", i < rows.length - 1 && "border-b border-[#F0EEF3]");
          return (
            <li key={r.key}>
              {r.href
                ? <a href={r.href} className={cls}>{inner}</a>
                : <button type="button" onClick={() => r.tab && onTab(r.tab)} className={cls}>{inner}</button>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Days({ b }: { b: PortalBooking }) {
  const days = b.days ?? [];
  if (!days.length) return null;
  return (
    <section aria-labelledby="days">
      <h2 id="days" className="px-1 mb-2 text-[14px] font-bold text-[#17151F]">{days.length > 1 ? `Your days · ${days.length}` : "Your day"}</h2>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        {days.map((d, i) => (
          <div key={i} className={cn(CARD, "px-4 py-3")}>
            <p className="text-[12px] font-semibold text-[#6B6680] tabular-nums">{d.date ? studioDate(d.date) : "Date to be set"}</p>
            <p className="text-[15px] font-bold text-[#17151F] truncate">{d.name || `Day ${i + 1}`}</p>
            {d.location && <p className="text-[12.5px] text-[#6B6680] leading-snug [overflow-wrap:anywhere]">{d.location}</p>}
            {cleanSide(d.side) && cleanSide(d.side) !== cleanSide(b.coverageSide) && <p className="mt-1"><SideBadge side={d.side} /></p>}
          </div>
        ))}
      </div>
    </section>
  );
}

/** Tells the server what is really on the screen, while the page is in front. Only its answer makes files "seen". */
function useFilesSeen({ b, token, drive, mark, stamp, onSeen, onChanged }: { b: PortalBooking; token: string; drive: boolean; mark: string | null; stamp: number; onSeen: (now: { seenAt: string; added: number }) => void; onChanged: () => void }) {
  const front = useSeen(), d = b.delivery;
  const stored = d?.r2Files.filter(f => f.viewUrl).map(f => f.id) ?? [], links = d?.links.filter(l => l.url).map(l => l.id) ?? [];
  const shown = JSON.stringify({ drive: drive ? mark : null, stored, links }), any = (drive && !!mark) || stored.length > 0 || links.length > 0;
  const told = useRef(""), act = useRef({ onSeen, onChanged });
  useEffect(() => { act.current = { onSeen, onChanged }; });
  useEffect(() => {
    if (!front || !any || told.current === shown) return;
    let live = true;
    fetch(`${API}/public/portal/${token}/files/${b.id}/seen`, { method: "POST", headers: portalHeaders(token, { "Content-Type": "application/json" }), body: `{"shown":${shown}}` })
      .then(async r => {
        const v: unknown = r.ok ? await r.json() : null;
        if (!live || !isRec(v)) return;
        told.current = shown;
        if (typeof v.seenAt === "string" && typeof v.added === "number") act.current.onSeen({ seenAt: v.seenAt, added: v.added });
        // The studio changed the files between the list and now: read it again.
        if (v.changed === true) act.current.onChanged();
      }).catch(() => undefined);
    return () => { live = false; };
    // A mark that did not go through is tried again when the portal is read again, or the client comes back.
  }, [front, any, shown, token, b.id, stamp]);
}

function Files({ b, due, token, brand, studio, stamp, onSeen, onCorrections, onReload }: {
  b: PortalBooking; due: number; token: string; brand: string; studio: Studio; stamp: number;
  onSeen: (now: { seenAt: string; added: number }) => void; onCorrections: (c: PortalCorrections) => void; onReload: () => void;
}) {
  const d = b.delivery;
  const [mark, setMark] = useState<string | null>(null);
  const shown = useCallback((m: string | null) => setMark(m), []);
  const open = !!d && !d.over && d.fullyPaid, drive = open && (inDrive(b) > 0 || d.drive === null);
  useFilesSeen({ b: open ? b : { ...b, delivery: null }, token, drive, mark, stamp, onSeen, onChanged: onReload });
  if (!d) return <FilesSoon b={b} studio={studio} />;
  if (d.over) return <FilesOver until={d.until} studio={studio.name} phone={studio.phone} program={programName(b)} />;
  if (!d.fullyPaid) return <LockedFiles b={b} token={token} studio={studio} due={due} />;
  return (
    <div className="space-y-4">
      {(drive || d.links.length > 0) && <ProgramFiles b={b} token={token} studio={studio} stamp={stamp} onShown={shown} onShut={onReload} />}
      {!workDone(b) && <p className={cn(CARD, "px-5 py-4 text-[14.5px] leading-relaxed text-[#4A4658]")}><b className="text-[#17151F]">More is on its way.</b> {studio.name} is still working on the rest. New files come here by themselves.</p>}
      {(d.r2Files.length > 0 || (!drive && !d.links.length && d.driveFolderUrl)) && (
        <DeliverySection delivery={{ ...d, driveFiles: [], links: [], note: null }} dueAmount={0} currency={b.currency} brand={brand} token={token} bookingId={b.id}
          studio={studio} programName={programName(b)} hidePay />
      )}
      {b.corrections ? b.corrections.items.length > 0 && <Corrections b={b} token={token} studio={studio} onAnswer={onCorrections} onReload={onReload} />
        : b.correctionsFailed && <NotFresh what="Your change requests did not load." onRetry={onReload} />}
    </div>
  );
}

function Payment({ b, token, due, cancelled, studio, invoices, paid, stamp }: {
  b: PortalBooking; token: string; due: number; cancelled: boolean; studio: Studio; invoices: PortalInvoice[]; paid: boolean; stamp: number;
}) {
  const ways = studio.payAccounts ?? [];
  const told = waLink(studio.phone, `Hi ${studio.name}, I've paid ${money(due, b.currency)} for ${programName(b)}.`);
  return (
    <div className="space-y-4">
      {Number(b.grandTotal) > 0 && (
        <section className={cn(CARD, "p-4 sm:p-5")} aria-label="Payment">
          <PaymentBar grandTotal={b.grandTotal} paidAmount={b.paidAmount} currency={b.currency} />
          {due > 0 && !cancelled && (ways.length > 0 || told) && (
            <div className="mt-4 pt-4 border-t border-[#F0EEF3] space-y-3">
              {ways.length > 0 ? <HowToPay accounts={ways} paid={{ source: "portal", token, bookingId: b.id, due, currency: b.currency, studioName: studio.name, studioPhone: studio.phone }} /> : told && (
                <a href={told} target="_blank" rel="noopener noreferrer"
                  className="h-12 rounded-2xl bg-[#17151F] hover:bg-[#2A2733] text-white text-[14.5px] font-bold flex items-center justify-center gap-2">
                  <MessageCircle className="w-4 h-4" />I&apos;ve paid — tell {studio.name}
                </a>
              )}
            </div>
          )}
        </section>
      )}
      {invoices.length > 0 && (
        <section className={cn(CARD, "overflow-hidden")} aria-label="Invoices">
          <RowList>
            {invoices.map(inv => (
              <DocRow key={inv.id} href={`/inv/${inv.publicToken}`} icon={Receipt} title={inv.invoiceNumber}
                sub={inv.dueDate && Number(inv.balanceDue) > 0 && inv.status !== "void" ? `Pay by ${studioDate(inv.dueDate)}` : studioDate(inv.issueDate)}
                amount={money(inv.grandTotal, inv.currency)}
                amountSub={inv.status === "void" ? <span className="text-[#8A8599] font-semibold">Cancelled</span>
                  : Number(inv.balanceDue) > 0 ? <span className="text-[#B42347] font-semibold">{money(inv.balanceDue, inv.currency)} due</span>
                  : <span className="text-[#17754D] font-semibold">Paid</span>}
                chip={INV_STATUS[inv.status]} />
            ))}
          </RowList>
        </section>
      )}
      {paid && (
        <section className={cn(CARD, "overflow-hidden")} aria-label="Payments">
          <h2 className="px-4 sm:px-5 pt-4 pb-2 text-[15px] font-extrabold tracking-[-0.01em] text-[#17151F]">Payments</h2>
          <PaymentHistory token={token} booking={b.id} stamp={stamp} empty="Every payment the studio records shows here." />
        </section>
      )}
    </div>
  );
}
