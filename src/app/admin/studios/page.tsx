"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Loader2, Search, ChevronLeft, ChevronRight,
  CheckCircle, Ban, ExternalLink, RefreshCw,
  HardDrive, X, Check, Trash2, Archive,
  RotateCcw, AlertTriangle, Download,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { API_URL as API } from "@/lib/api";
import { callApi } from "@/lib/call-api";
import { askFor, isRec, listOf, useKept, useRecord, type Read } from "@/lib/use-section";
import { sendJson } from "@/lib/saver";
import { went, whyNot } from "@/lib/confirmed";
import { can, getPlatformUser } from "@/lib/platform-api";
import { askConfirm, notify } from "@/components/feedback";
import { StudioDeletionsTab } from "../_components/studio-deletions";
import { AdminNotFresh, AdminNotLoaded, AdminWaiting } from "../_components/states";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Studios = { items: any[]; total: number; pages: number };
const isStudio = (x: unknown) => isRec(x) && typeof x.id === "string" && typeof x.name === "string";
const readStudios: Read<Studios> = v => (isRec(v) && Array.isArray(v.items) && v.items.every(isStudio) && typeof v.total === "number" && typeof v.pages === "number" ? v as Studios : null);
const readArchived = listOf<any>(x => isStudio(x) && isRec(x) && typeof x.archivedAt === "string" && isRec(x._count));
/** How a studio is now: what really happened when no clear answer came. */
const readNow: Read<{ archived: boolean; gone: boolean }> = v => (isRec(v) && typeof v.slug === "string" && "deletedAt" in v ? { archived: !!v.deletedAt, gone: v.slug.startsWith("deleted-") } : null);
const studioNow = (id: string) => askFor(`${API}/admin/studios/${id}`, readNow, new AbortController()).then(x => x.data);

function fmtDate(d: string) {
  return new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
/** Deleting for good: type the studio's name and the code from the authenticator app. */
function DeleteProof({ name, typed, setTyped, code, setCode }: {
  name: string; typed: string; setTyped: (v: string) => void; code: string; setCode: (v: string) => void;
}) {
  const field = "w-full h-10 rounded-lg bg-slate-800 border border-slate-700 text-sm text-white px-3 placeholder:text-slate-500 focus:outline-none focus:border-red-500";
  return (
    <div className="space-y-3 rounded-xl border border-red-900/40 bg-red-900/10 p-3">
      <p className="text-xs text-red-200">
        Every team login, client, program, payment and file of this studio is deleted now. Only StuPanel&apos;s billing record, the studio&apos;s name and the owner&apos;s name, email and phone stay. This cannot be undone.
      </p>
      <div className="space-y-1">
        <label htmlFor="del-name" className="text-xs text-slate-400">Type the studio&apos;s name: <span className="font-semibold text-slate-200 break-words">{name}</span></label>
        <input id="del-name" value={typed} onChange={e => setTyped(e.target.value)} autoComplete="off" className={field} />
      </div>
      <div className="space-y-1">
        <label htmlFor="del-code" className="text-xs text-slate-400">6-digit code from your authenticator app</label>
        <input id="del-code" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder="000000"
          className={cn(field, "tracking-[0.3em] font-semibold")} />
      </div>
    </div>
  );
}
const proofOk = (name: string, typed: string, code: string) => typed.trim().toLowerCase() === String(name ?? "").trim().toLowerCase() && code.length === 6;

// ─── Delete Modal ─────────────────────────────────────────────────────────────
function DeleteModal({ studio, onClose, onDeleted, onArchived }: {
  studio: any; onClose: () => void;
  onDeleted: (id: string) => void;
  onArchived: (id: string) => void;
}) {
  const [deleteType, setDeleteType] = useState<"instant" | "archive" | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exported, setExported] = useState(false);
  const [typed, setTyped] = useState("");
  const [code, setCode] = useState("");
  /** Website address: held for the usual days (Settings → Studio websites), or free for anyone at once. */
  const [freeName, setFreeName] = useState(false);

  async function exportExcel() {
    setExporting(true);
    try {
      const res = await callApi(`${API}/admin/studios/${studio.id}/export`);
      if (!res.ok) { setError((await res.json().catch(() => null))?.message || "The file could not be made. Try again."); return; }
      const blob = await res.blob();
      if (!blob.size) throw new Error();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const fileName = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? `${studio.name}-StuPanel-data.xlsx`;
      a.href = url; a.download = fileName; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
      setExported(true);
    } catch { setError("The file did not reach you. Download it again."); }
    finally { setExporting(false); }
  }

  async function proceed() {
    if (!deleteType) { setError("Please choose a delete option"); return; }
    if (loading) return;
    const instant = deleteType === "instant";
    setLoading(true); setError("");
    const r = await sendJson("POST", `/admin/studios/${studio.id}/${instant ? "instant-delete" : "archive"}`, instant ? { confirm: typed, code, freeSiteName: freeName } : {}, instant ? 120_000 : undefined);
    const now = went(r) ? null : await studioNow(studio.id);
    setLoading(false);
    if (!went(r) && !(now && (instant ? now.gone : now.archived))) { setError(whyNot(r, now ? "No answer came, and the studio is not changed as far as we can see. Look at the list again before you try once more." : "No answer came, so it may or may not be done. Look at the list again before you try once more.")); return; }
    if (went(r) && typeof r.data?.message === "string") notify(r.data.message);
    if (instant) onDeleted(studio.id); else onArchived(studio.id);
    onClose();
  }
  const shut = () => { if (!loading) onClose(); };

  return (
    <>
      <div className="fixed inset-0 bg-black/70 z-40" onClick={shut} />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div className="bg-slate-900 border border-red-900/50 rounded-2xl shadow-2xl w-full max-w-md max-h-[92vh] overflow-y-auto">
          {/* Header */}
          <div className="px-5 py-4 border-b border-slate-700 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-red-500/10 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5 text-red-400" />
              </div>
              <div>
                <p className="font-bold text-white text-sm">Delete Studio</p>
                <p className="text-xs text-slate-400 mt-0.5">{studio.name}</p>
              </div>
            </div>
            <button onClick={shut} className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-slate-800 text-slate-400"><X className="w-4 h-4" /></button>
          </div>

          <div className="p-5 space-y-4">
            {/* Export */}
            <button onClick={exportExcel} disabled={exporting}
              className="w-full flex items-center gap-3 p-3 rounded-xl border border-slate-700 hover:border-indigo-600/50 hover:bg-indigo-500/5 transition-colors text-left">
              <Download className="w-4 h-4 text-indigo-400 flex-shrink-0" />
              <div>
                <p className="text-sm font-medium text-slate-200">{exporting ? "Preparing the file…" : exported ? "The download has started" : "Download all data (Excel)"}</p>
                <p className="text-xs text-slate-400">{exported ? "We can't see if it was saved. Open the file before you delete. Press here to download it again." : "Every sheet the owner gets: clients, programs, money, team and more. Do this before deleting."}</p>
              </div>
              {exporting ? <Loader2 className="w-4 h-4 animate-spin text-indigo-400 ml-auto" /> : null}
            </button>

            {/* Delete options */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide">Choose Delete Type</p>

              <button onClick={() => setDeleteType("archive")}
                className={cn("w-full flex items-start gap-3 p-3.5 rounded-xl border transition-all text-left",
                  deleteType === "archive" ? "border-amber-500/50 bg-amber-500/5" : "border-slate-700 hover:border-slate-600")}>
                <Archive className={cn("w-4 h-4 mt-0.5 flex-shrink-0", deleteType === "archive" ? "text-amber-400" : "text-slate-500")} />
                <div>
                  <p className="text-sm font-medium text-slate-200">Archive (30 days)</p>
                  <p className="text-xs text-slate-500 mt-0.5">Studio closed, data kept for 30 days and can be restored. After 30 days it is deleted for good.</p>
                </div>
                {deleteType === "archive" && <Check className="w-4 h-4 text-amber-400 ml-auto mt-0.5 flex-shrink-0" />}
              </button>

              <button onClick={() => setDeleteType("instant")}
                className={cn("w-full flex items-start gap-3 p-3.5 rounded-xl border transition-all text-left",
                  deleteType === "instant" ? "border-red-500/50 bg-red-500/5" : "border-slate-700 hover:border-slate-600")}>
                <Trash2 className={cn("w-4 h-4 mt-0.5 flex-shrink-0", deleteType === "instant" ? "text-red-400" : "text-slate-500")} />
                <div>
                  <p className="text-sm font-medium text-slate-200">Delete now</p>
                  <p className="text-xs text-slate-500 mt-0.5">Everything of the studio is deleted at once. Cannot be restored.</p>
                </div>
                {deleteType === "instant" && <Check className="w-4 h-4 text-red-400 ml-auto mt-0.5 flex-shrink-0" />}
              </button>
            </div>

            {deleteType === "instant" && (
              <>
                {!exported && <p className="text-xs text-amber-200 bg-amber-900/20 border border-amber-800/40 px-3 py-2 rounded-lg">You have not downloaded this studio&apos;s data here. After deleting there is no copy.</p>}
                <DeleteProof name={studio.name} typed={typed} setTyped={setTyped} code={code} setCode={setCode} />
                <label className="flex items-start gap-2.5 text-sm text-slate-300 bg-slate-800/60 border border-slate-700 rounded-lg px-3 py-2.5 cursor-pointer">
                  <input type="checkbox" checked={freeName} onChange={e => setFreeName(e.target.checked)} className="accent-indigo-500 w-4 h-4 mt-0.5" />
                  <span>Free its website address right away
                    <span className="block text-xs text-slate-400 mt-0.5">Otherwise nobody can take it for the days set in Settings → Studio websites, so old links don&apos;t lead to another studio.</span>
                  </span>
                </label>
              </>
            )}

            {error && <p className="text-xs text-red-400 bg-red-900/20 px-3 py-2 rounded-lg border border-red-900/30">{error}</p>}

            <div className="flex gap-3 pt-1">
              <Button variant="outline" onClick={shut} className="flex-1 h-10 bg-transparent border-slate-700 text-slate-300 hover:bg-slate-800">Cancel</Button>
              <Button onClick={proceed} disabled={loading || !deleteType || (deleteType === "instant" && !proofOk(studio.name, typed, code))}
                className={cn("flex-1 h-10 gap-2 text-white", deleteType === "instant" ? "bg-red-600 hover:bg-red-700" : "bg-amber-600 hover:bg-amber-700")}>
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : deleteType === "instant" ? <Trash2 className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
                {deleteType === "instant" ? "Delete Now" : deleteType === "archive" ? "Archive Studio" : "Proceed"}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

// ─── Archived Studios Tab ─────────────────────────────────────────────────────
function ArchivedTab() {
  const list = useRecord(`${API}/admin/studios/archived`, readArchived), items = list.data;
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const [pwError, setPwError] = useState("");
  const [typed, setTyped] = useState("");
  const [code, setCode] = useState("");
  /** Nothing is done with a list that is from before. */
  const held = !!actionLoading || list.failed || list.busy;

  async function restore(s: any) {
    if (held) return;
    setActionLoading(s.id);
    const r = await sendJson("POST", `/admin/studios/${s.id}/restore`, {}), now = await list.load();
    setActionLoading(null);
    if (went(r) || (now && !now.some(x => x.id === s.id) && (await studioNow(s.id))?.archived === false)) notify(`${s.name} is back.`);
    else notify(whyNot(r, now ? `No answer came. Look at the list: if ${s.name} is still in it, it is not back yet.` : "No answer came, so it may or may not be back. Load the list again to see."), { error: true });
  }

  async function permanentDelete() {
    if (!deleteTarget || actionLoading) return;
    const s = deleteTarget;
    setActionLoading(s.id); setPwError("");
    const r = await sendJson("POST", `/admin/studios/${s.id}/permanent-delete`, { confirm: typed, code }, 120_000);
    const now = went(r) ? null : await studioNow(s.id);
    setActionLoading(null);
    void list.load();
    if (!went(r) && !now?.gone) { setPwError(whyNot(r, now ? "No answer came, and the studio is not deleted as far as we can see. Look at the list again before you try once more." : "No answer came, so it may or may not be deleted. Look at the list again before you try once more.")); return; }
    notify(typeof r.data?.message === "string" ? r.data.message : `${s.name} is deleted.`);
    setDeleteTarget(null); setTyped(""); setCode("");
  }
  const shutDelete = () => { if (!actionLoading) setDeleteTarget(null); };

  return (
    <div className="space-y-4">
      {items && list.failed && <AdminNotFresh what="The archived studios could not be read again. What you see is from before, so nothing can be done with it." onRetry={list.retry} busy={list.busy} />}
      {!!items?.length && <p className="text-xs text-slate-400">{items.length.toLocaleString()} archived studio{items.length === 1 ? "" : "s"}</p>}
      {!items ? (list.failed && !list.busy ? <AdminNotLoaded what="The archived studios did not load, so we can't say if there are any." onRetry={list.retry} /> : <AdminWaiting />
      ) : items.length === 0 ? (
        <div className="text-center py-16 text-slate-500 bg-slate-800 border border-slate-700 rounded-xl">No archived studios</div>
      ) : (
        <div className="bg-slate-800 border border-slate-700 rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-700">
                {["Studio", "Email", "Archived On", "Auto-Delete In", "Data", "Actions"].map(h => (
                  <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wider whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700/50">
              {items.map(s => (
                <tr key={s.id} className="hover:bg-slate-700/30">
                  <td className="px-4 py-3"><p className="font-medium text-white">{s.name}</p><p className="text-xs text-slate-500">/{s.slug}</p></td>
                  <td className="px-4 py-3 text-slate-300 text-xs">{s.email}</td>
                  <td className="px-4 py-3 text-slate-400 text-xs whitespace-nowrap">{fmtDate(s.archivedAt)}</td>
                  <td className="px-4 py-3">
                    {s.expired ? (
                      <span className="text-xs text-red-400 font-semibold">Expired</span>
                    ) : (
                      <span className={cn("text-xs font-semibold", s.daysLeft <= 7 ? "text-red-400" : s.daysLeft <= 15 ? "text-amber-400" : "text-slate-300")}>
                        {s.daysLeft} days
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-400">
                    {s._count.bookings} programs · {s._count.clients} clients · {s._count.users} people
                  </td>
                  <td className="px-4 py-3">
                    <div className={cn("flex items-center gap-1.5", !can(getPlatformUser(), "studios.delete") && "hidden")}>
                      <Button size="sm" variant="ghost" onClick={() => void restore(s)} disabled={held}
                        className="h-7 px-2 text-emerald-400 hover:bg-emerald-900/20 gap-1 text-xs">
                        {actionLoading === s.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <RotateCcw className="w-3 h-3" />}Restore
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => { setDeleteTarget(s); setPwError(""); setTyped(""); setCode(""); }}
                        disabled={held}
                        className="h-7 px-2 text-red-400 hover:bg-red-900/20 gap-1 text-xs">
                        <Trash2 className="w-3 h-3" />Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Permanent Delete confirm modal */}
      {deleteTarget && (
        <>
          <div className="fixed inset-0 bg-black/70 z-40" onClick={shutDelete} />
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-red-900/50 rounded-2xl shadow-2xl w-full max-w-sm p-5 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-red-500/10 flex items-center justify-center flex-shrink-0">
                  <Trash2 className="w-5 h-5 text-red-400" />
                </div>
                <div>
                  <p className="font-bold text-white text-sm">Permanently Delete</p>
                  <p className="text-xs text-slate-400">{deleteTarget.name}</p>
                </div>
              </div>
              <DeleteProof name={deleteTarget.name} typed={typed} setTyped={setTyped} code={code} setCode={setCode} />
              {pwError && <p role="alert" className="text-xs text-red-400">{pwError}</p>}
              <div className="flex gap-3">
                <Button variant="outline" onClick={shutDelete} className="flex-1 h-10 bg-transparent border-slate-700 text-slate-300 hover:bg-slate-800">Cancel</Button>
                <Button onClick={permanentDelete} disabled={actionLoading === deleteTarget.id || !proofOk(deleteTarget.name, typed, code)}
                  className="flex-1 h-10 bg-red-600 hover:bg-red-700 text-white gap-2">
                  {actionLoading === deleteTarget.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}Delete
                </Button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────
/** Real access right now (from the API), not the stored status text. */
const ACCESS_LABEL: Record<string, string> = { paid: "Paid", trial: "Trial", ending: "Ending (grace)", expired: "Expired · view-only", suspended: "Suspended" };
const ACCESS_COLOR: Record<string, string> = {
  paid: "bg-emerald-900/40 text-emerald-300 border-emerald-700",
  trial: "bg-amber-900/40 text-amber-300 border-amber-700",
  ending: "bg-orange-900/40 text-orange-300 border-orange-700",
  expired: "bg-red-900/40 text-red-300 border-red-700",
  suspended: "bg-slate-700 text-slate-300 border-slate-600",
};

export default function AdminStudiosPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"active" | "deleting" | "archived">("active");
  const [deletingCount, setDeletingCount] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  /** What the list is asked for. Another word or kind starts at page 1. */
  const [ask, setAsk] = useState({ search: "", status: "", page: 1 });
  const [gen, setGen] = useState(0);
  const list = useKept(`${API}/admin/studios?${new URLSearchParams({ page: String(ask.page), limit: "15", ...(ask.search && { search: ask.search }), ...(ask.status && { status: ask.status }) })}`, readStudios, gen);
  const d = list.data, pages = d?.pages ?? 1;
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const me = getPlatformUser();
  const maySuspend = can(me, "studios.suspend"), mayDelete = can(me, "studios.delete");
  /** Nothing is done with rows that are from before, or while another change is on its way. */
  const held = !!actionLoading || list.old;
  const find = (status = ask.status) => { const next = { search: search.trim(), status, page: 1 }; setAsk(next); setGen(g => g + 1); };
  const again = () => setGen(g => g + 1);
  // The last one of a page went away: the page before it.
  if (d && !list.old && ask.page > 1 && ask.page > d.pages) setAsk(a => ({ ...a, page: Math.max(1, d.pages) }));

  // How many studios are waiting to be deleted, for the tab label.
  useEffect(() => {
    callApi(`${API}/admin/studios/deletions`)
      .then((r) => (r.ok ? r.json() : null))
      .then((x) => x && setDeletingCount((x.waiting ?? []).length))
      .catch(() => {});
  }, []);

  async function toggleSuspend(studio: any) {
    if (held) return;
    const off = studio.isActive;
    if (off && !(await askConfirm({ title: `Suspend ${studio.name}?`, message: "Its owner and team can't use StuPanel until you turn it back on. Nothing is deleted.", confirmLabel: "Suspend", danger: true }))) return;
    setActionLoading(studio.id);
    const r = await sendJson("PATCH", `/admin/studios/${studio.id}/${off ? "suspend" : "reactivate"}`, {});
    setActionLoading(null); again();
    if (went(r)) notify(off ? `${studio.name} is suspended.` : `${studio.name} is on again.`);
    else notify(whyNot(r, `No answer came. The list is read again: it shows how ${studio.name} is now.`), { error: true });
  }

  return (
    <div className="p-6 md:p-8 space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Studios</h1>
          <p className="text-sm text-slate-400 mt-0.5">{activeTab !== "active" ? "\u00a0" : d ? `${d.total.toLocaleString()} ${ask.search || ask.status ? "found" : "in all"}` : "\u00a0"}</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-slate-800 border border-slate-700 rounded-xl p-1 w-fit max-w-full overflow-x-auto">
        {([["active", "Studios"], ["deleting", "Being deleted"], ["archived", "Archived"]] as const).map(([key, label]) => (
          <button key={key} onClick={() => setActiveTab(key)}
            className={cn("px-3 sm:px-4 py-1.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap inline-flex items-center gap-1.5",
              activeTab === key ? "bg-slate-700 text-white" : "text-slate-400 hover:text-slate-200")}>
            {label}
            {key === "deleting" && !!deletingCount && (
              <span className="text-[10px] font-bold min-w-[18px] h-[18px] px-1 rounded-full bg-red-500/80 text-white inline-flex items-center justify-center">{deletingCount}</span>
            )}
          </button>
        ))}
      </div>

      {activeTab === "deleting" ? <StudioDeletionsTab onCount={setDeletingCount} /> : activeTab === "archived" ? <ArchivedTab /> : (
        <>
          {/* Filters */}
          <div className="flex gap-3 flex-wrap">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500" />
              <Input value={search} onChange={e => setSearch(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") find(); }} aria-label="Search by name or email"
                placeholder="Search by name, email..."
                className="pl-9 bg-slate-800 border-slate-700 text-white placeholder:text-slate-600 h-9" />
            </div>
            <select aria-label="Which studios" value={ask.status} onChange={e => find(e.target.value)}
              className="bg-slate-800 border border-slate-700 text-slate-300 text-sm rounded-lg px-3 h-9 outline-none">
              <option value="">All studios</option>
              <option value="paid">Paid</option>
              <option value="free">Free access</option>
              <option value="trial">On trial</option>
              <option value="ending">Ending (grace days)</option>
              <option value="expired">Ended, view-only</option>
              <option value="suspended">Suspended</option>
            </select>
            <Button onClick={() => { if (search.trim() !== ask.search) find(); else again(); }} disabled={list.busy} size="sm" variant="outline"
              className="bg-transparent border-slate-700 text-slate-300 hover:bg-slate-800 h-9 gap-1.5">
              <RefreshCw className={cn("w-3.5 h-3.5", list.busy && "animate-spin")} />Refresh
            </Button>
          </div>

          {list.failed && <AdminNotFresh what="The studios could not be read again. What you see is from before, so nothing can be done with it." onRetry={list.retry} busy={list.busy} />}
          {/* Table */}
          <div className="bg-slate-800 border border-slate-700 rounded-xl overflow-hidden">
            {!d ? (list.state === "error" ? <AdminNotLoaded plain what="The studios did not load." onRetry={list.retry} /> : <AdminWaiting />
            ) : d.items.length === 0 ? (
              <div className="text-center py-16 text-slate-500">No studios found</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-700">
                      {["Studio", "Email", "Status", "StuPanel Storage", "People", "Programs", "Created", "Actions"].map(h => (
                        <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wider whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/50">
                    {d.items.map(studio => {
                      return (
                      <tr key={studio.id} className="hover:bg-slate-700/30 transition-colors">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2 flex-wrap">
                            <div>
                              <Link href={`/admin/studios/${studio.id}`} className="font-medium text-white hover:text-indigo-300 hover:underline">{studio.name}</Link>
                              <p className="text-xs text-slate-500">/{studio.slug}</p>
                            </div>
                            {studio.deletionScheduledFor && (
                              <button type="button" onClick={() => setActiveTab("deleting")}
                                className="inline-flex items-center gap-1 text-xs px-1.5 py-0.5 rounded-full bg-red-900/40 text-red-300 border border-red-800 font-semibold whitespace-nowrap">
                                <Trash2 className="w-2.5 h-2.5" />Deleted on {fmtDate(studio.deletionScheduledFor)}
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-300 text-xs">{studio.email ?? "—"}</td>
                        <td className="px-4 py-3">
                          <span className={cn("inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border font-medium", (studio.access ? ACCESS_COLOR[studio.access.state] : "bg-slate-700 text-slate-300 border-slate-600") ?? "bg-slate-700 text-slate-400 border-slate-600")}>
                            {studio.access ? (studio.access.free ? "Free access" : ACCESS_LABEL[studio.access.state] ?? studio.subscriptionStatus) : studio.subscriptionStatus}
                            {studio.access?.daysLeft != null && studio.access.state !== "expired" && studio.access.state !== "suspended" && <span className="opacity-70">· {studio.access.daysLeft}d</span>}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <button onClick={() => router.push(`/admin/storage?studio=${studio.id}`)} title="StuPanel Storage: add paid time and space"
                            className={cn("inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg border font-medium transition-colors",
                              studio.r2Enabled ? "bg-indigo-500/15 text-indigo-400 border-indigo-600/30 hover:bg-indigo-500/25" : "bg-slate-700/50 text-slate-500 border-slate-600 hover:bg-slate-700")}>
                            <HardDrive className="w-3 h-3" />
                            {studio.r2Enabled ? `ON · ${studio.r2StorageLimitMb ? (studio.r2StorageLimitMb / 1024).toFixed(0) + " GB" : "—"}` : "OFF"}
                          </button>
                        </td>
                        <td className="px-4 py-3 text-slate-300">{studio._count?.users ?? 0}</td>
                        <td className="px-4 py-3 text-slate-300">{studio._count?.bookings ?? 0}</td>
                        <td className="px-4 py-3 text-slate-400 text-xs whitespace-nowrap">{fmtDate(studio.createdAt)}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1">
                            <Link href={`/admin/studios/${studio.id}`}
                              className="h-7 px-2 rounded-md text-indigo-400 hover:bg-indigo-600/20 inline-flex items-center gap-1 text-xs font-medium">
                              <ExternalLink className="w-3 h-3" />Open
                            </Link>
                            {maySuspend && (
                              <Button size="sm" variant="ghost" onClick={() => void toggleSuspend(studio)} disabled={held}
                                className={cn("h-7 px-2 gap-1 text-xs", studio.isActive ? "text-orange-400 hover:bg-orange-900/20" : "text-emerald-400 hover:bg-emerald-900/20")}>
                                {studio.isActive ? <><Ban className="w-3 h-3" />Suspend</> : <><CheckCircle className="w-3 h-3" />Activate</>}
                              </Button>
                            )}
                            {mayDelete && (
                              <Button size="sm" variant="ghost" onClick={() => setDeleteTarget(studio)} disabled={held}
                                className="h-7 px-2 text-red-400 hover:bg-red-900/20 gap-1 text-xs">
                                <Trash2 className="w-3 h-3" />Delete
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {d && pages > 1 && (
            <div className="flex items-center justify-between">
              <p className="text-xs text-slate-400">Page {ask.page} of {pages} ({d.total.toLocaleString()} total)</p>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={ask.page <= 1} onClick={() => setAsk(a => ({ ...a, page: a.page - 1 }))} className="bg-transparent border-slate-700 text-slate-300 hover:bg-slate-800 h-8 gap-1">
                  <ChevronLeft className="w-3.5 h-3.5" />Prev
                </Button>
                <Button size="sm" variant="outline" disabled={ask.page >= pages} onClick={() => setAsk(a => ({ ...a, page: a.page + 1 }))} className="bg-transparent border-slate-700 text-slate-300 hover:bg-slate-800 h-8 gap-1">
                  Next<ChevronRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      {deleteTarget && (
        <DeleteModal
          key={deleteTarget.id}
          studio={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onDeleted={again}
          onArchived={again}
        />
      )}
    </div>
  );
}
