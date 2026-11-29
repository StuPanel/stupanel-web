"use client";
// TEMPORARY design preview of the new Delivery page (static sample data). Removed before the real build.
import { useState } from "react";
import {
  ImageIcon as HeaderIcon, Video, Package, Link2, CheckCircle2, X, Lock, Send, Copy, Plus, Folder, Cloud, ChevronRight,
  Check, MoreHorizontal, UploadCloud, Pause, CalendarClock, Trash2, Wallet, Download,
} from "lucide-react";
import { Chips, DateBox, Group, PageHeader, SearchField, StatCard, Tile } from "@/components/ui/apple";
import { cn } from "@/lib/utils";

type Item = { kind: "drive" | "link" | "store"; name: string; sub: string };
type Row = { date: string; name: string; client: string; stage: "editing" | "ready" | "sent" | "done"; items: Item[]; due: number; next: string };
const ROWS: Row[] = [
  { date: "2026-11-17", name: "Wedding program", client: "Client name", stage: "ready", due: 12000, next: "Send to client",
    items: [{ kind: "drive", name: "Wedding photos", sub: "Google Drive · 486 photos · 9.2 GB" }, { kind: "link", name: "Highlight film", sub: "Link · youtube.com" }] },
  { date: "2026-11-21", name: "Holud and wedding", client: "Client name", stage: "ready", due: 0, next: "Add files", items: [] },
  { date: "2026-12-02", name: "Engagement session", client: "Client name", stage: "editing", due: 5000, next: "Add files", items: [] },
  { date: "2026-10-01", name: "Reception program", client: "Client name", stage: "sent", due: 0, next: "Sent 12 Nov",
    items: [{ kind: "drive", name: "All photos", sub: "Google Drive · 812 photos" }, { kind: "drive", name: "Films", sub: "Google Drive · 3 files" }, { kind: "link", name: "Trailer", sub: "Link · youtube.com" }] },
];
const STAGE = {
  editing: { label: "Editing", cls: "bg-[#E6F0FB] text-[#1F5C99]" }, ready: { label: "Ready to deliver", cls: "bg-[#EEE8FD] text-[#5B3FD0]" },
  sent: { label: "Sent to client", cls: "bg-[#E3F4EC] text-[#17694A]" }, done: { label: "Completed", cls: "bg-[#EEEDF2] text-[#4A4658]" },
} as const;
const KIND = {
  drive: { icon: Folder, color: "green" }, link: { icon: Link2, color: "blue" }, store: { icon: Cloud, color: "violet" },
} as const;
const money = (n: number) => `৳${n.toLocaleString()}`;

export default function Preview() {
  const q = typeof window !== "undefined" ? new URLSearchParams(location.search) : new URLSearchParams();
  const v = q.get("v") ?? "list";            // list | panel | add | storage | on
  const [f, setF] = useState("todo");
  if (v === "admin") return <AdminView />;
  if (v === "checkout") return <Checkout />;
  return (
    <div>
      <PageHeader icon={HeaderIcon} color="teal" title="Delivery" sub="Send photos and films to your clients">
        <SearchField className="flex-1 min-w-0 sm:w-64 sm:flex-none" value="" onChange={() => {}} placeholder="Search programs or clients" />
      </PageHeader>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-7">
        <StatCard icon={Video} color="blue" label="Editing" value="1" sub="Not ready yet" />
        <StatCard icon={Package} color="violet" label="Ready to deliver" value="2" sub="Waiting for you" />
        <StatCard icon={Lock} color="orchid" label="Locked by due" value="1" sub="Client must pay first" />
        <StatCard icon={CheckCircle2} color="green" label="Sent this month" value="6" />
      </div>

      {v === "on" && <StorageStrip />}

      <Chips label="Filter by stage" value={f} onChange={setF}
        options={[{ value: "todo", label: "To deliver", count: 2 }, { value: "editing", label: "Editing", count: 1 }, { value: "sent", label: "Sent", count: 6 }, { value: "all", label: "All" }]} />

      <Group>
        {ROWS.map(r => <RowView key={r.name} r={r} />)}
      </Group>

      {v !== "list" && v !== "on" && <Panel v={v} />}
      {v === "on" && <Panel v="on" />}
    </div>
  );
}

function RowView({ r }: { r: Row }) {
  const s = STAGE[r.stage];
  return (
    <div className="flex items-center gap-3 px-4 sm:px-5 py-3.5 min-h-[76px] hover:bg-[#F7F5FB] cursor-pointer">
      <DateBox date={r.date} />
      <div className="flex-1 min-w-0">
        <p className="text-[15px] font-semibold text-[#17151F] truncate">{r.name}</p>
        <p className="text-[13px] text-[#6B6680] truncate mt-0.5">{r.client}<span className="md:hidden"> · {s.label}</span></p>
        <p className="md:hidden text-[12.5px] mt-1 truncate">
          {r.items.length ? <span className="text-[#17694A] font-semibold">{r.items.length} added</span> : <span className="text-[#6B6680]">Nothing added yet</span>}
          {r.due > 0 && <span className="text-[#9A5B00] font-semibold"> · locked, {money(r.due)} due</span>}
        </p>
      </div>
      {/* What is added, at a glance (computer) */}
      <div className="hidden md:flex items-center gap-1.5 flex-shrink-0">
        {r.items.length === 0 ? <span className="text-[13px] text-[#6B6680]">Nothing added yet</span> : r.items.map((it, i) => {
          const K = KIND[it.kind];
          return <span key={i} title={it.name} className="h-8 pl-1.5 pr-3 rounded-full bg-[#F5F3FA] inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#4A4658]"><Tile icon={K.icon} color={K.color} size={22} />{it.name}</span>;
        })}
      </div>
      {r.due > 0 && <span className="hidden lg:inline-flex h-7 px-2.5 rounded-full bg-[#FFF3DC] text-[#8A5A00] text-[12px] font-bold items-center gap-1 flex-shrink-0"><Lock className="w-3 h-3" />{money(r.due)} due</span>}
      <span className={cn("hidden md:inline-flex h-7 px-2.5 rounded-full text-[12px] font-bold items-center whitespace-nowrap flex-shrink-0", s.cls)}>{s.label}</span>
      <button className={cn("hidden md:inline-flex h-10 px-4 rounded-full text-[13.5px] font-semibold items-center gap-1.5 flex-shrink-0 w-[150px] justify-center",
        r.next === "Send to client" ? "bg-[#7D5CEF] text-white" : r.stage === "sent" ? "text-[#17694A]" : "bg-[#F5F3FA] text-[#17151F]")}>
        {r.next === "Send to client" ? <Send className="w-4 h-4" /> : r.stage === "sent" ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}{r.next}
      </button>
      <ChevronRight className="md:hidden w-4 h-4 text-[#B5B0C4] flex-shrink-0" />
    </div>
  );
}

/** Storage bought: how much is used and until when, on top of the list. */
function StorageStrip() {
  return (
    <div className="mb-5 rounded-[20px] bg-white p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5 shadow-[0_1px_2px_rgba(22,18,40,.05),0_8px_24px_rgba(22,18,40,.05)]">
      <div className="flex items-center gap-3 flex-shrink-0"><Tile icon={Cloud} color="violet" size={36} /><div><p className="text-[14px] font-bold text-[#17151F]">StuPanel Storage</p><p className="text-[12.5px] text-[#6B6680]">100 GB plan</p></div></div>
      <div className="flex-1 min-w-0">
        <div className="flex justify-between text-[12.5px] mb-1.5"><span className="font-semibold text-[#17151F]">64 GB used</span><span className="text-[#6B6680]">36 GB free</span></div>
        <div className="h-2 rounded-full bg-[#ECE8F4] overflow-hidden"><div className="h-full w-[64%] rounded-full bg-[#7D5CEF]" /></div>
      </div>
      <div className="flex items-center gap-3 flex-shrink-0">
        <p className="text-[12.5px] text-[#8A5A00] font-semibold inline-flex items-center gap-1.5"><CalendarClock className="w-4 h-4" />Paid until 28 Dec · 3 days left</p>
        <button className="h-10 px-4 rounded-full bg-[#7D5CEF] text-white text-[13.5px] font-semibold">Renew</button>
      </div>
    </div>
  );
}

function Panel({ v }: { v: string }) {
  const r = ROWS[0];
  const items: Item[] = v === "on" ? [...r.items, { kind: "store", name: "Full wedding film", sub: "StuPanel Storage · 2 files · 14.6 GB" }] : r.items;
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-[#16141D]/45" />
      <div className="relative w-full sm:w-[540px] h-full bg-[#F5F3FA] flex flex-col shadow-2xl">
        <div className="flex items-center gap-3 px-5 pt-5 pb-4 flex-shrink-0">
          <div className="flex-1 min-w-0">
            <h2 className="text-[19px] font-extrabold tracking-[-0.01em] text-[#17151F] truncate">{v === "storage" ? "StuPanel Storage" : r.name}</h2>
            <p className="text-[13px] text-[#6B6680] mt-0.5">{v === "storage" ? "Optional · for studios that do not want to use Google Drive" : `${r.client} · 17 Nov 2026`}</p>
          </div>
          <button aria-label="Close" className="w-10 h-10 rounded-full bg-white flex items-center justify-center text-[#17151F]"><X className="w-4 h-4" /></button>
        </div>
        {v === "storage" ? <StorageInfo /> : (
          <>
            <div className="flex-1 overflow-y-auto px-5 pb-5 space-y-5">
              {/* 1. Where it is */}
              <div className="grid grid-cols-4 p-1 rounded-full bg-white shadow-[0_1px_2px_rgba(22,18,40,.06)]" role="tablist" aria-label="Stage">
                {["Editing", "Ready", "Sent", "Done"].map((t, i) => (
                  <button key={t} role="tab" aria-selected={i === 1} className={cn("h-10 rounded-full text-[13px] font-semibold", i === 1 ? "bg-[#16141D] text-white" : "text-[#4A4658]")}>{t}</button>
                ))}
              </div>

              {/* 2. What the client gets */}
              <div>
                <div className="flex items-baseline justify-between px-1 mb-2"><h3 className="text-[15px] font-extrabold text-[#17151F]">What the client gets</h3><span className="text-[12.5px] text-[#6B6680]">{items.length} items</span></div>
                <div className="bg-white rounded-[20px] divide-y divide-[#F0EDF6] shadow-[0_1px_2px_rgba(22,18,40,.06)]">
                  {items.map(it => { const K = KIND[it.kind]; return (
                    <div key={it.name} className="flex items-center gap-3 px-4 py-3">
                      <Tile icon={K.icon} color={K.color} size={38} />
                      <div className="flex-1 min-w-0"><p className="text-[14.5px] font-semibold text-[#17151F] truncate">{it.name}</p><p className="text-[12.5px] text-[#6B6680] truncate">{it.sub}</p></div>
                      <button aria-label={`More for ${it.name}`} className="w-10 h-10 rounded-full hover:bg-[#F5F3FA] flex items-center justify-center text-[#6B6680]"><MoreHorizontal className="w-4 h-4" /></button>
                    </div>
                  ); })}
                  {v === "on" && (
                    <div className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Tile icon={UploadCloud} color="violet" size={38} />
                        <div className="flex-1 min-w-0"><p className="text-[14.5px] font-semibold text-[#17151F] truncate">Reception film.mp4</p><p className="text-[12.5px] text-[#6B6680]">3.1 GB of 7.4 GB · about 6 minutes left</p></div>
                        <button aria-label="Pause upload" className="w-10 h-10 rounded-full bg-[#F5F3FA] flex items-center justify-center text-[#17151F]"><Pause className="w-4 h-4" /></button>
                      </div>
                      <div className="mt-2.5 h-1.5 rounded-full bg-[#ECE8F4] overflow-hidden"><div className="h-full w-[42%] bg-[#7D5CEF] rounded-full" /></div>
                    </div>
                  )}
                </div>
              </div>

              {/* 3. Add more */}
              <div>
                <h3 className="text-[15px] font-extrabold text-[#17151F] px-1 mb-2">Add photos or films</h3>
                <button className="w-full text-left bg-white rounded-[20px] p-4 ring-2 ring-[#1F8A5B] shadow-[0_1px_2px_rgba(22,18,40,.06)]">
                  <span className="flex items-center gap-3">
                    <Tile icon={Folder} color="green" size={44} />
                    <span className="flex-1 min-w-0">
                      <span className="flex items-center gap-2 flex-wrap"><span className="text-[15.5px] font-bold text-[#17151F]">Google Drive</span><span className="h-5 px-2 rounded-full bg-[#E3F4EC] text-[#17694A] text-[11px] font-bold inline-flex items-center">Recommended · Free</span></span>
                      <span className="block text-[13px] text-[#6B6680] mt-0.5">Files go into your own Drive. Connected as studio@gmail.com.</span>
                    </span>
                  </span>
                  <span className="mt-3 h-11 rounded-full bg-[#1F8A5B] text-white text-[14.5px] font-semibold flex items-center justify-center gap-2"><UploadCloud className="w-4 h-4" />Upload to Google Drive</span>
                </button>
                <div className="grid grid-cols-2 gap-3 mt-3">
                  <button className="text-left bg-white rounded-[18px] p-3.5 shadow-[0_1px_2px_rgba(22,18,40,.06)]">
                    <Tile icon={Link2} color="blue" size={34} />
                    <span className="block text-[14px] font-bold text-[#17151F] mt-2">Paste a link</span>
                    <span className="block text-[12.5px] text-[#6B6680] mt-0.5">YouTube or any link · Free</span>
                  </button>
                  <button className="text-left bg-white rounded-[18px] p-3.5 shadow-[0_1px_2px_rgba(22,18,40,.06)]">
                    <Tile icon={Cloud} color="violet" size={34} />
                    <span className="block text-[14px] font-bold text-[#17151F] mt-2">StuPanel Storage</span>
                    <span className="block text-[12.5px] text-[#6B6680] mt-0.5">{v === "on" ? "36 GB free · 3 days left" : "Optional · paid add-on"}</span>
                  </button>
                </div>
              </div>

              <div className="rounded-[18px] bg-[#FFF3DC] px-4 py-3 flex gap-3"><Lock className="w-4 h-4 text-[#8A5A00] flex-shrink-0 mt-0.5" /><p className="text-[13px] leading-relaxed text-[#6B4700]"><b>{money(r.due)} still due.</b> The client sees the list, but downloads stay locked until it is paid.</p></div>
            </div>
            <div className="flex gap-2.5 px-5 py-4 bg-white border-t border-[#ECE8F4] flex-shrink-0">
              <button className="flex-1 h-12 rounded-full bg-[#7D5CEF] text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2"><Send className="w-4 h-4" />Send to client</button>
              <button aria-label="Copy client link" className="w-12 h-12 rounded-full bg-[#F5F3FA] flex items-center justify-center text-[#17151F]"><Copy className="w-4 h-4" /></button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** StuPanel Storage, explained before anything is paid. */
function StorageInfo() {
  const steps = [
    { icon: Wallet, color: "violet", t: "Pay for one month", s: "You get 100 GB to use for 30 days." },
    { icon: UploadCloud, color: "blue", t: "Upload up to your space", s: "When it is full, uploads stop. Delete old files to make room." },
    { icon: Download, color: "green", t: "Clients download", s: "Fast, from a simple page. No Google account needed." },
    { icon: Trash2, color: "orchid", t: "On the last paid day, files are deleted", s: "Renew before that day and everything stays." },
  ];
  return (
    <>
      <div className="flex-1 overflow-y-auto px-5 pb-5 space-y-5">
        <div className="rounded-[18px] bg-[#E3F4EC] px-4 py-3 flex gap-3"><Folder className="w-4 h-4 text-[#17694A] flex-shrink-0 mt-0.5" /><p className="text-[13px] leading-relaxed text-[#14523B]"><b>Google Drive is free and works for most studios.</b> Buy this only if you do not want to use Drive.</p></div>

        <div>
          <h3 className="text-[15px] font-extrabold text-[#17151F] px-1 mb-2">How it works</h3>
          <div className="bg-white rounded-[20px] divide-y divide-[#F0EDF6] shadow-[0_1px_2px_rgba(22,18,40,.06)]">
            {steps.map((s, i) => (
              <div key={i} className="flex items-center gap-3 px-4 py-3">
                <Tile icon={s.icon} color={s.color} size={38} />
                <div className="flex-1 min-w-0"><p className="text-[14.5px] font-semibold text-[#17151F]">{s.t}</p><p className="text-[12.5px] text-[#6B6680] leading-snug mt-0.5">{s.s}</p></div>
              </div>
            ))}
          </div>
        </div>

        <div>
          <h3 className="text-[15px] font-extrabold text-[#17151F] px-1 mb-2">Your month</h3>
          <div className="bg-white rounded-[20px] p-4 shadow-[0_1px_2px_rgba(22,18,40,.06)]">
            <div className="relative h-2 rounded-full bg-[#ECE8F4]"><div className="absolute inset-y-0 left-0 w-[76%] rounded-full bg-[#7D5CEF]" /><div className="absolute inset-y-0 left-[76%] right-0 rounded-r-full bg-[#F0B94A]" /></div>
            <div className="grid grid-cols-4 mt-2.5 text-[11.5px] text-[#6B6680]">
              <span><b className="block text-[#17151F] text-[12.5px]">Day 1</b>You pay</span>
              <span className="text-center"><b className="block text-[#17151F] text-[12.5px]">Day 23</b>First reminder</span>
              <span className="text-center"><b className="block text-[#17151F] text-[12.5px]">Day 29</b>Last reminder</span>
              <span className="text-right"><b className="block text-[#B3261E] text-[12.5px]">Day 30</b>Files deleted</span>
            </div>
            <p className="text-[12.5px] text-[#6B6680] leading-relaxed mt-3">We remind you in the app, by email and on WhatsApp. Deleted files cannot be brought back, so keep your own copy.</p>
          </div>
        </div>

        <label className="flex items-center gap-3 bg-white rounded-[20px] p-4 ring-2 ring-[#7D5CEF]">
          <input type="radio" defaultChecked className="w-5 h-5 accent-[#7D5CEF]" />
          <span className="flex-1"><span className="block text-[16px] font-extrabold text-[#17151F]">100 GB for 30 days</span><span className="block text-[12.5px] text-[#6B6680]">About 3 to 4 weddings with films at a time</span></span>
          <span className="text-right"><span className="block text-[15px] font-extrabold text-[#17151F]">[YOUR PRICE]</span></span>
        </label>
      </div>
      <div className="px-5 py-4 bg-white border-t border-[#ECE8F4] flex-shrink-0">
        <button className="w-full h-12 rounded-full bg-[#7D5CEF] text-white text-[15px] font-semibold">Continue to payment</button>
        <p className="text-[12px] text-[#6B6680] text-center mt-2">Pay with bKash or Nagad. We turn it on after checking the payment.</p>
      </div>
    </>
  );
}

/** StuPanel team: every studio that bought storage, at a glance. */
function AdminView() {
  const rows = [
    { studio: "Studio one", plan: "100 GB", months: 3, used: 64, total: 100, until: "28 Dec 2026", left: 3, paid: "[PRICE] × 3" },
    { studio: "Studio two", plan: "500 GB", months: 1, used: 121, total: 500, until: "14 Dec 2026", left: 15, paid: "[PRICE] × 1" },
    { studio: "Studio three", plan: "100 GB", months: 6, used: 97, total: 100, until: "02 Mar 2027", left: 93, paid: "[PRICE] × 6" },
    { studio: "Studio four", plan: "100 GB", months: 1, used: 0, total: 100, until: "Ended 20 Nov", left: 0, paid: "[PRICE] × 1" },
  ];
  return (
    <div>
      <PageHeader icon={Cloud} color="violet" title="Storage subscriptions" sub="Every studio that bought StuPanel Storage">
        <SearchField className="flex-1 min-w-0 sm:w-64 sm:flex-none" value="" onChange={() => {}} placeholder="Search studio" />
      </PageHeader>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-7">
        <StatCard icon={Cloud} color="violet" label="Studios with storage" value="3" sub="1 ended" />
        <StatCard icon={Wallet} color="green" label="Income this month" value="[TOTAL]" sub="From storage" />
        <StatCard icon={UploadCloud} color="blue" label="Space in use" value="282 GB" sub="Of 700 GB sold" />
        <StatCard icon={CalendarClock} color="orchid" label="Your Cloudflare cost" value="≈ [COST]" sub="This month, from space in use" />
      </div>
      <Group>
        {rows.map(r => { const pct = Math.round((r.used / r.total) * 100); const ended = r.left === 0; return (
          <div key={r.studio} className="flex flex-col md:flex-row md:items-center gap-2 md:gap-5 px-4 sm:px-5 py-3.5">
            <div className="md:w-[200px] flex-shrink-0"><p className="text-[15px] font-semibold text-[#17151F]">{r.studio}</p><p className="text-[12.5px] text-[#6B6680]">{r.plan} · bought for {r.months} month{r.months > 1 ? "s" : ""}</p></div>
            <div className="flex-1 min-w-0">
              <div className="flex justify-between text-[12.5px] mb-1.5"><span className="font-semibold text-[#17151F]">{r.used} GB used</span><span className="text-[#6B6680]">{r.total - r.used} GB left</span></div>
              <div className="h-2 rounded-full bg-[#ECE8F4] overflow-hidden"><div className={cn("h-full rounded-full", pct > 90 ? "bg-[#D9822B]" : "bg-[#7D5CEF]")} style={{ width: `${pct}%` }} /></div>
            </div>
            <div className="md:w-[170px] flex-shrink-0"><p className="text-[13px] font-semibold text-[#17151F]">{ended ? r.until : `Until ${r.until}`}</p><p className={cn("text-[12.5px] font-semibold", ended ? "text-[#B3261E]" : r.left <= 7 ? "text-[#8A5A00]" : "text-[#6B6680]")}>{ended ? "Files deleted" : `${r.left} days left`}</p></div>
            <p className="md:w-[110px] text-[13px] text-[#4A4658] tabular-nums flex-shrink-0">{r.paid}</p>
          </div>
        ); })}
      </Group>
    </div>
  );
}

/** Buying a plan: storage and face search credits can be added in the same payment. */
function Checkout() {
  const Add = ({ icon, color, t, s, price, on }: { icon: React.ElementType; color: string; t: string; s: string; price: string; on?: boolean }) => (
    <label className={cn("flex items-center gap-3 bg-white rounded-[20px] p-4 shadow-[0_1px_2px_rgba(22,18,40,.06)]", on && "ring-2 ring-[#7D5CEF]")}>
      <Tile icon={icon} color={color} size={40} />
      <span className="flex-1 min-w-0"><span className="block text-[15px] font-bold text-[#17151F]">{t}</span><span className="block text-[12.5px] text-[#6B6680] mt-0.5">{s}</span></span>
      <span className="text-[14px] font-bold text-[#17151F] tabular-nums">{price}</span>
      <input type="checkbox" defaultChecked={on} className="w-5 h-5 accent-[#7D5CEF]" />
    </label>
  );
  return (
    <div className="max-w-[980px]">
      <PageHeader icon={Wallet} color="violet" title="Your plan" sub="Choose a plan and anything extra you need" />
      <div className="grid lg:grid-cols-[1fr_340px] gap-5 items-start">
        <div className="space-y-5">
          <div>
            <h3 className="text-[15px] font-extrabold text-[#17151F] px-1 mb-2">1. Plan</h3>
            <label className="flex items-center gap-3 bg-white rounded-[20px] p-4 ring-2 ring-[#7D5CEF]">
              <input type="radio" defaultChecked className="w-5 h-5 accent-[#7D5CEF]" />
              <span className="flex-1"><span className="block text-[16px] font-extrabold text-[#17151F]">Pro · yearly</span><span className="block text-[12.5px] text-[#6B6680]">Everything in StuPanel for your studio</span></span>
              <span className="text-[15px] font-extrabold text-[#17151F]">[PLAN PRICE]</span>
            </label>
          </div>
          <div>
            <h3 className="text-[15px] font-extrabold text-[#17151F] px-1 mb-1">2. Add-ons <span className="font-semibold text-[#6B6680]">(optional)</span></h3>
            <p className="text-[13px] text-[#6B6680] px-1 mb-2.5">You can also add these later, any time.</p>
            <div className="space-y-3">
              <Add icon={Cloud} color="violet" t="StuPanel Storage · 100 GB" s="Deliver without Google Drive. Same months as your plan." price="[PRICE]" on />
              <Add icon={CheckCircle2} color="teal" t="AI Face Search · 5,000 credits" s="Guests find their own photos with a selfie." price="[PRICE]" />
            </div>
          </div>
        </div>
        <div className="bg-white rounded-[20px] p-5 shadow-[0_1px_2px_rgba(22,18,40,.05),0_8px_24px_rgba(22,18,40,.05)] lg:sticky lg:top-6">
          <h3 className="text-[15px] font-extrabold text-[#17151F] mb-3">Summary</h3>
          <div className="space-y-2 text-[14px]">
            <div className="flex justify-between"><span className="text-[#4A4658]">Pro · yearly</span><span className="font-semibold">[PLAN PRICE]</span></div>
            <div className="flex justify-between"><span className="text-[#4A4658]">Storage 100 GB · 12 months</span><span className="font-semibold">[PRICE]</span></div>
            <div className="flex justify-between pt-3 mt-1 border-t border-[#F0EDF6] text-[16px]"><span className="font-extrabold">Total</span><span className="font-extrabold">[TOTAL]</span></div>
          </div>
          <button className="w-full h-12 rounded-full bg-[#7D5CEF] text-white text-[15px] font-semibold mt-4">Continue to payment</button>
          <p className="text-[12px] text-[#6B6680] text-center mt-2">One bKash or Nagad payment for everything.</p>
        </div>
      </div>
    </div>
  );
}
