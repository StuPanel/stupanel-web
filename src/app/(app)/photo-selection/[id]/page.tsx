"use client";

/**
 * One photo selection — the studio's workspace.
 * Steps on top (add photos → albums → photos ready → send), then the albums (with their folders) and every photo
 * with the client's marks. Filters, a viewer, and ways to take the choice out (file names, CSV).
 */
import { EmailProblemNote } from "@/components/email-problem-note";
import { askClientMail, clientMailAsks } from "@/lib/ask-email";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  CalendarClock,
  ArrowLeft, BellRing, Check, CheckCircle2, ChevronDown, ClipboardCopy, Copy, Download, Eye, FolderOpen, Heart, Image as ImageIcon, ImagePlus, Images, Link2, Loader2,
  MessageSquareText, Pencil, RefreshCw, RotateCcw, Search, Send, Settings2, Sparkles, Star, StickyNote, ThumbsUp, Trash2, TriangleAlert, X, XCircle,
} from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { fmtDate } from "@/lib/format";
import { askConfirm, askText, notify } from "@/components/feedback";
import { CARD_SHADOW } from "@/components/ui/apple";
import { PortalAccessModal } from "@/components/portal-access-modal";
import { SelectLinkModal } from "@/components/select-link-modal";
import { PhotoViewer } from "@/components/photo-viewer";
import {
  albumProgress, findPhotos, foldersOf, isPicked, photoNumbers, namesCsv, namesList, STATUS_LABEL, STATUS_STYLE, thumbOf, timeAgo, timeLeft, viewOf, zoomOf,
  type GalleryDetail, type GPhoto,
} from "@/lib/photos";
import { AddPhotos, syncUploadsInfo } from "../_components/add-photos";
import { uploadStore } from "@/lib/upload-store";
import { NewLastDay } from "../_components/new-last-day";
import { GallerySettings } from "../_components/gallery-settings";
import { NotFresh } from "@/components/ui/section-state";
import { askFor, isRec, nums, useRecord, type Read } from "@/lib/use-section";
import { HandoffPanel } from "../_components/handoff";
import { ClientPreview } from "@/components/client-preview";
import { CoverPicker, sendCover } from "@/components/cover-picker";

const readGallery: Read<GalleryDetail> = v => (isRec(v) && typeof v.id === "string" && isRec(v.client) && isRec(v.counts) && Array.isArray(v.photos) && Array.isArray(v.albums) ? v as unknown as GalleryDetail : null);
const readProgress: Read<{ total: number; ready: number; failed: number; working: number }> = v => (nums(v, ["total", "ready", "failed", "working"]) ? v as never : null);
const readLink: Read<{ link: { url: string } | null }> = v => (isRec(v) && "link" in v ? { link: isRec(v.link) && typeof v.link.url === "string" ? { url: v.link.url } : null } : null);

/** What an action answers: the selection, and what became of the client's email. */
type Done = GalleryDetail & { mail?: "sent" | "no_email" | "no_link" | "no_client" | "cancelled" | "failed" | null };

type Filter = "all" | "picked" | "important" | "rejected" | "none" | "notes" | "highlight" | "problems";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" }, { id: "picked", label: "Chosen" }, { id: "important", label: "Most important" },
  { id: "rejected", label: "Not wanted" }, { id: "none", label: "Not chosen" }, { id: "notes", label: "With notes" },
  { id: "highlight", label: "Highlights" }, { id: "problems", label: "Problems" },
];
const SIZES = { s: "grid-cols-4 sm:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10", m: "grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-7", l: "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4" };
const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");

function MarkBadge({ m }: { m: GPhoto["m"] }) {
  if (!m) return null;
  const s = m === "important" ? { c: "bg-[#C2304F]", I: Heart, l: "Most important" } : m === "selected" ? { c: "bg-[#1F8A5B]", I: ThumbsUp, l: "Chosen" } : { c: "bg-[#4A4658]", I: X, l: "Not wanted" };
  return <span className={cn("w-6 h-6 rounded-full text-white flex items-center justify-center shadow", s.c)} title={s.l}><s.I className="w-3.5 h-3.5" fill={m === "important" ? "currentColor" : "none"} /></span>;
}

export default function GalleryPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  /** The newest answer only. When asking again does not work, what was there stays, and the page says it is from before. */
  const rec = useRecord(`${API}/photo-selection/${id}`, readGallery), { load, patch: patchG, put: putG } = rec;
  const g = rec.data?.id === id ? rec.data : null, missing = rec.failed && rec.status === 404, failed = rec.failed;
  const [album, setAlbum] = useState<string>("all");
  /** Folder inside the album: null = all of them, "" = photos without a folder */
  const [folderPick, setFolder] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [size, setSize] = useState<keyof typeof SIZES>("m");
  const [view, setView] = useState<number | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState(false);
  /** Files handed to the Add photos panel up front (none: it opens on "Phone or computer") */
  const [picked, setPicked] = useState<File[] | undefined>(undefined);
  const [settings, setSettings] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [choosingCover, setChoosingCover] = useState(false);
  /** The studio said the cover it has now is fine (this browser only) — the hint to choose one stays away */
  const [coverOk, setCoverOk] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem("sp-cover-ok") || "[]"); } catch { return []; } });
  const keepCover = (gid: string) => { const n = [...coverOk, gid].slice(-200); setCoverOk(n); try { localStorage.setItem("sp-cover-ok", JSON.stringify(n)); } catch { /* private mode */ } };
  const [portal, setPortal] = useState(false);
  const [sharing, setSharing] = useState(false);
  /** Why the share window is open: first send, opened again, new photos — picks the WhatsApp message. */
  const [shareWhy, setShareWhy] = useState<"send" | "reopen" | "clear" | "new">("send");
  const [link, setLink] = useState<{ url: string } | null | undefined>(undefined);
  /** It did not load whether there is a link: not the same as no link. */
  const [linkUnknown, setLinkUnknown] = useState(false);
  const askedLink = useRef(0);
  const [menu, setMenu] = useState<"copy" | "more" | null>(null);
  const [busy, setBusy] = useState(false);
  /** Asking for a new last day (undefined = cancelled, null = no limit) */
  const [askDay, setAskDay] = useState<{ done: (day: string | null | undefined) => void } | null>(null);
  /** How many new photos the client was just told about (for the WhatsApp message) */
  const [newCount, setNewCount] = useState(0);
  /** Find by the photo's number (the client sees the same one) or by file name. */
  const [q, setQ] = useState("");
  const lastReady = useRef(0);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (g) lastReady.current = g.counts.ready; }, [g?.photos]);

  // Photos uploaded to the program's Drive folder that are not here yet (a reloaded tab, an upload continued
  // later, another device): bring them in when the page opens, and every 20 s while this program is uploading.
  // Photos deleted on Drive leave the selection too (Drive is the truth).
  const sync = useCallback(async () => {
    const r = await syncUploadsInfo(id);
    if (r.added || r.removed) load();
    if (r.removed) notify(`${r.removed} photo${r.removed > 1 ? "s" : ""} deleted on Google Drive ${r.removed > 1 ? "were" : "was"} taken out${r.chosen ? ` — the client had chosen ${r.chosen} of them` : ""}`, r.chosen ? { error: true } : undefined);
  }, [id, load]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void sync(); }, [sync]);
  const programId = g?.program?.id;
  const [uploading, setUploading] = useState(false);
  // Uploads of a program go under its id; a client-only selection's under its own id
  const uploadKey = programId ?? g?.id;
  useEffect(() => uploadStore.subscribe(list => setUploading(!!uploadKey && list.some(u => u.bookingId === uploadKey && !u.done && !u.error && !u.cancelled))), [uploadKey]);
  useEffect(() => {
    if (!uploading) return;
    const t = setInterval(() => void sync(), 20000);
    return () => { clearInterval(t); void sync(); };
  }, [uploading, sync]);

  // While photos are being got ready: watch the numbers, refresh the photos now and then
  const working = (g?.counts.working ?? 0) > 0;
  /** The numbers did not come the last time(s); the work on the server goes on. */
  const [noProgress, setNoProgress] = useState(false);
  const now = useRef(g);
  useEffect(() => { now.current = g; });
  useEffect(() => {
    if (!working) return;
    let n = 0, t: ReturnType<typeof setTimeout> | undefined, stop: AbortController | null = null, live = true;
    // One question at a time: the next one starts after the answer, so an old number never lands on a newer one.
    const ask = async () => {
      n++; stop = new AbortController();
      const before = now.current, { data: p, status } = await askFor(`${API}/photo-selection/${id}/progress`, readProgress, stop);
      if (!live) return;
      setNoProgress(!p);
      if (status === 404) { void load(); return; }
      // The gallery itself came (or changed) meanwhile: that is newer than these numbers.
      if (p && now.current === before) {
        patchG(x => ({ ...x, counts: { ...x.counts, total: p.total, ready: p.ready, failed: p.failed, working: p.working } }));
        // Ready photos show up every few seconds; a big gallery is reloaded less often
        const every = p.total > 1500 ? 4 : 2;
        if (p.working === 0 || (p.ready > lastReady.current && n % every === 0)) void load();
      }
      t = setTimeout(ask, p ? 3000 : 6000);
    };
    t = setTimeout(ask, 3000);
    return () => { live = false; clearTimeout(t); stop?.abort(); setNoProgress(false); };
  }, [working, id, load, patchG]);

  const albumName = useMemo(() => new Map((g?.albums ?? []).map(a => [a.id, a.name])), [g?.albums]);
  const folders = useMemo(() => foldersOf(g?.photos ?? [], album === "all" ? undefined : album), [g?.photos, album]);
  const folder = folderPick !== null && folders.includes(folderPick) ? folderPick : null;
  const nums = useMemo(() => photoNumbers(g?.photos ?? []), [g?.photos]);
  const shown = useMemo(() => q.trim() ? findPhotos((g?.photos ?? []).filter(p => album === "all" || p.a === album), nums, q) : (g?.photos ?? []).filter(p =>
    (album === "all" || p.a === album) && (folder === null || (p.f ?? "") === folder) &&
    (filter === "all" ? true : filter === "picked" ? isPicked(p.m) : filter === "important" ? p.m === "important" : filter === "rejected" ? p.m === "rejected"
      : filter === "none" ? !p.m : filter === "notes" ? !!p.no : filter === "highlight" ? p.hl : p.st === "failed")), [g?.photos, album, folder, filter, q, nums]);

  /** The last day is over and the client should choose (again): ask for a new one first, or they stay locked out. */
  async function newDay(): Promise<{ day?: string | null } | null> {
    if (!g?.deadline || new Date(g.deadline).getTime() > Date.now()) return {};
    const day = await new Promise<string | null | undefined>(done => setAskDay({ done }));
    setAskDay(null);
    return day === undefined ? null : { day };
  }
  async function giveTime() {
    const d = await newDay();
    if (!d || d.day === undefined) return;
    const r = await apiFetch(`${API}/photo-selection/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ deadline: d.day }) }).catch(() => null);
    if (!r?.ok) { notify("Couldn't save", { error: true }); return; }
    putG(await r.json());
    notify(d.day ? `${g?.client.firstName ?? "The client"} can choose until ${fmtDate(d.day)}` : "No limit now — the client can choose again");
  }
  const act = async (action: "send" | "take" | "reopen" | "close" | "tell-new" | "remind", clear?: boolean, q: "" | "?notify=0" = "", day?: string | null): Promise<Done | null> => {
    setBusy(true);
    try {
      const r = await apiFetch(`${API}/photo-selection/${id}/action${q}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, clear, ...(day !== undefined ? { deadline: day } : {}) }) }).catch(() => null);
      const d = r ? await r.json().catch(() => ({})) : {};
      if (!r?.ok) { notify(Array.isArray(d.message) ? d.message[0] : d.message || (r ? "Couldn't do that" : "No answer came, so we are checking what was changed. Check the internet."), { error: true }); if (!r) void load(); return null; }
      putG(d);
      return d as Done;
    } finally { setBusy(false); }
  };

  /** What to say after an action that emails the client: only "got an email" when it really went out. */
  function told(d: Done, mailed: string, done: string) {
    if (d.mail === "sent") notify(mailed);
    else if (d.mail === "failed") notify("Done, but the email couldn't be sent — share the link yourself", { error: true });
    else notify(done);
  }

  async function send() {
    if (!g) return;
    const d = await newDay();
    if (!d) return;
    if (g.counts.working && !(await askConfirm({ title: "Some photos are still getting ready", message: `${g.counts.working} photos are not ready yet. The client sees them as soon as they are. Send now?`, confirmLabel: "Send now" }))) return;
    // "Ask before emailing a client": send it with the email, or only open it and share the link yourself.
    const q = await askClientMail("the “choose your photos” email", { to: g.client.email ?? null, name: g.client.name, both: "Send and email", only: "Send, no email" });
    if (q === null) return;
    const ok = await act("send", undefined, q, d.day);
    if (ok) { told(ok, `Sent — ${g.client.firstName} got an email. Send it on WhatsApp too:`, "Sent — share it with the client"); openShare("send"); }
  }
  // The direct link (no code) for this selection lives with the handoff state.
  function openShare(why: "send" | "reopen" | "clear" | "new" = "send") {
    setShareWhy(why); setSharing(true); void findLink();
  }
  async function findLink() {
    const mine = ++askedLink.current;
    setLink(undefined); setLinkUnknown(false);
    const { data } = await askFor(`${API}/photo-selection/${id}/handoff`, readLink, new AbortController());
    if (mine !== askedLink.current) return;
    setLinkUnknown(!data); setLink(data ? data.link : undefined);
  }
  async function setShareLink(on: boolean, reset?: boolean) {
    const r = await apiFetch(`${API}/photo-selection/${id}/link`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ on, reset: !!reset }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok) { notify(Array.isArray(d.message) ? d.message[0] : d.message || "Couldn't do that", { error: true }); return false; }
    askedLink.current++; setLinkUnknown(false); setLink(d.link ?? null);
    return true;
  }
  /** Rename a folder here, in the program's other selections and on Drive. */
  async function renameFolder(from: string) {
    const to = (await askText({ title: "Rename folder", message: "The new name shows here, for the client and on Google Drive.", value: from, confirmLabel: "Rename" }))?.trim();
    if (!to || to === from) return;
    setBusy(true);
    const r = await apiFetch(`${API}/photo-selection/${id}/folders/rename`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ from, to }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r?.ok) { notify(Array.isArray(d.message) ? d.message[0] : d.message || "Couldn't rename the folder", { error: true }); return; }
    setFolder(to); await load();
    notify(d.drive === "failed" ? `Renamed to “${to}” here — Google Drive didn't answer, rename it there too` : `Renamed to “${to}”`);
  }
  /** Delete a folder: out of the selection; photos uploaded from a phone/computer also go to Drive's trash. */
  async function deleteFolder(name: string) {
    const r0 = await apiFetch(`${API}/photo-selection/${id}/folders/info?folder=${encodeURIComponent(name)}`).catch(() => null);
    const info: { photos: number; chosen: number; uploaded: number } | null = r0?.ok ? await r0.json().catch(() => null) : null;
    // Without these numbers the question would say "0 photos": better not to ask at all.
    if (!info) { notify("We couldn't check what is in this folder, so nothing was deleted. Try again.", { error: true }); return; }
    const who = g?.client.firstName ?? "The client";
    const ok = await askConfirm({
      title: `Delete “${name}”?`,
      message: [
        `${info.photos} photo${info.photos === 1 ? "" : "s"} leave this selection.`,
        info.uploaded ? "The photos uploaded here also move to Google Drive's trash (you can restore them there for 30 days)." : "The original files stay where they are.",
        info.chosen ? `${who} has chosen ${info.chosen} of them — those choices go too.` : "",
      ].filter(Boolean).join(" "),
      confirmLabel: info.chosen ? `Delete with ${info.chosen} chosen` : "Delete folder", danger: true,
    });
    if (!ok) return;
    setBusy(true);
    const r = await apiFetch(`${API}/photo-selection/${id}/folders/delete`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ folder: name }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r?.ok) { notify(Array.isArray(d.message) ? d.message[0] : d.message || "Couldn't delete the folder", { error: true }); return; }
    setFolder(null); await load();
    notify(`Deleted “${name}” — ${d.removed} photo${d.removed === 1 ? "" : "s"}${d.trashed ? ", moved to Drive's trash" : ""}`);
  }

  async function take() {
    if (!g) return;
    const ok = await askConfirm({
      title: "Start the album?",
      message: g.status === "open" ? "The client has not sent their choice yet. Starting now locks it as it is." : "The client's choice is locked. If they need a change, they can ask you and you can open it again.",
      confirmLabel: "Start album",
    });
    if (ok && (await act("take"))) notify("Locked — the album can start");
  }
  async function reopen() {
    const d = await newDay();
    if (!d) return;
    // When the email question will be asked, it is the "are you sure?" too (it can be cancelled).
    const asks = await clientMailAsks(g?.client.email ?? null);
    if (!asks && !(await askConfirm({ title: "Open it again for the client?", message: "Their choices stay — they can change them and send again.", confirmLabel: "Open again" }))) return;
    const q = await askClientMail("the “you can change your photos again” email. Their choices stay", { to: g?.client.email ?? null, name: g?.client.name, both: "Open again and email", only: "Open again, no email" });
    if (q === null) return;
    const ok = await act("reopen", undefined, q, d.day);
    if (ok) { told(ok, `Open again — ${g?.client.firstName} got an email`, "Open again for the client"); openShare("reopen"); }
  }
  async function clearAll() {
    setMenu(null);
    const d = await newDay();
    if (!d) return;
    if (!(await askConfirm({ title: "Clear every choice and start over?", message: "All marks and notes of the client are removed. This can't be undone.", confirmLabel: "Clear and open", danger: true }))) return;
    const q = await askClientMail("the “please choose your photos again” email", { to: g?.client.email ?? null, name: g?.client.name, both: "Clear and email", only: "Clear, no email" });
    if (q === null) return;
    const ok = await act("reopen", true, q, d.day);
    if (ok) { told(ok, `Cleared — ${g?.client.firstName} got an email to choose again`, "Cleared — the client starts again"); openShare("clear"); }
  }
  async function closeIt() {
    setMenu(null);
    if (!(await askConfirm({ title: "Close this selection?", message: "The client won't see it any more. You can open it again later.", confirmLabel: "Close" }))) return;
    if (await act("close")) notify("Closed");
  }
  async function remove() {
    setMenu(null);
    if (!g || !(await askConfirm({ title: "Delete this photo selection?", message: g.counts.total ? `The ${g.counts.total} photo${g.counts.total === 1 ? "" : "s"} leave this selection and the client's choices are deleted. Your photos on Google Drive are not touched.` : "This selection has no photos yet. It will be removed from your list.", confirmLabel: "Delete", danger: true }))) return;
    const r = await apiFetch(`${API}/photo-selection/${id}`, { method: "DELETE" }).catch(() => null);
    if (!r?.ok) { notify("Couldn't delete", { error: true }); return; }
    notify("Deleted"); router.push("/photo-selection");
  }

  async function patchPhotos(ids: string[], body: { highlight?: boolean; albumId?: string; folder?: string }) {
    const r = await apiFetch(`${API}/photo-selection/${id}/photos`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids, ...body }) }).catch(() => null);
    if (!r?.ok) { notify("Couldn't save", { error: true }); return; }
    patchG(x => ({ ...x, photos: x.photos.map(p => (ids.includes(p.id) ? { ...p, ...(body.highlight !== undefined ? { hl: body.highlight } : {}), ...(body.albumId ? { a: body.albumId } : {}), ...(body.folder !== undefined ? { f: body.folder || null } : {}) } : p)) }));
    if (body.albumId) load();
  }
  /** The photo the client sees on the welcome screen (null = the first highlight, else the first photo). */
  async function setCover(photoId: string | null) {
    const r = await apiFetch(`${API}/photo-selection/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ coverPhotoId: photoId }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok) { notify(Array.isArray(d.message) ? d.message[0] : d.message || "Couldn't save", { error: true }); return false; }
    putG(d);
    notify(photoId ? "This is the cover photo now — the client sees it first" : "Cover photo removed — the first highlight is used");
    return true;
  }
  async function removePhotos(ids: string[]) {
    const chosen = (g?.photos ?? []).filter(p => ids.includes(p.id) && isPicked(p.m)).length;
    if (!(await askConfirm({ title: `Remove ${ids.length} photo${ids.length > 1 ? "s" : ""}?`, message: `${ids.length > 1 ? "They leave" : "It leaves"} this selection only — your photos on Google Drive are not touched.${chosen ? ` ${g?.client.firstName ?? "The client"} has chosen ${ids.length === 1 ? "it" : `${chosen} of them`} — ${chosen === 1 ? "that choice goes" : "those choices go"} too.` : ""}`, confirmLabel: chosen ? `Remove with ${chosen} chosen` : "Remove", danger: true }))) return;
    const r = await apiFetch(`${API}/photo-selection/${id}/photos/remove`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids }) }).catch(() => null);
    if (!r?.ok) { notify("Couldn't remove", { error: true }); return; }
    setSel(new Set()); setView(null); notify("Removed"); load();
  }
  async function retry() {
    const r = await apiFetch(`${API}/photo-selection/${id}/retry`, { method: "POST" }).catch(() => null);
    if (!r?.ok) { notify("Couldn't do that. Try again.", { error: true }); return; }
    notify("Trying again"); load();
  }

  async function copy(which: "picked" | "important") {
    setMenu(null);
    if (!g) return;
    const text = namesList(g.photos.filter(p => album === "all" || p.a === album), g.albums, which);
    if (!text) { notify(which === "important" ? "No photo is marked most important" : "The client has not chosen any photo yet", { error: true }); return; }
    try { await navigator.clipboard.writeText(text); notify("File names copied"); } catch { notify("Couldn't copy", { error: true }); }
  }
  function csv() {
    setMenu(null);
    if (!g) return;
    const blob = new Blob(["﻿" + namesCsv(g.photos, g.albums)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = `${g.title.replace(/[^\w\- ]+/g, "").trim() || "selection"}.csv`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  if (missing) return (
    <div className="max-w-md mx-auto text-center py-20">
      <p className="text-[17px] font-bold text-[#17151F]">This photo selection is not here</p>
      <Link href="/photo-selection" className="mt-4 inline-flex h-10 px-4 rounded-full bg-[#7D5CEF] text-white text-sm font-semibold items-center">Back to photo selection</Link>
    </div>
  );
  if (!g && failed) return (
    <div className="max-w-md mx-auto text-center py-20">
      <p className="text-[17px] font-bold text-[#17151F]">This selection did not load</p>
      <p className="mt-1.5 text-[14px] text-[#6B6680]">Check your internet, then try again.</p>
      <button type="button" onClick={rec.retry} className="mt-4 h-10 px-5 rounded-full bg-[#7D5CEF] text-white text-sm font-semibold">Try again</button>
    </div>
  );
  if (!g) return (
    <div>
      <div className="sp-skel h-10 w-64 rounded-full mb-6" />
      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">{Array.from({ length: 15 }).map((_, i) => <div key={i} className="sp-skel aspect-square rounded-[12px]" />)}</div>
    </div>
  );

  const left = g.status === "open" || g.status === "submitted" ? timeLeft(g.deadline) : null;
  const steps = [
    { label: "Add photos", done: g.counts.total > 0 },
    { label: "Albums & limits", done: g.albums.length > 0 && g.albums.some(a => a.maxPicks !== null || a.minPicks !== null) },
    { label: "Photos ready", done: g.counts.ready > 0 && g.counts.working === 0 },
    { label: "Send to client", done: g.status !== "preparing" },
  ];
  const vp = view !== null ? shown[view] : null;
  // The cover the client sees first: the chosen one, else the first highlight, else the first photo.
  const readyPhotos = g.photos.filter(p => p.t);
  const coverPhoto = readyPhotos.find(p => p.id === g.coverPhotoId) ?? readyPhotos.find(p => p.hl) ?? readyPhotos[0];
  // The cover as the client sees it now: uploaded from the studio's device, chosen, else the first highlight, else the first photo.
  const coverThumb = g.coverImage?.sm ?? (coverPhoto ? thumbOf(coverPhoto) : "");
  const coverNow = g.coverImage?.url ?? (coverPhoto ? viewOf(coverPhoto) : "");
  /** Every ticked photo is a highlight: the button takes it off again */
  const allStar = sel.size > 0 && g.photos.every(p => !sel.has(p.id) || p.hl);
  const tick = (pid: string) => setSel(s => { const n = new Set(s); if (n.has(pid)) n.delete(pid); else n.add(pid); return n; });

  // One main button for where the selection is now (Faisal 5-DEC-2026: fewer buttons, the right one in front).
  const primary = g.status === "preparing" || g.status === "closed"
    ? <button type="button" onClick={send} disabled={busy || !g.counts.ready} className="h-10 px-4 rounded-full bg-[#7D5CEF] text-white text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-45">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}Send to client</button>
    : g.status === "open"
      ? <button type="button" onClick={() => openShare()} className="h-10 px-4 rounded-full bg-[#7D5CEF] text-white text-sm font-semibold inline-flex items-center gap-1.5"><Link2 className="w-4 h-4" />Share link</button>
      : g.status === "taken"
        ? <button type="button" onClick={reopen} disabled={busy} className="h-10 px-4 rounded-full bg-[#17151F] text-white text-sm font-semibold inline-flex items-center gap-1.5"><RotateCcw className="w-4 h-4" />Open again</button>
        : <button type="button" onClick={take} disabled={busy} className="h-10 px-4 rounded-full bg-[#1F8A5B] text-white text-sm font-semibold inline-flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4" />Start album</button>;
  const item = (icon: React.ReactNode, label: string, onClick: () => void, hint?: string, danger?: boolean, disabled?: boolean) => (
    <button type="button" disabled={disabled} onClick={() => { setMenu(null); onClick(); }}
      className={cn("w-full px-3 py-2 rounded-[12px] text-left flex items-center gap-3 disabled:opacity-40", danger ? "text-[#C2304F] hover:bg-[#FDECEF]" : "text-[#17151F] hover:bg-[#F5F3FA]")}>
      <span className={cn("w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 overflow-hidden", danger ? "bg-[#FDECEF]" : "bg-[#F1EFF6] text-[#4A4658]")}>{icon}</span>
      <span className="min-w-0">
        <span className="block text-[14px] font-medium leading-tight">{label}</span>
        {hint && <span className="block text-[12px] text-[#6B6680] leading-snug mt-0.5">{hint}</span>}
      </span>
    </button>
  );

  return (
    <div className="pb-24">
      {failed && <NotFresh className="mb-4" what="This photo selection could not be refreshed. What you see is from before, so new choices may be missing." onRetry={rec.retry} busy={rec.busy} />}
      {/* Header */}
      <div className="flex flex-col xl:flex-row xl:items-center gap-4 mb-5">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <Link href="/photo-selection" aria-label="Back" className="w-10 h-10 rounded-full bg-white flex items-center justify-center text-[#4A4658] hover:bg-[#F5F3FA] flex-shrink-0 shadow-[0_1px_2px_rgba(22,18,40,.06)]"><ArrowLeft className="w-5 h-5" /></Link>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-[21px] sm:text-[24px] font-extrabold tracking-[-0.02em] text-[#17151F] leading-tight truncate">{g.title}</h1>
              <span className={cn("h-7 px-2.5 rounded-full text-[12px] font-bold inline-flex items-center whitespace-nowrap", STATUS_STYLE[g.status])}>{STATUS_LABEL[g.status]}</span>
            </div>
            <p className="text-[13px] text-[#6B6680] truncate">
              <Link href={`/clients/${g.client.id}`} className="hover:text-[#5B3FD0]">{g.client.name}</Link> · {g.program ? <Link href={`/programs?view=${g.program.id}`} className="hover:text-[#5B3FD0]">{g.program.number} {g.program.name !== g.program.number ? `· ${g.program.name}` : ""}</Link> : <span>Client only</span>}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button type="button" onClick={() => setPreviewing(true)} disabled={!g.counts.ready} className="h-10 px-4 rounded-full bg-white text-[#17151F] text-sm font-semibold inline-flex items-center gap-1.5 hover:bg-[#F5F3FA] shadow-[0_1px_2px_rgba(22,18,40,.06)] disabled:opacity-45"><Eye className="w-4 h-4" />Client preview</button>
          <button type="button" onClick={() => { setPicked(undefined); setAdding(true); }} title="From this phone or computer, or the program's Drive"
            className="h-10 px-4 rounded-full bg-white text-[#17151F] text-sm font-semibold inline-flex items-center gap-1.5 hover:bg-[#F5F3FA] shadow-[0_1px_2px_rgba(22,18,40,.06)]"><ImagePlus className="w-4 h-4" />Add photos</button>
          <div className="relative">
            <button type="button" onClick={() => setMenu(m => (m === "more" ? null : "more"))} aria-haspopup="menu" aria-expanded={menu === "more"} title="Photos, cover, settings, sharing"
              className={cn("h-10 pl-3.5 pr-3 rounded-full text-sm font-semibold inline-flex items-center gap-1.5 shadow-[0_1px_2px_rgba(22,18,40,.06)] transition-colors", menu === "more" ? "bg-[#17151F] text-white" : "bg-white text-[#17151F] hover:bg-[#F5F3FA]")}>
              <Settings2 className="w-4 h-4" />Manage<ChevronDown className={cn("w-4 h-4 transition-transform duration-200", menu === "more" && "rotate-180")} />
            </button>
            {menu === "more" && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setMenu(null)} />
                <div role="menu" className="fixed inset-x-3 bottom-24 z-50 max-h-[70dvh] overflow-y-auto sm:absolute sm:inset-x-auto sm:bottom-auto sm:right-0 sm:top-[calc(100%+6px)] sm:z-40 sm:w-[290px] sm:max-h-none bg-white rounded-[18px] p-1.5 shadow-[0_16px_48px_rgba(22,18,40,.20)] border border-[#EEEBF4] sp-pop-in">
                  {item(coverThumb
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={coverThumb} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                    : <ImageIcon className="w-4 h-4" />, "Cover photo", () => setChoosingCover(true), "The first photo the client sees", false, !g.counts.ready)}
                  {item(<Settings2 className="w-4 h-4" />, "Settings", () => setSettings(true), "Albums, limits, last day, watermark")}
                  {g.status !== "open" && item(<Link2 className="w-4 h-4" />, "Share link", () => openShare(), "Direct link, WhatsApp, client portal")}
                  {(g.status === "open" || g.status === "submitted") && <div className="my-1 h-px bg-[#EEEBF4]" />}
                  {g.status === "open" && item(<CheckCircle2 className="w-4 h-4" />, "Start album now", take, "The client hasn't sent yet — this locks their choice")}
                  {g.status === "submitted" && item(<RotateCcw className="w-4 h-4" />, "Open again for the client", reopen, "They can change their photos and send again")}
                  <div className="my-1 h-px bg-[#EEEBF4]" />
                  {g.status !== "preparing" && item(<RefreshCw className="w-4 h-4" />, "Clear choices & start over", clearAll)}
                  {g.status !== "closed" && g.status !== "preparing" && item(<XCircle className="w-4 h-4" />, "Close for the client", closeIt)}
                  {item(<Trash2 className="w-4 h-4" />, "Delete selection", remove, undefined, true)}
                </div>
              </>
            )}
          </div>
          {primary}
        </div>
      </div>

      {/* Steps (until it is sent) */}
      {g.status === "preparing" && (
        <ol className={cn("bg-white rounded-[20px] p-2 mb-4 grid grid-cols-2 sm:grid-cols-4 gap-1", CARD_SHADOW)}>
          {steps.map((s, i) => (
            <li key={s.label} className={cn("flex items-center gap-2.5 px-3 py-2.5 rounded-[14px] transition-colors", s.done ? "bg-[#E2F4EA]/60" : i === steps.findIndex(x => !x.done) ? "bg-[#EEE8FD]" : "")}>
              <span className={cn("w-7 h-7 rounded-full flex items-center justify-center text-[13px] font-bold flex-shrink-0 transition-colors", s.done ? "bg-[#1F8A5B] text-white" : "bg-white text-[#5B3FD0] ring-1 ring-[#E4DEF8]")}>
                {s.done ? <Check className="w-4 h-4" strokeWidth={3} /> : i + 1}
              </span>
              <span className={cn("text-[13px] font-semibold", s.done ? "text-[#1F8A5B]" : "text-[#17151F]")}>{s.label}</span>
            </li>
          ))}
        </ol>
      )}

      {/* Client messages */}
      <EmailProblemNote email={g.client.email} className="mb-4" />
      {g.reopenRequestedAt && (
        <div className="mb-4 rounded-[18px] bg-[#FDECEF] p-4 flex items-center gap-3 sp-fade-in">
          <Sparkles className="w-5 h-5 text-[#C2304F] flex-shrink-0" />
          <p className="flex-1 text-[14px] text-[#6E1C2D]"><b>{g.client.firstName} wants to change the photos.</b>{g.reopenReason ? ` “${g.reopenReason}”` : ""}</p>
          <button type="button" onClick={reopen} className="h-10 px-4 rounded-full bg-[#C2304F] text-white text-[13px] font-semibold flex-shrink-0">Open again</button>
        </div>
      )}
      {g.status === "submitted" && (
        <div className="mb-4 rounded-[18px] bg-[#E2F4EA] p-4 flex items-start gap-3 sp-fade-in">
          <CheckCircle2 className="w-5 h-5 text-[#1F8A5B] flex-shrink-0 mt-0.5" />
          <div className="flex-1 text-[14px] text-[#14532D]">
            <p><b>{g.client.firstName} sent {g.counts.picked} photo{g.counts.picked === 1 ? "" : "s"}</b> on {fmt(g.submittedAt)}{g.counts.important ? ` · ${g.counts.important} most important` : ""}.{g.changedAfterSubmitAt ? " They changed something after sending." : ""}</p>
            {g.clientNote && <p className="mt-1 text-[#1F5132]">“{g.clientNote}”</p>}
          </div>
        </div>
      )}
      {g.status !== "submitted" && g.clientNote && (
        <div className="mb-4 rounded-[18px] bg-white p-4 flex items-start gap-3"><MessageSquareText className="w-5 h-5 text-[#5B3FD0] flex-shrink-0 mt-0.5" /><p className="text-[14px] text-[#17151F]">“{g.clientNote}”</p></div>
      )}

      {/* Photos are in, but no cover chosen yet: show which one the client will see first, and offer to choose */}
      {g.counts.ready > 0 && g.counts.working === 0 && !g.coverPhotoId && !g.coverImage && g.status !== "taken" && g.status !== "closed" && !coverOk.includes(g.id) && coverThumb && (
        <div className="mb-4 rounded-[20px] bg-white p-3 pr-4 flex items-center gap-3.5 flex-wrap sm:flex-nowrap sp-pop-in shadow-[0_1px_2px_rgba(22,18,40,.05),0_8px_24px_-14px_rgba(91,63,208,.25)] ring-1 ring-[#E4DEF8]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={coverThumb} alt="" referrerPolicy="no-referrer" className="w-16 h-16 rounded-[14px] object-cover flex-shrink-0 ring-1 ring-black/5" />
          <div className="min-w-0 flex-1">
            <p className="text-[14.5px] font-semibold text-[#17151F]">Choose the cover photo</p>
            <p className="text-[12.5px] leading-snug text-[#6B6680]">{g.client.firstName} sees it big when the link opens. Until you choose, this one is used{coverPhoto?.hl ? " (your first highlight)" : " (the first photo)"}.</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0 w-full sm:w-auto">
            <button type="button" onClick={() => keepCover(g.id)} className="h-10 px-4 rounded-full bg-[#F5F3FA] text-[#17151F] text-[13px] font-semibold hover:bg-[#EEEBF4] flex-1 sm:flex-none">Keep this</button>
            <button type="button" onClick={() => setChoosingCover(true)} className="h-10 px-4 rounded-full bg-[#7D5CEF] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#6C4BE0] flex-1 sm:flex-none"><ImageIcon className="w-4 h-4" />Choose cover</button>
          </div>
        </div>
      )}

      {/* Photos added after the client last saw it: tell them (an email; the new ones show "New" for them) */}
      {(g.status === "open" || g.status === "submitted") && (g.newPhotos ?? 0) > 0 && (
        <div className="mb-4 rounded-[18px] bg-[#EEE8FD] p-4 flex items-center gap-3 flex-wrap sp-fade-in">
          <span className="w-9 h-9 rounded-full bg-white text-[#5B3FD0] flex items-center justify-center flex-shrink-0"><ImagePlus className="w-4 h-4" /></span>
          <div className="min-w-0 flex-1 text-[14px] text-[#2A1F5C]">
            <p className="font-semibold">{g.newPhotos} new photo{g.newPhotos === 1 ? "" : "s"} since {g.client.firstName} last saw it</p>
            <p className="text-[12.5px] text-[#4A3F7A]">{g.client.firstName} sees them on the same link. Tell them, and the new ones are marked “New”{g.status === "submitted" ? " — their earlier choices stay" : ""}.</p>
          </div>
          <button type="button" disabled={busy} onClick={async () => { const d = await newDay(); if (!d) return; const q = await askClientMail("an email about the new photos", { to: g.client.email ?? null, name: g.client.name, both: "Mark new and email", only: "Mark new only" }); if (q === null) return; const n = g.newPhotos ?? 0; const ok = await act("tell-new", undefined, q, d.day); if (ok) { setNewCount(n); told(ok, `${g.client.firstName} got an email about the new photos`, "Marked as new — send it on WhatsApp"); openShare("new"); } }}
            className="h-10 px-4 rounded-full bg-[#5B3FD0] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 flex-shrink-0 disabled:opacity-60"><Send className="w-3.5 h-3.5" />Tell {g.client.firstName}</button>
        </div>
      )}

      {/* The last day is over: the client can't choose any more until they get more time */}
      {g.status === "open" && left?.over && (
        <div className="mb-4 rounded-[18px] bg-[#FDECEF] p-4 flex items-center gap-3 flex-wrap sp-fade-in">
          <CalendarClock className="w-5 h-5 text-[#C2304F] flex-shrink-0" />
          <p className="min-w-[200px] flex-1 text-[14px] text-[#6E1C2D]"><b>The last day was {fmtDate(g.deadline)}.</b> {g.client.firstName} can&apos;t choose any more.</p>
          <button type="button" onClick={giveTime} className="h-10 px-4 rounded-full bg-[#C2304F] text-white text-[13px] font-semibold flex-shrink-0">Give more time</button>
        </div>
      )}

      {/* What the client has done so far — also before they send */}
      {(g.status === "open" || g.status === "submitted") && g.activity && (
        <div className={cn("mb-4 rounded-[18px] bg-white px-4 py-3 flex items-center gap-3 flex-wrap", CARD_SHADOW)}>
          <span className={cn("w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0", g.activity.opens ? "bg-[#EEE8FD] text-[#5B3FD0]" : "bg-[#F5F3FA] text-[#A29DB3]")}><Eye className="w-4 h-4" /></span>
          <div className="min-w-[200px] flex-1">
            <p className="text-[14px] font-semibold text-[#17151F]">
              {g.activity.opens
                ? `${g.client.firstName} opened it ${g.activity.opens} time${g.activity.opens === 1 ? "" : "s"} · last ${timeAgo(g.activity.lastOpenAt)}`
                : `${g.client.firstName} has not opened it yet`}
            </p>
            <p className="text-[12.5px] text-[#6B6680]">
              {g.counts.picked
                ? `${g.counts.picked} of ${g.counts.ready} chosen so far${g.activity.lastPickAt ? ` · last choice ${timeAgo(g.activity.lastPickAt)}` : ""}${g.status === "open" ? " · not sent yet" : ""}`
                : g.activity.opens ? "Nothing chosen yet" : "You see here when they open the link and how many they have chosen."}
            </p>
          </div>
          {g.status === "open" && g.client.email && !left?.over && (
            <button type="button" disabled={busy} title={g.remindedAt ? `Last reminder: ${fmt(g.remindedAt)}` : `Email ${g.client.firstName} a reminder to finish choosing`}
              onClick={async () => { if (await askConfirm({ title: `Send ${g.client.firstName} a reminder?`, message: `An email goes to ${g.client.email} with how many photos they have chosen${g.deadline ? " and the last day" : ""}.`, confirmLabel: "Send reminder" }) && await act("remind")) notify(`Reminder sent to ${g.client.firstName}`); }}
              className="h-9 px-3.5 rounded-full bg-[#F5F3FA] hover:bg-[#EEEBF4] text-[13px] font-semibold text-[#4A4658] inline-flex items-center gap-1.5 flex-shrink-0 disabled:opacity-60"><BellRing className="w-3.5 h-3.5" />Remind</button>
          )}
          <button type="button" onClick={() => void load()} disabled={rec.busy} className="h-9 px-3.5 rounded-full bg-[#F5F3FA] hover:bg-[#EEEBF4] text-[13px] font-semibold text-[#4A4658] inline-flex items-center gap-1.5 flex-shrink-0 disabled:opacity-60"><RefreshCw className={cn("w-3.5 h-3.5", rec.busy && "animate-spin")} />Refresh</button>
        </div>
      )}

      {g.status !== "preparing" && <HandoffPanel g={g} onChanged={load} />}

      {/* Getting photos ready */}
      {(working || g.counts.failed > 0) && (
        <div className={cn("bg-white rounded-[18px] p-4 mb-4", CARD_SHADOW)}>
          {g.counts.working > 0 && (
            <div>
              <div className="flex items-center justify-between text-[13px] mb-1.5">
                <span className="font-semibold text-[#17151F] inline-flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" />Getting photos ready {g.counts.ready} / {g.counts.total}</span>
                <span className={noProgress ? "font-semibold text-[#8A5A00]" : "text-[#6B6680]"} role={noProgress ? "alert" : undefined}>{noProgress ? "The newest numbers did not come. Trying again…" : "You can leave — it goes on by itself"}</span>
              </div>
              <div className="h-2 rounded-full bg-[#F5F3FA] overflow-hidden"><div className="h-full bg-[#1F8A5B] transition-[width] duration-700" style={{ width: `${g.counts.total ? (g.counts.ready / g.counts.total) * 100 : 0}%` }} /></div>
            </div>
          )}
          {g.counts.failed > 0 && (
            <div className="flex items-center gap-3 mt-3 text-[13px]">
              <TriangleAlert className="w-4 h-4 text-[#C2304F]" />
              <span className="flex-1 text-[#6E1C2D]">{g.counts.failed} photo{g.counts.failed > 1 ? "s" : ""} can&apos;t be shown.</span>
              <button type="button" onClick={() => { setFilter("problems"); setAlbum("all"); }} className="h-8 px-3 rounded-full bg-[#F5F3FA] text-[12.5px] font-semibold text-[#4A4658]">Show</button>
              <button type="button" onClick={retry} className="h-8 px-3 rounded-full bg-[#17151F] text-white text-[12.5px] font-semibold">Try again</button>
            </div>
          )}
        </div>
      )}

      {/* Albums */}
      <div className="flex gap-2 overflow-x-auto -mx-1 px-1 pb-2 mb-2 [scrollbar-width:none]" role="tablist" aria-label="Albums">
        <button type="button" role="tab" aria-selected={album === "all"} onClick={() => setAlbum("all")}
          className={cn("flex-shrink-0 rounded-[16px] px-4 py-2.5 text-left transition-all", album === "all" ? "bg-[#17151F] text-white" : "bg-white text-[#17151F] hover:bg-[#F5F3FA]")}>
          <span className="block text-[13px] font-bold">All photos</span>
          <span className={cn("block text-[12px]", album === "all" ? "text-white/70" : "text-[#6B6680]")}>{g.counts.total} · {g.counts.picked} chosen</span>
        </button>
        {g.albums.map(a => {
          const p = albumProgress(a, a.picked);
          const on = album === a.id;
          return (
            <button key={a.id} type="button" role="tab" aria-selected={on} onClick={() => setAlbum(a.id)}
              className={cn("flex-shrink-0 min-w-[150px] rounded-[16px] px-4 py-2.5 text-left transition-all", on ? "bg-[#17151F] text-white" : "bg-white text-[#17151F] hover:bg-[#F5F3FA]")}>
              <span className="flex items-center justify-between gap-3">
                <span className="text-[13px] font-bold truncate">{a.name}</span>
                <span className={cn("text-[12px] font-bold tabular-nums", p.over ? "text-[#E2566F]" : p.okRange ? (on ? "text-[#7BE0A8]" : "text-[#1F8A5B]") : on ? "text-white/70" : "text-[#6B6680]")}>{p.text}</span>
              </span>
              <span className={cn("block h-1 rounded-full mt-2 overflow-hidden", on ? "bg-white/15" : "bg-[#F5F3FA]")}>
                <span className={cn("block h-full rounded-full transition-[width] duration-700", p.over ? "bg-[#E2566F]" : p.okRange ? "bg-[#1F8A5B]" : "bg-[#7D5CEF]")} style={{ width: `${p.pct}%` }} />
              </span>
              <span className={cn("block text-[12px] mt-1", on ? "text-white/60" : "text-[#A29DB3]")}>{a.total ?? 0} photos</span>
            </button>
          );
        })}
      </div>

      {/* Folders inside the album */}
      {folders.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto -mx-1 px-1 pb-2 mb-1 [scrollbar-width:none]" role="tablist" aria-label="Folders">
          {[null, ...folders].map(f => {
            const n = g.photos.filter(p => (album === "all" || p.a === album) && (f === null || (p.f ?? "") === f));
            const on = folder === f;
            return (
              <button key={f ?? "*"} type="button" role="tab" aria-selected={on} onClick={() => setFolder(f)}
                className={cn("h-9 px-3.5 rounded-full text-[13px] font-semibold whitespace-nowrap inline-flex items-center gap-1.5 transition-colors",
                  on ? "bg-[#17151F] text-white" : "bg-white text-[#4A4658] hover:bg-[#F5F3FA]")}>
                {f !== null && <FolderOpen className="w-3.5 h-3.5" />}{f === null ? "All folders" : f || "Other photos"}
                <span className={cn("text-[12px] tabular-nums", on ? "text-white/70" : "text-[#A29DB3]")}>{n.filter(p => isPicked(p.m)).length}/{n.length}</span>
              </button>
            );
          })}
          {folder && (
            <span className="inline-flex items-center gap-1 flex-shrink-0">
              <button type="button" disabled={busy} onClick={() => renameFolder(folder)} aria-label={`Rename folder ${folder}`} title="Rename folder"
                className="h-9 w-9 rounded-full bg-white text-[#4A4658] hover:bg-[#F5F3FA] inline-flex items-center justify-center disabled:opacity-50"><Pencil className="w-3.5 h-3.5" /></button>
              <button type="button" disabled={busy} onClick={() => deleteFolder(folder)} aria-label={`Delete folder ${folder}`} title="Delete folder"
                className="h-9 w-9 rounded-full bg-white text-[#C2304F] hover:bg-[#FDEDF1] inline-flex items-center justify-center disabled:opacity-50"><Trash2 className="w-3.5 h-3.5" /></button>
            </span>
          )}
        </div>
      )}

      {/* Toolbar */}
      {/* Phone: the filters scroll on their own line, the tools sit under them. Computer: one line. */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2 mb-3">
        <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none] -mx-1 px-1 sm:mx-0 sm:px-0 w-full sm:w-auto sm:flex-1 min-w-0">
          {FILTERS.filter(f => f.id !== "problems" || g.counts.failed > 0).map(f => (
            <button key={f.id} type="button" onClick={() => setFilter(f.id)}
              className={cn("h-8 px-3 rounded-full text-[12.5px] font-semibold whitespace-nowrap flex-shrink-0 transition-colors", filter === f.id ? "bg-[#7D5CEF] text-white" : "bg-white text-[#4A4658] hover:bg-[#F5F3FA]")}>{f.label}</button>
          ))}
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0 w-full sm:w-auto">
          <label className="h-9 pl-2.5 pr-2 rounded-full bg-white flex items-center gap-1.5 w-[120px] sm:w-[150px] focus-within:ring-2 focus-within:ring-[#7D5CEF] flex-shrink min-w-0" title="Find by photo number (the client sees the same number) or file name">
            <Search className="w-3.5 h-3.5 text-[#8A8599] flex-shrink-0" />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="# or file name" aria-label="Find a photo by number or file name"
              onKeyDown={e => { if (e.key === "Enter" && shown[0]?.t) setView(0); if (e.key === "Escape") setQ(""); }}
              className="flex-1 min-w-0 bg-transparent outline-none text-[13px] text-[#17151F] placeholder:text-[#A29DB3]" />
            {q && <button type="button" onClick={() => setQ("")} aria-label="Clear" className="w-5 h-5 rounded-full bg-[#F5F3FA] flex items-center justify-center text-[#6B6680] flex-shrink-0"><X className="w-3 h-3" /></button>}
          </label>
          <div className="inline-flex p-1 rounded-full bg-white" role="radiogroup" aria-label="Photo size">
            {(["s", "m", "l"] as const).map(s => (
              <button key={s} type="button" role="radio" aria-checked={size === s} onClick={() => setSize(s)}
                className={cn("w-8 h-7 rounded-full text-[12px] font-bold uppercase", size === s ? "bg-[#17151F] text-white" : "text-[#6B6680]")}>{s}</button>
            ))}
          </div>
          <button type="button" onClick={() => { setSelecting(v => !v); setSel(new Set()); }}
            className={cn("h-9 px-3.5 rounded-full text-[13px] font-semibold", selecting ? "bg-[#17151F] text-white" : "bg-white text-[#4A4658] hover:bg-[#F5F3FA]")}>{selecting ? "Done" : "Select"}</button>
          <div className="relative ml-auto sm:ml-0">
            <button type="button" onClick={() => setMenu(m => (m === "copy" ? null : "copy"))} aria-expanded={menu === "copy"}
              className="h-9 px-3 sm:px-3.5 rounded-full bg-white text-[#4A4658] text-[13px] font-semibold whitespace-nowrap inline-flex items-center gap-1.5 hover:bg-[#F5F3FA]"><ClipboardCopy className="w-4 h-4 hidden sm:block" />Get list<ChevronDown className="w-3.5 h-3.5" /></button>
            {menu === "copy" && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setMenu(null)} />
                <div className="absolute right-0 top-[calc(100%+6px)] z-40 w-72 bg-white rounded-[16px] p-1.5 shadow-[0_12px_40px_rgba(22,18,40,.18)] border border-[#EEEBF4] sp-pop-in">
                  <button type="button" onClick={() => copy("picked")} className="w-full px-3 py-2.5 rounded-[10px] text-left hover:bg-[#F5F3FA] flex gap-2.5"><Copy className="w-4 h-4 mt-0.5 text-[#5B3FD0]" /><span><span className="block text-[14px] font-semibold text-[#17151F]">Copy chosen file names</span><span className="block text-[12px] text-[#6B6680]">{album === "all" ? "By album" : albumName.get(album)} — paste in Lightroom or a note</span></span></button>
                  <button type="button" onClick={() => copy("important")} className="w-full px-3 py-2.5 rounded-[10px] text-left hover:bg-[#F5F3FA] flex gap-2.5"><Heart className="w-4 h-4 mt-0.5 text-[#C2304F]" /><span><span className="block text-[14px] font-semibold text-[#17151F]">Copy “most important” only</span></span></button>
                  <button type="button" onClick={csv} className="w-full px-3 py-2.5 rounded-[10px] text-left hover:bg-[#F5F3FA] flex gap-2.5"><Download className="w-4 h-4 mt-0.5 text-[#1F8A5B]" /><span><span className="block text-[14px] font-semibold text-[#17151F]">Download list (Excel)</span><span className="block text-[12px] text-[#6B6680]">Album, folder, file, mark and note</span></span></button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Grid */}
      {g.photos.length === 0 ? (
        <div className={cn("bg-white rounded-[22px] p-10 text-center", CARD_SHADOW)}>
          <span className="w-16 h-16 mx-auto rounded-[20px] bg-[#FDECEF] text-[#C2304F] flex items-center justify-center"><Images className="w-7 h-7" /></span>
          <p className="text-[17px] font-bold text-[#17151F] mt-4">Add the photos</p>
          <p className="text-[14px] text-[#6B6680] mt-1 max-w-md mx-auto">{g.program ? <>From the program&apos;s raw files or delivery on Google Drive, or from your phone or computer.</> : <>From your phone or computer — they are saved on your Google Drive.</>} Folders like Holud, Wedding and Reception all go into one album.</p>
          <button type="button" onClick={() => setAdding(true)} className="mt-5 h-11 px-5 rounded-full bg-[#7D5CEF] text-white text-sm font-semibold inline-flex items-center gap-1.5"><ImagePlus className="w-4 h-4" />Add photos</button>
        </div>
      ) : shown.length === 0 ? (
        <p className="text-center text-sm text-[#6B6680] py-12">{q.trim() ? `No photo matches “${q.trim()}”.` : "No photo here."}</p>
      ) : (
        <div className={cn("grid gap-1.5 sm:gap-2", SIZES[size])}>
          {shown.map((p, i) => {
            const on = sel.has(p.id);
            return (
              <div key={p.id} className={cn("relative aspect-square rounded-[12px] overflow-hidden bg-[#EEEBF4] group [content-visibility:auto] [contain-intrinsic-size:160px]",
                  on && "ring-[3px] ring-[#7D5CEF] ring-offset-2", p.m === "rejected" && !selecting && "opacity-60")}>
              {/* Tap = open the photo; in Select mode (or while some are ticked) tap = tick. */}
              <button type="button"
                onClick={() => { if (selecting || sel.size) tick(p.id); else if (p.t) setView(i); }}
                className="absolute inset-0 w-full h-full focus:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-[#7D5CEF]/60"
                aria-label={selecting || sel.size ? `Tick ${p.n}` : `Open ${p.n}`}>
                {p.t ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={thumbOf(p)} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]" />
                ) : (
                  <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-[#A29DB3] p-2 text-center">
                    {p.st === "failed" ? <TriangleAlert className="w-5 h-5 text-[#C2304F]" /> : <Loader2 className="w-5 h-5 animate-spin" />}
                    <span className="text-[11.5px] leading-tight line-clamp-2">{p.st === "failed" ? p.err || "Can't be shown" : p.n}</span>
                  </span>
                )}
                <span className="absolute left-1.5 top-1.5 flex gap-1"><MarkBadge m={p.m} />{p.no && <span className="w-6 h-6 rounded-full bg-white/95 text-[#5B3FD0] flex items-center justify-center shadow" title={p.no}><StickyNote className="w-3.5 h-3.5" /></span>}</span>
                <span className="absolute right-1.5 top-1.5 flex gap-1">
                  {g.coverPhotoId === p.id && <span className="h-6 px-2 rounded-full bg-[#17151F]/85 text-white text-[11px] font-bold inline-flex items-center gap-1 shadow" title="Cover photo — the client sees it first"><ImageIcon className="w-3 h-3" />Cover</span>}
                  {p.hl && <span className="w-6 h-6 rounded-full bg-white/95 text-[#9E3A8C] flex items-center justify-center shadow" title="Highlight"><Star className="w-3.5 h-3.5" fill="currentColor" /></span>}
                </span>

                {nums.get(p.id) && !selecting && <span className="absolute left-1.5 bottom-1.5 h-5 px-1.5 rounded-full bg-black/50 backdrop-blur-sm text-white text-[10.5px] font-bold tabular-nums inline-flex items-center pointer-events-none transition-opacity group-hover:opacity-0">{nums.get(p.id)}</span>}
                {size !== "s" && p.t && <span className="absolute inset-x-0 bottom-0 px-2 pb-1.5 pt-5 bg-gradient-to-t from-black/55 to-transparent text-white text-[11.5px] truncate text-left opacity-0 group-hover:opacity-100 transition-opacity">{nums.get(p.id) ? `#${nums.get(p.id)} · ` : ""}{p.n}</span>}
              </button>
              {/* The tick: always there on touch screens, on hover with a mouse. */}
              <button type="button" onClick={() => { setSelecting(true); tick(p.id); }} aria-pressed={on} aria-label={on ? `Untick ${p.n}` : `Tick ${p.n}`} title={on ? "Untick" : "Tick to choose"}
                className="absolute right-0 bottom-0 w-11 h-11 flex items-end justify-end p-1.5 focus:outline-none">
                <span className={cn("w-6 h-6 rounded-full border-2 flex items-center justify-center transition-opacity", on ? "bg-[#7D5CEF] border-[#7D5CEF] text-white" : "bg-black/20 border-white text-transparent",
                  !on && !selecting && "[@media(hover:hover)]:opacity-0 group-hover:opacity-100")}><Check className="w-3.5 h-3.5" strokeWidth={3} /></span>
              </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Selection bar */}
      {selecting && sel.size > 0 && (
        <div className="fixed inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 bottom-24 lg:bottom-6 z-40 flex items-center gap-1.5 sm:gap-2 p-2 pl-4 rounded-full bg-[#17151F] text-white shadow-[0_18px_40px_-12px_rgba(22,18,40,.6)] sp-pop-in">
          <span className="text-[13px] font-semibold mr-auto sm:mr-1 whitespace-nowrap tabular-nums">{sel.size}<span className="hidden sm:inline"> selected</span></span>
          <button type="button" onClick={() => patchPhotos([...sel], { highlight: !allStar })} aria-label="Highlight" aria-pressed={allStar} title={allStar ? "Take the highlight off" : "The client sees highlights first"} className={cn("h-9 px-3 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5", allStar ? "bg-white text-[#9E3A8C]" : "bg-white/10 hover:bg-white/20")}><Star className="w-4 h-4" fill={allStar ? "currentColor" : "none"} /><span className="hidden sm:inline">Highlight</span></button>
          {g.albums.length > 1 && (
            <select defaultValue="" onChange={e => { if (e.target.value) patchPhotos([...sel], { albumId: e.target.value }); e.target.value = ""; }} aria-label="Move to album"
              className="h-9 px-2 sm:px-3 rounded-full bg-white/10 text-[13px] font-semibold outline-none min-w-0 max-w-[96px] sm:max-w-none">
              <option value="" disabled>Album…</option>
              {g.albums.map(a => <option key={a.id} value={a.id} className="text-[#17151F]">{a.name}</option>)}
            </select>
          )}
          {folders.length > 0 && (
            <select defaultValue="" onChange={e => { if (e.target.value) patchPhotos([...sel], { folder: e.target.value === "-" ? "" : e.target.value }); e.target.value = ""; }} aria-label="Move to folder"
              className="h-9 px-2 sm:px-3 rounded-full bg-white/10 text-[13px] font-semibold outline-none min-w-0 max-w-[96px] sm:max-w-[130px]">
              <option value="" disabled>Folder…</option>
              {folders.filter(Boolean).map(f => <option key={f} value={f} className="text-[#17151F]">{f}</option>)}
              <option value="-" className="text-[#17151F]">No folder</option>
            </select>
          )}
          <button type="button" onClick={() => removePhotos([...sel])} aria-label="Remove" className="h-9 px-3 rounded-full bg-[#C2304F] text-[13px] font-semibold inline-flex items-center gap-1.5"><Trash2 className="w-4 h-4" /><span className="hidden sm:inline">Remove</span></button>
        </div>
      )}

      {/* Viewer */}
      {vp && view !== null && (
        <PhotoViewer count={shown.length} index={view} onIndex={setView} onClose={() => setView(null)}
          src={viewOf(vp)}
          srcAt={i => (shown[i] ? viewOf(shown[i]) : "")} thumbAt={i => (shown[i] ? thumbOf(shown[i]) : "")} zoomAt={i => (shown[i] ? zoomOf(shown[i]) : "")}
          preload={[shown[view + 1], shown[view + 2], shown[view + 3], shown[view - 1]].filter(Boolean).filter(p => p!.t).map(p => viewOf(p!))}
          title={nums.get(vp.id) ? `#${nums.get(vp.id)} · ${vp.n}` : vp.n} sub={[albumName.get(vp.a), vp.f].filter(Boolean).join(" · ")}
          onKey={e => { if (e.key.toLowerCase() === "h") { patchPhotos([vp.id], { highlight: !vp.hl }); return true; } return false; }}
          footer={
            <div className="max-w-2xl mx-auto flex flex-col gap-2">
              {vp.no && <p className="text-[14px] bg-white/10 rounded-[14px] px-3.5 py-2.5"><StickyNote className="w-4 h-4 inline mr-1.5 -mt-0.5" />“{vp.no}”</p>}
              <div className="flex items-center gap-2">
                <span className="flex-1 min-w-0 inline-flex items-center gap-2 text-[13px] text-white/80 [&>*]:flex-shrink-0 overflow-hidden whitespace-nowrap">
                  <MarkBadge m={vp.m} />{vp.m === "important" ? "Most important" : vp.m === "selected" ? "Chosen by the client" : vp.m === "rejected" ? "Not wanted" : "Not chosen"}
                </span>
                <button type="button" onClick={() => patchPhotos([vp.id], { highlight: !vp.hl })} className={cn("h-10 px-3.5 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5", vp.hl ? "bg-white text-[#9E3A8C]" : "bg-white/10 hover:bg-white/20")}>
                  <Star className="w-4 h-4" fill={vp.hl ? "currentColor" : "none"} /><span className="hidden sm:inline">Highlight</span>
                </button>
                <button type="button" onClick={() => setCover(g.coverPhotoId === vp.id ? null : vp.id)} title="The photo the client sees first when they open the link"
                  className={cn("h-10 px-3.5 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5", g.coverPhotoId === vp.id ? "bg-white text-[#17151F]" : "bg-white/10 hover:bg-white/20")}>
                  <ImageIcon className="w-4 h-4" />{g.coverPhotoId === vp.id ? "Cover photo" : "Set as cover"}
                </button>
                <button type="button" onClick={() => removePhotos([vp.id])} aria-label="Remove photo" className="w-10 h-10 rounded-full bg-white/10 hover:bg-[#C2304F] flex items-center justify-center"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
          } />
      )}

      {previewing && <ClientPreview src={`/s/preview/${g.id}`} title={`Client preview — what ${g.client.firstName} sees`} onClose={() => setPreviewing(false)}
        note={g.status === "preparing" ? "Not sent yet: this is how it opens once you send it. Nothing you tap is saved." : "Nothing you tap here is saved, and it is not counted as their visit."} />}
      {choosingCover && <CoverPicker items={readyPhotos.map(p => ({ id: p.id, src: thumbOf(p), name: p.n }))} current={g.coverPhotoId ?? null} who={g.client.firstName}
        auto="the first Highlight (or the first photo)" onPick={setCover} onClose={() => setChoosingCover(false)}
        cover={coverNow} focus={g.coverFocus ?? null} uploaded={!!g.coverImage}
        onUpload={async file => {
          const r = await sendCover(`${API}/photo-selection/${id}/cover`, file, apiFetch);
          if (!r.ok) { notify(r.error, { error: true }); return false; }
          putG(r.data as unknown as GalleryDetail);
          notify("Cover uploaded — now adjust how it sits");
          return true;
        }}
        onFocus={async focus => {
          const r = await apiFetch(`${API}/photo-selection/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ coverFocus: focus }) }).catch(() => null);
          if (!r?.ok) { notify("Couldn't save", { error: true }); return false; }
          putG(await r.json());
          notify("Cover saved");
          return true;
        }} />}
      {adding && <AddPhotos galleryId={g.id} programId={g.program?.id ?? null} programName={g.program?.name ?? g.client.name} albums={g.albums} initialFiles={picked} onClose={() => { setAdding(false); setPicked(undefined); }} onAdded={load} />}
      {askDay && <NewLastDay who={g.client.firstName} was={fmtDate(g.deadline)} onDone={askDay.done} />}
      {settings && <GallerySettings g={g} onClose={() => setSettings(false)} onSaved={load} />}
      {sharing && (
        <SelectLinkModal title={shareWhy === "reopen" || shareWhy === "clear" ? "Tell the client it's open again" : shareWhy === "new" ? "Tell the client about new photos" : "Share photo selection"} what="this photo selection" client={g.client} link={link} onRetry={linkUnknown ? () => void findLink() : undefined}
          onSet={setShareLink}
          message={url => (shareWhy === "clear"
            ? `Hi ${g.client.firstName}, please choose the photos for your album again — your earlier choices were cleared:\n${url}`
            : shareWhy === "reopen"
            ? `Hi ${g.client.firstName}, your photo selection is open again — change what you need and send it again:\n${url}`
            : shareWhy === "new"
              ? `Hi ${g.client.firstName}, we added ${newCount || "some"} new photo${newCount === 1 ? "" : "s"} to your selection — they are marked "New". Choose from them too and send again:\n${url}`
              : `Hi ${g.client.firstName}, please choose the photos for your album here — no code needed:\n${url}`)
            + (g.deadline ? `\nPlease choose by ${fmtDate(g.deadline)}.` : "")}
          onPortal={() => { setSharing(false); setPortal(true); }} onClose={() => setSharing(false)} />
      )}
      {portal && <PortalAccessModal client={{ id: g.client.id, firstName: g.client.firstName, lastName: g.client.lastName, phone: g.client.phone }} onClose={() => setPortal(false)} />}
      {left && !left.over && (
        <div className={cn("fixed right-4 bottom-24 lg:bottom-6 z-30 h-10 px-4 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5 shadow-[0_10px_30px_-12px_rgba(22,18,40,.4)]",
          left.over ? "bg-[#C2304F] text-white" : "bg-white text-[#17151F]")}>{left.text}</div>
      )}
    </div>
  );
}
