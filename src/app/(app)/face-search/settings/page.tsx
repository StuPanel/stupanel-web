"use client";
/**
 * Face Search settings for all galleries: what a new gallery starts as, which galleries share the studio's watermark and
 * cards, and those two themselves. One gallery's own settings are in the gallery.
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { askConfirm, notify } from "@/components/feedback";
import { Card, Row, Sw } from "@/components/face/settings/kit";
import { SettingsFrame, SettingsSkeleton } from "@/components/face/settings/frame";
import { isPage, STUDIO_PAGES, type PageId } from "@/components/face/settings/model";
import { Cards, Mark } from "@/components/face/settings/pages";
import { samePage } from "@/components/face/settings/use-back";
import { useSave } from "@/components/face/settings/use-save";
import { EmptyState } from "@/components/ui/apple";
import { apiFetch, API_URL as API } from "@/lib/api";
import { sameStep, useBackClose } from "@/lib/back-stack";
import { smooth } from "@/lib/smooth";
import { errText, FACE_STATUS, facePhotoUrl, type FaceDetail, type FaceSettings, type FaceSharing, type FaceStatus } from "@/lib/face";
import { useWholeWindow } from "@/lib/whole-window";

type Part = "mark" | "cards";
type Studio = { begin: string; settings: FaceSettings; sharing: FaceSharing; galleries: { id: string; title: string; status: FaceStatus; mark: boolean; cards: boolean }[] };
const send = (path: string, method: string, body: unknown) => apiFetch(`${API}/face-search/studio${path}`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export default function FaceStudioSettingsPage() {
  useWholeWindow(true);
  const [d, setD] = useState<Studio | null>(null);
  const [failed, setFailed] = useState(false);
  /** The newest gallery, for the phone and the watermark's photo. */
  const [g, setG] = useState<FaceDetail | null>(null);
  const load = useCallback(async () => {
    setFailed(false);
    const r = await apiFetch(`${API}/face-search/studio`).catch(() => null);
    if (!r?.ok) return setFailed(true);
    const got = (await r.json()) as Studio;
    setD(got);
    const first = got.galleries[0];
    if (first) apiFetch(`${API}/face-search/${first.id}`).then(x => (x.ok ? x.json() : null)).then(x => { if (x) setG(x); }).catch(() => undefined);
  }, []);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  if (failed) return <EmptyState icon={ArrowLeft} title="Could not open the settings" text="Please check your internet and try again." action={<button type="button" onClick={() => void load()} className="h-11 px-5 rounded-full bg-[#17151F] text-white text-sm font-semibold">Try again</button>} />;
  if (!d) return <SettingsSkeleton />;
  return <Inside d={d} setD={setD} g={g} />;
}

function Inside({ d, setD, g }: { d: Studio; setD: React.Dispatch<React.SetStateAction<Studio | null>>; g: FaceDetail | null }) {
  const { companyName, user } = useAuth();
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [page, setPage] = useState<PageId | null>(() => { const v = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("set"); return isPage(v) && STUDIO_PAGES.includes(v) ? v : null; });
  const [entry] = useState(page);
  const onPage = (p: PageId | null) => smooth(() => { setPage(p); sameStep(`/face-search/settings${p ? `?set=${p}` : ""}`); });
  /** Back goes to the page opened first, then to the list of galleries. */
  const deep = !samePage(page, entry, "new"), toEntry = () => onPage(entry);
  useBackClose(deep, toEntry);
  const { s, save, view } = useSave({
    of: `studio:${companyName}:${user?.id ?? ""}`, base: d.settings,
    send: async patch => {
      const r = await send("", "PATCH", { settings: patch }), x = await r.json().catch(() => ({}));
      if (!r.ok) return { error: errText(x, "Could not save. Please try again.") };
      setD(x); return { settings: x.settings };
    },
  });
  const photo = g?.cover ? facePhotoUrl(g.cover, 1200) : "";
  return (
    <div className="lg:h-full lg:flex lg:flex-col">
      <div className={`flex items-center gap-3 mb-4 lg:mb-0 lg:px-5 lg:py-2.5 lg:bg-white lg:border-b lg:border-[#EEEBF4] lg:flex-none ${page ? "max-lg:hidden" : ""}`}>
        {deep ? <button type="button" onClick={toEntry} aria-label="Back" className="w-11 h-11 rounded-full bg-white flex items-center justify-center text-[#17151F] flex-shrink-0 shadow-[0_1px_3px_rgba(22,18,40,.12)]"><ArrowLeft className="w-4 h-4" /></button>
          : <Link href="/face-search" aria-label="Back to AI Face Search" className="w-11 h-11 rounded-full bg-white flex items-center justify-center text-[#17151F] flex-shrink-0 shadow-[0_1px_3px_rgba(22,18,40,.12)]"><ArrowLeft className="w-4 h-4" /></Link>}
        <div className="flex-1 min-w-0">
          <h1 className="text-[18px] font-extrabold tracking-[-0.02em] text-[#17151F] leading-tight">Face Search settings</h1>
          <p className="text-xs text-[#6B6680] mt-0.5">For all your galleries. Codes, forms and downloads are in each gallery.</p>
        </div>
        <div ref={setSlot} className="max-lg:hidden" />
      </div>
      <SettingsFrame pages={STUDIO_PAGES} page={page} onPage={onPage} onBack={() => (deep ? toEntry() : onPage(null))} title="Face Search settings" g={null} s={s} studio={companyName} begin={d.begin} view={view} slot={slot}>
        {(p, _go, see) => p === "new" ? <NewOnes d={d} setD={setD} />
          : p === "mark" ? <><Counts n={d.sharing.mark} all={d.sharing.all} onChoose={() => onPage("new")} /><Mark g={null} s={s} save={save} photo={photo} many={d.sharing.mark} /></>
          : <><Counts n={d.sharing.cards} all={d.sharing.all} onChoose={() => onPage("new")} /><Cards s={s} save={save} onView={see} scope="studio" /></>}
      </SettingsFrame>
    </div>
  );
}

function Counts({ n, all, onChoose }: { n: number; all: number; onChoose: () => void }) {
  return (
    <div className="fs-all">
      <p>{n ? `A change here counts in ${n === 1 ? "the gallery that uses it" : `all ${n} galleries that use it`}, and in every new one.` : "Every new gallery uses this. No gallery uses it yet."}</p>
      {all > n && <button type="button" className="fs-btn" onClick={onChoose}>Choose galleries</button>}
    </div>
  );
}

const BEGINS = [
  { id: "simple", name: "Selfie only", text: "No code, no form. Each guest sees only their own photos." },
  { id: "private", name: "Private wedding", text: "A code to get in, and guests are asked who they are." },
  { id: "open", name: "Open event", text: "No code, no form. Everyone sees every photo." },
  { id: "later", name: "Sign up now, photos later", text: "Guests sign up at the event and get their photos when you publish." },
  { id: "last", name: "Same as my last gallery", text: "Copies how your newest gallery is set up, with new codes." },
];
const PART: Record<Part, string> = { mark: "Watermark", cards: "Follow, book and review" };

function NewOnes({ d, setD }: { d: Studio; setD: React.Dispatch<React.SetStateAction<Studio | null>> }) {
  const [part, setPart] = useState<Part | null>(null);
  const [busy, setBusy] = useState("");
  async function begin(id: string) {
    if (id === d.begin) return;
    const was = d.begin;
    setD(x => (x ? { ...x, begin: id } : x));
    const r = await send("", "PATCH", { begin: id }).catch(() => null);
    if (!r?.ok) { setD(x => (x ? { ...x, begin: was } : x)); return notify("Could not save. Please try again.", { error: true }); }
    notify("Saved. Your next gallery starts like this.");
  }
  async function use(p: Part, ids: string[], on: boolean) {
    const what = p === "mark" ? "watermark" : "Follow, Book us, review and button";
    if (on && !(await askConfirm({ title: ids.length === 1 ? "Use the shared ones in this gallery?" : `Use the shared ones in ${ids.length} galleries?`, message: `${ids.length === 1 ? "It takes" : "They take"} the ${what} from here. What ${ids.length === 1 ? "it has" : "they have"} now is replaced, and can't be brought back.`, confirmLabel: "Use the shared ones" }))) return;
    setBusy(ids.join());
    const r = await send("/use", "POST", { part: p, ids, on }).catch(() => null), x = r ? await r.json().catch(() => ({})) : {};
    setBusy("");
    if (!r?.ok) return notify(errText(x, "Could not save. Please try again."), { error: true });
    setD(x); notify("Saved");
  }
  return (
    <>
      <section className="fs-grp">
        <h2>A new gallery starts as</h2>
        <div className="fs-setup" role="radiogroup" aria-label="A new gallery starts as">
          {BEGINS.map(b => <button key={b.id} type="button" role="radio" aria-checked={d.begin === b.id} onClick={() => void begin(b.id)}><span className="fs-n flex items-center gap-2">{b.name}{d.begin === b.id && <Check className="w-4 h-4 ml-auto text-[#5B3FD0]" strokeWidth={3} aria-hidden />}</span><span className="fs-d">{b.text}</span></button>)}
        </div>
        <p className="fs-note">Only for galleries you make from now on. You can change each one after.</p>
      </section>
      {d.galleries.length > 0 && (["mark", "cards"] as const).map(p => {
        const on = d.sharing[p], open = part === p, older = d.galleries.filter(x => !x[p]);
        return (
          <Card key={p} title={p === "mark" ? "Your galleries" : undefined}>
            <Row set={p === "mark" ? "galleries" : undefined} label={PART[p]} hint={on === d.sharing.all ? "All your galleries share the ones you set here." : `${on ? `${on} of ${d.sharing.all} galleries share` : "No gallery shares"} the ones you set here. The others keep their own.`}>
              <button type="button" className="fs-btn" aria-expanded={open} onClick={() => setPart(open ? null : p)}>{open ? "Done" : "Choose"}</button>
            </Row>
            {open && <>
              {older.length > 1 && <Row sub label="All the others too"><button type="button" className="fs-btn" disabled={!!busy} onClick={() => void use(p, older.map(x => x.id), true)}>Add all {older.length}</button></Row>}
              {d.galleries.map(x => <Row key={x.id} sub label={x.title} hint={`${FACE_STATUS[x.status].label}. ${x[p] ? "Uses the shared ones." : "Has its own."}`}><Sw label={`${x.title}: use the shared ${PART[p]}`} disabled={busy.includes(x.id)} on={x[p]} onChange={v => void use(p, [x.id], v)} /></Row>)}
            </>}
          </Card>
        );
      })}
    </>
  );
}
