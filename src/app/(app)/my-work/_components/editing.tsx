"use client";

/** The owner's own editing. They are the one who checks, so "Mark done" finishes it: nothing waits for approval. */
import { ProgramTypeText } from "@/components/program-type";
import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, ChevronRight, Film, Loader2 } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { fmtDate } from "@/lib/format";
import { askConfirm, notify } from "@/components/feedback";
import { DateBox } from "@/components/ui/apple";
import { Chip, Empty, card } from "@/components/ui/profile-page";
import { NotLoaded } from "@/components/ui/section-state";
import { isRec, nums, usePages, type Read } from "@/lib/use-section";
import type { EditJob, MyWork } from "@/lib/my-work";

type Done = { rows: EditJob[]; total: number; pages: number };
const readDone: Read<Done> = v => (nums(v, ["total", "pages"]) && Array.isArray(v.rows) && v.rows.every(r => isRec(r) && typeof r.id === "string" && Array.isArray(r.items)) ? v as unknown as Done : null);
const lastDone = (p: Done) => p.pages;
const gap = (from: string, to: string) => Math.round((Date.parse(to.slice(0, 10)) - Date.parse(from.slice(0, 10))) / 86400000);
const what = (e: EditJob) => e.items.join(", ") || (e.role === "photo_editor" ? "Photo editing" : "Video editing");
const waiting = (e: EditJob) => e.status === "assigned" && !e.start.open && !!e.start.from;

export function DueChip({ e, today }: { e: EditJob; today: string }) {
  if (waiting(e)) return <Chip tone="grey">After the shoot</Chip>;
  if (!e.due) return <Chip tone="blue">{e.status === "assigned" ? "To start" : "In progress"}</Chip>;
  const n = gap(today, e.due);
  return <Chip tone={n < 0 ? "red" : n <= 3 ? "amber" : "grey"}>{n < 0 ? `${-n} ${n === -1 ? "day" : "days"} late` : n === 0 ? "Due today" : `${n} ${n === 1 ? "day" : "days"} left`}</Chip>;
}

export function Editing({ d, old, reload }: { d: MyWork; /** What is shown is from before. */ old: boolean; reload: () => Promise<unknown> }) {
  const [busy, setBusy] = useState("");
  /** Goes up when a job is finished: the finished ones are asked for again. */
  const [gen, setGen] = useState(0);
  const past = usePages(`${API}/my-work/editing/done`, readDone, lastDone, gen);
  // A job finished while the pages were read moves one place: each is shown once.
  const done = past.data && [...new Map(past.data.flatMap(p => p.rows).map(r => [r.id, r])).values()], total = past.data?.[past.data.length - 1]?.total ?? 0;
  const todo = d.editing.filter(e => e.status !== "delivered").sort((a, b) => Number(waiting(a)) - Number(waiting(b)) || String(a.due ?? "9999").localeCompare(String(b.due ?? "9999")));

  async function finish(e: EditJob) {
    if (!(await askConfirm({ title: `Mark ${what(e)} done?`, message: `${e.program}. When every editor on the program is done, it moves to Ready to deliver.`, confirmLabel: "Mark done", cancelLabel: "Not yet" }))) return;
    setBusy(e.id);
    try {
      const r = await apiFetch(`${API}/member/editing/${e.id}/complete`, { method: "POST" });
      const x = await r.json().catch(() => ({}));
      if (!r.ok) notify((Array.isArray(x.message) ? x.message[0] : x.message) || "Couldn't save. Please try again.", { error: true });
      else { notify(x.programReady ? "Done. The program is ready to deliver." : x.waitingOn > 0 ? `Done. ${x.waitingOn} more ${x.waitingOn === 1 ? "editor is" : "editors are"} still working on it.` : "Done"); setGen(g => g + 1); }
      await reload();
    } catch { notify("No answer came, so it is not known if it was saved. Look at the list again.", { error: true }); setGen(g => g + 1); await reload(); }
    finally { setBusy(""); }
  }

  if (!d.editing.length) return <Empty icon={Film} title="No editing given to you" text="Choose yourself as the editor in a program's Editing tab, and the work shows here." />;
  return (
    <div>
      <section className={cn(card, "mb-5 overflow-hidden")} aria-label="To edit">
        <div className="px-5 pt-4 pb-3">
          <h2 className="text-[17px] font-bold text-[#17151F]">To edit</h2>
          <p className="text-[13.5px] text-[#6B6680] mt-0.5">Nobody has to check your work. When you mark it done, it is finished.</p>
        </div>
        {todo.length === 0 ? <p className="px-5 pb-5 text-[14px] text-[#4A4658]">All your editing is done.</p> : (
          <div className="divide-y divide-[#EEEBF4] border-t border-[#EEEBF4]">
            {todo.map(e => (
              <div key={e.id} className="px-5 py-3.5 flex flex-wrap items-center gap-x-4 gap-y-3">
                <Link href={`/my-work/editing/${e.id}`} className="flex-1 min-w-[230px] flex items-center gap-3.5 group">
                  <DateBox date={e.due} />
                  <span className="min-w-0">
                    <span className="block text-[15px] font-semibold text-[#17151F] group-hover:underline underline-offset-2">{what(e)}</span>
                    <span className="block text-[13px] text-[#6B6680]"><ProgramTypeText name={e.typeName} />{e.program}{waiting(e) ? `. Opens on ${fmtDate(e.start.from)}` : ""}</span>
                  </span>
                </Link>
                <span className="max-sm:ml-[62px]"><DueChip e={e} today={d.today} /></span>
                {!waiting(e) && (
                  <span className="flex gap-2 w-full sm:w-auto">
                    <Link href={`/my-work/editing/${e.id}?tab=raw`} className="sp-press flex-1 sm:flex-none h-11 px-4 rounded-full bg-[#F1EFF6] hover:bg-[#E9E6F0] text-[14px] font-semibold text-[#17151F] inline-flex items-center justify-center">Raw files</Link>
                    <button type="button" onClick={() => finish(e)} disabled={!!busy || old} className="sp-press flex-1 sm:flex-none h-11 px-5 rounded-full bg-[#7D5CEF] hover:bg-[#6B4AE0] disabled:opacity-60 text-white text-[14px] font-semibold inline-flex items-center justify-center gap-2">{busy === e.id && <Loader2 className="w-4 h-4 animate-spin" />}Mark done</button>
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
      {past.state === "error" && <div className={cn(card, "mb-5")}><NotLoaded what="The editing you finished did not load." onRetry={past.retry} /></div>}
      {past.state === "loading" && <div role="status" aria-label="Loading what you finished" className="py-6 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-[#A29DB3]" /></div>}
      {done && done.length > 0 && (
        <section className={cn(card, "mb-5 overflow-hidden")} aria-label="Done">
          <h2 className="px-5 pt-4 pb-3 text-[17px] font-bold text-[#17151F]">Done</h2>
          <div className="divide-y divide-[#EEEBF4] border-t border-[#EEEBF4]">
            {done.map(e => (
              <Link key={e.id} href={`/my-work/editing/${e.id}`} className="flex items-center gap-3.5 px-5 py-3 hover:bg-[#F7F5FB] transition-colors">
                <CheckCircle2 className="w-6 h-6 text-[#1F8A5B] flex-shrink-0" aria-hidden />
                <span className="flex-1 min-w-0"><span className="block text-[15px] font-semibold text-[#17151F] truncate">{what(e)}</span><span className="block text-[13px] text-[#6B6680] truncate">{e.program}{e.finishedAt ? `, ${fmtDate(e.finishedAt)}` : ""}</span></span>
                <ChevronRight className="w-4 h-4 text-[#A29DB3]" aria-hidden />
              </Link>
            ))}
          </div>
          {past.more === "error" && <NotLoaded what="The older ones did not load." onRetry={past.showMore} className="py-4 border-t border-[#EEEBF4]" />}
          {(past.more === "can" || past.more === "loading") && <button type="button" onClick={past.showMore} disabled={past.more === "loading"} className="w-full h-12 border-t border-[#EEEBF4] text-[14px] font-semibold text-[#5B3FD0] hover:bg-[#F7F5FB] disabled:opacity-60">{past.more === "loading" ? "Loading…" : `Show more (${done.length} of ${total})`}</button>}
        </section>
      )}
    </div>
  );
}
