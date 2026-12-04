"use client";

/**
 * The admin panel as a phone app (Faisal 4-DEC-2026): install it ("StuPanel Admin" on the home screen) and switch on
 * notices for payments to confirm, orders, support messages, new studios and problems.
 * The full card lives in My account; the dashboard shows a short reminder until both are done.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, BellOff, Download, Loader2, Smartphone, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { adminPushOff, adminPushOn, adminPushRefresh, adminPushState, adminPushTest, type PushState } from "@/lib/admin-push";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
let offer: InstallEvent | null = null;
const waiting = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); offer = e as InstallEvent; waiting.forEach(f => f()); });
  window.addEventListener("appinstalled", () => { offer = null; waiting.forEach(f => f()); });
}
const standalone = () => window.matchMedia?.("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
const ios = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

function useAppState() {
  const [install, setInstall] = useState<"none" | "can" | "ios" | "done" | "other">("none");
  const [push, setPush] = useState<PushState | null>(null);
  useEffect(() => {
    const look = () => setInstall(standalone() ? "done" : offer ? "can" : ios() ? "ios" : "other");
    const id = setTimeout(look, 0);
    waiting.add(look);
    adminPushState().then(setPush).catch(() => setPush("unsupported"));
    return () => { clearTimeout(id); waiting.delete(look); };
  }, []);
  return { install, setInstall, push, setPush };
}

async function doInstall(set: (s: "done" | "other") => void) {
  if (!offer) return;
  const e = offer;
  await e.prompt();
  const { outcome } = await e.userChoice;
  offer = null;
  set(outcome === "accepted" ? "done" : "other");
}

/** My account: install + notifications on this device. */
export function AdminAppCard() {
  const { install, setInstall, push, setPush } = useAppState();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  async function on() {
    setBusy(true); setMsg("");
    const r = await adminPushOn();
    setPush(r.state); setBusy(false);
    setMsg(r.ok ? "On. A test notice is on its way." : r.error ?? (r.state === "blocked" ? "This browser blocks notices from StuPanel. Allow them in the browser's site settings, then try again." : "Not switched on."));
    if (r.ok) void adminPushTest();
  }
  async function off() { setBusy(true); setPush(await adminPushOff()); setBusy(false); setMsg("Off on this device."); }
  const btn = "h-10 px-4 rounded-lg text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-50";
  return (
    <div className="divide-y divide-slate-700/60">
      <div className="flex items-center gap-3 py-3">
        <span className="w-10 h-10 rounded-xl bg-indigo-500/15 text-indigo-300 flex items-center justify-center flex-shrink-0"><Smartphone className="w-5 h-5" /></span>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-white">Use it as an app</p>
          <p className="text-xs text-slate-400">{install === "done" ? "Installed — you are in the app now." : "“SP Admin” on your home screen, in its own window."}</p>
        </div>
        {install === "can" && <button type="button" onClick={() => doInstall(setInstall)} className={cn(btn, "bg-indigo-500 hover:bg-indigo-400 text-white")}><Download className="w-4 h-4" />Install</button>}
      </div>
      {install === "ios" && <p className="py-3 text-xs text-slate-300">iPhone / iPad: open admin.stupanel.com in <b>Safari</b> → <b>Share</b> → <b>Add to Home Screen</b>. Then open SP Admin from its icon and switch notifications on there (Apple allows notices only in the installed app).</p>}
      {install === "other" && <p className="py-3 text-xs text-slate-300">Open the browser menu (⋮) → <b>Install app</b> or <b>Add to Home screen</b>.</p>}
      <div className="flex items-center gap-3 py-3">
        <span className={cn("w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0", push === "on" ? "bg-emerald-500/15 text-emerald-300" : "bg-slate-700/60 text-slate-300")}>{push === "on" ? <Bell className="w-5 h-5" /> : <BellOff className="w-5 h-5" />}</span>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-white">Notifications on this device</p>
          <p className="text-xs text-slate-400">Payments to confirm, Face Search orders, support messages, account recovery, new studios and server problems — the ones your role can act on.</p>
        </div>
        {push === null ? <Loader2 className="w-4 h-4 animate-spin text-slate-500" />
          : push === "on" ? (
            <div className="flex gap-2">
              <button type="button" disabled={busy} onClick={() => { void adminPushTest().then(n => setMsg(n ? "Test sent." : "Nothing went out. Switch off and on again.")); }} className={cn(btn, "bg-slate-700 hover:bg-slate-600 text-white")}>Test</button>
              <button type="button" disabled={busy} onClick={off} className={cn(btn, "bg-slate-700 hover:bg-slate-600 text-slate-200")}>Turn off</button>
            </div>
          ) : push === "off" || push === "blocked" ? (
            <button type="button" disabled={busy} onClick={on} className={cn(btn, "bg-emerald-500 hover:bg-emerald-400 text-slate-950")}>{busy && <Loader2 className="w-4 h-4 animate-spin" />}Turn on</button>
          ) : <span className="text-xs text-slate-500">{push === "ios-install" ? "Install first" : "Not in this browser"}</span>}
      </div>
      {msg && <p role="status" className="py-2.5 text-xs text-slate-300">{msg}</p>}
    </div>
  );
}

const HIDE_KEY = "sp_admin_app_hint";

/** Dashboard: one line until the app is installed and notices are on (can be closed). Also keeps this device's notices pointed at whoever is signed in. */
export function AdminAppHint() {
  const { install, push } = useAppState();
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    const id = setTimeout(() => { try { setHidden(localStorage.getItem(HIDE_KEY) === "1"); } catch { setHidden(false); } }, 0);
    const t = setTimeout(() => void adminPushRefresh(), 3000);
    return () => { clearTimeout(id); clearTimeout(t); };
  }, []);
  if (hidden || push === null || install === "none") return null;
  const needInstall = install !== "done" && (install === "can" || install === "ios" || window.innerWidth < 1024);
  const needPush = push === "off" || push === "ios-install";
  if (!needInstall && !needPush) return null;
  return (
    <div className="flex items-center gap-3 rounded-xl bg-indigo-500/10 border border-indigo-500/30 px-4 py-3">
      <Smartphone className="w-5 h-5 text-indigo-300 flex-shrink-0" />
      <p className="flex-1 text-sm text-slate-200">{needInstall ? "Use the admin panel as an app, with notifications for payments, orders and support." : "Turn on notifications on this device: payments, orders, support."}</p>
      <Link href="/admin/account#app" className="h-9 px-3.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white text-sm font-semibold inline-flex items-center flex-shrink-0">Set up</Link>
      <button type="button" aria-label="Hide" onClick={() => { setHidden(true); try { localStorage.setItem(HIDE_KEY, "1"); } catch { /* private */ } }} className="w-8 h-8 rounded-lg text-slate-400 hover:text-white flex items-center justify-center"><X className="w-4 h-4" /></button>
    </div>
  );
}
