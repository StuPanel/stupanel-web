"use client";

import { Hint } from "@/components/ui/hint";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarCheck2, CalendarPlus, CalendarX2, Camera, Check, ExternalLink, FileText, Globe, Loader2, Mail, MessageCircle, NotebookPen,
  Phone, PhoneCall, Plus, Target, Trash2, UserPlus, UserRound, Users, X, XCircle,
  BellRing,
  Wallet, Trophy,
} from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { askConfirm, notify } from "@/components/feedback";
import { CARD_SHADOW } from "@/components/ui/apple";
import { Field, FormDrawer, FormGroup, PillPicker, inputCls } from "@/components/ui/form-kit";
import { RecordHistory } from "@/components/activity/record-history";
import { CLIENT_SOURCES } from "@/components/client-form-fields";
import { waLink } from "@/lib/portal-session";
import {
  LOST_REASONS, STAGES, ago, followUpChoices, recentlyLogged, followUpInfo, longDay, lostLabel, money, stageOf, todayStr,
  type Lead, type LeadStage,
} from "./lead-kit";
import { currencySymbol, fmtMoney } from "@/lib/format";
import { jumpToField } from "@/lib/jump-to-field";

type Form = {
  name: string; phone: string; email: string; eventType: string; eventDates: string[]; venue: string;
  budget: string; source: string; referredBy: string; notes: string; followUpAt: string | null; stage: LeadStage;
};
const blank: Form = {
  name: "", phone: "", email: "", eventType: "", eventDates: [], venue: "", budget: "", source: "",
  referredBy: "", notes: "", followUpAt: null, stage: "new",
};
const fromLead = (l: Lead): Form => ({
  name: l.name, phone: l.phone ?? "", email: l.email ?? "", eventType: l.eventType ?? "",
  eventDates: Array.isArray(l.eventDates) ? l.eventDates : [], venue: l.venue ?? "",
  budget: l.budget != null && money(l.budget) ? String(money(l.budget)) : "", source: l.source ?? "",
  referredBy: l.referredBy ?? "", notes: l.notes ?? "", followUpAt: l.followUpAt, stage: l.stage,
});

const sourceLabel = (v: string) => CLIENT_SOURCES.find(c => c.value === v)?.label ?? v;
const localDay = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const sameDay = (a: string | null, b: string | null) => !!a && !!b && localDay(a) === localDay(b);
const stepBtn = "h-9 px-3.5 rounded-full bg-[#7D5CEF] hover:bg-[#6143CF] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 flex-shrink-0 disabled:opacity-60";
const stepLink = "h-9 px-3.5 rounded-full bg-[#F5F3FA] hover:bg-[#EEEBF4] text-[13px] font-semibold text-[#4A4658] inline-flex items-center gap-1.5 flex-shrink-0";

/** One step of the lead's journey: a tick when done, the thing to do when not. */
/** The quote's state in the words the Quotes page uses ("Booked", not "converted"). */
const QUOTE_WORD: Record<string, string> = { draft: "Draft", sent: "Sent", viewed: "Seen", accepted: "Accepted", converted: "Booked", rejected: "Declined", expired: "Expired" };

function Step({ done, icon: Icon, title, sub, action, last }: {
  done: boolean; icon: React.ElementType; title: string; sub: React.ReactNode; action?: React.ReactNode; last: boolean;
}) {
  return (
    <li className="relative flex items-center gap-3 py-2.5">
      {!last && <span aria-hidden className={cn("absolute left-[17px] top-[46px] bottom-[-10px] w-0.5 rounded-full", done ? "bg-[#1F8A5B]/40" : "bg-[#EEEBF4]")} />}
      <span className={cn("relative w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0", done ? "bg-[#1F8A5B] text-white" : "bg-[#F1EEF8] text-[#6B6680]")}>
        {done ? <Check className="w-4 h-4" /> : <Icon className="w-4 h-4" />}
      </span>
      <div className="flex-1 min-w-0">
        {/* Wraps instead of cutting off ("Not booked y…" on a phone, Leads audit 10-DEC-2026) */}
        <p className="text-[14px] font-bold text-[#17151F] leading-snug break-words">{title}<span className="sr-only">{done ? " — done" : " — not yet"}</span></p>
        <p className="text-[12.5px] text-[#4A4658] leading-snug break-words">{sub}</p>
      </div>
      {action}
    </li>
  );
}

const BOOKING_WORD: Record<string, string> = {
  inquiry: "Inquiry", quote_sent: "Quote sent", confirmed: "Confirmed", in_progress: "Shooting", editing: "Editing",
  ready_for_delivery: "Ready", delivered: "Delivered", completed: "Completed", cancelled: "Cancelled", refunded: "Refunded",
};
/** "Completed · fully paid" / "Confirmed · ৳10,500 of ৳35,000 paid" (it only said "Program booked" before). */
function bookingLine(b: { grandTotal: string; paidAmount?: string; status?: string }) {
  const total = Number(b.grandTotal) || 0;
  const paid = Number(b.paidAmount ?? 0) || 0;
  const word = (b.status && BOOKING_WORD[b.status]) || "Program booked";
  if (b.status === "cancelled" || b.status === "refunded") return `${word} · ${fmtMoney(total)}`;
  return `${word} · ${paid >= total - 0.009 && total > 0 ? "fully paid" : `${fmtMoney(paid)} of ${fmtMoney(total)} paid`}`;
}

type DayCheck = { date: string; programs: { id: string; name: string; number?: string; sameClient?: boolean }[]; leads?: { id: string; name: string }[]; busyMembers: number; freeMembers: number };

const ACT_ICON: Record<string, React.ElementType> = {
  call: PhoneCall, whatsapp: MessageCircle, email: Mail, meeting: Users, note: NotebookPen,
  stage: Target, quote: FileText, booked: Camera, client: Check, created: Plus, payment: Wallet, done: Trophy,
};

/** Is the studio free on these dates? Shown while adding the lead, before you promise anything. */
function DateCheck({ dates, notId, who, onSame }: { dates: string[]; notId?: string; who?: string; onSame?: (p: { id: string; number?: string; name: string } | null) => void }) {
  const key = dates.filter(Boolean).sort().join(",");
  const [data, setData] = useState<{ team: number; dates: DayCheck[] } | null>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!key) { setData(null); return; }
    let alive = true;
    setLoading(true);
    const t = setTimeout(() => {
      apiFetch(`${API}/leads/availability?dates=${encodeURIComponent(key)}${notId ? `&not=${notId}` : ""}`)
        .then(r => (r.ok ? r.json() : null)).then(d => {
          if (!alive) return;
          setData(d);
          onSame?.((d?.dates as DayCheck[] | undefined)?.flatMap(x => x.programs).find(p => p.sameClient) ?? null);
        })
        .catch(() => {}).finally(() => alive && setLoading(false));
    }, 350);
    return () => { alive = false; clearTimeout(t); };
  }, [key, notId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!key) return null;
  return (
    <div className="px-4 py-3 space-y-2">
      {loading && !data && <p className="text-xs text-[#6B6680] inline-flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" />Checking your calendar…</p>}
      {data?.dates.map(d => {
        const free = d.programs.length === 0;
        return (
          <div key={d.date} className={cn("flex items-start gap-2.5 rounded-[12px] px-3 py-2.5", free ? "bg-[#E2F4EA]" : "bg-[#FCF0DE]")}>
            {free ? <CalendarCheck2 className="w-4 h-4 mt-0.5 text-[#1F8A5B] flex-shrink-0" /> : <CalendarX2 className="w-4 h-4 mt-0.5 text-[#B4690E] flex-shrink-0" />}
            <div className="min-w-0 text-[13px] leading-snug">
              <p className="font-semibold text-[#17151F]">{longDay(d.date)} — {free ? "you're free" : `${d.programs.length} program${d.programs.length > 1 ? "s" : ""} already`}</p>
              <p className="text-[#4A4658]">
                {!free && <>{d.programs.slice(0, 2).map(p => p.name).join(", ")}{d.programs.length > 2 ? ` +${d.programs.length - 2}` : ""} · </>}
                {data.team ? `${d.freeMembers} of ${data.team} team free` : "No team added yet"}
              </p>
              {d.programs.filter(p => p.sameClient).map(p => (
                <p key={p.id} className="text-[#9C2340] font-semibold">
                  {who || "This client"} already has <a href={`/programs?view=${p.id}`} className="underline">{p.number || p.name}</a> on this day — maybe the same booking.
                </p>
              ))}
              {!!d.leads?.length && <p className="text-[#7A4A0B] font-semibold">{d.leads.length === 1 ? `${d.leads[0].name} also asked for this day` : `${d.leads.length} other leads also asked for this day`}</p>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function LeadDrawer({ open, lead, workTypes, onClose, onSaved }: {
  open: boolean; lead: Lead | null; workTypes: string[];
  onClose: () => void; onSaved: (l?: Lead) => void;
}) {
  const router = useRouter();
  const isNew = !lead;
  const [f, setF] = useState<Form>(blank);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState<"" | "quote" | "program" | "log" | "lost" | "client" | "follow">("");
  /** The same client already has a program on these days (from the date check). */
  const [same, setSame] = useState<{ id: string; number?: string; name: string } | null>(null);
  const [error, setError] = useState("");
  /** Same phone/email is already an open lead — open it, or add anyway. */
  const [dup, setDup] = useState<{ id: string; name: string; stage: string } | null>(null);
  const [logKind, setLogKind] = useState<"call" | "whatsapp" | "meeting" | "note">("call");
  const [logText, setLogText] = useState("");
  const [lostOpen, setLostOpen] = useState(false);
  const [current, setCurrent] = useState<Lead | null>(lead);

  useEffect(() => {
    if (!open) return;
    setCurrent(lead);
    setF(lead ? fromLead(lead) : { ...blank, followUpAt: followUpChoices()[1].value });
    setError(""); setDup(null); setLogText(""); setLogKind("call"); setLostOpen(false);
  }, [open, lead]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF(p => ({ ...p, [k]: v }));
  const choices = useMemo(() => followUpChoices(), []);
  // `current` catches up one render after a new lead is opened — use the prop until then.
  const l = current && current.id === lead?.id ? current : lead;

  function body() {
    const dates = [...new Set(f.eventDates.filter(Boolean))].sort();
    return {
      name: f.name.trim(), phone: f.phone.trim(), email: f.email.trim(), eventType: f.eventType.trim(),
      eventDates: dates, venue: f.venue.trim(), budget: f.budget.trim() ? Number(f.budget) : null,
      source: f.source, referredBy: f.source === "referral" ? f.referredBy.trim() : "", notes: f.notes.trim(),
      ...(isNew ? { followUpAt: f.followUpAt, stage: f.stage } : {}),
    };
  }

  async function save(close = true, allowDuplicate = false): Promise<Lead | null> {
    if (!f.name.trim()) { setError("Please write the name."); jumpToField("name"); return null; }
    // The same phone rule as for clients: a real number has at least 7 digits.
    if (f.phone.trim() && (f.phone.match(/\d/g) ?? []).length < 7) { setError("Write the full phone number (at least 7 digits)."); jumpToField("phone"); return null; }
    if (f.budget.trim() && isNaN(Number(f.budget))) { setError("Budget should be a number."); jumpToField("budget"); return null; }
    setSaving(true); setError(""); setDup(null);
    try {
      const r = await apiFetch(isNew ? `${API}/leads` : `${API}/leads/${l!.id}`, {
        method: isNew ? "POST" : "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body(), ...(isNew && allowDuplicate ? { allowDuplicate: true } : {}) }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.status === 409 && d?.code === "LEAD_EXISTS" && d.lead) { setDup(d.lead); return null; }
      if (!r.ok) { setError(Array.isArray(d.message) ? d.message[0] : d.message || "Couldn't save."); return null; }
      notify(isNew ? "Lead added" : "Saved");
      onSaved(d);
      if (close) onClose();
      return d as Lead;
    } catch { setError("Something went wrong. Please try again."); return null; }
    finally { setSaving(false); }
  }

  async function setStage(stage: LeadStage, lostReason?: string) {
    if (!l || stage === l.stage) return;
    if (stage === "lost" && !lostReason) { setLostOpen(true); return; }
    setBusy(stage === "lost" ? "lost" : "");
    const r = await apiFetch(`${API}/leads/${l.id}/move`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stage, position: 0, ...(lostReason ? { lostReason } : {}) }),
    }).catch(() => null);
    setBusy("");
    const d = await r?.json().catch(() => ({}));
    if (!r?.ok) { notify((typeof d?.message === "string" && d.message) || "Couldn't move it", { error: true }); return; }
    setCurrent({ ...l, ...d }); setF(p => ({ ...p, stage: d.stage, followUpAt: d.followUpAt })); setLostOpen(false);
    notify(`Moved to ${stageOf(stage).label}`);
    onSaved(d);
  }

  async function logIt() {
    if (!l) return;
    if (logKind === "note" && !logText.trim()) { notify("Write the note first", { error: true }); return; }
    setBusy("log");
    const r = await apiFetch(`${API}/leads/${l.id}/activity`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: logKind, text: logText.trim() || undefined }),
    }).catch(() => null);
    setBusy("");
    if (!r?.ok) { notify("Couldn't save", { error: true }); return; }
    const d = await r.json();
    setCurrent({ ...l, ...d }); setF(p => ({ ...p, stage: d.stage, followUpAt: d.followUpAt }));
    setLogText("");
    notify("Saved to the timeline");
    onSaved(d);
  }

  /** Tapping Call / WhatsApp / Email is the contact: it goes on the timeline and a New lead becomes Contacted. */
  async function touch(kind: "call" | "whatsapp" | "email") {
    if (!l || l.stage === "booked" || l.stage === "lost" || recentlyLogged(l, kind)) return;
    const r = await apiFetch(`${API}/leads/${l.id}/activity`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind }),
    }).catch(() => null);
    if (!r?.ok) return;
    const d = await r.json();
    setCurrent({ ...l, ...d }); setF(p => ({ ...p, stage: d.stage }));
    if (d.stage !== l.stage) notify(`Moved to ${stageOf(d.stage).label}`);
    onSaved({ ...l, ...d });
  }

  /** Change only the follow-up date: nothing is logged and the stage stays. */
  async function setFollow(at: string | null) {
    if (!l) return;
    setBusy("follow");
    const r = await apiFetch(`${API}/leads/${l.id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ followUpAt: at }),
    }).catch(() => null);
    setBusy("");
    if (!r?.ok) { notify("Couldn't save", { error: true }); return; }
    const d = await r.json();
    const next = { ...l, followUpAt: d.followUpAt };
    setCurrent(next); setF(p => ({ ...p, followUpAt: d.followUpAt }));
    notify(at ? "Follow-up set" : "Follow-up removed");
    onSaved(next);
  }

  /** Make (or find) the client, then open the quote / program form for them. */
  async function goTo(kind: "quote" | "program") {
    if (!l) return;
    if (f.name !== l.name || f.phone !== (l.phone ?? "") || f.email !== (l.email ?? "")) {
      if (!(await save(false))) return;
    }
    setBusy(kind);
    const r = await apiFetch(`${API}/leads/${l.id}/convert`, { method: "POST" }).catch(() => null);
    const d = await r?.json().catch(() => ({}));
    setBusy("");
    if (!r?.ok) { notify(Array.isArray(d?.message) ? d.message[0] : d?.message || "Couldn't save the client", { error: true }); return; }
    if (d.created) notify("Saved as a client");
    onClose();
    router.push(kind === "quote" ? `/quotes?newFor=${d.clientId}&lead=${l.id}` : `/programs?newFor=${d.clientId}&lead=${l.id}`);
  }

  /** Save this person as a client now (or link them to the client they already are). */
  async function saveClient() {
    if (!l) return;
    if (f.name !== l.name || f.phone !== (l.phone ?? "") || f.email !== (l.email ?? "")) {
      if (!(await save(false))) return;
    }
    setBusy("client");
    const r = await apiFetch(`${API}/leads/${l.id}/convert`, { method: "POST" }).catch(() => null);
    const d = await r?.json().catch(() => ({}));
    setBusy("");
    if (!r?.ok) { notify(Array.isArray(d?.message) ? d.message[0] : d?.message || "Couldn't save the client", { error: true }); return; }
    notify(d.created ? "Saved as a new client" : "They were already your client — linked");
    const next = { ...l, clientId: d.clientId, client: { id: d.clientId, name: f.name || l.name } };
    setCurrent(next); onSaved(next);
  }

  async function remove() {
    if (!l) return;
    if (!(await askConfirm({ title: "Delete this lead?", message: `${l.name} will be removed from the board.`, confirmLabel: "Delete", danger: true }))) return;
    const r = await apiFetch(`${API}/leads/${l.id}`, { method: "DELETE" }).catch(() => null);
    if (!r?.ok) { notify("Couldn't delete", { error: true }); return; }
    notify("Lead deleted"); onSaved(); onClose();
  }

  const st = stageOf(l?.stage ?? f.stage);
  const fu = followUpInfo(l?.followUpAt ?? null);
  const greet = `Hi ${f.name.split(" ")[0] || ""}, `;
  const wa = waLink(f.phone, greet);
  const closed = l?.stage === "booked" || l?.stage === "lost";

  return (
    <FormDrawer open={open} onClose={onClose} icon={Target} color="violet"
      title={isNew ? "New lead" : l!.name}
      sub={isNew ? "Someone asked about a shoot" : <>{st.label}{l!.eventType ? ` · ${l!.eventType}` : ""}{l!.lastContactAt ? ` · last talked ${ago(l!.lastContactAt)}` : ""}</>}
      footer={<>
        {!isNew && (
          <button type="button" onClick={remove} aria-label="Delete lead"
            className="h-11 w-11 flex items-center justify-center rounded-full bg-[#FDECEF] text-[#C2304F] hover:bg-[#F8D5DC] flex-shrink-0">
            <Trash2 className="w-4 h-4" />
          </button>
        )}
        <button type="button" onClick={onClose} className="h-11 px-5 rounded-full bg-[#EEEBF4] text-[#4A4658] text-sm font-semibold flex-1 sm:flex-none">Close</button>
        <button type="button" onClick={() => save()} disabled={saving}
          className="h-11 px-6 rounded-full bg-[#7D5CEF] hover:bg-[#6143CF] text-white text-sm font-semibold flex-1 inline-flex items-center justify-center gap-2 disabled:opacity-60">
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}{isNew ? "Add lead" : "Save changes"}
        </button>
      </>}>

      {error && <p className="mb-4 px-4 py-3 rounded-[14px] bg-[#FDECEF] text-[#C2304F] text-sm">{error}</p>}
      {dup && (
        <div role="alert" className="mb-4 px-4 py-3 rounded-[14px] bg-[#FCF0DE] text-[#7A4A0B] text-sm">
          <p><b>{dup.name}</b> is already a lead with this phone or email ({stageOf(dup.stage).label}).</p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button type="button" onClick={() => { const id = dup.id; setDup(null); onClose(); router.push(`/leads?open=${id}`); }}
              className="h-9 px-4 rounded-full bg-[#17151F] text-white text-[13px] font-semibold">Open that lead</button>
            <button type="button" onClick={() => save(true, true)} disabled={saving}
              className="h-9 px-4 rounded-full bg-white text-[#17151F] text-[13px] font-semibold disabled:opacity-50">Add as a new lead</button>
          </div>
        </div>
      )}

      {!isNew && l && (
        <>
          {/* Stage + contact */}
          <div className={cn("bg-white rounded-[20px] p-4 mb-5", CARD_SHADOW)}>
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Stage">
              {STAGES.map(s => {
                const on = s.key === l.stage;
                return (
                  <button key={s.key} type="button" role="radio" aria-checked={on} onClick={() => setStage(s.key)}
                    className={cn("h-8 px-3 rounded-full text-[12.5px] font-semibold whitespace-nowrap transition-colors flex-shrink-0",
                      on ? "text-white" : "bg-[#F5F3FA] text-[#4A4658] hover:bg-[#EEEBF4]")}
                    style={on ? { background: s.color } : undefined}>
                    {s.label}
                  </button>
                );
              })}
            </div>
            {l.stage === "lost" && <p className="mt-2 text-[13px] text-[#6B6680]">Lost — {lostLabel(l.lostReason)}</p>}
            {lostOpen && (
              <div className="mt-3 rounded-[14px] bg-[#F5F3FA] p-3">
                <p className="text-[13px] font-semibold text-[#17151F] mb-2">Why was it lost?</p>
                <div className="flex flex-wrap gap-1.5">
                  {LOST_REASONS.map(r => (
                    <button key={r.value} type="button" disabled={busy === "lost"} onClick={() => setStage("lost", r.value)}
                      className="h-8 px-3 rounded-full bg-white text-[12.5px] font-semibold text-[#4A4658] hover:bg-[#EEEBF4]">{r.label}</button>
                  ))}
                  <button type="button" onClick={() => setLostOpen(false)} className="h-8 px-3 text-[12.5px] text-[#6B6680]">Cancel</button>
                </div>
              </div>
            )}
            <div className="grid grid-cols-3 gap-2 mt-3">
              <a href={f.phone ? `tel:${f.phone}` : undefined} aria-disabled={!f.phone} onClick={() => touch("call")}
                className={cn("h-10 rounded-[12px] inline-flex items-center justify-center gap-1.5 text-[13px] font-semibold", f.phone ? "bg-[#E3EEF9] text-[#1F5C99]" : "bg-[#F5F3FA] text-[#A29DB3] pointer-events-none")}>
                <Phone className="w-4 h-4" />Call
              </a>
              <a href={wa ?? undefined} target="_blank" rel="noreferrer" aria-disabled={!wa} onClick={() => touch("whatsapp")}
                className={cn("h-10 rounded-[12px] inline-flex items-center justify-center gap-1.5 text-[13px] font-semibold", wa ? "bg-[#E2F4EA] text-[#1F8A5B]" : "bg-[#F5F3FA] text-[#A29DB3] pointer-events-none")}>
                <MessageCircle className="w-4 h-4" />WhatsApp
              </a>
              <a href={f.email ? `mailto:${f.email}` : undefined} aria-disabled={!f.email} onClick={() => touch("email")}
                className={cn("h-10 rounded-[12px] inline-flex items-center justify-center gap-1.5 text-[13px] font-semibold", f.email ? "bg-[#EEE8FD] text-[#5B3FD0]" : "bg-[#F5F3FA] text-[#A29DB3] pointer-events-none")}>
                <Mail className="w-4 h-4" />Email
              </a>
            </div>
          </div>

          {/* The journey: asked → client → quote → program, each step with what to do next */}
          <section className="mb-5">
            <h3 className="px-1 mb-2 text-[13px] font-bold text-[#4A4658]">From lead to booking</h3>
            <ol className={cn("bg-white rounded-[20px] px-4 py-1.5", CARD_SHADOW)}>
              <Step done icon={Target} title="Asked" last={false}
                sub={<>Came {ago(l.createdAt)}{l.source ? ` · ${sourceLabel(l.source)}` : ""}</>} />
              <Step done={!!l.client} icon={UserRound} title={l.client ? "Your client" : "Not a client yet"} last={false}
                sub={l.client ? l.client.name : "Save them to your clients with one tap."}
                action={l.client
                  ? <a href={`/clients/${l.client.id}`} className={stepLink}>Open<ExternalLink className="w-3.5 h-3.5" /></a>
                  : <button type="button" onClick={saveClient} disabled={!!busy} className={stepBtn}>
                      {busy === "client" ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}Save as client</button>} />
              <Step done={!!l.quote} icon={FileText} title={l.quote ? `Quote ${l.quote.quoteNumber}` : "No quote yet"} last={false}
                sub={l.quote ? <>{l.quote.status === "converted" && !l.booking ? "Its program was deleted" : QUOTE_WORD[l.quote.status] ?? l.quote.status} · {fmtMoney(money(l.quote.grandTotal))}</> : "Send a price they can say yes to."}
                action={l.quote
                  ? <a href={`/quotes?view=${l.quote.id}`} className={stepLink}>Open<ExternalLink className="w-3.5 h-3.5" /></a>
                  : !l.booking && <button type="button" onClick={() => goTo("quote")} disabled={!!busy} className={stepBtn}>
                      {busy === "quote" ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}Make a quote</button>} />
              <Step done={!!l.booking} icon={Camera} title={l.booking ? (l.booking.eventName || l.booking.bookingNumber) : l.stage === "booked" ? "Booked — no program made yet" : "Not booked yet"} last
                sub={l.booking
                  ? <>{bookingLine(l.booking)}</>
                  : <>{l.quote?.status === "accepted" ? `They accepted ${l.quote.quoteNumber}: book it from the quote.` : "Book the program when they say yes."}
                      {same && <span className="block mt-1 text-[#9C2340] font-semibold">{l.client?.name || "This client"} already has {same.number || same.name} on these days. Check it before booking again.</span>}</>}
                action={l.booking
                  ? <a href={`/programs?view=${l.booking.id}`} className={stepLink}>Open<ExternalLink className="w-3.5 h-3.5" /></a>
                  // An accepted quote is booked from the quote (its price, days and advance go with it, and it is marked Booked);
                  // a new empty program here would leave the quote waiting and could be booked twice (Leads audit 10-DEC-2026).
                  : l.quote?.status === "accepted"
                  ? <a href={`/quotes?view=${l.quote.id}`} className={cn(stepBtn, "bg-[#1F8A5B] hover:bg-[#19744C]")}><CalendarPlus className="w-4 h-4" />Confirm booking</a>
                  : <button type="button" onClick={() => goTo("program")} disabled={!!busy} className={cn(stepBtn, "bg-[#1F8A5B] hover:bg-[#19744C]")}>
                      {busy === "program" ? <Loader2 className="w-4 h-4 animate-spin" /> : <CalendarPlus className="w-4 h-4" />}Book program</button>} />
            </ol>
            {l.claim && (
              <a href={`/payments?claim=${l.claim.id}`} className="mt-2 flex items-start gap-2.5 rounded-[14px] bg-[#FFF5E8] px-3.5 py-3 text-[13px] leading-snug text-[#7A4A0B] hover:bg-[#FFEFD9]">
                <BellRing className="w-4 h-4 mt-0.5 flex-shrink-0" />
                <span><b>They say they paid {fmtMoney(l.claim.amount)}</b> (Trx ID {l.claim.trxId}). Check your account, then record it in Payments →</span>
              </a>
            )}
            {l.quote && !l.booking && (
              <button type="button" onClick={() => goTo("quote")} disabled={!!busy} className="mt-2 px-1 text-[12.5px] font-semibold text-[#5B3FD0] disabled:opacity-60">+ Make another quote</button>
            )}
          </section>

          {/* What they chose on the website */}
          {l.request?.offer && <WebsitePick r={l.request} />}

          {/* What happened */}
          {!closed && (
            <FormGroup title="What happened?">
              <div className="px-4 py-3.5 space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {([["call", "Called", PhoneCall], ["whatsapp", "WhatsApp", MessageCircle], ["meeting", "Met", Users], ["note", "Note", NotebookPen]] as const).map(([k, label, Icon]) => (
                    <button key={k} type="button" onClick={() => setLogKind(k)}
                      className={cn("h-8 px-3 rounded-full text-[12.5px] font-semibold inline-flex items-center gap-1.5",
                        logKind === k ? "bg-[#17151F] text-white" : "bg-[#F5F3FA] text-[#4A4658] hover:bg-[#EEEBF4]")}>
                      <Icon className="w-3.5 h-3.5" />{label}
                    </button>
                  ))}
                </div>
                <textarea value={logText} onChange={e => setLogText(e.target.value)} rows={2}
                  placeholder={logKind === "note" ? "Write a note…" : "What did they say? (optional)"}
                  className={cn(inputCls, "h-auto py-2.5 resize-none")} />
                <button type="button" onClick={logIt} disabled={busy === "log"}
                  className="h-10 w-full rounded-full bg-[#17151F] hover:bg-black text-white text-[13px] font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60">
                  {busy === "log" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}Save to timeline
                </button>
              </div>
            </FormGroup>
          )}

          {/* Next follow-up: changes at once, without logging a call */}
          {!closed && (
            <FormGroup title="Next follow-up" note={fu ? <b className={cn(fu.tone === "late" ? "text-[#C2304F]" : fu.tone === "today" ? "text-[#B4690E]" : "text-[#4A4658]")}>{fu.text}</b> : "Not set — you won't be reminded."}>
              <div className="px-4 py-3.5 flex flex-wrap gap-1.5">
                {choices.map(c => (
                  <button key={c.label} type="button" disabled={busy === "follow"} onClick={() => setFollow(c.value)}
                    className={cn("h-8 px-3 rounded-full text-[12.5px] font-semibold",
                      sameDay(l.followUpAt, c.value) ? "bg-[#7D5CEF] text-white" : "bg-[#F5F3FA] text-[#4A4658] hover:bg-[#EEEBF4]")}>{c.label}</button>
                ))}
                <input type="date" aria-label="Pick a follow-up date" min={todayStr()} disabled={busy === "follow"}
                  value={l.followUpAt && !choices.some(c => sameDay(l.followUpAt, c.value)) ? localDay(l.followUpAt) : ""}
                  onChange={e => { if (e.target.value) setFollow(new Date(`${e.target.value}T10:00:00`).toISOString()); }}
                  className="h-8 px-2.5 rounded-full bg-[#F5F3FA] text-[12.5px] text-[#4A4658] outline-none" />
                <button type="button" disabled={busy === "follow"} onClick={() => setFollow(null)}
                  className={cn("h-8 px-3 rounded-full text-[12.5px] font-semibold", !l.followUpAt ? "bg-[#17151F] text-white" : "bg-[#F5F3FA] text-[#4A4658]")}>None</button>
              </div>
            </FormGroup>
          )}
        </>
      )}

      {/* Details */}
      <FormGroup title={isNew ? "Who is asking?" : "Details"}>
        <Field label="Name" required name="name">{id => <input id={id} value={f.name} onChange={e => set("name", e.target.value)} placeholder="Full name" className={inputCls} autoFocus={isNew} />}</Field>
        <div className="grid grid-cols-1 sm:grid-cols-2 sm:divide-x divide-[#EEEBF4]">
          <Field label="Phone / WhatsApp">{id => <input id={id} value={f.phone} onChange={e => set("phone", e.target.value)} inputMode="tel" placeholder="Phone number" className={inputCls} />}</Field>
          <Field label="Email">{id => <input id={id} value={f.email} onChange={e => set("email", e.target.value)} inputMode="email" placeholder="name@gmail.com" className={inputCls} />}</Field>
        </div>
        <Field label="Where did they find you?">
          {() => <PillPicker label="Source" options={CLIENT_SOURCES} value={f.source} onChange={v => set("source", f.source === v ? "" : v)} />}
        </Field>
        {f.source === "referral" && (
          <Field label="Referred by">{id => <input id={id} value={f.referredBy} onChange={e => set("referredBy", e.target.value)} placeholder="Who sent them?" className={inputCls} />}</Field>
        )}
      </FormGroup>

      <FormGroup title="The event" note={f.eventDates.length ? "We check your programs and team for these dates." : undefined}>
        <Field label="Event type">
          {id => (
            <>
              <input id={id} list="lead-event-types" value={f.eventType} onChange={e => set("eventType", e.target.value)} placeholder="Wedding, engagement, birthday…" className={inputCls} />
              <datalist id="lead-event-types">{workTypes.map(w => <option key={w} value={w} />)}</datalist>
            </>
          )}
        </Field>
        <Field label="Event dates" hint="Add every day of the event.">
          {id => (
            <div className="space-y-2">
              {f.eventDates.map((d, i) => (
                <div key={i} className="flex gap-2">
                  <input id={i === 0 ? id : undefined} type="date" value={d} min={isNew ? todayStr() : undefined}
                    onChange={e => set("eventDates", f.eventDates.map((x, j) => (j === i ? e.target.value : x)))} className={inputCls} />
                  <button type="button" aria-label="Remove date" onClick={() => set("eventDates", f.eventDates.filter((_, j) => j !== i))}
                    className="w-11 h-11 flex-shrink-0 rounded-[12px] bg-[#F5F3FA] text-[#6B6680] flex items-center justify-center hover:bg-[#EEEBF4]"><X className="w-4 h-4" /></button>
                </div>
              ))}
              <button type="button" onClick={() => set("eventDates", [...f.eventDates, ""])}
                className="h-9 px-3.5 rounded-full bg-[#EEE8FD] text-[#5B3FD0] text-[13px] font-semibold inline-flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5" />{f.eventDates.length ? "Add another day" : "Add a date"}
              </button>
            </div>
          )}
        </Field>
        <DateCheck dates={f.eventDates} notId={l?.id} who={l?.client?.name} onSame={setSame} />
        <div className="grid grid-cols-1 sm:grid-cols-2 sm:divide-x divide-[#EEEBF4]">
          <Field label="Venue">{id => <input id={id} value={f.venue} onChange={e => set("venue", e.target.value)} placeholder="Hall / area" className={inputCls} />}</Field>
          <Field label={`Budget (${currencySymbol().trim()})`} name="budget">{id => <input id={id} value={f.budget} onChange={e => set("budget", e.target.value.replace(/[^\d.]/g, ""))} inputMode="numeric" placeholder="e.g. 60000" className={inputCls} />}</Field>
        </div>
      </FormGroup>

      {isNew && (
        <FormGroup title="Next step">
          <Field label={<Hint text="The day you plan to call or message them again. From that day the lead shows on your Home page until you set a new day, or it is booked or lost." example="Tomorrow: send the price list on WhatsApp.">Follow up</Hint>}>
            {() => (
              <div className="flex flex-wrap gap-1.5">
                {choices.map(c => (
                  <button key={c.label} type="button" onClick={() => set("followUpAt", f.followUpAt === c.value ? null : c.value)}
                    className={cn("h-8 px-3 rounded-full text-[12.5px] font-semibold", f.followUpAt === c.value ? "bg-[#7D5CEF] text-white" : "bg-[#F5F3FA] text-[#4A4658]")}>{c.label}</button>
                ))}
                <button type="button" onClick={() => set("followUpAt", null)}
                  className={cn("h-8 px-3 rounded-full text-[12.5px] font-semibold", f.followUpAt === null ? "bg-[#17151F] text-white" : "bg-[#F5F3FA] text-[#4A4658]")}>None</button>
              </div>
            )}
          </Field>
          <Field label={<Hint text="How far this lead has come. It places the lead on the Leads board. It becomes Booked when you make a program for it.">Stage</Hint>}>
            {() => <PillPicker label="Stage" options={STAGES.filter(s => s.key !== "booked" && s.key !== "lost").map(s => ({ value: s.key, label: s.label }))} value={f.stage} onChange={v => set("stage", v)} />}
          </Field>
        </FormGroup>
      )}

      <FormGroup title="Notes">
        <div className="px-4 py-3.5">
          <textarea value={f.notes} onChange={e => set("notes", e.target.value)} rows={3} placeholder="Package they liked, special requests…"
            className={cn(inputCls, "h-auto py-2.5 resize-none")} aria-label="Notes" />
        </div>
      </FormGroup>

      {!isNew && l && l.activity?.length > 0 && (
        <FormGroup title="Timeline">
          <ol className="px-4 py-3">
            {l.activity.slice(0, 40).map((a, i) => {
              const Icon = ACT_ICON[a.kind] ?? NotebookPen;
              return (
                <li key={i} className="flex gap-3 py-2">
                  <span className="w-7 h-7 rounded-full bg-[#F5F3FA] flex items-center justify-center flex-shrink-0"><Icon className="w-3.5 h-3.5 text-[#5B3FD0]" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13.5px] text-[#17151F] break-words whitespace-pre-line">{a.text}</p>
                    <p className="text-[11.5px] text-[#6B6680] mt-0.5">{a.byName ? `${a.byName} · ` : ""}{ago(a.at)}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </FormGroup>
      )}
      {!isNew && l?.stage === "lost" && (
        <button type="button" onClick={() => setStage("new")} className="w-full h-10 mb-4 rounded-full bg-white text-[#5B3FD0] text-[13px] font-semibold inline-flex items-center justify-center gap-1.5">
          <XCircle className="w-4 h-4" />Open it again
        </button>
      )}
      {!isNew && l && <FormGroup><div className="px-4 py-2"><RecordHistory type="lead" id={l.id} version={l.updatedAt} /></div></FormGroup>}
    </FormDrawer>
  );
}

/** The website package a lead chose: package price, each extra, total, and the events with their dates. */
function WebsitePick({ r }: { r: NonNullable<Lead["request"]> }) {
  const cur = r.currency || undefined;
  const day = (d: string | null) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : "Date not chosen");
  return (
    <section className="mb-5">
      <h3 className="px-1 mb-2 text-[13px] font-bold text-[#4A4658] flex items-center gap-1.5"><Globe className="w-3.5 h-3.5" />Chosen on your website</h3>
      <div className={cn("bg-white rounded-[20px] overflow-hidden", CARD_SHADOW)}>
        <div className="px-4 pt-4 pb-3 bg-gradient-to-br from-[#F4F0FF] to-white">
          <div className="flex items-start gap-3">
            <div className="flex-1 min-w-0">
              <p className="text-[11px] font-bold tracking-wide text-[#7D5CEF] uppercase">Package</p>
              <p className="text-[17px] font-bold text-[#17151F] leading-snug">{r.offer.name}</p>
            </div>
            {r.offer.link && <a href={r.offer.link} target="_blank" rel="noopener noreferrer" className="h-8 px-3 rounded-full bg-white border border-[#E4E0EC] text-[12px] font-semibold text-[#4A4658] inline-flex items-center gap-1 flex-shrink-0"><ExternalLink className="w-3.5 h-3.5" />Page</a>}
          </div>
        </div>
        <div className="px-4 py-2 divide-y divide-[#F1EEF6] text-[14px]">
          <div className="flex justify-between py-2"><span className="text-[#4A4658]">{r.offer.from ? "Package (from)" : "Package"}</span>
            <span className="font-semibold text-[#17151F]">{r.offer.price === null ? "Ask for the price" : fmtMoney(r.offer.price, cur)}{r.offer.was !== null && r.offer.was !== undefined && <s className="ml-1.5 text-[12px] font-normal text-[#A29DB3]">{fmtMoney(r.offer.was, cur)}</s>}</span></div>
          {r.extras.map(e => (
            <div key={e.name} className="flex justify-between py-2"><span className="text-[#4A4658]">+ {e.name}</span><span className="text-[#17151F]">{e.price ? fmtMoney(e.price, cur) : "Free"}</span></div>
          ))}
          {r.total !== null && <div className="flex justify-between py-2.5"><span className="font-bold text-[#17151F]">Total</span><span className="font-bold text-[#17151F] text-[16px]">{fmtMoney(r.total, cur)}</span></div>}
        </div>
        {r.events.length > 0 && (
          <div className="px-4 pb-4 pt-1">
            <p className="text-[12px] font-semibold text-[#6B6680] mb-1.5">Their days</p>
            <div className="space-y-1.5">
              {r.events.map((e, i) => (
                <div key={i} className="flex items-center gap-2.5 rounded-[12px] bg-[#F7F5FB] px-3 py-2 text-[13px]">
                  <span className="w-6 h-6 rounded-full bg-white text-[#7D5CEF] text-[11px] font-bold flex items-center justify-center flex-shrink-0">{i + 1}</span>
                  <span className="font-semibold text-[#17151F] flex-1 min-w-0 truncate">{e.kind || "Event"}</span>
                  <span className="text-[#4A4658] whitespace-nowrap">{day(e.date)}{e.shift ? ` · ${e.shift}` : ""}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
