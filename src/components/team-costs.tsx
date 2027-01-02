"use client";

/**
 * Studio side of expense claims: costs a team member paid from their own pocket for a program.
 * Approve (the amount can change, with a reason) → it is added to that member's bill on the program:
 * they are owed it, and the program's profit goes down. Decline needs a reason. Undo takes it back.
 */
import { useState } from "react";
import Link from "next/link";
import { Bus, Check, ChevronRight, FileImage, Loader2, Package, Printer, ReceiptText, RotateCcw, Utensils, X } from "lucide-react";
import { API_URL as API } from "@/lib/api";
import { useAuth } from "@/context/auth-context";
import { saidNo } from "@/lib/open-send";
import { sendJson } from "@/lib/saver";
import { mayPay } from "@/lib/team-money";
import { useGrown, type Piece } from "@/lib/use-grown";
import { isRec, nums, type Read } from "@/lib/use-section";
import { costsChanged, useWaitingCosts } from "@/lib/waiting-costs";
import { NotFresh, NotLoaded } from "@/components/ui/section-state";
import { fmtDate, formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import { askConfirm, notify } from "@/components/feedback";
import { Avatar } from "@/components/ui/profile-kit";
import { Chip, Empty, Section, card, linkBtn } from "@/components/ui/profile-page";
import { inputCls } from "@/components/ui/form-kit";

export type Claim = {
  id: string; bookingId: string; userId: string; category: string; amount: number; approvedAmount: number | null;
  spentOn: string | null; note: string | null; receiptUrl: string | null; status: "pending" | "approved" | "rejected";
  reviewNote: string | null; reviewedAt: string | null; createdAt: string;
  memberName?: string; memberAvatar?: string | null;
  program?: { id: string; bookingNumber: string; eventName: string | null; status: string };
};

export const CLAIM_CATS: { v: string; l: string; icon: React.ElementType }[] = [
  { v: "transport", l: "Transport", icon: Bus },
  { v: "food", l: "Food", icon: Utensils },
  { v: "rental", l: "Rented gear", icon: Package },
  { v: "printing", l: "Printing", icon: Printer },
  { v: "other", l: "Other", icon: ReceiptText },
];
export const catLabel = (v: string) => CLAIM_CATS.find(c => c.v === v)?.l ?? "Cost";
export const catIcon = (v: string) => CLAIM_CATS.find(c => c.v === v)?.icon ?? ReceiptText;
/** The icon of a cost's kind. */
export function CatIcon({ v, className }: { v: string; className?: string }) {
  const I = CLAIM_CATS.find(c => c.v === v)?.icon ?? ReceiptText;
  return <I className={className} />;
}
export const CLAIM_STATUS: Record<Claim["status"], { label: string; tone: "amber" | "green" | "red" }> = {
  pending: { label: "Waiting", tone: "amber" }, approved: { label: "Approved", tone: "green" }, rejected: { label: "Declined", tone: "red" },
};
const money = (n: string) => Number(n.replace(/,/g, ""));

type Sum = { count: number; sum: number };
/** Counts and sums of all costs of a list, also of those that are not on the screen. */
export type ClaimTotals = Record<Claim["status"], Sum>;
export const claimsOf: Read<Piece<Claim, ClaimTotals>> = v => (
  isRec(v) && typeof v.total === "number" && typeof v.mark === "string" && isRec(v.totals) && [v.totals.pending, v.totals.approved, v.totals.rejected].every(x => nums(x, ["count", "sum"]))
  && Array.isArray(v.rows) && v.rows.every(c => nums(c, ["amount"]) && typeof c.id === "string" && typeof c.status === "string" && c.status in CLAIM_STATUS)
    ? { rows: v.rows as unknown as Claim[], total: v.total, mark: v.mark, extra: v.totals as unknown as ClaimTotals } : null);

/** "Show more" under a list of costs. */
export function MoreClaims({ list }: { list: { more: "no" | "can" | "loading" | "error"; left: number; showMore: () => void } }) {
  if (list.more === "no") return null;
  return (
    <div className="flex flex-col items-center gap-2 mt-4">
      {list.more === "error" && <p role="alert" className="text-[13px] text-[#A82743]">The next costs did not load.</p>}
      <button type="button" onClick={list.showMore} disabled={list.more === "loading"} className="h-11 px-5 rounded-full bg-white text-[13px] font-semibold text-[#17151F] inline-flex items-center gap-2 shadow-[0_1px_2px_rgba(22,18,40,.06)]">
        {list.more === "loading" && <Loader2 className="w-4 h-4 animate-spin" />}{list.more === "error" ? "Try again" : "Show more"} ({list.left} left)
      </button>
    </div>
  );
}

/** One cost, with Approve / Decline for a waiting one and Undo for an approved one. */
export function ClaimCard({ c, showProgram, onDone, old }: { c: Claim; showProgram?: boolean; /** Answered, or perhaps answered: read the list again */ onDone: () => void; /** The list may have changed since: nothing is answered from it */ old?: boolean }) {
  const [mode, setMode] = useState<"" | "decline" | "change">("");
  const [amount, setAmount] = useState(String(c.amount));
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");
  /** The amount the member asked when the studio opened "Change amount": another one since has to be looked at again. */
  const [asked, setAsked] = useState(c.amount);
  const off = !!busy || !!old;
  const st = CLAIM_STATUS[c.status];
  const changed = mode === "change" && Math.abs(money(amount) - c.amount) > 0.009;

  async function act(path: "approve" | "reject" | "undo", body?: unknown) {
    if (off) return;
    setBusy(path);
    const r = await sendJson("POST", `/expense-claims/${c.id}/${path}`, body ?? {});
    setBusy("");
    if (r.status >= 200 && r.status < 300) {
      setMode(""); setNote("");
      notify(path === "approve" ? `Added to ${c.memberName ? `${c.memberName}'s` : "their"} bill` : path === "reject" ? "Declined — they will see why" : "Taken back off the bill");
    } else notify(saidNo(r.status) ? r.message || "Couldn't save" : "No answer came. The costs are read again, so you can see if it was saved.", { error: true });
    // Done, changed by someone else, or not known: the list says how it is now.
    onDone(); costsChanged();
  }
  async function undo() {
    if (!(await askConfirm({ title: "Undo this approval?", message: `${formatCurrency(c.approvedAmount ?? c.amount)} comes off ${c.memberName ?? "the member"}'s bill and the cost waits again.`, confirmLabel: "Undo approval" }))) return;
    void act("undo");
  }

  return (
    <div className={cn(card, "p-4", c.status === "pending" && "ring-1 ring-[#F3D9A6]")}>
      <div className="flex items-start gap-3">
        <Avatar name={c.memberName ?? "?"} src={c.memberAvatar} size={38} />
        <div className="flex-1 min-w-0">
          <p className="text-[14.5px] font-semibold text-[#17151F] truncate">{c.memberName ?? "Team member"}</p>
          <p className="text-[12.5px] text-[#6B6680] truncate flex items-center gap-1">
            <CatIcon v={c.category} className="w-3.5 h-3.5 flex-shrink-0" />{catLabel(c.category)}{c.spentOn ? ` · ${fmtDate(c.spentOn)}` : ""}
            {showProgram && c.program ? <> · <Link href={`/programs/${c.program.id}?tab=money`} className="font-semibold text-[#5B3FD0] hover:underline truncate">{c.program.eventName || c.program.bookingNumber}</Link></> : null}
          </p>
        </div>
        <div className="text-right flex-shrink-0">
          <p className="text-[16px] font-extrabold text-[#17151F] tabular-nums">{formatCurrency(c.approvedAmount ?? c.amount)}</p>
          {c.approvedAmount != null && c.approvedAmount !== c.amount && <p className="text-[11.5px] text-[#8A8599] line-through tabular-nums">{formatCurrency(c.amount)}</p>}
          <Chip tone={st.tone}>{st.label}</Chip>
        </div>
      </div>
      {c.note && <p className="mt-2 text-[13.5px] text-[#33303F] whitespace-pre-wrap break-words">{c.note}</p>}
      {c.receiptUrl && (
        <a href={c.receiptUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-2 rounded-[12px] bg-[#F5F3FA] hover:bg-[#EEEBF4] p-1.5 pr-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={c.receiptUrl} alt="Receipt" className="w-12 h-12 rounded-[10px] object-cover" loading="lazy" />
          <span className="text-[12.5px] font-semibold text-[#5B3FD0] inline-flex items-center gap-1"><FileImage className="w-3.5 h-3.5" />Receipt</span>
        </a>
      )}
      {c.reviewNote && c.status !== "pending" && <p className="mt-2 text-[12.5px] text-[#6B6680]">Your answer: {c.reviewNote}</p>}

      {c.status === "pending" && (
        <div className="mt-3 space-y-2">
          {mode === "change" && (
            <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-2">
              <input inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} aria-label="Amount to approve" className={cn(inputCls, "tabular-nums")} />
              <input value={note} onChange={e => setNote(e.target.value)} maxLength={300} aria-label="Why the amount is different" placeholder="Why the amount is different" className={inputCls} />
            </div>
          )}
          {mode === "decline" && (
            <input value={note} onChange={e => setNote(e.target.value)} maxLength={300} aria-label="Why it is declined" placeholder="Why — the member will see this" className={inputCls} />
          )}
          <div className="grid grid-cols-2 sm:flex gap-2">
            {mode === "" && <>
              <button type="button" disabled={off} onClick={() => { setMode("change"); setAmount(String(c.amount)); setAsked(c.amount); }} className="disabled:opacity-60 col-span-2 sm:mr-auto h-10 px-4 rounded-full bg-[#EEE8FD] hover:bg-[#E2D9FC] text-[#5B3FD0] text-[13px] font-semibold">Change amount</button>
              <button type="button" disabled={off} onClick={() => setMode("decline")} className="disabled:opacity-60 h-10 px-4 rounded-full bg-[#F1EFF6] hover:bg-[#E9E6F0] text-[#17151F] text-[13px] font-semibold inline-flex items-center justify-center gap-1.5"><X className="w-4 h-4" />Decline</button>
              <button type="button" disabled={off} onClick={() => act("approve", { asked: c.amount })} className="h-10 px-4 rounded-full bg-[#1F8A5B] hover:bg-[#18724A] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60">
                {busy === "approve" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}Approve {formatCurrency(c.amount)}
              </button>
            </>}
            {mode === "change" && <>
              <button type="button" onClick={() => setMode("")} className="sm:mr-auto h-10 px-4 rounded-full bg-[#F1EFF6] text-[#17151F] text-[13px] font-semibold">Back</button>
              <button type="button" disabled={off || !(money(amount) > 0) || (changed && !note.trim())} onClick={() => act("approve", { asked, amount: money(amount), note: note.trim() || undefined })}
                className="h-10 px-4 rounded-full bg-[#1F8A5B] hover:bg-[#18724A] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50">
                {busy === "approve" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}Approve {money(amount) > 0 ? formatCurrency(money(amount)) : ""}
              </button>
            </>}
            {mode === "decline" && <>
              <button type="button" onClick={() => setMode("")} className="sm:mr-auto h-10 px-4 rounded-full bg-[#F1EFF6] text-[#17151F] text-[13px] font-semibold">Back</button>
              <button type="button" disabled={off || !note.trim()} onClick={() => act("reject", { note: note.trim() })}
                className="h-10 px-4 rounded-full bg-[#C2304F] hover:bg-[#A82843] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50">
                {busy === "reject" ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />}Decline
              </button>
            </>}
          </div>
          {mode === "" && <p className="text-[12px] text-[#6B6680]">Approve adds it to {c.memberName ? `${c.memberName.split(" ")[0]}'s` : "their"} bill on this program — it becomes due to them, and the program&apos;s profit goes down.</p>}
          {mode === "change" && asked !== c.amount && <p role="alert" className="text-[12px] text-[#7A4800]">They changed this cost to {formatCurrency(c.amount)} meanwhile. Press Back and look again.</p>}
          {changed && !note.trim() && <p className="text-[12px] text-[#7A4800]">Write why the amount is different — they will see it.</p>}
        </div>
      )}
      {c.status === "approved" && (
        <button type="button" disabled={off} onClick={undo} className="mt-2 text-[12.5px] font-semibold text-[#6B6680] hover:text-[#17151F] inline-flex items-center gap-1">
          {busy === "undo" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}Undo approval
        </button>
      )}
    </div>
  );
}

/** Program page: every cost the team claimed on this program. */
export function ProgramTeamCosts(p: { bookingId: string; onChanged: () => void }) {
  const { user } = useAuth();
  // A manager without this part is not told "no costs": it is just not theirs to see.
  return mayPay(user, "expense-claims") ? <CostsOfProgram key={p.bookingId} {...p} /> : null;
}
function CostsOfProgram({ bookingId, onChanged }: { bookingId: string; onChanged: () => void }) {
  const list = useGrown(`${API}/expense-claims?bookingId=${encodeURIComponent(bookingId)}`, claimsOf, 50);
  const rows = list.rows ?? [], waiting = list.extra?.pending.count ?? 0, approved = list.extra?.approved.sum ?? 0;
  return (
    <Section title={`Costs paid by the team${waiting ? ` · ${waiting} to check` : ""}`}
      action={approved > 0 ? <span className="text-[12.5px] text-[#6B6680]">Approved {formatCurrency(approved)}</span> : undefined}>
      {list.state === "error" ? <div className={card}><NotLoaded what="The costs of the team did not load." onRetry={() => void list.load()} /></div>
        : list.state === "loading" ? <div role="status" aria-label="Loading" className={cn(card, "py-8 flex justify-center")}><Loader2 className="w-5 h-5 animate-spin text-[#7D5CEF]" /></div>
        : (
          <>
            {list.failed && <NotFresh className="mb-3" what="Could not read these costs again, so they may have changed. Try again before you answer one." onRetry={() => void list.load()} busy={list.busy} action="Try again" />}
            {rows.length === 0 ? (
              <Empty icon={ReceiptText} title="No costs from the team" text="When someone pays transport or other costs for this program, they add it in their panel and it shows here to approve." />
            ) : (
              <div className="space-y-3">
                {rows.map(c => <ClaimCard key={c.id} c={c} old={list.old} onDone={() => { void list.load({ old: true }); onChanged(); }} />)}
              </div>
            )}
            <MoreClaims list={list} />
          </>
        )}
    </Section>
  );
}

/** "N costs to check" on the Team page. Nothing when there is surely none; a number that is not known is said. */
export function WaitingCostsLink() {
  const { user } = useAuth();
  const { n, failed, busy, retry } = useWaitingCosts(mayPay(user, "expense-claims"));
  if (failed && n === null) return <NotFresh className="mb-5" what="It is not known if costs from the team wait for you: the number did not load." onRetry={() => void retry()} busy={busy} action="Try again" />;
  if (!n) return null;
  return (
    <Link href="/team-pay?tab=costs" className="flex items-center gap-3 rounded-[16px] bg-[#FFF3E0] hover:bg-[#FCEBD0] px-4 py-3 mb-5 text-[#7A4800]">
      <ReceiptText className="w-5 h-5 flex-shrink-0" />
      <span className="flex-1 text-[14px]"><b>{n} cost{n === 1 ? "" : "s"}</b> from the team to check</span>
      <span className={cn(linkBtn, "!text-[#7A4800]")}>Check<ChevronRight className="w-3.5 h-3.5" /></span>
    </Link>
  );
}
