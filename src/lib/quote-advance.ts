/**
 * How a quote puts the advance to the client (same words as the API's quotes/quote-advance.ts).
 * required = pay it to confirm (default) · later = accept now, pay later · custom = the studio's own line.
 */
export type AdvanceMode = "required" | "later" | "custom";
export const LATER_NOTE = "Accept now to hold your date. You can pay the advance later.";
export const ADVANCE_CHOICES: { id: AdvanceMode; label: string; sub: string }[] = [
  { id: "required", label: "Needed to book", sub: "The client pays it to confirm the date" },
  { id: "later", label: "Can pay later", sub: "Accept now, pay the advance later" },
  { id: "custom", label: "My own words", sub: "Write the line the client sees" },
];
export const cleanMode = (v: unknown): AdvanceMode => (v === "later" || v === "custom" ? v : "required");

export function advanceWords(mode: string | null | undefined, note: string | null | undefined): { label: string; note?: string; required: boolean } {
  if (mode === "later") return { label: "Advance (can be paid later)", note: note || LATER_NOTE, required: false };
  if (mode === "custom") return { label: "Advance", ...(note ? { note } : {}), required: false };
  return { label: "Advance to confirm", required: true };
}
