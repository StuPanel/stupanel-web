"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { BarChart3, Loader2, BellRing, CalendarDays, CalendarX2, Camera, ChevronDown, ChevronLeft, ChevronUp, FileText, MessageCircle, Phone, Plus, Sparkles, Target, Trophy, Undo2, UserRound, Wallet } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { notify } from "@/components/feedback";
import { askFor, isRec, nums, type Read } from "@/lib/use-section";
import { NotLoaded } from "@/components/ui/section-state";
import { CARD_SHADOW, EmptyState, MainButton, PageHeader, SearchField, StatCard } from "@/components/ui/apple";
import { CLIENT_SOURCES } from "@/components/client-form-fields";
import { waLink } from "@/lib/portal-session";
import { LeadDrawer } from "./_components/lead-drawer";
import {
  LOST_REASONS, STAGES, ago, cameAgo, followUpInfo, recentlyLogged, lostLabel, money, placeIn, shortDay, stageOf, todayStr,
  type Lead, type LeadStage, type LeadStats, type Place,
} from "./_components/lead-kit";
import { fmtMoney, fmtMoneyShort } from "@/lib/format";
import { markLeadsSeen } from "@/lib/lead-unseen";

type Board = { leads: Lead[]; stats: LeadStats; hidden: { booked: number; lost: number }; older: boolean };
const isLead = (l: unknown) => isRec(l) && typeof l.id === "string" && typeof l.name === "string" && typeof l.stage === "string";
const readBoard: Read<Board> = (v, q) => (isRec(v) && Array.isArray(v.leads) && v.leads.every(isLead) && nums(v.hidden, ["booked", "lost"])
  && nums(v.stats, ["open", "openValue", "newThisWeek", "won", "lost", "followUpsDue", "overdue"]) && isRec(v.stats.perStage) && Array.isArray(v.stats.sources) && Array.isArray(v.stats.lostReasons)
  ? { leads: v.leads, stats: v.stats, hidden: v.hidden, older: q.get("older") === "1" } as unknown as Board : null);
const readLead: Read<Lead> = v => (isLead(v) ? v as Lead : null);
const NO_LEADS: Lead[] = [];

const sourceLabel = (s: string) => CLIENT_SOURCES.find(c => c.value === s)?.label ?? (s === "other" ? "Other" : s);
const FU_TONE = {
  late: "bg-[#FDECEF] text-[#C2304F]",
  today: "bg-[#FCF0DE] text-[#B4690E]",
  soon: "bg-[#EEE8FD] text-[#5B3FD0]",
  later: "bg-[#F5F3FA] text-[#6B6680]",
};

function LeadCard({ lead, onOpen, onDragStart, dragging, fresh, now, onContact }: {
  /** Call or WhatsApp tapped on the card */ onContact: (kind: "call" | "whatsapp") => void;
  lead: Lead; onOpen: () => void; onDragStart: (e: React.DragEvent) => void; dragging: boolean;
  /** Came since the studio last opened Leads */ fresh?: boolean; /** Ticking clock for "came … ago" */ now: number;
}) {
  const dates = Array.isArray(lead.eventDates) ? lead.eventDates : [];
  const fu = lead.stage !== "booked" && lead.stage !== "lost" ? followUpInfo(lead.followUpAt) : null;
  const wa = waLink(lead.phone, `Hi ${lead.name.split(" ")[0]}, `);
  const value = money(lead.booking?.grandTotal ?? lead.quote?.grandTotal ?? lead.budget);
  const open = lead.stage !== "booked" && lead.stage !== "lost";
  const passed = open && dates.length > 0 && dates[dates.length - 1] < todayStr();
  return (
    <div role="button" tabIndex={0} draggable onDragStart={onDragStart} onClick={onOpen}
      onKeyDown={e => { if (e.key === "Enter") onOpen(); }}
      data-lead={lead.id}
      className={cn("group bg-white rounded-[16px] p-3.5 cursor-pointer select-none transition-all hover:-translate-y-px outline-none focus-visible:ring-2 focus-visible:ring-[#7D5CEF]",
        CARD_SHADOW, dragging && "opacity-40", fresh && "ring-2 ring-[#E5484D]/60")}>
      <div className="flex items-start gap-2">
        {fresh && <span className="mt-0.5 h-5 px-1.5 rounded-full bg-[#E5484D] text-white text-[10.5px] font-bold inline-flex items-center flex-shrink-0">New</span>}
        <p className="flex-1 min-w-0 text-[14.5px] font-bold text-[#17151F] leading-snug truncate">{lead.name}</p>
        {value > 0 && <span className="text-[13px] font-bold text-[#17151F] tabular-nums">{fmtMoneyShort(value)}</span>}
      </div>
      {(lead.eventType || dates.length > 0) && (
        <p className="mt-1 text-[12.5px] text-[#4A4658] flex items-center gap-1.5 min-w-0">
          {dates.length > 0 && <><CalendarDays className="w-3.5 h-3.5 text-[#7D5CEF] flex-shrink-0" /><span className="font-semibold whitespace-nowrap flex-shrink-0">{shortDay(dates[0])}{dates.length > 1 ? ` +${dates.length - 1}` : ""}</span></>}
          {lead.eventType && <span className="truncate">{dates.length > 0 ? "· " : ""}{lead.eventType}</span>}
        </p>
      )}
      {lead.stage === "lost" && <p className="mt-1 text-[12px] text-[#6B6680]">{lostLabel(lead.lostReason)}</p>}
      {passed && <p className="mt-1 text-[12px] text-[#C2304F] font-semibold inline-flex items-center gap-1"><CalendarX2 className="w-3.5 h-3.5" />Event date has passed</p>}
      {/* Where it stands: client → quote → program */}
      {(lead.client || lead.quote || lead.booking) && (
        <div className="mt-2 flex items-center gap-1 text-[11.5px] font-semibold min-w-0">
          {lead.client && <span className="h-6 px-2 rounded-full bg-[#E3EEF9] text-[#1F5C99] inline-flex items-center gap-1 flex-shrink-0"><UserRound className="w-3 h-3" />Client</span>}
          {lead.quote && !lead.booking && <span className="h-6 px-2 rounded-full bg-[#F7E6F3] text-[#9E3A8C] inline-flex items-center gap-1 min-w-0"><FileText className="w-3 h-3 flex-shrink-0" /><span className="truncate">{lead.quote.quoteNumber} · {({ draft: "draft", sent: "sent", viewed: "seen", accepted: "accepted", converted: lead.booking ? "booked" : "program deleted", rejected: "declined", expired: "expired" } as Record<string, string>)[lead.quote.status] ?? lead.quote.status}</span></span>}
          {lead.booking && <span className="h-6 px-2 rounded-full bg-[#E2F4EA] text-[#1F8A5B] inline-flex items-center gap-1 min-w-0"><Camera className="w-3 h-3 flex-shrink-0" /><span className="truncate">{lead.booking.eventName || lead.booking.bookingNumber}</span></span>}
        </div>
      )}
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 lg:gap-1">
        {fu && <span className={cn("h-6 px-2 lg:px-1.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1 min-w-0 whitespace-nowrap", FU_TONE[fu.tone])} title={fu.text}>
          {(fu.tone === "late" || fu.tone === "today") && <BellRing className="w-3 h-3 flex-shrink-0 lg:hidden" />}<span className="truncate lg:hidden">{fu.text}</span><span className="truncate hidden lg:inline">{("short" in fu && fu.short) || fu.text}</span>
        </span>}
        {!fu && lead.source && <span className="h-6 px-2 rounded-full bg-[#F5F3FA] text-[11px] font-semibold text-[#6B6680] inline-flex items-center">{sourceLabel(lead.source)}</span>}
        {/* In a narrow board column the buttons drop to their own line instead of squeezing the badge. */}
        <span className="ml-auto flex items-center gap-1.5 lg:gap-1">
        {lead.phone && (
          <a href={`tel:${lead.phone}`} onClick={e => { e.stopPropagation(); onContact("call"); }} aria-label={`Call ${lead.name}`}
            className="w-9 h-9 lg:w-7 lg:h-7 flex-shrink-0 rounded-full bg-[#E3EEF9] text-[#1F5C99] flex items-center justify-center hover:brightness-95"><Phone className="w-4 h-4 lg:w-3.5 lg:h-3.5" /></a>
        )}
        {wa && (
          <a href={wa} target="_blank" rel="noreferrer" onClick={e => { e.stopPropagation(); onContact("whatsapp"); }} aria-label={`WhatsApp ${lead.name}`}
            className="w-9 h-9 lg:w-7 lg:h-7 flex-shrink-0 rounded-full bg-[#E2F4EA] text-[#1F8A5B] flex items-center justify-center hover:brightness-95"><MessageCircle className="w-4 h-4 lg:w-3.5 lg:h-3.5" /></a>
        )}
        </span>
      </div>
      {lead.lastContactAt
        ? <p className="mt-2 text-[11px] text-[#A29DB3]">Last talked {ago(lead.lastContactAt)}</p>
        : <p className={cn("mt-2 text-[11px]", fresh ? "text-[#C2304F] font-semibold" : "text-[#A29DB3]")}>Came {cameAgo(lead.createdAt, now)}</p>}
    </div>
  );
}

/** How many cards a column shows before the rest go into a pile. */
const PILE = 6;

/** The rest of a long column, tucked under like a stack of cards. One tap opens them. */
function Pile({ count, onOpen }: { count: number; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} aria-label={`Show ${count} more leads`} className="group relative block w-full pt-0 pb-3 outline-none">
      <span aria-hidden className="absolute inset-x-5 bottom-0 h-6 rounded-[14px] bg-white/70 shadow-[0_1px_3px_rgba(23,21,31,0.10)]" />
      <span aria-hidden className="absolute inset-x-2.5 bottom-1.5 h-8 rounded-[15px] bg-white/90 shadow-[0_1px_3px_rgba(23,21,31,0.10)]" />
      <span className={cn("relative h-11 rounded-[16px] bg-white px-3.5 flex items-center gap-2 text-[13px] font-bold text-[#17151F] group-hover:-translate-y-px transition-transform group-focus-visible:ring-2 group-focus-visible:ring-[#7D5CEF]", CARD_SHADOW)}>
        <span className="h-6 min-w-6 px-1.5 rounded-full bg-[#EEE8FD] text-[#5B3FD0] text-[12px] inline-flex items-center justify-center">+{count}</span>
        more
        <span className="flex-1" />
        <span className="text-[12px] font-semibold text-[#6B6680] inline-flex items-center gap-0.5">Show all<ChevronDown className="w-3.5 h-3.5" /></span>
      </span>
    </button>
  );
}

function Insights({ stats }: { stats: LeadStats }) {
  const maxSrc = Math.max(1, ...stats.sources.map(s => s.total));
  const maxLost = Math.max(1, ...stats.lostReasons.map(s => s.count));
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
      <div className={cn("bg-white rounded-[20px] p-5", CARD_SHADOW)}>
        <p className="text-[15px] font-bold text-[#17151F]">Where leads come from</p>
        <p className="text-[12.5px] text-[#6B6680] mb-4">How many came, and how many booked</p>
        {stats.sources.length === 0 && <p className="text-[13px] text-[#A29DB3]">No leads yet.</p>}
        <ul className="space-y-3">
          {stats.sources.map(s => (
            <li key={s.source}>
              <div className="flex items-baseline justify-between text-[13px]">
                <span className="font-semibold text-[#17151F]">{sourceLabel(s.source)}</span>
                <span className="text-[#6B6680] tabular-nums">{s.total} lead{s.total > 1 ? "s" : ""} · <b className="text-[#1F8A5B]">{s.won} booked</b></span>
              </div>
              <div className="mt-1.5 h-2 rounded-full bg-[#F5F3FA] overflow-hidden flex">
                <span className="h-full bg-[#1F8A5B]" style={{ width: `${(s.won / maxSrc) * 100}%` }} />
                <span className="h-full bg-[#C9BCF7]" style={{ width: `${((s.total - s.won) / maxSrc) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      </div>
      <div className={cn("bg-white rounded-[20px] p-5", CARD_SHADOW)}>
        <p className="text-[15px] font-bold text-[#17151F]">Why leads were lost</p>
        <p className="text-[12.5px] text-[#6B6680] mb-4">Fix the top reason and win more</p>
        {stats.lostReasons.length === 0 && <p className="text-[13px] text-[#A29DB3]">Nothing lost yet. 🎉</p>}
        <ul className="space-y-3">
          {stats.lostReasons.map(r => (
            <li key={r.reason}>
              <div className="flex items-baseline justify-between text-[13px]">
                <span className="font-semibold text-[#17151F]">{lostLabel(r.reason)}</span>
                <span className="text-[#6B6680] tabular-nums">{r.count}</span>
              </div>
              <div className="mt-1.5 h-2 rounded-full bg-[#F5F3FA] overflow-hidden">
                <span className="block h-full bg-[#C2304F]/70 rounded-full" style={{ width: `${(r.count / maxLost) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function LeadsBoard() {
  const router = useRouter();
  const params = useSearchParams();
  /** The board as it was last loaded, with a move that is being saved already in it. */
  const [board, setBoard] = useState<Board | null>(null);
  const leads = board?.leads ?? NO_LEADS, stats = board?.stats ?? null, hidden = board?.hidden ?? { booked: 0, lost: 0 }, older = !!board?.older;
  const setLeads = useCallback((next: (ls: Lead[]) => Lead[]) => setBoard(b => (b ? { ...b, leads: next(b.leads) } : b)), []);
  /** The last time it was asked for, it did not come. */
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "due">("all");
  const [source, setSource] = useState("");
  const [mobileStage, setMobileStage] = useState<LeadStage>("new");
  // On a phone one stage shows at a time: start on the first one that has leads, not on an empty "New".
  const pickedStage = useRef(false);
  const [drawer, setDrawer] = useState<{ open: boolean; lead: Lead | null }>({ open: false, lead: null });
  const [workTypes, setWorkTypes] = useState<string[]>([]);
  const [showInsights, setShowInsights] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<{ stage: LeadStage; index: number } | null>(null);
  const [lostAsk, setLostAsk] = useState<{ id: string; at: Place } | null>(null);
  /** Dropped on Booked without a program: book it now, or only mark it. */
  const [bookAsk, setBookAsk] = useState<{ id: string; at: Place } | null>(null);
  /** The last move, for a few seconds: one tap puts it back. */
  const [undo, setUndo] = useState<{ id: string; text: string } | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Long columns show the first few cards; the rest wait in a pile. */
  const [openCols, setOpenCols] = useState<Set<LeadStage>>(new Set());
  /** Booked and Lost sit as slim rails so the open stages fit the screen (Faisal 12-DEC-2026); a click opens one. */
  const [railOpen, setRailOpen] = useState<Set<LeadStage>>(new Set());
  /** Booked / Lost older than 30 days stay off the board until asked for. */
  const wantOlder = useRef(false);
  const [olderComing, setOlderComing] = useState(false);
  const colRefs = useRef<Record<string, HTMLDivElement | null>>({});

  /** Leads that came since the studio last opened this page: marked "New" for this visit. */
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  /** One question at a time: only the answer to the newest one is shown. */
  const asking = useRef<AbortController | null>(null);
  /** The list exactly as the server gave it. */
  const given = useRef<Lead[]>([]);
  /** Saves on their way. An answer asked for before or during one does not know it yet, so it is dropped; the last save asks again. */
  const saves = useRef(0), line = useRef<Promise<unknown>>(Promise.resolve()), undone = useRef(false);
  const load = useCallback(async () => {
    if (saves.current) return;
    asking.current?.abort();
    const mine = new AbortController();
    asking.current = mine;
    const { data } = await askFor(`${API}/leads${wantOlder.current ? "?older=1" : ""}`, readBoard, mine);
    if (asking.current !== mine) return;
    asking.current = null; setOlderComing(false); setFailed(!data);
    if (!data) return;
    given.current = data.leads; setBoard(data);
    const unseen = data.leads.filter(l => !l.seenAt).map(l => l.id);
    if (unseen.length) { setFresh(f => new Set([...f, ...unseen])); markLeadsSeen(); }
  }, []);
  /** Saves go one after the other, in the order they were made; then the board is asked for again. */
  const save = useCallback(async (url: string, init: RequestInit) => {
    saves.current++; asking.current?.abort(); asking.current = null;
    const mine = line.current.then(() => apiFetch(url, init).catch(() => null));
    line.current = mine;
    const r = await mine;
    if (!r?.ok) undone.current = true;
    if (!--saves.current) {
      // One of them was refused: nothing stays where it only was meant to go.
      if (undone.current) { undone.current = false; setLeads(() => given.current); }
      void load();
    }
    return r;
  }, [load, setLeads]);
  const showOlder = (on: boolean) => { wantOlder.current = on; setOlderComing(true); void load(); };
  // "Came … ago": every second while a lead is under a minute old, else every half minute. New leads come in by themselves.
  const [now, setNow] = useState(() => Date.now());
  const youngest = leads.reduce((m, l) => Math.max(m, new Date(l.createdAt).getTime()), 0);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), now - youngest < 60_000 ? 1000 : 30_000);
    return () => clearInterval(t);
  }, [now, youngest]);
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === "visible" && !asking.current) load(); }, 60_000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => { void load(); return () => { asking.current?.abort(); asking.current = null; }; }, [load]);
  useEffect(() => {
    apiFetch(`${API}/companies/settings`).then(r => (r.ok ? r.json() : null)).then(d => {
      if (d?.workTypes) setWorkTypes((d.workTypes as { name?: string; active?: boolean }[]).filter(w => w.active !== false && w.name).map(w => w.name!));
    }).catch(() => {});
  }, []);

  // Opening a lead takes it off "Waiting on you" on Home.
  useEffect(() => {
    const l = drawer.lead;
    if (!drawer.open || !l || l.openedAt) return;
    apiFetch(`${API}/leads/${l.id}/opened`, { method: "POST" })
      .then(r => { if (r.ok) { const at = new Date().toISOString(); setLeads(ls => ls.map(x => (x.id === l.id ? { ...x, openedAt: at } : x))); } })
      .catch(() => {});
  }, [drawer.open, drawer.lead, setLeads]);

  /** A lead asked for by its link: on its way, not there any more, or it did not load. */
  const [linked, setLinked] = useState<{ id: string; state: "loading" | "missing" | "error" } | null>(null);
  const linkAsk = useRef<AbortController | null>(null);
  const openId = params.get("open"), isNewLink = !!params.get("new");
  const offLink = useCallback(() => { linkAsk.current?.abort(); linkAsk.current = null; setLinked(null); }, []);
  /** Opening a lead (or a new one) by hand ends a link that is still on its way. */
  const show = useCallback((lead: Lead | null) => {
    offLink(); setDrawer({ open: true, lead });
    if (openId) router.replace("/leads", { scroll: false });
  }, [offLink, openId, router]);
  /** Exactly the lead of the link, whether the board has it or not (booked or lost long ago, or the board did not load). */
  const openLink = useCallback(async (id: string) => {
    linkAsk.current?.abort(); linkAsk.current = null;
    const here = saves.current ? undefined : given.current.find(x => x.id === id);
    if (here) { setLinked(null); setDrawer({ open: true, lead: here }); router.replace("/leads", { scroll: false }); return; }
    const mine = new AbortController();
    linkAsk.current = mine; setLinked({ id, state: "loading" });
    const { data, status } = await askFor(`${API}/leads/${encodeURIComponent(id)}`, readLead, mine);
    if (linkAsk.current !== mine) return;
    linkAsk.current = null;
    if (data?.id !== id) { setLinked({ id, state: status === 404 ? "missing" : "error" }); return; }
    setLinked(null); setDrawer({ open: true, lead: data }); router.replace("/leads", { scroll: false });
  }, [router]);
  // ?open=<leadId> (from notifications, search and other pages) and ?new=1
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (isNewLink) { offLink(); setDrawer({ open: true, lead: null }); router.replace("/leads", { scroll: false }); return; }
    if (openId) void openLink(openId);
  }, [openId, isNewLink, openLink, offLink, router]);
  useEffect(() => () => { linkAsk.current?.abort(); linkAsk.current = null; }, []);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    const end = new Date(); end.setHours(23, 59, 59, 999);
    return leads.filter(l =>
      (!q || [l.name, l.phone, l.email, l.eventType, l.venue].some(v => v?.toLowerCase().includes(q))) &&
      (!source || (l.source || "other") === source) &&
      (filter === "all" || (l.followUpAt && new Date(l.followUpAt) <= end && l.stage !== "booked" && l.stage !== "lost")));
  }, [leads, search, source, filter]);

  const byStage = useMemo(() => {
    const m = Object.fromEntries(STAGES.map(s => [s.key, [] as Lead[]])) as Record<LeadStage, Lead[]>;
    for (const l of shown) (m[l.stage] ?? m.new).push(l);
    return m;
  }, [shown]);
  useEffect(() => {
    if (pickedStage.current || !leads.length) return;
    pickedStage.current = true;
    const first = STAGES.find(s => s.key !== "lost" && byStage[s.key].length > 0);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (first) setMobileStage(first.key);
  }, [leads.length, byStage]);

  async function move(id: string, stage: LeadStage, at: Place, lostReason?: string, sure = false) {
    const lead = leads.find(l => l.id === id);
    if (!lead) return;
    const changes = stage !== lead.stage;
    // A lead with a program stays in Booked: the program decides, not a slip of the hand.
    if (changes && lead.booking) { notify(`${lead.name} has a program. Cancel the program to open the lead again.`, { error: true }); return; }
    if (stage === "lost" && changes && !lostReason) { setLostAsk({ id, at }); return; }
    if (stage === "booked" && changes && !sure) { setBookAsk({ id, at }); return; }
    // Optimistic: place it, then save
    setLeads(prev => {
      const rest = prev.filter(l => l.id !== id);
      const col = rest.filter(l => l.stage === stage).sort((a, b) => a.position - b.position);
      const moved = { ...lead, stage, ...(lostReason ? { lostReason } : {}) };
      col.splice(placeIn(col.map(l => l.id), at), 0, moved);
      const pos = new Map(col.map((l, i) => [l.id, i]));
      return [...rest.filter(l => l.stage !== stage), ...col].map(l => (pos.has(l.id) ? { ...l, position: pos.get(l.id)! } : l));
    });
    const r = await save(`${API}/leads/${id}/move`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stage, position: at.index, ...(at.afterId ? { afterId: at.afterId } : {}), ...(at.beforeId ? { beforeId: at.beforeId } : {}), ...(lostReason ? { lostReason } : {}) }),
    });
    if (!r?.ok) {
      const d = await r?.json().catch(() => null);
      notify((typeof d?.message === "string" && d.message) || "Couldn't move it — try again", { error: true });
    } else if (changes) {
      if (undoTimer.current) clearTimeout(undoTimer.current);
      setUndo({ id, text: `${lead.name} moved to ${stageOf(stage).label}` });
      undoTimer.current = setTimeout(() => setUndo(null), 10_000);
    }
  }

  /** Call / WhatsApp tapped on a card: logged, and a New lead becomes Contacted — no dragging needed. */
  async function contact(lead: Lead, kind: "call" | "whatsapp") {
    if (lead.stage === "booked" || lead.stage === "lost" || recentlyLogged(lead, kind)) return;
    const r = await save(`${API}/leads/${lead.id}/activity`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind }),
    });
    if (r?.ok && lead.stage === "new") notify(`${lead.name} → Contacted`);
  }

  async function undoMove() {
    const u = undo;
    if (!u) return;
    if (undoTimer.current) clearTimeout(undoTimer.current);
    setUndo(null);
    const r = await save(`${API}/leads/${u.id}/undo`, { method: "POST" });
    notify(r?.ok ? "Put back where it was" : "Couldn't undo — move it back by hand", r?.ok ? undefined : { error: true });
  }

  /** Between which of the cards on the screen it was let go. */
  function dropPlace(stage: LeadStage, clientY: number): Place {
    const col = colRefs.current[stage];
    if (!col) return { index: 0 };
    const cards = [...col.querySelectorAll<HTMLElement>("[data-lead]")].filter(c => c.dataset.lead !== dragId);
    const i = cards.findIndex(c => { const r = c.getBoundingClientRect(); return clientY < r.top + r.height / 2; });
    const index = i === -1 ? cards.length : i;
    return { index, afterId: cards[index - 1]?.dataset.lead, beforeId: cards[index]?.dataset.lead };
  }

  const openNew = () => show(null), bookLead = bookAsk && leads.find(l => l.id === bookAsk.id);
  const mobilePiled = !openCols.has(mobileStage) && !search.trim() && byStage[mobileStage].length > PILE + 1;
  const st = stats;

  return (
    <div>
      <PageHeader icon={Target} color="violet" title="Leads"
        sub={st ? `${st.open} open · ${fmtMoney(st.openValue)} in the pipeline` : "People who asked about a shoot"}>
        <SearchField className="flex-1 min-w-0 sm:w-60 sm:flex-none" value={search} onChange={setSearch} placeholder="Search leads" />
        <MainButton onClick={openNew} icon={Plus}>Add lead</MainButton>
      </PageHeader>

      {st && leads.length > 0 && (
        <>
          {/* Phone: one slim row, so the lists start near the top (Leads audit round 4) */}
          <div className="lg:hidden grid grid-cols-4 gap-1.5 mb-4">
            {[
              { k: "pipe", label: "Pipeline", value: fmtMoneyShort(st.openValue), tone: "text-[#5B3FD0]" },
              { k: "due", label: "Follow up", value: String(st.followUpsDue), tone: st.overdue ? "text-[#C2304F]" : "text-[#9E3A8C]" },
              { k: "win", label: "Win rate", value: st.winRate == null ? "—" : `${st.winRate}%`, tone: "text-[#1F8A5B]" },
              { k: "new", label: "New / wk", value: String(st.newThisWeek), tone: "text-[#1F5C99]" },
            ].map(t => (
              <button key={t.k} type="button" aria-label={t.label}
                onClick={t.k === "due" ? () => setFilter(f => (f === "due" ? "all" : "due")) : undefined}
                className={cn("text-left bg-white rounded-[14px] px-2.5 py-2 min-w-0", filter === "due" && t.k === "due" && "ring-2 ring-[#B4690E]")}>
                <p className="text-[11px] font-semibold text-[#6B6680] truncate">{t.label}</p>
                <p className={cn("text-[15px] font-extrabold tabular-nums truncate mt-0.5", t.tone)}>{t.value}</p>
              </button>
            ))}
          </div>
          <div className="hidden lg:grid grid-cols-4 gap-3 mb-5">
            <StatCard icon={Wallet} color="violet" label="In the pipeline" value={fmtMoneyShort(st.openValue)} sub={`${st.open} open lead${st.open === 1 ? "" : "s"}`} />
            <button type="button" onClick={() => setFilter(f => (f === "due" ? "all" : "due"))} className={cn("text-left rounded-[20px] transition-shadow", filter === "due" && "ring-2 ring-[#B4690E]")}>
              <StatCard icon={BellRing} color={st.overdue ? "red" : "orchid"} label="Follow up" value={st.followUpsDue}
                sub={st.overdue ? `${st.overdue} overdue` : filter === "due" ? "Showing these only" : "Tap to see them"} />
            </button>
            <StatCard icon={Trophy} color="green" label="Win rate" value={st.winRate == null ? "—" : `${st.winRate}%`} sub={`${st.won} booked · ${st.lost} lost`} />
            <StatCard icon={Sparkles} color="blue" label="New this week" value={st.newThisWeek} sub={st.sources[0] ? `Most from ${sourceLabel(st.sources[0].source)}` : undefined} />
          </div>
        </>
      )}

      {leads.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto -mx-1 px-1 pb-1 mb-4 [scrollbar-width:none]">
          <button type="button" onClick={() => { setSource(""); setFilter("all"); }}
            className={cn("h-8 px-3.5 rounded-full text-[13px] font-semibold whitespace-nowrap", !source && filter === "all" ? "bg-[#17151F] text-white" : "bg-white text-[#4A4658]")}>All</button>
          {(st?.sources ?? []).map(s => (
            <button key={s.source} type="button" onClick={() => setSource(source === s.source ? "" : s.source)}
              className={cn("h-8 px-3.5 rounded-full text-[13px] font-semibold whitespace-nowrap", source === s.source ? "bg-[#17151F] text-white" : "bg-white text-[#4A4658]")}>
              {sourceLabel(s.source)} <span className="opacity-60">{s.total}</span>
            </button>
          ))}
          <span className="flex-1" />
          <button type="button" onClick={() => setShowInsights(v => !v)}
            className={cn("h-8 px-3.5 rounded-full text-[13px] font-semibold whitespace-nowrap inline-flex items-center gap-1.5", showInsights ? "bg-[#7D5CEF] text-white" : "bg-white text-[#5B3FD0]")}>
            <BarChart3 className="w-3.5 h-3.5" />Insights
          </button>
        </div>
      )}

      {showInsights && st && <Insights stats={st} />}

      {failed && board && (
        <div className="mb-4 bg-white rounded-[20px]"><NotLoaded what="The newest leads did not load. This board may be out of date." onRetry={load} className="py-5" /></div>
      )}

      {!board && failed ? (
        <div className="bg-white rounded-[20px]"><NotLoaded what="Your leads did not load." onRetry={() => { setFailed(false); void load(); }} className="py-14" /></div>
      ) : !board ? (
        <div role="status" aria-label="Loading leads" className="flex gap-3 overflow-hidden">{STAGES.slice(0, 5).map(s => <div key={s.key} className="flex-1 basis-0 min-w-[164px] h-64 rounded-[20px] bg-white/60 animate-pulse flex-shrink-0" />)}</div>
      ) : leads.length === 0 ? (
        <EmptyState icon={Target} title="No leads yet"
          text="When someone asks about a shoot — on Facebook, WhatsApp or a call — add them here. Follow up on time and turn them into bookings."
          action={<MainButton onClick={openNew} icon={Plus}>Add your first lead</MainButton>} />
      ) : (
        <>
          {/* Phone: one column at a time */}
          <div className="lg:hidden">
            <div role="tablist" aria-label="Stage" className="flex gap-1.5 overflow-x-auto -mx-1 px-1 pb-1 mb-3 [scrollbar-width:none]">
              {STAGES.map(s => (
                <button key={s.key} type="button" role="tab" aria-selected={mobileStage === s.key} onClick={() => setMobileStage(s.key)}
                  className={cn("h-9 px-3.5 rounded-full text-[13px] font-semibold whitespace-nowrap inline-flex items-center gap-1.5",
                    mobileStage === s.key ? "text-white" : "bg-white text-[#4A4658]")}
                  style={mobileStage === s.key ? { background: s.color } : undefined}>
                  {s.label}<span className="opacity-70">{byStage[s.key].length}</span>
                </button>
              ))}
            </div>
            {stats?.perStage[mobileStage]?.value ? <p className="px-1 mb-2 text-[12.5px] text-[#6B6680]">{fmtMoney(stats.perStage[mobileStage].value)} in {stageOf(mobileStage).label.toLowerCase()}</p> : null}
            <div className="space-y-2.5">
              {byStage[mobileStage].length === 0 && <p className="text-center text-[13px] text-[#A29DB3] py-10">Nothing here.</p>}
              {(mobilePiled ? byStage[mobileStage].slice(0, PILE) : byStage[mobileStage]).map(l => (
                <LeadCard onContact={k => contact(l, k)} key={l.id} lead={l} fresh={fresh.has(l.id)} now={now} dragging={false} onDragStart={e => e.preventDefault()} onOpen={() => show(l)} />
              ))}
              {mobilePiled && <Pile count={byStage[mobileStage].length - PILE} onOpen={() => setOpenCols(c => new Set(c).add(mobileStage))} />}
              {((mobileStage === "booked" && hidden.booked > 0) || (mobileStage === "lost" && hidden.lost > 0) || (older && (mobileStage === "booked" || mobileStage === "lost"))) && (
                <button type="button" disabled={olderComing} onClick={() => showOlder(!older)} className="w-full h-10 rounded-[14px] bg-white text-[13px] font-semibold text-[#6B6680]">
                  {olderComing ? "Loading…" : older ? "Hide older than 30 days" : `Show ${mobileStage === "booked" ? hidden.booked : hidden.lost} older`}
                </button>
              )}
            </div>
          </div>

          {/* Desktop: the board */}
          <div id="lead-board" className="hidden lg:flex gap-2.5 overflow-x-auto pb-4 relative -mx-1 px-1 items-start">
            {STAGES.map(s => {
              const list = byStage[s.key];
              const value = list.reduce((n, l) => n + money(l.booking?.grandTotal ?? l.quote?.grandTotal ?? l.budget), 0);
              const isOver = over?.stage === s.key;
              const piled = !openCols.has(s.key) && !search.trim() && list.length > PILE + 1;
              const cards = piled ? list.slice(0, PILE) : list;
              const gone = s.key === "booked" ? hidden.booked : s.key === "lost" ? hidden.lost : 0;
              const side = s.key === "booked" || s.key === "lost";
              const isRail = side && !railOpen.has(s.key);
              const body = (
                isRail ? (
                  <button key={s.key} type="button" aria-label={`${s.label}: ${list.length}. Open the column`}
                    onClick={() => { setRailOpen(r => new Set(r).add(s.key)); window.setTimeout(() => { const col = document.getElementById(`lead-col-${s.key}`), board = document.getElementById("lead-board"); if (col && board) board.scrollTo({ left: col.offsetLeft + col.offsetWidth - board.clientWidth + 8, behavior: "smooth" }); }, 320); }}
                    onDragOver={e => { if (!dragId) return; e.preventDefault(); if (over?.stage !== s.key) setOver({ stage: s.key, index: 0 }); }}
                    onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(o => (o?.stage === s.key ? null : o)); }}
                    onDrop={e => { e.preventDefault(); const id = dragId; setDragId(null); setOver(null); if (id) void move(id, s.key, { index: 0 }); }}
                    className={cn("w-14 h-full min-h-[220px] rounded-[20px] py-3 flex flex-col items-center gap-2 transition-colors hover:bg-[#E6E2EE]", isOver ? "bg-[#EEE8FD] ring-2 ring-[#7D5CEF]" : "bg-[#EFEDF5]")}>
                    <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: s.color }} />
                    <span className="text-[12px] font-semibold text-[#6B6680] bg-white rounded-full px-1.5 min-w-[20px] text-center">{list.length}</span>
                    <span className="text-[13.5px] font-bold text-[#17151F] [writing-mode:vertical-rl] rotate-180 whitespace-nowrap">{s.label}{value > 0 ? ` · ${fmtMoneyShort(value)}` : ""}</span>
                  </button>
                ) :
                <div key={s.key} id={side ? undefined : `lead-col-${s.key}`} className={cn("rounded-[20px] p-2 transition-colors", side ? "w-[264px]" : "flex-1 basis-0 min-w-[164px]", isOver ? "bg-[#EEE8FD]" : "bg-[#EFEDF5]")}
                  onDragOver={e => { if (!dragId) return; e.preventDefault(); const { index } = dropPlace(s.key, e.clientY); if (over?.stage !== s.key || over.index !== index) setOver({ stage: s.key, index }); }}
                  onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(o => (o?.stage === s.key ? null : o)); }}
                  onDrop={e => {
                    e.preventDefault(); const id = dragId; let at = dropPlace(s.key, e.clientY); setDragId(null); setOver(null);
                    // Dropped under the last card of a piled column: goes on top, so it doesn't vanish into the pile.
                    const rest = cards.filter(l => l.id !== id);
                    if (piled && at.index >= rest.length) at = { index: 0, beforeId: rest[0]?.id };
                    if (id) void move(id, s.key, at);
                  }}>
                  <div className="flex items-center gap-2 px-2 pt-1.5 pb-2.5">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ background: s.color }} />
                    <p className="text-[13.5px] font-bold text-[#17151F]">{s.label}</p>
                    <span className="text-[12px] font-semibold text-[#6B6680] bg-white rounded-full px-1.5 min-w-[20px] text-center">{list.length}</span>
                    <span className="flex-1" />
                    {value > 0 && <span className="text-[12px] font-semibold text-[#6B6680] tabular-nums">{fmtMoneyShort(value)}</span>}
                    {(s.key === "booked" || s.key === "lost") && (
                      <button type="button" aria-label={`Fold ${s.label}`} onClick={() => setRailOpen(r => { const n = new Set(r); n.delete(s.key); return n; })}
                        className="w-7 h-7 -mr-1 rounded-full inline-flex items-center justify-center text-[#6B6680] hover:bg-white"><ChevronLeft className="w-4 h-4 rotate-180" /></button>
                    )}
                  </div>
                  <div ref={el => { colRefs.current[s.key] = el; }} className="space-y-2 min-h-[80px]">
                    {cards.map((l, i) => (
                      <div key={l.id}>
                        {isOver && over!.index === i && dragId !== l.id && <div className="h-1 rounded-full bg-[#7D5CEF] mb-2" />}
                        <LeadCard onContact={k => contact(l, k)} lead={l} fresh={fresh.has(l.id)} now={now} dragging={dragId === l.id}
                          onDragStart={e => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", l.id); setDragId(l.id); }}
                          onOpen={() => show(l)} />
                      </div>
                    ))}
                    {isOver && over!.index >= cards.filter(l => l.id !== dragId).length && <div className="h-1 rounded-full bg-[#7D5CEF]" />}
                    {piled && <Pile count={list.length - PILE} onOpen={() => setOpenCols(c => new Set(c).add(s.key))} />}
                    {!piled && openCols.has(s.key) && list.length > PILE + 1 && (
                      <button type="button" onClick={() => setOpenCols(c => { const n = new Set(c); n.delete(s.key); return n; })}
                        className="w-full h-9 rounded-[14px] text-[12.5px] font-semibold text-[#6B6680] hover:bg-white/70 inline-flex items-center justify-center gap-1"><ChevronUp className="w-3.5 h-3.5" />Show fewer</button>
                    )}
                    {(gone > 0 || (older && (s.key === "booked" || s.key === "lost"))) && (
                      <button type="button" disabled={olderComing} onClick={() => showOlder(!older)}
                        className="w-full h-9 rounded-[14px] text-[12.5px] font-semibold text-[#6B6680] hover:bg-white/70">
                        {olderComing ? "Loading…" : older ? "Hide older than 30 days" : `Show ${gone} older`}
                      </button>
                    )}
                    {s.key === "new" && (
                      <button type="button" onClick={openNew}
                        className="w-full h-10 rounded-[14px] border-2 border-dashed border-[#D9D3EA] text-[13px] font-semibold text-[#6B6680] hover:border-[#7D5CEF] hover:text-[#5B3FD0] inline-flex items-center justify-center gap-1.5">
                        <Plus className="w-4 h-4" />Add lead
                      </button>
                    )}
                    {list.length === 0 && s.key !== "new" && <p className="text-center text-[12px] text-[#A29DB3] py-6">Drag a lead here</p>}
                  </div>
                </div>
              );
              if (!side) return body;
              // Booked / Lost open and fold with a soft width animation (Faisal 12-DEC-2026); the content fades in.
              return (
                <div key={s.key} id={`lead-col-${s.key}`}
                  className={cn("flex-shrink-0 self-stretch overflow-hidden transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none", isRail ? "w-14" : "w-[264px]")}>
                  <div key={isRail ? "rail" : "open"} className={cn("sp-fade-in", isRail ? "h-full" : "w-[264px]")}>{body}</div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {lostAsk && (
        <>
          <div className="fixed inset-0 z-[60] bg-black/25" onClick={() => setLostAsk(null)} />
          <div role="dialog" aria-modal="true" aria-label="Why was it lost?"
            className="fixed z-[70] left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[calc(100%-32px)] max-w-sm bg-white rounded-[22px] p-5 shadow-2xl">
            <p className="text-[17px] font-bold text-[#17151F]">Why was it lost?</p>
            <p className="text-[13px] text-[#6B6680] mt-0.5 mb-4">This shows in Insights, so you can win more next time.</p>
            <div className="grid gap-2">
              {LOST_REASONS.map(r => (
                <button key={r.value} type="button" onClick={() => { const a = lostAsk; setLostAsk(null); void move(a.id, "lost", a.at, r.value); }}
                  className="h-11 rounded-[14px] bg-[#F5F3FA] hover:bg-[#EEEBF4] text-[14px] font-semibold text-[#17151F] text-left px-4">{r.label}</button>
              ))}
            </div>
            <button type="button" onClick={() => setLostAsk(null)} className="mt-3 w-full h-10 text-[13px] font-semibold text-[#6B6680]">Cancel</button>
          </div>
        </>
      )}

      {bookAsk && bookLead && (
        <>
          <div className="fixed inset-0 z-[60] bg-black/25" onClick={() => setBookAsk(null)} />
          <div role="dialog" aria-modal="true" aria-label="Book this lead?"
            className="fixed z-[70] left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[calc(100%-32px)] max-w-sm bg-white rounded-[22px] p-5 shadow-2xl">
            <p className="text-[17px] font-bold text-[#17151F]">{bookLead.name} said yes?</p>
            <p className="text-[13px] text-[#6B6680] mt-0.5 mb-4">Book the program and this lead moves to Booked by itself, with the real amount.</p>
            <div className="grid gap-2">
              <button type="button" onClick={() => { setBookAsk(null); show(bookLead); }}
                className="h-11 rounded-[14px] bg-[#1F8A5B] hover:bg-[#19744C] text-white text-[14px] font-semibold inline-flex items-center justify-center gap-2"><Camera className="w-4 h-4" />Open the lead to book the program</button>
              <button type="button" onClick={() => { const a = bookAsk; setBookAsk(null); void move(a.id, "booked", a.at, undefined, true); }}
                className="h-11 rounded-[14px] bg-[#F5F3FA] hover:bg-[#EEEBF4] text-[14px] font-semibold text-[#17151F]">Only mark as booked</button>
            </div>
            <button type="button" onClick={() => setBookAsk(null)} className="mt-3 w-full h-10 text-[13px] font-semibold text-[#6B6680]">Cancel</button>
          </div>
        </>
      )}

      {undo && (
        <div role="status" className="fixed z-[55] left-1/2 -translate-x-1/2 bottom-[calc(env(safe-area-inset-bottom)+88px)] lg:bottom-8 max-w-[calc(100%-32px)] h-12 pl-4 pr-1.5 rounded-full bg-[#17151F] text-white shadow-2xl flex items-center gap-3">
          <span className="text-[13.5px] font-semibold truncate">{undo.text}</span>
          <button type="button" onClick={undoMove} className="h-9 px-3.5 rounded-full bg-white text-[#17151F] text-[13px] font-bold inline-flex items-center gap-1.5 flex-shrink-0"><Undo2 className="w-4 h-4" />Undo</button>
        </div>
      )}

      {linked && (linked.state === "loading" ? (
        <div role="status" className="fixed z-[55] left-1/2 -translate-x-1/2 bottom-[calc(env(safe-area-inset-bottom)+88px)] lg:bottom-8 h-12 px-5 rounded-full bg-[#17151F] text-white shadow-2xl flex items-center gap-2.5 text-[13.5px] font-semibold whitespace-nowrap"><Loader2 className="w-4 h-4 animate-spin" />Opening the lead…</div>
      ) : (
        <>
          <div className="fixed inset-0 z-[60] bg-black/25" onClick={() => { offLink(); router.replace("/leads", { scroll: false }); }} />
          <div role="alertdialog" aria-modal="true" aria-label={linked.state === "missing" ? "Lead not found" : "The lead did not load"}
            className="fixed z-[70] left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[calc(100%-32px)] max-w-sm bg-white rounded-[22px] p-5 shadow-2xl">
            <p className="text-[17px] font-bold text-[#17151F]">{linked.state === "missing" ? "Lead not found" : "The lead did not load"}</p>
            <p className="text-[13px] text-[#6B6680] mt-0.5 mb-4">{linked.state === "missing" ? "It may have been deleted." : "Check your internet and try again."}</p>
            <div className="grid gap-2">
              {linked.state === "error" && <button type="button" autoFocus onClick={() => void openLink(linked.id)} className="h-11 rounded-[14px] bg-[#7D5CEF] hover:bg-[#6143CF] text-white text-[14px] font-semibold">Try again</button>}
              <button type="button" onClick={() => { offLink(); router.replace("/leads", { scroll: false }); }} className="h-11 rounded-[14px] bg-[#F5F3FA] hover:bg-[#EEEBF4] text-[14px] font-semibold text-[#17151F]">See all leads</button>
            </div>
          </div>
        </>
      ))}

      <LeadDrawer open={drawer.open} lead={drawer.lead} workTypes={workTypes}
        onClose={() => setDrawer({ open: false, lead: null })}
        onSaved={() => { load(); }} />
    </div>
  );
}

export default function LeadsPage() {
  return <Suspense><LeadsBoard /></Suspense>;
}
