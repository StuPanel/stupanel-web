"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * A side panel that sticks while the page scrolls and has its own scroll (a folder list, a settings menu).
 * A fixed "screen height minus the top bar" is wrong while the page is at its top: the panel then starts lower
 * down, so its last rows end below the screen and cannot be reached until the whole page is scrolled
 * (Faisal 7-DEC-2026). This keeps the panel exactly as tall as the room left under it, wherever it is.
 * `below`: room to leave at the bottom (a player bar). `scroll: false` when the scroll is on a part inside it.
 * It does nothing while the panel is not sticky (on a phone).
 */
export function useStickyFit<T extends HTMLElement>(below = 0, scroll = true) {
  // The panel may come on the page later than the first draw (after loading), so the effect runs again when it does.
  const box = useRef<T | null>(null);
  const [mounted, setMounted] = useState(0);
  const set = useCallback((node: T | null) => { box.current = node; setMounted(n => n + 1); }, []);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let raf = 0;
    const fit = () => {
      raf = 0;
      if (getComputedStyle(el).position !== "sticky") { el.style.maxHeight = ""; if (scroll) el.style.overflowY = ""; return; }
      const top = Math.max(el.getBoundingClientRect().top, 0);
      el.style.maxHeight = `${Math.max(200, window.innerHeight - top - 16 - below)}px`;
      if (scroll) el.style.overflowY = "auto";
    };
    const ask = () => { if (!raf) raf = requestAnimationFrame(fit); };
    fit();
    window.addEventListener("scroll", ask, { passive: true, capture: true });
    window.addEventListener("resize", ask);
    const ro = new ResizeObserver(ask);
    ro.observe(document.body);
    return () => { window.removeEventListener("scroll", ask, { capture: true }); window.removeEventListener("resize", ask); ro.disconnect(); if (raf) cancelAnimationFrame(raf); };
  }, [mounted, below, scroll]);
  return set;
}
