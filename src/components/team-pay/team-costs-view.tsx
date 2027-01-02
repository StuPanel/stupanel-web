"use client";

/** Studio: every cost the team claimed, across programs. Waiting ones first. */
import { useState } from "react";
import { ReceiptText } from "lucide-react";
import { API_URL as API } from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import { Chips, EmptyState, RowsSkeleton } from "@/components/ui/apple";
import { CouldNotLoad } from "@/components/ui/could-not-load";
import { NotFresh } from "@/components/ui/section-state";
import { ClaimCard, MoreClaims, claimsOf } from "@/components/team-costs";
import { useGrown } from "@/lib/use-grown";

type Show = "pending" | "approved" | "rejected" | "all";
const FILTERS: { value: Show; label: string }[] = [{ value: "pending", label: "To check" }, { value: "approved", label: "Approved" }, { value: "rejected", label: "Declined" }, { value: "all", label: "All" }];

/** Team pay → Team costs: every cost the team claimed, across programs. Waiting ones first. */
export function TeamCostsView() {
  const [status, setStatus] = useState<Show>("pending");
  const list = useGrown(`${API}/expense-claims${status === "all" ? "" : `?status=${status}`}`, claimsOf, 100);
  const rows = list.rows ?? [], t = list.extra;
  const sum = !t ? 0 : status === "all" ? t.pending.sum + t.approved.sum + t.rejected.sum : t[status].sum;

  return (
    <div>
      <p className="px-1 mb-3 text-[13px] text-[#6B6680]">Money your team paid for programs. Approve a cost to add it to their bill.</p>
      <Chips label="Show" value={status} onChange={setStatus} options={FILTERS.map(f => ({ ...f, count: f.value === status && list.state === "ready" ? list.total : undefined }))} />
      {list.failed && <NotFresh className="mb-4" what="Could not read these costs again, so they may have changed. Try again before you answer one." onRetry={() => void list.load()} busy={list.busy} action="Try again" />}
      {list.state === "error" ? <CouldNotLoad what="your team’s costs" onRetry={() => void list.load()} />
        : list.state === "loading" ? <RowsSkeleton n={3} /> : rows.length === 0 ? (
        <EmptyState icon={ReceiptText} title={status === "pending" ? "Nothing to check" : "No costs here"} text="Team members add costs from their panel, on the program they worked." />
      ) : (
        <>
          {list.total > 1 && <p className="px-1 mb-3 text-[13px] text-[#6B6680]">{list.total} costs · {formatCurrency(sum)}</p>}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-start [&>*]:min-w-0">
            {rows.map(c => <ClaimCard key={c.id} c={c} showProgram old={list.old} onDone={() => void list.load({ old: true })} />)}
          </div>
          <MoreClaims list={list} />
        </>
      )}
    </div>
  );
}
