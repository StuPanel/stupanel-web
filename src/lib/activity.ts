/** The studio's Activity log: who did what (API: /activity). */
import { Camera, FileText, FolderOpen, Settings2, Users, UserCog, Wallet } from "lucide-react";
import { fmtDate } from "@/lib/format";

export type ActivityChange = { label: string; from?: string | null; to?: string | null };
export type ActivityWho = { id: string | null; name: string; role: "owner" | "manager" | "member" | "support"; avatarUrl?: string | null };
export type ActivityItem = {
  id: string; at: string; firstAt: string; times: number; who: ActivityWho; area: string; verb: "added" | "changed" | "deleted" | "sent" | "other"; text: string;
  entityType?: string | null; entityId?: string | null; bookingId?: string | null; clientId?: string | null; changes: ActivityChange[];
};
export const ROLE_LABEL: Record<ActivityWho["role"], string> = { owner: "Owner", manager: "Manager", member: "Team member", support: "StuPanel" };
export const ACTIVITY_AREAS = [
  { value: "programs", label: "Programs", icon: Camera }, { value: "clients", label: "Clients", icon: Users }, { value: "money", label: "Money", icon: Wallet },
  { value: "files", label: "Files", icon: FolderOpen }, { value: "team", label: "Team", icon: UserCog }, { value: "studio", label: "Studio", icon: Settings2 },
] as const;
export const areaIcon = (a: string): React.ElementType => ACTIVITY_AREAS.find(x => x.value === a)?.icon ?? FileText;

/** The page of what was changed; nothing for something deleted. */
export function activityHref(i: ActivityItem): string | null {
  const program = i.bookingId ? `/programs/${i.bookingId}` : null;
  if (i.verb === "deleted") return i.entityType === "booking" ? null : program;
  switch (i.entityType) {
    case "booking": return program;
    case "client": return `/clients/${i.entityId}`;
    case "quote": return `/quotes?view=${i.entityId}`;
    case "invoice": return `/invoices?open=${i.entityId}`;
    case "contract": return `/contracts/${i.entityId}`;
    case "lead": return `/leads?open=${i.entityId}`;
    case "member": return `/team/${i.entityId}`;
    case "payment": case "refund": return program ? `${program}?tab=money` : "/payments";
    case "entry": case "account": return "/accounts";
    case "salary": return "/team-pay?tab=salary";
    case "package": return "/packages";
    case "gear": return "/equipment";
    default: return program;
  }
}
export const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
/** A change's day comes as 2026-12-22: shown like every other date. */
export const shown = (v?: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? fmtDate(`${v}T00:00:00`) : v || "empty");
