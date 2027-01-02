"use client";

/** What every chat screen shares: older messages, messages on their way, and a list that stays where the person reads. */
import { useLayoutEffect, useRef, type RefObject } from "react";
import { Clock, Loader2, TriangleAlert } from "lucide-react";
import type { Msg } from "@/lib/chat-thread";
import type { Outbox } from "@/lib/chat-outbox";
import { cn } from "@/lib/utils";

export function OlderRow({ state, onMore }: { state: "no" | "can" | "loading" | "error"; onMore: () => void }) {
  if (state === "no") return null;
  return (
    <div className="flex flex-col items-center gap-1.5">
      {state === "error" && <p role="alert" className="text-[13px] text-[#8A5300]">The older messages did not load.</p>}
      <button type="button" onClick={onMore} disabled={state === "loading"} className="h-9 px-4 rounded-full bg-white border border-[#E4E0EC] text-[13px] font-semibold text-[#4A4658] inline-flex items-center gap-2 disabled:opacity-60">
        {state === "loading" && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden />}{state === "error" ? "Try again" : "Load older messages"}
      </button>
    </div>
  );
}

/** Messages written here that are not in the chat yet. */
export function OnTheWay({ box, bubble, style }: { box: Outbox; /** How one's own message looks here. */ bubble: string; style?: React.CSSProperties }) {
  if (!box.out.length) return null;
  const act = "h-8 px-3 rounded-full bg-[#F1EFF6] hover:bg-[#E8E4F2] text-[12.5px] font-semibold text-[#17151F]";
  return (
    <ul className="space-y-2" aria-label="Messages being sent">
      {box.out.map(o => {
        const bad = o.state === "unsure" || o.state === "refused";
        return (
          <li key={o.id} className="flex flex-col items-end">
            <div className={cn("max-w-[85%] sm:max-w-sm lg:max-w-md whitespace-pre-wrap [overflow-wrap:anywhere]", bubble, "opacity-60")} style={style}>{o.text}</div>
            {bad ? (
              <div role="alert" className="mt-1.5 flex flex-wrap items-center justify-end gap-1.5 text-right">
                <p className="text-[12.5px] font-semibold text-[#B42347] inline-flex items-center gap-1.5"><TriangleAlert className="w-3.5 h-3.5 flex-shrink-0" aria-hidden />{o.state === "refused" ? `Not sent. ${o.why}` : o.why}</p>
                <button type="button" onClick={() => box.again(o.id)} className={act}>Send again</button>
                {o.state === "refused" && <button type="button" onClick={() => box.edit(o.id)} className={act}>Edit</button>}
                <button type="button" onClick={() => box.drop(o.id)} className={act}>Remove</button>
              </div>
            ) : <p role="status" className="mt-1 text-[12px] text-[#6B6680] inline-flex items-center gap-1"><Clock className="w-3 h-3" aria-hidden />{o.why || (o.state === "waiting" ? "Waiting to send" : "Sending…")}</p>}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The list keeps its place: at the newest message while the person is there, and on the same message when older ones are
 * put before it. Another chat (`id`), or a message of one's own (`mine`), goes to the end.
 */
export function useStay(box: RefObject<HTMLDivElement | null>, id: string, list: Msg[] | null, mine: number) {
  const was = useRef({ id: "", first: "", tall: 0, end: true, mine: 0 });
  const first = list?.[0]?.id ?? "", last = list?.at(-1)?.id ?? "";
  useLayoutEffect(() => {
    const el = box.current, w = was.current;
    if (!el) return;
    if (w.id !== id || w.end || mine > w.mine) el.scrollTo({ top: el.scrollHeight, behavior: "instant" });
    else if (w.first !== first) el.scrollTo({ top: el.scrollTop + el.scrollHeight - w.tall, behavior: "instant" });
    was.current = { id: list ? id : "", first, tall: el.scrollHeight, end: el.scrollHeight - el.scrollTop - el.clientHeight < 80, mine };
  }, [box, id, first, last, mine, list]);
  // A notice above the list, or a message that could not be sent, takes room: who was at the end stays there.
  useLayoutEffect(() => {
    const el = box.current;
    if (el && was.current.end && el.scrollHeight - el.scrollTop - el.clientHeight > 1) el.scrollTo({ top: el.scrollHeight, behavior: "instant" });
  });
  return () => { const el = box.current; if (el) was.current.end = el.scrollHeight - el.scrollTop - el.clientHeight < 80; };
}
