"use client";

/**
 * Accounts: where the studio's money is, and every taka in and out by day (reorganized 22-DEC-2026).
 * Top to bottom: the accounts → the month (or year, all time, dates) → what came in and went out → the lines, day by day.
 */
import { Suspense, createElement, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Check, ChevronLeft, ChevronRight, Landmark, Loader2, Pencil, Plus, Star, UserRound, Wallet, X } from "lucide-react";
import { API_URL as API } from "@/lib/api";
import { isRec, nums, usePages, useSection, type Read, type Section } from "@/lib/use-section";
import { Keep, NotLoaded } from "@/components/ui/section-state";
import { localDateStr } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AccountForm as PayAccountForm } from "@/components/pay-accounts/account-form";
import type { StudioAccount } from "@/lib/pay-accounts";
import { CARD_SHADOW, Chips, EmptyState, PageHeader, RowsSkeleton, SearchField, Tile } from "@/components/ui/apple";
import { DrawerShell, EntryForm, TransferForm } from "./_components/forms";
import { LineDrawer } from "./_components/line-drawer";
import { MONTHS, SOURCE, TYPE, dayName, iconOf, isTransfer, kindLabel, kindOf, label, money, signed, type Account, type EntryKind, type Line } from "./_components/shared";

type Dir = "all" | "in" | "out" | "transfer";
type Kind = { sourceType: string; category?: string; direction: "in" | "out"; name: string };
type KindSum = { sourceType: string | null; category: string | null; direction: "in" | "out"; amount: number; count: number };
type Period = { mode: "month" | "year" | "all" | "dates"; y: number; m: number; from: string; to: string };
type Days = Record<string, { in: number; out: number }>;
type Drawer =
  | { kind: "account"; account?: Account }
  | { kind: "entry"; dir: EntryKind; line?: Line }
  | { kind: "transfer" }
  | { kind: "line"; line: Line }
  | null;

type Sum = { in: number; out: number; kinds: KindSum[] };
type LinePage = { data: Line[]; days: Days; totals: { in: number; out: number }; meta: { total: number; page: number; totalPages: number } };
const readAccounts: Read<{ accounts: Account[]; total: number }> = v => (nums(v, ["total"]) && Array.isArray(v.accounts) && v.accounts.every(a => nums(a, ["balance", "openingBalance"])) ? v as unknown as { accounts: Account[]; total: number } : null);
const readSum: Read<Sum> = v => (isRec(v) && nums(v.totals, ["in", "out"]) && Array.isArray(v.kinds) && v.kinds.every(k => nums(k, ["amount"])) ? { in: v.totals.in as number, out: v.totals.out as number, kinds: v.kinds as KindSum[] } : null);
const readLines: Read<LinePage> = v => (isRec(v) && Array.isArray(v.data) && v.data.every(l => nums(l, ["amount"])) && isRec(v.days) && nums(v.totals, ["in", "out"]) && nums(v.meta, ["total", "page", "totalPages"]) ? v as unknown as LinePage : null);
const lastPage = (p: LinePage) => p.meta.totalPages;

const two = (n: number) => String(n).padStart(2, "0");
/** First and last day of the period ("" = no limit). */
function rangeOf(p: Period) {
  if (p.mode === "month") return { from: `${p.y}-${two(p.m)}-01`, to: `${p.y}-${two(p.m)}-${two(new Date(p.y, p.m, 0).getDate())}` };
  if (p.mode === "year") return { from: `${p.y}-01-01`, to: `${p.y}-12-31` };
  if (p.mode === "dates") return { from: p.from, to: p.to };
  return { from: "", to: "" };
}

/** A number that rolls softly to its new value (jumps when the device asks for less motion). */
function Rolling({ value }: { value: number }) {
  const [n, setN] = useState(value);
  const at = useRef(value);
  useEffect(() => {
    const start = at.current, still = window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.hidden;
    if (start === value) return;
    let raf = 0; const t0 = performance.now(), ms = still ? 0 : 450;
    const step = (t: number) => {
      const k = ms ? Math.min(1, Math.max(0, (t - t0) / ms)) : 1;
      at.current = k === 1 ? value : Math.round(start + (value - start) * (1 - Math.pow(1 - k, 3)));
      setN(at.current);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    // A tab in the background gets no frames: the right number must still be there.
    const sure = setTimeout(() => { at.current = value; setN(value); }, ms + 150);
    return () => { cancelAnimationFrame(raf); clearTimeout(sure); };
  }, [value]);
  return <span className="tabular-nums">{money(n)}</span>;
}

function AccountsInner() {
  const q = useSearchParams();
  const now = new Date();
  const [accountId, setAccountId] = useState("");
  const [dir, setDir] = useState<Dir>(q.get("tab") === "out" ? "out" : "all");
  const [kind, setKind] = useState<Kind | null>(null);
  const [period, setPeriod] = useState<Period>({ mode: "month", y: now.getFullYear(), m: now.getMonth() + 1, from: "", to: "" });
  const [typed, setTyped] = useState("");
  const [search, setSearch] = useState("");

  const [drawer, setDrawer] = useState<Drawer>(null);

  useEffect(() => { const t = setTimeout(() => setSearch(typed.trim()), typed ? 300 : 0); return () => clearTimeout(t); }, [typed]);

  const range = useMemo(() => rangeOf(period), [period]);
  const base = useMemo(() => {
    const qs = new URLSearchParams();
    if (accountId) qs.set("accountId", accountId);
    if (range.from) qs.set("from", range.from);
    if (range.to) qs.set("to", range.to);
    return qs.toString();
  }, [accountId, range]);
  const query = useMemo(() => {
    const qs = new URLSearchParams(base);
    if (kind) { qs.set("sourceType", kind.sourceType); if (kind.category) qs.set("category", kind.category); }
    else if (dir !== "all") qs.set("direction", dir);
    if (search) qs.set("search", search);
    return qs.toString();
  }, [base, kind, dir, search]);

  /** Goes up when something was saved: every part is asked for again. */
  const [gen, setGen] = useState(0);
  const accs = useSection(`${API}/accounts`, readAccounts, gen), data = accs.data;
  const sum = useSection(`${API}/accounts/transactions?${base}${base ? "&" : ""}limit=1`, readSum, gen);
  const book = usePages(`${API}/accounts/transactions?${query}`, readLines, lastPage, gen), busy = book.busy;
  const { lines, days, meta } = useMemo(() => {
    if (!book.data) return { lines: null, days: {} as Days, meta: null };
    const seen = new Set<string>(), last = book.data[book.data.length - 1];
    // A line written meanwhile can push one onto the next page too: it is shown once.
    return { lines: book.data.flatMap(p => p.data).filter(l => !seen.has(l.id) && !!seen.add(l.id)), days: Object.assign({}, ...book.data.map(p => p.days)) as Days, meta: { ...last.meta, totals: last.totals } };
  }, [book.data]);

  const done = () => { setDrawer(null); setGen(g => g + 1); };

  const active = useMemo(() => (data?.accounts ?? []).filter(a => a.isActive), [data]);
  const sel = data?.accounts.find(a => a.id === accountId);
  const filtered = !!kind || dir !== "all" || !!search;
  const clear = () => { setKind(null); setDir("all"); setTyped(""); setSearch(""); };
  const pickDir = (d: Dir) => { setDir(d); setKind(null); };

  const groups = useMemo(() => {
    const out: { day: string; rows: Line[] }[] = [];
    // With every account shown, a transfer is one row (Cash → bKash), not an "out" and an "in".
    const outs = new Set((lines ?? []).filter(l => l.sourceType === "transfer_out").map(l => l.transferId));
    for (const l of lines ?? []) {
      if (!accountId && l.sourceType === "transfer_in" && outs.has(l.transferId)) continue;
      const g = out[out.length - 1]; if (g?.day === l.day) g.rows.push(l); else out.push({ day: l.day, rows: [l] }); }
    return out;
  }, [lines, accountId]);

  const actions = [
    { name: "Money in", icon: ArrowDownLeft, tone: "text-[#1F8A5B] bg-[#E9F5EF]", go: () => setDrawer({ kind: "entry", dir: "income" }) },
    { name: "Expense", icon: ArrowUpRight, tone: "text-[#C2304F] bg-[#FDECEF]", go: () => setDrawer({ kind: "entry", dir: "expense" }) },
    { name: "Transfer", icon: ArrowLeftRight, tone: "text-[#5B3FD0] bg-[#EEE8FD]", go: () => setDrawer({ kind: "transfer" }), off: active.length < 2 },
    { name: "Owner", icon: UserRound, tone: "text-[#4A4658] bg-[#F1EFF5]", go: () => setDrawer({ kind: "entry", dir: "owner_draw" }) },
  ];

  return (
    <div>
      <PageHeader icon={Landmark} color="blue" title="Accounts" sub="All your money, in and out, by day">
        <div className="grid grid-cols-4 gap-2 w-full sm:flex sm:w-auto sm:flex-wrap sm:justify-end">
          {actions.map(a => (
            <button key={a.name} type="button" onClick={a.go} disabled={!data || a.off} title={a.off ? "Add a second account to move money between them" : undefined}
              className={cn("sp-press bg-white disabled:opacity-50 rounded-[18px] sm:rounded-full py-2.5 sm:py-0 sm:h-11 sm:pl-2 sm:pr-4 flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2 text-[12px] sm:text-[14px] font-semibold text-[#17151F] hover:bg-[#F7F5FB]", CARD_SHADOW)}>
              <span className={cn("w-9 h-9 sm:w-7 sm:h-7 rounded-full inline-flex items-center justify-center", a.tone)}><a.icon className="w-[18px] h-[18px] sm:w-4 sm:h-4" /></span>
              {a.name}
            </button>
          ))}
        </div>
      </PageHeader>

      {/* ── Where the money is ── */}
      <section aria-label="Your accounts" className="mb-7">
        <div className="flex items-center justify-between gap-3 mb-1.5">
          <h2 className="text-[18px] font-extrabold tracking-[-0.01em] text-[#17151F]">Your accounts</h2>
          <button type="button" onClick={() => setDrawer({ kind: "account" })} disabled={!data} className="sp-press h-10 px-3 -mr-1 rounded-full text-[14px] font-semibold text-[#5B3FD0] inline-flex items-center gap-1 hover:bg-white/70"><Plus className="w-4 h-4" />Add account</button>
        </div>
        <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory scroll-px-3 -mx-3 px-3 pt-1 pb-6 -mb-4 [scrollbar-width:none] sm:mx-0 sm:px-0 sm:pb-1 sm:mb-0 sm:grid sm:grid-cols-[repeat(auto-fill,minmax(210px,1fr))] sm:overflow-visible">
          {accs.state === "error" ? <div className={cn("w-full sm:col-span-full bg-white rounded-[20px]", CARD_SHADOW)}><NotLoaded what="Your accounts did not load, so their balances are not known." onRetry={accs.retry} /></div>
          : !data ? [0, 1, 2].map(i => <div key={i} className="sp-skel h-[108px] sm:h-[98px] min-w-[224px] sm:min-w-0 rounded-[20px]" />) : (
            <>
              <button type="button" aria-pressed={!accountId} onClick={() => setAccountId("")}
                className={cn("sp-press snap-start min-w-[224px] sm:min-w-0 min-h-[108px] sm:min-h-[98px] text-left rounded-[20px] px-4 py-3.5 flex flex-col bg-[#0F5B56] text-white shadow-[0_14px_30px_-16px_rgba(15,91,86,.7)] outline-offset-2", accountId && "opacity-75 hover:opacity-100")}>
                <span className="flex items-center justify-between gap-2 text-[13px] font-semibold text-white/85">All accounts{!accountId && <Check className="w-4 h-4" aria-hidden />}</span>
                <span className="mt-auto pt-1 text-[24px] font-extrabold tracking-[-0.02em] leading-tight"><Rolling value={data.total} /></span>
                <span className="text-xs text-white/80">in {active.length === 1 ? "1 account" : `${active.length} accounts`} now</span>
              </button>
              {data.accounts.map(a => {
                const t = TYPE[a.type] ?? TYPE.other, on = accountId === a.id;
                return (
                  <div key={a.id} className={cn("relative snap-start min-w-[224px] sm:min-w-0", !a.isActive && "opacity-60")}>
                    <button type="button" aria-pressed={on} onClick={() => setAccountId(on ? "" : a.id)}
                      className={cn("sp-press w-full h-full min-h-[108px] sm:min-h-[98px] text-left rounded-[20px] px-4 py-3.5 flex flex-col bg-white", CARD_SHADOW)}>
                      {on && <span aria-hidden className="sp-fade-in pointer-events-none absolute inset-0 rounded-[20px] border-2 border-[#126B66]" />}
                      <span className="flex items-center gap-2.5 pr-8 min-w-0 w-full">
                        <Tile icon={t.icon} color={t.tile} size={32} />
                        <span className="min-w-0">
                          <span className="flex items-center gap-1 text-[14px] font-semibold text-[#17151F]"><span className="truncate">{a.name}</span>{a.isDefault && <Star className="w-3 h-3 flex-shrink-0 text-[#7D5CEF] fill-[#7D5CEF]" aria-label="Main account" />}</span>
                          <span className="block text-xs text-[#6B6680] truncate">{!a.isActive ? "Turned off" : a.accountNumber || a.bankName || t.label}</span>
                        </span>
                      </span>
                      <span className={cn("mt-auto pt-2 text-[20px] font-extrabold tracking-[-0.01em] leading-tight", a.balance < 0 ? "text-[#C2304F]" : "text-[#17151F]")}><Rolling value={a.balance} /></span>
                    </button>
                    <button type="button" onClick={() => setDrawer({ kind: "account", account: a })} aria-label={`Edit ${a.name}`} className="absolute top-2 right-2 w-10 h-10 rounded-full inline-flex items-center justify-center text-[#6B6680] hover:bg-[#F5F3FA]"><Pencil className="w-4 h-4" /></button>
                  </div>
                );
              })}
            </>
          )}
        </div>
        {data?.accounts.filter(a => a.balance < 0).map(a => (
          <p key={a.id} className="sp-reveal mt-3 flex items-start gap-2 rounded-2xl bg-white px-4 py-3 text-[13.5px] text-[#4A4658]">
            <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0 text-[#C2304F]" />
            <span><b className="text-[#17151F]">{a.name}</b> is below zero. {a.openingBalance === 0 ? "Usually that means the money already in it when you started was not written. " : ""}
              <button type="button" onClick={() => setDrawer({ kind: "account", account: a })} className="font-semibold text-[#5B3FD0] hover:underline">{a.openingBalance === 0 ? "Write the starting balance" : "Check the starting balance"}</button></span>
          </p>
        ))}
      </section>

      {/* ── The period: what came in, what went out ── */}
      <section aria-label="In and out" className="mb-8">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <h2 className="text-[18px] font-extrabold tracking-[-0.01em] text-[#17151F]">{sel ? sel.name : accountId ? "This account" : "In and out"}</h2>
          <PeriodPicker value={period} onChange={setPeriod} />
        </div>
        <Summary s={sum} inAccount={!!accountId} kind={kind} onKind={k => { setKind(k); setDir("all"); }} />
      </section>

      {/* ── Every line, day by day ── */}
      <section aria-label="All entries">
        <div className="flex flex-col md:flex-row md:items-center gap-x-3 gap-y-2 mb-1">
          {kind ? (
            <button type="button" onClick={() => setKind(null)} className="sp-fade-in self-start h-9 mb-4 pl-3.5 pr-2.5 rounded-full bg-[#16141D] text-white text-[13px] font-semibold inline-flex items-center gap-1.5">Only: {kind.name}<X className="w-4 h-4" aria-label="Remove this filter" /></button>
          ) : (
            <Chips label="Show" value={dir} onChange={pickDir} options={[{ value: "all", label: "All" }, { value: "in", label: "Money in" }, { value: "out", label: "Money out" }, { value: "transfer", label: "Transfers" }]} />
          )}
          <SearchField value={typed} onChange={setTyped} placeholder="Search name, program or note" className="w-full md:w-72 md:ml-auto mb-4" busy={busy && !!typed} />
        </div>

        {filtered && meta && !busy && meta.total > 0 && (
          <p className="sp-fade-in px-1 mb-3 text-[13px] text-[#6B6680] tabular-nums">
            {!accountId && dir === "transfer" ? <>Transferred <b className="text-[#17151F]">{money(meta.totals.out)}</b> between your accounts</> : <>
            {meta.total} {meta.total === 1 ? "entry" : "entries"}{meta.totals.in > 0 && <> · in <b className="text-[#1F8A5B]">{money(meta.totals.in)}</b></>}{meta.totals.out > 0 && <> · out <b className="text-[#C2304F]">{money(meta.totals.out)}</b></>}</>}
          </p>
        )}

        {book.state === "error" ? <div className={cn("bg-white rounded-[20px]", CARD_SHADOW)}><NotLoaded what="These entries did not load." onRetry={book.retry} className="py-14" /></div>
        : !lines || !meta ? <div className={cn("bg-white rounded-[20px] overflow-hidden", CARD_SHADOW)}><RowsSkeleton n={5} /></div> : lines.length === 0 ? (
          <div className={cn("transition-opacity", busy && "opacity-60")}>
            {filtered
              ? <EmptyState icon={Wallet} title="Nothing matches" text="Try another word or take the filter off." action={<button type="button" onClick={clear} className="sp-press h-11 px-5 rounded-full bg-[#EEEBF4] text-[14px] font-semibold text-[#17151F]">Show everything</button>} />
              : <EmptyState icon={Wallet} title={period.mode === "month" ? `No money in or out in ${MONTHS[period.m - 1]}` : "No money in or out here"} text="Client payments, expenses, team pay and salaries come here by themselves."
                  action={period.mode !== "all" ? <button type="button" onClick={() => setPeriod({ ...period, mode: "all" })} className="sp-press h-11 px-5 rounded-full bg-[#EEEBF4] text-[14px] font-semibold text-[#17151F]">Show all time</button> : undefined} />}
          </div>
        ) : (
          <div key={query} className={cn("sp-fade-in transition-opacity", busy && "opacity-60")} aria-busy={busy}>
            {groups.map(g => (
              <div key={g.day} className="mb-5">
                <div className="flex items-baseline justify-between gap-3 px-1 mb-2">
                  <h3 className="text-[14px] font-bold text-[#17151F]">{dayName(g.day)}</h3>
                  <p className="text-[13px] font-semibold tabular-nums flex gap-3">
                    {(days[g.day]?.in ?? 0) > 0 && <span className="text-[#1F8A5B]"><span className="sr-only">In </span>{signed("in", days[g.day].in)}</span>}
                    {(days[g.day]?.out ?? 0) > 0 && <span className="text-[#C2304F]"><span className="sr-only">Out </span>{signed("out", days[g.day].out)}</span>}
                  </p>
                </div>
                <div className={cn("bg-white rounded-[20px] overflow-hidden divide-y divide-[#EEEBF4]", CARD_SHADOW)}>
                  {g.rows.map(l => <LineRow key={l.id} l={l} showAccount={!accountId} onOpen={() => setDrawer({ kind: "line", line: l })} />)}
                </div>
              </div>
            ))}
            {book.more !== "no" ? (
              <div className="flex flex-col items-center gap-2 pt-1 pb-4">
                <button type="button" onClick={book.showMore} disabled={busy || book.more === "loading"} className={cn("sp-press h-11 px-6 rounded-full bg-white text-[14px] font-semibold text-[#17151F] inline-flex items-center gap-2 disabled:opacity-70", CARD_SHADOW)}>{book.more === "loading" && <Loader2 className="w-4 h-4 animate-spin" />}Show more</button>
                {book.more === "error" ? <p role="alert" className="text-[13px] text-[#C2304F]">The next ones did not load. Press again.</p> : <p className="text-xs text-[#6B6680] tabular-nums">{lines.length} of {meta.total}</p>}
              </div>
            ) : sel && period.mode === "all" && !filtered && sel.openingBalance !== 0 && (
              <p className="px-1 pb-4 text-[13px] text-[#6B6680]">{sel.name} started with <b className="text-[#17151F] tabular-nums">{money(sel.openingBalance)}</b>.</p>
            )}
          </div>
        )}
      </section>

      {/* The same form as Settings → Payment accounts (one list, Faisal 10-DEC-2026). */}
      {drawer?.kind === "account" && <PayAccountForm account={drawer.account as StudioAccount | undefined} onClose={() => setDrawer(null)} onDone={done} />}
      {drawer?.kind === "line" && <LineDrawer line={drawer.line} onClose={() => setDrawer(null)} onDeleted={done} onEdit={() => setDrawer({ kind: "entry", dir: kindOf(drawer.line), line: drawer.line })} />}
      {(drawer?.kind === "entry" || drawer?.kind === "transfer") && <DrawerShell onClose={() => setDrawer(null)}>
        {drawer.kind === "entry" && <EntryForm prefer={accountId} dir={drawer.dir} line={drawer.line} accounts={drawer.line ? (data?.accounts ?? []).filter(a => a.isActive || a.id === drawer.line?.account.id) : active} onDone={done} />}
        {drawer.kind === "transfer" && <TransferForm accounts={active} onDone={done} />}
      </DrawerShell>}
    </div>
  );
}

function KindIcon({ source, category, direction, className }: { source?: string | null; category?: string | null; direction: "in" | "out"; className?: string }) {
  return createElement(iconOf(source, category, direction), { className });
}

function LineRow({ l, showAccount, onOpen }: { l: Line; showAccount: boolean; onOpen: () => void }) {
  const moved = isTransfer(l);
  const program = l.bookingId ? (l.programDeleted || !l.program ? "Deleted program" : l.program.name || l.program.number) : null;
  // The description often holds the program already; don't say it twice.
  const under = [kindLabel(l), showAccount && !moved ? l.account.name : null, program && !l.description.includes(program) ? program : null, l.edited ? "edited" : null].filter(Boolean).join(" · ");
  return (
    <button type="button" onClick={onOpen} className="w-full flex items-center gap-3 px-4 sm:px-5 py-3 min-h-[64px] text-left transition-colors hover:bg-[#F7F5FB] active:bg-[#F1EFF5]">
      <span className={cn("w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0", moved ? "bg-[#EEE8FD] text-[#5B3FD0]" : l.direction === "in" ? "bg-[#E9F5EF] text-[#1F8A5B]" : "bg-[#FDECEF] text-[#C2304F]")}><KindIcon source={l.sourceType} category={l.category} direction={l.direction} className="w-[18px] h-[18px]" /></span>
      <span className="flex-1 min-w-0">
        <span className="block text-[15px] font-semibold text-[#17151F] truncate">{l.description}</span>
        <span className="block text-[13px] text-[#6B6680] truncate">{under}</span>
      </span>
      <span className="text-right flex-shrink-0">
        <span className={cn("block text-[15px] font-bold tabular-nums", moved && showAccount ? "text-[#4A4658]" : l.direction === "in" ? "text-[#1F8A5B]" : "text-[#C2304F]")}>{moved && showAccount ? money(l.amount) : signed(l.direction, l.amount)}</span>
        {l.balanceAfter !== null && <span className="block text-xs text-[#6B6680] tabular-nums"><span className="sr-only">Balance after: </span>{money(l.balanceAfter)}</span>}
      </span>
    </button>
  );
}

function PeriodPicker({ value: p, onChange }: { value: Period; onChange: (p: Period) => void }) {
  const now = new Date(), y = now.getFullYear(), m = now.getMonth() + 1;
  const step = (d: number) => {
    if (p.mode === "year") return onChange({ ...p, y: p.y + d });
    const t = new Date(p.y, p.m - 1 + d, 1);
    onChange({ ...p, y: t.getFullYear(), m: t.getMonth() + 1 });
  };
  const atEnd = p.mode === "year" ? p.y >= y : p.y > y || (p.y === y && p.m >= m);
  const today = localDateStr();
  const box = "h-10 px-3 rounded-full bg-white text-[14px] text-[#17151F] shadow-[0_1px_2px_rgba(22,18,40,.06)] min-w-0";
  const pick = (mode: Period["mode"]) => {
    // "Dates" starts from what is on screen, so nothing jumps.
    if (mode === "dates") { const r = rangeOf(p); onChange({ ...p, mode, from: r.from, to: r.to && r.to > today ? today : r.to }); }
    else if (mode === "month" && p.mode === "year" && p.y === y) onChange({ ...p, mode, m: Math.min(p.m, m) });
    else onChange({ ...p, mode });
  };
  return (
    <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
      <div role="radiogroup" aria-label="Period" className="flex p-1 rounded-full bg-white/80 shadow-[0_1px_2px_rgba(22,18,40,.06)]">
        {([["month", "Month"], ["year", "Year"], ["all", "All time"], ["dates", "Dates"]] as const).map(([k, l]) => (
          <button key={k} type="button" role="radio" aria-checked={p.mode === k} onClick={() => pick(k)} className={cn("h-9 px-3.5 rounded-full text-[13px] font-semibold transition-colors", p.mode === k ? "bg-[#16141D] text-white" : "text-[#4A4658] hover:text-[#17151F]")}>{l}</button>
        ))}
      </div>
      {(p.mode === "month" || p.mode === "year") && (
        <div className="flex items-center rounded-full bg-white/80 shadow-[0_1px_2px_rgba(22,18,40,.06)] p-1">
          <button type="button" onClick={() => step(-1)} aria-label={p.mode === "year" ? "Year before" : "Month before"} className="w-9 h-9 rounded-full inline-flex items-center justify-center text-[#4A4658] hover:bg-[#F1EFF5]"><ChevronLeft className="w-4 h-4" /></button>
          <span aria-live="polite" className={cn("text-center text-[14px] font-bold text-[#17151F] tabular-nums", p.mode === "year" ? "min-w-[56px]" : "min-w-[128px]")}>{p.mode === "year" ? p.y : `${MONTHS[p.m - 1]} ${p.y}`}</span>
          <button type="button" onClick={() => step(1)} disabled={atEnd} aria-label={p.mode === "year" ? "Next year" : "Next month"} className="w-9 h-9 rounded-full inline-flex items-center justify-center text-[#4A4658] hover:bg-[#F1EFF5] disabled:opacity-30"><ChevronRight className="w-4 h-4" /></button>
        </div>
      )}
      {p.mode === "dates" && (
        <div className="flex items-center gap-2">
          <input type="date" aria-label="From" value={p.from} max={p.to || today} onChange={e => onChange({ ...p, from: e.target.value })} className={box} />
          <span className="text-[13px] text-[#6B6680]">to</span>
          <input type="date" aria-label="To" value={p.to} min={p.from || undefined} max={today} onChange={e => onChange({ ...p, to: e.target.value })} className={box} />
        </div>
      )}
    </div>
  );
}

function Summary({ s, inAccount, kind, onKind }: { s: Section<Sum>; inAccount: boolean; kind: Kind | null; onKind: (k: Kind | null) => void }) {
  return <Keep ready={!!s.data}>{s.data ? <SumCard sum={s.data} inAccount={inAccount} kind={kind} onKind={onKind} />
    : s.state === "error" ? <div className={cn("bg-white rounded-[20px]", CARD_SHADOW)}><NotLoaded what="What came in and went out did not load." onRetry={s.retry} className="py-14" /></div>
    : <div role="status" aria-label="Loading" className="sp-skel h-[180px] rounded-[20px]" />}</Keep>;
}

function SumCard({ sum, inAccount, kind, onKind }: { sum: Sum; inAccount: boolean; kind: Kind | null; onKind: (k: Kind | null) => void }) {
  const net = sum.in - sum.out;
  return (
    <div className={cn("bg-white rounded-[20px] overflow-hidden", CARD_SHADOW)}>
      <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#EEEBF4]">
        {(["in", "out"] as const).map(side => (
          <Side key={side} side={side} total={sum[side]} kinds={sum.kinds} kind={kind} onKind={onKind} />
        ))}
      </div>
      <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 bg-[#F7F5FB]">
        <span className="text-[14px] text-[#4A4658]">{net < 0 ? "More went out than came in" : inAccount ? "Stayed in this account" : "Left after what went out"}</span>
        <span className={cn("text-[18px] font-extrabold", net < 0 ? "text-[#C2304F]" : "text-[#17151F]")}><Rolling value={net} /></span>
      </div>
    </div>
  );
}

function Side({ side, total, kinds, kind, onKind }: { side: "in" | "out"; total: number; kinds: KindSum[]; kind: Kind | null; onKind: (k: Kind | null) => void }) {
  const [all, setAll] = useState(false);
  const rows = useMemo(() => {
    // Expenses and other income are split by category; everything else is one row per kind.
    const m = new Map<string, { k: Kind | null; name: string; source: string | null; category: string | null; amount: number }>();
    for (const x of kinds.filter(x => x.direction === side)) {
      const split = x.sourceType === "expense" || x.sourceType === "other_income";
      const name = split ? (x.category ? label(x.category) : SOURCE[x.sourceType ?? ""]) : SOURCE[x.sourceType ?? ""] ?? "Other entries";
      const id = `${x.sourceType}|${split ? x.category : ""}`;
      const had = m.get(id);
      if (had) had.amount += x.amount;
      else m.set(id, { k: x.sourceType ? { sourceType: x.sourceType, direction: side, name, ...(split ? { category: x.category ?? "none" } : {}) } : null, name, source: x.sourceType, category: x.category, amount: x.amount });
    }
    return [...m.entries()].map(([id, r]) => ({ id, ...r })).sort((a, b) => b.amount - a.amount);
  }, [kinds, side]);
  const shown = all ? rows : rows.slice(0, 3);
  const green = side === "in";
  return (
    <div className="p-4 sm:p-5 min-w-0">
      <p className="text-[13px] font-semibold text-[#4A4658]">{green ? "Came in" : "Went out"}</p>
      <p className={cn("mt-0.5 text-[26px] font-extrabold tracking-[-0.02em] leading-tight", green ? "text-[#1F8A5B]" : "text-[#C2304F]")}><Rolling value={total} /></p>
      <div className="mt-3 -mx-2">
        {rows.length === 0 && <p className="px-2 text-[13.5px] text-[#6B6680]">{green ? "Nothing came in." : "Nothing went out."}</p>}
        {shown.map(r => {
          const on = !!kind && !!r.k && kind.sourceType === r.k.sourceType && kind.category === r.k.category;
          return (
            <button key={r.id} type="button" disabled={!r.k} aria-pressed={on} onClick={() => onKind(on ? null : r.k)} className={cn("w-full text-left px-2 py-2 rounded-[14px] transition-colors", on ? "bg-[#EEE8FD]" : "hover:bg-[#F7F5FB]")}>
              <span className="flex items-center gap-2 text-[14px]">
                <KindIcon source={r.source} category={r.category} direction={side} className="w-4 h-4 text-[#6B6680] flex-shrink-0" />
                <span className="flex-1 min-w-0 truncate text-[#17151F]">{r.name}</span>
                <span className="font-semibold text-[#17151F] tabular-nums">{money(r.amount)}</span>
              </span>
              <span className="block mt-1.5 ml-6 h-1.5 rounded-full bg-[#F1EFF5] overflow-hidden" aria-hidden>
                <span className={cn("block h-full rounded-full origin-left transition-transform duration-500 motion-reduce:transition-none", green ? "bg-[#1F8A5B]" : "bg-[#C2304F]")} style={{ transform: `scaleX(${total > 0 ? Math.max(0.02, r.amount / total) : 0})` }} />
              </span>
            </button>
          );
        })}
        {rows.length > 3 && <button type="button" onClick={() => setAll(v => !v)} className="px-2 min-h-[40px] text-[13px] font-semibold text-[#5B3FD0]">{all ? "Show less" : `Show ${rows.length - 3} more`}</button>}
      </div>
    </div>
  );
}

export default function AccountsPage() {
  return <Suspense><AccountsInner /></Suspense>;
}
