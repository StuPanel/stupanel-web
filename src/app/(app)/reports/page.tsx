"use client";

import { BarChart3 as HeaderIcon } from "lucide-react";
import { CARD_SHADOW, PageHeader, StatCard as AStat, Tile } from "@/components/ui/apple";

import { useEffect, useRef, useState } from "react";
import {
  DollarSign, Camera, Users, Loader2, ChevronDown, ChevronUp, Layers, CreditCard, Package, Truck, Image, Wrench, Handshake, ChevronLeft, ChevronRight, Wallet, PiggyBank, RotateCw,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { API_URL as API } from "@/lib/api";
import { formatCurrency, formatCurrencyCompact } from "@/lib/format";
import { readClients, readMonthly, readStatus, readSummary, readTeam, readYears, useSection, type Section } from "./report-data";


const MONTHS_SHORT = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const MONTHS_LONG = ["January","February","March","April","May","June","July","August","September","October","November","December"];
/** Expense kinds from Accounts, as the studio reads them. */
const CAT_LABEL: Record<string, string> = { rent: "Rent", utilities: "Electricity & bills", internet: "Internet", marketing: "Marketing", transport: "Transport", food: "Food", equipment: "Gear rent & repair", printing: "Printing", album: "Album", bank_charge: "Bank & bKash charges", misc: "Other" };
const catLabel = (c: string) => CAT_LABEL[c] ?? c.replace(/_/g, " ").replace(/^\w/, x => x.toUpperCase());

const STATUS_LABEL: Record<string, string> = {
  inquiry: "Inquiry", quote_sent: "Quote Sent", confirmed: "Confirmed",
  advance_received: "Confirmed", in_progress: "Shooting", editing: "Editing",
  ready_for_delivery: "Ready", delivered: "Delivered", completed: "Completed",
  cancelled: "Cancelled", refunded: "Cancelled",
};
const STATUS_COLOR: Record<string, string> = {
  inquiry: "bg-[#C2304F]", quote_sent: "bg-[#9E3A8C]", confirmed: "bg-[#7D5CEF]",
  advance_received: "bg-[#5B3FD0]", in_progress: "bg-[#126B66]", editing: "bg-[#1F5C99]",
  ready_for_delivery: "bg-[#7D5CEF]", delivered: "bg-[#4A4658]", completed: "bg-[#1F8A5B]",
  cancelled: "bg-[#8A2E2E]", refunded: "bg-[#8A2E2E]",
};

function fmt(n: number, currency?: string) { return formatCurrencyCompact(n, currency); }
function fmtFull(n: number, currency?: string) { return formatCurrency(Math.round(n), currency); }
/** To the last paisa (VAT makes them), so the lines of a sum add up as written. */
function fmtExact(n: number) { return formatCurrency(Math.round(n * 100) / 100); }

export default function ReportsPage() {
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  /** 0 = the whole year, 1–12 = one month. */
  const [month, setMonth] = useState(0);
  const [officeOpen, setOfficeOpen] = useState(false);
  const [chartMetric, setChartMetric] = useState<"revenue" | "profit" | "realProfit" | "programs">("revenue");
  const [costsOpen, setCostsOpen] = useState(false);

  const at = `${API}/dashboard/reports`, q = `year=${year}${month ? `&month=${month}` : ""}`;
  const sum = useSection(`${at}/summary?${q}`, readSummary);
  const byMonth = useSection(`${at}/monthly?year=${year}`, readMonthly);
  const clients = useSection(`${at}/top-clients?${q}`, readClients);
  const statuses = useSection(`${at}/status-breakdown?${q}`, readStatus);
  const team = useSection(`${at}/team-earnings?${q}`, readTeam);
  // Every year with programs or money, next year's bookings included (Faisal 22-DEC-2026).
  const yearList = useSection(`${at}/years`, readYears);
  const years = yearList.data ?? [currentYear];
  const summary = sum.data, monthly = byMonth.data, topClients = clients.data ?? [], statusBreakdown = statuses.data ?? [], teamEarnings = team.data ?? [];

  const parts: [string, Section<unknown>][] = [["Profit & loss", sum], ["Month by month", byMonth], ["Programs by status", statuses], ["Top clients", clients], ["Team earnings", team], ["The list of years", yearList]];
  const failed = parts.filter(([, x]) => x.state === "error");

  // VAT is the government's: with VAT in a year its sales are shown before VAT, so sales − costs = profit.
  const yearVat = (monthly ?? []).reduce((t, m) => t + m.vat, 0) > 0.004;
  const salesWord = yearVat ? "Sales before VAT" : "Sales";
  const chartData = (monthly ?? []).map(m => ({ ...m, value: chartMetric === "revenue" ? m.revenue - m.vat : Number(m[chartMetric] ?? 0) }));
  const chartMax = Math.max(...chartData.map(d => Math.abs(d.value)), 1);
  const periodName = month ? `${MONTHS_LONG[month - 1]} ${year}` : String(year);
  const st = summary?.studio;
  const vat = summary && summary.vat > 0.004 ? summary.vat : 0;
  const vatHere = summary?.vat ?? (monthly ?? []).reduce((t, m) => t + (!month || m.month === month ? m.vat : 0), 0);
  const withVat = vatHere > 0.004 ? <span className="block mt-0.5 text-xs font-normal text-[#6B6680]">Amounts with VAT</span> : null;
  const totalStatusCount = statusBreakdown.reduce((s, i) => s + i.count, 0);

  return (
    <div className="space-y-5">
      {/* Header */}
      <PageHeader icon={HeaderIcon} color="blue" title="Reports" sub={<>Money, programs, clients and team. Each program counts in the month it happens.</>}>
        <PeriodPicker years={years} year={year} month={month} onYear={y => setYear(y)} onMonth={setMonth} />
      </PageHeader>

      {failed.length > 0 && (
        <div role="alert" className="rounded-[20px] bg-[#FDECEF] px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-3">
          <p className="flex-1 min-w-0 text-[14px] text-[#17151F]">
            <span className="font-bold">{failed.length === parts.length ? "The report did not load." : "Some of this report did not load."}</span>{" "}
            {failed.length === parts.length ? "Check your internet and try again." : `Missing: ${failed.map(([n]) => n).join(", ")}.`}
          </p>
          <button type="button" onClick={() => failed.forEach(([, x]) => x.retry())} className="h-11 px-5 rounded-full bg-[#16141D] text-white text-[14px] font-semibold inline-flex items-center justify-center gap-2 flex-shrink-0"><RotateCw className="w-4 h-4" aria-hidden />Try again</button>
        </div>
      )}

      <Keep ready={!!summary}>
      {!summary && <section aria-label="Profit and loss"><h2 className="px-1 mb-2 text-[13px] font-bold text-[#4A4658]">Profit &amp; loss — {periodName}</h2><div className={cn("bg-white rounded-[20px] p-5", CARD_SHADOW)}><Waiting s={sum} tall /></div></section>}
      {summary && (
        <div className="space-y-5">
          {/* Top stat cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <AStat label="Programs" value={String(summary.totalPrograms)} icon={Camera} color="deep" />
            <AStat label="Programs are worth" value={fmt(summary.netRevenue)} icon={Layers} color="blue" sub={[summary.totalDiscount > 0 ? `After ${fmtFull(summary.totalDiscount)} discount` : vat ? "" : "No discount given", vat ? `${fmtFull(vat)} of it is VAT` : ""].filter(Boolean).join(". ")} />
            <AStat label="Received" value={fmt(summary.collected)} icon={CreditCard} color="green" />
            <AStat label="Still due" value={fmt(summary.outstanding)} icon={DollarSign} color="red" sub="From clients" />
          </div>

          {/* Profit & loss in two steps (Faisal 22-DEC-2026): what the programs made, then the studio's own
              money — other income in, office and salaries out — gives the real profit. */}
          <section>
            <h2 className="px-1 mb-2 text-[13px] font-bold text-[#4A4658]">Profit &amp; loss — {periodName}</h2>
            <div className={cn("bg-white rounded-[20px] p-5", CARD_SHADOW)}>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-4">
                {[
                  { label: vat ? "Sales before VAT" : "Sales", value: fmt(summary.netRevenue - vat), cls: "text-[#17151F]" },
                  { label: "Program costs", value: fmt(summary.totalCost), cls: "text-[#C2304F]" },
                  { label: "Program profit", value: fmt(summary.netProfit), cls: summary.netProfit >= 0 ? "text-[#1F8A5B]" : "text-[#C2304F]" },
                  ...(st ? [{ label: "Real profit", value: fmt(st.realProfit), cls: st.realProfit >= 0 ? "text-[#1F8A5B]" : "text-[#C2304F]" }]
                    : [{ label: "Margin", value: `${summary.margin}%`, cls: summary.margin >= 0 ? "text-[#1F8A5B]" : "text-[#C2304F]" }]),
                ].map(x => (
                  <div key={x.label}>
                    <p className="text-[13px] font-semibold text-[#4A4658]">{x.label}</p>
                    <p className={cn("text-[22px] font-extrabold tracking-[-0.02em] tabular-nums mt-1", x.cls)}>{x.value}</p>
                  </div>
                ))}
              </div>

              {/* The sum, line by line */}
              <div className="rounded-[16px] bg-[#F7F6FB] divide-y divide-[#ECEAF2]">
                <Step label="Sales from programs" hint={vat ? "With VAT, as the clients pay it" : undefined} value={summary.netRevenue} />
                {vat > 0 && <Step label="VAT" hint="Collected for the government, so it is not your income" value={-vat} />}
                {vat > 0 && <Step label="Sales before VAT" value={summary.netRevenue - vat} plain />}
                <Step label="Program costs" hint="Team, transport, album, gear rent, referral pay and expenses entered for a program" value={-summary.totalCost}
                  toggle={{ open: costsOpen, onClick: () => setCostsOpen(o => !o) }} />
                {costsOpen && (
                  <div className="px-4 py-2 bg-white/60">
                    {[
                      { label: "Team", value: summary.teamCost, icon: Users, color: "blue" },
                      { label: "Transport", value: summary.transportCost, icon: Truck, color: "teal" },
                      { label: "Album & print", value: summary.albumCost, icon: Image, color: "orchid" },
                      { label: "Equipment", value: summary.equipCost, icon: Wrench, color: "ink" },
                      { label: "Other", value: summary.otherCost, icon: Package, color: "violet" },
                      ...((summary.spentCost ?? 0) > 0 ? [{ label: "Paid from Accounts", value: summary.spentCost ?? 0, icon: Wallet, color: "red" }] : []),
                      ...(summary.referralPay ? [{ label: "Referral pay", value: summary.referralPay.earned, icon: Handshake, color: "green" }] : []),
                    ].filter(x => x.value > 0).map(({ label, value, icon, color }) => (
                      <div key={label} className="flex items-center gap-3 py-2">
                        <Tile icon={icon} color={color} size={28} />
                        <span className="flex-1 text-sm text-[#17151F]">{label}</span>
                        <span className="text-xs text-[#6B6680] tabular-nums">{summary.totalCost > 0 ? Math.round((value / summary.totalCost) * 100) : 0}%</span>
                        <span className="text-sm font-semibold text-[#17151F] tabular-nums w-24 text-right">{fmtFull(value)}</span>
                      </div>
                    ))}
                    {summary.totalCost <= 0 && <p className="py-2 text-sm text-[#6B6680]">No program costs.</p>}
                  </div>
                )}
                <Step label="Program profit" value={summary.netProfit} strong />
                {st && (
                  <>
                    <Step label="Other money in" hint="Not from a program: gear rent, print sale, invoices without a program" value={st.otherIncome + st.invoicesWithoutProgram} />
                    <Step label="Office expenses" hint="Rent, electricity, internet, marketing… from Accounts" value={-st.office}
                      toggle={Object.keys(st.byCategory).length ? { open: officeOpen, onClick: () => setOfficeOpen(o => !o) } : undefined} />
                    {officeOpen && (
                      <div className="px-4 py-2 bg-white/60">
                        {Object.entries(st.byCategory).sort((a, b) => b[1] - a[1]).map(([c, v]) => (
                          <div key={c} className="flex items-center gap-3 py-1.5">
                            <span className="flex-1 text-sm text-[#17151F]">{catLabel(c)}</span>
                            <span className="text-sm font-semibold text-[#17151F] tabular-nums">{fmtFull(v)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    <Step label="Salaries" hint="Monthly pay from Team → Salary" value={-st.salaries} />
                    <Step label="Real profit" value={st.realProfit} strong big />
                  </>
                )}
              </div>

              {/* Money that moved but is not profit or loss */}
              {st && (st.gear > 0 || st.ownerTook > 0 || st.ownerPut > 0) && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <span className="text-[12.5px] text-[#6B6680] self-center">Not in profit:</span>
                  {st.gear > 0 && <NoteChip icon={Camera} text={`Gear bought ${fmtFull(st.gear)}`} />}
                  {st.ownerTook > 0 && <NoteChip icon={Wallet} text={`Owner took ${fmtFull(st.ownerTook)}`} />}
                  {st.ownerPut > 0 && <NoteChip icon={PiggyBank} text={`Owner put in ${fmtFull(st.ownerPut)}`} />}
                </div>
              )}
              <p className="mt-3 text-xs text-[#6B6680]">
                Programs count in the month they happen; Accounts entries in the month of their date. Received so far: {fmt(summary.collected)}.
              </p>
            </div>
          </section>
        </div>
      )}
      </Keep>

          {/* Monthly chart */}
          <div className={cn("bg-white rounded-[20px] p-5", CARD_SHADOW)}>
            <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
              <div>
                <h2 className="font-bold text-[#17151F] text-[15px]">Month by month — {year}</h2>
                <p className="text-xs text-[#6B6680] mt-0.5">Tap a month to see only that month.</p>
              </div>
              <div className="flex gap-1 flex-wrap">
                {([["revenue", salesWord], ["profit", "Program profit"], ["realProfit", "Real profit"], ["programs", "Programs"]] as const).map(([m, l]) => (
                  <button key={m} type="button" onClick={() => setChartMetric(m)} aria-pressed={chartMetric === m}
                    className={cn("h-8 px-3.5 rounded-full text-xs font-semibold transition-all",
                      chartMetric === m ? "bg-[#16141D] text-white" : "bg-[#F5F3FA] text-[#4A4658] hover:text-[#17151F]")}>
                    {l}
                  </button>
                ))}
              </div>
            </div>

            {!monthly ? <Waiting s={byMonth} /> : <>
            <div className="flex items-end gap-1.5" style={{ height: "9rem" }}>
              {chartData.map((d, i) => {
                const h = Math.max(3, (Math.abs(d.value) / chartMax) * 100);
                const picked = month === i + 1;
                const isNeg = d.value < 0;
                const money = chartMetric !== "programs";
                return (
                  <button key={i} type="button" onClick={() => setMonth(picked ? 0 : i + 1)} aria-pressed={picked}
                    aria-label={`${MONTHS_LONG[i]}: ${money ? fmtFull(d.value) : d.value}${picked ? " (showing)" : ""}`}
                    className="flex-1 flex flex-col justify-end items-center gap-1 h-full group rounded-[8px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#7D5CEF]"
                    title={`${MONTHS_SHORT[i]}: ${money ? fmtFull(d.value) : d.value}`}>
                    <div className={cn("w-full rounded-[6px] transition-colors",
                      isNeg ? (picked ? "bg-[#C2304F]" : "bg-[#EDA6B5] group-hover:bg-[#DA6A82]")
                      : picked ? "bg-[#7D5CEF]"
                      : chartMetric === "profit" || chartMetric === "realProfit" ? "bg-[#9AD5B6] group-hover:bg-[#4FB884]"
                      : "bg-[#CFC2F8] group-hover:bg-[#B29DF8]")}
                      style={{ height: `${h}%` }} />
                    <span className={cn("text-xs", picked ? "font-bold text-[#17151F]" : "text-[#8A8599]")}>{MONTHS_SHORT[i][0]}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 pt-4 border-t border-[#F1EFF6]">
              {[
                { l: salesWord, v: monthly.reduce((t, m) => t + m.revenue - m.vat, 0), plain: true },
                { l: "Program costs", v: monthly.reduce((t, m) => t + m.costs, 0), plain: true },
                { l: "Program profit", v: monthly.reduce((t, m) => t + m.profit, 0) },
                { l: "Real profit", v: monthly.reduce((t, m) => t + (m.realProfit ?? m.profit), 0) },
              ].map(x => (
                <div key={x.l}>
                  <p className="text-xs text-[#8A8599]">{x.l} · {year}</p>
                  <p className={cn("font-bold tabular-nums", x.plain ? "text-[#17151F]" : x.v >= 0 ? "text-[#1F8A5B]" : "text-[#C2304F]")}>{fmtExact(x.v)}</p>
                </div>
              ))}
            </div>
            </>}
          </div>

      <Keep ready={!!statuses.data && !!clients.data}>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Status Breakdown */}
        <div className={cn("bg-white rounded-[20px] p-5", CARD_SHADOW)}>
          <h2 className="font-bold text-[#17151F] text-[15px] mb-4">Programs by status — {periodName}{withVat}</h2>
          {!statuses.data ? <Waiting s={statuses} /> : statusBreakdown.length === 0 ? (
            <p className="text-sm text-[#8A8599] text-center py-8">No data</p>
          ) : (
            <div className="space-y-2.5">
              {[...statusBreakdown].sort((a, b) => b.count - a.count).map(item => {
                const pct = totalStatusCount > 0 ? (item.count / totalStatusCount) * 100 : 0;
                return (
                  <div key={item.status}>
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-2">
                        <span className={cn("w-2 h-2 rounded-full", STATUS_COLOR[item.status] ?? "bg-[#8A8599]")} />
                        <span className="text-xs font-medium text-[#33303F]">{STATUS_LABEL[item.status] ?? item.status}</span>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-[#6B6680]">
                        <span className="font-semibold text-[#17151F]">{item.count}</span>
                        <span className="text-[#8A8599]">{fmtFull(item.revenue)}</span>
                      </div>
                    </div>
                    <div className="h-1.5 bg-[#F1EFF6] rounded-full overflow-hidden">
                      <div className={cn("h-full rounded-full transition-all", STATUS_COLOR[item.status] ?? "bg-[#8A8599]")}
                        style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Top Clients */}
        <div className={cn("bg-white rounded-[20px] p-5", CARD_SHADOW)}>
          <h2 className="font-bold text-[#17151F] text-[15px] mb-4">Top clients — {periodName}{withVat}</h2>
          {!clients.data ? <Waiting s={clients} /> : topClients.length === 0 ? (
            <p className="text-sm text-[#8A8599] text-center py-8">No data</p>
          ) : (
            <div className="space-y-2">
              {topClients.map((tc, i) => {
                const maxRev = topClients[0]?.revenue ?? 1;
                const pct = maxRev > 0 ? (tc.revenue / maxRev) * 100 : 0;
                return (
                  <div key={tc.client.id} className="flex items-center gap-3">
                    <span className="text-xs font-bold text-[#B5B0C4] w-4 text-right flex-shrink-0">{i + 1}</span>
                    <div className="w-7 h-7 rounded-full bg-[#EEE8FD] flex items-center justify-center text-xs font-bold text-[#5B3FD0] flex-shrink-0">
                      {tc.client.firstName[0]?.toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1">
                        <p className="text-xs font-semibold text-[#17151F] truncate">
                          {tc.client.firstName} {tc.client.lastName ?? ""}
                        </p>
                        <div className="flex items-center gap-2 flex-shrink-0 ml-2">
                          <span className="text-xs text-[#8A8599]">{tc.programs}p</span>
                          <span className="text-xs font-bold text-[#17151F]">{fmtFull(tc.revenue)}</span>
                        </div>
                      </div>
                      <div className="h-1.5 bg-[#F1EFF6] rounded-full overflow-hidden">
                        <div className="h-full bg-[#7D5CEF] rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
      </Keep>

      {/* Team Earnings */}
      <Keep ready={!!team.data}>
      {!team.data && <div className={cn("bg-white rounded-[20px] p-5", CARD_SHADOW)}><h2 className="font-bold text-[#17151F] text-[15px] mb-4">Team earnings — {periodName}</h2><Waiting s={team} /></div>}
      {teamEarnings.length > 0 && (
        <div className={cn("bg-white rounded-[20px] p-5", CARD_SHADOW)}>
          <h2 className="font-bold text-[#17151F] text-[15px] mb-4">Team earnings — {periodName}</h2>
          <div className="space-y-2.5">
            {teamEarnings.map((te, i) => {
              const maxEarned = teamEarnings[0]?.totalEarned ?? 1;
              const pct = maxEarned > 0 ? (te.totalEarned / maxEarned) * 100 : 0;
              return (
                <div key={te.memberName + i} className="flex items-center gap-3">
                  <div className="w-7 h-7 rounded-full bg-[#F1EFF6] flex items-center justify-center text-xs font-bold text-[#4A4658] flex-shrink-0">
                    {te.memberName[0]?.toUpperCase()}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between mb-1">
                      <p className="text-xs font-semibold text-[#17151F]">{te.memberName}</p>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-[#8A8599]">{te.programs} program{te.programs > 1 ? "s" : ""}</span>
                        <span className="text-xs font-bold text-[#17151F]">{fmtFull(te.totalEarned)}</span>
                        {(te.owed ?? 0) > 0 && <span className="text-xs font-semibold text-[#C2304F]">{fmtFull(te.owed ?? 0)} to pay</span>}
                        {(te.later ?? 0) > 0 && <span className="text-xs text-[#6B6680]">{fmtFull(te.later ?? 0)} later</span>}
                      </div>
                    </div>
                    <div className="h-1.5 bg-[#F1EFF6] rounded-full overflow-hidden">
                      <div className="h-full bg-[#1F5C99] rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-4 pt-3 border-t border-[#F1EFF6] grid grid-cols-3 gap-3 text-sm">
            <div><p className="text-xs text-[#6B6680]">Team bills</p><p className="font-bold text-[#17151F] tabular-nums">{fmtFull(teamEarnings.reduce((s, t) => s + t.totalEarned, 0))}</p></div>
            <div><p className="text-xs text-[#8A8599]">Paid to them</p><p className="font-bold text-[#1F8A5B] tabular-nums">{fmtFull(teamEarnings.reduce((s, t) => s + (t.paid ?? 0), 0))}</p></div>
            <div><p className="text-xs text-[#8A8599]">You still owe</p><p className="font-bold text-[#C2304F] tabular-nums">{fmtFull(teamEarnings.reduce((s, t) => s + (t.owed ?? 0), 0))}</p>
              {teamEarnings.some(t => (t.later ?? 0) > 0) && <p className="text-xs text-[#6B6680] tabular-nums">{fmtFull(teamEarnings.reduce((s, t) => s + (t.later ?? 0), 0))} later, for work to come</p>}</div>
          </div>
        </div>
      )}
      </Keep>
    </div>
  );
}

/** Keeps a part's place while its next period loads, so the page does not jump under the finger. */
function Keep({ ready, children }: { ready: boolean; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [tall, setTall] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!ready || !el) return;
    const ro = new ResizeObserver(() => setTall(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ready]);
  return <div ref={box} style={ready ? undefined : { minHeight: tall }}>{children}</div>;
}

/** A part that is not here yet, or did not come: never an empty list or a zero. */
function Waiting({ s, tall }: { s: Section<unknown>; tall?: boolean }) {
  return s.state === "error" ? (
    <div className={cn("flex flex-col items-center justify-center gap-3 text-center", tall ? "py-16" : "py-8")}>
      <p className="text-sm text-[#4A4658]">This part did not load, so its amounts are not known.</p>
      <button type="button" onClick={s.retry} className="h-10 px-5 rounded-full bg-[#F1EFF6] hover:bg-[#E8E4F2] text-[14px] font-semibold text-[#17151F] inline-flex items-center gap-2"><RotateCw className="w-4 h-4" aria-hidden />Load it again</button>
    </div>
  ) : (
    <div role="status" aria-label="Loading" className={cn("flex items-center justify-center", tall ? "py-20" : "py-12")}><Loader2 className="w-6 h-6 animate-spin text-[#7D5CEF]" aria-hidden /></div>
  );
}

/** One line of the profit sum: label, a short note, and the amount (− in red for money out). */
function Step({ label, hint, value, strong, big, plain, toggle }: {
  label: string; hint?: string; value: number; strong?: boolean; big?: boolean; /** A sum on the way, not money added. */ plain?: boolean;
  toggle?: { open: boolean; onClick: () => void };
}) {
  const out = value < 0;
  const body = (
    <>
      <span className="flex-1 min-w-0 text-left">
        <span className={cn("block text-sm", strong ? "font-bold text-[#17151F]" : "font-semibold text-[#33303F]")}>
          {label}{toggle && (toggle.open ? <ChevronUp className="inline w-4 h-4 ml-1 text-[#5B3FD0]" /> : <ChevronDown className="inline w-4 h-4 ml-1 text-[#5B3FD0]" />)}
        </span>
        {hint && <span className="block text-[12px] text-[#8A8599] mt-0.5">{hint}</span>}
      </span>
      <span className={cn("tabular-nums text-right flex-shrink-0", big ? "text-[20px] font-extrabold" : strong ? "text-[15px] font-bold" : "text-sm font-semibold",
        strong ? (value >= 0 ? "text-[#1F8A5B]" : "text-[#C2304F]") : out ? "text-[#C2304F]" : Math.abs(value) < 0.005 ? "text-[#8A8599]" : "text-[#17151F]")}>
        {Math.abs(value) < 0.005 ? "" : out ? "− " : strong || plain ? "" : "+ "}{fmtExact(Math.abs(value))}
      </span>
    </>
  );
  const cls = cn("w-full flex items-center gap-3 px-4", big ? "py-4" : "py-3");
  return toggle
    ? <button type="button" onClick={toggle.onClick} aria-expanded={toggle.open} className={cn(cls, "hover:bg-white/70 rounded-[12px]")}>{body}</button>
    : <div className={cls}>{body}</div>;
}

function NoteChip({ icon: Icon, text }: { icon: React.ElementType; text: string }) {
  return (
    <span className="h-8 px-3 rounded-full bg-[#F1EFF6] text-[12.5px] font-semibold text-[#4A4658] inline-flex items-center gap-1.5">
      <Icon className="w-3.5 h-3.5 text-[#6B6680]" aria-hidden />{text}
    </span>
  );
}

/**
 * Which period Reports shows: a year (arrows step through every year that has programs or money, next year's
 * bookings included) and the whole year or one month (Faisal 22-DEC-2026).
 */
function PeriodPicker({ years, year, month, onYear, onMonth }: {
  years: number[]; year: number; month: number; onYear: (y: number) => void; onMonth: (m: number) => void;
}) {
  const list = years.includes(year) ? years : [...years, year].sort((a, b) => b - a);
  const i = list.indexOf(year);
  const newer = i > 0 ? list[i - 1] : null;
  const older = i < list.length - 1 ? list[i + 1] : null;
  const arrow = "w-10 h-10 rounded-full inline-flex items-center justify-center text-[#4A4658] hover:bg-[#F1EFF6] disabled:opacity-30 disabled:hover:bg-transparent";
  return (
    <div className="flex items-center gap-2 w-full sm:w-auto">
      <div className={cn("h-11 pl-0.5 pr-0.5 rounded-full bg-white inline-flex items-center", CARD_SHADOW)} role="group" aria-label="Year">
        <button type="button" className={arrow} disabled={older === null} onClick={() => older !== null && onYear(older)} aria-label={older ? `Show ${older}` : "No older year"}>
          <ChevronLeft className="w-4 h-4" />
        </button>
        <label className="relative">
          <span className="sr-only">Year</span>
          <select value={year} onChange={e => onYear(Number(e.target.value))}
            className="appearance-none bg-transparent h-10 px-2 text-[15px] font-bold text-[#17151F] tabular-nums cursor-pointer text-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#7D5CEF] rounded-full">
            {list.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </label>
        <button type="button" className={arrow} disabled={newer === null} onClick={() => newer !== null && onYear(newer)} aria-label={newer ? `Show ${newer}` : "No newer year"}>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
      <label className={cn("relative h-11 flex-1 sm:flex-none sm:w-[170px] rounded-full bg-white inline-flex items-center", CARD_SHADOW)}>
        <span className="sr-only">Month</span>
        <select value={month} onChange={e => onMonth(Number(e.target.value))}
          className="appearance-none w-full h-full bg-transparent pl-4 pr-9 text-[14px] font-semibold text-[#17151F] cursor-pointer rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#7D5CEF]">
          <option value={0}>Whole year</option>
          {MONTHS_LONG.map((m, k) => <option key={m} value={k + 1}>{m}</option>)}
        </select>
        <ChevronDown className="w-4 h-4 text-[#6B6680] absolute right-3.5 pointer-events-none" aria-hidden />
      </label>
    </div>
  );
}
