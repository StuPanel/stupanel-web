"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { MessageCircle, Send, Loader2, Check, CheckCheck, Shield } from "lucide-react";
import { cn } from "@/lib/utils";
import { chatTime } from "@/lib/chat-time";
import { chatRead } from "@/lib/chat-unread";
import { useSeen, useThread } from "@/lib/chat-thread";
import { sentBy, useOutbox } from "@/lib/chat-outbox";
import { whose } from "@/lib/saver";
import { isRec } from "@/lib/use-section";
import { OlderRow, OnTheWay, useStay } from "@/components/chat/parts";
import { NotFresh } from "@/components/ui/section-state";
import { LoadFailed } from "../_components/kit";

interface DMMessage {
  id: string; content: string; createdAt: string; readAt: string | null;
  senderUserId: string | null;
}

export default function MemberChatPage() {
  const [myId] = useState(() => (typeof window === "undefined" ? "" : whose().split("|")[0]));
  const [studio, setStudio] = useState("");
  const scroller = useRef<HTMLDivElement>(null), textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    // Which studio this chat goes to (a member can work for more than one).
    apiFetch(`${API}/auth/me`).then(r => (r.ok ? r.json() : null)).then(d => setStudio(d?.company?.name ?? "")).catch(() => {});
  }, []);

  const seen = useSeen(), onRead = useCallback((_left: number, read: number) => { if (read) chatRead(0); }, []);
  const thread = useThread<DMMessage>({ id: "studio", seen, onRead, get: (q, signal) => apiFetch(`${API}/member/admin-chat?${q}`, { signal }) });
  const { add, list: messages } = thread;
  const box = useOutbox("member:studio",
    (id, content) => sentBy(() => apiFetch(`${API}/member/admin-chat`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content, id }) })),
    m => { if (isRec(m) && typeof m.id === "string" && typeof m.createdAt === "string") add(m as unknown as DMMessage); });
  useEffect(() => { if (messages) box.arrived(new Set(messages.map(m => m.id))); }, [messages]); // eslint-disable-line react-hooks/exhaustive-deps
  const [posted, setPosted] = useState(0), onScroll = useStay(scroller, "studio", messages, posted);
  function sendMessage() { if (box.post()) { setPosted(n => n + 1); textareaRef.current?.focus(); } }

  const groupedMessages: { date: string; msgs: DMMessage[] }[] = [];
  for (const msg of messages ?? []) {
    const dateKey = new Date(msg.createdAt).toLocaleDateString("en-BD", { day: "numeric", month: "short", year: "numeric" });
    const last = groupedMessages[groupedMessages.length - 1];
    if (last && last.date === dateKey) last.msgs.push(msg);
    else groupedMessages.push({ date: dateKey, msgs: [msg] });
  }

  return (
    <div className="h-[calc(100dvh-10.5rem)] lg:h-[calc(100vh-3.5rem)] flex flex-col bg-white rounded-[20px] shadow-[0_1px_2px_rgba(22,18,40,.05),0_8px_24px_rgba(22,18,40,.05)] overflow-hidden">
      <div className="flex items-center gap-3 px-4 py-3 border-b border-[#EEEBF4] bg-white flex-shrink-0">
        <div className="w-10 h-10 rounded-[12px] bg-[#126B66] flex items-center justify-center flex-shrink-0">
          <Shield className="w-4 h-4 text-white" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-bold text-[#17151F] text-[15px] truncate">{studio || "Studio"}</p>
          <p className="text-xs text-[#6B6680]">Message the studio owner</p>
        </div>
      </div>

      {messages && thread.failed && <NotFresh className="m-3" what="New messages could not be read. What you see is from before." onRetry={thread.retry} />}
      <div ref={scroller} onScroll={onScroll} className="flex-1 overflow-y-auto px-4 py-3 space-y-4 bg-[#F5F3FA]">
        <OlderRow state={thread.older} onMore={thread.showOlder} />
        {!messages && !thread.failed ? (
          <div className="flex justify-center py-10"><Loader2 className="w-5 h-5 animate-spin text-[#7D5CEF]" /></div>
        ) : !messages ? (
          <LoadFailed what="your messages" onRetry={thread.retry} />
        ) : messages.length === 0 ? (
          !box.out.length && <div className="text-center py-16">
            <span className="w-14 h-14 rounded-full bg-[#EEE8FD] flex items-center justify-center mx-auto mb-3"><MessageCircle className="w-6 h-6 text-[#5B3FD0]" /></span>
            <p className="text-base font-bold text-[#17151F]">No messages yet</p>
            <p className="text-sm text-[#6B6680] mt-1">Ask the studio anything about your work.</p>
          </div>
        ) : (
          groupedMessages.map(({ date, msgs }) => (
            <div key={date} className="space-y-2">
              <div className="flex items-center gap-3 my-2">
                <div className="flex-1 h-px bg-[#E4E0EC]" />
                <span className="text-xs font-semibold text-[#6B6680] px-2">{date}</span>
                <div className="flex-1 h-px bg-[#E4E0EC]" />
              </div>

              {msgs.map(msg => {
                const isMe = msg.senderUserId === myId;
                return (
                  <div key={msg.id} className={cn("flex animate-in fade-in slide-in-from-bottom-1 duration-200", isMe ? "justify-end" : "justify-start")}>
                    <div className={cn("max-w-xs sm:max-w-sm lg:max-w-md flex flex-col", isMe ? "items-end" : "items-start")}>
                      <div className={cn("px-3.5 py-2 rounded-[18px] text-[15px] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]",
                        isMe ? "bg-[#7D5CEF] text-white rounded-br-md" : "bg-white text-[#17151F] rounded-bl-md shadow-[0_1px_2px_rgba(22,18,40,.06)]")}>
                        {msg.content}
                      </div>
                      <div className={cn("flex items-center gap-1 mt-1 text-xs", isMe ? "flex-row-reverse" : "flex-row")}>
                        <span className="text-[#A29DB3]">{chatTime(msg.createdAt)}</span>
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
        <OnTheWay box={box} bubble="px-3.5 py-2 rounded-[18px] rounded-br-md text-[15px] leading-relaxed bg-[#7D5CEF] text-white" />
      </div>

      <div className="px-3 py-3 border-t border-[#EEEBF4] bg-white flex-shrink-0">
        <div className="flex items-end gap-2">
          <div className="flex-1 relative">
            <textarea
              ref={textareaRef}
              value={box.draft}
              onChange={e => box.setDraft(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } }}
              placeholder="Write a message…" aria-label="Message"
              rows={1} maxLength={5000}
              className="w-full px-4 py-2.5 rounded-[22px] bg-[#F5F3FA] text-[15px] resize-none focus:outline-none focus:ring-2 focus:ring-[#7D5CEF]/40 max-h-28 overflow-y-auto leading-relaxed"
              style={{ minHeight: "42px" }}
            />
          </div>
          <button
            onClick={sendMessage} aria-label="Send"
            disabled={!box.draft.trim()}
            className="w-11 h-11 rounded-full bg-[#7D5CEF] hover:bg-[#6C4BE0] disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center flex-shrink-0 transition-all shadow-sm hover:shadow">
            <Send className="w-4 h-4 text-white" />
          </button>
        </div>
      </div>
    </div>
  );
}
