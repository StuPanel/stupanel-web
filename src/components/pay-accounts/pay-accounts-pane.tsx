"use client";
/**
 * Settings → Payment accounts (Faisal 10-DEC-2026): the one list of the studio's accounts — bKash, Nagad,
 * Rocket, Upay, banks, cash. The same list is Accounts (balances, Record payment) and every client page's
 * "How to pay". Design: https://claude.ai/artifact/4dUW22S1SEnB6ut3oUU1Qm (board 1).
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, ChevronRight, Loader2, Pencil, Plus, ShieldCheck } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import { notify } from "@/components/feedback";
import { isMobile, kindLabel, showNumber, type StudioAccount } from "@/lib/pay-accounts";
import { AccountForm, ProviderMark } from "./account-form";

const GROUPS = [
  { id: "mobile", title: "Mobile banking", sub: "bKash · Nagad · Rocket · Upay", has: (a: StudioAccount) => isMobile(a.type) },
  { id: "bank", title: "Bank accounts", sub: "Clients see name, number, branch and routing", has: (a: StudioAccount) => a.type === "bank" },
  { id: "cash", title: "Cash and other", sub: "Only you see these", has: (a: StudioAccount) => a.type === "cash" || a.type === "other" },
];
const PLACES_CLIENT = ["Quotation page and email", "“Quote accepted” email", "Invoice — link and email", "Client portal — payment card", "Payment reminder email", "WhatsApp due reminder", "Client statement"];
const PLACES_STUDIO = ["Record payment — “Money went into”", "Accounts — balances and transfers", "Expenses and team pay — “Paid from”", "Reports — money by account"];

export function PayAccountsPane() {
  const [list, setList] = useState<StudioAccount[] | null>(null);
  const [total, setTotal] = useState(0);
  const [failed, setFailed] = useState("");
  const [edit, setEdit] = useState<{ account?: StudioAccount } | null>(null);
  const [busy, setBusy] = useState<string>("");

  const load = useCallback(async () => {
    const r = await apiFetch(`${API}/accounts`).catch(() => null);
    if (!r?.ok) { setFailed(r?.status === 403 ? "Only the owner, or a manager with Accounts, can see payment accounts." : "Couldn’t load your accounts — check your internet."); return; }
    const d = await r.json();
    setList(d.accounts ?? []); setTotal(Number(d.total) || 0); setFailed("");
  }, []);

  useEffect(() => {
    // The old bKash / Nagad / Rocket / bank fields move into this list once, the first time it opens.
    (async () => {
      const a = await apiFetch(`${API}/accounts/adopt`, { method: "POST" }).catch(() => null);
      const d = await a?.json().catch(() => null);
      if (d?.added > 0) notify(`Moved your saved payment details here (${d.added} account${d.added > 1 ? "s" : ""})`);
      await load();
    })();
  }, [load]);

  const active = (list ?? []).filter(a => a.isActive);
  const shown = active.filter(a => a.showToClients && a.type !== "cash");
  const main = active.find(a => a.isDefault);

  async function patch(a: StudioAccount, body: Record<string, unknown>, ok: string) {
    setBusy(a.id);
    const r = await apiFetch(`${API}/accounts/${a.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    setBusy("");
    if (!r?.ok) { const b = await r?.json().catch(() => ({})); notify(b?.message || "Couldn’t save", { error: true }); return; }
    notify(ok); await load();
  }
  /** Move a row up or down inside its group: the client sees Main first, then this order. */
  async function move(group: StudioAccount[], i: number, dir: -1 | 1) {
    const all = [...(list ?? [])];
    const a = group[i], b = group[i + dir];
    if (!a || !b) return;
    const ia = all.indexOf(a), ib = all.indexOf(b);
    [all[ia], all[ib]] = [all[ib], all[ia]];
    setList(all);
    setBusy(a.id);
    const r = await Promise.all(all.map((x, n) => (x.sortOrder === n ? null : apiFetch(`${API}/accounts/${x.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sortOrder: n }) }))));
    setBusy("");
    if (r.some(x => x && !x.ok)) notify("Couldn’t save the order", { error: true });
    await load();
  }

  if (failed) return <p className="rounded-[18px] bg-[#FDECEF] px-4 py-3 text-[14px] font-semibold text-[#B42335]">{failed}</p>;
  if (!list) return <div className="flex items-center gap-2 text-[14px] text-[#4A6762] py-10 justify-center"><Loader2 className="w-4 h-4 animate-spin" />Loading your accounts…</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <p className="flex-1 min-w-[220px] text-[14px] leading-[21px] text-[#4A6762]">Where your money comes in. Change it here and every quote, invoice, email and the client portal shows it at once.</p>
        <button type="button" onClick={() => setEdit({})} className="h-11 px-5 rounded-full bg-[#0B7F60] hover:bg-[#0A7259] text-white text-[15px] font-bold inline-flex items-center gap-2 shadow-[0_8px_20px_-8px_rgba(11,127,96,.55)]"><Plus className="w-4 h-4" />Add account</button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { l: "Accounts", v: String(active.length) },
          { l: "Shown to clients", v: String(shown.length) },
          { l: "Main account", v: main?.name ?? "—", small: true },
        ].map(s => (
          <div key={s.l} className="bg-white rounded-[22px] px-5 py-4 shadow-[0_1px_2px_rgba(15,46,42,.05),0_8px_24px_-14px_rgba(15,74,62,.18)]">
            <p className="text-[13px] font-semibold text-[#6B8580]">{s.l}</p>
            <p className={cn("font-extrabold text-[#0F2E2A] truncate", s.small ? "text-[16px] mt-1.5" : "text-[28px] leading-[34px] mt-1")}>{s.v}</p>
          </div>
        ))}
        <div className="bg-[#0B1F1B] rounded-[22px] px-5 py-4">
          <p className="text-[13px] font-semibold text-[#9FB8B2]">Balance in all accounts</p>
          <p className="text-[24px] leading-[34px] font-extrabold text-[#3CCB9C] mt-1 tabular-nums truncate">{formatCurrency(total)}</p>
        </div>
      </div>

      {!shown.length && (
        <p role="status" className="rounded-[18px] bg-[#FFF3E0] px-4 py-3 text-[13.5px] leading-[20px] text-[#7A4800]"><b>Clients see no way to pay yet.</b> Add your bKash, Nagad or bank account and switch on “Show to clients”.</p>
      )}

      {GROUPS.map(g => {
        const rows = active.filter(g.has);
        if (!rows.length && g.id === "cash") return null;
        return (
          <section key={g.id} className="bg-white rounded-[22px] shadow-[0_1px_2px_rgba(15,46,42,.05),0_8px_24px_-14px_rgba(15,74,62,.18)] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 sm:px-6 py-4 border-b border-[#E8EFED]">
              <h2 className="text-[18px] font-bold text-[#0F2E2A]">{g.title}</h2>
              <span className="text-[13px] text-[#4A6762]">{g.sub}</span>
            </div>
            {!rows.length && (
              <button type="button" onClick={() => setEdit({})} className="w-full px-6 py-5 text-left text-[14px] text-[#4A6762] hover:bg-[#F4F7F6]">None yet — <span className="font-bold text-[#0B7F60]">add one</span></button>
            )}
            <ul className="divide-y divide-[#E8EFED]">
              {rows.map((a, i) => {
                const k = kindLabel(a.kind);
                const clientSide = a.type !== "cash" && a.type !== "other";
                return (
                  <li key={a.id} className={cn("grid grid-cols-[auto_minmax(0,1fr)_auto] sm:grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-4 gap-y-3 px-5 sm:px-6 py-4", a.isDefault && "bg-[#FBFDFC]")}>
                    <ProviderMark provider={a.type} />
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-1.5 text-[16px] font-bold text-[#0F2E2A]">
                        {a.type === "bank" ? a.bankName || a.name : a.name}
                        {k && <span className={cn("text-[12px] font-bold px-2 py-0.5 rounded-full", a.kind === "merchant" ? "bg-[#E6F0FB] text-[#1F5C99]" : a.kind === "agent" ? "bg-[#FFF3E0] text-[#9A5B00]" : "bg-[#EEF4F2] text-[#1F3F3A]")}>{k}</span>}
                        {a.isDefault && <span className="text-[12px] font-bold px-2 py-0.5 rounded-full bg-[#0B7F60] text-white">Main</span>}
                      </p>
                      {a.accountNumber && <p className="text-[15px] text-[#0F2E2A] tabular-nums">{a.type === "bank" ? `A/C ${a.accountNumber}` : showNumber(a.accountNumber)}{a.accountName && <span className="text-[#4A6762]"> · {a.accountName}</span>}</p>}
                      <p className="mt-1 flex flex-wrap gap-1.5 text-[12px] font-semibold">
                        {a.type === "bank" && (a.branch || a.routingNumber) && <span className="text-[13px] font-medium text-[#4A6762]">{[a.branch && `${a.branch} branch`, a.routingNumber && `Routing ${a.routingNumber}`].filter(Boolean).join(" · ")}</span>}
                        {a.qrUrl && <span className="px-2 py-0.5 rounded-full bg-[#EEF4F2] text-[#1F3F3A]">QR code</span>}
                        {a.payLink && <span className="px-2 py-0.5 rounded-full bg-[#EEF4F2] text-[#1F3F3A]">Payment link</span>}
                        {a.clientNote && <span className="px-2 py-0.5 rounded-full bg-[#EEF4F2] text-[#1F3F3A] max-w-[220px] truncate">{a.clientNote}</span>}
                        {clientSide && !a.showToClients && <span className="text-[13px] font-medium text-[#4A6762]">Studio only — not shown to clients</span>}
                        {a.type === "cash" && <span className="text-[13px] font-medium text-[#4A6762]">Never shown to clients</span>}
                      </p>
                    </div>
                    <p className="self-start sm:self-center text-right text-[16px] font-bold text-[#0F2E2A] tabular-nums">{formatCurrency(a.balance)}<span className="block text-[12px] font-semibold text-[#6B8580]">balance</span></p>
                    {/* Phone: the switch and buttons always sit on their own line, the same for every account. */}
                    <div className="col-span-3 sm:col-span-1 flex items-center justify-between sm:justify-end gap-4 pl-[60px] sm:pl-0">
                    {clientSide ? (
                      <label className="flex items-center gap-2.5 text-[13px] font-semibold text-[#1F3F3A]">
                        <span className="whitespace-nowrap">Show to clients</span>
                        <button type="button" role="switch" aria-checked={!!a.showToClients} aria-label={`Show ${a.name} to clients`} disabled={busy === a.id}
                          onClick={() => patch(a, { showToClients: !a.showToClients }, a.showToClients ? `${a.name} is hidden from clients` : `${a.name} is shown to clients`)}
                          className={cn("relative inline-flex w-[46px] h-[28px] rounded-full transition-colors flex-shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7F60] focus-visible:ring-offset-2", a.showToClients ? "bg-[#0B7F60]" : "bg-[#DCE6E3]")}>
                          <span className={cn("absolute top-[3px] w-[22px] h-[22px] rounded-full bg-white shadow transition-transform", a.showToClients ? "translate-x-[21px]" : "translate-x-[3px]")} />
                        </button>
                      </label>
                    ) : <span />}
                    <div className="flex items-center gap-1">
                      {rows.length > 1 && <>
                        <button type="button" aria-label={`Move ${a.name} up`} disabled={i === 0 || !!busy} onClick={() => move(rows, i, -1)} className="w-9 h-9 rounded-full text-[#4A6762] hover:bg-[#EEF4F2] disabled:opacity-30 flex items-center justify-center"><ArrowUp className="w-4 h-4" /></button>
                        <button type="button" aria-label={`Move ${a.name} down`} disabled={i === rows.length - 1 || !!busy} onClick={() => move(rows, i, 1)} className="w-9 h-9 rounded-full text-[#4A6762] hover:bg-[#EEF4F2] disabled:opacity-30 flex items-center justify-center"><ArrowDown className="w-4 h-4" /></button>
                      </>}
                      <button type="button" aria-label={`Edit ${a.name}`} onClick={() => setEdit({ account: a })} className="w-9 h-9 rounded-full text-[#4A6762] hover:bg-[#EEF4F2] flex items-center justify-center"><Pencil className="w-4 h-4" /></button>
                    </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}

      <section className="bg-white rounded-[22px] shadow-[0_1px_2px_rgba(15,46,42,.05),0_8px_24px_-14px_rgba(15,74,62,.18)] px-5 sm:px-6 py-5">
        <div className="flex flex-wrap items-center gap-2 mb-1.5"><h2 className="text-[18px] font-bold text-[#0F2E2A]">Online payment</h2><span className="text-[12px] font-bold px-2.5 py-0.5 rounded-full bg-[#FFF3E0] text-[#9A5B00]">Coming soon</span></div>
        <p className="text-[14px] leading-[21px] text-[#4A6762] mb-4">Connect your own gateway: clients pay by card, bKash or Nagad on one page, and the payment and receipt are added by themselves.</p>
        <div className="grid sm:grid-cols-2 gap-3">
          {[["EPS", "EPS", "Card · bKash · Nagad · bank"], ["SSL", "SSLCommerz", "Card · mobile banking · net banking"]].map(([m, n, s]) => (
            <div key={n} className="border border-dashed border-[#DCE6E3] rounded-[18px] p-4 flex items-center gap-3">
              <span className="w-10 h-10 rounded-[12px] bg-[#EEF4F2] text-[#1F3F3A] text-[13px] font-extrabold flex items-center justify-center">{m}</span>
              <div className="min-w-0"><p className="text-[15px] font-bold text-[#0F2E2A]">{n}</p><p className="text-[13px] text-[#6B8580]">{s}</p></div>
            </div>
          ))}
        </div>
      </section>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="bg-white rounded-[22px] px-5 py-5 shadow-[0_1px_2px_rgba(15,46,42,.05),0_8px_24px_-14px_rgba(15,74,62,.18)]">
          <h3 className="text-[16px] font-bold text-[#0F2E2A]">Clients see the accounts shown to them in</h3>
          <p className="text-[13px] text-[#4A6762] mb-3">Main account first, then the order above.</p>
          <ul className="space-y-2 text-[14px] font-semibold text-[#1F3F3A]">{PLACES_CLIENT.map(p => <li key={p} className="flex items-center gap-2.5"><span className="w-2 h-2 rounded-full bg-[#1FAE7E]" />{p}</li>)}</ul>
        </div>
        <div className="bg-white rounded-[22px] px-5 py-5 shadow-[0_1px_2px_rgba(15,46,42,.05),0_8px_24px_-14px_rgba(15,74,62,.18)]">
          <h3 className="text-[16px] font-bold text-[#0F2E2A]">Inside the studio — every account</h3>
          <p className="text-[13px] text-[#4A6762] mb-3">Shown to clients or not.</p>
          <ul className="space-y-2 text-[14px] font-semibold text-[#1F3F3A]">{PLACES_STUDIO.map(p => <li key={p} className="flex items-center gap-2.5"><span className="w-2 h-2 rounded-full bg-[#1F5C99]" />{p}</li>)}</ul>
          <Link href="/accounts" className="mt-3 inline-flex items-center gap-1 text-[13px] font-bold text-[#0B7F60]">Open Accounts<ChevronRight className="w-3.5 h-3.5" /></Link>
        </div>
      </div>
      <p className="flex gap-2.5 rounded-[18px] bg-[#E3F4EE] px-4 py-3 text-[13px] leading-[19px] font-semibold text-[#0A7259]"><ShieldCheck className="w-4 h-4 flex-shrink-0 mt-px" />Each change is saved with who made it and when. An account that has money in it can’t be removed — move the money first, and its history stays.</p>

      {edit && <AccountForm account={edit.account} onClose={() => setEdit(null)} onDone={() => { setEdit(null); void load(); }} />}
    </div>
  );
}
