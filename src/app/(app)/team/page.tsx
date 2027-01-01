"use client";

import { createPortal } from "react-dom";

import { UserCog as HeaderIcon } from "lucide-react";
import { Chips, EmptyState, Group, MainButton, PageHeader, RowsSkeleton, SearchField, Tile } from "@/components/ui/apple";

import { apiFetch } from "@/lib/api";

import { useState, useEffect, useRef } from "react";
import { Plus, Trash2, Edit3, MoreHorizontal, MessageCircle, KeyRound, UserCheck, UserX, Shield, Tag, Search, Send } from "lucide-react";
import { cn } from "@/lib/utils";
import { API_URL as API } from "@/lib/api";
import { isRec, useSection, type Read, type Rec } from "@/lib/use-section";
import { NotLoaded } from "@/components/ui/section-state";
import { Avatar } from "@/components/ui/profile-kit";
import { WaitingCostsLink, useWaitingCosts } from "@/components/team-costs";
import { offOn, todayStr } from "@/lib/member-prefs";
import { DEFAULT_ROLES, DeleteDialog, MemberDrawer, ResetPassDialog, resendInvite, roleConfig, type Member } from "./_components/member-drawer";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { OwnerMark } from "@/components/owner-mark";
import { JoinDrawer } from "@/components/my-work/join-drawer";
import { useMyWork, type MyWorkStatus } from "@/lib/my-work";
import { mainUnit, unitLabel } from "./_components/rate-card";
import { rolesText } from "@/lib/member-levels";
import { formatCurrency } from "@/lib/format";
import { useAuth } from "@/context/auth-context";
import { waNumber } from "@/lib/phone";
import { notify } from "@/components/feedback";



const readTeam: Read<Member[]> = v => (Array.isArray(v) && v.every(m => isRec(m) && typeof m.id === "string" && typeof m.firstName === "string" && Array.isArray(m.memberRoles)) ? v as Member[] : null);
const readRoles: Read<string[]> = v => (Array.isArray(v) && v.every(r => typeof r === "string") ? v as string[] : null);
const readRules: Read<Rec> = v => (isRec(v) ? v : null);
/** What each person is owed now; someone who is not in it is owed nothing. */
const readOwed: Read<Record<string, number>> = v => (isRec(v) && Object.values(v).every(n => typeof n === "number" && Number.isFinite(n)) ? v as Record<string, number> : null);
const NOBODY: Member[] = [], NO_ROLES: string[] = [], NO_OWED: Record<string, number> = {};

// ─── Action Menu ───────────────────────────────────────────────────────────────
function ActionMenu({ member, onEdit, onReset, onToggle, onDelete }: {
  member: Member; onEdit: () => void; onReset: () => void; onToggle: () => void; onDelete: () => void;
}) {
  // The list card clips its content (rounded corners), so the menu is drawn on
  // top of the page at the button's spot, and opens upward if there's no room below.
  const [pos, setPos] = useState<{ top: number; left: number; up: boolean } | null>(null);
  const isOwner = useAuth().user?.role === "owner";
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const open = !!pos;
  useEffect(() => {
    if (!open) return;
    function close(e: MouseEvent) {
      const t = e.target as Node;
      if (!menu.current?.contains(t) && !btn.current?.contains(t)) setPos(null);
    }
    const shut = () => setPos(null);
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); setPos(null); } };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    window.addEventListener("scroll", shut, true);
    window.addEventListener("resize", shut);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
      window.removeEventListener("scroll", shut, true);
      window.removeEventListener("resize", shut);
    };
  }, [open]);
  function toggle() {
    if (open) { setPos(null); return; }
    const r = btn.current!.getBoundingClientRect();
    const MENU_H = 200, MENU_W = 200;
    const up = window.innerHeight - r.bottom < MENU_H + 12 && r.top > MENU_H + 12;
    setPos({ top: up ? r.top - 6 : r.bottom + 6, left: Math.max(8, Math.min(r.right - MENU_W, window.innerWidth - MENU_W - 8)), up });
  }
  function act(fn: () => void) { fn(); setPos(null); }
  const item = "w-full flex items-center gap-2.5 px-3.5 h-10 rounded-[12px] text-sm text-left";
  return (
    <>
      <button ref={btn} onClick={toggle} aria-label="More" aria-haspopup="menu" aria-expanded={open} className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-[#EEEBF4] text-[#6B6680]">
        <MoreHorizontal className="w-4 h-4" />
      </button>
      {pos && typeof document !== "undefined" && createPortal(
        <div ref={menu} role="menu" style={{ top: pos.top, left: pos.left, width: 200, transform: pos.up ? "translateY(-100%)" : undefined }}
          className="fixed z-[80] bg-white rounded-[16px] shadow-[0_2px_4px_rgba(22,18,40,.06),0_16px_32px_rgba(22,18,40,.14)] p-1">
          <button role="menuitem" onClick={() => act(onEdit)} className={cn(item, "text-[#17151F] hover:bg-[#F5F3FA]")}><Edit3 className="w-4 h-4 text-[#6B6680]" />Edit info</button>
          {isOwner && member.memberType !== "freelancer" && (member.login?.invitePending
            ? <button role="menuitem" onClick={() => act(() => { resendInvite(member).then(ok => { if (ok) window.dispatchEvent(new Event(TEAM_CHANGED)); }); })} className={cn(item, "text-[#17151F] hover:bg-[#F5F3FA]")}><Send className="w-4 h-4 text-[#6B6680]" />Send invite again</button>
            : <button role="menuitem" onClick={() => act(onReset)} className={cn(item, "text-[#17151F] hover:bg-[#F5F3FA]")}><KeyRound className="w-4 h-4 text-[#6B6680]" />{member.login?.shared ? "Send reset link" : "Reset password"}</button>)}
          <button role="menuitem" onClick={() => act(onToggle)} className={cn(item, "hover:bg-[#F5F3FA]", member.isActive ? "text-[#823072]" : "text-[#1F8A5B]")}>
            {member.isActive ? <UserX className="w-4 h-4" /> : <UserCheck className="w-4 h-4" />}
            {member.isActive ? "Deactivate" : "Activate"}
          </button>
          {isOwner && <>
            <div className="my-1 border-t border-[#EEEBF4]" />
            <button role="menuitem" onClick={() => act(onDelete)} className={cn(item, "text-[#C2304F] hover:bg-[#FDECEF]")}><Trash2 className="w-4 h-4" />Remove</button>
          </>}
        </div>,
        document.body,
      )}
    </>
  );
}

/** Something in a row menu changed a member (e.g. invite sent again) → reload the list. */
const TEAM_CHANGED = "team-changed";

// ─── Member row (Apple style) ──────────────────────────────────────────────────
function rateLine(m: Member, customRoles: string[], payMode: string) {
  const parts: string[] = [];
  if (m.payRateType === "monthly" && m.payRate) parts.push(`Salary ${formatCurrency(Number(m.payRate))}/month`);
  // One line for each kind of work: the "all programs" price, else the lowest and highest of its program types.
  const priced = (m.roleRates ?? []).filter(r => r.rate || r.withSetup), top = (r: { rate: number; withSetup?: number }) => Number(r.withSetup || r.rate);
  const rates = [...new Set(priced.map(r => r.roleId))].flatMap(id => {
    // The studio's own way first; an older price (full day, whole program…) only when there is none.
    const every = priced.filter(r => r.roleId === id), main = every.filter(r => r.rateType === mainUnit(id, payMode)), mine = main.length ? main : every, all = mine.find(r => !r.workType);
    if (all) return [all];
    const same = mine.filter(r => r.rateType === mine[0].rateType), low = Math.min(...same.map(top)), high = Math.max(...same.map(top));
    if (low === high) return [mine[0]];
    parts.push(`${roleConfig(id, customRoles).label} ${formatCurrency(low)} to ${formatCurrency(high)} ${unitLabel(id, mine[0].rateType, mine[0].label).toLowerCase()}, by program type`);
    return [];
  });
  for (const r of rates.slice(0, 2)) {
    const lbl = roleConfig(r.roleId, customRoles).label;
    const unit = unitLabel(r.roleId, r.rateType, r.label).toLowerCase();
    parts.push(r.withSetup
      ? `${lbl} ${formatCurrency(Number(r.withSetup))} with setup${r.rate ? ` (${formatCurrency(Number(r.rate))} work only)` : ""} ${unit}`
      : `${lbl} ${formatCurrency(Number(r.rate))} ${unit}`);
  }
  const more = rates.length - Math.min(rates.length, 2);
  if (more > 0) parts.push(`+${more} more`);
  if (!parts.length && m.payRate) parts.push(`${formatCurrency(Number(m.payRate))}/${m.payRateType === "per_day" ? "day" : "program"}`);
  return parts.length ? parts.join(" · ") : null;
}

/** The studio owner, first on the page: on the team or not yet. Only the owner changes it. */
function OwnerRow({ m, name, photo, status, customRoles, canChange, onOpen }: { m?: Member; name: string; photo?: string | null; status: MyWorkStatus | null; customRoles: string[]; canChange: boolean; onOpen: () => void }) {
  const on = !!m && m.memberRoles.length > 0;
  return (
    <Group>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-3 px-4 sm:px-5 py-3 min-h-[72px]">
        <Avatar name={name} src={photo} size={40} color="#143A34" />
        <div className="flex-1 min-w-[180px]">
          <p className="text-[15px] font-semibold text-[#17151F] flex items-center gap-2"><span className="truncate">{name}</span><OwnerMark /></p>
          <p className="text-[13px] text-[#6B6680] mt-0.5">{on ? rolesText(m!.memberRoles, m!.roleLevels, r => roleConfig(r, customRoles).label) : canChange ? "Do you also shoot or edit? Add yourself to the team." : "Not on the team for shoots"}{on && offOn(m!.daysOff, [todayStr()]).length > 0 ? ". Off today" : ""}</p>
        </div>
        {canChange && status && (
          <span className="flex gap-2 max-sm:w-full">
            {status.on && <Link href="/my-work" className="sp-press max-sm:flex-1 h-10 px-4 rounded-full bg-[#EEE8FD] hover:bg-[#E2D9FC] text-[14px] font-semibold text-[#5B3FD0] inline-flex items-center justify-center">My work</Link>}
            <button type="button" onClick={onOpen} className="sp-press max-sm:flex-1 h-10 px-4 rounded-full bg-[#F1EFF6] hover:bg-[#E9E6F0] text-[14px] font-semibold text-[#17151F]">{status.on ? "Change" : "Add yourself"}</button>
          </span>
        )}
      </div>
    </Group>
  );
}

function MemberRow({ m, customRoles, payMode, owed, onView, onEdit, onReset, onToggle, onDelete }: {
  m: Member; customRoles: string[]; /** null: not known yet, so no price is shown. */ payMode: string | null; owed: number;
  onView: () => void; onEdit: () => void; onReset: () => void; onToggle: () => void; onDelete: () => void;
}) {
  const main = roleConfig(m.memberRoles[0] ?? "assistant", customRoles);
  const rates = payMode === null ? null : rateLine(m, customRoles, payMode);
  const wa = m.phone ? `https://wa.me/${waNumber(m.phone)}` : null;
  return (
    <div role="button" tabIndex={0} onClick={onView} onKeyDown={e => { if (e.key === "Enter") onView(); }}
      className={cn("flex items-center gap-3 px-4 sm:px-5 py-3 min-h-[72px] cursor-pointer hover:bg-[#F7F5FB] transition-colors focus:outline-none focus-visible:bg-[#F7F5FB]", !m.isActive && "opacity-60")}>
      {m.avatarUrl ? <Avatar name={m.firstName} src={m.avatarUrl} size={40} /> : <Tile icon={main.icon} color={main.tile} size={40} />}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-[#17151F] truncate flex items-center gap-2">
          {m.firstName} {m.lastName ?? ""}
          {m.memberType === "freelancer" && <span className="text-[11px] font-bold text-[#9E3A8C] bg-[#FBF2FA] px-1.5 py-0.5 rounded-full">Freelancer</span>}
          {m.role === "manager" && <span className="text-[11px] font-bold text-[#5B3FD0] bg-[#EEE8FD] px-1.5 py-0.5 rounded-full">Manager</span>}
          {m.rateRequestWaiting && <span className="text-[11px] font-bold text-[#823072] bg-[#F7E9F4] px-1.5 py-0.5 rounded-full whitespace-nowrap">Rate change asked</span>}
          {offOn(m.daysOff, [todayStr()]).length > 0 && <span className="text-[11px] font-bold text-[#7A4800] bg-[#FFF3E0] px-1.5 py-0.5 rounded-full whitespace-nowrap">Off today</span>}
          {!m.isActive && <span className="text-[11px] font-bold text-[#6B6680] bg-[#EEEDF2] px-1.5 py-0.5 rounded-full" title={m.planPausedAt ? "Switched off because the plan allows fewer team members. Switch someone else off to switch this member on, or move to a bigger plan." : undefined}>{m.planPausedAt ? "Off · plan limit" : "Inactive"}</span>}
          {m.login?.invitePending && <span className="text-[11px] font-bold text-[#9A5B00] bg-[#FFF3E0] px-1.5 py-0.5 rounded-full whitespace-nowrap">{m.login.inviteExpired ? "Invite expired" : "Invite sent"}</span>}
        </p>
        <p className="text-xs text-[#6B6680] truncate mt-0.5">
          {rolesText(m.memberRoles, m.roleLevels, r => roleConfig(r, customRoles).label) || "No role yet"}
          <span className="text-[#9893A8]"> · {m.memberId}</span>
        </p>
        {rates && <p className="text-xs font-semibold text-[#1F8A5B] truncate mt-0.5">{rates}</p>}
      </div>
      {owed > 0 && (
        <span className="text-right flex-shrink-0 leading-tight">
          <span className="block text-[13px] font-bold text-[#C2304F] tabular-nums">{formatCurrency(owed)}</span>
          <span className="block text-[11px] text-[#8A8599]">to pay</span>
        </span>
      )}
      {m.phone && <span className="hidden lg:block text-xs text-[#6B6680] tabular-nums flex-shrink-0">{m.phone}</span>}
      {wa && (
        <a href={wa} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()} aria-label={`WhatsApp ${m.firstName}`}
          className="w-9 h-9 rounded-full flex items-center justify-center text-[#1F8A5B] hover:bg-[#E9F5EF] flex-shrink-0">
          <MessageCircle className="w-4 h-4" />
        </a>
      )}
      <div onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()} className="flex-shrink-0">
        <ActionMenu member={m} onEdit={onEdit} onReset={onReset} onToggle={onToggle} onDelete={onDelete} />
      </div>
    </div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────
export default function TeamPage() {
  const waitingCosts = useWaitingCosts();
  /** Goes up when something was saved: the team, the roles and what is owed are asked for again, each by itself. */
  const [gen, setGen] = useState(0);
  const changed = () => setGen(g => g + 1);
  const team = useSection(`${API}/team`, readTeam, gen), roles = useSection(`${API}/team/custom-roles`, readRoles, gen);
  const owes = useSection(`${API}/team/owed`, readOwed, gen), rules = useSection(`${API}/companies/settings`, readRules);
  const everyone = team.data ?? NOBODY, owed = owes.data ?? NO_OWED;
  // The owner has their own row on top; the list and its counts are the team.
  const ownerRow = everyone.find(m => m.isOwner), members = everyone.filter(m => !m.isOwner);
  const { user } = useAuth(), myWork = useMyWork();
  const [join, setJoin] = useState(false);
  const amOwner = user?.role === "owner";
  const [drawer, setDrawer] = useState(false);
  const [editTarget, setEditTarget] = useState<Member | null>(null);
  const [resetTarget, setResetTarget] = useState<Member | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Member | null>(null);
  const router = useRouter();
  // The member form can add a role: shown at once, until the list is read again.
  const [customRoles, setCustomRoles] = useState<string[]>(NO_ROLES), [readAt, setReadAt] = useState<string[] | null>(null);
  if (roles.data && roles.data !== readAt) { setReadAt(roles.data); setCustomRoles(roles.data); }
  /** Settings → Team & pay: per shift, or per program. */
  const payMode = rules.data ? (rules.data as { teamPay?: { mode?: string } }).teamPay?.mode ?? "per_shift" : rules.status === 403 ? "per_shift" : null;
  // 403: a manager without that part of the studio; nothing failed.
  const lost = [
    { what: "What you owe your team did not load, so no amount is shown.", s: owes }, { what: "Your pay settings did not load, so the prices are not shown.", s: rules },
    { what: "Your own roles did not load, so some role names or filters may be missing.", s: roles },
  ].filter(x => x.s.state === "error" && x.s.status !== 403);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");

  useEffect(() => {
    const again = () => setGen(g => g + 1);
    window.addEventListener(TEAM_CHANGED, again);
    return () => window.removeEventListener(TEAM_CHANGED, again);
  }, []);

  async function toggleStatus(m: Member) {
    const r = await apiFetch(`${API}/team/${m.id}/toggle-status`, { method: "PATCH", headers: { "Content-Type": "application/json" } }).catch(() => null);
    if (!r?.ok) {
      // e.g. the plan's team limit: say why instead of doing nothing.
      const b = r ? await r.json().catch(() => ({})) : {};
      notify((Array.isArray(b.message) ? b.message[0] : b.message) || "Couldn't change it. Please try again.", { error: true });
    }
    changed();
  }

  function openAdd() { setEditTarget(null); setDrawer(true); }
  function openEdit(m: Member) { setEditTarget(m); setDrawer(true); }

  const allRoles = [
    ...DEFAULT_ROLES,
    ...customRoles.map(cr => ({ id: cr, label: cr, icon: Tag, color: "bg-[#EEE8FD] text-[#5B3FD0]" })),
  ];
  const roleStats = allRoles.map(r => ({
    ...r,
    count: members.filter(m => m.memberRoles.includes(r.id) && m.isActive).length,
  }));

  const filteredMembers = members.filter(m => {
    const q = search.toLowerCase();
    const matchSearch = !q ||
      `${m.firstName} ${m.lastName ?? ""}`.toLowerCase().includes(q) ||
      (m.username ?? "").toLowerCase().includes(q) ||
      (m.phone ?? "").includes(q) ||
      m.memberId.toLowerCase().includes(q);
    const matchRole = roleFilter === "all" || m.memberRoles.includes(roleFilter);
    return matchSearch && matchRole;
  });

  const totalOwed = Math.round(Object.values(owed).reduce((s, n) => s + n, 0) * 100) / 100;

  return (
    <div>
      <PageHeader icon={HeaderIcon} color="blue" title="Team" sub={!team.data ? "The people who shoot and edit for you" : <>{members.filter(m => m.isActive).length} active · {members.length} total{totalOwed > 0 && <> · <span className="font-semibold text-[#C2304F]">{formatCurrency(totalOwed)} to pay</span></>}</>}>
        {(members.length > 0 || !!search) && <SearchField className="flex-1 min-w-0 sm:w-64 sm:flex-none" value={search} onChange={setSearch} placeholder="Search name, username, phone" />}
        <MainButton icon={Plus} onClick={openAdd}>Add member</MainButton>
      </PageHeader>
      <WaitingCostsLink n={waitingCosts} />
      {!!team.data && (amOwner || (ownerRow && ownerRow.memberRoles.length > 0)) && (
        <OwnerRow m={ownerRow} name={ownerRow ? `${ownerRow.firstName} ${ownerRow.lastName ?? ""}`.trim() : `${user?.firstName ?? ""} ${user?.lastName ?? ""}`.trim() || "You"} photo={ownerRow?.avatarUrl}
          status={myWork} customRoles={customRoles} canChange={amOwner} onOpen={() => setJoin(true)} />
      )}
      {amOwner && <JoinDrawer open={join} status={myWork} onClose={() => setJoin(false)} onSaved={changed} />}

      {lost.map(x => <div key={x.what} className="mb-4 bg-white rounded-[20px]"><NotLoaded what={x.what} onRetry={x.s.retry} className="py-5" /></div>)}

      {members.length > 0 && (
        <Chips label="Filter by role" value={roleFilter} onChange={setRoleFilter}
          options={[{ value: "all", label: "Everyone", count: members.length },
            ...roleStats.filter(r => r.count > 0).map(r => ({ value: r.id, label: r.label, count: r.count }))]} />
      )}

      {team.state === "error" ? (
        <div className="bg-white rounded-[20px]"><NotLoaded what="Your team did not load." onRetry={team.retry} className="py-14" /></div>
      ) : !team.data ? (
        <RowsSkeleton n={6} />
      ) : members.length === 0 ? (
        <EmptyState icon={Shield} title="No team members yet" text="Add photographers, editors and cinematographers."
          action={<MainButton icon={Plus} onClick={openAdd}>Add member</MainButton>} />
      ) : filteredMembers.length === 0 ? (
        <EmptyState icon={Search} title="No one matches" text="Try another name or role."
          action={<button onClick={() => { setSearch(""); setRoleFilter("all"); }} className="text-sm font-semibold text-[#5B3FD0]">Clear filters</button>} />
      ) : (
        <Group>
          {filteredMembers.map(m => (
            <MemberRow key={m.id} m={m} customRoles={customRoles} payMode={payMode} owed={owed[m.id] ?? 0}
              onView={() => router.push(`/team/${m.id}`)}
              onEdit={() => openEdit(m)}
              onReset={() => setResetTarget(m)}
              onToggle={() => toggleStatus(m)}
              onDelete={() => setDeleteTarget(m)} />
          ))}
        </Group>
      )}

      <MemberDrawer open={drawer} onClose={() => { setDrawer(false); setEditTarget(null); }} onSaved={changed} editing={editTarget} customRoles={customRoles} onCustomRolesChange={setCustomRoles} />
      <ResetPassDialog member={resetTarget} onClose={() => setResetTarget(null)} onDone={changed} />
      <DeleteDialog member={deleteTarget} onClose={() => setDeleteTarget(null)} onDeleted={changed} />
    </div>
  );
}
