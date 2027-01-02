"use client";
/**
 * Website → Address & domain → Your own domain. What StuPanel saved about the domain and what this page could find out
 * just now are told apart: "could not check" is never shown as working or as broken. One thing at a time, and each
 * press is for the domain this page shows.
 */
import { useRef, useState } from "react";
import { AlertTriangle, Check, CircleHelp, ExternalLink, Loader2 } from "lucide-react";
import { notify } from "@/components/feedback";
import { Field, inputCls } from "@/components/ui/form-kit";
import { NotFresh, NotLoaded } from "@/components/ui/section-state";
import { API_URL as API } from "@/lib/api";
import { sendJson } from "@/lib/saver";
import { isRec, useRecord } from "@/lib/use-section";
import { cn } from "@/lib/utils";
import { DomainGuide } from "./domain-guide";
import { Sec } from "./ed-kit";

type Dom = {
  allowed: boolean; ready: boolean; domain: string | null; main?: string; twin?: string | null; state: "pending" | "live" | null;
  error?: string | null; checkedAt?: string | null;
  records: { type: "A" | "CNAME" | "TXT"; name: string; value: string; why: string }[];
  parts?: { name: string; ok: boolean }[];
};
const readDom = (v: unknown): Dom | null => (isRec(v) && typeof v.allowed === "boolean" && Array.isArray(v.records) && (v.domain === null || typeof v.domain === "string") ? v as unknown as Dom : null);
const unsure = (status: number) => status === 0 || status >= 500;
const NO_ANSWER = "No answer came. Check your internet and try again.";

export function OwnDomain({ slug, studioName, address, onDomain }: { slug: string; studioName: string; address: string; onDomain: (domain: string | null, state: Dom["state"]) => void }) {
  const got = useRecord<Dom>(`${API}/site/domain`, readDom), dom = got.data;
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState<"" | "connect" | "check" | "code" | "remove">("");
  const going = useRef(false);
  /** The last "Check" of this page got no answer. */
  const [lost, setLost] = useState(false);
  const [step, setStep] = useState<null | "warn" | "code">(null);
  const [code, setCode] = useState("");
  const [to, setTo] = useState("");

  const show = (d: Dom) => { got.put(d); setLost(false); onDomain(d.domain, d.state); };
  /** One at a time. `null`: it did not happen, or nobody knows; it was told. */
  const call = async (kind: Exclude<typeof busy, "">, path: string, body: object) => {
    if (going.current) return null;
    going.current = true; setBusy(kind);
    try {
      const r = await sendJson("POST", `/site/domain${path}`, body, 60_000);
      if (r.status >= 200 && r.status < 300 && r.data) return { data: r.data, unsure: false };
      if (r.status === 409 && r.data?.code === "other_domain") { setStep(null); void got.load(); }
      if (!unsure(r.status)) { notify(r.message || "Something went wrong", { error: true }); return null; }
      return { data: null, unsure: true };
    } finally { going.current = false; setBusy(""); }
  };
  const connect = async () => {
    if (!input) return;
    const r = await call("connect", "", { domain: input }), d = readDom(r?.data);
    if (d) { show(d); setInput(""); notify("Domain added. Now add the records below"); }
    else if (r) { notify("No answer came. We look whether your domain was added.", { error: true }); void got.load(); }
  };
  const check = async () => {
    const r = await call("check", "/check", { domain: dom?.domain }), d = readDom(r?.data);
    if (d) { show(d); notify(unknown(d) ? "We could not check it just now" : d.state === "live" && !d.error ? "Your domain works" : "Not ready yet", unknown(d) ? { error: true } : undefined); }
    else if (r) setLost(true);
  };
  const sendCode = async () => {
    const r = await call("code", "/code", { domain: dom?.domain });
    if (typeof r?.data?.to === "string") { setTo(r.data.to); setStep("code"); notify("Code sent"); }
    else if (r) notify(NO_ANSWER, { error: true });
  };
  const remove = async () => {
    const r = await call("remove", "/remove", { code, domain: dom?.domain }), d = readDom(r?.data);
    if (d) { show(d); setStep(null); setCode(""); notify("Domain disconnected"); }
    else if (r) { notify("No answer came. We look whether it was disconnected.", { error: true }); void got.load(); }
  };

  const help = dom && !dom.domain ? "Have a domain like yourstudio.com? Connect it and your website opens there. Your stupanel.com address keeps working and sends visitors to it." : undefined;
  return (
    <Sec title="Your own domain" help={help}>
      {!dom ? (got.failed ? <NotLoaded what="Your domain could not load." onRetry={got.retry} /> : <div role="status" aria-label="Loading your domain" className="px-4 py-6 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-[#6B6680]" /></div>) : <>
        {got.failed && <NotFresh className="mx-4 mt-3" what="This is how your domain was a moment ago. We could not look at it again." onRetry={got.retry} busy={got.busy} />}
        {!dom.allowed ? <p className="px-4 py-3.5 text-[13px] text-[#6B6680]">Your plan doesn&apos;t include your own domain.</p>
          : !dom.domain ? (
            <Field label="Your domain" hint="Buy it from a domain company (Namecheap, GoDaddy, a .com.bd seller…) first. Type it without https://">
              {id => (
                <div className="flex gap-2 flex-wrap">
                  <input id={id} className={cn(inputCls, "flex-1 min-w-[220px]")} value={input} placeholder="yourstudio.com" autoCapitalize="none" spellCheck={false} inputMode="url" readOnly={!!busy}
                    onChange={e => setInput(e.target.value.trim().toLowerCase())} onKeyDown={e => { if (e.key === "Enter" && input) void connect(); }} />
                  <button type="button" disabled={!input || !!busy} onClick={() => void connect()} className="h-11 px-4 rounded-[12px] bg-[#17151F] disabled:opacity-40 text-white text-sm font-semibold inline-flex items-center gap-2">{busy === "connect" && <Loader2 className="w-4 h-4 animate-spin" />}Connect</button>
                </div>
              )}
            </Field>
          ) : <Connected dom={{ ...dom, domain: dom.domain }} lost={lost} busy={busy} slug={slug} studioName={studioName} address={address} onCheck={() => void check()} onLeave={() => { setCode(""); setStep("warn"); }} />}
      </>}
      {step && dom?.domain && <LeaveSheet domain={dom.domain} slug={slug} step={step} busy={busy} to={to} code={code} onCode={setCode} onClose={() => setStep(null)} onSend={() => void sendCode()} onRemove={() => void remove()} />}
    </Sec>
  );
}

/** The check itself could not be done: nothing was learned about the domain. */
const unknown = (d: Dom) => /^Could not check/.test(d.error ?? "");

const pillCls = "inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full";
function Connected({ dom, lost, busy, slug, studioName, address, onCheck, onLeave }: { dom: Dom & { domain: string }; lost: boolean; busy: string; slug: string; studioName: string; address: string; onCheck: () => void; onLeave: () => void }) {
  const unsureNow = lost || unknown(dom), live = dom.state === "live", broken = live && !!dom.error && !unknown(dom), works = live && !broken;
  const when = dom.checkedAt && !unsureNow ? new Date(dom.checkedAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }) : null;
  return (
    <div className="px-4 py-3.5">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="font-semibold text-[15px] text-[#17151F] break-all">{dom.domain}</span>
        {works ? <span className={cn(pillCls, unsureNow ? "bg-[#F1EEF8] text-[#4A4658]" : "bg-[#E7F6EC] text-[#187A42]")}><Check className="w-3.5 h-3.5" aria-hidden />{unsureNow ? "Worked when last checked" : "Working"}</span>
          : broken ? <span className={cn(pillCls, "bg-[#FDECEF] text-[#A3243F]")}>Stopped working</span>
          : <span className={cn(pillCls, "bg-[#FFF4E5] text-[#8A5200]")}>Waiting for the records</span>}
        {unsureNow && <span className={cn(pillCls, "bg-[#FFF4E5] text-[#8A5200]")}><CircleHelp className="w-3.5 h-3.5" aria-hidden />Not known now</span>}
        {works && <a href={`https://${dom.domain}`} target="_blank" rel="noopener noreferrer" className="ml-auto h-9 px-3 rounded-[10px] bg-[#F5F3FA] hover:bg-[#EEEBF4] text-[13px] font-semibold inline-flex items-center gap-1.5"><ExternalLink className="w-4 h-4" />Open</a>}
      </div>
      {unsureNow && (
        <NotFresh className="mt-3" what={works ? "We could not check your domain just now, so this is what we knew before. Nothing was changed." : "We could not check the records just now. This does not mean they are wrong."} onRetry={onCheck} busy={!!busy} action="Check again" />
      )}
      {works ? (
        <>
          <p className="text-[13px] text-[#4A4658] mt-1.5">Your website opens at <b>{dom.domain}</b>{dom.twin ? <> (and <b>{dom.twin}</b>)</> : null}. {slug}.stupanel.com sends visitors there. Keep the records at your domain company as they are.</p>
          {when && <p className="we-cap mt-1">Last checked {when}</p>}
        </>
      ) : <DomainGuide dom={unsureNow ? { ...dom, error: null } : dom} studioName={studioName} address={address} busy={!!busy} onCheck={onCheck} />}
      <div className="mt-3 flex gap-2 flex-wrap">
        {works && !unsureNow && <button type="button" disabled={!!busy} onClick={onCheck} className="h-10 px-4 rounded-full bg-[#F5F3FA] hover:bg-[#EEEBF4] text-[13px] font-semibold inline-flex items-center gap-2 disabled:opacity-50">{busy === "check" && <Loader2 className="w-4 h-4 animate-spin" />}Check now</button>}
        <button type="button" disabled={!!busy} onClick={onLeave} className="h-10 px-4 rounded-full border border-[#F3C9D2] text-[13px] font-semibold text-[#C2304F] hover:bg-[#FFF1F4] disabled:opacity-50">Disconnect domain</button>
      </div>
    </div>
  );
}

/** Disconnecting: what it means, then the code from the owner's email. */
function LeaveSheet({ domain, slug, step, busy, to, code, onCode, onClose, onSend, onRemove }: { domain: string; slug: string; step: "warn" | "code"; busy: string; to: string; code: string; onCode: (v: string) => void; onClose: () => void; onSend: () => void; onRemove: () => void }) {
  return (
    <>
      <div className="fixed inset-0 z-[60] bg-[#17151F]/45" onClick={() => !busy && onClose()} aria-hidden="true" />
      <div role="dialog" aria-modal="true" aria-labelledby="dom-title" className="fixed z-[70] inset-x-0 bottom-0 sm:inset-0 sm:m-auto sm:max-w-[480px] sm:h-fit max-h-[94dvh] overflow-y-auto bg-white rounded-t-[24px] sm:rounded-[24px] shadow-2xl p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 rounded-full bg-[#FFF1F4] text-[#C2304F] flex items-center justify-center flex-shrink-0"><AlertTriangle className="w-5 h-5" aria-hidden="true" /></span>
          <div className="min-w-0">
            <h2 id="dom-title" className="text-[17px] font-bold text-[#17151F]">{step === "warn" ? `Disconnect ${domain}?` : "Type the code from the email"}</h2>
            <p className="text-sm text-[#4A4658] mt-1">Your website stays at <b>{slug}.stupanel.com</b>.</p>
          </div>
        </div>
        {step === "warn" ? (
          <>
            <ul className="mt-4 space-y-2.5 text-[13px] leading-snug text-[#4A4658]">
              <li className="flex gap-2"><span aria-hidden="true">•</span><span>People who open <b>{domain}</b> won&apos;t see your website any more.</span></li>
              <li className="flex gap-2"><span aria-hidden="true">•</span><span>Links, cards and QR codes with this domain stop working, and Google drops it after some days.</span></li>
            </ul>
            <div className="mt-5 flex gap-2 justify-end">
              <button type="button" disabled={!!busy} onClick={() => onClose()} className="h-11 px-4 rounded-full bg-[#F5F3FA] hover:bg-[#EEEBF4] text-sm font-semibold">Keep it</button>
              <button type="button" disabled={!!busy} onClick={onSend} className="h-11 px-4 rounded-full bg-[#C2304F] hover:bg-[#A82843] disabled:opacity-40 text-white text-sm font-semibold inline-flex items-center gap-2">{busy === "code" && <Loader2 className="w-4 h-4 animate-spin" />}Send code to the owner</button>
            </div>
          </>
        ) : (
          <>
            <p className="mt-4 text-[13px] text-[#4A4658]">We sent a 6-digit code to <b>{to}</b>. It works for 15 minutes.</p>
            <label htmlFor="dom-code" className="sr-only">6-digit code</label>
            <input id="dom-code" value={code} onChange={e => onCode(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder="123456" autoFocus
              className="mt-3 h-12 w-full rounded-[12px] border border-[#E1DCEC] px-4 text-center text-xl font-semibold tracking-[.4em] tabular-nums outline-none focus:border-[#7D5CEF]" />
            <div className="mt-5 flex gap-2 justify-end flex-wrap">
              <button type="button" disabled={!!busy} onClick={onSend} className="h-11 px-4 rounded-full text-sm font-semibold text-[#5B3FD0] hover:bg-[#F1EEF8] mr-auto">Send again</button>
              <button type="button" disabled={!!busy} onClick={() => onClose()} className="h-11 px-4 rounded-full bg-[#F5F3FA] hover:bg-[#EEEBF4] text-sm font-semibold">Cancel</button>
              <button type="button" disabled={!!busy || code.length !== 6} onClick={onRemove} className="h-11 px-4 rounded-full bg-[#C2304F] hover:bg-[#A82843] disabled:opacity-40 text-white text-sm font-semibold inline-flex items-center gap-2">{busy === "remove" && <Loader2 className="w-4 h-4 animate-spin" />}Disconnect</button>
            </div>
          </>
        )}
      </div>
    </>
  );
}
