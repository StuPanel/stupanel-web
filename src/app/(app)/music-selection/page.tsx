"use client";

/**
 * Music Selection (Faisal 7-DEC-2026): every program and client whose music is being chosen, in one place.
 * "For a program" starts it for a program; "For a client only" for a client without a program.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarDays, Camera, ChevronRight, Film, ListMusic, Loader2, Plus, Search, UserRound } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { notify } from "@/components/feedback";
import { CARD_SHADOW, PageHeader } from "@/components/ui/apple";
import { FormDrawer, inputCls } from "@/components/ui/form-kit";
import { NewClientMusic } from "@/components/music/client-only-music";

type Row = {
  key: string; clientOnly: boolean; title: string; client: string; eventDate: string | null;
  status: "open" | "submitted"; videos: number; filled: number; songs: number;
  submittedAt: string | null; reopenRequestedAt: string | null; hasLink: boolean; updatedAt: string;
};
type Program = { id: string; bookingNumber: string; eventName: string | null; eventDate: string | null; client?: { firstName: string; lastName?: string | null } | null; music: { status: string } | null };
const day = (d?: string | null) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

function statusOf(r: Row): { text: string; cls: string; bar: string; fill: string } {
  if (r.status === "submitted" && r.reopenRequestedAt) return { text: "Client wants to change", cls: "bg-[#FDECEF] text-[#8F1F3A]", bar: "bg-[#E0566F]", fill: "bg-[#E0566F]" };
  if (r.status === "submitted") return { text: "Client sent their songs", cls: "bg-[#7D5CEF] text-white", bar: "bg-[#7D5CEF]", fill: "bg-[#7D5CEF]" };
  if (r.filled) return { text: "Client is choosing", cls: "bg-[#EEE8FD] text-[#5B3FD0]", bar: "bg-[#B9A8F5]", fill: "bg-[#7D5CEF]" };
  return r.hasLink ? { text: "Link is on · waiting for the client", cls: "bg-[#FFF1D6] text-[#8A5A00]", bar: "bg-[#F0B44C]", fill: "bg-[#F0B44C]" }
    : { text: "Not sent yet", cls: "bg-[#F5F3FA] text-[#4A4658]", bar: "bg-[#DDD8E8]", fill: "bg-[#DDD8E8]" };
}

export default function MusicSelectionPage() {
  const router = useRouter();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [q, setQ] = useState("");
  const [pick, setPick] = useState<"" | "program" | "client">("");

  const load = useCallback(async () => {
    const r = await apiFetch(`${API}/music/selections`).catch(() => null);
    if (!r || !r.ok) { setFailed(true); setRows([]); return; }
    setFailed(false); setRows(await r.json());
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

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

      {rows === null ? <div className="space-y-2">{[0, 1, 2].map(i => <div key={i} className="sp-skel h-[68px] rounded-[22px]" />)}</div>
        : failed ? (
          <div className={cn("bg-white rounded-[22px] p-8 text-center", CARD_SHADOW)}>
            <p className="text-[15px] font-bold text-[#17151F]">Couldn&apos;t load the music selections</p>
            <button type="button" onClick={() => { setRows(null); void load(); }} className="mt-3 h-11 px-5 rounded-full bg-[#17151F] text-white text-sm font-semibold">Try again</button>
          </div>
        ) : rows.length === 0 ? (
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
            <ul className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
              {list.map((r, i) => {
                const st = statusOf(r);
                const pct = r.videos ? Math.round((r.filled / r.videos) * 100) : 0;
                return (
                  <li key={r.key} className="sp-pop-in min-w-0" style={{ animationDelay: `${Math.min(i, 8) * 35}ms` }}>
                    <Link href={`/music-selection/${r.key}`} className={cn("group relative flex flex-col gap-3 h-full bg-white rounded-[22px] p-4 pl-5 overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_34px_-18px_rgba(22,18,40,.35)] active:scale-[.995]", CARD_SHADOW)}>
                      {/* A coloured edge says where it stands at a glance */}
                      <span className={cn("absolute left-0 top-0 bottom-0 w-1.5", st.bar)} aria-hidden />
                      <span className="flex items-center gap-3 min-w-0">
                        <span className={cn("w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0", r.clientOnly ? "bg-[#FBE9F4] text-[#9E3A8C]" : "bg-[#EEE8FD] text-[#5B3FD0]")}>
                          {r.clientOnly ? <UserRound className="w-[22px] h-[22px]" /> : <Camera className="w-[22px] h-[22px]" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[16px] leading-tight font-extrabold text-[#17151F] truncate">{r.title}</span>
                          <span className="block text-[13px] text-[#6B6680] truncate">{r.client || "Client"}</span>
                        </span>
                        <ChevronRight className="w-[18px] h-[18px] text-[#A29DB3] flex-shrink-0 transition-transform group-hover:translate-x-0.5" />
                      </span>
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className={cn("h-7 px-2.5 rounded-full text-[12px] font-bold inline-flex items-center", r.clientOnly ? "bg-[#FBE9F4] text-[#9E3A8C]" : "bg-[#EEE8FD] text-[#5B3FD0]")}>{r.clientOnly ? "Client only" : "Program"}</span>
                        <span className="h-7 px-2.5 rounded-full bg-[#F5F3FA] text-[#4A4658] text-[12px] font-semibold inline-flex items-center gap-1"><Film className="w-3.5 h-3.5" />{plural(r.videos, "video")}</span>
                        {r.eventDate && <span className="h-7 px-2.5 rounded-full bg-[#F5F3FA] text-[#4A4658] text-[12px] font-semibold inline-flex items-center gap-1"><CalendarDays className="w-3.5 h-3.5" />{day(r.eventDate)}</span>}
                      </span>
                      <span className="mt-auto flex flex-col gap-1.5">
                        <span className="flex items-center justify-between gap-2 text-[12.5px]">
                          <span className="font-semibold text-[#4A4658]">{r.filled ? `Songs chosen for ${r.filled} of ${plural(r.videos, "video")}` : "No song chosen yet"}</span>
                          {r.songs > 0 && <span className="text-[#6B6680] tabular-nums">{plural(r.songs, "song")}</span>}
                        </span>
                        <span className="h-1.5 rounded-full bg-[#F1EFF6] overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={r.videos} aria-valuenow={r.filled} aria-label="Videos with songs">
                          <span className={cn("block h-full rounded-full transition-[width] duration-500", st.fill)} style={{ width: `${pct}%` }} />
                        </span>
                        <span className={cn("mt-1.5 self-start h-7 px-3 rounded-full text-[12.5px] font-bold inline-flex items-center", st.cls)}>{st.text}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
              {!list.length && <li className={cn("sm:col-span-2 2xl:col-span-3 bg-white rounded-[22px] p-6 text-center text-[14px] text-[#6B6680]", CARD_SHADOW)}>Nothing matches “{q.trim()}”.</li>}
            </ul>
          </>
        )}

      {pick === "program" && <ProgramPicker onClose={() => setPick("")} onPicked={id => router.push(`/music-selection/${id}`)} />}
      {pick === "client" && <NewClientMusic onClose={() => setPick("")} onCreated={id => router.push(`/music-selection/${id}`)} />}
    </div>
  );
}

/** Choose the program whose music to set up. One that has music already just opens. */
function ProgramPicker({ onClose, onPicked }: { onClose: () => void; onPicked: (id: string) => void }) {
  const [programs, setPrograms] = useState<Program[] | null>(null);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState("");
  useEffect(() => { apiFetch(`${API}/music/programs`).then(r => (r.ok ? r.json() : [])).then(l => setPrograms(Array.isArray(l) ? l : [])).catch(() => setPrograms([])); }, []);
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    const name = (p: Program) => [p.eventName, p.bookingNumber, p.client?.firstName, p.client?.lastName].filter(Boolean).join(" ").toLowerCase();
    return (programs ?? []).filter(p => !t || name(p).includes(t)).slice(0, 60);
  }, [programs, q]);
  async function choose(p: Program) {
    if (busy) return;
    if (p.music) { onPicked(p.id); return; }
    setBusy(p.id);
    const r = await apiFetch(`${API}/music/booking/${p.id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) }).catch(() => null);
    setBusy("");
    if (!r || !r.ok) { const d = r ? await r.json().catch(() => ({})) : {}; notify((Array.isArray(d.message) ? d.message[0] : d.message) || "Couldn't start it — try again", { error: true }); return; }
    onPicked(p.id);
  }
  return (
    <FormDrawer open onClose={onClose} icon={ListMusic} color="orchid" title="Music for a program" sub="Choose the program. Its videos come with it."
      footer={<button type="button" onClick={onClose} className="h-11 px-5 rounded-full bg-white text-[#4A4658] text-sm font-semibold ml-auto">Cancel</button>}>
      <div className="relative mb-3">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#A29DB3]" />
        <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Find a program or client" aria-label="Find a program" className={cn(inputCls, "bg-white w-full pl-10")} />
      </div>
      {programs === null ? <div className="space-y-2">{[0, 1, 2].map(i => <div key={i} className="sp-skel h-14 rounded-2xl" />)}</div> : (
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
          {!list.length && <li className="p-4 text-center text-[14px] text-[#6B6680]">{q.trim() ? "No program matches." : "You have no programs yet."}</li>}
        </ul>
      )}
    </FormDrawer>
  );
}
