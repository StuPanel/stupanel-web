/**
 * Team pay of a program (`buildBill`): what a person gets when a program is made, saved and changed later.
 * Made-up people and amounts only. Run: npm run test:pay
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildBill, type Rate } from "../src/app/(app)/programs/_components/pricing";
import type { CostEntry, EventDay, PayPart, TeamMember } from "../src/app/(app)/programs/_components/types";

type Seat = { who?: string; role?: string; setup?: "own" | "other" | "rented"; gear?: object[]; rentPaidBy?: string; rental?: object };
const C = "cinematographer", P = "photographer";
const rate = (rateType: string, price: number, more: Partial<Rate> = {}): Rate => ({ roleId: C, rateType, rate: price, ...more });
const person = (id: string, roleRates: Rate[], more: object = {}) => ({ id, firstName: id, lastName: "", memberRoles: [C], roleRates, ...more }) as unknown as TeamMember;
/** One day; each shift is a list of people. */
const day = (id: string, shifts: Seat[][], programType = "type-a") => ({
  id, eventType: id, date: "", location: "", programType,
  shifts: shifts.map((seats, i) => ({ id: `${id}${i}`, label: `S${i}`, assignments: seats.map(({ who = "m", role = C, setup = "own", ...x }) => ({ id: who, role, setup, ...x })) })),
}) as unknown as EventDay;
type Opts = { mode?: string; studio?: Rate[]; keep?: CostEntry[]; saved?: CostEntry[]; refresh?: ReadonlySet<string>; editors?: { userId: string; role: string }[] };
const bill = (days: EventDay[], team: TeamMember[], o: Opts = {}) => buildBill({ days, team, studioRates: o.studio ?? [], payMode: o.mode ?? "per_program", ...o });
/** Opened again after saving, then changed. */
const edit = (saved: CostEntry[], days: EventDay[], team: TeamMember[], o: Opts = {}) => bill(days, team, { keep: saved, saved, ...o });
const total = (b: { entries: CostEntry[] }, who = "m") => b.entries.find(e => e.memberId === who)?.totalBill ?? 0;
const lines = (b: { entries: CostEntry[] }, who = "m") => b.entries.find(e => e.memberId === who)?.lines ?? [];
const typed = (e: CostEntry[], amount: number) => e.map(x => ({ ...x, lines: x.lines!.map(l => ({ ...l, amount, edited: true })) }));
const own: Seat = {}, other: Seat = { setup: "other" }, rented: Seat = { setup: "rented" };

test("per program: a shift with own gear added to a saved program with other gear is not paid again", () => {
  const m = person("m", [rate("per_program", 3000)]);
  const first = bill([day("d1", [[other]])], [m]).entries;
  assert.equal(total({ entries: first }), 3000);
  const after = edit(first, [day("d1", [[other]]), day("d2", [[own]])], [m]);
  assert.equal(total(after), 3000);
  assert.equal(lines(after).filter(l => l.kind === "work").length, 1);
  // Saved and opened again: the same.
  assert.equal(total(edit(after.entries, [day("d1", [[other]]), day("d2", [[own]])], [m])), 3000);
});

test("per program: paid once for every order and mix of gear, also on the same day and with rented gear", () => {
  const m = person("m", [rate("per_program", 3000)]);
  for (const a of [own, other, rented]) for (const b of [own, other, rented]) for (const c of [own, other, rented]) {
    const saved = bill([day("d1", [[a]])], [m]).entries;
    assert.equal(total(edit(saved, [day("d1", [[a], [b]]), day("d2", [[c]])], [m])), 3000);
    assert.equal(total(bill([day("d1", [[a], [b]]), day("d2", [[c]])], [m])), 3000);
  }
});

test("per program: the saved price stays when the price changed later, and the new one is only offered", () => {
  const was = person("m", [rate("per_program", 3000)]), now = person("m", [rate("per_program", 4000)]);
  const saved = bill([day("d1", [[other]])], [was]).entries, days = [day("d1", [[other]]), day("d2", [[own]])];
  const b = edit(saved, days, [now]);
  assert.equal(total(b), 3000);
  assert.deepEqual(Object.values(b.news), [{ unitPrice: 4000, amount: 4000 }]);
  assert.equal(total(edit(saved, days, [now], { refresh: new Set(["m"]) })), 4000);
});

test("per program: a higher own-gear price is offered on a saved program, never added on top", () => {
  const m = person("m", [rate("per_program", 3000, { withSetup: 8000 })]);
  const days = [day("d1", [[other]]), day("d2", [[own]])], saved = bill([days[0]], [m]).entries;
  const b = edit(saved, days, [m]);
  assert.equal(total(b), 3000);
  assert.deepEqual(Object.values(b.news), [{ unitPrice: 8000, amount: 8000 }]);
  assert.equal(total(edit(saved, days, [m], { refresh: new Set(["m"]) })), 8000);
  assert.equal(total(bill(days, [m])), 8000);
});

test("per program: a typed amount stays and nothing is added to it", () => {
  const m = person("m", [rate("per_program", 3000)]), days = [day("d1", [[other]]), day("d2", [[own]])];
  const hand = typed(bill([days[0]], [m]).entries, 2500);
  assert.equal(total(edit(hand, days, [m])), 2500);
  assert.equal(total(bill(days, [m], { keep: hand })), 2500); // new program, not saved yet
  const noPrice = typed(bill([days[0]], [person("m", [])]).entries, 2500); // typed before there was a price
  assert.equal(total(edit(noPrice, days, [m])), 2500);
});

test("per program: when the first shift is taken away the other one is paid", () => {
  const m = person("m", [rate("per_program", 3000)]), saved = bill([day("d1", [[other]]), day("d2", [[own]])], [m]).entries;
  assert.equal(total(edit(saved, [day("d1", [[other]])], [m])), 3000);
  assert.equal(total(edit(saved, [day("d2", [[own]])], [m])), 3000);
});

test("per program: two kinds of work, and two people, are each paid", () => {
  const m = person("m", [rate("per_program", 3000), rate("per_program", 2000, { roleId: P })]), n = person("n", [rate("per_program", 1500)]);
  const saved = bill([day("d1", [[other]])], [m, n]).entries;
  const b = edit(saved, [day("d1", [[other, { role: P }]]), day("d2", [[own, { who: "n" }]])], [m, n]);
  assert.equal(total(b), 5000);
  assert.equal(total(b, "n"), 1500);
});

test("per day: a day counts once, a new day is added", () => {
  const m = person("m", [rate("per_day", 2000)]), o = { mode: "per_day" };
  const saved = bill([day("d1", [[other]])], [m], o).entries;
  assert.equal(total(edit(saved, [day("d1", [[other], [own]])], [m], o)), 2000);
  assert.equal(total(edit(saved, [day("d1", [[other]]), day("d2", [[own]])], [m], o)), 4000);
  assert.equal(total(edit(saved, [day("d1", [[other], [own]]), day("d2", [[own], [other]])], [m], o)), 4000);
});

test("per shift: every shift is paid, with the price of its gear", () => {
  const m = person("m", [rate("per_shift", 1000, { withSetup: 3000 })]), o = { mode: "per_shift" };
  const saved = bill([day("d1", [[other]])], [m], o).entries;
  assert.equal(total(edit(saved, [day("d1", [[other], [own]]), day("d2", [[own]])], [m], o)), 7000);
});

test("a shift price does not use up the program price of the same work", () => {
  const m = person("m", [rate("per_shift", 0, { withSetup: 3000 }), rate("per_program", 2500)]);
  assert.equal(total(bill([day("d1", [[own]]), day("d2", [[other]])], [m], { mode: "per_shift" })), 5500);
});

test("named prices picked by hand stay, also after another shift is added", () => {
  const m = person("m", [rate("per_shift", 3000), rate("custom", 5000, { label: "Full day" })]), o = { mode: "per_shift" };
  const parts: PayPart[] = [{ unit: "per_shift", name: "1 shift", price: 3000, n: 1, main: true }, { unit: "custom", label: "Full day", name: "Full day", price: 5000, n: 1 }];
  const pick = (e: CostEntry[]) => e.map(x => ({ ...x, lines: x.lines!.map(l => ({ ...l, parts, partsFor: 2 })) }));
  const two = [day("d1", [[own]]), day("d2", [[own]])], saved = bill(two, [m], { ...o, keep: pick(bill(two, [m], o).entries) }).entries;
  assert.equal(total({ entries: saved }), 8000);
  assert.equal(total(edit(saved, two, [m], o)), 8000);
  assert.equal(total(edit(saved, [...two, day("d3", [[other]])], [m], o)), 11000); // the shift with other gear is its own line
});

test("named prices with a program price: the program is still paid once", () => {
  const m = person("m", [rate("per_program", 3000), rate("custom", 700, { label: "Drone hour" })]);
  const parts: PayPart[] = [{ unit: "per_program", name: "Whole program", price: 3000, n: 1, main: true }, { unit: "custom", label: "Drone hour", name: "Drone hour", price: 700, n: 2 }];
  const d1 = day("d1", [[other]]), keep = bill([d1], [m]).entries.map(e => ({ ...e, lines: e.lines!.map(l => ({ ...l, parts, partsFor: 1 })) }));
  const saved = bill([d1], [m], { keep }).entries;
  assert.equal(total({ entries: saved }), 4400);
  assert.equal(total(edit(saved, [d1, day("d2", [[own]])], [m])), 4400);
});

test("gear rent goes on as before, for a line whose pay is already counted too", () => {
  const gear = [{ ownerId: "o", itemId: "g1", name: "Camera" }];
  const o = person("o", [], { setup: [{ id: "g1", category: "camera", name: "Camera", rent: 500, rentUnit: "per_shift", rents: { per_shift: 500 } }] });
  const m = person("m", [rate("per_program", 3000)]), uses: Seat = { setup: "other", gear }, pays: Seat = { ...uses, rentPaidBy: "member" };
  const saved = bill([day("d1", [[own]])], [m, o]).entries;
  const b = edit(saved, [day("d1", [[own]]), day("d2", [[uses], [uses]])], [m, o]);
  assert.equal(total(b), 3000);
  assert.equal(total(b, "o"), 1000);
  const cut = edit(saved, [day("d1", [[own]]), day("d2", [[pays], [pays]])], [m, o]);
  assert.equal(total(cut), 2000);
  assert.equal(total(cut, "o"), 1000);
  const back = edit(saved, [day("d1", [[own]]), day("d2", [[{ setup: "rented", rental: { amount: 400, item: "Light", paidBy: "member" } }]])], [m, o]);
  assert.equal(total(back), 3400); // money they paid for rented gear is given back
});

test("editing work beside shooting is paid on its own", () => {
  const m = person("m", [rate("per_program", 3000), rate("per_program", 1200, { roleId: "video_editor" })]), editors = [{ userId: "m", role: "video_editor" }];
  const saved = bill([day("d1", [[other]])], [m], { editors }).entries;
  assert.equal(total(edit(saved, [day("d1", [[other]]), day("d2", [[own]])], [m], { editors })), 4200);
});

test("2,000 random programs: saved in between or made in one go, the pay is the same", () => {
  let seed = 7;
  const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % n; };
  for (let i = 0; i < 2000; i++) {
    const mode = ["per_program", "per_day", "per_shift"][rnd(3)], price = 1000 + rnd(5) * 500, m = person("m", [rate(mode, price), rate(mode, price + 100, { roleId: P })]);
    const days = Array.from({ length: 1 + rnd(4) }, (_, d) => day(`d${d}`, Array.from({ length: 1 + rnd(3) }, () => [{ role: [C, P][rnd(2)], setup: (["own", "other", "rented"] as const)[rnd(3)] }])));
    let kept: CostEntry[] = [];
    for (let n = 1; n <= days.length; n++) kept = edit(kept, days.slice(0, n), [m], { mode }).entries;
    const seats = days.flatMap(d => d.shifts.map(s => ({ d: d.id, role: s.assignments[0].role })));
    const should = [C, P].reduce((sum, role) => {
      const mine = seats.filter(s => s.role === role), p = role === C ? price : price + 100;
      return sum + p * (!mine.length ? 0 : mode === "per_shift" ? mine.length : mode === "per_day" ? new Set(mine.map(s => s.d)).size : 1);
    }, 0);
    assert.equal(total({ entries: kept }), should, `saved in between, ${mode}, program ${i}`);
    assert.equal(total(bill(days, [m], { mode })), should, `in one go, ${mode}, program ${i}`);
  }
});
