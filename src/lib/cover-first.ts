"use client";

/**
 * A client's welcome screen opens with its cover in place (25-DEC-2026): the small cover first, then the big one, and
 * whatever else the page wants to load after them.
 * "wait" = keep the opening screen · "small" = the welcome may open · "all" = the rest may load too.
 * Leave both undefined until the page's data is there; "" = there is no cover (nothing to wait for).
 */
import { useEffect, useState } from "react";

export type CoverStage = "wait" | "small" | "all";

function get(src: string, most: number) {
  return new Promise<void>(done => {
    if (!src) { done(); return; }
    const i = new Image();
    i.referrerPolicy = "no-referrer"; i.onload = i.onerror = () => done(); i.src = src;
    // A slow line never keeps the client waiting for a picture
    setTimeout(done, most);
  });
}

export function useCoverFirst(small: string | undefined, big: string | undefined) {
  const [stage, setStage] = useState<CoverStage>("wait");
  useEffect(() => {
    if (small === undefined || big === undefined) return;
    let on = true;
    void get(small, 3000).then(() => { if (on) setStage(x => (x === "wait" ? "small" : x)); return get(big, 5000); }).then(() => { if (on) setStage("all"); });
    return () => { on = false; };
  }, [small, big]);
  return [stage, setStage] as const;
}
