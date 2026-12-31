"use client";
import { SearchInline } from "@/components/ui/apple";

import { useState, useEffect, useRef, useCallback } from "react";
import { apiFetch } from "@/lib/api";
import { io, Socket } from "socket.io-client";
import {
  MessageCircle, Send, Camera, Loader2, Search, ChevronLeft,
  CheckCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { chatTime } from "@/lib/chat-time";
import { notify } from "@/components/feedback";
import { chatRead } from "@/lib/chat-unread";
import { API_URL as API, WS_URL } from "@/lib/api";

const STATUS_COLOR: Record<string, string> = {
  inquiry: "bg-[#C2304F]", quote_sent: "bg-[#9E3A8C]", confirmed: "bg-[#7D5CEF]",
  advance_received: "bg-[#5B3FD0]", in_progress: "bg-[#126B66]", editing: "bg-[#1F5C99]",
  ready_for_delivery: "bg-[#7D5CEF]", delivered: "bg-[#4A4658]", completed: "bg-[#1F8A5B]",
};

interface BookingChat {
  id: string; bookingNumber: string; eventName?: string; status: string;
  client: { firstName: string; lastName?: string };
  lastMessage?: { content: string; user: { firstName: string }; createdAt: string };
  unreadCount: number;
}

interface Message {
  id: string; content: string; createdAt: string; readBy: string[]; bookingId?: string;
  user: { id: string; firstName: string; lastName: string; avatarUrl?: string; isOwner: boolean; memberRoles: string[] };
}

export function ProgramsChat() {
  const [bookings, setBookings] = useState<BookingChat[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [listFailed, setListFailed] = useState(false);
  const [selBooking, setSelBooking] = useState<BookingChat | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [msgLoading, setMsgLoading] = useState(false);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [typingUsers, setTypingUsers] = useState<string[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [myId, setMyId] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const openIdRef = useRef<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [mobileShowChat, setMobileShowChat] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem("access_token") ?? "";
    try {
      const payload = JSON.parse(atob(token.split(".")[1]));
      setMyId(payload.sub);
    } catch {}

    // The sign-in key is read again at every connection: it changes every few minutes, and a chat that reconnected with
    // an old one stayed dead until the page was refreshed.
    const sock = io(`${WS_URL}/chat`, {
      auth: cb => cb({ token: localStorage.getItem("access_token") ?? "" }),
      transports: ["websocket"],
    });
    let again: ReturnType<typeof setTimeout> | null = null, tries = 0, since = 0;
    // The sign-in key changes every few minutes: the connection is told, so it goes on without a break.
    let key = localStorage.getItem("access_token");
    const renew = setInterval(() => {
      const now = localStorage.getItem("access_token");
      if (sock.connected && now && now !== key) { key = now; sock.emit("renew", { token: now }); }
    }, 5_000);
    sock.on("connect", () => {
      setConnected(true);
      since = Date.now(); key = localStorage.getItem("access_token");
      // Back after a break: open the program's chat again (this also brings the messages missed meanwhile).
      if (openIdRef.current) sock.emit("join_booking", { bookingId: openIdRef.current });
    });
    sock.on("history", () => { tries = 0; });
    sock.on("disconnect", why => {
      setConnected(false);
      // It worked for a while, so this is a new break, not one more failed try.
      if (since && Date.now() - since > 30_000) tries = 0;
      // The server closed it (an old key): any API call gets a fresh one, then connect again, a few times at most.
      if (why !== "io server disconnect" || tries >= 5) return;
      again = setTimeout(() => { apiFetch(`${API}/auth/me`).catch(() => null).finally(() => sock.connect()); }, 1000 * 2 ** tries++);
    });
    setSocket(sock);
    return () => { clearInterval(renew); if (again) clearTimeout(again); sock.disconnect(); };
  }, []);

  // The list: programs with messages first. Typing in the search looks through every program of the studio.
  const listSeq = useRef(0);
  const loadList = useCallback(async (q: string) => {
    const n = ++listSeq.current;
    const d = await apiFetch(`${API}/chat/bookings${q ? `?search=${encodeURIComponent(q)}` : ""}`).then(r => (r.ok ? r.json() : null)).catch(() => null);
    if (n !== listSeq.current) return;
    if (Array.isArray(d)) { setBookings(d.map((b: BookingChat) => (b.id === openIdRef.current ? { ...b, unreadCount: 0 } : b))); setListFailed(false); } else setListFailed(true);
    setLoading(false);
  }, []);
  useEffect(() => {
    const q = search.trim();
    const t = setTimeout(() => void loadList(q), q ? 300 : 0);
    // New messages on other programs show by themselves.
    const every = setInterval(() => { if (document.visibilityState === "visible") void loadList(q); }, 30_000);
    return () => { clearTimeout(t); clearInterval(every); };
  }, [search, loadList]);

  useEffect(() => {
    if (!socket) return;

    socket.on("history", (msgs: Message[]) => {
      // The answer for a program that is no longer the open one.
      if (msgs[0]?.bookingId && msgs[0].bookingId !== openIdRef.current) return;
      setMessages(msgs);
      setHasMore(msgs.length >= 40);
      setMsgLoading(false);
      setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: "instant" }), 50);
    });

    socket.on("new_message", (msg: Message) => {
      // The chat is open, so this message is seen.
      if (msg.bookingId && msg.bookingId === openIdRef.current) { socket.emit("mark_read", { bookingId: msg.bookingId, messageIds: [msg.id] }); chatRead(); }
      if (msg.bookingId && msg.bookingId !== openIdRef.current) return;
      setMessages(prev => (prev.some(m => m.id === msg.id) ? prev : [...prev, msg]));
      setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
      setBookings(prev => prev.map(b =>
        b.id === msg.bookingId ? { ...b, lastMessage: { content: msg.content, user: msg.user, createdAt: msg.createdAt }, unreadCount: 0 } : b
      ));
    });

    socket.on("more_messages", (msgs: Message[]) => {
      // Older ones of a program that is no longer the open one; or the same page asked for twice.
      if (msgs[0]?.bookingId && msgs[0].bookingId !== openIdRef.current) return;
      setMessages(prev => { const have = new Set(prev.map(m => m.id)); return [...msgs.filter(m => !have.has(m.id)), ...prev]; });
      setHasMore(msgs.length >= 40);
    });

    socket.on("typing", (data: { firstName: string; isTyping: boolean }) => {
      setTypingUsers(prev =>
        data.isTyping ? [...new Set([...prev, data.firstName])] : prev.filter(n => n !== data.firstName)
      );
    });

    return () => {
      socket.off("history");
      socket.off("new_message");
      socket.off("more_messages");
      socket.off("typing");
    };
  }, [socket]);

  /** Words typed and not sent yet, kept per program (they used to follow you into the next program's chat). */
  const drafts = useRef<Record<string, string>>({});
  function selectBooking(booking: BookingChat) {
    if (selBooking) drafts.current[selBooking.id] = text;
    setText(drafts.current[booking.id] ?? "");
    openIdRef.current = booking.id;
    if (selBooking) socket?.emit("leave_booking", { bookingId: selBooking.id });
    setSelBooking(booking);
    setMessages([]);
    setTypingUsers([]);
    setMsgLoading(true);
    setMobileShowChat(true);
    socket?.emit("join_booking", { bookingId: booking.id });
    setBookings(prev => prev.map(b => b.id === booking.id ? { ...b, unreadCount: 0 } : b));
    chatRead();
  }

  function sendMessage() {
    if (!text.trim() || !selBooking || !socket || sending) return;
    if (!connected) { notify("No connection to the chat yet. Your words are kept — try again in a moment.", { error: true }); return; }
    setSending(true);
    const id = selBooking.id;
    // The words leave the box only when the server says they are saved.
    socket.timeout(8000).emit("send_message", { bookingId: id, content: text.trim() }, (err: unknown, d?: { ok?: boolean; error?: string }) => {
      setSending(false);
      if (err || !d?.ok) { notify(d?.error || "Couldn't send. Please try again.", { error: true }); return; }
      delete drafts.current[id];
      if (openIdRef.current === id) { setText(""); textareaRef.current?.focus(); }
    });
  }

  function handleTyping() {
    if (!selBooking || !socket) return;
    socket.emit("typing", { bookingId: selBooking.id, isTyping: true });
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      socket.emit("typing", { bookingId: selBooking.id, isTyping: false });
    }, 1500);
  }

  function loadMore() {
    if (!selBooking || !socket || messages.length === 0) return;
    socket.emit("load_more", { bookingId: selBooking.id, before: messages[0].createdAt, beforeId: messages[0].id });
  }

  const filtered = bookings;

  const totalUnread = bookings.reduce((s, b) => s + b.unreadCount, 0);

  const groupedMessages: { date: string; msgs: Message[] }[] = [];
  for (const msg of messages) {
    const dateKey = new Date(msg.createdAt).toLocaleDateString("en-BD", { day: "numeric", month: "short", year: "numeric" });
    const last = groupedMessages[groupedMessages.length - 1];
    if (last && last.date === dateKey) last.msgs.push(msg);
    else groupedMessages.push({ date: dateKey, msgs: [msg] });
  }

  return (
    <div className="flex-1 flex min-h-0">
      {/* Left sidebar — booking list */}
      <div className={cn(
        "w-full md:w-80 flex-shrink-0 border-r border-[#F1EFF6] flex flex-col",
        mobileShowChat ? "hidden md:flex" : "flex"
      )}>
        <div className="px-4 py-4 border-b border-[#F1EFF6]">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <h2 className="font-bold text-[#17151F]">Programs</h2>
              {totalUnread > 0 && (
                <span className="h-5 min-w-5 px-1.5 rounded-full bg-[#C2304F] text-white text-xs font-bold flex items-center justify-center">
                  {totalUnread}
                </span>
              )}
            </div>
            <div className={cn("w-2 h-2 rounded-full", connected ? "bg-[#1F8A5B]" : "bg-[#B5B0C4]")} title={connected ? "Connected" : "Connecting…"} />
          </div>
          <SearchInline value={search} onChange={e => setSearch(e.target.value)} placeholder="Search programs…" />
        </div>

        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="flex justify-center py-10"><Loader2 className="w-5 h-5 animate-spin text-indigo-400" /></div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-10 px-4">
              <MessageCircle className="w-8 h-8 text-[#E4E0EC] mx-auto mb-2" />
              <p className="text-sm text-[#8A8599]">{listFailed ? "Couldn't load your programs" : "No programs found"}</p>
              {listFailed && <button type="button" onClick={() => void loadList(search.trim())} className="mt-2 text-[13px] font-semibold text-[#5B3FD0]">Try again</button>}
            </div>
          ) : filtered.map(b => {
            const isActive = selBooking?.id === b.id;
            const sc = STATUS_COLOR[b.status] ?? "bg-[#8A8599]";
            return (
              <button key={b.id} onClick={() => selectBooking(b)}
                className={cn("w-full flex items-start gap-3 px-4 py-3 border-b border-[#F7F5FB] hover:bg-[#F7F5FB] transition-colors text-left",
                  isActive && "bg-[#F7F4FE] border-[#EEE8FD]")}>
                <div className="relative flex-shrink-0 mt-0.5">
                  <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center text-white text-xs font-bold bg-[#7D5CEF]")}>
                    <Camera className="w-4 h-4" />
                  </div>
                  <span className={cn("absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white", sc)} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <p className={cn("text-sm font-semibold truncate", isActive ? "text-[#5B3FD0]" : "text-[#17151F]")}>
                      {b.eventName || b.bookingNumber}
                    </p>
                    {b.lastMessage && (
                      <span className="text-xs text-[#8A8599] flex-shrink-0">{chatTime(b.lastMessage.createdAt)}</span>
                    )}
                  </div>
                  <p className="text-xs text-[#8A8599] truncate mt-0.5">{b.client.firstName} · {b.bookingNumber}</p>
                  {b.lastMessage ? (
                    <p className="text-xs text-[#8A8599] truncate mt-0.5">
                      <span className="font-medium text-[#6B6680]">{b.lastMessage.user.firstName}:</span> {b.lastMessage.content}
                    </p>
                  ) : (
                    <p className="text-xs text-[#B5B0C4] mt-0.5 italic">No messages yet</p>
                  )}
                </div>
                {b.unreadCount > 0 && (
                  <span className="flex-shrink-0 h-5 min-w-5 px-1.5 rounded-full bg-[#C2304F] text-white text-xs font-bold flex items-center justify-center mt-1">
                    {b.unreadCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Right — chat window */}
      <div className={cn(
        "flex-1 flex flex-col min-w-0",
        !mobileShowChat ? "hidden md:flex" : "flex"
      )}>
        {!selBooking ? (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center px-4">
              <div className="w-16 h-16 rounded-2xl bg-[#F7F4FE] flex items-center justify-center mx-auto mb-4">
                <MessageCircle className="w-8 h-8 text-indigo-400" />
              </div>
              <p className="font-semibold text-[#33303F]">Select a program</p>
              <p className="text-sm text-[#8A8599] mt-1">to start chatting with your team</p>
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3 px-4 py-3 border-b border-[#F1EFF6] bg-white flex-shrink-0">
              <button onClick={() => setMobileShowChat(false)} aria-label="Back to the list" className="md:hidden w-8 h-8 rounded-lg hover:bg-[#F1EFF6] flex items-center justify-center">
                <ChevronLeft className="w-4 h-4 text-[#6B6680]" />
              </button>
              <div className="w-9 h-9 rounded-xl bg-[#7D5CEF] flex items-center justify-center flex-shrink-0">
                <Camera className="w-4 h-4 text-white" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-[#17151F] text-sm truncate">{selBooking.eventName || selBooking.bookingNumber}</p>
                <p className="text-xs text-[#8A8599]">{selBooking.bookingNumber} · {selBooking.client.firstName}</p>
              </div>
              {typingUsers.length > 0 && (
                <div className="text-xs text-[#7D5CEF] font-medium flex items-center gap-1 flex-shrink-0">
                  <span className="flex gap-0.5">
                    {[0,1,2].map(i => <span key={i} className="w-1 h-1 rounded-full bg-indigo-400 animate-bounce" style={{ animationDelay: `${i * 0.15}s` }} />)}
                  </span>
                  {typingUsers.join(", ")} typing
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4 bg-[#F7F5FB]/50">
              {hasMore && (
                <div className="flex justify-center">
                  <button onClick={loadMore} className="text-xs text-[#7D5CEF] hover:text-[#5B3FD0] bg-white border border-[#E4E0EC] px-4 py-1.5 rounded-full font-medium shadow-sm hover:shadow transition-all">
                    Load older messages
                  </button>
                </div>
              )}

              {msgLoading ? (
                <div className="flex justify-center py-10"><Loader2 className="w-5 h-5 animate-spin text-indigo-400" /></div>
              ) : messages.length === 0 ? (
                <div className="text-center py-16">
                  <MessageCircle className="sp-empty-icon" />
                  <p className="text-sm text-[#8A8599]">No messages yet</p>
                  <p className="text-xs text-[#B5B0C4] mt-1">Send the first message to your team</p>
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
                      const isMe = msg.user.id === myId;
                      const initials = msg.user.firstName[0]?.toUpperCase();
                      return (
                        <div key={msg.id} className={cn("flex items-end gap-2 group animate-in fade-in slide-in-from-bottom-1 duration-200", isMe ? "flex-row-reverse" : "flex-row")}>
                          <div className={cn("w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold flex-shrink-0 mb-0.5",
                            isMe ? "bg-[#7D5CEF] text-white" : "bg-[#E4E0EC] text-[#4A4658]")}>
                            {msg.user.avatarUrl
                              ? <img src={msg.user.avatarUrl} alt="" className="w-full h-full rounded-lg object-cover" />
                              : initials}
                          </div>

                          <div className={cn("max-w-xs sm:max-w-sm lg:max-w-md", isMe ? "items-end" : "items-start", "flex flex-col")}>
                            {!isMe && (
                              <p className="text-xs text-[#8A8599] font-medium mb-1 ml-1">
                                {msg.user.firstName} {msg.user.lastName}
                                {msg.user.isOwner && <span className="ml-1 text-[#7D5CEF]">· Owner</span>}
                              </p>
                            )}
                            <div className={cn("px-3 py-2 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]",
                              isMe ? "bg-[#7D5CEF] text-white rounded-br-sm" : "bg-white text-[#17151F] border border-[#E4E0EC] rounded-bl-sm shadow-sm")}>
                              {msg.content}
                            </div>
                            <div className={cn("flex items-center gap-1 mt-1 text-xs", isMe ? "flex-row-reverse" : "flex-row")}>
                              <span className="text-[#8A8599]">{chatTime(msg.createdAt)}</span>
                              {isMe && (
                                <CheckCheck className={cn("w-3 h-3", msg.readBy.length > 1 ? "text-[#7D5CEF]" : "text-[#B5B0C4]")} />
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))
              )}
              <div ref={messagesEndRef} />
            </div>

            <div className="px-4 py-3 border-t border-[#F1EFF6] bg-white flex-shrink-0">
              <div className="flex items-end gap-2">
                <div className="flex-1 relative">
                  <textarea
                    ref={textareaRef}
                    value={text}
                    onChange={e => { setText(e.target.value); handleTyping(); }}
                    onKeyDown={e => {
                      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); }
                    }}
                    placeholder="Type a message… (Enter to send, Shift+Enter for new line)"
                    rows={1} maxLength={5000} aria-label="Message"
                    className="w-full px-4 py-2.5 rounded-2xl border border-[#E4E0EC] text-sm resize-none focus:outline-none focus:border-indigo-400 max-h-28 overflow-y-auto leading-relaxed"
                    style={{ minHeight: "42px" }}
                  />
                </div>
                <button
                  onClick={sendMessage} aria-label="Send"
                  disabled={!text.trim() || !connected || sending}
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
