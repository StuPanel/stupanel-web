"use client";

import { useState } from "react";
import { EmailLogGroup } from "./email-log";
import { forgetEmailPrefs } from "@/lib/ask-email";
import { ProgramRulesGroup, ShiftsGroup } from "./studio-setup";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { StudioLogo } from "@/components/studio-logo";
import { BUTTON_WORDS, type ButtonKind } from "@/components/public/studio-buttons";
import { Group, NoStudio, NumberField, Row, Switch, TextArea, TextField, useSettings } from "../_ui";
import { EmailUsageGroup } from "./email-usage";
import { ChevronDown, Clock3 } from "lucide-react";

// ─── Programs ────────────────────────────────────────────────────────────────
export function ShiftsPane() {
  return <ShiftsGroup />;
}

export function BookingsPane() {
  const { data, patch } = useSettings();
  return (
    <>
      <ProgramRulesGroup />
      <Group title="Cancellation" note="Clients can read it on each program in their portal. Leave empty to show nothing.">
        <Row id="defaultCancellationPolicy" label="Cancellation policy" stack>
          <TextArea label="Cancellation policy" rows={4} value={data.defaultCancellationPolicy ?? ""}
            placeholder={"e.g.\n1. Cancelling within 7 days of the event keeps the advance.\n2. One free date change with 14 days notice."}
            onCommit={v => patch({ defaultCancellationPolicy: v })} />
        </Row>
      </Group>
    </>
  );
}

// ─── Client portal ────────────────────────────────────────────────────────────
const PORTAL_TABS = [
  { key: "portalShowQuotes", label: "Quotes", hint: "Quotations you sent them" },
  { key: "portalShowInvoices", label: "Invoices", hint: "Their invoices, to view and download" },
  { key: "portalShowPayments", label: "Payments", hint: "Everything they have paid" },
  { key: "portalShowMessages", label: "Messages", hint: "Chat with your studio" },
];

const BUTTONS: { kind: ButtonKind; name: string; field: string }[] = [
  { kind: "website", name: "Website", field: "website" }, { kind: "facebook", name: "Facebook", field: "facebookUrl" }, { kind: "instagram", name: "Instagram", field: "instagramUrl" },
  { kind: "youtube", name: "YouTube", field: "youtubeUrl" }, { kind: "tiktok", name: "TikTok", field: "tiktokUrl" },
];
/** "Visit website", "Follow"… beside the studio's logo on the portal and on delivery links. The address comes from Website & social. */
function PortalButtons() {
  const { data, studio, patchStudio } = useSettings();
  const on = studio!.portal!.buttons;
  const save = (buttons: typeof on) => void patchStudio("portal", { buttons });
  const host = (u: string) => u.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");
  return (
    <Group title="Buttons beside your name" note="Up to three, at the top of the client portal and of every delivery link. On a phone the first one shows at the top and the others at the bottom.">
      <div id="set-portalButtons" className="px-4 sm:px-5 py-4 scroll-mt-28">
        <div className="rounded-[16px] bg-[#F3F1F8] px-3 h-16 flex items-center gap-2.5 overflow-hidden" aria-label="How it looks">
          <StudioLogo url={data.logoUrl} name={data.name} size={36} />
          <span className="flex-1 min-w-0 truncate text-[14.5px] font-extrabold text-[#17151F]">{data.name}</span>
          {on.filter(b => data[BUTTONS.find(x => x.kind === b.kind)!.field]).map((b, i) => <span key={b.kind} className={cn("h-9 px-3.5 rounded-full text-[12.5px] font-bold inline-flex items-center whitespace-nowrap", i === 0 ? "bg-[#17151F] text-white" : "hidden sm:inline-flex bg-white text-[#17151F]")}>{b.label || BUTTON_WORDS[b.kind]}</span>)}
        </div>
      </div>
      {BUTTONS.map(x => {
        const url = String(data[x.field] ?? "").trim(), b = on.find(o => o.kind === x.kind), full = !b && on.length >= 3;
        return (
          <div key={x.kind}>
            <Row label={x.name} hint={url ? (full ? "Three are on already" : host(url)) : <>No address yet. <Link href="/settings?pane=online" className="font-semibold text-[#5B3FD0] hover:underline">Add it in Website &amp; social</Link></>} disabled={!url && !b}>
              <Switch label={x.name} on={!!b && !!url} disabled={!url || full} onChange={v => save(v ? [...on, { kind: x.kind, label: "" }] : on.filter(o => o.kind !== x.kind))} />
            </Row>
            {b && url && (
              <div className="px-4 sm:px-5 pb-4 -mt-1">
                <TextField label={`Words on the ${x.name} button`} maxLength={24} value={b.label} placeholder={BUTTON_WORDS[x.kind]} onCommit={v => save(on.map(o => (o.kind === x.kind ? { ...o, label: v.trim() } : o)))} />
              </div>
            )}
          </div>
        );
      })}
    </Group>
  );
}

export function PortalPane() {
  const { data, patch, studio } = useSettings();
  return (
    <>
      <Group title="Welcome" note="Shown at the top of the portal. Leave empty for the standard greeting.">
        <Row id="portalWelcomeMessage" label="Welcome message" stack>
          <TextArea label="Welcome message" rows={3} maxLength={300} value={data.portalWelcomeMessage ?? ""}
            placeholder={`Welcome to ${data.name ?? "our studio"}! Here you'll find your programs, invoices and photos.`}
            onCommit={v => patch({ portalWelcomeMessage: v })} />
        </Row>
      </Group>
      {!studio ? <NoStudio /> : studio.portal && <PortalButtons />}
      <Group title="Tabs clients see" note="Changes apply to every client's portal right away.">
        <Row label="Programs" hint="Always shown"><Switch label="Programs" on onChange={() => {}} disabled /></Row>
        {PORTAL_TABS.map(t => (
          <Row key={t.key} id={t.key} label={t.label} hint={t.hint}>
            <Switch label={t.label} on={data[t.key] ?? true} onChange={v => patch({ [t.key]: v })} />
          </Row>
        ))}
      </Group>
    </>
  );
}

// ─── Notifications ────────────────────────────────────────────────────────────
type Prefs = { studio: Record<string, boolean>; client: Record<string, boolean>; team: Record<string, boolean> };
const DEF: Prefs = {
  studio: { onWebsiteEnquiry: true, onQuoteAnswered: true, onContractSigned: true, onNewBooking: true, onBookingConfirmed: true, onBookingCancelled: true, onPaymentReceived: true, onInvoicePaid: false, onNewClient: false, onDeliveryUploaded: false },
  client: { sendBookingConfirmation: true, sendInvoiceEmail: true, sendPaymentReceipt: true, sendDeliveryReady: true, sendQuoteEmail: true, sendQuoteAccepted: true, askFirst: true },
  team: { onAssigned: true, onEditorAssigned: true, askFirst: true },
};
const TEAM_ROWS = [
  { key: "onAssigned", label: "Added, moved or removed from a program", hint: "Their days, shift and role. You see who gets it before you save, and it goes at once" },
  { key: "onEditorAssigned", label: "New editing work", hint: "What to deliver and the deadline, when you give them editing" },
];
const STUDIO_ROWS = [
  { key: "onWebsiteEnquiry", label: "New enquiry from your website", hint: "Who asked, their phone, dates and package — so you can call them back fast" },
  { key: "onQuoteAnswered", label: "A client accepts or declines a quote", hint: "Accepted: confirm the booking. Declined: their reason, so you can send a better one" },
  { key: "onContractSigned", label: "A client signs a contract", hint: "Sent as soon as they sign, with a button to the signed copy" },
  { key: "onNewBooking", label: "New program created" },
  { key: "onBookingConfirmed", label: "Program confirmed" },
  { key: "onBookingCancelled", label: "Program cancelled" },
  { key: "onPaymentReceived", label: "Payment received" },
  { key: "onInvoicePaid", label: "Invoice fully paid" },
  { key: "onNewClient", label: "New client added" },
  { key: "onDeliveryUploaded", label: "Delivery files uploaded" },
];
const CLIENT_ROWS = [
  { key: "sendBookingConfirmation", label: "Program confirmation", hint: "When their program is confirmed" },
  { key: "sendQuoteEmail", label: "Quotation sent", hint: "When you share a quote" },
  { key: "sendQuoteAccepted", label: "Quote accepted", hint: "A short thank-you with the advance and how to pay it" },
  { key: "sendInvoiceEmail", label: "Invoice sent", hint: "When you issue an invoice" },
  { key: "sendPaymentReceipt", label: "Payment receipt", hint: "After each payment" },
  { key: "sendDeliveryReady", label: "Delivery ready", hint: "Once, when the program is Ready (all editing complete) or you press Tell the client" },
];

export function NotificationsPane() {
  const { data, patch } = useSettings();
  const raw = data.notificationPrefs ?? {};
  const prefs: Prefs = { studio: { ...DEF.studio, ...(raw.studio ?? {}) }, client: { ...DEF.client, ...(raw.client ?? {}) }, team: { ...DEF.team, ...(raw.team ?? {}) } };
  const toggle = (who: "studio" | "client" | "team", key: string, v: boolean) => {
    forgetEmailPrefs();
    return patch({ notificationPrefs: { [who]: { [key]: v } } });
  };

  return (
    <>
      <EmailUsageGroup />
      <Group title="Emails to you" note={`Sent to ${data.email ?? "your studio email"} when someone else does it — a manager, a team member or the client. Not for things you do yourself.`}>
        {STUDIO_ROWS.map(r => (
          <Row key={r.key} id={`n-${r.key}`} label={r.label} hint={"hint" in r ? r.hint : undefined}>
            <Switch label={r.label} on={prefs.studio[r.key]} onChange={v => toggle("studio", r.key, v)} />
          </Row>
        ))}
      </Group>
      <Group title="Emails to your team" note="Sent to team members who have an email address.">
        <Row id="n-teamAskFirst" label="Ask before emailing the team" hint="Before a save you see who gets an email, all ticked. Take a tick off and that person is not told">
          <Switch label="Ask before emailing the team" on={prefs.team.askFirst} onChange={v => toggle("team", "askFirst", v)} />
        </Row>
        {TEAM_ROWS.map(r => (
          <Row key={r.key} id={`n-${r.key}`} label={r.label} hint={r.hint}>
            <Switch label={r.label} on={prefs.team[r.key]} onChange={v => toggle("team", r.key, v)} />
          </Row>
        ))}
      </Group>
      <Group title="Emails to clients" note="Sent automatically to the client's email address, if they have one.">
        <Row id="n-askFirst" label="Ask before emailing a client" hint="When a change would email the client, you choose: Change only, or Change and email">
          <Switch label="Ask before emailing a client" on={prefs.client.askFirst} onChange={v => toggle("client", "askFirst", v)} />
        </Row>
        {CLIENT_ROWS.map(r => (
          <Row key={r.key} id={`n-${r.key}`} label={r.label} hint={r.hint}>
            <Switch label={r.label} on={prefs.client[r.key]} onChange={v => toggle("client", r.key, v)} />
          </Row>
        ))}
      </Group>
      <EmailLogGroup />
    </>
  );
}

// ─── Reminders: sent by themselves before and after programs ──────────────────
export function RemindersPane() {
  return (
    <>
      <EventRemindersGroup />
      <PaymentRemindersGroup />
    </>
  );
}

// ─── Payment reminders (companies.settings → paymentReminders) ────────────────
function PaymentRemindersGroup() {
  const { studio, patchStudio } = useSettings();
  if (!studio) return null; // said once, by the group above
  if (!studio.paymentReminders) return null;
  const r = studio.paymentReminders;
  const set = (p: Partial<typeof r>) => patchStudio("paymentReminders", { ...r, ...p });
  const plan = !r.enabled
    ? "Off — no reminder emails go to clients. You can still send a WhatsApp reminder from the Notifications page."
    : `If money is still due after the program, the client gets an email every ${r.afterEveryDays === 1 ? "day" : `${r.afterEveryDays} days`} from its last day, up to ${r.maxAfter} time${r.maxAfter === 1 ? "" : "s"}. Nothing is sent before the program. Sent at 10 AM, only to clients who have an email address.`;
  return (
    <Group title="Payment reminders" note={plan}>
      <Row id="pr-enabled" label="Remind clients about due payments" hint="Automatic email when the work is done and money is still due">
        <Switch label="Remind clients about due payments" on={r.enabled} onChange={v => set({ enabled: v })} />
      </Row>
      <Row id="pr-afterEveryDays" label="After the program, every" disabled={!r.enabled}>
        <fieldset disabled={!r.enabled} className="contents"><NumberField label="Days between reminders after the program" value={r.afterEveryDays} min={1} max={30} suffix="days" onCommit={v => set({ afterEveryDays: v })} /></fieldset>
      </Row>
      <Row id="pr-maxAfter" label="How many times" hint="After this many, no more emails go" disabled={!r.enabled}>
        <fieldset disabled={!r.enabled} className="contents"><NumberField label="Reminders after the program" value={Math.max(1, r.maxAfter)} min={1} max={5} suffix="times" onCommit={v => set({ maxAfter: v })} /></fieldset>
      </Row>
    </Group>
  );
}

// ─── Program reminders (companies.settings → eventReminders; days = bookingReminderDays) ──
function EventRemindersGroup() {
  const { data, patch, studio, patchStudio } = useSettings();
  if (!studio) return <NoStudio />;
  if (!studio.eventReminders) return null;
  const e = studio.eventReminders;
  const days = Number(data.bookingReminderDays ?? 3);
  const when = days === 1 ? "the day before" : `${days} days before`;
  const on = e.team || e.client;
  const note = !on
    ? "Off — no program reminder emails are sent."
    : `Sent at 10 AM, ${when} each program day, to ${[e.team && "the team members working that day", e.client && "the client"].filter(Boolean).join(" and ")}. Only people with a real email address get it.`;
  return (
    <Group title="Program reminders" note={note}>
      <Row id="er-team" label="Remind the team" hint="Each member gets their date, place, work and the client's phone">
        <Switch label="Remind the team" on={e.team} onChange={v => patchStudio("eventReminders", { ...e, team: v })} />
      </Row>
      <Row id="er-client" label="Remind the client" hint="Off unless you turn it on. The client gets the date and place of their program">
        <Switch label="Remind the client" on={e.client} onChange={v => patchStudio("eventReminders", { ...e, client: v })} />
      </Row>
      <Row id="er-days" label="How early" disabled={!on}>
        <fieldset disabled={!on} className="contents"><NumberField label="Days before the program" value={days} min={1} max={90} suffix={days === 1 ? "day" : "days"}
          onCommit={v => patch({ bookingReminderDays: v })} /></fieldset>
      </Row>
    </Group>
  );
}

