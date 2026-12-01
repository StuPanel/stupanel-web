"use client";

import { useState, useEffect, useCallback } from "react";
import { BookOpen, CalendarDays, Image as ImageIcon, Video, Wand2 } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { fmtDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Chips, EmptyState, Group, ListRow, PageHeader, RowsSkeleton } from "@/components/ui/apple";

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
  booking: {
    id: string; bookingNumber: string; eventName?: string;
    eventDays?: { date?: string; location?: string }[];
    client: { firstName: string; lastName?: string };
  };
}

const FILTERS = [
  { value: "all", label: "All" },
  { value: "assigned", label: "Assigned" },
  { value: "in_progress", label: "In progress" },
  { value: "submitted", label: "Submitted" },
  { value: "revision_requested", label: "Changes asked" },
  { value: "approved", label: "Approved" },
];

export default function EditingPage() {
  const [assignments, setAssignments] = useState<EditingAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  // Jobs in each state (sent with the list): filters with none are hidden.
  const [counts, setCounts] = useState<Record<string, number> | null>(null);

  const fetchEditing = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "all") params.set("status", statusFilter);
      const r = await apiFetch(`${API}/member/editing?${params}`);
      if (r.ok) { const d = await r.json(); setAssignments(d.data ?? d ?? []); if (d?.meta?.statusCounts) setCounts(d.meta.statusCounts); }
    } finally { setLoading(false); }
  }, [statusFilter]);

  useEffect(() => { fetchEditing(); }, [fetchEditing]);

  return (
    <div>
      <PageHeader icon={Wand2} color="blue" title="Editing" sub="Photo editing, album design and video editing given to you" />
      <Chips label="Filter by status" value={statusFilter} onChange={setStatusFilter} options={FILTERS.map(f => ({ ...f, count: !counts || f.value === "all" ? undefined : counts[f.value] ?? 0 }))} />

      {loading ? <RowsSkeleton n={4} /> : assignments.length === 0 ? (
        <EmptyState icon={Wand2} title="No editing work" text="When the studio gives you editing, it shows up here." />
      ) : (
        <Group>
          {assignments.map(a => {
            const st = ASSIGNMENT_STATUS[a.status] ?? { label: a.status, badge: "bg-[#EEEDF2] text-[#4A4658]" };
            const firstDate = a.booking.eventDays?.[0]?.date;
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
                sub={<>{kind.label} · {a.booking.client.firstName} {a.booking.client.lastName ?? ""}
                  {firstDate && <> · <CalendarDays className="inline w-3 h-3 -mt-0.5" /> {fmtDate(firstDate)}</>}
                  {deadline && <> · due {fmtDate(deadline)}</>}</>}
                right={<span className={cn("text-xs px-2.5 py-1 rounded-full font-semibold whitespace-nowrap", st.badge)}>{st.label}</span>} />
            );
          })}
        </Group>
      )}
    </div>
  );
}
