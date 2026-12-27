"use client";

/**
 * AI Face Search — every face gallery of the studio. Guests scan a QR, take a selfie and get the photos they are in.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ChevronRight, Coins, Images, Loader2, Plus, ScanFace, Search, Settings } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { ClientPicker, saveNewClient } from "../programs/_components/program-drawer";
import { blankClientForm, type ClientFormData } from "@/components/client-form-fields";
import { cn } from "@/lib/utils";
import { notify } from "@/components/feedback";
import { CARD_SHADOW, EmptyState, Group, MainButton, PageHeader, RowsSkeleton, SearchField } from "@/components/ui/apple";
import { CouldNotLoad } from "@/components/ui/could-not-load";
import { FormDrawer, inputCls } from "@/components/ui/form-kit";
import { LIVE_PILL, LiveDot } from "@/components/face/live-badge";
import { useLiveNow } from "@/lib/live-now";
import { FACE_STATUS, day, errText, facePhotoUrl, num, type Credits, type FaceGallery } from "@/lib/face";

type List = { ready: boolean; off?: string | null; credits: Credits; /** Free credits wait for StuPanel's check of a new studio. */ creditsHeld?: boolean; galleries: FaceGallery[] };

export default function FaceSearchPage() {
  const router = useRouter();
  const [data, setData] = useState<List | null>(null);
  const [failed, setFailed] = useState(false);
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  const live = useLiveNow();

  const load = useCallback(async () => {
    const r = await apiFetch(`${API}/face-search`).catch(() => null);
    if (r?.ok) { setData(await r.json()); setFailed(false); } else setFailed(true);
  }, []);
  useEffect(() => { load(); }, [load]);

  const shown = useMemo(() => {
    const k = q.trim().toLowerCase();
    return (data?.galleries ?? []).filter(g => !k || `${g.title} ${g.program?.client ?? g.client?.name ?? ""} ${g.program?.number ?? ""}`.toLowerCase().includes(k));
  }, [data, q]);

  return (
    <div>
      <PageHeader icon={ScanFace} color="violet" title="AI Face Search" sub="Guests scan a QR, take a selfie and get the photos they are in">
        <SearchField className="flex-1 min-w-0 sm:w-52 sm:flex-none" value={q} onChange={setQ} placeholder="Search" />
        <Link href="/face-search/credits" className={cn("h-11 px-3.5 rounded-full bg-white text-[13px] font-semibold text-[#17151F] inline-flex items-center gap-1.5 flex-shrink-0", CARD_SHADOW)}>
          <Coins className="w-4 h-4 text-[#9A5B00]" /><span className="tabular-nums">{data ? num(data.credits.total) : "…"}</span><span className="hidden sm:inline text-[#6B6680] font-medium">credits</span>
        </Link>
        <Link href="/face-search/settings" aria-label="Settings for all galleries" title="Settings for all galleries" className={cn("h-11 min-w-11 px-3.5 rounded-full bg-white text-[13px] font-semibold text-[#17151F] inline-flex items-center justify-center gap-1.5 flex-shrink-0", CARD_SHADOW)}><Settings className="w-4 h-4" /><span className="hidden sm:inline">Settings</span></Link>
        <MainButton icon={Plus} onClick={() => setCreating(true)}>New</MainButton>
      </PageHeader>

      {data?.off && (
        <div role="status" className="mb-4 rounded-[18px] bg-[#FDECEF] p-4 text-[14px] text-[#7A1F33]">{data.off}</div>
      )}
      {data?.creditsHeld && (
        <div role="status" className="mb-5 rounded-[18px] bg-[#FFF3E0] p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-[#8A5200] flex-shrink-0 mt-0.5" />
          <p className="flex-1 text-[14px] text-[#6B4100]"><b>Your free credits are being checked.</b> StuPanel looks at some new studios before giving them. You can use everything else now, or buy credits. Questions? <Link href="/support" className="font-semibold underline underline-offset-2">Write to Support</Link>.</p>
        </div>
      )}
      {data && !data.ready && (
        <div className="mb-5 rounded-[18px] bg-[#FFF3E0] p-4 flex items-center gap-3">
          <AlertCircle className="w-5 h-5 text-[#8A5200] flex-shrink-0" />
          <p className="flex-1 text-[14px] text-[#6B4100]"><b>Face search is being set up.</b> You can make a gallery now; photos are read once setup is finished.</p>
        </div>
      )}

      {data === null ? (
        failed ? <CouldNotLoad what="your galleries" onRetry={() => { setFailed(false); void load(); }} /> : <RowsSkeleton n={4} />
      ) : data.galleries.length === 0 ? (
        <EmptyState icon={ScanFace} title="No face galleries yet"
          text="Make one for a program, add its photos from Google Drive, and put the QR on the tables. Each guest gets only the photos they are in."
          action={<MainButton icon={Plus} onClick={() => setCreating(true)}>New face gallery</MainButton>} />
      ) : shown.length === 0 ? (
        <p className="text-center text-sm text-[#6B6680] py-12">Nothing here.</p>
      ) : (
        <Group>{shown.map(g => <Row key={g.id} g={g} live={live.has(g.id)} />)}</Group>
      )}

      {creating && <NewGallery onClose={() => setCreating(false)} onCreated={id => router.push(`/face-search/${id}`)} />}
    </div>
  );
}

function Row({ g, live }: { g: FaceGallery; live: boolean }) {
  const st = FACE_STATUS[g.status];
  const c = g.counts;
  const photos = c.photos ? `${num(c.ready)}${c.ready !== c.photos ? ` / ${num(c.photos)}` : ""} photos` : "No photos yet";
  return (
    <Link href={`/face-search/${g.id}`} className="flex items-center gap-3 px-4 sm:px-5 py-3 min-h-[76px] hover:bg-[#F7F5FB] transition-colors focus:outline-none focus-visible:bg-[#F7F5FB]">
      <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-[12px] overflow-hidden bg-[#F5F3FA] flex-shrink-0 flex items-center justify-center text-[#A29DB3]">
        {g.cover
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={facePhotoUrl(g.cover, 160)} alt="" loading="lazy" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
          : c.waiting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Images className="w-5 h-5" />}
      </div>
      <div className="flex-1 min-w-0">
        <p className="flex items-center gap-2 min-w-0"><span className="text-sm font-semibold text-[#17151F] truncate">{g.title}</span>{live && <span className={LIVE_PILL}><LiveDot />Live now</span>}</p>
        <p className="text-xs text-[#6B6680] truncate mt-0.5">{(g.program ? [g.program.client, g.program.number, photos] : [g.client?.name, "Client only", photos]).filter(Boolean).join(" · ")}</p>
        <p className="text-xs text-[#6B6680] truncate mt-0.5 md:hidden">{num(c.guests)} guest{c.guests === 1 ? "" : "s"} · {num(c.found)} found their photos</p>
      </div>
      <div className="hidden md:flex flex-col items-end w-36 flex-shrink-0 text-[12.5px]">
        <span className="font-bold text-[#17151F] tabular-nums">{num(c.guests)} guest{c.guests === 1 ? "" : "s"}</span>
        <span className="text-[#6B6680] tabular-nums">{num(c.found)} found their photos</span>
      </div>
      <span className={cn("hidden md:inline-flex px-2.5 py-1 rounded-full text-xs font-bold whitespace-nowrap", st.badge)}>{st.label}</span>
      <span className={cn("md:hidden w-2.5 h-2.5 rounded-full flex-shrink-0", st.dot)} title={st.label} />
      <ChevronRight className="w-4 h-4 text-[#C9C2DA] flex-shrink-0 hidden sm:block" />
    </Link>
  );
}

type Program = { id: string; bookingNumber: string; eventName: string | null; eventDate: string | null; status: string; client?: { firstName: string; lastName: string | null } | null };

function NewGallery({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const [q, setQ] = useState("");
  const [programs, setPrograms] = useState<Program[] | null>(null);
  const [program, setProgram] = useState<Program | null>(null);
  // "program" = from a program; "client" = just a client, no program (Faisal 6-DEC-2026)
  const [from, setFrom] = useState<"program" | "client">("program");
  const [picked, setPicked] = useState<{ id: string; firstName: string; lastName: string | null } | null>(null);
  const [clientMode, setClientMode] = useState<"search" | "new">("search");
  const [newClient, setNewClient] = useState<ClientFormData>(blankClientForm);
  const [title, setTitle] = useState("");
  const [saving, setSaving] = useState(false);
  const seq = useRef(0);
  /** The programs could not be read; `again` goes up with Try again. */
  const [lost, setLost] = useState(false);
  const [again, setAgain] = useState(0);

  useEffect(() => {
    const n = ++seq.current;
    const id = setTimeout(async () => {
      const p = new URLSearchParams({ limit: "20" });
      if (q.trim()) p.set("search", q.trim());
      const r = await apiFetch(`${API}/bookings?${p}`).catch(() => null);
      const d = r?.ok ? await r.json() : { data: [] };
      if (n !== seq.current) return;
      setLost(!r?.ok);
      setPrograms((d.data ?? []).filter((b: Program) => !["cancelled", "refunded"].includes(b.status)));
    }, q ? 250 : 0);
    return () => clearTimeout(id);
  }, [q, again]);

  const client = (b: Program) => (b.client ? `${b.client.firstName} ${b.client.lastName ?? ""}`.trim() : "");

  const typedNew = from === "client" && !picked && clientMode === "new";
  const ready = from === "program" ? !!program : !!picked || (typedNew && !!newClient.firstName.trim() && !!newClient.phone.trim());

  async function save() {
    if (!ready || saving) return;
    setSaving(true);
    // A new client is saved first, then the gallery is made for them
    let clientId = picked?.id;
    if (from === "client" && !clientId) {
      const made = await saveNewClient(newClient);
      if ("error" in made) { setSaving(false); return notify(made.error, { error: true }); }
      clientId = made.id;
    }
    const who = from === "program" ? { bookingId: program!.id } : { clientId };
    const r = await apiFetch(`${API}/face-search`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...who, ...(title.trim() ? { title: title.trim() } : {}) }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setSaving(false);
    if (!r?.ok) return notify(errText(d, "Could not make the gallery. Please try again."), { error: true });
    onCreated(d.id);
  }

  return (
    <FormDrawer open onClose={onClose} icon={ScanFace} color="violet" title="New face gallery" sub={from === "program" ? "Pick the program the photos belong to" : "Just a client — no program, nothing to do with money or shifts"}
      footer={<>
        <button type="button" onClick={onClose} className="h-12 px-5 rounded-full bg-[#F5F3FA] text-[15px] font-semibold text-[#17151F]">Cancel</button>
        <button type="button" onClick={save} disabled={!ready || saving}
          className="flex-1 h-12 rounded-full bg-[#7D5CEF] text-white text-[15px] font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-2">
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}{ready ? "Make the gallery" : from === "program" ? "Choose the program" : typedNew ? "Write the name and phone" : "Choose the client"}
        </button>
      </>}>
      <div className="grid grid-cols-2 gap-1 p-1 mb-3 rounded-full bg-white shadow-[0_1px_2px_rgba(22,18,40,.06)]" role="radiogroup" aria-label="Whose photos">
        {([["program", "From a program"], ["client", "Client only"]] as const).map(([v, l]) => (
          <button key={v} type="button" role="radio" aria-checked={from === v} onClick={() => setFrom(v)}
            className={cn("h-10 rounded-full text-[13.5px] font-semibold transition-all duration-200", from === v ? "bg-[#7D5CEF] text-white shadow-[0_6px_14px_-8px_rgba(125,92,239,.9)]" : "text-[#6B6680] hover:text-[#17151F]")}>{l}</button>
        ))}
      </div>
      {from === "client" ? (
        <div className="mb-4 animate-in fade-in duration-200">
          <ClientPicker client={picked as never} onPick={c => setPicked(c as typeof picked)}
            mode={clientMode} setMode={setClientMode} newClient={newClient} setNewClient={setNewClient} />
        </div>
      ) : <div className={cn("bg-white rounded-[20px] p-3.5 mb-4", CARD_SHADOW)}>
        <div className="relative mb-2">
          <Search className="w-4 h-4 text-[#A29DB3] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search programs" aria-label="Search programs" className={cn(inputCls, "pl-10")} />
        </div>
        <div className="max-h-[46vh] overflow-y-auto -mx-1">
          {programs === null ? <p className="p-4 text-sm text-[#6B6680]">Loading…</p>
            : lost ? <p role="alert" className="p-4 text-sm text-[#A82743]">Could not load your programs. <button type="button" onClick={() => { setPrograms(null); setAgain(n => n + 1); }} className="font-semibold underline">Try again</button></p>
            : programs.length === 0 ? <p className="p-4 text-sm text-[#6B6680]">No program found.</p>
            : programs.map(b => {
              const on = program?.id === b.id;
              return (
                <button key={b.id} type="button" onClick={() => setProgram(b)} aria-pressed={on}
                  className={cn("w-full text-left px-3 py-2.5 rounded-[12px] flex items-center gap-3 min-h-[52px] transition-colors", on ? "bg-[#EEE8FD]" : "hover:bg-[#F5F3FA]")}>
                  <span className={cn("w-5 h-5 rounded-full border-2 flex-shrink-0", on ? "border-[#7D5CEF] bg-[#7D5CEF] shadow-[inset_0_0_0_3px_#fff]" : "border-[#D6D2E0]")} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-semibold text-[#17151F] truncate">{b.eventName || client(b) || b.bookingNumber}</span>
                    <span className="block text-xs text-[#6B6680] truncate">{[client(b), b.bookingNumber, day(b.eventDate)].filter(Boolean).join(" · ")}</span>
                  </span>
                </button>
              );
            })}
        </div>
      </div>}
      <label className="block px-1 mb-1.5 text-[13px] font-bold text-[#4A4658]" htmlFor="fs-title">Name guests see (optional)</label>
      <input id="fs-title" value={title} onChange={e => setTitle(e.target.value)} maxLength={150} placeholder={from === "client" && picked ? `${picked.firstName}'s photos` : program?.eventName || "Wedding photos"} className={cn(inputCls, "bg-white")} />
    </FormDrawer>
  );
}
