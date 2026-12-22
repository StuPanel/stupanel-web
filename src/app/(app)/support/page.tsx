"use client";

/**
 * Help & Support (Faisal 22-DEC-2026): the studio's tickets on the left, the open one on the right (one at a time on a phone).
 * An answer shows as new until it is read; a message always reaches StuPanel, also in a solved or closed ticket.
 */
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Check, LifeBuoy, Loader2, MessageCircle, Plus, Send, Star } from "lucide-react";
import { CARD_SHADOW, Chips, EmptyState, MainButton, PageHeader, Pager, RowsSkeleton, SearchField } from "@/components/ui/apple";
import { Field, FormDrawer, FormGroup, inputCls, PillPicker } from "@/components/ui/form-kit";
import { MessagePictures, PictureButton, PictureTray, usePictures } from "@/components/support/pictures";
import { askConfirm, notify } from "@/components/feedback";
import { ago, CATEGORIES, categoryLabel, sendKey, SUPPORT_READ_EVENT, supportApi, when, type Picture } from "@/lib/support";
import { cn } from "@/lib/utils";

type Status = "open" | "in_progress" | "waiting" | "resolved" | "closed";
interface Ticket { id: string; ticketNumber: string; subject: string; status: Status; priority: string; category: string; createdAt: string; lastMessageAt: string; unread: boolean; _count: { messages: number }; messages: { content: string; senderType: string }[] }
interface Msg { id: string; senderType: string; kind: string; content: string; createdAt: string; mine: boolean; senderName: string; attachments: Picture[] }
interface Detail extends Omit<Ticket, "unread" | "_count" | "messages"> { rating: number | null; ratingNote: string | null; more: boolean; messages: Msg[] }
interface Stats { open: number; inProgress: number; waiting: number; resolved: number; closed: number; total: number; unread: number; note: string }

const STATUS: Record<Status, { label: string; cls: string }> = {
  open: { label: "Sent to StuPanel", cls: "bg-[#FFF3DC] text-[#8A5200]" },
  in_progress: { label: "StuPanel is on it", cls: "bg-[#E3EEF9] text-[#1F5C99]" },
  waiting: { label: "Answered", cls: "bg-[#EEE8FD] text-[#5B3FD0]" },
  resolved: { label: "Solved", cls: "bg-[#E0F4EA] text-[#14694A]" },
  closed: { label: "Closed", cls: "bg-[#EEEBF4] text-[#5E5970]" },
};
const Badge = ({ s }: { s: Status }) => <span className={cn("inline-flex items-center h-6 px-2.5 rounded-full text-xs font-semibold whitespace-nowrap", STATUS[s]?.cls)}>{STATUS[s]?.label ?? s}</span>;
const uploadPicture = (form: FormData) => supportApi<Picture>("/files", { form });
const visible = () => document.visibilityState === "visible";

export default function SupportPage() {
  return <Suspense fallback={<RowsSkeleton />}><Support /></Suspense>;
}

function Support() {
  const router = useRouter(), path = usePathname(), openId = useSearchParams().get("ticket");
  const [stats, setStats] = useState<Stats | null>(null);
  const [rows, setRows] = useState<Ticket[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [filter, setFilter] = useState<"" | "live" | "done">("");
  const [q, setQ] = useState(""), [search, setSearch] = useState("");
  const [page, setPage] = useState(1), [pages, setPages] = useState(1);
  const [making, setMaking] = useState(false);
  const turn = useRef(0);

  useEffect(() => { const t = setTimeout(() => { setSearch(q.trim()); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);
  const load = useCallback(async () => {
    const mine = ++turn.current;
    try {
      const qs = new URLSearchParams({ page: String(page), ...(filter && { status: filter }), ...(search && { search }) });
      const [list, s] = await Promise.all([supportApi<{ items: Ticket[]; pages: number }>(`/tickets?${qs}`), supportApi<Stats>("/stats")]);
      if (mine !== turn.current) return; // an older answer must not cover a newer one
      setRows(list.items); setPages(list.pages || 1); setStats(s); setFailed(null);
    } catch (e) { if (mine === turn.current) setFailed((e as Error).message); }
  }, [page, filter, search]);
  useEffect(() => {
    const first = setTimeout(load, 0);
    const t = setInterval(() => { if (visible()) void load(); }, 60_000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [load]);

  const go = (id: string | null) => router.push(id ? `${path}?ticket=${id}` : path, { scroll: false });
  const live = stats ? stats.open + stats.inProgress + stats.waiting : 0;

  return (
    <div>
      <div className={cn(openId && "hidden lg:block")}>
        <PageHeader icon={LifeBuoy} color="teal" title="Support" sub={stats?.note ?? "Get help from the StuPanel team"}>
          <MainButton icon={Plus} onClick={() => setMaking(true)}>New ticket</MainButton>
        </PageHeader>
      </div>

      {failed && !rows ? (
        <EmptyState icon={LifeBuoy} title="Tickets could not be loaded" text={failed} action={<MainButton onClick={() => { setFailed(null); void load(); }}>Try again</MainButton>} />
      ) : stats && stats.total === 0 && !openId ? (
        <EmptyState icon={MessageCircle} title="How can we help?" text="Tell us what is not working or what you want to know. Pictures of the screen help a lot." action={<MainButton icon={Plus} onClick={() => setMaking(true)}>Write to StuPanel</MainButton>} />
      ) : (
        <div className="lg:grid lg:grid-cols-[minmax(320px,400px)_minmax(0,1fr)] lg:gap-5 lg:items-start">
          <div className={cn(openId && "hidden lg:block")}>
            <SearchField value={q} onChange={setQ} placeholder="Title or ticket number" className="mb-3" />
            <Chips label="Which tickets" value={filter} onChange={v => { setFilter(v); setPage(1); }}
              options={[{ value: "", label: "All", count: stats?.total }, { value: "live", label: "Open", count: live }, { value: "done", label: "Solved", count: stats ? stats.resolved + stats.closed : undefined }]} />
            {!rows ? <RowsSkeleton n={4} /> : rows.length === 0 ? (
              <p className={cn("bg-white rounded-[20px] py-10 px-6 text-center text-sm text-[#6B6680]", CARD_SHADOW)}>{search ? `No ticket matches "${search}".` : "No tickets here."}</p>
            ) : (
              <ul className={cn("bg-white rounded-[20px] overflow-hidden divide-y divide-[#EEEBF4]", CARD_SHADOW)}>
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
      {making && <NewTicket onClose={() => setMaking(false)} onMade={id => { setMaking(false); void load(); go(id); }} />}
    </div>
  );
}

function Conversation({ id, onBack, onChanged }: { id: string; onBack: () => void; onChanged: () => void }) {
  const [d, setD] = useState<Detail | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState("");
  const [older, setOlder] = useState<Msg[]>([]), [moreOld, setMoreOld] = useState<boolean | null>(null);
  const key = useRef(sendKey());
  const box = useRef<HTMLDivElement>(null), lastId = useRef("");
  const changed = useRef(onChanged);
  useEffect(() => { changed.current = onChanged; }, [onChanged]);
  const pics = usePictures(uploadPicture, setErr);

  const load = useCallback(async () => {
    try {
      const t = await supportApi<Detail>(`/tickets/${id}`);
      setD(t); setFailed(null);
      const last = t.messages.at(-1)?.id ?? "";
      if (last !== lastId.current) {
        lastId.current = last;
        requestAnimationFrame(() => box.current?.scrollTo({ top: box.current.scrollHeight }));
        window.dispatchEvent(new Event(SUPPORT_READ_EVENT));
        changed.current();
      }
    } catch (e) { setFailed((e as Error).message); }
  }, [id]);
  useEffect(() => {
    const first = setTimeout(load, 0);
    const t = setInterval(() => { if (visible()) void load(); }, 15_000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [load]);

  async function send() {
    if (sending || pics.busy || (!text.trim() && !pics.ready.length)) return;
    setSending(true); setErr("");
    try {
      await supportApi(`/tickets/${id}/reply`, { body: { content: text.trim(), key: key.current, ...(pics.ready.length ? { files: pics.ready } : {}) } });
      key.current = sendKey(); setText(""); pics.clear();
      await load();
    } catch (e) { setErr((e as Error).message); } // the text stays, nothing typed is lost
    setSending(false);
  }
  async function solve() {
    if (!await askConfirm({ title: "Is it solved?", message: "You can write here again any time and it opens again.", confirmLabel: "Yes, solved", cancelLabel: "Not yet" })) return;
    try { await supportApi(`/tickets/${id}/solve`, { method: "POST" }); await load(); } catch (e) { notify((e as Error).message, { error: true }); }
  }
  async function loadOlder() {
    const first = older[0] ?? d?.messages[0];
    if (!first) return;
    try { const p = await supportApi<Detail>(`/tickets/${id}?before=${encodeURIComponent(first.createdAt)}`); setOlder(o => [...p.messages, ...o]); setMoreOld(p.more); } catch (e) { notify((e as Error).message, { error: true }); }
  }

  if (!d) return failed
    ? <EmptyState icon={LifeBuoy} title="This ticket could not be opened" text={failed} action={<MainButton onClick={onBack}>All tickets</MainButton>} />
    : <RowsSkeleton n={3} />;
  const done = d.status === "resolved" || d.status === "closed";
  const seen = new Set(d.messages.map(m => m.id));
  const all = [...older.filter(m => !seen.has(m.id)), ...d.messages];

  return (
    <section aria-label={d.subject} className={cn("bg-white rounded-[20px] flex flex-col overflow-hidden h-[calc(100dvh-190px)] min-h-[440px] lg:h-[calc(100dvh-210px)]", CARD_SHADOW)}>
      <header className="px-4 sm:px-5 py-3.5 border-b border-[#EEEBF4] flex items-start gap-3">
        <button type="button" onClick={onBack} aria-label="All tickets" className="lg:hidden w-10 h-10 -ml-1 rounded-full bg-[#F5F3FA] text-[#4A4658] flex items-center justify-center flex-shrink-0"><ArrowLeft className="w-[18px] h-[18px]" /></button>
        <div className="flex-1 min-w-0">
          <h2 className="text-[17px] font-bold text-[#17151F] leading-snug break-words">{d.subject}</h2>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1.5"><Badge s={d.status} /><span className="text-xs text-[#6B6680]">{d.ticketNumber}, {categoryLabel(d.category).toLowerCase()}, {when(d.createdAt)}</span></div>
        </div>
        {!done && <button type="button" onClick={solve} className="h-10 px-3.5 rounded-full bg-[#E0F4EA] hover:bg-[#CFECDD] text-[#14694A] text-[13px] font-semibold inline-flex items-center gap-1.5 flex-shrink-0"><Check className="w-4 h-4" />Solved</button>}
      </header>

      <div ref={box} className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-3">
        {(moreOld ?? d.more) && <button type="button" onClick={loadOlder} className="mx-auto block h-9 px-4 rounded-full bg-[#F5F3FA] text-[13px] font-semibold text-[#4A4658]">Older messages</button>}
        {all.map(m => m.kind === "event" ? (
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
      </div>

      {done && <Rate key={d.status} d={d} onSaved={load} />}
      <div className="px-3 sm:px-4 pt-3 pb-3 border-t border-[#EEEBF4]">
        <div className="flex items-end gap-2">
          <PictureButton pics={pics} />
          <textarea value={text} onChange={e => setText(e.target.value)} onPaste={pics.onPaste} rows={1} maxLength={10000} aria-label="Your message"
            placeholder={done ? "Still not right? Write here and it opens again" : "Write a message"}
            onKeyDown={e => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }}
            style={{ fieldSizing: "content" } as React.CSSProperties}
            className={cn(inputCls, "h-auto min-h-[44px] max-h-40 py-2.5 resize-none flex-1 text-base sm:text-[15px]")} />
          <button type="button" onClick={send} disabled={sending || pics.busy || (!text.trim() && !pics.ready.length)} aria-label="Send"
            className="w-11 h-11 rounded-full bg-[#7D5CEF] hover:bg-[#6143CF] disabled:opacity-40 text-white flex items-center justify-center flex-shrink-0">{sending ? <Loader2 className="w-[18px] h-[18px] animate-spin" /> : <Send className="w-[18px] h-[18px]" />}</button>
        </div>
        <PictureTray pics={pics} />
        {(err || failed) && <p role="alert" className="text-[13px] text-[#C2304F] mt-2 px-1">{err || failed}</p>}
      </div>
    </section>
  );
}

function Rate({ d, onSaved }: { d: Detail; onSaved: () => Promise<void> }) {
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
  const [subject, setSubject] = useState(""), [content, setContent] = useState("");
  const [category, setCategory] = useState("general"), [priority, setPriority] = useState("medium");
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const key = useRef(sendKey());
  const pics = usePictures(uploadPicture, setErr);
  async function send() {
    if (busy) return;
    if (!subject.trim() || !content.trim()) return setErr("Write a title and what happened.");
    setBusy(true); setErr("");
    try {
      const t = await supportApi<{ id: string }>("/tickets", { body: { subject: subject.trim(), content: content.trim(), category, priority, key: key.current, page: window.location.pathname, ...(pics.ready.length ? { files: pics.ready } : {}) } });
      onMade(t.id);
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  }
  async function close() {
    if ((subject.trim() || content.trim()) && !await askConfirm({ title: "Leave without sending?", message: "What you wrote is not kept.", confirmLabel: "Leave", cancelLabel: "Keep writing" })) return;
    onClose();
  }
  return (
    <FormDrawer open onClose={close} icon={LifeBuoy} color="teal" title="New ticket" sub="We answer here and by email"
      footer={<div className="w-full">
        {err && <p role="alert" className="text-[13px] text-[#C2304F] mb-2.5">{err}</p>}
        <button type="button" onClick={send} disabled={busy || pics.busy} className="w-full h-12 rounded-full bg-[#7D5CEF] hover:bg-[#6143CF] disabled:opacity-50 text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}Send to StuPanel</button>
      </div>}>
      <FormGroup>
        <Field label="What is it about?">{() => <PillPicker label="What is it about" value={category} onChange={setCategory} options={CATEGORIES.map(c => ({ value: c.value as string, label: c.label }))} />}</Field>
        <Field label="Title" required>{id => <input id={id} value={subject} onChange={e => setSubject(e.target.value)} maxLength={255} placeholder="Invoice does not print" className={inputCls} />}</Field>
        <Field label="What happened?" required hint="What did you press, and what did you see?">
          {id => <textarea id={id} value={content} onChange={e => setContent(e.target.value)} onPaste={pics.onPaste} rows={6} maxLength={10000} className={cn(inputCls, "h-auto py-3 resize-y min-h-[130px]")} />}
        </Field>
        <div className="px-4 py-3.5"><PictureButton pics={pics} label="Add pictures" /><PictureTray pics={pics} /></div>
      </FormGroup>
      <FormGroup>
        <Field label="Can you still work?">{() => <PillPicker label="Can you still work" value={priority} onChange={setPriority} options={[{ value: "low", label: "Just a question" }, { value: "medium", label: "Yes, but it is a problem" }, { value: "high", label: "No, I am stuck" }]} />}</Field>
      </FormGroup>
    </FormDrawer>
  );
}
