/**
 * One login, many studios. After login (or a switch) the API returns a session for one studio;
 * a person in several studios first gets a list to pick from.
 */
import { setAccessTokenCookie } from "@/lib/auth-cookie";
import { API_URL } from "@/lib/api";

export type StudioCard = {
  userId: string; companyId: string; name: string; logoUrl: string | null; role: string; isOwner: boolean;
};
export type StudioInvite = StudioCard & { invitedAt?: string; expiresAt?: string };

export type Session = {
  accessToken: string;
  user: { id: string; role: string; mustChangePassword?: boolean };
  company: { id: string; name: string; onboardingCompleted: boolean };
};
export type StudioChoice = { chooseStudio: true; ticket: string; studios: StudioCard[]; invites: StudioInvite[] };

export const isChoice = (d: unknown): d is StudioChoice => !!d && typeof d === "object" && "chooseStudio" in d;

/** Store the session (no page change). */
export function saveSession(d: Session) {
  localStorage.setItem("access_token", d.accessToken);
  localStorage.setItem("user_role", d.user.role);
  localStorage.setItem("sp_signin_at", String(Date.now())); // a new sign-in (components/setup-nudge)
  setAccessTokenCookie(d.accessToken);
}

/** They were just offered the setup guide and chose the dashboard: don't ask again until the next sign-in. */
export function skipSetupNudge() {
  try { localStorage.setItem("sp_setup_nudge_seen", localStorage.getItem("sp_signin_at") ?? "before"); } catch { /* private window */ }
}

/** A short-lived value a Google sign-in brings back: after the # (never in a server's log), or the older ?name=. */
export function fromLink(name: string): string {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.hash.slice(1)).get(name) ?? new URLSearchParams(window.location.search).get(name) ?? "";
}

/** A message that came in the address of the page. Anyone can write such a link, so never a phone number, email or web address. */
export const linkMessage = (m?: string | null) =>
  !m ? "" : m === "google_failed" || m.length > 220 || /\d{5,}|(\d[\s-]?){7,}|@|:\/\/|www\.|\.(com|net|org|link|xyz|info|site|bd)\b/i.test(m) ? "Sign-in did not finish. Please try again." : m;

/** One of our own pages (never another site, never the login page). */
/** "/\\other-site.com" is refused too: browsers read a backslash as a slash, so it would leave StuPanel. */
export const ownPage = (p?: string | null) => !!p && /^\/(?![/\\])[^\\\u0000-\u001f]*$/.test(p) && !p.startsWith("/login");

/** Google sign-in leaves the page: keep where to go after it (an invite link, or the page an email link opened). */
export function rememberAfterLogin(path: string | null) {
  try { if (ownPage(path)) sessionStorage.setItem("after_login", path!); else sessionStorage.removeItem("after_login"); } catch { /* ignore */ }
}
export function takeAfterLogin(): string | null {
  try { const p = sessionStorage.getItem("after_login"); sessionStorage.removeItem("after_login"); return ownPage(p) ? p : null; } catch { return null; }
}

/** Where this session starts: member panel for staff, otherwise the studio app. */
export function homeFor(d: Session, redirectTo?: string | null) {
  // Only our own pages ("/programs/…?tab=editing"), never another site.
  if (!ownPage(redirectTo)) redirectTo = null;
  // An invite link the person came from always wins.
  if (redirectTo?.startsWith("/invite/")) return redirectTo;
  // Signing in for the StuPanel Live phone app: back to the hand-off page, whatever the role.
  if (redirectTo === "/app-login") return redirectTo;
  // Someone in a studio's team, opening their own studio: whatever the role.
  if (redirectTo === "/own-studio") return redirectTo;
  // A team member goes back to the member page they were opening (an email link), else their dashboard.
  if (d.user.role === "staff") return redirectTo?.startsWith("/member/") ? redirectTo : "/member/dashboard";
  // A manager opens the panel they used last (their own work, or the studio).
  if (d.user.role === "manager" && !redirectTo) { try { if (localStorage.getItem("sp_last_panel") === "member") return "/member/dashboard"; } catch { /* ignore */ } }
  if (!d.company.onboardingCompleted) return "/onboarding";
  return redirectTo || "/dashboard";
}

/** Save and open (full page load, so every part of the app starts fresh for this studio). */
export function enterSession(d: Session, redirectTo?: string | null) {
  saveSession(d);
  window.location.href = homeFor(d, redirectTo);
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** Everything that opening a studio needs is there. */
export const isSession = (d: unknown): d is Session => isObj(d) && typeof d.accessToken === "string" && !!d.accessToken && isObj(d.user) && typeof d.user.role === "string" && isObj(d.company);
/** After a password or a code: a session, a list of studios to choose from, or (after a password) the second step. */
export const isSignIn = (d: unknown) => isSession(d) || (isObj(d) && ((typeof d.ticket === "string" && Array.isArray(d.studios) && Array.isArray(d.invites)) || (isObj(d.twoFactor) && typeof d.twoFactor.ticket === "string")));

export type PublicAnswer<T> = {
  ok: boolean; /** 0 = no answer came. */ status: number; data: T; error: string;
  /** No clear answer: it may have been done all the same. Refused by StuPanel is never this. */ lost: boolean;
};
/**
 * POST without the stored token (login, ticket, invite links). Never throws: no internet, a wait that is too long, or an
 * answer that can't be read is `lost`. `good`: what a yes must hold to be one.
 */
export async function postPublic<T = unknown>(path: string, body?: unknown, { good, lost = "No answer came. Check your internet and try again." }: { good?: (d: unknown) => boolean; /** What to say then. */ lost?: string } = {}): Promise<PublicAnswer<T>> {
  const stop = new AbortController(), late = setTimeout(() => stop.abort(), 30_000);
  let status = 0, d: unknown = null;
  try {
    const r = await fetch(`${API_URL}${path}`, {
      method: "POST", credentials: "include", signal: stop.signal,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    status = r.status;
    d = await r.json().catch(() => null);
  } catch { status = 0; } finally { clearTimeout(late); }
  const ok = status >= 200 && status < 300 && (good ?? isObj)(d);
  const gone = !ok && (status < 400 || status >= 500 || status === 408);
  const msg = isObj(d) ? d.message : null, said = Array.isArray(msg) ? msg[0] : msg;
  return { ok, status, data: (isObj(d) ? d : {}) as T, lost: gone, error: ok ? "" : gone ? lost : typeof said === "string" && said ? said : status === 429 ? "Too many tries. Wait a few minutes, then try again." : "Something went wrong. Please try again." };
}

export const roleLabel = (s: Pick<StudioCard, "role" | "isOwner">) =>
  s.isOwner ? "Owner" : s.role === "manager" ? "Manager" : s.role === "staff" ? "Team member" : s.role.charAt(0).toUpperCase() + s.role.slice(1);
