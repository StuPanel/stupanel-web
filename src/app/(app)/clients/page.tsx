"use client";

import { useState, useEffect } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Search, Plus, Phone, Star, MoreHorizontal, Users, Camera, User, Edit3, Trash2, Eye } from "lucide-react";
import { Chips, EmptyState, Group, MainButton, PageHeader, Pager, RowsSkeleton, SearchField } from "@/components/ui/apple";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { API_URL as API } from "@/lib/api";
import { isRec, nums, useListAsk, useSection, type Read } from "@/lib/use-section";
import { NotLoaded } from "@/components/ui/section-state";
import { ClientDrawer, DeleteDialog, fullName, type Client } from "./_components/client-drawer";

const LIMIT = 20;
const readList: Read<{ rows: Client[]; total: number; vipCount?: number }> = v => (isRec(v) && Array.isArray(v.data) && v.data.every(c => isRec(c) && typeof c.id === "string" && typeof c.firstName === "string") && nums(v.meta, ["total"])
  ? { rows: v.data as unknown as Client[], total: v.meta.total as number, vipCount: typeof v.meta.vipCount === "number" ? v.meta.vipCount : undefined } : null);

// ─── Helpers ────────────────────────────────────────────────────────────────

function initials(c: Client) {
  const f = c.firstName?.[0] ?? "";
  const l = (c.lastName ?? "").split(/\s+/).find(w => /^[\p{L}\p{N}]/u.test(w))?.[0] ?? "";
  return (f + l).toUpperCase() || "?";
}

// ─── Client row (Apple style) ───────────────────────────────────────────────

function ClientListRow({
  client, onView, onEdit, onDelete,
}: {
  client: Client;
  onView: (c: Client) => void;
  onEdit: (c: Client) => void;
  onDelete: (c: Client) => void;
}) {
  const n = client.bookings?.length ?? 0;
  const sub = [client.phone, client.city].filter(Boolean).join(" · ") || client.email || "No contact yet";
  return (
    <div role="button" tabIndex={0} onClick={() => onView(client)} onKeyDown={e => { if (e.key === "Enter") onView(client); }}
      className="flex items-center gap-3 px-4 sm:px-5 py-3 min-h-[68px] cursor-pointer hover:bg-[#F7F5FB] transition-colors focus:outline-none focus-visible:bg-[#F7F5FB]">
      <span className="w-11 h-11 rounded-full bg-[#EEE8FD] text-[#5B3FD0] text-sm font-bold flex items-center justify-center flex-shrink-0">
        {initials(client)}
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-[#17151F] flex items-center gap-1.5 min-w-0">
          <span className="truncate">{fullName(client)}</span>
          {client.vipStatus && <span className="flex-shrink-0 text-[11px] font-bold text-[#9E3A8C] bg-[#FBF2FA] px-1.5 py-0.5 rounded-full inline-flex items-center gap-0.5"><Star className="w-3 h-3 fill-current" />VIP</span>}
        </p>
        <p className="text-xs text-[#6B6680] truncate mt-0.5">{sub}</p>
      </div>
      <span className="hidden sm:inline-flex items-center gap-1 text-xs font-semibold text-[#4A4658] bg-[#F5F3FA] px-2.5 py-1 rounded-full flex-shrink-0">
        <Camera className="w-3.5 h-3.5" />{n} program{n === 1 ? "" : "s"}
      </span>
      {client.phone && (
        <a href={`tel:${client.phone}`} onClick={e => e.stopPropagation()} aria-label={`Call ${fullName(client)}`}
          className="w-9 h-9 rounded-full flex items-center justify-center text-[#1F8A5B] hover:bg-[#E9F5EF] flex-shrink-0">
          <Phone className="w-4 h-4" />
        </a>
      )}
      <div onClick={e => e.stopPropagation()} className="flex-shrink-0">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button aria-label={`More for ${fullName(client)}`} className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-[#EEEBF4] text-[#6B6680]">
              <MoreHorizontal className="w-4 h-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44 rounded-[16px] p-1">
            <DropdownMenuItem className="gap-2 text-sm h-10 rounded-[12px]" onClick={() => onView(client)}><Eye className="w-4 h-4" /> Open profile</DropdownMenuItem>
            <DropdownMenuItem className="gap-2 text-sm h-10 rounded-[12px]" onClick={() => onEdit(client)}><Edit3 className="w-4 h-4" /> Edit</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="gap-2 text-sm h-10 rounded-[12px] text-[#C2304F]" onClick={() => onDelete(client)}><Trash2 className="w-4 h-4" /> Delete</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

// ─── Main Page ───────────────────────────────────────────────────────────────

export default function ClientsPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const ask = useListAsk();
  /** Goes up when something was saved: the list is asked for again. */
  const [gen, setGen] = useState(0);
  const saved = () => setGen(g => g + 1);
  const list = useSection(`${API}/clients?${new URLSearchParams({ page: String(ask.page), limit: String(LIMIT), ...(ask.search && { search: ask.search }), ...(ask.filter === "vip" && { vipStatus: "true" }) })}`, readList, gen);
  // The VIP count is the whole studio's, whatever the list is filtered by: it stays while another page loads.
  const [vipCount, setVipCount] = useState<number | undefined>(undefined);
  if (list.data && list.data.vipCount !== vipCount) setVipCount(list.data.vipCount);
  const total = list.data?.total ?? 0, pages = Math.ceil(total / LIMIT);
  // The last one of the last page is gone: show the page before it.
  const beyond = !!list.data && !list.busy && pages > 0 && ask.page > pages;
  if (beyond) ask.setPage(pages);

  const [drawer, setDrawer] = useState(false);
  const [editTarget, setEditTarget] = useState<Client | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Client | null>(null);

  // Old links (?view=id) go to the client's page
  useEffect(() => {
    const viewId = searchParams.get("view");
    if (viewId) router.replace(`/clients/${viewId}`);
  }, [searchParams, router]);

  function openNew() { setEditTarget(null); setDrawer(true); }
  function openEdit(c: Client) { setEditTarget(c); setDrawer(true); }

  return (
    <div>
      <PageHeader icon={Users} color="blue" title="Clients"
        sub={total ? `${total} client${total === 1 ? "" : "s"}` : "Everyone you work with"}>
        <SearchField className="flex-1 min-w-0 sm:w-64 sm:flex-none" value={ask.typed} onChange={ask.setTyped} busy={ask.typing || (!!ask.search && list.busy)} placeholder="Search name or phone" />
        <MainButton icon={Plus} onClick={openNew}>Add client</MainButton>
      </PageHeader>

      <Chips label="Filter clients" value={ask.filter || "all"} onChange={v => ask.setFilter(v === "all" ? "" : v)}
        options={[{ value: "all", label: "All clients" }, { value: "vip", label: "VIP", dot: "var(--tx-9E3A8C, #9E3A8C)", count: vipCount }]} />

      {list.state === "error" ? (
        <div className="bg-white rounded-[20px]"><NotLoaded what="Your clients did not load." onRetry={list.retry} className="py-14" /></div>
      ) : !list.data || beyond ? (
        <RowsSkeleton n={6} />
      ) : list.data.rows.length === 0 ? (
        ask.search || ask.filter ? (
          <EmptyState icon={Search} title={ask.search ? `No clients match "${ask.search}"` : "No VIP clients yet"} text="Try another name or phone number." />
        ) : (
          <EmptyState icon={User} title="No clients yet" text="Add your first client to get started."
            action={<MainButton icon={Plus} onClick={openNew}>Add client</MainButton>} />
        )
      ) : (
        <Group>
          {list.data.rows.map(c => (
            <ClientListRow key={c.id} client={c}
              onView={c => router.push(`/clients/${c.id}`)}
              onEdit={openEdit}
              onDelete={c => setDeleteTarget(c)} />
          ))}
        </Group>
      )}

      {list.data && !beyond && <Pager page={ask.page} pages={pages} onChange={ask.setPage} />}

      {/* Drawers & Dialogs */}
      <ClientDrawer
        open={drawer}
        onClose={() => { setDrawer(false); setEditTarget(null); }}
        onSaved={saved}
        editing={editTarget}
        onOpenExisting={id => { setDrawer(false); setEditTarget(null); router.push(`/clients/${id}`); }}
      />
      <DeleteDialog
        client={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onDeleted={saved}
      />
    </div>
  );
}
