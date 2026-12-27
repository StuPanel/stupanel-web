"use client";

/** Loads one program's files when its Files tab is opened, and shows the delivery. */
import { useCallback, useEffect, useState } from "react";
import { CloudOff, RotateCcw } from "lucide-react";
import { API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { portalHeaders } from "@/lib/portal-session";
import { daysText, type DeliveryFile } from "@/lib/delivery";
import { fmtDate } from "@/lib/format";
import { DeliveryHome } from "@/components/delivery/home";
import { ShareFamily } from "@/components/delivery/share-family";
import { display } from "./portal-fonts";
import { programName, type PortalBooking, type Studio } from "./portal-data";
import { CARD } from "./portal-todo";

type Loaded = { files: DeliveryFile[]; shareToken: string | null };
/** Kept while the portal is open: going to Payment and back does not load it all again. */
const kept = new Map<string, Loaded>();

export function ProgramFiles({ b, token, studio }: { b: PortalBooking; token: string; studio: Studio }) {
  const url = `${API}/public/portal/${token}/files/${b.id}`;
  const [d, setD] = useState<Loaded | null>(() => kept.get(url) ?? null);
  const [bad, setBad] = useState(false);
  const load = useCallback(async () => {
    setBad(false);
    try {
      const r = await fetch(url, { headers: portalHeaders(token) });
      // The code was changed, or the program was locked again: the portal knows what to show.
      if (r.status === 401 || r.status === 403) { window.location.reload(); return; }
      if (!r.ok) throw new Error();
      const v = await r.json() as Loaded;
      kept.set(url, v); setD(v);
    } catch { setBad(true); }
  }, [url, token]);
  // The state is only set once the answer is here.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (!kept.has(url)) void load(); }, [url, load]);

  if (bad) return <FilesFailed onRetry={load} drive={b.delivery?.driveFolderUrl} />;
  if (!d) return <FilesLoading />;
  if (!d.files.length) return <FilesFailed onRetry={load} drive={b.delivery?.driveFolderUrl} />;
  return (
    <DeliveryHome files={d.files} studio={studio.name} name={programName(b)} dates={daysText(b.eventDate, b.eventEndDate, fmtDate)} cover={b.cover} store={b.id} displayClass={cn(display.className, "font-medium [font-variant-numeric:lining-nums]")}>
      <ShareFamily token={d.shareToken} program={programName(b)} save={async on => {
        const r = await fetch(`${url}/share`, { method: "POST", headers: portalHeaders(token, { "Content-Type": "application/json" }), body: JSON.stringify({ on }) });
        if (!r.ok) throw new Error();
        const t = (await r.json()).shareToken as string | null;
        kept.set(url, { ...d, shareToken: t });
        return t;
      }} />
    </DeliveryHome>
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
export function FilesFailed({ onRetry, drive }: { onRetry: () => void; drive?: string | null }) {
  return (
    <div role="alert" className={cn(CARD, "p-7 sm:p-10 text-center")}>
      <span className="mx-auto w-14 h-14 rounded-full bg-[#EEF4F2] text-[#4A6762] flex items-center justify-center"><CloudOff className="w-6 h-6" aria-hidden="true" /></span>
      <h2 className="mt-4 text-[20px] font-extrabold text-[#17151F]">The files did not load</h2>
      <p className="mt-1 text-[14px] text-[#6B6680]">They are safe. Check your internet and try again{drive ? ", or open them in Google Drive" : ""}.</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2.5">
        <button type="button" onClick={onRetry} className="h-12 px-6 rounded-full bg-[#0B7F60] hover:bg-[#096B51] text-white text-[15px] font-bold inline-flex items-center gap-2"><RotateCcw className="w-4 h-4" aria-hidden="true" />Try again</button>
        {drive && <a href={drive} target="_blank" rel="noopener noreferrer" className="h-12 px-6 rounded-full bg-[#EEF4F2] text-[#0F2E2A] text-[15px] font-bold inline-flex items-center">Open in Google Drive</a>}
      </div>
    </div>
  );
}
