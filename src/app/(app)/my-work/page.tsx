"use client";

/**
 * My work: the studio owner's own shoots, editing and pay (Faisal 24-DEC-2026). Only the owner opens it, and it is in the
 * menu only while they are on the team. Nobody needs a second login: programs open in the studio as usual.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Aperture, WifiOff } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { useAuth } from "@/context/auth-context";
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

export default function MyWorkPage() {
  const { user } = useAuth();
  const sp = useSearchParams();
  const [d, setD] = useState<MyWork | null>(null);
  const [failed, setFailed] = useState(false);
  const [join, setJoin] = useState(false);
  const [tab, setTabRaw] = useTab<Tab>("/my-work", TABS, sp.get("tab"));
  const panel = useRef<HTMLDivElement>(null);
  const owner = user?.role === "owner";

  const load = useCallback(async () => {
    try {
      const r = await apiFetch(`${API}/my-work`);
      if (!r.ok) throw new Error();
      const x: MyWork = await r.json();
      setD(x); setMyWork(x); setFailed(false);
    } catch { setFailed(true); }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (owner) load(); }, [owner, load]);

  if (user && !owner) return <EmptyState icon={Aperture} title="Only the studio owner has this page" text="It shows the owner's own shoots, editing and pay." />;
  const go = (t: Tab) => { setTabRaw(t); revealPanel(panel.current); };
  const header = (
    <PageHeader icon={Aperture} color="ink" title="My work" sub="Only you see this page. Your own shoots, editing and pay." />
  );
  if (failed && !d) return <>{header}<EmptyState icon={WifiOff} title="Couldn't load your work" text="Check your internet and try again." action={<MainButton onClick={load}>Try again</MainButton>} /></>;
  if (!d) return <>{header}<RowsSkeleton n={4} /></>;
  if (!d.wasOn) return (
    <>
      {header}
      <EmptyState icon={Aperture} title="Do you also shoot or edit?" text="Add yourself to the team once. Then you can be put on programs like anyone else, with your own prices and setup."
        action={<MainButton onClick={() => setJoin(true)}>Add me to the team</MainButton>} />
      <JoinDrawer open={join} status={d} onClose={() => setJoin(false)} onSaved={load} />
    </>
  );

  const toEdit = d.editing.filter(e => e.status !== "delivered").length;
  return (
    <div>
      {header}
      {!d.on && (
        <div className="mb-5 rounded-[20px] bg-[#FFF3E0] px-5 py-4 flex flex-wrap items-center gap-3">
          <p className="flex-1 min-w-[220px] text-[14px] text-[#6B4000]"><b>You are off the team now.</b> You are not offered for new work. Your past work and pay are still here.</p>
          <button type="button" onClick={() => setJoin(true)} className="h-10 px-4 rounded-full bg-white text-[14px] font-semibold text-[#17151F]">Come back</button>
        </div>
      )}
      <TabBar tabs={[{ id: "shoots", label: "Shoots", count: d.shoots.coming.length }, { id: "editing", label: "Editing", count: toEdit }, { id: "money", label: "My money" }, { id: "setup", label: "Setup" }]} value={tab} onChange={go} label="My work" />
      {/* backwards: once shown it is a plain box, so a side window opened from it covers the top bar */}
      <div ref={panel} key={tab} className="sp-fade-in" style={{ animationFillMode: "backwards" }}>
        {tab === "shoots" && <Shoots d={d} go={go} />}
        {tab === "editing" && <Editing d={d} reload={load} />}
        {tab === "money" && <Money d={d} reload={load} me={{ id: user!.id ?? "", firstName: user!.firstName ?? "Me" }} />}
        {tab === "setup" && <Setup d={d} reload={load} openJoin={() => setJoin(true)} />}
      </div>
      <JoinDrawer open={join} status={d} onClose={() => setJoin(false)} onSaved={load} />
    </div>
  );
}
