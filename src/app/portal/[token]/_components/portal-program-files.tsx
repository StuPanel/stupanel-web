"use client";

/** Loads one program's files when its Files tab is opened, and shows the delivery. */
import { studioDate } from "@/lib/studio-clock";
import { useEffect, useRef } from "react";
import { CloudOff, FolderOpen, RotateCcw } from "lucide-react";
import { API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { portalHeaders } from "@/lib/portal-session";
import { usePortalPart } from "@/lib/portal-part";
import { isRec } from "@/lib/use-section";
import { daysText, type DeliveryFile, type DeliveryLook } from "@/lib/delivery";
import { NotFresh } from "@/components/ui/section-state";
import { DeliveryHome } from "@/components/delivery/home";
import { ShareFamily } from "@/components/delivery/share-family";
import { display } from "./portal-fonts";
import { inDrive, programName, type PortalBooking, type Studio } from "./portal-data";
import { CARD } from "./portal-todo";

type Loaded = { files: DeliveryFile[]; /** Which list this is, for "seen". */ mark?: string; look?: DeliveryLook | null; shareToken: string | null };
/** Shown while the list is asked for again: going to Payment and back does not start empty. */
const kept = new Map<string, { text: string; d: Loaded }>();
const NONE: DeliveryFile[] = [];
/** The same list again is the same object, so the page under the client's finger does not change for nothing. */
function settle(url: string, v: unknown): Loaded | null {
  if (!isRec(v) || !Array.isArray(v.files)) return null;
  const text = JSON.stringify(v), was = kept.get(url);
  if (was?.text === text) return was.d;
  const d = v as unknown as Loaded;
  kept.set(url, { text, d });
  return d;
}

export function ProgramFiles({ b, token, studio, stamp, onShown, onShut }: {
  b: PortalBooking; token: string; studio: Studio;
  /** Goes up each time the portal was read again: the files are too. */ stamp: number;
  /** The Drive list that is on the screen now (null = none). */ onShown: (mark: string | null) => void;
  /** The server says these files are not open: the portal is asked what is so now. */ onShut: () => void;
}) {
  // Links or stored files only: there is no Drive folder to read.
  const drive = inDrive(b) > 0 || b.delivery?.drive === null;
  const url = `${API}/public/portal/${token}/files/${b.id}`;
  const part = usePortalPart<Loaded>(drive ? url : "", token, v => settle(url, v), kept.get(url)?.d);
  const shut = part.failed && [401, 403, 404].includes(part.status), d = drive && !shut ? part.data : null;
  const { retry } = part, first = useRef(stamp);
  useEffect(() => { if (stamp !== first.current) { first.current = stamp; retry(); } }, [stamp, retry]);
  const tell = useRef(onShut);
  useEffect(() => { tell.current = onShut; });
  // Once: when the portal still says "open" after that, the files say they did not load.
  useEffect(() => { if (shut) { kept.delete(url); tell.current(); } }, [shut, url]);
  const mark = d?.mark ?? null;
  useEffect(() => { onShown(mark); }, [mark, onShown]);

  const links = b.delivery?.links ?? [], stored = b.delivery?.r2Files.length ?? 0;
  if (drive && !d) return part.failed ? <FilesFailed onRetry={retry} busy={part.busy} drive={shut ? null : b.delivery?.driveFolderUrl} /> : <FilesLoading />;
  const stale = drive && part.failed && <NotFresh what="The files could not be checked again. What you see is from before." onRetry={retry} busy={part.busy} />;
  if (!d?.files.length && !links.length) return <>{stale || (!stored && <NoFiles studio={studio.name} />)}</>;
  return (
    <>
      {stale}
      <DeliveryHome files={d?.files ?? NONE} look={d?.look} links={links} note={b.delivery?.note} until={b.delivery?.until} studio={studio.name} name={programName(b)} dates={daysText(b.eventDate, b.eventEndDate, studioDate)} cover={b.cover} store={b.id} displayClass={cn(display.className, "font-medium [font-variant-numeric:lining-nums]")}>
        {d && d.files.length > 0 && <ShareFamily key={d.shareToken ?? "off"} token={d.shareToken} program={programName(b)} save={async on => {
          const r = await fetch(`${url}/share`, { method: "POST", headers: portalHeaders(token, { "Content-Type": "application/json" }), body: JSON.stringify({ on }) });
          if (!r.ok) throw new Error();
          const t = (await r.json()).shareToken as string | null;
          part.change(x => { const next = { ...x, shareToken: t }; kept.set(url, { text: JSON.stringify(next), d: next }); return next; });
          return t;
        }} />}
      </DeliveryHome>
    </>
  );
}

export function FilesLoading() {
  return (
    <div aria-busy="true" aria-label="Opening your photos" className="space-y-8">
      <div className="h-[min(66svh,560px)] min-h-[430px] rounded-[28px] sm:rounded-[36px] bg-[#0B1F1B] flex items-end p-6 sm:p-10"><p role="status" className="text-[15px] font-semibold text-white/80 animate-pulse">Opening your photos…</p></div>
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">{[0, 1, 2].map(i => <div key={i} className="aspect-[3/2] rounded-[22px] bg-[#DCE6E3] animate-pulse" />)}</div>
    </div>
  );
}
/** The list came, and there is nothing in it. */
function NoFiles({ studio }: { studio: string }) {
  return (
    <div className={cn(CARD, "p-7 sm:p-10 text-center")}>
      <span className="mx-auto w-14 h-14 rounded-full bg-[#EEF4F2] text-[#4A6762] flex items-center justify-center"><FolderOpen className="w-6 h-6" aria-hidden="true" /></span>
      <h2 className="mt-4 text-[20px] font-extrabold text-[#17151F]">There are no files here right now</h2>
      <p className="mt-1 text-[14px] text-[#6B6680]">New files show here by themselves. If you expected some, ask {studio}.</p>
    </div>
  );
}
export function FilesFailed({ onRetry, busy, drive }: { onRetry: () => void; busy?: boolean; drive?: string | null }) {
  return (
    <div role="alert" className={cn(CARD, "p-7 sm:p-10 text-center")}>
      <span className="mx-auto w-14 h-14 rounded-full bg-[#EEF4F2] text-[#4A6762] flex items-center justify-center"><CloudOff className="w-6 h-6" aria-hidden="true" /></span>
      <h2 className="mt-4 text-[20px] font-extrabold text-[#17151F]">The files did not load</h2>
      <p className="mt-1 text-[14px] text-[#6B6680]">They are safe. Check your internet and try again{drive ? ", or open them in Google Drive" : ""}.</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2.5">
        <button type="button" onClick={onRetry} disabled={busy} className="h-12 px-6 rounded-full bg-[#0B7F60] hover:bg-[#096B51] text-white text-[15px] font-bold inline-flex items-center gap-2 disabled:opacity-60"><RotateCcw className={cn("w-4 h-4", busy && "animate-spin")} aria-hidden="true" />Try again</button>
        {drive && <a href={drive} target="_blank" rel="noopener noreferrer" className="h-12 px-6 rounded-full bg-[#EEF4F2] text-[#0F2E2A] text-[15px] font-bold inline-flex items-center">Open in Google Drive</a>}
      </div>
    </div>
  );
}
