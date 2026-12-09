"use client";

/**
 * Settings → Integrations → Manage storage (Faisal 8-DEC-2026): what this studio keeps in one connected Google Drive,
 * program by program, biggest first — with the folders whose program was deleted or that no program uses — and a way
 * to remove a folder that says first which program loses it. Only folders StuPanel made are listed.
 */
import { Hint } from "@/components/ui/hint";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, ExternalLink, FolderOpen, HardDrive, Loader2, RotateCcw, Trash2 } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { askConfirm, notify } from "@/components/feedback";
import { cn } from "@/lib/utils";
import { DocCard, DocDrawer } from "@/components/ui/doc-drawer";

type Program = { id: string; number: string; title: string; client: string; date: string | null; deleted: boolean };
type Item = { id: string; name: string; url: string; kind: "delivery" | "raw"; bytes: number; files: number; program: Program | null };
type Overview = {
  account: { id: string; email: string; usedBytes: number; totalBytes: number };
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
const KIND = { delivery: "Delivery", raw: "Raw files" } as const;

export function DriveStorage({ accountId, email, onClose, onChanged }: { accountId: string; email: string; onClose: () => void; onChanged: () => void }) {
  const [data, setData] = useState<Overview | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setState("loading");
    try {
      const r = await apiFetch(`${API}/google-drive/accounts/${accountId}/storage`);
      const d = await r.json().catch(() => null);
      if (!r.ok || !d) { setError((Array.isArray(d?.message) ? d.message[0] : d?.message) || "Couldn't read this Drive. Please try again."); setState("error"); return; }
      setData(d); setState("ready");
    } catch { setError("Couldn't read this Drive. Check your internet and try again."); setState("error"); }
  }, [accountId]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  const items = useMemo(() => data?.items ?? [], [data]);
  const counts = useMemo(() => ({
    all: items.length, deleted: items.filter(i => i.program?.deleted).length, none: items.filter(i => !i.program).length,
    delivery: items.filter(i => i.kind === "delivery").length, raw: items.filter(i => i.kind === "raw").length,
  }), [items]);
  const shown = items.filter(i => filter === "all" || (filter === "deleted" ? !!i.program?.deleted : filter === "none" ? !i.program : i.kind === filter));

  async function remove(i: Item, permanent: boolean) {
    const live = i.program && !i.program.deleted;
    if (permanent && !(await askConfirm({
      title: `Delete “${i.name}” forever?`,
      message: `${sizeText(i.bytes)} in ${plural(i.files, "file")} will be gone from Google Drive for good. This cannot be undone.${live ? `\n\n${programText(i.program!)} loses its ${i.kind === "delivery" ? "delivery files, and the link its client has stops working" : "raw files"}.` : ""}`,
      confirmLabel: "Delete forever", danger: true,
    }))) return;
    setBusy(i.id);
    try {
      const r = await apiFetch(`${API}/google-drive/accounts/${accountId}/storage/remove`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ folderId: i.id, permanent }) });
      const d = await r.json().catch(() => null);
      if (!r.ok) { notify((Array.isArray(d?.message) ? d.message[0] : d?.message) || "Couldn't remove the folder", { error: true }); return; }
      notify(permanent ? (i.bytes > 0 ? `Deleted. ${sizeText(i.bytes)} is free again.` : "Deleted.") : "Moved to Drive's trash. The space is free when the trash is emptied.");
      setAsking(null);
      setData(o => (o ? {
        ...o, items: o.items.filter(x => x.id !== i.id),
        account: { ...o.account, usedBytes: permanent ? Math.max(0, o.account.usedBytes - i.bytes) : o.account.usedBytes },
        totals: { ...o.totals, bytes: o.totals.bytes - i.bytes, folders: o.totals.folders - 1, deletedPrograms: o.totals.deletedPrograms - (i.program?.deleted ? i.bytes : 0), noProgram: o.totals.noProgram - (i.program ? 0 : i.bytes) },
      } : o));
      onChanged();
    } catch { notify("Couldn't remove the folder. Check your internet and try again.", { error: true }); }
    finally { setBusy(null); }
  }

  const used = data?.account.usedBytes ?? 0, total = data?.account.totalBytes ?? 0, pct = total ? Math.min(100, Math.round((used / total) * 100)) : 0;
  const other = Math.max(0, used - (data?.totals.bytes ?? 0));
  const chip = (id: Filter, label: string) => (counts[id] > 0 || id === "all") && (
    <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}
      className={cn("h-9 px-3.5 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5 flex-shrink-0 transition-colors", filter === id ? "bg-[#7D5CEF] text-white" : "bg-white text-[#4A4658] hover:bg-[#EEEBF4]")}>
      {label}<span className={cn("tabular-nums", filter === id ? "opacity-85" : "text-[#6B6680]")}>{counts[id]}</span>
    </button>
  );

  return (
    <DocDrawer onClose={onClose} icon={HardDrive} color="violet" title="Manage storage" sub={email} label={`Manage storage of ${email}`}>
      {state === "loading" && (
        <div className="py-16 flex flex-col items-center text-center gap-3">
          <Loader2 className="w-6 h-6 animate-spin text-[#7D5CEF]" />
          <p className="text-sm font-semibold text-[#17151F]">Reading this Drive…</p>
          <p className="text-[13px] text-[#6B6680] max-w-[300px]">A Drive with many files can take a minute. Nothing is changed while it is read.</p>
        </div>
      )}
      {state === "error" && (
        <div className="py-14 flex flex-col items-center text-center gap-3">
          <AlertTriangle className="w-6 h-6 text-[#C2304F]" />
          <p className="text-sm font-semibold text-[#17151F] max-w-[320px]">{error}</p>
          <button type="button" onClick={() => void load()} className="h-10 px-4 rounded-full bg-[#7D5CEF] text-white text-sm font-bold inline-flex items-center gap-1.5"><RotateCcw className="w-4 h-4" />Try again</button>
        </div>
      )}
      {state === "ready" && data && (
        <>
          <DocCard>
            <p className="text-[13px] text-[#6B6680]">Used in this Drive</p>
            <p className="text-[22px] font-extrabold tracking-[-0.02em] text-[#17151F] tabular-nums">{sizeText(used)} <span className="text-[14px] font-semibold text-[#6B6680]">of {sizeText(total)}</span></p>
            <div className="mt-2.5 h-2 bg-[#EEEBF4] rounded-full overflow-hidden" role="img" aria-label={`${pct}% used`}>
              <div className={cn("h-full rounded-full", pct > 85 ? "bg-[#C2304F]" : "bg-[#7D5CEF]")} style={{ width: `${pct}%` }} />
            </div>
            <dl className="mt-4 space-y-2 text-[13.5px]">
              {([
                ["This studio's program folders", `${sizeText(data.totals.bytes)} · ${plural(data.totals.folders, "folder")}`, ""],
                ["Programs that were deleted", sizeText(data.totals.deletedPrograms), data.totals.deletedPrograms ? "text-[#C2304F]" : ""],
                ["Folders no program uses", sizeText(data.totals.noProgram), data.totals.noProgram ? "text-[#9A5B00]" : ""],
                ["Everything else in this Drive", sizeText(other), ""],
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
              {data.truncated && <p>This Drive has more files than could be counted in one go, so some sizes are smaller than the truth.</p>}
            </div>
          )}

          <div>
            <div className="flex gap-1.5 overflow-x-auto pb-2 -mx-1 px-1" role="group" aria-label="Show">
              {chip("all", "All")}{chip("deleted", "Program deleted")}{chip("none", "No program")}{chip("delivery", "Delivery")}{chip("raw", "Raw files")}
            </div>
            {shown.length === 0 ? (
              <div className="bg-white rounded-[20px] py-10 px-5 text-center">
                <FolderOpen className="w-6 h-6 mx-auto text-[#A29DB3]" />
                <p className="mt-2 text-sm font-semibold text-[#17151F]">{items.length ? "No folder of this kind" : "StuPanel keeps nothing in this Drive yet"}</p>
                {!items.length && <p className="mt-1 text-[13px] text-[#6B6680]">Program folders show here once files are delivered or raw files are uploaded.</p>}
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
                          <p className="text-[14px] font-extrabold text-[#17151F] tabular-nums">{sizeText(i.bytes)}</p>
                          <p className="text-[12px] text-[#6B6680] tabular-nums">{plural(i.files, "file")}</p>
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
                            <button type="button" disabled={busy === i.id} onClick={() => void remove(i, false)} className="min-h-[44px] px-3.5 py-2 rounded-[14px] bg-white border border-[#E6E1F0] text-left hover:bg-[#F5F3FA] disabled:opacity-50">
                              <span className="block text-[13px] font-bold text-[#17151F]">Move to Drive&apos;s trash</span>
                              <span className="block text-[12px] leading-[17px] text-[#6B6680]">Can be brought back in Google Drive for 30 days. The space is free only after that, or when you empty the trash there.</span>
                            </button>
                            <button type="button" disabled={busy === i.id} onClick={() => void remove(i, true)} className="min-h-[44px] px-3.5 py-2 rounded-[14px] bg-white border border-[#F3C2CC] text-left hover:bg-[#FDECEF] disabled:opacity-50">
                              <span className="block text-[13px] font-bold text-[#C2304F]">Delete forever{i.bytes > 0 && <> · frees {sizeText(i.bytes)} now</>}</span>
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
