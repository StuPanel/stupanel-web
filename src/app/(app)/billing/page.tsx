"use client";

/**
 * Plan & billing: the plan now (with what it allows and what is used), the plans to choose from, and every payment.
 * Paying happens on its own page: /billing/checkout.
 */
import { PlanCard, allFeatures, type PlanRelation } from "./_components/plan-card";
import { Payments } from "./_components/payments";
import { useEffect, useState } from "react";
import {
  CalendarPlus, Clock, Crown, Gift, Loader2, Lock,
} from "lucide-react";
import { PageHeader } from "@/components/ui/apple";
import { NotFresh, NotLoaded, Waiting } from "@/components/ui/section-state";
import { API_URL } from "@/lib/api";
import { refreshBilling, useFreshBilling, useOpenedAt } from "@/lib/billing-status";
import { extendTrial, readTrial } from "@/lib/trial";
import { isRec, nums, useSection, type Read } from "@/lib/use-section";
import { cn } from "@/lib/utils";
import {
  METHOD_LABEL, fmtDate, money, yearlySavePercent,
  type BillingStatus, type Interval, type Plan, type Use,
} from "@/lib/billing";

const readPlans: Read<{ plans: Plan[] }> = v => (isRec(v) && Array.isArray(v.plans) && v.plans.every(p => nums(p, ["priceMonthly", "priceYearly"]) && typeof p.id === "string" && typeof p.slug === "string") ? v as unknown as { plans: Plan[] } : null);

export default function BillingPage() {
  const since = useOpenedAt(), billing = useFreshBilling(since), status = billing.data;
  const ofPlans = useSection(`${API_URL}/billing/plans`, readPlans), plans = ofPlans.data?.plans ?? [];
  const [took, setTook] = useState(0), ofTrial = useSection(`${API_URL}/billing/trial`, readTrial, took), trial = ofTrial.data;
  /** null = not chosen here: the length of the plan the studio has. */
  const [picked, setIv] = useState<Interval | null>(null), interval: Interval = picked ?? status?.interval ?? "yearly";
  const [extending, setExtending] = useState(false);
  const [extendMsg, setExtendMsg] = useState<{ ok?: string; error?: string }>({});

  // Opened from "Choose a plan" (…/billing#plans): go to the plans once they are on the page.
  const here = plans.length > 0 && !!status;
  useEffect(() => {
    if (here && window.location.hash === "#plans") document.getElementById("plans")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [here]);

  async function extend() {
    setExtending(true); setExtendMsg({});
    const r = await extendTrial();
    setExtending(false); setTook(n => n + 1);
    setExtendMsg(r.error ? { error: r.error } : { ok: `Done. Your free days are added${r.until ? `: your trial now runs until ${fmtDate(r.until)}` : ""}.` });
  }

  const head = <PageHeader icon={Crown} color="violet" title="Plan & billing" sub="Your plan, what it allows, and every payment in one place." />;
  if (!status) return (
    <div className="space-y-6 max-w-[1040px] mx-auto">
      {head}
      <section className="rounded-[22px] border border-[#E3DFEC] bg-white">
        {billing.failed ? <NotLoaded what="Your plan did not load, so what you have and the plans you can choose are not shown. Nothing has changed." onRetry={() => void refreshBilling()} className="py-14" /> : <Waiting s={{ state: "loading", retry: () => {} }} tall />}
      </section>
      {/* Read by itself, and kept (same key) when the plan is here. */}
      <Payments key="payments" change={null} />
    </div>
  );

  const pending = status.pendingRequest, a = status.access;
  const offer = status.offer ?? null;
  const maxSave = Math.max(0, ...plans.map(yearlySavePercent));
  const features = allFeatures(plans);
  const currentSlug = status.plan?.slug ?? plans.find(p => p.id === status.plan?.id)?.slug ?? null;
  // With a paid plan running, other plans are a step up (starts now, unused time comes off) or down (starts at the end).
  const running = status.access.mode === "full" && !!status.plan;
  const currentPrice = plans.find(p => p.id === status.plan?.id)?.priceMonthly ?? null;
  const relationOf = (p: (typeof plans)[number]): PlanRelation => {
    if (status.nextPlan?.id === p.id) return { kind: "waiting", startsAt: status.nextPlan.afterLaunch ? null : status.nextPlan.startsAt };
    if (currentSlug === p.slug) return { kind: status.nextPlan ? "keep" : "mine" };
    if (!running || currentPrice === null) return { kind: "other" };
    return { kind: status.nextPlan || p.priceMonthly > currentPrice ? "up" : "down" };
  };

  return (
    <div className="space-y-6 max-w-[1040px] mx-auto">
      {head}
      {billing.failed && <NotFresh what="Your plan could not be read again. What you see is from before." onRetry={() => void refreshBilling()} busy={billing.busy} />}

      <CurrentPlan status={status} />

      {pending && (
        <div className="rounded-[20px] border border-[#CFC2F8] bg-[#F6F2FF] p-5 flex gap-4">
          <Clock className="w-6 h-6 text-[#5B3FD0] flex-shrink-0 mt-0.5" />
          <div className="text-sm text-[#5B3FD0]">
            <p className="font-semibold text-base">Payment waiting to be checked</p>
            <p className="mt-1">{pending.planName} · {pending.interval === "yearly" ? "1 year" : "1 month"} · {money(pending.amount, pending.currency)} by {METHOD_LABEL[pending.method]}</p>
            {pending.amount > 0 && <p className="mt-0.5">TrxID <span className="font-mono font-semibold">{pending.trxId}</span> from {pending.senderNumber}</p>}
            <p className="mt-2 text-[#4A4658]">We usually check it within a few hours and email you when your plan is on. You don&apos;t need to do anything else.</p>
          </div>
        </div>
      )}

      {status.nextPlan && (
        <div className="rounded-[20px] border border-[#E3DFEC] bg-white p-5 flex gap-4">
          <CalendarPlus className="w-6 h-6 text-[#7D5CEF] flex-shrink-0 mt-0.5" />
          <div className="text-sm text-[#4A4658]">
            <p className="font-semibold text-base text-[#17151F]">{status.nextPlan.name} {status.nextPlan.afterLaunch ? `starts after your ${status.plan?.name ?? "plan"}` : `starts on ${fmtDate(status.nextPlan.startsAt)}`}</p>
            <p className="mt-1">Your {status.plan?.name ?? "plan"} keeps running until then. Nothing is deleted: anything over the {status.nextPlan.name} limits is kept, hidden, until you move to a bigger plan.</p>
            <p className="mt-1">Changed your mind? Choose {status.plan?.name ?? "your plan"} below: what you paid for {status.nextPlan.name} comes off the price.</p>
          </div>
        </div>
      )}

      {offer && !pending && (
        <div className="rounded-[20px] border border-[#CDEBDB] bg-[#F1FAF5] p-5 flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-[#1F8A5B] flex items-center justify-center flex-shrink-0"><Gift className="w-5 h-5 text-white" /></div>
          <div>
            <p className="font-semibold text-[#17151F]">{offer.percent}% off your first month</p>
            <p className="text-sm text-[#4A4658] mt-0.5">Choose a monthly plan before {fmtDate(offer.until)} and the first month costs {offer.percent}% less. The monthly prices below already show it.</p>
          </div>
        </div>
      )}

      {ofTrial.state === "error" && a.mode !== "full" && !pending && <NotFresh what="We could not check if you can still take more free days." onRetry={ofTrial.retry} />}
      {trial?.canExtend && !pending && (
        <div className="rounded-[20px] border border-[#E3DFEC] bg-white p-5 flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-[#EEE8FD] flex items-center justify-center flex-shrink-0"><CalendarPlus className="w-5 h-5 text-[#7D5CEF]" /></div>
          <div className="flex-1">
            <p className="font-semibold text-[#17151F]">Need more time to try it?</p>
            <p className="text-sm text-[#4A4658] mt-0.5">Take {trial.extendDays} more days free. You can do this once.</p>
            {extendMsg.error && <p className="text-sm text-[#C2304F] mt-1">{extendMsg.error}</p>}
          </div>
          <button type="button" onClick={() => void extend()} disabled={extending}
            className="h-11 px-5 rounded-full bg-[#7D5CEF] hover:bg-[#6143CF] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60">
            {extending ? <Loader2 className="w-4 h-4 animate-spin" /> : <CalendarPlus className="w-4 h-4" />}Take {trial.extendDays} more days
          </button>
        </div>
      )}
      {extendMsg.ok && <p role="status" className="rounded-xl bg-[#F1FAF5] border border-[#CDEBDB] px-4 py-3 text-sm text-[#1F6B47]">{extendMsg.ok}</p>}

      {/* Plans */}
      {!pending && !ofPlans.data && (
        <section id="plans" className="scroll-mt-28 rounded-[20px] border border-[#E3DFEC] bg-white">
          {ofPlans.state === "error" ? <NotLoaded what="The plans and their prices did not load." onRetry={ofPlans.retry} className="py-12" /> : <Waiting s={ofPlans} />}
        </section>
      )}
      {!pending && ofPlans.data && !plans.length && <p className="rounded-[20px] border border-[#E3DFEC] bg-white px-5 py-8 text-sm text-[#6B6680] text-center">No plan can be chosen right now. Please write to us from Support.</p>}
      {!pending && plans.length > 0 && (
        <section id="plans" className="scroll-mt-28 pt-2">
          <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
            <div>
              <h2 className="text-[20px] font-extrabold tracking-[-0.01em] text-[#17151F]">Plans</h2>
              <p className="text-sm text-[#6B6680]">Pay with bKash, Nagad or Rocket. Your plan starts as soon as the payment is checked.</p>
            </div>
            <div className="inline-flex rounded-full bg-white border border-[#E3DFEC] p-1" role="radiogroup" aria-label="How long">
              {(["monthly", "yearly"] as Interval[]).map((iv) => (
                <button key={iv} type="button" role="radio" aria-checked={interval === iv} onClick={() => setIv(iv)}
                  className={cn("h-9 px-4 rounded-full text-sm font-semibold transition-colors", interval === iv ? "bg-[#17151F] text-white" : "text-[#4A4658] hover:bg-[#F5F3FA]")}>
                  {iv === "monthly" ? "Monthly" : "Yearly"}
                  {iv === "yearly" && maxSave > 0 && <span className={cn("ml-1.5 text-xs font-bold", interval === iv ? "text-[#9AE6BD]" : "text-[#1F8A5B]")}>save {maxSave}%</span>}
                </button>
              ))}
            </div>
          </div>
          <div className={cn("grid gap-5", plans.length === 2 ? "md:grid-cols-2" : "md:grid-cols-3")}>
            {plans.map((p) => <PlanCard key={p.id} plan={p} interval={interval} offer={offer} mine={currentSlug === p.slug} features={features} relation={relationOf(p)} />)}
          </div>
        </section>
      )}

      {/* A payment that was sent, accepted or turned down changes the list: it is read again then. */}
      <Payments key="payments" change={`${pending?.id ?? ""}|${a.mode}|${a.periodEndsAt ?? ""}`} />
    </div>
  );
}

/** The plan now: its name and state, until when, and what is used of its limits. */
function CurrentPlan({ status }: { status: BillingStatus }) {
  const a = status.access;
  const name = status.plan?.name ?? "Free trial";
  const tag = a.mode === "full" ? { t: "Active", c: "bg-[#E6F4EC] text-[#1F8A5B]" }
    : a.mode === "trial" ? { t: a.daysLeft !== null ? `${a.daysLeft} day${a.daysLeft === 1 ? "" : "s"} left` : "Trial", c: "bg-[#EEE8FD] text-[#5B3FD0]" }
    : a.mode === "grace" ? { t: "Ended — pay to keep going", c: "bg-[#FFF1E0] text-[#A15C07]" }
    : { t: "Ended", c: "bg-[#FDECEF] text-[#C2304F]" };
  const line = a.mode === "full" ? (a.periodEndsAt ? `Paid until ${fmtDate(a.periodEndsAt)}` : status.free?.afterLaunch ? "Paid. Your paid time has not started yet." : "No end date")
    : a.mode === "trial" ? (a.periodEndsAt ? `Free until ${fmtDate(a.periodEndsAt)}` : "")
    : a.mode === "grace" ? `Ended ${fmtDate(a.periodEndsAt)}. Everything works until ${fmtDate(a.graceEndsAt)}, then StuPanel pauses until you renew.`
    : `Ended ${fmtDate(a.periodEndsAt)}. Renew now to keep working — all your work is saved.`;
  const u = status.usage;
  const bars: { label: string; u: Use }[] = u ? [
    { label: "Clients", u: u.clients }, { label: u.trial ? "Programs in the trial" : "Programs this month", u: u.programsThisMonth }, { label: "Team members", u: u.team },
  ] : [];
  const bad = a.mode === "read_only" || a.mode === "grace";
  return (
    <section className="rounded-[22px] border border-[#E3DFEC] bg-white p-5 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        <div className={cn("w-14 h-14 rounded-2xl flex items-center justify-center flex-shrink-0", bad ? "bg-[#FDECEF] text-[#C2304F]" : "bg-[#EEE8FD] text-[#7D5CEF]")}>
          {bad ? <Lock className="w-6 h-6" /> : <Crown className="w-6 h-6" />}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[13px] text-[#6B6680]">Your plan</p>
          <p className="flex items-center gap-2 flex-wrap">
            <span className="text-[22px] font-extrabold tracking-[-0.01em] text-[#17151F]">{name}</span>
            <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-bold", tag.c)}>{tag.t}</span>
          </p>
          {line && <p className={cn("text-sm mt-0.5", bad ? "text-[#8A1F37]" : "text-[#4A4658]")}>{line}</p>}
          {status.free && <p className="text-[13px] mt-1 text-[#1F6B47]">{status.free.afterLaunch
            ? "On StuPanel's launch day you get 30 free days, and your paid time starts after them."
            : `Includes ${status.free.days} free day${status.free.days === 1 ? "" : "s"} from your trial. Your paid time starts on ${fmtDate(status.free.paidFrom)}.`}</p>}
        </div>
        {!status.pendingRequest && (
          <a href="#plans" className={cn("h-11 px-5 rounded-full text-sm font-bold inline-flex items-center justify-center gap-1.5 flex-shrink-0",
            bad || a.mode === "trial" ? "bg-[#7D5CEF] text-white hover:bg-[#6B4BDD]" : "bg-[#F5F3FA] text-[#17151F] hover:bg-[#ECE8F5]")}>
            {a.mode === "full" ? "Change plan" : bad && status.plan ? "Renew plan" : "Choose a plan"}
          </a>
        )}
      </div>
      {bars.length > 0 && (
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          {bars.map(b => {
            const pct = b.u.max ? Math.min(100, Math.round((b.u.used / b.u.max) * 100)) : 0;
            const full = b.u.max !== null && b.u.used >= b.u.max;
            return (
              <div key={b.label} className="rounded-2xl bg-[#F7F5FB] px-4 py-3">
                <p className="flex items-baseline justify-between gap-2 text-[13px]">
                  <span className="text-[#4A4658]">{b.label}</span>
                  <span className={cn("font-bold tabular-nums", full ? "text-[#C2304F]" : "text-[#17151F]")}>{b.u.used.toLocaleString("en-US")}{b.u.max ? ` / ${b.u.max.toLocaleString("en-US")}` : ""}</span>
                </p>
                <div className="mt-2 h-1.5 rounded-full bg-[#E6E1EF] overflow-hidden" role="progressbar" aria-label={b.label} aria-valuenow={b.u.used} aria-valuemax={b.u.max ?? undefined}>
                  <div className={cn("h-full rounded-full", full ? "bg-[#C2304F]" : "bg-[#7D5CEF]")} style={{ width: b.u.max ? `${Math.max(pct, b.u.used ? 4 : 0)}%` : "100%", opacity: b.u.max ? 1 : 0.25 }} />
                </div>
                {!b.u.max && <p className="text-[11.5px] text-[#6B6680] mt-1">No limit</p>}
              </div>
            );
          })}
          {status.usage?.trial && <p className="sm:col-span-3 text-xs text-[#6B6680]">These are the free trial&apos;s limits. A plan gives you more.</p>}
        </div>
      )}
    </section>
  );
}
