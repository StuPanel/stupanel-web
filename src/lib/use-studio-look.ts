"use client";

/**
 * A page a client opens (portal, quote, invoice…) takes the look of the studio that sent it.
 * Give it the `backdrop` that came with the page's data: a studio's choice, or null when the studio
 * has not chosen (the default look). Leave it undefined while the data is loading.
 * Only this page is changed; nothing is saved on the device.
 */
import { useEffect } from "react";
import { BACKDROPS, DEFAULT_BACKDROP, getBackdrop } from "@/lib/backdrop";

export function useStudioLook(backdrop: unknown) {
  useEffect(() => {
    if (backdrop === undefined) return;
    const root = document.documentElement;
    root.dataset.backdrop = BACKDROPS.some(b => b.key === backdrop) ? String(backdrop) : DEFAULT_BACKDROP;
    return () => { root.dataset.backdrop = getBackdrop(); };
  }, [backdrop]);
}
