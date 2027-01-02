"use client";

import { Hint } from "@/components/ui/hint";
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, ExternalLink, HardDrive, Loader2, Plus, Star, Trash2 } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { askConfirm, notify } from "@/components/feedback";
import { cn } from "@/lib/utils";
import { Group, Row, Select, TextField, Unsaved, useSettings } from "../_ui";
import { NotFresh, NotLoaded, Waiting } from "@/components/ui/section-state";
import { sendJson, useSaver, type Plan } from "@/lib/saver";
import { isRec, useLast, useSection, type Read } from "@/lib/use-section";
import { SignedInDevices, StudioSessions } from "@/components/account/signed-in-devices";
import { SignInSecurity } from "@/components/account/sign-in-security";
import { OwnershipPanel } from "@/components/account/ownership-panel";
import { SupportAccessSetting } from "@/components/support-visit";
import { DriveStorage } from "./drive-storage";

// ─── Security ─────────────────────────────────────────────────────────────────
const SESSION = [
  { value: 0, label: "Never (default)" },
  { value: 30, label: "30 minutes" }, { value: 60, label: "1 hour" }, { value: 120, label: "2 hours" },
  { value: 240, label: "4 hours" }, { value: 480, label: "8 hours" }, { value: 1440, label: "1 day" },
  { value: 10080, label: "1 week" },
];

/** Sign-in email, 2-step sign-in and this person's own devices: shown under My account. */
export function MySignIn() {
  return (
    <>
      <div id="set-profile-security" className="mb-7"><SignInSecurity /></div>
      <div id="set-profile-devices" className="mb-7"><SignedInDevices /></div>
    </>
  );
}

export function SecurityPane() {
  const { data, patch } = useSettings();
  return (
    <>
      <Group title="Studio sign-in" note={<>Signs out anyone in your team who hasn&apos;t used StuPanel for this long.<Hint text="Never = no one is signed out." /></>}>
        <Row id="resetEmail" label="Password reset email" hint="Gets a note when someone in your team resets their password with Forgot password">
          <TextField label="Password reset email" type="email" value={data.resetEmail ?? data.email ?? ""} placeholder="admin@yourstudio.com"
            onCommit={v => patch({ resetEmail: v })} />
        </Row>
        <Row id="sessionTimeoutMinutes" label="Sign out after inactivity">
          <Select label="Sign out after inactivity" value={Number(data.sessionTimeoutMinutes ?? 0)} options={SESSION}
            onChange={v => patch({ sessionTimeoutMinutes: v })} />
        </Row>
      </Group>
      <Group title="Who is signed in" note={<>Everyone in your studio and their signed-in devices.<Hint text="Sign out a lost phone or someone who left." /></>}>
        <div id="set-loginActivity"><StudioSessions /></div>
      </Group>
      <Group title="StuPanel support" note={<>Support only comes in to help you.<Hint text="Every visit shows at the top of your panel while it happens, with what was changed." /></>}>
        <div id="set-supportAccess"><SupportAccessSetting /></div>
      </Group>
      <Group title="Studio owner" note="Give the studio to someone else. Only the owner sees this.">
        <div id="set-ownership"><OwnershipPanel /></div>
      </Group>
    </>
  );
}

// ─── Google Drive ─────────────────────────────────────────────────────────────
type Acc = { id: string; googleEmail: string; isPrimary: boolean; totalStorageGb: number; usedStorageGb: number; usedPercent: number; rootFolderUrl: string | null; connectedAt: string;
  /** The folder StuPanel keeps this studio's programs in */ rootName?: string; /** Google refused the saved sign-in */ needsReconnect?: boolean;
  /** Programs whose delivery folder is in this Drive */ programs?: number; /** Also connected to another studio */ shared?: boolean };

const readAccounts: Read<Acc[]> = v => (Array.isArray(v) && v.every(a => isRec(a) && typeof a.id === "string" && typeof a.googleEmail === "string" && typeof a.isPrimary === "boolean") ? v as Acc[] : null);
/** Where raw files go: what was chosen (null = the main account), and the account that is really used now. */
const RAW: Plan = {
  url: "/google-drive/raw-account", read: v => (isRec(v) && (v.chosenId === null || typeof v.chosenId === "string") && "usingEmail" in v ? v : null), what: "Raw files account",
  send: async f => { const r = await sendJson("PUT", "/google-drive/raw-account", { connectionId: f.rawAccount }); return { ...r, record: r.data && "chosenId" in r.data ? { ...r.data, rawAccount: r.data.chosenId } : null }; },
};

export function IntegrationsPane() {
  const [gen, setGen] = useState(0);
  const ofAccounts = useSection(`${API}/google-drive/accounts`, readAccounts, gen), known = useLast(ofAccounts), accounts = known ?? [];
  const load = () => setGen(g => g + 1);
  const raw = useSaver("raw-account", RAW), { load: readRaw } = raw;
  /** One change of the accounts at a time: making one the main while it is being disconnected has no sense. */
  const [busy, setBusy] = useState<string | null>(null), held = !!busy || raw.saving;
  // Another account, or another main one: where raw files go may be another one too.
  const which = known?.map(a => `${a.id}${a.isPrimary}`).join() ?? "", before = useRef(which);
  useEffect(() => { if (which === before.current) return; const first = !before.current; before.current = which; if (!first) void readRaw(); }, [which, readRaw]);
  /** The account whose storage is being looked at (Manage storage). */
  const [manage, setManage] = useState<Acc | null>(null);

  useEffect(() => {
    // Back from Google sign-in
    const p = new URLSearchParams(window.location.search);
    if (p.get("drive") === "connected") notify(p.get("shared") ? "Google Drive connected. This Google account is also connected to another studio, so both use the same space in it." : "Google Drive connected");
    else if (p.get("drive") === "error") notify(decodeURIComponent(p.get("msg") || "Couldn't connect Google Drive"), { error: true });
    if (p.has("drive")) window.history.replaceState({}, "", `${window.location.pathname}?pane=integrations`);
  }, []);

  /** Whatever the answer, the list is read again: it says how it is now. */
  async function act(a: Acc, method: "PATCH" | "DELETE", path: string, done: string, not: string) {
    setBusy(a.id);
    const r = await sendJson(method, `/google-drive/accounts/${a.id}${path}`, {});
    setBusy(null); load();
    if (r.status >= 200 && r.status < 300) notify(done);
    else notify(r.status === 404 ? `${a.googleEmail} is not connected any more.` : r.status ? `${not} ${r.status < 500 && r.message ? r.message : "Please try again."}` : `No answer came. The list below shows how it is now: try again if nothing changed.`, { error: true });
  }
  const setPrimary = (a: Acc) => { if (!held) void act(a, "PATCH", "/primary", `New programs go to ${a.googleEmail} now`, "The main account was not changed."); };
  async function disconnect(a: Acc) {
    if (held) return;
    if (!(await askConfirm({ title: `Disconnect ${a.googleEmail}?`, message: `${a.programs ? `${a.programs} program${a.programs === 1 ? " has its" : "s have their"} delivery folder in this Drive. Until you connect it again, StuPanel can't show, add or change files in ${a.programs === 1 ? "it" : "them"}. ` : ""}Files already in Drive stay there. New deliveries won't use this account.`, confirmLabel: "Disconnect", danger: true }))) return;
    void act(a, "DELETE", "", "Account disconnected", "It was not disconnected.");
  }
  async function connect() {
    try {
      const r = await apiFetch(`${API}/google-drive/connect-url`);
      if (!r.ok) throw new Error();
      window.location.href = (await r.json()).url;
    } catch { notify("Couldn't start Google sign-in. Please try again.", { error: true }); }
  }

  return (
    <>
      <Group title="Accounts" note="New program folders go to the main account. Switch it when a Drive gets full.">
        <div id="set-drive-accounts" className="sp-set-row scroll-mt-28 divide-y divide-[#EEEBF4]">
          {known && ofAccounts.state === "error" && <NotFresh className="m-3" what="Your accounts could not be read again. What you see is from before." onRetry={ofAccounts.retry} />}
          {!known ? (
            ofAccounts.state === "error" ? <NotLoaded what="Your Google Drive accounts did not load. They are still connected as they were." onRetry={ofAccounts.retry} className="py-10" /> : <Waiting s={ofAccounts} />
          ) : accounts.length === 0 ? (
            <div className="py-10 text-center px-4">
              <HardDrive className="sp-empty-icon" />
              <p className="text-sm font-semibold text-[#17151F]">No Google Drive connected</p>
              <p className="text-xs text-[#6B6680] mt-1">Connect one to deliver photos and videos straight to Drive.</p>
            </div>
          ) : accounts.map(a => (
            <div key={a.id} className="px-4 sm:px-5 py-4">
              <div className="flex items-start gap-3">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-[#17151F] truncate flex items-center gap-2">
                    {a.googleEmail}
                    {a.isPrimary && <span className="text-[11px] font-bold text-[#5B3FD0] bg-[#EEE8FD] px-2 py-0.5 rounded-full inline-flex items-center gap-1"><Star className="w-3 h-3 fill-current" />Main</span>}
                  </p>
                  <p className="text-xs text-[#6B6680] mt-0.5 tabular-nums">{a.usedStorageGb} GB of {a.totalStorageGb} GB used{typeof a.programs === "number" && <> · {a.programs} program{a.programs === 1 ? "" : "s"}</>}</p>
                  {a.rootName && <p className="text-xs text-[#6B6680] mt-0.5 break-words">Folder in Drive: <span className="font-semibold text-[#4A4658]">{a.rootName}</span></p>}
                  <div className="mt-2 h-1.5 bg-[#EEEBF4] rounded-full overflow-hidden max-w-xs">
                    <div className={cn("h-full rounded-full", a.usedPercent > 85 ? "bg-[#C2304F]" : a.usedPercent > 65 ? "bg-[#9E3A8C]" : "bg-[#7D5CEF]")}
                      style={{ width: `${Math.min(a.usedPercent, 100)}%` }} />
                  </div>
                  {a.usedPercent > 85 && <p className="text-xs text-[#C2304F] mt-1.5 flex items-center gap-1"><AlertTriangle className="w-3 h-3" />Almost full. Open Manage storage to free space, or add another account.</p>}
                  {a.shared && <p className="text-xs text-[#6B6680] mt-1.5">Also connected to another studio. Both use the same space in this Drive; each has its own folder.</p>}
                  {a.needsReconnect && (
                    <div className="mt-2.5 rounded-[14px] bg-[#FDECEF] px-3 py-2.5 flex flex-wrap items-center gap-2">
                      <p className="flex-1 min-w-[180px] text-xs font-semibold text-[#A3243F] flex items-start gap-1.5"><AlertTriangle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />Google no longer lets StuPanel use this account. Files can&apos;t be shown or added until you connect it again.</p>
                      <button type="button" onClick={connect} className="h-9 px-3.5 rounded-full bg-[#C2304F] text-white text-xs font-bold">Connect again</button>
                    </div>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-2 mt-3">
                {!a.isPrimary && (
                  <button onClick={() => setPrimary(a)} disabled={held}
                    className="h-9 px-3.5 rounded-full bg-[#EEE8FD] text-[#5B3FD0] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#E2D9FC] disabled:opacity-50">
                    <Star className="w-3.5 h-3.5" />Make main
                  </button>
                )}
                {!a.needsReconnect && (
                  <button type="button" onClick={() => setManage(a)}
                    className="h-9 px-3.5 rounded-full bg-[#F5F3FA] text-[#17151F] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#EEEBF4]">
                    <HardDrive className="w-3.5 h-3.5" />Manage storage
                  </button>
                )}
                {a.rootFolderUrl && (
                  <a href={a.rootFolderUrl} target="_blank" rel="noopener noreferrer"
                    className="h-9 px-3.5 rounded-full bg-[#F5F3FA] text-[#17151F] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#EEEBF4]">
                    <ExternalLink className="w-3.5 h-3.5" />Open Drive
                  </a>
                )}
                <button onClick={() => void disconnect(a)} disabled={held}
                  className="h-9 px-3.5 rounded-full bg-[#FDECEF] text-[#C2304F] text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 disabled:opacity-50">
                  {busy === a.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}Disconnect
                </button>
              </div>
            </div>
          ))}
          <button id="set-drive-add" onClick={connect}
            className="sp-set-row w-full px-4 sm:px-5 py-3.5 flex items-center gap-2 text-sm font-semibold text-[#5B3FD0] hover:bg-[#F7F4FE] scroll-mt-28">
            <Plus className="w-4 h-4" /> Add Google Drive account
          </button>
        </div>
      </Group>
      {accounts.length > 0 && <RawAccountGroup accounts={accounts} raw={raw} held={!!busy} />}
      {manage && <DriveStorage accountId={manage.id} email={manage.googleEmail} onClose={() => setManage(null)} onChanged={load} />}
    </>
  );
}

/** Which Google account raw (camera) files go to — can be a different, bigger Drive. */
function RawAccountGroup({ accounts, raw, held }: { accounts: Acc[]; raw: ReturnType<typeof useSaver>; /** The accounts are being changed. */ held: boolean }) {
  // Only what the server said counts as chosen; a choice on its way, or that did not go through, is marked as that.
  const chosen = raw.server?.chosenId as string | null | undefined, now = raw.shown && "rawAccount" in raw.shown ? raw.shown.rawAccount as string | null : chosen;
  const waits = raw.saving || raw.unsaved.length > 0, gone = typeof now === "string" && !accounts.some(a => a.id === now);
  const pick = (id: string | null) => { if (!held && !raw.saving && (id !== now || raw.unsaved.length)) void raw.save({ rawAccount: id }).then(ok => { if (ok) notify("Saved"); }); };
  const main = accounts.find(a => a.isPrimary);
  const opts: { id: string | null; label: string; sub?: string }[] = [
    { id: null, label: "Same as main account", sub: main?.googleEmail },
    ...accounts.map(a => ({ id: a.id, label: a.googleEmail, sub: `${Math.max(0, Math.round((a.totalStorageGb - a.usedStorageGb) * 10) / 10)} GB free` })),
  ];
  return (
    <>
    <Unsaved parts={[raw]} className="mb-3" />
    <Group title="Raw files" note={<>Raw files uploaded from a program go to a private “StuPanel Raw” folder on this account.<Hint text="Files already uploaded stay where they are." /></>}>
      <div id="set-raw-drive" className="sp-set-row scroll-mt-28 divide-y divide-[#EEEBF4]">
        {raw.server && raw.failed && <NotFresh className="m-3" what="This could not be read again. What you see is from before." onRetry={() => void raw.load()} />}
        {raw.server && gone && <p role="status" className="px-4 sm:px-5 py-3 text-[13px] text-[#5C3D00] bg-[#FFF6E5]">The account you chose is not connected any more.{raw.server.usingEmail ? ` Until you choose again, raw files go to ${String(raw.server.usingEmail)}.` : ""}</p>}
        {chosen === undefined ? (
          raw.failed ? <NotLoaded what="Which account raw files go to did not load, so it is not shown here." onRetry={() => void raw.load()} /> : <Waiting s={{ state: "loading", retry: () => {} }} />
        ) : opts.map(o => {
          const on = now === o.id;
          return (
            <button key={o.id ?? "main"} type="button" role="radio" aria-checked={on} disabled={held || raw.saving} onClick={() => pick(o.id)}
              className="w-full px-4 sm:px-5 py-3.5 flex items-center gap-3 text-left hover:bg-[#F7F4FE]">
              <span className={cn("w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0", on ? "border-[#7D5CEF]" : "border-[#CFC8DD]")}>
                {on && <span className="w-2.5 h-2.5 rounded-full bg-[#7D5CEF]" />}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-[#17151F] truncate">{o.label}</span>
                {o.sub && <span className="block text-xs text-[#6B6680] truncate">{o.sub}</span>}
              </span>
              {on && waits && <span role="status" className="ml-auto flex-shrink-0 text-xs font-semibold text-[#8A4F00] inline-flex items-center gap-1.5">{raw.saving ? <><Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden />Saving…</> : "Not saved"}</span>}
              {!on && waits && chosen === o.id && <span className="ml-auto flex-shrink-0 text-xs font-semibold text-[#4A4658]">In use now</span>}
            </button>
          );
        })}
      </div>
    </Group>
    </>
  );
}
