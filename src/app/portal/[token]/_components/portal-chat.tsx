"use client";

import { useEffect, useRef, useState } from "react";
import { MessageCircle, Send, Loader2, Check, CheckCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { API_URL as API } from "@/lib/api";
import { portalHeaders } from "@/lib/portal-session";
import { fmtDate } from "@/lib/format";
import { useSeen, useThread } from "@/lib/chat-thread";
import { sentBy, useOutbox } from "@/lib/chat-outbox";
import { isRec } from "@/lib/use-section";
import { OlderRow, OnTheWay, useStay } from "@/components/chat/parts";
import { NotFresh, NotLoaded } from "@/components/ui/section-state";

function fmtTime(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const diffDays = Math.floor((now.getTime() - d.getTime()) / 86400000);
  if (diffDays === 0) return d.toLocaleTimeString("en-BD", { hour: "2-digit", minute: "2-digit", hour12: true });
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return d.toLocaleDateString("en-BD", { weekday: "short" });
  return `${d.getDate()} ${["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][d.getMonth()]}`;
}

interface DMMessage {
  id: string; content: string; createdAt: string; readAt: string | null;
  senderClientId: string | null;
}

export function PortalChat({ token, brand, companyName, onRead }: { token: string; brand: string; companyName: string; onRead?: (unread: number) => void }) {
  const scroller = useRef<HTMLDivElement>(null), textareaRef = useRef<HTMLTextAreaElement>(null), url = `${API}/public/portal/${token}/messages`;
  const thread = useThread<DMMessage>({ id: token, seen: useSeen(), onRead, get: (q, signal) => fetch(`${url}?${q}`, { headers: portalHeaders(token), signal }) });
  const { add, list: messages } = thread;
  const box = useOutbox(`portal:${token}`,
    (id, content) => sentBy(() => fetch(url, { method: "POST", headers: portalHeaders(token, { "Content-Type": "application/json" }), body: JSON.stringify({ content, id }) })),
    m => { if (isRec(m) && typeof m.id === "string" && typeof m.createdAt === "string") add(m as unknown as DMMessage); });
  useEffect(() => { if (messages) box.arrived(new Set(messages.map(m => m.id))); }, [messages]); // eslint-disable-line react-hooks/exhaustive-deps
  const [posted, setPosted] = useState(0), onScroll = useStay(scroller, token, messages, posted);
  function sendMessage() { if (box.post()) { setPosted(n => n + 1); textareaRef.current?.focus(); } }

  const groupedMessages: { date: string; msgs: DMMessage[] }[] = [];
  for (const msg of messages ?? []) {
    const dateKey = fmtDate(msg.createdAt);
    const last = groupedMessages[groupedMessages.length - 1];
    if (last && last.date === dateKey) last.msgs.push(msg);
    else groupedMessages.push({ date: dateKey, msgs: [msg] });
  }

  return (
    <div className="bg-white rounded-[22px] sp-card shadow-[0_1px_2px_rgba(22,18,40,.05),0_8px_24px_rgba(22,18,40,.05)] flex flex-col h-[62vh] min-h-[420px] overflow-hidden">
      {messages && thread.failed && <NotFresh className="m-3" what="New messages could not be read. What you see is from before." onRetry={thread.retry} />}
      <div ref={scroller} onScroll={onScroll} className="flex-1 overflow-y-auto px-4 py-3 space-y-4 bg-[#F7F5FB]/40">
        <OlderRow state={thread.older} onMore={thread.showOlder} />
        {!messages && thread.failed ? (
          <NotLoaded what="Your messages did not load." onRetry={thread.retry} className="py-10" />
        ) : !messages ? (
          <div className="flex justify-center py-10"><Loader2 className="w-5 h-5 animate-spin" style={{ color: brand }} /></div>
        ) : messages.length === 0 ? (
          !box.out.length && <div className="text-center py-12">
            <MessageCircle className="w-10 h-10 text-[#E4E0EC] mx-auto mb-2" />
            <p className="text-sm text-[#8A8599]">No messages yet</p>
            <p className="text-[13px] text-[#6B6680] mt-1">Send {companyName} a message anytime</p>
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
                const isMe = msg.senderClientId !== null;
                return (
                  <div key={msg.id} className={cn("flex animate-in fade-in slide-in-from-bottom-1 duration-200", isMe ? "justify-end" : "justify-start")}>
                    <div className={cn("max-w-[85%] sm:max-w-sm flex flex-col", isMe ? "items-end" : "items-start")}>
                      <div
                        className={cn("px-3 py-2 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]",
                          isMe ? "text-white rounded-br-sm" : "bg-white text-[#17151F] border border-[#E4E0EC] rounded-bl-sm shadow-sm")}
                        style={isMe ? { backgroundColor: brand } : {}}>
                        {msg.content}
                      </div>
                      <div className={cn("flex items-center gap-1 mt-1 text-xs", isMe ? "flex-row-reverse" : "flex-row")}>
                        <span className="text-[#8A8599]">{fmtTime(msg.createdAt)}</span>
                        {isMe && (
                          msg.readAt
                            ? <CheckCheck className="w-3 h-3" style={{ color: brand }} />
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
        <OnTheWay box={box} bubble="px-3 py-2 rounded-2xl rounded-br-sm text-sm leading-relaxed text-white" style={{ backgroundColor: brand }} />
      </div>

      <div className="px-3 py-3 border-t border-[#F1EFF6] bg-white flex-shrink-0">
        <div className="flex items-end gap-2">
          <textarea
            ref={textareaRef}
            value={box.draft} maxLength={2000} aria-label="Message"
            onChange={e => box.setDraft(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } }}
            placeholder={`Message ${companyName}…`}
            rows={1}
            className="flex-1 px-4 py-2.5 rounded-2xl border border-[#E4E0EC] text-sm resize-none focus:outline-none max-h-24 overflow-y-auto leading-relaxed"
            style={{ minHeight: "42px" }}
          />
          <button
            onClick={sendMessage} type="button" aria-label="Send"
            disabled={!box.draft.trim()}
            className="w-10 h-10 rounded-2xl flex items-center justify-center flex-shrink-0 transition-all shadow-sm hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed text-white"
            style={{ backgroundColor: brand }}>
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
