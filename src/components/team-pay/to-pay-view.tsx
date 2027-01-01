"use client";

/**
 * Team pay → To pay (Faisal 23-DEC-2026): everyone the studio owes today, for programs and salary, and paying them from here.
 * Before, the dashboard's "To pay your team" opened this page and the amount was nowhere on it.
 */
import { useState } from "react";
import Link from "next/link";
import { CalendarClock, Loader2, ChevronDown, CircleAlert, ChevronRight, HandCoins, PartyPopper, Wallet } from "lucide-react";
import { API_URL as API } from "@/lib/api";
import { nums, useRecord, type Read } from "@/lib/use-section";
import { NotLoaded } from "@/components/ui/section-state";
import { fmtDate, formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import { EmptyState, Group, RowsSkeleton, StatCard } from "@/components/ui/apple";
import { Avatar } from "@/components/ui/profile-kit";
import { PayDrawer } from "@/app/(app)/team/_components/pay-drawer";
import { payoutLine, type Payout } from "@/lib/member-prefs";
import { MONTHS } from "@/lib/team-money";
import { SalaryPayDrawer, type SalaryToPay } from "./salary-drawers";
import { LoadError } from "./load-error";

type Person = {
  id: string; name: string; firstName: string; avatarUrl: string | null; known: boolean; removed: boolean; payout: Payout | null; now: number; later: number;
  programs: { id: string; number: string; name: string | null; date: string; now: number; later: number }[];
  salary: { id: string; month: number; year: number; amount: number; due: boolean }[];
};
type Unset = { bookingId: string; number: string; program: string | null; date: string; memberId: string; name: string };
type Data = { people: Person[]; now: number; later: number; owedPeople: number; unset?: Unset[] };
const readDue: Read<Data> = v => (nums(v, ["now", "later", "owedPeople"]) && Array.isArray(v.people) && v.people.every(p => nums(p, ["now", "later"]) && Array.isArray(p.programs) && Array.isArray(p.salary)) ? v as unknown as Data : null);
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const mon = (m: number, y: number) => `${MONTHS[m - 1].slice(0, 3)} ${y}`;

export function ToPayView() {
  const { data: d, failed, busy, load, retry } = useRecord(`${API}/team/to-pay`, readDue);
  /** What is on the screen is from before (a payment may not be in it yet): nobody is paid from it until the newest is here. */
  const old = failed || busy;
  const [open, setOpen] = useState<string | null>(null);
  const [paying, setPaying] = useState<Person | null>(null);
  const [salary, setSalary] = useState<SalaryToPay | null>(null);

  if (failed && !d) return <LoadError what="What you owe your team did not load" onRetry={retry} />;
  if (!d) return <RowsSkeleton n={4} />;
  const due = d.people.filter(p => p.now > 0), ahead = d.people.filter(p => !(p.now > 0));

  const row = (p: Person) => {
    const isOpen = open === p.id;
    const progs = p.programs.filter(x => (p.now > 0 ? x.now > 0 : true)), sal = p.salary.filter(s => (p.now > 0 ? s.due : true));
    const bits = [progs.length ? plural(progs.length, "program") : "", sal.length === 1 ? `${mon(sal[0].month, sal[0].year)} salary` : sal.length ? `${sal.length} months of salary` : ""].filter(Boolean).join(" and ");
    const hasPrograms = p.programs.length > 0;
    const onlySalary = !p.programs.some(x => x.now > 0) && p.salary.find(s => s.due);
    const pay = () => onlySalary ? setSalary({ ...onlySalary, name: p.firstName }) : setPaying(p);
    return (
      <div key={p.id}>
        <div className="flex items-center gap-2 pr-3 sm:pr-4">
          <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : p.id)} className="flex-1 min-w-0 flex items-center gap-3 pl-4 py-3 min-h-[68px] text-left">
            <Avatar name={p.name} src={p.avatarUrl} size={40} />
            <span className="flex-1 min-w-0">
              <span className="block text-[15px] font-semibold text-[#17151F] truncate">{p.name}</span>
              <span className="block text-[12.5px] text-[#6B6680] truncate">{bits}{p.removed ? ", not on the team any more" : ""}</span>
            </span>
            <span className="text-right flex-shrink-0">
              <span className={cn("block text-[15.5px] font-extrabold tabular-nums", p.now > 0 ? "text-[#C2304F]" : "text-[#4A4658]")}>{formatCurrency(p.now > 0 ? p.now : p.later)}</span>
              {p.now > 0 && p.later > 0 && <span className="block text-[12px] text-[#6B6680] tabular-nums">{formatCurrency(p.later)} later</span>}
            </span>
            <ChevronDown className={cn("w-4 h-4 text-[#6B6680] flex-shrink-0 transition-transform", isOpen && "rotate-180")} aria-hidden />
          </button>
          {p.known && (p.now > 0 || hasPrograms) && (
            <button type="button" onClick={pay} disabled={old} aria-label={`Pay ${p.name}`}
              className={cn("h-10 px-4 rounded-full text-[13.5px] font-semibold inline-flex items-center gap-1.5 flex-shrink-0 disabled:opacity-45", p.now > 0 ? "bg-[#1F8A5B] hover:bg-[#18724A] text-white" : "bg-[#F1EFF6] hover:bg-[#E9E6F0] text-[#17151F]")}>
              <HandCoins className="w-4 h-4 max-sm:hidden" aria-hidden />{p.now > 0 ? "Pay" : <><span className="max-sm:hidden">Pay ahead</span><span className="sm:hidden">Pay</span></>}
            </button>
          )}
        </div>
        {isOpen && (
          <div className="px-4 pb-4 space-y-1.5 sp-fade-in">
            {p.programs.map(x => (
              <Link key={x.id} href={`/programs/${x.id}?tab=team`} className="flex items-center gap-3 rounded-[14px] bg-[#F7F5FB] hover:bg-[#EEEBF4] px-3.5 py-2.5">
                <span className="flex-1 min-w-0">
                  <span className="block text-[14px] font-semibold text-[#17151F] truncate">{x.name || x.number}</span>
                  <span className="block text-[12.5px] text-[#6B6680] truncate">{x.number}{x.date ? `, ${x.later > 0 ? "works" : "worked"} ${fmtDate(x.date)}` : ""}</span>
                </span>
                <span className="text-right">
                  {x.now > 0 && <span className="block text-[14px] font-bold text-[#C2304F] tabular-nums">{formatCurrency(x.now)}</span>}
                  {x.later > 0 && <span className="block text-[13px] font-semibold text-[#4A4658] tabular-nums">{formatCurrency(x.later)} later</span>}
                </span>
                <ChevronRight className="w-4 h-4 text-[#A29DB3]" aria-hidden />
              </Link>
            ))}
            {p.salary.map(s => (
              <div key={s.id} className="flex items-center gap-3 rounded-[14px] bg-[#F7F5FB] px-3.5 py-2">
                <span className="flex-1 min-w-0 text-[14px] font-semibold text-[#17151F]">{MONTHS[s.month - 1]} {s.year} salary</span>
                <span className={cn("text-[14px] font-bold tabular-nums", s.due ? "text-[#C2304F]" : "text-[#4A4658]")}>{formatCurrency(s.amount)}</span>
                <button type="button" disabled={old} onClick={() => setSalary({ ...s, name: p.firstName })} className="disabled:opacity-45 h-10 px-3.5 rounded-full bg-white text-[13px] font-semibold text-[#14613F] inline-flex items-center gap-1.5"><Wallet className="w-4 h-4" aria-hidden />Pay salary</button>
              </div>
            ))}
            {p.payout && <p className="px-1 pt-1 text-[12.5px] text-[#4A4658]">Asked to be paid by <b>{payoutLine(p.payout)}</b></p>}
          </div>
        )}
      </div>
    );
  };

  return (
    <div aria-busy={busy}>
      {failed ? <div className="mb-4 bg-white rounded-[20px]"><NotLoaded what="The newest amounts did not load. What you see is from before, so paying waits until they are here." onRetry={retry} className="py-5" /></div>
        : busy && <p role="status" className="mb-3 px-1 text-[13px] text-[#6B6680] flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" aria-hidden />Getting the newest amounts…</p>}
      <div className={cn("grid grid-cols-2 gap-3 sm:gap-4 mb-6 transition-opacity", old && "opacity-60")}>
        <StatCard icon={HandCoins} color="green" label={old ? "To pay, before" : "To pay now"} value={formatCurrency(d.now)} sub={d.owedPeople ? plural(d.owedPeople, "person").replace("persons", "people") : "Nobody is waiting"} />
        <StatCard icon={CalendarClock} color="blue" label="Later" value={formatCurrency(d.later)} sub="Work and salary still to come" />
      </div>
      {(d.unset?.length ?? 0) > 0 && (
        <div className="mb-6 rounded-[20px] bg-[#FFF3E0] overflow-hidden">
          <button type="button" aria-expanded={open === "unset"} onClick={() => setOpen(open === "unset" ? null : "unset")} className="w-full min-h-[56px] px-4 py-3 flex items-center gap-3 text-left text-[#7A4800]">
            <CircleAlert className="w-5 h-5 flex-shrink-0" aria-hidden />
            <span className="flex-1 text-[14px]"><b>Pay not written</b> for {d.unset!.length === 1 ? `${d.unset![0].name}, who already worked` : `${d.unset!.length} jobs already worked`}. It is not in the amount above.</span>
            <ChevronDown className={cn("w-4 h-4 flex-shrink-0 transition-transform", open === "unset" && "rotate-180")} aria-hidden />
          </button>
          {open === "unset" && (
            <div className="px-3 pb-3 space-y-1.5 sp-fade-in">
              {d.unset!.map(u => (
                <Link key={`${u.bookingId}-${u.memberId}`} href={`/programs/${u.bookingId}?tab=team&pay=${u.memberId}`} className="flex items-center gap-3 rounded-[14px] bg-white px-3.5 py-2.5">
                  <span className="flex-1 min-w-0">
                    <span className="block text-[14px] font-semibold text-[#17151F] truncate">{u.name}</span>
                    <span className="block text-[12.5px] text-[#6B6680] truncate">{u.program || u.number}{u.date ? `, ${fmtDate(u.date)}` : ""}</span>
                  </span>
                  <span className="text-[13px] font-bold text-[#8A5200] inline-flex items-center gap-0.5">Add pay<ChevronRight className="w-4 h-4" aria-hidden /></span>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}
      {due.length > 0 || old ? due.length > 0 && <Group title={old ? "To pay, before" : "To pay now"}>{due.map(row)}</Group> : (
        <div className="mb-7"><EmptyState icon={PartyPopper} title="Everyone is paid" text="When a shoot is done, the pay for it shows here by itself." /></div>
      )}
      {ahead.length > 0 && <Group title="Not due yet">{ahead.map(row)}</Group>}
      {paying && <PayDrawer member={{ id: paying.id, firstName: paying.firstName }} payout={paying.payout} onClose={() => setPaying(null)} onSaved={load} />}
      {salary && <SalaryPayDrawer slip={salary} onClose={() => setSalary(null)} onSaved={load} />}
    </div>
  );
}
