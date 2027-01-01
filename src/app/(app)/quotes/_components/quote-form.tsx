"use client";

/**
 * New / edit quote — laid out like the program form so a quote turns into a program cleanly:
 * 1 Client · 2 Program (type + package) · 3 Days (Holud, Wedding… each with date & venue)
 * · 4 Price (package line, extras from Packages → Extras, own lines) · 5 Terms.
 */
import { Hint } from "@/components/ui/hint";
import { TypePicker } from "@/components/ui/type-picker";
import { SidePicker, cleanSide, typeHasSides, type Side } from "@/lib/coverage-side";
import { useEffect, useMemo, useRef, useState } from "react";
import { Calendar, Check, FileText, Home, Loader2, MapPin, Minus, Package as PackageIcon, Pencil, Plus, ScrollText, Settings2, Sparkles, Trash2, X } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { askFor, isRec, type Read } from "@/lib/use-section";
import { NotLoaded } from "@/components/ui/section-state";
import { cn } from "@/lib/utils";
import { CURRENCY_OPTIONS, currencySymbol, fmtDate, formatCurrency, getStudioCurrency, localDateStr } from "@/lib/format";
import { askConfirm, notify } from "@/components/feedback";
import { loadDraft, useFormDraft } from "@/lib/form-draft";
import { Tile } from "@/components/ui/apple";
import { Field, inputCls } from "@/components/ui/form-kit";
import { blankClientForm, type ClientFormData } from "@/components/client-form-fields";
import { jumpToField } from "@/lib/jump-to-field";
import { countsDays, extraLook, unitLabel, type Extra } from "@/lib/extras";
import { Card, ClientPicker, Section, dayName, saveNewClient } from "../../programs/_components/program-drawer";
import { planTeamLines, summaryLines, twoPlaceDays, type Pkg } from "../../packages/_components/summary";
import { PackageSpec } from "@/components/quotes/package-spec";
import { MoneyInput } from "@/components/quotes/money-input";
import { TermsEditor, tidyTerms } from "@/components/quotes/terms-editor";
import { ExtrasPicker } from "@/components/quotes/extras-picker";
import { AdvanceMismatch } from "@/components/advance-mismatch";
import { packageGroups } from "@/lib/package-groups";
import { ADVANCE_CHOICES, LATER_NOTE, advanceWords, cleanMode, laterTerms, type AdvanceMode } from "@/lib/quote-advance";

export type QClient = { id: string; firstName: string; lastName?: string | null; phone?: string | null };
export type QDay = { id: string; programType?: string; eventType: string; date: string; location: string };
export type QLine = {
  id: string; name: string; description?: string; qty: number; unitPrice: number; total: number;
  isPackageBase?: boolean; kind?: "package" | "extra" | "custom"; catalogId?: string; unit?: string; days?: string[];
};
export type QuoteForForm = {
  id: string; quoteNumber: string; version: number; status: string; currency: string;
  eventType?: string | null; eventDate?: string | null; venue?: string | null; eventDays?: QDay[] | null;
  /** Whose side the studio covers: bride | groom | both. */
  coverageSide?: string | null;
  programId?: string | null; items: QLine[];
  discountType?: string | null; discountValue?: number | string; taxPercent?: number | string; advanceRequired: number | string;
  validUntil?: string | null; notes?: string | null; termsAndConditions?: string | null;
  advanceMode?: string | null; advanceNote?: string | null;
  client: QClient;
};
export type QuotePrefill = { client: QClient; eventType?: string; eventDates?: string[]; venue?: string;
  /** From a website lead: each day as asked (name + date), and the package they chose. */
  days?: { name: string; date: string }[]; packageName?: string };
type WorkType = { id: string; name: string; active?: boolean; events?: { id: string; name: string }[]; sides?: boolean };

// What the form is filled from. An error's body is none of these.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const readStudio: Read<any> = v => (isRec(v) && typeof v.name === "string" ? v : null);
type Setup = { workTypes?: WorkType[]; quotes?: { advanceMode?: string; advanceNote?: string | null } | null };
const readSetup: Read<Setup> = v => (isRec(v) && (v.workTypes == null || Array.isArray(v.workTypes)) ? v as Setup : null);
const readAll = <T,>(v: unknown): T[] | null => { const l = isRec(v) ? v.data : v; return Array.isArray(l) ? l as T[] : null; };
/** The parts of the studio's setup the form needs, and how each is called when it does not come. */
const PARTS = { usual: "your usual VAT, terms and valid-until days", types: "program types and your usual advance wording", packages: "packages", extras: "extras" };
type Part = keyof typeof PARTS;

const uid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2));
const r2 = (n: number) => Math.round(n * 100) / 100;
const num = (v: string | number | null | undefined) => { const n = Number(v); return isFinite(n) ? n : 0; };
const fullName = (c: { firstName: string; lastName?: string | null }) => `${c.firstName} ${c.lastName ?? ""}`.trim();
const DEFAULT_TERMS = "1. 50% advance payment required to confirm booking.\n2. Full payment due on event day.\n3. Edited photos delivered within 30 working days.\n4. This quote is valid until the date mentioned above.";
const lineOf = (l: QLine): QLine => ({ ...l, total: r2(l.qty * l.unitPrice) });

export function QuoteForm({ quote, prefill, onClose, onSaved, resume }: {
  quote: QuoteForForm | null; prefill?: QuotePrefill | null; onClose: () => void; onSaved: (q: { id: string }) => void;
  /** Open straight on the kept unfinished quote (the "Continue" on the Quotes page). */
  resume?: boolean;
}) {
  const isEdit = !!quote;
  // ── who ──
  const [client, setClient] = useState<QClient | null>(quote?.client ?? prefill?.client ?? null);
  const [clientMode, setClientMode] = useState<"search" | "new">("search");
  const [newClient, setNewClient] = useState<ClientFormData>(blankClientForm);
  // ── studio setup ──
  const [workTypes, setWorkTypes] = useState<WorkType[]>([]);
  const [pkgs, setPkgs] = useState<Pkg[]>([]);
  const [extras, setExtras] = useState<Extra[]>([]);
  // ── program ──
  const initialDays = (): QDay[] => {
    if (quote?.eventDays?.length) return quote.eventDays.map(d => ({ ...d, location: d.location ?? "" }));
    if (quote?.eventDate) return [{ id: uid(), eventType: quote.eventType ?? "", date: String(quote.eventDate).slice(0, 10), location: quote.venue ?? "" }];
    if (prefill?.days?.length) return prefill.days.slice(0, 15).map(d => ({ id: uid(), eventType: d.name ?? "", date: (d.date ?? "").slice(0, 10), location: prefill.venue ?? "" }));
    if (prefill?.eventDates?.length) return prefill.eventDates.slice(0, 15).map(d => ({ id: uid(), eventType: "", date: d.slice(0, 10), location: prefill.venue ?? "" }));
    return [];
  };
  const [days, setDays] = useState<QDay[]>(initialDays);
  const [initialType] = useState(quote?.eventDays?.find(d => d.programType)?.programType ?? "");
  const [programType, setProgramType] = useState(initialType);
  /** The type came from the package picked (not chosen by hand): another package may change it. */
  const typeFromPackage = useRef(false);
  const [side, setSide] = useState<Side | null>(cleanSide(quote?.coverageSide));
  const [typeText] = useState(quote?.eventType ?? prefill?.eventType ?? ""); // matched to a type once types load
  const [packageId, setPackageId] = useState(quote?.programId ?? "");
  // ── price ──
  const [lines, setLines] = useState<QLine[]>(() => (quote?.items ?? []).map(l => lineOf({ ...l, qty: num(l.qty) || 1, unitPrice: num(l.unitPrice), kind: l.kind ?? (l.isPackageBase ? "package" : "custom") })));
  const [currency, setCurrency] = useState(quote?.currency ?? getStudioCurrency());
  const [discountType, setDiscountType] = useState<"" | "percent" | "fixed">((quote?.discountType as "percent" | "fixed") || (isEdit ? "" : "percent"));
  const [priceDraft, setPriceDraft] = useState<Record<string, string>>({});
  const [discountValue, setDiscountValue] = useState(String(num(quote?.discountValue) || ""));
  const [taxPercent, setTaxPercent] = useState(String(num(quote?.taxPercent) || ""));
  const [advance, setAdvance] = useState(isEdit ? String(num(quote!.advanceRequired)) : "");
  const [advanceTouched, setAdvanceTouched] = useState(isEdit);
  const [advancePct, setAdvancePct] = useState(50);
  /** How the client sees the advance (lib/quote-advance.ts); a new quote takes the studio's choice. */
  const [advanceMode, setAdvanceMode] = useState<AdvanceMode>(cleanMode(quote?.advanceMode));
  const [advanceNote, setAdvanceNote] = useState(quote?.advanceNote ?? "");
  /** Each way of showing the advance keeps its own line, so "Can pay later" never shows the "My own words" line. */
  const noteByMode = useRef<Partial<Record<AdvanceMode, string>>>({});
  const putNote = (mode: AdvanceMode, note: string) => {
    noteByMode.current = { [mode === "later" ? "later" : "custom"]: note };
    setAdvanceNote(mode === "required" ? "" : note);
  };
  const [showExtras, setShowExtras] = useState(false);
  /** Lines whose wording is open for editing (a package shows its laid-out details until then). */
  const [editingText, setEditingText] = useState<Set<string>>(new Set());
  const [studioTerms, setStudioTerms] = useState("");
  // ── terms ──
  const [validUntil, setValidUntil] = useState(quote?.validUntil ? String(quote.validUntil).slice(0, 10) : "");
  const [notes, setNotes] = useState(quote?.notes ?? "");
  const [terms, setTerms] = useState(quote?.termsAndConditions ?? DEFAULT_TERMS);
  /** "Can pay later" changed the terms' advance line (Faisal 10-DEC-2026): what it was, so it can be undone. */
  const [termsSwap, setTermsSwap] = useState<{ before: string; after: string; lines: string[] } | null>(null);
  /** Terms the studio chose to keep as they were (Undo): not changed again by itself, only when "Can pay later" is picked again. */
  const keptTerms = useRef<Set<string>>(new Set());
  /** A new quote: the studio's advance choice and terms come from two requests; whichever lands last fixes the terms. */
  /** What the person changed themselves: the studio's defaults, however late they come, leave it alone. */
  const mine = useRef(new Set<"mode" | "terms" | "validUntil" | "tax" | "currency">());
  const startUp = useRef<{ mode?: AdvanceMode; terms?: string }>({});
  const startWith = (part: { mode?: AdvanceMode; terms?: string }) => {
    startUp.current = { ...startUp.current, ...part };
    const { mode, terms: t } = startUp.current;
    if (mode === "later" && t != null && !fromDraft.current && !mine.current.has("terms")) swapTerms(t);
  };
  const swapTerms = (from: string) => {
    if (keptTerms.current.has(from)) return;
    const { text, changed } = laterTerms(from);
    if (!changed.length) return;
    setTerms(text);
    setTermsSwap({ before: from, after: text, lines: changed });
  };
  const pickMode = (mode: AdvanceMode) => {
    // The studio's own terms can still be on their way: they then follow this choice.
    mine.current.add("mode"); startUp.current.mode = mode;
    if (advanceMode !== "required") noteByMode.current[advanceMode] = advanceNote;
    setAdvanceMode(mode);
    setAdvanceNote(mode === "required" ? "" : noteByMode.current[mode] ?? "");
    // Picked by hand: fix the terms again even if an earlier Undo kept them (only the automatic start respects Undo).
    if (mode === "later") { keptTerms.current.delete(terms); swapTerms(terms); }
    else if (termsSwap) { if (terms === termsSwap.after) setTerms(termsSwap.before); setTermsSwap(null); }
  };
  const typeTerms = (v: string) => { mine.current.add("terms"); setTerms(v); };
  const undoSwap = () => {
    if (!termsSwap) return;
    keptTerms.current.add(termsSwap.before);
    startUp.current.mode = undefined; // also for terms still on their way
    if (terms === termsSwap.after) setTerms(termsSwap.before);
    setTermsSwap(null);
  };
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [flashId, setFlashId] = useState<string | null>(null);
  /** A kept draft was put back: the studio's defaults (terms, validity, tax) must not overwrite it. */
  const fromDraft = useRef(false);

  // ── Unfinished quote: kept on the server while a new one is typed ──
  const snapshot = useMemo(
    () => JSON.stringify({ client, clientMode, newClient, days, programType, side, packageId, lines, currency, discountType, discountValue, taxPercent, advance, advanceTouched, advanceMode, advanceNote, validUntil, notes, terms }),
    [client, clientMode, newClient, days, programType, side, packageId, lines, currency, discountType, discountValue, taxPercent, advance, advanceTouched, advanceMode, advanceNote, validUntil, notes, terms],
  );
  /** Opened from a client or a lead (prefill): keep the person's other unfinished quote — this one is not saved as the draft while one is kept. */
  const [oldDraftKept, setOldDraftKept] = useState<boolean | null>(prefill && !isEdit ? null : false);
  useEffect(() => {
    if (oldDraftKept !== null) return;
    let alive = true;
    loadDraft("quote").then(d => { if (alive) setOldDraftKept(!!d); }).catch(() => { if (alive) setOldDraftKept(true); });
    return () => { alive = false; };
  }, [oldDraftKept]);
  const draft = useFormDraft("quote", snapshot, { enabled: !isEdit && oldDraftKept === false, what: "quote" });
  const close = () => draft.requestClose(onClose, saving);
  useEffect(() => {
    if (isEdit || prefill) return;
    let alive = true;
    loadDraft<Record<string, unknown>>("quote").then(async d => {
      if (!alive || !d) return;
      const o = d.data as Partial<{ client: QClient | null; clientMode: "search" | "new"; newClient: ClientFormData; days: QDay[]; programType: string; side: Side | null; packageId: string; lines: QLine[]; currency: string; discountType: "" | "percent" | "fixed"; discountValue: string; taxPercent: string; advance: string; advanceTouched: boolean; advanceMode: AdvanceMode; advanceNote: string; validUntil: string; notes: string; terms: string }>;
      const name = (o.client ? fullName(o.client) : o.newClient?.firstName) || "No name yet";
      if (!resume && !(await askConfirm({ title: "Continue your unfinished quote?", message: `${name}${d.when ? ` — saved ${d.when}` : ""}.\nStarting a new one replaces it once you begin typing.`, confirmLabel: "Continue", cancelLabel: "Start new" }))) return;
      if (!alive) return;
      fromDraft.current = true;
      setClient(o.client ?? null); setClientMode(o.clientMode === "new" ? "new" : "search"); setNewClient({ ...blankClientForm, ...(o.newClient ?? {}) });
      if (Array.isArray(o.days)) setDays(o.days);
      setProgramType(o.programType ?? ""); setSide(cleanSide(o.side)); setPackageId(o.packageId ?? "");
      if (Array.isArray(o.lines)) setLines(o.lines.map(lineOf));
      if (o.currency) setCurrency(o.currency);
      setDiscountType(o.discountType ?? "percent"); setDiscountValue(o.discountValue ?? ""); setTaxPercent(o.taxPercent ?? "");
      setAdvance(o.advance ?? ""); setAdvanceTouched(!!o.advanceTouched);
      if (o.advanceMode) { setAdvanceMode(cleanMode(o.advanceMode)); putNote(cleanMode(o.advanceMode), o.advanceNote ?? ""); }
      setValidUntil(o.validUntil ?? ""); setNotes(o.notes ?? ""); if (o.terms) setTerms(o.terms);
      setTermsSwap(null);
      draft.reset();
    }).catch(() => {});
    return () => { alive = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── The studio's setup. Each part that does not come is named, and only those are asked for again. ──
  const [lost, setLost] = useState<Part[]>([]);
  const [round, setRound] = useState<{ n: number; parts: Part[] }>({ n: 0, parts: ["types", "packages", "extras", "usual"] });
  useEffect(() => {
    let live = true;
    const stop = new AbortController();
    const ask = <T,>(part: Part, path: string, read: Read<T>, use: (d: T) => void) => {
      if (!round.parts.includes(part)) return;
      void askFor(`${API}${path}`, read, stop).then(({ data }) => {
        if (!live) return;
        if (data === null) { if (part !== "usual" || !isEdit) setLost(l => (l.includes(part) ? l : [...l, part])); return; }
        draft.settle(); // what comes now is filled in by the app, not by the person
        use(data);
      });
    };
    ask("types", "/companies/settings", readSetup, d => {
      const types = (d.workTypes ?? []).filter(w => w.active !== false);
      if (!isEdit && !fromDraft.current && d.quotes) {
        const mode = cleanMode(d.quotes.advanceMode), note = d.quotes.advanceNote ?? "";
        // Chosen by hand already: the studio's line waits beside it, for when its way of showing is picked.
        if (mine.current.has("mode")) { if (mode !== "required") noteByMode.current = { [mode]: note, ...noteByMode.current }; }
        else { setAdvanceMode(mode); putNote(mode, note); startWith({ mode }); }
      }
      setWorkTypes(types);
      // An old quote / a lead knows the type by name ("Muslim wedding", "Wedding"); unnamed days take its parts in order.
      const known = types.find(w => w.id === initialType) ?? types.find(w => w.name.toLowerCase() === typeText.trim().toLowerCase());
      if (!known) return;
      setProgramType(cur => cur || known.id);
      const ps = (known.events ?? []).map(e => e.name).filter(Boolean);
      setDays(ds => ds.some(d => !d.eventType.trim()) ? ds.map((d, i) => d.eventType.trim() ? d : { ...d, eventType: ps[i] ?? "" }) : ds);
    });
    ask("packages", "/packages", v => readAll<Pkg>(v), setPkgs);
    ask("extras", "/service-catalog", v => readAll<Extra>(v), setExtras);
    ask("usual", "/companies/me", readStudio, d => {
      if (d.defaultTerms) setStudioTerms(d.defaultTerms);
      // The usual %, not an amount: an advance typed by hand (or kept in a draft) stays as it is.
      if (d.defaultAdvancePercent != null) setAdvancePct(Number(d.defaultAdvancePercent));
      if (isEdit || fromDraft.current) return;
      if (!mine.current.has("terms")) {
        setTerms(d.defaultTerms || DEFAULT_TERMS); setTermsSwap(null);
        startWith({ terms: d.defaultTerms || DEFAULT_TERMS });
      }
      if (d.defaultValidityDays && !mine.current.has("validUntil")) { const dt = new Date(); dt.setDate(dt.getDate() + Number(d.defaultValidityDays)); setValidUntil(localDateStr(dt)); }
      // The studio's one tax setting (Settings → Tax).
      const vat = d.invoiceDesign?.vat;
      if (vat?.on && Number(vat.percent) > 0 && !mine.current.has("tax")) setTaxPercent(String(vat.percent));
    });
    return () => { live = false; stop.abort(); };
  }, [round, isEdit, typeText, initialType]); // eslint-disable-line react-hooks/exhaustive-deps -- startWith and settle only touch refs and setters

  // Back from Settings (opened in another tab): pick up a changed usual advance %.
  useEffect(() => {
    const onFocus = () => apiFetch(`${API}/companies/me`).then(r => (r.ok ? r.json() : null)).then(d => {
      if (d?.defaultAdvancePercent != null) setAdvancePct(Number(d.defaultAdvancePercent));
      if (d?.defaultTerms) setStudioTerms(d.defaultTerms);
    }).catch(() => {});
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);

  // ── type, package, days ──
  const type = workTypes.find(w => w.id === programType);
  function partsOf(id: string) {
    const w = workTypes.find(x => x.id === id);
    if (!w) return [] as string[];
    return (w.events ?? []).map(e => e.name).filter(Boolean);
  }
  const parts = programType ? partsOf(programType) : [];
  const missingParts = parts.filter(n => !days.some(d => d.eventType.trim().toLowerCase() === n.toLowerCase()));
  const untouched = (ds: QDay[]) => ds.every(d => !d.date && !d.location.trim());
  const makeDay = (eventType: string, location = ""): QDay => ({ id: uid(), eventType, date: "", location });
  const flash = (id: string) => {
    setFlashId(id);
    setTimeout(() => document.getElementById(`qd-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 60);
    setTimeout(() => setFlashId(f => (f === id ? null : f)), 1600);
  };

  /** Pick a type: while no day has a date or venue yet, its parts become the days. */
  function pickType(id: string) {
    const next = programType === id ? "" : id;
    typeFromPackage.current = false;
    setProgramType(next);
    // A type that does not ask "Whose side?" keeps none.
    if (!typeHasSides(workTypes.find(x => x.id === next))) setSide(null);
    if (!next) return;
    const ps = partsOf(next);
    setDays(ds => (untouched(ds) && ps.length ? ps.map(n => makeDay(n)) : ds));
  }
  const offered = pkgs.filter(p => p.isActive !== false || p.id === packageId);
  const pkgOption = (p: (typeof pkgs)[number]) => <option key={p.id} value={p.id}>{p.name}{num(p.basePrice) ? ` — ${formatCurrency(num(p.basePrice), p.currency)}` : ""}</option>;
  /** Pick a package: its line goes on top, its type and days fill in (days only while untouched; else missing ones are added). */
  function choosePackage(id: string, byItself = false) {
    setPackageId(id);
    const p = pkgs.find(x => x.id === id);
    if (!p) { setLines(ls => ls.filter(l => l.kind !== "package")); return; }
    const w = p.category ? workTypes.find(x => x.name.toLowerCase() === p.category!.trim().toLowerCase()) : undefined;
    // The package's type, unless the studio picked a type itself.
    if (w && (!programType || (typeFromPackage.current && w.id !== programType))) {
      typeFromPackage.current = true;
      setProgramType(w.id);
      if (!typeHasSides(w)) setSide(null);
    }
    const names = (p.eventTypesIncluded ?? []).map(dayName).filter(Boolean);
    const fromType = !names.length && w ? partsOf(w.id) : [];
    const want = names.length ? names : fromType;
    if (want.length) setDays(ds => {
      if (untouched(ds)) return want.map(n => makeDay(n, ds[0]?.location ?? ""));
      // Days the studio already has keep their dates: unnamed ones take the package's missing day names in order,
      // and only the names still missing are added (a lead's 5 Mar / 6 Mar become Holud / Wedding, not two extra days).
      const have = new Set(ds.map(d => d.eventType.trim().toLowerCase()));
      const missing = want.filter(n => !have.has(n.toLowerCase()));
      let k = 0;
      const named = ds.map(d => (!d.eventType.trim() && k < missing.length ? { ...d, eventType: missing[k++] } : d));
      return [...named, ...missing.slice(k).map(n => makeDay(n, ds[ds.length - 1]?.location ?? ""))];
    });
    // A team that differs by day or by home is told day by day; one team for every day stays one list.
    const byDay = planTeamLines(p.dayPlan);
    const what = byDay.length ? [...byDay, ...summaryLines({ ...p, staffing: [] })] : summaryLines(p);
    // One point per line: the days, then what the client gets.
    const desc = [names.length ? names.join(" + ") : "", ...(what.length ? what : [p.deliverablesDescription ?? ""])].filter(Boolean).join("\n");
    const line: QLine = lineOf({ id: uid(), name: `${p.name} package`, description: desc.slice(0, 1000), qty: 1, unitPrice: num(p.basePrice), total: 0, isPackageBase: true, kind: "package" });
    setLines(ls => [line, ...ls.filter(l => l.kind !== "package")]);
    if (p.currency && !(byItself && mine.current.has("currency"))) setCurrency(p.currency);
  }
  /** A website lead chose a package: pick it once the packages and types have loaded (the studio can change it). */
  const leadPackage = useRef(isEdit ? "" : (prefill?.packageName ?? "").trim().toLowerCase());
  useEffect(() => {
    if (!leadPackage.current || !pkgs.length || !workTypes.length || packageId) return;
    const p = pkgs.find(x => x.name.trim().toLowerCase() === leadPackage.current && x.isActive !== false);
    leadPackage.current = "";
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one time, when the lead's package is known
    if (p) choosePackage(p.id, true);
  }, [pkgs, workTypes, packageId]); // eslint-disable-line react-hooks/exhaustive-deps -- choosePackage reads the latest state
  /** Days the chosen package covers at two homes at once (shown under the day). */
  const twoHome = twoPlaceDays(pkgs.find(x => x.id === packageId)?.dayPlan);
  const setDay = (id: string, patch: Partial<QDay>) => setDays(ds => ds.map(d => (d.id === id ? { ...d, ...patch } : d)));
  function addDay(name = "") {
    const d = makeDay(name, days[days.length - 1]?.location ?? "");
    const order = parts.map(x => x.toLowerCase());
    setDays(ds => {
      if (!name) return [...ds, d];
      const at = ds.findIndex(x => order.indexOf(x.eventType.trim().toLowerCase()) > order.indexOf(name.toLowerCase()));
      return at < 0 ? [...ds, d] : [...ds.slice(0, at), d, ...ds.slice(at)];
    });
    flash(d.id);
  }
  function removeDay(id: string) {
    setDays(ds => ds.filter(d => d.id !== id));
    // Extras counted per day lose that day.
    setLines(ls => ls.map(l => (l.days?.includes(id) ? lineOf({ ...l, days: l.days.filter(x => x !== id), qty: Math.max(1, l.days.length - 1) }) : l)));
  }

  // ── lines ──
  const offeredExtras = extras.filter(x => x.isActive !== false);
  const pickedExtras = new Set(lines.map(l => l.catalogId).filter((x): x is string => !!x));
  /** `quiet`: added from the extras sheet — no scrolling behind it. */
  function addExtra(x: Extra, quiet = false) {
    const have = lines.find(l => l.catalogId === x.id);
    if (have) { if (!quiet) jumpToField(`line-${have.id}`, { focus: false, tone: "info" }); return; }
    const perDay = countsDays(x.unit);
    const dayIds = perDay ? days.map(d => d.id) : [];
    const line = lineOf({ id: uid(), name: x.name, description: x.description ?? "", qty: perDay ? Math.max(1, dayIds.length) : 1, unitPrice: num(x.defaultPrice), total: 0, kind: "extra", catalogId: x.id, unit: x.unit, ...(dayIds.length ? { days: dayIds } : {}) });
    setLines(ls => [...ls, line]);
    if (!quiet) jumpToField(`line-${line.id}`, { focus: false, tone: "info" });
  }
  function addCustom() {
    const line: QLine = { id: uid(), name: "", qty: 1, unitPrice: 0, total: 0, kind: "custom" };
    setLines(ls => [...ls, line]);
    jumpToField(`line-${line.id}`, { tone: "info" });
  }
  const setLine = (id: string, patch: Partial<QLine>) => setLines(ls => ls.map(l => (l.id === id ? lineOf({ ...l, ...patch }) : l)));
  function toggleLineDay(l: QLine, dayId: string) {
    const on = l.days?.includes(dayId);
    const next = on ? (l.days ?? []).filter(x => x !== dayId) : [...(l.days ?? []), dayId];
    setLine(l.id, { days: next, qty: Math.max(1, next.length) });
  }
  const removeLine = (l: QLine) => { setLines(ls => ls.filter(x => x.id !== l.id)); if (l.kind === "package") setPackageId(""); };

  // ── money ──
  const subtotal = r2(lines.reduce((s, l) => s + l.total, 0));
  const dv = num(discountValue), tp = num(taxPercent);
  const discAmt = r2(discountType === "percent" ? subtotal * (dv / 100) : discountType === "fixed" ? dv : 0);
  const discTooBig = discAmt > subtotal;
  const taxAmt = r2(Math.max(0, subtotal - discAmt) * (tp / 100));
  const grand = r2(Math.max(0, subtotal - discAmt) + taxAmt);
  const advanceAmt = advanceTouched ? num(advance) : Math.round((grand * advancePct) / 100);
  const money = (n: number) => formatCurrency(n, currency);
  const sym = currencySymbol(currency).trim();
  const clientName = client ? fullName(client) : newClient.firstName.trim() ? fullName({ firstName: newClient.firstName, lastName: newClient.lastName }) : "";
  const datedDays = useMemo(() => days.filter(d => d.date).sort((a, b) => a.date.localeCompare(b.date)), [days]);

  const step1 = !!client || (clientMode === "new" && !!newClient.firstName.trim() && !!newClient.phone.trim());
  const step2 = !!programType || !!packageId;
  const step3 = days.length > 0;
  const step4 = lines.some(l => l.name.trim());

  async function save() {
    setError("");
    const stop = (msg: string, field?: string) => { setError(msg); jumpToField(field); };
    if (!step1) return stop("Pick a client, or add a new one with name and phone.", clientMode === "new" ? undefined : "client");
    const named = lines.filter(l => l.name.trim());
    if (!named.length) return stop("Add the package, an extra or a line.", "lines");
    const noName = lines.find(l => !l.name.trim() && (l.unitPrice > 0));
    if (noName) return stop("A line has a price but no name.", `line-${noName.id}`);
    if (discAmt > subtotal) return stop("The discount is more than the total.", "discount");
    if (advanceAmt > grand) return stop("The advance can't be more than the total.", "advance");
    setSaving(true);
    try {
      let clientId = client?.id;
      if (!clientId) {
        const made = await saveNewClient(newClient);
        if ("error" in made) { stop(made.error); return; }
        clientId = made.id;
      }
      const body = {
        clientId, eventType: type?.name ?? (typeText || undefined), programId: packageId || undefined,
        coverageSide: side ?? "",
        eventDays: days.map(d => ({ id: d.id, ...(programType ? { programType } : {}), eventType: d.eventType.trim(), date: d.date, location: d.location.trim() })),
        items: named.map(l => ({ ...l, name: l.name.trim(), description: l.description?.trim() || undefined })),
        subtotal, discountType: discountType || undefined, discountValue: discountType ? dv : 0, taxPercent: tp,
        grandTotal: grand, advanceRequired: advanceAmt, currency,
        validUntil: validUntil || undefined, notes: notes.trim() || undefined, termsAndConditions: tidyTerms(terms) || (isEdit ? "" : undefined),
        advanceMode, advanceNote: advanceMode === "required" ? null : advanceNote.trim() || null,
      };
      const r = await apiFetch(isEdit ? `${API}/quotes/${quote!.id}` : `${API}/quotes`, { method: isEdit ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { stop((Array.isArray(d.message) ? d.message[0] : d.message) || "Couldn't save the quote."); return; }
      if (!isEdit && oldDraftKept === false) await draft.drop(); // it is a real quote now (a kept draft of another quote stays)
      notify(isEdit ? "Quote saved" : "Quote created");
      onSaved(d);
    } catch { setError("Something went wrong. Please try again."); }
    finally { setSaving(false); }
  }

  const smallIn = "h-10 px-3 rounded-[12px] bg-[#F5F3FA] text-[14px] text-[#17151F] placeholder:text-[#A29DB3] outline-none border border-transparent focus:bg-white focus:border-[#7D5CEF]";
  const summary = (
    <Card className="p-5">
      <p className="text-[13px] font-bold text-[#6B6680]">Summary</p>
      <p className="mt-1 text-[17px] font-extrabold text-[#17151F] leading-tight truncate">{clientName || "New quote"}</p>
      <p className="text-xs text-[#6B6680] truncate">{[type?.name ?? typeText, pkgs.find(p => p.id === packageId)?.name].filter(Boolean).join(" · ") || "—"}</p>
      {days.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {days.map(d => <span key={d.id} className="h-6 px-2.5 rounded-full bg-[#F5F3FA] text-[12px] font-semibold text-[#4A4658] inline-flex items-center">{d.eventType || "Day"}{d.date ? ` · ${fmtDate(d.date)}` : ""}</span>)}
        </div>
      )}
      <div className="mt-4 space-y-1.5 text-sm">
        <SumRow l="Subtotal" v={money(subtotal)} />
        {discAmt > 0 && <SumRow l="Discount" v={`− ${money(discAmt)}`} tone="green" />}
        {taxAmt > 0 && <SumRow l={`Tax (${tp}%)`} v={`+ ${money(taxAmt)}`} />}
        <SumRow l="Total" v={money(grand)} strong />
        {advanceAmt > 0 && <SumRow l={advanceMode === "required" ? "Advance to book" : advanceMode === "later" ? "Advance (can pay later)" : "Advance"} v={money(advanceAmt)} tone="amber" />}
      </div>
    </Card>
  );

  return (
    <>
      <div className="sp-backdrop z-40" onClick={close} />
      <div role="dialog" aria-modal="true" aria-label={isEdit ? "Edit quote" : "New quote"} className="sp-drawer z-50 sm:max-w-[1100px] flex flex-col bg-[#F5F3FA]" {...draft.guard}>
        <div className="flex items-center gap-3 px-5 pt-5 pb-3">
          <Tile icon={FileText} color="deep" size={40} />
          <div className="flex-1 min-w-0">
            <h2 className="text-[20px] font-extrabold tracking-[-0.02em] text-[#17151F] leading-tight">{isEdit ? "Edit quote" : "New quote"}</h2>
            <p className="text-[13px] text-[#6B6680] leading-snug sm:truncate">{isEdit ? `${quote!.quoteNumber} · version ${quote!.version}` : "Pick the package and extras — the days and price fill in."}</p>
          </div>
          <button type="button" onClick={close} aria-label="Close" className="w-9 h-9 flex items-center justify-center rounded-full bg-white hover:bg-[#EEEBF4] text-[#6B6680]"><X className="w-4 h-4" /></button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 sm:px-5 pb-6">
          <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-6">
            <div className="min-w-0">
              {error && <div role="alert" className="mb-4 px-4 py-3 rounded-[14px] bg-[#FDECEF] text-[#8A2340] text-sm font-medium">{error}</div>}

              {lost.length > 0 && (
                <div className="mb-4 bg-white rounded-[20px]"><NotLoaded what={`Did not load: ${lost.map(p => PARTS[p]).join("; ")}. ${lost.includes("usual") ? "Check them here before you save." : ""}`} className="py-5"
                  onRetry={() => { const again = lost; setLost([]); setRound(r => ({ n: r.n + 1, parts: again })); }} /></div>
              )}

              <Section n={1} title="Client" done={step1} name="client">
                <ClientPicker client={client as never} onPick={c => setClient(c as QClient | null)} mode={clientMode} setMode={setClientMode} newClient={newClient} setNewClient={setNewClient} />
              </Section>

              <Section n={2} title="Program" sub="The type brings its usual days; a package brings its price and days" done={step2}>
                <Card>
                  <div className="p-4">
                    <p className="text-[13px] font-semibold text-[#4A4658] mb-2">Type</p>
                    <TypePicker types={workTypes} value={programType} onChange={pickType} emptyText={typeText || undefined} />
                  </div>
                  {(typeHasSides(type) || side) && (
                    <div className="p-4 border-t border-[#EEEBF4]">
                      <p className="text-[13px] font-semibold text-[#4A4658] mb-2"><Hint text="Which family hired you. Choose Both when you cover the bride's home and the groom's home; a day at two places then gets a team at each." example="Holud at both homes on the same evening.">Whose side?</Hint></p>
                      <SidePicker value={side} onChange={setSide} segment />
                    </div>
                  )}
                  <div className="border-t border-[#EEEBF4]">
                    <Field label="Package" hint={offered.length ? "Its price goes on top of the price list; its days are added below." : "Make packages in Packages — then pick one here."}>{id => (
                      <select id={id} value={packageId} onChange={e => choosePackage(e.target.value)} className={cn(inputCls, "cursor-pointer")}>
                        <option value="">No package</option>
                        {packageGroups(offered, type?.name, workTypes.map(w => w.name)).map(g => <optgroup key={g.label} label={g.label}>{g.list.map(pkgOption)}</optgroup>)}
                      </select>
                    )}</Field>
                  </div>
                </Card>
              </Section>

              <Section n={3} title="Days" sub="Each part of the event with its date and venue" done={step3} name="days"
                right={days.length > 0 ? <button type="button" onClick={() => addDay()} className="h-9 px-3.5 rounded-full bg-white text-[13px] font-semibold text-[#5B3FD0] inline-flex items-center gap-1.5 shadow-[0_1px_2px_rgba(22,18,40,.06)]"><Plus className="w-3.5 h-3.5" />Day</button> : undefined}>
                {days.length === 0 && (
                  <Card className="p-5 text-center">
                    <Calendar className="w-7 h-7 text-[#A29DB3] mx-auto" />
                    <p className="mt-2 text-sm font-semibold text-[#17151F]">No days yet</p>
                    <p className="text-xs text-[#6B6680] mt-0.5">Pick a type or a package above, or add a day.</p>
                    <button type="button" onClick={() => addDay()} className="mt-3 h-10 px-4 rounded-full bg-[#F5F3FA] text-[#5B3FD0] text-[13px] font-semibold inline-flex items-center gap-1.5"><Plus className="w-4 h-4" />Add a day</button>
                  </Card>
                )}
                {days.length > 0 && (
                  <Card className="divide-y divide-[#EEEBF4]">
                    {days.map((d, i) => (
                      <div key={d.id} id={`qd-${d.id}`} className={cn("p-3 grid grid-cols-[28px_1fr_36px] sm:grid-cols-[28px_1fr_160px_1fr_36px] gap-2 items-center scroll-mt-24 transition-colors", flashId === d.id && "bg-[#F4F0FE]")}>
                        <span className="w-7 h-7 rounded-full bg-[#EEE8FD] text-[#5B3FD0] text-[12px] font-bold flex items-center justify-center">{i + 1}</span>
                        <input list="sp-quote-days" value={d.eventType} onChange={e => setDay(d.id, { eventType: e.target.value })} placeholder="Day name — Holud, Wedding…" aria-label={`Day ${i + 1} name`} className={cn(smallIn, "font-semibold")} />
                        <button type="button" onClick={() => removeDay(d.id)} aria-label={`Remove day ${i + 1}`} className="sm:order-last w-9 h-9 rounded-full flex items-center justify-center text-[#A29DB3] hover:bg-[#FDECEF] hover:text-[#C2304F]"><Trash2 className="w-4 h-4" /></button>
                        <input type="date" value={d.date} onChange={e => setDay(d.id, { date: e.target.value })} aria-label={`Day ${i + 1} date`} className={cn(smallIn, "col-start-2 sm:col-start-auto")} />
                        <div className="relative col-start-2 sm:col-start-auto">
                          <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#6B6680]" />
                          <input value={d.location} onChange={e => setDay(d.id, { location: e.target.value })} placeholder="Venue" aria-label={`Day ${i + 1} venue`} className={cn(smallIn, "w-full pl-8")} />
                        </div>
                        {twoHome.has(d.eventType.trim().toLowerCase()) && (
                          <p className="col-start-2 col-span-2 sm:col-span-3 sm:order-last -mt-0.5 flex items-start gap-1.5 text-[12.5px] leading-[18px] text-[#6B6680]">
                            <Home aria-hidden className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 text-[#5B3FD0]" />
                            <span><Hint text="The package covers this day at the bride's home and the groom's home at the same time. When the quote becomes a program, the day is split in two, each place with its own team and venue." example="Holud: one team at the bride's home, one at the groom's home.">Two places at once</Hint>: bride&apos;s side and groom&apos;s side.</span>
                          </p>
                        )}
                      </div>
                    ))}
                  </Card>
                )}
                {(days.length > 0 || missingParts.length > 0) && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {missingParts.map(n => (
                      <button key={n} type="button" onClick={() => addDay(n)} className="h-9 px-3.5 rounded-full bg-[#EEE8FD] text-[#5B3FD0] text-[13px] font-semibold inline-flex items-center gap-1.5 hover:bg-[#E4DCFB]"><Plus className="w-3.5 h-3.5" />{n}</button>
                    ))}
                    {days.length > 0 && <button type="button" onClick={() => addDay()} className="h-9 px-3.5 rounded-full border border-dashed border-[#C9C2DA] text-[13px] font-semibold text-[#5B3FD0] inline-flex items-center gap-1.5 hover:bg-[#F5F3FA]"><Plus className="w-3.5 h-3.5" />Another day</button>}
                  </div>
                )}
                <datalist id="sp-quote-days">{(parts.length ? parts : [...new Set(workTypes.flatMap(w => partsOf(w.id)))]).map(n => <option key={n} value={n} />)}</datalist>
              </Section>

              <Section n={4} title="Price" sub="The package, extras and anything else" done={step4} name="lines">
                {offeredExtras.length > 0 ? (
                  <button type="button" onClick={() => setShowExtras(true)}
                    className="mb-3 w-full flex items-center gap-3 p-2.5 pr-4 rounded-[18px] bg-white text-left shadow-[0_1px_2px_rgba(22,18,40,.06)] hover:bg-[#FBFAFE] transition-colors">
                    <span className="w-10 h-10 rounded-[12px] bg-[#EEE8FD] text-[#5B3FD0] flex items-center justify-center flex-shrink-0"><Plus className="w-5 h-5" /></span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-[14.5px] font-semibold text-[#17151F]">Add an extra</span>
                      <span className="block text-[12.5px] text-[#6B6680] truncate">{pickedExtras.size ? `${pickedExtras.size} on this quote · ${offeredExtras.length} to choose from` : `Drone, album, extra photographer… ${offeredExtras.length} to choose from`}</span>
                    </span>
                    <span className="text-[13px] font-semibold text-[#5B3FD0]">Choose</span>
                  </button>
                ) : (
                  <p className="px-1 mb-3 text-[12.5px] text-[#6B6680] flex items-center gap-1.5"><Sparkles className="w-3.5 h-3.5 text-[#7D5CEF]" />Set extras (drone, album, extra photographer…) in Packages → Extras and they show here.</p>
                )}
                {showExtras && <ExtrasPicker extras={offeredExtras} picked={pickedExtras} onClose={() => setShowExtras(false)}
                  onToggle={(x, on) => (on ? addExtra(x, true) : setLines(ls => ls.filter(l => l.catalogId !== x.id)))} />}

                <Card className="divide-y divide-[#EEEBF4]">
                  {lines.length === 0 && <p className="p-4 text-sm text-[#A29DB3]">Pick a package or an extra above, or add a line.</p>}
                  {lines.map(l => {
                    const L = l.kind === "extra" ? extraLook(extras.find(x => x.id === l.catalogId)?.category) : null;
                    const perDay = l.kind === "extra" && countsDays(l.unit) && days.length > 0;
                    return (
                      <div key={l.id} data-field={`line-${l.id}`} className="p-3 sm:p-4">
                        <div className="flex items-start gap-3">
                          <span className="hidden sm:block flex-shrink-0">{l.kind === "package" ? <Tile icon={PackageIcon} color="violet" size={34} /> : L ? <Tile icon={L.icon} color={L.color} size={34} /> : <Tile icon={FileText} color="ink" size={34} />}</span>
                          <div className="flex-1 min-w-0 space-y-1.5">
                            <div className="flex items-center gap-2">
                              <input value={l.name} onChange={e => setLine(l.id, { name: e.target.value })} placeholder="What it is" aria-label="Line name" className={cn(smallIn, "flex-1 min-w-0 font-semibold")} />
                              {l.kind === "package" && <span className="hidden sm:inline text-[11px] font-bold text-[#5B3FD0] bg-[#EEE8FD] px-2 py-0.5 rounded-full">Package</span>}
                              {l.kind === "extra" && <span className="hidden sm:inline text-[11px] font-bold text-[#126B66] bg-[#E3F2F1] px-2 py-0.5 rounded-full">Extra</span>}
                            </div>
                            {l.kind === "package" && l.description && !editingText.has(l.id) ? (
                              <div className="rounded-[14px] bg-[#FAF9FC] p-3">
                                <PackageSpec text={l.description} dayNames={days.map(d => d.eventType)} dense />
                                <button type="button" onClick={() => setEditingText(s => new Set(s).add(l.id))} className="mt-2.5 h-8 px-3 -ml-1 rounded-full text-[12.5px] font-semibold text-[#5B3FD0] inline-flex items-center gap-1.5 hover:bg-[#EEE8FD]"><Pencil className="w-3.5 h-3.5" />Change the wording</button>
                              </div>
                            ) : l.description || editingText.has(l.id) ? (
                              <div>
                                <textarea value={l.description ?? ""} onChange={e => setLine(l.id, { description: e.target.value })} placeholder="Details for the client — one point per line" aria-label="Line details"
                                  rows={Math.min(10, Math.max(2, (l.description ?? "").split("\n").length))}
                                  className={cn(smallIn, "w-full h-auto min-h-9 py-2 text-[13px] leading-relaxed resize-y")} />
                                {l.kind === "package" && editingText.has(l.id) && (
                                  <button type="button" onClick={() => setEditingText(s => { const n = new Set(s); n.delete(l.id); return n; })} className="mt-1 h-8 px-3 -ml-1 rounded-full text-[12.5px] font-semibold text-[#5B3FD0] inline-flex items-center gap-1.5 hover:bg-[#EEE8FD]"><Check className="w-3.5 h-3.5" />Done</button>
                                )}
                              </div>
                            ) : (
                              <button type="button" onClick={() => setEditingText(s => new Set(s).add(l.id))} className="h-7 px-2 -ml-1 rounded-full text-[12.5px] font-semibold text-[#6B6680] inline-flex items-center gap-1 hover:bg-[#F5F3FA]"><Plus className="w-3.5 h-3.5" />Details for the client</button>
                            )}
                            {perDay && (
                              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                <span className="text-[12px] text-[#6B6680] mr-0.5">Which days:</span>
                                {days.map((d, i) => {
                                  const on = !!l.days?.includes(d.id);
                                  return <button key={d.id} type="button" aria-pressed={on} onClick={() => toggleLineDay(l, d.id)}
                                    className={cn("h-7 px-2.5 rounded-full text-[12px] font-semibold", on ? "bg-[#17151F] text-white" : "bg-[#F5F3FA] text-[#4A4658]")}>{d.eventType || `Day ${i + 1}`}</button>;
                                })}
                              </div>
                            )}
                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                              <div className="inline-flex items-center h-9 rounded-full bg-[#F5F3FA]">
                                <button type="button" aria-label="Less" onClick={() => setLine(l.id, { qty: Math.max(1, l.qty - 1) })} disabled={perDay} className="w-9 h-9 rounded-full flex items-center justify-center text-[#4A4658] disabled:opacity-40"><Minus className="w-3.5 h-3.5" /></button>
                                <input inputMode="numeric" aria-label="Quantity" value={String(l.qty)} readOnly={perDay}
                                  onChange={e => setLine(l.id, { qty: Math.max(1, Math.min(9999, parseInt(e.target.value.replace(/\D/g, "")) || 1)) })}
                                  className="w-10 bg-transparent text-center text-[14px] font-semibold tabular-nums outline-none" />
                                <button type="button" aria-label="More" onClick={() => setLine(l.id, { qty: Math.min(9999, l.qty + 1) })} disabled={perDay} className="w-9 h-9 rounded-full flex items-center justify-center text-[#4A4658] disabled:opacity-40"><Plus className="w-3.5 h-3.5" /></button>
                              </div>
                              <span className="text-[13px] text-[#6B6680]">×</span>
                              <MoneyInput small sym={sym} label={`${l.name || "Line"} price`} className="w-[132px]"
                                value={priceDraft[l.id] ?? (l.unitPrice ? String(l.unitPrice) : "")}
                                onChange={v => { setPriceDraft(d => ({ ...d, [l.id]: v })); setLine(l.id, { unitPrice: num(v) }); }} />
                              {l.unit && l.kind === "extra" && <span className="text-[12px] text-[#6B6680]">{unitLabel(l.unit)}</span>}
                              <span className="ml-auto text-[15px] font-bold text-[#17151F] tabular-nums">{money(l.total)}</span>
                            </div>
                          </div>
                          <button type="button" onClick={() => removeLine(l)} aria-label={`Remove ${l.name || "line"}`} className="w-8 h-8 rounded-full flex items-center justify-center text-[#A29DB3] hover:bg-[#FDECEF] hover:text-[#C2304F] flex-shrink-0"><X className="w-4 h-4" /></button>
                        </div>
                      </div>
                    );
                  })}
                  <div className="p-3">
                    <button type="button" onClick={addCustom} className="h-9 px-3.5 rounded-full border border-dashed border-[#C9C2DA] text-[13px] font-semibold text-[#5B3FD0] inline-flex items-center gap-1.5 hover:bg-[#F5F3FA]"><Plus className="w-3.5 h-3.5" />Another line</button>
                  </div>
                </Card>

                <Card className="mt-3">
                  <div className="grid grid-cols-[minmax(0,1fr)_92px] sm:grid-cols-2">
                    <Field label="Discount" name="discount">{id => (<>
                      <div className="flex gap-1.5">
                        <select id={id} value={discountType} onChange={e => setDiscountType(e.target.value as "" | "percent" | "fixed")} aria-label="Discount type" className={cn(inputCls, "w-[76px] flex-shrink-0 px-2.5 cursor-pointer")}>
                          <option value="">None</option><option value="percent">%</option><option value="fixed">{sym}</option>
                        </select>
                        {discountType && <input inputMode="decimal" aria-label="Discount amount" value={discountValue} onChange={e => { let v = e.target.value.replace(/[^\d.]/g, ""); if (discountType === "percent" && Number(v) > 100) v = "100"; setDiscountValue(v); }} placeholder="0" className={cn(inputCls, "flex-1 min-w-0", discTooBig && "ring-2 ring-[#C2304F]/40")} />}
                      </div>
                      {discTooBig && <p role="alert" className="mt-1.5 text-[12px] font-medium text-[#C2304F]">More than the subtotal ({money(subtotal)}).</p>}
                    </>)}</Field>
                    <Field label="Tax (%)">{id => <input id={id} inputMode="decimal" value={taxPercent} onChange={e => { mine.current.add("tax"); setTaxPercent(e.target.value.replace(/[^\d.]/g, "")); }} placeholder="0" className={inputCls} />}</Field>
                  </div>
                  <div className="grid grid-cols-[minmax(0,1fr)_112px] border-t border-[#EEEBF4]">
                    <Field label={<><Hint text="What the client pays to book. It is shown on the quote; nothing is recorded until they really pay." example="30% of 40,000 = 12,000 to book the date.">Advance</Hint> {grand > 0 && advanceAmt > 0 && <span className="font-normal text-[#6B6680]">({Math.round((advanceAmt / grand) * 100)}%)</span>}</>} name="advance">{id => (
                      <MoneyInput id={id} sym={sym} label="Advance" value={advanceTouched ? advance : String(advanceAmt || "")}
                        onChange={v => { setAdvanceTouched(true); setAdvance(v); }} />
                    )}</Field>
                    <Field label="Currency">{id => (
                      <select id={id} value={currency} onChange={e => { mine.current.add("currency"); setCurrency(e.target.value); }} className={cn(inputCls, "cursor-pointer px-2.5")}>
                        {CURRENCY_OPTIONS.map(c => <option key={c.value} value={c.value}>{c.value}</option>)}
                      </select>
                    )}</Field>
                  </div>
                  <div className="px-4 -mt-1.5 pb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-[#6B6680]">
                    <span>Your usual advance is <b className="text-[#17151F]">{advancePct}%</b> of the total.</span>
                    {advanceTouched && grand > 0 && Math.round((grand * advancePct) / 100) !== advanceAmt && (
                      <button type="button" onClick={() => { setAdvanceTouched(false); setAdvance(""); }} className="font-semibold text-[#5B3FD0] hover:underline">Use {advancePct}%</button>
                    )}
                    <a href="/settings?pane=quotes&row=defaultAdvancePercent" target="_blank" rel="noopener" className="inline-flex items-center gap-1 font-semibold text-[#5B3FD0] hover:underline"><Settings2 className="w-3.5 h-3.5" />Change in Settings</a>
                  </div>
                  {advanceAmt > 0 && (
                    <div className="px-4 pb-4 border-t border-[#EEEBF4] pt-3.5">
                      <p className="text-[13px] font-semibold text-[#4A4658] mb-2"><Hint text="Some clients say no when they see they must pay first. Choose how the advance is put on their quote." example="Can pay later: “Advance (can be paid later) — Accept now to hold your date.”">How the client sees the advance</Hint></p>
                      <div role="radiogroup" aria-label="How the client sees the advance" className="grid grid-cols-3 gap-1 p-1 rounded-[14px] bg-[#F5F3FA]">
                        {ADVANCE_CHOICES.map(c => (
                          <button key={c.id} type="button" role="radio" aria-checked={advanceMode === c.id} onClick={() => pickMode(c.id)}
                            className={cn("min-h-10 px-2 py-1.5 rounded-[11px] text-[13px] font-semibold leading-tight transition-colors", advanceMode === c.id ? "bg-white text-[#17151F] shadow-[0_1px_3px_rgba(22,18,40,.12)]" : "text-[#6B6680] hover:text-[#17151F]")}>{c.label}</button>
                        ))}
                      </div>
                      {advanceMode !== "required" && (
                        <input value={advanceNote} onChange={e => setAdvanceNote(e.target.value.slice(0, 200))} aria-label="The line under the advance"
                          placeholder={advanceMode === "later" ? LATER_NOTE : "e.g. Pay half now and the rest on the Holud day"}
                          className={cn(inputCls, "mt-2 h-10 text-[14px]")} />
                      )}
                      {termsSwap && advanceMode === "later" && terms === termsSwap.after && (
                        <div role="status" className="mt-2.5 flex items-start gap-2.5 rounded-[12px] bg-[#E8F6F1] px-3 py-2.5 text-[12.5px] text-[#0F5C47]">
                          <ScrollText className="w-4 h-4 flex-shrink-0 mt-px" />
                          <div className="flex-1 min-w-0">
                            <p className="font-semibold">Terms changed to match</p>
                            {termsSwap.lines.map(l => <p key={l} className="mt-0.5 text-[#2F6E5C]">&ldquo;{l}&rdquo;</p>)}
                          </div>
                          <button type="button" onClick={undoSwap} className="h-7 px-2.5 rounded-full bg-white font-semibold text-[#0F5C47] hover:bg-[#F3FBF8] flex-shrink-0">Undo</button>
                        </div>
                      )}
                      {(() => { const w = advanceWords(advanceMode, advanceNote.trim()); return (
                        <div className="mt-2.5 rounded-[12px] border border-dashed border-[#DCD6E8] px-3 py-2.5">
                          <p className="text-[11.5px] font-semibold text-[#8A8599] mb-1">The client sees</p>
                          <p className="flex items-baseline justify-between gap-3 text-[13.5px] font-semibold text-[#17151F]"><span>{w.label}</span><span className="tabular-nums">{money(advanceAmt)}</span></p>
                          {w.note && <p className="text-[12.5px] text-[#6B6680] mt-0.5">{w.note}</p>}
                        </div>
                      ); })()}
                    </div>
                  )}
                  <div className="px-4 py-3.5 bg-[#FAF9FC] rounded-b-[20px] space-y-1 text-sm">
                    <SumRow l="Subtotal" v={money(subtotal)} />
                    {discAmt > 0 && <SumRow l="Discount" v={`− ${money(discAmt)}`} tone="green" />}
                    {taxAmt > 0 && <SumRow l={`Tax (${tp}%)`} v={`+ ${money(taxAmt)}`} />}
                    <SumRow l="Total" v={money(grand)} strong />
                  </div>
                </Card>
              </Section>

              <Section n={5} title="Terms">
                <Card>
                  <Field label={<Hint text="After this day the quote turns Expired and the client can no longer accept it. Pick a later date to open it again.">Valid until</Hint>}>{id => <input id={id} type="date" value={validUntil} onChange={e => { mine.current.add("validUntil"); setValidUntil(e.target.value); }} className={inputCls} />}</Field>
                  {validUntil && validUntil < localDateStr(new Date()) && (
                    <p role="alert" className="px-4 -mt-1 pb-3 text-[12.5px] font-semibold text-[#C2304F]">This date has passed. The client could not accept the quote — pick a later date.</p>
                  )}
                  <Field label="Note for the client">{id => <textarea id={id} rows={2} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Anything special for this client…" className={cn(inputCls, "h-auto py-2.5 resize-none")} />}</Field>
                  <div className="px-4 pt-1 pb-4">
                    <p className="text-[13px] font-semibold text-[#4A4658] mb-2">Terms &amp; conditions</p>
                    <TermsEditor value={terms} onChange={typeTerms} studioDefault={studioTerms} />
                    {grand > 0 && advanceAmt > 0 && <AdvanceMismatch what="The terms" text={terms} pct={Math.round((advanceAmt / grand) * 100)} onFix={typeTerms} />}
                  </div>
                </Card>
              </Section>
            </div>
            <aside className="hidden lg:block"><div className="sticky top-0">{summary}</div></aside>
          </div>
        </div>

        <div className="px-4 sm:px-5 py-3 sm:py-4 bg-white/80 backdrop-blur border-t border-[#EEEBF4] flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-2">
          {/* A phone sees the total too while it types (the summary card shows only on a computer). */}
          <p className="sm:hidden w-full flex items-baseline justify-between text-[13px] text-[#6B6680]">
            <span>Total <span className="font-extrabold text-[16px] text-[#17151F] tabular-nums">{money(grand)}</span></span>
            {advanceAmt > 0 && <span>Advance <span className="font-bold text-[#9A5B00] tabular-nums">{money(advanceAmt)}</span></span>}
          </p>
          <p className="hidden sm:block flex-1 min-w-0 text-[13px] text-[#6B6680] truncate">Total <span className="font-bold text-[#17151F] tabular-nums">{money(grand)}</span>{advanceAmt > 0 && <> · Advance <span className="font-bold text-[#9A5B00] tabular-nums">{money(advanceAmt)}</span></>}{datedDays.length > 0 && <> · {fmtDate(datedDays[0].date)}{datedDays.length > 1 ? ` – ${fmtDate(datedDays[datedDays.length - 1].date)}` : ""}</>}</p>
          <button type="button" onClick={close} className="h-12 px-6 rounded-full bg-[#EEEBF4] hover:bg-[#E4E0EC] text-[#17151F] text-[15px] font-semibold">Cancel</button>
          <button type="button" onClick={save} disabled={saving} className="flex-1 sm:flex-none sm:min-w-[200px] h-12 px-6 rounded-full bg-[#7D5CEF] hover:bg-[#6B4AE0] disabled:opacity-60 text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}{isEdit ? "Save changes" : "Create quote"}
          </button>
        </div>
      </div>
    </>
  );
}

function SumRow({ l, v, strong, tone }: { l: string; v: string; strong?: boolean; tone?: "green" | "amber" }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-3", strong && "pt-1.5 mt-0.5 border-t border-[#EEEBF4]")}>
      <span className={cn("text-[#6B6680]", strong && "font-bold text-[#17151F]")}>{l}</span>
      <span className={cn("tabular-nums font-semibold text-[#17151F]", strong && "font-extrabold text-[16px]", tone === "green" && "text-[#1F8A5B]", tone === "amber" && "text-[#9A5B00]")}>{v}</span>
    </div>
  );
}
