"use client";

import Link from "next/link";
import { ChevronRight, MailX } from "lucide-react";
import { cn } from "@/lib/utils";
import { problemOf, useEmailProblems } from "@/lib/email-problems";

/** Red line where a person's email is used: their last email did not arrive, and why. Nothing when all is well. */
export function EmailProblemNote({ email, className }: { email?: string | null; className?: string }) {
  const p = problemOf(useEmailProblems(), email);
  if (!p) return null;
  return (
    <Link href={`/email-problems?open=${p.id}`} className={cn("flex items-center gap-3 rounded-[16px] bg-[#FDECEF] px-4 py-3 text-left hover:bg-[#FBE0E5] transition-colors", className)}>
      <MailX className="w-5 h-5 text-[#C2304F] flex-shrink-0" aria-hidden="true" />
      <span className="flex-1 min-w-0">
        <span className="block text-[14px] font-bold text-[#6E1C2D]">Emails don&apos;t reach {p.address.length > 30 ? "this address" : <span className="break-all">{p.address}</span>}</span>
        <span className="block text-[13px] leading-snug text-[#6E1C2D]">{p.reasonText}. See what to do.</span>
      </span>
      <ChevronRight className="w-4 h-4 text-[#A3243F] flex-shrink-0" aria-hidden="true" />
    </Link>
  );
}
