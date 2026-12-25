"use client";
import { emailFix } from "@/lib/email-fix";
import { type CoverFocus } from "@/lib/cover-focus";

/**
 * AI Face Search — the guest page behind the QR. Landing → (code) → selfie scan → searching → your photos.
 * The selfie is made small here and sent once; the server keeps only its face data. The guest's key stays
 * in this browser, so coming back shows the photos again (and any new ones) without another selfie.
 */
import { StudioLogo } from "@/components/studio-logo";
import { ClientWelcome } from "@/components/public/client-welcome";
import { AlbumOpening } from "@/components/public/album-opening";
import { useCoverFirst } from "@/lib/cover-first";
import { LinkFailed } from "@/components/public/link-failed";
import { use, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { API_URL as API } from "@/lib/api";
import { PhotoViewer } from "@/components/photo-viewer";
import { aborted, getPhoto, mb, pause } from "./download";
import { faceCoverUrls, faceFileFromGoogle, facePhotoUrl, topButtonHref, topButtonLabel, type Cover, type FacePhoto } from "@/lib/face";
import { FACE_HINT, loadFaceCheck, type FaceState } from "@/lib/face-check";
import { N, P, T } from "./i18n";
import { useStudioLook } from "@/lib/use-studio-look";
import "./guest.css";
import { MailScreen, MarkOver, OnePhoto, WaScreen, type PreviewMark } from "./preview-parts";
import { browserLink, inAppBrowser, leaveInAppBrowser } from "@/lib/open-in-browser";

type Ask = "hide" | "optional" | "required";
/** What the details form asks for: each field off (hide), optional or required; oneOf = with WhatsApp and Email both optional, one of the two is needed. */
type Rules = { name: Ask; phone: Ask; email: Ask; oneOf: boolean };
type DownloadSize = "original" | "medium" | "small";
type BookWhen = "end" | "results" | "downloaded" | "afterFollow";
type FollowWhen = "off" | "before" | "results" | "open" | "download" | "downloaded";
type Open = { /** Only in the settings' phone: the watermark drawn over sample photos */ mark?: PreviewMark | null; /** the studio's own button beside its name */ topButton?: { url: string; label?: string } | null; /** the studio's backdrop */ backdrop?: string | null; /** When the Book us card shows, and whether it is asked again / kept at the end */ bookWhen?: BookWhen; bookAgain?: boolean; bookKeepCard?: boolean; /** "Book us" card after the photos, and the review link */ bookButton?: boolean; bookWhatsApp?: string; bookText?: string; reviewUrl?: string; /** The file guests save (see the studio's settings) */ downloadSize?: DownloadSize; /** When the follow card shows, and its rules (see the studio's settings) */ followWhen?: FollowWhen; followSkip?: boolean; followAgain?: boolean; followTitle?: string; followText?: string; shareButton?: boolean; shareCaption?: string; /** Which share link this is: the guests' link, the all-photos link (no selfie needed) or the VIP link (no details asked) */ link?: "guest" | "full" | "vip"; /** Set when the cover carries the watermark: its version */ watermark?: string | null; askPhone?: Ask; askEmail?: Ask; askName?: Ask; contactOne?: boolean; title: string; status: "draft" | "published" | "closed"; eventDate: string | null; studio: { name: string; logoUrl: string | null }; cover: Cover; /** How the cover sits in its frame (the studio's "Adjust") */ coverFocus?: CoverFocus | null; needsPin: boolean; /** The gallery has a second code that opens every photo */ hasFullCode?: boolean; welcome: string; downloads: boolean; ready: boolean; register?: "off" | "optional" | "required"; follow?: { site: "facebook" | "instagram"; url: string }[] };
type Result = { key: string; registered: boolean; /** This guest is never asked who they are */ noDetails?: boolean; /** false = came by the all-photos link and took no selfie */ selfie?: boolean; /** Set when the gallery has a watermark: its version, part of every photo link */ watermark?: string | null; /** Photos are held back until the guest gives their details */ needsRegister?: boolean; /** The photos are not out yet: the guest is on the list and will be told */ waiting?: boolean; count?: number; photos: FacePhoto[]; /** Near misses: "these might be you too" (the guest says yes) */ maybe?: FacePhoto[]; /** How many photos were looked through */ searched?: number; more: FacePhoto[]; moreKind: "all" | "highlights"; downloads: boolean; /** Many at once: Download all and Choose */ downloadAll?: boolean };
type List = "mine" | "more" | "maybe";
/** Near misses the guest said "Yes, it's me" to, on this phone. */
function readYes(store: string) {
  try { return new Set<string>(JSON.parse(localStorage.getItem(`${store}:yes`) || "[]")); } catch { return new Set<string>(); }
}
type Step = "load" | "bad" | "offline" | "land" | "pin" | "selfie" | "search" | "register" | "wait" | "follow" | "results";

const initials = (s: string) => s.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase()).join("") || "S";
const longDate = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : "");

/** A simple face mesh (same on every face): brow, eyes, nose, mouth, jaw. */
const PTS: [number, number][] = [[124, 96], [70, 132], [178, 132], [96, 150], [152, 150], [124, 140], [124, 186], [100, 190], [148, 190], [88, 226], [160, 226], [124, 222], [124, 244], [104, 268], [144, 268], [124, 290], [58, 190], [190, 190]];
const LINES: [number, number][] = [[0, 1], [0, 2], [0, 5], [1, 3], [2, 4], [3, 5], [4, 5], [3, 7], [4, 8], [5, 6], [6, 7], [6, 8], [1, 16], [2, 17], [7, 9], [8, 10], [6, 11], [9, 11], [10, 11], [11, 12], [9, 13], [10, 14], [12, 13], [12, 14], [13, 15], [14, 15], [16, 9], [17, 10], [16, 3], [17, 4]];
function Mesh({ now }: { now?: boolean }) {
  return (
    <svg className={`gf-mesh${now ? " gf-mesh-now" : ""}`} viewBox="0 0 248 332" preserveAspectRatio="none" aria-hidden="true">
      {LINES.map(([a, b], i) => <line key={i} pathLength={1} style={{ ["--i" as string]: i }} x1={PTS[a][0]} y1={PTS[a][1]} x2={PTS[b][0]} y2={PTS[b][1]} />)}
      {PTS.map(([x, y], i) => <circle key={i} style={{ ["--i" as string]: i }} cx={x} cy={y} r={3} />)}
    </svg>
  );
}
const Ic = ({ d, size = 20, w = 2.2 }: { d: React.ReactNode; size?: number; w?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
);
const DL = <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />;
const BACK = <path d="M15 5l-7 7 7 7" />;

async function shrink(src: CanvasImageSource, w: number, h: number, max = 1280) {
  const s = Math.min(1, max / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.round(w * s); c.height = Math.round(h * s);
  c.getContext("2d")!.drawImage(src, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.86);
}

/** Where the guest's link goes: shown on "You are on the list" (kept in this browser). */
type SentTo = { email?: string; phone?: string };

const neverChanges = () => () => undefined;

export default function GuestFacePage({ params }: { params: Promise<{ token: string }> }) {
  // ?preview=host: the studio's Settings shows this page in a phone frame and sends what to show.
  // (?preview=1 is the real guest page as a guest sees it, with nothing counted — the "Guest preview" button.)
  const preview = useSyncExternalStore(neverChanges, () => new URLSearchParams(window.location.search).get("preview") === "host" && window.parent !== window, () => false);
  return preview ? <PreviewHost /> : <GuestLive params={params} />;
}

type PreviewData = { open: Open; screen: "land" | "pin" | "register" | "wait" | "results" | "photo" | "mail" | "wa" | "follow" | "book" | "top"; photos: FacePhoto[]; more?: FacePhoto[]; moreKind?: "all" | "highlights"; downloadAll?: boolean; /** Guests may add photos */ add?: boolean; /** Guests are emailed */ mail?: boolean; /** The WhatsApp message */ message?: string };

/** The guest page as the studio's settings make it, with sample answers. Nothing is sent anywhere. */
function PreviewHost() {
  const [d, setD] = useState<PreviewData | null>(null);
  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.data?.type !== "sp-face-preview") return;
      setD(e.data.data as PreviewData);
    };
    window.addEventListener("message", on);
    window.parent.postMessage({ type: "sp-face-preview-ready" }, window.location.origin);
    return () => window.removeEventListener("message", on);
  }, []);
  if (!d) return <Shell><div className="gf-step" style={{ alignItems: "center", justifyContent: "center" }}><span className="gf-dots" role="status" aria-label="Loading"><i style={{ background: "var(--tx-7D5CEF, #7D5CEF)" }} /><i style={{ background: "var(--tx-7D5CEF, #7D5CEF)" }} /><i style={{ background: "var(--tx-7D5CEF, #7D5CEF)" }} /></span></div></Shell>;
  const g = d.open;
  const n = d.photos.length;
  const early = g.status === "draft";
  const rules: Rules = { name: g.askName ?? "required", phone: g.askPhone ?? "optional", email: g.askEmail ?? "optional", oneOf: g.contactOne ?? true };
  const res: Result = { key: "", registered: false, needsRegister: g.register === "required", waiting: early, count: n, photos: d.photos, more: d.more ?? [], moreKind: d.moreKind ?? "highlights", downloads: g.downloads, downloadAll: d.downloadAll !== false };
  const seen = { ...res, waiting: false, needsRegister: false };
  const noForm = !g.register || g.register === "off";
  return (
    <Shell>
      {d.screen === "land" && <Landing g={g} base="" note="" onStart={() => undefined} onCode={() => undefined} />}
      {d.screen === "pin" && (g.needsPin
        ? <div inert style={{ display: "contents" }}><Pin base="" link="" value="" note="" onChange={() => undefined} onBack={() => undefined} onDone={() => undefined} /></div>
        : <Said title={T("No code is asked")} text={T("Anyone with the guests' link can take a selfie.")} />)}
      {d.screen === "photo" && <OnePhoto photo={d.photos[0]} mark={g.mark} download={g.downloads} share={g.shareButton !== false} />}
      {d.screen === "mail" && <MailScreen on={!!d.mail} studio={g.studio.name} title={g.title} photo={d.photos[0]} />}
      {d.screen === "wa" && <WaScreen text={d.message ?? ""} studio={g.studio.name} title={g.title} />}
      {d.screen === "register" && (noForm
        ? <Said title={T("No details are asked")} text={T("Guests go straight to their photos after the selfie.")} />
        : <Register key={JSON.stringify(rules) + g.register} base="" dry res={res} rules={rules} studio={g.studio.name} selfie="" must={g.register === "required" || early} onDone={() => undefined} onSkip={() => undefined} />)}
      {d.screen === "wait" && (noForm ? <Said title={T("No details are asked")} text={T("Guests cannot sign up before the photos are out.")} /> : <Waiting studio={g.studio.name} title={g.title} selfie="" sentTo={rules.email !== "hide" ? { email: "name@example.com" } : { phone: "01XXXXXXXXX" }} onRetake={() => undefined} />)}
      {(d.screen === "results" || d.screen === "follow" || d.screen === "top") && <div inert style={{ display: "contents" }}><Results g={g} res={seen} addSample={d.add} selfie="" base="" onOpen={() => undefined} onRetake={() => undefined} /></div>}
      {d.screen === "book" && (g.bookButton || g.reviewUrl
        ? <><div inert style={{ display: "contents" }}><Results g={g} res={{ ...seen, more: [], photos: d.photos.slice(0, 2), count: Math.min(2, n) }} selfie="" base="" onOpen={() => undefined} onRetake={() => undefined} /></div>
          {(g.bookWhen ?? "end") !== "end" && <div inert style={{ display: "contents" }}><BookSheet key={JSON.stringify([g.bookWhen, g.bookText, g.bookWhatsApp, g.reviewUrl])} g={g} onDone={() => undefined} onClose={() => undefined} /></div>}</>
        : <div className="gf-step" style={{ alignItems: "center", justifyContent: "center", padding: 28, textAlign: "center" }}><b style={{ fontSize: 17 }}>{T("Add a WhatsApp number or a review link to show this card.")}</b></div>)}
      {d.screen === "follow" && (g.follow?.length
        ? <div inert style={{ display: "contents" }}>{(g.followWhen === "before" ? <div style={{ position: "absolute", inset: 0, zIndex: 5, background: "var(--base)" }}><Follow g={g} count={n || 12} onFollowed={() => undefined} onSkip={() => undefined} /></div>
          : <FollowSheet key={JSON.stringify([g.followTitle, g.followText, g.followSkip, g.followWhen, g.follow])} g={g} gate={g.followWhen === "download" ? () => undefined : undefined} onFollowed={() => undefined} onSkip={() => undefined} onClose={() => undefined} />)}</div>
        : <div className="gf-sheet-wrap"><div className="gf-sheet" style={{ textAlign: "center" }}><b style={{ fontSize: 17 }}>{g.followWhen === "off" ? T("The follow card is off. Guests are not asked to follow.") : T("Add your Instagram or Facebook page to ask guests to follow.")}</b></div></div>)}
    </Shell>
  );
}

/** The settings' phone, when a screen has nothing to show. */
const Said = ({ title, text }: { title: string; text: string }) => (
  <div className="gf-step" style={{ alignItems: "center", justifyContent: "center", padding: 28, textAlign: "center", gap: 10 }}><h1 style={{ fontSize: 22, fontWeight: 800 }}>{title}</h1><p style={{ color: "var(--tx-4A4658, #4A4658)", fontSize: 15 }}>{text}</p></div>
);

function GuestLive({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const base = `${API}/public/face/${encodeURIComponent(token)}`;
  const store = `sp-face:${token}`;
  const [g, setG] = useState<Open | null>(null);
  useStudioLook(g ? g.backdrop ?? null : undefined);
  const [step, setStep] = useState<Step>("load");
  /** Goes up with "Try again" when the page could not be reached. */
  const [tries, setTries] = useState(0);
  /** Nothing has been shown yet: the dark opening stays until the first screen is known (and its cover is in) */
  const [opened, setOpened] = useState(false);
  if (!opened && step !== "load") setOpened(true);
  const pics = g ? faceCoverUrls(g, base) : null;
  const [stage] = useCoverFirst(pics?.small, pics?.big);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [pin, setPin] = useState("");
  const [selfie, setSelfie] = useState("");
  const [res, setRes] = useState<Result | null>(null);
  const [count, setCount] = useState(0);
  const [view, setView] = useState<{ list: List; i: number } | null>(null);
  /** Seconds the last search took (shown once, after a new selfie). */
  const [took, setTook] = useState<number | null>(null);
  const [sentTo, setSentTo] = useState<SentTo>({});
  // Taps that help the studio grow are counted against this guest.
  useEffect(() => {
    const key = res?.key;
    // The studio's preview (?preview=1) counts nothing.
    if (new URLSearchParams(window.location.search).get("preview") === "1") { track = () => undefined; return; }
    track = (kind, site) => { fetch(`${base}/event`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, ...(site ? { site } : {}), ...(key ? { key } : {}) }), keepalive: true }).catch(() => undefined); };
  }, [base, res?.key]);
  /** The follow card on screen; `gate` = a download waiting for the answer. */
  const [ask, setAsk] = useState<null | { gate?: () => void }>(null);
  const visitStart = useRef(Date.now());
  /** The Book us card sliding up; it waits while the follow card is on screen. */
  const [bookAsk, setBookAsk] = useState(false);
  const bookNow = useRef(false);
  const bookWaits = useRef(false);
  const followOpen = useRef(false);
  const askedNow = useRef(false);

  /** The secret of the share link the guest came by (all photos / VIP); "" = the guests' link. */
  const via = useRef("");
  const [linkKey, setLinkKey] = useState("");
  // A gallery with a watermark: every photo is asked from StuPanel (with the watermark), not from Google Drive.
  /** The gallery's download size (known once the page opened). */
  const size = useRef<DownloadSize>("original");
  const stamp = useCallback((o: Result): Result => {
    const tag = (p: FacePhoto) => ({
      ...p,
      ...(o.watermark ? { wm: `${base}/photo/${p.id}/{size}.jpg?v=${o.watermark}` } : {}),
      // Straight from Google, so any number of guests can save at once: the camera's own file, or Google's smaller one.
      ...(!o.watermark && p.driveFileId ? { direct: faceFileFromGoogle(p.driveFileId, size.current) } : {}),
      bytes: size.current === "original" && !o.watermark ? p.bytes : undefined,
      // StuPanel's own link: watermarked photos (made once and kept there), and the second way for the others.
      file: `${base}/file/${p.id}.jpg?s=${size.current}${o.watermark ? `&v=${o.watermark}` : ""}`,
    });
    // Photos the guest said "Yes, it's me" to on this phone stay with their own photos.
    const yes = readYes(store);
    const maybe = (o.maybe ?? []).map(tag);
    return { ...o, photos: [...o.photos.map(tag), ...maybe.filter(p => yes.has(p.id))], maybe: maybe.filter(p => !yes.has(p.id)), more: o.more.map(tag) };
  }, [base, store]);

  /** Photos of the guest that came in after the page opened, and when it last looked. */
  const [fresh, setFresh] = useState(0);
  const resNow = useRef<Result | null>(null);
  useEffect(() => { resNow.current = res; }, [res]);
  const lastCheck = useRef(0);
  /** Looks again with the selfie already given (no new selfie). Resolves with how many new photos came; null = could not look. */
  const checkNew = useCallback(async (): Promise<number | null> => {
    const cur = resNow.current;
    if (!cur?.key) return null;
    lastCheck.current = Date.now();
    const m = await fetch(`${base}/mine${via.current ? `?a=${via.current}` : ""}`, { headers: { "x-guest-key": cur.key } }).catch(() => null);
    if (!m?.ok) return null;
    const out = stamp(await m.json());
    if (out.waiting || out.needsRegister) return 0;
    const had = new Set(cur.photos.map(x => x.id));
    const added = out.photos.filter(x => !had.has(x.id)).length;
    if (added > 0 || out.more.length !== cur.more.length || (out.maybe?.length ?? 0) !== (cur.maybe?.length ?? 0)) { warm(out); setRes(out); }
    if (added > 0) setFresh(added);
    return added;
  }, [base, stamp]);
  // The guest comes back to the page (from another app or tab): look again by itself, at most once a minute.
  useEffect(() => {
    if (step !== "results") return;
    lastCheck.current = Date.now();
    const back = () => { if (document.visibilityState === "visible" && Date.now() - lastCheck.current > 60_000 && resNow.current?.selfie !== false) void checkNew(); };
    document.addEventListener("visibilitychange", back); window.addEventListener("focus", back);
    return () => { document.removeEventListener("visibilitychange", back); window.removeEventListener("focus", back); };
  }, [step, checkNew]);

  /** "Yes, it's me": a near miss joins the guest's own photos (kept on this phone). */
  const itsMe = useCallback((id: string) => {
    const yes = readYes(store); yes.add(id);
    try { localStorage.setItem(`${store}:yes`, JSON.stringify([...yes].slice(-200))); } catch { /* private window */ }
    setRes(r => {
      const p = r?.maybe?.find(x => x.id === id);
      return r && p ? { ...r, photos: [...r.photos, p], maybe: r.maybe!.filter(x => x.id !== id), count: (r.count ?? r.photos.length) + 1 } : r;
    });
  }, [store]);

  // ── the all-photos link: open every photo without a selfie ──
  const openAll = useCallback(async (d: Open, code?: string) => {
    let saved: { key?: string; selfie?: string } = {};
    try { saved = JSON.parse(localStorage.getItem(store) || "{}"); } catch { /* private window */ }
    const r = await fetch(`${base}/all`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ link: via.current, ...(saved.key ? { key: saved.key } : {}), ...(code ? { pin: code } : {}) }) }).catch(() => null);
    const o = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok) {
      if (o?.code === "WRONG_PIN") { setPin(""); setNote(code ? T("That code is not right. Please check it and try again.") : ""); setG(v => (v ? { ...v, needsPin: true } : v)); setStep("pin"); return true; }
      setNote(r?.status === 429 ? T("Too many tries. Please wait a minute and try again.") : (Array.isArray(o?.message) ? o.message[0] : o?.message) || T("Something went wrong. Please check your internet and try again."));
      return false;
    }
    const out = stamp(o as Result);
    warm(out);
    try { localStorage.setItem(store, JSON.stringify({ ...saved, key: out.key })); } catch { /* private window */ }
    setSelfie(saved.selfie || ""); setRes(out);
    let followed = false; try { followed = localStorage.getItem(`${store}:followed`) === "1"; } catch { /* private window */ }
    setStep(out.needsRegister ? "register" : d.followWhen === "before" && d.follow?.length && (out.count ?? out.photos.length + out.more.length) && !followed ? "follow" : "results");
    return true;
  }, [base, store, stamp]);

  // ── open ──
  useEffect(() => {
    let on = true;
    (async () => {
      // Opened inside an app's browser (imo, Messenger…) on Android: go to Chrome once, where the camera and downloads work.
      // (Not in the studio's preview, and not again after coming back or when Chrome is missing: ext=1.)
      leaveInAppBrowser();
      const a = new URLSearchParams(window.location.search).get("a") || "";
      via.current = /^[\w-]{6,40}$/.test(a) ? a : "";
      const r = await fetch(via.current ? `${base}?a=${via.current}` : base).catch(() => null);
      if (!on) return;
      setLinkKey(via.current);
      // No internet or a busy server is not a dead link: the guest tries again.
      if (!r || r.status === 429 || r.status >= 500) return setStep("offline");
      if (!r.ok) { setErr(T("This link is not working. Please ask the studio for a new one.")); return setStep("bad"); }
      const d: Open = await r.json();
      // The studio's preview: the first screen as guests will see it (also before Publish), never the studio's own saved search.
      const preview = new URLSearchParams(window.location.search).get("preview") === "1";
      if (preview && d.status === "draft") d.status = "published";
      size.current = d.downloadSize ?? "original";
      setG(d);
      // Came back in the same browser: show the photos again without a selfie.
      let saved: { key?: string; selfie?: string; sentTo?: SentTo } = {};
      if (!preview) try { saved = JSON.parse(localStorage.getItem(store) || "{}"); } catch { /* private window */ }
      if (saved.sentTo) setSentTo(saved.sentTo);
      // The guest's own link (sent by email or WhatsApp) carries their key: keep it, and take it out of the address bar.
      const own = new URLSearchParams(window.location.search).get("k");
      if (own && /^[\w-]{16,64}$/.test(own)) {
        if (own !== saved.key) saved = { key: own };
        try { localStorage.setItem(store, JSON.stringify(saved)); } catch { /* private window */ }
        window.history.replaceState(null, "", window.location.pathname + (via.current ? `?a=${via.current}` : ""));
      }
      // The all-photos link: every photo at once, no selfie (a code or a closed gallery goes by the first screen).
      if (d.link === "full" && d.status === "published" && !d.needsPin) { if (on && !(await openAll(d))) setStep("land"); return; }
      if (saved.key && d.status !== "closed") {
        // The link this visit came by decides what it may see (all-photos link: every photo; guests' link: own photos).
        const m = await fetch(`${base}/mine${via.current ? `?a=${via.current}` : ""}`, { headers: { "x-guest-key": saved.key } }).catch(() => null);
        if (on && (!m || m.status === 429 || m.status >= 500)) return setStep("offline");
        if (on && m?.ok) { const out = stamp(await m.json()); warm(out); setSelfie(saved.selfie || ""); setRes(out);
          if (out.waiting) return setStep(out.registered ? "wait" : "register");
          let followed = false; try { followed = localStorage.getItem(`${store}:followed`) === "1"; } catch { /* private window */ }
          return setStep(out.needsRegister ? "register" : d.followWhen === "before" && d.follow?.length && (out.count ?? out.photos.length) && !followed ? "follow" : "results"); }
      }
      if (on) setStep("land");
    })();
    return () => { on = false; };
  }, [base, store, stamp, openAll, tries]);

  // ── search ──
  const search = useCallback(async (image: string, code?: string) => {
    const usePin = code ?? pin;
    setSelfie(image); setStep("search"); setCount(0); setNote(""); setTook(null);
    let key: string | undefined;
    try { key = JSON.parse(localStorage.getItem(store) || "{}").key; } catch { /* private window */ }
    const started = Date.now();
    const r = await fetch(`${base}/search`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ image: image.split(",")[1], ...(key ? { key } : {}), ...(usePin ? { pin: usePin } : {}), ...(via.current ? { link: via.current } : {}) }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    const secs = (Date.now() - started) / 1000;
    if (!r?.ok) {
      const codeErr = d?.code;
      // The gallery got a code after this page was opened (or the code changed): ask for it without calling it wrong,
      // and keep the selfie, so the guest does not have to take it again.
      if (codeErr === "WRONG_PIN") { setPin(""); setNote(usePin ? T("That code is not right. Please check it and try again.") : ""); setG(v => (v ? { ...v, needsPin: true } : v)); return setStep("pin"); }
      setNote(r?.status === 429 ? T("Too many tries. Please wait a minute and try again.") : (Array.isArray(d?.message) ? d.message[0] : d?.message) || T("Something went wrong. Please check your internet and try again."));
      return setStep(r?.status === 403 ? "land" : "selfie");
    }
    const out = stamp(d as Result);
    warm(out);
    try { localStorage.setItem(store, JSON.stringify({ key: out.key, selfie: await thumbOfSelfie(image) })); } catch { /* private window */ }
    // The photos are not out yet: the selfie is kept, and the guest says where to send them.
    if (out.waiting) { await new Promise(ok => setTimeout(ok, Math.max(0, 1200 - (Date.now() - started)))); setRes(out); return setStep(out.registered ? "wait" : "register"); }
    // Let the search screen be seen for a moment, then count up to the number found.
    await new Promise(ok => setTimeout(ok, Math.max(0, 1400 - (Date.now() - started))));
    const n = out.count ?? out.photos.length;
    for (let i = 1; i <= n; i++) { setCount(i); await new Promise(ok => setTimeout(ok, Math.max(40, Math.min(160, 1400 / n)))); }
    await new Promise(ok => setTimeout(ok, n ? 500 : 200));
    setRes(out); setTook(secs);
    // The studio asks for a name and number: before the photos (required), or as a step the guest can skip (optional).
    const follow = g?.followWhen === "before" && !!g?.follow?.length && n > 0 && (() => { try { return localStorage.getItem(`${store}:followed`) !== "1"; } catch { return true; } })();
    setStep(n > 0 && !out.registered && !out.noDetails && (out.needsRegister || g?.register === "optional") ? "register" : follow ? "follow" : "results");
  }, [base, store, pin, g?.register, g?.follow, stamp]);

  // After the guest gave their details: photos that were held back are fetched now.
  const registered = useCallback(async (to?: SentTo) => {
    if (!res) return;
    if (to) {
      setSentTo(to);
      try { localStorage.setItem(store, JSON.stringify({ ...JSON.parse(localStorage.getItem(store) || "{}"), sentTo: to })); } catch { /* private window */ }
    }
    if (res.waiting) { setRes({ ...res, registered: true }); return setStep("wait"); }
    if (res.needsRegister) {
      const m = await fetch(`${base}/mine${via.current ? `?a=${via.current}` : ""}`, { headers: { "x-guest-key": res.key } }).catch(() => null);
      if (m?.ok) setRes(stamp(await m.json())); else setRes({ ...res, registered: true });
    } else setRes({ ...res, registered: true });
    const follow = g?.followWhen === "before" && !!g?.follow?.length && (() => { try { return localStorage.getItem(`${store}:followed`) !== "1"; } catch { return true; } })();
    setStep(follow ? "follow" : "results");
  }, [base, res, g?.follow, store, stamp]);

  // The follow step is shown once per browser, and only when there are photos to open.
  const wantsFollow = (out: Result) => {
    if (!g?.follow?.length || g.followWhen !== "before" || !(out.count ?? out.photos.length + out.more.length)) return false;
    try { return localStorage.getItem(`${store}:followed`) !== "1"; } catch { return true; }
  };
  const afterDetails = (out: Result) => setStep(wantsFollow(out) ? "follow" : "results");

  /** Should the follow card show now? Not after a page was opened; after "Not now" only on a later visit (if the studio wants that). */
  const wantsCard = () => {
    if (!g?.follow?.length || !g.followWhen || g.followWhen === "off" || askedNow.current) return false;
    try {
      if (localStorage.getItem(`${store}:followed`) === "1") return false;
      const skipped = Number(localStorage.getItem(`${store}:followSkip`) || 0);
      if (skipped && (g.followAgain === false || skipped > visitStart.current)) return false;
    } catch { /* private window: ask once per visit */ }
    return true;
  };
  /** A moment in the guest's visit: shows the card when it is the studio's chosen one. `then` runs after (a download waits). */
  const moment = (m: FollowWhen, then?: () => void) => {
    const here = g?.followWhen === m && wantsCard();
    // The follow card first: a Book us card due at the same moment waits until it is closed.
    if (here) followOpen.current = true;
    if (m === "results" || m === "downloaded") bookMoment(m);
    if (!here) {
      then?.();
      // The follow card's moment came but it was not needed (followed before, skipped): "after the follow card" is now.
      if (g?.followWhen === m) bookMoment("afterFollow");
      return;
    }
    askedNow.current = true; followOpen.current = true;
    setAsk({ gate: then });
  };

  /** Should the Book us card slide up now? Once per visit; after "Not now" only on a later visit if the studio wants; never after booking. */
  const wantsBook = () => {
    if (!g || !g.bookWhen || g.bookWhen === "end" || bookNow.current || (!(g.bookButton && g.bookWhatsApp) && !g.reviewUrl)) return false;
    try {
      if (localStorage.getItem(`${store}:booked`) === "1") return false;
      const skipped = Number(localStorage.getItem(`${store}:bookSkip`) || 0);
      if (skipped && (!g.bookAgain || skipped > visitStart.current)) return false;
    } catch { /* private window: once per visit */ }
    return true;
  };
  function bookMoment(m: BookWhen) {
    if (g?.bookWhen !== m || !wantsBook()) return;
    bookNow.current = true;
    if (followOpen.current) { bookWaits.current = true; return; }
    setTimeout(() => setBookAsk(true), m === "afterFollow" ? 450 : 0);
  }
  const followClosed = () => {
    setAsk(null); followOpen.current = false;
    if (bookWaits.current) { bookWaits.current = false; setTimeout(() => setBookAsk(true), 450); }
    bookMoment("afterFollow");
  };
  const followed = () => { try { localStorage.setItem(`${store}:followed`, "1"); } catch { /* private window */ } };
  const skipped = () => { try { localStorage.setItem(`${store}:followSkip`, String(Date.now())); } catch { /* private window */ } };

  // "When the photos appear": a moment after the photos are on screen.
  const nPhotos = res ? (res.count ?? res.photos.length) + res.more.length : 0;
  useEffect(() => {
    if (step !== "results" || !nPhotos) return;
    const t = setTimeout(() => {
      moment("results");
      // No follow card at a later moment (off, before the photos, or no pages): "after the follow card" is now.
      if (!g?.follow?.length || g.followWhen === "off" || g.followWhen === "before") bookMoment("afterFollow");
    }, 1600);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, nPhotos]);

  if (step === "bad") return <LinkFailed kind="face" token={token}><Shell><div className="gf-step" style={{ alignItems: "center", justifyContent: "center", padding: 28, textAlign: "center", gap: 10 }}><h1 style={{ fontSize: 24, fontWeight: 800 }}>{T("Photos not found")}</h1><p style={{ color: "var(--tx-4A4658, #4A4658)", fontSize: 16 }}>{err}</p></div></Shell></LinkFailed>;
  if (step === "offline") return (
    <Shell><div className="gf-step" role="alert" style={{ alignItems: "center", justifyContent: "center", padding: 28, textAlign: "center", gap: 10 }}>
      <h1 style={{ fontSize: 24, fontWeight: 800 }}>{T("Could not open the photos")}</h1>
      <p style={{ color: "var(--tx-4A4658, #4A4658)", fontSize: 16 }}>{T("Check your internet, then try again.")}</p>
      <button type="button" className="gf-cta" style={{ marginTop: 14, maxWidth: 260 }} onClick={() => { setStep("load"); setTries(n => n + 1); }}>{T("Try again")}</button>
    </div></Shell>
  );
  if (!opened || !g || (step === "land" && stage === "wait")) return <AlbumOpening solid text={T("Opening your photos")} pic={pics?.small || undefined} />;
  if (step === "load") return <Shell><div className="gf-step" style={{ alignItems: "center", justifyContent: "center" }}><span className="gf-dots" role="status" aria-label="Loading"><i style={{ background: "var(--tx-7D5CEF, #7D5CEF)" }} /><i style={{ background: "var(--tx-7D5CEF, #7D5CEF)" }} /><i style={{ background: "var(--tx-7D5CEF, #7D5CEF)" }} /></span></div></Shell>;

  const all = g.link === "full";
  const start = () => {
    setNote("");
    if (g.needsPin && pin.length !== 4) return setStep("pin");
    if (all) { setStep("load"); void openAll(g, pin).then(ok => { if (!ok) setStep("land"); }); } else setStep("selfie");
  };

  return (
    <Shell>
      {step === "land" && <Landing g={g} base={base} note={note} onStart={start} onCode={() => { setNote(""); setPin(""); setStep("pin"); }} />}
      {step === "pin" && <Pin base={base} link={linkKey} value={pin} note={note} onChange={v => { setPin(v); if (note) setNote(""); }} onBack={() => setStep("land")}
        // A selfie taken before the code was asked for is used straight away.
        onDone={code => { setNote(""); if (selfie) void search(selfie, code); else if (all) void openAll(g, code).then(ok => { if (!ok) setStep("land"); }); else setStep("selfie"); }} />}
      {step === "selfie" && <Selfie title={g.title} note={note} onBack={() => setStep("land")} onShot={search} />}
      {step === "search" && <Searching selfie={selfie} count={count} />}
      {step === "register" && res && (
        <Register base={base} res={res} rules={{ name: g.askName ?? "required", phone: g.askPhone ?? "optional", email: g.askEmail ?? "optional", oneOf: g.contactOne ?? true }} studio={g.studio.name} selfie={selfie} must={!!res.needsRegister || !!res.waiting} onDone={registered} onSkip={() => afterDetails(res)} />
      )}
      {step === "wait" && <Waiting studio={g.studio.name} title={g.title} selfie={selfie} sentTo={sentTo} onRetake={() => { setNote(""); setStep("selfie"); }} />}
      {step === "follow" && res && g.follow && (
        <Follow g={g} count={res.count ?? res.photos.length} onTapped={followed}
          onFollowed={() => { followed(); setStep("results"); }} onSkip={() => { skipped(); askedNow.current = true; setStep("results"); }} />
      )}
      {step === "results" && res && (
        <Results g={g} res={res} selfie={selfie} took={took} fresh={fresh} onCheck={res.selfie === false ? undefined : checkNew} onItsMe={itsMe} onOpen={(list, i) => { setView({ list, i }); setTimeout(() => moment("open"), 700); }} onRetake={() => { setNote(""); setStep("selfie"); }} base={base}
          gate={then => moment("download", then)} onDownloaded={() => setTimeout(() => moment("downloaded"), 900)} />
      )}
      {view && res && (() => {
        const list = view.list === "mine" ? res.photos : view.list === "maybe" ? res.maybe ?? [] : res.more;
        const p = list[view.i];
        if (!p) return null;
        const unsure = view.list === "maybe";
        return (
          <PhotoViewer count={list.length} index={view.i} onIndex={i => setView({ list: view.list, i })} onClose={() => setView(null)}
            src={facePhotoUrl(p, 1600)} srcAt={i => facePhotoUrl(list[i], 1600)} thumbAt={i => facePhotoUrl(list[i], 480)} zoomAt={i => facePhotoUrl(list[i], 2560)}
            title={unsure ? T("Is this you?") : g.title} sub={T("{a} of {b}", { a: N(view.i + 1), b: N(list.length) })}
            footer={unsure || res.downloads || g.shareButton !== false ? (
              <div style={{ display: "flex", gap: 10, justifyContent: "center", alignItems: "center", flexWrap: "wrap" }}>
                {unsure && <button type="button" className="gf-yes-big" onClick={() => {
                  itsMe(p.id);
                  // The photo moved to the guest's own photos: show the next one that might be them, or close.
                  const left = list.length - 1;
                  if (!left) setView(null); else setView({ list: "maybe", i: Math.min(view.i, left - 1) });
                }}><Ic size={18} w={2.8} d={<path d="M5 12.5l4.5 4.5L19 7.5" />} />{T("Yes, it's me")}</button>}
                {res.downloads && <SaveOne key={p.id} sheet={phoneSave()} photo={p} gate={run => moment("download", run)} onSaved={() => { counted(base, res.key, 1); setTimeout(() => moment("downloaded"), 900); }} />}
                {g.shareButton !== false && <ShareButton photo={p} caption={captionFor(g)} />}
              </div>
            ) : undefined} />
        );
      })()}
      {ask && g.follow && <FollowSheet g={g} gate={ask.gate} onFollowed={followed} onSkip={skipped} onClose={followClosed} />}
      {bookAsk && <BookSheet g={g} onDone={booked => { try { localStorage.setItem(booked ? `${store}:booked` : `${store}:bookSkip`, booked ? "1" : String(Date.now())); } catch { /* private window */ } }} onClose={() => setBookAsk(false)} />}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  // The hidden mark turns the studio theme's colours on for this page (see postcss-sp-theme.cjs).
  return <div className="gf-page"><span className="sp-shell hidden" aria-hidden="true" /><div className="gf gf-live"><div className="gf-scene" aria-hidden="true" />{children}</div></div>;
}

async function thumbOfSelfie(dataUrl: string) {
  const img = new Image();
  await new Promise<void>(ok => { img.onload = () => ok(); img.onerror = () => ok(); img.src = dataUrl; });
  return img.naturalWidth ? shrink(img, img.naturalWidth, img.naturalHeight, 160) : "";
}
/** Counts a follow / share / book / review tap for the studio (once per guest on the server). Set by the live page. */
let track: (kind: "follow" | "share" | "book" | "review" | "top", site?: "instagram" | "facebook") => void = () => undefined;

/** Start loading the first pictures of the grid at once (during the count-up), so they are there when the grid shows. */
function warm(out: Result) {
  if (typeof window === "undefined") return;
  for (const p of [...(out.photos ?? []), ...(out.more ?? [])].slice(0, 24)) { const i = new Image(); i.referrerPolicy = "no-referrer"; i.decoding = "async"; i.src = facePhotoUrl(p, 480); }
}
/** iPhone and iPad: photos are saved through the share sheet ("Save Image"); a file download lands in Files there. */
const isApple = () => typeof navigator !== "undefined" && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
/** Save through the share sheet: iPhone and iPad only. Android's share sheet has no "Save", so Android downloads the file. */
const phoneSave = () => typeof window !== "undefined" && isApple() && !!navigator.canShare?.({ files: [new File([""], "x.jpg", { type: "image/jpeg" })] });
/** A phone or tablet (touch screen): files are fetched here and saved, instead of Drive's own download page. */
const touch = () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
/** Save a file to Downloads from this page (Android, computers): one tap, no new tab. */
function saveFile(f: File) {
  const url = URL.createObjectURL(f); const a = document.createElement("a");
  a.href = url; a.download = f.name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function counted(base: string, key: string, n: number) {
  fetch(`${base}/downloaded`, { method: "POST", headers: { "Content-Type": "application/json", "x-guest-key": key }, body: JSON.stringify({ count: n }), keepalive: true }).catch(() => undefined);
}

// ─── Landing ──────────────────────────────────────────────────────────────────

function Landing({ g, base, note, onStart, onCode }: { g: Open; base: string; note: string; onStart: () => void; onCode: () => void }) {
  // A gallery with a watermark: the cover comes from StuPanel with the watermark on it.
  // A cover the studio uploaded (its own picture) is used as it is.
  const cover = faceCoverUrls(g, base);
  const live = g.status === "published" && g.ready;
  // Before the photos are out: a guest can leave a selfie and a number, and is told when they are ready.
  const early = g.status === "draft" && g.ready && !!g.register && g.register !== "off";
  const open = live || early;
  const all = g.link === "full";
  const title = live && all ? T("All the photos from the event") : live ? T("Find your photos in seconds") : early ? T("Get your photos as soon as they are ready") : g.status === "closed" ? T("This gallery is closed") : T("The photos are on their way");
  const body = live ? (g.welcome || (all ? T("Open every photo. You can also take a selfie to find the ones you are in.") : T("Take one selfie. We show you every photo you are in.")))
    : early ? T("Take one selfie now and say where to send them. {studio} sends your photos to you when they are ready.", { studio: g.studio.name })
    : g.status === "closed" ? T("Please ask {studio} if you still need your photos.", { studio: g.studio.name }) : T("{studio} is still adding the photos. Please scan again a little later.", { studio: g.studio.name });
  // The same welcome as the album and music links (Faisal 8-DEC-2026): the cover as album prints on a dark screen.
  // The "Find my photos" button, the code link and the line about the selfie stay as they were.
  return (
    <ClientWelcome fixed studio={g.studio.name} logo={g.studio.logoUrl} pic={cover.big} picSmall={cover.small} focus={g.coverFocus}
      art={<span aria-hidden="true" style={{ width: 132, height: 132, borderRadius: 40, background: "rgba(255,255,255,.08)", boxShadow: "inset 0 0 0 1px rgba(255,255,255,.18)", display: "flex", alignItems: "center", justifyContent: "center" }}><Ic size={64} d={<><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" /><circle cx="12" cy="10.5" r="3" /><path d="M7.5 17c1-2 2.600-3 4.500-3s3.500 1 4.500 3" /></>} /></span>}
      label={g.eventDate ? longDate(g.eventDate) : undefined} title={g.title} chips={[]}
      hello={<><b className="font-bold">{title}{/[.!?]$/.test(title) ? "" : "."}</b> {body}{note && <span role="alert" style={{ display: "block", marginTop: 8, fontSize: 14, fontWeight: 700, color: "#FFB4C0" }}>{note}</span>}</>}
      cta={(
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {open && (
            <button type="button" className="gf-cta gf-pulse" onClick={onStart}>
              <Ic size={22} d={<><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" /><circle cx="12" cy="10.5" r="3" /><path d="M7.5 17c1-2 2.600-3 4.500-3s3.500 1 4.500 3" /></>} />
              {early ? T("Send me my photos") : all ? T("See all photos") : T("Find my photos")}
            </button>
          )}
          {/* The couple and family may have a code that opens every photo; other guests just start */}
          {live && !g.needsPin && g.hasFullCode && (
            <button type="button" onClick={onCode} style={{ height: 44, border: 0, background: "transparent", fontSize: 14, fontWeight: 700, color: "rgba(255,255,255,.82)" }}>{T("I have a code for all photos")}</button>
          )}
          {open && <p style={{ fontSize: 12, lineHeight: 1.45, color: "rgba(255,255,255,.6)", textAlign: "center", paddingTop: 6 }}>{T("Your selfie is used only to find your photos. The picture itself is not kept.")}</p>}
        </div>
      )} />
  );
}

// ─── Code ─────────────────────────────────────────────────────────────────────

function Pin({ base, link, value, note, onChange, onBack, onDone }: { base: string; link: string; value: string; note: string; onChange: (v: string) => void; onBack: () => void; onDone: (code: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<"" | "checking" | "ok">("");
  const [wrong, setWrong] = useState("");
  useEffect(() => { input.current?.focus(); }, []);

  // The fourth digit is checked by itself: no button to press.
  async function check(code: string) {
    setState("checking"); setWrong("");
    const r = await fetch(`${base}/pin`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pin: code, ...(link ? { link } : {}) }) }).catch(() => null);
    if (r?.ok) { setState("ok"); await new Promise(ok => setTimeout(ok, 350)); return onDone(code); }
    setState("");
    setWrong(r?.status === 429 ? T("Too many tries. Please wait a minute and try again.") : r?.status === 403 ? T("That code is not right. Please check it and try again.") : T("Could not check the code. Please check your internet and try again."));
    onChange("");
    setTimeout(() => input.current?.focus(), 30);
  }
  const message = wrong || note;

  return (
    <div className="gf-step gf-long" style={{ padding: "16px 22px 26px" }}>
      <button type="button" aria-label="Back" onClick={onBack} style={{ width: 46, height: 46, borderRadius: 16, border: 0, background: "#fff", display: "flex", alignItems: "center", justifyContent: "center" }}><Ic d={BACK} w={2.4} /></button>
      <div className="gf-rise" style={{ marginTop: 40, display: "flex", flexDirection: "column", gap: 8, textAlign: "center" }}>
        <h1 style={{ fontSize: 28, fontWeight: 800, letterSpacing: "-.03em" }}>{T("Enter the code")}</h1>
        <p style={{ fontSize: 15, color: "var(--tx-4A4658, #4A4658)" }}>{T("The 4-digit code from the studio or the couple.")}</p>
      </div>
      <label htmlFor="gf-pin" style={{ position: "absolute", left: -9999 }}>4-digit code</label>
      <div className={`gf-otp${state === "ok" ? " ok" : ""}`} style={{ marginTop: 30, position: "relative", opacity: state === "checking" ? .6 : 1 }} onClick={() => input.current?.focus()}>
        {[0, 1, 2, 3].map(i => <span key={i} className={value[i] ? "f" : ""}>{value[i] ?? ""}</span>)}
        <input id="gf-pin" ref={input} value={value} inputMode="numeric" autoComplete="one-time-code" maxLength={4} readOnly={state !== ""}
          aria-invalid={!!message} aria-describedby="gf-pin-msg"
          onChange={e => { const v = e.target.value.replace(/\D/g, "").slice(0, 4); if (wrong) setWrong(""); onChange(v); if (v.length === 4) void check(v); }}
          style={{ position: "absolute", inset: 0, opacity: 0, width: "100%", height: "100%", fontSize: 16 }} />
      </div>
      <p id="gf-pin-msg" role={message ? "alert" : "status"} style={{ marginTop: 14, minHeight: 22, textAlign: "center", fontSize: 14, fontWeight: 600, color: message ? "#C2304F" : state === "ok" ? "#1F8A5B" : "var(--tx-6B6680, #6B6680)" }}>
        {message || (state === "checking" ? T("Checking…") : state === "ok" ? T("Code is right") : T("It is checked as soon as you type the fourth number."))}
      </p>
    </div>
  );
}

// ─── Name and number ─────────────────────────────────────────────────────────

function Register({ base, res, rules, studio, selfie, must, onDone, onSkip, dry }: { base: string; res: Result; rules: Rules; studio: string; selfie: string; must: boolean; onDone: (to?: SentTo) => void; onSkip: () => void; /** Preview: check the form, send nothing */ dry?: boolean }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [mail, setMail] = useState("");
  /** Errors next to each field, and one for the form (one-of-two, server). */
  const [errs, setErrs] = useState<{ name?: string; phone?: string; mail?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);
  /** A likely typo in the email ("gmial.com"): offered once, the guest picks. */
  const [fix, setFix] = useState("");
  const [fixSeen, setFixSeen] = useState("");
  const n = res.count ?? res.photos.length;
  const waiting = !!res.waiting;
  /** Came by the all-photos link without a selfie: there is no "photos of you" number to show. */
  const noSelfie = res.selfie === false;
  const { name: nameAsk, phone: phoneAsk, email: mailAsk } = rules;
  /** WhatsApp and Email both optional, and one of the two is needed. */
  const oneOf = rules.oneOf && phoneAsk === "optional" && mailAsk === "optional";
  const opt = (a: Ask, contact = false) => (a === "optional" && !(contact && oneOf) ? ` ${T("(optional)")}` : "");

  async function send() {
    const digits = phone.replace(/[^\d+]/g, "");
    const hasName = nameAsk !== "hide" && name.trim().length > 0;
    const hasPhone = phoneAsk !== "hide" && digits.replace(/\D/g, "").length > 0, hasMail = mailAsk !== "hide" && mail.trim().length > 0;
    const e: typeof errs = {};
    if (nameAsk === "required" && name.trim().length < 2) e.name = T("Please type your name.");
    if (hasPhone && digits.replace(/\D/g, "").length < 10) e.phone = T("Please check your WhatsApp number, like 01XXXXXXXXX.");
    else if (!hasPhone && phoneAsk === "required") e.phone = T("Please give your WhatsApp number.");
    if (hasMail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail.trim())) e.mail = T("Please check your email address.");
    // The link goes to this email, so a likely typo is shown once before sending.
    else if (hasMail && emailFix(mail) && fixSeen !== mail.trim()) { setFix(emailFix(mail)); setFixSeen(mail.trim()); e.mail = T("Please check your email address."); }
    else if (!hasMail && mailAsk === "required") e.mail = T("Please give your email address.");
    if (!e.phone && !e.mail && oneOf && !hasPhone && !hasMail) e.form = T("Please give your WhatsApp number or your email, or both.");
    if (!Object.keys(e).length && !hasName && !hasPhone && !hasMail) e.form = T("Please fill in at least one field.");
    setErrs(e);
    if (Object.keys(e).length) {
      // The first field with a problem gets the focus.
      const first = e.name ? "gf-name" : e.phone ? "gf-phone" : e.mail ? "gf-mail" : nameAsk !== "hide" ? "gf-name" : phoneAsk !== "hide" ? "gf-phone" : "gf-mail";
      document.getElementById(first)?.focus();
      return;
    }
    if (dry) return onDone();
    setBusy(true);
    // A local number (01…) is sent with Bangladesh's country code.
    const number = digits.startsWith("+") ? digits : digits.startsWith("01") ? `+88${digits}` : digits.startsWith("880") ? `+${digits}` : digits;
    const r = await fetch(`${base}/contact`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: res.key, ...(hasName ? { name: name.trim() } : {}), ...(hasPhone ? { phone: number } : {}), ...(hasMail ? { email: mail.trim() } : {}) }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r?.ok) {
      const m = Array.isArray(d?.message) ? d.message[0] : d?.message;
      return setErrs({ form: r?.status === 429 ? T("Too many tries. Please wait a minute.") : m ? T(m) : T("Could not save. Please check your internet and try again.") });
    }
    onDone({ ...(hasMail ? { email: mail.trim().toLowerCase() } : {}), ...(hasPhone ? { phone: digits } : {}) });
  }

  const field = (bad?: string): React.CSSProperties => ({ width: "100%", height: 56, borderRadius: 18, border: `2px solid ${bad ? "#E0607A" : "transparent"}`, background: "#fff", padding: "0 18px", fontSize: 17, fontWeight: 600, color: "var(--tx-17151F, #17151F)", outline: "none" });
  const label: React.CSSProperties = { display: "block", fontSize: 13, fontWeight: 700, color: "var(--tx-4A4658, #4A4658)", marginBottom: 6 };
  const errText = (id: string, m?: string) => (m ? <p id={id} role="alert" style={{ marginTop: 6, fontSize: 13.5, fontWeight: 600, color: "#C2304F" }}>{m}</p> : null);
  // Email first: with an email the photos arrive by themselves, so it is the one we ask for first.
  const emailField = mailAsk !== "hide" && (
    <div>
      <label htmlFor="gf-mail" style={label}>{T("Email address")}{opt(mailAsk, true)}</label>
      <input id="gf-mail" value={mail} onChange={e => { setMail(e.target.value); setFix(""); if (errs.mail || errs.form) setErrs({ ...errs, mail: undefined, form: undefined }); }}
        onBlur={() => { const f = emailFix(mail); if (f && fixSeen !== mail.trim()) { setFix(f); setFixSeen(mail.trim()); } }}
        type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} maxLength={200} placeholder="name@example.com"
        style={field(errs.mail)} aria-invalid={!!errs.mail} aria-describedby={`gf-mail-note${errs.mail ? " gf-mail-err" : ""}`} onKeyDown={e => { if (e.key === "Enter") void send(); }} />
      {fix
        ? <button type="button" onClick={() => { setMail(fix); setFix(""); setErrs({ ...errs, mail: undefined }); }} style={{ marginTop: 8, width: "100%", minHeight: 44, padding: "8px 14px", borderRadius: 14, border: 0, background: "#FFF3E0", color: "#6B4100", fontSize: 14, textAlign: "left" }}>
            {T("Did you mean")} <b style={{ overflowWrap: "anywhere" }}>{fix}</b>? <span style={{ color: "var(--tx-4B32B8, #4B32B8)", fontWeight: 700 }}>{T("Use this")}</span>
          </button>
        : errText("gf-mail-err", errs.mail)}
      {!fix && !errs.mail && <p id="gf-mail-note" style={{ marginTop: 6, fontSize: 12.5, lineHeight: 1.45, color: "var(--tx-4B32B8, #4B32B8)", display: "flex", gap: 6 }}>
        <Ic size={15} w={2.2} d={<><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M4 7l8 6 8-6" /></>} />
        <span>{T("Your private link to your photos is sent to this email. Please check it is right.")}</span>
      </p>}
    </div>
  );
  const phoneField = phoneAsk !== "hide" && (
    <div>
      <label htmlFor="gf-phone" style={label}>{T("WhatsApp number")}{opt(phoneAsk, true)}</label>
      <input id="gf-phone" value={phone} onChange={e => { setPhone(e.target.value); if (errs.phone || errs.form) setErrs({ ...errs, phone: undefined, form: undefined }); }} inputMode="tel" autoComplete="tel" maxLength={20} placeholder="01XXXXXXXXX"
        style={field(errs.phone)} aria-invalid={!!errs.phone} aria-describedby={errs.phone ? "gf-phone-err" : undefined} onKeyDown={e => { if (e.key === "Enter") void send(); }} />
      {errText("gf-phone-err", errs.phone)}
    </div>
  );
  const contactFields = <>{emailField}{phoneField}</>;
  return (
    <div className="gf-step gf-long" style={{ padding: "26px 22px 26px" }}>
      <div className="gf-rise" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, textAlign: "center" }}>
        {selfie
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={selfie} alt="" style={{ width: 76, height: 76, borderRadius: "50%", objectFit: "cover", boxShadow: "0 0 0 4px #fff, 0 10px 24px -10px rgba(40,28,96,.5)" }} />
          : null}
        <h1 style={{ fontSize: 28, fontWeight: 800, letterSpacing: "-.03em", lineHeight: 1.15 }}>{waiting ? T("Where should we send your photos?") : noSelfie ? T("Almost there") : T("We found {photos} of you", { photos: P(n) })}</h1>
        <p style={{ fontSize: 15, color: "var(--tx-4A4658, #4A4658)", maxWidth: 320 }}>{waiting ? T("Your selfie is saved. {studio} sends your photos here when they are ready.", { studio }) : must ? T("Tell us who you are to see them.") : T("Add your details, and the studio can send you new photos too.")}</p>
      </div>
      <div style={{ marginTop: 26, display: "flex", flexDirection: "column", gap: 14 }}>
        {nameAsk !== "hide" && <div>
          <label htmlFor="gf-name" style={label}>{T("Your name")}{opt(nameAsk)}</label>
          <input id="gf-name" value={name} onChange={e => { setName(e.target.value); if (errs.name || errs.form) setErrs({ ...errs, name: undefined, form: undefined }); }} autoComplete="name" maxLength={120} placeholder={T("Full name")}
            style={field(errs.name)} aria-invalid={!!errs.name} aria-describedby={errs.name ? "gf-name-err" : undefined} onKeyDown={e => { if (e.key === "Enter" && phoneAsk === "hide" && mailAsk === "hide") void send(); }} />
          {errText("gf-name-err", errs.name)}
        </div>}
        {/* WhatsApp or Email, one is enough: the two sit together under one line that says so */}
        {oneOf ? (
          <fieldset style={{ border: 0, padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 14 }}>
            <legend style={{ fontSize: 13.5, fontWeight: 700, color: "var(--tx-4B32B8, #4B32B8)", marginBottom: 10, padding: 0 }}>{T("Email or WhatsApp: give one or both")}</legend>
            {contactFields}
          </fieldset>
        ) : contactFields}
        {errs.form
          ? <p id="gf-reg-err" role="alert" style={{ fontSize: 14, fontWeight: 600, color: "#C2304F" }}>{errs.form}</p>
          : <p id="gf-reg-help" style={{ fontSize: 13, color: "var(--tx-6B6680, #6B6680)" }}>{T("Only {studio} sees this. It is used to send you your photos.", { studio })}</p>}
      </div>
      <div style={{ marginTop: "auto", paddingTop: 22, display: "flex", flexDirection: "column", gap: 10 }}>
        <button type="button" className="gf-cta" disabled={busy} onClick={send} style={{ opacity: busy ? .6 : 1 }}>{busy ? T("Saving…") : waiting ? T("Tell me when they are ready") : noSelfie ? T("See all photos") : T(n === 1 ? "See my photo" : "See my photos")}</button>
        {!must && <button type="button" onClick={onSkip} style={{ height: 48, border: 0, background: "transparent", fontSize: 15, fontWeight: 700, color: "var(--tx-4A4658, #4A4658)" }}>{T("Not now")}</button>}
      </div>
    </div>
  );
}

// ─── On the list (the photos are not out yet) ────────────────────────────────

function Waiting({ studio, title, selfie, sentTo, onRetake }: { studio: string; title: string; selfie: string; sentTo: SentTo; onRetake: () => void }) {
  const where = sentTo.email || sentTo.phone || "";
  const by = sentTo.email ? T("by email") : sentTo.phone ? T("on WhatsApp") : "";
  return (
    <div className="gf-step gf-long" style={{ padding: "22px 22px 22px", alignItems: "center", textAlign: "center" }}>
      {/* One moment: the photo goes into the envelope, the envelope goes off, a tick lands */}
      <div className="gf-mail" aria-hidden="true">
        <svg viewBox="0 0 220 150" width="220" height="150">
          <g className="gf-mail-env">
            <rect x="50" y="62" width="120" height="78" rx="12" fill="var(--tx-7D5CEF, #7D5CEF)" />
            <g className="gf-mail-card">
              <rect x="66" y="18" width="88" height="70" rx="8" fill="#fff" stroke="var(--tx-E4DDF7, #E4DDF7)" strokeWidth="2" />
              {selfie ? <image href={selfie} x="72" y="24" width="76" height="46" preserveAspectRatio="xMidYMid slice" clipPath="inset(0 round 5px)" /> : <>
                <rect x="72" y="24" width="76" height="46" rx="5" fill="var(--tx-F3EEFF, #F3EEFF)" />
                <circle cx="94" cy="40" r="7" fill="#FFC56B" /><path d="M76 66l20-17 14 11 12-9 22 15z" fill="var(--tx-C9B8FA, #C9B8FA)" />
              </>}
            </g>
            <path d="M50 74l60 40 60-40v54a12 12 0 0 1-12 12H62a12 12 0 0 1-12-12z" fill="var(--tx-8B6CF2, #8B6CF2)" />
            <path className="gf-mail-flap" d="M50 74a12 12 0 0 1 12-12h96a12 12 0 0 1 12 12l-60 40z" fill="var(--tx-5B3FD0, #5B3FD0)" />
          </g>
          <g className="gf-mail-done">
            <circle cx="110" cy="76" r="34" fill="#1F8A5B" />
            <path d="M94 77l11 11 21-23" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </svg>
      </div>
      <h1 className="gf-mail-text" style={{ fontSize: 28, fontWeight: 800, letterSpacing: "-.03em", lineHeight: 1.15, animationDelay: "1.9s" }}>{T("You are on the list")}</h1>
      <p className="gf-mail-text" style={{ marginTop: 8, fontSize: 15.5, lineHeight: 1.5, color: "var(--tx-4A4658, #4A4658)", maxWidth: 330, animationDelay: "2.05s" }}>
        {where ? <>{T("When {studio} has your photos from {event} ready, your private link comes {by} to", { studio, event: title, by })} <b style={{ color: "var(--tx-17151F, #17151F)", overflowWrap: "anywhere" }}>{where}</b></> : T("{studio} will send you your photos from {event} when they are ready. You can close this page now.", { studio, event: title })}
      </p>
      {/* What happens next, in order */}
      <ol className="gf-steps gf-mail-text" style={{ animationDelay: "2.2s" }} aria-label={T("What happens next")}>
        <li style={{ animationDelay: "2.3s" }}><span className="gf-dot gf-dot-ok"><Ic size={13} w={3.2} d={<path d="M5 12.5l4.5 4.5L19 7.5" />} /></span><span><b>{T("Today")}</b>{T("Your selfie is saved. You are on the list.")}</span></li>
        <li style={{ animationDelay: "2.45s" }}><span className="gf-dot">2</span><span><b>{T("In a few days")}</b>{T("{studio} edits the photos and finds the ones you are in.", { studio })}</span></li>
        <li style={{ animationDelay: "2.6s" }}><span className="gf-dot">3</span><span><b>{T("Your link arrives")}</b>{sentTo.email ? T("Check your inbox, and your spam folder too.") : T("Open it to see and save your photos. No new selfie needed.")}</span></li>
      </ol>
      <div className="gf-mail-text" style={{ marginTop: "auto", width: "100%", display: "flex", flexDirection: "column", gap: 6, animationDelay: "2.8s" }}>
        <p style={{ fontSize: 13, color: "var(--tx-6B6680, #6B6680)" }}>{T("You can close this page now. Scanning the code again on this phone also shows your photos when they are ready.")}</p>
        <button type="button" onClick={onRetake} style={{ height: 46, border: 0, background: "transparent", fontSize: 15, fontWeight: 700, color: "var(--tx-4A4658, #4A4658)" }}>{T("Take the selfie again")}</button>
      </div>
    </div>
  );
}

// ─── Follow the studio ───────────────────────────────────────────────────────

type Page = { site: "facebook" | "instagram"; url: string };
const SITE = { facebook: "Facebook", instagram: "Instagram" } as const;
/** "instagram.com/pickphoto" → "pickphoto" (the name shown, and the tag in the share caption). */
const handleOf = (url: string) => {
  try {
    const first = new URL(url).pathname.split("/").filter(Boolean)[0] ?? "";
    // Share links and id links ("facebook.com/share/…", "profile.php?id=…") have no name to show.
    return /^(share|profile\.php|pages|people|p|reel|groups)$/i.test(first) ? "" : first;
  } catch { return ""; }
};
/** The words copied when a guest shares a photo. */
function captionFor(g: Open) {
  const ig = g.follow?.find(p => p.site === "instagram");
  const handle = ig ? handleOf(ig.url) : "";
  const t = (g.shareCaption || "").trim() || (handle ? "📸 Photo by @{handle}" : "📸 Photo by {studio}");
  return t.replace(/\{studio\}/gi, g.studio.name).replace(/\{event\}/gi, g.title).replace(/\{handle\}/gi, handle ? `@${handle}` : g.studio.name).replace(/@@/g, "@");
}

/** One page to follow: a big row that opens Instagram or Facebook (the app itself on a phone, through the normal link). */
function PageRow({ p, onOpened }: { p: Page; onOpened: () => void }) {
  const handle = handleOf(p.url);
  return (
    <a href={p.url} target="_blank" rel="noopener noreferrer" onClick={() => { track("follow", p.site); onOpened(); }} className={`gf-follow gf-follow-${p.site}`}>
      <span className="gf-follow-tile" aria-hidden="true">
        <Ic size={22} w={2.2} d={<><circle cx="10" cy="8" r="3.4" /><path d="M3.8 19.5c.9-3.300 3.400-5 6.200-5s5.300 1.700 6.200 5" /><path d="M18.5 8v6M15.5 11h6" /></>} />
      </span>
      <span style={{ flex: 1, minWidth: 0, textAlign: "left" }}>
        <span style={{ display: "block", fontSize: 16, fontWeight: 700, color: "var(--tx-17151F, #17151F)" }}>{T("Follow on {site}", { site: SITE[p.site] })}</span>
        {handle && <span style={{ display: "block", fontSize: 13, color: "var(--tx-6B6680, #6B6680)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.site === "instagram" ? `@${handle}` : handle}</span>}
      </span>
      <Ic d={<path d="M9 6l6 6-6 6" />} w={2.4} />
    </a>
  );
}

/** Watches for the guest coming back from the page they opened (the app or a new tab). */
function useCameBack(onBack: () => void) {
  const away = useRef(false);
  const fired = useRef(false);
  useEffect(() => {
    const back = () => { if (away.current && document.visibilityState === "visible" && !fired.current) { fired.current = true; onBack(); } };
    document.addEventListener("visibilitychange", back); window.addEventListener("focus", back);
    return () => { document.removeEventListener("visibilitychange", back); window.removeEventListener("focus", back); };
  }, [onBack]);
  return () => {
    away.current = true;
    // A page that opened in the same window, or a blocked new tab: thank them anyway after a moment.
    setTimeout(() => { if (!fired.current) { fired.current = true; onBack(); } }, 2600);
  };
}

/** Phones: how to come back from the Instagram or Facebook app. */
function BackHint() {
  if (typeof window === "undefined" || !window.matchMedia("(pointer: coarse)").matches) return null;
  return (
    <p style={{ display: "flex", gap: 8, alignItems: "flex-start", margin: "12px 4px 0", fontSize: 13, lineHeight: 1.45, color: "var(--tx-6B6680, #6B6680)" }}>
      <Ic size={16} w={2.2} d={<><path d="M9 14L4 9l5-5" /><path d="M4 9h10.5a5.500 5.500 0 0 1 0 11H11" /></>} />
      <span>{T("After following, come back here with your phone's Back button. Your photos stay open.")}</span>
    </p>
  );
}

/**
 * After the photos: the studio asks for the next booking (WhatsApp, with a ready message) and for a review.
 * Comes in softly when scrolled into view.
 */
/** What the Book us card says and offers; `onTap` = a button was used (book or review). */
function BookBody({ g, onTap }: { g: Open; onTap?: (kind: "book" | "review") => void }) {
  const book = !!(g.bookButton && g.bookWhatsApp);
  const text = (g.bookText || T("Hi {studio}, I saw my photos from {event}. I would like to book you for my event.", { studio: g.studio.name, event: g.title }))
    .replace(/\{studio\}/gi, g.studio.name).replace(/\{event\}/gi, g.title);
  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <Avatar g={g} size={48} />
        <div style={{ minWidth: 0 }}>
          <h2 id="gf-book-t" style={{ fontSize: 18, fontWeight: 800, letterSpacing: "-.01em", lineHeight: 1.25 }}>{book ? T("Planning an event?") : T("Loved your photos?")}</h2>
          <p style={{ fontSize: 14, lineHeight: 1.45, color: "var(--tx-4A4658, #4A4658)" }}>{book ? T("{studio} can photograph your day too.", { studio: g.studio.name }) : T("Tell others about {studio}.", { studio: g.studio.name })}</p>
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 14 }}>
        {book && <a className="gf-book-wa" href={`https://wa.me/${g.bookWhatsApp}?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" onClick={() => { track("book"); onTap?.("book"); }}>
          <Ic size={20} w={2.2} d={<><path d="M20 11.5a8 8 0 0 1-11.800 7.050L4 20l1.500-4.100A8 8 0 1 1 20 11.500z" /><path d="M9 9.500c.300 1.800 1.700 3.300 3.500 3.800" /></>} />
          {T("Book on WhatsApp")}
        </a>}
        {g.reviewUrl && <a className="gf-book-review" href={g.reviewUrl} target="_blank" rel="noopener noreferrer" onClick={() => { track("review"); onTap?.("review"); }}>
          <Ic size={18} w={2.2} d={<path d="M12 3.500l2.600 5.300 5.800.800-4.200 4.100 1 5.800L12 16.800 6.800 19.500l1-5.800L3.600 9.600l5.800-.800z" />} />
          {T("Leave a review")}
        </a>}
      </div>
    </>
  );
}

/** The Book us card in the list, after the photos: rises in when scrolled to, fades away when scrolled back up. */
function BookCard({ g }: { g: Open }) {
  const ref = useRef<HTMLElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") { el.classList.add("gf-book-in"); return; }
    // In view: it rises in; scrolled back up: it fades away, and comes again next time.
    const o = new IntersectionObserver(e => setSeen(!!e[0]?.isIntersecting), { threshold: 0.3 });
    o.observe(el); return () => o.disconnect();
  }, []);
  if (!(g.bookButton && g.bookWhatsApp) && !g.reviewUrl) return null;
  return (
    <section ref={ref} className={`gf-book${seen ? " gf-book-in" : ""}`} aria-label={T("Book {studio}", { studio: g.studio.name })}>
      <BookBody g={g} />
    </section>
  );
}

/** The Book us card sliding up at the moment the studio chose; "Not now" always closes it. */
function BookSheet({ g, onDone, onClose }: { g: Open; onDone: (booked: boolean) => void; onClose: () => void }) {
  const [out, setOut] = useState(false);
  const close = useCallback(() => { setOut(true); setTimeout(onClose, 240); }, [onClose]);
  const skip = useCallback(() => { onDone(false); close(); }, [onDone, close]);
  useEffect(() => { const t = setTimeout(() => (document.querySelector(".gf-sheet") as HTMLElement | null)?.focus({ preventScroll: true }), 420); return () => clearTimeout(t); }, []);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") skip(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [skip]);
  return (
    <div className={`gf-sheet-wrap${out ? " gf-sheet-out" : ""}`} onClick={e => { if (e.target === e.currentTarget) skip(); }}>
      <div className="gf-sheet" role="dialog" aria-modal="true" aria-labelledby="gf-book-t" tabIndex={-1} style={{ outline: "none" }}>
        <span className="gf-sheet-grip" aria-hidden="true" />
        <BookBody g={g} onTap={kind => { onDone(kind === "book"); close(); }} />
        <button type="button" onClick={skip} className="gf-sheet-skip" style={{ width: "100%", marginTop: 6 }}>{T("Not now")}</button>
      </div>
    </div>
  );
}

function Avatar({ g, size = 64 }: { g: Open; size?: number }) {
  return g.studio.logoUrl
    // eslint-disable-next-line @next/next/no-img-element
    ? <StudioLogo url={g.studio.logoUrl} name={g.studio.name} size={size} tone="onDark" className="gf-ava" />
    : <span className="gf-ava" style={{ width: size, height: size, fontSize: size * 0.32 }}>{initials(g.studio.name)}</span>;
}

/** The tick after following: a ring draws, a check follows. */
const Thanks = ({ studio }: { studio: string }) => (
  <div className="gf-thanks" role="status">
    <svg viewBox="0 0 64 64" width="72" height="72" aria-hidden="true">
      <circle className="gf-thanks-ring" cx="32" cy="32" r="28" fill="none" stroke="#1F8A5B" strokeWidth="5" pathLength={1} />
      <path className="gf-thanks-tick" d="M20 33l8 8 16-17" fill="none" stroke="#1F8A5B" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" pathLength={1} />
    </svg>
    <b style={{ fontSize: 20 }}>{T("Thank you!")}</b>
    <span style={{ fontSize: 14, color: "var(--tx-4A4658, #4A4658)" }}>{T("You will see new work from {studio}.", { studio })}</span>
  </div>
);

/**
 * The follow card: slides up over the photos at the moment the studio chose. Once per guest.
 * With `gate` (a download waiting), the card ends with the download; without, it closes by itself after the thanks.
 */
function FollowSheet({ g, gate, onFollowed, onSkip, onClose }: { g: Open; gate?: () => void; onFollowed: () => void; onSkip: () => void; onClose: () => void }) {
  const [state, setState] = useState<"ask" | "thanks">("ask");
  const [out, setOut] = useState(false);
  const must = !!gate && g.followSkip === false;
  const close = useCallback(() => { setOut(true); setTimeout(onClose, 240); }, [onClose]);
  const back = useCallback(() => {
    onFollowed(); setState("thanks");
    if (!gate) setTimeout(close, 1700);
  }, [gate, onFollowed, close]);
  const cameBack = useCameBack(back);
  // Saved the moment a page is opened: if the phone reloads this page while the guest is away, the card does not come back.
  const opened = () => { onFollowed(); cameBack(); };
  // Focus goes into the card (screen readers start there) without lighting up a button.
  useEffect(() => { const t = setTimeout(() => (document.querySelector(".gf-sheet") as HTMLElement | null)?.focus({ preventScroll: true }), 420); return () => clearTimeout(t); }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !must) { if (state === "ask") onSkip(); close(); } };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [must, state, onSkip, close]);
  const skip = () => { onSkip(); close(); gate?.(); };
  const go = () => { close(); gate?.(); };
  return (
    <div className={`gf-sheet-wrap${out ? " gf-sheet-out" : ""}`} onClick={e => { if (e.target === e.currentTarget && !must) skip(); }}>
      <div className="gf-sheet" role="dialog" aria-modal="true" aria-labelledby="gf-sheet-t" tabIndex={-1} style={{ outline: "none" }}>
        <span className="gf-sheet-grip" aria-hidden="true" />
        {state === "ask" ? <>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, textAlign: "center" }}>
            <span className="gf-ava-ring"><Avatar g={g} /></span>
            <h2 id="gf-sheet-t" style={{ fontSize: 22, fontWeight: 800, letterSpacing: "-.02em", lineHeight: 1.2 }}>{g.followTitle || T("Enjoying your photos?")}</h2>
            <p style={{ fontSize: 15, lineHeight: 1.5, color: "var(--tx-4A4658, #4A4658)", maxWidth: 320 }}>{g.followText || T("Follow {studio} to see more of their work.", { studio: g.studio.name })}</p>
          </div>
          <div style={{ marginTop: 18, display: "flex", flexDirection: "column", gap: 10 }}>
            {g.follow!.map(p => <PageRow key={p.site} p={p} onOpened={opened} />)}
          </div>
          <BackHint />
          <div style={{ marginTop: 10, display: "flex", flexDirection: "column" }}>
            {must
              ? <p style={{ textAlign: "center", fontSize: 13, color: "var(--tx-6B6680, #6B6680)", padding: "10px 0 2px" }}>{T("Open a page, then come back here for your download.")}</p>
              : <button type="button" onClick={skip} className="gf-sheet-skip">{gate ? T("Skip and download") : T("Not now")}</button>}
          </div>
        </> : <>
          <Thanks studio={g.studio.name} />
          {gate && <button type="button" className="gf-cta" onClick={go} style={{ marginTop: 18 }}><Ic d={DL} />{T("Download")}</button>}
        </>}
      </div>
    </div>
  );
}

/** "Before the photos": the same card as a whole screen. */
function Follow({ g, count, onFollowed, onSkip, onTapped }: { g: Open; count: number; onFollowed: () => void; onSkip: () => void; /** A page was opened: saved at once */ onTapped?: () => void }) {
  const [done, setDone] = useState(false);
  const back = useCallback(() => setDone(true), []);
  const cameBack = useCameBack(back);
  const opened = () => { onTapped?.(); cameBack(); };
  return (
    <div className="gf-step gf-long" style={{ padding: "34px 22px 26px" }}>
      <div className="gf-rise" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, textAlign: "center" }}>
        <span className="gf-ava-ring"><Avatar g={g} size={76} /></span>
        <h1 style={{ fontSize: 27, fontWeight: 800, letterSpacing: "-.03em", lineHeight: 1.15 }}>{g.followTitle || T("One small thing first")}</h1>
        <p style={{ fontSize: 15, color: "var(--tx-4A4658, #4A4658)", maxWidth: 320 }}>{g.followText || T("{studio} took these photos. Follow their page, then open your {photos}.", { studio: g.studio.name, photos: P(count) })}</p>
      </div>
      <div className="gf-rise" style={{ marginTop: 26, display: "flex", flexDirection: "column", gap: 10, animationDelay: ".12s" }}>
        {done ? <Thanks studio={g.studio.name} /> : <>{g.follow!.map(p => <PageRow key={p.site} p={p} onOpened={opened} />)}<BackHint /></>}
      </div>
      <div style={{ marginTop: "auto", paddingTop: 22, display: "flex", flexDirection: "column", gap: 4 }}>
        <button type="button" className="gf-cta" disabled={!done && g.followSkip === false} onClick={done ? onFollowed : onSkip} style={{ opacity: !done && g.followSkip === false ? .5 : 1 }}>
          {T(count === 1 ? "See my photo" : "See my photos")}
        </button>
        {!done && g.followSkip === false && <p style={{ textAlign: "center", fontSize: 13, color: "var(--tx-6B6680, #6B6680)", paddingTop: 6 }}>{T("Open a page first, then come back here.")}</p>}
      </div>
    </div>
  );
}

/**
 * Download one photo. The button answers at once and shows how much has come. On iPhone the photo is fetched when it
 * opens, so one tap hands it to the share sheet ("Save image"); if the phone still asks for a fresh tap, the button
 * turns into "Save photo". A photo that does not come says so, and can be tried again.
 */
function SaveOne({ photo, sheet, gate, onSaved }: { photo: FacePhoto; /** iPhone: through the share sheet; else a file download */ sheet: boolean; gate: (run: () => void) => void; onSaved: () => void }) {
  const [state, setState] = useState<"" | "getting" | "ready" | "done" | "fail">("");
  /** How much of the file is here, 0–100 (null = not known yet). */
  const [pct, setPct] = useState<number | null>(null);
  const file = useRef<File | null>(null);
  const job = useRef<AbortController | null>(null);
  /** Download was pressed (not only fetched ahead). */
  const want = useRef(false);
  const hand = useCallback(async (f: File) => {
    want.current = false;
    if (sheet) {
      try { await navigator.share({ files: [f] }); }
      catch (e) { setState(aborted(e) ? "" : "ready"); return; }
    } else saveFile(f);
    setState("done"); setTimeout(() => setState(v => (v === "done" ? "" : v)), 2600);
    onSaved();
  }, [onSaved, sheet]);
  const handNow = useRef(hand);
  useEffect(() => { handNow.current = hand; }, [hand]);
  const load = useCallback(() => {
    if (job.current) return;
    const c = new AbortController(); job.current = c;
    getPhoto(photo, 0, c.signal, (got, of) => { const all = of || photo.bytes || 0; setPct(got && all ? Math.min(99, Math.floor((got / all) * 100)) : null); })
      .then(f => { job.current = null; file.current = f; if (!want.current) return; if (f) void handNow.current(f); else { want.current = false; setState("fail"); } },
        () => { job.current = null; });
  }, [photo]);
  useEffect(() => {
    // iPhone: fetched once the photo has stayed open a moment (not for every photo swiped past).
    const t = sheet ? setTimeout(load, 700) : undefined;
    // Swiped on: a photo only fetched ahead is let go; one the guest asked for is still saved.
    return () => { clearTimeout(t); if (sheet || !want.current) job.current?.abort(); };
  }, [load, sheet]);
  const go = () => {
    if (file.current) return void hand(file.current);
    want.current = true; setState("getting"); load();
  };
  const busy = state === "getting";
  return (
    <button type="button" className={`gf-save${state === "ready" ? " gf-ready" : ""}`} onClick={() => { if (busy) return; if (state === "ready" || state === "fail") go(); else gate(go); }} aria-busy={busy}>
      {busy ? <span className="gf-spin" aria-hidden="true" /> : <Ic d={state === "done" ? <path d="M5 12.5l4.5 4.5L19 7.5" /> : DL} />}
      <span aria-live="polite">{busy ? (pct == null ? T("Preparing…") : <>{T("Downloading")} <span aria-hidden="true">{N(pct)}%</span></>) : state === "ready" ? T("Save photo") : state === "done" ? T("Saved") : state === "fail" ? T("Did not come. Try again") : T("Download")}</span>
      {busy && <i className={`gf-save-fill${pct == null ? " gf-any" : ""}`} style={pct == null ? undefined : { width: `${pct}%` }} aria-hidden="true" />}
    </button>
  );
}

/**
 * Share: the photo goes to the phone's share sheet (Instagram, Facebook, WhatsApp…). The caption with the studio's
 * tag is copied first, because Instagram does not take text: the guest pastes it.
 */
function ShareButton({ photo, caption }: { photo: FacePhoto; caption: string }) {
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState("");
  const can = typeof navigator !== "undefined" && !!navigator.canShare && navigator.canShare({ files: [new File([""], "x.jpg", { type: "image/jpeg" })] });
  // Fetched as soon as the photo is open, so the tap goes straight to the share sheet (phones need that).
  useEffect(() => {
    if (!can) return;
    let on = true; setFile(null);
    fetch(facePhotoUrl(photo, 1600)).then(r => (r.ok ? r.blob() : null)).then(b => { if (on && b) setFile(new File([b], `${(photo.fileName || "photo").replace(/\.[^.]+$/, "")}.jpg`, { type: "image/jpeg" })); }).catch(() => undefined);
    return () => { on = false; };
  }, [photo, can]);
  if (!can) return null;
  async function share() {
    track("share");
    if (!file) return;
    try { await navigator.clipboard.writeText(caption); } catch { /* the share still works */ }
    setNote(T("Caption copied. Paste it when you post."));
    setTimeout(() => setNote(""), 3600);
    try { await navigator.share({ files: [file], text: caption }); } catch { /* closed the sheet */ }
  }
  return (
    <>
      <button type="button" onClick={share} disabled={!file} aria-label={T("Share")}
        style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, height: 52, padding: "0 20px", borderRadius: 18, border: 0, background: "rgba(255,255,255,.14)", color: "#fff", fontWeight: 700, fontSize: 16, opacity: file ? 1 : .55 }}>
        <Ic d={<><path d="M12 15V4M7.5 8.5L12 4l4.5 4.5" /><path d="M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" /></>} />{T("Share")}
      </button>
      {note && <p role="status" className="gf-toast">{note}</p>}
    </>
  );
}

// ─── Selfie ───────────────────────────────────────────────────────────────────

function Selfie({ title, note, onBack, onShot }: { title: string; note: string; onBack: () => void; onShot: (image: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const file = useRef<HTMLInputElement>(null);
  /** Opens the phone's own camera app: it needs no camera permission from the browser. */
  const cam = useRef<HTMLInputElement>(null);
  const [attempt, setAttempt] = useState(0);
  /** This browser can show the camera inside a page at all (some in-app browsers cannot). */
  const canAsk = typeof navigator !== "undefined" && !!navigator.mediaDevices && "getUserMedia" in navigator.mediaDevices;
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [live, setLive] = useState(false);
  const [denied, setDenied] = useState<boolean>(() => typeof navigator !== "undefined" && !navigator.mediaDevices?.getUserMedia);
  const [pct, setPct] = useState(0);
  const [flash, setFlash] = useState(false);
  const done = useRef(false);
  /**
   * The camera was asked for but nothing came — not a yes, not a no. imo's and some other apps' own browsers never
   * answer (8-DEC-2026: the guest sat on "Starting the camera"). After a few seconds the phone's own camera is offered.
   */
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let on = true;
    setLive(false); setPct(0); setSlow(false); done.current = false;
    if (!navigator.mediaDevices?.getUserMedia) return;
    const late = setTimeout(() => { if (on && !stream) setSlow(true); }, 5000);
    navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 1280 } }, audio: false })
      .then(s => {
        if (!on) return s.getTracks().forEach(t => t.stop());
        stream = s;
        if (video.current) { video.current.srcObject = s; video.current.play().then(() => setLive(true)).catch(() => setLive(true)); }
      })
      .catch(() => { if (on) setDenied(true); });
    return () => { on = false; clearTimeout(late); stream?.getTracks().forEach(t => t.stop()); };
  }, [facing, attempt]);

  const shoot = useCallback(async () => {
    const v = video.current;
    if (done.current || !v || !v.videoWidth) return;
    done.current = true;
    setFlash(true);
    const image = await shrink(v, v.videoWidth, v.videoHeight);
    setTimeout(() => onShot(image), 380);
  }, [onShot]);

  // The scan: the face is checked on this phone a few times a second. The meter fills only while the face is
  // clear, centred, the right size, well lit and still; then the selfie is taken by itself. If any of that is
  // lost the meter goes back down. The guest can also press the button at any time.
  const [face, setFace] = useState<FaceState | "off" | "wait">("wait");
  useEffect(() => {
    if (!live) return;
    let on = true;
    let timer: ReturnType<typeof setInterval> | null = null;
    let p = 0;
    loadFaceCheck().then(check => {
      if (!on) return;
      timer = setInterval(() => {
        const v = video.current;
        if (!v || done.current) return;
        const state = check(v);
        // About 1.3 s of a perfect face fills it; anything else lets it fall back quickly.
        p = state === "good" ? Math.min(100, p + 12) : Math.max(0, p - 20);
        setFace(state); setPct(p);
        if (p >= 100) shoot();
      }, 150);
    }).catch(() => { if (on) setFace("off"); });
    return () => { on = false; if (timer) clearInterval(timer); };
  }, [live, shoot]);

  async function picked(f?: File) {
    if (!f) return;
    try {
      const bmp = await createImageBitmap(f);
      done.current = true;
      onShot(await shrink(bmp, bmp.width, bmp.height));
    } catch { alertBad(); }
  }
  const [bad, setBad] = useState("");
  const alertBad = () => setBad(T("We could not open that photo. Please pick a JPG or PNG."));
  const locked = pct >= 100;
  // A face is in the oval (even if it still needs a small fix): the mesh and the beam show only then.
  const seen = face !== "wait" && face !== "off" && face !== "none" && face !== "many";
  // An app's own browser (imo, Messenger…): the same page opens in the phone's browser, where the camera works.
  const inApp = inAppBrowser();
  const ghost: React.CSSProperties = { height: 48, padding: "0 16px", borderRadius: 16, border: 0, background: "rgba(255,255,255,.12)", color: "#fff", fontSize: 14, fontWeight: 600 };

  return (
    <div className="gf-step gf-cam">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 18px 0", flex: "none" }}>
        <button type="button" aria-label="Back" onClick={onBack} style={{ width: 46, height: 46, borderRadius: 16, border: 0, background: "rgba(255,255,255,.12)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center" }}><Ic d={BACK} w={2.4} /></button>
        <span style={{ fontSize: 14, fontWeight: 600, color: "var(--tx-C9C4D8, #C9C4D8)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", padding: "0 10px" }}>{title}</span>
        <span style={{ width: 46 }} aria-hidden="true" />
      </div>
      <div className="gf-rise" style={{ padding: "16px 28px 0", textAlign: "center", display: "flex", flexDirection: "column", gap: 6, flex: "none" }}>
        <h1 style={{ fontSize: 26, fontWeight: 800, letterSpacing: "-.025em", lineHeight: 1.12 }}>{denied ? T("The camera did not open") : locked ? T("Got it") : T("Look at the camera")}</h1>
        <p style={{ fontSize: 15, minHeight: 23, fontWeight: 600, color: note || bad ? "#FF9DB0" : face === "good" ? "#3DD68C" : "var(--tx-C9C4D8, #C9C4D8)" }} role={note || bad ? "alert" : "status"} aria-live="polite">
          {bad || note || (denied ? T("No problem. Take your selfie with your phone's camera.")
            : face === "off" ? T("Keep your face inside the oval, then press the round button.")
            : slow && !live ? T("Take your selfie with your phone's camera instead.")
            : face === "wait" ? T("Keep your face inside the oval.")
            : FACE_HINT[face])}
        </p>
      </div>
      <div style={{ flex: 1, minHeight: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
        {denied ? (
          // No live picture to show: a small calm mark, so the buttons below keep their room on any phone.
          <div className="gf-rise gf-nocam" aria-hidden="true">
            <svg width="56%" height="56%" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="9" r="4" /><path d="M4.5 20.5c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5" /></svg>
          </div>
        ) : (
        <div className={`gf-oval${locked ? " gf-lock" : ""}`}>
          <span className="gf-br tl" aria-hidden="true" /><span className="gf-br tr" aria-hidden="true" /><span className="gf-br bl" aria-hidden="true" /><span className="gf-br br" aria-hidden="true" />
          <div className="gf-ovalclip" style={{ background: "var(--tx-1F1B2B, #1F1B2B)" }}>
            <video ref={video} playsInline muted className={facing === "environment" ? "back" : ""} aria-label="Camera preview" style={{ opacity: live ? 1 : 0, transition: "opacity .25s" }} />
            {live && seen && <Mesh now />}
            {live && seen && <div className="gf-beam" aria-hidden="true" />}
          </div>
          <svg viewBox="0 0 268 352" aria-hidden="true"><ellipse className="gf-wave" cx="134" cy="176" rx="130" ry="172" /><ellipse className="gf-wave w2" cx="134" cy="176" rx="130" ry="172" /><ellipse className="gf-wave w3" cx="134" cy="176" rx="130" ry="172" /><ellipse className="gf-ring" cx="134" cy="176" rx="130" ry="172" /></svg>
        </div>
        )}
      </div>
      <div style={{ padding: "0 22px 22px", display: "flex", flexDirection: "column", alignItems: "center", gap: 14, flex: "none" }}>
        {denied ? (
          <div className="gf-rise" style={{ width: "100%", display: "flex", flexDirection: "column", gap: 10 }}>
            <button type="button" onClick={() => cam.current?.click()} className="gf-press"
              style={{ height: 58, borderRadius: 20, border: 0, background: "var(--tx-7D5CEF, #7D5CEF)", color: "#fff", fontSize: 17, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", gap: 10, boxShadow: "0 14px 30px -12px color-mix(in srgb, var(--tx-7D5CEF, #7D5CEF) 90%, transparent)" }}>
              <Ic d={<><path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" /><circle cx="12" cy="13" r="3.5" /></>} w={2.2} />{T("Take a selfie")}
            </button>
            <div style={{ display: "flex", gap: 10 }}>
              <button type="button" className="gf-press" style={{ ...ghost, flex: 1, height: 50, fontSize: 15 }} onClick={() => file.current?.click()}>{T("Choose a photo")}</button>
              {canAsk && <button type="button" className="gf-press" style={{ ...ghost, flex: 1, height: 50, fontSize: 15 }} onClick={() => { setDenied(false); setAttempt(n => n + 1); }}>{T("Try again")}</button>}
            </div>
            <details className="gf-why">
              <summary>{T("Why did the camera not open?")}</summary>
              <p>{canAsk ? T("Your phone blocks the camera question while another app shows a bubble on the screen, such as Messenger chat heads, a screen recorder or a night filter. Close the bubble and press Try again. Or allow the camera for this page in your browser.") : T("This app's browser cannot show the camera inside a page. Take a selfie opens your phone's camera instead, and it works the same. You can also open this link in Chrome or Safari.")}</p>
            </details>
          </div>
        ) : (<>
        <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 8 }} role="status" aria-live="polite">
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14, fontWeight: 700 }}><span>{denied ? T("Waiting for the camera") : locked ? T("Face found") : !live ? (slow ? T("The camera is not opening here") : T("Starting the camera")) : face === "off" ? T("Press the button when ready") : seen ? T("Scanning your face") : T("Looking for your face")}</span><span style={{ fontVariantNumeric: "tabular-nums" }}>{pct}%</span></div>
          <div className="gf-meter"><i style={{ transform: `scaleX(${pct / 100})` }} /></div>
        </div>
        {slow && !live ? (
          <div className="gf-rise" style={{ width: "100%", display: "flex", flexDirection: "column", gap: 10 }}>
            <button type="button" onClick={() => cam.current?.click()} className="gf-press"
              style={{ height: 58, borderRadius: 20, border: 0, background: "var(--tx-7D5CEF, #7D5CEF)", color: "#fff", fontSize: 17, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", gap: 10 }}>
              <Ic d={<><path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" /><circle cx="12" cy="13" r="3.5" /></>} w={2.2} />{T("Take a selfie")}
            </button>
            <div style={{ display: "flex", gap: 10 }}>
              <button type="button" className="gf-press" style={{ ...ghost, flex: 1, height: 50, fontSize: 15 }} onClick={() => file.current?.click()}>{T("Choose a photo")}</button>
              {inApp && <a className="gf-press" href={browserLink()} style={{ ...ghost, flex: 1, height: 50, fontSize: 15, display: "flex", alignItems: "center", justifyContent: "center", textDecoration: "none" }}>{inApp === "ios" ? T("Open in Safari") : T("Open in Chrome")}</a>}
            </div>
          </div>
        ) : (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%" }}>
          <button type="button" style={ghost} onClick={() => file.current?.click()}>{T("Use a photo")}</button>
          <button type="button" aria-label="Take the selfie now" onClick={shoot} disabled={!live} style={{ width: 72, height: 72, borderRadius: "50%", border: "5px solid #fff", background: "var(--tx-7D5CEF, #7D5CEF)", boxShadow: "0 0 0 6px color-mix(in srgb, var(--tx-7D5CEF, #7D5CEF) 35%, transparent)", opacity: live ? 1 : .4 }} />
          <button type="button" style={ghost} onClick={() => setFacing(f => (f === "user" ? "environment" : "user"))}>{T("Flip")}</button>
        </div>
        )}
        </>)}
        <input ref={cam} type="file" accept="image/*" capture="user" hidden onChange={e => { picked(e.target.files?.[0]); e.target.value = ""; }} />
        <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => picked(e.target.files?.[0])} />
      </div>
      {flash && <div className="gf-flash" aria-hidden="true" />}
    </div>
  );
}

// ─── Searching ────────────────────────────────────────────────────────────────

function Searching({ selfie, count }: { selfie: string; count: number }) {
  return (
    <div className="gf-step" style={{ alignItems: "center", justifyContent: "center", gap: 34 }}>
      <div style={{ position: "relative" }}>
        <span className="gf-radar" aria-hidden="true" /><span className="gf-radar d2" aria-hidden="true" /><span className="gf-radar d3" aria-hidden="true" />
        <div className="gf-face">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={selfie} alt="Your selfie" style={{ objectFit: "cover" }} />
          <div className="gf-beam" aria-hidden="true" />
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }} role="status" aria-live="polite">
        <span key={count} className="gf-count gf-bump-a">{N(count)}</span>
        <span style={{ fontSize: 18, fontWeight: 700 }}>{count === 1 ? T("photo of you so far") : T("photos of you so far")}</span>
        <span style={{ fontSize: 14, color: "var(--tx-6B6680, #6B6680)", marginTop: 6 }}>{T("Matching your face with the event photos")}</span>
      </div>
    </div>
  );
}

// ─── Results ──────────────────────────────────────────────────────────────────

/**
 * "Add your photos": shown under a guest's photos when the studio lets guests add theirs. It asks the server
 * once (so it follows the studio's rule: all guests, those who left their details, or family only) and opens
 * the upload page; the guest comes back with "Back to my photos".
 */
function AddCard({ base, guestKey }: { base: string; guestKey: string }) {
  const [st, setSt] = useState<{ open: boolean; why: string | null; sent: number; left: number; limit: number } | null>(null);
  useEffect(() => {
    let off = false;
    fetch(`${base}/guest-add`, { headers: { "x-guest-key": guestKey } }).then(r => (r.ok ? r.json() : null)).then(d => { if (!off && d) setSt(d); }).catch(() => {});
    return () => { off = true; };
  }, [base, guestKey]);
  if (!st || (!st.open && st.why !== "details") || (st.open && st.left <= 0 && st.sent === 0)) return null;
  const token = base.split("/").pop() ?? "";
  const a = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("a");
  const full = st.open && st.left <= 0;
  return (
    <div className="gf-glass" style={{ margin: "18px 0 0", borderRadius: 22, padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <span aria-hidden="true" style={{ width: 44, height: 44, borderRadius: 14, background: "var(--v-soft)", color: "var(--v-deep)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="14" rx="3" /><circle cx="9" cy="10" r="1.6" /><path d="M21 15l-4.5-4.5L8 19" /><path d="M18 2v5M15.5 4.500h5" /></svg>
        </span>
        <div style={{ minWidth: 0 }}>
          <b style={{ display: "block", fontSize: 16.5, letterSpacing: "-.01em" }}>{T("Have photos from this event?")}</b>
          <span style={{ display: "block", fontSize: 13.5, color: "var(--ink2)", lineHeight: 1.4, marginTop: 2 }}>
            {st.why === "details" ? T("Leave your number or email above, then you can add yours.")
              : full ? T("You have added all the photos you can here. Thank you!")
              : st.sent > 0 ? T("You have added {n}. You can add {m} more.", { n: st.sent, m: st.left })
              : T("Add yours, so everyone in them can find them. Up to {m} photos.", { m: st.left })}
          </span>
        </div>
      </div>
      {st.open && !full && (
        <a href={`/f/${token}/add?g=1${a ? `&a=${encodeURIComponent(a)}` : ""}`} className="gf-cta" style={{ height: 52, fontSize: 16, textDecoration: "none", borderRadius: 18 }}>{T("Add your photos")}</a>
      )}
    </div>
  );
}

/**
 * The studio's logo and name at the top of the guest's photos. A tap opens the studio's page: Instagram or
 * Facebook when the studio asks guests to follow, else WhatsApp when Book us is on; with neither it is only a name.
 */
function StudioBar({ g }: { g: Open }) {
  const page = g.follow?.[0];
  const own = g.topButton?.url ? g.topButton : null;
  const href = own ? "" : page ? page.url : g.bookButton && g.bookWhatsApp ? `https://wa.me/${g.bookWhatsApp}` : "";
  const inside = (
    <>
      <Avatar g={g} size={38} />
      <span style={{ flex: 1, minWidth: 0, fontSize: 17, fontWeight: 800, letterSpacing: "-.015em", color: "var(--tx-17151F, #17151F)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{g.studio.name}</span>
      {href && <span style={{ flex: "none", display: "inline-flex", alignItems: "center", gap: 4, fontSize: 13.5, fontWeight: 700, color: "var(--tx-4B32B8, #4B32B8)" }}>{page ? T("Follow") : T("Message")}<Ic size={15} w={2.4} d={<path d="M9 5l7 7-7 7" />} /></span>}
      {/* The studio's own button (Grow your studio): its website, or a page to follow */}
      {own && (
        <a href={topButtonHref(own.url)} target="_blank" rel="noopener noreferrer" onClick={() => track("top")}
          style={{ flex: "none", maxWidth: "46%", height: 40, padding: "0 16px", borderRadius: 14, background: "var(--v)", color: "#fff", fontSize: 14, fontWeight: 700, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 6, boxShadow: "inset 0 1px 0 rgba(255,255,255,.3), 0 8px 18px -10px rgba(40,28,96,.55)" }}>
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{own.label?.trim() ? own.label : T(topButtonLabel(own.url))}</span>
          <Ic size={15} w={2.4} d={<path d="M7 17 17 7M9 7h8v8" />} />
        </a>
      )}
    </>
  );
  const style: React.CSSProperties = { flex: "none", margin: "14px 14px 0", padding: "8px 8px 8px 8px", paddingRight: own ? 8 : 14, borderRadius: 20, display: "flex", alignItems: "center", gap: 12, minHeight: 54, textDecoration: "none" };
  return href
    ? <a className="gf-glass gf-drop" style={style} href={href} target="_blank" rel="noopener noreferrer" aria-label={T("{studio}: open their page", { studio: g.studio.name })} onClick={() => (page ? track("follow", page.site) : track("book"))}>{inside}</a>
    : <div className="gf-glass gf-drop" style={style}>{inside}</div>;
}

/** After the photos: look for photos added since, with the selfie already given. */
function CheckNew({ onCheck }: { onCheck: () => Promise<number | null> }) {
  const [state, setState] = useState<"idle" | "busy" | "none" | "found" | "fail">("idle");
  const run = async () => {
    setState("busy");
    const n = await onCheck();
    setState(n == null ? "fail" : n > 0 ? "found" : "none");
  };
  return (
    <div className="gf-rise" style={{ margin: "18px 2px 4px", display: "flex", flexDirection: "column", alignItems: "center", gap: 6, textAlign: "center" }}>
      <button type="button" onClick={run} disabled={state === "busy"} style={{ minHeight: 44, padding: "0 18px", borderRadius: 14, border: 0, background: "#fff", color: "var(--tx-17151F, #17151F)", fontSize: 14, fontWeight: 700, opacity: state === "busy" ? .6 : 1 }}>
        {state === "busy" ? T("Looking…") : T("Check for new photos")}
      </button>
      <span role="status" style={{ fontSize: 13, lineHeight: 1.45, color: "var(--tx-5B5670, #5B5670)", maxWidth: 300 }}>
        {state === "none" ? T("No new photos of you yet.") : state === "found" ? T("New photos were added above.") : state === "fail" ? T("Could not check. Please try again.") : T("More photos may be added. No new selfie is needed.")}
      </span>
    </div>
  );
}

type Job = {
  phase: "get" | "ready" | "done" | "fail"; total: number; /** Saved on the phone or computer */ saved: number; /** Come (or given up) */ here: number;
  /** Real progress, 0–100; null = nothing has come yet */ pct: number | null; /** Bytes here, of all */ bytes?: [number, number];
  /** iPhone: photos waiting for a tap */ hold?: number; failed: FacePhoto[]; /** Android: may ask to allow several downloads */ ask: boolean;
};

/** The bottom bar while photos are being saved: what is happening, how far, and a way out. */
function JobBar({ job, onCancel, onSave, onRetry, onClose }: { job: Job; onCancel: () => void; onSave: () => void; onRetry: () => void; onClose: () => void }) {
  const { phase, total, saved, pct } = job;
  const side = (label: string, run: () => void) => <button type="button" className="gf-job-btn" onClick={run}>{label}</button>;
  if (phase === "ready") return (
    <div className="gf-job">
      {total > (job.hold ?? 0) && <p className="gf-job-sub" style={{ margin: "0 4px 8px" }}>{saved ? T("{a} of {b} saved. The next ones are ready.", { a: N(saved), b: N(total) }) : T("Your photos come in parts. Save these first.")}</p>}
      <div className="gf-job-row">
        {side(T("Cancel"), onCancel)}
        <button type="button" className="gf-cta gf-ready" onClick={onSave} style={{ flex: 1, height: 54, fontSize: 16, borderRadius: 18 }}><Ic d={DL} w={2.3} />{T("Save {photos}", { photos: P(job.hold ?? 0) })}</button>
      </div>
    </div>
  );
  const words = phase === "done" ? T("{photos} saved", { photos: P(saved) })
    : phase === "fail" ? (saved ? T("{a} saved, {b} did not come", { a: N(saved), b: N(job.failed.length) }) : T("The photos did not come"))
      : pct == null ? T("Preparing {photos}…", { photos: P(total) }) : T("Downloading {a} of {b}", { a: N(Math.min(total, job.here + (job.here < total ? 1 : 0))), b: N(total) });
  return (
    <div className="gf-job">
      <div className="gf-job-row">
        {phase === "get" ? <span className="gf-spin gf-spin-v" aria-hidden="true" />
          : phase === "done" ? <span className="gf-job-ok"><Ic size={16} w={3} d={<path d="M5 12.5l4.5 4.5L19 7.5" />} /></span>
            : <span className="gf-job-bad"><Ic size={16} w={3} d={<path d="M12 6v7M12 17.500v.1" />} /></span>}
        <b className="gf-job-t">{words}</b>
        {phase === "get" ? side(T("Cancel"), onCancel) : phase === "fail" ? <>{side(T("Close"), onClose)}<button type="button" className="gf-job-btn gf-job-go" onClick={onRetry}>{T("Try again")}</button></> : side(T("Close"), onClose)}
      </div>
      <span role="status" className="gf-sr">{phase === "get" ? T("Downloading {photos}", { photos: P(total) }) : words}</span>
      {phase === "get" && <>
        <div className="gf-job-bar" role="progressbar" aria-label={T("Download")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct ?? undefined}><i className={pct == null ? "gf-any" : undefined} style={pct == null ? undefined : { width: `${pct}%` }} /></div>
        {pct != null && <p className="gf-job-sub">{N(pct)}%{job.bytes ? ` · ${T("{a} of {b}", { a: mb(job.bytes[0]), b: mb(job.bytes[1]) })}` : ""}</p>}
        {job.ask && <p className="gf-job-sub">{T("If your phone asks, tap Allow to save all photos.")}</p>}
      </>}
      {phase === "fail" && <p className="gf-job-sub">{T("Please check your internet and try again.")}</p>}
    </div>
  );
}

/**
 * A long list (every photo of the event), put on the page a part at a time as the guest scrolls. Each part keeps its own
 * columns, so photos already on screen never jump when the next part comes.
 */
const PART = 120;
function InParts({ n, children }: { n: number; children: (from: number, to: number) => React.ReactNode }) {
  const [parts, setParts] = useState(1);
  const end = useRef<HTMLDivElement>(null);
  const all = Math.ceil(n / PART);
  useEffect(() => {
    const el = end.current;
    if (!el || parts >= all) return;
    if (typeof IntersectionObserver === "undefined") { const t = setTimeout(() => setParts(all), 0); return () => clearTimeout(t); }
    const o = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) setParts(p => p + 1); }, { rootMargin: "1600px" });
    o.observe(el);
    return () => o.disconnect();
  }, [parts, all]);
  return <>
    {Array.from({ length: Math.min(parts, all) }, (_, k) => <div key={k} className="gf-cols">{children(k * PART, (k + 1) * PART)}</div>)}
    {parts < all && <div ref={end} style={{ height: 1 }} aria-hidden="true" />}
  </>;
}

function Results({ g, res, selfie, base, took, onItsMe, onOpen, onRetake, gate = run => run(), onDownloaded, fresh = 0, onCheck, addSample }: { /** The settings' phone: show "Add your photos" */ addSample?: boolean; /** Photos that came in since the page opened (shown as a note) */ fresh?: number; /** Look for new photos without a new selfie; resolves with how many came */ onCheck?: () => Promise<number | null>; g: Open; res: Result; selfie: string; base: string; /** Seconds the search took (fresh search only) */ took?: number | null; onItsMe?: (id: string) => void; onOpen: (list: List, i: number) => void; onRetake: () => void;
  /** "When Download is pressed": the studio's card first, then `run` */ gate?: (run: () => void) => void; /** After photos were saved */ onDownloaded?: () => void }) {
  const n = res.photos.length;
  /** The all-photos link, no selfie taken: one list of every photo. */
  const noSelfie = res.selfie === false && n === 0;
  /** What "Download all" saves: the guest's own photos, or (all-photos link, no selfie) every photo when they are not too many. */
  const mainList = noSelfie ? (res.more.length <= 200 ? res.more : []) : res.photos;
  const m = mainList.length;
  const moreTitle = useMemo(() => (res.moreKind === "all" ? T("All event photos") : T("Highlights from the event")), [res.moreKind]);

  /** The download in hand, shown in the bar at the bottom (null = the usual buttons). */
  const [job, setJob] = useState<Job | null>(null);
  const ctl = useRef<AbortController | null>(null);
  /** iPhone: resolves when the guest saved the photos waiting for a tap. */
  const tapped = useRef<(() => void) | null>(null);
  useEffect(() => () => ctl.current?.abort(), []);
  const running = !!job && (job.phase === "get" || job.phase === "ready");
  useEffect(() => {
    if (!running) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [running]);

  /** Choosing mode: a tap ticks a photo instead of opening it, and only the ticked ones are downloaded. */
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const everyone = useMemo(() => [...res.photos, ...res.more.filter(m => !res.photos.some(p => p.id === m.id))], [res.photos, res.more]);
  const chosen = everyone.filter(p => picked.includes(p.id));
  const toggle = (id: string) => { if (running) return; setPicked(l => (l.includes(id) ? l.filter(x => x !== id) : [...l, id])); };
  const stopPicking = () => { setPicking(false); setPicked([]); };

  /** Inside an app's browser a download usually goes nowhere: offer the phone's browser first (once per visit). */
  const [outAsk, setOutAsk] = useState<(() => void) | null>(null);
  const outOr = (run: () => void) => {
    let told = false; try { told = sessionStorage.getItem("sp-face-here") === "1"; } catch { /* asks again */ }
    if (inAppBrowser() && !told) setOutAsk(() => run); else run();
  };

  /**
   * Download these photos: all of the guest's own, or the ones they ticked. Four come at a time. Android and computers
   * save each one as it arrives; iPhone gets them in the share sheet ("Save images"), a big lot in parts, so the phone
   * never holds too much.
   */
  async function download(list: FacePhoto[]) {
    const total = list.length;
    if (ctl.current || !total) return; // one download at a time, however often the button is pressed
    const c = new AbortController(); ctl.current = c;
    const sheet = phoneSave(), hand = touch();
    const got = new Array<number>(total).fill(0), of = list.map(p => p.bytes || 0);
    const over = new Array<boolean>(total).fill(false);
    const failed: FacePhoto[] = [];
    let saved = 0, last = 0;
    const show = (now = false) => {
      if (c.signal.aborted || (!now && Date.now() - last < 120)) return;
      last = Date.now();
      // Every size known: counted in bytes. Else each photo is an equal share, by how much of it is here.
      const known = of.every(Boolean), all = of.reduce((a, b) => a + b, 0), here = got.reduce((a, b, i) => a + (over[i] ? of[i] || b : b), 0);
      const part = known ? here / all : got.reduce((a, b, i) => a + (over[i] ? 1 : of[i] ? Math.min(1, b / of[i]) : 0), 0) / total;
      setJob(j => ({ phase: j?.phase === "ready" ? "ready" : "get", total, saved, here: over.filter(Boolean).length, pct: here ? Math.min(100, Math.floor(part * 100)) : null, bytes: known && here ? [Math.min(here, all), all] : undefined, hold: j?.hold, failed: [], ask: !sheet && hand && total > 1 }));
    };
    const one = async (i: number) => {
      const f = await getPhoto(list[i], i, c.signal, (b, a) => { got[i] = b; if (a) of[i] = a; show(); });
      over[i] = true;
      if (!f) failed.push(list[i]);
      show(true);
      return f;
    };
    setJob({ phase: "get", total, saved: 0, here: 0, pct: null, failed: [], ask: false });
    try {
      if (sheet) {
        for (let at = 0; at < total;) {
          let end = at, size = 0;
          while (end < total && end - at < 25 && (end === at || size + (of[end] || 0) < 150e6)) size += of[end++] || 0;
          const files: File[] = [];
          for (let i = at; i < end; i += 4) files.push(...(await Promise.all(list.slice(i, Math.min(end, i + 4)).map((_, k) => one(i + k)))).filter((f): f is File => !!f));
          at = end;
          if (!files.length) continue;
          // Most phones still allow the share sheet from the first tap; if this one does not, one more tap is asked for.
          for (let first = true, ok = false; !ok; first = false) {
            if (!first) {
              setJob(j => (j ? { ...j, phase: "ready", hold: files.length } : j));
              await new Promise<void>((go, no) => { tapped.current = go; c.signal.addEventListener("abort", () => no(new DOMException("Stopped", "AbortError")), { once: true }); });
              tapped.current = null;
            }
            try { await navigator.share({ files }); ok = true; } catch { /* closed the sheet, or a fresh tap is needed */ }
            if (c.signal.aborted) return;
          }
          saved += files.length;
          setJob(j => (j ? { ...j, phase: "get", hold: undefined, saved } : j));
        }
      } else {
        // Saved one by one with a pause: Android drops a download that starts before the one before it was taken.
        const gap = hand ? 1500 : 600;
        let line = Promise.resolve(), waiting = 0, next = 0;
        const worker = async () => {
          while (next < total) {
            const i = next++;
            const f = await one(i);
            if (!f) continue;
            waiting++;
            line = line.then(async () => { if (c.signal.aborted) return; saveFile(f); saved++; waiting--; show(true); if (saved < total) await pause(gap, c.signal).catch(() => undefined); });
            // Not far ahead of the saving: finished files do not pile up on the phone.
            if (waiting > 3) await line;
          }
        };
        await Promise.all([worker(), worker(), worker(), worker()]);
        await line;
      }
      if (c.signal.aborted) return;
      setJob({ phase: failed.length ? "fail" : "done", total, saved, here: total, pct: 100, failed, ask: false });
      if (!failed.length) setTimeout(() => setJob(j => (j?.phase === "done" ? null : j)), 5000);
      if (saved) onDownloaded?.();
    } catch (e) { if (!aborted(e)) setJob({ phase: "fail", total, saved, here: 0, pct: null, failed: list, ask: false }); }
    finally { if (ctl.current === c) ctl.current = null; if (saved) counted(base, res.key, saved); }
  }
  /** Cancel: what is on its way stops; photos already saved stay. */
  const cancel = () => { ctl.current?.abort(); ctl.current = null; tapped.current = null; setJob(null); };

  const maybe = res.maybe ?? [];
  /** "These might be you too" opened (closed by default: they are not sure). */
  const [showMaybe, setShowMaybe] = useState(false);
  const tile = (p: FacePhoto, i: number, list: List) => {
    const on = picking && picked.includes(p.id);
    return (
      <button key={p.id} type="button" className={`gf-print${picking ? " gf-pick" : ""}${on ? " gf-picked" : ""}`} onClick={() => (picking ? toggle(p.id) : onOpen(list, i))}
        aria-label={picking ? `${on ? "Take out" : "Choose"} photo ${i + 1}` : `Open photo ${i + 1}`} aria-pressed={picking ? on : undefined}
        style={{ ["--r" as string]: `${i % 2 ? 7 : -7}deg`, animationDelay: `${Math.min(i, 10) * 0.07}s`, padding: 5, ...(g.mark ? { position: "relative" as const } : {}) }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={facePhotoUrl(p, 480)} alt="" loading={i > 11 ? "lazy" : undefined} decoding="async" referrerPolicy="no-referrer" className="gf-wait"
          onLoad={e => e.currentTarget.classList.remove("gf-wait")}
          style={{ aspectRatio: p.width && p.height ? `${p.width} / ${p.height}` : "4 / 5", background: "var(--tx-F1EFF6, #F1EFF6)" }} />
        {g.mark && <span style={{ position: "absolute", inset: 5, containerType: "inline-size", overflow: "hidden" }}><MarkOver m={g.mark} /></span>}
        {picking && <span className="gf-tick" aria-hidden="true">{on && <Ic size={16} w={3.2} d={<path d="M5 12.5l4.5 4.500L19 7.500" />} />}</span>}
      </button>
    );
  };
  /** A near miss: the photo, and a "Yes, it's me" button under it. */
  const unsure = (p: FacePhoto, i: number) => (
    <div key={p.id} className="gf-maybe-tile" style={{ animationDelay: `${Math.min(i, 10) * 0.06}s` }}>
      <button type="button" onClick={() => onOpen("maybe", i)} aria-label={`Open photo ${i + 1} that might be you`} className="gf-maybe-pic">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={facePhotoUrl(p, 480)} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer"
          style={{ aspectRatio: p.width && p.height ? `${p.width} / ${p.height}` : "4 / 5", background: "var(--tx-F1EFF6, #F1EFF6)" }} />
      </button>
      <button type="button" className="gf-yes" onClick={() => onItsMe?.(p.id)}><Ic size={15} w={3} d={<path d="M5 12.5l4.5 4.5L19 7.5" />} />{T("It's me")}</button>
    </div>
  );

  return (
    <div className="gf-step">
      <StudioBar g={g} />
      <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 18px 8px", flex: "none" }}>
        {selfie
          // eslint-disable-next-line @next/next/no-img-element
          ? <img className="gf-drop" src={selfie} alt="Your selfie" style={{ width: 48, height: 48, borderRadius: "50%", boxShadow: "0 0 0 3px #fff", objectFit: "cover" }} />
          : noSelfie ? null : <span style={{ width: 48, height: 48, borderRadius: "50%", background: "var(--tx-EEE8FD, #EEE8FD)", flex: "none" }} aria-hidden="true" />}
        <div className="gf-rise" style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
          <h1 style={{ fontSize: 23, fontWeight: 800, letterSpacing: "-.025em" }}>{n ? T("{photos} of you", { photos: P(n) }) : noSelfie ? T("All event photos") : T("No photos of you yet")}</h1>
          <span style={{ fontSize: 13, color: "var(--tx-6B6680, #6B6680)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{noSelfie ? `${P(res.more.length)} · ` : ""}{g.title}</span>
        </div>
        {picking
          ? <button type="button" onClick={() => { setPicked(picked.length === everyone.length ? [] : everyone.map(p => p.id)); }} style={{ height: 44, padding: "0 14px", borderRadius: 14, border: 0, background: "#fff", color: "var(--tx-4B32B8, #4B32B8)", fontSize: 13, fontWeight: 700, flex: "none" }}>{picked.length === everyone.length ? T("Clear all") : T("Choose all")}</button>
          : <button type="button" onClick={onRetake} style={{ height: 44, padding: "0 14px", borderRadius: 14, border: 0, background: "#fff", color: "var(--tx-17151F, #17151F)", fontSize: 13, fontWeight: 700, flex: "none" }}>{noSelfie ? T("Find my photos") : T("New selfie")}</button>}
      </div>
      {picking && <p role="status" style={{ flex: "none", margin: "0 18px 8px", padding: "9px 14px", borderRadius: 14, background: "color-mix(in srgb, var(--tx-7D5CEF, #7D5CEF) 14%, transparent)", color: "var(--tx-4B32B8, #4B32B8)", fontSize: 14, fontWeight: 700 }}>{picked.length ? T("{n} chosen. Tap more, or press Download.", { n: N(picked.length) }) : T("Tap the photos you want to download.")}</p>}
      <div className="gf-scroll">
        {n === 0 && !noSelfie && (
          <div className="gf-glass gf-rise" style={{ padding: "16px 16px", borderRadius: 22, marginBottom: 14, display: "flex", flexDirection: "column", gap: 6 }}>
            <b style={{ fontSize: 16 }}>{T("We looked through every photo.")}</b>
            <span style={{ fontSize: 14, lineHeight: 1.5, color: "var(--tx-4A4658, #4A4658)" }}>{T("More photos may still be added. Open this page again later and your photos will show here by themselves. A clearer selfie also helps: face the light and take off sunglasses.")}</span>
          </div>
        )}
        {!picking && !noSelfie && took != null && (res.searched ?? 0) > 0 && (
          <p className="gf-rise gf-searched" role="status"><span className="gf-searched-dot" aria-hidden="true" />{T("Looked through {photos} in {secs} seconds", { photos: P(res.searched ?? 0), secs: took.toFixed(1) })}</p>
        )}
        {!picking && fresh > 0 && <p className="gf-rise gf-searched" role="status"><span className="gf-searched-dot" aria-hidden="true" />{T("{photos} of you just added", { photos: P(fresh) })}</p>}
        <div className="gf-cols">{res.photos.map((p, i) => tile(p, i, "mine"))}</div>
        {!picking && maybe.length > 0 && (showMaybe ? (
          <section className="gf-maybe gf-rise" aria-label="Photos that might be you">
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 10, margin: "0 2px 10px" }}>
              <div>
                <h2 style={{ fontSize: 17, fontWeight: 800 }}>{T("These might be you too")}</h2>
                <p style={{ fontSize: 13.5, color: "var(--tx-5B5670, #5B5670)", marginTop: 2, lineHeight: 1.45 }}>{T("We are not sure about these. Tap It's me on the ones you are in, and they join your photos.")}</p>
              </div>
              <button type="button" onClick={() => setShowMaybe(false)} style={{ height: 36, padding: "0 12px", borderRadius: 12, border: 0, background: "rgba(23,21,31,.06)", fontSize: 13, fontWeight: 700, color: "var(--tx-4A4658, #4A4658)", flex: "none" }}>{T("Hide")}</button>
            </div>
            <div className="gf-cols">{maybe.map((p, i) => unsure(p, i))}</div>
          </section>
        ) : (
          <button type="button" className="gf-maybe-open gf-rise" onClick={() => setShowMaybe(true)}>
            <span className="gf-maybe-stack" aria-hidden="true">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {maybe.slice(0, 3).map((p, i) => <img key={p.id} src={facePhotoUrl(p, 160)} alt="" referrerPolicy="no-referrer" style={{ ["--k" as string]: i }} />)}
            </span>
            <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", flex: 1, minWidth: 0 }}>
              <b style={{ fontSize: 15.5 }}>{T("Show me more photos")}</b>
              <span style={{ fontSize: 13, color: "var(--tx-5B5670, #5B5670)" }}>{T("{photos} might be you too", { photos: P(maybe.length) })}</span>
            </span>
            <Ic size={18} w={2.4} d={<path d="M9 5l7 7-7 7" />} />
          </button>
        ))}
        {res.more.length > 0 && (
          <>
            {!noSelfie && <h2 style={{ fontSize: 17, fontWeight: 800, margin: "18px 4px 10px" }}>{moreTitle}</h2>}
            <InParts key={noSelfie ? "all" : "more"} n={res.more.length}>{(from, to) => res.more.slice(from, to).map((p, i) => tile(p, from + i, "more"))}</InParts>
          </>
        )}
        {/* In the list after the photos: always with "end"; with a slide-up moment only if the studio keeps it there too */}
        {!picking && !noSelfie && onCheck && <CheckNew onCheck={onCheck} />}
        {!picking && res.key && <AddCard base={base} guestKey={res.key} />}
        {addSample && <div className="gf-glass" style={{ margin: "18px 0 0", borderRadius: 22, padding: 16, display: "grid", gap: 10 }}><b style={{ fontSize: 16.5 }}>{T("Have photos from this event?")}</b><span className="gf-cta" style={{ height: 52, fontSize: 16, borderRadius: 18 }}>{T("Add your photos")}</span></div>}
        {outAsk && (
          <div className="gf-sheet-wrap" onClick={e => { if (e.target === e.currentTarget) setOutAsk(null); }}>
            <div className="gf-sheet" role="dialog" aria-modal="true" aria-labelledby="gf-out-t" style={{ textAlign: "center" }}>
              <span className="gf-sheet-grip" aria-hidden="true" />
              <b id="gf-out-t" style={{ display: "block", fontSize: 20, fontWeight: 800, letterSpacing: "-.02em", color: "var(--tx-17151F, #17151F)" }}>{inAppBrowser() === "ios" ? T("Open in Safari to download") : T("Open in Chrome to download")}</b>
              <p style={{ marginTop: 8, fontSize: 15, lineHeight: 1.5, color: "var(--tx-4A4658, #4A4658)" }}>{T("You opened this inside another app, where photos often do not save. Your photos will be there in your browser, no new selfie needed.")}</p>
              <a className="gf-cta" href={browserLink(res.key ? { k: res.key } : undefined)} onClick={() => setOutAsk(null)} style={{ marginTop: 18, textDecoration: "none" }}>{inAppBrowser() === "ios" ? T("Open in Safari") : T("Open in Chrome")}</a>
              <button type="button" className="gf-sheet-skip" style={{ width: "100%", marginTop: 6 }} onClick={() => { const run = outAsk; setOutAsk(null); try { sessionStorage.setItem("sp-face-here", "1"); } catch { /* asks again */ } run(); }}>{T("Download here anyway")}</button>
            </div>
          </div>
        )}
        {!picking && (n > 0 || res.more.length > 0) && ((g.bookWhen ?? "end") === "end" || g.bookKeepCard !== false) && <BookCard g={g} />}
      </div>
      {(n > 0 || res.more.length > 0) && res.downloads && res.downloadAll !== false && (
        <div className="gf-bar gf-glass">
          {job ? <JobBar job={job} onCancel={cancel} onSave={() => tapped.current?.()} onRetry={() => { const again = job.failed; setJob(null); void download(again); }} onClose={() => setJob(null)} /> : <>
            {picking
              ? <button type="button" onClick={stopPicking} style={{ height: 54, padding: "0 18px", borderRadius: 18, border: 0, background: "#fff", color: "var(--tx-17151F, #17151F)", fontSize: 15, fontWeight: 700, flex: "none" }}>{T("Cancel")}</button>
              : m > 0 && everyone.length > 1 && <button type="button" onClick={() => setPicking(true)} style={{ height: 54, padding: "0 18px", borderRadius: 18, border: 0, background: "#fff", color: "var(--tx-17151F, #17151F)", fontSize: 15, fontWeight: 700, flex: "none" }}>{T("Choose")}</button>}
            <button type="button" className="gf-cta" onClick={() => (!picking && !m ? setPicking(true) : outOr(() => gate(() => void download(picking ? chosen : mainList))))} disabled={picking && !chosen.length} style={{ flex: 1, height: 54, fontSize: 16, borderRadius: 18, opacity: picking && !chosen.length ? .5 : 1 }}>
              <Ic d={DL} w={2.3} />{picking ? (chosen.length ? T("Download {n}", { n: N(chosen.length) }) : T("Download")) : m ? T("Download all {n}", { n: N(m) }) : T("Choose photos to download")}
            </button>
          </>}
        </div>
      )}
    </div>
  );
}
