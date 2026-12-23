"use client";

import { use, useEffect, useState } from "react";
import { FileText } from "lucide-react";
import { LinkFailed } from "@/components/public/link-failed";
import { API_URL as API } from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import { PublicLoading, PublicMessage } from "@/components/public/public-shell";
import { withDefaults } from "@/components/invoice-doc/design";
import { DocViewer } from "@/components/invoice-doc/doc-viewer";
import { receiptToDoc as toDoc } from "@/components/invoice-doc/to-doc";

/* eslint-disable @typescript-eslint/no-explicit-any */
export default function PublicReceiptPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [raw, setRaw] = useState<any>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    fetch(`${API}/public/receipts/${encodeURIComponent(token)}`)
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(setRaw)
      .catch(() => setError(true));
  }, [token]);

  if (error) return <LinkFailed kind="receipt" token={token}><PublicMessage icon={FileText} title="Receipt not found" text="This receipt isn't available. It may have been cancelled and replaced — please ask the studio for the new one." /></LinkFailed>;
  if (!raw) return <PublicLoading />;

  const data = toDoc(raw);
  const design = withDefaults(raw.design);
  const share = `Money receipt ${data.number} from ${data.studio.name} — received ${formatCurrency(Number(raw.amount), data.currency)}`;
  return (
    <DocViewer data={data} design={design} fileName={`Receipt-${data.number}`} shareText={share} noBrand={!!raw.noBrand} backdrop={raw.backdrop}
      extra={raw.invoice?.publicToken && (
        <a href={`/inv/${raw.invoice.publicToken}`} className="flex items-center justify-center gap-2 h-11 rounded-full bg-white text-sm font-semibold text-[#17151F] shadow-[0_1px_2px_rgba(22,18,40,.06)]">
          <FileText className="w-4 h-4" />See the full invoice {raw.invoice.number}
        </a>
      )} />
  );
}
