"use client";

/**
 * "Created by Rafi, 12 Dec 2026" on a program, client, quote, invoice, agreement or lead, with its history for the
 * owner (and a manager the owner allowed). Quiet: nothing shows until the answer is here, nothing at all if it fails.
 */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronRight, History } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { fmtDate, localDateStr } from "@/lib/format";
import { DocCard, DocDrawer } from "@/components/ui/doc-drawer";
import { clock, type ActivityItem, type ActivityWho } from "@/lib/activity";
import { ActivityLine, WhoFace } from "./activity-line";

type Rec = { createdAt: string; createdBy: ActivityWho | null; from: string | null; canSee: boolean; more: boolean; lines: ActivityItem[] };
type Kind = "booking" | "client" | "quote" | "invoice" | "contract" | "lead";

/** `version`: anything that changes when the record was saved, so the history is asked for again. */
export function RecordHistory({ type, id, className, version }: { type: Kind; id: string; className?: string; version?: string | number }) {
  const [d, setD] = useState<Rec | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let on = true;
    // The line is written just after a save: a short wait, so it is in the list.
    const t = setTimeout(() => {
      apiFetch(`${API}/activity/record/${type}/${id}`).then(r => (r.ok ? r.json() : null)).then(x => { if (on && x) setD(x); }).catch(() => {});
    }, version === undefined ? 0 : 400);
    return () => { on = false; clearTimeout(t); };
  }, [type, id, version]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); } };
    window.addEventListener("keydown", k, true); return () => window.removeEventListener("keydown", k, true);
  }, [open]);
  if (!d) return null;
  const made = d.createdBy
    ? <>Created by <b className="font-semibold text-[#17151F]">{d.createdBy.name}</b></>
    : d.from === "website" ? <>Came from <b className="font-semibold text-[#17151F]">your website</b></> : <>Created</>;
  const line = (
    <>
      {d.createdBy ? <WhoFace who={d.createdBy} size={24} /> : <History className="w-4 h-4 flex-shrink-0 text-[#6B6680]" />}
      <span className="min-w-0 text-left">{made} <span className="text-[#6B6680] whitespace-nowrap">· {fmtDate(d.createdAt)}</span></span>
    </>
  );
  return (
    <div className={cn("sp-fade-in", className)}>
      {d.canSee ? (
        <button type="button" onClick={() => setOpen(true)} className="w-full min-h-[40px] flex items-center gap-2 text-[13px] text-[#4A4658] rounded-[12px] hover:bg-[#F5F3FA] -mx-2 px-2 transition-colors" style={{ width: "calc(100% + 16px)" }}>
          {line}<span className="ml-auto flex-shrink-0 inline-flex items-center font-semibold text-[#5B3FD0]">History<ChevronRight className="w-4 h-4" /></span>
        </button>
      ) : <p className="min-h-[32px] flex items-center gap-2 text-[13px] text-[#4A4658]">{line}</p>}
      {/* On the page itself: inside a glass card a drawer would open within the card. */}
      {open && createPortal((
        <DocDrawer onTop onClose={() => setOpen(false)} icon={History} color="ink" title="History" sub="Who did what, newest first">
          <DocCard flush>
            <ul className="divide-y divide-[#EEEBF4]">
              {d.lines.map(i => <ActivityLine key={i.id} i={i} here={id} showDate={i.at.slice(0, 4) === localDateStr().slice(0, 4) ? fmtDate(i.at).replace(/ \d{4}$/, "") : fmtDate(i.at)} />)}
              <li className="flex items-center gap-3 px-4 sm:px-5 py-3.5 text-[13.5px] text-[#4A4658]">
                {d.createdBy ? <WhoFace who={d.createdBy} /> : <span className="w-10 h-10 rounded-full bg-[#F1EFF5] flex items-center justify-center flex-shrink-0"><History className="w-4 h-4 text-[#6B6680]" /></span>}
                <span>{made}<span className="block text-[#6B6680]">{fmtDate(d.createdAt)}, {clock(d.createdAt)}</span></span>
              </li>
            </ul>
          </DocCard>
          <p className="px-1 text-[13px] text-[#6B6680] leading-relaxed">{d.more ? "The newest 50 are here. " : ""}Changes are written since 22 Dec 2026 and kept for one year.</p>
        </DocDrawer>
      ), document.body)}
    </div>
  );
}
