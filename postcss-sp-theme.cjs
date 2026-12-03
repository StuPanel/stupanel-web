/**
 * Teal Glass theme (Settings → Appearance), Faisal 3-DEC-2026.
 *
 * The app is written with fixed colour codes (text-[#17151F], bg-[#7D5CEF]…). This step runs after
 * Tailwind and turns every violet-family and orchid-family code in the finished CSS into
 * `var(--tx-17151F, #17151F)`, then adds one block that gives those variables their Teal Glass
 * value under html[data-backdrop="teal"]. With any other backdrop the variable is not set, so the
 * page looks exactly as before.
 *
 * Exact pairs come from APP-THEME-SPEC (ANCHORS); every other code is moved to the teal (or amber)
 * hue with the same lightness, so a new violet code used tomorrow gets its teal twin by itself.
 * In a style={{}} write `var(--tx-7D5CEF, #7D5CEF)` by hand: this step only sees CSS.
 */
const ANCHORS = {
  // brand
  '7D5CEF': '0B7F60', '5B3FD0': '0A7259', '6143CF': '0A7259', '4B32B8': '08624C', '4E35B4': '08624C', '6E4FE0': '0B7F60',
  '9478F3': '1FAE7E', '8A68F1': '1FAE7E', 'B29DF8': '7DCEBD', 'CFC2F8': 'A9DFD2', 'DED4FB': 'C6E9DD',
  'EEE8FD': 'E3F4EE', 'F6F3FE': 'F0F9F6', 'F7F4FE': 'F0F9F6',
  // text
  '17151F': '0F2E2A', '16141D': '0F2E2A', '33303F': '1F3F3A', '353142': '1F3F3A', '4A4658': '2F4F4A', '6B6680': '4A6762',
  '8A8599': '6B8580', '9C97AC': '86A09A', '9893A8': '86A09A', 'A29DB3': '9AADA9', 'B5B0C4': 'B3C4C0',
  // surfaces and lines
  'F5F3FA': 'F4F7F6', 'F7F5FB': 'F7FAF9', 'FAF9FC': 'FAFCFB', 'F1EFF6': 'EEF4F2', 'F2EFF8': 'EEF4F2', 'F1EEF8': 'EEF4F2',
  'EEEBF4': 'E8EFED', 'EEEDF2': 'E8EFED', 'E4E0EC': 'DCE6E3', 'E3DFEC': 'DCE6E3', 'E6E2EE': 'DCE6E3', 'CCC7D8': 'C6D6D2',
  // dark
  '232030': '12302A', '0F0D15': '071512', '14102A': '0B1F1B', '1B1438': '12302A', '120E24': '0B1F1B',
  // attention: orchid → amber
  '9E3A8C': '9A5B00', '823072': '7A4800', 'B94DA6': 'B87514', 'CF6FBE': 'E0A030', 'E09CD4': 'F2C46B', 'EDC5E6': 'FFDFA6',
  'F6E2F3': 'FFE9C7', 'FBF2FA': 'FFF3E0', '6B295E': '663C00', '58244E': '553200', '36112F': '331E00',
};

const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gam = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
function toLch(hex) {
  const [r, g, b] = [0, 2, 4].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360];
}
function toRgb(L, C, h) {
  const A = C * Math.cos((h * Math.PI) / 180), B = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}
function fromLch(L, C, h) {
  let rgb = toRgb(L, C, h);
  while (C > 0 && rgb.some((v) => v < -0.0005 || v > 1.0005)) { C -= 0.004; rgb = toRgb(L, Math.max(C, 0), h); }
  return rgb.map((v) => Math.round(Math.min(1, Math.max(0, gam(Math.min(1, Math.max(0, v))))) * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
}

/** Teal Glass twin of a colour code, or null when the colour is not part of the violet / orchid family. */
function twin(hex) {
  hex = hex.toUpperCase();
  if (ANCHORS[hex]) return ANCHORS[hex];
  const [L, C, h] = toLch(hex);
  if (C < 0.004) return null;
  if (h >= 268 && h < 318) return fromLch(L, C > 0.05 ? Math.min(C * 0.62, 0.125) : C * 0.9, C > 0.05 ? 168 : 178);
  if (h >= 318 && h < 352 && C > 0.012) return fromLch(L, Math.min(C, 0.13), 72);
  return null;
}

const HEX = /#([0-9a-fA-F]{6})(?![0-9a-fA-F])/g;
/** rgb(125, 92, 239) and rgba(125, 92, 239, .2): shadows and glows are written this way. */
const RGB = /rgba?\(\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*(?:[,/]\s*([\d.]+%?)\s*)?\)/g;
/** Codes written in style={{}} as var(--tx-…) that may never show up in the CSS itself. */
const ALWAYS = [...new Set([...Object.keys(ANCHORS), '16141D', '17151F', '4A4658', '5B3FD0', '6B6680', '7D5CEF', '823072', '8A8599', '9E3A8C', 'E9E3FC', 'EEE8FD', 'EEEBF4', 'EEEDF2', 'F7E6F3', 'FBF2FA',
  // guest Face Search page (inline styles)
  'C9C4D8', '5B5670', 'F3EEFF', 'E4DDF7', 'C9B8FA', '8B6CF2', '2A2140', '1F1B2B'].filter((h) => twin(h)))];
const plugin = () => ({
  postcssPlugin: 'sp-theme',
  OnceExit(root, { Rule, Declaration }) {
    const used = new Map();
    root.walkDecls((d) => {
      if (d.prop.startsWith('--tx-') || !/#|rgb/.test(d.value)) return;
      d.value = d.value.replace(HEX, (all, hex) => {
        const H = hex.toUpperCase(), t = twin(H);
        if (!t) return all;
        used.set(H, t);
        return `var(--tx-${H}, #${H})`;
      }).replace(RGB, (all, r, g, bl, alpha) => {
        const H = [r, g, bl].map((n) => Math.min(255, +n).toString(16).padStart(2, '0')).join('').toUpperCase(), t = twin(H);
        if (!t) return all;
        used.set(H, t);
        const v = `var(--tx-${H}, #${H})`;
        if (alpha === undefined) return v;
        const pct = alpha.endsWith('%') ? parseFloat(alpha) : parseFloat(alpha) * 100;
        return `color-mix(in srgb, ${v} ${+pct.toFixed(2)}%, transparent)`;
      });
    });
    if (!used.size) return;
    for (const h of ALWAYS) if (!used.has(h)) used.set(h, twin(h));
    const rule = new Rule({ selector: 'html[data-backdrop="teal"]:has(.sp-shell)' });
    for (const [h, t] of [...used].sort()) rule.append(new Declaration({ prop: `--tx-${h}`, value: `#${t}` }));
    root.append(rule);
  },
});
plugin.postcss = true;
plugin.twin = twin;
module.exports = plugin;
