"use client";

/**
 * Super Admin → Notices (12-DEC-2026, was Broadcast). Write a notice with a picture and one button,
 * pick who gets it, when it starts and ends, whether it shows as a banner after login and whether
 * the studio owners get an email. The list shows what is live, scheduled, a draft or ended, and how
 * many people saw, opened or closed it.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, CircleCheck, Bold, Copy, ImagePlus, Link2, List, Loader2, Mail, Megaphone, Pencil, Search, Square, Trash2, Users, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { API_URL as API } from "@/lib/api";
import { askConfirm } from "@/components/feedback";
import { can, getPlatformUser } from "@/lib/platform-api";
import { KIND, type Notice, type NoticeKind } from "@/lib/notices";
import { NoticeArt, NoticeMeta, NoticeText } from "@/components/notices/notice-parts";
import { Btn, Msg, Page, Panel, fmtWhen, inp } from "../_components/staff-kit";

const token = () => sessionStorage.getItem("admin_token") ?? "";
const H = () => ({ "Content-Type": "application/json", Authorization: `Bearer ${token()}` });

const SEGMENTS: { key: string; label: string; hint: string }[] = [
  { key: "all", label: "All studios", hint: "Every studio that is not archived, new ones too" },
  { key: "paid", label: "Paying", hint: "Plan is paid and active" },
  { key: "trial", label: "On trial", hint: "Free trial still running" },
  { key: "trial_ending", label: "Trial ends in 3 days", hint: "Good time for an offer" },
  { key: "expired", label: "Plan ended", hint: "In grace days or view-only" },
  { key: "inactive", label: "Not using the app", hint: "No use for more than 14 days" },
  { key: "plan", label: "One plan", hint: "Studios on the plan you pick" },
  { key: "pick", label: "Pick studios", hint: "Only the studios you choose" },
];
const SEG_LABEL = Object.fromEntries(SEGMENTS.map(s => [s.key, s.label]));

/** Pages a notice's button can open. */
const PAGES: { path: string; label: string }[] = [
  { path: "/billing", label: "Plan & billing" },
  { path: "/dashboard", label: "Dashboard" },
  { path: "/programs", label: "Programs" },
  { path: "/leads", label: "Leads" },
  { path: "/settings", label: "Settings" },
  { path: "/support", label: "Support" },
];

type Status = "draft" | "scheduled" | "live" | "ended";
const STATUS: Record<Status, { label: string; cls: string }> = {
  live: { label: "Live", cls: "bg-emerald-500/15 text-emerald-300" },
  scheduled: { label: "Scheduled", cls: "bg-sky-500/15 text-sky-300" },
  draft: { label: "Draft", cls: "bg-slate-500/20 text-slate-300" },
  ended: { label: "Ended", cls: "bg-slate-700/60 text-slate-400" },
};

interface Row {
  id: string; title: string; content: string; kind: NoticeKind; status: Status; segment?: string | null; targetAll: boolean;
  targetCompanyIds: string[]; planId?: string | null; targetPlanIds?: string[]; imageUrl: string | null; buttonLabel: string | null; buttonPath: string | null;
  showBanner: boolean; emailOwners: boolean; emailedAt: string | null; startsAt: string; expiresAt: string | null;
  isTask: boolean; done: number | null; everyVisit?: boolean;
  recipients: number | null; sentByName: string | null; createdAt: string; seen: number; opened: number; closed: number;
}

interface Form {
  id: string | null; kind: NoticeKind; title: string; content: string; imageUrl: string | null;
  buttonLabel: string; buttonPath: string; segment: string; planId: string; picked: { id: string; name: string }[];
  startsAt: string; endsAt: string; showBanner: boolean; emailOwners: boolean; isTask: boolean; everyVisit: boolean;
}
const EMPTY: Form = {
  id: null, kind: "update", title: "", content: "", imageUrl: null, buttonLabel: "", buttonPath: "", segment: "all", planId: "",
  picked: [], startsAt: "", endsAt: "", showBanner: true, emailOwners: false, isTask: false, everyVisit: false,
};

/** ISO → the value a datetime-local box wants, in this computer's time. */
function localInput(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
const toIso = (v: string) => (v ? new Date(v).toISOString() : null);

export default function NoticesAdminPage() {
  const me = getPlatformUser();
  const canSend = can(me, "communication.send");
  const [list, setList] = useState<Row[]>([]);
  const [filter, setFilter] = useState<Status | "all">("all");
  const [plans, setPlans] = useState<{ id: string; name: string }[]>([]);
  const [f, setF] = useState<Form>(EMPTY);
  const [audFetched, setAud] = useState<{ count: number; studios: { id: string; name: string }[] } | null>(null);
  const [busy, setBusy] = useState<"" | "draft" | "send" | "image">("");
  const [msg, setMsg] = useState<{ error?: string; ok?: string }>({});
  const text = useRef<HTMLTextAreaElement>(null);
  const formTop = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const r = await fetch(`${API}/admin/announcements`, { headers: H() });
    if (r.ok) setList(await r.json());
  }, []);
  useEffect(() => {
    const t = setTimeout(load, 0);
    fetch(`${API}/admin/plans`, { headers: H() }).then(r => r.ok ? r.json() : []).then((p: { id: string; name: string }[]) => setPlans(Array.isArray(p) ? p : [])).catch(() => {});
    return () => clearTimeout(t);
  }, [load]);

  const pickedKey = f.picked.map(p => p.id).join(",");
  const nobody = (f.segment === "plan" && !f.planId) || (f.segment === "pick" && !pickedKey);
  const aud = nobody ? { count: 0, studios: [] } : audFetched;
  useEffect(() => {
    if (nobody) return;
    const qs = new URLSearchParams({ segment: f.segment });
    if (f.segment === "plan") qs.set("planId", f.planId);
    if (f.segment === "pick") qs.set("companyIds", pickedKey);
    let alive = true;
    fetch(`${API}/admin/announcements/audience?${qs}`, { headers: H() }).then(r => r.ok ? r.json() : null).then(d => { if (alive) setAud(d); });
    return () => { alive = false; };
  }, [f.segment, f.planId, pickedKey, nobody]);

  /** Wrap the selected words (or add a "- " line) in the details box. */
  function mark(kind: "bold" | "list" | "link") {
    const el = text.current;
    if (!el) return;
    const { selectionStart: a, selectionEnd: b, value } = el;
    const sel = value.slice(a, b);
    let ins = sel;
    if (kind === "bold") ins = `**${sel || "bold words"}**`;
    if (kind === "list") ins = (a > 0 && value[a - 1] !== "\n" ? "\n" : "") + (sel ? sel.split("\n").map(l => `- ${l}`).join("\n") : "- ");
    if (kind === "link") ins = `[${sel || "link words"}](https://)`;
    const next = value.slice(0, a) + ins + value.slice(b);
    setF(x => ({ ...x, content: next.slice(0, 5000) }));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(a + ins.length, a + ins.length); });
  }

  async function upload(file: File) {
    setMsg({});
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) { setMsg({ error: "Pick a JPG, PNG or WebP picture." }); return; }
    if (file.size > 3 * 1024 * 1024) { setMsg({ error: "The picture must be under 3 MB." }); return; }
    setBusy("image");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const r = await fetch(`${API}/admin/announcements/image`, { method: "POST", headers: { Authorization: `Bearer ${token()}` }, body: fd });
      const b = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(b.message || "Could not upload the picture.");
      setF(x => ({ ...x, imageUrl: b.url }));
    } catch (e) { setMsg({ error: (e as Error).message }); } finally { setBusy(""); }
  }

  async function save(draft: boolean) {
    setMsg({});
    const starts = toIso(f.startsAt);
    const later = !!starts && new Date(starts) > new Date();
    if (!draft) {
      if (!aud?.count) { setMsg({ error: "No studios are in this group." }); return; }
      const who = `${aud.count} studio${aud.count === 1 ? "" : "s"}`;
      const how = [f.showBanner ? "a banner after login" : null, "the bell → Notices", f.emailOwners ? "an email to each owner" : null].filter(Boolean).join(", ");
      const ok = await askConfirm({
        title: f.id ? "Save and send this notice?" : later ? "Schedule this notice?" : "Send this notice?",
        message: `"${f.title.trim()}" goes to ${who}${later ? ` on ${fmtWhen(starts)}` : " now"}: ${how}.`,
        confirmLabel: later ? "Schedule" : "Send",
      });
      if (!ok) return;
    }
    setBusy(draft ? "draft" : "send");
    try {
      const body = {
        title: f.title.trim(), content: f.content.trim(), kind: f.kind, segment: f.segment,
        planId: f.segment === "plan" ? f.planId : undefined,
        companyIds: f.segment === "pick" ? f.picked.map(p => p.id) : undefined,
        imageUrl: f.imageUrl, buttonLabel: f.buttonLabel.trim() || null, buttonPath: f.buttonPath.trim() || null,
        startsAt: starts, endsAt: toIso(f.endsAt), showBanner: f.showBanner, emailOwners: f.emailOwners, isTask: f.isTask, everyVisit: f.showBanner && f.everyVisit, draft,
      };
      const r = await fetch(f.id ? `${API}/admin/announcements/notice/${f.id}` : `${API}/admin/announcements/notice`, {
        method: f.id ? "PUT" : "POST", headers: H(), body: JSON.stringify(body),
      });
      const b = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(Array.isArray(b.message) ? b.message[0] : b.message || "Could not save.");
      setMsg({
        ok: draft ? "Saved as a draft." : b.status === "scheduled"
          ? `Scheduled for ${b.recipients} studio${b.recipients === 1 ? "" : "s"}.`
          : `Sent to ${b.recipients} studio${b.recipients === 1 ? "" : "s"}${b.emailed ? ` · ${b.emailed} email${b.emailed === 1 ? "" : "s"} sent` : ""}.`,
      });
      setF(EMPTY);
      load();
    } catch (e) { setMsg({ error: (e as Error).message }); } finally { setBusy(""); }
  }

  function edit(a: Row) {
    setMsg({});
    setF({
      id: a.id, kind: a.kind, title: a.title, content: a.content, imageUrl: a.imageUrl, buttonLabel: a.buttonLabel ?? "", buttonPath: a.buttonPath ?? "",
      segment: a.segment && SEG_LABEL[a.segment] ? a.segment : a.targetAll ? "all" : "pick",
      planId: a.planId ?? a.targetPlanIds?.[0] ?? "",
      picked: a.segment === "pick" || (!a.segment && !a.targetAll) ? a.targetCompanyIds.map(id => ({ id, name: "" })) : [],
      startsAt: a.status === "draft" ? "" : localInput(a.startsAt), endsAt: localInput(a.expiresAt), showBanner: a.showBanner, emailOwners: a.emailOwners, isTask: a.isTask, everyVisit: !!a.everyVisit,
    });
    formTop.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  async function act(a: Row, what: "end" | "copy" | "delete") {
    if (what === "end" && !(await askConfirm({ message: `End "${a.title}" now? Studios stop seeing the banner; it stays in their list as ended.`, confirmLabel: "End now" }))) return;
    if (what === "delete" && !(await askConfirm({ message: `Delete "${a.title}"? It disappears from every studio's list too.`, danger: true }))) return;
    const r = await fetch(what === "delete" ? `${API}/admin/announcements/${a.id}` : `${API}/admin/announcements/${a.id}/${what}`, { method: what === "delete" ? "DELETE" : "POST", headers: H() });
    if (!r.ok) { setMsg({ error: "Could not do that. Try again." }); return; }
    if (what === "copy") { setMsg({ ok: "Copied as a new draft." }); }
    load();
  }

  const ready = f.title.trim().length >= 3 && f.content.trim().length >= 3
    && (f.segment !== "plan" || !!f.planId) && (f.segment !== "pick" || f.picked.length > 0)
    && (!f.buttonLabel.trim() === !f.buttonPath.trim());
  const shown = list.filter(a => filter === "all" || a.status === filter);
  const preview: Notice = {
    id: "preview", title: f.title.trim() || "Your heading shows here", content: f.content.trim() || "The details show here.",
    kind: f.kind, imageUrl: f.imageUrl, buttonLabel: f.buttonLabel || null, buttonPath: f.buttonPath || null, showBanner: f.showBanner,
    startsAt: toIso(f.startsAt) ?? new Date().toISOString(), expiresAt: toIso(f.endsAt), live: true, seen: false, opened: false, closed: false, isTask: f.isTask, done: null, everyVisit: f.everyVisit,
  };

  return (
    <Page title="Notices" sub="News, offers and updates for studios. They show as a banner after login and stay in the bell → Notices.">
      <Msg {...msg} />
      {canSend && (
        <div ref={formTop} className="scroll-mt-4">
          <Panel title={f.id ? "Edit notice" : "New notice"}>
            <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_420px]">
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <span className="text-xs text-slate-400">Kind</span>
                  <div className="flex flex-wrap gap-1.5">
                    {(Object.keys(KIND) as NoticeKind[]).map(k => (
                      <button key={k} type="button" onClick={() => setF({ ...f, kind: k })} aria-pressed={f.kind === k}
                        className={cn("h-8 px-3 rounded-full text-xs font-semibold border", f.kind === k ? "bg-indigo-600 border-indigo-500 text-white" : "border-slate-600 text-slate-300 hover:bg-slate-700")}>
                        {KIND[k].label}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="block space-y-1"><span className="text-xs text-slate-400">Heading <span className="text-slate-500">({f.title.length}/120)</span></span>
                  <input value={f.title} maxLength={120} onChange={e => setF({ ...f, title: e.target.value })} placeholder="e.g. Winter offer: 20% off yearly plans" className={inp} /></label>

                <div className="space-y-1">
                  <span className="text-xs text-slate-400">Details</span>
                  <div className="rounded-lg bg-slate-900 border border-slate-700 focus-within:border-indigo-500">
                    <div className="flex items-center gap-1 px-2 py-1.5 border-b border-slate-700">
                      <button type="button" onClick={() => mark("bold")} title="Bold" aria-label="Bold" className="w-8 h-8 rounded-md text-slate-300 hover:bg-slate-700 flex items-center justify-center"><Bold className="w-4 h-4" /></button>
                      <button type="button" onClick={() => mark("list")} title="List" aria-label="List" className="w-8 h-8 rounded-md text-slate-300 hover:bg-slate-700 flex items-center justify-center"><List className="w-4 h-4" /></button>
                      <button type="button" onClick={() => mark("link")} title="Link (https only)" aria-label="Link" className="w-8 h-8 rounded-md text-slate-300 hover:bg-slate-700 flex items-center justify-center"><Link2 className="w-4 h-4" /></button>
                      <span className="ml-auto text-[11px] text-slate-500">{f.content.length}/5000</span>
                    </div>
                    <textarea ref={text} value={f.content} rows={7} maxLength={5000} onChange={e => setF({ ...f, content: e.target.value })}
                      placeholder={"What changed and what the studio should do.\n- One point per line starting with a dash"}
                      className="w-full bg-transparent p-3 text-sm text-white placeholder:text-slate-600 outline-none resize-y" />
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-1">
                    <span className="text-xs text-slate-400">Picture (optional)</span>
                    {f.imageUrl ? (
                      <div className="relative h-[92px] rounded-lg overflow-hidden border border-slate-700">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={f.imageUrl} alt="" className="w-full h-full object-cover" />
                        <button type="button" onClick={() => setF({ ...f, imageUrl: null })} aria-label="Remove picture" className="absolute right-1.5 top-1.5 w-7 h-7 rounded-full bg-black/70 text-white flex items-center justify-center"><X className="w-3.5 h-3.5" /></button>
                      </div>
                    ) : (
                      <label className="h-[92px] rounded-lg border border-dashed border-slate-600 hover:border-indigo-500 text-slate-400 text-xs flex flex-col items-center justify-center gap-1 cursor-pointer">
                        {busy === "image" ? <Loader2 className="w-5 h-5 animate-spin" /> : <ImagePlus className="w-5 h-5" />}
                        <span>JPG, PNG or WebP, up to 3 MB. Wide works best.</span>
                        <span className="text-slate-500">Without one, a picture is made from the kind and heading.</span>
                        <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; if (file) upload(file); }} />
                      </label>
                    )}
                  </div>
                  <div className="space-y-1">
                    <span className="text-xs text-slate-400">Button (optional)</span>
                    <input value={f.buttonLabel} maxLength={60} onChange={e => setF({ ...f, buttonLabel: e.target.value })} placeholder="e.g. See plans" className={inp} />
                    <select value={PAGES.some(p => p.path === f.buttonPath) ? f.buttonPath : f.buttonPath ? "custom" : ""}
                      onChange={e => setF({ ...f, buttonPath: e.target.value === "custom" ? "/" : e.target.value })} className={inp} aria-label="Page the button opens">
                      <option value="">No button</option>
                      {PAGES.map(p => <option key={p.path} value={p.path}>Opens {p.label}</option>)}
                      <option value="custom">Another page…</option>
                    </select>
                    {f.buttonPath && !PAGES.some(p => p.path === f.buttonPath) && (
                      <input value={f.buttonPath} maxLength={200} onChange={e => setF({ ...f, buttonPath: e.target.value })} placeholder="/settings?pane=team" className={inp} aria-label="Page path" />
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs text-slate-400">Who gets it</span>
                  <div className="flex flex-wrap gap-1.5">
                    {SEGMENTS.map(s => (
                      <button key={s.key} type="button" onClick={() => setF({ ...f, segment: s.key })} aria-pressed={f.segment === s.key} title={s.hint}
                        className={cn("h-8 px-3 rounded-full text-xs font-semibold border", f.segment === s.key ? "bg-indigo-600 border-indigo-500 text-white" : "border-slate-600 text-slate-300 hover:bg-slate-700")}>
                        {s.label}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-slate-500">{SEGMENTS.find(s => s.key === f.segment)?.hint}</p>
                  {f.segment === "plan" && (
                    <select value={f.planId} onChange={e => setF({ ...f, planId: e.target.value })} className={inp} aria-label="Plan">
                      <option value="">Pick a plan…</option>
                      {plans.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                  )}
                  {f.segment === "pick" && <StudioPicker picked={f.picked} names={aud?.studios ?? []} onChange={picked => setF({ ...f, picked })} />}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1"><span className="text-xs text-slate-400">Starts (empty = now)</span>
                    <input type="datetime-local" value={f.startsAt} onChange={e => setF({ ...f, startsAt: e.target.value })} className={inp} /></label>
                  <label className="space-y-1"><span className="text-xs text-slate-400">Ends (empty = until you end it)</span>
                    <input type="datetime-local" value={f.endsAt} onChange={e => setF({ ...f, endsAt: e.target.value })} className={inp} /></label>
                </div>

                <div className="space-y-2">
                  <label className="flex items-start gap-2 text-sm text-slate-300">
                    <input type="checkbox" checked={f.isTask} onChange={e => setF({ ...f, isTask: e.target.checked })} className="accent-indigo-500 mt-1" />
                    <CircleCheck className="w-4 h-4 text-slate-400 mt-0.5" />
                    <span>This asks the studio to do something
                      <span className="block text-[11px] text-slate-500">Shows a Mark as done button. The owner or a manager marks it once for the whole studio; then nobody there sees the banner.</span>
                    </span>
                  </label>
                  <label className="flex items-center gap-2 text-sm text-slate-300">
                    <input type="checkbox" checked={f.showBanner} onChange={e => setF({ ...f, showBanner: e.target.checked })} className="accent-indigo-500" />
                    <Megaphone className="w-4 h-4 text-slate-400" />Show as a banner after login (until closed with X)
                  </label>
                  {f.showBanner && (
                    <label className="flex items-start gap-2 text-sm text-slate-300 pl-6">
                      <input type="checkbox" checked={f.everyVisit} onChange={e => setF({ ...f, everyVisit: e.target.checked })} className="accent-indigo-500 mt-1" />
                      <span>Show it every time the app is opened
                        <span className="block text-[11px] text-slate-500">For important notices only. X hides it until the next time; it stops when the notice ends.</span>
                      </span>
                    </label>
                  )}
                  <label className="flex items-center gap-2 text-sm text-slate-300">
                    <input type="checkbox" checked={f.emailOwners} onChange={e => setF({ ...f, emailOwners: e.target.checked })} className="accent-indigo-500" />
                    <Mail className="w-4 h-4 text-slate-400" />Also email the studio owners (once, when it starts)
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Btn loading={busy === "send"} disabled={!ready || !aud?.count || !!busy} onClick={() => save(false)}>
                    {toIso(f.startsAt) && new Date(toIso(f.startsAt)!) > new Date() ? "Schedule" : f.id ? "Save and send" : "Send"}{aud ? ` to ${aud.count}` : ""}
                  </Btn>
                  <Btn variant="ghost" loading={busy === "draft"} disabled={f.title.trim().length < 3 || f.content.trim().length < 3 || !!busy} onClick={() => save(true)}>Save draft</Btn>
                  {(f.id || f.title || f.content) && <Btn variant="ghost" onClick={() => { setF(EMPTY); setMsg({}); }}>{f.id ? "Cancel edit" : "Clear"}</Btn>}
                  <span className="text-xs text-slate-400 inline-flex items-center gap-1.5 ml-auto"><Users className="w-3.5 h-3.5" />{aud ? `${aud.count} studio${aud.count === 1 ? "" : "s"}` : "…"}</span>
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-xs text-slate-400">How studios see it</span>
                <div className="rounded-[22px] bg-[#F6F5FA] p-3">
                  <div className="rounded-[18px] bg-white overflow-hidden shadow-[0_12px_32px_-16px_rgba(22,18,40,.35)]">
                    <NoticeArt n={preview} className="h-[170px]" />
                    <div className="p-5 space-y-2.5">
                      <NoticeMeta n={preview} />
                      <p className="text-[19px] leading-[1.25] font-extrabold text-[#17151F]">{preview.title}</p>
                      <NoticeText text={preview.content} className="text-[14px]" />
                      {preview.buttonLabel && preview.buttonPath && (
                        <span className="inline-flex h-10 px-4 rounded-full bg-[#5B3FD0] text-white text-[13px] font-bold items-center">{preview.buttonLabel}</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </Panel>
        </div>
      )}

      <Panel title="All notices">
        <div className="flex flex-wrap gap-1.5 mb-4">
          {(["all", "live", "scheduled", "draft", "ended"] as const).map(s => (
            <button key={s} type="button" onClick={() => setFilter(s)} aria-pressed={filter === s}
              className={cn("h-8 px-3 rounded-full text-xs font-semibold border", filter === s ? "bg-slate-200 border-slate-200 text-slate-900" : "border-slate-600 text-slate-300 hover:bg-slate-700")}>
              {s === "all" ? "All" : STATUS[s].label} · {s === "all" ? list.length : list.filter(a => a.status === s).length}
            </button>
          ))}
        </div>
        {shown.length === 0 ? <p className="text-sm text-slate-500">Nothing here yet.</p> : (
          <div className="-mx-5 -mb-5 divide-y divide-slate-700/60">
            {shown.map(a => (
              <div key={a.id} className={cn("flex items-start gap-3 px-5 py-4", a.status === "ended" && "opacity-60")}>
                <div className="w-20 h-14 rounded-lg overflow-hidden flex-shrink-0"><NoticeArt n={a} compact className="w-full h-full" /></div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={cn("h-5 px-2 rounded-full text-[11px] font-bold inline-flex items-center", STATUS[a.status].cls)}>{STATUS[a.status].label}</span>
                    <span className="text-[11px] font-semibold" style={{ color: KIND[a.kind]?.chip }}>{KIND[a.kind]?.label}</span>
                    {a.isTask && <span className="text-[11px] font-semibold text-amber-300 inline-flex items-center gap-1"><CircleCheck className="w-3 h-3" />Task</span>}
                    {!a.showBanner && <span className="text-[11px] text-slate-500">No banner</span>}
                    {a.showBanner && a.everyVisit && <span className="text-[11px] font-semibold text-sky-300">Every visit</span>}
                    {a.emailOwners && <span className="text-[11px] text-slate-400 inline-flex items-center gap-1"><Mail className="w-3 h-3" />{a.emailedAt ? "Emailed" : "Email on start"}</span>}
                  </div>
                  <p className="mt-1 text-sm font-semibold text-white">{a.title}</p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {a.segment ? SEG_LABEL[a.segment] ?? a.segment : a.targetAll ? "All studios" : "Some studios"}
                    {a.recipients != null && ` · ${a.recipients} studios`}
                    {a.status !== "draft" && ` · ${a.status === "scheduled" ? "starts" : "from"} ${fmtWhen(a.startsAt)}`}
                    {a.expiresAt && ` · ${a.status === "ended" ? "ended" : "ends"} ${fmtWhen(a.expiresAt)}`}
                    {a.sentByName && ` · by ${a.sentByName}`}
                  </p>
                  {a.status !== "draft" && a.status !== "scheduled" && (
                    <p className="text-[11px] text-slate-400 mt-1 tabular-nums">{a.seen} saw it · {a.opened} opened · {a.closed} closed the banner</p>
                  )}
                  {a.isTask && a.status !== "draft" && <TaskProgress row={a} canSend={canSend} onMsg={setMsg} />}
                </div>
                {canSend && (
                  <div className="flex gap-1 flex-shrink-0">
                    {a.status !== "ended" && <IconBtn label="Edit" onClick={() => edit(a)}><Pencil className="w-4 h-4" /></IconBtn>}
                    {(a.status === "live" || a.status === "scheduled") && <IconBtn label="End now" onClick={() => act(a, "end")}><Square className="w-4 h-4" /></IconBtn>}
                    <IconBtn label="Copy as a new draft" onClick={() => act(a, "copy")}><Copy className="w-4 h-4" /></IconBtn>
                    <IconBtn label="Delete" danger onClick={() => act(a, "delete")}><Trash2 className="w-4 h-4" /></IconBtn>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Panel>
    </Page>
  );
}

function IconBtn({ label, danger, onClick, children }: { label: string; danger?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label}
      className={cn("w-9 h-9 rounded-lg text-slate-400 hover:bg-slate-700 flex items-center justify-center", danger ? "hover:text-red-300" : "hover:text-white")}>
      {children}
    </button>
  );
}

/** Search studios by name and pick them one by one. */
function StudioPicker({ picked, names, onChange }: { picked: { id: string; name: string }[]; names: { id: string; name: string }[]; onChange: (p: { id: string; name: string }[]) => void }) {
  const [q, setQ] = useState("");
  const [found, setFound] = useState<{ id: string; name: string; slug: string }[]>([]);
  useEffect(() => {
    let alive = true;
    const t = setTimeout(() => {
      fetch(`${API}/admin/announcements/studios?q=${encodeURIComponent(q)}`, { headers: H() })
        .then(r => r.ok ? r.json() : []).then(d => { if (alive) setFound(Array.isArray(d) ? d : []); }).catch(() => {});
    }, 250);
    return () => { alive = false; clearTimeout(t); };
  }, [q]);
  const nameOf = (p: { id: string; name: string }) => p.name || names.find(n => n.id === p.id)?.name || "Studio";
  const has = (id: string) => picked.some(p => p.id === id);
  return (
    <div className="rounded-lg border border-slate-700 bg-slate-900/60 p-2 space-y-2">
      {picked.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {picked.map(p => (
            <span key={p.id} className="h-7 pl-2.5 pr-1 rounded-full bg-indigo-600/25 text-indigo-100 text-xs inline-flex items-center gap-1">
              {nameOf(p)}
              <button type="button" onClick={() => onChange(picked.filter(x => x.id !== p.id))} aria-label={`Remove ${nameOf(p)}`} className="w-5 h-5 rounded-full hover:bg-white/10 flex items-center justify-center"><X className="w-3 h-3" /></button>
            </span>
          ))}
        </div>
      )}
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search studios by name" className={cn(inp, "pl-8")} aria-label="Search studios" />
      </div>
      <ul className="max-h-40 overflow-y-auto">
        {found.map(s => (
          <li key={s.id}>
            <button type="button" disabled={has(s.id)} onClick={() => onChange([...picked, { id: s.id, name: s.name }])}
              className="w-full text-left px-2 py-1.5 rounded-md text-xs text-slate-200 hover:bg-slate-700 disabled:opacity-40 flex justify-between gap-2">
              <span className="truncate">{s.name}</span><span className="text-slate-500 truncate">{has(s.id) ? "Added" : s.slug}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Task notice: how many studios did it, who still has to, and a reminder for the rest. */
function TaskProgress({ row, canSend, onMsg }: { row: Row; canSend: boolean; onMsg: (m: { error?: string; ok?: string }) => void }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<{ done: { id: string; name: string; byName: string; at: string }[]; pending: { id: string; name: string }[] } | null>(null);
  const [busy, setBusy] = useState(false);
  async function load() {
    const r = await fetch(`${API}/admin/announcements/${row.id}/progress`, { headers: H() });
    if (r.ok) setData(await r.json());
  }
  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next && !data) await load();
  }
  async function remind() {
    const left = data?.pending.length ?? Math.max(0, (row.recipients ?? 0) - (row.done ?? 0));
    if (!(await askConfirm({ title: "Remind the rest?", message: `The banner comes back for people in ${left} studio${left === 1 ? "" : "s"} that have not done it, even if they closed it. Studios that did it are left alone.`, confirmLabel: "Remind" }))) return;
    setBusy(true);
    const r = await fetch(`${API}/admin/announcements/${row.id}/remind`, { method: "POST", headers: H() });
    const b = await r.json().catch(() => ({}));
    setBusy(false);
    onMsg(r.ok ? { ok: `Reminded ${b.studios} studio${b.studios === 1 ? "" : "s"}.` } : { error: b.message || "Could not remind." });
  }
  const total = row.recipients ?? 0;
  const done = row.done ?? 0;
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className="mt-2 max-w-[520px]">
      <div className="flex items-center gap-2.5">
        <div className="flex-1 h-1.5 rounded-full bg-slate-700 overflow-hidden"><div className="h-full rounded-full bg-emerald-400" style={{ width: `${pct}%` }} /></div>
        <span className="text-[11px] font-semibold text-emerald-300 tabular-nums whitespace-nowrap">{done} of {total} studios done</span>
        <button type="button" onClick={toggle} className="text-[11px] font-semibold text-indigo-300 hover:text-indigo-200">{open ? "Hide" : "See who"}</button>
        {canSend && row.status === "live" && done < total && (
          <button type="button" disabled={busy} onClick={remind} className="text-[11px] font-semibold text-amber-300 hover:text-amber-200 inline-flex items-center gap-1 disabled:opacity-50"><Bell className="w-3 h-3" />Remind the rest</button>
        )}
      </div>
      {open && (
        <div className="mt-2 grid gap-3 sm:grid-cols-2 text-[11px]">
          <div>
            <p className="font-semibold text-slate-300 mb-1">Not done yet · {data?.pending.length ?? "…"}</p>
            <ul className="space-y-0.5 max-h-40 overflow-y-auto">{data?.pending.map(c => <li key={c.id} className="text-slate-400 truncate">· {c.name}</li>)}</ul>
          </div>
          <div>
            <p className="font-semibold text-slate-300 mb-1">Done · {data?.done.length ?? "…"}</p>
            <ul className="space-y-0.5 max-h-40 overflow-y-auto">{data?.done.map(c => <li key={c.id} className="text-slate-400 truncate">· {c.name} <span className="text-slate-500">by {c.byName}, {fmtWhen(c.at)}</span></li>)}</ul>
          </div>
        </div>
      )}
    </div>
  );
}
