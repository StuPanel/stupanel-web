"use client";

import { apiFetch, API_URL as API } from "@/lib/api";

/**
 * Which of the picked photos are already in a Face Search gallery? Compared by content, never by name: phones give the
 * same photo another file name each time it is picked. Only photos whose size matches one in the gallery are read, so a
 * normal upload of new photos costs one small request.
 */
type Known = { id: string; name: string; size: number; sha256: string | null; removed: boolean };
export type SameCheck = {
  /** Already in the gallery, or picked twice: not sent. */
  skip: Set<File>;
  /** How many of `skip` are in the gallery (the rest were picked twice). */
  here: number;
  /** Taken out of the gallery earlier: come back from Drive, without an upload or a credit (file → photo id). */
  back: Map<File, string>;
};

export async function sha256(f: File) {
  const d = await crypto.subtle.digest("SHA-256", await f.arrayBuffer());
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join("");
}

/**
 * The photo's own id for an upload, made from its content: the same photo again (a lost signal, picked twice) has the
 * same id, another photo of the same name and size never has it. Undefined when this browser can't make one.
 */
export async function photoId(f: File): Promise<string | undefined> {
  try { return `sha256-${await sha256(f)}`; } catch { return undefined; }
}

/** Throws when the gallery could not be checked. */
export async function checkSamePhotos(galleryId: string, files: File[], stop: () => boolean): Promise<SameCheck> {
  const bySize = new Map<number, File[]>();
  for (const f of files) bySize.set(f.size, [...(bySize.get(f.size) ?? []), f]);
  const sizes = [...bySize.keys()].filter(n => n > 0);
  const known = new Map<number, Known[]>();
  for (let i = 0; i < sizes.length; i += 300) {
    const r = await apiFetch(`${API}/face-search/${galleryId}/uploads/known`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sizes: sizes.slice(i, i + 300) }),
    });
    if (!r.ok) throw new Error("check failed");
    const d = await r.json() as { photos: Known[] };
    for (const p of d.photos) known.set(p.size, [...(known.get(p.size) ?? []), p]);
    if (stop()) break;
  }
  const out: SameCheck = { skip: new Set(), here: 0, back: new Map() };
  const seen = new Set<string>();
  for (const f of files) {
    const same = known.get(f.size) ?? [];
    if (!same.length && (bySize.get(f.size)?.length ?? 0) < 2) continue;
    if (stop()) break;
    const sha = await sha256(f); // one at a time: a phone holds one photo in memory
    // Drive had no print for that file: the same name and size is the next best sign.
    const hits = same.filter(p => (p.sha256 ? p.sha256 === sha : p.name.toLowerCase() === f.name.toLowerCase()));
    if (hits.some(p => !p.removed)) { out.skip.add(f); out.here++; }
    else if (seen.has(sha)) out.skip.add(f);
    else if (hits.length) out.back.set(f, hits[0].id);
    seen.add(sha);
  }
  return out;
}
