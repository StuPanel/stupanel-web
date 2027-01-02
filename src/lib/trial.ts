"use client";
/** The extra free days of a trial: what the studio can still take, and taking them (once). */
import { API_URL as API } from "@/lib/api";
import { billingChanged } from "@/lib/billing-status";
import type { TrialState } from "@/lib/billing";
import { sendJson } from "@/lib/saver";
import { askFor, isRec, type Read } from "@/lib/use-section";

export const readTrial: Read<TrialState> = v => (isRec(v) && typeof v.canExtend === "boolean" ? v as unknown as TrialState : null);

/** Takes the days and reads the plan again. No answer: looks whether they were added before saying anything. */
export async function extendTrial(): Promise<{ until?: string; error?: string }> {
  const r = await sendJson("POST", "/billing/trial/extend", {});
  if (r.status >= 200 && r.status < 300) { await billingChanged(); return { until: typeof r.data?.trialEndsAt === "string" ? r.data.trialEndsAt : undefined }; }
  const t = r.status >= 400 && r.status < 500 ? null : (await askFor(`${API}/billing/trial`, readTrial, new AbortController())).data;
  if (t?.extendedAt) { const s = await billingChanged(); return { until: s?.access.periodEndsAt ?? undefined }; }
  return { error: r.message && r.status < 500 ? r.message : t ? "The days were not added. Please try again." : "No answer came, so it is not known if the days were added. Check the internet and try again." };
}
