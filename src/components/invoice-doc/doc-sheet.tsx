"use client";

/**
 * The studio's in-app look at an invoice or quotation (Faisal 6-DEC-2026: Preview opened another tab).
 * It shows exactly what the client sees, in the studio's own design, with everything the studio
 * does with it next: Download PDF, Print, send on WhatsApp, copy the client's link.
 */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Copy, Download, ExternalLink, Loader2, MessageCircle, Printer, X } from "lucide-react";
import { API_URL as API } from "@/lib/api";
import { useBackClose } from "@/lib/back-stack";
import { waLink } from "@/lib/portal-session";
import { PAPER, paperColor, withDefaults, type InvoiceDesign } from "./design";
import { InvoiceDocument, type DocData } from "./invoice-document";
import { DesignFonts, ScaledBox } from "./scaled";
import { invoiceToDoc, receiptToDoc } from "./to-doc";
import { saveDocPdf } from "./pdf";

const STATE: Record<string, { label: string; tone: string }> = {
  paid: { label: "Paid", tone: "bg-[#E7F5EE] text-[#14613F]" },
  partly_paid: { label: "Partly paid", tone: "bg-[#FFF3E0] text-[#7A4800]" },
  unpaid: { label: "Unpaid", tone: "bg-[#FBF0DF] text-[#8F5410]" },
  overdue: { label: "Overdue", tone: "bg-[#FDECEF] text-[#9C2340]" },
  cancelled: { label: "Cancelled", tone: "bg-[#EEEDF2] text-[#4A4658]" },
};

export function DocSheet({ kind = "invoice", token, url: given, clientPhone, onClose }: {
  /** An invoice / quotation, or a money receipt */
  kind?: "invoice" | "receipt";
  /** Its public token */
  token: string;
  /** The client's link to it (default: this site's /inv/… or /r/…) */
  url?: string;
  clientPhone?: string | null;
  onClose: () => void;
}) {
  const [doc, setDoc] = useState<{ data: DocData; design: InvoiceDesign } | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const printRef = useRef<HTMLDivElement>(null);
  useBackClose(true, onClose);
  const url = given ?? `${typeof window !== "undefined" ? window.location.origin : ""}/${kind === "receipt" ? "r" : "inv"}/${token}`;

  useEffect(() => {
    let live = true;
    fetch(`${API}/public/${kind === "receipt" ? "receipts" : "invoices"}/${encodeURIComponent(token)}`)
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(raw => {
        if (!live) return;
        setDoc(kind === "receipt"
          ? { data: receiptToDoc(raw), design: withDefaults(raw.design) }
          : { data: invoiceToDoc(raw), design: withDefaults(raw.company?.invoiceDesign) });
      })
      .catch(() => live && setErr("Couldn't open it. Check your internet and try again."));
    return () => { live = false; };
  }, [token, kind]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    const html = document.documentElement;
    const before = html.style.overflow;
    html.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", k); html.style.overflow = before; };
  }, [onClose]);

  const d = doc?.data;
  const title = d?.kind === "quotation" ? "Quotation" : d?.kind === "receipt" ? "Money receipt" : "Invoice";
  const fileName = d ? `${title.replace(/\s+/g, "-")}-${d.number}` : "Document";
  const share = d
    ? `${title} ${d.number} from ${d.studio.name}${d.kind === "receipt" && d.receipt ? ` — received ${Number(d.receipt.amount).toLocaleString("en-IN")} ${d.currency}` : d.kind === "invoice" && d.due > 0 ? ` — still due ${d.due.toLocaleString("en-IN")} ${d.currency}` : ""}\n${url}`
    : url;
  const wa = waLink(clientPhone, share) ?? `https://wa.me/?text=${encodeURIComponent(share)}`;
  const st = d?.state ? STATE[d.state] : null;

  async function pdf() {
    const el = printRef.current?.firstElementChild as HTMLElement | null;
    if (!el || !doc) return;
    setBusy(true);
    try { if (!(await saveDocPdf(el, doc.design, fileName))) window.print(); } finally { setBusy(false); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* the link is shown below */ }
  }

  const btn = "h-10 px-4 rounded-full text-[13.5px] font-semibold inline-flex items-center gap-2 flex-shrink-0 transition-colors whitespace-nowrap";
  const paper = doc ? PAPER[doc.design.paper] : null;

  return createPortal(
    <>
      {doc && <DesignFonts fonts={[doc.design.font]} />}
      {paper && (
        <style>{`
          @media print {
            @page { size: ${paper.mm}; margin: 0; }
            html, body { background: ${paperColor(doc!.design)} !important; margin: 0 !important; overflow: visible !important; }
            body > *:not(.sp-doc-print) { display: none !important; }
            .sp-doc-print { display: block !important; position: static !important; left: 0 !important; }
          }
        `}</style>
      )}
      <div role="dialog" aria-modal="true" aria-label={d ? `${title} ${d.number}` : "Invoice"} className="fixed inset-0 z-[90] flex flex-col bg-[#EFEDF4] sp-fade-in">
        {/* Top: what it is, and close */}
        <header className="flex items-center gap-3 px-4 sm:px-6 h-16 flex-shrink-0 bg-white/90 backdrop-blur border-b border-[#E4E0EC]">
          <div className="min-w-0 flex-1">
            <p className="text-[16px] font-extrabold tracking-[-0.01em] text-[#17151F] truncate flex items-center gap-2">
              {d ? `${title} ${d.number}` : "Opening…"}
              {st && <span className={`px-2 py-0.5 rounded-full text-[11.5px] font-bold ${st.tone}`}>{st.label}</span>}
            </p>
            <p className="text-[12.5px] text-[#6B6680] truncate">{d ? `${d.client.name} · what the client sees` : " "}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="w-10 h-10 rounded-full bg-[#F1EFF6] hover:bg-[#E4E0EC] flex items-center justify-center flex-shrink-0"><X className="w-5 h-5 text-[#4A4658]" /></button>
        </header>

        {/* Actions: one row, scrolls sideways on a phone */}
        <div className="flex-shrink-0 bg-white/70 backdrop-blur border-b border-[#E4E0EC]">
          <div className="flex gap-2 overflow-x-auto px-4 sm:px-6 py-2.5 [scrollbar-width:none]">
            <button type="button" onClick={pdf} disabled={!doc || busy} className={`${btn} bg-[#17151F] text-white hover:bg-[#2B2838] disabled:opacity-50`}>
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}Download PDF
            </button>
            <a href={wa} target="_blank" rel="noopener noreferrer" className={`${btn} bg-[#1F8A5B] text-white hover:bg-[#18724A]`}><MessageCircle className="w-4 h-4" />Send on WhatsApp</a>
            <button type="button" onClick={() => window.print()} disabled={!doc} className={`${btn} bg-white ring-1 ring-[#E4E0EC] text-[#17151F] hover:bg-[#F7F5FB] disabled:opacity-50`}><Printer className="w-4 h-4" />Print</button>
            <button type="button" onClick={copy} className={`${btn} bg-white ring-1 ring-[#E4E0EC] text-[#17151F] hover:bg-[#F7F5FB]`}>
              {copied ? <Check className="w-4 h-4 text-[#1F8A5B]" /> : <Copy className="w-4 h-4" />}{copied ? "Copied" : "Copy link"}
            </button>
            <a href={url} target="_blank" rel="noopener noreferrer" className={`${btn} bg-white ring-1 ring-[#E4E0EC] text-[#17151F] hover:bg-[#F7F5FB]`}><ExternalLink className="w-4 h-4" />Open client page</a>
          </div>
        </div>

        {/* The document */}
        <div className="flex-1 min-h-0 overflow-y-auto px-3 py-5 sm:px-6 sm:py-8">
          {err ? <p className="text-center text-[14px] text-[#6B6680] mt-16">{err}</p>
            : !doc ? <div className="flex justify-center mt-24"><Loader2 className="w-7 h-7 animate-spin text-[#8A8599]" /></div>
            : (
              <div className="mx-auto animate-in fade-in slide-in-from-bottom-3 duration-500" style={{ maxWidth: Math.min(paper!.w, 860) }}>
                <div className="rounded-[6px] overflow-hidden shadow-[0_1px_2px_rgba(22,18,40,.06),0_24px_60px_-24px_rgba(40,28,96,.35)]">
                  <ScaledBox width={paper!.w}><InvoiceDocument data={doc.data} design={doc.design} /></ScaledBox>
                </div>
              </div>
            )}
        </div>
      </div>

      {/* Full-size copy for Print and PDF */}
      {doc && createPortal(
        <div ref={printRef} className="sp-doc-print" aria-hidden style={{ position: "fixed", left: -100000, top: 0 }}>
          <InvoiceDocument data={doc.data} design={doc.design} />
        </div>,
        document.body,
      )}
    </>,
    document.body,
  );
}
