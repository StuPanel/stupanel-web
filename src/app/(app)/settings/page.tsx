"use client";
import { SearchGlyph } from "@/components/ui/apple";

/**
 * Settings — laid out like macOS System Settings.
 * Desktop: sidebar (search + grouped panes) on the left, the pane on the right.
 * Mobile: the list first; tapping a pane slides into it with a back button.
 * Search finds any single setting and jumps straight to it.
 * Every change saves by itself (see _ui.tsx).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronRight, Search, Sparkles, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { apiFetch, API_URL as API } from "@/lib/api";
import { notify } from "@/components/feedback";
import { cn } from "@/lib/utils";
import { useStickyFit } from "@/lib/sticky-fit";
import { GROUPS, PANE_ALIASES, paneById, searchSettings, type PaneId } from "./_registry";
import { NotSet, SETUP, SetupBar, SetupFooter, SetupHome, panesToDo, setupDone, type SetupStepId } from "./_setup";
import { PaneHeader, SettingsCtx, Tile, type Company, type SaveState, type StudioSettings } from "./_ui";
import { BrandingPane, GeneralPane, OnlinePane } from "./_panes/studio";
import { CatalogPane, InvoicesPane, PaymentPane, QuotesPane, TaxPane } from "./_panes/money";
import { NumberingPane } from "./_panes/numbering";
import { BookingsPane, NotificationsPane, PortalPane, RemindersPane, ShiftsPane } from "./_panes/work";
import { IntegrationsPane, MySignIn, SecurityPane } from "./_panes/account";
import { AppearancePane } from "./_panes/appearance";
import { DataPane } from "./_panes/data";
import { MyProfile } from "@/components/account/my-profile";
import { WhatsAppTemplates } from "@/components/whatsapp/templates-manager";
import { DeliveryRulesPane, FeaturesPane, MusicPane, ReferralsPane, TeamPayPane, WorkTypesPane } from "./_panes/studio-setup";
import { MenuPane } from "./_panes/menu";
import { BillingPane } from "./_panes/billing";
import { announceMenu } from "@/lib/studio-menu";
import { useAuth } from "@/context/auth-context";
import { settingsPanesFor } from "@/lib/access";

/** Logo & look: the logo and the studio's backdrop on one page, each part for whoever may change it. */
function LookPane() {
  const { user } = useAuth();
  const manager = user?.role === "manager";
  const mine = new Set(user?.permissions ?? []);
  return (
    <>
      {(!manager || mine.has("set-branding")) && <BrandingPane />}
      {(!manager || mine.has("set-appearance")) && <div className="mt-2"><AppearancePane /></div>}
    </>
  );
}

const PANE_VIEWS: Record<PaneId, () => React.ReactElement> = {
  general: GeneralPane, branding: LookPane, online: OnlinePane, menu: MenuPane,
  worktypes: WorkTypesPane, shifts: ShiftsPane, bookings: BookingsPane,
  payment: PaymentPane, quotes: QuotesPane, invoices: InvoicesPane, tax: TaxPane, catalog: CatalogPane, numbering: NumberingPane,
  team: TeamPayPane, referrals: ReferralsPane,
  portal: PortalPane, delivery: DeliveryRulesPane, features: FeaturesPane, music: MusicPane, integrations: IntegrationsPane,
  notifications: NotificationsPane, reminders: RemindersPane, whatsapp: () => <WhatsAppTemplates embedded />,
  profile: () => <><MyProfile embedded /><div className="mt-7"><MySignIn /></div></>,
  security: SecurityPane, billing: BillingPane, data: DataPane,
};

// Old links used ?tab=… — keep them working.
const OLD_TABS: Record<string, PaneId> = {
  studio: "general", branding: "branding", social: "online", payment: "payment", quotation: "quotes",
  invoice: "invoices", tax: "tax", catalog: "catalog", booking: "bookings", portal: "portal",
  notifications: "notifications", security: "security", integrations: "integrations",
};

function paneFromUrl(): PaneId | null {
  if (typeof window === "undefined") return null;
  const p = new URLSearchParams(window.location.search);
  const raw = p.get("pane") ?? OLD_TABS[p.get("tab") ?? ""];
  const id = raw ? (PANE_ALIASES[raw] ?? raw) : null;
  return id && paneById(id) ? (id as PaneId) : null;
}

export default function SettingsPage() {
  const [data, setData] = useState<Company | null>(null);
  const [studio, setStudio] = useState<StudioSettings | null>(null);
  const [failed, setFailed] = useState(false);
  const [pane, setPane] = useState<PaneId>("general");
  const [mobileOpen, setMobileOpen] = useState(false); // mobile: showing a pane (not the list)
  // Studio setup: the guide's own page, and the step open in it (null = the list of steps).
  const [guide, setGuide] = useState(false);
  const [stepIdx, setStepIdx] = useState<number | null>(null);
  const [stepBusy, setStepBusy] = useState(false);
  const chosePane = useRef(false);
  const [q, setQ] = useState("");
  const [cursor, setCursor] = useState(0);
  const [state, setState] = useState<SaveState>("idle");
  const searchRef = useRef<HTMLInputElement>(null);
  const sideBox = useStickyFit<HTMLElement>(0, false);
  const mobileSearchRef = useRef<HTMLInputElement>(null);
  const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const params = useSearchParams();
  const { user } = useAuth();
  /** A manager sees only the pages the owner ticked for them (Team → their name → Manager → Settings). */
  const allowed = useMemo(() => settingsPanesFor(user), [user]);
  const groups = useMemo(() => allowed ? GROUPS.map(g => ({ ...g, panes: g.panes.filter(p => allowed.has(p.id)) })).filter(g => g.panes.length) : GROUPS, [allowed]);

  // Phone Back from a pane returns to the list.
  useEffect(() => {
    const onPop = () => {
      const raw = new URLSearchParams(window.location.search).get("pane");
      if (raw === "setup") { setGuide(true); setMobileOpen(true); return; }
      const id = raw ? (PANE_ALIASES[raw] ?? raw) : null;
      if (id && paneById(id)) { setGuide(false); setPane(id as PaneId); setMobileOpen(true); } else setMobileOpen(false);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // Links like /settings?pane=profile open that pane, also when Settings is already open.
  useEffect(() => {
    const raw = params.get("pane");
    const id = raw ? (PANE_ALIASES[raw] ?? raw) : null;
    if (raw === "setup") {
      chosePane.current = true;
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setGuide(true); setMobileOpen(true);
      const n = Number(params.get("step"));
      if (n >= 1 && n <= SETUP.length) setStepIdx(n - 1); // the reminder after sign-in opens its next step
    }
    else if (id && paneById(id)) {
      chosePane.current = true; setGuide(false); setPane(id as PaneId); setMobileOpen(true);
      // ?row=… : show that one setting (e.g. the quote form's "Change in Settings" for the advance %).
      const row = params.get("row");
      if (row && /^[\w-]{1,60}$/.test(row)) setTimeout(() => {
        const el = document.getElementById(`set-${row}`);
        if (!el) return;
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.classList.remove("sp-set-flash"); void el.offsetWidth; el.classList.add("sp-set-flash");
        el.querySelector<HTMLElement>("input:not([type=file]), select, textarea")?.focus({ preventScroll: true });
      }, 400);
    }
  }, [params]);

  useEffect(() => {
    const fromUrl = paneFromUrl();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (fromUrl) { chosePane.current = true; setPane(fromUrl); setMobileOpen(true); }
    apiFetch(`${API}/companies/me`)
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(setData)
      .catch(() => setFailed(true));
    apiFetch(`${API}/companies/settings`)
      .then(r => (r.ok ? r.json() : null))
      .then(d => setStudio(d))
      .catch(() => setStudio(null));
  }, []);

  const savedOk = useCallback(() => {
    setState("saved");
    if (savedTimer.current) clearTimeout(savedTimer.current);
    savedTimer.current = setTimeout(() => setState("idle"), 1800);
  }, []);

  // Studio settings (features, work types, shifts…): send only the changed section.
  const patchStudio = useCallback(async <K extends keyof StudioSettings>(key: K, value: StudioSettings[K]) => {
    let before: StudioSettings | null = null;
    setStudio(s => { before = s; return s ? { ...s, [key]: value } : s; });
    setState("saving");
    try {
      const r = await apiFetch(`${API}/companies/settings`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ [key]: value }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(Array.isArray(d.message) ? d.message[0] : d.message || "Couldn't save");
      setStudio(d as StudioSettings);
      // The sidebar and phone bar follow the studio's features and menu: tell them at once.
      if (key === "features" || key === "menu") announceMenu({ features: (d as StudioSettings).features, menu: (d as StudioSettings).menu ?? null });
      savedOk();
      return true;
    } catch (e) {
      if (before) setStudio(before);
      setState("error");
      notify(e instanceof Error && e.message !== "Failed to fetch" ? e.message : "Couldn't save — check your internet", { error: true });
      return false;
    }
  }, [savedOk]);

  // Save one or more fields. Shows the change at once; puts it back if saving fails.
  const patch = useCallback(async (payload: Record<string, unknown>) => {
    let before: Company | null = null;
    setData(d => { before = d; return d ? { ...d, ...payload } : d; });
    setState("saving");
    if (savedTimer.current) clearTimeout(savedTimer.current);
    try {
      const r = await apiFetch(`${API}/companies/me`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        throw new Error(Array.isArray(d.message) ? d.message[0] : d.message || "Couldn't save");
      }
      setState("saved");
      savedTimer.current = setTimeout(() => setState("idle"), 1800);
      return true;
    } catch (e) {
      if (before) setData(before);
      setState("error");
      notify(e instanceof Error && e.message !== "Failed to fetch" ? e.message : "Couldn't save — check your internet", { error: true });
      return false;
    }
  }, []);

  // Studio setup (owner only): which steps are done, and the pages still to do.
  const owner = user?.role === "owner";
  const done = useMemo(() => setupDone(data, studio), [data, studio]);
  const guideOn = owner && !!studio && !studio.setup?.hidden;
  const allDone = SETUP.every(x => done.has(x.id));
  const todo = useMemo(() => (guideOn && !allDone ? panesToDo(done) : new Set<PaneId>()), [guideOn, allDone, done]);
  const countDone = SETUP.filter(x => done.has(x.id)).length;

  // A new studio on a computer lands on the guide, unless a link asked for a page.
  useEffect(() => {
    if (!guideOn || allDone || chosePane.current) return;
    chosePane.current = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (window.matchMedia("(min-width: 768px)").matches) setGuide(true);
  }, [guideOn, allDone]);

  const openGuide = useCallback((i: number | null = null) => {
    chosePane.current = true;
    setGuide(true); setStepIdx(i); setMobileOpen(true); setQ("");
    const url = `${window.location.pathname}?pane=setup`;
    const phoneList = window.matchMedia("(max-width: 767px)").matches && !new URLSearchParams(window.location.search).get("pane");
    if (phoneList) window.history.pushState({ ...(window.history.state ?? {}), spPane: "setup" }, "", url);
    else window.history.replaceState(window.history.state, "", url);
    window.scrollTo({ top: 0 });
  }, []);

  /** Is there a way for clients to pay now? (Accounts are added inside the step, so ask the server.) */
  const payReady = useCallback(async () => {
    const fresh = await apiFetch(`${API}/companies/me`).then(r => (r.ok ? r.json() : null)).catch(() => null) as Company | null;
    if (!fresh) return true; // no internet: go by the button
    setData(d => (d ? { ...d, payAccounts: fresh.payAccounts } : d));
    return setupDone(fresh, null).has("pay");
  }, []);

  // The open step is in the address, so a reload stays on it.
  useEffect(() => {
    if (!guide || !owner) return;
    const url = `${window.location.pathname}?pane=setup${stepIdx === null ? "" : `&step=${stepIdx + 1}`}`;
    if (url !== window.location.pathname + window.location.search) window.history.replaceState(window.history.state, "", url);
  }, [guide, owner, stepIdx]);

  const finishStep = useCallback(async (i: number, markDone: boolean) => {
    const id = SETUP[i].id as SetupStepId;
    // "Payment accounts" with nothing clients can pay to is not done, whatever was pressed: it stays "Not set".
    const noPay = markDone && id === "pay" && !done.has("pay") && !(await payReady());
    if (noPay) notify("Clients still see no way to pay. Add a payment account any time in Settings.");
    if (markDone && !noPay) {
      const stored = (studio?.setup?.done ?? []) as SetupStepId[];
      if (!stored.includes(id)) {
        setStepBusy(true);
        await patchStudio("setup", { done: [...stored, id], hidden: false });
        setStepBusy(false);
      }
    }
    setStepIdx(i + 1 < SETUP.length ? i + 1 : null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [studio, patchStudio, done, payReady]);

  const hideGuide = useCallback(async () => {
    await patchStudio("setup", { done: (studio?.setup?.done ?? []) as SetupStepId[], hidden: true });
    setGuide(false); setStepIdx(null); setMobileOpen(false);
    window.history.replaceState(window.history.state, "", window.location.pathname);
  }, [studio, patchStudio]);

  const results = useMemo(() => searchSettings(q).filter(r => !allowed || allowed.has(r.pane.id)), [q, allowed]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setCursor(0); }, [q]);

  const openPane = useCallback((id: PaneId, rowId?: string) => {
    chosePane.current = true;
    setGuide(false); setStepIdx(null);
    setPane(id);
    setMobileOpen(true);
    const url = `${window.location.pathname}?pane=${id}`;
    // Phone, from the list: a real step, so Back returns to the list (not out of Settings).
    const phoneList = window.matchMedia("(max-width: 767px)").matches && !new URLSearchParams(window.location.search).get("pane");
    if (phoneList) window.history.pushState({ ...(window.history.state ?? {}), spPane: id }, "", url);
    else window.history.replaceState(window.history.state, "", url);
    if (!rowId) { contentRef.current?.scrollIntoView({ block: "start" }); window.scrollTo({ top: 0 }); return; }
    // Wait for the pane to render, then scroll to the setting and flash it.
    setTimeout(() => {
      const el = document.getElementById(`set-${rowId}`);
      if (!el) return;
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.classList.remove("sp-set-flash");
      void el.offsetWidth;
      el.classList.add("sp-set-flash");
      const field = el.querySelector<HTMLElement>("input:not([type=file]), select, textarea");
      field?.focus({ preventScroll: true });
    }, 120);
  }, []);

  function pick(i: number) {
    const r = results[i];
    if (!r) return;
    openPane(r.pane.id, r.entry.id || undefined);
    setQ("");
  }

  function onSearchKey(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") { e.preventDefault(); setCursor(c => Math.min(c + 1, results.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setCursor(c => Math.max(c - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); pick(cursor); (e.target as HTMLInputElement).blur(); }
    else if (e.key === "Escape") { setQ(""); }
  }

  // "/" or Ctrl/⌘+K jumps to search.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName ?? "");
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        const desktop = window.matchMedia("(min-width: 768px)").matches;
        if (!desktop) setMobileOpen(false);
        setTimeout(() => (desktop ? searchRef : mobileSearchRef).current?.focus(), 0);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (failed) return (
    <div className="max-w-md mx-auto text-center py-20">
      <p className="text-base font-bold text-[#17151F]">Couldn&apos;t load settings</p>
      <p className="text-sm text-[#6B6680] mt-1">Check your internet and try again.</p>
      <button onClick={() => window.location.reload()} className="mt-5 h-11 px-5 rounded-full bg-[#16141D] text-white text-sm font-semibold">Try again</button>
    </div>
  );

  if (!data) return <SettingsSkeleton />;

  // A page this manager may not open falls back to their first one.
  const shownPane: PaneId = !allowed || allowed.has(pane) ? pane : (groups[0]?.panes[0]?.id ?? pane);
  const current = paneById(shownPane)!;
  const View = PANE_VIEWS[shownPane];

  const searchBox = (ref: React.RefObject<HTMLInputElement | null>, id: string, onWhite = true) => (
    <div role="search" className={cn("sp-sx sp-sx-plain h-11", !onWhite && "shadow-[0_8px_24px_rgba(22,18,40,.05)]")}>
      <SearchGlyph />
      <span className="sp-sx-line" aria-hidden="true" />
      <input ref={ref} id={id} type="search" value={q} onChange={e => setQ(e.target.value)} onKeyDown={onSearchKey}
        placeholder="Search settings" aria-label="Search settings" autoComplete="off"
        role="combobox" aria-expanded={!!q} aria-controls={`${id}-results`}
        aria-activedescendant={q && results[cursor] ? `${id}-opt-${cursor}` : undefined} />
      {q ? (
        <button type="button" onClick={() => setQ("")} aria-label="Clear search" className="sp-sx-x">
          <X className="w-3 h-3" strokeWidth={2.8} />
        </button>
      ) : (
        <kbd className="hidden md:inline-flex h-6 px-2 mr-1 items-center rounded-md bg-[#F3F8F6] text-[11px] font-semibold text-[#4A5A56] border border-[#DCE9E4]">/</kbd>
      )}
    </div>
  );

  const resultList = (id: string, big?: boolean) => (
    <div id={`${id}-results`} role="listbox" aria-label="Search results">
      {results.length === 0 ? (
        <div className="px-3 py-8 text-center">
          <p className="text-sm font-semibold text-[#17151F]">No settings match &ldquo;{q}&rdquo;</p>
          <p className="text-xs text-[#6B6680] mt-1">Try another word, like &ldquo;logo&rdquo;, &ldquo;bKash&rdquo; or &ldquo;invoice&rdquo;.</p>
        </div>
      ) : results.map((r, i) => (
        <button key={`${r.pane.id}-${r.entry.id}`} id={`${id}-opt-${i}`} role="option" aria-selected={i === cursor}
          onMouseEnter={() => setCursor(i)} onClick={() => pick(i)}
          className={cn("w-full flex items-center gap-3 rounded-[14px] text-left transition-colors",
            big ? "px-4 py-3" : "px-2.5 py-2", i === cursor ? "bg-[#EEE8FD]" : "hover:bg-[#F5F3FA]")}>
          <Tile icon={r.pane.icon} color={r.pane.color} size={big ? 30 : 24} />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-[#17151F] truncate"><Highlight text={r.entry.label} q={q} /></span>
            <span className="block text-xs text-[#6B6680] truncate">{r.entry.id ? `${r.pane.title} › ${r.entry.section}` : r.pane.sub}</span>
          </span>
          {big && <ChevronRight className="w-4 h-4 text-[#B5B0C4] flex-shrink-0" />}
        </button>
      ))}
    </div>
  );

  return (
    <SettingsCtx.Provider value={{ data, patch, state, studio, patchStudio }}>
      <div className="md:grid md:grid-cols-[272px_minmax(0,1fr)] md:gap-6 md:items-start">

        {/* ── Desktop sidebar ── */}
        <aside ref={sideBox} className="hidden md:flex flex-col sticky top-[68px] max-h-[calc(100vh-5.5rem)] sp-glass bg-white rounded-[22px] shadow-[0_1px_2px_rgba(22,18,40,.05),0_8px_24px_rgba(22,18,40,.05)] overflow-hidden">
          <div className="p-3 pb-2">{searchBox(searchRef, "settings-search")}</div>
          <nav className="flex-1 overflow-y-auto px-2 pb-3" aria-label="Settings sections">
            {!q && owner && studio && (
              <button onClick={() => openGuide(null)} aria-current={guide ? "page" : undefined}
                className={cn("w-full h-11 mt-1 px-2.5 rounded-[12px] flex items-center gap-3 text-sm font-bold transition-colors",
                  guideOn && !allDone ? "bg-[#16141D] text-white hover:bg-[#2A2735]" : guide ? "bg-[#EEE8FD] text-[#5B3FD0]" : "text-[#4A4658] hover:bg-[#F5F3FA]")}>
                <span className={cn("w-[26px] h-[26px] rounded-[8px] flex items-center justify-center flex-shrink-0", guideOn && !allDone ? "bg-[#7D5CEF]" : "bg-[#1F8A5B]")}>
                  {allDone ? <Check className="w-4 h-4 text-white" strokeWidth={3} /> : <Sparkles className="w-[15px] h-[15px] text-white" />}
                </span>
                <span className="flex-1 text-left truncate">Studio setup</span>
                <span className={cn("text-xs font-semibold tabular-nums", guideOn && !allDone ? "text-white/70" : "text-[#8A8599]")}>{allDone ? "Done" : `${countDone} of 8`}</span>
              </button>
            )}
            {q ? resultList("settings-search") : groups.map(g => (
              <div key={g.title} className="mt-3 first:mt-1">
                <p className="px-2.5 mb-1 text-xs font-bold text-[#6B6680]">{g.title}</p>
                {g.panes.map(p => {
                  const active = !guide && p.id === shownPane;
                  return (
                    <button key={p.id} onClick={() => openPane(p.id)} aria-current={active ? "page" : undefined}
                      className={cn("w-full h-10 px-2.5 rounded-[12px] flex items-center gap-3 text-sm transition-colors",
                        active ? "bg-[#EEE8FD] text-[#5B3FD0] font-bold" : "text-[#17151F] font-medium hover:bg-[#F5F3FA]")}>
                      <Tile icon={p.icon} color={p.color} size={26} />
                      <span className="truncate flex-1 text-left">{p.title}</span>
                      {todo.has(p.id) && <NotSet />}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        </aside>

        {/* ── Mobile list ── */}
        <div className={cn("md:hidden", mobileOpen && "hidden")}>
          <h1 className="text-[28px] font-extrabold tracking-[-0.02em] text-[#17151F] px-1 pt-1">Settings</h1>
          <div className="mt-3 mb-5">{searchBox(mobileSearchRef, "settings-search-m", false)}</div>
          {!q && guideOn && !allDone && (
            <button onClick={() => openGuide(null)} className="sp-rise w-full mb-6 text-left rounded-[20px] bg-[#16141D] text-white p-4 relative overflow-hidden active:scale-[.99] transition-transform">
              <span aria-hidden="true" className="absolute -right-16 -top-20 w-56 h-56 rounded-full" style={{ background: "radial-gradient(circle, rgba(233,194,122,.28), rgba(125,92,239,.16) 45%, transparent 70%)" }} />
              <span className="relative flex items-center justify-between"><span className="text-base font-extrabold">Set up your studio</span><span className="text-[13px] font-semibold text-[#E9C27A]">{countDone} of 8</span></span>
              <span className="relative mt-3 grid grid-cols-8 gap-1">{SETUP.map(x => <span key={x.id} className={cn("h-[5px] rounded-full", done.has(x.id) ? "bg-[#E9C27A]" : "bg-white/15")} />)}</span>
              <span className="relative mt-3 flex items-center justify-between text-[13.5px] text-white/75">Next: {SETUP.find(x => !done.has(x.id))?.title}<ChevronRight className="w-4 h-4" /></span>
            </button>
          )}
          {q ? (
            <div className="bg-white rounded-[20px] p-1.5 shadow-[0_1px_2px_rgba(22,18,40,.05),0_8px_24px_rgba(22,18,40,.05)]">{resultList("settings-search-m", true)}</div>
          ) : groups.map(g => (
            <section key={g.title} className="mb-6">
              <h2 className="px-1 mb-2 text-[13px] font-bold text-[#4A4658]">{g.title}</h2>
              <div className="bg-white rounded-[20px] shadow-[0_1px_2px_rgba(22,18,40,.05),0_8px_24px_rgba(22,18,40,.05)] overflow-hidden">
                {g.panes.map((p, i) => (
                  <button key={p.id} onClick={() => openPane(p.id)}
                    className="w-full flex items-center gap-3 pl-4 pr-3 min-h-[56px] text-left active:bg-[#F5F3FA]">
                    <Tile icon={p.icon} color={p.color} size={30} />
                    <span className={cn("flex-1 min-w-0 py-3 flex items-center gap-2", i > 0 && "border-t border-[#EEEBF4]")}>
                      <span className="flex-1 min-w-0">
                        <span className="flex items-center gap-2"><span className="text-[15px] font-semibold text-[#17151F]">{p.title}</span>{todo.has(p.id) && <NotSet />}</span>
                        <span className="block text-xs text-[#6B6680] truncate">{p.sub}</span>
                      </span>
                      <ChevronRight className="w-4 h-4 text-[#B5B0C4] flex-shrink-0" />
                    </span>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>

        {/* ── Pane ── */}
        <div ref={contentRef} className={cn("min-w-0 w-full scroll-mt-24", !mobileOpen && "hidden md:block")}>
          {guide && owner ? (
            <div key={`setup-${stepIdx ?? "home"}`} className="sp-pane-in">
              {stepIdx === null && <button onClick={() => {
                  if (window.history.state?.spPane) { window.history.back(); return; }
                  setMobileOpen(false); window.history.replaceState(window.history.state, "", window.location.pathname);
                }}
                className="md:hidden -ml-2 mb-3 h-10 pl-1 pr-3 rounded-full inline-flex items-center gap-1 text-sm font-semibold text-[#5B3FD0] hover:bg-[#EEE8FD]">
                <ChevronRight className="w-5 h-5 rotate-180" /> Settings
              </button>}
              {stepIdx === null ? (
                <SetupHome done={done} onOpen={i => openGuide(i)} onHide={hideGuide} />
              ) : (
                <>
                  <SetupBar idx={stepIdx} done={done} onExit={() => setStepIdx(null)} />
                  {SETUP[stepIdx].panes.map((pid, n) => {
                    const p = paneById(pid)!;
                    const StepView = PANE_VIEWS[pid];
                    return (
                      <section key={pid} className={cn("sp-rise", n > 0 && "mt-10")} style={{ animationDelay: `${n * 90}ms` }}>
                        <PaneHeader icon={p.icon} color={p.color} title={p.title} sub={p.sub} />
                        <StepView />
                      </section>
                    );
                  })}
                  <SetupFooter idx={stepIdx} busy={stepBusy}
                    onBack={() => { setStepIdx(stepIdx - 1); window.scrollTo({ top: 0, behavior: "smooth" }); }}
                    onSkip={() => finishStep(stepIdx, false)} onNext={() => finishStep(stepIdx, true)} />
                </>
              )}
            </div>
          ) : (
            <div key={pane} className="sp-pane-in">
              <PaneHeader icon={current.icon} color={current.color} title={current.title} sub={current.sub}
                onBack={() => {
                  if (window.history.state?.spPane) { window.history.back(); return; }
                  setMobileOpen(false); window.history.replaceState(window.history.state, "", window.location.pathname);
                }} />
              <View />
            </div>
          )}
        </div>
      </div>
    </SettingsCtx.Provider>
  );
}

function Highlight({ text, q }: { text: string; q: string }) {
  const word = q.trim().split(/\s+/)[0]?.toLowerCase();
  const i = word ? text.toLowerCase().indexOf(word) : -1;
  if (!word || i < 0) return <>{text}</>;
  return <>{text.slice(0, i)}<mark className="bg-transparent text-[#5B3FD0]">{text.slice(i, i + word.length)}</mark>{text.slice(i + word.length)}</>;
}

function SettingsSkeleton() {
  return (
    <div className="md:grid md:grid-cols-[272px_minmax(0,1fr)] md:gap-6" aria-busy="true" aria-label="Loading settings">
      <div className="hidden md:block bg-white rounded-[22px] p-3 space-y-2">
        <div className="sp-skel h-11 rounded-full" />
        {Array.from({ length: 9 }).map((_, i) => <div key={i} className="sp-skel h-9 rounded-[12px]" />)}
      </div>
      <div className="space-y-4">
        <div className="flex items-center gap-4"><div className="sp-skel w-[52px] h-[52px] rounded-[15px]" /><div className="sp-skel h-7 w-48 rounded-full" /></div>
        {Array.from({ length: 2 }).map((_, i) => (
          <div key={i} className="bg-white rounded-[20px] p-4 space-y-4">
            {Array.from({ length: 3 }).map((__, j) => <div key={j} className="sp-skel h-8 rounded-full" />)}
          </div>
        ))}
      </div>
    </div>
  );
}

