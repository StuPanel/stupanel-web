"use client";

/** Settings → AI Face Search: on or off for everyone, welcome credits, the monthly limit. */
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { API_URL as API } from "@/lib/api";
import { mustStop } from "@/lib/platform-api";
import { Btn, Msg, Page, Panel, inp } from "../../_components/staff-kit";

type Settings = { enabled: boolean; welcomeCredits: number; offNotice: string; monthlyCap: number };
type Overview = { settings: Settings; totals: { usedThisMonth: number } };
const num = (n: number) => (n ?? 0).toLocaleString("en");

async function api<T>(path: string, put?: unknown): Promise<T> {
  const r = await fetch(`${API}/admin/face-search${path}`, {
    method: put ? "PUT" : "GET", body: put ? JSON.stringify(put) : undefined,
    headers: { Authorization: `Bearer ${sessionStorage.getItem("admin_token") ?? ""}`, ...(put ? { "Content-Type": "application/json" } : {}) },
  });
  if (mustStop(r)) throw new Error("");
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((Array.isArray(d.message) ? d.message[0] : d.message) || "Something went wrong. Please try again.");
  return d as T;
}

export default function FaceSearchSettingsPage() {
  const [o, setO] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { api<Overview>("/overview").then(setO).catch(e => setError((e as Error).message)); }, []);
  return (
    <Page title="AI Face Search" sub="For every studio. Credits of one studio, orders and packs are on the AI Face Search page.">
      <Msg error={error} />
      {o ? <FaceSettings o={o} /> : !error && <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-slate-500" /></div>}
    </Page>
  );
}

function FaceSettings({ o }: { o: Overview }) {
  const [s, setS] = useState<Settings>(o.settings);
  const [welcome, setWelcome] = useState(String(o.settings.welcomeCredits));
  const [notice, setNotice] = useState(o.settings.offNotice);
  const [cap, setCap] = useState(String(o.settings.monthlyCap));
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ error?: string; ok?: string }>({});

  async function save(patch: Partial<Settings>, key: string, done: string) {
    setBusy(key); setMsg({});
    try { const r = await api<Settings>("/settings", patch); setS(r); setWelcome(String(r.welcomeCredits)); setNotice(r.offNotice); setCap(String(r.monthlyCap)); setMsg({ ok: done }); }
    catch (e) { setMsg({ error: (e as Error).message }); }
    setBusy("");
  }

  return (
    <div className="space-y-5">
      <Msg error={msg.error} ok={msg.ok} />
      <div className="grid gap-5 xl:grid-cols-2 items-start">
      <Panel title="AI Face Search for all studios">
        <div className="flex items-center gap-3">
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-white">{s.enabled ? "On" : "Off for everyone"}</p>
            <p className="text-xs text-slate-400 mt-0.5">Off stops new galleries, new photos and guest search in every studio. Galleries, photos and credits stay as they are.</p>
          </div>
          <Btn variant={s.enabled ? "danger" : "primary"} loading={busy === "enabled"} onClick={() => save({ enabled: !s.enabled }, "enabled", s.enabled ? "Face Search is off for everyone." : "Face Search is on.")}>{s.enabled ? "Turn off for everyone" : "Turn on"}</Btn>
        </div>
        <div className="mt-4 pt-4 border-t border-slate-700/70">
          <label htmlFor="fa-notice" className="block text-xs font-medium text-slate-300 mb-1">What studios read while it is off</label>
          <div className="flex gap-2">
            <input id="fa-notice" className={inp} value={notice} maxLength={300} onChange={e => setNotice(e.target.value)} />
            <Btn variant="ghost" loading={busy === "notice"} disabled={notice.trim() === s.offNotice} onClick={() => save({ offNotice: notice }, "notice", "Saved.")}>Save</Btn>
          </div>
        </div>
      </Panel>

      <Panel title="Welcome credits" sub="Free credits a studio gets the first time it opens AI Face Search. Studios that opened it before are not changed.">
        <div className="flex items-end gap-2">
          <div className="w-40">
            <label htmlFor="fa-welcome" className="block text-xs font-medium text-slate-300 mb-1">Credits for a new studio</label>
            <input id="fa-welcome" className={cn(inp, "tabular-nums")} inputMode="numeric" value={welcome} onChange={e => setWelcome(e.target.value.replace(/\D/g, "").slice(0, 6))} />
          </div>
          <Btn loading={busy === "welcome"} disabled={Number(welcome || 0) === s.welcomeCredits} onClick={() => save({ welcomeCredits: Number(welcome || 0) }, "welcome", "Saved.")}>Save</Btn>
        </div>
        <p className="text-xs text-slate-400 mt-2">0 means a new studio starts with no credits until you give some in Studios.</p>
      </Panel>

      <Panel title="Monthly limit for all studios" sub="The most photos all studios together may add in one month. When it is reached, adding photos stops until next month and no credits are taken. It keeps the Amazon bill from running away.">
        <div className="flex items-end gap-2">
          <div className="w-44">
            <label htmlFor="fa-cap" className="block text-xs font-medium text-slate-300 mb-1">Photos per month</label>
            <input id="fa-cap" className={cn(inp, "tabular-nums")} inputMode="numeric" value={cap} onChange={e => setCap(e.target.value.replace(/\D/g, "").slice(0, 9))} />
          </div>
          <Btn loading={busy === "cap"} disabled={Number(cap || 0) === s.monthlyCap} onClick={() => save({ monthlyCap: Number(cap || 0) }, "cap", "Saved.")}>Save</Btn>
        </div>
        <p className="text-xs text-slate-400 mt-2">{Number(cap || 0) ? `About US$${(Number(cap) * 0.001).toFixed(2)} at Amazon at most. ${num(o.totals.usedThisMonth)} used so far this month.` : "0 means no limit."}</p>
      </Panel>

      <Panel title="What a credit is">
        <ul className="text-sm text-slate-300 space-y-1.5">
          <li>1 credit = 1 photo added to a face gallery (read once by Amazon, about US$0.001).</li>
          <li>Guest selfie search, viewing and downloads are free for the studio.</li>
          <li>RAW files, videos and the same photo added twice are not counted.</li>
          <li>Studios buy credit packs in Credits → Buy credits; you set the packs in Packs and accept payments in Orders.</li>
        </ul>
      </Panel>
      </div>
    </div>
  );
}
