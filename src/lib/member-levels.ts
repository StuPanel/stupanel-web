/**
 * A team member's level for each kind of work (Faisal 9-DEC-2026): { photographer: "senior" }.
 * Optional; set by the owner or a manager on the member. A package seat can ask for a level
 * ("Lead Photographer"), and the program's people picker uses this to put the right people first.
 */
export const MEMBER_LEVELS = [{ id: "lead", label: "Lead" }, { id: "senior", label: "Senior" }, { id: "junior", label: "Junior" }];
export type RoleLevels = Record<string, string>;

export const levelLabel = (level?: string | null) => MEMBER_LEVELS.find(l => l.id === level)?.label ?? "";
/** "Senior Photographer" / "Photographer". */
export const withLevel = (roleName: string, level?: string | null) => (levelLabel(level) ? `${levelLabel(level)} ${roleName}` : roleName);
/** "Senior Photographer, Cinematographer". */
export const rolesText = (roles: string[], levels: RoleLevels | null | undefined, name: (role: string) => string) =>
  roles.map(r => withLevel(name(r), levels?.[r])).join(", ");
