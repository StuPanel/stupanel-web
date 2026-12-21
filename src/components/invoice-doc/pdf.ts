/**
 * Save a full-size document (invoice, receipt, statement) as a PDF on the studio's paper size.
 * Long documents continue on more pages. Returns false when the browser couldn't make it.
 */
import { PAPER, paperColor, type InvoiceDesign } from "./design";

export async function saveDocPdf(el: HTMLElement, design: InvoiceDesign, fileName: string, background?: string): Promise<boolean> {
  const paper = PAPER[design.paper];
  // The part of a page the document doesn't reach is filled with the paper colour, not left white.
  const bg = background ?? paperColor(design);
  try {
    await document.fonts?.ready;
    const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas-pro"), import("jspdf")]);
    const canvas = await html2canvas(el, { scale: 2, useCORS: true, backgroundColor: null });
    const wPt = paper.w * 0.75; // px → pt
    const fullH = canvas.height / 2 * 0.75;
    const pageH = paper.h ? paper.h * 0.75 : fullH;
    const pdf = new jsPDF({ unit: "pt", format: [wPt, Math.max(pageH, 10)], orientation: "portrait" });
    const img = canvas.toDataURL("image/jpeg", 0.92);
    let y = 0;
    for (let page = 0; y < fullH - 1; page++) {
      if (page > 0) pdf.addPage([wPt, pageH], "portrait");
      pdf.setFillColor(bg);
      pdf.rect(0, 0, wPt, pageH, "F");
      pdf.addImage(img, "JPEG", 0, -y, wPt, fullH);
      y += pageH;
    }
    pdf.save(`${fileName}.pdf`);
    return true;
  } catch {
    return false;
  }
}
