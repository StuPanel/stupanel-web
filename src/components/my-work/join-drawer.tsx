"use client";

/**
 * "Do you also shoot or edit?": the owner puts themselves on the team (Team page), or changes it later. The same parts as a
 * team member's form (Who, Rates, Setup); no login part, they already have one.
 */
import { useState } from "react";
import { Aperture, Loader2, Plus, X } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { isRec, listOf, useSection, type Read } from "@/lib/use-section";
import { NotLoaded, Waiting } from "@/components/ui/section-state";
import { NO_PAY_SETTINGS, readPaySettings } from "./pay-settings";
import { cn } from "@/lib/utils";
import { currencyPad, currencySymbol } from "@/lib/format";
import { jumpToField } from "@/lib/jump-to-field";
import { askConfirm, notify } from "@/components/feedback";
import { Tile, type TileColor } from "@/components/ui/apple";
import { Field, FormDrawer, FormGroup, MoreDetails, SwitchRow, inputCls } from "@/components/ui/form-kit";
import { Hint } from "@/components/ui/hint";
import { MEMBER_LEVELS } from "@/lib/member-levels";
import { DEFAULT_ROLES, roleConfig } from "@/app/(app)/team/_components/member-drawer";
import { RateEditor, SetupEditor, gearHasRent, itemsToSetup, linesToRates, ratesToLines, setupToItems, type RateLine, type SavedGear, type SavedRate, type SetupItem } from "@/app/(app)/team/_components/rate-card";
import { PayChoice } from "./pay-choice";
import { saveMyWork, setMyWork, type MyWorkStatus, type PayTo } from "@/lib/my-work";

type Tab = "who" | "pay" | "setup";
type Form = MyWorkStatus & { lastRoles: string[]; roleRates: SavedRate[]; setup: SavedGear[] };
const NOBODY = { firstName: "", lastName: "", phone: "", bio: "" };
const readForm: Read<Form> = v => (isRec(v) && typeof v.on === "boolean" && ["memberRoles", "lastRoles", "roleRates", "setup"].every(k => Array.isArray(v[k])) ? v as unknown as Form : null);
type Person = Partial<typeof NOBODY> & { email?: string };
const readPerson: Read<Person> = v => (isRec(v) && typeof v.firstName === "string" ? v as unknown as Person : null);
const readNames = listOf<string>(x => typeof x === "string");

type Props = { status: MyWorkStatus | null; onClose: () => void; onSaved: () => void };
/** Each time it opens it starts from what is saved. */
export function JoinDrawer({ open, ...p }: Props & { open: boolean }) { return open ? <Join {...p} /> : null; }

function Join({ status, onClose, onSaved }: Props) {
  const [tab, setTab] = useState<Tab>("who");
  const form = useSection(`${API}/my-work/form`, readForm), person = useSection(`${API}/profile`, readPerson);
  /** These two can be asked for again while the form is being filled: what was written stays. */
  const names = useSection(`${API}/team/custom-roles`, readNames), settings = useSection(`${API}/companies/settings`, readPaySettings);
  const { types, payMode, studio } = settings.data ?? NO_PAY_SETTINGS;
  const [filled, setFilled] = useState(false);
  const [me, setMe] = useState(NOBODY);
  const [was, setWas] = useState(NOBODY);
  const [email, setEmail] = useState("");
  const [roles, setRoles] = useState<string[]>([]);
  const [levels, setLevels] = useState<Record<string, string>>({});
  const [lines, setLines] = useState<RateLine[]>([]);
  const [gear, setGear] = useState<SetupItem[]>([]);
  const [seen, setSeen] = useState<string[]>([]);
  const [payTo, setPayTo] = useState<PayTo>("me");
  const [web, setWeb] = useState(true);
  /** null = no monthly salary */
  const [salary, setSalary] = useState<string | null>(null);
  /** The studio's own kinds of work after one was added here. */
  const [added, setAdded] = useState<string[] | null>(null);
  const custom = added ?? names.data ?? [];
  const [other, setOther] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState<"" | "save" | "leave">("");
  const [err, setErr] = useState("");
  const on = form.data ? form.data.on : !!status?.on;

  // Filled once, from what is saved.
  if (!filled && form.data && person.data) {
    const f = form.data, p = person.data, mine = { firstName: p.firstName ?? "", lastName: p.lastName ?? "", phone: p.phone ?? "", bio: p.bio ?? "" };
    setFilled(true); setWas(mine); setMe(mine); setEmail(p.email ?? "");
    setRoles(f.on ? f.memberRoles : f.lastRoles); setLevels(f.roleLevels ?? {}); setPayTo(f.payTo); setWeb(f.on ? f.showOnWebsite : true);
    setSalary(Number(f.monthly) > 0 ? String(f.monthly) : null);
    setLines(ratesToLines(f.roleRates)); setGear(setupToItems(f.setup)); setSeen(f.setup.map(g => g.id).filter(Boolean));
  }

  const all = [...DEFAULT_ROLES, ...[...new Set([...custom, ...roles])].filter(c => !DEFAULT_ROLES.some(d => d.id === c)).map(c => roleConfig(c, [c]))];
  const picked = roles.map(id => { const c = roleConfig(id, [id]); return { id, label: c.label, icon: c.icon, tile: c.tile }; });
  const flip = (id: string) => { setErr(""); setRoles(r => (r.includes(id) ? r.filter(x => x !== id) : [...r, id])); };
  const priced = lines.filter(l => roles.includes(l.roleId) && (l.rate || l.withSetup)).length, pieces = gear.filter(g => g.name.trim()).length;
  const TABS: { v: Tab; l: string; n?: number }[] = [{ v: "who", l: "Who" }, { v: "pay", l: "Rates", n: priced }, { v: "setup", l: "Setup", n: pieces }];

  async function addOther() {
    const name = (other ?? "").trim();
    if (!name) return;
    const same = all.find(r => r.label.toLowerCase() === name.toLowerCase());
    if (same) { if (!roles.includes(same.id)) flip(same.id); setOther(null); return; }
    setAdding(true); setErr("");
    const r = await apiFetch(`${API}/team/custom-roles`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) }).catch(() => null);
    const d = await r?.json().catch(() => null);
    setAdding(false);
    if (!r?.ok || !Array.isArray(d)) { setErr(d?.message || "Couldn't add it. Please try again."); return; }
    setAdded(d); setRoles(x => [...x, name]); setOther(null);
  }

  async function save() {
    const fail = (msg: string, t: Tab, field?: string) => { setErr(msg); setTab(t); jumpToField(field); };
    if (!names.data && !added) return fail("Your other kinds of work did not load. Load them again first; what you wrote stays.", "who");
    if (!settings.data) return fail("Your studio's pay settings did not load. Load them again first; what you wrote stays.", "pay");
    if (!me.firstName.trim()) return fail("Please write your name.", "who");
    if (!roles.length) return fail("Choose at least one thing you do.", "who", "roles");
    if (lines.some(l => roles.includes(l.roleId) && l.unit === "custom" && !l.label.trim() && (l.rate || l.withSetup))) return fail("Please name each \"Other\" price.", "pay");
    if (gear.some(g => !g.name.trim() && gearHasRent(g))) return fail("Please write a name for each piece of gear.", "setup");
    if (salary !== null && !(Number(salary) > 0)) return fail("Write your monthly salary, or switch it off.", "pay", "salary");
    setBusy("save"); setErr("");
    // Name, phone and note are the owner's own profile (the same as Settings → My profile): only what changed is sent.
    const diff = Object.fromEntries((Object.keys(NOBODY) as (keyof typeof NOBODY)[]).filter(k => me[k].trim() !== was[k].trim()).map(k => [k, me[k].trim()]));
    if (Object.keys(diff).length) {
      const p = await apiFetch(`${API}/profile`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(diff) }).catch(() => null);
      if (!p?.ok) { const d = await p?.json().catch(() => null); setBusy(""); const m = Array.isArray(d?.message) ? d.message[0] : d?.message; fail(m || "Couldn't save your name or phone. Please try again.", "who"); return; }
      setWas(me);
    }
    const r = await saveMyWork(on ? "/settings" : "/join", {
      memberRoles: roles, roleLevels: Object.fromEntries(Object.entries(levels).filter(([k, v]) => roles.includes(k) && v)), payTo, showOnWebsite: web,
      roleRates: linesToRates(lines, roles), setup: itemsToSetup(gear), setupSeen: seen, monthlySalary: Number(salary) || 0,
    }, on ? "PATCH" : "POST");
    setBusy("");
    if ("error" in r) { setErr(r.error); jumpToField(); return; }
    setMyWork(r.data as MyWorkStatus);
    notify(on ? "Saved" : "You are on the team. My work is now in the menu.");
    onSaved(); onClose();
  }
  async function leave() {
    if (!(await askConfirm({ title: "Stop working on programs?", message: "You are not offered for new shoots or editing, and you leave the team on your website. Your past programs, pay, prices and setup stay as they are, and you can come back any time.", confirmLabel: "Stop", cancelLabel: "Stay" }))) return;
    setBusy("leave"); setErr("");
    const r = await saveMyWork("/leave", {}, "POST");
    setBusy("");
    if ("error" in r) { setErr(r.error); return; }
    setMyWork(r.data as MyWorkStatus);
    notify("You are off the team");
    onSaved(); onClose();
  }

  return (
    <FormDrawer open onClose={() => { if (!busy) onClose(); }} icon={Aperture} color="ink" title={on ? "Your work on the team" : "Do you also shoot or edit?"} sub={on ? "What you do, your prices and your setup" : "Add yourself once. Same login, no second account."}
      footer={<>
        <button type="button" onClick={onClose} disabled={!!busy} className="h-12 px-6 rounded-full bg-[#F1EFF6] hover:bg-[#E9E6F0] text-[#17151F] text-[15px] font-semibold">Cancel</button>
        <button type="button" onClick={save} disabled={!!busy || !filled} className="flex-1 h-12 rounded-full bg-[#7D5CEF] hover:bg-[#6B4AE0] disabled:opacity-60 text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2">
          {busy === "save" && <Loader2 className="w-4 h-4 animate-spin" />}{on ? "Save" : "Add me to the team"}
        </button>
      </>}>
      {!filled ? (form.state === "error" || person.state === "error" ? (
        <div className="rounded-[18px] bg-white"><NotLoaded what="Your details did not load. Check your internet." onRetry={() => { if (form.state === "error") form.retry(); if (person.state === "error") person.retry(); }} className="py-10" /></div>
      ) : <div className="py-16 flex justify-center" role="status" aria-label="Loading"><Loader2 className="w-6 h-6 animate-spin text-[#A29DB3]" /></div>) : <>
      {err && <div role="alert" className="mb-4 px-4 py-3 rounded-[14px] bg-[#FDECEF] text-[#8A2340] text-sm font-medium">{err}</div>}
      <div role="tablist" aria-label="Sections" className="sticky top-0 z-10 -mx-1 px-1 pt-1 pb-3 bg-[#F5F3FA]">
        <div className="grid grid-cols-3 gap-1 p-1 rounded-[14px] bg-[#E9E6F0]">
          {TABS.map(t => (
            <button key={t.v} type="button" role="tab" aria-selected={tab === t.v} onClick={() => { setErr(""); setTab(t.v); }}
              className={cn("h-9 rounded-[11px] text-[13px] font-semibold whitespace-nowrap transition-all inline-flex items-center justify-center gap-1.5", tab === t.v ? "bg-white text-[#17151F] shadow-[0_1px_3px_rgba(22,18,40,.12)]" : "text-[#6B6680] hover:text-[#17151F]")}>
              {t.l}{t.n ? <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#7D5CEF] text-white text-[11px] font-bold inline-flex items-center justify-center">{t.n}</span> : null}
            </button>
          ))}
        </div>
      </div>

      {tab === "who" && <>
        <FormGroup title="You">
          <Field label="Name" required>
            {id => <div className="grid grid-cols-2 gap-2">
              <input id={id} className={inputCls} placeholder="First name" aria-label="First name" maxLength={100} value={me.firstName} onChange={e => setMe(m => ({ ...m, firstName: e.target.value }))} />
              <input className={inputCls} placeholder="Last name" aria-label="Last name" maxLength={100} value={me.lastName} onChange={e => setMe(m => ({ ...m, lastName: e.target.value }))} />
            </div>}
          </Field>
          <Field label="Phone / WhatsApp">
            {id => <input id={id} className={inputCls} type="tel" inputMode="tel" maxLength={30} placeholder="Phone number" value={me.phone} onChange={e => setMe(m => ({ ...m, phone: e.target.value }))} />}
          </Field>
          {email && <Field label="Email" hint="Your own login, already set up.">{id => <input id={id} className={cn(inputCls, "opacity-60")} value={email} disabled />}</Field>}
        </FormGroup>

        <FormGroup title="What you do" note={roles.length ? <>Set a price for each in <button type="button" onClick={() => setTab("pay")} className="font-semibold text-[#5B3FD0]">Rates</button>.</> : "Pick every kind of work you do."}>
          <div data-field="roles" className="px-4 py-3.5 rounded-[20px]">
            <div className="flex flex-wrap gap-2">
              {all.map(r => {
                const is = roles.includes(r.id);
                return (
                  <button key={r.id} type="button" role="checkbox" aria-checked={is} onClick={() => flip(r.id)}
                    className={cn("inline-flex items-center gap-2 h-10 pl-1.5 pr-3.5 rounded-full text-[13px] font-semibold transition-all", is ? "bg-[#17151F] text-white" : "bg-[#F5F3FA] text-[#4A4658] hover:bg-[#EEEBF4]")}>
                    <Tile icon={r.icon} color={r.tile as TileColor} size={28} />{r.label}
                  </button>
                );
              })}
              {other !== null ? (
                <div className="flex items-center gap-1.5 w-full mt-1">
                  <input autoFocus aria-label="Other work" maxLength={60} value={other} onChange={e => setOther(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addOther(); } }} placeholder="e.g. Makeup artist" className={cn(inputCls, "h-10")} />
                  <button type="button" onClick={addOther} disabled={adding || !other.trim()} className="h-10 px-4 rounded-full bg-[#17151F] text-white text-[13px] font-semibold disabled:opacity-50 flex-shrink-0">{adding ? <Loader2 className="w-4 h-4 animate-spin" /> : "Add"}</button>
                  <button type="button" aria-label="Cancel other work" onClick={() => setOther(null)} className="w-10 h-10 rounded-full bg-[#F5F3FA] text-[#6B6680] flex items-center justify-center flex-shrink-0"><X className="w-4 h-4" /></button>
                </div>
              ) : (
                <button type="button" disabled={!names.data && !added} onClick={() => setOther("")} className="disabled:opacity-50 inline-flex items-center gap-1.5 h-10 px-3.5 rounded-full border border-dashed border-[#D8D3E3] text-[13px] font-semibold text-[#5B3FD0] hover:bg-[#F5F3FA]"><Plus className="w-3.5 h-3.5" />Other work</button>
              )}
            </div>
            {!names.data && !added && (names.state === "error" ? <NotLoaded what="Your studio's other kinds of work did not load." onRetry={() => { setErr(""); names.retry(); }} className="py-4" /> : <p role="status" className="mt-3 text-[13px] text-[#6B6680]">Loading your other kinds of work…</p>)}
            {picked.length > 0 && (
              <div className="mt-4 pt-3.5 border-t border-[#F1EFF6]">
                <p className="text-[13px] font-bold text-[#17151F]"><Hint text="How experienced you are at each kind of work. A package can ask for a Lead or Senior on a seat; the people with that level come first when someone is chosen. You can leave it empty." example="Photographer: Lead. Video Editor: no level.">Level</Hint> <span className="font-medium text-[#6B6680]">(optional)</span></p>
                <div className="mt-2 space-y-1.5">
                  {picked.map(r => (
                    <label key={r.id} className="flex items-center gap-2.5 p-1.5 pr-2 rounded-[14px] bg-[#F8F7FB]">
                      <Tile icon={r.icon} color={r.tile as TileColor} size={32} />
                      <span className="flex-1 min-w-0 text-[13.5px] font-semibold text-[#17151F] truncate">{r.label}</span>
                      <select aria-label={`Level for ${r.label}`} value={levels[r.id] ?? ""} onChange={e => setLevels(p => ({ ...p, [r.id]: e.target.value }))}
                        className={cn("h-10 rounded-full border border-[#E4E0EC] bg-white pl-3.5 pr-2 text-[13px] font-bold cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[#7D5CEF]/40", levels[r.id] ? "text-[#5B3FD0]" : "text-[#6B6680]")}>
                        <option value="">No level</option>
                        {MEMBER_LEVELS.map(l => <option key={l.id} value={l.id}>{l.label}</option>)}
                      </select>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        </FormGroup>

        <button type="button" role="switch" aria-checked={web} onClick={() => setWeb(v => !v)} className="mb-5 w-full flex items-center gap-3.5 rounded-[18px] bg-white px-4 py-3.5 text-left shadow-[0_1px_2px_rgba(22,18,40,.05),0_8px_24px_rgba(22,18,40,.05)]">
          <span aria-hidden className="w-11 h-11 rounded-full bg-[#17151F] text-white font-bold flex items-center justify-center flex-shrink-0">{(me.firstName.trim()[0] ?? "O").toUpperCase()}</span>
          <span className="flex-1 min-w-0">
            <span className="block text-[15px] font-semibold text-[#17151F]">Show me on the website</span>
            <span className="block text-[13px] text-[#6B6680]">With the team on the About page{roles.length ? `, as ${picked.slice(0, 2).map(r => r.label).join(", ")}` : ""}</span>
          </span>
          <span aria-hidden className={cn("relative w-[46px] h-[28px] rounded-full transition-colors flex-shrink-0", web ? "bg-[#7D5CEF]" : "bg-[#D5D0E0]")}><span className={cn("absolute top-[2px] left-[2px] w-6 h-6 rounded-full bg-white shadow transition-transform motion-reduce:transition-none", web && "translate-x-[18px]")} /></span>
        </button>

        <MoreDetails sub={me.bio ? "1 filled" : "A note about you"} defaultOpen={!!me.bio}>
          <FormGroup>
            <Field label="Note" hint="Only you and managers see this.">
              {id => <textarea id={id} rows={3} value={me.bio} onChange={e => setMe(m => ({ ...m, bio: e.target.value }))} placeholder="Best at, availability, anything to remember…" className={cn(inputCls, "h-auto py-2.5 resize-none")} />}
            </Field>
          </FormGroup>
        </MoreDetails>
      </>}

      {tab === "pay" && <>
        <FormGroup title={<Hint text="A price for each kind of work, counted per shift, day or program, and it can differ by program type. It fills in by itself when you are put on a program; it can still be changed there." example="Photographer, per day, Muslim wedding: 5,000.">Your prices</Hint>} note={roles.length ? <><strong>Leave a box empty to use the studio price</strong> (shown in grey, set in Settings → Team &amp; Pay).</> : undefined}>
          {settings.data ? <RateEditor payMode={payMode} roles={picked} lines={lines} onChange={setLines} workTypes={types.filter(t => t.active !== false)} allTypes={types} fallback={studio} emptyText="Pick what you do first, then set a price for each." />
            : settings.state === "error" ? <NotLoaded what="Your studio's pay settings did not load, so prices can't be changed yet. What you wrote stays." onRetry={() => { setErr(""); settings.retry(); }} className="py-10" /> : <Waiting s={settings} tall />}
          {!roles.length && <div className="px-4 pb-4"><button type="button" onClick={() => setTab("who")} className="text-[13px] font-semibold text-[#5B3FD0]">← Pick what you do</button></div>}
        </FormGroup>
        <FormGroup title="Monthly salary" note={salary !== null ? "Each month's salary waits in My money. It is a cost of the studio, so the real profit is less by this much." : undefined}>
          <SwitchRow label="I take a monthly salary" hint="On top of, or instead of, the prices above" on={salary !== null} onChange={v => { setErr(""); setSalary(v ? "" : null); }} />
          {salary !== null && (
            <Field label="Salary per month" name="salary" required>
              {id => <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6B6680] text-sm">{currencySymbol().trim()}</span>
                <input id={id} style={{ paddingLeft: currencyPad() }} type="number" inputMode="numeric" min="0" step="500" value={salary} onChange={e => setSalary(e.target.value)} placeholder="0" className={cn(inputCls, "pl-8 tabular-nums")} />
              </div>}
            </Field>
          )}
        </FormGroup>
        <section className="mb-5">
          <h3 className="px-1 mb-2 text-[13px] font-bold text-[#4A4658]">Where should your pay go?</h3>
          <PayChoice value={payTo} onChange={setPayTo} />
          <p className="px-1 mt-2 text-[12.5px] text-[#6B6680]">For new programs. You can change it later, also on a single program.{salary !== null ? " Your salary is not part of this: it always comes to you." : ""}</p>
        </section>
      </>}

      {tab === "setup" && <SetupEditor you items={gear} onChange={setGear} />}

      {on && tab === "who" && (
        <div className="mt-7 pt-5 border-t border-[#E9E6F0]">
          <button type="button" onClick={leave} disabled={!!busy} className="h-11 px-4 rounded-full bg-white text-[14px] font-semibold text-[#A3243F] ring-1 ring-[#F3C4CF] inline-flex items-center gap-2">{busy === "leave" && <Loader2 className="w-4 h-4 animate-spin" />}Take me off the team</button>
        </div>
      )}
      </>}
    </FormDrawer>
  );
}
