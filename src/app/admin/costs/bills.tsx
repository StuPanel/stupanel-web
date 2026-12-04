"use client";

/** Bills that come back (monthly, every 3 months, yearly): add, change, stop, and "Paid" which writes the cost. */
import { useEffect, useState } from "react";
import { Loader2, Pause, Pencil, Play, Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { askConfirm, notify } from "@/components/feedback";
import { CatIcon, EVERY_WORD, PAID_VIA, Sheet, costApi, dayName, dueWord, field, flatCats, label, money, taka, todayBD, type Bill, type Cat } from "./kit";

export function BillsTab({ cats, tick, usdRate, onChanged, onPay }: { cats: Cat[]; tick: number; usdRate: number; onChanged: () => void; onPay: (b: Bill) => void }) {
  const [bills, setBills] = useState<Bill[] | null>(null);
  const [editing, setEditing] = useState<Bill | "new" | null>(null);
  useEffect(() => {
    let off = false;
    costApi<{ bills: Bill[] }>("/bills").then(d => { if (!off) setBills(d.bills); }).catch(e => { if (!off) { setBills([]); notify((e as Error).message, { error: true }); } });
    return () => { off = true; };
  }, [tick]);

  async function toggle(b: Bill) {
    try { const d = await costApi<{ bills: Bill[] }>(`/bills/${b.id}`, { method: "PATCH", body: { ended: !b.ended } }); setBills(d.bills); onChanged(); notify(b.ended ? "Bill started again" : "Bill stopped. Its old costs stay."); }
    catch (e) { notify((e as Error).message, { error: true }); }
  }
  async function remove(b: Bill) {
    if (!(await askConfirm({ title: `Remove ${b.name}?`, message: "It leaves this list. Costs already paid for it stay in the totals.", confirmLabel: "Remove", danger: true }))) return;
    try { const d = await costApi<{ bills: Bill[] }>(`/bills/${b.id}`, { method: "DELETE" }); setBills(d.bills); onChanged(); }
    catch (e) { notify((e as Error).message, { error: true }); }
  }

  const live = bills?.filter(b => !b.ended) ?? [];
  const stopped = bills?.filter(b => b.ended) ?? [];
  const monthly = live.reduce((t, b) => t + b.monthlyBdt, 0);

  return (
    <div className="mt-5">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 bg-slate-800/70 border border-slate-700/60 rounded-2xl px-4 py-3">
        <div className="flex-1">
          <p className="text-xs text-slate-400">Fixed bills</p>
          <p className="text-lg font-bold text-white tabular-nums">{taka(monthly)} a month <span className="text-sm font-normal text-slate-400">· {taka(monthly * 12)} a year · dollar bills at ৳{usdRate}</span></p>
        </div>
        <button type="button" onClick={() => setEditing("new")} className="h-10 px-4 rounded-full bg-emerald-500 text-slate-950 text-sm font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto"><Plus className="w-4 h-4" />Add a bill</button>
      </div>

      {bills === null ? <div className="py-16 flex justify-center text-slate-500"><Loader2 className="w-6 h-6 animate-spin" /></div>
        : bills.length === 0 ? (
          <div className="text-center py-14">
            <p className="text-white font-medium">No bills yet</p>
            <p className="text-sm text-slate-400 mt-1 max-w-sm mx-auto">Add what StuPanel pays again and again: Railway, Vercel, Supabase, the domain, Claude… They show here before they are due, and one tap writes the cost.</p>
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            <ul className="bg-slate-800/50 border border-slate-700/50 rounded-2xl divide-y divide-slate-700/60">
              {live.map(b => <BillRow key={b.id} b={b} onPay={() => onPay(b)} onEdit={() => setEditing(b)} onToggle={() => toggle(b)} onRemove={() => remove(b)} />)}
            </ul>
            {stopped.length > 0 && (
              <>
                <p className="text-xs text-slate-500 px-1 pt-2">Stopped</p>
                <ul className="bg-slate-800/30 border border-slate-700/40 rounded-2xl divide-y divide-slate-700/50 opacity-80">
                  {stopped.map(b => <BillRow key={b.id} b={b} onEdit={() => setEditing(b)} onToggle={() => toggle(b)} onRemove={() => remove(b)} />)}
                </ul>
              </>
            )}
          </div>
        )}

      {editing && <BillSheet key={editing === "new" ? "new" : editing.id} bill={editing} cats={cats} onClose={() => setEditing(null)} onSaved={d => { setBills(d); onChanged(); }} />}
    </div>
  );
}

function BillRow({ b, onPay, onEdit, onToggle, onRemove }: { b: Bill; onPay?: () => void; onEdit: () => void; onToggle: () => void; onRemove: () => void }) {
  const late = (b.daysLeft ?? 1) < 0, soon = (b.daysLeft ?? 99) <= 3;
  return (
    <li className="p-3 sm:p-4 flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-2.5">
      <CatIcon c={b.category} size={40} />
      <div className="flex-1 min-w-0">
        <p className="text-[15px] text-white font-medium truncate">{b.name}{b.vendor && <span className="text-slate-500 font-normal"> · {b.vendor}</span>}</p>
        <p className="text-xs text-slate-400 truncate">
          {money(b.amount, b.currency)} · {EVERY_WORD[b.every]}{b.currency === "USD" || b.every !== "month" ? ` · ≈ ${taka(b.monthlyBdt)}/month` : ""}
          {b.sub ? ` · ${b.sub.name}` : b.category ? ` · ${b.category.name}` : ""}
        </p>
        {!b.ended && <p className={cn("text-xs mt-0.5", late ? "text-rose-300" : soon ? "text-amber-300" : "text-slate-500")}>{dueWord(b.daysLeft)} · {dayName(b.nextDue)}</p>}
      </div>
      {/* On a phone the buttons go on their own line, so the name has the whole width. */}
      <div className="flex items-center gap-1.5 w-full sm:w-auto pl-[52px] sm:pl-0 sm:ml-auto">
        {onPay && <button type="button" onClick={onPay} className="h-9 px-4 rounded-full bg-emerald-500 text-slate-950 text-xs font-semibold">Paid</button>}
        <button type="button" onClick={onEdit} aria-label={`Change ${b.name}`} className="ml-auto sm:ml-0 w-9 h-9 rounded-full bg-slate-700/70 hover:bg-slate-600 text-slate-200 flex items-center justify-center"><Pencil className="w-4 h-4" /></button>
        <button type="button" onClick={onToggle} aria-label={b.ended ? `Start ${b.name} again` : `Stop ${b.name}`} title={b.ended ? "Start again" : "Stop (cancelled the service)"} className="w-9 h-9 rounded-full bg-slate-700/70 hover:bg-slate-600 text-slate-200 flex items-center justify-center">{b.ended ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}</button>
        <button type="button" onClick={onRemove} aria-label={`Remove ${b.name}`} className="w-9 h-9 rounded-full bg-slate-700/70 hover:bg-rose-500/30 text-slate-300 flex items-center justify-center"><Trash2 className="w-4 h-4" /></button>
      </div>
    </li>
  );
}

function BillSheet({ bill, cats, onClose, onSaved }: { bill: Bill | "new" | null; cats: Cat[]; onClose: () => void; onSaved: (b: Bill[]) => void }) {
  const b = bill === "new" ? null : bill;
  // Mounted fresh each time it opens, so it starts from the bill being changed (or a new one).
  const [f, setF] = useState(() => b
    ? { name: b.name, vendor: b.vendor ?? "", categoryId: b.categoryId ?? "", amount: String(b.amount), currency: b.currency, every: b.every, nextDue: b.nextDue, paidVia: b.paidVia ?? "", note: b.note ?? "" }
    : { name: "", vendor: "", categoryId: "", amount: "", currency: "USD" as "BDT" | "USD", every: "month" as Bill["every"], nextDue: todayBD(), paidVia: "Card", note: "" });
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF(x => ({ ...x, [k]: v }));
  const ok = f.name.trim() && Number(f.amount) > 0 && f.nextDue;
  async function save() {
    if (!ok || busy) return;
    setBusy(true);
    const body = { ...f, name: f.name.trim(), amount: Math.round(Number(f.amount) * 100) / 100, categoryId: f.categoryId || null };
    try {
      const d = await costApi<{ bills: Bill[] }>(b ? `/bills/${b.id}` : "/bills", { method: b ? "PATCH" : "POST", body });
      onSaved(d.bills); onClose(); notify(b ? "Bill changed" : "Bill added");
    } catch (e) { notify((e as Error).message, { error: true }); }
    finally { setBusy(false); }
  }
  return (
    <Sheet open title={b ? "Change bill" : "Add a bill"} onClose={onClose}
      footer={<button type="button" onClick={save} disabled={!ok || busy} className="w-full h-12 rounded-full bg-emerald-500 text-slate-950 font-bold disabled:opacity-40 inline-flex items-center justify-center gap-2">{busy && <Loader2 className="w-4 h-4 animate-spin" />}{b ? "Save changes" : "Add bill"}</button>}>
      <div className="space-y-3.5">
        <label className="block"><span className={label}>Name</span><input value={f.name} onChange={e => set("name", e.target.value)} maxLength={120} placeholder="e.g. Railway (API server)" className={field} autoFocus /></label>
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <label className="block"><span className={label}>Amount</span><input value={f.amount} inputMode="decimal" onChange={e => set("amount", e.target.value.replace(/[^\d.]/g, ""))} placeholder="0" className={field} /></label>
          <label className="block"><span className={label}>Currency</span>
            <select value={f.currency} onChange={e => set("currency", e.target.value as "BDT" | "USD")} className={cn(field, "w-28")}><option value="USD">$ Dollar</option><option value="BDT">৳ Taka</option></select>
          </label>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="block"><span className={label}>How often</span>
            <select value={f.every} onChange={e => set("every", e.target.value as Bill["every"])} className={field}>{(["month", "quarter", "year"] as const).map(k => <option key={k} value={k}>{EVERY_WORD[k]}</option>)}</select>
          </label>
          <label className="block"><span className={label}>Next due</span><input type="date" value={f.nextDue} onChange={e => set("nextDue", e.target.value)} className={cn(field, "[color-scheme:dark]")} /></label>
        </div>
        <label className="block"><span className={label}>Category</span>
          <select value={f.categoryId} onChange={e => set("categoryId", e.target.value)} className={field}>
            <option value="">No category</option>
            {flatCats(cats).map(c => <option key={c.id} value={c.id}>{c.sub ? `   ${c.main.name} › ${c.sub.name}` : c.label}</option>)}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block"><span className={label}>Paid to</span><input value={f.vendor} onChange={e => set("vendor", e.target.value)} maxLength={120} placeholder="e.g. Railway" className={field} /></label>
          <label className="block"><span className={label}>Paid with</span><select value={f.paidVia} onChange={e => set("paidVia", e.target.value)} className={field}><option value="">—</option>{PAID_VIA.map(p => <option key={p}>{p}</option>)}</select></label>
        </div>
        <label className="block"><span className={label}>Note</span><textarea value={f.note} onChange={e => set("note", e.target.value)} rows={2} maxLength={2000} className={cn(field, "h-auto py-2.5")} /></label>
      </div>
    </Sheet>
  );
}

/** "Paid": the amount can differ this time (usage bills, the dollar rate). Writes the cost and moves the due date on. */
export function PayBill({ bill, usdRate, onClose, onPaid }: { bill: Bill | null; usdRate: number; onClose: () => void; onPaid: () => void }) {
  const [amount, setAmount] = useState(bill ? String(bill.amount) : "");
  const [rate, setRate] = useState(String(usdRate));
  const [date, setDate] = useState(todayBD());
  const [via, setVia] = useState(bill?.paidVia ?? "");
  const [busy, setBusy] = useState(false);
  if (!bill) return null;
  const usd = bill.currency === "USD";
  const bdt = (Number(amount) || 0) * (usd ? Number(rate) || 0 : 1);
  async function pay() {
    if (!bill || busy || !(Number(amount) > 0)) return;
    setBusy(true);
    try {
      await costApi(`/bills/${bill.id}/paid`, { body: { date, amount: Number(amount), ...(usd ? { rate: Number(rate) } : {}), paidVia: via } });
      notify(`${bill.name} paid · ${taka(bdt)}`); onPaid(); onClose();
    } catch (e) { notify((e as Error).message, { error: true }); }
    finally { setBusy(false); }
  }
  return (
    <Sheet open title={`Paid ${bill.name}?`} onClose={onClose}
      footer={<button type="button" onClick={pay} disabled={busy || !(Number(amount) > 0)} className="w-full h-12 rounded-full bg-emerald-500 text-slate-950 font-bold disabled:opacity-40 inline-flex items-center justify-center gap-2">{busy && <Loader2 className="w-4 h-4 animate-spin" />}Yes, paid {taka(bdt)}</button>}>
      <p className="text-sm text-slate-400">The cost is written for this date, and the bill moves to its next due date.</p>
      <div className="mt-4 space-y-3.5">
        <div className="grid grid-cols-2 gap-2">
          <label className="block"><span className={label}>Amount ({usd ? "$" : "৳"})</span><input value={amount} inputMode="decimal" onChange={e => setAmount(e.target.value.replace(/[^\d.]/g, ""))} className={field} /></label>
          {usd && <label className="block"><span className={label}>৳ for 1 $</span><input value={rate} inputMode="decimal" onChange={e => setRate(e.target.value.replace(/[^\d.]/g, ""))} className={field} /></label>}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="block"><span className={label}>Paid on</span><input type="date" value={date} max={todayBD()} onChange={e => setDate(e.target.value)} className={cn(field, "[color-scheme:dark]")} /></label>
          <label className="block"><span className={label}>Paid with</span><select value={via} onChange={e => setVia(e.target.value)} className={field}><option value="">—</option>{PAID_VIA.map(p => <option key={p}>{p}</option>)}</select></label>
        </div>
      </div>
    </Sheet>
  );
}
