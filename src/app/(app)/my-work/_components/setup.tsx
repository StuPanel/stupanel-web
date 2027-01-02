"use client";

/** What the owner does, where their pay goes, their prices, their gear and the days they can't work. */
import { useState } from "react";
import { BadgeDollarSign, Edit3, Loader2, Package, Plus } from "lucide-react";
import { API_URL as API } from "@/lib/api";
import { useSection } from "@/lib/use-section";
import { Waiting, NotLoaded } from "@/components/ui/section-state";
import { NO_PAY_SETTINGS, readPaySettings } from "@/components/my-work/pay-settings";
import { cn } from "@/lib/utils";
import { jumpToField } from "@/lib/jump-to-field";
import { formatCurrency } from "@/lib/format";
import { notify } from "@/components/feedback";
import { FormDrawer } from "@/components/ui/form-kit";
import { Empty, card, linkBtn, softBtn } from "@/components/ui/profile-page";
import { RateEditor, SetupEditor, gearHasRent, itemsToSetup, linesToRates, ratesToLines, setupToItems, unitLabel, type RateLine, type RoleInfo, type SetupItem } from "@/app/(app)/team/_components/rate-card";
import { roleConfig } from "@/app/(app)/team/_components/member-drawer";
import { DaysOffSection } from "@/app/member/_components/prefs";
import { MyGearCards } from "@/app/member/_components/my-gear";
import { PayChoice } from "@/components/my-work/pay-choice";
import { rolesText } from "@/lib/member-levels";
import { saveMyWork, setMyWork, type MyWork, type MyWorkStatus, type PayTo } from "@/lib/my-work";

export function Setup({ d, old, reload, openJoin }: { d: MyWork; /** What is shown is from before. */ old: boolean; reload: () => Promise<unknown>; openJoin: () => void }) {
  const [payBusy, setPayBusy] = useState(false);
  const [edit, setEdit] = useState<"" | "rates" | "gear">("");
  const [lines, setLines] = useState<RateLine[]>([]);
  const [items, setItems] = useState<SetupItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const [gearVer, setGearVer] = useState(0);
  /** How the studio pays, its program types and its own prices. Prices are not set without them. */
  const settings = useSection(`${API}/companies/settings`, readPaySettings), { types, payMode, studio } = settings.data ?? NO_PAY_SETTINGS;
  const label = (id: string) => roleConfig(id, d.memberRoles).label;

  async function choose(payTo: PayTo) {
    setPayBusy(true);
    const r = await saveMyWork("/settings", { payTo });
    if ("error" in r) notify(r.error, { error: true });
    else { setMyWork(r.data as MyWorkStatus); notify("Saved for new programs"); }
    await reload();
    setPayBusy(false);
  }
  async function save() {
    if (edit === "rates" && !settings.data) return;
    if (edit === "rates" && lines.some(l => l.unit === "custom" && !l.label.trim() && (l.rate || l.withSetup))) { setErr('Please name each "Other" price.'); jumpToField(); return; }
    if (edit === "gear" && items.some(g => !g.name.trim() && gearHasRent(g))) { setErr("Please write a name for each piece of gear."); jumpToField(); return; }
    setSaving(true); setErr("");
    const r = await saveMyWork("/settings", edit === "rates" ? { roleRates: linesToRates(lines) } : { setup: itemsToSetup(items), setupSeen: d.setup.map(g => g.id) });
    setSaving(false);
    if ("error" in r) { setErr(r.error); return; }
    notify(edit === "rates" ? "Prices saved" : "Setup saved");
    setEdit(""); await reload(); setGearVer(v => v + 1);
  }
  const roles: RoleInfo[] = d.memberRoles.map(id => { const c = roleConfig(id, d.memberRoles); return { id, label: c.label, icon: c.icon, tile: c.tile }; });
  const rates = d.roleRates.filter(r => Number(r.rate) > 0 || Number(r.withSetup) > 0);

  return (
    <div className="lg:grid lg:grid-cols-2 lg:gap-5 lg:items-start">
      <div className="min-w-0">
        <section className={cn(card, "p-5 mb-5 flex items-start gap-3")} aria-label="What you do">
          <div className="flex-1 min-w-0"><h2 className="text-[17px] font-bold text-[#17151F]">What you do</h2>
            <p className="mt-1 text-[14px] text-[#4A4658]">{rolesText(d.memberRoles, d.roleLevels, label) || "Not on the team now"}</p>
            <p className="text-[13px] text-[#6B6680]">{d.showOnWebsite ? "Shown with the team on your website" : "Not shown on your website"}</p></div>
          <button type="button" disabled={old} onClick={openJoin} className="disabled:opacity-50 h-10 px-4 rounded-full bg-[#F1EFF6] hover:bg-[#E9E6F0] text-[14px] font-semibold text-[#17151F]">{d.on ? "Change" : "Come back"}</button>
        </section>
        <section className={cn(card, "p-5 mb-5")} aria-label="Where your pay goes">
          <h2 className="text-[17px] font-bold text-[#17151F]">Where your pay goes</h2>
          <p className="mt-0.5 mb-3.5 text-[13.5px] text-[#6B6680]">For every new program. You can change it on a single program.</p>
          <PayChoice value={d.payTo} onChange={choose} busy={payBusy || old} />
        </section>
        <section className={cn(card, "mb-5 overflow-hidden")} aria-label="Your prices">
          <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3"><h2 className="text-[17px] font-bold text-[#17151F]">Your prices</h2>
            {roles.length > 0 && <button type="button" disabled={old} onClick={() => { setLines(ratesToLines(d.roleRates)); setErr(""); setEdit("rates"); }} className={linkBtn}><Edit3 className="w-3.5 h-3.5" />{rates.length ? "Change" : "Set prices"}</button>}</div>
          {(d.monthly ?? 0) > 0 && <div className="flex items-center gap-3 px-5 py-3 border-t border-[#EEEBF4]"><span className="flex-1"><span className="block text-[14.5px] font-semibold text-[#17151F]">Monthly salary</span><span className="block text-[13px] text-[#6B6680]">Every month</span></span><span className="text-[15px] font-bold text-[#17151F] tabular-nums">{formatCurrency(d.monthly)}</span></div>}
          {rates.length ? (
            <ul className="divide-y divide-[#EEEBF4] border-t border-[#EEEBF4]">
              {rates.map((r, i) => (
                <li key={i} className="flex items-center gap-3 px-5 py-3">
                  <span className="flex-1 min-w-0"><span className="block text-[14.5px] font-semibold text-[#17151F]">{label(r.roleId)}</span><span className="block text-[13px] text-[#6B6680]">{unitLabel(r.roleId, r.rateType, r.label)}{r.workType ? `, ${d.workTypes[r.workType] ?? "one program type"}` : ""}</span></span>
                  <span className="text-right">
                    <span className="block text-[15px] font-bold text-[#17151F] tabular-nums">{formatCurrency(Number(r.withSetup) > 0 ? r.withSetup : r.rate)}</span>
                    {Number(r.withSetup) > 0 && <span className="block text-[12px] text-[#6B6680] tabular-nums">with setup{Number(r.rate) > 0 ? `, ${formatCurrency(r.rate)} without` : ""}</span>}
                  </span>
                </li>
              ))}
            </ul>
          ) : (d.monthly ?? 0) > 0 ? null : <p className="px-5 pb-5 text-[14px] text-[#6B6680]">Set your prices once, and your amount fills itself on every program. {studio.length ? "Until then the studio's own prices are used." : ""}</p>}
        </section>
      </div>

      <div className="min-w-0">
        <section className="mb-5" aria-label="Your setup">
          <div className="px-1 mb-2 flex items-center justify-between min-h-[24px]"><h2 className="text-[17px] font-bold text-[#17151F]">Your setup</h2>
            {d.setup.length > 0 && <button type="button" disabled={old} onClick={() => { setItems(setupToItems(d.setup)); setErr(""); setEdit("gear"); }} className={linkBtn}><Edit3 className="w-3.5 h-3.5" />Edit list and rent</button>}</div>
          {d.setup.length ? <MyGearCards own categories={Object.fromEntries(d.setup.map(g => [g.id, g.category]))} reloadKey={gearVer} /> : (
            <Empty icon={Package} title="No setup added" text="Add your own camera, lens, light or drone. You can mark one in service, or let others rent it.">
              <button type="button" disabled={old} onClick={() => { setItems([]); setErr(""); setEdit("gear"); }} className={softBtn}><Plus className="w-4 h-4" />Add my setup</button>
            </Empty>
          )}
        </section>
        <DaysOffSection own locked={old} prefs={{ daysOff: d.daysOff, payout: null, rateRequests: [] }} onChange={() => { reload(); }} />
      </div>

      <FormDrawer open={!!edit} onClose={() => { if (!saving) setEdit(""); }} icon={edit === "gear" ? Package : BadgeDollarSign} color={edit === "gear" ? "deep" : "green"} title={edit === "gear" ? "Your setup" : "Your prices"} sub={edit === "gear" ? "Your gear, and the rent you get when someone else uses it" : "What your own work costs a program"}
        footer={<>
          <button type="button" onClick={() => setEdit("")} disabled={saving} className="h-12 px-6 rounded-full bg-[#F1EFF6] hover:bg-[#E9E6F0] text-[#17151F] text-[15px] font-semibold">Cancel</button>
          <button type="button" onClick={save} disabled={saving || (edit === "rates" && !settings.data)} className="flex-1 h-12 rounded-full bg-[#7D5CEF] hover:bg-[#6B4AE0] disabled:opacity-60 text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2">{saving && <Loader2 className="w-4 h-4 animate-spin" />}Save</button>
        </>}>
        {err && <div role="alert" className="mb-4 px-4 py-3 rounded-[14px] bg-[#FDECEF] text-[#8A2340] text-sm font-medium">{err}</div>}
        {edit === "rates" && !settings.data && <div className={card}>{settings.state === "error" ? <NotLoaded what="Your studio's pay settings did not load, so prices can't be changed yet. What you wrote stays." onRetry={settings.retry} className="py-10" /> : <Waiting s={settings} tall />}</div>}
        {edit === "rates" && settings.data && <div className={card}><RateEditor payMode={payMode} roles={roles} lines={lines} onChange={setLines} workTypes={types.filter(t => t.active !== false)} allTypes={types} fallback={studio} /></div>}
        {edit === "gear" && <SetupEditor you items={items} onChange={setItems} />}
      </FormDrawer>
    </div>
  );
}
