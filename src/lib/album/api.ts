import { useEffect, useRef, useState } from "react";
import { apiFetch, API_URL as API } from "@/lib/api";
import type { AlbumDetail, AlbumListRow, AlbumNote, Item, ProofView, SavedLayout, Source, Spread } from "./types";

export type ReadySel = { id: string; title: string; status: string; submittedAt: string | null; picked: number; program: { id: string; name: string; number: string; date: string | null } | null; client: string };

async function json<T>(r: Response | null): Promise<T> {
  if (!r) throw new Error("No connection. Check the internet and try again.");
  const body = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new Error((Array.isArray(body?.message) ? body.message[0] : body?.message) || "Something went wrong. Try again.") as Error & { status?: number; code?: string };
    e.status = r.status; e.code = body?.code;
    throw e;
  }
  return body as T;
}

/** One print export; `latest` = it is the album's newest. */
export type DriveExport = { id: string; url: string; email: string; at: string; pages: number | null; shared: boolean; latest: boolean };

export const albumApi = {
  list: () => apiFetch(`${API}/album-studio`).then(json<AlbumListRow[]>),
  ready: () => apiFetch(`${API}/album-studio/ready`).then(json<ReadySel[]>),
  source: (galleryId: string) => apiFetch(`${API}/album-studio/source/${galleryId}`).then(json<Source>),
  get: (id: string) => apiFetch(`${API}/album-studio/${id}`).then(json<AlbumDetail>),
  create: (body: { galleryId: string; title?: string; size: string; look: string; names: Record<string, string>; spreads: Spread[]; faces?: Record<string, number[][]> }) =>
    apiFetch(`${API}/album-studio`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(json<{ id: string }>),
  save: (id: string, body: Partial<{ base: number; title: string; size: string; look: string; status: string; names: Record<string, string>; spreads: Spread[]; faces: Record<string, number[][]> }>) =>
    apiFetch(`${API}/album-studio/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(json<{ id: string; updatedAt: string; status: string; rev: number }>),
  proof: (id: string, on: boolean, reset = false) =>
    apiFetch(`${API}/album-studio/${id}/proof`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ on, reset }) }).then(json<{ on: boolean; url: string | null; status: string }>),
  noteDone: (id: string, noteId: string, done: boolean) =>
    apiFetch(`${API}/album-studio/${id}/notes/${noteId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ done }) }).then(json<{ notes: AlbumNote[] }>),
  /** `rev` = the revision of the pages being exported. The answer's `id` names this export in the calls below. */
  driveStart: (id: string, rev: number) => apiFetch(`${API}/album-studio/${id}/drive/start`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rev }) }).then(json<{ id: string; url: string; email: string }>),
  driveFile: (id: string, exportId: string, name: string, size: number) =>
    apiFetch(`${API}/album-studio/${id}/drive/file`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ exportId, name, size }) }).then(json<{ uploadUrl: string }>),
  driveDone: (id: string, exportId: string, pages: number) =>
    apiFetch(`${API}/album-studio/${id}/drive/done`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ exportId, pages }) }).then(json<DriveExport>),
  driveShare: (id: string, exportId: string) =>
    apiFetch(`${API}/album-studio/${id}/drive/share`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ exportId }) }).then(json<DriveExport>),
  versions: (id: string) => apiFetch(`${API}/album-studio/${id}/versions`).then(json<{ at: string; pages: number; by: string | null }[]>),
  restore: (id: string, at: string, base: number) =>
    apiFetch(`${API}/album-studio/${id}/restore`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ at, base }) }).then(json<{ id: string; updatedAt: string; spreads: Spread[]; rev: number }>),
  layouts: () => apiFetch(`${API}/album-studio/layouts`).then(json<SavedLayout[]>),
  saveLayout: (body: { name: string; look: string; bg: string; items: Item[] }) =>
    apiFetch(`${API}/album-studio/layouts`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(json<SavedLayout>),
  removeLayout: (layoutId: string) => apiFetch(`${API}/album-studio/layouts/${layoutId}`, { method: "DELETE" }).then(json<{ ok: boolean }>),
  remove: (id: string) => apiFetch(`${API}/album-studio/${id}`, { method: "DELETE" }).then(json<{ ok: boolean }>),
};

/** Width of an element, kept up to date. */
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
    ro.observe(el); setW(Math.floor(el.getBoundingClientRect().width));
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** The client's proof link (no login). Plain fetch: no studio session. */
export const proofApi = {
  view: (token: string) => fetch(`${API}/public/album/${encodeURIComponent(token)}`).catch(() => null).then(json<ProofView>),
  note: (token: string, spread: string, text: string) =>
    fetch(`${API}/public/album/${encodeURIComponent(token)}/notes`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ spread, text }) }).catch(() => null)
      .then(json<{ id: string; spread: string; text: string; at: string }>),
  approve: (token: string, rev?: number, edition?: string) => fetch(`${API}/public/album/${encodeURIComponent(token)}/approve`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...(typeof rev === "number" ? { rev } : {}), ...(edition ? { edition } : {}) }) }).catch(() => null).then(json<{ ok: boolean; approvedAt: string }>),
};
