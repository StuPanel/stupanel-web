"use client";

/**
 * Add your photos to a Face Search gallery. Two ways in:
 *  - the client's private link (?k=<key>) the studio sends to the couple;
 *  - a guest who found their photos taps "Add your photos" on their results screen (?g=1): their own browser key is used.
 * Photos go from the phone straight to the studio's Google Drive, wait for the studio's yes, and only then can
 * guests find themselves in them.
 */
import { useStudioLook } from "@/lib/use-studio-look";
import { use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Check, CheckCircle2, ImagePlus, Loader2, RotateCw, ShieldCheck, X } from "lucide-react";
import { photoId } from "@/lib/same-photo";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/v1";
const MAX_BYTES = 40 * 1024 * 1024;
const OK_NAME = /\.(jpe?g|png|heic|heif|webp)$/i;
const AT_ONCE = 3;

type Open = { backdrop?: string | null; title: string; studio: string; logoUrl: string | null; open: boolean; why: "off" | "closed" | "details" | null; sent: number; left: number; limit: number; /** false = photos join the gallery at once, the studio does not look first */ review?: boolean };
/** "sent" = every byte is on Google Drive, the gallery has not said yet that it has it. Such a photo is never sent again, only asked about. */
type Item = { id: string; file: File; url: string | null; state: "wait" | "up" | "sent" | "done" | "fail" | "skip"; pct: number; why?: string };
/** When to ask again whether the gallery has the photos that were sent. */
const PAUSES = [3_000, 6_000, 12_000, 25_000, 60_000];

export default function AddPhotos({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const key = useMemo(() => (typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("k") ?? ""), []);
  // A guest (no ?k=): the key their browser kept when they found their photos.
  const guest = useMemo(() => {
    if (typeof window === "undefined" || key) return null;
    try { return (JSON.parse(localStorage.getItem(`sp-face:${token}`) || "{}").key as string) || ""; } catch { return ""; }
  }, [key, token]);
  const isGuest = guest !== null;
  const back = useMemo(() => { if (typeof window === "undefined") return ""; const a = new URLSearchParams(window.location.search).get("a"); return `/f/${encodeURIComponent(token)}${a ? `?a=${encodeURIComponent(a)}` : ""}`; }, [token]);
  const base = `${API}/public/face/${encodeURIComponent(token)}/${isGuest ? "guest-add" : "client"}`;
  const hdr = useMemo(() => ({ "Content-Type": "application/json", ...(isGuest ? { "x-guest-key": guest ?? "" } : {}) }), [isGuest, guest]);
  const [info, setInfo] = useState<Open | null>(null);
  useStudioLook(info ? info.backdrop ?? null : undefined);
  const [bad, setBad] = useState<string | null>(null);
  /** The page could not ask (no internet, a busy server): the link itself may be fine. */
  const [lost, setLost] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const running = useRef(0);
  /** Photos being sent or sent from this page, by content → the item. */
  const onWay = useRef(new Map<string, string>());
  const queue = useRef<Item[]>([]);
  const seq = useRef(0);
  /** Questions about "how many may I still add" are numbered: an answer to an older one never replaces a newer one. */
  const asked = useRef(0), told = useRef(0);
  const count = useCallback((n: number, c: { sent?: unknown; left?: unknown; limit?: unknown }) => {
    if (n < told.current || typeof c.left !== "number") return;
    told.current = n;
    setInfo(i => (i ? { ...i, left: c.left as number, sent: typeof c.sent === "number" ? c.sent : i.sent, limit: typeof c.limit === "number" ? c.limit : i.limit } : i));
  }, []);

  const load = useCallback(async () => {
    const n = ++asked.current; setLost(false);
    try {
      const r = isGuest ? await fetch(base, { headers: hdr }) : await fetch(`${base}?k=${encodeURIComponent(key)}`);
      const d = await r.json().catch(() => null);
      if (!r.ok && d?.code === "NO_SELFIE") { setBad("Find your photos first, then you can add yours."); return; }
      if (r.status === 429 || r.status >= 500 || (r.ok && typeof d?.left !== "number")) { setLost(true); return; }
      if (!r.ok) { setBad(d?.message || "This link is not working. Please ask the studio for a new one."); return; }
      told.current = n; setInfo(d as Open);
    } catch { setLost(true); }
  }, [base, key, isGuest, hdr]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);

  const patch = (id: string, p: Partial<Item>) => setItems(list => list.map(i => (i.id === id ? { ...i, ...p } : i)));

  // ─── Does the gallery have them? ───────────────────────────────────────────
  /** Sent and not confirmed yet: item → its content id ("" when this browser can't make one). */
  const open = useRef(new Map<string, string>());
  /** The numbers are asked for, also when no photo waits. */
  const numbers = useRef(false);
  const asking = useRef(false), more = useRef(false), tries = useRef(0), timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [check, setCheck] = useState<"ok" | "asking" | "late">("ok");
  /** Asks the gallery which photos it has, and how many may still come. Nothing is uploaded here, so asking again costs nothing. */
  const ask = useCallback(async function again(): Promise<void> {
    clearTimeout(timer.current);
    if (asking.current) { more.current = true; return; }
    asking.current = true; more.current = false; numbers.current = true;
    const mine = new Map([...open.current].slice(0, 300)), ids = [...mine.values()].filter(Boolean), n = ++asked.current;
    if (mine.size) setCheck(c => (c === "late" ? c : "asking"));
    const d = await fetch(`${base}/done`, { method: "POST", headers: hdr, body: JSON.stringify({ key: key || undefined, ...(ids.length ? { uploadIds: ids } : {}) }) }).then(x => (x.ok ? x.json() : null)).catch(() => null) as { sent?: number; left?: number; limit?: number; unread?: boolean; arrived?: string[] } | null;
    asking.current = false;
    if (d && typeof d.left === "number") { count(n, d); numbers.current = false; }
    const sure = new Set<string>();
    if (d && typeof d.left === "number" && !d.unread) for (const [item, k] of mine) if (!k || !d.arrived || d.arrived.includes(k)) sure.add(item);
    for (const x of sure) open.current.delete(x);
    if (sure.size) { tries.current = 0; setItems(l => l.map(i => (sure.has(i.id) ? { ...i, state: "done" } : i))); }
    if (more.current || (sure.size && open.current.size)) { void again(); return; }
    if (!open.current.size) setCheck("ok");
    if (!open.current.size && !numbers.current) { tries.current = 0; return; }
    const pause = PAUSES[tries.current++];
    if (pause) timer.current = setTimeout(() => void again(), pause); else if (open.current.size) setCheck("late");
  }, [base, hdr, key, count]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const askNow = () => { tries.current = 0; setCheck("asking"); void ask(); };

  async function sendOne(it: Item): Promise<void> {
    patch(it.id, { state: "up", pct: 0, why: undefined });
    // What is in the photo says if it is the same one, never its name, size or date.
    const uploadId = await photoId(it.file);
    const other = uploadId ? onWay.current.get(uploadId) : undefined;
    if (other && other !== it.id) { patch(it.id, { state: "skip", why: "The same photo, chosen twice" }); return; }
    if (uploadId) onWay.current.set(uploadId, it.id);
    const free = () => { if (uploadId && onWay.current.get(uploadId) === it.id) onWay.current.delete(uploadId); };
    try {
      let s: Response, d: { code?: string; message?: string; uploadUrl?: string } = {};
      for (let i = 0; ; i++) {
        s = await fetch(`${base}/session`, { method: "POST", headers: hdr, body: JSON.stringify({ key: key || undefined, fileName: it.file.name, mimeType: it.file.type || "image/jpeg", size: it.file.size, uploadId }) });
        d = await s.json().catch(() => ({}));
        // Too many questions in a minute (many photos that were sent before): wait a little.
        if (s.status !== 429 || i === 3) break;
        await new Promise(ok => setTimeout(ok, 4_000 * (i + 1)));
      }
      if (!s.ok) {
        // The studio's Drive has this very photo from this sender: it is not sent again, and the numbers are asked anew.
        if (d.code === "ALREADY_SENT") { patch(it.id, { state: "done", pct: 100, why: undefined }); void ask(); return; }
        free();
        if (d.code === "CLIENT_LIMIT") { count(++asked.current, { left: 0 }); patch(it.id, { state: "skip", why: "No room for more photos" }); void ask(); return; }
        patch(it.id, { state: "fail", why: s.status === 429 ? "Too fast. Tap Try again in a moment." : (d.message || "Could not start. Try again.") });
        return;
      }
      await new Promise<void>((resolve, reject) => {
        const x = new XMLHttpRequest();
        x.open("PUT", d.uploadUrl!);
        x.setRequestHeader("Content-Type", it.file.type || "image/jpeg");
        x.upload.onprogress = e => { if (e.lengthComputable) patch(it.id, { pct: Math.min(99, Math.round((e.loaded / e.total) * 100)) }); };
        x.onload = () => (x.status >= 200 && x.status < 300 ? resolve() : reject(new Error(String(x.status))));
        x.onerror = () => reject(new Error("network")); x.ontimeout = () => reject(new Error("timeout"));
        x.timeout = 10 * 60_000;
        x.send(it.file);
      });
      open.current.set(it.id, uploadId ?? ""); tries.current = 0;
      patch(it.id, { state: "sent", pct: 100 });
      void ask();
    } catch {
      free();
      patch(it.id, { state: "fail", why: navigator.onLine ? "Did not finish. Tap Try again." : "No internet. Tap Try again when you are back online." });
    }
  }

  /** A few photos go at once; when one ends, the next one starts. */
  function pump() {
    while (running.current < AT_ONCE && queue.current.length) {
      const it = queue.current.shift()!;
      running.current += 1;
      void sendOne(it).finally(() => { running.current -= 1; pump(); });
    }
  }

  function choose(list: FileList | null) {
    if (!list?.length || !info) return;
    const picked = Array.from(list);
    // Cleared at once, so choosing the same photos again is noticed.
    if (input.current) input.current.value = "";
    setNote(null);
    // Some of these may be there already (only their content tells), so as many more as were sent before may be tried.
    let room = info.left + info.sent - items.filter(i => i.state === "wait" || i.state === "up").length;
    let over = 0;
    const add: Item[] = [];
    for (const f of picked) {
      const base: Item = { id: `p${seq.current++}`, file: f, url: null, state: "wait", pct: 0 };
      if (!OK_NAME.test(f.name) && !f.type.startsWith("image/")) add.push({ ...base, state: "skip", why: "Not a photo" });
      else if (f.size > MAX_BYTES) add.push({ ...base, state: "skip", why: "Too big (40 MB at most)" });
      else if (f.size === 0) add.push({ ...base, state: "skip", why: "Empty file" });
      else if (room <= 0) { over++; }
      else { room--; add.push({ ...base, url: f.type.startsWith("image/") && !/hei[cf]/i.test(f.type) ? URL.createObjectURL(f) : null }); }
    }
    if (over) setNote(`${over} left out: you can add up to ${info.limit.toLocaleString("en")} photos here.`);
    if (!add.length) return;
    setItems(l => [...l, ...add]);
    queue.current.push(...add.filter(a => a.state === "wait"));
    pump();
  }

  const retry = (it: Item) => { queue.current.push(it); patch(it.id, { state: "wait", why: undefined }); pump(); };
  const retryAll = () => { const f = items.filter(i => i.state === "fail"); f.forEach(i => patch(i.id, { state: "wait", why: undefined })); queue.current.push(...f); pump(); };
  const drop = (it: Item) => { if (it.url) URL.revokeObjectURL(it.url); setItems(l => l.filter(i => i.id !== it.id)); };

  const going = items.filter(i => i.state === "wait" || i.state === "up").length;
  const sent = items.filter(i => i.state === "sent").length;
  const done = items.filter(i => i.state === "done").length + sent;
  const failed = items.filter(i => i.state === "fail").length;
  const total = items.filter(i => i.state !== "skip").length;

  // Leaving while photos are still going would lose them: ask first.
  useEffect(() => {
    if (!going) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [going]);

  const again = "mt-5 inline-flex h-12 px-6 rounded-full bg-[#7D5CEF] text-white text-[15px] font-bold items-center gap-2";
  const shell = (children: React.ReactNode) => (
    <main className="min-h-dvh text-[#17151F] sp-shell" style={{ background: "radial-gradient(60% 40% at 10% 0%,color-mix(in srgb, var(--sp-glow-a, rgba(245,165,50,.48)) 62%, transparent),transparent 70%),radial-gradient(55% 40% at 100% 100%,color-mix(in srgb, var(--sp-glow-b, rgba(232,92,120,.40)) 55%, transparent),transparent 72%),var(--sp-base, #FAF4EB)", fontFamily: '"Plus Jakarta Sans",system-ui,sans-serif' }}>
      <div className="mx-auto w-full max-w-[560px] px-4 pt-6 pb-[calc(28px+env(safe-area-inset-bottom))]">{children}</div>
    </main>
  );

  if (bad) return shell(
    <div className="pt-24 text-center">
      <AlertCircle className="w-10 h-10 mx-auto text-[#A82743]" aria-hidden />
      <h1 className="text-[22px] font-extrabold mt-4">{isGuest ? "Not yet" : "This link is not working"}</h1>
      <p className="text-[15px] text-[#4A4658] mt-2 leading-relaxed">{bad}</p>
      {isGuest && <a href={back} className="mt-5 inline-flex h-12 px-6 rounded-full bg-[#7D5CEF] text-white text-[15px] font-bold items-center">Find my photos</a>}
    </div>,
  );
  if (!info && lost) return shell(
    <div className="pt-24 text-center" role="alert">
      <AlertCircle className="w-10 h-10 mx-auto text-[#8A5A00]" aria-hidden />
      <h1 className="text-[22px] font-extrabold mt-4">This page did not load</h1>
      <p className="text-[15px] text-[#4A4658] mt-2 leading-relaxed">Check your internet and try again.</p>
      <button type="button" onClick={() => void load()} className={again}><RotateCw className="w-4 h-4" aria-hidden />Try again</button>
    </div>,
  );
  if (!info) return shell(<div className="pt-32 flex justify-center" role="status" aria-label="Loading"><Loader2 className="w-7 h-7 animate-spin text-[#7D5CEF]" /></div>);

  const head = (
    <header className="flex items-center gap-3">
      {info.logoUrl
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={info.logoUrl} alt="" className="w-11 h-11 rounded-full object-cover bg-white" />
        : <span aria-hidden className="w-11 h-11 rounded-full bg-[#17151F] text-white flex items-center justify-center text-[17px] font-bold">{info.studio.slice(0, 1).toUpperCase()}</span>}
      <div className="min-w-0">
        <p className="text-[13px] font-semibold text-[#6B6680] truncate">{info.studio}</p>
        <p className="text-[15px] font-bold truncate">{info.title}</p>
      </div>
    </header>
  );

  if (!info.open) return shell(
    <>
      {head}
      <div className="mt-16 text-center">
        <AlertCircle className="w-10 h-10 mx-auto text-[#8A5A00]" aria-hidden />
        <h1 className="text-[22px] font-extrabold mt-4">{info.why === "closed" ? "This gallery is closed" : info.why === "details" ? "One step first" : "Adding photos is turned off"}</h1>
        <p className="text-[15px] text-[#4A4658] mt-2 leading-relaxed">{info.why === "details" ? "Leave your number or email on your photos page, then you can add yours." : `Please ask ${info.studio} to open it again.`}</p>
        {isGuest && <a href={back} className="mt-5 inline-flex h-12 px-6 rounded-full bg-[#7D5CEF] text-white text-[15px] font-bold items-center">Back to my photos</a>}
      </div>
    </>,
  );

  const full = info.left <= 0 && going === 0;
  return shell(
    <>
      {head}
      <h1 className="text-[28px] leading-[1.15] font-extrabold tracking-[-0.02em] mt-7">Add your photos</h1>
      <p className="text-[15.5px] text-[#4A4658] leading-relaxed mt-2">{isGuest
        ? `Took photos at this event? Add them here. ${info.review === false ? "They join the gallery right away, so everyone in them can find them too." : `${info.studio} looks at them first; after that, everyone in them can find them too.`}`
        : `Photos from your own phone can join this gallery. ${info.review === false ? "They are added right away, so your guests can find themselves in them too." : `${info.studio} looks at them first; after that, your guests can find themselves in them too.`}`}</p>

      <input ref={input} type="file" accept="image/*,.heic,.heif" multiple className="sr-only" id="pick" onChange={e => choose(e.target.files)} />
      {full ? (
        <div className="mt-6 rounded-[22px] bg-white/80 p-5 text-center shadow-[0_10px_30px_-14px_rgba(40,28,96,.25)]">
          <CheckCircle2 className="w-9 h-9 mx-auto text-[#1F8A5B]" aria-hidden />
          <p className="text-[17px] font-bold mt-2">{info.sent >= info.limit ? `You have sent all ${info.limit.toLocaleString("en")} photos you can add here` : "This gallery is not taking more photos right now"}</p>
          <p className="text-[14px] text-[#4A4658] mt-1">To add more, ask {info.studio}.</p>
        </div>
      ) : (
        <label htmlFor="pick" className="mt-6 flex items-center justify-center gap-2.5 h-[60px] w-full rounded-[20px] bg-[#7D5CEF] text-white text-[18px] font-bold cursor-pointer active:scale-[.98] transition-transform shadow-[inset_0_1px_0_rgba(255,255,255,.3),0_14px_30px_-8px_rgba(125,92,239,.7)] focus-within:ring-4 focus-within:ring-[#7D5CEF]/40">
          <ImagePlus className="w-5 h-5" aria-hidden />{items.length ? "Choose more photos" : "Choose photos"}
        </label>
      )}
      <p className="text-[13.5px] text-[#6B6680] text-center mt-2.5" aria-live="polite">
        {info.sent > 0 ? `${info.sent.toLocaleString("en")} sent so far. ` : ""}{info.left > 0 ? `You can add ${info.left.toLocaleString("en")} more.` : ""}
      </p>
      {note && <p role="status" className="mt-3 rounded-[14px] bg-[#FFF3DC] text-[#6B4700] text-[13.5px] px-4 py-2.5">{note}</p>}

      {items.length > 0 && (
        <section className="mt-6" aria-label="Your photos">
          <div className="rounded-[22px] bg-white/85 p-4 shadow-[0_10px_30px_-14px_rgba(40,28,96,.25)]">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[15.5px] font-bold" aria-live="polite">
                {going > 0 ? `Sending… ${done} of ${total}` : failed > 0 ? `${done} sent, ${failed} did not finish` : `All ${done} sent`}
              </p>
              {going === 0 && failed === 0 && !sent && done > 0 && <Check className="w-5 h-5 text-[#1F8A5B]" aria-hidden />}
              {going === 0 && failed > 0 && <button type="button" onClick={retryAll} className="h-10 px-4 rounded-full bg-[#17151F] text-white text-[13.5px] font-semibold inline-flex items-center gap-1.5"><RotateCw className="w-4 h-4" />Try again</button>}
            </div>
            <div className="mt-3 h-2 rounded-full bg-[#ECE8F4] overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={Math.max(1, total)} aria-valuenow={done} aria-label="Photos sent">
              <div className="h-full rounded-full bg-[#7D5CEF] transition-[width] duration-500" style={{ width: `${total ? Math.round((done / total) * 100) : 0}%` }} />
            </div>
            {going > 0 && <p className="text-[13px] text-[#6B6680] mt-2.5">Keep this page open until it says all sent.</p>}
            {going === 0 && sent > 0 && (
              <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2" role="status">
                <p className="flex-1 basis-[200px] text-[13.5px] text-[#4A4658]">{check === "late" ? `${sent === 1 ? "1 photo is" : `${sent.toLocaleString("en")} photos are`} sent and safe, but the gallery has not confirmed ${sent === 1 ? "it" : "them"} yet. You don’t need to send ${sent === 1 ? "it" : "them"} again.` : `Sent. Waiting for the gallery to confirm ${sent === 1 ? "the last one" : `${sent.toLocaleString("en")} of them`}…`}</p>
                {check === "late" && <button type="button" onClick={askNow} className="h-10 px-4 rounded-full bg-[#F1EFF6] text-[#17151F] text-[13.5px] font-semibold inline-flex items-center gap-1.5"><RotateCw className="w-4 h-4" aria-hidden />Check again</button>}
              </div>
            )}
            {going === 0 && failed === 0 && !sent && done > 0 && <p className="text-[13.5px] text-[#4A4658] mt-2.5">{info.review === false ? "Thank you. They are being added to the gallery now." : `Thank you. ${info.studio} will check them and add them to the gallery.`}</p>}
          </div>

          <ul className="grid grid-cols-3 sm:grid-cols-4 gap-2 mt-3">
            {items.map(it => (
              <li key={it.id} className="relative aspect-square rounded-[14px] overflow-hidden bg-[#E9E3D8]">
                {it.url
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={it.url} alt="" className="w-full h-full object-cover" />
                  : it.state !== "skip" && <span className="absolute inset-0 flex items-center justify-center px-1.5 text-center text-[11px] text-[#6B6680] break-all">{it.file.name}</span>}
                {it.state === "up" && <span className="absolute inset-x-0 bottom-0 h-1.5 bg-black/25"><span className="block h-full bg-white transition-[width] duration-200" style={{ width: `${it.pct}%` }} /></span>}
                {(it.state === "wait" || it.state === "up") && <span className="absolute inset-0 bg-black/25 flex items-center justify-center"><Loader2 className="w-5 h-5 text-white animate-spin" aria-label="Sending" /></span>}
                {it.state === "sent" && <span className="absolute right-1.5 top-1.5 w-6 h-6 rounded-full bg-white/95 text-[#176B47] flex items-center justify-center shadow"><Loader2 className="w-3.5 h-3.5 animate-spin" aria-label="Sent, being confirmed" /></span>}
                {it.state === "done" && <span className="absolute right-1.5 top-1.5 w-6 h-6 rounded-full bg-[#1F8A5B] text-white flex items-center justify-center shadow"><Check className="w-3.5 h-3.5" aria-label="Sent" /></span>}
                {it.state === "fail" && (
                  <button type="button" onClick={() => retry(it)} className="absolute inset-0 bg-[#A82743]/75 text-white flex flex-col items-center justify-center gap-1 text-[12px] font-semibold px-1 text-center">
                    <RotateCw className="w-5 h-5" aria-hidden />Try again<span className="sr-only">: {it.why}</span>
                  </button>
                )}
                {it.state === "skip" && (
                  <span className="absolute inset-0 bg-[#17151F]/70 text-white flex flex-col items-center justify-center gap-1 text-[11.5px] font-semibold px-1.5 text-center">
                    {it.why}
                    <span className="font-normal text-white/75 truncate max-w-full">{it.file.name}</span>
                    <button type="button" onClick={() => drop(it)} aria-label={`Remove ${it.file.name}`} className="mt-0.5 w-8 h-8 rounded-full bg-white/20 flex items-center justify-center"><X className="w-4 h-4" /></button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {isGuest && <a href={back} onClick={e => { if (going && !window.confirm("Photos are still sending. Leave anyway?")) e.preventDefault(); }} className="mt-6 flex items-center justify-center h-12 rounded-full bg-white/80 text-[#4B32B8] text-[15px] font-bold">Back to my photos</a>}
      <p className="flex items-start gap-2 text-[13px] text-[#6B6680] leading-relaxed mt-7">
        <ShieldCheck className="w-4 h-4 flex-shrink-0 mt-0.5" aria-hidden />
        Your photos go only to {info.studio}. JPG, PNG, HEIC or WebP, up to 40 MB each.
      </p>
    </>,
  );
}
