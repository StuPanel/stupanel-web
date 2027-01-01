"use client";

/**
 * Music for a client without a program (Faisal 6-DEC-2026: "client → program → project is too much hassle").
 * The studio picks (or adds) the client and names the parts with quick chips — there is no program video list
 * to take them from. Nothing here touches money, shifts or crew.
 */
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { Check, ChevronRight, Loader2, Music2, Plus, UserRound } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { notify } from "@/components/feedback";
import { FormDrawer, inputCls } from "@/components/ui/form-kit";
import { NotLoaded } from "@/components/ui/section-state";
import { isRec, listOf, useSection } from "@/lib/use-section";
import { CARD_SHADOW } from "@/components/ui/apple";
import { ClientPicker, saveNewClient } from "@/app/(app)/programs/_components/program-drawer";
import { blankClientForm, type ClientFormData } from "@/components/client-form-fields";

export type ClientOnlyMusicRow = {
  id: string; title: string | null; status: string; submittedAt: string | null; reopenRequestedAt: string | null; createdAt: string;
  client: { id: string; name: string } | null;
};

/** Parts a studio usually needs — one tap adds one (it can still write its own). */
/** The ready video names Faisal chose (7-DEC-2026). None is ticked by itself. */
const QUICK = ["Holud Trailer", "Holud Full film", "Wedding Trailer", "Wedding Full film", "Reception Trailer", "Reception Full film", "Engagement Full film", "Pre-wedding", "Post-wedding"];

const STATE: Record<string, { label: string; cls: string }> = {
  open: { label: "Choosing", cls: "bg-[#EEE8FD] text-[#5B3FD0]" },
  submitted: { label: "Sent", cls: "bg-[#E2F4EA] text-[#1F8A5B]" },
  off: { label: "Off", cls: "bg-[#F5F3FA] text-[#6B6680]" },
};

/**
 * The Music page's button "Music for a client" (Faisal 6-DEC-2026: not a card on top of the library) — it opens a
 * panel with the client-only selections and "New".
 */
const readRows = listOf<ClientOnlyMusicRow>(x => isRec(x) && typeof x.id === "string");
export function ClientOnlyMusic() {
  const router = useRouter();
  const [gen, setGen] = useState(0);
  const got = useSection(`${API}/music/client-only`, readRows, gen), rows = got.data;
  const [panel, setPanel] = useState(false);
  const [creating, setCreating] = useState(false);
  const waiting = (rows ?? []).filter(m => m.reopenRequestedAt || m.status === "submitted").length;

  return (
    <>
      <button type="button" onClick={() => { setPanel(true); setGen(n => n + 1); }}
        className="h-11 px-4 rounded-full bg-white text-[#17151F] text-sm font-semibold inline-flex items-center gap-2 shadow-[0_1px_2px_rgba(22,18,40,.08)] hover:bg-[#F7F5FB] transition-colors">
        <UserRound className="w-4 h-4 text-[#9E3A8C]" />Music for a client
        {(rows?.length ?? 0) > 0 && <span className={cn("h-5 min-w-5 px-1.5 rounded-full text-[12px] font-bold inline-flex items-center justify-center", waiting ? "bg-[#9E3A8C] text-white" : "bg-[#F5F3FA] text-[#6B6680]")}>{rows!.length}</span>}
      </button>

      {/* On the page itself: the Music Library around this button makes a "fixed" drawer sit inside its box */}
      {panel && !creating && createPortal(
        <FormDrawer open onClose={() => setPanel(false)} icon={Music2} color="orchid" title="Music for a client" sub="No program needed — the client chooses songs in their portal"
          footer={<button type="button" onClick={() => setCreating(true)} className="flex-1 h-12 rounded-full bg-[#7D5CEF] text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2"><Plus className="w-4 h-4" />New music for a client</button>}>
          {got.state === "error" ? <NotLoaded what="The music of your clients did not load." onRetry={got.retry} /> : rows === null ? <div className="space-y-2">{[0, 1, 2].map(i => <div key={i} className="sp-skel h-16 rounded-[16px]" />)}</div>
            : rows.length === 0 ? (
              <div className={cn("bg-white rounded-[20px] p-6 text-center", CARD_SHADOW)}>
                <span className="w-12 h-12 mx-auto rounded-[14px] bg-[#F7E6F3] flex items-center justify-center"><Music2 className="w-5 h-5 text-[#9E3A8C]" /></span>
                <p className="mt-3 text-[15px] font-bold text-[#17151F]">None yet</p>
                <p className="mt-1 text-[13px] text-[#6B6680]">Pick a client, name the parts (Highlight, Holud…), and they choose songs in their portal.</p>
              </div>
            ) : (
              <div className={cn("bg-white rounded-[20px] px-2 py-1 divide-y divide-[#EEEBF4]", CARD_SHADOW)}>
                {rows.map(m => {
                  const st = m.reopenRequestedAt ? { label: "Wants a change", cls: "bg-[#FFF3DC] text-[#8A5A00]" } : STATE[m.status] ?? STATE.open;
                  return (
                    <Link key={m.id} href={`/music-selection/${m.id}`} onClick={() => setPanel(false)} className="flex items-center gap-3 py-3 px-2 rounded-[14px] hover:bg-[#F7F5FB] transition-colors">
                      <span className="w-9 h-9 rounded-full bg-[#F7E6F3] text-[#9E3A8C] text-[14px] font-bold flex items-center justify-center flex-shrink-0">{(m.client?.name ?? "C").trim()[0]?.toUpperCase()}</span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-[14px] font-semibold text-[#17151F] truncate">{m.title || "Music"}</span>
                        <span className="block text-[12.5px] text-[#6B6680] truncate">{m.client?.name ?? "Client"}</span>
                      </span>
                      <span className={cn("h-6 px-2.5 rounded-full text-[12px] font-bold inline-flex items-center flex-shrink-0", st.cls)}>{st.label}</span>
                      <ChevronRight className="w-4 h-4 text-[#B5B0C4] flex-shrink-0" />
                    </Link>
                  );
                })}
              </div>
            )}
        </FormDrawer>, document.body)}

      {creating && createPortal(<NewClientMusic onClose={() => setCreating(false)} onCreated={id => router.push(`/music-selection/${id}`)} />, document.body)}
    </>
  );
}

export function NewClientMusic({ onClose, onCreated, initialClient = null }: { onClose: () => void; onCreated: (id: string) => void;
  /** Starts with this client chosen (opened from the client's "Start music selection"). */
  initialClient?: { id: string; firstName: string; lastName: string | null; phone?: string | null } | null }) {
  const [client, setClient] = useState<{ id: string; firstName: string; lastName: string | null; phone?: string | null } | null>(initialClient);
  const [mode, setMode] = useState<"search" | "new">("search");
  const [newClient, setNewClient] = useState<ClientFormData>(blankClientForm);
  const [parts, setParts] = useState<string[]>([]);
  const [own, setOwn] = useState("");
  const [title, setTitle] = useState("");
  const [saving, setSaving] = useState(false);

  const typedNew = !client && mode === "new";
  const whoOk = !!client || (typedNew && !!newClient.firstName.trim() && !!newClient.phone.trim());
  const missing = !whoOk ? (typedNew ? "Write the new client's name and phone" : "Choose the client") : !parts.length ? "Add at least one part" : "";
  const has = (l: string) => parts.some(p => p.toLowerCase() === l.toLowerCase());
  const toggle = (l: string) => setParts(list => (has(l) ? list.filter(p => p.toLowerCase() !== l.toLowerCase()) : [...list, l]));
  function addOwn() {
    const l = own.trim().slice(0, 60);
    if (!l) return;
    if (!has(l)) setParts(list => [...list, l]);
    setOwn("");
  }

  async function create() {
    if (missing || saving) return;
    setSaving(true);
    try {
      let clientId = client?.id;
      if (!clientId) {
        const made = await saveNewClient(newClient);
        if ("error" in made) { notify(made.error, { error: true }); return; }
        clientId = made.id;
        // The client is saved now: trying again must not add them a second time.
        setClient({ id: made.id, firstName: newClient.firstName.trim(), lastName: newClient.lastName.trim() || null, phone: newClient.phone.trim() });
      }
      const r = await apiFetch(`${API}/music/client`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ clientId, parts, ...(title.trim() ? { title: title.trim() } : {}) }) }).catch(() => null);
      const d = r ? await r.json().catch(() => ({})) : {};
      if (!r?.ok) { notify((Array.isArray(d.message) ? d.message[0] : d.message) || (r ? "Couldn't make it. Try again." : "No internet, so the music was not made. Try again."), { error: true }); return; }
      notify("Made — the client can choose songs in their portal");
      onCreated(d.id);
    } finally { setSaving(false); }
  }

  return (
    <FormDrawer open onClose={onClose} icon={Music2} color="orchid" title="Music for a client" sub="No program — nothing to do with money or shifts"
      footer={<>
        <p className={cn("flex-1 self-center text-[13px]", missing ? "text-[#6B6680]" : "text-[#1F8A5B] font-semibold")}>{missing || `${parts.length} part${parts.length === 1 ? "" : "s"} — ready`}</p>
        <button type="button" onClick={create} disabled={!!missing || saving} className="h-11 px-5 rounded-full bg-[#7D5CEF] text-white text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-45">
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}Create
        </button>
      </>}>
      <h3 className="px-1 mb-2 text-[13px] font-bold text-[#4A4658]">Who is it for?</h3>
      <div className="mb-5">
        <ClientPicker client={client as never} onPick={c => setClient(c as typeof client)} mode={mode} setMode={setMode} newClient={newClient} setNewClient={setNewClient} />
      </div>

      <h3 className="px-1 mb-1 text-[13px] font-bold text-[#4A4658]">Which parts need music?</h3>
      <p className="px-1 mb-2 text-[12.5px] text-[#6B6680]">Tap to add or take out. The client chooses songs for each part.</p>
      <div className={cn("bg-white rounded-[20px] p-3.5 mb-5", CARD_SHADOW)}>
        <div className="flex flex-wrap gap-2">
          {[...QUICK, ...parts.filter(p => !QUICK.some(q => q.toLowerCase() === p.toLowerCase()))].map(l => {
            const on = has(l);
            return (
              <button key={l} type="button" onClick={() => toggle(l)} aria-pressed={on}
                className={cn("h-9 px-3.5 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5 transition-all duration-150 active:scale-[.97]",
                  on ? "bg-[#9E3A8C] text-white" : "bg-[#F5F3FA] text-[#4A4658] hover:bg-[#EEEBF4]")}>
                {/* Same width ticked or not, so the chips never move under the finger (Faisal 9-DEC-2026 audit). */}
                {on ? <Check className="w-3.5 h-3.5" strokeWidth={3} aria-hidden /> : <Plus className="w-3.5 h-3.5 opacity-60" aria-hidden />}{l}
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex gap-2">
          <input value={own} onChange={e => setOwn(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); addOwn(); } }}
            maxLength={60} placeholder="Your own, e.g. Holud Entry" aria-label="Add your own part" className={cn(inputCls, "flex-1")} />
          <button type="button" onClick={addOwn} disabled={!own.trim()} className="h-11 px-4 rounded-full bg-[#F5F3FA] text-[#5B3FD0] text-[13px] font-semibold disabled:opacity-45">Add</button>
        </div>
      </div>

      <label className="block px-1 mb-1.5 text-[13px] font-bold text-[#4A4658]" htmlFor="cm-title">Name (optional)</label>
      <input id="cm-title" value={title} onChange={e => setTitle(e.target.value)} maxLength={150} placeholder={client ? `${client.firstName}'s music` : "e.g. Birthday music"} className={cn(inputCls, "bg-white")} />
    </FormDrawer>
  );
}
