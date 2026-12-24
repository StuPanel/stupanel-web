"use client";

/**
 * "Open my own studio" for someone who already works in another studio's team (Faisal 24-DEC-2026): same email, same
 * password. They must be signed in, so nobody can open one with somebody else's email.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, Loader2, Phone } from "lucide-react";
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

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!name.trim()) { setError("Type your studio's name."); return; }
    setBusy(true); setError("");
    const r = await apiFetch(`${API}/auth/own-studio`, {
      method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ companyName: name.trim(), ...(phone.trim() ? { phone: phone.trim() } : {}) }),
    }).catch(() => null);
    const d = await r?.json().catch(() => ({}));
    if (!r?.ok) {
      setBusy(false);
      setError((Array.isArray(d?.message) ? d.message[0] : d?.message) || "Couldn't open your studio. Please try again.");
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
      <form onSubmit={submit} className="space-y-4">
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
        <Button type="submit" disabled={busy || !me} className="w-full h-11 bg-[#7D5CEF] hover:bg-[#5B3FD0] text-white font-semibold">
          {busy ? <span className="flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />Opening your studio…</span> : "Open my studio"}
        </Button>
      </form>
      <Link href={back} className="inline-block mt-6 text-sm font-semibold text-[#7D5CEF] hover:text-[#5B3FD0]">← Not now</Link>
    </div>
  );
}
