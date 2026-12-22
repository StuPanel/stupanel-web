"use client";

/** Activity log: who did what in the studio, day by day (Faisal 22-DEC-2026). Only reading: nobody can change or delete a line. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ClipboardList, Loader2, Trash2 } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { fmtDate, localDateStr } from "@/lib/format";
import { CARD_SHADOW, Chips, EmptyState, PageHeader, RowsSkeleton, SearchField } from "@/components/ui/apple";
import { PillSelect } from "@/components/ui/pill-select";
import { ActivityLine } from "@/components/activity/activity-line";
import { ACTIVITY_AREAS, ROLE_LABEL, type ActivityItem, type ActivityWho } from "@/lib/activity";
import { dayName } from "../accounts/_components/shared";

type People = { people: { id: string; name: string; role: ActivityWho["role"]; count: number }[]; since: string | null };
type When = "any" | "today" | "7" | "30" | "dates";
const back = (d: number) => { const t = new Date(); t.setDate(t.getDate() - d); return localDateStr(t); };

export default function ActivityPage() {
  const [people, setPeople] = useState<People | null>(null);
  const [who, setWho] = useState("");
  const [area, setArea] = useState("all");
  const [gone, setGone] = useState(false);
  const [when, setWhen] = useState<When>("any");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [typed, setTyped] = useState("");
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<ActivityItem[] | null>(null);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => { const t = setTimeout(() => setSearch(typed.trim()), typed ? 300 : 0); return () => clearTimeout(t); }, [typed]);
  useEffect(() => { apiFetch(`${API}/activity/people`).then(r => (r.ok ? r.json() : null)).then(d => { if (d) setPeople(d); }).catch(() => {}); }, []);

  const query = useMemo(() => {
    const q = new URLSearchParams();
    if (who) q.set("who", who);
    if (area !== "all") q.set("area", area);
    if (gone) q.set("verb", "deleted");
    if (when === "today") q.set("from", localDateStr());
    if (when === "7") q.set("from", back(6));
    if (when === "30") q.set("from", back(29));
    if (when === "dates") { if (from) q.set("from", from); if (to) q.set("to", to); }
    if (search) q.set("search", search);
    return q.toString();
  }, [who, area, gone, when, from, to, search]);

  const seq = useRef(0);
  const load = useCallback(async (before?: string) => {
    const n = ++seq.current;
    setBusy(true); setFailed(false);
    const r = await apiFetch(`${API}/activity?${query}${before ? `&before=${before}` : ""}`).catch(() => null);
    const d = r?.ok ? await r.json() : null;
    if (n !== seq.current) return;
    setBusy(false);
    if (!d) { setFailed(true); return; }
    setItems(x => (before ? [...(x ?? []), ...d.data] : d.data)); setMore(d.more);
  }, [query]);
  useEffect(() => { load(); }, [load]);

  const groups = useMemo(() => {
    const out: { day: string; rows: ActivityItem[] }[] = [];
    for (const i of items ?? []) { const day = localDateStr(new Date(i.at)); const g = out[out.length - 1]; if (g?.day === day) g.rows.push(i); else out.push({ day, rows: [i] }); }
    return out;
  }, [items]);
  const filtered = !!who || area !== "all" || gone || when !== "any" || !!search;
  const clear = () => { setWho(""); setArea("all"); setGone(false); setWhen("any"); setTyped(""); setSearch(""); };
  const today = localDateStr();
  const box = "h-10 px-3 rounded-full bg-white text-[14px] text-[#17151F] shadow-[0_1px_2px_rgba(22,18,40,.06)] min-w-0";

  return (
    <div>
      <PageHeader icon={ClipboardList} color="ink" title="Activity log" sub="Who did what in your studio, and when" />

      <div className="flex flex-col md:flex-row md:items-center gap-3 mb-3">
        <div className="flex flex-wrap items-center gap-2">
          <PillSelect label="Person" value={who} onChange={setWho}
            options={[{ value: "", label: "Everyone" }, ...(people?.people ?? []).map(p => ({ value: p.id, label: `${p.name}${p.role === "support" ? "" : ` (${ROLE_LABEL[p.role].toLowerCase()})`}` }))]} />
          <PillSelect label="Time" value={when} onChange={v => setWhen(v as When)}
            options={[{ value: "any", label: "Any time" }, { value: "today", label: "Today" }, { value: "7", label: "Last 7 days" }, { value: "30", label: "Last 30 days" }, { value: "dates", label: "Pick dates" }]} />
          <button type="button" aria-pressed={gone} onClick={() => setGone(v => !v)}
            className={cn("sp-press h-10 px-4 rounded-full text-[14px] font-semibold inline-flex items-center gap-1.5 shadow-[0_1px_2px_rgba(22,18,40,.06)]", gone ? "bg-[#C2304F] text-white" : "bg-white text-[#17151F]")}>
            <Trash2 className="w-4 h-4" />Only deleted
          </button>
          {when === "dates" && (
            <span className="sp-reveal inline-flex items-center gap-2">
              <input type="date" aria-label="From" value={from} max={to || today} onChange={e => setFrom(e.target.value)} className={box} />
              <span className="text-[13px] text-[#6B6680]">to</span>
              <input type="date" aria-label="To" value={to} min={from || undefined} max={today} onChange={e => setTo(e.target.value)} className={box} />
            </span>
          )}
        </div>
        <SearchField value={typed} onChange={setTyped} placeholder="Search a name or program" className="w-full md:w-72 md:ml-auto" busy={busy && !!typed} />
      </div>
      <Chips label="Kind of work" value={area} onChange={setArea} options={[{ value: "all", label: "Everything" }, ...ACTIVITY_AREAS.map(a => ({ value: a.value as string, label: a.label }))]} />

      {failed && <p role="alert" className="mb-3 rounded-2xl bg-white px-4 py-3 text-[14px] text-[#17151F]">The log could not be loaded. <button type="button" onClick={() => load()} className="font-semibold text-[#5B3FD0] hover:underline">Try again</button></p>}

      {!items ? (!failed && <div className={cn("bg-white rounded-[20px] overflow-hidden", CARD_SHADOW)}><RowsSkeleton n={6} /></div>) : items.length === 0 ? (
        <EmptyState icon={ClipboardList} title={filtered ? "Nothing matches" : "Nothing here yet"}
          text={filtered ? "Try another person, time or word." : "From now on, everything you and your team add, change or delete is written here."}
          action={filtered ? <button type="button" onClick={clear} className="sp-press h-11 px-5 rounded-full bg-[#EEEBF4] text-[14px] font-semibold text-[#17151F]">Show everything</button> : undefined} />
      ) : (
        <div key={query} className={cn("sp-fade-in transition-opacity", busy && "opacity-60")} aria-busy={busy}>
          {groups.map(g => (
            <section key={g.day} className="mb-5">
              <h2 className="px-1 mb-2 text-[14px] font-bold text-[#17151F]">{dayName(g.day)}</h2>
              <ul className={cn("bg-white rounded-[20px] overflow-hidden divide-y divide-[#EEEBF4]", CARD_SHADOW)}>
                {g.rows.map(i => <ActivityLine key={i.id} i={i} />)}
              </ul>
            </section>
          ))}
          {more ? (
            <div className="flex justify-center pb-4">
              <button type="button" onClick={() => load(items[items.length - 1].id)} disabled={busy} className={cn("sp-press h-11 px-6 rounded-full bg-white text-[14px] font-semibold text-[#17151F] inline-flex items-center gap-2 disabled:opacity-70", CARD_SHADOW)}>{busy && <Loader2 className="w-4 h-4 animate-spin" />}Show older</button>
            </div>
          ) : (
            <p className="px-1 pb-4 text-[13px] text-[#6B6680] leading-relaxed">
              {!filtered && people?.since ? `The log starts on ${fmtDate(people.since)}. ` : ""}Each line is kept for one year, and nobody can change or delete it.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
