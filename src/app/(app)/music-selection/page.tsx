"use client";

/**
 * Music Selection (Faisal 7-DEC-2026): every program and client whose music is being chosen, in one place.
 * "For a program" starts it for a program; "For a client only" for a client without a program.
 */
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, ListMusic, Loader2, Plus, Search, UserRound } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { notify } from "@/components/feedback";
import { CARD_SHADOW, DateBox, Group, PageHeader } from "@/components/ui/apple";
import { FormDrawer, inputCls } from "@/components/ui/form-kit";
import { NotFresh, NotLoaded } from "@/components/ui/section-state";
import { isRec, listOf, useSection, type Read } from "@/lib/use-section";
import { NewClientMusic } from "@/components/music/client-only-music";

type Row = {
  key: string; clientOnly: boolean; title: string; client: string; eventDate: string | null;
  status: "open" | "submitted"; videos: number; filled: number; songs: number;
  submittedAt: string | null; reopenRequestedAt: string | null; hasLink: boolean; updatedAt: string;
};
type Program = { id: string; bookingNumber: string; eventName: string | null; eventDate: string | null; client?: { firstName: string; lastName?: string | null } | null; music: { status: string } | null };
const readRows = listOf<Row>(x => isRec(x) && typeof x.key === "string" && typeof x.title === "string" && typeof x.client === "string");
const readPrograms = listOf<Program>(x => isRec(x) && typeof x.id === "string");
type ClientName = { id: string; firstName: string; lastName?: string | null; phone?: string | null };
const readClient: Read<ClientName> = v => (isRec(v) && typeof v.id === "string" && typeof v.firstName === "string" ? v as unknown as ClientName : null);
const day = (d?: string | null) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

function statusOf(r: Row): { text: string; cls: string } {
  if (r.status === "submitted" && r.reopenRequestedAt) return { text: "Client wants to change", cls: "bg-[#FDECEF] text-[#8F1F3A]" };
  if (r.status === "submitted") return { text: "Client sent their songs", cls: "bg-[#E6F4EC] text-[#1F8A5B]" };
  if (r.filled) return { text: "Client is choosing", cls: "bg-[#EEE8FD] text-[#5B3FD0]" };
  return r.hasLink ? { text: "Waiting for the client", cls: "bg-[#FFF1D6] text-[#8A5A00]" } : { text: "Not sent yet", cls: "bg-[#F1EFF5] text-[#4A4658]" };
}

export default function MusicSelectionPage() {
  const router = useRouter();
  const got = useSection(`${API}/music/selections`, readRows), rows = got.data;
  const [q, setQ] = useState("");
  const [pick, setPick] = useState<"" | "program" | "client">("");
  /** Opened from a client's "Start music selection" (?forClient=id): the form starts with that client. */
  const [forClient, setForClient] = useState<{ id: string; firstName: string; lastName: string | null; phone?: string | null } | null>(null);
  /** The client asked for in the address. It stays there until they are found, so a reload or "Load it again" still works. */
  const [wanted, setWanted] = useState("");
  const asked = useSection(wanted ? `${API}/clients/${wanted}` : "", readClient);
  const forget = () => { setWanted(""); window.history.replaceState(null, "", "/music-selection"); };
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("forClient");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (id && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) setWanted(id);
  }, []);
  useEffect(() => {
    const c = asked.data;
    if (!c) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setForClient({ id: c.id, firstName: c.firstName, lastName: c.lastName ?? null, phone: c.phone ?? null }); setPick("client"); forget();
  }, [asked.data]);

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (rows ?? []).filter(r => !t || r.title.toLowerCase().includes(t) || r.client.toLowerCase().includes(t));
  }, [rows, q]);

  return (
    <div>
      <PageHeader icon={ListMusic} color="orchid" title="Music Selection" sub="Set the songs a client may choose from, video by video, then send them the link">
        <button type="button" onClick={() => setPick("client")} className="h-11 px-4 rounded-full bg-white text-[#4A4658] text-sm font-bold inline-flex items-center gap-1.5 shadow-[0_1px_2px_rgba(22,18,40,.08)] hover:bg-[#F5F3FA] active:scale-[.98] transition"><UserRound className="w-4 h-4" />For a client only</button>
        <button type="button" onClick={() => setPick("program")} className="h-11 px-5 rounded-full bg-[#7D5CEF] text-white text-sm font-bold inline-flex items-center gap-1.5 shadow-[0_8px_20px_-10px_rgba(125,92,239,.7)] active:scale-[.98] transition"><Plus className="w-4 h-4" strokeWidth={2.6} />For a program</button>
      </PageHeader>

      {asked.state === "loading" && <p role="status" className="mb-4 rounded-[18px] bg-white px-4 py-3 text-[14px] text-[#4A4658] inline-flex w-full items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />Opening this client&apos;s music…</p>}
      {asked.state === "error" && (asked.status === 404 ? (
        <div role="alert" className="mb-4 rounded-[18px] bg-[#FFF6E5] text-[#5C3D00] px-4 py-3 flex flex-wrap items-center gap-3">
          <p className="flex-1 basis-[220px] text-[13.5px] leading-5">That client is not in your list any more.</p>
          <button type="button" onClick={forget} className="h-10 px-4 rounded-full bg-white text-[13px] font-semibold">OK</button>
        </div>
      ) : <NotFresh className="mb-4" what="The client you came from did not load, so their music could not be started yet." onRetry={asked.retry} />)}

      {got.state === "error" ? <div className={cn("bg-white rounded-[22px]", CARD_SHADOW)}><NotLoaded what="Your music selections did not load. Nothing is lost." onRetry={got.retry} className="py-12" /></div>
        : rows === null ? <div className="space-y-2">{[0, 1, 2].map(i => <div key={i} className="sp-skel h-[68px] rounded-[22px]" />)}</div>
        : rows.length === 0 ? (
          <div className={cn("bg-white rounded-[22px] p-8 sm:p-10 text-center", CARD_SHADOW)}>
            <span className="mx-auto w-14 h-14 rounded-2xl bg-[#EEE8FD] text-[#5B3FD0] flex items-center justify-center"><ListMusic className="w-7 h-7" /></span>
            <h2 className="mt-4 text-[19px] font-extrabold text-[#17151F]">No music selection yet</h2>
            <p className="mt-1 text-[14px] text-[#6B6680] max-w-[440px] mx-auto">Start one for a program, or for a client who has no program. You choose the songs they may pick from; they choose and send them back.</p>
            <button type="button" onClick={() => setPick("program")} className="mt-5 h-12 px-6 rounded-full bg-[#7D5CEF] text-white text-[15px] font-bold inline-flex items-center gap-2"><Plus className="w-4 h-4" strokeWidth={2.6} />For a program</button>
          </div>
        ) : (
          <>
            {rows.length > 6 && (
              <div className="relative mb-3 max-w-[420px]">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#A29DB3]" />
                <input value={q} onChange={e => setQ(e.target.value)} placeholder="Find by program or client" aria-label="Find a music selection" className={cn(inputCls, "bg-white w-full pl-10")} />
              </div>
            )}
            {/* The same kind of list as Programs: one row each, a line between them (Faisal 7-DEC-2026). */}
            <Group>
              {list.map(r => {
                const st = statusOf(r);
                return (
                  <Link key={r.key} href={`/music-selection/${r.key}`}
                    className="flex items-center gap-3 px-4 sm:px-5 py-3 min-h-[72px] hover:bg-[#F7F5FB] transition-colors focus:outline-none focus-visible:bg-[#F7F5FB]">
                    {r.clientOnly
                      ? <span className="w-12 h-[46px] flex-shrink-0 rounded-[12px] bg-[#FBE9F4] text-[#9E3A8C] flex items-center justify-center" aria-hidden><UserRound className="w-5 h-5" /></span>
                      : <DateBox date={r.eventDate} />}
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-semibold text-[#17151F] truncate">{r.title}</span>
                      <span className="block text-xs text-[#6B6680] truncate mt-0.5">{[r.client, r.clientOnly ? "Client only" : "Program", plural(r.videos, "video")].filter(Boolean).join(" · ")}</span>
                      <span className={cn("md:hidden mt-1 inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold", st.cls)}>{st.text}</span>
                    </span>
                    <span className="text-right flex-shrink-0">
                      <span className="block text-sm font-bold text-[#17151F] tabular-nums">{r.filled} of {r.videos}</span>
                      <span className={cn("block text-xs font-semibold", r.songs ? "text-[#1F8A5B]" : "text-[#8A8599]")}>{r.songs ? plural(r.songs, "song") : "No song yet"}</span>
                    </span>
                    <span className={cn("hidden md:inline-flex px-2.5 py-1 rounded-full text-xs font-bold whitespace-nowrap", st.cls)}>{st.text}</span>
                    <ChevronRight className="w-4 h-4 text-[#A29DB3] flex-shrink-0 max-md:hidden" />
                  </Link>
                );
              })}
              {!list.length && <p className="p-6 text-center text-[14px] text-[#6B6680]">Nothing matches “{q.trim()}”.</p>}
            </Group>
          </>
        )}

      {pick === "program" && <ProgramPicker onClose={() => setPick("")} onPicked={id => router.push(`/music-selection/${id}`)} />}
      {pick === "client" && <NewClientMusic initialClient={forClient} onClose={() => { setPick(""); setForClient(null); }} onCreated={id => router.push(`/music-selection/${id}`)} />}
    </div>
  );
}

/** Choose the program whose music to set up. One that has music already just opens. */
function ProgramPicker({ onClose, onPicked }: { onClose: () => void; onPicked: (id: string) => void }) {
  const got = useSection(`${API}/music/programs`, readPrograms), programs = got.data;
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState("");
  const matches = useMemo(() => {
    const t = q.trim().toLowerCase();
    const name = (p: Program) => [p.eventName, p.bookingNumber, p.client?.firstName, p.client?.lastName].filter(Boolean).join(" ").toLowerCase();
    return (programs ?? []).filter(p => !t || name(p).includes(t));
  }, [programs, q]);
  const list = matches.slice(0, 60);
  async function choose(p: Program) {
    if (busy) return;
    if (p.music) { onPicked(p.id); return; }
    setBusy(p.id);
    const r = await apiFetch(`${API}/music/booking/${p.id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) }).catch(() => null);
    setBusy("");
    if (!r || !r.ok) { const d = r ? await r.json().catch(() => ({})) : {}; notify((Array.isArray(d.message) ? d.message[0] : d.message) || (r ? "Couldn't start it. Try again." : "No internet, so it was not started. Try again."), { error: true }); return; }
    onPicked(p.id);
  }
  return (
    <FormDrawer open onClose={onClose} icon={ListMusic} color="orchid" title="Music for a program" sub="Choose the program. Its videos come with it."
      footer={<button type="button" onClick={onClose} className="h-11 px-5 rounded-full bg-white text-[#4A4658] text-sm font-semibold ml-auto">Cancel</button>}>
      <div className="relative mb-3">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#A29DB3]" />
        <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Find a program or client" aria-label="Find a program" className={cn(inputCls, "bg-white w-full pl-10")} />
      </div>
      {got.state === "error" ? <NotLoaded what="Your programs did not load." onRetry={got.retry} /> : programs === null ? <div className="space-y-2">{[0, 1, 2].map(i => <div key={i} className="sp-skel h-14 rounded-2xl" />)}</div> : (
        <ul className="flex flex-col gap-1.5">
          {list.map(p => (
            <li key={p.id}>
              <button type="button" onClick={() => choose(p)} disabled={!!busy} className="w-full flex items-center gap-3 min-h-[60px] px-3 py-2 rounded-2xl bg-white text-left hover:bg-[#EEE8FD] active:scale-[.99] transition disabled:opacity-60">
                <span className="min-w-0 flex-1">
                  <span className="block text-[14.5px] font-bold text-[#17151F] truncate">{p.eventName || p.bookingNumber}</span>
                  <span className="block text-[12.5px] text-[#6B6680] truncate">{[[p.client?.firstName, p.client?.lastName].filter(Boolean).join(" "), day(p.eventDate)].filter(Boolean).join(" · ")}</span>
                </span>
                {busy === p.id ? <Loader2 className="w-4 h-4 animate-spin text-[#5B3FD0]" />
                  : p.music ? <span className="h-6 px-2.5 rounded-full bg-[#EEE8FD] text-[#5B3FD0] text-[12px] font-bold inline-flex items-center">Already on · open</span>
                    : <span className="h-6 px-2.5 rounded-full bg-[#F5F3FA] text-[#4A4658] text-[12px] font-bold inline-flex items-center">Start</span>}
              </button>
            </li>
          ))}
          {matches.length > list.length && <li className="p-3 text-center text-[13px] text-[#6B6680]">The first {list.length} of {matches.length}. Search to find the others.</li>}
          {!list.length && <li className="p-4 text-center text-[14px] text-[#6B6680]">{q.trim() ? "No program matches." : "You have no programs yet."}</li>}
        </ul>
      )}
    </FormDrawer>
  );
}
