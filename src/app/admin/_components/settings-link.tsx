"use client";

/** The way from a page to its settings. Settings live only in Settings; a page never has a second copy of them. */
import Link from "next/link";
import { Settings } from "lucide-react";
import { mayOpen } from "@/lib/admin-menu";
import { getPlatformUser } from "@/lib/platform-api";

export function SettingsLink({ href }: { href: string }) {
  if (!mayOpen(getPlatformUser(), href)) return null;
  return (
    <Link href={href} className="h-9 px-3.5 rounded-lg border border-slate-600 text-slate-200 hover:bg-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap">
      <Settings className="w-3.5 h-3.5" />Settings
    </Link>
  );
}
