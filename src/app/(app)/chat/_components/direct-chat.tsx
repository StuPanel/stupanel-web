"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch, API_URL as API } from "@/lib/api";
import {
  MessageCircle, Send, Loader2, Search, ChevronLeft, CheckCheck, Check, UserCircle2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { chatTime } from "@/lib/chat-time";
import { chatRead } from "@/lib/chat-unread";
import { readRows, usePolled, useSeen, useThread } from "@/lib/chat-thread";
import { sentBy, useOutbox } from "@/lib/chat-outbox";
import { askFor, isRec } from "@/lib/use-section";
import { OlderRow, OnTheWay, useStay } from "@/components/chat/parts";
import { NotFresh, NotLoaded } from "@/components/ui/section-state";

interface Contact {
  key: string; name: string; avatarUrl?: string | null; sub?: string | null;
  lastMessage: string | null; lastMessageAt: string | null; unreadCount: number;
}

interface DMMessage {
  id: string; content: string; createdAt: string; readAt: string | null;
  senderUserId: string | null; senderClientId: string | null;
}

/** "cinematographer, video_editor" → "Cinematographer, video editor" (role keys are not for reading). */
const roleWords = (t: string) => t.replace(/_/g, " ");

const readContacts = readRows<Contact>(x => isRec(x) && typeof x.key === "string" && typeof x.name === "string" && typeof x.unreadCount === "number");
const askContacts = (url: string, stop: AbortController) => askFor(url, readContacts, stop);
const PART = 30;

/** `unread` = all unread messages of this tab, as the server counts them (the list may show only a search). */
export function DirectChat({ kind, unread }: { kind: "team" | "clients"; unread: number | null }) {
  const [search, setSearch] = useState(""), word = search.trim();
  // Who is asked for: the word a moment after the typing stops, and how many. Another word starts short again.
  const [ask, setAsk] = useState({ word: "", limit: PART });
  useEffect(() => {
    const t = setTimeout(() => setAsk(a => (a.word === word ? a : { word, limit: PART })), word ? 300 : 0);
    return () => clearTimeout(t);
  }, [word]);
  const list = usePolled(kind === "team" ? `${API}/direct-messages/team` : `${API}/direct-messages/clients?limit=${ask.limit}${ask.word ? `&search=${encodeURIComponent(ask.word)}` : ""}`, askContacts, 4000);
  // "Show more" asks the same list again, longer: what was there stays until it is here.
  const [kept, setKept] = useState<{ word: string; rows: Contact[]; total: number } | null>(null);
  if (list.data && (kept?.rows !== list.data.rows)) setKept({ word: ask.word, ...list.data });
  const have = list.data ?? (kept?.word === ask.word ? kept : null);
  const searching = kind === "clients" && (word !== ask.word || (!have && !list.failed));

  const [selected, setSelected] = useState<Contact | null>(null);
  const [mobileShowChat, setMobileShowChat] = useState(false);
  const seen = useSeen(mobileShowChat), scroller = useRef<HTMLDivElement>(null), textareaRef = useRef<HTMLTextAreaElement>(null);
  /** What the server said is left unread after a chat was read; the list's own number counts again once it is newer. */
  const [left, setLeft] = useState<Record<string, { n: number; at: number }>>({});
  const reload = list.load;
  const onRead = useCallback((n: number, read: number, key: string) => {
    setLeft(l => (l[key]?.n === n && !read ? l : { ...l, [key]: { n, at: Date.now() } }));
    if (read) chatRead(0);
  }, []);
  const contacts = (have?.rows ?? []).filter(c => kind !== "team" || c.name.toLowerCase().includes(word.toLowerCase()))
    .map(c => { const l = left[c.key]; return l && l.at > list.at ? { ...c, unreadCount: l.n } : c; });

  const key = selected?.key ?? "", param = kind === "team" ? "withUserId" : "withClientId";
  const thread = useThread<DMMessage>({ id: key, seen, onRead, get: (q, signal) => apiFetch(`${API}/direct-messages/thread?${param}=${key}&${q}`, { signal }) });
  const { add, list: messages } = thread;
  const box = useOutbox(key ? `${kind}:${key}` : "",
    (id, content) => sentBy(() => apiFetch(`${API}/direct-messages/send`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ [param]: key, content, id }) })),
    m => { if (isRec(m) && typeof m.id === "string" && typeof m.createdAt === "string") add(m as unknown as DMMessage); void reload(); });
  const { arrived } = box;
  useEffect(() => { if (messages) arrived(new Set(messages.map(m => m.id))); }, [messages]); // eslint-disable-line react-hooks/exhaustive-deps
  const [posted, setPosted] = useState(0), onScroll = useStay(scroller, key, messages, posted);

  function selectContact(c: Contact) { setSelected(c); setMobileShowChat(true); }
  function sendMessage() { if (box.post()) { setPosted(n => n + 1); textareaRef.current?.focus(); } }

  const groupedMessages: { date: string; msgs: DMMessage[] }[] = [];
  for (const msg of messages ?? []) {
    const dateKey = new Date(msg.createdAt).toLocaleDateString("en-BD", { day: "numeric", month: "short", year: "numeric" });
    const last = groupedMessages[groupedMessages.length - 1];
    if (last && last.date === dateKey) last.msgs.push(msg);
    else groupedMessages.push({ date: dateKey, msgs: [msg] });
  }

  const isOutgoing = (msg: DMMessage) => kind === "team" ? msg.senderUserId !== selected?.key : msg.senderClientId === null;
  const emptyLabel = kind === "team" ? "team member" : "client";

  return (
    <div className="flex-1 flex min-h-0">
      {/* Left sidebar — contact list */}
      <div className={cn(
        "w-full md:w-80 flex-shrink-0 border-r border-[#F1EFF6] flex flex-col",
        mobileShowChat ? "hidden md:flex" : "flex"
      )}>
        <div className="px-4 py-4 border-b border-[#F1EFF6]">
          <div className="flex items-center gap-2 mb-3">
            <h2 className="font-bold text-[#17151F] capitalize">{kind}</h2>
            {!!unread && (
              <span className="h-5 min-w-5 px-1.5 rounded-full bg-[#C2304F] text-white text-xs font-bold flex items-center justify-center">
                {unread}
              </span>
            )}
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8A8599]" />
            <input value={search} onChange={e => setSearch(e.target.value)}
              placeholder={kind === "team" ? "Search team member…" : "Search any client to message…"}
              className="w-full h-9 pl-9 pr-3 rounded-xl border border-[#E4E0EC] text-sm focus:outline-none focus:border-indigo-400 bg-[#F7F5FB]" />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {have && list.failed && <NotFresh className="m-3" what="The list could not be read again. What you see is from before." onRetry={() => void reload()} />}
          {!have && list.failed ? (
            <NotLoaded what="The list did not load." onRetry={() => void reload()} className="py-10" />
          ) : !have || searching ? (
            <div role="status" aria-label="Loading" className="flex justify-center py-10"><Loader2 className="w-5 h-5 animate-spin text-indigo-400" /></div>
          ) : contacts.length === 0 ? (
            <div className="text-center py-10 px-4">
              <MessageCircle className="w-8 h-8 text-[#E4E0EC] mx-auto mb-2" />
              <p className="text-sm text-[#8A8599]">{word ? `No ${emptyLabel} found for “${word}”` : `No ${emptyLabel}s yet`}</p>
            </div>
          ) : contacts.map(c => {
              const isActive = selected?.key === c.key;
              return (
                <button key={c.key} onClick={() => selectContact(c)}
                  className={cn("w-full flex items-start gap-3 px-4 py-3 border-b border-[#F7F5FB] hover:bg-[#F7F5FB] transition-colors text-left",
                    isActive && "bg-[#F7F4FE] border-[#EEE8FD]")}>
                  <div className="relative flex-shrink-0 mt-0.5">
                    <div className={cn("w-10 h-10 rounded-full flex items-center justify-center text-white text-xs font-bold",
                      kind === "team" ? "bg-[#7D5CEF]" : "bg-[#1F8A5B]")}>
                      {c.avatarUrl ? <img src={c.avatarUrl} alt="" className="w-full h-full rounded-full object-cover" /> : (c.name[0]?.toUpperCase() ?? "?")}
                    </div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <p className={cn("text-sm font-semibold truncate", isActive ? "text-[#5B3FD0]" : "text-[#17151F]")}>{c.name || "Unnamed"}</p>
                      {c.lastMessageAt && <span className="text-xs text-[#8A8599] flex-shrink-0">{chatTime(c.lastMessageAt)}</span>}
                    </div>
                    {c.sub && <p className="text-xs text-[#8A8599] truncate mt-0.5 first-letter:uppercase">{roleWords(c.sub)}</p>}
                    {c.lastMessage ? (
                      <p className="text-xs text-[#8A8599] truncate mt-0.5">{c.lastMessage}</p>
                    ) : (
                      <p className="text-xs text-[#B5B0C4] mt-0.5 italic">No messages yet — say hi!</p>
                    )}
                  </div>
                  {c.unreadCount > 0 && (
                    <span className="flex-shrink-0 h-5 min-w-5 px-1.5 rounded-full bg-[#C2304F] text-white text-xs font-bold flex items-center justify-center mt-1">
                      {c.unreadCount}
                    </span>
                  )}
                </button>
              );
            })}
          {!searching && have && have.rows.length < have.total && (
            <div className="px-4 py-3 text-center">
              <p className="text-[12.5px] text-[#6B6680] tabular-nums">{have.rows.length} of {have.total} clients</p>
              <button type="button" disabled={!list.data && !list.failed} onClick={() => (list.failed ? void reload() : setAsk(a => ({ ...a, limit: a.limit + PART })))}
                className="mt-1.5 h-10 px-4 rounded-full bg-[#F5F3FA] hover:bg-[#ECE8F5] text-[13px] font-semibold text-[#17151F] inline-flex items-center gap-2 disabled:opacity-60">{!list.data && !list.failed && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />}Show more</button>
            </div>
          )}
        </div>
      </div>

      {/* Right — chat window */}
      <div className={cn("flex-1 flex flex-col min-w-0", !mobileShowChat ? "hidden md:flex" : "flex")}>
        {!selected ? (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center px-4">
              <div className="w-16 h-16 rounded-2xl bg-[#F7F4FE] flex items-center justify-center mx-auto mb-4">
                <UserCircle2 className="w-8 h-8 text-indigo-400" />
              </div>
              <p className="font-semibold text-[#33303F]">Select a {emptyLabel}</p>
              <p className="text-sm text-[#8A8599] mt-1">to start a direct conversation</p>
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3 px-4 py-3 border-b border-[#F1EFF6] bg-white flex-shrink-0">
              <button onClick={() => setMobileShowChat(false)} aria-label="Back to the list" className="md:hidden w-8 h-8 rounded-lg hover:bg-[#F1EFF6] flex items-center justify-center">
                <ChevronLeft className="w-4 h-4 text-[#6B6680]" />
              </button>
              <div className={cn("w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 text-white text-xs font-bold",
                kind === "team" ? "bg-[#7D5CEF]" : "bg-[#1F8A5B]")}>
                {selected.avatarUrl ? <img src={selected.avatarUrl} alt="" className="w-full h-full rounded-full object-cover" /> : (selected.name[0]?.toUpperCase() ?? "?")}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-[#17151F] text-sm truncate">{selected.name || "Unnamed"}</p>
                {selected.sub && <p className="text-xs text-[#8A8599] first-letter:uppercase">{roleWords(selected.sub)}</p>}
              </div>
            </div>

            {messages && thread.failed && <NotFresh className="m-3 mb-0" what="New messages could not be read. What you see is from before." onRetry={thread.retry} />}
            <div ref={scroller} onScroll={onScroll} className="flex-1 overflow-y-auto px-4 py-3 space-y-4 bg-[#F7F5FB]/50">
              <OlderRow state={thread.older} onMore={thread.showOlder} />
              {!messages && thread.failed ? (
                <NotLoaded what="The messages did not load." onRetry={thread.retry} className="py-10" />
              ) : !messages ? (
                <div role="status" aria-label="Loading" className="flex justify-center py-10"><Loader2 className="w-5 h-5 animate-spin text-indigo-400" /></div>
              ) : messages.length === 0 ? (
                !box.out.length && <div className="text-center py-16">
                  <MessageCircle className="sp-empty-icon" />
                  <p className="text-sm text-[#8A8599]">No messages yet</p>
                  <p className="text-xs text-[#B5B0C4] mt-1">Send the first message to {selected.name}</p>
                </div>
              ) : (
                groupedMessages.map(({ date, msgs }) => (
                  <div key={date} className="space-y-2">
                    <div className="flex items-center gap-3 my-2">
                      <div className="flex-1 h-px bg-[#E4E0EC]" />
                      <span className="text-xs font-medium text-[#8A8599] px-2">{date}</span>
                      <div className="flex-1 h-px bg-[#E4E0EC]" />
                    </div>

                    {msgs.map(msg => {
                      const isMe = isOutgoing(msg);
                      return (
                        <div key={msg.id} className={cn("flex animate-in fade-in slide-in-from-bottom-1 duration-200", isMe ? "justify-end" : "justify-start")}>
                          <div className={cn("max-w-xs sm:max-w-sm lg:max-w-md flex flex-col", isMe ? "items-end" : "items-start")}>
                            <div className={cn("px-3 py-2 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]",
                              isMe ? "bg-[#7D5CEF] text-white rounded-br-sm" : "bg-white text-[#17151F] border border-[#E4E0EC] rounded-bl-sm shadow-sm")}>
                              {msg.content}
                            </div>
                            <div className={cn("flex items-center gap-1 mt-1 text-xs", isMe ? "flex-row-reverse" : "flex-row")}>
                              <span className="text-[#8A8599]">{chatTime(msg.createdAt)}</span>
                              {isMe && (
                                msg.readAt
                                  ? <CheckCheck className="w-3 h-3 text-[#7D5CEF]" />
                                  : <Check className="w-3 h-3 text-[#B5B0C4]" />
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))
              )}
              <OnTheWay box={box} bubble="px-3 py-2 rounded-2xl rounded-br-sm text-sm leading-relaxed bg-[#7D5CEF] text-white" />
            </div>

            <div className="px-4 py-3 border-t border-[#F1EFF6] bg-white flex-shrink-0">
              <div className="flex items-end gap-2">
                <div className="flex-1 relative">
                  <textarea
                    ref={textareaRef}
                    value={box.draft}
                    onChange={e => box.setDraft(e.target.value)}
                    onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } }}
                    placeholder="Type a message… (Enter to send, Shift+Enter for new line)"
                    rows={1} maxLength={5000} aria-label="Message"
                    className="w-full px-4 py-2.5 rounded-2xl border border-[#E4E0EC] text-sm resize-none focus:outline-none focus:border-indigo-400 max-h-28 overflow-y-auto leading-relaxed"
                    style={{ minHeight: "42px" }}
                  />
                </div>
                <button
                  onClick={sendMessage} aria-label="Send"
                  disabled={!box.draft.trim()}
                  className="w-10 h-10 rounded-2xl bg-[#7D5CEF] hover:bg-[#5B3FD0] disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center flex-shrink-0 transition-all shadow-sm hover:shadow">
                  <Send className="w-4 h-4 text-white" />
                </button>
              </div>
              <p className="text-xs text-[#B5B0C4] mt-1.5 ml-1">Enter to send · Shift+Enter for new line</p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
