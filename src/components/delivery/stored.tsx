"use client";

/** Files kept in StuPanel's own storage: by folder, each one seen or saved straight from the storage. */
import { useState } from "react";
import { Download, File as FileIcon, FileArchive, FileImage, FileVideo } from "lucide-react";
import { cn } from "@/lib/utils";
import { bytesText, count } from "@/lib/delivery";
import { PILL } from "./kit";

export type StoredFile = { id: string; fileName: string; mimeType: string; fileSize: number; folderName: string | null; viewUrl: string | null; downloadUrl: string | null };
const FIRST = 12;
const iconOf = (t: string) => (t.startsWith("image/") ? FileImage : t.startsWith("video/") ? FileVideo : t.includes("zip") ? FileArchive : FileIcon);
/** A browser shows these itself; anything else can only be saved. */
const canSee = (t: string) => /^(image|video|audio)\//.test(t) || t === "application/pdf";

export function StoredFiles({ files, title, headClass }: { files: StoredFile[]; title: string; headClass: string }) {
  const [all, setAll] = useState<string[]>([]);
  if (!files.length) return null;
  const folders = new Map<string, StoredFile[]>();
  for (const f of files) { const k = f.folderName ?? ""; if (!folders.has(k)) folders.set(k, []); folders.get(k)!.push(f); }
  // Files outside a folder come last.
  const groups = [...folders].sort(([a], [b]) => Number(!a) - Number(!b));
  // By name, as in the photo albums (IMG_2 before IMG_10).
  for (const [, l] of groups) l.sort((a, b) => a.fileName.localeCompare(b.fileName, undefined, { numeric: true }));
  return (
    <section aria-label={title} className="space-y-4 sm:space-y-5">
      <h2 className={headClass}>{title}</h2>
      {groups.map(([folder, list]) => {
        const shown = all.includes(folder) ? list : list.slice(0, FIRST);
        return (
          <div key={folder || "-"} className="space-y-2.5">
            {(folder || groups.length > 1) && <h3 className="px-1 flex items-baseline justify-between gap-3"><span className="min-w-0 text-[16px] font-bold text-[#0F2E2A] [overflow-wrap:anywhere]">{folder || "Other files"}</span><span className="text-[13px] font-medium text-[#4A6762] tabular-nums whitespace-nowrap">{count(list.length, "file")}</span></h3>}
            <ul className="bg-white rounded-[24px] divide-y divide-[#E8EFED] shadow-[0_1px_2px_rgba(15,46,42,.05)] overflow-hidden">
              {shown.map(f => {
                const Icon = iconOf(f.mimeType), see = f.viewUrl && canSee(f.mimeType) ? f.viewUrl : null, save = f.downloadUrl ?? f.viewUrl;
                const inside = <>
                  <span className="w-11 h-11 rounded-[14px] bg-[#E3F4EE] text-[#0B7F60] flex items-center justify-center flex-shrink-0"><Icon className="w-5 h-5" aria-hidden="true" /></span>
                  <span className="flex-1 min-w-0"><span className="block text-[15px] font-bold text-[#0F2E2A] leading-snug line-clamp-2 [overflow-wrap:anywhere]">{f.fileName}</span><span className="block text-[13px] text-[#4A6762] tabular-nums">{bytesText(f.fileSize)}{see ? ". Tap to see it" : ""}</span></span>
                </>;
                const row = "flex-1 min-w-0 pl-4 py-3 flex items-center gap-3.5";
                return (
                  <li key={f.id} className="pr-4 flex items-center gap-3 hover:bg-[#F7FAF9] transition-colors">
                    {see ? <a href={see} target="_blank" rel="noopener noreferrer" className={row}>{inside}</a> : <span className={row}>{inside}</span>}
                    {save && <a href={save} aria-label={`Save ${f.fileName}`} className="w-11 h-11 rounded-full bg-[#EEF4F2] hover:bg-[#E3F4EE] text-[#0F2E2A] flex items-center justify-center flex-shrink-0"><Download className="w-[18px] h-[18px]" aria-hidden="true" /></a>}
                  </li>
                );
              })}
            </ul>
            {shown.length < list.length && <button type="button" onClick={() => setAll(a => [...a, folder])} className={cn(PILL, "h-12 px-6 text-[15px] bg-white hover:bg-[#EEF4F2] text-[#0F2E2A] shadow-[0_1px_2px_rgba(15,46,42,.08)]")}>Show all {list.length} files</button>}
          </div>
        );
      })}
    </section>
  );
}
