/**
 * Team bill for one program — built from who works which shift, with what setup,
 * and the member's / studio's prices. Result is written to booking.costEntries, so
 * every page that already reads costEntries (profile, salary, reports, profit) stays in sync.
 *
 * One way for the whole studio (Faisal 28-DEC-2026): the price of one shift × the shifts worked, by program type
 * (or one price for the program, when the studio pays that way). Editing: one price for the program.
 * Price lookup: the member's own (program type → all programs), then the studio's (program type → all programs).
 * Beside that anybody can have prices with a name of their own ("Full day", "Only Akd", "Reel"): they are picked per person
 * in Team pay, with a count (`parts` on the line).
 * A saved program keeps the prices it was saved with; a new price is offered beside it, never put in by itself.
 */
import { formatCurrency } from "@/lib/format";
import { unitLabel } from "../../team/_components/rate-card";
import type { ShiftAssignment, EventDay, CostEntry, BillLine, PayPart, TeamMember } from "./types";

export type Rate = { roleId: string; rateType: string; rate: number; withSetup?: number; workType?: string; label?: string };
export type GearItem = { id: string; category: string; name: string; rent: number; rentUnit: string; rents?: Record<string, number> };

/**
 * Which rent to use for a piece of gear on this program: the studio's "pay team by" unit first,
 * then per shift → full day → whole program — the first one that has a price.
 * Gear saved before per-unit rents has one rent + unit.
 */
export function gearRent(item: GearItem, unitOrder: string[]): { unit: string; price: number } {
  const rents = item.rents && Object.keys(item.rents).length ? item.rents : { [item.rentUnit]: item.rent };
  for (const u of unitOrder) if (Number(rents[u]) > 0) return { unit: u, price: Number(rents[u]) };
  return { unit: item.rentUnit, price: Number(item.rent) || 0 };
}

const SHOOT_UNITS = ["per_shift", "per_day", "per_program"] as const;
const UNIT_WORD: Record<string, [string, string]> = {
  per_shift: ["shift", "shifts"], per_day: ["day", "days"], per_program: ["program", "programs"],
};
export const ROLE_NAME: Record<string, string> = {
  photographer: "Photography", cinematographer: "Cinematography", drone_pilot: "Drone",
  assistant: "Assistant", photo_editor: "Photo editing", video_editor: "Video editing",
};
const roleName = (r: string) => ROLE_NAME[r] ?? r.replace(/_/g, " ");
const lid = () => Math.random().toString(36).slice(2, 10);

/** Find the price for work + unit + program type, member first, then studio. */
export function findRate(member: Rate[] | undefined, studio: Rate[] | undefined, roleId: string, unit: string, workType: string) {
  const pick = (list?: Rate[]) => {
    const same = (list ?? []).filter(r => r.roleId === roleId && r.rateType === unit);
    return (workType && same.find(r => r.workType === workType)) || same.find(r => !r.workType);
  };
  return pick(member) ?? pick(studio);
}

const EDITING = new Set(["photo_editor", "video_editor"]);
/**
 * The price for someone's work on a program. Their own price always comes before the studio's, also when it is an older
 * "full day" or "whole program" one and they have none in the studio's own way. Someone on a monthly salary gets
 * pay for a program only when their own profile has a price for it.
 */
export function priceFor(m: Pick<TeamMember, "roleRates" | "payRate" | "payRateType" | "onSalary"> | undefined, studioRates: Rate[], payMode: string, roleId: string, workType: string, own = false): { unit: string; price: number; rate: Rate } | undefined {
  // An empty box is saved as 0 and means "no price here": the next list is asked (the form says the studio price is used).
  const amount = (r: Rate) => Number(own ? r.withSetup || r.rate : r.rate) || 0;
  const units = EDITING.has(roleId) ? ["per_program"] : [payMode, ...SHOOT_UNITS.filter(u => u !== payMode)];
  for (const list of [m?.roleRates as Rate[] | undefined, onSalary(m) ? undefined : studioRates])
    for (const u of units) { const r = findRate((list ?? []).filter(x => amount(x) > 0), undefined, roleId, u, workType); if (r) return { unit: u, price: amount(r), rate: r }; }
  return undefined;
}

/** The prices with a name of their own that fit this work: the member's first, then the studio's; this program type before all programs. */
function namedPrices(m: TeamMember | undefined, studioRates: Rate[], roleId: string, workType: string, own: boolean, skipUnit: string): Omit<PayPart, "n">[] {
  const amount = (r: Rate) => Number(own ? r.withSetup || r.rate : r.rate) || 0;
  const out = new Map<string, Omit<PayPart, "n">>();
  for (const list of [m?.roleRates as Rate[] | undefined, onSalary(m) ? undefined : studioRates])
    for (const typed of [true, false]) for (const r of list ?? []) {
      if (r.roleId !== roleId || r.rateType === skipUnit || !(amount(r) > 0) || (typed ? !workType || r.workType !== workType : !!r.workType)) continue;
      const name = unitLabel(roleId, r.rateType, r.label), k = name.trim().toLowerCase();
      if (!out.has(k)) out.set(k, { unit: r.rateType, ...(r.label ? { label: r.label } : {}), name, price: amount(r) });
    }
  return [...out.values()];
}
export const samePart = (a: Pick<PayPart, "name" | "main">, b: Pick<PayPart, "name" | "main">) => !!a.main === !!b.main && (!!a.main || a.name.trim().toLowerCase() === b.name.trim().toLowerCase());

type Work = { day: EventDay; shiftLabel: string; a: ShiftAssignment };

/**
 * Build bill lines for everyone on the program.
 * `keep` = previous entries: manual lines (bonus, transport, cut…) and amounts the user
 * typed over an auto line are kept; paidAmount is kept.
 */
export const NO_PRICE_NOTE = "No price set — type the amount";
/** Someone on a monthly salary needs no price per program; one can still be typed. */
export const MONTHLY_NOTE = "Paid by monthly salary";
export const onSalary = (m?: { payRate?: number | string | null; payRateType?: string | null; onSalary?: boolean } | null) => !!m?.onSalary || m?.payRateType === "monthly" && Number(m.payRate) > 0;
/** A work line nobody wrote a price for (a 0 typed by hand is an answer). */
export const needsPrice = (l: BillLine) => l.kind === "work" && !Number(l.amount) && !l.edited && l.note !== MONTHLY_NOTE;
const KEPT_NOTE = "No saved price for this program type — using the amount typed here";

/** The line this bill already had (saved before), when it had an amount. */
function keptLine(keep: CostEntry[], memberId: string, key: string): BillLine | undefined {
  const l = keep.find(e => e.memberId === memberId)?.lines?.find(x => x.key === key);
  return l && Number(l.amount) > 0 ? l : undefined;
}

export function buildBill(opts: {
  days: EventDay[]; team: TeamMember[]; studioRates: Rate[]; payMode: string; keep?: CostEntry[];
  /** Editing work (not tied to a shift). */
  editors?: { userId: string; role: string }[];
  /** The bill as it is saved on this program (same program type): its prices stay, except for people in `refresh`. */
  saved?: CostEntry[]; refresh?: ReadonlySet<string>;
}): { entries: CostEntry[]; rentedFromOutside: number; /** Per "member|line key": what the line would be with today's price. */ news: Record<string, { unitPrice: number; amount: number }>; /** Per "member|line key": an amount typed for other work than there is now. */ stale: Record<string, { typedQty: number; amount: number; /** Prices were picked for this many shifts; now there are `now`. */ parts?: boolean; now?: number }>; /** Per "member|line key": the prices that can be picked (only when there is something to pick). */ choices: Record<string, Omit<PayPart, "n">[]> } {
  const { saved = [], refresh } = opts;
  const news: Record<string, { unitPrice: number; amount: number }> = {}, stale: Record<string, { typedQty: number; amount: number; parts?: boolean; now?: number }> = {}, choices: Record<string, Omit<PayPart, "n">[]> = {};
  /** The line saved on this program, when it was made from a price. */
  const savedLine = (memberId: string, key: string) => {
    const l = refresh?.has(memberId) ? undefined : saved.find(e => e.memberId === memberId)?.lines?.find(x => x.key === key);
    if (l?.parts) { const p = l.parts.find(x => x.main && x.price > 0); return p ? { ...l, unit: p.unit, unitPrice: p.price } : undefined; }
    return l && Number(l.unitPrice) > 0 && l.unit ? l : undefined;
  };
  /** Offers the named prices of a work line, and counts the line from the ones picked on it. */
  const withParts = (memberId: string, line: BillLine, w: { m?: TeamMember; type: string; own: boolean; main?: { unit: string; price: number }; today?: { unit: string; price: number }; shifts: number }): BillLine => {
    const key = line.key!, id = `${memberId}|${key}`, role = line.role!, edit = key.startsWith("edit|");
    const named = namedPrices(w.m, opts.studioRates, role, w.type, w.own, w.main?.unit ?? w.today?.unit ?? (edit ? "per_program" : opts.payMode));
    const main = w.main ? { unit: w.main.unit, name: w.main.unit === "per_shift" ? "1 shift" : w.main.unit === "per_day" ? "Full day" : "Whole program", price: w.main.price, main: true } : undefined;
    const kept = (opts.keep ?? []).find(e => e.memberId === memberId)?.lines?.find(l => l.key === key), picked = kept?.parts;
    if (named.length || picked?.length) choices[id] = [...(main ? [main] : []), ...named];
    const plain: BillLine = { ...line }; delete plain.parts; delete plain.partsFor;
    if (!kept || !picked?.some(p => p.n > 0)) return plain;
    const before = refresh?.has(memberId) ? undefined : saved.find(e => e.memberId === memberId)?.lines?.find(l => l.key === key)?.parts;
    let differs = false;
    const priced = picked.map(p => {
      const now = p.main ? w.today?.price : named.find(x => samePart(x, p))?.price, was = p.main ? main?.price : before?.find(x => samePart(x, p))?.price;
      const price = was ?? now ?? p.price;
      if (p.n > 0 && now && now !== price) differs = true;
      return { part: { ...p, price }, now: now ?? price };
    });
    const parts = priced.map(x => x.part), used = parts.filter(p => p.n > 0), amount = Math.round(used.reduce((s, p) => s + p.price * p.n, 0));
    if (differs) news[id] = { unitPrice: 0, amount: Math.round(priced.reduce((s, x) => s + x.now * x.part.n, 0)) }; else delete news[id];
    if (!edit && kept.partsFor && kept.partsFor !== w.shifts) stale[id] = { typedQty: kept.partsFor, amount: plain.amount, parts: true, now: w.shifts };
    const words = (p: PayPart) => p.main && p.unit === "per_shift" ? `${p.n} shift${p.n === 1 ? "" : "s"}` : p.n === 1 ? p.name : `${p.n} × ${p.name}`;
    return used.length === 1
      ? { ...plain, parts, partsFor: kept.partsFor, qty: used[0].n, unit: used[0].unit, unitPrice: used[0].price, amount, note: used[0].main && used[0].unit === "per_shift" ? words(used[0]) : used[0].name }
      : { ...plain, parts, partsFor: kept.partsFor, qty: 1, unit: "custom", unitPrice: undefined, amount, note: used.map(p => `${words(p)} ${formatCurrency(p.price * p.n)}`).join(" + ") };
  };
  const { days, team, studioRates, payMode, keep = [], editors = [] } = opts;
  const unitOrder = [payMode, ...SHOOT_UNITS.filter(u => u !== payMode)];
  const byMember = new Map<string, Work[]>();
  for (const day of days) for (const s of day.shifts) for (const a of s.assignments) {
    if (!byMember.has(a.id)) byMember.set(a.id, []);
    byMember.get(a.id)!.push({ day, shiftLabel: s.label, a });
  }

  const lines = new Map<string, BillLine[]>(); // memberId → lines
  const names = new Map<string, string>();
  const add = (memberId: string, line: BillLine) => {
    if (!lines.has(memberId)) lines.set(memberId, []);
    lines.get(memberId)!.push(line);
  };
  let rentedFromOutside = 0;
  /** Rent the user pays (taken off their bill): per user + gear, the units already charged. */
  const charged = new Map<string, { userId: string; ownerName: string; name: string; price: number; unit: string; shifts: number; days: Set<string>; program: boolean }>();

  for (const [memberId, works] of byMember) {
    const m = team.find(t => t.id === memberId);
    names.set(memberId, m ? `${m.firstName} ${m.lastName ?? ""}`.trim() : (works[0].a.name ?? "Freelancer"));
    // group by role + setup
    const groups = new Map<string, Work[]>();
    for (const w of works) {
      const k = `${w.a.role}|${w.a.setup ?? "own"}`;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k)!.push(w);
    }
    // A price for a day or a whole program is paid once for each kind of work, also when their gear differs between the
    // shifts. The line saved on this program comes first, so its price stays; then one typed or picked by hand; then own gear.
    const priced = [...groups].map(([k, ws]) => {
      const [role, setup] = k.split("|"), own = setup === "own";
      const today = priceFor(m, studioRates, payMode, role, ws[0].day.programType ?? "", own), old = savedLine(memberId, `work|${k}`);
      const keptAs = keep.find(e => e.memberId === memberId)?.lines?.find(l => l.key === `work|${k}`);
      return { k, ws, role, own, today, old, unit: old?.unit ?? today?.unit ?? "", picked: !!keptAs?.parts?.some(p => p.n > 0), typed: !!keptAs?.edited };
    });
    const qtyOf = new Map<string, number>(), paidDays = new Map<string, Set<string>>(), paidProgram = new Map<string, string>();
    const rank = (g: (typeof priced)[number]) => g.old ? 3 : g.typed || g.picked ? 2 : g.own ? 1 : 0;
    for (const g of [...priced].sort((a, b) => rank(b) - rank(a) || Number(b.own) - Number(a.own))) {
      const ids = [...new Set(g.ws.map(w => w.day.id))], days = paidDays.get(g.role) ?? new Set<string>(), winner = paidProgram.get(g.role);
      const covered = winner !== undefined && (g.unit === "per_program" || priced.some(x => x.k === winner && x.old));
      qtyOf.set(g.k, covered ? 0 : g.unit === "per_shift" ? g.ws.length : g.unit === "per_day" ? ids.filter(d => !days.has(d)).length : 1);
      if (covered) continue;
      if (g.unit === "per_day") paidDays.set(g.role, new Set([...days, ...ids]));
      if (g.unit === "per_program") paidProgram.set(g.role, g.k);
    }
    for (const { k, ws, role, own, today, old, unit, picked, typed } of [...priced].sort((a, b) => Number(b.own) - Number(a.own))) {
      const setup = k.split("|")[1];
      const type = ws[0].day.programType ?? "";
      const shifts = ws.length;
      const daysCount = new Set(ws.map(w => w.day.id)).size;
      const count = (u: string) => u === "per_shift" ? shifts : u === "per_day" ? daysCount : 1;
      const rate = old ?? today, price = old ? Number(old.unitPrice) : today?.price ?? 0;
      // Already paid by another line of the same work. An amount typed or picked by hand on this line still stays.
      const covered = !!rate && qtyOf.get(k) === 0;
      const qty = covered ? count(unit) : qtyOf.get(k)!;
      // The price for the whole program as it would be today: own gear first, like on a new program.
      const best = unit === "per_program" ? priced.find(x => x.role === role && x.own && x.today?.unit === "per_program")?.today ?? today : today;
      if (old && best && !covered && (best.unit !== unit || best.price !== price)) news[`${memberId}|work|${k}`] = { unitPrice: best.price, amount: Math.round(best.price * count(best.unit)) };
      const [one, many] = UNIT_WORD[unit] ?? ["", ""];
      const label = `${roleName(role)}${own ? " · own setup" : setup === "other" ? " · others' gear" : " · rented gear"}`;
      // No price for this work / program type: keep what this bill had before instead of dropping it to 0.
      const before = !rate ? keptLine(keep, memberId, `work|${k}`) : undefined;
      if (!covered || picked || typed) add(memberId, withParts(memberId, before ? { ...before, qty: shifts, id: lid(), auto: true, role, setup: setup as BillLine["setup"], label, note: KEPT_NOTE } : {
        id: lid(), key: `work|${k}`, kind: "work", auto: true, role, setup: setup as BillLine["setup"], label,
        qty: rate ? qty : shifts, unit: rate ? unit : "per_shift", unitPrice: price, amount: Math.round(price * (rate ? qty : shifts)),
        note: rate ? `${qty} ${qty === 1 ? one : many}` : onSalary(m) ? MONTHLY_NOTE : NO_PRICE_NOTE,
      }, { m, type, own, main: rate ? { unit, price } : undefined, today, shifts }));

      // Gear from someone else: rent goes to the owner
      if (setup === "other") {
        for (const w of ws) for (const g of w.a.gear ?? []) {
          if (!g.ownerId || g.ownerId === "studio") continue;
          const owner = team.find(t => t.id === g.ownerId);
          const key = `rent|${g.ownerId}|${g.itemId}`;
          const keptOwner = keep.find(e => e.memberId === g.ownerId);
          const before = keptOwner?.lines?.find(l => l.key === key);
          // The owner may have taken the item off their list (or left the team) after it was used.
          // The program still used it, so the rent stays: the price this bill had before, else none.
          const listed = (owner?.setup as GearItem[] | undefined)?.find(i => i.id === g.itemId);
          if (!listed && !owner && !before) continue; // unknown owner, never billed — nothing to keep
          const was = savedLine(g.ownerId, key), now = listed ? gearRent(listed, unitOrder) : undefined;
          const rent = was ? { unit: was.unit!, price: Number(was.unitPrice) } : now ? now
            : before?.unitPrice ? { unit: before.unit ?? "per_shift", price: before.unitPrice } : { unit: "per_shift", price: 0 };
          const ownerName = owner ? `${owner.firstName} ${owner.lastName ?? ""}`.trim() : keptOwner?.memberName ?? "Gear owner";
          names.set(g.ownerId, ownerName);
          const list = lines.get(g.ownerId) ?? [];
          const existing = list.find(l => l.key === key);
          const dayIds = new Set<string>(existing?.days ?? []);
          dayIds.add(w.day.id);
          const shiftsUsed = (existing?.shifts ?? 0) + 1;
          const users = new Set<string>(existing?.users ?? []);
          users.add(names.get(memberId) ?? "");
          const q = rent.unit === "per_shift" ? shiftsUsed : rent.unit === "per_day" ? dayIds.size : 1;
          const line: BillLine = {
            id: existing?.id ?? before?.id ?? lid(), key, kind: "gear_rent", auto: true, label: `Rent · ${listed?.name ?? g.name}`,
            qty: q, unit: rent.unit, unitPrice: rent.price, amount: Math.round(rent.price * q),
            note: [
              `${q} ${(UNIT_WORD[rent.unit] ?? ["", ""])[q === 1 ? 0 : 1]}`.trim(),
              `used by ${[...users].filter(Boolean).join(", ")}`,
              !listed ? "no longer on their gear list" : rent.price > 0 ? "" : "no rent set — type the amount",
            ].filter(Boolean).join(" · "),
            days: [...dayIds], shifts: shiftsUsed, users: [...users],
          };
          if (existing) Object.assign(existing, line); else add(g.ownerId, line);
          if (was && now && now.price > 0 && (now.unit !== rent.unit || now.price !== rent.price))
            news[`${g.ownerId}|${key}`] = { unitPrice: now.price, amount: Math.round(now.price * (now.unit === "per_shift" ? shiftsUsed : now.unit === "per_day" ? dayIds.size : 1)) };
          // The person who used it pays: the owner still gets the rent from the studio, and the studio takes
          // the same rent off the user's pay — so the studio itself pays nothing for it.
          if (w.a.rentPaidBy === "member" && rent.price > 0 && memberId !== g.ownerId) {
            const ck = `${memberId}|${g.ownerId}|${g.itemId}`;
            const c = charged.get(ck) ?? { userId: memberId, ownerName, name: listed?.name ?? g.name, price: rent.price, unit: rent.unit, shifts: 0, days: new Set<string>(), program: false };
            c.shifts += 1; c.days.add(w.day.id); c.program = true; c.price = rent.price; c.unit = rent.unit;
            charged.set(ck, c);
          }
        }
      }
      // Rented from outside
      if (setup === "rented") {
        for (const w of ws) {
          const r = w.a.rental;
          if (!r || !(r.amount > 0)) continue;
          if (r.paidBy === "member") {
            add(memberId, {
              id: lid(), key: `refund|${w.day.id}|${w.shiftLabel}|${role}`, kind: "refund", auto: true,
              label: `Refund · ${r.item || "rented gear"}${r.vendor ? ` (${r.vendor})` : ""}`, qty: 1, unit: "item", unitPrice: r.amount, amount: r.amount,
            });
          } else {
            rentedFromOutside += r.amount;
          }
        }
      }
    }
  }

  // Rent paid by the person who used the gear: one deduction line per user + gear.
  // Per day / per program rent is charged once to the first person who pays it, so the cut is never more than the rent.
  const dayTaken = new Map<string, Set<string>>(); const programTaken = new Set<string>();
  for (const [ck, c] of charged) {
    const gearKey = ck.split("|").slice(1).join("|");
    let q = 0;
    if (c.unit === "per_shift") q = c.shifts;
    else if (c.unit === "per_day") { const taken = dayTaken.get(gearKey) ?? new Set<string>(); for (const d of c.days) if (!taken.has(d)) { taken.add(d); q += 1; } dayTaken.set(gearKey, taken); }
    else if (!programTaken.has(gearKey)) { programTaken.add(gearKey); q = 1; }
    if (q <= 0) continue;
    add(c.userId, {
      id: lid(), key: `rentcut|${gearKey}`, kind: "deduction", auto: true, label: `Gear rent · ${c.name}`,
      qty: q, unit: c.unit, unitPrice: c.price, amount: Math.round(c.price * q),
      note: `${q} ${(UNIT_WORD[c.unit] ?? ["", ""])[q === 1 ? 0 : 1]} · ${c.ownerName}'s gear — the studio pays ${c.ownerName} and takes it from this pay`,
    });
  }

  // Editing work: one line each, one price for the program
  const programType = days[0]?.programType ?? "";
  for (const e of editors) {
    const m = team.find(t => t.id === e.userId);
    if (!m) continue;
    names.set(m.id, `${m.firstName} ${m.lastName ?? ""}`.trim());
    const today = priceFor(m, studioRates, payMode, e.role, programType), old = savedLine(m.id, `edit|${e.role}`);
    const rate = old ? { rateType: old.unit!, rate: Number(old.unitPrice), label: undefined } : today?.rate;
    if (old && today && today.price !== rate!.rate) news[`${m.id}|edit|${e.role}`] = { unitPrice: today.price, amount: today.price };
    const before = !rate ? keptLine(keep, m.id, `edit|${e.role}`) : undefined;
    const ctx = { m, type: programType, own: false, main: rate ? { unit: rate.rateType, price: rate.rate } : undefined, today, shifts: 1 };
    if (before) { add(m.id, withParts(m.id, { ...before, id: lid(), auto: true, role: e.role, label: roleName(e.role), note: KEPT_NOTE }, ctx)); continue; }
    add(m.id, withParts(m.id, {
      id: lid(), key: `edit|${e.role}`, kind: "work", auto: true, role: e.role,
      label: roleName(e.role), qty: 1, unit: rate?.rateType ?? "per_program", unitPrice: rate?.rate ?? 0, amount: rate?.rate ?? 0,
      note: rate ? (rate.rateType === "per_program" ? "whole program" : rate.label || rate.rateType.replace(/^per_/, "per ").replace(/_/g, " ")) : onSalary(m) ? MONTHLY_NOTE : NO_PRICE_NOTE,
    }, ctx));
  }

  // Merge with kept entries: keep paid amounts, manual lines and typed-over amounts
  const entries: CostEntry[] = [];
  // Kept too: people with lines typed by hand, and anyone already paid on this program — their payment
  // must not disappear when their work or gear is taken off it (they then show as paid more than their bill).
  const ids = new Set<string>([...lines.keys(), ...keep.filter(e => e.memberId && ((e.lines ?? []).some(l => !l.auto) || Number(e.paidAmount ?? 0) > 0)).map(e => e.memberId!)]);
  for (const memberId of ids) {
    const old = keep.find(e => e.memberId === memberId);
    const autoLines = (lines.get(memberId) ?? []).map(l => {
      // Same line as before keeps its id, so a box being typed in isn't rebuilt (phone keyboard closing).
      const same = l.key ? old?.lines?.find(o => o.key === l.key) : undefined;
      const prev = same?.edited ? same : undefined;
      const line = same ? { ...l, id: same.id } : l;
      if (!prev) return line;
      // An amount typed by hand stays; when the shifts or the price behind it changed since, the form says so.
      const typedQty = prev.typedQty ?? prev.qty, typedPrice = prev.typedPrice ?? prev.unitPrice;
      if (l.kind === "work" && l.key && !l.parts && ((typedQty && l.qty && typedQty !== l.qty) || (typedPrice && l.unitPrice && typedPrice !== l.unitPrice)))
        stale[`${memberId}|${l.key}`] = { typedQty: typedQty ?? 0, amount: Math.round((l.unitPrice ?? 0) * (l.qty ?? 1)) };
      return { ...line, amount: prev.amount, edited: true, typedQty, typedPrice };
    });
    const manual = (old?.lines ?? []).filter(l => !l.auto);
    const all = [...autoLines, ...manual];
    const roles = [...new Set(autoLines.filter(l => l.kind === "work").map(l => l.role!))];
    entries.push({
      id: old?.id ?? lid(), memberId, memberName: names.get(memberId) ?? old?.memberName ?? "",
      role: roles.join(", ") || old?.role || "", lines: all,
      ...(leftInProfit(old, team.find(t => t.id === memberId)) ? { inProfit: true, totalBill: outOfPocket(all) } : { totalBill: lineTotal(all) }),
      paidAmount: old?.paidAmount ?? 0,
    });
  }
  // Entries typed by hand in the old form (no lines) stay as they were
  for (const e of keep) if (!e.lines && !entries.some(x => x.memberId && x.memberId === e.memberId)) entries.push(e);
  return { entries, rentedFromOutside, news, stale, choices };
}

/** The owner's pay stays in the studio's profit: as chosen on this program, else their usual choice (the API decides the same way). */
const leftInProfit = (old: CostEntry | undefined, m: TeamMember | undefined) => old ? !!old.inProfit : !!m?.isOwner && m.payTo === "studio";
/** Money they paid themselves for the program is given back either way. */
const outOfPocket = (lines: BillLine[]) => lines.reduce((s, l) => s + (l.kind === "refund" ? l.amount : 0), 0);
export const lineTotal = (lines: BillLine[]) => lines.reduce((s, l) => s + (l.kind === "deduction" ? -l.amount : l.amount), 0);
