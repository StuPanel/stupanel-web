"use client";

/**
 * Settings → Notifications → Email log: every email the studio sent — who got it, when, and why
 * (which program, quote, invoice or receipt). Newest first; the first few show, the rest on "See all".
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch, API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { WHO, kindLabel, whoOf } from "@/lib/email-usage";
import { Chips, Pager, SearchField } from "@/components/ui/apple";
import { Group } from "../_ui";

type Item = {
  id: string; at: string; to: string; name: string | null; who: string; kind: string; subject: string; status: string;
  /** Known to have arrived */ arrived?: boolean; /** Why it did not */ reason?: string | null; /** Not dealt with yet */ open?: boolean;
  about: { type: string | null; label?: string; path: string | null } | null;
};
type Page = { page: number; pages: number; total: number; items: Item[] };

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "Today, 4:12 PM" · "28 Nov, 9:05 AM" · "28 Nov 2025" (other years). */
function when(iso: string) {
  const d = new Date(iso), now = new Date();
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (same(d, now)) return `Today, ${time}`;
  if (same(d, y)) return `Yesterday, ${time}`;
  if (d.getFullYear() !== now.getFullYear()) return `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`;
  return `${d.getDate()} ${MON[d.getMonth()]}, ${time}`;
}
const STATUS: Record<string, { label: string; cls: string }> = {
  bounced: { label: "Did not arrive", cls: "bg-[#FDECEF] text-[#A3243F]" },
  failed: { label: "Failed", cls: "bg-[#FDECEF] text-[#A3243F]" },
  blocked: { label: "Not sent — monthly limit", cls: "bg-[#FFF4E0] text-[#7A4F00]" },
};

export function EmailLogGroup() {
  const [all, setAll] = useState(false);
  const [who, setWho] = useState("all");
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [d, setD] = useState<Page | null | undefined>(undefined);

  // Typing waits a moment before it searches.
  useEffect(() => { const t = setTimeout(() => { setQ(search.trim()); setPage(1); }, 350); return () => clearTimeout(t); }, [search]);

  useEffect(() => {
    let on = true;
    const p = new URLSearchParams({ page: String(page) });
    if (who !== "all") p.set("who", who);
    if (q) p.set("search", q);
    apiFetch(`${API}/email-usage/log?${p}`).then(r => (r.ok ? r.json() : null)).then(x => { if (on) setD(x); }).catch(() => { if (on) setD(null); });
    return () => { on = false; };
  }, [page, who, q]);

  if (d === null) return null;
  const items = d ? (all ? d.items : d.items.slice(0, 5)) : [];
  const filtered = who !== "all" || !!q;

  return (
    <Group title="Email log" note="Every email your studio sent — who got it, when, and what it was about. Newest first.">
      <div id="set-email-log" className="px-4 sm:px-5 py-4 scroll-mt-28">
        {all && (
          <>
            <SearchField value={search} onChange={setSearch} placeholder="Search by email or subject" className="mb-3" />
            <Chips label="Who got it" value={who} onChange={v => { setWho(v); setPage(1); }}
              options={[{ value: "all", label: "All" }, ...WHO.filter(w => w.id !== "system").map(w => ({ value: w.id as string, label: w.short, dot: w.color }))]} />
          </>
        )}
        {!d ? (
          <div className="space-y-3">{[0, 1, 2].map(i => <div key={i} className="sp-skel h-12 w-full rounded-xl" />)}</div>
        ) : !items.length ? (
          <p className="text-[13.5px] text-[#6B6680] py-2">{filtered ? "No emails match." : "No emails sent yet."}</p>
        ) : (
          <ul className="divide-y divide-[#EEEBF4] -my-1">
            {items.map(it => {
              const w = whoOf(it.who), st = STATUS[it.status] ?? (it.reason ? { label: "Marked as spam", cls: "bg-[#FDECEF] text-[#A3243F]" } : undefined);
              return (
                <li key={it.id} className="py-2.5 flex items-start gap-3">
                  <span className="mt-[7px] w-2 h-2 rounded-full flex-shrink-0" style={{ background: w.color }} aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <p className="flex-1 min-w-0 truncate text-[14px] font-semibold text-[#17151F]">{kindLabel(it.kind)}</p>
                      <time dateTime={it.at} className="text-[12px] text-[#6B6680] tabular-nums flex-shrink-0">{when(it.at)}</time>
                    </div>
                    <p className="text-[13px] text-[#4A4658] truncate" title={it.to}>
                      {it.name ? <>{it.name} <span className="text-[#6B6680]">· {it.to}</span></> : it.to}
                    </p>
                    {(it.about?.label || st || it.arrived) && (
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        {it.about?.label && (it.about.path
                          ? <Link href={it.about.path} className="text-[12.5px] font-semibold text-[#5B3FD0] hover:underline truncate max-w-full">{it.about.label}</Link>
                          : <span className="text-[12.5px] text-[#4A4658] truncate max-w-full">{it.about.label}</span>)}
                        {st && <span className={cn("h-6 px-2 rounded-full text-[11.5px] font-semibold inline-flex items-center", st.cls)}>{st.label}</span>}
                        {!st && it.arrived && <span className="text-[12px] font-semibold text-[#1F6B47]">Arrived</span>}
                      </div>
                    )}
                    {it.reason && <p className="mt-1 text-[12.5px] leading-snug text-[#6B6680]">{it.reason}.{it.open && <> <Link href={`/email-problems?open=${it.id}`} className="font-semibold text-[#5B3FD0] hover:underline">What to do</Link></>}</p>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {d && !all && d.total > 5 && (
          <button type="button" onClick={() => setAll(true)}
            className="mt-3 h-10 w-full rounded-full bg-[#F5F3FA] hover:bg-[#EEEBF4] text-[13.5px] font-semibold text-[#5B3FD0] transition-colors">
            See all {d.total.toLocaleString("en-US")} emails
          </button>
        )}
        {d && all && <div className="mt-4 -mb-6"><Pager page={d.page} pages={d.pages} onChange={setPage} /></div>}
      </div>
    </Group>
  );
}
