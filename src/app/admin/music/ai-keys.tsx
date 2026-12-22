"use client";

/** The Gemini keys of the music AI audit (Settings → Music), and the shape of the audit's status. */
import { useState } from "react";
import { AlertTriangle, Check, Eye, EyeOff, Loader2, Plus, RefreshCw, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";

export type AiStatus = {
  key: { set: boolean; last4?: string; since?: string };
  paused: boolean; dailyLimit: number; usedToday: number;
  waiting: number; working: number; toCheck: number; failed: number; decided: number; olderPicks: number;
  accepted: { take: number; merge: number; keep: number; rate: number | null };
  lastRunAt: string | null; lastOkAt: string | null;
  problem: { kind: "key" | "quota" | "other"; text: string; at: string } | null;
  quotaUntil: string | null; model: string;
  /** Every Gemini key (9-DEC-2026: up to 40; the next one takes over when one runs out) */
  keys?: GeminiKey[]; maxKeys?: number;
};
/** active = the next song is heard with it · ready = waits its turn · used = today's limit used up · refused = Google says no */
export type GeminiKey = {
  id: string; n: number; last4: string; addedAt: string; state: "active" | "ready" | "used" | "refused"; until: string | null; why: string | null; usedToday: number; lastOkAt: string | null;
  /** Why it rests: Google's per-minute limit (back in a minute) or the daily one (back at the reset) */
  limit?: "minute" | "day" | null;
  /** Google's own words when it stopped the key (quota id, message) */
  limitText?: string | null;
  /** Used up for the day without one song: it shares its Google project (and so its limit) with another key */
  sameProject?: boolean;
};
export const ago = (iso: string | null) => {
  if (!iso) return "never";
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "just now"; if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60); return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
};

/** "2:00 PM" in Bangladesh time. */
const bdTime = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { timeZone: "Asia/Dhaka", hour: "numeric", minute: "2-digit" });

const KEY_LOOK: Record<GeminiKey["state"], { label: string; pill: string; dot: string }> = {
  active: { label: "In use", pill: "bg-emerald-500/15 text-emerald-200 border-emerald-500/30", dot: "bg-emerald-400 animate-pulse" },
  ready: { label: "Waiting its turn", pill: "bg-slate-700/60 text-slate-300 border-slate-600", dot: "bg-slate-400" },
  used: { label: "Limit used up", pill: "bg-sky-500/15 text-sky-200 border-sky-500/30", dot: "bg-sky-400" },
  refused: { label: "Not working", pill: "bg-rose-500/15 text-rose-200 border-rose-500/30", dot: "bg-rose-400" },
};

/**
 * The Gemini keys (Faisal 9-DEC-2026): a list of every key with its state. Keys are used in this
 * order; when one runs out of today's limit, the next one takes over at once.
 */
export function GeminiKeys({ st, busy, onKey, onRemoveKey, onCheckKey }: {
  st: AiStatus; busy: string | null;
  onKey: (key: string) => Promise<boolean>; onRemoveKey: (k: GeminiKey) => void; onCheckKey: (k: GeminiKey) => void;
}) {
  const [adding, setAdding] = useState(false);
  const keys = st.keys ?? (st.key.set ? [{ id: "k1", n: 1, last4: st.key.last4 ?? "", addedAt: st.key.since ?? "", state: "active" as const, until: null, why: null, usedToday: st.usedToday, lastOkAt: null }] : []);
  const max = st.maxKeys ?? 40;
  const resting = (k: GeminiKey) => k.state === "used" && k.limit === "minute";
  const shared = keys.filter(k => k.sameProject).length;
  const count = (x: GeminiKey["state"] | "resting") => keys.filter(k => (x === "resting" ? k.state === "used" && k.limit === "minute" : x === "used" ? k.state === "used" && k.limit !== "minute" : k.state === x)).length;
  const working = count("active") + count("ready");

  return (
    <section aria-label="Gemini keys" className="rounded-xl border border-slate-700 bg-slate-800 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-700/70 flex items-center gap-2">
            <p className="text-sm font-semibold text-white">Gemini keys</p>
            <span className="text-xs text-slate-500 tabular-nums">{keys.length} of {max}</span>
            <div className="ml-auto flex items-center gap-1.5 text-[11px]">
              {working > 0 && <span className="px-1.5 h-5 rounded bg-emerald-500/15 text-emerald-200 inline-flex items-center tabular-nums">{working} ready</span>}
              {count("resting") > 0 && <span className="px-1.5 h-5 rounded bg-amber-500/15 text-amber-200 inline-flex items-center tabular-nums">{count("resting")} resting</span>}
              {count("used") > 0 && <span className="px-1.5 h-5 rounded bg-sky-500/15 text-sky-200 inline-flex items-center tabular-nums">{count("used")} used up</span>}
              {count("refused") > 0 && <span className="px-1.5 h-5 rounded bg-rose-500/15 text-rose-200 inline-flex items-center tabular-nums">{count("refused")} not working</span>}
            </div>
          </div>
          {shared > 0 && (
            <div className="mx-4 mt-3 rounded-lg bg-amber-500/10 border border-amber-500/25 px-3 py-2 text-[12px] leading-snug text-amber-100 flex gap-2">
              <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-px text-amber-300" />
              <span><b>{shared} key{shared === 1 ? "" : "s"}</b> ran out without hearing a single song. Google counts the limit per <b>project</b>, not per key, so keys made in the same Google project share one limit. Make each key in a <b>new project</b> (AI Studio → Create API key → Create in new project), or with another Google account.</span>
            </div>
          )}

          {keys.length > 0 && (
            <ul className="divide-y divide-slate-700/70">
              {keys.map(k => {
                const look = resting(k) ? { label: "Resting a minute", pill: "bg-amber-500/15 text-amber-200 border-amber-500/30", dot: "bg-amber-400" } : KEY_LOOK[k.state];
                return (
                  <li key={k.id} className={cn("px-4 py-2.5 flex items-center gap-3", k.state === "active" && "bg-emerald-500/[0.04]")}>
                    <span className="w-6 h-6 rounded-md bg-slate-700 text-slate-300 text-xs font-semibold tabular-nums inline-flex items-center justify-center flex-shrink-0">{k.n}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-sm text-slate-100">••••{k.last4}</span>
                        <span className={cn("h-5 px-1.5 rounded border text-[11px] font-semibold inline-flex items-center gap-1", look.pill)}>
                          <span className={cn("w-1.5 h-1.5 rounded-full", look.dot)} />{look.label}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5 truncate" title={k.why ?? undefined}>
                        {k.state === "used" && k.until ? <>Back by itself at <span className={resting(k) ? "text-amber-300" : "text-sky-300"}>{bdTime(k.until)}</span> · </> : null}
                        {k.sameProject ? <span className="text-amber-300/90">Same Google project as another key · </span> : null}
                        {k.state === "refused" ? <span className="text-rose-300/80">{k.why ?? "Google refused this key"}</span>
                          : <>{k.usedToday} song{k.usedToday === 1 ? "" : "s"} today{k.lastOkAt ? ` · last ${ago(k.lastOkAt)}` : ""}</>}
                      </p>
                      {k.state === "used" && k.limitText && (
                        <p className={cn("text-[11px] mt-0.5 line-clamp-2 break-words", /No free use/.test(k.limitText) ? "text-rose-300/90" : "text-slate-500")} title={k.limitText}>
                          Google: {k.limitText}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-0.5 flex-shrink-0">
                      {(k.state === "refused" || k.state === "used") && (
                        <button type="button" title="Check this key with Google again" aria-label={`Check key ${k.n} again`} disabled={busy === "key" + k.id} onClick={() => onCheckKey(k)}
                          className="h-8 w-8 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 inline-flex items-center justify-center disabled:opacity-40">
                          {busy === "key" + k.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                        </button>
                      )}
                      <button type="button" title="Remove this key" aria-label={`Remove key ${k.n}`} onClick={() => onRemoveKey(k)}
                        className="h-8 w-8 rounded-md text-slate-500 hover:text-rose-300 hover:bg-slate-800 inline-flex items-center justify-center">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {adding
            ? <KeyForm hasKey={keys.length > 0} onClose={() => setAdding(false)} onSave={async k => { if (await onKey(k)) setAdding(false); }} />
            : (
              <div className="px-4 py-3 border-t border-slate-700/70 flex items-center gap-3">
                <button type="button" disabled={keys.length >= max} onClick={() => setAdding(true)}
                  className="h-9 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap flex-shrink-0 disabled:opacity-40">
                  <Plus className="w-4 h-4" />Add a key
                </button>
                <p className="text-[11px] text-slate-500 leading-snug">{keys.length >= max ? `${max} keys at most. Remove one to add another.` : "Used from top to bottom. When one runs out, the next takes over at once."}</p>
              </div>
            )}
    </section>
  );
}

function KeyForm({ hasKey, onClose, onSave }: { hasKey: boolean; onClose: () => void; onSave: (key: string) => Promise<void> }) {
  const [v, setV] = useState("");
  const [shown, setShown] = useState(false);
  const [saving, setSaving] = useState(false);
  return (
    <form className="border-t border-slate-700/70 px-4 py-3 bg-slate-950/40 space-y-2" onSubmit={async e => { e.preventDefault(); if (!v.trim()) return; setSaving(true); await onSave(v.trim()); setSaving(false); }}>
      <label htmlFor="gemini-key" className="text-xs font-semibold text-slate-300">{hasKey ? "Add another Gemini key" : "Gemini key"}</label>
      <div className="flex gap-2 flex-wrap sm:flex-nowrap">
        <div className="relative flex-1 min-w-0 basis-full sm:basis-auto">
          <input id="gemini-key" type={shown ? "text" : "password"} value={v} onChange={e => setV(e.target.value)} autoComplete="off" spellCheck={false} placeholder="Paste the key from Google AI Studio"
            className="h-10 w-full pl-3 pr-10 rounded-lg bg-slate-800 border border-slate-700 text-sm text-white font-mono placeholder:font-sans placeholder:text-slate-500 outline-none focus:border-indigo-500" />
          <button type="button" onClick={() => setShown(x => !x)} aria-label={shown ? "Hide key" : "Show key"} className="absolute right-1 top-1 h-8 w-8 rounded-md text-slate-400 hover:text-white inline-flex items-center justify-center">{shown ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button>
        </div>
        <button type="submit" disabled={saving || !v.trim()} className="h-10 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 flex-1 sm:flex-none disabled:opacity-40">
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}Test and save
        </button>
        <button type="button" onClick={onClose} className="h-10 px-3 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-sm font-semibold">Cancel</button>
      </div>
      <p className="text-[11px] text-slate-500">The key is checked with Google first, then saved encrypted. Only its last 4 characters are shown again. Get one at aistudio.google.com/apikey.</p>
    </form>
  );
}
