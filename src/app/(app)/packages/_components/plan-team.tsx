/**
 * The team of a package on its card (Faisal 9-DEC-2026: the long comma lines were hard to read).
 * One block per team: days with the same team share a block; every role is a chip with its number,
 * and the level (Lead / Senior / Junior) stands out in colour.
 */
import { CalendarDays } from "lucide-react";
import { cn } from "@/lib/utils";
import { TEAM_ROLES } from "../../team/_components/rate-card";
import { LEVEL_LABELS, planGroups, roleLabel, type DayPlan, type TeamGroup } from "./summary";

const SIDE = {
  bride: { label: "Bride's side", text: "text-[#B42335]", dot: "bg-[#B42335]" },
  groom: { label: "Groom's side", text: "text-[#1F5C99]", dot: "bg-[#1F5C99]" },
} as const;
const LEVEL_TONE: Record<string, string> = { lead: "text-[#8A5A00]", senior: "text-[#5B3FD0]", junior: "text-[#1F6F8A]" };

function Crew({ crew }: { crew: TeamGroup["places"][number]["crew"] }) {
  if (!crew.length) return <p className="text-[12.5px] text-[#6B6680]">No team yet</p>;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {crew.map(c => (
        <li key={`${c.role}|${c.level ?? ""}`} className="inline-flex items-center gap-1.5 min-h-8 py-1 pl-1 pr-2.5 rounded-full bg-white border border-[#E9E5F2] text-[12.5px] leading-tight font-semibold text-[#17151F]">
          <span className="min-w-6 h-6 px-1 rounded-full bg-[#EEE8FD] text-[#5B3FD0] text-[12px] font-extrabold tabular-nums inline-flex items-center justify-center flex-shrink-0">{c.count}</span>
          <span>{c.level && <span className={cn("font-extrabold", LEVEL_TONE[c.level] ?? "text-[#5B3FD0]")}>{LEVEL_LABELS[c.level] ?? c.level} </span>}{roleLabel(c.role)}{c.count > 1 && TEAM_ROLES.some(r => r.id === c.role) ? "s" : ""}</span>
        </li>
      ))}
    </ul>
  );
}

export function PlanTeam({ plan }: { plan: DayPlan }) {
  const groups = planGroups(plan);
  return (
    <div className="mt-3 space-y-2">
      {groups.map(g => (
        <section key={g.days.join("|")} className="rounded-[16px] bg-[#F8F7FB] border border-[#EEEBF4] p-3">
          <h4 className="flex items-start gap-2 text-[13px] leading-5 font-extrabold text-[#17151F]">
            <CalendarDays aria-hidden className="w-4 h-4 mt-0.5 text-[#5B3FD0] flex-shrink-0" />
            <span className="flex-1 min-w-0">{g.days.join(" · ")}</span>
            {g.two && <span className="text-[11px] font-bold text-[#5B3FD0] bg-[#EEE8FD] px-2 py-0.5 rounded-full flex-shrink-0">Two places</span>}
          </h4>
          {g.days.length > 1 && <p className="pl-6 text-[11.5px] text-[#6B6680]">Same team on {g.days.length === plan.days.length ? "every day" : `these ${g.days.length} days`}</p>}
          <div className="mt-2 space-y-2">
            {g.places.map(p => {
              const side = p.side ? SIDE[p.side] : null;
              return (
                <div key={p.side ?? "one"}>
                  {side && <p className={cn("mb-1 flex items-center gap-1.5 text-[12px] font-bold", side.text)}><span aria-hidden className={cn("w-1.5 h-1.5 rounded-full", side.dot)} />{side.label}</p>}
                  <Crew crew={p.crew} />
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
