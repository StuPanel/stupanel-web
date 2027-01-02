import { setAccessTokenCookie, clearAccessTokenCookie } from "./auth-cookie";

export const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/v1";
export const WS_URL = process.env.NEXT_PUBLIC_WS_URL || "http://localhost:3001";

const BASE = API_URL;

/** Fired when the API refuses a change because the studio's plan has ended (view-only mode). */
export const READ_ONLY_EVENT = "stupanel:read-only";
/**
 * Fired when the API refuses to show something because the studio is locked (its plan or trial ended and it did
 * not renew: only the totals page, Plan & billing and Support work). The app then shows the locked page.
 */
export const LOCKED_EVENT = "stupanel:locked";
/** Fired when the API refuses to add something because the plan's limit is reached (detail = the API's sentence). */
export const PLAN_LIMIT_EVENT = "stupanel:plan-limit";
/** Fired when the change was made but its email could not be sent (detail = { to, reason }). */
export const EMAIL_PROBLEM_EVENT = "stupanel:email-problem";
function tellEmailProblem(v: string) {
  try { window.dispatchEvent(new CustomEvent(EMAIL_PROBLEM_EVENT, { detail: JSON.parse(decodeURIComponent(v)) })); } catch { /* not ours */ }
}
/** Fired when the server says the studio is open again (renewed, or days were added). */
export const OPEN_EVENT = "stupanel:open";
let locked = false;
export const studioLocked = () => locked;
export function setStudioOpen() { if (!locked) return; locked = false; window.dispatchEvent(new Event(OPEN_EVENT)); }

function notifyIfReadOnly(res: Response) {
  res.clone().json()
    .then((b) => {
      if (typeof b?.message === "string" && /limit reached/i.test(b.message)) window.dispatchEvent(new CustomEvent(PLAN_LIMIT_EVENT, { detail: b.message }));
      if (b?.message === "SUBSCRIPTION_READ_ONLY") window.dispatchEvent(new Event(READ_ONLY_EVENT));
      if (b?.message === "SUBSCRIPTION_LOCKED" && !locked) { locked = true; window.dispatchEvent(new Event(LOCKED_EVENT)); }
      // The studio is being deleted: its owner can only use the page for that.
      if (b?.message === "STUDIO_BEING_DELETED" && !window.location.pathname.startsWith("/studio-closed")) window.location.href = "/studio-closed";
    })
    .catch(() => {});
}

/**
 * The same plain GET asked for twice at once (the menu and the backdrop both want the studio settings, two
 * badges want the unread counts): one request goes out and each caller gets its own copy of the answer
 * (Faisal 28-NOV-2026: the dashboard was slow; every trip to the server costs time).
 */
const inFlight = new Map<string, Promise<Response>>();
/** Only small answers many parts of the app ask for (never files: a copy of a big download would double it). */
const SHARED = /\/(companies\/settings|companies\/me|auth\/me|auth\/studios|chat\/unread|leads\/unseen|billing\/status)$/;

export function apiFetch(input: string, init?: RequestInit): Promise<Response> {
  const plainGet = (!init?.method || init.method.toUpperCase() === "GET") && !init?.body && !init?.signal && !init?.headers && SHARED.test(input);
  if (!plainGet) return apiFetchOnce(input, init);
  const key = `${localStorage.getItem("access_token") ?? ""}|${input}`;
  let p = inFlight.get(key);
  if (!p) {
    p = apiFetchOnce(input, init);
    inFlight.set(key, p);
    const drop = () => { if (inFlight.get(key) === p) inFlight.delete(key); };
    p.then(drop, drop);
  }
  return p.then(r => r.clone());
}

async function apiFetchOnce(input: string, init?: RequestInit): Promise<Response> {
  const token = localStorage.getItem("access_token") ?? "";

  const res = await fetch(input, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...init?.headers },
  });

  if (res.headers.has("X-Email-Problem")) tellEmailProblem(res.headers.get("X-Email-Problem")!);
  if (res.status === 403) notifyIfReadOnly(res);
  if (res.status !== 401) return res;

  // A support visit has no refresh: when it ends, only this tab closes (never use the person's own sign-in here).
  if (isSupportTab()) { leaveSupportTab(); return res; }

  // Many requests can hit 401 at the same moment; refresh only once and share it.
  const accessToken = await refreshOnce(token);
  if (accessToken === OFFLINE) return res; // network blip — stay logged in, the next call retries
  if (!accessToken) {
    localStorage.removeItem("access_token");
    localStorage.removeItem("user_role");
    clearAccessTokenCookie();
    window.location.href = `/login?from=${encodeURIComponent(window.location.pathname + window.location.search)}`;
    return res;
  }
  return fetch(input, {
    ...init,
    headers: { Authorization: `Bearer ${accessToken}`, ...init?.headers },
  });
}

/** Refresh couldn't reach the server (offline / request cut) — not a reason to log out. */
const OFFLINE = "__offline__";
let refreshing: Promise<string | null> | null = null;

/**
 * The refresh token works only once. With StuPanel open in two tabs, both
 * tabs used to refresh with the same token: one won, the other got 401 and
 * logged everyone out. Now tabs take turns (Web Locks), and a tab that finds
 * a newer token already saved by another tab just uses it.
 */
async function doRefresh(staleToken: string): Promise<string | null> {
  const latest = localStorage.getItem("access_token");
  if (latest && latest !== staleToken) return latest; // another tab already refreshed
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 800 * attempt));
    try {
      const refreshRes = await fetch(`${BASE}/auth/refresh`, { method: "POST", credentials: "include" });
      if (refreshRes.status >= 500) continue; // server hiccup — try again
      if (!refreshRes.ok) {
        const after = localStorage.getItem("access_token");
        return after && after !== staleToken ? after : null;
      }
      const { accessToken } = await refreshRes.json();
      if (!accessToken) return null;
      localStorage.setItem("access_token", accessToken);
      setAccessTokenCookie(accessToken);
      return accessToken as string;
    } catch {
      // network error — try again
    }
  }
  return OFFLINE;
}

function refreshOnce(staleToken: string): Promise<string | null> {
  if (!refreshing) {
    refreshing = (async () => {
      try {
        const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
        return locks
          ? await locks.request("stupanel-token-refresh", () => doRefresh(staleToken))
          : await doRefresh(staleToken);
      } finally {
        // allow a new refresh later (after this one settles)
        setTimeout(() => { refreshing = null; }, 0);
      }
    })();
  }
  return refreshing;
}
import { isSupportTab, leaveSupportTab } from "@/lib/support-tab";
