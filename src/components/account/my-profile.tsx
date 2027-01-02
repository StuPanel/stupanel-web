"use client";
import { PushSwitch } from "@/components/push-switch";
import { InstallApp } from "@/components/install-app";

import { CircleUserRound as HeaderIcon } from "lucide-react";
import { PageHeader } from "@/components/ui/apple";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  Loader2, Save, Eye, EyeOff, CheckCircle,
  ShieldCheck, Mail, Crown,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { CARD_SHADOW } from "@/components/ui/apple";
import { inputCls } from "@/components/ui/form-kit";
import { API_URL as API } from "@/lib/api";
import { isRec, useRecord, type Read } from "@/lib/use-section";
import { sendJson } from "@/lib/saver";
import { saidNo } from "@/lib/open-send";
import { went, whyNot } from "@/lib/confirmed";
import { NotLoaded } from "@/components/ui/section-state";
import { SignedInDevices } from "./signed-in-devices";
import { SignInSecurity } from "./sign-in-security";


const KEYS = ["firstName", "lastName", "phone", "bio"] as const;
type Key = (typeof KEYS)[number];
type Profile = Partial<Record<Key, string | null>> & { id: string; email: string; avatarUrl?: string | null; role: string; isOwner: boolean; hasPassword: boolean };
const readProfile: Read<Profile> = v => (isRec(v) && typeof v.id === "string" && typeof v.email === "string" && typeof v.firstName === "string" && typeof v.hasPassword === "boolean" ? v as Profile : null);

/**
 * Your own name, phone and password. Owners find it in Settings → My Profile;
 * managers and staff (who can't open Settings) use /account.
 */
export function MyProfile({ embedded = false }: { embedded?: boolean }) {
  const router = useRouter();
  const mine = useRecord(`${API}/profile`, readProfile), profile = mine.data, { load, put, patch } = mine;
  /** Only what was typed here; the rest is as StuPanel has it. */
  const [typed, setTyped] = useState<Partial<Record<Key, string>>>({});
  const [saving, setSaving]       = useState(false);
  const [savedOk, setSavedOk]     = useState(false);
  const [saveErr, setSaveErr]     = useState("");

  // Password form
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw]         = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew]         = useState(false);
  const [pwSaving, setPwSaving]       = useState(false);
  const [pwOk, setPwOk]               = useState(false);
  const [pwErr, setPwErr]             = useState("");

  const elsewhere = !embedded && !!profile?.isOwner;
  useEffect(() => { if (elsewhere) router.replace("/settings?pane=profile"); }, [elsewhere, router]);

  const has = (k: Key) => profile?.[k] ?? "";
  const shown = (k: Key) => typed[k] ?? has(k);
  const type = (k: Key) => (e: { target: { value: string } }) => { setTyped(t => ({ ...t, [k]: e.target.value })); setSavedOk(false); };
  const changed = KEYS.filter(k => shown(k).trim() !== has(k).trim());

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (saving || !changed.length) return;
    setSaveErr(""); setSavedOk(false);
    if (!shown("firstName").trim()) { setSaveErr("Write your first name"); return; }
    // Only what was changed goes: an emptied box takes the old value off, and the rest is not touched.
    const sent = Object.fromEntries(changed.map(k => [k, shown(k)])) as Partial<Record<Key, string>>;
    setSaving(true);
    const r = await sendJson("PATCH", "/profile", Object.fromEntries(changed.map(k => [k, shown(k).trim() || null])));
    let now = went(r) ? readProfile({ ...profile, ...r.data }, new URLSearchParams()) : null;
    if (now) put(now);
    else {
      // No clear answer: what StuPanel has now says whether it was saved.
      if (!saidNo(r.status)) now = await load();
      if (!now || !changed.every(k => (now![k] ?? "") === shown(k).trim())) {
        setSaving(false); setSaveErr(whyNot(r, "No answer came, so this may not be saved. What you typed is still here: save it again.")); return;
      }
    }
    // What was typed in the meantime stays; the rest is now as StuPanel has it.
    setTyped(t => Object.fromEntries(Object.entries(t).filter(([k, v]) => k in sent && v !== sent[k as Key] || !(k in sent))));
    setSaving(false); setSavedOk(true); setTimeout(() => setSavedOk(false), 3000);
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    if (pwSaving || !profile) return;
    setPwErr(""); setPwOk(false);
    if (newPw !== confirmPw) { setPwErr("New passwords do not match"); return; }
    if (newPw.length < 8) { setPwErr("Password must be at least 8 characters"); return; }
    setPwSaving(true);
    const first = !profile.hasPassword;
    const r = await sendJson("PATCH", "/profile/change-password", { newPassword: newPw, ...(first ? {} : { currentPassword: currentPw }) });
    // A first password can be seen in the profile; a changed one can't.
    const ok = went(r) || (!saidNo(r.status) && first && !!(await load())?.hasPassword);
    setPwSaving(false);
    if (!ok) { setPwErr(whyNot(r, first ? "No answer came, and the password is not set yet. Try again." : "No answer came, so the password may already be changed. Press the button again: if it says your current password is wrong, the new one is already in use.")); return; }
    setPwOk(true); setCurrentPw(""); setNewPw(""); setConfirmPw("");
    patch(p => ({ ...p, hasPassword: true }));
    setTimeout(() => setPwOk(false), 3000);
  }

  // Never an empty form: saving it would wipe the name and phone.
  if (!profile && mine.failed && !mine.busy) return (
    <div className="space-y-6">
      {!embedded && <PageHeader icon={HeaderIcon} color="deep" title="My Account" sub="Your profile and password" />}
      <div className={cn("bg-white rounded-[20px]", CARD_SHADOW)}><NotLoaded what="Your profile did not load. Nothing in it is changed." onRetry={mine.retry} className="py-14" /></div>
    </div>
  );
  if (!profile || elsewhere) return (
    <div role="status" className="flex items-center justify-center h-64">
      <Loader2 className="w-7 h-7 animate-spin text-[#7D5CEF]" aria-label="Loading" />
    </div>
  );

  const initials = ((profile.firstName?.[0] ?? "") + (profile.lastName?.[0] ?? "")).toUpperCase() || "A";

  const lbl = "block text-[13px] font-semibold text-[#4A4658] mb-1.5";
  const card = cn("bg-white rounded-[20px]", CARD_SHADOW);
  const eye = (on: boolean, set: (f: (p: boolean) => boolean) => void, what: string) => (
    <button type="button" onClick={() => set(p => !p)} aria-label={on ? `Hide ${what}` : `Show ${what}`}
      className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center text-[#6B6680] hover:bg-[#EEEBF4]">
      {on ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
    </button>
  );
  const mismatch = !!confirmPw && newPw !== confirmPw;

  return (
    <div className="space-y-6">
      {!embedded && <PageHeader icon={HeaderIcon} color="deep" title="My Account" sub="Your profile and password" />}

      <section className={cn(card, "p-5 flex items-center gap-4")}>
        {profile.avatarUrl
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={profile.avatarUrl} alt="" className="w-16 h-16 rounded-full object-cover ring-2 ring-white flex-shrink-0" />
          : <span className="w-16 h-16 rounded-full bg-gradient-to-br from-[#8E72F2] to-[#5B3FD0] text-white text-[22px] font-bold flex items-center justify-center ring-2 ring-white flex-shrink-0">{initials}</span>}
        <div className="min-w-0">
          <p className="text-[18px] font-extrabold tracking-[-0.01em] text-[#17151F] flex items-center gap-2 flex-wrap">
            {profile.firstName} {profile.lastName ?? ""}
            {profile.isOwner && <span className="h-6 px-2.5 rounded-full bg-[#EEE8FD] text-[#5B3FD0] text-[12px] font-bold inline-flex items-center gap-1"><Crown className="w-3.5 h-3.5" />Owner</span>}
          </p>
          <p className="text-[13.5px] text-[#6B6680] flex items-center gap-1.5 mt-0.5 min-w-0"><Mail className="w-3.5 h-3.5 flex-shrink-0" /><span className="truncate">{profile.email}</span></p>
          {!profile.isOwner && <p className="text-[12.5px] text-[#6B6680] capitalize mt-0.5">{profile.role}</p>}
        </div>
      </section>

      <section>
        <h2 className="px-1 mb-2 text-[13px] font-bold text-[#4A4658]">About you</h2>
        <form onSubmit={saveProfile} className={cn(card, "p-4 sm:p-5 space-y-4")}>
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="block"><span className={lbl}>First name <span className="text-[#C2304F]">*</span></span>
              <input value={shown("firstName")} onChange={type("firstName")} required autoComplete="given-name" className={inputCls} /></label>
            <label className="block"><span className={lbl}>Last name</span>
              <input value={shown("lastName")} onChange={type("lastName")} autoComplete="family-name" className={inputCls} /></label>
          </div>
          <label className="block"><span className={lbl}>Phone</span>
            <input value={shown("phone")} onChange={type("phone")} type="tel" autoComplete="tel" placeholder="Phone number" className={inputCls} /></label>
          <label className="block"><span className={lbl}>About</span>
            <textarea value={shown("bio")} onChange={type("bio")} rows={3} placeholder="A line about you (optional)"
              className={cn(inputCls, "h-auto py-3 resize-none leading-relaxed")} /></label>
          {saveErr && <p role="alert" className="text-[13px] font-semibold text-[#C2304F] bg-[#FDECEF] px-3.5 py-2.5 rounded-[12px]">{saveErr}</p>}
          <div className="flex justify-end">
            <button type="submit" disabled={saving || !changed.length} className="h-11 px-6 rounded-full bg-[#7D5CEF] hover:bg-[#6143CF] text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50 w-full sm:w-auto justify-center">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : savedOk ? <CheckCircle className="w-4 h-4" /> : <Save className="w-4 h-4" />}
              {savedOk ? "Saved" : "Save changes"}
            </button>
          </div>
        </form>
      </section>

      <section>
        <h2 className="px-1 mb-2 text-[13px] font-bold text-[#4A4658]">{profile.hasPassword ? "Password" : "Set a password"}</h2>
        <form onSubmit={changePassword} className={cn(card, "p-4 sm:p-5 space-y-4")}>
          {!profile.hasPassword && <p className="text-[13px] text-[#6B6680]">You signed up with Google. Set a password so you can also sign in with your email.</p>}
          {profile.hasPassword && (
            <label className="block"><span className={lbl}>Current password</span>
              <span className="relative block">
                <input type={showCurrent ? "text" : "password"} value={currentPw} onChange={e => setCurrentPw(e.target.value)} required autoComplete="current-password" className={cn(inputCls, "pr-12")} />
                {eye(showCurrent, setShowCurrent, "current password")}
              </span></label>
          )}
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="block"><span className={lbl}>New password</span>
              <span className="relative block">
                <input type={showNew ? "text" : "password"} value={newPw} onChange={e => setNewPw(e.target.value)} placeholder="At least 8 characters" required autoComplete="new-password" className={cn(inputCls, "pr-12")} />
                {eye(showNew, setShowNew, "new password")}
              </span></label>
            <label className="block"><span className={lbl}>Type it again</span>
              <input type="password" value={confirmPw} onChange={e => setConfirmPw(e.target.value)} required autoComplete="new-password" aria-invalid={mismatch}
                className={cn(inputCls, mismatch && "border-[#C2304F] focus:border-[#C2304F]")} />
              {mismatch && <span className="block text-[12.5px] text-[#C2304F] mt-1.5">The two passwords are different</span>}
            </label>
          </div>
          {pwErr && <p role="alert" className="text-[13px] font-semibold text-[#C2304F] bg-[#FDECEF] px-3.5 py-2.5 rounded-[12px]">{pwErr}</p>}
          <div className="flex justify-end">
            <button type="submit" disabled={pwSaving || mismatch} className="h-11 px-6 rounded-full bg-[#17151F] text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50 w-full sm:w-auto justify-center">
              {pwSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : pwOk ? <CheckCircle className="w-4 h-4" /> : <ShieldCheck className="w-4 h-4" />}
              {pwOk ? (profile.hasPassword ? "Password changed" : "Password set") : (profile.hasPassword ? "Change password" : "Set password")}
            </button>
          </div>
        </form>
        <div className="mt-7"><PushSwitch what="new enquiries, messages, payments and programs" /></div>
        <div className="mt-7"><InstallApp /></div>
      </section>

      {/* The owner (Settings → My Profile) finds these in Settings → Security */}
      {!embedded && <SignInSecurity />}
      {!embedded && <SignedInDevices />}
    </div>
  );
}
