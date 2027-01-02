"use client";

/** One way to call the API from every page: a studio's with the person's own sign-in, StuPanel's (/admin) with the team's. */
import { apiFetch, API_URL } from "@/lib/api";

export const isAdminCall = (url: string) => url.startsWith(`${API_URL}/admin`);
/** The renewing of an ended team sign-in is done by installAdminFetchShim (lib/platform-api). */
export const callApi = (url: string, init?: RequestInit): Promise<Response> => isAdminCall(url)
  ? fetch(url, { ...init, headers: { Authorization: `Bearer ${sessionStorage.getItem("admin_token") ?? ""}`, ...init?.headers } })
  : apiFetch(url, init);
/** The "why" of a team action, for the admin log. A header carries only plain letters: Bengali, or more than one line, goes packed. */
export const sayWhy = (text: string): Record<string, string> => { const t = text.trim().slice(0, 500); return { "X-Reason": /^[\x20-\x7e]*$/.test(t) ? t : `utf8:${encodeURIComponent(t)}` }; };
