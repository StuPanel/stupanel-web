"use client";

/** Running the support desk: the report, who takes tickets, answer times, saved replies, and writing to a studio first. */
import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Pencil, Plus, Search, Star, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { API_URL as API } from "@/lib/api";
import { getPlatformUser } from "@/lib/platform-api";
import { askConfirm, notify } from "@/components/feedback";
import { CATEGORIES, sendKey, span, when } from "@/lib/support";
import { deskApi, PRIORITIES, sel, type Saved } from "./kit";

const card = "bg-slate-800 border border-slate-700 rounded-2xl";
const input = "w-full h-11 rounded-lg bg-slate-900 border border-slate-700 px-3 text-[15px] text-white placeholder:text-slate-500 outline-none focus:border-indigo-500";
const main = "h-11 px-5 rounded-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-sm font-semibold inline-flex items-center justify-center gap-2";
const Spin = () => <div className="py-16 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-indigo-400" /></div>;
const Wrong = ({ text, again }: { text: string; again: () => void }) => <div className={cn(card, "p-8 text-center")}><p className="text-sm text-slate-300">{text}</p><button type="button" onClick={again} className="mt-3 h-10 px-4 rounded-full bg-slate-700 text-white text-sm">Try again</button></div>;

function useDesk<T>(path: string) {
  const [v, setV] = useState<T | null>(null), [err, setErr] = useState("");
  const load = useCallback(() => deskApi<T>(path).then(x => { setV(x); setErr(""); }).catch(e => setErr((e as Error).message)), [path]);
  useEffect(() => { const t = setTimeout(load, 0); return () => clearTimeout(t); }, [load]);
  return { v, setV, err, load };
}

function Sheet({ title, onClose, children, footer }: { title: string; onClose: () => void; children: React.ReactNode; footer: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()} onKeyDown={e => { if (e.key === "Escape") onClose(); }} className="w-full sm:max-w-lg max-h-[92dvh] flex flex-col bg-slate-800 border border-slate-700 rounded-t-3xl sm:rounded-3xl">
        <div className="flex items-center px-5 pt-4 pb-2"><h2 className="flex-1 text-lg font-bold text-white">{title}</h2><button type="button" onClick={onClose} aria-label="Close" className="w-10 h-10 rounded-full bg-slate-700 text-slate-200 flex items-center justify-center"><X className="w-4 h-4" /></button></div>
        <div className="flex-1 overflow-y-auto px-5 py-2 space-y-3.5">{children}</div>
        <div className="px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">{footer}</div>
      </div>
    </div>
  );
}
const Label = ({ text, children }: { text: string; children: React.ReactNode }) => <label className="block"><span className="block text-[13px] text-slate-300 mb-1.5">{text}</span>{children}</label>;

// ── Report ───────────────────────────────────────────────────────────────────

interface Report {
  opened: number; answered: number; judged: number; onTime: number; firstMinutes: number | null; reopened: number; solved: number; rating: number | null; rated: number; solveMinutes: number | null;
  perDay: { day: string; n: number }[]; categories: { key: string; label: string; n: number }[];
  people: { id: string; name: string; messages: number; tickets: number; solved: number; solveMinutes: number | null; rating: number | null; rated: number }[];
  notes: { id: string; subject: string; studio: string; rating: number; note: string | null; at: string }[];
}
const stars = (r: number | null, n: number) => (r ? `${r.toFixed(1)} of 5 (${n})` : "—");

export function ReportTab({ onOpen }: { onOpen: (id: string) => void }) {
  const [days, setDays] = useState(30);
  const { v: r, err, load } = useDesk<Report>(`/report?days=${days}`);
  if (err) return <Wrong text={err} again={load} />;
  if (!r) return <Spin />;
  const onTime = r.judged ? Math.round((r.onTime / r.judged) * 100) : null;
  const stat = (l: string, v: string, s?: string, tone?: string) => <div className={cn(card, "p-4")}><p className="text-[13px] text-slate-400">{l}</p><p className={cn("text-2xl font-bold tabular-nums mt-1 text-white", tone)}>{v}</p>{s && <p className="text-xs text-slate-400 mt-1">{s}</p>}</div>;
  // Every day of the period has a bar; long periods go by week.
  const by = new Map(r.perDay.map(x => [x.day, x.n])), step = days > 90 ? 7 : 1;
  const bars = Array.from({ length: Math.ceil(days / step) }, (_, i) => {
    const at = (k: number) => new Date(Date.now() + 6 * 3600_000 - k * 864e5).toISOString().slice(0, 10);
    const last = (Math.ceil(days / step) - 1 - i) * step;
    return { day: at(last + step - 1), n: Array.from({ length: step }, (_, k) => by.get(at(last + k)) ?? 0).reduce((a, b) => a + b, 0) };
  });
  const max = Math.max(1, ...bars.map(b => b.n)), top = Math.max(1, ...r.categories.map(c => c.n));
  const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  return (
    <div className="space-y-4">
      <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none]">{[[7, "7 days"], [30, "30 days"], [90, "3 months"], [365, "1 year"]].map(([n, l]) => <button key={n} type="button" aria-pressed={days === n} onClick={() => setDays(n as number)} className={cn("h-10 px-4 rounded-full text-[13px] font-medium whitespace-nowrap", days === n ? "bg-white text-slate-900" : "bg-slate-800 text-slate-300 hover:bg-slate-700")}>{l}</button>)}</div>
      <div className="grid grid-cols-2 xl:grid-cols-5 gap-3">
        {stat("New tickets", String(r.opened), r.reopened ? `${r.reopened} opened again` : undefined)}
        {stat("Solved", String(r.solved), r.solveMinutes !== null ? `usually in ${span(r.solveMinutes)}` : undefined)}
        {stat("First answer", span(r.firstMinutes), "half are faster than this")}
        {stat("Answered in time", onTime === null ? "—" : `${onTime}%`, `${r.onTime} of ${r.judged}`, onTime !== null && onTime < 80 ? "text-amber-300" : undefined)}
        {stat("Rating", r.rating ? r.rating.toFixed(1) : "—", r.rated ? `${r.rated} rated` : "nobody rated yet")}
      </div>
      <div className="grid lg:grid-cols-[2fr_1fr] gap-4">
        <section className={cn(card, "p-5")}>
          <h2 className="text-sm font-semibold text-white mb-4">New tickets {step === 7 ? "by week" : "by day"}</h2>
          <div className="flex items-end gap-[2px] h-36" role="img" aria-label={`New tickets, ${r.opened} in all, at most ${max} in one ${step === 7 ? "week" : "day"}`}>
            {bars.map(b => <div key={b.day} title={`${day(b.day)}: ${b.n}`} className="flex-1 min-w-0 h-full flex items-end"><div className={cn("w-full rounded-t-[3px]", b.n ? "bg-indigo-400" : "bg-slate-700")} style={{ height: b.n ? `${Math.max(4, (b.n / max) * 100)}%` : 2 }} /></div>)}
          </div>
          <div className="flex justify-between text-xs text-slate-400 mt-2"><span>{day(bars[0].day)}</span><span>most: {max}</span><span>Today</span></div>
        </section>
        <section className={cn(card, "p-5")}>
          <h2 className="text-sm font-semibold text-white mb-3">What about</h2>
          {!r.categories.length && <p className="text-sm text-slate-400">No tickets in this time.</p>}
          <ul className="space-y-2.5">{r.categories.map(c => <li key={c.key}><div className="flex justify-between text-[13px] text-slate-200 mb-1"><span>{c.label}</span><span className="tabular-nums">{c.n}</span></div><div className="h-1.5 rounded-full bg-slate-700"><div className="h-full rounded-full bg-indigo-400" style={{ width: `${(c.n / top) * 100}%` }} /></div></li>)}</ul>
        </section>
      </div>
      <section className={cn(card, "overflow-hidden")}>
        <h2 className="text-sm font-semibold text-white px-5 pt-4 pb-2">The team</h2>
        {!r.people.length ? <p className="text-sm text-slate-400 px-5 pb-5">Nobody answered in this time.</p> : (
          <div className="overflow-x-auto"><table className="w-full text-sm min-w-[560px]">
            <thead><tr className="text-xs text-slate-400 text-left">{["Name", "Tickets answered", "Messages", "Solved", "Time to solve", "Rating"].map(h => <th key={h} className="px-5 py-2 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-700/60">{r.people.map(p => <tr key={p.id} className="text-slate-200 tabular-nums"><td className="px-5 py-3 text-white font-medium">{p.name}</td><td className="px-5">{p.tickets}</td><td className="px-5">{p.messages}</td><td className="px-5">{p.solved}</td><td className="px-5">{span(p.solveMinutes)}</td><td className="px-5">{stars(p.rating, p.rated)}</td></tr>)}</tbody>
          </table></div>
        )}
      </section>
      {r.notes.length > 0 && (
        <section className={cn(card, "overflow-hidden")}>
          <h2 className="text-sm font-semibold text-white px-5 pt-4 pb-2">What studios said</h2>
          <ul className="divide-y divide-slate-700/60">{r.notes.map(n => <li key={n.id}><button type="button" onClick={() => onOpen(n.id)} className="w-full text-left px-5 py-3 hover:bg-slate-700/30"><span className="flex items-center gap-2 text-[13px] text-slate-300"><span className="inline-flex items-center gap-0.5 text-amber-300">{n.rating}<Star className="w-3.5 h-3.5 fill-amber-400" /></span>{n.studio}, {when(n.at)}</span><span className="block text-sm text-white mt-0.5">{n.note || n.subject}</span></button></li>)}</ul>
        </section>
      )}
    </div>
  );
}

// ── Saved replies ────────────────────────────────────────────────────────────

export function SavedTab({ list, canEdit, reload }: { list: Saved[]; canEdit: boolean; reload: () => void }) {
  const [edit, setEdit] = useState<Partial<Saved> | null>(null), [busy, setBusy] = useState(false);
  const groups = [...new Set(list.map(r => r.group))];
  async function save() {
    if (!edit) return;
    setBusy(true);
    try { await deskApi(edit.id ? `/saved/${edit.id}` : "/saved", { method: edit.id ? "PATCH" : "POST", body: { group: edit.group ?? "", title: edit.title ?? "", body: edit.body ?? "" } }); setEdit(null); reload(); } catch (e) { notify((e as Error).message, { error: true }); }
    setBusy(false);
  }
  async function remove(r: Saved) {
    if (!await askConfirm({ title: `Delete "${r.title}"?`, message: "Answers already sent stay as they are.", confirmLabel: "Delete", cancelLabel: "Keep", danger: true })) return;
    try { await deskApi(`/saved/${r.id}`, { method: "DELETE" }); reload(); } catch (e) { notify((e as Error).message, { error: true }); }
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3"><p className="flex-1 min-w-[220px] text-sm text-slate-300">Answers the team uses again and again. {"{name}"}, {"{domain}"} and {"{me}"} are filled in by themselves.</p>{canEdit && <button type="button" onClick={() => setEdit({ group: groups[0] ?? "General" })} className={main}><Plus className="w-4 h-4" />New reply</button>}</div>
      {!list.length && <div className={cn(card, "p-8 text-center text-sm text-slate-400")}>No saved replies yet.</div>}
      {groups.map(g => (
        <section key={g} className={cn(card, "overflow-hidden")}>
          <h2 className="text-sm font-semibold text-white px-5 pt-4 pb-1.5">{g}</h2>
          <ul className="divide-y divide-slate-700/60">{list.filter(r => r.group === g).map(r => (
            <li key={r.id} className="flex items-start gap-2 px-5 py-3">
              <div className="flex-1 min-w-0"><p className="text-sm text-white">{r.title}{r.uses > 0 && <span className="text-xs text-slate-400 ml-2">used {r.uses}×</span>}</p><p className="text-[13px] text-slate-400 line-clamp-2 mt-0.5">{r.body}</p></div>
              {canEdit && <><button type="button" onClick={() => setEdit(r)} aria-label={`Change ${r.title}`} className="w-10 h-10 rounded-full hover:bg-slate-700 text-slate-300 flex items-center justify-center"><Pencil className="w-4 h-4" /></button><button type="button" onClick={() => remove(r)} aria-label={`Delete ${r.title}`} className="w-10 h-10 rounded-full hover:bg-slate-700 text-slate-300 flex items-center justify-center"><Trash2 className="w-4 h-4" /></button></>}
            </li>
          ))}</ul>
        </section>
      ))}
      {edit && <Sheet title={edit.id ? "Change saved reply" : "New saved reply"} onClose={() => setEdit(null)} footer={<button type="button" onClick={save} disabled={busy} className={cn(main, "w-full")}>{busy && <Loader2 className="w-4 h-4 animate-spin" />}Save</button>}>
        <Label text="Group"><input list="saved-groups" value={edit.group ?? ""} maxLength={60} onChange={e => setEdit({ ...edit, group: e.target.value })} className={input} /></Label><datalist id="saved-groups">{groups.map(g => <option key={g} value={g} />)}</datalist>
        <Label text="Name"><input value={edit.title ?? ""} maxLength={120} onChange={e => setEdit({ ...edit, title: e.target.value })} className={input} /></Label>
        <Label text="Answer"><textarea value={edit.body ?? ""} rows={8} maxLength={5000} onChange={e => setEdit({ ...edit, body: e.target.value })} className={cn(input, "h-auto py-2.5")} /></Label>
      </Sheet>}
    </div>
  );
}

// ── Team and settings ────────────────────────────────────────────────────────

interface Member { id: string; name: string; isOwner: boolean; manages: boolean; takes: boolean; open: number; late: number; waiting: number }
interface Settings { answerHours: Record<string, number>; officeHours: { on: boolean; from: number; to: number; offDays: number[] }; autoAssign: boolean; maxPerPerson: number; closeAfterDays: number; closeWaitingDays: number; studioNote: string }
function Switch({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} className={cn("relative w-[51px] h-[31px] rounded-full flex-shrink-0 transition-colors disabled:opacity-50", on ? "bg-emerald-500" : "bg-slate-600")}><span className={cn("absolute top-[2px] left-[2px] w-[27px] h-[27px] rounded-full bg-white transition-transform", on && "translate-x-[20px]")} /></button>;
}
const hour = (h: number) => (h % 24 === 0 ? "12 am" : h === 12 ? "12 pm" : h > 12 ? `${h - 12} pm` : `${h} am`);

/** Who has how many tickets, and who takes new ones. `settings` (Settings → Support desk) adds the desk's rules beside it. */
export function TeamTab({ manage, onPerson, settings }: { manage: boolean; onPerson: (id: string) => void; settings?: boolean }) {
  const me = getPlatformUser();
  const { v: team, setV: setTeam, err, load } = useDesk<Member[]>("/team");
  async function flip(p: Member, on: boolean) {
    setTeam(t => t?.map(x => (x.id === p.id ? { ...x, takes: on } : x)) ?? t);
    try { await deskApi(`/team/${p.id}`, { method: "PATCH", body: { on } }); } catch (e) { notify((e as Error).message, { error: true }); }
    void load();
  }
  if (err) return <Wrong text={err} again={load} />;
  if (!team) return <Spin />;
  return (
    <div className={cn("grid gap-4 items-start", settings && "xl:grid-cols-2")}>
      <section className={cn(card, "overflow-hidden")}>
        <div className="px-5 pt-4 pb-2"><h2 className="text-sm font-semibold text-white">Who takes new tickets</h2><p className="text-[13px] text-slate-400 mt-0.5">Each new ticket goes to the person with the fewest open ones. Switch someone off on a day off; the tickets they have stay theirs.</p></div>
        <ul className="divide-y divide-slate-700/60">{team.map(p => (
          <li key={p.id} className="flex items-center gap-3 px-5 py-3.5">
            <button type="button" onClick={() => onPerson(p.id)} className="flex-1 min-w-0 text-left"><span className="block text-sm text-white font-medium">{p.name}{p.id === me?.id && " (me)"}</span><span className="block text-[13px] text-slate-400">{p.open} open{p.late > 0 && <b className="text-red-300 font-semibold">, {p.late} late</b>}{p.waiting > 0 && `, ${p.waiting} waiting for studio`}</span></button>
            <Switch on={p.takes} onChange={v => flip(p, v)} disabled={!manage && p.id !== me?.id} label={`${p.name} takes new tickets`} />
          </li>
        ))}</ul>
        {!team.some(p => p.takes) && <p className="px-5 pb-4 text-[13px] text-amber-200">Nobody takes new tickets, so they wait in &ldquo;Nobody has it&rdquo;. Add support people in Settings → Team &amp; roles, or switch yourself on.</p>}
      </section>
      {settings && <SettingsCard manage={manage} />}
    </div>
  );
}

function SettingsCard({ manage }: { manage: boolean }) {
  const { v: s, setV: setS, err, load } = useDesk<Settings>("/settings");
  const [busy, setBusy] = useState(false);
  if (err) return <Wrong text={err} again={load} />;
  if (!s) return <Spin />;
  const num = (label: string, v: number, set: (n: number) => void, unit: string, min: number, max: number) => (
    <label className="flex items-center gap-3 text-sm text-slate-200"><span className="flex-1">{label}</span><input type="number" inputMode="numeric" min={min} max={max} value={Number.isNaN(v) ? "" : v} disabled={!manage} onChange={e => set(e.target.valueAsNumber)} className={cn(input, "w-20 text-right")} /><span className="w-11 text-[13px] text-slate-400">{unit}</span></label>
  );
  const o = s.officeHours;
  async function save() {
    setBusy(true);
    try { setS(await deskApi<Settings>("/settings", { method: "PUT", body: { settings: s } })); notify("Saved"); } catch (e) { notify((e as Error).message, { error: true }); }
    setBusy(false);
  }
  return (
    <section className={cn(card, "p-5 space-y-5")}>
      <div className="space-y-2.5">
        <h2 className="text-sm font-semibold text-white">Answer within</h2>
        {[...PRIORITIES].reverse().map(p => <div key={p}>{num(p[0].toUpperCase() + p.slice(1), s.answerHours[p], n => setS({ ...s, answerHours: { ...s.answerHours, [p]: n } }), "hours", 1, 240)}</div>)}
        <div className="flex items-center gap-3 pt-1"><span className="flex-1 text-sm text-slate-200">Count office hours only</span><Switch on={o.on} disabled={!manage} label="Count office hours only" onChange={on => setS({ ...s, officeHours: { ...o, on } })} /></div>
        {o.on && <div className="space-y-2.5 rounded-xl bg-slate-900/50 p-3">
          <div className="flex items-center gap-2 text-sm text-slate-300">From<select aria-label="Opens" value={o.from} disabled={!manage} onChange={e => setS({ ...s, officeHours: { ...o, from: +e.target.value } })} className={sel}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{hour(h)}</option>)}</select>to<select aria-label="Closes" value={o.to} disabled={!manage} onChange={e => setS({ ...s, officeHours: { ...o, to: +e.target.value } })} className={sel}>{Array.from({ length: 24 }, (_, h) => <option key={h + 1} value={h + 1}>{hour(h + 1)}</option>)}</select></div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Working days">{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d, i) => { const work = !o.offDays.includes(i); return <button key={d} type="button" aria-pressed={work} disabled={!manage} onClick={() => setS({ ...s, officeHours: { ...o, offDays: work ? [...o.offDays, i] : o.offDays.filter(x => x !== i) } })} className={cn("h-9 w-12 rounded-full text-[13px]", work ? "bg-indigo-600 text-white" : "bg-slate-700 text-slate-400")}>{d}</button>; })}</div>
        </div>}
      </div>
      <div className="space-y-2.5 border-t border-slate-700 pt-4">
        <h2 className="text-sm font-semibold text-white">Sharing out and closing</h2>
        <div className="flex items-center gap-3"><span className="flex-1 text-sm text-slate-200">Give new tickets out by themselves</span><Switch on={s.autoAssign} disabled={!manage} label="Give new tickets out by themselves" onChange={autoAssign => setS({ ...s, autoAssign })} /></div>
        {num("Most open tickets for one person", s.maxPerPerson, n => setS({ ...s, maxPerPerson: n }), "", 1, 1000)}
        {num("Close a solved ticket after", s.closeAfterDays, n => setS({ ...s, closeAfterDays: n }), "days", 1, 60)}
        {num("Close when the studio is quiet for (0 = never)", s.closeWaitingDays, n => setS({ ...s, closeWaitingDays: n }), "days", 0, 90)}
      </div>
      <div className="border-t border-slate-700 pt-4"><Label text="What studios read on their Support page"><input value={s.studioNote} maxLength={160} disabled={!manage} onChange={e => setS({ ...s, studioNote: e.target.value })} className={input} /></Label></div>
      {manage && <button type="button" onClick={save} disabled={busy} className={cn(main, "w-full sm:w-auto")}>{busy && <Loader2 className="w-4 h-4 animate-spin" />}Save</button>}
    </section>
  );
}

// ── Write to a studio first ──────────────────────────────────────────────────

export function WriteToStudio({ onClose, onMade }: { onClose: () => void; onMade: (id: string) => void }) {
  const [q, setQ] = useState(""), [found, setFound] = useState<{ id: string; name: string }[]>([]), [studio, setStudio] = useState<{ id: string; name: string } | null>(null);
  const [subject, setSubject] = useState(""), [content, setContent] = useState(""), [category, setCategory] = useState("general");
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const key = useRef(sendKey());
  useEffect(() => {
    if (studio || q.trim().length < 2) return;
    let off = false;
    const t = setTimeout(() => fetch(`${API}/admin/studios?limit=6&search=${encodeURIComponent(q.trim())}`, { headers: { Authorization: `Bearer ${sessionStorage.getItem("admin_token") ?? ""}` } }).then(r => (r.ok ? r.json() : null)).then(b => { if (!off) setFound((b?.items ?? b?.studios ?? b?.data ?? []) as { id: string; name: string }[]); }).catch(() => {}), 300);
    return () => { off = true; clearTimeout(t); };
  }, [q, studio]);
  async function send() {
    if (!studio) return setErr("Pick a studio.");
    setBusy(true); setErr("");
    try { onMade((await deskApi<{ id: string }>("", { body: { companyId: studio.id, subject, content, category, key: key.current } })).id); } catch (e) { setErr((e as Error).message); setBusy(false); }
  }
  return (
    <Sheet title="Write to a studio" onClose={onClose} footer={<>{err && <p role="alert" className="text-[13px] text-red-300 mb-2">{err}</p>}<button type="button" onClick={send} disabled={busy} className={cn(main, "w-full")}>{busy && <Loader2 className="w-4 h-4 animate-spin" />}Send{studio ? ` to ${studio.name}` : ""}</button></>}>
      {studio ? <div className="flex items-center gap-2 rounded-xl bg-slate-900 px-3 py-2.5"><span className="flex-1 text-[15px] text-white font-medium">{studio.name}</span><button type="button" onClick={() => setStudio(null)} className="text-[13px] text-indigo-300 h-9 px-2">Change</button></div> : (
        <div><Label text="Studio"><span className="relative block"><Search className="absolute left-3 top-3.5 w-4 h-4 text-slate-500" /><input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Studio name" className={cn(input, "pl-9")} /></span></Label>
          {q.trim().length >= 2 && <ul className="mt-1.5 rounded-xl bg-slate-900 divide-y divide-slate-800 overflow-hidden">{found.map(f => <li key={f.id}><button type="button" onClick={() => setStudio({ id: f.id, name: f.name })} className="w-full text-left px-3 h-11 text-sm text-slate-200 hover:bg-slate-700">{f.name}</button></li>)}</ul>}</div>
      )}
      <Label text="About"><select value={category} onChange={e => setCategory(e.target.value)} className={cn(sel, "w-full h-11")}>{CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}</select></Label>
      <Label text="Title"><input value={subject} maxLength={255} onChange={e => setSubject(e.target.value)} className={input} /></Label>
      <Label text="Message"><textarea value={content} rows={6} maxLength={10000} onChange={e => setContent(e.target.value)} className={cn(input, "h-auto py-2.5")} /></Label>
      <p className="text-[13px] text-slate-400">The owner gets it on their Support page, by email and on their phone.</p>
    </Sheet>
  );
}
