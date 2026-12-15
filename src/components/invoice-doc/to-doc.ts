/**
 * An invoice / quotation as the API sends it (GET /public/invoices/:token) → the document the
 * client sees. Shared by the client's page (/inv/…) and the studio's in-app viewer, so both show the same.
 */
import { sideLabel } from "@/lib/coverage-side";
import type { DocData } from "./invoice-document";

/* eslint-disable @typescript-eslint/no-explicit-any */
export function invoiceToDoc(d: any): DocData {
  const c = d.company ?? {};
  const days = Array.isArray(d.booking?.eventDays) ? d.booking.eventDays : [];
  const name = `${d.client?.firstName ?? ""} ${d.client?.lastName ?? ""}`.trim();
  return {
    kind: d.docType === "quotation" ? "quotation" : "invoice",
    number: d.invoiceNumber, issueDate: d.issueDate, dueDate: d.dueDate, state: d.state,
    currency: d.currency ?? c.currency ?? "BDT",
    studio: c,
    client: { name: name || "Client", phone: d.client?.phone, email: d.client?.email },
    programName: d.booking?.eventName ?? null,
    programRef: d.booking?.bookingNumber ?? null,
    coverage: sideLabel(d.booking?.coverageSide) || null,
    eventDays: [...days].filter((x: any) => x?.date || x?.location)
      .sort((a: any, b: any) => String(a.date ?? "").localeCompare(String(b.date ?? "")))
      .map((x: any, i: number) => ({ label: x.eventType || x.label || `Day ${i + 1}`, date: x.date, place: x.location })),
    items: (d.items ?? []).map((i: any) => ({ name: i.name, description: i.description, qty: Number(i.quantity), rate: Number(i.unitPrice), total: Number(i.total) })),
    subtotal: Number(d.subtotal), discount: Number(d.discountAmount ?? 0),
    taxLabel: d.taxLabel, taxPercent: Number(d.taxPercent ?? 0), taxAmount: Number(d.taxAmount ?? 0),
    total: Number(d.grandTotal), paid: Number(d.paidAmount ?? 0), due: d.state === "cancelled" ? 0 : Number(d.balanceDue ?? 0), // a cancelled invoice asks for nothing
    // Money given back shows as its own line, so payments − refunds = Paid (audit 15-DEC-2026).
    payments: [
      ...(d.payments ?? []).map((p: any) => ({ date: p.paymentDate, amount: Number(p.amount), method: p.paymentMethod, receiptNumber: p.receiptNumber })),
      ...(d.refunds ?? []).map((r: any) => ({ date: r.refundDate, amount: -Number(r.amount), method: "refund", receiptNumber: null })),
    ].sort((a, b) => String(a.date ?? "").localeCompare(String(b.date ?? ""))),
    terms: d.termsConditions, note: d.notes,
  };
}

/** A money receipt (GET /public/receipts/:token) → the document. */
export function receiptToDoc(r: any): DocData {
  const name = `${r.client?.firstName ?? ""} ${r.client?.lastName ?? ""}`.trim();
  return {
    kind: "receipt", number: r.receiptNumber ?? "—", issueDate: r.paymentDate,
    currency: r.currency ?? "BDT", studio: r.company ?? { name: "" },
    client: { name: name || "Client", phone: r.client?.phone, email: r.client?.email },
    programName: r.program?.name ?? null, programRef: r.program?.number ?? r.invoice?.number ?? null,
    items: [], subtotal: r.total, discount: 0, taxAmount: 0, total: r.total, paid: r.paidSoFar, due: r.dueAfter,
    receipt: {
      amount: r.amount, method: r.paymentMethod, trxId: r.transactionId, account: r.account,
      paidSoFar: r.paidSoFar, dueAfter: r.dueAfter,
      forText: r.program ? `${r.program.name ?? "Program"} (${r.program.number})` : r.invoice ? `Invoice ${r.invoice.number}` : null,
    },
  };
}

