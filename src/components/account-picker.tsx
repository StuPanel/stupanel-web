"use client";

import { useEffect, useRef, useState } from "react";
import { NotLoaded } from "@/components/ui/section-state";
import { Banknote, Building2, Landmark, Smartphone, Wallet } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { fmtMoney, formatCurrency } from "@/lib/format";

export interface AccountOption { id: string; name: string; type: string; accountNumber?: string | null; isDefault: boolean }

const ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  cash: Banknote, bkash: Smartphone, nagad: Smartphone, rocket: Smartphone, upay: Smartphone, bank: Building2, other: Wallet,
};

/** Which account a payment method most likely lands in. */
function suggest(list: AccountOption[], method?: string) {
  const want =
    method === "cash" ? ["cash"] :
    method === "mobile_banking" ? ["bkash", "nagad", "rocket", "upay"] :
    method && ["bank_transfer", "cheque", "credit_card", "debit_card", "online_gateway"].includes(method) ? ["bank"] : [];
  // The Main account when it fits the method, else the first that fits (Settings → Payment accounts order).
  return list.find(a => want.includes(a.type) && a.isDefault) ?? list.find(a => want.includes(a.type)) ?? list.find(a => a.isDefault) ?? list[0];
}

let cache: AccountOption[] | null = null;

/**
 * "Which account did the money go into?" — studio cash, bKash, bank…
 * Picks the likely account for the payment method until the user chooses one.
 */
export function AccountPicker({ value, onChange, method, label = "Money went into", className, payOut }: {
  value: string;
  onChange: (id: string) => void;
  method?: string;
  label?: string;
  className?: string;
  /** Money going out: show each account's balance and warn if this amount is more than it holds. */
  payOut?: number;
}) {
  const [list, setList] = useState<AccountOption[]>(cache ?? []);
  const [balances, setBalances] = useState<Record<string, number> | null>(null);
  const touched = useRef(!!value);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let alive = true;
    apiFetch(`${API}/accounts/options`).then(r => r.ok ? r.json() : null).then((d: AccountOption[] | null) => {
      if (!alive) return;
      if (!Array.isArray(d)) { setFailed(true); return; }
      cache = d; setList(d); setFailed(false);
    }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [tries]);

  // Balances are only for people who can see Accounts; others just don't get them.
  const wantBalance = payOut !== undefined;
  useEffect(() => {
    if (!wantBalance) return;
    let alive = true;
    apiFetch(`${API}/accounts`).then(r => r.ok ? r.json() : null).then(d => {
      if (!alive || !Array.isArray(d?.accounts)) return;
      setBalances(Object.fromEntries(d.accounts.map((a: { id: string; balance: number }) => [a.id, Number(a.balance)])));
    }).catch(() => {});
    return () => { alive = false; };
  }, [wantBalance]);
  const picked = balances && value ? balances[value] : undefined;
  const short = payOut !== undefined && picked !== undefined && payOut > 0 && payOut > picked;

  useEffect(() => {
    if (!list.length || touched.current) return;
    const s = suggest(list, method);
    if (s && s.id !== value) onChange(s.id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, method]);

  return (
    <div data-field="wallet" className={cn("space-y-1.5", className)}>
      <p className="text-xs font-medium text-[#4A4658] flex items-center gap-1"><Landmark className="w-3.5 h-3.5" />{label} *</p>
      {list.length === 0 && failed ? (
        <NotLoaded what="Your accounts did not load." onRetry={() => { setFailed(false); setTries(t => t + 1); }} className="py-3" />
      ) : list.length === 0 ? (
        <div className="h-10 rounded-lg bg-[#F1EFF6] animate-pulse" />
      ) : (
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={label}>
          {list.map(a => {
            const Icon = ICON[a.type] ?? Wallet;
            const on = a.id === value;
            return (
              <button key={a.id} type="button" role="radio" aria-checked={on}
                onClick={() => { touched.current = true; onChange(a.id); }}
                className={cn("h-9 px-3 rounded-full text-[12px] font-semibold inline-flex items-center gap-1.5 border transition-colors",
                  on ? "bg-[#17151F] text-white border-[#17151F]" : "bg-white text-[#4A4658] border-[#E4E0EC] hover:border-[#B5B0C4]")}>
                <Icon className="w-3.5 h-3.5" />{a.name}
                {a.accountNumber && <span className={cn("font-normal", on ? "text-white/70" : "text-[#8A8599]")}>··{a.accountNumber.slice(-4)}</span>}
                {balances && balances[a.id] !== undefined && (
                  <span className={cn("font-semibold tabular-nums", balances[a.id] < 0 ? (on ? "text-rose-200" : "text-[#C2304F]") : (on ? "text-white/75" : "text-[#6B6680]"))}>
                    {fmtMoney(balances[a.id])}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
      {short && (
        <p role="alert" className="text-[12px] font-medium text-[#823072] bg-[#FBF2FA] rounded-xl px-3 py-2">
          This account has only {fmtMoney(picked!)}. After this payment it will be −{formatCurrency(payOut! - picked!)}.
        </p>
      )}
    </div>
  );
}
