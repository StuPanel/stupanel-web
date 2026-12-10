/**
 * The package picker's groups (quote form and program form): the chosen type's packages first, then the
 * rest by their own type in the studio's type order, so a long list stays tidy (Faisal 10-DEC-2026).
 * Packages whose type is not a studio type keep their own word; packages with none go last.
 */
export const NO_TYPE_GROUP = "No program type";

export function packageGroups<P extends { category?: string | null }>(list: P[], chosenType: string | undefined | null, typeNames: string[]): { label: string; list: P[] }[] {
  const key = (s?: string | null) => (s ?? "").trim().toLowerCase();
  const chosen = key(chosenType);
  const byKey = new Map<string, { label: string; list: P[] }>();
  for (const p of list) {
    const k = key(p.category);
    const g = byKey.get(k) ?? { label: k ? typeNames.find(t => key(t) === k) ?? (p.category ?? "").trim() : NO_TYPE_GROUP, list: [] };
    g.list.push(p);
    byKey.set(k, g);
  }
  const order = (k: string) => {
    if (chosen && k === chosen) return -1;
    if (!k) return 1e6;
    const i = typeNames.findIndex(t => key(t) === k);
    return i < 0 ? 1e5 : i;
  };
  const keys = [...byKey.keys()].sort((a, b) => order(a) - order(b) || a.localeCompare(b));
  const some = !!chosen && byKey.has(chosen);
  return keys.map(k => {
    const g = byKey.get(k)!;
    if (some && k === chosen) return { label: `For ${g.label}`, list: g.list };
    return { label: some ? `Other packages · ${g.label}` : g.label, list: g.list };
  });
}
