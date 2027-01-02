"use client";

/** Team pay: who is owed today and paying them, what was paid, monthly salary, and the costs the team paid for programs. */
import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Banknote, HandCoins, ReceiptText, Wallet } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/apple";
import { ToPayView } from "@/components/team-pay/to-pay-view";
import { PaidView } from "@/components/team-pay/paid-view";
import { SalaryView } from "@/components/team-pay/salary-view";
import { TeamCostsView } from "@/components/team-pay/team-costs-view";
import { useWaitingCosts } from "@/lib/waiting-costs";
import { mayPay } from "@/lib/team-money";

const TABS = [
  { id: "due", label: "To pay", icon: HandCoins, area: "team-pay", View: ToPayView },
  { id: "paid", label: "Paid", icon: Wallet, area: "team-pay", View: PaidView },
  { id: "salary", label: "Salary", icon: Banknote, area: "salary", View: SalaryView },
  { id: "costs", label: "Costs", icon: ReceiptText, area: "expense-claims", View: TeamCostsView },
] as const;

function TeamPay() {
  const router = useRouter();
  const { user } = useAuth();
  const want = useSearchParams().get("tab");
  // A manager sees the parts the owner ticked for them.
  const tabs = TABS.filter(t => mayPay(user, t.area));
  const tab = tabs.find(t => t.id === want) ?? tabs[0];
  const { n: waiting, failed: unknown } = useWaitingCosts(mayPay(user, "expense-claims"));
  if (!user || !tab) return null;
  return (
    <div>
      <PageHeader icon={Wallet} color="green" title="Team pay" sub="Who to pay, what you paid, salary and the costs your team paid for programs" />
      <div role="tablist" aria-label="Team pay" className="bg-white rounded-[20px] p-1.5 flex gap-1 mb-5 shadow-[0_1px_2px_rgba(22,18,40,.06)] max-w-xl">
        {tabs.map(t => {
          const on = t.id === tab.id;
          return (
            <button key={t.id} type="button" role="tab" aria-selected={on}
              onClick={() => router.replace(t.id === tabs[0].id ? "/team-pay" : `/team-pay?tab=${t.id}`, { scroll: false })}
              className={cn("flex-1 min-h-[44px] rounded-[14px] flex items-center justify-center gap-1.5 px-1.5 text-[14px] font-semibold whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-[#7D5CEF]/40",
                on ? "bg-[#EEE8FD] text-[#4B32B8]" : "text-[#4A4658] hover:bg-[#F5F3FA] hover:text-[#17151F]")}>
              <t.icon className="w-[18px] h-[18px] max-sm:hidden" aria-hidden />{t.label}
              {t.id === "costs" && waiting === null && unknown && <span className="min-w-5 h-5 px-1.5 rounded-full bg-[#FFF3E0] text-[#7A4800] text-[11.5px] font-bold inline-flex items-center justify-center" aria-label="how many to check is not known" title="The number did not load">?</span>}
              {t.id === "costs" && !!waiting && <span className="min-w-5 h-5 px-1.5 rounded-full bg-[#C2304F] text-white text-[11.5px] font-bold inline-flex items-center justify-center" aria-label={`${waiting} to check`}>{waiting}</span>}
            </button>
          );
        })}
      </div>
      <tab.View key={tab.id} />
    </div>
  );
}

export default function TeamPayPage() {
  return <Suspense fallback={null}><TeamPay /></Suspense>;
}
