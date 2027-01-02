"use client";

/**
 * Settings → Integrations → Manage storage (Faisal 8-DEC-2026): what this studio keeps in one connected Google Drive,
 * program by program, biggest first — with the folders whose program was deleted or that no program uses — and a way
 * to remove a folder that says first which program loses it. Only folders StuPanel made are listed.
 */
import { Hint } from "@/components/ui/hint";
import { useMemo, useState } from "react";
import { AlertTriangle, ExternalLink, FolderOpen, HardDrive, Loader2, RotateCcw, Trash2 } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { askConfirm, notify } from "@/components/feedback";
import { cn } from "@/lib/utils";
import { DocCard, DocDrawer } from "@/components/ui/doc-drawer";
import { NotFresh } from "@/components/ui/section-state";
import { sendJson } from "@/lib/saver";
import { isRec, nums, useAnswer } from "@/lib/use-section";

type Program = { id: string; number: string; title: string; client: string; date: string | null; deleted: boolean };
type Item = { id: string; name: string; url: string; kind: "delivery" | "raw"; bytes: number; files: number; program: Program | null };
type Overview = {
  account: { id: string; email: string; usedBytes: number; totalBytes: number; /** false = Google did not say it now: from before. */ fresh?: boolean };
  totals: { bytes: number; folders: number; deletedPrograms: number; noProgram: number; delivery: number; raw: number };
  items: Item[]; shared: boolean; truncated: boolean;
};
type Filter = "all" | "deleted" | "none" | "delivery" | "raw";

export const sizeText = (b: number) => {
  if (b >= 1024 ** 3) return `${(b / 1024 ** 3).toFixed(b >= 10 * 1024 ** 3 ? 0 : 1)} GB`;
  if (b >= 1024 ** 2) return `${Math.round(b / 1024 ** 2)} MB`;
  if (b > 0) return `${Math.max(1, Math.round(b / 1024))} KB`;
  return "Empty";
};
const plural = (n: number, w: string) => `${n.toLocaleString("en")} ${w}${n === 1 ? "" : "s"}`;
const dateText = (d: string | null) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");
const programText = (p: Program) => [p.number, p.client, p.title, dateText(p.date)].filter(Boolean).join(" · ");
const readOverview = (v: unknown): Overview | null => (isRec(v) && nums(v.account, ["usedBytes", "totalBytes"]) && nums(v.totals, ["bytes", "folders", "deletedPrograms", "noProgram"]) && Array.isArray(v.items) && v.items.every(i => nums(i, ["bytes", "files"]) && typeof i.id === "string") ? v as unknown as Overview : null);
const KIND = { delivery: "Delivery", raw: "Raw files" } as const;

export function DriveStorage({ accountId, email, onClose, onChanged }: { accountId: string; email: string; onClose: () => void; onChanged: () => void }) {
  const [gen, setGen] = useState(0);
  /** Reading a full Drive takes longer than other questions; only the newest answer is used. */
  const got = useAnswer<Overview>(`${accountId}|${gen}`, async stop => {
    const r = await apiFetch(`${API}/google-drive/accounts/${accountId}/storage`, { signal: stop }), d: unknown = await r.json().catch(() => null);
    const m = isRec(d) ? d.message : null;
    return { data: r.ok ? readOverview(d) : null, why: !r.ok && r.status < 500 ? String(Array.isArray(m) ? m[0] : m ?? "") : undefined };
  }, 4 * 60_000);
  const [last, setLast] = useState<Overview | null>(null);
  if (got.data && got.data !== last) setLast(got.data);
  /** Folders Google said are removed. Its list and its numbers can be a few minutes behind. */
  const [gone, setGone] = useState<string[]>([]);
  const data = got.data ?? last, old = !got.data && !!data, again = () => { if (got.state === "error") got.retry(); else setGen(g => g + 1); };
  const behind = !!data && data.items.some(i => gone.includes(i.id));
  const [filter, setFilter] = useState<Filter>("all");
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const items = useMemo(() => (data?.items ?? []).filter(i => !gone.includes(i.id)), [data, gone]);
  const counts = useMemo(() => ({
    all: items.length, deleted: items.filter(i => i.program?.deleted).length, none: items.filter(i => !i.program).length,
    delivery: items.filter(i => i.kind === "delivery").length, raw: items.filter(i => i.kind === "raw").length,
  }), [items]);
  const shown = items.filter(i => filter === "all" || (filter === "deleted" ? !!i.program?.deleted : filter === "none" ? !i.program : i.kind === filter));

  async function remove(i: Item, permanent: boolean) {
    const live = i.program && !i.program.deleted;
    if (permanent && !(await askConfirm({
      title: `Delete “${i.name}” forever?`,
      message: `${part ? "At least " : ""}${sizeText(i.bytes)} in ${plural(i.files, "file")} will be gone from Google Drive for good. This cannot be undone.${live ? `\n\n${programText(i.program!)} loses its ${i.kind === "delivery" ? "delivery files, and the link its client has stops working" : "raw files"}.` : ""}`,
      confirmLabel: "Delete forever", danger: true,
    }))) return;
    setBusy(i.id);
    const r = await sendJson("POST", `/google-drive/accounts/${accountId}/storage/remove`, { folderId: i.id, permanent }, 2 * 60_000);
    setBusy(null);
    if (r.status >= 200 && r.status < 300) {
      // What was really removed is what the server counted just then; how much space is free, only Google knows.
      const b = Number(r.data?.bytes ?? NaN), n = Number(r.data?.files ?? NaN), what = Number.isFinite(b) && Number.isFinite(n) ? ` (${sizeText(b)} in ${plural(n, "file")})` : "";
      notify(permanent ? `“${i.name}” is deleted from Google Drive${what}.` : `“${i.name}” is in Drive's trash${what}. It still takes space until the trash is emptied.`);
      setAsking(null); setGone(g => [...g, i.id]);
    } else notify(r.status ? (r.status < 500 && r.message) || "The folder was not removed. Please try again." : "No answer came, so it is not known if the folder was removed. The list is read again: look there before you try again.", { error: true });
    // Every number here is read again from Google; nothing is worked out on this page.
    setGen(g => g + 1); onChanged();
  }

  const used = data?.account.usedBytes ?? 0, total = data?.account.totalBytes ?? 0, pct = total ? Math.min(100, Math.round((used / total) * 100)) : 0, part = !!data?.truncated;
  const zero = (b: number) => (b > 0 ? sizeText(b) : "0 GB"), least = (b: number) => (part ? `At least ${zero(b)}` : zero(b));
  const other = Math.max(0, used - (data?.totals.bytes ?? 0));
  const chip = (id: Filter, label: string) => (counts[id] > 0 || id === "all") && (
    <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}
      className={cn("h-9 px-3.5 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5 flex-shrink-0 transition-colors", filter === id ? "bg-[#7D5CEF] text-white" : "bg-white text-[#4A4658] hover:bg-[#EEEBF4]")}>
      {label}<span className={cn("tabular-nums", filter === id ? "opacity-85" : "text-[#6B6680]")}>{counts[id]}</span>
    </button>
  );

  return (
    <DocDrawer onClose={onClose} icon={HardDrive} color="violet" title="Manage storage" sub={email} label={`Manage storage of ${email}`}>
      {!data && got.state !== "error" && (
        <div className="py-16 flex flex-col items-center text-center gap-3">
          <Loader2 className="w-6 h-6 animate-spin text-[#7D5CEF]" />
          <p className="text-sm font-semibold text-[#17151F]">Reading this Drive…</p>
          <p className="text-[13px] text-[#6B6680] max-w-[300px]">A Drive with many files can take a minute. Nothing is changed while it is read.</p>
        </div>
      )}
      {!data && got.state === "error" && (
        <div className="py-14 flex flex-col items-center text-center gap-3">
          <AlertTriangle className="w-6 h-6 text-[#C2304F]" />
          <p className="text-sm font-semibold text-[#17151F] max-w-[320px]">{got.why || "This Drive could not be read. Check your internet and try again."}</p>
          <button type="button" onClick={got.retry} className="h-10 px-4 rounded-full bg-[#7D5CEF] text-white text-sm font-bold inline-flex items-center gap-1.5"><RotateCcw className="w-4 h-4" />Try again</button>
        </div>
      )}
      {data && (
        <>
          {old && (got.state === "error" ? <NotFresh what="This Drive could not be read again, so the sizes below are from before." onRetry={again} />
            : <p role="status" className="rounded-[16px] bg-white px-4 py-3 text-[13px] text-[#4A4658] flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin text-[#7D5CEF]" aria-hidden />Reading this Drive again. The sizes below are from before.</p>)}
          {!old && behind && <NotFresh what="Google has not taken the removed folder out of its numbers yet. That can take a few minutes." onRetry={again} />}
          {!old && data.account.fresh === false && <NotFresh what="Google did not say how full this Drive is now. The space used is the last one we know." onRetry={again} />}
          <DocCard>
            <p className="text-[13px] text-[#6B6680]">Used in this Drive</p>
            <p className="text-[22px] font-extrabold tracking-[-0.02em] text-[#17151F] tabular-nums">{zero(used)}{total > 0 && <span className="text-[14px] font-semibold text-[#6B6680]"> of {sizeText(total)}</span>}</p>
            <div className="mt-2.5 h-2 bg-[#EEEBF4] rounded-full overflow-hidden" role="img" aria-label={`${pct}% used`}>
              <div className={cn("h-full rounded-full", pct > 85 ? "bg-[#C2304F]" : "bg-[#7D5CEF]")} style={{ width: `${pct}%` }} />
            </div>
            <dl className="mt-4 space-y-2 text-[13.5px]">
              {([
                ["This studio's program folders", `${least(data.totals.bytes)} · ${part ? "at least " : ""}${plural(data.totals.folders, "folder")}`, ""],
                ["Programs that were deleted", least(data.totals.deletedPrograms), data.totals.deletedPrograms ? "text-[#C2304F]" : ""],
                ["Folders no program uses", least(data.totals.noProgram), data.totals.noProgram ? "text-[#9A5B00]" : ""],
                ["Everything else in this Drive", part || behind || data.account.fresh === false ? "Not known" : zero(other), ""],
              ] as const).map(([k, v, tone]) => (
                <div key={k} className="flex items-baseline justify-between gap-3">
                  <dt className="text-[#4A4658]">{k}</dt>
                  <dd className={cn("font-bold tabular-nums text-right", tone || "text-[#17151F]")}>{v}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-[12.5px] leading-[18px] text-[#6B6680]">&ldquo;Everything else&rdquo; is your own files, Gmail and Google Photos, and what is in Drive&apos;s trash.<Hint text="StuPanel cannot see or remove those; open Google Drive to clear them." /></p>
          </DocCard>

          {(data.shared || data.truncated) && (
            <div className="rounded-[16px] bg-[#FFF6E5] px-4 py-3 text-[13px] leading-5 text-[#7A4A00] space-y-1.5">
              {data.shared && <p>This Google account is also connected to another studio. Only folders that one of this studio&apos;s programs uses are shown here.</p>}
              {data.truncated && <p>This Drive has more files than could be counted in one go, so some folders can be missing here and the sizes can be smaller than they are.</p>}
            </div>
          )}

          <div>
            <div className="flex gap-1.5 overflow-x-auto pb-2 -mx-1 px-1" role="group" aria-label="Show">
              {chip("all", "All")}{chip("deleted", "Program deleted")}{chip("none", "No program")}{chip("delivery", "Delivery")}{chip("raw", "Raw files")}
            </div>
            {shown.length === 0 ? (
              <div className="bg-white rounded-[20px] py-10 px-5 text-center">
                <FolderOpen className="w-6 h-6 mx-auto text-[#A29DB3]" />
                <p className="mt-2 text-sm font-semibold text-[#17151F]">{items.length ? "No folder of this kind" : part ? "No program folder in the part that could be read" : old || behind ? "No other folder in what was read before" : "StuPanel keeps nothing in this Drive"}</p>
                {!items.length && !part && !old && <p className="mt-1 text-[13px] text-[#6B6680]">Program folders show here once files are delivered or raw files are uploaded.</p>}
              </div>
            ) : (
              <ul className="bg-white rounded-[20px] divide-y divide-[#EEEBF4] overflow-hidden">
                {shown.map(i => {
                  const live = !!i.program && !i.program.deleted, open = asking === i.id;
                  return (
                    <li key={i.id} className="px-4 py-3.5">
                      <div className="flex items-start gap-3">
                        <div className="flex-1 min-w-0">
                          <p className="text-[14px] font-bold text-[#17151F] break-words">{i.name}</p>
                          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[12.5px]">
                            <span className="h-[22px] px-2 rounded-full bg-[#F5F3FA] text-[#4A4658] font-semibold inline-flex items-center">{KIND[i.kind]}</span>
                            {!i.program ? <span className="h-[22px] px-2 rounded-full bg-[#FFF1D6] text-[#7A4A00] font-semibold inline-flex items-center">No program uses it</span>
                              : i.program.deleted ? <span className="h-[22px] px-2 rounded-full bg-[#FDECEF] text-[#A3243F] font-semibold inline-flex items-center">Program deleted</span>
                              : <span className="h-[22px] px-2 rounded-full bg-[#E3F6EC] text-[#14663F] font-semibold inline-flex items-center">In use</span>}
                          </p>
                          {i.program && <p className="mt-1 text-[12.5px] leading-[18px] text-[#6B6680] break-words">{programText(i.program)}</p>}
                        </div>
                        <div className="text-right flex-shrink-0">
                          <p className="text-[14px] font-extrabold text-[#17151F] tabular-nums">{part ? least(i.bytes) : sizeText(i.bytes)}</p>
                          <p className="text-[12px] text-[#6B6680] tabular-nums">{part && "at least "}{plural(i.files, "file")}</p>
                        </div>
                      </div>
                      {!open ? (
                        <div className="mt-2.5 flex flex-wrap gap-2">
                          <a href={i.url} target="_blank" rel="noopener noreferrer" className="h-9 px-3.5 rounded-full bg-[#F5F3FA] text-[#17151F] text-[12.5px] font-semibold inline-flex items-center gap-1.5 hover:bg-[#EEEBF4]"><ExternalLink className="w-3.5 h-3.5" />Open in Drive</a>
                          <button type="button" onClick={() => setAsking(i.id)} className="h-9 px-3.5 rounded-full bg-[#FDECEF] text-[#C2304F] text-[12.5px] font-semibold inline-flex items-center gap-1.5 hover:opacity-90"><Trash2 className="w-3.5 h-3.5" />Remove</button>
                        </div>
                      ) : (
                        <div className="mt-3 rounded-[16px] bg-[#F9F7FD] p-3.5 sp-reveal">
                          <p className="text-[13px] font-bold text-[#17151F]">Remove this folder from Google Drive?</p>
                          <p className="mt-1 text-[12.5px] leading-[18px] text-[#4A4658]">
                            {live ? <><span className="font-semibold text-[#A3243F]">{programText(i.program!)}</span> is still in StuPanel and loses its {i.kind === "delivery" ? "delivery files. The link its client has stops working." : "raw files."}</>
                              : i.program ? <>Its program ({programText(i.program)}) was deleted in StuPanel, so nothing in StuPanel uses these files.</>
                              : <>No program in StuPanel uses this folder. Open it in Drive first if you are not sure what is inside.</>}
                          </p>
                          <div className="mt-3 flex flex-col gap-2">
                            <button type="button" disabled={!!busy || old} onClick={() => void remove(i, false)} className="min-h-[44px] px-3.5 py-2 rounded-[14px] bg-white border border-[#E6E1F0] text-left hover:bg-[#F5F3FA] disabled:opacity-50">
                              <span className="block text-[13px] font-bold text-[#17151F]">Move to Drive&apos;s trash</span>
                              <span className="block text-[12px] leading-[17px] text-[#6B6680]">Can be brought back in Google Drive for 30 days. The space is free only after that, or when you empty the trash there.</span>
                            </button>
                            <button type="button" disabled={!!busy || old} onClick={() => void remove(i, true)} className="min-h-[44px] px-3.5 py-2 rounded-[14px] bg-white border border-[#F3C2CC] text-left hover:bg-[#FDECEF] disabled:opacity-50">
                              <span className="block text-[13px] font-bold text-[#C2304F]">Delete forever{i.bytes > 0 && <> · {part && "at least "}{sizeText(i.bytes)}</>}</span>
                              <span className="block text-[12px] leading-[17px] text-[#6B6680]">Cannot be undone. You are asked once more before it happens.</span>
                            </button>
                            <button type="button" disabled={busy === i.id} onClick={() => setAsking(null)} className="h-10 rounded-full text-[13px] font-semibold text-[#4A4658] hover:bg-[#EEEBF4] inline-flex items-center justify-center gap-1.5">{busy === i.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}Keep it</button>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </>
      )}
    </DocDrawer>
  );
}
