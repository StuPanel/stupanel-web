"use client";

/**
 * The studio name and logo in the sidebar. For someone in several studios (or with an
 * invite waiting) it opens "Your studios": switch with one tap, accept or decline invites.
 */
import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { ChevronsUpDown, Loader2, Plus, X } from "lucide-react";
import { StudioLogo } from "@/components/studio-logo";
import { InviteList, StudioList } from "@/components/studio-list";
import { notify } from "@/components/feedback";
import { NotFresh, NotLoaded } from "@/components/ui/section-state";
import { API_URL as API } from "@/lib/api";
import { askFor, isRec, type Read } from "@/lib/use-section";
import { sendJson, whose } from "@/lib/saver";
import { saidNo } from "@/lib/open-send";
import { went, whyNot } from "@/lib/confirmed";
import { enterSession, isSession, type StudioCard, type StudioInvite } from "@/lib/studio-session";
import { cn } from "@/lib/utils";

type Mine = { currentUserId: string; studios: StudioCard[]; invites: StudioInvite[]; canOpenOwn?: boolean };

const isCard = (x: unknown) => isRec(x) && typeof x.userId === "string" && typeof x.name === "string";
const readMine: Read<Mine> = v => (isRec(v) && typeof v.currentUserId === "string" && Array.isArray(v.studios) && v.studios.every(isCard) && Array.isArray(v.invites) && v.invites.every(isCard) ? v as unknown as Mine : null);

/**
 * One list for every place that shows it (the menu of a computer, of a phone), for the person signed in now. Only the
 * newest answer counts; one that did not come leaves what was there and says so. It is never kept as "one studio".
 */
type Kept = { of: string; mine: Mine | null; failed: boolean; busy: boolean; at: number };
const NONE: Kept = { of: "", mine: null, failed: false, busy: true, at: 0 };
let kept = NONE, turn = 0;
const heard = new Set<() => void>();
const say = (x: Partial<Kept>) => { kept = { ...kept, ...x }; heard.forEach(f => f()); };
const listen = (f: () => void) => { heard.add(f); return () => { heard.delete(f); }; };
async function look(): Promise<Mine | null> {
  const of = whose(), my = ++turn;
  say(kept.of === of ? { busy: true } : { ...NONE, of });
  const { data } = await askFor(`${API}/auth/studios`, readMine, new AbortController());
  if (my !== turn) return null;
  say({ busy: false, failed: !data, at: Date.now(), ...(data ? { mine: data } : {}) });
  return data;
}
/** Looking back at the page asks again, but not at every glance. */
const FRESH = 60_000;

export function StudioSwitcher({ name, logo, sub, compact, onOpen }: {
  /** What the app already knows (shown at once, before the list loads). */
  name: string; logo?: string | null; sub?: string; compact?: boolean;
  /** e.g. close the phone menu */
  onOpen?: () => void;
}) {
  const now = useSyncExternalStore(listen, () => kept, () => NONE), { mine, failed } = now;
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (kept.of !== whose() || (!kept.mine && !kept.busy)) void look();
    const back = () => { if (document.visibilityState === "visible" && !kept.busy && (kept.failed || Date.now() - kept.at > FRESH)) void look(); };
    window.addEventListener("focus", back); document.addEventListener("visibilitychange", back);
    return () => { window.removeEventListener("focus", back); document.removeEventListener("visibilitychange", back); };
  }, []);

  const current = mine?.studios.find(s => s.userId === mine.currentUserId);
  const others = (mine?.studios.length ?? 1) > 1;
  const invites = mine?.invites.length ?? 0;
  const own = !!mine?.canOpenOwn;
  /** Not known if there is more than this studio: the window opens to try again. */
  const unknown = !mine && failed;
  const canOpen = others || invites > 0 || own || unknown;
  const shownName = current?.name || name || "Your studio";
  const shownLogo = current?.logoUrl ?? logo;

  async function pick(s: StudioCard) {
    if (busy) return;
    setBusy(s.userId);
    const r = await sendJson("POST", "/auth/switch-studio", { userId: s.userId }, undefined, {}, true);
    if (went(r) && isSession(r.data)) { enterSession(r.data); return; }
    setBusy(null); notify(whyNot(r, `${s.name} did not open: no answer came. Tap it again.`), { error: true });
    if (r.status) void look();
  }

  async function answer(inv: StudioInvite, accept: boolean) {
    if (busy) return;
    setBusy(inv.userId);
    const r = await sendJson("POST", `/auth/my-invites/${inv.userId}/${accept ? "accept" : "decline"}`, {}), ok = went(r);
    // Confirmed: the invite goes from the list at once, also when the list can't be read again just now.
    if (ok && kept.mine) say({ mine: { ...kept.mine, invites: kept.mine.invites.filter(i => i.userId !== inv.userId), studios: accept && !kept.mine.studios.some(s => s.userId === inv.userId) ? [...kept.mine.studios, { userId: inv.userId, companyId: inv.companyId, name: inv.name, logoUrl: inv.logoUrl, role: inv.role, isOwner: inv.isOwner }] : kept.mine.studios } });
    const list = await look();
    setBusy(null);
    const joined = `You joined ${inv.name}. Tap it to open.`, declined = `Invite from ${inv.name} declined`;
    if (ok) return notify(accept ? joined : declined);
    // No clear answer: the list says how it is.
    if (!saidNo(r.status) && list && !list.invites.some(i => i.userId === inv.userId)) {
      const inIt = list.studios.some(s => s.userId === inv.userId);
      if (inIt === accept) return notify(accept ? joined : declined);
    }
    notify(whyNot(r, list ? "No answer came, and the invite is still waiting. Try again." : "No answer came, so it may or may not be answered. Load the list again to see."), { error: true });
  }

  const card = (
    <span className={cn("flex items-center rounded-xl bg-[#F7F5FB] border border-[#F1EFF6] text-left w-full",
      compact ? "p-1.5 justify-center" : "gap-2.5 p-2", canOpen && "hover:border-[#CFC2F8] transition-colors")}>
      <span className="relative">
        <StudioLogo url={shownLogo} name={shownName} size={32} className="rounded-lg" />
        {invites > 0 && <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-[#7D5CEF] ring-2 ring-white" aria-hidden />}
      </span>
      {!compact && (
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-semibold text-[#17151F] truncate leading-tight">{shownName}</span>
          <span className="block text-xs text-[#6B6680] leading-tight mt-0.5 truncate">
            {unknown ? "Your studios did not load" : invites > 0 ? `${invites} invite${invites > 1 ? "s" : ""} waiting` : others ? "Switch studio" : sub}
          </span>
        </span>
      )}
      {!compact && canOpen && <ChevronsUpDown className="w-4 h-4 text-[#8A8599] flex-shrink-0" />}
    </span>
  );

  if (!canOpen) return card;

  return (
    <>
      <button type="button" onClick={() => { onOpen?.(); setOpen(true); if (!kept.busy) void look(); }} title={compact ? `${shownName} — switch studio` : undefined}
        aria-haspopup="dialog" aria-label={`${shownName}. Switch studio`} className="w-full rounded-xl">
        {card}
      </button>
      {open && createPortal(
        <>
          <div className="sp-backdrop z-[80]" onClick={() => !busy && setOpen(false)} />
          <div className="fixed inset-0 z-[81] flex items-end sm:items-center justify-center sm:p-4 pointer-events-none">
            <div role="dialog" aria-modal="true" aria-labelledby="studios-title"
              className="sp-modal pointer-events-auto w-full sm:max-w-md max-h-[85vh] overflow-y-auto p-5 sm:p-6 rounded-b-none sm:rounded-b-[28px] pb-[max(env(safe-area-inset-bottom),20px)]">
              <div className="flex items-start justify-between gap-3 mb-4">
                <div>
                  <h2 id="studios-title" className="text-lg font-bold text-[#17151F]">Your studios</h2>
                  <p className="text-[13px] text-[#6B6680]">One login for all of them. Each studio sees only its own work.</p>
                </div>
                <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="w-9 h-9 rounded-full flex items-center justify-center text-[#6B6680] hover:bg-[#F5F3FA] flex-shrink-0"><X className="w-4 h-4" /></button>
              </div>
              {failed && mine && <NotFresh className="mb-3" what="Your studios could not be read again. What you see is from before." onRetry={() => void look()} busy={now.busy} />}
              {!mine ? (failed && !now.busy ? <NotLoaded what="Your studios did not load, so we can't say if you have others or an invite waiting." onRetry={() => void look()} />
                : <div role="status" aria-label="Loading" className="py-8 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-[#7D5CEF]" /></div>) : <>
              <StudioList studios={mine.studios} currentUserId={mine.currentUserId} busyId={busy} onPick={pick} />
              <InviteList invites={mine.invites} busyId={busy} onAnswer={answer} />
              </>}
              {own && (
                <Link href="/own-studio" className="mt-3 w-full flex items-center gap-3 p-3 rounded-2xl border border-dashed border-[#CFC2F8] hover:bg-[#F7F4FE] transition-colors">
                  <span className="w-10 h-10 rounded-xl bg-[#EEE8FD] text-[#5B3FD0] flex items-center justify-center flex-shrink-0"><Plus className="w-5 h-5" /></span>
                  <span className="min-w-0">
                    <span className="block text-[15px] font-semibold text-[#17151F]">Open my own studio</span>
                    <span className="block text-[13px] text-[#6B6680]">Same login. 30 days free.</span>
                  </span>
                </Link>
              )}
            </div>
          </div>
        </>,
        document.body,
      )}
    </>
  );
}
