"use client";

/** Pieces every notice view shares: the words (tiny markdown), the picture or made-up art, the kind chip. */
import { Fragment, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { kindOf, noticeDate, type Notice } from "@/lib/notices";

/** **bold** and https links inside one line. Nothing else becomes markup. */
function inline(line: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*(.+?)\*\*|\[([^\]]{1,120})\]\((https:\/\/[^\s)]{1,400})\)|(https:\/\/[^\s<)]{1,400})/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(line))) {
    if (m.index > last) out.push(line.slice(last, m.index));
    const k = `${key}-${i++}`;
    if (m[1]) out.push(<strong key={k} className="font-bold text-[#17151F]">{m[1]}</strong>);
    else {
      const href = m[3] ?? m[4];
      out.push(<a key={k} href={href} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#5B3FD0] underline underline-offset-2 break-words">{m[2] ?? m[4]}</a>);
    }
    last = m.index + m[0].length;
  }
  if (last < line.length) out.push(line.slice(last));
  return out;
}

/** The notice's details: paragraphs, "- " lists, bold, links. */
export function NoticeText({ text, className }: { text: string; className?: string }) {
  const blocks: ReactNode[] = [];
  let para: string[] = [];
  let list: string[] = [];
  const flushPara = () => {
    if (!para.length) return;
    const k = `p${blocks.length}`;
    const lines = para;
    blocks.push(<p key={k}>{lines.map((l, i) => <Fragment key={i}>{i > 0 && <br />}{inline(l, `${k}-${i}`)}</Fragment>)}</p>);
    para = [];
  };
  const flushList = () => {
    if (!list.length) return;
    const k = `l${blocks.length}`;
    const items = list;
    blocks.push(<ul key={k} className="list-disc pl-5 space-y-1">{items.map((l, i) => <li key={i}>{inline(l, `${k}-${i}`)}</li>)}</ul>);
    list = [];
  };
  for (const raw of text.replace(/\r\n?/g, "\n").split("\n")) {
    const item = /^\s*[-•]\s+(.*)$/.exec(raw);
    if (item) { flushPara(); list.push(item[1]); }
    else if (!raw.trim()) { flushPara(); flushList(); }
    else { flushList(); para.push(raw.trimEnd()); }
  }
  flushPara();
  flushList();
  return <div className={cn("space-y-3 text-[15px] leading-[1.6] text-[#4A4658]", className)}>{blocks}</div>;
}

export function KindChip({ n, className }: { n: Pick<Notice, "kind">; className?: string }) {
  const k = kindOf(n.kind);
  return (
    <span className={cn("inline-flex items-center h-6 px-2.5 rounded-full text-[12px] font-bold whitespace-nowrap", className)} style={{ background: k.chip, color: k.text }}>
      {k.label}
    </span>
  );
}

/**
 * The picture, or (with none) art made from the kind's colour, its icon and the title.
 * `size` "wide" sits beside the text on a computer; "top" sits above it.
 */
export function NoticeArt({ n, className, compact }: { n: Pick<Notice, "kind" | "title" | "imageUrl">; className?: string; compact?: boolean }) {
  const k = kindOf(n.kind);
  const Icon = k.icon;
  if (n.imageUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={n.imageUrl} alt="" className={cn("w-full h-full object-cover", className)} />
    );
  }
  return (
    <div aria-hidden="true" className={cn("relative overflow-hidden text-white flex flex-col justify-end", compact ? "p-3" : "p-6", className)} style={{ background: k.art }}>
      <span className={cn("absolute rounded-full border-white/15", compact ? "-right-6 -top-6 w-20 h-20 border-[14px]" : "-right-10 -top-10 w-44 h-44 border-[28px]")} />
      <span className={cn("absolute rounded-full bg-white/10", compact ? "hidden" : "right-10 bottom-8 w-16 h-16")} />
      <Icon className={cn("relative", compact ? "w-6 h-6" : "w-9 h-9 mb-3")} strokeWidth={2} />
      {!compact && <span className="relative text-[13px] font-bold opacity-90">{k.label}</span>}
      {!compact && <span className="relative text-[22px] leading-[1.2] font-extrabold tracking-[-0.01em] line-clamp-3">{n.title}</span>}
    </div>
  );
}

export function NoticeMeta({ n, extra }: { n: Notice; extra?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
      <KindChip n={n} />
      <span className="text-[13px] font-semibold text-[#6B6680]">From StuPanel · {noticeDate(n.startsAt)}</span>
      {!n.live && <span className="text-[12px] font-semibold text-[#9893A8]">Ended</span>}
      {extra}
    </div>
  );
}
