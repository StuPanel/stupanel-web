"use client";

/** What the bell and the Notifications page say when something is not known, not fresh or not saved. */
import { CheckCheck } from "lucide-react";
import { NotFresh } from "@/components/ui/section-state";
import type { useNotifications } from "@/lib/notifications";

type N = ReturnType<typeof useNotifications>;
const many = (n: number) => n.toLocaleString("en-US");

export function NotifTrouble({ n, className }: { n: N; className?: string }) {
  const say = [
    n.failed && n.here && "The list could not be read again. What you see is from before.",
    n.missing.length > 0 && `Not everything could be read. Missing now: ${n.missing.join(", ")}.`,
    n.marksFailed && (n.known ? "Which ones you have read could not be read again." : "Which ones you have read is not known now."),
  ].filter(Boolean).join(" ");
  return (
    <>
      {say && <NotFresh className={className} what={say} onRetry={() => void n.refresh()} busy={n.busy} />}
      {n.unsaved > 0 && <NotFresh className={className} what={`${n.unsaved === 1 ? "1 mark is" : `${many(n.unsaved)} marks are`} not saved yet, so other devices do not show ${n.unsaved === 1 ? "it" : "them"}. It is tried again by itself.`} onRetry={n.saveAgain} action="Save again" />}
    </>
  );
}

/** Nothing to show. "All caught up" only when everything was really read. */
export function NotifEmpty({ n, unreadOnly, onShowAll, className }: { n: N; unreadOnly: boolean; onShowAll: () => void; className?: string }) {
  const sure = !n.failed && !n.missing.length && (!unreadOnly || n.known);
  return (
    <div className={className}>
      {sure && <div className="w-12 h-12 rounded-full bg-[#E7F5EE] flex items-center justify-center mx-auto mb-3"><CheckCheck className="w-6 h-6 text-[#1F8A5B]" /></div>}
      <p className="text-[15px] font-semibold text-[#17151F]">{!sure ? "Nothing in the parts that could be read" : unreadOnly ? "No unread notifications" : "All caught up"}</p>
      <p className="mt-1 text-[13px] text-[#6B6680]">{sure ? "New things that need you will show here." : "There may be more. Load it again in a moment."}</p>
      {unreadOnly && n.items.length > 0 && <button type="button" onClick={onShowAll} className="mt-4 h-10 px-5 rounded-full bg-[#F1EFF6] hover:bg-[#E8E4F2] text-[13.5px] font-semibold text-[#17151F]">Show all {many(n.items.length)}</button>}
    </div>
  );
}
