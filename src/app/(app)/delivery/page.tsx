"use client";

import { ImageIcon as HeaderIcon } from "lucide-react";
import { Chips, EmptyState, Group, MainButton, PageHeader, Pager, RowsSkeleton, SearchField, StatCard } from "@/components/ui/apple";

import { useState, useEffect, useCallback, useRef } from "react";
import { Search, Video, WifiOff, Package, Send, CheckCircle2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { API_URL as API } from "@/lib/api";
import { FILTER_TABS } from "./_components/constants";
import { DeliveryCard } from "./_components/delivery-card";
import { DeliveryModal } from "./_components/delivery-modal";
import type { Booking } from "./_components/types";

export default function DeliveryPage() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [meta, setMeta] = useState<{ total: number; totalPages: number; statusCounts?: Record<string, number> }>({ total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [editTarget, setEditTarget] = useState<Booking | null>(null);

  const [failed, setFailed] = useState(false);
  const seq = useRef(0);
  const fetchAll = useCallback(async (quiet = false) => {
    const n = ++seq.current;
    if (!quiet) setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: "24" });
      if (search) params.set("search", search);
      // Booked programs only, asked from the server: dropping the inquiries here left short or empty pages.
      params.set("status", statusFilter !== "all" ? statusFilter : "confirmed,advance_received,in_progress,editing,ready_for_delivery,delivered,completed");
      const r = await apiFetch(`${API}/bookings?${params}`, { headers: { "Content-Type": "application/json" } });
      if (n !== seq.current) return;
      if (!r.ok) throw new Error();
      const d = await r.json();
      if (n !== seq.current) return;
      setBookings(d.data ?? []); setMeta(d.meta); setFailed(false);
    } catch { if (n === seq.current && !quiet) setFailed(true); }
    finally { if (n === seq.current) setLoading(false); }
  }, [page, search, statusFilter]);

  useEffect(() => { const t = setTimeout(() => void fetchAll(), search ? 250 : 0); return () => clearTimeout(t); }, [fetchAll, search]);

  function onSaved(updated: Booking) {
    const moved = bookings.find(b => b.id === updated.id)?.status !== updated.status;
    setBookings(bs => bs.map(b => b.id === updated.id ? { ...b, ...updated } : b));
    if (moved) void fetchAll(true); // the numbers on top and the filter follow
  }

  // Counts for the whole studio (they come with the list), not just the page on screen.
  const sc = meta.statusCounts ?? {};
  const editingCount = (sc.editing ?? 0) + (sc.in_progress ?? 0);
  const readyCount = sc.ready_for_delivery ?? 0;
  const sentCount = sc.delivered ?? 0;
  const doneCount = sc.completed ?? 0;

  return (
    <div>
      <PageHeader icon={HeaderIcon} color="teal" title="Delivery" sub="Send photos and films to your clients">
        <SearchField className="flex-1 min-w-0 sm:w-64 sm:flex-none" value={search} onChange={v => { setSearch(v); setPage(1); }} placeholder="Search programs or clients" />
      </PageHeader>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-7">
        <StatCard icon={Video} color="blue" label="Editing" value={String(editingCount)} sub="Not ready yet" />
        <StatCard icon={Package} color="violet" label="Ready to deliver" value={String(readyCount)} sub="Waiting for you" />
        <StatCard icon={Send} color="teal" label="Sent to client" value={String(sentCount)} />
        <StatCard icon={CheckCircle2} color="green" label="Done" value={String(doneCount)} />
      </div>

      <Chips label="Filter by stage" value={statusFilter} onChange={v => { setStatusFilter(v); setPage(1); }}
        options={FILTER_TABS.map(t => ({ value: t.key, label: t.label,
          // Stages with no program are hidden (the counts come with the list).
          count: !meta.statusCounts ? undefined : t.key === "all" ? undefined : meta.statusCounts[t.key] ?? 0 }))} />

      {loading ? (
        <RowsSkeleton n={6} />
      ) : failed ? (
        <EmptyState icon={WifiOff} title="Couldn't load your deliveries" text="Check your internet and try again." action={<MainButton onClick={() => void fetchAll()}>Try again</MainButton>} />
      ) : bookings.length === 0 ? (
        <EmptyState icon={search ? Search : Package} title={search ? `No programs match "${search}"` : "Nothing to deliver here"}
          text={search ? "Try another name." : "Confirmed programs show here when it's time to deliver."} />
      ) : (
        <Group>
          {bookings.map(b => <DeliveryCard key={b.id} b={b} onEdit={() => setEditTarget(b)} />)}
        </Group>
      )}

      <Pager page={page} pages={meta.totalPages} onChange={setPage} />

      <DeliveryModal booking={editTarget} onClose={() => setEditTarget(null)} onSaved={onSaved} />
    </div>
  );
}
