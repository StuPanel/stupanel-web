"use client";

/**
 * One program, on a full page — same layout as the client and team profiles.
 * Left: what it is + quick actions, where it stands (status), and the money at a glance.
 * Right: what to do next, then tabs — Overview, Money, Team, Editing, Delivery, Documents.
 */
import { EmailProblemNote } from "@/components/email-problem-note";
import { Hint } from "@/components/ui/hint";
import { DocSheet } from "@/components/invoice-doc/doc-sheet";
import { emailAsks } from "@/lib/ask-email";
import { askStatusChange } from "@/lib/who-gets-email";
import { SideBadge, cleanSide, daySide } from "@/lib/coverage-side";
import { useAuth } from "@/context/auth-context";
import { use, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowDownLeft, ArrowLeft, ArrowUpRight, ArrowRight, BellRing, CalendarDays, CalendarX, Camera, Check, ChevronRight, Clock, Edit3, FileText, HardDrive, Loader2, MapPin,
  ListMusic, Lock, LockOpen, MessageCircle, MoreHorizontal, Plus, RotateCcw, Trash2, User, Users, Wallet, XCircle,
} from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { calledOff, dueOf, leftOf, notBooked } from "@/lib/program-money";
import { isRec, useLast, useRecord, useSection, type Read, type Rec } from "@/lib/use-section";
import { NotLoaded } from "@/components/ui/section-state";
import { cn } from "@/lib/utils";
import { formatCurrency, fmtDate, localDateStr } from "@/lib/format";
import { isMapLink, timeRange } from "@/lib/shifts";
import { DateBox, Tile } from "@/components/ui/apple";
import { ProgramTeamCosts } from "@/components/team-costs";
import { Chip, Empty, List, MENU_CLS, MENU_ITEM, ProfileSkeleton, QuickAction, Row, Section, TabBar, card, linkBtn, softBtn, useDismiss, useTab } from "@/components/ui/profile-page";
import { askConfirm, notify } from "@/components/feedback";
import { MONEY_TONE, STATUS_CFG, STATUS_PIPELINE, moneyState, normalStatus } from "../_components/constants";
import { DeleteDialog } from "../_components/program-card";
import { ProgramDrawer } from "../_components/program-drawer";
import { PaymentModal } from "../_components/payment-modal";
import { RefundDrawer } from "../_components/refund-modal";
import { WhatsAppModal } from "../_components/whatsapp-modal";
import { TeamPaySection } from "../_components/team-pay-section";
import { editorPayMissing } from "../_components/editor-pay";
import { OwnerMark } from "@/components/owner-mark";
import { OwnPayCard } from "@/components/my-work/own-pay-card";
import { entryMoney, mayPay } from "@/lib/team-money";
import { InvoiceCard } from "../_components/invoice-card";
import { ContractCard } from "../_components/contract-card";
import { RawDriveSection } from "../_components/raw-drive-section";
import { ClientChanges } from "../_components/client-changes";
import { CameThrough } from "@/components/came-through";
import { RecordHistory } from "@/components/activity/record-history";
import { CreativeBriefSection, DeliveryOverview, EditorsSection, PrivateNotes, ROLE_LABEL, SETUP_LABEL } from "../_components/sections";
import { DeliveryModal } from "../../delivery/_components/delivery-modal";
import { PortalCoverCard } from "../_components/portal-cover-card";
import type { Booking, ShiftAssignment, TeamMember } from "../_components/types";
import { managerPeople, notePeople } from "../_components/types";
import { LEVEL_LABELS, crewLabel } from "../../packages/_components/summary";
import { shiftSeats } from "../_components/seats";

const TABS = ["overview", "money", "team", "raw", "editing", "delivery", "documents"] as const;
type Tab = (typeof TABS)[number];
type Pay = { id: string; amount: number | string; paymentDate?: string; paymentMethod?: string; receiptNumber?: string | null; receiptToken?: string | null; notes?: string | null; receiver?: { id: string; name: string } | null };
type Todo = { tone: "red" | "amber" | "violet"; icon: React.ElementType; title: string; sub: string; run: () => void };

const METHOD: Record<string, string> = { cash: "Cash", bkash: "bKash", nagad: "Nagad", rocket: "Rocket", bank_transfer: "Bank", card: "Card", cheque: "Cheque", online: "Online", mobile_banking: "Mobile wallet" };
const TODO_TONE: Record<Todo["tone"], string> = { red: "bg-[#FDECEF] text-[#C2304F]", violet: "bg-[#EEE8FD] text-[#5B3FD0]", amber: "bg-[#FFF3E0] text-[#9A5B00]" };
const today = () => localDateStr();

function MoneyLine({ l, v, strong, tone }: { l: React.ReactNode; v: React.ReactNode; strong?: boolean; tone?: "red" | "green" }) {
  return (
    <div className="flex items-baseline justify-between gap-3 px-4 py-3">
      <span className={cn("text-[14.5px]", strong ? "font-semibold text-[#17151F]" : "text-[#4A4658]")}>{l}</span>
      <span className={cn("tabular-nums", strong ? "text-[16px] font-extrabold" : "text-[14.5px] font-semibold text-[#17151F]", tone === "red" && "text-[#C2304F]", tone === "green" && "text-[#1F8A5B]")}>{v}</span>
    </div>
  );
}

/** An old day can be saved without its list of shifts: the page must still open. */
const withShifts = (days: unknown) => (Array.isArray(days) ? days.filter(isRec).map(d => (Array.isArray(d.shifts) ? d : { ...d, shifts: [] })) : days);
const readBooking: Read<Booking> = v => (isRec(v) && typeof v.id === "string" && typeof v.status === "string" && isRec(v.client) ? { ...v, eventDays: withShifts(v.eventDays) } as unknown as Booking : null);
const readTeam: Read<TeamMember[]> = v => (Array.isArray(v) && v.every(m => isRec(m) && typeof m.id === "string") ? v as TeamMember[] : null);
const readSettings: Read<Rec> = v => (isRec(v) ? v : null);
type StudioRules = { features?: { musicSelection?: boolean }; booking?: { askBeforeConfirm?: boolean; autoStatus?: boolean }; delivery?: { lockWhenDue?: boolean; managerCanUnlock?: boolean }; workTypes?: { id: string; name: string }[] };
const NO_TEAM: TeamMember[] = [];

export default function ProgramPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  // Another program is another page: nothing of the one before (an open form, an answer on its way) is carried over.
  return <ProgramProfile key={id} id={id} />;
}

function ProgramProfile({ id }: { id: string }) {
  const router = useRouter();
  // "/programs/new" (emails) is not a program: open a new one on the list.
  useEffect(() => { if (id === "new") router.replace("/programs?new=1"); }, [id, router]);
  const sp = useSearchParams();
  const [tab, setTab] = useTab<Tab>(`/programs/${id}`, TABS, sp.get("tab"));
  /** Editing tab: the editors' list and the client's change requests read again when the other one changed. */
  const [editVer, setEditVer] = useState({ editors: 0, changes: 0 });

  const record = useRecord(id === "new" ? "" : `${API}/bookings/${id}`, readBooking), { data: b, load, change } = record;
  const missing = record.failed && record.status === 404;
  /** Goes up when the form was saved or closed: the team (someone added there) is read again. */
  const [gen, setGen] = useState(0);
  const ofTeam = useSection(id === "new" ? "" : `${API}/team`, readTeam, gen), team = useLast(ofTeam) ?? NO_TEAM;
  /** Open the form at this person's pay. */
  const [payFor, setPayFor] = useState<string | null>(sp.get("pay"));
  const ofRules = useSection(id === "new" ? "" : `${API}/companies/settings`, readSettings), rules = useLast(ofRules) as StudioRules | null;
  const typeNames = useMemo(() => Object.fromEntries((rules?.workTypes ?? []).map(w => [w.id, w.name])) as Record<string, string>, [rules]);
  const musicOn = !!rules?.features?.musicSelection, askBeforeConfirm = !!rules?.booking?.askBeforeConfirm;
  // Settings → Programs → "Move status by itself".
  const autoStatus = rules?.booking?.autoStatus !== false;
  // Settings → Delivery: files stay locked for the client while money is due; who may open one program.
  const lockRule = { lock: !!rules && rules.delivery?.lockWhenDue !== false, managerCan: !!rules?.delivery?.managerCanUnlock };
  // 403: a manager without that part of the studio; nothing failed.
  const notHere = [{ name: "team", s: ofTeam }, { name: "studio settings", s: ofRules }].filter(x => x.s.state === "error" && x.s.status !== 403);
  const [unlockBusy, setUnlockBusy] = useState(false);
  const { user } = useAuth();
  const [more, setMore] = useState(false);
  const moreRef = useDismiss<HTMLDivElement>(more, () => setMore(false));
  const [statusBusy, setStatusBusy] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  // Give money back: "refund" from the Money tab, "cancel" when cancelling a program that has money paid.
  const [refundOpen, setRefundOpen] = useState<null | "refund" | "cancel">(null);
  const [waOpen, setWaOpen] = useState(false);
  const [deliveryOpen, setDeliveryOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  /** An empty package seat tapped on this page: the edit form opens straight into choosing its person. */
  const [seatFill, setSeatFill] = useState<{ dayId: string; shiftId: string; role: string; level?: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [invoicing, setInvoicing] = useState(false);
  /** Invoice or receipt shown in the in-app viewer */
  const [sheet, setSheet] = useState<{ kind: "invoice" | "receipt"; token: string } | null>(null);

  // "?pay=<member>" (Team pay → Pay not written): the form opens at that person's amount, once.
  const payLink = useRef(!!payFor);
  useEffect(() => {
    if (!payLink.current || !b || !team.length) return;
    payLink.current = false;
    setEditing(true);
    const u = new URL(window.location.href); u.searchParams.delete("pay");
    window.history.replaceState(null, "", u.pathname + u.search);
  }, [b, team]);

  const days = useMemo(() => [...(b?.eventDays ?? [])].sort((x, y) => (x.date || "9999").localeCompare(y.date || "9999")), [b]);

  if (missing) return (
    <div className="max-w-md mx-auto pt-16">
      <Empty icon={CalendarX} title="Program not found" text="It may have been deleted."><Link href="/programs" className={softBtn}><ArrowLeft className="w-4 h-4" />All programs</Link></Empty>
    </div>
  );
  if (!b) return record.failed ? (
    <div className="max-w-md mx-auto pt-16">
      <div className={card}><NotLoaded what="This program did not load. Check your internet and try again." onRetry={record.retry} className="py-12" /></div>
      <div className="mt-4 flex justify-center"><Link href="/programs" className={softBtn}><ArrowLeft className="w-4 h-4" />All programs</Link></div>
    </div>
  ) : <ProfileSkeleton label="Loading program" />;

  // Money tab, straight at "Costs and profit" (waits for the tab to draw).
  const seeSummary = () => {
    setTab("money");
    let n = 0;
    const go = () => { const el = document.getElementById("program-summary"); if (el) el.scrollIntoView({ behavior: "smooth", block: "start" }); else if (n++ < 20) setTimeout(go, 50); };
    setTimeout(go, 60);
  };

  // ── Numbers ──
  const net = Number(b.grandTotal);
  const paid = Number(b.paidAmount);
  // One rule everywhere (lib/program-money.ts): an inquiry or a quote is an estimate and not owed, a cancelled program asks for nothing.
  const due = dueOf(b), early = notBooked(b.status);
  /** Not paid of the price, also before it is booked (an advance taken then confirms the program). */
  const left = calledOff(b.status) ? 0 : leftOf(b);
  // The VAT inside the price is the government's: never the studio's income or profit.
  const tax = Number((b as { taxAmount?: number | string }).taxAmount ?? 0) || 0, beforeVat = net - tax;
  const entries = b.costEntries ?? [];
  // Cancelled: the money kept minus what the team was really paid (same rule as Reports).
  // Expenses entered in Accounts for this program (Faisal 22-DEC-2026) stay a cost even when it is cancelled.
  const spent = Number(b.spentCost ?? 0);
  const profit = b.status === "cancelled" || b.status === "refunded"
    ? paid - entries.reduce((s, e) => s + entryMoney(b.status, e).bill, 0) - spent
    : Number(b.profitAmount);
  const pct = net > 0 ? Math.min(100, Math.round((paid / net) * 100)) : 0;
  const teamCost = entries.reduce((s, e) => s + Number(e.totalBill || 0), 0);
  const teamOwed = entries.reduce((s, e) => s + entryMoney(b.status, e).due, 0);
  const isCancelled = b.status === "cancelled" || b.status === "refunded";
  // Cancelled: only what the team was really paid is a cost (same rule as Reports).
  const costs = isCancelled
    ? ([["Team pay", entries.reduce((s, e) => s + entryMoney(b.status, e).bill, 0)], ["Paid from Accounts", spent]] as [string, number][]).filter(([, v]) => v > 0)
    : ([["Team pay", teamCost], ["Equipment rent", Number(b.equipCost)], ["Transport", Number(b.transportCost)], ["Album / print", Number(b.albumCost)], ["Other", Number(b.otherCost)], ["Paid from Accounts", spent]] as [string, number][]).filter(([, v]) => v > 0);
  const pays = ((b.payments ?? []) as Pay[]);

  // ── Who / when ──
  const clientName = `${b.client.firstName} ${b.client.lastName ?? ""}`.trim();
  const typeId = days.find(d => d.programType)?.programType;
  const typeName = typeId ? typeNames[typeId] ?? typeId.replace(/-/g, " ") : "";
  const firstDate = days[0]?.date || b.eventDate?.slice(0, 10) || "";
  const lastDate = [...days].reverse().find(d => d.date)?.date || firstDate;
  const dateText = firstDate ? `${fmtDate(firstDate)}${lastDate && lastDate !== firstDate ? ` – ${fmtDate(lastDate)}` : ""}` : "No date yet";
  const who = (mid: string, fallback?: string) => { const m = team.find(t => t.id === mid); return m ? `${m.firstName} ${m.lastName ?? ""}`.trim() : fallback ?? "Someone"; };
  const peopleOf = (day: Booking["eventDays"][number]) =>
    day.shifts.flatMap(s => (s.assignments ?? (s as unknown as { memberIds?: ShiftAssignment[] }).memberIds ?? []).map(a => ({ a, shift: s.label })));
  const crew = new Set(days.flatMap(d => peopleOf(d).map(p => p.a.id))).size;
  /** Seats the package asks for on this day that have nobody yet. */
  const emptyOf = (day: Booking["eventDays"][number]) =>
    day.shifts.flatMap(s => shiftSeats({ needs: s.needs, assignments: s.assignments ?? [] }).filter(n => n.left > 0).map(n => ({ ...n, shiftId: s.id, shift: s.label })));

  // ── Status ──
  const cancelled = b.status === "cancelled" || b.status === "refunded";
  const sc = STATUS_CFG[b.status] ?? STATUS_CFG.inquiry;
  const step = STATUS_PIPELINE.indexOf(normalStatus(b.status));
  const money = moneyState(b, n => formatCurrency(n, b.currency));
  // What happens next by itself (Settings → Programs → Move status by itself).
  const dayAfter = (d: string) => { const t = new Date(`${d}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + 1); return t.toISOString().slice(0, 10); };
  const autoNext = !autoStatus || cancelled ? null
    : normalStatus(b.status) === "confirmed" && firstDate && firstDate > localDateStr() ? `Moves to Shooting on ${fmtDate(firstDate)} by itself`
    : normalStatus(b.status) === "confirmed" && firstDate ? "Moves to Shooting or Editing within the hour"
    : b.status === "in_progress" && lastDate ? `Moves to Editing on ${fmtDate(dayAfter(lastDate))} by itself`
    : b.status === "editing" ? "Becomes Ready when every editor's work is approved"
    : b.status === "delivered" && Number(b.grandTotal) - Number(b.paidAmount) > 0.009 ? "Becomes Completed when it is fully paid"
    : null;
  const next = step >= 0 && step < STATUS_PIPELINE.length - 1 ? STATUS_PIPELINE[step + 1] : null;
  /** Shooting, editing and delivery steps on a program whose first day has not come: most likely a slip. */
  const tooEarly = (s: string) => !!firstDate && firstDate > localDateStr() && ["in_progress", "editing", "ready_for_delivery", "delivered", "completed"].includes(s);
  async function setUnlocked(unlocked: boolean) {
    if (unlocked && !(await askConfirm({
      title: "Unlock delivery for this client?", confirmLabel: "Unlock",
      message: `They will be able to open and download their files although ${formatCurrency(left, b!.currency)} is still due. You can lock it again any time.`,
    }))) return;
    setUnlockBusy(true);
    try {
      const r = await apiFetch(`${API}/bookings/${id}/delivery-unlock`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ unlocked }) });
      if (r.ok) { notify(unlocked ? "Delivery unlocked for this client" : "Delivery locked again"); await load(); }
      else {
        const d = await r.json().catch(() => ({}));
        notify(d.message === "NO_ACCESS" || !d.message ? "Couldn't change it. Please try again." : d.message, { error: true });
      }
    } catch { notify("Couldn't change it. Please try again.", { error: true }); }
    finally { setUnlockBusy(false); }
  }

  async function setStatus(s: string, asked?: string) {
    if (s === b!.status || statusBusy) return;
    const label = STATUS_CFG[s]?.label ?? s;
    // Settings → Programs → "Ask before confirming".
    if (s === "confirmed" && askBeforeConfirm && !(await emailAsks("sendBookingConfirmation", b!.client?.email ?? null)) && !(await askConfirm({
      title: "Mark this program Confirmed?", message: "The client is told their program is confirmed, if that email is on in Settings → Notifications.", confirmLabel: "Mark confirmed",
    }))) return;
    // Work that comes after the program, on a program that hasn't happened yet — most likely a slip.
    // Asked once: when it was already moved on early by hand, the next steps don't ask again (Leads audit 10-DEC-2026).
    if (tooEarly(s) && !tooEarly(b!.status) && !(await askConfirm({
      title: "This program hasn't happened yet", message: `Its date is ${fmtDate(firstDate)}. Mark it ${label} anyway? It will not move by itself after that.`, confirmLabel: `Mark ${label}`,
    }))) return;
    // Completed with money still due from the client: say so (it never blocks; "Completed" usually means all settled).
    if (s === "completed" && left > 0.009 && !(await askConfirm({
      title: "Money is still due", message: `${b!.client ? `${b!.client.firstName} still owes` : "The client still owes"} ${formatCurrency(left, b!.currency)}. Mark it Completed anyway? The due stays on the program and in Payments → Due.`, confirmLabel: "Mark Completed",
    }))) return;
    // Settings → Notifications → "Ask before emailing a client".
    const q = s === "cancelled" ? asked ?? null : await askStatusChange(b!, s, cancelled ? { label: "Open again", title: "Open this program again?" } : { label: `Mark ${label}` });
    if (q === null) return;
    setStatusBusy(true);
    try {
      const r = await apiFetch(`${API}/bookings/${id}/status${q}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: s }) });
      if (r.ok) {
        // The program may move one more step by itself (Delivered and fully paid → Completed): say where it ended.
        const saved = await r.json().catch(() => null);
        const ended = saved?.status && saved.status !== s ? STATUS_CFG[saved.status]?.label : null;
        notify(!ended ? `Marked ${label}` : saved.status === "completed" ? `Marked ${label} — nothing is due, so it is now ${ended}` : `Marked ${label} — it moved on by itself to ${ended}`);
        await load();
      } else {
        const d = await r.json().catch(() => ({}));
        notify((Array.isArray(d.message) ? d.message[0] : d.message) || "Couldn't change the status. Please try again.", { error: true });
      }
    } finally { setStatusBusy(false); }
  }
  async function cancelProgram() {
    // Money was paid: ask what happens to it (kept by default, or some / all given back).
    if (paid > 0.009) { setRefundOpen("cancel"); return; }
    const q = await askStatusChange(b!, "cancelled", { label: "Mark cancelled", title: "Cancel this program?", message: "It will be marked as cancelled. You can reopen it later.", back: "Keep it", sure: true });
    if (q !== null) setStatus("cancelled", q);
  }
  async function makeInvoice() {
    setInvoicing(true);
    try {
      const r = await apiFetch(`${API}/studio-invoices/generate/${id}`, { method: "POST" });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.publicToken) setSheet({ kind: "invoice", token: d.publicToken });
      else if (!r.ok) router.push("/invoices");
    } catch { /* silent */ } finally { setInvoicing(false); }
  }

  // ── What to do next ──
  const todos: Todo[] = [];
  if (!cancelled) {
    const before = ["inquiry", "quote_sent", "confirmed", "advance_received"].includes(b.status);
    const done = ["delivered", "completed"].includes(b.status);
    const undated = days.filter(d => !d.date).length;
    const empty = days.filter(d => peopleOf(d).length === 0);
    if (days.length === 0 && !done) todos.push({ tone: "amber", icon: CalendarDays, title: "No days added yet", sub: "Add the date and place of the shoot", run: () => setEditing(true) });
    else if (undated > 0 && !done) todos.push({ tone: "amber", icon: CalendarDays, title: undated === 1 ? "One day has no date" : `${undated} days have no date`, sub: "Set the date so it shows on the calendar", run: () => setEditing(true) });
    if (empty.length > 0 && !done && b.status !== "editing" && b.status !== "ready_for_delivery")
      todos.push({ tone: "amber", icon: Users, title: empty.length === days.length ? "Nobody on the team yet" : `Nobody on ${[...new Set(empty.map(d => d.eventType || "a day"))].join(", ")} yet`, sub: "Put photographers and cinematographers on the shift", run: () => setEditing(true) });
    // Someone on a coming day who was removed from the team (or switched off) will not come.
    const gone = done || !team.length || team.length >= 100 ? [] : [...new Map(days.filter(d => !d.date || d.date >= today()).flatMap(d => peopleOf(d))
      .filter(({ a }) => { const t = team.find(m => m.id === a.id); return !!a.id && a.id !== user?.id && (!t || t.isActive === false); }).map(({ a }) => [a.id, a.name])).values()];
    if (gone.length) todos.push({ tone: "red", icon: Users, title: `${gone.join(", ")} ${gone.length > 1 ? "are" : "is"} not in your team any more`, sub: "Put someone else on the shift", run: () => setEditing(true) });
    if (b.oldAgreement && !done)
      todos.push({ tone: "amber", icon: FileText, title: "The agreement has the old date", sub: b.oldAgreement.status === "signed" ? "It is signed. Make a new one with the new date" : "Change it before the client signs", run: () => setTab("documents") });
    // Editors chosen after the program was made have no line on the team bill until someone writes it.
    for (const e of done ? [] : b.editorAssignments ?? []) if (team.length && editorPayMissing(b.costEntries, e.userId, e.role, team))
      todos.push({ tone: "amber", icon: Wallet, title: `Pay not set for ${`${e.user?.firstName ?? "an editor"} ${e.user?.lastName ?? ""}`.trim()}`, sub: `${e.role === "photo_editor" ? "Photo" : "Video"} editor, not on this program's team bill yet`, run: () => { setPayFor(e.userId); setEditing(true); } });
    if (early && Number(b.advanceAmount) > 0 && paid + 0.009 < Number(b.advanceAmount))
      todos.push({ tone: "violet", icon: Wallet, title: "Take the advance to book it", sub: `${formatCurrency(Number(b.advanceAmount) - paid, b.currency)} advance. A payment confirms the program`, run: () => setPaymentOpen(true) });
    else if (before && Number(b.advanceAmount) > 0 && paid + 0.009 < Number(b.advanceAmount))
      todos.push({ tone: "violet", icon: Wallet, title: "Advance not received yet", sub: `${formatCurrency(Number(b.advanceAmount) - paid, b.currency)} of ${formatCurrency(Number(b.advanceAmount), b.currency)} to collect`, run: () => setPaymentOpen(true) });
    if (before && lastDate && lastDate < today()) {
      if (b.status === "inquiry" || b.status === "quote_sent")
        todos.push({ tone: "violet", icon: ArrowRight, title: "The date has passed — confirm or cancel?", sub: "It was never confirmed. Confirm it if it happened", run: () => setStatus("confirmed") });
      else if (!autoStatus)
        todos.push({ tone: "violet", icon: ArrowRight, title: "The program date has passed", sub: "Move it to Editing", run: () => setStatus("editing") });
    }
    if (done && due > 0.009)
      todos.push({ tone: "red", icon: Wallet, title: `Balance due: ${formatCurrency(due, b.currency)}`, sub: "Delivered, but not fully paid", run: () => setPaymentOpen(true) });
    if ((done || b.status === "ready_for_delivery") && teamOwed > 0.009)
      todos.push({ tone: "amber", icon: Users, title: `Team pay due: ${formatCurrency(teamOwed, b.currency)}`, sub: "Pay the people who worked on this program", run: () => setTab("team") });
  }
  const order = { red: 0, violet: 1, amber: 2 } as const;
  todos.sort((x, y) => order[x.tone] - order[y.tone]);

  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: "overview", label: "Overview" },
    { id: "money", label: "Money", count: pays.length },
    { id: "team", label: "Team", count: crew },
    { id: "raw", label: "Raw files" },
    { id: "editing", label: "Editing" },
    { id: "delivery", label: "Delivery" },
    { id: "documents", label: "Documents" },
  ];

  const dayRow = (day: Booking["eventDays"][number], i: number, full: boolean) => {
    const people = peopleOf(day);
    return (
      <div key={day.id} className="px-4 py-3.5 flex items-start gap-3">
        <DateBox date={day.date || undefined} />
        <div className="flex-1 min-w-0">
          <p className="text-[14.5px] font-semibold text-[#17151F] flex items-center gap-1.5 min-w-0">
            <span className="truncate">{day.eventType || `Day ${i + 1}`}</span>
            {/* The day's side, when it is not the program's (shown at the top) */}
            {daySide(day, b.coverageSide) !== cleanSide(b.coverageSide) && <SideBadge side={daySide(day, b.coverageSide)} className="flex-shrink-0" />}
          </p>
          <p className="text-[12.5px] text-[#6B6680] flex flex-wrap items-center gap-x-2 mt-0.5">
            <span>{day.date ? fmtDate(day.date) : "No date yet"}</span>
            {day.location && <span className="inline-flex items-center gap-0.5 min-w-0"><MapPin className="w-3 h-3 flex-shrink-0" /><span className="truncate">{day.location}</span></span>}
            {isMapLink(day.mapUrl) && <a href={day.mapUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#1F8A5B] hover:underline">Map</a>}
            {!full && <span>· {people.length ? `${people.length} on the team` : "nobody yet"}</span>}
            {!full && emptyOf(day).length > 0 && <span className="font-semibold text-[#9A6412]">· {emptyOf(day).reduce((n, x) => n + x.left, 0)} empty</span>}
          </p>
          {/* A shift with a name but no time yet (e.g. the client's "Morning") still shows its name. */}
          {day.shifts.some(s => timeRange(s.start, s.end) || s.label?.trim()) && (
            <p className="mt-1 flex flex-wrap gap-1.5">
              {day.shifts.map(s => (
                <span key={s.id} className="inline-flex items-center gap-1 h-6 px-2 rounded-full bg-[#EEE8FD] text-[11.5px] font-semibold text-[#5B3FD0]">
                  <Clock className="w-3 h-3" />{s.label}{timeRange(s.start, s.end) ? ` · ${timeRange(s.start, s.end)}` : ""}
                </span>
              ))}
            </p>
          )}
          {full && (people.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {people.map(({ a, shift }, k) => (
                <span key={`${a.id}-${a.role}-${k}`} className="inline-flex items-start gap-2 max-w-full min-w-0 px-2.5 py-1.5 rounded-[12px] bg-[#F5F3FA] text-[12px] text-[#17151F]">
                  <User className="w-3.5 h-3.5 mt-[2px] text-[#6B6680] flex-shrink-0" />
                  <span className="min-w-0 flex flex-col">
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span className="font-semibold truncate">{who(a.id, a.name)}</span>
                      {team.find(t => t.id === a.id)?.isOwner && <OwnerMark />}
                      {a.lead && <span className="flex-shrink-0 inline-flex items-center h-[18px] px-1.5 rounded-full bg-[#FFF4DC] text-[10.5px] font-bold text-[#6B4300] whitespace-nowrap">Team lead</span>}
                    </span>
                    <span className="text-[11.5px] text-[#6B6680] leading-snug">{a.level ? `${LEVEL_LABELS[a.level] ?? a.level} ` : ""}{ROLE_LABEL[a.role] ?? a.role.replace(/_/g, " ")}{day.shifts.length > 1 ? ` · ${shift}` : ""}{a.setup ? ` · ${SETUP_LABEL[a.setup] ?? a.setup}` : ""}</span>
                  </span>
                </span>
              ))}
            </div>
          ) : emptyOf(day).length === 0 && <p className="mt-1.5 text-[12.5px] text-[#A29DB3]">Nobody on this day yet.</p>)}
          {full && !cancelled && emptyOf(day).length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {emptyOf(day).map(n => (
                <button key={`${n.shiftId}-${n.role}-${n.level ?? ""}`} type="button"
                  onClick={() => { setSeatFill({ dayId: day.id, shiftId: n.shiftId, role: n.role, level: n.level }); setEditing(true); }}
                  aria-label={`Add a person: ${crewLabel(n.role, n.level)}${day.shifts.length > 1 ? `, ${n.shift}` : ""}`}
                  className="inline-flex items-center gap-2 max-w-full min-w-0 pl-1.5 pr-3 py-1.5 rounded-[12px] border-[1.5px] border-dashed border-[#E9C98A] bg-[#FFF9EE] text-left hover:bg-[#FFF2DA] transition-colors">
                  <span aria-hidden className="w-6 h-6 rounded-full bg-white border border-[#E9C98A] text-[#9A6412] flex items-center justify-center flex-shrink-0"><Plus className="w-3.5 h-3.5" /></span>
                  <span className="min-w-0 flex flex-col leading-tight">
                    <span className="text-[12px] font-semibold text-[#17151F] truncate">{crewLabel(n.role, n.level)}{n.left > 1 ? ` × ${n.left}` : ""}</span>
                    <span className="text-[11px] text-[#9A6412]">Not given yet{day.shifts.length > 1 ? ` · ${n.shift}` : ""}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  };
  const payRow = (p: Pay) => (
    <Row key={p.id} onClick={p.receiptToken ? () => setSheet({ kind: "receipt", token: p.receiptToken! }) : undefined}
      lead={<span className="w-[38px] h-[38px] rounded-full bg-[#E7F5EE] text-[#1F8A5B] flex items-center justify-center flex-shrink-0"><ArrowDownLeft className="w-[18px] h-[18px]" /></span>}
      title={p.paymentDate ? fmtDate(p.paymentDate) : "Payment"}
      sub={[METHOD[p.paymentMethod ?? ""] ?? p.paymentMethod?.replace(/_/g, " "), p.receiver ? `Received by ${p.receiver.name}` : null, p.receiptNumber ? `Receipt ${p.receiptNumber}` : null, p.notes].filter(Boolean).join(" · ") || "Payment"}
      right={<span className="text-[14.5px] font-bold text-[#1F8A5B] tabular-nums">+{formatCurrency(Number(p.amount), b.currency)}</span>} />
  );
  const refunds = (b.refunds ?? []).filter(r => r.id);
  const refunded = refunds.reduce((s, r) => s + Number(r.amount), 0);
  async function removeRefund(id: string, amount: number) {
    if (!(await askConfirm({ title: "Remove this refund?", message: `Use this only if it was entered by mistake. ${formatCurrency(amount, b!.currency)} counts as paid again and comes back into the account.`, confirmLabel: "Remove refund", danger: true }))) return;
    const r = await apiFetch(`${API}/refunds/${id}`, { method: "DELETE" }).catch(() => null);
    if (r?.ok) { notify("Refund removed"); await load(); return; }
    const m = (r ? await r.json().catch(() => null) : null)?.message;
    notify((Array.isArray(m) ? m[0] : m) || "Couldn't remove the refund. Please try again.", { error: true });
  }
  const refundRow = (r: (typeof refunds)[number]) => (
    <Row key={r.id}
      lead={<span className="w-[38px] h-[38px] rounded-full bg-[#F1EFF6] text-[#4A4658] flex items-center justify-center flex-shrink-0"><ArrowUpRight className="w-[18px] h-[18px]" /></span>}
      title={r.refundDate ? fmtDate(r.refundDate) : "Refund"}
      sub={["Given back", METHOD[r.method ?? ""] ?? r.method?.replace(/_/g, " "), r.note].filter(Boolean).join(" · ")}
      right={<span className="inline-flex items-center gap-2">
        <span className="text-[14.5px] font-bold text-[#4A4658] tabular-nums">−{formatCurrency(Number(r.amount), b.currency)}</span>
        <button type="button" onClick={() => removeRefund(r.id!, Number(r.amount))} aria-label="Remove this refund" className="w-8 h-8 rounded-full hover:bg-[#FDECEF] text-[#9A95A8] hover:text-[#C2304F] inline-flex items-center justify-center"><Trash2 className="w-4 h-4" /></button>
      </span>} />
  );
  const changeBtn = <button type="button" onClick={() => setEditing(true)} className={linkBtn}><Edit3 className="w-3.5 h-3.5" />Change</button>;

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <Link href="/programs" className="h-9 pl-2.5 pr-3.5 rounded-full bg-white hover:bg-[#F5F3FA] text-[13px] font-semibold text-[#4A4658] inline-flex items-center gap-1 shadow-[0_1px_2px_rgba(22,18,40,.06)]">
          <ArrowLeft className="w-4 h-4" />Programs
        </Link>
      </div>

      {record.failed && <div className={cn(card, "mb-4")}><NotLoaded what="The newest version of this program did not load. What you see may be old." onRetry={record.retry} className="py-5" /></div>}
      {notHere.map(x => <div key={x.name} className={cn(card, "mb-4")}><NotLoaded what={`Your ${x.name} did not load, so parts of this page are missing.`} onRetry={x.s.retry} className="py-5" /></div>)}

      <div className="lg:grid lg:grid-cols-[340px_minmax(0,1fr)] lg:gap-5 lg:items-start">
        {/* ── Left: what + where it stands + money ──────────────────────── */}
        <aside className="lg:sticky lg:top-20 space-y-4 mb-4 lg:mb-0">
          <div className={cn(card, "p-5", more && "relative z-30")}>
            <div className="flex items-center gap-4 lg:flex-col lg:text-center lg:gap-3">
              <Tile icon={Camera} color="deep" size={64} className="rounded-[20px]" />
              <div className="flex-1 min-w-0 lg:flex-none lg:w-full">
                <h1 className="text-[21px] font-extrabold tracking-[-0.02em] text-[#17151F] leading-tight break-words">{b.eventName || b.bookingNumber}</h1>
                {/* Client and dates each on their own line when they don't fit: a date is never cut off. */}
                <p className="text-[13px] text-[#6B6680] mt-0.5 flex flex-wrap gap-x-1.5 lg:justify-center">
                  <Link href={`/clients/${b.client.id}`} className="font-semibold text-[#5B3FD0] hover:underline max-w-full truncate">{clientName}</Link>
                  <span className="whitespace-nowrap tabular-nums">{dateText}</span>
                </p>
                <div className="flex flex-wrap gap-1.5 mt-2 lg:justify-center">
                  {typeName && <Chip tone="grey">{typeName}</Chip>}
                  <SideBadge side={b.coverageSide} className="h-6 text-[12px]" />
                  <span className="h-6 px-2 rounded-full text-[12px] font-mono text-[#6B6680] inline-flex items-center">{b.bookingNumber}</span>
                </div>
              </div>
            </div>
            {/* Who brought this program; without one, where the client first came from (in grey). */}
            {b.referrer
              ? <CameThrough referrer={b.referrer} className="mt-3 pt-3 border-t border-[#EEEBF4]" />
              : <CameThrough lead="Client " referrer={b.clientReferrer} legacyName={b.client.referredByName} source={b.client.source} className="mt-3 pt-3 border-t border-[#EEEBF4]" />}
            <RecordHistory type="booking" id={b.id} version={b.updatedAt} className="mt-3 pt-2 border-t border-[#EEEBF4]" />
            <div ref={moreRef} className="grid grid-cols-4 gap-1 mt-5 relative">
              <QuickAction icon={Wallet} label="Payment" tone="bg-[#E7F5EE] text-[#1F8A5B]" onClick={() => setPaymentOpen(true)} disabled={left <= 0} />
              <QuickAction icon={MessageCircle} label="WhatsApp" tone="bg-[#E7F5EE] text-[#1F8A5B]" onClick={() => setWaOpen(true)} disabled={!b.client.phone} />
              <QuickAction icon={Edit3} label="Edit" tone="bg-[#EEE8FD] text-[#5B3FD0]" onClick={() => setEditing(true)} />
              <QuickAction icon={MoreHorizontal} label="Options" tone="bg-[#F1EFF6] text-[#17151F]" onClick={() => setMore(v => !v)} />
              {more && (
                <>
                  <div role="menu" className={cn("absolute right-0 top-[76px] w-56", MENU_CLS)}>
                    <button role="menuitem" type="button" disabled={invoicing} onClick={() => { setMore(false); makeInvoice(); }} className={MENU_ITEM}><FileText className="w-4 h-4 text-[#6B6680]" />Open invoice</button>
                    <button role="menuitem" type="button" onClick={() => { setMore(false); router.push(`/clients/${b.client.id}`); }} className={MENU_ITEM}><User className="w-4 h-4 text-[#6B6680]" />Client profile</button>
                    <div className="my-1 border-t border-[#EEEBF4]" />
                    {cancelled
                      ? <button role="menuitem" type="button" onClick={() => { setMore(false); setStatus("confirmed"); }} className={MENU_ITEM}><RotateCcw className="w-4 h-4 text-[#6B6680]" />Reopen program</button>
                      : <button role="menuitem" type="button" onClick={() => { setMore(false); cancelProgram(); }} className={cn(MENU_ITEM, "!text-[#823072]")}><XCircle className="w-4 h-4" />Mark cancelled</button>}
                    <button role="menuitem" type="button" onClick={() => { setMore(false); setDeleting(true); }} className={cn(MENU_ITEM, "!text-[#C2304F] hover:!bg-[#FDECEF]")}><Trash2 className="w-4 h-4" />Delete program</button>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Status */}
          <div className={cn(card, "p-5")}>
            {cancelled ? (
              <>
                <p className="text-[12px] font-bold tracking-[0.06em] uppercase text-[#8A8599]">Status</p>
                <div className="mt-0.5 flex items-center gap-2 flex-wrap">
                  <p className="text-[22px] font-extrabold tracking-[-0.02em] text-[#8A2E2E] leading-tight">{sc.label}</p>
                  {money && <span className={cn("h-6 px-2.5 rounded-full text-[12px] font-bold inline-flex items-center tabular-nums", MONEY_TONE[money.tone])}>{money.label}</span>}
                </div>
                <button type="button" disabled={statusBusy} onClick={() => setStatus("confirmed")} className="mt-3 w-full h-11 rounded-full bg-[#EEE8FD] hover:bg-[#E2D9FC] text-[#5B3FD0] text-sm font-semibold inline-flex items-center justify-center gap-2">
                  {statusBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <RotateCcw className="w-4 h-4" />}Reopen program
                </button>
              </>
            ) : (
              <>
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-[12px] font-bold tracking-[0.06em] uppercase text-[#8A8599]">Status</p>
                  <p className="text-[12.5px] text-[#6B6680]">Step {Math.max(1, step + 1)} of {STATUS_PIPELINE.length}</p>
                </div>
                <div className="mt-0.5 flex items-center gap-2 flex-wrap">
                  <p className="text-[22px] font-extrabold tracking-[-0.02em] text-[#17151F] leading-tight">{sc.label}</p>
                  {money && <span className={cn("h-6 px-2.5 rounded-full text-[12px] font-bold inline-flex items-center tabular-nums", MONEY_TONE[money.tone])}>{money.label}</span>}
                </div>
                {autoNext && <p className="mt-1 text-[12.5px] text-[#6B6680]">{autoNext}</p>}
                <div className="mt-3 flex gap-1" role="group" aria-label="Program steps">
                  {STATUS_PIPELINE.map((s, i) => (
                    // Not buttons: the thin bars were too easy to press by mistake. "Change" is the way to move.
                    <span key={s} title={STATUS_CFG[s]?.label} aria-label={`${STATUS_CFG[s]?.label}${i === step ? " (now)" : ""}`} aria-current={i === step ? "step" : undefined} role="img"
                      className={cn("flex-1 block h-2 rounded-full", i < step ? "bg-[#7D5CEF]" : i === step ? "bg-[#17151F]" : "bg-[#E9E6F0]")} />
                  ))}
                </div>
                <div className="mt-1.5 flex justify-between text-[11.5px] text-[#8A8599]"><span>{STATUS_CFG[STATUS_PIPELINE[0]].label}</span><span>{STATUS_CFG[STATUS_PIPELINE[STATUS_PIPELINE.length - 1]].label}</span></div>
                <div className="mt-3 flex gap-2">
                  {/* No one-press "Move to" for a step that cannot be true yet (the program has not happened). */}
                  {next && !tooEarly(next) && (
                    <button type="button" disabled={statusBusy} onClick={() => setStatus(next)} className="flex-1 min-w-0 h-11 rounded-full bg-[#7D5CEF] hover:bg-[#6B4AE0] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 px-3">
                      {statusBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4 flex-shrink-0" />}<span className="truncate">Move to {STATUS_CFG[next].label}</span>
                    </button>
                  )}
                  <select aria-label="Change status" value="" disabled={statusBusy} onChange={e => { if (e.target.value) setStatus(e.target.value); }}
                    className={cn("h-11 rounded-full bg-[#F1EFF6] hover:bg-[#E9E6F0] text-[#17151F] text-sm font-semibold pl-4 pr-2 cursor-pointer", next && !tooEarly(next) ? "w-[108px] flex-shrink-0" : "flex-1")}>
                    <option value="" disabled hidden>Change</option>
                    {STATUS_PIPELINE.map(s => <option key={s} value={s} disabled={s === b.status}>{STATUS_CFG[s].label}{s === b.status ? " (now)" : ""}</option>)}
                  </select>
                </div>
              </>
            )}
          </div>

          {/* Money at a glance */}
          {(net > 0 || paid > 0) && <div className={cn(card, "p-5")}>
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-[12px] font-bold tracking-[0.06em] uppercase text-[#8A8599]">{cancelled ? "Cancelled" : early ? "Estimate" : due > 0 ? "Client due" : "Money"}</p>
              <p className="text-[12.5px] text-[#6B6680]">{early ? "Estimated profit" : "Profit"} <span className={cn("font-bold tabular-nums", profit >= 0 ? "text-[#1F8A5B]" : "text-[#C2304F]")}>{formatCurrency(profit, b.currency)}</span></p>
            </div>
            <p className={cn("text-[30px] font-extrabold tracking-[-0.02em] tabular-nums leading-tight mt-0.5", due > 0 ? "text-[#C2304F]" : "text-[#17151F]")}>
              {cancelled ? `${formatCurrency(paid, b.currency)} kept` : early ? formatCurrency(net, b.currency) : due > 0 ? formatCurrency(due, b.currency) : net > 0 ? "All paid" : formatCurrency(0, b.currency)}
            </p>
            <div className="mt-3 h-2 rounded-full bg-[#F1EFF6] overflow-hidden" role="progressbar" aria-label="Paid so far" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-full rounded-full bg-[#1F8A5B] transition-[width] duration-500" style={{ width: `${pct}%` }} />
            </div>
            {early && <p className="mt-2 text-[12.5px] text-[#6B6680]">Not booked yet, so nothing is due.</p>}
            {refunded > 0.009 && <p className="mt-2 text-[12.5px] text-[#6B6680]">{formatCurrency(refunded, b.currency)} given back to the client</p>}
            <div className="mt-2.5 flex justify-between text-[13px]">
              <span className="text-[#6B6680]">{cancelled ? "Kept" : "Paid"} <span className="font-bold text-[#1F8A5B] tabular-nums">{formatCurrency(paid, b.currency)}</span></span>
              <span className="text-[#6B6680]">of <span className="font-bold text-[#17151F] tabular-nums">{formatCurrency(net, b.currency)}</span></span>
            </div>
            {/* One press to the full sum: price, every cost, who was paid, profit. */}
            <button type="button" onClick={seeSummary} className="mt-3 w-full h-11 rounded-full bg-[#F1EFF6] hover:bg-[#E9E6F0] text-[#17151F] text-sm font-semibold inline-flex items-center justify-center gap-1.5">
              See costs and profit<ChevronRight className="w-4 h-4" />
            </button>
            {left > 0 && (
              <button type="button" onClick={() => setPaymentOpen(true)} className="mt-2 w-full h-11 rounded-full bg-[#1F8A5B] hover:bg-[#18724A] text-white text-sm font-semibold inline-flex items-center justify-center gap-2">
                <Wallet className="w-4 h-4" />Record payment
              </button>
            )}
          </div>}
        </aside>

        {/* ── Right: next step + tabs ───────────────────────────────────── */}
        <div className="min-w-0">
          {todos.length > 0 && (
            <Section title={<span className="inline-flex items-center gap-1.5"><BellRing className="w-3.5 h-3.5" />Next step</span>}>
              <List>
                {todos.map((t, i) => (
                  <Row key={i} onClick={t.run} title={t.title} sub={t.sub}
                    lead={<span className={cn("w-[38px] h-[38px] rounded-full flex items-center justify-center flex-shrink-0", TODO_TONE[t.tone])}><t.icon className="w-[18px] h-[18px]" /></span>} />
                ))}
              </List>
            </Section>
          )}

          <TabBar tabs={tabs} value={tab} onChange={setTab} label="Program sections" />

          {tab === "overview" && <EmailProblemNote email={b.client.email} className="mb-4" />}
          {tab === "overview" && (
            <>
              <Section title="Days" action={days.length ? <button type="button" onClick={() => setTab("team")} className={linkBtn}>Team<ChevronRight className="w-3.5 h-3.5" /></button> : undefined}>
                {days.length ? <div className={cn(card, "divide-y divide-[#EEEBF4]")}>{days.map((d, i) => dayRow(d, i, false))}</div> : (
                  <Empty icon={CalendarDays} title="No days added yet" text="Add the date and place of the shoot.">
                    <button type="button" onClick={() => setEditing(true)} className={softBtn}><Plus className="w-4 h-4" />Add days</button>
                  </Empty>
                )}
              </Section>
              {pays.length > 0 && (
                <Section title="Latest payments" action={<button type="button" onClick={() => setTab("money")} className={linkBtn}>See all<ChevronRight className="w-3.5 h-3.5" /></button>}>
                  <List>{pays.slice(0, 3).map(payRow)}</List>
                </Section>
              )}
              <PrivateNotes key={`t${b.id}`} field="teamNotes" booking={b} people={notePeople(team, b.eventDays)} onSaved={notes => change(cur => ({ ...cur, teamNotes: notes }))} />
              <PrivateNotes key={b.id} booking={b} people={managerPeople(team)} onSaved={notes => change(cur => ({ ...cur, internalNotes: notes }))} />
            </>
          )}

          {tab === "money" && (
            <>
              <div className="grid grid-cols-3 gap-2 sm:gap-3 mb-4">
                {[
                  { label: early ? "Estimate" : "Total", value: net, cls: "text-[#17151F]" },
                  { label: "Paid", value: paid, cls: "text-[#1F8A5B]" },
                  { label: "Due", value: due, cls: due > 0 ? "text-[#C2304F]" : "text-[#17151F]" },
                ].map(x => (
                  <div key={x.label} className={cn(card, "!rounded-[18px] px-3 sm:px-4 py-3 min-w-0")}>
                    <p className="text-[12px] font-semibold text-[#6B6680]">{x.label}</p>
                    <p className={cn("text-[15px] sm:text-[18px] font-extrabold tabular-nums truncate", x.cls)}>{formatCurrency(x.value, b.currency)}</p>
                  </div>
                ))}
              </div>
              <Section title="Payments from the client" action={left > 0 ? <button type="button" onClick={() => setPaymentOpen(true)} className={linkBtn}><Plus className="w-3.5 h-3.5" />Record payment</button> : undefined}>
                {pays.length ? <List>{pays.map(payRow)}</List> : <Empty icon={Wallet} title="No payments yet" text="Money the client pays shows here, newest first." />}
              </Section>
              {(refunds.length > 0 || paid > 0.009) && (
                <Section title="Money given back" action={paid > 0.009 ? <button type="button" onClick={() => setRefundOpen("refund")} className={linkBtn}><RotateCcw className="w-3.5 h-3.5" />Give money back</button> : undefined}>
                  {refunds.length ? <List>{refunds.map(refundRow)}</List> : (
                    <p className="text-[13px] text-[#6B6680] px-1">Nothing given back.<Hint text="If the client gets money back (a cancelled program, paid too much, a later discount), record it here: the payments stay as they were." /></p>
                  )}
                </Section>
              )}
              <div id="program-summary" className="scroll-mt-24" />
              <OwnPayCard booking={b} userId={user?.role === "owner" ? user.id : undefined} net={net} profit={profit} onSaved={load} onWrite={() => { setPayFor(user?.id ?? null); setEditing(true); }} />
              <Section title={early ? "Estimated costs and profit" : "Costs and profit"} action={changeBtn}>
                <div className={cn(card, "divide-y divide-[#EEEBF4]")}>
                  <MoneyLine l="Price" v={formatCurrency(Number(b.totalAmount), b.currency)} />
                  {Number(b.discountAmount) > 0 && <MoneyLine l="Discount" v={`− ${formatCurrency(Number(b.discountAmount), b.currency)}`} />}
                  {tax > 0 && <MoneyLine l="VAT" v={`+ ${formatCurrency(tax, b.currency)}`} />}
                  <MoneyLine l={isCancelled ? "Total (not asked for any more)" : tax > 0 ? `${early ? "Client would pay" : "Client pays"}, with VAT` : "Total"} v={formatCurrency(net, b.currency)} strong={!isCancelled} />
                  {isCancelled && <MoneyLine l="Kept from the client" v={formatCurrency(paid, b.currency)} strong />}
                  {/* Client pays − VAT = the studio's income; income − costs = profit. */}
                  {tax > 0 && !isCancelled && <MoneyLine l="VAT, goes to the government" v={`− ${formatCurrency(tax, b.currency)}`} />}
                  {tax > 0 && !isCancelled && <MoneyLine l={early ? "Estimated income without VAT" : "Income without VAT"} v={formatCurrency(beforeVat, b.currency)} strong />}
                  {costs.map(([l, v]) => <MoneyLine key={l} l={l} v={`− ${formatCurrency(v, b.currency)}`} />)}
                  {costs.length === 0 && <MoneyLine l="Costs" v={<span className="text-[#8A8599] font-medium">None yet</span>} />}
                  <MoneyLine l={`${early ? "Estimated profit" : "Profit"}${beforeVat > 0 && !isCancelled ? ` · ${Math.round((profit / beforeVat) * 100)}%` : ""}`} v={formatCurrency(profit, b.currency)} strong tone={profit >= 0 ? "green" : "red"} />
                </div>
                {profit < 0 && b.status !== "cancelled" && (
                  <p role="note" className="mt-2 text-[13px] text-[#9C2340] bg-[#FDECEF] rounded-[12px] px-3.5 py-2.5">
                    This program costs more than the client pays: a loss of {formatCurrency(-profit, b.currency)}. Check the price or the team pay.
                  </p>
                )}
              </Section>
              <ProgramTeamCosts bookingId={b.id} onChanged={load} />
            </>
          )}

          {tab === "team" && (
            <>
              <Section title="Days and team" action={changeBtn}>
                {days.length ? <div className={cn(card, "divide-y divide-[#EEEBF4]")}>{days.map((d, i) => dayRow(d, i, true))}</div> : (
                  <Empty icon={Users} title="No days added yet" text="Add a day, then put your team on it.">
                    <button type="button" onClick={() => setEditing(true)} className={softBtn}><Plus className="w-4 h-4" />Add days</button>
                  </Empty>
                )}
              </Section>
              <OwnPayCard booking={b} userId={user?.role === "owner" ? user.id : undefined} net={net} profit={profit} onSaved={load} onWrite={() => { setPayFor(user?.id ?? null); setEditing(true); }} />
              <div className="mb-6"><TeamPaySection booking={b} onSaved={load} canPay={mayPay(user)} team={team} onPay={userId => { setPayFor(userId); setEditing(true); }} /></div>
            </>
          )}

          {tab === "raw" && <RawDriveSection booking={b} teamMembers={team} />}

          {tab === "editing" && (
            <Section>
              <div className={cn(card, "p-3 space-y-3")}>
                <EditorsSection key={`ed-${editVer.editors}`} booking={b} teamMembers={team} onSaved={load} onReviewed={() => setEditVer(v => ({ ...v, changes: v.changes + 1 }))}
                  onPay={userId => { setPayFor(userId); setEditing(true); }} />
                <ClientChanges bookingId={b.id} refresh={editVer.changes} onChanged={() => { load(); setEditVer(v => ({ ...v, editors: v.editors + 1 })); }} />
                <button type="button" onClick={() => setTab("raw")} className="w-full rounded-2xl border border-[#E6E2EE] p-3 flex items-center gap-3 text-left hover:border-[#CFC8DD] transition-colors">
                  <Tile icon={HardDrive} color="green" size={36} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-bold text-[#17151F]">Raw files</span>
                    <span className="block text-[12px] text-[#6B6680] truncate">Upload cards and manage copies in the Raw files tab</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#A29DB3] flex-shrink-0" />
                </button>
                {musicOn && (
                  <Link href={`/music-selection/${b.id}`} className="w-full rounded-2xl border border-[#E6E2EE] p-3 flex items-center gap-3 text-left hover:border-[#CFC8DD] transition-colors">
                    <Tile icon={ListMusic} color="orchid" size={36} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-bold text-[#17151F]">Music selection</span>
                      <span className="block text-[12px] text-[#6B6680] truncate">Choose the songs the client may pick for each video, and see what they chose</span>
                    </span>
                    <ChevronRight className="w-4 h-4 text-[#A29DB3] flex-shrink-0" />
                  </Link>
                )}
                <CreativeBriefSection booking={b} onSaved={load} />
              </div>
            </Section>
          )}

          {tab === "delivery" && (
            <Section>
              <div className={cn(card, "p-3 space-y-3")}>
                <DeliveryOverview booking={b} />
                {lockRule.lock && left > 0.009 && (() => {
                  const open = !!b.deliveryUnlocked;
                  const may = user?.role !== "manager" || lockRule.managerCan;
                  return (
                    <div className={cn("rounded-[16px] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center gap-3", open ? "bg-[#E7F5EE]" : "bg-[#FBF2FA]")}>
                      <div className="flex-1 min-w-0">
                        <p className={cn("text-[14px] font-bold inline-flex items-center gap-1.5", open ? "text-[#17633F]" : "text-[#7A2A6C]")}>
                          {open ? <LockOpen className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                          {open ? "Open for the client" : "Locked for the client"}
                        </p>
                        <p className="mt-0.5 text-[13px] text-[#4A4658]">
                          {open ? `The client can open the files although ${formatCurrency(left, b.currency)} is still due.`
                            : `${formatCurrency(left, b.currency)} is still due, so the client can't open the files yet.`}
                          {!may && " Only the studio owner can change this."}
                        </p>
                      </div>
                      {may && (
                        <button type="button" disabled={unlockBusy} onClick={() => setUnlocked(!open)}
                          className={cn("h-10 px-4 rounded-full text-sm font-semibold flex-shrink-0 disabled:opacity-60",
                            open ? "bg-white text-[#17151F] border border-[#E4E0EC]" : "bg-[#17151F] text-white")}>
                          {open ? "Lock again" : "Unlock for this client"}
                        </button>
                      )}
                    </div>
                  );
                })()}
                {b.driveFolderId && <PortalCoverCard bookingId={b.id} cover={b.portalCover} onSaved={load} />}
                <button type="button" onClick={() => setDeliveryOpen(true)} className="w-full h-11 rounded-full bg-[#EEE8FD] hover:bg-[#E4DCFB] text-[#5B3FD0] text-sm font-semibold">Manage delivery</button>
              </div>
            </Section>
          )}

          {tab === "documents" && (
            <>
              <InvoiceCard bookingId={b.id} version={`${b.status}|${b.paidAmount}|${b.grandTotal}|${days.map(d => d.date).join(",")}`} />
              <ContractCard key={b.id} bookingId={b.id} />
            </>
          )}
        </div>
      </div>

      {/* Drawers */}
      <PaymentModal booking={paymentOpen ? b : null} onClose={() => setPaymentOpen(false)} onSaved={load} />
      {refundOpen && <RefundDrawer booking={b} cancel={refundOpen === "cancel"} onClose={() => setRefundOpen(null)} onDone={load} />}
      <WhatsAppModal booking={waOpen ? b : null} onClose={() => setWaOpen(false)} />
      <DeliveryModal
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        booking={deliveryOpen ? (b as any) : null}
        onClose={() => { setDeliveryOpen(false); void load(); }} onSaved={() => { load(); setDeliveryOpen(false); }} />
      <ProgramDrawer open={editing} onClose={() => { setEditing(false); setSeatFill(null); setPayFor(null); setGen(g => g + 1); }} onSaved={() => { setEditing(false); setSeatFill(null); setPayFor(null); load(); }} payFor={payFor} teamMembers={team} initialBooking={editing ? b : null} seat={seatFill} />
      <DeleteDialog booking={deleting ? b : null} onClose={() => setDeleting(false)} onDeleted={() => router.replace("/programs")} />
      {sheet && <DocSheet kind={sheet.kind} token={sheet.token} clientPhone={b.client.phone} onClose={() => setSheet(null)} />}
    </div>
  );
}
