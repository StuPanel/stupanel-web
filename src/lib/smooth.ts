"use client";
/**
 * A change that moves the whole page (another tab, the wide window) as one soft fade instead of a jump: the browser takes
 * a picture of before and after, so nothing is laid out again and again while it moves. Browsers without it just change.
 */
import { flushSync } from "react-dom";

export function smooth(run: () => void) {
  const doc = document as Document & { startViewTransition?: (f: () => void) => { finished: Promise<void> } };
  if (!doc.startViewTransition || document.visibilityState !== "visible" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return run();
  const root = document.documentElement, mark = String(Date.now() + Math.random());
  root.dataset.vt = mark;
  const over = () => { if (root.dataset.vt === mark) delete root.dataset.vt; };
  doc.startViewTransition(() => flushSync(run)).finished.then(over, over);
}
