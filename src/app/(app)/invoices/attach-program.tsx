"use client";

/**
 * "Add to a program" on an invoice made without a program (Faisal 21-DEC-2026).
 * A studio took an advance on a quick invoice, then made the program and wrote the advance again:
 * the client owed twice. Here the owner puts that invoice under the program, and says what the money
 * on it was: new money (moved to the program, same receipt, same account) or the same money written
 * twice (that receipt is removed). Every total shows before anything is saved.
 */
import { useEffect, useState } from "react";
import { ArrowRight, Calendar, Check, CopyX, FolderInput, Info, Loader2, MoveRight } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { fmtDate, formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import { FormDrawer } from "@/components/ui/form-kit";

type Program = { id: string; bookingNumber: string; eventName?: string | null; eventDate?: string | null; status: string; grandTotal: number | string; paidAmount: number | string; currency?: string | null };

const n = (v: unknown) => Number(v) || 0;
const OFF = ["cancelled", "refunded"];

export function AttachProgramForm({ inv, received, receipts, onDone, onClose }: {
  inv: { id: string; invoiceNumber: string; currency: string; client: { id: string; firstName: string; lastName?: string } };
  /** Money actually received on this invoice */
  received: number;
  /** Its receipt numbers, e.g. "RCT-1006" */
  receipts: string;
  onDone: (msg: string) => void;
  onClose: () => void;
}) {
  const [programs, setPrograms] = useState<Program[] | null>(null);
  const [pick, setPick] = useState<string>("");
  const [mode, setMode] = useState<"move" | "same" | "">("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const money = (v: number, c?: string | null) => formatCurrency(v, c ?? inv.currency);
  const who = [inv.client.firstName, inv.client.lastName].filter(Boolean).join(" ");

  useEffect(() => {
    let on = true;
    apiFetch(`${API}/clients/${inv.client.id}`).then(r => (r.ok ? r.json() : null)).then(d => {
      if (!on) return;
      const list: Program[] = (d?.bookings ?? []).filter((b: Program) => !OFF.includes(b.status));
      setPrograms(list);
      if (list.length === 1) setPick(list[0].id);
    }).catch(() => on && setPrograms([]));
    return () => { on = false; };
  }, [inv.client.id]);

  const prog = programs?.find(p => p.id === pick) ?? null;
  const due = prog ? Math.max(0, n(prog.grandTotal) - n(prog.paidAmount)) : 0;
  const tooMuch = !!prog && received > due + 0.009;
  const chosen = received > 0 ? mode : "move";
  const after = prog && chosen ? (chosen === "move" ? n(prog.paidAmount) + received : n(prog.paidAmount)) : null;

  async function save() {
    if (!prog) { setError("Choose the program."); return; }
    if (!chosen) { setError(`Say what the ${money(received)} on ${inv.invoiceNumber} is.`); return; }
    if (chosen === "move" && tooMuch) { setError(`${prog.bookingNumber} has only ${money(due, prog.currency)} left to pay. If it is the same money, choose that.`); return; }
    setSaving(true); setError("");
    try {
      const r = await apiFetch(`${API}/studio-invoices/${inv.id}/attach`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId: prog.id, mode: chosen }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setError((Array.isArray(d.message) ? d.message[0] : d.message) || "Couldn't add it to the program."); return; }
      onDone(chosen === "same" ? `${inv.invoiceNumber} closed — the money stays on ${prog.bookingNumber} once` : `${inv.invoiceNumber} moved to ${prog.bookingNumber}`);
    } catch { setError("Something went wrong. Check your internet and try again."); }
    finally { setSaving(false); }
  }

  const option = (value: "move" | "same", icon: React.ReactNode, title: string, text: React.ReactNode, disabled?: boolean) => (
    <button type="button" role="radio" aria-checked={mode === value} disabled={disabled} onClick={() => setMode(value)}
      className={cn("w-full text-left rounded-[16px] px-4 py-3.5 flex items-start gap-3 ring-1 transition-colors",
        mode === value ? "bg-[#F6F3FE] ring-[#7D5CEF]" : "bg-white ring-[#E4E0EC] hover:bg-[#FAF9FC]",
        disabled && "opacity-50 cursor-not-allowed hover:bg-white")}>
      <span className={cn("w-9 h-9 rounded-[12px] flex items-center justify-center flex-shrink-0", mode === value ? "bg-[#7D5CEF] text-white" : "bg-[#F1EFF6] text-[#4A4658]")}>{icon}</span>
      <span className="min-w-0">
        <span className="block text-[14px] font-bold text-[#17151F]">{title}</span>
        <span className="block text-[12.5px] text-[#6B6680] mt-0.5 leading-snug">{text}</span>
      </span>
    </button>
  );

  return (
    <FormDrawer open onClose={onClose} onTop icon={FolderInput} color="violet" title="Add to a program" sub={`${inv.invoiceNumber} · ${who}`}
      footer={
        <>
          <button type="button" onClick={onClose} className="h-11 px-5 rounded-full bg-[#F1EFF6] hover:bg-[#E4E0EC] text-sm font-semibold text-[#17151F]">Cancel</button>
          <button type="button" onClick={save} disabled={saving || !prog || !chosen || (chosen === "move" && tooMuch)}
            className="flex-1 h-11 rounded-full bg-[#17151F] hover:bg-[#2B2838] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-40">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}{chosen === "same" ? "Close this invoice" : "Add to the program"}
          </button>
        </>
      }>
      {error && <p role="alert" className="mb-4 text-[13px] font-semibold text-[#C2304F] bg-[#FDECEF] px-3.5 py-2.5 rounded-[12px]">{error}</p>}

      {/* 1 · Which program */}
      <h3 className="px-1 mb-2 text-[13px] font-bold text-[#4A4658]">Which program is it for?</h3>
      {programs === null ? (
        <div className="h-20 flex items-center justify-center"><Loader2 className="w-5 h-5 animate-spin text-[#8A8599]" /></div>
      ) : programs.length === 0 ? (
        <p className="rounded-[16px] bg-white px-4 py-4 text-[13.5px] text-[#6B6680]">{who || "This client"} has no program yet. Make the program and pick this invoice there — its money then counts as the advance.</p>
      ) : (
        <div role="radiogroup" aria-label="Program" className="space-y-2">
          {programs.map(p => {
            const on = p.id === pick;
            const pDue = Math.max(0, n(p.grandTotal) - n(p.paidAmount));
            return (
              <button key={p.id} type="button" role="radio" aria-checked={on} onClick={() => setPick(p.id)}
                className={cn("w-full text-left rounded-[16px] px-4 py-3 flex items-center gap-3 ring-1 transition-colors", on ? "bg-[#F6F3FE] ring-[#7D5CEF]" : "bg-white ring-[#E4E0EC] hover:bg-[#FAF9FC]")}>
                <span className={cn("w-5 h-5 rounded-full ring-2 flex items-center justify-center flex-shrink-0", on ? "ring-[#7D5CEF] bg-[#7D5CEF]" : "ring-[#CCC7D8]")}>{on && <Check className="w-3 h-3 text-white" />}</span>
                <span className="flex-1 min-w-0">
                  <span className="block text-[14px] font-semibold text-[#17151F] truncate">{p.eventName || "Program"} <span className="font-mono text-[12px] text-[#8A8599] font-normal">{p.bookingNumber}</span></span>
                  <span className="block text-[12.5px] text-[#6B6680] tabular-nums">
                    {p.eventDate && <><Calendar className="inline w-3 h-3 -mt-0.5 mr-1" />{fmtDate(p.eventDate)} · </>}
                    {money(n(p.grandTotal), p.currency)} · paid {money(n(p.paidAmount), p.currency)} · <span className={pDue > 0 ? "text-[#C2304F]" : "text-[#1F8A5B]"}>due {money(pDue, p.currency)}</span>
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* 2 · What the money on this invoice was */}
      {prog && received > 0 && (
        <div className="mt-5 animate-in fade-in duration-200">
          <h3 className="px-1 mb-2 text-[13px] font-bold text-[#4A4658]">The {money(received)} on {inv.invoiceNumber}{receipts ? ` (${receipts})` : ""} is…</h3>
          <div role="radiogroup" aria-label="What the money is" className="space-y-2">
            {option("move", <MoveRight className="w-[18px] h-[18px]" />, "New money for this program",
              tooMuch
                ? <>Can&apos;t: {prog.bookingNumber} has only {money(due, prog.currency)} left to pay.</>
                : <>It moves to {prog.bookingNumber} with the same receipt and account. Paid becomes {money(n(prog.paidAmount) + received, prog.currency)}.</>,
              tooMuch)}
            {option("same", <CopyX className="w-[18px] h-[18px]" />, "The same money, written twice",
              <>{prog.bookingNumber} already has {money(n(prog.paidAmount), prog.currency)} paid. {receipts || "This receipt"} is removed from Payments and from the account; the program stays as it is.</>)}
          </div>
        </div>
      )}

      {/* 3 · What changes */}
      {prog && chosen && after !== null && (
        <div className="mt-5 rounded-[16px] bg-white px-4 py-3.5 animate-in fade-in duration-200">
          <p className="text-[12.5px] font-bold text-[#6B6680] mb-2 flex items-center gap-1.5"><Info className="w-3.5 h-3.5" />After this</p>
          <div className="space-y-1.5 text-[13.5px] text-[#33303F]">
            <p className="flex items-start gap-2"><span className="font-mono text-[12.5px] whitespace-nowrap flex-shrink-0 mt-px">{inv.invoiceNumber}</span><ArrowRight className="w-3.5 h-3.5 text-[#8A8599] flex-shrink-0 mt-0.5" /><span>Cancelled, with the note &quot;{chosen === "move" ? `Moved to ${prog.bookingNumber}` : `same money is on ${prog.bookingNumber}`}&quot;. Nothing is owed on it.</span></p>
            <p className="flex items-center gap-2 tabular-nums"><span className="font-mono text-[12.5px] whitespace-nowrap flex-shrink-0">{prog.bookingNumber}</span><ArrowRight className="w-3.5 h-3.5 text-[#8A8599]" />paid {money(after, prog.currency)} · due <b className={n(prog.grandTotal) - after > 0 ? "text-[#C2304F]" : "text-[#1F8A5B]"}>{money(Math.max(0, n(prog.grandTotal) - after), prog.currency)}</b></p>
          </div>
        </div>
      )}
    </FormDrawer>
  );
}
