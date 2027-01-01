import { useState } from "react";
import { API_URL as API } from "@/lib/api";
import { isRec, nums, useSection, type Read, type Section } from "@/lib/use-section";

export type Listed<T> = { rows: T[]; total: number; pages: number; counts: Record<string, number> };
/** A page of my programs or my editing, with how many are in each state: both from one answer. */
export const readListed = <T,>(good: (r: Record<string, unknown>) => boolean): Read<Listed<T>> => v => (isRec(v) && Array.isArray(v.data) && v.data.every(r => isRec(r) && typeof r.id === "string" && good(r))
  && nums(v.meta, ["total", "totalPages"]) && isRec(v.meta.statusCounts) && Object.values(v.meta.statusCounts).every(n => typeof n === "number")
  ? { rows: v.data as T[], total: v.meta.total as number, pages: v.meta.totalPages as number, counts: v.meta.statusCounts as Record<string, number> } : null);

/** One filter and one page; only the answer to the newest choice is shown. A page that is gone gives the last one there is. */
export function useListed<T>(path: string, read: Read<Listed<T>>) {
  const [ask, setAsk] = useState({ filter: "all", page: 1 });
  const qs = new URLSearchParams({ page: String(ask.page), limit: "15" });
  if (ask.filter !== "all") qs.set("status", ask.filter);
  const list: Section<Listed<T>> = useSection(`${API}${path}?${qs}`, read);
  /** The counts are the same for every filter: they stay while another one is on its way, and go when an answer failed. */
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  if (list.data && list.data.counts !== counts) setCounts(list.data.counts);
  if (list.state === "error" && counts) setCounts(null);
  if (list.data && !list.data.rows.length && list.data.total > 0 && ask.page > list.data.pages) setAsk(a => ({ ...a, page: Math.max(1, list.data!.pages) }));
  const count = (states: string) => (!counts || states === "all" ? undefined : states.split(",").reduce((n, s) => n + (counts[s] ?? 0), 0));
  return { list, count, filter: ask.filter, page: ask.page, setFilter: (filter: string) => setAsk({ filter, page: 1 }), setPage: (page: number) => setAsk(a => ({ ...a, page })) };
}
