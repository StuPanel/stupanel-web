"use client";

/**
 * Super Admin → Coupons (v2, Faisal 3-DEC-2026).
 * Top: totals. Then filters and search. Then one row per coupon, and one row per group of many codes (opens to its codes).
 * Each coupon: what it gives, its rules in short, uses, dates, status, and actions (copy, link, who used, change, copy as new, pause, delete).
 */
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2, ChevronDown, ChevronRight, Copy, Download, Layers, Link2, Loader2, MoreHorizontal, Pause, Pencil, Play, Plus, Search, Tag, Trash2, Users, X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { askConfirm } from "@/components/feedback";
import { CouponEditor } from "./_editor";
import {
  Coupon, Form, Named, STATUS_LABEL, Status, Usage, adminApi, emptyForm, niceDay, ruleChips, shareLink, statusOf, tk, toForm,
} from "./_kit";

const focus = "outline-none focus-visible:ring-2 focus-visible:ring-indigo-400";
const STATUS_PILL: Record<Status, string> = {
  active: "bg-emerald-500/15 text-emerald-300", paused: "bg-slate-600/40 text-slate-300", scheduled: "bg-sky-500/15 text-sky-300",
  ended: "bg-slate-700/60 text-slate-400", used: "bg-amber-500/15 text-amber-300",
};
const FILTERS = [
  { key: "all", label: "All" }, { key: "active", label: "Active" }, { key: "paused", label: "Paused" },
  { key: "over", label: "Ended or used up" }, { key: "groups", label: "Groups" },
] as const;
type Filter = (typeof FILTERS)[number]["key"];

/** A coupon row, or a group of many codes shown as one. */
type Row = { kind: "one"; c: Coupon } | { kind: "group"; name: string; codes: Coupon[] };

function useCopy() {
  const [done, setDone] = useState<string | null>(null);
  const copy = (key: string, text: string) => { void navigator.clipboard?.writeText(text); setDone(key); setTimeout(() => setDone((d) => (d === key ? null : d)), 1800); };
  return { done, copy };
}

function Menu({ items }: { items: { label: string; icon: React.ComponentType<{ className?: string }>; onClick: () => void; danger?: boolean }[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button type="button" aria-label="More" aria-expanded={open} onClick={() => setOpen((v) => !v)} onBlur={() => setTimeout(() => setOpen(false), 150)}
        className={cn("w-9 h-9 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700 flex items-center justify-center cursor-pointer", focus)}>
        <MoreHorizontal className="w-4 h-4" />
      </button>
      {open && (
        <ul className="absolute right-0 z-30 mt-1 w-52 rounded-lg border border-slate-700 bg-slate-900 shadow-xl py-1">
          {items.map((i) => (
            <li key={i.label}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { setOpen(false); i.onClick(); }}
                className={cn("w-full text-left px-3 py-2 text-sm flex items-center gap-2.5 hover:bg-slate-800", i.danger ? "text-rose-300" : "text-slate-200")}>
                <i.icon className="w-4 h-4" />{i.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Who({ c, onClose }: { c: Coupon; onClose: () => void }) {
  const [rows, setRows] = useState<Usage[] | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { adminApi<Usage[]>(`/coupons/${c.id}/usages`).then(setRows).catch((e) => setErr(e.message)); }, [c.id]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="who-title">
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 bg-black/60 cursor-default" />
      <div className="relative w-full max-w-2xl max-h-[85vh] flex flex-col rounded-xl border border-slate-700 bg-slate-900">
        <div className="px-5 h-14 flex items-center justify-between border-b border-slate-800">
          <h2 id="who-title" className="text-base font-semibold text-white">Who used <span className="font-mono">{c.code}</span></h2>
          <button type="button" onClick={onClose} aria-label="Close" className={cn("w-9 h-9 rounded-lg text-slate-400 hover:bg-slate-800 flex items-center justify-center", focus)}><X className="w-4 h-4" /></button>
        </div>
        <div className="overflow-auto">
          {err ? <p className="p-5 text-sm text-rose-300">{err}</p> : !rows ? <div className="p-10 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-slate-400" /></div> : rows.length === 0 ? (
            <p className="p-10 text-center text-sm text-slate-400">No studio has used this code yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead><tr className="text-left text-slate-400">
                <th scope="col" className="font-medium px-5 py-2.5">Studio</th>
                <th scope="col" className="font-medium px-3 py-2.5 text-right">Payments</th>
                <th scope="col" className="font-medium px-3 py-2.5 text-right">Money off</th>
                <th scope="col" className="font-medium px-3 py-2.5 text-right">Paid</th>
                <th scope="col" className="font-medium px-5 py-2.5">Last used</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-800">
                {rows.map((r) => (
                  <tr key={r.companyId}>
                    <td className="px-5 py-2.5 text-white">{r.studio}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-200">{r.uses}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-200">{tk(r.discountGiven)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-200">{tk(r.paid)}</td>
                    <td className="px-5 py-2.5 text-slate-300 whitespace-nowrap">{niceDay(r.lastUsedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

export default function AdminCouponsPage() {
  const [coupons, setCoupons] = useState<Coupon[] | null>(null);
  const [plans, setPlans] = useState<Named[]>([]);
  const [studios, setStudios] = useState<Named[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState<{ msg: string; codes?: string[] } | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [editor, setEditor] = useState<{ form: Form; id: string | null } | null>(null);
  const [who, setWho] = useState<Coupon | null>(null);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const { done, copy } = useCopy();

  const load = useCallback(async () => {
    try {
      const r = await adminApi<{ coupons: Coupon[]; plans: Named[]; studios: Named[] }>("/coupons");
      setCoupons(r.coupons); setPlans(r.plans); setStudios(r.studios); setError("");
    } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);

  const totals = useMemo(() => {
    const list = coupons ?? [];
    return {
      active: list.filter((c) => statusOf(c) === "active").length,
      uses: list.reduce((n, c) => n + c.useCount, 0),
      off: list.reduce((n, c) => n + c.discountGiven, 0),
      paid: list.reduce((n, c) => n + c.revenue, 0),
    };
  }, [coupons]);

  const rows = useMemo<Row[]>(() => {
    const t = q.trim().toUpperCase();
    const match = (c: Coupon) => {
      const s = statusOf(c);
      if (filter === "active" && s !== "active" && s !== "scheduled") return false;
      if (filter === "paused" && s !== "paused") return false;
      if (filter === "over" && s !== "ended" && s !== "used") return false;
      if (filter === "groups" && !c.groupName) return false;
      return !t || c.code.includes(t) || (c.groupName ?? "").toUpperCase().includes(t) || (c.description ?? "").toUpperCase().includes(t);
    };
    const out: Row[] = [];
    const groups = new Map<string, Coupon[]>();
    for (const c of coupons ?? []) {
      if (!match(c)) continue;
      if (c.groupName) {
        if (!groups.has(c.groupName)) { groups.set(c.groupName, []); out.push({ kind: "group", name: c.groupName, codes: groups.get(c.groupName)! }); }
        groups.get(c.groupName)!.push(c);
      } else out.push({ kind: "one", c });
    }
    return out;
  }, [coupons, filter, q]);

  async function run(fn: () => Promise<unknown>, ok: string) {
    try { await fn(); setNotice({ msg: ok }); await load(); } catch (e) { setNotice(null); setError((e as Error).message); }
  }
  const pause = (c: Coupon) => run(() => adminApi(`/coupons/${c.id}`, { method: "PATCH", body: JSON.stringify({ isActive: !c.isActive }) }), c.isActive ? `${c.code} is paused.` : `${c.code} is on again.`);
  const remove = async (c: Coupon) => {
    if (c.useCount > 0) { setError(`Studios have used ${c.code}, so it stays for the records. Pause it instead.`); return; }
    if (await askConfirm({ message: `Delete ${c.code}? Studios can no longer use it.`, danger: true, confirmLabel: "Delete" })) void run(() => adminApi(`/coupons/${c.id}`, { method: "DELETE" }), `${c.code} is deleted.`);
  };
  const groupPause = (name: string, on: boolean) => run(() => adminApi(`/coupons/groups/${encodeURIComponent(name)}`, { method: "PATCH", body: JSON.stringify({ isActive: on }) }), on ? `All codes in "${name}" are on.` : `All codes in "${name}" are paused.`);
  const groupDelete = async (name: string) => {
    if (await askConfirm({ message: `Delete the unused codes in "${name}"? Codes studios already used stay, paused.`, danger: true, confirmLabel: "Delete unused" }))
      void run(() => adminApi(`/coupons/groups/${encodeURIComponent(name)}`, { method: "DELETE" }), `Unused codes in "${name}" are deleted.`);
  };
  const download = (name: string, codes: string[]) => {
    const blob = new Blob([["Code", ...codes].join("\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${name.replace(/[^\w-]+/g, "-")}-codes.csv`; a.click(); URL.revokeObjectURL(a.href);
  };

  const counts = (k: Filter) => (coupons ?? []).filter((c) => {
    const s = statusOf(c);
    return k === "all" || (k === "active" && (s === "active" || s === "scheduled")) || (k === "paused" && s === "paused") || (k === "over" && (s === "ended" || s === "used")) || (k === "groups" && !!c.groupName);
  }).length;

  function codeCells(c: Coupon) {
    const s = statusOf(c);
    return (
      <>
        <td className="px-5 py-3 align-top">
          <div className="flex items-center gap-1.5">
            <code className="font-mono text-sm font-bold text-white tracking-wide">{c.code}</code>
            <button type="button" aria-label={`Copy ${c.code}`} onClick={() => copy(c.id, c.code)} className={cn("w-7 h-7 rounded-md text-slate-400 hover:text-white hover:bg-slate-700 flex items-center justify-center", focus)}>
              {done === c.id ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>
          {c.description && <p className="text-xs text-slate-500 mt-0.5 max-w-56 truncate" title={c.description}>{c.description}</p>}
        </td>
        <td className="px-3 py-3 align-top">
          <p className="text-sm font-medium text-indigo-100">{c.offer}</p>
          <ul className="flex flex-wrap gap-1 mt-1.5">
            {ruleChips(c, plans).map((r) => <li key={r} className="text-xs px-1.5 py-0.5 rounded bg-slate-700/60 text-slate-300">{r}</li>)}
          </ul>
        </td>
        <td className="px-3 py-3 align-top text-right whitespace-nowrap">
          <p className="text-sm text-white tabular-nums">{c.useCount}{c.maxUses !== null && <span className="text-slate-500"> / {c.maxUses}</span>}</p>
          {c.revenue > 0 && <p className="text-xs text-slate-400 tabular-nums mt-0.5">{tk(c.revenue)} paid</p>}
        </td>
        <td className="px-3 py-3 align-top text-xs text-slate-400 whitespace-nowrap">
          {c.validFrom || c.validUntil ? <>{c.validFrom ? niceDay(c.validFrom) : "Now"}<br />{c.validUntil ? `to ${niceDay(c.validUntil)}` : "no end"}</> : "Any time"}
        </td>
        <td className="px-3 py-3 align-top"><span className={cn("text-xs font-medium px-2 py-1 rounded-md whitespace-nowrap", STATUS_PILL[s])}>{STATUS_LABEL[s]}</span></td>
        <td className="px-3 py-3 align-top">
          <div className="flex items-center justify-end gap-0.5">
            <button type="button" onClick={() => copy(`l-${c.id}`, shareLink(c))} title="Copy a link that fills the code in"
              className={cn("h-9 px-2.5 rounded-lg text-xs text-slate-300 hover:text-white hover:bg-slate-700 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap", focus)}>
              {done === `l-${c.id}` ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> : <Link2 className="w-3.5 h-3.5" />}{done === `l-${c.id}` ? "Copied" : "Link"}
            </button>
            <button type="button" aria-label={`Change ${c.code}`} onClick={() => setEditor({ form: toForm(c, studios), id: c.id })} className={cn("w-9 h-9 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700 flex items-center justify-center", focus)}><Pencil className="w-4 h-4" /></button>
            <Menu items={[
              { label: "Who used it", icon: Users, onClick: () => setWho(c) },
              { label: "Copy as new coupon", icon: Plus, onClick: () => setEditor({ form: toForm(c, studios, true), id: null }) },
              { label: c.isActive ? "Pause" : "Turn on", icon: c.isActive ? Pause : Play, onClick: () => void pause(c) },
              { label: "Delete", icon: Trash2, onClick: () => void remove(c), danger: true },
            ]} />
          </div>
        </td>
      </>
    );
  }

  /** Phone: one block per coupon instead of the wide table. */
  function codeBlock(c: Coupon) {
    const s = statusOf(c);
    return (
      <div className="px-4 py-3.5 space-y-2">
        <div className="flex items-center gap-2">
          <code className="font-mono text-sm font-bold text-white tracking-wide break-all">{c.code}</code>
          <span className={cn("text-xs font-medium px-2 py-0.5 rounded-md whitespace-nowrap", STATUS_PILL[s])}>{STATUS_LABEL[s]}</span>
          <span className="ml-auto text-xs text-slate-400 tabular-nums whitespace-nowrap">{c.useCount}{c.maxUses !== null ? ` / ${c.maxUses}` : ""} used</span>
        </div>
        <p className="text-sm font-medium text-indigo-100">{c.offer}</p>
        <ul className="flex flex-wrap gap-1">
          {ruleChips(c, plans).map((r) => <li key={r} className="text-xs px-1.5 py-0.5 rounded bg-slate-700/60 text-slate-300">{r}</li>)}
          {c.validUntil && <li className="text-xs px-1.5 py-0.5 rounded bg-slate-700/60 text-slate-300">Until {niceDay(c.validUntil)}</li>}
        </ul>
        <div className="flex items-center gap-1 -ml-2">
          <button type="button" onClick={() => copy(c.id, c.code)} className={cn("h-10 px-2.5 rounded-lg text-xs text-slate-300 hover:bg-slate-700 inline-flex items-center gap-1.5", focus)}>
            {done === c.id ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}Code
          </button>
          <button type="button" onClick={() => copy(`l-${c.id}`, shareLink(c))} className={cn("h-10 px-2.5 rounded-lg text-xs text-slate-300 hover:bg-slate-700 inline-flex items-center gap-1.5", focus)}>
            {done === `l-${c.id}` ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <Link2 className="w-4 h-4" />}Link
          </button>
          <button type="button" onClick={() => setEditor({ form: toForm(c, studios), id: c.id })} className={cn("h-10 px-2.5 rounded-lg text-xs text-slate-300 hover:bg-slate-700 inline-flex items-center gap-1.5", focus)}><Pencil className="w-4 h-4" />Change</button>
          <span className="ml-auto"><Menu items={[
            { label: "Who used it", icon: Users, onClick: () => setWho(c) },
            { label: "Copy as new coupon", icon: Plus, onClick: () => setEditor({ form: toForm(c, studios, true), id: null }) },
            { label: c.isActive ? "Pause" : "Turn on", icon: c.isActive ? Pause : Play, onClick: () => void pause(c) },
            { label: "Delete", icon: Trash2, onClick: () => void remove(c), danger: true },
          ]} /></span>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 md:p-8 space-y-5 w-full max-w-[1400px] min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">Coupons</h1>
          <p className="text-sm text-slate-400 mt-0.5">Codes studios type when they pay for a plan or Face Search credits.</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => setEditor({ form: { ...emptyForm, bulk: true, prefix: "", maxUses: "1" }, id: null })}
            className={cn("h-10 px-3.5 rounded-lg border border-slate-600 text-sm text-slate-200 hover:bg-slate-800 inline-flex items-center gap-2 cursor-pointer", focus)}>
            <Layers className="w-4 h-4" />Many codes
          </button>
          <button type="button" onClick={() => setEditor({ form: emptyForm, id: null })}
            className={cn("h-10 px-4 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer", focus)}>
            <Plus className="w-4 h-4" />New coupon
          </button>
        </div>
      </div>

      <dl className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: "Active codes", value: String(totals.active) },
          { label: "Times used", value: String(totals.uses) },
          { label: "Money off given", value: tk(totals.off) },
          { label: "Paid with a coupon", value: tk(totals.paid) },
        ].map((x) => (
          <div key={x.label} className="bg-slate-800 border border-slate-700 rounded-xl px-4 py-3.5">
            <dt className="text-xs text-slate-400">{x.label}</dt>
            <dd className="text-2xl font-bold text-white tabular-nums mt-0.5">{coupons ? x.value : "–"}</dd>
          </div>
        ))}
      </dl>

      {error && (
        <div role="alert" className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-4 py-3 flex items-start gap-3 text-sm text-rose-100">
          <p className="flex-1">{error}</p>
          <button type="button" aria-label="Close" onClick={() => setError("")} className={cn("text-rose-300 hover:text-white", focus)}><X className="w-4 h-4" /></button>
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-950/30 px-4 py-3 text-sm text-emerald-100 flex items-start gap-3">
          <CheckCircle2 className="w-4 h-4 text-emerald-300 mt-0.5 flex-shrink-0" />
          <div className="flex-1 min-w-0">
            <p>{notice.msg}</p>
            {notice.codes && (
              <button type="button" onClick={() => download(notice.msg.match(/"(.+)"/)?.[1] ?? "codes", notice.codes!)} className={cn("mt-1.5 text-emerald-200 underline underline-offset-2 inline-flex items-center gap-1", focus)}>
                <Download className="w-3.5 h-3.5" />Download the codes (CSV)
              </button>
            )}
          </div>
          <button type="button" aria-label="Close" onClick={() => setNotice(null)} className={cn("text-emerald-300 hover:text-white", focus)}><X className="w-4 h-4" /></button>
        </div>
      )}

      <section className="bg-slate-800 border border-slate-700 rounded-xl">
        <div className="p-4 flex flex-wrap items-center gap-3 border-b border-slate-700/70">
          <div className="flex gap-1.5 overflow-x-auto" role="group" aria-label="Show coupons">
            {FILTERS.map((x) => (
              <button key={x.key} type="button" aria-pressed={filter === x.key} onClick={() => setFilter(x.key)}
                className={cn("h-9 px-3 rounded-lg text-sm font-medium whitespace-nowrap cursor-pointer", focus, filter === x.key ? "bg-indigo-500 text-white" : "bg-slate-700/60 text-slate-300 hover:bg-slate-700")}>
                {x.label} <span className={cn("tabular-nums", filter === x.key ? "text-indigo-100" : "text-slate-400")}>{coupons ? counts(x.key) : ""}</span>
              </button>
            ))}
          </div>
          <div className="relative ml-auto w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search code, group or note" aria-label="Search coupons"
              className="w-full h-9 rounded-lg bg-slate-900 border border-slate-700 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 outline-none focus:border-indigo-500" />
          </div>
        </div>

        {!coupons ? (
          <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-indigo-400" /></div>
        ) : coupons.length === 0 ? (
          <div className="py-14 px-6 text-center">
            <Tag className="w-9 h-9 text-slate-600 mx-auto" />
            <p className="text-white font-medium mt-3">No coupons yet</p>
            <p className="text-sm text-slate-400 mt-1">Make a code for an offer, a studio or an event.</p>
            <button type="button" onClick={() => setEditor({ form: emptyForm, id: null })} className={cn("mt-4 h-10 px-4 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white text-sm font-semibold inline-flex items-center gap-2", focus)}><Plus className="w-4 h-4" />New coupon</button>
          </div>
        ) : rows.length === 0 ? (
          <p className="py-12 text-center text-sm text-slate-400">No coupon matches this.</p>
        ) : (
          <>
          <ul className="md:hidden divide-y divide-slate-700/60">
            {rows.map((r) => r.kind === "one" ? <li key={r.c.id}>{codeBlock(r.c)}</li> : (
              <li key={`g-${r.name}`}>
                <button type="button" aria-expanded={openGroup === r.name} onClick={() => setOpenGroup((g) => (g === r.name ? null : r.name))} className={cn("w-full px-4 py-3.5 flex items-center gap-2.5 text-left bg-slate-900/40", focus)}>
                  <Layers className="w-4 h-4 text-indigo-300 flex-shrink-0" />
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-semibold text-white">{r.name}</span>
                    <span className="block text-xs text-slate-400">{r.codes.length} codes, {r.codes.filter((c) => c.useCount > 0).length} used · {r.codes[0].offer}</span>
                  </span>
                  {openGroup === r.name ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}
                </button>
                {openGroup === r.name && (
                  <div className="bg-slate-900/20 divide-y divide-slate-700/60">
                    <div className="px-4 py-2 flex gap-2">
                      <button type="button" onClick={() => download(r.name, r.codes.map((c) => c.code))} className={cn("h-10 px-3 rounded-lg text-xs text-slate-200 border border-slate-600 inline-flex items-center gap-1.5", focus)}><Download className="w-4 h-4" />Download codes</button>
                      <button type="button" onClick={() => void groupPause(r.name, !r.codes.some((c) => c.isActive))} className={cn("h-10 px-3 rounded-lg text-xs text-slate-200 border border-slate-600 inline-flex items-center gap-1.5", focus)}>{r.codes.some((c) => c.isActive) ? <><Pause className="w-4 h-4" />Pause all</> : <><Play className="w-4 h-4" />Turn all on</>}</button>
                    </div>
                    {r.codes.map((c) => <div key={c.id}>{codeBlock(c)}</div>)}
                  </div>
                )}
              </li>
            ))}
          </ul>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm min-w-[920px]">
              <thead>
                <tr className="text-left text-slate-400">
                  <th scope="col" className="font-medium px-5 py-2.5">Code</th>
                  <th scope="col" className="font-medium px-3 py-2.5">Gives</th>
                  <th scope="col" className="font-medium px-3 py-2.5 text-right">Used</th>
                  <th scope="col" className="font-medium px-3 py-2.5">Dates</th>
                  <th scope="col" className="font-medium px-3 py-2.5">Status</th>
                  <th scope="col" className="px-3 py-2.5"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700/60">
                {rows.map((r) => r.kind === "one" ? (
                  <tr key={r.c.id} className="hover:bg-slate-700/20">{codeCells(r.c)}</tr>
                ) : (
                  <Fragment key={`g-${r.name}`}>
                    <tr className="bg-slate-900/40">
                      <td colSpan={2} className="px-5 py-3">
                        <button type="button" aria-expanded={openGroup === r.name} onClick={() => setOpenGroup((g) => (g === r.name ? null : r.name))} className={cn("flex items-center gap-2.5 text-left rounded", focus)}>
                          {openGroup === r.name ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}
                          <Layers className="w-4 h-4 text-indigo-300" />
                          <span>
                            <span className="block text-sm font-semibold text-white">{r.name}</span>
                            <span className="block text-xs text-slate-400">{r.codes.length} codes · {r.codes[0].offer}</span>
                          </span>
                        </button>
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <p className="text-sm text-white tabular-nums">{r.codes.filter((c) => c.useCount > 0).length}<span className="text-slate-500"> / {r.codes.length}</span></p>
                        <p className="text-xs text-slate-400">codes used</p>
                      </td>
                      <td className="px-3 py-3 text-xs text-slate-400 whitespace-nowrap">{r.codes[0].validUntil ? `to ${niceDay(r.codes[0].validUntil)}` : "Any time"}</td>
                      <td className="px-3 py-3"><span className={cn("text-xs font-medium px-2 py-1 rounded-md", STATUS_PILL[r.codes.some((c) => c.isActive) ? "active" : "paused"])}>{r.codes.some((c) => c.isActive) ? "Active" : "Paused"}</span></td>
                      <td className="px-3 py-3">
                        <div className="flex items-center justify-end gap-0.5">
                          <button type="button" onClick={() => download(r.name, r.codes.map((c) => c.code))} className={cn("h-9 px-2.5 rounded-lg text-xs text-slate-300 hover:text-white hover:bg-slate-700 inline-flex items-center gap-1.5 cursor-pointer", focus)}><Download className="w-3.5 h-3.5" />CSV</button>
                          <Menu items={[
                            { label: r.codes.some((c) => c.isActive) ? "Pause all codes" : "Turn all codes on", icon: r.codes.some((c) => c.isActive) ? Pause : Play, onClick: () => void groupPause(r.name, !r.codes.some((c) => c.isActive)) },
                            { label: "Delete unused codes", icon: Trash2, onClick: () => void groupDelete(r.name), danger: true },
                          ]} />
                        </div>
                      </td>
                    </tr>
                    {openGroup === r.name && r.codes.map((c) => <tr key={c.id} className="bg-slate-900/20">{codeCells(c)}</tr>)}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </section>

      {editor && (
        <CouponEditor key={editor.id ?? "new"} start={editor.form} editId={editor.id} plans={plans} onClose={() => setEditor(null)}
          onSaved={(msg, codes) => { setEditor(null); setNotice({ msg, codes }); void load(); }} />
      )}
      {who && <Who c={who} onClose={() => setWho(null)} />}
    </div>
  );
}
