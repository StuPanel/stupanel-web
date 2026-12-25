"use client";
/** The pages of the Face Search settings. */
import { useEffect, useRef, useState } from "react";
import { Check, ChevronRight, Loader2 } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { askConfirm, notify } from "@/components/feedback";
import { WatermarkEditor } from "@/components/watermark-editor";
import { apiFetch, API_URL as API } from "@/lib/api";
import { localDateStr } from "@/lib/format";
import { cn } from "@/lib/utils";
import { DEFAULT_GUEST_MESSAGE, facePhotoUrl, topButtonLabel, type FaceDetail, type FaceSettings } from "@/lib/face";
import { Area, Card, Code, Row, Seg, Sel, Sw, Txt, Warn, freshCode } from "./kit";
import { asksContact, asksDetails, asksPin, bookOn, followOn, shortDay, type PageId, type Save, type View } from "./model";

type P = { s: FaceSettings; save: Save };
type G = P & { g: FaceDetail };
type Ask = "hide" | "optional" | "required";
const ASK: { value: Ask; label: string }[] = [{ value: "hide", label: "Off" }, { value: "optional", label: "Optional" }, { value: "required", label: "Required" }];
const FORM: Partial<FaceSettings> = { askName: "required", askPhone: "optional", askEmail: "optional", contactOne: true };

// ─── Overview ────────────────────────────────────────────────────────────────

type Setup = { name: string; text: string; patch: (s: FaceSettings) => Partial<FaceSettings> };
const SETUPS: Setup[] = [
  { name: "Private wedding", text: "A code to get in. Each guest sees only their own photos.", patch: s => ({ pin: s.pin || freshCode(s.fullPin), pinOn: true, guestsSee: "own", register: "optional", ...FORM, downloads: true }) },
  { name: "Open event", text: "No code, no form. Everyone sees every photo.", patch: () => ({ pinOn: false, guestsSee: "all", register: "off", downloads: true, downloadAll: true }) },
  { name: "Sign up now, photos later", text: "Guests sign up at the event and get their photos when you publish.", patch: () => ({ guestsSee: "own", register: "required", ...FORM, notifyEmail: true, notifyWhen: "auto" }) },
  { name: "Grow my studio", text: "A number is required, and Follow, Book us and Share are on.", patch: s => ({ guestsSee: "own", register: "required", askName: "required", askPhone: "required", downloads: true, followWhen: (s.followWhen ?? "downloaded") === "off" ? "downloaded" : s.followWhen ?? "downloaded", bookButton: true, shareButton: true }) },
];
const inUse = (p: Setup, s: FaceSettings) => (Object.entries(p.patch(s)) as [keyof FaceSettings, unknown][]).every(([k, v]) => (k === "pinOn" ? asksPin(s) === v : k === "pin" ? !!s.pin : s[k] === v));

export type Look = { key: string; title: string; text?: string; button?: string; stop?: boolean; onPress?: () => void };

export function Overview({ g, s, save, go, looks }: G & { go: (p: PageId, row?: string) => void; /** What to look at (before publishing, or settings that cancel each other) */ looks: Look[] }) {
  const draft = g.status === "draft", asks = asksDetails(s);
  const form = [s.askName !== "hide" ? "Name" : "", s.askPhone !== "hide" ? "WhatsApp" : "", s.askEmail !== "hide" ? "email" : ""].filter(Boolean).join(", ");
  const cards = [followOn(s) ? "Follow us" : "", bookOn(s) ? "Book us" : "", s.reviewUrl ? "Review" : ""].filter(Boolean).join(", ");
  const steps: { on: boolean; name: string; text: string; page: PageId }[] = [
    { on: true, name: "Scans the QR or opens the link", text: "Sees the cover, the name and your note", page: "basic" },
    { on: asksPin(s), name: "Types the code", text: "The 4 numbers on the poster", page: "links" },
    { on: true, name: "Takes one selfie", text: "The picture itself is not kept", page: "see" },
    { on: asks, name: "Says who they are", text: `${form}${s.register === "optional" && !draft ? ", can skip" : ", must answer"}`, page: "details" },
    { on: true, name: s.guestsSee === "all" ? "Gets every photo" : "Gets their own photos", text: !s.downloads ? "Can look, cannot save" : s.downloadAll === false ? "Can save one by one" : "Can save all at once", page: "down" },
    { on: !!cards, name: "Sees your cards", text: cards, page: "cards" },
    { on: asksContact(s) && s.askEmail !== "hide" && s.notifyEmail !== false, name: "Gets an email with their photos", text: s.notifyWhen === "manual" ? "When you press the button in Guests" : "By itself when you publish. New photos later: we ask you first", page: "tell" },
  ];
  return (
    <>
      {looks.length > 0 && (
        <Card title={draft ? "Look at these before you publish" : "Look at these"}>
          {looks.map(l => (
            <div key={l.key} className="fs-r">
              <i aria-hidden className={cn("w-2.5 h-2.5 rounded-full flex-none", l.stop ? "bg-[#C2304F]" : "bg-[#D98A1F]")} />
              <div className="fs-x"><p className="fs-n">{l.title}</p>{l.text && <p className="fs-d">{l.text}</p>}</div>
              {l.button && <button type="button" className="fs-btn" onClick={l.onPress}>{l.button}</button>}
            </div>
          ))}
        </Card>
      )}
      <section className="fs-grp">
        <h2>What a guest goes through{draft ? ", once you publish" : ""}</h2>
        <ol className="fs-block fs-trip">
          {steps.map((x, i) => (
            <li key={x.page + x.name}>
              <button type="button" className={x.on ? "" : "off"} onClick={() => go(x.page)}>
                <span className="fs-no" aria-hidden>{x.on ? steps.slice(0, i + 1).filter(y => y.on).length : "–"}</span>
                <span className="flex-1 min-w-0"><span className="fs-n block">{x.name}</span><span className="fs-d block">{x.on ? x.text : "Off"}</span></span>
                <ChevronRight className="w-[17px] h-[17px] text-[#8A8599]" aria-hidden />
              </button>
            </li>
          ))}
        </ol>
        {draft && asks && <p className="fs-note">Guests can already scan the Guests QR, take a selfie and leave their details. They get their photos when you publish.</p>}
      </section>
      <section className="fs-grp">
        <h2>Start from a ready setup</h2>
        <div className="fs-setup">
          {SETUPS.map(p => (
            <button key={p.name} type="button" aria-pressed={inUse(p, s)} onClick={async () => { if (inUse(p, s)) return; if (await save(p.patch(s))) notify(`“${p.name}” is set. Undo is at the top.`); }}>
              <span className="fs-n flex items-center gap-2">{p.name}{inUse(p, s) && <Check className="w-4 h-4 ml-auto text-[#5B3FD0]" strokeWidth={3} aria-hidden />}</span><span className="fs-d">{p.text}</span>
            </button>
          ))}
        </div>
        <p className="fs-note">It changes only what it says. You can undo it, and change anything after.</p>
      </section>
    </>
  );
}

// ─── Name and cover ──────────────────────────────────────────────────────────

export function Basic({ g, s, save, onCover }: G & { onCover: () => void }) {
  return (
    <Card>
      <Row set="title" wide label="Name guests see"><Txt need label="Name guests see" value={g.title} maxLength={150} onSave={v => void save({}, { title: v })} /></Row>
      <Row set="welcome" stack label="Short note" hint="One line under the name."><Area label="Short note" rows={2} maxLength={300} value={s.welcome} placeholder="Thank you for celebrating with us" onSave={v => void save({ welcome: v })} /></Row>
      <Row set="cover" label="Cover photo" hint="The first photo guests see, and the picture of the link on WhatsApp and Facebook.">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {g.cover && <img src={facePhotoUrl(g.cover, 160)} alt="" referrerPolicy="no-referrer" className="w-[58px] h-11 rounded-[10px] object-cover" />}
        <button type="button" className="fs-btn" onClick={onCover}>{g.cover ? "Change" : "Choose"}</button>
      </Row>
      <Row set="end" wide label="Last open day" hint={s.expiresAt ? `Closes by itself after ${shortDay(s.expiresAt)}. Nothing is deleted.` : "Empty: stays open until you close it."}>
        <input type="date" aria-label="Last open day" className="fs-inp !w-[170px]" value={s.expiresAt ?? ""} min={localDateStr()} onChange={e => { const v = e.target.value; if (!v || v >= localDateStr()) void save({ expiresAt: v }); }} />
        {s.expiresAt && <button type="button" className="fs-btn" onClick={() => void save({ expiresAt: "" })}>No end</button>}
      </Row>
    </Card>
  );
}

// ─── Links and codes ─────────────────────────────────────────────────────────

export function Links({ s, save }: P) {
  const guest = asksPin(s), family = !!s.fullPin;
  /** A link starts to ask for a code: make one when there is none yet. */
  const pin = () => (s.pin ? {} : { pin: freshCode(s.fullPin) });
  const familyOff = async () => {
    if (s.fullAskPin && !(await askConfirm({ title: "Turn off the family code?", message: "The all photos link asks for it now. Without the code, that link alone opens every photo.", confirmLabel: "Turn it off" }))) return;
    void save({ fullPin: "", fullAskPin: false });
  };
  const line = (name: string, text: string, code: React.ReactNode, ask: React.ReactNode) => <div className="fs-lk"><div><p className="fs-n">{name}</p><p className="fs-d">{text}</p></div><span>{code}</span><span>{ask}</span></div>;
  return (
    <>
      <section className="fs-grp">
        <h2>Your three links</h2>
        <div className="fs-block">
          <div className="fs-lk top" aria-hidden><span>Link</span><span>Asks for a code</span><span>Asks who they are</span></div>
          {line("Guests", "Everyone at the event. A selfie, then their photos.",
            <Sw label="Guests link asks for a code" on={guest} onChange={v => void save(v ? { pinOn: true, ...pin() } : { pinOn: false })} />,
            <Sw label="Guests link asks who they are" on={asksDetails(s)} onChange={v => void save(v ? { register: "optional", ...(s.askName === "hide" && s.askPhone === "hide" && s.askEmail === "hide" ? FORM : {}) } : { register: "off" })} />)}
          {line("All photos", "The couple and family. Every photo, no selfie.",
            <Sw label="All photos link asks for the family code" on={!!s.fullAskPin && family} onChange={v => void save(v ? { fullAskPin: true, ...(family ? {} : { fullPin: freshCode(s.pin) }) } : { fullAskPin: false })} />,
            <Sw label="All photos link asks who they are" on={!!s.fullRegister} onChange={v => void save({ fullRegister: v })} />)}
          {line("VIP guests", "Special guests. A selfie, and nothing is asked.",
            <Sw label="VIP link asks for the guests' code" on={!!s.vipAskPin && !!s.pin} onChange={v => void save(v ? { vipAskPin: true, ...(s.pin ? {} : { pin: freshCode(s.fullPin), pinOn: false }) } : { vipAskPin: false })} />, <span className="fs-d">Never</span>)}
        </div>
        <p className="fs-note">To copy a link or print the QR code, open the Share tab.</p>
      </section>
      <Card title="The codes">
        {s.pin && (guest || s.vipAskPin)
          ? <Row set="pin" wide label="Guests' code" hint="Printed on the poster. Type your own, or take a new one."><Code label="Guests' code" value={s.pin} other={s.fullPin} onSave={v => void save({ pin: v })} /></Row>
          : <Row set="pin" label="Guests' code" hint="No link asks for it now. Switch it on above." />}
        <Row set="fullPin" label="Family code" hint={family ? "Whoever types it sees every photo, also on the guests link." : "Off. Only the all photos link opens every photo."}>
          <Sw label="Family code" on={family} onChange={v => (v ? void save({ fullPin: freshCode(s.pin) }) : void familyOff())} />
        </Row>
        {family && <Row sub wide label="Its 4 numbers" hint="Give it to the couple only."><Code label="Family code" value={s.fullPin ?? ""} other={s.pin} onSave={v => void save({ fullPin: v })} /></Row>}
      </Card>
    </>
  );
}

// ─── Guest details ───────────────────────────────────────────────────────────

export function Details({ g, s, save }: G) {
  const on = (s.register ?? "off") !== "off", phone = s.askPhone ?? "optional", mail = s.askEmail ?? "optional", name = s.askName ?? "required";
  return (
    <>
      <Card>
        <Row set="register" label="Ask guests who they are" hint={on ? "With a number or email you can tell them about their photos." : "Off. Photos open right after the selfie, and nobody can be told about new ones."}>
          <Sw label="Ask guests who they are" on={on} onChange={v => void save(v ? { register: "optional", ...(name === "hide" && phone === "hide" && mail === "hide" ? FORM : {}) } : { register: "off" })} />
        </Row>
      </Card>
      {(on || s.fullRegister) && (
        <Card title="The form" note={!on ? "Only the all photos link shows this form now." : undefined}>
          <Row wide label="Name"><Seg<Ask> label="Name" value={name} options={ASK} onChange={v => void save({ askName: v })} /></Row>
          <Row set="askPhone" wide label="WhatsApp number"><Seg<Ask> label="WhatsApp number" value={phone} options={ASK} onChange={v => void save({ askPhone: v })} /></Row>
          <Row set="askEmail" wide label="Email" hint="With an email, their photos are sent by themselves."><Seg<Ask> label="Email" value={mail} options={ASK} onChange={v => void save({ askEmail: v })} /></Row>
          {phone === "optional" && mail === "optional" && <Row sub label="Needs a number or an email" hint="One of the two is enough."><Sw label="Needs a number or an email" on={s.contactOne ?? true} onChange={v => void save({ contactOne: v })} /></Row>}
          {phone === "hide" && mail === "hide" && <Warn fix="Ask for both" onFix={() => void save({ askPhone: "optional", askEmail: "optional" })}>With no number and no email, you cannot send anyone their photos.</Warn>}
          {on && <Row set="skip" label="Guests can skip the form" hint={s.register === "required" ? "Off. No photo opens until it is filled in." : g.status === "draft" ? "On. Before you publish it can't be skipped: that is how guests sign up." : "It comes after the selfie, with “Not now”."}>
            <Sw label="Guests can skip the form" on={s.register === "optional"} onChange={v => void save({ register: v ? "optional" : "required" })} />
          </Row>}
        </Card>
      )}
    </>
  );
}

// ─── What guests see, downloads ──────────────────────────────────────────────

export function See({ s, save }: P) {
  return (
    <Card>
      <Row set="guestsSee" wide label="Photos a guest gets" hint={s.guestsSee === "all" ? "Their own first, then all the others." : "Only the photos their face is in. Best for privacy."}>
        <Seg<"own" | "all"> label="Photos a guest gets" value={s.guestsSee} options={[{ value: "own", label: "Only their own" }, { value: "all", label: "Every photo" }]} onChange={v => void save({ guestsSee: v })} />
      </Row>
      {s.guestsSee !== "all" && <Row set="high" sub label="Also show Highlights" hint="The photos you marked: the couple, the stage, the venue."><Sw label="Also show Highlights" on={s.highlightsForAll} onChange={v => void save({ highlightsForAll: v })} /></Row>}
      <Row set="strictness" wide label="Face matching" hint={{ strict: "Fewest wrong photos. A guest may miss a few of their own.", balanced: "Best for most events.", loose: "Finds more. A similar face may slip in." }[s.strictness]}>
        <Seg<FaceSettings["strictness"]> label="Face matching" value={s.strictness} options={[{ value: "strict", label: "Strict" }, { value: "balanced", label: "Balanced" }, { value: "loose", label: "Loose" }]} onChange={v => void save({ strictness: v })} />
      </Row>
    </Card>
  );
}

type Size = NonNullable<FaceSettings["downloadSize"]>;
const SIZE_TEXT: Record<Size, string> = { original: "The file exactly as you uploaded it.", medium: "Up to 3840 px. Sharp enough to print.", small: "Up to 2560 px. Quickest on mobile data." };
export function Down({ s, save, go }: P & { go: (p: PageId) => void }) {
  const size = s.downloadSize ?? "original";
  return (
    <Card>
      <Row set="downloads" label="Guests can save photos" hint={s.downloads ? undefined : "Off. Guests can only look. The Share button is off too."}><Sw label="Guests can save photos" on={s.downloads} onChange={v => void save({ downloads: v })} /></Row>
      {s.downloads && <>
        <Row set="downloadAll" sub label="Save all at once" hint={s.downloadAll === false ? "Off. One photo at a time, from the opened photo." : undefined}><Sw label="Save all at once" on={s.downloadAll !== false} onChange={v => void save({ downloadAll: v })} /></Row>
        {s.watermark
          ? <Row set="size" sub label="File size" hint="2560 px, because the watermark is on."><button type="button" className="fs-btn" onClick={() => go("mark")}>Watermark</button></Row>
          : <Row set="size" sub wide label="File size" hint={SIZE_TEXT[size]}><Seg<Size> label="File size" value={size} options={[{ value: "original", label: "Original" }, { value: "medium", label: "Medium" }, { value: "small", label: "Small" }]} onChange={v => void save({ downloadSize: v })} /></Row>}
      </>}
    </Card>
  );
}

// ─── Messages ────────────────────────────────────────────────────────────────

const GAPS = [{ value: "0", label: "Each time" }, { value: "15", label: "Every 15 minutes at most" }, { value: "30", label: "Every 30 minutes at most" }, { value: "60", label: "Every hour at most" }];
export function Tell({ s, save, onView }: P & { onView: (v: View) => void }) {
  const mail = s.notifyEmail !== false, auto = (s.notifyWhen ?? "auto") === "auto", gap = s.liveNotifyMin ?? 30;
  const ask = !asksContact(s) || s.askEmail === "hide";
  return (
    <>
      <Card title="Email">
        {ask && mail && <Warn fix="Ask for it" onFix={() => void save({ askEmail: "optional", ...((s.register ?? "off") === "off" ? { register: "optional" } : {}) })}>Guests are not asked for an email, so nobody can be emailed.</Warn>}
        <Row set="mail" label="Email guests their photos" hint={mail ? "One button opens their own photos. No selfie, no code." : "Off. No guest is emailed."}><Sw label="Email guests their photos" on={mail} onChange={v => { onView("mail"); void save({ notifyEmail: v }); }} /></Row>
        {mail && <Row set="when" sub wide label="When it goes" hint={auto ? "When you publish, it goes by itself. Photos you add later: a window asks you first, when the upload is done." : "Never by itself. You press the button in Guests, or in the window that opens after an upload."}>
          <Seg<"auto" | "manual"> label="When it goes" value={auto ? "auto" : "manual"} options={[{ value: "auto", label: "When I publish" }, { value: "manual", label: "When I press" }]} onChange={v => void save({ notifyWhen: v })} />
        </Row>}
        {mail && auto && <Row set="gap" sub wide label="StuPanel Live photos" hint="Photos from the Live app go to guests by themselves during the event, but not an email for every photo.">
          <Sel label="StuPanel Live photos" value={String(gap)} options={GAPS.some(x => x.value === String(gap)) ? GAPS : [...GAPS, { value: String(gap), label: `Every ${gap} minutes at most` }]} onChange={v => void save({ liveNotifyMin: Number(v) })} />
        </Row>}
      </Card>
      <Card title="WhatsApp">
        <div onFocus={() => onView("wa")}>
          <Row set="message" stack label="Your message" hint="You send it from the Guests tab, one press for each guest.">
            <Area label="WhatsApp message" maxLength={400} value={s.message ?? ""} placeholder={DEFAULT_GUEST_MESSAGE} onSave={v => void save({ message: v })}
              blanks={[["Name", "{name}"], ["Event", "{event}"], ["Photos", "{count}"], ["Your studio", "{studio}"], ["Their link", "{link}"]]} />
          </Row>
        </div>
      </Card>
    </>
  );
}

// ─── For all galleries, or only this one ─────────────────────────────────────

export function Shared({ part, g, s, save }: G & { part: "mark" | "cards" }) {
  const key = part === "mark" ? "ownMark" : "ownCards";
  if (!g.sharing) return null; // an older server
  const own = s[key] !== false, n = g.sharing[part];
  const what = part === "mark" ? "watermark" : "Follow, Book us, review and button";
  async function pick(v: "all" | "one") {
    if ((v === "one") === own) return;
    if (v === "all" && !(await askConfirm({ title: "Use the ones all your galleries share?", message: `This gallery takes the ${what} your other galleries share. What it has now is replaced.`, confirmLabel: "Use the shared ones" }))) return;
    await save({ [key]: v === "one" });
  }
  return (
    <div className="fs-all">
      <p>{own ? "Changes here count for this gallery only. Your other galleries stay as they are." : n > 1 ? `You set this once. A change here counts in all ${n} galleries that use it.` : "You set this once. Your next galleries use it too."}</p>
      <Seg<"all" | "one"> label="Where this counts" value={own ? "one" : "all"} options={[{ value: "all", label: "All galleries" }, { value: "one", label: "Only this one" }]} onChange={v => void pick(v)} />
    </div>
  );
}

/** How many photos already have the watermark. Looks again while some are still being made. */
function MarkProgress({ g }: { g: FaceDetail }) {
  const [now, setNow] = useState(g.marked);
  useEffect(() => {
    const ask = () => apiFetch(`${API}/face-search/${g.id}`).then(r => (r.ok ? r.json() : null)).then((d: FaceDetail | null) => { if (d) setNow(d.marked); }).catch(() => undefined);
    const first = setTimeout(ask, 1200), t = setInterval(ask, 10000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [g.id, g.settings]);
  if (!now?.total) return null;
  const all = now.made >= now.total;
  return (
    <p role="status" className="fs-note flex items-start gap-2">
      {all ? <Check className="w-4 h-4 mt-0.5 text-[#1F8A5B]" aria-hidden /> : <Loader2 className="w-4 h-4 mt-0.5 animate-spin text-[#7D5CEF]" aria-hidden />}
      {all ? `All ${now.total.toLocaleString("en")} photos have the watermark.` : `Preparing the watermark: ${now.made.toLocaleString("en")} of ${now.total.toLocaleString("en")} photos ready. Guests can already open the gallery.`}
    </p>
  );
}

export function Mark({ g, s, save, photo, many }: P & { g: FaceDetail | null; photo: string; /** Galleries a change here touches */ many: number }) {
  const { companyName } = useAuth();
  async function turn(on: boolean) {
    if (!on) return void save({ watermark: false });
    if (await askConfirm({
      title: many > 1 ? `Turn on the watermark in ${many} galleries?` : "Turn on the watermark?",
      message: "What changes for guests:\n• StuPanel puts the watermark on every photo first. A big gallery takes some minutes.\n• They get a copy up to 2560 px wide, not your original file.\n\nOur advice: keep this off and export your photos with your own watermark from Lightroom or Photoshop. Guests then get them fast and in full quality.",
      confirmLabel: "Turn on anyway",
    })) void save({ watermark: true });
  }
  return (
    <>
      <Card><Row label="Watermark on guest photos" hint={s.watermark ? "Guests save a 2560 px copy with your mark." : "Off is best: put your mark on in Lightroom, and guests get full quality."}><Sw label="Watermark on guest photos" on={!!s.watermark} onChange={v => void turn(v)} /></Row></Card>
      {s.watermark && <>
        {g && <MarkProgress g={g} />}
        {/* A new one after Undo or "All galleries", so its handles stand where the mark is */}
        <WatermarkEditor bare key={[s.watermarkKind, s.watermarkLogo].join()} mark={s} studio={companyName} photo={photo} save={p => void save(p as Partial<FaceSettings>)} />
      </>}
    </>
  );
}

// ─── Follow, book and review ─────────────────────────────────────────────────

type FollowWhen = NonNullable<FaceSettings["followWhen"]>;
type BookWhen = NonNullable<FaceSettings["bookWhen"]>;
/** A saved WhatsApp number as people write it: "8801712…" → "01712…", other countries with "+". */
const localNumber = (v: string) => (v.startsWith("880") ? `0${v.slice(3)}` : /^\d{8,15}$/.test(v) && !v.startsWith("0") ? `+${v}` : v);
const TOP_LABELS = ["Visit now", "Follow now", "Book now", "Message us"];

export function Cards({ s, save, onView, scope }: P & { onView: (v: View) => void; scope: "gallery" | "studio" }) {
  const when: FollowWhen = s.followWhen ?? "downloaded", follow = when !== "off", book = s.bookButton !== false, bw: BookWhen = s.bookWhen ?? "end";
  const [words, setWords] = useState(!!(s.followTitle || s.followText));
  const [button, setButton] = useState(!!s.topLink);
  const [own, setOwn] = useState(!!s.topLabel && !TOP_LABELS.includes(s.topLabel));
  /** Downloads belong to one gallery, so the studio page says nothing about them. */
  const noDl = scope === "gallery" && !s.downloads;
  const handle = (() => { try { return s.followInstagram ? new URL(s.followInstagram).pathname.split("/").filter(Boolean)[0] ?? "" : ""; } catch { return ""; } })();
  const put = (v: View, p: Partial<FaceSettings>) => { onView(v); void save(p); };
  return (
    <>
      <Card title="Follow us">
        <Row set="follow" label="Follow card" hint={!follow ? "Off." : s.followInstagram || s.followFacebook ? "Asks for a follow, once." : "Add your Instagram or Facebook page to show it."}><Sw label="Follow card" on={follow} onChange={v => put("follow", { followWhen: v ? "downloaded" : "off" })} /></Row>
        {follow && <>
          {noDl && (when === "downloaded" || when === "download") && <Warn fix="Show with the photos" onFix={() => put("follow", { followWhen: "results" })}>Downloads are off, so this card never comes.</Warn>}
          <Row sub wide label="Instagram"><Txt label="Instagram" inputMode="url" value={(s.followInstagram ?? "").replace(/^https:\/\//, "")} maxLength={200} placeholder="instagram.com/yourstudio" onSave={v => put("follow", { followInstagram: v })} /></Row>
          <Row sub wide label="Facebook page"><Txt label="Facebook page" inputMode="url" value={(s.followFacebook ?? "").replace(/^https:\/\//, "")} maxLength={200} placeholder="facebook.com/yourstudio" onSave={v => put("follow", { followFacebook: v })} /></Row>
          <Row sub wide label="When it comes"><Sel<FollowWhen> label="When the Follow card comes" value={when} onChange={v => put("follow", { followWhen: v })} options={[{ value: "downloaded", label: "After a download (best)" }, { value: "results", label: "When the photos appear" }, { value: "open", label: "When a photo is opened" }, { value: "download", label: "When Download is pressed" }, { value: "before", label: "Before the photos" }]} /></Row>
          {(when === "before" || when === "download") && <Row sub label="Guests can skip it" hint={s.followSkip === false ? "Off. They must open a page first. Some guests find this annoying." : undefined}><Sw label="Guests can skip the Follow card" on={s.followSkip !== false} onChange={v => put("follow", { followSkip: v })} /></Row>}
          <Row sub label="Ask again on their next visit" hint={s.followAgain === false ? "Off. “Not now” means never again on that phone." : "Someone who pressed “Not now” is asked once more."}><Sw label="Ask to follow again on the next visit" on={s.followAgain !== false} onChange={v => put("follow", { followAgain: v })} /></Row>
          <Row sub label="Words on the card" hint={words ? "Empty: the usual words." : `“${s.followTitle || "Enjoying your photos?"}”`}><button type="button" className="fs-btn" aria-expanded={words} onClick={() => { onView("follow"); setWords(v => !v); }}>{words ? "Done" : "Change"}</button></Row>
          {words && <>
            <Row sub wide label="Title"><Txt label="Follow card title" value={s.followTitle ?? ""} maxLength={80} placeholder="Enjoying your photos?" onSave={v => put("follow", { followTitle: v })} /></Row>
            <Row sub wide label="Line under it"><Txt label="Follow card text" value={s.followText ?? ""} maxLength={200} placeholder="Follow us to see more of our work." onSave={v => put("follow", { followText: v })} /></Row>
          </>}
        </>}
      </Card>

      <Card title="Book us">
        <Row set="book" label="Book us card" hint={!book ? "Off." : s.bookWhatsApp ? "Their WhatsApp opens with a message to you." : "Add your WhatsApp number to show it."}><Sw label="Book us card" on={book} onChange={v => put("book", { bookButton: v })} /></Row>
        {book && <>
          <Row sub wide label="WhatsApp number"><Txt label="WhatsApp number for bookings" inputMode="tel" value={localNumber(s.bookWhatsApp ?? "")} maxLength={20} placeholder="01XXXXXXXXX" onSave={v => put("book", { bookWhatsApp: v })} /></Row>
          <Row sub wide label="When it comes"><Sel<BookWhen> label="When the Book us card comes" value={bw} onChange={v => put("book", { bookWhen: v })} options={[{ value: "end", label: "After the last photo" }, { value: "afterFollow", label: "After the follow card" }, { value: "downloaded", label: "After a download" }, { value: "results", label: "When the photos appear" }]} /></Row>
          {noDl && bw === "downloaded" && <Warn fix="Show after the last photo" onFix={() => put("book", { bookWhen: "end" })}>Downloads are off, so it does not slide up after a download.</Warn>}
          {bw !== "end" && <>
            <Row sub label="Keep it after the last photo too"><Sw label="Keep the Book us card after the last photo too" on={s.bookKeepCard !== false} onChange={v => put("book", { bookKeepCard: v })} /></Row>
            <Row sub label="Ask again on their next visit" hint={s.bookAgain ? "Someone who pressed “Not now” is asked once more." : "Off. “Not now” means never again on that phone."}><Sw label="Ask to book again on the next visit" on={!!s.bookAgain} onChange={v => put("book", { bookAgain: v })} /></Row>
          </>}
          <Row sub stack label="Their message to you"><Area label="Booking message" rows={2} maxLength={300} value={s.bookText ?? ""} placeholder="Hi {studio}, I saw my photos from {event}. I would like to book you for my event." blanks={[["Your studio", "{studio}"], ["Event", "{event}"]]} onSave={v => put("book", { bookText: v })} /></Row>
        </>}
      </Card>

      <Card title="Review and share">
        <Row set="review" wide label="Review link" hint="Google or Facebook. Shown with Book us."><Txt label="Review link" inputMode="url" value={(s.reviewUrl ?? "").replace(/^https:\/\//, "")} maxLength={300} placeholder="g.page/r/…/review" onSave={v => put("book", { reviewUrl: v })} /></Row>
        <Row set="share" label="Share button on photos" hint={noDl ? "Off while downloads are off." : "Phones only. Your tag is copied for them to paste."}><Sw label="Share button on photos" disabled={noDl} on={s.shareButton !== false && !noDl} onChange={v => put("photo", { shareButton: v })} /></Row>
        {s.shareButton !== false && !noDl && <Row sub stack label="Words to paste"><Area label="Words to paste when sharing" rows={2} maxLength={200} value={s.shareCaption ?? ""} placeholder={`📸 Photo by ${handle ? `@${handle}` : "{studio}"}`} blanks={[["Your tag", "{handle}"], ["Your studio", "{studio}"], ["Event", "{event}"]]} onSave={v => put("photo", { shareCaption: v })} /></Row>}
      </Card>

      <Card title="Button beside your name">
        <Row set="top" label="Show a button" hint="At the top of the photos: your website or page.">
          <Sw label="Show a button beside your name" on={button} onChange={v => { onView("top"); setButton(v); if (!v && s.topLink) void save({ topLink: "" }); }} />
        </Row>
        {button && <Row sub wide label="Where it goes"><Txt label="Link of the button" inputMode="url" value={(s.topLink ?? "").replace(/^https:\/\//, "")} maxLength={300} placeholder="yourstudio.com" onSave={v => put("top", { topLink: v })} /></Row>}
        {button && s.topLink && <>
          <Row sub wide label="Words on it"><Sel label="Words on the button" value={own ? "own" : s.topLabel ?? ""} onChange={v => { if (v === "own") return setOwn(true); setOwn(false); put("top", { topLabel: v }); }} options={[{ value: "", label: `Usual (${topButtonLabel(s.topLink)})` }, ...TOP_LABELS.map(l => ({ value: l, label: l })), { value: "own", label: "Your own words" }]} /></Row>
          {own && <Row sub wide label="Your own words" hint="Up to 24 letters. Two or three words work best."><Txt label="Your own words on the button" value={s.topLabel ?? ""} maxLength={24} placeholder="See our work" onSave={v => put("top", { topLabel: v })} /></Row>}
        </>}
      </Card>
    </>
  );
}

// ─── Close or remove ─────────────────────────────────────────────────────────

export function Close({ g, onAct, onRemoved }: { g: FaceDetail; onAct: (a: "unpublish" | "close" | "reopen") => Promise<void> | void; onRemoved: () => void }) {
  const [busy, setBusy] = useState(false);
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  const act = async (a: "unpublish" | "close" | "reopen", ask?: Parameters<typeof askConfirm>[0]) => { if (busy || (ask && !(await askConfirm(ask)))) return; setBusy(true); await onAct(a); if (live.current) setBusy(false); };
  async function remove() {
    if (!(await askConfirm({ title: "Remove this gallery?", message: "Guests can't open the link any more and the face data is deleted. This can't be undone. Your photos stay on Google Drive. Credits already used are not given back.", confirmLabel: "Remove gallery", danger: true }))) return;
    setBusy(true);
    const r = await apiFetch(`${API}/face-search/${g.id}`, { method: "DELETE" }).catch(() => null);
    if (live.current) setBusy(false);
    if (!r?.ok) return notify("Could not remove the gallery. Please try again.", { error: true });
    notify("Gallery removed"); onRemoved();
  }
  const closed = g.status === "closed";
  return (
    <Card>
      {g.status === "published" && <Row set="unpublish" label="Unpublish" hint="Guests see “the photos are on their way” until you publish again."><button type="button" disabled={busy} className="fs-btn" onClick={() => void act("unpublish", { title: "Unpublish this gallery?", message: "Guests can't see their photos until you publish again. Nothing is deleted.", confirmLabel: "Unpublish" })}>Unpublish</button></Row>}
      <Row set="close" label={closed ? "This gallery is closed" : "Close this gallery"} hint={closed ? (g.publishedAt ? "Open it and guests can use the same links again." : "Open it again to go on working on it.") : "Guests cannot open it. Nothing is deleted."}>
        <button type="button" disabled={busy} className="fs-btn" onClick={() => void act(closed ? "reopen" : "close", closed ? undefined : { title: "Close this gallery?", message: "Guests can't open it any more. Nothing is deleted, and you can open it again.", confirmLabel: "Close gallery" })}>{closed ? (g.publishedAt ? "Open for guests again" : "Open again") : "Close"}</button>
      </Row>
      <Row set="remove" label="Remove this gallery" hint="For good. The face data is deleted. Photos stay on your Google Drive."><button type="button" disabled={busy} className="fs-btn red" onClick={() => void remove()}>Remove</button></Row>
    </Card>
  );
}
