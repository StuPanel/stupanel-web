"use client";

/**
 * Member panel → My gear: for each item, whether it can be rented to the studio's other members,
 * its state, where it is going (with me or rented to someone) and the rent it earned on my bills.
 * Rent prices are the studio's; the member only decides whether to rent it out and marks it in service.
 */
import { Hint } from "@/components/ui/hint";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, Loader2 } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { askFor, isRec, useRecord, type Read } from "@/lib/use-section";
import { NotLoaded } from "@/components/ui/section-state";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/lib/format";
import { timeRange } from "@/lib/shifts";
import { askConfirm, notify } from "@/components/feedback";
import { CARD_SHADOW, Tile } from "@/components/ui/apple";
import { SwitchRow } from "@/components/ui/form-kit";
import { SETUP_CATS, gearRents } from "@/app/(app)/team/_components/rate-card";

type Use = { date: string; bookingId: string; number: string; name: string; day: string; shift: string; start: string | null; end: string | null; byMe: boolean; usedBy: string };
type Item = {
  itemId: string; name: string; kind: string; state: "ok" | "service" | "out"; lend: boolean; inside: string; rents: Record<string, number>;
  coming: Use[]; past: Use[]; timesOut: number; rentedOut: number;
  rent: { total: number; unpaid: number; programs: { bookingId: string; number: string; name: string; amount: number; paid: boolean }[] };
};
const STATES = [["ok", "OK"], ["service", "In service"], ["out", "Out of use"]] as const;
const when = (u: Use) => {
  const d = new Date(`${u.date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  return [d, u.shift, timeRange(u.start, u.end)].filter(Boolean).join(" · ");
};

const readGear: Read<Item[]> = v => (isRec(v) && Array.isArray(v.items) && v.items.every(x => isRec(x) && typeof x.itemId === "string" && typeof x.lend === "boolean" && typeof x.state === "string" && Array.isArray(x.coming) && isRec(x.rent)) ? v.items as unknown as Item[] : null);
const TOO_LONG = 30_000;

/** `category` of the saved gear (camera, lens, kit…) → icon; the server's kind is only used for counting. */
/** `own`: the studio owner's own gear (My work). */
export function MyGearCards({ categories, reloadKey, own }: { categories: Record<string, string>; reloadKey: number; own?: boolean }) {
  const url = `${API}/member/gear`, gear = useRecord(url, readGear), { data: items, failed, load, patch: put } = gear;
  /** A change that got no answer, and what there is could not be read either: it is not known if it was saved. */
  const [unsure, setUnsure] = useState("");
  /** What is shown is from before: nothing is changed on it. */
  const old = gear.busy || failed || !!unsure;
  const [busy, setBusy] = useState("");
  /** The one card that is open (its switches, where it goes, what it earned). */
  const [open, setOpen] = useState("");
  const read = useRef(reloadKey);
  useEffect(() => { if (read.current !== reloadKey) { read.current = reloadKey; void load(); } }, [load, reloadKey]);

  const shortDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  async function set(it: Item, patch: Partial<Pick<Item, "lend" | "state">>) {
    if (busy || old) return;
    // Booked on shifts ahead: say so before marking it unusable or stopping rent (audit 22-DEC-2026).
    const ahead = it.coming.filter(c => (patch.lend === false ? !c.byMe : true));
    if (ahead.length && (patch.state === "service" || patch.state === "out" || patch.lend === false)) {
      const what = patch.lend === false ? "Others have it on" : "It is on";
      const ok = await askConfirm({
        title: patch.lend === false ? "Someone has already booked it" : "This gear is booked",
        message: `${what} ${ahead.length === 1 ? "this shift" : `${ahead.length} shifts`}: ${ahead.slice(0, 3).map(c => `${shortDay(c.date)} · ${c.number}`).join(", ")}${ahead.length > 3 ? "…" : ""}. The studio will see that these shifts need other gear.`,
        confirmLabel: "Save anyway",
      });
      if (!ok) return;
    }
    setBusy(it.itemId);
    // The card shows what is saved; the new choice comes when the server has confirmed it.
    const confirm = (lend: boolean, state: Item["state"]) => put(list => list.map(x => (x.itemId === it.itemId ? { ...x, lend, state } : x)));
    const good = () => notify(patch.lend !== undefined ? (patch.lend ? "Others can now rent it" : "Only you use it now") : "Saved");
    const stop = new AbortController(), late = setTimeout(() => stop.abort(), TOO_LONG);
    try {
      const r = await apiFetch(`${url}/${encodeURIComponent(it.itemId)}`, { method: "PATCH", signal: stop.signal, headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) }).catch(() => null);
      const d = await r?.json().catch(() => null);
      if (r?.ok && isRec(d?.gear)) { confirm(d.gear.lend === true, d.gear.state === "service" || d.gear.state === "out" ? d.gear.state : "ok"); good(); return; }
      // A clear "no", or no clear answer at all: look at what is saved now.
      const { data } = await askFor(url, readGear, new AbortController());
      if (data) put(() => data);
      if (r && r.status >= 400 && r.status < 500) { notify((Array.isArray(d?.message) ? d.message[0] : d?.message) || "Couldn't save", { error: true }); if (!data) void load(); return; }
      if (!data) { setUnsure(it.name); return; }
      const now = data.find(x => x.itemId === it.itemId);
      if (now && (patch.lend === undefined || now.lend === patch.lend) && (patch.state === undefined || now.state === patch.state)) good();
      else notify("It was not saved. Check your internet and try again.", { error: true });
    }
    finally { clearTimeout(late); setBusy(""); }
  }

  const again = async () => {
    const { data } = await askFor(url, readGear, new AbortController());
    if (data) { put(() => data); setUnsure(""); } else notify("Still no answer. Check your internet.", { error: true });
  };
  if (!items) return failed ? <div className={cn("bg-white rounded-[20px]", CARD_SHADOW)}><NotLoaded what="Your gear did not load." onRetry={gear.retry} /></div>
    : <div role="status" aria-label="Loading" className="py-6 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-[#A29DB3]" /></div>;
  if (!items.length && !failed) return null;
  const earned = items.reduce((n, x) => n + x.rent.total, 0), unpaid = items.reduce((n, x) => n + x.rent.unpaid, 0);
  return (
    <div className="space-y-2.5">
      {unsure ? <div className={cn("bg-white rounded-[20px]", CARD_SHADOW)}><NotLoaded what={`No answer came, so it is not known if the change to ${unsure} was saved. Below is how it was before.`} onRetry={again} className="py-5" /></div>
        : failed && <div className={cn("bg-white rounded-[20px]", CARD_SHADOW)}><NotLoaded what="The newest list did not load. Below is how it was before, so it can't be changed yet." onRetry={gear.retry} className="py-5" /></div>}
      {earned > 0 && (
        <p className="px-1 text-[13px] text-[#4A4658]">Rent earned <b className="text-[#1F8A5B] tabular-nums">{formatCurrency(earned)}</b>{unpaid > 0 && <> · not paid yet <b className="text-[#7A4800] tabular-nums">{formatCurrency(unpaid)}</b></>}</p>
      )}
      {items.map(it => {
        const cat = SETUP_CATS.find(c => c.v === (categories[it.itemId] ?? "")) ?? SETUP_CATS[SETUP_CATS.length - 1];
        const rents = gearRents({ rent: 0, rentUnit: "per_shift", rents: it.rents });
        const next = it.coming[0];
        return (
          <section key={it.itemId} className={cn("bg-white rounded-[20px] overflow-hidden", CARD_SHADOW)} aria-label={it.name}>
            <button type="button" onClick={() => setOpen(o => (o === it.itemId ? "" : it.itemId))} aria-expanded={open === it.itemId}
              className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-[#FAF9FC] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#5B3FD0]/50">
              <Tile icon={cat.icon} color={cat.tile} size={38} />
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-bold text-[#17151F] truncate">{it.name}</span>
                <span className="block text-[12.5px] text-[#6B6680] truncate">
                  {rents.length ? rents.map(x => `${formatCurrency(x.amount)} / ${x.short}`).join(" · ") : "Rent not set yet"}
                  {next ? ` · next ${new Date(`${next.date}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}` : ""}
                </span>
              </span>
              <span className="flex items-center gap-1.5 flex-shrink-0">
                {it.state !== "ok" && <span className="text-[11.5px] font-bold px-2 py-1 rounded-full bg-[#FFF3E0] text-[#7A4800] whitespace-nowrap">{it.state === "service" ? "In service" : "Out of use"}</span>}
                {it.lend && <span className="hidden sm:inline text-[11.5px] font-bold px-2 py-1 rounded-full bg-[#E8F0FA] text-[#1F5C99] whitespace-nowrap">Others can rent</span>}
                {busy === it.itemId ? <Loader2 className="w-4 h-4 animate-spin text-[#A29DB3]" /> : <ChevronDown className={cn("w-4 h-4 text-[#8A8599] transition-transform", open === it.itemId && "rotate-180")} aria-hidden />}
              </span>
            </button>
            {open === it.itemId && <div className="sp-pane-in">
            <div className="border-t border-[#EEEBF4]">
              <SwitchRow label="Can be rented to others" disabled={!!busy || old} on={it.lend} onChange={v => set(it, { lend: v })}
                hint={it.lend ? own ? "Your team can take it for a program. The rent goes to you." : "Other members can take it for a program; the studio pays you the rent." : "Only goes out when you work with it."} />
            </div>
            <div className="px-4 py-3 border-t border-[#EEEBF4] flex items-center gap-2 flex-wrap">
              <span className="text-[13px] font-semibold text-[#4A4658] mr-1">State</span>
              {STATES.map(([v, l]) => (
                <button key={v} type="button" disabled={!!busy || old} aria-pressed={it.state === v} onClick={() => it.state !== v && set(it, { state: v })}
                  className={cn("h-8 px-3 rounded-full text-[12.5px] font-semibold disabled:opacity-60", it.state === v ? "bg-[#17151F] text-white" : "bg-[#F5F3FA] text-[#4A4658]")}>{l}</button>
              ))}
            </div>
            <div className="px-4 py-3 border-t border-[#EEEBF4]">
              <p className="text-[13px] font-semibold text-[#4A4658]">Where it goes</p>
              {it.coming.length === 0 ? <p className="text-[13px] text-[#6B6680] mt-0.5">Nothing coming up.</p> : (
                <ul className="mt-1 space-y-1.5">
                  {it.coming.slice(0, 5).map((u, i) => (
                    <li key={i} className="text-[13px] leading-snug">
                      <span className="font-semibold text-[#17151F]">{when(u)}</span>
                      <span className="block text-[#6B6680]">{u.byMe ? "With you" : <>Rented to <b className="text-[#1F5C99]">{u.usedBy}</b></>} · {[u.number, u.name, u.day].filter(Boolean).join(" · ")}</span>
                    </li>
                  ))}
                  {it.coming.length > 5 && <li className="text-[12.5px] text-[#6B6680]">+ {it.coming.length - 5} more</li>}
                </ul>
              )}
            </div>
            <div className="px-4 py-3 border-t border-[#EEEBF4] bg-[#FAF9FC] flex items-center gap-x-4 gap-y-1 flex-wrap text-[12.5px] text-[#6B6680]">
              <span>Went out <b className="text-[#17151F]">{it.timesOut}</b> time{it.timesOut === 1 ? "" : "s"}</span>
              {it.rentedOut > 0 && <span>Rented to others <b className="text-[#17151F]">{it.rentedOut}</b></span>}
              <span>Rent earned <b className="text-[#1F8A5B]">{formatCurrency(it.rent.total)}</b></span>
              {it.rent.unpaid > 0 && <span>Not paid yet <b className="text-[#7A4800]">{formatCurrency(it.rent.unpaid)}</b></span>}
            </div>
            </div>}
          </section>
        );
      })}
      {own ? <p className="text-[12.5px] text-[#6B6680] px-1">When someone else uses it, the rent is added to your pay on that program.</p> : <p className="text-[12.5px] text-[#6B6680] px-1">When someone else uses your gear, the studio pays you the rent on that program&apos;s team bill.<Hint text="The studio may take it from that person&apos;s pay — you are paid either way." /></p>}
    </div>
  );
}
