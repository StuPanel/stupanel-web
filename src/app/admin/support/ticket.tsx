"use client";

/** One ticket for the StuPanel team: the conversation, the answer box, who has it, and the studio beside it. */
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowLeft, BookOpen, ChevronDown, Info, Loader2, Lock, Send, Star, UserCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { can, getPlatformUser } from "@/lib/platform-api";
import { MessagePictures, PictureButton, PictureTray, pastePictures } from "@/components/support/pictures";
import { Outbox } from "@/components/support/outbox";
import { ago, CATEGORIES, span, when } from "@/lib/support";
import { useSupportDraft } from "@/lib/support-draft";
import { useTalk } from "@/lib/support-talk";
import { askFor, isRec, type Read } from "@/lib/use-section";
import { went, whyNot } from "@/lib/confirmed";
import { AdminNotFresh, AdminNotLoaded } from "../_components/states";
import { notify } from "@/components/feedback";
import { clock, DESK, PRIORITIES, PRIORITY, readDetail, sel, sendDesk, STATUS, visible, type Detail, type Msg, type Saved, type SavedList, type Status } from "./kit";

type Here = Detail["here"];
const readPulse: Read<{ here: Here; version: string }> = v => (isRec(v) && Array.isArray(v.here) && typeof v.version === "string" ? v as unknown as { here: Here; version: string } : null);

const THEN: { id: string; label: string; sub: string }[] = [
  { id: "waiting", label: "Send", sub: "The studio's turn" },
  { id: "in_progress", label: "Send, we are still on it", sub: "Stays with us, with a new answer time" },
  { id: "resolved", label: "Send and mark solved", sub: "The studio is asked for a rating" },
];

export function Ticket({ id, saved, onBack, onChanged, onOpen }: { id: string; saved: SavedList; onBack: () => void; onChanged: () => void; onOpen: (id: string) => void }) {
  const me = getPlatformUser();
  const canReply = can(me, "support.reply");
  const talk = useTalk<Msg, Detail>({ url: `${DESK}/${id}`, read: readDetail, older: m => `${DESK}/${id}?before=${m}` });
  const { d, list, box, load, soon, toEnd } = talk;
  const [pulse, setPulse] = useState<{ from: Detail | null; here: Here; misses: number }>({ from: null, here: [], misses: 0 });
  if (d && pulse.from !== d) setPulse({ from: d, here: d.here, misses: 0 });
  const here = pulse.here;
  const [menu, setMenu] = useState<"" | "saved" | "then">(""), [side, setSide] = useState(false), [err, setErr] = useState("");
  /** A choice at the top that is on its way. */
  const [going, setGoing] = useState<Record<string, string>>({}), moving = Object.keys(going).length > 0;
  const typed = useRef(0), version = useRef("");
  useEffect(() => { version.current = d ? [d.messages.at(-1)?.id ?? "", d.status, d.priority, d.assignedToId ?? ""].join("|") : ""; }, [d]);

  const draft = useSupportDraft({
    name: id, desk: true, upload: `/admin/support/${id}/files`,
    post: o => sendDesk("POST", `/${id}/reply`, { content: o.text, key: o.key, ...o.extra, ...(o.files.length ? { files: o.files } : {}) }),
    // "Somebody wrote meanwhile": what they wrote has to be on the screen too.
    onHere: async () => { await load(); onChanged(); },
  });
  const { settle } = draft, text = draft.text, internal = draft.extra.internal === true, then = typeof draft.extra.then === "string" ? draft.extra.then : "waiting";
  useEffect(() => { if (list) settle(list.flatMap(m => (m.key ? [m.key] : []))); }, [list, settle]);
  const newer = draft.out.some(o => o.newer);
  useEffect(() => { if (newer) void load(); }, [newer, load]);

  useEffect(() => {
    let live = true;
    // Every few seconds: is somebody else answering, did anything change? The ticket itself is only read again when it did.
    const t = setInterval(async () => {
      if (!visible() || !version.current) return;
      const { data } = await askFor(`${DESK}/${id}/pulse${Date.now() - typed.current < 12_000 ? "?typing=1" : ""}`, readPulse, new AbortController());
      if (!live) return;
      setPulse(p => (data ? { ...p, here: data.here, misses: 0 } : { ...p, misses: p.misses + 1 }));
      if (data && data.version !== version.current) soon();
    }, 8000);
    return () => { live = false; clearInterval(t); };
  }, [id, soon]);

  // Something changed at the end (sending, not known, not sent): whoever reads there sees it.
  const ending = draft.out.map(o => o.key + o.state).join() + talk.failed, { atEnd } = talk;
  useEffect(() => { if (atEnd) toEnd(); }, [ending]); // eslint-disable-line react-hooks/exhaustive-deps

  async function change(path: "status" | "assign" | "priority" | "category", value: string) {
    if (going[path] !== undefined) return;
    setGoing(g => ({ ...g, [path]: value }));
    const r = await sendDesk("PATCH", `/${id}/${path}`, path === "assign" ? { assignedToId: value || null } : { [path]: value }), now = await load();
    setGoing(g => Object.fromEntries(Object.entries(g).filter(([k]) => k !== path)));
    const is = now && (path === "assign" ? now.assignedToId ?? "" : now[path]);
    if (!went(r) && is !== value) notify(whyNot(r, now ? "No answer came, and it is not changed. Choose it again." : "No answer came, so it may or may not be changed. Load the ticket again to see."), { error: true });
    onChanged();
  }
  function send(how = then) {
    if (draft.sending) return;
    setMenu("");
    // What the writer has read: the newest message on the screen that the studio can see.
    const seen = list?.filter(m => m.kind === "message" && !m.isInternal).at(-1)?.id, savedId = draft.extra.savedId;
    const why = draft.send({ internal, ...(internal ? {} : { then: how }), ...(seen ? { seen } : {}), ...(savedId ? { savedId } : {}) });
    setErr(why);
    if (!why) { typed.current = 0; toEnd(); }
  }
  function useSaved(r: Saved) {
    const dom = d?.subject.match(/domain\s+([a-z0-9.-]+\.[a-z]{2,})/i)?.[1] ?? "your domain";
    const filled = r.body.replaceAll("{domain}", dom).replaceAll("{me}", me?.email ?? "our support email").replaceAll("{name}", d?.openedBy?.name.split(" ")[0] ?? "");
    draft.setText(t => (t.trim() ? `${t.trim()}\n\n${filled}` : filled)); draft.setExtra({ internal: undefined, savedId: r.id }); setMenu("");
  }

  if (!d || !list) return (
    <div className="flex-1 flex flex-col items-center justify-center gap-1 p-8 text-center">
      {talk.failed && !talk.busy ? <>
        {talk.status === 404 ? <p className="text-sm text-slate-300 mb-3">This ticket is not here any more.</p> : <AdminNotLoaded plain className="py-4" what="This ticket did not load." onRetry={talk.retry} />}
        <button type="button" onClick={onBack} className="h-10 px-4 rounded-full bg-slate-700 text-white text-sm">All tickets</button>
      </> : <Loader2 className="w-5 h-5 animate-spin text-indigo-400" aria-label="Loading" />}
    </div>
  );
  const c = clock(d.waitingOnUs === false ? null : d.dueAt);
  const typing = here.filter(h => h.typing), stale = (talk.failed && !talk.busy) || pulse.misses > 1, cant = draft.sending || draft.pics.busy || (!text.trim() && !draft.pics.items.length);

  return (
    <div className="flex-1 min-h-0 flex">
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="px-4 py-3 border-b border-slate-700 space-y-2.5">
          <div className="flex items-start gap-2.5">
            <button type="button" onClick={onBack} aria-label="All tickets" className="lg:hidden w-10 h-10 rounded-full bg-slate-700 text-slate-200 flex items-center justify-center flex-shrink-0"><ArrowLeft className="w-[18px] h-[18px]" /></button>
            <div className="flex-1 min-w-0">
              <h2 className="text-base font-semibold text-white break-words">{d.subject}</h2>
              <p className="text-xs text-slate-400 mt-0.5">{d.company?.name ?? "Deleted studio"}, {d.ticketNumber}, {when(d.createdAt)}{c && <span className={cn("ml-1.5 font-semibold whitespace-nowrap", c.late ? "text-red-300" : c.soon ? "text-amber-300" : "text-slate-300")}>{c.text}</span>}</p>
            </div>
            <button type="button" onClick={() => setSide(s => !s)} aria-expanded={side} aria-label="About the studio" className={cn("2xl:hidden w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0", side ? "bg-indigo-600 text-white" : "bg-slate-700 text-slate-200")}><Info className="w-[18px] h-[18px]" /></button>
          </div>
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 [&>select]:min-w-0">
            <select aria-label="Status" value={going.status ?? d.status} disabled={!canReply || moving} onChange={e => change("status", e.target.value)} className={cn(sel, "border-transparent font-semibold", STATUS[d.status]?.cls)}>
              {(Object.keys(STATUS) as Status[]).map(s => <option key={s} value={s} className="bg-slate-900 text-slate-200">{STATUS[s].label}</option>)}
            </select>
            <select aria-label="Who has it" value={going.assign ?? d.assignedToId ?? ""} disabled={!canReply || !d.canMove || moving} title={d.canMove ? undefined : "Only its owner or whoever runs support can move it"} onChange={e => change("assign", e.target.value)} className={sel}>
              <option value="">Nobody has it</option>
              {d.assignedToId && !d.team.some(u => u.id === d.assignedToId) && <option value={d.assignedToId}>{d.assignedToName}</option>}
              {d.team.map(u => <option key={u.id} value={u.id}>{u.id === me?.id ? `${u.name} (me)` : u.name}{u.takes || u.id === me?.id ? "" : ", not taking new"}</option>)}
            </select>
            <select aria-label="Priority" value={going.priority ?? d.priority} disabled={!canReply || moving} onChange={e => change("priority", e.target.value)} className={cn(sel, "capitalize", PRIORITY[d.priority])}>{PRIORITIES.map(p => <option key={p} value={p} className="text-slate-200">{p}</option>)}</select>
            <select aria-label="About" value={going.category ?? d.category} disabled={!canReply || moving} onChange={e => change("category", e.target.value)} className={sel}>{CATEGORIES.map(x => <option key={x.value} value={x.value}>{x.label}</option>)}</select>
            {canReply && !d.assignedToId && me && <button type="button" disabled={moving} onClick={() => change("assign", me.id)} className="disabled:opacity-60 h-10 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[13px] font-semibold inline-flex items-center gap-1.5"><UserCheck className="w-4 h-4" />Take it</button>}
          </div>
          {here.length > 0 && <p role="status" className="text-[13px] text-amber-200 bg-amber-500/10 rounded-lg px-3 py-2">{typing.length ? `${typing.map(h => h.name).join(", ")} is writing an answer` : `${here.map(h => h.name).join(", ")} is also reading this`}</p>}
        </header>

        {side && <div className="2xl:hidden border-b border-slate-700 max-h-[45%] overflow-y-auto"><About d={d} onOpen={onOpen} /></div>}

        {stale && <AdminNotFresh className="mx-3 mt-3" what="The ticket could not be read again just now. What you see is from before." onRetry={talk.retry} busy={talk.busy} />}
        <div className="relative flex-1 min-h-0">
        <div ref={box} onScroll={talk.look} style={{ overflowAnchor: "none" }} className="h-full overflow-y-auto p-4 space-y-3">
          {talk.older !== "no" && <div className="text-center">{talk.older === "error" && <p role="alert" className="text-[13px] text-amber-200 mb-1.5">The older messages did not load.</p>}<button type="button" onClick={talk.showOlder} disabled={talk.older === "loading"} className="h-9 px-4 rounded-full bg-slate-700 text-[13px] text-slate-200 inline-flex items-center gap-2">{talk.older === "loading" && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden />}{talk.older === "error" ? "Try again" : "Older messages"}</button></div>}
          {list.map(m => {
            if (m.kind === "event") return <p key={m.id} className="text-center text-xs text-slate-400">{m.isInternal && <Lock className="inline w-3 h-3 mr-1 -mt-0.5" aria-label="Only the team sees this" />}{m.senderType === "system" ? "" : `${m.senderName}: `}{m.content}, {when(m.createdAt)}</p>;
            const ours = m.senderType !== "studio";
            return (
              <div key={m.id} className={cn("flex", ours ? "justify-end" : "justify-start")}>
                <div className={cn("max-w-[85%] xl:max-w-[75%] rounded-2xl px-3.5 py-2.5 text-slate-200", m.isInternal ? "bg-amber-500/15 ring-1 ring-amber-500/40" : ours ? "bg-indigo-600/35" : "bg-slate-700/70")}>
                  <p className={cn("text-xs mb-0.5", m.isInternal ? "text-amber-200" : "text-slate-300")}>{m.isInternal && <Lock className="inline w-3 h-3 mr-1 -mt-0.5" />}<b className="font-semibold">{m.senderName}</b>{m.isInternal && " (team note)"} <span className="text-slate-400">{when(m.createdAt)}</span></p>
                  {m.content && <p className="text-[15px] leading-relaxed text-white whitespace-pre-wrap break-words">{m.content}</p>}
                  <MessagePictures list={m.attachments} />
                </div>
              </div>
            );
          })}
          <Outbox draft={draft} dark note={o => (o.extra.internal ? "Team note" : "")} />
        </div>
        {talk.below && <button type="button" onClick={toEnd} className="absolute bottom-3 left-1/2 -translate-x-1/2 h-10 px-4 rounded-full bg-indigo-600 text-white text-[13px] font-semibold shadow-lg inline-flex items-center gap-1.5"><ArrowDown className="w-4 h-4" aria-hidden />New message</button>}
        </div>

        {canReply && (
          <div className={cn("p-3 border-t space-y-2", internal ? "border-amber-600/50 bg-amber-500/5" : "border-slate-700")}>
            <div className="flex items-center gap-1.5">
              {([[false, "Answer"], [true, "Team note"]] as const).map(([v, l]) => (
                <button key={l} type="button" aria-pressed={internal === v} onClick={() => draft.setExtra({ internal: v || undefined })} className={cn("h-9 px-3.5 rounded-full text-[13px] font-medium whitespace-nowrap inline-flex items-center gap-1.5", internal === v ? (v ? "bg-amber-500 text-slate-950" : "bg-white text-slate-900") : "text-slate-300 hover:bg-slate-700")}>{v && <Lock className="w-3.5 h-3.5" />}{l}</button>
              ))}
              <span className="flex-1" />
              <PictureButton pics={draft.pics} onError={setErr} dark />
              <div className="relative">
                <button type="button" onClick={() => setMenu(m => (m === "saved" ? "" : "saved"))} aria-expanded={menu === "saved"} aria-label="Saved replies" title="Saved replies" className="h-10 px-3 whitespace-nowrap rounded-full text-[13px] text-slate-200 hover:bg-slate-700 inline-flex items-center gap-1.5"><BookOpen className="w-4 h-4" /><span className="hidden sm:inline lg:hidden xl:inline">Saved replies</span></button>
                {menu === "saved" && <><div className="fixed inset-0 z-10" onClick={() => setMenu("")} /><SavedMenu saved={saved} onPick={useSaved} /></>}
              </div>
            </div>
            <textarea value={text} rows={3} maxLength={10000} aria-label={internal ? "Team note" : "Answer"} onPaste={pastePictures(draft.pics, setErr)}
              onChange={e => { draft.setText(e.target.value); typed.current = Date.now(); if (err) setErr(""); }}
              placeholder={internal ? "Only the StuPanel team sees this" : "Write to the studio"}
              onKeyDown={e => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}
              className={cn("w-full rounded-xl bg-slate-900 border p-3 text-base sm:text-[15px] text-white placeholder:text-slate-500 outline-none resize-y", internal ? "border-amber-600/60 focus:border-amber-400" : "border-slate-700 focus:border-indigo-500")} />
            <PictureTray pics={draft.pics} dark />
            {err && <p role="alert" className="text-[13px] text-red-300">{err}</p>}
            <div className="flex justify-end">
              {internal ? <button type="button" onClick={() => send()} disabled={cant} className="h-11 px-5 rounded-full bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 text-sm font-semibold inline-flex items-center gap-2">{draft.sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}Add note</button> : (
                <div className="relative flex">
                  <button type="button" onClick={() => send()} disabled={cant} className="h-11 pl-5 pr-4 rounded-l-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-sm font-semibold inline-flex items-center gap-2">{draft.sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}{THEN.find(t => t.id === then)!.label}</button>
                  <button type="button" onClick={() => setMenu(m => (m === "then" ? "" : "then"))} aria-expanded={menu === "then"} aria-label="What happens after sending" className="h-11 w-11 rounded-r-full bg-indigo-600 hover:bg-indigo-500 border-l border-indigo-400/40 text-white flex items-center justify-center"><ChevronDown className="w-4 h-4" /></button>
                  {menu === "then" && <><div className="fixed inset-0 z-10" onClick={() => setMenu("")} /><div className="absolute right-0 bottom-full mb-2 z-20 w-72 rounded-xl border border-slate-600 bg-slate-800 shadow-2xl p-1.5">
                    {THEN.map(t => <button key={t.id} type="button" onClick={() => { draft.setExtra({ then: t.id === "waiting" ? undefined : t.id }); setMenu(""); }} className={cn("w-full text-left px-3 py-2.5 rounded-lg hover:bg-slate-700", then === t.id && "bg-slate-700/70")}><span className="block text-sm text-white font-medium">{t.label}</span><span className="block text-xs text-slate-400">{t.sub}</span></button>)}
                  </div></>}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      <aside className="hidden 2xl:block w-[300px] border-l border-slate-700 overflow-y-auto"><About d={d} onOpen={onOpen} /></aside>
    </div>
  );
}

function SavedMenu({ saved, onPick }: { saved: SavedList; onPick: (r: Saved) => void }) {
  const [q, setQ] = useState("");
  const shown = (saved.data ?? []).filter(r => `${r.group} ${r.title} ${r.body}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div className="absolute right-0 bottom-full mb-2 z-20 w-[min(320px,calc(100vw-2rem))] rounded-xl border border-slate-600 bg-slate-800 shadow-2xl p-1.5">
      <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Find a reply" aria-label="Find a reply" className="w-full h-10 rounded-lg bg-slate-900 border border-slate-700 px-3 text-sm text-white placeholder:text-slate-500 mb-1" />
      <div className="max-h-72 overflow-y-auto">
        {saved.failed && !saved.busy && <div role="alert" className="px-3 py-3 text-[13px] text-amber-200">{saved.data ? "These are from before: they could not be read again." : "The saved replies did not load."} <button type="button" onClick={saved.retry} className="font-semibold underline underline-offset-2">Load them again</button></div>}
        {!saved.data && saved.busy && <p role="status" className="text-sm text-slate-400 px-3 py-4">Loading…</p>}
        {saved.data && !shown.length && <p className="text-sm text-slate-400 px-3 py-4">No saved reply here.</p>}
        {[...new Set(shown.map(r => r.group))].map(g => (
          <div key={g}>
            <p className="px-3 pt-2 pb-1 text-xs font-semibold text-slate-400">{g}</p>
            {shown.filter(r => r.group === g).map(r => <button key={r.id} type="button" onClick={() => onPick(r)} className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-700"><span className="block text-sm text-slate-100">{r.title}</span><span className="block text-xs text-slate-400 truncate">{r.body}</span></button>)}
          </div>
        ))}
      </div>
    </div>
  );
}

function About({ d, onOpen }: { d: Detail; onOpen: (id: string) => void }) {
  const line = (k: string, v: React.ReactNode) => <div className="flex justify-between gap-3 text-[13px]"><dt className="text-slate-400 flex-shrink-0">{k}</dt><dd className="text-slate-200 text-right min-w-0 break-words">{v}</dd></div>;
  const first = d.firstResponseAt ? (new Date(d.firstResponseAt).getTime() - new Date(d.createdAt).getTime()) / 60000 : null;
  const owner = d.owner ? `${d.owner.firstName} ${d.owner.lastName ?? ""}`.trim() : null;
  const link = "text-[13px] font-medium text-indigo-300 hover:text-indigo-200";
  return (
    <div className="p-4 space-y-5">
      {d.company && (
        <section>
          <h3 className="text-sm font-semibold text-white mb-2">{d.company.name}</h3>
          <dl className="space-y-1.5">
            {line("Plan", `${d.company.plan?.name ?? "No plan"}, ${d.company.access?.state ?? ""}`)}
            {line("Joined", ago(d.company.createdAt))}
            {owner && line("Owner", owner)}
            {d.owner && line("Email", d.owner.email)}
            {d.owner?.phone && line("Phone", d.owner.phone)}
            {d.openedBy && d.openedBy.name !== owner && line("Asked by", `${d.openedBy.name} (${d.openedBy.role})`)}
          </dl>
          <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3">
            <Link href={`/admin/studios/${d.company.id}`} className={link}>Studio details</Link>
            {d.category === "website" && <Link href={`/admin/websites?company=${d.company.id}`} className={link}>Domain status</Link>}
          </div>
        </section>
      )}
      <section>
        <h3 className="text-sm font-semibold text-white mb-2">This ticket</h3>
        <dl className="space-y-1.5">
          {line("First answer", first === null ? "Not yet" : first <= 0 ? "We wrote first" : `in ${span(first)}`)}
          {d.reopenedCount > 0 && line("Opened again", `${d.reopenedCount} time${d.reopenedCount > 1 ? "s" : ""}`)}
          {d.resolvedByName && line("Solved by", d.resolvedByName)}
          {d.context?.device && line("Sent from", d.context.device)}
          {d.rating && line("Rating", <span className="inline-flex items-center gap-1">{d.rating}<Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" /></span>)}
        </dl>
        {d.ratingNote && <p className="mt-2 text-[13px] text-slate-200 bg-slate-900/60 rounded-lg p-2.5 break-words">{d.ratingNote}</p>}
      </section>
      {d.others.length > 0 && (
        <section>
          <h3 className="text-sm font-semibold text-white mb-1">More from this studio</h3>
          <ul>{d.others.map(o => <li key={o.id}><button type="button" onClick={() => onOpen(o.id)} className="w-full text-left py-2 group"><span className="block text-[13px] text-slate-200 group-hover:text-white truncate">{o.subject}</span><span className="block text-xs text-slate-400">{STATUS[o.status]?.label}, {ago(o.lastMessageAt)}</span></button></li>)}</ul>
        </section>
      )}
    </div>
  );
}
