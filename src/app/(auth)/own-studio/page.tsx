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
import { apiFetch, API_URL as API } from "@/lib/api";
import { enterSession, type Session } from "@/lib/studio-session";

type Me = { email: string; role: string; phone?: string | null; company?: { name?: string } };
const SIGN_IN = "/login?from=/own-studio";

export default function OwnStudioPage() {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [can, setCan] = useState(true);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  /** The code is on its way: where it went and whether a new password is needed too. */
  const [step, setStep] = useState<{ sentTo: string; needPassword: boolean } | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!localStorage.getItem("access_token")) { router.replace(SIGN_IN); return; }
    Promise.all([apiFetch(`${API}/auth/me`), apiFetch(`${API}/auth/studios`)]).then(async ([a, b]) => {
      if (!a.ok) { router.replace(SIGN_IN); return; }
      setMe(await a.json());
      const list = b.ok ? await b.json() : null;
      if (list) setCan(list.canOpenOwn !== false);
    }).catch(() => setError("Couldn't reach StuPanel. Check your internet and try again."));
  }, [router]);

  const back = me?.role === "staff" ? "/member/dashboard" : "/dashboard";

  const post = (path: string, extra: object = {}) => apiFetch(`${API}/auth/own-studio${path}`, {
    method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ companyName: name.trim(), ...(phone.trim() ? { phone: phone.trim() } : {}), ...extra }),
  }).catch(() => null);
  const say = (r: Response | null, d: { message?: string | string[] } | undefined, other: string) =>
    r?.status === 429 && !d?.message?.includes("codes") ? "Too many tries. Wait 10 minutes, then try again." : (Array.isArray(d?.message) ? d.message[0] : d?.message) || other;

  async function sendCode(again = false) {
    if (busy) return;
    setBusy(true); setError(""); setNote("");
    const r = await post("/code");
    const d = await r?.json().catch(() => ({}));
    setBusy(false);
    if (!r?.ok) { setError(say(r, d, "Couldn't send the code. Please try again.")); return; }
    setStep(d); setCode("");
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
    const r = await post("", { code: code.trim(), ...(step.needPassword ? { password } : {}) });
    const d = await r?.json().catch(() => ({}));
    if (!r?.ok) {
      setBusy(false);
      setError(say(r, d, "Couldn't open your studio. Please try again."));
      return;
    }
    enterSession(d as Session, "/onboarding"); // a full page load: every part starts fresh for the new studio
  }

  if (!me && !error) return <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-[#7D5CEF]" /></div>;

  if (me && !can) {
    return (
      <div>
        <h2 className="text-2xl font-bold text-[#17151F]">You have your own studio</h2>
        <p className="text-[#6B6680] mt-1 text-sm">Open it from the studio name at the top of the menu.</p>
        <Button onClick={() => router.replace(back)} className="mt-6 w-full h-11 bg-[#7D5CEF] hover:bg-[#5B3FD0] text-white font-semibold">Go back to StuPanel</Button>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-7">
        <h2 className="text-2xl font-bold text-[#17151F]">Open your own studio</h2>
        <p className="text-[#6B6680] mt-1 text-sm">30 days free · No card needed</p>
        {me && (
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
        <Button type="submit" disabled={busy || !me} className="w-full h-11 bg-[#7D5CEF] hover:bg-[#5B3FD0] text-white font-semibold">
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
