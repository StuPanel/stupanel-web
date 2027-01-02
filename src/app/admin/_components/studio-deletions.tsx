"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, Copy, Download, Loader2, Mail, MessageCircle, Phone, RotateCcw, Trash2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { API_URL as API } from "@/lib/api";
import { askFor, isRec, useRecord, type Read } from "@/lib/use-section";
import { readWhole, useGrown, type Piece } from "@/lib/use-grown";
import { sendJson } from "@/lib/saver";
import { sayWhy } from "@/lib/call-api";
import { went, whyNot } from "@/lib/confirmed";
import { notify } from "@/components/feedback";
import { AdminMore, AdminNotFresh, AdminNotLoaded, AdminWaiting } from "./states";

function day(d?: string | null) {
  return d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—";
}

type Waiting = {
  id: string; name: string; slug: string;
  ownerName: string | null; ownerEmail: string | null; ownerPhone?: string | null; requestedBy: string | null;
  requestedAt: string | null; deletesOn: string; daysLeft: number; remindersSent: number;
  dataDownloadedAt: string | null; subscriptionStatus: string;
  counts: { users: number; bookings: number; clients: number };
  /** The deletion has begun: it can't be stopped any more. */
  working?: boolean; problem?: string | null;
};
type Done = { id: string; name: string; requestedAt: string | null; deletedAt: string; /** What is not confirmed yet outside StuPanel */ open?: string | null };
type Former = {
  id: string; studioName: string; ownerName: string | null; ownerEmail: string | null; ownerPhone: string | null; studioPhone: string | null;
  joinedAt: string | null; deletedAt: string; deletedBy: string;
};

const readWaiting: Read<Waiting[]> = v => (isRec(v) && Array.isArray(v.waiting) && v.waiting.every(x => isRec(x) && typeof x.id === "string" && typeof x.deletesOn === "string" && isRec(x.counts)) ? v.waiting as Waiting[] : null);
/** Open again: neither deleted nor waiting for it. */
const readOpen: Read<true> = v => (isRec(v) && v.deletedAt === null && v.deletionScheduledFor === null ? true : null);
const pieceWith = (key: string) => (v: unknown) => (isRec(v) && Array.isArray(v.rows) && typeof v.total === "number" && v.rows.every(x => isRec(x) && typeof x.id === "string" && typeof x[key] === "string") ? v : null);
const readDone = pieceWith("deletedAt") as Read<Piece<Done>>, readFormer = pieceWith("studioName") as Read<Piece<Former>>;
const FORMER = `${API}/admin/studios/former`;

/** "01712…" → digits WhatsApp understands (Bangladesh numbers get 880 in front). */
const waNumber = (p: string) => { const d = p.replace(/\D/g, ""); return d.startsWith("0") ? `88${d}` : d; };

/** Email / call / WhatsApp for one person. Hidden parts ("•••") mean this admin role may not see contact details. */
function ContactButtons({ email, phone }: { email?: string | null; phone?: string | null }) {
  const btn = "h-8 px-2.5 rounded-lg border border-slate-700 text-xs text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-700/60";
  const okEmail = email && !email.includes("•") && !email.includes("*");
  const okPhone = phone && !phone.includes("•") && !phone.includes("*");
  if (!okEmail && !okPhone) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {okEmail && <a href={`mailto:${email}`} className={btn}><Mail className="w-3.5 h-3.5 text-indigo-300" />Email</a>}
      {okPhone && <a href={`tel:${phone}`} className={btn}><Phone className="w-3.5 h-3.5 text-emerald-300" />Call</a>}
      {okPhone && <a href={`https://wa.me/${waNumber(phone!)}`} target="_blank" rel="noreferrer" className={btn}><MessageCircle className="w-3.5 h-3.5 text-emerald-300" />WhatsApp</a>}
    </div>
  );
}

/**
 * Admin → Studios → "Being deleted": studios whose owner asked to delete them
 * (Settings → Your data). They are locked for 15 days, then deleted by the hourly job.
 */
export function StudioDeletionsTab({ onCount }: { onCount?: (n: number) => void }) {
  // Three lists, each on its own: one that does not come says so and leaves the others.
  const wait = useRecord(`${API}/admin/studios/deletions`, readWaiting), waiting = wait.data;
  const gone = useGrown(`${API}/admin/studios/deleted`, readDone, 50), done = gone.rows;
  const kept = useGrown(FORMER, readFormer, 50), former = kept.rows;
  const [copied, setCopied] = useState(false);
  const [forget, setForget] = useState<Former | null>(null);
  const [busy, setBusy] = useState<"" | "forget" | "copy" | "csv">("");
  const [why, setWhy] = useState("");
  const [target, setTarget] = useState<Waiting | null>(null);
  useEffect(() => { if (waiting) onCount?.(waiting.length); }, [waiting, onCount]);

  /** Every former owner, not only the ones on the screen; null when they did not all come. */
  async function everyone(): Promise<Former[] | null> {
    if (former && kept.more === "no" && !kept.old) return former;
    const all = await readWhole<Former, unknown>(FORMER, readFormer, Math.max(kept.total, 1), new AbortController());
    return all && all.rows.length === all.total ? all.rows : null;
  }
  const lost = (what: string) => notify(`Not all former owners came, so nothing was ${what}. Try again.`, { error: true });
  const real = (e: string | null): e is string => !!e && !e.includes("•") && !e.includes("*");
  async function copyEmails() {
    if (busy) return;
    setBusy("copy");
    const all = await everyone();
    setBusy("");
    if (!all) return lost("copied");
    try { await navigator.clipboard.writeText([...new Set(all.map(f => f.ownerEmail).filter(real))].join(", ")); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    catch { notify("The browser did not let StuPanel copy. Press it once more, or use the CSV.", { error: true }); }
  }
  async function downloadCsv() {
    if (busy) return;
    setBusy("csv");
    const all = await everyone();
    setBusy("");
    if (!all) return lost("downloaded");
    const q = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = [["Studio", "Owner", "Email", "Phone", "Studio phone", "Joined", "Deleted", "Deleted by"],
      ...all.map(f => [f.studioName, f.ownerName, f.ownerEmail, f.ownerPhone, f.studioPhone, f.joinedAt?.slice(0, 10), f.deletedAt.slice(0, 10), f.deletedBy])];
    const url = URL.createObjectURL(new Blob(["\uFEFF" + rows.map(r => r.map(q).join(",")).join("\n")], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = "stupanel-former-studios.csv"; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function forgetNow() {
    if (!forget || busy) return;
    setBusy("forget"); setWhy("");
    const r = await sendJson("DELETE", `/admin/studios/former/${forget.id}`, {});
    setBusy("");
    // Asked twice it is the same, so without a clear answer it can simply be pressed again.
    if (!went(r)) return setWhy(whyNot(r, "No answer came, so they may or may not be removed. Press Remove again."));
    setForget(null);
    kept.patch(p => ({ ...p, rows: p.rows.filter(f => f.id !== forget.id), total: p.total - 1 })); void kept.load();
  }

  return (
    <div className="space-y-6">
      <p className="text-xs text-slate-400 max-w-2xl">
        The owner asked to delete these studios from Settings → Your data and confirmed by email. They are closed now
        (the team cannot sign in, client links are off) and are deleted for good on the date shown. StuPanel keeps its own billing and the owner&apos;s name, email and phone.
      </p>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-white flex items-center gap-2">
          <Clock className="w-4 h-4 text-amber-400" />Waiting to be deleted
          {waiting && <span className="text-xs font-normal text-slate-400">{waiting.length}</span>}
        </h2>
        {waiting && wait.failed && <AdminNotFresh what="This could not be read again. What you see is from before, so no deletion can be stopped from it." onRetry={wait.retry} busy={wait.busy} />}
        {!waiting ? (wait.failed && !wait.busy ? <AdminNotLoaded className="py-10" what="The studios waiting to be deleted did not load, so we can't say if there are any." onRetry={wait.retry} /> : <AdminWaiting className="py-10" />
        ) : waiting.length === 0 ? (
          <div className="text-center py-10 text-slate-500 bg-slate-800 border border-slate-700 rounded-xl text-sm">No studio is waiting to be deleted</div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {waiting.map((s) => (
              <div key={s.id} className="bg-slate-800 border border-slate-700 rounded-xl p-4 space-y-3 min-w-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link href={`/admin/studios/${s.id}`} className="font-semibold text-white hover:text-indigo-300 hover:underline break-words">{s.name}</Link>
                    <p className="text-xs text-slate-500 truncate">{s.ownerName ?? "No owner"}{s.ownerEmail ? ` · ${s.ownerEmail}` : ""}</p>
                  </div>
                  <span className={cn("shrink-0 text-xs font-semibold px-2 py-0.5 rounded-full border",
                    s.daysLeft <= 3 ? "bg-red-900/40 text-red-300 border-red-700" : "bg-amber-900/30 text-amber-300 border-amber-700/60")}>
                    {s.working ? "Deleting now" : s.daysLeft === 0 ? "Today" : `${s.daysLeft} day${s.daysLeft === 1 ? "" : "s"} left`}
                  </span>
                </div>

                <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
                  <dt className="text-slate-500">Asked on</dt><dd className="text-slate-200">{day(s.requestedAt)}</dd>
                  <dt className="text-slate-500">Deleted on</dt><dd className="text-red-300 font-medium">{day(s.deletesOn)}</dd>
                  <dt className="text-slate-500">Asked by</dt><dd className="text-slate-200 truncate">{s.requestedBy ?? "—"}</dd>
                  <dt className="text-slate-500">Data</dt><dd className="text-slate-200">{s.counts.clients} clients · {s.counts.bookings} programs · {s.counts.users} people</dd>
                  <dt className="text-slate-500">Data file made</dt>
                  <dd className={s.dataDownloadedAt ? "text-emerald-300" : "text-slate-400"}>
                    {s.dataDownloadedAt ? <span className="inline-flex items-center gap-1"><Download className="w-3 h-3" />{day(s.dataDownloadedAt)}</span> : "No"}
                  </dd>
                  <dt className="text-slate-500">Reminders sent</dt>
                  <dd className="text-slate-200 inline-flex items-center gap-1"><Mail className="w-3 h-3 text-slate-500" />{s.remindersSent} of 2</dd>
                </dl>

                {s.ownerPhone && <p className="text-xs text-slate-300 inline-flex items-center gap-1.5"><Phone className="w-3 h-3 text-slate-500" />{s.ownerPhone}</p>}
                {s.working && <p className="text-xs text-amber-200 bg-amber-900/20 border border-amber-800/40 rounded-lg px-3 py-2 break-words">It can no longer be stopped.{s.problem ? ` Not finished yet: ${s.problem}. Tried again every 10 minutes.` : ""}</p>}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <ContactButtons email={s.ownerEmail} phone={s.ownerPhone} />
                  {!s.working && <Button size="sm" variant="ghost" onClick={() => setTarget(s)} disabled={wait.failed || wait.busy}
                    className="h-8 px-3 text-emerald-400 hover:bg-emerald-900/20 gap-1.5 text-xs">
                    <RotateCcw className="w-3.5 h-3.5" />Stop the deletion
                  </Button>}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-white flex items-center gap-2">
          <Trash2 className="w-4 h-4 text-slate-400" />Deleted
          {done && <span className="text-xs font-normal text-slate-400">{gone.total.toLocaleString()}</span>}
        </h2>
        {gone.failed && <AdminNotFresh what="This could not be read again. What you see is from before." onRetry={() => void gone.load()} busy={gone.busy} />}
        {!done ? (gone.state === "error" ? <AdminNotLoaded className="py-8" what="The deleted studios did not load." onRetry={() => void gone.load()} /> : <AdminWaiting className="py-8" />
        ) : done.length === 0 ? (
          <div className="text-center py-8 text-slate-500 bg-slate-800 border border-slate-700 rounded-xl text-sm">No studio deleted yet</div>
        ) : (
          <div className="bg-slate-800 border border-slate-700 rounded-xl divide-y divide-slate-700/60">
            {done.map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <div className="min-w-0">
                  <p className="text-slate-200 truncate">{s.name}</p>
                  <p className="text-xs text-slate-500">Asked {day(s.requestedAt)}</p>
                  {s.open && <p className="text-xs text-amber-300">Data deleted. Still being closed outside StuPanel: {s.open}. The owner gets the last email when all of it is confirmed.</p>}
                </div>
                <span className="shrink-0 inline-flex items-center gap-1 text-xs text-slate-400">
                  {s.open ? <Clock className="w-3.5 h-3.5 text-amber-400" /> : <CheckCircle2 className="w-3.5 h-3.5 text-slate-500" />}{s.open ? "Finishing" : `Deleted ${day(s.deletedAt)}`}
                </span>
              </div>
            ))}
            <AdminMore shown={done.length} total={gone.total} more={gone.more} onMore={gone.showMore} />
          </div>
        )}
        <p className="text-xs text-slate-500">Their data is gone; only billing records and the studio name are kept. They cannot be restored.</p>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Users className="w-4 h-4 text-indigo-300" />Former owners
            {former && <span className="text-xs font-normal text-slate-400">{kept.total.toLocaleString()}</span>}
          </h2>
          {!!former?.length && (
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => void copyEmails()} disabled={!!busy || !former.some(f => real(f.ownerEmail))} className="h-8 bg-transparent border-slate-700 text-slate-200 hover:bg-slate-800 gap-1.5 text-xs">
                {busy === "copy" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : copied ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}{copied ? "Copied" : "Copy all emails"}
              </Button>
              <Button size="sm" variant="outline" onClick={() => void downloadCsv()} disabled={!!busy} className="h-8 bg-transparent border-slate-700 text-slate-200 hover:bg-slate-800 gap-1.5 text-xs">{busy === "csv" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}CSV</Button>
            </div>
          )}
        </div>
        <p className="text-xs text-slate-400 max-w-2xl">
          The name, email and phone of the owner of each deleted studio — kept so you can tell them about new features. They were told when they deleted,
          and can remove themselves from the link in their last email. In every email you send them, say how to stop getting emails.
        </p>
        {kept.failed && <AdminNotFresh what="The former owners could not be read again. What you see is from before." onRetry={() => void kept.load()} busy={kept.busy} />}
        {!former ? (kept.state === "error" ? <AdminNotLoaded className="py-8" what="The former owners did not load." onRetry={() => void kept.load()} /> : <AdminWaiting className="py-8" />
        ) : former.length === 0 ? (
          <div className="text-center py-8 text-slate-500 bg-slate-800 border border-slate-700 rounded-xl text-sm">No former owners yet</div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {former.map(f => (
              <div key={f.id} className="bg-slate-800 border border-slate-700 rounded-xl p-4 space-y-2.5 min-w-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-white break-words">{f.ownerName || "No name"}</p>
                    <p className="text-xs text-slate-400 break-words">{f.studioName} · deleted {day(f.deletedAt)}{f.deletedBy === "admin" ? " by StuPanel" : ""}</p>
                  </div>
                  <button type="button" onClick={() => { setWhy(""); setForget(f); }} disabled={kept.old} aria-label={`Remove ${f.ownerName || f.studioName}'s contact details`}
                    className="shrink-0 w-8 h-8 rounded-lg text-slate-500 hover:text-red-300 hover:bg-red-900/20 inline-flex items-center justify-center"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
                <div className="text-xs text-slate-300 space-y-1">
                  {f.ownerEmail && <p className="inline-flex items-center gap-1.5 break-all"><Mail className="w-3 h-3 text-slate-500 shrink-0" />{f.ownerEmail}</p>}
                  {(f.ownerPhone || f.studioPhone) && <p className="flex items-center gap-1.5"><Phone className="w-3 h-3 text-slate-500 shrink-0" />{f.ownerPhone || f.studioPhone}</p>}
                </div>
                <ContactButtons email={f.ownerEmail} phone={f.ownerPhone || f.studioPhone} />
              </div>
            ))}
          </div>
        )}
        {former && <AdminMore className="bg-slate-800 border border-slate-700 rounded-xl" shown={former.length} total={kept.total} more={kept.more} onMore={kept.showMore} />}
      </section>

      {forget && (
        <>
          <div className="fixed inset-0 bg-black/70 z-40" onClick={() => { if (!busy) setForget(null); }} />
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
            <div className="pointer-events-auto bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl w-full max-w-sm p-5 space-y-4">
              <p className="font-bold text-white text-sm">Remove these contact details?</p>
              <p className="text-xs text-slate-400 break-words">{forget.ownerName || "The owner"} of {forget.studioName}. Their name, email and phone are deleted and cannot be brought back.</p>
              {why && <p role="alert" className="text-xs text-red-300">{why}</p>}
              <div className="flex gap-3">
                <Button variant="outline" onClick={() => { if (!busy) setForget(null); }} className="flex-1 h-10 bg-transparent border-slate-700 text-slate-300 hover:bg-slate-800">Cancel</Button>
                <Button onClick={() => void forgetNow()} disabled={!!busy} className="flex-1 h-10 bg-red-600 hover:bg-red-700 text-white gap-2">{busy === "forget" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}Remove</Button>
              </div>
            </div>
          </div>
        </>
      )}

      {target && <StopModal studio={target} look={wait.load} onClose={() => setTarget(null)} onStopped={() => { notify(`The deletion of ${target.name} is stopped.`); setTarget(null); }} />}
    </div>
  );
}

function StopModal({ studio, look, onClose, onStopped }: { studio: Waiting; /** Reads the waiting studios again. */ look: () => Promise<Waiting[] | null>; onClose: () => void; onStopped: () => void }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function stop() {
    if (busy) return;
    setBusy(true); setError("");
    const r = await sendJson("POST", `/admin/studios/${studio.id}/stop-deletion`, {}, undefined, sayWhy(reason));
    const now = await look();
    setBusy(false);
    // Without a clear answer: not waiting any more = it is stopped (one that has begun stays in the list).
    if (went(r) || (now && !now.some(x => x.id === studio.id) && (await askFor(`${API}/admin/studios/${studio.id}`, readOpen, new AbortController())).data)) return onStopped();
    setError(whyNot(r, now ? "No answer came, and it is not stopped yet. Try again." : "No answer came, so it may or may not be stopped. Load the list again to see."));
  }

  return (
    <>
      <div className="fixed inset-0 bg-black/70 z-40" onClick={onClose} />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
        <div className="pointer-events-auto bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl w-full max-w-sm p-5 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 flex items-center justify-center shrink-0">
              <RotateCcw className="w-5 h-5 text-emerald-400" />
            </div>
            <div className="min-w-0">
              <p className="font-bold text-white text-sm">Stop the deletion?</p>
              <p className="text-xs text-slate-400 truncate">{studio.name}</p>
            </div>
          </div>
          <p className="text-xs text-amber-200 bg-amber-900/20 border border-amber-800/40 px-3 py-2 rounded-lg flex gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            Do this only when the owner asked for it (for example they cannot sign in). The studio opens again for the team and clients, and the owner gets an email.
          </p>
          <div className="space-y-1.5">
            <label className="text-xs text-slate-400" htmlFor="stop-reason">Why (saved in the admin log)</label>
            <textarea id="stop-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={2}
              placeholder="Owner asked on support ticket #…"
              className="w-full rounded-lg bg-slate-800 border border-slate-700 text-sm text-white px-3 py-2 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500" />
          </div>
          {error && <p className="text-xs text-red-400">{error}</p>}
          <div className="flex gap-3">
            <Button variant="outline" onClick={onClose} className="flex-1 h-10 bg-transparent border-slate-700 text-slate-300 hover:bg-slate-800">Cancel</Button>
            <Button onClick={stop} disabled={busy || reason.trim().length < 3}
              className="flex-1 h-10 bg-emerald-600 hover:bg-emerald-700 text-white gap-2">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <RotateCcw className="w-4 h-4" />}Stop it
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
