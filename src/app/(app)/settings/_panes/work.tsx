"use client";

import { useState } from "react";
import { EmailLogGroup } from "./email-log";
import { forgetEmailPrefs } from "@/lib/ask-email";
import { ProgramRulesGroup, ShiftsGroup } from "./studio-setup";
import { Group, NumberField, Row, Switch, TextArea, useSettings } from "../_ui";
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

export function PortalPane() {
  const { data, patch } = useSettings();
  return (
    <>
      <Group title="Welcome" note="Shown at the top of the portal. Leave empty for the standard greeting.">
        <Row id="portalWelcomeMessage" label="Welcome message" stack>
          <TextArea label="Welcome message" rows={3} maxLength={300} value={data.portalWelcomeMessage ?? ""}
            placeholder={`Welcome to ${data.name ?? "our studio"}! Here you'll find your programs, invoices and photos.`}
            onCommit={v => patch({ portalWelcomeMessage: v })} />
        </Row>
      </Group>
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
  studio: { onWebsiteEnquiry: true, onQuoteAnswered: true, onNewBooking: true, onBookingConfirmed: true, onBookingCancelled: true, onPaymentReceived: true, onInvoicePaid: false, onNewClient: false, onDeliveryUploaded: false },
  client: { sendBookingConfirmation: true, sendInvoiceEmail: true, sendPaymentReceipt: true, sendDeliveryReady: true, sendQuoteEmail: true, sendQuoteAccepted: true, askFirst: true },
  team: { onAssigned: true, onEditorAssigned: true, askFirst: true },
};
const TEAM_ROWS = [
  { key: "onAssigned", label: "Added, moved or removed from a program", hint: "Their days, shift and role. Sent 10 minutes after your last team change (see below)" },
  { key: "onEditorAssigned", label: "New editing work", hint: "What to deliver and the deadline, when you give them editing" },
];
const STUDIO_ROWS = [
  { key: "onWebsiteEnquiry", label: "New enquiry from your website", hint: "Who asked, their phone, dates and package — so you can call them back fast" },
  { key: "onQuoteAnswered", label: "A client accepts or declines a quote", hint: "Accepted: confirm the booking. Declined: their reason, so you can send a better one" },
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
    return patch({ notificationPrefs: { ...prefs, [who]: { ...prefs[who], [key]: v } } });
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
        <Row id="n-teamAskFirst" label="Ask before emailing the team" hint="When a save or a click would email a team member, you choose: with the email, or without">
          <Switch label="Ask before emailing the team" on={prefs.team.askFirst} onChange={v => toggle("team", "askFirst", v)} />
        </Row>
        {TEAM_ROWS.map(r => (
          <Row key={r.key} id={`n-${r.key}`} label={r.label} hint={r.hint}>
            <Switch label={r.label} on={prefs.team[r.key]} onChange={v => toggle("team", r.key, v)} />
          </Row>
        ))}
        <TeamWaitNote />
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
  if (!studio?.paymentReminders) return null;
  const r = studio.paymentReminders;
  const set = (p: Partial<typeof r>) => patchStudio("paymentReminders", { ...r, ...p });
  const plan = !r.enabled
    ? "Off — no reminder emails go to clients. You can still send a WhatsApp reminder from the Notifications page."
    : `If money is still due, the client gets an email ${r.daysBefore} day${r.daysBefore > 1 ? "s" : ""} before the program`
      + (r.maxAfter > 0 ? `, then every ${r.afterEveryDays} day${r.afterEveryDays > 1 ? "s" : ""} after it (up to ${r.maxAfter} time${r.maxAfter > 1 ? "s" : ""}).` : ".")
      + " Sent at 10 AM, only to clients who have an email address.";
  return (
    <Group title="Payment reminders" note={plan}>
      <Row id="pr-enabled" label="Remind clients about due payments" hint="Automatic email when a program still has money due">
        <Switch label="Remind clients about due payments" on={r.enabled} onChange={v => set({ enabled: v })} />
      </Row>
      <Row id="pr-daysBefore" label="Before the program" disabled={!r.enabled}>
        <fieldset disabled={!r.enabled} className="contents"><NumberField label="Days before the program" value={r.daysBefore} min={1} max={30} suffix="days" onCommit={v => set({ daysBefore: v })} /></fieldset>
      </Row>
      <Row id="pr-afterEveryDays" label="After the program, every" disabled={!r.enabled || r.maxAfter === 0}>
        <fieldset disabled={!r.enabled || r.maxAfter === 0} className="contents"><NumberField label="Days between reminders after the program" value={r.afterEveryDays} min={1} max={30} suffix="days" onCommit={v => set({ afterEveryDays: v })} /></fieldset>
      </Row>
      <Row id="pr-maxAfter" label="Reminders after the program" hint="0 = none" disabled={!r.enabled}>
        <fieldset disabled={!r.enabled} className="contents"><NumberField label="Reminders after the program" value={r.maxAfter} min={0} max={5} suffix="times" onCommit={v => set({ maxAfter: v })} /></fieldset>
      </Row>
    </Group>
  );
}

// ─── Program reminders (companies.settings → eventReminders; days = bookingReminderDays) ──
function EventRemindersGroup() {
  const { data, patch, studio, patchStudio } = useSettings();
  if (!studio?.eventReminders) return null;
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
      <Row id="er-client" label="Remind the client" hint="The client gets the date and place of their program">
        <Switch label="Remind the client" on={e.client} onChange={v => patchStudio("eventReminders", { ...e, client: v })} />
      </Row>
      <Row id="er-days" label="How early" disabled={!on}>
        <fieldset disabled={!on} className="contents"><NumberField label="Days before the program" value={days} min={1} max={90} suffix={days === 1 ? "day" : "days"}
          onCommit={v => patch({ bookingReminderDays: v })} /></fieldset>
      </Row>
    </Group>
  );
}

/** Why team emails wait 10 minutes (Faisal 2-DEC-2026): one line under the team switches; tap to read why. */
function TeamWaitNote() {
  const [open, setOpen] = useState(false);
  return (
    <div className="mx-4 my-3 rounded-[16px] bg-[#F6F3FF] border border-[#E6DFFF] overflow-hidden">
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-controls="team-wait-note"
        className="w-full min-h-[48px] px-3.5 py-2.5 flex items-center gap-3 text-left hover:bg-[#EFEAFF] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#7D5CEF]/40">
        <span className="w-8 h-8 rounded-full bg-white flex items-center justify-center flex-shrink-0 text-[#5B3FD0]"><Clock3 className="w-4 h-4" /></span>
        <span className="flex-1 text-[13.5px] font-semibold text-[#17151F]">Why team emails wait 10 minutes</span>
        <span className="text-[12.5px] font-semibold text-[#5B3FD0] hidden sm:inline">{open ? "Hide" : "Read"}</span>
        <ChevronDown className={`w-4 h-4 text-[#5B3FD0] flex-shrink-0 transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
      </button>
      <div id="team-wait-note" className={`grid transition-[grid-template-rows] duration-300 ease-out ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
        <div className="overflow-hidden" inert={!open}>
          <div className="px-4 pb-3.5 pl-[60px] text-[13px] leading-relaxed text-[#4A4658]">
            <p>On a busy day you may move people between programs a few times. StuPanel waits until you stop changing the team for 10 minutes, then sends each person <b>one</b> email with their final plan, not one email for every click.</p>
            <ul className="mt-2 space-y-1">
              <li>• Moved to another program the same day: one email, &ldquo;Your program on 4 Dec changed&rdquo;, showing the old one and the new one.</li>
              <li>• Removed from a program: they are told they are no longer on it.</li>
              <li>• Changed it and changed it back within 10 minutes: no email at all.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
