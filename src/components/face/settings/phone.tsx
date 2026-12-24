"use client";
/** The guest page in a phone, beside the settings: the real page (/f/<token>?preview=host) with these settings and sample answers. Nothing is saved or sent. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { useBackClose } from "@/lib/back-stack";
import { DEFAULT_GUEST_MESSAGE, type FaceDetail, type FacePhoto, type FaceSettings } from "@/lib/face";
import { asksDetails, asksPin, bookOn, followOn, VIEW_NAME, type View } from "./model";

const W = 390, H = 844;
type Pub = { studio: { name: string; logoUrl: string | null }; cover: unknown; coverFocus?: unknown; eventDate: string | null };

/** Pictures for a gallery that has no photos yet. */
const SAMPLE: FacePhoto[] = [["#EBD5C4", "#B98B73"], ["#CFDDE8", "#7590A8"], ["#DDE5CF", "#8CA06F"], ["#EAD9E8", "#A67C9F"], ["#E9E0C6", "#B39A5B"], ["#D0E4E0", "#6F9F97"]].map(([a, b], i) => {
  const h = i % 3 === 1 ? 320 : 500;
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='400' height='${h}'><defs><linearGradient id='g' x1='0' y1='0' x2='0' y2='1'><stop stop-color='${a}'/><stop offset='1' stop-color='${b}'/></linearGradient></defs><rect width='400' height='${h}' fill='url(#g)'/><circle cx='200' cy='${h * 0.42}' r='52' fill='#fff' opacity='.55'/><path d='M92 ${h}c6-90 52-128 108-128s102 38 108 128z' fill='#fff' opacity='.55'/></svg>`;
  return { id: `s${i}`, fileName: "", folder: null, driveFileId: "", width: 400, height: h, highlight: false, takenAt: null, wm: `data:image/svg+xml,${encodeURIComponent(svg)}` };
});

export type PhoneData = { g: FaceDetail | null; s: FaceSettings; /** The studio's name, until the guest page answers */ studio: string };

function Frame({ g, s, studio, view, scale }: PhoneData & { view: View; scale: number }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const [pub, setPub] = useState<Pub | null>(null);
  const [photos, setPhotos] = useState<FacePhoto[]>([]);
  const token = useMemo(() => g?.link.split("/f/")[1]?.split(/[?#]/)[0] ?? "", [g?.link]);
  const id = g?.id ?? "", coverKey = JSON.stringify([g?.cover, g?.coverFocus]), ready12 = g ? Math.min(12, g.counts.ready) : 0;

  useEffect(() => {
    if (!token) return;
    let on = true;
    fetch(`${API}/public/face/${encodeURIComponent(token)}`).then(r => (r.ok ? r.json() : null)).then(d => { if (on && d) setPub(d); }).catch(() => undefined);
    return () => { on = false; };
  }, [token, coverKey]);
  useEffect(() => {
    if (!id) return;
    let on = true;
    apiFetch(`${API}/face-search/${id}/photos?filter=ready&take=12`).then(r => (r.ok ? r.json() : null)).then(d => { if (on && d?.photos) setPhotos(d.photos.filter((p: FacePhoto) => !p.hidden).map((p: FacePhoto) => ({ ...p, wm: undefined }))); }).catch(() => undefined);
    return () => { on = false; };
  }, [id, ready12]);
  useEffect(() => {
    const on = (e: MessageEvent) => { if (e.origin === window.location.origin && e.data?.type === "sp-face-preview-ready" && e.source === frame.current?.contentWindow) setReady(true); };
    window.addEventListener("message", on);
    return () => window.removeEventListener("message", on);
  }, []);

  const data = useMemo(() => {
    const asks = asksDetails(s), all = photos.length ? photos : SAMPLE;
    const more = s.guestsSee === "all" ? all.slice(4) : s.highlightsForAll ? all.slice(4, 6) : [];
    const early = view === "wait" || ((view === "land" || view === "register" || view === "pin") && g?.status !== "published" && !!g);
    const open = {
      link: "guest", title: g?.title || "Your event", status: early ? "draft" : "published", ready: true,
      eventDate: pub?.eventDate ?? g?.program?.eventDate ?? null,
      studio: pub?.studio ?? { name: studio || "Your studio", logoUrl: null },
      cover: pub ? pub.cover ?? null : g?.cover ?? null, coverFocus: pub?.coverFocus ?? g?.coverFocus ?? null, watermark: null,
      welcome: s.welcome ?? "", register: asks ? s.register ?? "off" : "off",
      askName: s.askName ?? "required", askPhone: s.askPhone ?? "optional", askEmail: s.askEmail ?? "optional", contactOne: s.contactOne ?? true,
      needsPin: asksPin(s), hasFullCode: !!s.fullPin, downloads: s.downloads !== false,
      follow: !followOn(s) ? [] : [s.followInstagram ? { site: "instagram", url: s.followInstagram } : null, s.followFacebook ? { site: "facebook", url: s.followFacebook } : null].filter(Boolean),
      followWhen: s.followWhen ?? "downloaded", followSkip: s.followSkip !== false, followAgain: s.followAgain !== false, followTitle: s.followTitle ?? "", followText: s.followText ?? "",
      shareButton: s.shareButton !== false && s.downloads !== false, shareCaption: s.shareCaption ?? "",
      topButton: s.topLink ? { url: s.topLink, label: s.topLabel ?? "" } : null,
      bookButton: bookOn(s), bookWhatsApp: bookOn(s) ? s.bookWhatsApp : "", bookText: s.bookText ?? "", reviewUrl: s.reviewUrl ?? "", bookWhen: s.bookWhen ?? "end", bookKeepCard: s.bookKeepCard !== false,
      mark: s.watermark ? { logo: s.watermarkKind === "logo" ? s.watermarkLogo ?? "" : "", text: (s.watermarkText ?? "").trim() || pub?.studio.name || studio || "Your studio", pos: s.watermarkPos ?? "cc", x: s.watermarkX ?? null, y: s.watermarkY ?? null, size: s.watermarkSize ?? 30, strength: s.watermarkOpacity ?? 55 } : null,
    };
    return {
      open, screen: view, photos: all.slice(0, 4), more, moreKind: s.guestsSee === "all" ? "all" : "highlights", downloadAll: s.downloadAll !== false,
      add: s.guestUpload === "all" || s.guestUpload === "registered", mail: s.notifyEmail !== false && s.askEmail !== "hide" && (s.register ?? "off") !== "off", message: s.message || DEFAULT_GUEST_MESSAGE,
    };
  }, [s, g, pub, photos, view, studio]);
  useEffect(() => { if (ready) frame.current?.contentWindow?.postMessage({ type: "sp-face-preview", data }, window.location.origin); }, [ready, data]);

  // Another screen comes in softly.
  const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } frame.current?.animate([{ opacity: .5 }, { opacity: 1 }], { duration: 260, easing: "ease-out" }); }, [view]);

  return (
    <div className="mx-auto rounded-[34px] bg-[#17151F] p-[7px] shadow-[0_24px_50px_-24px_rgba(23,21,31,.55)] flex-none" style={{ width: W * scale + 14, height: H * scale + 14 }}>
      <div className="relative overflow-hidden rounded-[28px] bg-[#FAF4EB]" style={{ width: W * scale, height: H * scale }}>
        <iframe ref={frame} src={`/f/${encodeURIComponent(token || "sample")}?preview=host`} title="What guests see" tabIndex={-1}
          style={{ width: W, height: H, border: 0, transform: `scale(${scale})`, transformOrigin: "0 0", display: "block" }} />
      </div>
    </div>
  );
}

type Props = PhoneData & { views: View[]; view: View; onView: (v: View) => void };
const Pick = ({ views, view, onView }: Pick<Props, "views" | "view" | "onView">) => views.length < 2 ? null : (
  <div className="fs-pvs" role="radiogroup" aria-label="Screen of the phone">{views.map(v => <button key={v} type="button" role="radio" aria-checked={v === view} onClick={() => onView(v)}>{VIEW_NAME[v]}</button>)}</div>
);

/** As big as fits: no wider than the column, no higher than the window. */
export function PhoneSide(p: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  useLayoutEffect(() => {
    const el = box.current; if (!el) return;
    const size = () => { const r = el.getBoundingClientRect(); setScale(Math.max(0.4, Math.min(0.74, (r.width - 14) / W, (r.height - 110) / H))); };
    size(); const o = new ResizeObserver(size); o.observe(el); return () => o.disconnect();
  }, []);
  return (
    <aside aria-label="What guests see" className="hidden min-[75rem]:flex flex-col min-h-0 pt-[22px] pb-4 pr-5 pl-1">
      <div ref={box} className="flex-1 min-h-0 w-full flex flex-col items-center gap-3">
        {scale > 0 && <Frame {...p} scale={scale} />}
        <Pick {...p} />
        <p className="text-[12px] leading-4 text-[#6B6680] text-center">A sample. Nothing here is saved or sent.</p>
      </div>
    </aside>
  );
}

/** Smaller screens: over the page, behind the Preview button. */
export function PhoneSheet({ onClose, ...p }: Props & { onClose: () => void }) {
  useBackClose(true, onClose);
  const close = useRef<HTMLButtonElement>(null);
  const [scale] = useState(() => Math.max(0.42, Math.min(0.85, (window.innerWidth - 46) / W, (window.innerHeight - 190) / H)));
  useEffect(() => {
    const was = document.activeElement as HTMLElement | null; close.current?.focus();
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k); return () => { window.removeEventListener("keydown", k); was?.focus?.(); };
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label="What guests see" className="fs fixed inset-0 z-[60] bg-[#17151F]/60 backdrop-blur-sm flex flex-col items-center justify-center gap-3 p-4" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <Frame {...p} scale={scale} />
      <Pick {...p} />
      <button ref={close} type="button" onClick={onClose} className="h-11 px-5 rounded-full bg-white text-[14px] font-bold text-[#17151F] inline-flex items-center gap-2"><X className="w-4 h-4" aria-hidden />Close</button>
    </div>
  );
}
