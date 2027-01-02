"use client";

/**
 * The member panel's search and bell (same places as the studio's top bar).
 * Search looks through the member's own programs. The bell lists the notices kept for this person:
 * new work and changes to their programs (chat has its own badge).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Popover } from "radix-ui";
import { Bell, Camera, CheckCheck, Loader2, Search, X } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { timeAgo } from "@/lib/notifications";
import { Tile, SearchGlyph } from "@/components/ui/apple";
import { NotFresh } from "@/components/ui/section-state";
import { notify } from "@/components/feedback";

// ─── Search ──────────────────────────────────────────────────────────────────

type Program = {
  id: string; bookingNumber?: string | null; eventName?: string | null; eventDate?: string | null; venue?: string | null; status?: string | null;
  client?: { firstName?: string | null; lastName?: string | null } | null; program?: { name?: string | null } | null;
};

const day = (d?: string | null) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");
const clientOf = (p: Program) => [p.client?.firstName, p.client?.lastName].filter(Boolean).join(" ");

/** `bar` = the wide field on a computer; `icon` = a round button on phones that opens the field over the top bar. */
export function MemberSearch({ variant }: { variant: "bar" | "icon" }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState(false);
  const [all, setAll] = useState<Program[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [at, setAt] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  // The member's programs are read once, the first time the field is used.
  const load = useCallback(() => {
    if (all) return;
    setFailed(false);
    apiFetch(`${API}/member/programs?limit=200&status=all`).then(r => (r.ok ? r.json() : Promise.reject())).then(d => setAll(Array.isArray(d?.data) ? d.data : [])).catch(() => setFailed(true));
  }, [all]);

  const hits = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t || !all) return [];
    return all.filter(p => [p.eventName, p.bookingNumber, p.venue, clientOf(p), p.program?.name, day(p.eventDate)].filter(Boolean).join(" ").toLowerCase().includes(t)).slice(0, 8);
  }, [q, all]);

  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", off);
    return () => document.removeEventListener("mousedown", off);
  }, [open]);
  useEffect(() => { if (phone) input.current?.focus(); }, [phone]);

  const close = () => { setOpen(false); setPhone(false); setQ(""); };
  const go = (p: Program) => { close(); router.push(`/member/programs/${p.id}`); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") { close(); (e.target as HTMLElement).blur(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); setAt(i => Math.min(i + 1, hits.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setAt(i => Math.max(i - 1, 0)); }
    else if (e.key === "Enter" && hits[at]) go(hits[at]);
  };

  const typed = q.trim().length > 0;
  const field = (
    <div ref={box} className="relative w-full">
      <div role="search" className="sp-sx sp-sx-plain h-11">
        <SearchGlyph />
        <span className="sp-sx-line" aria-hidden="true" />
        <input ref={input} type="search" role="combobox" aria-label="Search your programs" aria-expanded={open && typed} aria-controls="member-search-list" aria-autocomplete="list"
          value={q} placeholder="Search your programs…" onFocus={() => { load(); setOpen(true); }} onKeyDown={onKey}
          onChange={e => { setQ(e.target.value); setAt(0); setOpen(true); }} />
        {(typed || phone) && (
          <button type="button" onClick={() => { if (typed) { setQ(""); input.current?.focus(); } else close(); }} aria-label={typed ? "Clear" : "Close search"} className="sp-sx-x">
            <X className="w-3 h-3" strokeWidth={2.8} />
          </button>
        )}
      </div>
      {open && typed && (
        <div id="member-search-list" role="listbox" aria-label="Programs" className="absolute left-0 right-0 top-full mt-2 z-50 rounded-[20px] bg-white p-1.5 shadow-[0_24px_60px_-18px_rgba(22,18,40,.35),0_0_0_1px_rgba(22,18,40,.05)] sp-pane-in">
          {!all && !failed && <p className="px-3 py-4 text-[13.5px] text-[#6B6680] inline-flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />Looking…</p>}
          {failed && <p className="px-3 py-4 text-[13.5px] text-[#6B6680]">Could not load your programs. <button type="button" onClick={() => { setAll(null); load(); }} className="font-bold text-[#5B3FD0]">Try again</button></p>}
          {all && !hits.length && <p className="px-3 py-4 text-[13.5px] text-[#6B6680]">No program of yours matches &quot;{q.trim()}&quot;. Try the client&apos;s name, the place or the number.</p>}
          {hits.map((p, i) => (
            <button key={p.id} type="button" role="option" aria-selected={i === at} onMouseEnter={() => setAt(i)} onClick={() => go(p)}
              className={cn("w-full flex items-center gap-3 px-2.5 min-h-[56px] rounded-[14px] text-left", i === at ? "bg-[#F5F3FA]" : "")}>
              <Tile icon={Camera} color="deep" size={34} />
              <span className="min-w-0 flex-1">
                <span className="block text-[14.5px] font-bold text-[#17151F] truncate">{p.eventName || clientOf(p) || p.bookingNumber}</span>
                <span className="block text-[12.5px] text-[#6B6680] truncate">{[clientOf(p), day(p.eventDate), p.bookingNumber].filter(Boolean).join(" · ")}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );

  if (variant === "bar") return <div className="w-full max-w-[420px]">{field}</div>;
  return (
    <>
      <button type="button" onClick={() => { load(); setPhone(true); setOpen(true); }} aria-label="Search your programs"
        className="w-10 h-10 rounded-xl bg-white border border-[#E4E0EC] flex items-center justify-center text-[#4A4658]"><Search className="w-[18px] h-[18px]" /></button>
      {phone && <div className="absolute inset-x-0 top-0 z-30 h-16 px-3 flex items-center bg-[#F7F5FB]">{field}</div>}
    </>
  );
}

// ─── Bell ────────────────────────────────────────────────────────────────────

type Notice = { id: string; title: string; body: string; path: string; read: boolean; createdAt: string };

export function MemberBell() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notice[] | null>(null);
  const [unread, setUnread] = useState(0);
  const [failed, setFailed] = useState(false);

  const [saving, setSaving] = useState(false), [more, setMore] = useState<"no" | "can" | "loading" | "error">("no");
  const turn = useRef(0), had = useRef<Notice[]>([]);
  useEffect(() => { had.current = items ?? []; }, [items]);

  // Only the newest answer counts; one that does not come changes nothing and says so.
  const load = useCallback(() => {
    const mine = ++turn.current;
    void apiFetch(`${API}/member/notifications`).then(r => (r.ok ? r.json() : Promise.reject()))
      .then(d => {
        if (mine !== turn.current) return;
        if (!Array.isArray(d?.items) || typeof d.unread !== "number") return Promise.reject();
        const now = d.items as Notice[], ids = new Set(now.map(n => n.id)), last = now.at(-1);
        // Older ones that were opened stay below the newest, when they join up.
        const kept = last && had.current.some(n => ids.has(n.id)) ? had.current.filter(n => !ids.has(n.id) && n.createdAt <= last.createdAt) : [];
        setItems([...now, ...kept]); if (!kept.length) setMore(d.older ? "can" : "no");
        setUnread(d.unread); setFailed(false);
      })
      .catch(() => { if (mine === turn.current) setFailed(true); });
  }, []);
  const showMore = () => {
    const from = items?.at(-1);
    if (!from || more === "loading") return;
    setMore("loading");
    void apiFetch(`${API}/member/notifications?before=${from.id}`).then(r => (r.ok ? r.json() : Promise.reject()))
      .then(d => { setItems(l => { const have = new Set((l ?? []).map(n => n.id)); return [...(l ?? []), ...(d.items as Notice[]).filter(n => !have.has(n.id))]; }); setMore(d.older ? "can" : "no"); })
      .catch(() => setMore("error"));
  };
  // Looks for new notices by itself: now, every minute, and when the person comes back to the tab.
  useEffect(() => {
    const first = setTimeout(load, 0);
    const every = setInterval(() => { if (document.visibilityState === "visible") load(); }, 60_000);
    const back = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", back);
    return () => { clearTimeout(first); clearInterval(every); document.removeEventListener("visibilitychange", back); };
  }, [load]);

  const read = (ids?: string[]) => {
    const mine = ++turn.current; // a list asked for before this is from before it
    setSaving(true);
    void apiFetch(`${API}/member/notifications/read`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(ids ? { ids } : {}) })
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(d => {
        // Written down: now it shows as read, with the server's own count.
        setItems(list => (list ?? []).map(n => (!ids || ids.includes(n.id) ? { ...n, read: true } : n)));
        if (mine === turn.current && typeof d?.unread === "number") setUnread(d.unread); else load();
      })
      .catch(() => { notify("Not marked as read. Check your internet and try again.", { error: true }); load(); })
      .finally(() => setSaving(false));
  };
  const openOne = (n: Notice) => { if (!n.read) read([n.id]); setOpen(false); router.push(n.path); };

  return (
    <Popover.Root open={open} onOpenChange={o => { setOpen(o); if (o) load(); }}>
      <Popover.Trigger asChild>
        <button type="button" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
          className={cn("relative w-10 h-10 rounded-xl bg-white border flex items-center justify-center transition-colors flex-shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3FD0]/50",
            open ? "border-[#CFC2F8] text-[#5B3FD0]" : "border-[#E4E0EC] text-[#4A4658] hover:text-[#5B3FD0] hover:border-[#E4DCFB]")}>
          <Bell className="w-[18px] h-[18px]" />
          {unread > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#C2304F] text-white text-[10.5px] font-bold flex items-center justify-center ring-2 ring-white tabular-nums">{unread > 9 ? "9+" : unread}</span>
          )}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={10} collisionPadding={12}
          className="z-[60] w-[min(380px,calc(100vw-24px))] max-h-[min(560px,calc(100dvh-96px))] flex flex-col rounded-[22px] bg-white/95 backdrop-blur-xl ring-1 ring-black/5 shadow-[0_24px_60px_-18px_rgba(22,18,40,.35)] outline-none data-[state=open]:animate-in data-[state=open]:fade-in data-[state=open]:zoom-in-95 duration-200">
          <div className="px-4 pt-4 pb-3 flex items-center gap-2">
            <p className="flex-1 text-[17px] font-extrabold tracking-[-0.01em] text-[#17151F]">Notifications</p>
            {unread > 0 && (
              <button type="button" disabled={saving} onClick={() => read()} className="disabled:opacity-60 h-8 px-3 rounded-full text-[12.5px] font-semibold text-[#5B3FD0] hover:bg-[#F3EFFE] inline-flex items-center gap-1.5"><CheckCheck className="w-4 h-4" />Mark all read</button>
            )}
          </div>
          <div className="flex-1 overflow-y-auto px-1.5 pb-2">
            {!items && !failed && <p className="px-3 py-6 text-[13.5px] text-[#6B6680] inline-flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />Loading…</p>}
            {failed && !items && <p className="px-3 py-6 text-[13.5px] text-[#6B6680]">Could not load. <button type="button" onClick={load} className="font-bold text-[#5B3FD0]">Try again</button></p>}
            {failed && items && <NotFresh className="m-2" what="The list could not be read again. What you see is from before." onRetry={load} />}
            {items && !items.length && !failed && (
              <div className="px-5 py-9 text-center">
                <span className="mx-auto w-12 h-12 rounded-2xl bg-[#F1EFF6] text-[#6B6680] flex items-center justify-center"><Bell className="w-5 h-5" /></span>
                <p className="mt-3 text-[15px] font-bold text-[#17151F]">Nothing yet</p>
                <p className="mt-1 text-[13px] leading-relaxed text-[#6B6680]">New work and changes to your programs show up here.</p>
              </div>
            )}
            {items?.map(n => (
              <button key={n.id} type="button" onClick={() => openOne(n)} className="w-full flex items-start gap-3 px-2.5 py-2.5 rounded-[14px] text-left hover:bg-[#F5F3FA] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3FD0]/50">
                <span aria-hidden className={cn("mt-1.5 w-2 h-2 rounded-full flex-shrink-0", n.read ? "bg-transparent" : "bg-[#7D5CEF]")} />
                <span className="min-w-0 flex-1">
                  <span className={cn("block text-[14px] leading-snug text-[#17151F] [overflow-wrap:anywhere]", n.read ? "font-medium" : "font-bold")}>{n.title}{!n.read && <span className="sr-only"> (unread)</span>}</span>
                  {n.body && <span className="block text-[13px] leading-snug text-[#6B6680] mt-0.5 [overflow-wrap:anywhere]">{n.body}</span>}
                  <span className="block text-[12px] text-[#8A8599] mt-1">{timeAgo(n.createdAt)}</span>
                </span>
              </button>
            ))}
            {more !== "no" && !!items?.length && (
              <div className="p-3 text-center">
                {more === "error" && <p role="alert" className="mb-2 text-[13px] text-[#8A5300]">The older ones did not load.</p>}
                <button type="button" onClick={showMore} disabled={more === "loading"} className="h-9 px-4 rounded-full bg-[#F5F3FA] text-[13px] font-semibold text-[#17151F] disabled:opacity-60">{more === "error" ? "Try again" : "Show older"}</button>
              </div>
            )}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
