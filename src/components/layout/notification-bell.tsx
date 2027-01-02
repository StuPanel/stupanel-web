"use client";

/**
 * Bell in the top bar → a panel with the studio's notifications.
 * All / Unread, grouped by day, click to open (marks it read), × to dismiss,
 * Mark all read, Clear all, and "See all" for the full page.
 */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Popover } from "radix-ui";
import { Bell, CheckCheck, ChevronRight, MessageCircle, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Tile } from "@/components/ui/apple";
import { dayGroup, goToNotif, metaOf, notifOrder, timeAgo, useNotifications, type Notif } from "@/lib/notifications";
import { WhatsAppModal } from "@/app/(app)/programs/_components/whatsapp-modal";
import { noticeActions, noticeDate, noticePlain, useNotices, type Notice } from "@/lib/notices";
import { KindChip, NoticeArt, TaskBadge } from "@/components/notices/notice-parts";
import { NoticeView } from "@/components/notices/notice-view";
import { NotifEmpty, NotifTrouble } from "./notif-state";
import { NotFresh, NotLoaded } from "@/components/ui/section-state";

/** The panel is for a quick look: the newest of this many; the page has every one. */
const QUICK = 60;

export function NotificationBell() {
  const router = useRouter();
  const n = useNotifications(), { items, unread, isRead, loading, known, markRead, dismiss, refresh } = n;
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"all" | "unread">("all");
  const [waFor, setWaFor] = useState<Notif | null>(null);
  const notices = useNotices();
  const [pane, setPane] = useState<"activity" | "notices">("activity");
  const [reading, setReading] = useState<Notice | null>(null);

  const all = tab === "unread" ? unread : items, list = [...all].sort((a, b) => Number(isRead(a.id)) - Number(isRead(b.id)) || +new Date(b.createdAt) - +new Date(a.createdAt)).slice(0, QUICK);
  /** More than these exist (or not all could be read): a number is "at least". */
  const plus = n.whole ? "" : "+";
  // Unread first inside each day, then important, then newest
  const groups = (["Today", "Yesterday", "Earlier"] as const)
    .map(g => ({ g, rows: list.filter(n => dayGroup(n.createdAt) === g).sort(notifOrder(isRead)) }))
    .filter(x => x.rows.length);
  const count = (known ? unread.length : 0) + notices.unseen.length;
  const trouble = (!n.here && n.failed) || n.missing.length > 0 || (n.here && !known);

  function openOne(n: Notif) {
    markRead([n.id]);
    setOpen(false);
    goToNotif(n, h => router.push(h));
  }

  return (
    <>
      <Popover.Root open={open} onOpenChange={o => { setOpen(o); if (o) { refresh(); notices.refresh(); if (notices.unseen.length && !unread.length) setPane("notices"); } }}>
        <Popover.Trigger asChild>
          <button aria-label={count ? `Notifications, ${count}${plus} unread` : trouble ? "Notifications, not everything could be read" : "Notifications"}
            className={cn("relative w-10 h-10 rounded-xl bg-white border flex items-center justify-center transition-colors",
              open ? "border-[#CFC2F8] text-[#5B3FD0]" : "border-[#E4E0EC] text-[#4A4658] hover:text-[#5B3FD0] hover:border-[#E4DCFB]")}>
            <Bell className="w-[18px] h-[18px]" />
            {count > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#C2304F] text-white text-[10.5px] font-bold flex items-center justify-center ring-2 ring-white tabular-nums">
                {count > 9 ? "9+" : count}
              </span>
            )}
            {!count && trouble && <span aria-hidden className="absolute top-0 right-0 w-2.5 h-2.5 rounded-full bg-[#E59A2F] ring-2 ring-white" />}
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content align="end" sideOffset={10} collisionPadding={12}
            className="z-[60] w-[min(400px,calc(100vw-24px))] max-h-[min(620px,calc(100dvh-96px))] flex flex-col rounded-[22px] bg-white/95 backdrop-blur-xl ring-1 ring-black/5 shadow-[0_24px_60px_-18px_rgba(22,18,40,.35)] outline-none sp-pop-in">
            <div className="px-4 pt-4 pb-3">
              <div className="flex items-center gap-2">
                <p className="flex-1 text-[17px] font-extrabold tracking-[-0.01em] text-[#17151F]">Notifications</p>
                {pane === "notices" && notices.unseen.length > 0 && (
                  <button type="button" onClick={() => noticeActions.seenAll()}
                    className="h-8 px-3 rounded-full text-[12.5px] font-semibold text-[#5B3FD0] hover:bg-[#F3EFFE] inline-flex items-center gap-1.5">
                    <CheckCheck className="w-3.5 h-3.5" />Mark all read
                  </button>
                )}
                {pane === "activity" && known && unread.length > 0 && (
                  <button type="button" onClick={() => markRead(unread.map(x => x.id))}
                    className="h-8 px-3 rounded-full text-[12.5px] font-semibold text-[#5B3FD0] hover:bg-[#F3EFFE] inline-flex items-center gap-1.5">
                    <CheckCheck className="w-3.5 h-3.5" />{n.whole ? "Mark all read" : `Mark these ${unread.length} read`}
                  </button>
                )}
              </div>
              <div role="tablist" aria-label="Notifications or notices" className="mt-3 flex gap-1 border-b border-[#EEEBF4]">
                {(["activity", "notices"] as const).map(p => (
                  <button key={p} type="button" role="tab" aria-selected={pane === p} onClick={() => setPane(p)}
                    className={cn("relative h-9 px-3 -mb-px border-b-2 text-[13.5px] font-bold inline-flex items-center gap-1.5 transition-colors",
                      pane === p ? "border-[#5B3FD0] text-[#17151F]" : "border-transparent text-[#6B6680] hover:text-[#17151F]")}>
                    {p === "activity" ? "Activity" : "Notices"}
                    {(p === "activity" ? (known ? unread.length : 0) : notices.unseen.length) > 0 && (
                      <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#C2304F] text-white text-[10.5px] font-bold inline-flex items-center justify-center tabular-nums">
                        {p === "activity" ? `${unread.length}${plus}` : notices.unseen.length}
                      </span>
                    )}
                  </button>
                ))}
              </div>
              {pane === "activity" && <div role="tablist" aria-label="Show" className="mt-3 grid grid-cols-2 p-1 rounded-full bg-[#F3F1F8]">
                {(["all", "unread"] as const).map(t => (
                  <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
                    className={cn("h-8 rounded-full text-[13px] font-semibold transition-colors",
                      tab === t ? "bg-white text-[#17151F] shadow-[0_1px_3px_rgba(22,18,40,.12)]" : "text-[#6B6680] hover:text-[#17151F]")}>
                    {t === "all" ? `All${n.here ? ` (${items.length}${plus})` : ""}` : `Unread${known ? ` (${unread.length}${plus})` : ""}`}
                  </button>
                ))}
              </div>}
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto px-2 pb-2">
              {pane === "notices" ? (
                <NoticeList items={notices.items} state={notices} onOpen={n => { setOpen(false); setReading(n); }} />
              ) : !n.here && n.failed ? (
                <NotLoaded what="Your notifications did not load, so what needs you is not known now." onRetry={() => void refresh()} className="py-12" />
              ) : loading ? (
                <div className="space-y-2 p-2">{[0, 1, 2].map(i => <div key={i} className="h-16 rounded-2xl bg-[#F5F3FA] animate-pulse" />)}</div>
              ) : groups.length === 0 ? (
                <><NotifTrouble n={n} className="m-2" /><NotifEmpty n={n} unreadOnly={tab === "unread"} onShowAll={() => setTab("all")} className="px-6 py-10 text-center" /></>
              ) : <><NotifTrouble n={n} className="m-2" />{groups.map(({ g, rows }) => (
                <section key={g} className="mb-1">
                  <p className="px-3 pt-2 pb-1 text-[11px] font-bold tracking-[0.06em] uppercase text-[#9893A8]">{g}</p>
                  <ul>
                    {rows.map(n => {
                      const m = metaOf(n.type);
                      const unreadRow = !isRead(n.id);
                      return (
                        <li key={n.id} className="group relative">
                          <button type="button" onClick={() => openOne(n)}
                            className={cn("w-full flex items-start gap-3 p-3 pr-10 rounded-2xl text-left transition-colors",
                              unreadRow ? "bg-[#F7F4FE] hover:bg-[#F0EBFD]" : "hover:bg-[#F7F5FB]")}>
                            <Tile icon={m.icon} color={m.color} size={36} className="flex-shrink-0 mt-0.5" />
                            <span className="flex-1 min-w-0">
                              <span className="flex items-center gap-1.5">
                                <span className={cn("text-[14px] truncate", unreadRow ? "font-bold text-[#17151F]" : "font-semibold text-[#2B2836]")}>{n.title}</span>
                                {n.priority === "high" && <span className="flex-shrink-0 text-[10.5px] font-bold text-[#C2304F] bg-[#FDECEF] px-1.5 py-0.5 rounded-full">Important</span>}
                              </span>
                              <span className="text-[12.5px] text-[#6B6680] leading-snug mt-0.5 line-clamp-2 [display:-webkit-box]">{n.body}</span>
                              <span className="block text-[11.5px] text-[#9893A8] mt-1">{m.label} · {timeAgo(n.createdAt)}</span>
                            </span>
                            {unreadRow && <span aria-label="Unread" className="absolute right-4 top-4 w-2 h-2 rounded-full bg-[#7D5CEF] group-hover:opacity-0 transition-opacity" />}
                          </button>
                          <div className="absolute right-2 top-2 flex flex-col gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity">
                            <button type="button" onClick={() => dismiss([n.id])} aria-label={`Dismiss ${n.title}`} title="Dismiss"
                              className="w-7 h-7 rounded-full bg-white shadow-[0_1px_3px_rgba(22,18,40,.15)] text-[#6B6680] hover:text-[#17151F] flex items-center justify-center">
                              <X className="w-3.5 h-3.5" />
                            </button>
                            {(n.type === "payment" || n.type === "upcoming") && n.client?.phone && (
                              <button type="button" onClick={() => { markRead([n.id]); setWaFor(n); setOpen(false); }} aria-label={`WhatsApp ${n.client.firstName}`} title="WhatsApp"
                                className="w-7 h-7 rounded-full bg-[#1F8A5B] text-white flex items-center justify-center shadow-[0_1px_3px_rgba(22,18,40,.15)]">
                                <MessageCircle className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
              {(all.length > list.length || !n.whole) && <p className="px-4 py-3 text-center text-[12.5px] text-[#6B6680]">These are the newest. “See all” has every one.</p>}</>}
            </div>

            <div className="flex items-center gap-2 px-4 py-3 border-t border-[#EEEBF4]">
              <p className="hidden sm:block flex-1 text-[11.5px] text-[#9893A8]">{pane === "notices" ? "From the StuPanel team" : "Click to open · hover to dismiss"}</p>
              {pane === "activity" && items.length > 0 && (
                <button type="button" onClick={() => dismiss(items.map(x => x.id))}
                  className="h-8 px-3 rounded-full text-[12.5px] font-semibold text-[#6B6680] hover:bg-[#F5F3FA]">{n.whole ? `Clear all ${items.length}` : `Clear these ${items.length}`}</button>
              )}
              <button type="button" onClick={() => { setOpen(false); router.push(pane === "notices" ? "/notifications?tab=notices" : "/notifications"); }}
                className="ml-auto sm:ml-0 h-8 pl-3 pr-2 rounded-full bg-[#17151F] text-white text-[12.5px] font-semibold inline-flex items-center gap-0.5">
                See all<ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      <NoticeView notice={reading} onClose={() => setReading(null)} />
      <WhatsAppModal preferCategory={waFor?.type === "upcoming" ? "event_reminder" : "payment_reminder"} onClose={() => setWaFor(null)}
        booking={waFor ? { id: waFor.bookingId ?? "", bookingNumber: waFor.bookingNumber ?? "", client: waFor.client } : null} />
    </>
  );
}

/** The bell's Notices tab: newest first, a dot on the ones not seen yet. */
function NoticeList({ items, state, onOpen }: { items: Notice[]; state: ReturnType<typeof useNotices>; onOpen: (n: Notice) => void }) {
  if (!state.loaded && state.failed) return <NotLoaded what="The notices from StuPanel did not load." onRetry={() => void state.refresh()} className="py-12" />;
  if (!state.loaded) return <div className="space-y-2 p-2">{[0, 1].map(i => <div key={i} className="h-20 rounded-2xl bg-[#F5F3FA] animate-pulse" />)}</div>;
  const old = state.failed && <NotFresh className="m-2" what="The notices could not be read again. What you see is from before." onRetry={() => void state.refresh()} busy={state.loading} />;
  if (!items.length) {
    return old || (
      <div className="px-6 py-12 text-center">
        <p className="text-[15px] font-semibold text-[#17151F]">No notices yet</p>
        <p className="mt-1 text-[13px] text-[#6B6680]">News, offers and updates from StuPanel will show here.</p>
      </div>
    );
  }
  return (
    <>{old}<ul className="pt-1">
      {items.map(n => (
        <li key={n.id}>
          <button type="button" onClick={() => onOpen(n)}
            className={cn("relative w-full flex items-start gap-3 p-3 pr-8 rounded-2xl text-left transition-colors", !n.seen ? "bg-[#F7F4FE] hover:bg-[#F0EBFD]" : "hover:bg-[#F7F5FB]")}>
            <span className="w-14 h-14 rounded-[14px] overflow-hidden flex-shrink-0"><NoticeArt n={n} compact className="w-full h-full" /></span>
            <span className="flex-1 min-w-0">
              <span className="flex items-center gap-2">
                <KindChip n={n} className="h-5 px-2 text-[11px]" />
                <TaskBadge n={n} className="h-5 px-2 text-[11px]" />
                <span className="text-[11.5px] text-[#9893A8]">{noticeDate(n.startsAt)}{!n.live ? " · Ended" : ""}</span>
              </span>
              <span className={cn("mt-1 text-[14px] leading-snug line-clamp-2 [display:-webkit-box]", !n.seen ? "font-bold text-[#17151F]" : "font-semibold text-[#2B2836]")}>{n.title}</span>
              <span className="text-[12.5px] text-[#6B6680] leading-snug mt-0.5 line-clamp-1 [display:-webkit-box]">{noticePlain(n.content)}</span>
            </span>
            {!n.seen && <span aria-label="New" className="absolute right-4 top-4 w-2 h-2 rounded-full bg-[#7D5CEF]" />}
          </button>
        </li>
      ))}
    </ul></>
  );
}
