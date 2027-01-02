"use client";

/**
 * The studio's plan status (owner only), read once for the whole app: the strip at the top, the locked page, the
 * account menu, Plan & billing and the checkout all follow this one answer, so they never say different things.
 *
 *  - A read that fails is not "no plan": what was known stays, `failed` says so, and it is tried again by itself.
 *  - Read again when something changed here (`refreshBilling`), in another tab, on coming back to the page, and every
 *    minute while a payment is being checked or the studio is locked: an accepted payment opens everything by itself.
 *  - Only the newest question counts.
 */
import { useEffect, useState, useSyncExternalStore } from "react";
import { apiFetch, API_URL as API, LOCKED_EVENT, OPEN_EVENT, READ_ONLY_EVENT, setStudioOpen, studioLocked } from "@/lib/api";
import type { BillingStatus } from "@/lib/billing";
import { askFor, isRec, type Read } from "@/lib/use-section";
import { whose } from "@/lib/saver";

const MODES = ["full", "trial", "grace", "read_only"];
export const readBillingStatus: Read<BillingStatus> = v => (isRec(v) && typeof v.status === "string" && isRec(v.access) && MODES.includes(String(v.access.mode)) && "pendingRequest" in v ? v as unknown as BillingStatus : null);

export type BillingNow = { data: BillingStatus | null; /** The last read did not come. */ failed: boolean; busy: boolean; /** When the question of `data` was asked. */ at: number };
let now: BillingNow = { data: null, failed: false, busy: false, at: 0 }, owner = "", turn = 0, tries = 0, askedAt = 0;
let asking: { stop: AbortController; done: Promise<BillingStatus | null> } | null = null;
let again: ReturnType<typeof setTimeout> | undefined;
const heard = new Set<() => void>();
const tell = (next: Partial<BillingNow>) => { now = { ...now, ...next }; heard.forEach(f => f()); };
const CHANGED = "sp_billing_changed", MINUTE = 60_000;

/** Asks now. null = it did not come (what was known stays in the store). */
export function refreshBilling(): Promise<BillingStatus | null> {
  const me = whose(), mine = ++turn, asked = askedAt = Date.now();
  if (me !== owner) { owner = me; tries = 0; tell({ data: null, failed: false, at: 0 }); } // somebody else is signed in now
  clearTimeout(again); again = undefined;
  asking?.stop.abort();
  const stop = new AbortController();
  const done = askFor(`${API}/billing/status`, readBillingStatus, stop).then(({ data }) => {
    if (mine !== turn) return asking?.done ?? now.data; // a newer question is on its way: its answer is the one
    asking = null;
    if (data) {
      tries = 0;
      // Said by the server just now: the whole app goes by it, also a page that was locked before.
      if (data.access.mode !== "read_only" && studioLocked()) setStudioOpen();
      tell({ data, failed: false, busy: false, at: asked });
    } else {
      tell({ failed: true, busy: false });
      if (heard.size) again = setTimeout(() => void refreshBilling(), [5_000, 15_000, 60_000][Math.min(tries++, 2)]);
    }
    return data;
  });
  asking = { stop, done };
  tell({ busy: true });
  return done;
}
/** Something about the plan was changed here: read it again, and let the other tabs do so too. */
export function billingChanged() {
  try { localStorage.setItem(CHANGED, String(Date.now())); } catch { /* private window */ }
  return refreshBilling();
}
/** Paying, being checked or locked: a change can come at any moment. */
const waits = () => now.failed || studioLocked() || !!now.data?.pendingRequest || now.data?.access.mode === "read_only";

function listen(f: () => void) {
  heard.add(f);
  if (heard.size === 1) start();
  return () => { heard.delete(f); if (!heard.size) stop?.(); };
}
let stop: (() => void) | undefined;
function start() {
  if (!asking && (!now.data || now.failed || whose() !== owner)) void refreshBilling();
  const back = () => { if (document.visibilityState === "visible" && !asking && Date.now() - now.at > (waits() ? 10_000 : 5 * MINUTE)) void refreshBilling(); };
  const other = (e: StorageEvent) => { if (e.key === CHANGED) void refreshBilling(); };
  // The API refused something because the plan ended: ask how it really stands.
  const refused = () => void refreshBilling();
  const online = () => { if (now.failed) void refreshBilling(); };
  const each = setInterval(() => { if (document.visibilityState === "visible" && waits() && !asking && !again) void refreshBilling(); }, MINUTE);
  document.addEventListener("visibilitychange", back); window.addEventListener("focus", back); window.addEventListener("storage", other); window.addEventListener("online", online);
  window.addEventListener(LOCKED_EVENT, refused); window.addEventListener(READ_ONLY_EVENT, refused);
  stop = () => {
    clearInterval(each); clearTimeout(again); again = undefined; stop = undefined;
    document.removeEventListener("visibilitychange", back); window.removeEventListener("focus", back); window.removeEventListener("storage", other); window.removeEventListener("online", online);
    window.removeEventListener(LOCKED_EVENT, refused); window.removeEventListener(READ_ONLY_EVENT, refused);
  };
}

const NOT_ASKED: BillingNow = { data: null, failed: false, busy: false, at: 0 }, never = () => () => {};
/** `on` false: this person may not see the plan, so nothing is asked. */
export function useBillingStatus(on = true): BillingNow {
  return useSyncExternalStore(on ? listen : never, () => (on ? now : NOT_ASKED), () => NOT_ASKED);
}
/** The same, asked again when this page opens: `fresh` is an answer to a question of this visit, not one from before. */
export function useFreshBilling(since: number): BillingNow & { fresh: BillingStatus | null } {
  const b = useBillingStatus();
  useEffect(() => { if (askedAt < since) void refreshBilling(); }, [since]);
  return { ...b, fresh: b.at >= since ? b.data : null };
}

const onLock = (f: () => void) => { window.addEventListener(LOCKED_EVENT, f); window.addEventListener(OPEN_EVENT, f); return () => { window.removeEventListener(LOCKED_EVENT, f); window.removeEventListener(OPEN_EVENT, f); }; };
/** Did the API refuse something because the studio is locked (and has not said since that it is open)? */
export const useLockedFlag = () => useSyncExternalStore(onLock, studioLocked, () => false);

/**
 * Managers and the team may not read the plan, only whether the studio is open: while it is locked that is asked
 * every minute and on coming back, so their screens open by themselves once the owner renewed.
 */
export function useTeamLock(on = true): boolean {
  const locked = useLockedFlag();
  useEffect(() => {
    if (!on || !locked) return;
    let live = true;
    const ask = () => void apiFetch(`${API}/auth/me`).then(r => (r.ok ? r.json() : null)).then((me: unknown) => { if (live && isRec(me) && me.locked === false) setStudioOpen(); }).catch(() => {});
    const look = () => { if (document.visibilityState === "visible") ask(); };
    const each = setInterval(look, MINUTE);
    document.addEventListener("visibilitychange", look);
    return () => { live = false; clearInterval(each); document.removeEventListener("visibilitychange", look); };
  }, [on, locked]);
  return locked;
}

/**
 * Is the studio locked (plan or trial ended, grace over)? The owner learns it from the plan status, everyone else
 * from the first thing the API refuses. `status` is null while it is not known.
 */
export function useStudioLock(isOwner: boolean) {
  const b = useBillingStatus(isOwner), refused = useTeamLock(!isOwner);
  return { locked: refused || b.data?.access.mode === "read_only", status: b.data, failed: b.failed };
}

/** A moment to compare answers with: only what was asked after the page opened counts as confirmed there. */
export const useOpenedAt = () => useState(() => Date.now())[0];
