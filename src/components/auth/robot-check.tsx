"use client";
/**
 * "Not a robot" on Create account (Cloudflare Turnstile, no puzzles). The API says whether it is on; without it
 * nothing is shown. `onToken` gets the answer to send along, or "" while there is none (a token works once).
 * When the check does not load or stops, it says so and can be started again; the form waits for it either way.
 */
import { useEffect, useRef, useState } from "react";
import { RotateCw } from "lucide-react";

type Turnstile = { render: (el: HTMLElement, o: Record<string, unknown>) => string | undefined; remove: (id: string) => void };
const win = () => window as unknown as { turnstile?: Turnstile };
const SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
/** How long the check may take to load before it is called a failure. */
const TOO_LONG = 20_000;
let script: Promise<void> | null = null;
function load() {
  if (win().turnstile) return Promise.resolve();
  script ??= new Promise<void>((done, fail) => {
    const s = document.createElement("script");
    const no = () => { clearTimeout(late); script = null; s.remove(); fail(new Error("blocked")); };
    const late = setTimeout(no, TOO_LONG);
    s.src = SRC; s.async = true; s.onerror = no;
    s.onload = () => { if (!win().turnstile) return no(); clearTimeout(late); done(); };
    document.head.appendChild(s);
  });
  return script;
}

export function RobotCheck({ siteKey, onToken }: { siteKey: string; onToken: (t: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const tell = useRef(onToken);
  const [failed, setFailed] = useState<"" | "load" | "check">("");
  const [tries, setTries] = useState(0);
  useEffect(() => { tell.current = onToken; }, [onToken]);
  useEffect(() => {
    let id: string | undefined, gone = false;
    const no = (why: "load" | "check") => { if (gone) return; tell.current(""); setFailed(why); };
    load().then(() => {
      if (gone || !box.current) return;
      id = win().turnstile!.render(box.current, {
        sitekey: siteKey, theme: "light", size: "flexible", action: "signup",
        // It may still pass by itself after a trouble: then all is well.
        callback: (token: string) => { if (gone) return; setFailed(""); tell.current(token); },
        "expired-callback": () => { if (!gone) tell.current(""); },
        "timeout-callback": () => no("check"),
        "unsupported-callback": () => no("check"),
        "error-callback": () => { no("check"); return true; },
      });
      if (!id) no("check");
    }).catch(() => no("load"));
    return () => { gone = true; tell.current(""); if (id) try { win().turnstile?.remove(id); } catch { /* it is gone already */ } };
  }, [siteKey, tries]);
  return (
    <div>
      <div key={tries} ref={box} className={failed === "load" ? undefined : "min-h-[65px]"} />
      {failed && (
        <div role="alert" className="mt-1 rounded-lg bg-[#FFF6E5] text-[#5C3D00] px-4 py-3 text-[13px] leading-5">
          <p>{failed === "load" ? <>The &quot;not a robot&quot; check did not load. Turn off your ad blocker for this page or check your internet.</> : <>The &quot;not a robot&quot; check did not finish.</>} What you typed stays.</p>
          <button type="button" onClick={() => { setFailed(""); setTries(n => n + 1); }} className="mt-2 h-10 px-4 rounded-full bg-white font-semibold inline-flex items-center gap-2"><RotateCw className="w-4 h-4" aria-hidden />Start the check again</button>
        </div>
      )}
    </div>
  );
}
