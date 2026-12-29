"use client";

/**
 * What didn't go through (Faisal 23-DEC-2026). First the other failures nobody is told about (Drive, copies, photos,
 * address, invites, missing emails), each with a button to where it is put right; then the emails that did not arrive (Faisal 23-DEC-2026): who, which email, why, and what to do: correct the address and
 * send again, ask on WhatsApp, or mark it done. Opened from the bell and from the red line beside an address.
 */
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, AtSign, Check, ChevronRight, Copy, Globe2, HardDrive, ImageOff, Loader2, MailCheck, MailX, MessageCircle, RotateCw, UserRound, UserX } from "lucide-react";
import { PushSwitch } from "@/components/push-switch";
import { pushState } from "@/lib/push";
import { apiFetch, API_URL as API } from "@/lib/api";
import { cn } from "@/lib/utils";
import { waLink } from "@/lib/portal-session";
import { EMAIL_PROBLEMS_CHANGED, emailProblemsChanged, useEmailProblems, type EmailProblem } from "@/lib/email-problems";
import { CARD_SHADOW, EmptyState, PageHeader, RowsSkeleton, Tile } from "@/components/ui/apple";
import { EmailTypo } from "@/components/email-typo";
import { notify } from "@/components/feedback";

const soft = "h-10 px-4 rounded-full bg-[#F5F3FA] hover:bg-[#EEEBF4] text-[13.5px] font-semibold text-[#17151F] inline-flex items-center gap-1.5 transition-colors disabled:opacity-50";
const main = "h-10 px-4 rounded-full bg-[#7D5CEF] hover:bg-[#6143CF] text-white text-[13.5px] font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50";
const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });
const fail = async (r: Response, or: string) => { const b = await r.json().catch(() => null); const m = Array.isArray(b?.message) ? b.message[0] : b?.message; return typeof m === "string" && m !== "NO_ACCESS" ? m : or; };

export default function EmailProblemsPage() {
  const list = useEmailProblems();
  const [open, setOpen] = useState("");
  useEffect(() => { const id = requestAnimationFrame(() => setOpen(new URLSearchParams(window.location.search).get("open") ?? "")); return () => cancelAnimationFrame(id); }, []);
  const others = useOthers();
  // Offered only here and only when it is off: without it a problem is seen first when StuPanel is opened.
  const [push, setPush] = useState(false);
  useEffect(() => { void pushState().then(x => setPush(x === "off" || x === "ios-install")).catch(() => {}); }, []);
  const loading = list === undefined || others === undefined;
  const failed = list === null || others === null;
  const none = !list?.length && !others?.length;
  const retry = <button type="button" className={soft} onClick={emailProblemsChanged}><RotateCw className="w-4 h-4" />Try again</button>;
  return (
    <div className="max-w-3xl mx-auto">
      <PageHeader icon={AlertTriangle} color="red" title="What didn't go through"
        sub="Emails, files, photos and invites that need you. Each one leaves the list once it is put right." />
      {loading ? <RowsSkeleton n={3} />
        : failed && none ? <EmptyState icon={AlertTriangle} title="Couldn't load the list" text="Check your internet and try again." action={retry} />
        : none ? <EmptyState icon={MailCheck} title="Everything went through" text="When an email, a file or an invite fails, it shows here and in your notifications." />
        : <div className="space-y-8">
            {failed && <div className="flex flex-wrap items-center gap-3 rounded-[16px] bg-[#FFF3E0] px-4 py-3 text-[13.5px] text-[#6B4100]"><span className="flex-1 min-w-[180px]">Part of the list couldn&apos;t load.</span>{retry}</div>}
            {!!others?.length && <ul className="space-y-3">{others.map(o => <Other key={o.key} o={o} />)}</ul>}
            {!!list?.length && (
              <section aria-labelledby="mails">
                <h2 id="mails" className="mb-3 px-1 text-[17px] font-bold text-[#17151F]">Emails that did not arrive</h2>
                <ul className="space-y-4">{list.map(p => <Card key={p.address} p={p} first={p.id === open || p.emails.some(e => e.id === open)} />)}</ul>
              </section>
            )}
          </div>}
      {!loading && push && <div className="mt-8"><PushSwitch what="new enquiries, messages, payments and anything that didn't go through" /></div>}
    </div>
  );
}

type OtherItem = { key: string; type: string; title: string; body: string; path: string; button: string; at: string; people?: { id: string; name: string; phone: string | null; path: string; note: string }[] };
function useOthers() {
  const [v, setV] = useState<OtherItem[] | null | undefined>(undefined);
  useEffect(() => {
    let on = true;
    const load = () => { void apiFetch(`${API}/studio-problems`).then(r => (r.ok ? r.json() : null)).then(d => (Array.isArray(d?.items) ? d.items as OtherItem[] : null)).catch(() => null).then(x => { if (on) setV(x); }); };
    load();
    window.addEventListener(EMAIL_PROBLEMS_CHANGED, load);
    return () => { on = false; window.removeEventListener(EMAIL_PROBLEMS_CHANGED, load); };
  }, []);
  return v;
}

const LOOK: Record<string, { icon: React.ElementType; color: string }> = {
  drive: { icon: HardDrive, color: "red" }, drive_full: { icon: HardDrive, color: "orchid" }, copy: { icon: Copy, color: "red" }, photos: { icon: ImageOff, color: "red" }, faces: { icon: ImageOff, color: "red" },
  domain: { icon: Globe2, color: "red" }, invite: { icon: UserX, color: "blue" }, no_email: { icon: AtSign, color: "deep" }, team_no_email: { icon: AtSign, color: "deep" },
};

function Other({ o }: { o: OtherItem }) {
  const look = LOOK[o.type] ?? { icon: AlertTriangle, color: "red" };
  return (
    <li className={cn("bg-white rounded-[20px] p-4 sm:p-5", CARD_SHADOW)}>
      <div className="flex items-start gap-3">
        <Tile icon={look.icon} color={look.color} size={40} />
        <div className="flex-1 min-w-0">
          <h2 className="text-[15.5px] font-bold text-[#17151F] break-words">{o.title}</h2>
          <p className="mt-0.5 text-[13.5px] leading-snug text-[#4A4658] break-words">{o.body}</p>
          {!o.people && <Link href={o.path} className={cn(soft, "mt-3")}>{o.button}<ChevronRight className="w-4 h-4" /></Link>}
        </div>
      </div>
      {o.people && (
        <ul className="mt-3 divide-y divide-[#EEEBF4]">
          {o.people.map(p => {
            const wa = p.phone ? waLink(p.phone, `Hi ${p.name.split(" ")[0]}, can you send me your email address? I need it for your program reminders.`) : null;
            return (
              <li key={p.id} className="py-2.5 flex flex-wrap items-center gap-2">
                <div className="flex-1 min-w-[140px]">
                  <p className="text-[14px] font-semibold text-[#17151F] break-words">{p.name}</p>
                  <p className="text-[12.5px] text-[#6B6680] break-words">{p.note}</p>
                </div>
                {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className={cn(soft, "bg-[#E7F5EE] hover:bg-[#D9EFE4] text-[#1F6B47]")}><MessageCircle className="w-4 h-4" />Ask</a>}
                <Link href={p.path} className={soft}>Add email</Link>
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}

function Card({ p, first }: { p: EmailProblem; first: boolean }) {
  const now = p.person?.email ?? "";
  // The person's address was corrected already: only sending is left.
  const fixed = !!now && !/\.internal$/i.test(now) && now.toLowerCase() !== p.address;
  // `aboutAddress` is off when later emails did arrive there: then this one may simply go again.
  const mustChange = (p.reason === "address" || p.reason === "spam") && p.aboutAddress && !fixed;
  const [mail, setMail] = useState(p.address);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => { if (first) ref.current?.scrollIntoView({ block: "center" }); }, [first]);

  const name = p.person?.name || p.address;
  const canEdit = p.person?.type === "client" && p.aboutAddress && !fixed;
  const wa = p.person?.phone && p.who !== "studio" ? waLink(p.person.phone, `Hi ${name.split(" ")[0]}, our email to ${p.address} did not reach you. Can you send me your correct email address?`) : null;
  const sendable = p.emails.filter(e => e.canSend);

  async function again(id: string) {
    const r = await apiFetch(`${API}/email-problems/${id}/again`, { method: "POST" });
    if (!r.ok) { setError(await fail(r, "Couldn't send it. Try again.")); return false; }
    const d = await r.json(); notify(`Sent again to ${d.to}`);
    return true;
  }
  async function run(key: string, fn: () => Promise<boolean>) {
    if (busy) return;
    setBusy(key); setError("");
    try { if (await fn()) emailProblemsChanged(); } catch { setError("No answer from StuPanel. Check your internet and try again."); }
    finally { setBusy(""); }
  }
  const save = () => run("save", async () => {
    const v = mail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { setError("Enter a full email address, like name@gmail.com."); return false; }
    if (v.toLowerCase() === p.address) { setError("This is the same address. Change it first."); return false; }
    const r = await apiFetch(`${API}/clients/${p.person!.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: v }) });
    if (!r.ok) { setError(await fail(r, "Couldn't save the address.")); return false; }
    // One email waiting: it goes at once. More: the studio picks which are still needed.
    if (sendable.length === 1 && p.emails.length === 1) await again(sendable[0].id);
    else notify("Address saved. Choose which emails to send again.");
    return true;
  });

  return (
    <li ref={ref} className={cn("bg-white rounded-[20px] p-4 sm:p-5", CARD_SHADOW, first && "ring-2 ring-[#7D5CEF]/50")}>
      <div className="flex items-start gap-3">
        <div className="flex-1 min-w-0">
          <h3 className="text-[16px] font-bold text-[#17151F] break-words">{name}</h3>
          {name !== p.address && <p className="text-[13.5px] text-[#6B6680] break-all">{p.address}</p>}
        </div>
        {p.person && p.person.type !== "studio" && (
          <Link href={p.person.type === "member" ? `/team/${p.person.id}` : `/clients/${p.person.id}`} className={cn(soft, "flex-shrink-0")}><UserRound className="w-4 h-4" />Open</Link>
        )}
      </div>
      <p className="mt-2.5 rounded-[14px] bg-[#FDECEF] px-3.5 py-2.5 text-[13.5px] leading-snug text-[#6E1C2D]">{p.reasonText}.{p.reason === "limit" ? " They start again on the 1st, or with a bigger plan." : ""}</p>
      {fixed && <p className="mt-2 text-[13.5px] text-[#1F6B47]">The address is now <b className="break-all">{now}</b>. Send the emails they still need.</p>}

      {canEdit && (
        <div className="mt-3">
          <label htmlFor={`mail-${p.id}`} className="block text-[13px] font-semibold text-[#4A4658] mb-1.5">Correct email address</label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input id={`mail-${p.id}`} type="email" inputMode="email" autoComplete="off" autoCapitalize="none" spellCheck={false} value={mail}
              onChange={e => { setMail(e.target.value); setError(""); }} onKeyDown={e => { if (e.key === "Enter") void save(); }}
              className="w-full sm:flex-1 min-w-0 h-11 px-3.5 rounded-[14px] bg-[#F5F3FA] text-[16px] sm:text-[14px] text-[#17151F] outline-none focus:ring-2 focus:ring-[#7D5CEF]/40" />
            <button type="button" onClick={save} disabled={!!busy || mail.trim().toLowerCase() === p.address} className={cn(main, "h-11 justify-center")}>
              {busy === "save" && <Loader2 className="w-4 h-4 animate-spin" />}{sendable.length === 1 && p.emails.length === 1 ? "Save and send again" : "Save address"}
            </button>
          </div>
          <EmailTypo value={mail} onFix={setMail} />
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-[13px] font-semibold text-[#A3243F]">{error}</p>}

      <ul className="mt-3 divide-y divide-[#EEEBF4]">
        {p.emails.map(e => (
          <li key={e.id} className="py-2.5 flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <p className="text-[14px] font-semibold text-[#17151F] break-words">{e.subject}</p>
              <p className="text-[12.5px] text-[#6B6680] tabular-nums">{when(e.at)}</p>
            </div>
            {e.canSend && !mustChange && (
              <button type="button" disabled={!!busy} onClick={() => run(e.id, () => again(e.id))} className={cn(fixed ? main : soft, "flex-shrink-0")}>
                {busy === e.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <RotateCw className="w-4 h-4" />}Send again
              </button>
            )}
          </li>
        ))}
      </ul>
      {p.more > 0 && <p className="text-[12.5px] text-[#6B6680]">And {p.more} older.</p>}

      <div className="mt-2 flex flex-wrap gap-2">
        {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className={cn(soft, "bg-[#E7F5EE] hover:bg-[#D9EFE4] text-[#1F6B47]")}><MessageCircle className="w-4 h-4" />Ask on WhatsApp</a>}
        <button type="button" disabled={!!busy} className={soft}
          onClick={() => run("done", async () => { const r = await apiFetch(`${API}/email-problems/${p.id}/done`, { method: "POST" }); if (!r.ok) { setError(await fail(r, "Couldn't mark it done.")); return false; } notify("Marked as done"); return true; })}>
          {busy === "done" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}Done
        </button>
      </div>
    </li>
  );
}
