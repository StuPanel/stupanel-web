"use client";

import { HowToPay } from "@/components/pay-accounts/how-to-pay";
import { LinkFailed } from "@/components/public/link-failed";
import { use, useEffect, useState } from "react";
import { Receipt } from "lucide-react";
import { API_URL as API } from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import { PublicLoading, PublicMessage } from "@/components/public/public-shell";
import { withDefaults } from "@/components/invoice-doc/design";
import { DocViewer } from "@/components/invoice-doc/doc-viewer";
import { docDate } from "@/components/invoice-doc/invoice-document";
import { invoiceToDoc as toDoc } from "@/components/invoice-doc/to-doc";

/* eslint-disable @typescript-eslint/no-explicit-any */
export default function PublicInvoicePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [raw, setRaw] = useState<any>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    fetch(`${API}/public/invoices/${encodeURIComponent(token)}`)
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(setRaw)
      .catch(() => setError(true));
  }, [token]);

  if (error) return <LinkFailed kind="invoice" token={token}><PublicMessage icon={Receipt} title="Invoice not found" text="This invoice link isn't working. Please ask the studio for a new link." /></LinkFailed>;
  if (!raw) return <PublicLoading />;

  const data = toDoc(raw);
  const design = withDefaults(raw.company?.invoiceDesign);
  const title = data.kind === "quotation" ? "Quotation" : "Invoice";
  const receipts = (raw.payments ?? []).filter((p: any) => p.receiptToken);
  const share = `${title} ${data.number} from ${data.studio.name}` + (data.kind === "invoice" ? ` — total ${formatCurrency(data.total, data.currency)}, due ${formatCurrency(data.due, data.currency)}` : "");

  return (
    <DocViewer data={data} design={design} fileName={`${title}-${data.number}`} shareText={share} noBrand={!!raw.noBrand} backdrop={raw.backdrop}
      extra={(receipts.length > 0 || (data.kind === "invoice" && data.state !== "cancelled" && data.due > 0 && (raw.company?.payAccounts?.length ?? 0) > 0)) && (<div className="space-y-6">
        {/* Still due: how to pay, with the studio's QR codes and copy buttons (Settings → Payment accounts). */}
        {data.kind === "invoice" && data.state !== "cancelled" && data.due > 0 && (raw.company?.payAccounts?.length ?? 0) > 0 && <HowToPay accounts={raw.company.payAccounts} paid={{ source: "invoice", token, due: data.due, currency: data.currency, studioName: data.studio.name, studioPhone: raw.company?.phone }} />}
        {receipts.length > 0 && (
        <div className="bg-white rounded-[20px] shadow-[0_1px_2px_rgba(22,18,40,.05),0_8px_24px_rgba(22,18,40,.05)] overflow-hidden">
          <p className="px-5 pt-4 pb-2 text-[13px] font-bold text-[#4A4658]">Money receipts</p>
          {receipts.map((p: any) => (
            <a key={p.id} href={`/r/${p.receiptToken}`} className="flex items-center gap-3 px-5 py-3 border-t border-[#EEEBF4] hover:bg-[#F7F5FB]">
              <Receipt className="w-4 h-4 text-[#6B6680]" />
              <span className="font-semibold text-sm">{p.receiptNumber}</span>
              <span className="flex-1 text-xs text-[#6B6680]">{docDate(p.paymentDate)}</span>
              <span className="text-sm font-bold text-[#17754D]">{formatCurrency(Number(p.amount), data.currency)}</span>
            </a>
          ))}
        </div>
        )}
      </div>)} />
  );
}
