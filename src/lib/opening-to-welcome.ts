"use client";

/**
 * "Opening your album" → the welcome screen as one movement (Faisal 25-DEC-2026: the prints went away, a dark moment, then
 * the cover came). The small prints of the opening screen themselves grow into the welcome's big cover: nothing disappears
 * and nothing starts from black. Only places, turns and see-through change (never borders or sizes): the phone's graphics chip
 * does those by itself, so a busy page cannot make it jerk. Without an opening before it (coming Back from the photos) the welcome has its own entrance.
 */
type Left = {
  at: number;
  box: DOMRect;
  /** How the three prints were turned at that moment: left, right, front */
  turn: string[];
  /** How far the cover had faded in on the front print (0 = not there yet) */
  pic: number;
  ghosts: { el: HTMLElement; box: DOMRect; stack?: boolean }[];
};
let left: Left | null = null;

/** Starts softly and lands softly: a fast start felt like a push. */
const EASE = "cubic-bezier(.5, .05, .15, 1)";
/** How long it takes. Nothing heavy may be made on the page meanwhile (see useCoverFirst). */
export const OPENING_MOVE = 900;
const LONG = OPENING_MOVE;
const still = () => typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The opening screen is about to go: remember where everything was. */
export function leaveOpening(root: HTMLElement) {
  const stack = root.querySelector<HTMLElement>("[data-o=stack]");
  if (!stack || still()) return;
  // The page was busy making the welcome while the prints went on moving on the screen: take them where they are seen now,
  // not where they were when that work began (they would step back a little)
  const late = performance.now() - Number(document.timeline.currentTime ?? performance.now()) + 32;
  if (late > 0 && late < 3000) for (const a of stack.getAnimations({ subtree: true })) { try { a.currentTime = Number(a.currentTime ?? 0) + late; } catch { /* already over */ } }
  const prints = ["l", "r", "f"].map(k => stack.querySelector<HTMLElement>(`[data-o=${k}]`)!);
  const img = prints[2].querySelector("img");
  const ghost = (sel: string, isStack = false) => {
    const from = root.querySelector<HTMLElement>(sel);
    if (!from) return [];
    // Its size without its turning and floating, so the copy sits exactly where it was
    const box = from.getBoundingClientRect();
    return [{ el: from.cloneNode(true) as HTMLElement, box, stack: isStack }];
  };
  left = {
    at: performance.now(), box: stack.getBoundingClientRect(),
    turn: prints.map(p => getComputedStyle(p).transform),
    pic: img ? Number(getComputedStyle(img).opacity) : 0,
    ghosts: [...ghost("[data-o=text]"), ...ghost("[data-o=stack]", true)],
  };
}

/** The welcome screen is there (before its first picture is drawn): go on from where the opening was. */
export function continueWelcome(root: HTMLElement) {
  const o = left;
  left = null;
  if (!o || performance.now() - o.at > 300 || still()) return;
  const stack = root.querySelector<HTMLElement>("[data-w=stack]");
  // The words (and, without a cover, the prints) fade where they are
  for (const g of o.ghosts) {
    if (g.stack && stack) continue;
    Object.assign(g.el.style, { position: "absolute", left: `${g.box.left}px`, top: `${g.box.top}px`, width: `${g.box.width}px`, height: `${g.box.height}px`, margin: "0", pointerEvents: "none", zIndex: "5" });
    g.el.setAttribute("aria-hidden", "true");
    root.appendChild(g.el);
    const a = g.el.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: g.stack ? "scale(.94)" : "translateY(6px)" }], { duration: g.stack ? 420 : 260, easing: "ease-out", fill: "forwards" });
    a.onfinish = a.oncancel = () => g.el.remove();
  }
  if (!stack) return;
  const now = stack.getBoundingClientRect();
  if (!now.width) return;
  const s = o.box.width / now.width;
  const x = o.box.left + o.box.width / 2 - (now.left + now.width / 2), y = o.box.top + o.box.height / 2 - (now.top + now.height / 2);
  const go = (el: Element | null | undefined, frames: Keyframe[], duration = LONG, easing = EASE) => el?.animate(frames, { duration, easing, fill: "backwards" });
  go(stack, [{ transform: `translate(${x}px, ${y}px) scale(${s})` }, { transform: "none" }]);
  // Each print turns from how it was held to how it lies on the welcome screen (its shift grows with the bigger size)
  const m = (t: string) => { const v = new DOMMatrix(t === "none" ? undefined : t); v.e /= s; v.f /= s; return v.toString(); };
  const REST = ["rotate(-8deg) translate(-28px, 12px)", "rotate(7deg) translate(28px, 10px)", "none"];
  ["l", "r", "f"].forEach((k, i) => {
    const el = stack.querySelector<HTMLElement>(`[data-w=${k}]`);
    if (!el) return;
    // Its own entrance (from nothing) is not needed: it is already here
    el.style.animation = "none";
    el.style.transform = REST[i];
    go(el, [{ transform: m(o.turn[i]) }, { transform: REST[i] }]);
    if (i < 2) go(el.querySelector("img"), [{ opacity: 0 }, { opacity: .55 }]);
  });
  // The same picture, sliding from its middle to the part the studio chose
  const img = stack.querySelector<HTMLImageElement>("[data-w=small]");
  if (!img) return;
  if (o.pic < 1) go(img, [{ opacity: o.pic }, { opacity: 1 }], 450, "ease-out");
  const zoom = img.parentElement!;
  const rest = getComputedStyle(zoom).transform;
  // The frame is a window on the whole picture: it is laid out in full once, and only moved
  const W = zoom.offsetWidth, H = zoom.offsetHeight, nw = img.naturalWidth, nh = img.naturalHeight;
  const at = getComputedStyle(img).objectPosition.split(" ").map(v => parseFloat(v));
  if (nw && nh && W && H && at.every(v => Number.isFinite(v)) && (at[0] !== 50 || at[1] !== 50)) {
    const k = Math.max(W / nw, H / nh), w = nw * k, h = nh * k;
    const px = ((W - w) * at[0]) / 100, py = ((H - h) * at[1]) / 100;
    const had = img.getAttribute("style") ?? "";
    Object.assign(img.style, { inset: "auto", left: `${px}px`, top: `${py}px`, width: `${w}px`, height: `${h}px`, maxWidth: "none", objectFit: "fill" });
    const a = go(img, [{ transform: `translate(${(W - w) / 2 - px}px, ${(H - h) / 2 - py}px)` }, { transform: "none" }]);
    // Afterwards it is an ordinary cover again (the screen may be turned)
    if (a) a.onfinish = a.oncancel = () => img.setAttribute("style", had);
  }
  if (rest !== "none") go(zoom, [{ transform: "scale(1)" }, { transform: rest }]);
}
