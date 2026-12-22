"use client";
/**
 * "Where did this client / program come from?" — one quiet line under the name on the client and program pages.
 * Shows who referred (team member, client or someone else, with a link) or the source picked on the client form
 * (Facebook, Walk-in…). Nothing at all when the client was simply added ("Other" or no source).
 */
import Link from "next/link";
import { Handshake } from "lucide-react";
import { CLIENT_SOURCES } from "@/components/client-form-fields";
import { KindChip, type Referrer } from "@/components/ui/referrer-picker";
import { cn } from "@/lib/utils";

export function referrerHref(r: Pick<Referrer, "kind" | "userId" | "clientId">) {
  return r.kind === "member" && r.userId ? `/team/${r.userId}` : r.kind === "client" && r.clientId ? `/clients/${r.clientId}` : null;
}

export function CameThrough({ referrer, legacyName, source, lead = "", className }: {
  /** Who referred (referrers row). */
  referrer?: Referrer | null;
  /** Older clients: a name typed before referrers existed. */
  legacyName?: string | null;
  /** The client form's "Where did they come from?" value. */
  source?: string | null;
  /** Put before the line, e.g. "Client " on a program that has no referrer of its own. */
  lead?: string;
  className?: string;
}) {
  const src = source && source !== "other" && source !== "referral" ? CLIENT_SOURCES.find(s => s.value === source) : undefined;
  const name = referrer?.name || legacyName?.trim();
  if (!name && !src) return null;
  const Icon = name ? Handshake : src!.icon;
  const href = referrer ? referrerHref(referrer) : null;
  const tone = lead ? "text-[#6B6680]" : "text-[#4A4658]";
  return (
    <div className={cn("flex items-center gap-2 min-w-0 text-[13px] lg:justify-center", tone, className)}>
      <Icon className="w-4 h-4 flex-shrink-0 text-[#8A8599]" aria-hidden />
      {name ? (
        <span className="min-w-0 inline-flex items-center gap-1.5 flex-wrap">
          <span>{lead ? `${lead}referred by` : "Referred by"}</span>
          {href ? <Link href={href} className="font-semibold text-[#5B3FD0] hover:underline truncate max-w-[180px]">{name}</Link>
            : <span className="font-semibold text-[#17151F] truncate max-w-[180px]">{name}</span>}
          {referrer && <KindChip kind={referrer.kind} />}
          {src && <span className="text-[#8A8599]">· {src.label}</span>}
        </span>
      ) : (
        src!.value === "walk_in"
          ? <span>{lead ? `${lead}walked in` : "Walked in"} <span className="text-[#8A8599]">(came to the studio)</span></span>
          : <span>{lead ? `${lead}came from` : "Came from"} <span className="font-semibold text-[#17151F]">{src!.label}</span></span>
      )}
    </div>
  );
}
