"use client";

import { Check, ChevronRight, Folder, Link2, Lock, Plus, Send } from "lucide-react";
import { DateBox, Tile } from "@/components/ui/apple";
import { cn } from "@/lib/utils";
import { DEL_STATUS, fmtDate } from "./constants";
import type { Booking } from "./types";
import { formatCurrency } from "@/lib/format";

/**
 * One program in the Delivery list. It answers three things at a glance: what is already added for the
 * client, whether a due amount keeps the downloads locked, and what to do next. Tap anywhere to open it.
 */
export function DeliveryCard({ b, onEdit }: { b: Booking; onEdit: () => void }) {
  const cfg = DEL_STATUS[b.status] ?? DEL_STATUS.confirmed;
  const due = Math.max(0, Number(b.grandTotal) - Number(b.paidAmount));
  const links = b.deliveryLinks?.filter(l => l.url) ?? (b.deliveryLink ? [{ id: "legacy", title: "Delivery link", url: b.deliveryLink }] : []);
  const added: { key: string; icon: typeof Folder; color: string; label: string }[] = [
    ...(b.driveFolderUrl ? [{ key: "drive", icon: Folder, color: "green", label: "Google Drive" }] : []),
    ...links.slice(0, 2).map(l => ({ key: l.id, icon: Link2, color: "blue", label: l.title || "Link" })),
  ];
  const more = links.length - Math.min(2, links.length);
  const count = (b.driveFolderUrl ? 1 : 0) + links.length;
  const sent = b.status === "delivered" || b.status === "completed";
  const ready = b.status === "ready_for_delivery";
  const next = sent ? (b.deliveryDate ? `Sent ${fmtDate(b.deliveryDate)}` : "Sent") : ready && count > 0 ? "Send to client" : "Add files";

  return (
    <div role="button" tabIndex={0} onClick={onEdit} onKeyDown={e => { if (e.key === "Enter") onEdit(); }}
      className="flex items-center gap-3 px-4 sm:px-5 py-3.5 min-h-[76px] cursor-pointer hover:bg-[#F7F5FB] transition-colors focus:outline-none focus-visible:bg-[#F7F5FB]">
      <DateBox date={b.eventDate} />
      <div className="flex-1 min-w-0">
        <p className="text-[15px] font-semibold text-[#17151F] truncate">{b.eventName ?? b.bookingNumber}</p>
        <p className="text-[13px] text-[#6B6680] truncate mt-0.5">
          {b.client.firstName} {b.client.lastName ?? ""}<span className="md:hidden"> · {cfg.label}</span>
        </p>
        {/* Phone: one short line with what is added and whether it is locked */}
        <p className="md:hidden text-[12.5px] mt-1 truncate">
          {count > 0 ? <span className="text-[#17694A] font-semibold">{count} added</span> : <span className="text-[#6B6680]">Nothing added yet</span>}
          {due > 0 && <span className="text-[#8A5A00] font-semibold"> · locked, {formatCurrency(due, b.currency)} due</span>}
        </p>
      </div>

      {/* Computer: what is added, as small tags */}
      <div className="hidden md:flex items-center gap-1.5 flex-shrink min-w-0">
        {count === 0 ? <span className="text-[13px] text-[#6B6680] whitespace-nowrap">Nothing added yet</span> : (
          <>
            {added.map(a => (
              <span key={a.key} className="h-8 pl-1.5 pr-3 rounded-full bg-[#F5F3FA] inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#4A4658] min-w-0">
                <Tile icon={a.icon} color={a.color} size={22} /><span className="truncate max-w-[130px]">{a.label}</span>
              </span>
            ))}
            {more > 0 && <span className="text-[12.5px] font-semibold text-[#6B6680] whitespace-nowrap">+{more}</span>}
          </>
        )}
      </div>
      {due > 0 && (
        <span className="hidden lg:inline-flex h-7 px-2.5 rounded-full bg-[#FFF3DC] text-[#8A5A00] text-[12px] font-bold items-center gap-1 flex-shrink-0 whitespace-nowrap">
          <Lock className="w-3 h-3" />{formatCurrency(due, b.currency)} due
        </span>
      )}
      <span className={cn("hidden md:inline-flex h-7 px-2.5 rounded-full text-[12px] font-bold items-center whitespace-nowrap flex-shrink-0", cfg.badge)}>{cfg.label}</span>
      <span className={cn("hidden md:inline-flex h-10 px-4 rounded-full text-[13.5px] font-semibold items-center justify-center gap-1.5 flex-shrink-0 w-[152px] whitespace-nowrap",
        next === "Send to client" ? "bg-[#7D5CEF] text-white" : sent ? "text-[#17694A]" : "bg-[#F5F3FA] text-[#17151F]")}>
        {next === "Send to client" ? <Send className="w-4 h-4" /> : sent ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}{next}
      </span>
      <ChevronRight className="md:hidden w-4 h-4 text-[#B5B0C4] flex-shrink-0" aria-hidden />
    </div>
  );
}
