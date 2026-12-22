"use client";

/** One ticket for the StuPanel team: the conversation, the answer box, who has it, and the studio beside it. */
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BookOpen, ChevronDown, Info, Loader2, Lock, Send, Star, UserCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { can, getPlatformUser } from "@/lib/platform-api";
import { MessagePictures, PictureButton, PictureTray, usePictures } from "@/components/support/pictures";
import { ago, CATEGORIES, sendKey, span, when, type Picture } from "@/lib/support";
import { notify } from "@/components/feedback";
import { clock, deskApi, PRIORITIES, PRIORITY, sel, STATUS, visible, type Detail, type Msg, type Saved, type Status } from "./kit";

const THEN: { id: string; label: string; sub: string }[] = [
  { id: "waiting", label: "Send", sub: "The studio's turn" },
  { id: "in_progress", label: "Send, we are still on it", sub: "Stays with us, with a new answer time" },
  { id: "resolved", label: "Send and mark solved", sub: "The studio is asked for a rating" },
];

export function Ticket({ id, saved, onBack, onChanged, onOpen }: { id: string; saved: Saved[]; onBack: () => void; onChanged: () => void; onOpen: (id: string) => void }) {
  const me = getPlatformUser();
  const canReply = can(me, "support.reply");
  const [d, setD] = useState<Detail | null>(null);
  const [failed, setFailed] = useState("");
  const [here, setHere] = useState<Detail["here"]>([]);
  const [older, setOlder] = useState<Msg[]>([]), [moreOld, setMoreOld] = useState<boolean | null>(null);
  const [text, setText] = useState(""), [internal, setInternal] = useState(false), [then, setThen] = useState("waiting");
  const [usedSaved, setUsedSaved] = useState<string | null>(null);
  const [menu, setMenu] = useState<"" | "saved" | "then">(""), [side, setSide] = useState(false);
  const [sending, setSending] = useState(false), [err, setErr] = useState(""), [newer, setNewer] = useState(false);
  const key = useRef(sendKey()), version = useRef(""), typed = useRef(0), lastMsg = useRef("");
  const box = useRef<HTMLDivElement>(null);
  const upload = useCallback((form: FormData) => deskApi<Picture>(`/${id}/files`, { form }), [id]);
  const pics = usePictures(upload, setErr);

  const load = useCallback(async () => {
    try {
      const t = await deskApi<Detail>(`/${id}`);
      setD(t); setHere(t.here); setFailed("");
      const last = t.messages.at(-1)?.id ?? "";
      version.current = [last, t.status, t.priority, t.assignedToId ?? ""].join("|");
      if (last !== lastMsg.current) { lastMsg.current = last; requestAnimationFrame(() => box.current?.scrollTo({ top: box.current.scrollHeight })); }
    } catch (e) { setFailed((e as Error).message); }
  }, [id]);
  useEffect(() => {
    const first = setTimeout(load, 0);
    // Every few seconds: is somebody else answering, did anything change? The ticket itself is only read again when it did.
    const t = setInterval(async () => {
      if (!visible() || !version.current) return;
      const p = await deskApi<{ here: Detail["here"]; version: string }>(`/${id}/pulse${Date.now() - typed.current < 12_000 ? "?typing=1" : ""}`).catch(() => null);
      if (!p) return;
      setHere(p.here);
      if (p.version !== version.current) void load();
    }, 8000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [id, load]);

  async function change(path: string, body: unknown) {
    try { await deskApi(`/${id}/${path}`, { method: "PATCH", body }); } catch (e) { notify((e as Error).message, { error: true }); }
    await load(); onChanged();
  }
  async function send(anyway = false, how = then) {
    if (sending || pics.busy || (!text.trim() && !pics.ready.length)) return;
    setSending(true); setErr(""); setMenu("");
    // What the writer has read: the newest message on the screen that the studio can see.
    const seen = d?.messages.filter(m => m.kind === "message" && !m.isInternal).at(-1)?.id;
    try {
      await deskApi(`/${id}/reply`, { body: { content: text.trim(), internal, key: key.current, ...(internal ? {} : { then: how }), ...(seen ? { seen } : {}), ...(anyway ? { anyway } : {}), ...(usedSaved ? { savedId: usedSaved } : {}), ...(pics.ready.length ? { files: pics.ready } : {}) } });
      key.current = sendKey(); typed.current = 0; setText(""); setInternal(false); setThen("waiting"); setUsedSaved(null); setNewer(false); pics.clear();
      await load(); onChanged();
    } catch (e) { setErr((e as Error).message); if ((e as { newer?: boolean }).newer) { setNewer(true); await load(); } }
    setSending(false);
  }
  function useSaved(r: Saved) {
    const dom = d?.subject.match(/domain\s+([a-z0-9.-]+\.[a-z]{2,})/i)?.[1] ?? "your domain";
    const filled = r.body.replaceAll("{domain}", dom).replaceAll("{me}", me?.email ?? "our support email").replaceAll("{name}", d?.openedBy?.name.split(" ")[0] ?? "");
    setText(t => (t.trim() ? `${t.trim()}\n\n${filled}` : filled)); setInternal(false); setUsedSaved(r.id); setMenu("");
  }
  async function loadOlder() {
    const first = older[0] ?? d?.messages[0];
    if (!first) return;
    const p = await deskApi<Detail>(`/${id}?before=${encodeURIComponent(first.createdAt)}`).catch(() => null);
    if (p) { setOlder(o => [...p.messages, ...o]); setMoreOld(p.more); }
  }

  if (!d) return (
    <div className="flex-1 flex flex-col items-center justify-center gap-3 p-8 text-center">
      {failed ? <><p className="text-sm text-slate-300">{failed}</p><button type="button" onClick={onBack} className="h-10 px-4 rounded-full bg-slate-700 text-white text-sm">All tickets</button></> : <Loader2 className="w-5 h-5 animate-spin text-indigo-400" />}
    </div>
  );
  const c = clock(d.waitingOnUs === false ? null : d.dueAt);
  const typing = here.filter(h => h.typing), ids = new Set(d.messages.map(m => m.id));
  const all = [...older.filter(m => !ids.has(m.id)), ...d.messages];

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
            <select aria-label="Status" value={d.status} disabled={!canReply} onChange={e => change("status", { status: e.target.value })} className={cn(sel, "border-transparent font-semibold", STATUS[d.status]?.cls)}>
              {(Object.keys(STATUS) as Status[]).map(s => <option key={s} value={s} className="bg-slate-900 text-slate-200">{STATUS[s].label}</option>)}
            </select>
            <select aria-label="Who has it" value={d.assignedToId ?? ""} disabled={!canReply || !d.canMove} title={d.canMove ? undefined : "Only its owner or whoever runs support can move it"} onChange={e => change("assign", { assignedToId: e.target.value || null })} className={sel}>
              <option value="">Nobody has it</option>
              {d.assignedToId && !d.team.some(u => u.id === d.assignedToId) && <option value={d.assignedToId}>{d.assignedToName}</option>}
              {d.team.map(u => <option key={u.id} value={u.id}>{u.id === me?.id ? `${u.name} (me)` : u.name}{u.takes || u.id === me?.id ? "" : ", not taking new"}</option>)}
            </select>
            <select aria-label="Priority" value={d.priority} disabled={!canReply} onChange={e => change("priority", { priority: e.target.value })} className={cn(sel, "capitalize", PRIORITY[d.priority])}>{PRIORITIES.map(p => <option key={p} value={p} className="text-slate-200">{p}</option>)}</select>
            <select aria-label="About" value={d.category} disabled={!canReply} onChange={e => change("category", { category: e.target.value })} className={sel}>{CATEGORIES.map(x => <option key={x.value} value={x.value}>{x.label}</option>)}</select>
            {canReply && !d.assignedToId && me && <button type="button" onClick={() => change("assign", { assignedToId: me.id })} className="h-10 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[13px] font-semibold inline-flex items-center gap-1.5"><UserCheck className="w-4 h-4" />Take it</button>}
          </div>
          {here.length > 0 && <p role="status" className="text-[13px] text-amber-200 bg-amber-500/10 rounded-lg px-3 py-2">{typing.length ? `${typing.map(h => h.name).join(", ")} is writing an answer` : `${here.map(h => h.name).join(", ")} is also reading this`}</p>}
        </header>

        {side && <div className="2xl:hidden border-b border-slate-700 max-h-[45%] overflow-y-auto"><About d={d} onOpen={onOpen} /></div>}

        <div ref={box} className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
          {(moreOld ?? d.more) && <button type="button" onClick={loadOlder} className="mx-auto block h-9 px-4 rounded-full bg-slate-700 text-[13px] text-slate-200">Older messages</button>}
          {all.map(m => {
            if (m.kind === "event") return <p key={m.id} className="text-center text-xs text-slate-400">{m.isInternal && <Lock className="inline w-3 h-3 mr-1 -mt-0.5" aria-label="Only the team sees this" />}{m.senderType === "system" ? "" : `${m.senderName}: `}{m.content}, {when(m.createdAt)}</p>;
            const ours = m.senderType !== "studio";
            return (
              <div key={m.id} className={cn("flex", ours ? "justify-end" : "justify-start")}>
                <div className={cn("max-w-[85%] xl:max-w-[75%] rounded-2xl px-3.5 py-2.5", m.isInternal ? "bg-amber-500/15 ring-1 ring-amber-500/40" : ours ? "bg-indigo-600/35" : "bg-slate-700/70")}>
                  <p className={cn("text-xs mb-0.5", m.isInternal ? "text-amber-200" : "text-slate-300")}>{m.isInternal && <Lock className="inline w-3 h-3 mr-1 -mt-0.5" />}<b className="font-semibold">{m.senderName}</b>{m.isInternal && " (team note)"} <span className="text-slate-400">{when(m.createdAt)}</span></p>
                  {m.content && <p className="text-[15px] leading-relaxed text-white whitespace-pre-wrap break-words">{m.content}</p>}
                  <MessagePictures list={m.attachments} />
                </div>
              </div>
            );
          })}
        </div>

        {canReply && (
          <div className={cn("p-3 border-t space-y-2", internal ? "border-amber-600/50 bg-amber-500/5" : "border-slate-700")}>
            <div className="flex items-center gap-1.5">
              {([[false, "Answer"], [true, "Team note"]] as const).map(([v, l]) => (
                <button key={l} type="button" aria-pressed={internal === v} onClick={() => setInternal(v)} className={cn("h-9 px-3.5 rounded-full text-[13px] font-medium whitespace-nowrap inline-flex items-center gap-1.5", internal === v ? (v ? "bg-amber-500 text-slate-950" : "bg-white text-slate-900") : "text-slate-300 hover:bg-slate-700")}>{v && <Lock className="w-3.5 h-3.5" />}{l}</button>
              ))}
              <span className="flex-1" />
              <PictureButton pics={pics} dark />
              <div className="relative">
                <button type="button" onClick={() => setMenu(m => (m === "saved" ? "" : "saved"))} aria-expanded={menu === "saved"} aria-label="Saved replies" title="Saved replies" className="h-10 px-3 whitespace-nowrap rounded-full text-[13px] text-slate-200 hover:bg-slate-700 inline-flex items-center gap-1.5"><BookOpen className="w-4 h-4" /><span className="hidden sm:inline lg:hidden xl:inline">Saved replies</span></button>
                {menu === "saved" && <><div className="fixed inset-0 z-10" onClick={() => setMenu("")} /><SavedMenu list={saved} onPick={useSaved} /></>}
              </div>
            </div>
            <textarea value={text} rows={3} maxLength={10000} aria-label={internal ? "Team note" : "Answer"} onPaste={pics.onPaste}
              onChange={e => { setText(e.target.value); typed.current = Date.now(); }}
              placeholder={internal ? "Only the StuPanel team sees this" : "Write to the studio"}
              onKeyDown={e => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }}
              className={cn("w-full rounded-xl bg-slate-900 border p-3 text-base sm:text-[15px] text-white placeholder:text-slate-500 outline-none resize-y", internal ? "border-amber-600/60 focus:border-amber-400" : "border-slate-700 focus:border-indigo-500")} />
            <PictureTray pics={pics} />
            {err && <p role="alert" className="text-[13px] text-red-300">{err}{newer && <button type="button" onClick={() => send(true)} className="ml-2 underline font-semibold">Send anyway</button>}</p>}
            <div className="flex justify-end">
              {internal ? <button type="button" onClick={() => send()} disabled={sending || pics.busy || (!text.trim() && !pics.ready.length)} className="h-11 px-5 rounded-full bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 text-sm font-semibold inline-flex items-center gap-2">{sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}Add note</button> : (
                <div className="relative flex">
                  <button type="button" onClick={() => send()} disabled={sending || pics.busy || (!text.trim() && !pics.ready.length)} className="h-11 pl-5 pr-4 rounded-l-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-sm font-semibold inline-flex items-center gap-2">{sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}{THEN.find(t => t.id === then)!.label}</button>
                  <button type="button" onClick={() => setMenu(m => (m === "then" ? "" : "then"))} aria-expanded={menu === "then"} aria-label="What happens after sending" className="h-11 w-11 rounded-r-full bg-indigo-600 hover:bg-indigo-500 border-l border-indigo-400/40 text-white flex items-center justify-center"><ChevronDown className="w-4 h-4" /></button>
                  {menu === "then" && <><div className="fixed inset-0 z-10" onClick={() => setMenu("")} /><div className="absolute right-0 bottom-full mb-2 z-20 w-72 rounded-xl border border-slate-600 bg-slate-800 shadow-2xl p-1.5">
                    {THEN.map(t => <button key={t.id} type="button" onClick={() => { setThen(t.id); setMenu(""); }} className={cn("w-full text-left px-3 py-2.5 rounded-lg hover:bg-slate-700", then === t.id && "bg-slate-700/70")}><span className="block text-sm text-white font-medium">{t.label}</span><span className="block text-xs text-slate-400">{t.sub}</span></button>)}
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

function SavedMenu({ list, onPick }: { list: Saved[]; onPick: (r: Saved) => void }) {
  const [q, setQ] = useState("");
  const shown = list.filter(r => `${r.group} ${r.title} ${r.body}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div className="absolute right-0 bottom-full mb-2 z-20 w-[min(320px,calc(100vw-2rem))] rounded-xl border border-slate-600 bg-slate-800 shadow-2xl p-1.5">
      <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Find a reply" aria-label="Find a reply" className="w-full h-10 rounded-lg bg-slate-900 border border-slate-700 px-3 text-sm text-white placeholder:text-slate-500 mb-1" />
      <div className="max-h-72 overflow-y-auto">
        {!shown.length && <p className="text-sm text-slate-400 px-3 py-4">No saved reply here.</p>}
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
