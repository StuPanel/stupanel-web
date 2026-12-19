"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Loader2, Plus, Pencil, Trash2, X, CreditCard, Save, Star,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { API_URL as API } from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import { askConfirm, notify } from "@/components/feedback";

function getToken() { return sessionStorage.getItem("admin_token") ?? ""; }
function authH() { return { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` }; }

interface Plan {
  id: string;
  name: string;
  slug: string;
  priceMonthly: number;
  priceYearly: number;
  /** Shown struck through beside the price (null = none) */
  regularPriceMonthly?: number | string | null;
  regularPriceYearly?: number | string | null;
  maxClients: number;
  maxTeamMembers: number;
  maxBookingsPerMonth: number;
  maxEmailsPerMonth?: number;
  /** Free Face Search credits each month (0 = none) */
  faceCreditsMonthly?: number;
  /** Photos a studio may keep on its website (0 = no limit) */
  maxSitePhotos?: number;
  trialDays: number;
  isActive: boolean;
  isPopular: boolean;
  tagline?: string | null;
  description?: string | null;
  sortOrder?: number;
  features?: any[];
}

const emptyForm = {
  name: "", slug: "",
  priceMonthly: "", priceYearly: "", regularPriceMonthly: "", regularPriceYearly: "",
  maxClients: "50", maxTeamMembers: "3",
  maxBookingsPerMonth: "20", maxEmailsPerMonth: "0", faceCreditsMonthly: "0", maxSitePhotos: "300", trialDays: "14",
  isActive: true, isPopular: false,
  tagline: "", description: "", sortOrder: "0",
};

export default function AdminPlansPage() {
  const router = useRouter();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    const res = await fetch(`${API}/admin/plans`, { headers: authH() });
    if (res.status === 401 || res.status === 403) { router.replace("/admin/login"); return; }
    setPlans(await res.json());
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  function openCreate() {
    setEditId(null);
    setForm(emptyForm);
    setShowForm(true);
  }

  function openEdit(plan: Plan) {
    setEditId(plan.id);
    setForm({
      name: plan.name,
      slug: plan.slug,
      priceMonthly: String(plan.priceMonthly),
      priceYearly: String(plan.priceYearly),
      regularPriceMonthly: plan.regularPriceMonthly ? String(Number(plan.regularPriceMonthly)) : "",
      regularPriceYearly: plan.regularPriceYearly ? String(Number(plan.regularPriceYearly)) : "",
      maxClients: String(plan.maxClients),
      maxTeamMembers: String(plan.maxTeamMembers),
      maxBookingsPerMonth: String(plan.maxBookingsPerMonth),
      maxEmailsPerMonth: String(plan.maxEmailsPerMonth ?? 0),
      faceCreditsMonthly: String(plan.faceCreditsMonthly ?? 0),
      maxSitePhotos: String(plan.maxSitePhotos ?? 300),
      trialDays: String(plan.trialDays),
      isActive: plan.isActive,
      isPopular: plan.isPopular,
      tagline: plan.tagline ?? "",
      description: plan.description ?? "",
      sortOrder: String(plan.sortOrder ?? 0),
    });
    setShowForm(true);
  }

  async function save() {
    setSaving(true);
    const body = {
      name: form.name.trim(),
      slug: form.slug.trim().toLowerCase(),
      priceMonthly: parseFloat(form.priceMonthly) || 0,
      priceYearly: parseFloat(form.priceYearly) || 0,
      // Empty = no struck-through price.
      regularPriceMonthly: form.regularPriceMonthly.trim() ? Math.round(Number(form.regularPriceMonthly)) : null,
      regularPriceYearly: form.regularPriceYearly.trim() ? Math.round(Number(form.regularPriceYearly)) : null,
      maxClients: parseInt(form.maxClients) || 50,
      maxTeamMembers: parseInt(form.maxTeamMembers) || 3,
      maxBookingsPerMonth: parseInt(form.maxBookingsPerMonth) || 20,
      maxEmailsPerMonth: Math.max(0, parseInt(form.maxEmailsPerMonth) || 0),
      faceCreditsMonthly: Math.max(0, parseInt(form.faceCreditsMonthly) || 0),
      maxSitePhotos: form.maxSitePhotos.trim() === "" ? 300 : Number(form.maxSitePhotos),
      trialDays: parseInt(form.trialDays) || 14,
      isActive: form.isActive,
      isPopular: form.isPopular,
      tagline: form.tagline.trim(),
      description: form.description.trim(),
      sortOrder: parseInt(form.sortOrder) || 0,
    };

    for (const [reg, price, what] of [[body.regularPriceMonthly, body.priceMonthly, "monthly"], [body.regularPriceYearly, body.priceYearly, "yearly"]] as const) {
      if (reg !== null && (!Number.isFinite(reg) || reg <= price)) {
        setSaving(false);
        notify(`The regular ${what} price must be higher than the ${what} price (or empty for no discount).`, { error: true });
        return;
      }
    }
    if (!Number.isInteger(body.maxSitePhotos) || body.maxSitePhotos < 0 || body.maxSitePhotos > 5000) {
      setSaving(false);
      notify("Website photos: a whole number from 0 (no limit) to 5000.", { error: true });
      return;
    }
    const res = await fetch(editId ? `${API}/admin/plans/${editId}` : `${API}/admin/plans`, { method: editId ? "PATCH" : "POST", headers: authH(), body: JSON.stringify(body) }).catch(() => null);
    setSaving(false);
    if (!res?.ok) {
      const msg = await res?.json().then((j: { message?: string | string[] }) => (Array.isArray(j.message) ? j.message[0] : j.message)).catch(() => null);
      notify(msg || "The plan was not saved. Try again.", { error: true });
      return;
    }
    notify("Plan saved.");
    setShowForm(false);
    load();
  }

  async function deletePlan(id: string) {
    if (!(await askConfirm({ message: "Delete this plan? A plan that studios are on can't be deleted — turn it off instead.", danger: true }))) return;
    setDeleteId(id);
    const r = await fetch(`${API}/admin/plans/${id}`, { method: "DELETE", headers: authH() }).catch(() => null);
    setDeleteId(null);
    if (!r?.ok) { const d = await r?.json().catch(() => ({})); notify(d?.message || "Could not delete the plan.", { error: true }); return; }
    load();
  }

  const f = (v: string | number) => Number(v).toLocaleString();

  return (
    <div className="p-6 md:p-8 space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Subscription Plans</h1>
          <p className="text-sm text-slate-400 mt-0.5">Manage pricing tiers for all studios</p>
        </div>
        <Button onClick={openCreate} size="sm" className="bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5">
          <Plus className="w-4 h-4" />New Plan
        </Button>
      </div>

      <TrialLimits />

      {loading ? (
        <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-indigo-400" /></div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {plans.map(plan => (
            <div key={plan.id} className={cn(
              "bg-slate-800 border rounded-xl p-5 space-y-3 relative",
              plan.isPopular ? "border-indigo-500" : plan.isActive ? "border-slate-700" : "border-slate-700/40 opacity-50"
            )}>
              {plan.isPopular && (
                <div className="absolute -top-2.5 left-4 bg-indigo-600 text-white text-xs font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                  <Star className="w-2.5 h-2.5" />POPULAR
                </div>
              )}
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-indigo-400" />
                    <span className="font-bold text-white">{plan.name}</span>
                    {!plan.isActive && (
                      <span className="text-xs bg-red-900/40 text-red-400 border border-red-800 px-1.5 py-0.5 rounded font-medium">Inactive</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 font-mono mt-0.5">/{plan.slug}</p>
                  {plan.tagline && <p className="text-xs text-slate-400 mt-1">{plan.tagline}</p>}
                </div>
                <div className="flex gap-1">
                  <button onClick={() => openEdit(plan)} className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-400 hover:text-white transition-colors">
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button onClick={() => deletePlan(plan.id)} disabled={deleteId === plan.id}
                    className="p-1.5 rounded-lg hover:bg-red-900/30 text-slate-400 hover:text-red-400 transition-colors">
                    {deleteId === plan.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div className="flex gap-4">
                <div>
                  <p className="text-xs text-slate-500">Monthly</p>
                  <p className="text-lg font-bold text-white">{formatCurrency(Number(plan.priceMonthly))}</p>
                  {Number(plan.regularPriceMonthly) > Number(plan.priceMonthly) && <p className="text-xs text-slate-500 line-through">{formatCurrency(Number(plan.regularPriceMonthly))}</p>}
                </div>
                <div>
                  <p className="text-xs text-slate-500">Yearly</p>
                  <p className="text-lg font-bold text-white">{formatCurrency(Number(plan.priceYearly))}</p>
                  {Number(plan.regularPriceYearly) > Number(plan.priceYearly) && <p className="text-xs text-slate-500 line-through">{formatCurrency(Number(plan.regularPriceYearly))}</p>}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs text-slate-400">
                <span>👥 {plan.maxTeamMembers} team members</span>
                <span>🙍 {plan.maxClients} clients</span>
                <span>📅 {plan.maxBookingsPerMonth} bookings/mo</span>
                <span>✉️ {plan.maxEmailsPerMonth ? `${plan.maxEmailsPerMonth.toLocaleString()} emails/mo` : "Unlimited emails"}</span>
                {!!plan.faceCreditsMonthly && <span>🔎 {plan.faceCreditsMonthly.toLocaleString()} Face Search credits/mo</span>}
                <span>🖼️ {plan.maxSitePhotos === 0 ? "No limit on website photos" : `${(plan.maxSitePhotos ?? 300).toLocaleString()} website photos`}</span>
                <span>🎁 {plan.trialDays}d trial</span>
              </div>
              <PlanSwitches planId={plan.id} />
            </div>
          ))}
        </div>
      )}

      {/* Form modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-md p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-white text-lg">{editId ? "Edit Plan" : "New Plan"}</h2>
              <button onClick={() => setShowForm(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5 col-span-2">
                <label className="text-xs text-slate-400">Plan Name *</label>
                <Input value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                  placeholder="Pro" className="bg-slate-800 border-slate-700 text-white h-9" />
              </div>
              <div className="space-y-1.5 col-span-2">
                <label className="text-xs text-slate-400">Slug *</label>
                <Input value={form.slug} onChange={e => setForm(p => ({ ...p, slug: e.target.value }))}
                  placeholder="pro" className="bg-slate-800 border-slate-700 text-white h-9 font-mono" />
              </div>
              <div className="space-y-1.5 col-span-2">
                <label className="text-xs text-slate-400">Short line on the plan card</label>
                <Input value={form.tagline} maxLength={255} onChange={e => setForm(p => ({ ...p, tagline: e.target.value }))}
                  placeholder="Perfect for small studios" className="bg-slate-800 border-slate-700 text-white h-9" />
              </div>
              <div className="space-y-1.5 col-span-2">
                <label className="text-xs text-slate-400">Description (optional)</label>
                <textarea value={form.description} maxLength={2000} rows={2} onChange={e => setForm(p => ({ ...p, description: e.target.value }))}
                  className="w-full rounded-md bg-slate-800 border border-slate-700 text-white text-sm px-3 py-2" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-slate-400">Order (1 = first)</label>
                <Input type="number" value={form.sortOrder} onChange={e => setForm(p => ({ ...p, sortOrder: e.target.value }))}
                  className="bg-slate-800 border-slate-700 text-white h-9" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-slate-400">Monthly price (selling)</label>
                <Input type="number" value={form.priceMonthly} onChange={e => setForm(p => ({ ...p, priceMonthly: e.target.value }))}
                  placeholder="999" className="bg-slate-800 border-slate-700 text-white h-9" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-slate-400">Yearly price (selling)</label>
                <Input type="number" value={form.priceYearly} onChange={e => setForm(p => ({ ...p, priceYearly: e.target.value }))}
                  placeholder="9999" className="bg-slate-800 border-slate-700 text-white h-9" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-slate-400">Regular monthly price</label>
                <Input type="number" min={0} value={form.regularPriceMonthly} onChange={e => setForm(p => ({ ...p, regularPriceMonthly: e.target.value }))}
                  placeholder="Empty = no discount" className="bg-slate-800 border-slate-700 text-white h-9" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-slate-400">Regular yearly price</label>
                <Input type="number" min={0} value={form.regularPriceYearly} onChange={e => setForm(p => ({ ...p, regularPriceYearly: e.target.value }))}
                  placeholder="Empty = no discount" className="bg-slate-800 border-slate-700 text-white h-9" />
              </div>
              <p className="col-span-2 -mt-1 text-[11px] text-slate-500">Studios pay the selling price. A regular price shows struck through beside it, with the % off. New prices count for the next payment; plan changes work them out by themselves.</p>
              <div className="space-y-1.5">
                <label className="text-xs text-slate-400">Max Clients</label>
                <Input type="number" value={form.maxClients} onChange={e => setForm(p => ({ ...p, maxClients: e.target.value }))}
                  className="bg-slate-800 border-slate-700 text-white h-9" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-slate-400">Max Team Members</label>
                <Input type="number" value={form.maxTeamMembers} onChange={e => setForm(p => ({ ...p, maxTeamMembers: e.target.value }))}
                  className="bg-slate-800 border-slate-700 text-white h-9" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-slate-400">Max Bookings/Month</label>
                <Input type="number" value={form.maxBookingsPerMonth} onChange={e => setForm(p => ({ ...p, maxBookingsPerMonth: e.target.value }))}
                  className="bg-slate-800 border-slate-700 text-white h-9" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-slate-400">Emails / Month (0 = no limit)</label>
                <Input type="number" min={0} value={form.maxEmailsPerMonth} onChange={e => setForm(p => ({ ...p, maxEmailsPerMonth: e.target.value }))}
                  className="bg-slate-800 border-slate-700 text-white h-9" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-slate-400">Free Face Search credits / Month (0 = none)</label>
                <Input type="number" min={0} value={form.faceCreditsMonthly} onChange={e => setForm(p => ({ ...p, faceCreditsMonthly: e.target.value }))}
                  className="bg-slate-800 border-slate-700 text-white h-9" />
                <p className="text-[11px] text-slate-500">What is left ends with the month. Bought credits stay.</p>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-slate-400">Website photos (0 = no limit)</label>
                <Input type="number" min={0} max={5000} step={1} value={form.maxSitePhotos} onChange={e => setForm(p => ({ ...p, maxSitePhotos: e.target.value }))}
                  className="bg-slate-800 border-slate-700 text-white h-9" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-slate-400">Trial Days</label>
                <Input type="number" value={form.trialDays} onChange={e => setForm(p => ({ ...p, trialDays: e.target.value }))}
                  className="bg-slate-800 border-slate-700 text-white h-9" />
              </div>
              <div className="col-span-2 flex gap-4">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={form.isActive} onChange={e => setForm(p => ({ ...p, isActive: e.target.checked }))} className="w-4 h-4 rounded" />
                  <span className="text-sm text-slate-300">Active</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={form.isPopular} onChange={e => setForm(p => ({ ...p, isPopular: e.target.checked }))} className="w-4 h-4 rounded" />
                  <span className="text-sm text-slate-300">Mark as Popular</span>
                </label>
              </div>
            </div>

            <Button onClick={save} disabled={saving || !form.name || !form.slug}
              className="w-full h-10 bg-indigo-600 hover:bg-indigo-700 text-white gap-2">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {editId ? "Update Plan" : "Create Plan"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

type Trial = { maxTeamMembers: number; maxPrograms: number; maxEmailsPerMonth: number; maxSitePhotos: number; faceCredits: number };
const TRIAL_FIELDS: { key: keyof Trial; label: string; hint: string }[] = [
  { key: "maxTeamMembers", label: "Team members", hint: "0 = no limit" },
  { key: "maxPrograms", label: "Programs in the trial", hint: "In all, not each month. 0 = no limit" },
  { key: "maxEmailsPerMonth", label: "Emails / Month", hint: "0 = no limit" },
  { key: "maxSitePhotos", label: "Website photos", hint: "0 = no limit" },
  { key: "faceCredits", label: "Face Search credits", hint: "Given once. 0 = none" },
];

/** The free trial's own limits. Every feature is open in a trial; these numbers keep it small. */
function TrialLimits() {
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
    setSaving(true);
    const body = Object.fromEntries(TRIAL_FIELDS.map(f => [f.key, Math.max(0, parseInt(form[f.key]) || 0)]));
    const r = await fetch(`${API}/admin/trial-limits`, { method: "PUT", headers: authH(), body: JSON.stringify(body) }).catch(() => null);
    setSaving(false);
    if (!r?.ok) return notify("Could not save the trial limits. Try again.", { error: true });
    fill(await r.json());
    notify("Free trial limits saved. They apply to every studio on a trial from now.");
  }
  if (!form) return null;
  return (
    <div className="bg-slate-800 border border-slate-700 rounded-xl p-5 space-y-4">
      <div>
        <h2 className="text-base font-semibold text-white">Free trial</h2>
        <p className="text-xs text-slate-400 mt-1">A studio on its free trial can use every feature, within these limits. How long the trial lasts is the Trial Days number on the Professional plan.</p>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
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

type Switch = { key: string; label: string; area: string; included: boolean };

/** What this plan includes: each switch turns a feature on or off for every studio on the plan (at once). */
function PlanSwitches({ planId }: { planId: string }) {
  const [list, setList] = useState<Switch[] | null>(null);
  const [busy, setBusy] = useState("");
  useEffect(() => {
    let on = true;
    fetch(`${API}/admin/plans/${planId}/features`, { headers: authH() }).then(r => (r.ok ? r.json() : [])).then(d => { if (on) setList(Array.isArray(d) ? d : []); }).catch(() => { if (on) setList([]); });
    return () => { on = false; };
  }, [planId]);
  async function flip(f: Switch) {
    setBusy(f.key);
    const r = await fetch(`${API}/admin/plans/${planId}/features`, { method: "PATCH", headers: authH(), body: JSON.stringify({ features: [{ key: f.key, included: !f.included }] }) }).catch(() => null);
    setBusy("");
    if (!r?.ok) return notify("Could not change it. Try again.", { error: true });
    setList(await r.json());
    notify(`${f.label.replace(/^Website: /, "")} ${f.included ? "taken out of" : "added to"} this plan`);
  }
  if (!list) return <div className="pt-2 border-t border-slate-700/60"><Loader2 className="w-4 h-4 animate-spin text-slate-500" /></div>;
  if (!list.length) return null;
  return (
    <div className="pt-3 border-t border-slate-700/60">
      <p className="text-xs font-semibold text-slate-300 mb-2">What&apos;s included</p>
      <ul className="space-y-1.5">
        {list.map(f => (
          <li key={f.key} className="flex items-center gap-2">
            <span className={cn("flex-1 text-xs", f.included ? "text-slate-200" : "text-slate-500 line-through")}>{f.label}</span>
            <button type="button" role="switch" aria-checked={f.included} aria-label={f.label} disabled={busy === f.key} onClick={() => flip(f)}
              className={cn("relative w-9 h-5 rounded-full transition-colors flex-shrink-0 disabled:opacity-50", f.included ? "bg-emerald-500" : "bg-slate-600")}>
              <span className={cn("absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform", f.included && "translate-x-4")} />
            </button>
          </li>
        ))}
      </ul>
      <p className="text-[11px] text-slate-500 mt-2">Studios on this plan get the change at once. These lines also show on the plan card studios see.</p>
    </div>
  );
}
