"use client";

/**
 * Super Admin → Storage: studios that bought StuPanel Storage (Faisal 2-DEC-2026).
 * Add storage after a studio pays (size, months, amount): time starts today or is added on top.
 * Shows used space, the last paid day, days left, what each studio paid, and every purchase.
 * After the last paid day the server deletes the studio's StuPanel Storage files by itself.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, CalendarClock, ChevronDown, HardDrive, Loader2, Plus, Search, Trash2, X } from "lucide-react";
import { API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";

const authH = () => ({ Authorization: `Bearer ${sessionStorage.getItem("admin_token") ?? ""}`, "Content-Type": "application/json" });
const size = (b: number) => (b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(1)} GB` : `${Math.round(b / 1024 ** 2)} MB`);
const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const tk = (n: number) => `৳${Math.round(n).toLocaleString("en-US")}`;
const SIZES = [10, 25, 50, 100, 200, 500, 1000];
const MONTHS = [1, 2, 3, 6, 12];
const DAY = 864e5, DHAKA = 6 * 36e5;

type Purchase = { id: string; sizeGb: number; months: number; amount: number; lastDay: string; note: string | null; addedBy: string | null; createdAt: string };
type Row = { id: string; name: string; active: boolean; limitBytes: number; usedBytes: number; lastDay: string | null; daysLeft: number | null; endsAt: string | null; totalPaid: number; totalMonths: number; purchases: Purchase[] };

/** Same rule as the server: 30 days a month, from today or on top of time still running (Dhaka days). */
function previewLastDay(endsAt: string | null, active: boolean, months: number) {
  const now = Date.now();
  const today = Math.floor((now + DHAKA) / DAY) * DAY - DHAKA;
  const start = active && endsAt && new Date(endsAt).getTime() > now ? new Date(endsAt).getTime() : today;
  return new Date(start + months * 30 * DAY - 1 + DHAKA).toISOString().slice(0, 10);
}

export function StoragePlans({ openFor }: { openFor?: string | null }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState<{ id: string; name: string } | null>(null);
  const [picking, setPicking] = useState(false);
  const [ending, setEnding] = useState<Row | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await fetch(`${API}/admin/storage-plans`, { headers: authH() });
    if (!r.ok) { setError("Could not load storage. You may not have permission."); setRows([]); return; }
    setRows(await r.json());
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  // Opened from the Studios list (?studio=id): straight to adding storage for that studio.
  useEffect(() => {
    if (!openFor) return;
    fetch(`${API}/admin/studios/${openFor}`, { headers: authH() }).then(r => (r.ok ? r.json() : null))
      .then(d => { const s = d?.studio ?? d; if (s?.id) setAdding({ id: s.id, name: s.name }); }).catch(() => {});
  }, [openFor]);

  const active = rows?.filter(r => r.active) ?? [];
  const soon = active.filter(r => r.daysLeft !== null && r.daysLeft <= 7);
  const paid = rows?.reduce((n, r) => n + r.totalPaid, 0) ?? 0;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">StuPanel Storage — paid studios</h2>
          <p className="text-sm text-slate-400 mt-0.5">Add storage after a studio pays. After its last paid day the files are deleted by themselves (the owner is emailed 7, 3 and 1 day before).</p>
        </div>
        <button onClick={() => setPicking(true)} className="h-10 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold inline-flex items-center gap-2"><Plus className="w-4 h-4" />Add storage</button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          ["Studios with storage", String(active.length)],
          ["Ending within 7 days", String(soon.length)],
          ["Space sold now", size(active.reduce((n, r) => n + r.limitBytes, 0))],
          ["Paid for storage, all time", tk(paid)],
        ].map(([k, v]) => (
          <div key={k} className="bg-slate-800 border border-slate-700 rounded-xl p-4">
            <p className="text-xs text-slate-400">{k}</p>
            <p className="text-xl font-bold text-white mt-1 tabular-nums">{v}</p>
          </div>
        ))}
      </div>

      {error && <p className="text-sm text-red-400">{error}</p>}
      <div className="bg-slate-800 border border-slate-700 rounded-xl overflow-hidden divide-y divide-slate-700/60">
        {!rows ? <div className="flex justify-center py-10"><Loader2 className="w-5 h-5 animate-spin text-indigo-400" /></div>
          : rows.length === 0 ? <p className="px-5 py-8 text-sm text-slate-400 text-center">No studio has StuPanel Storage yet.</p>
          : rows.map(r => {
            const pct = r.limitBytes ? Math.min(100, Math.round((r.usedBytes / r.limitBytes) * 100)) : 0;
            const warn = r.active && r.daysLeft !== null && r.daysLeft <= 7;
            return (
              <div key={r.id}>
                <div className="px-4 py-3.5 flex flex-wrap items-center gap-x-5 gap-y-2">
                  <button onClick={() => setOpen(open === r.id ? null : r.id)} className="min-w-[180px] flex-1 text-left flex items-center gap-2">
                    <ChevronDown className={cn("w-4 h-4 text-slate-500 transition-transform", open === r.id && "rotate-180")} />
                    <span className="font-semibold text-white">{r.name}</span>
                    {!r.active && <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-700 text-slate-400">Ended</span>}
                  </button>
                  <div className="w-[190px]">
                    <div className="flex justify-between text-xs text-slate-400"><span>{size(r.usedBytes)}</span><span>{r.active ? size(r.limitBytes) : "—"}</span></div>
                    <div className="mt-1 h-1.5 rounded-full bg-slate-700 overflow-hidden"><div className={cn("h-full rounded-full", pct > 90 ? "bg-red-500" : pct > 70 ? "bg-amber-500" : "bg-indigo-500")} style={{ width: `${pct}%` }} /></div>
                  </div>
                  <div className={cn("w-[170px] text-sm flex items-center gap-1.5", warn ? "text-amber-400 font-semibold" : "text-slate-300")}>
                    {warn && <AlertTriangle className="w-3.5 h-3.5" />}
                    {r.lastDay ? <>{day(r.lastDay)}{r.active && r.daysLeft !== null && <span className="text-xs opacity-80">· {r.daysLeft <= 1 ? "last day" : `${r.daysLeft}d left`}</span>}</> : <span className="text-slate-500">No end date</span>}
                  </div>
                  <div className="w-[110px] text-sm text-slate-300 tabular-nums">{tk(r.totalPaid)}<span className="text-xs text-slate-500"> · {r.totalMonths} mo</span></div>
                  <div className="flex gap-2 ml-auto">
                    <button onClick={() => setAdding({ id: r.id, name: r.name })} className="h-8 px-3 rounded-lg bg-indigo-500/15 text-indigo-300 border border-indigo-600/30 hover:bg-indigo-500/25 text-xs font-semibold">{r.active ? "Add time / space" : "Start again"}</button>
                    {r.active && <button onClick={() => setEnding(r)} className="h-8 px-3 rounded-lg text-red-300 border border-red-800/60 hover:bg-red-900/30 text-xs font-semibold">End now</button>}
                  </div>
                </div>
                {open === r.id && (
                  <div className="px-4 pb-4">
                    {r.purchases.length === 0 ? <p className="text-xs text-slate-500 pl-6">Turned on by hand before purchases were recorded — no end date until storage is added here.</p> : (
                      <table className="w-full text-xs ml-6 max-w-[760px]">
                        <thead><tr className="text-slate-500 text-left"><th className="py-1.5 font-medium">Added</th><th className="font-medium">Size</th><th className="font-medium">Months</th><th className="font-medium">Paid</th><th className="font-medium">Covers until</th><th className="font-medium">By · note</th></tr></thead>
                        <tbody className="text-slate-300">
                          {r.purchases.map(p => (
                            <tr key={p.id} className="border-t border-slate-700/50">
                              <td className="py-1.5">{day(p.createdAt.slice(0, 10))}</td><td>{p.sizeGb} GB</td><td>{p.months}</td><td>{tk(p.amount)}</td><td>{day(p.lastDay)}</td>
                              <td className="text-slate-400">{[p.addedBy, p.note].filter(Boolean).join(" · ") || "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}
              </div>
            );
          })}
      </div>

      {picking && <PickStudio onClose={() => setPicking(false)} onPick={s => { setPicking(false); setAdding(s); }} />}
      {adding && <AddStorage studio={adding} row={rows?.find(r => r.id === adding.id) ?? null} onClose={() => setAdding(null)} onDone={() => { setAdding(null); load(); }} />}
      {ending && <EndStorage row={ending} onClose={() => setEnding(null)} onDone={() => { setEnding(null); load(); }} />}
    </section>
  );
}

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative w-full max-w-[480px] bg-slate-900 border border-slate-700 rounded-2xl p-5 space-y-4 max-h-[90dvh] overflow-y-auto">
        <div className="flex items-center justify-between"><h3 className="text-base font-bold text-white">{title}</h3><button onClick={onClose} aria-label="Close" className="w-8 h-8 rounded-lg hover:bg-slate-800 flex items-center justify-center text-slate-400"><X className="w-4 h-4" /></button></div>
        {children}
      </div>
    </div>
  );
}

function PickStudio({ onClose, onPick }: { onClose: () => void; onPick: (s: { id: string; name: string }) => void }) {
  const [q, setQ] = useState("");
  const [list, setList] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    const t = setTimeout(() => {
      fetch(`${API}/admin/studios?search=${encodeURIComponent(q)}&limit=12`, { headers: authH() }).then(r => (r.ok ? r.json() : null))
        .then(d => setList((d?.items ?? []).map((s: { id: string; name: string }) => ({ id: s.id, name: s.name })))).catch(() => {});
    }, 250);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <Dialog title="Add storage — which studio?" onClose={onClose}>
      <label className="relative block">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
        <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Search a studio" className="w-full h-10 pl-9 pr-3 rounded-lg bg-slate-800 border border-slate-700 text-white text-sm outline-none focus:border-indigo-500" />
      </label>
      <div className="space-y-1">
        {list.map(s => <button key={s.id} onClick={() => onPick(s)} className="w-full text-left px-3 py-2.5 rounded-lg hover:bg-slate-800 text-sm text-white">{s.name}</button>)}
        {!list.length && <p className="text-xs text-slate-500 px-1">No studio found.</p>}
      </div>
    </Dialog>
  );
}

function AddStorage({ studio, row, onClose, onDone }: { studio: { id: string; name: string }; row: Row | null; onClose: () => void; onDone: () => void }) {
  const [gb, setGb] = useState(row?.active ? Math.round(row.limitBytes / 1024 ** 3) || 50 : 50);
  const [months, setMonths] = useState(1);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const last = useMemo(() => previewLastDay(row?.endsAt ?? null, !!row?.active, months), [row, months]);
  const tooSmall = !!row && row.usedBytes > gb * 1024 ** 3;

  async function save() {
    const amt = Number(amount);
    if (!(amt >= 0) || amount.trim() === "") { setErr("Enter the amount the studio paid (0 if free)."); return; }
    setBusy(true); setErr("");
    const r = await fetch(`${API}/admin/studios/${studio.id}/storage`, { method: "POST", headers: authH(), body: JSON.stringify({ sizeGb: gb, months, amount: amt, note: note.trim() || undefined }) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) { setErr(Array.isArray(d.message) ? d.message[0] : d.message || "Could not add storage"); return; }
    onDone();
  }

  return (
    <Dialog title={`Add storage — ${studio.name}`} onClose={onClose}>
      {row?.active && row.lastDay && <p className="text-xs text-slate-400">Now: {size(row.limitBytes)} until {day(row.lastDay)}. Months you add go on top; the size below replaces the current size.</p>}
      <div>
        <p className="text-xs font-semibold text-slate-400 mb-1.5">Size</p>
        <div className="flex flex-wrap gap-1.5">
          {SIZES.map(s => <button key={s} onClick={() => setGb(s)} className={cn("h-9 px-3 rounded-lg text-sm font-semibold border", gb === s ? "bg-indigo-600 border-indigo-500 text-white" : "border-slate-700 text-slate-300 hover:bg-slate-800")}>{s >= 1000 ? "1 TB" : `${s} GB`}</button>)}
          <input type="number" min={1} max={10000} value={gb} onChange={e => setGb(Math.max(1, Math.min(10000, Number(e.target.value) || 1)))} aria-label="Size in GB" className="h-9 w-24 px-2 rounded-lg bg-slate-800 border border-slate-700 text-white text-sm" />
        </div>
        {tooSmall && <p className="text-xs text-red-400 mt-1.5">This studio already uses {size(row!.usedBytes)} — pick a bigger size.</p>}
      </div>
      <div>
        <p className="text-xs font-semibold text-slate-400 mb-1.5">How long (a month = 30 days)</p>
        <div className="flex flex-wrap gap-1.5">
          {MONTHS.map(m => <button key={m} onClick={() => setMonths(m)} className={cn("h-9 px-3 rounded-lg text-sm font-semibold border", months === m ? "bg-indigo-600 border-indigo-500 text-white" : "border-slate-700 text-slate-300 hover:bg-slate-800")}>{m} month{m > 1 ? "s" : ""}</button>)}
        </div>
      </div>
      <label className="block">
        <span className="text-xs font-semibold text-slate-400">Amount the studio paid (৳)</span>
        <input type="number" min={0} value={amount} onChange={e => setAmount(e.target.value)} placeholder="e.g. 1500" className="mt-1.5 w-full h-10 px-3 rounded-lg bg-slate-800 border border-slate-700 text-white text-sm outline-none focus:border-indigo-500" />
      </label>
      <label className="block">
        <span className="text-xs font-semibold text-slate-400">Note (optional)</span>
        <input value={note} onChange={e => setNote(e.target.value)} maxLength={500} placeholder="e.g. bKash TrxID" className="mt-1.5 w-full h-10 px-3 rounded-lg bg-slate-800 border border-slate-700 text-white text-sm outline-none focus:border-indigo-500" />
      </label>
      <div className="rounded-xl bg-slate-800/70 border border-slate-700 p-3 text-sm text-slate-200 flex gap-2">
        <CalendarClock className="w-4 h-4 text-indigo-300 flex-shrink-0 mt-0.5" />
        <span><b>{gb >= 1000 ? `${gb / 1000} TB` : `${gb} GB`}</b> until the end of <b>{day(last)}</b>. The day after, the studio&apos;s StuPanel Storage files are deleted unless more time is added.</span>
      </div>
      {err && <p className="text-sm text-red-400">{err}</p>}
      <div className="flex justify-end gap-2">
        <button onClick={onClose} className="h-10 px-4 rounded-lg text-sm text-slate-300 hover:bg-slate-800">Cancel</button>
        <button onClick={save} disabled={busy || tooSmall} className="h-10 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2">
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <HardDrive className="w-4 h-4" />}Add storage
        </button>
      </div>
    </Dialog>
  );
}

function EndStorage({ row, onClose, onDone }: { row: Row; onClose: () => void; onDone: () => void }) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function end() {
    setBusy(true); setErr("");
    const r = await fetch(`${API}/admin/studios/${row.id}/storage/end`, { method: "POST", headers: authH(), body: JSON.stringify({ confirm: "DELETE" }) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) { setErr(d.message || "Could not end it"); return; }
    onDone();
  }
  return (
    <Dialog title={`End storage now — ${row.name}`} onClose={onClose}>
      <p className="text-sm text-slate-300 leading-relaxed">Uploads stop and <b className="text-red-300">all {size(row.usedBytes)} of this studio&apos;s StuPanel Storage files are deleted now</b>. Clients will not be able to download them. This cannot be undone. Google Drive files are not touched.</p>
      <label className="block">
        <span className="text-xs font-semibold text-slate-400">Type DELETE to confirm</span>
        <input value={typed} onChange={e => setTyped(e.target.value)} className="mt-1.5 w-full h-10 px-3 rounded-lg bg-slate-800 border border-slate-700 text-white text-sm outline-none focus:border-red-500" />
      </label>
      {err && <p className="text-sm text-red-400">{err}</p>}
      <div className="flex justify-end gap-2">
        <button onClick={onClose} className="h-10 px-4 rounded-lg text-sm text-slate-300 hover:bg-slate-800">Cancel</button>
        <button onClick={end} disabled={busy || typed !== "DELETE"} className="h-10 px-4 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white text-sm font-semibold inline-flex items-center gap-2">
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}End and delete files
        </button>
      </div>
    </Dialog>
  );
}
