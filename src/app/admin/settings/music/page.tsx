"use client";

/** Settings → Music: how songs are listed, instrumental music, and the AI that listens to StuPanel's picks (keys, songs a day). */
import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { API_URL as API } from "@/lib/api";
import { askConfirm, notify } from "@/components/feedback";
import { mustStop } from "@/lib/platform-api";
import { Page, Panel, inp } from "../../_components/staff-kit";
import { GeminiKeys, type AiStatus } from "../../music/ai-keys";
import { SongOrder } from "../../music/song-order";

type Tag = { id: string; name: string; also: string[]; countries: string[]; hidden: boolean };
const H = () => ({ "Content-Type": "application/json", Authorization: `Bearer ${sessionStorage.getItem("admin_token") ?? ""}` });
const LIMITS = [25, 50, 100, 150, 200, 300, 400, 500];

/** The answer, or null after saying what went wrong. */
async function call<T>(path: string, body?: unknown, method = body === undefined ? "GET" : "POST"): Promise<T | null> {
  const r = await fetch(`${API}/admin/music/${path}`, { method, headers: H(), body: body === undefined ? undefined : JSON.stringify(body) }).catch(() => null);
  if (r && mustStop(r)) return null;
  const d = await r?.json().catch(() => null);
  if (!r?.ok) { notify((Array.isArray(d?.message) ? d.message[0] : d?.message) || "Could not do that. Try again.", { error: true }); return null; }
  return d as T;
}

export default function MusicSettingsPage() {
  const [st, setSt] = useState<AiStatus | null>(null);
  const [tag, setTag] = useState<Tag | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const loadTag = useCallback(() => call<{ languages: Tag[] }>("tags").then(d => setTag(d?.languages.find(x => x.id === "instrumental") ?? null)), []);
  useEffect(() => { void loadTag(); void call<AiStatus>("ai").then(setSt); }, [loadTag]);

  async function instrumental() {
    if (!tag) return;
    setBusy("instrumental");
    const ok = await call("tags", { kind: "language", id: tag.id, name: tag.name, also: tag.also, countries: tag.countries, hidden: !tag.hidden });
    if (ok) { notify(tag.hidden ? "Instrumental music is on" : "Instrumental music is off for every studio"); await loadTag(); }
    setBusy(null);
  }
  const put = (d: AiStatus | null, text: string) => { if (d) { setSt(d); notify(text); } return !!d; };

  return (
    <Page title="Music" sub="For every studio's music library. Songs, tags and the AI's suggestions are on the Music page.">
      <SongOrder />
      {tag && (
        <Panel title="Instrumental music" sub="On: studios can filter by singing or instrumental, and are asked about it when they add a song. Off: all of that is hidden.">
          <div className="flex items-center gap-3">
            <button type="button" role="switch" aria-checked={!tag.hidden} aria-label="Instrumental music" disabled={busy === "instrumental"} onClick={() => void instrumental()}
              className={cn("relative w-11 h-6 rounded-full flex-shrink-0 transition-colors disabled:opacity-60", tag.hidden ? "bg-slate-600" : "bg-emerald-500")}>
              <span className={cn("absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform", !tag.hidden && "translate-x-5")} />
            </button>
            <span className="text-sm text-white">{tag.hidden ? "Off for every studio" : "On"}</span>
          </div>
        </Panel>
      )}
      {!st ? <div className="py-10 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-slate-500" /></div> : (
        <>
          <Panel title="AI audit: songs a day" sub="How many of StuPanel's picks Gemini may listen to each day.">
            <div className="flex items-center gap-3">
              <select value={st.dailyLimit} aria-label="Songs a day" className={cn(inp, "w-32")}
                onChange={async e => put(await call<AiStatus>("ai/limit", { limit: Number(e.target.value) }), "Saved.")}>
                {[...new Set([...LIMITS, st.dailyLimit])].sort((a, b) => a - b).map(n => <option key={n} value={n}>{n}</option>)}
              </select>
              <span className="text-sm text-slate-400">{st.usedToday} heard today</span>
            </div>
          </Panel>
          <GeminiKeys st={st} busy={busy}
            onKey={async key => put(await call<AiStatus>("ai/key", { key }), "Key works and is added")}
            onRemoveKey={async k => {
              const last = (st.keys?.length ?? 1) <= 1;
              if (!(await askConfirm({ title: `Remove key ${k.n} (••••${k.last4})?`, message: last ? "It is the only key: the AI stops listening until a new key is put in. Songs in the line and suggestions stay." : "The other keys go on.", confirmLabel: "Remove", danger: true }))) return;
              put(await call<AiStatus>(`ai/key?id=${encodeURIComponent(k.id)}`, undefined, "DELETE"), "Key removed");
            }}
            onCheckKey={async k => {
              setBusy("key" + k.id);
              const d = await call<AiStatus>(`ai/key/${encodeURIComponent(k.id)}/check`, {});
              setBusy(null);
              put(d, d?.keys?.find(x => x.id === k.id)?.state === "refused" ? "Google still refuses this key" : "Google says this key works");
            }} />
        </>
      )}
    </Page>
  );
}
