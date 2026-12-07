"use client";
/**
 * Two small helpers for "your plan does not have this":
 * - NotInPlan: a page the studio's plan leaves out, opened by its address or an old link. Says what the page does,
 *   which plan has it, and leads to Plan & billing. (The side menu already shows a lock on these pages.)
 * - PlanLimitPrompt: the plan's limit was reached while adding something (a team member, a client, a program):
 *   one dialog that says so and offers the plans.
 */
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, BookImage, Globe, Images, Lock, Music, ScanFace } from "lucide-react";
import { apiFetch, API_URL, PLAN_LIMIT_EVENT } from "@/lib/api";
import { PLAN_KEY } from "@/lib/studio-menu";
import { askConfirm, notify } from "@/components/feedback";

const PAGES: Record<string, { name: string; does: string; icon: React.ComponentType<{ className?: string }> }> = {
  "/photo-selection": { name: "Photo Selection", does: "Your client opens a link and chooses the photos for the album. No more lists of photo numbers.", icon: Images },
  "/album-studio": { name: "Album Studio", does: "Design the album from the photos your client chose, and send it to them to approve.", icon: BookImage },
  "/face-search": { name: "AI Face Search", does: "Guests take a selfie and get their own photos from the program in seconds.", icon: ScanFace },
  "/music-selection": { name: "Music Selection", does: "Your client chooses the songs for each video from the songs you allow.", icon: Music },
  "/music": { name: "Music Library", does: "Your client chooses the songs for their video from your library.", icon: Music },
  "/website": { name: "Studio website", does: "Your own website with your work, your packages and a booking form.", icon: Globe },
};

type Plan = { name: string; priceMonthly: number; features: { featureKey: string }[] };

export function NotInPlan({ href, canPay }: { href: string; canPay: boolean }) {
  const page = PAGES[href] ?? { name: "This page", does: "", icon: Lock };
  const [plan, setPlan] = useState<Plan | null>(null);

  // The cheapest plan that has it (only the people who can open Plan & billing may ask).
  useEffect(() => {
    if (!canPay) return;
    let off = false;
    apiFetch(`${API_URL}/billing/plans`).then(r => (r.ok ? r.json() : null)).then((d: { plans?: Plan[] } | null) => {
      const need = PLAN_KEY[href] ?? [];
      const has = (d?.plans ?? []).filter(p => need.every(k => p.features.some(f => f.featureKey === k))).sort((a, b) => a.priceMonthly - b.priceMonthly)[0];
      if (!off && has) setPlan(has);
    }).catch(() => null);
    return () => { off = true; };
  }, [href, canPay]);

  const Icon = page.icon;
  return (
    <div className="max-w-[640px] mx-auto py-4 sm:py-10">
      <section className="rounded-[28px] bg-white border border-[#E3DFEC] px-6 sm:px-10 py-8 sm:py-10 shadow-[0_24px_60px_-36px_rgba(40,28,96,.45)]">
        <div className="relative w-14 h-14 rounded-2xl bg-[#EEE8FD] text-[#7D5CEF] flex items-center justify-center">
          <Icon className="w-6 h-6" />
          <span className="absolute -right-1.5 -bottom-1.5 w-6 h-6 rounded-full bg-white border border-[#E3DFEC] text-[#6B6680] flex items-center justify-center"><Lock className="w-3 h-3" /></span>
        </div>
        <h1 className="mt-5 text-[24px] sm:text-[28px] leading-tight font-extrabold tracking-[-0.02em] text-[#17151F]">{page.name} is not in your plan</h1>
        {page.does && <p className="mt-3 text-[15.5px] leading-relaxed text-[#4A4658]">{page.does}</p>}
        <p className="mt-3 text-[15px] leading-relaxed text-[#4A4658]">
          {canPay
            ? plan ? <>It comes with the <b className="text-[#17151F]">{plan.name}</b> plan (৳{plan.priceMonthly.toLocaleString("en-IN")} a month). Move to it and {page.name} opens at once. Nothing you have made is lost.</>
              : <>Move to a plan that has it and it opens at once. Nothing you have made is lost.</>
            : <>Ask the studio owner to change the plan. It opens as soon as they do.</>}
        </p>
        {canPay && (
          <Link href="/billing#plans" className="mt-6 h-[52px] px-7 rounded-full bg-[#7D5CEF] hover:bg-[#6B4BDD] text-white text-[16px] font-bold inline-flex items-center justify-center gap-2">
            See plans<ArrowRight className="w-5 h-5" />
          </Link>
        )}
      </section>
    </div>
  );
}

/** "Team member limit reached. Your plan allows 5 members. Please upgrade." → the first two sentences. */
const tidy = (m: string) => m.replace(/\s*Please upgrade\.?\s*$/i, "").replace(/bookings\/month/g, "programs a month").replace(/\bbooking limit\b/i, "program limit").trim();

export function PlanLimitPrompt({ canPay }: { canPay: boolean }) {
  const router = useRouter();
  const open = useRef(false);
  useEffect(() => {
    const on = async (e: Event) => {
      const msg = tidy(String((e as CustomEvent).detail ?? ""));
      if (open.current || !msg) return; // one dialog at a time
      if (!canPay) { notify(`${msg} Ask the studio owner to change the plan.`, { error: true }); return; }
      open.current = true;
      const go = await askConfirm({
        title: "Your plan's limit is reached",
        message: `${msg}${/free trial/i.test(msg) ? " Choose a plan to add more." : " Move to a bigger plan to add more."} Nothing you have made is lost.`,
        confirmLabel: "See plans", cancelLabel: "Not now",
      });
      open.current = false;
      if (go) router.push("/billing#plans");
    };
    window.addEventListener(PLAN_LIMIT_EVENT, on);
    return () => window.removeEventListener(PLAN_LIMIT_EVENT, on);
  }, [canPay, router]);
  return null;
}
