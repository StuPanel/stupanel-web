"use client";

/**
 * What a team member brought to the studio, on their profile: clients and programs, each its own button.
 * Clients open a side panel with the list; programs open this person on the Referrals page (which lists programs only).
 */
import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronRight, Handshake, Users } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { fmtDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Initial, RowsSkeleton } from "@/components/ui/apple";
import { DocCard, DocDrawer } from "@/components/ui/doc-drawer";
import { softBtn } from "@/components/ui/profile-page";

type Brought = { id: string; name: string; createdAt: string; programs: number };
const many = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const HALF = "flex-1 min-w-0 flex items-center gap-3 px-3.5 sm:px-4 py-3.5 min-h-[68px] text-left hover:bg-[#E6DEFC] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#7D5CEF]";

function Half({ icon: Icon, n, word, sub }: { icon: React.ElementType; n: number; word: string; sub: string }) {
  return (
    <>
      <span className="hidden min-[360px]:flex w-10 h-10 flex-shrink-0 rounded-[12px] bg-white/70 items-center justify-center text-[#5B3FD0]"><Icon className="w-5 h-5" /></span>
      <span className="flex-1 min-w-0">
        <span className="block text-[15px] font-bold text-[#17151F]">{many(n, word)}</span>
        <span className="block text-[12.5px] text-[#5B4A9E] truncate">{sub}</span>
      </span>
      <ChevronRight className="w-4 h-4 flex-shrink-0 text-[#7D5CEF]" />
    </>
  );
}

export function BroughtCard({ memberId, firstName, clients, programs }: { memberId: string; firstName: string; clients: number; programs: number }) {
  const [open, setOpen] = useState(false);
  if (!clients && !programs) return null;
  return (
    <section className="mb-6" aria-label={`Brought by ${firstName}`}>
      <h3 className="px-1 mb-2 text-[13px] font-bold text-[#4A4658]">Brought by {firstName}</h3>
      <div className="flex rounded-[18px] bg-[#EEE8FD] overflow-hidden divide-x divide-white/80">
        {clients > 0 && <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className={HALF}><Half icon={Users} n={clients} word="client" sub="See who" /></button>}
        {programs > 0 && <Link href={`/referrals?member=${memberId}`} className={HALF}><Half icon={Handshake} n={programs} word="program" sub="In Referrals" /></Link>}
      </div>
      {open && <ClientsDrawer memberId={memberId} firstName={firstName} onClose={() => setOpen(false)} />}
    </section>
  );
}

function ClientsDrawer({ memberId, firstName, onClose }: { memberId: string; firstName: string; onClose: () => void }) {
  const [rows, setRows] = useState<Brought[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [round, setRound] = useState(0);
  useEffect(() => {
    let alive = true;
    apiFetch(`${API}/referrers/member/${memberId}/clients`)
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(d => { if (alive) setRows(Array.isArray(d) ? d : []); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [memberId, round]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  return (
    <DocDrawer onClose={onClose} icon={Users} color="blue" title={`Clients ${firstName} brought`} sub={rows ? many(rows.length, "client") : undefined}>
      {failed ? (
        <DocCard>
          <p role="alert" className="text-[14px] text-[#4A4658]">Couldn&apos;t load the list.</p>
          <button type="button" onClick={() => { setFailed(false); setRound(n => n + 1); }} className={cn(softBtn, "mt-3")}>Try again</button>
        </DocCard>
      ) : !rows ? <RowsSkeleton n={3} /> : !rows.length ? (
        <DocCard><p className="text-[14px] text-[#4A4658]">No clients now. They may have been removed.</p></DocCard>
      ) : (
        <DocCard flush>
          {rows.map(c => (
            <Link key={c.id} href={`/clients/${c.id}`} className="flex items-center gap-3 px-4 py-3 min-h-[64px] hover:bg-[#F7F5FB] transition-colors">
              <Initial name={c.name} />
              <span className="flex-1 min-w-0">
                <span className="block text-[14.5px] font-semibold text-[#17151F] truncate">{c.name}</span>
                <span className="block text-[12.5px] text-[#6B6680] truncate">Added {fmtDate(c.createdAt)} · {c.programs ? many(c.programs, "program") : "No program yet"}</span>
              </span>
              <ChevronRight className="w-4 h-4 flex-shrink-0 text-[#B5B0C4]" />
            </Link>
          ))}
        </DocCard>
      )}
    </DocDrawer>
  );
}
