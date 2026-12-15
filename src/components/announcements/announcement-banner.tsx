"use client";

/**
 * Notices from StuPanel after login (12-DEC-2026). Computer: a card at the top of the page.
 * Phone: a sheet from the bottom. It stays until closed with X; closing is kept on the server,
 * so it stays closed on every device. Every notice is always in the bell → Notices.
 */
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { noticeActions, noticePlain, useNotices, type Notice } from "@/lib/notices";
import { NoticeArt, NoticeMeta, useCanMarkDone } from "@/components/notices/notice-parts";
import { Check } from "lucide-react";
import { notify } from "@/components/feedback";
import { NoticeView } from "@/components/notices/notice-view";
import { useSwipeDown } from "@/components/notices/use-swipe-down";

export function AnnouncementBanner() {
  const { banner } = useNotices();
  const [i, setI] = useState(0);
  const [reading, setReading] = useState<Notice | null>(null);
  /** Phone: tapping outside hides the sheet for now; X, dragging it down or Close in the full notice close it. */
  const [later, setLater] = useState(false);
  const canMark = useCanMarkDone();
  const [marking, setMarking] = useState(false);

  const n = banner.length ? banner[Math.min(i, banner.length - 1)] : null;
  useEffect(() => { if (n) noticeActions.seen(n.id); }, [n?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Closing a notice from the banner (X, drag down, or Close in the full notice) closes it like X. */
  const closeRef = useRef<() => void>(() => {});
  const swipe = useSwipeDown(() => closeRef.current());
  const closeId = (id: string) => {
    if (!banner.some(b => b.id === id)) return;
    noticeActions.closed(id);
    setI(x => (x >= banner.length - 2 ? 0 : x));
    swipe.reset();
  };
  useEffect(() => { closeRef.current = () => { if (n) closeId(n.id); }; });
  const closeReading = () => { const id = reading?.id; setReading(null); if (id) closeId(id); };

  if (!n) return <NoticeView notice={reading} onClose={closeReading} />;
  const count = banner.length;
  const pos = Math.min(i, count - 1) + 1;
  const next = () => setI(x => (x + 1) % count);
  const close = () => closeId(n.id);
  async function markDone() {
    if (!n) return;
    setMarking(true);
    const e = await noticeActions.setDone(n.id, true);
    setMarking(false);
    if (e) notify(e, { error: true }); else notify("Marked as done for your studio");
  }
  const doneBtn = (cls: string) => n.isTask && canMark ? (
    <button type="button" disabled={marking} onClick={markDone}
      className={cn("rounded-full bg-[#E3F4EE] hover:bg-[#D3EDE3] text-[#0A5A46] font-bold whitespace-nowrap inline-flex items-center justify-center gap-1.5 disabled:opacity-60", cls)}>
      <Check className="w-4 h-4" strokeWidth={2.6} />Mark as done
    </button>
  ) : null;
  const countText = count > 1 ? `${pos} of ${count}` : null;

  return (
    <>
      {/* Computer */}
      <section aria-label="Notice from StuPanel" key={n.id}
        className="hidden lg:flex relative rounded-[24px] bg-white overflow-hidden shadow-[0_2px_6px_rgba(22,18,40,.05),0_20px_44px_-18px_rgba(22,18,40,.28)] sp-fade-in">
        <div className="w-[260px] flex-shrink-0 min-h-[190px]"><NoticeArt n={n} className="h-full" /></div>
        <div className="flex-1 min-w-0 px-7 py-6 flex flex-col gap-2">
          <div className="pr-12"><NoticeMeta n={n} extra={countText && <span className="text-[13px] font-semibold text-[#9893A8]">{countText}</span>} /></div>
          <h2 className="text-[22px] leading-[1.25] font-extrabold tracking-[-0.01em] text-[#17151F] pr-12">{n.title}</h2>
          <p className="text-[15px] leading-[1.5] text-[#4A4658] max-w-[760px] line-clamp-2">{noticePlain(n.content)}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <button type="button" onClick={() => setReading(n)}
              className="h-11 px-5 rounded-full bg-[#5B3FD0] hover:bg-[#4E35B8] text-white text-[14px] font-bold whitespace-nowrap shadow-[0_8px_20px_-8px_rgba(91,63,208,.6)]">Read the notice</button>
            {doneBtn("h-11 px-5 text-[14px]")}
            {count > 1 && (
              <button type="button" onClick={next} className="h-11 px-5 rounded-full bg-[#F3F1F8] hover:bg-[#ECE9F3] text-[14px] font-bold whitespace-nowrap text-[#17151F]">Next notice</button>
            )}
            <span className={cn("ml-1.5 text-[13px] text-[#9893A8] whitespace-nowrap", n.isTask && canMark ? "hidden 2xl:inline" : "hidden xl:inline")}>Always in the bell → Notices</span>
          </div>
        </div>
        <button type="button" onClick={close} aria-label="Close notice"
          className="absolute right-4 top-4 w-10 h-10 rounded-full bg-[#F3F1F8] hover:bg-[#ECE9F3] text-[#4A4658] flex items-center justify-center">
          <X className="w-[18px] h-[18px]" />
        </button>
      </section>

      {/* Phone */}
      {!later && !reading && (
        <div className="lg:hidden fixed inset-0 z-[70]">
          <button type="button" aria-label="Hide for now" onClick={() => setLater(true)} style={swipe.backdropStyle} className="absolute inset-0 bg-[#16141D]/45 sp-fade-in" />
          <section role="dialog" aria-label="Notice from StuPanel" key={n.id}
            style={swipe.sheetStyle}
            className="absolute inset-x-0 bottom-0 rounded-t-[28px] bg-white px-4 pb-[max(24px,env(safe-area-inset-bottom))] flex flex-col gap-3.5 shadow-[0_-12px_40px_-12px_rgba(22,18,40,.35)] sp-sheet-in max-h-[88dvh] overflow-y-auto">
            {/* Drag the handle or the picture down to close (same as X). */}
            <div {...swipe.handle} className="-mx-4 -mb-3.5 pt-2.5 pb-3.5 flex justify-center cursor-grab"><span aria-hidden="true" className="w-10 h-[5px] rounded-full bg-[#E4E0EC]" /></div>
            <div {...swipe.handle} className="relative">
              <NoticeArt n={n} className="h-[168px] rounded-[22px]" />
              <button type="button" onClick={close} aria-label="Close notice"
                className="absolute right-2.5 top-2.5 w-11 h-11 rounded-full bg-white/92 text-[#17151F] flex items-center justify-center shadow-[0_2px_8px_rgba(22,18,40,.18)]">
                <X className="w-[18px] h-[18px]" />
              </button>
            </div>
            <NoticeMeta n={n} extra={countText && <span className="ml-auto text-[13px] font-semibold text-[#9893A8]">{countText}</span>} />
            <h2 className="text-[20px] leading-[1.3] font-extrabold text-[#17151F]">{n.title}</h2>
            <p className="text-[15px] leading-[1.5] text-[#4A4658] line-clamp-3">{noticePlain(n.content)}</p>
            <div className="flex gap-2.5 mt-1">
              <button type="button" onClick={() => setReading(n)}
                className="flex-1 h-12 rounded-full bg-[#5B3FD0] text-white text-[15px] font-bold shadow-[0_8px_20px_-8px_rgba(91,63,208,.6)]">Read the notice</button>
              {doneBtn("h-12 px-4 text-[15px]")}
              {count > 1 && <button type="button" onClick={next} className={cn("h-12 px-5 rounded-full bg-[#F3F1F8] text-[15px] font-bold text-[#17151F]")}>Next</button>}
            </div>
            <p className="text-center text-[13px] text-[#9893A8]">Find it again any time: bell → Notices</p>
          </section>
        </div>
      )}

      <NoticeView notice={reading} onClose={closeReading} />
    </>
  );
}
