"use client";

/** Settings → Logs: how long each log is kept. Older lines go by themselves every night. */
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { API_URL as API } from "@/lib/api";
import { askConfirm, notify } from "@/components/feedback";
import { mustStop } from "@/lib/platform-api";
import { cn } from "@/lib/utils";
import { Msg, Page, Panel, inp } from "../../_components/staff-kit";

type Log = { id: string; months: number; bytes: number; oldest: string | null };
type Info = { choices: number[]; logs: Log[] };
const WHAT: Record<string, { name: string; sub: string }> = {
  team: { name: "StuPanel team", sub: "Sign-ins and changes by the admin team" },
  studios: { name: "Studios", sub: "Plan, payment and account changes of studios" },
  signIns: { name: "Studio sign-ins", sub: "Every sign-in and failed try, with device and IP address" },
  emails: { name: "Emails", sub: "Who got which email. Email reports go back as far as this" },
};
const ALSO = [
  ["Each studio's own Activity log", "1 year"], ["File history on a program", "1 year"], ["Errors and slow pages", "14 days"],
];
const size = (b: number) => (b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} KB` : b < 1073741824 ? `${(b / 1048576).toFixed(1)} MB` : `${(b / 1073741824).toFixed(2)} GB`);
const day = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dhaka" }) : "Nothing yet");
const H = () => ({ "Content-Type": "application/json", Authorization: `Bearer ${sessionStorage.getItem("admin_token") ?? ""}` });

export default function LogSettingsPage() {
  const [info, setInfo] = useState<Info | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  useEffect(() => {
    fetch(`${API}/admin/settings/logs`, { headers: H() }).then(async r => { if (mustStop(r)) return; if (!r.ok) throw new Error(); setInfo(await r.json()); })
      .catch(() => setError("The logs did not load. Open this page again."));
  }, []);

  async function save(l: Log, months: number) {
    if (months < l.months && !(await askConfirm({ title: `Keep ${WHAT[l.id].name} for ${months} months?`, message: `Lines older than ${months} months are deleted tonight and can't be brought back.`, confirmLabel: "Keep it shorter", danger: true }))) return;
    setBusy(l.id);
    const r = await fetch(`${API}/admin/settings/logs`, { method: "PUT", headers: H(), body: JSON.stringify({ [l.id]: months }) }).catch(() => null);
    setBusy("");
    if (!r?.ok) { notify("Could not save. Try again.", { error: true }); return; }
    setInfo(await r.json()); notify("Saved.");
  }

  return (
    <Page title="Logs" sub="How long each log is kept. Older lines are deleted by themselves every night, so logs never fill the storage.">
      <Msg error={error} />
      {!info ? !error && <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-slate-500" /></div> : (
        <div className="bg-slate-800 border border-slate-700 rounded-xl divide-y divide-slate-700/60">
          {info.logs.map(l => (
            <div key={l.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4">
              <div className="flex-1 basis-60 min-w-0">
                <p className="text-sm font-semibold text-white">{WHAT[l.id].name}</p>
                <p className="text-xs text-slate-400 mt-0.5">{WHAT[l.id].sub}</p>
              </div>
              <p className="text-xs text-slate-400 w-44 tabular-nums">{size(l.bytes)}<span className="block">Oldest: {day(l.oldest)}</span></p>
              <select value={l.months} disabled={busy === l.id} aria-label={`Keep ${WHAT[l.id].name} for`} onChange={e => void save(l, Number(e.target.value))} className={cn(inp, "w-32")}>
                {info.choices.map(c => <option key={c} value={c}>{c === 12 ? "1 year" : c === 24 ? "2 years" : `${c} months`}</option>)}
              </select>
            </div>
          ))}
        </div>
      )}
      <Panel title="Kept for a fixed time">
        <ul className="space-y-2">
          {ALSO.map(([n, t]) => <li key={n} className="flex justify-between gap-4 text-sm"><span className="text-slate-300">{n}</span><span className="text-white">{t}</span></li>)}
        </ul>
        <p className="text-xs text-slate-400 mt-4">Payments, invoices and costs are not logs. They are never deleted here.</p>
      </Panel>
    </Page>
  );
}
