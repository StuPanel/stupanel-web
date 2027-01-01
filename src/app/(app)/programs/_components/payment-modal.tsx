"use client";

import { askEmail } from "@/lib/ask-email";
import { useState, useEffect } from "react";
import { Loader2, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";
import { Field, FormDrawer, FormGroup, inputCls } from "@/components/ui/form-kit";
import { apiFetch } from "@/lib/api";
import { API_URL as API } from "@/lib/api";
import { notBooked } from "@/lib/program-money";
import { PAYMENT_METHODS } from "./constants";
import type { Booking } from "./types";
import { currencyPad, currencySymbol, formatCurrency, getStudioCurrency, localDateStr } from "@/lib/format";
import { AccountPicker } from "@/components/account-picker";
import { ReceiverPicker } from "@/components/activity/receiver-picker";
import { jumpToField } from "@/lib/jump-to-field";

export function PaymentModal({ booking, onClose, onSaved }: {
  booking: Booking | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("cash");
  const [date, setDate] = useState(localDateStr());
  const [ref, setRef] = useState("");
  const [note, setNote] = useState("");
  const [walletId, setWalletId] = useState("");
  const [receivedBy, setReceivedBy] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (booking) {
      const due = Number(booking.grandTotal) - Number(booking.paidAmount);
      setAmount(due > 0 ? String(due) : "");
      setMethod("cash"); setRef(""); setNote(""); setReceivedBy(""); setError("");
      setDate(localDateStr());
    }
  }, [booking]);

  if (!booking) return null;
  const bk = booking;
  const sym = currencySymbol(bk.currency).trim();
  const due = Number(bk.grandTotal) - Number(bk.paidAmount), early = notBooked(bk.status);

  async function submit() {
    const amt = parseFloat(amount);
    if (!amt || amt <= 0) { setError("Enter a valid amount."); jumpToField("amount"); return; }
    if (!walletId) { setError("Pick the account the money went into."); jumpToField("wallet"); return; }
    // A program with a price can't take more than is still due (the server refuses it too, so no "record anyway").
    if (Number(bk.grandTotal) > 0 && amt > Math.max(0, due) + 0.009) {
      setError(due > 0.009
        ? `That is ${formatCurrency(amt - due, bk.currency)} more than the ${formatCurrency(due, bk.currency)} still to pay. Lower the amount, or change the program's price first.`
        : "This program is fully paid. To take more money, change the program's price first.");
      jumpToField("amount");
      return;
    }
    // Settings → Notifications → "Ask before emailing a client".
    const q = await askEmail("sendPaymentReceipt", { to: bk.client?.email, name: [bk.client?.firstName, bk.client?.lastName].filter(Boolean).join(" ") || null, what: "Save" });
    if (q === null) return;
    setError(""); setLoading(true);
    try {
      const r = await apiFetch(`${API}/payments${q}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: bk.id,
          amount: amt,
          currency: bk.currency || getStudioCurrency(),
          paymentMethod: method,
          paymentDate: date,
          referenceNumber: ref || undefined,
          notes: note || undefined,
          paymentStatus: "completed",
          walletId,
          receivedBy: receivedBy || undefined,
        }),
      });
      const d = await r.json();
      if (!r.ok) { setError(d.message || "Failed to record payment."); return; }
      onSaved(); onClose();
    } catch { setError("Something went wrong."); }
    finally { setLoading(false); }
  }

  return (
    <FormDrawer open onClose={onClose} onTop icon={Wallet} color="green" title="Record payment" sub={booking.eventName ?? booking.bookingNumber}
      footer={
        <>
          <button type="button" onClick={onClose} className="h-11 px-5 rounded-full bg-[#F1EFF6] hover:bg-[#E4E0EC] text-sm font-semibold text-[#17151F]">Cancel</button>
          <button type="button" onClick={submit} disabled={loading} className="flex-1 h-11 rounded-full bg-[#1F8A5B] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wallet className="w-4 h-4" />}Record payment
          </button>
        </>
      }>
      {due > 0 && (
        <div className={cn("mb-4 flex items-center justify-between gap-3 rounded-[16px] px-4 py-3", early ? "bg-[#F1EFF6]" : "bg-[#FDECEF]")}>
          <span className={cn("text-[13px] font-semibold", early ? "text-[#4A4658]" : "text-[#9C2340]")}>{early ? "Not booked yet. A payment confirms the program." : "Still to pay"}</span>
          <span className={cn("text-[17px] font-extrabold tabular-nums", early ? "text-[#17151F]" : "text-[#C2304F]")}>{formatCurrency(due, bk.currency)}</span>
        </div>
      )}
      {error && <p role="alert" className="mb-4 text-[13px] font-semibold text-[#C2304F] bg-[#FDECEF] px-3.5 py-2.5 rounded-[12px]">{error}</p>}

      <FormGroup>
        <Field label="Amount" required name="amount">{id => (<>
          <div className="relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6B6680] text-[15px] font-semibold">{sym}</span>
            <input id={id} type="number" inputMode="decimal" min="0" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0" autoFocus
              className={cn(inputCls, "pl-8 text-[17px] font-bold tabular-nums")} style={{ paddingLeft: currencyPad(bk.currency) }} />
          </div>
          {parseFloat(amount) > Math.max(0, due) && (
            <p className="mt-1.5 text-[12.5px] font-semibold text-[#9A5B00]">
              {due > 0 ? `${formatCurrency(parseFloat(amount) - due, bk.currency)} more than still to pay` : "This program is already fully paid"}
            </p>
          )}
        </>)}</Field>
        <div className="grid grid-cols-2">
          <Field label="Method">{id => (
            <select id={id} value={method} onChange={e => setMethod(e.target.value)} className={inputCls}>
              {PAYMENT_METHODS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          )}</Field>
          <Field label="Date" className="pl-0">{id => <input id={id} type="date" value={date} max={localDateStr()} onChange={e => setDate(e.target.value)} className={inputCls} />}</Field>
        </div>
        <div className="px-4 py-3.5"><AccountPicker value={walletId} onChange={setWalletId} method={method} /></div>
        <ReceiverPicker value={receivedBy} onChange={setReceivedBy} />
      </FormGroup>

      <FormGroup>
        <Field label="Reference / transaction ID">{id => <input id={id} value={ref} onChange={e => setRef(e.target.value)} placeholder="Optional" className={inputCls} />}</Field>
        <Field label="Note">{id => <input id={id} value={note} onChange={e => setNote(e.target.value)} placeholder="Optional" className={inputCls} />}</Field>
      </FormGroup>
    </FormDrawer>
  );
}
