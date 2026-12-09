"use client";
/**
 * The studio's usual advance — one place: Settings → Quotations → Advance payment (companies.defaultAdvancePercent).
 * Quotes, contracts, terms and website texts read it from here so they never say different numbers (Faisal 9-DEC-2026).
 */
import { useEffect, useState } from "react";
import { apiFetch, API_URL as API } from "@/lib/api";

let cached: Promise<number | null> | null = null;
export function loadStudioAdvancePct(fresh = false): Promise<number | null> {
  if (!cached || fresh) cached = apiFetch(`${API}/companies/me`).then(r => (r.ok ? r.json() : null))
    .then(d => (d?.defaultAdvancePercent != null ? Number(d.defaultAdvancePercent) : null)).catch(() => null);
  return cached;
}
export function useStudioAdvancePct(): number | null {
  const [pct, setPct] = useState<number | null>(null);
  useEffect(() => { let alive = true; loadStudioAdvancePct().then(p => { if (alive) setPct(p); }); return () => { alive = false; }; }, []);
  return pct;
}

/** "30% advance" / "30 % অগ্রিম" in a text. */
const ADV = /(\d{1,3})(\s?%)(?=\s*(?:advance|অগ্রিম))/gi;
/** The advance percentages a text mentions. */
export const advanceInText = (text: string | null | undefined) => [...(text ?? "").matchAll(ADV)].map(m => Number(m[1]));
/** The text with every "N% advance" set to the studio's %. */
export const retuneAdvance = (text: string, pct: number) => text.replace(ADV, (_m, _n, sp) => `${pct}${sp}`);
/** The text says another advance % than the studio's. */
export const advanceMismatch = (text: string | null | undefined, pct: number | null) =>
  pct != null && advanceInText(text).some(n => n !== pct);
