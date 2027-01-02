"use client";
/** The settings of one gallery. */
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/context/auth-context";
import { apiFetch, API_URL as API } from "@/lib/api";
import { errText, facePhotoUrl, type FaceDetail, type FaceSettings } from "@/lib/face";
import { SettingsFrame } from "./frame";
import { Incoming } from "./incoming";
import { GALLERY_PAGES, problems, type PageId } from "./model";
import { Basic, Cards, Close, Details, Down, Links, Mark, Overview, See, Shared, Tell, type Look } from "./pages";
import { useSave } from "./use-save";

export function GallerySettings({ g, page, onPage, onBack, slot, looks, onSaved, onLost, onCover, onAct, onRemoved }: {
  g: FaceDetail; page: PageId | null; onPage: (p: PageId | null) => void; onBack: () => void; slot: HTMLElement | null; /** Before publishing: what is missing (photos, credits…) */ looks: Look[];
  onSaved: (g: FaceDetail) => void; /** No answer to a save: what is really saved is read again */ onLost?: () => void; onCover: () => void; onAct: (a: "unpublish" | "close" | "reopen") => Promise<void> | void; onRemoved: () => void;
}) {
  const { companyName } = useAuth();
  /** The client and guest uploads save on their own route; the menu's line follows them. */
  const [extra, setExtra] = useState<Partial<FaceSettings>>({});
  const base = useMemo(() => ({ ...g.settings, ...extra }), [g.settings, extra]);
  const { s, save, view } = useSave({
    of: g.id, base, title: g.title,
    send: async (patch, more) => {
      const r = await apiFetch(`${API}/face-search/${g.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...(Object.keys(patch).length ? { settings: patch } : {}), ...more }) }).catch(() => null);
      if (!r) { onLost?.(); return { error: "No answer came. This is not confirmed as saved." }; }
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return { error: errText(d, "Could not save. Please try again.") };
      onSaved(d);
      return { settings: d.settings, title: d.title };
    },
  });
  const [photo, setPhoto] = useState("");
  useEffect(() => {
    if (page !== "mark" || photo) return;
    apiFetch(`${API}/face-search/${g.id}/photos?filter=ready&take=1`).then(r => (r.ok ? r.json() : null)).then(d => { if (d?.photos?.[0]) setPhoto(facePhotoUrl({ driveFileId: d.photos[0].driveFileId }, 1200)); }).catch(() => undefined);
  }, [page, photo, g.id]);

  return (
    <SettingsFrame pages={GALLERY_PAGES} page={page} onPage={onPage} onBack={onBack} title={g.title} g={g} s={s} studio={companyName} view={view} slot={slot}>
      {(p, go, see) => {
        const x = { g, s, save };
        switch (p) {
          case "overview": return <Overview {...x} go={go} looks={[...looks, ...problems(s).map(q => ({ key: q.id, title: q.title, text: q.text, button: "Change", onPress: () => go(q.page) }))]} />;
          case "basic": return <Basic {...x} onCover={onCover} />;
          case "links": return <Links s={s} save={save} />;
          case "details": return <Details {...x} />;
          case "see": return <See s={s} save={save} />;
          case "down": return <Down s={s} save={save} go={go} />;
          case "in": return <Incoming {...x} merge={v => setExtra(e => ({ ...e, ...v }))} />;
          case "tell": return <Tell s={s} save={save} onView={see} />;
          case "mark": return <><Shared {...x} part="mark" /><Mark {...x} photo={photo} many={s.ownMark === false ? g.sharing?.mark ?? 1 : 1} /></>;
          case "cards": return <><Shared {...x} part="cards" /><Cards s={s} save={save} onView={see} scope="gallery" /></>;
          case "close": return <Close g={g} onAct={onAct} onRemoved={onRemoved} />;
          case "new": return null;
        }
      }}
    </SettingsFrame>
  );
}
