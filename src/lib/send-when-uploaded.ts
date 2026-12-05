"use client";

/**
 * "Send when uploaded" for an editor's work (Faisal 6-DEC-2026): a full video can take 30–40 minutes to upload.
 * The editor presses Send, closes the panel and goes on; the uploads keep running (uploadStore), and as soon
 * as every file of these videos / sets is up, the work is sent to the studio. If an upload fails, nothing is sent
 * and the editor is told to open Send work again.
 */
import { apiFetch } from "@/lib/api";
import { notify } from "@/components/feedback";
import { uploadStore, type UploadEntry } from "@/lib/upload-store";

type Item = { key: string; title?: string; notes?: string; link?: string };

/** The work key an upload belongs to ("Edited / full_video|Holud / sub" → "full_video|Holud"). */
export function uploadKey(u: UploadEntry): string | null {
  const f = u.folderName ?? "";
  if (!f.startsWith("Edited / ")) return null;
  return f.slice("Edited / ".length).split(" / ")[0].split("/")[0] || null;
}

export function sendWhenUploaded(job: {
  /** member/editing/<id> or public/work/<token> */
  base: string;
  /** The upload store's id for this work (assignment id or link token) */
  uploadId: string;
  items: Item[];
  notes?: string;
  /** Called after it was sent (e.g. reload the page if it is still open) */
  onSent?: () => void;
}) {
  const keys = new Set(job.items.map(i => i.key));
  let finished = false;
  let off: (() => void) | null = null;
  const check = (all: UploadEntry[]) => {
    if (finished) return;
    const mine = all.filter(u => u.bookingId === job.uploadId && !u.cancelled && keys.has(uploadKey(u) ?? ""));
    if (mine.some(u => !u.done && !u.error)) return; // still uploading
    finished = true;
    queueMicrotask(() => off?.());
    if (mine.some(u => u.error)) {
      notify("An upload didn't finish, so the work was not sent. Open Send work and send it again.", { error: true });
      return;
    }
    // Google Drive can take a moment to list a file that just finished
    setTimeout(() => void post(0), 3000);
  };
  const post = async (attempt: number) => {
    const r = await apiFetch(`${job.base}/submit-items`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: job.items, notes: job.notes }),
    }).catch(() => null);
    if (r?.ok) {
      notify(job.items.length > 1 ? `Uploaded — ${job.items.length} sent to the studio for review` : "Uploaded — sent to the studio for review");
      job.onSent?.();
      return;
    }
    const d = r ? await r.json().catch(() => ({})) : {};
    // Drive not listing the file yet / a network blip: try a few more times
    if (attempt < 4) { setTimeout(() => void post(attempt + 1), 4000 * (attempt + 1)); return; }
    notify((Array.isArray(d?.message) ? d.message[0] : d?.message) || "The files are uploaded but couldn't be sent. Open Send work and press Send.", { error: true });
  };
  off = uploadStore.subscribe(check);
}
