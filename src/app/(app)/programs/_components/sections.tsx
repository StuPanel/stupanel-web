"use client";

import { OwnerMark } from "@/components/owner-mark";
import { useAuth } from "@/context/auth-context";
import { askClientMail, askEmail, askTeamMail } from "@/lib/ask-email";
import { NotePoints, type NotePerson } from "@/lib/note-points";
import { useState, useEffect, useCallback, useRef } from "react";
import { createPortal } from "react-dom";
import { ChevronRight, Loader2, HardDrive, Wallet, Link2, Cloud, ExternalLink, Check, Clapperboard, Palette, ChevronDown, HelpCircle, Upload, X, UserRound, Smartphone, Play } from "lucide-react";
import { askConfirm, notify } from "@/components/feedback";
import { cn } from "@/lib/utils";
import { apiFetch } from "@/lib/api";
import { API_URL as API } from "@/lib/api";
import { fmtDate } from "./constants";
import type { Booking, ShiftAssignment } from "./types";
import { Group, Tile } from "@/components/ui/apple";
import { AddWorkDrawer, WorkLinkDrawer } from "./editor-work";
import { isPhotoKey, keyOf, titleOf, type ProgramVideo } from "@/lib/work-items";
import { ProgramVideos } from "./program-videos";
import { VideoNamesCard, hasNames } from "./video-names";
import { editorPay, editorPayMissing } from "./editor-pay";
import { formatCurrency } from "@/lib/format";
import { WatchWork } from "./watch-work";
import { confirmLostWork, editorChanges, editorRows } from "./editor-confirm";
import { askWho } from "@/components/who-gets-email";
import { teamQuery } from "@/lib/who-gets-email";
import { askFor, isRec, useRecord, useSection, type Read } from "@/lib/use-section";
import { NotFresh, NotLoaded } from "@/components/ui/section-state";
import { useProgramNote } from "@/lib/note-saver";
import { lower, personKey, rebase, sig, toDraft, type Draft, type EditorRole } from "./editor-draft";
import { dayTitles } from "@/lib/coverage-side";

const readFileCount: Read<number> = v => (isRec(v) && Array.isArray(v.r2Files) ? v.r2Files.length : null);
export function DeliveryOverview({ booking }: { booking: Booking }) {
  const files = useSection(booking.deliveryMethod === "r2" ? `${API}/deliveries/${booking.id}` : "", readFileCount), n = files.data;
  const method = booking.deliveryMethod;
  const linksCount = (booking.deliveryLinks as any[])?.length ?? 0;

  const label = { drive_auto: "Google Drive folder", drive_link: "Drive link", r2: "StuPanel cloud" }[method ?? ""] ?? (method ? method : "");
  const openUrl = method === "drive_auto" ? booking.driveFolderUrl : method === "drive_link" ? booking.deliveryLink : null;
  const facts = !method ? [linksCount ? `${linksCount} link${linksCount === 1 ? "" : "s"} for the client` : "Nothing set yet", booking.deliveryDate ? `Delivered ${fmtDate(booking.deliveryDate)}` : null].filter(Boolean) : [
    method === "r2" ? (n !== null ? `${n} file${n === 1 ? "" : "s"}` : files.state === "error" ? "How many files is not known" : "Counting files…") : method === "drive_auto" ? "Folder ready" : null,
    `${linksCount} link${linksCount === 1 ? "" : "s"}`,
    booking.deliveryDate ? `Delivered ${fmtDate(booking.deliveryDate)}` : null,
  ].filter(Boolean);

  return (
    <div className="rounded-2xl border border-[#E6E2EE] p-3 flex items-center gap-3">
      <Tile icon={method === "r2" ? Cloud : method === "drive_link" ? Link2 : HardDrive} color={method ? "teal" : "ink"} size={36} />
      <div className="flex-1 min-w-0">
        <p className="text-[14px] font-bold text-[#17151F]">{method ? label : linksCount ? "Links" : "Delivery"}</p>
        <p className="text-[12.5px] text-[#6B6680] truncate">{facts.join(" · ")}</p>
      </div>
      {files.state === "error" && <button type="button" onClick={files.retry} className="h-9 px-3.5 rounded-full bg-[#F1EFF6] hover:bg-[#E4E0EC] text-[13px] font-semibold text-[#17151F] flex-shrink-0">Count again</button>}
      {openUrl && (
        <a href={openUrl} target="_blank" rel="noopener noreferrer" className="h-9 px-3.5 rounded-full bg-[#F1EFF6] hover:bg-[#E4E0EC] text-[13px] font-semibold text-[#17151F] inline-flex items-center gap-1.5 flex-shrink-0">
          <ExternalLink className="w-3.5 h-3.5" />Open
        </a>
      )}
    </div>
  );
}

const BRIEF = ["videoStyle", "photoStyle", "colorStyle", "musicInfo", "specialInstructions", "editingDeadline", "deliveryDeadline"] as const;
type Brief = Record<(typeof BRIEF)[number], string>;
const briefOf = (v: unknown) => Object.fromEntries(BRIEF.map(k => [k, isRec(v) && typeof v[k] === "string" ? v[k] : ""])) as Brief;

export function CreativeBriefSection({ booking, onSaved }: { booking: Booking; onSaved: () => void }) {
  const given = (booking as { creativeBrief?: unknown }).creativeBrief;
  /** What the server kept, until the program itself comes with it. */
  const [kept, setKept] = useState<{ over: unknown; brief: Brief } | null>(null);
  const brief = kept && kept.over === given ? kept.brief : briefOf(given);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<Brief>(brief);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const toggle = () => { setError(""); if (!editing) setForm(brief); setEditing(!editing); };

  async function save() {
    if (saving) return;
    setSaving(true); setError("");
    try {
      const r = await apiFetch(`${API}/bookings/${booking.id}/creative-brief`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form),
      }).catch(() => null);
      const d = await r?.json().catch(() => null);
      // Closed only when it is really saved; what was typed stays in the boxes until then.
      if (!r?.ok) { setError(r ? (Array.isArray(d?.message) ? d.message[0] : d?.message) || "The brief was not saved. Try again." : "No answer came, so the brief may not be saved. Check the internet and save it again."); return; }
      setKept({ over: given, brief: briefOf(d?.creativeBrief ?? form) });
      setEditing(false); onSaved();
    } finally { setSaving(false); }
  }

  const hasInfo = brief.videoStyle || brief.photoStyle || brief.colorStyle || brief.musicInfo || brief.specialInstructions;

  return (
    <div className="rounded-2xl border border-[#E6E2EE] overflow-hidden">
      <div className="flex items-center gap-3 p-3">
        <Tile icon={Palette} color="orchid" size={36} />
        <div className="flex-1 min-w-0">
          <p className="text-[14px] font-bold text-[#17151F]">Creative brief</p>
          <p className="text-[12.5px] text-[#6B6680] truncate">{hasInfo ? "Style, colour and notes for the editors" : "Not written yet"}</p>
        </div>
        <button type="button" onClick={toggle} disabled={saving} className="h-9 px-3.5 rounded-full bg-[#F1EFF6] hover:bg-[#E4E0EC] text-[13px] font-semibold text-[#17151F] flex-shrink-0 disabled:opacity-50">{editing ? "Cancel" : hasInfo ? "Edit" : "Write"}</button>
      </div>

      {editing ? (
        <div className="p-3 pt-0 space-y-3">
          {([
            { key: "videoStyle", label: "Video Style", placeholder: "Cinematic, emotional storytelling..." },
            { key: "photoStyle", label: "Photo Style", placeholder: "Light & airy, natural tones..." },
            { key: "colorStyle", label: "Color Grade", placeholder: "Warm tones, filmic look..." },
            { key: "musicInfo", label: "Music", placeholder: "e.g. Soft instrumental, upbeat for the reel" },
          ] as const).map(({ key, label, placeholder }) => (
            <div key={key}>
              <p className="text-[12.5px] font-semibold text-[#4A4658] mb-1">{label}</p>
              <input aria-label={label} value={form[key]} onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}
                placeholder={placeholder} className="w-full h-10 px-3 rounded-[10px] bg-[#F5F3FA] text-sm text-[#17151F] placeholder:text-[#A29DB3] border border-transparent outline-none focus:bg-white focus:border-[#7D5CEF]" />
            </div>
          ))}
          <div>
            <p className="text-[12.5px] font-semibold text-[#4A4658] mb-1">Special Instructions</p>
            <textarea value={form.specialInstructions} onChange={e => setForm(f => ({ ...f, specialInstructions: e.target.value }))}
              placeholder="Highlight the first dance, include all family moments..." rows={3}
              className="w-full px-3 py-2.5 rounded-[10px] bg-[#F5F3FA] text-sm text-[#17151F] placeholder:text-[#A29DB3] border border-transparent outline-none focus:bg-white focus:border-[#7D5CEF] resize-none" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-[12.5px] font-semibold text-[#4A4658] mb-1">Editing Deadline</p>
              <input type="date" value={form.editingDeadline} onChange={e => setForm(f => ({ ...f, editingDeadline: e.target.value }))}
                className="w-full h-10 px-3 rounded-[10px] bg-[#F5F3FA] text-sm text-[#17151F] placeholder:text-[#A29DB3] border border-transparent outline-none focus:bg-white focus:border-[#7D5CEF]" />
            </div>
            <div>
              <p className="text-[12.5px] font-semibold text-[#4A4658] mb-1">Delivery Deadline</p>
              <input type="date" value={form.deliveryDeadline} onChange={e => setForm(f => ({ ...f, deliveryDeadline: e.target.value }))}
                className="w-full h-10 px-3 rounded-[10px] bg-[#F5F3FA] text-sm text-[#17151F] placeholder:text-[#A29DB3] border border-transparent outline-none focus:bg-white focus:border-[#7D5CEF]" />
            </div>
          </div>
          {error && <p role="alert" className="text-[13px] font-semibold text-[#C2304F] bg-[#FDECEF] px-3.5 py-2.5 rounded-[12px]">{error}</p>}
          <button onClick={() => void save()} disabled={saving}
            className="w-full h-11 bg-[#7D5CEF] hover:bg-[#6143CF] text-white text-sm font-semibold rounded-full flex items-center justify-center gap-2">
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />} {error ? "Save again" : "Save brief"}
          </button>
        </div>
      ) : hasInfo ? (
        <div className="px-3 pb-3 pt-2.5 space-y-2 border-t border-[#EEEBF4]">
          {brief.videoStyle && <div className="flex gap-2 text-sm"><span className="text-[#8A8599] shrink-0 w-24">Video Style</span><span className="text-[#17151F]">{brief.videoStyle}</span></div>}
          {brief.photoStyle && <div className="flex gap-2 text-sm"><span className="text-[#8A8599] shrink-0 w-24">Photo Style</span><span className="text-[#17151F]">{brief.photoStyle}</span></div>}
          {brief.colorStyle && <div className="flex gap-2 text-sm"><span className="text-[#8A8599] shrink-0 w-24">Color Grade</span><span className="text-[#17151F]">{brief.colorStyle}</span></div>}
          {brief.musicInfo && <div className="flex gap-2 text-sm"><span className="text-[#8A8599] shrink-0 w-24">Music</span><span className="text-[#17151F]">{brief.musicInfo}</span></div>}
          {brief.specialInstructions && <p className="text-xs text-[#4A4658] bg-[#F7F4FE] rounded-lg px-3 py-2 mt-1">{brief.specialInstructions}</p>}
          {(brief.editingDeadline || brief.deliveryDeadline) && (
            <div className="flex gap-4 text-xs text-[#6B6680] pt-1">
              {brief.editingDeadline && <span>Edit by {brief.editingDeadline}</span>}
              {brief.deliveryDeadline && <span>Deliver by {brief.deliveryDeadline}</span>}
            </div>
          )}
        </div>
      ) : (
        null
      )}
    </div>
  );
}

const ASSIGNMENT_STATUS_CFG: Record<string, { label: string; cls: string }> = {
  assigned:           { label: "Assigned",          cls: "bg-[#F1EFF6] text-[#4A4658]" },
  in_progress:        { label: "In Progress",        cls: "bg-[#E8F0FA] text-[#1F5C99]" },
  submitted:          { label: "Submitted",          cls: "bg-[#FFF3E0] text-[#9A5B00]" },
  under_review:       { label: "Under Review",       cls: "bg-[#FFF3E0] text-[#9A5B00]" },
  revision_requested: { label: "Revision Needed",    cls: "bg-[#FDECEF] text-[#C2304F]" },
  resubmitted:        { label: "Resubmitted",        cls: "bg-[#FFF3E0] text-[#9A5B00]" },
  approved:           { label: "Approved",           cls: "bg-[#E7F5EE] text-[#1F8A5B]" },
  delivered:          { label: "Delivered",          cls: "bg-[#E7F5EE] text-[#1F8A5B]" },
};

type EditorAssignment = {
  id: string; userId: string; role: string; status: string;
  editingDeadline?: string; deliveryDeadline?: string; studioNote?: string;
  user?: { firstName: string; lastName?: string; phone?: string | null };
  submissions?: Submission[];
  /** The studio's list of what to deliver and how far the editor is. */
  progress?: { plan: string[]; approved: string[]; missing: string[]; total: number; done: number; canComplete: boolean };
  /** Whether they may start yet: from the shoot day of their own items. */
  start?: { open: boolean; from: string | null } | null;
};
/** Choices not saved yet, per program, with the list they were made on: they survive a look at another tab. */
const unsaved = new Map<string, { base: Draft[]; draft: Draft[] }>();
const readEditors: Read<EditorAssignment[]> = v => (Array.isArray(v) && v.every(a => isRec(a) && typeof a.id === "string" && typeof a.userId === "string" && typeof a.role === "string") ? v as EditorAssignment[] : null);
const readVideos: Read<ProgramVideo[]> = v => (Array.isArray(v) && v.every(x => isRec(x) && typeof x.key === "string") ? v as ProgramVideo[] : null);
const PLAN_TYPES: Record<"photo_editor" | "video_editor", string[]> = {
  video_editor: ["teaser", "highlight_video", "full_video", "reel", "other"],
  photo_editor: ["photo_delivery", "album", "other"],
};
type Submission = {
  id: string; reviewStatus: string; deliverableType: string; submittedAt: string;
  /** One video of the type ("full_video|Holud") and its name; older work has none. */
  itemKey?: string | null; title?: string | null; batchId?: string | null;
  deliveryLink?: string | null; driveLink?: string | null; dropboxLink?: string | null; wetransferLink?: string | null;
  notes?: string | null; revisionNotes?: string | null; reviewFeedback?: string | null;
  /** Who asked for the change: a user id, or "client". */
  reviewedBy?: string | null;
  /** Copy of an approved version into the client's delivery folder. */
  copy?: { status: "copying" | "done" | "failed" | "skipped"; done?: number; total?: number; error?: string; at: string } | null;
};
/**
 * What an editor must deliver: kinds, and for each kind either one for the whole program or one per day.
 * The studio can also type its own ("Holud same-day edit"). Each becomes its own row for the editor,
 * sent and reviewed on its own.
 */

/** What an editor sent, newest first — open the files, approve, or ask for changes. */
function Submissions({ bookingId, a, onChanged, onDelivered, reading, onLook }: { bookingId: string; a: EditorAssignment; onChanged: () => void; onDelivered?: () => void;
  /** The editors are being read right now, and read them again. */ reading: boolean; onLook: () => void }) {
  const subs = a.submissions ?? [];
  // When a copy to the delivery folder finishes, the program's Delivery card should show it too.
  const doneKey = subs.filter(x => x.copy?.status === "done").map(x => x.id).join(",");
  const firstDone = useRef(doneKey);
  useEffect(() => {
    if (doneKey !== firstDone.current) { firstDone.current = doneKey; onDelivered?.(); }
  }, [doneKey, onDelivered]);
  const [fbFor, setFbFor] = useState<string | null>(null);
  /** A sent version being watched here */
  const [watching, setWatching] = useState<{ s: Submission; title: string } | null>(null);
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [showAll, setShowAll] = useState<string | null>(null);
  // While files are being copied to delivery, check again every few seconds.
  const copying = subs.some(x => x.copy?.status === "copying" && Date.now() - new Date(x.copy.at).getTime() < 10 * 60_000);
  useEffect(() => {
    if (!copying || reading) return;
    const t = setTimeout(onLook, 4000);
    return () => clearTimeout(t);
  }, [copying, reading, onLook]);
  if (!subs.length) return null;

  /** No answer came: it may have worked or not, so what is there now is looked up. */
  const unsure = () => { notify("No answer came, so we are checking what was saved. Check the internet.", { error: true }); onChanged(); };

  async function retryCopy(s: Submission) {
    setBusy(s.id);
    try {
      const r = await apiFetch(`${API}/bookings/${bookingId}/editor-assignments/${a.id}/submissions/${s.id}/copy`, { method: "POST" }).catch(() => null);
      if (!r) { unsure(); return; }
      if (!r.ok) { notify("Couldn't start the copy", { error: true }); return; }
      notify("Copying to the delivery folder again");
      onChanged();
    } finally { setBusy(null); }
  }

  /**
   * Approving the new version of something the client asked to change tells the client "your change is done".
   * With "Ask before emailing a client" on, the studio chooses. "" = email, "?notify=0" = no email, null = cancelled.
   */
  async function askChangeDone(types: string[]): Promise<"" | "?notify=0" | null> {
    const d = await apiFetch(`${API}/bookings/${bookingId}/corrections`).then(r => (r.ok ? r.json() : null)).catch(() => null) as { requests?: { type: string; status: string }[] } | null;
    // Not known if the client asked for it: the studio is asked too, rather than an email going out by itself.
    if (d?.requests && !d.requests.some(x => x.status === "open" && types.includes(x.type))) return "";
    return askClientMail("the “your change is done” email", { both: "Approve and email", only: "Approve, no email" });
  }

  async function review(s: Submission, status: "approved" | "revision_requested") {
    if (status === "approved") {
      const own = !!s.driveLink && /drive\.google\.com\/drive(\/u\/\d+)?\/folders\//.test(s.driveLink);
      const ok = await askConfirm({
        title: `Approve ${titleOf(keyOf(s), s.title)}?`,
        message: own ? "The files will be copied to the client's delivery folder." : "Mark this work as approved.",
        confirmLabel: "Approve",
      });
      if (!ok) return;
    }
    const q = status === "approved" ? await askChangeDone([keyOf(s)]) : "";
    if (q === null) return;
    // The editor is emailed about the review: say so first (Faisal 12-DEC-2026).
    const editor = `${a.user?.firstName ?? ""} ${a.user?.lastName ?? ""}`.trim();
    const t = await askTeamMail(status === "approved" ? `an email that ${titleOf(keyOf(s), s.title)} is approved` : "an email asking for changes, with your note", {
      names: [editor || "The editor"], both: status === "approved" ? "Approve and email" : "Ask and email", only: status === "approved" ? "Approve only" : "Ask only",
    });
    if (t === null) return;
    const qs = [q.replace(/^\?/, ""), t === "quiet" ? "team=0" : ""].filter(Boolean).join("&");
    setBusy(s.id);
    try {
      const r = await apiFetch(`${API}/bookings/${bookingId}/editor-assignments/${a.id}/submissions/${s.id}/review${qs ? `?${qs}` : ""}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, feedback: status === "revision_requested" ? feedback.trim() || undefined : undefined }),
      }).catch(() => null);
      if (!r) { unsure(); return; }
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { notify(d?.message || "Couldn't save", { error: true }); return; }
      notify(status === "approved" ? (d.copying ? "Approved — copying the files to the delivery folder" : "Approved") : "Changes asked — the editor will see your note");
      setFbFor(null); setFeedback("");
      onChanged();
    } finally { setBusy(null); }
  }

  // One card per video / photo set (Holud full video, Teaser…); each is reviewed on its own, the newest version counts.
  const byType = new Map<string, Submission[]>();
  for (const x of subs) if (x.reviewStatus !== "replaced") byType.set(keyOf(x), [...(byType.get(keyOf(x)) ?? []), x]);
  const groups = [...byType.entries()].map(([type, l]) => {
    const versions = [...l].sort((p, q) => q.submittedAt.localeCompare(p.submittedAt));
    return { type, name: titleOf(type, versions.find(v => v.title)?.title), versions, latest: versions[0] };
  }).sort((p, q) => (p.latest.reviewStatus === "pending" ? 0 : 1) - (q.latest.reviewStatus === "pending" ? 0 : 1) || q.latest.submittedAt.localeCompare(p.latest.submittedAt));
  const tone = (st: string) => st === "approved" ? "bg-[#E9F5EF] text-[#1F8A5B]" : st === "revision_requested" ? "bg-[#FDECEF] text-[#C2304F]" : "bg-[#EEE8FD] text-[#5B3FD0]";
  const label = (st: string) => st === "approved" ? "Approved" : st === "revision_requested" ? "Changes asked" : "To review";
  const linksOf = (x: Submission) => [
    // A folder the editor uploaded to: watched here (the work Drive account may not be the one in this browser)
    x.driveLink && (/folders\//.test(x.driveLink) ? { href: x.driveLink, text: "Open files", watch: x } : { href: x.driveLink, text: "Drive" }),
    x.deliveryLink && { href: x.deliveryLink, text: "Link" },
    x.dropboxLink && { href: x.dropboxLink, text: "Dropbox" },
    x.wetransferLink && { href: x.wetransferLink, text: "WeTransfer" },
  ].filter(Boolean) as { href: string; text: string; watch?: Submission }[];
  const waiting = groups.filter(g => g.latest.reviewStatus === "pending");
  async function approveAll() {
    const own = waiting.some(g => !!g.latest.driveLink && /folders\//.test(g.latest.driveLink));
    const ok = await askConfirm({
      title: `Approve all ${waiting.length}?`,
      message: `${waiting.map(g => g.name).join(", ")}.${own ? " The files go to the client's delivery folder." : ""} To ask for a change on one, use Ask for changes on that one instead.`,
      confirmLabel: `Approve ${waiting.length}`,
    });
    if (!ok) return;
    const q = await askChangeDone(waiting.map(g => g.type));
    if (q === null) return;
    const editor = `${a.user?.firstName ?? ""} ${a.user?.lastName ?? ""}`.trim();
    const t = await askTeamMail(`an email that ${waiting.length} are approved`, { names: [editor || "The editor"], both: "Approve and email", only: "Approve only" });
    if (t === null) return;
    const qs = [q.replace(/^\?/, ""), t === "quiet" ? "team=0" : ""].filter(Boolean).join("&");
    setBusy("all");
    try {
      const r = await apiFetch(`${API}/bookings/${bookingId}/editor-assignments/${a.id}/review-many${qs ? `?${qs}` : ""}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: waiting.map(g => ({ id: g.latest.id, status: "approved" })) }),
      }).catch(() => null);
      if (!r) { unsure(); return; }
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { notify((Array.isArray(d?.message) ? d.message[0] : d?.message) || "Couldn't save", { error: true }); return; }
      notify(`${waiting.length} approved${d.copying ? " — copying to the delivery folder" : ""}`);
      onChanged();
    } finally { setBusy(null); }
  }
  return (
    <div className="space-y-2 pt-1">
      {watching && <WatchWork bookingId={bookingId} assignmentId={a.id} submissionId={watching.s.id} title={watching.title} driveLink={watching.s.driveLink} onClose={() => setWatching(null)} />}
      {waiting.length > 1 && (
        <div className="flex items-center gap-2 rounded-xl bg-[#EEE8FD] px-3 py-2">
          <p className="flex-1 text-[12.5px] font-semibold text-[#4A2FB8]">{waiting.length} to review — each one on its own, or all at once</p>
          <button type="button" disabled={busy === "all"} onClick={approveAll}
            className="h-8 px-3.5 rounded-full bg-[#17151F] text-white text-[12px] font-semibold inline-flex items-center gap-1 disabled:opacity-60">
            {busy === "all" ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}Approve all
          </button>
        </div>
      )}
      {groups.map(g => {
        const s = g.latest;
        const older = g.versions.slice(1);
        return (
          <div key={g.type} className="rounded-xl bg-[#F7F5FB] px-3 py-2.5 space-y-2">
            <div className="flex items-center gap-2">
              <span className="text-[13px] font-semibold text-[#17151F] flex-1 min-w-0 break-words">
                {g.name} · v{g.versions.length}
              </span>
              <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${tone(s.reviewStatus)}`}>{s.reviewStatus === "revision_requested" && s.reviewedBy === "client" ? "Client asked for a change" : label(s.reviewStatus)}</span>
            </div>
            <p className="text-[11px] text-[#6B6680]">Sent {new Date(s.submittedAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</p>
            {(s.revisionNotes || s.notes) && <p className="text-[12px] text-[#4A4658] whitespace-pre-line">{[s.revisionNotes, s.notes].filter(Boolean).join("\n")}</p>}
            {s.reviewFeedback && <p className="text-[12px] text-[#C2304F] whitespace-pre-line">{s.reviewedBy === "client" ? "Client:" : "Your note:"} {s.reviewFeedback}</p>}
            <div className="flex flex-wrap items-center gap-1.5">
              {linksOf(s).map(l => l.watch ? (
                <button key={l.href} type="button" onClick={() => setWatching({ s: l.watch!, title: `${g.name} · v${g.versions.length - g.versions.indexOf(l.watch!)}` })}
                  className="h-8 px-3 rounded-full bg-white text-[12px] font-semibold text-[#5B3FD0] inline-flex items-center gap-1 shadow-[0_1px_2px_rgba(22,18,40,.06)]">
                  <Play className="w-3 h-3" fill="currentColor" />{l.text}
                </button>
              ) : (
                <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer"
                  className="h-8 px-3 rounded-full bg-white text-[12px] font-semibold text-[#5B3FD0] inline-flex items-center gap-1 shadow-[0_1px_2px_rgba(22,18,40,.06)]">
                  <ExternalLink className="w-3 h-3" />{l.text}
                </a>
              ))}
              {s.reviewStatus === "pending" && (
                <>
                  <span className="flex-1" />
                  <button type="button" disabled={busy === s.id} onClick={() => { setFbFor(fbFor === s.id ? null : s.id); setFeedback(""); }}
                    className="h-8 px-3 rounded-full text-[12px] font-semibold text-[#C2304F] hover:bg-[#FDECEF]">Ask for changes</button>
                  <button type="button" disabled={busy === s.id} onClick={() => review(s, "approved")}
                    className="h-8 px-3.5 rounded-full bg-[#17151F] text-white text-[12px] font-semibold inline-flex items-center gap-1 disabled:opacity-60">
                    {busy === s.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}Approve
                  </button>
                </>
              )}
            </div>
            {s.reviewStatus === "approved" && s.copy && s.copy.status !== "skipped" && (() => {
              const c = s.copy;
              const stale = c.status === "copying" && Date.now() - new Date(c.at).getTime() > 10 * 60_000;
              if (c.status === "done") return <p className="text-[12px] font-semibold text-[#1F8A5B]">✓ In the client&apos;s delivery folder ({c.total ?? 0} file{c.total === 1 ? "" : "s"})</p>;
              if (c.status === "copying" && !stale) return (
                <div className="space-y-1">
                  <p className="text-[12px] font-semibold text-[#5B3FD0] inline-flex items-center gap-1.5"><Loader2 className="w-3 h-3 animate-spin" />Copying to delivery… {c.done ?? 0}/{c.total || "?"}</p>
                  {!!c.total && <div className="h-1.5 rounded-full bg-[#E4DCFB] overflow-hidden"><div className="h-full bg-[#7D5CEF] rounded-full transition-all" style={{ width: `${Math.round(((c.done ?? 0) / c.total) * 100)}%` }} /></div>}
                </div>
              );
              return (
                <div className="flex items-center gap-2">
                  <p className="text-[12px] text-[#C2304F] flex-1">Couldn&apos;t copy to the delivery folder{c.error ? ` — ${c.error}` : ""}.</p>
                  <button type="button" disabled={busy === s.id} onClick={() => retryCopy(s)} className="h-8 px-3 rounded-full bg-white text-[12px] font-semibold text-[#5B3FD0] shadow-[0_1px_2px_rgba(22,18,40,.06)]">Try again</button>
                </div>
              );
            })()}
            {fbFor === s.id && (
              <div className="space-y-2 animate-in fade-in slide-in-from-top-1 duration-200">
                <textarea autoFocus value={feedback} onChange={e => setFeedback(e.target.value)} rows={3}
                  placeholder="What should the editor change?"
                  className="w-full px-3 py-2 rounded-xl bg-white text-sm resize-none focus:outline-none focus:ring-2 focus:ring-[#5B3FD0]/40" />
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setFbFor(null)} className="h-8 px-3 rounded-full text-[12px] font-semibold text-[#4A4658]">Cancel</button>
                  <button type="button" disabled={!feedback.trim() || busy === s.id} onClick={() => review(s, "revision_requested")}
                    className="h-8 px-3.5 rounded-full bg-[#C2304F] text-white text-[12px] font-semibold disabled:opacity-50">Send to editor</button>
                </div>
              </div>
            )}
            {older.length > 0 && (
              <div>
                <button type="button" onClick={() => setShowAll(v => (v === g.type ? null : g.type))} className="text-[12px] font-semibold text-[#5B3FD0]">
                  {showAll === g.type ? "Hide earlier versions" : `Earlier versions (${older.length})`}
                </button>
                {showAll === g.type && older.map((o, i) => (
                  <div key={o.id} className="flex items-center gap-2 text-[12px] text-[#6B6680] mt-1">
                    <b className="text-[#4A4658]">v{older.length - i}</b>
                    <span>{label(o.reviewStatus)}</span>
                    {linksOf(o).map(l => l.watch
                      ? <button key={l.href} type="button" onClick={() => setWatching({ s: l.watch!, title: `${g.name} · v${older.length - i}` })} className="font-semibold text-[#5B3FD0]">{l.text}</button>
                      : <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#5B3FD0]">{l.text}</a>)}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

const NOBODY: EditorAssignment[] = [], NO_VIDEOS: ProgramVideo[] = [];
export function EditorsSection({ booking, teamMembers, onSaved, onReviewed, onPay }: { booking: Booking; teamMembers: { id: string; memberId: string; isOwner?: boolean; firstName: string; lastName?: string; memberRoles: string[]; isActive?: boolean; payRate?: number | string | null; payRateType?: string | null }[]; onSaved: () => void;
  /** A version was approved or sent back (the client's change requests may have closed). */
  onReviewed?: () => void;
  /** Open the place where this person's pay is written. */
  onPay?: (userId: string) => void }) {
  const me = useAuth().user;
  const editorsUrl = `${API}/bookings/${booking.id}/editors`;
  /** Two reads, each with its own state: an empty list is only shown when it really came. */
  const editors = useRecord(editorsUrl, readEditors), vids = useRecord(`${API}/bookings/${booking.id}/videos`, readVideos);
  const loaded = editors.data, assignments = loaded ?? NOBODY, loading = !loaded;
  const [saving, setSaving] = useState(false);
  // What is on the screen; it differs from `assignments` until "Save" (one message per editor, not one per click).
  // `over` = the saved list it was made on. A newer list keeps what was chosen here and takes the rest from there.
  const [chosen, setChosen] = useState<{ over: EditorAssignment[] | null; list: Draft[] }>({ over: null, list: [] });
  if (loaded && chosen.over !== loaded) {
    const kept = chosen.over ? { base: toDraft(chosen.over), draft: chosen.list } : unsaved.get(booking.id), now = toDraft(loaded);
    setChosen({ over: loaded, list: kept ? rebase(kept.base, kept.draft, now) : now });
  }
  const draft = chosen.list;
  const setDraft = (next: Draft[] | ((prev: Draft[]) => Draft[])) => setChosen(c => ({ ...c, list: typeof next === "function" ? next(c.list) : next }));
  const [completing, setCompleting] = useState<string | null>(null);
  const [work, setWork] = useState<{ kind: "add" | "link"; a: EditorAssignment } | null>(null);
  /** Which editors are open (unset: open when there is work to review). */
  const [edOpen, setEdOpen] = useState<Record<string, boolean>>({});
  const [help, setHelp] = useState(false);
  // The program's own list of videos (Faisal 5-DEC): written once, each given to an editor, used by Music.
  const videos = vids.data ?? NO_VIDEOS;

  const base = toDraft(assignments);
  const dirty = !loading && sig(draft) !== sig(base);
  useEffect(() => {
    if (loading) return;
    if (dirty) unsaved.set(booking.id, { base: toDraft(assignments), draft });
    else unsaved.delete(booking.id);
  }, [loading, dirty, draft, assignments, booking.id]);
  // Closing the page would lose the choices.
  useEffect(() => {
    if (!dirty) return;
    const stop = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", stop);
    return () => window.removeEventListener("beforeunload", stop);
  }, [dirty]);

  // The program's days, so the studio can ask for one film per day (Holud, Wedding…).
  // A day at two places is offered once for each place ("Holud · Bride's side").
  const titles = dayTitles(booking.eventDays);
  const programDays = [...new Set(titles.filter(Boolean))];
  const dates: Record<string, string> = {};
  titles.forEach((t, i) => { const d = booking.eventDays?.[i]?.date; if (t && d && (!dates[t] || d < dates[t])) dates[t] = d; });

  const { load, put } = editors, lookAgain = useCallback(() => { void load(); }, [load]);
  const silentReload = () => { void load(); onReviewed?.(); };

  const nameOf = (userId: string) => {
    const m = teamMembers.find(x => x.id === userId);
    const u = m ?? assignments.find(a => a.userId === userId)?.user;
    return u ? `${u.firstName} ${u.lastName ?? ""}`.trim() : "";
  };
  const peopleFor = (role: EditorRole) => teamMembers
    .filter(m => m.isActive !== false || draft.some(e => e.userId === m.id))
    .map(m => ({ id: m.id, name: `${m.firstName} ${m.lastName ?? ""}`.trim(), fits: m.memberRoles.includes(role), owner: m.isOwner }));
  const has = (e: Draft, key: string) => e.deliverables.some(k => lower(k) === lower(key));
  const chosenFor = (role: EditorRole) => (key: string) => draft.filter(e => e.role === role && has(e, key)).map(e => e.userId);
  /** Who has an item now (names). An item given outside its own kind still shows. */
  const whoHas = (key: string) => [...new Set(draft.filter(e => has(e, key)).map(e => nameOf(e.userId) || "An editor"))];
  const savedOne = (userId: string, role: string) => assignments.find(a => a.userId === userId && a.role === role);
  const fresh = (userId: string, role: EditorRole, deliverables: string[]): Draft =>
    ({ ...(base.find(b => b.userId === userId && b.role === role) ?? { userId, role, editingDeadline: "", deliveryDeadline: "", studioNote: "" }), deliverables });

  function assign(role: EditorRole, key: string, ids: string[]) {
    setDraft(prev => {
      const next = prev.map(e => e.role !== role ? e
        : ids.includes(e.userId) ? (has(e, key) ? e : { ...e, deliverables: [...e.deliverables, key] })
        : has(e, key) ? { ...e, deliverables: e.deliverables.filter(k => lower(k) !== lower(key)) } : e);
      for (const id of ids) if (!next.some(e => e.userId === id && e.role === role)) next.push(fresh(id, role, [key]));
      // Someone left with nothing goes off the program, unless they already sent work (it would be deleted).
      return next.filter((e, i) => e.deliverables.length > 0 || !prev[i]?.deliverables.length || (savedOne(e.userId, e.role)?.submissions?.length ?? 0) > 0);
    });
  }
  function assignAll(role: EditorRole, id: string) {
    const mine = videos.filter(v => isPhotoKey(v.key) === (role === "photo_editor"));
    const free = mine.filter(v => !draft.some(e => has(e, v.key))).map(v => v.key);
    setDraft(prev => {
      const old = prev.find(e => e.userId === id && e.role === role);
      if (!old) return [...prev, fresh(id, role, free.length ? free : base.find(b => b.userId === id && b.role === role)?.deliverables ?? [])];
      if (free.length) return prev.map(e => e === old ? { ...e, deliverables: [...e.deliverables, ...free] } : e);
      return mine.length || savedOne(id, role)?.submissions?.length ? prev : prev.filter(e => e !== old);
    });
  }
  const takeOff = (e: Draft) => setDraft(prev => prev.filter(x => !(x.userId === e.userId && x.role === e.role)));
  const setField = (e: Draft, field: "editingDeadline" | "deliveryDeadline" | "studioNote", value: string) =>
    setDraft(prev => prev.map(x => x.userId === e.userId && x.role === e.role ? { ...x, [field]: value } : x));
  const wholeOf = (role: EditorRole) => draft.filter(e => e.role === role && !e.deliverables.length).map(e => ({ id: e.userId, name: nameOf(e.userId) || "An editor" }));

  const { added, removed } = editorChanges(base, draft);
  const more = draft.flatMap(e => {
    const old = base.find(b => b.userId === e.userId && b.role === e.role);
    const count = old ? e.deliverables.filter(k => !has(old, k)).length : 0;
    return count ? [{ userId: e.userId, role: e.role, count }] : [];
  });

  /** A video was added or taken off; one taken off is no longer given to anyone here either. */
  function videosSaved(list: ProgramVideo[]) {
    const gone = new Set(videos.filter(v => !list.some(x => x.key === v.key)).map(v => lower(v.key)));
    if (gone.size) setDraft(prev => prev.map(d => ({ ...d, deliverables: d.deliverables.filter(k => !gone.has(lower(k)) || !!base.find(b => personKey(b) === personKey(d))?.deliverables.some(x => lower(x) === lower(k))) })));
    vids.put(list); void load();
  }
  const changedMeanwhile = "The editors of this program were changed meanwhile. Your choices are still here: look at the list, then save again.";

  async function save() {
    if (saving) return;
    // The whole list is sent, and someone who is not on it is taken off: never from a list that is not the newest.
    setSaving(true);
    const { data: now } = await askFor(editorsUrl, readEditors, new AbortController());
    setSaving(false);
    if (!now) { notify("The newest list of editors did not load, so nothing was saved. Your choices are still here. Try again.", { error: true }); return; }
    const moved = sig(toDraft(now)) !== sig(base);
    if (moved || editors.failed) put(now);
    if (moved) { notify(changedMeanwhile, { error: true }); return; }
    // Say who gets new work and who is taken off before anyone is told (Faisal 12-DEC-2026); no tick, no email (25-DEC-2026).
    if (!(await confirmLostWork(base, draft, { nameOf, sentBy: e => savedOne(e.userId, e.role)?.submissions?.length ?? 0 }))) return;
    const rows = await editorRows(base, draft, { people: teamMembers, more, me: me?.id });
    let q = "";
    if (rows.length) {
      const noNames = !hasNames(booking.videoNames) && [...added, ...more].some(e => e.role === "video_editor");
      const ticked = await askWho({ rows, save: "Save", message: noNames ? "The bride's and groom's names are not written yet. You can add them above, before or after this. Take the tick off anyone who should not be told." : undefined });
      if (!ticked) return;
      q = teamQuery(rows, ticked);
    }
    setSaving(true);
    try {
      const r = await apiFetch(`${API}/bookings/${booking.id}/editors${q ? `?${q}` : ""}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        // Empty dates and notes are sent too, so clearing one is saved.
        body: JSON.stringify({ editors: draft, known: base.map(personKey) }),
      }).catch(() => null);
      const d = await r?.json().catch(() => null);
      if (!r?.ok) {
        notify(!r ? "No answer came, so we are checking what was saved. Your choices are still here." : d?.code === "EDITORS_CHANGED" ? changedMeanwhile : d?.message || "Couldn't save the editors", { error: true });
        if (!r || r.status === 409) void load();
        return;
      }
      const saved = readEditors(d, new URLSearchParams());
      unsaved.delete(booking.id);
      // Something chosen while it was being saved stays, as not saved yet.
      if (saved) { setChosen(c => ({ over: saved, list: rebase(draft, c.list, toDraft(saved)) })); put(saved); } else { setChosen({ over: null, list: [] }); void load(); }
      notify("Editors saved");
      onSaved();
    } finally { setSaving(false); }
  }

  const gone = assignments.filter(a => removed.some(e => e.userId === a.userId && e.role === a.role));
  const rows = draft.map(e => ({ e, a: savedOne(e.userId, e.role) }));
  const dateBox = "w-full h-11 px-3 rounded-[12px] bg-[#F4F7F6] text-[16px] sm:text-[14px] text-[#17151F] border border-transparent outline-none focus:bg-white focus:border-[#0B7F60]";
  /** Dates and instructions of one editor; saved with the bar below. */
  const details = (e: Draft) => {
    const id = `ed-${e.userId}-${e.role}`;
    const shoot = e.deliverables.map(k => videos.find(v => v.key === k)?.day).map(d => (d ? dates[d] : "")).filter(Boolean).sort().pop() ?? Object.values(dates).sort()[0];
    const early = !!e.editingDeadline && !!shoot && e.editingDeadline < shoot.slice(0, 10);
    return (
      <div className="space-y-3 pt-1">
        {e.deliverables.length > 0 && !savedOne(e.userId, e.role) && <p className="text-[13px] text-[#4A4658]"><b className="font-semibold text-[#17151F]">Makes:</b> {e.deliverables.map(k => titleOf(k)).join(", ")}</p>}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor={`${id}-e`} className="block text-[12.5px] font-semibold text-[#4A4658] mb-1">Finish editing by</label>
            <input id={`${id}-e`} type="date" value={e.editingDeadline} onChange={ev => setField(e, "editingDeadline", ev.target.value)} className={dateBox} />
            {early && <p role="note" className="mt-1 text-[12.5px] text-[#8A5200]">This is before the shoot ({fmtDate(shoot)}).</p>}
          </div>
          <div>
            <label htmlFor={`${id}-d`} className="block text-[12.5px] font-semibold text-[#4A4658] mb-1">Deliver to the client by</label>
            <input id={`${id}-d`} type="date" value={e.deliveryDeadline} onChange={ev => setField(e, "deliveryDeadline", ev.target.value)} className={dateBox} />
          </div>
        </div>
        <div>
          <label htmlFor={`${id}-n`} className="block text-[12.5px] font-semibold text-[#4A4658] mb-1">Instructions</label>
          <textarea id={`${id}-n`} rows={2} value={e.studioNote} onChange={ev => setField(e, "studioNote", ev.target.value)} placeholder="e.g. Keep the trailer under 90 seconds"
            className={`${dateBox} h-auto py-2.5 resize-y`} />
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-3">
      <VideoNamesCard booking={booking} onSaved={onSaved} />
      {!vids.data ? <div className="rounded-2xl border border-[#DCE9E4] bg-white">{vids.failed ? <NotLoaded what="The videos and photo work of this program did not load." onRetry={vids.retry} className="py-6" /> : <p role="status" className="p-4 text-[13px] text-[#6B6680] inline-flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />Loading the videos…</p>}</div>
        : loaded && (["video_editor", "photo_editor"] as const).map(role => (
        <ProgramVideos key={role} mode={role === "photo_editor" ? "photo" : "video"} bookingId={booking.id} days={programDays} dates={dates} videos={videos} whoHas={whoHas}
          people={peopleFor(role)} chosenFor={chosenFor(role)} wholeEditors={wholeOf(role)}
          onAssign={(key, ids) => assign(role, key, ids)} onAssignAll={id => assignAll(role, id)}
          newest={async () => (await askFor(`${API}/bookings/${booking.id}/videos`, readVideos, new AbortController())).data} onSaved={videosSaved} />
      ))}
    <div className="rounded-2xl border border-[#E6E2EE] overflow-clip">
      <div className="flex items-center gap-3 p-3">
        <Tile icon={Clapperboard} color="violet" size={36} />
        <div className="flex-1 min-w-0">
          <p className="text-[14px] font-bold text-[#17151F]">Editors</p>
          <p className="text-[12.5px] text-[#6B6680]">{loading ? (editors.failed ? "Not known" : "…") : rows.length ? `${rows.length} on this program. Open one for dates, instructions and their work.` : "Nobody yet. Click a video or photo work above to choose its editor."}</p>
        </div>
      </div>

      {!loading && editors.failed && <NotFresh className="mx-3 mb-3" what="The editors could not be refreshed. What you see is from before." onRetry={editors.retry} busy={editors.busy} />}
      {loading && editors.failed ? <div className="border-t border-[#EEEBF4]"><NotLoaded what="The editors of this program did not load, so nobody can be chosen yet." onRetry={editors.retry} className="py-6" /></div> : loading ? (
        <div className="py-4 flex justify-center border-t border-[#EEEBF4]"><Loader2 className="w-4 h-4 animate-spin text-[#8A8599]" /></div>
      ) : (rows.length > 0 || gone.length > 0) && (
        <div className="divide-y divide-[#F1EFF6] border-t border-[#EEEBF4]">
          {gone.map(a => (
            <div key={`gone-${a.id}`} className="flex items-center gap-3 px-4 py-3 bg-[#FEF7F8]">
              <p className="flex-1 min-w-0 text-[13.5px] text-[#9C2340]"><b className="font-semibold">{nameOf(a.userId) || "An editor"}</b> is taken off when you save</p>
              <button type="button" onClick={() => setDraft(prev => [...prev, base.find(b => b.userId === a.userId && b.role === a.role)!])} className="h-10 px-3.5 rounded-full bg-white border border-[#F3C4CF] text-[13px] font-semibold text-[#9C2340]">Undo</button>
            </div>
          ))}
          {rows.map(({ e, a }) => {
            if (!a) {
              const nm = nameOf(e.userId) || "An editor", photo = e.role === "photo_editor", key = `new-${e.userId}-${e.role}`, isOpen = edOpen[key] ?? false;
              return (
                <div key={key} className="bg-[#FBFDFC]">
                  <button type="button" aria-expanded={isOpen} onClick={() => setEdOpen(o => ({ ...o, [key]: !isOpen }))} className="w-full flex items-center gap-3 px-4 py-3 text-left">
                    <span className={`w-9 h-9 rounded-full flex items-center justify-center text-[13px] font-bold flex-shrink-0 ${photo ? "bg-[#EEE8FD] text-[#5B3FD0]" : "bg-[#E3F4EE] text-[#0A5C47]"}`} aria-hidden>{nm.charAt(0).toUpperCase()}</span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-[14px] font-semibold text-[#17151F] truncate">{nm}</span>
                      <span className="block text-[12.5px] text-[#8A5200]">{photo ? "Photo editor" : "Video editor"}, not saved yet</span>
                      {!isOpen && <span className="block text-[12.5px] text-[#6B6680]">{e.deliverables.length ? e.deliverables.map(k => titleOf(k)).join(", ") : "All of it"}</span>}
                    </span>
                    {!isOpen && <span className="text-[13px] font-semibold text-[#0A7259] text-right">{e.editingDeadline || e.studioNote ? "Edit dates and note" : "Add dates and note"}</span>}
                    <ChevronDown className={`w-5 h-5 text-[#6B6680] flex-shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden />
                  </button>
                  {isOpen && <div className="px-4 pb-4">{details(e)}</div>}
                </div>
              );
            }
            const name = `${a.user?.firstName ?? ""} ${a.user?.lastName ?? ""}`.trim();
            // "Approved" only means what was sent is approved: with work still to come it is "In Progress" (1/5 beside "Approved" read as done).
            const left = (a.progress?.total ?? 0) > (a.progress?.done ?? 0);
            const statusCfg = ASSIGNMENT_STATUS_CFG[a.status === "approved" && left ? "in_progress" : a.status] ?? { label: a.status, cls: "bg-[#F1EFF6] text-[#4A4658]" };
            const photo = a.role === "photo_editor";
            const toReview = (a.submissions ?? []).filter(x => x.reviewStatus === "pending" || x.reviewStatus === "submitted").length;
            const isOpen = edOpen[a.id] ?? toReview > 0;
            const done = a.progress?.done ?? 0, total = a.progress?.total ?? 0;
            const pay = editorPay(booking.costEntries, a.userId, a.role);
            const early = a.status === "assigned" && a.start && !a.start.open && a.start.from;
            return (
              <div key={a.id}>
                {/* One line per editor; it opens to the work, versions and actions. */}
                <button type="button" aria-expanded={isOpen} onClick={() => setEdOpen(o => ({ ...o, [a.id]: !isOpen }))}
                  className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-[#F8FAF9]">
                  <span className={`w-9 h-9 rounded-full flex items-center justify-center text-[13px] font-bold flex-shrink-0 ${photo ? "bg-[#EEE8FD] text-[#5B3FD0]" : "bg-[#E3F4EE] text-[#0A5C47]"}`} aria-hidden>{(name || "?").charAt(0).toUpperCase()}</span>
                  <span className="flex-1 min-w-0">
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="text-[14px] font-semibold text-[#17151F] truncate">{name}</span>
                      {teamMembers.find(m => m.id === a.userId)?.isOwner && <OwnerMark />}
                      <span className={`text-[11px] px-2 py-0.5 rounded-full font-semibold flex-shrink-0 ${photo ? "bg-[#EEE8FD] text-[#5B3FD0]" : "bg-[#E3F4EE] text-[#0A5C47]"}`}>{photo ? "Photo editor" : "Video editor"}</span>
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-2">
                      <span className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${early ? "bg-[#E6F0FB] text-[#1F5C99]" : statusCfg.cls}`}>{early ? `Waits for the shoot, ${fmtDate(a.start!.from!)}` : statusCfg.label}</span>
                      {/* A finished editor needs no bar: a stale "0/2" beside "Delivered" reads as a contradiction. */}
                      {total > 0 && a.status !== "delivered" && (
                        <span className="flex items-center gap-1.5 min-w-0">
                          <span className="w-16 h-1.5 rounded-full bg-[#ECEAF1] overflow-hidden"><span className="block h-full rounded-full bg-[#1FAE7E]" style={{ width: `${(done / total) * 100}%` }} /></span>
                          <span className="text-[11.5px] text-[#6B6680] tabular-nums">{done}/{total}</span>
                        </span>
                      )}
                      {toReview > 0 && <span className="text-[11px] px-2 py-0.5 rounded-full font-semibold bg-[#FFF1DC] text-[#8A5200]">{toReview} to review</span>}
                    </span>
                  </span>
                  <ChevronDown className={`w-5 h-5 text-[#6B6680] flex-shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden />
                </button>
                {/* Editors are often chosen after the program is made: their pay is then on no bill (Faisal 23-DEC-2026). */}
                {onPay && editorPayMissing(booking.costEntries, a.userId, a.role, teamMembers) && (
                  <button type="button" onClick={() => onPay(a.userId)}
                    className="mx-4 mb-3 min-h-[44px] w-[calc(100%-2rem)] rounded-[14px] bg-[#FFF1DC] hover:bg-[#FFE8C6] px-3.5 py-2 flex items-center gap-2.5 text-left transition-colors">
                    <Wallet className="w-4 h-4 text-[#8A5200] flex-shrink-0" aria-hidden />
                    <span className="flex-1 min-w-0 text-[13px] text-[#6B4000]"><b className="font-bold">Pay not set.</b> {name || "This editor"}&apos;s pay is not on this program&apos;s bill yet.</span>
                    <span className="text-[13px] font-bold text-[#8A5200] whitespace-nowrap inline-flex items-center gap-0.5">Add pay<ChevronRight className="w-4 h-4" aria-hidden /></span>
                  </button>
                )}
                {isOpen && (
              <div className="px-4 pb-3 space-y-2.5 sp-fade-in">
                {pay !== null && onPay && (
                  <button type="button" onClick={() => onPay(a.userId)} className="min-h-[36px] text-[13px] text-[#4A4658] inline-flex items-center gap-1.5"><Wallet className="w-4 h-4 text-[#0B7F60]" aria-hidden />Pay for this program: <b className="font-semibold text-[#17151F]">{formatCurrency(pay, booking.currency)}</b><span className="font-semibold text-[#0A7259]">Change</span></button>
                )}
                {a.progress && (a.progress.plan.length > 0 || a.progress.done > 0) && (
                  <div className="rounded-xl bg-[#F7F5FB] px-3 py-2 space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[12px] font-bold text-[#17151F] flex-1">
                        {a.status === "delivered" ? "✓ Editing complete" : `${a.progress.done} of ${a.progress.total} done`}
                      </span>
                      {a.status !== "delivered" && a.progress.canComplete && (
                        <button type="button" disabled={completing === a.id}
                          onClick={async () => {
                            // The last editor's "complete" makes the program Ready, which emails the client: ask with or without (Faisal 12-DEC-2026).
                            const last = assignments.every(x => x.id === a.id || x.status === "delivered");
                            let q: "" | "?notify=0" | null = "";
                            if (last) {
                              const c = booking.client as { firstName?: string; lastName?: string | null; email?: string | null } | undefined;
                              q = await askEmail("sendDeliveryReady", { to: c?.email ?? null, name: [c?.firstName, c?.lastName].filter(Boolean).join(" ") || null, both: "Complete and email", only: "Complete only" });
                              if (q === null) return;
                            }
                            if (!last || q === "") {
                              const ok = await askConfirm({
                                title: "Mark editing complete?",
                                message: last ? "This is the last editor: the program becomes Ready." : "When every editor of this program is complete, the program becomes Ready.",
                                confirmLabel: "Mark complete",
                              });
                              if (!ok) return;
                            }
                            setCompleting(a.id);
                            try {
                              const r = await apiFetch(`${API}/bookings/${booking.id}/editor-assignments/${a.id}/complete${q}`, { method: "POST" }).catch(() => null);
                              if (!r) { notify("No answer came, so we are checking what was saved. Check the internet.", { error: true }); silentReload(); return; }
                              const d = await r.json().catch(() => ({}));
                              if (!r.ok) { notify(d?.message || "Couldn't mark complete", { error: true }); return; }
                              notify(d.programReady ? (q ? "Done — the program is Ready (client not emailed)" : "Done — the program is Ready") : `Done — waiting on ${d.waitingOn} more editor${d.waitingOn > 1 ? "s" : ""}`);
                              silentReload(); onSaved();
                            } finally { setCompleting(null); }
                          }}
                          className="h-8 px-3 rounded-full bg-[#7D5CEF] hover:bg-[#6143CF] text-white text-[12px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-60">
                          {completing === a.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}Mark complete
                        </button>
                      )}
                    </div>
                    {a.progress.plan.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {a.progress.plan.map(t => {
                          const ok = a.progress!.approved.includes(t);
                          return (
                            <span key={t} className={`text-[11px] px-2 py-0.5 rounded-full font-semibold ${ok ? "bg-[#E6F4EC] text-[#1F8A5B]" : "bg-white text-[#6B6680] border border-[#E6E2EE]"}`}>
                              {ok ? "✓ " : ""}{titleOf(t)}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
                <Submissions bookingId={booking.id} a={a} onChanged={silentReload} onDelivered={onSaved} reading={editors.busy} onLook={lookAgain} />
                {details(e)}
                {a.status !== "delivered" && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button type="button" onClick={() => setWork({ kind: "add", a })} title="You add the editor's finished files yourself"
                      className="h-9 px-3.5 rounded-full bg-[#F1EFF6] hover:bg-[#E4E0EC] text-[13px] font-semibold text-[#17151F] inline-flex items-center gap-1.5"><Upload className="w-3.5 h-3.5" />Add work</button>
                    <button type="button" onClick={() => setWork({ kind: "link", a })} title="A private link for the editor to hand in work without logging in"
                      className="h-9 px-3.5 rounded-full bg-[#F1EFF6] hover:bg-[#E4E0EC] text-[13px] font-semibold text-[#17151F] inline-flex items-center gap-1.5"><Link2 className="w-3.5 h-3.5" />Work link</button>
                    <button type="button" onClick={() => setHelp(true)} className="h-9 px-3 rounded-full text-[13px] font-semibold text-[#0A7259] hover:bg-[#F2FAF7] inline-flex items-center gap-1.5">
                      <HelpCircle className="w-4 h-4" />How it works
                    </button>
                    <button type="button" onClick={() => takeOff(e)} className="ml-auto h-9 px-3 rounded-full text-[13px] font-semibold text-[#A3243F] hover:bg-[#FDECEF]">Take off</button>
                  </div>
                )}
              </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
      {/* Always in reach while something is not saved; one message per editor. */}
      {dirty && (
        <div className="sticky bottom-20 lg:bottom-3 z-20 rounded-2xl bg-white/95 backdrop-blur border border-[#CFE3DC] shadow-[0_8px_24px_-12px_rgba(23,21,31,0.3)] p-2.5 flex flex-wrap items-center gap-2">
          <p className="flex-1 max-sm:basis-full min-w-[150px] text-[13px] text-[#4A4658] pl-1.5" aria-live="polite"><b className="font-semibold text-[#17151F]">Not saved yet.</b> {[
            added.length ? `${added.length} new editor${added.length > 1 ? "s" : ""}` : "", more.length ? `more work for ${more.length}` : "", removed.length ? `${removed.length} taken off` : "",
          ].filter(Boolean).join(", ") || "Changes to editors"}</p>
          <button type="button" onClick={() => setDraft(base)} disabled={saving} className="h-11 px-5 max-sm:flex-1 rounded-full bg-[#EEF2F1] text-[13.5px] font-semibold text-[#17151F]">Undo</button>
          <button type="button" onClick={save} disabled={saving}
            className="h-11 px-5 max-sm:flex-[1.6] bg-[#0B7F60] hover:bg-[#0A7259] disabled:opacity-60 text-white text-[13.5px] font-bold rounded-full inline-flex items-center justify-center gap-2">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}Save editors
          </button>
        </div>
      )}
      {help && <WorkHelp onClose={() => setHelp(false)} />}
      {work && (() => {
        const a = work.a;
        const who = { id: a.id, name: `${a.user?.firstName ?? ""} ${a.user?.lastName ?? ""}`.trim() || "the editor", phone: a.user?.phone, role: a.role, plan: a.progress?.plan ?? [], missing: a.progress?.missing ?? [] };
        return work.kind === "add"
          ? <AddWorkDrawer editor={who} types={PLAN_TYPES[a.role as "photo_editor" | "video_editor"] ?? []} onClose={() => setWork(null)} onDone={() => { silentReload(); onSaved(); }} />
          : <WorkLinkDrawer editor={who} program={booking.eventName ?? booking.bookingNumber} onClose={() => setWork(null)} />;
      })()}
    </div>
  );
}

export const ROLE_LABEL: Record<string, string> = {
  photographer: "Photographer", cinematographer: "Cinematographer", drone_pilot: "Drone", assistant: "Assistant",
  photo_editor: "Photo editor", video_editor: "Video editor",
};
export const SETUP_LABEL: Record<string, string> = { own: "Own setup", other: "Others' gear", rented: "Rented gear" };

const NOTE_TEXT = {
  internalNotes: {
    title: "Private notes", note: "Only you and your managers see these — not the team, never the client.",
    placeholder: "e.g. Advance talk with the father", hint: "You have no managers to mention.",
  },
  teamNotes: {
    title: "Note for the team", note: "The team on this program sees these points in their panel and reminder email. Never the client.",
    placeholder: "e.g. Gate pass from the bride's uncle — type @ to mention", hint: "Put people on a shift first — then you can mention them.",
  },
} as const;

/** A program's notes as points — private (owner + managers) or for the team. Every change saves at once. */
export function PrivateNotes({ booking, onSaved, field = "internalNotes", people = [] }: {
  booking: Booking; onSaved: (notes: string) => void; field?: "internalNotes" | "teamNotes"; people?: NotePerson[];
}) {
  const text = NOTE_TEXT[field], given = booking[field] ?? "";
  // What is not saved yet outlives this page (lib/note-saver.ts): one save at a time, the newest text last.
  const { note, type, save, forget } = useProgramNote(useAuth().user?.id ?? "", booking.id, field, booking.eventName || booking.bookingNumber);
  const value = note?.text ?? given, state = note?.state ?? "";
  const tell = useRef(onSaved);
  useEffect(() => { tell.current = onSaved; });
  const savedText = note?.state === "saved" ? note.text : null, told = useRef<string | null>(null);
  useEffect(() => { told.current = savedText; if (savedText !== null) tell.current(savedText); }, [savedText]);
  // Changed somewhere else (the edit form): the program comes with another text than the one saved here.
  const before = useRef(given);
  useEffect(() => {
    if (before.current === given) return;
    before.current = given;
    if (told.current !== null && told.current !== given) forget();
  }, [given, forget]);
  const change = (v: string) => { if (v !== value) type(v); };

  return (
    <Group title={text.title} note={text.note}
      action={state === "saving" || state === "waiting" ? <Loader2 className="w-3.5 h-3.5 animate-spin text-[#6B6680]" aria-label="Saving" />
        : state === "saved" ? <span className="text-xs font-semibold text-[#1F8A5B]">Saved</span>
        : state === "failed" ? (note?.gone ? <span role="alert" className="text-xs font-semibold text-[#C2304F]">Not saved: this program is not there any more</span>
          : <button type="button" onClick={save} className="text-xs font-semibold text-[#C2304F]">Not saved — try again</button>)
        : undefined}>
      <div className="p-3">
        <NotePoints label={text.title} value={value} onChange={change} people={people} placeholder={text.placeholder} mentionHint={text.hint} />
      </div>
    </Group>
  );
}


/**
 * "How it works" for Add work and Work link (Faisal 5-DEC-2026: "I didn't get this at first — how will other
 * studios?"). Plain words, one card each, and when to use which.
 */
function WorkHelp({ onClose }: { onClose: () => void }) {
  // Escape closes it and the page behind stays still while it is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [onClose]);
  // On the page itself: inside the program column a transform would keep it in that column.
  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-6 sp-fade-in" role="dialog" aria-modal="true" aria-labelledby="sp-work-help" onClick={onClose}>
      <div className="w-full sm:max-w-[520px] max-h-[90dvh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] bg-white p-5 sm:p-6 sp-pop" onClick={e => e.stopPropagation()}>
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 rounded-[12px] bg-[#E3F4EE] text-[#0A5C47] flex items-center justify-center flex-shrink-0"><HelpCircle className="w-5 h-5" /></span>
          <div className="flex-1 min-w-0">
            <h3 id="sp-work-help" className="text-[18px] font-extrabold text-[#17151F]">Getting an editor&apos;s work in</h3>
            <p className="text-[13px] text-[#6B6680] mt-0.5">Editors who log in to StuPanel hand in their work from their own panel. These two are for everyone else.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="w-9 h-9 rounded-full hover:bg-[#F4F3F8] flex items-center justify-center text-[#6B6680] flex-shrink-0"><X className="w-4 h-4" /></button>
        </div>

        <div className="mt-4 space-y-3">
          <section className="rounded-[18px] border border-[#ECEAF1] p-4">
            <p className="flex items-center gap-2 text-[15px] font-bold text-[#17151F]"><Upload className="w-4 h-4 text-[#0B7F60]" />Add work — you add it</p>
            <p className="text-[13px] text-[#4A4658] mt-1">The editor sent you the files some other way (WhatsApp, Drive). You put them in for them.</p>
            <ol className="mt-2.5 space-y-1.5 text-[13px] text-[#33303F]">
              <li className="flex gap-2"><b className="text-[#0B7F60]">1</b>Choose which video or photo set it is (e.g. Holud Full film).</li>
              <li className="flex gap-2"><b className="text-[#0B7F60]">2</b>Paste the link to the files, add a note if you like.</li>
              <li className="flex gap-2"><b className="text-[#0B7F60]">3</b>It counts as approved at once, and the editor&apos;s progress moves on.</li>
            </ol>
          </section>
          <section className="rounded-[18px] border border-[#ECEAF1] p-4">
            <p className="flex items-center gap-2 text-[15px] font-bold text-[#17151F]"><Link2 className="w-4 h-4 text-[#0B7F60]" />Work link — the editor adds it</p>
            <p className="text-[13px] text-[#4A4658] mt-1">A private link for a freelancer who doesn&apos;t log in. Send it once on WhatsApp.</p>
            <ol className="mt-2.5 space-y-1.5 text-[13px] text-[#33303F]">
              <li className="flex gap-2"><b className="text-[#0B7F60]">1</b>The editor opens the link — no password — and sees their list of work.</li>
              <li className="flex gap-2"><b className="text-[#0B7F60]">2</b>They upload the files or paste a link for each one.</li>
              <li className="flex gap-2"><b className="text-[#0B7F60]">3</b>It shows here for you to approve, or to ask for changes.</li>
            </ol>
          </section>
          <div className="rounded-[18px] bg-[#F4F7F6] p-4">
            <p className="text-[13px] font-bold text-[#17151F] mb-1.5">Which one?</p>
            <p className="text-[13px] text-[#4A4658] flex gap-2"><UserRound className="w-4 h-4 text-[#6B6680] flex-shrink-0 mt-0.5" />Editor is a team member who logs in → nothing to do, they use their panel.</p>
            <p className="text-[13px] text-[#4A4658] flex gap-2 mt-1"><Smartphone className="w-4 h-4 text-[#6B6680] flex-shrink-0 mt-0.5" />Freelancer who will hand in themselves → Work link.</p>
            <p className="text-[13px] text-[#4A4658] flex gap-2 mt-1"><Upload className="w-4 h-4 text-[#6B6680] flex-shrink-0 mt-0.5" />You already have the files → Add work.</p>
          </div>
        </div>
        <button type="button" autoFocus onClick={onClose} className="mt-4 w-full h-11 rounded-full bg-[#0B7F60] text-white text-[14px] font-bold">Got it</button>
      </div>
    </div>,
    document.body,
  );
}
