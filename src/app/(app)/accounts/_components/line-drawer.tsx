"use client";

/** One line of the money book: everything about it, who added it, every change, and Edit / Delete. */
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Loader2, Pencil, Trash2 } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { fmtDate } from "@/lib/format";
import { askConfirm, notify } from "@/components/feedback";
import { FormDrawer, FormGroup } from "@/components/ui/form-kit";
import { SOURCE, dayName, iconOf, isTransfer, label, money, signed, type Line } from "./shared";

interface Change { at: string | null; by: string | null; fields: { field: string; from: string | number | null; to: string | number | null }[] }
interface Detail { id: string; createdAt: string; createdBy: string | null; changes: Change[] }

const FIELD: Record<string, string> = { amount: "Amount", date: "Date", walletId: "Account", description: "What for", category: "Category", bookingId: "Program" };
const show = (f: string, v: string | number | null) =>
  v === null || v === "" ? "none" : f === "amount" ? money(Number(v)) : f === "date" ? fmtDate(`${v}T00:00:00`) : f === "category" ? label(String(v)) : String(v);
const when = (d?: string | null) => d ? `${fmtDate(d)}, ${new Date(d).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}` : "";

/** Lines made by another screen are changed there, so both always agree. */
function changedIn(l: Line): { text: string; href?: string; go?: string } | null {
  if (l.editable) return null;
  if (isTransfer(l) || l.transferId) return { text: "Both sides of a transfer (and its charge) belong together. To change it, delete it and move the money again." };
  const prog = l.bookingId && !l.programDeleted ? `/programs/${l.bookingId}?tab=money` : undefined;
  switch (l.sourceType) {
    case "client_payment": return { text: "This is a client's payment. Change or delete it where it was taken, and it changes here too.", href: prog ?? "/payments", go: prog ? "Open the program's money" : "Open Payments" };
    case "refund": return { text: "This was given back to a client. Remove it on the program, and it goes from here too.", href: prog, go: "Open the program's money" };
    case "team_payment": return { text: "This is a team member's pay. Change it where it was paid, and it changes here too.", href: prog ? prog.replace("tab=money", "tab=team") : "/team-pay?tab=paid", go: prog ? "Open the program's team" : "Open Team pay" };
    case "salary": return { text: "This is a salary. Change it in Team pay, and it changes here too.", href: "/team-pay?tab=salary", go: "Open Team pay" };
    case "referral_payment": return { text: "This was paid to a referrer. Change it in Referrals, and it changes here too.", href: "/referrals", go: "Open Referrals" };
    default: return null;
  }
}

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 px-4 py-3">
      <dt className="text-[13px] text-[#6B6680] flex-shrink-0">{k}</dt>
      <dd className="text-[14.5px] font-semibold text-[#17151F] text-right min-w-0 break-words">{children}</dd>
    </div>
  );
}

export function LineDrawer({ line: l, onClose, onEdit, onDeleted }: { line: Line; onClose: () => void; onEdit: () => void; onDeleted: () => void }) {
  const [d, setD] = useState<Detail | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let on = true;
    apiFetch(`${API}/accounts/transactions/${l.id}`).then(r => (r.ok ? r.json() : Promise.reject())).then(x => { if (on) setD(x); }).catch(() => { if (on) setFailed(true); });
    return () => { on = false; };
  }, [l.id]);
  useEffect(() => {
    // A confirm box on top of this drawer closes first.
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onClose(); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [onClose, busy]);

  const elsewhere = changedIn(l);
  const canDelete = l.editable || !!l.transferId;
  const moved = isTransfer(l);

  async function remove() {
    setBusy(true);
    const yes = await askConfirm({
      title: l.transferId ? "Delete this transfer?" : "Delete this entry?",
      message: l.transferId ? "Both sides of the transfer, and its charge, will be removed. The balances go back to what they were." : `${l.description} · ${money(l.amount)}. ${l.account.name}'s balance ${l.direction === "in" ? "goes down" : "goes up"} by this amount.`,
      danger: true, confirmLabel: "Delete",
    });
    if (!yes) { setBusy(false); return; }
    const r = await apiFetch(`${API}/accounts/transactions/${l.id}`, { method: "DELETE" }).catch(() => null);
    setBusy(false);
    if (!r?.ok) { const b = await r?.json().catch(() => ({})); notify(b?.message || "Could not delete. Try again.", { error: true }); return; }
    notify("Deleted"); onDeleted();
  }

  return (
    <FormDrawer open onClose={onClose} icon={iconOf(l.sourceType, l.category, l.direction)} color={moved ? "violet" : l.direction === "in" ? "green" : "red"}
      title={moved ? "Transfer" : l.direction === "in" ? "Money in" : "Money out"} sub={moved ? "Between your own accounts" : SOURCE[l.sourceType ?? ""] ?? "Entry"}
      footer={canDelete ? (
        <>
          <button type="button" onClick={remove} disabled={busy} className={cn("sp-press h-12 rounded-full bg-[#FDECEF] text-[#C2304F] text-[15px] font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60", l.editable ? "px-6" : "flex-1")}>
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}Delete
          </button>
          {l.editable && <button type="button" onClick={onEdit} className="sp-press flex-1 h-12 rounded-full bg-[#7D5CEF] hover:bg-[#6C4BE0] text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2"><Pencil className="w-4 h-4" />Edit</button>}
        </>
      ) : <button type="button" onClick={onClose} className="sp-press flex-1 h-12 rounded-full bg-[#EEEBF4] text-[#17151F] text-[15px] font-semibold">Close</button>}>
      <div className="px-1 pb-5">
        <p className={cn("text-[34px] font-extrabold tracking-[-0.02em] tabular-nums leading-none", moved ? "text-[#17151F]" : l.direction === "in" ? "text-[#1F8A5B]" : "text-[#C2304F]")}>
          {moved ? money(l.amount) : signed(l.direction, l.amount)}
        </p>
        <p className="mt-2 text-[15px] text-[#17151F] break-words">{l.description}</p>
      </div>
      <FormGroup>
        <dl className="divide-y divide-[#EEEBF4]">
          <Row k="Date">{["Today", "Yesterday"].includes(dayName(l.day)) ? `${dayName(l.day)}, ` : ""}{fmtDate(`${l.day}T00:00:00`)}</Row>
          {moved && l.transfer?.from && l.transfer.to
            ? <Row k="From → to"><span className="inline-flex items-center gap-1.5 flex-wrap justify-end">{l.transfer.from}<ArrowRight className="w-3.5 h-3.5 text-[#6B6680]" aria-label="to" />{l.transfer.to}</span></Row>
            : <Row k={l.direction === "in" ? "Went into" : "Came from"}>{l.account.name}</Row>}
          {l.balanceAfter !== null && <Row k={`${l.account.name} after this`}>{money(l.balanceAfter)}</Row>}
          {l.category && (l.sourceType === "expense" || l.sourceType === "other_income") && <Row k="Category">{label(l.category)}</Row>}
          {l.bookingId && <Row k="Program">{l.programDeleted || !l.program ? <span className="font-normal text-[#6B6680]">Deleted program</span>
            : <Link href={`/programs/${l.bookingId}?tab=money`} className="text-[#5B3FD0] hover:underline">{l.program.name || l.program.number}</Link>}</Row>}
          {(d?.createdBy ?? l.createdBy) && <Row k="Added by">{d?.createdBy ?? l.createdBy}{d && <span className="block text-xs font-normal text-[#6B6680]">{when(d.createdAt)}</span>}</Row>}
        </dl>
      </FormGroup>
      {elsewhere && (
        <div className="mb-5 px-1">
          <p className="text-[13px] text-[#6B6680] leading-relaxed">{elsewhere.text}</p>
          {elsewhere.href && <Link href={elsewhere.href} className="mt-1.5 min-h-[40px] inline-flex items-center gap-1 text-[14px] font-semibold text-[#5B3FD0] hover:underline">{elsewhere.go}<ArrowRight className="w-4 h-4" /></Link>}
        </div>
      )}
      {d && d.changes.length > 0 && (
        <FormGroup title="Changes">
          {d.changes.map((c, i) => (
            <div key={i} className="px-4 py-3">
              <p className="text-xs text-[#6B6680]">{[c.by, when(c.at)].filter(Boolean).join(" · ")}</p>
              {c.fields.map(f => (
                <p key={f.field} className="mt-1 text-[14px] text-[#17151F] break-words">
                  {FIELD[f.field] ?? f.field}: <span className="text-[#6B6680] line-through">{show(f.field, f.from)}</span> <span aria-hidden>→</span><span className="sr-only">changed to</span> <b className="font-semibold">{show(f.field, f.to)}</b>
                </p>
              ))}
            </div>
          ))}
        </FormGroup>
      )}
      {failed && l.edited && <p className="px-1 text-[13px] text-[#6B6680]">The history could not be loaded. Close this and open it again.</p>}
    </FormDrawer>
  );
}
