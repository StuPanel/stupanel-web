"use client";

import { ProgramTypeText } from "@/components/program-type";
import { SideBadge } from "@/lib/coverage-side";
import { useState, useEffect, useCallback } from "react";
import { Camera, MapPin, Phone } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { Chips, DateBox, EmptyState, PageHeader, Pager, RowsSkeleton } from "@/components/ui/apple";
import { Card, LoadFailed, StatusBadge } from "../_components/kit";
import Link from "next/link";

// No "Mark editing" / "Mark ready" here (Faisal 5-DEC-2026): any member saw them, a cinematographer too, and they
// skipped the studio's approval. The program moves on by itself (Editing the day after the last shoot day, Ready when
// the studio approves every editor's work); editors hand in their work on their Editing page.

interface Booking {
  id: string; bookingNumber: string; eventName?: string; coverageSide?: string | null; /** "Muslim wedding" */ typeName?: string | null;
  eventDate?: string; eventLocation?: string; status: string;
  deliveryLink?: string;
  client: { id: string; firstName: string; lastName?: string; phone?: string };
  program?: { id: string; name: string; category?: string };
}

const FILTERS = [
  { value: "all", label: "All" },
  { value: "inquiry,quote_sent", label: "Not confirmed" },
  { value: "confirmed,advance_received", label: "Confirmed" },
  { value: "in_progress", label: "Shooting" },
  { value: "editing", label: "Editing" },
  { value: "ready_for_delivery", label: "Ready" },
  { value: "delivered,completed", label: "Completed" },
  { value: "cancelled,refunded", label: "Cancelled" },
];

export default function MemberProgramsPage() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  // How many of my programs are in each state: filters with none are hidden.
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  useEffect(() => {
    apiFetch(`${API}/member/dashboard`).then(r => (r.ok ? r.json() : null)).then(d => { if (d?.statusCounts) setCounts(d.statusCounts); }).catch(() => {});
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    const qs = new URLSearchParams({ page: String(page), limit: "15" });
    if (statusFilter !== "all") qs.set("status", statusFilter);
    try {
      const res = await apiFetch(`${API}/member/programs?${qs}`);
      if (!res.ok) throw new Error();
      const d = await res.json();
      setBookings(d.data ?? []);
      setTotalPages(d.meta?.totalPages ?? 1);
      setFailed(false);
    } catch { setFailed(true); }
    finally { setLoading(false); }
  }, [page, statusFilter]);

  useEffect(() => { load(); }, [load]);

  return (
    <div>
      <PageHeader icon={Camera} color="deep" title="My programs" sub="Every program you shoot" />
      <Chips label="Filter by status" value={statusFilter} onChange={v => { setStatusFilter(v); setPage(1); }} options={FILTERS.map(f => ({ ...f, count: !counts || f.value === "all" ? undefined : f.value.split(",").reduce((a, s) => a + (counts[s] ?? 0), 0) }))} />

      {loading ? <RowsSkeleton /> : failed ? <LoadFailed what="your programs" onRetry={load} /> : bookings.length === 0 ? (
        <EmptyState icon={Camera} title="No programs here" text={statusFilter === "all" ? "When the studio adds you to a program, it shows up here." : "Try another filter."} />
      ) : (
        <div className="space-y-3">
          {bookings.map(b => {
            return (
              <Card key={b.id} className="overflow-hidden">
                <Link href={`/member/programs/${b.id}`} className="flex items-center gap-3 px-4 sm:px-5 py-3.5 hover:bg-[#F7F5FB] transition-colors">
                  <DateBox date={b.eventDate} />
                  <span className="flex-1 min-w-0">
                    <span className="flex items-center gap-1.5 min-w-0"><span className="text-[15px] font-semibold text-[#17151F] truncate">{b.eventName || "Program"}</span><SideBadge side={b.coverageSide} short className="flex-shrink-0" /></span>
                    <span className="block text-xs text-[#6B6680] truncate">
                      <ProgramTypeText name={b.typeName} />{b.client.firstName} {b.client.lastName ?? ""}{b.program ? ` · ${b.program.name}` : ""}
                      {b.eventLocation && <> · <MapPin className="inline w-3 h-3 -mt-0.5" /> {b.eventLocation}</>}
                    </span>
                  </span>
                  <StatusBadge status={b.status} />
                </Link>
                {(b.client.phone || b.deliveryLink) && (
                  <div className="flex items-center gap-2 px-4 sm:px-5 py-2.5 border-t border-[#EEEBF4] bg-[#FAF9FC]">
                    {b.client.phone && (
                      <a href={`tel:${b.client.phone}`} className="h-8 px-3 rounded-full bg-white text-[12px] font-semibold text-[#4A4658] inline-flex items-center gap-1.5 shadow-[0_1px_2px_rgba(22,18,40,.06)]">
                        <Phone className="w-3.5 h-3.5" />Call client
                      </a>
                    )}
                    {b.deliveryLink && (
                      <a href={b.deliveryLink} target="_blank" rel="noopener noreferrer" className="h-8 px-3 rounded-full bg-white text-[12px] font-semibold text-[#5B3FD0] inline-flex items-center shadow-[0_1px_2px_rgba(22,18,40,.06)]">Delivery</a>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
      {!failed && <div className="mt-4"><Pager page={page} pages={totalPages} onChange={setPage} /></div>}
    </div>
  );
}
