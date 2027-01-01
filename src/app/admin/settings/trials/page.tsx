"use client";

/** Settings → Free trial: before launch / launch day, the trial's length and limits, and removing data of studios that never paid. */
import { useCallback, useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { API_URL as API } from "@/lib/api";
import { askConfirm, notify } from "@/components/feedback";
import { can, getPlatformUser } from "@/lib/platform-api";
import { Btn, Msg, Page, Panel } from "../../_components/staff-kit";
import { TrialLimits } from "./limits";

const authH = (json = false) => ({ Authorization: `Bearer ${sessionStorage.getItem("admin_token") ?? ""}`, ...(json ? { "Content-Type": "application/json" } : {}) });
const get = (p: string) => fetch(`${API}/admin/trials${p}`, { headers: authH() }).then(r => (r.ok ? r.json() : Promise.reject(r)));
const post = (p: string, body: unknown) => fetch(`${API}/admin/trials${p}`, { method: "POST", headers: authH(true), body: JSON.stringify(body) }).then(async r => (r.ok ? r.json() : Promise.reject(new Error((await r.json().catch(() => ({})))?.message ?? "Failed"))));
const day = (d: string) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Dhaka" });
type Settings = { autoRemove: boolean };

export default function TrialSettingsPage() {
  const me = getPlatformUser();
  const mayRules = can(me, "settings.manage"), mayLimits = can(me, "plans.manage");
  return (
    <Page title="Free trial" sub="For every studio's trial. Who is on a trial, and the messages they get, are on the Trials page.">
      {mayRules && <LaunchCard />}
      {mayLimits && <TrialLimits />}
      {mayRules && <RemoveOldTrials />}
    </Page>
  );
}

type Launch = { prelaunch: boolean; since?: string; launchedAt?: string; trialStudios: number; trialDays: number; fresh?: number; kept?: number; paidPending?: number | null; complete?: boolean };
const plans = (n: number) => `${n} plan${n === 1 ? "" : "s"} bought before launch`;

/** Removing the data of studios that never paid: on or off. */
function RemoveOldTrials() {
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [gone, setGone] = useState<{ removing?: number; removed?: number }>({});
  useEffect(() => { get("/stats").then(setGone).catch(() => {}); }, []);
  useEffect(() => { get("/settings").then((s: Settings) => setOn(s.autoRemove)).catch(() => {}); }, []);
  if (on === null) return null;
  async function flip() {
    if (!on && !(await askConfirm({ title: "Turn on removing?", message: "Studios that never paid are deleted for good 1 year after their trial (90 days if they added nothing). A notice goes to them 30 days before.", confirmLabel: "Turn on", danger: true }))) return;
    setBusy(true);
    try { const s: Settings = await post("/settings", { autoRemove: !on }); setOn(s.autoRemove); notify(s.autoRemove ? "Removing is on." : "Removing is off."); }
    catch (e) { notify((e as Error).message, { error: true }); } finally { setBusy(false); }
  }
  return (
    <Panel title="Removing data of studios that never paid" sub="Kept 1 year after the trial (90 days if they added nothing). The removal notice goes 30 days before. While this is off, nothing is removed.">
      <div className="flex items-center gap-3">
        <button type="button" role="switch" aria-checked={on} aria-label="Remove data of studios that never paid" disabled={busy} onClick={() => void flip()}
          className={cn("w-10 h-6 rounded-full relative flex-shrink-0 transition-colors disabled:opacity-60", on ? "bg-red-500" : "bg-slate-600")}>
          <span className={cn("absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all", on ? "left-[18px]" : "left-0.5")} />
        </button>
        <span className="text-sm text-white">{on ? "On. Studios past their time are removed for good" : "Off. Nothing is removed"}</span>
      </div>
      {!!(gone.removing || gone.removed) && <p className="text-xs text-slate-400 mt-3">{[gone.removing ? `${gone.removing} being removed, not finished yet` : "", gone.removed ? `${gone.removed} removed` : ""].filter(Boolean).join(" · ")}</p>}
    </Panel>
  );
}

/**
 * Before launch / launch day (13-DEC-2026). While "Before launch" is on no free trial runs out and no trial
 * message goes. On launch day one press gives every studio on a free trial a fresh trial from that day.
 */
function LaunchCard() {
  const [l, setL] = useState<Launch | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ error?: string; ok?: string }>({});
  const load = useCallback(() => { get("/launch").then(setL).catch(() => {}); }, []);
  const waiting = !!l && !l.prelaunch && !!l.launchedAt && (l.paidPending ?? 0) > 0;
  useEffect(() => { const t = setTimeout(load, 0); return () => clearTimeout(t); }, [load]);
  // Still finishing: look again until it is done.
  useEffect(() => { if (!waiting) return; const t = setInterval(load, 30_000); return () => clearInterval(t); }, [waiting, load]);
  if (!l) return null;

  async function toggle(on: boolean) {
    if (!on && !(await askConfirm({ title: "Turn off Before launch?", message: "Trials count down again from their own end dates, and studios whose trial already ended get locked. To start every trial fresh, use Launch instead.", confirmLabel: "Turn off", danger: true }))) return;
    setBusy(true); setMsg({});
    try { setL(await post("/launch/before", { on })); setMsg({ ok: on ? "Before launch is on: no trial runs out." : "Before launch is off." }); }
    catch (e) { setMsg({ error: (e as Error).message }); } finally { setBusy(false); }
  }
  async function launch() {
    if (!l) return;
    const ok = waiting || await askConfirm({
      title: "Launch StuPanel now?",
      message: `${l.trialStudios} studio${l.trialStudios === 1 ? "" : "s"} on a free trial start a fresh ${l.trialDays}-day trial from today (a studio that already has a later end keeps it), and can take the 7 extra days again. A plan bought before launch starts its paid time after the same free days; other paying studios are not touched. Before launch turns off. This can't be undone.`,
      confirmLabel: "Launch",
    });
    if (!ok) return;
    setBusy(true); setMsg({});
    try {
      const r = await post("/launch/start", {});
      const left: number | null = r.paidPending === undefined ? 0 : r.paidPending;
      if (left !== 0) setMsg({ error: `Launched, but not finished: ${left === null ? "it is not known yet if every plan bought before launch has its dates" : `${plans(left)} still wait${left === 1 ? "s" : ""} for the right dates`}. It is tried again every 5 minutes, counted from launch day.` });
      else if (r.already) setMsg({ ok: `Launched on ${day(r.launchedAt)}. Everything is finished.` });
      else setMsg({ ok: `Launched. ${r.fresh} fresh trial${r.fresh === 1 ? "" : "s"} until ${day(r.trialEndsAt)}${r.kept ? `, ${r.kept} kept a later end` : ""}. Remember to end the "not launched yet" notice.` });
      load();
    } catch (e) { setMsg({ error: (e as Error).message }); } finally { setBusy(false); }
  }

  return (
    <div className={cn("rounded-xl border px-5 py-4 space-y-3", l.prelaunch || waiting ? "bg-amber-500/10 border-amber-500/40" : "bg-slate-800 border-slate-700")}>
      <div className="flex flex-wrap items-start gap-4">
        <div className="flex-1 min-w-[260px]">
          <p className="text-sm font-semibold text-white">{l.prelaunch ? "Before launch is on" : l.launchedAt ? `Launched ${day(l.launchedAt)}` : "Before launch is off"}</p>
          <p className="text-xs text-slate-400 mt-1 max-w-[640px]">
            {l.prelaunch
              ? `No free trial runs out, studios see no countdown, and no trial messages go. ${l.trialStudios} studio${l.trialStudios === 1 ? " is" : "s are"} on a free trial now.`
              : l.launchedAt
              ? `${l.fresh === undefined ? "" : `${l.fresh} fresh trial${l.fresh === 1 ? "" : "s"}${l.kept ? `, ${l.kept} kept a later end` : ""}. `}${waiting ? `Not finished: ${plans(l.paidPending!)} still wait${l.paidPending === 1 ? "s" : ""} for the right dates. Tried again every 5 minutes.` : "Everything is finished."}`
              : "Turn this on while StuPanel is open but not launched yet: nobody's free trial runs out until you launch."}
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-200">
          <input type="checkbox" checked={l.prelaunch} disabled={busy} onChange={e => toggle(e.target.checked)} className="accent-amber-500 w-4 h-4" />
          Before launch
        </label>
        {(l.prelaunch || !l.launchedAt || waiting) && <Btn loading={busy} disabled={busy} onClick={launch}>{waiting ? "Finish now" : "Launch: start every trial today"}</Btn>}
      </div>
      <Msg {...msg} />
    </div>
  );
}
