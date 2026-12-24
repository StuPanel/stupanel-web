import { flushSync } from "react-dom";

/** Make a change and keep the tapped thing where it is on the screen, whatever grew or closed above it. */
export function inPlace(el: HTMLElement, change: () => void) {
  const was = el.getBoundingClientRect().top;
  flushSync(change);
  for (let box = el.parentElement; box; box = box.parentElement) {
    const off = el.getBoundingClientRect().top - was;
    if (Math.abs(off) < 1) return;
    if (box.scrollHeight > box.clientHeight && /auto|scroll/.test(getComputedStyle(box).overflowY)) box.scrollTop += off;
  }
}

/** The part of the screen `el` scrolls in. */
function scrollerOf(el: HTMLElement): HTMLElement | null {
  for (let b = el.parentElement; b; b = b.parentElement) if (/auto|scroll/.test(getComputedStyle(b).overflowY)) return b;
  return null;
}
/**
 * Bring `el` to the top of what is on screen (Faisal 24-DEC-2026: "Other tag" opened its list below the edge and he did
 * not see it). `under` = a bar that stays on top; `need` = nothing moves while this much of it is already in sight.
 */
export function bringUp(el: HTMLElement | null, { under = 0, need }: { under?: number; need?: HTMLElement } = {}) {
  const box = el && scrollerOf(el);
  if (!el || !box) return;
  const a = el.getBoundingClientRect(), v = box.getBoundingClientRect(), end = (need ?? el).getBoundingClientRect().bottom;
  // The bar with the buttons covers the bottom.
  const foot = el.closest("[data-compare]")?.querySelector<HTMLElement>("[data-foot]");
  if (a.top >= v.top + under && end <= v.bottom - (foot && getComputedStyle(foot).position === "sticky" ? foot.offsetHeight : 0)) return;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  box.scrollTo({ top: box.scrollTop + a.top - v.top - under - (under ? 0 : 8), behavior: calm ? "auto" : "smooth" });
}
