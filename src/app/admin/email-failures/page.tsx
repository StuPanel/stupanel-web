"use client";

/**
 * Super admin: emails of every studio that did not arrive (Faisal 23-DEC-2026), and how near that is to the limits
 * where Resend may pause emails for all studios. Correcting an address is the studio's work: it sees the same on its
 * own page "What didn't go through".
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { API_URL as API } from "@/lib/api";
import { kindLabel, n, whoOf } from "@/lib/email-usage";
import { Btn, Msg, Page, Panel, fmtWhen, inp } from "../_components/staff-kit";

type Counts = { sent: number; bounced: number; spam: number; failed: number; blocked: number; arrived: number };
type Item = { id: string; studioId: string | null; studio: string | null; to: string; who: string; what: string; kind: string; subject: string | null; reason: string; reasonText: string; at: string; count: number; open: boolean };
type Data = {
  days: number; totals: Counts; rate: number; spamRate: number; max: { bounce: number; spam: number }; level: "good" | "watch" | "bad" | "few";
  reasons: { id: string; text: string; n: number }[]; studios: (Counts & { id: string | null; name: string; rate: number })[]; items: Item[]; more: number;
};
/** Why, in the team's words (the studio reads its own). */
const WHY: Record<string, string> = {
  address: "The address does not exist or does not take emails", full: "The inbox is full or did not answer", spam: "The person marked an email as spam",
  refused: "Their email service refused the message", limit: "Held: the studio's emails for the month are used up", error: "Could not be sent",
};
const DAYS = [{ id: 1, label: "24 hours" }, { id: 7, label: "7 days" }, { id: 30, label: "30 days" }, { id: 90, label: "90 days" }];
const LEVEL = {
  good: { title: "Emails are healthy", text: "Few emails come back and none were marked as spam.", cls: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300" },
  few: { title: "Emails are healthy", text: "Too few emails in this time for the percentage to say much.", cls: "border-slate-700 bg-slate-800 text-slate-200" },
  watch: { title: "Keep an eye on this", text: "Emails came back or were marked as spam. Ask the studios below to correct their addresses.", cls: "border-amber-500/40 bg-amber-500/10 text-amber-300" },
  bad: { title: "Over Resend's limit", text: "Resend may pause emails of every studio. Correct the addresses below first.", cls: "border-red-500/40 bg-red-500/10 text-red-300" },
};

export default function AdminEmailFailuresPage() {
  const router = useRouter();
  const [days, setDays] = useState(30);
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [studio, setStudio] = useState("");
  const [q, setQ] = useState("");

  const load = useCallback(async () => {
    setErr("");
    const r = await fetch(`${API}/admin/email-failures?days=${days}`, { headers: { Authorization: `Bearer ${sessionStorage.getItem("admin_token") ?? ""}` } }).catch(() => null);
    if (r?.status === 401) { router.replace("/admin/login"); return; }
    if (!r?.ok) { setErr(r?.status === 403 ? "You don't have access to reports." : "Couldn't load the list. Check your internet and try again."); return; }
    setD(await r.json());
  }, [days, router]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  const s = q.trim().toLowerCase();
  const items = (d?.items ?? []).filter(i => (!studio || (i.studioId ?? "none") === studio) && (!s || i.to.toLowerCase().includes(s) || (i.studio ?? "stupanel").toLowerCase().includes(s)));
  const lv = d && LEVEL[d.level];

  return (
    <Page title="Emails not delivered" sub="Emails of every studio that came back, were refused or were held. The studio sees its own in “What didn't go through”."
      right={<Btn variant="ghost" onClick={() => void load()}><RefreshCw className="w-3.5 h-3.5" />Refresh</Btn>}>
      <div className="inline-flex flex-wrap p-1 rounded-lg bg-slate-800 border border-slate-700" role="radiogroup" aria-label="Time">
        {DAYS.map(x => (
          <button key={x.id} type="button" role="radio" aria-checked={days === x.id} onClick={() => { setDays(x.id); setStudio(""); }}
            className={cn("h-8 px-3.5 rounded-md text-xs font-semibold transition-colors", days === x.id ? "bg-indigo-600 text-white" : "text-slate-300 hover:bg-slate-700")}>{x.label}</button>
        ))}
      </div>
      <Msg error={err} />
      {!d || !lv ? (!err && <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-slate-500" /></div>) : (
        <>
          <div className={cn("rounded-xl border p-5", lv.cls)}>
            <p className="text-base font-bold">{lv.title}</p>
            <p className="text-sm mt-0.5 text-slate-300">{lv.text}</p>
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Meter label="Came back" value={d.rate} max={d.max.bounce} count={d.totals.bounced} of={d.totals.sent} />
              <Meter label="Marked as spam" value={d.spamRate} max={d.max.spam} count={d.totals.spam} of={d.totals.sent} />
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[["Known to have arrived", d.totals.arrived], ["Came back", d.totals.bounced], ["Refused at once", d.totals.failed], ["Held by the plan's limit", d.totals.blocked]].map(([l, v]) => (
              <div key={l} className="bg-slate-800 border border-slate-700 rounded-xl p-4">
                <p className="text-2xl font-bold text-white tabular-nums">{n(v as number)}</p><p className="text-xs text-slate-400 mt-0.5">{l}</p>
              </div>
            ))}
          </div>

          {d.studios.length > 0 && (
            <Panel title="Studios" sub="Press one to see only its emails.">
              <div className="flex flex-wrap gap-2">
                {d.studios.map(x => {
                  const id = x.id ?? "none", on = studio === id, bad = x.bounced + x.spam + x.failed;
                  return (
                    <button key={id} type="button" aria-pressed={on} onClick={() => setStudio(on ? "" : id)}
                      className={cn("min-h-[44px] px-3.5 py-2 rounded-lg border text-left transition-colors", on ? "border-indigo-500 bg-indigo-600/20" : "border-slate-700 hover:bg-slate-700/50")}>
                      <span className="block text-sm font-semibold text-white">{x.name}</span>
                      <span className="block text-xs text-slate-400 tabular-nums">{[bad && `${n(bad)} not delivered`, x.blocked && `${n(x.blocked)} held`].filter(Boolean).join(", ")} of {n(x.sent + x.failed + x.blocked)}</span>
                    </button>
                  );
                })}
              </div>
            </Panel>
          )}

          <Panel title="Addresses" sub={d.reasons.length ? d.reasons.map(r => `${WHY[r.id] ?? r.text}: ${n(r.n)}`).join(" · ") : undefined}>
            {d.items.length > 0 && <input value={q} onChange={e => setQ(e.target.value)} placeholder="Find an address or studio" aria-label="Find an address or studio" className={cn(inp, "max-w-xs mb-3")} />}
            {!items.length ? <p className="py-8 text-center text-sm text-slate-400">{d.items.length ? "Nothing matches." : "Every email of this time went through, as far as we know."}</p> : (
              <ul className="divide-y divide-slate-700/60">
                {items.map(i => (
                  <li key={i.id} className="py-3 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-white break-all">{i.to}{i.count > 1 && <span className="ml-2 text-xs font-medium text-slate-400 whitespace-nowrap">{n(i.count)} emails</span>}</p>
                      <p className="text-xs text-slate-300 break-words">{WHY[i.reason] ?? i.reasonText}</p>
                      <p className="text-xs text-slate-500 break-words">{kindLabel(i.kind)} · {whoOf(i.who).short}</p>
                    </div>
                    <div className="sm:text-right text-xs flex-shrink-0">
                      {i.studioId ? <Link href={`/admin/studios/${i.studioId}`} className="font-semibold text-indigo-300 hover:underline">{i.studio}</Link> : <span className="text-slate-300">StuPanel</span>}
                      <p className="text-slate-500">{fmtWhen(i.at)}</p>
                      {!i.open && <p className="text-emerald-300">Studio dealt with it</p>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {d.more > 0 && <p className="text-xs text-slate-500 mt-3">And {n(d.more)} older addresses. Choose a shorter time to see them.</p>}
          </Panel>
        </>
      )}
    </Page>
  );
}

function Meter({ label, value, max, count, of }: { label: string; value: number; max: number; count: number; of: number }) {
  const w = Math.min(100, (value / max) * 100);
  return (
    <div>
      <p className="flex items-baseline justify-between gap-2 text-sm text-white"><span>{label}</span><b className="tabular-nums">{value}%</b></p>
      <div className="mt-1.5 h-2 rounded-full bg-slate-700 overflow-hidden" role="meter" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
        <div className={cn("h-full rounded-full", w >= 100 ? "bg-red-400" : w >= 75 ? "bg-amber-400" : "bg-emerald-400")} style={{ width: `${w}%` }} />
      </div>
      <p className="mt-1 text-xs text-slate-400 tabular-nums">{n(count)} of {n(of)}. Resend&apos;s limit is {max}%.</p>
    </div>
  );
}
