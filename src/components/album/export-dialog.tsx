"use client";

/**
 * Export for print: every page drawn in the browser at print size and saved as a JPEG.
 * Google Drive (default): a new folder in the program's Drive folder; each page goes straight from the
 * browser to Google. This computer: a folder the studio picks (Chrome/Edge) or downloads. Free either way.
 */
import { useEffect, useRef, useState } from "react";
import { Check, Copy, ExternalLink, FolderDown, HardDrive, Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { notify } from "@/components/feedback";
import { albumApi } from "@/lib/album/api";
import { pagePixels, type ExportOptions } from "@/lib/album/export";
import { finishExport, greyOf, orStop, pagesSaved, runExport, sendAgain, Stopped, type DirHandle, type Job } from "@/lib/album/export-run";
import { sizeOf, type AlbumDetail, type APhoto, type Spread } from "@/lib/album/types";
import { fmtDate } from "@/lib/format";

type Where = "drive" | "computer";
const canPickFolder = () => typeof window !== "undefined" && "showDirectoryPicker" in window;

type Run =
  | { phase: "starting" | "running" | "finishing"; page?: number }
  /** Ended before the last page: by the person, or by something that went wrong. */ | { phase: "stopped" | "failed"; why?: string }
  /** All sent, but writing it down did not go through. */ | { phase: "unfinished"; why: string }
  /** All sent; some files are not in the folder / the folder could not be looked at. */ | { phase: "missing"; files: string[] } | { phase: "unsure" }
  | { phase: "done" };
const count = (n: number, w = "page") => `${n} ${w}${n === 1 ? "" : "s"}`;

export function ExportDialog({ album, spreads, byId, checks, getPages, onClose, onSaved }: {
  album: AlbumDetail; spreads: Spread[]; byId: Map<string, APhoto>; checks: number; onClose: () => void;
  /** Saves what is waiting and gives exactly the pages that are saved, with their revision. Throws when they are not saved. */
  getPages: () => Promise<{ rev: number; spreads: Spread[] }>;
  onSaved?: (f: NonNullable<AlbumDetail["printFolder"]>) => void;
}) {
  const [where, setWhere] = useState<Where>("drive");
  const [kind, setKind] = useState<"jpeg" | "pdf">("jpeg");
  const [dpi, setDpi] = useState(300);
  const [bleed, setBleed] = useState(3);
  const [run, setRun] = useState<Run | null>(null);
  /** The export on its way (or ended): its own copy of the pages and how far it came. */
  const [job, setJob] = useState<Job | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [shared, setShared] = useState(album.printFolder?.shared ?? false);
  const [sharing, setSharing] = useState(false);
  const stop = useRef<AbortController | null>(null), gone = useRef(false);
  /** "It came this far" on its way to the server: the end is written after it, never before. */
  const noted = useRef<Promise<unknown>>(Promise.resolve());
  useEffect(() => { gone.current = false; return () => { gone.current = true; stop.current?.abort(); }; }, []);
  const o: ExportOptions = { size: album.size, dpi, bleedMm: bleed, studio: album.studio };
  const px = pagePixels(o);
  const z = sizeOf(album.size);

  const show = (r: Run | null) => { if (!gone.current) setRun(r); };

  async function go() {
    setErr(null);
    let dir: DirHandle | null = null;
    if (where === "computer" && canPickFolder()) {
      try { dir = await (window as unknown as { showDirectoryPicker: (o: { mode: string }) => Promise<DirHandle> }).showDirectoryPicker({ mode: "readwrite" }); }
      catch { return; } // the studio closed the folder window
    }
    const s = new AbortController(); stop.current = s;
    setRun({ phase: "starting" });
    try {
      const pages = await orStop(getPages(), s.signal);
      const folder = where === "drive" ? await orStop(albumApi.driveStart(album.id, pages.rev), s.signal) : undefined;
      if (folder) setShared(false);
      const j: Job = { albumId: album.id, title: album.title, spreads: pages.spreads, byId, o, kind, folder, dir, todo: pages.spreads.map((_, i) => i), grey: new Map(), pdfSaved: false };
      setJob(j);
      await work(j);
    } catch (e) { if (!(e instanceof Stopped)) setErr((e as Error).message); show(null); }
  }

  /** From the next page that is not saved yet to the end. */
  async function work(j: Job) {
    const s = new AbortController(); stop.current = s;
    if (gone.current) s.abort();
    try { await runExport(j, s.signal, page => show({ phase: "running", page })); }
    catch (e) {
      const stopped = e instanceof Stopped || s.signal.aborted, n = pagesSaved(j);
      // The folder keeps how far it came, so it never looks like a whole album.
      if (j.folder && j.kind === "jpeg" && n) noted.current = albumApi.driveDone(j.albumId, j.folder.id, n, { of: j.spreads.length }).then(f => { if (f.latest) onSaved?.(f); }, () => {});
      show(stopped ? { phase: "stopped" } : { phase: "failed", why: (e as Error).message || "Something went wrong." });
      return;
    }
    await finish(j);
  }
  /** Done only when it is written down and the files are seen in the folder. */
  async function finish(j: Job) {
    if (!j.folder) { show({ phase: "done" }); return; }
    show({ phase: "finishing" });
    try {
      await noted.current;
      const f = await finishExport(j);
      // Another export was started meanwhile: that one stays the album's last.
      if (f.latest) onSaved?.(f);
      show(f.missing === null ? { phase: "unsure" } : f.missing.length ? { phase: "missing", files: f.missing } : { phase: "done" });
    } catch (e) { show({ phase: "unfinished", why: (e as Error).message }); }
  }
  const again = (files: string[]) => { if (!job) return; sendAgain(job, files); void work(job); };

  async function labLink(folder: { id: string; url: string }) {
    setSharing(true);
    try {
      if (!shared) { const f = await albumApi.driveShare(album.id, folder.id); setShared(true); if (f.latest) onSaved?.(f); }
      const copied = await navigator.clipboard.writeText(folder.url).then(() => true, () => false);
      if (copied) notify("Link copied. Anyone with it can see the pages."); else notify(`The folder is shared, but the link could not be copied. Open it in Drive and copy it there.`, { error: true });
    } catch (e) { notify((e as Error).message, { error: true }); } finally { setSharing(false); }
  }

  const busy = run?.phase === "starting" || run?.phase === "running" || run?.phase === "finishing";
  const last = album.printFolder, total = job?.spreads.length ?? spreads.length, saved = job ? pagesSaved(job) : 0, grey = job ? greyOf(job) : 0;
  const pdf = (job?.kind ?? kind) === "pdf", drive = job ? !!job.folder : where === "drive", folder = job?.folder;
  const amber = "text-[13.5px] leading-5 text-[#5C3B00] rounded-xl bg-[#FFF7E6] p-3";
  return (
    <div className="fixed inset-0 z-50 bg-[rgba(23,21,31,.45)] flex items-center justify-center p-3" role="dialog" aria-modal aria-label="Export for print">
      <div className="w-full max-w-[560px] rounded-[26px] bg-white p-6 sm:p-7 flex flex-col gap-5 shadow-[0_40px_80px_-30px_rgba(0,0,0,.6)] max-h-[94dvh] overflow-y-auto">
        <div className="flex items-start gap-3">
          <div className="flex-1"><h2 className="text-[22px] font-extrabold">Export for print</h2><p className="text-[14px] text-[#5B5670]">{album.title} · {spreads.length} pages · {kind === "pdf" ? "one PDF" : "JPEG"}</p></div>
          <button aria-label="Close" onClick={onClose} className="w-9 h-9 rounded-full bg-[#F2EFF8] flex items-center justify-center"><X className="w-4 h-4" /></button>
        </div>

        {!run && (
          <>
            <div>
              <p className="text-[13px] font-bold text-[#33303F] mb-2">Save to</p>
              <div className="grid grid-cols-2 gap-2">
                <WhereCard on={where === "drive"} onClick={() => setWhere("drive")} icon={<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden><path d="M8 3h8l6 10-4 7H6l-4-7z" fill="none" stroke="#1F8A5B" strokeWidth="1.8" /></svg>}
                  title="Google Drive" text="A new folder in the program’s Drive folder, with a link for the lab" />
                <WhereCard on={where === "computer"} onClick={() => setWhere("computer")} icon={<HardDrive className="w-5 h-5 text-[#5B3FD0]" />}
                  title="This computer" text={canPickFolder() ? "A folder you choose" : "Your Downloads"} />
              </div>
            </div>
            <div>
              <p className="text-[13px] font-bold text-[#33303F] mb-2">File</p>
              <div className="flex gap-1.5 p-1 rounded-[14px] bg-[#F2EFF8]">
                {([["jpeg", "JPEG for each page"], ["pdf", "One PDF"]] as const).map(([v, l]) => (
                  <button key={v} onClick={() => setKind(v)} className={cn("flex-1 h-10 rounded-[10px] text-[13.5px] font-semibold", kind === v ? "bg-white text-[#17151F] shadow-[0_1px_2px_rgba(22,18,40,.12),0_4px_12px_-6px_rgba(40,28,96,.3)]" : "text-[#4A4658]")}>{l}</button>
                ))}
              </div>
            </div>
            <Seg label="Quality" value={dpi} set={setDpi} options={[[300, "300 DPI (labs)"], [240, "240 DPI (smaller files)"]]} />
            <Seg label="Bleed" value={bleed} set={setBleed} options={[[0, "None"], [3, "3 mm"], [5, "5 mm"]]} />
            <p className="text-[13px] text-[#4A4658] rounded-xl bg-[#FAF8F4] p-3">
              Each page: <b>{px.cw.toLocaleString()} × {px.ch.toLocaleString()} px</b> ({(z.w + (2 * bleed) / 25.4).toFixed(2)} × {(z.h + (2 * bleed) / 25.4).toFixed(2)} in with bleed). Colour: sRGB, which most labs use.
            </p>
            {checks > 0 && <p className="text-[13px] text-[#5C3B00] rounded-xl bg-[#FFF7E6] p-3">{checks} {checks === 1 ? "thing" : "things"} to look at in Checks (soft photos, empty frames). You can still export.</p>}
            {last && where === "drive" && (
              <p className="text-[13px] text-[#4A4658]">Last export: {fmtDate(last.at)}{last.pages ? (last.of ? ` · only ${last.pages} of ${last.of} pages` : ` · ${count(last.pages)}`) : ""} · <a href={last.url} target="_blank" rel="noopener noreferrer" className="font-semibold">Open in Drive</a>. A new export makes a new folder; the old one stays.</p>
            )}
            <p className="text-[12.5px] text-[#6B6680]">{where === "drive" ? "Pages go from this browser straight to your Google Drive." : canPickFolder() ? "You’ll choose a folder, and the pages are saved into it one by one." : "The pages download one by one. If the browser asks, allow several downloads."} Keep this tab open until it finishes.</p>
            {err && <p role="alert" className="text-[13px] text-[#B42318]">{err}</p>}
            <button onClick={go} className="h-12 rounded-full bg-[#7D5CEF] text-white text-[15px] font-bold inline-flex items-center justify-center gap-2 shadow-[0_12px_24px_-12px_rgba(109,74,230,.95)]"><FolderDown className="w-5 h-5" />{kind === "pdf" ? `Export PDF (${spreads.length} pages)` : `Export ${spreads.length} pages`}</button>
          </>
        )}

        {run && (
          <div className="flex flex-col gap-3" aria-live="polite">
            <div className="flex justify-between gap-3 text-[14px] font-semibold">
              <span>{run.phase === "starting" ? "Saving your last changes…"
                : run.phase === "running" ? `${drive && !pdf ? "Saving" : "Making"} page ${(run.page ?? 0) + 1} of ${total}`
                : run.phase === "finishing" ? "Checking the folder…"
                : run.phase === "stopped" ? "Stopped" : run.phase === "failed" ? "Not finished"
                : run.phase === "unfinished" ? "Almost done" : run.phase === "unsure" ? "Sent, not checked"
                : run.phase === "missing" ? "Some files are missing" : grey ? "Saved, with photos missing" : "Done"}</span>
              <span className="tabular-nums">{saved} of {total}</span>
            </div>
            <div className="h-2.5 rounded-full bg-[#EEEBF4] overflow-hidden"><div className="h-full bg-[#7D5CEF] rounded-full transition-[width]" style={{ width: `${total ? (saved / total) * 100 : 0}%` }} /></div>
            {busy && <p className="text-[13px] text-[#6B6680] flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />{run.phase === "starting" ? "Only saved pages are exported." : run.phase === "finishing" ? "Looking if every file is in Google Drive…" : drive ? "Drawing the page and sending it to Google Drive…" : "Reading photos and drawing the page…"}</p>}

            {(run.phase === "stopped" || run.phase === "failed") && (
              <p role={run.phase === "failed" ? "alert" : undefined} className={run.phase === "failed" ? "text-[13.5px] leading-5 text-[#8F1F3A] rounded-xl bg-[#FDECEF] p-3" : amber}>
                {run.why ? `${run.why} ` : ""}{pdf ? "No PDF was saved yet." : saved ? `${count(saved)} of ${total} ${saved === 1 ? "is" : "are"} saved${folder ? ` in Google Drive (${folder.email})` : ""}. The album is not complete.` : "No page was saved."}
              </p>
            )}
            {run.phase === "unfinished" && <p role="alert" className={amber}>{pdf ? "The PDF was" : `All ${count(total)} were`} sent to Google Drive ({folder?.email}), but the last step did not go through. {run.why} Finish it again: nothing is sent twice.</p>}
            {run.phase === "unsure" && <p className={amber}>{pdf ? "The PDF was" : `All ${count(total)} were`} sent to Google Drive ({folder?.email}), but Google did not let us look in the folder. Check again, or open it and count the files.</p>}
            {run.phase === "missing" && <p role="alert" className={amber}>{count(run.files.length, "file")} {run.files.length === 1 ? "is" : "are"} not in the Google Drive folder: {run.files.slice(0, 5).join(", ")}{run.files.length > 5 ? "…" : ""}</p>}
            {run.phase === "done" && (drive || job?.dir
              ? <p className="text-[14px] text-[#1C5A3C] flex items-center gap-2"><Check className="w-4 h-4" />{pdf ? `PDF with ${count(total)} saved` : `${count(total)} saved`}{folder ? ` to Google Drive (${folder.email})` : ""}.</p>
              : <p className="text-[14px] text-[#1C5A3C] flex items-center gap-2"><Check className="w-4 h-4 flex-shrink-0" />{pdf ? `A PDF with ${count(total)} was` : `${count(total)} ${total === 1 ? "was" : "were"}`} sent to your Downloads. Look there if all of it arrived.</p>)}
            {grey > 0 && !busy && <p className="text-[13px] text-[#B42318]">{count(grey, "photo")} could not be read from Google Drive and {grey === 1 ? "is" : "are"} grey on the pages. Check that the selection’s photos are still shared, then export again.</p>}

            {(run.phase === "stopped" || run.phase === "failed") && <button onClick={() => job && void work(job)} className="h-12 rounded-full bg-[#7D5CEF] text-white text-[14.5px] font-bold">{pdf || !saved ? "Go on" : `Go on with page ${(job?.todo[0] ?? 0) + 1}`}</button>}
            {run.phase === "unfinished" && <button onClick={() => job && void finish(job)} className="h-12 rounded-full bg-[#7D5CEF] text-white text-[14.5px] font-bold">Finish again</button>}
            {run.phase === "unsure" && <button onClick={() => job && void finish(job)} className="h-12 rounded-full bg-[#7D5CEF] text-white text-[14.5px] font-bold">Check again</button>}
            {run.phase === "missing" && <button onClick={() => again(run.files)} className="h-12 rounded-full bg-[#7D5CEF] text-white text-[14.5px] font-bold">Send {run.files.length === 1 ? "it" : "them"} again</button>}
            {!busy && folder && (saved > 0 || pdf) && (
              <div className={cn("grid gap-2", run.phase === "done" || run.phase === "unsure" ? "grid-cols-2" : "grid-cols-1")}>
                <a href={folder.url} target="_blank" rel="noopener noreferrer" className="h-11 rounded-full bg-[#F2EFF8] text-[14px] font-semibold inline-flex items-center justify-center gap-1.5"><ExternalLink className="w-4 h-4" />Open in Drive</a>
                {(run.phase === "done" || run.phase === "unsure") && <button onClick={() => labLink(folder)} disabled={sharing} className="h-11 rounded-full bg-[#1F8A5B] text-white text-[14px] font-semibold inline-flex items-center justify-center gap-1.5">{sharing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Copy className="w-4 h-4" />}Copy link for the lab</button>}
              </div>
            )}
            {run.phase === "starting" || run.phase === "running" ? <button onClick={() => stop.current?.abort()} className="h-11 rounded-full bg-[#F2EFF8] text-[14px] font-semibold">Stop</button>
              : !busy && <div className="flex gap-2">
                {run.phase !== "done" && <button onClick={() => { setRun(null); setJob(null); setErr(null); }} className="flex-1 h-11 rounded-full bg-[#F2EFF8] text-[14px] font-semibold">Start a new export</button>}
                <button onClick={onClose} className="flex-1 h-11 rounded-full bg-[#17151F] text-white text-[14px] font-semibold">Close</button>
              </div>}
          </div>
        )}
      </div>
    </div>
  );
}

function WhereCard({ on, onClick, icon, title, text }: { on: boolean; onClick: () => void; icon: React.ReactNode; title: string; text: string }) {
  return (
    <button onClick={onClick} aria-pressed={on} className={cn("text-left rounded-2xl border p-3 flex flex-col gap-1", on ? "border-[#7D5CEF] bg-[#F7F4FF] ring-1 ring-[#7D5CEF]" : "border-[#E4E0EC] hover:bg-[#FAF9FC]")}>
      <span className="flex items-center gap-2 text-[14px] font-bold">{icon}{title}</span>
      <span className="text-[12px] text-[#6B6680] leading-snug">{text}</span>
    </button>
  );
}

function Seg<T extends number>({ label, value, set, options }: { label: string; value: T; set: (v: T) => void; options: [T, string][] }) {
  return (
    <div>
      <p className="text-[13px] font-bold text-[#33303F] mb-2">{label}</p>
      <div className="flex gap-1.5 p-1 rounded-[14px] bg-[#F2EFF8]">
        {options.map(([v, l]) => (
          <button key={v} onClick={() => set(v)} className={cn("flex-1 h-10 rounded-[10px] text-[13.5px] font-semibold", value === v ? "bg-white text-[#17151F] shadow-[0_1px_2px_rgba(22,18,40,.12),0_4px_12px_-6px_rgba(40,28,96,.3)]" : "text-[#4A4658]")}>{l}</button>
        ))}
      </div>
    </div>
  );
}
