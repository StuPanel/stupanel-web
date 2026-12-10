"use client";

/**
 * Settings → Studio setup: eight short steps for a new studio, one at a time (Faisal 2-DEC-2026).
 * A step counts as done when the owner presses Next on it, or by itself when its main
 * information is already there (name and phone, a logo, a way to get paid).
 * Every setting stays on its own page afterwards, so nothing here is the only way to change it.
 */
import { Check, ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PaneId } from "./_registry";
import type { Company, StudioSettings } from "./_ui";

export type SetupStepId = "details" | "look" | "types" | "pay" | "shifts" | "docs" | "delivery" | "messages";
export type SetupStep = { id: SetupStepId; title: string; sub: string; panes: PaneId[]; minutes: number };

export const SETUP: SetupStep[] = [
  { id: "details", title: "Studio details", sub: "Name, phone, address, currency and time zone", panes: ["general"], minutes: 2 },
  { id: "look", title: "Logo & look", sub: "Your logo on quotes, invoices and client pages", panes: ["branding"], minutes: 1 },
  { id: "types", title: "Program types", sub: "The kinds of programs you do and their days", panes: ["worktypes"], minutes: 2 },
  { id: "pay", title: "Payment accounts", sub: "bKash, Nagad, Rocket or bank — how clients pay you", panes: ["payment"], minutes: 2 },
  { id: "shifts", title: "Shifts & team pay", sub: "Shift times, and how your team is paid", panes: ["shifts", "team"], minutes: 3 },
  { id: "docs", title: "Quotes & invoices", sub: "Advance, how long a quote is valid, invoice look", panes: ["quotes", "invoices"], minutes: 2 },
  { id: "delivery", title: "Delivery & Google Drive", sub: "Connect Drive, and lock files while money is due", panes: ["delivery", "integrations"], minutes: 2 },
  { id: "messages", title: "Emails & reminders", sub: "Which emails go out, and payment reminders", panes: ["notifications", "reminders"], minutes: 1 },
];

/** Which steps are done: pressed Next on, or their main information is already filled in. */
export function setupDone(data: Company | null, studio: StudioSettings | null): Set<SetupStepId> {
  const done = new Set<SetupStepId>((studio?.setup?.done ?? []) as SetupStepId[]);
  const has = (v: unknown) => typeof v === "string" && v.trim().length > 0;
  if (data) {
    if (has(data.name) && has(data.phone)) done.add("details");
    if (has(data.logoUrl)) done.add("look");
    // Payment accounts shown to clients (the old single fields follow the same list).
    if ((Array.isArray(data.payAccounts) && data.payAccounts.length) || ["bkashNumber", "nagadNumber", "rocketNumber", "bankAccountNumber"].some(k => has(data[k]))) done.add("pay");
  }
  return done;
}

/** Panes that belong to a step still to do (marked “Not set” in the list). */
export function panesToDo(done: Set<SetupStepId>): Set<PaneId> {
  return new Set(SETUP.filter(s => !done.has(s.id)).flatMap(s => s.panes));
}

export function NotSet() {
  return <span className="text-[11px] font-bold text-[#8A4F00] bg-[#FCEFD6] rounded-full px-2 py-0.5 flex-shrink-0">Not set</span>;
}

/** The dark card: all eight steps, what is done, and the next one. */
export function SetupHome({ done, onOpen, onHide }: { done: Set<SetupStepId>; onOpen: (i: number) => void; onHide: () => void }) {
  const count = SETUP.filter(s => done.has(s.id)).length;
  const nextIdx = SETUP.findIndex(s => !done.has(s.id));
  const all = nextIdx < 0;
  const left = SETUP.filter(s => !done.has(s.id)).reduce((n, s) => n + s.minutes, 0);
  return (
    <div className="space-y-4">
      <section className="sp-rise relative overflow-hidden rounded-[26px] bg-[#16141D] text-white p-6 sm:p-9">
        <div aria-hidden="true" className="pointer-events-none absolute -right-28 -top-40 w-[460px] h-[460px] rounded-full"
          style={{ background: "radial-gradient(circle, rgba(233,194,122,.30), rgba(125,92,239,.18) 45%, transparent 70%)" }} />
        <div className="relative flex flex-col lg:flex-row lg:items-end gap-5 lg:justify-between">
          <div className="max-w-[620px]">
            <h1 className="text-[28px] sm:text-[34px] font-extrabold tracking-[-0.025em] leading-[1.1]">{all ? "Your studio is set up" : "Set up your studio"}</h1>
            <p className="mt-2.5 text-[15px] leading-relaxed text-white/70">
              {all
                ? "Every step is done. Change anything any time from the list of settings."
                : `Eight short steps, one at a time${left ? ` — about ${left} minutes left` : ""}. Every step can be changed later, and anything you skip keeps a sensible default.`}
            </p>
          </div>
          {!all && (
            <button onClick={() => onOpen(nextIdx)}
              className="h-12 px-6 rounded-full bg-white text-[#16141D] text-[15px] font-bold inline-flex items-center gap-2 self-start lg:self-auto flex-shrink-0 active:scale-[.97] transition-transform">
              {count ? "Continue" : "Start"}: {SETUP[nextIdx].title}<ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>
        <div className="relative mt-6 flex items-center gap-3.5">
          <div className="flex-1 grid grid-cols-8 gap-1.5" aria-hidden="true">
            {SETUP.map((s, i) => (
              <span key={s.id} className={cn("h-1.5 rounded-full transition-colors duration-500",
                done.has(s.id) ? "bg-[#E9C27A]" : i === nextIdx ? "bg-[#E9C27A]/45" : "bg-white/15")} />
            ))}
          </div>
          <span className="text-sm font-semibold text-[#E9C27A] tabular-nums">{count} of 8 done</span>
        </div>
        <ol className="relative mt-5 grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {SETUP.map((s, i) => {
            const ok = done.has(s.id), next = i === nextIdx;
            return (
              <li key={s.id}>
                <button onClick={() => onOpen(i)} style={{ animationDelay: `${120 + i * 45}ms` }}
                  className={cn("sp-rise w-full text-left flex items-center gap-3.5 p-3.5 rounded-[16px] border transition-colors",
                    next ? "bg-white/[.12] border-[#E9C27A]/55" : "bg-white/[.05] border-white/[.06] hover:bg-white/[.09]")}>
                  <span className={cn("w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 text-sm font-bold",
                    ok ? "bg-[#E9C27A] text-[#16141D]" : next ? "bg-white text-[#16141D]" : "bg-white/10 text-white/80")}>
                    {ok ? <Check className="w-4 h-4" strokeWidth={3} /> : i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-bold">{s.title}</span>
                    <span className="block text-[13px] text-white/60 leading-snug">{s.sub}</span>
                  </span>
                  <span className={cn("text-xs font-bold rounded-full px-2.5 py-1 flex-shrink-0",
                    ok ? "text-[#E9C27A] bg-[#E9C27A]/10" : next ? "text-[#16141D] bg-[#E9C27A]" : "text-white/70 bg-white/[.08]")}>
                    {ok ? "Done" : next ? "Next" : "Not set"}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </section>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {[
          ["Changes save by themselves", "Switches save at once, typed text when you leave the box. A small “Saved” shows at the top."],
          ["Look for “Not set”", "Pages that still need something from you are marked in the list of settings."],
          ["Search finds every option", "Type a word like “bKash”, “logo” or “reminder” to go straight to it."],
        ].map(([t, d], i) => (
          <div key={t} style={{ animationDelay: `${300 + i * 60}ms` }} className="sp-rise rounded-[20px] bg-white/85 border border-[#16141D]/[.06] p-5">
            <p className="text-[15px] font-bold text-[#17151F]">{t}</p>
            <p className="mt-1 text-sm leading-relaxed text-[#5E5A72]">{d}</p>
          </div>
        ))}
      </div>
      <div className="text-center">
        <button onClick={onHide} className="h-10 px-4 text-[13px] font-semibold text-[#6B6680] hover:text-[#17151F]">
          {all ? "Hide this guide" : "I'll set things up myself — hide this guide"}
        </button>
      </div>
    </div>
  );
}

/** The bar above a step: where you are in the eight. */
export function SetupBar({ idx, done, onExit }: { idx: number; done: Set<SetupStepId>; onExit: () => void }) {
  const s = SETUP[idx];
  return (
    <div className="mb-6 rounded-[20px] bg-white/85 border border-[#16141D]/[.06] p-3 sm:p-4 flex items-center gap-3 sm:gap-5">
      <button onClick={onExit} className="h-10 pl-1.5 pr-3 rounded-full inline-flex items-center gap-1 text-sm font-bold text-[#5B3FD0] hover:bg-[#EEE8FD] flex-shrink-0">
        <ChevronLeft className="w-5 h-5" /><span className="hidden sm:inline">Studio setup</span>
      </button>
      <div className="flex-1 min-w-0">
        <div className="flex justify-between text-[12.5px] font-semibold text-[#5E5A72]">
          <span>Step {idx + 1} of 8</span><span className="hidden sm:inline">About {s.minutes} minute{s.minutes > 1 ? "s" : ""}</span>
        </div>
        <ol className="mt-2 grid grid-cols-8 gap-1.5" aria-label="Setup steps">
          {SETUP.map((x, i) => (
            <li key={x.id} title={x.title} className="flex flex-col gap-1.5">
              <span className={cn("h-1.5 rounded-full transition-colors duration-500",
                i === idx ? "bg-[#16141D]" : done.has(x.id) ? "bg-[#1F8A5B]" : "bg-[#E6E2EE]")} />
              <span className={cn("hidden lg:block text-[11px] truncate", i === idx ? "font-bold text-[#17151F]" : "text-[#8A8599]")}>{x.title}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

/** Back, Skip and Next under a step. */
export function SetupFooter({ idx, onBack, onSkip, onNext, busy }: { idx: number; onBack: () => void; onSkip: () => void; onNext: () => void; busy?: boolean }) {
  const last = idx === SETUP.length - 1;
  return (
    <div className="mt-8 pt-5 border-t border-[#16141D]/[.06] flex flex-wrap items-center gap-2">
      {idx > 0 && (
        <button onClick={onBack} className="h-12 px-4 rounded-full inline-flex items-center gap-1.5 text-[14.5px] font-bold text-[#5E5A72] bg-white/70 hover:bg-white">
          <ChevronLeft className="w-4 h-4" /><span className="hidden sm:inline">Back: {SETUP[idx - 1].title}</span><span className="sm:hidden">Back</span>
        </button>
      )}
      <span className="flex-1" />
      <button onClick={onSkip} className="h-12 px-4 rounded-full text-[14.5px] font-bold text-[#5B3FD0] hover:bg-[#EEE8FD]">Skip for now</button>
      <button onClick={onNext} disabled={busy}
        className="h-12 px-6 rounded-full inline-flex items-center gap-2 text-[14.5px] font-bold text-white bg-[#16141D] disabled:opacity-60 active:scale-[.97] transition-transform">
        {last ? <><Sparkles className="w-4 h-4" />Finish setup</> : <>Next: {SETUP[idx + 1].title}<ChevronRight className="w-4 h-4" /></>}
      </button>
    </div>
  );
}
