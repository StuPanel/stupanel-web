"use client";

/**
 * All notifications, full page. Same list and read/dismissed state as the bell panel
 * (see lib/notifications): filter by kind, All / Unread, open marks it read, dismiss, WhatsApp.
 */
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell as HeaderIcon, CheckCheck, ChevronRight, MessageCircle, RefreshCw, X } from "lucide-react";
import { CARD_SHADOW, PageHeader, Tile } from "@/components/ui/apple";
import { cn } from "@/lib/utils";
import { dayGroup, goToNotif, metaOf, notifOrder, timeAgo, TYPE_META, useNotifications, type Notif } from "@/lib/notifications";
import { WhatsAppModal } from "../programs/_components/whatsapp-modal";
import { NoticesPane } from "./notices-pane";
import { useNotices } from "@/lib/notices";
import { NotifEmpty, NotifTrouble } from "@/components/layout/notif-state";
import { NotLoaded } from "@/components/ui/section-state";

const KIND_ORDER = ["mail", "problem", "pay_claim", "mywork", "review", "rates", "quote", "contract", "photos", "music", "lead", "backup", "upcoming", "overdue", "payment", "stuck", "team", "new"];
/** This many lines at once; the counts and the buttons are always about all of them. */
const PART = 50;

export default function NotificationsPage() {
  const router = useRouter();
  const notices = useNotices();
  // ?tab=notices opens StuPanel's notices (the bell's "See all" from its Notices tab).
  const [pane, setPaneState] = useState<"activity" | "notices">("activity");
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      if (new URLSearchParams(window.location.search).get("tab") === "notices") setPaneState("notices");
    });
    return () => cancelAnimationFrame(id);
  }, []);
  function setPane(p: "activity" | "notices") {
    setPaneState(p);
    window.history.replaceState(null, "", p === "notices" ? "/notifications?tab=notices" : "/notifications");
  }
  const n = useNotifications(true), { items, unread, isRead, loading, known, refresh, markRead, dismiss, dismissedCount } = n;
  const [picked, setKind] = useState("all"), [shown, setShown] = useState(PART);
  const [show, setShow] = useState<"all" | "unread">("all");
  const [refreshing, setRefreshing] = useState(false);
  const [waFor, setWaFor] = useState<Notif | null>(null);

  const base = show === "unread" ? unread : items;
  const has = new Set(base.map(x => x.type)), kinds = [...KIND_ORDER.filter(k => has.has(k)), ...[...has].filter(k => !KIND_ORDER.includes(k))];
  // The last line of the chosen kind is gone: back to every kind, so the others are not hidden behind it.
  if (picked !== "all" && n.here && !has.has(picked)) setKind("all");
  const kind = has.has(picked) ? picked : "all";
  const visible = base.filter(x => kind === "all" || x.type === kind);
  const byDay = (["Today", "Yesterday", "Earlier"] as const).map(g => ({ g, rows: visible.filter(x => dayGroup(x.createdAt) === g).sort(notifOrder(isRead)) }));
  const groups = byDay.map(({ g, rows }, i) => ({ g, rows: rows.slice(0, Math.max(0, shown - byDay.slice(0, i).reduce((sum, x) => sum + x.rows.length, 0))) })).filter(x => x.rows.length);
  const unreadHere = visible.filter(x => !isRead(x.id)), num = (x: number) => x.toLocaleString("en-US");
  /** What the two buttons are about, in words. */
  const scope = kind === "all" ? "" : ` · ${TYPE_META[kind]?.label ?? kind}`;
  const important = items.filter(n => n.priority === "high").length;

  async function reload() { setRefreshing(true); await refresh(); setRefreshing(false); }

  const paneTabs = (
    <div role="tablist" aria-label="Notifications or notices" className="flex gap-1 border-b border-[#E4E0EC]">
      {(["activity", "notices"] as const).map(p => (
        <button key={p} type="button" role="tab" aria-selected={pane === p} onClick={() => setPane(p)}
          className={cn("h-10 px-4 -mb-px border-b-2 text-[14px] font-bold inline-flex items-center gap-1.5 transition-colors",
            pane === p ? "border-[#5B3FD0] text-[#17151F]" : "border-transparent text-[#6B6680] hover:text-[#17151F]")}>
          {p === "activity" ? "Activity" : "Notices from StuPanel"}
          {(p === "activity" ? (known ? unread.length : 0) : notices.unseen.length) > 0 && (
            <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#C2304F] text-white text-[11px] font-bold inline-flex items-center justify-center tabular-nums">
              {p === "activity" ? unread.length : notices.unseen.length}
            </span>
          )}
        </button>
      ))}
    </div>
  );

  if (pane === "notices") {
    return (
      <div className="space-y-4">
        <PageHeader icon={HeaderIcon} color="red" title="Notifications"
          sub={<>{notices.loaded ? <>{notices.unseen.length} new notice{notices.unseen.length === 1 ? "" : "s"} · {notices.items.length} in all</> : "News, offers and updates"}</>} />
        {paneTabs}
        <NoticesPane />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader icon={HeaderIcon} color="red" title="Notifications"
        sub={<>{important > 0 && <span className="font-semibold text-[#C2304F]">{important} important · </span>}{!n.here ? "What needs you" : <>{known ? `${num(unread.length)} unread · ` : ""}{num(items.length)}{n.full ? "" : "+"} active</>}{dismissedCount ? ` · ${dismissedCount} cleared` : ""}</>}>
        <div className="flex items-center gap-2">
          {unreadHere.length > 0 && (
            <button onClick={() => markRead(unreadHere.map(x => x.id))}
              className="flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-white text-xs font-semibold text-[#5B3FD0] shadow-[0_1px_2px_rgba(22,18,40,.06)] hover:bg-[#F7F5FB]">
              <CheckCheck className="w-3.5 h-3.5" />Mark {num(unreadHere.length)} read{scope}
            </button>
          )}
          {visible.length > 0 && (
            <button onClick={() => dismiss(visible.map(n => n.id))}
              className="h-9 px-3.5 rounded-full bg-white text-xs font-semibold text-[#17151F] shadow-[0_1px_2px_rgba(22,18,40,.06)] hover:bg-[#F7F5FB]">Clear {num(visible.length)}{show === "unread" ? " unread" : ""}{scope}</button>
          )}
          <button onClick={reload} disabled={refreshing} aria-label="Refresh"
            className="w-9 h-9 flex items-center justify-center rounded-full bg-white text-[#4A4658] shadow-[0_1px_2px_rgba(22,18,40,.06)] hover:bg-[#F7F5FB]">
            <RefreshCw className={cn("w-3.5 h-3.5", refreshing && "animate-spin")} />
          </button>
        </div>
      </PageHeader>

      {paneTabs}

      <NotifTrouble n={n} />

      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Show" className="flex p-1 rounded-full bg-white shadow-[0_1px_2px_rgba(22,18,40,.06)]">
          {(["all", "unread"] as const).map(t => (
            <button key={t} role="tab" aria-selected={show === t} onClick={() => { setShow(t); setShown(PART); }}
              className={cn("h-8 px-4 rounded-full text-[13px] font-semibold", show === t ? "bg-[#16141D] text-white" : "text-[#4A4658]")}>
              {t === "all" ? `All${n.here ? ` (${num(items.length)})` : ""}` : `Unread${known ? ` (${num(unread.length)})` : ""}`}
            </button>
          ))}
        </div>
        <div className="flex gap-1.5 flex-wrap">
          {kinds.length > 1 && (
            <button onClick={() => { setKind("all"); setShown(PART); }}
              className={cn("h-9 px-3.5 rounded-full text-[13px] font-semibold", kind === "all" ? "bg-[#EEE8FD] text-[#5B3FD0]" : "bg-white text-[#4A4658] shadow-[0_1px_2px_rgba(22,18,40,.06)]")}>Every kind</button>
          )}
          {kinds.length > 1 && kinds.map(k => (
            <button key={k} onClick={() => { setKind(k); setShown(PART); }}
              className={cn("h-9 px-3.5 rounded-full text-[13px] font-semibold whitespace-nowrap", kind === k ? "bg-[#EEE8FD] text-[#5B3FD0]" : "bg-white text-[#4A4658] shadow-[0_1px_2px_rgba(22,18,40,.06)]")}>
              {TYPE_META[k]?.label ?? k} · {base.filter(n => n.type === k).length}
            </button>
          ))}
        </div>
      </div>

      {!n.here && n.failed ? (
        <div className={cn("bg-white rounded-[20px]", CARD_SHADOW)}><NotLoaded what="Your notifications did not load, so what needs you is not known now." onRetry={() => void refresh()} className="py-20" /></div>
      ) : loading ? (
        <div className="space-y-2">{[0, 1, 2, 3].map(i => <div key={i} className="h-20 rounded-[20px] bg-white/70 animate-pulse" />)}</div>
      ) : visible.length === 0 ? (
        <NotifEmpty n={n} unreadOnly={show === "unread"} onShowAll={() => setShow("all")} className={cn("text-center py-20 px-5 bg-white rounded-[20px]", CARD_SHADOW)} />
      ) : groups.map(({ g, rows }) => (
        <section key={g}>
          <p className="px-1 mb-2 text-[12px] font-bold tracking-[0.06em] uppercase text-[#9893A8]">{g}</p>
          <ul className={cn("bg-white rounded-[20px] divide-y divide-[#F0EDF5] overflow-hidden", CARD_SHADOW)}>
            {rows.map(n => {
              const m = metaOf(n.type);
              const unreadRow = !isRead(n.id);
              return (
                <li key={n.id} className={cn("group flex items-start gap-3 p-4", unreadRow && "bg-[#FAF8FF]")}>
                  <Tile icon={m.icon} color={m.color} size={40} className="flex-shrink-0" />
                  <button type="button" onClick={() => { markRead([n.id]); goToNotif(n, h => router.push(h)); }} className="flex-1 min-w-0 text-left">
                    <span className="flex items-center gap-2">
                      {unreadRow && <span aria-label="Unread" className="w-2 h-2 rounded-full bg-[#7D5CEF] flex-shrink-0" />}
                      <span className={cn("text-[15px] truncate", unreadRow ? "font-bold text-[#17151F]" : "font-semibold text-[#2B2836]")}>{n.title}</span>
                      {n.priority === "high" && <span className="flex-shrink-0 text-[11px] font-bold text-[#C2304F] bg-[#FDECEF] px-1.5 py-0.5 rounded-full">Important</span>}
                    </span>
                    <span className="block text-[13px] text-[#6B6680] mt-0.5 leading-relaxed">{n.body}</span>
                    <span className="block text-[12px] text-[#9893A8] mt-1">{m.label} · {timeAgo(n.createdAt)}{n.bookingNumber ? ` · ${n.bookingNumber}` : ""}</span>
                  </button>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    {(n.type === "payment" || n.type === "upcoming") && n.client?.phone && (
                      <button onClick={() => { markRead([n.id]); setWaFor(n); }} aria-label={`WhatsApp ${n.client.firstName}`}
                        className="h-8 px-3 rounded-full bg-[#1F8A5B] hover:bg-[#19744C] text-xs font-semibold text-white inline-flex items-center gap-1">
                        <MessageCircle className="w-3.5 h-3.5" /><span className="hidden sm:inline">WhatsApp</span>
                      </button>
                    )}
                    <button onClick={() => { markRead([n.id]); goToNotif(n, h => router.push(h)); }} aria-label={`Open ${n.title}`}
                      className="hidden sm:inline-flex h-8 px-3 rounded-full bg-[#F5F3FA] hover:bg-[#EEEBF4] text-xs font-semibold text-[#17151F] items-center gap-0.5">
                      Open<ChevronRight className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => dismiss([n.id])} aria-label={`Dismiss ${n.title}`} title="Dismiss"
                      className="w-8 h-8 rounded-full text-[#6B6680] hover:bg-[#F5F3FA] hover:text-[#17151F] flex items-center justify-center">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {visible.length > shown && (
        <div className="text-center">
          <p className="text-[13px] text-[#6B6680] tabular-nums">{num(shown)} of {num(visible.length)}</p>
          <button type="button" onClick={() => setShown(x => x + PART)} className="mt-2 h-11 px-6 rounded-full bg-white text-[14px] font-semibold text-[#17151F] shadow-[0_1px_2px_rgba(22,18,40,.06)] hover:bg-[#F7F5FB]">Show more</button>
        </div>
      )}

      <WhatsAppModal preferCategory={waFor?.type === "upcoming" ? "event_reminder" : "payment_reminder"} onClose={() => setWaFor(null)}
        booking={waFor ? { id: waFor.bookingId ?? "", bookingNumber: waFor.bookingNumber ?? "", client: waFor.client } : null} />
    </div>
  );
}
