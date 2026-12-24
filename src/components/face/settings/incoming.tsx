"use client";
/** Photos coming in: the StuPanel Live app, the client and guests. */
import { useEffect, useState } from "react";
import { Copy, Send } from "lucide-react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { askConfirm, notify } from "@/components/feedback";
import { num, type FaceDetail, type FaceSettings } from "@/lib/face";
import { Card, Row, Sel, Sw, Txt } from "./kit";
import type { Save } from "./model";
import { useClientPanel, type GuestWho } from "./use-client-panel";

type Person = { id: string; firstName?: string | null; lastName?: string | null; role?: string; isActive?: boolean; memberType?: string };
const counts = (list: number[], now: number) => [...new Set([...list, now])].sort((a, b) => a - b).map(n => ({ value: String(n), label: num(n) }));

export function Incoming({ g, s, save, merge }: { g: FaceDetail; s: FaceSettings; save: Save; /** The menu's line follows the client switches */ merge: (p: Partial<FaceSettings>) => void }) {
  const who = s.liveWho ?? "team";
  const [team, setTeam] = useState<Person[] | null>(null);
  useEffect(() => {
    if (who !== "chosen" || team) return;
    apiFetch(`${API}/team`).then(r => (r.ok ? r.json() : [])).then(d => setTeam(Array.isArray(d) ? d.filter((x: Person) => x.role === "staff" && x.isActive !== false && x.memberType !== "freelancer") : [])).catch(() => setTeam([]));
  }, [who, team]);
  const chosen = s.liveMembers ?? [];
  const { p, failed, load, set } = useClientPanel(g.id, d => merge({ clientUpload: d.on, guestUpload: d.guestWho }));
  const gw: GuestWho = p?.guestWho ?? "off";
  const any = !!p && (p.on || gw !== "off");
  const link = p?.key ? `${window.location.origin}/f/${p.token}/add?k=${p.key}` : "";
  const copy = async () => { try { await navigator.clipboard.writeText(link); notify("Link copied"); } catch { notify("Could not copy. Please try again.", { error: true }); } };

  return (
    <>
      <Card title="StuPanel Live app">
        <Row set="liveWho" wide label="Who can send" hint="You and your managers always can. 1 credit a photo.">
          <Sel label="Who can send" value={who} onChange={v => void save({ liveWho: v })} options={[{ value: "team", label: "Everyone on this program" }, { value: "studio", label: "Only you and managers" }, { value: "chosen", label: "People you choose" }]} />
        </Row>
        {who === "chosen" && (!team ? <Row sub label="Loading your team…" /> : !team.length ? <Row sub label="No team member has a login yet" hint="Add them in Team first." />
          : team.map(t => {
            const name = [t.firstName, t.lastName].filter(Boolean).join(" ") || "Team member", on = chosen.includes(t.id);
            return <Row key={t.id} sub label={name}><Sw label={name} on={on} onChange={v => void save({ liveMembers: v ? [...chosen, t.id] : chosen.filter(x => x !== t.id) })} /></Row>;
          }))}
        <Row set="liveReview" label="Check before guests see them" hint={s.liveReview ? "They wait for you in the Live tab." : "Off. Guests get them while you shoot."}>
          <Sw label="Check Live photos before guests see them" on={!!s.liveReview} onChange={v => void save({ liveReview: v })} />
        </Row>
        <Row set="liveMax" wide label="Stop after" hint={s.liveMax ? `The app stops at ${num(s.liveMax)} photos.` : "So a mistake cannot use up your credits."}>
          <Txt label="Most photos from the app" inputMode="numeric" maxLength={6} placeholder="No limit" value={s.liveMax ? String(s.liveMax) : ""} onSave={v => void save({ liveMax: Math.max(0, Math.min(50000, Math.round(Number(v.replace(/\D/g, "")) || 0))) })} />
        </Row>
      </Card>

      <Card title="The client and guests" note={p?.waiting.length ? `${num(p.waiting.length)} waiting for you now, at the top of the Photos tab.` : undefined}>
        {!p ? <Row label={failed ? "Could not open this part" : "Loading…"}>{failed && <button type="button" className="fs-btn" onClick={() => void load()}>Try again</button>}</Row> : <>
          <Row set="client" label="The client can add photos" hint={p.on ? "Send them their private link." : "Off. When on, you get a private link to send them."}>
            <Sw label="The client can add photos" on={p.on} onChange={v => void set("", { on: v }, { on: v }, v ? "Turned on. Send the link to your client." : "Turned off")} />
          </Row>
          {p.on && link && <>
            <Row sub wide label="Private link for the client" hint="Anyone with it can send photos.">
              <button type="button" className="fs-btn" onClick={() => void copy()}><Copy className="w-4 h-4" aria-hidden />Copy link</button>
              <button type="button" className="fs-btn" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(`Add your own photos to "${g.title}" here:\n${link}`)}`, "_blank", "noopener")}><Send className="w-4 h-4" aria-hidden />WhatsApp</button>
            </Row>
            <Row sub label="Gave it to the wrong person?" hint="The old link stops working. Photos already sent stay.">
              <button type="button" className="fs-btn" onClick={async () => { if (await askConfirm({ title: "Make a new link?", message: "The link you sent before stops working. Photos already sent stay.", confirmLabel: "Make new link" })) void set("/link", {}, {}, "New link made"); }}>New link</button>
            </Row>
          </>}
          {p.guestWho !== undefined && <Row set="guest" wide label="Guests can add photos" hint={gw === "off" ? undefined : "They see “Add your photos” under their own photos."}>
            <Sel label="Guests can add photos" value={gw} onChange={v => void set("", { guestWho: v }, { guestWho: v }, v === "off" ? "Guests can no longer add photos" : "Saved")}
              options={[{ value: "off", label: "Nobody" }, { value: "all", label: "Every guest" }, { value: "registered", label: "Guests who left a number or email" }, { value: "family", label: "Family and VIP links only" }]} />
          </Row>}
          {gw !== "off" && <Row sub wide label="Most photos from one guest"><Sel label="Most photos from one guest" value={String(p.guestLimit ?? 10)} onChange={v => void set("", { guestLimit: Number(v) }, { guestLimit: Number(v) }, "Saved")} options={counts([3, 5, 10, 20, 50, 100], p.guestLimit ?? 10)} /></Row>}
          {any && p.review !== undefined && <Row set="check" label="Check before they join" hint={p.review ? "They wait for your yes at the top of Photos." : "Off. They join at once, 1 credit each."}>
            <Sw label="Check photos from the client and guests" on={p.review} onChange={async v => {
              if (!v && !(await askConfirm({ title: "Add photos without checking?", message: "Photos from the client and guests join the gallery at once, and guests can find them. Each one uses a credit, up to the limits you set.", confirmLabel: "Add without checking" }))) return;
              void set("", { review: v }, { review: v }, v ? "Photos wait for your yes again" : "Photos now join at once");
            }} />
          </Row>}
          {any && <Row set="total" wide label="Most photos in total" hint={`From the client and all guests together. ${num(p.sent)} sent so far.`}>
            <Sel label="Most photos in total" value={String(p.limit)} onChange={v => void set("", { limit: Number(v) }, { limit: Number(v) }, "Saved")} options={counts([50, 100, 200, 500, 1000, 2000], p.limit)} />
          </Row>}
        </>}
      </Card>
    </>
  );
}
