"use client";

/**
 * "Open my own studio" for someone who already works in another studio's team (Faisal 24-DEC-2026): same email, same
 * password. They must be signed in and write the code sent to that email, so nobody can open one with somebody else's
 * address. When a studio chose their password for them, they pick a new one here.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, Loader2, Lock, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { API_URL as API } from "@/lib/api";
import { clearAccessTokenCookie } from "@/lib/auth-cookie";
import { enterSession, isSession } from "@/lib/studio-session";
import { isRec, useRecord, type Read } from "@/lib/use-section";
import { sendJson, type Answer } from "@/lib/saver";
import { saidNo } from "@/lib/open-send";
import { went, whyNot } from "@/lib/confirmed";

type Me = { email: string; role: string; phone?: string | null; company?: { name?: string } };
const SIGN_IN = "/login?from=/own-studio";
const readMe: Read<Me> = v => (isRec(v) && typeof v.email === "string" && typeof v.role === "string" ? v as unknown as Me : null);
/** May they open one (said by StuPanel), and the one they own already. */
const readMine: Read<{ can: boolean; own: { userId: string; name: string; current: boolean } | null }> = v => {
  if (!isRec(v) || typeof v.canOpenOwn !== "boolean" || !Array.isArray(v.studios)) return null;
  const own = v.studios.find(s => isRec(s) && s.isOwner === true && typeof s.userId === "string");
  return { can: v.canOpenOwn, own: isRec(own) ? { userId: String(own.userId), name: String(own.name ?? "Your studio"), current: own.userId === v.currentUserId } : null };
};
/** One try with the sign-in of now: it is never renewed and never throws. */
async function once(body: object): Promise<Answer & { data: Record<string, unknown> | null }> {
  const stop = new AbortController(), late = setTimeout(() => stop.abort(), 45_000);
  try {
    const r = await fetch(`${API}/auth/own-studio`, { method: "POST", credentials: "include", signal: stop.signal, headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("access_token") ?? ""}` }, body: JSON.stringify(body) });
    const d: unknown = await r.json().catch(() => null), data = isRec(d) ? d : null, m = data?.message;
    return { status: r.status, data, message: Array.isArray(m) ? String(m[0]) : typeof m === "string" ? m : undefined };
  } catch { return { status: 0, data: null }; } finally { clearTimeout(late); }
}

export default function OwnStudioPage() {
  const router = useRouter();
  const [signedIn, setSignedIn] = useState(false);
  // Who it is, and whether they may open one: two questions, each with its own answer. Neither is ever guessed.
  const acc = useRecord(signedIn ? `${API}/auth/me` : "", readMe), me = acc.data;
  const list = useRecord(signedIn ? `${API}/auth/studios` : "", readMine), mine = list.data;
  const has = mine?.own ?? null;
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  /** The code is on its way: where it went and whether a new password is needed too. */
  const [step, setStep] = useState<{ sentTo: string; needPassword: boolean } | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  /** A new password signed every device out, and then no answer came: only signing in again can show the studio. */
  const [signOut, setSignOut] = useState(false);
  const [opening, setOpening] = useState(false);

  useEffect(() => {
    if (!localStorage.getItem("access_token")) { router.replace(SIGN_IN); return; }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- only known in the browser
    setSignedIn(true);
  }, [router]);

  const back = me?.role === "staff" ? "/member/dashboard" : "/dashboard";
  const send = (path: string, extra: object = {}) => sendJson("POST", `/auth/own-studio${path}`, { companyName: name.trim(), ...(phone.trim() ? { phone: phone.trim() } : {}), ...extra }, 45_000, {}, true);
  const say = (r: Awaited<ReturnType<typeof send>>, other: string) => r.status === 429 && !r.message?.includes("codes") ? "Too many tries. Wait 10 minutes, then try again." : whyNot(r, other);

  /** Into the studio that is there already. */
  async function open(userId: string) {
    setOpening(true); setError("");
    const r = await sendJson("POST", "/auth/switch-studio", { userId }, undefined, {}, true);
    if (went(r) && isSession(r.data)) { enterSession(r.data, "/onboarding"); return; }
    setOpening(false); setError(whyNot(r, "Your studio did not open: no answer came. Try again."));
  }

  async function sendCode(again = false) {
    if (busy) return;
    setBusy(true); setError(""); setNote("");
    const r = await send("/code"), to = r.data?.sentTo;
    setBusy(false);
    if (!went(r) || typeof to !== "string") { setError(say(r, "No answer came. A code may be on its way: check your email, or press again for a new one.")); return; }
    setStep({ sentTo: to, needPassword: r.data?.needPassword === true }); setCode("");
    if (again) setNote("A new code is on its way. Only the newest one works.");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!name.trim()) { setError("Type your studio's name."); return; }
    if (!step) { await sendCode(); return; }
    if (code.replace(/\D/g, "").length !== 6) { setError("Write the 6-digit code from the email."); return; }
    if (step.needPassword && password.length < 8) { setError("Choose a password with at least 8 characters."); return; }
    setBusy(true); setError(""); setNote("");
    const extra = { code: code.trim(), ...(step.needPassword ? { password } : {}) };
    // With a new password every device is signed out, this one too: the answer is then the only way in, so it is asked without renewing the old sign-in.
    if (step.needPassword && !(await acc.load())) { setBusy(false); setError("No internet, so nothing was sent. Try again."); return; }
    const r = step.needPassword ? await once({ companyName: name.trim(), ...(phone.trim() ? { phone: phone.trim() } : {}), ...extra }) : await send("", extra);
    if (went(r) && isSession(r.data)) { enterSession(r.data, "/onboarding"); return; } // a full page load: every part starts fresh for the new studio
    // Refused: nothing was made. No clear answer: StuPanel's own list says if the studio is there (an email never opens two).
    if (!saidNo(r.status)) {
      if (step.needPassword) { setBusy(false); setSignOut(true); return; }
      const now = await list.load();
      setBusy(false);
      if (now?.own) return; // the page now shows that studio, with a button to open it
      setError(now ? "No answer came, and your studio is not open yet. The code may be used up: ask for a new one, then try again." : "No answer came, so your studio may or may not be open. Check your internet, then press the button again. It is never opened twice.");
      return;
    }
    setBusy(false); setError(say(r, "Couldn't open your studio. Please try again."));
  }

  const failed = (acc.failed && !acc.busy && !me) || (list.failed && !list.busy && !mine);
  if (signOut) return (
    <div>
      <h2 className="text-2xl font-bold text-[#17151F]">Sign in once more</h2>
      <p className="text-[#6B6680] mt-2 text-sm leading-relaxed">No answer came, so your studio may already be open. Sign in with your <b className="text-[#17151F]">new password</b>; if it is not taken, use the one from before. You then see if your studio is there.</p>
      <Button onClick={() => { localStorage.removeItem("access_token"); localStorage.removeItem("user_role"); clearAccessTokenCookie(); window.location.href = SIGN_IN; }} className="mt-6 w-full h-11 bg-[#7D5CEF] hover:bg-[#5B3FD0] text-white font-semibold">Go to sign in</Button>
    </div>
  );
  if (failed) return (
    <div role="alert">
      <h2 className="text-2xl font-bold text-[#17151F]">This did not load</h2>
      <p className="text-[#6B6680] mt-2 text-sm leading-relaxed">{me ? "We can't say yet if you can open your own studio." : "Your account did not load."} Nothing is changed.</p>
      <Button onClick={() => { if (!me) acc.retry(); if (!mine) list.retry(); }} className="mt-6 w-full h-11 bg-[#7D5CEF] hover:bg-[#5B3FD0] text-white font-semibold">Try again</Button>
      <Link href={back} className="inline-block mt-6 text-sm font-semibold text-[#7D5CEF] hover:text-[#5B3FD0]">← Not now</Link>
    </div>
  );
  if (!me || !mine) return <div role="status" aria-label="Loading" className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-[#7D5CEF]" /></div>;

  if (has || !mine.can) {
    return (
      <div>
        <h2 className="text-2xl font-bold text-[#17151F]">{has ? "You have your own studio" : "You can't open a studio with this login"}</h2>
        <p className="text-[#6B6680] mt-1 text-sm">{has ? <><b className="text-[#17151F]">{has.name}</b> is in your list. You can also open it from the studio name at the top of the menu.</> : "This happens when your email had a studio before, or when your login has no email or password of its own. Look in My profile, or ask StuPanel support."}</p>
        {error && <div role="alert" className="mt-4 px-4 py-3 rounded-lg bg-[#FEF5F7] border border-[#F6CFD8] text-[#C2304F] text-sm">{error}</div>}
        {has && !has.current && <Button onClick={() => void open(has.userId)} disabled={opening} className="mt-6 w-full h-11 bg-[#7D5CEF] hover:bg-[#5B3FD0] text-white font-semibold">{opening && <Loader2 className="w-4 h-4 animate-spin mr-2" />}Open {has.name}</Button>}
        <Button onClick={() => router.replace(back)} variant={has && !has.current ? "outline" : "default"} className={has && !has.current ? "mt-2 w-full h-11 font-semibold" : "mt-6 w-full h-11 bg-[#7D5CEF] hover:bg-[#5B3FD0] text-white font-semibold"}>Go back to StuPanel</Button>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-7">
        <h2 className="text-2xl font-bold text-[#17151F]">Open your own studio</h2>
        <p className="text-[#6B6680] mt-1 text-sm">30 days free · No card needed</p>
        {(
          <p className="text-[#6B6680] mt-3 text-sm">
            With your login <span className="font-semibold text-[#17151F] break-all">{me.email}</span>.
            {me.company?.name ? <> Your work at <span className="font-semibold text-[#17151F]">{me.company.name}</span> stays as it is, and neither studio sees the other.</> : null}
          </p>
        )}
      </div>
      {error && <div role="alert" className="mb-5 px-4 py-3 rounded-lg bg-[#FEF5F7] border border-[#F6CFD8] text-[#C2304F] text-sm">{error}</div>}
      {note && <div role="status" className="mb-5 px-4 py-3 rounded-lg bg-[#E7F5EE] border border-[#C4E5D3] text-[#17613F] text-sm">{note}</div>}
      <form onSubmit={submit} className="space-y-4">
        {step ? <>
          <div className="space-y-1.5">
            <Label htmlFor="own-code" className="text-[#33303F] text-sm font-medium">Code from your email</Label>
            <p className="text-[13px] text-[#6B6680]">We sent a 6-digit code to <span className="font-semibold text-[#17151F] break-all">{step.sentTo}</span>.</p>
            <Input id="own-code" value={code} onChange={e => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={10} autoFocus placeholder="000000" className="h-12 bg-white border-[#E4E0EC] text-center text-xl font-bold tracking-[.3em]" />
          </div>
          {step.needPassword && (
            <div className="space-y-1.5">
              <Label htmlFor="own-pass" className="text-[#33303F] text-sm font-medium">New password</Label>
              <p className="text-[13px] text-[#6B6680]">Your studio chose your current one. Pick your own: you will use it for both studios, and your other devices sign out.</p>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8A8599]" />
                <Input id="own-pass" type="password" value={password} onChange={e => setPassword(e.target.value)} maxLength={100} autoComplete="new-password" placeholder="At least 8 characters" className="pl-10 h-11 bg-white border-[#E4E0EC]" />
              </div>
            </div>
          )}
        </> : <>
        <div className="space-y-1.5">
          <Label htmlFor="own-name" className="text-[#33303F] text-sm font-medium">Studio name</Label>
          <div className="relative">
            <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8A8599]" />
            <Input id="own-name" value={name} onChange={e => setName(e.target.value)} maxLength={150} autoComplete="organization" placeholder="Your studio name" className="pl-10 h-11 bg-white border-[#E4E0EC]" required />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="own-phone" className="text-[#33303F] text-sm font-medium">Studio phone <span className="text-[#8A8599] font-normal">(optional)</span></Label>
          <div className="relative">
            <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8A8599]" />
            <Input id="own-phone" type="tel" value={phone} onChange={e => setPhone(e.target.value)} maxLength={30} autoComplete="tel" placeholder="Phone number" className="pl-10 h-11 bg-white border-[#E4E0EC]" />
          </div>
        </div>
        </>}
        <Button type="submit" disabled={busy} className="w-full h-11 bg-[#7D5CEF] hover:bg-[#5B3FD0] text-white font-semibold">
          {busy ? <span className="flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />{step ? "Opening your studio…" : "Sending the code…"}</span> : step ? "Open my studio" : "Continue"}
        </Button>
        {step && (
          <div className="flex items-center justify-between gap-3">
            <button type="button" disabled={busy} onClick={() => { setStep(null); setError(""); setNote(""); }} className="min-h-10 text-sm font-semibold text-[#6B6680] hover:text-[#33303F]">Change the name</button>
            <button type="button" disabled={busy} onClick={() => void sendCode(true)} className="min-h-10 text-sm font-semibold text-[#7D5CEF] hover:text-[#5B3FD0]">Send a new code</button>
          </div>
        )}
      </form>
      <Link href={back} className="inline-block mt-6 text-sm font-semibold text-[#7D5CEF] hover:text-[#5B3FD0]">← Not now</Link>
    </div>
  );
}
