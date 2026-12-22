"use client";

/**
 * Super Admin → StuPanel costs (Faisal 4-DEC-2026): every taka StuPanel spends, kept for as long as StuPanel runs.
 * Opens on this month; any month or year can be picked, and the list filters by category, sub-category, type and more.
 */
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, ChevronLeft, ChevronRight, Download, Loader2, Plus, Search, TrendingDown, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { notify } from "@/components/feedback";
import { CostSheet } from "./cost-sheet";
import { BillsTab, PayBill } from "./bills";
import { SettingsLink } from "../_components/settings-link";
import {
  CatIcon, KIND_WORD, dueWord, PAID_VIA, costApi, dayName, downloadCsv, flatCats, money, monthName, periodQuery, periodWord, shiftMonth, taka, thisMonth,
  type Bill, type Cat, type Entry, type Period, type Summary,
} from "./kit";

type Tab = "overview" | "costs" | "bills";
const TABS: { id: Tab; label: string }[] = [{ id: "overview", label: "Overview" }, { id: "costs", label: "All costs" }, { id: "bills", label: "Bills" }];

export default function CostsPage() {
  return <Suspense fallback={null}><Costs /></Suspense>;
}

function Costs() {
  const router = useRouter();
  const sp = useSearchParams();
  const tab = (TABS.find(t => t.id === sp.get("tab"))?.id ?? "overview") as Tab;
  const period: Period = sp.get("year") ? { kind: "year", year: sp.get("year")! } : { kind: "month", month: /^\d{4}-\d{2}$/.test(sp.get("month") ?? "") ? sp.get("month")! : thisMonth() };
  // Its settings moved into Settings (23-DEC-2026): old links still work.
  useEffect(() => { if (new URLSearchParams(window.location.search).get("tab") === "categories") router.replace("/admin/settings/cost-categories"); }, [router]);
  const go = useCallback((patch: Record<string, string | null>) => {
    const q = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) { if (v === null || v === "") q.delete(k); else q.set(k, v); }
    // A new tab is a step Back can return from; a new month or filter just replaces the address.
    if ("tab" in patch) router.push(`/admin/costs?${q.toString()}`, { scroll: false });
    else router.replace(`/admin/costs?${q.toString()}`, { scroll: false });
  }, [router, sp]);

  const [sum, setSum] = useState<Summary | null>(null);
  const [cats, setCats] = useState<Cat[]>([]);
  const [failed, setFailed] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  // "Add a cost" from the app icon's shortcut opens the form at once.
  const [editing, setEditing] = useState<Entry | null | "new">(() => (sp.get("add") === "1" ? "new" : null));
  const [paying, setPaying] = useState<Bill | null>(null);
  const reload = useCallback(() => setTick(t => t + 1), []);

  const pq = periodQuery(period);
  useEffect(() => {
    let off = false;
    Promise.all([costApi<Summary>(`/summary?${pq}`), costApi<Cat[]>("/categories")])
      .then(([s, c]) => { if (!off) { setSum(s); setCats(c); setFailed(null); } })
      .catch(e => { if (!off) setFailed((e as Error).message); });
    return () => { off = true; };
  }, [pq, tick]);

  return (
    <div className="w-full p-4 sm:p-6 md:p-8 pb-32 sm:pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl font-bold text-white">StuPanel costs</h1>
          <p className="text-sm text-slate-400">Everything StuPanel spends, in taka. Dollar costs keep the rate you paid.</p>
        </div>
        <SettingsLink href="/admin/settings/cost-categories" />
        <PeriodPicker period={period} years={sum?.years ?? [thisMonth().slice(0, 4)]} onChange={p => go(p.kind === "month" ? { month: p.month, year: null } : { year: p.year, month: null })} />
        <button type="button" onClick={() => setEditing("new")} className="hidden sm:inline-flex h-11 px-5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm items-center gap-1.5"><Plus className="w-4 h-4" />Add cost</button>
      </div>

      <div role="tablist" className="flex gap-2 mt-5 overflow-x-auto [scrollbar-width:none] -mx-1 px-1">
        {TABS.map(t => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => go({ tab: t.id === "overview" ? null : t.id })}
            className={cn("h-10 px-4 rounded-full text-sm font-medium whitespace-nowrap flex-shrink-0", tab === t.id ? "bg-white text-slate-900" : "bg-slate-800 text-slate-300 hover:bg-slate-700")}>
            {t.label}{t.id === "bills" && sum && sum.due.filter(b => (b.daysLeft ?? 99) <= 7).length > 0 && <b className="ml-1.5 text-amber-400">{sum.due.filter(b => (b.daysLeft ?? 99) <= 7).length} due</b>}
          </button>
        ))}
      </div>

      {failed && <p className="mt-6 rounded-xl bg-rose-500/10 border border-rose-500/30 p-4 text-sm text-rose-200">{failed}</p>}
      {!sum && !failed && <div className="py-20 flex justify-center text-slate-500"><Loader2 className="w-6 h-6 animate-spin" /></div>}

      {sum && tab === "overview" && <Overview s={sum} period={period} onOpen={e => setEditing(e)} onPay={setPaying} onAll={(categoryId) => go({ tab: "costs", cat: categoryId ?? null })} onBills={() => go({ tab: "bills" })} />}
      {sum && tab === "costs" && <CostList period={period} cats={cats} tick={tick} cat={sp.get("cat") ?? ""} onCat={c => go({ cat: c || null })} onOpen={e => setEditing(e)} />}
      {sum && tab === "bills" && <BillsTab cats={cats} tick={tick} usdRate={sum.usdRate} onChanged={reload} onPay={setPaying} />}

      {/* Phones: one big + in reach of the thumb. */}
      <button type="button" onClick={() => setEditing("new")} aria-label="Add a cost"
        className="sm:hidden fixed right-5 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 w-16 h-16 rounded-full bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/30 flex items-center justify-center"><Plus className="w-7 h-7" /></button>

      {editing !== null && <CostSheet key={editing === "new" ? "new" : editing.id} entry={editing === "new" ? null : editing} cats={cats} usdRate={sum?.usdRate ?? 122} onClose={() => setEditing(null)} onSaved={reload} />}
      {paying && <PayBill key={paying.id} bill={paying} usdRate={sum?.usdRate ?? 122} onClose={() => setPaying(null)} onPaid={reload} />}
    </div>
  );
}

/** ‹ December 2026 › with a menu for any month or a whole year. */
function PeriodPicker({ period, years, onChange }: { period: Period; years: string[]; onChange: (p: Period) => void }) {
  const [open, setOpen] = useState(false);
  const [y, setY] = useState(period.kind === "month" ? period.month.slice(0, 4) : period.year);
  const now = thisMonth();
  const all = [...new Set([...years, now.slice(0, 4)])].sort().reverse();
  return (
    <div className="relative flex items-center bg-slate-800 rounded-full p-1 text-sm self-start sm:self-auto">
      {period.kind === "month" && <button type="button" aria-label="Month before" onClick={() => onChange({ kind: "month", month: shiftMonth(period.month, -1) })} className="w-9 h-9 rounded-full hover:bg-slate-700 text-slate-300 flex items-center justify-center"><ChevronLeft className="w-4 h-4" /></button>}
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} className="h-9 px-3 rounded-full bg-slate-700 text-white font-medium inline-flex items-center gap-1.5">
        {periodWord(period)}<ChevronDown className="w-3.5 h-3.5 text-slate-400" />
      </button>
      {period.kind === "month" && <button type="button" aria-label="Month after" disabled={period.month >= now} onClick={() => onChange({ kind: "month", month: shiftMonth(period.month, 1) })} className="w-9 h-9 rounded-full hover:bg-slate-700 text-slate-300 flex items-center justify-center disabled:opacity-30"><ChevronRight className="w-4 h-4" /></button>}
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute left-0 top-12 z-40 w-[min(290px,calc(100vw-2rem))] bg-slate-800 border border-slate-700 rounded-2xl p-3 shadow-2xl">
            <div className="flex items-center gap-2 mb-2">
              <select value={y} onChange={e => setY(e.target.value)} aria-label="Year" className="h-9 flex-1 rounded-lg bg-slate-900 border border-slate-700 px-2 text-white">{all.map(v => <option key={v}>{v}</option>)}</select>
              <button type="button" onClick={() => { onChange({ kind: "year", year: y }); setOpen(false); }} className="h-9 px-3 rounded-lg bg-slate-700 text-white text-xs font-semibold">Whole year</button>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {Array.from({ length: 12 }, (_, i) => `${y}-${String(i + 1).padStart(2, "0")}`).map(m => {
                const on = period.kind === "month" && period.month === m;
                return (
                  <button key={m} type="button" disabled={m > now} onClick={() => { onChange({ kind: "month", month: m }); setOpen(false); }}
                    className={cn("h-9 rounded-lg text-xs font-medium disabled:opacity-25", on ? "bg-emerald-500 text-slate-950" : "bg-slate-900 text-slate-200 hover:bg-slate-700")}>{monthName(m, false)}</button>
                );
              })}
            </div>
            {period.kind === "year" || period.month !== now ? <button type="button" onClick={() => { onChange({ kind: "month", month: now }); setOpen(false); }} className="mt-2 w-full h-9 rounded-lg text-xs text-emerald-300 hover:bg-slate-700">Back to this month</button> : null}
          </div>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: React.ReactNode; tone?: "good" | "bad" }) {
  return (
    <div className={cn("rounded-2xl p-4 border", tone === "good" ? "bg-emerald-500/10 border-emerald-500/30" : tone === "bad" ? "bg-rose-500/10 border-rose-500/30" : "bg-slate-800/70 border-slate-700/60")}>
      <p className={cn("text-xs", tone === "good" ? "text-emerald-300" : tone === "bad" ? "text-rose-300" : "text-slate-400")}>{label}</p>
      <p className={cn("text-[22px] sm:text-2xl font-bold tabular-nums mt-1", tone === "good" ? "text-emerald-300" : tone === "bad" ? "text-rose-300" : "text-white")}>{value}</p>
      {sub && <div className="text-xs text-slate-400 mt-1">{sub}</div>}
    </div>
  );
}

function Overview({ s, period, onOpen, onPay, onAll, onBills }: { s: Summary; period: Period; onOpen: (e: Entry) => void; onPay: (b: Bill) => void; onAll: (categoryId?: string | null) => void; onBills: () => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const word = period.kind === "month" ? "this month" : "this year";
  const before = period.kind === "month" ? monthName(shiftMonth(period.month, -1), false) : String(Number(period.year) - 1);
  const max = Math.max(1, ...s.trend.map(t => t.total));
  const sel = period.kind === "month" ? period.month : null;
  return (
    <div className="mt-5 space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label={`Spent ${word}`} value={taka(s.spent)} sub={s.change === null ? `${s.count} cost${s.count === 1 ? "" : "s"}` : (
          <span className={cn("inline-flex items-center gap-1", s.change > 0 ? "text-rose-300" : "text-emerald-300")}>{s.change > 0 ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}{Math.abs(s.change)}% vs {before}</span>
        )} />
        <Stat label={`Came in ${word}`} value={taka(s.income.total)} sub="Plans, credits, storage" />
        <Stat label="Left after costs" value={`${s.left < 0 ? "−" : ""}${taka(Math.abs(s.left))}`} sub="Came in − spent" tone={s.left >= 0 ? "good" : "bad"} />
        <Stat label="Fixed bills a month" value={taka(s.fixed.monthly)} sub={`${s.fixed.bills} bill${s.fixed.bills === 1 ? "" : "s"} · ${taka(s.fixed.yearly)} a year`} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <section className="lg:col-span-3 min-w-0 bg-slate-800/70 border border-slate-700/60 rounded-2xl p-4 sm:p-5">
          <div className="flex items-center"><h2 className="flex-1 text-white font-semibold">Where the money went</h2><button type="button" onClick={() => onAll()} className="text-xs text-emerald-300">See all costs</button></div>
          {s.categories.length === 0 ? <p className="text-sm text-slate-400 py-8 text-center">Nothing spent {word} yet. Tap <b className="text-white">+</b> to add a cost.</p> : (
            <ul className="mt-3 space-y-1">
              {s.categories.map(c => {
                const pct = s.spent ? Math.round((c.total / s.spent) * 100) : 0;
                const key = c.id ?? "none";
                const isOpen = open === key;
                return (
                  <li key={key}>
                    <button type="button" onClick={() => setOpen(isOpen ? null : key)} aria-expanded={isOpen} className="w-full text-left rounded-xl px-2 py-2 hover:bg-slate-700/40">
                      <div className="flex items-center gap-2 text-sm text-slate-200">
                        <span className="w-6 text-center">{c.icon}</span><span className="flex-1 truncate">{c.name}</span>
                        <span className="tabular-nums text-white">{taka(c.total)}</span><span className="w-10 text-right text-slate-400 tabular-nums">{pct}%</span>
                        {c.subs.length > 0 && <ChevronDown className={cn("w-4 h-4 text-slate-500 transition-transform", isOpen && "rotate-180")} />}
                      </div>
                      <div className="h-2 bg-slate-700 rounded-full mt-1.5 ml-8"><div className="h-2 rounded-full" style={{ width: `${Math.max(2, pct)}%`, background: c.color ?? "#64748B" }} /></div>
                    </button>
                    {isOpen && (
                      <div className="ml-10 mr-2 mb-2 space-y-1">
                        {c.subs.map(x => <div key={x.id} className="flex text-[13px] text-slate-300"><span className="flex-1 truncate">{x.name}</span><span className="tabular-nums">{taka(x.total)}</span></div>)}
                        {c.total - c.subs.reduce((t, x) => t + x.total, 0) > 0 && c.subs.length > 0 && <div className="flex text-[13px] text-slate-500"><span className="flex-1">No sub-category</span><span className="tabular-nums">{taka(c.total - c.subs.reduce((t, x) => t + x.total, 0))}</span></div>}
                        <button type="button" onClick={() => onAll(c.id)} className="text-xs text-emerald-300 mt-1">See these costs</button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <p className="text-xs text-slate-400 mt-5">{period.kind === "year" ? `Each month of ${period.year}` : "Last 12 months"}</p>
          <div className="flex items-end gap-1 sm:gap-2 h-28 mt-2">
            {s.trend.map(t => (
              <div key={t.month} className="flex-1 h-full flex flex-col justify-end items-center gap-1 min-w-0 group" title={`${monthName(t.month)} · ${taka(t.total)}`}>
                <span className="text-[10px] text-slate-400 tabular-nums opacity-0 group-hover:opacity-100 whitespace-nowrap hidden sm:block">{t.total ? `${Math.round(t.total / 1000)}k` : ""}</span>
                <div className={cn("w-full rounded-t-md", t.month === sel ? "bg-emerald-400" : "bg-slate-600")} style={{ height: `${Math.max(t.total ? 4 : 1, (t.total / max) * 100)}%` }} />
                <span className={cn("text-[10px]", t.month === sel ? "text-white" : "text-slate-500")}>{monthName(t.month, false).slice(0, 3)}</span>
              </div>
            ))}
          </div>
        </section>

        <div className="lg:col-span-2 min-w-0 space-y-4">
          <section className="bg-slate-800/70 border border-slate-700/60 rounded-2xl p-4 sm:p-5">
            <div className="flex items-center"><h2 className="flex-1 text-white font-semibold">Bills coming up</h2><button type="button" onClick={onBills} className="text-xs text-emerald-300">All bills</button></div>
            {s.due.length === 0 ? <p className="text-sm text-slate-400 mt-3">Nothing due in the next 2 weeks.{s.fixed.bills === 0 && <> Add your monthly bills (Railway, Vercel, domain…) in <button type="button" onClick={onBills} className="text-emerald-300">Bills</button>.</>}</p> : (
              <ul className="mt-2 divide-y divide-slate-700/70">
                {s.due.map(b => (
                  <li key={b.id} className="py-2.5 flex items-center gap-3">
                    <CatIcon c={b.category} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-white truncate">{b.name}</p>
                      <p className={cn("text-xs", (b.daysLeft ?? 0) < 0 ? "text-rose-300" : (b.daysLeft ?? 0) <= 3 ? "text-amber-300" : "text-slate-400")}>{dueWord(b.daysLeft)} · {money(b.amount, b.currency)}</p>
                    </div>
                    <button type="button" onClick={() => onPay(b)} className="h-9 px-3.5 rounded-full bg-emerald-500 text-slate-950 text-xs font-semibold">Paid</button>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="bg-slate-800/70 border border-slate-700/60 rounded-2xl p-4 sm:p-5">
            <div className="flex items-center"><h2 className="flex-1 text-white font-semibold">Latest</h2><button type="button" onClick={() => onAll()} className="text-xs text-emerald-300">See all</button></div>
            {s.latest.length === 0 ? <p className="text-sm text-slate-400 mt-3">No costs {word}.</p> : (
              <ul className="mt-2 divide-y divide-slate-700/70">{s.latest.map(e => <EntryRow key={e.id} e={e} onOpen={onOpen} />)}</ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}


/** The category under a cost, left out when the cost's own name already says it ("Amazon Rekognition · Amazon Rekognition"). */
function catLine(e: Entry) {
  const c = e.sub?.name ?? e.category?.name ?? "";
  const t = e.title.toLowerCase();
  if (!c || t.startsWith(c.toLowerCase())) return e.sub && e.category && !t.startsWith(e.category.name.toLowerCase()) ? e.category.name : null;
  return c;
}

function EntryRow({ e, onOpen }: { e: Entry; onOpen: (e: Entry) => void }) {
  return (
    <li>
      <button type="button" onClick={() => onOpen(e)} className="w-full py-2.5 flex items-center gap-3 text-left hover:bg-slate-700/30 rounded-lg -mx-1 px-1">
        <CatIcon c={e.category} />
        <div className="flex-1 min-w-0">
          <p className="text-sm text-white truncate">{e.title}</p>
          <p className="text-xs text-slate-400 truncate">{[dayName(e.date), catLine(e), e.currency === "USD" ? `$${e.amount} @ ${e.rate}` : null, e.paidVia].filter(Boolean).join(" · ")}</p>
        </div>
        <span className="text-sm font-semibold text-white tabular-nums whitespace-nowrap">{taka(e.amountBdt)}</span>
      </button>
    </li>
  );
}

/** Every cost of the chosen month or year, with filters, a search and a CSV for Excel. */
function CostList({ period, cats, tick, cat, onCat, onOpen }: { period: Period; cats: Cat[]; tick: number; cat: string; onCat: (c: string) => void; onOpen: (e: Entry) => void }) {
  const [kind, setKind] = useState("");
  const [cur, setCur] = useState("");
  const [via, setVia] = useState("");
  const [q, setQ] = useState("");
  const [qNow, setQNow] = useState("");
  const [rows, setRows] = useState<Entry[] | null>(null);
  /** Which filter the rows on screen belong to (a new filter shows the spinner until its rows come). */
  const [rowsFor, setRowsFor] = useState("");
  const [total, setTotal] = useState(0);
  const [sumBdt, setSumBdt] = useState(0);
  /** Each day's whole total from the server (a day can go on past the costs loaded so far). */
  const [dayTotals, setDayTotals] = useState<Record<string, number>>({});
  const [more, setMore] = useState(false);
  useEffect(() => { const t = setTimeout(() => setQNow(q), 300); return () => clearTimeout(t); }, [q]);
  const query = useMemo(() => {
    const p = new URLSearchParams(periodQuery(period));
    if (cat) p.set("categoryId", cat); if (kind) p.set("kind", kind); if (cur) p.set("currency", cur); if (via) p.set("paidVia", via); if (qNow.trim()) p.set("q", qNow.trim());
    return p.toString();
  }, [period, cat, kind, cur, via, qNow]);
  useEffect(() => {
    let off = false;
    const key = `${query}#${tick}`;
    costApi<{ total: number; sumBdt: number; days?: Record<string, number>; entries: Entry[] }>(`/entries?${query}&take=100`)
      .then(d => { if (!off) { setRows(d.entries); setTotal(d.total); setSumBdt(d.sumBdt); setDayTotals(d.days ?? {}); setRowsFor(key); } })
      .catch(e => { if (!off) { setRows([]); setRowsFor(key); notify((e as Error).message, { error: true }); } });
    return () => { off = true; };
  }, [query, tick]);
  async function loadMore() {
    if (!rows) return;
    setMore(true);
    try { const d = await costApi<{ days?: Record<string, number>; entries: Entry[] }>(`/entries?${query}&take=100&skip=${rows.length}`); setRows([...rows, ...d.entries]); setDayTotals(t => ({ ...t, ...d.days })); }
    catch (e) { notify((e as Error).message, { error: true }); }
    finally { setMore(false); }
  }
  const flat = flatCats(cats, true);
  const filters = [cat, kind, cur, via, qNow].filter(Boolean).length;
  // Grouped by day, newest first.
  const days = useMemo(() => {
    const m = new Map<string, Entry[]>();
    for (const e of rows ?? []) m.set(e.date, [...(m.get(e.date) ?? []), e]);
    return [...m.entries()];
  }, [rows]);
  const sel = "h-10 rounded-full bg-slate-800 border border-slate-700 px-3 text-sm text-slate-200 max-w-full";

  return (
    <div className="mt-5">
      <div className="flex flex-wrap gap-2">
        <label className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search what for, paid to, note" className="w-full h-10 rounded-full bg-slate-800 border border-slate-700 pl-10 pr-4 text-sm text-white placeholder:text-slate-500 outline-none focus:border-emerald-500" />
        </label>
        <select value={cat} onChange={e => onCat(e.target.value)} aria-label="Category" className={sel}>
          <option value="">All categories</option>
          {flat.map(f => <option key={f.id} value={f.id}>{f.sub ? `   ${f.sub.name}` : f.label}{(f.sub ?? f.main).archived ? " (hidden)" : ""}</option>)}
          <option value="none">No category</option>
        </select>
        <select value={kind} onChange={e => setKind(e.target.value)} aria-label="Type" className={sel}>
          <option value="">Every type</option>{(["once", "bill", "usage"] as const).map(k => <option key={k} value={k}>{KIND_WORD[k]}</option>)}
        </select>
        <select value={cur} onChange={e => setCur(e.target.value)} aria-label="Currency" className={sel}><option value="">Taka and dollar</option><option value="BDT">Taka only</option><option value="USD">Dollar only</option></select>
        <select value={via} onChange={e => setVia(e.target.value)} aria-label="Paid with" className={sel}><option value="">Any payment</option>{PAID_VIA.map(p => <option key={p}>{p}</option>)}</select>
        {filters > 0 && <button type="button" onClick={() => { onCat(""); setKind(""); setCur(""); setVia(""); setQ(""); }} className="h-10 px-3 text-sm text-slate-400 hover:text-white">Clear</button>}
      </div>

      <div className="mt-4 flex items-center gap-3 bg-slate-800/70 border border-slate-700/60 rounded-2xl px-4 py-3">
        <div className="flex-1 min-w-0">
          <p className="text-xs text-slate-400">{periodWord(period)}{filters ? " · filtered" : ""}</p>
          <p className="text-lg font-bold text-white tabular-nums">{taka(sumBdt)} <span className="text-sm font-normal text-slate-400">· {total} cost{total === 1 ? "" : "s"}</span></p>
        </div>
        <button type="button" onClick={() => downloadCsv(query, `stupanel-costs-${period.kind === "month" ? period.month : period.year}.csv`).catch(e => notify((e as Error).message, { error: true }))}
          className="h-10 px-4 rounded-full bg-slate-700 hover:bg-slate-600 text-sm text-white inline-flex items-center gap-1.5"><Download className="w-4 h-4" /><span className="hidden sm:inline">Excel (CSV)</span><span className="sm:hidden">CSV</span></button>
      </div>

      {rows === null || !rowsFor.startsWith(`${query}#`) ? <div className="py-16 flex justify-center text-slate-500"><Loader2 className="w-6 h-6 animate-spin" /></div>
        : rows.length === 0 ? <p className="text-center text-sm text-slate-400 py-14">{filters ? "No cost matches these filters." : `No costs in ${periodWord(period)}.`}</p>
        : (
          <div className="mt-3 space-y-3">
            {days.map(([d, list]) => (
              <section key={d} className="bg-slate-800/50 border border-slate-700/50 rounded-2xl px-4 py-1">
                {/* The day, as in Money Manager: big date, weekday, month.year, and the day's total. */}
                <div className="flex items-center gap-2.5 pt-3 pb-2 border-b border-slate-700/60">
                  <span className="text-[26px] leading-none font-bold text-white tabular-nums">{d.slice(8, 10)}</span>
                  <span className="px-1.5 py-0.5 rounded-md bg-slate-600/70 text-[11px] font-semibold text-slate-100">{new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" })}</span>
                  <span className="text-xs text-slate-400 tabular-nums">{d.slice(5, 7)}.{d.slice(0, 4)}{dayName(d) === "Today" || dayName(d) === "Yesterday" ? ` · ${dayName(d)}` : ""}</span>
                  <span className="ml-auto text-[15px] font-semibold text-rose-300 tabular-nums">{taka(dayTotals[d] ?? list.reduce((t, e) => t + e.amountBdt, 0))}</span>
                </div>
                <ul className="divide-y divide-slate-700/60">{list.map(e => <EntryRow key={e.id} e={e} onOpen={onOpen} />)}</ul>
              </section>
            ))}
            {rows.length < total && (
              <button type="button" onClick={loadMore} disabled={more} className="w-full h-11 rounded-full bg-slate-800 text-sm text-slate-200 inline-flex items-center justify-center gap-2">{more && <Loader2 className="w-4 h-4 animate-spin" />}Show more ({total - rows.length})</button>
            )}
          </div>
        )}
    </div>
  );
}
