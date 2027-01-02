"use client";
/**
 * Saving the Face Search settings. Only what changed is sent, one after the other, so two windows or two quick changes
 * never undo each other. A change shows at once; when it could not be saved the screen goes back to what is really
 * saved, and the change is kept as "not saved" until it goes through, is changed anew or is let go: a later save that
 * works never hides it. Every saved change can be undone.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { notify } from "@/components/feedback";
import type { FaceSettings } from "@/lib/face";

type Extra = { title?: string };
type Step = { patch: Partial<FaceSettings>; extra: Extra };
export type Sent = { settings: FaceSettings; title?: string } | { error: string };
export type SaveView = { state: "idle" | "saving" | "saved" | "error"; canUndo: boolean; undo: () => void; retry: () => void; /** How many settings are not saved */ unsaved: number; /** Leave them as they are saved */ drop: () => void; /** Goes up with `drop`: fields that still show the unsaved words start again */ drops: number };

/** A link or number the server could not use comes back empty or as it was: tell the studio what to write. */
const HELP: Partial<Record<keyof FaceSettings, string>> = {
  followInstagram: "That is not an Instagram link. Write it like instagram.com/yourstudio.",
  followFacebook: "That is not a Facebook link. Write it like facebook.com/yourstudio.",
  bookWhatsApp: "That number does not look right. Write it like 01XXXXXXXXX, or with + and the country code.",
  reviewUrl: "That is not a web link. Copy the review link from Google or Facebook.",
  topLink: "That is not a web link. Write it like yourstudio.com.",
};

/** Changes that did not go through, by gallery: still there when the person comes back to the settings. */
const stuckOf = new Map<string, Step[]>();
/** A step without the settings in `keys` ("title" = the name). */
const without = (s: Step, keys: string[]): Step => ({ patch: Object.fromEntries(Object.entries(s.patch).filter(([k]) => !keys.includes(k))) as Partial<FaceSettings>, extra: keys.includes("title") ? {} : s.extra });
const keysOf = (s: Step) => [...Object.keys(s.patch), ...(s.extra.title !== undefined ? ["title"] : [])];

export function useSave({ of, base, title, send }: { /** What these settings belong to */ of: string; base: FaceSettings; title?: string; send: (patch: Partial<FaceSettings>, extra: Extra) => Promise<Sent> }) {
  const [over, setOver] = useState<Partial<FaceSettings>>({});
  /** Saves on their way, and whether any went through. */
  const [going, setGoing] = useState(0);
  const [did, setDid] = useState(false);
  const [past, setPast] = useState<Step[]>([]);
  const [, draw] = useState(0);
  const setStuck = useCallback((fn: (s: Step[]) => Step[]) => {
    stuckOf.set(of, fn(stuckOf.get(of) ?? []).filter(x => keysOf(x).length));
    draw(n => n + 1);
  }, [of]);
  const s = { ...base, ...over } as FaceSettings;
  /** `saved`: what the server has, as the last answer said. Steps run one by one, so "before" is always something that was really saved. */
  const now = useRef({ base, saved: base, savedTitle: title, title, send });
  useEffect(() => {
    const n = now.current;
    if (n.base !== base) { n.base = base; n.saved = base; }
    if (n.title !== title) { n.title = title; n.savedTitle = title; }
    n.send = send;
  });
  const line = useRef<Promise<unknown>>(Promise.resolve());
  /** The newest step that changed each setting. */
  const newest = useRef<Record<string, number>>({});
  const count = useRef(0);

  const run = useCallback((step: Step, undoing = false): Promise<boolean> => {
    const keys = Object.keys(step.patch) as (keyof FaceSettings)[], mine = ++count.current;
    for (const k of keysOf(step)) newest.current[k] = mine;
    setOver(o => ({ ...o, ...step.patch })); setGoing(n => n + 1);
    // Changed anew: the older wish for the same setting is not tried again.
    setStuck(all => all.map(x => without(x, keysOf(step))));
    const job = line.current.then(async () => {
      const { saved, savedTitle } = now.current;
      const back: Step = { patch: Object.fromEntries(keys.map(k => [k, saved[k]])) as Partial<FaceSettings>, extra: step.extra.title !== undefined ? { title: savedTitle } : {} };
      const r = await now.current.send(step.patch, step.extra).catch((): Sent => ({ error: "No internet. This was not saved." }));
      setGoing(n => n - 1);
      // Saved or not, the screen now shows what the server has (unless a newer change of the same setting is on its way).
      const over1 = keysOf(step).filter(k => newest.current[k] !== mine);
      setOver(o => { const n = { ...o }; for (const k of keys) if (!over1.includes(k)) delete n[k]; return n; });
      if ("error" in r) {
        if (!undoing) setStuck(all => [...all, without(step, over1)]);
        notify(r.error, { error: true });
        return false;
      }
      now.current.saved = r.settings; if (r.title !== undefined) now.current.savedTitle = r.title;
      setDid(true);
      for (const k of keys) {
        const want = step.patch[k], was = back.patch[k], got = r.settings[k];
        if (undoing || !HELP[k] || !want || got === want || (got && got !== was)) continue;
        notify(HELP[k]!, { error: true });
        // The good one from before is not lost to a wrong one.
        if (!got && was && !over1.includes(k)) {
          setGoing(n => n + 1);
          const b = await now.current.send({ [k]: was }, {}).catch((): Sent => ({ error: "" }));
          setGoing(n => n - 1);
          if ("error" in b) setStuck(all => (newest.current[k] === mine ? [...all, { patch: { [k]: was }, extra: {} }] : all)); else now.current.saved = b.settings;
        }
        if (keys.length === 1) return false;
      }
      if (!undoing) setPast(p => [...p.slice(-29), back]);
      return true;
    });
    line.current = job;
    return job;
  }, [setStuck]);

  const save = useCallback((patch: Partial<FaceSettings>, extra: Extra = {}) => run({ patch, extra }), [run]);

  const undo = useCallback(() => {
    const step = past[past.length - 1];
    if (!step) return;
    setPast(p => p.slice(0, -1));
    void run(step, true).then(ok => { if (ok) notify("Undone"); else setPast(p => [...p, step]); });
  }, [past, run]);
  /** Everything that is not saved, each change by itself: one the server refuses does not hold up the others. */
  const retry = useCallback(() => { for (const x of stuckOf.get(of) ?? []) void run(x); }, [of, run]);
  const [drops, setDrops] = useState(0);
  const drop = useCallback(() => { setStuck(() => []); setDrops(n => n + 1); }, [setStuck]);
  const unsaved = stuckOf.get(of)?.length ?? 0;

  return { s, save, view: { state: going ? "saving" : unsaved ? "error" : did ? "saved" : "idle", canUndo: past.length > 0, undo, retry, unsaved, drop, drops } satisfies SaveView };
}
