"use client";
/**
 * Add or edit a payment account (Settings → Payment accounts and Accounts use this one form).
 * Faisal 10-DEC-2026 design: https://claude.ai/artifact/4dUW22S1SEnB6ut3oUU1Qm (board 2).
 */
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Banknote, Building2, ImagePlus, Loader2, PlusCircle, Trash2, X } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { askConfirm, notify } from "@/components/feedback";
import { BANK_KINDS, MOBILE_KINDS, PROVIDERS, isMobile, providerOf, showNumber, type StudioAccount } from "@/lib/pay-accounts";

const inputCls = "w-full h-12 px-4 rounded-[14px] bg-white border border-[#DCE6E3] text-[15px] text-[#0F2E2A] placeholder:text-[#9AADA9] focus:outline-none focus:ring-2 focus:ring-[#0B7F60]/30 focus:border-[#0B7F60]";

/** A provider's tile: the brand colour with its letters, or an icon for bank / cash / other. */
export function ProviderMark({ provider, size = 44 }: { provider: string; size?: number }) {
  const p = providerOf(provider);
  const Icon = provider === "bank" ? Building2 : provider === "cash" ? Banknote : PlusCircle;
  return (
    <span aria-hidden="true" className="rounded-[12px] flex items-center justify-center font-extrabold flex-shrink-0"
      style={{ width: size, height: size, background: p.bg, color: p.fg, fontSize: Math.round(size * 0.34), borderRadius: Math.round(size * 0.28) }}>
      {p.mark || <Icon style={{ width: size * 0.5, height: size * 0.5 }} />}
    </span>
  );
}

function Toggle({ on, onChange, label, sub, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; sub: string; disabled?: boolean }) {
  return (
    <div className={cn("flex items-center gap-3 px-4 py-3.5", disabled && "opacity-55")}>
      <div className="flex-1 min-w-0"><p className="text-[15px] font-bold text-[#0F2E2A]">{label}</p><p className="text-[13px] text-[#4A6762]">{sub}</p></div>
      <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)}
        className={cn("relative inline-flex w-[46px] h-[28px] rounded-full transition-colors flex-shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7F60] focus-visible:ring-offset-2", on ? "bg-[#0B7F60]" : "bg-[#DCE6E3]")}>
        <span className={cn("absolute top-[3px] w-[22px] h-[22px] rounded-full bg-white shadow transition-transform", on ? "translate-x-[21px]" : "translate-x-[3px]")} />
      </button>
    </div>
  );
}

export function AccountForm({ account, onDone, onClose }: { account?: StudioAccount; onDone: () => void; onClose: () => void }) {
  const [f, setF] = useState({
    type: account?.type ?? "bkash", name: account?.name ?? "", kind: account?.kind ?? "",
    accountNumber: account?.accountNumber ?? "", accountName: account?.accountName ?? "",
    bankName: account?.bankName ?? "", branch: account?.branch ?? "", routingNumber: account?.routingNumber ?? "",
    showToClients: account ? !!account.showToClients : true, qrUrl: account?.qrUrl ?? "", payLink: account?.payLink ?? "",
    clientNote: account?.clientNote ?? "", isDefault: account?.isDefault ?? false, isActive: account?.isActive ?? true,
    openingBalance: account ? String(account.openingBalance ?? 0) : "",
  });
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const set = (p: Partial<typeof f>) => { setErr(""); setF(o => ({ ...o, ...p })); };
  const mobile = isMobile(f.type);
  const cash = f.type === "cash";
  const p = providerOf(f.type);
  // The name inside StuPanel follows the choice until it is typed by hand.
  const named = useRef(!!account);
  useEffect(() => {
    if (named.current) return;
    const k = [...MOBILE_KINDS, ...BANK_KINDS].find(x => x.id === f.kind)?.label;
    set({ name: f.type === "bank" ? (f.bankName.trim() || "Bank") : f.type === "cash" ? "Studio Cash" : `${p.label}${k ? ` ${k}` : ""}` });
  }, [f.type, f.kind, f.bankName]); // eslint-disable-line react-hooks/exhaustive-deps
  const numberChanged = !!account && account.showToClients && (account.accountNumber ?? "") !== f.accountNumber.trim();

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  async function upload(file?: File | null) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) { setErr("Pick a JPG, PNG or WebP picture."); return; }
    if (file.size > 3 * 1024 * 1024) { setErr("The picture is over 3 MB."); return; }
    setUploading(true);
    const body = new FormData(); body.append("file", file);
    const r = await apiFetch(`${API}/accounts/qr`, { method: "POST", body }).catch(() => null);
    setUploading(false);
    const d = await r?.json().catch(() => ({}));
    if (!r?.ok || !d?.url) { setErr(d?.message || "Could not upload the picture."); return; }
    set({ qrUrl: d.url });
  }

  async function save() {
    if (f.name.trim().length < 2) { setErr("Give the account a name."); return; }
    if (!cash && f.showToClients && !f.accountNumber.trim()) { setErr("Add the number — clients need it to pay."); return; }
    setSaving(true);
    const body: Record<string, unknown> = {
      name: f.name.trim(), type: f.type, kind: cash || f.type === "other" ? "" : f.kind,
      accountNumber: cash ? "" : f.accountNumber, accountName: f.accountName, bankName: f.bankName, branch: f.branch,
      routingNumber: f.type === "bank" ? f.routingNumber : "", showToClients: cash ? false : f.showToClients,
      qrUrl: cash ? "" : f.qrUrl, payLink: cash ? "" : f.payLink.trim(), clientNote: cash ? "" : f.clientNote,
      isDefault: f.isDefault, openingBalance: Number(f.openingBalance) || 0,
      ...(account ? { isActive: f.isActive } : {}),
    };
    if (account && account.type === f.type) delete body.type;
    const r = await apiFetch(`${API}/accounts${account ? `/${account.id}` : ""}`, {
      method: account ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    }).catch(() => null);
    setSaving(false);
    if (!r?.ok) { const b = await r?.json().catch(() => ({})); setErr(Array.isArray(b?.message) ? b.message[0] : b?.message || "Could not save — check your internet."); return; }
    notify(account ? "Account saved" : "Account added");
    onDone();
  }

  async function remove() {
    if (!account || !(await askConfirm({ title: `Remove ${account.name}?`, message: "Only when its balance is 0. Its history and old receipts stay as they are.", danger: true, confirmLabel: "Remove" }))) return;
    const r = await apiFetch(`${API}/accounts/${account.id}/archive`, { method: "POST" }).catch(() => null);
    if (!r?.ok) { const b = await r?.json().catch(() => ({})); notify(b?.message || "Could not remove", { error: true }); return; }
    notify("Account removed"); onDone();
  }

  return (
    <div className="sp-backdrop z-50" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label={account ? "Edit account" : "Add account"} className="sp-drawer pointer-events-auto sm:max-w-[520px] flex flex-col bg-white">
        <div className="flex items-center gap-3 px-6 pt-6 pb-4 border-b border-[#E8EFED]">
          <ProviderMark provider={f.type} size={40} />
          <div className="flex-1 min-w-0">
            <h2 className="text-[20px] font-bold text-[#0F2E2A] leading-tight">{account ? "Edit account" : "Add account"}</h2>
            <p className="text-[13px] text-[#4A6762] truncate">{f.name || "Where your money comes in"}{account?.isDefault ? " · Main account" : ""}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="w-10 h-10 rounded-full bg-[#EEF4F2] text-[#1F3F3A] flex items-center justify-center"><X className="w-4 h-4" /></button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          <div>
            <p className="text-[13px] font-bold text-[#1F3F3A] mb-2.5">Which account</p>
            <div className="grid grid-cols-4 gap-2">
              {PROVIDERS.map(o => {
                const on = f.type === o.id;
                const locked = !!account && !on;
                return (
                  <button key={o.id} type="button" aria-pressed={on} disabled={locked} aria-label={o.label} title={locked ? "An account keeps its kind. Add a new one instead." : undefined}
                    onClick={() => set({ type: o.id, kind: "" })}
                    className={cn("h-[72px] rounded-[16px] flex flex-col items-center justify-center gap-1.5 text-[13px] font-bold transition-colors", on ? "bg-[#E3F4EE] ring-2 ring-[#0B7F60] text-[#0F2E2A]" : "bg-[#EEF4F2] text-[#1F3F3A] hover:bg-[#E6EFEC]", locked && "opacity-40 cursor-not-allowed hover:bg-[#EEF4F2]")}>
                    <ProviderMark provider={o.id} size={28} />{o.label}
                  </button>
                );
              })}
            </div>
          </div>

          {(mobile || f.type === "bank") && (
            <div>
              <p className="text-[13px] font-bold text-[#1F3F3A] mb-2.5">{mobile ? `Kind of ${p.label} account` : "Kind of bank account"}</p>
              <div role="radiogroup" aria-label="Kind of account" className={cn("grid gap-1 p-1 rounded-[16px] bg-[#EEF4F2]", mobile ? "grid-cols-3" : "grid-cols-2")}>
                {(mobile ? MOBILE_KINDS : BANK_KINDS).map(k => (
                  <button key={k.id} type="button" role="radio" aria-checked={f.kind === k.id} onClick={() => set({ kind: f.kind === k.id ? "" : k.id })}
                    className={cn("min-h-[52px] rounded-[12px] text-[14px] font-bold leading-tight transition-colors", f.kind === k.id ? "bg-white text-[#0F2E2A] shadow-[0_1px_3px_rgba(15,46,42,.12)]" : "text-[#4A6762] hover:text-[#0F2E2A]")}>
                    {k.label}{"sub" in k && <span className="block text-[12px] font-semibold text-[#6B8580]">{k.sub}</span>}
                  </button>
                ))}
              </div>
            </div>
          )}

          {!cash && (
            <div className="grid sm:grid-cols-2 gap-3">
              <div><label htmlFor="pa-num" className="block mb-1.5 text-[13px] font-bold text-[#1F3F3A]">{f.type === "bank" ? "Account number" : f.type === "rocket" ? "Rocket number (12 digits)" : "Number"}</label>
                <input id="pa-num" value={f.accountNumber} onChange={e => set({ accountNumber: e.target.value })} inputMode={mobile ? "tel" : "text"} placeholder={mobile ? (f.type === "rocket" ? "01712-345678-9" : "01712-345678") : ""} className={cn(inputCls, "tabular-nums")} /></div>
              <div><label htmlFor="pa-holder" className="block mb-1.5 text-[13px] font-bold text-[#1F3F3A]">Account name</label>
                <input id="pa-holder" value={f.accountName} onChange={e => set({ accountName: e.target.value })} placeholder="Name on the account" className={inputCls} /></div>
            </div>
          )}
          {f.type === "bank" && (
            <div className="grid sm:grid-cols-3 gap-3">
              <div><label htmlFor="pa-bank" className="block mb-1.5 text-[13px] font-bold text-[#1F3F3A]">Bank</label><input id="pa-bank" value={f.bankName} onChange={e => set({ bankName: e.target.value })} placeholder="City Bank" className={inputCls} /></div>
              <div><label htmlFor="pa-branch" className="block mb-1.5 text-[13px] font-bold text-[#1F3F3A]">Branch</label><input id="pa-branch" value={f.branch} onChange={e => set({ branch: e.target.value })} placeholder="Feni" className={inputCls} /></div>
              <div><label htmlFor="pa-routing" className="block mb-1.5 text-[13px] font-bold text-[#1F3F3A]">Routing</label><input id="pa-routing" value={f.routingNumber} onChange={e => set({ routingNumber: e.target.value })} inputMode="numeric" className={cn(inputCls, "tabular-nums")} /></div>
            </div>
          )}

          {!cash && f.type !== "other" && (
            <div className="flex gap-3.5 items-stretch">
              <div className="w-[120px] flex-shrink-0 rounded-[18px] bg-[#F4F7F6] border border-[#DCE6E3] flex items-center justify-center p-2.5 min-h-[120px]">
                {/* eslint-disable-next-line @next/next/no-img-element -- the studio's own uploaded picture, any size */}
                {f.qrUrl
                  ? <img src={f.qrUrl} alt="Your QR code" className="max-w-full max-h-[100px] rounded-[8px] object-contain" />
                  : <ImagePlus className="w-7 h-7 text-[#9AADA9]" aria-hidden="true" />}
              </div>
              <div className="flex-1 min-w-0 flex flex-col gap-2">
                <p className="text-[13px] font-bold text-[#1F3F3A]">{mobile && f.kind === "merchant" ? "Merchant QR code" : "QR code"} <span className="font-medium text-[#6B8580]">— optional</span></p>
                <p className="text-[13px] leading-[19px] text-[#4A6762]">A photo or screenshot of the QR from your {mobile ? `${p.label} app` : "bank app"}. Clients scan it, or save it on a phone.</p>
                <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={e => { void upload(e.target.files?.[0]); e.target.value = ""; }} />
                <div className="flex gap-2 flex-wrap">
                  <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} className="h-9 px-3.5 rounded-full bg-[#EEF4F2] text-[13px] font-bold text-[#1F3F3A] inline-flex items-center gap-1.5">
                    {uploading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}{f.qrUrl ? "Change" : "Add QR picture"}
                  </button>
                  {f.qrUrl && <button type="button" onClick={() => set({ qrUrl: "" })} className="h-9 px-3.5 rounded-full text-[13px] font-bold text-[#B42335]">Remove</button>}
                </div>
              </div>
            </div>
          )}

          {!cash && (
            <div><label htmlFor="pa-link" className="block mb-1.5 text-[13px] font-bold text-[#1F3F3A]">Payment link <span className="font-medium text-[#6B8580]">— optional</span></label>
              <input id="pa-link" value={f.payLink} onChange={e => set({ payLink: e.target.value })} inputMode="url" placeholder="https://…" className={inputCls} />
              <p className="mt-1.5 text-[13px] text-[#4A6762]">Clients get a “Pay with {p.label}” button that opens it.</p></div>
          )}
          {!cash && (
            <div><label htmlFor="pa-note" className="block mb-1.5 text-[13px] font-bold text-[#1F3F3A]">Note for the client <span className="font-medium text-[#6B8580]">— optional</span></label>
              <input id="pa-note" value={f.clientNote} maxLength={200} onChange={e => set({ clientNote: e.target.value })} placeholder="Reference: your name or invoice number" className={inputCls} /></div>
          )}

          <div><label htmlFor="pa-name" className="block mb-1.5 text-[13px] font-bold text-[#1F3F3A]">Name in StuPanel</label>
            <input id="pa-name" value={f.name} onChange={e => { named.current = true; set({ name: e.target.value }); }} className={inputCls} />
            <p className="mt-1.5 text-[13px] text-[#4A6762]">Only you see it, in Accounts and Record payment.</p></div>

          <div className="rounded-[18px] bg-[#F4F7F6] divide-y divide-[#E8EFED]">
            {!cash && <Toggle on={f.showToClients} onChange={v => set({ showToClients: v })} label="Show to clients" sub="On quotes, invoices, emails and the client portal" />}
            <Toggle on={f.isDefault} onChange={v => set({ isDefault: v })} label="Main account" sub="Shown first, and picked first in Record payment" disabled={account?.isDefault} />
            {account && !account.isDefault && <Toggle on={f.isActive} onChange={v => set({ isActive: v })} label="In use" sub="Off hides it everywhere, for you and clients" />}
          </div>

          <div><label htmlFor="pa-open" className="block mb-1.5 text-[13px] font-bold text-[#1F3F3A]">Money already in it</label>
            <input id="pa-open" value={f.openingBalance} onChange={e => set({ openingBalance: e.target.value.replace(/[^\d.-]/g, "") })} inputMode="decimal" placeholder="0" className={cn(inputCls, "tabular-nums")} />
            <p className="mt-1.5 text-[13px] text-[#4A6762]">What this account had before you started using StuPanel.</p></div>

          {numberChanged && f.showToClients && (
            <p role="status" className="flex gap-2.5 rounded-[18px] bg-[#FFF3E0] px-3.5 py-3 text-[13px] leading-[19px] text-[#7A4800]">
              <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-px" />
              <span><b>You changed the number.</b> Open quotes, invoices and the client portal show {showNumber(f.accountNumber) || "the new number"} as soon as you save. Emails already sent keep the old one.</span>
            </p>
          )}
          {err && <p role="alert" className="rounded-[14px] bg-[#FDECEF] px-3.5 py-2.5 text-[13px] font-semibold text-[#B42335]">{err}</p>}
          {account && !account.isDefault && (
            <button type="button" onClick={remove} className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[#B42335]"><Trash2 className="w-3.5 h-3.5" />Remove this account</button>
          )}
        </div>

        <div className="flex gap-2.5 px-6 py-4 border-t border-[#E8EFED] bg-white">
          <button type="button" onClick={onClose} className="flex-1 h-12 rounded-full bg-[#EEF4F2] text-[15px] font-bold text-[#1F3F3A]">Cancel</button>
          <button type="button" onClick={save} disabled={saving || uploading} className="flex-[2] h-12 rounded-full bg-[#0B7F60] hover:bg-[#0A7259] text-white text-[15px] font-bold inline-flex items-center justify-center gap-2 shadow-[0_8px_20px_-8px_rgba(11,127,96,.55)] disabled:opacity-60">
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}{account ? "Save account" : "Add account"}
          </button>
        </div>
      </div>
    </div>
  );
}
