"use client";

/**
 * New program for a client who already has an invoice without a program (Faisal 21-DEC-2026).
 * A studio takes an advance on a quick invoice, later makes the program and writes the advance again:
 * the client then owes twice. So the form shows those invoices and asks once whether one of them is
 * for this program. "Yes" makes it the program's invoice and its money the advance.
 */
import { Check, FileText, Receipt, Undo2 } from "lucide-react";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import { fmtDate } from "./constants";

export interface LooseInvoice {
  id: string;
  invoiceNumber: string;
  issueDate: string;
  currency?: string | null;
  grandTotal: number | string;
  paidAmount: number | string;
  balanceDue: number | string;
  title?: string | null;
  payments?: { receiptNumber?: string | null; amount: number | string; paymentDate: string }[];
}

const n = (v: number | string | null | undefined) => Number(v) || 0;
const receipts = (inv: LooseInvoice) => (inv.payments ?? []).map(p => p.receiptNumber).filter(Boolean).join(", ");

export function LooseInvoiceCard({ list, clientName, choice, onChoose }: {
  list: LooseInvoice[];
  clientName: string;
  /** undefined: not answered yet · null: none of them · id: this one is the program's */
  choice: string | null | undefined;
  onChoose: (id: string | null | undefined) => void;
}) {
  const picked = choice ? list.find(i => i.id === choice) : null;

  if (picked) {
    const paid = n(picked.paidAmount);
    return (
      <div className="mt-3 rounded-[16px] bg-[#E7F5EE] px-4 py-3.5 flex items-start gap-3 animate-in fade-in duration-200">
        <span className="w-8 h-8 rounded-full bg-[#1F8A5B] text-white flex items-center justify-center flex-shrink-0"><Check className="w-4 h-4" /></span>
        <div className="flex-1 min-w-0 text-[13.5px] text-[#14613F] leading-snug">
          <p className="font-bold">{picked.invoiceNumber} becomes this program&apos;s invoice</p>
          <p className="mt-0.5">
            {paid > 0
              ? <>Its {formatCurrency(paid, picked.currency ?? undefined)}{receipts(picked) ? ` (${receipts(picked)})` : ""} counts as the advance. Don&apos;t write it again below.</>
              : <>Its price and pay-by date will follow this program. The client&apos;s link keeps working.</>}
          </p>
        </div>
        <button type="button" onClick={() => onChoose(undefined)} className="h-8 px-3 rounded-full bg-white/80 hover:bg-white text-[12.5px] font-semibold text-[#14613F] inline-flex items-center gap-1 flex-shrink-0"><Undo2 className="w-3.5 h-3.5" />Change</button>
      </div>
    );
  }

  if (choice === null) {
    return (
      <div className="mt-3 rounded-[14px] bg-[#F5F3FA] px-3.5 py-2.5 flex items-center gap-2.5 text-[13px] text-[#4A4658] animate-in fade-in duration-200">
        <FileText className="w-4 h-4 text-[#8A8599] flex-shrink-0" />
        <span className="flex-1 min-w-0 truncate">Kept separate: {list.map(i => i.invoiceNumber).join(", ")}</span>
        <button type="button" onClick={() => onChoose(undefined)} className="text-[12.5px] font-semibold text-[#5B3FD0] hover:underline flex-shrink-0">Change</button>
      </div>
    );
  }

  return (
    <div data-field="loose-invoice" className="mt-3 rounded-[18px] bg-white ring-1 ring-[#F2C46B] shadow-[0_1px_2px_rgba(22,18,40,.05),0_10px_30px_-18px_rgba(154,91,0,.45)] overflow-hidden animate-in fade-in slide-in-from-top-1 duration-300">
      <div className="px-4 pt-3.5 pb-3 bg-[#FFF8EC] flex items-start gap-3">
        <span className="w-9 h-9 rounded-[12px] bg-[#FFE9C7] text-[#9A5B00] flex items-center justify-center flex-shrink-0"><Receipt className="w-[18px] h-[18px]" /></span>
        <div className="min-w-0">
          <p className="text-[14.5px] font-bold text-[#663C00] leading-snug">
            {clientName || "This client"} already has {list.length === 1 ? "an invoice" : `${list.length} invoices`} without a program
          </p>
          <p className="text-[12.5px] text-[#7A4800] mt-0.5">Is {list.length === 1 ? "it" : "one of them"} for this program? Then the money on it is not written twice.</p>
        </div>
      </div>
      <ul className="divide-y divide-[#F3EEE3]">
        {list.map(inv => {
          const paid = n(inv.paidAmount);
          return (
            <li key={inv.id} className="px-4 py-3 flex flex-wrap items-center gap-x-3 gap-y-2">
              <div className="flex-1 min-w-[180px]">
                <p className="text-[14px] font-semibold text-[#17151F]">
                  <span className="font-mono text-[13px]">{inv.invoiceNumber}</span>
                  <span className="text-[#8A8599] font-normal"> · {fmtDate(inv.issueDate)}</span>
                  {inv.title && <span className="text-[#6B6680] font-normal"> · {inv.title}</span>}
                </p>
                <p className="text-[12.5px] text-[#6B6680] tabular-nums mt-0.5">
                  {formatCurrency(n(inv.grandTotal), inv.currency ?? undefined)}
                  {paid > 0
                    ? <> · <span className="text-[#1F8A5B] font-semibold">{formatCurrency(paid, inv.currency ?? undefined)} received</span>{receipts(inv) ? ` (${receipts(inv)})` : ""}</>
                    : " · nothing received yet"}
                </p>
              </div>
              <button type="button" onClick={() => onChoose(inv.id)}
                className="h-9 px-3.5 rounded-full bg-[#17151F] hover:bg-[#2B2838] text-white text-[13px] font-semibold flex-shrink-0">Yes, use it for this program</button>
            </li>
          );
        })}
      </ul>
      <div className={cn("px-4 py-2.5 bg-[#FAF9FC] border-t border-[#F3EEE3] flex items-center justify-between gap-2")}>
        <span className="text-[12.5px] text-[#6B6680]">For something else (an album, prints…)?</span>
        <button type="button" onClick={() => onChoose(null)} className="h-8 px-3 rounded-full bg-white ring-1 ring-[#E4E0EC] hover:bg-[#F7F5FB] text-[12.5px] font-semibold text-[#4A4658] flex-shrink-0">No, keep {list.length === 1 ? "it" : "them"} separate</button>
      </div>
    </div>
  );
}
