"use client";

/** Settings → Support desk: who takes tickets, answer times, sharing out and closing. */
import { useRouter } from "next/navigation";
import { can, getPlatformUser } from "@/lib/platform-api";
import { Page } from "../../_components/staff-kit";
import { TeamTab } from "../../support/manage";

export default function SupportSettingsPage() {
  const router = useRouter();
  return (
    <Page title="Support desk" sub="Who takes tickets, how fast to answer, and when tickets close">
      <TeamTab settings manage={can(getPlatformUser(), "support.manage")} onPerson={id => router.push(`/admin/support?person=${id}&view=todo`)} />
    </Page>
  );
}
