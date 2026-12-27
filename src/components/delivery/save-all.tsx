"use client";

/**
 * Save many photos: everything, or a large pick. On a computer with Chrome or Edge they go straight into a folder;
 * elsewhere they come as ZIP files of a size the device can handle. Either way a break costs one photo, not the lot.
 * Films are the browser's own downloads (Google hands them out whole), so they are listed under the photos.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Download, FolderDown, Laptop, Loader2, Pause, Play, WifiOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { bytesText, count, downloadOf, filmLine, type DeliveryFile, type Film } from "@/lib/delivery";
import {
  canPickFolder, CannotWrite, download, folderNameFor, isApplePhone, isTouch, pickFolder, saveToFolder, saveZipPart, sizeOfPhotos, stayAwake, Stopped, zipParts,
  type DirH, type Progress, type Size,
} from "@/lib/delivery-save";
import { BackButton, FullPage, MAIN, Pic, PILL, QUIET } from "./kit";

type S = { k: "ready" } | { k: "run" } | { k: "paused" } | { k: "done" } | { k: "stuck"; why: string; move?: boolean };
const CARD = "bg-white rounded-[24px] shadow-[0_1px_2px_rgba(15,46,42,.05)]";

const memo = {
  read(key: string): string[] { try { const v = JSON.parse(localStorage.getItem(key) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; } },
  write(key: string, v: string[]) { try { localStorage.setItem(key, JSON.stringify(v.slice(-300))); } catch { /* private mode: it just starts over */ } },
};

export function SaveAllPage({ photos, films, title, program, store, size: asked, onClose }: {
  photos: DeliveryFile[]; films: Film[]; title: string; program: string;
  /** What is remembered about this program on this device. */
  store: string; size?: Size; onClose: () => void;
}) {
  const [folder] = useState(canPickFolder);
  const [touch] = useState(isTouch);
  const [apple] = useState(isApplePhone);
  const [size, setSize] = useState<Size>(asked ?? (touch ? "phone" : "full"));
  const [s, setS] = useState<S>({ k: "ready" });
  const [p, setP] = useState<Progress | null>(null);
  const [saved, setSaved] = useState<string[]>(() => memo.read(`sp-saved:${store}`));
  const [gone, setGone] = useState<string[]>(() => memo.read(`sp-films:${store}`));
  const [part, setPart] = useState(0);
  const [again, setAgain] = useState<{ sign: string; blob: Blob; name: string } | null>(null);
  const [missed, setMissed] = useState<DeliveryFile[]>([]);
  const dir = useRef<DirH | null>(null), run = useRef<AbortController | null>(null);

  const parts = useMemo(() => (folder ? [] : zipParts(photos, size)), [folder, photos, size]);
  const left = parts.filter(x => !saved.includes(x.sign));
  const base = folderNameFor(program);
  const nameOf = (n: number) => `${base}${parts.length > 1 ? ` ${n} of ${parts.length}` : ""}.zip`;
  const running = s.k === "run";

  useEffect(() => () => run.current?.abort(), []);
  useEffect(() => {
    if (!running) return;
    const ask = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [running]);

  const why = (e: unknown) => (e instanceof CannotWrite
    ? (e.full ? "This computer is out of space. Free some space, then go on: what is saved stays saved." : "Your computer did not let us write in that folder. Choose another one, for example a new folder on the Desktop.")
    : "It stopped. Check your internet, then go on: what is saved stays saved.");

  async function go() {
    if (running) return;
    if (folder && !dir.current) {
      try { dir.current = await pickFolder(); } catch { setS({ k: "stuck", why: why(new CannotWrite(false)), move: true }); return; }
      if (!dir.current) return;
    }
    const c = new AbortController(); run.current = c;
    setS({ k: "run" }); setMissed([]); setP(null);
    const sleep = await stayAwake();
    try {
      if (folder) {
        let last: Progress | null = null;
        await saveToFolder(dir.current!, program, photos, size, x => { last = x; if (!c.signal.aborted) setP(x); }, c.signal);
        setMissed((last as Progress | null)?.missed ?? []);
      } else {
        const all: DeliveryFile[] = [];
        for (const one of left.length ? left : parts) {
          setPart(one.n); setP(null);
          const r = await saveZipPart(one, photos, nameOf(one.n), size, x => { if (!c.signal.aborted) setP(x); }, c.signal);
          all.push(...r.missed); setMissed([...all]);
          setAgain({ sign: one.sign, blob: r.blob, name: nameOf(one.n) });
          setSaved(old => { const v = [...old.filter(x => x !== one.sign), one.sign]; memo.write(`sp-saved:${store}`, v); return v; });
        }
      }
      if (!c.signal.aborted) setS({ k: "done" });
    } catch (e) {
      if (e instanceof Stopped || c.signal.aborted) { setS(x => (x.k === "run" ? { k: "paused" } : x)); return; }
      const move = e instanceof CannotWrite && !e.full;
      if (move) dir.current = null;
      setS({ k: "stuck", why: why(e), move });
    } finally { sleep(); }
  }
  const pause = () => { run.current?.abort(); setS({ k: "paused" }); };
  function another() { setS({ k: "ready" }); setP(null); setMissed([]); dir.current = null; }
  const forget = () => { setSaved([]); setAgain(null); memo.write(`sp-saved:${store}`, []); };

  const total = sizeOfPhotos(photos, size);
  const share = p && p.allBytes ? Math.min(1, p.bytes / p.allBytes) : 0;
  const note = p?.note === "offline" ? "No internet. It goes on by itself when it is back." : p?.note === "slow" ? "The connection is slow. Still trying…" : "";
  const started = s.k !== "ready";
  const heading = s.k === "done" ? "Your photos are saved" : started && folder && p ? `${p.done.toLocaleString("en-US")} of ${p.total.toLocaleString("en-US")}` : title;

  return (
    <FullPage label={title} onClose={onClose}>
      <div className="max-w-[640px] mx-auto px-4 sm:px-6 pt-3 pb-14">
        <div className="flex items-center justify-between">
          <BackButton onClick={onClose} />
          {running && <button type="button" onClick={pause} className={QUIET}><Pause className="w-4 h-4" aria-hidden="true" />Pause</button>}
        </div>
        <h1 className="mt-5 text-[30px] sm:text-[36px] font-extrabold tracking-[-0.02em] leading-[1.1]" aria-live="polite">{heading}</h1>

        {photos.length > 0 && s.k === "ready" && (
          <section className="mt-6" aria-label="Photo size">
            <h2 className="mb-2.5 text-[15px] font-bold">{count(photos.length, "photo")}</h2>
            <div className="space-y-2.5" role="radiogroup" aria-label="Photo size">
              {([["phone", "Phone size", "Sharp on every screen, right for sharing", `About ${bytesText(sizeOfPhotos(photos, "phone"))}`], ["full", "Full size", "For printing and albums", bytesText(sizeOfPhotos(photos, "full"))]] as const).map(([k, t, d, b]) => (
                <button key={k} type="button" role="radio" aria-checked={size === k} onClick={() => setSize(k)}
                  className={cn("w-full min-h-[84px] px-5 py-4 rounded-[20px] bg-white flex items-center gap-3.5 text-left transition-shadow", size === k ? "shadow-[0_0_0_2px_#0B7F60]" : "shadow-[0_1px_2px_rgba(15,46,42,.06)]")}>
                  <span aria-hidden="true" className={cn("w-6 h-6 rounded-full flex-shrink-0", size === k ? "border-[7px] border-[#0B7F60]" : "border-2 border-[#9AADA9]")} />
                  <span className="flex-1 min-w-0"><span className="block text-[16px] font-bold">{t}</span><span className="block text-[13px] text-[#4A6762]">{d}</span></span>
                  <span className="text-[15px] font-bold tabular-nums whitespace-nowrap">{b}</span>
                </button>
              ))}
            </div>
            {touch && total > 1.5 * 1024 ** 3 && (
              <p className="mt-2.5 px-4 py-3.5 rounded-[18px] bg-[#FFF3E0] text-[#7A4800] text-[14px] leading-relaxed flex gap-3"><Laptop className="w-5 h-5 flex-shrink-0 mt-0.5" aria-hidden="true" />That is a lot for a phone. Open this same page on a computer: it is quicker, and nothing fills up here.</p>
            )}
          </section>
        )}

        {photos.length > 0 && (
          <p className="mt-4 text-[15px] leading-relaxed text-[#4A6762]">
            {s.k === "done"
              ? (folder ? `They are in the folder "${base}".` : apple ? "Look in the Files app, under Downloads. Tap a ZIP to open it." : touch ? "Look in Files or My Files, under Downloads. Tap a ZIP to open it." : "Look in your Downloads folder. Open a ZIP to see its photos.")
              : folder
                ? (started ? "Keep this page open. If the internet drops or you stop, choose the same folder again: photos that are there already are skipped." : `Choose a folder on this computer. The photos go straight into it, in a folder called "${base}".`)
                : (started ? "Keep this page open and the screen on. Every finished ZIP is in your Downloads and stays there." : parts.length > 1 ? `They come as ${parts.length} ZIP files, one after another. Stop when you like: next time it goes on where it stopped.` : "They come as one ZIP file.")}
          </p>
        )}

        {started && folder && p && s.k !== "done" && (
          <div className="mt-5">
            <Bar share={share} />
            <p className="mt-2.5 text-[14px] font-semibold tabular-nums text-[#4A6762]">{size === "phone" ? "About " : ""}{bytesText(p.bytes)} of {bytesText(p.allBytes)}{p.now ? `, now ${p.now}` : ""}</p>
          </div>
        )}
        {!folder && (started || saved.length > 0) && photos.length > 0 && (
          <ul className={cn(CARD, "mt-5 divide-y divide-[#E8EFED] overflow-hidden")}>
            {parts.map(x => {
              const now = running && x.n === part, ok = saved.includes(x.sign) && !now;
              return (
                <li key={x.sign} className="px-4 py-3 min-h-[64px]">
                  <div className="flex items-center gap-3.5">
                    <span className={cn("w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0", ok ? "bg-[#E3F4EE] text-[#0B7F60]" : now ? "bg-[#0B7F60] text-white" : "bg-[#EEF4F2] text-[#4A6762]")}>
                      {ok ? <Check className="w-[18px] h-[18px]" strokeWidth={2.6} /> : now ? <Loader2 className="w-[18px] h-[18px] animate-spin" /> : <Download className="w-[18px] h-[18px]" />}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-[15px] font-bold">{parts.length > 1 ? `Photos, part ${x.n}` : "Photos"}</span>
                      <span className="block text-[13px] text-[#4A6762] tabular-nums">{now && p ? `${p.done} of ${p.total} photos` : `${count(x.list.length, "photo")}, ${size === "phone" ? "about " : ""}${bytesText(x.bytes)}`}</span>
                    </span>
                    {ok && again?.sign === x.sign
                      ? <button type="button" onClick={() => download(again.blob, again.name)} className="h-11 px-2 text-[13px] font-bold text-[#0B7F60]">Get it again</button>
                      : ok ? <span className="text-[13px] font-bold text-[#0B7F60]">In Downloads</span> : null}
                  </div>
                  {now && <div className="mt-2.5"><Bar share={share} /></div>}
                </li>
              );
            })}
          </ul>
        )}
        {running && note && <p role="status" className="mt-3 text-[14px] font-semibold text-[#7A4800] flex items-center gap-2"><WifiOff className="w-4 h-4 flex-shrink-0" aria-hidden="true" />{note}</p>}
        {s.k === "stuck" && <p role="alert" className="mt-4 px-4 py-3.5 rounded-[18px] bg-[#FDECEF] text-[#9C2340] text-[14px] leading-relaxed">{s.why}</p>}
        {missed.length > 0 && !running && (
          <div role="alert" className="mt-4 px-4 py-3.5 rounded-[18px] bg-[#FFF3E0] text-[#7A4800] text-[14px] leading-relaxed">
            <p>{count(missed.length, "photo")} did not come through. Get {missed.length === 1 ? "it" : "them"} from Google:</p>
            <ul className="mt-1.5 max-h-44 overflow-y-auto">{missed.map(f => <li key={f.id}><a href={downloadOf(f.id)} target="_blank" rel="noopener noreferrer" className="inline-block py-1.5 font-bold underline underline-offset-2 [overflow-wrap:anywhere]">{f.name}</a></li>)}</ul>
          </div>
        )}

        {photos.length > 0 && !running && (
          <div className="mt-5 flex flex-col gap-2">
            {s.k === "done" || (!folder && s.k === "ready" && parts.length > 0 && !left.length)
              ? <button type="button" onClick={() => { forget(); another(); }} className={cn(QUIET, "h-12")}>Save them once more</button>
              : <button type="button" onClick={go} className={cn(MAIN, "w-full")}>
                  {s.k === "ready" && !(left.length < parts.length) ? (folder ? <FolderDown className="w-5 h-5" aria-hidden="true" /> : <Download className="w-5 h-5" aria-hidden="true" />) : <Play className="w-[18px] h-[18px]" fill="currentColor" aria-hidden="true" />}
                  {s.k === "ready" ? (folder ? "Choose a folder" : left.length < parts.length ? `Go on from part ${left[0].n}` : `Start, ${size === "phone" ? "about " : ""}${bytesText(total)}`) : s.k === "stuck" && s.move ? "Choose another folder" : "Go on"}
                </button>}
          </div>
        )}

        {films.length > 0 && (
          <section className="mt-10" aria-label="Films">
            <h2 className="text-[17px] font-bold">{count(films.length, "film")}, {bytesText(films.reduce((n, f) => n + f.size, 0))}</h2>
            <p className="mt-1 mb-3 text-[14px] leading-relaxed text-[#4A6762]">Save them one by one, in full quality. Each is a normal download, so you can leave this page while it runs.</p>
            <ul className={cn(CARD, "divide-y divide-[#E8EFED] overflow-hidden")}>
              {films.map(f => {
                const ok = gone.includes(f.id);
                return (
                  <li key={f.id} className="px-3.5 py-3 flex items-center gap-3.5">
                    <Pic id={f.id} px={200} film className="w-[64px] h-[46px] rounded-[12px] flex-shrink-0" />
                    <span className="flex-1 min-w-0"><span className="block text-[15px] font-bold truncate">{f.title}</span><span className="block text-[13px] text-[#4A6762] tabular-nums truncate">{filmLine(f)}</span></span>
                    <a href={downloadOf(f.id)} target="_blank" rel="noopener noreferrer" aria-label={`${ok ? "Save again" : "Save"}: ${f.title}`}
                      onClick={() => { const v = [...gone.filter(x => x !== f.id), f.id]; setGone(v); memo.write(`sp-films:${store}`, v); }}
                      className={cn(PILL, "h-11 px-4 text-[14px]", ok ? "bg-[#E3F4EE] text-[#0B7F60]" : "bg-[#0F2E2A] hover:bg-[#1A443E] text-white")}>
                      {ok ? <Check className="w-4 h-4" aria-hidden="true" /> : <Download className="w-4 h-4" aria-hidden="true" />}{ok ? "Started" : "Save"}
                    </a>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </FullPage>
  );
}

function Bar({ share }: { share: number }) {
  return (
    <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)} className="h-2 rounded-full bg-[#DCE6E3] overflow-hidden">
      <div className="h-full rounded-full bg-[#0B7F60] origin-left transition-transform duration-300" style={{ transform: `scaleX(${share})` }} />
    </div>
  );
}
