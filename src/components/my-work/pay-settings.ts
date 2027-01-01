import { isRec, type Read } from "@/lib/use-section";
import type { SavedRate } from "@/app/(app)/team/_components/rate-card";

export type PaySettings = { types: { id: string; name: string; active?: boolean }[]; payMode: string; studio: SavedRate[] };
/** Only for what is drawn while the settings are on their way; nothing is saved with it. */
export const NO_PAY_SETTINGS: PaySettings = { types: [], payMode: "per_shift", studio: [] };
/** How the studio counts pay, its program types and its own prices: all three, or it did not load. */
export const readPaySettings: Read<PaySettings> = v => (isRec(v) && Array.isArray(v.workTypes) && Array.isArray(v.studioRates) && isRec(v.teamPay) && typeof v.teamPay.mode === "string"
  ? { types: v.workTypes, payMode: v.teamPay.mode, studio: v.studioRates } : null);
