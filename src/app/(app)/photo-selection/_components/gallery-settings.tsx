"use client";

/** Settings of one photo selection: name, time to choose, albums and limits, notes, a message for the client. */
import { useRef, useState } from "react";
import { Loader2, Plus, Settings2, Trash2 } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { localDateStr } from "@/lib/format";
import { askConfirm, notify } from "@/components/feedback";
import { Field, FormDrawer, FormGroup, SwitchRow, inputCls } from "@/components/ui/form-kit";
import type { GalleryDetail } from "@/lib/photos";
import { WatermarkEditor, type Mark as MarkFields } from "@/components/watermark-editor";
import { drivePhoto } from "@/lib/photos";
import { useAuth } from "@/context/auth-context";

type Row = { id?: string; name: string; min: string; max: string; allowExtra: boolean; total?: number; picked?: number; gone?: boolean };
const toLocal = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10) : "");

export function GallerySettings({ g, onClose, onSaved }: { g: GalleryDetail; onClose: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState(g.title);
  const [deadline, setDeadline] = useState(toLocal(g.deadline));
  const [allowNotes, setAllowNotes] = useState(g.allowNotes);
  const [allowLove, setAllowLove] = useState(g.allowLove !== false);
  const [welcome, setWelcome] = useState(g.welcome ?? "");
  const [watermark, setWatermark] = useState(!!g.watermark);
  const [allowDownload, setAllowDownload] = useState(!!g.allowDownload);
  /** The mark's look is saved as it is changed (like in AI Face Search). */
  const [mark, setMark] = useState<MarkFields>((g.markStyle ?? {}) as MarkFields);
  const markTouched = useRef(false);
  /** Closing without Save: a mark already saved still has to reach the page behind. */
  const close = () => { if (markTouched.current) onSaved(); onClose(); };
  const { companyName } = useAuth();
  const sample = g.photos.find(p => p.id === g.coverPhotoId && p.d) ?? g.photos.find(p => p.t && p.d);
  async function saveMark(patch: Partial<MarkFields>) {
    setMark(m => ({ ...m, ...patch }));
    markTouched.current = true;
    const r = await apiFetch(`${API}/photo-selection/${g.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ markStyle: patch }) }).catch(() => null);
    if (!r?.ok) { const d = r ? await r.json().catch(() => ({})) : {}; notify(d.message || "Couldn't save the watermark", { error: true }); }
  }
  /** Reminder email: days before the last day; 0 = off (the default). */
  const [remind, setRemind] = useState<number>(g.remindBefore ?? 0);
  const [rows, setRows] = useState<Row[]>(g.albums.map(a => ({ id: a.id, name: a.name, min: a.minPicks?.toString() ?? "", max: a.maxPicks?.toString() ?? "", allowExtra: !!a.allowExtra, total: a.total, picked: a.picked })));
  const [saving, setSaving] = useState(false);

  const live = rows.filter(r => !r.gone);
  const late = !!deadline && deadline !== toLocal(g.deadline) && deadline < localDateStr();
  const twice = live.find((r, i) => live.findIndex(x => x.name.trim().toLowerCase() === r.name.trim().toLowerCase()) !== i);
  const bad = live.find(r => !r.name.trim() || (r.min && r.max && Number(r.min) > Number(r.max)));
  const missing = !title.trim() ? "Give it a name" : !live.length ? "Keep at least one album" : bad ? (!bad.name.trim() ? "Give every album a name" : `${bad.name}: fewest can't be more than most`) : twice ? `“${twice.name.trim()}” is listed twice` : late ? "The last day can't be in the past" : "";

  async function remove(r: Row) {
    if (r.id && (r.total ?? 0) > 0 && !(await askConfirm({ title: `Remove "${r.name}"?`, message: `Its ${r.total} photos leave this selection when you save${r.picked ? `, with the ${r.picked} the client has chosen` : ""}.`, confirmLabel: "Remove", danger: true }))) return;
    setRows(list => list.map(x => (x === r ? { ...x, gone: true } : x)).filter(x => x.id || !x.gone));
  }

  async function save() {
    if (missing) return;
    setSaving(true);
    try {
      // Only what changed is sent (someone else may have the page open too), and all of it is saved together.
      const changed: Record<string, unknown> = {};
      const put = (k: string, now: unknown, was: unknown) => { if (now !== was) changed[k] = now; };
      put("title", title.trim(), g.title);
      if (deadline !== toLocal(g.deadline)) changed.deadline = deadline ? new Date(`${deadline}T23:59:00`).toISOString() : null;
      put("allowNotes", allowNotes, g.allowNotes);
      put("allowLove", allowLove, g.allowLove !== false);
      put("welcome", welcome.trim() || null, g.welcome || null);
      put("remindBefore", deadline && remind ? remind : null, g.remindBefore ?? null);
      put("watermark", watermark, !!g.watermark);
      put("allowDownload", allowDownload, !!g.allowDownload);
      const list = live.map(r => ({ ...(r.id ? { id: r.id } : {}), name: r.name.trim(), minPicks: r.min ? Number(r.min) : null, maxPicks: r.max ? Number(r.max) : null, allowExtra: r.allowExtra }));
      const was = g.albums.map(a => ({ id: a.id, name: a.name, minPicks: a.minPicks, maxPicks: a.maxPicks, allowExtra: !!a.allowExtra }));
      if (JSON.stringify(list) !== JSON.stringify(was)) changed.albums = list;
      const gone = rows.filter(r => r.gone && r.id).map(r => r.id as string);
      if (gone.length) changed.removeAlbums = gone;
      if (Object.keys(changed).length) {
        const r = await apiFetch(`${API}/photo-selection/${g.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(changed) }).catch(() => null);
        const d = r ? await r.json().catch(() => ({})) : {};
        if (!r?.ok) throw new Error((Array.isArray(d.message) ? d.message[0] : d.message) || "Couldn't save. Check your internet and try again.");
      }
      notify("Saved");
      onSaved(); onClose();
    } catch (e) {
      notify(e instanceof Error ? e.message : "Couldn't save", { error: true });
    } finally { setSaving(false); }
  }

  const num = "w-full h-10 px-2 rounded-[10px] bg-[#F5F3FA] text-[15px] text-center outline-none border border-transparent focus:bg-white focus:border-[#7D5CEF]";
  const set = (r: Row, p: Partial<Row>) => setRows(list => list.map(x => (x === r ? { ...x, ...p } : x)));

  return (
    <FormDrawer open onClose={close} icon={Settings2} color="ink" title="Selection settings" sub={g.title}
      footer={
        <>
          <p className="flex-1 self-center text-[13px] text-[#6B6680]">{missing}</p>
          <button type="button" onClick={save} disabled={!!missing || saving}
            className="h-11 px-5 rounded-full bg-[#7D5CEF] text-white text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-45">
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}Save
          </button>
        </>
      }>
      <FormGroup>
        <Field label="Name">{id => <input id={id} value={title} maxLength={150} onChange={e => setTitle(e.target.value)} className={inputCls} />}</Field>
        <Field label="Last day to choose" hint={deadline ? "The client sees a countdown. After this day they can't change their choice." : "No time limit."}>
          {id => (
            <div className="flex gap-2">
              <input id={id} type="date" value={deadline} min={localDateStr()} onChange={e => setDeadline(e.target.value)} className={inputCls} />
              {deadline && <button type="button" onClick={() => setDeadline("")} className="h-11 px-4 rounded-full bg-[#F5F3FA] text-[13px] font-semibold text-[#4A4658] flex-shrink-0">No limit</button>}
            </div>
          )}
        </Field>
        {deadline && (
          <div className="px-3.5 py-3">
            <p className="text-[14px] font-semibold text-[#17151F]">Reminder email</p>
            <p className="text-[12.5px] text-[#6B6680] mt-0.5">
              {g.client.email
                ? remind ? `${g.client.firstName || "The client"} gets one email ${remind === 1 ? "a day" : `${remind} days`} before the last day, with how many photos they have chosen. Not sent if they have already sent their choice.` : "Off: no reminder is sent."
                : "The client has no email address, so no reminder can be sent."}
            </p>
            <div role="radiogroup" aria-label="Reminder email" className="mt-2.5 flex flex-wrap gap-1.5">
              {[{ v: 0, l: "Off" }, { v: 1, l: "1 day before" }, { v: 2, l: "2 days before" }, { v: 3, l: "3 days before" }].map(o => (
                <button key={o.v} type="button" role="radio" aria-checked={remind === o.v} onClick={() => setRemind(o.v)} disabled={!g.client.email && o.v > 0}
                  className={cn("h-9 px-3.5 rounded-full text-[13px] font-semibold transition-colors disabled:opacity-40", remind === o.v ? "bg-[#17151F] text-white" : "bg-[#F5F3FA] text-[#4A4658] hover:bg-[#EEEBF4]")}>{o.l}</button>
              ))}
            </div>
            {g.remindedAt && remind > 0 && <p className="text-[12px] text-[#1F8A5B] mt-2">Sent on {new Date(g.remindedAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</p>}
          </div>
        )}
      </FormGroup>

      <FormGroup title="Albums and how many photos" note="Fewest and most are optional. The client is warned if they pick fewer or more.">
        <div className="p-3.5">
          <div className="grid grid-cols-[minmax(0,1fr)_60px_60px_32px] gap-2 px-1 mb-1.5 text-[12px] font-semibold text-[#6B6680]">
            <span>Album</span><span className="text-center">Fewest</span><span className="text-center">Most</span><span />
          </div>
          <div className="space-y-2">
            {rows.filter(r => !r.gone).map((r, i) => (
              <div key={r.id ?? `n${i}`}>
                <div className="grid grid-cols-[minmax(0,1fr)_60px_60px_32px] gap-2 items-center">
                  <input value={r.name} maxLength={80} onChange={e => set(r, { name: e.target.value })} aria-label="Album name"
                    className="w-full h-10 px-3 rounded-[10px] bg-[#F5F3FA] text-[15px] outline-none border border-transparent focus:bg-white focus:border-[#7D5CEF]" />
                  <input value={r.min} inputMode="numeric" onChange={e => set(r, { min: e.target.value.replace(/\D/g, "").slice(0, 4) })} aria-label={`Fewest for ${r.name}`} placeholder="—" className={num} />
                  <input value={r.max} inputMode="numeric" onChange={e => set(r, { max: e.target.value.replace(/\D/g, "").slice(0, 4) })} aria-label={`Most for ${r.name}`} placeholder="—" className={num} />
                  <button type="button" onClick={() => remove(r)} disabled={live.length === 1} aria-label={`Remove ${r.name}`}
                    className="w-8 h-8 rounded-full text-[#C2304F] hover:bg-[#FDECEF] flex items-center justify-center disabled:opacity-25"><Trash2 className="w-4 h-4" /></button>
                </div>
                <div className="flex items-center gap-3 mt-1 ml-1 text-[12.5px] text-[#6B6680]">
                  {r.total !== undefined && <span>{r.total} photos{r.picked ? ` · ${r.picked} chosen` : ""}</span>}
                  {!!r.picked && !!r.max && r.picked > Number(r.max) && <span className="text-[#C2304F] font-semibold">{r.picked - Number(r.max)} more than “Most”</span>}
                  {r.max && (
                    <label className="flex items-center gap-1.5 cursor-pointer text-[#4A4658]">
                      <input type="checkbox" checked={r.allowExtra} onChange={e => set(r, { allowExtra: e.target.checked })} className="w-4 h-4 accent-[#7D5CEF]" />
                      Allow more than {r.max}
                    </label>
                  )}
                </div>
              </div>
            ))}
          </div>
          {live.length < 20 && (
            <button type="button" onClick={() => setRows(l => [...l, { name: "", min: "", max: "", allowExtra: false }])}
              className="mt-3 h-9 px-3.5 rounded-full bg-[#F5F3FA] text-[#5B3FD0] text-[13px] font-semibold inline-flex items-center gap-1.5 hover:bg-[#EEE8FD]">
              <Plus className="w-4 h-4" />Add album
            </button>
          )}
        </div>
      </FormGroup>

      <FormGroup title="For the client">
        <SwitchRow label="Love most (♥)" hint="The client can mark the photos they love most. Off: only Choose and Don't want" on={allowLove} onChange={setAllowLove} />
        <SwitchRow label="Notes on photos" hint="The client can write a note on a photo (e.g. “make this brighter”)" on={allowNotes} onChange={setAllowNotes} />
        <Field label="Message on top (optional)" hint="e.g. Pick your favourite 80 for the wedding album. Tap ♥ on the ones you love most.">
          {id => <textarea id={id} value={welcome} maxLength={2000} rows={3} onChange={e => setWelcome(e.target.value)} className={cn(inputCls, "h-auto py-2.5 resize-none")} />}
        </Field>
      </FormGroup>

      <FormGroup title="Protect your photos" note={!allowDownload || watermark ? "The client never gets your original files: every photo comes through StuPanel, at most 2560 px wide." : "Photos open straight from your Google Drive, and the client can save the original files."}>
        <SwitchRow label="Client can save photos" hint={allowDownload ? (watermark ? "A save button on each photo. They get a copy with your watermark." : "A save button on each photo. They get the original file.") : "Off: they can only look and choose."} on={allowDownload} onChange={setAllowDownload} />
        <SwitchRow label="Watermark on photos" hint="Your logo or name on every photo the client sees. Photos open a little slower." on={watermark} onChange={setWatermark} />
      </FormGroup>
      {watermark && (
        <div className="sp-fade-in">
          <WatermarkEditor mark={mark} studio={companyName} photo={sample?.d ? drivePhoto(sample.d, 1200) : ""} save={p => void saveMark(p)} />
        </div>
      )}
    </FormDrawer>
  );
}
