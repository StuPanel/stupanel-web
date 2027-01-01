"use client";

/**
 * New / edit program — one organised page.
 * 1 Client · 2 Program (type, name, package) · 3 Days & team (shifts, who, setup) ·
 * 4 Money · 5 Team pay (built from prices, editable) · 6 Other costs & notes.
 * A live summary (money, team cost, profit) sits on the right on wide screens.
 *
 * Saves the same booking fields as before; the team bill is written to costEntries
 * (with itemised lines), so profile / salary / reports / profit all stay in sync.
 */
import { clientRow, newDateRow, teamMailAsks } from "@/lib/ask-email";
import { CLIENT, teamQuery, teamRows } from "@/lib/who-gets-email";
import { askWho, type WhoRow } from "@/components/who-gets-email";
import { todayStr } from "@/lib/member-prefs";
import { TypePicker } from "@/components/ui/type-picker";
import { useEffect, useMemo, useRef, useState } from "react";
import { confirmLostWork, editorChanges, editorRows, mergeRows } from "./editor-confirm";
import {
  AlertTriangle, ArrowRight, Clock, Lock, Calendar, Camera, Check, ChevronDown, Loader2, MapPin, Minus, Plus,
  Search, Store, Trash2, UserPlus, Users, Wallet, X, Zap, CalendarOff, Info, Columns2, Star, MailWarning, Send,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { apiFetch, API_URL as API } from "@/lib/api";
import { formatCurrency, fmtMoney, currencySymbol, currencyPad, getStudioCurrency } from "@/lib/format";
import { askConfirm, askLeave, notify } from "@/components/feedback";
import { jumpToField } from "@/lib/jump-to-field";
import { AccountPicker } from "@/components/account-picker";
import { CARD_SHADOW, TILE, Tile, type TileColor, SearchInline } from "@/components/ui/apple";
import { Field, FormDrawer, FormGroup, inputCls, phoneKey } from "@/components/ui/form-kit";
import { ClientFormFields, blankClientForm, type ClientFormData } from "@/components/client-form-fields";
import { ReferrerPicker, type Referrer } from "@/components/ui/referrer-picker";
import { TEAM_ROLES } from "../../team/_components/rate-card";
import { OwnerMark } from "@/components/owner-mark";
import { useAuth } from "@/context/auth-context";
import { resendInvite } from "../../team/_components/member-drawer";
import { EVENT_TYPES, fmtDate, uid } from "./constants";
import { dayRange, offOn } from "@/lib/member-prefs";
import { buildBill, priceFor, samePart, ROLE_NAME, type Rate, gearRent, type GearItem, lineTotal, needsPrice } from "./pricing";
import { BILL_LOCKED_STATUSES } from "./types";
import { shiftSeats } from "./seats";
import { levelLabel, rolesText, withLevel } from "@/lib/member-levels";
import { crewLabel } from "../../packages/_components/summary";
import type { BillLine, PayPart, Booking, Client, CostEntry, EditorDraft, EventDay, GearCheck, Package, Shift, ShiftAssignment, SetupMode, TeamMember } from "./types";
import { managerPeople, notePeople } from "./types";
import { packageGroups } from "@/lib/package-groups";
import { NotePoints } from "@/lib/note-points";
import { PackageSummary } from "./package-summary";
import { EditingPicker } from "./editing-picker";
import { dayOrderHint } from "./day-order";
import { LooseInvoiceCard, type LooseInvoice } from "./loose-invoice-card";
import { SIDES, SidePicker, cleanSide, dayCount, dayTitles, sideLabel, typeHasSides, type Side } from "@/lib/coverage-side";
import { Hint } from "@/components/ui/hint";
import { useAvailability } from "@/lib/use-availability";
import { NotFresh, NotLoaded } from "@/components/ui/section-state";
import { isRec, useLast, useSection, type Read, type Rec } from "@/lib/use-section";
import { calledOff, notBooked } from "@/lib/program-money";
import { RotateCw } from "lucide-react";
import { DEFAULT_SHIFTS, activeShifts, isMapLink, mapLink, timeRange, type StudioShift } from "@/lib/shifts";

type WorkType = { id: string; name: string; active: boolean; events?: { id: string; name: string }[]; sides?: boolean };
type ShiftTemplate = { id: string; name: string; shifts: { id: string; name: string }[] };
type StudioSetup = { workTypes: WorkType[]; shiftTemplates: ShiftTemplate[]; studioRates: Rate[]; payMode: string; shifts: StudioShift[] };

const readRec: Read<Rec> = v => (isRec(v) ? v : null);
const rowsWithId = (v: unknown) => (Array.isArray(v) && v.every(x => isRec(x) && typeof x.id === "string") ? v : null);
const readTeam: Read<TeamMember[]> = v => rowsWithId(v) as TeamMember[] | null;
const readPackages: Read<Package[]> = v => rowsWithId(isRec(v) ? v.data : v) as Package[] | null;
type SavedEditor = EditorDraft & { submissions?: unknown[] };
const readEditors: Read<SavedEditor[]> = v => (Array.isArray(v) && v.every(x => isRec(x) && typeof x.userId === "string") ? v as SavedEditor[] : null);
const NO_PEOPLE: TeamMember[] = [];

const METHODS = [{ v: "cash", l: "Cash" }, { v: "mobile_banking", l: "Mobile wallet" }, { v: "bank_transfer", l: "Bank" }, { v: "other", l: "Other" }];
const role = (id: string) => TEAM_ROLES.find(r => r.id === id) ?? { id, label: id.replace(/_/g, " "), icon: Camera, tile: "violet" };
const fullName = (m?: { firstName: string; lastName?: string | null }) => m ? `${m.firstName} ${m.lastName ?? ""}`.trim() : "";
const num = (v: string) => parseFloat(v) || 0;
/** Old packages saved day keys like "pre_wedding" — make them readable. */
export const dayName = (v: string): string => (/^[a-z_]+$/.test(v) ? v.split("_").map(w => w[0].toUpperCase() + w.slice(1)).join(" ") : v.trim());

/** Old bookings stored member ids in shift.memberIds. */
function normalizeDays(days: EventDay[] | undefined | null): EventDay[] {
  // A day or shift saved without an id (older rows): give it one, or "Add person" on it did nothing at all.
  return (days ?? []).map((d, i) => {
    const shifts = (d.shifts ?? []).map((s, n) => ({ ...s, id: s.id || `shift-${i}-${n}`, assignments: s.assignments ?? (s as unknown as { memberIds?: ShiftAssignment[] }).memberIds ?? [] }));
    return { ...d, id: d.id || `day-${i}`, shifts };
  });
}

// ─── Section shell ────────────────────────────────────────────────────────────
/** Soft panel colour per step (colour only — tells the steps apart). */
const SECTION_TINT: Record<number, { bg: string; ring: string }> = {
  1: { bg: "#EAF1FA", ring: "#D6E3F3" },
  2: { bg: "#F0ECFD", ring: "#E1D9FA" },
  3: { bg: "#E6F3F1", ring: "#CFE7E3" },
  4: { bg: "#E9F5EE", ring: "#D2EBDD" },
  5: { bg: "#FAEFF8", ring: "#F1DCEC" },
  6: { bg: "#F3F1F6", ring: "#E6E2EE" },
};
export function Section({ n, title, sub, done, children, right, name }: { n: number; title: string; sub?: React.ReactNode; done?: boolean; children: React.ReactNode; right?: React.ReactNode; name?: string }) {
  const tint = SECTION_TINT[n] ?? SECTION_TINT[6];
  return (
    <section data-field={name} className="mb-5 rounded-[24px] p-3 sm:p-4" style={{ background: tint.bg, boxShadow: `inset 0 0 0 1px ${tint.ring}` }}>
      <div className="flex items-center gap-2.5 px-1 mb-2.5">
        <span className={cn("w-6 h-6 rounded-full text-[12px] font-bold flex items-center justify-center flex-shrink-0",
          done ? "bg-[#1F8A5B] text-white" : "bg-[#17151F] text-white")}>{done ? <Check className="w-3.5 h-3.5" /> : n}</span>
        <div className="flex-1 min-w-0">
          <h3 className="text-[15px] font-bold text-[#17151F] leading-tight">{title}</h3>
          {sub && <p className="text-xs text-[#6B6680] mt-0.5">{sub}</p>}
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}
export const Card = ({ children, className }: { children: React.ReactNode; className?: string }) =>
  <div className={cn("bg-white rounded-[20px]", CARD_SHADOW, className)}>{children}</div>;

function Money({ value, onChange, label, big, readOnly, placeholder }: { value: string; onChange?: (v: string) => void; label: string; big?: boolean; readOnly?: boolean; placeholder?: string }) {
  return (
    <div className="relative">
      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6B6680] text-sm">{currencySymbol().trim()}</span>
      <input style={{ paddingLeft: currencyPad() }} type="number" inputMode="numeric" min="0" step="100" aria-label={label} value={value} readOnly={readOnly}
        onChange={e => onChange?.(e.target.value)} placeholder={placeholder ?? "0"}
        className={cn(inputCls, "pl-8 tabular-nums", big && "h-12 text-lg font-bold", readOnly && "opacity-70 cursor-not-allowed")} />
    </div>
  );
}

// ─── Client picker ────────────────────────────────────────────────────────────
const readClients: Read<Client[]> = v => (isRec(v) && Array.isArray(v.data) ? v.data as Client[] : null);
export function ClientPicker({ client, onPick, mode, setMode, newClient, setNewClient }: {
  client: Client | null; onPick: (c: Client | null) => void;
  mode: "search" | "new"; setMode: (m: "search" | "new") => void;
  newClient: ClientFormData; setNewClient: (c: ClientFormData) => void;
}) {
  const [q, setQ] = useState("");
  /** What was typed, a moment after the typing stops. */
  const [asked, setAsked] = useState("");
  useEffect(() => { const t = setTimeout(() => setAsked(q.trim()), q.trim() ? 250 : 0); return () => clearTimeout(t); }, [q]);
  const found = useSection(client || mode !== "search" ? "" : `${API}/clients?${asked ? `search=${encodeURIComponent(asked)}&` : ""}limit=8`, readClients);
  /** Kept while the next letters are looked up. */
  const list = useLast(found) ?? [], busy = found.state !== "ready" || asked !== q.trim();

  if (client) return (
    <Card className="flex items-center gap-3 p-4">
      <span className="w-11 h-11 rounded-full bg-[#1F5C99] text-white font-extrabold flex items-center justify-center">{client.firstName[0]?.toUpperCase()}</span>
      <div className="flex-1 min-w-0">
        <p className="text-[15px] font-bold text-[#17151F] truncate">{fullName(client)}</p>
        <p className="text-xs text-[#6B6680]">{client.phone ?? "No phone"}</p>
      </div>
      <button type="button" onClick={() => onPick(null)} className="h-9 px-3.5 rounded-full bg-[#F5F3FA] text-[13px] font-semibold text-[#5B3FD0] hover:bg-[#EEEBF4]">Change</button>
    </Card>
  );

  if (mode === "new") return (
    <div className="rounded-[20px] bg-white p-3 sm:p-4 ring-2 ring-[#1F5C99]/25 shadow-[0_6px_20px_-10px_rgba(31,92,153,.35)] animate-in fade-in slide-in-from-top-2 duration-300">
      <ClientFormFields value={newClient} onChange={u => setNewClient({ ...newClient, ...u })} autoFocus
        existingAction={{ label: "Use this client", onPick: c => { onPick(c as Client); setMode("search"); } }} />
      <button type="button" onClick={() => setMode("search")} className="text-[13px] font-semibold text-[#5B3FD0] px-1">← Pick an existing client instead</button>
    </div>
  );

  return (
    <Card className="p-3">
      <SearchInline autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Search name or phone…" aria-label="Search clients" />
      <div className="mt-2 max-h-64 overflow-y-auto">
        {found.state === "error" ? <NotLoaded what="Your clients did not load." onRetry={found.retry} className="py-5" /> : list.map(c => (
          <button key={c.id} type="button" onClick={() => onPick(c)}
            className="w-full flex items-center gap-3 px-2.5 py-2.5 rounded-[12px] hover:bg-[#F5F3FA] text-left">
            <span className="w-8 h-8 rounded-full bg-[#E6F0FB] text-[#1F5C99] text-[13px] font-bold flex items-center justify-center">{c.firstName[0]?.toUpperCase()}</span>
            <span className="flex-1 min-w-0"><span className="block text-sm font-semibold text-[#17151F] truncate">{fullName(c)}</span><span className="block text-xs text-[#6B6680]">{c.phone}</span></span>
            <ArrowRight className="w-4 h-4 text-[#A29DB3]" />
          </button>
        ))}
        {found.state === "loading" && !list.length && <p role="status" className="px-2.5 py-3 text-sm text-[#6B6680]">Loading your clients…</p>}
        {!busy && list.length === 0 && <p className="px-2.5 py-3 text-sm text-[#A29DB3]">{q.trim() ? "No client found." : "No clients yet."}</p>}
      </div>
      <button type="button" onClick={() => { setMode("new"); const d = q.replace(/\D/g, ""); setNewClient({ ...blankClientForm, ...(d.length >= 6 ? { phone: q.trim() } : { firstName: q.trim() }) }); }}
        className="mt-1 w-full h-11 rounded-[12px] bg-[#EEE8FD] text-[#5B3FD0] text-sm font-semibold inline-flex items-center justify-center gap-2">
        <UserPlus className="w-4 h-4" />{q.trim() ? `Add "${q.trim()}" as a new client` : "New client"}
      </button>
    </Card>
  );
}

/** Save the client typed in "New client". Shared by the program and quote forms. */
export async function saveNewClient(nc: ClientFormData): Promise<{ id: string } | { error: string }> {
  const r = await apiFetch(`${API}/clients`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
      firstName: nc.firstName.trim(), lastName: nc.lastName.trim() || undefined, phone: nc.phone.trim(), email: nc.email.trim() || undefined,
      phoneSecondary: nc.phoneSecondary.trim() || undefined, facebookProfile: nc.facebookProfile.trim() || undefined, city: nc.city.trim() || undefined,
      source: nc.source || undefined, referrerId: nc.source === "referral" && nc.referrer ? nc.referrer.id : undefined,
      address: nc.address.trim() || undefined, occupation: nc.occupation.trim() || undefined, companyName: nc.companyName.trim() || undefined,
      vipStatus: nc.vipStatus, notes: nc.notes.trim() || undefined, internalNotes: nc.internalNotes.trim() || undefined,
    }) }).catch(() => null);
  if (!r) return { error: "No internet, so the client was not saved. Try again." };
  const d = await r.json().catch(() => ({}));
  if (!r.ok) return { error: Array.isArray(d.message) ? d.message[0] : d.message || "Couldn't save the client." };
  return { id: d.id };
}

// ─── Add / edit a person on a shift ───────────────────────────────────────────
type SlotRef = { dayId: string; shiftId: string; /** Opened from an empty seat: the role that seat is for. */ role?: string; /** …and its level, when the package asks for one ("lead"). */ level?: string };
function AssignDrawer({ open, onClose, days, start, team, studio, editing, busyIds, check, onSave, onNewFreelancer }: {
  open: boolean; onClose: () => void; days: EventDay[]; start: SlotRef | null; team: TeamMember[]; studio: StudioSetup;
  editing: { slot: SlotRef; a: ShiftAssignment } | null; busyIds: Set<string>;
  /** Who and what the other programs took in each shift (null until it has loaded, or for someone without access). */
  check: GearCheck | null;
  onSave: (a: ShiftAssignment, slots: SlotRef[], replace?: { slot: SlotRef; a: ShiftAssignment }) => void;
  onNewFreelancer: (m: TeamMember) => void;
}) {
  const [memberId, setMemberId] = useState("");
  const [roleId, setRoleId] = useState("");
  const [setup, setSetup] = useState<SetupMode>("own");
  const [gear, setGear] = useState<{ ownerId: string; itemId?: string; name: string }[]>([]);
  const [studioGear, setStudioGear] = useState("");
  const [rentPaidBy, setRentPaidBy] = useState<"studio" | "member">("studio");
  const [rental, setRental] = useState({ vendor: "", item: "", amount: "", paidBy: "studio" as "studio" | "member" });
  const [slots, setSlots] = useState<string[]>([]);
  const [lead, setLead] = useState(false);
  const [q, setQ] = useState("");
  /** Invite sent again from here: "sending" while it goes, then the member's id. */
  const [reinvite, setReinvite] = useState<"" | "sending" | string>("");
  const [fl, setFl] = useState<{ open: boolean; name: string; phone: string; saving: boolean; err: string }>({ open: false, name: "", phone: "", saving: false, err: "" });

  useEffect(() => {
    if (!open) return;
    const a = editing?.a;
    setMemberId(a?.id ?? ""); setRoleId(a?.role ?? start?.role ?? ""); setSetup(a?.setup ?? "own");
    // Studio gear picked from the list has an id; words typed before the list existed do not.
    setGear((a?.gear ?? []).filter(g => g.ownerId !== "studio" || !!g.itemId));
    setStudioGear((a?.gear ?? []).find(g => g.ownerId === "studio" && !g.itemId)?.name ?? "");
    setRental(a?.rental ? { ...a.rental, amount: String(a.rental.amount || "") } : { vendor: "", item: "", amount: "", paidBy: "studio" });
    setRentPaidBy(a?.rentPaidBy ?? "studio");
    setLead(!!a?.lead);
    const s = editing?.slot ?? start;
    setSlots(s ? [`${s.dayId}|${s.shiftId}`] : []);
    setQ(""); setFl({ open: false, name: "", phone: "", saving: false, err: "" });
  }, [open, editing, start]);

  const member = team.find(m => m.id === memberId);
  const roles = member?.memberRoles.filter(r => r !== "photo_editor" && r !== "video_editor").length
    ? member.memberRoles.filter(r => r !== "photo_editor" && r !== "video_editor")
    : ["photographer", "cinematographer", "drone_pilot", "assistant"];
  useEffect(() => { if (member && (!roleId || (!editing && !roles.includes(roleId)))) setRoleId(roles[0] ?? "photographer"); }, [memberId]); // eslint-disable-line react-hooks/exhaustive-deps

  const type = days[0]?.programType ?? "";
  const rate = member && roleId ? priceFor(member, studio.studioRates, studio.payMode, roleId, type, setup === "own") : undefined;
  const otherGear = team.filter(m => m.id !== memberId && (m.setup?.length ?? 0) > 0);
  // The days this shift form is for (picked slots, else the slot it was opened on) → who said they're off then.
  const slotDates = [...new Set((slots.length ? slots : start ? [`${start.dayId}|${start.shiftId}`] : []).map(k => days.find(d => d.id === k.split("|")[0])?.date).filter(Boolean) as string[])];
  const offFor = (m: TeamMember) => offOn(m.daysOff, slotDates);
  // The shifts this form is for → who and what another program has at the same hours.
  const slotKeys = slots.length ? slots : start ? [`${start.dayId}|${start.shiftId}`] : [];
  const busyAt = (id: string) => { for (const k of slotKeys) { const w = check?.slots[k]?.busyPeople[id]; if (w) return w; } return ""; };
  // This program's other people at the same hours (two places on one day, or two shifts that overlap) and the gear they take.
  const mins = (t?: string) => { const m = /^(\d{1,2}):(\d{2})/.exec(t ?? ""); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
  const sameHours = (a: { d: EventDay; sh: Shift }, b: { d: EventDay; sh: Shift }) => {
    if (!a.d.date || a.d.date !== b.d.date) return false;
    if (a.d.id === b.d.id && a.sh.id === b.sh.id) return true;
    const [as, ae, bs, be] = [mins(a.sh.start), mins(a.sh.end), mins(b.sh.start), mins(b.sh.end)];
    return as != null && ae != null && bs != null && be != null && as < be && bs < ae;
  };
  const mySlots = slotKeys.map(k => { const [dId, sId] = k.split("|"); const d = days.find(x => x.id === dId); const sh = d?.shifts.find(x => x.id === sId); return d && sh ? { d, sh } : null; }).filter(Boolean) as { d: EventDay; sh: Shift }[];
  const hereOut = (key: string): { usedBy: string; where: string } | null => {
    const [ownerId, itemId] = [key.slice(0, key.indexOf(":")), key.slice(key.indexOf(":") + 1)];
    for (const d of days) for (const sh of d.shifts) {
      if (!mySlots.some(m => sameHours(m, { d, sh }))) continue;
      for (const a of sh.assignments) {
        if (a.id === memberId) continue;
        const takes = ((a.setup ?? "own") === "own" && a.id === ownerId) || (a.setup === "other" && (a.gear ?? []).some(g => g.ownerId === ownerId && g.itemId === itemId));
        if (takes) return { usedBy: a.name || fullName(team.find(t => t.id === a.id) ?? { firstName: "Someone", lastName: "" }), where: `this program · ${d.eventType || "this day"}${sh.label ? ` — ${sh.label}` : ""}` };
      }
    }
    return null;
  };
  const gearOut = (key: string) => { for (const k of slotKeys) { const w = check?.slots[k]?.busyGear[key]; if (w) return w; } return hereOut(key); };
  const gearState = (key: string) => check?.memberGear.find(g => g.key === key)?.state ?? "ok";
  // With the shift check loaded, "busy" means the same hours; before it loads, the same day.
  const isBusy = (id: string) => (check ? !!busyAt(id) : busyIds.has(id));
  const seatLevel = !editing && start?.role && start.level ? start.level : "";
  const fitsSeat = (m: TeamMember) => !!seatLevel && m.memberRoles.includes(start!.role!) && m.roleLevels?.[start!.role!] === seatLevel;
  // Opened from a seat: people who do that work come first (and those with the seat's level before them).
  const seatRole = !editing && start?.role ? start.role : "";
  const seatScore = (m: TeamMember) => (fitsSeat(m) ? 2 : 0) + (seatRole && m.memberRoles.includes(seatRole) ? 1 : 0);
  const shown = team.filter(m => m.isActive !== false && (!q.trim() || fullName(m).toLowerCase().includes(q.toLowerCase()) || (m.phone ?? "").includes(q)))
    // Free people first; then, on a seat, people who do its work (those with its level, like "Lead Photographer", first).
    .sort((a, b) => Number(isBusy(a.id)) - Number(isBusy(b.id)) || seatScore(b) - seatScore(a));

  async function addFreelancer() {
    if (!fl.name.trim() || !fl.phone.trim()) { setFl(f => ({ ...f, err: "Name and phone please." })); return; }
    setFl(f => ({ ...f, saving: true, err: "" }));
    try {
      const existing = team.find(m => phoneKey(m.phone) === phoneKey(fl.phone));
      if (existing) { setMemberId(existing.id); setFl(f => ({ ...f, open: false, saving: false })); return; }
      const [first, ...rest] = fl.name.trim().split(/\s+/);
      const r = await apiFetch(`${API}/team`, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberType: "freelancer", firstName: first, lastName: rest.join(" ") || undefined, phone: fl.phone.trim(), memberRoles: ["photographer"] }) });
      const d = await r.json();
      if (!r.ok) { setFl(f => ({ ...f, saving: false, err: Array.isArray(d.message) ? d.message[0] : d.message || "Couldn't add." })); return; }
      onNewFreelancer(d); setMemberId(d.id); setRoleId("photographer");
      setFl({ open: false, name: "", phone: "", saving: false, err: "" });
      notify(`${first} added as a freelancer`);
    } catch { setFl(f => ({ ...f, saving: false, err: "Something went wrong." })); }
  }

  function save() {
    if (!memberId || !roleId || !slots.length) return;
    const a: ShiftAssignment = { id: memberId, role: roleId, setup };
    if (lead) a.lead = true;
    // On a package seat with a level ("Lead Photographer"): the person keeps that level while the role stays the same.
    const level = editing ? (editing.a.role === roleId ? editing.a.level : undefined) : (start?.role === roleId ? start.level : undefined);
    if (level) a.level = level;
    if (setup === "other") {
      a.gear = [...gear, ...(studioGear.trim() ? [{ ownerId: "studio", name: studioGear.trim() }] : [])];
      if (rentPaidBy === "member" && gear.some(g => g.ownerId !== "studio")) a.rentPaidBy = "member";
    }
    if (setup === "rented") a.rental = { vendor: rental.vendor.trim(), item: rental.item.trim(), amount: num(rental.amount), paidBy: rental.paidBy };
    onSave(a, slots.map(s => { const [dayId, shiftId] = s.split("|"); return { dayId, shiftId }; }), editing ?? undefined);
    onClose();
  }

  const allSlots = days.flatMap(d => d.shifts.map(s => ({ key: `${d.id}|${s.id}`, label: `${d.eventType || "Day"}${d.side === "bride" || d.side === "groom" ? ` · ${sideLabel(d.side)}` : ""}${d.date ? ` · ${fmtDate(d.date)}` : ""} · ${s.label}${timeRange(s.start, s.end) ? ` (${timeRange(s.start, s.end)})` : ""}` })));

  return (
    <FormDrawer open={open} onTop onClose={onClose} icon={Users} color="blue" title={editing ? "Edit person" : "Add a person"}
      sub="Who, what work, and whose gear"
      footer={<>
        <button type="button" onClick={onClose} className="flex-1 h-12 rounded-full bg-[#EEEBF4] text-[15px] font-semibold text-[#17151F]">Cancel</button>
        <button type="button" onClick={save} disabled={!memberId || !roleId || !slots.length}
          className="flex-[1.4] h-12 rounded-full bg-[#7D5CEF] hover:bg-[#6C4BE0] disabled:opacity-50 text-white text-[15px] font-semibold">{editing ? "Save" : "Add"}</button>
      </>}>
      {!member ? (
        <FormGroup title="Who">
          <div className="p-3">
            <SearchInline boxClassName="mb-2" autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Search team…" aria-label="Search team" />
            <div className="max-h-[46vh] overflow-y-auto">
              {shown.map(m => {
                const busy = isBusy(m.id);
                const off = offFor(m)[0];
                const r0 = role(m.memberRoles[0] ?? "");
                return (
                  <button key={m.id} type="button" onClick={() => { setMemberId(m.id); setRoleId(start?.role && !editing && m.memberRoles.includes(start.role) ? start.role : ""); }}
                    className="w-full flex items-center gap-3 px-2.5 py-2.5 rounded-[12px] hover:bg-[#F5F3FA] text-left">
                    <Tile icon={r0.icon} color={r0.tile as TileColor} size={32} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-semibold text-[#17151F] truncate">{fullName(m)}{m.isOwner && <OwnerMark className="ml-1.5" />}{m.memberType === "freelancer" && <span className="ml-1.5 text-[11px] font-bold text-[#9E3A8C]">Freelancer</span>}</span>
                      <span className="block text-xs text-[#6B6680] truncate">{rolesText(m.memberRoles, m.roleLevels, r => role(r).label) || "No work set"}</span>
                    </span>
                    {fitsSeat(m) && <span className="text-[11px] font-bold text-[#1F6B4A] bg-[#E7F5EE] px-2 py-0.5 rounded-full whitespace-nowrap">{levelLabel(seatLevel)}</span>}
                    {off && <span title={off.note ? `Day off: ${off.note}` : "Said they can't work this day"} className="text-[11px] font-bold text-[#7A4800] bg-[#FFF3E0] px-2 py-0.5 rounded-full inline-flex items-center gap-1 whitespace-nowrap"><CalendarOff className="w-3 h-3" />Day off</span>}
                    {m.login?.invitePending && <span title="Hasn't accepted the invite — won't get notified" className="text-[11px] font-bold text-[#7A4800] bg-[#FFF3E0] px-2 py-0.5 rounded-full inline-flex items-center gap-1 whitespace-nowrap"><MailWarning className="w-3 h-3" />No invite yet</span>}
                    {busy && <span title={busyAt(m.id) || "On another program that day"} className="text-[11px] font-bold text-[#C2304F] bg-[#FDECEF] px-2 py-0.5 rounded-full inline-flex items-center gap-1"><AlertTriangle className="w-3 h-3" />Busy</span>}
                  </button>
                );
              })}
              {shown.length === 0 && <p className="px-2.5 py-3 text-sm text-[#A29DB3]">No one found.</p>}
            </div>
            {fl.open ? (
              <div className="mt-2 p-3 rounded-[14px] bg-[#FBF2FA] space-y-2">
                <p className="text-[13px] font-bold text-[#9E3A8C]">New freelancer</p>
                <input value={fl.name} onChange={e => setFl(f => ({ ...f, name: e.target.value }))} placeholder="Name" aria-label="Freelancer name" className={cn(inputCls, "bg-white")} />
                <input value={fl.phone} onChange={e => setFl(f => ({ ...f, phone: e.target.value }))} placeholder="Phone / WhatsApp" type="tel" aria-label="Freelancer phone" className={cn(inputCls, "bg-white")} />
                {fl.err && <p className="text-xs text-[#C2304F]">{fl.err}</p>}
                <div className="flex gap-2">
                  <button type="button" onClick={() => setFl(f => ({ ...f, open: false }))} className="flex-1 h-10 rounded-full bg-white text-sm font-semibold text-[#17151F]">Cancel</button>
                  <button type="button" onClick={addFreelancer} disabled={fl.saving} className="flex-1 h-10 rounded-full bg-[#9E3A8C] text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5">
                    {fl.saving && <Loader2 className="w-4 h-4 animate-spin" />}Add</button>
                </div>
                <p className="text-[11px] text-[#6B6680]">Saved to your team (no login). Set their prices later in Team.</p>
              </div>
            ) : (
              <button type="button" onClick={() => setFl(f => ({ ...f, open: true, name: q }))} className="mt-2 w-full h-11 rounded-[12px] bg-[#FBF2FA] text-[#9E3A8C] text-sm font-semibold inline-flex items-center justify-center gap-2">
                <Zap className="w-4 h-4" />New freelancer
              </button>
            )}
          </div>
        </FormGroup>
      ) : (
        <>
          <Card className="flex items-center gap-3 p-4 mb-5">
            <span className="w-11 h-11 rounded-full text-white font-extrabold flex items-center justify-center" style={{ background: TILE[role(member.memberRoles[0] ?? "").tile as TileColor] ?? "#7D5CEF" }}>{member.firstName[0]?.toUpperCase()}</span>
            <div className="flex-1 min-w-0">
              <p className="text-[15px] font-bold text-[#17151F] truncate">{fullName(member)}{member.isOwner && <OwnerMark className="ml-1.5" />}</p>
              <p className="text-xs text-[#6B6680]">{member.memberType === "freelancer" ? "Freelancer" : member.isOwner ? "Studio owner" : "Team staff"}{!check && busyIds.has(member.id) ? " · busy on another program that day" : ""}</p>
            </div>
            {!editing && <button type="button" onClick={() => setMemberId("")} className="h-9 px-3.5 rounded-full bg-[#F5F3FA] text-[13px] font-semibold text-[#5B3FD0]">Change</button>}
          </Card>
          {member.login?.invitePending && (
            <div role="status" className="-mt-3 mb-5 rounded-[14px] bg-[#FFF3E0] text-[#7A4800] text-[13px] px-4 py-3 flex gap-2.5">
              <MailWarning className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p><b>{member.firstName} hasn&rsquo;t accepted the invite{member.login.inviteExpired ? " (it has expired)" : ""}.</b> They won&rsquo;t get an email or app notice about this program until they do. You can still add them.</p>
                {reinvite === member.id ? (
                  <p className="mt-2 inline-flex items-center gap-1.5 font-semibold text-[#1F6B4A]"><Check className="w-3.5 h-3.5" />Invite sent again{member.email ? ` to ${member.email}` : ""}</p>
                ) : (
                  <button type="button" disabled={reinvite === "sending"}
                    onClick={async () => { setReinvite("sending"); const ok = await resendInvite({ id: member.id, email: member.email ?? "", firstName: member.firstName }); setReinvite(ok ? member.id : ""); }}
                    className="mt-2 h-9 px-3.5 rounded-full bg-white text-[13px] font-semibold text-[#7A4800] inline-flex items-center gap-1.5 shadow-[0_1px_2px_rgba(122,72,0,0.12)] disabled:opacity-60">
                    {reinvite === "sending" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}Send invite again
                  </button>
                )}
              </div>
            </div>
          )}
          {busyAt(member.id) && (
            <p role="alert" className="-mt-3 mb-5 rounded-[14px] bg-[#FDECEF] text-[#C2304F] text-[13px] px-4 py-3 flex gap-2">
              <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>{member.firstName} is already on <b>{busyAt(member.id)}</b> at the same time. You can still add them.</span>
            </p>
          )}
          {offFor(member).length > 0 && (
            <p role="status" className="-mt-3 mb-5 rounded-[14px] bg-[#FFF3E0] text-[#7A4800] text-[13px] px-4 py-3 flex gap-2">
              <CalendarOff className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>{member.firstName} said they can&apos;t work {offFor(member).map(d => `${dayRange(d)}${d.note ? ` (${d.note})` : ""}`).join(", ")}. You can still add them — ask them first.</span>
            </p>
          )}

          {/* Opened from a package seat: say so when this person does not match it (another kind of work, or another level). It never blocks. */}
          {!editing && start?.role && roleId && (roleId !== start.role || (!!seatLevel && member.roleLevels?.[roleId] !== seatLevel)) && (
            <p role="status" className="-mt-3 mb-5 rounded-[14px] bg-[#FFF3E0] text-[#7A4800] text-[13px] px-4 py-3 flex gap-2">
              <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              {roleId !== start.role
                ? <span>This seat is for a <b>{withLevel(role(start.role).label, start.level)}</b>. {member.firstName} will be added as a <b>{withLevel(role(roleId).label, member.roleLevels?.[roleId])}</b>, so this seat stays empty. You can still add them.</span>
                : <span>This seat is for a <b>{withLevel(role(roleId).label, seatLevel)}</b>. {member.firstName} {member.roleLevels?.[roleId] ? <>is a {withLevel(role(roleId).label, member.roleLevels[roleId])}</> : <>has no level set for this work</>}. You can still add them.</span>}
            </p>
          )}

          <FormGroup title="Work">
            <div className="p-3 flex flex-wrap gap-2">
              {[...new Set([...roles, ...(roleId && !roles.includes(roleId) ? [roleId] : [])])].map(r => {
                const rc = role(r); const on = roleId === r;
                return (
                  <button key={r} type="button" role="radio" aria-checked={on} onClick={() => setRoleId(r)}
                    className={cn("inline-flex items-center gap-2 h-10 pl-1.5 pr-3.5 rounded-full text-[13px] font-semibold", on ? "bg-[#17151F] text-white" : "bg-[#F5F3FA] text-[#4A4658]")}>
                    <Tile icon={rc.icon} color={rc.tile as TileColor} size={28} />{rc.label}
                  </button>
                );
              })}
            </div>
          </FormGroup>

          <FormGroup title="Whose gear?" note={rate ? <>Price: <strong>{formatCurrency(rate.price)}</strong> {rate.unit === "per_day" ? "for a full day" : rate.unit === "per_program" ? "for the program" : "for one shift"}, {setup === "own" ? "with own setup" : "work only"}{setup === "own" && !rate.rate.withSetup && <span className="block mt-1 text-[#9A5B00]">No “with own setup” price for this person yet, so the work-only price is used. Add one in Team → their prices.</span>}</> : "No price set for this work yet — you can type the amount in Team pay."}>
            <div className="p-3 grid grid-cols-3 gap-2">
              {([
                { v: "own", l: "Own setup", d: "Brings their gear", icon: Camera },
                { v: "other", l: "Someone else's", d: "Studio or a member", icon: Users },
                { v: "rented", l: "Rented", d: "From a shop", icon: Store },
              ] as const).map(o => {
                const on = setup === o.v; const Icon = o.icon;
                return (
                  <button key={o.v} type="button" role="radio" aria-checked={on} onClick={() => setSetup(o.v)}
                    className={cn("p-3 rounded-[14px] text-left transition-all", on ? "bg-[#EEE8FD] ring-2 ring-[#7D5CEF]" : "bg-[#F5F3FA] hover:bg-[#EEEBF4]")}>
                    <Icon className={cn("w-4 h-4", on ? "text-[#5B3FD0]" : "text-[#6B6680]")} />
                    <p className="mt-1.5 text-[13px] font-bold text-[#17151F] leading-tight">{o.l}</p>
                    <p className="text-[11px] text-[#6B6680] leading-tight mt-0.5">{o.d}</p>
                  </button>
                );
              })}
            </div>
            {setup === "own" && member && (() => {
              // Their own gear is out with someone else at these hours (Faisal 10-DEC-2026): warn, never block.
              const mine = (member.setup ?? []).map(g => ({ g, o: gearOut(`${member.id}:${g.id}`) }));
              const out = mine.filter(v => v.o);
              if (!out.length) return null;
              const all = out.length === mine.length;
              return (
                <div role="status" className="mx-4 mb-4 -mt-1 flex gap-2.5 rounded-[12px] bg-[#FFF3E0] px-3 py-2.5 text-[12.5px] text-[#7A4800]">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-px" />
                  <div className="min-w-0">
                    <p className="font-semibold">{all ? `${member.firstName}'s gear is out at this time` : `Some of ${member.firstName}'s gear is out at this time`}</p>
                    {out.map(v => <p key={v.g.id} className="mt-0.5">{v.g.name} — with {v.o!.usedBy} ({v.o!.where})</p>)}
                    <p className="mt-1 text-[#8A5A10]">{all ? "They may not have a camera for this shift." : "Check they have what they need."} You can still save.</p>
                  </div>
                </div>
              );
            })()}
            {setup === "other" && (
              <div className="px-4 pb-4 space-y-3">
                {otherGear.map(owner => (
                  <div key={owner.id}>
                    <p className="text-[12px] font-bold text-[#4A4658] mb-1.5">{fullName(owner)}&apos;s gear <span className="font-medium text-[#6B6680]">— rent goes to them</span></p>
                    <div className="flex flex-wrap gap-1.5">
                      {owner.setup!.map(g => {
                        const on = gear.some(x => x.ownerId === owner.id && x.itemId === g.id);
                        const out = gearOut(`${owner.id}:${g.id}`); const st = gearState(`${owner.id}:${g.id}`);
                        const notLent = (g as { lend?: boolean }).lend !== true; // the owner has not allowed renting it
                        return (
                          <button key={g.id} type="button" role="checkbox" aria-checked={on}
                            onClick={() => setGear(on ? gear.filter(x => !(x.ownerId === owner.id && x.itemId === g.id)) : [...gear, { ownerId: owner.id, itemId: g.id, name: g.name }])}
                            title={out ? `Out with ${out.usedBy} — ${out.where}` : notLent ? `${fullName(owner)} has not allowed renting this — ask them first` : undefined}
                            className={cn("h-8 px-3 rounded-full text-[12px] font-semibold inline-flex items-center gap-1.5", on ? "bg-[#17151F] text-white" : "bg-[#F5F3FA] text-[#4A4658]", (out || st !== "ok") && "ring-1 ring-[#C2304F]")}>
                            {on && <Check className="w-3 h-3" />}{g.name}{out ? <span className={on ? "text-[#FFB4C2]" : "text-[#C2304F]"}> · out</span> : st !== "ok" ? <span className={on ? "text-[#FFD9A0]" : "text-[#7A4800]"}> · {st === "service" ? "in service" : "out of use"}</span> : null}{(() => { const r = gearRent(g as GearItem, [studio.payMode, "per_shift", "per_day", "per_program"]); return r.price > 0 ? ` · ${formatCurrency(r.price)} / ${r.unit.replace("per_", "")}` : " · no rent set"; })()}
                            {notLent && <Lock className={cn("w-3 h-3", on ? "text-[#FFD9A0]" : "text-[#7A4800]")} aria-label="Not for rent" />}
                          </button>
                        );
                      })}
                    </div>
                    {(() => {
                      const asked = owner.setup!.filter(g => (g as { lend?: boolean }).lend !== true && gear.some(x => x.ownerId === owner.id && x.itemId === g.id));
                      return asked.length > 0 && (
                        <p className="mt-1.5 text-[12px] text-[#7A4800] bg-[#FFF3E0] rounded-lg px-2.5 py-1.5 flex gap-1.5">
                          <Lock className="w-3.5 h-3.5 flex-shrink-0 mt-px" />
                          {fullName(owner)} has not allowed renting {asked.map(g => g.name).join(", ")}. Ask them first — you can still save.
                        </p>
                      );
                    })()}
                  </div>
                ))}
                {(() => {
                  // Picked before, but the owner has since taken it off their list — still billed until removed here.
                  const gone = gear.filter(x => x.ownerId !== "studio" && !team.find(t => t.id === x.ownerId)?.setup?.some(g => g.id === x.itemId));
                  return gone.length > 0 && (
                    <div>
                      <p className="text-[12px] font-bold text-[#7A4800] mb-1.5">No longer on the owner&apos;s gear list <span className="font-medium text-[#6B6680]">— rent stays at the price it had</span></p>
                      <div className="flex flex-wrap gap-1.5">
                        {gone.map(x => (
                          <button key={`${x.ownerId}-${x.itemId}`} type="button" role="checkbox" aria-checked onClick={() => setGear(gear.filter(y => y !== x))}
                            className="h-8 px-3 rounded-full text-[12px] font-semibold inline-flex items-center gap-1.5 bg-[#FFF3E0] text-[#7A4800]">
                            <Check className="w-3 h-3" />{x.name}{(() => { const o = team.find(t => t.id === x.ownerId); return o ? ` · ${fullName(o)}` : ""; })()}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })()}
                {gear.some(g => g.ownerId !== "studio") && member && (
                  <div className="rounded-[14px] bg-[#F5F3FA] p-3">
                    <p className="text-[12px] font-bold text-[#4A4658] mb-2">Who pays the rent?</p>
                    <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Who pays the rent">
                      {([["studio", "The studio", "A cost of this program"], ["member", member.firstName, "Taken from their pay here"]] as const).map(([v, l, d]) => (
                        <button key={v} type="button" role="radio" aria-checked={rentPaidBy === v} onClick={() => setRentPaidBy(v)}
                          className={cn("p-2.5 rounded-[12px] text-left", rentPaidBy === v ? "bg-white ring-2 ring-[#7D5CEF]" : "bg-white/60 hover:bg-white")}>
                          <span className="block text-[13px] font-bold text-[#17151F] truncate">{l}</span>
                          <span className="block text-[11.5px] text-[#6B6680] leading-snug">{d}</span>
                        </button>
                      ))}
                    </div>
                    <p className="text-[11.5px] text-[#6B6680] mt-2 leading-snug">The owner always gets the rent from the studio on the team bill. If {member.firstName} pays, the same amount is taken off {member.firstName}&apos;s pay on this program.</p>
                  </div>
                )}
                <div>
                  <p className="text-[12px] font-bold text-[#4A4658] mb-1.5">Studio gear <span className="font-medium text-[#6B6680]">— no rent</span></p>
                  {(check?.studioGear.length ?? 0) > 0 && (
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {check!.studioGear.map(g => {
                        const on = gear.some(x => x.ownerId === "studio" && x.itemId === g.itemId);
                        const out = gearOut(g.key);
                        return (
                          <button key={g.itemId} type="button" role="checkbox" aria-checked={on} title={out ? `Out with ${out.usedBy} — ${out.where}` : undefined}
                            onClick={() => setGear(on ? gear.filter(x => !(x.ownerId === "studio" && x.itemId === g.itemId)) : [...gear, { ownerId: "studio", itemId: g.itemId, name: g.name }])}
                            className={cn("h-8 px-3 rounded-full text-[12px] font-semibold inline-flex items-center gap-1.5", on ? "bg-[#17151F] text-white" : "bg-[#F5F3FA] text-[#4A4658]", (out || g.state !== "ok") && "ring-1 ring-[#C2304F]")}>
                            {on && <Check className="w-3 h-3" />}{g.name}{out ? <span className={on ? "text-[#FFB4C2]" : "text-[#C2304F]"}> · out</span> : g.state === "service" ? <span className={on ? "text-[#FFD9A0]" : "text-[#7A4800]"}> · in service</span> : null}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {/* Picked before but removed from the studio's gear since: it stays on this program until taken off here. */}
                  {gear.filter(x => x.ownerId === "studio" && x.itemId && check && !check.studioGear.some(g => g.itemId === x.itemId)).map(x => (
                    <button key={x.itemId} type="button" role="checkbox" aria-checked onClick={() => setGear(gear.filter(y => y !== x))}
                      className="h-8 px-3 mb-2 rounded-full text-[12px] font-semibold inline-flex items-center gap-1.5 bg-[#FFF3E0] text-[#7A4800]"><Check className="w-3 h-3" />{x.name} · no longer in your gear</button>
                  ))}
                  {gear.some(x => (x.ownerId === "studio" ? gearOut(`studio:${x.itemId}`) : gearOut(`${x.ownerId}:${x.itemId}`))) && (
                    <p role="alert" className="mb-2 rounded-[12px] bg-[#FDECEF] text-[#C2304F] text-[12.5px] px-3 py-2">
                      {gear.map(x => ({ x, o: gearOut(`${x.ownerId}:${x.itemId}`) })).filter(v => v.o).map(v => `${v.x.name} is out with ${v.o!.usedBy} (${v.o!.where})`).join(". ")}. You can still pick it.
                    </p>
                  )}
                  {check && check.studioGear.length === 0
                    ? <p className="text-[12.5px] text-[#6B6680] mb-2">Add the studio&apos;s cameras, lights and gimbals in <b>Equipment</b> to pick them here — then StuPanel knows which are free.</p>
                    : null}
                  {(studioGear || !check || check.studioGear.length === 0) && (
                    <input value={studioGear} onChange={e => setStudioGear(e.target.value)} placeholder="Or write it, e.g. Studio Sony A7 III + gimbal" aria-label="Studio gear in words" className={inputCls} />
                  )}
                </div>
              </div>
            )}
            {setup === "rented" && (
              <div className="px-4 pb-4 grid grid-cols-2 gap-2">
                <input value={rental.vendor} onChange={e => setRental(r => ({ ...r, vendor: e.target.value }))} placeholder="Shop / person" aria-label="Rented from" className={inputCls} />
                <input value={rental.item} onChange={e => setRental(r => ({ ...r, item: e.target.value }))} placeholder="Item, e.g. Sony FX3" aria-label="Rented item" className={inputCls} />
                <Money value={rental.amount} onChange={v => setRental(r => ({ ...r, amount: v }))} label="Rent amount" placeholder="Rent this time" />
                <select value={rental.paidBy} onChange={e => setRental(r => ({ ...r, paidBy: e.target.value as "studio" | "member" }))} aria-label="Who paid the rent" className={cn(inputCls, "cursor-pointer")}>
                  <option value="studio">Studio pays the shop</option>
                  <option value="member">{member.firstName} paid — refund</option>
                </select>
                <p className="col-span-2 text-[11px] text-[#6B6680]">Rent changes every time, so type it for this program. {rental.paidBy === "studio" ? "It goes to the program's equipment rent." : `It's added to ${member.firstName}'s bill as a refund.`}</p>
              </div>
            )}
          </FormGroup>

          <FormGroup title="On the day">
            <div className="flex items-center gap-3 px-4 py-3.5">
              <div className="flex-1 min-w-0">
                <p className="text-[15px] font-medium text-[#17151F]"><Hint text="The person the rest of the team reports to at this place on this day. Everyone on the day sees who it is. It gives no extra rights and does not change the pay." example="At the groom's home, Rakib leads; the others ask him where to stand and when to start.">Team lead for this day</Hint></p>
                <p className="text-[12.5px] text-[#6B6680]">One lead for each day and place.</p>
              </div>
              <button type="button" role="switch" aria-checked={lead} aria-label="Team lead for this day" onClick={() => setLead(v => !v)}
                className={cn("relative w-11 h-7 rounded-full flex-shrink-0 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#7D5CEF]/40", lead ? "bg-[#7D5CEF]" : "bg-[#D5D0E0]")}>
                <span className={cn("absolute top-[3px] left-[3px] w-[22px] h-[22px] rounded-full bg-white shadow transition-transform motion-reduce:transition-none", lead && "translate-x-4")} />
              </button>
            </div>
          </FormGroup>

          {allSlots.length > 1 && (
            <FormGroup title="Which shifts" note="Tick every shift they work — the price counts each one.">
              <div className="p-3 space-y-1">
                {allSlots.map(s => {
                  const on = slots.includes(s.key);
                  return (
                    <button key={s.key} type="button" role="checkbox" aria-checked={on}
                      onClick={() => setSlots(on ? slots.filter(x => x !== s.key) : [...slots, s.key])}
                      className="w-full flex items-center gap-3 px-2.5 py-2 rounded-[12px] hover:bg-[#F5F3FA] text-left">
                      <span className={cn("w-5 h-5 rounded-[6px] border-2 flex items-center justify-center flex-shrink-0", on ? "bg-[#7D5CEF] border-[#7D5CEF]" : "border-[#D8D3E3]")}>{on && <Check className="w-3 h-3 text-white" />}</span>
                      <span className="text-sm text-[#17151F]">{s.label}</span>
                    </button>
                  );
                })}
              </div>
            </FormGroup>
          )}
        </>
      )}
    </FormDrawer>
  );
}

// ─── The drawer ───────────────────────────────────────────────────────────────
/** A new program started from a lead: event, dates, place and price filled in. */
export type ProgramDraft = { eventName?: string; dates?: string[]; location?: string; total?: number; notes?: string };

export function ProgramDrawer({ open, onClose, onSaved, teamMembers = NO_PEOPLE, initialBooking, initialClient, initialDraft, resume, seat, payFor }: {
  open: boolean; onClose: () => void; onSaved: () => void;
  /** The team the page already has; the form asks for the newest itself. */ teamMembers?: TeamMember[];
  initialBooking?: Booking | null;
  /** Open at this person's pay (an editor whose pay is not on the bill yet). */
  payFor?: string | null;
  /** Start a new program for this client. */
  initialClient?: Client | null;
  initialDraft?: ProgramDraft | null;
  /** New program: open straight into the unfinished one kept on the server (no question). */
  resume?: boolean;
  /**
   * Program page "+ add" on an empty package seat: open straight into choosing the person for it,
   * save the program as soon as they are added, and close again if the choice is cancelled.
   */
  seat?: (SlotRef & { role: string; level?: string }) | null;
}) {
  const isEdit = !!initialBooking;
  const [client, setClient] = useState<Client | null>(null);
  const [clientMode, setClientMode] = useState<"search" | "new">("search");
  const [newClient, setNewClient] = useState<ClientFormData>(blankClientForm);
  /** Who brought this program. Untouched on a new program: the client's referrer on their first program (the server does it too). */
  const [referrer, setReferrer] = useState<Referrer | null>(null);
  const [refTouched, setRefTouched] = useState(false);
  /** Referral pay (Settings → Referrals) and this program's own rate; refOwn false = the person's or studio's usual rate. */
  const [refRules, setRefRules] = useState<{ pay: boolean; rateType: "percent" | "fixed"; rateValue: number; payAnytime?: boolean } | null>(null);
  const [refOwn, setRefOwn] = useState(false);
  /** No referral pay on this program, even when the studio pays referrals (saved as a fixed 0). */
  const [refNone, setRefNone] = useState(false);
  const [refType, setRefType] = useState<"percent" | "fixed">("percent");
  const [refValue, setRefValue] = useState("");
  const [refRateTouched, setRefRateTouched] = useState(false);
  /** The picked client's own referrer and how many programs they have (read when a client is picked on a new program). */
  const [clientRef, setClientRef] = useState<{ clientId: string; referrer: Referrer | null; programs: number } | null>(null);
  const [offerNo, setOfferNo] = useState<string | null>(null);
  useEffect(() => {
    if (isEdit || !client?.id) return;
    let on = true;
    const id = client.id;
    apiFetch(`${API}/clients/${id}`).then(r => (r.ok ? r.json() : null)).then((d: { referrer?: Referrer | null; stats?: { programs?: number } } | null) => {
      if (on) setClientRef({ clientId: id, referrer: d?.referrer ?? null, programs: d?.stats?.programs ?? 0 });
    }).catch(() => {});
    return () => { on = false; };
  }, [client?.id, isEdit]);
  const known = !isEdit && clientMode === "search" && clientRef && clientRef.clientId === client?.id ? clientRef : null;
  /**
   * The client's open invoices made without a program (Faisal 21-DEC-2026: an advance taken on a quick
   * invoice, then written again on the program, made the client owe twice). The owner says whether one
   * of them is this program's: then it becomes the program's invoice and its money the advance.
   */
  const [loose, setLoose] = useState<{ clientId: string; list: LooseInvoice[] } | null>(null);
  const [linkPick, setLinkPick] = useState<{ clientId: string; id: string | null } | null>(null);
  useEffect(() => {
    if (isEdit || !client?.id || clientMode !== "search") return;
    let on = true;
    const id = client.id;
    apiFetch(`${API}/studio-invoices/loose/${id}`).then(r => (r.ok ? r.json() : [])).then((list: LooseInvoice[]) => {
      if (on) setLoose({ clientId: id, list: Array.isArray(list) ? list : [] });
    }).catch(() => {});
    return () => { on = false; };
  }, [client?.id, isEdit, clientMode]);
  const looseList = !isEdit && clientMode === "search" && loose && loose.clientId === client?.id ? loose.list : [];
  const linkChoice = linkPick && linkPick.clientId === client?.id ? linkPick.id : undefined; // undefined = not answered yet
  const linked = linkChoice ? looseList.find(x => x.id === linkChoice) ?? null : null;
  const linkedPaid = linked ? Number(linked.paidAmount) || 0 : 0;
  /** Untouched new program: the client's referrer on their first program (a new client's from the form), else nobody. */
  const shownReferrer: Referrer | null = refTouched || isEdit ? referrer
    : clientMode === "new" ? (newClient.source === "referral" ? newClient.referrer : null)
    : known && !known.programs ? known.referrer : null;
  /** Not their first program: the client's referrer is offered, not filled in (Faisal 24-NOV). */
  const refOffer = !refTouched && known && known.programs > 0 && known.referrer && offerNo !== known.clientId ? known.referrer : null;
  const [programType, setProgramType] = useState("");
  /** Whose side is covered (bride / groom / both); null = not said. */
  const [side, setSide] = useState<Side | null>(null);
  const [eventName, setEventName] = useState("");
  const [nameTouched, setNameTouched] = useState(false);
  const [packageId, setPackageId] = useState("");
  /** The "What's included" sheet for the chosen package. */
  const [pkgInfo, setPkgInfo] = useState(false);
  /** Packages fresh each time the drawer opens (a package made a minute ago shows too). */
  const [pkgs, setPkgs] = useState<Package[]>([]);
  const [days, setDays] = useState<EventDay[]>([]);
  const [advanceWallet, setAdvanceWallet] = useState("");
  const [money, setMoney] = useState({ total: "", discount: "", advance: "", method: "cash", transport: "", album: "", equipExtra: "", other: "" });
  const [notes, setNotes] = useState("");
  const [teamNote, setTeamNote] = useState("");
  const [kept, setKept] = useState<CostEntry[]>([]);
  /** People whose saved prices on this program were changed to today's ones. */
  const [refresh, setRefresh] = useState<ReadonlySet<string>>(new Set());
  const [editors, setEditors] = useState<EditorDraft[]>([]);
  /** The editors as saved (null while they load): only a real change is sent, and never a list that has not loaded yet. */
  const editorsBefore = useRef<(EditorDraft & { sent: number })[] | null>(null);
  /** The days as saved, to tell who on the team is added, moved or taken off by this save. */
  const daysBefore = useRef<EventDay[]>([]);
  const [studio, setStudio] = useState<StudioSetup>({ workTypes: [], shiftTemplates: [], studioRates: [], payMode: "per_shift", shifts: DEFAULT_SHIFTS });
  const [team, setTeam] = useState<TeamMember[]>(teamMembers);
  const me = useAuth().user;
  const [busy, setBusy] = useState<Record<string, string[]>>({});
  const [assign, setAssign] = useState<{ open: boolean; start: SlotRef | null; editing: { slot: SlotRef; a: ShiftAssignment } | null }>({ open: false, start: null, editing: null });
  /** Quick seat fill from the program page: idle → waiting (picker open) → save (person added, save the program). */
  const quick = useRef<"idle" | "waiting" | "save" | "done">("idle");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // Settings → Programs → "Warn about double booking": other programs on the same dates.
  const [warnClash, setWarnClash] = useState(false);
  /** People and gear the other programs took in this program's shifts; what is free; double use. */
  const [gearCheck, setGearCheck] = useState<GearCheck | null>(null);
  const [openBill, setOpenBill] = useState<string | null>(null);
  const [unlocked, setUnlocked] = useState(false);

  // ── Unsaved work ──
  // The form as text. `base` is the form at the person's first touch, so anything filled in by
  // the app before that (the program being edited, a draft, a lead) doesn't count as a change.
  const snapshot = useMemo(
    // Who referred and its pay count too (a referrer picked and then Cancel asks before throwing it away)
    () => JSON.stringify({ client, clientMode, newClient, programType, side, eventName, nameTouched, packageId, days, advanceWallet, money, notes, teamNote, editors, kept, ref: refTouched ? referrer?.id ?? null : undefined, refOwn, refNone, refType, refValue }),
    [client, clientMode, newClient, programType, side, eventName, nameTouched, packageId, days, advanceWallet, money, notes, teamNote, editors, kept, refTouched, referrer, refOwn, refNone, refType, refValue],
  );
  const [base, setBase] = useState<string | null>(null);
  /** A draft brought its own name: the automatic "Rina's wedding" name must not replace it (it can run just after). */
  const draftNamed = useRef(false);
  const dirty = base !== null && base !== snapshot;
  const touch = () => { if (base === null) setBase(snapshot); };
  /** The draft write in flight, so a discard can wait for it and not be undone by it. */
  const draftWrite = useRef<Promise<boolean>>(Promise.resolve(true));
  function saveDraft(text: string): Promise<boolean> {
    draftWrite.current = draftWrite.current.then(() =>
      apiFetch(`${API}/drafts/program`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ data: JSON.parse(text) }) })
        .then(r => r.ok).catch(() => false));
    return draftWrite.current;
  }
  async function dropDraft() {
    await draftWrite.current;
    await apiFetch(`${API}/drafts/program`, { method: "DELETE" }).catch(() => null);
  }
  // A new program is kept as a draft while it is being typed (on the server, so it is there on any device).
  useEffect(() => {
    if (!open || isEdit || !dirty) return;
    const id = setTimeout(() => { saveDraft(snapshot); }, 1200);
    return () => clearTimeout(id);
  }, [open, isEdit, dirty, snapshot]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Back, ✕, Cancel, the dimmed area: ask before unsaved work is lost. */
  async function requestClose() {
    if (saving) return;
    if (!dirty) { onClose(); return; }
    const answer = await askLeave(isEdit ? undefined : { draft: true, what: "program" });
    if (answer === "stay") return;
    if (!isEdit) {
      if (answer === "draft") {
        if (!(await saveDraft(snapshot))) { notify("Couldn't save the draft. Check your connection and try again.", { error: true }); return; }
        notify("Saved as a draft");
      } else await dropDraft();
    }
    onClose();
  }

  /** Put a kept draft back into the form. */
  function applyDraft(d: Record<string, unknown>) {
    const o = d as Partial<{
      client: Client | null; clientMode: "search" | "new"; newClient: ClientFormData; programType: string; side: Side | null; eventName: string; nameTouched: boolean;
      packageId: string; days: EventDay[]; advanceWallet: string; money: typeof money; notes: string; teamNote?: string; editors: EditorDraft[]; kept: CostEntry[];
    }>;
    setClient(o.client ?? null); setClientMode(o.clientMode === "new" ? "new" : "search"); setNewClient({ ...blankClientForm, ...(o.newClient ?? {}) });
    draftNamed.current = !!o.nameTouched;
    setProgramType(o.programType ?? ""); setSide(cleanSide(o.side)); setEventName(o.eventName ?? ""); setNameTouched(!!o.nameTouched); setPackageId(o.packageId ?? "");
    setDays(normalizeDays(o.days)); setAdvanceWallet(o.advanceWallet ?? "");
    setMoney(m => ({ ...m, ...(o.money ?? {}) })); setNotes(o.notes ?? ""); setTeamNote(o.teamNote ?? "");
    setEditors(Array.isArray(o.editors) ? o.editors : []); setKept(Array.isArray(o.kept) ? o.kept : []);
  }

  useEffect(() => { if (teamMembers.length) setTeam(teamMembers); }, [teamMembers]);

  // What the form needs from the studio, each asked for by itself: one that does not come is named and asked again alone.
  // Fresh at every opening, and again when the person comes back to this tab (a price or a package changed meanwhile).
  const [opens, setOpens] = useState(0), [looks, setLooks] = useState(0), [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) { setWasOpen(open); if (open) setOpens(n => n + 1); }
  useEffect(() => {
    if (!open) return;
    const back = () => { if (document.visibilityState === "visible") setLooks(n => n + 1); };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [open]);
  const from = (path: string) => (open ? `${API}${path}` : ""), turn = opens + looks;
  const ofSettings = useSection(from("/companies/settings"), readRec, turn), ofStudio = useSection(from("/companies/me"), readRec, turn);
  const ofTeam = useSection(from("/team"), readTeam, turn), ofPackages = useSection(from("/packages"), readPackages, turn);
  // The saved editors are asked for once per opening: coming back to the tab must not undo what was picked here.
  const ofEditors = useSection(isEdit && initialBooking ? from(`/bookings/${initialBooking.id}/editors`) : "", readEditors, opens);
  /** Parts that came at least once: without the prices, the team and the VAT the sum would be wrong, so Save waits for them. */
  const [came, setCame] = useState<ReadonlySet<string>>(new Set());
  const arrived = (key: string) => {
    setCame(c => (c.has(key) ? c : new Set(c).add(key)));
    // What Save was waiting for is here: its message goes.
    setError(e => (/^(Did not load|Still loading): /.test(e) ? "" : e));
  };
  useEffect(() => {
    const d = ofSettings.data as { workTypes?: WorkType[]; shiftTemplates?: ShiftTemplate[]; studioRates?: Rate[]; teamPay?: { mode?: string }; shifts?: StudioShift[]; booking?: { warnDoubleBooking?: boolean }; referrals?: typeof refRules } | null;
    if (!d) return;
    arrived("settings");
    setStudio({
      workTypes: (d.workTypes ?? []).filter(w => w.active), shiftTemplates: d.shiftTemplates ?? [],
      studioRates: d.studioRates ?? [], payMode: d.teamPay?.mode ?? "per_shift",
      shifts: Array.isArray(d.shifts) && d.shifts.length ? d.shifts : DEFAULT_SHIFTS,
    });
    setWarnClash(d.booking?.warnDoubleBooking !== false);
    setRefRules(d.referrals ?? null);
  }, [ofSettings.data]);
  // VAT the studio charges on programs (Settings → Invoice design) — the invoice adds the same.
  useEffect(() => {
    if (!ofStudio.data) return;
    arrived("studio");
    const v = (ofStudio.data as { invoiceDesign?: { vat?: { on?: boolean; percent?: number | string; label?: string } } }).invoiceDesign?.vat;
    const pct = v?.on ? Number(v.percent) || 0 : 0;
    setVat(pct > 0 && pct <= 100 ? { pct, label: v?.label || "VAT" } : null);
  }, [ofStudio.data]);
  useEffect(() => { if (ofTeam.data) { arrived("team"); setTeam(ofTeam.data); } }, [ofTeam.data]);
  useEffect(() => { if (ofPackages.data) setPkgs(ofPackages.data); }, [ofPackages.data]);
  const needs = [
    { key: "settings", name: "program types, shifts and prices", s: ofSettings, needed: true }, { key: "studio", name: "VAT", s: ofStudio, needed: true }, { key: "team", name: "team", s: ofTeam, needed: true },
    { key: "packages", name: "packages", s: ofPackages, needed: false }, { key: "editors", name: "editors of this program", s: ofEditors, needed: false },
  ] as const;
  // 403: a manager without that part of the studio. Nothing failed, and asking again would not help.
  const lost = needs.filter(x => x.s.state === "error" && x.s.status !== 403);

  // Fill the form
  useEffect(() => {
    if (!open) return;
    setError(""); setUnlocked(false); setClientMode("search"); setNewClient(blankClientForm); setOpenBill(null); setBase(null);
    draftNamed.current = false;
    let alive = true;
    if (isEdit && initialBooking) {
      const b = initialBooking;
      // A day whose side is the program's just follows the program; only a different one is the day's own.
      const d = normalizeDays(b.eventDays).map(x => (cleanSide(x.side) && cleanSide(x.side) !== cleanSide(b.coverageSide) ? x : { ...x, side: undefined }));
      setSide(cleanSide(b.coverageSide));
      setClient(b.client as Client); setEventName(b.eventName ?? ""); setNameTouched(true);
      setReferrer(((b as unknown as { referrer?: Referrer | null }).referrer) ?? null); setRefTouched(true);
      { const rb = b as unknown as { referralType?: "percent" | "fixed" | null; referralValue?: number | string | null };
        const none = !!rb.referralType && Number(rb.referralValue) === 0;
        setRefNone(none); setRefOwn(!!rb.referralType && !none); setRefType(rb.referralType ?? "percent"); setRefValue(rb.referralValue != null && !none ? String(Number(rb.referralValue)) : ""); setRefRateTouched(false); }
      setProgramType(d[0]?.programType ?? ""); setPackageId(b.program?.id ?? ""); setDays(d); daysBefore.current = d;
      setKept((b.costEntries ?? []) as CostEntry[]); setRefresh(new Set());
      // Rent from rented gear is added again from the shifts, so only keep the rest as "extra"
      let rented = 0;
      for (const day of d) for (const s of day.shifts) for (const a of s.assignments) if (a.setup === "rented" && a.rental?.paidBy !== "member") rented += a.rental?.amount ?? 0;
      // Travel and food written for each place are inside the Transport and Other totals; the boxes show only the rest.
      const placeTravel = d.reduce((n, day) => n + (Number(day.travelCost) || 0), 0), placeFood = d.reduce((n, day) => n + (Number(day.foodCost) || 0), 0);
      setMoney({
        total: String(Number(b.totalAmount) || ""), discount: String(Number(b.discountAmount) || ""), advance: String(Number(b.advanceAmount) || ""),
        method: "cash", transport: String(Math.max(0, Number(b.transportCost) - placeTravel) || ""), album: String(Number(b.albumCost) || ""),
        equipExtra: String(Math.max(0, Number(b.equipCost) - rented) || ""), other: String(Math.max(0, Number(b.otherCost) - placeFood) || ""),
      });
      setPlaceCostsOpen(placeTravel + placeFood > 0);
      setNotes(b.internalNotes ?? ""); setTeamNote(b.teamNotes ?? "");
      editorsBefore.current = null;
    } else {
      const dr = initialDraft;
      setReferrer(null); setRefTouched(false); setOfferNo(null);
      setRefOwn(false); setRefNone(false); setRefType("percent"); setRefValue(""); setRefRateTouched(false);
      setClient(initialClient ?? null); setEventName(dr?.eventName ?? ""); setNameTouched(!!dr?.eventName); setProgramType(""); setSide(null); setPackageId("");
      setDays((dr?.dates ?? []).filter(Boolean).map(date => ({ ...makeDay(""), date, location: dr?.location ?? "" })));
      setKept([]); setRefresh(new Set()); setEditors([]); editorsBefore.current = []; daysBefore.current = []; setNotes(dr?.notes ?? ""); setTeamNote(""); setPlaceCostsOpen(false);
      setMoney({ total: dr?.total ? String(dr.total) : "", discount: "", advance: "", method: "cash", transport: "", album: "", equipExtra: "", other: "" });
      // An unfinished program kept earlier: carry on with it, or start a new one.
      apiFetch(`${API}/drafts/program`).then(r => (r.ok ? r.json() : null)).then(async d => {
        if (!alive || !d?.data) return;
        const name = String(d.data.eventName || "").trim() || [d.data.client?.firstName, d.data.client?.lastName].filter(Boolean).join(" ") || "No name yet";
        const when = d.updatedAt ? `${fmtDate(d.updatedAt)}, ${new Date(d.updatedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : "";
        if (!resume && !(await askConfirm({
          title: "Continue your unfinished program?", message: `${name}${when ? ` — saved ${when}` : ""}.\nStarting a new one replaces it once you begin typing.`,
          confirmLabel: "Continue", cancelLabel: "Start new",
        }))) return;
        if (alive) applyDraft(d.data);
      }).catch(() => {});
    }
    return () => { alive = false; };
  }, [open, initialBooking, initialClient, initialDraft]); // eslint-disable-line react-hooks/exhaustive-deps

  const savedEditors = ofEditors.busy ? null : ofEditors.data;
  // After the form is filled: the picks start from the editors as they are saved.
  useEffect(() => {
    if (!open || !savedEditors) return;
    editorsBefore.current = savedEditors.map(r => ({ userId: r.userId, role: r.role, sent: r.submissions?.length ?? 0 }));
    setEditors(savedEditors.map(r => ({ userId: r.userId, role: r.role })));
  }, [open, savedEditors, initialBooking]);

  // Who is busy on each date
  useEffect(() => {
    if (!open) return;
    for (const d of days) {
      if (!d.date || busy[d.date]) continue;
      const qs = new URLSearchParams({ date: d.date }); if (initialBooking) qs.set("excludeBookingId", initialBooking.id);
      apiFetch(`${API}/bookings/busy-members?${qs}`).then(r => r.ok ? r.json() : null).then(x => x && setBusy(b => ({ ...b, [d.date]: x.busyMemberIds ?? [] }))).catch(() => {});
    }
  }, [days, open]); // eslint-disable-line react-hooks/exhaustive-deps

  // Program type on every day; bill from shifts + prices
  const typedDays = useMemo(() => days.map(d => ({ ...d, programType: programType || undefined })), [days, programType]);
  // A saved program keeps its prices while its type is the same: a price changed later on somebody's profile is only offered.
  const savedType = initialBooking?.eventDays?.[0]?.programType ?? "";
  const savedBill = useMemo(() => (initialBooking && savedType === programType ? (initialBooking.costEntries ?? []) : []), [initialBooking, savedType, programType]);
  const bill = useMemo(() => buildBill({ days: typedDays, team, studioRates: studio.studioRates, payMode: studio.payMode, keep: kept, editors, saved: savedBill, refresh }),
    [typedDays, team, studio, kept, editors, savedBill, refresh]);

  const typeName = studio.workTypes.find(w => w.id === programType)?.name ?? "";
  const clientName = client ? fullName(client) : fullName({ firstName: newClient.firstName, lastName: newClient.lastName });
  // Suggest a name until the user types one
  useEffect(() => {
    if (nameTouched || draftNamed.current) return;
    const first = clientName.split(" ")[0];
    setEventName(first && typeName ? `${first}'s ${typeName.replace(/^(Muslim|Sanatani|Hindu) /, "")}` : first ? `${first}'s program` : "");
  }, [clientName, typeName, nameTouched]);

  /** The parts (days) a program type usually has; none → one day named after the type. */
  const partsOf = (typeId: string) => {
    const w = studio.workTypes.find(x => x.id === typeId);
    if (!w) return [] as string[];
    const ev = (w.events ?? []).map(e => e.name);
    if (ev.length) return ev;
    // Older settings: a shift template with the same id or name
    const t = studio.shiftTemplates.find(x => x.id === w.id || x.name.toLowerCase() === w.name.toLowerCase());
    return t ? t.shifts.map(x => x.name) : [w.name];
  };
  const parts = programType ? partsOf(programType) : [];
  const missingParts = parts.filter(n => !days.some(d => d.eventType.trim().toLowerCase() === n.toLowerCase()));
  // A new day starts without a shift: you pick from the studio's shifts that are on (Settings → Programs → Shifts).
  const toShift = (s: StudioShift) => ({ id: uid(), label: s.name, start: s.start ?? undefined, end: s.end ?? undefined, assignments: [] });
  const makeDay = (eventType: string, location = "", mapUrl?: string): EventDay => ({ id: uid(), eventType, date: "", location, mapUrl, shifts: [] });
  const untouched = (ds: EventDay[]) => ds.every(d => !d.date && !d.location.trim() && d.shifts.every(x => x.assignments.length === 0));

  /**
   * Pick a package: its price, program type and days fill in.
   * Days only replace the list while it is still untouched; otherwise missing ones are added.
   */
  function choosePackage(id: string) {
    setPackageId(id);
    const p = pkgs.find(x => x.id === id);
    if (!p) return;
    if (p.basePrice) setMoney(m => ({ ...m, total: String(p.basePrice) }));
    const w = p.category ? studio.workTypes.find(x => x.name.toLowerCase() === p.category!.trim().toLowerCase()) : undefined;
    if (w && !programType) setProgramType(w.id);
    // A team for each day: the package brings its days, places, shifts and the seats each shift needs.
    const plan = p.dayPlan?.days ?? [];
    if (plan.length) {
      const fromPlan = (loc: string, mapUrl?: string): EventDay[] => plan.flatMap(pd => pd.places.map((pl, k) => ({
        id: uid(), eventType: dayName(pd.name), date: "", location: k === 0 ? loc : "", mapUrl: k === 0 ? mapUrl : undefined,
        side: pl.side ?? undefined,
        shifts: pl.shifts.map(sh => ({ id: uid(), label: sh.label, start: sh.start ?? undefined, end: sh.end ?? undefined, assignments: [], needs: sh.crew.filter(c => c.count > 0).map(c => ({ role: c.role, ...(c.level ? { level: c.level } : {}), count: c.count })) })),
      })));
      const key = (d: EventDay) => `${d.eventType.trim().toLowerCase()}|${d.side === "bride" || d.side === "groom" ? d.side : ""}`;
      setDays(ds => {
        if (untouched(ds)) return fromPlan(ds[0]?.location ?? "", ds[0]?.mapUrl);
        // Days already filled in stay as they are; a day that has no shift yet takes the package's shifts and seats.
        const fresh = fromPlan("");
        const byName = new Map(fresh.map(d => [d.eventType.trim().toLowerCase(), d]));
        const kept = ds.map(d => {
          const f = fresh.find(x => key(x) === key(d)) ?? (d.side === "bride" || d.side === "groom" ? undefined : byName.get(d.eventType.trim().toLowerCase()));
          return f && !d.shifts.length && fresh.filter(x => x.eventType.trim().toLowerCase() === d.eventType.trim().toLowerCase()).length === 1 ? { ...d, shifts: f.shifts } : d;
        });
        const have = new Set(kept.map(d => d.eventType.trim().toLowerCase()));
        return [...kept, ...fresh.filter(d => !have.has(d.eventType.trim().toLowerCase()))];
      });
      return;
    }
    const names = (p.eventTypesIncluded ?? []).map(dayName).filter(Boolean);
    if (!names.length) return;
    setDays(ds => {
      if (untouched(ds)) return names.map(n => makeDay(n, ds[0]?.location ?? "", ds[0]?.mapUrl));
      const have = new Set(ds.map(d => d.eventType.trim().toLowerCase()));
      return [...ds, ...names.filter(n => !have.has(n.toLowerCase())).map(n => makeDay(n, ds[ds.length - 1]?.location ?? "", ds[ds.length - 1]?.mapUrl))];
    });
  }
  /** Offered packages, plus the one this program already uses even if it is hidden now. */
  const offered = pkgs.filter(p => p.isActive !== false || p.id === packageId);
  /** The chosen type's packages first, then the rest by type (Faisal 2-DEC and 10-DEC-2026): lib/package-groups.ts. */
  const chosenPkg = pkgs.find(p => p.id === packageId);
  const pkgOption = (p: Package) => <option key={p.id} value={p.id}>{p.name}{p.basePrice ? ` — ${formatCurrency(p.basePrice, p.currency)}` : ""}</option>;

  /** Pick a type. Days are not added by themselves — its parts show as "+ part" buttons. */
  function pickType(id: string) {
    const next = programType === id ? "" : id;
    setProgramType(next);
    // A type that has no sides (a birthday, a company event) drops the side that was picked.
    if (!typeHasSides(studio.workTypes.find(w => w.id === next))) { setSide(null); setDays(ds => ds.map(d => (d.side ? { ...d, side: undefined } : d))); }
  }
  /** Choose the program's side; a day that had picked the same one just follows the program again. */
  function chooseSide(next: Side | null) {
    setSide(next);
    setDays(ds => ds.map(d => (d.side && d.side === next ? { ...d, side: undefined } : d)));
  }
  /** "Whose side?" shows for wedding-like types, and whenever a side is already set. */
  const askSide = typeHasSides(studio.workTypes.find(w => w.id === programType)) || !!side || days.some(d => d.side);


  // ── days & shifts ──
  const setDay = (id: string, p: Partial<EventDay>) => setDays(ds => ds.map(d => d.id === id ? { ...d, ...p } : d));
  const addDay = (eventType = "") => {
    const day = makeDay(eventType, days[days.length - 1]?.location ?? "", days[days.length - 1]?.mapUrl);
    setDays(ds => [...ds, day]);
    flash(day.id);
  };
  /** One day, two places at the same time: this day becomes the bride's side and a copy (same shifts and seats, nobody on them yet) the groom's. */
  const splitDay = (id: string) => setDays(ds => ds.flatMap(d => d.id !== id ? [d] : [
    { ...d, side: "bride" },
    { ...d, id: uid(), side: "groom", location: "", mapUrl: undefined, shifts: d.shifts.map(sh => ({ ...sh, id: uid(), assignments: [] })) },
  ]));
  /** Seats of a shift that nobody is on yet, role by role. */
  const emptySeats = (sh: Shift) => shiftSeats(sh).filter(n => n.left > 0);
  const seatTotals = days.reduce((t, d) => { for (const sh of d.shifts) for (const n of shiftSeats(sh)) { t.all += n.count; t.filled += n.filled; } return t; }, { all: 0, filled: 0 });
  /** The same person at two places at the same time (two days on one date whose shifts overlap). */
  const overlap = (a: Shift, b: Shift) => a.label.trim().toLowerCase() === b.label.trim().toLowerCase() || (!!a.start && !!a.end && !!b.start && !!b.end && a.start < b.end && b.start < a.end);
  const dayTitle = (d: EventDay) => `${d.eventType || "Day"}${d.side === "bride" || d.side === "groom" ? ` · ${sideLabel(d.side)}` : ""}`;
  const twoPlaces = days.flatMap((d, i) => days.slice(i + 1).filter(o => !!d.date && o.date === d.date).flatMap(o =>
    d.shifts.flatMap(sa => o.shifts.filter(sb => overlap(sa, sb)).flatMap(sb =>
      sa.assignments.filter(a => sb.assignments.some(b => b.id === a.id)).map(a => ({ id: a.id, a: dayTitle(d), b: dayTitle(o), shift: sa.label }))))))
    .filter((c, i, all) => all.findIndex(x => x.id === c.id && x.a === c.a && x.b === c.b) === i);
  const [placeCostsOpen, setPlaceCostsOpen] = useState(false);
  const [flashId, setFlashId] = useState<string | null>(null);
  const flash = (id: string) => {
    setFlashId(id);
    setTimeout(() => document.getElementById(`day-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 60);
    setTimeout(() => setFlashId(f => (f === id ? null : f)), 1600);
  };
  const addPart = (n: string) => {
    // Keep the type's order: put the part before the first later part that is already there.
    const order = parts.map(x => x.toLowerCase());
    const day = makeDay(n, days[days.length - 1]?.location ?? "", days[days.length - 1]?.mapUrl);
    setDays(ds => {
      const at = ds.findIndex(d => order.indexOf(d.eventType.trim().toLowerCase()) > order.indexOf(n.toLowerCase()));
      return at < 0 ? [...ds, day] : [...ds.slice(0, at), day, ...ds.slice(at)];
    });
    flash(day.id);
  };
  const addShift = (dayId: string, s: StudioShift) => setDays(ds => ds.map(d => d.id === dayId && !d.shifts.some(x => x.label === s.name) ? { ...d, shifts: [...d.shifts, toShift(s)] } : d));
  const setShift = (dayId: string, shiftId: string, p: Partial<{ start: string; end: string }>) =>
    setDays(ds => ds.map(d => d.id !== dayId ? d : { ...d, shifts: d.shifts.map(s => s.id === shiftId ? { ...s, ...p } : s) }));
  const [timeOpen, setTimeOpen] = useState<string | null>(null);
  /** The shift Save stopped at because it has no time: its message shows right under the time boxes. */
  const [timeMissing, setTimeMissing] = useState<string | null>(null);
  const [vat, setVat] = useState<{ pct: number; label: string } | null>(null);
  const [mapOpen, setMapOpen] = useState<string | null>(null);
  const removeShift = (dayId: string, shiftId: string) => setDays(ds => ds.map(d => d.id === dayId ? { ...d, shifts: d.shifts.filter(s => s.id !== shiftId) } : d));
  const removePerson = (slot: SlotRef, a: ShiftAssignment) => setDays(ds => ds.map(d => d.id !== slot.dayId ? d : { ...d, shifts: d.shifts.map(s => s.id !== slot.shiftId ? s : { ...s, assignments: s.assignments.filter(x => !(x.id === a.id && x.role === a.role)) }) }));
  /**
   * "Same team as Holud": for a shift with nobody yet, the team of another day to copy in one press.
   * Looks at the day just before first, then the other days. In that day: the shift with the same
   * name, or its only shift that has people.
   */
  function teamSource(dayId: string, shift: Shift): { day: string; shift: string; people: ShiftAssignment[] } | null {
    const i = days.findIndex(d => d.id === dayId);
    if (i < 0 || shift.assignments.length) return null;
    const order = [...days.slice(0, i).reverse(), ...days.slice(i + 1)];
    for (const d of order) {
      const withPeople = d.shifts.filter(s => s.assignments.length);
      const src = withPeople.find(s => s.label.trim().toLowerCase() === shift.label.trim().toLowerCase()) ?? (withPeople.length === 1 ? withPeople[0] : null);
      if (src) return { day: d.eventType?.trim() || `Day ${days.indexOf(d) + 1}`, shift: src.label, people: src.assignments };
    }
    return null;
  }
  /** Put that team on this shift: same people, roles, gear and so the same prices. */
  const copyTeam = (slot: SlotRef, people: ShiftAssignment[]) => setDays(ds => ds.map(d => d.id !== slot.dayId ? d : {
    ...d, shifts: d.shifts.map(s => s.id !== slot.shiftId ? s : { ...s, assignments: people.map(a => {
      const c = JSON.parse(JSON.stringify(a)) as ShiftAssignment;
      // A seat level ("Senior Photographer") only stays when this shift has a seat with that level too.
      if (c.level && !(s.needs ?? []).some(n => n.role === c.role && n.level === c.level)) delete c.level;
      return c;
    }) }),
  }));
  function savePerson(a: ShiftAssignment, slots: SlotRef[], replace?: { slot: SlotRef; a: ShiftAssignment }) {
    if (quick.current === "waiting") quick.current = "save";
    setDays(ds => ds.map(d => ({ ...d, shifts: d.shifts.map(s => {
      let list = s.assignments;
      if (replace && replace.slot.dayId === d.id && replace.slot.shiftId === s.id) list = list.filter(x => !(x.id === replace.a.id && x.role === replace.a.role));
      if (slots.some(sl => sl.dayId === d.id && sl.shiftId === s.id)) list = [...list.filter(x => !(x.id === a.id && x.role === a.role)), a];
      // One team lead for a day (at one place): making this person the lead takes it from anyone else there.
      if (a.lead && slots.some(sl => sl.dayId === d.id)) list = list.map(x => (x.id === a.id ? x : x.lead ? { ...x, lead: undefined } : x));
      return { ...s, assignments: list };
    }) })));
  }

  // ── bill edits (stored as kept entries; buildBill merges them back) ──
  function patchEntry(memberId: string, fn: (lines: BillLine[]) => BillLine[]) {
    const e = bill.entries.find(x => x.memberId === memberId);
    if (!e) return;
    setKept(k => [...k.filter(x => x.memberId !== memberId), { ...e, lines: fn(e.lines ?? []) }]);
  }
  const editLine = (mid: string, lid: string, amount: number) => patchEntry(mid, ls => ls.map(l => l.id === lid ? { ...l, amount, edited: l.auto ? true : l.edited, ...(l.auto ? { typedQty: l.qty, typedPrice: l.unitPrice } : {}) } : l));
  /** Back to the amount worked out from the price. */
  const countAgain = (mid: string, lid: string) => patchEntry(mid, ls => ls.map(l => l.id === lid ? { ...l, edited: undefined, typedQty: undefined, typedPrice: undefined, parts: undefined, partsFor: undefined } : l));
  /** How many times one price counts. The first other price takes the place of one shift; with nothing left it counts by itself again. */
  function setPart(mid: string, line: BillLine, c: Omit<PayPart, "n">, n: number) {
    const shifts = typedDays.reduce((s, d) => s + d.shifts.reduce((x, sh) => x + sh.assignments.filter(a => a.id === mid && line.key === `work|${a.role}|${a.setup ?? "own"}`).length, 0), 0) || 1;
    const now = payParts(mid, line), first = !line.parts && !c.main;
    const next = now.map(p => samePart(p, c) ? { ...p, n: Math.max(0, n) } : first && p.main ? { ...p, n: Math.max(0, p.n - 1) } : p);
    patchEntry(mid, ls => ls.map(l => l.id === line.id ? { ...l, edited: undefined, typedQty: undefined, typedPrice: undefined, ...(next.some(p => p.n > 0) ? { parts: next, partsFor: shifts } : { parts: undefined, partsFor: undefined }) } : l));
  }
  /** Every price that can be picked on a line, with how many times it counts now. */
  const payParts = (mid: string, line: BillLine): PayPart[] => {
    const all = bill.choices[`${mid}|${line.key}`] ?? [], picked = line.parts ?? [];
    return [...all.map(c => ({ ...c, price: picked.find(p => samePart(p, c))?.price ?? c.price, n: picked.length ? picked.find(p => samePart(p, c))?.n ?? 0 : c.main ? line.qty ?? 1 : 0 })), ...picked.filter(p => p.n > 0 && !all.some(c => samePart(c, p)))];
  };
  const renameLine = (mid: string, lid: string, label: string) => patchEntry(mid, ls => ls.map(l => l.id === lid ? { ...l, label } : l));
  const removeLine = (mid: string, lid: string) => patchEntry(mid, ls => ls.filter(l => l.id !== lid));
  const addLine = (mid: string, kind: "extra" | "deduction") => patchEntry(mid, ls => [...ls, { id: uid(), kind, label: kind === "extra" ? "Extra (bonus, transport, food…)" : "Cut (advance taken…)", amount: 0 }]);

  // ── totals ──
  const total = num(money.total), discount = num(money.discount), advance = num(money.advance);
  const net = total - discount;
  // What the client pays = total − discount + VAT (same sum as the server and the invoice). Profit leaves VAT out.
  const tax = vat ? Math.round(Math.max(0, net) * vat.pct) / 100 : 0;
  const payable = Math.round((Math.max(0, net) + tax) * 100) / 100;
  const paidSoFar = isEdit ? Number(initialBooking?.paidAmount ?? 0) : advance + linkedPaid;
  const due = payable - paidSoFar;
  // An inquiry or a quote is not owed yet, a cancelled program not any more (lib/program-money.ts).
  const early = isEdit && notBooked(initialBooking?.status), off = isEdit && calledOff(initialBooking?.status);
  const dueName = early ? "Left to pay if booked" : "Balance due", owed = off ? 0 : Math.max(0, due), dueTone = early ? undefined : owed > 0 ? "red" as const : "green" as const;
  // A finished program's team bill is locked: show what was saved, unless the owner unlocks it.
  const billLocked = isEdit && BILL_LOCKED_STATUSES.includes(initialBooking?.status ?? "") && !unlocked;
  const entries = billLocked ? kept : bill.entries;
  // Opened from "Pay not set": go to that person's amount once the editors and prices have loaded.
  const payJumped = useRef<string | null>(null);
  useEffect(() => {
    if (!open || !payFor) { payJumped.current = null; return; }
    if (payJumped.current === payFor) return;
    const e = entries.find(x => x.memberId === payFor);
    if (e) setOpenBill(e.id);
    // The line without an amount, else the editing line, else the person (a locked bill shows only the section).
    const work = (e?.lines ?? []).filter(l => l.role === "photo_editor" || l.role === "video_editor");
    const line = work.find(l => !Number(l.amount)) ?? work[0];
    const t = setTimeout(() => {
      payJumped.current = payFor;
      jumpToField(line && !billLocked ? `pay-line-${line.id}` : e ? `pay-${e.id}` : "teamPay", { tone: "info", toMessage: false, focus: !!line && !billLocked });
    }, e && line ? 600 : 2500);
    return () => clearTimeout(t);
  }, [open, payFor, entries, billLocked]);
  const teamCost = entries.reduce((s, e) => s + Number(e.totalBill || 0), 0);
  const equip = bill.rentedFromOutside + num(money.equipExtra);
  // Travel and food written for each place (kept on the day) count in Transport and Other.
  const placeTravel = days.reduce((n, d) => n + (Number(d.travelCost) || 0), 0), placeFood = days.reduce((n, d) => n + (Number(d.foodCost) || 0), 0);
  const otherCosts = num(money.transport) + placeTravel + num(money.album) + equip + num(money.other) + placeFood;
  // Expenses entered in Accounts for this program (read only here; Faisal 22-DEC-2026).
  const spentFromAccounts = isEdit ? Number((initialBooking as { spentCost?: number | string } | null | undefined)?.spentCost ?? 0) : 0;
  const profit = net - teamCost - otherCosts - spentFromAccounts;
  const people = new Set(days.flatMap(d => d.shifts.flatMap(s => s.assignments.map(a => a.id)))).size;
  const datedDays = days.filter(d => d.date).sort((a, b) => a.date.localeCompare(b.date));
  const dateKey = [...new Set(datedDays.map(d => d.date.slice(0, 10)))].join(",");
  const ownId = initialBooking?.id;
  const onDates = useAvailability(open && warnClash && dateKey ? dateKey.split(",") : []);
  const clashes = (onDates.data?.dates ?? []).map(x => ({ date: x.date, names: x.programs.filter(p => p.id !== ownId).map(p => p.name) })).filter(x => x.names.length);

  // Ask again a moment after the days, shifts or people change.
  const checkKey = JSON.stringify(days.map(d => [d.id, d.date, d.shifts.map(s => [s.id, s.label, s.start, s.end, s.assignments.map(a => [a.id, a.setup, (a.gear ?? []).map(g => `${g.ownerId}:${g.itemId ?? ""}`)])])]));
  useEffect(() => {
    if (!open) { setGearCheck(null); return; }
    let live = true;
    const t = setTimeout(() => {
      apiFetch(`${API}/equipment/check`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ days, excludeBookingId: ownId }) })
        .then(r => (r.ok ? r.json() : null)).then(d => { if (live && d) setGearCheck(d); }).catch(() => {});
    }, 500);
    return () => { live = false; clearTimeout(t); };
  }, [open, checkKey, ownId]); // eslint-disable-line react-hooks/exhaustive-deps

  const step1 = !!client || (clientMode === "new" && !!newClient.firstName.trim() && !!newClient.phone.trim());
  const step2 = !!eventName.trim();
  const step3 = days.length > 0 && days.every(d => d.date);
  const step4 = total > 0;

  // Quick seat fill: open the picker for that seat once the program's days are in the form…
  useEffect(() => {
    if (!open || !seat || quick.current !== "idle" || assign.open) return;
    if (!days.some(d => d.id === seat.dayId && d.shifts.some(s => s.id === seat.shiftId))) return;
    quick.current = "waiting";
    setAssign({ open: true, start: seat, editing: null });
  }, [open, seat, days]); // eslint-disable-line react-hooks/exhaustive-deps
  // …and save the program as soon as the person is added.
  useEffect(() => {
    if (quick.current !== "save") return;
    quick.current = "done"; // once per opening
    void submit();
  }, [days]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!open) quick.current = "idle"; }, [open]);

  async function submit() {
    setError("");
    const stop = (msg: string, field?: string) => { setError(msg); jumpToField(field); };
    const wait = needs.find(x => x.needed && !came.has(x.key) && x.s.status !== 403);
    if (wait) return stop(wait.s.state === "error" ? `Did not load: ${wait.name}. Load it again at the top of the form, then save.` : `Still loading: ${wait.name}. Save again in a moment.`);
    if (isEdit && !editorsBefore.current && editors.length) return stop("Did not load: editors of this program. Load it again at the top of the form, then pick.");
    if (!step1) return stop("Pick a client, or add a new one with name and phone.", clientMode === "new" ? undefined : "client");
    if (!step2) return stop("Give the program a name.", "eventName");
    if (!days.length) return stop("Add at least one day.", "days");
    if (!step3) { const d = days.find(x => !x.date); return stop("Every day needs a date.", d ? `day-date-${d.id}` : "days"); }
    // Every shift needs a time, so nobody can be put on two programs at once by mistake (Faisal 22-DEC-2026).
    // A shift named like one in Settings → Shifts takes that usual time.
    for (const d of days) for (const sh of d.shifts) {
      const usual = studio.shifts.find(x => x.name.trim().toLowerCase() === sh.label.trim().toLowerCase());
      if ((sh.start && sh.end) || (!sh.start && !sh.end && usual?.start && usual?.end)) continue;
      setTimeOpen(sh.id);
      setTimeMissing(sh.id);
      return stop(`Give the ${sh.label || "shift"} on ${d.date ? fmtDate(d.date) : d.eventType || "this day"} a start and end time.`, `shift-time-${sh.id}`);
    }
    if (!step4) return stop("Write the price.", "total");
    if (looseList.length > 0 && linkChoice === undefined) return stop(`Say whether ${looseList.length === 1 ? looseList[0].invoiceNumber : "one of the invoices"} is for this program.`, "client");
    if (!isEdit && advance > payable) return stop("Advance can't be more than the total.", "advance");
    // Someone works for ৳0 because no price is set for this kind of work or program type.
    if (!billLocked) {
      const zero = bill.entries.filter(e => e.memberId && (e.lines ?? []).some(needsPrice));
      if (zero.length) {
        setOpenBill(zero[0].id);
        jumpToField(`pay-${zero[0].id}`);
        const names = zero.map(e => e.memberName).filter(Boolean).join(", ");
        const go = await askConfirm({
          title: "Price missing",
          message: `${names} ${zero.length === 1 ? "has" : "have"} no price for this work, so the pay is ${formatCurrency(0)}. Type the amount in Team pay, or save with ${formatCurrency(0)}.`,
          confirmLabel: `Save with ${formatCurrency(0)}`, cancelLabel: "Add the price",
        });
        if (!go) { jumpToField(`pay-${zero[0].id}`); return; }
      }
    }
    // Who is told by this save: the client, the team and the editors in one list, all ticked (Faisal 25-DEC-2026).
    // Nobody's tick, no email. Everything goes at once with the save.
    let quiet = "", clientQ = "", teamQ = "";
    const before = editorsBefore.current;
    if (before && !(await confirmLostWork(before, editors, {
      nameOf: id => fullName(team.find(x => x.id === id)), sentBy: e => before.find(x => x.userId === e.userId && x.role === e.role)?.sent ?? 0,
    }))) return;
    {
      let forClient: WhoRow | null = null, newDate = false;
      if (!isEdit) {
        // A new program is Confirmed: the client gets the confirmation (and the advance receipt).
        const to = client ? client.email : newClient.email.trim() || null;
        forClient = await clientRow(advance > 0 ? ["sendBookingConfirmation", "sendPaymentReceipt"] : "sendBookingConfirmation", { to, name: clientName });
      } else {
        // The date of a booked program changed: the client can be told the new one (Faisal 24-DEC-2026).
        const dates = (ds: EventDay[]) => ds.map(d => (d.date || "").slice(0, 10)).filter(Boolean).sort();
        const was = dates(daysBefore.current), now = dates(days);
        const booked = !["inquiry", "quote_sent", "cancelled", "refunded"].includes(initialBooking?.status ?? "");
        if (client && booked && initialBooking?.client?.id === client.id && now.length && was.join() !== now.join() && now[now.length - 1] >= todayStr()) {
          forClient = await newDateRow({ to: client.email, name: clientName, now: [...new Set(now)].map(d => fmtDate(d)).join(", ") });
          newDate = !!forClient;
        }
      }
      setSaving(true);
      const crew = (await teamMailAsks()) ? await teamRows({ bookingId: initialBooking?.id, eventDays: typedDays, coverageSide: side ?? "" }) : [];
      setSaving(false);
      if (!crew) return;
      const people = mergeRows(crew, before ? await editorRows(before, editors, { people: team, me: me?.id }) : []);
      const rows = [...(forClient ? [forClient] : []), ...people];
      if (rows.length) {
        const ticked = await askWho({ rows, save: isEdit ? "Save" : "Create" });
        if (!ticked) return;
        teamQ = teamQuery(rows, ticked);
        if (newDate && ticked.includes(CLIENT)) clientQ = "client=1";
        if (!isEdit && forClient && !ticked.includes(CLIENT)) quiet = "notify=0";
      }
    }
    setSaving(true);
    try {
      let clientId = client?.id;
      if (!clientId) {
        const made = await saveNewClient(newClient);
        if ("error" in made) { setError(made.error); return; }
        clientId = made.id;
      }
      const sorted = [...typedDays].sort((a, b) => a.date.localeCompare(b.date));
      const body = {
        clientId, programId: packageId || undefined, eventName: eventName.trim(),
        ...(refTouched || shownReferrer ? { referrerId: shownReferrer?.id ?? null } : {}),
        ...(refRateTouched ? (refNone && shownReferrer ? { referralType: "fixed", referralValue: 0 }
          : refOwn && shownReferrer && parseFloat(refValue) >= 0 ? { referralType: refType, referralValue: parseFloat(refValue) } : { referralType: null, referralValue: null }) : {}),
        eventDate: sorted[0]?.date || undefined, eventLocation: sorted[0]?.location || undefined, currency: initialBooking?.currency || pkgs.find(x => x.id === packageId)?.currency || getStudioCurrency(),
        totalAmount: total, discountAmount: discount,
        linkInvoiceId: isEdit ? undefined : linked?.id,
        advanceAmount: isEdit ? undefined : advance, advanceMethod: isEdit || !(advance > 0) ? undefined : money.method,
        advanceWalletId: isEdit || !(advance > 0) ? undefined : advanceWallet || undefined,
        transportCost: num(money.transport) + placeTravel, otherCost: num(money.other) + placeFood, albumCost: num(money.album), equipCost: equip,
        internalNotes: notes || undefined, teamNotes: teamNote.trim(), eventDays: typedDays, coverageSide: side ?? "",
        ...(billLocked ? {} : { costEntries: bill.entries.filter(e => e.memberName || e.totalBill), ...(unlocked ? { unlockBill: true } : {}) }),
        ...(isEdit ? {} : { status: "confirmed" }),
      };
      const qs = [quiet, teamQ].filter(Boolean).join("&");
      const editQs = [teamQ, clientQ].filter(Boolean).join("&");
      const url = isEdit ? `${API}/bookings/${initialBooking!.id}${editQs ? `?${editQs}` : ""}` : `${API}/bookings${qs ? `?${qs}` : ""}`;
      const r = await apiFetch(url, { method: isEdit ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const d = await r.json();
      if (!r.ok) { setError(Array.isArray(d.message) ? d.message[0] : d.message || "Couldn't save the program."); return; }
      const id = isEdit ? initialBooking!.id : d.id;
      // Only when the editors loaded and changed: an unloaded list would take every editor off (and delete their work).
      const ch = before ? editorChanges(before, editors) : null;
      if (id && ch && (ch.added.length || ch.removed.length)) await apiFetch(`${API}/bookings/${id}/editors${teamQ ? `?${teamQ}` : ""}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ editors }) }).catch(() => {});
      notify(!isEdit ? "Program created" : d.clientEmailed ? "Saved, new date emailed" : "Program saved");
      if (!isEdit) await dropDraft(); // it is a real program now
      onSaved(); onClose();
    } catch { setError("Something went wrong. Please try again."); }
    finally { setSaving(false); }
  }

  if (!open) return null;
  const assignDay = days.find(d => d.id === (assign.editing?.slot.dayId ?? assign.start?.dayId));

  const summary = (
    <Card className="p-5">
      <p className="text-[13px] font-bold text-[#6B6680]">Summary</p>
      <p className="mt-1 text-[17px] font-extrabold text-[#17151F] leading-tight truncate">{eventName || "New program"}</p>
      <p className="text-xs text-[#6B6680] truncate">{[clientName, typeName].filter(Boolean).join(" · ") || "—"}</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        <span className="h-6 px-2.5 rounded-full bg-[#F5F3FA] text-[12px] font-semibold text-[#4A4658] inline-flex items-center gap-1"><Calendar className="w-3 h-3" />{dayCount(days)} day{dayCount(days) === 1 ? "" : "s"}</span>
        <span className="h-6 px-2.5 rounded-full bg-[#F5F3FA] text-[12px] font-semibold text-[#4A4658] inline-flex items-center gap-1"><Users className="w-3 h-3" />{people} {people === 1 ? "person" : "people"}</span>
        {datedDays[0] && <span className="h-6 px-2.5 rounded-full bg-[#FDECEF] text-[12px] font-semibold text-[#C2304F] inline-flex items-center">{fmtDate(datedDays[0].date)}{datedDays.length > 1 ? ` – ${fmtDate(datedDays[datedDays.length - 1].date)}` : ""}</span>}
      </div>
      <div className="mt-4 space-y-1.5 text-sm">
        {/* Price → Discount → Total, the same words as the program page and the invoice (Faisal 21-DEC-2026) */}
        <Row l="Price" v={formatCurrency(total)} />
        {discount > 0 && <Row l="Discount" v={`− ${formatCurrency(discount)}`} />}
        {discount > 0 && !(vat && tax > 0) && <Row l="Total" v={formatCurrency(payable)} />}
        {vat && tax > 0 && <Row l={`${vat.label} ${vat.pct}%`} v={`+ ${formatCurrency(tax)}`} />}
        {vat && tax > 0 && <Row l="Total" v={formatCurrency(payable)} />}
        <Row l={isEdit ? "Paid so far" : "Advance"} v={formatCurrency(paidSoFar)} />
        <Row l={dueName} v={formatCurrency(owed)} strong tone={dueTone} />
      </div>
      <div className="mt-4 pt-3 border-t border-[#EEEBF4] space-y-1.5 text-sm">
        {/* From what the client pays to the profit: the VAT goes to the government, so it is taken off first. */}
        {vat && tax > 0 && <Row l="Client pays" v={formatCurrency(payable)} />}
        {vat && tax > 0 && <Row l={`${vat.label} (goes to the government)`} v={`− ${formatCurrency(tax)}`} />}
        <Row l="Team pay" v={`− ${formatCurrency(teamCost)}`} />
        {equip > 0 && <Row l="Equipment rent" v={`− ${formatCurrency(equip)}`} />}
        {otherCosts - equip > 0 && <Row l="Other costs" v={`− ${formatCurrency(otherCosts - equip)}`} />}
        {spentFromAccounts > 0 && <Row l="Paid from Accounts" v={`− ${formatCurrency(spentFromAccounts)}`} />}
        <Row l={early ? "Estimated profit" : "Profit"} v={formatCurrency(profit)} strong tone={profit >= 0 ? "green" : "red"} sub={net > 0 ? `${Math.round((profit / net) * 100)}%` : undefined} />
        {profit < 0 && net > 0 && <p role="note" className="text-[12.5px] text-[#9C2340] bg-[#FDECEF] rounded-[10px] px-3 py-2 mt-1">Costs are more than the price: a loss of {formatCurrency(-profit)}.</p>}
      </div>
    </Card>
  );

  return (
    <>
      <div className="sp-backdrop z-40" onClick={requestClose} />
      <div role="dialog" aria-modal="true" aria-label={isEdit ? "Edit program" : "New program"} className="sp-drawer z-50 sm:max-w-[1100px] flex flex-col bg-[#F5F3FA]"
        data-sp-own-guard={dirty ? "dirty" : ""} onPointerDownCapture={touch} onKeyDownCapture={touch}>
        <div className="flex items-center gap-3 px-5 pt-5 pb-3">
          <Tile icon={Camera} color="deep" size={40} />
          <div className="flex-1 min-w-0">
            <h2 className="text-[20px] font-extrabold tracking-[-0.02em] text-[#17151F] leading-tight">{isEdit ? "Edit program" : "New program"}</h2>
            <p className="text-[13px] text-[#6B6680] truncate">{isEdit ? initialBooking?.bookingNumber : "Fill top to bottom — the total adds up as you go."}</p>
          </div>
          <button type="button" onClick={requestClose} aria-label="Close" className="w-9 h-9 flex items-center justify-center rounded-full bg-white hover:bg-[#EEEBF4] text-[#6B6680]"><X className="w-4 h-4" /></button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 sm:px-5 pb-6">
          <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-6">
            <div className="min-w-0">
              {error && <div role="alert" className="mb-4 px-4 py-3 rounded-[14px] bg-[#FDECEF] text-[#8A2340] text-sm font-medium">{error}</div>}
              {lost.length > 0 && (
                <div role="alert" className="mb-4 rounded-[16px] bg-white divide-y divide-[#EEEBF4]">
                  {lost.map(x => (
                    <div key={x.key} className="flex items-center gap-3 px-4 py-2.5">
                      <p className="flex-1 min-w-0 text-[13.5px] text-[#4A4658]">Did not load: <b className="text-[#17151F]">{x.name}</b></p>
                      <button type="button" onClick={x.s.retry} aria-label={`Load again: ${x.name}`} className="h-10 px-4 rounded-full bg-[#F1EFF6] hover:bg-[#E8E4F2] text-[13px] font-semibold text-[#17151F] inline-flex items-center gap-1.5 flex-shrink-0"><RotateCw className="w-3.5 h-3.5" aria-hidden />Load again</button>
                    </div>
                  ))}
                </div>
              )}

              <Section n={1} title="Client" done={step1} name="client">
                <ClientPicker client={client} onPick={c => setClient(c)} mode={clientMode} setMode={setClientMode} newClient={newClient} setNewClient={setNewClient} />
                {looseList.length > 0 && client && (
                  <LooseInvoiceCard list={looseList} clientName={[client.firstName, client.lastName].filter(Boolean).join(" ")} choice={linkChoice}
                    onChoose={id => setLinkPick(id === undefined ? null : { clientId: client.id, id })} />
                )}
                <div className="mt-3">
                  {refOffer && (
                    <div className="mb-2.5 flex flex-wrap items-center gap-2 rounded-[14px] bg-[#EEE8FD] px-3.5 py-2.5 text-[13.5px] text-[#4A3A9A]">
                      <span className="flex-1 min-w-[200px]"><b>{refOffer.name}</b> referred this client. Did they bring this program too?</span>
                      <button type="button" onClick={() => { setReferrer(refOffer); setRefTouched(true); }} className="h-8 px-3 rounded-full bg-[#7D5CEF] text-white text-[13px] font-semibold">Yes, add</button>
                      <button type="button" onClick={() => setOfferNo(known?.clientId ?? null)} className="h-8 px-3 rounded-full bg-white text-[#4A4658] text-[13px] font-semibold">No</button>
                    </div>
                  )}
                  <ReferrerPicker label="Reference" value={shownReferrer}
                    onChange={r => { setReferrer(r); setRefTouched(true); }} hint="Optional. A team member, a client or anyone else who sent this client to you." />
                  {refRules?.pay && shownReferrer && (
                    <div className="mt-2.5 rounded-[14px] bg-[#F5F3FA] px-3.5 py-3">
                      <p className="text-[13px] font-semibold text-[#4A4658] mb-2">Referral pay for {shownReferrer.name}</p>
                      <div className="flex flex-wrap items-center gap-2">
                        <button type="button" aria-pressed={!refOwn && !refNone} onClick={() => { setRefOwn(false); setRefNone(false); setRefRateTouched(true); }}
                          className={cn("h-9 px-3.5 rounded-full text-[12.5px] font-semibold", !refOwn && !refNone ? "bg-[#17151F] text-white" : "bg-white text-[#4A4658]")}>Usual</button>
                        <button type="button" aria-pressed={refOwn} onClick={() => { setRefOwn(true); setRefNone(false); setRefRateTouched(true); if (!refValue) { setRefType(refRules.rateType); setRefValue(String(refRules.rateValue)); } }}
                          className={cn("h-9 px-3.5 rounded-full text-[12.5px] font-semibold", refOwn ? "bg-[#17151F] text-white" : "bg-white text-[#4A4658]")}>For this program</button>
                        <button type="button" aria-pressed={refNone} onClick={() => { setRefNone(true); setRefOwn(false); setRefRateTouched(true); }}
                          className={cn("h-9 px-3.5 rounded-full text-[12.5px] font-semibold", refNone ? "bg-[#17151F] text-white" : "bg-white text-[#4A4658]")}>No pay</button>
                        {refOwn && (<>
                          <select aria-label="Kind of referral pay" value={refType} onChange={e => { setRefType(e.target.value as "percent" | "fixed"); setRefRateTouched(true); }} className={cn(inputCls, "w-auto h-9")}>
                            <option value="percent">% of profit</option>
                            <option value="fixed">Fixed amount</option>
                          </select>
                          <input aria-label={refType === "percent" ? "Percent of profit" : "Amount for this program"} type="number" min="0" max={refType === "percent" ? 100 : undefined}
                            value={refValue} onChange={e => { setRefValue(e.target.value); setRefRateTouched(true); }} className={cn(inputCls, "w-28 h-9 tabular-nums")} />
                        </>)}
                      </div>
                      <p className="mt-1.5 text-[12px] text-[#6B6680]">{refNone ? `${shownReferrer.name} is saved as the one who brought this program, but gets no referral pay for it.` : <>{refOwn ? "Only for this program." : `The person's own rate if they have one, else the studio's (${refRules.rateType === "percent" ? `${refRules.rateValue}% of profit` : `${refRules.rateValue} per program`}).`} {refRules.payAnytime ? "Can be paid any time." : "Can be paid once the client has paid in full."}</>}</p>
                    </div>
                  )}
                </div>
              </Section>

              <Section n={2} title="Program" sub="The type picks the right prices and the usual days" done={step2}>
                <Card>
                  <div className="p-4">
                    <p className="text-[13px] font-semibold text-[#4A4658] mb-2">Type</p>
                    {studio.workTypes.length || ofSettings.data ? <TypePicker types={studio.workTypes} value={programType} onChange={pickType} />
                      : <p className="text-[13px] text-[#6B6680]">{ofSettings.state === "error" ? "The types did not load. Load them again above." : "Loading the types…"}</p>}
                  </div>
                  {askSide && (
                    <div className="p-4 border-t border-[#EEEBF4]">
                      <p className="text-[13px] font-semibold text-[#4A4658] mb-2">Whose side?</p>
                      <SidePicker value={side} onChange={chooseSide} segment />
                    </div>
                  )}
                  <div className="border-t border-[#EEEBF4] grid sm:grid-cols-[1fr_240px]">
                    <Field label="Name" required name="eventName">{id => <input id={id} value={eventName} onChange={e => { setEventName(e.target.value); setNameTouched(true); }} placeholder="e.g. Wedding at the community hall" className={inputCls} />}</Field>
                    <Field label="Package">{id => (
                      <>
                        <select id={id} value={packageId} onChange={e => choosePackage(e.target.value)}
                          className={cn(inputCls, "cursor-pointer")}>
                          <option value="">No package</option>
                          {/* The program's own package stays picked, also while the packages are not here. */}
                          {packageId && !chosenPkg && <option value={packageId}>{initialBooking?.program?.id === packageId ? initialBooking.program.name : "Its package"}</option>}
                          {!pkgs.length && ofPackages.state !== "ready" && <option value="" disabled>{ofPackages.state === "error" ? "The packages did not load" : "Loading the packages…"}</option>}
                          {packageGroups(offered, typeName, studio.workTypes.map(w => w.name)).map(g => <optgroup key={g.label} label={g.label}>{g.list.map(pkgOption)}</optgroup>)}
                        </select>
                        {chosenPkg && (
                          <button type="button" onClick={() => setPkgInfo(true)}
                            className="sp-pop-in mt-2 h-9 pl-2 pr-3.5 rounded-full bg-[#F1ECFF] hover:bg-[#E7DFFF] text-[13px] font-semibold text-[#5B3FD0] inline-flex items-center gap-1.5 active:scale-[.97] transition-transform">
                            <span className="w-6 h-6 rounded-full bg-white flex items-center justify-center"><Info className="w-3.5 h-3.5" /></span>What&apos;s included
                          </button>
                        )}
                      </>
                    )}</Field>
                    {pkgInfo && chosenPkg && <PackageSummary pkg={chosenPkg} dayName={dayName} onClose={() => setPkgInfo(false)} />}
                  </div>
                </Card>
              </Section>

              <Section n={3} title="Days & team" sub="Each day, its shifts, and who works them" done={step3 && people > 0} name="days"
                right={days.length > 0 ? <button type="button" onClick={() => addDay()} className="h-9 px-3.5 rounded-full bg-white text-[13px] font-semibold text-[#5B3FD0] inline-flex items-center gap-1.5 shadow-[0_1px_2px_rgba(22,18,40,.06)]"><Plus className="w-3.5 h-3.5" />Day</button> : undefined}>
                {onDates.state === "error" && <NotFresh what="We couldn't check if you already have a program on these dates." onRetry={onDates.retry} />}
                {clashes.length > 0 && (
                  <div role="status" className="mb-3 px-4 py-3 rounded-[14px] bg-[#FBF2FA] text-[#7A2A6C] text-[13px]">
                    <p className="font-semibold">You already have a program on {clashes.length === 1 ? "this date" : "these dates"}</p>
                    {clashes.map(c => <p key={c.date} className="mt-0.5">{fmtDate(c.date)} — {c.names.join(", ")}</p>)}
                  </div>
                )}
                {warnClash && (gearCheck?.clashes.length ?? 0) > 0 && (
                  <div role="alert" className="mb-3 px-4 py-3 rounded-[14px] bg-[#FDECEF] text-[#C2304F] text-[13px]">
                    <p className="font-semibold inline-flex items-center gap-1.5"><AlertTriangle className="w-4 h-4" />On another program at the same time</p>
                    {gearCheck!.clashes.map((c, i) => (
                      <p key={i} className="mt-0.5 text-[#17151F]"><b>{c.name}</b> — {fmtDate(c.date)}{c.shift ? `, ${c.shift}` : ""}: also on {[c.other.number, c.other.name, c.other.day].filter(Boolean).join(" · ")}{c.other.shift ? ` (${c.other.shift})` : ""}</p>
                    ))}
                    <p className="mt-1 text-[12px] text-[#6B6680]">You can still save.</p>
                  </div>
                )}
                {seatTotals.all > 0 && (
                  <div className="mb-3 rounded-[20px] bg-gradient-to-br from-[#17151F] to-[#2B2250] px-4 py-3.5 text-white shadow-[0_18px_32px_-22px_rgba(23,21,31,.9)]">
                    <div className="flex items-center gap-3">
                      <span aria-hidden className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center flex-shrink-0"><Check className="w-[18px] h-[18px]" /></span>
                      <div className="flex-1 min-w-0">
                        <p className="text-[15px] font-extrabold leading-tight">{chosenPkg ? `Set up from ${chosenPkg.name}` : "Seats from the package"}</p>
                        <p className="text-[13px] text-white/70">{seatTotals.filled >= seatTotals.all ? "Every seat has a person." : <>Days, shifts and seats are ready. Just choose the people.<Hint compact tone="dark" text="A seat is one person the package needs on one shift. Put a team member on each seat. An empty seat only warns you; you can still save." /></>}</p>
                      </div>
                      <span className="text-[20px] font-extrabold tabular-nums flex-shrink-0">{seatTotals.filled}<span className="text-[13px] font-semibold text-white/60"> of {seatTotals.all}</span></span>
                    </div>
                    <div role="progressbar" aria-label="Seats filled" aria-valuemin={0} aria-valuemax={seatTotals.all} aria-valuenow={seatTotals.filled} className="mt-3 h-2 rounded-full bg-white/15 overflow-hidden">
                      <div className="h-full rounded-full bg-gradient-to-r from-[#B9A6FF] to-[#E3DAFF] transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${Math.round((seatTotals.filled / seatTotals.all) * 100)}%` }} />
                    </div>
                  </div>
                )}
                {twoPlaces.length > 0 && (
                  <div role="alert" className="mb-3 px-4 py-3 rounded-[14px] bg-[#FFF4DC] text-[#6B4300] text-[13px]">
                    <p className="font-semibold inline-flex items-center gap-1.5"><AlertTriangle className="w-4 h-4" />At two places at the same time</p>
                    {twoPlaces.map((c, i) => { const m = team.find(t => t.id === c.id); return <p key={i} className="mt-0.5 text-[#17151F]"><b>{m ? fullName(m) : "Someone"}</b> is on {c.a} and on {c.b} ({c.shift}).</p>; })}
                    <p className="mt-1 text-[12px]">You can still save.</p>
                  </div>
                )}
                {days.length === 0 && (
                  <Card className="p-5 text-center">
                    <Calendar className="w-7 h-7 text-[#A29DB3] mx-auto" />
                    <p className="mt-2 text-sm font-semibold text-[#17151F]">No days yet</p>
                    {!programType && (
                      <button type="button" onClick={() => addDay()} className="mt-3 h-10 px-4 rounded-full bg-[#F5F3FA] text-[#5B3FD0] text-[13px] font-semibold inline-flex items-center gap-1.5"><Plus className="w-4 h-4" />Add a day</button>
                    )}
                  </Card>
                )}
                <div className="space-y-3">
                  {days.map((d, i) => {
                    const busyHere = new Set(d.date ? busy[d.date] ?? [] : []);
                    return (
                      <div key={d.id} id={`day-${d.id}`} className="scroll-mt-24">
                      <Card className={cn("animate-in fade-in slide-in-from-top-3 zoom-in-95 duration-500 transition-shadow", flashId === d.id && "ring-2 ring-[#7D5CEF] shadow-[0_0_0_6px_rgba(125,92,239,.15)]")}>
                        <div className="p-3 grid grid-cols-[28px_1fr_36px] sm:grid-cols-[28px_minmax(108px,1fr)_142px_minmax(0,1.3fr)_36px] gap-2 items-center border-b border-[#EEEBF4]">
                          <span className="w-7 h-7 rounded-full bg-[#EEE8FD] text-[#5B3FD0] text-[12px] font-bold flex items-center justify-center">{i + 1}</span>
                          <input list="sp-day-names" value={d.eventType} onChange={e => setDay(d.id, { eventType: e.target.value })} placeholder="Day name — Ceremony, Wedding…" aria-label={`Day ${i + 1} name`} className={cn(inputCls, "h-10 text-sm font-semibold")} />
                          <button type="button" onClick={() => setDays(ds => ds.filter(x => x.id !== d.id))} aria-label="Remove day" className="sm:order-last w-9 h-9 rounded-full flex items-center justify-center text-[#A29DB3] hover:bg-[#FDECEF] hover:text-[#C2304F]"><Trash2 className="w-4 h-4" /></button>
                          <input type="date" data-field={`day-date-${d.id}`} value={d.date} onChange={e => setDay(d.id, { date: e.target.value })} aria-label={`Day ${i + 1} date`} className={cn(inputCls, "h-10 text-sm col-start-2 sm:col-start-auto", !d.date && "ring-1 ring-[#C2304F]/30")} />
                          <div className="relative col-start-2 sm:col-start-auto">
                            <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#6B6680]" />
                            <input value={d.location} onChange={e => setDay(d.id, { location: e.target.value })} placeholder="Venue" title={d.location || undefined} aria-label={`Day ${i + 1} venue`} className={cn(inputCls, "h-10 text-sm pl-8")} />
                          </div>
                          {/* This day's own side, when it is not the program's (a Holud only at the bride's house) */}
                          {askSide && (days.length > 1 || d.side) && (
                            <div className="col-start-2 sm:col-start-2 sm:col-span-3 flex items-center gap-2 flex-wrap">
                              <label htmlFor={`day-side-${d.id}`} className="text-[12.5px] font-semibold text-[#4A4658]">This day covers</label>
                              <select id={`day-side-${d.id}`} value={d.side ?? ""} onChange={e => setDay(d.id, { side: e.target.value || undefined })}
                                className="h-8 pl-3 pr-7 rounded-full bg-[#F5F3FA] text-[12.5px] font-semibold text-[#17151F] cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#5B3FD0]/40">
                                <option value="">{side ? `${sideLabel(side)} — same as the program` : "Same as the program"}</option>
                                {SIDES.filter(x => x.id !== side).map(x => <option key={x.id} value={x.id}>{x.label}</option>)}
                              </select>
                            </div>
                          )}
                          {askSide && d.side !== "bride" && d.side !== "groom" && !days.some(o => o.id !== d.id && o.eventType.trim().toLowerCase() === d.eventType.trim().toLowerCase() && !!d.eventType.trim()) && (
                            <div className="col-start-2 sm:col-start-2 sm:col-span-3">
                              <button type="button" onClick={() => splitDay(d.id)} className="h-8 px-3 rounded-full text-[12.5px] font-semibold text-[#5B3FD0] hover:bg-[#F5F3FA] inline-flex items-center gap-1.5 -ml-1">
                                <Columns2 className="w-3.5 h-3.5" />Split into two places <span className="font-normal text-[#9893A8]">— bride's side and groom's side, each with its own team</span>
                              </button>
                            </div>
                          )}
                          {/* Google Maps link for the team */}
                          <div className="col-start-2 sm:col-start-2 sm:col-span-3">
                            {mapOpen === d.id || (d.mapUrl && !isMapLink(d.mapUrl)) ? (
                              <div>
                                <div className="flex items-center gap-2">
                                  <input value={d.mapUrl ?? ""} onChange={e => setDay(d.id, { mapUrl: e.target.value })} autoFocus={mapOpen === d.id} inputMode="url"
                                    placeholder="Paste the Google Maps link of the venue" aria-label={`Day ${i + 1} Google Maps link`}
                                    className={cn(inputCls, "h-10 text-sm flex-1", d.mapUrl && !isMapLink(d.mapUrl) && "ring-1 ring-[#C2304F]/40")} />
                                  <button type="button" onClick={() => setMapOpen(null)} className="h-10 px-3 rounded-full bg-[#F5F3FA] text-[13px] font-semibold text-[#5B3FD0]">Done</button>
                                </div>
                                <p className={cn("mt-1 px-1 text-[11.5px]", d.mapUrl && !isMapLink(d.mapUrl) ? "text-[#C2304F]" : "text-[#6B6680]")}>
                                  {d.mapUrl && !isMapLink(d.mapUrl) ? "That isn't a Google Maps link. In Google Maps: find the venue → Share → Copy link." : "In Google Maps: find the venue → Share → Copy link, then paste it here."}
                                  {d.location.trim() && <> <a href={mapLink({ location: d.location })} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#5B3FD0] underline">Find “{d.location.trim()}” on Google Maps</a></>}
                                </p>
                              </div>
                            ) : d.mapUrl ? (
                              <span className="inline-flex items-center gap-1 flex-wrap text-[12.5px]">
                                <a href={d.mapUrl} target="_blank" rel="noopener noreferrer" className="h-8 px-3 rounded-full bg-[#E9F5EE] text-[#1F8A5B] font-semibold inline-flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5" />Map added — open</a>
                                <button type="button" onClick={() => setMapOpen(d.id)} className="h-8 px-2.5 rounded-full text-[#6B6680] hover:bg-[#F5F3FA] font-semibold">Change</button>
                                <button type="button" onClick={() => setDay(d.id, { mapUrl: "" })} className="h-8 px-2.5 rounded-full text-[#A29DB3] hover:bg-[#FDECEF] hover:text-[#C2304F] font-semibold">Remove</button>
                              </span>
                            ) : (
                              <button type="button" onClick={() => setMapOpen(d.id)} className="h-8 px-3 rounded-full text-[12.5px] font-semibold text-[#5B3FD0] hover:bg-[#F5F3FA] inline-flex items-center gap-1.5 -ml-1">
                                <Plus className="w-3.5 h-3.5" />Google Maps link <span className="font-normal text-[#9893A8]">— the team can open it</span>
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="divide-y divide-[#EEEBF4]">
                          {d.shifts.map(s => (
                            <div key={s.id} className="px-3 py-3">
                              <div className="flex items-center gap-2 mb-2 flex-wrap">
                                <span className="text-[13px] font-bold text-[#4A4658]">{s.label}</span>
                                <button type="button" aria-expanded={timeOpen === s.id}
                                  onClick={() => {
                                    // No time yet (older program): start from the studio's usual time for this shift.
                                    if (!s.start && !s.end) {
                                      const usual = studio.shifts.find(x => x.name.toLowerCase() === s.label.toLowerCase());
                                      if (usual?.start || usual?.end) setShift(d.id, s.id, { start: usual.start ?? "", end: usual.end ?? "" });
                                    }
                                    setTimeOpen(o => o === s.id ? null : s.id);
                                  }}
                                  className={cn("h-7 px-2.5 rounded-full text-[12px] font-semibold inline-flex items-center gap-1", timeRange(s.start, s.end) ? "bg-[#EEE8FD] text-[#5B3FD0]" : "bg-[#FFF4E0] text-[#9A6412]")}>
                                  <Clock className="w-3 h-3" />{timeRange(s.start, s.end) || "Set time"}
                                </button>
                                <span className="text-xs text-[#9893A8]">{s.assignments.length ? `${s.assignments.length} on this shift` : "nobody yet"}</span>
                                {emptySeats(s).length > 0 && <span className="text-[12px] font-semibold text-[#9A6412] bg-[#FFF4E0] px-2 py-0.5 rounded-full">{emptySeats(s).reduce((n, x) => n + x.left, 0)} {emptySeats(s).reduce((n, x) => n + x.left, 0) === 1 ? "seat" : "seats"} empty</span>}
                                <span className="flex-1" />
                                {(d.shifts.length > 1 || s.assignments.length === 0) && <button type="button" onClick={() => removeShift(d.id, s.id)} aria-label={`Remove ${s.label} shift`} className="w-7 h-7 rounded-full flex items-center justify-center text-[#A29DB3] hover:bg-[#FDECEF] hover:text-[#C2304F]"><Minus className="w-3.5 h-3.5" /></button>}
                              </div>
                              {(() => {
                                // What is still free in this shift (other programs taken off).
                                const f = gearCheck?.slots[`${d.id}|${s.id}`]?.free; if (!f) return null;
                                const parts = [...f.people.filter(p => ["photographer", "cinematographer"].includes(p.role)).map(p => `${p.free} of ${p.total} ${role(p.role).label.toLowerCase()}${p.total === 1 ? "" : "s"}`), ...f.gear.map(g => `${g.free} of ${g.total} ${g.name.toLowerCase()}${g.total === 1 ? "" : "s"}`)];
                                return parts.length > 0 && <p className="mb-2 text-[12px] text-[#6B6680]"><span className="font-semibold text-[#1F8A5B]">Not on another program:</span> {parts.join(" · ")}</p>;
                              })()}
                              {timeOpen === s.id && (
                                <div className="mb-2.5 flex items-center gap-2 flex-wrap animate-in fade-in duration-150">
                                  <input type="time" data-field={`shift-time-${s.id}`} value={s.start ?? ""} onChange={e => setShift(d.id, s.id, { start: e.target.value })} aria-label={`${s.label} starts`} className={cn(inputCls, "h-10 w-[128px] text-sm")} />
                                  <span className="text-[#9893A8]">–</span>
                                  <input type="time" value={s.end ?? ""} onChange={e => setShift(d.id, s.id, { end: e.target.value })} aria-label={`${s.label} ends`} className={cn(inputCls, "h-10 w-[128px] text-sm")} />
                                  <button type="button" onClick={() => setTimeOpen(null)} className="h-10 px-3 rounded-full bg-[#F5F3FA] text-[13px] font-semibold text-[#5B3FD0]">Done</button>
                                  {timeMissing === s.id && !(s.start && s.end) && (
                                    <span role="alert" className="w-full px-3 py-2 rounded-xl bg-[#FDECEF] text-[12.5px] font-semibold text-[#C2304F]">Write when this shift starts and ends — then save.</span>
                                  )}
                                  <span className="w-full px-1 text-[11.5px] text-[#6B6680]">Only for this program. The usual time is in Settings → Programs → Shifts.</span>
                                </div>
                              )}
                              <div className="flex flex-wrap gap-2">
                                {s.assignments.map(a => {
                                  const m = team.find(t => t.id === a.id); const rc = role(a.role);
                                  const setupLabel = a.setup === "rented" ? `Rented${a.rental?.amount ? ` ${fmtMoney(a.rental.amount)}` : ""}` : a.setup === "other" ? (a.gear?.length ? `${a.gear[0].name}${a.gear.length > 1 ? ` +${a.gear.length - 1}` : ""}` : "Others' gear") : "Own setup";
                                  return (
                                    <div key={`${a.id}-${a.role}`} className="inline-flex items-center gap-2 h-11 pl-1.5 pr-1 rounded-full bg-[#F5F3FA]">
                                      <button type="button" onClick={() => setAssign({ open: true, start: null, editing: { slot: { dayId: d.id, shiftId: s.id }, a } })} className="inline-flex items-center gap-2 text-left">
                                        <Tile icon={rc.icon} color={rc.tile as TileColor} size={30} />
                                        <span className="leading-tight">
                                          <span className="block text-[13px] font-semibold text-[#17151F]">{m ? fullName(m) : a.name ?? "Unknown"}{m?.isOwner && <OwnerMark className="ml-1.5" />}{a.lead && <span className="ml-1.5 inline-flex items-center gap-0.5 h-[18px] px-1.5 rounded-full bg-[#FFF4DC] text-[10.5px] font-bold text-[#6B4300] align-middle"><Star className="w-2.5 h-2.5" />Team lead</span>}{busyHere.has(a.id) && <AlertTriangle className="inline w-3 h-3 ml-1 text-[#C2304F]" aria-label="Busy on another program" />}</span>
                                          <span className="block text-[11px] text-[#6B6680]">{crewLabel(a.role, a.level, rc.label)} · <span className={cn(a.setup === "rented" ? "text-[#9E3A8C]" : a.setup === "other" ? "text-[#1F5C99]" : "text-[#1F8A5B]")}>{setupLabel}</span></span>
                                        </span>
                                      </button>
                                      <button type="button" onClick={() => removePerson({ dayId: d.id, shiftId: s.id }, a)} aria-label="Remove from shift" className="w-7 h-7 rounded-full flex items-center justify-center text-[#A29DB3] hover:bg-white hover:text-[#C2304F]"><X className="w-3.5 h-3.5" /></button>
                                    </div>
                                  );
                                })}
                                {emptySeats(s).map(n => { const rc = role(n.role); return (
                                  <button key={`seat-${n.role}-${n.level ?? ""}`} type="button" onClick={() => setAssign({ open: true, start: { dayId: d.id, shiftId: s.id, role: n.role, level: n.level }, editing: null })}
                                    aria-label={`Choose a person: ${crewLabel(n.role, n.level, rc.label)}${n.left > 1 ? `, ${n.left} needed` : ""}, ${dayTitle(d)}, ${s.label}`}
                                    className="h-11 pl-1.5 pr-3.5 rounded-full border-[1.5px] border-dashed border-[#B9A6FF] bg-[#F7F4FE] text-left inline-flex items-center gap-2 hover:bg-[#EEE8FD]">
                                    <span aria-hidden className="w-[30px] h-[30px] rounded-full border-[1.5px] border-dashed border-[#B9A6FF] text-[#5B3FD0] flex items-center justify-center"><Plus className="w-3.5 h-3.5" /></span>
                                    <span className="leading-tight"><span className="block text-[13px] font-semibold text-[#5B3FD0]">Choose a person</span><span className="block text-[11px] text-[#6B6680]">{crewLabel(n.role, n.level, rc.label)}{n.left > 1 ? ` · ${n.left} needed` : ""}</span></span>
                                  </button>
                                ); })}
                                <button type="button" onClick={() => setAssign({ open: true, start: { dayId: d.id, shiftId: s.id }, editing: null })}
                                  className="h-11 px-4 rounded-full border border-dashed border-[#C9C2DA] text-[13px] font-semibold text-[#5B3FD0] inline-flex items-center gap-1.5 hover:bg-[#F5F3FA]">
                                  <Plus className="w-4 h-4" />Add person
                                </button>
                                {(() => {
                                  const src = teamSource(d.id, s);
                                  if (!src) return null;
                                  const sameShift = src.shift.trim().toLowerCase() === s.label.trim().toLowerCase();
                                  return (
                                    <button type="button" onClick={() => copyTeam({ dayId: d.id, shiftId: s.id }, src.people)}
                                      title={`${src.people.length} ${src.people.length === 1 ? "person" : "people"} from ${src.day} · ${src.shift}`}
                                      className="h-11 px-4 rounded-full bg-[#EEE8FD] text-[13px] font-semibold text-[#5B3FD0] inline-flex items-center gap-1.5 hover:bg-[#E4DBFC] max-w-full">
                                      <Users className="w-4 h-4 flex-shrink-0" />
                                      <span className="truncate">Same team as {src.day}{sameShift ? "" : ` · ${src.shift}`} ({src.people.length})</span>
                                    </button>
                                  );
                                })()}
                              </div>
                            </div>
                          ))}
                          <div className={cn("px-3 py-2.5 flex flex-wrap items-center gap-1.5", !d.shifts.length && "bg-[#FFF9EE]")}>
                            <span className={cn("text-[12px] mr-1", d.shifts.length ? "text-[#6B6680]" : "text-[#9A6412] font-semibold")}>{d.shifts.length ? "Add shift:" : "Choose this day's shift:"}</span>
                            {activeShifts(studio.shifts).filter(p => !d.shifts.some(s => s.label.toLowerCase() === p.name.toLowerCase())).map(p => (
                              <button key={p.id} type="button" onClick={() => addShift(d.id, p)}
                                className={cn("h-8 px-3 rounded-full text-[12px] font-semibold inline-flex items-center gap-1", d.shifts.length ? "bg-[#F5F3FA] text-[#4A4658] hover:bg-[#EEEBF4]" : "bg-white text-[#5B3FD0] shadow-[0_1px_2px_rgba(22,18,40,.08)] hover:bg-[#F5F3FA]")}>
                                <Plus className="w-3 h-3" />{p.name}{timeRange(p.start, p.end) && <span className="font-normal text-[#8A8599]">· {timeRange(p.start, p.end)}</span>}
                              </button>
                            ))}
                          </div>
                        </div>
                      </Card>
                      </div>
                    );
                  })}
                </div>
                {(days.length > 0 || programType) && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 animate-in fade-in duration-200">
                    {missingParts.map(n => (
                      <button key={n} type="button" onClick={() => addPart(n)}
                        className="h-9 px-3.5 rounded-full bg-[#EEE8FD] text-[#5B3FD0] text-[13px] font-semibold inline-flex items-center gap-1.5 hover:bg-[#E4DCFB]"><Plus className="w-3.5 h-3.5" />{n}</button>
                    ))}
                    <button type="button" onClick={() => addDay()}
                      className="h-9 px-3.5 rounded-full border border-dashed border-[#C9C2DA] text-[13px] font-semibold text-[#5B3FD0] inline-flex items-center gap-1.5 hover:bg-[#F5F3FA]"><Plus className="w-3.5 h-3.5" />Another day</button>
                  </div>
                )}
                {/* A day dated out of the usual order (Bou Bhat before the wedding…): a hint, saving still works. */}
                {(() => { const hint = dayOrderHint(days); return hint ? (
                  <p role="note" className="mt-3 flex items-start gap-2 text-[13px] leading-snug text-[#7A4800] bg-[#FFF3E0] rounded-[12px] px-3.5 py-2.5 animate-in fade-in duration-200">
                    <AlertTriangle className="w-4 h-4 mt-px flex-shrink-0 text-[#B87514]" />{hint}
                  </p>
                ) : null; })()}
                <datalist id="sp-day-names">{(programType ? parts : [...new Set(studio.workTypes.flatMap(w => partsOf(w.id)))]).map(n => <option key={n} value={n} />)}</datalist>

                <EditingPicker team={team} days={days} pkg={chosenPkg} editors={editors} onChange={setEditors} />
              </Section>

              <Section n={4} title="Money from the client" done={step4}>
                <Card>
                  <div className="grid sm:grid-cols-2">
                    <Field label={<Hint text="The full price the client agreed for this program, before any discount. Client due and profit are worked out from it." example="Package 35,000 + drone 5,000 = 40,000.">Price</Hint>} required name="total">{() => <Money value={money.total} onChange={v => setMoney(m => ({ ...m, total: v }))} label="Price" big />}</Field>
                    <Field label="Discount">{() => <Money value={money.discount} onChange={v => setMoney(m => ({ ...m, discount: v }))} label="Discount" />}</Field>
                  </div>
                  <div className="border-t border-[#EEEBF4] grid sm:grid-cols-2">
                    <Field label={isEdit ? "Advance (use Record payment for more)" : linked ? <Hint text={`${formatCurrency(linkedPaid)} on ${linked.invoiceNumber} already counts as the advance. Write here only new money the client gives now.`}>More advance now</Hint> : <Hint text="Money the client paid now to book. It is saved as the first payment; later payments go in Record payment on the program." example="The client paid 10,000 on bKash today.">Advance received now</Hint>} name="advance">{() => <Money value={money.advance} onChange={v => setMoney(m => ({ ...m, advance: v }))} label="Advance" readOnly={isEdit} />}</Field>
                    {!isEdit && advance > 0 ? (
                      <Field label="Paid by">{() => (
                        <div className="space-y-3">
                          <div className="flex flex-wrap gap-1.5">
                            {METHODS.map(o => <button key={o.v} type="button" onClick={() => setMoney(m => ({ ...m, method: o.v }))}
                              className={cn("h-9 px-3 rounded-full text-[12px] font-semibold", money.method === o.v ? "bg-[#17151F] text-white" : "bg-[#F5F3FA] text-[#4A4658]")}>{o.l}</button>)}
                          </div>
                          <AccountPicker value={advanceWallet} onChange={setAdvanceWallet} method={money.method} />
                        </div>
                      )}</Field>
                    ) : (
                      <div className="px-4 py-3.5 flex flex-col justify-center">
                        <p className="text-[13px] font-semibold text-[#4A4658]">{dueName}{vat && tax > 0 && <span className="font-normal text-[#8A8599]"> · with {vat.label} {formatCurrency(tax)}</span>}</p>
                        <p className={cn("text-xl font-extrabold tabular-nums", dueTone === "red" ? "text-[#C2304F]" : dueTone ? "text-[#1F8A5B]" : "text-[#17151F]")}>{formatCurrency(owed)}</p>
                      </div>
                    )}
                  </div>
                </Card>
              </Section>

              <Section n={5} name="teamPay" title="Team pay" sub={billLocked ? "Program is finished — the bill is locked" : "Built from each person's prices — change any amount"} done={entries.length > 0}
                right={billLocked ? <button type="button" onClick={() => setUnlocked(true)} className="h-9 px-3.5 rounded-full bg-white text-[13px] font-semibold text-[#C2304F] inline-flex items-center gap-1.5 shadow-[0_1px_2px_rgba(22,18,40,.06)]"><Lock className="w-3.5 h-3.5" />Unlock to edit</button> : undefined}>
                {entries.length === 0 ? (
                  <Card className="p-4 text-sm text-[#A29DB3]">Add people to shifts above — their pay shows here.</Card>
                ) : (
                  <Card className="divide-y divide-[#EEEBF4]">
                    {entries.map(e => {
                      const m = team.find(t => t.id === e.memberId);
                      const r0 = role((e.role || "").split(", ")[0] || m?.memberRoles[0] || "");
                      const isOpen = openBill === e.id;
                      const missing = (e.lines ?? []).some(needsPrice);
                      const newer = !billLocked && !!e.memberId && (e.lines ?? []).some(l => !l.edited && bill.news[`${e.memberId}|${l.key}`]);
                      const check = !billLocked && (e.lines ?? []).some(l => bill.stale[`${e.memberId}|${l.key}`]);
                      return (
                        <div key={e.id} data-field={`pay-${e.id}`}>
                          <button type="button" onClick={() => setOpenBill(isOpen ? null : e.id)} aria-expanded={isOpen} className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-[#F7F5FB]">
                            <Tile icon={r0.icon} color={r0.tile as TileColor} size={32} />
                            <span className="flex-1 min-w-0">
                              <span className="block text-[15px] font-semibold text-[#17151F] truncate">{e.memberName}{m?.isOwner && <OwnerMark className="ml-1.5" />}</span>
                              <span className="block text-xs text-[#6B6680] truncate">{(e.lines ?? []).map(l => l.label).join(" · ") || e.role}</span>
                            </span>
                            {missing && <span className="text-[11px] font-bold text-[#C2304F] bg-[#FDECEF] px-2 py-0.5 rounded-full">Price missing</span>}
                            {!missing && check && <span className="text-[11px] font-bold text-[#8A5A00] bg-[#FFF3DC] px-2 py-0.5 rounded-full whitespace-nowrap">Check amount</span>}
                            {!missing && !check && newer && <span className="text-[11px] font-bold text-[#5B3FD0] bg-[#EEE8FD] px-2 py-0.5 rounded-full whitespace-nowrap">New price</span>}
                            {e.inProfit
                              ? <span className="text-right flex-shrink-0"><span className="block text-[13px] font-bold text-[#14613F]">Stays in profit</span><span className="block text-[12px] text-[#6B6680] tabular-nums">worth {formatCurrency(lineTotal(e.lines ?? []))}</span></span>
                              : <span className="text-[15px] font-bold text-[#17151F] tabular-nums">{formatCurrency(e.totalBill)}</span>}
                            <ChevronDown className={cn("w-4 h-4 text-[#6B6680] transition-transform", isOpen && "rotate-180")} />
                          </button>
                          {isOpen && e.memberId && !billLocked && (
                            <div className="px-4 pb-4 space-y-2">
                              {(e.lines ?? []).map(l => l.key?.startsWith("claim|") ? (
                                // Approved expense claim: changed or removed only from "Costs paid by the team" (undo).
                                <div key={l.id} className="flex items-center gap-2 rounded-[12px] bg-[#E7F5EE] px-3 py-2">
                                  <div className="flex-1 min-w-0">
                                    <p className="text-[13px] font-semibold text-[#17151F] truncate">{l.label}</p>
                                    <p className="text-[11px] text-[#14613F] truncate">{["Approved cost", l.note].filter(Boolean).join(" · ")} — change it under Money → Costs paid by the team</p>
                                  </div>
                                  <span className="text-[13.5px] font-bold text-[#17151F] tabular-nums">{formatCurrency(l.amount)}</span>
                                </div>
                              ) : (
                                <div key={l.id}>
                                <div data-field={`pay-line-${l.id}`} className={cn("flex items-center gap-2 rounded-[12px] border px-3 py-2", needsPrice(l) ? "bg-[#FEF5F7] border-[#F3C4CF]" : "bg-[#FAF9FC] border-[#EEEBF4]")}>
                                  <div className="flex-1 min-w-0">
                                    {l.auto ? <p className="text-[13px] font-semibold text-[#17151F] truncate">{l.label}</p>
                                      : <input value={l.label} onChange={ev => renameLine(e.memberId!, l.id, ev.target.value)} aria-label="Line name" className="w-full bg-transparent text-[13px] font-semibold text-[#17151F] outline-none" />}
                                    <p className="text-[11px] text-[#6B6680] truncate">
                                      {l.kind === "deduction" ? "Taken off the bill" : [l.unitPrice ? `${l.qty} × ${formatCurrency(l.unitPrice)}` : "", l.note, l.edited ? "changed by you" : ""].filter(Boolean).join(" · ")}
                                    </p>
                                  </div>
                                  <div className="w-[120px]"><Money value={String(l.amount || "")} onChange={v => editLine(e.memberId!, l.id, num(v))} label={`${l.label} amount`} /></div>
                                  {!l.auto && <button type="button" onClick={() => removeLine(e.memberId!, l.id)} aria-label="Remove line" className="w-8 h-8 rounded-full flex items-center justify-center text-[#A29DB3] hover:text-[#C2304F]"><Trash2 className="w-4 h-4" /></button>}
                                </div>
                                {bill.choices[`${e.memberId}|${l.key}`] && (
                                  <div className="mt-1 rounded-[12px] border border-[#EEEBF4] bg-white divide-y divide-[#EEEBF4]" role="group" aria-label={`${l.label}: which price counts`}>
                                    {payParts(e.memberId!, l).map(p => (
                                      <div key={p.main ? "main" : p.name} className="flex items-center gap-2 pl-3 pr-1.5 py-1.5">
                                        <p className="flex-1 min-w-0 text-[13px] leading-snug"><span className={cn("font-semibold break-words", p.n > 0 ? "text-[#17151F]" : "text-[#6B6680]")}>{p.name}</span> <span className="text-[#6B6680] tabular-nums whitespace-nowrap">{formatCurrency(p.price)}</span></p>
                                        <button type="button" disabled={p.n <= 0} onClick={() => setPart(e.memberId!, l, p, p.n - 1)} aria-label={`One less: ${p.name}`} className="w-9 h-9 rounded-full bg-[#F2F0F7] text-[#4A4658] flex items-center justify-center disabled:opacity-35"><Minus className="w-3.5 h-3.5" /></button>
                                        <span className={cn("w-6 text-center text-[14px] tabular-nums", p.n > 0 ? "font-bold text-[#17151F]" : "text-[#8A8599]")} aria-live="polite">{p.n}</span>
                                        <button type="button" onClick={() => setPart(e.memberId!, l, p, p.n + 1)} aria-label={`One more: ${p.name}`} className="w-9 h-9 rounded-full bg-[#EEE8FD] text-[#5B3FD0] flex items-center justify-center"><Plus className="w-3.5 h-3.5" /></button>
                                      </div>
                                    ))}
                                  </div>
                                )}
                                {(() => {
                                  const old = bill.stale[`${e.memberId}|${l.key}`], now = l.edited ? undefined : bill.news[`${e.memberId}|${l.key}`];
                                  const chip = "h-9 px-3 rounded-full bg-white text-[12.5px] font-semibold shadow-[0_1px_2px_rgba(22,18,40,.1)]";
                                  if (old?.parts) return (
                                    <div className="mt-1 rounded-[12px] bg-[#FFF8EA] px-3 py-2 flex flex-wrap items-center gap-2" role="status">
                                      <p className="flex-1 basis-[180px] text-[12.5px] leading-snug text-[#7A5410]">These prices were picked for {old.typedQty} shift{old.typedQty === 1 ? "" : "s"}. Now there {old.now === 1 ? "is 1" : `are ${old.now}`}.</p>
                                      {old.amount > 0 && old.amount !== l.amount && <button type="button" onClick={() => countAgain(e.memberId!, l.id)} className={cn(chip, "text-[#5B3FD0]")}>Use {formatCurrency(old.amount)}</button>}
                                      <button type="button" onClick={() => patchEntry(e.memberId!, ls => ls.map(x => x.id === l.id ? { ...x, partsFor: old.now } : x))} className={cn(chip, "text-[#4A4658]")}>Keep {formatCurrency(l.amount)}</button>
                                    </div>
                                  );
                                  if (old) return (
                                    <div className="mt-1 rounded-[12px] bg-[#FFF8EA] px-3 py-2 flex flex-wrap items-center gap-2" role="status">
                                      <p className="flex-1 basis-[180px] text-[12.5px] leading-snug text-[#7A5410]">{old.typedQty && old.typedQty !== l.qty ? `You typed ${formatCurrency(l.amount)} for ${old.typedQty} shift${old.typedQty === 1 ? "" : "s"}. Now there ${l.qty === 1 ? "is 1" : `are ${l.qty}`}.` : `You typed ${formatCurrency(l.amount)}, but the price behind it is different now.`}</p>
                                      {old.amount > 0 && old.amount !== l.amount && <button type="button" onClick={() => countAgain(e.memberId!, l.id)} className={cn(chip, "text-[#5B3FD0]")}>Use {formatCurrency(old.amount)}</button>}
                                      <button type="button" onClick={() => editLine(e.memberId!, l.id, l.amount)} className={cn(chip, "text-[#4A4658]")}>Keep {formatCurrency(l.amount)}</button>
                                    </div>
                                  );
                                  if (now) return (
                                    <div className="mt-1 rounded-[12px] bg-[#F3EFFE] px-3 py-2 flex flex-wrap items-center gap-2">
                                      <p className="flex-1 basis-[180px] text-[12.5px] leading-snug text-[#4A4658]">This program keeps its saved price. {now.unitPrice ? <>Their price now is {formatCurrency(now.unitPrice)}.</> : "Their prices are different now."}</p>
                                      <button type="button" onClick={() => setRefresh(r => new Set([...r, e.memberId!]))} className={cn(chip, "text-[#5B3FD0]")}>Use {formatCurrency(now.amount)}</button>
                                    </div>
                                  );
                                  return null;
                                })()}
                                </div>
                              ))}
                              <div className="flex flex-wrap gap-2 pt-1">
                                <button type="button" onClick={() => addLine(e.memberId!, "extra")} className="h-8 px-3 rounded-full bg-[#E9F5EF] text-[#1F8A5B] text-[12px] font-semibold inline-flex items-center gap-1"><Plus className="w-3 h-3" />Extra</button>
                                <button type="button" onClick={() => addLine(e.memberId!, "deduction")} className="h-8 px-3 rounded-full bg-[#FDECEF] text-[#C2304F] text-[12px] font-semibold inline-flex items-center gap-1"><Minus className="w-3 h-3" />Cut</button>
                                {(e.paidAmount ?? 0) > 0 && <span className="ml-auto text-xs text-[#6B6680] self-center">Paid {formatCurrency(e.paidAmount ?? 0)} · due {formatCurrency(Math.max(0, e.totalBill - (e.paidAmount ?? 0)))}</span>}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                    <div className="flex items-center justify-between px-4 py-3 bg-[#FAF9FC] rounded-b-[20px]">
                      <span className="text-[13px] font-bold text-[#4A4658]">Team total</span>
                      <span className="text-[15px] font-extrabold text-[#17151F] tabular-nums">{formatCurrency(teamCost)}</span>
                    </div>
                  </Card>
                )}
              </Section>

              <Section n={6} title="Other costs & notes">
                <Card>
                  <div className="grid grid-cols-2">
                    <Field label="Transport" hint={placeTravel > 0 ? `+ ${formatCurrency(placeTravel)} travel written for the places below` : undefined}>{() => <Money value={money.transport} onChange={v => setMoney(m => ({ ...m, transport: v }))} label="Transport" />}</Field>
                    <Field label="Album / print">{() => <Money value={money.album} onChange={v => setMoney(m => ({ ...m, album: v }))} label="Album / print" />}</Field>
                    <Field label={<Hint text="Gear you rented from outside for this program and paid for yourself. Rent from rented gear on the shifts is added on top by itself." example="A drone rented from a shop for 3,000.">Equipment rent</Hint>} hint={bill.rentedFromOutside > 0 ? `+ ${formatCurrency(bill.rentedFromOutside)} from rented gear on shifts` : undefined}>{() => <Money value={money.equipExtra} onChange={v => setMoney(m => ({ ...m, equipExtra: v }))} label="Equipment rent" />}</Field>
                    <Field label="Other" hint={placeFood > 0 ? `+ ${formatCurrency(placeFood)} food written for the places below` : undefined}>{() => <Money value={money.other} onChange={v => setMoney(m => ({ ...m, other: v }))} label="Other cost" />}</Field>
                  </div>
                  {(days.length > 1 || placeTravel + placeFood > 0) && (
                    <div className="border-t border-[#EEEBF4]">
                      <div className="flex items-center gap-3 px-4 py-3">
                        <p className="flex-1 min-w-0 text-[14px] font-medium text-[#17151F]"><Hint text="Write the travel and food cost of each day or place separately, so you can see what each place cost. They are added to Transport and Other above; nothing is counted twice." example="Bride's home: travel 1,500, food 800. Groom's home: travel 2,000, food 1,000.">Travel and food for each place</Hint></p>
                        <button type="button" role="switch" aria-checked={placeCostsOpen || placeTravel + placeFood > 0} aria-label="Travel and food for each place" disabled={placeTravel + placeFood > 0} onClick={() => setPlaceCostsOpen(v => !v)}
                          className={cn("relative w-11 h-7 rounded-full flex-shrink-0 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#7D5CEF]/40", placeCostsOpen || placeTravel + placeFood > 0 ? "bg-[#7D5CEF]" : "bg-[#D5D0E0]", placeTravel + placeFood > 0 && "opacity-60 cursor-not-allowed")}>
                          <span className={cn("absolute top-[3px] left-[3px] w-[22px] h-[22px] rounded-full bg-white shadow transition-transform motion-reduce:transition-none", (placeCostsOpen || placeTravel + placeFood > 0) && "translate-x-4")} />
                        </button>
                      </div>
                      {(placeCostsOpen || placeTravel + placeFood > 0) && (
                        <div className="px-3 pb-3 space-y-2">
                          {days.map((d, i) => (
                            <div key={d.id} className="rounded-[16px] bg-[#F8F7FB] border border-[#EEEBF4] p-3">
                              <p className="text-[13px] font-bold text-[#17151F] truncate">{dayTitles(days)[i] || `Day ${i + 1}`}{d.date ? <span className="font-medium text-[#6B6680]"> · {fmtDate(d.date)}</span> : null}</p>
                              <div className="mt-2 grid grid-cols-2 gap-2">
                                <label className="block"><span className="block mb-1 text-[12px] font-semibold text-[#6B6680]">Travel</span>
                                  <Money value={d.travelCost ? String(d.travelCost) : ""} onChange={v => setDay(d.id, { travelCost: num(v) || undefined })} label={`Travel cost, ${dayTitles(days)[i] || `day ${i + 1}`}`} /></label>
                                <label className="block"><span className="block mb-1 text-[12px] font-semibold text-[#6B6680]">Food</span>
                                  <Money value={d.foodCost ? String(d.foodCost) : ""} onChange={v => setDay(d.id, { foodCost: num(v) || undefined })} label={`Food cost, ${dayTitles(days)[i] || `day ${i + 1}`}`} /></label>
                              </div>
                            </div>
                          ))}
                          {(placeTravel > 0 || placeFood > 0) && <p className="px-1 text-[12.5px] text-[#6B6680]">Places together: travel <strong className="text-[#17151F]">{formatCurrency(placeTravel)}</strong>, food <strong className="text-[#17151F]">{formatCurrency(placeFood)}</strong>.</p>}
                        </div>
                      )}
                    </div>
                  )}
                  <div className="border-t border-[#EEEBF4]">
                    <div className="p-4">
                      <p className="text-[13px] font-semibold text-[#4A4658]">Note for the team</p>
                      <p className="text-xs text-[#6B6680] mb-2">The team on this program sees these points in their panel and reminder email — never the client.</p>
                      <NotePoints label="Add a point for the team" value={teamNote} onChange={setTeamNote}
                        people={notePeople(team, days, editors.map(e => e.userId))} placeholder="e.g. Gate pass from the bride's uncle — type @ to mention"
                        mentionHint="Put people on a shift first — then you can mention them." />
                    </div>
                  </div>
                  <div className="border-t border-[#EEEBF4]">
                    <div className="p-4">
                      <p className="text-[13px] font-semibold text-[#4A4658]">Private notes</p>
                      <p className="text-xs text-[#6B6680] mb-2">Only you and your managers see these — not the team, never the client.</p>
                      <NotePoints label="Add a private point" value={notes} onChange={setNotes}
                        people={managerPeople(team)} placeholder="e.g. Advance talk with the father"
                        mentionHint="You have no managers to mention." />
                    </div>
                  </div>
                </Card>
              </Section>

              <div className="lg:hidden">{summary}</div>
            </div>
            <aside className="hidden lg:block"><div className="sticky top-0">{summary}</div></aside>
          </div>
        </div>

        <div className="px-4 sm:px-5 py-4 bg-white/80 backdrop-blur border-t border-[#EEEBF4] flex items-center gap-3">
          <div className="hidden sm:block flex-1 min-w-0">
            <p className="text-xs text-[#6B6680]">{early ? dueName : "Client due"} <strong className="text-[#17151F]">{formatCurrency(owed)}</strong> · {early ? "Estimated profit" : "Profit"} <strong className={profit >= 0 ? "text-[#1F8A5B]" : "text-[#C2304F]"}>{formatCurrency(profit)}</strong></p>
          </div>
          <button type="button" onClick={requestClose} className="flex-1 sm:flex-none sm:w-32 h-12 rounded-full bg-[#EEEBF4] text-[15px] font-semibold text-[#17151F]">Cancel</button>
          <button type="button" onClick={submit} disabled={saving}
            className="flex-[1.4] sm:flex-none sm:w-52 h-12 rounded-full bg-[#7D5CEF] hover:bg-[#6C4BE0] disabled:opacity-60 text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2">
            {saving ? <><Loader2 className="w-4 h-4 animate-spin" />Saving…</> : <><Wallet className="w-4 h-4" />{isEdit ? "Save changes" : "Create program"}</>}
          </button>
        </div>
      </div>

      <AssignDrawer open={assign.open} onClose={() => {
        setAssign({ open: false, start: null, editing: null });
        if (quick.current === "waiting") { quick.current = "idle"; onClose(); } // cancelled: back to the program page
      }} days={typedDays}
        start={assign.start} editing={assign.editing} team={team} studio={studio}
        busyIds={new Set(assignDay?.date ? busy[assignDay.date] ?? [] : [])} check={gearCheck}
        onSave={savePerson} onNewFreelancer={m => setTeam(t => [...t, m])} />
    </>
  );
}

function Row({ l, v, strong, tone, sub }: { l: string; v: string; strong?: boolean; tone?: "red" | "green"; sub?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className={cn("text-[#6B6680]", strong && "font-semibold text-[#17151F]")}>{l}</span>
      <span className={cn("tabular-nums", strong ? "text-[16px] font-extrabold" : "font-semibold text-[#17151F]", tone === "red" && "text-[#C2304F]", tone === "green" && "text-[#1F8A5B]")}>
        {v}{sub && <span className="ml-1 text-xs font-semibold text-[#6B6680]">{sub}</span>}
      </span>
    </div>
  );
}
