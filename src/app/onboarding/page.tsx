"use client";
import { SearchInline } from "@/components/ui/apple";

/**
 * A new studio's first minutes (Faisal 2-DEC-2026): country (a must, suggested from where StuPanel
 * is opened), studio name with its free web address checked as you type, the kinds of work, and a logo.
 * Picking a country sets money, phone code, time zone, tax name and program types; all can change
 * later in Settings, where a short guide helps with the rest.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronLeft, ChevronRight, Loader2, MapPin, Search, Upload } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { BrandMark } from "@/components/layout/app-sidebar";
import { COUNTRIES, COUNTRY_BY_CODE, CURRENCY_SIGN, localPhone, type Country } from "@/lib/countries";
import { cn } from "@/lib/utils";
import { skipSetupNudge } from "@/lib/studio-session";

const STEPS = ["Country", "Studio name", "Kind of work", "Logo"] as const;

const WORKS = [
  { id: "wedding", title: "Weddings", sub: (c: Country) => (c.code === "BD" ? "Holud, Akd, Wedding, Reception" : c.code === "IN" ? "Haldi, Mehendi, Sangeet, Wedding" : "Every part of the wedding") },
  { id: "events", title: "Family events", sub: () => "Birthdays, family programs" },
  { id: "corporate", title: "Corporate", sub: () => "Events, seminars, launches" },
  { id: "school", title: "Schools & colleges", sub: () => "Programs, convocations" },
  { id: "portrait", title: "Portrait & family", sub: () => "Studio and outdoor shoots" },
  { id: "product", title: "Product & commercial", sub: () => "Shoots for brands" },
  { id: "video", title: "Video only", sub: () => "Films, reels, documentaries" },
];
/** Old "studio type" from the first kind of work (kept on the studio for reports). */
const STUDIO_TYPE: Record<string, string> = { wedding: "wedding", events: "mixed", corporate: "corporate", school: "corporate", portrait: "portrait", product: "mixed", video: "video" };

const slugify = (v: string) => v.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30);
type SlugCheck = { state: "idle" | "checking" | "ok" | "taken"; message?: string };

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [country, setCountry] = useState<Country>(COUNTRIES[0]);
  const [suggested, setSuggested] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [check, setCheck] = useState<SlugCheck>({ state: "idle" });
  const [phone, setPhone] = useState("");
  const [works, setWorks] = useState<string[]>(["wedding"]);
  const [logo, setLogo] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [siteNote, setSiteNote] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const checkSeq = useRef(0);

  // Signed in? Fill in what sign-up already knows, and suggest the country StuPanel is opened from.
  useEffect(() => {
    if (!localStorage.getItem("access_token")) { router.replace("/login"); return; }
    apiFetch(`${API}/companies/me`).then(r => (r.ok ? r.json() : null)).then(c => {
      if (!c) return;
      // Set up already (the page opened again by Back or an old link): starting over would undo their settings.
      if (c.onboardingCompleted) { router.replace("/dashboard"); return; }
      if (c.name) { setName(c.name); setSlug(slugify(c.name)); }
      if (c.logoUrl) setLogo(c.logoUrl);
      const p = String(c.phone ?? "");
      const dial = COUNTRIES.filter(x => p.startsWith(x.dial)).sort((a, b) => b.dial.length - a.dial.length)[0];
      setPhone(dial ? p.slice(dial.dial.length) : p.replace(/^\+/, ""));
    }).catch(() => {});
    fetch("/api/geo").then(r => r.json()).then((g: { country: string | null }) => {
      const c = g.country ? COUNTRY_BY_CODE.get(g.country) : undefined;
      if (c) { setSuggested(c.code); setCountry(c); }
    }).catch(() => {});
  }, [router]);

  // The web address is checked a moment after typing stops.
  useEffect(() => {
    if (step !== 1) return;
    const s = slug;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!s) { setCheck({ state: "idle" }); return; }
    if (s.length < 3) { setCheck({ state: "taken", message: "Use at least 3 letters" }); return; }
    const seq = ++checkSeq.current;
    setCheck({ state: "checking" });
    const t = setTimeout(() => {
      apiFetch(`${API}/site/slug-check?slug=${encodeURIComponent(s)}`).then(r => (r.ok ? r.json() : null)).then(d => {
        if (seq !== checkSeq.current) return;
        if (!d) { setCheck({ state: "idle" }); return; }
        setCheck(d.ok ? { state: "ok" } : { state: "taken", message: d.message });
      }).catch(() => seq === checkSeq.current && setCheck({ state: "idle" }));
    }, 450);
    return () => clearTimeout(t);
  }, [slug, step]);

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    const all = t ? COUNTRIES.filter(c => c.name.toLowerCase().includes(t) || c.dial.includes(t) || c.currency.toLowerCase().includes(t)) : COUNTRIES;
    // The suggested country first.
    return suggested ? [...all.filter(c => c.code === suggested), ...all.filter(c => c.code !== suggested)] : all;
  }, [q, suggested]);

  const ideas = useMemo(() => {
    if (check.state !== "taken" || !slug || slug.length < 3) return [];
    return [`${slug}-studio`, `${slug}${country.code.toLowerCase()}`, `${slug}-photo`].map(s => s.slice(0, 40));
  }, [check.state, slug, country.code]);

  const canNext = step === 0 ? !!country : step === 1 ? name.trim().length > 1 && slug.length >= 3 && check.state !== "taken" && check.state !== "checking" : step === 2 ? works.length > 0 : true;

  const uploadLogo = useCallback(async (file: File) => {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { setError("Use a JPG, PNG or WebP image"); return; }
    if (file.size > 5 * 1024 * 1024) { setError("That image is over 5 MB. Try a smaller one."); return; }
    setError(null); setUploading(true);
    try {
      const form = new FormData(); form.append("file", file, file.name);
      const r = await apiFetch(`${API}/companies/logo`, { method: "POST", body: form });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || "Couldn't upload the logo");
      const s = await apiFetch(`${API}/companies/me`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ logoUrl: d.url }) });
      if (!s.ok) throw new Error("Couldn't save the logo");
      setLogo(d.url);
    } catch (e) { setError(e instanceof Error ? e.message : "Couldn't upload the logo"); }
    finally { setUploading(false); }
  }, []);

  async function finish() {
    setSaving(true); setError(null);
    try {
      const tz = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return ""; } })();
      // This device's own time zone when it is in the chosen country; otherwise the country's main one.
      const here = suggested === country.code && tz ? tz : country.tz;
      const r = await apiFetch(`${API}/companies/onboarding`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(), phone: localPhone(country.dial, phone) ? `${country.dial}${localPhone(country.dial, phone)}` : undefined,
          country: country.name, currency: country.currency, timezone: here, works, studioType: STUDIO_TYPE[works[0]] ?? "mixed",
        }),
      });
      if (!r.ok) { const d = await r.json().catch(() => ({})); throw new Error(Array.isArray(d.message) ? d.message[0] : d.message || "Couldn't save. Try again."); }
      // The free web address: the website is made with it now (not published until the studio wants).
      if (slug.length >= 3 && check.state !== "taken") {
        const made = await apiFetch(`${API}/site`).then(x => (x.ok ? x.json() : null)).catch(() => null);
        if (made?.slug !== slug) {
          const s = await apiFetch(`${API}/site`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug }) }).catch(() => null);
          if (!s?.ok) setSiteNote("Your web address could not be saved. Pick it again under Website in the menu.");
        }
      }
      setStep(4);
    } catch (e) { setError(e instanceof Error ? e.message : "Couldn't save. Try again."); }
    finally { setSaving(false); }
  }

  function next() {
    if (!canNext || saving) return;
    setError(null);
    if (step === 3) { finish(); return; }
    setStep(s => s + 1);
    window.scrollTo({ top: 0 });
  }

  const shownSlug = slug || "yourstudio";
  const facts = [
    { k: "Country", v: country.name }, { k: "Money", v: `${CURRENCY_SIGN[country.currency] ? CURRENCY_SIGN[country.currency] + " " : ""}${country.currency}` },
    { k: "Phone code", v: country.dial }, { k: "Time", v: country.tzLabel },
  ];
  const chips = [`${country.currency} money`, `Phone ${country.dial}`, country.tzLabel, `Tax: ${country.tax}`, WORKS[0].sub(country)];

  return (
    <div className="min-h-dvh flex text-[#17151F] sp-shell" style={{ background: "var(--onb-bg, linear-gradient(135deg, #FBE7D6 0%, #F8EEE6 45%, #F1E8F7 100%))" }}>
      {/* Computer: the studio taking shape */}
      <aside className="hidden lg:flex w-[460px] xl:w-[520px] flex-shrink-0 bg-[#16141D] text-white relative overflow-hidden flex-col gap-9 p-11">
        <div aria-hidden="true" className="sp-drift pointer-events-none absolute -right-40 -top-32 w-[520px] h-[520px] rounded-full"
          style={{ background: "radial-gradient(circle, rgba(233,194,122,.30), rgba(125,92,239,.22) 45%, transparent 70%)" }} />
        <div className="relative flex items-center gap-2.5"><BrandMark size={34} /><span className="text-[21px] font-extrabold tracking-[-0.02em]">Stu<span className="text-[#B29DF8]">Panel</span></span></div>
        <div className="relative">
          <p className="text-[13px] font-semibold text-white/55 mb-2.5">Your studio, taking shape</p>
          <div className="sp-rise rounded-[22px] bg-white/[.07] border border-white/10 p-5 space-y-4">
            <div className="flex items-center gap-3.5">
              {logo
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={logo} alt="" className="w-[52px] h-[52px] rounded-[15px] object-contain bg-white" />
                : <span className="w-[52px] h-[52px] rounded-[15px] bg-gradient-to-br from-[#7D5CEF] to-[#B29DF8] flex items-center justify-center text-xl font-extrabold">{(name.trim()[0] || "S").toUpperCase()}</span>}
              <span className="min-w-0">
                <span className="block text-[19px] font-bold truncate">{name.trim() || "Your studio"}</span>
                <span className="block text-[13.5px] text-[#E9C27A] truncate">{shownSlug}.stupanel.com</span>
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {facts.map(f => (
                <span key={f.k} className="rounded-[12px] bg-white/[.06] px-3 py-2.5">
                  <span className="block text-[11.5px] text-white/50">{f.k}</span>
                  <span key={f.v} className="sp-pop block text-sm font-semibold truncate">{f.v}</span>
                </span>
              ))}
            </div>
          </div>
        </div>
        <ol className="relative mt-auto space-y-3.5">
          {STEPS.map((s, i) => (
            <li key={s} className="flex items-center gap-3 text-[14.5px]">
              <span className={cn("w-7 h-7 rounded-full flex items-center justify-center text-[13px] font-bold transition-colors duration-500",
                i < step ? "bg-[#E9C27A] text-[#16141D]" : i === step ? "bg-white text-[#16141D]" : "bg-white/[.08] text-white/60")}>
                {i < step ? <Check className="w-3.5 h-3.5" strokeWidth={3} /> : i + 1}
              </span>
              <span className={cn(i === step ? "font-bold text-white" : i < step ? "text-white" : "text-white/55")}>{s}</span>
              {i === 3 && <span className="text-xs text-white/40">optional</span>}
            </li>
          ))}
        </ol>
      </aside>

      {/* The form */}
      <main className="flex-1 min-w-0 flex flex-col items-center px-4 sm:px-6 pt-5 lg:pt-16 pb-6">
        <div className="w-full max-w-[520px] lg:hidden mb-5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2"><BrandMark size={28} /><span className="text-[18px] font-extrabold tracking-[-0.02em]">Stu<span className="text-[#7D5CEF]">Panel</span></span></span>
            <span className="text-[13px] font-semibold text-[#6B6680]">{step < 4 ? `Step ${step + 1} of 4` : "Done"}</span>
          </div>
          <div className="mt-3 grid grid-cols-4 gap-1.5" aria-hidden="true">
            {STEPS.map((s, i) => <span key={s} className={cn("h-[5px] rounded-full transition-colors duration-500", i < step ? "bg-[#7D5CEF]" : i === step ? "bg-[#16141D]" : "bg-[#E6E2EE]")} />)}
          </div>
        </div>

        <div key={step} className="w-full max-w-[520px] flex-1">
          {step === 0 && (
            <div className="space-y-4">
              <Head title="Where is your studio?" sub="We set money, phone codes, time and tax to match. You can change any of it later." />
              {suggested && COUNTRY_BY_CODE.get(suggested) && (
                <p className="sp-rise flex items-center gap-2 rounded-[14px] bg-[#F4F0FF] border border-[#E2D9FF] px-3.5 py-2.5 text-[13.5px] text-[#4A3A99]" style={{ animationDelay: "60ms" }}>
                  <MapPin className="w-4 h-4 text-[#5B3FD0] flex-shrink-0" />You are opening StuPanel from {COUNTRY_BY_CODE.get(suggested)!.name}, so it is chosen for you.
                </p>
              )}
              <div className="sp-rise" style={{ animationDelay: "110ms" }}>
                <SearchInline boxClassName="h-12" value={q} onChange={e => setQ(e.target.value)} placeholder="Search a country" aria-label="Search countries" />
              </div>
              <div role="radiogroup" aria-label="Country" className="sp-rise space-y-1.5 max-h-[260px] lg:max-h-[300px] overflow-y-auto p-0.5 -m-0.5" style={{ animationDelay: "160ms" }}>
                {list.length === 0 && <p className="text-sm text-[#6B6680] px-1 py-3">No country matches “{q}”.</p>}
                {list.map(c => {
                  const on = c.code === country.code;
                  return (
                    <button key={c.code} role="radio" aria-checked={on} onClick={() => setCountry(c)}
                      className={cn("w-full flex items-center gap-3 p-2.5 rounded-[14px] border text-left transition-all active:scale-[.99]",
                        on ? "border-[#7D5CEF] bg-[#F6F2FF] ring-[3px] ring-[#7D5CEF]/12" : "border-[#E6E2EE] bg-white hover:border-[#CFC6EE]")}>
                      <span className={cn("w-[38px] h-[38px] rounded-[11px] flex items-center justify-center text-[12.5px] font-extrabold flex-shrink-0 transition-colors", on ? "bg-[#7D5CEF] text-white" : "bg-[#F1EFF6] text-[#4A4658]")}>{c.code}</span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-[15px] font-semibold">{c.name}{c.code === suggested && <span className="ml-1.5 text-xs font-semibold text-[#5B3FD0]">suggested</span>}</span>
                        <span className="block text-[12.5px] text-[#6B6680] truncate">{c.dial} · {c.currency} · {c.tzLabel}</span>
                      </span>
                      {on && <span className="sp-pop w-6 h-6 rounded-full bg-[#7D5CEF] flex items-center justify-center flex-shrink-0"><Check className="w-3.5 h-3.5 text-white" strokeWidth={3} /></span>}
                    </button>
                  );
                })}
              </div>
              <div className="pt-2">
                <p className="text-[13px] font-bold text-[#8A8599] mb-2">Set for {country.name}</p>
                <div key={country.code} className="flex flex-wrap gap-1.5">
                  {chips.map((t, i) => <span key={t} className="sp-pop text-[13px] font-semibold text-[#33303F] bg-white border border-[#ECE8F3] rounded-full px-3 py-1.5" style={{ animationDelay: `${i * 55}ms` }}>{t}</span>)}
                </div>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <Head title="Name your studio" sub="Clients see this name on quotes, invoices and your website." />
              <Field label="Studio name" id="sn" delay={60}>
                <input id="sn" value={name} autoComplete="organization" placeholder="Your studio name" maxLength={150}
                  onChange={e => { setName(e.target.value); if (!slugEdited) setSlug(slugify(e.target.value)); }}
                  className="w-full h-12 px-3.5 rounded-[13px] border border-[#E2DEEA] bg-white text-[15.5px] outline-none focus:border-[#7D5CEF] focus:ring-4 focus:ring-[#7D5CEF]/15 transition" />
              </Field>
              <div className="sp-rise rounded-[18px] bg-white border border-[#ECE8F3] p-3.5 space-y-2" style={{ animationDelay: "120ms" }}>
                <label htmlFor="sl" className="block text-[13.5px] font-semibold text-[#33303F]">Your free website address</label>
                <div className={cn("flex items-center h-[50px] rounded-[13px] bg-[#FBFAFD] border-[1.5px] transition-colors focus-within:ring-4 focus-within:ring-[#7D5CEF]/15",
                  check.state === "taken" ? "border-[#E7A3B3]" : check.state === "ok" ? "border-[#9AD5B6]" : "border-[#E2DEEA]")}>
                  <span className="pl-3.5 text-[14.5px] text-[#8A8599] hidden sm:inline">https://</span>
                  <input id="sl" value={slug} onChange={e => { setSlug(slugify(e.target.value)); setSlugEdited(true); }} maxLength={40} aria-describedby="sl-state"
                    style={{ outline: "none", boxShadow: "none" }} className="flex-1 min-w-0 bg-transparent text-[15.5px] font-bold pl-3.5 pr-2 sm:pl-0.5 sm:pr-0.5" />
                  <span className="pr-3.5 text-[14.5px] font-semibold text-[#5E5A72]">.stupanel.com</span>
                </div>
                <div id="sl-state" aria-live="polite" className="min-h-[22px]">
                  {/* A name in Bangla or another script can't make a web address by itself. */}
                  {!slug && name.trim().length > 1 && <span className="text-[13.5px] font-semibold text-[#9A5B00]">Type your web address in English letters, for example your studio&apos;s name.</span>}
                  {check.state === "checking" && <span className="text-[13px] text-[#6B6680] flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" />Checking…</span>}
                  {check.state === "ok" && (
                    <span key={slug} className="sp-pop text-[13.5px] font-semibold text-[#1F8A5B] flex items-center gap-1.5">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path className="sp-draw" d="M5 12l4 4L19 6" /></svg>
                      {slug}.stupanel.com is free and will be yours
                    </span>
                  )}
                  {check.state === "taken" && (
                    <div className="space-y-2">
                      <span className="sp-pop block text-[13.5px] font-semibold text-[#B32A49]">{check.message || "This address is taken"}{ideas.length ? ". Try one of these:" : ""}</span>
                      {ideas.length > 0 && <div className="flex flex-wrap gap-1.5">
                        {ideas.map(s => <button key={s} onClick={() => { setSlug(s); setSlugEdited(true); }} className="h-[34px] px-3 rounded-full border border-[#E6E2EE] bg-white text-[13px] font-semibold text-[#5B3FD0] hover:border-[#CFC6EE]">{s}.stupanel.com</button>)}
                      </div>}
                    </div>
                  )}
                </div>
                <p className="text-[12.5px] text-[#6B6680]">You can change it later, or connect your own domain.</p>
              </div>
              <Field label="Your phone (WhatsApp)" id="ph" delay={180}>
                <div className="flex h-12 rounded-[13px] border border-[#E2DEEA] bg-white overflow-hidden focus-within:border-[#7D5CEF] focus-within:ring-4 focus-within:ring-[#7D5CEF]/15 transition">
                  <span className="px-3 flex items-center bg-[#F6F4FA] border-r border-[#E2DEEA] text-[14.5px] font-bold">{country.dial}</span>
                  <input id="ph" type="tel" inputMode="tel" autoComplete="tel-national" value={phone} onChange={e => setPhone(e.target.value.replace(/[^\d+\s-]/g, ""))} placeholder={country.phone}
                    style={{ outline: "none", boxShadow: "none" }} className="flex-1 min-w-0 px-3 bg-transparent text-[15.5px]" />
                </div>
              </Field>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <Head title="What work do you do?" sub="Pick all that fit. We set up the program types and their days for you." />
              <div className="sp-rise grid grid-cols-1 sm:grid-cols-2 gap-2" style={{ animationDelay: "70ms" }}>
                {WORKS.map(w => {
                  const on = works.includes(w.id);
                  return (
                    <button key={w.id} aria-pressed={on} onClick={() => setWorks(v => (on ? v.filter(x => x !== w.id) : [...v, w.id]))}
                      className={cn("relative text-left p-3.5 rounded-[14px] border transition-all active:scale-[.98]",
                        on ? "border-[#7D5CEF] bg-[#F6F2FF] ring-[3px] ring-[#7D5CEF]/12" : "border-[#E6E2EE] bg-white hover:border-[#CFC6EE]")}>
                      <span className="block text-[15px] font-bold pr-7">{w.title}</span>
                      <span className="block text-[12.5px] text-[#6B6680] mt-0.5">{w.sub(country)}</span>
                      {on && <span className="sp-pop absolute right-3 top-3.5 w-5 h-5 rounded-full bg-[#7D5CEF] flex items-center justify-center"><Check className="w-3 h-3 text-white" strokeWidth={3} /></span>}
                    </button>
                  );
                })}
              </div>
              <p className="text-[13px] text-[#6B6680]">Types you do not pick are kept but turned off. Turn them on any time in Settings → Program types.</p>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <Head title="Add your logo" sub="It goes on quotes, invoices, emails and your website. You can skip this." />
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label="Choose a logo"
                onChange={e => { const f = e.target.files?.[0]; if (f) uploadLogo(f); e.target.value = ""; }} />
              <button onClick={() => fileRef.current?.click()} disabled={uploading}
                className="sp-rise w-full h-[220px] rounded-[18px] border-2 border-dashed border-[#D6CFEA] bg-[#FBFAFE] hover:bg-white flex flex-col items-center justify-center gap-2.5 transition-colors" style={{ animationDelay: "80ms" }}>
                {logo
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img key={logo} src={logo} alt="Your logo" className="sp-pop w-24 h-24 object-contain rounded-[16px] bg-white" />
                  : <span className="w-14 h-14 rounded-[16px] bg-[#EEE8FD] flex items-center justify-center">{uploading ? <Loader2 className="w-6 h-6 text-[#5B3FD0] animate-spin" /> : <Upload className="w-6 h-6 text-[#5B3FD0]" />}</span>}
                <span className="text-[15px] font-bold">{uploading ? "Uploading…" : logo ? "Change logo" : "Choose a logo"}</span>
                <span className="text-[13px] text-[#6B6680]">JPG, PNG or WebP, square works best</span>
              </button>
            </div>
          )}

          {step === 4 && (
            <div className="flex flex-col items-center text-center pt-8 space-y-4">
              <span className="sp-pop w-[84px] h-[84px] rounded-full bg-[#1F8A5B] flex items-center justify-center shadow-[0_0_0_12px_rgba(31,138,91,.12)]">
                <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path className="sp-draw" d="M5 12l4 4L19 6" /></svg>
              </span>
              <h1 className="sp-rise text-[28px] lg:text-[34px] font-extrabold tracking-[-0.025em] leading-[1.12]">Your studio is ready</h1>
              <p className="sp-rise text-[15.5px] leading-relaxed text-[#5E5A72] max-w-[420px]" style={{ animationDelay: "100ms" }}>
                {name.trim() || "Your studio"} is set up for {country.name}. A short guide in Settings helps with the rest: how clients pay you, shifts and team pay.
              </p>
              {siteNote && <p className="text-[13px] text-[#9A5B00] bg-[#FCEFD6] rounded-[12px] px-3 py-2">{siteNote}</p>}
              <div className="sp-rise flex flex-col sm:flex-row gap-2 pt-2" style={{ animationDelay: "200ms" }}>
                <button onClick={() => router.push("/settings?pane=setup")} className="h-[50px] px-6 rounded-full bg-[#16141D] text-white text-[15px] font-bold inline-flex items-center justify-center gap-2">Continue setup<ChevronRight className="w-4 h-4" /></button>
                <button onClick={() => { skipSetupNudge(); router.push("/dashboard"); }} className="h-[50px] px-6 rounded-full bg-white text-[#17151F] border border-[#E2DEEA] text-[15px] font-bold">Open my dashboard</button>
              </div>
            </div>
          )}
        </div>

        {error && <p role="alert" className="w-full max-w-[520px] mt-3 px-4 py-3 rounded-[12px] bg-[#FEF5F7] border border-[#F6CFD8] text-[#C2304F] text-sm">{error}</p>}

        {step < 4 && (
          <div className="w-full max-w-[520px] sticky bottom-0 mt-6 pt-3 pb-1 flex items-center gap-2 max-lg:bg-[#EEF5F2]/90 max-lg:backdrop-blur-md max-lg:-mx-4 max-lg:px-4 max-lg:w-[calc(100%+2rem)]">
            {step > 0 && <button onClick={() => { setStep(s => s - 1); setError(null); }} className="h-[50px] px-3.5 rounded-full text-[15px] font-bold text-[#5E5A72] inline-flex items-center gap-1"><ChevronLeft className="w-4 h-4" />Back</button>}
            <span className="flex-1" />
            {step === 3 && !logo && <button onClick={finish} disabled={saving} className="h-[50px] px-4 rounded-full text-[15px] font-bold text-[#5B3FD0]">Skip, add later</button>}
            <button onClick={next} disabled={!canNext || saving || uploading}
              className="h-[50px] px-6 rounded-full bg-[#16141D] text-white text-[15px] font-bold inline-flex items-center gap-2 disabled:opacity-40 active:scale-[.97] transition-[transform,opacity]">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}{step === 3 ? "Finish" : "Continue"}{!saving && <ChevronRight className="w-4 h-4" />}
            </button>
          </div>
        )}
      </main>
    </div>
  );
}

function Head({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="sp-rise space-y-2 pb-1">
      <h1 className="text-[28px] lg:text-[34px] font-extrabold tracking-[-0.025em] leading-[1.12]">{title}</h1>
      <p className="text-[15.5px] leading-relaxed text-[#5E5A72]">{sub}</p>
    </div>
  );
}

function Field({ label, id, delay, children }: { label: string; id: string; delay: number; children: React.ReactNode }) {
  return (
    <div className="sp-rise space-y-1.5" style={{ animationDelay: `${delay}ms` }}>
      <label htmlFor={id} className="block text-[13.5px] font-semibold text-[#33303F]">{label}</label>
      {children}
    </div>
  );
}
