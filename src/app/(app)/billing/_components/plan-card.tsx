"use client";

/**
 * One plan on Plan & billing (Faisal 2-DEC-2026): the price, the plan's numbers in one small table, then every
 * feature on its own line, the same lines in the same order on every card, so two plans are easy to tell apart.
 * A feature the plan leaves out stays in the list, greyed, with a dash. The plan marked popular is the dark card.
 */
import Link from "next/link";
import { ArrowRight, Check, Minus } from "lucide-react";
import { cn } from "@/lib/utils";
import { checkoutHref, fmtDate, money, priceOf, regularOf, unlimited, type Interval, type Plan } from "@/lib/billing";

export type FeatureLine = { key: string; label: string };

/** Every feature any plan has, in the order of the plan that has the most. */
export function allFeatures(plans: Plan[]): FeatureLine[] {
  const out: FeatureLine[] = [];
  for (const p of [...plans].sort((a, b) => (b.features?.length ?? 0) - (a.features?.length ?? 0))) {
    for (const f of p.features ?? []) if (!out.some(o => o.key === f.featureKey)) out.push({ key: f.featureKey, label: f.featureLabel });
  }
  return out;
}

const count = (n: number | undefined, per = "") => (unlimited(n ?? 0) ? "Unlimited" : `${(n ?? 0).toLocaleString("en-US")}${per}`);

/** How this plan stands to the studio's plan now: its own, bigger, smaller, or the smaller one already paid and waiting. */
export type PlanRelation = { kind: "mine" | "keep" | "up" | "down" | "waiting" | "other"; startsAt?: string | null };

export function PlanCard({ plan: p, interval, offer, mine, features, relation }: {
  plan: Plan; interval: Interval; offer?: { percent: number } | null; mine: boolean; features: FeatureLine[]; relation?: PlanRelation;
}) {
  const dark = p.isPopular;
  const yearly = interval === "yearly";
  const first = priceOf(p, interval, offer);
  const perMonth = yearly ? Math.round(p.priceYearly / 12) : first;
  const save = p.priceMonthly * 12 - p.priceYearly;
  // Struck through: the regular price set in Super Admin, else (monthly) the price before the first-month offer.
  const regular = regularOf(p, interval);
  const struckMonth = yearly ? (regular ? Math.round(regular / 12) : null) : regular ?? (first < p.priceMonthly ? p.priceMonthly : null);
  const offPct = regular ? Math.round((1 - (yearly ? p.priceYearly : p.priceMonthly) / regular) * 100) : 0;
  const rel = relation?.kind ?? (mine ? "mine" : "other");
  const cta = rel === "mine" ? `Renew ${p.name}` : rel === "keep" ? `Keep ${p.name}` : rel === "up" ? `Upgrade to ${p.name}` : rel === "down" ? `Switch to ${p.name}` : `Choose ${p.name}`;
  const has = new Set((p.features ?? []).map(f => f.featureKey));
  const soft = dark ? "text-[#C3BDD6]" : "text-[#5A566B]";
  const line = dark ? "border-[#332F42]" : "border-[#EEEAF6]";
  const limits: [string, string][] = [
    ["Team members", count(p.maxTeamMembers)],
    ["Programs", count(p.maxBookingsPerMonth, " a month")],
    ["Clients", count(p.maxClients)],
    ["Emails", p.maxEmailsPerMonth ? `${p.maxEmailsPerMonth.toLocaleString("en-US")} a month` : "Unlimited"],
    ["Website photos", p.maxSitePhotos === 0 ? "Unlimited" : (p.maxSitePhotos ?? 300).toLocaleString("en-US")],
    ["Face Search credits", p.faceCreditsMonthly ? `${p.faceCreditsMonthly.toLocaleString("en-US")} free a month` : "Buy as you need"],
  ];
  return (
    <section aria-label={`${p.name} plan`} className={cn("rounded-[22px] border p-6 sm:p-7 flex flex-col gap-6",
      dark ? "bg-[#17151F] border-[#17151F] text-white shadow-[0_28px_56px_-24px_rgba(64,38,160,.6)]" : "bg-white border-[#E2DCF1] text-[#17151F] shadow-[0_1px_2px_rgba(23,21,31,.04),0_16px_32px_-20px_rgba(23,21,31,.14)]")}>
      <div>
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-[20px] font-bold">{p.name}</h3>
          <span className="flex items-center gap-2">
            {mine && <span className={cn("rounded-full px-2.5 py-1 text-xs font-bold", dark ? "bg-white/15 text-white" : "bg-[#EEE8FD] text-[#5B3FD0]")}>Your plan</span>}
            {p.isPopular && <span className="rounded-full bg-[#7D5CEF] px-3 py-1 text-xs font-bold text-white">Most popular</span>}
          </span>
        </div>
        {p.tagline && <p className={cn("text-[15px] leading-normal mt-1.5", soft)}>{p.tagline}</p>}
      </div>

      <div>
        {offPct > 0 && <span className={cn("inline-block mb-2 rounded-full px-2.5 py-0.5 text-xs font-bold", dark ? "bg-[#1F8A5B] text-white" : "bg-[#E6F4EC] text-[#1F6B47]")}>{offPct}% off</span>}
        <p className="flex items-baseline gap-2 flex-wrap">
          {struckMonth && struckMonth > perMonth && <span className={cn("text-base line-through", soft)}><span className="sr-only">Regular price </span>{money(struckMonth, p.currency)}</span>}
          <span className="text-[48px] leading-none font-extrabold tracking-[-0.03em] tabular-nums">{money(perMonth, p.currency)}</span>
          <span className={cn("text-base font-semibold", soft)}>/ month</span>
        </p>
        <p className={cn("text-[15px] mt-2", soft)}>
          {yearly ? <>{regular ? <span className="line-through mr-1.5">{money(regular, p.currency)}</span> : null}{money(p.priceYearly, p.currency)} billed once a year</>
            : first < p.priceMonthly ? `First month, then ${money(p.priceMonthly, p.currency)} a month` : "Billed every month"}
        </p>
        <p className={cn("text-sm font-semibold mt-0.5 min-h-5", dark ? "text-[#B4A2FF]" : "text-[#5B3FD0]")}>
          {save > 0 ? (yearly ? `You save ${money(save, p.currency)} a year` : `${money(Math.round(p.priceYearly / 12), p.currency)} a month if you pay yearly`) : ""}
        </p>
      </div>

      {rel === "waiting" ? (
        <p className={cn("h-[52px] rounded-[14px] text-[15px] font-bold inline-flex items-center justify-center text-center px-3", dark ? "bg-white/10 text-white" : "bg-[#F5F3FA] text-[#4A4658]")}>
          {relation?.startsAt ? `Paid · starts ${fmtDate(relation.startsAt)}` : "Paid · starts later"}
        </p>
      ) : (
        <Link href={checkoutHref(p.slug, interval)}
          className={cn("h-[52px] rounded-[14px] text-base font-bold inline-flex items-center justify-center gap-1.5 transition-colors",
            dark ? "bg-[#7D5CEF] hover:bg-[#6B4BDD] text-white" : "bg-[#17151F] hover:bg-[#2A2638] text-white")}>
          {cta}<ArrowRight className="w-4 h-4" aria-hidden="true" />
        </Link>
      )}

      <div>
        <h4 className={cn("text-[13px] font-bold mb-2", dark ? "text-[#B4A2FF]" : "text-[#5B3FD0]")}>Limits</h4>
        <dl className="text-[15px]">
          {limits.map(([k, v], i) => (
            <div key={k} className={cn("flex justify-between gap-3 py-2.5 border-t", line, i === limits.length - 1 && "border-b")}>
              <dt className={soft}>{k}</dt><dd className="font-bold text-right">{v}</dd>
            </div>
          ))}
        </dl>
      </div>

      {features.length > 0 && (
        <div>
          <h4 className={cn("text-[13px] font-bold mb-3", dark ? "text-[#B4A2FF]" : "text-[#5B3FD0]")}>Features</h4>
          <ul className="space-y-3 text-[15px] leading-snug">
            {features.map(f => has.has(f.key)
              ? <li key={f.key} className="flex gap-3"><Check className={cn("w-5 h-5 flex-shrink-0", dark ? "text-[#B4A2FF]" : "text-[#6A48E0]")} strokeWidth={2.6} aria-hidden="true" /><span>{f.label}</span></li>
              : <li key={f.key} className={cn("flex gap-3", dark ? "text-[#A39DB8]" : "text-[#6F6B80]")}><Minus className="w-5 h-5 flex-shrink-0 opacity-70" aria-hidden="true" /><span>{f.label}<span className="sr-only"> (not in this plan)</span></span></li>)}
          </ul>
        </div>
      )}
    </section>
  );
}
