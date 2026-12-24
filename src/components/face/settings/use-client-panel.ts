"use client";
/** Photos the client and guests may add: read and changed on their own route (the server also looks into Google Drive). */
import { useCallback, useEffect, useRef, useState } from "react";
import { notify } from "@/components/feedback";
import { apiFetch, API_URL as API } from "@/lib/api";

export type GuestWho = "off" | "all" | "registered" | "family";
export type ClientPanel = { on: boolean; limit: number; guestWho?: GuestWho; guestLimit?: number; review?: boolean; key: string | null; token: string; sent: number; waiting: { id: string }[] };

export function useClientPanel(id: string, onRead: (p: ClientPanel) => void) {
  const base = `${API}/face-search/${id}/client`;
  const [p, setP] = useState<ClientPanel | null>(null);
  const [failed, setFailed] = useState(false);
  const told = useRef(onRead);
  useEffect(() => { told.current = onRead; });
  /** Goes up with every save: a read that began before it is thrown away. */
  const stamp = useRef(0);
  const load = useCallback(async () => {
    const at = stamp.current; setFailed(false);
    const r = await apiFetch(base).catch(() => null);
    if (at !== stamp.current) return;
    if (!r?.ok) return setFailed(true);
    const d = (await r.json()) as ClientPanel;
    if (at === stamp.current) { setP(d); told.current(d); }
  }, [base]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);

  /** `hope` shows at once; when the save fails it goes back. */
  async function set(path: "" | "/link", body: Record<string, unknown>, hope: Partial<ClientPanel>, done: string) {
    const before = p, at = ++stamp.current;
    if (before) setP({ ...before, ...hope });
    const r = await apiFetch(`${base}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (at !== stamp.current) return false; // a newer change is on its way
    if (!r?.ok) { setP(before); notify(d?.message || "Could not save. Please check your internet and try again.", { error: true }); return false; }
    setP(d); told.current(d); notify(done);
    return true;
  }
  return { p, failed, load, set };
}
