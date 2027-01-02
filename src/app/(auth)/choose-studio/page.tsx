"use client";

/**
 * After "Continue with Google" for someone in several studios: pick one.
 * The ticket is short-lived and only opens the studios it lists.
 */
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, RotateCw } from "lucide-react";
import { StudioList } from "@/components/studio-list";
import { enterSession, fromLink, isSession, postPublic, takeAfterLogin, type Session, type StudioCard } from "@/lib/studio-session";

type TicketInfo = { studios: StudioCard[] };

function Chooser() {
  // Null until the page is in the browser (the part after the # is only known there).
  const [link, setLink] = useState<string | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the address is only readable after mount
  useEffect(() => { setLink(fromLink("ticket")); }, []);
  const ticket = link ?? "";
  const [info, setInfo] = useState<TicketInfo | null>(null);
  const [failed, setError] = useState("");
  const error = failed || (ticket || link === null ? "" : "This sign-in link has expired. Please sign in again.");
  const [busy, setBusy] = useState<string | null>(null);
  /** The list did not come, but the link is still good: it can be asked for again. */
  const [again, setAgain] = useState(false);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    if (!ticket) return;
    let live = true;
    postPublic<TicketInfo>("/auth/ticket-studios", { ticket }, { good: d => Array.isArray((d as TicketInfo | null)?.studios), lost: "Your studios did not load. Check your internet and try again." }).then(r => {
      if (!live) return;
      if (r.ok) setInfo(r.data); else { setError(r.error); setAgain(r.lost || r.status === 429); }
    });
    return () => { live = false; };
  }, [ticket, tries]);

  async function pick(s: StudioCard) {
    if (busy) return;
    setBusy(s.userId); setError("");
    const r = await postPublic<Session>("/auth/choose-studio", { ticket, userId: s.userId }, { good: isSession, lost: `${s.name} did not open: no answer came. Tap it again.` });
    if (!r.ok) { setBusy(null); setError(r.error); return; }
    enterSession(r.data, takeAfterLogin());
  }

  return (
    <div>
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-[#17151F]">Choose a studio</h2>
        <p className="text-[#6B6680] mt-1 text-sm">You work with more than one studio. You can switch any time from the studio name.</p>
      </div>
      {error && <div role="alert" className="mb-4 px-4 py-3 rounded-lg bg-[#FEF5F7] border border-[#F6CFD8] text-[#C2304F] text-sm">{error}</div>}
      {!info && again && error && <button type="button" onClick={() => { setError(""); setAgain(false); setTries(n => n + 1); }} className="mb-2 h-11 px-5 rounded-full bg-[#F1EFF6] text-[#17151F] text-sm font-semibold inline-flex items-center gap-2"><RotateCw className="w-4 h-4" />Try again</button>}
      {info ? <StudioList studios={info.studios} busyId={busy} onPick={pick} />
        : !error && <div className="py-10 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-[#7D5CEF]" /></div>}
      <Link href="/login" className="block mt-6 text-sm font-semibold text-[#7D5CEF] hover:text-[#5B3FD0]">← Back to sign in</Link>
    </div>
  );
}

export default function ChooseStudioPage() {
  return <Suspense fallback={null}><Chooser /></Suspense>;
}
