"use client";

import { EmailProblemNote } from "@/components/email-problem-note";
import { askEmail, confirmClientMail } from "@/lib/ask-email";
import { apiFetch } from "@/lib/api";

import { useState, useEffect, useMemo, useRef } from "react";
import {
  Plus, X, XCircle, Loader2, Search, Eye, Trash2, Send, CheckCircle2,
  FileText, Link2, Copy, AlertCircle,
  DollarSign, Clock, TrendingUp, ChevronRight,
  BookOpen, Bell, Receipt, Undo2, Wallet, CalendarDays, FolderInput,
} from "lucide-react";
import { CARD_SHADOW, Chips, EmptyState, Group, MainButton, PageHeader, Pager, RowsSkeleton, SearchField, StatCard, Tile } from "@/components/ui/apple";
import { cn } from "@/lib/utils";
import { amounts, askFor, isRec, nums, useListAsk, useSection, type Read } from "@/lib/use-section";
import { NotLoaded } from "@/components/ui/section-state";
import { API_URL as API } from "@/lib/api";
import { CURRENCY_OPTIONS, currencyPad, currencySymbol, getStudioCurrency, fmtDate, formatCurrency, localDateStr } from "@/lib/format";
import { Field, FormDrawer, FormGroup, inputCls } from "@/components/ui/form-kit";
import { DocCard, DocDrawer, DocLine, PillButton, StatusChip } from "@/components/ui/doc-drawer";
import { RecordHistory } from "@/components/activity/record-history";
import { ReceiverPicker } from "@/components/activity/receiver-picker";
import { DocSheet } from "@/components/invoice-doc/doc-sheet";
import { InvoiceDocument, type DocData } from "@/components/invoice-doc/invoice-document";
import { PAPER, withDefaults } from "@/components/invoice-doc/design";
import { DesignFonts, ScaledBox } from "@/components/invoice-doc/scaled";
import { ClientPicker, saveNewClient } from "../programs/_components/program-drawer";
import { blankClientForm, type ClientFormData } from "@/components/client-form-fields";
import { useBackClose } from "@/lib/back-stack";
import { mailJustFailed, askConfirm } from "@/components/feedback";
import { loadDraft, useFormDraft } from "@/lib/form-draft";
import { UnfinishedCard, useUnfinished } from "@/components/ui/unfinished-card";
import { AccountPicker } from "@/components/account-picker";
import { jumpToField } from "@/lib/jump-to-field";
import { AttachProgramForm } from "./attach-program";

const SITE = typeof window !== "undefined" ? window.location.origin : "";
const sym = (cur?: string) => currencySymbol(cur || getStudioCurrency());

const UNITS = ["service", "hour", "day", "piece", "album", "copy", "session", "package", "item", "GB"];
const CATEGORIES = ["Photography", "Cinematography", "Drone", "Editing", "Album", "Printing", "Other"];
// Values must match the API's PaymentMethodType enum (bKash/Nagad/Rocket are "mobile_banking").
const PAYMENT_METHODS: { value: string; label: string }[] = [
  { value: "cash", label: "Cash" },
  { value: "mobile_banking", label: "Mobile wallet" },
  { value: "bank_transfer", label: "Bank transfer" },
  { value: "credit_card", label: "Card" },
  { value: "cheque", label: "Cheque" },
  { value: "other", label: "Other" },
];
const METHOD_LABEL: Record<string, string> = {
  cash: "Cash", mobile_banking: "Mobile wallet", bank_transfer: "Bank transfer",
  credit_card: "Card", debit_card: "Card", cheque: "Cheque", online_gateway: "Online", other: "Other",
};

const STATUS: Record<string, { label: string; badge: string; dot: string }> = {
  draft:          { label: "Draft",         badge: "bg-[#F1EFF6] text-[#4A4658]",   dot: "bg-[#8A8599]"   },
  sent:           { label: "Sent",          badge: "bg-[#E8F0FA] text-[#1F5C99]",     dot: "bg-[#2F6FB3]"    },
  viewed:         { label: "Viewed",        badge: "bg-[#EEE8FD] text-[#5B3FD0]", dot: "bg-[#7D5CEF]"  },
  paid:           { label: "Paid",          badge: "bg-[#E7F5EE] text-[#1F8A5B]",dot:"bg-[#1F8A5B]" },
  partially_paid: { label: "Part. Paid",    badge: "bg-[#FFF3E0] text-[#9A5B00]",   dot: "bg-[#D88A12]"   },
  overdue:        { label: "Overdue",       badge: "bg-[#FDECEF] text-[#C2304F]",       dot: "bg-[#C2304F]"     },
  void:           { label: "Void",          badge: "bg-[#F1EFF6] text-[#8A8599]",   dot: "bg-[#B5B0C4]"   },
};

function calcItemTotal(qty: number, unitPrice: number, discountType?: string, discountValue?: number): number {
  const base = qty * unitPrice;
  if (!discountType || discountType === "none" || !discountValue) return base;
  const disc = discountType === "percent" ? (base * discountValue) / 100 : discountValue;
  return Math.max(0, base - disc);
}

interface Client { id: string; firstName: string; lastName?: string; phone?: string; email?: string; }
interface Booking { id: string; bookingNumber: string; eventName?: string; status?: string; }
interface InvoiceItem {
  id: string; name: string; description?: string;
  category?: string; unit?: string;
  quantity: number; unitPrice: number;
  discountType?: string; discountValue?: number;
  itemNotes?: string; total: number;
}
interface InvoicePayment {
  id: string; amount: number; paymentMethod: string; paymentDate: string;
  referenceNumber?: string; transactionId?: string; notes?: string;
  paymentStatus?: string; receiptNumber?: string | null; receiver?: { id: string; name: string } | null;
}
interface ServiceCatalogItem {
  id: string; name: string; description?: string; category?: string;
  unit: string; defaultPrice: number; currency: string;
}
/** Status everyone sees — worked out by the API from payments and the due date. */
const STATE: Record<string, { label: string; bg: string; text: string }> = {
  unpaid: { label: "Unpaid", bg: "var(--tx-FBF2FA, #FBF2FA)", text: "var(--tx-9E3A8C, #9E3A8C)" },
  partly_paid: { label: "Partly paid", bg: "var(--tx-FBF2FA, #FBF2FA)", text: "var(--tx-823072, #823072)" },
  paid: { label: "Paid", bg: "#E9F5EF", text: "#1F8A5B" },
  overdue: { label: "Overdue", bg: "#FDECEF", text: "#C2304F" },
  cancelled: { label: "Cancelled", bg: "var(--tx-EEEDF2, #EEEDF2)", text: "var(--tx-6B6680, #6B6680)" },
};

interface Invoice {
  id: string; updatedAt?: string; invoiceNumber: string; status: string; publicToken: string; state?: string; docType?: string;
  subtotal: number; discountAmount: number; taxLabel?: string; taxPercent: number;
  taxAmount: number; grandTotal: number; paidAmount: number; balanceDue: number;
  currency: string; issueDate: string; dueDate?: string;
  notes?: string; termsConditions?: string;
  sentAt?: string; viewedAt?: string; paidAt?: string;
  client: Client; booking?: Booking; items: InvoiceItem[];
  payments?: InvoicePayment[];
  /** Money given back to the client (on the program): payments − refunds = paidAmount. */
  refunds?: { amount: number; refundDate: string }[];
}

interface Stats { total: number; totalValue: number; totalCollected: number; totalDue: number; paid: number; draft: number; overdue: number; unpaid?: number; partlyPaid?: number; cancelled?: number; quotations?: number }
type InvoiceList = { rows: Invoice[]; total: number; stats: Stats };
const readList: Read<InvoiceList> = v => (isRec(v) && Array.isArray(v.data) && v.data.every(i => amounts(i, ["grandTotal", "balanceDue"]) && isRec(i.client)) && nums(v.meta, ["total"]) && nums(v.meta.stats, ["totalValue", "totalCollected", "totalDue", "overdue"])
  ? { rows: v.data as unknown as Invoice[], total: v.meta.total as number, stats: v.meta.stats as unknown as Stats } : null);
/** A whole invoice, as it is opened. */
const readInvoice: Read<Invoice> = v => (amounts(v, ["grandTotal", "paidAmount", "balanceDue"]) && typeof v.id === "string" && isRec(v.client) && Array.isArray(v.items) && (v.refunds === undefined || (Array.isArray(v.refunds) && v.refunds.every(r => amounts(r, ["amount"])))) ? v as unknown as Invoice : null);
const readPayments: Read<InvoicePayment[]> = v => (Array.isArray(v) && v.every(p => amounts(p, ["amount"]) && typeof p.paymentStatus === "string") ? v as unknown as InvoicePayment[] : null);
const readServices: Read<ServiceCatalogItem[]> = v => {
  const list: unknown = isRec(v) ? v.data : v;
  return Array.isArray(list) && list.every(x => amounts(x, ["defaultPrice"])) ? list.filter(x => x.isActive !== false).map(x => ({ ...x, defaultPrice: Number(x.defaultPrice) }) as ServiceCatalogItem) : null;
};

/** The studio as /companies/me sends it, when it really is that (an error's body is not). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const readStudio: Read<any> = v => (isRec(v) && typeof v.name === "string" ? v : null);

/** Only "completed" money counts as received (the API's rule everywhere); the others are shown, not counted. */
const NOT_COUNTED: Record<string, { label: string; cls: string }> = {
  pending: { label: "Pending", cls: "bg-[#FFF3E0] text-[#9A5B00]" }, failed: { label: "Failed", cls: "bg-[#FDECEF] text-[#C2304F]" },
  refunded: { label: "Refunded", cls: "bg-[#F1EFF6] text-[#4A4658]" }, partially_refunded: { label: "Part. refunded", cls: "bg-[#F1EFF6] text-[#4A4658]" },
};

// ─── Toast ─────────────────────────────────────────────────────────────────────
function Toast({ msg, type, onDone }: { msg: string; type: "success"|"error"; onDone: () => void }) {
  useEffect(() => { const t = setTimeout(onDone, 3000); return () => clearTimeout(t); }, [onDone]);
  return (
    <div className={cn("sp-toast",
      type === "success" ? "" : "sp-toast--err")}>
      {type === "success" ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
      {msg}
    </div>
  );
}

// ─── Service Catalog Modal ─────────────────────────────────────────────────────
function CatalogModal({ onSelect, onClose, currency }: {
  onSelect: (item: ServiceCatalogItem) => void; onClose: () => void; currency: string;
}) {
  const { search, filter: cat, typed, setTyped, typing, setFilter } = useListAsk();
  // Every service (also which categories have one; empty ones are no filters), and what a word or category finds.
  const all = useSection(`${API}/service-catalog?limit=100`, readServices);
  const found = useSection(search || cat ? `${API}/service-catalog?${new URLSearchParams({ limit: "100", ...(search && { search }), ...(cat && { category: cat }) })}` : "", readServices);
  const s = search || cat ? found : all, items = s.data ?? [];
  const allCats = all.data && new Set(all.data.map(x => String(x.category ?? "")));

  return (
    <>
      <div className="sp-backdrop z-[60]" onClick={onClose} />
      <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center sm:p-4 pointer-events-none">
        <div role="dialog" aria-modal="true" aria-label="Service catalog"
          className="pointer-events-auto w-full sm:max-w-lg sp-modal !bg-[#F5F3FA] rounded-b-none sm:rounded-[24px] flex flex-col max-h-[85dvh]">
          <div className="flex items-center gap-3 px-5 pt-5 pb-3">
            <Tile icon={BookOpen} color="orchid" size={40} />
            <div className="flex-1 min-w-0">
              <h3 className="text-[20px] font-extrabold tracking-[-0.02em] text-[#17151F] leading-tight">Service catalog</h3>
              <p className="text-[13px] text-[#6B6680] mt-0.5">Tap a service to add it</p>
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="w-9 h-9 flex items-center justify-center rounded-full bg-white hover:bg-[#EEEBF4] text-[#6B6680]"><X className="w-4 h-4" /></button>
          </div>
          <div className="px-4 sm:px-5 pb-3 space-y-3">
            <SearchField value={typed} onChange={setTyped} placeholder="Search services" />
            <Chips label="Category" value={cat || "all"} onChange={v => setFilter(v === "all" ? "" : v)}
              options={[{ value: "all", label: "All" }, ...CATEGORIES.filter(c => cat === c || !allCats || allCats.has(c)).map(c => ({ value: c, label: c }))]} />
          </div>
          <div className="flex-1 overflow-y-auto px-4 sm:px-5 pb-5">
            {s.state === "error" && !typing ? (
              <div className="bg-white rounded-[20px]"><NotLoaded what="The services did not load." onRetry={s.retry} className="py-10" /></div>
            ) : typing || !s.data ? (
              <div role="status" className="flex items-center justify-center py-10"><Loader2 className="w-5 h-5 animate-spin text-[#7D5CEF]" aria-label="Loading" /></div>
            ) : items.length === 0 ? (
              <div className="bg-white rounded-[20px] text-center py-10 px-6">
                <span className="w-12 h-12 rounded-full bg-[#EEE8FD] flex items-center justify-center mx-auto"><BookOpen className="w-5 h-5 text-[#5B3FD0]" /></span>
                <p className="mt-3 text-[15px] font-bold text-[#17151F]">{search || cat ? "Nothing matches" : "No services yet"}</p>
                <p className="text-[13px] text-[#6B6680] mt-1">{search || cat ? "Try another word or category." : "Add them in Settings → Money → Service catalog."}</p>
              </div>
            ) : (
              <div className="bg-white rounded-[20px] divide-y divide-[#EEEBF4] overflow-hidden">
                {items.map(item => (
                  <button key={item.id} type="button" onClick={() => onSelect(item)}
                    className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-[#F7F5FB] transition-colors">
                    <span className="flex-1 min-w-0">
                      <span className="block text-[14.5px] font-semibold text-[#17151F] truncate">{item.name}</span>
                      <span className="block text-[12.5px] text-[#6B6680] truncate mt-0.5">{[item.category, item.unit, item.description].filter(Boolean).join(" · ")}</span>
                    </span>
                    <span className="text-[14px] font-bold text-[#17151F] tabular-nums flex-shrink-0">{formatCurrency(Number(item.defaultPrice), currency)}</span>
                    <Plus className="w-4 h-4 text-[#7D5CEF] flex-shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

// ─── Item Row ─────────────────────────────────────────────────────────────────
function ItemRow({ item, onChange, onRemove, canRemove, currency, index }: {
  item: InvoiceItem; onChange: (i: InvoiceItem) => void; onRemove: () => void; canRemove: boolean; currency: string; index: number;
}) {
  const s = sym(currency);
  const discType = item.discountType ?? "none";
  // Description, category, unit and a discount are tucked away until needed (open when the item has them).
  const [more, setMore] = useState(!!(item.description || item.category || item.discountType));

  function recalc(updates: Partial<InvoiceItem>) {
    const merged = { ...item, ...updates };
    const total = calcItemTotal(merged.quantity, merged.unitPrice, merged.discountType, merged.discountValue);
    onChange({ ...merged, total });
  }
  const box = "w-full h-11 px-3 rounded-[12px] bg-[#F5F3FA] text-[15px] text-[#17151F] placeholder:text-[#A29DB3] border border-transparent outline-none transition-colors focus:bg-white focus:border-[#7D5CEF] focus:ring-4 focus:ring-[#7D5CEF]/12";
  const small = "text-[11.5px] font-semibold text-[#6B6680] px-1 mb-1 block";

  return (
    <div className="p-3.5 sm:p-4 animate-in fade-in slide-in-from-top-1 duration-300">
      <div className="flex items-center gap-2">
        <span className="w-6 h-6 rounded-full bg-[#EEE8FD] text-[#5B3FD0] text-[11.5px] font-bold flex items-center justify-center flex-shrink-0">{index + 1}</span>
        <input value={item.name} onChange={e => onChange({ ...item, name: e.target.value })} aria-label={`Item ${index + 1} name`}
          placeholder="What is it? e.g. Extra album" className={cn(box, "flex-1 min-w-0 font-semibold")} />
        {canRemove && (
          <button type="button" onClick={onRemove} aria-label={`Remove item ${index + 1}`} className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-[#FDECEF] text-[#8A8599] hover:text-[#C2304F] flex-shrink-0 transition-colors">
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>
      <div className="grid grid-cols-[72px_1fr_auto] gap-2 mt-2.5 pl-8 items-end">
        <label className="min-w-0"><span className={small}>Qty</span>
          <input type="number" inputMode="decimal" min="0.01" step="1" value={item.quantity} onChange={e => recalc({ quantity: Number(e.target.value) || 0 })}
            className={cn(box, "text-center tabular-nums px-2")} />
        </label>
        <label className="min-w-0"><span className={small}>Price ({s})</span>
          <input type="number" inputMode="numeric" min="0" value={item.unitPrice || ""} placeholder="0" onChange={e => recalc({ unitPrice: Number(e.target.value) || 0 })}
            className={cn(box, "tabular-nums")} />
        </label>
        <div className="text-right pb-2.5 min-w-[76px]">
          <span className={small}>Total</span>
          <span className="text-[15px] font-extrabold text-[#17151F] tabular-nums">{s}{item.total.toLocaleString()}</span>
        </div>
      </div>
      <div className="pl-8 mt-2">
        {!more ? (
          <button type="button" onClick={() => setMore(true)} className="text-[12.5px] font-semibold text-[#5B3FD0] hover:text-[#3F2A9E] inline-flex items-center gap-1 py-1">
            <Plus className="w-3.5 h-3.5" />Description, unit or discount
          </button>
        ) : (
          <div className="space-y-2 animate-in fade-in slide-in-from-top-1 duration-200">
            <input value={item.description ?? ""} onChange={e => onChange({ ...item, description: e.target.value })}
              placeholder="Description (shows under the name)" aria-label="Description" className={box} />
            <div className="grid grid-cols-2 gap-2">
              <input value={item.category ?? ""} onChange={e => onChange({ ...item, category: e.target.value })}
                list={`cat-list-${item.id}`} placeholder="Category" aria-label="Category" className={box} />
              <datalist id={`cat-list-${item.id}`}>{CATEGORIES.map(c => <option key={c} value={c} />)}</datalist>
              <select value={item.unit ?? "service"} onChange={e => onChange({ ...item, unit: e.target.value })} aria-label="Unit" className={box}>
                {UNITS.map(u => <option key={u} value={u}>{u}</option>)}
              </select>
            </div>
            <div className="flex gap-2">
              <select value={discType} aria-label="Discount on this item" onChange={e => recalc({ discountType: e.target.value === "none" ? undefined : e.target.value, discountValue: undefined })}
                className={cn(box, "w-auto flex-shrink-0")}>
                <option value="none">No discount</option>
                <option value="percent">Discount %</option>
                <option value="fixed">Discount {s}</option>
              </select>
              {discType !== "none" && (
                <input type="number" inputMode="numeric" min="0" value={item.discountValue ?? ""} aria-label="Discount amount"
                  onChange={e => recalc({ discountValue: Number(e.target.value) || 0 })}
                  placeholder={discType === "percent" ? "%" : s} className={cn(box, "flex-1 min-w-0")} />
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Record Payment ───────────────────────────────────────────────────────────
function RecordPaymentForm({ inv, onDone, onClose }: { inv: Invoice; onDone: () => void; onClose: () => void }) {
  const balance = Number(inv.balanceDue);
  const [amount, setAmount] = useState(balance > 0 ? String(balance) : "");
  const [method, setMethod] = useState("cash");
  const [payDate, setPayDate] = useState(localDateStr());
  const [ref, setRef] = useState("");
  const [notes, setNotes] = useState("");
  const [walletId, setWalletId] = useState("");
  const [receivedBy, setReceivedBy] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    const amt = Number(amount);
    if (!amt || amt <= 0) { setError("Enter a valid amount."); jumpToField("amount"); return; }
    if (amt > balance) { setError(`That's more than what's still due (${formatCurrency(balance, inv.currency)}).`); jumpToField("amount"); return; }
    if (!walletId) { setError("Pick the account the money went into."); jumpToField("wallet"); return; }
    // Settings → Notifications → "Ask before emailing a client".
    const q = await askEmail("sendPaymentReceipt", { to: inv.client.email, name: [inv.client.firstName, inv.client.lastName].filter(Boolean).join(" ") || null, what: "Save" });
    if (q === null) return;
    setSaving(true); setError("");
    try {
      const r = await apiFetch(`${API}/studio-invoices/${inv.id}/payments${q}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: amt, paymentMethod: method,
          paymentDate: payDate,
          referenceNumber: ref || undefined,
          notes: notes || undefined,
          walletId,
          receivedBy: receivedBy || undefined,
        }),
      });
      const d = await r.json();
      if (!r.ok) { setError((Array.isArray(d.message) ? d.message[0] : d.message) || "Couldn't record the payment."); return; }
      onDone();
    } catch { setError("Something went wrong."); }
    finally { setSaving(false); }
  }

  return (
    <FormDrawer open onClose={onClose} onTop icon={Wallet} color="green" title="Record payment" sub={`${inv.invoiceNumber} · ${inv.client.firstName} ${inv.client.lastName ?? ""}`}
      footer={
        <>
          <button type="button" onClick={onClose} className="h-11 px-5 rounded-full bg-[#F1EFF6] hover:bg-[#E4E0EC] text-sm font-semibold text-[#17151F]">Cancel</button>
          <button type="button" onClick={save} disabled={saving} className="flex-1 h-11 rounded-full bg-[#1F8A5B] hover:bg-[#18724A] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wallet className="w-4 h-4" />}Record payment
          </button>
        </>
      }>
      <div className="mb-4 flex items-center justify-between rounded-[16px] bg-[#FDECEF] px-4 py-3">
        <span className="text-[13px] font-semibold text-[#9C2340]">Still to pay</span>
        <span className="text-[17px] font-extrabold text-[#C2304F] tabular-nums">{formatCurrency(balance, inv.currency)}</span>
      </div>
      {error && <p role="alert" className="mb-4 text-[13px] font-semibold text-[#C2304F] bg-[#FDECEF] px-3.5 py-2.5 rounded-[12px]">{error}</p>}

      <FormGroup>
        <Field label="Amount" required name="amount">{id => (
          <div className="relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6B6680] text-[15px] font-semibold">{currencySymbol(inv.currency).trim()}</span>
            <input id={id} type="number" inputMode="decimal" min="0" max={balance} value={amount} onChange={e => setAmount(e.target.value)} placeholder="0" autoFocus
              className={cn(inputCls, "pl-8 text-[17px] font-bold tabular-nums")} style={{ paddingLeft: currencyPad(inv.currency) }} />
          </div>
        )}</Field>
        <div className="grid grid-cols-2">
          <Field label="Method">{id => (
            <select id={id} value={method} onChange={e => setMethod(e.target.value)} className={inputCls}>
              {PAYMENT_METHODS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          )}</Field>
          <Field label="Date" className="pl-0">{id => <input id={id} type="date" value={payDate} max={localDateStr()} onChange={e => setPayDate(e.target.value)} className={inputCls} />}</Field>
        </div>
        <div className="px-4 py-3.5"><AccountPicker value={walletId} onChange={setWalletId} method={method} /></div>
        <ReceiverPicker value={receivedBy} onChange={setReceivedBy} />
      </FormGroup>

      <FormGroup>
        <Field label="Reference / transaction ID">{id => <input id={id} value={ref} onChange={e => setRef(e.target.value)} placeholder="Optional" className={inputCls} />}</Field>
        <Field label="Note">{id => <input id={id} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Optional" className={inputCls} />}</Field>
      </FormGroup>
    </FormDrawer>
  );
}

// ─── Create Drawer ─────────────────────────────────────────────────────────────
/**
 * New invoice (Faisal 6-DEC-2026: "unorganized on the phone; a new client can't be added here").
 * In the order the studio thinks: who → what → discount & VAT → dates → note. The client can be picked
 * or added right here. On a computer the real invoice (the studio's own design) updates on the right;
 * on a phone "Preview" shows it full screen.
 */
function CreateDrawer({ onClose, onSaved, resume }: { onClose: () => void; onSaved: (inv: Invoice) => void; resume?: boolean }) {
  const [bookings, setBookings] = useState<(Booking & { clientId?: string })[]>([]);
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [clientMode, setClientMode] = useState<"search" | "new">("search");
  const [newClient, setNewClient] = useState<ClientFormData>(blankClientForm);
  const [selectedBookingId, setSelectedBookingId] = useState("");
  const [currency, setCurrency] = useState(getStudioCurrency());
  const [issueDate, setIssueDate] = useState(localDateStr());
  const [dueDate, setDueDate] = useState(() => { const d = new Date(); d.setDate(d.getDate()+7); return localDateStr(d); });
  const [items, setItems] = useState<InvoiceItem[]>([{ id: crypto.randomUUID(), name: "", quantity: 1, unitPrice: 0, total: 0 }]);
  const [taxLabel, setTaxLabel] = useState("VAT");
  const [taxPercent, setTaxPercent] = useState(0);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [notes, setNotes] = useState("");
  const [terms, setTerms] = useState("");
  const [showNotes, setShowNotes] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the studio as /companies/me sends it
  const [companyData, setCompanyData] = useState<any>(null);
  const [nextNumber, setNextNumber] = useState("");
  /** The studio's invoice design and the studio as the invoice shows it (same as the client's page) */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [look, setLook] = useState<{ design: any; company: any } | null>(null);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [phonePreview, setPhonePreview] = useState(false);
  useBackClose(phonePreview, () => setPhonePreview(false));

  // ── Unfinished invoice: kept on the server while it is typed ──
  const snapshot = useMemo(
    () => JSON.stringify({ selectedClient, clientMode, newClient, selectedBookingId, currency, issueDate, dueDate, items, taxLabel, taxPercent, discountAmount, notes, terms }),
    [selectedClient, clientMode, newClient, selectedBookingId, currency, issueDate, dueDate, items, taxLabel, taxPercent, discountAmount, notes, terms],
  );
  const draft = useFormDraft("invoice", snapshot, { enabled: true, what: "invoice" });
  const close = () => draft.requestClose(onClose, saving);
  /** What the person changed themselves: the studio's defaults, however late they come, leave it alone. */
  const mine = useRef(new Set<"taxLabel" | "taxPercent" | "terms" | "currency" | "dueDate">());
  const [studioFailed, setStudioFailed] = useState(false);
  const [studioTries, setStudioTries] = useState(0);
  /** A kept draft was put back: the studio's defaults must not overwrite it. */
  const fromDraft = useRef(false);
  useEffect(() => {
    let alive = true;
    loadDraft<Record<string, unknown>>("invoice").then(async d => {
      if (!alive || !d) return;
      const o = d.data as Partial<{ selectedClient: Client | null; clientMode: "search" | "new"; newClient: ClientFormData; selectedBookingId: string; currency: string; issueDate: string; dueDate: string; items: InvoiceItem[]; taxLabel: string; taxPercent: number; discountAmount: number; notes: string; terms: string }>;
      const name = o.selectedClient ? `${o.selectedClient.firstName} ${o.selectedClient.lastName ?? ""}`.trim() : o.newClient?.firstName?.trim() || "No client yet";
      if (!resume && !(await askConfirm({ title: "Continue your unfinished invoice?", message: `${name}${d.when ? ` — saved ${d.when}` : ""}.\nStarting a new one replaces it once you begin typing.`, confirmLabel: "Continue", cancelLabel: "Start new" }))) return;
      if (!alive) return;
      fromDraft.current = true;
      setSelectedClient(o.selectedClient ?? null); setSelectedBookingId(o.selectedBookingId ?? "");
      setClientMode(o.clientMode === "new" ? "new" : "search"); setNewClient({ ...blankClientForm, ...(o.newClient ?? {}) });
      if (o.currency) setCurrency(o.currency);
      if (o.issueDate) setIssueDate(o.issueDate);
      setDueDate(o.dueDate ?? "");
      if (Array.isArray(o.items) && o.items.length) setItems(o.items);
      if (o.taxLabel) setTaxLabel(o.taxLabel);
      setTaxPercent(Number(o.taxPercent) || 0); setDiscountAmount(Number(o.discountAmount) || 0);
      setNotes(o.notes ?? ""); setTerms(o.terms ?? ""); if (o.notes) setShowNotes(true);
      draft.reset();
    }).catch(() => {});
    return () => { alive = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const subtotal = items.reduce((s, i) => s + i.total, 0);
  const afterDisc = Math.max(0, subtotal - discountAmount);
  const taxAmt = afterDisc * (taxPercent / 100);
  const grand = afterDisc + taxAmt;
  const s = sym(currency);

  useEffect(() => {
    let live = true;
    const stop = new AbortController();
    void askFor(`${API}/companies/me`, readStudio, stop).then(({ data: d }) => {
      if (!live) return;
      if (!d) { setStudioFailed(true); return; }
      draft.settle(); // what comes now is filled in by the app, not by the person
      setCompanyData(d);
      if (fromDraft.current) return;
      const free = (k: "taxLabel" | "taxPercent" | "terms" | "currency" | "dueDate") => !mine.current.has(k);
      // The studio's one tax setting (Settings → Tax).
      const vat = d.invoiceDesign?.vat;
      if (vat?.on && Number(vat.percent) > 0) { if (free("taxPercent")) setTaxPercent(Number(vat.percent)); if (vat.label && free("taxLabel")) setTaxLabel(vat.label); }
      if (d.defaultTerms && free("terms")) setTerms(d.defaultTerms);
      if (d.currency && free("currency")) setCurrency(d.currency);
      if (d.invoiceDueDays && free("dueDate")) {
        const dd = new Date();
        dd.setDate(dd.getDate() + Number(d.invoiceDueDays));
        setDueDate(localDateStr(dd));
      }
    });
    return () => { live = false; stop.abort(); };
  }, [studioTries]); // eslint-disable-line react-hooks/exhaustive-deps -- draft.settle only moves where changes started
  useEffect(() => {
    apiFetch(`${API}/studio-invoices/design`).then(r => (r.ok ? r.json() : null)).then(d => { if (d) setLook(d); }).catch(() => {});
    // The number this invoice will get (nothing is used up until it is saved).
    apiFetch(`${API}/numbering`).then(r => (r.ok ? r.json() : null)).then(n => { if (n?.next?.invoice) setNextNumber(n.next.invoice); }).catch(() => {});
  }, []);

  // The chosen client's own programs, newest first.
  const clientKey = selectedClient?.id;
  useEffect(() => {
    if (!clientKey) return;
    let live = true;
    apiFetch(`${API}/bookings?clientId=${clientKey}&limit=100&sort=newest`).then(r => (r.ok ? r.json() : null))
      .then(d => { if (live && d) setBookings(d.data ?? []); }).catch(() => {});
    return () => { live = false; };
  }, [clientKey]);

  const clientBookings = bookings.filter(b => selectedClient && b.clientId === selectedClient.id);

  function addFromCatalog(cat: ServiceCatalogItem) {
    const newItem: InvoiceItem = {
      id: crypto.randomUUID(),
      name: cat.name, description: cat.description,
      category: cat.category, unit: cat.unit,
      quantity: 1, unitPrice: cat.defaultPrice,
      total: cat.defaultPrice,
    };
    // An empty first row is replaced, not left above it.
    setItems(its => (its.length === 1 && !its[0].name.trim() && !its[0].unitPrice ? [newItem] : [...its, newItem]));
    setCatalogOpen(false);
  }

  async function save() {
    const typedNew = clientMode === "new" && !selectedClient;
    if (!selectedClient && !typedNew) { setError("Pick the client, or add a new one."); jumpToField("client"); return; }
    if (typedNew && (!newClient.firstName.trim() || !newClient.phone.trim())) { setError("Write the new client's name and phone."); jumpToField("client"); return; }
    if (items.every(i => !i.name.trim())) { setError("Add at least one item."); jumpToField("items"); return; }
    setSaving(true); setError("");
    try {
      let clientId = selectedClient?.id;
      if (!clientId) {
        const made = await saveNewClient(newClient);
        if ("error" in made) { setError(made.error); jumpToField("client"); return; }
        clientId = made.id;
        setSelectedClient({ id: made.id, firstName: newClient.firstName.trim(), lastName: newClient.lastName.trim() || undefined, phone: newClient.phone.trim(), email: newClient.email.trim() || undefined });
        setClientMode("search");
      }
      const r = await apiFetch(`${API}/studio-invoices`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId, bookingId: selectedBookingId || undefined,
          currency, issueDate, dueDate: dueDate || undefined,
          taxLabel, taxPercent, discountAmount,
          notes: notes || undefined, termsConditions: terms || undefined,
          items: items.filter(i => i.name.trim()).map(i => ({
            name: i.name, description: i.description,
            category: i.category, unit: i.unit,
            quantity: i.quantity, unitPrice: i.unitPrice,
            discountType: i.discountType, discountValue: i.discountValue,
            itemNotes: i.itemNotes, total: i.total,
          })),
        }),
      });
      const d = await r.json();
      if (!r.ok) { setError((Array.isArray(d.message) ? d.message[0] : d.message) || "Couldn't create the invoice."); return; }
      await draft.drop(); // it is a real invoice now
      onSaved(d);
    } catch { setError("Something went wrong."); }
    finally { setSaving(false); }
  }

  // ── The real invoice, in the studio's own design, as the client will see it ──
  const linkedBooking = bookings.find(b => b.id === selectedBookingId);
  const shownName = selectedClient ? `${selectedClient.firstName} ${selectedClient.lastName ?? ""}`.trim()
    : clientMode === "new" && newClient.firstName.trim() ? `${newClient.firstName} ${newClient.lastName}`.trim() : "Client name";
  const filled = items.filter(i => i.name.trim());
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const design = withDefaults(look?.design ?? companyData?.invoiceDesign);
  const docData: DocData = {
    kind: "invoice", number: nextNumber || "INV-…", issueDate, dueDate: dueDate || null, currency,
    studio: look?.company ?? companyData ?? { name: "Your studio" },
    client: { name: shownName, phone: selectedClient?.phone ?? (newClient.phone || null), email: selectedClient?.email ?? (newClient.email || null) },
    programName: linkedBooking?.eventName ?? null, programRef: linkedBooking?.bookingNumber ?? null,
    items: (filled.length ? filled : [{ name: "Your first item", quantity: 1, unitPrice: 0, total: 0 } as InvoiceItem])
      .map(i => ({ name: i.name, description: i.description, qty: i.quantity, rate: i.unitPrice, total: i.total })),
    subtotal: r2(subtotal), discount: discountAmount, taxLabel, taxPercent, taxAmount: r2(taxAmt),
    total: r2(grand), paid: 0, due: r2(grand), terms: terms || null, note: notes || null,
  };

  const box = inputCls;
  return (
    <>
      {catalogOpen && <CatalogModal currency={currency} onSelect={addFromCatalog} onClose={() => setCatalogOpen(false)} />}
      <DesignFonts fonts={[design.font]} />
      <div className="sp-backdrop z-40" onClick={close} />
      <div className="fixed inset-0 z-50 flex items-stretch justify-end" {...draft.guard}>
        <div className="w-full max-w-[1180px] bg-[#F5F3FA] shadow-[-16px_0_48px_rgba(22,18,40,.22)] flex sm:rounded-l-[24px] overflow-hidden animate-in slide-in-from-right-8 fade-in duration-300">

          {/* ── LEFT: the form ── */}
          <div className="sp-form w-full lg:w-[480px] flex-shrink-0 flex flex-col overflow-hidden lg:border-r lg:border-[#E4E0EC]">
            <div className="flex items-center gap-3 px-4 sm:px-5 pt-4 pb-3.5 bg-white border-b border-[#EEEBF4] flex-shrink-0">
              <Tile icon={Receipt} color="orchid" size={40} />
              <div className="flex-1 min-w-0">
                <h2 className="text-[19px] font-extrabold tracking-[-0.02em] text-[#17151F] leading-tight">New invoice</h2>
                <p className="text-[12.5px] text-[#6B6680] mt-0.5 truncate">{nextNumber ? `${nextNumber} · ` : ""}for work without a program</p>
              </div>
              <button type="button" onClick={close} aria-label="Close" className="w-10 h-10 flex items-center justify-center rounded-full bg-[#F5F3FA] hover:bg-[#EEEBF4] text-[#6B6680]"><X className="w-4 h-4" /></button>
            </div>

            <div className="flex-1 overflow-y-auto px-3.5 sm:px-5 pt-4 pb-6">
              {error && <p role="alert" className="mb-4 text-[13px] font-semibold text-[#9C2340] bg-[#FDECEF] px-3.5 py-2.5 rounded-[12px] animate-in fade-in slide-in-from-top-1 duration-200">{error}</p>}

              {studioFailed && <div className="mb-4 bg-white rounded-[16px]"><NotLoaded what="Your usual VAT, terms and pay-by days did not load. Check them here before you save." onRetry={() => { setStudioFailed(false); setStudioTries(t => t + 1); }} className="py-4" /></div>}

              {/* 1 · Who */}
              <section data-field="client" className="mb-5">
                <h3 className="px-1 mb-2 text-[13px] font-bold text-[#4A4658]">Who is it for?</h3>
                <ClientPicker client={selectedClient as never} onPick={c => { setSelectedClient(c as Client | null); setSelectedBookingId(""); }}
                  mode={clientMode} setMode={setClientMode} newClient={newClient} setNewClient={setNewClient} />
                {selectedClient && clientBookings.length > 0 && (
                  <div className="mt-2.5 bg-white rounded-[16px] px-3.5 py-3 shadow-[0_1px_2px_rgba(22,18,40,.05)] animate-in fade-in duration-300">
                    <label className="text-[12.5px] font-semibold text-[#6B6680] block mb-1.5" htmlFor="inv-program">About one of their programs? <span className="font-normal">(optional)</span></label>
                    <select id="inv-program" value={selectedBookingId} onChange={e => setSelectedBookingId(e.target.value)} className={box}>
                      <option value="">No — a separate sale</option>
                      {clientBookings.map(b => <option key={b.id} value={b.id}>{b.bookingNumber} — {b.eventName || "Untitled"}</option>)}
                    </select>
                    {/* A program already makes its own invoice: money for it goes on the program (Faisal 21-DEC-2026). */}
                    {!selectedBookingId && (() => {
                      const open = clientBookings.filter(b => !["cancelled", "refunded", "completed"].includes(b.status ?? ""));
                      if (!open.length) return null;
                      const b = open[0];
                      return (
                        <div role="note" className="mt-2.5 rounded-[12px] bg-[#FFF3E0] px-3.5 py-2.5 text-[13px] leading-snug text-[#7A4800] flex items-start gap-2 animate-in fade-in duration-200">
                          <AlertCircle className="w-4 h-4 mt-px flex-shrink-0 text-[#B87514]" />
                          <span>
                            {open.length === 1 ? <><b>{b.eventName || b.bookingNumber}</b> ({b.bookingNumber}) already has its own invoice.</> : <>This client&apos;s programs already have their own invoices.</>}
                            {" "}For an advance or a payment on {open.length === 1 ? "it" : "a program"}, use <b>Record payment</b> on the program. Make a new invoice only for something separate.
                            {open.length === 1 && <a href={`/programs/${b.id}?tab=money`} className="ml-1 font-semibold underline underline-offset-2 whitespace-nowrap">Open the program →</a>}
                          </span>
                        </div>
                      );
                    })()}
                  </div>
                )}
              </section>

              {/* 2 · What */}
              <section data-field="items" className="mb-5">
                <div className="flex items-center justify-between px-1 mb-2">
                  <h3 className="text-[13px] font-bold text-[#4A4658]">What are you charging for?</h3>
                  <button type="button" onClick={() => setCatalogOpen(true)} className="h-8 px-3 rounded-full bg-white text-[12.5px] font-semibold text-[#5B3FD0] hover:bg-[#EEE8FD] inline-flex items-center gap-1.5 shadow-[0_1px_2px_rgba(22,18,40,.06)]">
                    <BookOpen className="w-3.5 h-3.5" />From your services
                  </button>
                </div>
                <div className="bg-white rounded-[20px] divide-y divide-[#EEEBF4] shadow-[0_1px_2px_rgba(22,18,40,.05),0_8px_24px_rgba(22,18,40,.05)]">
                  {items.map((item, i) => (
                    <ItemRow key={item.id} index={i} item={item} currency={currency}
                      onChange={upd => setItems(its => its.map((x, j) => j === i ? upd : x))}
                      onRemove={() => setItems(its => its.filter((_, j) => j !== i))}
                      canRemove={items.length > 1} />
                  ))}
                  <button type="button" onClick={() => setItems(its => [...its, { id: crypto.randomUUID(), name: "", quantity: 1, unitPrice: 0, total: 0 }])}
                    className="w-full h-12 text-[13.5px] font-semibold text-[#5B3FD0] hover:bg-[#F7F4FE] inline-flex items-center justify-center gap-1.5 rounded-b-[20px] transition-colors">
                    <Plus className="w-4 h-4" />Add another item
                  </button>
                </div>
              </section>

              {/* 3 · Discount & VAT */}
              <FormGroup title="Discount & VAT">
                <div className="grid grid-cols-[1fr_1fr_86px] gap-2 px-3.5 py-3">
                  <label className="min-w-0"><span className="text-[11.5px] font-semibold text-[#6B6680] px-1 mb-1 block">Discount ({s})</span>
                    <input type="number" inputMode="numeric" min="0" value={discountAmount || ""} placeholder="0" onChange={e => setDiscountAmount(Number(e.target.value) || 0)} className={cn(box, "tabular-nums")} />
                  </label>
                  <label className="min-w-0"><span className="text-[11.5px] font-semibold text-[#6B6680] px-1 mb-1 block">Tax name</span>
                    <input value={taxLabel} onChange={e => { mine.current.add("taxLabel"); setTaxLabel(e.target.value); }} maxLength={10} className={box} />
                  </label>
                  <label className="min-w-0"><span className="text-[11.5px] font-semibold text-[#6B6680] px-1 mb-1 block">%</span>
                    <input type="number" inputMode="decimal" min="0" max="30" step="0.5" value={taxPercent || ""} placeholder="0" onChange={e => { mine.current.add("taxPercent"); setTaxPercent(Number(e.target.value) || 0); }} className={cn(box, "tabular-nums")} />
                  </label>
                </div>
              </FormGroup>

              {/* 4 · Dates */}
              <FormGroup title="Dates">
                <div className="grid grid-cols-2 gap-2 px-3.5 py-3">
                  <label className="min-w-0"><span className="text-[11.5px] font-semibold text-[#6B6680] px-1 mb-1 block">Invoice date</span>
                    <input type="date" value={issueDate} onChange={e => setIssueDate(e.target.value)} className={box} />
                  </label>
                  <label className="min-w-0"><span className="text-[11.5px] font-semibold text-[#6B6680] px-1 mb-1 block">Pay by</span>
                    <input type="date" value={dueDate} min={issueDate} onChange={e => { mine.current.add("dueDate"); setDueDate(e.target.value); }} className={box} />
                  </label>
                </div>
                {(
                  <div className="flex items-center gap-3 px-3.5 py-2.5">
                    <span className="text-[13px] text-[#6B6680] flex-1">Currency</span>
                    <select value={currency} onChange={e => { mine.current.add("currency"); setCurrency(e.target.value); }} aria-label="Currency" className="h-9 px-2.5 rounded-[10px] bg-[#F5F3FA] text-[13.5px] font-semibold text-[#17151F] outline-none">
                      {CURRENCY_OPTIONS.map(c => <option key={c.value} value={c.value}>{c.value}</option>)}
                    </select>
                  </div>
                )}
              </FormGroup>

              {/* 5 · Note & terms */}
              {!showNotes ? (
                <button type="button" onClick={() => setShowNotes(true)} className="w-full h-12 rounded-[16px] bg-white text-[13.5px] font-semibold text-[#5B3FD0] hover:bg-[#F7F4FE] inline-flex items-center justify-center gap-1.5 shadow-[0_1px_2px_rgba(22,18,40,.05)]">
                  <Plus className="w-4 h-4" />Note to the client{terms ? "" : " & terms"}
                </button>
              ) : (
                <FormGroup title="Note & terms" className="animate-in fade-in slide-in-from-top-1 duration-300">
                  <div className="px-3.5 py-3 space-y-2">
                    <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} placeholder="A note the client sees (optional)" aria-label="Note to the client" className={cn(box, "h-auto py-2.5 resize-none")} />
                    <textarea value={terms} onChange={e => { mine.current.add("terms"); setTerms(e.target.value); }} rows={3} placeholder="Payment terms" aria-label="Terms" className={cn(box, "h-auto py-2.5 resize-none")} />
                  </div>
                </FormGroup>
              )}
            </div>

            {/* Total + actions, always in sight */}
            <div className="px-4 sm:px-5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] bg-white border-t border-[#EEEBF4] flex-shrink-0">
              <div className="flex items-baseline justify-between mb-2.5">
                <span className="text-[13px] text-[#6B6680]">{discountAmount > 0 || taxAmt > 0 ? `${s}${Math.round(subtotal).toLocaleString()}${discountAmount > 0 ? ` − ${s}${discountAmount.toLocaleString()}` : ""}${taxAmt > 0 ? ` + ${taxLabel} ${s}${Math.round(taxAmt).toLocaleString()}` : ""}` : "Total"}</span>
                <span key={Math.round(grand)} className="text-[22px] font-extrabold tracking-[-0.02em] text-[#17151F] tabular-nums sp-fade-in">{s}{Math.round(grand).toLocaleString()}</span>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => setPhonePreview(true)} className="lg:hidden h-12 px-4 rounded-full bg-[#F1EFF6] hover:bg-[#E4E0EC] text-[14px] font-semibold text-[#17151F] inline-flex items-center gap-1.5"><Eye className="w-4 h-4" />Preview</button>
                <button type="button" disabled={saving} onClick={save} className="flex-1 h-12 rounded-full bg-[#7D5CEF] hover:bg-[#6143CF] text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60 transition-colors">
                  {saving ? <><Loader2 className="w-4 h-4 animate-spin" />Creating…</> : <><FileText className="w-4 h-4" />Create invoice</>}
                </button>
              </div>
            </div>
          </div>

          {/* ── RIGHT: the real invoice, live (computer) ── */}
          <div className="hidden lg:flex flex-1 flex-col overflow-hidden bg-[#EFEDF4]">
            <div className="px-6 h-12 flex items-center flex-shrink-0 border-b border-[#E4E0EC] bg-white/70 backdrop-blur">
              <p className="text-[12.5px] font-semibold text-[#6B6680] flex items-center gap-1.5"><Eye className="w-3.5 h-3.5" />What the client will see · your invoice design</p>
            </div>
            <div className="flex-1 overflow-y-auto py-6 px-6">
              <div className="mx-auto rounded-[6px] overflow-hidden shadow-[0_1px_2px_rgba(22,18,40,.06),0_24px_60px_-24px_rgba(40,28,96,.35)]" style={{ maxWidth: Math.min(PAPER[design.paper].w, 720) }}>
                <ScaledBox width={PAPER[design.paper].w}><InvoiceDocument data={docData} design={design} /></ScaledBox>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Phone: the same preview, full screen */}
      {phonePreview && (
        <div role="dialog" aria-modal="true" aria-label="Invoice preview" className="fixed inset-0 z-[70] bg-[#EFEDF4] flex flex-col sp-fade-in lg:hidden">
          <div className="h-14 px-4 flex items-center gap-3 bg-white border-b border-[#E4E0EC] flex-shrink-0">
            <p className="flex-1 text-[15px] font-bold text-[#17151F]">Preview</p>
            <button type="button" onClick={() => setPhonePreview(false)} aria-label="Close preview" className="w-10 h-10 rounded-full bg-[#F1EFF6] flex items-center justify-center"><X className="w-5 h-5 text-[#4A4658]" /></button>
          </div>
          <div className="flex-1 overflow-y-auto p-3">
            <div className="rounded-[6px] overflow-hidden shadow-[0_12px_40px_-16px_rgba(40,28,96,.35)] animate-in fade-in slide-in-from-bottom-3 duration-400">
              <ScaledBox width={PAPER[design.paper].w}><InvoiceDocument data={docData} design={design} /></ScaledBox>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// ─── View Drawer ─────────────────────────────────────────────────────────────
function ViewDrawer({ inv: initialInv, onClose, onRefresh }: { inv: Invoice; onClose: () => void; /** Something changed: the list is loaded again and this closes, with a word of what was done. */ onRefresh: (msg: string) => void }) {
  /** Goes up to ask for the invoice and its payments again, together. */
  const [gen, setGen] = useState(0);
  const fresh = useSection(gen ? `${API}/studio-invoices/${initialInv.id}` : "", readInvoice, gen);
  const inv = fresh.data ?? initialInv;
  const [toast, setToast] = useState<{ msg: string; type: "success"|"error" } | null>(null);
  const [acting, setActing] = useState(false);
  const [recordingPayment, setRecordingPayment] = useState(false);
  const [attaching, setAttaching] = useState(false);
  const [viewing, setViewing] = useState(false);
  const history = useSection(inv.docType === "quotation" ? "" : `${API}/studio-invoices/${initialInv.id}/payments`, readPayments, gen);
  const s = STATUS[inv.status] ?? STATUS.draft;
  const url = `${SITE}/inv/${inv.publicToken}`;

  async function doAction(path: string, msg: string, method: string = "PATCH") {
    setActing(true);
    try {
      const r = await apiFetch(`${API}/studio-invoices/${inv.id}/${path}`, { method, headers: { "Content-Type": "application/json" } });
      if (!r.ok) throw new Error();
      if (method === "POST") {
        if (!mailJustFailed()) setToast({ msg, type: "success" });
      } else {
        onRefresh(msg);
      }
    } catch { setToast({ msg: "Action failed.", type: "error" }); }
    finally { setActing(false); }
  }

  async function doDelete() {
    if (!(await askConfirm({ message: `Delete invoice ${inv.invoiceNumber}?`, danger: true }))) return;
    setActing(true);
    try {
      const r = await apiFetch(`${API}/studio-invoices/${inv.id}`, { method: "DELETE", headers: { "Content-Type": "application/json" } });
      if (!r.ok) {
        const b = await r.json().catch(() => ({}));
        setToast({ msg: (Array.isArray(b?.message) ? b.message[0] : b?.message) || "Delete failed.", type: "error" });
        return;
      }
      onRefresh(`${inv.invoiceNumber} deleted`);
    } catch { setToast({ msg: "Delete failed.", type: "error" }); }
    finally { setActing(false); }
  }

  async function doCancel() {
    if (!(await askConfirm({ message: `Cancel invoice ${inv.invoiceNumber}? It keeps its number, shows as Cancelled and is no longer counted as due.`, confirmLabel: "Cancel invoice", cancelLabel: "Keep it", danger: true }))) return;
    setActing(true);
    try {
      const r = await apiFetch(`${API}/studio-invoices/${inv.id}/cancel`, { method: "PATCH" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setToast({ msg: (Array.isArray(d?.message) ? d.message[0] : d?.message) || "Couldn't cancel it.", type: "error" }); return; }
      onRefresh("Invoice cancelled");
    } catch { setToast({ msg: "Couldn't cancel it.", type: "error" }); }
    finally { setActing(false); }
  }

  function onPaymentDone() { setRecordingPayment(false); onRefresh("Payment recorded!"); }

  const balance = inv.status === "void" ? 0 : Number(inv.balanceDue);
  const grand = Number(inv.grandTotal);
  const paid = Number(inv.paidAmount);
  const isQuote = inv.docType === "quotation";
  // The lines and the invoice must say the same: counted payments − money given back = received.
  const payments = history.data ?? [], refunds = inv.refunds ?? [];
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const counted = r2(payments.filter(p => p.paymentStatus === "completed").reduce((t, p) => t + Number(p.amount), 0));
  const back = r2(refunds.reduce((t, r) => t + Number(r.amount), 0));
  const waitingMoney = r2(payments.filter(p => p.paymentStatus === "pending").reduce((t, p) => t + Number(p.amount), 0));
  const agree = Math.abs(Math.max(0, r2(counted - back)) - paid) < 0.01;
  const lines = [
    ...payments.map(p => ({ key: p.id, date: p.paymentDate, pay: p, amount: Number(p.amount) })),
    ...refunds.map((r, i) => ({ key: `back${i}`, date: r.refundDate, pay: null, amount: Number(r.amount) })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  const money = (n: number | string) => formatCurrency(Number(n), inv.currency);
  const chip = isQuote ? { label: "Quotation", bg: "var(--tx-EEE8FD, #EEE8FD)", text: "var(--tx-5B3FD0, #5B3FD0)" }
    : STATE[inv.state ?? ""] ?? { label: s.label, ...(STATUS_HEX[inv.status] ?? STATUS_HEX.draft) };
  const pct = grand > 0 ? Math.min(100, Math.round((paid / grand) * 100)) : 0;
  const canPay = balance > 0 && inv.status !== "void" && !isQuote && (inv.booking || ["sent","viewed","partially_paid","overdue"].includes(inv.status));
  const copy = (msg: string) => { navigator.clipboard.writeText(url); setToast({ msg, type: "success" }); };
  const timeline = [
    { label: "Issued", date: inv.issueDate, dot: "var(--tx-8A8599, #8A8599)" },
    { label: "Pay by", date: inv.dueDate, dot: "#D88A12" },
    { label: "Sent", date: inv.sentAt, dot: "#2F6FB3" },
    { label: "Viewed", date: inv.viewedAt, dot: "var(--tx-7D5CEF, #7D5CEF)" },
    { label: "Paid", date: inv.paidAt, dot: "#1F8A5B" },
  ].filter(x => x.date);

  return (
    <>
      {toast && <Toast msg={toast.msg} type={toast.type} onDone={() => setToast(null)} />}
      <DocDrawer onClose={onClose} icon={Receipt} color="orchid" title={inv.invoiceNumber} label={`Invoice ${inv.invoiceNumber}`}
        badge={<StatusChip {...chip} />}
        sub={[`${inv.client.firstName} ${inv.client.lastName ?? ""}`.trim(), inv.client.phone].filter(Boolean).join(" · ")}>

        {/* Money at a glance */}
        <EmailProblemNote email={inv.client.email} />
        <DocCard>
          <p className="text-[12px] font-bold tracking-[0.06em] uppercase text-[#8A8599]">{isQuote ? "Quoted total" : "Total"}</p>
          <p className="text-[30px] font-extrabold tracking-[-0.02em] text-[#17151F] tabular-nums leading-tight mt-0.5">{money(grand)}</p>
          {!isQuote && (
            <>
              <div className="mt-3 h-2 rounded-full bg-[#F1EFF6] overflow-hidden" role="progressbar" aria-label="Paid so far" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-full rounded-full bg-[#1F8A5B] transition-all duration-500" style={{ width: `${pct}%` }} />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <div className="rounded-[14px] bg-[#E9F5EF] px-3 py-2.5">
                  <p className="text-[12px] font-semibold text-[#14613F]">Received</p>
                  <p className="text-[16px] font-extrabold text-[#1F8A5B] tabular-nums">{money(paid)}</p>
                </div>
                <div className={cn("rounded-[14px] px-3 py-2.5", balance > 0 ? "bg-[#FDECEF]" : "bg-[#F5F3FA]")}>
                  <p className={cn("text-[12px] font-semibold", balance > 0 ? "text-[#9C2340]" : "text-[#6B6680]")}>{balance > 0 ? "Still due" : "Nothing due"}</p>
                  <p className={cn("text-[16px] font-extrabold tabular-nums", balance > 0 ? "text-[#C2304F]" : "text-[#4A4658]")}>{money(balance)}</p>
                </div>
              </div>
              {inv.dueDate && balance > 0 && <p className="mt-2.5 text-[12.5px] text-[#6B6680] inline-flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" />Pay by {fmtDate(inv.dueDate)}</p>}
            </>
          )}
        </DocCard>

        {/* Actions */}
        <div className="flex flex-wrap gap-2">
          {canPay && <PillButton tone="green" icon={Wallet} onClick={() => setRecordingPayment(true)} disabled={acting}>Record payment</PillButton>}
          {inv.status === "draft" && <PillButton tone="primary" icon={Send} onClick={async () => { const q = await askEmail("sendInvoiceEmail", { to: inv.client.email, name: [inv.client.firstName, inv.client.lastName].filter(Boolean).join(" ") || null, what: "Mark as sent" }); if (q !== null) void doAction(`send${q}`, q ? "Marked as sent, no email" : "Marked as sent"); }} disabled={acting}>Mark as sent</PillButton>}
          {["sent","viewed","partially_paid","overdue"].includes(inv.status) && inv.client.email && (
            <PillButton icon={Bell} onClick={async () => { if (await confirmClientMail({ to: inv.client.email, name: [inv.client.firstName, inv.client.lastName].filter(Boolean).join(" ") || null, mail: "a payment reminder email for this invoice", confirmLabel: "Send reminder" })) void doAction("reminder", "Reminder sent", "POST"); }} disabled={acting}>Send reminder</PillButton>
          )}
          <PillButton icon={Eye} onClick={() => setViewing(true)}>Preview</PillButton>
          {/* Sent by mistake: cancel it (keeps its number, no longer due). Only while no money was taken. */}
          {!inv.booking && !isQuote && !["draft","void"].includes(inv.status) && paid <= 0 && (
            <PillButton tone="danger" icon={XCircle} onClick={doCancel} disabled={acting}>Cancel invoice</PillButton>
          )}
          {/* Made without a program but really for one (Faisal 21-DEC-2026): put it under the program. */}
          {!inv.booking && !isQuote && inv.status !== "void" && (
            <PillButton icon={FolderInput} onClick={() => setAttaching(true)} disabled={acting}>Add to a program</PillButton>
          )}
          {!inv.booking && ["draft","void"].includes(inv.status) && (
            <PillButton tone="danger" icon={Trash2} onClick={doDelete} disabled={acting}>Delete</PillButton>
          )}
        </div>

        {/* Client link */}
        <DocCard title="Client link" flush>
          <div className="flex items-center gap-3 px-4 py-3">
            <Link2 className="w-4 h-4 text-[#8A8599] flex-shrink-0" />
            <p className="text-[13px] text-[#4A4658] truncate flex-1 min-w-0">{url}</p>
            <button type="button" onClick={() => copy("Link copied")} className="h-8 px-3 rounded-full bg-[#EEE8FD] hover:bg-[#E2D9FC] text-[#5B3FD0] text-[12.5px] font-semibold inline-flex items-center gap-1 flex-shrink-0">
              <Copy className="w-3.5 h-3.5" />Copy
            </button>
          </div>
        </DocCard>

        {inv.booking && (
          <DocCard>
            <div className="flex items-start gap-3">
              <Tile icon={CalendarDays} color="violet" size={36} />
              <div className="min-w-0">
                <p className="text-[14px] font-semibold text-[#17151F] truncate">{inv.booking.eventName || "Untitled program"}</p>
                <p className="text-[12.5px] text-[#6B6680] font-mono">{inv.booking.bookingNumber}</p>
                <p className="text-[12.5px] text-[#6B6680] mt-1.5 leading-relaxed">This invoice follows its program. Change the price, payments and pay-by date from the program.</p>
              </div>
            </div>
          </DocCard>
        )}

        {/* Items */}
        <DocCard title="Items" flush>
          {inv.items.map(item => {
            const disc = item.discountType && item.discountType !== "none" && item.discountValue
              ? (item.discountType === "percent" ? `${item.discountValue}% off` : `${money(item.discountValue)} off`) : null;
            return (
              <div key={item.id} className="px-4 py-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold text-[#17151F]">{item.name}</p>
                  {item.description && <p className="text-[12.5px] text-[#6B6680] mt-0.5">{item.description}</p>}
                  <p className="text-[12.5px] text-[#8A8599] mt-0.5 tabular-nums">
                    {/* A program's invoice has one line, the program's price: no "package · 1 service" (it may have no package). */}
                    {inv.booking ? "Program price" : [item.category, `${item.quantity} ${item.unit || "service"} × ${money(item.unitPrice)}`].filter(Boolean).join(" · ")}
                    {disc && <span className="text-[#9A5B00]"> · {disc}</span>}
                  </p>
                </div>
                <p className="text-[14px] font-bold text-[#17151F] tabular-nums flex-shrink-0">{money(item.total)}</p>
              </div>
            );
          })}
          <div className="px-4 py-3.5 space-y-1.5 bg-[#FAF9FC]">
            <DocLine label="Subtotal" value={money(inv.subtotal)} />
            {Number(inv.discountAmount) > 0 && <DocLine label="Discount" value={`−${money(inv.discountAmount)}`} tone="green" />}
            {Number(inv.taxAmount) > 0 && <DocLine label={`${inv.taxLabel || "Tax"} (${inv.taxPercent}%)`} value={`+${money(inv.taxAmount)}`} />}
            <DocLine label="Total" value={money(grand)} strong className="pt-1.5 border-t border-[#EEEBF4]" />
          </div>
        </DocCard>

        {/* Payments */}
        {!isQuote && (history.state !== "ready" || lines.length > 0 || paid > 0) && (
          <DocCard title="Payments" flush>
            {history.state === "error" || fresh.state === "error" ? (
              <NotLoaded what="The payments of this invoice did not load." onRetry={() => setGen(g => g + 1)} className="py-6" />
            ) : !history.data ? (
              <div role="status" className="flex items-center justify-center py-5"><Loader2 className="w-4 h-4 animate-spin text-[#8A8599]" aria-label="Loading" /></div>
            ) : (
              <>
                {lines.map(({ key, pay, date, amount }) => {
                  const off = pay && pay.paymentStatus !== "completed" ? NOT_COUNTED[pay.paymentStatus ?? ""] ?? { label: "Not received", cls: "bg-[#F1EFF6] text-[#4A4658]" } : null;
                  return (
                    <div key={key} className="px-4 py-3 flex items-center gap-3">
                      <span className={cn("w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0", !pay ? "bg-[#FDECEF] text-[#C2304F]" : off ? "bg-[#F1EFF6] text-[#6B6680]" : "bg-[#E9F5EF] text-[#1F8A5B]")}>{pay ? <Wallet className="w-4 h-4" /> : <Undo2 className="w-4 h-4" />}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-[14px] font-semibold text-[#17151F]">{pay ? METHOD_LABEL[pay.paymentMethod] ?? pay.paymentMethod.replace("_", " ") : "Given back to the client"}{off && <span className={cn("ml-2 align-middle text-[11px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap", off.cls)}>{off.label}</span>}</p>
                        <p className="text-[12.5px] text-[#6B6680] truncate">{fmtDate(date)}{pay?.receiver ? ` · Received by ${pay.receiver.name}` : ""}{pay?.referenceNumber ? ` · ${pay.referenceNumber}` : ""}</p>
                      </div>
                      <p className={cn("text-[14px] font-bold tabular-nums flex-shrink-0", !pay ? "text-[#C2304F]" : off ? "text-[#6B6680]" : "text-[#1F8A5B]")}>{!pay ? "−" : off ? "" : "+"}{money(amount)}</p>
                    </div>
                  );
                })}
                <div className="px-4 py-3 bg-[#FAF9FC] space-y-1.5">
                  {back > 0 && <DocLine label="Payments" value={money(counted)} />}
                  {back > 0 && <DocLine label="Given back" value={`−${money(back)}`} />}
                  <DocLine label="Received in total" value={money(paid)} tone="green" className="font-bold" />
                  {waitingMoney > 0 && <DocLine label="Pending, not received yet" value={money(waitingMoney)} />}
                  {!agree && !history.busy && !fresh.busy && (
                    <p role="alert" className="text-[12.5px] text-[#9A5B00] leading-relaxed">These lines come to {money(Math.max(0, r2(counted - back)))}. Something may have changed just now. <button type="button" onClick={() => setGen(g => g + 1)} className="font-semibold underline underline-offset-2">Load it again</button></p>
                  )}
                </div>
              </>
            )}
          </DocCard>
        )}

        {/* Timeline */}
        {timeline.length > 0 && (
          <DocCard title="Timeline">
            <ol className="space-y-2.5">
              {timeline.map(x => (
                <li key={x.label} className="flex items-center gap-3 text-[13.5px]">
                  <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: x.dot }} />
                  <span className="text-[#6B6680] w-14">{x.label}</span>
                  <span className="font-semibold text-[#17151F] tabular-nums">{fmtDate(x.date!)}</span>
                </li>
              ))}
            </ol>
          </DocCard>
        )}

        {inv.notes && (
          <DocCard title="Notes"><p className="text-[13.5px] text-[#4A4658] leading-relaxed whitespace-pre-line">{inv.notes}</p></DocCard>
        )}
        <DocCard className="py-2"><RecordHistory type="invoice" id={inv.id} version={inv.updatedAt} /></DocCard>
      </DocDrawer>

      {viewing && <DocSheet token={inv.publicToken} url={url} clientPhone={inv.client.phone} onClose={() => setViewing(false)} />}
      {recordingPayment && <RecordPaymentForm inv={inv} onDone={onPaymentDone} onClose={() => setRecordingPayment(false)} />}
      {attaching && (
        <AttachProgramForm inv={inv} received={Number(inv.paidAmount) || 0}
          receipts={payments.filter(p => p.paymentStatus === "completed").map(p => p.receiptNumber).filter(Boolean).join(", ")}
          onClose={() => setAttaching(false)}
          onDone={msg => { setAttaching(false); onRefresh(msg); }} />
      )}
    </>
  );
}

// ─── Invoice row (Apple style) ───────────────────────────────────────────────
const STATUS_HEX: Record<string, { bg: string; text: string }> = {
  draft: { bg: "var(--tx-EEEDF2, #EEEDF2)", text: "var(--tx-4A4658, #4A4658)" }, sent: { bg: "#E6F0FB", text: "#1F5C99" }, viewed: { bg: "var(--tx-EEE8FD, #EEE8FD)", text: "var(--tx-5B3FD0, #5B3FD0)" },
  paid: { bg: "#E9F5EF", text: "#1F8A5B" }, partially_paid: { bg: "var(--tx-FBF2FA, #FBF2FA)", text: "var(--tx-9E3A8C, #9E3A8C)" },
  overdue: { bg: "#FDECEF", text: "#C2304F" }, void: { bg: "var(--tx-EEEDF2, #EEEDF2)", text: "var(--tx-6B6680, #6B6680)" },
};
function InvoiceRow({ inv, onClick }: { inv: Invoice; onClick: () => void }) {
  const quote = inv.docType === "quotation";
  const st = STATE[inv.state ?? ""] ?? null;
  const s = quote ? { label: "Quotation" } : st ? { label: st.label } : (STATUS[inv.status] ?? STATUS.draft);
  const h = quote ? { bg: "var(--tx-EEE8FD, #EEE8FD)", text: "var(--tx-5B3FD0, #5B3FD0)" } : st ? { bg: st.bg, text: st.text } : (STATUS_HEX[inv.status] ?? STATUS_HEX.draft);
  const c = sym(inv.currency);
  // A cancelled (void) invoice asks for nothing, whatever is left on it.
  const due = inv.status === "void" ? 0 : Number(inv.balanceDue);
  return (
    <button onClick={onClick}
      className="w-full flex items-center gap-3 px-4 sm:px-5 py-3 min-h-[68px] text-left hover:bg-[#F7F5FB] transition-colors">
      <Tile icon={FileText} color="orchid" size={36} />
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-semibold text-[#17151F] truncate">{inv.client.firstName} {inv.client.lastName ?? ""}</span>
        <span className="block text-xs text-[#6B6680] truncate mt-0.5">
          <span className="font-mono">{inv.invoiceNumber}</span>{inv.booking?.eventName ? ` · ${inv.booking.eventName}` : ""} · {fmtDate(inv.issueDate)}{inv.dueDate && !quote ? ` · pay by ${fmtDate(inv.dueDate)}` : ""}
        </span>
      </span>
      <span className="text-right flex-shrink-0">
        <span className="block text-sm font-bold text-[#17151F] tabular-nums">{c}{Number(inv.grandTotal).toLocaleString()}</span>
        {due > 0
          ? <span className="block text-xs font-semibold text-[#C2304F] tabular-nums">{c}{due.toLocaleString()} due</span>
          : inv.state === "paid" ? <span className="block text-xs font-semibold text-[#1F8A5B]">Paid</span> : null}
      </span>
      <span className="hidden sm:inline-flex px-2.5 py-1 rounded-full text-xs font-bold whitespace-nowrap" style={{ background: h.bg, color: h.text }}>{s.label}</span>
      <ChevronRight className="w-4 h-4 text-[#B5B0C4] flex-shrink-0" />
    </button>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────
export default function InvoicesPage() {
  const ask = useListAsk();
  /** Goes up when something was saved: the list and its totals are asked for again. */
  const [gen, setGen] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);
  const [resume, setResume] = useState(false);
  const unfinished = useUnfinished("invoice", d => {
    const c = d.selectedClient as { firstName?: string; lastName?: string } | null | undefined;
    return [c?.firstName, c?.lastName].filter(Boolean).join(" ");
  }, createOpen);
  const [viewing, setViewing] = useState<Invoice | null>(null);
  const [viewLoading, setViewLoading] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: "success"|"error" } | null>(null);

  const list = useSection(`${API}/studio-invoices?${new URLSearchParams({ page: String(ask.page), limit: "20", ...(ask.search && { search: ask.search }),
    ...(ask.filter === "quotation" ? { kind: "quotation" } : ask.filter ? { state: ask.filter } : {}) })}`, readList, gen);
  // The totals are the whole studio's, whatever the list is filtered by: they stay while another page loads.
  const [stats, setStats] = useState<Stats | null>(null);
  if (list.data && list.data.stats !== stats) setStats(list.data.stats);
  const pages = Math.ceil((list.data?.total ?? 0) / 20);
  // The last one of the last page is gone: show the page before it.
  const beyond = !!list.data && !list.busy && pages > 0 && ask.page > pages;
  if (beyond) ask.setPage(pages);

  /** Opens one invoice whole; the list's row has no items or payments to show in its place. */
  async function openInvoice(id: string) {
    setViewLoading(true);
    const { data } = await askFor(`${API}/studio-invoices/${id}`, readInvoice, new AbortController());
    setViewLoading(false);
    if (data) setViewing(data); else setToast({ msg: "The invoice did not open. Try again.", type: "error" });
  }

  // /invoices?open=<id> (Payments → Due links here for an invoice without a program) opens that invoice.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("open");
    if (!id) return;
    const t = setTimeout(() => void openInvoice(id), 0);
    return () => clearTimeout(t);
  }, []);

  return (
    <div>
      {toast && <Toast msg={toast.msg} type={toast.type} onDone={() => setToast(null)} />}

      <PageHeader icon={Receipt} color="orchid" title="Invoices" sub={list.data?.total ? `${list.data.total} invoice${list.data.total === 1 ? "" : "s"}` : "Bills you send to clients"}>
        <SearchField className="flex-1 min-w-0 sm:w-64 sm:flex-none" value={ask.typed} onChange={ask.setTyped} busy={ask.typing || (!!ask.search && list.busy)} placeholder="Search invoice or client" />
        <MainButton icon={Plus} onClick={() => setCreateOpen(true)}>New invoice</MainButton>
      </PageHeader>

      <UnfinishedCard kind="invoice" what="invoice" kept={unfinished.kept} onDeleted={unfinished.clear}
        onContinue={() => { setResume(true); setCreateOpen(true); }} />

      {list.state === "error" ? (
        <div className={cn("bg-white rounded-[20px]", CARD_SHADOW)}><NotLoaded what="Your invoices and their totals did not load." onRetry={list.retry} className="py-14" /></div>
      ) : (<>
      {!stats ? <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-7" aria-hidden>{[0, 1, 2, 3].map(i => <div key={i} className="sp-skel h-[112px] rounded-[20px]" />)}</div> : <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-7">
        <StatCard icon={FileText} color="orchid" label="Total billed" value={formatCurrency(Number(stats.totalValue))} />
        <StatCard icon={TrendingUp} color="green" label="Received" value={formatCurrency(Number(stats.totalCollected))} />
        <StatCard icon={DollarSign} color="red" label="Still due" value={formatCurrency(Number(stats.totalDue))} />
        <StatCard icon={Clock} color="red" label="Overdue" value={String(stats.overdue ?? 0)} sub="Past the pay-by date" />
      </div>}

      <Chips label="Filter by status" value={ask.filter || "all"} onChange={v => ask.setFilter(v === "all" ? "" : v)}
        options={[{ value: "all", label: "All" },
          // States with no invoice are hidden; a count the server doesn't send yet keeps its chip.
          ...Object.entries(STATE).map(([k, v]) => ({ value: k, label: v.label, dot: v.text,
            count: ({ unpaid: stats?.unpaid, partly_paid: stats?.partlyPaid, paid: stats?.paid, overdue: stats?.overdue, cancelled: stats?.cancelled } as Record<string, number | undefined>)[k] })),
          { value: "quotation", label: "Quotations", dot: "var(--tx-5B3FD0, #5B3FD0)", count: stats?.quotations }]} />

      {!list.data || beyond ? (
        <RowsSkeleton n={6} />
      ) : list.data.rows.length === 0 ? (
        ask.search || ask.filter ? (
          <EmptyState icon={Search} title={ask.search ? `No invoices match "${ask.search}"` : "No invoices with this status"} text="Try another word or filter." />
        ) : (
          <EmptyState icon={FileText} title="No invoices yet" text="Create one, or make it from a program."
            action={<MainButton icon={Plus} onClick={() => setCreateOpen(true)}>New invoice</MainButton>} />
        )
      ) : (
        <Group>
          {list.data.rows.map(inv => (
            <InvoiceRow key={inv.id} inv={inv} onClick={() => openInvoice(inv.id)} />
          ))}
        </Group>
      )}

      {viewLoading && (
        <div className="fixed inset-0 bg-black/20 z-40 flex items-center justify-center">
          <div className="bg-white rounded-[20px] p-5 shadow-xl flex items-center gap-3">
            <Loader2 className="w-5 h-5 animate-spin text-[#7D5CEF]" />
            <p className="text-sm font-medium text-[#33303F]">Loading invoice…</p>
          </div>
        </div>
      )}

      <Pager page={ask.page} pages={pages} onChange={ask.setPage} />
      </>)}

      {createOpen && <CreateDrawer resume={resume} onClose={() => { setCreateOpen(false); setResume(false); }} onSaved={inv => { setCreateOpen(false); setResume(false); void openInvoice(inv.id); setGen(g => g + 1); setToast({ msg: "Invoice created!", type: "success" }); }} />}
      {viewing && <ViewDrawer key={viewing.id} inv={viewing} onClose={() => setViewing(null)} onRefresh={msg => { setGen(g => g + 1); setViewing(null); setToast({ msg, type: "success" }); }} />}
    </div>
  );
}
