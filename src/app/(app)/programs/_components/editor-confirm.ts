import { askConfirm } from "@/components/feedback";
import { teamMailAsks } from "@/lib/ask-email";
import { loadEmailProblems, problemOf } from "@/lib/email-problems";
import type { WhoRow } from "@/components/who-gets-email";

/**
 * Before editor changes are saved, say who gets new work and who is taken off (Faisal 12-DEC-2026:
 * one wrong click must not message an editor). Saving tells the ticked ones by email and on their phone.
 */
export type EditorKey = { userId: string; role: string };

const roleLabel = (r: string) => (r === "photo_editor" ? "Photo editor" : r === "video_editor" ? "Video editor" : "Editor");
const keyOf = (e: EditorKey) => `${e.userId}:${e.role}`;

export function editorChanges(before: EditorKey[], after: EditorKey[]) {
  const had = new Set(before.map(keyOf)), now = new Set(after.map(keyOf));
  return {
    added: after.filter(e => !had.has(keyOf(e))),
    removed: before.filter(e => !now.has(keyOf(e))),
  };
}

/** The editors a save would tell, as lines of the "Who gets an email?" window (Faisal 25-DEC-2026). */
export async function editorRows(before: EditorKey[], after: EditorKey[], opts: {
  people: { id: string; firstName: string; lastName?: string | null; email?: string | null; inviteStatus?: string | null }[];
  /** New items for editors who already have work here (they are told too). */
  more?: { userId: string; role: string; count: number }[];
  /** The person saving: nobody is told about work they give themselves. */
  me?: string;
}): Promise<WhoRow[]> {
  if (!(await teamMailAsks())) return [];
  const { added, removed } = editorChanges(before, after), bad = await loadEmailProblems();
  const rows = new Map<string, WhoRow>();
  const put = (e: EditorKey, tag: string, tone: WhoRow["tone"], line: string) => {
    if (e.userId === opts.me) return;
    const old = rows.get(e.userId);
    if (old) { rows.set(e.userId, { ...old, ...(old.tag === tag ? {} : { tag: "Changed", tone: "amber" as const }), line: `${old.line}; ${line}` }); return; }
    const p = opts.people.find(x => x.id === e.userId), real = p?.email && !p.email.endsWith(".internal") ? p.email : null;
    rows.set(e.userId, {
      id: e.userId, name: p ? `${p.firstName} ${p.lastName ?? ""}`.trim() : "An editor", tag, tone, line, email: real,
      note: !real ? "No email address: only a phone notification" : problemOf(bad, real) ? "The last email to this address did not arrive" : undefined,
    });
  };
  for (const e of added) put(e, "Added", "green", `${roleLabel(e.role)}: new editing work`);
  for (const e of opts.more ?? []) put(e, "More work", "blue", `${roleLabel(e.role)}: ${e.count} new`);
  for (const e of removed) put(e, "Removed", "red", `${roleLabel(e.role)}: taken off this work`);
  return [...rows.values()];
}

/** One person can shoot and edit on the same program: one line for both. */
export function mergeRows(...lists: WhoRow[][]): WhoRow[] {
  const out = new Map<string, WhoRow>();
  for (const r of lists.flat()) {
    const old = out.get(r.id);
    out.set(r.id, !old ? r : { ...old, ...(old.tag === r.tag ? {} : { tag: "Changed", tone: "amber" as const }), line: [old.line, r.line].filter(Boolean).join("; "), note: old.note ?? r.note });
  }
  return [...out.values()];
}

/** Taking an editor off deletes the versions they already sent: that is asked on its own, in red, every time. */
export async function confirmLostWork(before: EditorKey[], after: EditorKey[], opts: { nameOf: (userId: string) => string; sentBy: (e: EditorKey) => number }): Promise<boolean> {
  const lost = editorChanges(before, after).removed.filter(e => opts.sentBy(e) > 0);
  if (!lost.length) return true;
  return askConfirm({
    title: "Delete work an editor already sent?",
    message: lost.map(e => { const n = opts.sentBy(e); return `${opts.nameOf(e.userId) || "An editor"} is taken off as ${roleLabel(e.role).toLowerCase()}: the ${n} version${n === 1 ? "" : "s"} they sent will be deleted.`; }).join("\n"),
    confirmLabel: "Delete their work", cancelLabel: "Go back", danger: true,
  });
}
