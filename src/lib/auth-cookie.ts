import { keepOwnCookie } from "@/lib/support-tab";

const SEVEN_DAYS = 7 * 24 * 60 * 60;

export function setAccessTokenCookie(token: string) {
  if (keepOwnCookie()) return; // a support visit never takes the browser owner's cookie
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `access_token=${token}; path=/; max-age=${SEVEN_DAYS}; SameSite=Lax${secure}`;
}

export function clearAccessTokenCookie() {
  if (keepOwnCookie()) return;
  document.cookie = "access_token=; path=/; max-age=0; SameSite=Lax";
}
