"use client";

/** Accounts page: the forms for money in, expense, owner money and moving money. */
import { useEffect, useState } from "react";
import { AlertTriangle, ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Camera, Loader2, PiggyBank, Search, UserRound, Wallet, X } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { localDateStr } from "@/lib/format";
import { cn } from "@/lib/utils";
import { notify } from "@/components/feedback";
import { EditableSelect } from "@/components/ui/editable-select";
import { Tile } from "@/components/ui/apple";
import { EXPENSE_CATS, GEAR, GEAR_KINDS, INCOME_CATS, label, money, type Account, type EntryKind, type Line } from "./shared";

const inputCls = "w-full h-11 px-3.5 rounded-2xl border border-[#E7E3F0] bg-white text-[15px] text-[#17151F] placeholder:text-[#A29DB3] focus:outline-none focus:border-[#7D5CEF] focus:ring-4 focus:ring-[#7D5CEF]/10";
function Field({ label: l, children, hint }: { label: string; children: React.ReactNode; hint?: React.ReactNode }) {
  return <label className="block"><span className="block text-[13px] font-semibold text-[#4A4658] mb-1.5">{l}</span>{children}{hint && <span className="block text-xs text-[#6B6680] mt-1">{hint}</span>}</label>;
}

export function DrawerShell({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="sp-backdrop z-50" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" className="sp-drawer pointer-events-auto sm:max-w-md flex flex-col overflow-y-auto bg-[#F5F3FA]">
        <button onClick={onClose} aria-label="Close" className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white flex items-center justify-center text-[#6B6680] z-10"><X className="w-4 h-4" /></button>
        {children}
      </div>
    </div>
  );
}

function FormHead({ icon, color, title, sub }: { icon: React.ElementType; color: string; title: string; sub?: string }) {
  return (
    <div className="flex items-center gap-3 px-6 pt-6 pb-4 pr-16">
      <Tile icon={icon} color={color} size={40} />
      <div><h2 className="text-[19px] font-extrabold text-[#17151F]">{title}</h2>{sub && <p className="text-[13px] text-[#6B6680]">{sub}</p>}</div>
    </div>
  );
}
function SaveBar({ saving, label: l, disabled, onClick }: { saving: boolean; label: string; disabled?: boolean; onClick: () => void }) {
  return (
    <div className="mt-auto sticky bottom-0 px-6 py-4 bg-[#F5F3FA]/95 backdrop-blur border-t border-[#EEEBF4]">
      <button onClick={onClick} disabled={saving || disabled} className="w-full h-12 rounded-full bg-[#7D5CEF] hover:bg-[#6C4BE0] text-white font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50">
        {saving && <Loader2 className="w-4 h-4 animate-spin" />}{l}
      </button>
    </div>
  );
}

type ProgPick = { id: string; number: string; name?: string | null };

export function EntryForm({ dir: startDir, line, accounts, prefer, onDone }: { dir: EntryKind; line?: Line; accounts: Account[]; /** the account open on the page */ prefer?: string; onDone: () => void }) {
  const def = accounts.find(a => a.id === prefer) ?? accounts.find(a => a.isDefault) ?? accounts[0];
  // Owner money: one form, "took out" or "put in" (an existing line keeps its kind).
  const [dir, setDir] = useState<EntryKind>(startDir);
  const owner = dir === "owner_draw" || dir === "owner_put";
  const out = dir === "expense" || dir === "owner_draw";
  const [f, setF] = useState({
    walletId: line?.account.id ?? def?.id ?? "", amount: line ? String(line.amount) : "", date: line ? line.day : localDateStr(),
    description: line?.description ?? "", category: line?.category ?? (dir === "expense" ? "misc" : "other"),
  });
  const [program, setPickedProgram] = useState<ProgPick | null>(line?.program ?? null);
  // Changed by hand only: an old line whose program was deleted keeps its link unless the user picks again.
  const [programTouched, setProgramTouched] = useState(false);
  const setProgram = (p: ProgPick | null) => { setPickedProgram(p); setProgramTouched(true); };
  const [toGear, setToGear] = useState(false);
  const [gearKind, setGearKind] = useState("camera");
  const [saving, setSaving] = useState(false);
  const gear = dir === "expense" && f.category === GEAR;
  const acc = accounts.find(a => a.id === f.walletId);
  const amt = Number(f.amount) || 0;
  const goesNegative = out && acc && acc.balance + (line && line.account.id === acc.id ? line.amount : 0) - amt < 0;
  async function save() {
    setSaving(true);
    const body: Record<string, unknown> = { walletId: f.walletId, amount: amt, date: new Date(`${f.date}T12:00:00+06:00`).toISOString(), description: f.description.trim() };
    if (!owner) body.category = f.category || undefined;
    if (dir === "expense") {
      const pid = gear ? null : program?.id ?? null;
      if (line) { if ((programTouched || gear) && pid !== (line.bookingId ?? null)) body.bookingId = pid; } else if (pid) body.bookingId = pid;
    }
    if (!line && gear && toGear) { body.addToEquipment = true; body.equipmentCategory = gearKind; }
    const r = await apiFetch(`${API}/accounts/transactions${line ? `/${line.id}` : ""}`, { method: line ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(line ? body : { ...body, kind: dir }) });
    setSaving(false);
    if (!r.ok) { const b = await r.json().catch(() => ({})); notify(Array.isArray(b.message) ? b.message[0] : b.message || "Could not save", { error: true }); return; }
    notify(line ? "Saved — the change is kept in the history"
      : dir === "expense" ? (gear && toGear ? "Saved — and added to Equipment" : program ? `Expense saved — counted in ${program.name || program.number}` : "Expense saved")
      : dir === "owner_draw" ? "Saved — owner took money" : dir === "owner_put" ? "Saved — owner put money in" : "Money in saved");
    onDone();
  }
  const head = owner
    ? { icon: UserRound, color: "ink", title: line ? "Edit owner money" : "Owner money", sub: "Your own money — not income or a cost, not in profit" }
    : dir === "expense" ? { icon: ArrowUpRight, color: "red", title: line ? "Edit expense" : "New expense", sub: "Rent, bills, a program's extra cost, gear bought…" }
    : { icon: ArrowDownLeft, color: "green", title: line ? "Edit entry" : "Other money in", sub: "Not from a program — e.g. gear rent, print sale" };
  return (
    <>
      <FormHead icon={head.icon} color={head.color} title={head.title} sub={head.sub} />
      <div className="px-6 pb-6 space-y-4">
        {owner && !line && (
          <div role="radiogroup" aria-label="Owner money" className="grid grid-cols-2 gap-1 p-1 rounded-full bg-white">
            {([["owner_draw", "Took out", Wallet], ["owner_put", "Put in", PiggyBank]] as const).map(([k, l, Icon]) => (
              <button key={k} type="button" role="radio" aria-checked={dir === k} onClick={() => setDir(k)}
                className={cn("h-10 rounded-full text-sm font-semibold inline-flex items-center justify-center gap-1.5", dir === k ? "bg-[#16141D] text-white" : "text-[#4A4658] hover:bg-[#F5F3FA]")}>
                <Icon className="w-4 h-4" />{l}
              </button>
            ))}
          </div>
        )}
        <Field label="Amount"><input value={f.amount} onChange={e => setF({ ...f, amount: e.target.value.replace(/[^\d.]/g, "") })} inputMode="decimal" placeholder="0" autoFocus className={cn(inputCls, "text-[22px] font-bold h-14")} /></Field>
        <Field label={out ? (owner ? "Taken from" : "Paid from") : (owner ? "Put into" : "Received in")}>
          <select value={f.walletId} onChange={e => setF({ ...f, walletId: e.target.value })} className={inputCls}>
            {accounts.map(a => <option key={a.id} value={a.id}>{a.name} — {money(a.balance)}</option>)}
          </select>
        </Field>
        {goesNegative && <p className="flex items-center gap-1.5 text-[13px] text-[#9E3A8C] bg-[#FBF2FA] rounded-xl px-3 py-2"><AlertTriangle className="w-4 h-4" />{acc?.name} will go below zero. You can still save.</p>}
        <Field label="What for"><input value={f.description} onChange={e => setF({ ...f, description: e.target.value })}
          placeholder={owner ? (dir === "owner_draw" ? "e.g. For home — December" : "e.g. Own money for the new office") : gear ? "e.g. Sony A7 IV with 24-70 lens" : dir === "expense" ? "e.g. Office rent — November" : "e.g. Drone rent from a client"} className={inputCls} /></Field>
        <div className={cn("grid gap-3", owner ? "grid-cols-1" : "grid-cols-2")}>
          {!owner && (
            <Field label="Category">
              <EditableSelect value={f.category} onChange={v => setF({ ...f, category: v })} options={(dir === "expense" ? EXPENSE_CATS : INCOME_CATS).map(c => ({ value: c, label: label(c) }))} />
            </Field>
          )}
          <Field label="Date"><input type="date" value={f.date} max={localDateStr()} onChange={e => setF({ ...f, date: e.target.value })} className={inputCls} /></Field>
        </div>
        {gear && (
          <div className="rounded-2xl bg-white p-4 space-y-3">
            <p className="text-[13px] text-[#4A4658]"><Camera className="inline w-4 h-4 mr-1 -mt-0.5 text-[#6B6680]" />Gear bought is the studio&apos;s own: it leaves the account, but it is not taken off the month&apos;s profit. Reports show it on its own line.</p>
            {!line && (
              <label className="flex items-center gap-3 min-h-[44px] cursor-pointer">
                <input type="checkbox" checked={toGear} onChange={e => setToGear(e.target.checked)} className="w-5 h-5 accent-[#7D5CEF]" />
                <span className="flex-1 text-sm font-semibold text-[#17151F]">Also add it to Equipment</span>
              </label>
            )}
            {!line && toGear && (
              <Field label="Kind of gear">
                <select value={gearKind} onChange={e => setGearKind(e.target.value)} className={inputCls}>
                  {GEAR_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
              </Field>
            )}
          </div>
        )}
        {dir === "expense" && !gear && (
          <Field label="For a program (optional)" hint="Pick one and this cost is added to that program — its profit goes down by the same amount.">
            <ProgramPick value={program} onChange={setProgram} />
          </Field>
        )}
      </div>
      <SaveBar saving={saving} disabled={!f.walletId || amt <= 0 || !f.description.trim()}
        label={line ? "Save" : dir === "expense" ? `Save expense${amt ? ` · ${money(amt)}` : ""}` : `Save${amt ? ` · ${money(amt)}` : ""}`} onClick={save} />
    </>
  );
}

/** Find a program by name, number or client, or clear the one picked. */
function ProgramPick({ value, onChange }: { value: ProgPick | null; onChange: (p: ProgPick | null) => void }) {
  const [q, setQ] = useState("");
  const [list, setList] = useState<ProgPick[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (value || q.trim().length < 2) { setList([]); return; }
    let on = true;
    const t = setTimeout(async () => {
      setBusy(true);
      const r = await apiFetch(`${API}/bookings?search=${encodeURIComponent(q.trim())}&limit=6`).catch(() => null);
      const d = r && r.ok ? await r.json() : null;
      if (on) {
        const rows = (Array.isArray(d) ? d : d?.data ?? []) as { id: string; bookingNumber: string; eventName?: string | null; client?: { firstName?: string; lastName?: string } }[];
        setList(rows.map(b => ({ id: b.id, number: b.bookingNumber, name: [b.eventName, b.client ? [b.client.firstName, b.client.lastName].filter(Boolean).join(" ") : ""].filter(Boolean).join(" · ") || null })));
        setBusy(false);
      }
    }, 250);
    return () => { on = false; clearTimeout(t); };
  }, [q, value]);
  if (value) return (
    <div className="flex items-center gap-2 h-11 pl-3.5 pr-1.5 rounded-2xl border border-[#E7E3F0] bg-white">
      <span className="flex-1 min-w-0 truncate text-[15px] text-[#17151F]"><span className="font-mono text-[13px] text-[#6B6680] mr-1.5">{value.number}</span>{value.name}</span>
      <button type="button" onClick={() => onChange(null)} aria-label="Remove program" className="w-8 h-8 rounded-full inline-flex items-center justify-center text-[#6B6680] hover:bg-[#F5F3FA]"><X className="w-4 h-4" /></button>
    </div>
  );
  return (
    <div className="relative">
      <Search className="w-4 h-4 text-[#A29DB3] absolute left-3.5 top-3.5 pointer-events-none" aria-hidden />
      <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search program or client — leave empty for an office cost" className={cn(inputCls, "pl-10")} />
      {busy && <Loader2 className="w-4 h-4 animate-spin text-[#A29DB3] absolute right-3.5 top-3.5" />}
      {list.length > 0 && (
        <div role="listbox" className="mt-1.5 rounded-2xl bg-white border border-[#EEEBF4] overflow-hidden">
          {list.map(p => (
            <button key={p.id} type="button" role="option" aria-selected={false} onClick={() => { onChange(p); setQ(""); }}
              className="w-full text-left px-3.5 py-2.5 hover:bg-[#F5F3FA] text-[14px] text-[#17151F] truncate">
              <span className="font-mono text-[12.5px] text-[#6B6680] mr-1.5">{p.number}</span>{p.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function TransferForm({ accounts, onDone }: { accounts: Account[]; onDone: () => void }) {
  const [f, setF] = useState({ fromId: accounts[0]?.id ?? "", toId: accounts[1]?.id ?? "", amount: "", fee: "", date: localDateStr(), note: "" });
  const [saving, setSaving] = useState(false);
  const from = accounts.find(a => a.id === f.fromId);
  const amt = Number(f.amount) || 0;
  const fee = Number(f.fee) || 0;
  async function save() {
    setSaving(true);
    const r = await apiFetch(`${API}/accounts/transfer`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fromId: f.fromId, toId: f.toId, amount: amt, fee: fee || undefined, note: f.note.trim() || undefined, date: new Date(`${f.date}T12:00:00+06:00`).toISOString() }) });
    setSaving(false);
    if (!r.ok) { const b = await r.json().catch(() => ({})); notify(Array.isArray(b.message) ? b.message[0] : b.message || "Could not move", { error: true }); return; }
    notify("Money moved"); onDone();
  }
  return (
    <>
      <FormHead icon={ArrowLeftRight} color="violet" title="Transfer" sub="e.g. bKash cash-out, cash to bank" />
      <div className="px-6 pb-6 space-y-4">
        <Field label="From"><select value={f.fromId} onChange={e => setF({ ...f, fromId: e.target.value })} className={inputCls}>{accounts.map(a => <option key={a.id} value={a.id}>{a.name} — {money(a.balance)}</option>)}</select></Field>
        <Field label="To"><select value={f.toId} onChange={e => setF({ ...f, toId: e.target.value })} className={inputCls}>{accounts.filter(a => a.id !== f.fromId).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Amount"><input value={f.amount} onChange={e => setF({ ...f, amount: e.target.value.replace(/[^\d.]/g, "") })} inputMode="decimal" placeholder="0" className={inputCls} /></Field>
          <Field label="Charge (optional)" hint="e.g. cash-out fee"><input value={f.fee} onChange={e => setF({ ...f, fee: e.target.value.replace(/[^\d.]/g, "") })} inputMode="decimal" placeholder="0" className={inputCls} /></Field>
        </div>
        {from && from.balance - amt - fee < 0 && <p className="flex items-center gap-1.5 text-[13px] text-[#9E3A8C] bg-[#FBF2FA] rounded-xl px-3 py-2"><AlertTriangle className="w-4 h-4" />{from.name} will go below zero. You can still save.</p>}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date"><input type="date" value={f.date} max={localDateStr()} onChange={e => setF({ ...f, date: e.target.value })} className={inputCls} /></Field>
          <Field label="Note (optional)"><input value={f.note} onChange={e => setF({ ...f, note: e.target.value })} className={inputCls} /></Field>
        </div>
      </div>
      <SaveBar saving={saving} disabled={!f.fromId || !f.toId || f.fromId === f.toId || amt <= 0} label={`Transfer${amt ? ` ${money(amt)}` : ""}`} onClick={save} />
    </>
  );
}
