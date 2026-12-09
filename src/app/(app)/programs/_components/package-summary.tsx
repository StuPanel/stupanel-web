"use client";

/**
 * What a package includes, in one small sheet (Faisal 2-DEC-2026): days, team (how many photographers,
 * cinematographers…), what the client gets and delivery. Opened from the small button under Package
 * on the New program form, so the form itself stays short.
 */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Camera, Video, Plane, UserRound, CalendarDays, Clock, Image as ImageIcon, Film, Clapperboard, HardDrive, Sparkles, X } from "lucide-react";
import { Tile, type TileColor } from "@/components/ui/apple";
import { formatCurrency } from "@/lib/format";
import { useBackClose } from "@/lib/back-stack";
import { cn } from "@/lib/utils";
import type { Package } from "./types";

const ROLES: { role: string; one: string; many: string; icon: typeof Camera; color: TileColor }[] = [
  { role: "photographer", one: "Photographer", many: "Photographers", icon: Camera, color: "violet" },
  { role: "cinematographer", one: "Cinematographer", many: "Cinematographers", icon: Video, color: "blue" },
  { role: "drone_pilot", one: "Drone pilot", many: "Drone pilots", icon: Plane, color: "teal" },
  { role: "assistant", one: "Assistant", many: "Assistants", icon: UserRound, color: "orchid" },
];
const LEVEL: Record<string, string> = { junior: "Junior", associate: "Associate", senior: "Senior", lead: "Lead", top_senior: "Top senior" };
const DELIVERY: Record<string, string> = { google_drive: "Google Drive", pendrive: "Pen drive", both: "Google Drive and pen drive", other: "Other" };

/** Who works the package: one row per role, with the count and the levels asked for. */
function team(p: Package) {
  const list = Array.isArray(p.staffing) ? p.staffing : [];
  return ROLES.map(r => {
    const rows = list.filter(s => s?.role === r.role);
    const count = rows.reduce((n, s) => n + (Number(s.count) || 0), 0);
    const levels = rows.filter(s => s.level).map(s => `${Number(s.count) > 1 ? `${s.count} ` : ""}${LEVEL[s.level!] ?? s.level}`);
    return { ...r, count, levels };
  }).filter(r => r.count > 0);
}

function length(p: Package) {
  if (p.durationUnit === "days" && p.durationDays) return `${p.durationDays} day${p.durationDays > 1 ? "s" : ""}`;
  const h = Number(p.durationHours);
  if (h) return `${h % 1 ? h : Math.round(h)} hour${h === 1 ? "" : "s"}`;
  return null;
}

export function PackageSummary({ pkg, dayName, onClose }: { pkg: Package; dayName: (v: string) => string; onClose: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const box = useRef<HTMLElement>(null);
  const close = () => { setLeaving(true); setTimeout(onClose, 240); };
  useBackClose(!leaving, close);
  useEffect(() => {
    box.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const people = team(pkg);
  const days = (pkg.eventTypesIncluded ?? []).map(dayName).filter(Boolean);
  const len = length(pkg);
  const gets = [
    pkg.photoEditAll ? { icon: ImageIcon, color: "violet" as TileColor, text: "All photos edited" }
      : pkg.photoEditCount ? { icon: ImageIcon, color: "violet" as TileColor, text: `${pkg.photoEditCount} edited photos` } : null,
    pkg.trailerCount ? { icon: Clapperboard, color: "blue" as TileColor, text: `${pkg.trailerCount} trailer${pkg.trailerCount > 1 ? "s" : ""}` } : null,
    pkg.fullVideoCount ? { icon: Film, color: "teal" as TileColor, text: `${pkg.fullVideoCount} full video${pkg.fullVideoCount > 1 ? "s" : ""}` } : null,
  ].filter(Boolean) as { icon: typeof Camera; color: TileColor; text: string }[];
  const delivery = [pkg.deliveryMethod ? DELIVERY[pkg.deliveryMethod] ?? pkg.deliveryMethod : null, pkg.deliveryDays ? `in ${pkg.deliveryDays} days` : null].filter(Boolean).join(", ");
  const nothing = !people.length && !days.length && !len && !gets.length && !delivery && !pkg.ritualsIncluded?.length;
  let n = 0; const delay = () => ({ animationDelay: `${120 + (n++) * 55}ms` });

  // On the body, so the form drawer (it has its own transform) does not clip it.
  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-end md:items-center justify-center" role="presentation">
      <div onClick={close} aria-hidden="true" className={cn("absolute inset-0 bg-[#16141D]/45 backdrop-blur-[4px] transition-opacity duration-300", leaving ? "opacity-0" : "sp-nudge-fade")} />
      <section ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="pkg-sum-title"
        className={cn("outline-none relative w-full md:w-[460px] md:mx-4 max-h-[86dvh] flex flex-col overflow-hidden rounded-t-[26px] md:rounded-[26px] bg-[#F6F4FA] shadow-[0_40px_90px_-30px_rgba(22,20,29,.6)]",
          leaving ? "sp-nudge-out" : "sp-nudge-in")}>
        <div className="relative overflow-hidden bg-[#16141D] text-white px-5 pt-7 pb-5">
          <span aria-hidden="true" className="sp-drift pointer-events-none absolute -right-24 -top-32 w-[300px] h-[300px] rounded-full"
            style={{ background: "radial-gradient(circle, rgba(233,194,122,.32), rgba(125,92,239,.22) 45%, transparent 70%)" }} />
          <span aria-hidden="true" className="md:hidden absolute top-2.5 left-1/2 -translate-x-1/2 w-10 h-1 rounded-full bg-white/25" />
          <button type="button" onClick={close} aria-label="Close" className="absolute right-3 top-3 w-10 h-10 rounded-full hover:bg-white/10 flex items-center justify-center text-white/80"><X className="w-5 h-5" /></button>
          <p className="relative text-[12.5px] font-semibold text-white/60">{pkg.category || "Package"}</p>
          <h2 id="pkg-sum-title" className="relative text-[22px] font-extrabold tracking-[-0.02em] leading-tight pr-10 mt-0.5">{pkg.name}</h2>
          <div className="relative mt-3 flex flex-wrap items-center gap-2">
            {!!pkg.basePrice && <span className="h-8 px-3 rounded-full bg-[#E9C27A] text-[#16141D] text-[14px] font-extrabold inline-flex items-center tabular-nums">{formatCurrency(pkg.basePrice, pkg.currency)}</span>}
            {len && <span className="h-8 px-3 rounded-full bg-white/10 text-[13px] font-semibold inline-flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" />{len}</span>}
            {days.length > 0 && !(pkg.durationUnit === "days" && len) && <span className="h-8 px-3 rounded-full bg-white/10 text-[13px] font-semibold inline-flex items-center gap-1.5"><CalendarDays className="w-3.5 h-3.5" />{days.length} day{days.length > 1 ? "s" : ""}</span>}
          </div>
        </div>

        <div className="overflow-y-auto px-4 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4">
          {people.length > 0 && (
            <div className="sp-rise" style={delay()}>
              <p className="text-[12.5px] font-bold text-[#8A8599] px-1 pb-2">Team</p>
              <div className="grid grid-cols-2 gap-2">
                {people.map(r => (
                  <div key={r.role} className="bg-white rounded-[16px] p-3 flex items-center gap-3 shadow-[0_1px_2px_rgba(22,18,40,.06)]">
                    <Tile icon={r.icon} color={r.color} size={38} />
                    <div className="min-w-0">
                      <p className="text-[20px] font-extrabold text-[#17151F] leading-none tabular-nums">{r.count}</p>
                      <p className="text-[12.5px] text-[#4A4658] mt-1 leading-tight">{r.count > 1 ? r.many : r.one}</p>
                      {r.levels.length > 0 && <p className="text-[11.5px] text-[#8A8599] truncate">{r.levels.join(", ")}</p>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {days.length > 0 && (
            <div className="sp-rise" style={delay()}>
              <p className="text-[12.5px] font-bold text-[#8A8599] px-1 pb-2">Days covered</p>
              <div className="flex flex-wrap gap-1.5">
                {days.map((d, i) => <span key={d + i} className="h-8 px-3 rounded-full bg-white text-[13px] font-semibold text-[#17151F] inline-flex items-center shadow-[0_1px_2px_rgba(22,18,40,.06)]">{d}</span>)}
              </div>
            </div>
          )}

          {gets.length > 0 && (
            <div className="sp-rise" style={delay()}>
              <p className="text-[12.5px] font-bold text-[#8A8599] px-1 pb-2">Client gets</p>
              <div className="bg-white rounded-[16px] divide-y divide-[#F0EDF6] shadow-[0_1px_2px_rgba(22,18,40,.06)]">
                {gets.map(g => <div key={g.text} className="flex items-center gap-3 px-3 py-2.5"><Tile icon={g.icon} color={g.color} size={32} /><span className="text-[14px] font-semibold text-[#17151F]">{g.text}</span></div>)}
              </div>
            </div>
          )}

          {(pkg.ritualsIncluded?.length ?? 0) > 0 && (
            <div className="sp-rise" style={delay()}>
              <p className="text-[12.5px] font-bold text-[#8A8599] px-1 pb-2">Rituals</p>
              <p className="text-[13.5px] text-[#4A4658] px-1 leading-relaxed">{pkg.ritualsIncluded!.join(", ")}</p>
            </div>
          )}

          {delivery && (
            <div className="sp-rise bg-white rounded-[16px] px-3 py-2.5 flex items-center gap-3 shadow-[0_1px_2px_rgba(22,18,40,.06)]" style={delay()}>
              <Tile icon={HardDrive} color="green" size={32} />
              <span className="text-[13.5px] text-[#4A4658]"><b className="text-[#17151F]">Delivery:</b> {delivery}</span>
            </div>
          )}

          {nothing && (
            <div className="sp-rise text-center py-6" style={delay()}>
              <Sparkles className="w-6 h-6 text-[#7D5CEF] mx-auto" />
              <p className="text-[14px] text-[#4A4658] mt-2">No details added to this package yet.</p>
              <p className="text-[12.5px] text-[#8A8599] mt-0.5">Add the team and days in Packages.</p>
            </div>
          )}

          <button type="button" onClick={close} className="w-full h-12 rounded-full bg-[#16141D] text-white text-[15px] font-bold active:scale-[.98] transition-transform">Done</button>
        </div>
      </section>
    </div>,
    document.body,
  );
}
