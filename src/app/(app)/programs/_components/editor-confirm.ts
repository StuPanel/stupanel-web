import { askConfirm } from "@/components/feedback";
import { teamMailAsks } from "@/lib/ask-email";

/**
 * Before editor changes are saved, say who gets new work and who is taken off (Faisal 12-DEC-2026:
 * one wrong click must not message an editor). Saving tells them by email and on their phone.
 * Resolves true straight away when nobody is added or taken off (only dates or notes changed).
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

export async function confirmEditorChanges(before: EditorKey[], after: EditorKey[], opts: {
  nameOf: (userId: string) => string;
  /** How many versions this editor already sent (they are deleted when the editor is taken off). */
  sentBy?: (e: EditorKey) => number;
  /** What happens with the save itself, e.g. "the program is saved too". */
  also?: string;
  /** New items for editors who already have work here (they are told too). */
  more?: { userId: string; role: string; count: number }[];
  /** The person saving: nobody is told about work they give themselves. */
  me?: string;
}): Promise<boolean> {
  const all = editorChanges(before, after), others = (e: EditorKey) => e.userId !== opts.me;
  const added = all.added.filter(others), removed = all.removed.filter(e => others(e) || (opts.sentBy?.(e) ?? 0) > 0);
  const more = (opts.more ?? []).filter(others);
  if (!added.length && !removed.length && !more.length) return true;
  const lost = removed.filter(e => (opts.sentBy?.(e) ?? 0) > 0);
  // Settings → Notifications → "Ask before emailing the team" off: save straight away — unless sent work would be deleted.
  if (!lost.length && !(await teamMailAsks())) return true;
  const who = (e: EditorKey) => `• ${opts.nameOf(e.userId) || "An editor"} — ${roleLabel(e.role)}`;
  const parts: string[] = [];
  if (added.length) parts.push(`Gets this editing work (email and phone notification):\n${added.map(who).join("\n")}`);
  if (more.length) parts.push(`Gets more editing work (email and phone notification):\n${more.map(e => `${who(e)}, ${e.count} new`).join("\n")}`);
  if (removed.length) parts.push(`Taken off this work (they are told):\n${removed.map(e => {
    const n = opts.sentBy?.(e) ?? 0;
    return who(e) + (n > 0 ? ` — the ${n} version${n === 1 ? "" : "s"} they sent will be deleted` : "");
  }).join("\n")}`);
  if (opts.also) parts.push(opts.also);
  const n = added.length + removed.length + more.length;
  return askConfirm({
    title: lost.length ? "Delete work an editor already sent?" : `Tell ${n} editor${n === 1 ? "" : "s"} now?`,
    message: parts.join("\n\n"),
    confirmLabel: lost.length ? "Save and delete their work" : "Save and tell them",
    cancelLabel: "Go back",
    danger: lost.length > 0,
  });
}
