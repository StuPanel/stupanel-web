"use client";

/**
 * Member panel: money I paid from my own pocket for a program (transport, food…).
 * I add it → the studio approves (maybe a different amount, with a reason) or declines →
 * once approved it is part of my bill on that program and the studio owes it to me.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Camera, Check, Edit3, FileImage, Loader2, Plus, ReceiptText, Trash2 } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { fmtDate, formatCurrency, currencySymbol, currencyPad } from "@/lib/format";
import { cn } from "@/lib/utils";
import { askConfirm, notify } from "@/components/feedback";
import { Field, FormDrawer, inputCls } from "@/components/ui/form-kit";
import { Chip, Empty, Section, card, linkBtn, softBtn } from "@/components/ui/profile-page";
import { CLAIM_CATS, CLAIM_STATUS, CatIcon, MoreClaims, catLabel, claimsOf, type Claim } from "@/components/team-costs";
import { NotFresh, NotLoaded } from "@/components/ui/section-state";
import { saidNo, useOpenSend, windowIsKept } from "@/lib/open-send";
import { sendJson } from "@/lib/saver";
import { useGrown } from "@/lib/use-grown";
import { isRec } from "@/lib/use-section";
import { costsChanged } from "@/lib/waiting-costs";
import { todayStr } from "@/lib/member-prefs";

/** Shrink a phone photo of a receipt: longest side 1600 px, JPG, kept under ~400 KB. */
async function smallReceipt(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error("That file isn't a picture we can read")); i.src = url; });
    const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#FFFFFF"; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    let q = 0.82, blob: Blob | null = null;
    do { blob = await new Promise<Blob | null>(ok => c.toBlob(ok, "image/jpeg", q)); q -= 0.1; } while (blob && blob.size > 400 * 1024 && q > 0.35);
    if (!blob) throw new Error("Couldn't prepare the photo");
    return blob;
  } finally { URL.revokeObjectURL(url); }
}

type Body = { category: string; amount: number; spentOn: string | null; note: string | null };
type Form = { id?: string; category: string; amount: string; spentOn: string; note: string; file: File | null; fileUrl?: string; receiptUrl: string | null; dropReceipt: boolean; status?: Claim["status"] };
const empty = (): Form => ({ category: "transport", amount: "", spentOn: todayStr(), note: "", file: null, receiptUrl: null, dropReceipt: false });
const same = (c: Claim, b: Body) => c.category === b.category && Math.abs(c.amount - b.amount) < 0.009 && (c.spentOn ?? null) === b.spentOn && (c.note ?? null) === b.note;

/** Receipt photos (or their removal) that did not go through, by cost. The cost itself is saved: only this is tried again. */
const receipts = new Map<string, { blob: Blob | null; why: string; busy: boolean }>();
const heard = new Set<() => void>();
let round = 0;
const setReceipt = (id: string, v: { blob: Blob | null; why: string; busy: boolean } | null) => { if (v) receipts.set(id, v); else receipts.delete(id); round++; heard.forEach(f => f()); };
const useReceipts = () => useSyncExternalStore(f => { heard.add(f); return () => { heard.delete(f); }; }, () => round, () => 0);
/** Puts the photo on its cost (`blob` null: takes it off). Done twice it is the same. */
async function sendReceipt(id: string, blob: Blob | null): Promise<boolean> {
  setReceipt(id, { blob, why: "", busy: true });
  const fd = new FormData(), stop = new AbortController(), late = setTimeout(() => stop.abort(), 60_000);
  if (blob) fd.append("file", blob, "receipt.jpg");
  const r = await apiFetch(`${API}/member/claims/${id}/receipt`, { ...(blob ? { method: "POST", body: fd } : { method: "DELETE" }), signal: stop.signal }).catch(() => null);
  clearTimeout(late);
  if (r?.ok) { setReceipt(id, null); return true; }
  const d: unknown = r ? await r.json().catch(() => null) : null;
  setReceipt(id, { blob, busy: false, why: r && saidNo(r.status) && isRec(d) && typeof d.message === "string" ? d.message : "" });
  return false;
}

/** My costs on one program (with "Add a cost"), or on all programs when `bookingId` is not given. */
export function MyCosts({ bookingId, title = "Costs I paid", canAdd = true, onChanged }: { bookingId?: string; title?: string; canAdd?: boolean; onChanged?: () => void }) {
  const list = useGrown(`${API}/member/claims${bookingId ? `?bookingId=${encodeURIComponent(bookingId)}` : ""}`, claimsOf, 50), rows = list.rows ?? [];
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  /** A new cost that was sent and has no sure answer yet. It keeps its id, so it can't become two. */
  const sent = useOpenSend<Body>(`cost:${bookingId ?? ""}`), waits = busy ? null : sent.open, { clear } = sent;
  useReceipts();
  const { load } = list;
  const changed = () => { void load({ old: true }); costsChanged(); onChanged?.(); };

  // It did arrive: it stands in the list.
  const arrived = waits ? rows.find(c => c.id === waits.id) : undefined, found = !!arrived;
  useEffect(() => {
    if (!arrived) return;
    clear(arrived.id); notify("Your cost was sent to the studio");
    // A photo was chosen, or something else was written since: the form goes on with this cost.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setForm(f => (!f || f.id ? f : f.file || f.amount !== String(arrived.amount) || f.category !== arrived.category || f.note.trim() !== (arrived.note ?? "") || f.spentOn !== (arrived.spentOn ?? "") ? { ...f, id: arrived.id, status: arrived.status, receiptUrl: arrived.receiptUrl } : null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [found]);

  if (!bookingId && list.state === "loading") return null;
  if (!bookingId && list.state === "ready" && !list.failed && list.total === 0) return null; // overview: surely nothing to show

  const open = (c?: Claim) => setForm(c ? { id: c.id, category: c.category, amount: String(c.amount), spentOn: c.spentOn ?? "", note: c.note ?? "", file: null, receiptUrl: c.receiptUrl, dropReceipt: false, status: c.status }
    // The one without an answer comes back first, as it was written.
    : waits ? { ...empty(), category: waits.body.category, amount: String(waits.body.amount), spentOn: waits.body.spentOn ?? "", note: waits.body.note ?? "" } : empty());
  const set = (p: Partial<Form>) => setForm(f => (f ? { ...f, ...p } : f));

  /** A new cost: sent, or sent once more with the same id. The cost as the server has it, or null (said why). */
  async function create(body: Body, id?: string): Promise<Claim | null> {
    const x = sent.start(body, id);
    const r = await sendJson("POST", "/member/claims", { ...body, bookingId, submissionId: x.id });
    if (r.status >= 200 && r.status < 300 && r.data?.id === x.id) { clear(x.id); return r.data as unknown as Claim; }
    if (saidNo(r.status)) { clear(x.id); notify(r.message || "Couldn't save", { error: true }); changed(); return null; }
    if (!form?.file) windowIsKept();
    notify("No answer came, so it is not known if the studio has this cost. Send it again: it is never added twice.", { error: true });
    void load();
    return null;
  }
  async function save() {
    if (busy || !form || (!bookingId && !form.id)) return;
    const amount = Math.round(Number(form.amount.replace(/,/g, "")) * 100) / 100;
    if (!(amount > 0)) { notify("Write the amount you paid", { error: true }); return; }
    if (form.category === "other" && !form.note.trim()) { notify("Write what the money was for", { error: true }); return; }
    setBusy(true);
    try {
      // The photo is made ready first: one that can't be read is said before anything is sent.
      let blob: Blob | null = null;
      if (form.file) try { blob = await smallReceipt(form.file); } catch (e) { notify(`${e instanceof Error ? e.message : "Couldn't prepare the photo"}. Nothing was sent yet: choose another photo or remove it.`, { error: true }); return; }
      const body: Body = { category: form.category, amount, spentOn: form.spentOn || null, note: form.note.trim() || null };
      let id = form.id, again = form.status === "rejected";
      if (!id) {
        const c = await create(body, sent.open?.id);
        if (!c) return;
        id = c.id; again = false;
        // From here on it is this cost: pressing Send once more changes it and never adds another.
        setForm(f => (f ? { ...f, id: c.id, status: c.status, receiptUrl: c.receiptUrl } : f));
        if (!same(c, body) && !(await change(c.id, body))) return;
      } else if (!(await change(id, body))) return;
      const wish = blob !== null || (form.dropReceipt && !!form.receiptUrl), went = !wish || await sendReceipt(id, blob);
      const word = form.id ? (again ? "Sent again to the studio" : "Saved") : "Sent to the studio";
      if (went) notify(word); else notify(`${word}, but the receipt photo ${blob ? "did not upload" : "was not removed"}. Try that again on the cost.`, { error: true });
      setForm(null); changed();
    } finally { setBusy(false); }
  }
  /** Changes a cost that is there. Sent twice it is the same. */
  async function change(id: string, body: Body): Promise<boolean> {
    const r = await sendJson("PATCH", `/member/claims/${id}`, body);
    if (r.status >= 200 && r.status < 300) return true;
    notify(saidNo(r.status) ? r.message || "Couldn't save" : "No answer came, so it is not known if the change was saved. Press the button again.", { error: true });
    changed();
    return false;
  }
  async function remove(c: Claim) {
    if (list.old || !(await askConfirm({ title: "Delete this cost?", message: `${catLabel(c.category)} · ${formatCurrency(c.amount)} — the studio will not see it any more.`, confirmLabel: "Delete", danger: true }))) return;
    const r = await sendJson("DELETE", `/member/claims/${c.id}`, {});
    if (r.status >= 200 && r.status < 300) setReceipt(c.id, null);
    else notify(saidNo(r.status) ? r.message || "Couldn't delete" : "No answer came. Your costs are read again, so you can see if it was deleted.", { error: true });
    changed();
  }
  async function tryReceipt(id: string, blob: Blob | null) { if (await sendReceipt(id, blob)) notify(blob ? "The receipt is added" : "The receipt is removed"); void load(); }

  const waiting = list.extra?.pending.sum ?? 0, approved = list.extra?.approved.sum ?? 0;
  const preview = form?.fileUrl ?? (form && !form.dropReceipt ? form.receiptUrl : null);

  return (
    <Section title={title} action={bookingId && canAdd && rows.length > 0 ? <button type="button" onClick={() => open()} className={linkBtn}><Plus className="w-3.5 h-3.5" />Add a cost</button> : undefined}>
      {waits && !form && !found && (
        <div role="alert" className="mb-3 rounded-[18px] bg-[#FFF6E5] text-[#5C3D00] px-4 py-3.5">
          <p className="text-[13.5px] leading-5"><b>{catLabel(waits.body.category)}, {formatCurrency(waits.body.amount)}: no answer came.</b> It is not known yet if the studio has this cost. Send it again: it is never added twice.</p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button type="button" onClick={() => open()} className="h-10 px-4 rounded-full bg-[#17151F] text-white text-[13px] font-semibold">Look and send again</button>
            <button type="button" onClick={() => { clear(waits.id); void load(); }} className="h-10 px-4 rounded-full bg-white text-[#5C3D00] text-[13px] font-semibold">Leave it</button>
          </div>
        </div>
      )}
      {list.failed && <NotFresh className="mb-3" what="Could not read your costs again. They may be a little old." onRetry={() => void load()} busy={list.busy} action="Try again" />}
      {list.state === "error" ? <div className={card}><NotLoaded what="Your costs did not load." onRetry={() => void load()} /></div>
        : list.state === "loading" ? <div role="status" aria-label="Loading" className={cn(card, "py-8 flex justify-center")}><Loader2 className="w-5 h-5 animate-spin text-[#7D5CEF]" /></div>
        : rows.length === 0 ? (
        <Empty icon={ReceiptText} title="Paid something for this program?" text="Transport, food, rented gear… Add it here. When the studio approves, it is added to what is due to you.">
          {canAdd && <button type="button" onClick={() => open()} className={softBtn}><Plus className="w-4 h-4" />Add a cost</button>}
        </Empty>
      ) : (
        <>
          <div className="space-y-2.5">
            {rows.map(c => {
              const st = CLAIM_STATUS[c.status];
              const editable = c.status !== "approved", photo = receipts.get(c.id);
              return (
                <div key={c.id} className={cn(card, "p-4")}>
                  <div className="flex items-start gap-3">
                    <span className="w-10 h-10 rounded-[12px] bg-[#F5F3FA] text-[#5B3FD0] flex items-center justify-center flex-shrink-0"><CatIcon v={c.category} className="w-[18px] h-[18px]" /></span>
                    <div className="flex-1 min-w-0">
                      <p className="text-[14.5px] font-semibold text-[#17151F] truncate">{catLabel(c.category)}{c.note ? ` · ${c.note}` : ""}</p>
                      <p className="text-[12.5px] text-[#6B6680] truncate">
                        {c.spentOn ? fmtDate(c.spentOn) : `Added ${fmtDate(c.createdAt)}`}
                        {!bookingId && c.program ? <> · <Link href={`/member/programs/${c.program.id}?tab=pay`} className="font-semibold text-[#5B3FD0] hover:underline">{c.program.eventName || c.program.bookingNumber}</Link></> : null}
                        {c.receiptUrl ? " · receipt added" : ""}
                      </p>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className="text-[15.5px] font-extrabold text-[#17151F] tabular-nums">{formatCurrency(c.approvedAmount ?? c.amount)}</p>
                      {c.approvedAmount != null && c.approvedAmount !== c.amount && <p className="text-[11.5px] text-[#8A8599] line-through tabular-nums">{formatCurrency(c.amount)}</p>}
                      <Chip tone={st.tone}>{st.label}</Chip>
                    </div>
                  </div>
                  {c.reviewNote && <p className={cn("mt-2 rounded-[12px] px-3 py-2 text-[13px]", c.status === "rejected" ? "bg-[#FDECEF] text-[#9C2340]" : "bg-[#F7F5FB] text-[#4A4658]")}>Studio: {c.reviewNote}</p>}
                  {photo && (
                    <div role={photo.busy ? "status" : "alert"} className="mt-2.5 rounded-[12px] bg-[#FFF6E5] text-[#5C3D00] px-3 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px]">
                      <span className="flex-1 basis-[180px]">{photo.busy ? (photo.blob ? "Adding the receipt photo…" : "Removing the receipt photo…") : <>The cost is saved. The receipt photo {photo.blob ? "did not upload" : "was not removed"}.{photo.why ? ` ${photo.why}` : ""}</>}</span>
                      {!photo.busy && editable && <button type="button" onClick={() => void tryReceipt(c.id, photo.blob)} className="h-9 px-3.5 rounded-full bg-white text-[#5C3D00] font-semibold">Try again</button>}
                      {!photo.busy && <button type="button" onClick={() => setReceipt(c.id, null)} className="h-9 px-2 font-semibold underline">Leave it</button>}
                    </div>
                  )}
                  {editable && (
                    <div className="flex gap-4 mt-2.5">
                      <button type="button" disabled={list.old} onClick={() => open(c)} className={cn(linkBtn, "disabled:opacity-50")}><Edit3 className="w-3.5 h-3.5" />{c.status === "rejected" ? "Fix and send again" : "Change"}</button>
                      <button type="button" disabled={list.old} onClick={() => void remove(c)} className="disabled:opacity-50 inline-flex items-center gap-1 text-[13px] font-semibold text-[#C2304F] hover:text-[#9C2340]"><Trash2 className="w-3.5 h-3.5" />Delete</button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {(waiting > 0 || approved > 0) && (
            <p className="px-1 mt-2 text-[12.5px] text-[#6B6680]">
              {[approved > 0 ? `Approved ${formatCurrency(approved)} — added to your bill` : "", waiting > 0 ? `waiting ${formatCurrency(waiting)}` : ""].filter(Boolean).join(" · ")}
            </p>
          )}
          <MoreClaims list={list} />
        </>
      )}

      <FormDrawer open={!!form} onClose={() => { if (!busy) setForm(null); }} icon={ReceiptText} color="violet"
        title={form?.id ? (form.status === "rejected" ? "Fix and send again" : "Change cost") : "Add a cost"} sub="Money you paid for this program"
        footer={<>
          <button type="button" onClick={() => setForm(null)} disabled={busy} className="h-12 px-6 rounded-full bg-[#F1EFF6] hover:bg-[#E9E6F0] text-[#17151F] text-[15px] font-semibold">Cancel</button>
          <button type="button" onClick={() => void save()} disabled={busy} className="flex-1 h-12 rounded-full bg-[#7D5CEF] hover:bg-[#6B4AE0] disabled:opacity-50 text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2">
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}{form?.id && form.status !== "rejected" ? "Save" : "Send to studio"}
          </button>
        </>}>
        {form && (
          <>
            {waits && !form.id && <p role="alert" className="mb-4 rounded-[14px] bg-[#FFF6E5] text-[#5C3D00] px-4 py-3 text-[13.5px] leading-5">No answer came for this cost. Press Send to studio again: it is never added twice. {form.file ? "" : "Add the receipt photo again if you had one."}</p>}
            <div className={cn(card, "p-4 mb-4")}>
              <p className="text-[13px] font-bold text-[#4A4658] mb-2">What for?</p>
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="What for">
                {CLAIM_CATS.map(cat => { const on = form.category === cat.v; const I = cat.icon; return (
                  <button key={cat.v} type="button" role="radio" aria-checked={on} onClick={() => set({ category: cat.v })}
                    className={cn("h-10 px-3.5 rounded-full text-[13.5px] font-semibold inline-flex items-center gap-1.5", on ? "bg-[#17151F] text-white" : "bg-[#F5F3FA] text-[#4A4658] hover:bg-[#EEEBF4]")}>
                    {on ? <Check className="w-3.5 h-3.5" /> : <I className="w-3.5 h-3.5" />}{cat.l}
                  </button>
                ); })}
              </div>
            </div>
            <div className={cn(card, "divide-y divide-[#EEEBF4] mb-4")}>
              <div className="grid grid-cols-2">
                <Field label="Amount" required>{id => (
                  <span className="relative block">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6B6680] text-sm">{currencySymbol().trim()}</span>
                    <input id={id} inputMode="decimal" value={form.amount} onChange={e => set({ amount: e.target.value })} placeholder="500" style={{ paddingLeft: currencyPad() }} className={cn(inputCls, "pl-8 tabular-nums")} />
                  </span>
                )}</Field>
                <Field label="Date">{id => <input id={id} type="date" max={todayStr()} value={form.spentOn} onChange={e => set({ spentOn: e.target.value })} className={inputCls} />}</Field>
              </div>
              <Field label={form.category === "other" ? "What was it for?" : "Note (optional)"} required={form.category === "other"} hint="e.g. Travel to the venue and back">
                {id => <input id={id} value={form.note} maxLength={300} onChange={e => set({ note: e.target.value })} className={inputCls} />}
              </Field>
            </div>
            <div className={cn(card, "p-4")}>
              <p className="text-[13px] font-bold text-[#4A4658] mb-2">Receipt photo <span className="font-normal text-[#8A8599]">(optional)</span></p>
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; if (fileRef.current) fileRef.current.value = ""; if (f) set({ file: f, fileUrl: URL.createObjectURL(f), dropReceipt: false }); }} />
              {preview ? (
                <div className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={preview} alt="Receipt" className="w-16 h-16 rounded-[12px] object-cover bg-[#F5F3FA]" />
                  <button type="button" onClick={() => fileRef.current?.click()} className={linkBtn}><Camera className="w-3.5 h-3.5" />Change</button>
                  <button type="button" onClick={() => set({ file: null, fileUrl: undefined, dropReceipt: true })} className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#C2304F]"><Trash2 className="w-3.5 h-3.5" />Remove</button>
                </div>
              ) : (
                <button type="button" onClick={() => fileRef.current?.click()} className={softBtn}><FileImage className="w-4 h-4" />Add a photo</button>
              )}
              <p className="text-[12px] text-[#6B6680] mt-2">Helps the studio approve faster. It is made small before upload.</p>
            </div>
            <p className="px-1 mt-3 text-xs text-[#6B6680] leading-relaxed">The studio checks it. When approved, it is added to your bill on this program and it is due to you. You can change or delete it until then.</p>
          </>
        )}
      </FormDrawer>
    </Section>
  );
}
