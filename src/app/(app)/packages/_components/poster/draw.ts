/**
 * The package poster, drawn on a canvas (Faisal 8/9-DEC-2026). The same drawing is the live preview and the file
 * that is downloaded, so what the studio sees is what it gets. Everything is laid out on a 1080-wide grid and
 * scaled for the size (tall 1080×1920, square 1080×1080, A4 2480×3508).
 *
 * Layout rules
 * - Header: the leading run of studio / photo / package name sits on the photo (layouts "On top" and "Full photo").
 * - Price, phone/address and QR next to each other in the list share one card (price left, QR right).
 * - The poster arranges itself: when the parts do not fit, the text gets smaller (down to 62 %), then the
 *   team list is cut ("+2 more days").
 */
import type { CoverFocus } from "@/lib/cover-focus";

export const POSTER_PARTS = ["studio", "photo", "name", "team", "gets", "price", "contact", "qr", "note"] as const;
export type PosterPart = (typeof POSTER_PARTS)[number];
export type PosterSize = "tall" | "square" | "a4";
export type PosterDesign = {
  layout: "top" | "full" | "beside" | "none";
  parts: { id: PosterPart; on: boolean }[];
  note: string;
  theme: "forest" | "sand" | "white" | "wine" | "navy" | "custom";
  color: string;
  font: "modern" | "classic" | "bold";
  corners: "round" | "soft" | "square";
  text: "s" | "m" | "l";
  size: PosterSize;
  mark: boolean;
};
export const DEFAULT_DESIGN: PosterDesign = {
  layout: "top", parts: POSTER_PARTS.map(id => ({ id, on: id !== "note" })), note: "",
  theme: "forest", color: "#0F3B33", font: "modern", corners: "round", text: "m", size: "tall", mark: true,
};

/** One block of the team list: days with the same team, and each place's people. */
export type TeamRow = { days: string[]; places: { side: "bride" | "groom" | null; text: string }[] };

export type PosterContent = {
  studio: { name: string; logo: CanvasImageSource | null };
  photo: { img: CanvasImageSource & { width: number; height: number }; focus: CoverFocus } | null;
  kicker: string;
  name: string;
  team: TeamRow[];
  gets: string;
  price: string | null;
  phone: string | null;
  address: string | null;
  qr: HTMLCanvasElement | null;
  /** Comparison poster: the columns (each a package). */
  columns?: { name: string; price: string | null; lines: string[] }[];
};

export const SIZES: Record<PosterSize, { w: number; h: number; label: string; out: number }> = {
  tall: { w: 1080, h: 1920, label: "Tall · for phones and stories", out: 1080 },
  square: { w: 1080, h: 1080, label: "Square · for Facebook and Instagram posts", out: 1080 },
  a4: { w: 1080, h: Math.round((1080 * 3508) / 2480), label: "A4 · to print", out: 2480 },
};

type Theme = { bg: string; head1: string; head2: string; ink: string; soft: string; accent: string; card: string; line: string; chip: string; dark: boolean };
const THEMES: Record<Exclude<PosterDesign["theme"], "custom">, Theme> = {
  forest: { bg: "#0B2F29", head1: "#2F7A68", head2: "#0F3B33", ink: "#FFFFFF", soft: "rgba(255,255,255,.74)", accent: "#8FE3C9", card: "rgba(255,255,255,.08)", line: "rgba(255,255,255,.16)", chip: "rgba(255,255,255,.10)", dark: true },
  sand: { bg: "#FBF6EC", head1: "#C9A46A", head2: "#7A5A2B", ink: "#2B2117", soft: "#6E5E49", accent: "#8A6526", card: "#FFFFFF", line: "#EADFCB", chip: "#F3EADB", dark: false },
  white: { bg: "#FFFFFF", head1: "#3A4A47", head2: "#141A19", ink: "#15181A", soft: "#5B6366", accent: "#0F7A62", card: "#F4F6F6", line: "#E3E7E7", chip: "#EEF2F1", dark: false },
  wine: { bg: "#3A0F1E", head1: "#8C3550", head2: "#3A0F1E", ink: "#FFFFFF", soft: "rgba(255,255,255,.74)", accent: "#F4B6C6", card: "rgba(255,255,255,.08)", line: "rgba(255,255,255,.16)", chip: "rgba(255,255,255,.10)", dark: true },
  navy: { bg: "#0E1C40", head1: "#3C5A9A", head2: "#0E1C40", ink: "#FFFFFF", soft: "rgba(255,255,255,.74)", accent: "#A9C6FF", card: "rgba(255,255,255,.08)", line: "rgba(255,255,255,.16)", chip: "rgba(255,255,255,.10)", dark: true },
};
export const THEME_SWATCH: Record<Exclude<PosterDesign["theme"], "custom">, { fill: string; label: string }> = {
  forest: { fill: "#0F3B33", label: "Forest" }, sand: { fill: "#E9DCC3", label: "Sand" }, white: { fill: "#F7F8F8", label: "White" },
  wine: { fill: "#5B1730", label: "Wine" }, navy: { fill: "#1B2D5C", label: "Navy" },
};

const hex = (h: string) => { const m = /^#([0-9a-f]{6})$/i.exec(h); const n = m ? parseInt(m[1], 16) : 0x0f3b33; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const toHex = (c: number[]) => `#${c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("")}`;
const mix = (a: string, b: string, t: number) => { const x = hex(a), y = hex(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); };
const lum = (h: string) => { const [r, g, b] = hex(h).map(v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

export function themeOf(d: Pick<PosterDesign, "theme" | "color">): Theme {
  if (d.theme !== "custom") return THEMES[d.theme];
  const c = /^#[0-9a-f]{6}$/i.test(d.color) ? d.color : "#0F3B33";
  if (lum(c) < 0.32) {
    return { bg: mix(c, "#000000", 0.25), head1: mix(c, "#FFFFFF", 0.22), head2: c, ink: "#FFFFFF", soft: "rgba(255,255,255,.74)", accent: mix(c, "#FFFFFF", 0.62), card: "rgba(255,255,255,.08)", line: "rgba(255,255,255,.16)", chip: "rgba(255,255,255,.10)", dark: true };
  }
  return { bg: mix(c, "#FFFFFF", 0.88), head1: c, head2: mix(c, "#000000", 0.4), ink: "#17151F", soft: "#555060", accent: mix(c, "#000000", 0.38), card: "#FFFFFF", line: mix(c, "#FFFFFF", 0.7), chip: mix(c, "#FFFFFF", 0.8), dark: false };
}

const FALLBACK = 'system-ui, -apple-system, "Segoe UI", "Noto Sans Bengali", sans-serif';
let SANS = `"Plus Jakarta Sans", ${FALLBACK}`;
/** The app loads Plus Jakarta Sans under a made-up name (next/font); pass that name here before drawing. */
export function setPosterFont(family: string) {
  const f = family.trim();
  if (f) SANS = `${f}, ${FALLBACK}`;
}
const SERIF = 'Georgia, "Times New Roman", "Noto Serif", "Noto Serif Bengali", serif';
const head = (font: PosterDesign["font"], px: number) => (font === "classic" ? `700 ${px}px ${SERIF}` : `800 ${px}px ${SANS}`);
const body = (w: number, px: number) => `${w} ${px}px ${SANS}`;
const RADIUS = { round: 40, soft: 22, square: 0 } as const;
const TEXT = { s: 0.9, m: 1, l: 1.12 } as const;

function rr(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const k = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath();
  c.moveTo(x + k, y); c.arcTo(x + w, y, x + w, y + h, k); c.arcTo(x + w, y + h, x, y + h, k); c.arcTo(x, y + h, x, y, k); c.arcTo(x, y, x + w, y, k);
  c.closePath();
}

/** Lines that fit the width (a long word is cut with "…"); at most `max` lines, the last one ends in "…" when cut. */
export function wrap(c: CanvasRenderingContext2D, text: string, width: number, max: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (c.measureText(next).width <= width) line = next;
      else if (!line) { let w = word; while (w.length > 1 && c.measureText(`${w}…`).width > width) w = w.slice(0, -1); line = `${w}…`; }
      else { out.push(line); line = c.measureText(word).width <= width ? word : (() => { let w = word; while (w.length > 1 && c.measureText(`${w}…`).width > width) w = w.slice(0, -1); return `${w}…`; })(); }
    }
    out.push(line);
  }
  const lines = out.filter((l, i) => l || i < out.length - 1);
  if (lines.length > max) { lines.length = max; let l = lines[max - 1]; while (l.length > 1 && c.measureText(`${l}…`).width > width) l = l.slice(0, -1); lines[max - 1] = `${l.replace(/[\s,·]+$/, "")}…`; }
  return lines;
}

/** Draw a photo into a box like CSS object-fit: cover, keeping the focus point (x/y in %) and zoom. */
function drawCover(c: CanvasRenderingContext2D, img: CanvasImageSource & { width: number; height: number }, f: CoverFocus, x: number, y: number, w: number, h: number) {
  const iw = img.width || 1, ih = img.height || 1;
  const s = Math.max(w / iw, h / ih) * Math.max(1, f.z || 1);
  const dw = iw * s, dh = ih * s;
  const dx = x + (w - dw) * ((f.x ?? 50) / 100), dy = y + (h - dh) * ((f.y ?? 50) / 100);
  c.drawImage(img, dx, dy, dw, dh);
}

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase() ?? "").join("") || "S";

type Ctx = { c: CanvasRenderingContext2D; d: PosterDesign; t: Theme; k: number; r: number; content: PosterContent; onPhoto: boolean };
type Block = { id: PosterPart | "card"; h: (w: number) => number; draw: (x: number, y: number, w: number) => void };

function studioChip(x: Ctx, px: number, py: number, light: boolean) {
  const { c, content, k } = x;
  const sz = 64 * k;
  c.save();
  c.beginPath(); c.arc(px + sz / 2, py + sz / 2, sz / 2, 0, Math.PI * 2); c.closePath();
  c.fillStyle = light ? "#FFFFFF" : x.t.chip; c.fill();
  if (content.studio.logo) { c.clip(); const l = content.studio.logo as CanvasImageSource & { width: number; height: number }; drawCover(c, l, { x: 50, y: 50, z: 1 }, px, py, sz, sz); }
  else { c.fillStyle = light ? "#17151F" : x.t.ink; c.font = body(800, 24 * k); c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(initials(content.studio.name), px + sz / 2, py + sz / 2 + 1); }
  c.restore();
  c.fillStyle = light ? "#FFFFFF" : x.t.ink; c.font = body(700, 30 * k); c.textAlign = "left"; c.textBaseline = "middle";
  const name = wrap(c, content.studio.name || "Your studio", 700, 1)[0];
  c.fillText(name, px + sz + 18 * k, py + sz / 2 + 1);
}

/** Package name with its small line above ("Wedding package"). Returns the height used. */
function nameBlock(x: Ctx, px: number, py: number, w: number, light: boolean, draw: boolean) {
  const { c, k, d, content } = x;
  let y = py;
  c.textAlign = "left"; c.textBaseline = "alphabetic";
  if (content.kicker) {
    c.font = body(700, 26 * k);
    if (draw) { c.fillStyle = light ? "rgba(255,255,255,.86)" : x.t.accent; c.fillText(content.kicker, px, y + 26 * k); }
    y += 40 * k;
  }
  const size = (d.font === "bold" ? 84 : 80) * k;
  c.font = head(d.font, size);
  const text = d.font === "bold" ? content.name.toUpperCase() : content.name;
  const lines = wrap(c, text, w, 2);
  for (const l of lines) {
    if (draw) { c.fillStyle = light ? "#FFFFFF" : x.t.ink; c.fillText(l, px, y + size * 0.9); }
    y += size * 1.06;
  }
  return y - py;
}

function iconChip(x: Ctx, px: number, py: number, label: string) {
  const { c, k } = x;
  const s = 60 * k;
  rr(c, px, py, s, s, Math.min(x.r, 18) * k); c.fillStyle = x.t.chip; c.fill();
  c.fillStyle = x.t.accent; c.font = body(800, 26 * k); c.textAlign = "center"; c.textBaseline = "middle";
  c.fillText(label, px + s / 2, py + s / 2 + 1);
  c.textAlign = "left";
}

function rowBlock(x: Ctx, chip: string, title: string, lines: { label?: string; text: string }[], maxLines = 3): Block {
  const { c, k } = x;
  const tx = 84 * k;
  const measure = (w: number) => {
    c.font = body(700, 32 * k);
    const tl = wrap(c, title, w - tx, 2);
    let h = tl.length * 40 * k;
    for (const l of lines) {
      if (l.label) h += 34 * k;
      c.font = body(500, 27 * k);
      h += wrap(c, l.text, w - tx, maxLines).length * 36 * k;
    }
    return { tl, h: Math.max(h, 60 * k) };
  };
  return {
    id: "team",
    h: w => measure(w).h,
    draw: (px, py, w) => {
      const { tl } = measure(w);
      iconChip(x, px, py, chip);
      let y = py;
      c.textBaseline = "alphabetic"; c.textAlign = "left";
      c.font = body(700, 32 * k); c.fillStyle = x.t.ink;
      for (const l of tl) { c.fillText(l, px + tx, y + 31 * k); y += 40 * k; }
      for (const l of lines) {
        if (l.label) { c.font = body(700, 23 * k); c.fillStyle = l.label.startsWith("Groom") ? (x.t.dark ? "#9CC6F2" : "#1F5C99") : (x.t.dark ? "#F3A8B6" : "#B42335"); c.fillText(l.label, px + tx, y + 26 * k); y += 34 * k; }
        c.font = body(500, 27 * k); c.fillStyle = x.t.soft;
        for (const s of wrap(c, l.text, w - tx, maxLines)) { c.fillText(s, px + tx, y + 27 * k); y += 36 * k; }
      }
    },
  };
}

function teamBlocks(x: Ctx, rows: TeamRow[], keep: number): Block[] {
  const shown = rows.slice(0, keep);
  const out = shown.map((r, i) => {
    const two = r.places.length === 2;
    const title = `${r.days.join(" · ")}${two ? " · two homes" : ""}`;
    const lines = two
      ? r.places.map(p => ({ label: p.side === "groom" ? "Groom's side" : "Bride's side", text: p.text || "Team to be set" }))
      : [{ text: r.places[0]?.text || "Team to be set" }];
    return rowBlock(x, String(i + 1), title, lines);
  });
  if (rows.length > keep) {
    const more = rows.slice(keep).reduce((n, r) => n + r.days.length, 0);
    out.push({ id: "team", h: () => 40 * x.k, draw: (px, py) => { x.c.font = body(600, 26 * x.k); x.c.fillStyle = x.t.soft; x.c.textBaseline = "alphabetic"; x.c.fillText(`+ ${more} more ${more === 1 ? "day" : "days"}`, px + 84 * x.k, py + 28 * x.k); } });
  }
  return out;
}

/** Price, phone/address and QR (any of them) in one card. */
function cardBlock(x: Ctx, ids: PosterPart[]): Block {
  const { c, k, content } = x;
  const hasPrice = ids.includes("price") && !!content.price;
  const hasContact = ids.includes("contact") && !!(content.phone || content.address);
  const hasQr = ids.includes("qr") && !!content.qr;
  const pad = 36 * k;
  const qsOf = (w: number) => Math.min(210 * k, Math.max(150 * k, w * 0.3));
  // A narrow card (the "Beside" column) puts the QR under the price instead of next to it.
  const below = (w: number) => hasQr && w < 620 * k;
  const left = (w: number) => {
    const qs = qsOf(w);
    const lw = w - pad * 2 - (hasQr && !below(w) ? qs + 28 * k : 0);
    const parts: { font: string; color: string; text: string; lh: number }[] = [];
    if (hasPrice) {
      parts.push({ font: body(600, 25 * k), color: x.t.soft, text: "Package price", lh: 36 * k });
      // The price shrinks to fit its side of the card (long amounts, narrow columns).
      let px = 70 * k;
      c.font = head(x.d.font === "classic" ? "classic" : "modern", px);
      while (px > 30 * k && c.measureText(content.price!).width > lw) { px -= 2 * k; c.font = head(x.d.font === "classic" ? "classic" : "modern", px); }
      parts.push({ font: c.font, color: x.t.ink, text: content.price!, lh: px * 1.14 });
    }
    if (hasContact) {
      c.font = body(600, 25 * k);
      for (const t of [content.phone, content.address].filter(Boolean) as string[]) for (const l of wrap(c, t, lw, 2)) parts.push({ font: body(600, 25 * k), color: x.t.soft, text: l, lh: 34 * k });
    }
    if (!hasPrice && !hasContact && hasQr) parts.push({ font: body(600, 26 * k), color: x.t.soft, text: "Scan to see this package", lh: 36 * k });
    return { parts, h: parts.reduce((n, p) => n + p.lh, 0) };
  };
  return {
    id: "card",
    h: w => (below(w) ? left(w).h + (left(w).h ? 24 * k : 0) + qsOf(w) : Math.max(left(w).h, hasQr ? qsOf(w) : 0)) + pad * 2,
    draw: (px, py, w) => {
      const L = left(w);
      const qs = qsOf(w);
      const under = below(w);
      const h = (under ? L.h + (L.h ? 24 * k : 0) + qs : Math.max(L.h, hasQr ? qs : 0)) + pad * 2;
      rr(c, px, py, w, h, x.r * k); c.fillStyle = x.t.card; c.fill();
      if (!x.t.dark) { c.strokeStyle = x.t.line; c.lineWidth = 2 * k; c.stroke(); }
      let y = under ? py + pad : py + pad + (h - pad * 2 - L.h) / 2;
      c.textAlign = "left"; c.textBaseline = "alphabetic";
      for (const p of L.parts) { c.font = p.font; c.fillStyle = p.color; c.fillText(p.text, px + pad, y + p.lh * 0.8); y += p.lh; }
      if (hasQr) {
        const qx = under ? px + pad : px + w - pad - qs, qy = under ? py + h - pad - qs : py + (h - qs) / 2;
        rr(c, qx, qy, qs, qs, Math.min(x.r, 20) * k); c.fillStyle = "#FFFFFF"; c.fill();
        const m = 16 * k; c.imageSmoothingEnabled = false; c.drawImage(content.qr!, qx + m, qy + m, qs - m * 2, qs - m * 2); c.imageSmoothingEnabled = true;
      }
    },
  };
}

function textBlock(x: Ctx, id: PosterPart, text: string, opts: { px: number; weight: number; color: string; max: number; bar?: boolean }): Block {
  const { c, k } = x;
  const inset = opts.bar ? 28 * k : 0;
  const lines = (w: number) => { c.font = body(opts.weight, opts.px * k); return wrap(c, text, w - inset, opts.max); };
  return {
    id,
    h: w => lines(w).length * opts.px * 1.34 * k,
    draw: (px, py, w) => {
      const ls = lines(w);
      if (opts.bar) { rr(c, px, py + 4 * k, 6 * k, ls.length * opts.px * 1.34 * k - 8 * k, 3 * k); c.fillStyle = x.t.accent; c.fill(); }
      c.font = body(opts.weight, opts.px * k); c.fillStyle = opts.color; c.textAlign = "left"; c.textBaseline = "alphabetic";
      ls.forEach((l, i) => c.fillText(l, px + inset, py + (i + 0.82) * opts.px * 1.34 * k));
    },
  };
}

/** The blocks of the body, in the studio's order (header parts left out). */
function bodyBlocks(x: Ctx, order: PosterPart[], keepRows: number): Block[] {
  const { content, k, c } = x;
  const out: Block[] = [];
  for (let i = 0; i < order.length; i++) {
    const id = order[i];
    if (id === "price" || id === "contact" || id === "qr") {
      const run: PosterPart[] = [];
      while (i < order.length && ["price", "contact", "qr"].includes(order[i])) run.push(order[i++]);
      i--;
      const any = (run.includes("price") && content.price) || (run.includes("contact") && (content.phone || content.address)) || (run.includes("qr") && content.qr);
      if (any) out.push(cardBlock(x, run));
      continue;
    }
    if (id === "studio") out.push({ id, h: () => 64 * k, draw: (px, py) => studioChip(x, px, py, false) });
    if (id === "name") out.push({ id, h: w => nameBlock(x, 0, 0, w, false, false), draw: (px, py, w) => nameBlock(x, px, py, w, false, true) });
    if (id === "team" && content.team.length) out.push(...teamBlocks(x, content.team, keepRows));
    if (id === "gets" && content.gets) out.push(rowBlock(x, "✓", "You get", [{ text: content.gets }], 3));
    if (id === "note" && x.d.note.trim()) out.push(textBlock(x, "note", x.d.note.trim(), { px: 30, weight: 600, color: x.t.ink, max: 3, bar: true }));
  }
  void c;
  return out;
}

function stack(blocks: Block[], w: number, gap: number) {
  return blocks.reduce((n, b, i) => n + b.h(w) + (i ? gap : 0), 0);
}

/**
 * Draw the poster on `canvas` (its size is set here). `scale` = canvas pixels per 1080-grid unit
 * (1 for the preview of tall/square, 2480/1080 for an A4 file).
 */
export function drawPoster(canvas: HTMLCanvasElement, d: PosterDesign, content: PosterContent, scale = 1) {
  const size = SIZES[d.size];
  const W = size.w, H = size.h;
  canvas.width = Math.round(W * scale); canvas.height = Math.round(H * scale);
  const c = canvas.getContext("2d");
  if (!c) return;
  c.setTransform(scale, 0, 0, scale, 0, 0);
  c.imageSmoothingQuality = "high";
  const t = themeOf(d);
  const pad = 72;
  const order = d.parts.filter(p => p.on).map(p => p.id);
  const photoOn = d.layout !== "none" && order.includes("photo");
  const layout = photoOn ? d.layout : "none";
  const markH = d.mark ? 54 : 0;

  // Background
  c.fillStyle = t.bg; c.fillRect(0, 0, W, H);

  // Header run: studio / photo / name at the start of the list sit on the photo.
  const headRun: PosterPart[] = [];
  if (layout === "top" || layout === "full") for (const id of order) { if (id === "studio" || id === "photo" || id === "name") headRun.push(id); else break; }
  const rest = order.filter(id => id !== "photo" && !headRun.includes(id));

  let x0 = pad, x1 = W - pad, top = pad;
  const bottom = H - pad - markH;
  const photoBox = (bx: number, by: number, bw: number, bh: number) => {
    c.save();
    c.beginPath(); c.rect(bx, by, bw, bh); c.clip();
    if (content.photo) drawCover(c, content.photo.img, content.photo.focus, bx, by, bw, bh);
    else { const g = c.createLinearGradient(bx, by, bx + bw, by + bh); g.addColorStop(0, t.head1); g.addColorStop(1, t.head2); c.fillStyle = g; c.fillRect(bx, by, bw, bh); }
    c.restore();
  };

  const base = TEXT[d.text];
  // The poster arranges itself: text grows to use free space (up to 1.3×), shrinks to 90 % before the team
  // list is cut ("+2 more days"), and only goes smaller (62 %) when even two days do not fit.
  const fit = (avail: number, w: number, extra: (k: number) => number) => {
    const all = Math.max(1, content.team.length);
    const tries: { f: number; keep: number }[] = [];
    for (let f = Math.min(1.3, base * 1.3); f >= 0.9 - 1e-9; f -= 0.04) tries.push({ f, keep: all });
    for (let keep = all - 1; keep >= Math.min(2, all); keep--) tries.push({ f: 0.9, keep });
    for (let f = 0.86; f >= 0.62 - 1e-9; f -= 0.04) for (let keep = Math.min(2, all); keep >= 1; keep--) tries.push({ f, keep });
    for (const { f, keep } of tries) {
      const x: Ctx = { c, d, t, k: f, r: RADIUS[d.corners], content, onPhoto: false };
      const blocks = bodyBlocks(x, rest, keep);
      const gap = 34 * f;
      if (stack(blocks, w, gap) + extra(f) <= avail) return { x, blocks, gap };
    }
    const x: Ctx = { c, d, t, k: 0.62, r: RADIUS[d.corners], content, onPhoto: false };
    return { x, blocks: bodyBlocks(x, rest, 1), gap: 34 * 0.62 };
  };

  if (layout === "top") {
    const ph = Math.round(H * (d.size === "square" ? 0.42 : 0.4));
    photoBox(0, 0, W, ph);
    const g = c.createLinearGradient(0, ph * 0.35, 0, ph); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.62)"); c.fillStyle = g; c.fillRect(0, 0, W, ph);
    const hx: Ctx = { c, d, t, k: base, r: RADIUS[d.corners], content, onPhoto: true };
    if (headRun.includes("studio")) { const tg = c.createLinearGradient(0, 0, 0, 200); tg.addColorStop(0, "rgba(0,0,0,.35)"); tg.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = tg; c.fillRect(0, 0, W, 200); studioChip(hx, pad, pad - 16, true); }
    if (headRun.includes("name")) { const nh = nameBlock(hx, 0, 0, W - pad * 2, true, false); nameBlock(hx, pad, ph - pad + 16 - nh, W - pad * 2, true, true); }
    top = ph + 56;
  } else if (layout === "full") {
    photoBox(0, 0, W, H);
    const [r, g2, b] = hex(t.bg.startsWith("#") ? t.bg : "#0B2F29");
    const g = c.createLinearGradient(0, H * 0.18, 0, H); g.addColorStop(0, `rgba(${r},${g2},${b},0)`); g.addColorStop(0.42, `rgba(${r},${g2},${b},.88)`); g.addColorStop(1, `rgba(${r},${g2},${b},1)`); c.fillStyle = g; c.fillRect(0, 0, W, H);
    const tg = c.createLinearGradient(0, 0, 0, 220); tg.addColorStop(0, "rgba(0,0,0,.35)"); tg.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = tg; c.fillRect(0, 0, W, 220);
    const hx: Ctx = { c, d, t, k: base, r: RADIUS[d.corners], content, onPhoto: true };
    if (headRun.includes("studio")) studioChip(hx, pad, pad - 16, true);
    top = Math.round(H * (d.size === "square" ? 0.3 : 0.36));
    // The name and the body sit at the bottom, over the darker part (in the theme's own colours).
    const nameH = (f: number) => (headRun.includes("name") ? nameBlock({ ...hx, k: f }, 0, 0, W - pad * 2, false, false) + 30 * f : 0);
    const { x, blocks, gap } = fit(bottom - top, W - pad * 2, nameH);
    let y = bottom - (stack(blocks, W - pad * 2, gap) + nameH(x.k));
    if (headRun.includes("name")) y += nameBlock({ ...hx, k: x.k }, pad, y, W - pad * 2, false, true) + 30 * x.k;
    for (const b of blocks) { b.draw(pad, y, W - pad * 2); y += b.h(W - pad * 2) + gap; }
    if (d.mark) mark(c, t, W, H, pad, true);
    return;
  } else if (layout === "beside") {
    const pw = Math.round(W * 0.42);
    photoBox(0, 0, pw, H);
    x0 = pw + 56; x1 = W - pad; top = pad;
  }

  // Body (top / beside / none)
  const w = x1 - x0;
  const { blocks, gap } = fit(bottom - top, w, () => 0);
  // Little content on a big poster: centre it in the space left (never above the start).
  const total = stack(blocks, w, gap);
  let y = layout === "none" || layout === "beside" ? top + Math.max(0, (bottom - top - total) / 2) : top + Math.max(0, Math.min(60, (bottom - top - total) / 2));
  for (const b of blocks) { b.draw(x0, y, w); y += b.h(w) + gap; }
  if (d.mark) mark(c, t, W, H, pad, false, layout === "beside" ? x0 + w / 2 : W / 2);
}

function mark(c: CanvasRenderingContext2D, t: Theme, W: number, H: number, pad: number, onDark: boolean, cx = W / 2) {
  c.font = body(600, 22); c.fillStyle = onDark && !t.dark ? "rgba(0,0,0,.55)" : t.soft; c.textAlign = "center"; c.textBaseline = "alphabetic";
  c.fillText("Made with StuPanel", cx, H - pad / 2 - 4);
  c.textAlign = "left";
  void pad;
}

/**
 * The comparison poster: 2–3 packages side by side, in the studio's look (theme, lettering, corners, size).
 */
export function drawComparison(canvas: HTMLCanvasElement, d: PosterDesign, content: PosterContent & { title: string }, scale = 1) {
  const size = SIZES[d.size];
  const W = size.w, H = size.h;
  canvas.width = Math.round(W * scale); canvas.height = Math.round(H * scale);
  const c = canvas.getContext("2d");
  if (!c) return;
  c.setTransform(scale, 0, 0, scale, 0, 0);
  const t = themeOf(d);
  const cols = content.columns ?? [];
  const pad = 64, markH = d.mark ? 54 : 0;
  c.fillStyle = t.bg; c.fillRect(0, 0, W, H);
  const base = TEXT[d.text];
  const r = RADIUS[d.corners];
  const x: Ctx = { c, d, t, k: base, r, content, onPhoto: false };
  studioChip(x, pad, pad, false);
  let y = pad + 64 + 40;
  c.font = head(d.font, 66 * base); c.fillStyle = t.ink; c.textBaseline = "alphabetic"; c.textAlign = "left";
  for (const l of wrap(c, d.font === "bold" ? content.title.toUpperCase() : content.title, W - pad * 2, 2)) { c.fillText(l, pad, y + 60 * base); y += 72 * base; }
  y += 24;
  const bottom = H - pad - markH;
  const avail = bottom - y;
  const hf = () => (d.font === "classic" ? "classic" : "modern") as PosterDesign["font"];
  /** Font size (≤ px) at which the text fits the width on one line. */
  const fitPx = (text: string, px: number, width: number, font: (p: number) => string) => {
    let p = px; c.font = font(p);
    while (p > 18 && c.measureText(text).width > width) { p -= 1; c.font = font(p); }
    return p;
  };

  if (H / W > 1.3) {
    // Tall and A4: one package per row, the whole width.
    const gap = 26, inner = W - pad * 2 - 64;
    const rowH = (col: (typeof cols)[number], f: number) => {
      let h = 34 * f + 58 * f + 16 * f;
      c.font = body(500, 27 * f);
      for (const l of col.lines) h += wrap(c, l, inner, 3).length * 36 * f;
      return h + 34 * f;
    };
    const total = (f: number) => cols.reduce((n, col) => n + rowH(col, f), 0) + gap * Math.max(0, cols.length - 1);
    let f = Math.min(1.4, base * 1.4); while (f > 0.6 && total(f) > avail) f -= 0.04;
    y += Math.max(0, (avail - total(f)) / 2.4);
    for (const col of cols) {
      const h = rowH(col, f);
      rr(c, pad, y, W - pad * 2, h, r); c.fillStyle = t.card; c.fill();
      if (!t.dark) { c.strokeStyle = t.line; c.lineWidth = 2; c.stroke(); }
      let yy = y + 34 * f;
      const priceW = col.price ? (c.font = head(hf(), 50 * f), c.measureText(col.price).width) : 0;
      const nameW = inner - priceW - 24;
      const np = fitPx(d.font === "bold" ? col.name.toUpperCase() : col.name, 50 * f, nameW, p => head(d.font, p));
      c.font = head(d.font, np); c.fillStyle = t.ink; c.textAlign = "left"; c.textBaseline = "alphabetic";
      c.fillText(d.font === "bold" ? col.name.toUpperCase() : col.name, pad + 32, yy + 46 * f);
      if (col.price) { c.font = head(hf(), 50 * f); c.fillStyle = t.accent; c.textAlign = "right"; c.fillText(col.price, W - pad - 32, yy + 46 * f); c.textAlign = "left"; }
      yy += 58 * f + 16 * f;
      c.font = body(500, 27 * f); c.fillStyle = t.soft;
      for (const l of col.lines) for (const s2 of wrap(c, l, inner, 3)) { c.fillText(s2, pad + 32, yy + 27 * f); yy += 36 * f; }
      y += h + gap;
    }
  } else {
    // Square: side by side.
    const gap = 22, n = Math.max(1, cols.length);
    const cw = (W - pad * 2 - gap * (n - 1)) / n;
    const nameLines = (col: (typeof cols)[number], f: number) => {
      const text = d.font === "bold" ? col.name.toUpperCase() : col.name;
      // The longest word decides the size, so a name is never cut in the middle.
      const longest = text.split(/\s+/).sort((p, q) => q.length - p.length)[0] ?? text;
      const p = fitPx(longest, 40 * f, cw - 52, x => head(d.font, x));
      c.font = head(d.font, p);
      return { p, lines: wrap(c, text, cw - 52, 3) };
    };
    const colH = (f: number) => Math.max(...cols.map(col => {
      let h = 36 * f;
      const nl = nameLines(col, f); h += nl.lines.length * nl.p * 1.15;
      if (col.price) h += 70 * f;
      h += 18 * f;
      c.font = body(500, 24 * f);
      for (const l of col.lines) h += wrap(c, l, cw - 52, 6).length * 32 * f + 12 * f;
      return h + 36 * f;
    }), 0);
    let f = Math.min(1.7, base * 1.7, cw / 230); while (f > 0.6 && colH(f) > avail) f -= 0.04;
    const h = Math.min(avail, colH(f));
    y += Math.max(0, (avail - h) / 2.4);
    cols.forEach((col, i) => {
      const cx = pad + i * (cw + gap);
      rr(c, cx, y, cw, h, r); c.fillStyle = t.card; c.fill();
      if (!t.dark) { c.strokeStyle = t.line; c.lineWidth = 2; c.stroke(); }
      let yy = y + 36 * f;
      const nl = nameLines(col, f);
      c.font = head(d.font, nl.p); c.fillStyle = t.ink; c.textAlign = "left"; c.textBaseline = "alphabetic";
      for (const l of nl.lines) { c.fillText(l, cx + 26, yy + nl.p * 0.9); yy += nl.p * 1.15; }
      if (col.price) {
        const p = fitPx(col.price, 48 * f, cw - 52, x => head(hf(), x));
        c.font = head(hf(), p); c.fillStyle = t.accent; c.fillText(col.price, cx + 26, yy + 50 * f); yy += 70 * f;
      }
      yy += 18 * f;
      c.font = body(500, 24 * f); c.fillStyle = t.soft;
      for (const l of col.lines) { for (const s2 of wrap(c, l, cw - 52, 6)) { c.fillText(s2, cx + 26, yy + 24 * f); yy += 32 * f; } yy += 12 * f; }
    });
  }
  if (d.mark) mark(c, t, W, H, pad, false);
}
