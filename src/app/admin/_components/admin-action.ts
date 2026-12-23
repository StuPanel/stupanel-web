/**
 * Turns a raw activity-log action ("admin.post studios/:id/impersonate")
 * into plain words ("Opened a studio"). Unknown ones get a readable guess.
 */
const NAMED: Record<string, string> = {
  "auth.login": "Signed in", "auth.logout": "Signed out", "auth.password_failed": "Wrong password",
  "auth.2fa_failed": "Wrong 2FA code", "auth.google_rejected": "Google sign-in refused", "auth.backup_code_used": "Used a backup code",
  "auth.reset_requested": "Password reset link sent", "account.password_reset": "Reset password", "account.password_changed": "Changed password",
  "account.2fa_enabled": "Turned on 2FA", "account.2fa_not_asked": "Stopped asking for 2FA here", "account.2fa_asked_again": "Asks for 2FA again",
  "account.backup_codes_renewed": "New backup codes", "account.sessions_ended": "Signed out devices",
  "account.profile_updated": "Updated profile", "account.google_linked": "Linked Google",
  "team.invited": "Invited someone", "team.invite_accepted": "Joined the team", "team.invite_revoked": "Cancelled an invite",
  "team.member_updated": "Changed a team member", "team.member_removed": "Removed a team member", "team.2fa_reset": "Reset someone's 2FA",
  "team.role_created": "Made a new role", "team.role_updated": "Changed a role", "team.role_deleted": "Removed a role",
  "settings.sign_in_rules": "Changed sign-in rules", "platform.bootstrap": "Started team sign-in",
  "studio.deleted": "Studio deleted", "studio.exported": "Downloaded a studio's data",
};

/** "method path" → words. First match wins. */
const ROUTES: [RegExp, string][] = [
  [/^post studios\/[^/]+\/impersonate/, "Opened a studio (Log in as studio)"],
  [/^patch studios\/[^/]+\/suspend/, "Suspended a studio"],
  [/^patch studios\/[^/]+\/reactivate/, "Turned a studio back on"],
  [/^post studios\/[^/]+\/archive/, "Set a studio to be deleted"],
  [/^post studios\/[^/]+\/instant-delete/, "Deleted a studio right away"],
  [/^post studios\/[^/]+\/permanent-delete/, "Deleted a studio for good"],
  [/^post studios\/[^/]+\/restore/, "Brought a studio back"],
  [/^post studios\/[^/]+\/stop-deletion/, "Stopped a studio's deletion"],
  [/^post studios\/[^/]+\/storage\/end/, "Ended a studio's storage"],
  [/^post studios\/[^/]+\/storage/, "Added storage time for a studio"],
  [/^patch studios\/[^/]+\/r2/, "Changed a studio's file storage"],
  [/^delete studios\/former/, "Removed a deleted studio's record"],
  [/^patch studios\/[^/]+$/, "Changed a studio"],
  [/^patch users\//, "Changed a user"],
  [/^patch plans\/[^/]+\/features/, "Changed what a plan includes"],
  [/^post plans$/, "Made a new plan"],
  [/^patch plans\//, "Changed a plan"],
  [/^delete plans\//, "Removed a plan"],
  [/^put trial-limits/, "Changed free trial limits"],
  [/^post coupons\/bulk/, "Made many coupons"],
  [/^post coupons$/, "Made a coupon"],
  [/^patch coupons\//, "Changed a coupon"],
  [/^delete coupons\//, "Removed a coupon"],
  [/^post billing\/requests\/[^/]+\/approve/, "Accepted a payment"],
  [/^post billing\/requests\/[^/]+\/reject/, "Refused a payment"],
  [/^\w+ billing/, "Changed billing"],
  [/^post face-search\/orders\/[^/]+\/approve/, "Accepted a Face Search order"],
  [/^post face-search\/orders\/[^/]+\/reject/, "Refused a Face Search order"],
  [/^post face-search\/packs/, "Made a Face Search pack"],
  [/^\w+ face-search/, "Changed Face Search"],
  [/^\w+ support\/saved/, "Changed the support team's saved replies"],
  [/^put support\/settings/, "Changed support settings"],
  [/^\w+ support\/team/, "Changed who gets support tickets"],
  [/^post support\/bulk/, "Changed several support tickets"],
  [/^patch support\/[^/]+\/status/, "Changed a ticket's status"],
  [/^patch support\/[^/]+\/category/, "Changed a ticket's subject group"],
  [/^post support\/[^/]+\/reply/, "Replied to a support ticket"],
  [/^patch support\/[^/]+\/close/, "Closed a support ticket"],
  [/^patch support\/[^/]+\/reopen/, "Reopened a support ticket"],
  [/^patch support\/[^/]+\/assign/, "Gave a support ticket to someone"],
  [/^patch support\/[^/]+\/priority/, "Changed a ticket's priority"],
  [/^post support$/, "Opened a support ticket"],
  [/^post announcements$/, "Sent a notice"],
  [/^patch announcements\//, "Changed a notice"],
  [/^delete announcements\//, "Removed a notice"],
  [/^post music\/tags\/resolve/, "Sorted music tags"],
  [/^post music\/tags/, "Added a music tag"],
  [/^post music$/, "Added music"],
  [/^delete music\//, "Removed music"],
  [/^\w+ music/, "Changed music"],
  [/^post ready-packages\/reset/, "Reset ready-made packages"],
  [/^put ready-packages/, "Changed ready-made packages"],
  [/^post site-texts\/reset/, "Reset website texts"],
  [/^put site-texts/, "Changed website texts"],
  [/^post websites\/[^/]+\/offline/, "Took a studio website offline"],
  [/^post websites\/[^/]+\/online/, "Put a studio website back online"],
  [/^post websites\/names\/[^/]+\/free/, "Freed a website name"],
  [/^put websites\/settings/, "Changed website rules"],
  [/^\w+ websites/, "Changed a studio website"],
  [/^patch email-usage\/[^/]+\/limit/, "Changed a studio's email limit"],
  [/^post email-usage\/import/, "Brought in email usage"],
  [/^post trials\/launch\/start/, "Launched: started every free trial fresh"],
  [/^post trials\/launch/, "Turned Before launch on or off"],
  [/^\w+ trials\/settings/, "Changed free trial rules"],
  [/^\w+ trials/, "Changed a free trial"],
  [/^\w+ recovery/, "Helped with account recovery"],
  [/^delete security\/sessions/, "Signed out a device"],
  [/^post settings$/, "Changed a payment number"],
  [/^delete settings\//, "Removed a setting"],
  [/^post system\/backup-now/, "Started a backup"],
  [/^post system\/restore-test/, "Tested the database copy"],
  [/^post system\/return-pictures/, "Put missing website pictures back"],
  [/^put watch\/costs/, "Changed StuPanel's monthly costs"],
  [/^post costs\/entries\/[^/]+\/restore/, "Brought back a StuPanel cost"],
  [/^post costs\/entries/, "Added a StuPanel cost"],
  [/^patch costs\/entries/, "Changed a StuPanel cost"],
  [/^delete costs\/entries/, "Took out a StuPanel cost"],
  [/^post costs\/bills\/[^/]+\/paid/, "Paid a StuPanel bill"],
  [/^\w+ costs\/bills/, "Changed StuPanel's bills"],
  [/^\w+ costs\/categories/, "Changed cost categories"],
  [/^post costs\/receipt/, "Added a receipt photo"],
];

const VERB: Record<string, string> = { post: "Added to", put: "Changed", patch: "Changed", delete: "Removed from" };

export function plainAction(action: string): string {
  if (NAMED[action]) return NAMED[action];
  if (action.startsWith("admin.")) {
    const rest = action.slice(6);
    const hit = ROUTES.find(([re]) => re.test(rest));
    if (hit) return hit[1];
    const [method, path = ""] = rest.split(" ");
    const area = path.split("/")[0].replace(/-/g, " ");
    return area ? `${VERB[method] ?? "Changed"} ${area}` : "Changed something";
  }
  // "team.role_created" → "Team: role created"
  const [group, what] = action.split(".");
  if (!what) return action;
  return `${group[0].toUpperCase()}${group.slice(1)}: ${what.replace(/_/g, " ")}`;
}
