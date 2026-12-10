"use client";
/**
 * "How to pay" on the client's pages (quote, invoice, portal): the studio's payment accounts as they are
 * now — Main first with its QR, copy buttons and pay link, then the other ways. Faisal 10-DEC-2026 design,
 * board 3: https://claude.ai/artifact/4dUW22S1SEnB6ut3oUU1Qm
 */
import { useState } from "react";
import { ArrowUpRight, Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";
import { bankText, providerOf, showNumber, type PayAccount } from "@/lib/pay-accounts";
import { ProviderMark } from "./account-form";
import { IPaid, type PaidTarget } from "./i-paid";

async function copyText(t: string) {
  try { await navigator.clipboard.writeText(t); return true; }
  catch {
    const ta = document.createElement("textarea"); ta.value = t; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand("copy"); ta.remove(); return ok;
  }
}

function CopyButton({ text, label = "Copy", what }: { text: string; label?: string; what: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" aria-label={`${label} ${what}`} onClick={async () => { if (await copyText(text)) { setDone(true); setTimeout(() => setDone(false), 1600); } }}
      className={cn("h-9 px-3.5 rounded-full text-[13px] font-bold inline-flex items-center gap-1.5 flex-shrink-0 transition-colors", done ? "bg-[#E6F4EC] text-[#1C7A4A]" : "bg-[#EEF4F2] text-[#0B7F60] hover:bg-[#E3F4EE]")}>
      {done ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}{done ? "Copied" : label}
    </button>
  );
}

const subOf = (a: PayAccount) => [a.how, a.accountName].filter(Boolean).join(" · ");

function BankLines({ a }: { a: PayAccount }) {
  const rows: [string, string | null][] = [["Name", a.accountName], ["Account", a.number], ["Bank", a.bankName], ["Branch", a.branch], ["Routing", a.routing]];
  return (
    <dl className="mt-2.5 grid grid-cols-[84px_minmax(0,1fr)] gap-y-1 text-[13px]">
      {rows.filter(([, v]) => v).map(([k, v]) => (<div key={k} className="contents"><dt className="font-semibold text-[#6B8580]">{k}</dt><dd className="font-semibold text-[#0F2E2A] tabular-nums break-words">{v}</dd></div>))}
    </dl>
  );
}

export function HowToPay({ accounts, title = "How to pay", className, paid }: { accounts: PayAccount[]; title?: string; className?: string; /** Shows "I've paid — tell the studio" under the accounts. */ paid?: PaidTarget }) {
  if (!accounts?.length) return null;
  const [main, ...rest] = accounts;
  const p = providerOf(main.provider);
  const bank = main.provider === "bank";
  return (
    <section aria-label={title} className={cn("space-y-3", className)}>
      <h2 className="text-[17px] font-bold text-[#0F2E2A]">{title}</h2>
      <div className="bg-white rounded-[22px] border border-[#E8EFED] p-4">
        <div className="flex items-center gap-2.5">
          <ProviderMark provider={main.provider} size={40} />
          <div className="flex-1 min-w-0"><p className="text-[16px] font-bold text-[#0F2E2A]">{main.title}{main.how && !bank ? ` ${main.how}` : ""}</p>{(bank ? subOf(main) : main.accountName) && <p className="text-[13px] text-[#4A6762] truncate">{bank ? subOf(main) : main.accountName}</p>}</div>
          {rest.length > 0 && <span className="text-[12px] font-bold px-2.5 py-0.5 rounded-full bg-[#E3F4EE] text-[#0A7259]">Main</span>}
        </div>
        {main.qrUrl && (
          <div className="flex gap-3.5 items-center mt-3.5">
            {/* eslint-disable-next-line @next/next/no-img-element -- the studio's QR picture, kept as uploaded */}
            <img src={main.qrUrl} alt={`${main.title} QR code`} className="w-[128px] h-[128px] object-contain rounded-[14px] border border-[#DCE6E3] bg-white p-1.5 flex-shrink-0" />
            <div className="min-w-0 space-y-2">
              <p className="text-[13px] leading-[19px] text-[#4A6762]">Scan it in the {bank ? "bank" : p.label} app, or save the picture and pick it from “Scan QR”.</p>
              <a href={main.qrUrl} target="_blank" rel="noopener noreferrer" className="h-9 px-3.5 rounded-full bg-[#EEF4F2] text-[13px] font-bold text-[#1F3F3A] inline-flex items-center">Save QR</a>
            </div>
          </div>
        )}
        {bank ? <BankLines a={main} /> : (
          <div className="flex items-center gap-2.5 mt-3.5 px-3 py-2.5 rounded-[14px] bg-[#F4F7F6]">
            <div className="flex-1 min-w-0"><p className="text-[12px] font-semibold text-[#6B8580]">{main.kind === "merchant" ? "Merchant number" : main.kind === "agent" ? "Agent number" : "Number"}</p><p className="text-[19px] font-extrabold text-[#0F2E2A] tabular-nums">{showNumber(main.number)}</p></div>
            <CopyButton text={main.number} what={`${main.title} number`} />
          </div>
        )}
        {bank && <div className="mt-3"><CopyButton text={bankText(main)} label="Copy all" what="bank details" /></div>}
        {main.note && <p className="mt-2.5 text-[13px] text-[#4A6762]">{main.note}</p>}
        {main.payLink && (
          <a href={main.payLink} target="_blank" rel="noopener noreferrer" className="mt-3 h-12 rounded-full text-[15px] font-bold flex items-center justify-center gap-2"
            style={{ background: bank ? "#0B7F60" : p.bg, color: bank ? "#fff" : p.fg }}>
            Pay with {bank ? main.title : p.label}<ArrowUpRight className="w-4 h-4" />
          </a>
        )}
      </div>

      {rest.length > 0 && (
        <>
          <p className="text-[13px] font-bold text-[#1F3F3A]">Other ways</p>
          <ul className="bg-white rounded-[22px] border border-[#E8EFED] divide-y divide-[#E8EFED]">
            {rest.map(a => (
              <li key={a.id} className="px-4 py-3.5">
                <div className="flex items-center gap-2.5">
                  <ProviderMark provider={a.provider} size={36} />
                  <div className="flex-1 min-w-0">
                    <p className="text-[15px] font-bold text-[#0F2E2A]">{a.title}{a.how && <span className="text-[13px] font-semibold text-[#4A6762]"> · {a.how}</span>}</p>
                    {a.provider !== "bank" && <p className="text-[14px] text-[#0F2E2A] tabular-nums">{showNumber(a.number)}</p>}
                  </div>
                  <CopyButton text={a.provider === "bank" ? bankText(a) : a.number} label={a.provider === "bank" ? "Copy all" : "Copy"} what={`${a.title} details`} />
                </div>
                {a.provider === "bank" && <BankLines a={a} />}
                {a.note && <p className="mt-1.5 text-[13px] text-[#4A6762]">{a.note}</p>}
                {(a.qrUrl || a.payLink) && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {a.qrUrl && <a href={a.qrUrl} target="_blank" rel="noopener noreferrer" className="h-8 px-3 rounded-full bg-[#EEF4F2] text-[12.5px] font-bold text-[#1F3F3A] inline-flex items-center">See QR</a>}
                    {a.payLink && <a href={a.payLink} target="_blank" rel="noopener noreferrer" className="h-8 px-3 rounded-full bg-[#EEF4F2] text-[12.5px] font-bold text-[#0B7F60] inline-flex items-center gap-1">Pay online<ArrowUpRight className="w-3.5 h-3.5" /></a>}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      {paid && <IPaid accounts={accounts} target={paid} />}
    </section>
  );
}
