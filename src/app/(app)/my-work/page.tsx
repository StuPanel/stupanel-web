"use client";

/**
 * My work: the studio owner's own shoots, editing and pay (Faisal 24-DEC-2026). Only the owner opens it, and it is in the
 * menu only while they are on the team. Nobody needs a second login: programs open in the studio as usual.
 */
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Aperture, Loader2, WifiOff } from "lucide-react";
import { API_URL as API } from "@/lib/api";
import { isRec, nums, useRecord, type Read } from "@/lib/use-section";
import { useAuth } from "@/context/auth-context";
import { NotLoaded } from "@/components/ui/section-state";
import { EmptyState, MainButton, PageHeader, RowsSkeleton } from "@/components/ui/apple";
import { TabBar, revealPanel, useTab } from "@/components/ui/profile-page";
import { JoinDrawer } from "@/components/my-work/join-drawer";
import { setMyWork, type MyWork } from "@/lib/my-work";
import { Shoots } from "./_components/shoots";
import { Editing } from "./_components/editing";
import { Money } from "./_components/money";
import { Setup } from "./_components/setup";

type Tab = "shoots" | "editing" | "money" | "setup";
const TABS: Tab[] = ["shoots", "editing", "money", "setup"];

const lists = (v: unknown, ...keys: string[]) => isRec(v) && keys.every(k => Array.isArray(v[k]));
/** Before joining there is only the small part; after it every part has to be there. */
const readWork: Read<MyWork> = v => (isRec(v) && typeof v.on === "boolean" && typeof v.wasOn === "boolean" && (!v.wasOn || (typeof v.today === "string" && lists(v, "editing", "setup", "roleRates", "daysOff", "memberRoles")
  && lists(v.shoots, "coming", "past") && lists(v.money, "rows", "taken") && nums(v.money, ["ready", "later", "takenThisMonth"]))) ? v as unknown as MyWork : null);

export default function MyWorkPage() {
  const { user } = useAuth();
  const sp = useSearchParams();
  const [join, setJoin] = useState(false);
  const [tab, setTabRaw] = useTab<Tab>("/my-work", TABS, sp.get("tab"));
  const panel = useRef<HTMLDivElement>(null);
  const owner = user?.role === "owner";

  const work = useRecord(owner ? `${API}/my-work` : "", readWork), { data: d, failed, load } = work;
  useEffect(() => { if (d) setMyWork(d); }, [d]);
  /** What is on the page is from before (asked for again, or that failed): nothing is taken, undone or changed on it. */
  const old = work.busy || failed;

  if (user && !owner) return <EmptyState icon={Aperture} title="Only the studio owner has this page" text="It shows the owner's own shoots, editing and pay." />;
  const go = (t: Tab) => { setTabRaw(t); revealPanel(panel.current); };
  const header = (
    <PageHeader icon={Aperture} color="ink" title="My work" sub="Only you see this page. Your own shoots, editing and pay." />
  );
  if (failed && !d) return <>{header}<EmptyState icon={WifiOff} title="Couldn't load your work" text="Check your internet and try again." action={<MainButton onClick={work.retry}>Try again</MainButton>} /></>;
  if (!d) return <>{header}<RowsSkeleton n={4} /></>;
  const notice = failed ? <div className="mb-5 rounded-[20px] bg-white"><NotLoaded what="Your newest work and pay did not load. What you see is from before, so you can't take pay or change anything until it loads." onRetry={work.retry} className="py-5" /></div>
    : work.busy ? <p role="status" className="mb-3 px-1 text-[13px] text-[#6B6680] flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" aria-hidden />Getting your newest work and pay…</p> : null;
  if (!d.wasOn) return (
    <>
      {header}
      {notice}
      <EmptyState icon={Aperture} title="Do you also shoot or edit?" text="Add yourself to the team once. Then you can be put on programs like anyone else, with your own prices and setup."
        action={<MainButton onClick={() => setJoin(true)}>Add me to the team</MainButton>} />
      <JoinDrawer open={join} status={d} onClose={() => setJoin(false)} onSaved={load} />
    </>
  );

  const toEdit = d.editing.filter(e => e.status !== "delivered").length;
  return (
    <div>
      {header}
      {notice}
      {!d.on && (
        <div className="mb-5 rounded-[20px] bg-[#FFF3E0] px-5 py-4 flex flex-wrap items-center gap-3">
          <p className="flex-1 min-w-[220px] text-[14px] text-[#6B4000]"><b>You are off the team now.</b> You are not offered for new work. Your past work and pay are still here.</p>
          <button type="button" disabled={old} onClick={() => setJoin(true)} className="h-10 px-4 rounded-full bg-white disabled:opacity-50 text-[14px] font-semibold text-[#17151F]">Come back</button>
        </div>
      )}
      <TabBar tabs={[{ id: "shoots", label: "Shoots", count: d.shoots.coming.length }, { id: "editing", label: "Editing", count: toEdit }, { id: "money", label: "My money" }, { id: "setup", label: "Setup" }]} value={tab} onChange={go} label="My work" />
      {/* backwards: once shown it is a plain box, so a side window opened from it covers the top bar */}
      <div ref={panel} key={tab} className="sp-fade-in" style={{ animationFillMode: "backwards" }}>
        {tab === "shoots" && <Shoots d={d} go={go} />}
        {tab === "editing" && <Editing d={d} old={old} reload={load} />}
        {tab === "money" && <Money d={d} old={old} reload={load} me={{ id: user!.id ?? "", firstName: user!.firstName ?? "Me" }} />}
        {tab === "setup" && <Setup d={d} old={old} reload={load} openJoin={() => setJoin(true)} />}
      </div>
      <JoinDrawer open={join} status={d} onClose={() => setJoin(false)} onSaved={load} />
    </div>
  );
}
