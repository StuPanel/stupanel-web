"use client";

import { useState, useEffect, useCallback } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Plus, Search, CalendarDays, Camera, FilePen } from "lucide-react";
import { askConfirm, notify } from "@/components/feedback";
import { Tile } from "@/components/ui/apple";
import { Chips, EmptyState, Group, MainButton, PageHeader, Pager, RowsSkeleton, SearchField } from "@/components/ui/apple";
import { apiFetch } from "@/lib/api";
import { fmtDate } from "@/lib/format";
import { API_URL as API } from "@/lib/api";
import { STATUS_CFG } from "./_components/constants";

const STATUS_HEX: Record<string, string> = {
  inquiry: "#C2304F", quote_sent: "var(--tx-9E3A8C, #9E3A8C)", confirmed: "var(--tx-7D5CEF, #7D5CEF)", advance_received: "var(--tx-5B3FD0, #5B3FD0)", in_progress: "#126B66",
  editing: "#1F5C99", ready_for_delivery: "var(--tx-7D5CEF, #7D5CEF)", delivered: "var(--tx-4A4658, #4A4658)", completed: "#1F8A5B", cancelled: "#8A2E2E", refunded: "#8A2E2E",
};
import { ProgramRow, DeleteDialog } from "./_components/program-card";
import { ProgramDrawer, type ProgramDraft } from "./_components/program-drawer";
import type { Booking, Client, Package, TeamMember } from "./_components/types";

// Module-level cache: packages/team/company rarely change, no need to re-fetch on every filter/page change
let _cachedPackages: Package[] = [];
let _cachedTeam: TeamMember[] = [];
let _cachedR2Enabled = false;
let _staticLoaded = false;

export default function ProgramsPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [meta, setMeta] = useState({ total: 0, totalPages: 1, statusCounts: {} as Record<string, number>, sideCounts: {} as Record<string, number> });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  // ?status=editing (a step picked on the dashboard) opens the list on that status.
  const [statusFilter, setStatusFilter] = useState(() => {
    const s = searchParams.get("status");
    return s && STATUS_CFG[s] ? s : "all";
  });
  const [page, setPage] = useState(1);
  const [packages, setPackages] = useState<Package[]>(_cachedPackages);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>(_cachedTeam);
  const [r2Enabled, setR2Enabled] = useState(_cachedR2Enabled);

  const [newOpen, setNewOpen] = useState(false);
  const [newForClient, setNewForClient] = useState<Client | null>(null);
  const [newDraft, setNewDraft] = useState<ProgramDraft | null>(null);
  // The unfinished new program this person left (kept on the server).
  const [unfinished, setUnfinished] = useState<{ name: string; when: string } | null>(null);
  const [resume, setResume] = useState(false);
  const loadUnfinished = useCallback(() => {
    apiFetch(`${API}/drafts/program`).then(r => (r.ok ? r.json() : null)).then(d => {
      if (!d?.data) { setUnfinished(null); return; }
      const name = String(d.data.eventName || "").trim() || [d.data.client?.firstName, d.data.client?.lastName].filter(Boolean).join(" ") || "No name yet";
      const when = d.updatedAt ? `${fmtDate(d.updatedAt)}, ${new Date(d.updatedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : "";
      setUnfinished({ name, when });
    }).catch(() => {});
  }, []);
  // On arrival and each time the New program form closes.
  useEffect(() => { if (!newOpen) loadUnfinished(); }, [newOpen, loadUnfinished]);
  async function deleteUnfinished() {
    if (!(await askConfirm({ title: "Delete this unfinished program?", message: "What you filled in will be gone.", confirmLabel: "Delete", danger: true }))) return;
    const r = await apiFetch(`${API}/drafts/program`, { method: "DELETE" }).catch(() => null);
    if (r?.ok) { setUnfinished(null); notify("Unfinished program deleted"); }
    else notify("Couldn't delete it. Please try again.", { error: true });
  }
  const [editTarget, setEditTarget] = useState<Booking | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Booking | null>(null);

  const [phone] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches);
  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: "20" });
      // Phone: latest date on top, older ones below. Computer keeps soonest first.
      if (phone) params.set("sort", "newest");
      if (search) params.set("search", search);
      if (statusFilter !== "all") params.set("status", statusFilter);

      // Only fetch static data once per session
      const staticFetches = _staticLoaded ? [] : [
        apiFetch(`${API}/packages`),
        apiFetch(`${API}/team`),
        apiFetch(`${API}/companies/me`),
      ];

      const [bRes, ...staticRes] = await Promise.all([
        apiFetch(`${API}/bookings?${params}`),
        ...staticFetches,
      ]);

      if (bRes.ok) { const d = await bRes.json(); setBookings(d.data ?? []); setMeta(d.meta); }

      if (!_staticLoaded && staticRes.length === 3) {
        const [pkgRes, tmRes, compRes] = staticRes;
        if (pkgRes.ok) { const d = await pkgRes.json(); _cachedPackages = d.data ?? d ?? []; setPackages(_cachedPackages); }
        if (tmRes.ok) { _cachedTeam = await tmRes.json(); setTeamMembers(_cachedTeam); }
        if (compRes.ok) { const d = await compRes.json(); _cachedR2Enabled = !!d.r2Enabled; setR2Enabled(_cachedR2Enabled); }
        _staticLoaded = true;
      }
    } finally { setLoading(false); }
  }, [page, search, statusFilter, phone]);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  // Old links (?view=id) go to the program's own page
  useEffect(() => {
    const viewId = searchParams.get("view");
    const tab = searchParams.get("tab");
    if (viewId) router.replace(`/programs/${viewId}${tab ? `?tab=${encodeURIComponent(tab)}` : ""}`);
  }, [searchParams, router]);

  // "Add your first program" in emails (/programs/new or ?new=1)
  useEffect(() => {
    if (searchParams.get("new") !== "1") return;
    // From the dashboard "Is the date free?": the program starts on that date.
    const date = searchParams.get("date");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) setNewDraft({ dates: [date] });
    router.replace("/programs", { scroll: false });
    // Not cleared: replacing the address runs this again before the timer fires.
    setTimeout(() => setNewOpen(true), 0);
  }, [searchParams, router]);

  // "Create a program for them" from the Clients page (?newFor=clientId)
  useEffect(() => {
    const clientId = searchParams.get("newFor");
    if (!clientId) return;
    const leadId = searchParams.get("lead");
    router.replace("/programs", { scroll: false });
    Promise.all([
      apiFetch(`${API}/clients/${clientId}`).then(r => (r.ok ? r.json() : null)),
      leadId ? apiFetch(`${API}/leads/${leadId}`).then(r => (r.ok ? r.json() : null)).catch(() => null) : Promise.resolve(null),
    ]).then(([client, lead]) => {
      if (!client) return;
      setNewForClient(client);
      setNewDraft(lead ? {
        eventName: lead.eventType ?? "", dates: Array.isArray(lead.eventDates) ? lead.eventDates : [],
        location: lead.venue ?? "", total: lead.budget != null ? Number(lead.budget) : undefined, notes: lead.notes ?? "",
      } : null);
      setNewOpen(true);
    }).catch(() => {});
  }, [searchParams, router]);

  const allStatuses = Object.entries(meta.statusCounts ?? {}).filter(([, c]) => c > 0);


  return (
    <div>
      <PageHeader icon={Camera} color="deep" title="Programs"
        sub={meta.total ? `${meta.total} program${meta.total === 1 ? "" : "s"}` : "All your shoots and events"}>
        <SearchField className="flex-1 min-w-0 sm:w-64 sm:flex-none" value={search} placeholder="Search programs"
          onChange={v => { setSearch(v); setPage(1); }} />
        <MainButton icon={Plus} onClick={() => setNewOpen(true)}>New program</MainButton>
      </PageHeader>

      {allStatuses.length > 0 && (
        <Chips label="Filter by status" value={statusFilter} onChange={v => { setStatusFilter(v); setPage(1); }}
          options={[
            { value: "all", label: "All", count: Object.values(meta.statusCounts ?? {}).reduce((a, b) => a + b, 0) },
            ...allStatuses.filter(([s]) => STATUS_CFG[s]).map(([s, c]) => ({ value: s, label: STATUS_CFG[s].label, count: c, dot: STATUS_HEX[s] })),
          ]} />
      )}

      {unfinished && !newOpen && (
        <div className="sp-card rounded-[20px] mb-4 px-4 py-3.5 flex flex-wrap items-center gap-3">
          <Tile icon={FilePen} color="orchid" size={36} />
          <div className="flex-1 min-w-[160px]">
            <p className="text-[14px] font-bold text-[#17151F] truncate">Unfinished program · {unfinished.name}</p>
            <p className="text-[12.5px] text-[#6B6680]">{unfinished.when ? `Saved ${unfinished.when}. ` : ""}Not a program yet — finish it to add it.</p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={deleteUnfinished} className="h-10 px-4 rounded-full bg-[#F1EFF6] text-[14px] font-semibold text-[#4A4658]">Delete</button>
            <button type="button" onClick={() => { setResume(true); setNewOpen(true); }} className="h-10 px-5 rounded-full bg-[#7D5CEF] text-white text-[14px] font-semibold">Continue</button>
          </div>
        </div>
      )}

      {loading ? (
        <RowsSkeleton n={6} />
      ) : bookings.length === 0 ? (
        search || statusFilter !== "all" ? (
          <EmptyState icon={Search} title={search ? `No programs match "${search}"` : "No programs here"} text="Try another word or filter." />
        ) : (
          <EmptyState icon={CalendarDays} title="No programs yet" text="Add your first wedding, event or shoot."
            action={<MainButton icon={Plus} onClick={() => setNewOpen(true)}>New program</MainButton>} />
        )
      ) : (
        <Group>
          {bookings.map(b => (
            <ProgramRow key={b.id} b={b}
              onView={() => router.push(`/programs/${b.id}`)}
              onEdit={() => setEditTarget(b)}
              onDelete={() => setDeleteTarget(b)} />
          ))}
        </Group>
      )}

      <Pager page={page} pages={meta.totalPages} onChange={setPage} />

      <ProgramDrawer open={newOpen} onClose={() => { setNewOpen(false); setNewForClient(null); setNewDraft(null); setResume(false); }} onSaved={fetchAll} packages={packages} teamMembers={teamMembers}
        initialClient={newForClient} initialDraft={newDraft} resume={resume} />
      <ProgramDrawer
        open={!!editTarget}
        onClose={() => setEditTarget(null)}
        onSaved={() => { fetchAll(); setEditTarget(null); }}
        packages={packages}
        teamMembers={teamMembers}
        initialBooking={editTarget}
      />
      <DeleteDialog booking={deleteTarget} onClose={() => setDeleteTarget(null)} onDeleted={fetchAll} />
    </div>
  );
}
