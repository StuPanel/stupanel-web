"use client";
/** Screens that only the studio's settings show in their phone: one opened photo with the watermark, the email, the WhatsApp message. */
import { facePhotoUrl, type FacePhoto } from "@/lib/face";

export type PreviewMark = { logo: string; text: string; pos: string; x: number | null; y: number | null; size: number; strength: number };

/** The mark over a photo: the same place and size sums as the watermarked photo itself. The parent is a size container. */
export function MarkOver({ m }: { m: PreviewMark }) {
  const x = m.x != null && m.y != null ? m.x : m.pos[1] === "l" ? 0 : m.pos[1] === "r" ? 100 : 50;
  const y = m.x != null && m.y != null ? m.y : m.pos[0] === "t" ? 0 : m.pos[0] === "b" ? 100 : 50;
  const at: React.CSSProperties = { position: "absolute", left: `${x}%`, top: `${y}%`, transform: `translate(-${x}%, -${y}%)`, opacity: m.strength / 100, pointerEvents: "none" };
  return m.logo
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={m.logo} alt="" style={{ ...at, width: `${m.size}cqw`, height: "auto", maxHeight: "40cqw", objectFit: "contain" }} />
    : <span style={{ ...at, fontSize: `${(m.size * 0.1267).toFixed(2)}cqw`, fontWeight: 700, lineHeight: 1, color: "#fff", whiteSpace: "nowrap", textShadow: "0 0 .3cqw rgba(0,0,0,.6)" }}>{m.text}</span>;
}

const btn: React.CSSProperties = { height: 50, padding: "0 24px", borderRadius: 18, fontSize: 16, fontWeight: 700, color: "#fff", display: "inline-flex", alignItems: "center" };
export function OnePhoto({ photo, mark, download, share }: { photo?: FacePhoto; mark?: PreviewMark | null; download: boolean; share: boolean }) {
  return (
    <div style={{ position: "absolute", inset: 0, background: "#121019", display: "flex", flexDirection: "column", justifyContent: "center" }}>
      <div style={{ position: "relative", containerType: "inline-size", width: "100%" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {photo && <img src={facePhotoUrl(photo, 1200)} alt="" referrerPolicy="no-referrer" style={{ width: "100%", maxHeight: 620, objectFit: "cover", display: "block" }} />}
        {mark && <MarkOver m={mark} />}
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 34, display: "flex", gap: 10, justifyContent: "center" }}>
        {download && <span style={{ ...btn, background: "var(--v)" }}>Download</span>}
        {share && <span style={{ ...btn, background: "rgba(255,255,255,.18)" }}>Share</span>}
        {!download && !share && <span style={{ color: "rgba(255,255,255,.75)", fontSize: 15, fontWeight: 600 }}>Guests can look, not save</span>}
      </div>
    </div>
  );
}

export function MailScreen({ on, studio, title, photo }: { on: boolean; studio: string; title: string; photo?: FacePhoto }) {
  return (
    <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", justifyContent: "center", gap: 18, padding: 20 }}>
      {on ? (
        <div style={{ background: "#fff", borderRadius: 24, overflow: "hidden", boxShadow: "0 20px 44px -26px rgba(23,21,31,.4)" }}>
          <p style={{ padding: "16px 20px", fontWeight: 700, fontSize: 16 }}>{studio}</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {photo && <img src={facePhotoUrl(photo, 900)} alt="" referrerPolicy="no-referrer" style={{ width: "100%", height: 210, objectFit: "cover", display: "block" }} />}
          <div style={{ padding: "22px 20px 24px", display: "grid", gap: 12 }}>
            <p style={{ fontSize: 23, fontWeight: 800, letterSpacing: "-.02em" }}>Your photos are ready</p>
            <p style={{ fontSize: 16, lineHeight: 1.5 }}>Hi Rana, we found 12 photos of you from {title}.</p>
            <span className="gf-cta" style={{ marginTop: 4 }}>See my photos</span>
          </div>
        </div>
      ) : <p style={{ textAlign: "center", fontSize: 17, fontWeight: 700, lineHeight: 1.5, padding: 20 }}>No guest is emailed now.</p>}
    </div>
  );
}

export function WaScreen({ text, studio, title }: { text: string; studio: string; title: string }) {
  const word: Record<string, string> = { "{name}": "Rana", "{event}": title, "{count}": "12 photos", "{studio}": studio, "{link}": `${typeof window === "undefined" ? "" : window.location.host}/f/x7Kd2…` };
  return (
    <div style={{ position: "absolute", inset: 0, background: "#E9E2D8", padding: "90px 20px 20px" }}>
      <p style={{ marginLeft: 34, background: "#DCF7C5", color: "#17151F", borderRadius: "20px 20px 6px 20px", padding: "14px 16px", fontSize: 16.5, lineHeight: 1.5, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{text.replace(/\{(name|event|count|studio|link)\}/gi, m => word[m.toLowerCase()] ?? m)}</p>
    </div>
  );
}
