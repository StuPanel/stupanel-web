/**
 * A gentle check on a program's days (Faisal 21-DEC-2026): a day before the wedding (Holud…) dated
 * after it, or a day after the wedding (Bou Bhat, Reception…) dated before it, is most likely a wrong
 * date. Only a hint: the studio can still save, some families do things their own way.
 */
type Stage = 0 | 1 | 2;

const BEFORE = /holud|haldi|gaye|mehendi|mehndi|henna|adhibas|ashirbad|aashirbad|engagement|akd?h?\s*-?\s*kabin|sangeet|aiburo|aiburobhat|pan\s*chini|paan\s*chini|ring/i;
const WEDDING = /^(?!.*(reception|bou\s*bhat|bouvat|bau\s*bhat|walima|boubhat)).*(biye|bibaho|bibaha|wedding|nikah|akd\b|kabin|shaadi|shadi)/i;
const AFTER = /reception|bou\s*bhat|bouvat|bau\s*bhat|boubhat|walima|bou\s*-?\s*bhat|dwiragaman|fira\s*jatra|firajatra/i;

export function dayStage(name: string): Stage | null {
  const n = name.trim();
  if (!n) return null;
  if (AFTER.test(n)) return 2;
  if (WEDDING.test(n)) return 1;
  if (BEFORE.test(n)) return 0;
  return null;
}

const STAGE_WORD = ["before the wedding", "the wedding", "after the wedding"];

/** The day whose date looks out of place, said in plain words, or null when the order is usual. */
export function dayOrderHint(days: { eventType: string; date: string }[]): string | null {
  const dated = days
    .map(d => ({ name: d.eventType.trim(), date: d.date.slice(0, 10), stage: dayStage(d.eventType) }))
    .filter((d): d is { name: string; date: string; stage: Stage } => !!d.date && d.stage !== null);
  const clash = (x: typeof dated[number], y: typeof dated[number]) =>
    (x.stage < y.stage && x.date > y.date) || (x.stage > y.stage && x.date < y.date);
  // The day out of step with the most others is the one most likely typed wrong (Bou Bhat a month early).
  let worst: typeof dated[number] | null = null, most = 0;
  for (const d of dated) {
    const n = dated.filter(o => o !== d && clash(d, o)).length;
    if (n > most || (n === most && n > 0 && worst && d.stage !== 1 && worst.stage === 1)) { worst = d; most = n; }
  }
  if (!worst) return null;
  const other = dated.find(o => o !== worst && clash(worst!, o))!;
  const side = worst.date < other.date ? "before" : "after";
  const usual = worst.stage === 1 ? `${worst.name} is usually after the days before the wedding and before the ones after it` : `${worst.name} is usually ${STAGE_WORD[worst.stage]}`;
  return `${usual}, but ${fmt(worst.date)} is ${side} ${other.name} (${fmt(other.date)}). Is the date right?`;
}

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function fmt(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return y && m && d ? `${d} ${MON[m - 1]} ${y}` : iso;
}
