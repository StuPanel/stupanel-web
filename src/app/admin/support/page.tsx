"use client";

/**
 * Super Admin → Support (Faisal 22-DEC-2026): a work queue, not an inbox. What StuPanel owes an answer is on top,
 * the one due soonest first; every ticket has one person; running the desk (report, team, saved replies) has its own tabs.
 */
import { SettingsLink } from "../_components/settings-link";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, Inbox, Loader2, MessageCircle, PenLine, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { can, getPlatformUser } from "@/lib/platform-api";
import { ago, CATEGORIES } from "@/lib/support";
import { notify } from "@/components/feedback";
import { clock, deskApi, PRIORITIES, PRIORITY, sel, STATUS, visible, type Counts, type Person, type Row, type Saved, type Status } from "./kit";
import { Ticket } from "./ticket";
import { ReportTab, SavedTab, TeamTab, WriteToStudio } from "./manage";

type View = "mine" | "none" | "todo" | "late" | "waiting" | "done" | "all";
/** What each view asks the API for. */
const ASK: Record<View, Record<string, string>> = { mine: { queue: "todo", assigned: "me" }, none: { queue: "todo", assigned: "none" }, todo: { queue: "todo" }, late: { queue: "late" }, waiting: { queue: "waiting" }, done: { queue: "done" }, all: {} };

export default function AdminSupportPage() {
  return <Suspense fallback={null}><Desk /></Suspense>;
}

function Desk() {
  const router = useRouter(), sp = useSearchParams();
  const me = getPlatformUser(), canReply = can(me, "support.reply"), manage = can(me, "support.manage");
  const tab = sp.get("tab") ?? "tickets", openId = sp.get("ticket");
  const view = (sp.get("view") && sp.get("view")! in ASK ? sp.get("view") : "todo") as View;
  const person = sp.get("person") ?? "";
  const go = useCallback((patch: Record<string, string | null>) => {
    const q = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) { if (v) q.set(k, v); else q.delete(k); }
    router.push(`/admin/support${q.size ? `?${q}` : ""}`, { scroll: false });
  }, [router, sp]);

  const [saved, setSaved] = useState<Saved[]>([]), [writing, setWriting] = useState(false);
  const loadSaved = useCallback(() => { deskApi<Saved[]>("/saved").then(setSaved).catch(() => {}); }, []);
  useEffect(() => { loadSaved(); }, [loadSaved]);

  const TABS = [["tickets", "Tickets"], ...(manage ? [["report", "Report"]] : []), ["saved", "Saved replies"], ["team", "Team"]];
  return (
    <div className="p-4 sm:p-6 md:p-8 pb-28 sm:pb-8">
      <div className={cn("flex flex-wrap items-center gap-3 mb-4", openId && tab === "tickets" && "hidden lg:flex")}>
        <h1 className="flex-1 text-2xl font-bold text-white">Support</h1>
        <SettingsLink href="/admin/settings/support" />
        {canReply && <button type="button" onClick={() => setWriting(true)} className="h-10 px-4 rounded-full bg-slate-700 hover:bg-slate-600 text-white text-[13px] font-semibold inline-flex items-center gap-1.5"><PenLine className="w-4 h-4" />Write to a studio</button>}
        <div role="tablist" aria-label="Support" className="w-full flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
          {TABS.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => go({ tab: k === "tickets" ? null : k, ticket: null })} className={cn("h-10 px-4 rounded-full text-sm font-medium whitespace-nowrap", tab === k ? "bg-white text-slate-900" : "bg-slate-800 text-slate-300 hover:bg-slate-700")}>{l}</button>)}
        </div>
      </div>
      {tab === "report" && manage ? <ReportTab onOpen={id => go({ tab: null, ticket: id })} />
        : tab === "saved" ? <SavedTab list={saved} canEdit={manage} reload={loadSaved} />
        : tab === "team" ? <TeamTab manage={manage} onPerson={id => go({ tab: null, person: id, view: "todo", ticket: null })} />
        : <Tickets view={view} person={person} openId={openId} saved={saved} canReply={canReply} go={go} />}
      {writing && <WriteToStudio onClose={() => setWriting(false)} onMade={id => { setWriting(false); go({ tab: null, ticket: id }); }} />}
    </div>
  );
}

function Tickets({ view, person, openId, saved, canReply, go }: { view: View; person: string; openId: string | null; saved: Saved[]; canReply: boolean; go: (p: Record<string, string | null>) => void }) {
  const [rows, setRows] = useState<Row[] | null>(null), [counts, setCounts] = useState<Counts | null>(null), [failed, setFailed] = useState("");
  const [q, setQ] = useState(""), [search, setSearch] = useState(""), [priority, setPriority] = useState(""), [category, setCategory] = useState("");
  const [page, setPage] = useState(1), [pages, setPages] = useState(1), [total, setTotal] = useState(0);
  const [picked, setPicked] = useState<Set<string>>(new Set()), [busy, setBusy] = useState(false);
  const [team, setTeam] = useState<Person[]>([]);
  const turn = useRef(0);

  useEffect(() => { const t = setTimeout(() => { setSearch(q.trim()); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);
  useEffect(() => { deskApi<Person[]>("/team").then(setTeam).catch(() => {}); }, []);
  const load = useCallback(async () => {
    const mine = ++turn.current;
    try {
      // A search looks everywhere, not only in the open queue.
      const ask = search ? {} : { ...ASK[view], ...(person ? { assigned: person } : {}) };
      const b = await deskApi<{ items: Row[]; total: number; pages: number; counts: Counts }>(`?${new URLSearchParams({ page: String(page), ...ask, ...(search && { search }), ...(priority && { priority }), ...(category && { category }) })}`);
      if (mine !== turn.current) return;
      setRows(b.items); setTotal(b.total); setPages(b.pages || 1); setCounts(b.counts); setFailed("");
    } catch (e) { if (mine === turn.current) setFailed((e as Error).message); }
  }, [view, person, page, search, priority, category]);
  useEffect(() => {
    const first = setTimeout(load, 0);
    const t = setInterval(() => { if (visible()) void load(); }, 20_000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [load]);

  function pick(v: View) { setPage(1); setPicked(new Set()); setQ(""); go({ view: v === "todo" ? null : v, person: null, ticket: null }); }
  async function bulk(action: string, value: string | null) {
    setBusy(true);
    try {
      const r = await deskApi<{ done: number; failed: number; why: string | null }>("/bulk", { body: { ids: [...picked], action, value } });
      notify(r.failed ? `${r.done} changed, ${r.failed} not: ${r.why}` : `${r.done} changed`, { error: r.failed > 0 });
      setPicked(new Set()); await load();
    } catch (e) { notify((e as Error).message, { error: true }); }
    setBusy(false);
  }

  const VIEWS: [View, string, number | undefined, boolean?][] = [["todo", "To answer", counts?.todo], ["mine", "Mine", counts?.mine], ["none", "Nobody has it", counts?.none], ["late", "Late", counts?.late, true], ["waiting", "Waiting for studio", counts?.waiting], ["done", "Solved", undefined], ["all", "All", undefined]];
  const who = person ? team.find(p => p.id === person)?.name : null;
  return (
    <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[minmax(340px,400px)_minmax(0,1fr)] lg:h-[calc(100dvh-190px)] lg:min-h-[560px]">
      <section aria-label="Tickets" className={cn("bg-slate-800 border border-slate-700 rounded-2xl overflow-hidden flex flex-col min-h-0", openId && "hidden lg:flex")}>
        <div className="p-3 border-b border-slate-700 space-y-2.5">
          <div role="tablist" aria-label="Which tickets" className="flex flex-wrap gap-1.5">
            {VIEWS.map(([k, l, n, red]) => <button key={k} type="button" role="tab" aria-selected={view === k && !person} onClick={() => pick(k)} className={cn("h-9 px-3 rounded-full text-[13px] font-medium whitespace-nowrap", view === k && !person ? "bg-indigo-600 text-white" : "bg-slate-900/60 text-slate-300 hover:bg-slate-700")}>{l}{n ? <span className={cn("ml-1.5 tabular-nums", red ? "text-red-300 font-semibold" : "opacity-75")}>{n}</span> : null}</button>)}
          </div>
          {who && <p className="flex items-center text-[13px] text-slate-200 bg-slate-900/60 rounded-lg pl-3"><span className="flex-1">Tickets of {who}</span><button type="button" onClick={() => pick("todo")} className="h-9 px-3 text-indigo-300">Show all</button></p>}
          <div className="relative"><Search className="absolute left-3 top-3 w-4 h-4 text-slate-500" /><input type="search" value={q} onChange={e => setQ(e.target.value)} aria-label="Find a ticket" placeholder="Studio, title or ticket number" className="w-full h-10 pl-9 pr-3 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white placeholder:text-slate-500 outline-none focus:border-indigo-500" /></div>
          <div className="flex gap-2">
            <select aria-label="Priority" value={priority} onChange={e => { setPriority(e.target.value); setPage(1); }} className={cn(sel, "flex-1 min-w-0 capitalize")}><option value="">Any priority</option>{PRIORITIES.map(p => <option key={p} value={p}>{p}</option>)}</select>
            <select aria-label="About" value={category} onChange={e => { setCategory(e.target.value); setPage(1); }} className={cn(sel, "flex-1 min-w-0")}><option value="">About anything</option>{CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}</select>
          </div>
        </div>
        {picked.size > 0 && (
          <div className="px-3 py-2.5 border-b border-slate-700 bg-indigo-500/10 flex flex-wrap items-center gap-2">
            <span className="text-[13px] text-white font-semibold">{picked.size} picked</span>
            <select aria-label="Give to" value="" disabled={busy} onChange={e => bulk("assign", e.target.value === "none" ? null : e.target.value)} className={cn(sel, "flex-1 min-w-[90px]")}><option value="" disabled>Give to</option>{team.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}<option value="none">Nobody</option></select>
            <select aria-label="Set status" value="" disabled={busy} onChange={e => bulk("status", e.target.value)} className={cn(sel, "flex-1 min-w-[90px]")}><option value="" disabled>Status</option>{(Object.keys(STATUS) as Status[]).map(s => <option key={s} value={s}>{STATUS[s].label}</option>)}</select>
            <button type="button" onClick={() => setPicked(new Set())} className="h-10 px-2 text-[13px] text-slate-300">Clear</button>
          </div>
        )}
        <div className="flex-1 min-h-0 overflow-y-auto">
          {failed ? <div className="p-8 text-center"><p className="text-sm text-slate-300">{failed}</p><button type="button" onClick={load} className="mt-3 h-10 px-4 rounded-full bg-slate-700 text-white text-sm">Try again</button></div>
            : !rows ? <div className="py-16 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-indigo-400" /></div>
            : rows.length === 0 ? <div className="py-16 px-6 text-center"><Inbox className="w-7 h-7 text-slate-500 mx-auto mb-2" /><p className="text-sm text-slate-300">{search ? `Nothing matches "${search}"` : ["todo", "mine", "none", "late"].includes(view) ? "All answered. Nothing waits here." : "No tickets here"}</p></div>
            : <ul className="divide-y divide-slate-700/60">{rows.map(t => {
                const c = t.waitingOnUs ? clock(t.dueAt) : null, last = t.messages[0];
                return (
                  <li key={t.id} className={cn("flex items-start", openId === t.id ? "bg-indigo-500/15" : "hover:bg-slate-700/30")}>
                    {canReply && <label className="pl-3 pr-1 pt-3.5 pb-3 flex cursor-pointer"><input type="checkbox" aria-label={`Pick ${t.subject}`} checked={picked.has(t.id)} onChange={e => setPicked(s => { const n = new Set(s); if (e.target.checked) n.add(t.id); else n.delete(t.id); return n; })} className="w-[18px] h-[18px] accent-indigo-500" /></label>}
                    <button type="button" onClick={() => go({ ticket: t.id })} className="flex-1 min-w-0 text-left pl-2 pr-4 py-3">
                      <span className="flex items-baseline gap-2"><span className="flex-1 min-w-0 truncate text-sm font-semibold text-white">{t.subject}</span><span className={cn("text-xs flex-shrink-0", c ? (c.late ? "text-red-300 font-semibold" : c.soon ? "text-amber-300 font-semibold" : "text-slate-300") : "text-slate-400")}>{c ? c.text : ago(t.lastMessageAt)}</span></span>
                      <span className="block text-[13px] text-slate-300 truncate mt-0.5">{t.companyName}</span>
                      {last && <span className="block text-[13px] text-slate-400 truncate">{last.senderType === "studio" ? "" : "Us: "}{last.content || "Picture"}</span>}
                      <span className="flex items-center gap-2 mt-1.5 text-xs text-slate-400"><span className={cn("px-2 h-[22px] inline-flex items-center rounded-full whitespace-nowrap", STATUS[t.status]?.cls)}>{STATUS[t.status]?.label ?? t.status}</span>{["high", "urgent"].includes(t.priority) && <span className={cn("capitalize", PRIORITY[t.priority])}>{t.priority}</span>}<span className="truncate">{t.assignedToName ?? "Nobody has it"}</span></span>
                    </button>
                  </li>
                );
              })}</ul>}
        </div>
        {pages > 1 && <div className="flex items-center justify-between px-3 py-2 border-t border-slate-700 text-[13px] text-slate-300"><button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Page before" className="w-10 h-10 rounded-full hover:bg-slate-700 disabled:opacity-30 flex items-center justify-center"><ChevronLeft className="w-4 h-4" /></button><span className="tabular-nums">{page} of {pages} ({total.toLocaleString("en-IN")} tickets)</span><button type="button" disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Page after" className="w-10 h-10 rounded-full hover:bg-slate-700 disabled:opacity-30 flex items-center justify-center"><ChevronRight className="w-4 h-4" /></button></div>}
      </section>

      <section aria-label="Ticket" className={cn("bg-slate-800 border border-slate-700 rounded-2xl flex flex-col min-h-0 overflow-hidden", openId ? "h-[calc(100dvh-150px)] lg:h-auto" : "hidden lg:flex")}>
        {openId ? <Ticket key={openId} id={openId} saved={saved} onBack={() => go({ ticket: null })} onChanged={load} onOpen={id => go({ ticket: id })} />
          : <div className="flex-1 flex flex-col items-center justify-center text-center p-8"><MessageCircle className="w-8 h-8 text-slate-500 mb-2" /><p className="text-sm text-slate-300">Pick a ticket to read it</p></div>}
      </section>
    </div>
  );
}
