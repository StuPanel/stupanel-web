"use client";

/**
 * Help & Support (Faisal 22-DEC-2026): the studio's tickets on the left, the open one on the right (one at a time on a phone).
 * An answer shows as new until it is read; a message always reaches StuPanel, also in a solved or closed ticket.
 */
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowDown, ArrowLeft, Check, LifeBuoy, Loader2, MessageCircle, Plus, Send, Star } from "lucide-react";
import { CARD_SHADOW, Chips, EmptyState, MainButton, PageHeader, Pager, RowsSkeleton, SearchField } from "@/components/ui/apple";
import { Field, FormDrawer, FormGroup, inputCls, PillPicker } from "@/components/ui/form-kit";
import { MessagePictures, PictureButton, PictureTray, pastePictures } from "@/components/support/pictures";
import { Outbox } from "@/components/support/outbox";
import { NotFresh, NotLoaded } from "@/components/ui/section-state";
import { API_URL as API } from "@/lib/api";
import { askFor, isRec, nums, useListAsk, type Read, type Rec } from "@/lib/use-section";
import { usePolled, useSeen } from "@/lib/chat-thread";
import { sendJson } from "@/lib/saver";
import { went, whyNot } from "@/lib/confirmed";
import { useSupportDraft } from "@/lib/support-draft";
import { useTalk } from "@/lib/support-talk";
import { isSupportTab } from "@/lib/support-tab";
import { askConfirm, notify } from "@/components/feedback";
import { ago, CATEGORIES, categoryLabel, SUPPORT_READ_EVENT, supportApi, when, type Picture } from "@/lib/support";
import { cn } from "@/lib/utils";

type Status = "open" | "in_progress" | "waiting" | "resolved" | "closed";
interface Ticket { id: string; ticketNumber: string; subject: string; status: Status; priority: string; category: string; createdAt: string; lastMessageAt: string; unread: boolean; _count: { messages: number }; messages: { content: string; senderType: string }[] }
interface Msg { id: string; senderType: string; kind: string; content: string; createdAt: string; mine: boolean; /** Its own send, when this person wrote it. */ key?: string; senderName: string; attachments: Picture[] }
interface Detail extends Omit<Ticket, "unread" | "_count" | "messages"> { rating: number | null; ratingNote: string | null; more: boolean; unread: boolean; messages: Msg[] }
interface Stats { open: number; inProgress: number; waiting: number; resolved: number; closed: number; total: number; unread: number; note: string }

const STATUS: Record<Status, { label: string; cls: string }> = {
  open: { label: "Sent to StuPanel", cls: "bg-[#FFF3DC] text-[#8A5200]" },
  in_progress: { label: "StuPanel is on it", cls: "bg-[#E3EEF9] text-[#1F5C99]" },
  waiting: { label: "Answered", cls: "bg-[#EEE8FD] text-[#5B3FD0]" },
  resolved: { label: "Solved", cls: "bg-[#E0F4EA] text-[#14694A]" },
  closed: { label: "Closed", cls: "bg-[#EEEBF4] text-[#5E5970]" },
};
const Badge = ({ s }: { s: Status }) => <span className={cn("inline-flex items-center h-6 px-2.5 rounded-full text-xs font-semibold whitespace-nowrap", STATUS[s]?.cls)}>{STATUS[s]?.label ?? s}</span>;
const isTicket = (v: unknown) => isRec(v) && typeof v.id === "string" && typeof v.subject === "string" && typeof v.status === "string" && Array.isArray(v.messages);
const readList: Read<{ items: Ticket[]; pages: number }> = v => (isRec(v) && Array.isArray(v.items) && v.items.every(isTicket) && typeof v.pages === "number" ? { items: v.items as Ticket[], pages: Math.max(1, v.pages) } : null);
const readStats: Read<Stats> = v => (nums(v, ["open", "inProgress", "waiting", "resolved", "closed", "total"]) && typeof v.note === "string" ? v as unknown as Stats : null);
const readTicket: Read<Detail> = v => (isTicket(v) && typeof (v as Rec).more === "boolean" && ((v as Rec).messages as unknown[]).every(m => isRec(m) && typeof m.id === "string" && typeof m.createdAt === "string" && typeof m.content === "string") ? v as unknown as Detail : null);
const visible = () => document.visibilityState === "visible";

export default function SupportPage() {
  return <Suspense fallback={<RowsSkeleton />}><Support /></Suspense>;
}

function Support() {
  const router = useRouter(), path = usePathname(), openId = useSearchParams().get("ticket");
  const ask = useListAsk(), { search, page, setPage } = ask, filter = ask.filter as "" | "live" | "done";
  const [making, setMaking] = useState(false);
  // The list and the counts: each with its own answer, its own trouble and its own "again".
  const list = usePolled(`${API}/support/tickets?${new URLSearchParams({ page: String(page), ...(filter && { status: filter }), ...(search && { search }) })}`, useCallback((url: string, stop: AbortController) => askFor(url, readList, stop), []), 60_000);
  const counts = usePolled(`${API}/support/stats`, useCallback((url: string, stop: AbortController) => askFor(url, readStats, stop), []), 60_000);
  const rows = list.data?.items ?? null, pages = list.data?.pages ?? 1, stats = counts.data;
  const { load: loadList } = list, { load: loadCounts } = counts;
  const load = useCallback(() => { void loadList(); void loadCounts(); }, [loadList, loadCounts]);
  // Tickets moved out of this filter meanwhile: the last page that is still there.
  useEffect(() => { if (list.data && page > list.data.pages) setPage(list.data.pages); }, [list.data, page, setPage]);

  const go = (id: string | null) => router.push(id ? `${path}?ticket=${id}` : path, { scroll: false });
  const live = stats ? stats.open + stats.inProgress + stats.waiting : 0;

  return (
    <div>
      <div className={cn(openId && "hidden lg:block")}>
        <PageHeader icon={LifeBuoy} color="teal" title="Support" sub={stats?.note ?? "Get help from the StuPanel team"}>
          <MainButton icon={Plus} onClick={() => setMaking(true)}>New ticket</MainButton>
        </PageHeader>
      </div>

      {stats?.total === 0 && rows?.length === 0 && !filter && !search && !openId ? (
        <EmptyState icon={MessageCircle} title="How can we help?" text="Tell us what is not working or what you want to know. Pictures of the screen help a lot." action={<MainButton icon={Plus} onClick={() => setMaking(true)}>Write to StuPanel</MainButton>} />
      ) : (
        <div className="lg:grid lg:grid-cols-[minmax(320px,400px)_minmax(0,1fr)] lg:gap-5 lg:items-start">
          <div className={cn(openId && "hidden lg:block")}>
            <SearchField value={ask.typed} onChange={ask.setTyped} busy={ask.typing} placeholder="Title or ticket number" className="mb-3" />
            <Chips label="Which tickets" value={filter} onChange={ask.setFilter}
              options={[{ value: "", label: "All", count: stats?.total }, { value: "live", label: "Open", count: stats ? live : undefined }, { value: "done", label: "Solved", count: stats ? stats.resolved + stats.closed : undefined }]} />
            {counts.failed && <p role="alert" className="mb-3 px-1 text-[13px] text-[#8A5200]">{stats ? "The counts are from before." : "The counts did not load."} <button type="button" onClick={() => void loadCounts()} className="font-semibold underline underline-offset-2">Count again</button></p>}
            {list.failed && rows && <NotFresh className="mb-3" what="Your tickets could not be read again. What you see is from before." onRetry={() => void loadList()} />}
            {!rows && list.failed ? <div className={cn("bg-white rounded-[20px]", CARD_SHADOW)}><NotLoaded what="Your tickets did not load." onRetry={() => void loadList()} className="py-10" /></div>
              : !rows ? <RowsSkeleton n={4} /> : rows.length === 0 ? (
              <p className={cn("bg-white rounded-[20px] py-10 px-6 text-center text-sm text-[#6B6680]", CARD_SHADOW)}>{search ? `No ticket matches "${search}".` : "No tickets here."}</p>
            ) : (
              <ul aria-busy={ask.typing} className={cn("bg-white rounded-[20px] overflow-hidden divide-y divide-[#EEEBF4] transition-opacity", CARD_SHADOW, ask.typing && "opacity-50")}>
                {rows.map(t => {
                  const last = t.messages[0], isNew = t.unread && t.id !== openId;
                  return (
                    <li key={t.id}>
                      <button type="button" onClick={() => go(t.id)} aria-current={t.id === openId ? "true" : undefined}
                        className={cn("w-full text-left px-4 py-3.5 transition-colors", t.id === openId ? "bg-[#F3EFFE]" : "hover:bg-[#F7F5FB]")}>
                        <span className="flex items-center gap-2">
                          {isNew && <span className="w-2.5 h-2.5 rounded-full bg-[#7D5CEF] flex-shrink-0"><span className="sr-only">New answer</span></span>}
                          <span className={cn("flex-1 min-w-0 truncate text-[15px] text-[#17151F]", isNew ? "font-bold" : "font-semibold")}>{t.subject}</span>
                          <span className="text-xs text-[#6B6680] flex-shrink-0">{ago(t.lastMessageAt)}</span>
                        </span>
                        {last && <span className={cn("block text-[13px] truncate mt-0.5", isNew ? "text-[#33303F] font-medium" : "text-[#6B6680]")}>{last.senderType === "studio" ? "" : "StuPanel: "}{last.content || "Picture"}</span>}
                        <span className="flex items-center gap-2 mt-2"><Badge s={t.status} /><span className="text-xs text-[#6B6680]">{t.ticketNumber}</span></span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="mt-3"><Pager page={page} pages={pages} onChange={setPage} /></div>
          </div>

          {openId ? <Conversation key={openId} id={openId} onBack={() => go(null)} onChanged={load} /> : (
            <div className={cn("hidden lg:flex bg-white rounded-[20px] min-h-[420px] flex-col items-center justify-center text-center px-6", CARD_SHADOW)}>
              <MessageCircle className="w-8 h-8 text-[#B5B0C4]" /><p className="mt-3 text-sm text-[#6B6680]">Pick a ticket to read it</p>
            </div>
          )}
        </div>
      )}
      {making && <NewTicket onClose={() => setMaking(false)} onMade={id => { setMaking(false); load(); go(id); }} />}
    </div>
  );
}

function Conversation({ id, onBack, onChanged }: { id: string; onBack: () => void; onChanged: () => void }) {
  const talk = useTalk<Msg, Detail>({ url: `${API}/support/tickets/${id}?ack=0`, read: readTicket, older: m => `${API}/support/tickets/${id}?ack=0&before=${m}` });
  const { d, list, lastId, box, load, soon, patch, toEnd } = talk;
  const [err, setErr] = useState(""), [solving, setSolving] = useState(false);
  const changed = useRef(onChanged);
  useEffect(() => { changed.current = onChanged; }, [onChanged]);
  const front = useSeen();

  useEffect(() => { const t = setInterval(() => { if (visible()) soon(); }, 15_000); return () => clearInterval(t); }, [soon]);
  // Another message: the list beside it shows it too.
  useEffect(() => { if (lastId) changed.current(); }, [lastId]);

  // An answer is read once it is on the screen, and only up to the message that is. Not by StuPanel itself on a visit.
  const telling = useRef(false), unread = !!d?.unread;
  useEffect(() => {
    if (!unread || !lastId || !front || !talk.atEnd || telling.current || isSupportTab()) return;
    telling.current = true;
    void sendJson("POST", `/support/tickets/${id}/seen`, { messageId: lastId }).then(r => {
      telling.current = false;
      if (!went(r) || r.data?.unread !== false) return; // not surely read: said again with the next look
      patch(x => ({ ...x, unread: false }));
      window.dispatchEvent(new Event(SUPPORT_READ_EVENT)); changed.current();
    });
  }, [d, unread, lastId, front, talk.atEnd, id, patch]);

  const draft = useSupportDraft({
    name: id, upload: "/support/files",
    post: o => sendJson("POST", `/support/tickets/${id}/reply`, { content: o.text, key: o.key, ...o.extra, ...(o.files.length ? { files: o.files } : {}) }),
    onHere: load,
  });
  const { settle } = draft;
  useEffect(() => { if (list) settle(list.flatMap(m => (m.key ? [m.key] : []))); }, [list, settle]);

  // Something changed at the end (sending, not known, not sent): whoever reads there sees it.
  const ending = draft.out.map(o => o.key + o.state).join() + talk.failed, { atEnd } = talk;
  useEffect(() => { if (atEnd) toEnd(); }, [ending]); // eslint-disable-line react-hooks/exhaustive-deps

  function send() {
    if (draft.sending) return;
    const why = draft.send(lastId ? { seen: lastId } : {});
    setErr(why); if (!why) toEnd();
  }
  async function solve() {
    if (!await askConfirm({ title: "Is it solved?", message: "You can write here again any time and it opens again.", confirmLabel: "Yes, solved", cancelLabel: "Not yet" })) return;
    setSolving(true);
    const r = await sendJson("POST", `/support/tickets/${id}/solve`, lastId ? { seen: lastId } : {}), now = await load();
    setSolving(false);
    if (!went(r) && (!now || !["resolved", "closed"].includes(now.status))) notify(whyNot(r, now ? "No answer came, and the ticket is still open. Press Solved again." : "No answer came, so it may or may not be solved. Look again in a moment."), { error: true });
    changed.current();
  }

  if (!d || !list) return talk.failed && !talk.busy
    ? <div className={cn("bg-white rounded-[20px] py-12 px-6 text-center", CARD_SHADOW)} role="alert">
        <p className="text-base font-bold text-[#17151F]">{talk.status === 404 ? "This ticket is not here" : "This ticket did not load"}</p>
        <p className="text-sm text-[#6B6680] mt-1">{talk.status === 404 ? "It may belong to somebody else in your studio." : "Nothing in it is changed."}</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {talk.status !== 404 && <MainButton onClick={talk.retry}>Load it again</MainButton>}
          <button type="button" onClick={onBack} className="h-11 px-5 rounded-full bg-[#F1EFF6] text-sm font-semibold text-[#17151F]">All tickets</button>
        </div>
      </div>
    : <RowsSkeleton n={3} />;
  const done = d.status === "resolved" || d.status === "closed";

  return (
    <section aria-label={d.subject} className={cn("bg-white rounded-[20px] flex flex-col overflow-hidden h-[calc(100dvh-190px)] min-h-[440px] lg:h-[calc(100dvh-210px)]", CARD_SHADOW)}>
      <header className="px-4 sm:px-5 py-3.5 border-b border-[#EEEBF4] flex items-start gap-3">
        <button type="button" onClick={onBack} aria-label="All tickets" className="lg:hidden w-10 h-10 -ml-1 rounded-full bg-[#F5F3FA] text-[#4A4658] flex items-center justify-center flex-shrink-0"><ArrowLeft className="w-[18px] h-[18px]" /></button>
        <div className="flex-1 min-w-0">
          <h2 className="text-[17px] font-bold text-[#17151F] leading-snug break-words">{d.subject}</h2>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1.5"><Badge s={d.status} /><span className="text-xs text-[#6B6680]">{d.ticketNumber}, {categoryLabel(d.category).toLowerCase()}, {when(d.createdAt)}</span></div>
        </div>
        {!done && <button type="button" onClick={solve} disabled={solving} className="disabled:opacity-60 h-10 px-3.5 rounded-full bg-[#E0F4EA] hover:bg-[#CFECDD] text-[#14694A] text-[13px] font-semibold inline-flex items-center gap-1.5 flex-shrink-0"><Check className="w-4 h-4" />Solved</button>}
      </header>

      {talk.failed && !talk.busy && <NotFresh className="mx-3 mt-3" what="This ticket could not be read again. What you see is from before." onRetry={talk.retry} />}
      <div className="relative flex-1 min-h-0">
      <div ref={box} onScroll={talk.look} style={{ overflowAnchor: "none" }} className="h-full overflow-y-auto px-4 sm:px-5 py-4 space-y-3">
        {talk.older !== "no" && <div className="text-center">{talk.older === "error" && <p role="alert" className="text-[13px] text-[#8A5200] mb-1.5">The older messages did not load.</p>}<button type="button" onClick={talk.showOlder} disabled={talk.older === "loading"} className="h-10 px-4 rounded-full bg-[#F5F3FA] text-[13px] font-semibold text-[#4A4658] inline-flex items-center gap-2">{talk.older === "loading" && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden />}{talk.older === "error" ? "Try again" : "Older messages"}</button></div>}
        {list.map(m => m.kind === "event" ? (
          <p key={m.id} className="text-center text-xs text-[#6B6680] py-1">{m.senderType === "studio" ? `${m.mine ? "You" : m.senderName}: ${m.content.charAt(0).toLowerCase()}${m.content.slice(1)}` : m.content}, {when(m.createdAt)}</p>
        ) : (
          <div key={m.id} className={cn("flex", m.senderType === "studio" ? "justify-end" : "justify-start")}>
            <div className={cn("max-w-[85%] sm:max-w-[75%] rounded-[18px] px-4 py-2.5", m.senderType === "studio" ? "bg-[#5B3FD0] text-white rounded-br-[6px]" : "bg-[#F3F1F8] text-[#17151F] rounded-bl-[6px]")}>
              <p className={cn("text-xs mb-0.5", m.senderType === "studio" ? "text-white/80" : "text-[#5E5970]")}><b className="font-semibold">{m.mine ? "You" : m.senderName}</b> {when(m.createdAt)}</p>
              {m.content && <p className="text-[15px] leading-relaxed whitespace-pre-wrap break-words">{m.content}</p>}
              <MessagePictures list={m.attachments} />
            </div>
          </div>
        ))}
        <Outbox draft={draft} />
      </div>
      {talk.below && <button type="button" onClick={toEnd} className="absolute bottom-3 left-1/2 -translate-x-1/2 h-10 px-4 rounded-full bg-[#5B3FD0] text-white text-[13px] font-semibold shadow-lg inline-flex items-center gap-1.5"><ArrowDown className="w-4 h-4" aria-hidden />New message</button>}
      </div>

      {done && <Rate key={d.status} d={d} onSaved={load} />}
      <div className="px-3 sm:px-4 pt-3 pb-3 border-t border-[#EEEBF4]">
        <div className="flex items-end gap-2">
          <PictureButton pics={draft.pics} onError={setErr} />
          <textarea value={draft.text} onChange={e => { draft.setText(e.target.value); if (err) setErr(""); }} onPaste={pastePictures(draft.pics, setErr)} rows={1} maxLength={10000} aria-label="Your message"
            placeholder={done ? "Still not right? Write here and it opens again" : "Write a message"}
            onKeyDown={e => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}
            style={{ fieldSizing: "content" } as React.CSSProperties}
            className={cn(inputCls, "h-auto min-h-[44px] max-h-40 py-2.5 resize-none flex-1 text-base sm:text-[15px]")} />
          <button type="button" onClick={send} disabled={draft.sending || draft.pics.busy || (!draft.text.trim() && !draft.pics.items.length)} aria-label="Send"
            className="w-11 h-11 rounded-full bg-[#7D5CEF] hover:bg-[#6143CF] disabled:opacity-40 text-white flex items-center justify-center flex-shrink-0">{draft.sending ? <Loader2 className="w-[18px] h-[18px] animate-spin" /> : <Send className="w-[18px] h-[18px]" />}</button>
        </div>
        <PictureTray pics={draft.pics} />
        {err && <p role="alert" className="text-[13px] text-[#C2304F] mt-2 px-1">{err}</p>}
      </div>
    </section>
  );
}

function Rate({ d, onSaved }: { d: Detail; onSaved: () => Promise<unknown> }) {
  const [stars, setStars] = useState(d.rating ?? 0), [note, setNote] = useState(d.ratingNote ?? ""), [edit, setEdit] = useState(!d.rating), [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try { await supportApi(`/tickets/${d.id}/rate`, { body: { rating: stars, note: note.trim() } }); await onSaved(); setEdit(false); notify("Thank you"); } catch (e) { notify((e as Error).message, { error: true }); }
    setBusy(false);
  }
  return (
    <div className="px-4 sm:px-5 py-3 border-t border-[#EEEBF4] bg-[#FAF9FD]">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className="text-sm font-semibold text-[#17151F]">{edit ? "How was our help?" : "Your rating"}</p>
        <div className="flex" role="radiogroup" aria-label="Rating">
          {[1, 2, 3, 4, 5].map(n => (
            <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={`${n} of 5`} onClick={() => { setStars(n); setEdit(true); }} className="w-10 h-10 flex items-center justify-center">
              <Star className={cn("w-6 h-6", n <= stars ? "fill-[#E9A63A] text-[#E9A63A]" : "text-[#B5B0C4]")} />
            </button>
          ))}
        </div>
      </div>
      {edit && stars > 0 && (
        <div className="flex gap-2 mt-1">
          <input value={note} onChange={e => setNote(e.target.value)} maxLength={1000} aria-label="Anything to add" placeholder="Anything to add? (optional)" className={cn(inputCls, "bg-white")} />
          <button type="button" onClick={save} disabled={busy} className="h-11 px-5 rounded-full bg-[#16141D] text-white text-sm font-semibold disabled:opacity-50">Send</button>
        </div>
      )}
    </div>
  );
}

function NewTicket({ onClose, onMade }: { onClose: () => void; onMade: (id: string) => void }) {
  const [err, setErr] = useState("");
  // Closed while it was on its way: it is sent, but the person is somewhere else now.
  const open = useRef(false);
  useEffect(() => { open.current = true; return () => { open.current = false; }; }, []);
  // What is written stays by itself, also when this window is closed; a send without an answer stays the same one send.
  const draft = useSupportDraft({
    name: "new", upload: "/support/files",
    post: o => sendJson("POST", "/support/tickets", { content: o.text, key: o.key, ...o.extra, ...(o.files.length ? { files: o.files } : {}) }),
    onHere: (_, data) => { if (typeof data?.id !== "string") return; notify("Your ticket is sent"); if (open.current) onMade(data.id); },
  });
  const sent = draft.out[0], now = sent?.extra ?? draft.extra, word = (k: string, or = "") => (typeof now[k] === "string" ? now[k] as string : or);
  const subject = word("subject"), category = word("category", "general"), priority = word("priority", "medium"), content = sent?.text ?? draft.text;
  const held = !!sent && sent.state !== "no", going = !!sent && (sent.state === "sending" || sent.state === "here");
  // Refused, so nothing was made: the words go back into the form, with the reason.
  const { edit } = draft, refusedKey = sent?.state === "no" ? sent.key : "", why = sent?.why ?? "";
  useEffect(() => { if (!refusedKey) return; edit(refusedKey, now); setErr(why); }, [refusedKey]); // eslint-disable-line react-hooks/exhaustive-deps, react-hooks/set-state-in-effect
  const put = (x: Rec) => { draft.setExtra(x); if (err) setErr(""); };
  function send() {
    if (going) return;
    if (sent) { setErr(""); draft.again(sent.key); return; }
    if (!subject.trim() || !content.trim()) return setErr("Write a title and what happened.");
    setErr(draft.send({ subject: subject.trim(), category, priority, page: window.location.pathname }));
  }
  const some = !held && !!(subject || content || draft.pics.items.length);
  return (
    <FormDrawer open onClose={onClose} icon={LifeBuoy} color="teal" title="New ticket" sub="We answer here and by email"
      footer={<div className="w-full">
        {err && <p role="alert" className="text-[13px] text-[#C2304F] mb-2.5">{err}</p>}
        {sent?.state === "unsure" && <p role="alert" className="text-[13px] text-[#8A5200] mb-2.5">No answer came, so your ticket may already be there. Press the button again: it never becomes two.</p>}
        <button type="button" onClick={send} disabled={going || draft.pics.busy} className="w-full h-12 rounded-full bg-[#7D5CEF] hover:bg-[#6143CF] disabled:opacity-50 text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2">{going ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}{sent?.state === "unsure" ? "Send it again" : "Send to StuPanel"}</button>
        {some && <p className="text-xs text-[#6B6680] text-center mt-2.5">Kept here until you send it. <button type="button" onClick={() => { draft.clear(); setErr(""); }} className="font-semibold underline underline-offset-2">Clear it</button></p>}
        {sent?.state === "unsure" && <p className="text-center mt-2.5"><button type="button" onClick={() => draft.forget(sent.key)} className="text-xs font-semibold text-[#6B6680] underline underline-offset-2">Take it away and write another one</button></p>}
      </div>}>
      <fieldset disabled={held} className="min-w-0 disabled:opacity-60">
      <FormGroup>
        <Field label="What is it about?">{() => <PillPicker label="What is it about" value={category} onChange={v => put({ category: v })} options={CATEGORIES.map(c => ({ value: c.value as string, label: c.label }))} />}</Field>
        <Field label="Title" required>{id => <input id={id} value={subject} onChange={e => put({ subject: e.target.value })} maxLength={255} placeholder="Invoice does not print" className={inputCls} />}</Field>
        <Field label="What happened?" required hint="What did you press, and what did you see?">
          {id => <textarea id={id} value={content} onChange={e => { draft.setText(e.target.value); if (err) setErr(""); }} onPaste={pastePictures(draft.pics, setErr)} rows={6} maxLength={10000} className={cn(inputCls, "h-auto py-3 resize-y min-h-[130px]")} />}
        </Field>
        <div className="px-4 py-3.5"><PictureButton pics={draft.pics} onError={setErr} label="Add pictures" /><PictureTray pics={draft.pics} />{sent && sent.pics.length > 0 && <p className="text-[13px] text-[#6B6680] pt-2">{sent.pics.length} picture{sent.pics.length > 1 ? "s" : ""} in it</p>}</div>
      </FormGroup>
      <FormGroup>
        <Field label="Can you still work?">{() => <PillPicker label="Can you still work" value={priority} onChange={v => put({ priority: v })} options={[{ value: "low", label: "Just a question" }, { value: "medium", label: "Yes, but it is a problem" }, { value: "high", label: "No, I am stuck" }]} />}</Field>
      </FormGroup>
      </fieldset>
    </FormDrawer>
  );
}
