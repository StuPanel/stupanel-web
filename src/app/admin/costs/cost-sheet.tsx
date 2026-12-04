"use client";

/**
 * Add or change one cost, in the way of the Money Manager app Faisal uses every day (4-DEC-2026):
 * a few clean rows (Date, Amount, Category, Paid with, Note), and one panel at the bottom that changes with the row.
 * Amount → number pad; Done → categories; a category → its sub-categories; then Paid with; then the note.
 * Each tap moves on by itself. "Continue" saves and starts the next cost at once.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Camera, ChevronLeft, Delete, Loader2, Repeat, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { askConfirm, notify } from "@/components/feedback";
import { PAID_VIA, Sheet, costApi, dayName, money, todayBD, type Cat, type Entry } from "./kit";

const PAID_KEY = "sp_cost_paidvia";
const read = (k: string) => { try { return localStorage.getItem(k) ?? ""; } catch { return ""; } };
const keep = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private window */ } };

type Panel = "amount" | "category" | "paid" | null;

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
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [saved, setSaved] = useState(0);
  /** Which bottom panel is open; a new cost starts on the number pad. */
  const [panel, setPanel] = useState<Panel>(e0 ? null : "amount");
  /** Inside the category panel: the main category whose sub-categories are shown. */
  const [opened, setOpened] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const noteRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);

  const live = useMemo(() => cats.filter(c => !c.archived), [cats]);
  const main = cats.find(c => c.id === mainId) ?? null;
  const sub = main?.subs.find(s => s.id === subId) ?? null;
  const n = Number(amount);
  const bdt = currency === "USD" ? n * (Number(rate) || 0) : n;
  const fallbackTitle = (sub?.name ?? main?.name ?? "").trim();
  const ready = n > 0 && (currency === "BDT" || Number(rate) > 0) && !!date && !!(title.trim() || fallbackTitle);

  const toNote = () => { setPanel(null); setTimeout(() => noteRef.current?.focus(), 60); };
  const press = useCallback((k: string) => {
    setAmount(a => {
      if (k === "⌫") return a.slice(0, -1);
      if (k === ".") return a.includes(".") ? a : (a || "0") + ".";
      if (a.includes(".") && a.split(".")[1].length >= 2) return a;
      if (a === "0") return k;
      return (a + k).slice(0, 12);
    });
  }, []);
  const doneAmount = () => { if (mainId) { setPanel(paidVia ? null : "paid"); if (paidVia) toNote(); } else { setOpened(null); setPanel("category"); } };
  const pickMain = (c: Cat) => {
    setMainId(c.id); setSubId(null);
    if (c.subs.some(s => !s.archived)) setOpened(c.id);
    else { setOpened(null); setPanel("paid"); }
  };
  const pickSub = (id: string | null) => { setSubId(id); setOpened(null); setPanel("paid"); };
  const pickPaid = (p: string) => { setPaidVia(p); toNote(); };

  // A computer keyboard types into the number pad too.
  useEffect(() => {
    if (panel !== "amount") return;
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT" || (e.target as HTMLElement)?.tagName === "TEXTAREA") return;
      if (/^[0-9.]$/.test(e.key)) { press(e.key); e.preventDefault(); }
      else if (e.key === "Backspace") { press("⌫"); e.preventDefault(); }
      else if (e.key === "Enter") { doneAmount(); e.preventDefault(); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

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

  /** Save. "Continue" keeps the sheet open with a fresh form (same date and payment), for the next cost. */
  async function save(next = false) {
    if (busy) return;
    if (!ready) {
      if (!(n > 0)) setPanel("amount");
      else if (!fallbackTitle && !title.trim()) { setOpened(null); setPanel("category"); }
      notify(!(n > 0) ? "Type the amount." : "Pick a category or write the note.", { error: true });
      return;
    }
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
        // "Repeat every month": a bill from next month, so it shows when it is due.
        if (monthly) {
          const d = new Date(`${date}T00:00:00Z`);
          const nextDue = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, Math.min(d.getUTCDate(), 28))).toISOString().slice(0, 10);
          await costApi("/bills", { body: { name: body.title, vendor: body.vendor, categoryId: body.categoryId, amount: body.amount, currency, every: "month", nextDue, paidVia } }).catch(() => notify("Cost saved, but the monthly bill was not made. Add it in Bills.", { error: true }));
        }
      }
      if (paidVia) keep(PAID_KEY, paidVia);
      notify(entry ? "Cost changed" : `Saved · ${money(body.amount, currency)}`);
      onSaved();
      if (next && !entry) {
        setAmount(""); setMainId(null); setSubId(null); setTitle(""); setVendor(""); setNote(""); setReceipt(null); setMonthly(false);
        setSaved(s => s + 1); setPanel("amount");
      } else onClose();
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

  const shownAmount = amount ? `${currency === "USD" ? "$" : "৳"} ${Number(amount).toLocaleString("en-IN", { maximumFractionDigits: 2 })}${amount.endsWith(".") ? "." : ""}` : "";
  const catText = main ? `${main.icon ?? ""} ${main.name}${sub ? ` › ${sub.name}` : ""}`.trim() : "";
  const openedCat = live.find(c => c.id === opened) ?? null;

  return (
    <Sheet open tall title={entry ? "Change cost" : saved ? `Add a cost · ${saved} saved` : "Add a cost"} onClose={onClose}
      footer={
        <>
          {/* ── The bottom panel: changes with the row ───────────────────── */}
          {panel && (
            <div className="-mx-5 -mt-4 mb-3 bg-slate-950/60 border-b border-slate-800">
              <div className="flex items-center h-11 px-4 bg-slate-800/80">
                {panel === "category" && openedCat ? (
                  <button type="button" onClick={() => setOpened(null)} className="inline-flex items-center gap-1 text-sm text-slate-200"><ChevronLeft className="w-4 h-4" />{openedCat.icon} {openedCat.name}</button>
                ) : <span className="text-sm font-medium text-slate-300">{panel === "amount" ? "Amount" : panel === "category" ? "Category" : "Paid with"}</span>}
                <button type="button" onClick={() => { setPanel(null); setOpened(null); }} aria-label="Close the panel" className="ml-auto w-9 h-9 rounded-full text-slate-400 hover:text-white flex items-center justify-center"><X className="w-4 h-4" /></button>
              </div>

              {panel === "amount" && (
                <>
                  <div className="flex items-stretch bg-slate-900">
                    {(["BDT", "USD"] as const).map(c => (
                      <button key={c} type="button" aria-pressed={currency === c} onClick={() => setCurrency(c)}
                        className={cn("w-16 h-11 text-lg font-semibold", currency === c ? "bg-slate-700 text-white" : "text-slate-400 hover:text-white")}>{c === "BDT" ? "৳" : "$"}</button>
                    ))}
                    {currency === "USD" && (
                      <label className="ml-auto flex items-center gap-2 pr-4 text-xs text-slate-400">
                        1 $ =
                        <input value={rate} inputMode="decimal" onChange={e => setRate(e.target.value.replace(/[^\d.]/g, "").slice(0, 8))} aria-label="Taka for 1 dollar"
                          className="w-16 h-8 rounded-lg bg-slate-800 border border-slate-700 text-center text-sm text-white tabular-nums outline-none focus:border-emerald-500" />
                        ৳
                      </label>
                    )}
                  </div>
                  <div className="grid grid-cols-4 bg-slate-800 gap-px">
                    {["1", "2", "3", "⌫", "4", "5", "6", "", "7", "8", "9", "", "", "0", ".", "done"].map((k, i) =>
                      k === "" ? <span key={i} className="bg-slate-900" /> :
                      k === "done" ? (
                        <button key={i} type="button" onClick={doneAmount} className="h-14 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-lg font-bold">Done</button>
                      ) : (
                        <button key={i} type="button" onClick={() => press(k)} aria-label={k === "⌫" ? "Delete last digit" : k}
                          className="h-14 bg-slate-900 hover:bg-slate-800 active:bg-slate-700 text-2xl font-medium text-white flex items-center justify-center">
                          {k === "⌫" ? <Delete className="w-6 h-6" /> : k}
                        </button>
                      ))}
                  </div>
                </>
              )}

              {panel === "category" && (
                <div className="grid grid-cols-3 bg-slate-800 gap-px max-h-[46dvh] overflow-y-auto">
                  {!openedCat ? live.map(c => (
                    <button key={c.id} type="button" onClick={() => pickMain(c)}
                      className={cn("min-h-[64px] px-2 py-2 bg-slate-900 hover:bg-slate-800 text-[14px] text-white leading-tight flex flex-col items-center justify-center gap-1 text-center", c.id === mainId && "bg-slate-800 ring-1 ring-inset ring-emerald-500/60")}>
                      <span className="text-xl">{c.icon}</span><span>{c.name}</span>
                    </button>
                  )) : (
                    <>
                      <button type="button" onClick={() => pickSub(null)} className="min-h-[64px] px-2 bg-slate-900 hover:bg-slate-800 text-[13px] text-slate-300 leading-tight">Just {openedCat.name}</button>
                      {openedCat.subs.filter(s => !s.archived).map(s => (
                        <button key={s.id} type="button" onClick={() => pickSub(s.id)}
                          className={cn("min-h-[64px] px-2 bg-slate-900 hover:bg-slate-800 text-[14px] text-white leading-tight", s.id === subId && "bg-slate-800 ring-1 ring-inset ring-emerald-500/60")}>{s.name}</button>
                      ))}
                    </>
                  )}
                </div>
              )}

              {panel === "paid" && (
                <div className="grid grid-cols-3 bg-slate-800 gap-px">
                  {PAID_VIA.map(p => (
                    <button key={p} type="button" onClick={() => pickPaid(p)}
                      className={cn("h-16 bg-slate-900 hover:bg-slate-800 text-[15px] text-white", p === paidVia && "bg-slate-800 ring-1 ring-inset ring-emerald-500/60")}>{p}</button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex gap-2">
            {entry && <button type="button" onClick={remove} disabled={busy} aria-label="Take this cost out" className="h-12 w-12 rounded-xl bg-slate-800 text-rose-300 flex items-center justify-center flex-shrink-0"><Trash2 className="w-5 h-5" /></button>}
            <button type="button" onClick={() => save(false)} disabled={busy} className="flex-1 h-12 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-[16px] disabled:opacity-50 inline-flex items-center justify-center gap-2">
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}{entry ? "Save changes" : "Save"}
            </button>
            {!entry && <button type="button" onClick={() => save(true)} disabled={busy} className="h-12 px-5 rounded-xl border border-slate-600 text-white font-semibold hover:bg-slate-800 disabled:opacity-50">Continue</button>}
          </div>
        </>
      }>

      {/* ── The rows ─────────────────────────────────────────────────── */}
      <div className="divide-y divide-transparent">
        <Row label="Date" active={false} onClick={() => { setPanel(null); dateRef.current?.showPicker?.(); dateRef.current?.focus(); }}
          right={!entry && (
            <button type="button" onClick={e => { e.stopPropagation(); setMonthly(m => !m); }} aria-pressed={monthly} title="Comes back every month: a bill reminds you"
              className={cn("flex flex-col items-center text-[11px] leading-tight px-1", monthly ? "text-emerald-300" : "text-slate-500 hover:text-slate-300")}>
              <Repeat className="w-5 h-5 mb-0.5" />{monthly ? "Monthly" : "Repeat"}
            </button>
          )}>
          <span className="relative inline-flex items-center">
            <span className="text-white">{dayName(date)} <span className="text-slate-400">· {new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}</span></span>
            <input ref={dateRef} type="date" value={date} max={todayBD()} onChange={e => e.target.value && setDate(e.target.value)} aria-label="Date"
              className="absolute inset-0 opacity-0 cursor-pointer [color-scheme:dark]" />
          </span>
        </Row>
        <Row label="Amount" active={panel === "amount"} onClick={() => setPanel("amount")}>
          {shownAmount ? (
            <span className="text-xl font-semibold text-white tabular-nums">{shownAmount}{currency === "USD" && n > 0 && <span className="text-sm font-normal text-slate-400"> · ৳{Math.round(bdt).toLocaleString("en-IN")}</span>}</span>
          ) : <span className="text-slate-600">0</span>}
        </Row>
        <Row label="Category" active={panel === "category"} onClick={() => { setOpened(null); setPanel("category"); }}>
          {catText ? <span className="text-white">{catText}</span> : <span className="text-slate-600">Pick one</span>}
        </Row>
        <Row label="Paid with" active={panel === "paid"} onClick={() => setPanel("paid")}>
          {paidVia ? <span className="text-white">{paidVia}</span> : <span className="text-slate-600">bKash, card, bank…</span>}
        </Row>
        <Row label="Note" active={false} onClick={() => { setPanel(null); noteRef.current?.focus(); }}>
          <input ref={noteRef} value={title} onChange={e => setTitle(e.target.value)} onFocus={() => setPanel(null)} maxLength={160}
            placeholder={fallbackTitle || "What was it for?"} className="w-full bg-transparent outline-none text-white placeholder:text-slate-600" />
        </Row>
        <Row label="Paid to" active={false} onClick={() => setPanel(null)}>
          <input value={vendor} onChange={e => setVendor(e.target.value)} onFocus={() => setPanel(null)} maxLength={120} placeholder="Meta, Railway, a person…"
            className="w-full bg-transparent outline-none text-white placeholder:text-slate-600" />
        </Row>
      </div>

      <div className="mt-5 flex items-start gap-3">
        <textarea value={note} onChange={e => setNote(e.target.value)} onFocus={() => setPanel(null)} rows={2} maxLength={2000} placeholder="Description"
          className="flex-1 bg-transparent border-b border-slate-700 focus:border-emerald-500 outline-none py-2 text-[15px] text-white placeholder:text-slate-500 resize-none" />
        <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={e => upload(e.target.files?.[0])} />
        {receipt ? (
          <span className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <a href={receipt} target="_blank" rel="noreferrer"><img src={receipt} alt="Receipt" className="w-12 h-12 rounded-lg object-cover border border-slate-700" /></a>
            <button type="button" onClick={() => setReceipt(null)} aria-label="Remove the receipt" className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-slate-700 text-white flex items-center justify-center"><X className="w-3 h-3" /></button>
          </span>
        ) : (
          <button type="button" onClick={() => fileRef.current?.click()} disabled={sending} aria-label="Add a receipt photo" className="w-12 h-12 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 flex items-center justify-center">
            {sending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Camera className="w-6 h-6" />}
          </button>
        )}
      </div>
    </Sheet>
  );
}

/** One row: the label on the left, the value on the right with a line under it (green while its panel is open). */
function Row({ label, active, onClick, children, right }: { label: string; active: boolean; onClick: () => void; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 min-h-[56px]">
      <span className="w-[84px] flex-shrink-0 text-[15px] text-slate-400">{label}</span>
      <div role="button" tabIndex={0} onClick={onClick} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); } }}
        className={cn("flex-1 min-w-0 self-stretch flex items-center gap-2 border-b-2 text-[16px] cursor-pointer outline-none transition-colors", active ? "border-emerald-500" : "border-slate-800 hover:border-slate-600 focus-visible:border-slate-500")}>
        <div className="flex-1 min-w-0 truncate">{children}</div>
        {right}
      </div>
    </div>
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
