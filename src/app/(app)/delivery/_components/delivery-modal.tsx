"use client";

import { EmailProblemNote } from "@/components/email-problem-note";
import { Hint } from "@/components/ui/hint";
import { askStatusEmail } from "@/lib/ask-email";
import { useState, useEffect, useMemo, useRef } from "react";
import {
  X, Loader2, Link2, Check, ExternalLink, Copy,
  CheckCircle2, UploadCloud, Trash2, Download, FileArchive,
  Plus, HardDrive, FolderOpen,
  ChevronDown, ChevronUp, AlertTriangle, ChevronLeft, ChevronRight, Folder, Cloud, Lock, Send,
} from "lucide-react";
import { formatCurrency, localDateStr } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Tile } from "@/components/ui/apple";
import { Field, FormGroup, inputCls } from "@/components/ui/form-kit";
import { NotFresh, NotLoaded } from "@/components/ui/section-state";
import { isRec, useRecord, useSection, type Read } from "@/lib/use-section";
import { apiFetch } from "@/lib/api";
import { API_URL as API } from "@/lib/api";
import { uploadStore } from "@/lib/upload-store";
import { uploadToDrive, checkDuplicates, applyDuplicateChoice, type DuplicateCheck, type DuplicateChoice, type DriveFileResult } from "@/lib/drive-uploader";
import { UploadDuplicateDialog } from "@/components/upload-duplicate-dialog";
import { RawBrowser } from "@/components/raw-browser";
import { FileActivity } from "@/components/file-activity";
import { fmtDate, fmtBytes, fileIcon } from "./constants";
import { ArrangePage, ClientPageCard, SharePage, useClientPage } from "./client-page";
import { linkKind } from "@/lib/delivery";

/** The four steps of a delivery, in order. */
const STAGES = [
  { value: "editing", label: "Editing" }, { value: "ready_for_delivery", label: "Ready" },
  { value: "delivered", label: "Sent" }, { value: "completed", label: "Done" },
];
type View = "home" | "drive" | "link" | "files" | "info" | "share" | "arrange";
const VIEW_TITLE: Record<View, string> = { home: "", drive: "Google Drive", link: "Links and note", files: "StuPanel Storage", info: "StuPanel Storage", share: "The client's page", arrange: "Arrange the page" };
import type { Booking, R2File, DriveFile, UploadItem, DeliveryLink } from "./types";
import { StoragePlanCard, type StorageStatus } from "@/components/storage-plan-card";
import { notify, askConfirm, askDriveDelete } from "@/components/feedback";

const NO_FILES: R2File[] = [];
type Stored = { r2Files: R2File[]; deliveryLink?: string | null; deliveryLinks?: DeliveryLink[] };
const readStored: Read<Stored> = v => (isRec(v) && Array.isArray(v.r2Files) ? v as unknown as Stored : null);
const readStorage: Read<StorageStatus> = v => (isRec(v) && typeof v.enabled === "boolean" ? v as unknown as StorageStatus : null);
/** The old single link is one more in the list (the client sees it too); saving the list takes its place. */
const linksOf = (d: { deliveryLink?: string | null; deliveryLinks?: DeliveryLink[] | null }): DeliveryLink[] => {
  const list = d.deliveryLinks ?? [];
  return d.deliveryLink && !list.some(l => l.url === d.deliveryLink) ? [...list, { id: crypto.randomUUID(), title: "Delivery link", url: d.deliveryLink }] : list;
};

/** One window for each program: another program never starts with the files, numbers or links of the one before. */
export function DeliveryModal({ booking, ...rest }: { booking: Booking | null; onClose: () => void; onSaved: (updated: Booking) => void }) {
  return booking ? <DeliveryWindow key={booking.id} booking={booking} {...rest} /> : null;
}

function DeliveryWindow({ booking, onClose, onSaved }: {
  booking: Booking;
  onClose: () => void;
  onSaved: (updated: Booking) => void;
}) {
  // One list of what the client gets; each way of adding opens as its own page inside the panel.
  const [tab, setTab] = useState<View>("home");
  /** StuPanel Storage is an optional paid add-on: on or off, size, used and the last paid day. Null = not known (yet), which is not "off". */
  const storageRec = useSection(`${API}/storage`, readStorage), storage = storageRec.data, storageOn = storage ? storage.enabled : null;
  /** The files in StuPanel Storage. Null = not known (yet), which is not "none". */
  const stored = useRecord(`${API}/deliveries/${booking.id}`, readStored), r2Files = stored.data?.r2Files ?? NO_FILES;
  const setR2Files = (fn: (l: R2File[]) => R2File[]) => stored.change(d => ({ ...d, r2Files: fn(d.r2Files) }));
  const [stageSaving, setStageSaving] = useState(false);
  const clientPage = useClientPage(booking.id);

  /** Null = nothing was changed in the boxes: the links are the saved ones. */
  const [typedLinks, setTypedLinks] = useState<DeliveryLink[] | null>(null);
  const [given] = useState(() => linksOf(booking));
  const fromServer = useMemo(() => (stored.data?.deliveryLinks ? linksOf(stored.data) : null), [stored.data]);
  const links = typedLinks ?? fromServer ?? given;
  const setLinks = (next: DeliveryLink[] | ((prev: DeliveryLink[]) => DeliveryLink[])) => setTypedLinks(t => (typeof next === "function" ? next(t ?? links) : next));
  const [note, setNote] = useState(booking.deliveryNote ?? "");
  const [telling, setTelling] = useState(false);
  const [date, setDate] = useState(booking.deliveryDate ? booking.deliveryDate.slice(0, 10) : "");
  const [status, setStatus] = useState(booking.status);
  const [linkSaving, setLinkSaving] = useState(false);
  const [linkError, setLinkError] = useState("");

  const [driveLoading, setDriveLoading] = useState(false);
  const [driveError, setDriveError] = useState("");
  const [driveFolderUrl, setDriveFolderUrl] = useState(booking.driveFolderUrl ?? "");
  const [driveFiles, setDriveFiles] = useState<DriveFile[]>([]);
  const [driveFilesLoading, setDriveFilesLoading] = useState(!!booking.driveFolderUrl);
  const driveAsked = useRef(0), driveReading = useRef(false);
  /** Why the folder could not be read; an unread folder is not an empty one. */
  const [driveUnread, setDriveUnread] = useState("");
  const [driveUploadsStarted, setDriveUploadsStarted] = useState(false);
  const [driveDragOver, setDriveDragOver] = useState(false);
  const [driveExpandedFolders, setDriveExpandedFolders] = useState<Record<string, boolean>>({});
  const [driveZipDownloading, setDriveZipDownloading] = useState<string | null>(null);

  const [driveTargetFolder, setDriveTargetFolder] = useState<string>("");
  const [driveNewFolderInput, setDriveNewFolderInput] = useState("");
  const [driveShowNewFolder, setDriveShowNewFolder] = useState(false);
  const [driveChecking, setDriveChecking] = useState(false);
  const [dupCheck, setDupCheck] = useState<{ check: DuplicateCheck; resolve: (c: DuplicateChoice | null) => void } | null>(null);
  const [driveDeduping, setDriveDeduping] = useState(false);
  const driveFileInputRef = useRef<HTMLInputElement>(null);
  const driveFolderInputRef = useRef<HTMLInputElement>(null);

  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({});
  const [zipDownloading, setZipDownloading] = useState<string | null>(null);
  const [deletingFolder, setDeletingFolder] = useState<string | null>(null);
  const [targetFolder, setTargetFolder] = useState<string>("");
  const [newFolderInput, setNewFolderInput] = useState("");
  const [showNewFolder, setShowNewFolder] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const dropRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const inProgress = uploads.some(u => !u.done && !u.error);
    if (!inProgress) return;
    const handler = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [uploads]);

  // eslint-disable-next-line react-hooks/set-state-in-effect, react-hooks/exhaustive-deps
  useEffect(() => { if (booking.driveFolderUrl) void loadDriveFiles(); return () => { driveAsked.current++; }; }, []);

  function isFolderExpanded(key: string) { return expandedFolders[key] ?? false; }
  function toggleFolder(key: string) { setExpandedFolders(prev => ({ ...prev, [key]: !isFolderExpanded(key) })); }

  async function downloadZip(folderName?: string) {
    const key = folderName ?? "all";
    setZipDownloading(key);
    try {
      const qs = folderName ? `?folderName=${encodeURIComponent(folderName)}` : "";
      const res = await apiFetch(`${API}/deliveries/${booking.id}/download-zip${qs}`);
      if (!res.ok) { notify("Download failed", { error: true }); return; }
      const blob = await res.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = folderName ? `${folderName}.zip` : `delivery.zip`;
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(a.href);
    } catch { notify("Download failed", { error: true }); }
    finally { setZipDownloading(null); }
  }

  /** No answer came: it may be deleted or not, so the list is read again. */
  const unsureStored = () => { notify("No answer came, so we are checking what is there now. Check the internet.", { error: true }); void stored.load(); };

  async function confirmDeleteFolder(folderName: string) {
    setDeletingFolder(null);
    try {
      const res = await apiFetch(`${API}/deliveries/${booking.id}/folder/${encodeURIComponent(folderName)}`, { method: "DELETE" });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) { notify(d.message || "Delete failed", { error: true }); return; }
      setR2Files(prev => prev.filter(f => (f.folderName || "Other Files") !== folderName));
      if (d.pending) notify(d.message || "Some files are still being deleted.");
    } catch { unsureStored(); }
  }

  async function loadDriveFiles() {
    const mine = ++driveAsked.current;
    driveReading.current = true; setDriveFilesLoading(true);
    let files: DriveFile[] | null = null, why = "The files in Google Drive could not be read. Check your internet.";
    try {
      const r = await apiFetch(`${API}/google-drive/files/${booking.id}`);
      const d = await r.json().catch(() => null);
      if (r.ok && Array.isArray(d?.driveFiles)) files = d.driveFiles; else why = d?.message || "The files in Google Drive could not be read.";
    } catch { /* no answer */ }
    // Only the newest answer counts.
    if (mine !== driveAsked.current) return;
    driveReading.current = false; setDriveFilesLoading(false);
    if (files) { setDriveFiles(files); setDriveUnread(""); } else setDriveUnread(why);
  }
  /** Something was really changed in Drive. An answer still on its way may be older than that, so it is asked for again. */
  function changeDrive(fn: (l: DriveFile[]) => DriveFile[]) { setDriveFiles(fn); if (driveReading.current) void loadDriveFiles(); }

  /** The program's folder: the one it has, or a new one. Another Google account only after a yes. */
  async function createDriveFolder(connectionId?: string, again?: boolean) {
    setDriveLoading(true); setDriveError("");
    try {
      const r = await apiFetch(`${API}/google-drive/deliver/${booking.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...(connectionId ? { connectionId } : {}), ...(again ? { again: true } : {}) }) });
      const d = await r.json();
      const other = d.other as { id: string; googleEmail: string } | null | undefined;
      if (!connectionId && other && (d.existing || r.status === 409)) {
        const yes = await askConfirm({
          title: `Make a new folder in ${other.googleEmail}?`,
          message: `This program's folder is in ${d.googleEmail ?? d.folderIn}. That folder and its files stay there, but the client will see the new, empty folder instead.`,
          confirmLabel: "Make a new folder",
        });
        if (yes) return await createDriveFolder(other.id);
      }
      if (r.status === 409 && d.unseen && !again) {
        const yes = await askConfirm({
          title: "Make a new folder?",
          message: `${d.message} First check in Google Drive. With a new folder, the client sees that one, and it is empty at first.`,
          confirmLabel: "Make a new folder",
        });
        if (yes) return await createDriveFolder(connectionId, true);
      }
      if (!r.ok) { setDriveError(d.message || "Failed to create Drive folder."); return; }
      if (d.existing) { notify("The program already has its folder"); await loadDriveFiles(); return; }
      setDriveFolderUrl(d.driveFolderUrl ?? "");
      onSaved({ ...booking, driveFolderUrl: d.driveFolderUrl, driveDeliveredAt: new Date().toISOString() });
      await loadDriveFiles();
    } catch { setDriveError("Something went wrong."); }
    finally { setDriveLoading(false); }
  }

  function isDriveFolderExpanded(key: string) { return driveExpandedFolders[key] ?? false; }
  function toggleDriveFolder(key: string) { setDriveExpandedFolders(prev => ({ ...prev, [key]: !isDriveFolderExpanded(key) })); }

  async function downloadDriveZip(folderName?: string) {
    const key = folderName ?? "all";
    setDriveZipDownloading(key);
    try {
      const qs = folderName ? `?folderName=${encodeURIComponent(folderName)}` : "";
      const res = await apiFetch(`${API}/google-drive/download-zip/${booking.id}${qs}`);
      if (!res.ok) { notify("Download failed", { error: true }); return; }
      const blob = await res.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = folderName ? `${folderName}.zip` : `drive-delivery.zip`;
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(a.href);
    } catch { notify("Download failed", { error: true }); }
    finally { setDriveZipDownloading(null); }
  }

  async function confirmDeleteDriveFolder(folderName: string) {

    const how = await askDriveDelete(folderName === "Other Files" ? "the loose files" : `the folder "${folderName}"`);
    if (!how) return;
    try {
      const res = await apiFetch(`${API}/google-drive/folder/${booking.id}/${encodeURIComponent(folderName)}${how === "forever" ? "?permanent=1" : ""}`, { method: "DELETE" });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) { notify(d.message || "Delete failed", { error: true }); return; }
      if (d.failed) {
        // Some of it is still in Drive: show what is really there.
        notify(d.message || "Some files could not be deleted. Try again.", { error: true });
        await loadDriveFiles();
        return;
      }
      notify(how === "forever" ? "Deleted forever" : "Moved to Drive trash");
      if (folderName === "Other Files") {
        changeDrive(prev => prev.filter(f => f.folderName !== null));
      } else {
        // Everything in that folder and below it goes.
        changeDrive(prev => prev.filter(f => { const p = f.path ?? f.folderName ?? ""; return p !== folderName && !p.startsWith(`${folderName}/`); }));
        setDriveTargetFolder(t => (t === folderName || t.startsWith(`${folderName}/`) ? folderName.split("/").slice(0, -1).join("/") : t));
      }
    } catch { notify("Delete failed", { error: true }); }
  }

  async function renameOrMoveDrive(body: Record<string, unknown>, done: string) {
    const r = await apiFetch(`${API}/google-drive/files/${booking.id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    }).catch(() => null);
    if (!r) { notify("No answer came, so we are checking what is in Google Drive now.", { error: true }); void loadDriveFiles(); return false; }
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { notify(d?.message || "Couldn't save", { error: true }); return false; }
    notify(done);
    // Show it right away instead of reading the whole Drive folder again.
    if (d?.renamed === "folder" && typeof d.from === "string") {
      const from: string = d.from;
      const to = [...from.split("/").slice(0, -1), d.name].join("/");
      changeDrive(fs => fs.map(f => {
        const p = f.path ?? f.folderName ?? "";
        if (!(p === from || p.startsWith(`${from}/`))) return f;
        const np = to + p.slice(from.length);
        return { ...f, path: np, folderName: np.split("/")[0] || null };
      }));
    } else {
      changeDrive(fs => fs.map(f => f.id !== body.fileId ? f : {
        ...f,
        ...(d?.name ? { fileName: d.name } : {}),
        ...(typeof d?.to === "string" ? { path: d.to, folderName: d.to.split("/")[0] || null } : {}),
      }));
    }
    return true;
  }

  async function deleteDriveFileItem(fileId: string) {
    const name = driveFiles.find(f => f.id === fileId)?.fileName;
    const how = await askDriveDelete(name ? `"${name}"` : "this file");
    if (!how) return;
    try {
      const r = await apiFetch(`${API}/google-drive/file/${booking.id}/${fileId}${how === "forever" ? "?permanent=1" : ""}`, { method: "DELETE" });
      if (!r.ok) { const d = await r.json().catch(() => ({})); notify(d.message || "Delete failed", { error: true }); return; }
      changeDrive(prev => prev.filter(f => f.id !== fileId));
      notify(how === "forever" ? "Deleted forever" : "Moved to Drive trash");
    } catch { notify("Delete failed", { error: true }); }
  }

  // Files go straight to Google Drive in pieces (resumable — see lib/drive-uploader).
  // Progress shows in the bottom-right panel, so this window can be closed.
  // Before uploading, files already in the target folder are found so the user
  // can Skip them (default), keep both (numbered copy) or replace the old copy.
  async function handleDriveFiles(list: FileList | null) {
    if (!list?.length || driveChecking) return;
    const files = Array.from(list);
    const bookingId = booking.id;
    const folderFor = (file: File) => {
      const wp = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
      // A picked folder keeps its name and sub-folders, inside the folder you are in.
      const dirs = wp && wp.includes("/") ? wp.split("/").slice(0, -1) : [];
      return [...(driveTargetFolder ? driveTargetFolder.split("/") : []), ...dirs].join("/") || undefined;
    };

    let toUpload = files;
    let plans: Map<File, { name?: string; replaceFileId?: string }> | undefined;
    setDriveChecking(true);
    try {
      const check = await checkDuplicates({ files, bookingId, folderFor });
      if (check.inFlight.length) {
        notify(`${check.inFlight.length} file${check.inFlight.length > 1 ? "s are" : " is"} already uploading — skipped`);
      }
      if (check.same.size + check.nameOnly.size > 0) {
        setDriveChecking(false);
        const choice = await new Promise<DuplicateChoice | null>(resolve => setDupCheck({ check, resolve }));
        setDupCheck(null);
        if (!choice) return;
        ({ files: toUpload, plans } = applyDuplicateChoice(check, choice));
      } else {
        toUpload = check.fresh;
      }
    } catch {
      // Check failed (e.g. offline) — upload anyway rather than block the user.
      toUpload = files;
    } finally {
      setDriveChecking(false);
    }

    if (!toUpload.length) { notify("All these files are already in the folder"); return; }
    uploadToDrive({
      files: toUpload,
      bookingId,
      bookingName: booking.eventName ?? booking.bookingNumber,
      folderFor,
      plans,
      onDone: (data: DriveFileResult) => changeDrive(prev => [
        ...prev.filter(f => f.id !== data.replacedFileId),
        data as DriveFile,
      ]),
    });
    setDriveUploadsStarted(true);
  }

  // Same folder, same name and the same contents = duplicate.
  const driveDuplicateCount = (() => {
    const seen = new Set<string>();
    let n = 0;
    for (const f of driveFiles) {
      if (!f.sum) continue; // can't be told: never counted
      const k = `${f.path ?? f.folderName ?? ""}|${f.fileName}|${f.fileSize}|${f.sum}`;
      if (seen.has(k)) n++; else seen.add(k);
    }
    return n;
  })();

  async function removeDriveDuplicates() {
    const ok = await askConfirm({
      title: `Remove ${driveDuplicateCount} duplicate${driveDuplicateCount > 1 ? "s" : ""}?`,
      message: "Exact copies (same name and same contents in the same folder) move to Google Drive's trash. The first copy of each file stays. You can restore them from Drive's trash for 30 days.",
      confirmLabel: "Remove duplicates",
    });
    if (!ok) return;
    setDriveDeduping(true);
    try {
      const r = await apiFetch(`${API}/google-drive/remove-duplicates/${booking.id}`, { method: "POST" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || "Couldn't remove duplicates");
      const gone = new Set<string>(d.removedIds ?? []);
      changeDrive(prev => prev.filter(f => !gone.has(f.id)));
      const done = d.removed ? `Removed ${d.removed} duplicate${d.removed > 1 ? "s" : ""}` : "No exact copies found";
      notify(d.failed ? `${done}. ${d.failed} could not be removed, try again.` : done, d.failed ? { error: true } : undefined);
    } catch (e) {
      notify(e instanceof Error ? e.message : "Couldn't remove duplicates", { error: true });
    } finally {
      setDriveDeduping(false);
    }
  }

  function addLink() { setLinks(prev => [...prev, { id: crypto.randomUUID(), title: "", url: "" }]); }
  function updateLink(id: string, field: "title" | "url", val: string) {
    setLinks(prev => prev.map(l => l.id === id ? { ...l, [field]: val } : l));
  }
  function moveLink(i: number) { setLinks(prev => { const n = [...prev]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; return n; }); }
  /** What the client will get from this link, said while it is typed. */
  const linkSays = (url: string) => { const k = linkKind(/^https?:/i.test(url) ? url : `https://${url}`); return !url.trim() ? "" : k.kind === "file" || k.kind === "youtube" ? "Opens and plays on the client's page." : k.kind === "folder" ? "The folder opens on the client's page." : `Opens in ${k.place}.`; };
  function removeLink(id: string) { setLinks(prev => prev.filter(l => l.id !== id)); }

  async function saveLinks() {
    setLinkError(""); setLinkSaving(true);
    const validLinks = links.filter(l => l.url.trim());
    try {
      const r = await apiFetch(`${API}/bookings/${booking.id}/delivery`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deliveryLinks: validLinks, deliveryLink: null, deliveryNote: note.trim(), deliveryDate: date || null }),
      });
      const d = await r.json();
      if (!r.ok) { setLinkError(d.message || "Failed to save."); return; }
      // What the server kept (it completes an address such as "youtu.be/…").
      const kept: DeliveryLink[] = Array.isArray(d.deliveryLinks) ? d.deliveryLinks : validLinks;
      onSaved({ ...d, deliveryLinks: kept });
      setTypedLinks(kept);
      notify("Saved");
      setTab("home");
    } catch { setLinkError("No answer came, so the links may not be saved. Check the internet and save again."); }
    finally { setLinkSaving(false); }
  }

  /** Editing → Ready → Sent → Done, saved the moment it is tapped. */
  async function saveStage(next: string) {
    if (next === status || stageSaving) return;
    // Editing and delivery come after the program. On a program whose date has not come it is most likely a slip.
    const first = booking.eventDate?.slice(0, 10);
    if (first && first > localDateStr() && !(await askConfirm({
      title: "This program hasn't happened yet", message: `Its date is ${fmtDate(first)}. Mark it ${STAGES.find(x => x.value === next)?.label ?? next} anyway? It will not move by itself after that.`, confirmLabel: "Mark anyway",
    }))) return;
    // Settings → Notifications → "Ask before emailing a client".
    const q = await askStatusEmail(status, next, booking.client, `Mark ${STAGES.find(x => x.value === next)?.label ?? next}`);
    if (q === null) return;
    const before = status;
    setStatus(next); setStageSaving(true);
    try {
      const validLinks = links.filter(l => l.url.trim());
      const sent = next === "delivered" || next === "completed";
      const r = await apiFetch(`${API}/bookings/${booking.id}/delivery${q}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        // Links go along only when they were changed here: the ones on the screen may be older than the saved ones.
        body: JSON.stringify({ ...(typedLinks ? { deliveryLinks: validLinks } : {}), deliveryNote: note.trim(), deliveryDate: date || (sent ? localDateStr() : null), status: next }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setStatus(before); notify(d?.message || "Couldn't save", { error: true }); return; }
      if (typeof d?.status === "string") setStatus(d.status);
      if (sent && !date) setDate(localDateStr());
      onSaved({ ...d, deliveryLinks: Array.isArray(d.deliveryLinks) ? d.deliveryLinks : validLinks });
    } catch { setStatus(before); notify("No answer came, so the stage may not be saved. Check the internet and tap it again.", { error: true }); }
    finally { setStageSaving(false); }
  }

  async function tellClient() {
    const ok = await askConfirm({ title: "Tell the client?", message: clientPage.page?.link && !clientPage.page.locked ? `${booking.client.email ?? "They"} gets one email with what is ready and the link to this delivery.` : "They get one email with what is ready and their portal link.", confirmLabel: "Send email" });
    if (!ok) return;
    setTelling(true);
    try {
      const r = await apiFetch(`${API}/google-drive/files/${booking.id}/notify-client`, { method: "POST" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { notify(d?.message || "Couldn't send", { error: true }); return; }
      notify("Email sent to the client");
    } catch { notify("No answer came, so we don't know if the email went out. Check the internet before you send it again.", { error: true }); } finally { setTelling(false); }
  }

  const due = Math.max(0, Number(booking.grandTotal) - Number(booking.paidAmount));
  const savedLinks = links.filter(l => l.url.trim());
  const sizeOf = (list: { fileSize: number }[]) => list.reduce((a, f) => a + Number(f.fileSize || 0), 0);
  const itemCount = (driveFolderUrl ? 1 : 0) + savedLinks.length + (r2Files.length ? 1 : 0);
  const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; } };

  async function uploadFile(file: File) {
    const uid = crypto.randomUUID();
    const item: UploadItem = { file, progress: 0, done: false };
    setUploads(prev => [item, ...prev]);
    const updateItem = (patch: Partial<UploadItem>) =>
      setUploads(prev => prev.map(u => u.file === file ? { ...u, ...patch } : u));

    const webkitPath = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
    const folderName = webkitPath ? webkitPath.split('/')[0] : (targetFolder || undefined);

    uploadStore.add({
      id: uid, fileName: file.name, progress: 0, done: false,
      type: "r2", bookingId: booking.id,
      bookingName: booking.eventName ?? booking.bookingNumber,
      folderName,
    });

    try {
      const urlRes = await apiFetch(`${API}/deliveries/upload-url`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: booking.id, fileName: file.name,
          mimeType: file.type || "application/octet-stream", fileSize: file.size,
          ...(folderName ? { folderName } : {}),
        }),
      });
      if (!urlRes.ok) {
        const e = await urlRes.json().catch(() => ({}));
        updateItem({ error: e.message || "Failed to get upload URL" });
        uploadStore.update(uid, { error: e.message || "Failed to get upload URL" });
        return;
      }
      const { uploadUrl, fileKey } = await urlRes.json();

      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        uploadStore.registerXhr(uid, xhr);
        xhr.open("PUT", uploadUrl);
        xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) {
            const pct = Math.round((e.loaded / e.total) * 90);
            updateItem({ progress: pct });
            uploadStore.update(uid, { progress: pct });
          }
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) resolve();
          else reject(new Error(`Upload failed: ${xhr.status}`));
        };
        xhr.onerror = () => reject(new Error("Upload stopped — check your internet and try again"));
        xhr.onabort = () => reject(new Error("Cancelled"));
        xhr.send(file);
      });

      updateItem({ progress: 95 });
      uploadStore.update(uid, { progress: 95 });

      const confirmRes = await apiFetch(`${API}/deliveries/confirm`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: booking.id, fileKey, fileName: file.name,
          mimeType: file.type || "application/octet-stream", fileSize: file.size,
          ...(folderName ? { folderName } : {}),
        }),
      });
      if (!confirmRes.ok) {
        const e = await confirmRes.json().catch(() => ({}));
        updateItem({ error: e.message || "Failed to confirm upload" });
        uploadStore.update(uid, { error: e.message || "Failed to confirm upload" });
        return;
      }

      updateItem({ progress: 100, done: true });
      uploadStore.update(uid, { progress: 100, done: true });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Upload failed";
      updateItem({ error: msg });
      uploadStore.update(uid, { error: msg });
    }
  }

  // Upload a few files at a time instead of all at once: hundreds of parallel
  // uploads freeze the browser and can fail. The first file goes alone so the
  // program's delivery record exists before the rest are saved.
  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    const queue = Array.from(files);
    const first = queue.shift()!;
    await uploadFile(first);
    const PARALLEL = 3;
    let done = 0;
    await Promise.all(
      Array.from({ length: Math.min(PARALLEL, queue.length) }, async () => {
        for (let f = queue.shift(); f; f = queue.shift()) {
          await uploadFile(f);
          // refresh the list now and then, not after every single file
          if (++done % 20 === 0) void stored.load();
        }
      }),
    );
    await stored.load();
  }

  async function deleteFile(fileId: string) {
    const name = r2Files.find(f => f.id === fileId)?.fileName;
    if (!(await askConfirm({ title: name ? `Delete "${name}"?` : "Delete this file?", message: "It is deleted for good, and the client can't download it any more.", confirmLabel: "Delete", danger: true }))) return;
    const r = await apiFetch(`${API}/deliveries/file/${fileId}`, { method: "DELETE" }).catch(() => null);
    const d = await r?.json().catch(() => ({}));
    if (!r) { unsureStored(); return; }
    if (!r.ok) { notify(d?.message || "Couldn't delete the file", { error: true }); return; }
    setR2Files(prev => prev.filter(f => f.id !== fileId));
    if (d?.pending) notify(d.message || "The file is still being deleted.");
  }

  return (
    <>
      <div className="sp-backdrop z-40" onClick={onClose} />
      <div className="fixed inset-0 z-50 pointer-events-none">
        <div className="sp-drawer pointer-events-auto sm:max-w-[560px] flex flex-col bg-[#F5F3FA]">
          <div className="flex items-center gap-3 px-5 pt-5 pb-4 flex-shrink-0">
            {tab !== "home" && (
              <button type="button" onClick={() => setTab("home")} aria-label="Back" className="w-10 h-10 flex items-center justify-center rounded-full bg-white hover:bg-[#EEEBF4] text-[#17151F] flex-shrink-0">
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}
            <div className="flex-1 min-w-0">
              <h2 className="text-[19px] font-extrabold tracking-[-0.01em] text-[#17151F] leading-tight truncate">{tab === "home" ? (booking.eventName ?? booking.bookingNumber) : VIEW_TITLE[tab]}</h2>
              <p className="text-[13px] text-[#6B6680] mt-0.5 truncate">
                {tab === "home" ? <>{booking.client.firstName} {booking.client.lastName ?? ""}{booking.eventDate ? ` · ${fmtDate(booking.eventDate)}` : ""}</>
                  : tab === "info" ? (storage?.ended ? "Your storage has ended" : "Coming soon · use Google Drive for now")
                  : (booking.eventName ?? booking.bookingNumber)}
              </p>
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="w-10 h-10 flex items-center justify-center rounded-full bg-white hover:bg-[#EEEBF4] text-[#17151F] flex-shrink-0">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto">

            {tab === "home" && <EmailProblemNote email={booking.client.email} className="mb-3" />}
            {/* ── HOME: where it stands, what the client gets, how to add more ── */}
            {tab === "home" && (
              <div className="px-5 pb-5 space-y-5">
                <div role="tablist" aria-label="Stage" className="grid grid-cols-4 p-1 rounded-full bg-white shadow-[0_1px_2px_rgba(22,18,40,.06)]">
                  {STAGES.map(st => (
                    <button key={st.value} type="button" role="tab" aria-selected={status === st.value} disabled={stageSaving} onClick={() => saveStage(st.value)}
                      className={cn("h-10 rounded-full text-[13px] font-semibold transition-colors", status === st.value ? "bg-[#16141D] text-white" : "text-[#4A4658] hover:text-[#17151F]")}>
                      {st.label}
                    </button>
                  ))}
                </div>

                <div>
                  <div className="flex items-baseline justify-between px-1 mb-2">
                    <h3 className="text-[15px] font-extrabold text-[#17151F]">What the client gets</h3>
                    {itemCount > 0 && stored.data && <span className="text-[12.5px] text-[#6B6680]">{itemCount} item{itemCount > 1 ? "s" : ""}</span>}
                  </div>
                  {stored.failed && <NotFresh className="mb-2" what={stored.data ? "The files in StuPanel Storage could not be refreshed. What you see of them is from before." : "The files in StuPanel Storage did not load, so they may be missing here."} onRetry={stored.retry} busy={stored.busy} />}
                  {itemCount === 0 && !stored.data ? (stored.failed ? null : <p role="status" className="bg-white rounded-[20px] px-5 py-6 text-center text-[13px] text-[#6B6680]">Looking…</p>) : itemCount === 0 ? (
                    <div className="bg-white rounded-[20px] px-5 py-6 text-center shadow-[0_1px_2px_rgba(22,18,40,.06)]">
                      <p className="text-[14.5px] font-semibold text-[#17151F]">Nothing added yet</p>
                      <p className="text-[13px] text-[#6B6680] mt-1">Add the photos and films below. They show here as you add them.</p>
                    </div>
                  ) : (
                    <div className="bg-white rounded-[20px] divide-y divide-[#F0EDF6] shadow-[0_1px_2px_rgba(22,18,40,.06)] overflow-hidden">
                      {driveFolderUrl && (
                        <button type="button" onClick={() => setTab("drive")} className="w-full text-left flex items-center gap-3 px-4 py-3 hover:bg-[#F7F5FB]">
                          <Tile icon={Folder} color="green" size={38} />
                          <span className="flex-1 min-w-0">
                            <span className="block text-[14.5px] font-semibold text-[#17151F] truncate">Google Drive folder</span>
                            <span className="block text-[12.5px] text-[#6B6680] truncate">{driveFilesLoading ? "Reading the folder…" : driveUnread ? "Could not be read" : driveFiles.length ? `${driveFiles.length} file${driveFiles.length > 1 ? "s" : ""} · ${fmtBytes(sizeOf(driveFiles))}` : "Empty, add files"}</span>
                          </span>
                          <ChevronRight className="w-4 h-4 text-[#B5B0C4] flex-shrink-0" />
                        </button>
                      )}
                      {savedLinks.map(l => (
                        <button key={l.id} type="button" onClick={() => setTab("link")} className="w-full text-left flex items-center gap-3 px-4 py-3 hover:bg-[#F7F5FB]">
                          <Tile icon={Link2} color="blue" size={38} />
                          <span className="flex-1 min-w-0">
                            <span className="block text-[14.5px] font-semibold text-[#17151F] truncate">{l.title || "Link"}</span>
                            <span className="block text-[12.5px] text-[#6B6680] truncate">Link · {host(l.url)}</span>
                          </span>
                          <ChevronRight className="w-4 h-4 text-[#B5B0C4] flex-shrink-0" />
                        </button>
                      ))}
                      {r2Files.length > 0 && (
                        <button type="button" onClick={() => setTab("files")} className="w-full text-left flex items-center gap-3 px-4 py-3 hover:bg-[#F7F5FB]">
                          <Tile icon={Cloud} color="violet" size={38} />
                          <span className="flex-1 min-w-0">
                            <span className="block text-[14.5px] font-semibold text-[#17151F] truncate">StuPanel Storage</span>
                            <span className="block text-[12.5px] text-[#6B6680] truncate">{r2Files.length} file{r2Files.length > 1 ? "s" : ""} · {fmtBytes(sizeOf(r2Files))}</span>
                          </span>
                          <ChevronRight className="w-4 h-4 text-[#B5B0C4] flex-shrink-0" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="text-[15px] font-extrabold text-[#17151F] px-1 mb-2">Add photos or films</h3>
                  <button type="button" onClick={() => setTab("drive")} className="w-full text-left bg-white rounded-[20px] p-4 ring-2 ring-[#1F8A5B] shadow-[0_1px_2px_rgba(22,18,40,.06)]">
                    <span className="flex items-center gap-3">
                      <Tile icon={Folder} color="green" size={44} />
                      <span className="flex-1 min-w-0">
                        <span className="flex items-center gap-2 flex-wrap"><span className="text-[15.5px] font-bold text-[#17151F]">Google Drive</span><span className="h-5 px-2 rounded-full bg-[#E3F4EC] text-[#17694A] text-[11px] font-bold inline-flex items-center">Recommended · Free</span></span>
                        <span className="block text-[13px] text-[#6B6680] mt-0.5">Files go into your own Google Drive.</span>
                      </span>
                    </span>
                    <span className="mt-3 h-11 rounded-full bg-[#1F8A5B] text-white text-[14.5px] font-semibold flex items-center justify-center gap-2"><UploadCloud className="w-4 h-4" />Upload to Google Drive</span>
                  </button>
                  <div className="grid grid-cols-2 gap-3 mt-3">
                    <button type="button" onClick={() => { if (!links.length) addLink(); setTab("link"); }} className="text-left bg-white rounded-[18px] p-3.5 shadow-[0_1px_2px_rgba(22,18,40,.06)] hover:bg-[#FBFAFE]">
                      <Tile icon={Link2} color="blue" size={34} />
                      <span className="block text-[14px] font-bold text-[#17151F] mt-2">Paste a link</span>
                      <span className="block text-[12.5px] text-[#6B6680] mt-0.5">Another Drive, YouTube · Free</span>
                    </button>
                    <button type="button" onClick={() => { if (!storage) storageRec.retry(); else setTab(storageOn ? "files" : "info"); }} className="text-left bg-white rounded-[18px] p-3.5 shadow-[0_1px_2px_rgba(22,18,40,.06)] hover:bg-[#FBFAFE]">
                      <Tile icon={Cloud} color="violet" size={34} />
                      <span className="flex items-center gap-1.5 flex-wrap mt-2"><span className="text-[14px] font-bold text-[#17151F]">StuPanel Storage</span>{storage && !storageOn && !storage.ended && <span className="h-5 px-2 rounded-full bg-[#EFEAFE] text-[#5B3FD0] text-[11px] font-bold inline-flex items-center">Coming soon</span>}</span>
                      <span className={cn("block text-[12.5px] mt-0.5", storageOn && storage?.daysLeft != null && storage.daysLeft <= 7 ? "text-[#8A4F00] font-semibold" : "text-[#6B6680]")}>
                        {!storage ? (storageRec.state === "error" ? "Did not load. Tap to try again" : "Looking…") : storageOn ? (storage?.daysLeft != null && storage.daysLeft <= 7 ? (storage.daysLeft <= 1 ? "Last day today" : `Ends in ${storage.daysLeft} days`) : "Upload straight from here") : storage?.ended ? "Ended" : "Not available yet"}
                      </span>
                    </button>
                  </div>
                </div>

                {itemCount > 0 && <ClientPageCard api={clientPage} hasFiles={!!driveFolderUrl && driveFiles.length > 0} onShare={() => setTab("share")} onArrange={() => setTab("arrange")} />}

                {due > 0 && clientPage.page?.locked && (
                  <div className="rounded-[18px] bg-[#FFF3DC] px-4 py-3 flex gap-3">
                    <Lock className="w-4 h-4 text-[#8A5A00] flex-shrink-0 mt-0.5" />
                    <p className="text-[13px] leading-relaxed text-[#6B4700]"><b>{formatCurrency(due, booking.currency)} still due.</b> The client sees that the files are ready, but they open only after it is paid.</p>
                  </div>
                )}
              </div>
            )}

            {/* ── STUPANEL STORAGE, EXPLAINED (not bought yet) ── */}
            {tab === "info" && (
              <div className="px-5 pb-5 space-y-5">
                {storage?.ended && <StoragePlanCard s={storage} />}
                <div className="bg-white rounded-[20px] p-5 text-center shadow-[0_1px_2px_rgba(22,18,40,.06)]">
                  <div className="flex justify-center"><Tile icon={Cloud} color="violet" size={48} /></div>
                  <span className="mt-3 h-6 px-2.5 rounded-full bg-[#EFEAFE] text-[#5B3FD0] text-[12px] font-bold inline-flex items-center">Coming soon</span>
                  <p className="text-[16px] font-bold text-[#17151F] mt-2">StuPanel Storage is on its way</p>
                  <p className="text-[13px] text-[#6B6680] leading-relaxed mt-1">Soon you will be able to keep delivery files with StuPanel and let clients download them without Google Drive.<Hint text="Until then, use Google Drive. It is free." /></p>
                  <button type="button" onClick={() => setTab("drive")} className="mt-4 w-full h-11 rounded-full bg-[#1F8A5B] text-white text-[14.5px] font-semibold flex items-center justify-center gap-2"><UploadCloud className="w-4 h-4" />Upload to Google Drive</button>
                </div>
              </div>
            )}

            {/* ── FILES TAB ── */}
            {tab === "files" && (
              <div className="p-5 space-y-4">
                {storage ? <StoragePlanCard s={storage} /> : storageRec.state === "error" && <NotFresh what="How much of your storage is used did not load." onRetry={storageRec.retry} />}
                <p className="px-1 text-[13px] text-[#6B6680] leading-relaxed">Files are kept in StuPanel Storage. The client can download them once everything is paid.</p>

                {(() => {
                  const existingFolders = [...new Set(r2Files.map(f => f.folderName).filter(Boolean))] as string[];
                  return (
                    <div className="space-y-2">
                      <p className="text-[13px] font-bold text-[#4A4658]">Upload to folder</p>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          onClick={() => { setTargetFolder(""); setShowNewFolder(false); }}
                          className={cn("flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors",
                            targetFolder === "" && !showNewFolder
                              ? "bg-[#7D5CEF] border-[#7D5CEF] text-white"
                              : "border-[#E4E0EC] text-[#6B6680] hover:border-indigo-300 hover:text-[#7D5CEF]")}>
                          <FolderOpen className="w-3 h-3" />Other Files
                        </button>
                        {existingFolders.map(f => (
                          <button key={f}
                            onClick={() => { setTargetFolder(f); setShowNewFolder(false); }}
                            className={cn("flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors",
                              targetFolder === f && !showNewFolder
                                ? "bg-[#D88A12] border-[#E9A63A] text-white"
                                : "border-[#F6E3B8] text-[#9A5B00] bg-[#FFF9EF] hover:border-[#E9A63A]")}>
                            <FolderOpen className="w-3 h-3" />{f}
                          </button>
                        ))}
                        <button
                          onClick={() => { setShowNewFolder(true); setTargetFolder(""); }}
                          className={cn("flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors",
                            showNewFolder
                              ? "bg-[#7D5CEF] border-[#7D5CEF] text-white"
                              : "border-dashed border-[#B5B0C4] text-[#8A8599] hover:border-indigo-300 hover:text-[#7D5CEF]")}>
                          + New Folder
                        </button>
                      </div>
                      {showNewFolder && (
                        <div className="flex gap-2">
                          <input
                            type="text" value={newFolderInput}
                            onChange={e => setNewFolderInput(e.target.value)}
                            onKeyDown={e => {
                              if (e.key === "Enter" && newFolderInput.trim()) {
                                setTargetFolder(newFolderInput.trim()); setShowNewFolder(false); setNewFolderInput("");
                              }
                              if (e.key === "Escape") { e.preventDefault(); setShowNewFolder(false); setNewFolderInput(""); }
                            }}
                            placeholder="Folder name (e.g. Ceremony Photos)"
                            autoFocus
                            className="flex-1 h-8 text-xs px-3 rounded-lg border border-indigo-300 bg-[#F7F4FE] text-[#33303F] outline-none focus:border-[#7D5CEF]" />
                          <button
                            onClick={() => {
                              if (newFolderInput.trim()) {
                                setTargetFolder(newFolderInput.trim()); setShowNewFolder(false); setNewFolderInput("");
                              }
                            }}
                            className="h-8 px-3 rounded-lg bg-[#7D5CEF] text-white text-xs font-medium hover:bg-[#5B3FD0]">
                            Create
                          </button>
                        </div>
                      )}
                      {(targetFolder || !showNewFolder) && (
                        <p className="text-xs text-[#8A8599]">
                          Files will upload to: <span className="font-semibold text-[#7D5CEF]">{targetFolder || "Other Files"}</span>
                        </p>
                      )}
                    </div>
                  );
                })()}

                <div
                  ref={dropRef}
                  onDragOver={e => { e.preventDefault(); setDragOver(true); }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={e => { e.preventDefault(); setDragOver(false); handleFiles(e.dataTransfer.files); }}
                  onClick={() => fileInputRef.current?.click()}
                  className={cn(
                    "border-2 border-dashed rounded-2xl p-6 flex flex-col items-center gap-3 cursor-pointer transition-colors",
                    dragOver ? "border-indigo-400 bg-[#F7F4FE]" : "border-[#E4E0EC] hover:border-indigo-300 hover:bg-[#F7F5FB]"
                  )}>
                  <UploadCloud className={cn("w-8 h-8", dragOver ? "text-[#7D5CEF]" : "text-[#B5B0C4]")} />
                  <div className="text-center">
                    <p className="text-sm font-medium text-[#4A4658]">Drop files or click to select</p>
                    <p className="text-xs text-[#8A8599] mt-0.5">
                      Upload to: <span className="font-semibold text-[#7D5CEF]">{targetFolder || "Other Files"}</span>
                    </p>
                  </div>
                  <input
                    ref={fileInputRef} type="file" multiple className="hidden"
                    accept="image/*,video/*,application/pdf,application/zip,application/x-zip-compressed"
                    onChange={e => handleFiles(e.target.files)}
                  />
                </div>

                <button
                  onClick={() => folderInputRef.current?.click()}
                  className="w-full flex items-center justify-center gap-2 h-10 rounded-full bg-white text-[13px] font-semibold text-[#17151F] shadow-[0_1px_2px_rgba(22,18,40,.06)] hover:bg-[#F7F5FB] hover:bg-[#F7F4FE] transition-colors">
                  <FolderOpen className="w-4 h-4" />
                  Upload a whole folder
                </button>
                <input
                  ref={folderInputRef} type="file" multiple className="hidden"
                  // @ts-ignore — webkitdirectory is non-standard
                  webkitdirectory=""
                  onChange={e => handleFiles(e.target.files)}
                />

                {uploads.filter(u => !u.done).length > 0 && (
                  <div className="space-y-2">
                    {uploads.filter(u => !u.done).map((u, i) => (
                      <div key={i} className="bg-[#F7F5FB] rounded-xl px-3 py-2.5">
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span className="text-xs font-medium text-[#33303F] truncate flex-1">{u.file.name}</span>
                          {u.error
                            ? <span className="text-xs text-[#C2304F] flex-shrink-0">{u.error}</span>
                            : <span className="text-xs text-[#8A8599] flex-shrink-0">{u.progress}%</span>
                          }
                        </div>
                        {!u.error && (
                          <div className="h-1 bg-[#E4E0EC] rounded-full overflow-hidden">
                            <div className="h-full bg-[#7D5CEF] rounded-full transition-all" style={{ width: `${u.progress}%` }} />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {deletingFolder && (
                  <div className="bg-[#FEF5F7] border border-[#F6CFD8] rounded-xl p-4 space-y-3">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-[#C2304F] flex-shrink-0" />
                      <p className="text-sm font-semibold text-[#C2304F]">Delete folder "{deletingFolder}"?</p>
                    </div>
                    <p className="text-xs text-[#C2304F]">All files in this folder will be permanently deleted. This cannot be undone.</p>
                    <div className="flex gap-2">
                      <button onClick={() => setDeletingFolder(null)} className="flex-1 h-8 rounded-lg border border-[#E4E0EC] text-xs font-medium text-[#4A4658] bg-white hover:bg-[#F7F5FB]">Cancel</button>
                      <button onClick={() => confirmDeleteFolder(deletingFolder)} className="flex-1 h-8 rounded-lg bg-[#C2304F] text-xs font-semibold text-white hover:bg-[#C2304F]">Delete All Files</button>
                    </div>
                  </div>
                )}

                {stored.data && stored.failed && <NotFresh what="The files could not be refreshed. What you see is from before." onRetry={stored.retry} busy={stored.busy} />}
                {!stored.data ? (stored.failed ? <NotLoaded what="The files in StuPanel Storage did not load." onRetry={stored.retry} className="py-6" /> : <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-indigo-400" aria-label="Loading" /></div>) : r2Files.length > 0 ? (() => {
                  const groups: Record<string, R2File[]> = {};
                  for (const f of r2Files) {
                    const key = f.folderName || "Other Files";
                    if (!groups[key]) groups[key] = [];
                    groups[key].push(f);
                  }
                  const groupEntries = Object.entries(groups);
                  return (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="text-[13px] font-bold text-[#4A4658]">
                          Files ({r2Files.length}) · {groupEntries.length} folder{groupEntries.length > 1 ? "s" : ""}
                        </p>
                        <button
                          onClick={() => downloadZip()}
                          disabled={zipDownloading === "all"}
                          className="flex items-center gap-1 text-xs font-semibold text-[#7D5CEF] hover:text-[#5B3FD0] disabled:opacity-50 bg-[#F7F4FE] hover:bg-[#EEE8FD] px-2 py-1 rounded-lg transition-colors">
                          {zipDownloading === "all" ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
                          Download All
                        </button>
                      </div>
                      {groupEntries.map(([folderKey, files]) => {
                        const expanded = isFolderExpanded(folderKey);
                        return (
                          <div key={folderKey} className="bg-[#FFF9EF]/50 border border-[#FFF3E0] rounded-xl overflow-hidden">
                            <div className="flex items-center gap-2 px-3 py-2">
                              <button onClick={() => toggleFolder(folderKey)} className="flex items-center gap-2 flex-1 min-w-0 text-left">
                                <FolderOpen className="w-3.5 h-3.5 text-[#D88A12] flex-shrink-0" />
                                <span className="text-xs font-semibold text-[#33303F] truncate">{folderKey}</span>
                                <span className="text-xs text-[#8A8599] flex-shrink-0">({files.length})</span>
                              </button>
                              <button onClick={() => downloadZip(folderKey)} disabled={zipDownloading === folderKey} title="Download folder as ZIP"
                                className="w-6 h-6 flex items-center justify-center rounded-md hover:bg-[#F6E3B8] text-[#B36B00] disabled:opacity-50 transition-colors flex-shrink-0">
                                {zipDownloading === folderKey ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
                              </button>
                              <button onClick={() => setDeletingFolder(folderKey)} title="Delete entire folder"
                                className="w-6 h-6 flex items-center justify-center rounded-md hover:bg-[#FDECEF] text-[#8A8599] hover:text-[#C2304F] transition-colors flex-shrink-0">
                                <Trash2 className="w-3 h-3" />
                              </button>
                              <button onClick={() => toggleFolder(folderKey)} className="w-6 h-6 flex items-center justify-center rounded-md hover:bg-[#F6E3B8] text-[#D88A12] flex-shrink-0">
                                {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                              </button>
                            </div>
                            <div
                              style={{ maxHeight: expanded ? `${files.length * 80 + 24}px` : '0', transition: 'max-height 0.35s ease' }}
                              className="overflow-hidden">
                              <div className="px-3 pb-3 space-y-1.5">
                                {files.map(f => {
                                  const Icon = fileIcon(f.mimeType);
                                  return (
                                    <div key={f.id} className="flex items-center gap-2 p-2.5 bg-white rounded-xl border border-[#F1EFF6]">
                                      <a href={f.viewUrl || f.downloadUrl} target="_blank" rel="noopener noreferrer"
                                        className="w-8 h-8 rounded-lg bg-[#F7F5FB] border border-[#E4E0EC] flex items-center justify-center flex-shrink-0 hover:border-indigo-300 transition-colors" title="View">
                                        <Icon className="w-4 h-4 text-[#8A8599]" />
                                      </a>
                                      <div className="flex-1 min-w-0">
                                        <p className="text-xs font-medium text-[#17151F] truncate">{f.fileName}</p>
                                        <p className="text-xs text-[#8A8599]">{fmtBytes(f.fileSize)} · {fmtDate(f.uploadedAt)}</p>
                                      </div>
                                      <a href={f.downloadUrl} target="_blank" rel="noopener noreferrer"
                                        className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-[#F7F4FE] text-[#8A8599] hover:text-[#7D5CEF] transition-colors flex-shrink-0" title="Download">
                                        <Download className="w-3.5 h-3.5" />
                                      </a>
                                      <button onClick={() => deleteFile(f.id)}
                                        className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-[#FEF5F7] text-[#8A8599] hover:text-[#C2304F] transition-colors flex-shrink-0" title="Delete">
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })() : (
                  <p className="text-center text-xs text-[#8A8599] py-4">No files uploaded yet</p>
                )}
              </div>
            )}

            {/* ── DRIVE AUTO TAB ── */}
            {tab === "drive" && (
              <div className="p-5 space-y-4">
                <p className="px-1 text-[13px] text-[#6B6680] leading-relaxed">Files go straight to your Google Drive. The client can open them once everything is paid.</p>

                {driveError && <p role="alert" className="text-[13px] font-semibold text-[#C2304F] bg-[#FDECEF] px-3.5 py-2.5 rounded-[12px]">{driveError}</p>}

                {!driveFolderUrl ? (
                  <button
                    onClick={() => createDriveFolder()}
                    disabled={driveLoading}
                    className="w-full flex flex-col items-center gap-3 py-8 rounded-2xl border-2 border-dashed border-[#E4E0EC] hover:border-green-300 hover:bg-[#F0FAF4] transition-all">
                    {driveLoading ? <Loader2 className="w-8 h-8 animate-spin text-[#1F8A5B]" /> : <HardDrive className="w-8 h-8 text-[#B5B0C4]" />}
                    <div className="text-center">
                      <p className="text-sm font-semibold text-[#4A4658]">{driveLoading ? "Creating folder…" : "Create a Drive folder"}</p>
                      <p className="text-xs text-[#8A8599] mt-0.5">Creates a shared folder in your Google Drive for this program</p>
                    </div>
                  </button>
                ) : (
                  <>
                    <div className="flex items-center justify-between bg-[#F0FAF4] rounded-[14px] px-3 py-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#1F8A5B] flex-shrink-0" />
                        <a href={driveFolderUrl} target="_blank" rel="noopener noreferrer"
                          className="text-xs font-semibold text-[#1F8A5B] hover:underline truncate">Drive folder is ready</a>
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        <a href={driveFolderUrl} target="_blank" rel="noopener noreferrer"
                          className="flex items-center gap-1 text-xs text-[#7D5CEF] hover:underline font-medium">
                          <ExternalLink className="w-3 h-3" />Open
                        </a>
                        <span className="text-[#B5B0C4]">·</span>
                        <button onClick={() => createDriveFolder()} disabled={driveLoading}
                          title="Checks that the folder is still in Google Drive. If it is in the trash, a new one is made."
                          className="text-xs text-[#6B6680] hover:text-[#7D5CEF] font-medium disabled:opacity-50">
                          {driveLoading ? <Loader2 className="w-3 h-3 animate-spin inline" /> : "Check folder"}
                        </button>
                      </div>
                    </div>

                    {/* Where new files go = the folder open in the browser below (+ a new folder here) */}
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-xs text-[#6B6680] flex-1 min-w-0">
                          Uploading to: <span className="font-semibold text-[#17151F]">{driveTargetFolder ? driveTargetFolder.split("/").join(" › ") : "Main folder"}</span>
                        </p>
                        {!driveShowNewFolder && (
                          <button onClick={() => setDriveShowNewFolder(true)}
                            className="h-8 px-3 rounded-full text-xs font-semibold text-[#5B3FD0] hover:bg-[#EEE8FD]">+ New folder here</button>
                        )}
                      </div>
                      {driveShowNewFolder && (
                        <div className="flex gap-2">
                          <input
                            type="text" value={driveNewFolderInput}
                            onChange={e => setDriveNewFolderInput(e.target.value)}
                            onKeyDown={e => {
                              if (e.key === "Enter" && driveNewFolderInput.trim()) {
                                setDriveTargetFolder([driveTargetFolder, driveNewFolderInput.trim().replace(/[\\/]+/g, "-")].filter(Boolean).join("/")); setDriveShowNewFolder(false); setDriveNewFolderInput("");
                              }
                              if (e.key === "Escape") { e.preventDefault(); setDriveShowNewFolder(false); setDriveNewFolderInput(""); }
                            }}
                            placeholder="Folder name (e.g. Ceremony Photos)"
                            autoFocus
                            className="flex-1 h-9 text-sm px-3 rounded-xl bg-[#F5F3FA] text-[#17151F] outline-none focus:ring-2 focus:ring-[#5B3FD0]/40" />
                          <button
                            onClick={() => {
                              if (driveNewFolderInput.trim()) {
                                setDriveTargetFolder([driveTargetFolder, driveNewFolderInput.trim().replace(/[\\/]+/g, "-")].filter(Boolean).join("/")); setDriveShowNewFolder(false); setDriveNewFolderInput("");
                              }
                            }}
                            className="h-9 px-4 rounded-full bg-[#17151F] text-white text-xs font-semibold">Create</button>
                        </div>
                      )}
                      <div className="flex items-center gap-2 rounded-xl bg-[#F7F5FB] px-3 py-2">
                        <p className="flex-1 text-[11px] text-[#6B6680]">Uploading doesn&apos;t email the client. When everything is in, tell them once — or it goes by itself when editing is marked complete.</p>
                        <button type="button" disabled={telling || !driveFiles.length} onClick={tellClient}
                          className="h-8 px-3 rounded-full bg-[#17151F] text-white text-[12px] font-semibold flex-shrink-0 disabled:opacity-50">
                          {telling ? "Sending…" : "Tell the client"}
                        </button>
                      </div>
                    </div>

                    <div
                      onDragOver={e => { e.preventDefault(); setDriveDragOver(true); }}
                      onDragLeave={() => setDriveDragOver(false)}
                      onDrop={e => { e.preventDefault(); setDriveDragOver(false); handleDriveFiles(e.dataTransfer.files); }}
                      onClick={() => driveFileInputRef.current?.click()}
                      className={cn(
                        "border-2 border-dashed rounded-2xl p-6 flex flex-col items-center gap-3 cursor-pointer transition-colors",
                        driveDragOver ? "border-green-400 bg-[#F0FAF4]" : "border-[#E4E0EC] hover:border-green-300 hover:bg-[#F7F5FB]"
                      )}>
                      <UploadCloud className={cn("w-8 h-8", driveDragOver ? "text-[#1F8A5B]" : "text-[#B5B0C4]")} />
                      <div className="text-center">
                        <p className="text-sm font-medium text-[#4A4658]">{driveChecking ? "Checking the folder…" : "Drop files or click to select"}</p>
                        <p className="text-xs text-[#8A8599] mt-0.5">
                          Upload to: <span className="font-semibold text-[#1F8A5B]">{driveTargetFolder ? driveTargetFolder.split("/").join(" › ") : "Main folder"}</span>
                        </p>
                      </div>
                      <input
                        ref={driveFileInputRef} type="file" multiple className="hidden"
                        accept="image/*,video/*,application/pdf,application/zip"
                        onChange={e => handleDriveFiles(e.target.files)}
                      />
                    </div>

                    <button
                      onClick={() => driveFolderInputRef.current?.click()}
                      className="w-full flex items-center justify-center gap-2 h-10 rounded-full bg-white text-[13px] font-semibold text-[#17151F] shadow-[0_1px_2px_rgba(22,18,40,.06)] hover:bg-[#F7F5FB] hover:bg-[#F0FAF4] transition-colors">
                      <FolderOpen className="w-4 h-4" />
                      Upload a whole folder
                    </button>
                    <input
                      ref={driveFolderInputRef} type="file" multiple className="hidden"
                      // @ts-ignore
                      webkitdirectory=""
                      onChange={e => handleDriveFiles(e.target.files)}
                    />

                    {driveUploadsStarted && (
                      <p className="text-xs text-[#4A4658] bg-[#EEE8FD] rounded-2xl px-3 py-2.5">
                        Uploading straight to Google Drive — progress is at the bottom-right. You can close this window; if the internet drops it continues by itself.
                      </p>
                    )}

                    {driveFilesLoading ? (
                      <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-green-400" /></div>
                    ) : driveUnread ? (
                      <div role="alert" className="flex items-center gap-3 rounded-[14px] bg-[#FDECEF] px-3.5 py-3">
                        <p className="min-w-0 flex-1 text-[13px] font-semibold text-[#C2304F]">{driveUnread}</p>
                        <button type="button" onClick={loadDriveFiles} className="h-9 px-3.5 rounded-full bg-white text-[13px] font-semibold text-[#17151F] flex-shrink-0">Try again</button>
                      </div>
                    ) : driveFiles.length > 0 ? (() => {
                      return (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <p className="text-[13px] font-bold text-[#4A4658]">Files on Drive</p>
                            <div className="flex items-center gap-1.5">
                            {driveDuplicateCount > 0 && (
                              <button onClick={removeDriveDuplicates} disabled={driveDeduping}
                                className="flex items-center gap-1 text-xs font-semibold text-[#5B3FD0] bg-[#EEE8FD] hover:bg-[#E2D9FC] disabled:opacity-50 px-2 py-1 rounded-lg transition-colors">
                                {driveDeduping ? <Loader2 className="w-3 h-3 animate-spin" /> : <Copy className="w-3 h-3" />}
                                Remove duplicates ({driveDuplicateCount})
                              </button>
                            )}
                            {driveTargetFolder && !driveTargetFolder.includes("/") && (
                              <button onClick={() => downloadDriveZip(driveTargetFolder)} disabled={driveZipDownloading === driveTargetFolder}
                                className="flex items-center gap-1 text-xs font-semibold text-[#5B3FD0] bg-[#EEE8FD] px-2 py-1 rounded-lg disabled:opacity-50">
                                {driveZipDownloading === driveTargetFolder ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
                                This folder (ZIP)
                              </button>
                            )}
                            <button
                              onClick={() => downloadDriveZip()}
                              disabled={driveZipDownloading === "all"}
                              className="flex items-center gap-1 text-xs font-semibold text-[#1F8A5B] hover:text-[#1F8A5B] disabled:opacity-50 bg-[#F0FAF4] hover:bg-[#E7F5EE] px-2 py-1 rounded-lg transition-colors">
                              {driveZipDownloading === "all" ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
                              Download All
                            </button>
                            </div>
                          </div>
                          <RawBrowser
                            files={driveFiles.map(f => ({ id: f.id, name: f.fileName, size: f.fileSize, path: f.path ?? f.folderName ?? "", viewUrl: f.viewUrl || f.downloadUrl || "#", thumb: f.thumb, mimeType: f.mimeType }))}
                            path={driveTargetFolder} onPath={p => { setDriveTargetFolder(p); setDriveShowNewFolder(false); }}
                            rootLabel="Delivery folder" canDelete
                            onUploadHere={(_p, fromFolder) => (fromFolder ? driveFolderInputRef : driveFileInputRef).current?.click()}
                            onDeleteFile={f => deleteDriveFileItem(f.id)}
                            onDeleteFolder={p => confirmDeleteDriveFolder(p)}
                            onRename={(t, name) => t.file
                              ? renameOrMoveDrive({ fileId: t.file.id, name, oldName: t.file.name }, "Renamed")
                              : renameOrMoveDrive({ folder: t.folder, name }, "Folder renamed")}
                            onMove={(f, toPath) => renameOrMoveDrive({ fileId: f.id, toPath }, `Moved to ${toPath || "the main folder"}`)}
                          />
                          <div className="mt-3"><FileActivity bookingId={booking.id} area="delivery" /></div>
                        </div>
                      );
                    })() : (
                      <p className="text-center text-xs text-[#8A8599] py-4">No files uploaded yet</p>
                    )}
                  </>
                )}
              </div>
            )}

            {tab === "share" && <SharePage api={clientPage} booking={booking} onEmail={tellClient} emailing={telling} />}
            {tab === "arrange" && <ArrangePage api={clientPage} bookingId={booking.id} onDone={() => setTab("home")} />}

            {/* ── MANUAL LINKS TAB ── */}
            {tab === "link" && (
              <div className="px-4 sm:px-5 pt-3 pb-6">
                {linkError && <p role="alert" className="mb-4 text-[13px] font-semibold text-[#C2304F] bg-[#FDECEF] px-3.5 py-2.5 rounded-[12px]">{linkError}</p>}

                <FormGroup title="Links" note={<>A film or folder in another Google Drive, YouTube, Dropbox or any other link.<Hint text="The client opens them from their page once everything is paid." /></>}>
                  {links.map((l, i) => (
                    <div key={l.id} className="px-4 py-3.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[13px] font-semibold text-[#4A4658]">Link {i + 1}</span>
                        <div className="flex items-center gap-1">
                          {i > 0 && <button type="button" onClick={() => moveLink(i)} aria-label={`Move link ${i + 1} up`} title="Move up" className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-[#F1EFF6] text-[#6B6680]"><ChevronUp className="w-4 h-4" /></button>}
                          {l.url && (
                            <>
                              <button type="button" onClick={() => { navigator.clipboard.writeText(l.url); notify("Link copied"); }} aria-label="Copy link"
                                className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-[#F1EFF6] text-[#6B6680]"><Copy className="w-4 h-4" /></button>
                              <a href={l.url} target="_blank" rel="noopener noreferrer" aria-label="Open link"
                                className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-[#F1EFF6] text-[#6B6680]"><ExternalLink className="w-4 h-4" /></a>
                            </>
                          )}
                          <button type="button" onClick={() => removeLink(l.id)} aria-label="Remove link"
                            className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-[#FDECEF] text-[#6B6680] hover:text-[#C2304F]"><Trash2 className="w-4 h-4" /></button>
                        </div>
                      </div>
                      <input value={l.title} onChange={e => updateLink(l.id, "title", e.target.value)} aria-label={`Link ${i + 1} name`}
                        placeholder="Name, e.g. Wedding photos" className={inputCls} />
                      <div className="relative">
                        <Link2 className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8A8599]" />
                        <input value={l.url} onChange={e => updateLink(l.id, "url", e.target.value)} aria-label={`Link ${i + 1} address`} inputMode="url"
                          placeholder="https://drive.google.com/…" className={cn(inputCls, "pl-10")} />
                      </div>
                      {linkSays(l.url) && <p className="text-[12.5px] text-[#6B6680]">{linkSays(l.url)}{/drive\.google|docs\.google/.test(l.url) ? " In Google Drive it must be shared with “Anyone with the link”." : ""}</p>}
                    </div>
                  ))}
                  <button type="button" onClick={addLink}
                    className="w-full h-12 px-4 flex items-center gap-2 text-[14.5px] font-semibold text-[#7D5CEF] hover:bg-[#F7F5FB] rounded-b-[20px] first:rounded-t-[20px]">
                    <Plus className="w-4 h-4" />{links.length === 0 ? "Add a link" : "Add another link"}
                  </button>
                </FormGroup>

                <FormGroup>
                  <Field label="Sent on">{id => <input id={id} type="date" value={date} onChange={e => setDate(e.target.value)} className={inputCls} />}</Field>
                  <Field label="Note for the client" hint="Shown to the client beside the files.">{id => (
                    <textarea id={id} value={note} onChange={e => setNote(e.target.value)} rows={3}
                      placeholder="e.g. 500 photos and the highlight film"
                      className={cn(inputCls, "h-auto py-2.5 resize-none")} />
                  )}</Field>
                </FormGroup>
              </div>
            )}
          </div>

          {tab === "link" && (
            <div className="px-4 sm:px-5 py-4 bg-white/80 backdrop-blur border-t border-[#EEEBF4] flex gap-3 flex-shrink-0">
              <button type="button" onClick={() => setTab("home")} className="h-11 px-5 rounded-full bg-[#F1EFF6] hover:bg-[#E4E0EC] text-sm font-semibold text-[#17151F]">Back</button>
              <button type="button" onClick={saveLinks} disabled={linkSaving} className="flex-1 h-11 rounded-full bg-[#7D5CEF] hover:bg-[#6B4AE0] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50">
                {linkSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                Save
              </button>
            </div>
          )}

          {tab === "home" && (
            <div className="px-5 py-4 bg-white border-t border-[#ECE8F4] flex gap-2.5 flex-shrink-0">
              {driveFiles.length > 0 || (savedLinks.length > 0 && !!clientPage.page) ? (
                <button type="button" onClick={tellClient} disabled={telling} className="flex-1 h-12 rounded-full bg-[#7D5CEF] hover:bg-[#6B4AE0] text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50">
                  {telling ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}Tell the client
                </button>
              ) : (
                <button type="button" onClick={onClose} className="flex-1 h-12 rounded-full bg-[#F5F3FA] hover:bg-[#ECE8F4] text-[15px] font-semibold text-[#17151F]">Close</button>
              )}
            </div>
          )}
        </div>
      </div>
      {dupCheck && <UploadDuplicateDialog check={dupCheck.check} onChoose={dupCheck.resolve} />}
    </>
  );
}
