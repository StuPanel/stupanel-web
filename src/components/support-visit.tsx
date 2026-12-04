"use client";

/**
 * A support visit: StuPanel support inside a studio ("Log in as studio" in the admin panel).
 * - The owner and managers see a bar while support is in: who, why, what they may do, and every change as it happens.
 *   The owner can end the visit; the support sign-in stops at once.
 * - Support sees its own bar: what the visit allows, that the owner sees everything, and Finish.
 * - After the visit, the owner keeps a short note of what was changed until they dismiss it.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, LifeBuoy, ShieldAlert, X } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { askConfirm, notify } from "@/components/feedback";

type Action = { at: string; verb: string; what: string };
type Visit = { id: string; by: string; reason: string | null; mode: "edit" | "view"; startedAt: string; lastSeenAt: string; endedAt: string | null; endedBy: string | null; until: string; busy: boolean; actions: Action[] };
type Ask = { id: string; by: string; reason: string | null; mode: "edit" | "view"; askedAt: string; until: string };
type State = { active: Visit | null; last: Visit | null; request?: Ask | null; asksFirst?: boolean; mine: boolean; canEnd?: boolean; isOwner?: boolean };

const SEEN_KEY = "sp_support_seen";
const time = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true });
const changes = (n: number) => `${n} change${n === 1 ? "" : "s"}`;

function leave() {
  try { localStorage.removeItem("access_token"); localStorage.removeItem("user_role"); } catch { /* private window */ }
  document.cookie = "access_token=; path=/; max-age=0; SameSite=Lax";
  window.close();
  setTimeout(() => { window.location.href = "https://admin.stupanel.com/admin/studios"; }, 300);
}

function ChangeList({ list, dark }: { list: Action[]; dark?: boolean }) {
  if (!list.length) return <p className={cn("text-[12.5px] py-1", dark ? "text-white/70" : "text-[#6B6680]")}>Nothing has been changed.</p>;
  return (
    <ul className="max-h-56 overflow-y-auto py-1 space-y-1" aria-live="polite">
      {[...list].reverse().map((a, i) => (
        <li key={`${a.at}-${i}`} className="flex items-baseline gap-3 text-[13px]">
          <span className={cn("tabular-nums text-[12px] w-[68px] flex-shrink-0", dark ? "text-white/60" : "text-[#6B6680]")}>{time(a.at)}</span>
          <span className={dark ? "text-white" : "text-[#17151F]"}><b className="font-semibold">{a.verb}</b> {a.what}</span>
        </li>
      ))}
    </ul>
  );
}

export function SupportVisit({ impersonating }: { impersonating: boolean }) {
  const [s, setS] = useState<State | null>(null);
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState<string | null>(() => { try { return typeof window === "undefined" ? null : localStorage.getItem(SEEN_KEY); } catch { return null; } });
  const [busy, setBusy] = useState(false);
  const live = useRef(false);

  const load = useCallback(async () => {
    const r = await apiFetch(`${API}/support-session`).catch(() => null);
    if (r?.ok) { const d: State = await r.json(); live.current = !!d.active || !!d.request; setS(d); }
  }, []);

  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    let stop = false;
    // While support is in: every 6 seconds, so changes show as they happen. Otherwise a slow look once a minute.
    const tick = async () => { if (stop) return; if (document.visibilityState === "visible") await load(); t = setTimeout(tick, live.current ? 6000 : 30000); };
    void tick();
    const onShow = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", onShow);
    return () => { stop = true; clearTimeout(t); document.removeEventListener("visibilitychange", onShow); };
  }, [load]);

  async function end(mine: boolean) {
    if (!mine && !(await askConfirm({ title: "End the support visit?", message: "StuPanel support is signed out of your studio at once. What they already changed stays.", confirmLabel: "End visit" }))) return;
    setBusy(true);
    const r = await apiFetch(`${API}/support-session/end`, { method: "POST" }).catch(() => null);
    setBusy(false);
    if (mine) { leave(); return; }
    if (!r?.ok) { notify("Couldn't end it — try again", { error: true }); return; }
    notify("Support visit ended");
    void load();
  }

  // Support itself
  if (impersonating) {
    const v = s?.active;
    return (
      <div className="lg:mt-3 lg:rounded-xl bg-[#C2304F] text-white px-4 py-2" role="status">
        <div className="flex items-center gap-2.5 flex-wrap">
          <ShieldAlert className="w-4 h-4 flex-shrink-0" />
          <span className="text-[12.5px] font-semibold flex-1 min-w-[200px]">
            You are in this studio as StuPanel support — {v?.mode === "view" ? "only looking, nothing can be changed" : "you can change things"}. The owner sees this visit and every change.
          </span>
          {v && <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} className="h-7 px-2.5 rounded-full bg-white/15 text-[12px] font-bold inline-flex items-center gap-1">{changes(v.actions.length)}<ChevronDown className={cn("w-3.5 h-3.5 transition-transform", open && "rotate-180")} /></button>}
          <button type="button" disabled={busy} onClick={() => end(true)} className="h-7 px-3 rounded-full bg-white text-[#C2304F] text-[12px] font-bold disabled:opacity-60">Finish</button>
        </div>
        {open && v && <div className="mt-1.5 pt-1.5 border-t border-white/20"><ChangeList list={v.actions} dark /></div>}
      </div>
    );
  }

  if (!s) return null;

  // Support asks to come in (the studio chose to be asked first)
  if (s.request && !s.active) {
    const q = s.request;
    const answer = async (allow: boolean) => {
      setBusy(true);
      const r = await apiFetch(`${API}/support-session/answer`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ allow }) }).catch(() => null);
      setBusy(false);
      if (!r?.ok) { notify("Couldn't save your answer — try again", { error: true }); return; }
      notify(allow ? "Allowed — support can open your studio now" : "Not allowed");
      void load();
    };
    return (
      <div className="lg:mt-3 rounded-none lg:rounded-[18px] bg-[#17151F] text-white px-4 py-3 shadow-[0_14px_30px_-18px_rgba(23,21,31,.8)]" role="alert">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center flex-shrink-0"><LifeBuoy className="w-[18px] h-[18px]" /></span>
          <div className="flex-1 min-w-[220px]">
            <p className="text-[14px] font-bold leading-tight">StuPanel support asks to open your studio</p>
            <p className="text-[12.5px] text-white/70 leading-snug">
              {q.by}{q.reason ? ` — ${q.reason}` : ""} · {q.mode === "view" ? "will only look" : "will be able to change things"} · you see everything they do, and can end it any time
            </p>
          </div>
          {s.isOwner ? (
            <>
              <button type="button" disabled={busy} onClick={() => answer(false)} className="h-9 px-3.5 rounded-full bg-white/10 hover:bg-white/[0.16] text-[13px] font-semibold disabled:opacity-60">Not now</button>
              <button type="button" disabled={busy} onClick={() => answer(true)} className="h-9 px-4 rounded-full bg-white text-[#17151F] text-[13px] font-bold disabled:opacity-60">Allow</button>
            </>
          ) : <span className="text-[12.5px] text-white/70">Only the owner can answer</span>}
        </div>
      </div>
    );
  }

  // The owner or a manager, while support is in
  if (s.active) {
    const v = s.active;
    return (
      <div className="lg:mt-3 rounded-none lg:rounded-[18px] bg-[#17151F] text-white px-4 py-3 shadow-[0_14px_30px_-18px_rgba(23,21,31,.8)]" role="status">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="relative w-9 h-9 rounded-full bg-white/10 flex items-center justify-center flex-shrink-0">
            <LifeBuoy className="w-[18px] h-[18px]" />
            <span aria-hidden className={cn("absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[#17151F]", v.busy ? "bg-[#34D399] animate-pulse" : "bg-[#A29DB3]")} />
          </span>
          <div className="flex-1 min-w-[220px]">
            <p className="text-[14px] font-bold leading-tight">StuPanel support is in your studio{v.busy ? " now" : ""}</p>
            <p className="text-[12.5px] text-white/70 leading-snug">
              {v.by}{v.reason ? ` — ${v.reason}` : ""} · {v.mode === "view" ? "only looking" : "can change things"} · since {time(v.startedAt)}, until {time(v.until)} at the latest
            </p>
          </div>
          <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} className="h-9 px-3.5 rounded-full bg-white/10 hover:bg-white/[0.16] text-[13px] font-semibold inline-flex items-center gap-1.5">
            {changes(v.actions.length)}<ChevronDown className={cn("w-4 h-4 transition-transform", open && "rotate-180")} />
          </button>
          {s.canEnd && <button type="button" disabled={busy} onClick={() => end(false)} className="h-9 px-3.5 rounded-full bg-white text-[#17151F] text-[13px] font-bold disabled:opacity-60">End visit</button>}
        </div>
        {open && <div className="mt-2 pt-2 border-t border-white/15 sm:pl-12"><ChangeList list={v.actions} dark /></div>}
      </div>
    );
  }

  // After the visit: what was changed, until dismissed
  const v = s.last;
  if (!v || seen === v.id) return null;
  const dismiss = () => { try { localStorage.setItem(SEEN_KEY, v.id); } catch { /* private window */ } setSeen(v.id); };
  return (
    <div className="lg:mt-3 rounded-none lg:rounded-[18px] bg-white px-4 py-3 shadow-[0_10px_26px_-18px_rgba(23,21,31,.5)]" role="status">
      <div className="flex items-center gap-3 flex-wrap">
        <span className="w-9 h-9 rounded-full bg-[#F1EEF8] text-[#4A4658] flex items-center justify-center flex-shrink-0"><LifeBuoy className="w-[18px] h-[18px]" /></span>
        <div className="flex-1 min-w-[220px]">
          <p className="text-[14px] font-bold text-[#17151F] leading-tight">StuPanel support was in your studio</p>
          <p className="text-[12.5px] text-[#6B6680] leading-snug">
            {v.by}{v.reason ? ` — ${v.reason}` : ""} · {time(v.startedAt)} – {v.endedAt ? time(v.endedAt) : ""} · {v.actions.length ? changes(v.actions.length) : "nothing was changed"}{v.endedBy === "studio" ? " · you ended it" : ""}
          </p>
        </div>
        {v.actions.length > 0 && <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} className="h-9 px-3.5 rounded-full bg-[#F5F3FA] hover:bg-[#EEEBF4] text-[13px] font-semibold text-[#17151F] inline-flex items-center gap-1.5">See what changed<ChevronDown className={cn("w-4 h-4 transition-transform", open && "rotate-180")} /></button>}
        <button type="button" onClick={dismiss} aria-label="Dismiss" className="w-9 h-9 rounded-full bg-[#F5F3FA] hover:bg-[#EEEBF4] text-[#4A4658] inline-flex items-center justify-center"><X className="w-4 h-4" /></button>
      </div>
      {open && <div className="mt-2 pt-2 border-t border-[#EEEBF4] sm:pl-12"><ChangeList list={v.actions} /></div>}
    </div>
  );
}


/** Settings → Team sign-in & safety: may StuPanel support open the studio straight away, or must it ask first. */
export function SupportAccessSetting() {
  const [s, setS] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { apiFetch(`${API}/support-session`).then(r => (r.ok ? r.json() : null)).then(d => d && setS(d)).catch(() => {}); }, []);
  if (!s) return <p className="px-5 py-4 text-[13px] text-[#6B6680]">Loading…</p>;
  const ask = !!s.asksFirst;
  async function set(v: boolean) {
    setBusy(true);
    const r = await apiFetch(`${API}/support-session/access`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ asksFirst: v }) }).catch(() => null);
    setBusy(false);
    if (!r?.ok) { const d = await r?.json().catch(() => null); notify((typeof d?.message === "string" && d.message) || "Couldn't save", { error: true }); return; }
    setS(p => (p ? { ...p, asksFirst: v } : p));
    notify(v ? "Support will ask you first" : "Support can open your studio when you need help");
  }
  return (
    <div className="px-5 py-4 flex items-start gap-4">
      <div className="flex-1 min-w-0">
        <p className="text-[14.5px] font-semibold text-[#17151F]">Ask me before support opens my studio</p>
        <p className="text-[13px] text-[#6B6680] leading-snug mt-0.5">
          {ask ? "On. Support cannot open your studio until you press Allow, each time. Only in an emergency can the owner of StuPanel come in without it — you are told at once and see everything they do."
            : "Off. When you need help, StuPanel support can open your studio to set things up. You always get a notice, see every change as it happens, and can end the visit."}
        </p>
        {!s.isOwner && <p className="text-[12.5px] text-[#6B6680] mt-1">Only the owner can change this.</p>}
      </div>
      <button type="button" role="switch" aria-checked={ask} aria-label="Ask me before support opens my studio" disabled={busy || !s.isOwner} onClick={() => set(!ask)}
        className={cn("relative w-[52px] h-8 rounded-full flex-shrink-0 transition-colors disabled:opacity-50", ask ? "bg-[#1F8A5B]" : "bg-[#D9D5E3]")}>
        <span className={cn("absolute top-1 left-1 w-6 h-6 rounded-full bg-white shadow transition-transform", ask && "translate-x-5")} />
      </button>
    </div>
  );
}
