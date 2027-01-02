"use client";

/** One notice, read in full: a centred window on a computer, a sheet from the bottom on a phone. */
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Dialog } from "radix-ui";
import { ArrowRight, X } from "lucide-react";
import { noticeActions, useNoticeNow, type Notice } from "@/lib/notices";
import { NoticeArt, NoticeMeta, NoticeText, TaskBar } from "./notice-parts";
import { useSwipeDown } from "./use-swipe-down";

export function NoticeView({ notice: opened, onClose, extra }: { notice: Notice | null; onClose: () => void; extra?: React.ReactNode }) {
  const router = useRouter(), notice = useNoticeNow(opened);
  const swipe = useSwipeDown(onClose);
  useEffect(() => { if (notice) swipe.reset(); }, [notice?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (notice) noticeActions.opened(notice.id); }, [notice?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Dialog.Root open={!!notice} onOpenChange={o => { if (!o) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay style={swipe.backdropStyle} className="fixed inset-0 z-[80] bg-[#16141D]/45 sp-fade-in" />
        <Dialog.Content
          aria-describedby={undefined}
          style={swipe.sheetStyle}
          className="fixed z-[81] inset-x-0 bottom-0 max-h-[92dvh] rounded-t-[28px] sm:inset-auto sm:left-1/2 sm:top-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:w-[min(680px,calc(100vw-48px))] sm:max-h-[min(820px,calc(100dvh-64px))] sm:rounded-[28px] bg-white shadow-[0_24px_60px_-18px_rgba(22,18,40,.45)] flex flex-col overflow-hidden outline-none sp-sheet-in">
          {notice && (
            <>
              {/* Phone: drag the handle down to close. */}
              <div {...swipe.handle} className="sm:hidden pt-2.5 pb-2 flex justify-center flex-shrink-0 cursor-grab"><span className="w-10 h-[5px] rounded-full bg-[#E4E0EC]" /></div>
              <div className="flex-1 min-h-0 overflow-y-auto">
                <div {...swipe.handle} className="relative px-4 sm:px-0">
                  <NoticeArt n={notice} className="h-[180px] sm:h-[240px] rounded-[22px] sm:rounded-none" />
                  <Dialog.Close aria-label="Close" className="absolute right-6 sm:right-4 top-2.5 sm:top-4 w-10 h-10 rounded-full bg-white/90 hover:bg-white text-[#17151F] flex items-center justify-center shadow-[0_2px_8px_rgba(22,18,40,.18)]">
                    <X className="w-[18px] h-[18px]" />
                  </Dialog.Close>
                </div>
                <div className="px-5 sm:px-8 pt-5 pb-6 space-y-3">
                  <NoticeMeta n={notice} />
                  <Dialog.Title className="text-[22px] sm:text-[26px] leading-[1.2] font-extrabold tracking-[-0.01em] text-[#17151F]">{notice.title}</Dialog.Title>
                  <NoticeText text={notice.content} />
                  <TaskBar n={notice} />
                </div>
              </div>
              <div className="flex-shrink-0 flex items-center gap-2.5 px-5 sm:px-8 py-4 border-t border-[#EEEBF4] pb-[max(16px,env(safe-area-inset-bottom))]">
                {extra}
                <div className="flex-1" />
                <Dialog.Close className="h-11 px-5 rounded-full bg-[#F3F1F8] hover:bg-[#ECE9F3] text-[14px] font-bold text-[#17151F]">Close</Dialog.Close>
                {notice.buttonLabel && notice.buttonPath && (
                  <button type="button" onClick={() => { onClose(); router.push(notice.buttonPath!); }}
                    className="h-11 px-5 rounded-full bg-[#5B3FD0] hover:bg-[#4E35B8] text-white text-[14px] font-bold inline-flex items-center gap-1.5 shadow-[0_8px_20px_-8px_rgba(91,63,208,.6)]">
                    {notice.buttonLabel}<ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
