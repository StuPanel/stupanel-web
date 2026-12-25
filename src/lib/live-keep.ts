"use client";
/**
 * Remembers in this browser which folder was sending to which event, so StuPanel Live from a computer goes on after
 * the page is refreshed or closed by mistake. The folder itself (a handle, not the photos) can only be kept in
 * IndexedDB; the browser may still ask the person before it can be read again.
 */
export type Kept = {
  galleryId: string; title: string; folder: string; dir: FileSystemDirectoryHandle;
  /** Studio and person: never goes on in another account on the same computer. */ who: string;
  paused: boolean; sent: number; /** Last time it was surely sending */ alive: number;
};

const DB = "sp-live", STORE = "folders";
const open = () => new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => { r.result.createObjectStore(STORE, { keyPath: "galleryId" }); };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  try {
    const db = await open();
    try {
      return await new Promise<T>((ok, no) => {
        const t = db.transaction(STORE, mode), q = fn(t.objectStore(STORE));
        t.oncomplete = () => ok(q.result);
        t.onerror = t.onabort = () => no(t.error);
      });
    } finally { db.close(); }
  } catch { return null; } // private window: sending works, it is only not remembered
}
export const keepLive = (k: Kept) => run("readwrite", s => s.put(k));
export const forgetLive = (galleryId: string) => run("readwrite", s => s.delete(galleryId));
export const keptLive = async () => (await run<Kept[]>("readonly", s => s.getAll())) ?? [];
