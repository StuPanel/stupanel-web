"use client";

/** One client-only music selection (no program; Faisal 6-DEC-2026): the same music section a program has. */
import { use, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Music2, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { askConfirm, notify } from "@/components/feedback";
import { apiFetch, API_URL as API } from "@/lib/api";
import { PageHeader } from "@/components/ui/apple";
import { MusicSection } from "@/app/(app)/programs/_components/music-section";
import type { Booking } from "@/app/(app)/programs/_components/types";
import type { ClientOnlyMusicRow } from "@/components/music/client-only-music";

export default function ClientOnlyMusicPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [row, setRow] = useState<ClientOnlyMusicRow | null | undefined>(undefined);
  // The client (name, phone) for "Share with client" — the link and WhatsApp message need them.
  const [client, setClient] = useState<{ id: string; firstName: string; lastName?: string | null; phone?: string | null; email?: string | null } | null>(null);
  const router = useRouter();
  async function remove() {
    if (!(await askConfirm({ title: "Delete this music selection?", message: "The client won't see it in their portal any more, and its direct link stops working.", confirmLabel: "Delete", danger: true }))) return;
    const r = await apiFetch(`${API}/music/client/${id}`, { method: "DELETE" }).catch(() => null);
    if (!r?.ok) { notify("Couldn't delete — try again", { error: true }); return; }
    notify("Deleted"); router.push("/music");
  }
  useEffect(() => {
    apiFetch(`${API}/music/client-only`).then(r => (r.ok ? r.json() : [])).then((l: ClientOnlyMusicRow[]) => setRow(l.find(x => x.id === id) ?? null)).catch(() => setRow(null));
  }, [id]);
  useEffect(() => {
    if (!row?.client?.id) return;
    apiFetch(`${API}/clients/${row.client.id}`).then(r => (r.ok ? r.json() : null))
      .then(c => { if (c?.id) setClient({ id: c.id, firstName: c.firstName, lastName: c.lastName ?? null, phone: c.phone ?? null, email: c.email ?? null }); })
      .catch(() => {});
  }, [row?.client?.id]);

  if (row === undefined) return <div className="sp-skel h-40 rounded-[22px]" />;
  if (row === null) return (
    <div className="text-center py-16">
      <p className="text-[17px] font-bold text-[#17151F]">Not found</p>
      <Link href="/music" className="mt-3 inline-flex h-10 px-5 rounded-full bg-[#17151F] text-white text-sm font-semibold items-center">Back to Music</Link>
    </div>
  );
  // The music section works on a program; a client-only selection stands in for one (its id is the key).
  const stand = { id, eventName: row.title, bookingNumber: "", ...(client ? { client } : {}) } as unknown as Booking;
  return (
    <div>
      <Link href="/music" className="mb-3 inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-white text-[13px] font-semibold text-[#4A4658] hover:bg-[#F5F3FA]"><ArrowLeft className="w-4 h-4" />Music</Link>
      <PageHeader icon={Music2} color="orchid" title={row.title || "Music"}
        sub={<>{row.client ? <Link href={`/clients/${row.client.id}`} className="hover:text-[#5B3FD0]">{row.client.name}</Link> : "Client"} · Client only</>}>
        <button type="button" onClick={remove} className="h-11 px-4 rounded-full bg-white text-[#C2304F] text-sm font-semibold inline-flex items-center gap-1.5 shadow-[0_1px_2px_rgba(22,18,40,.08)] hover:bg-[#FDECEF] transition-colors"><Trash2 className="w-4 h-4" />Delete</button>
      </PageHeader>
      <MusicSection booking={stand} />
    </div>
  );
}
