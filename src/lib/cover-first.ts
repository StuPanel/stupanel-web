"use client";

/**
 * A client's welcome screen opens with its cover in place (25-DEC-2026): the small cover first, then the big one, and
 * whatever else the page wants to load after them.
 * "wait" = keep the opening screen · "small" = the welcome may open · "all" = the rest may load too.
 * Leave both undefined until the page's data is there; "" = there is no cover (nothing to wait for).
 */
import { useEffect, useState } from "react";
import { OPENING_MOVE } from "@/lib/opening-to-welcome";

export type CoverStage = "wait" | "small" | "all";

function get(src: string, most: number) {
  return new Promise<void>(done => {
    if (!src) { done(); return; }
    const i = new Image();
    i.referrerPolicy = "no-referrer"; i.src = src;
    // Loaded and unpacked: the page then draws it at once, without a stop
    i.decode().then(done, done);
    // A slow line never keeps the client waiting for a picture
    setTimeout(done, most);
  });
}

export function useCoverFirst(small: string | undefined, big: string | undefined) {
  const [stage, setStage] = useState<CoverStage>("wait");
  useEffect(() => {
    if (small === undefined || big === undefined) return;
    let on = true;
    void (async () => {
      await get(small, 3000);
      if (!on) return;
      setStage(x => (x === "wait" ? "small" : x));
      // While the prints grow into the cover the page makes nothing else (making the photo list then was the jerk, 25-DEC-2026)
      const calm = new Promise(r => setTimeout(r, OPENING_MOVE + 900));
      await get(big, 5000);
      await calm;
      if (on) setStage("all");
    })();
    return () => { on = false; };
  }, [small, big]);
  return [stage, setStage] as const;
}
