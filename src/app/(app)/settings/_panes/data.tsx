"use client";

import { Hint } from "@/components/ui/hint";
import { useState } from "react";
import { Download, Loader2, Trash2 } from "lucide-react";
import { API_URL as API } from "@/lib/api";
import { useRecord } from "@/lib/use-section";
import { NotFresh, NotLoaded } from "@/components/ui/section-state";
import { DeleteDrawer, ExportDrawer, readStatus } from "@/components/studio-data/studio-data";
import { Group, Row } from "../_ui";

/** Settings → Your data: download everything, or delete the studio (owner only). */
export function DataPane() {
  const now = useRecord(`${API}/studio-data/status`, readStatus), status = now.data;
  const [open, setOpen] = useState<"" | "export" | "delete">("");
  /** After a file was made, a window that is opened next knows about it. */
  const close = () => { setOpen(""); now.soon(); };
  if (now.failed && now.status === 403) return <Group><Row label="Only the studio owner can download all the data or delete the studio." /></Group>;
  if (!status) return now.failed && !now.busy ? <Group><NotLoaded what="This did not load. Your data is as it was." onRetry={now.retry} /></Group> : <div role="status" aria-label="Loading" className="py-10 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-[#A29DB3]" /></div>;
  return (
    <>
      {now.failed && <NotFresh className="mb-4" what="This could not be read again. What you see is from before." onRetry={now.retry} busy={now.busy} />}
      <Group title="Download" note={<>One Excel file with everything: clients, programs, payments, invoices, quotes, team, gear, songs and settings.<Hint text="Passwords are never included." /></>}>
        <Row id="export" label="Download all your data" hint="Excel (.xlsx). Asks for your password; we email you each time the file is made.">
          <button type="button" onClick={() => setOpen("export")} className="h-10 px-4 rounded-full bg-[#1F8A5B] text-white text-[13px] font-semibold inline-flex items-center gap-1.5"><Download className="w-4 h-4" />Download</button>
        </Row>
      </Group>
      <Group title="Danger zone" note={`The studio closes when you confirm by email and everything is deleted for good after ${status.deleteAfterDays} days. Until then you can stop it.`}>
        <Row id="deleteStudio" label={<span className="text-[#C2304F]">Delete this studio</span>} hint="Removes the studio and all of its data from StuPanel.">
          <button type="button" onClick={() => setOpen("delete")} className="h-10 px-4 rounded-full bg-[#FDECEF] text-[#C2304F] text-[13px] font-semibold inline-flex items-center gap-1.5 hover:bg-[#C2304F] hover:text-white transition-colors"><Trash2 className="w-4 h-4" />Delete studio</button>
        </Row>
      </Group>
      {open === "export" && <ExportDrawer status={status} onClose={close} />}
      {open === "delete" && <DeleteDrawer status={status} onClose={close} />}
    </>
  );
}
