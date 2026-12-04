/**
 * A support visit ("Log in as studio") lives in ONE browser tab.
 *
 * Before, the visit's sign-in was written over the person's own studio sign-in, so opening a
 * studio from the admin panel signed them out of their own studio everywhere in that browser.
 * Now the visit's sign-in is kept in the tab's own storage (sessionStorage) and every other tab
 * keeps using the person's own sign-in.
 *
 * The app reads the sign-in from localStorage in many places. Instead of touching each one, a tiny
 * script (SUPPORT_BOOT, first thing in <head>) makes those two keys read and write the tab's copy
 * while a visit is open in this tab. Nothing else about localStorage changes.
 */
const TOKEN = "sp_support_token";
const ROLE = "sp_support_role";

type OwnStore = { get: (k: string) => string | null };
const own = (): OwnStore | undefined => (window as unknown as { __spOwn?: OwnStore }).__spOwn;

export const SUPPORT_BOOT = `(function(){try{var s=sessionStorage;if(!s.getItem("${TOKEN}"))return;var P=Storage.prototype,g=P.getItem,t=P.setItem,r=P.removeItem,l=localStorage,m={access_token:"${TOKEN}",user_role:"${ROLE}"};window.__spOwn={get:function(k){return g.call(l,k)}};P.getItem=function(k){return this===l&&m[k]?g.call(s,m[k]):g.call(this,k)};P.setItem=function(k,v){return this===l&&m[k]?t.call(s,m[k],v):t.call(this,k,v)};P.removeItem=function(k){return this===l&&m[k]?r.call(s,m[k]):r.call(this,k)}}catch(e){}})()`;

/** This tab is a support visit. */
export function isSupportTab(): boolean {
  try { return typeof window !== "undefined" && !!sessionStorage.getItem(TOKEN); } catch { return false; }
}

/** The person's own studio sign-in in this browser (not the visit's), if they have one. */
function ownToken(): string | null {
  try { return own() ? own()!.get("access_token") : localStorage.getItem("access_token"); } catch { return null; }
}

/** The page guard only looks for this cookie; all tabs share it, so a visit must not take it from the owner of the browser. */
export const keepOwnCookie = () => isSupportTab() && !!ownToken();

const secure = () => (window.location.protocol === "https:" ? "; Secure" : "");
const writeCookie = (token: string) => { document.cookie = `access_token=${token}; path=/; max-age=${7 * 24 * 60 * 60}; SameSite=Lax${secure()}`; };

/** A sign-in made for a support visit (the admin panel's "Log in as studio"). */
export function isSupportToken(token: string): boolean {
  try { return !!(JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))) as { impersonatedBy?: string }).impersonatedBy; } catch { return false; }
}

/** Start the visit in this tab only. */
export function startSupportTab(token: string) {
  sessionStorage.setItem(TOKEN, token);
  sessionStorage.setItem(ROLE, "owner");
  if (!ownToken()) writeCookie(token); // nobody signed in here: the page guard still needs a cookie
}

/** End the visit in this tab: the person's own studio sign-in is left exactly as it was. */
export function leaveSupportTab() {
  try { sessionStorage.removeItem(TOKEN); sessionStorage.removeItem(ROLE); } catch { /* private window */ }
  const mine = ownToken();
  if (mine) writeCookie(mine); else document.cookie = "access_token=; path=/; max-age=0; SameSite=Lax";
  window.close();
  setTimeout(() => { window.location.href = "https://admin.stupanel.com/admin/studios"; }, 300);
}
