"use client";

/** "Do you also shoot or edit?": the owner puts themselves on the team (Team page), or changes what they do. */
import { useEffect, useState } from "react";
import { Aperture, Check, Loader2 } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { askConfirm, notify } from "@/components/feedback";
import { FormDrawer } from "@/components/ui/form-kit";
import { MEMBER_LEVELS } from "@/lib/member-levels";
import { DEFAULT_ROLES } from "@/app/(app)/team/_components/member-drawer";
import { useAuth } from "@/context/auth-context";
import { PayChoice } from "./pay-choice";
import { saveMyWork, setMyWork, type MyWorkStatus, type PayTo } from "@/lib/my-work";

export function JoinDrawer({ open, status, onClose, onSaved }: { open: boolean; status: MyWorkStatus | null; onClose: () => void; onSaved: () => void }) {
  const { user } = useAuth();
  const [roles, setRoles] = useState<string[]>([]);
  const [levels, setLevels] = useState<Record<string, string>>({});
  const [payTo, setPayTo] = useState<PayTo>("me");
  const [web, setWeb] = useState(true);
  const [custom, setCustom] = useState<string[]>([]);
  const [busy, setBusy] = useState<"" | "save" | "leave">("");
  const [err, setErr] = useState("");
  const on = !!status?.on;

  useEffect(() => {
    if (!open) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRoles(status?.memberRoles ?? []); setLevels(status?.roleLevels ?? {}); setPayTo(status?.payTo ?? "me"); setWeb(on ? !!status?.showOnWebsite : true); setErr("");
    apiFetch(`${API}/team/custom-roles`).then(r => (r.ok ? r.json() : [])).then(d => { if (Array.isArray(d)) setCustom(d); }).catch(() => {});
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const all = [...DEFAULT_ROLES.map(r => ({ id: r.id, label: r.label })), ...custom.map(c => ({ id: c, label: c }))];
  const label = (id: string) => all.find(r => r.id === id)?.label ?? id.replace(/_/g, " ");
  const flip = (id: string) => { setErr(""); setRoles(r => (r.includes(id) ? r.filter(x => x !== id) : [...r, id])); };

  async function save() {
    if (!roles.length) { setErr("Choose at least one thing you do."); return; }
    setBusy("save"); setErr("");
    const r = await saveMyWork(on ? "/settings" : "/join", { memberRoles: roles, roleLevels: Object.fromEntries(Object.entries(levels).filter(([k, v]) => roles.includes(k) && v)), payTo, showOnWebsite: web }, on ? "PATCH" : "POST");
    setBusy("");
    if ("error" in r) { setErr(r.error); return; }
    setMyWork(r.data as MyWorkStatus);
    notify(on ? "Saved" : "You are on the team. My work is now in the menu.");
    onSaved(); onClose();
  }
  async function leave() {
    if (!(await askConfirm({ title: "Stop working on programs?", message: "You are not offered for new shoots or editing, and you leave the team on your website. Your past programs, pay, prices and setup stay as they are, and you can come back any time.", confirmLabel: "Stop", cancelLabel: "Stay" }))) return;
    setBusy("leave"); setErr("");
    const r = await saveMyWork("/leave", {}, "POST");
    setBusy("");
    if ("error" in r) { setErr(r.error); return; }
    setMyWork(r.data as MyWorkStatus);
    notify("You are off the team");
    onSaved(); onClose();
  }

  return (
    <FormDrawer open={open} onClose={() => { if (!busy) onClose(); }} icon={Aperture} color="ink" title={on ? "Your work on the team" : "Do you also shoot or edit?"} sub={on ? "What you do and where your pay goes" : "Add yourself once. Same login, no second account."}
      footer={<>
        <button type="button" onClick={onClose} disabled={!!busy} className="h-12 px-6 rounded-full bg-[#F1EFF6] hover:bg-[#E9E6F0] text-[#17151F] text-[15px] font-semibold">Cancel</button>
        <button type="button" onClick={save} disabled={!!busy} className="flex-1 h-12 rounded-full bg-[#7D5CEF] hover:bg-[#6B4AE0] disabled:opacity-60 text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2">
          {busy === "save" && <Loader2 className="w-4 h-4 animate-spin" />}{on ? "Save" : "Add me to the team"}
        </button>
      </>}>
      {err && <div role="alert" className="mb-4 px-4 py-3 rounded-[14px] bg-[#FDECEF] text-[#8A2340] text-sm font-medium">{err}</div>}
      <section className="mb-7">
        <h3 className="px-1 mb-2.5 text-[15px] font-bold text-[#17151F]">What do you do?</h3>
        <div className="flex flex-wrap gap-2">
          {all.map(r => {
            const picked = roles.includes(r.id);
            return (
              <button key={r.id} type="button" aria-pressed={picked} onClick={() => flip(r.id)}
                className={cn("sp-press h-11 px-4 rounded-full text-[14px] font-semibold inline-flex items-center gap-1.5", picked ? "bg-[#17151F] text-white" : "bg-white text-[#2B2838] ring-1 ring-[#E4E0EC] hover:ring-[#BFB3F2]")}>
                {picked && <Check className="w-4 h-4" aria-hidden />}{r.label}
              </button>
            );
          })}
        </div>
        {roles.length > 0 && (
          <div className="mt-4 rounded-[18px] bg-white divide-y divide-[#EEEBF4] shadow-[0_1px_2px_rgba(22,18,40,.05),0_8px_24px_rgba(22,18,40,.05)]">
            {roles.map(id => (
              <div key={id} className="sp-fade-in flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
                <span className="flex-1 min-w-[120px] text-[14px] font-semibold text-[#17151F]">{label(id)}</span>
                <div role="group" aria-label={`Level, ${label(id)}`} className="grid grid-cols-3 gap-1 p-1 rounded-full bg-[#F1EFF6] w-full sm:w-[250px]">
                  {MEMBER_LEVELS.map(l => {
                    const is = levels[id] === l.id;
                    return <button key={l.id} type="button" aria-pressed={is} onClick={() => setLevels(x => ({ ...x, [id]: is ? "" : l.id }))} className={cn("sp-press h-9 rounded-full text-[13px] font-semibold", is ? "bg-white text-[#17151F] shadow-[0_1px_3px_rgba(22,18,40,.14)]" : "text-[#4A4658]")}>{l.label}</button>;
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
        {roles.length > 0 && <p className="px-1 mt-2 text-[12.5px] text-[#6B6680]">The level is optional. It helps when a package asks for a lead or a senior.</p>}
      </section>

      <section className="mb-7">
        <h3 className="px-1 mb-2.5 text-[15px] font-bold text-[#17151F]">Where should your pay go?</h3>
        <PayChoice value={payTo} onChange={setPayTo} />
        <p className="px-1 mt-2 text-[12.5px] text-[#6B6680]">For new programs. You can change it later, also on a single program.</p>
      </section>

      <button type="button" role="switch" aria-checked={web} onClick={() => setWeb(v => !v)} className="w-full flex items-center gap-3.5 rounded-[18px] bg-white px-4 py-3.5 text-left shadow-[0_1px_2px_rgba(22,18,40,.05),0_8px_24px_rgba(22,18,40,.05)]">
        <span aria-hidden className="w-11 h-11 rounded-full bg-[#17151F] text-white font-bold flex items-center justify-center flex-shrink-0">{(user?.firstName?.[0] ?? "O").toUpperCase()}</span>
        <span className="flex-1 min-w-0">
          <span className="block text-[15px] font-semibold text-[#17151F]">Show me on the website</span>
          <span className="block text-[13px] text-[#6B6680]">With the team on the About page{roles.length ? `, as ${roles.slice(0, 2).map(label).join(", ")}` : ""}</span>
        </span>
        <span aria-hidden className={cn("relative w-[46px] h-[28px] rounded-full transition-colors flex-shrink-0", web ? "bg-[#7D5CEF]" : "bg-[#D5D0E0]")}><span className={cn("absolute top-[2px] left-[2px] w-6 h-6 rounded-full bg-white shadow transition-transform motion-reduce:transition-none", web && "translate-x-[18px]")} /></span>
      </button>

      {on && (
        <div className="mt-7 pt-5 border-t border-[#E9E6F0]">
          <button type="button" onClick={leave} disabled={!!busy} className="h-11 px-4 rounded-full bg-white text-[14px] font-semibold text-[#A3243F] ring-1 ring-[#F3C4CF] inline-flex items-center gap-2">{busy === "leave" && <Loader2 className="w-4 h-4 animate-spin" />}Take me off the team</button>
        </div>
      )}
    </FormDrawer>
  );
}
