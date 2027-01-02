"use client";

/**
 * Packages — ready-made offers a studio sells (e.g. "Wedding Premium").
 * A package follows the studio's own setup: its days are the parts of a Program type
 * (Settings → Program types), its team uses the studio's roles (incl. custom ones).
 * Picking a package in a program fills price, type and days; in a quote it fills the first line.
 */
import { useState, useEffect, useCallback, useMemo, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Package as HeaderIcon, Plus, Edit3, Trash2, Loader2, Package, CheckCircle2, Eye, EyeOff, Search, X, Copy, PackagePlus, Check, ChevronDown, Rows3, Globe, Images } from "lucide-react";
import { CARD_SHADOW, Chips, EmptyState, MainButton, PageHeader, RowsSkeleton, SearchField, Tile } from "@/components/ui/apple";
import { Field, FormDrawer, FormGroup, SwitchRow, inputCls } from "@/components/ui/form-kit";
import { askConfirm, notify } from "@/components/feedback";
import { apiFetch, API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { CURRENCY_OPTIONS, currencySymbol, formatCurrency, getStudioCurrency } from "@/lib/format";
import { matches } from "@/components/list-ui";
import { TEAM_ROLES } from "../team/_components/rate-card";
import { DELIVERY_METHODS, dayLabel, planStaffing, summaryLines, type Pkg, type PlanDay, type StaffingLine } from "./_components/summary";
import { DayPlanEditor, newDay } from "./_components/day-plan";
import { PlanTeam } from "./_components/plan-team";
import { Hint } from "@/components/ui/hint";
import { DEFAULT_SHIFTS, activeShifts, type StudioShift } from "@/lib/shifts";
import { jumpToField } from "@/lib/jump-to-field";
import { TabBar, useTab } from "@/components/ui/profile-page";
import { sendJson } from "@/lib/saver";
import { isRec, useLast, useSection, type Read } from "@/lib/use-section";
import { NotFresh, NotLoaded, Waiting } from "@/components/ui/section-state";
import { ExtraDrawer, ExtrasList, draftOf, readExtras } from "./_components/extras";
import { ReadyDrawer, offerWebsiteUpdate } from "./_components/ready-drawer";
import { ComparisonDrawer, PosterDrawer } from "./_components/poster/poster-drawer";

type WorkType = { id: string; name: string; active: boolean; events: { id: string; name: string }[] };

type Form = {
  name: string; description: string; category: string; basePrice: string; currency: string; priceIsNegotiable: boolean;
  durationUnit: "hours" | "days"; durationHours: string; durationDays: string; deliveryDays: string;
  days: string[]; staffing: StaffingLine[]; photoEditCount: string; photoEditAll: boolean; trailerCount: string; fullVideoCount: string;
  extras: string[]; deliveryMethod: string; note: string; isActive: boolean; isVisibleInPortal: boolean;
  /** Client corrections after delivery: "" = the studio's setting, "yes" / "no"; and how many per video or photo set ("0" = no limit). */
  corrections: "" | "yes" | "no"; correctionLimit: string;
  /** Each day's team (kept by day name, so unticking a day does not lose it). */
  plan: PlanDay[];
};
const num = (v: string) => (v.trim() === "" ? null : Number(v));
const str = (v: number | undefined | null) => (v == null ? "" : String(v));

// ─── Drawer ───────────────────────────────────────────────────────────────────
/** The studio's program types, shifts and own kinds of work: a day plan may only be saved with the real ones. */
type Setup = { state: "loading" | "error" | "ready"; retry: () => void };
function PackageDrawer({ open, onClose, onSaved, editing, workTypes, customRoles, shifts, setup }: {
  open: boolean; onClose: () => void; onSaved: () => void; editing?: Pkg | null;
  workTypes: WorkType[]; customRoles: string[]; shifts: StudioShift[]; setup: Setup;
}) {
  const isEdit = !!editing;
  const blank = (): Form => ({
    name: "", description: "", category: "", basePrice: "", currency: getStudioCurrency(), priceIsNegotiable: true,
    durationUnit: "hours", durationHours: "", durationDays: "", deliveryDays: "",
    days: [], staffing: [], photoEditCount: "", photoEditAll: false, trailerCount: "", fullVideoCount: "",
    extras: [], deliveryMethod: "", note: "", isActive: true, isVisibleInPortal: false,
    corrections: "", correctionLimit: "2", plan: [],
  });
  const [f, setF] = useState<Form>(blank);
  const [typedDay, setTypedDay] = useState("");
  const [newExtra, setNewExtra] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Is this package on the studio website? (Website → Packages keeps a link to the package it was made from.)
  const [webOf, setWeb] = useState<{ id: string; on: boolean; hidden: boolean; offer: string } | null>(null);
  const editingId = editing?.id;
  useEffect(() => {
    let off = false;
    if (!open || !editingId) return;
    apiFetch(`${API}/site`).then(r => (r.ok ? r.json() : null)).then((d: { content?: { offers?: { id: string; src?: string | null; hidden?: boolean }[] } } | null) => {
      if (off) return;
      const o = d?.content?.offers?.find(x => x.src === editingId);
      setWeb(d ? { id: editingId, on: !!o, hidden: !!o?.hidden, offer: o?.id ?? "" } : null);
    }).catch(() => { if (!off) setWeb(null); });
    return () => { off = true; };
  }, [open, editingId]);
  // Only for the package that is open now (never the answer of the one opened before).
  const web = webOf && webOf.id === editingId ? webOf : null;

  useEffect(() => {
    if (!open) return;
    setError(""); setTypedDay(""); setNewExtra("");
    setF(editing ? {
      name: editing.name, description: editing.description ?? "", category: editing.category ?? "",
      basePrice: str(editing.basePrice), currency: editing.currency || getStudioCurrency(), priceIsNegotiable: editing.priceIsNegotiable,
      durationUnit: editing.durationUnit ?? "hours", durationHours: str(editing.durationHours), durationDays: str(editing.durationDays),
      deliveryDays: str(editing.deliveryDays), days: (editing.eventTypesIncluded ?? []).map(dayLabel),
      staffing: editing.staffing ?? [], photoEditCount: str(editing.photoEditCount), photoEditAll: !!editing.photoEditAll, trailerCount: str(editing.trailerCount),
      fullVideoCount: str(editing.fullVideoCount), extras: editing.ritualsIncluded ?? [], deliveryMethod: editing.deliveryMethod ?? "",
      note: (editing.staffing?.length ? "" : editing.deliverablesDescription) ?? "",
      isActive: editing.isActive, isVisibleInPortal: editing.isVisibleInPortal,
      corrections: editing.correctionsIncluded == null ? "" : editing.correctionsIncluded ? "yes" : "no",
      correctionLimit: editing.correctionLimit == null ? "2" : String(editing.correctionLimit),
      plan: editing.dayPlan?.days ?? [],
    } : blank());
  }, [open, editing]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF(p => ({ ...p, [k]: v }));
  const type = workTypes.find(w => w.name.toLowerCase() === f.category.trim().toLowerCase());
  const typeParts = type ? (type.events.length ? type.events.map(e => e.name) : [type.name]) : [];
  const roles = [...TEAM_ROLES.map(r => ({ id: r.id, label: r.label })), ...customRoles.filter(c => !TEAM_ROLES.some(r => r.id === c)).map(c => ({ id: c, label: c }))];

  function pickType(name: string) {
    const w = workTypes.find(x => x.name === name);
    const parts = w ? (w.events.length ? w.events.map(e => e.name) : [w.name]) : [];
    // A new type brings its parts as the package's days (keep any extra day the studio typed)
    setF(p => ({ ...p, category: name, days: name ? [...new Set([...parts, ...p.days.filter(d => !typeParts.includes(d))])] : p.days }));
  }
  /** The team of each chosen day, in the days' order; a day seen for the first time starts with the package's team. */
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  /** One line per role (older packages listed a role twice, once per level). */
  const LEVELS = ["lead", "senior", "junior"];
  /** One line for each role + level (an old level that is no longer offered joins the plain role). */
  const mergeRoles = (list: StaffingLine[]) => list.reduce<{ role: string; level?: string; count: number }[]>((out, x) => {
    const level = x.level && LEVELS.includes(x.level) ? x.level : undefined;
    const same = out.find(o => o.role === x.role && o.level === level);
    if (same) same.count = Math.min(99, same.count + x.count); else out.push({ role: x.role, ...(level ? { level } : {}), count: x.count });
    return out;
  }, []);
  const planFor = (names: string[], plan: PlanDay[], seed: StaffingLine[]) =>
    names.map(n => plan.find(d => same(d.name, n)) ?? newDay(n, shifts, mergeRoles(seed)));
  // Worked out once per change (a new day gets its ids here, and keeps them until the form changes).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const planDays = useMemo(() => planFor(f.days, f.plan, f.staffing), [f.days, f.plan, f.staffing, shifts]);
  /** Keeps days that are unticked for now, so ticking one again brings its team back. */
  const setPlan = (next: PlanDay[]) => setF(p => ({ ...p, plan: [...next, ...p.plan.filter(d => !next.some(x => same(x.name, d.name)))] }));
  const toggleDay = (d: string) => set("days", f.days.includes(d) ? f.days.filter(x => x !== d) : [...f.days, d]);
  function addTo(k: "days" | "extras", v: string) {
    const t = v.trim();
    if (!t || f[k].some(x => x.toLowerCase() === t.toLowerCase())) return;
    set(k, [...f[k], t]);
  }

  async function save() {
    if (setup.state !== "ready") return; // the day plan is made from the studio's shifts and roles
    if (!f.name.trim()) { setError("Give the package a name."); jumpToField(); return; }
    for (const [k, label] of [["basePrice", "Price"], ["deliveryDays", "Delivery days"], ["durationHours", "Hours"], ["durationDays", "Days"], ["photoEditCount", "Edited photos"], ["trailerCount", "Trailers"], ["fullVideoCount", "Full videos"]] as const) {
      const v = f[k] as string;
      if (v.trim() && (isNaN(Number(v)) || Number(v) < 0)) { setError(`${label} should be a number.`); return; }
    }
    // A day / extra still in its box counts too — no need to press Add first
    const withTyped = (list: string[], typed: string) => {
      const t = typed.trim();
      return t && !list.some(x => x.toLowerCase() === t.toLowerCase()) ? [...list, t] : list;
    };
    const days = withTyped(f.days, typedDay), extras = withTyped(f.extras, newExtra);
    const plan = days.length ? { days: planFor(days, f.plan, f.staffing) } : null;
    const staffing = plan ? planStaffing(plan) : f.staffing;
    setSaving(true); setError("");
    // Send every field (null / [] clears it) so an edit can remove things too
    const body = {
      name: f.name.trim(), description: f.description.trim() || null, category: f.category.trim() || null,
      basePrice: num(f.basePrice) ?? 0, currency: f.currency, priceIsNegotiable: f.priceIsNegotiable,
      durationUnit: f.durationUnit,
      durationHours: f.durationUnit === "hours" ? num(f.durationHours) : null,
      durationDays: f.durationUnit === "days" && num(f.durationDays) != null ? Math.round(num(f.durationDays)!) : null,
      deliveryDays: num(f.deliveryDays) == null ? null : Math.round(num(f.deliveryDays)!),
      eventTypesIncluded: days, staffing: staffing.map(s => ({ role: s.role, count: s.count, ...(s.level ? { level: s.level } : {}) })),
      dayPlan: plan,
      photoEditCount: num(f.photoEditCount) == null ? null : Math.round(num(f.photoEditCount)!),
      photoEditAll: f.photoEditAll,
      trailerCount: num(f.trailerCount) == null ? null : Math.round(num(f.trailerCount)!),
      fullVideoCount: num(f.fullVideoCount) == null ? null : Math.round(num(f.fullVideoCount)!),
      ritualsIncluded: extras, deliveryMethod: f.deliveryMethod || null,
      deliverablesDescription: f.note.trim() || null,
      isActive: f.isActive, isVisibleInPortal: f.isVisibleInPortal,
      correctionsIncluded: f.corrections === "" ? null : f.corrections === "yes",
      correctionLimit: f.corrections === "yes" ? Number(f.correctionLimit) : null,
    };
    const r = await sendJson(isEdit ? "PATCH" : "POST", isEdit ? `/packages/${editing!.id}` : "/packages", body);
    setSaving(false);
    if (r.status < 200 || r.status >= 300) {
      setError(r.status ? r.message || "Couldn't save. Please try again." : isEdit ? "No answer came, so it may not be saved. Nothing you typed is lost: save it again." : "No answer came, so it is not known if it was added. Look in the list before you add it again.");
      if (!r.status) onSaved(); // the list is read again
      return;
    }
    notify(isEdit ? "Saved" : "Package added");
    onSaved(); onClose();
    // The same package on the website: ask whether to update it there too
    if (isEdit) void offerWebsiteUpdate(editing!.id, askConfirm);
  }

  const sym = currencySymbol(f.currency).trim();
  const chip = (on: boolean) => cn("inline-flex items-center gap-1 h-9 px-3.5 rounded-full text-[13px] font-semibold transition-colors",
    on ? "bg-[#17151F] text-white" : "bg-[#F5F3FA] text-[#4A4658] hover:bg-[#EEEBF4]");
  const smallIn = "w-full h-10 px-3 rounded-[10px] bg-[#F5F3FA] text-[15px] outline-none border border-transparent focus:bg-white focus:border-[#7D5CEF]";
  const hasTeam = planDays.some(d => d.places.some(pl => pl.shifts.some(sh => sh.crew.length > 0)));
  const preview = summaryLines({
    staffing: planDays.length ? planStaffing({ days: planDays }) : f.staffing, durationUnit: f.durationUnit, durationHours: num(f.durationHours) ?? undefined, durationDays: num(f.durationDays) ?? undefined,
    photoEditCount: num(f.photoEditCount) ?? undefined, photoEditAll: f.photoEditAll, trailerCount: num(f.trailerCount) ?? undefined, fullVideoCount: num(f.fullVideoCount) ?? undefined,
    ritualsIncluded: f.extras, deliveryMethod: f.deliveryMethod,
  });

  return (
    <FormDrawer open={open} onClose={onClose} icon={Package} color="violet" title={isEdit ? "Edit package" : "New package"} sub={isEdit ? editing!.name : "A ready-made offer for programs and quotes"}
      footer={<>
        <button type="button" onClick={onClose} className="h-11 px-5 rounded-full bg-[#F5F3FA] text-[#4A4658] text-sm font-semibold">Cancel</button>
        <button type="button" onClick={save} disabled={saving || setup.state !== "ready"}
          className="flex-1 h-11 rounded-full bg-[#7D5CEF] text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50">
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}{isEdit ? "Save changes" : "Add package"}
        </button>
      </>}>
      {error && <p role="alert" className="mb-4 px-4 py-3 rounded-[14px] bg-[#FDECEF] text-[#C2304F] text-sm">{error}</p>}
      {setup.state === "error" && <NotFresh className="mb-4" what="Your program types, shifts and kinds of work did not load, so this package can't be saved yet. What you type stays here." onRetry={setup.retry} />}

      <FormGroup>
        <Field label="Name" required>{id => <input id={id} value={f.name} maxLength={255} onChange={e => set("name", e.target.value)} placeholder="e.g. Wedding Premium" className={inputCls} />}</Field>
        <Field label="Program type" hint={setup.state !== "ready" ? "Your program types are not here yet." : workTypes.length ? "Its parts become the days of this package. Set types in Settings → Program types." : "Add program types in Settings → Program types to fill days by type."}>
          {id => (
            <select id={id} value={type ? type.name : f.category} onChange={e => pickType(e.target.value)} className={cn(inputCls, "cursor-pointer")}>
              <option value="">No type</option>
              {workTypes.map(w => <option key={w.id} value={w.name}>{w.name}</option>)}
              {f.category && !type && <option value={f.category}>{f.category}</option>}
            </select>
          )}
        </Field>
        <div className="grid grid-cols-[1fr_130px]">
          <Field label="Price">{id => (
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6B6680] text-sm">{sym}</span>
              <input id={id} inputMode="decimal" value={f.basePrice} onChange={e => set("basePrice", e.target.value.replace(/[^\d.]/g, ""))} placeholder="0"
                className={inputCls} style={{ paddingLeft: sym.length > 1 ? "3.25rem" : "2rem" }} />
            </div>
          )}</Field>
          <Field label="Currency">{id => (
            <select id={id} value={f.currency} onChange={e => set("currency", e.target.value)} className={cn(inputCls, "cursor-pointer px-2.5")}>
              {CURRENCY_OPTIONS.map(c => <option key={c.value} value={c.value}>{c.value}</option>)}
            </select>
          )}</Field>
        </div>
        <SwitchRow label="Price can change" hint="Shows “negotiable” next to the price" on={f.priceIsNegotiable} onChange={v => set("priceIsNegotiable", v)} />
      </FormGroup>

      <FormGroup title={<Hint text="The days this package covers. They come from the program type; tap one to leave it out, or add your own. When you pick this package in a program, these days are added to it." example="Muslim wedding: Holud, Wedding, Reception.">Days included</Hint>}>
        <div className="p-4">
          <div className="flex flex-wrap gap-2">
            {[...new Set([...typeParts, ...f.days])].map(d => (
              <button key={d} type="button" onClick={() => toggleDay(d)} aria-pressed={f.days.includes(d)} className={chip(f.days.includes(d))}>
                {d}{!typeParts.includes(d) && f.days.includes(d) && <X className="w-3 h-3" />}
              </button>
            ))}
            {!typeParts.length && !f.days.length && <p className="text-[13px] text-[#6B6680]">No days yet — pick a program type or add a day.</p>}
          </div>
          <form className="mt-3 flex gap-2" onSubmit={e => { e.preventDefault(); addTo("days", typedDay); setTypedDay(""); }}>
            <input value={typedDay} onChange={e => setTypedDay(e.target.value)} maxLength={60} placeholder="Add a day, e.g. Reception" aria-label="New day" className={smallIn} />
            <button type="submit" disabled={!typedDay.trim()} className="h-10 px-4 rounded-full bg-[#EEE8FD] text-[#5B3FD0] text-[13px] font-semibold disabled:opacity-50">Add</button>
          </form>
        </div>
        <div className="grid grid-cols-[1fr_auto] items-end gap-3 px-4 py-3.5">
          <div>
            <p className="text-[13px] font-semibold text-[#4A4658] mb-1.5">Coverage</p>
            <input inputMode="decimal" aria-label={f.durationUnit === "days" ? "Coverage in days" : "Coverage in hours"}
              value={f.durationUnit === "days" ? f.durationDays : f.durationHours}
              onChange={e => set(f.durationUnit === "days" ? "durationDays" : "durationHours", e.target.value.replace(/[^\d.]/g, ""))}
              placeholder={f.durationUnit === "days" ? "e.g. 2" : "e.g. 8"} className={inputCls} />
          </div>
          <div role="radiogroup" aria-label="Coverage unit" className="flex h-11 p-1 rounded-full bg-[#F5F3FA]">
            {(["hours", "days"] as const).map(u => (
              <button key={u} type="button" role="radio" aria-checked={f.durationUnit === u} onClick={() => set("durationUnit", u)}
                className={cn("px-3.5 rounded-full text-[13px] font-semibold capitalize", f.durationUnit === u ? "bg-white text-[#17151F] shadow-sm" : "text-[#6B6680]")}>{u}</button>
            ))}
          </div>
        </div>
      </FormGroup>

      <FormGroup title={<Hint text="Say which roles are needed on each day, and how many. When you pick this package in a program, its days, shifts and empty seats are added for you; you only choose the people." example="Wedding: 1 Lead Photographer, 1 Photographer and 1 Cinematographer on the Day shift.">Team for each day</Hint>} note="Roles and numbers only. A role can have a level (Lead, Senior, Junior); clients see it too. You choose the people in the program.">
        {setup.state === "ready" ? <DayPlanEditor days={planDays} onChange={setPlan} roles={roles} shifts={shifts} /> : <Waiting s={setup} />}
      </FormGroup>

      <FormGroup title="What the client gets">
        <div className="grid grid-cols-3">
          <Field label="Edited photos">{id => f.photoEditAll
            ? <button id={id} type="button" onClick={() => set("photoEditAll", false)} title="Change to a number" className={cn(inputCls, "text-left font-semibold text-[#126B66] bg-[#E3F2F1]")}>All</button>
            : <input id={id} inputMode="numeric" value={f.photoEditCount} onChange={e => set("photoEditCount", e.target.value.replace(/\D/g, ""))} placeholder="0" className={inputCls} />}</Field>
          <Field label="Trailers">{id => <input id={id} inputMode="numeric" value={f.trailerCount} onChange={e => set("trailerCount", e.target.value.replace(/\D/g, ""))} placeholder="0" className={inputCls} />}</Field>
          <Field label="Full videos">{id => <input id={id} inputMode="numeric" value={f.fullVideoCount} onChange={e => set("fullVideoCount", e.target.value.replace(/\D/g, ""))} placeholder="0" className={inputCls} />}</Field>
        </div>
        <SwitchRow label="All photos edited" hint="Every photo is edited, A to Z. Clients see “All photos edited” instead of a number." on={f.photoEditAll} onChange={v => set("photoEditAll", v)} />
        <div className="grid grid-cols-2">
          <Field label="Delivery in (days)">{id => <input id={id} inputMode="numeric" value={f.deliveryDays} onChange={e => set("deliveryDays", e.target.value.replace(/\D/g, ""))} placeholder="e.g. 30" className={inputCls} />}</Field>
          <Field label="Delivered via">{id => (
            <select id={id} value={f.deliveryMethod} onChange={e => set("deliveryMethod", e.target.value)} className={cn(inputCls, "cursor-pointer")}>
              <option value="">—</option>
              {DELIVERY_METHODS.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
              {f.deliveryMethod && !DELIVERY_METHODS.some(d => d.value === f.deliveryMethod) && <option value={f.deliveryMethod}>{f.deliveryMethod}</option>}
            </select>
          )}</Field>
        </div>
        <div className={cn("grid", f.corrections === "yes" ? "grid-cols-2" : "grid-cols-1")}>
          <Field label="Changes after delivery" hint={f.corrections === "yes" ? undefined : "With “Included”, the client gets an “Ask for a change” button for each delivered video or photo set. It can be changed on every program."}>{id => (
            <select id={id} value={f.corrections} onChange={e => set("corrections", e.target.value as Form["corrections"])} className={cn(inputCls, "cursor-pointer")}>
              <option value="">Same as Settings → Delivery</option>
              <option value="yes">Included</option>
              <option value="no">Not included</option>
            </select>
          )}</Field>
          {f.corrections === "yes" && (
            <Field label="Times per video" className="pl-0">{id => (
              <select id={id} value={f.correctionLimit} onChange={e => set("correctionLimit", e.target.value)} className={cn(inputCls, "cursor-pointer")}>
                {["1", "2", "3", "5"].map(n => <option key={n} value={n}>{n}</option>)}
                <option value="0">No limit</option>
              </select>
            )}</Field>
          )}
        </div>
        <div className="p-4">
          <p className="text-[13px] font-semibold text-[#4A4658] mb-1.5">Also included</p>
          {f.extras.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-2.5">
              {f.extras.map(x => (
                <button key={x} type="button" onClick={() => set("extras", f.extras.filter(y => y !== x))} aria-label={`Remove ${x}`} className={chip(true)}>{x}<X className="w-3 h-3" /></button>
              ))}
            </div>
          )}
          <form className="flex gap-2" onSubmit={e => { e.preventDefault(); addTo("extras", newExtra); setNewExtra(""); }}>
            <input value={newExtra} onChange={e => setNewExtra(e.target.value)} maxLength={80} placeholder="e.g. Drone shots, Photo album, Same-day edit" aria-label="Also included" className={smallIn} />
            <button type="submit" disabled={!newExtra.trim()} className="h-10 px-4 rounded-full bg-[#EEE8FD] text-[#5B3FD0] text-[13px] font-semibold disabled:opacity-50">Add</button>
          </form>
        </div>
      </FormGroup>

      {preview.length > 0 && (
        <FormGroup title="Preview" note="Quotes copy these lines as the package's description.">
          <div className="p-4">
            <p className="font-bold text-[#17151F]">{f.name || "Package name"}</p>
            <p className="text-[#17151F] font-extrabold mt-0.5">{formatCurrency(num(f.basePrice) ?? 0, f.currency)}{f.priceIsNegotiable && <span className="ml-1.5 text-xs font-semibold text-[#6B6680]">negotiable</span>}</p>
            {f.days.length > 0 && <p className="text-[13px] text-[#5B3FD0] font-semibold mt-1.5">{f.days.join(" · ")}</p>}
            <ul className="mt-2 space-y-1">
              {preview.map((l, i) => <li key={i} className="text-sm text-[#17151F] flex items-start gap-2"><CheckCircle2 className="w-4 h-4 text-[#1F8A5B] mt-0.5 flex-shrink-0" />{l}</li>)}
            </ul>
          </div>
        </FormGroup>
      )}

      <FormGroup title="Notes">
        <Field label="Description (optional)">{id => <textarea id={id} value={f.description} rows={2} onChange={e => set("description", e.target.value)} placeholder="Anything to say about this package" className={cn(inputCls, "h-auto py-2.5 resize-none")} />}</Field>
        {!hasTeam && (
          <Field label="What's included (short text)" hint="Used when no team is set above — quotes copy it as the description.">
            {id => <textarea id={id} value={f.note} rows={2} onChange={e => set("note", e.target.value)} placeholder="e.g. 1 photographer, 200 edited photos" className={cn(inputCls, "h-auto py-2.5 resize-none")} />}
          </Field>
        )}
      </FormGroup>

      <FormGroup>
        <SwitchRow label="Offer it" hint="Shows when you add a program or a quote. Off = hidden there." on={f.isActive} onChange={v => set("isActive", v)} />
        {/* Which packages the website shows is decided in one place: Website → Packages. Here: only where this one stands. */}
        {web && (
          <div className="flex items-center gap-3 px-4 py-3.5 border-t border-[#EEEAF6]">
            <span className={cn("w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0", web.on ? "bg-[#E9F5EF] text-[#1F8A5B]" : "bg-[#F5F3FA] text-[#6B6680]")}><Globe className="w-[18px] h-[18px]" aria-hidden="true" /></span>
            <span className="flex-1 min-w-0">
              <span className="block text-[15px] font-semibold text-[#17151F]">{web.on ? (web.hidden ? "On your website, hidden for now" : "On your website") : "Not on your website"}</span>
              <span className="block text-[13px] text-[#6B6680]">{web.on ? "Its photos, offer price and page are in Website → Packages." : "Add it in Website → Packages; its price and details are filled in for you."}</span>
            </span>
            {/* A full page load on purpose: the website editor reads the tab and the package to open from the address. */}
            <a href={web.on ? `/website?tab=packages&open=${encodeURIComponent(web.offer)}` : "/website?tab=packages&add=1"} className="h-11 px-4 rounded-full bg-[#F5F3FA] hover:bg-[#ECE8F5] text-[14px] font-semibold text-[#17151F] inline-flex items-center flex-shrink-0">{web.on ? "Open in Website" : "Add to website"}</a>
          </div>
        )}
      </FormGroup>
    </FormDrawer>
  );
}

// ─── One package: a card that opens ─────────────────────────────────────
const NO_TYPE = "No type";
const durationOf = (pkg: Pkg) => pkg.durationUnit === "days" && pkg.durationDays ? `${pkg.durationDays} day${pkg.durationDays > 1 ? "s" : ""}` : pkg.durationHours ? `${pkg.durationHours} hour${pkg.durationHours > 1 ? "s" : ""}` : null;

function PackageCard({ pkg, compact, open, onOpen, onEdit, onDelete, onToggle, onCopy, onPoster, picking, picked, onPick }: {
  pkg: Pkg; /** Short view: details stay folded until the card is pressed */ compact: boolean; open: boolean; onOpen: () => void; onEdit: (p: Pkg) => void; onDelete: (p: Pkg) => void; onToggle: (p: Pkg) => void; onCopy: (p: Pkg) => void;
  /** Open the package's poster */ onPoster: (p: Pkg) => void;
  /** Choosing several to hide at once */ picking: boolean; picked: boolean; onPick: () => void;
}) {
  // With a team for each day, the days show their own teams; the one team list is not repeated under them.
  const lines = summaryLines(pkg.dayPlan?.days?.length ? { ...pkg, staffing: [] } : pkg);
  const meta = [durationOf(pkg), pkg.deliveryDays ? `delivery in ${pkg.deliveryDays} days` : null].filter(Boolean).join(" · ");
  // Full view: everything shows, and pressing the card opens it for editing (as it always did).
  const show = !picking && (!compact || open);
  return (
    <div className={cn("bg-white rounded-[20px] flex flex-col overflow-hidden transition-[transform,box-shadow] duration-200", CARD_SHADOW, !pkg.isActive && "opacity-70", show && compact ? "ring-2 ring-[#7D5CEF]/60" : "hover:-translate-y-0.5", picked && "ring-2 ring-[#7D5CEF]")}>
      {/* The card as before, without the long details: press it and they open under the price. */}
      <button type="button" onClick={picking ? onPick : compact ? onOpen : () => onEdit(pkg)} aria-expanded={picking || !compact ? undefined : open} aria-pressed={picking ? picked : undefined}
        className="text-left p-5 flex flex-col items-stretch focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#5B3FD0]/50">
        <span className="flex items-start gap-3">
          {picking
            ? <span aria-hidden className={cn("w-10 h-10 rounded-[12px] flex items-center justify-center flex-shrink-0 transition-colors", picked ? "bg-[#7D5CEF] text-white" : "ring-2 ring-[#CFC9DE] bg-white")}>{picked && <Check className="w-5 h-5" strokeWidth={3} />}</span>
            : <Tile icon={Package} color="violet" size={40} />}
          <span className="flex-1 min-w-0">
            <span className="block text-base font-bold text-[#17151F] truncate">{pkg.name}</span>
            <span className="text-xs text-[#6B6680] mt-0.5 flex items-center gap-1.5 flex-wrap">
              <span>{pkg.category || NO_TYPE}</span>
              {!pkg.isActive && <span className="font-bold text-[#6B6680] bg-[#EEEDF2] px-1.5 py-0.5 rounded-full">Hidden</span>}
              {pkg.isSample && <span title="A ready-made package from StuPanel. Check the price and save it to make it yours." className="font-bold text-[#8A5A00] bg-[#FFF4D6] px-1.5 py-0.5 rounded-full">Sample — check the price</span>}
            </span>
          </span>
          {!picking && compact && <ChevronDown aria-hidden className={cn("w-5 h-5 text-[#6B6680] flex-shrink-0 mt-2.5 transition-transform duration-200 motion-reduce:transition-none", open && "rotate-180")} />}
        </span>
        <span className="mt-4 block text-[26px] font-extrabold tracking-[-0.02em] text-[#17151F] tabular-nums leading-none">
          {formatCurrency(Number(pkg.basePrice), pkg.currency)}
          {pkg.priceIsNegotiable && <span className="ml-2 text-xs font-semibold text-[#6B6680] tracking-normal">negotiable</span>}
        </span>
        <span className="mt-1.5 block text-xs text-[#6B6680]">{meta || "\u00a0"}</span>
      </button>
      <div className={cn("flex-1 grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none", show ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")} inert={!show}>
        <div className="min-h-0 overflow-hidden flex flex-col">
          <div className="px-5 pb-4 -mt-1 flex-1">
            {pkg.description && <p className="text-sm text-[#4A4658] leading-relaxed">{pkg.description}</p>}
            {!pkg.dayPlan?.days?.length && pkg.eventTypesIncluded && pkg.eventTypesIncluded.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-3">
                {pkg.eventTypesIncluded.map(v => <span key={v} className="text-xs px-2 py-0.5 rounded-full bg-[#EEE8FD] text-[#5B3FD0] font-semibold">{dayLabel(v)}</span>)}
              </div>
            )}
            {pkg.dayPlan?.days?.length ? (
              <PlanTeam plan={pkg.dayPlan} />
            ) : null}
            {lines.length > 0 ? (
              <ul className="mt-3 space-y-1.5">
                {lines.map((line, i) => <li key={i} className="text-sm text-[#17151F] flex items-start gap-2"><CheckCircle2 className="w-4 h-4 text-[#1F8A5B] mt-0.5 flex-shrink-0" />{line}</li>)}
              </ul>
            ) : pkg.dayPlan?.days?.length ? null : pkg.deliverablesDescription ? <p className="mt-3 text-sm text-[#4A4658]">{pkg.deliverablesDescription}</p> : !pkg.description ? <p className="text-sm text-[#6B6680]">No details yet. Press Edit to add them.</p> : null}
          </div>
          <div className="flex border-t border-[#EEEBF4] divide-x divide-[#EEEBF4] mt-auto">
            <button type="button" onClick={() => onEdit(pkg)} className="flex-1 h-11 text-sm font-semibold text-[#5B3FD0] hover:bg-[#F7F4FE] inline-flex items-center justify-center gap-1.5"><Edit3 className="w-4 h-4" />Edit</button>
            <button type="button" onClick={() => onToggle(pkg)} className="flex-1 h-11 text-sm font-semibold text-[#4A4658] hover:bg-[#F7F5FB] inline-flex items-center justify-center gap-1.5">
              {pkg.isActive ? <><EyeOff className="w-4 h-4" />Hide</> : <><Eye className="w-4 h-4" />Offer again</>}
            </button>
            <button type="button" onClick={() => onPoster(pkg)} aria-label={`Poster for ${pkg.name}`} title="Poster" className="w-14 h-11 text-[#5B3FD0] hover:bg-[#F7F4FE] inline-flex items-center justify-center"><Images className="w-4 h-4" /></button>
            <button type="button" onClick={() => onCopy(pkg)} aria-label={`Make a copy of ${pkg.name}`} title="Make a copy" className="w-14 h-11 text-[#4A4658] hover:bg-[#F7F5FB] inline-flex items-center justify-center"><Copy className="w-4 h-4" /></button>
            <button type="button" onClick={() => onDelete(pkg)} aria-label={`Delete ${pkg.name}`} className="w-14 h-11 text-[#C2304F] hover:bg-[#FDECEF] inline-flex items-center justify-center"><Trash2 className="w-4 h-4" /></button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** One program type's packages: a heading with the count and price range, then the rows. It folds. */
function TypeGroup({ title, list, folded, onFold, children, quiet, compact }: { title: string; list: Pkg[]; folded: boolean; onFold: () => void; children: React.ReactNode; quiet?: boolean; compact?: boolean }) {
  const prices = list.map(p => Number(p.basePrice)).filter(n => n > 0);
  const cur = list[0]?.currency;
  const range = !prices.length ? "" : Math.min(...prices) === Math.max(...prices) ? formatCurrency(prices[0], cur) : `${formatCurrency(Math.min(...prices), cur)} to ${formatCurrency(Math.max(...prices), cur)}`;
  return (
    <section className="mb-4">
      <h2 className="m-0">
        <button type="button" onClick={onFold} aria-expanded={!folded} className="w-full min-h-[44px] px-1 flex items-center gap-2 text-left rounded-[12px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3FD0]/50">
          <span className={cn("text-[15px] font-extrabold", quiet ? "text-[#6B6680]" : "text-[#17151F]")}>{title}</span>
          <span className="text-[13px] font-semibold text-[#6B6680] tabular-nums">{list.length}</span>
          <span className="flex-1" />
          {range && <span className="text-[12.5px] text-[#6B6680] tabular-nums max-sm:hidden">{range}</span>}
          <ChevronDown aria-hidden className={cn("w-[18px] h-[18px] text-[#6B6680] transition-transform duration-200 motion-reduce:transition-none", !folded && "rotate-180")} />
        </button>
      </h2>
      {!folded && <div className={cn("grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4 sp-pane-in mt-1", compact && "items-start")}>{children}</div>}
    </section>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────
export default function PackagesPage() {
  return <Suspense fallback={<RowsSkeleton n={4} />}><PackagesPageInner /></Suspense>;
}

const TABS = ["packages", "extras"] as const;
const NONE: Pkg[] = [], NO_ROLES: string[] = [];
const readPackages: Read<Pkg[]> = v => (Array.isArray(v) && v.every(p => isRec(p) && typeof p.id === "string" && typeof p.name === "string") ? v as Pkg[] : null);
const readRoles: Read<string[]> = v => (Array.isArray(v) && v.every(x => typeof x === "string") ? v : null);
const readSetup: Read<{ workTypes: WorkType[]; shifts: StudioShift[] }> = v => (isRec(v) && Array.isArray(v.workTypes) ? { workTypes: v.workTypes as WorkType[], shifts: Array.isArray(v.shifts) && v.shifts.length ? v.shifts as StudioShift[] : DEFAULT_SHIFTS } : null);
/** Offered or not, said outright: sent twice it stays the same. */
const offer = async (id: string, isActive: boolean) => { const r = await sendJson("PATCH", `/packages/${id}/toggle`, { isActive }); return r.status >= 200 && r.status < 300; };

function PackagesPageInner() {
  const params = useSearchParams();
  const [tab, setTab] = useTab("/packages", TABS, params.get("tab"));
  // A list that did not come is never "no packages": the last one that came stays, and the page says so.
  const [pkgGen, setPkgGen] = useState(0), [extraGen, setExtraGen] = useState(0);
  const ofPackages = useSection(`${API}/packages`, readPackages, pkgGen), ofExtras = useSection(`${API}/service-catalog`, readExtras, extraGen);
  const lastPackages = useLast(ofPackages), lastExtras = useLast(ofExtras);
  const packages = lastPackages ?? NONE, extras = useMemo(() => lastExtras ?? [], [lastExtras]);
  const fetchPackages = useCallback(() => setPkgGen(g => g + 1), []), fetchExtras = useCallback(() => setExtraGen(g => g + 1), []);
  const ofSetup = useSection(`${API}/companies/settings`, readSetup), ofRoles = useSection(`${API}/team/custom-roles`, readRoles);
  const workTypes = useMemo(() => (ofSetup.data?.workTypes ?? []).filter(w => w.active), [ofSetup.data]);
  const shifts = useMemo(() => activeShifts(ofSetup.data?.shifts ?? DEFAULT_SHIFTS), [ofSetup.data]);
  const setup: Setup = {
    state: ofSetup.state === "error" || ofRoles.state === "error" ? "error" : ofSetup.data && ofRoles.data ? "ready" : "loading",
    retry: () => { if (ofSetup.state === "error") ofSetup.retry(); if (ofRoles.state === "error") ofRoles.retry(); },
  };
  const [extraDraft, setExtraDraftRaw] = useState<ReturnType<typeof draftOf> | null>(null);
  const [extraKey, setExtraKey] = useState(0);
  const setExtraDraft = (d: ReturnType<typeof draftOf> | null) => { if (d) setExtraKey(k => k + 1); setExtraDraftRaw(d); };
  const [q, setQ] = useState("");
  const [drawer, setDrawer] = useState(false);
  const [editTarget, setEditTarget] = useState<Pkg | null>(null);
  const [readyOpen, setReadyOpen] = useState(false);
  /** Which program type is shown ("" = all), the row that is open, folded groups, and the ones ticked to hide together. */
  const [type, setType] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [folded, setFolded] = useState<Set<string>>(() => new Set(["\u0000hidden"]));
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  /** The poster of one package, and the comparison poster of 2–3 chosen ones. */
  const [poster, setPoster] = useState<Pkg | null>(null);
  const [compare, setCompare] = useState<Pkg[] | null>(null);
  const [hiding, setHiding] = useState(false);
  /** Short view: cards show name and price only and open when pressed. Remembered on this device. Off from the start. */
  const [compact, setCompact] = useState(() => { try { return typeof window !== "undefined" && localStorage.getItem("sp.pkgShort") === "1"; } catch { return false; } });
  const flipCompact = () => setCompact(c => { try { localStorage.setItem("sp.pkgShort", c ? "0" : "1"); } catch { /* private mode */ } setOpenId(null); return !c; });

  async function toggle(pkg: Pkg) {
    if (!(await offer(pkg.id, !pkg.isActive))) { notify("Couldn't change it. Please try again.", { error: true }); fetchPackages(); return; }
    notify(pkg.isActive ? `${pkg.name} hidden from programs and quotes` : `${pkg.name} offered again`);
    fetchPackages();
  }

  /** A copy right away ("Golpo (copy)"), opened for editing — e.g. a photo-only package with video added. */
  async function copy(pkg: Pkg) {
    const r = await apiFetch(`${API}/packages/${pkg.id}/duplicate`, { method: "POST" }).catch(() => null);
    const d = await r?.json().catch(() => null);
    if (!r) { notify("No answer came. Look in the list before you copy it again.", { error: true }); fetchPackages(); return; }
    if (!r.ok || !d?.id) { notify("Couldn't make a copy", { error: true }); return; }
    notify(`${d.name} made`);
    fetchPackages();
    setEditTarget(d); setDrawer(true);
  }

  async function remove(pkg: Pkg) {
    if (!(await askConfirm({ title: `Delete "${pkg.name}"?`, message: "It won't be offered any more. Programs and quotes that already use it keep their price and details.", confirmLabel: "Delete", danger: true }))) return;
    const r = await apiFetch(`${API}/packages/${pkg.id}`, { method: "DELETE" }).catch(() => null);
    if (!r?.ok && r?.status !== 404) { notify(r ? "Couldn't delete it. Please try again." : "No answer came, so it may still be there. Try again.", { error: true }); fetchPackages(); return; }
    notify("Package deleted");
    fetchPackages();
  }

  // A price typed as digits finds the package too ("25000").
  const shown = useMemo(() => packages.filter(p => matches(q, p.name, p.category, p.description) || (/^[\d,.\s]+$/.test(q.trim()) && String(Math.round(Number(p.basePrice))).includes(q.replace(/[^\d]/g, "")))), [packages, q]);
  /**
   * Packages in order: the studio's program types as set in Settings, then any other type name, then "No type".
   * Inside a type the cheapest comes first. Packages that are not offered sit apart at the bottom.
   */
  const { groups, hidden, chips } = useMemo(() => {
    const key = (p: Pkg) => { const c = (p.category ?? "").trim(); const w = workTypes.find(x => x.name.toLowerCase() === c.toLowerCase()); return w ? w.name : c || NO_TYPE; };
    const order = (name: string) => { const i = workTypes.findIndex(w => w.name === name); return name === NO_TYPE ? 1e6 : i < 0 ? 1e5 : i; };
    const byPrice = (a: Pkg, b: Pkg) => Number(a.basePrice) - Number(b.basePrice) || a.name.localeCompare(b.name);
    const live = shown.filter(p => p.isActive);
    const names = [...new Set(live.map(key))].sort((a, b) => order(a) - order(b) || a.localeCompare(b));
    const all = names.map(name => ({ name, list: live.filter(p => key(p) === name).sort(byPrice) }));
    return {
      groups: type ? all.filter(g => g.name === type) : all,
      hidden: shown.filter(p => !p.isActive && (!type || key(p) === type)).sort(byPrice),
      chips: [{ value: "", label: "All", count: live.length }, ...all.map(g => ({ value: g.name, label: g.name, count: g.list.length }))],
    };
  }, [shown, workTypes, type]);
  const fold = (k: string) => setFolded(f => { const n = new Set(f); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const stopPicking = () => { setPicking(false); setPicked(new Set()); };
  /** Hide every ticked package (they stay in the list under "Not offered" and can be offered again). */
  async function hidePicked() {
    setHiding(true);
    const ids = [...picked];
    const done = await Promise.all(ids.map(id => offer(id, false)));
    setHiding(false);
    const ok = done.filter(Boolean).length;
    notify(ok === ids.length ? `${ok} package${ok === 1 ? "" : "s"} hidden from programs and quotes` : `${ok} of ${ids.length} hidden. Please try the rest again.`, ok === ids.length ? undefined : { error: true });
    // The ones that did not go through stay chosen.
    if (ok === ids.length) stopPicking(); else setPicked(new Set(ids.filter((_, i) => !done[i])));
    fetchPackages();
  }
  const shownExtras = useMemo(() => extras.filter(x => matches(q, x.name, x.category, x.description)), [extras, q]);
  const openNew = () => { setEditTarget(null); setDrawer(true); };
  const isExtras = tab === "extras";
  const list = isExtras ? extras : packages;

  return (
    <div className="space-y-4">
      <PageHeader icon={HeaderIcon} color="violet" title="Packages"
        sub={!(isExtras ? lastExtras : lastPackages) ? (isExtras ? "What you sell on top of a package" : "What you offer") : isExtras ? <>{extras.length} extra{extras.length === 1 ? "" : "s"} you sell on top of a package</> : <>{packages.length} package{packages.length === 1 ? "" : "s"} you offer</>}>
        {list.length > 0 && <SearchField className="flex-1 min-w-0 sm:w-64 sm:flex-none" value={q} onChange={setQ} placeholder={isExtras ? "Search extras" : "Search packages"} />}
        <button type="button" onClick={() => setReadyOpen(true)} className="h-10 px-4 rounded-full bg-white border border-[#E4E0EE] hover:bg-[#F7F5FB] text-[#4A4658] text-sm font-semibold inline-flex items-center gap-1.5 flex-shrink-0">
          <PackagePlus className="w-4 h-4" /><span className="hidden sm:inline">Ready-made</span>
          <span className="sm:hidden">Ready</span>
        </button>
        {isExtras ? <MainButton icon={Plus} onClick={() => setExtraDraft(draftOf())}>New extra</MainButton> : <MainButton icon={Plus} onClick={openNew}>New package</MainButton>}
      </PageHeader>

      {/* Packages / Extras on the left; how the packages are shown, on the right of the same line. */}
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <TabBar label="Packages and extras" value={tab} onChange={t => { setTab(t); setQ(""); }}
            tabs={[{ id: "packages", label: "Packages", count: lastPackages?.length }, { id: "extras", label: "Extras", count: lastExtras?.length }]} />
        </div>
        {!isExtras && packages.length > 0 && (
          <div className="flex gap-2 flex-shrink-0">
            <button type="button" onClick={flipCompact} aria-pressed={compact} title={compact ? "Show every detail on the cards" : "Show only name and price; press a card for the rest"}
              className={cn("h-10 px-3.5 rounded-full text-[13.5px] font-semibold inline-flex items-center gap-1.5 transition-colors", compact ? "bg-[#EEE8FD] text-[#4B32B8]" : "bg-white text-[#4A4658] ring-1 ring-[#E9E5F2] hover:bg-[#F7F5FB]")}>
              <Rows3 className="w-4 h-4" aria-hidden /><span className="max-sm:sr-only">Short view</span>
            </button>
            {packages.some(p => p.isActive) && (
              <button type="button" onClick={() => (picking ? stopPicking() : setPicking(true))} aria-pressed={picking}
                className={cn("h-10 px-3.5 rounded-full text-[13.5px] font-semibold transition-colors", picking ? "bg-[#17151F] text-white" : "bg-white text-[#4A4658] ring-1 ring-[#E9E5F2] hover:bg-[#F7F5FB]")}>{picking ? "Done" : "Select"}</button>
            )}
          </div>
        )}
      </div>

      {(isExtras ? lastExtras && ofExtras.state === "error" : lastPackages && ofPackages.state === "error") && (
        <NotFresh what={`Your ${isExtras ? "extras" : "packages"} could not be read again. What you see is from before.`} onRetry={isExtras ? ofExtras.retry : ofPackages.retry} />
      )}
      {isExtras ? (
        !lastExtras ? (ofExtras.state === "error" ? <NotLoaded what="Your extras did not load. Nothing is lost." onRetry={ofExtras.retry} className="py-16 bg-white rounded-[20px]" /> : <RowsSkeleton n={4} />)
          : q && extras.length > 0 && shownExtras.length === 0
          ? <EmptyState icon={Search} title={`No extras match "${q}"`} text="Try another name." />
          : <ExtrasList extras={shownExtras} all={extras} searching={!!q} onAdd={seed => setExtraDraft(draftOf(null, seed))} onEdit={x => setExtraDraft(draftOf(x))} />
      ) : !lastPackages ? (
        ofPackages.state === "error" ? <NotLoaded what="Your packages did not load. Nothing is lost." onRetry={ofPackages.retry} className="py-16 bg-white rounded-[20px]" /> : <RowsSkeleton n={4} />
      ) : packages.length === 0 ? (
        <EmptyState icon={Package} title="No packages yet" text="Start with StuPanel's ready-made packages and change the prices, or make your own. Pick one when you add a program or a quote and its price and days fill in."
          action={<div className="flex flex-wrap gap-2 justify-center"><MainButton icon={PackagePlus} onClick={() => setReadyOpen(true)}>Add ready-made packages</MainButton><button type="button" onClick={openNew} className="h-10 px-4 rounded-full bg-[#F5F3FA] text-[#4A4658] text-sm font-semibold">New package</button></div>} />
      ) : shown.length === 0 ? (
        <EmptyState icon={Search} title={`No packages match "${q}"`} text="Try another name." />
      ) : (
        <div className={picking ? "pb-24" : ""}>
          <Chips label="Program type" value={type} onChange={setType} options={chips} wrap />
          <div className={cn("grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4", compact && "items-start")}>
            {groups.flatMap(gr => gr.list).map(p => <PackageCard key={p.id} pkg={p} compact={compact} open={openId === p.id} onOpen={() => setOpenId(openId === p.id ? null : p.id)} onEdit={x => { setEditTarget(x); setDrawer(true); }} onDelete={remove} onToggle={toggle} onCopy={copy} onPoster={setPoster}
              picking={picking} picked={picked.has(p.id)} onPick={() => setPicked(s => { const n = new Set(s); if (n.has(p.id)) n.delete(p.id); else n.add(p.id); return n; })} />)}
          </div>
          {groups.length === 0 && hidden.length === 0 && <EmptyState icon={Package} title="No packages of this type" text="Pick another type, or make a new package." />}
          {hidden.length > 0 && !picking && (
            <div className="mt-6">
              <TypeGroup title="Not offered" compact={compact} list={hidden} folded={!q && folded.has("\u0000hidden")} onFold={() => fold("\u0000hidden")} quiet>
                {hidden.map(p => <PackageCard key={p.id} pkg={p} compact={compact} open={openId === p.id} onOpen={() => setOpenId(openId === p.id ? null : p.id)} onEdit={x => { setEditTarget(x); setDrawer(true); }} onDelete={remove} onToggle={toggle} onCopy={copy} onPoster={setPoster} picking={false} picked={false} onPick={() => {}} />)}
              </TypeGroup>
            </div>
          )}
          {picking && (
            <div role="toolbar" aria-label="Chosen packages" className="fixed inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 bottom-[calc(env(safe-area-inset-bottom)+84px)] lg:bottom-6 z-30 bg-[#17151F] text-white rounded-full pl-5 pr-1.5 py-1.5 flex items-center gap-3 shadow-[0_18px_40px_-12px_rgba(23,21,31,.6)] animate-[sp-sheet-up_.22s_cubic-bezier(.2,.8,.2,1)_both]">
              <span className="text-[13.5px] font-bold tabular-nums flex-1 sm:flex-none" aria-live="polite">{picked.size ? `${picked.size} chosen` : "Tap packages to choose"}</span>
              <button type="button" onClick={stopPicking} className="h-11 px-3 rounded-full text-[13.5px] font-semibold text-white/80 hover:bg-white/10">Cancel</button>
              <button type="button" onClick={() => setCompare(packages.filter(p => picked.has(p.id)))} disabled={picked.size < 2 || picked.size > 3} title={picked.size > 3 ? "Choose 2 or 3 packages" : "A poster with the chosen packages side by side"}
                className="h-11 px-4 rounded-full text-[13.5px] font-bold text-white hover:bg-white/10 inline-flex items-center gap-1.5 disabled:opacity-40"><Images className="w-4 h-4" />Compare</button>
              <button type="button" onClick={hidePicked} disabled={!picked.size || hiding} className="h-11 px-5 rounded-full bg-white text-[#17151F] text-[13.5px] font-bold inline-flex items-center gap-1.5 disabled:opacity-40">{hiding ? <Loader2 className="w-4 h-4 animate-spin" /> : <EyeOff className="w-4 h-4" />}Hide</button>
            </div>
          )}
        </div>
      )}

      {extraDraft && <ExtraDrawer key={extraDraft.id ?? `new-${extraDraft.name}-${extraKey}`} draft={extraDraft} onClose={() => setExtraDraft(null)} onSaved={fetchExtras} />}
      {poster && <PosterDrawer key={poster.id} pkg={poster} onClose={() => setPoster(null)} />}
      {compare && <ComparisonDrawer pkgs={compare} onClose={() => setCompare(null)} />}
      <ReadyDrawer open={readyOpen} onClose={() => setReadyOpen(false)} onAdded={() => { fetchPackages(); fetchExtras(); }} />
      <PackageDrawer open={drawer} onClose={() => { setDrawer(false); setEditTarget(null); }} onSaved={fetchPackages} editing={editTarget}
        workTypes={workTypes} customRoles={ofRoles.data ?? NO_ROLES} shifts={shifts} setup={setup} />
    </div>
  );
}
