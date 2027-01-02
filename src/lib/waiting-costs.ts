"use client";

/** How many costs of the team wait for the studio's answer. Not known is not zero: then it says so. */
import { useEffect } from "react";
import { API_URL as API } from "@/lib/api";
import { nums, useRecord, type Read } from "@/lib/use-section";

const heard = new Set<() => void>();
/** A cost was sent, changed, deleted or answered here: every count on the page is asked anew. */
export const costsChanged = () => heard.forEach(f => f());
const countOf: Read<number> = v => (nums(v, ["pending"]) ? v.pending as number : null);

/** `on` = this person may see the team's costs. `n` null = not known (yet); `failed` = the newest look did not come. */
export function useWaitingCosts(on: boolean) {
  const { data, failed, status, busy, load, soon } = useRecord(on ? `${API}/expense-claims/count` : "", countOf);
  useEffect(() => {
    if (!on) return;
    // Members send and change costs on their own phones: look again now and then, and when the page is back in view.
    const look = () => { if (document.visibilityState === "visible") soon(); };
    const t = setInterval(look, 60_000), now = () => void load();
    heard.add(now); document.addEventListener("visibilitychange", look);
    return () => { clearInterval(t); heard.delete(now); document.removeEventListener("visibilitychange", look); };
  }, [on, load, soon]);
  // Not this person's to see (their access was changed): nothing to say.
  return { n: on ? data : null, failed: on && failed && status !== 403, busy, retry: load };
}
