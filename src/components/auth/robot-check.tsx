"use client";
/**
 * "Not a robot" on Create account (Cloudflare Turnstile, no puzzles). The API says whether it is on; without it
 * nothing is shown. `onToken` gets the answer to send along, or "" while there is none (a token works once).
 */
import { useEffect, useRef, useState } from "react";

type Turnstile = { render: (el: HTMLElement, o: Record<string, unknown>) => string; remove: (id: string) => void };
const win = () => window as unknown as { turnstile?: Turnstile };
const SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let script: Promise<void> | null = null;
function load() {
  script ??= new Promise<void>((done, fail) => {
    const s = document.createElement("script");
    s.src = SRC; s.async = true; s.onload = () => done();
    s.onerror = () => { script = null; s.remove(); fail(new Error("blocked")); };
    document.head.appendChild(s);
  });
  return script;
}

export function RobotCheck({ siteKey, onToken }: { siteKey: string; onToken: (t: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const tell = useRef(onToken);
  const [blocked, setBlocked] = useState(false);
  useEffect(() => { tell.current = onToken; }, [onToken]);
  useEffect(() => {
    let id: string | undefined, gone = false;
    load().then(() => {
      const t = win().turnstile;
      if (gone || !box.current || !t) return;
      id = t.render(box.current, {
        sitekey: siteKey, theme: "light", size: "flexible", action: "signup",
        callback: (token: string) => tell.current(token),
        "expired-callback": () => tell.current(""),
        "error-callback": () => { tell.current(""); return false; },
      });
    }).catch(() => { if (!gone) setBlocked(true); });
    return () => { gone = true; tell.current(""); if (id) win().turnstile?.remove(id); };
  }, [siteKey]);
  return (
    <div>
      <div ref={box} className="min-h-[65px]" />
      {blocked && <p role="alert" className="text-[13px] text-[#C2304F]">The &quot;not a robot&quot; check did not load. Turn off your ad blocker for this page or check your internet, then refresh.</p>}
    </div>
  );
}
