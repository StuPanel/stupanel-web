"use client";

/**
 * The prices a team member asked to change, shown the same way in the member panel and in the studio:
 * what it is, the price now, an arrow, the price asked, and how much more or less.
 */
import { ArrowRight } from "lucide-react";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { RateAsk } from "@/lib/member-prefs";
import { RENT_UNITS, TEAM_ROLES, unitLabel } from "./rate-card";

const roleName = (id: string) => TEAM_ROLES.find(r => r.id === id)?.label ?? id.replace(/_/g, " ").replace(/^./, c => c.toUpperCase());

/** "Photographer · Per shift · with own setup" / "Sony A7 IV · rent per shift" / "Monthly salary". */
export function askName(a: RateAsk, workTypes: Record<string, string> = {}): { title: string; sub: string } {
  if (a.kind === "monthly") return { title: "Monthly salary", sub: "Every month" };
  if (a.kind === "gear") return { title: a.name, sub: `Rent ${(RENT_UNITS.find(u => u.v === a.unit)?.l ?? a.unit).toLowerCase()}` };
  return {
    title: roleName(a.roleId),
    sub: [unitLabel(a.roleId, a.rateType, a.label), a.workType ? (workTypes[a.workType] ?? "One program type") : "All programs", a.field === "withSetup" ? "With own setup" : "Work only"].join(" · "),
  };
}

export function AskRows({ items, workTypes, done }: { items: RateAsk[]; workTypes?: Record<string, string>; /** accepted: the new price is the price now */ done?: boolean }) {
  return (
    <ul className="divide-y divide-[#F1EFF6]">
      {items.map((a, i) => {
        const n = askName(a, workTypes);
        const diff = a.to - a.from;
        return (
          <li key={i} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-semibold text-[#17151F] truncate">{n.title}</p>
              <p className="text-[12.5px] leading-snug text-[#6B6680]">{n.sub}</p>
            </div>
            <div className="flex items-center gap-2 flex-shrink-0 tabular-nums">
              <span className={cn("text-[13.5px] text-[#6B6680]", done && "line-through")}>{a.from > 0 ? formatCurrency(a.from) : "Not set"}</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#8A8599]" aria-label="to" />
              <span className="text-[14.5px] font-bold text-[#17151F]">{formatCurrency(a.to)}</span>
              {a.from > 0 && <span className={cn("hidden sm:inline text-[12px] font-bold px-1.5 py-0.5 rounded-full", diff > 0 ? "bg-[#E7F6EE] text-[#157347]" : "bg-[#F1EFF6] text-[#4A4658]")}>{diff > 0 ? "+" : "−"}{formatCurrency(Math.abs(diff))}</span>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
