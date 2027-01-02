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
import { Check, ChevronLeft, ChevronRight, Globe, Loader2, MapPin, RotateCw, Upload } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { BrandMark } from "@/components/layout/app-sidebar";
import { COUNTRIES, COUNTRY_BY_CODE, CURRENCY_SIGN, type Country } from "@/lib/countries";
import { cn } from "@/lib/utils";
import { skipSetupNudge } from "@/lib/studio-session";
import { DIALS, dialIn, wholePhone, zoneFor, zoneLabel } from "@/lib/studio-place";
import { keepSteps, readSteps, type FirstSteps } from "@/lib/first-steps";
import { askFor, isRec, useRecord, type Read } from "@/lib/use-section";
import { sendJson } from "@/lib/saver";
import { saidNo } from "@/lib/open-send";
import { went, whyNot } from "@/lib/confirmed";
import { NotLoaded } from "@/components/ui/section-state";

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
/** What StuPanel said about one address. It counts for that address only. */
type SlugCheck = { slug: string; state: "ok" | "taken" | "unknown"; message?: string };
type Company = { name: string; phone: string; logoUrl: string | null; done: boolean };
const text = (v: unknown) => (typeof v === "string" ? v : "");
const readCompany: Read<Company> = v => (isRec(v) && typeof v.onboardingCompleted === "boolean" ? { name: text(v.name), phone: text(v.phone), logoUrl: text(v.logoUrl) || null, done: v.onboardingCompleted } : null);
const readSlug: Read<{ slug: string }> = v => (isRec(v) && typeof v.slug === "string" && v.slug ? { slug: v.slug } : null);
const readCheck: Read<{ ok: boolean; message: string }> = v => (isRec(v) && typeof v.ok === "boolean" ? { ok: v.ok, message: text(v.message) } : null);
const askSlug = () => askFor(`${API}/site`, readSlug, new AbortController()).then(x => x.data?.slug ?? null);
/** The web address as it really is. `real` null = not known. `wanted`: what was chosen, when it is not that. */
type Place = { real: string | null; wanted: string | null; why: string };

export default function OnboardingPage() {
  const router = useRouter();
  const [signedIn, setSignedIn] = useState(false);
  const co = useRecord(signedIn ? `${API}/companies/me` : "", readCompany), { load: lookAgain } = co;
  // Only what was chosen or typed here. Whatever is still to come from StuPanel or the country guess fills the rest, and never writes over it.
  const [mine, setMine] = useState<FirstSteps>({});
  const [step, setStep] = useState(0);
  const [suggested, setSuggested] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [check, setCheck] = useState<SlugCheck | null>(null);
  const [checks, setChecks] = useState(0);
  const [newLogo, setLogo] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [place, setPlace] = useState<Place | null>(null);
  const [placing, setPlacing] = useState(false);
  const [late, setLate] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const country = COUNTRY_BY_CODE.get(mine.country ?? suggested ?? "") ?? COUNTRIES[0];
  const name = mine.name ?? co.data?.name ?? "";
  const slug = mine.slug ?? slugify(name);
  const works = mine.works ?? ["wedding"];
  const logo = newLogo ?? co.data?.logoUrl ?? null;
  // The phone number of the sign-up keeps its own country code, whatever country is chosen; an empty box follows the country.
  const savedDial = dialIn(co.data?.phone ?? "");
  const phone = mine.phone ?? (savedDial ? (co.data?.phone ?? "").slice(savedDial.length) : co.data?.phone ?? "");
  const dial = mine.dial ?? (mine.phone === undefined && phone ? savedDial || country.dial : country.dial);
  const zone = zoneFor(country, undefined, suggested);
  const change = useCallback((x: FirstSteps) => setMine(m => ({ ...m, ...x })), []);

  useEffect(() => {
    if (!localStorage.getItem("access_token")) { router.replace("/login"); return; }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- only known in the browser
    setMine(readSteps()); setStep(readSteps().step ?? 0); setSignedIn(true);
    // Suggest the country StuPanel is opened from.
    fetch("/api/geo").then(r => r.json()).then((g: { country: string | null }) => { if (g.country && COUNTRY_BY_CODE.has(g.country)) setSuggested(g.country); }).catch(() => {});
  }, [router]);

  // Kept until all of it is saved: a refresh goes on from here.
  const open = signedIn && co.data?.done === false && step < 4;
  useEffect(() => { if (open) keepSteps({ ...mine, step }); }, [open, mine, step]);

  const settle = (p: Place) => { setPlace(p); if (p.real && !p.wanted) { keepSteps(null); change({ wants: undefined }); } };
  /** Finish is at work: it decides itself where to go on. */
  const finishing = useRef(false);

  // Set up already. An address that was chosen but is not known to be saved: say how it is now. Else (Back, an old link): starting over would undo their settings.
  const done = co.data?.done === true, wants = mine.wants;
  useEffect(() => {
    if (!done || step === 4 || finishing.current) return;
    if (!wants) { router.replace("/dashboard"); return; }
    let live = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- what the saved first steps and the studio say together
    setStep(4); setPlacing(true);
    void askSlug().then(real => { if (!live) return; settle({ real, wanted: real === wants ? null : wants, why: "" }); setPlacing(false); });
    return () => { live = false; };
  }, [done, wants]); // eslint-disable-line react-hooks/exhaustive-deps

  // The web address is checked a moment after typing stops; the answer counts for the address it was asked for.
  const now = check?.slug === slug ? check : null, short = slug.length > 0 && slug.length < 3;
  const state = !slug ? "idle" : short ? "taken" : now?.state ?? "checking";
  useEffect(() => {
    if (step !== 1 || slug.length < 3) return;
    const stop = new AbortController();
    let live = true;
    const t = setTimeout(() => {
      void askFor(`${API}/site/slug-check?slug=${encodeURIComponent(slug)}`, readCheck, stop).then(({ data }) => {
        if (live) setCheck(!data ? { slug, state: "unknown" } : data.ok ? { slug, state: "ok" } : { slug, state: "taken", message: data.message });
      });
    }, 450);
    return () => { live = false; clearTimeout(t); stop.abort(); };
  }, [slug, step, checks]);
  const checkAgain = () => { setCheck(null); setChecks(n => n + 1); };
  /** "I'll choose it later" was pressed: said out loud, never by itself. */
  const later = !!mine.later;

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    const all = t ? COUNTRIES.filter(c => c.name.toLowerCase().includes(t) || c.dial.includes(t) || c.currency.toLowerCase().includes(t)) : COUNTRIES;
    // The suggested country first.
    return suggested ? [...all.filter(c => c.code === suggested), ...all.filter(c => c.code !== suggested)] : all;
  }, [q, suggested]);

  const ideas = state === "taken" && slug.length >= 3 ? [`${slug}-studio`, `${slug}${country.code.toLowerCase()}`, `${slug}-photo`].map(x => x.slice(0, 40)) : [];

  const canNext = step === 0 ? !!country : step === 1 ? name.trim().length > 1 && (later || state === "ok") : step === 2 ? works.length > 0 : true;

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
    if (saving) return;
    finishing.current = true; setSaving(true); setError(null);
    // From here on a refresh knows which address was chosen, whatever happens to the answers.
    const want = later ? "" : slug;
    const r = await sendJson("PATCH", "/companies/onboarding", {
      name: name.trim(), phone: wholePhone(dial, phone) || undefined,
      country: country.name, currency: country.currency, timezone: zone, works, studioType: STUDIO_TYPE[works[0]] ?? "mixed",
    }, 60_000);
    // No clear answer: the studio itself says if its first steps are saved.
    if (!went(r) && (saidNo(r.status) || !(await lookAgain())?.done)) {
      finishing.current = false; setSaving(false); setError(whyNot(r, "No answer came, and your studio is not saved yet. What you chose is still here: press Finish again."));
      return;
    }
    setLate(r.data?.packagesReady === false);
    const kept = { country: country.code, wants: want || undefined };
    change(kept); keepSteps({ ...mine, ...kept, step: 3 });
    setStep(4); setSaving(false); finishing.current = false;
    await settlePlace(want);
  }

  /** The free web address: the website is made with it now (not published until the studio wants). */
  async function settlePlace(want: string) {
    setPlacing(true);
    let real = await askSlug(), why = "";
    if (want && real !== want) {
      const s = await sendJson("PATCH", "/site", { slug: want });
      const said = went(s) ? readSlug(s.data, new URLSearchParams())?.slug : null;
      real = said ?? (saidNo(s.status) ? real : await askSlug());
      if (real !== want) why = whyNot(s, "No answer came.");
    }
    settle({ real, wanted: want && real !== want ? want : null, why });
    setPlacing(false);
  }
  const lookPlace = async () => { setPlacing(true); const real = await askSlug(), w = place?.wanted ?? null; settle({ real, wanted: real === w ? null : w, why: place?.why ?? "" }); setPlacing(false); };
  /** On from the last page: what is not settled is now left for later on purpose. */
  const leave = (to: string) => { keepSteps(null); router.push(to); };

  function next() {
    if (!canNext || saving) return;
    setError(null);
    if (step === 3) { finish(); return; }
    setStep(s => s + 1);
    window.scrollTo({ top: 0 });
  }

  const shownSlug = place?.real ?? (later ? "" : slug);
  const facts = [
    { k: "Country", v: country.name }, { k: "Money", v: `${CURRENCY_SIGN[country.currency] ? CURRENCY_SIGN[country.currency] + " " : ""}${country.currency}` },
    { k: "Phone code", v: dial }, { k: "Time", v: zoneLabel(country, zone) },
  ];
  const chips = [`${country.currency} money`, `Phone ${dial}`, zoneLabel(country, zone), `Tax: ${country.tax}`, WORKS[0].sub(country)];

  // Nothing is asked before it is known that this studio still needs it.
  const known = !!co.data && (!co.data.done || step === 4);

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
                <span className="block text-[13.5px] text-[#E9C27A] truncate">{!known ? "" : shownSlug ? `${shownSlug}.stupanel.com` : "Web address: later"}</span>
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {known && facts.map(f => (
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

        {!known ? (
          <div className="w-full max-w-[520px] flex-1">{co.failed && !co.busy ? <NotLoaded className="py-24" what="Your studio did not load. Nothing is changed." onRetry={co.retry} /> : <div role="status" aria-label="Loading" className="py-24 flex justify-center"><Loader2 className="w-7 h-7 animate-spin text-[#7D5CEF]" /></div>}</div>
        ) : <div key={step} className="w-full max-w-[520px] flex-1">
          {step === 0 && (
            <div className="space-y-4">
              <Head title="Where is your studio?" sub="We set money, phone codes, time and tax to match. You can change any of it later." />
              {suggested && country.code === suggested && (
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
                    <button key={c.code} role="radio" aria-checked={on} onClick={() => change({ country: c.code })}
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
                  onChange={e => change({ name: e.target.value })}
                  className="w-full h-12 px-3.5 rounded-[13px] border border-[#E2DEEA] bg-white text-[15.5px] outline-none focus:border-[#7D5CEF] focus:ring-4 focus:ring-[#7D5CEF]/15 transition" />
              </Field>
              <div className="sp-rise rounded-[18px] bg-white border border-[#ECE8F3] p-3.5 space-y-2" style={{ animationDelay: "120ms" }}>
                <label htmlFor="sl" className="block text-[13.5px] font-semibold text-[#33303F]">Your free website address</label>
                <div className={cn("flex items-center h-[50px] rounded-[13px] bg-[#FBFAFD] border-[1.5px] transition-colors focus-within:ring-4 focus-within:ring-[#7D5CEF]/15",
                  later ? "border-[#E2DEEA]" : state === "taken" ? "border-[#E7A3B3]" : state === "ok" ? "border-[#9AD5B6]" : "border-[#E2DEEA]")}>
                  <span className="pl-3.5 text-[14.5px] text-[#8A8599] hidden sm:inline">https://</span>
                  <input id="sl" value={slug} onChange={e => change({ slug: slugify(e.target.value), later: undefined })} maxLength={40} aria-describedby="sl-state"
                    style={{ outline: "none", boxShadow: "none" }} className="flex-1 min-w-0 bg-transparent text-[15.5px] font-bold pl-3.5 pr-2 sm:pl-0.5 sm:pr-0.5" />
                  <span className="pr-3.5 text-[14.5px] font-semibold text-[#5E5A72]">.stupanel.com</span>
                </div>
                <div id="sl-state" aria-live="polite" className={later || state === "unknown" ? "hidden" : "min-h-[22px]"}>
                  {/* A name in Bangla or another script can't make a web address by itself. */}
                  {!slug && name.trim().length > 1 && <span className="text-[13.5px] font-semibold text-[#9A5B00]">Type your web address in English letters, for example your studio&apos;s name.</span>}
                  {state === "checking" && <span className="text-[13px] text-[#6B6680] flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" />Checking…</span>}
                  {state === "ok" && (
                    <span key={slug} className="sp-pop text-[13.5px] font-semibold text-[#1F8A5B] flex items-center gap-1.5">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path className="sp-draw" d="M5 12l4 4L19 6" /></svg>
                      {slug}.stupanel.com is free and will be yours
                    </span>
                  )}
                  {state === "taken" && (
                    <div className="space-y-2">
                      <span className="sp-pop block text-[13.5px] font-semibold text-[#B32A49]">{short ? "Use at least 3 letters" : now?.message || "This address is taken"}{ideas.length ? ". Try one of these:" : ""}</span>
                      {ideas.length > 0 && <div className="flex flex-wrap gap-1.5">
                        {ideas.map(s => <button key={s} onClick={() => change({ slug: s, later: undefined })} className="h-[34px] px-3 rounded-full border border-[#E6E2EE] bg-white text-[13px] font-semibold text-[#5B3FD0] hover:border-[#CFC6EE]">{s}.stupanel.com</button>)}
                      </div>}
                    </div>
                  )}
                </div>
                {state === "unknown" && !later && (
                  <div role="alert" className="rounded-[13px] bg-[#FFF6E5] text-[#5C3D00] px-3.5 py-3 space-y-2">
                    <p className="text-[13.5px] leading-5">We could not check if <b className="break-all">{slug}.stupanel.com</b> is free. Check it again, or choose your address later.</p>
                    <button type="button" onClick={checkAgain} className="h-10 px-4 rounded-full bg-white text-[13px] font-semibold inline-flex items-center gap-2"><RotateCw className="w-4 h-4" aria-hidden />Check again</button>
                  </div>
                )}
                {later
                  ? <p className="rounded-[13px] bg-[#F4F0FF] text-[#4A3A99] px-3.5 py-3 text-[13.5px] leading-5">You choose your address later, under Website in the menu. Until then StuPanel gives your website a free one. <button type="button" onClick={() => { change({ later: undefined }); checkAgain(); }} className="font-semibold underline underline-offset-2">Choose it now</button></p>
                  : <p className="text-[12.5px] text-[#6B6680]">You can change it later, or connect your own domain. <button type="button" onClick={() => change({ later: true })} className="font-semibold text-[#5B3FD0] underline underline-offset-2">I&apos;ll choose it later</button></p>}
              </div>
              <Field label="Your phone (WhatsApp)" id="ph" delay={180}>
                <div className="flex h-12 rounded-[13px] border border-[#E2DEEA] bg-white overflow-hidden focus-within:border-[#7D5CEF] focus-within:ring-4 focus-within:ring-[#7D5CEF]/15 transition">
                  <select aria-label="Country code" value={dial} onChange={e => change({ dial: e.target.value, phone })} style={{ outline: "none", boxShadow: "none" }}
                    className="px-2 bg-[#F6F4FA] border-r border-[#E2DEEA] text-[14.5px] font-bold cursor-pointer">{DIALS.map(d => <option key={d} value={d}>{d}</option>)}</select>
                  <input id="ph" type="tel" inputMode="tel" autoComplete="tel-national" value={phone} onChange={e => { const v = e.target.value.replace(/[^\d+\s-]/g, ""); change({ phone: v, dial: v ? dialIn(v) || dial : undefined }); }} placeholder={COUNTRIES.find(c => c.dial === dial)?.phone ?? country.phone}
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
                    <button key={w.id} aria-pressed={on} onClick={() => change({ works: on ? works.filter(x => x !== w.id) : [...works, w.id] })}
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
                {name.trim() || "Your studio"} is set up{mine.country ? ` for ${country.name}` : ""}. A short guide in Settings helps with the rest: how clients pay you, shifts and team pay.
              </p>
              <div className="sp-rise w-full max-w-[420px] rounded-[18px] bg-white border border-[#ECE8F3] p-4 text-left" style={{ animationDelay: "150ms" }} aria-live="polite">
                <p className="text-[13px] font-semibold text-[#6B6680] flex items-center gap-1.5"><Globe className="w-4 h-4" aria-hidden />Your website address</p>
                {placing || !place ? <p role="status" className="mt-1.5 text-[14.5px] text-[#6B6680] flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />Saving your address…</p> : <>
                  {place.real && <p className="mt-1 text-[16px] font-bold break-all">{place.real}.stupanel.com</p>}
                  {!place.real && !place.wanted && <p className="mt-1 text-[14px] text-[#5C3D00]">We could not read it just now. You find it under Website in the menu.</p>}
                  {place.wanted && (
                    <p role="alert" className="mt-1.5 text-[13.5px] leading-5 text-[#5C3D00]">
                      {place.real ? <><b className="break-all">{place.wanted}.stupanel.com</b> is not saved. {place.why && place.why !== "No answer came." ? `${place.why.replace(/[.!]$/, "")}. ` : ""}Your website has the address above until you change it.</> : <>We can&apos;t say yet if <b className="break-all">{place.wanted}.stupanel.com</b> is saved.</>}
                    </p>
                  )}
                  {(place.wanted || !place.real) && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {place.real && place.wanted && <button type="button" onClick={() => void settlePlace(place.wanted!)} className="h-10 px-4 rounded-full bg-[#EEE8FD] text-[#5B3FD0] text-[13px] font-semibold inline-flex items-center gap-2"><RotateCw className="w-4 h-4" aria-hidden />Try to save it again</button>}
                      {!place.real && <button type="button" onClick={() => void lookPlace()} className="h-10 px-4 rounded-full bg-[#EEE8FD] text-[#5B3FD0] text-[13px] font-semibold inline-flex items-center gap-2"><RotateCw className="w-4 h-4" aria-hidden />Look again</button>}
                      {place.real && place.wanted && <button type="button" onClick={() => leave("/website?tab=address")} className="h-10 px-4 rounded-full border border-[#E2DEEA] text-[13px] font-semibold">Choose another one</button>}
                    </div>
                  )}
                </>}
              </div>
              {late && <p className="text-[13px] text-[#6B6680] max-w-[420px]">Our ready-made packages are still being added. They show under Packages in a few minutes.</p>}
              <div className="sp-rise flex flex-col sm:flex-row gap-2 pt-2" style={{ animationDelay: "200ms" }}>
                <button disabled={placing} onClick={() => leave("/settings?pane=setup")} className="h-[50px] px-6 rounded-full bg-[#16141D] text-white text-[15px] font-bold inline-flex items-center justify-center gap-2">Continue setup<ChevronRight className="w-4 h-4" /></button>
                <button disabled={placing} onClick={() => { skipSetupNudge(); leave("/dashboard"); }} className="h-[50px] px-6 rounded-full bg-white text-[#17151F] border border-[#E2DEEA] text-[15px] font-bold">Open my dashboard</button>
              </div>
            </div>
          )}
        </div>}

        {error && <p role="alert" className="w-full max-w-[520px] mt-3 px-4 py-3 rounded-[12px] bg-[#FEF5F7] border border-[#F6CFD8] text-[#C2304F] text-sm">{error}</p>}

        {known && step < 4 && (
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
