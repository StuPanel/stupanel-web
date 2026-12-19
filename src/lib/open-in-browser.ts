/**
 * Links sent to clients and guests are often opened inside an app's own browser (imo, Messenger, Facebook,
 * Instagram…), where downloads and the camera often do not work (Faisal 8-DEC and 19-DEC-2026).
 * On Android we send such a visit to Chrome by itself. Tested on Faisal's phone 19-DEC-2026: imo and
 * Messenger go to Chrome with no tap. If Chrome is missing, the page loads again where it was (ext=1)
 * and is not sent again.
 */

/** An app's own browser: "android" / "ios" = which phone; null = a real browser. */
export function inAppBrowser(): "android" | "ios" | null {
  if (typeof navigator === "undefined") return null;
  const ua = navigator.userAgent;
  const app = /FB_IAB|FBAN|FBAV|Instagram|imo|Line\/|MicroMessenger|TikTok|musical_ly|Snapchat/i.test(ua);
  if (/Android/.test(ua)) return app || /; wv\)/.test(ua) ? "android" : null;
  if (/iPhone|iPad|iPod/.test(ua)) return app || !/Safari\//.test(ua) ? "ios" : null;
  return null;
}

/**
 * This page's link for the phone's real browser (Chrome on Android, Safari on iPhone). `extra` adds query
 * values (the Face Search guest's key). If Chrome is missing, the same page loads again here with ext=1.
 */
export function browserLink(extra?: Record<string, string>) {
  const q = new URLSearchParams(window.location.search);
  q.delete("ext");
  for (const [k, v] of Object.entries(extra ?? {})) q.set(k, v);
  const path = `${window.location.host}${window.location.pathname}`;
  const qs = q.toString();
  if (inAppBrowser() === "ios") return `x-safari-https://${path}${qs ? `?${qs}` : ""}${window.location.hash}`;
  q.set("ext", "1");
  const back = encodeURIComponent(`https://${path}?${q.toString()}`);
  return `intent://${path}${qs ? `?${qs}` : ""}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${back};end`;
}

/**
 * On Android inside an app's browser: go to Chrome now, once per visit. Not for the studio's own preview,
 * not after coming back (ext=1), and not when the page is shown inside another page.
 * Returns true when it is leaving.
 */
export function leaveInAppBrowser(): boolean {
  try {
    if (inAppBrowser() !== "android" || window.top !== window.self) return false;
    const sp = new URLSearchParams(window.location.search);
    if (sp.get("ext") || sp.get("preview")) return false;
    const key = `sp-out:${window.location.pathname}`;
    if (sessionStorage.getItem(key)) return false;
    sessionStorage.setItem(key, "1");
    window.location.href = browserLink();
    return true;
  } catch {
    return false;
  }
}
