"use client";
/**
 * Settings → Security → Studio owner: give the studio to someone else. Nothing changes until they accept from
 * the email (7 days); the owner can cancel before that.
 */
import { useState } from "react";
import { Crown, Loader2 } from "lucide-react";
import { API_URL as API } from "@/lib/api";
import { isRec, listOf, useRecord, useSection, type Read } from "@/lib/use-section";
import { sendJson } from "@/lib/saver";
import { saidNo } from "@/lib/open-send";
import { went, whyNot } from "@/lib/confirmed";
import { NotFresh, NotLoaded } from "@/components/ui/section-state";
import { notify } from "@/components/feedback";
import { cn } from "@/lib/utils";
import { inputCls } from "@/components/ui/form-kit";

type Pending = { id: string; toEmail: string; toName: string | null; keepOld: boolean; expiresAt: string };
type State = { pending: Pending | null };
type Member = { id: string; name: string; email: string; role: string };
/** "No invitation" comes in words: an answer that is empty or cut off is not the same. */
const readPending: Read<State> = v => (isRec(v) && "pending" in v && (v.pending === null || (isRec(v.pending) && typeof v.pending.id === "string" && typeof v.pending.toEmail === "string" && typeof v.pending.expiresAt === "string")) ? v as State : null);
const readMembers = listOf<Member>(m => isRec(m) && typeof m.id === "string" && typeof m.name === "string" && typeof m.email === "string");

const btn = "h-10 px-4 rounded-full text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50";
const lbl = "block text-[13px] font-semibold text-[#4A4658] mb-1.5";
const day = (d: string) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

function Choice({ on, onClick, title, text }: { on: boolean; onClick: () => void; title: string; text: string }) {
  return (
    <button type="button" role="radio" aria-checked={on} onClick={onClick}
      className={cn("text-left rounded-[14px] border-2 px-3.5 py-2.5 min-h-[56px]", on ? "border-[#7D5CEF] bg-[#F5F3FA]" : "border-[#ECE9F2] hover:bg-[#F7F5FB]")}>
      <span className="block text-[14px] font-semibold text-[#17151F]">{title}</span>
      <span className="block text-[12.5px] text-[#6B6680] mt-0.5">{text}</span>
    </button>
  );
}

export function OwnershipPanel() {
  const now = useRecord(`${API}/account/ownership?told=1`, readPending), pending = now.data?.pending;
  const [open, setOpen] = useState(false);
  const people = useSection(open ? `${API}/account/ownership/candidates` : "", readMembers), members = people.data;
  const [picked, setPicked] = useState<"member" | "email" | null>(null);
  // Nobody in the team to choose: a new email, unless the person chose themselves.
  const to = picked ?? (members && !members.length ? "email" : "member");
  const [memberId, setMemberId] = useState("");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [keepOld, setKeepOld] = useState(true);
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const chosen = members?.find(m => m.id === memberId), target = (to === "member" ? chosen?.email ?? "" : email).trim().toLowerCase();

  if (now.failed && now.status === 403) return <p className="px-4 sm:px-5 py-4 text-[13.5px] text-[#6B6680]">Only the studio owner can give the studio to someone else.</p>;
  if (pending === undefined) return now.failed && !now.busy ? <NotLoaded what="This did not load, so we can't say if an invitation is waiting." onRetry={now.retry} /> : <div role="status" aria-label="Loading" className="px-4 sm:px-5 py-4"><Loader2 className="w-5 h-5 animate-spin text-[#7D5CEF]" /></div>;
  const old = now.failed && <NotFresh className="m-3" what="This could not be read again. What you see is from before." onRetry={now.retry} busy={now.busy} />;

  async function send() {
    if (busy || !target) return;
    setBusy(true); setErr("");
    const r = await sendJson("POST", "/account/ownership", to === "member" ? { toUserId: memberId, keepOld, password: pw } : { toEmail: email, toName: name, keepOld, password: pw });
    const state = went(r) ? readPending({ pending: r.data }, new URLSearchParams()) : saidNo(r.status) ? null : await now.load();
    setBusy(false);
    // Without a clear answer: it is there when StuPanel has an invitation for this person.
    const made = state?.pending && (went(r) || state.pending.toEmail.toLowerCase() === target) ? state.pending : null;
    if (!made) return setErr(whyNot(r, state ? "No answer came, and no invitation is waiting. Try again." : "No answer came, so the invitation may or may not be sent. Load this page again before you send another one."));
    if (went(r)) now.put({ pending: made });
    setOpen(false); setPw("");
    if (r.data?.emailed === false) notify(`The invitation is made, but the email to ${made.toEmail} did not go out. Cancel it and send it again.`, { error: true });
    else notify(went(r) ? `Invitation sent to ${made.toEmail}` : `The invitation for ${made.toEmail} is waiting. Ask them if the email came.`);
  }
  async function cancel() {
    if (busy) return;
    setBusy(true);
    const r = await sendJson("POST", "/account/ownership/cancel", {}), state = await now.load();
    setBusy(false);
    // Not waiting any more, and this person may still read it as the owner: it was cancelled, not accepted.
    if (state ? !state.pending : went(r)) notify("Cancelled — you are still the owner");
    else notify(whyNot(r, state ? "It is not cancelled yet. Try again." : "No answer came, so it may or may not be cancelled. Load it again to see."), { error: true });
  }

  if (pending) {
    return (
      <>{old}<div className="px-4 sm:px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-3">
        <Crown className="w-5 h-5 text-[#B45309] flex-shrink-0" />
        <p className="text-[14px] text-[#17151F] flex-1">Waiting for <b>{pending.toName || pending.toEmail}</b> ({pending.toEmail}) to accept, until {day(pending.expiresAt)}. You are the owner until then; after it, you {pending.keepOld ? "stay as a manager" : "leave the studio"}.</p>
        <button type="button" disabled={busy} onClick={() => void cancel()} className={cn(btn, "border border-[#E3DFEC] text-[#C2304F]")}>{busy && <Loader2 className="w-4 h-4 animate-spin" />}Cancel</button>
      </div></>
    );
  }

  return (
    <>{old}<div className="px-4 sm:px-5 py-4 space-y-3">
      <div className="flex items-start gap-3">
        <p className="text-[13.5px] text-[#4A4658] flex-1">Selling the studio, or someone else should run it? Make them the owner. They control the plan, the team and all the data; the studio&apos;s email becomes theirs.</p>
        {!open && <button type="button" onClick={() => setOpen(true)} className={cn(btn, "border border-[#E3DFEC] text-[#4A4658] bg-white flex-shrink-0")}>Give the studio</button>}
      </div>
      {open && (
        <div className="space-y-3">
          <div className="grid sm:grid-cols-2 gap-2" role="radiogroup" aria-label="New owner">
            <Choice on={to === "member"} onClick={() => setPicked("member")} title="Someone in my team" text={!members ? (people.state === "error" ? "Your team did not load" : "Loading your team…") : members.length ? `${members.length} ${members.length === 1 ? "person" : "people"} can be chosen` : "Nobody in your team signs in with an email"} />
            <Choice on={to === "email"} onClick={() => setPicked("email")} title="A new email" text="Someone not on StuPanel yet, or another email" />
          </div>
          {to === "member" && !members ? (
            people.state === "error" ? <NotLoaded what="Your team did not load, so nobody can be chosen yet." onRetry={people.retry} className="py-4" /> : <div role="status" aria-label="Loading" className="py-4 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-[#7D5CEF]" /></div>
          ) : to === "member" ? (
            <label className="block"><span className={lbl}>New owner</span>
              <select value={memberId} onChange={e => setMemberId(e.target.value)} className={inputCls}>
                <option value="">Choose…</option>
                {members!.map(m => <option key={m.id} value={m.id}>{m.name} — {m.email}</option>)}
              </select>
            </label>
          ) : (
            <div className="grid sm:grid-cols-2 gap-3">
              <label className="block"><span className={lbl}>Their email</span><input type="email" value={email} onChange={e => setEmail(e.target.value)} className={inputCls} /></label>
              <label className="block"><span className={lbl}>Their name</span><input value={name} onChange={e => setName(e.target.value)} className={inputCls} /></label>
            </div>
          )}
          <div className="grid sm:grid-cols-2 gap-2" role="radiogroup" aria-label="After the change">
            <Choice on={keepOld} onClick={() => setKeepOld(true)} title="I stay as a manager" text="You keep working in the studio" />
            <Choice on={!keepOld} onClick={() => setKeepOld(false)} title="I leave the studio" text="Your email is then free for your own studio" />
          </div>
          <label className="block"><span className={lbl}>Your password</span><input type="password" value={pw} onChange={e => setPw(e.target.value)} autoComplete="current-password" className={inputCls} /></label>
          {err && <p role="alert" className="text-[13px] font-semibold text-[#C2304F] bg-[#FDECEF] px-3.5 py-2.5 rounded-[12px]">{err}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy || !target || !!old} onClick={() => void send()} className={cn(btn, "bg-[#7D5CEF] text-white")}>{busy && <Loader2 className="w-4 h-4 animate-spin" />}Send the invitation</button>
            <button type="button" disabled={busy} onClick={() => { setOpen(false); setErr(""); setPw(""); }} className={cn(btn, "text-[#4A4658]")}>Close</button>
          </div>
          <p className="text-[12px] text-[#6B6680]">They get an email with a link (7 days). Nothing changes until they accept, and you can cancel before that.</p>
        </div>
      )}
    </div></>
  );
}
