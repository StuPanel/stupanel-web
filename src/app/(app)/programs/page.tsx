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
import type { Booking, Client } from "./_components/types";
import { askFor, isRec, nums, useListAsk, useSection, type Read, type Rec } from "@/lib/use-section";
import { NotLoaded } from "@/components/ui/section-state";

type Meta = { total: number; totalPages: number; statusCounts: Record<string, number> };
const readList: Read<{ rows: Booking[]; meta: Meta }> = v => (isRec(v) && Array.isArray(v.data) && v.data.every(b => isRec(b) && typeof b.id === "string" && typeof b.status === "string" && isRec(b.client)) && nums(v.meta, ["total", "totalPages"])
  ? { rows: v.data as unknown as Booking[], meta: { ...v.meta, statusCounts: isRec(v.meta.statusCounts) ? v.meta.statusCounts : {} } as unknown as Meta } : null);
const readOne: Read<Rec> = v => (isRec(v) && typeof v.id === "string" ? v : null);

export default function ProgramsPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  // ?status=editing (a step picked on the dashboard) opens the list on that status.
  const ask = useListAsk((() => { const s = searchParams.get("status"); return s && STATUS_CFG[s] ? s : ""; })());
  /** Goes up when something was saved: the list is asked for again. */
  const [gen, setGen] = useState(0);
  const saved = () => setGen(g => g + 1);
  const [phone] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches);
  // Phone: latest date on top, older ones below. Computer keeps soonest first.
  const list = useSection(`${API}/bookings?${new URLSearchParams({ page: String(ask.page), limit: "20", ...(phone && { sort: "newest" }), ...(ask.search && { search: ask.search }), ...(ask.filter && { status: ask.filter }) })}`, readList, gen);
  // The counts are the whole studio's, whatever the list is filtered by: they stay while another page loads.
  const [counts, setCounts] = useState<Record<string, number>>({});
  if (list.data && list.data.meta.statusCounts !== counts) setCounts(list.data.meta.statusCounts);
  const total = list.data?.meta.total ?? 0, pages = list.data?.meta.totalPages ?? 1;
  // The last one of the last page is gone: show the page before it.
  const beyond = !!list.data && !list.busy && pages > 0 && ask.page > pages;
  if (beyond) ask.setPage(pages);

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

  // "Create a program for them" from the Clients page (?newFor=clientId), or from a lead (&lead=). Without the client
  // (or the lead) the form does not open empty: it says so and can be asked again.
  const [startFor, setStartFor] = useState<{ client: string; lead: string | null } | null>(null);
  const [startTry, setStartTry] = useState(0), [startFailed, setStartFailed] = useState(false);
  useEffect(() => {
    const client = searchParams.get("newFor");
    if (!client) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStartFor({ client, lead: searchParams.get("lead") }); setStartFailed(false);
    router.replace("/programs", { scroll: false });
  }, [searchParams, router]);
  useEffect(() => {
    if (!startFor) return;
    const stop = new AbortController();
    let live = true;
    Promise.all([askFor(`${API}/clients/${startFor.client}`, readOne, stop), startFor.lead ? askFor(`${API}/leads/${startFor.lead}`, readOne, stop) : null]).then(([client, got]) => {
      if (!live) return;
      // A lead that was deleted meanwhile leaves the form without its words; the client is needed.
      if (!client.data || (got && !got.data && got.status !== 404)) { setStartFailed(true); return; }
      const lead = got?.data ?? null, words = (v: unknown) => (typeof v === "string" ? v : "");
      setNewForClient(client.data as unknown as Client);
      setNewDraft(lead ? {
        eventName: words(lead.eventType), dates: Array.isArray(lead.eventDates) ? lead.eventDates : [],
        location: words(lead.venue), total: lead.budget != null ? Number(lead.budget) : undefined, notes: words(lead.notes),
      } : null);
      setStartFor(null); setNewOpen(true);
    });
    return () => { live = false; stop.abort(); };
  }, [startFor, startTry]);

  const allStatuses = Object.entries(counts).filter(([, c]) => c > 0);


  return (
    <div>
      <PageHeader icon={Camera} color="deep" title="Programs"
        sub={total ? `${total} program${total === 1 ? "" : "s"}` : "All your shoots and events"}>
        <SearchField className="flex-1 min-w-0 sm:w-64 sm:flex-none" value={ask.typed} placeholder="Search programs"
          onChange={ask.setTyped} busy={ask.typing || (!!ask.search && list.busy)} />
        <MainButton icon={Plus} onClick={() => setNewOpen(true)}>New program</MainButton>
      </PageHeader>

      {allStatuses.length > 0 && (
        <Chips label="Filter by status" value={ask.filter || "all"} onChange={v => ask.setFilter(v === "all" ? "" : v)}
          options={[
            { value: "all", label: "All", count: Object.values(counts).reduce((a, b) => a + b, 0) },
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

      {startFor && startFailed && (
        <div className="mb-4 bg-white rounded-[20px]"><NotLoaded what="The client for the new program did not load." onRetry={() => { setStartFailed(false); setStartTry(n => n + 1); }} className="py-6" /></div>
      )}

      {list.state === "error" ? (
        <div className="bg-white rounded-[20px]"><NotLoaded what="Your programs did not load." onRetry={list.retry} className="py-14" /></div>
      ) : !list.data || beyond ? (
        <RowsSkeleton n={6} />
      ) : list.data.rows.length === 0 ? (
        ask.search || ask.filter ? (
          <EmptyState icon={Search} title={ask.search ? `No programs match "${ask.search}"` : "No programs here"} text="Try another word or filter." />
        ) : (
          <EmptyState icon={CalendarDays} title="No programs yet" text="Add your first wedding, event or shoot."
            action={<MainButton icon={Plus} onClick={() => setNewOpen(true)}>New program</MainButton>} />
        )
      ) : (
        <Group>
          {list.data.rows.map(b => (
            <ProgramRow key={b.id} b={b}
              onView={() => router.push(`/programs/${b.id}`)}
              onEdit={() => setEditTarget(b)}
              onDelete={() => setDeleteTarget(b)} />
          ))}
        </Group>
      )}

      {list.data && !beyond && <Pager page={ask.page} pages={pages} onChange={ask.setPage} />}

      <ProgramDrawer open={newOpen} onClose={() => { setNewOpen(false); setNewForClient(null); setNewDraft(null); setResume(false); }} onSaved={saved}
        initialClient={newForClient} initialDraft={newDraft} resume={resume} />
      <ProgramDrawer
        open={!!editTarget}
        onClose={() => setEditTarget(null)}
        onSaved={() => { saved(); setEditTarget(null); }}
        initialBooking={editTarget}
      />
      <DeleteDialog booking={deleteTarget} onClose={() => setDeleteTarget(null)} onDeleted={saved} />
    </div>
  );
}
