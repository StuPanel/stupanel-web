"use client";

/**
 * An editor's sent version, watched inside StuPanel: the original files (full quality) play here, so the
 * studio never needs access to the Google account that holds them. Videos stream and can be skipped through.
 */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Download, ExternalLink, FileIcon, Film, ImageIcon, Loader2, X } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { useBackClose } from "@/lib/back-stack";
import { cn } from "@/lib/utils";

type WFile = { id: string; name: string; size: number; path: string; mimeType: string; q: string };

function size(n: number) {
  if (!n) return "";
  if (n < 1048576) return `${Math.max(1, Math.round(n / 1024))} KB`;
  if (n < 1073741824) return `${(n / 1048576).toFixed(1)} MB`;
  return `${(n / 1073741824).toFixed(2)} GB`;
}
const kind = (m: string) => (m.startsWith("video/") ? "video" : m.startsWith("image/") ? "image" : "other");

export function WatchWork({ bookingId, assignmentId, submissionId, title, driveLink, onClose }: {
  bookingId: string; assignmentId: string; submissionId: string; title: string;
  /** The Drive folder, for anyone who still wants it there. */
  driveLink?: string | null;
  onClose: () => void;
}) {
  const [files, setFiles] = useState<WFile[] | null>(null);
  const [err, setErr] = useState("");
  const [on, setOn] = useState(0);
  const [cantPlay, setCantPlay] = useState<string | null>(null);
  useBackClose(true, onClose);

  useEffect(() => {
    let live = true;
    apiFetch(`${API}/bookings/${bookingId}/editor-assignments/${assignmentId}/submissions/${submissionId}/files`)
      .then(async r => { const d = await r.json().catch(() => ({})); if (!live) return; if (!r.ok) { setErr(d?.message || "Couldn't open the files."); return; } setFiles(d.files ?? []); })
      .catch(() => live && setErr("Couldn't open the files. Check your internet and try again."));
    return () => { live = false; };
  }, [bookingId, assignmentId, submissionId]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  const f = files?.[on];
  const src = f ? `${API}/public/edited-watch/${submissionId}/${f.id}?${f.q}` : "";

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-[90] bg-[#0E0C14] text-white flex flex-col sp-fade-in">
      <header className="flex items-center gap-3 px-4 sm:px-6 h-16 flex-shrink-0 border-b border-white/10">
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-bold truncate">{title}</p>
          <p className="text-[12px] text-white/55 truncate">{files ? `${files.length} file${files.length === 1 ? "" : "s"} · original quality` : "Opening…"}</p>
        </div>
        {f && <a href={`${src}&dl=1`} className="h-10 px-4 rounded-full bg-white text-[#17151F] text-[13px] font-semibold inline-flex items-center gap-1.5 flex-shrink-0"><Download className="w-4 h-4" /><span className="hidden sm:inline">Download</span></a>}
        <button type="button" onClick={onClose} aria-label="Close" className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center flex-shrink-0"><X className="w-5 h-5" /></button>
      </header>

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
        {/* The file itself */}
        <div className="flex-1 min-h-0 flex items-center justify-center p-3 sm:p-6 bg-black">
          {err ? <p className="text-[14px] text-white/75 text-center max-w-sm">{err}</p>
            : !files ? <Loader2 className="w-7 h-7 animate-spin text-white/60" />
            : !f ? <p className="text-[14px] text-white/75">No files in this version.</p>
            : kind(f.mimeType) === "video" && cantPlay !== f.id ? (
              <video key={f.id} src={src} controls autoPlay playsInline preload="metadata" onError={() => setCantPlay(f.id)} className="max-w-full max-h-full rounded-lg bg-black" />
            ) : kind(f.mimeType) === "image" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={f.id} src={src} alt={f.name} className="max-w-full max-h-full object-contain rounded-lg" />
            ) : (
              <div className="text-center max-w-sm">
                <FileIcon className="w-10 h-10 mx-auto text-white/50" />
                <p className="mt-3 text-[15px] font-semibold break-all">{f.name}</p>
                <p className="mt-1 text-[13px] text-white/60">{cantPlay === f.id ? "This video format doesn't play in the browser. Download it to watch the original." : "This file can't be shown here. Download it to open it."}</p>
                <a href={`${src}&dl=1`} className="mt-4 h-11 px-5 rounded-full bg-white text-[#17151F] text-[14px] font-semibold inline-flex items-center gap-2"><Download className="w-4 h-4" />Download {size(f.size)}</a>
              </div>
            )}
        </div>

        {/* All files of this version (only when there is more than one) */}
        {files && files.length > 1 && (
          <aside className="lg:w-[300px] flex-shrink-0 max-h-[34vh] lg:max-h-none overflow-y-auto border-t lg:border-t-0 lg:border-l border-white/10 p-2">
            {files.map((x, i) => {
              const K = kind(x.mimeType) === "video" ? Film : kind(x.mimeType) === "image" ? ImageIcon : FileIcon;
              return (
                <button key={x.id} type="button" onClick={() => setOn(i)} aria-current={i === on ? "true" : undefined}
                  className={cn("w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors", i === on ? "bg-white/12" : "hover:bg-white/[.06]")}>
                  <K className="w-4 h-4 text-white/60 flex-shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-semibold truncate">{x.name}</span>
                    <span className="block text-[11.5px] text-white/50 truncate">{[x.path, size(x.size)].filter(Boolean).join(" · ")}</span>
                  </span>
                </button>
              );
            })}
          </aside>
        )}
      </div>

      {driveLink && (
        <div className="flex-shrink-0 px-4 py-2.5 border-t border-white/10 text-center">
          <a href={driveLink} target="_blank" rel="noopener noreferrer" className="text-[12px] text-white/50 hover:text-white/80 inline-flex items-center gap-1"><ExternalLink className="w-3 h-3" />Open in Google Drive instead (needs access to the studio&apos;s Drive account)</a>
        </div>
      )}
    </div>,
    document.body,
  );
}
