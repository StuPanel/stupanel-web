"use client";

/**
 * Editing on the New program form, in order (Faisal 2-DEC-2026): Photo editing shows once the program has
 * photography (a photographer on a day or in the package), Video editing once it has video. Each opens a
 * short list: the studio's editors first, then the photographers or cinematographers on this program,
 * then the rest. Optional: editors can be chosen later from the program.
 */
import { useState } from "react";
import { Check, ChevronDown, Film, Image as ImageIcon } from "lucide-react";
import { Tile } from "@/components/ui/apple";
import { cn } from "@/lib/utils";
import { OwnerMark } from "@/components/owner-mark";
import type { EditorDraft, EventDay, Package, TeamMember } from "./types";

type Kind = "photo_editor" | "video_editor";
const KINDS: Record<Kind, { title: string; shooter: string[]; editorsLabel: string; onLabel: string; otherLabel: string; icon: typeof Film; color: "violet" | "blue"; deliverables: string[] }> = {
  photo_editor: { title: "Photo editing", shooter: ["photographer"], editorsLabel: "Photo editors", onLabel: "Photographers on this program", otherLabel: "Other photographers", icon: ImageIcon, color: "violet", deliverables: ["photo_delivery"] },
  video_editor: { title: "Video editing", shooter: ["cinematographer", "drone_pilot"], editorsLabel: "Video editors", onLabel: "Cinematographers on this program", otherLabel: "Other cinematographers", icon: Film, color: "blue", deliverables: ["teaser", "highlight_video"] },
};
const name = (m: TeamMember) => `${m.firstName} ${m.lastName ?? ""}`.trim();

export function EditingPicker({ team, days, pkg, editors, onChange }: {
  team: TeamMember[]; days: EventDay[]; pkg?: Package; editors: EditorDraft[]; onChange: (e: EditorDraft[]) => void;
}) {
  const [open, setOpen] = useState<Kind | null>(null);
  const onDays = (roles: string[]) => days.flatMap(d => d.shifts.flatMap(s => s.assignments.filter(a => roles.includes(a.role)).map(a => a.id)));
  const inPkg = (roles: string[]) => (pkg?.staffing ?? []).some(s => roles.includes(s.role) && Number(s.count) > 0);
  const active = team.filter(m => m.isActive !== false);

  const kinds = (Object.keys(KINDS) as Kind[]).filter(k => onDays(KINDS[k].shooter).length > 0 || inPkg(KINDS[k].shooter) || editors.some(e => e.role === k));

  function groups(k: Kind) {
    const K = KINDS[k];
    const seen = new Set<string>();
    const take = (list: TeamMember[]) => list.filter(m => (seen.has(m.id) ? false : (seen.add(m.id), true)));
    const here = new Set(onDays(K.shooter));
    const chosen = take(active.filter(m => editors.some(e => e.userId === m.id && e.role === k)));
    return [
      { label: K.editorsLabel, people: [...chosen.filter(m => m.memberRoles.includes(k)), ...take(active.filter(m => m.memberRoles.includes(k)))] },
      { label: K.onLabel, people: [...chosen.filter(m => !m.memberRoles.includes(k) && here.has(m.id)), ...take(active.filter(m => here.has(m.id)))] },
      { label: K.otherLabel, people: [...chosen.filter(m => !m.memberRoles.includes(k) && !here.has(m.id)), ...take(active.filter(m => K.shooter.some(r => m.memberRoles.includes(r))))] },
    ].filter(g => g.people.length > 0);
  }
  const toggle = (k: Kind, id: string) => {
    const on = editors.some(e => e.userId === id && e.role === k);
    onChange(on ? editors.filter(e => !(e.userId === id && e.role === k)) : [...editors, { userId: id, role: k, deliverables: KINDS[k].deliverables }]);
  };

  return (
    <div className="mt-3 bg-white rounded-[20px] p-4 shadow-[0_1px_2px_rgba(22,18,40,.05),0_8px_24px_rgba(22,18,40,.05)]">
      <p className="text-[15px] font-bold text-[#17151F]">Editing</p>
      <p className="text-[12.5px] text-[#6B6680] mt-0.5">Optional. You can choose editors now or later from the program.</p>

      {kinds.length === 0 ? (
        <p className="mt-3 text-[13px] text-[#8A8599] bg-[#F7F5FB] rounded-[14px] px-3.5 py-3">Add a photographer or cinematographer to a day, and photo or video editing shows here.</p>
      ) : (
        <div className="mt-3 space-y-2">
          {kinds.map(k => {
            const K = KINDS[k];
            const picked = editors.filter(e => e.role === k).map(e => team.find(m => m.id === e.userId)).filter(Boolean) as TeamMember[];
            const isOpen = open === k;
            const list = isOpen ? groups(k) : [];
            return (
              <div key={k} className={cn("sp-pop-in rounded-[16px] border transition-colors", isOpen ? "border-[#DCD3FA] bg-[#FBFAFF]" : "border-[#EEEBF4]")}>
                <button type="button" onClick={() => setOpen(isOpen ? null : k)} aria-expanded={isOpen}
                  className="w-full flex items-center gap-3 p-3 text-left">
                  <Tile icon={K.icon} color={K.color} size={38} />
                  <span className="flex-1 min-w-0">
                    <span className="block text-[14.5px] font-semibold text-[#17151F]">{K.title}</span>
                    <span className={cn("block text-[12.5px] truncate", picked.length ? "text-[#17694A] font-semibold" : "text-[#8A8599]")}>
                      {picked.length ? picked.map(name).join(", ") : "Not chosen yet"}
                    </span>
                  </span>
                  <span className="h-8 pl-3 pr-2 rounded-full bg-[#F1ECFF] text-[12.5px] font-semibold text-[#5B3FD0] inline-flex items-center gap-1 flex-shrink-0">
                    {picked.length ? "Change" : "Choose"}<ChevronDown className={cn("w-3.5 h-3.5 transition-transform duration-200", isOpen && "rotate-180")} />
                  </span>
                </button>
                {isOpen && (
                  <div className="sp-fade-in px-3 pb-3 space-y-3">
                    {list.length === 0 && <p className="text-[13px] text-[#8A8599] px-1">No one in the team does this yet. Add the role in Team.</p>}
                    {list.map(g => (
                      <div key={g.label}>
                        <p className="text-[11.5px] font-bold text-[#8A8599] px-1 pb-1.5">{g.label}</p>
                        <div className="flex flex-wrap gap-1.5">
                          {g.people.map(m => {
                            const on = editors.some(e => e.userId === m.id && e.role === k);
                            return (
                              <button key={m.id} type="button" role="checkbox" aria-checked={on} onClick={() => toggle(k, m.id)}
                                className={cn("h-9 pl-1.5 pr-3.5 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors active:scale-[.97]",
                                  on ? "bg-[#17151F] text-white" : "bg-white text-[#2B2838] ring-1 ring-[#E4E0EC] hover:ring-[#BFB3F2]")}>
                                <span className={cn("w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold", on ? "bg-white/15" : "bg-[#F1EFF6] text-[#4A4658]")}>
                                  {on ? <Check className="w-3.5 h-3.5" /> : (m.firstName[0] ?? "?").toUpperCase()}
                                </span>
                                {name(m)}{m.isOwner && <OwnerMark className={on ? "bg-white/20" : ""} />}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
