"use client";

/** One client-only music selection (no program; Faisal 6-DEC-2026): the same music section a program has. */
import { use, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Music2 } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { PageHeader } from "@/components/ui/apple";
import { MusicSection } from "@/app/(app)/programs/_components/music-section";
import type { Booking } from "@/app/(app)/programs/_components/types";
import type { ClientOnlyMusicRow } from "@/components/music/client-only-music";

export default function ClientOnlyMusicPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [row, setRow] = useState<ClientOnlyMusicRow | null | undefined>(undefined);
  useEffect(() => {
    apiFetch(`${API}/music/client-only`).then(r => (r.ok ? r.json() : [])).then((l: ClientOnlyMusicRow[]) => setRow(l.find(x => x.id === id) ?? null)).catch(() => setRow(null));
  }, [id]);

  if (row === undefined) return <div className="sp-skel h-40 rounded-[22px]" />;
  if (row === null) return (
    <div className="text-center py-16">
      <p className="text-[17px] font-bold text-[#17151F]">Not found</p>
      <Link href="/music" className="mt-3 inline-flex h-10 px-5 rounded-full bg-[#17151F] text-white text-sm font-semibold items-center">Back to Music</Link>
    </div>
  );
  // The music section works on a program; a client-only selection stands in for one (its id is the key).
  const stand = { id, eventName: row.title, bookingNumber: "" } as unknown as Booking;
  return (
    <div>
      <Link href="/music" className="mb-3 inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-white text-[13px] font-semibold text-[#4A4658] hover:bg-[#F5F3FA]"><ArrowLeft className="w-4 h-4" />Music</Link>
      <PageHeader icon={Music2} color="orchid" title={row.title || "Music"}
        sub={<>{row.client ? <Link href={`/clients/${row.client.id}`} className="hover:text-[#5B3FD0]">{row.client.name}</Link> : "Client"} · Client only</>} />
      <div className="max-w-[860px]"><MusicSection booking={stand} /></div>
    </div>
  );
}
