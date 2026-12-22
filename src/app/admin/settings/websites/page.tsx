"use client";

/** Settings → Studio websites: how long addresses stay held, and how long a site stays online after a plan ends unpaid. */
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { API_URL as API } from "@/lib/api";
import { mustStop } from "@/lib/platform-api";
import { Msg, Page } from "../../_components/staff-kit";

type Rules = { holdDeletedDays: number; holdRenamedDays: number; unpaidGraceDays: number };
const H = () => ({ "Content-Type": "application/json", Authorization: `Bearer ${sessionStorage.getItem("admin_token") ?? ""}` });

export default function WebsiteSettingsPage() {
  const [rules, setRules] = useState<Rules | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ error?: string; ok?: string }>({});
  useEffect(() => {
    fetch(`${API}/admin/websites/settings`, { headers: H() }).then(async r => { if (mustStop(r)) return; if (!r.ok) throw new Error(); setRules(await r.json()); })
      .catch(() => setMsg({ error: "The rules did not load. Open this page again." }));
  }, []);
  async function save() {
    setSaving(true); setMsg({});
    const r = await fetch(`${API}/admin/websites/settings`, { method: "PUT", headers: H(), body: JSON.stringify(rules) }).catch(() => null);
    const d = await r?.json().catch(() => null);
    setSaving(false);
    if (!r?.ok) { setMsg({ error: (Array.isArray(d?.message) ? d.message[0] : d?.message) || "Could not save. Try again." }); return; }
    setRules(d); setMsg({ ok: "Saved." });
  }
  return (
    <Page title="Studio websites" sub="For every studio's website. One site or address is handled on the All studio sites page.">
      {!rules ? !msg.error && <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-slate-500" /></div> : (
        <div className="grid gap-4 xl:grid-cols-3 items-start">
              {([
                ["holdDeletedDays", "Deleted studio's address", "Days nobody else can take it after the studio is deleted. 0 = free at once. A single studio can also be freed at once from Held addresses, or when you delete it.", 3650],
                ["holdRenamedDays", "Old address after a rename", "Days the old address sends visitors to the new one and stays the studio's. 0 = free at once.", 3650],
                ["unpaidGraceDays", "Website after a plan ends unpaid", "Days the website stays online after the plan's end date, then visitors see \"not available\". It comes back as soon as the studio pays.", 365],
              ] as const).map(([key, title, help, max]) => (
                <label key={key} className="block rounded-xl border border-slate-700 bg-slate-800/40 p-4">
                  <span className="block font-semibold text-white">{title}</span>
                  <span className="block text-sm text-slate-400 mt-0.5">{help}</span>
                  <span className="mt-3 inline-flex items-center gap-2">
                    <input type="number" min={0} max={max} inputMode="numeric" value={rules[key]}
                      onChange={e => setRules({ ...rules, [key]: Math.max(0, Math.min(max, Math.round(Number(e.target.value) || 0))) })}
                      className="h-10 w-28 px-3 rounded-lg bg-slate-900 border border-slate-700 text-white tabular-nums outline-none focus:border-indigo-500 disabled:opacity-60" />
                    <span className="text-sm text-slate-400">days</span>
                  </span>
                </label>
              ))}
              <div className="xl:col-span-3"><button type="button" onClick={save} disabled={saving} className="h-10 px-5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60">
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}Save
              </button></div>
        </div>
      )}
      <Msg {...msg} />
    </Page>
  );
}
