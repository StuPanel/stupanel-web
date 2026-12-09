"use client";

/**
 * Possible duplicates (Faisal 9-DEC-2026): one song is often on YouTube 5-6 times. Pairs of picks whose names say they
 * are the same song, surest first. The team listens and chooses which upload to keep: the other one's tags join it,
 * its title becomes another name of it (search still finds it) and it goes to "Removed & merged" — nothing is deleted.
 * "Not the same song" hides the pair for good.
 */
import { useCallback, useEffect, useState } from "react";
import { Check, CopyX, ExternalLink, GitMerge, Loader2, Play, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { API_URL as API } from "@/lib/api";
import { askConfirm, notify } from "@/components/feedback";

const authH = () => ({ "Content-Type": "application/json", Authorization: `Bearer ${sessionStorage.getItem("admin_token") ?? ""}` });

type Side = { youtubeId: string; title: string; channel: string | null; thumb: string; url: string; tags: number; events: string[]; language: string | null; addedAt: string };
type Pair = { score: number; why: string; a: Side; b: Side };

const keyOf = (p: Pair) => `${p.a.youtubeId}|${p.b.youtubeId}`;

export function Duplicates({ onCount, onChanged }: { onCount: (n: number) => void; onChanged: () => void }) {
  const [pairs, setPairs] = useState<Pair[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await fetch(`${API}/admin/music/duplicates`, { headers: authH() });
    if (!r.ok) { setPairs([]); return; }
    const d = await r.json();
    setPairs(d.pairs ?? []);
    onCount((d.pairs ?? []).length);
  }, [onCount]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  /** Take the pair (and every other pair with the merged song) off the list. */
  const drop = (ids: string[]) => setPairs(l => {
    const next = (l ?? []).filter(p => !ids.some(id => p.a.youtubeId === id || p.b.youtubeId === id));
    onCount(next.length);
    return next;
  });

  async function merge(p: Pair, keep: Side, gone: Side) {
    if (!(await askConfirm({
      title: "Keep this upload, merge the other?",
      message: `Keep: ${keep.title}\nMerge: ${gone.title}\n\nThe merged one's tags are added to the one you keep, its title becomes another name for search, and it goes to "Removed & merged". You can put it back.`,
      confirmLabel: "Merge",
    }))) return;
    setBusy(keyOf(p));
    const r = await fetch(`${API}/admin/music/duplicates/merge`, { method: "POST", headers: authH(), body: JSON.stringify({ keep: keep.youtubeId, drop: gone.youtubeId }) });
    setBusy(null);
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { notify((Array.isArray(d.message) ? d.message[0] : d.message) || "Couldn't merge", { error: true }); return; }
    if (playing === gone.youtubeId) setPlaying(null);
    drop([gone.youtubeId]);
    notify("Merged: one song now");
    onChanged();
  }

  async function notSame(p: Pair) {
    setBusy(keyOf(p));
    const r = await fetch(`${API}/admin/music/duplicates/not-same`, { method: "POST", headers: authH(), body: JSON.stringify({ a: p.a.youtubeId, b: p.b.youtubeId }) });
    setBusy(null);
    if (!r.ok) { notify("Couldn't save", { error: true }); return; }
    setPairs(l => { const next = (l ?? []).filter(x => keyOf(x) !== keyOf(p)); onCount(next.length); return next; });
    notify("Kept as two songs");
  }

  if (!pairs) return <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 text-indigo-400 animate-spin" /></div>;

  return (
    <div className="space-y-3">
      <div className="bg-slate-800/60 border border-slate-700 rounded-xl px-4 py-3 text-sm text-slate-300 leading-relaxed">
        Picks whose names say they are <b className="text-white">the same song uploaded twice</b>. Listen, then keep the better upload: the other one&apos;s tags join it and it moves to <i>Removed &amp; merged</i>. Nothing is merged by itself.
      </div>
      {!pairs.length && (
        <div className="text-center py-16">
          <CopyX className="w-10 h-10 mx-auto text-slate-600 mb-3" />
          <p className="text-slate-400 text-sm">No possible duplicates.</p>
        </div>
      )}
      {pairs.map(p => {
        const k = keyOf(p);
        const sure = p.score >= 90;
        return (
          <div key={k} className={cn("bg-slate-800 border rounded-xl overflow-hidden", busy === k ? "opacity-60 pointer-events-none" : "", "border-slate-700")}>
            <div className="px-4 py-2.5 border-b border-slate-700/70 flex items-center gap-2 flex-wrap">
              <span className={cn("h-6 px-2 rounded-md text-xs font-semibold inline-flex items-center tabular-nums", sure ? "bg-amber-500/15 text-amber-200" : "bg-slate-700 text-slate-300")}>
                {sure ? "Very likely the same" : "Maybe the same"} · {p.score}%
              </span>
              <span className="text-xs text-slate-400 min-w-0 truncate">{p.why}</span>
              <button type="button" onClick={() => notSame(p)}
                className="ml-auto h-8 px-3 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5">
                <X className="w-3.5 h-3.5" />Not the same song
              </button>
            </div>
            <div className="grid sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-700/70">
              {([[p.a, p.b], [p.b, p.a]] as const).map(([s, other]) => (
                <div key={s.youtubeId} className="p-3 min-w-0 space-y-2.5">
                  {playing === s.youtubeId && (
                    <div className="relative aspect-video rounded-lg overflow-hidden bg-black">
                      <iframe title={s.title} src={`https://www.youtube-nocookie.com/embed/${s.youtubeId}?autoplay=1&rel=0`} allow="autoplay; encrypted-media" allowFullScreen className="absolute inset-0 w-full h-full" />
                    </div>
                  )}
                  <div className="flex gap-3 min-w-0">
                    {playing !== s.youtubeId && (
                      <button type="button" onClick={() => setPlaying(s.youtubeId)} aria-label={`Play ${s.title}`} className="group relative w-32 sm:w-36 aspect-video rounded-lg overflow-hidden bg-black flex-shrink-0">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={s.thumb} alt="" className="w-full h-full object-cover opacity-90 group-hover:opacity-100 transition-opacity" />
                        <span className="absolute inset-0 flex items-center justify-center">
                          <span className="w-9 h-9 rounded-full bg-black/60 group-hover:bg-indigo-600 transition-colors inline-flex items-center justify-center"><Play className="w-4 h-4 text-white translate-x-px" /></span>
                        </span>
                      </button>
                    )}
                    <div className="min-w-0 flex-1 flex flex-col">
                      <p className="text-sm font-semibold text-white line-clamp-2 break-words" title={s.title}>{s.title}</p>
                      <p className="text-xs text-slate-400 mt-0.5 truncate">
                        {s.channel ?? "Unknown channel"} · {s.tags ? `${s.tags} tag${s.tags === 1 ? "" : "s"}` : <span className="text-slate-500">no tags</span>}
                        <a href={s.url} target="_blank" rel="noreferrer" className="ml-1.5 inline-flex items-center text-slate-500 hover:text-white align-middle" aria-label="Open on YouTube" title="Open on YouTube"><ExternalLink className="w-3 h-3" /></a>
                      </p>
                      <button type="button" onClick={() => merge(p, s, other)}
                        className="mt-auto pt-0 self-start h-8 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5">
                        {busy === k ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}Keep this one
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <p className="px-4 py-2 border-t border-slate-700/70 text-[11px] text-slate-500 inline-flex items-center gap-1.5 w-full"><GitMerge className="w-3.5 h-3.5" />The other upload&apos;s tags are added to the one you keep.</p>
          </div>
        );
      })}
    </div>
  );
}
