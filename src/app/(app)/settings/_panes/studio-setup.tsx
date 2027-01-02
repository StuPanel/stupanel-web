"use client";

/**
 * Settings that live in companies.settings (GET/PATCH /companies/settings):
 * features, work types, shift templates, team pay and delivery rules.
 */
import { Hint } from "@/components/ui/hint";
import { typeHasSides } from "@/lib/coverage-side";
import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Check, ChevronRight, Clock, Loader2, Plus, Tag, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { API_URL as API } from "@/lib/api";
import { NotFresh } from "@/components/ui/section-state";
import { useSection, type Read } from "@/lib/use-section";
import { Tile, type TileColor } from "@/components/ui/apple";
import { RateEditor, TEAM_ROLES, firstLine, linesToRates, rateFaults, ratesToLines, type RateLine, type RoleInfo, type SavedRate } from "../../team/_components/rate-card";
import { askConfirm } from "@/components/feedback";
import { Group, NoStudio, NumberField, Row, Segmented, Select, Switch, useSettings, useSynced, type WorkType } from "../_ui";
import { fmtMoney } from "@/lib/format";
import { DEFAULT_SHIFTS, type StudioShift } from "@/lib/shifts";

function NeedStudio({ children }: { children: React.ReactNode }) {
  const { studio } = useSettings();
  return studio ? <>{children}</> : <NoStudio />;
}

// ─── Features ─────────────────────────────────────────────────────────────────
export function FeaturesPane() {
  return <NeedStudio><Features /></NeedStudio>;
}
function Features() {
  const { studio, patchStudio } = useSettings();
  const f = studio!.features;
  const set = (k: keyof typeof f, v: boolean) => patchStudio("features", { ...f, [k]: v });
  return (
    <>
      <Group title="Photo selection" note="Not using it? Turn it off and it leaves your menu, programs and the client portal.">
        <Row id="f-photoSelection" label="Photo selection" hint="Clients pick album photos in their portal, from the program's Drive files or your upload.">
          <Switch label="Photo selection" on={f.photoSelection} onChange={v => set("photoSelection", v)} />
        </Row>
      </Group>
    </>
  );
}

// ─── Program types (and the parts each one has) ──────────────────────────────
export function WorkTypesPane() {
  return <NeedStudio><WorkTypes /></NeedStudio>;
}
const newId = () => Math.random().toString(36).slice(2, 10);

function WorkTypes() {
  const { studio, patchStudio } = useSettings();
  const types = studio!.workTypes;
  const saveTypes = (next: WorkType[]) => patchStudio("workTypes", next);
  const [adding, setAdding] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  return (
    <>
      <Group title="Program types" note={<>Pick a type when you add a program and its parts fill in as days. Turn off the ones you don&apos;t do.<Hint text="Parts are the days a program of this type usually has. Renaming a part here renames it in your packages and in quotes not yet booked. Programs already booked keep their day names." example="Muslim wedding: Holud, Akd / Nikah, Wedding, Reception." /></>}>
        <div id="set-workTypes" className="sp-set-row scroll-mt-28 divide-y divide-[#EEEBF4]">
          {types.map((t, i) => (
            <TypeCard key={t.id} type={t} open={open === t.id} onToggle={() => setOpen(o => o === t.id ? null : t.id)}
              onChange={next => saveTypes(types.map((x, j) => j === i ? next : x))}
              onRemove={async () => {
                if (await askConfirm({ title: `Remove "${t.name}"?`, message: "Old programs keep this type and their days. New programs can't pick it.", confirmLabel: "Remove", danger: true }))
                  saveTypes(types.filter((_, j) => j !== i));
              }} />
          ))}
          <form className="px-4 sm:px-5 py-3 flex items-center gap-3"
            onSubmit={e => {
              e.preventDefault(); const n = adding.trim(); if (!n) return;
              const t = { id: newId(), name: n, active: true, events: [] };
              saveTypes([...types, t]).then(ok => { if (ok) { setAdding(""); setOpen(t.id); } });
            }}>
            <input aria-label="New program type" value={adding} onChange={e => setAdding(e.target.value)} placeholder="Add a program type, e.g. Corporate, Akika"
              maxLength={60} className="flex-1 h-10 rounded-full bg-[#F5F3FA] px-4 text-sm text-[#17151F] placeholder:text-[#9893A8] focus:outline-none focus:ring-2 focus:ring-[#5B3FD0]/40" />
            <button type="submit" disabled={!adding.trim()}
              className="h-10 px-4 rounded-full bg-[#EEE8FD] text-[#5B3FD0] text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-50">
              <Plus className="w-4 h-4" /> Add type
            </button>
          </form>
        </div>
      </Group>
    </>
  );
}

/** One program type: tap to open its parts (smooth open/close). */
function TypeCard({ type: t, open, onToggle, onChange, onRemove }: {
  type: WorkType; open: boolean; onToggle: () => void; onChange: (t: WorkType) => void; onRemove: () => void;
}) {
  const [part, setPart] = useState("");
  const events = t.events ?? [];
  const setEvents = (ev: WorkType["events"]) => onChange({ ...t, events: ev });
  const move = (i: number, d: -1 | 1) => {
    const j = i + d; if (j < 0 || j >= events.length) return;
    const n = [...events]; [n[i], n[j]] = [n[j], n[i]]; setEvents(n);
  };
  return (
    <div className={cn("transition-colors", open && "bg-[#FBFAFE]")}>
      <div className="px-3 sm:px-4 py-2.5 flex items-center gap-2">
        <button type="button" onClick={onToggle} aria-expanded={open} aria-label={open ? `Close ${t.name}` : `Open ${t.name}`}
          className="w-8 h-8 rounded-full flex items-center justify-center text-[#6B6680] hover:bg-[#F0EDF6]">
          <ChevronRight className={cn("w-4 h-4 transition-transform duration-300", open && "rotate-90")} />
        </button>
        <NameInput label="Program type name" value={t.name} bold className="flex-1"
          onCommit={v => v && onChange({ ...t, name: v })} />
        <button type="button" onClick={onToggle}
          className={cn("hidden sm:inline-flex h-7 px-2.5 rounded-full text-[11px] font-semibold items-center whitespace-nowrap",
            events.length ? "bg-[#EEE8FD] text-[#5B3FD0]" : "bg-[#F5F3FA] text-[#6B6680]")}>
          {events.length ? `${events.length} part${events.length === 1 ? "" : "s"}` : "1 day"}
        </button>
        <Switch label={`${t.name} on`} on={t.active} onChange={v => onChange({ ...t, active: v })} />
        <DeleteBtn label={`Remove ${t.name}`} onClick={onRemove} />
      </div>

      {/* grid-rows 0fr → 1fr gives a smooth height animation */}
      <div className={cn("grid transition-[grid-template-rows,opacity] duration-300 ease-out", open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")}>
        <div className="overflow-hidden">
          <div className="pl-12 sm:pl-14 pr-4 sm:pr-5 pb-3">
            <div className="flex items-center gap-3 py-2 mb-1 border-b border-[#EFECF5]">
              <span className="flex-1 min-w-0">
                <span className="block text-[13.5px] font-semibold text-[#17151F]">Ask whose side</span>
                <span className="block text-xs text-[#6B6680]">Bride&apos;s side, groom&apos;s side or both — shown to your team and the client.</span>
              </span>
              <Switch label={`Ask whose side for ${t.name}`} on={typeHasSides(t)} onChange={v => onChange({ ...t, sides: v })} />
            </div>
            {events.length === 0 && (
              <p className="text-xs text-[#6B6680] py-2">No parts — a program of this type gets one day named &quot;{t.name}&quot;. Add parts if it usually has more (e.g. Seminar, Award night).</p>
            )}
            <ol className="space-y-1.5">
              {events.map((e, i) => (
                <li key={e.id} className="flex items-center gap-2 animate-in fade-in slide-in-from-top-1 duration-200">
                  <span className="w-6 h-6 rounded-full bg-[#EEE8FD] text-[#5B3FD0] text-xs font-bold flex items-center justify-center flex-shrink-0 tabular-nums">{i + 1}</span>
                  <NameInput label="Part name" value={e.name} className="flex-1"
                    onCommit={v => v && setEvents(events.map((x, j) => j === i ? { ...x, name: v } : x))} />
                  <div className="flex flex-col">
                    <button type="button" aria-label={`Move ${e.name} up`} disabled={i === 0} onClick={() => move(i, -1)} className="w-7 h-4 flex items-center justify-center text-[#6B6680] disabled:opacity-25"><ArrowUp className="w-3 h-3" /></button>
                    <button type="button" aria-label={`Move ${e.name} down`} disabled={i === events.length - 1} onClick={() => move(i, 1)} className="w-7 h-4 flex items-center justify-center text-[#6B6680] disabled:opacity-25"><ArrowDown className="w-3 h-3" /></button>
                  </div>
                  <DeleteBtn label={`Remove ${e.name}`} onClick={() => setEvents(events.filter((_, j) => j !== i))} />
                </li>
              ))}
            </ol>
            {events.length < 12 && (
              <form className="mt-2 flex items-center gap-2"
                onSubmit={ev => {
                  ev.preventDefault(); const n = part.trim(); if (!n) return;
                  if (events.some(x => x.name.toLowerCase() === n.toLowerCase())) return;
                  setEvents([...events, { id: newId(), name: n }]); setPart("");
                }}>
                <input aria-label={`New part for ${t.name}`} value={part} onChange={e => setPart(e.target.value)} placeholder="Add a part, e.g. Engagement"
                  maxLength={60} className="flex-1 h-9 rounded-full bg-white border border-[#E6E2EE] px-4 text-sm placeholder:text-[#9893A8] focus:outline-none focus:ring-2 focus:ring-[#5B3FD0]/40" />
                <button type="submit" disabled={!part.trim()} className="h-9 px-3.5 rounded-full bg-[#EEE8FD] text-[#5B3FD0] text-[13px] font-semibold inline-flex items-center gap-1 disabled:opacity-50">
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function NameInput({ value, onCommit, label, className, bold }: {
  value: string; onCommit: (v: string) => void; label: string; className?: string; bold?: boolean;
}) {
  const [v, setV] = useSynced(value);
  return (
    <input aria-label={label} value={v} maxLength={60} onChange={e => setV(e.target.value)}
      onBlur={() => { const n = v.trim(); if (!n) setV(value); else if (n !== value) onCommit(n); }}
      onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setV(value); }}
      className={`min-w-0 h-10 rounded-full bg-transparent hover:bg-[#F5F3FA] focus:bg-[#F5F3FA] px-3 -ml-3 text-sm text-[#17151F] focus:outline-none focus:ring-2 focus:ring-[#5B3FD0]/40 transition-colors ${bold ? "font-bold" : "font-medium"} ${className ?? ""}`} />
  );
}

function DeleteBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick}
      className="w-9 h-9 rounded-full flex items-center justify-center text-[#6B6680] hover:bg-[#FDECEF] hover:text-[#C2304F] flex-shrink-0">
      <Trash2 className="w-4 h-4" />
    </button>
  );
}

// ─── Team & pay ───────────────────────────────────────────────────────────────
export function TeamPayPane() {
  return <NeedStudio><TeamPay /></NeedStudio>;
}
function TeamPay() {
  const { studio, patchStudio } = useSettings();
  const mode = studio!.teamPay.mode;
  const contact = studio!.teamView?.clientContact ?? "all";
  return (
    <>
      <Group title="Pay" note={mode === "per_shift"
        ? `Example: a photographer's rate is ${fmtMoney(3000)} a shift. A wedding with three parts (ceremony, wedding, reception) = ${fmtMoney(9000)}.`
        : `Example: a photographer's rate is ${fmtMoney(8000)} a program, however many shifts it has.`}>
        <Row id="teamPay" label="Pay team by" hint="One way for the whole team. Editing is always one price for the program.">
          <Segmented label="Pay team by" value={mode} onChange={v => patchStudio("teamPay", { mode: v })}
            options={[{ value: "per_shift", label: "Per shift" }, { value: "per_program", label: "Per program" }]} />
        </Row>
      </Group>
      <Group title="What the team sees" note="The team always sees the client's name and each day's venue. Worried a freelancer may take your clients? Keep the phone, email and address with the studio or the team lead.">
        <Row id="clientContact" label="Client's phone and address" hint={contact === "hidden" ? "Only you and your managers see them" : contact === "lead" ? "Only the day's team lead sees them" : "Everyone on the program sees them"}>
          <Segmented label="Client's phone and address" value={contact} onChange={v => patchStudio("teamView", { clientContact: v })}
            options={[{ value: "all", label: "Whole team" }, { value: "lead", label: "Team lead only" }, { value: "hidden", label: "Studio only" }]} />
        </Row>
      </Group>
      <StudioRates />
    </>
  );
}

const readNames: Read<string[]> = v => (Array.isArray(v) && v.every(x => typeof x === "string") ? v : null);
/** Prices as one text, to see whether two lists say the same. */
const priceKey = (rates: SavedRate[]) => JSON.stringify(rates.map(r => [r.roleId, r.rateType, Math.round(r.rate * 100), r.withSetup == null ? null : Math.round(r.withSetup * 100), r.workType ?? "", r.label ?? ""]));

/** Studio-wide prices: used for any member who has no price of their own for that work. */
function StudioRates() {
  const { studio, saved, patchStudio, rules } = useSettings();
  const shown = studio!.studioRates, shownKey = priceKey(shown);
  const [lines, setLines] = useState<RateLine[]>(() => ratesToLines(shown));
  /** The last form of each line that could be saved: while one is being corrected, its saved price is not lost. */
  const [good, setGood] = useState<Record<string, RateLine>>(() => Object.fromEntries(lines.map(l => [l.id, l])));
  // What these lines were last made of or sent as. Another list (undone, or changed elsewhere) fills them again.
  const [mine, setMine] = useState(shownKey), [seen, setSeen] = useState(shownKey);
  if (shownKey !== seen) {
    setSeen(shownKey);
    if (shownKey !== mine) { const fresh = ratesToLines(shown); setMine(shownKey); setLines(fresh); setGood(Object.fromEntries(fresh.map(l => [l.id, l]))); }
  }
  const names = useSection(`${API}/team/custom-roles`, readNames), customRoles = names.data ?? [];
  const workTypes = studio!.workTypes.filter(w => w.active);
  const bad = rateFaults(lines);

  function change(next: RateLine[]) {
    const wrong = rateFaults(next), ok = { ...good };
    for (const l of next) if (!wrong[l.id]) ok[l.id] = l;
    const rates = linesToRates(next.flatMap(l => (wrong[l.id] ? (ok[l.id] ? [ok[l.id]] : []) : [l])));
    setLines(next); setGood(ok);
    if (priceKey(rates) === shownKey) return; // nothing that can be saved is different
    setMine(priceKey(rates));
    void patchStudio("studioRates", rates, 900);
  }

  const held = Object.values(bad), failed = rules?.unsaved.some(u => "studioRates" in u.fields);
  const waiting = !failed && !!saved && priceKey(saved.studioRates) !== shownKey;
  const roles: RoleInfo[] = [...TEAM_ROLES, ...customRoles.map(c => ({ id: c, label: c, icon: Tag, tile: "violet" }))];
  const withLines = roles.filter(r => lines.some(l => l.roleId === r.id));
  const without = roles.filter(r => !lines.some(l => l.roleId === r.id));

  return (
    <>
      <div className={cn("mb-3 min-h-6 px-1 text-[13px] font-semibold", failed || held.length ? "text-[#8A4F00]" : "text-[#4A4658]")} role="status">
        {failed ? "These prices are not saved yet. Your team still gets the saved ones." : held.length ? held[0]
          : waiting ? <span className="inline-flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden />Saving…</span>
          : shown.length > 0 && <span className="inline-flex items-center gap-1.5 text-[#1F8A5B]"><Check className="w-3.5 h-3.5" aria-hidden />All prices are saved</span>}
      </div>
      {names.state === "error" && <NotFresh className="mb-4" what="The kinds of work you added yourself did not load, so their prices are missing here. Nothing is lost." onRetry={names.retry} />}
      <Group title="Studio prices" note={<>One price list for the whole studio. A member uses these unless their own profile has a different price. <strong>Work only</strong> = they use someone else&apos;s gear; <strong>With own setup</strong> = they bring their own. Saved by itself.</>}>
        <RateEditor payMode={studio!.teamPay.mode} roles={withLines} lines={lines} onChange={change} unsaved={!!failed || waiting} faults={bad} workTypes={workTypes} allTypes={studio!.workTypes}
          emptyText="No studio prices yet — add the kinds of work below." />
      </Group>
      {without.length > 0 && (
        <div className="-mt-4 mb-8">
          <p className="px-1 mb-2 text-[13px] font-bold text-[#4A4658]">Add prices for</p>
          <div className="flex flex-wrap gap-2">
            {without.map(r => {
              const Icon = r.icon;
              return (
                <button key={r.id} type="button" onClick={() => change([...lines, firstLine(r.id, studio!.teamPay.mode)])}
                  className="inline-flex items-center gap-2 h-10 pl-1.5 pr-3.5 rounded-full bg-white text-[13px] font-semibold text-[#4A4658] hover:bg-[#EEEBF4] shadow-[0_1px_2px_rgba(22,18,40,.06)]">
                  <Tile icon={Icon} color={r.tile as TileColor} size={28} /><Plus className="w-3 h-3 -mr-1" />{r.label}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}

// ─── Delivery ─────────────────────────────────────────────────────────────────
export function DeliveryRulesPane() {
  return <NeedStudio><DeliveryRules /></NeedStudio>;
}
function DeliveryRules() {
  const { studio, patchStudio } = useSettings();
  const d = studio!.delivery;
  const limit = d.correctionLimit ?? 2;
  return (
    <>
    <Group title="Payment" note="When locked, the client sees what is ready but opens it only after paying in full.">
      <Row id="d-lockWhenDue" label="Lock delivery while money is due" hint="Clients can't download their photos and videos until the program is fully paid">
        <Switch label="Lock delivery while money is due" on={d.lockWhenDue} onChange={v => patchStudio("delivery", { ...d, lockWhenDue: v })} />
      </Row>
      <Row id="d-managerCanUnlock" label="Managers can unlock" hint={<>The owner can always open delivery for one program (program → Delivery).<Hint text="Turn this on to let managers do it too." /></>} disabled={!d.lockWhenDue}>
        <Switch label="Managers can unlock" on={d.managerCanUnlock} disabled={!d.lockWhenDue}
          onChange={v => patchStudio("delivery", { ...d, managerCanUnlock: v })} />
      </Row>
    </Group>
    <Group title="Changes after delivery" note={<>This is the starting point.<Hint text="A package can say “Included” or “Not included”, and every program has its own switch on its Editing tab." /></>}>
      <Row id="d-clientCorrections" label={<Hint text="Each delivered video or photo set gets an “Ask for a change” button on the client's page. What the client writes goes to the editors and to you.">Clients can ask for changes</Hint>} hint="A button on the client's page for each delivered video or photo set.">
        <Switch label="Clients can ask for changes" on={!!d.clientCorrections} onChange={v => patchStudio("delivery", { ...d, clientCorrections: v })} />
      </Row>
      <Row id="d-correctionLimit" label="How many times" hint="For each video or photo set of a program" disabled={!d.clientCorrections}>
        <Select label="How many times" value={limit} onChange={v => patchStudio("delivery", { ...d, correctionLimit: Number(v) })}
          options={[1, 2, 3, 5].map(n => ({ value: n, label: `${n} time${n > 1 ? "s" : ""}` })).concat([{ value: 0, label: "No limit" }])} />
      </Row>
    </Group>
    </>
  );
}

// ─── Referrals: pay for people who bring programs (off by default) ─────────────
export function ReferralsPane() {
  return <NeedStudio><ReferralRules /></NeedStudio>;
}
function ReferralRules() {
  const { studio, patchStudio } = useSettings();
  const r = { pay: false, rateType: "percent" as const, rateValue: 10, payAnytime: false, ...studio!.referrals };
  const set = (p: Partial<typeof r>) => patchStudio("referrals", { ...r, ...p });
  const pct = r.rateType === "percent";
  return (
    <>
      <Group title="Referral pay" note="Who referred a client is always saved. Turn this on to also pay them.">
        <Row id="ref-pay" label="Pay people who refer programs" hint="Adds referral pay to the Referrals page, the program form, Reports, and the team member's My money">
          <Switch label="Pay people who refer programs" on={r.pay} onChange={v => set({ pay: v })} />
        </Row>
        <Row id="ref-rate" label="Usual referral pay" hint={pct ? "A share of each program's profit (program total − VAT − all costs). You can change it for one person (Referrals page) or one program (program form)." : "The same amount for every program. You can change it for one person (Referrals page) or one program (program form)."} disabled={!r.pay} stack>
          <div className="flex flex-wrap items-center gap-3">
            <Segmented<"percent" | "fixed"> label="Kind of referral pay" value={r.rateType}
              options={[{ value: "percent", label: "% of profit" }, { value: "fixed", label: "Fixed amount" }]}
              onChange={v => set({ rateType: v, rateValue: v === "percent" ? Math.min(r.rateValue, 100) : r.rateValue })} />
            <NumberField label={pct ? "Percent of profit" : "Amount per program"} value={r.rateValue} min={0} max={pct ? 100 : 100000000} step={pct ? 0.5 : 100}
              suffix={pct ? "%" : undefined} onCommit={v => set({ rateValue: v })} />
          </div>
        </Row>
        <Row id="ref-anytime" label="Pay any time" hint="Off: pay after the client has paid in full. On: pay whenever you like." disabled={!r.pay}>
          <Switch label="Pay any time" on={!!r.payAnytime} disabled={!r.pay} onChange={v => set({ payAnytime: v })} />
        </Row>
      </Group>
    </>
  );
}

// ─── Music: which song lists the studio and its clients see ───────────────────
export function MusicPane() {
  return <NeedStudio><MusicRules /></NeedStudio>;
}
type MusicMode = "off" | "me" | "clients";
/** "All" is kept as this number (the server reads 1000 as no limit worth the name). */
const ALL_SONGS = 1000;
const LIMITS = [10, 30, 50, ALL_SONGS];
const MUSIC_MODES: { value: MusicMode; label: string }[] = [{ value: "off", label: "Off" }, { value: "me", label: "Only for me" }, { value: "clients", label: "Suggest to clients" }];
function MusicRules() {
  const { studio, patchStudio } = useSettings();
  const m = studio!.music ?? { picks: "clients" as MusicMode, community: "me" as MusicMode, fromClients: "me" as MusicMode, share: true, outsideLimit: 30, hidden: [] };
  const set = (p: Partial<typeof m>) => patchStudio("music", { ...m, ...p });
  const anyForClients = m.picks === "clients" || m.community === "clients" || m.fromClients === "clients";
  // 10 / 30 / 50 / All, or the studio's own number.
  const [custom, setCustom] = useState(false);
  const limitMode = custom || !LIMITS.includes(m.outsideLimit) ? "custom" : String(m.outsideLimit);
  const source = (id: string, key: "picks" | "community" | "fromClients", label: string, hint: string) => (
    <Row id={id} label={label} hint={hint} stack>
      <Segmented<MusicMode> label={label} value={m[key]} options={MUSIC_MODES} onChange={v => set({ [key]: v } as Partial<typeof m>)} />
    </Row>
  );
  const f = studio!.features;
  return (
    <>
      <Group title="Music for clients" note="Not using it? Turn it off: Music Library leaves your menu and clients aren't asked to choose songs.">
        <Row id="f-musicSelection" label="Music selection" hint="Clients choose songs for their video from your list or a YouTube link.">
          <Switch label="Music selection" on={f.musicSelection} onChange={v => patchStudio("features", { ...f, musicSelection: v })} />
        </Row>
        {/* Off by default: the client already sees "Sent to the studio" on screen (Faisal 9-DEC-2026). */}
        <Row id="mu-clientCopy" label="Email the client a copy" disabled={!f.musicSelection}
          hint={<>After the client sends their songs, they get a “We got your songs” email.<Hint text="Off: they only see “Sent to the studio” on screen. You still get your own email either way." /></>}>
          <Switch label="Email the client a copy" on={!!m.clientCopy} onChange={v => set({ clientCopy: v })} />
        </Row>
      </Group>
      <Group title="Song lists" note={<>Your own songs are always suggested first.<Hint text="“Only for me” shows a list in your Music Library. “Suggest to clients” also offers it to your clients." /></>}>
        {source("mu-picks", "picks", "StuPanel picks", "Songs chosen by StuPanel for each kind of video")}
        {source("mu-community", "community", "Popular in studios", "What other studios use, your country first. No studio is named.")}
        {source("mu-clients", "fromClients", "From my clients", "Songs your own clients brought (pasted a YouTube link) when they chose music")}
        <Row id="mu-limit" label="Extra songs for each video" stack disabled={!anyForClients}
          hint={<>Your own songs always show.<Hint text="This is how many more a client sees from the lists above, for one video." /></>}>
          <div className="flex flex-wrap items-center gap-2">
            <Segmented<string> label="Extra songs for each video" value={limitMode} onChange={v => { if (v === "custom") { setCustom(true); if (LIMITS.includes(m.outsideLimit)) set({ outsideLimit: 100 }); } else { setCustom(false); set({ outsideLimit: Number(v) }); } }}
              options={[{ value: "10", label: "10" }, { value: "30", label: "30" }, { value: "50", label: "50" }, { value: String(ALL_SONGS), label: "All" }, { value: "custom", label: "Custom" }]} />
            {limitMode === "custom" && <NumberField label="How many extra songs" value={m.outsideLimit} min={1} max={500} onCommit={v => set({ outsideLimit: v })} suffix="songs" />}
          </div>
        </Row>
      </Group>
      <Group title="Sharing" note="Only the song (YouTube link and name) and its tags are shared. Never your studio's name or anything about your clients.">
        <Row id="mu-share" label="Share my songs with other studios" hint={<>Your songs count in “Popular in studios”.<Hint text="Off: your library stays private, and you still see the other lists." /></>}>
          <Switch label="Share my songs with other studios" on={m.share} onChange={v => set({ share: v })} />
        </Row>
        <Row id="mu-hidden" label="Hidden songs" hint={m.hidden.length ? `${m.hidden.length} song${m.hidden.length === 1 ? "" : "s"} hidden. To bring back one at a time, open Music Library → Hidden` : "Songs hidden from the Music Library. One by one: Music Library → Hidden tab"} disabled={!m.hidden.length}>
          <button type="button" disabled={!m.hidden.length} onClick={() => set({ hidden: [] })}
            className="h-9 px-4 rounded-full bg-[#F5F3FA] hover:bg-[#EEEBF4] text-[13px] font-semibold text-[#17151F] disabled:opacity-45">Show them again</button>
        </Row>
      </Group>
    </>
  );
}

// ─── Pieces used inside other panes ───────────────────────────────────────────
/** Programs pane: the studio's shifts — name, usual time, on/off. Off shifts aren't offered anywhere; old programs keep theirs. */
export function ShiftsGroup() {
  const { studio, patchStudio } = useSettings();
  // Same array until the settings change (a new one each render would loop useSynced).
  const list = studio?.shifts;
  const saved = useMemo(() => (list ?? DEFAULT_SHIFTS).map(s => ({ ...s, active: s.active !== false })), [list]);
  const [rows, setRows] = useSynced<StudioShift[]>(saved);
  const [adding, setAdding] = useState("");
  if (!studio) return <NoStudio />;

  // Refused: the settings go back by themselves, and these rows with them. Not gone through: they stay, marked at the top.
  const save = (next: StudioShift[]) => { setRows(next); return patchStudio("shifts", next); };
  const edit = (i: number, p: Partial<StudioShift>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const commit = () => { if (JSON.stringify(rows) !== JSON.stringify(saved)) save(rows); };
  const onCount = rows.filter(r => r.active).length;
  const timeCls = "h-10 w-[132px] rounded-full bg-[#F5F3FA] px-3 text-sm text-[#17151F] focus:outline-none focus:ring-2 focus:ring-[#5B3FD0]/40 disabled:opacity-60";

  return (
    <Group title="Shifts" note={<>A shift that is off isn&apos;t offered in new programs. Programs that already have it keep it.<Hint text="A shift is a part of a day with its own start and end time. People are put on shifts, and a price per shift counts each one they work. Its time fills in when you pick it for a day, and the team sees it." example="Day 10 AM – 5 PM, Evening 6 PM – 11 PM." /></>}>
      <div id="set-shifts" className="sp-set-row scroll-mt-28 divide-y divide-[#EEEBF4]">
        <div className="px-4 sm:px-5 py-2.5 flex items-center gap-2 bg-[#FAF9FC] text-[12px] text-[#6B6680]">
          <Clock className="w-3.5 h-3.5" />
          <span><strong className="text-[#17151F]">{onCount} on</strong>{rows.length - onCount > 0 && <> · {rows.length - onCount} off</>} — the ones that are on can be picked for a program day.</span>
        </div>
        {rows.map((r, i) => (
          <div key={r.id} className={cn("px-4 sm:px-5 py-3 flex flex-wrap items-center gap-2 transition-colors", !r.active && "bg-[#FAF9FC]")}>
            <Switch label={`${r.name} ${r.active ? "on" : "off"}`} on={r.active}
              disabled={r.active && onCount < 2}
              onChange={v => save(rows.map((x, j) => (j === i ? { ...x, active: v } : x)))} />
            <input aria-label="Shift name" value={r.name} maxLength={30} onChange={e => edit(i, { name: e.target.value })} onBlur={commit}
              className={cn("flex-1 min-w-[120px] h-10 rounded-full bg-[#F5F3FA] px-4 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#5B3FD0]/40", r.active ? "text-[#17151F]" : "text-[#9893A8] line-through decoration-[#C9C2DA]")} />
            <span className={cn("inline-flex items-center gap-1.5", !r.active && "opacity-60")}>
              <input type="time" aria-label={`${r.name} starts`} value={r.start ?? ""} onChange={e => edit(i, { start: e.target.value || null })} onBlur={commit} className={timeCls} />
              <span className="text-[#9893A8] text-sm">–</span>
              <input type="time" aria-label={`${r.name} ends`} value={r.end ?? ""} onChange={e => edit(i, { end: e.target.value || null })} onBlur={commit} className={timeCls} />
            </span>
            <button type="button" aria-label={`Remove ${r.name}`} disabled={rows.length < 2 || (r.active && onCount < 2)}
              onClick={async () => {
                if (await askConfirm({ title: `Remove "${r.name}"?`, message: "Programs that already have this shift keep it. To hide it for a while, turn it off instead.", confirmLabel: "Remove", danger: true }))
                  save(rows.filter((_, j) => j !== i));
              }}
              className="w-10 h-10 rounded-full flex items-center justify-center text-[#A29DB3] hover:bg-[#FDECEF] hover:text-[#C2304F] disabled:opacity-30">
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
        <form className="px-4 sm:px-5 py-3 flex items-center gap-3"
          onSubmit={e => {
            e.preventDefault(); const n = adding.trim(); if (!n) return;
            save([...rows, { id: newId(), name: n, start: null, end: null, active: true }]).then(ok => { if (ok) setAdding(""); });
          }}>
          <input aria-label="New shift" value={adding} onChange={e => setAdding(e.target.value)} placeholder="Add a shift, e.g. Morning, Holud night" maxLength={30}
            className="flex-1 h-10 rounded-full bg-[#F5F3FA] px-4 text-sm text-[#17151F] placeholder:text-[#9893A8] focus:outline-none focus:ring-2 focus:ring-[#5B3FD0]/40" />
          <button type="submit" disabled={!adding.trim() || rows.length >= 12}
            className="h-10 px-4 rounded-full bg-[#EEE8FD] text-[#5B3FD0] text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-50">
            <Plus className="w-4 h-4" /> Add shift
          </button>
        </form>
      </div>
    </Group>
  );
}

/** Programs pane: double-booking warning + confirm question. */
export function ProgramRulesGroup() {
  const { studio, patchStudio } = useSettings();
  if (!studio) return <NoStudio />;
  const b = studio.booking;
  return (
    <Group title="Rules">
      <Row id="b-warnDoubleBooking" label="Warn about double booking" hint="Show a warning when a new program is on a date that already has one">
        <Switch label="Warn about double booking" on={b.warnDoubleBooking} onChange={v => patchStudio("booking", { ...b, warnDoubleBooking: v })} />
      </Row>
      <Row id="b-askBeforeConfirm" label="Ask before confirming" hint="Show an &quot;Are you sure?&quot; step before a program is marked Confirmed">
        <Switch label="Ask before confirming" on={b.askBeforeConfirm} onChange={v => patchStudio("booking", { ...b, askBeforeConfirm: v })} />
      </Row>
      <Row id="b-autoStatus" label={<Hint text="Confirmed → Shooting on the first day → Editing the day after the last day. Delivered → Completed when fully paid. A status you move back by hand stays.">Move status by itself</Hint>} hint="A program's status moves on as its days pass.">
        <Switch label="Move status by itself" on={b.autoStatus !== false} onChange={v => patchStudio("booking", { ...b, autoStatus: v })} />
      </Row>
    </Group>
  );
}

/** General pane: app language. */
export function LanguageGroup() {
  const { studio, patchStudio } = useSettings();
  if (!studio) return <NoStudio />;
  return (
    <Group title="Language" note={studio.language.ui === "bn-smart"
      ? "Smart Bangla: menus and buttons in Bangla, while names, money and dates stay easy to read. Coming soon — your choice is saved. Client pages always stay in English."
      : "Client pages (portal, invoices, messages) are always in English."}>
      <Row id="language" label="App language" hint="For you and your team">
        <Segmented label="App language" value={studio.language.ui} onChange={v => patchStudio("language", { ui: v })}
          options={[{ value: "en", label: "English" }, { value: "bn-smart", label: "Smart Bangla" }]} />
      </Row>
    </Group>
  );
}
