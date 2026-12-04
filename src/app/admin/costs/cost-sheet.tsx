"use client";

/**
 * Add or change one cost. Built for a phone first: the amount and a big number pad, then a tap on a category.
 * The date is today and the title can stay empty (the category's name is used).
 */
import { useMemo, useRef, useState } from "react";
import { Camera, Delete, Loader2, Repeat, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { askConfirm, notify } from "@/components/feedback";
import { PAID_VIA, Sheet, costApi, field, label, money, todayBD, type Cat, type Entry } from "./kit";

const PAID_KEY = "sp_cost_paidvia";
const read = (k: string) => { try { return localStorage.getItem(k) ?? ""; } catch { return ""; } };
const keep = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private window */ } };

export function CostSheet({ entry, cats, usdRate, onClose, onSaved }: {
  entry: Entry | null; cats: Cat[]; usdRate: number; onClose: () => void; onSaved: () => void;
}) {
  // Mounted fresh each time it opens (see the page), so the form starts from the cost being changed, or empty.
  const e0 = entry;
  const [currency, setCurrency] = useState<"BDT" | "USD">(e0?.currency ?? "BDT");
  const [amount, setAmount] = useState(e0 ? String(e0.amount) : "");
  const [rate, setRate] = useState(String(e0?.currency === "USD" ? e0.rate : usdRate));
  const [date, setDate] = useState(e0?.date ?? todayBD());
  const [mainId, setMainId] = useState<string | null>(e0?.category?.id ?? null);
  const [subId, setSubId] = useState<string | null>(e0?.sub?.id ?? null);
  const [title, setTitle] = useState(e0?.title ?? "");
  const [vendor, setVendor] = useState(e0?.vendor ?? "");
  const [paidVia, setPaidVia] = useState(() => e0?.paidVia ?? read(PAID_KEY));
  const [note, setNote] = useState(e0?.note ?? "");
  const [receipt, setReceipt] = useState<string | null>(e0?.receiptUrl ?? null);
  const [monthly, setMonthly] = useState(false);
  const [more, setMore] = useState(!!(e0?.vendor || e0?.note || e0?.receiptUrl));
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const live = useMemo(() => cats.filter(c => !c.archived), [cats]);
  const main = cats.find(c => c.id === mainId) ?? null;
  const subs = main?.subs.filter(s => !s.archived || s.id === subId) ?? [];
  const n = Number(amount);
  const bdt = currency === "USD" ? n * (Number(rate) || 0) : n;
  const fallbackTitle = (subs.find(s => s.id === subId)?.name ?? main?.name ?? "").trim();
  const ready = n > 0 && (currency === "BDT" || Number(rate) > 0) && !!date && !!(title.trim() || fallbackTitle);

  function press(k: string) {
    setAmount(a => {
      if (k === "⌫") return a.slice(0, -1);
      if (k === ".") return a.includes(".") ? a : (a || "0") + ".";
      if (a.includes(".") && a.split(".")[1].length >= 2) return a;
      if (a === "0") return k;
      return (a + k).slice(0, 12);
    });
  }

  async function upload(f: File | undefined) {
    if (!f) return;
    setSending(true);
    try {
      const fd = new FormData();
      fd.append("file", await shrink(f), "receipt.jpg");
      const d = await costApi<{ url: string }>("/receipt", { form: fd });
      setReceipt(d.url);
    } catch (e) { notify((e as Error).message, { error: true }); }
    finally { setSending(false); if (fileRef.current) fileRef.current.value = ""; }
  }

  async function save() {
    if (!ready || busy) return;
    setBusy(true);
    const body = {
      date, title: title.trim() || fallbackTitle, vendor: vendor.trim(), categoryId: subId ?? mainId ?? null,
      amount: Math.round(n * 100) / 100, currency, ...(currency === "USD" ? { rate: Number(rate) } : {}),
      paidVia, note: note.trim(), receiptUrl: receipt ?? "",
    };
    try {
      if (entry) await costApi(`/entries/${entry.id}`, { method: "PATCH", body });
      else {
        await costApi("/entries", { body: { ...body, kind: monthly ? "bill" : "once" } });
        // "Comes back every month": a bill from next month, so it shows when it is due.
        if (monthly) {
          const d = new Date(`${date}T00:00:00Z`);
          const next = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, Math.min(d.getUTCDate(), 28))).toISOString().slice(0, 10);
          await costApi("/bills", { body: { name: body.title, vendor: body.vendor, categoryId: body.categoryId, amount: body.amount, currency, every: "month", nextDue: next, paidVia } }).catch(() => notify("Cost saved, but the monthly bill was not made. Add it in Bills.", { error: true }));
        }
      }
      if (paidVia) keep(PAID_KEY, paidVia);
      notify(entry ? "Cost changed" : `Saved · ${money(body.amount, currency)}`);
      onSaved(); onClose();
    } catch (e) { notify((e as Error).message, { error: true }); }
    finally { setBusy(false); }
  }

  async function remove() {
    if (!entry || busy) return;
    if (!(await askConfirm({ title: "Take this cost out?", message: `${entry.title} · ${money(entry.amount, entry.currency)}. It leaves every total.`, confirmLabel: "Take out", danger: true }))) return;
    setBusy(true);
    try {
      await costApi(`/entries/${entry.id}`, { method: "DELETE" });
      notify("Cost taken out");
      onSaved(); onClose();
    } catch (e) { notify((e as Error).message, { error: true }); }
    finally { setBusy(false); }
  }

  return (
    <Sheet open title={entry ? "Change cost" : "Add a cost"} onClose={onClose}
      footer={
        <>
        {/* The pad: phones only, always in reach above Save. */}
      <div className="sm:hidden grid grid-cols-3 gap-1.5 mb-3">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "⌫"].map(k => (
          <button key={k} type="button" onClick={() => press(k)} aria-label={k === "⌫" ? "Delete last digit" : k}
            className="h-11 rounded-xl bg-slate-800 active:bg-slate-700 text-xl font-semibold text-white flex items-center justify-center">
            {k === "⌫" ? <Delete className="w-5 h-5" /> : k}
          </button>
        ))}
      </div>
        <div className="flex gap-2">
          {entry && <button type="button" onClick={remove} disabled={busy} aria-label="Take this cost out" className="h-14 w-14 rounded-full bg-slate-800 text-rose-300 flex items-center justify-center"><Trash2 className="w-5 h-5" /></button>}
          <button type="button" onClick={save} disabled={!ready || busy} className="flex-1 h-14 rounded-full bg-emerald-500 text-slate-950 font-bold text-[16px] disabled:opacity-40 inline-flex items-center justify-center gap-2">
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}{entry ? "Save changes" : "Save"}
          </button>
        </div>
        </>
      }>
      {/* Amount: stays on top while the rest scrolls. */}
      <div className="text-center sticky top-0 z-10 bg-slate-900 pb-3 -mx-5 px-5">
        <div role="group" aria-label="Currency" className="inline-flex bg-slate-800 rounded-full p-1 text-xs">
          {(["BDT", "USD"] as const).map(c => (
            <button key={c} type="button" aria-pressed={currency === c} onClick={() => setCurrency(c)}
              className={cn("px-3.5 py-1.5 rounded-full font-semibold", currency === c ? "bg-slate-600 text-white" : "text-slate-400")}>{c === "BDT" ? "৳ Taka" : "$ Dollar"}</button>
          ))}
        </div>
        <label className="block mt-3">
          <span className="sr-only">Amount</span>
          <div className="flex items-center justify-center text-[44px] leading-none font-bold text-white tabular-nums">
            <span className="text-slate-500 mr-1">{currency === "USD" ? "$" : "৳"}</span>
            {/* Phones use the pad below; computers type here. */}
            <input value={amount} inputMode="decimal" onChange={e => setAmount(e.target.value.replace(/[^\d.]/g, "").slice(0, 12))} placeholder="0"
              className="hidden sm:block bg-transparent outline-none text-center w-[220px] placeholder:text-slate-600" autoFocus={!entry} />
            <span className={cn("sm:hidden", !amount && "text-slate-600")}>{amount ? Number(amount).toLocaleString("en-IN", { maximumFractionDigits: 2 }) + (amount.endsWith(".") ? "." : "") : "0"}</span>
          </div>
        </label>
        {currency === "USD" && (
          <div className="mt-2 flex items-center justify-center gap-2 text-sm text-slate-400">
            <span>1 $ =</span>
            <input value={rate} inputMode="decimal" onChange={e => setRate(e.target.value.replace(/[^\d.]/g, "").slice(0, 8))} aria-label="Taka for 1 dollar"
              className="w-20 h-9 rounded-lg bg-slate-800 border border-slate-700 text-center text-white tabular-nums outline-none focus:border-emerald-500" />
            <span>৳ · = <b className="text-white tabular-nums">৳{Math.round(bdt || 0).toLocaleString("en-IN")}</b></span>
          </div>
        )}
        <div className="mt-3 flex items-center justify-center gap-2 text-sm">
          <input type="date" value={date} max={todayBD()} onChange={e => setDate(e.target.value)} aria-label="Date"
            className="h-9 rounded-full bg-slate-800 border border-slate-700 px-3 text-slate-200 [color-scheme:dark]" />
          <select value={paidVia} onChange={e => setPaidVia(e.target.value)} aria-label="Paid with"
            className="h-9 rounded-full bg-slate-800 border border-slate-700 px-3 text-slate-200">
            <option value="">Paid with…</option>
            {PAID_VIA.map(p => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
      </div>

      {/* Category */}
      <p className={cn(label, "mt-5")}>What for?</p>
      <div className="flex flex-wrap gap-2">
        {live.map(c => {
          const on = c.id === mainId;
          return (
            <button key={c.id} type="button" aria-pressed={on} onClick={() => { setMainId(on ? null : c.id); setSubId(null); }}
              className={cn("h-10 px-3.5 rounded-full text-sm font-medium inline-flex items-center gap-1.5 border transition-colors", on ? "text-white border-transparent" : "bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700")}
              style={on ? { background: c.color ?? "#10B981" } : undefined}>
              <span>{c.icon}</span>{c.name}
            </button>
          );
        })}
      </div>
      {subs.length > 0 && (
        <div className="mt-2.5 pl-3 border-l-2 border-slate-700 flex flex-wrap gap-1.5">
          {subs.map(s => {
            const on = s.id === subId;
            return (
              <button key={s.id} type="button" aria-pressed={on} onClick={() => setSubId(on ? null : s.id)}
                className={cn("h-9 px-3 rounded-full text-[13px] border", on ? "bg-white text-slate-900 border-white font-semibold" : "bg-slate-800/60 border-slate-700 text-slate-300")}>{s.name}</button>
            );
          })}
        </div>
      )}

      <label className="block mt-4">
        <span className={label}>What was it? <span className="text-slate-500">{fallbackTitle && !title ? `(empty = “${fallbackTitle}”)` : ""}</span></span>
        <input value={title} onChange={e => setTitle(e.target.value)} maxLength={160} placeholder="e.g. Facebook boost — Face Search ad" className={field} />
      </label>

      {!entry && (
        <button type="button" onClick={() => setMonthly(m => !m)} aria-pressed={monthly}
          className={cn("mt-3 w-full h-11 rounded-xl border text-sm font-medium inline-flex items-center justify-center gap-2", monthly ? "bg-emerald-500/15 border-emerald-500/50 text-emerald-200" : "bg-slate-800 border-slate-700 text-slate-300")}>
          <Repeat className="w-4 h-4" />{monthly ? "Comes back every month — a bill will remind you" : "Comes back every month?"}
        </button>
      )}

      {more ? (
        <div className="mt-4 space-y-3">
          <label className="block"><span className={label}>Paid to (company or person)</span><input value={vendor} onChange={e => setVendor(e.target.value)} maxLength={120} placeholder="e.g. Meta, Railway" className={field} /></label>
          <label className="block"><span className={label}>Note</span><textarea value={note} onChange={e => setNote(e.target.value)} maxLength={2000} rows={2} className={cn(field, "h-auto py-2.5")} /></label>
          <div>
            <span className={label}>Receipt</span>
            <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={e => upload(e.target.files?.[0])} />
            {receipt ? (
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <a href={receipt} target="_blank" rel="noreferrer"><img src={receipt} alt="Receipt" className="w-16 h-16 rounded-xl object-cover border border-slate-700" /></a>
                <button type="button" onClick={() => setReceipt(null)} className="text-sm text-rose-300">Remove</button>
              </div>
            ) : (
              <button type="button" onClick={() => fileRef.current?.click()} disabled={sending} className="h-11 px-4 rounded-xl bg-slate-800 border border-slate-700 text-sm text-slate-200 inline-flex items-center gap-2">
                {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}Add a photo
              </button>
            )}
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setMore(true)} className="mt-3 text-sm text-emerald-300 font-medium">+ Paid to, note, receipt</button>
      )}

    </Sheet>
  );
}

/** A receipt photo made smaller before it goes up (long side 1800 px). */
async function shrink(f: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(f);
    const k = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise<Blob>((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error())), "image/jpeg", 0.82));
  } catch { return f; }
}
