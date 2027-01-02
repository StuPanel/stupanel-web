"use client";

/**
 * Notifications page → Notices from StuPanel. Computer: the list on the left, the notice open on the right.
 * Phone: the list; tapping one opens it in a sheet.
 */
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCheck, Megaphone } from "lucide-react";
import { CARD_SHADOW } from "@/components/ui/apple";
import { cn } from "@/lib/utils";
import { KIND, noticeActions, noticeDate, noticePlain, useNotices, type Notice, type NoticeKind } from "@/lib/notices";
import { KindChip, NoticeArt, NoticeMeta, NoticeText, TaskBadge, TaskBar } from "@/components/notices/notice-parts";
import { NotFresh, NotLoaded } from "@/components/ui/section-state";
import { NoticeView } from "@/components/notices/notice-view";

export function NoticesPane() {
  const router = useRouter();
  const { items, unseen, loaded, failed, loading, unsaved, refresh } = useNotices();
  const [kind, setKind] = useState<NoticeKind | "all">("all");
  const [picked, setPicked] = useState<string | null>(null);
  const [sheet, setSheet] = useState<Notice | null>(null);
  const [wide, setWide] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  const list = items.filter(n => kind === "all" || n.kind === kind);
  const kinds = (Object.keys(KIND) as NoticeKind[]).filter(k => items.some(n => n.kind === k));
  // The last notice of the chosen kind is gone: the others show again.
  if (kind !== "all" && !kinds.includes(kind)) setKind("all");
  const open = list.find(n => n.id === picked) ?? (wide ? list[0] : undefined) ?? null;

  // On a computer the open notice counts as read.
  useEffect(() => { if (wide && open) noticeActions.opened(open.id); }, [wide, open?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  function choose(n: Notice) {
    setPicked(n.id);
    if (!wide) setSheet(n);
  }

  if (!loaded && failed) return <div className={cn("bg-white rounded-[20px]", CARD_SHADOW)}><NotLoaded what="The notices from StuPanel did not load." onRetry={() => void refresh()} className="py-16" /></div>;
  if (!loaded) {
    return <div className="space-y-2">{[0, 1, 2].map(i => <div key={i} className="h-24 rounded-[20px] bg-white/70 animate-pulse" />)}</div>;
  }
  if (!items.length && !failed) {
    return (
      <div className={cn("text-center py-20 bg-white rounded-[20px]", CARD_SHADOW)}>
        <div className="w-14 h-14 rounded-full bg-[#EEE8FD] flex items-center justify-center mx-auto mb-3"><Megaphone className="w-7 h-7 text-[#5B3FD0]" /></div>
        <p className="font-semibold text-[#17151F]">No notices yet</p>
        <p className="text-sm text-[#6B6680] mt-1">News, offers and updates from the StuPanel team will show here.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {failed && <NotFresh what="The notices could not be read again. What you see is from before." onRetry={() => void refresh()} busy={loading} />}
      {unsaved > 0 && <NotFresh what={`${unsaved === 1 ? "One notice is" : `${unsaved} notices are`} marked read only here. It is not saved yet, so other devices still show ${unsaved === 1 ? "it" : "them"} as new.`} onRetry={() => noticeActions.again()} action="Save again" />}
      <div className="flex flex-wrap items-center gap-1.5">
        {kinds.length > 1 && (["all", ...kinds] as const).map(k => (
          <button key={k} type="button" onClick={() => setKind(k)}
            className={cn("h-9 px-3.5 rounded-full text-[13px] font-semibold whitespace-nowrap",
              kind === k ? "bg-[#EEE8FD] text-[#5B3FD0]" : "bg-white text-[#4A4658] shadow-[0_1px_2px_rgba(22,18,40,.06)]")}>
            {k === "all" ? `Every kind · ${items.length}` : `${KIND[k].label} · ${items.filter(n => n.kind === k).length}`}
          </button>
        ))}
        {unseen.length > 0 && (
          <button type="button" onClick={() => noticeActions.seenAll()}
            className="ml-auto flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-white text-xs font-semibold text-[#5B3FD0] shadow-[0_1px_2px_rgba(22,18,40,.06)] hover:bg-[#F7F5FB]">
            <CheckCheck className="w-3.5 h-3.5" />Mark all read
          </button>
        )}
      </div>

      <div className="lg:grid lg:grid-cols-[minmax(320px,400px)_1fr] lg:gap-4 lg:items-start">
        <ul className={cn("bg-white rounded-[20px] divide-y divide-[#F0EDF5] overflow-hidden", CARD_SHADOW)}>
          {list.map(n => {
            const active = wide && open?.id === n.id;
            return (
              <li key={n.id}>
                <button type="button" onClick={() => choose(n)} aria-current={active || undefined}
                  className={cn("relative w-full flex items-start gap-3 p-4 text-left transition-colors",
                    active ? "bg-[#F3EFFE]" : !n.seen ? "bg-[#FAF8FF] hover:bg-[#F5F1FE]" : "hover:bg-[#FAF9FC]")}>
                  {active && <span aria-hidden="true" className="absolute left-0 top-3 bottom-3 w-[3px] rounded-r-full bg-[#5B3FD0]" />}
                  <span className="w-16 h-16 rounded-[14px] overflow-hidden flex-shrink-0"><NoticeArt n={n} compact className="w-full h-full" /></span>
                  <span className="flex-1 min-w-0">
                    <span className="flex items-center gap-2">
                      <KindChip n={n} className="h-5 px-2 text-[11px]" />
                      <TaskBadge n={n} className="h-5 px-2 text-[11px]" />
                      <span className="text-[12px] text-[#9893A8]">{noticeDate(n.startsAt)}{!n.live ? " · Ended" : ""}</span>
                      {!n.seen && <span aria-label="New" className="ml-auto w-2 h-2 rounded-full bg-[#7D5CEF] flex-shrink-0" />}
                    </span>
                    <span className={cn("mt-1 text-[15px] leading-snug line-clamp-2 [display:-webkit-box]", !n.seen ? "font-bold text-[#17151F]" : "font-semibold text-[#2B2836]")}>{n.title}</span>
                    <span className="text-[13px] text-[#6B6680] leading-snug mt-0.5 line-clamp-2 [display:-webkit-box]">{noticePlain(n.content)}</span>
                  </span>
                </button>
              </li>
            );
          })}
          {!list.length && <li className="p-6 text-center text-sm text-[#6B6680]">No notices of this kind.</li>}
        </ul>

        {wide && open && (
          <article className={cn("bg-white rounded-[20px] overflow-hidden sticky top-4", CARD_SHADOW)} aria-label={open.title}>
            <NoticeArt n={open} className="h-[260px]" />
            <div className="px-8 pt-6 pb-7 space-y-3">
              <NoticeMeta n={open} />
              <h2 className="text-[26px] leading-[1.2] font-extrabold tracking-[-0.01em] text-[#17151F]">{open.title}</h2>
              <NoticeText text={open.content} className="max-w-[720px]" />
              <TaskBar n={open} />
              {open.buttonLabel && open.buttonPath && (
                <div className="pt-2">
                  <button type="button" onClick={() => router.push(open.buttonPath!)}
                    className="h-11 px-5 rounded-full bg-[#5B3FD0] hover:bg-[#4E35B8] text-white text-[14px] font-bold inline-flex items-center gap-1.5 shadow-[0_8px_20px_-8px_rgba(91,63,208,.6)]">
                    {open.buttonLabel}<ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </article>
        )}
      </div>

      <NoticeView notice={sheet} onClose={() => setSheet(null)} />
    </div>
  );
}
