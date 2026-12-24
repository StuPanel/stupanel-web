"use client";
/**
 * Saving the Face Search settings. Only what changed is sent, one after the other, so two windows or two quick changes
 * never undo each other. A change shows at once; when it could not be saved the screen goes back to what is really
 * saved, says so, and offers to try again. Every change can be undone.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { notify } from "@/components/feedback";
import type { FaceSettings } from "@/lib/face";

type Extra = { title?: string };
type Step = { patch: Partial<FaceSettings>; extra: Extra };
export type Sent = { settings: FaceSettings; title?: string } | { error: string };
export type SaveView = { state: "idle" | "saving" | "saved" | "error"; canUndo: boolean; undo: () => void; retry: () => void };

/** A link or number the server could not use comes back empty or as it was: tell the studio what to write. */
const HELP: Partial<Record<keyof FaceSettings, string>> = {
  followInstagram: "That is not an Instagram link. Write it like instagram.com/yourstudio.",
  followFacebook: "That is not a Facebook link. Write it like facebook.com/yourstudio.",
  bookWhatsApp: "That number does not look right. Write it like 01XXXXXXXXX, or with + and the country code.",
  reviewUrl: "That is not a web link. Copy the review link from Google or Facebook.",
  topLink: "That is not a web link. Write it like yourstudio.com.",
};

export function useSave({ base, title, send }: { base: FaceSettings; title?: string; send: (patch: Partial<FaceSettings>, extra: Extra) => Promise<Sent> }) {
  const [over, setOver] = useState<Partial<FaceSettings>>({});
  const [state, setState] = useState<SaveView["state"]>("idle");
  const [past, setPast] = useState<Step[]>([]);
  const [failed, setFailed] = useState<Step | null>(null);
  const s = { ...base, ...over } as FaceSettings;
  const now = useRef({ s, title, send });
  useEffect(() => { now.current = { s, title, send }; });
  const line = useRef<Promise<unknown>>(Promise.resolve());
  const waiting = useRef(0);

  const run = useCallback((step: Step, back?: Step): Promise<boolean> => {
    const keys = Object.keys(step.patch) as (keyof FaceSettings)[];
    now.current.s = { ...now.current.s, ...step.patch };
    setOver(o => ({ ...o, ...step.patch })); setState("saving"); setFailed(null);
    waiting.current++;
    const job = line.current.then(async () => {
      const r = await now.current.send(step.patch, step.extra).catch((): Sent => ({ error: "No internet. This was not saved." }));
      waiting.current--;
      // Saved or not, the screen now shows what the server has (unless a newer change of the same setting is on its way).
      setOver(o => { const n = { ...o }; for (const k of keys) if (n[k] === step.patch[k]) delete n[k]; return n; });
      if ("error" in r) { setState("error"); setFailed(step); notify(r.error, { error: true }); return false; }
      for (const k of keys) {
        const want = step.patch[k], was = back?.patch[k], got = r.settings[k];
        if (!HELP[k] || !want || got === want || (got && got !== was)) continue;
        notify(HELP[k]!, { error: true });
        // The good one from before is not lost to a wrong one.
        if (!got && was) { waiting.current++; const b = await now.current.send({ [k]: was }, {}).catch((): Sent => ({ error: "" })); waiting.current--; if ("error" in b) setState("error"); }
        if (keys.length === 1) { if (!waiting.current) setState("saved"); return false; }
      }
      if (back) setPast(p => [...p.slice(-29), back]);
      if (!waiting.current) setState("saved");
      return true;
    });
    line.current = job;
    return job;
  }, []);

  const save = useCallback((patch: Partial<FaceSettings>, extra: Extra = {}) => {
    const cur = now.current;
    const back: Step = { patch: Object.fromEntries((Object.keys(patch) as (keyof FaceSettings)[]).map(k => [k, cur.s[k]])) as Partial<FaceSettings>, extra: extra.title !== undefined ? { title: cur.title } : {} };
    return run({ patch, extra }, back);
  }, [run]);

  const undo = useCallback(() => {
    const step = past[past.length - 1];
    if (!step) return;
    setPast(p => p.slice(0, -1));
    void run(step).then(ok => { if (ok) notify("Undone"); else setPast(p => [...p, step]); });
  }, [past, run]);
  const retry = useCallback(() => { if (failed) void save(failed.patch, failed.extra); }, [failed, save]);

  return { s, save, view: { state, canUndo: past.length > 0, undo, retry } satisfies SaveView };
}
