"use client";

/**
 * What the client opens: the link to this delivery (no code), how long the files stay, and how the page is arranged.
 * Three small parts of the delivery window: a card on its first page, and a page for the link and one for arranging.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, CalendarClock, Check, ChevronRight, Copy, Eye, EyeOff, ExternalLink, LayoutGrid, Link2, Loader2, Lock, LockOpen, Mail, MessageCircle, RefreshCw, XCircle } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { isRec, useRecord, type Read } from "@/lib/use-section";
import { askConfirm, notify } from "@/components/feedback";
import { useAuth } from "@/context/auth-context";
import { cn } from "@/lib/utils";
import { Tile } from "@/components/ui/apple";
import { Hint } from "@/components/ui/hint";
import { inputCls } from "@/components/ui/form-kit";
import { formatCurrency, localDateStr } from "@/lib/format";
import { waLink } from "@/lib/portal-session";
import { buildDelivery, count, filmLine, picOf, type DeliveryFile } from "@/lib/delivery";
import { fmtDate } from "./constants";
import type { Booking } from "./types";

export type FullLook = { albums: string[]; films: string[]; names: Record<string, string>; hide: string[] };
export type ClientPage = { link: string | null; familyOn: boolean; opens: number; lastOpenedAt: string | null; seenAt?: string | null; until: string | null; over: boolean; due: number; currency: string; locked: boolean; look: FullLook };

const readPage: Read<ClientPage> = v => (isRec(v) && "link" in v && typeof v.locked === "boolean" && isRec(v.look) ? v as unknown as ClientPage : null);
/** The page's settings for one program; `save` answers with what the server kept. */
export function useClientPage(id: string | undefined) {
  const base = `${API}/deliveries/${id}/client-page`;
  const rec = useRecord(id ? base : "", readPage), page = rec.data, { load, put } = rec;
  const send = async (path: string, method: string, body: unknown): Promise<boolean> => {
    try {
      const r = await apiFetch(base + path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { notify((Array.isArray(d?.message) ? d.message[0] : d?.message) || "Couldn't save", { error: true }); return false; }
      const now = readPage(d, new URLSearchParams());
      if (now) put(now); else void load();
      return true;
    } catch { notify("No answer came, so we are checking what was saved. Check the internet.", { error: true }); void load(); return false; }
  };
  return { page, /** Nothing is known: with a page from before, that one stays. */ failed: rec.failed && !page, load: rec.retry, base, save: (b: { until?: string | null; look?: FullLook }) => send("", "PUT", b), link: (action: "on" | "new" | "off") => send("/link", "POST", { action }) };
}
type Api = ReturnType<typeof useClientPage>;

const card = "bg-white rounded-[20px] shadow-[0_1px_2px_rgba(22,18,40,.06)]";
const btn = "h-11 px-4 rounded-full text-[14px] font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 transition-colors whitespace-nowrap";
export const linkOf = (token: string) => `${typeof window === "undefined" ? "" : window.location.origin}/d/${token}`;

/** On the window's first page. */
export function ClientPageCard({ api, hasFiles, onShare, onArrange }: { api: Api; hasFiles: boolean; onShare: () => void; onArrange: () => void }) {
  const { page: p } = api;
  const arranged = p && (p.look.albums.length || p.look.films.length || p.look.hide.length || Object.keys(p.look.names).length);
  const row = "w-full text-left flex items-center gap-3 px-4 py-3 hover:bg-[#F7F5FB] disabled:opacity-60";
  const text = (t: string, s: string, tone?: string) => <span className="flex-1 min-w-0"><span className="block text-[14.5px] font-semibold text-[#17151F]">{t}</span><span className={cn("block text-[12.5px] truncate", tone ?? "text-[#6B6680]")}>{s}</span></span>;
  return (
    <div>
      <h3 className="text-[15px] font-extrabold text-[#17151F] px-1 mb-2">The client&apos;s page</h3>
      <div className={cn(card, "divide-y divide-[#F0EDF6] overflow-hidden")}>
        <button type="button" onClick={onShare} className={row}>
          <Tile icon={Link2} color="violet" size={38} />
          {text("Link for the client", !p ? (api.failed ? "Did not load. Tap to try again" : "…") : p.link ? "On. Opens without a code" : "Make a link to send, no code needed")}
          <ChevronRight className="w-4 h-4 text-[#B5B0C4] flex-shrink-0" />
        </button>
        <button type="button" onClick={onShare} className={row}>
          <Tile icon={CalendarClock} color="blue" size={38} />
          {text("How long the files stay", !p ? (api.failed ? "Did not load. Tap to try again" : "…") : !p.until ? "No last day" : p.over ? `Closed since ${fmtDate(p.until)}` : `Until ${fmtDate(p.until)}`, p?.over ? "text-[#C2304F] font-semibold" : undefined)}
          <ChevronRight className="w-4 h-4 text-[#B5B0C4] flex-shrink-0" />
        </button>
        <button type="button" onClick={onArrange} disabled={!hasFiles} className={row}>
          <Tile icon={LayoutGrid} color="teal" size={38} />
          {text("Arrange the page", hasFiles ? (arranged ? "Arranged by you" : "Order, names, and what the client sees") : "When files are in the Google Drive folder")}
          <ChevronRight className="w-4 h-4 text-[#B5B0C4] flex-shrink-0" />
        </button>
      </div>
    </div>
  );
}

const DAYS = [15, 30, 60, 90];
const plusDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return localDateStr(d); };

/** The link, and how long the files stay. */
export function SharePage({ api, booking, onEmail, emailing }: { api: Api; booking: Booking; onEmail: () => void; emailing: boolean }) {
  const { page: p } = api;
  const { companyName } = useAuth();
  const [busy, setBusy] = useState("");
  const [copied, setCopied] = useState("");
  const [own, setOwn] = useState(false);
  if (api.failed) return <div className="px-5 py-10 text-center"><p className="text-[14px] text-[#4A4658]">Couldn&apos;t load this.</p><button type="button" onClick={() => void api.load()} className={cn(btn, "mt-3 bg-[#17151F] text-white")}>Try again</button></div>;
  if (!p) return <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-[#7D5CEF]" /></div>;

  const url = p.link ? linkOf(p.link) : "";
  const event = booking.eventName || "your program";
  const message = `Hi ${booking.client.firstName}, your files from ${event} are ready.\nSee them and save them here:\n${url}${p.until && !p.over ? `\n\nThey stay there until ${fmtDate(p.until)}, so please save your own copy before that.` : ""}\n\n${companyName || ""}`.trim();
  const wa = url ? waLink(booking.client.phone, message) ?? `https://wa.me/?text=${encodeURIComponent(message)}` : null;

  async function run(action: "on" | "new" | "off") {
    if (action === "new" && !(await askConfirm({ title: "Make a new link?", message: "The old link stops working at once. Send the new one to the client.", confirmLabel: "New link" }))) return;
    if (action === "off" && !(await askConfirm({ title: "Turn the link off?", message: "It stops working at once. The client can still open the files in their portal.", confirmLabel: "Turn off" }))) return;
    setBusy(action); if (await api.link(action)) notify(action === "off" ? "Link turned off" : "Link ready"); setBusy("");
  }
  async function copy(text: string, what: string) {
    try { await navigator.clipboard.writeText(text); setCopied(what); setTimeout(() => setCopied(""), 2000); } catch { notify("Couldn't copy", { error: true }); }
  }
  async function until(v: string | null) { setBusy("until"); if (await api.save({ until: v })) { notify(v ? `Files stay until ${fmtDate(v)}` : "No last day"); setOwn(false); } setBusy(""); }
  async function unlock(on: boolean) {
    if (on && !(await askConfirm({ title: "Open the files now?", message: `${formatCurrency(p!.due, p!.currency)} is still due. ${booking.client.firstName} can then see and save everything.`, confirmLabel: "Open the files" }))) return;
    setBusy("lock");
    try {
      const r = await apiFetch(`${API}/bookings/${booking.id}/delivery-unlock`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ unlocked: on }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) notify(d?.message || "Couldn't change it", { error: true }); else { notify(on ? "Open for this client" : "Locked again"); await api.load(); }
    } catch { notify("No internet. Try again.", { error: true }); }
    setBusy("");
  }

  return (
    <div className="px-5 pb-6 space-y-5">
      <section>
        <h3 className="text-[15px] font-extrabold text-[#17151F] px-1 mb-2">Link for the client</h3>
        <div className={cn(card, "p-4 space-y-3")}>
          <p className="text-[13.5px] leading-relaxed text-[#4A4658]">Opens only this program&apos;s files. No code, no payments, no messages.<Hint text="Anyone who has the link can open it, so the client can also pass it on. Turn it off or make a new one at any time." /></p>
          {!p.link ? (
            <button type="button" onClick={() => void run("on")} disabled={!!busy} className={cn(btn, "w-full bg-[#7D5CEF] hover:bg-[#6B4AE0] text-white")}>{busy === "on" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4" />}Make the link</button>
          ) : (
            <>
              <div className="flex items-center gap-1.5 rounded-[14px] bg-[#F7F5FB] pl-3.5 pr-1.5 py-1.5">
                <p className="flex-1 min-w-0 truncate text-[13px] text-[#17151F]">{url.replace(/^https?:\/\//, "")}</p>
                <a href={`${url}?preview=1`} target="_blank" rel="noopener noreferrer" aria-label="See it as the client does" title="See it as the client does" className="w-9 h-9 rounded-full hover:bg-white flex items-center justify-center text-[#4A4658]"><ExternalLink className="w-4 h-4" /></a>
                <button type="button" onClick={() => void copy(url, "url")} className="h-9 px-3.5 rounded-full bg-white hover:bg-[#EEEBF4] text-[13px] font-semibold text-[#17151F] inline-flex items-center gap-1.5">{copied === "url" ? <Check className="w-3.5 h-3.5 text-[#1F8A5B]" /> : <Copy className="w-3.5 h-3.5" />}{copied === "url" ? "Copied" : "Copy"}</button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <a href={wa!} target="_blank" rel="noopener noreferrer" className={cn(btn, "bg-[#1F8A5B] hover:bg-[#18724A] text-white")}><MessageCircle className="w-4 h-4" />WhatsApp</a>
                <button type="button" onClick={onEmail} disabled={emailing || !booking.client.email} title={booking.client.email ? `Email to ${booking.client.email}` : "This client has no email"} className={cn(btn, "bg-[#5B3FD0] hover:bg-[#4A31B4] text-white")}>{emailing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}Email</button>
              </div>
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <button type="button" onClick={() => void copy(message, "msg")} className="h-9 px-2 -ml-2 rounded-full text-[13px] font-semibold text-[#5B3FD0] hover:bg-[#F5F3FA] inline-flex items-center gap-1.5">{copied === "msg" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}Copy message</button>
                <span className="flex">
                  <button type="button" onClick={() => void run("new")} disabled={!!busy} className="h-9 px-2.5 rounded-full text-[13px] font-semibold text-[#4A4658] hover:bg-[#F5F3FA] inline-flex items-center gap-1.5"><RefreshCw className="w-3.5 h-3.5" />New link</button>
                  <button type="button" onClick={() => void run("off")} disabled={!!busy} className="h-9 px-2.5 rounded-full text-[13px] font-semibold text-[#C2304F] hover:bg-[#FDECEF] inline-flex items-center gap-1.5"><XCircle className="w-3.5 h-3.5" />Turn off</button>
                </span>
              </div>
              {p.seenAt && <p className="text-[12.5px] font-semibold text-[#17754D]">{booking.client.firstName} looked at the files on {fmtDate(p.seenAt)}.</p>}
              {p.opens > 0 && <p className="text-[12.5px] text-[#6B6680]">Opened {count(p.opens, "time")}{p.lastOpenedAt ? `, last on ${fmtDate(p.lastOpenedAt)}` : ""}{p.familyOn ? " (with the family link)" : ""}.</p>}
            </>
          )}
        </div>
        {p.due > 0 && (
          <div className={cn("mt-3 rounded-[18px] p-4 flex flex-col gap-3", p.locked ? "bg-[#FFF3DC] text-[#6B4700]" : "bg-[#E7F5EE] text-[#14613F]")}>
            <p className="flex gap-2.5 text-[13.5px] leading-relaxed">{p.locked ? <Lock className="w-4 h-4 flex-shrink-0 mt-0.5" /> : <LockOpen className="w-4 h-4 flex-shrink-0 mt-0.5" />}
              <span><b>{formatCurrency(p.due, p.currency)} still due.</b> {p.locked ? "The link opens, but it only says the files are ready. They show after the payment, or when you open them here." : "The client can see and save the files anyway."}</span></p>
            {p.locked
              ? <button type="button" onClick={() => void unlock(true)} disabled={!!busy} className={cn(btn, "bg-[#6B4700] hover:bg-[#543800] text-white")}><LockOpen className="w-4 h-4" />Open the files for this client</button>
              : booking.id && <button type="button" onClick={() => void unlock(false)} disabled={!!busy} className="self-start h-9 px-3 -ml-1 rounded-full text-[13px] font-semibold hover:bg-white/60">Lock again until paid</button>}
          </div>
        )}
      </section>

      <section>
        <h3 className="text-[15px] font-extrabold text-[#17151F] px-1 mb-2">How long the files stay</h3>
        <div className={cn(card, "p-4 space-y-3")}>
          <div className="flex flex-wrap gap-2" role="group" aria-label="How long the files stay">
            {[{ l: "No last day", v: null as string | null }, ...DAYS.map(n => ({ l: `${n} days`, v: plusDays(n) }))].map(o => {
              const on = !own && (o.v ?? null) === p.until;
              return <button key={o.l} type="button" aria-pressed={on} disabled={busy === "until"} onClick={() => void until(o.v)} className={cn("h-10 px-4 rounded-full text-[13.5px] font-semibold transition-colors", on ? "bg-[#17151F] text-white" : "bg-[#F5F3FA] hover:bg-[#ECE8F4] text-[#17151F]")}>{o.l}</button>;
            })}
            <button type="button" aria-pressed={own} onClick={() => setOwn(true)} className={cn("h-10 px-4 rounded-full text-[13.5px] font-semibold transition-colors", own || (p.until && !DAYS.some(n => plusDays(n) === p.until)) ? "bg-[#17151F] text-white" : "bg-[#F5F3FA] hover:bg-[#ECE8F4] text-[#17151F]")}>Own date</button>
          </div>
          {(own || (p.until && !DAYS.some(n => plusDays(n) === p.until))) && (
            <input type="date" aria-label="Last day" min={localDateStr()} defaultValue={p.until ?? ""} key={p.until ?? ""} onChange={e => { const v = e.target.value; if (/^\d{4}-/.test(v) && v >= localDateStr() && v !== p.until && Number(v.slice(0, 4)) >= 2020) void until(v); }} className={inputCls} />
          )}
          <p className="text-[13px] leading-relaxed text-[#6B6680]">
            {p.until ? (p.over ? <b className="text-[#C2304F]">The last day was {fmtDate(p.until)}: the client can no longer open the files. Choose a later day to open them again.</b>
              : <>The client sees “These files stay here until {fmtDate(p.until)}”, and a stronger warning in the last week. After that day the page closes.</>) : "The client can come back to the files at any time."}
            <Hint text="Nothing is deleted from your Google Drive. If you want the space back, delete the folder there yourself after that day." />
          </p>
        </div>
      </section>
    </div>
  );
}

// ─── Arrange ─────────────────────────────────────────────────────────────────

type Item = { key: string; own: string; name: string; sub: string; pic: string; hidden: boolean };
const move = <T,>(l: T[], i: number, by: number) => { const n = [...l]; const [x] = n.splice(i, 1); n.splice(i + by, 0, x); return n; };

export function ArrangePage({ api, bookingId, onDone }: { api: Api; bookingId: string; onDone: () => void }) {
  const [d, setD] = useState<{ files: DeliveryFile[]; look: FullLook } | null>(null);
  const [failed, setFailed] = useState(false);
  const [albums, setAlbums] = useState<Item[]>([]);
  const [films, setFilms] = useState<Item[]>([]);
  const [moved, setMoved] = useState({ albums: false, films: false });
  const [busy, setBusy] = useState(false);

  const fill = useCallback((files: DeliveryFile[], look: FullLook) => {
    // The names as they are without the studio's words, so an emptied field goes back to them.
    const plain = buildDelivery(files), now = buildDelivery(files, look), off = new Set(look.hide);
    const pathOf = (k: string) => (k === "/" ? "" : k);
    const aName = new Map(plain.albums.map(a => [a.key, a.name])), fName = new Map(plain.films.map(f => [f.id, f.title]));
    setAlbums(now.albums.map(a => { const key = `a:${pathOf(a.key)}`; return { key, own: aName.get(a.key) ?? a.name, name: look.names[key] ?? "", sub: count(a.photos.length, "photo"), pic: a.cover.id, hidden: off.has(key) }; }));
    setFilms(now.films.map(f => { const key = `f:${f.id}`; return { key, own: fName.get(f.id) ?? f.title, name: look.names[key] ?? "", sub: filmLine(f), pic: f.id, hidden: off.has(key) }; }));
    setMoved({ albums: look.albums.length > 0, films: look.films.length > 0 });
  }, []);
  const load = useCallback(async () => {
    setFailed(false);
    try { const r = await apiFetch(`${API}/deliveries/${bookingId}/client-page/files`); if (!r.ok) throw new Error(); const v = await r.json(); setD(v); fill(v.files, v.look); } catch { setFailed(true); }
  }, [bookingId, fill]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  const shown = useMemo(() => [...albums, ...films].filter(i => !i.hidden).length, [albums, films]);

  if (failed) return <div className="px-5 py-10 text-center"><p className="text-[14px] text-[#4A4658]">The files could not be read from Google Drive.</p><button type="button" onClick={() => void load()} className={cn(btn, "mt-3 bg-[#17151F] text-white")}>Try again</button></div>;
  if (!d) return <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-[#7D5CEF]" /></div>;

  async function save(reset = false) {
    const all = [...albums, ...films];
    const look: FullLook = reset ? { albums: [], films: [], names: {}, hide: [] } : {
      albums: moved.albums ? albums.map(i => i.key.slice(2)) : [], films: moved.films ? films.map(i => i.key.slice(2)) : [],
      names: Object.fromEntries(all.filter(i => i.name.trim() && i.name.trim() !== i.own).map(i => [i.key, i.name.trim()])),
      // Something hidden that is not in the folder just now stays hidden, should it come back.
      hide: [...all.filter(i => i.hidden).map(i => i.key), ...d!.look.hide.filter(k => !all.some(i => i.key === k))],
    };
    setBusy(true);
    if (await api.save({ look })) { notify(reset ? "Back to the usual order" : "Saved. The client sees it now"); if (reset) { setD({ ...d!, look }); fill(d!.files, look); } else onDone(); }
    setBusy(false);
  }
  const list = (title: string, note: string, items: Item[], set: (f: (l: Item[]) => Item[]) => void, k: "albums" | "films") => items.length > 0 && (
    <section>
      <h3 className="text-[15px] font-extrabold text-[#17151F] px-1">{title}</h3>
      <p className="px-1 mb-2 text-[13px] text-[#6B6680]">{note}</p>
      <ul className={cn(card, "divide-y divide-[#F0EDF6]")}>
        {items.map((it, i) => (
          <li key={it.key} className="p-3 flex items-center gap-3">
            <span className={cn("relative w-[72px] h-[54px] rounded-[12px] overflow-hidden bg-[#E4E0EC] flex-shrink-0 transition-opacity", it.hidden && "opacity-35")}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={picOf(it.pic, 240)} alt="" loading="lazy" referrerPolicy="no-referrer" className="absolute inset-0 w-full h-full object-cover" />
            </span>
            <span className="flex-1 min-w-0">
              <input value={it.name} placeholder={it.own} maxLength={80} aria-label={`Name of ${it.own}`} disabled={it.hidden} onChange={e => { const v = e.target.value; set(l => l.map(x => (x.key === it.key ? { ...x, name: v } : x))); }}
                className="w-full h-9 px-2.5 -ml-2.5 rounded-[10px] bg-transparent hover:bg-[#F7F5FB] focus:bg-[#F7F5FB] text-[14.5px] font-semibold text-[#17151F] placeholder:text-[#17151F] focus:placeholder:text-[#8A8599] focus:outline-none focus:ring-2 focus:ring-[#5B3FD0]/30 disabled:opacity-50" />
              <span className="block text-[12.5px] text-[#6B6680] truncate">{it.hidden ? "The client doesn't see this" : k === "films" && i === 0 && items.length > 1 ? `Large on top. ${it.sub}` : it.sub}</span>
            </span>
            <span className="flex flex-shrink-0">
              <button type="button" aria-label={`Move ${it.name || it.own} up`} disabled={i === 0} onClick={() => { set(l => move(l, i, -1)); setMoved(m => ({ ...m, [k]: true })); }} className="w-9 h-10 rounded-full hover:bg-[#F1EFF6] disabled:opacity-25 text-[#4A4658] flex items-center justify-center"><ArrowUp className="w-4 h-4" /></button>
              <button type="button" aria-label={`Move ${it.name || it.own} down`} disabled={i === items.length - 1} onClick={() => { set(l => move(l, i, 1)); setMoved(m => ({ ...m, [k]: true })); }} className="w-9 h-10 rounded-full hover:bg-[#F1EFF6] disabled:opacity-25 text-[#4A4658] flex items-center justify-center"><ArrowDown className="w-4 h-4" /></button>
              <button type="button" aria-pressed={it.hidden} aria-label={it.hidden ? `Show ${it.own} to the client` : `Hide ${it.own} from the client`} onClick={() => set(l => l.map(x => (x.key === it.key ? { ...x, hidden: !x.hidden } : x)))} className={cn("w-10 h-10 rounded-full flex items-center justify-center", it.hidden ? "bg-[#F1EFF6] text-[#8A8599]" : "hover:bg-[#F1EFF6] text-[#4A4658]")}>{it.hidden ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
  return (
    <>
      <div className="px-5 pb-6 space-y-6">
        {albums.length + films.length === 0 && <p className={cn(card, "p-6 text-center text-[14px] text-[#4A4658]")}>There are no photos or films in the folder yet.</p>}
        {list("Films", "The first one is shown large.", films, setFilms, "films")}
        {list("Photos", "Each folder is one album. Tap a name to change it for the client.", albums, setAlbums, "albums")}
        {albums.length + films.length > 0 && <button type="button" onClick={() => void save(true)} disabled={busy} className="h-10 px-3 -ml-1 rounded-full text-[13.5px] font-semibold text-[#5B3FD0] hover:bg-white">Put everything back as it was</button>}
      </div>
      <div className="sticky bottom-0 px-5 py-4 bg-white border-t border-[#ECE8F4]">
        {shown === 0 && albums.length + films.length > 0 && <p role="alert" className="mb-2 text-[13px] font-semibold text-[#C2304F]">Everything is hidden: the client would see nothing.</p>}
        <button type="button" onClick={() => void save()} disabled={busy || shown === 0} className={cn(btn, "w-full h-12 text-[15px] bg-[#7D5CEF] hover:bg-[#6B4AE0] text-white")}>{busy && <Loader2 className="w-4 h-4 animate-spin" />}Save</button>
      </div>
    </>
  );
}
