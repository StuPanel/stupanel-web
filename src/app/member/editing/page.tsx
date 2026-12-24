"use client";

import { ProgramTypeText } from "@/components/program-type";
import { useState, useEffect, useCallback } from "react";
import { BookOpen, CalendarDays, Image as ImageIcon, Video, Wand2 } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { fmtDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Chips, EmptyState, Group, ListRow, PageHeader, Pager, RowsSkeleton } from "@/components/ui/apple";
import { LoadFailed } from "../_components/kit";
import { waitsFor, type EditStart } from "../_components/edit-info";

const ASSIGNMENT_STATUS: Record<string, { label: string; badge: string }> = {
  assigned:           { label: "Assigned",     badge: "bg-[#EEEDF2] text-[#4A4658]" },
  in_progress:        { label: "In progress",  badge: "bg-[#E6F0FB] text-[#1F5C99]" },
  submitted:          { label: "Submitted",    badge: "bg-[#FBF2FA] text-[#823072]" },
  under_review:       { label: "Under review", badge: "bg-[#FBF2FA] text-[#823072]" },
  revision_requested: { label: "Changes asked", badge: "bg-[#FDECEF] text-[#C2304F]" },
  resubmitted:        { label: "Sent again",   badge: "bg-[#FBF2FA] text-[#823072]" },
  approved:           { label: "Approved",     badge: "bg-[#E9F5EF] text-[#1F8A5B]" },
  delivered:          { label: "Delivered",    badge: "bg-[#E9F5EF] text-[#1F8A5B]" },
};

interface EditingAssignment {
  id: string; role: string; status: string;
  editingDeadline?: string; deliveryDeadline?: string;
  /** What this person hands in, e.g. ["album"] */
  deliverables?: string[];
  /** Closed until the shoot day of their own items. */
  start?: EditStart;
  booking: {
    id: string; bookingNumber: string; eventName?: string; typeName?: string | null; status?: string;
    eventDays?: { name?: string | null; date?: string | null }[];
    client: { firstName: string; lastName?: string };
  };
}

const FILTERS = [
  { value: "all", label: "All" },
  { value: "assigned", label: "Assigned" },
  { value: "in_progress", label: "In progress" },
  // Sent and being checked, the first time or again.
  { value: "submitted,under_review,resubmitted", label: "Submitted" },
  { value: "revision_requested", label: "Changes asked" },
  { value: "approved", label: "Approved" },
  { value: "delivered", label: "Delivered" },
];

export default function EditingPage() {
  const [assignments, setAssignments] = useState<EditingAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  // Jobs in each state (sent with the list): filters with none are hidden.
  const [counts, setCounts] = useState<Record<string, number> | null>(null);

  const fetchEditing = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page) });
      if (statusFilter !== "all") params.set("status", statusFilter);
      const r = await apiFetch(`${API}/member/editing?${params}`);
      if (!r.ok) throw new Error();
      const d = await r.json();
      setAssignments(d.data ?? d ?? []); setPages(d?.meta?.totalPages ?? 1); if (d?.meta?.statusCounts) setCounts(d.meta.statusCounts);
      setFailed(false);
    } catch { setFailed(true); }
    finally { setLoading(false); }
  }, [statusFilter, page]);

  useEffect(() => { fetchEditing(); }, [fetchEditing]);

  return (
    <div>
      <PageHeader icon={Wand2} color="blue" title="Editing" sub="Photo editing, album design and video editing given to you" />
      <Chips label="Filter by status" value={statusFilter} onChange={v => { setStatusFilter(v); setPage(1); }} options={FILTERS.map(f => ({ ...f, count: !counts || f.value === "all" ? undefined : f.value.split(",").reduce((n, s) => n + (counts[s] ?? 0), 0) }))} />

      {loading ? <RowsSkeleton n={4} /> : failed ? <LoadFailed what="your editing work" onRetry={fetchEditing} /> : assignments.length === 0 ? (
        <EmptyState icon={Wand2} title="No editing work" text="When the studio gives you editing, it shows up here." />
      ) : (
        <Group>
          {assignments.map(a => {
            const st = ASSIGNMENT_STATUS[a.status] ?? { label: a.status, badge: "bg-[#EEEDF2] text-[#4A4658]" };
            const days = (a.booking.eventDays ?? []).filter(d => d.date);
            const off = ["cancelled", "refunded"].includes(a.booking.status ?? "") && a.status !== "delivered";
            const waits = off ? "" : waitsFor(a.start);
            const deadline = a.deliveryDeadline || a.editingDeadline;
            // Photo editing has its own look; an album to design is photo work marked "Album"; video is video.
            const album = a.role === "photo_editor" && (a.deliverables ?? []).includes("album");
            const onlyAlbum = album && (a.deliverables ?? []).every(d => d === "album");
            const kind = a.role !== "photo_editor" ? { icon: Video, color: "orchid", label: "Video editing" }
              : onlyAlbum ? { icon: BookOpen, color: "deep", label: "Photo editing · Album design" }
              : { icon: ImageIcon, color: "deep", label: album ? "Photo editing · with Album" : "Photo editing" };
            return (
              <ListRow key={a.id} href={`/member/editing/${a.id}`} icon={kind.icon} color={kind.color}
                title={a.booking.eventName ?? a.booking.bookingNumber}
                sub={<><ProgramTypeText name={a.booking.typeName} />{kind.label} · {a.booking.client.firstName} {a.booking.client.lastName ?? ""}
                  {days.length > 0 && <> · <CalendarDays className="inline w-3 h-3 -mt-0.5" /> {days.slice(0, 3).map(d => `${d.name ? `${d.name} ` : ""}${fmtDate(d.date)}`).join(", ")}</>}
                  {deadline && <> · due {fmtDate(deadline)}</>}</>}
                right={<span className={cn("text-xs px-2.5 py-1 rounded-full font-semibold whitespace-nowrap", off ? "bg-[#F3E3E3] text-[#8A2E2E]" : waits ? "bg-[#E6F0FB] text-[#1F5C99]" : st.badge)}>{off ? "Cancelled" : waits ? `Starts ${waits}` : st.label}</span>} />
            );
          })}
        </Group>
      )}
      {!failed && <div className="mt-4"><Pager page={page} pages={pages} onChange={setPage} /></div>}
    </div>
  );
}
