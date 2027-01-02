"use client";

/**
 * Every plan payment the studio ever sent, newest first, a part at a time. It goes on after the last one shown, so a
 * payment added meanwhile never repeats or skips a line. "Paid" is all of them together, as the server added it up.
 */
import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Clock, Loader2, XCircle } from "lucide-react";
import { NotFresh, NotLoaded, Waiting } from "@/components/ui/section-state";
import { API_URL as API } from "@/lib/api";
import { METHOD_LABEL, fmtDate, money, readRequest, type PayRequest } from "@/lib/billing";
import { askFor, isRec, useSection, type Read } from "@/lib/use-section";
import { cn } from "@/lib/utils";

type Part = { rows: PayRequest[]; total: number; next: string | null; paid: { currency: string; amount: number }[] };
const readPart: Read<Part> = v => (isRec(v) && Array.isArray(v.rows) && v.rows.every(r => readRequest(r)) && typeof v.total === "number" && (v.next === null || typeof v.next === "string")
  && Array.isArray(v.paid) && v.paid.every(p => isRec(p) && typeof p.currency === "string" && typeof p.amount === "number") ? v as unknown as Part : null);
const URL_ = `${API}/billing/history`;

/** `change` = what the list depends on; null while the plan's status is not known (the list is read all the same). */
export function Payments({ change }: { change: string | null }) {
  const [gen, setGen] = useState({ n: 0, change });
  if (change !== null && gen.change !== change) setGen({ n: gen.change === null ? gen.n : gen.n + 1, change });
  const first = useSection(URL_, readPart, gen.n);
  /** The parts after the first, and which first part they go on from. */
  const [more, setMore] = useState<{ of: Part; parts: Part[]; state: "idle" | "loading" | "error" } | null>(null);
  const asking = useRef<AbortController | null>(null);
  useEffect(() => () => asking.current?.abort(), []);
  const mine = more && more.of === first.data ? more : null, parts = first.data ? [first.data, ...(mine?.parts ?? [])] : [];
  const rows = [...new Map(parts.flatMap(p => p.rows).map(r => [r.id, r])).values()], next = parts.at(-1)?.next ?? null;

  function showMore() {
    const of = first.data;
    if (!of || !next || mine?.state === "loading") return;
    asking.current?.abort();
    const stop = new AbortController(), had = mine?.parts ?? [];
    asking.current = stop; setMore({ of, parts: had, state: "loading" });
    void askFor(`${URL_}?before=${encodeURIComponent(next)}`, readPart, stop).then(({ data }) => {
      if (asking.current !== stop) return;
      setMore({ of, parts: data ? [...had, data] : had, state: data ? "idle" : "error" });
    });
  }

  return (
    <section className="rounded-[20px] border border-[#E3DFEC] bg-white">
      <div className="px-5 py-4 border-b border-[#E3DFEC] flex items-center justify-between gap-3">
        <p className="font-semibold text-[#17151F]">Payments</p>
        {!!first.data?.paid.length && <p className="text-sm text-[#6B6680] tabular-nums">Paid {first.data.paid.map(p => money(p.amount, p.currency)).join(" + ")} in all</p>}
      </div>
      {first.data && first.state === "error" && <NotFresh className="m-4" what="Your payments could not be read again. What you see is from before." onRetry={first.retry} />}
      {!first.data ? (first.state === "error" ? <NotLoaded what="Your payments did not load. Nothing is lost." onRetry={first.retry} className="py-10" /> : <Waiting s={first} />)
      : rows.length === 0 ? <p className="px-5 py-8 text-sm text-[#6B6680] text-center">No payments yet. They show here as soon as you send one.</p> : (
        <ul className="divide-y divide-[#E3DFEC]">{rows.map(r => <Line key={r.id} r={r} />)}</ul>
      )}
      {next && (
        <div className="px-5 py-3 border-t border-[#E3DFEC] flex flex-wrap items-center gap-3 text-[13px] text-[#6B6680]">
          <span className="flex-1 tabular-nums" role={mine?.state === "error" ? "alert" : undefined}>{mine?.state === "error" ? "The older payments did not load." : `${rows.length} of ${Math.max(rows.length, first.data!.total)} payments`}</span>
          <button type="button" onClick={showMore} disabled={mine?.state === "loading"} className="h-10 px-4 rounded-full bg-[#F5F3FA] hover:bg-[#ECE8F5] text-[13px] font-semibold text-[#17151F] inline-flex items-center gap-2 disabled:opacity-60">
            {mine?.state === "loading" && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />}{mine?.state === "error" ? "Try again" : "Show older payments"}
          </button>
        </div>
      )}
      <p className="px-5 py-3 border-t border-[#E3DFEC] text-xs text-[#6B6680]">Payments are usually checked within a few hours. Questions? Open Support from the menu.</p>
    </section>
  );
}

function Line({ r }: { r: PayRequest }) {
  return (
    <li className="px-5 py-3 flex items-center gap-3 text-sm">
      {r.state === "approved" ? <CheckCircle2 className="w-4 h-4 text-[#1F8A5B] flex-shrink-0" />
        : r.state === "rejected" ? <XCircle className="w-4 h-4 text-[#C2304F] flex-shrink-0" />
        : <Clock className="w-4 h-4 text-[#7D5CEF] flex-shrink-0" />}
      <div className="flex-1 min-w-0">
        <p className="text-[#17151F] font-medium truncate">{r.planName} · {r.interval === "yearly" ? "Yearly" : "Monthly"} · {money(r.amount, r.currency)}</p>
        <p className="text-xs text-[#6B6680] truncate">
          {fmtDate(r.submittedAt)} · {METHOD_LABEL[r.method]} · {r.trxId}
          {r.state === "rejected" && r.rejectReason ? ` · Not accepted: ${r.rejectReason}` : ""}
          {r.credit ? ` · ${money(r.credit.amount, r.currency)} unused ${r.credit.from ?? "plan"} time taken off` : ""}
          {r.state === "approved" && r.periodEnd ? ` · paid until ${fmtDate(r.periodEnd)}` : ""}
          {r.state === "approved" && r.freeDays ? ` · ${r.freeDays} free trial day${r.freeDays === 1 ? "" : "s"} added` : ""}
          {r.state === "approved" && r.afterLaunch ? " · paid time starts after our launch" : ""}
        </p>
      </div>
      <span className={cn("text-xs font-semibold rounded-full px-2 py-0.5 flex-shrink-0",
        r.state === "approved" ? "bg-[#E6F4EC] text-[#1F8A5B]" : r.state === "rejected" ? "bg-[#FDECEF] text-[#C2304F]" : "bg-[#EEE8FD] text-[#5B3FD0]")}>
        {r.state === "approved" ? "Checked" : r.state === "rejected" ? "Not accepted" : "Being checked"}
      </span>
    </li>
  );
}
