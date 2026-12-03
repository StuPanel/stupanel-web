"use client";

/** Studio side: what a team member set for themselves — rate change requests, days off, how they get paid. */
import { useState } from "react";
import { BadgeDollarSign, CalendarOff, Check, Loader2, Wallet, X } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { fmtDate, formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import { askConfirm, notify } from "@/components/feedback";
import { inputCls } from "@/components/ui/form-kit";
import { Chip, List, Row, Section, card } from "@/components/ui/profile-page";
import { dayRange, payoutLabel, todayStr, type MemberPrefs, type RateRequest } from "@/lib/member-prefs";
import { AskRows } from "./rate-asks";

/**
 * A waiting request. With prices picked by the member: Accept puts them on the rate card (the API does it),
 * Not now leaves the card as it is. A request that is only a note: the studio edits the prices, then presses Done.
 */
export function RateRequestCard({ memberId, name, req, workTypes, onAnswered, onPrices, onApplied }: {
  memberId: string; name: string; req: RateRequest; workTypes?: Record<string, string>; onAnswered: (p: MemberPrefs) => void; onPrices: () => void;
  /** The rate card changed (accepted): read the member again */
  onApplied?: () => void;
}) {
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState<"" | "done" | "dismissed">("");
  const items = req.items ?? [];
  const priced = items.length > 0;
  const more = items.reduce((s, a) => s + (a.from > 0 ? a.to - a.from : 0), 0);
  async function reply(status: "done" | "dismissed") {
    if (status === "done" && priced && !(await askConfirm({
      title: `Accept ${items.length === 1 ? "this price" : `these ${items.length} prices`}?`,
      message: `${name}'s rate card changes to the new price${items.length === 1 ? "" : "s"} now. Programs already priced keep their price.`,
      confirmLabel: "Accept and change",
    }))) return;
    setBusy(status);
    try {
      const r = await apiFetch(`${API}/team/${memberId}/rate-requests/${req.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status, answer: answer.trim() || undefined }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { notify(d?.message || "Couldn't save", { error: true }); return; }
      onAnswered(d);
      if (status === "done" && priced) {
        onApplied?.();
        notify(d?.skipped ? `Accepted. ${d.skipped} price${d.skipped > 1 ? "s were" : " was"} skipped: no longer on the rate card.` : `Accepted. ${name}'s prices are changed.`);
      } else notify(status === "done" ? `${name} will see it's done` : `${name} will see "Not accepted"`);
    } catch { notify("Couldn't save — check your internet", { error: true }); }
    finally { setBusy(""); }
  }
  return (
    <section aria-label="Rate change request" className={cn(card, "p-4 sm:p-5 ring-1 ring-[#E9D3F0]")}>
      <div className="flex items-start gap-3">
        <span className="w-10 h-10 rounded-full bg-[#F7E9F4] text-[#823072] flex items-center justify-center flex-shrink-0"><BadgeDollarSign className="w-5 h-5" /></span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-bold text-[#17151F]">{name} asked for {priced ? (items.length === 1 ? "a new price" : `${items.length} new prices`) : "a rate change"}</p>
          <p className="text-[12.5px] text-[#6B6680]">{fmtDate(req.createdAt)}{priced && more !== 0 ? ` · ${more > 0 ? "+" : "−"}${formatCurrency(Math.abs(more))} in all` : ""}</p>
        </div>
      </div>
      {priced && <div className="mt-4 rounded-[16px] bg-[#FAF9FC] px-3.5 py-3"><AskRows items={items} workTypes={workTypes} /></div>}
      {req.message && <p className="text-[14.5px] text-[#17151F] mt-3 whitespace-pre-wrap break-words"><span className="font-semibold text-[#4A4658]">{name}&apos;s note: </span>{req.message}</p>}
      <input value={answer} onChange={e => setAnswer(e.target.value)} maxLength={300} aria-label="Answer (optional)" placeholder={priced ? "Answer (optional), e.g. From next month" : "Answer (optional), e.g. Changed from next month"}
        className={cn(inputCls, "mt-4")} />
      <div className="grid grid-cols-2 sm:flex gap-2 mt-3">
        <button type="button" onClick={onPrices} className="col-span-2 sm:mr-auto h-11 px-4 rounded-full bg-[#F1EFF6] hover:bg-[#E9E6F0] text-[#17151F] text-[13.5px] font-semibold">{priced ? "Edit prices myself" : "Change prices"}</button>
        <button type="button" disabled={!!busy} onClick={() => reply("dismissed")} className="h-11 px-4 rounded-full bg-[#F1EFF6] hover:bg-[#E9E6F0] text-[#17151F] text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60">
          {busy === "dismissed" ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />}Not now
        </button>
        <button type="button" disabled={!!busy} onClick={() => reply("done")} className="h-11 px-5 rounded-full bg-[#1F8A5B] hover:bg-[#18724A] text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60">
          {busy === "done" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}{priced ? "Accept" : "Done"}
        </button>
      </div>
      <p className="text-[12.5px] text-[#6B6680] mt-2.5">
        {priced ? `Accept puts these prices on ${name}'s rate card for you. To give a different price, edit the prices yourself, then press Not now with a short answer.`
          : "Change the prices first if you agree, then press Done. Their prices don't change by themselves."}
      </p>
    </section>
  );
}

export function PastRateRequests({ list, workTypes }: { list: RateRequest[]; workTypes?: Record<string, string> }) {
  const past = [...list].filter(r => r.status !== "pending").reverse().slice(0, 5);
  if (!past.length) return null;
  return (
    <Section title="Earlier rate requests">
      <div className="space-y-2.5">
        {past.map(r => (
          <article key={r.id} className={cn(card, "px-4 py-3.5")}>
            <header className="flex items-center gap-2 flex-wrap">
              <Chip tone={r.status === "done" ? "green" : "grey"}>{r.status === "done" ? (r.items?.length ? "Accepted" : "Done") : "Not accepted"}</Chip>
              <span className="text-[12.5px] text-[#6B6680]">Asked {fmtDate(r.createdAt)}</span>
            </header>
            {r.items?.length ? <div className="mt-2.5"><AskRows items={r.items} workTypes={workTypes} done={r.status === "done"} /></div> : null}
            {r.message && <p className="mt-2 text-[13.5px] text-[#17151F] whitespace-pre-wrap break-words">{r.message}</p>}
            {r.answer && <p className="mt-1.5 text-[13px] text-[#6B6680]">Answer: {r.answer}</p>}
          </article>
        ))}
      </div>
    </Section>
  );
}

export function DaysOffList({ prefs, title = "Days they can't work" }: { prefs: MemberPrefs; title?: string }) {
  const today = todayStr();
  const list = prefs.daysOff.filter(d => d.to >= today);
  return (
    <Section title={title} action={<span className="text-[12.5px] text-[#6B6680]">Set by them</span>}>
      {list.length === 0 ? <div className={cn(card, "px-4 py-4 text-[13.5px] text-[#8A8599]")}>No days off coming up.</div> : (
        <List>{list.map(d => <Row key={d.id} icon={CalendarOff} color="red" title={dayRange(d)} sub={d.note || (d.from <= today ? "Off now" : "Off")} />)}</List>
      )}
    </Section>
  );
}

export function PayoutView({ prefs }: { prefs: MemberPrefs }) {
  const p = prefs.payout;
  return (
    <Section title="How they get paid" action={<span className="text-[12.5px] text-[#6B6680]">Set by them</span>}>
      {!p ? <div className={cn(card, "px-4 py-4 text-[13.5px] text-[#8A8599]")}>They haven&apos;t added payment details yet.</div> : (
        <List>
          <Row icon={Wallet} color="green" title={[payoutLabel(p.method), p.number].filter(Boolean).join(" · ")}
            sub={[p.accountName, p.method === "bank" ? [p.bankName, p.branch].filter(Boolean).join(", ") : "", p.note, p.updatedAt ? `Updated ${fmtDate(p.updatedAt)}` : ""].filter(Boolean).join(" · ") || "Paid by hand"} />
        </List>
      )}
    </Section>
  );
}

export const waitingRequest = (p?: MemberPrefs | null) => p?.rateRequests.find(r => r.status === "pending") ?? null;

