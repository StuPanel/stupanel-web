"use client";

/** Settings → Payments: the numbers studios pay to (plan payments and Face Search credits). */
import { useEffect, useState } from "react";
import { Loader2, Save } from "lucide-react";
import { API_URL as API } from "@/lib/api";
import { askConfirm } from "@/components/feedback";
import { Msg, Page, Panel } from "../../_components/staff-kit";

function authH() { return { "Content-Type": "application/json", Authorization: `Bearer ${sessionStorage.getItem("admin_token") ?? ""}` }; }

const NUMBERS = [
  { label: "bKash", key: "billing.bkash_number" },
  { label: "Nagad", key: "billing.nagad_number" },
  { label: "Rocket", key: "billing.rocket_number" },
];
const NOTE = "billing.instructions";
const digits = (v: string) => v.replace(/[\s-]/g, "");
/** The same check the API does: 11 digits, one more for Rocket. Empty hides the method. */
const wrong = (key: string, v: string) => { const n = digits(v); return !!n && !(key === "billing.rocket_number" ? /^01[3-9]\d{8,9}$/ : /^01[3-9]\d{8}$/).test(n); };

export default function PaymentSettingsPage() {
  const [values, setValues] = useState<Record<string, string> | null>(null);
  const [saved, setSaved] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ error?: string; ok?: string }>({});

  useEffect(() => {
    fetch(`${API}/admin/settings`, { headers: authH() }).then(r => (r.ok ? r.json() : Promise.reject(new Error())) ).then((all: { key: string; value: string }[]) => {
      const out: Record<string, string> = {};
      for (const k of [...NUMBERS.map(n => n.key), NOTE]) out[k] = all.find(s => s.key === k)?.value ?? "";
      setValues(out); setSaved(out);
    }).catch(() => setMsg({ error: "The numbers did not load. Open this page again." }));
  }, []);

  async function save() {
    if (!values) return;
    const bad = NUMBERS.find(n => wrong(n.key, values[n.key] ?? ""));
    if (bad) { setMsg({ error: `Check the ${bad.label} number: 11 digits, like 01712345678.` }); return; }
    const clean: Record<string, string> = { ...Object.fromEntries(NUMBERS.map(n => [n.key, digits(values[n.key] ?? "")])), [NOTE]: (values[NOTE] ?? "").trim() };
    const changed = NUMBERS.filter(n => clean[n.key] !== (saved[n.key] ?? ""));
    if (!changed.length && clean[NOTE] === (saved[NOTE] ?? "")) { setMsg({ ok: "Nothing changed." }); return; }
    // Studios send real money here: read it once more before it goes live.
    if (changed.length && !(await askConfirm({ title: "Change where studios send money?", message: changed.map(n => `${n.label}: ${clean[n.key] || "hidden"}`).join("\n"), confirmLabel: "Yes, change" }))) return;
    setSaving(true); setMsg({});
    try {
      for (const key of [...changed.map(n => n.key), ...(clean[NOTE] !== (saved[NOTE] ?? "") ? [NOTE] : [])]) {
        const r = await fetch(`${API}/admin/settings`, { method: "POST", headers: authH(), body: JSON.stringify({ key, value: clean[key] }) });
        if (!r.ok) throw new Error((await r.json().catch(() => null))?.message || "Couldn't save. Please try again.");
        setSaved(v => ({ ...v, [key]: clean[key] }));
      }
      setValues(clean);
      setMsg({ ok: "Saved. Studios see it now." });
    } catch (e) { setMsg({ error: e instanceof Error ? e.message : "Couldn't save" }); }
    setSaving(false);
  }

  return (
    <Page title="Payment numbers" sub="The numbers studios send money to, for plans and Face Search credits">
      <Panel title="Payment numbers" sub="Shown to studios when they pay. Leave a number empty to hide that method.">
        {!values ? (msg.error ? <Msg {...msg} /> : <Loader2 className="w-5 h-5 animate-spin text-indigo-400" />) : (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              {NUMBERS.map(n => (
                <label key={n.key} className="block">
                  <span className="text-xs font-medium text-slate-300">{n.label} number</span>
                  <input value={values[n.key] ?? ""} onChange={e => setValues(v => ({ ...(v ?? {}), [n.key]: e.target.value }))}
                    placeholder="01XXXXXXXXX" inputMode="tel"
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 text-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-500" />
                </label>
              ))}
            </div>
            <label className="block mt-4">
              <span className="text-xs font-medium text-slate-300">Note under the numbers (optional)</span>
              <textarea value={values[NOTE] ?? ""} maxLength={1000} rows={3} onChange={e => setValues(v => ({ ...(v ?? {}), [NOTE]: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 text-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-500" />
            </label>
            <button onClick={save} disabled={saving}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-60">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save
            </button>
            <div className="mt-3"><Msg {...msg} /></div>
          </>
        )}
      </Panel>
    </Page>
  );
}
