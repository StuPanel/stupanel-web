"use client";

/**
 * Member panel: asking the studio for new prices (Faisal, 3-DEC-2026).
 * The member can't change a price. They open the form, write the price they would like beside any of their
 * prices (work, own-setup, gear rent, monthly salary) and send it. Below their prices they see the request:
 * waiting, accepted (the prices are then on their rate card above) or not accepted, with the studio's answer.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { BadgeDollarSign, Check, Clock, Loader2, Plus, X } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { currencyPad, currencySymbol, fmtDate, formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import { askConfirm, notify } from "@/components/feedback";
import { FormDrawer, inputCls } from "@/components/ui/form-kit";
import { Chip, Section, card, linkBtn, softBtn } from "@/components/ui/profile-page";
import type { MemberPrefs, RateAsk, RateRequest } from "@/lib/member-prefs";
import { RENT_UNITS, gearRents } from "@/app/(app)/team/_components/rate-card";
import { AskRows, askName } from "@/app/(app)/team/_components/rate-asks";
import type { MyRates } from "./rates";

const STATUS: Record<RateRequest["status"], { label: string; tone: "amber" | "green" | "grey"; icon: React.ElementType }> = {
  pending: { label: "Waiting for the studio", tone: "amber", icon: Clock },
  done: { label: "Accepted", tone: "green", icon: Check },
  dismissed: { label: "Not accepted", tone: "grey", icon: X },
};

/** Every price of mine that can be asked about, with its price now (0 = not set yet). */
function myLines(data: MyRates): (RateAsk & { key: string })[] {
  const out: (RateAsk & { key: string })[] = [];
  if (data.monthly > 0) out.push({ key: "m", kind: "monthly", from: data.monthly, to: 0 });
  for (const r of data.rates) {
    const base = { kind: "rate" as const, roleId: r.roleId, rateType: r.rateType, ...(r.workType ? { workType: r.workType } : {}), ...(r.label ? { label: r.label } : {}) };
    const k = `r|${r.roleId}|${r.rateType}|${r.workType ?? ""}|${r.label ?? ""}`;
    if (r.withSetup != null && r.withSetup > 0) out.push({ ...base, key: `${k}|withSetup`, field: "withSetup", from: r.withSetup, to: 0 });
    if (r.rate > 0 || !(r.withSetup != null && r.withSetup > 0)) out.push({ ...base, key: `${k}|rate`, field: "rate", from: r.rate, to: 0 });
  }
  for (const g of data.setup) {
    const have = Object.fromEntries(gearRents(g).map(x => [x.unit, x.amount]));
    // Gear with a rent: its units. Gear with none yet: per shift, so a first rent can be asked.
    const units = Object.keys(have).length ? RENT_UNITS.filter(u => have[u.v] != null).map(u => u.v) : ["per_shift"];
    for (const u of units) out.push({ key: `g|${g.id}|${u}`, kind: "gear", gearId: g.id, name: g.name, unit: u, from: have[u] ?? 0, to: 0 });
  }
  return out;
}

export function RateRequests({ data, prefs, onChange, openSignal = 0 }: { data: MyRates; prefs: MemberPrefs; onChange: (p: MemberPrefs) => void; /** goes up when the page's own "Ask for new prices" button is pressed */ openSignal?: number }) {
  const [open, setOpen] = useState(false);
  const [want, setWant] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [older, setOlder] = useState(false);
  const lines = useMemo(() => myLines(data), [data]);
  const list = [...prefs.rateRequests].reverse();
  const waiting = list.find(r => r.status === "pending");
  const shown = older ? list : list.slice(0, 2);

  const picked = lines.map(l => ({ l, to: parseFloat(want[l.key] ?? "") })).filter(x => x.to > 0 && x.to !== x.l.from);
  const same = lines.some(l => parseFloat(want[l.key] ?? "") === l.from && l.from > 0);

  function start() { setWant({}); setNote(""); setOpen(true); }
  // The button in the page header opens the same form.
  const seen = useRef(openSignal);
  useEffect(() => {
    if (openSignal === seen.current) return;
    seen.current = openSignal;
    const t = setTimeout(start, 0);
    return () => clearTimeout(t);
  }, [openSignal]);
  async function send() {
    if (!picked.length && note.trim().length < 3) { notify("Write a new price beside at least one line, or a note for the studio", { error: true }); return; }
    setBusy(true);
    try {
      const items = picked.map(({ l, to }) => {
        // Only what the API takes: which line, and the price asked. It reads the price now (and the gear's name) itself.
        if (l.kind === "monthly") return { kind: l.kind, to };
        if (l.kind === "gear") return { kind: l.kind, gearId: l.gearId, unit: l.unit, to };
        return { kind: l.kind, roleId: l.roleId, rateType: l.rateType, field: l.field, to, ...(l.workType ? { workType: l.workType } : {}), ...(l.label ? { label: l.label } : {}) };
      });
      const r = await apiFetch(`${API}/member/rate-requests`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items, ...(note.trim() ? { message: note.trim() } : {}) }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { notify(Array.isArray(d?.message) ? d.message[0] : d?.message || "Couldn't send your request", { error: true }); return; }
      onChange(d); setOpen(false);
      notify("Sent to the studio");
    } catch { notify("Couldn't send — check your internet", { error: true }); }
    finally { setBusy(false); }
  }
  async function cancel(id: string) {
    if (!(await askConfirm({ title: "Cancel this request?", message: "The studio will not see it any more.", confirmLabel: "Cancel request", cancelLabel: "Keep it" }))) return;
    const r = await apiFetch(`${API}/member/rate-requests/${id}`, { method: "DELETE" }).catch(() => null);
    const d = r ? await r.json().catch(() => null) : null;
    if (!r?.ok || !d) { notify("Couldn't cancel. Please try again.", { error: true }); return; }
    onChange(d);
  }

  return (
    <Section title="Rate change requests" action={!waiting && list.length > 0 ? <button type="button" onClick={start} className={linkBtn}><Plus className="w-3.5 h-3.5" />New request</button> : undefined}>
      {list.length === 0 ? (
        <div className={cn(card, "px-4 py-4 flex items-center gap-3 flex-wrap")}>
          <p className="flex-1 min-w-[200px] text-[13.5px] leading-snug text-[#4A4658]">You can&apos;t change your prices yourself. Pick the ones you want changed, write your price and send it. The studio accepts or says no.</p>
          <button type="button" onClick={start} className={softBtn}><BadgeDollarSign className="w-4 h-4" />Ask for new prices</button>
        </div>
      ) : (
        <div className="space-y-3">
          {shown.map(r => {
            const st = STATUS[r.status];
            return (
              <article key={r.id} className={cn(card, "p-4 sm:p-5", r.status === "pending" && "ring-1 ring-[#F3D9A4]")}>
                <header className="flex items-center gap-2 flex-wrap mb-3">
                  <Chip tone={st.tone}><span className="inline-flex items-center gap-1"><st.icon className="w-3.5 h-3.5" aria-hidden />{st.label}</span></Chip>
                  <span className="text-[12.5px] text-[#6B6680]">Sent {fmtDate(r.createdAt)}{r.answeredAt ? ` · answered ${fmtDate(r.answeredAt)}` : ""}</span>
                  {r.status === "pending" && <button type="button" onClick={() => cancel(r.id)} className="ml-auto text-[13px] font-semibold text-[#C2304F] hover:text-[#9C2340] min-h-[32px] px-1">Cancel request</button>}
                </header>
                {r.items?.length ? <AskRows items={r.items} workTypes={data.workTypes} done={r.status === "done"} /> : null}
                {r.message && <p className={cn("text-[14px] text-[#17151F] whitespace-pre-wrap break-words", r.items?.length && "mt-3 pt-3 border-t border-[#F1EFF6]")}><span className="font-semibold text-[#4A4658]">Your note: </span>{r.message}</p>}
                {r.answer && <p className="mt-3 rounded-[14px] bg-[#F5F3FA] px-3.5 py-2.5 text-[14px] text-[#17151F] whitespace-pre-wrap break-words"><span className="font-semibold text-[#4A4658]">Studio: </span>{r.answer}</p>}
                <p className="mt-3 text-[12.5px] text-[#6B6680]">
                  {r.status === "pending" ? "Your prices stay as they are until the studio answers."
                    : r.status === "done" ? (r.items?.length ? "These are your prices now. You can see them above." : "The studio marked this done. Your prices above are the ones that count.")
                    : "Your prices did not change."}
                </p>
              </article>
            );
          })}
          {list.length > 2 && <button type="button" onClick={() => setOlder(v => !v)} className={linkBtn}>{older ? "Show fewer" : `Show ${list.length - 2} older`}</button>}
        </div>
      )}

      <FormDrawer open={open} onClose={() => { if (!busy) setOpen(false); }} icon={BadgeDollarSign} color="green" title="Ask for new prices" sub="Write your price only where you want a change"
        footer={<>
          <button type="button" onClick={() => setOpen(false)} disabled={busy} className="h-12 px-6 rounded-full bg-[#F1EFF6] hover:bg-[#E9E6F0] text-[#17151F] text-[15px] font-semibold">Cancel</button>
          <button type="button" onClick={send} disabled={busy || (!picked.length && note.trim().length < 3)} className="flex-1 h-12 rounded-full bg-[#7D5CEF] hover:bg-[#6B4AE0] disabled:opacity-50 text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2">
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}{picked.length ? `Send ${picked.length} price${picked.length > 1 ? "s" : ""} to the studio` : "Send to the studio"}
          </button>
        </>}>
        {lines.length === 0 ? (
          <div className={cn(card, "px-4 py-4 text-[14px] text-[#4A4658]")}>The studio hasn&apos;t set any price for you yet. Write what you would like in the note below.</div>
        ) : (
          <div className={cn(card, "divide-y divide-[#F1EFF6]")}>
            {lines.map(l => {
              const n = askName(l, data.workTypes);
              const v = want[l.key] ?? "";
              const num = parseFloat(v);
              const changed = num > 0 && num !== l.from;
              return (
                <label key={l.key} className="flex items-center gap-3 px-4 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14.5px] font-semibold text-[#17151F] truncate">{n.title}</span>
                    <span className="block text-[12.5px] leading-snug text-[#6B6680]">{n.sub}</span>
                    <span className="block text-[12.5px] text-[#4A4658] tabular-nums mt-0.5">Now: <b className="font-bold">{l.from > 0 ? formatCurrency(l.from) : "not set"}</b></span>
                  </span>
                  <span className="relative block w-[132px] flex-shrink-0">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6B6680] text-sm" aria-hidden>{currencySymbol().trim()}</span>
                    <input type="number" inputMode="numeric" min="0" step="50" value={v} placeholder="New price" aria-label={`${n.title}, ${n.sub}: new price`}
                      onChange={e => setWant(w => ({ ...w, [l.key]: e.target.value }))} style={{ paddingLeft: currencyPad() }}
                      className={cn(inputCls, "h-11 pl-8 pr-2 text-[15px] tabular-nums w-full", changed && "font-bold text-[#17151F] ring-2 ring-[#7D5CEF]/40")} />
                  </span>
                </label>
              );
            })}
          </div>
        )}
        {same && <p className="px-1 mt-2 text-[12.5px] text-[#7A4800]">A price that is the same as now is left out.</p>}
        <label className="block mt-4">
          <span className="block px-1 mb-1.5 text-[13px] font-bold text-[#4A4658]">Note for the studio (optional)</span>
          <textarea rows={3} maxLength={600} value={note} onChange={e => setNote(e.target.value)} placeholder="Why you are asking, e.g. I bought a new lens."
            className={cn(inputCls, "h-auto py-2.5 resize-none")} />
        </label>
        <p className="px-1 mt-3 text-xs text-[#6B6680] leading-relaxed">One request can wait at a time. If the studio accepts, the new prices go on your rate card by themselves.</p>
      </FormDrawer>
    </Section>
  );
}
