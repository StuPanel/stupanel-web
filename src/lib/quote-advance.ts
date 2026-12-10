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

/** A terms line that says the advance must be paid first ("50% advance payment required to confirm booking"). */
const MUST_PAY = /(advance|অগ্রিম)/i;
const MUST_WORDS = /(requir|confirm|must|needed|to book|before|নিশ্চিত|বাধ্যতামূলক|দিতে হবে|লাগবে)/i;
const LEAD = /^(\s*(?:\d+|[০-৯]+)[.)]\s*|\s*[-•*]\s*)?/;

/**
 * "Can pay later" (Faisal 10-DEC-2026): the terms must not still say the advance is needed to book.
 * Rewrites each such line, keeping its number and the advance %. `changed` is empty when nothing needed changing.
 */
export function laterTerms(terms: string): { text: string; changed: string[] } {
  const changed: string[] = [];
  const text = terms.split("\n").map(line => {
    if (!MUST_PAY.test(line) || !MUST_WORDS.test(line) || /later|পরে/i.test(line)) return line;
    const lead = line.match(LEAD)?.[0] ?? "";
    const bn = /[ঀ-৿]/.test(line);
    const pct = line.match(/([\d০-৯]{1,3})\s?%/)?.[1];
    const out = bn
      ? `${lead}${pct ? `${pct}% ` : ""}অগ্রিম পরে দেওয়া যাবে। এখন কোটেশন অ্যাকসেপ্ট করলেই আপনার তারিখ রাখা হবে।`
      : `${lead}${pct ? `${pct}% ` : "The "}advance can be paid later. Accept the quote now to hold your date.`;
    changed.push(out.slice(lead.length));
    return out;
  }).join("\n");
  return { text, changed };
}
