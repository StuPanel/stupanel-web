"use client";

import { ReceiverPicker } from "@/components/activity/receiver-picker";
import { apiFetch } from "@/lib/api";

import { Suspense, useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import {
  Plus, Search, CreditCard, Loader2, AlertTriangle, MoreHorizontal,
  Edit3, Trash2, Banknote, Clock, Smartphone, Receipt as ReceiptIcon,
  Building2, CheckCircle2, TrendingUp, Calendar, FileText, Wallet,
} from "lucide-react";
import { Chips, EmptyState, CARD_SHADOW, Group, MainButton, PageHeader, Pager, RowsSkeleton, SearchField, StatCard, Tile } from "@/components/ui/apple";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useAuth } from "@/context/auth-context";
import { DocSheet } from "@/components/invoice-doc/doc-sheet";
import { DuesView, type DueProgram } from "./_components/dues";
import { ClaimsToCheck } from "./_components/claims";
import { AccountPicker } from "@/components/account-picker";
import { ProgramPicker, toPickProgram, type PickProgram } from "@/components/program-picker";
import { API_URL as API } from "@/lib/api";
import { isRec, nums, useSection, type Read, type Section } from "@/lib/use-section";
import { NotLoaded } from "@/components/ui/section-state";

// ─── Types ─────────────────────────────────────────────────────────────────

type PaymentMethod = "cash" | "bank_transfer" | "mobile_banking" | "credit_card" | "debit_card" | "cheque" | "online_gateway" | "other";
type PaymentStatus = "pending" | "completed" | "failed" | "refunded" | "partially_refunded";

interface Client { id: string; firstName: string; lastName?: string; phone?: string; }
type Booking = PickProgram;

interface Payment {
  id: string;
  amount: number;
  currency: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentDate: string;
  paymentType: string;
  referenceNumber?: string;
  transactionId?: string;
  notes?: string;
  /** null for a payment on an invoice made without a program */
  booking: Booking | null;
  studioInvoice?: { id: string; invoiceNumber: string } | null;
  client: Client;
  wallet?: { id: string; name: string; type: string } | null;
  receiptNumber?: string | null;
  receiptToken?: string | null;
  /** Who took the money, and who wrote it down. */
  receiver?: { id: string; name: string } | null;
  writtenBy?: { id: string; name: string } | null;
}

interface Stats {
  totalCollected: number;
  thisMonth: number;
  /** Money given back to clients (already taken off the totals). */
  refunded?: number;
  methodBreakdown: { method: string; total: number; count: number }[];
}

/** One page of payments, and the studio's totals that come with it. */
type PaymentList = { rows: Payment[]; total: number; stats: Stats };
const readPayments: Read<PaymentList> = v => {
  if (!isRec(v) || !Array.isArray(v.data) || !v.data.every(p => isRec(p) && typeof p.id === "string") || !nums(v.meta, ["total"])) return null;
  const s = v.meta.stats;
  if (!nums(s, ["totalCollected", "thisMonth"]) || !Array.isArray(s.methodBreakdown) || !s.methodBreakdown.every(m => nums(m, ["total", "count"]))) return null;
  return { rows: v.data as Payment[], total: v.meta.total as number, stats: s as unknown as Stats };
};
const readPrograms: Read<PickProgram[]> = v => (isRec(v) && Array.isArray(v.data) ? v.data.map(toPickProgram) : null);

// ─── Config ─────────────────────────────────────────────────────────────────

const METHOD_CONFIG: Record<PaymentMethod, { label: string; icon: React.ElementType; tile: string }> = {
  cash:           { label: "Cash",           icon: Banknote,    tile: "green" },
  bank_transfer:  { label: "Bank transfer",  icon: Building2,   tile: "blue" },
  mobile_banking: { label: "Mobile banking", icon: Smartphone,  tile: "orchid" },
  credit_card:    { label: "Credit card",    icon: CreditCard,  tile: "deep" },
  debit_card:     { label: "Debit card",     icon: CreditCard,  tile: "violet" },
  cheque:         { label: "Cheque",         icon: FileText,    tile: "ink" },
  online_gateway: { label: "Online",         icon: TrendingUp,  tile: "teal" },
  other:          { label: "Other",          icon: CreditCard,  tile: "ink" },
};

const STATUS_CONFIG: Record<PaymentStatus, { label: string; bg: string; text: string }> = {
  pending:            { label: "Pending",        bg: "var(--tx-FBF2FA, #FBF2FA)", text: "var(--tx-9E3A8C, #9E3A8C)" },
  completed:          { label: "Received",       bg: "#E9F5EF", text: "#1F8A5B" },
  failed:             { label: "Failed",         bg: "#FDECEF", text: "#C2304F" },
  refunded:           { label: "Refunded",       bg: "var(--tx-EEEDF2, #EEEDF2)", text: "var(--tx-4A4658, #4A4658)" },
  partially_refunded: { label: "Part. refunded", bg: "var(--tx-FBF2FA, #FBF2FA)", text: "var(--tx-9E3A8C, #9E3A8C)" },
};

// "" = StuPanel sets it: the first money is the advance (or full payment), the one that clears the due is the final.
// Money given back is a Refund on the program, never a payment type.
const PAYMENT_TYPES = [
  { value: "",         label: "Set by itself" },
  { value: "advance",  label: "Advance" },
  { value: "partial",  label: "Part payment" },
  { value: "full",     label: "Full payment" },
  { value: "final",    label: "Final payment" },
];
/** What a payment is for: its program, or the invoice made without a program. */
const paidFor = (p: Payment) => p.booking ? (p.booking.eventName || p.booking.bookingNumber) : p.studioInvoice ? `Invoice ${p.studioInvoice.invoiceNumber}` : "Payment";

// ─── Helpers ─────────────────────────────────────────────────────────────────

import { CURRENCY_OPTIONS, currencyPad, currencySymbol, formatCurrency, getStudioCurrency, localDateStr, fmtDate } from "@/lib/format";
import { Field, FormDrawer, FormGroup, inputCls } from "@/components/ui/form-kit";
import { jumpToField } from "@/lib/jump-to-field";
function fmt(n: number, cur?: string) { return formatCurrency(n, cur); }
function clientName(c: Client) { return [c.firstName, c.lastName].filter(Boolean).join(" "); }
function today() { return localDateStr(); }

const NO_PROGRAMS: PickProgram[] = [];

// ─── Record Payment Drawer ────────────────────────────────────────────────

function PaymentDrawer({
  open, onClose, onSaved, editing, programs, preset,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  editing?: Payment | null;
  /** The programs to choose from; they can still be on their way, or not have come. */
  programs: Section<PickProgram[]>;
  /** From Payments → Due: this program, its due amount as a final payment. */
  preset?: { bookingId: string; amount: number } | null;
}) {
  const isEdit = !!editing;
  const bookings = programs.data ?? NO_PROGRAMS;

  const blank = {
    bookingId: "", amount: "", currency: getStudioCurrency(),
    paymentMethod: "cash" as PaymentMethod,
    paymentStatus: "completed" as PaymentStatus,
    paymentDate: today(),
    paymentType: "",
    referenceNumber: "", transactionId: "", notes: "", walletId: "", receivedBy: "",
  };

  const [form, setForm] = useState(blank);
  // A program found by searching (beyond the first page) is kept here once chosen.
  const [picked, setPicked] = useState<PickProgram | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setError("");
      if (editing) {
        setForm({
          bookingId: editing.booking?.id ?? "",
          amount: String(editing.amount),
          currency: editing.currency,
          paymentMethod: editing.paymentMethod,
          paymentStatus: editing.paymentStatus,
          paymentDate: editing.paymentDate.split("T")[0],
          paymentType: editing.paymentType,
          referenceNumber: editing.referenceNumber ?? "",
          transactionId: editing.transactionId ?? "",
          notes: editing.notes ?? "",
          walletId: editing.wallet?.id ?? "",
          receivedBy: editing.receiver?.id ?? "",
        });
      } else if (preset) {
        setForm({ ...blank, bookingId: preset.bookingId, amount: String(preset.amount), paymentType: "final" });
      } else {
        setForm(blank);
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing, preset]);

  function set(key: string) {
    return (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setForm(prev => ({ ...prev, [key]: e.target.value }));
  }

  // Auto-fill currency when booking changes
  function handleBookingChange(booking: PickProgram) {
    setPicked(booking);
    setForm(prev => ({
      ...prev,
      bookingId: booking.id,
      currency: booking.currency ?? getStudioCurrency(),
    }));
  }

  // The program of a payment being changed, or of "Record" on the due list, can be older than the list: it is asked for.
  const missing = open && programs.state !== "loading" && form.bookingId && picked?.id !== form.bookingId && !bookings.some(b => b.id === form.bookingId) ? form.bookingId : "";
  const one = useSection(missing ? `${API}/bookings?id=${missing}` : "", readPrograms);

  const selectedBooking = bookings.find(b => b.id === form.bookingId) ?? (picked?.id === form.bookingId ? picked : undefined) ?? one.data?.find(b => b.id === form.bookingId);
  const remaining = selectedBooking
    ? Math.max(0, selectedBooking.grandTotal - selectedBooking.paidAmount)
    : null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.bookingId) { setError("Please select a booking."); jumpToField("booking"); return; }
    if (!form.amount || parseFloat(form.amount) <= 0) { setError("Amount must be greater than 0."); jumpToField("amount"); return; }
    if (!form.walletId) { setError("Pick the account the money went into."); jumpToField("wallet"); return; }
    setError("");
    setLoading(true);

    const body = {
      bookingId: form.bookingId,
      amount: parseFloat(form.amount),
      currency: form.currency,
      paymentMethod: form.paymentMethod,
      paymentStatus: form.paymentStatus,
      paymentDate: form.paymentDate,
      paymentType: form.paymentType || undefined,
      referenceNumber: form.referenceNumber || undefined,
      transactionId: form.transactionId || undefined,
      notes: form.notes || undefined,
      walletId: form.walletId,
      receivedBy: form.receivedBy || undefined,
    };

    try {
      const url = isEdit ? `${API}/payments/${editing!.id}` : `${API}/payments`;
      const res = await apiFetch(url, {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.message || "Failed to save."); return; }
      onSaved();
      onClose();
    } catch {
      setError("Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  if (!open) return null;
  const sym = currencySymbol(form.currency).trim();

  return (
    <FormDrawer open onClose={onClose} icon={Wallet} color="green"
      title={isEdit ? "Edit payment" : "Record payment"}
      sub={isEdit ? (editing?.receiptNumber ? `Receipt ${editing.receiptNumber}` : "Change the details") : "Money received for a program"}
      footer={
        <>
          <button type="button" onClick={onClose} className="h-11 px-5 rounded-full bg-[#F1EFF6] hover:bg-[#E4E0EC] text-sm font-semibold text-[#17151F]">Cancel</button>
          <button type="submit" form="payment-form" disabled={loading} className="flex-1 h-11 rounded-full bg-[#1F8A5B] hover:bg-[#18724A] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wallet className="w-4 h-4" />}{isEdit ? "Save changes" : "Record payment"}
          </button>
        </>
      }>
      <form id="payment-form" onSubmit={handleSubmit} noValidate>
        {error && <p role="alert" className="mb-4 text-[13px] font-semibold text-[#C2304F] bg-[#FDECEF] px-3.5 py-2.5 rounded-[12px]">{error}</p>}

        <FormGroup>
          <Field label="Program" required name="booking">{id => (
            <ProgramPicker id={id} state={programs.state} onRetry={programs.retry} programs={[...(picked ? [picked] : []), ...(one.data ?? []), ...bookings]} value={form.bookingId} onChange={handleBookingChange} />
          )}</Field>
          {one.state === "error" && <NotLoaded what="This payment's program did not load." onRetry={one.retry} className="py-5" />}
        </FormGroup>

        {remaining !== null && remaining > 0 && (
          <div className="-mt-2 mb-5 flex items-center justify-between gap-3 rounded-[16px] bg-[#FDECEF] px-4 py-3">
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-[#9C2340]">Still to pay</p>
              <p className="text-[17px] font-extrabold text-[#C2304F] tabular-nums">{fmt(remaining, selectedBooking!.currency)}</p>
            </div>
            <button type="button" onClick={() => setForm(prev => ({ ...prev, amount: String(remaining) }))}
              className="h-9 px-3.5 rounded-full bg-white text-[#C2304F] text-[13px] font-semibold flex-shrink-0 hover:bg-[#FFF5F7]">Use this amount</button>
          </div>
        )}
        {remaining === 0 && selectedBooking && (
          <p className="-mt-2 mb-5 rounded-[16px] bg-[#E9F5EF] px-4 py-3 text-[13px] font-semibold text-[#14613F] inline-flex items-center gap-2 w-full">
            <CheckCircle2 className="w-4 h-4 text-[#1F8A5B]" />This program is fully paid.
          </p>
        )}

        <FormGroup>
          <div className="grid grid-cols-[1fr_auto]">
            <Field label="Amount" required name="amount" className="min-w-0">{id => (
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6B6680] text-[15px] font-semibold">{sym}</span>
                <input id={id} type="number" inputMode="decimal" min="0" step="0.01" placeholder="0" value={form.amount} onChange={set("amount")}
                  className={cn(inputCls, "pl-8 text-[17px] font-bold tabular-nums")} style={{ paddingLeft: currencyPad(form.currency) }} />
              </div>
            )}</Field>
            <Field label="Currency" className="pl-0 w-[112px]">{id => (
              <select id={id} value={form.currency} onChange={set("currency")} className={inputCls}>
                {CURRENCY_OPTIONS.map(c => <option key={c.value} value={c.value}>{c.value}</option>)}
              </select>
            )}</Field>
          </div>
          <div className="grid grid-cols-2">
            <Field label="Method" className="min-w-0">{id => (
              <select id={id} value={form.paymentMethod} onChange={set("paymentMethod")} className={inputCls}>
                {Object.entries(METHOD_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            )}</Field>
            <Field label="Type" className="pl-0 min-w-0">{id => (
              <select id={id} value={form.paymentType} onChange={set("paymentType")} className={inputCls}>
                {PAYMENT_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            )}</Field>
          </div>
          <div className="px-4 py-3.5">
            <AccountPicker key={editing?.id ?? "new"} value={form.walletId} method={form.paymentMethod}
              onChange={id => setForm(prev => ({ ...prev, walletId: id }))} />
          </div>
          <ReceiverPicker value={form.receivedBy} onChange={id => setForm(prev => ({ ...prev, receivedBy: id }))} />
          <div className="grid grid-cols-2">
            <Field label="Date" required className="min-w-0">{id => <input id={id} type="date" value={form.paymentDate} max={localDateStr()} onChange={set("paymentDate")} className={inputCls} />}</Field>
            <Field label="Status" className="pl-0 min-w-0">{id => (
              <select id={id} value={form.paymentStatus} onChange={set("paymentStatus")} className={inputCls}>
                {/* Money given back is a refund on the program (Money → Give money back), not a payment status. */}
                {Object.entries(STATUS_CONFIG).filter(([k]) => !k.includes("refunded") || k === form.paymentStatus).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            )}</Field>
          </div>
        </FormGroup>
        {isEdit && editing?.receiptNumber && (
          <p className="-mt-3 mb-5 px-1 text-xs text-[#6B6680] leading-relaxed">If you change the amount, date, method, account or transaction ID, receipt {editing.receiptNumber} is cancelled and a new number is given.</p>
        )}
        {isEdit && editing?.writtenBy && editing.writtenBy.id !== editing.receiver?.id && <p className="-mt-3 mb-5 px-1 text-xs text-[#6B6680]">Written down by {editing.writtenBy.name}.</p>}

        <FormGroup title="Optional">
          <div className="grid grid-cols-1 sm:grid-cols-2">
            <Field label="Reference no." className="min-w-0">{id => <input id={id} placeholder="Optional" value={form.referenceNumber} onChange={set("referenceNumber")} className={inputCls} />}</Field>
            <Field label="Transaction ID" className="min-w-0 sm:pl-0">{id => <input id={id} placeholder="Optional" value={form.transactionId} onChange={set("transactionId")} className={inputCls} />}</Field>
          </div>
          <Field label="Note">{id => (
            <textarea id={id} value={form.notes} onChange={set("notes")} rows={2} placeholder="Anything to remember about this payment"
              className={cn(inputCls, "h-auto py-3 resize-none leading-relaxed")} />
          )}</Field>
        </FormGroup>
      </form>
    </FormDrawer>
  );
}

// ─── Delete Dialog ────────────────────────────────────────────────────────────

function DeleteDialog({
  payment, onClose, onDeleted,
}: { payment: Payment | null; onClose: () => void; onDeleted: () => void; }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  if (!payment) return null;
  const close = () => { setError(""); onClose(); };

  async function doDelete() {
    setLoading(true); setError("");
    try {
      const r = await apiFetch(`${API}/payments/${payment!.id}`, { method: "DELETE", headers: { "Content-Type": "application/json" } });
      if (!r.ok) {
        // Say why (e.g. "Remove that refund first") — it used to close as if it was deleted.
        const b = await r.json().catch(() => ({}));
        setError((Array.isArray(b?.message) ? b.message[0] : b?.message) || "Could not delete this payment. Try again.");
        return;
      }
      onDeleted();
      close();
    } catch { setError("Could not delete this payment. Check your internet and try again."); }
    finally { setLoading(false); }
  }

  return (
    <>
      <div className="sp-backdrop z-40" onClick={close} />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div className="sp-modal w-full max-w-sm p-6 text-center">
          <div className="w-14 h-14 rounded-full bg-[#FDECEF] flex items-center justify-center mx-auto mb-4">
            <AlertTriangle className="w-7 h-7 text-[#C2304F]" />
          </div>
          <h3 className="font-extrabold text-[#17151F] text-lg">Delete this payment?</h3>
          <p className="text-[#6B6680] text-sm mt-2">
            {fmt(payment.amount, payment.currency)} payment for{" "}
            <span className="font-semibold text-[#33303F]">{payment.booking?.bookingNumber ?? paidFor(payment)}</span> will be removed.
          </p>
          {error && <p role="alert" className="mt-3 rounded-xl bg-[#FDECEF] px-3 py-2 text-[13px] text-[#C2304F]">{error}</p>}
          <div className="flex gap-3 mt-6">
            <button type="button" onClick={close} className="flex-1 h-11 rounded-full bg-[#F1EFF6] hover:bg-[#E4E0EC] text-sm font-semibold text-[#17151F]">Cancel</button>
            <button type="button" onClick={doDelete} disabled={loading}
              className="flex-1 h-11 rounded-full bg-[#C2304F] hover:bg-[#A82642] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50">
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
              Delete
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

// ─── Payment row (Apple style) ──────────────────────────────────────────────

function PaymentListRow({
  payment, onEdit, onDelete,
  onReceipt, showReceiver,
}: { payment: Payment; /** Not when every payment was taken by me (a studio of one). */ showReceiver?: boolean; onEdit: (p: Payment) => void; onDelete: (p: Payment) => void; onReceipt: (p: Payment) => void }) {
  const M = METHOD_CONFIG[payment.paymentMethod] ?? METHOD_CONFIG.other;
  const S = STATUS_CONFIG[payment.paymentStatus] ?? STATUS_CONFIG.completed;
  const dateStr = fmtDate(payment.paymentDate);
  const type = (payment.paymentType || "").replace("_", " ");
  // A payment on an invoice without a program is changed on that invoice, not here.
  const canEdit = !!payment.booking;
  const open = () => { if (canEdit) onEdit(payment); else window.location.href = `/invoices?open=${payment.studioInvoice?.id ?? ""}`; };
  return (
    <div role="button" tabIndex={0} onClick={open} onKeyDown={e => { if (e.key === "Enter") open(); }}
      className="flex items-center gap-3 px-4 sm:px-5 py-3 min-h-[68px] cursor-pointer hover:bg-[#F7F5FB] transition-colors focus:outline-none focus-visible:bg-[#F7F5FB]">
      <Tile icon={M.icon} color={M.tile} size={36} />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-[#17151F] truncate">{paidFor(payment)}</p>
        <p className="text-xs text-[#6B6680] truncate mt-0.5">
          {payment.receiptNumber && <span className="font-semibold text-[#4A4658]">{payment.receiptNumber} · </span>}
          {clientName(payment.client)} · {payment.wallet ? payment.wallet.name : M.label} · <span className="capitalize">{type}</span>
          {showReceiver && payment.receiver ? ` · Received by ${payment.receiver.name}` : ""}
          {payment.referenceNumber ? ` · Ref ${payment.referenceNumber}` : ""}
        </p>
      </div>
      <div className="text-right flex-shrink-0">
        <p className={cn("text-sm font-bold tabular-nums", payment.paymentType === "refund" ? "text-[#C2304F]" : "text-[#1F8A5B]")}>
          {payment.paymentType === "refund" ? "−" : "+"}{fmt(payment.amount, payment.currency)}
        </p>
        <p className="text-xs text-[#6B6680]">{dateStr}</p>
      </div>
      {payment.paymentStatus !== "completed" && (
        <span className="hidden sm:inline-flex px-2.5 py-1 rounded-full text-xs font-bold" style={{ background: S.bg, color: S.text }}>{S.label}</span>
      )}
      <div onClick={e => e.stopPropagation()} className="flex-shrink-0">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button aria-label="More" className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-[#EEEBF4] text-[#6B6680]">
              <MoreHorizontal className="w-4 h-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-40 rounded-[16px] p-1">
            {payment.receiptToken && <DropdownMenuItem className="gap-2 text-sm h-10 rounded-[12px]" onClick={() => onReceipt(payment)}><ReceiptIcon className="w-4 h-4" /> Money receipt</DropdownMenuItem>}
            {canEdit && <DropdownMenuItem className="gap-2 text-sm h-10 rounded-[12px]" onClick={() => onEdit(payment)}><Edit3 className="w-4 h-4" /> Edit</DropdownMenuItem>}
            <DropdownMenuSeparator />
            <DropdownMenuItem className="gap-2 text-sm h-10 rounded-[12px] text-[#C2304F]" onClick={() => onDelete(payment)}><Trash2 className="w-4 h-4" /> Delete</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

// ─── Numbers ──────────────────────────────────────────────────────────────────

/** `currency` is the studio's own (Settings): these are its totals. Each payment below keeps its own currency. */
function StatsRow({ stats, currency }: { stats: Stats; currency: string }) {
  const topMethod = [...stats.methodBreakdown].sort((a, b) => b.total - a.total)[0];
  const top = topMethod ? METHOD_CONFIG[topMethod.method as PaymentMethod] : null;
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-7">
      <StatCard icon={Banknote} color="green" label="Total received" value={fmt(stats.totalCollected, currency)} sub={stats.refunded ? `All time · after ${fmt(stats.refunded, currency)} given back` : "All time"} />
      <StatCard icon={Calendar} color="violet" label="This month" value={fmt(stats.thisMonth, currency)} sub={new Date().toLocaleString("en-US", { month: "long" })} />
      <StatCard icon={top?.icon ?? CreditCard} color={top?.tile ?? "ink"} label="Most used" value={top?.label ?? "—"}
        sub={topMethod ? `${topMethod.count} payment${topMethod.count === 1 ? "" : "s"}` : "No payments yet"} />
      <StatCard icon={FileText} color="blue" label="Payments" value={String(stats.methodBreakdown.reduce((a, m) => a + m.count, 0))} sub="Recorded" />
    </div>
  );
}

// ─── Main Page ───────────────────────────────────────────────────────────────

export default function PaymentsPage() {
  return <Suspense fallback={<RowsSkeleton n={6} />}><Payments /></Suspense>;
}

function Payments() {
  const [search, setSearch] = useState("");
  /** What the list shows. Another word or method always starts at its first page, in one step. */
  const [ask, setAsk] = useState({ search: "", method: "", page: 1 });
  /** Goes up when something was saved: everything here is asked for again. */
  const [gen, setGen] = useState(0);

  const [drawer, setDrawer] = useState(false);
  const [editTarget, setEditTarget] = useState<Payment | null>(null);
  const [receipt, setReceipt] = useState<Payment | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Payment | null>(null);
  // Received (payments in) or Due (who still owes). Kept in the address: /payments?view=due
  const params = useSearchParams();
  const [view, setView] = useState<"received" | "due">(params.get("view") === "due" ? "due" : "received");
  const [preset, setPreset] = useState<{ bookingId: string; amount: number } | null>(null);
  const { companyName, user, currency } = useAuth();

  const LIMIT = 20;

  useEffect(() => {
    const t = setTimeout(() => setAsk(a => (a.search === search.trim() ? a : { ...a, search: search.trim(), page: 1 })), search.trim() ? 300 : 0);
    return () => clearTimeout(t);
  }, [search]);
  const list = useSection(`${API}/payments?${new URLSearchParams({ page: String(ask.page), limit: String(LIMIT), ...(ask.search && { search: ask.search }), ...(ask.method && { paymentMethod: ask.method }) })}`, readPayments, gen);
  const programs = useSection(`${API}/bookings?limit=100&sort=newest`, readPrograms, gen);

  // The totals are the whole studio's, whatever the list is filtered by: they stay while another page loads.
  const [stats, setStats] = useState<Stats | null>(null);
  if (list.data && list.data.stats !== stats) setStats(list.data.stats);
  const payments = list.data?.rows ?? [];
  const showReceiver = payments.some(p => p.receiver && p.receiver.id !== user?.id);
  const pages = Math.ceil((list.data?.total ?? 0) / LIMIT);
  // The last payment of the last page was deleted: show the page before it.
  const beyond = !!list.data && !list.busy && pages > 0 && ask.page > pages;
  if (beyond) setAsk(a => ({ ...a, page: pages }));

  function openNew() { setEditTarget(null); setPreset(null); setDrawer(true); }
  function openEdit(p: Payment) { setEditTarget(p); setPreset(null); setDrawer(true); }
  function onSaved() { setGen(g => g + 1); }
  function recordFor(p: DueProgram) { setEditTarget(null); setPreset({ bookingId: p.id, amount: p.due }); setDrawer(true); }
  function switchView(v: "received" | "due") {
    setView(v);
    window.history.replaceState(null, "", v === "due" ? "?view=due" : window.location.pathname);
  }


  return (
    <div>
      <PageHeader icon={CreditCard} color="green" title="Payments"
        sub={view === "due" ? "Clients with money due" : list.data?.total ? `${list.data.total} payment${list.data.total === 1 ? "" : "s"}` : "Money you received"}>
        <SearchField className="flex-1 min-w-0 sm:w-64 sm:flex-none" value={search} onChange={setSearch} busy={view === "received" && (search.trim() !== ask.search || (!!ask.search && list.busy))} placeholder={view === "due" ? "Search client or program" : "Search payments"} />
        <MainButton icon={Plus} onClick={openNew}>Record payment</MainButton>
      </PageHeader>

      <ClaimsToCheck refreshKey={gen} focus={params.get("claim")} onRecorded={onSaved} />

      <div role="tablist" aria-label="Payments" className="mb-6 inline-flex p-1 rounded-full bg-white/80 shadow-[0_1px_2px_rgba(22,18,40,.06)]">
        {([["received", "Received", Banknote], ["due", "Due", Clock]] as const).map(([id, label, Icon]) => (
          <button key={id} type="button" role="tab" aria-selected={view === id} onClick={() => switchView(id)}
            className={cn("h-9 px-4 sm:px-5 rounded-full text-[14px] font-semibold inline-flex items-center gap-1.5 transition-colors",
              view === id ? (id === "due" ? "bg-[#C2304F] text-white" : "bg-[#1F8A5B] text-white") : "text-[#4A4658] hover:text-[#17151F]")}>
            <Icon className="w-4 h-4" />{label}
          </button>
        ))}
      </div>

      {view === "due" ? (
        <DuesView search={search} refreshKey={gen} studioName={companyName} onRecord={recordFor} />
      ) : list.state === "error" ? (
        <div className={cn("bg-white rounded-[20px]", CARD_SHADOW)}><NotLoaded what="Your payments and their totals did not load." onRetry={list.retry} className="py-14" /></div>
      ) : (<>
      {stats ? <StatsRow stats={stats} currency={currency} /> : <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-7" aria-hidden>{[0, 1, 2, 3].map(i => <div key={i} className="sp-skel h-[112px] rounded-[20px]" />)}</div>}

      <Chips label="Filter by method" value={ask.method || "all"} onChange={v => setAsk(a => ({ ...a, method: v === "all" ? "" : v, page: 1 }))}
        options={[{ value: "all", label: "All methods" }, ...Object.entries(METHOD_CONFIG).map(([k, v]) => ({ value: k, label: v.label,
          // Methods never used are hidden (counts come with the list).
          count: stats?.methodBreakdown.length ? stats.methodBreakdown.find(m => m.method === k)?.count ?? 0 : undefined }))]} />

      {!list.data || beyond ? (
        <RowsSkeleton n={6} />
      ) : payments.length === 0 ? (
        ask.search || ask.method ? (
          <EmptyState icon={Search} title={ask.search ? `No payments match "${ask.search}"` : "No payments with this method"} text="Try another word or method." />
        ) : (
          <EmptyState icon={CreditCard} title="No payments yet" text="Record the first payment from a client."
            action={<MainButton icon={Plus} onClick={openNew}>Record payment</MainButton>} />
        )
      ) : (
        <Group>
          {payments.map(p => <PaymentListRow showReceiver={showReceiver} key={p.id} payment={p} onEdit={openEdit} onDelete={p => setDeleteTarget(p)} onReceipt={p => setReceipt(p)} />)}
          {receipt?.receiptToken && <DocSheet kind="receipt" token={receipt.receiptToken} clientPhone={receipt.client?.phone} onClose={() => setReceipt(null)} />}
        </Group>
      )}

      <Pager page={ask.page} pages={pages} onChange={page => setAsk(a => ({ ...a, page }))} />
      </>)}

      {/* Drawers */}
      <PaymentDrawer
        open={drawer}
        onClose={() => { setDrawer(false); setEditTarget(null); setPreset(null); }}
        onSaved={onSaved}
        editing={editTarget}
        programs={programs}
        preset={preset}
      />
      <DeleteDialog
        payment={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onDeleted={onSaved}
      />
    </div>
  );
}
