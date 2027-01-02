"use client";

/**
 * The first steps of a new studio, kept in this browser while they are being filled in and until both saves (the studio,
 * then its web address) are known to have gone through. A refresh, a closed tab or a lost answer goes on from here.
 */
import { whose } from "@/lib/saver";
import { isRec, type Rec } from "@/lib/use-section";

export type FirstSteps = {
  step?: number; country?: string; name?: string; slug?: string; later?: boolean; dial?: string; phone?: string; works?: string[];
  /** The studio is saved; this address was asked for and is not known to be saved yet. */
  wants?: string;
};
const key = () => `sp-first-steps:${whose()}`;
const str = (v: unknown) => (typeof v === "string" ? v : undefined);

export function readSteps(): FirstSteps {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(key()) ?? "null");
    if (!isRec(v)) return {};
    const d = v as Rec;
    return {
      step: typeof d.step === "number" && d.step >= 0 && d.step <= 3 ? Math.trunc(d.step) : undefined, country: str(d.country), name: str(d.name), slug: str(d.slug), later: d.later === true || undefined,
      dial: str(d.dial), phone: str(d.phone), works: Array.isArray(d.works) ? d.works.filter((x): x is string => typeof x === "string") : undefined, wants: str(d.wants),
    };
  } catch { return {}; }
}
export function keepSteps(d: FirstSteps | null) {
  try { if (d) localStorage.setItem(key(), JSON.stringify(d)); else localStorage.removeItem(key()); } catch { /* private window: this page still knows */ }
}
/** The studio is ready but its web address was not settled: the first steps open again once to say so. */
export const addressOpen = () => !!readSteps().wants;
