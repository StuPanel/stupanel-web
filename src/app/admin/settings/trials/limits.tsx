"use client";

/** Settings → Free trial: how long the free trial lasts and its own limits (they were on the Plans page before 22-DEC-2026). */
import { useEffect, useState } from "react";
import { Loader2, Save } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { notify } from "@/components/feedback";
import { API_URL as API } from "@/lib/api";

const authH = () => ({ "Content-Type": "application/json", Authorization: `Bearer ${sessionStorage.getItem("admin_token") ?? ""}` });

export type Trial = { maxTeamMembers: number; maxPrograms: number; maxEmailsPerMonth: number; maxSitePhotos: number; faceCredits: number; days: number };
const TRIAL_FIELDS: { key: keyof Trial; label: string; hint: string }[] = [
  { key: "days", label: "Trial days", hint: "For studios that join from now" },
  { key: "maxTeamMembers", label: "Team members", hint: "0 = no limit" },
  { key: "maxPrograms", label: "Programs in the trial", hint: "In all, not each month. 0 = no limit" },
  { key: "maxEmailsPerMonth", label: "Emails / Month", hint: "0 = no limit" },
  { key: "maxSitePhotos", label: "Website photos", hint: "0 = no limit" },
  { key: "faceCredits", label: "Face Search credits", hint: "Given once. 0 = none" },
];

/** The free trial's own limits. Every feature is open in a trial; these numbers keep it small. */
export function TrialLimits() {
  const [form, setForm] = useState<Record<keyof Trial, string> | null>(null);
  const [saving, setSaving] = useState(false);
  const fill = (d: Trial) => setForm(Object.fromEntries(TRIAL_FIELDS.map(f => [f.key, String(d[f.key] ?? 0)])) as Record<keyof Trial, string>);
  useEffect(() => {
    let on = true;
    fetch(`${API}/admin/trial-limits`, { headers: authH() }).then(r => (r.ok ? r.json() : null)).then(d => { if (on && d) fill(d); }).catch(() => { /* the card stays hidden */ });
    return () => { on = false; };
  }, []);
  async function save() {
    if (!form) return;
    const days = Number(form.days);
    if (!Number.isInteger(days) || days < 1 || days > 365) return notify("Trial days: a whole number from 1 to 365.", { error: true });
    setSaving(true);
    const body = Object.fromEntries(TRIAL_FIELDS.map(f => [f.key, Math.max(0, parseInt(form[f.key]) || 0)]));
    const r = await fetch(`${API}/admin/trial-limits`, { method: "PUT", headers: authH(), body: JSON.stringify(body) }).catch(() => null);
    setSaving(false);
    if (!r?.ok) return notify("Could not save the trial limits. Try again.", { error: true });
    fill(await r.json());
    notify("Saved. The limits count for every studio on a trial now; the days for studios that join from now.");
  }
  if (!form) return null;
  return (
    <div className="bg-slate-800 border border-slate-700 rounded-xl p-5 space-y-4">
      <div>
        <h2 className="text-base font-semibold text-white">Free trial length and limits</h2>
        <p className="text-xs text-slate-400 mt-1">How long a new studio&apos;s free trial lasts, and what it may use. Every feature is open within these limits.</p>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {TRIAL_FIELDS.map(f => (
          <div key={f.key} className="space-y-1.5">
            <label htmlFor={`trial-${f.key}`} className="text-xs text-slate-400">{f.label}</label>
            <Input id={`trial-${f.key}`} type="number" min={0} value={form[f.key]} onChange={e => setForm(p => (p ? { ...p, [f.key]: e.target.value } : p))}
              className="bg-slate-800 border-slate-700 text-white h-9" />
            <p className="text-[11px] text-slate-500">{f.hint}</p>
          </div>
        ))}
      </div>
      <Button onClick={save} disabled={saving} className="bg-indigo-600 hover:bg-indigo-500 text-white h-9">
        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
        <span className="ml-2">Save trial limits</span>
      </Button>
    </div>
  );
}
