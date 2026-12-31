"use client";

/**
 * A studio's StuPanel Storage: how much is used, the last paid day and what happens after it (Faisal 2-DEC-2026).
 * Data: GET /storage. Warns a week before the end, in plain words, so files are never lost by surprise.
 */
import Link from "next/link";
import { AlertTriangle, CalendarClock, MessageCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export type StorageStatus = {
  enabled: boolean; limitBytes: number; usedBytes: number;
  endsAt: string | null; lastDay: string | null; daysLeft: number | null; ended: boolean;
  /** After the end: what is not deleted yet. */
  cleaning?: { files: number; previews: number };
};

const size = (b: number) => (b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(b >= 10 * 1024 ** 3 ? 0 : 1)} GB` : `${Math.max(0, Math.round(b / 1024 ** 2))} MB`);
export const fmtLastDay = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

export function StoragePlanCard({ s }: { s: StorageStatus }) {
  if (s.ended) {
    const left = !!s.cleaning && s.cleaning.files + s.cleaning.previews > 0;
    return (
      <div className="rounded-[18px] bg-[#FDECEF] px-4 py-3.5 flex gap-3">
        <AlertTriangle className="w-4 h-4 text-[#B32A49] flex-shrink-0 mt-0.5" />
        <div className="text-[13px] leading-relaxed text-[#7A1B31]">
          <b>Your StuPanel Storage has ended</b>{s.lastDay ? ` (last day ${fmtLastDay(s.lastDay)})` : ""}. {left ? "Its files are being deleted, clients can no longer download them" : "Its files were deleted"} and uploads are off.
          <Link href="/support" className="ml-1 font-semibold underline">Message StuPanel to start again</Link>
        </div>
      </div>
    );
  }
  if (!s.enabled) return null;
  const pct = s.limitBytes ? Math.min(100, Math.round((s.usedBytes / s.limitBytes) * 100)) : 0;
  const soon = s.daysLeft !== null && s.daysLeft <= 7;
  const full = pct >= 90;
  return (
    <div className={cn("rounded-[20px] bg-white p-4 shadow-[0_1px_2px_rgba(22,18,40,.06)] space-y-3", soon && "ring-1 ring-[#F2C98A]")}>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[14.5px] font-bold text-[#17151F]">Your storage</p>
        <p className="text-[13px] text-[#4A4658] tabular-nums"><b className="text-[#17151F]">{size(s.usedBytes)}</b> of {size(s.limitBytes)} used</p>
      </div>
      <div className="h-2 rounded-full bg-[#EEEBF4] overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Storage used">
        <div className={cn("h-full rounded-full transition-[width] duration-700", full ? "bg-[#C2304F]" : "bg-[#7D5CEF]")} style={{ width: `${Math.max(2, pct)}%` }} />
      </div>
      {s.lastDay ? (
        <p className={cn("flex items-start gap-2 text-[13px] leading-relaxed", soon ? "text-[#8A4F00]" : "text-[#5E5A72]")}>
          <CalendarClock className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>
            Paid until <b className="text-[#17151F]">{fmtLastDay(s.lastDay)}</b>
            {s.daysLeft !== null && <> · {s.daysLeft <= 1 ? "today is the last day" : `${s.daysLeft} days left`}</>}.
            {soon ? " After that day every file here is deleted and clients cannot download them. Renew now to keep them." : " Files are deleted after the last paid day unless you renew."}
          </span>
        </p>
      ) : (
        <p className="text-[13px] text-[#5E5A72]">No end date set.</p>
      )}
      {full && <p className="text-[13px] text-[#B32A49]">Almost full. When it is full, uploads stop: delete old files or ask for more space.</p>}
      {soon && (
        <Link href="/support" className="h-10 rounded-full bg-[#16141D] text-white text-[13.5px] font-semibold flex items-center justify-center gap-2">
          <MessageCircle className="w-4 h-4" />Renew — message StuPanel
        </Link>
      )}
    </div>
  );
}
