"use client";

/** The family link of a delivery: the client's photos and films, without anything about money or messages. */
import { use, useCallback, useEffect, useState } from "react";
import { ImageOff } from "lucide-react";
import { API_URL as API } from "@/lib/api";
import { fmtDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { daysText, type DeliveryFile } from "@/lib/delivery";
import { DeliveryHome } from "@/components/delivery/home";
import { LinkFailed } from "@/components/public/link-failed";
import { PublicLoading, PublicMessage, PublicShell } from "@/components/public/public-shell";
import { display } from "@/app/portal/[token]/_components/portal-fonts";
import { FilesFailed } from "@/app/portal/[token]/_components/portal-program-files";

type Data = {
  studio: { name: string; logoUrl?: string | null; noBrand?: boolean; backdrop?: string | null };
  program: { name: string; eventDate?: string | null; eventEndDate?: string | null; cover: { url: string; x: number; y: number } | null };
  files: DeliveryFile[];
};

export default function FamilyDelivery({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [d, setD] = useState<Data | null>(null);
  const [bad, setBad] = useState<"" | "off" | "closed" | "retry">("");
  const load = useCallback(async () => {
    setBad("");
    try {
      const r = await fetch(`${API}/public/delivery/${encodeURIComponent(token)}`);
      if (r.ok) setD(await r.json()); else setBad(r.status === 404 ? "off" : r.status === 403 ? "closed" : "retry");
    } catch { setBad("retry"); }
  }, [token]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  if (bad === "off") return <LinkFailed kind="delivery" token={token}><PublicMessage icon={ImageOff} title="This link is off" text="Ask the person who sent it for a new one." /></LinkFailed>;
  if (bad === "closed") return <PublicMessage icon={ImageOff} title="Not open right now" text="These photos cannot be opened at the moment. Ask the person who sent you the link." />;
  if (bad === "retry") return <div className="min-h-dvh sp-shell flex items-center justify-center p-4"><div className="sp-scene" aria-hidden="true" /><div className="w-full max-w-md"><FilesFailed onRetry={load} /></div></div>;
  if (!d) return <PublicLoading />;
  return (
    <PublicShell studio={d.studio} width="max-w-[1180px]">
      {d.files.length
        ? <DeliveryHome files={d.files} studio={d.studio.name} name={d.program.name} dates={daysText(d.program.eventDate, d.program.eventEndDate, fmtDate)} cover={d.program.cover} store={`d:${token.slice(0, 12)}`} displayClass={cn(display.className, "font-medium [font-variant-numeric:lining-nums]")} />
        : <FilesFailed onRetry={load} />}
    </PublicShell>
  );
}
