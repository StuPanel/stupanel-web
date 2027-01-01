/** The editors of a program as they are on the screen, before "Save editors". */
export type EditorRole = "photo_editor" | "video_editor";
export type Draft = { userId: string; role: EditorRole; editingDeadline: string; deliveryDeadline: string; studioNote: string; deliverables: string[] };
type Saved = { userId: string; role: string; editingDeadline?: string | null; deliveryDeadline?: string | null; studioNote?: string | null; progress?: { plan: string[] } };
export const lower = (k: string) => k.toLowerCase();
export const personKey = (d: { userId: string; role: string }) => `${d.userId}:${d.role}`;
export const toDraft = (list: Saved[]): Draft[] => list.map(a => ({
  userId: a.userId, role: a.role as EditorRole,
  editingDeadline: (a.editingDeadline ?? "").slice(0, 10), deliveryDeadline: (a.deliveryDeadline ?? "").slice(0, 10),
  studioNote: a.studioNote ?? "", deliverables: a.progress?.plan ?? [],
}));
/** The same choices in any order are the same. */
export const sig = (l: Draft[]) => JSON.stringify(l.map(d => JSON.stringify({ ...d, deliverables: [...d.deliverables].map(lower).sort() })).sort());

const FIELDS = ["editingDeadline", "deliveryDeadline", "studioNote"] as const;
/**
 * Choices made on an older list (`base` → `draft`), put on the newest one: only what was really chosen here changes it.
 * Someone added meanwhile stays, someone taken off meanwhile stays off (unless something of theirs was changed here).
 */
export function rebase(base: Draft[], draft: Draft[], now: Draft[]): Draft[] {
  const was = new Map(base.map(d => [personKey(d), d])), mine = new Map(draft.map(d => [personKey(d), d])), on = new Set(now.map(personKey));
  const has = (l: string[], k: string) => l.some(x => lower(x) === lower(k));
  const merged = now.flatMap(n => {
    const b = was.get(personKey(n)), d = mine.get(personKey(n));
    if (!d) return b ? [] : [n]; // taken off here, or added there meanwhile
    const out: Draft = { ...n };
    for (const f of FIELDS) if (d[f] !== (b?.[f] ?? "")) out[f] = d[f];
    const had = b?.deliverables ?? [];
    out.deliverables = [...n.deliverables.filter(k => !has(had, k) || has(d.deliverables, k)), ...d.deliverables.filter(k => !has(had, k) && !has(n.deliverables, k))];
    return [out];
  });
  const added = draft.filter(d => { if (on.has(personKey(d))) return false; const b = was.get(personKey(d)); return !b || sig([b]) !== sig([d]); });
  return [...merged, ...added];
}
