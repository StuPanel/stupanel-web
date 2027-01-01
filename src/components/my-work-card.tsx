"use client";
/**
 * On the studio dashboard, for a manager: their own work as a team member
 * (next program, editing to do, pay still to get). Opens the "My work" panel.
 */
import Link from "next/link";
import { useState } from "react";
import { CalendarDays, ChevronRight, Film, RotateCw, Wallet } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { API_URL as API } from "@/lib/api";
import { isRec, nums, useSection, type Read } from "@/lib/use-section";
import { useReturn } from "@/lib/studio-day";
import { fmtDate, formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CARD_SHADOW } from "@/components/ui/apple";
import { rememberPanel } from "@/components/layout/panel-switch";

type Next = { id: string; eventName?: string | null; bookingNumber?: string; eventDate?: string };
const readPrograms: Read<{ total: number; next: Next | null }> = v => (nums(v, ["total"]) && Array.isArray(v.recentUpcoming) ? { total: v.total as number, next: (v.recentUpcoming[0] as Next | undefined) ?? null } : null);
const readTodo: Read<{ n: number }> = v => (isRec(v) && Array.isArray(v.todos) ? { n: v.todos.length } : null);
const readDue: Read<{ n: number }> = v => (isRec(v) && nums(v.stats, ["pendingAmount"]) ? { n: v.stats.pendingAmount as number } : null);

export function MyWorkCard({ hideAmounts }: { hideAmounts?: boolean }) {
  const { user } = useAuth();
  const isManager = user?.role === "manager";
  const [gen, setGen] = useState(0);
  useReturn(() => setGen(g => g + 1), 30_000);
  const at = (path: string) => (isManager ? `${API}/member/${path}` : "");
  // Three questions, each with its own answer: one that fails never reads as "nothing" or 0.
  const programs = useSection(at("dashboard"), readPrograms, gen), todo = useSection(at("home"), readTodo, gen), due = useSection(at("earnings"), readDue, gen);

  // Nothing of their own yet → no card. Only when all three said so.
  if (!isManager || (programs.data && todo.data && due.data && !programs.data.total && !todo.data.n && !due.data.n)) return null;

  const next = programs.data?.next;
  const cells = [
    { icon: CalendarDays, tone: "bg-[#EEE8FD] text-[#5B3FD0]", label: "My next program", href: next ? `/member/programs/${next.id}` : "/member/programs", part: programs,
      value: next ? next.eventName || next.bookingNumber || "Program" : "Nothing coming up", sub: next?.eventDate ? fmtDate(next.eventDate) : `${programs.data?.total} in all` },
    { icon: Film, tone: todo.data?.n ? "bg-[#FDECEF] text-[#C2304F]" : "bg-[#E7F6EE] text-[#1F8A5B]", label: "My editing", href: "/member/editing", part: todo,
      value: todo.data?.n ? `${todo.data.n} to do` : "Nothing waiting", sub: "Editing work given to you" },
    { icon: Wallet, tone: "bg-[#FFF3E0] text-[#9A5B00]", label: "Still to get", href: "/member/earnings", part: due,
      value: hideAmounts ? "••••" : formatCurrency(due.data?.n), sub: "Your pay from this studio" },
  ];
  return (
    <section aria-label="My own work" className={cn("bg-white rounded-[20px] mb-7 overflow-hidden", CARD_SHADOW)}>
      <div className="px-4 sm:px-5 pt-3.5 pb-1 flex items-center justify-between gap-3">
        <h2 className="text-[13px] font-bold text-[#4A4658]">My own work</h2>
        <Link href="/member/dashboard" onClick={() => rememberPanel("member")} className="text-[13px] font-semibold text-[#5B3FD0] inline-flex items-center gap-0.5 hover:underline">
          Open My work<ChevronRight className="w-3.5 h-3.5" />
        </Link>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 sm:divide-x divide-y sm:divide-y-0 divide-[#F0EDF6]">
        {cells.map(c => c.part.state === "error" ? (
          <div key={c.label} role="alert" className="px-4 sm:px-5 py-3 flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 bg-[#F1EFF6] text-[#6B6680]"><c.icon className="w-[18px] h-[18px]" /></span>
            <span className="min-w-0 flex-1"><span className="block text-xs text-[#6B6680]">{c.label}</span><span className="block text-[13.5px] font-semibold text-[#17151F]">Did not load</span></span>
            <button type="button" onClick={c.part.retry} aria-label={`Load ${c.label} again`} className="w-10 h-10 rounded-full bg-[#F1EFF6] hover:bg-[#E8E4F2] text-[#17151F] flex items-center justify-center flex-shrink-0"><RotateCw className="w-4 h-4" /></button>
          </div>
        ) : !c.part.data ? (
          <div key={c.label} role="status" aria-label={`Loading ${c.label}`} className="px-4 sm:px-5 py-3 flex items-center gap-3"><span className="w-9 h-9 rounded-xl sp-skel flex-shrink-0" /><span className="flex-1"><span className="block text-xs text-[#6B6680]">{c.label}</span><span className="mt-1 block h-4 w-28 rounded-full sp-skel" /></span></div>
        ) : (
          <Link key={c.label} href={c.href} onClick={() => rememberPanel("member")} className="px-4 sm:px-5 py-3 flex items-center gap-3 min-w-0 hover:bg-[#FAF9FC]">
            <span className={cn("w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0", c.tone)}><c.icon className="w-[18px] h-[18px]" /></span>
            <span className="min-w-0">
              <span className="block text-xs text-[#6B6680]">{c.label}</span>
              <span className="block text-[14.5px] font-bold text-[#17151F] truncate">{c.value}</span>
              <span className="block text-xs text-[#8A8599] truncate">{c.sub}</span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
