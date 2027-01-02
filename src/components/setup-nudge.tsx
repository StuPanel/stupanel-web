"use client";

/**
 * After signing in, a studio owner whose Studio setup is not finished sees this once (Faisal 2-DEC-2026):
 * how far setup is, the steps still to do, Continue (straight to the next step) or Skip for now.
 * Skipped, it comes back on the next sign-in; finished or hidden in Settings, never again.
 */
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { API_URL as API } from "@/lib/api";
import { askFor, isRec } from "@/lib/use-section";
import { useAuth } from "@/context/auth-context";
import { SETUP, setupDone } from "@/app/(app)/settings/_setup";
import { useBackClose } from "@/lib/back-stack";
import { cn } from "@/lib/utils";

/** Saved at every sign-in (lib/studio-session, auth/callback); the reminder shows once per value. */
export const SIGN_IN_KEY = "sp_signin_at";
const SEEN_KEY = "sp_setup_nudge_seen";
const R = 32, LEN = 2 * Math.PI * R;
/** After a check that did not come: how long to wait for each new try. Then never again in this visit. */
const RETRY = [5_000, 20_000, 60_000];
const quiet = ["/settings", "/onboarding", "/billing", "/support"];

const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private window */ } };

export function SetupNudge({ locked }: { locked?: boolean }) {
  const { user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [state, setState] = useState<{ studio: string; done: Set<string> } | null>(null);
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [fill, setFill] = useState(0); // 0 → the share done, once open
  const [shown, setShown] = useState(0); // the number counting up
  const box = useRef<HTMLElement>(null);
  /** The studio said how far its setup is (or that it is finished or hidden): that is asked once per visit. */
  const checked = useRef(false);
  const asking = useRef(false), fails = useRef(0), at = useRef(pathname);
  const [again, setAgain] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => { at.current = pathname; }, [pathname]);
  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    if (checked.current || asking.current || fails.current > RETRY.length || !user || user.role !== "owner" || locked) return;
    if (quiet.some(p => pathname.startsWith(p))) return;
    const signIn = read(SIGN_IN_KEY) ?? "before";
    if (read(SEEN_KEY) === signIn) return;
    asking.current = true; clearTimeout(timer.current);
    const one = (path: string) => askFor<Record<string, unknown>>(`${API}${path}`, v => (isRec(v) ? v : null), new AbortController()).then(x => x.data);
    void Promise.all([one("/companies/me"), one("/companies/settings")]).then(([company, settings]) => {
      asking.current = false;
      if (!company || !settings) {
        // It did not come: a few more times, with more and more time between, while this person is signed in.
        const wait = RETRY[fails.current++];
        if (wait) timer.current = setTimeout(() => { if (read("access_token")) setAgain(n => n + 1); }, wait);
        return;
      }
      // They moved to a page where it must not come up (or signed in again): the next page asks.
      if (quiet.some(p => at.current.startsWith(p)) || (read(SIGN_IN_KEY) ?? "before") !== signIn) return;
      checked.current = true;
      if ((settings.setup as { hidden?: boolean } | undefined)?.hidden) return;
      const done = setupDone(company as Parameters<typeof setupDone>[0], settings as Parameters<typeof setupDone>[1]) as Set<string>;
      if (SETUP.every(s => done.has(s.id))) return;
      setState({ studio: typeof company.name === "string" && company.name ? company.name : "your studio", done });
      setOpen(true);
    });
  }, [user, locked, pathname, again]);

  const count = state ? SETUP.filter(s => state.done.has(s.id)).length : 0;

  // The ring fills from zero and the number counts up, a moment after the card arrives.
  useEffect(() => {
    if (!open) return;
    box.current?.focus({ preventScroll: true }); // keyboard starts inside the card, without a ring on its button
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (still) { setFill(count / 8); setShown(count); return; }
    const t = setTimeout(() => setFill(count / 8), 380);
    let raf = 0; const start = performance.now() + 380;
    const tick = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - start) / 900));
      setShown(Math.round(count * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { clearTimeout(t); cancelAnimationFrame(raf); };
  }, [open, count]);

  function close(then?: () => void) {
    write(SEEN_KEY, read(SIGN_IN_KEY) ?? "before");
    setLeaving(true);
    setTimeout(() => { setOpen(false); setLeaving(false); then?.(); }, 260);
  }
  useBackClose(open && !leaving, () => close());
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!open || !state) return null;
  const left = SETUP.map((s, i) => ({ ...s, i })).filter(s => !state.done.has(s.id));
  const next = left[0];
  const minutes = left.reduce((n, s) => n + s.minutes, 0);
  const more = left.slice(3);

  return (
    <div className="fixed inset-0 z-[80] flex items-end md:items-center justify-center" role="presentation">
      <div onClick={() => close()} aria-hidden="true"
        className={cn("absolute inset-0 bg-[#16141D]/45 backdrop-blur-[6px] transition-opacity duration-300", leaving ? "opacity-0" : "sp-nudge-fade")} />
      <section ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="sp-nudge-title"
        className={cn("outline-none relative w-full md:w-[560px] md:mx-4 overflow-hidden rounded-t-[26px] md:rounded-[28px] shadow-[0_40px_90px_-30px_rgba(22,20,29,.6)]",
          leaving ? "sp-nudge-out" : "sp-nudge-in")}>
        <div className="relative overflow-hidden bg-[#16141D] text-white px-5 pt-8 pb-6 md:px-8 md:pt-8 md:pb-7 flex items-center gap-5">
          <span aria-hidden="true" className="sp-drift pointer-events-none absolute -right-28 -top-36 w-[380px] h-[380px] rounded-full"
            style={{ background: "radial-gradient(circle, rgba(233,194,122,.34), rgba(125,92,239,.22) 45%, transparent 70%)" }} />
          <span aria-hidden="true" className="md:hidden absolute top-2.5 left-1/2 -translate-x-1/2 w-10 h-1 rounded-full bg-white/25" />
          <div className="relative w-[84px] h-[84px] flex-shrink-0">
            <svg width="84" height="84" viewBox="0 0 84 84" role="img" aria-label={`${count} of 8 steps done`}>
              <circle cx="42" cy="42" r={R} fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="8" />
              <circle cx="42" cy="42" r={R} fill="none" stroke="#E9C27A" strokeWidth="8" strokeLinecap="round"
                strokeDasharray={LEN} strokeDashoffset={LEN * (1 - fill)} transform="rotate(-90 42 42)"
                style={{ transition: "stroke-dashoffset 900ms cubic-bezier(.3,.8,.3,1)" }} />
            </svg>
            <span className="absolute inset-0 flex flex-col items-center justify-center leading-none">
              <span className="text-[22px] font-extrabold tabular-nums">{shown}/8</span>
              <span className="text-[10.5px] text-white/60 mt-1">done</span>
            </span>
          </div>
          <div className="relative min-w-0 sp-rise" style={{ animationDelay: "160ms" }}>
            <h2 id="sp-nudge-title" className="text-[21px] md:text-[24px] font-extrabold tracking-[-0.02em] leading-[1.15]">Let’s finish setting up {state.studio}</h2>
            <p className="mt-1.5 text-[14.5px] leading-relaxed text-white/70">
              {left.length} short step{left.length > 1 ? "s" : ""} left, about {minutes} minute{minutes > 1 ? "s" : ""}.
              {left.some(s => s.id === "pay") ? " Some things clients see are still empty, like how they pay you." : " Your studio works better with these in place."}
            </p>
          </div>
        </div>

        <div className="bg-white px-4 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:px-6 md:pt-5 md:pb-5">
          <p className="text-[12.5px] font-bold text-[#8A8599] px-1 pb-2">Still to do</p>
          <ul className="space-y-1.5">
            {left.slice(0, 3).map((s, n) => (
              <li key={s.id} style={{ animationDelay: `${300 + n * 80}ms` }}
                className={cn("sp-rise flex items-center gap-3 p-3 rounded-[14px] border",
                  n === 0 ? "bg-[#F6F2FF] border-[#E2D9FF]" : "border-[#F0EDF5]")}>
                <span className={cn("w-[30px] h-[30px] rounded-full flex items-center justify-center text-[13px] font-bold flex-shrink-0",
                  n === 0 ? "bg-[#7D5CEF] text-white" : "bg-[#F1EFF6] text-[#4A4658]")}>{s.i + 1}</span>
                <span className="flex-1 min-w-0">
                  <span className="block text-[15px] font-bold text-[#17151F]">{s.title}</span>
                  <span className="block text-[12.5px] text-[#6B6680] truncate">{s.sub}</span>
                </span>
                {n === 0 && <span className="sp-pop text-xs font-bold text-[#16141D] bg-[#E9C27A] rounded-full px-2.5 py-1 flex-shrink-0" style={{ animationDelay: "620ms" }}>Next</span>}
              </li>
            ))}
          </ul>
          {more.length > 0 && (
            <p className="sp-rise text-[13px] text-[#6B6680] px-1 pt-2" style={{ animationDelay: `${300 + 3 * 80}ms` }}>
              and {more.length} more: {more.map(s => s.title).join(", ")}
            </p>
          )}
          <div className="sp-rise mt-4 flex flex-col md:flex-row-reverse gap-1.5 md:gap-2" style={{ animationDelay: "560ms" }}>
            <button onClick={() => close(() => router.push(`/settings?pane=setup&step=${next.i + 1}`))}
              className="h-[50px] md:flex-1 px-6 rounded-full bg-[#16141D] text-white text-[15px] font-bold inline-flex items-center justify-center gap-2 active:scale-[.97] transition-transform focus-visible:ring-4 focus-visible:ring-[#7D5CEF]/30 outline-none">
              Continue setup<ChevronRight className="w-4 h-4" />
            </button>
            <button onClick={() => close()} className="h-[50px] px-6 rounded-full text-[15px] font-bold text-[#5E5A72] hover:bg-[#F5F3FA]">Skip for now</button>
          </div>
          <p className="text-center text-[12.5px] text-[#8A8599] mt-1.5">We will remind you the next time you sign in.</p>
        </div>
      </section>
    </div>
  );
}
