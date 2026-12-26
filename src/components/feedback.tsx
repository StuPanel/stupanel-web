"use client";

/**
 * App-wide toasts and confirm dialogs in the StuPanel style (DESIGN_SYSTEM §6),
 * replacing the browser's grey alert() / confirm() boxes.
 *
 *   notify("Saved")                       → white pill toast, top centre, 2.6s
 *   notify("Delete failed", { error: true })
 *   if (!(await askConfirm({ message: "Delete this?", danger: true }))) return;
 *
 * <FeedbackHost /> is mounted once in the root layout.
 */

import { useEffect, useState } from "react";
import { AlertTriangle, Check, Mail, X } from "lucide-react";
import { jumpToField } from "@/lib/jump-to-field";
import { EMAIL_PROBLEM_EVENT } from "@/lib/api";
import { WhoHost } from "@/components/who-gets-email";

type Toast = { id: number; text: string; error: boolean };
type Ask = {
  title?: string; message: string; confirmLabel?: string; cancelLabel?: string; danger?: boolean;
  /** A happy yes (accept, confirm): a tick instead of the warning sign. */
  positive?: boolean;
  /** A third, red choice under the buttons (e.g. "Delete forever"). */
  extraLabel?: string;
  resolve: (ok: boolean | "extra") => void;
};

type Prompt = {
  title: string; message?: string; value: string; placeholder?: string; confirmLabel?: string;
  /** Picks to choose from (e.g. existing folders); typing a new one is allowed too. */
  suggestions?: string[];
  resolve: (v: string | null) => void;
};

let pushToast: ((t: Toast) => void) | null = null;
let pushPrompt: ((p: Prompt) => void) | null = null;
let pushAsk: ((a: Ask) => void) | null = null;
type Mail = { title: string; message: string; both: string; only: string; resolve: (v: "email" | "quiet" | null) => void };
let pushMail: ((m: Mail) => void) | null = null;
let seq = 0;

/** The email of the change just made did not go: a "Sent to…" from the page is not shown for these seconds. */
let mailFailedAt = 0;
export const mailJustFailed = () => Date.now() - mailFailedAt < 4000;
export function notify(text: string, opts?: { error?: boolean }) {
  if (!opts?.error && mailJustFailed() && /e-?mail|sent to|reminder sent|got an/i.test(text)) return;
  const t = { id: ++seq, text, error: !!opts?.error };
  if (t.error) jumpToField(undefined, { toMessage: false }); // an empty required field in the open form, if any
  // Something was saved: the open forms have nothing unsaved any more (see sheet-behavior.tsx).
  else if (typeof document !== "undefined") document.querySelectorAll<HTMLElement>(".sp-drawer[data-sp-dirty]").forEach(d => d.removeAttribute("data-sp-dirty"));
  if (pushToast) pushToast(t);
  else if (typeof window !== "undefined") window.alert(text); // host not mounted yet
}

export function askConfirm(opts: Omit<Ask, "resolve" | "extraLabel">): Promise<boolean> {
  return new Promise((resolve) => {
    if (pushAsk) pushAsk({ ...opts, resolve: (v) => resolve(v === true) });
    else resolve(typeof window !== "undefined" ? window.confirm(opts.message) : false);
  });
}

/** "Change and email" / "Change only" (Settings → Notifications → Ask before emailing a client). null = cancelled. */
export function askMail(opts: Omit<Mail, "resolve">): Promise<"email" | "quiet" | null> {
  return new Promise((resolve) => {
    if (pushMail) pushMail({ ...opts, resolve });
    else resolve(typeof window !== "undefined" && window.confirm(`${opts.message}\n\nOK = ${opts.both}, Cancel = ${opts.only}`) ? "email" : "quiet");
  });
}

/**
 * Closing a form that has unsaved typing. "stay" = keep editing.
 * With `draft` there is a third way out: keep it as a draft (new program).
 */
export function askLeave(opts?: { draft?: boolean; what?: string }): Promise<"stay" | "draft" | "discard"> {
  return new Promise((resolve) => {
    if (!pushAsk) { resolve(typeof window !== "undefined" && window.confirm("Discard what you typed?") ? "discard" : "stay"); return; }
    if (opts?.draft) pushAsk({
      title: `This ${opts.what ?? "form"} isn't saved yet`,
      message: "Keep it as a draft and finish it later, or discard it.",
      cancelLabel: "Keep editing", confirmLabel: "Save as draft", extraLabel: "Discard",
      resolve: (v) => resolve(v === true ? "draft" : v === "extra" ? "discard" : "stay"),
    });
    else pushAsk({
      title: "Discard your changes?",
      message: "What you typed here isn't saved yet.",
      cancelLabel: "Keep editing", confirmLabel: "Discard", danger: true,
      resolve: (v) => resolve(v === true ? "discard" : "stay"),
    });
  });
}

/**
 * Deleting a Google Drive file/folder from StuPanel: "Move to trash" (can be restored in Drive
 * for 30 days) or "Delete forever" (asks once more). Returns null when cancelled.
 */
export async function askDriveDelete(what: string): Promise<"trash" | "forever" | null> {
  const first = await new Promise<boolean | "extra">((resolve) => {
    if (pushAsk) pushAsk({
      title: `Delete ${what}?`,
      message: "It moves to Google Drive's trash — you can restore it there for 30 days.",
      confirmLabel: "Move to trash", danger: true, extraLabel: "Delete forever", resolve,
    });
    else resolve(typeof window !== "undefined" && window.confirm(`Delete ${what}?`));
  });
  if (first === true) return "trash";
  if (first !== "extra") return null;
  const sure = await askConfirm({
    title: "Delete forever?",
    message: `${what} will be removed from Google Drive for good. This can't be undone.`,
    confirmLabel: "Delete forever", danger: true,
  });
  return sure ? "forever" : null;
}

/** Ask for a short text (a new name, a folder). Returns null when cancelled. */
export function askText(opts: Omit<Prompt, "resolve">): Promise<string | null> {
  return new Promise((resolve) => {
    if (pushPrompt) pushPrompt({ ...opts, resolve });
    // Some browsers (the Claude desktop app, in-app webviews) throw on window.prompt.
    else { try { resolve(typeof window !== "undefined" ? window.prompt(opts.title, opts.value) : null); } catch { resolve(null); } }
  });
}

/**
 * Copy text and say so. Where the browser won't copy (an in-app browser, no permission), the text opens in a
 * box to copy by hand instead of a "copied" that isn't true.
 */
export async function copyText(text: string, what = "Link") {
  try {
    await navigator.clipboard.writeText(text);
    notify(`${what} copied`);
  } catch {
    await askText({ title: `Copy this ${what.toLowerCase()}`, message: "Copying didn't work here. Select it and copy it.", value: text, confirmLabel: "Done" });
  }
}

export function FeedbackHost() {
  const [toast, setToast] = useState<Toast | null>(null);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [mail, setMail] = useState<Mail | null>(null);
  const [text, setText] = useState("");

  useEffect(() => {
    pushToast = (t) => setToast(t);
    pushAsk = (a) => setAsk(a);
    pushPrompt = (p) => { setText(p.value); setPrompt(p); };
    pushMail = (m) => setMail(m);
    // Said at once, whatever page the button was on (lib/api.ts).
    const onMail = (e: Event) => {
      const d = (e as CustomEvent<{ to?: string; reason?: string }>).detail;
      mailFailedAt = Date.now();
      setToast(null);
      setAsk({ title: "The email was not sent", message: `${d?.to ? `To ${d.to}. ` : ""}${d?.reason ?? "The email could not be sent"}. Everything else is saved.`, confirmLabel: "See what to do", cancelLabel: "Close", resolve: (v) => { if (v === true) window.location.assign("/email-problems"); } });
    };
    window.addEventListener(EMAIL_PROBLEM_EVENT, onMail);
    return () => { window.removeEventListener(EMAIL_PROBLEM_EVENT, onMail); pushToast = null; pushAsk = null; pushPrompt = null; pushMail = null; };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast((cur) => (cur?.id === toast.id ? null : cur)), 2600);
    return () => clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    if (!ask) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); close(false); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ask]);

  useEffect(() => {
    if (!mail) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); closeMail(null); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mail]);

  function closeMail(v: "email" | "quiet" | null) {
    mail?.resolve(v);
    setMail(null);
  }

  function closePrompt(v: string | null) {
    prompt?.resolve(v);
    setPrompt(null);
  }

  function close(ok: boolean | "extra") {
    ask?.resolve(ok);
    setAsk(null);
  }

  return (
    <>
      <WhoHost />
      {toast && (
        <div key={toast.id} role="status" className={`sp-toast ${toast.error ? "sp-toast--err" : ""}`}>
          {toast.error ? <X /> : <Check />}
          <span className="text-sm font-semibold">{toast.text}</span>
        </div>
      )}

      {prompt && (
        <>
          <div className="sp-backdrop z-[90]" onClick={() => closePrompt(null)} />
          <div className="fixed inset-0 z-[91] flex items-center justify-center p-4 pointer-events-none">
            <form role="dialog" aria-modal="true" className="sp-modal pointer-events-auto w-full max-w-sm p-6"
              onSubmit={e => { e.preventDefault(); closePrompt(text); }}
              onKeyDown={e => { if (e.key === "Escape") { e.preventDefault(); closePrompt(null); } }}>
              <h3 className="font-bold text-[#17151F] text-lg">{prompt.title}</h3>
              {prompt.message && <p className="text-[#6B6680] text-sm mt-1.5">{prompt.message}</p>}
              <input autoFocus value={text} onChange={e => setText(e.target.value)} placeholder={prompt.placeholder}
                onFocus={e => { const dot = e.target.value.lastIndexOf("."); e.target.setSelectionRange(0, dot > 0 ? dot : e.target.value.length); }}
                className="mt-4 w-full h-11 px-3 rounded-xl bg-[#F5F3FA] text-[#17151F] text-sm outline-none focus:ring-2 focus:ring-[#7D5CEF]/40" />
              {!!prompt.suggestions?.length && (
                <div className="mt-2 max-h-40 overflow-y-auto flex flex-wrap gap-1.5">
                  {prompt.suggestions.map(sug => (
                    <button key={sug} type="button" onClick={() => setText(sug)}
                      className={`h-7 px-2.5 rounded-full text-[12px] font-semibold border ${text === sug ? "bg-[#17151F] text-white border-[#17151F]" : "bg-white text-[#4A4658] border-[#E6E2EE]"}`}>
                      {sug || "Main folder"}
                    </button>
                  ))}
                </div>
              )}
              <div className="flex gap-3 mt-6">
                <button type="button" onClick={() => closePrompt(null)}
                  className="flex-1 h-11 rounded-full bg-[#F5F3FA] text-[#17151F] text-sm font-semibold hover:bg-[#EEEBF4] transition-colors">Cancel</button>
                <button type="submit"
                  className="flex-1 h-11 rounded-full bg-[#7D5CEF] hover:bg-[#6143CF] text-white text-sm font-semibold transition-colors">{prompt.confirmLabel ?? "Save"}</button>
              </div>
            </form>
          </div>
        </>
      )}

      {mail && (
        <>
          <div className="sp-backdrop z-[90]" onClick={() => closeMail(null)} />
          <div className="fixed inset-0 z-[91] flex items-center justify-center p-4 pointer-events-none">
            <div role="alertdialog" aria-modal="true" aria-labelledby="sp-mail-t" className="sp-modal pointer-events-auto w-full max-w-sm p-6 text-center">
              <div className="w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-4 bg-[#EEE8FD]">
                <Mail className="w-7 h-7 text-[#5B3FD0]" />
              </div>
              <h3 id="sp-mail-t" className="font-bold text-[#17151F] text-lg">{mail.title}</h3>
              <p className="text-[#6B6680] text-sm mt-2 break-words">{mail.message}</p>
              <div className="flex flex-col gap-2.5 mt-6">
                <button autoFocus onClick={() => closeMail("email")}
                  className="h-11 rounded-full bg-[#7D5CEF] hover:bg-[#6143CF] text-white text-sm font-semibold transition-colors">
                  {mail.both}
                </button>
                <button onClick={() => closeMail("quiet")}
                  className="h-11 rounded-full bg-[#F5F3FA] text-[#17151F] text-sm font-semibold hover:bg-[#EEEBF4] transition-colors">
                  {mail.only}
                </button>
                <button onClick={() => closeMail(null)}
                  className="h-9 rounded-full text-[13px] font-semibold text-[#6B6680] hover:bg-[#F5F3FA] transition-colors">
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {ask && (
        <>
          <div className="sp-backdrop z-[90]" onClick={() => close(false)} />
          <div className="fixed inset-0 z-[91] flex items-center justify-center p-4 pointer-events-none">
            <div role="alertdialog" aria-modal="true" className="sp-modal pointer-events-auto w-full max-w-sm p-6 text-center">
              <div className={`w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-4 ${ask.danger ? "bg-[#FDECEF]" : "bg-[#EEE8FD]"}`}>
                {ask.positive ? <Check className="w-7 h-7 text-[#5B3FD0]" /> : <AlertTriangle className={`w-7 h-7 ${ask.danger ? "text-[#C2304F]" : "text-[#5B3FD0]"}`} />}
              </div>
              <h3 className="font-bold text-[#17151F] text-lg">{ask.title ?? "Are you sure?"}</h3>
              <p className="text-[#6B6680] text-sm mt-2 whitespace-pre-line">{ask.message}</p>
              <div className="flex flex-wrap gap-3 mt-6">
                <button autoFocus onClick={() => close(false)}
                  className="flex-1 h-11 px-4 whitespace-nowrap rounded-full bg-[#F5F3FA] text-[#17151F] text-sm font-semibold hover:bg-[#EEEBF4] transition-colors">
                  {ask.cancelLabel ?? "Cancel"}
                </button>
                <button onClick={() => close(true)}
                  className={`flex-1 h-11 px-4 whitespace-nowrap rounded-full text-white text-sm font-semibold transition-colors ${ask.danger ? "bg-[#C2304F] hover:opacity-90" : "bg-[#7D5CEF] hover:bg-[#6143CF]"}`}>
                  {ask.confirmLabel ?? (ask.danger ? "Delete" : "Confirm")}
                </button>
              </div>
              {ask.extraLabel && (
                <button onClick={() => close("extra")}
                  className="mt-3 h-9 px-4 rounded-full text-[13px] font-semibold text-[#C2304F] hover:bg-[#FDECEF] transition-colors">
                  {ask.extraLabel}
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </>
  );
}
