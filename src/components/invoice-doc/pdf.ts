/**
 * Save a full-size document (invoice, receipt, statement) as a PDF on the studio's paper size.
 * Long documents continue on more pages, broken where print breaks them: between sections and rows
 * (elements marked data-keep), never through a line, with a margin at the top of each later page.
 * Returns false when the browser couldn't make it.
 */
import { PAPER, paperColor, type InvoiceDesign } from "./design";

const SCALE = 2;

export async function saveDocPdf(el: HTMLElement, design: InvoiceDesign, fileName: string, background?: string): Promise<boolean> {
  const paper = PAPER[design.paper];
  // The part of a page the document doesn't reach is filled with the paper colour, not left white.
  const bg = background ?? paperColor(design);
  try {
    await document.fonts?.ready;
    const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas-pro"), import("jspdf")]);
    const canvas = await html2canvas(el, {
      // Drawn on the paper colour, so no see-through edge turns into a grey line in the JPEG.
      scale: SCALE, useCORS: true, backgroundColor: bg,
      // html2canvas spaces words wrongly with tabular figures on ("21  Dec", "INV- 1042"): the PDF copy
      // uses normal figures. Only the throw-away copy it draws from is changed, never the page.
      onclone: (_doc, copy) => {
        for (const n of [copy, ...Array.from(copy.querySelectorAll<HTMLElement>("*"))]) n.style.fontFeatureSettings = "normal";
      },
    });

    // Everything below is in CSS px of the document; px → pt is × 0.75.
    const fullPx = canvas.height / SCALE;
    const pagePx = paper.h ?? fullPx;
    const pad = paper.pad;
    const box = el.getBoundingClientRect();
    const ratio = box.height > 0 ? fullPx / box.height : 1;
    // Where a page may end: the top or bottom edge of a section or a row.
    const cuts = Array.from(new Set(Array.from(el.querySelectorAll<HTMLElement>("[data-keep]")).flatMap(n => {
      const r = n.getBoundingClientRect();
      return [Math.round((r.top - box.top) * ratio), Math.round((r.bottom - box.top) * ratio)];
    }))).sort((a, b) => a - b);

    // A table that goes on to the next page gets its heading row again at the top there, as print does.
    const tables = Array.from(el.querySelectorAll<HTMLElement>("table")).map(t => {
      const head = t.querySelector("thead")?.getBoundingClientRect();
      const r = t.getBoundingClientRect();
      return head ? { headTop: (head.top - box.top) * ratio, headBottom: (head.bottom - box.top) * ratio, bottom: (r.bottom - box.top) * ratio } : null;
    }).filter(Boolean) as { headTop: number; headBottom: number; bottom: number }[];
    const headImg = (t: (typeof tables)[number]) => {
      const c = document.createElement("canvas");
      c.width = canvas.width; c.height = Math.max(1, Math.round((t.headBottom - t.headTop) * SCALE));
      c.getContext("2d")!.drawImage(canvas, 0, Math.round(t.headTop * SCALE), canvas.width, c.height, 0, 0, c.width, c.height);
      return c.toDataURL("image/jpeg", 0.92);
    };

    const pt = (px: number) => px * 0.75;
    const wPt = pt(paper.w);
    const pdf = new jsPDF({ unit: "pt", format: [wPt, Math.max(pt(pagePx), 10)], orientation: "portrait" });
    const img = canvas.toDataURL("image/jpeg", 0.92);
    let y = 0;
    for (let page = 0; y < fullPx - 1; page++) {
      const margin = page > 0 ? pad : 0; // the document's own top padding is on page 1 only
      const table = page > 0 ? tables.find(t => y >= t.headBottom - 0.5 && y < t.bottom - 1) : undefined;
      const headH = table ? table.headBottom - table.headTop : 0;
      const top = margin + headH;
      const room = pagePx - top;
      let end: number;
      if (fullPx - y <= room + 0.5) end = fullPx;
      else {
        const limit = y + room - pad;
        end = cuts.filter(c => c > y + room * 0.4 && c <= limit).pop() ?? limit;
      }
      if (page > 0) pdf.addPage([wPt, pt(pagePx)], "portrait");
      pdf.setFillColor(bg);
      pdf.rect(0, 0, wPt, pt(pagePx), "F");
      pdf.addImage(img, "JPEG", 0, pt(top - y), wPt, pt(fullPx));
      // Cover what belongs to the pages before and after this one.
      if (top > 0) pdf.rect(0, 0, wPt, pt(top), "F");
      if (table) pdf.addImage(headImg(table), "JPEG", 0, pt(margin), wPt, pt(headH));
      const bottom = top + (end - y);
      if (bottom < pagePx) pdf.rect(0, pt(bottom), wPt, pt(pagePx - bottom) + 1, "F");
      y = end;
    }
    pdf.save(`${fileName}.pdf`);
    return true;
  } catch {
    return false;
  }
}
