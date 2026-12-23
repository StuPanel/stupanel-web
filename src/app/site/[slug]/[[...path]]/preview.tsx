"use client";

/** The studio's draft website, as visitors would see it. Asks the API as the signed-in studio. */
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { API_URL as API, apiFetch } from "@/lib/api";
import { SiteView, type SiteData, type SitePageName } from "@/components/site/site-view";

export function SitePreview({ page, albumId, storyId, offerId }: { page: SitePageName; albumId?: string; storyId?: string; offerId?: string }) {
  const [data, setData] = useState<SiteData | null>(null);
  const [bad, setBad] = useState(false);
  /** The editor changed what opens the website: play it again. */
  const [opened, setOpened] = useState(0);
  /** Contact details the server fills from the studio's settings when the website's own boxes are empty. */
  const base = useRef<{ name?: string; phone: string; email: string; address: string } | null>(null);
  useEffect(() => {
    let on = true;
    apiFetch(`${API}/site/preview`).then(async r => {
      if (!on) return;
      if (!r.ok) return setBad(true);
      const d = (await r.json()) as SiteData & { own?: { name: string; phone: string; email: string; address: string } };
      base.current = d.own ?? { phone: d.content.phone, email: d.content.email, address: d.content.address };
      setData(d);
      // Inside the editor: ask it for the newest draft (changes then come as they are made, without a reload).
      if (window.parent !== window) window.parent.postMessage({ type: "sg-ready" }, window.location.origin);
    }).catch(() => on && setBad(true));
    return () => { on = false; };
  }, []);
  /** The editor's Words tab is open: a press on a text opens its box there instead of following a link. */
  const [edit, setEdit] = useState(false);
  const router = useRouter();
  const at = usePathname();
  useEffect(() => {
    if (!edit) return;
    const press = (e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest?.("[data-w]");
      if (!el) return;
      e.preventDefault(); e.stopPropagation();
      window.parent.postMessage({ type: "sg-word", key: el.getAttribute("data-w") }, window.location.origin);
    };
    window.addEventListener("click", press, true);
    return () => window.removeEventListener("click", press, true);
  }, [edit]);
  /** The text whose box is open in the editor: marked here, and brought into view (on its own page when it is elsewhere). */
  const [mark, setMark] = useState<{ key: string; page: string } | null>(null);
  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== window.parent || e.data?.type !== "sg-show") return;
      const { key, page: to } = e.data as { key: string; page: string };
      if (/^[A-Za-z0-9:]{1,40}$/.test(key) && /^[a-z-]{0,20}$/.test(to)) setMark({ key, page: to });
    };
    window.addEventListener("message", on);
    return () => window.removeEventListener("message", on);
  }, []);
  const slug = data?.slug;
  useEffect(() => {
    if (!mark || !slug) return;
    const t = setTimeout(() => {
      const el = [...document.querySelectorAll<HTMLElement>(`[data-w="${mark.key}"]`)].find(x => x.getClientRects().length && !x.closest(".mnu,.stk"));
      if (el) {
        const r = el.getBoundingClientRect();
        if (r.top < 60 || r.bottom > window.innerHeight - 60) el.scrollIntoView({ block: "center", behavior: "smooth" });
        return;
      }
      const root = `/site/${slug}`;
      if (at.replace(root, "").replace(/^\//, "") !== mark.page) router.push(`${root}${mark.page ? `/${mark.page}` : ""}?preview=1`);
    }, 80);
    return () => clearTimeout(t);
  }, [mark, slug, at, router]);
  useEffect(() => {
    const yt = (v?: string | null) => /(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([A-Za-z0-9_-]{11})/.exec(v || "")?.[1] ?? null;
    const on = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== window.parent || e.data?.type !== "sg-draft") return;
      if (e.data.reopen) {
        // Normally played once in a visit.
        try { sessionStorage.removeItem("sg-in"); } catch { /* storage off */ }
        setOpened(n => n + 1);
      }
      const m = e.data as { brand?: SiteData["brand"]; theme: string; content: SiteData["content"]; photos: SiteData["photos"]; fonts?: SiteData["fonts"]; styleOk: boolean; edit?: boolean };
      setEdit(!!m.edit);
      setData(d => {
        if (!d) return d;
        const b = base.current;
        const c = m.content;
        return {
          ...d, brand: m.brand, studio: { ...d.studio, name: m.brand?.name?.text || b?.name || d.studio.name }, fonts: m.styleOk ? m.fonts : [], theme: m.theme || d.theme, photos: { ...d.photos, ...m.photos },
          content: {
            ...c,
            phone: c.phone || b?.phone || "", email: c.email || b?.email || "", address: c.address || b?.address || "",
            filmId: yt(c.filmUrl), style: m.styleOk ? c.style : {}, fonts: m.styleOk ? c.fonts : undefined, tracking: undefined,
            // What is only half written is not on the website, so it is not in the preview either (the server does the same).
            films: (c.films ?? []).map(f => ({ ...f, id: yt(f.url) ?? "" })).filter(f => f.id),
            reviews: c.reviews.filter(x => x.text.trim()), faqs: (c.faqs ?? []).filter(x => x.q.trim() && x.a.trim()),
            stories: (c.stories ?? []).filter(x => x.title.trim() && x.text.trim()), albums: c.albums.filter(a => a.title.trim() || a.photos.length),
            offers: (c.offers ?? []).filter(o => o.name.trim()).map(o => ({
              ...o, filmId: yt(o.film), days: o.days.filter(x => x.name.trim()), gets: o.gets.filter(x => x.t.trim()), extras: o.extras.filter(x => x.name.trim()),
              facts: o.facts.filter(x => x.v.trim() || x.l.trim()), faqs: o.faqs.filter(x => x.q.trim() && x.a.trim()),
            })),
          },
        };
      });
    };
    window.addEventListener("message", on);
    return () => window.removeEventListener("message", on);
  }, []);
  if (bad) return <p style={{ padding: 40, textAlign: "center", font: "500 16px system-ui" }}>The preview could not load. Open it again from the Website page.</p>;
  if (!data) return <div style={{ minHeight: "100dvh", background: "#17151F" }} aria-busy="true" />;
  return <>{edit && mark && <style>{`.sg .edw[data-w="${mark.key}"]{outline:2px solid #7D5CEF!important;background:rgba(125,92,239,.12)}`}</style>}<SiteView key={`${page}-${storyId ?? ""}-${offerId ?? ""}-${opened}`} data={data} preview edit={edit} page={page} albumId={albumId} storyId={storyId} offerId={offerId} /></>;
}
