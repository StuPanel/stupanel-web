"use client";

/**
 * One support ticket on the screen, the studio's side and StuPanel's: the newest answer only, kept when a later read does
 * not come; older messages one request at a time without moving what is being read; new ones without a jump or a hole.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { askFor, useRecord, type Read } from "@/lib/use-section";
import { withNewest, withOlder, type Msg, type Thread } from "@/lib/chat-thread";

type Talk<M> = { more: boolean; messages: M[] };
/** How near the end still counts as reading the newest. */
const NEAR = 80;

export function useTalk<M extends Msg, D extends Talk<M>>({ url, read, older: olderUrl }: {
  /** The ticket with its newest messages. */ url: string; read: Read<D>; /** The ones before this message. */ older: (id: string) => string;
}) {
  const rec = useRecord(url, read);
  const [had, setHad] = useState<{ from: D | null; thread: Thread<M> | null }>({ from: null, thread: null });
  if (rec.data && rec.data !== had.from) setHad({ from: rec.data, thread: had.from?.messages === rec.data.messages ? had.thread : withNewest(had.thread, { list: rec.data.messages, older: rec.data.more }) });
  const thread = had.thread, list = thread?.list ?? null, lastId = list?.at(-1)?.id ?? "";

  // ── Older ──
  const [more, setMore] = useState<"idle" | "loading" | "error">("idle");
  const asking = useRef<AbortController | null>(null);
  useEffect(() => () => { asking.current?.abort(); asking.current = null; }, []);
  /** Distance from the end, held while older ones come in above. */
  const hold = useRef<number | null>(null);
  const showOlder = () => {
    const from = thread?.list[0]?.id;
    if (!from || !thread.older || asking.current) return;
    const stop = new AbortController();
    asking.current = stop; setMore("loading");
    void askFor(olderUrl(from), read, stop).then(({ data }) => {
      if (asking.current !== stop) return;
      asking.current = null;
      if (!data) { setMore("error"); return; }
      setMore("idle");
      const el = box.current;
      // The list began somewhere else meanwhile (a long gap was closed): these no longer fit in front of it.
      setHad(h => { if (h.thread?.list[0]?.id !== from) return h; hold.current = el ? el.scrollHeight - el.scrollTop : null; return { ...h, thread: withOlder(h.thread, { list: data.messages, older: data.more }) }; });
    });
  };

  // ── Where the reader is ──
  const box = useRef<HTMLDivElement>(null);
  const [atEnd, setAtEnd] = useState(true), [below, setBelow] = useState(false);
  const shown = useRef("");
  const look = useCallback(() => {
    const el = box.current;
    if (!el) return;
    const end = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR;
    setAtEnd(end); if (end) setBelow(false);
  }, []);
  const toEnd = useCallback(() => { requestAnimationFrame(() => { const el = box.current; if (el) el.scrollTop = el.scrollHeight; look(); }); }, [look]);
  useLayoutEffect(() => {
    const el = box.current;
    if (el && hold.current !== null) el.scrollTo({ top: el.scrollHeight - hold.current });
    hold.current = null;
    if (!lastId || lastId === shown.current) return;
    const first = !shown.current;
    shown.current = lastId;
    // Somebody who reads further up is not pulled down.
    if (first || atEnd) toEnd(); else setBelow(true);
  }, [thread, lastId, atEnd, toEnd]);

  return {
    ...rec, d: rec.data, list, lastId, box, look, atEnd, below, toEnd,
    older: !thread?.older ? "no" as const : more === "idle" ? "can" as const : more, showOlder,
  };
}
