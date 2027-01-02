"use client";

import { useState } from "react";
import { BookOpen, ChevronRight, Loader2, Paintbrush, Pencil, Plus, ScrollText, Trash2, X } from "lucide-react";
import Link from "next/link";
import { apiFetch, API_URL as API } from "@/lib/api";
import { askConfirm, notify } from "@/components/feedback";
import { SearchPill, matches } from "@/components/list-ui";
import { cn } from "@/lib/utils";
import { Group, NoStudio, NumberField, Row, Segmented, Switch, TextArea, TextField, Unsaved, useSettings } from "../_ui";
import { NotFresh, NotLoaded, Waiting } from "@/components/ui/section-state";
import { sendJson, useSaver, type Plan } from "@/lib/saver";
import { isRec, useLast, useSection, type Read } from "@/lib/use-section";
import type { InvoiceDesign } from "@/components/invoice-doc/design";
import { CURRENCY_OPTIONS, fmtMoney } from "@/lib/format";
import { jumpToField } from "@/lib/jump-to-field";
import { AdvanceMismatch } from "@/components/advance-mismatch";
import { advanceMismatch, loadStudioAdvancePct, retuneAdvance } from "@/lib/studio-advance";
import { PayAccountsPane } from "@/components/pay-accounts/pay-accounts-pane";
import { ADVANCE_CHOICES, LATER_NOTE, advanceWords, cleanMode, laterTerms } from "@/lib/quote-advance";

// ─── Payment accounts ─────────────────────────────────────────────────────────
// One list for "where money comes in" and "how clients pay" (Faisal 10-DEC-2026): components/pay-accounts.
export function PaymentPane() {
  return <PayAccountsPane />;
}

// ─── Quotations ───────────────────────────────────────────────────────────────
const DEFAULT_TERMS = `1. 50% advance payment required to confirm booking.
2. Remaining balance due on the event day.
3. Edited photos delivered within 30 working days.
4. Videos delivered within 45 working days.
5. Cancellation with less than 7 days notice will forfeit the advance.
6. Studio is not responsible for circumstances beyond our control.
7. This quotation is valid until the date mentioned above.`;

export function QuotesPane() {
  const { data, patch, studio, patchStudio } = useSettings();
  const qs = studio?.quotes ?? { advanceMode: "required" as const, advanceNote: "" };
  const mode = cleanMode(qs.advanceMode);
  const words = advanceWords(mode, qs.advanceNote);
  /** "Can pay later" also fixes the terms' advance line (Faisal 10-DEC-2026); kept here for Undo. */
  const [termsSwap, setTermsSwap] = useState<{ before: string; after: string; lines: string[] } | null>(null);
  const pickMode = (v: "required" | "later" | "custom") => {
    patchStudio("quotes", { ...qs, advanceMode: v });
    const now = data.defaultTerms ?? DEFAULT_TERMS;
    if (v === "later") {
      const { text, changed } = laterTerms(now);
      if (changed.length) { patch({ defaultTerms: text }); setTermsSwap({ before: now, after: text, lines: changed }); }
    } else if (termsSwap) {
      if (now === termsSwap.after) patch({ defaultTerms: termsSwap.before });
      setTermsSwap(null);
    }
  };
  const undoSwap = () => {
    if (!termsSwap) return;
    if ((data.defaultTerms ?? DEFAULT_TERMS) === termsSwap.after) patch({ defaultTerms: termsSwap.before });
    setTermsSwap(null);
  };
  return (
    <>
      <Group title="Defaults" note="You can still change these on each quotation.">
        <Row id="defaultValidityDays" label="Quote valid for" hint="The quote expires after this many days">
          <NumberField label="Quote valid for" value={Number(data.defaultValidityDays ?? 7)} min={1} max={365} suffix="days"
            onCommit={v => patch({ defaultValidityDays: v })} />
        </Row>
        <Row id="defaultAdvancePercent" label="Advance payment" hint="What the client pays to confirm">
          <NumberField label="Advance payment" value={Number(data.defaultAdvancePercent ?? 50)} min={0} max={100} step={5} suffix="%"
            onCommit={v => {
              // The terms say the same % (Faisal 9-DEC-2026: one place for the advance).
              const terms = data.defaultTerms ?? DEFAULT_TERMS;
              void patch({ defaultAdvancePercent: v, ...(advanceMismatch(terms, v) ? { defaultTerms: retuneAdvance(terms, v) } : {}) }).then(ok => { if (ok) loadStudioAdvancePct(true); });
            }} />
        </Row>
        {studio ? (
          <Row id="quoteAdvanceMode" label="How the client sees the advance" hint="Some clients say no when they must pay first. You can still change it on each quote." stack>
            <Segmented label="How the client sees the advance" value={mode} options={ADVANCE_CHOICES.map(c => ({ value: c.id, label: c.label }))}
              onChange={pickMode} />
            {termsSwap && mode === "later" && (data.defaultTerms ?? DEFAULT_TERMS) === termsSwap.after && (
              <div role="status" className="mt-2.5 flex items-start gap-2.5 rounded-[12px] bg-[#E8F6F1] px-3 py-2.5 text-[12.5px] text-[#0F5C47]">
                <ScrollText className="w-4 h-4 flex-shrink-0 mt-px" />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold">Your terms were changed to match</p>
                  {termsSwap.lines.map(l => <p key={l} className="mt-0.5 text-[#2F6E5C]">&ldquo;{l}&rdquo;</p>)}
                </div>
                <button type="button" onClick={undoSwap} className="h-7 px-2.5 rounded-full bg-white font-semibold text-[#0F5C47] hover:bg-[#F3FBF8] flex-shrink-0">Undo</button>
              </div>
            )}
            {mode !== "required" && (
              <div className="mt-2.5">
                <TextField label="The line under the advance" wide maxLength={200} value={qs.advanceNote ?? ""}
                  placeholder={mode === "later" ? LATER_NOTE : "e.g. Pay half now and the rest on the Holud day"}
                  onCommit={v => patchStudio("quotes", { ...qs, advanceNote: v })} />
              </div>
            )}
            <p className="mt-2 text-[12.5px] text-[#6B6680]">The client sees: <b className="text-[#17151F]">{words.label}</b>{words.note ? ` — ${words.note}` : ""}</p>
          </Row>
        ) : <NoStudio />}
      </Group>
      <Group title="Terms & conditions" note="Printed on every new quotation.">
        <Row id="defaultTerms" label="Terms & conditions" stack>
          <TextArea label="Terms and conditions" rows={9} mono value={data.defaultTerms ?? DEFAULT_TERMS}
            onCommit={v => patch({ defaultTerms: v })} />
          <AdvanceMismatch what="Your terms" text={data.defaultTerms ?? DEFAULT_TERMS} pct={Number(data.defaultAdvancePercent ?? 50)} onFix={v => patch({ defaultTerms: v })} />
        </Row>
      </Group>
    </>
  );
}

// ─── Invoices ─────────────────────────────────────────────────────────────────
export function InvoicesPane() {
  const { data, patch } = useSettings();

  return (
    <>
      <Group title="Design">
        <Link id="set-invoiceDesign" href="/settings/invoice-design" className="flex items-center gap-4 px-4 sm:px-5 py-4 hover:bg-[#F7F5FB]">
          <span className="w-11 h-11 rounded-[14px] bg-[#FBF2FA] text-[#9E3A8C] flex items-center justify-center flex-shrink-0"><Paintbrush className="w-5 h-5" /></span>
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-semibold text-[#17151F]">Invoice designer</span>
            <span className="block text-xs text-[#6B6680] mt-0.5">Template, colours, fonts, logo, signature, paper size, VAT — with a live preview</span>
          </span>
          <ChevronRight className="w-4 h-4 text-[#A29DB3]" />
        </Link>
      </Group>

      <Group title="Payment">
        <Row id="invoiceDueDays" label="Payment due" hint="Days after the program's last event day. 0 = that day itself">
          <NumberField label="Payment due" value={Number(data.invoiceDueDays ?? 60)} min={0} max={365} suffix="days" onCommit={v => patch({ invoiceDueDays: v })} />
        </Row>
      </Group>

      <Group title="Numbering" note="Codes and starting numbers for invoices, programs, quotes, receipts and agreements.">
        <Link href="/settings?pane=numbering" className="flex items-center gap-3 px-4 sm:px-5 py-3.5 hover:bg-[#F7F5FB] text-sm font-semibold text-[#17151F]">
          <span className="flex-1">Open Numbering</span><ChevronRight className="w-4 h-4 text-[#A29DB3]" />
        </Link>
      </Group>
    </>
  );
}

// ─── Tax ──────────────────────────────────────────────────────────────────────
/** One tax setting for the whole studio: the VAT of its invoice design, read and saved on its own here. */
const VAT: Plan = {
  url: "/studio-invoices/design/vat", read: v => (isRec(v) && typeof v.on === "boolean" && typeof v.percent === "number" && typeof v.label === "string" ? v : null), what: "Tax",
  send: async fields => { const r = await sendJson("PATCH", "/studio-invoices/design/vat", fields); return { ...r, record: r.data && typeof r.data.on === "boolean" ? r.data : null }; },
};
type Vat = InvoiceDesign["vat"];
const taxWords = (v: Vat) => (v.on ? `${v.percent}% ${v.label || "VAT"}` : "no tax");

export function TaxPane() {
  const tax = useSaver("vat", VAT), { save } = tax;
  if (!tax.shown || !tax.server) return <Group title="Tax">{tax.failed ? <NotLoaded what="Your tax setting did not load, so it is not known if tax is on." onRetry={() => void tax.load()} /> : <p role="status" className="px-4 sm:px-5 py-4 text-sm text-[#8A8599]">Loading…</p>}</Group>;
  // What is switched here now, and what counts: programs and invoices follow the saved one only.
  const vat = tax.shown as Vat, real = tax.server as Vat, pending = tax.saving || tax.unsaved.length > 0;
  const pct = real.on ? real.percent : 0, label = real.label || "VAT";
  const sub = 50000, t = (sub * pct) / 100;
  return (
    <>
      <Unsaved parts={[tax]} className="mb-4" />
      {tax.failed && <NotFresh className="mb-4" what="Your tax setting could not be read again. What you see is from before." onRetry={() => void tax.load()} />}
      <Group title="Tax" note={<>
        {pending && <span role="status" className="block mb-1 font-semibold text-[#8A4F00]">{tax.unsaved.length ? `Your change is not saved. Still in use: ${taxWords(real)}.` : `Saving… Until then ${taxWords(real)} is used.`}</span>}
        {pct === 0
          ? "No tax is added. Turn it on to add it to every program, its invoice, and new quotes and invoices."
          : `${pct}% ${label} is added to every program and its invoice, and filled in on new quotes and hand-made invoices.`}
      </>}>
        <Row id="taxOn" label="Add tax" hint="Programs that still have money due get the new total too">
          <Switch label="Add tax" on={vat.on} onChange={on => void save({ on })} />
        </Row>
        <Row id="taxLabel" label="Tax name" hint="Shown on documents, like VAT or GST" disabled={!vat.on}>
          <fieldset disabled={!vat.on} className="contents"><TextField label="Tax name" value={vat.label} maxLength={20} align="right" onCommit={v => void save({ label: v || "VAT" })} /></fieldset>
        </Row>
        <Row id="defaultTaxPercent" label="Tax rate" disabled={!vat.on}>
          <fieldset disabled={!vat.on} className="contents"><NumberField label="Tax rate" value={vat.percent} min={0} max={50} step={0.5} suffix="%" onCommit={percent => void save({ percent })} /></fieldset>
        </Row>
      </Group>
      <Group title={pending ? "Example, as it is saved now" : "Example"}>
        <div className="px-4 sm:px-5 py-4 space-y-2 text-sm tabular-nums">
          <div className="flex justify-between text-[#4A4658]"><span>Subtotal</span><span>{fmtMoney(sub)}</span></div>
          {pct > 0 && <div className="flex justify-between text-[#4A4658]"><span>{label} ({pct}%)</span><span>+ {fmtMoney(t)}</span></div>}
          <div className="flex justify-between font-bold text-[#17151F] border-t border-[#EEEBF4] pt-2"><span>Total</span><span>{fmtMoney(sub + t)}</span></div>
        </div>
      </Group>
    </>
  );
}

// ─── Service catalog ──────────────────────────────────────────────────────────
const UNITS = ["service", "hour", "day", "piece", "album", "copy", "session", "package", "item", "GB"];
const CATEGORIES = ["Photography", "Cinematography", "Drone", "Editing", "Album", "Printing", "Other"];
type Item = { id: string; name: string; description?: string; category?: string; unit: string; defaultPrice: number; currency: string; isActive: boolean; sortOrder: number };
const readServices: Read<Item[]> = v => { const l = Array.isArray(v) ? v : isRec(v) ? v.data : null; return Array.isArray(l) && l.every(x => isRec(x) && typeof x.id === "string" && typeof x.name === "string") ? l as Item[] : null; };
const EMPTY = { name: "", description: "", category: "", unit: "service", defaultPrice: "0", currency: "BDT", isActive: true, sortOrder: 0 };

export function CatalogPane() {
  const { data } = useSettings();
  const [gen, setGen] = useState(0);
  const all = useSection(`${API}/service-catalog`, readServices, gen), last = useLast(all), items = last ?? [];
  const load = () => setGen(g => g + 1);
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<{ id: string | null; form: typeof EMPTY } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    if (!editing) return;
    if (!editing.form.name.trim()) { setError("Please enter a name"); jumpToField(); return; }
    const price = Number(editing.form.defaultPrice);
    if (String(editing.form.defaultPrice).trim() === "" || !Number.isFinite(price) || price < 0) { setError("The price must be a number from 0."); return; }
    setSaving(true); setError("");
    const body = { ...editing.form, name: editing.form.name.trim(), defaultPrice: price, category: editing.form.category.trim() || null };
    const r = await sendJson(editing.id ? "PATCH" : "POST", editing.id ? `/service-catalog/${editing.id}` : "/service-catalog", body);
    setSaving(false);
    if (r.status < 200 || r.status >= 300) {
      setError(r.status ? r.message || "Couldn't save. Please try again." : editing.id ? "No answer came, so it may not be saved. Save it again." : "No answer came, so it is not known if it was added. Close this and look in the list before you add it again.");
      if (!r.status) load();
      return;
    }
    notify(editing.id ? "Service updated" : "Service added");
    setEditing(null); load();
  }

  async function remove(it: Item) {
    if (!(await askConfirm({ title: `Remove "${it.name}"?`, message: "It won't be offered on new invoices. Old invoices don't change.", confirmLabel: "Remove", danger: true }))) return;
    const r = await apiFetch(`${API}/service-catalog/${it.id}`, { method: "DELETE" }).catch(() => null);
    load();
    // 404: it is gone already (a first try whose answer got lost).
    if (r?.ok || r?.status === 404) notify("Service removed"); else notify(r ? "Couldn't remove it. Please try again." : "No answer came, so it may still be there. Check the internet and try again.", { error: true });
  }

  const shown = items.filter(i => matches(q, i.name, i.category, i.description));
  const set = (k: keyof typeof EMPTY, v: unknown) => setEditing(e => e && { ...e, form: { ...e.form, [k]: v } });
  const inputCls = "w-full h-11 px-4 rounded-[16px] bg-[#F5F3FA] text-sm text-[#17151F] placeholder:text-[#9893A8] focus:outline-none focus:ring-2 focus:ring-[#5B3FD0]/40";

  return (
    <>
      <div className="flex gap-2 mb-4">
        <div className="flex-1"><SearchPill value={q} onChange={setQ} placeholder="Search services…" /></div>
        <button onClick={() => { setError(""); setEditing({ id: null, form: { ...EMPTY, currency: data.currency || "BDT" } }); }}
          className="h-11 px-4 rounded-full bg-[#7D5CEF] hover:bg-[#6143CF] text-white text-sm font-semibold inline-flex items-center gap-1.5 flex-shrink-0">
          <Plus className="w-4 h-4" /> Add service
        </button>
      </div>

      {last && all.state === "error" && <NotFresh className="mb-4" what="Your services could not be read again. What you see is from before." onRetry={all.retry} />}
      <Group title="Services" note="Pick these when you add lines to an invoice — the price fills in by itself.">
        <div id="set-catalog-list" className="sp-set-row scroll-mt-28 divide-y divide-[#EEEBF4]">
          {!last ? <Waiting s={all} />
           : shown.length === 0 ? (
            <div className="py-10 text-center px-4">
              <BookOpen className="sp-empty-icon" />
              <p className="text-sm font-semibold text-[#17151F]">{q ? `No services match "${q}"` : "No services yet"}</p>
              <p className="text-xs text-[#6B6680] mt-1">{q ? "Try another word." : "Add the services you sell most to invoice faster."}</p>
            </div>
          ) : shown.map(it => (
            <div key={it.id} className="px-4 sm:px-5 py-3 flex items-center gap-3">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-[#17151F] truncate">{it.name}</p>
                <p className="text-xs text-[#6B6680] truncate">{[it.category, `per ${it.unit}`, it.description].filter(Boolean).join(" · ")}</p>
              </div>
              <p className="text-sm font-bold text-[#17151F] tabular-nums flex-shrink-0">{it.currency} {Number(it.defaultPrice).toLocaleString()}</p>
              <button aria-label={`Edit ${it.name}`} onClick={() => { setError(""); setEditing({ id: it.id, form: { name: it.name, description: it.description ?? "", category: it.category ?? "", unit: it.unit, defaultPrice: String(Number(it.defaultPrice)), currency: it.currency, isActive: it.isActive, sortOrder: it.sortOrder } }); }}
                className="w-9 h-9 rounded-full flex items-center justify-center text-[#6B6680] hover:bg-[#F5F3FA] hover:text-[#5B3FD0]"><Pencil className="w-4 h-4" /></button>
              <button aria-label={`Remove ${it.name}`} onClick={() => remove(it)}
                className="w-9 h-9 rounded-full flex items-center justify-center text-[#6B6680] hover:bg-[#FDECEF] hover:text-[#C2304F]"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
        </div>
      </Group>

      {editing && (
        <>
          <div className="sp-backdrop" onClick={() => setEditing(null)} />
          <aside className="sp-drawer flex flex-col" role="dialog" aria-modal="true" aria-label={editing.id ? "Edit service" : "New service"}>
            <div className="px-6 pt-6 pb-4 flex items-start justify-between gap-3 border-b border-[#EEEBF4]">
              <div>
                <p className="text-xs font-semibold text-[#6B6680]">Service catalog</p>
                <h2 className="text-lg font-bold text-[#17151F]">{editing.id ? "Edit service" : "New service"}</h2>
              </div>
              <button onClick={() => setEditing(null)} aria-label="Close" className="w-9 h-9 rounded-full flex items-center justify-center text-[#6B6680] hover:bg-[#F5F3FA]"><X className="w-4 h-4" /></button>
            </div>
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
              {error && <p role="alert" className="text-sm text-[#C2304F] bg-[#FDECEF] rounded-[14px] px-4 py-2.5">{error}</p>}
              <label className="block"><span className="text-xs font-semibold text-[#4A4658]">Name</span>
                <input className={cn(inputCls, "mt-1.5")} value={editing.form.name} onChange={e => set("name", e.target.value)} placeholder="e.g. Wedding Photography" autoFocus /></label>
              <label className="block"><span className="text-xs font-semibold text-[#4A4658]">Description</span>
                <input className={cn(inputCls, "mt-1.5")} value={editing.form.description} onChange={e => set("description", e.target.value)} placeholder="Optional" /></label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block"><span className="text-xs font-semibold text-[#4A4658]">Category</span>
                  <input className={cn(inputCls, "mt-1.5")} list="catalog-cats" value={editing.form.category} onChange={e => set("category", e.target.value)} placeholder="Photography" />
                  <datalist id="catalog-cats">{CATEGORIES.map(c => <option key={c} value={c} />)}</datalist></label>
                <label className="block"><span className="text-xs font-semibold text-[#4A4658]">Per</span>
                  <select className={cn(inputCls, "mt-1.5")} value={editing.form.unit} onChange={e => set("unit", e.target.value)}>
                    {UNITS.map(u => <option key={u} value={u}>{u}</option>)}</select></label>
                <label className="block"><span className="text-xs font-semibold text-[#4A4658]">Price</span>
                  <input className={cn(inputCls, "mt-1.5 tabular-nums")} type="number" min={0} value={editing.form.defaultPrice} onChange={e => set("defaultPrice", e.target.value)} /></label>
                <label className="block"><span className="text-xs font-semibold text-[#4A4658]">Currency</span>
                  <select className={cn(inputCls, "mt-1.5")} value={editing.form.currency} onChange={e => set("currency", e.target.value)}>
                    {CURRENCY_OPTIONS.map(c => <option key={c.value} value={c.value}>{c.value}</option>)}</select></label>
              </div>
            </div>
            <div className="px-6 py-4 border-t border-[#EEEBF4] flex gap-3">
              <button onClick={() => setEditing(null)} className="flex-1 h-11 rounded-full bg-[#F5F3FA] text-[#17151F] text-sm font-semibold hover:bg-[#EEEBF4]">Cancel</button>
              <button onClick={save} disabled={saving}
                className="flex-1 h-11 rounded-full bg-[#7D5CEF] hover:bg-[#6143CF] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2">
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}{editing.id ? "Save" : "Add service"}
              </button>
            </div>
          </aside>
        </>
      )}
    </>
  );
}
