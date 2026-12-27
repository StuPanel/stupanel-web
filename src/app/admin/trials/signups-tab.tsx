"use client";
/**
 * Super Admin → Trials → Sign-ups to check: new studios that look like a second free trial of the same person. Their
 * studio and trial work; only the free Face Search credits wait for a yes here.
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Check, Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { API_URL as API } from "@/lib/api";
import { Btn, Msg, fmtWhen } from "../_components/staff-kit";

type Reason = { why: "returning" | "device" | "phone" | "net"; studios: { id: string; name: string; deleted: boolean }[]; more: number };
type Row = {
  id: string; studioId: string; name: string; deleted: boolean; owner: string; email: string; verified: boolean; phone: string | null; via: string; at: string;
  held: boolean; decision: "allowed" | "refused" | null; decidedAt: string | null; decidedBy: string | null; reasons: Reason[];
};
const WHY: Record<Reason["why"], string> = {
  returning: "Same inbox as a studio that was deleted", device: "Same browser as", phone: "Same phone number as", net: "Several studios from one connection that day, with",
};
const VIA: Record<string, string> = { email: "Email", google: "Google", team: "Was a team member" };
const auth = () => ({ Authorization: `Bearer ${sessionStorage.getItem("admin_token") ?? ""}` });

export function SignupsTab({ onCount }: { onCount: (n: number) => void }) {
  const [view, setView] = useState<"waiting" | "all">("waiting");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch(`${API}/admin/trials/signups?view=${view}`, { headers: auth() }).then(r => (r.ok ? r.json() : Promise.reject(r)))
      .then((d: { waiting: number; rows: Row[] }) => { setRows(d.rows); setErr(""); onCount(d.waiting); }).catch(() => setErr("Couldn't load the sign-ups."));
  }, [view, onCount]);
  useEffect(() => { const id = setTimeout(load, 0); return () => clearTimeout(id); }, [load]);

  async function decide(r: Row, yes: boolean) {
    setBusy(r.id); setErr("");
    const res = await fetch(`${API}/admin/trials/signups/${r.id}/${yes ? "allow" : "refuse"}`, { method: "POST", headers: auth() }).catch(() => null);
    if (!res?.ok) setErr((await res?.json().catch(() => null))?.message ?? "That didn't work. Please try again.");
    setBusy(null); load();
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3 flex-wrap">
        <div className="inline-flex rounded-lg bg-slate-800 p-1">
          {([["waiting", "To check"], ["all", "All new sign-ups"]] as const).map(([v, label]) => (
            <button key={v} type="button" onClick={() => { setRows(null); setView(v); }} aria-pressed={view === v}
              className={cn("h-8 px-3 rounded-md text-sm font-semibold", view === v ? "bg-slate-600 text-white" : "text-slate-300 hover:bg-slate-700")}>{label}</button>
          ))}
        </div>
      </div>
      <p className="text-sm text-slate-400">These studios work as usual. Only their free Face Search credits wait: give them when it is a real new studio.</p>
      {err && <Msg error={err} />}
      <div className="rounded-xl border border-slate-700 overflow-hidden divide-y divide-slate-700/70">
        {!rows ? <div className="py-12 text-center"><Loader2 className="w-5 h-5 animate-spin text-slate-500 inline" /></div>
          : !rows.length ? <p className="py-10 text-center text-sm text-slate-400">{view === "waiting" ? "Nothing to check." : "No new sign-ups since 27 December 2026."}</p>
          : rows.map(r => (
            <div key={r.id} className="p-4 flex flex-col lg:flex-row lg:items-center gap-3">
              <div className="flex-1 min-w-0">
                <p className="text-white font-semibold break-words"><Link href={`/admin/studios/${r.studioId}`} className="hover:underline">{r.name}</Link>{r.deleted && <span className="ml-2 text-xs font-normal text-slate-500">deleted</span>}</p>
                <p className="text-sm text-slate-400 break-words">{[r.owner, r.email, r.phone].filter(Boolean).join(" · ")}</p>
                <p className="text-xs text-slate-500 mt-0.5">{fmtWhen(r.at)} · {VIA[r.via] ?? r.via}{!r.verified && !r.deleted ? " · email not verified yet" : ""}</p>
                {r.reasons.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {r.reasons.map(x => (
                      <li key={x.why} className="text-sm text-amber-200 break-words">{WHY[x.why]}{x.why === "returning" && x.studios.length ? ":" : ""} {x.studios.map((s, i) => <span key={s.id}>{i > 0 && ", "}<Link href={`/admin/studios/${s.id}`} className="underline underline-offset-2">{s.name}</Link>{s.deleted ? " (deleted)" : ""}</span>)}{x.more > 0 && ` and ${x.more} more`}</li>
                    ))}
                  </ul>
                )}
              </div>
              {r.held && !r.decision ? (
                <div className="flex gap-2 flex-shrink-0">
                  <Btn onClick={() => decide(r, true)} disabled={!!busy}>{busy === r.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}Give free credits</Btn>
                  <Btn tone="ghost" onClick={() => decide(r, false)} disabled={!!busy}><X className="w-4 h-4" />Don&apos;t give</Btn>
                </div>
              ) : r.decision ? (
                <div className="text-sm flex-shrink-0 lg:text-right">
                  <p className={r.decision === "allowed" ? "text-emerald-300 font-semibold" : "text-red-300 font-semibold"}>{r.decision === "allowed" ? "Credits given" : "No free credits"}</p>
                  {r.decidedAt && <p className="text-xs text-slate-500">{fmtWhen(r.decidedAt)}{r.decidedBy ? ` · ${r.decidedBy}` : ""}</p>}
                  {r.decision === "refused" && <button type="button" disabled={!!busy} onClick={() => decide(r, true)} className="mt-1 min-h-8 text-xs font-semibold text-indigo-300 hover:underline">Give them after all</button>}
                </div>
              ) : null}
            </div>
          ))}
      </div>
    </div>
  );
}
