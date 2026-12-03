"use client";

/**
 * Member panel: my prices (set by the studio, read-only) and my own gear.
 * The member keeps the gear list (names); the studio sets the rent price of each item.
 */
import { useEffect, useState } from "react";
import { BadgeDollarSign, Edit3, Loader2, Package, Wallet } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import { notify } from "@/components/feedback";
import { EmptyState, PageHeader, Tile, type TileColor } from "@/components/ui/apple";
import { FormDrawer } from "@/components/ui/form-kit";
import { Empty, List, Row, Section, card, linkBtn, softBtn } from "@/components/ui/profile-page";
import { SetupEditor, gearRents, setupToItems, unitLabel, type SetupItem } from "@/app/(app)/team/_components/rate-card";
import { Spinner } from "../_components/kit";
import { RatePrice, roleInfo, type MyRates } from "../_components/rates";
import { RateRequests } from "../_components/rate-requests";
import { MyGearCards } from "../_components/my-gear";
import type { MemberPrefs } from "@/lib/member-prefs";

export default function MyRatesPage() {
  const [data, setData] = useState<MyRates | null>(null);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [items, setItems] = useState<SetupItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [prefs, setPrefs] = useState<MemberPrefs | null>(null);
  /** Goes up after the gear list is saved, so the gear cards read it again. */
  const [gearVer, setGearVer] = useState(0);
  /** Goes up when "Ask for new prices" in the header is pressed: the request form opens. */
  const [ask, setAsk] = useState(0);

  useEffect(() => {
    apiFetch(`${API}/member/rates`)
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(setData)
      .catch(() => setFailed(true));
    apiFetch(`${API}/member/prefs`).then(r => (r.ok ? r.json() : null)).then(d => { if (d?.rateRequests) setPrefs(d); }).catch(() => {});
  }, []);

  if (failed) return <EmptyState icon={BadgeDollarSign} title="Couldn't load your rates" text="Check your internet and refresh the page." />;
  if (!data) return <Spinner />;

  function openEditor() {
    setItems(setupToItems(data!.setup));
    setEditing(true);
  }

  async function save() {
    const clean = items.map(i => ({ ...i, name: i.name.trim() })).filter(i => i.name);
    if (!clean.length && data!.setup.length === 0) { setEditing(false); return; } // nothing to save
    setSaving(true);
    try {
      const r = await apiFetch(`${API}/member/setup`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: clean.map(i => ({ id: i.id, category: i.category, name: i.name })) }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { notify(Array.isArray(d?.message) ? d.message[0] : d?.message || "Couldn't save your gear", { error: true }); return; }
      setData(prev => (prev ? { ...prev, setup: d.setup ?? [] } : prev));
      setGearVer(v => v + 1);
      setEditing(false);
      notify("Gear saved");
    } catch { notify("Couldn't save — check your internet", { error: true }); }
    finally { setSaving(false); }
  }

  const noPrices = !data.monthly && data.rates.length === 0;
  const waiting = data.setup.filter(g => gearRents(g).length === 0).length;

  // One card per kind of work; inside it one line per program type and unit (no "Cinematographer" four times).
  const byRole = new Map<string, typeof data.rates>();
  for (const r of [...data.rates].sort((a, b) => (a.workType ?? "").localeCompare(b.workType ?? "") || (a.rateType ?? "").localeCompare(b.rateType ?? ""))) {
    byRole.set(r.roleId, [...(byRole.get(r.roleId) ?? []), r]);
  }
  const hasSetupPrice = data.rates.some(r => r.withSetup != null && r.withSetup > 0);
  const askWaiting = prefs?.rateRequests.some(r => r.status === "pending") ?? false;

  return (
    <div>
      <PageHeader icon={BadgeDollarSign} color="green" title="My rates & gear" sub="What you get for each kind of work, and the gear you own">
        {prefs && !askWaiting ? <button type="button" onClick={() => setAsk(n => n + 1)} className="h-10 px-4 rounded-full bg-[#7D5CEF] hover:bg-[#6B4AE0] text-white text-[14px] font-semibold inline-flex items-center gap-1.5"><BadgeDollarSign className="w-4 h-4" />Ask for new prices</button> : null}
      </PageHeader>

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)] lg:gap-6 lg:items-start">
        {/* Left: what I get, then my requests about it */}
        <div className="min-w-0">
          <Section title="My prices" action={<span className="text-[12.5px] text-[#6B6680]">Set by the studio</span>}>
            {noPrices ? (
              <Empty icon={Wallet} title="No prices set yet" text="The studio hasn't set your prices. Ask the studio in Chat." />
            ) : (
              <div className="space-y-3">
                {data.monthly > 0 && (
                  <List><Row icon={Wallet} color="green" title="Monthly salary" sub="Every month" right={<span className="text-[14.5px] font-bold text-[#17151F] tabular-nums">{formatCurrency(data.monthly)}</span>} /></List>
                )}
                {[...byRole.entries()].map(([roleId, list]) => {
                  const rc = roleInfo(roleId);
                  return (
                    <div key={roleId} className={cn(card, "overflow-hidden")}>
                      <div className="flex items-center gap-3 px-4 pt-3.5 pb-3">
                        <Tile icon={rc.icon} color={rc.tile as TileColor} size={36} />
                        <p className="text-[15.5px] font-bold text-[#17151F]">{rc.label}</p>
                      </div>
                      <ul className="divide-y divide-[#F1EFF6] border-t border-[#F1EFF6]">
                        {list.map((r, i) => (
                          <li key={`${r.rateType}-${r.workType ?? ""}-${i}`} className="flex items-center gap-3 px-4 py-2.5 min-h-[52px]">
                            <div className="min-w-0 flex-1">
                              <p className="text-[14px] font-semibold text-[#17151F] truncate">{r.workType ? (data.workTypes[r.workType] ?? "One program type") : "All programs"}</p>
                              <p className="text-[12.5px] text-[#6B6680] truncate">{unitLabel(r.roleId, r.rateType, r.label)}</p>
                            </div>
                            <div className="flex flex-col items-end flex-shrink-0"><RatePrice r={r} /></div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            )}
            {!noPrices && hasSetupPrice && (
              <p className="text-[12.5px] text-[#6B6680] px-1 mt-2">&quot;With setup&quot; is what you get with your own gear. &quot;Work only&quot; is when the gear is someone else&apos;s.</p>
            )}
          </Section>

          {prefs && <RateRequests data={data} prefs={prefs} onChange={setPrefs} openSignal={ask} />}
        </div>

        {/* Right: my gear, one short line each; open one to change it */}
        <Section title={`My gear${data.setup.length ? ` · ${data.setup.length}` : ""}`}
          action={data.setup.length > 0 ? <button type="button" onClick={openEditor} className={linkBtn}><Edit3 className="w-3.5 h-3.5" />Edit list</button> : undefined}>
          {data.setup.length === 0 ? (
            <Empty icon={Package} title="No gear added" text="Add your own camera, lens, light or drone, so the studio knows what you can bring.">
              <button type="button" onClick={openEditor} className={softBtn}><Package className="w-4 h-4" />Add my gear</button>
            </Empty>
          ) : (
            <MyGearCards categories={Object.fromEntries(data.setup.map(g => [g.id, g.category]))} reloadKey={gearVer} />
          )}
          {data.setup.length > 0 && waiting > 0 && (
            <p className="text-[12.5px] px-1 mt-2 text-[#7A4800]">
              {`${waiting} item${waiting > 1 ? "s" : ""} ha${waiting > 1 ? "ve" : "s"} no rent yet. The studio sets the rent; you can ask for one with "Ask for new prices".`}
            </p>
          )}
        </Section>
      </div>

      <FormDrawer open={editing} onClose={() => { if (!saving) setEditing(false); }} icon={Package} color="deep" title="My gear" sub="Names only — the studio sets the rent"
        footer={<>
          <button type="button" onClick={() => setEditing(false)} disabled={saving} className="h-12 px-6 rounded-full bg-[#F1EFF6] hover:bg-[#E9E6F0] text-[#17151F] text-[15px] font-semibold">Cancel</button>
          <button type="button" onClick={save} disabled={saving} className="flex-1 h-12 rounded-full bg-[#7D5CEF] hover:bg-[#6B4AE0] disabled:opacity-60 text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2">
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}Save my gear
          </button>
        </>}>
        <SetupEditor items={items} onChange={setItems} own />
      </FormDrawer>
    </div>
  );
}
