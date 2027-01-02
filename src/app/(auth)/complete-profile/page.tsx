"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, Phone, Lock, Eye, EyeOff, Loader2, CheckCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { API_URL as API } from "@/lib/api";
import { enterSession, fromLink, isSession, postPublic, type Session } from "@/lib/studio-session";
import { askFor, isRec, type Read } from "@/lib/use-section";
import { sendJson } from "@/lib/saver";
import { saidNo } from "@/lib/open-send";
import { went, whyNot } from "@/lib/confirmed";

const readName: Read<{ name: string }> = v => (isRec(v) && isRec(v.company) && typeof v.company.name === "string" ? { name: v.company.name } : null);
const readSet: Read<{ set: boolean }> = v => (isRec(v) && typeof v.hasPassword === "boolean" ? { set: v.hasPassword } : null);


export default function CompleteProfilePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  /** Only what was typed; the studio name starts as StuPanel has it. */
  const [typed, setTyped] = useState<Partial<Record<"companyName" | "phone" | "password" | "confirmPassword", string>>>({});

  // A new Google sign-up arrives with ?ticket=…: nothing exists yet, this form creates the studio.
  const [ticket] = useState(() => fromLink("ticket"));
  const [tries, setTries] = useState(0);
  const [start, setStart] = useState<{ name: string; who: string } | null>(null);
  /** Why the form can't start. `again`: asking once more may help; else the sign-up starts from Google again. */
  const [stopped, setStopped] = useState<{ why: string; again: boolean } | null>(null);
  /** StuPanel made this account already: nothing more to do here. */
  const [made, setMade] = useState(false);
  const form = { companyName: typed.companyName ?? start?.name ?? "", phone: typed.phone ?? "", password: typed.password ?? "", confirmPassword: typed.confirmPassword ?? "" };

  useEffect(() => {
    if (!ticket && !localStorage.getItem("access_token")) { router.replace("/login"); return; }
    let live = true;
    const no = (why: string, again: boolean) => { if (live) setStopped({ why, again }); };
    if (ticket) void postPublic<{ email: string; suggestedName?: string }>("/auth/google/signup-info", { ticket }, { good: d => typeof (d as { email?: unknown } | null)?.email === "string", lost: "Your sign-up did not load. Nothing is created yet." }).then(r => {
      if (!r.ok) return no(r.error, r.lost || r.status === 429);
      if (live) setStart({ name: r.data.suggestedName ?? "", who: r.data.email });
    });
    else void askFor(`${API}/auth/me`, readName, new AbortController()).then(({ data }) => {
      if (!data) return no("Your studio did not load. Nothing is changed.", true);
      if (live) setStart({ name: data.name, who: "" });
    });
    return () => { live = false; };
  }, [router, ticket, tries]);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setTyped(prev => ({ ...prev, [key]: e.target.value }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading || !start) return;
    setError(""); setMade(false);

    if (!form.companyName.trim()) { setError("Studio name is required."); return; }
    if (!form.password || form.password.length < 8) { setError("Please set a password (min 8 characters)."); return; }
    if (form.password !== form.confirmPassword) { setError("Passwords do not match."); return; }

    setLoading(true);
    const body: Record<string, string> = { companyName: form.companyName.trim(), password: form.password };
    if (form.phone.trim()) body.phone = form.phone.trim();

    if (ticket) {
      // Only now the studio is created; the answer is a signed-in session. Google's email opens one studio, so asking twice never makes two.
      const r = await postPublic<Session>("/auth/google/signup", { ticket, ...body }, { good: isSession, lost: "No answer came, so your studio may already be made. Press the button again: it is never made twice." });
      if (r.ok) { enterSession(r.data, "/onboarding"); return; }
      setLoading(false); setMade(r.status === 409); setError(r.error);
      return;
    }

    const r = await sendJson("PATCH", "/auth/complete-profile", body);
    let ok = went(r);
    // No clear answer, or "already set up" after one: the password that is there now says it was saved.
    if (!ok && (r.status === 403 || !saidNo(r.status))) ok = !!(await askFor(`${API}/profile`, readSet, new AbortController())).data?.set;
    if (ok) { window.location.href = "/onboarding"; return; }
    setLoading(false); setError(whyNot(r, "No answer came, and it may not be saved. What you typed is still here: press the button again."));
  }

  if (stopped) {
    return (
      <div role="alert">
        <h2 className="text-2xl font-bold text-[#17151F]">{stopped.again ? "This did not load" : "Start again with Google"}</h2>
        <p className="text-[#6B6680] mt-2 text-sm leading-relaxed">{stopped.why}</p>
        {stopped.again && <Button type="button" onClick={() => { setStopped(null); setTries(n => n + 1); }} className="mt-6 w-full h-11 bg-[#7D5CEF] hover:bg-[#5B3FD0] text-white font-semibold">Try again</Button>}
        <Link href={ticket ? "/register" : "/login"} className="mt-4 block text-sm font-semibold text-[#7D5CEF] hover:text-[#5B3FD0]">{ticket ? "← Back to Create account" : "← Back to sign in"}</Link>
      </div>
    );
  }
  if (!start) {
    return (
      <div role="status" aria-label="Loading" className="flex items-center justify-center py-16">
        <Loader2 className="w-6 h-6 animate-spin text-[#7D5CEF]" />
      </div>
    );
  }

  return (
    <>
      <div className="mb-7">
        <div className="w-12 h-12 rounded-2xl bg-[#F7F4FE] flex items-center justify-center mb-4">
          <CheckCircle className="w-6 h-6 text-[#7D5CEF]" />
        </div>
        <h2 className="text-2xl font-bold text-[#17151F]">Almost done!</h2>
        <p className="text-[#6B6680] mt-1 text-sm">
          {ticket ? "Name your studio and set a password to create your account." : "Confirm your studio details to finish setting up your account."}
        </p>
        {ticket && start.who && <p className="text-[#6B6680] mt-1 text-sm">Signing up as <span className="font-semibold text-[#17151F] break-all">{start.who}</span>. Nothing is created until you press the button.</p>}
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div role="alert" className="px-4 py-3 rounded-lg bg-[#FEF5F7] border border-[#F6CFD8] text-[#C2304F] text-sm">
            {error}{made && <Link href="/login" className="block mt-1.5 font-semibold underline underline-offset-2">Go to sign in</Link>}
          </div>
        )}

        {/* Company Name */}
        <div className="space-y-1.5">
          <Label className="text-[#33303F] text-sm font-medium">Studio / Company Name *</Label>
          <div className="relative">
            <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8A8599]" />
            <Input
              value={form.companyName}
              onChange={set("companyName")}
              placeholder="Your studio name"
              className="pl-10 h-11 border-[#E4E0EC]"
              required
            />
          </div>
        </div>

        {/* Phone */}
        <div className="space-y-1.5">
          <Label className="text-[#33303F] text-sm font-medium">
            Phone <span className="text-[#8A8599] font-normal">(optional)</span>
          </Label>
          <div className="relative">
            <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8A8599]" />
            <Input
              type="tel"
              value={form.phone}
              onChange={set("phone")}
              placeholder="Phone number"
              className="pl-10 h-11 border-[#E4E0EC]"
            />
          </div>
        </div>

        {/* Password */}
        <div className="space-y-1.5">
          <Label className="text-[#33303F] text-sm font-medium">
            Set Password *
          </Label>
          <p className="text-xs text-[#8A8599] -mt-1">Required — so you can also log in with email if Google sign-in isn&apos;t available.</p>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8A8599]" />
            <Input
              type={showPassword ? "text" : "password"}
              value={form.password}
              onChange={set("password")}
              placeholder="Min. 8 characters"
              className="pl-10 pr-10 h-11 border-[#E4E0EC]"
              required
            />
            <button type="button" onClick={() => setShowPassword(v => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8A8599] hover:text-[#4A4658]">
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label className="text-[#33303F] text-sm font-medium">Confirm Password *</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8A8599]" />
            <Input
              type={showConfirm ? "text" : "password"}
              value={form.confirmPassword}
              onChange={set("confirmPassword")}
              placeholder="Repeat password"
              className="pl-10 pr-10 h-11 border-[#E4E0EC]"
              required
            />
            <button type="button" onClick={() => setShowConfirm(v => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8A8599] hover:text-[#4A4658]">
              {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <Button type="submit" disabled={loading}
          className="w-full h-11 bg-[#7D5CEF] hover:bg-[#5B3FD0] text-white font-semibold mt-2">
          {loading ? <><Loader2 className="w-4 h-4 animate-spin mr-2" />Saving...</> : ticket ? "Create my studio" : "Continue to Setup"}
        </Button>
      </form>
    </>
  );
}
