"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle, ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Banknote, Camera, History, Landmark, Loader2, Pencil, PiggyBank, Plus,
  Search, Smartphone, Star, Trash2, UserRound, Wallet, X,
} from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { formatCurrency, fmtDate, localDateStr } from "@/lib/format";
import { cn } from "@/lib/utils";
import { askConfirm, notify } from "@/components/feedback";
import { EditableSelect } from "@/components/ui/editable-select";
import { AccountForm as PayAccountForm } from "@/components/pay-accounts/account-form";
import type { StudioAccount } from "@/lib/pay-accounts";
import { Chips, EmptyState, Group, PageHeader, Pager, RowsSkeleton, SearchField, StatCard, Tile } from "@/components/ui/apple";

const TYPES = [
  { key: "cash", label: "Cash", tile: "green", icon: Banknote },
  { key: "bkash", label: "bKash", tile: "orchid", icon: Smartphone },
  { key: "nagad", label: "Nagad", tile: "red", icon: Smartphone },
  { key: "rocket", label: "Rocket", tile: "deep", icon: Smartphone },
  { key: "upay", label: "Upay", tile: "blue", icon: Smartphone },
  { key: "bank", label: "Bank", tile: "blue", icon: Landmark },
  { key: "other", label: "Other", tile: "ink", icon: Wallet },
] as const;
const TYPE = Object.fromEntries(TYPES.map(t => [t.key, t])) as Record<string, (typeof TYPES)[number]>;

const SOURCE: Record<string, string> = {
  client_payment: "Client payment", other_income: "Other income", expense: "Expense", team_payment: "Team pay", referral_payment: "Referral pay",
  salary: "Salary", refund: "Refund", transfer_in: "Transfer in", transfer_out: "Transfer out",
  owner_draw: "Owner took", owner_put: "Owner put in",
};
/** Gear bought (camera, lens, computer…): shown apart in Reports, not taken off the month's profit (Faisal 22-DEC-2026). */
const GEAR = "gear_purchase";
const EXPENSE_CATS = ["rent", "utilities", "internet", "marketing", "transport", "food", "equipment", "printing", "album", "bank_charge", GEAR, "misc"];
const INCOME_CATS = ["equipment_rent", "print_sale", "album_sale", "other"];
const CAT_LABEL: Record<string, string> = {
  rent: "Rent", utilities: "Electricity & bills", internet: "Internet", marketing: "Marketing", transport: "Transport", food: "Food",
  equipment: "Gear rent & repair", printing: "Printing", album: "Album", bank_charge: "Bank & bKash charges", misc: "Other",
  [GEAR]: "Gear bought (camera, lens, computer…)", equipment_rent: "Gear rent", print_sale: "Print sale", album_sale: "Album sale", other: "Other",
};
const GEAR_KINDS = [["camera", "Camera"], ["light", "Light"], ["gimbal", "Gimbal"], ["drone", "Drone"], ["audio", "Audio"], ["other", "Other"]] as const;
const label = (s?: string | null) => (s ? CAT_LABEL[s] ?? s.replace(/_/g, " ").replace(/^\w/, c => c.toUpperCase()) : "");
type EntryKind = "income" | "expense" | "owner_draw" | "owner_put";
const kindOf = (l: Line): EntryKind => l.sourceType === "owner_draw" ? "owner_draw" : l.sourceType === "owner_put" ? "owner_put" : l.direction === "in" ? "income" : "expense";
const money = (n: number) => formatCurrency(Math.round(n * 100) / 100);

interface Account {
  id: string; name: string; type: string; accountNumber?: string | null; bankName?: string | null; branch?: string | null;
  openingBalance: number; balance: number; isDefault: boolean; isActive: boolean;
}
interface Line {
  id: string; direction: "in" | "out"; amount: number; date: string; description: string; category?: string | null;
  sourceType?: string | null; bookingId?: string | null; programDeleted?: boolean; transferId?: string | null; account: { id: string; name: string; type: string };
  program?: { id: string; number: string; name?: string | null } | null;
  createdBy?: string | null; edited: boolean; balanceAfter: number | null; editable: boolean;
}
type Drawer =
  | { kind: "account"; account?: Account }
  | { kind: "entry"; dir: EntryKind; line?: Line }
  | { kind: "transfer" }
  | null;

const inputCls = "w-full h-11 px-3.5 rounded-2xl border border-[#E7E3F0] bg-white text-[15px] text-[#17151F] placeholder:text-[#A29DB3] focus:outline-none focus:border-[#7D5CEF] focus:ring-4 focus:ring-[#7D5CEF]/10";
function Field({ label: l, children, hint }: { label: string; children: React.ReactNode; hint?: React.ReactNode }) {
  return <label className="block"><span className="block text-[13px] font-semibold text-[#4A4658] mb-1.5">{l}</span>{children}{hint && <span className="block text-xs text-[#6B6680] mt-1">{hint}</span>}</label>;
}

function AccountsInner() {
  const q = useSearchParams();
  const [data, setData] = useState<{ accounts: Account[]; total: number; thisMonth: { in: number; out: number } } | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [totals, setTotals] = useState({ in: 0, out: 0 });
  const [loadingLines, setLoadingLines] = useState(true);
  const [accountId, setAccountId] = useState<string>("");
  const [dir, setDir] = useState<"all" | "in" | "out">(q.get("tab") === "out" ? "out" : "all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [drawer, setDrawer] = useState<Drawer>(null);

  const loadAccounts = useCallback(async () => {
    const r = await apiFetch(`${API}/accounts`);
    if (r.ok) setData(await r.json());
  }, []);
  const loadLines = useCallback(async (p = 1) => {
    setLoadingLines(true);
    const qs = new URLSearchParams({ page: String(p) });
    if (accountId) qs.set("accountId", accountId);
    if (dir !== "all") qs.set("direction", dir);
    if (from) qs.set("from", from);
    if (to) qs.set("to", to);
    if (search.trim()) qs.set("search", search.trim());
    const r = await apiFetch(`${API}/accounts/transactions?${qs}`);
    if (r.ok) { const d = await r.json(); setLines(d.data); setTotals(d.totals); setPages(d.meta.totalPages); setPage(p); }
    setLoadingLines(false);
  }, [accountId, dir, from, to, search]);

  useEffect(() => { loadAccounts(); }, [loadAccounts]);
  useEffect(() => { const t = setTimeout(() => loadLines(1), search ? 300 : 0); return () => clearTimeout(t); }, [loadLines, search]);
  const reload = () => { loadAccounts(); loadLines(page); };

  const active = useMemo(() => (data?.accounts ?? []).filter(a => a.isActive), [data]);
  const sel = data?.accounts.find(a => a.id === accountId);

  async function removeLine(l: Line) {
    if (!(await askConfirm({ title: l.transferId ? "Delete this transfer?" : "Delete this entry?", message: l.transferId ? "Both sides of the transfer will be removed. The change is kept in the history." : `${l.description} · ${money(l.amount)}. The change is kept in the history.`, danger: true, confirmLabel: "Delete" }))) return;
    const r = await apiFetch(`${API}/accounts/transactions/${l.id}`, { method: "DELETE" });
    if (!r.ok) { const b = await r.json().catch(() => ({})); notify(b.message || "Could not delete", { error: true }); return; }
    notify("Deleted"); reload();
  }

  return (
    <div>
      <PageHeader icon={Landmark} color="blue" title="Accounts" sub="Cash, bank, mobile wallets — where your money is">
        <div className="flex flex-wrap gap-2">
        <button onClick={() => setDrawer({ kind: "entry", dir: "income" })} className="h-10 px-4 rounded-full bg-white text-[14px] font-semibold text-[#1F8A5B] inline-flex items-center gap-1.5 shadow-[0_1px_2px_rgba(22,18,40,.06)] hover:bg-[#F7F5FB]"><ArrowDownLeft className="w-4 h-4" />Money in</button>
        <button onClick={() => setDrawer({ kind: "entry", dir: "expense" })} className="h-10 px-4 rounded-full bg-white text-[14px] font-semibold text-[#C2304F] inline-flex items-center gap-1.5 shadow-[0_1px_2px_rgba(22,18,40,.06)] hover:bg-[#F7F5FB]"><ArrowUpRight className="w-4 h-4" />Expense</button>
        <button onClick={() => setDrawer({ kind: "entry", dir: "owner_draw" })} className="h-10 px-4 rounded-full bg-white text-[14px] font-semibold text-[#4A4658] inline-flex items-center gap-1.5 shadow-[0_1px_2px_rgba(22,18,40,.06)] hover:bg-[#F7F5FB]"><UserRound className="w-4 h-4" />Owner money</button>
        <button onClick={() => setDrawer({ kind: "transfer" })} disabled={active.length < 2} className="h-10 px-4 rounded-full bg-[#7D5CEF] hover:bg-[#6C4BE0] text-white text-[14px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"><ArrowLeftRight className="w-4 h-4" />Transfer</button>
        </div>
      </PageHeader>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
        <StatCard icon={Landmark} color="blue" label="Money in all accounts" value={data ? money(data.total) : "…"} />
        <StatCard icon={ArrowDownLeft} color="green" label="In this month" value={data ? money(data.thisMonth.in) : "…"} />
        <StatCard icon={ArrowUpRight} color="red" label="Out this month" value={data ? money(data.thisMonth.out) : "…"} />
      </div>

      <Group title="Your accounts" action={<button onClick={() => setDrawer({ kind: "account" })} className="text-[13px] font-semibold text-[#5B3FD0] inline-flex items-center gap-1 min-h-[40px] px-2 -mx-2 -my-2.5 rounded-full hover:bg-[#F1EEF9]"><Plus className="w-4 h-4" />Add account</button>}>
        {!data ? <RowsSkeleton n={2} /> : data.accounts.map(a => {
          const t = TYPE[a.type] ?? TYPE.other;
          const on = accountId === a.id;
          return (
            <div key={a.id} className={cn("flex items-center gap-3 px-4 sm:px-5 py-3.5 transition-colors", on ? "bg-[#EEE8FD]" : "hover:bg-[#F7F5FB]", !a.isActive && "opacity-55")}>
              <button onClick={() => setAccountId(on ? "" : a.id)} className="flex items-center gap-3 flex-1 min-w-0 text-left">
                <Tile icon={t.icon} color={t.tile} size={36} />
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 text-[15px] font-semibold text-[#17151F] truncate">{a.name}{a.isDefault && <Star className="w-3.5 h-3.5 text-[#7D5CEF] fill-[#7D5CEF]" aria-label="Main account" />}{!a.isActive && <span className="text-[11px] font-normal text-[#6B6680]">· off</span>}</span>
                  <span className="block text-xs text-[#6B6680] truncate">{t.label}{a.accountNumber ? ` · ${a.accountNumber}` : ""}{a.bankName ? ` · ${a.bankName}${a.branch ? `, ${a.branch}` : ""}` : ""}</span>
                </span>
              </button>
              <span className={cn("text-[16px] font-bold tabular-nums", a.balance < 0 ? "text-[#C2304F]" : "text-[#17151F]")}>{money(a.balance)}</span>
              <button onClick={() => setDrawer({ kind: "account", account: a })} aria-label={`Edit ${a.name}`} className="p-2 rounded-full text-[#6B6680] hover:bg-white"><Pencil className="w-4 h-4" /></button>
            </div>
          );
        })}
      </Group>

      <div className="mt-6 mb-3 flex flex-col lg:flex-row lg:items-center gap-3">
        <Chips label="Show" value={dir} onChange={setDir} options={[{ value: "all", label: "All" }, { value: "in", label: "Money in" }, { value: "out", label: "Money out" }]} />
        <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
          <input type="date" value={from} max={to || undefined} onChange={e => setFrom(e.target.value)} aria-label="From date" className="h-10 px-3 rounded-full border border-[#E7E3F0] bg-white text-sm" />
          <span className="text-[#A29DB3] text-sm">to</span>
          <input type="date" value={to} min={from || undefined} onChange={e => setTo(e.target.value)} aria-label="To date" className="h-10 px-3 rounded-full border border-[#E7E3F0] bg-white text-sm" />
          <SearchField value={search} onChange={setSearch} placeholder="Search entries" className="w-full sm:w-56" />
        </div>
      </div>

      <Group title={sel ? `${sel.name} — statement` : "All money in & out"}
        note={<span className="tabular-nums">In <b className="text-[#1F8A5B]">{money(totals.in)}</b> · Out <b className="text-[#C2304F]">{money(totals.out)}</b>{sel && <> · Opening {money(sel.openingBalance)}</>}</span>}
        action={sel ? <button onClick={() => setAccountId("")} className="text-[13px] font-semibold text-[#5B3FD0]">Show all</button> : undefined}>
        {loadingLines ? <RowsSkeleton n={4} /> : lines.length === 0 ? (
          <EmptyState icon={Wallet} title="Nothing here yet" text="Client payments, expenses, team pay and transfers show up here." />
        ) : lines.map(l => (
          <div key={l.id} className="flex items-center gap-3 px-4 sm:px-5 py-3">
            <span className={cn("w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0", l.direction === "in" ? "bg-[#E9F5EF] text-[#1F8A5B]" : "bg-[#FDECEF] text-[#C2304F]")}>
              {l.sourceType?.startsWith("transfer") ? <ArrowLeftRight className="w-4 h-4" /> : l.direction === "in" ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-[15px] font-semibold text-[#17151F] truncate">{l.description}</p>
              <p className="text-xs text-[#6B6680] truncate">
                {fmtDate(l.date)} · {l.account.name} · {SOURCE[l.sourceType ?? ""] ?? "Entry"}{l.category ? ` · ${label(l.category)}` : ""}{l.createdBy ? ` · by ${l.createdBy}` : ""}
                {l.edited && <span className="inline-flex items-center gap-0.5 ml-1 text-[#9E3A8C]"><History className="w-3 h-3" />edited</span>}
                {l.bookingId && (l.programDeleted
                  ? <> · <span className="text-[#6B6680]">Deleted program</span></>
                  : <> · <Link href={`/programs/${l.bookingId}?tab=money`} className="text-[#5B3FD0] font-semibold">{l.program ? (l.program.name || l.program.number) : "Program"}</Link></>)}
              </p>
            </div>
            <div className="text-right flex-shrink-0">
              <p className={cn("text-[15px] font-bold tabular-nums", l.direction === "in" ? "text-[#1F8A5B]" : "text-[#C2304F]")}>{l.direction === "in" ? "+" : "−"} {money(l.amount)}</p>
              {l.balanceAfter !== null && <p className="text-[11px] text-[#6B6680] tabular-nums">Balance {money(l.balanceAfter)}</p>}
            </div>
            {(l.editable || l.transferId) && (
              <div className="flex">
                {l.editable && !l.transferId && <button onClick={() => setDrawer({ kind: "entry", dir: kindOf(l), line: l })} aria-label="Edit entry" className="p-2 rounded-full text-[#6B6680] hover:bg-[#F5F3FA]"><Pencil className="w-4 h-4" /></button>}
                <button onClick={() => removeLine(l)} aria-label="Delete entry" className="p-2 rounded-full text-[#6B6680] hover:text-[#C2304F] hover:bg-[#FDECEF]"><Trash2 className="w-4 h-4" /></button>
              </div>
            )}
          </div>
        ))}
      </Group>
      <div className="mt-4"><Pager page={page} pages={pages} onChange={p => loadLines(p)} /></div>

      {/* The same form as Settings → Payment accounts (one list, Faisal 10-DEC-2026). */}
      {drawer?.kind === "account" && <PayAccountForm account={drawer.account as StudioAccount | undefined} onClose={() => setDrawer(null)} onDone={() => { setDrawer(null); reload(); }} />}
      {drawer && drawer.kind !== "account" && <DrawerShell onClose={() => setDrawer(null)}>
        {drawer.kind === "entry" && <EntryForm dir={drawer.dir} line={drawer.line} accounts={active} onDone={() => { setDrawer(null); reload(); }} />}
        {drawer.kind === "transfer" && <TransferForm accounts={active} onDone={() => { setDrawer(null); reload(); }} />}
      </DrawerShell>}
    </div>
  );
}

function DrawerShell({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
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

function EntryForm({ dir: startDir, line, accounts, onDone }: { dir: EntryKind; line?: Line; accounts: Account[]; onDone: () => void }) {
  const def = accounts.find(a => a.isDefault) ?? accounts[0];
  // Owner money: one form, "took out" or "put in" (an existing line keeps its kind).
  const [dir, setDir] = useState<EntryKind>(startDir);
  const owner = dir === "owner_draw" || dir === "owner_put";
  const out = dir === "expense" || dir === "owner_draw";
  const [f, setF] = useState({
    walletId: line?.account.id ?? def?.id ?? "", amount: line ? String(line.amount) : "", date: line ? line.date.slice(0, 10) : localDateStr(),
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
          <Field label="Date"><input type="date" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} className={inputCls} /></Field>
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

function TransferForm({ accounts, onDone }: { accounts: Account[]; onDone: () => void }) {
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
      <FormHead icon={ArrowLeftRight} color="violet" title="Move money" sub="e.g. bKash cash-out, cash to bank" />
      <div className="px-6 pb-6 space-y-4">
        <Field label="From"><select value={f.fromId} onChange={e => setF({ ...f, fromId: e.target.value })} className={inputCls}>{accounts.map(a => <option key={a.id} value={a.id}>{a.name} — {money(a.balance)}</option>)}</select></Field>
        <Field label="To"><select value={f.toId} onChange={e => setF({ ...f, toId: e.target.value })} className={inputCls}>{accounts.filter(a => a.id !== f.fromId).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Amount"><input value={f.amount} onChange={e => setF({ ...f, amount: e.target.value.replace(/[^\d.]/g, "") })} inputMode="decimal" placeholder="0" className={inputCls} /></Field>
          <Field label="Charge (optional)" hint="e.g. cash-out fee"><input value={f.fee} onChange={e => setF({ ...f, fee: e.target.value.replace(/[^\d.]/g, "") })} inputMode="decimal" placeholder="0" className={inputCls} /></Field>
        </div>
        {from && from.balance - amt - fee < 0 && <p className="flex items-center gap-1.5 text-[13px] text-[#9E3A8C] bg-[#FBF2FA] rounded-xl px-3 py-2"><AlertTriangle className="w-4 h-4" />{from.name} will go below zero. You can still save.</p>}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date"><input type="date" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} className={inputCls} /></Field>
          <Field label="Note (optional)"><input value={f.note} onChange={e => setF({ ...f, note: e.target.value })} className={inputCls} /></Field>
        </div>
      </div>
      <SaveBar saving={saving} disabled={!f.fromId || !f.toId || f.fromId === f.toId || amt <= 0} label={`Move${amt ? ` ${money(amt)}` : ""}`} onClick={save} />
    </>
  );
}

export default function AccountsPage() {
  return <Suspense><AccountsInner /></Suspense>;
}
