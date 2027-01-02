"use client";

/**
 * Member panel: the program's chat with the studio and the others on it (the studio's Chat → Programs).
 * A photographer got a phone notice of these messages and had nowhere to read them (audit 24-DEC-2026).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, MessageCircle, Send } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { chatTime } from "@/lib/chat-time";
import { everyVisible } from "@/lib/every-visible";
import { cn } from "@/lib/utils";
import { sentBy, useOutbox } from "@/lib/chat-outbox";
import { OnTheWay } from "@/components/chat/parts";
import { isRec } from "@/lib/use-section";
import { NotFresh } from "@/components/ui/section-state";
import { Section, card } from "@/components/ui/profile-page";
import { LoadFailed } from "./kit";

type Note = { id: string; content: string; createdAt: string; senderName?: string; isStudio: boolean };

/** `active` = its tab is open: only then it looks for new messages. */
export function ProgramNotes({ bookingId, active }: { bookingId: string; active: boolean }) {
  const [list, setList] = useState<Note[] | null>(null);
  const [failed, setFailed] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const load = useCallback(() => apiFetch(`${API}/member/chat/${bookingId}`)
    .then(r => (r.ok ? r.json() : Promise.reject()))
    .then(d => { if (Array.isArray(d)) { setList(old => (old && old.length === d.length && old.at(-1)?.id === d.at(-1)?.id ? old : d)); setFailed(false); } })
    .catch(() => setFailed(true)), [bookingId]);
  useEffect(() => {
    if (!active) return;
    void load();
    return everyVisible(() => void load(), 10_000);
  }, [active, load]);

  const out = useOutbox(`notes:${bookingId}`,
    (id, content) => sentBy(() => apiFetch(`${API}/member/chat/${bookingId}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content, id }) })),
    m => {
      if (isRec(m) && typeof m.id === "string") { const mine = { id: m.id, content: String(m.content ?? ""), createdAt: String(m.createdAt ?? ""), isStudio: false }; setList(l => (l && !l.some(n => n.id === mine.id) ? [...l, mine] : l)); }
      void load();
    });
  useEffect(() => { if (list) out.arrived(new Set(list.map(n => n.id))); }, [list]); // eslint-disable-line react-hooks/exhaustive-deps

  const [sending, setSending] = useState(0), send = () => { if (out.post()) setSending(n => n + 1); };
  useEffect(() => { if (active && box.current) box.current.scrollTop = box.current.scrollHeight; }, [list, active, sending]);

  if (failed && !list) return <LoadFailed what="the chat" onRetry={load} />;
  return (
    <Section title="Program chat">
      <div className={cn(card, "overflow-hidden")}>
        {failed && list && <NotFresh className="m-3" what="New messages could not be read. What you see is from before." onRetry={() => void load()} />}
        <div ref={box} className="max-h-[52vh] min-h-[180px] overflow-y-auto p-4 space-y-3">
          {!list ? <div className="flex justify-center py-10"><Loader2 className="w-5 h-5 animate-spin text-[#7D5CEF]" aria-label="Loading" /></div>
            : list.length === 0 && !out.out.length && (
              <div className="text-center py-8">
                <span className="w-12 h-12 rounded-full bg-[#F1EFF6] text-[#6B6680] flex items-center justify-center mx-auto"><MessageCircle className="w-5 h-5" /></span>
                <p className="mt-3 text-[15px] font-bold text-[#17151F]">No messages yet</p>
                <p className="mt-1 text-[13px] text-[#6B6680]">The studio and everyone on this program can write here.</p>
              </div>
            )}
          {list?.map(m => (
            <div key={m.id} className={cn("flex flex-col gap-0.5", m.isStudio ? "items-start" : "items-end")}>
              <div className={cn("max-w-[80%] rounded-[18px] px-3.5 py-2 text-[14.5px] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]",
                m.isStudio ? "bg-[#F1EFF6] text-[#17151F] rounded-bl-md" : "bg-[#7D5CEF] text-white rounded-br-md")}>{m.content}</div>
              <span className="text-[12px] text-[#8A8599]">{m.isStudio && m.senderName ? `${m.senderName} · ` : ""}{chatTime(m.createdAt)}</span>
            </div>
          ))}
          <OnTheWay box={out} bubble="rounded-[18px] rounded-br-md px-3.5 py-2 text-[14.5px] leading-relaxed bg-[#7D5CEF] text-white" />
        </div>
        <div className="px-3 py-3 border-t border-[#EEEBF4] flex items-center gap-2">
          <input value={out.draft} maxLength={5000} onChange={e => out.setDraft(e.target.value)} aria-label="Message to the program's team"
            onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); send(); } }} placeholder="Write a message…"
            className="flex-1 min-w-0 h-11 px-4 rounded-full bg-[#F5F3FA] text-[16px] sm:text-[14.5px] focus:outline-none focus:ring-2 focus:ring-[#7D5CEF]/40" />
          <button type="button" onClick={send} disabled={!out.draft.trim()} aria-label="Send" className="w-11 h-11 flex items-center justify-center rounded-full bg-[#7D5CEF] hover:bg-[#6B4AE0] text-white disabled:opacity-40 flex-shrink-0">
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
    </Section>
  );
}
