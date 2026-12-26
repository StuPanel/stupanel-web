"use client";
/**
 * A small picture of the studio's own Home page in one look: its name, first photo, words, colours, fonts and layout.
 * Everything is measured against the card's width (cqw), so it looks the same at every size.
 */
import { fontByName, hasBangla, isScript, stackOf, type OwnFont } from "@/lib/site-fonts";
import { coloursOf, layoutOf, type SiteStyle } from "@/lib/site-style";
import { kitOf, type SiteFonts } from "@/lib/site-type";

export type CardStudio = { name: string; script: string; headline: string; photo?: string };
type Props = { theme: string; style?: SiteStyle; fonts?: SiteFonts; own?: OwnFont[]; studio: CardStudio };

/** The fonts a card draws with, for one stylesheet of all cards. */
export function cardFonts({ theme, style, fonts, own }: Omit<Props, "studio">) {
  const kit = kitOf(theme, style), pick = (ref: string | undefined, usual: string) => fontByName(ref, own) ?? fontByName(usual)!;
  return { kit, title: pick(fonts?.title?.font, kit.title), line: pick(fonts?.line?.font, kit.line), text: pick(fonts?.text?.font, kit.text) };
}

export function LookCard({ theme, style, fonts, own, studio }: Props) {
  const c = coloursOf(theme, style), l = layoutOf(theme, style), f = cardFonts({ theme, style, fonts, own });
  const full = l.hero === "full" || l.hero === "slides", bn = "Tiro Bangla", u = (n: number) => `${n}cqw`;
  const top = full ? "#FFFFFF" : c.ink, caps = (fonts?.title?.caps ?? f.kit.caps) && !isScript(f.title);
  const round = style?.corners === "round" || (!style?.corners && (theme === "holud" || theme === "cream"));
  const photo = { background: studio.photo ? `${c.ink} center 30%/cover url("${studio.photo}")` : `linear-gradient(150deg, ${c.ac}, ${c.dark})` };
  const link = <span style={{ width: u(6), height: u(0.7), background: "currentColor", opacity: 0.55, flex: "none" }} />;
  const button = <span style={{ width: u(10), height: u(4.2), background: c.btn, borderRadius: round ? 99 : 0, flex: "none" }} />;
  const burger = <span style={{ width: u(5), height: u(2.4), borderTop: `${u(0.5)} solid`, borderBottom: `${u(0.5)} solid`, flex: "none" }} />;
  const name = <span style={{ fontFamily: stackOf(f.title, bn), fontSize: u(4.2), lineHeight: 1.2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0, textTransform: caps && !hasBangla(studio.name) ? "uppercase" : "none" }}>{studio.name}</span>;
  const row: React.CSSProperties = { display: "flex", alignItems: "center", gap: u(2.4) };
  const header = (
    <div style={{ color: top, padding: `${u(3)} ${u(4)}`, position: full ? "absolute" : "relative", inset: full ? "0 0 auto" : undefined, zIndex: 2 }}>
      {l.head === "stack"
        ? <div style={{ ...row, flexDirection: "column", gap: u(1.8) }}><span style={{ ...row, maxWidth: "100%" }}>{name}</span><span style={row}>{link}{link}{link}{button}</span></div>
        : l.head === "left"
          ? <div style={{ ...row, justifyContent: "space-between", flexDirection: l.flip.head ? "row-reverse" : "row" }}>{name}<span style={row}>{link}{link}{link}{button}</span></div>
          : l.flip.head
          ? <div style={{ display: "grid", gridTemplateColumns: "1fr minmax(0,auto) 1fr", alignItems: "center", gap: u(2) }}><span style={row}>{button}</span><span style={{ ...row, minWidth: 0 }}>{name}</span><span style={{ ...row, justifyContent: "flex-end" }}>{burger}</span></div>
          : <div style={{ display: "grid", gridTemplateColumns: "1fr minmax(0,auto) 1fr", alignItems: "center", gap: u(2) }}><span style={row}>{l.head === "min" ? burger : <>{link}{link}</>}</span><span style={{ ...row, minWidth: 0 }}>{name}</span><span style={{ ...row, justifyContent: "flex-end" }}>{l.head !== "min" && link}{button}</span></div>}
    </div>
  );
  const long = Math.max(8, ...studio.headline.split(/\s+/).map(w => w.length)), wide = l.hero === "mid" || full;
  const size = Math.min(wide ? 10 : 8.4, (wide ? 88 : 38) / (long * (caps ? 0.86 : 0.6)));
  const text = (
    <div style={{ minWidth: 0, color: full ? "#FFFFFF" : c.ink, textAlign: l.hero === "mid" ? "center" : l.hero === "full" && l.flip.hero ? "right" : "left" }}>
      <span style={{ display: "block", fontFamily: stackOf(f.line, bn), fontSize: u(isScript(f.line) ? 6 : 3.6), lineHeight: 1.1, color: full ? "#FFFFFF" : c.sc, whiteSpace: "nowrap", overflow: "hidden" }}>{studio.script}</span>
      <span style={{ fontFamily: stackOf(f.title, bn), fontWeight: fonts?.title?.weight ?? f.kit.weight, fontSize: u(size), lineHeight: 1.08, marginTop: u(0.6), textTransform: caps && !hasBangla(studio.headline) ? "uppercase" : "none", display: "-webkit-box", WebkitLineClamp: l.hero === "mid" ? 1 : 2, WebkitBoxOrient: "vertical", overflow: "hidden" } as React.CSSProperties}>{studio.headline}</span>
      {l.hero !== "mid" && <span style={{ display: "flex", justifyContent: l.hero === "full" && l.flip.hero ? "flex-end" : "flex-start", marginTop: u(3) }}>{button}</span>}
    </div>
  );
  const pic = (st: React.CSSProperties) => <div style={{ ...photo, ...st }} />;
  return (
    <span aria-hidden="true" className="block w-full rounded-[10px] overflow-hidden border border-[#E4E0EC]" style={{ containerType: "inline-size" }}>
      <span style={{ display: "flex", flexDirection: "column", height: u(66), background: c.bg, position: "relative", overflow: "hidden" }}>
        {header}
        {full ? <div style={{ position: "absolute", inset: 0 }}>{pic({ position: "absolute", inset: 0 })}<div style={{ position: "absolute", inset: 0, background: "linear-gradient(rgba(0,0,0,.4), transparent 34%, rgba(0,0,0,.7))" }} /><div style={{ position: "absolute", left: u(4), right: u(4), bottom: u(4) }}>{text}</div></div>
          : l.hero === "split" ? <div style={{ flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: "1fr 1fr", alignItems: "center" }}><div style={{ padding: l.flip.hero ? `0 ${u(4)} ${u(3)} ${u(3)}` : `0 ${u(3)} ${u(3)} ${u(4)}`, minWidth: 0, order: l.flip.hero ? 1 : 0 }}>{text}</div>{pic({ alignSelf: "stretch", borderRadius: theme === "holud" ? (l.flip.hero ? `0 0 ${u(6)} 0` : `0 0 0 ${u(6)}`) : 0 })}</div>
          : l.hero === "mid" ? <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: l.flip.hero ? "column-reverse" : "column", gap: u(3), padding: l.flip.hero ? `0 ${u(4)} ${u(3)}` : `0 ${u(4)}` }}>{text}{pic({ flex: 1, borderRadius: round ? u(2.5) : 0 })}</div>
          : <div style={{ flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: l.flip.hero ? "1fr 1.3fr" : "1.3fr 1fr", gap: u(4), alignItems: "center", padding: `0 ${u(4)} ${u(5)}` }}>{l.flip.hero && text}{pic({ height: "100%", borderRadius: u(round ? 2.5 : 0.5) })}{!l.flip.hero && text}</div>}
        <span style={{ height: u(4), marginTop: "auto", background: c.dark, flex: "none", position: "relative", zIndex: 2 }} />
      </span>
    </span>
  );
}
