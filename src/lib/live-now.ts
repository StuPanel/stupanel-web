"use client";
/** Galleries someone is sending to right now, from phones and computers: the "Live now" sign on AI Face Search. */
import { useEffect, useState } from "react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { onSending } from "@/lib/computer-live";

export type LiveNow = { id: string; devices: number; photos: number };

export function useLiveNow(): Map<string, LiveNow> {
  const [far, setFar] = useState<LiveNow[]>([]);
  /** This computer's own, known at once. */
  const [here, setHere] = useState<{ on: string[]; ended: string[] }>({ on: [], ended: [] });
  useEffect(() => onSending(setHere), []);
  useEffect(() => {
    let live = true;
    const look = async () => {
      if (document.visibilityState !== "visible") return;
      const r = await apiFetch(`${API}/live/now`).catch(() => null);
      const d = r?.ok ? await r.json().catch(() => null) as { galleries?: LiveNow[] } | null : null;
      if (live && d?.galleries) setFar(d.galleries);
    };
    const first = setTimeout(look, 0), t = setInterval(look, 12_000);
    document.addEventListener("visibilitychange", look);
    return () => { live = false; clearTimeout(first); clearInterval(t); document.removeEventListener("visibilitychange", look); };
  }, []);
  const m = new Map(far.map(g => [g.id, g]));
  for (const id of here.on) if (!m.has(id)) m.set(id, { id, devices: 1, photos: 0 });
  // Just stopped here and nobody else is sending: gone at once, not at the next look.
  for (const id of here.ended) if (m.get(id)?.devices === 1) m.delete(id);
  return m;
}
