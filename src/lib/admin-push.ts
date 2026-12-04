"use client";
/**
 * Phone notices for StuPanel's own team (Super Admin panel as an app, Faisal 4-DEC-2026): the same Web Push as the
 * studio app, on admin.stupanel.com with the team member's own sign-in. Their devices are kept apart from studios'.
 */
import { API_URL as API } from "@/lib/api";
import { pushState, pushSupported, type PushState } from "@/lib/push";

export type { PushState };
const SW = "/push-sw.js";
const token = () => (typeof window !== "undefined" ? sessionStorage.getItem("admin_token") ?? "" : "");
const call = (path: string, body?: unknown) => fetch(`${API}/admin/push${path}`, {
  method: body ? "POST" : "GET",
  headers: { Authorization: `Bearer ${token()}`, ...(body ? { "Content-Type": "application/json" } : {}) },
  body: body ? JSON.stringify(body) : undefined,
});

const b64 = (s: string) => {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
};

export const adminPushState = pushState;

/** Switch on for this device. Call it from a tap. */
export async function adminPushOn(): Promise<{ ok: boolean; state: PushState; error?: string }> {
  if (!pushSupported()) return { ok: false, state: await pushState() };
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return { ok: false, state: perm === "denied" ? "blocked" : "off" };
  try {
    const res = await call("");
    if (!res.ok) return { ok: false, state: "off", error: "Couldn't reach StuPanel. Try again." };
    const { key } = (await res.json()) as { key: string };
    const reg = await navigator.serviceWorker.register(SW, { scope: "/" });
    await navigator.serviceWorker.ready;
    const old = await reg.pushManager.getSubscription();
    const sub = old ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) });
    const save = await call("/subscribe", { subscription: sub.toJSON() });
    if (!save.ok) { await sub.unsubscribe().catch(() => undefined); return { ok: false, state: "off", error: "Couldn't switch notifications on. Try again." }; }
    return { ok: true, state: "on" };
  } catch {
    return { ok: false, state: await pushState(), error: "This browser couldn't switch notifications on." };
  }
}

export async function adminPushOff(): Promise<PushState> {
  try {
    const reg = await navigator.serviceWorker.getRegistration(SW);
    const sub = await reg?.pushManager.getSubscription();
    if (sub) { await call("/unsubscribe", { endpoint: sub.endpoint }).catch(() => undefined); await sub.unsubscribe(); }
  } catch { /* already off */ }
  return pushState();
}

export async function adminPushTest(): Promise<number> {
  const r = await call("/test", {}).catch(() => null);
  return r?.ok ? ((await r.json()) as { sent: number }).sent : 0;
}

/** This device still belongs to whoever is signed in now (a phone handed to another team member). */
export async function adminPushRefresh() {
  try {
    if (!pushSupported() || Notification.permission !== "granted") return;
    const reg = await navigator.serviceWorker.getRegistration(SW);
    const sub = await reg?.pushManager.getSubscription();
    if (sub) await call("/subscribe", { subscription: sub.toJSON() });
  } catch { /* quiet */ }
}
