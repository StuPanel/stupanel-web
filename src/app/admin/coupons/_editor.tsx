"use client";

/**
 * Make or change a coupon (Faisal 3-DEC-2026: "organised, easy to create").
 * Five short steps top to bottom (code → what they get → works on → who → limits), a ready-made start on top,
 * and a live summary on the right that reads like the studio will see it.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Dices, Loader2, Search, Sparkles, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  AUDIENCES, Form, Named, TEMPLATES, adminApi, days, emptyForm, offerText, randomCode, ruleChips, tk, toBody,
} from "./_kit";

const inp = "w-full h-10 rounded-lg bg-slate-900 border border-slate-700 px-3 text-sm text-white placeholder:text-slate-500 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30";
const label = "block text-xs font-medium text-slate-300 mb-1.5";
const focus = "outline-none focus-visible:ring-2 focus-visible:ring-indigo-400";

function Step({ n, title, sub, children }: { n: number; title: string; sub?: string; children: React.ReactNode }) {
  return (
    <section className="relative pl-11">
      <span className="absolute left-0 top-0 w-7 h-7 rounded-full bg-indigo-500/15 text-indigo-200 text-sm font-semibold flex items-center justify-center" aria-hidden>{n}</span>
      <h3 className="text-sm font-semibold text-white leading-7">{title}</h3>
      {sub && <p className="text-xs text-slate-400 -mt-0.5 mb-3">{sub}</p>}
      <div className={cn("space-y-3", !sub && "mt-2")}>{children}</div>
    </section>
  );
}

/** A big choice button (one of a few). */
function Choice({ on, onClick, title, sub }: { on: boolean; onClick: () => void; title: string; sub?: string }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      className={cn("text-left rounded-lg border px-3 py-2.5 transition-colors cursor-pointer", focus,
        on ? "border-indigo-400 bg-indigo-500/15" : "border-slate-700 bg-slate-900/60 hover:border-slate-500")}>
      <span className="flex items-center gap-2 text-sm font-medium text-white">
        <span className={cn("w-4 h-4 rounded-full border flex items-center justify-center flex-shrink-0", on ? "border-indigo-300 bg-indigo-400" : "border-slate-500")}>
          {on && <Check className="w-3 h-3 text-slate-900" strokeWidth={3} />}
        </span>{title}
      </span>
      {sub && <span className="block text-xs text-slate-400 mt-0.5 pl-6">{sub}</span>}
    </button>
  );
}

function Toggle({ on, onChange, title, sub }: { on: boolean; onChange: (v: boolean) => void; title: string; sub?: string }) {
  return (
    <label className="flex items-start gap-3 cursor-pointer">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 w-4 h-4 accent-indigo-500 flex-shrink-0" />
      <span><span className="block text-sm text-white">{title}</span>{sub && <span className="block text-xs text-slate-400">{sub}</span>}</span>
    </label>
  );
}

function Num({ id, value, onChange, prefix, suffix, placeholder }: { id: string; value: string; onChange: (v: string) => void; prefix?: string; suffix?: string; placeholder?: string }) {
  return (
    <div className="relative">
      {prefix && <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">{prefix}</span>}
      <input id={id} inputMode="numeric" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, ""))}
        className={cn(inp, prefix && "pl-7", suffix && "pr-16")} />
      {suffix && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">{suffix}</span>}
    </div>
  );
}

/** Pick studios by name. */
function StudioPicker({ value, onChange }: { value: Named[]; onChange: (v: Named[]) => void }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Named[]>([]);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => { adminApi<Named[]>(`/coupons/studios?q=${encodeURIComponent(q)}`).then(setHits).catch(() => setHits([])); }, 250);
    return () => clearTimeout(t);
  }, [q, open]);
  const picked = new Set(value.map((s) => s.id));
  return (
    <div className="space-y-2">
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {value.map((s) => (
            <li key={s.id} className="inline-flex items-center gap-1 h-7 pl-2.5 pr-1 rounded-md bg-indigo-500/15 text-indigo-100 text-xs">
              {s.name}
              <button type="button" aria-label={`Remove ${s.name}`} onClick={() => onChange(value.filter((x) => x.id !== s.id))} className={cn("w-5 h-5 rounded hover:bg-indigo-500/30 flex items-center justify-center", focus)}><X className="w-3 h-3" /></button>
            </li>
          ))}
        </ul>
      )}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
        <input value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
          placeholder="Search a studio by name" aria-label="Search a studio" className={cn(inp, "pl-9")} />
        {open && hits.length > 0 && (
          <ul className="absolute z-20 mt-1 w-full max-h-56 overflow-auto rounded-lg border border-slate-700 bg-slate-900 shadow-xl">
            {hits.map((s) => (
              <li key={s.id}>
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { if (!picked.has(s.id)) onChange([...value, { id: s.id, name: s.name }]); setQ(""); }}
                  className="w-full text-left px-3 py-2 text-sm text-slate-200 hover:bg-slate-800 flex items-center justify-between">
                  {s.name}{picked.has(s.id) && <Check className="w-4 h-4 text-indigo-300" />}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export function CouponEditor({ start, editId, plans, onClose, onSaved }: {
  start: Form; editId: string | null; plans: Named[]; onClose: () => void; onSaved: (msg: string, codes?: string[]) => void;
}) {
  const [f, setF] = useState<Form>(start);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => { first.current?.focus(); }, []);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", esc); return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  const offer = offerText(f);
  const chips = useMemo(() => ruleChips({
    forPlans: f.forPlans, forCredits: f.forCredits, planIds: f.forPlans && !f.allPlans ? f.planIds : [], interval: f.forPlans ? f.interval : "any",
    audience: f.audience, companyIds: f.onlyStudios ? f.studios.map((s) => s.id) : [], perStudio: Number(f.perStudio) || 1, minAmount: Number(f.minAmount) || null,
  }, plans), [f, plans]);

  function pickTemplate(t: (typeof TEMPLATES)[number]) {
    setF({ ...emptyForm, ...t.form, code: t.form.bulk ? "" : f.code, prefix: t.form.bulk ? "EXPO" : "" });
    setErr("");
  }

  async function save() {
    setErr("");
    if (f.bulk ? !f.groupName.trim() : !f.code.trim()) { setErr(f.bulk ? "Give the group a name." : "Type a code, or press Make one."); return; }
    if (f.discountType !== "none" && !(Number(f.discountValue) > 0)) { setErr(f.discountType === "percent" ? "Type the percent off." : "Type the taka off."); return; }
    if (!f.forPlans && !f.forCredits) { setErr("Choose what the code works on: a plan, credits or both."); return; }
    if (f.forPlans && !f.allPlans && !f.planIds.length) { setErr("Choose at least one plan, or tick Any plan."); return; }
    if (f.onlyStudios && !f.studios.length) { setErr("Choose at least one studio, or untick Only these studios."); return; }
    setBusy(true);
    try {
      const body = toBody(f);
      if (editId) {
        await adminApi(`/coupons/${editId}`, { method: "PATCH", body: JSON.stringify(body) });
        onSaved(`${f.code} is saved.`);
      } else if (f.bulk) {
        const r = await adminApi<{ count: number; codes: string[] }>(`/coupons/bulk`, { method: "POST", body: JSON.stringify({ ...body, count: Number(f.count) || 0, prefix: f.prefix, groupName: f.groupName.trim(), maxUses: body.maxUses ?? 1 }) });
        onSaved(`${r.count} codes made in "${f.groupName.trim()}".`, r.codes);
      } else {
        await adminApi(`/coupons`, { method: "POST", body: JSON.stringify({ ...body, code: f.code }) });
        onSaved(`${f.code.toUpperCase()} is ready to share.`);
      }
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  const title = editId ? `Change ${f.code}` : f.bulk ? "Many codes at once" : "New coupon";
  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="ce-title">
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 bg-black/60 cursor-default" />
      <div className="relative w-full max-w-5xl h-full bg-slate-900 border-l border-slate-700 flex flex-col">
        <header className="px-5 sm:px-6 h-16 flex items-center justify-between border-b border-slate-800 flex-shrink-0">
          <h2 id="ce-title" className="text-lg font-semibold text-white">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className={cn("w-10 h-10 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 flex items-center justify-center", focus)}><X className="w-5 h-5" /></button>
        </header>

        <div className="flex-1 overflow-y-auto">
          <div className="grid lg:grid-cols-[1fr_320px]">
            <div className="p-5 sm:p-6 space-y-8 min-w-0">
              {!editId && (
                <div>
                  <p className="text-xs font-medium text-slate-300 mb-2 flex items-center gap-1.5"><Sparkles className="w-3.5 h-3.5 text-indigo-300" />Start from a ready one, or fill in below</p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2">
                    {TEMPLATES.map((t) => (
                      <button key={t.key} type="button" onClick={() => pickTemplate(t)}
                        className={cn("text-left rounded-lg border border-slate-700 bg-slate-800/60 hover:border-indigo-400 px-3 py-2.5 transition-colors cursor-pointer", focus)}>
                        <span className="block text-sm font-medium text-white">{t.name}</span>
                        <span className="block text-xs text-slate-400 mt-0.5 leading-snug">{t.sub}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <Step n={1} title={f.bulk ? "The codes" : "The code"} sub={f.bulk ? "Each code works once. Good for events, partners and giveaways." : "What the studio types. Letters and numbers, easy to say on the phone."}>
                {!editId && (
                  <div className="flex gap-2">
                    <Choice on={!f.bulk} onClick={() => set("bulk", false)} title="One code" sub="Like EID25, shared with many" />
                    <Choice on={f.bulk} onClick={() => setF((x) => ({ ...x, bulk: true, maxUses: x.maxUses || "1" }))} title="Many codes" sub="Like EXPO-7KQ2MD, one each" />
                  </div>
                )}
                {f.bulk ? (
                  <div className="grid sm:grid-cols-3 gap-3">
                    <div><label htmlFor="c-group" className={label}>Group name</label><input id="c-group" ref={first} value={f.groupName} onChange={(e) => set("groupName", e.target.value)} placeholder="Wedding Expo 2027" className={inp} maxLength={80} /></div>
                    <div><label htmlFor="c-prefix" className={label}>Codes start with</label><input id="c-prefix" value={f.prefix} onChange={(e) => set("prefix", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20))} placeholder="EXPO" className={cn(inp, "font-mono uppercase")} /></div>
                    <div><label htmlFor="c-count" className={label}>How many</label><Num id="c-count" value={f.count} onChange={(v) => set("count", v)} suffix="codes" /></div>
                  </div>
                ) : (
                  <div className="grid sm:grid-cols-[1fr_auto] gap-2 items-end">
                    <div>
                      <label htmlFor="c-code" className={label}>Code</label>
                      <input id="c-code" ref={first} value={f.code} disabled={!!editId} onChange={(e) => set("code", e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 40))}
                        placeholder="EID25" className={cn(inp, "font-mono text-base tracking-wide uppercase disabled:opacity-60")} />
                    </div>
                    {!editId && (
                      <button type="button" onClick={() => set("code", randomCode())} className={cn("h-10 px-3 rounded-lg border border-slate-600 text-sm text-slate-200 hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer", focus)}>
                        <Dices className="w-4 h-4" />Make one
                      </button>
                    )}
                  </div>
                )}
                <div>
                  <label htmlFor="c-note" className={label}>Note for the team <span className="text-slate-500 font-normal">(studios do not see it)</span></label>
                  <input id="c-note" value={f.description} onChange={(e) => set("description", e.target.value)} placeholder="Facebook post, 1 December" className={inp} maxLength={300} />
                </div>
              </Step>

              <Step n={2} title="What the studio gets" sub="Money off, free extras, or both.">
                <div className="grid grid-cols-3 gap-2">
                  <Choice on={f.discountType === "percent"} onClick={() => set("discountType", "percent")} title="Percent off" />
                  <Choice on={f.discountType === "fixed"} onClick={() => set("discountType", "fixed")} title="Taka off" />
                  <Choice on={f.discountType === "none"} onClick={() => set("discountType", "none")} title="No money off" />
                </div>
                {f.discountType !== "none" && (
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="c-value" className={label}>{f.discountType === "percent" ? "Percent off" : "Taka off"}</label>
                      <Num id="c-value" value={f.discountValue} onChange={(v) => set("discountValue", v)} prefix={f.discountType === "fixed" ? "৳" : undefined} suffix={f.discountType === "percent" ? "%" : undefined} placeholder={f.discountType === "percent" ? "25" : "200"} />
                    </div>
                    {f.discountType === "percent" && (
                      <div>
                        <label htmlFor="c-cap" className={label}>Most taka off <span className="text-slate-500 font-normal">(optional)</span></label>
                        <Num id="c-cap" value={f.maxDiscount} onChange={(v) => set("maxDiscount", v)} prefix="৳" placeholder="No limit" />
                      </div>
                    )}
                  </div>
                )}
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="c-days" className={label}>Free days on the plan</label>
                    <Num id="c-days" value={f.bonusDays} onChange={(v) => set("bonusDays", v.replace(/\D/g, ""))} suffix="days" placeholder="0" />
                    <div className="flex gap-1.5 mt-1.5">
                      {[7, 30, 60, 90].map((d) => (
                        <button key={d} type="button" onClick={() => setF((x) => ({ ...x, bonusDays: String(d), forPlans: true }))} className={cn("h-7 px-2 rounded-md text-xs cursor-pointer", focus, Number(f.bonusDays) === d ? "bg-indigo-500 text-white" : "bg-slate-800 text-slate-300 hover:bg-slate-700")}>{days(d)}</button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label htmlFor="c-credits" className={label}>Free Face Search credits</label>
                    <Num id="c-credits" value={f.bonusCredits} onChange={(v) => set("bonusCredits", v.replace(/\D/g, ""))} suffix="credits" placeholder="0" />
                    <p className="text-xs text-slate-500 mt-1.5">Given when the payment is accepted. They never run out.</p>
                  </div>
                </div>
              </Step>

              <Step n={3} title="Works on" sub="What the studio is paying for.">
                <div className="grid sm:grid-cols-2 gap-2">
                  <Choice on={f.forPlans} onClick={() => set("forPlans", !f.forPlans)} title="A plan" sub="Professional, Business…" />
                  <Choice on={f.forCredits} onClick={() => set("forCredits", !f.forCredits)} title="Face Search credits" sub="Credit packs" />
                </div>
                {f.forPlans && (
                  <div className="rounded-lg border border-slate-800 bg-slate-800/40 p-3.5 space-y-3">
                    <div>
                      <p className={label}>Which plans</p>
                      <div className="flex flex-wrap gap-2">
                        <button type="button" aria-pressed={f.allPlans} onClick={() => set("allPlans", true)} className={cn("h-9 px-3 rounded-lg text-sm cursor-pointer", focus, f.allPlans ? "bg-indigo-500 text-white" : "bg-slate-800 text-slate-300 hover:bg-slate-700")}>Any plan</button>
                        {plans.map((p) => {
                          const on = !f.allPlans && f.planIds.includes(p.id);
                          return (
                            <button key={p.id} type="button" aria-pressed={on} onClick={() => setF((x) => ({ ...x, allPlans: false, planIds: on ? x.planIds.filter((i) => i !== p.id) : [...x.planIds, p.id] }))}
                              className={cn("h-9 px-3 rounded-lg text-sm cursor-pointer", focus, on ? "bg-indigo-500 text-white" : "bg-slate-800 text-slate-300 hover:bg-slate-700")}>{p.name}</button>
                          );
                        })}
                      </div>
                    </div>
                    <div>
                      <p className={label}>Paying</p>
                      <div className="flex flex-wrap gap-2">
                        {([["any", "Monthly or yearly"], ["monthly", "Monthly only"], ["yearly", "Yearly only"]] as const).map(([k, n]) => (
                          <button key={k} type="button" aria-pressed={f.interval === k} onClick={() => set("interval", k)} className={cn("h-9 px-3 rounded-lg text-sm cursor-pointer", focus, f.interval === k ? "bg-indigo-500 text-white" : "bg-slate-800 text-slate-300 hover:bg-slate-700")}>{n}</button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
                <div className="sm:w-1/2">
                  <label htmlFor="c-min" className={label}>Smallest payment <span className="text-slate-500 font-normal">(optional)</span></label>
                  <Num id="c-min" value={f.minAmount} onChange={(v) => set("minAmount", v)} prefix="৳" placeholder="Any amount" />
                </div>
              </Step>

              <Step n={4} title="Who can use it">
                <div className="grid sm:grid-cols-2 gap-2">
                  {AUDIENCES.map((a) => <Choice key={a.key} on={f.audience === a.key} onClick={() => set("audience", a.key)} title={a.name} sub={a.sub} />)}
                </div>
                <Toggle on={f.onlyStudios} onChange={(v) => set("onlyStudios", v)} title="Only these studios" sub="A private code. Other studios get “This code is not for your studio”." />
                {f.onlyStudios && <StudioPicker value={f.studios} onChange={(v) => set("studios", v)} />}
              </Step>

              <Step n={5} title="Limits" sub="Leave empty for no limit.">
                <div className="grid sm:grid-cols-2 gap-3">
                  <div><label htmlFor="c-from" className={label}>Starts</label><input id="c-from" type="date" value={f.validFrom} onChange={(e) => set("validFrom", e.target.value)} className={cn(inp, "[color-scheme:dark]")} /></div>
                  <div><label htmlFor="c-until" className={label}>Ends (last day)</label><input id="c-until" type="date" value={f.validUntil} onChange={(e) => set("validUntil", e.target.value)} className={cn(inp, "[color-scheme:dark]")} /></div>
                  <div>
                    <label htmlFor="c-max" className={label}>{f.bulk ? "Uses of each code" : "Uses in all"}</label>
                    <Num id="c-max" value={f.maxUses} onChange={(v) => set("maxUses", v.replace(/\D/g, ""))} suffix="times" placeholder="No limit" />
                  </div>
                  <div>
                    <label htmlFor="c-per" className={label}>Payments per studio</label>
                    <Num id="c-per" value={f.perStudio} onChange={(v) => set("perStudio", v.replace(/\D/g, ""))} suffix="times" placeholder="1" />
                    <p className="text-xs text-slate-500 mt-1">3 = the next 3 payments, like “first 3 months”.</p>
                  </div>
                </div>
                <Toggle on={f.isActive} onChange={(v) => set("isActive", v)} title="Turned on" sub="Untick to save it paused." />
              </Step>
            </div>

            {/* Live summary */}
            <aside className="border-t lg:border-t-0 lg:border-l border-slate-800 bg-slate-950/40 p-5 sm:p-6">
              <div className="lg:sticky lg:top-6 space-y-4">
                <p className="text-xs font-medium text-slate-400">The studio sees</p>
                <div className="rounded-xl border border-dashed border-indigo-400/50 bg-indigo-500/10 p-4">
                  <p className="font-mono text-lg font-bold text-white tracking-wide break-all">{f.bulk ? `${f.prefix || "CODE"}-7KQ2MD` : f.code || "YOURCODE"}</p>
                  <p className={cn("text-sm mt-1", offer ? "text-indigo-100" : "text-slate-500")}>{offer || "Choose what they get"}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-400 mb-2">Rules</p>
                  <ul className="space-y-1.5 text-sm text-slate-200">
                    {chips.map((c) => <li key={c} className="flex gap-2"><Check className="w-4 h-4 text-indigo-300 flex-shrink-0 mt-0.5" />{c}</li>)}
                    <li className="flex gap-2"><Check className="w-4 h-4 text-indigo-300 flex-shrink-0 mt-0.5" />
                      {f.bulk ? `${Number(f.count) || 0} codes, each ${Number(f.maxUses) > 1 ? `${f.maxUses} times` : "once"}` : f.maxUses ? `${f.maxUses} uses in all` : "No limit on uses"}
                    </li>
                    {(f.validFrom || f.validUntil) && (
                      <li className="flex gap-2"><Check className="w-4 h-4 text-indigo-300 flex-shrink-0 mt-0.5" />
                        {f.validFrom && f.validUntil ? `${f.validFrom} to ${f.validUntil}` : f.validFrom ? `From ${f.validFrom}` : `Until ${f.validUntil}`}
                      </li>
                    )}
                    {f.minAmount && <li className="flex gap-2"><Check className="w-4 h-4 text-indigo-300 flex-shrink-0 mt-0.5" />Payment of {tk(Number(f.minAmount))} or more</li>}
                  </ul>
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">On a plan the studio gets one discount: this coupon or its first-month trial offer, whichever saves more.</p>
              </div>
            </aside>
          </div>
        </div>

        <footer className="px-5 sm:px-6 py-3 border-t border-slate-800 flex items-center gap-3 flex-shrink-0 bg-slate-900">
          {err ? <p role="alert" className="flex-1 text-sm text-rose-300">{err}</p> : <span className="flex-1" />}
          <button type="button" onClick={onClose} className={cn("h-10 px-4 rounded-lg text-sm text-slate-300 hover:bg-slate-800 cursor-pointer", focus)}>Cancel</button>
          <button type="button" onClick={() => void save()} disabled={busy}
            className={cn("h-10 px-5 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60", focus)}>
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}{editId ? "Save changes" : f.bulk ? `Make ${Number(f.count) || 0} codes` : "Create coupon"}
          </button>
        </footer>
      </div>
    </div>
  );
}
